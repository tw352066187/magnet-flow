import { mkdirSync } from 'node:fs'
import WebTorrent from 'webtorrent'
import { classifyFiles, pickDefaultVideo, buildStreamUrl } from './stream.js'

const METADATA_TIMEOUT = 90_000
const STATS_INTERVAL = 1000

const PUBLIC_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://exodus.desync.com:6969/announce',
  'udp://open.demonii.com:1337/announce',
  'udp://tracker.openbittorrent.com:6969/announce',
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.webtorrent.dev',
]

let client = null
let server = null
let serverPort = 0
let broadcast = () => {}
let statsTimer = null
const torrents = new Map()

function parseInfoHash(magnetUri) {
  const match = String(magnetUri).match(/xt=urn:btih:([a-zA-Z0-9]+)/i)
  return match ? match[1].toLowerCase() : ''
}

function parseDisplayName(magnetUri) {
  const match = String(magnetUri).match(/[?&]dn=([^&]+)/i)
  if (!match) {
    return ''
  }
  try {
    return decodeURIComponent(match[1].replace(/\+/g, ' '))
  } catch {
    return match[1]
  }
}

function enrichMagnet(uri) {
  let result = uri.trim()
  for (const tracker of PUBLIC_TRACKERS) {
    const encoded = encodeURIComponent(tracker)
    if (!result.includes(encoded) && !result.includes(tracker)) {
      result += `&tr=${encoded}`
    }
  }
  return result
}

function waitForReady(torrent, timeoutMs) {
  if (torrent.ready) {
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('获取种子元数据超时，可继续等待或检查网络'))
    }, timeoutMs)
    const onReady = () => {
      clearTimeout(timer)
      torrent.off('error', onError)
      resolve()
    }
    const onError = (error) => {
      clearTimeout(timer)
      torrent.off('ready', onReady)
      reject(error)
    }
    torrent.once('ready', onReady)
    torrent.once('error', onError)
  })
}

function selectOnly(torrent, fileIndex) {
  torrent.files.forEach((file, index) => {
    if (index === fileIndex) {
      file.select()
    } else {
      file.deselect()
    }
  })
}

function snapshotOf(record) {
  const torrent = record.torrent
  const classified = torrent.ready ? classifyFiles(torrent.files) : { videos: [], subtitles: [], all: [] }
  const selected = torrent.ready
    ? torrent.files[record.selectedFileIndex] || torrent.files[classified.videos[0]?.index]
    : null

  let status = record.status
  if (record.errorMessage) {
    status = 'error'
  } else if (torrent.paused) {
    status = 'paused'
  } else if (torrent.done) {
    status = 'done'
  } else if (!torrent.ready) {
    status = 'metadata'
  } else if (torrent.numPeers === 0 && torrent.progress < 1) {
    status = 'stalled'
  } else {
    status = 'downloading'
  }

  return {
    infoHash: record.infoHash,
    magnetUri: record.magnetUri,
    name: torrent.name || record.name || record.infoHash,
    progress: torrent.progress || 0,
    downloadSpeed: torrent.downloadSpeed || 0,
    uploadSpeed: torrent.uploadSpeed || 0,
    numPeers: torrent.numPeers || 0,
    downloaded: torrent.downloaded || 0,
    uploaded: torrent.uploaded || 0,
    length: torrent.length || 0,
    timeRemaining: torrent.timeRemaining || 0,
    status,
    errorMessage: record.errorMessage || '',
    ready: Boolean(torrent.ready),
    files: classified.all,
    videos: classified.videos,
    subtitles: classified.subtitles,
    selectedFileIndex: selected ? torrent.files.indexOf(selected) : record.selectedFileIndex,
    selectedFileName: selected ? selected.name : '',
    streamUrl: selected && serverPort ? buildStreamUrl(serverPort, selected) : '',
    html5Friendly: selected ? ['.mp4', '.webm', '.ogv', '.m4v'].some((ext) => selected.name.toLowerCase().endsWith(ext)) : false,
  }
}

function uniqueRecords() {
  return [...new Set(torrents.values())]
}

function pushUpdate() {
  broadcast('torrent:update', uniqueRecords().map(snapshotOf))
}

export function listTasks() {
  return uniqueRecords().map(snapshotOf)
}

export function persistableTasks() {
  return uniqueRecords().map((record) => ({
    infoHash: record.infoHash,
    magnetUri: record.magnetUri,
    name: record.torrent?.name || record.name,
    selectedFileIndex: record.selectedFileIndex,
  }))
}

export async function initEngine({ downloadPath, uploadLimit, onBroadcast }) {
  broadcast = onBroadcast || (() => {})
  mkdirSync(downloadPath, { recursive: true })

  client = new WebTorrent({
    dht: true,
    lsd: true,
    utPex: true,
    downloadLimit: -1,
    uploadLimit: Number(uploadLimit) || 128 * 1024,
  })

  server = client.createServer()
  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', (error) => {
      if (error) {
        reject(error)
        return
      }
      resolve()
    })
  })
  serverPort = server.address().port

  client.on('error', (error) => {
    console.error('[webtorrent]', error)
  })

  statsTimer = setInterval(pushUpdate, STATS_INTERVAL)
}

export async function addMagnet(magnetUri, { downloadPath, selectedFileIndex = -1 } = {}) {
  if (!magnetUri || !magnetUri.trim().toLowerCase().startsWith('magnet:')) {
    throw new Error('请输入有效的磁力链接')
  }

  const infoHash = parseInfoHash(magnetUri)
  if (!infoHash) {
    throw new Error('磁力链接缺少 infoHash')
  }

  if (torrents.has(infoHash) || torrents.has(infoHash.toUpperCase())) {
    const existing = torrents.get(infoHash) || [...torrents.values()].find((item) => item.infoHash === infoHash)
    return snapshotOf(existing)
  }

  mkdirSync(downloadPath, { recursive: true })

  const torrent = client.add(enrichMagnet(magnetUri), {
    path: downloadPath,
    strategy: 'sequential',
    storeCacheSlots: 50,
    deselect: true,
  })

  const record = {
    infoHash,
    magnetUri,
    name: parseDisplayName(magnetUri) || infoHash,
    torrent,
    selectedFileIndex,
    status: 'metadata',
    errorMessage: '',
  }
  torrents.set(infoHash, record)
  torrents.set(torrent.infoHash || infoHash, record)
  pushUpdate()

  torrent.on('infoHash', () => {
    torrents.set(torrent.infoHash, record)
    record.infoHash = torrent.infoHash
  })

  torrent.on('error', (error) => {
    record.errorMessage = error.message || String(error)
    record.status = 'error'
    pushUpdate()
  })

  torrent.on('noPeers', () => {
    if (!torrent.done) {
      record.status = 'stalled'
      pushUpdate()
    }
  })

  try {
    await waitForReady(torrent, METADATA_TIMEOUT)
  } catch (error) {
    record.errorMessage = error.message
    pushUpdate()
    return snapshotOf(record)
  }

  const defaultVideo = pickDefaultVideo(torrent.files)
  if (!defaultVideo) {
    record.errorMessage = '种子中没有可识别的视频文件'
    record.status = 'error'
    pushUpdate()
    return snapshotOf(record)
  }

  const fileIndex = selectedFileIndex >= 0 ? selectedFileIndex : defaultVideo.index
  record.selectedFileIndex = fileIndex
  record.errorMessage = ''
  selectOnly(torrent, fileIndex)
  record.name = torrent.name
  pushUpdate()
  return snapshotOf(record)
}

export function selectFile(infoHash, fileIndex) {
  const record = torrents.get(infoHash)
  if (!record?.torrent?.ready) {
    throw new Error('任务尚未就绪')
  }
  record.selectedFileIndex = fileIndex
  selectOnly(record.torrent, fileIndex)
  pushUpdate()
  return snapshotOf(record)
}

export function pauseTorrent(infoHash) {
  const record = torrents.get(infoHash)
  if (!record) {
    throw new Error('任务不存在')
  }
  record.torrent.pause()
  record.status = 'paused'
  pushUpdate()
  return snapshotOf(record)
}

export function resumeTorrent(infoHash) {
  const record = torrents.get(infoHash)
  if (!record) {
    throw new Error('任务不存在')
  }
  record.torrent.resume()
  record.status = 'downloading'
  pushUpdate()
  return snapshotOf(record)
}

export function removeTorrent(infoHash, deleteFiles = false) {
  const record = torrents.get(infoHash)
  if (!record) {
    return { ok: true }
  }
  return new Promise((resolve, reject) => {
    record.torrent.destroy({ destroyStore: deleteFiles }, (error) => {
      if (error) {
        reject(error)
        return
      }
      torrents.delete(infoHash)
      torrents.delete(record.infoHash)
      pushUpdate()
      resolve({ ok: true })
    })
  })
}

export async function restoreTasks(savedTasks, downloadPath) {
  for (const item of savedTasks) {
    if (!item?.magnetUri) {
      continue
    }
    try {
      await addMagnet(item.magnetUri, {
        downloadPath,
        selectedFileIndex: item.selectedFileIndex ?? -1,
      })
    } catch (error) {
      console.error('恢复任务失败', item.infoHash, error)
    }
  }
}

export async function destroyEngine({ deleteFiles = false } = {}) {
  if (statsTimer) {
    clearInterval(statsTimer)
    statsTimer = null
  }

  const hashes = uniqueRecords().map((item) => item.infoHash)
  for (const hash of hashes) {
    try {
      await removeTorrent(hash, deleteFiles)
    } catch (error) {
      console.error('销毁任务失败', hash, error)
    }
  }

  if (server) {
    await new Promise((resolve) => server.close(resolve))
    server = null
  }

  if (client) {
    await new Promise((resolve) => client.destroy(resolve))
    client = null
  }
}

export function applyUploadLimit(limit) {
  if (client && typeof client.throttleUpload === 'function') {
    client.throttleUpload(limit)
  }
}
