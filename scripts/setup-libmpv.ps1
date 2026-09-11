$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$sdk = Join-Path $root 'vendor\libmpv'
$tools = Join-Path $root 'tools'
$archive = Join-Path $root 'vendor\mpv-dev.7z'
$extract = Join-Path $root 'vendor\mpv-dev-extract'
$seven = Join-Path $tools '7zr.exe'
$url = 'https://github.com/shinchiro/mpv-winbuild-cmake/releases/latest/download/mpv-dev-x86_64-20260903-git-69e63f425a.7z'

New-Item -ItemType Directory -Force -Path $tools,(Join-Path $sdk 'include\mpv'),(Join-Path $sdk 'bin'),(Join-Path $sdk 'lib') | Out-Null
if (-not (Test-Path $seven)) {
  Invoke-WebRequest -Uri 'https://www.7-zip.org/a/7zr.exe' -OutFile $seven
}
if (-not (Test-Path $archive)) {
  curl.exe -L --retry 3 -o $archive $url
}
if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
& $seven x $archive "-o$extract" -y
Copy-Item (Join-Path $extract 'include\mpv\*') (Join-Path $sdk 'include\mpv') -Force
Copy-Item (Join-Path $extract 'libmpv-2.dll') (Join-Path $sdk 'bin\libmpv-2.dll') -Force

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
$vcvars = $vcvarsCandidates[0]
Write-Host "Using vcvars: $vcvars"
$dll = Join-Path $sdk 'bin\libmpv-2.dll'
$def = Join-Path $sdk 'lib\mpv.def'
$lib = Join-Path $sdk 'lib\mpv.lib'
$exports = Join-Path $sdk 'lib\exports.txt'
cmd.exe /c "call `"$vcvars`" && dumpbin /nologo /exports `"$dll`" > `"$exports`""
$names = Select-String -Path $exports -Pattern '^\s+\d+\s+[0-9A-Fa-f]+\s+[0-9A-Fa-f]+\s+(\S+)' | ForEach-Object { $_.Matches[0].Groups[1].Value }
@('LIBRARY libmpv-2.dll', 'EXPORTS') + $names | Set-Content -Path $def -Encoding ascii
cmd.exe /c "call `"$vcvars`" && lib /nologo /def:`"$def`" /out:`"$lib`" /machine:x64"
Write-Host "libmpv SDK ready at $sdk"
