$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$sdk = Join-Path $root 'vendor\libmpv'
$addon = Join-Path $root 'node_modules\electron-mpv-video\native\mpv-addon'
$runtime = Join-Path $root 'node_modules\electron-mpv-video\scripts\libmpv-runtime.mjs'
$electronPkg = Join-Path $root 'node_modules\electron\package.json'

if (-not (Test-Path (Join-Path $sdk 'include\mpv\client.h'))) {
  throw '缺少 libmpv SDK，请先运行 pnpm setup:libmpv'
}
if (-not (Test-Path $addon)) {
  throw '缺少 electron-mpv-video，请先 pnpm install'
}

$env:MPV_INCLUDE_DIR = Join-Path $sdk 'include'
$env:MPV_LIB = Join-Path $sdk 'lib\mpv.lib'
$env:MPV_RUNTIME_DIR = Join-Path $sdk 'bin'

$electronVer = (Get-Content $electronPkg -Raw | ConvertFrom-Json).version
Write-Host "Rebuilding mpv_addon.node for Electron $electronVer"

$gyp = Join-Path $root 'node_modules\electron-mpv-video\node_modules\.bin\node-gyp.cmd'
if (-not (Test-Path $gyp)) {
  $gyp = Join-Path $root 'node_modules\.bin\node-gyp.cmd'
}

Push-Location $addon
try {
  & $gyp rebuild --runtime=electron --target=$electronVer --arch=x64 --dist-url=https://artifacts.electronjs.org/headers/dist/
  if ($LASTEXITCODE -ne 0) {
    throw "node-gyp rebuild failed: $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

node $runtime stage
Write-Host "mpv addon staged next to mpv_addon.node"
