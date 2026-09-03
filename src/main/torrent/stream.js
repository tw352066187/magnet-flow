const VIDEO_EXTS = new Set([
  'mp4', 'mkv', 'webm', 'avi', 'mov', 'm4v', 'ts', 'm2ts', 'flv', 'wmv', 'mpg', 'mpeg', 'ogv',
])

const SUB_EXTS = new Set(['srt', 'vtt', 'ass', 'ssa'])

function extOf(name) {
  const index = name.lastIndexOf('.')
  return index >= 0 ? name.slice(index + 1).toLowerCase() : ''
}

export function classifyFiles(files) {
  const mapped = files.map((file, index) => ({
    index,
    name: file.name,
    path: file.path,
    length: file.length,
    ext: extOf(file.name),
  }))

  return {
    videos: mapped.filter((item) => VIDEO_EXTS.has(item.ext)).sort((a, b) => b.length - a.length),
    subtitles: mapped.filter((item) => SUB_EXTS.has(item.ext)),
    all: mapped,
  }
}

export function pickDefaultVideo(files) {
  const { videos } = classifyFiles(files)
  return videos[0] || null
}

export function buildStreamUrl(port, file) {
  const raw = file.streamURL || `/webtorrent/${file._torrent.infoHash}/${String(file.path).replace(/\\/g, '/')}`
  // webtorrent 服务端用 decodeURI，不能 encodeURIComponent（& 会变成 %26 导致 404）
  const encoded = raw.split('/').map((part, index) => (index <= 2 ? part : encodeURI(part))).join('/')
  return `http://127.0.0.1:${port}${encoded}`
}

export function isHtml5Friendly(fileName = '') {
  const ext = extOf(fileName)
  return ext === 'mp4' || ext === 'webm' || ext === 'ogv' || ext === 'm4v'
}
