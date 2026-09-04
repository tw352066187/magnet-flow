import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'

function cacheDir() {
  const dir = join(app.getPath('userData'), 'torrent-cache')
  mkdirSync(dir, { recursive: true })
  return dir
}

function normalizeHash(infoHash) {
  return String(infoHash || '').toLowerCase()
}

function cachePath(infoHash) {
  return join(cacheDir(), `${normalizeHash(infoHash)}.torrent`)
}

export function getCachedTorrentPath(infoHash) {
  const path = cachePath(infoHash)
  return existsSync(path) ? path : null
}

export function saveTorrentCache(infoHash, data) {
  if (!infoHash || !data?.length) {
    return
  }
  writeFileSync(cachePath(infoHash), Buffer.from(data))
}

export function removeTorrentCache(infoHash) {
  const path = cachePath(infoHash)
  if (!existsSync(path)) {
    return
  }
  try {
    unlinkSync(path)
  } catch {
    // 缓存删不掉也不影响主流程
  }
}
