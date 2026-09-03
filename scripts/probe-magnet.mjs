import { readFileSync } from 'node:fs'
import WebTorrent from 'webtorrent'

const magnet = process.argv[2]?.startsWith('magnet:')
  ? process.argv[2]
  : readFileSync(new URL('./test.magnet', import.meta.url), 'utf8').trim()

const extraTrackers = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'wss://tracker.openwebtorrent.com',
]
const enriched = extraTrackers.reduce((uri, tracker) => {
  const encoded = encodeURIComponent(tracker)
  return uri.includes(encoded) || uri.includes(tracker) ? uri : `${uri}&tr=${encoded}`
}, magnet)

const client = new WebTorrent({ uploadLimit: 128 * 1024 })
const torrent = client.add(enriched, { strategy: 'sequential', deselect: true })

console.log('开始获取元数据…')

torrent.on('infoHash', () => {
  console.log('infoHash', torrent.infoHash)
})

const timer = setTimeout(() => {
  console.error('元数据超时')
  client.destroy(() => process.exit(2))
}, 80_000)

torrent.on('ready', () => {
  clearTimeout(timer)
  console.log('name', torrent.name)
  console.log('files')
  for (const file of torrent.files) {
    console.log(`- ${file.name} (${file.length})`)
  }
  client.destroy(() => process.exit(0))
})

torrent.on('warning', (warning) => {
  console.log('warning', warning.message || warning)
})

torrent.on('error', (error) => {
  clearTimeout(timer)
  console.error('error', error)
  client.destroy(() => process.exit(1))
})
