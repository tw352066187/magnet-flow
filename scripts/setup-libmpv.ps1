$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$sdk = Join-Path $root 'vendor\libmpv'
$tools = Join-Path $root 'tools'
$archive = Join-Path $root 'vendor\mpv-dev.7z'
$extract = Join-Path $root 'vendor\mpv-dev-extract'
$seven = Join-Path $tools '7zr.exe'
# 文件名带日期和 git hash，/latest/download/固定文件名 会在下一次发版后 404。
# 只取 x64 开发包，排除 aarch64 / i686 / v3。
$fallbackUrl = 'https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20260921/mpv-dev-x86_64-20260921-git-e76a35ec95.7z'

function Test-SevenZip([string]$path) {
  if (-not (Test-Path $path)) { return $false }
  if ((Get-Item $path).Length -lt 1MB) { return $false }
  $fs = [System.IO.File]::OpenRead($path)
  try {
    $buf = New-Object byte[] 6
    $n = $fs.Read($buf, 0, 6)
    return ($n -eq 6 -and $buf[0] -eq 0x37 -and $buf[1] -eq 0x7A -and $buf[2] -eq 0xBC -and $buf[3] -eq 0xAF)
  } finally {
    $fs.Close()
  }
}

function Resolve-MpvDevUrl {
  try {
    $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/shinchiro/mpv-winbuild-cmake/releases/latest' -Headers @{
      'User-Agent' = 'magnetflow-setup'
      'Accept' = 'application/vnd.github+json'
    }
    $asset = @($release.assets) | Where-Object { $_.name -match '^mpv-dev-x86_64-\d{8}-git-[0-9a-f]+\.7z$' } | Select-Object -First 1
    if ($asset.browser_download_url) {
      return $asset.browser_download_url
    }
  } catch {
    Write-Host "GitHub API 不可用，改用已知 SDK 地址：$($_.Exception.Message)"
  }
  return $fallbackUrl
}

New-Item -ItemType Directory -Force -Path $tools,(Join-Path $sdk 'include\mpv'),(Join-Path $sdk 'bin'),(Join-Path $sdk 'lib') | Out-Null
if (-not (Test-Path $seven)) {
  Invoke-WebRequest -Uri 'https://www.7-zip.org/a/7zr.exe' -OutFile $seven
}
if (-not (Test-SevenZip $archive)) {
  if (Test-Path $archive) { Remove-Item $archive -Force }
  $url = Resolve-MpvDevUrl
  Write-Host "Downloading $url"
  curl.exe -fL --retry 3 -o $archive $url
  if ($LASTEXITCODE -ne 0 -or -not (Test-SevenZip $archive)) {
    if (Test-Path $archive) { Remove-Item $archive -Force }
    throw "libmpv SDK 下载失败：$url"
  }
}
if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
& $seven x $archive "-o$extract" -y
Copy-Item (Join-Path $extract 'include\mpv\*') (Join-Path $sdk 'include\mpv') -Force
Copy-Item (Join-Path $extract 'libmpv-2.dll') (Join-Path $sdk 'bin\libmpv-2.dll') -Force

$dumpbinCmd = Get-Command dumpbin -ErrorAction SilentlyContinue
$libCmd = Get-Command lib -ErrorAction SilentlyContinue
$vcvars = $null
if ($dumpbinCmd -and $libCmd) {
  Write-Host "MSVC tools already on PATH (dumpbin/lib); skip vcvars"
} else {
  $vswhere = $null
  if (${env:ProgramFiles(x86)}) {
    $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
  }
  if ($vswhere -and (Test-Path $vswhere)) {
    $installPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2>$null
    if ($installPath) {
      $candidate = Join-Path $installPath 'VC\Auxiliary\Build\vcvars64.bat'
      if (Test-Path $candidate) { $vcvars = $candidate }
    }
  }
  if (-not $vcvars) {
    $vcvarsCandidates = @(
      $env:VCVARS64,
      'C:\Program Files\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvars64.bat',
      'C:\Program Files\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvars64.bat',
      'C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat',
      'C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat',
      'C:\Program Files (x86)\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvars64.bat'
    ) | Where-Object { $_ -and (Test-Path $_) }
    if (-not $vcvarsCandidates) {
      throw '找不到 vcvars64.bat，请安装 Visual Studio Build Tools (C++)'
    }
    $vcvars = @($vcvarsCandidates)[0]
  }
  Write-Host "Using vcvars: $vcvars"
}
$dll = Join-Path $sdk 'bin\libmpv-2.dll'
$def = Join-Path $sdk 'lib\mpv.def'
$lib = Join-Path $sdk 'lib\mpv.lib'
$exports = Join-Path $sdk 'lib\exports.txt'
if ($vcvars) {
  cmd.exe /c "call `"$vcvars`" && dumpbin /nologo /exports `"$dll`" > `"$exports`""
} else {
  cmd.exe /c "dumpbin /nologo /exports `"$dll`" > `"$exports`""
}
$names = Select-String -Path $exports -Pattern '^\s+\d+\s+[0-9A-Fa-f]+\s+[0-9A-Fa-f]+\s+(\S+)' | ForEach-Object { $_.Matches[0].Groups[1].Value }
@('LIBRARY libmpv-2.dll', 'EXPORTS') + $names | Set-Content -Path $def -Encoding ascii
if ($vcvars) {
  cmd.exe /c "call `"$vcvars`" && lib /nologo /def:`"$def`" /out:`"$lib`" /machine:x64"
} else {
  cmd.exe /c "lib /nologo /def:`"$def`" /out:`"$lib`" /machine:x64"
}
Write-Host "libmpv SDK ready at $sdk"
