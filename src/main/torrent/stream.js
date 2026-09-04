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
    index: file.index ?? index,
    name: file.name,
    path: file.path || file.name,
    length: file.length || 0,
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

export function buildStreamUrl(apiPort, infoHash, fileIndex, fileName = '') {
  const encodedName = fileName ? `/${encodeURIComponent(fileName)}` : ''
  return `http://127.0.0.1:${apiPort}/torrents/${infoHash}/stream/${fileIndex}${encodedName}`
}

export function isHtml5Friendly(fileName = '') {
  const ext = extOf(fileName)
  return ext === 'mp4' || ext === 'webm' || ext === 'ogv' || ext === 'm4v'
}
