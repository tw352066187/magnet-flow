import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { homedir } from 'node:os'

const PLAYER_CANDIDATES = [
  { name: 'PotPlayer', paths: [
    'C:\\Program Files\\DAUM\\PotPlayer\\PotPlayerMini64.exe',
    'C:\\Program Files\\DAUM\\PotPlayer\\PotPlayerMini.exe',
    'C:\\Program Files (x86)\\DAUM\\PotPlayer\\PotPlayerMini.exe',
  ] },
  { name: 'VLC', paths: [
    'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe',
    'C:\\Program Files (x86)\\VideoLAN\\VLC\\vlc.exe',
  ] },
  { name: 'mpv', paths: [
    'C:\\Program Files\\mpv\\mpv.exe',
    'C:\\Program Files (x86)\\mpv\\mpv.exe',
    join(homedir(), 'scoop', 'apps', 'mpv', 'current', 'mpv.exe'),
    join(homedir(), 'AppData', 'Local', 'Programs', 'mpv', 'mpv.exe'),
  ] },
]

export function detectPlayers() {
  const found = []
  for (const player of PLAYER_CANDIDATES) {
    const path = player.paths.find((item) => existsSync(item))
    if (path) {
      found.push({ name: player.name, path })
    }
  }
  return found
}

export function openExternalPlayer(playerPath, streamUrl) {
  if (!playerPath || !existsSync(playerPath)) {
    throw new Error('未找到外部播放器，请在设置中指定路径')
  }
  if (!streamUrl) {
    throw new Error('当前没有可播放的流地址')
  }

  const child = spawn(playerPath, [streamUrl], {
    detached: true,
    stdio: 'ignore',
  })
  child.unref()

  return { ok: true, pid: child.pid }
}
