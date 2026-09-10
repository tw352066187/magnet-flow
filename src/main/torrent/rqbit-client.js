/**
 * rqbit HTTP API 客户端（v9.0.1）
 */

const MIB = 1024 * 1024

function speedToBytesPerSecond(speed) {
  if (!speed || typeof speed.mbps !== 'number') {
    return 0
  }
  return Math.round(speed.mbps * MIB)
}

function parseBitfield(buffer, bitLength) {
  const have = []
  for (let i = 0; i < bitLength; i += 1) {
    if ((buffer[i >> 3] & (0x80 >> (i & 7))) !== 0) {
      have.push(i)
    }
  }
  return have
}

/** 从 startPiece 起找第一个缺失的分片，全部齐备时返回 bitLength */
function firstMissingPiece(buffer, bitLength, startPiece = 0) {
  if (!buffer || !bitLength) {
    return 0
  }
  let i = Math.max(0, Math.min(Number(startPiece) || 0, bitLength))
  while (i < bitLength && (i & 7) !== 0) {
    if ((buffer[i >> 3] & (0x80 >> (i & 7))) === 0) {
      return i
    }
    i += 1
  }
  while (i + 8 <= bitLength && buffer[i >> 3] === 0xff) {
    i += 8
  }
  while (i < bitLength) {
    if ((buffer[i >> 3] & (0x80 >> (i & 7))) === 0) {
      return i
    }
    i += 1
  }
  return bitLength
}

export class RqbitClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, '')
  }

  async request(path, { method = 'GET', body, headers = {}, query } = {}) {
    const url = new URL(`${this.baseUrl}${path}`)
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value))
        }
      }
    }

    const init = {
      method,
      headers: { ...headers },
    }

    if (body !== undefined) {
      if (typeof body === 'string') {
        init.body = body
        init.headers['Content-Type'] = 'text/plain'
      } else if (Buffer.isBuffer(body) || body instanceof Uint8Array) {
        init.body = body
        init.headers['Content-Type'] = 'application/octet-stream'
      } else {
        init.body = JSON.stringify(body)
        init.headers['Content-Type'] = 'application/json'
      }
    }

    const response = await fetch(url, init)
    const contentType = response.headers.get('content-type') || ''

    if (!response.ok) {
      let message = `HTTP ${response.status}`
      if (contentType.includes('application/json')) {
        const error = await response.json()
        message = error.human_readable || error.message || message
      } else {
        const text = await response.text()
        if (text) {
          message = text
        }
      }
      throw new Error(message)
    }

    if (contentType.includes('application/json')) {
      return response.json()
    }

    if (contentType.includes('application/octet-stream')) {
      const buffer = Buffer.from(await response.arrayBuffer())
      const bitLength = Number(response.headers.get('x-bitfield-len') || 0)
      return { buffer, bitLength }
    }

    return response.text()
  }

  async health() {
    return this.request('/')
  }

  async listTorrents({ withStats = true } = {}) {
    const result = await this.request('/torrents', {
      query: withStats ? { with_stats: 'true' } : undefined,
    })
    return result.torrents || []
  }

  async getTorrent(id) {
    return this.request(`/torrents/${id}`)
  }

  async getStats(id) {
    return this.request(`/torrents/${id}/stats/v1`)
  }

  async addTorrent(source, { outputFolder, onlyFiles, timeoutMs, overwrite } = {}) {
    const query = {}
    if (outputFolder) {
      query.output_folder = outputFolder
    }
    if (Array.isArray(onlyFiles) && onlyFiles.length > 0) {
      query.only_files = onlyFiles.join(',')
    }
    if (timeoutMs != null) {
      query.timeout_ms = timeoutMs
    }
    if (overwrite) {
      query.overwrite = 'true'
    }
    const isBinary = Buffer.isBuffer(source) || source instanceof Uint8Array
    return this.request('/torrents', {
      method: 'POST',
      body: isBinary ? source : String(source).trim(),
      query,
    })
  }

  async updateOnlyFiles(id, onlyFiles) {
    return this.request(`/torrents/${id}/update_only_files`, {
      method: 'POST',
      body: { only_files: onlyFiles },
    })
  }

  async pauseTorrent(id) {
    return this.request(`/torrents/${id}/pause`, { method: 'POST' })
  }

  async startTorrent(id) {
    return this.request(`/torrents/${id}/start`, { method: 'POST' })
  }

  async deleteTorrent(id) {
    return this.request(`/torrents/${id}/delete`, { method: 'POST' })
  }

  async forgetTorrent(id) {
    return this.request(`/torrents/${id}/forget`, { method: 'POST' })
  }

  async setLimits({ downloadBps, uploadBps } = {}) {
    const body = {}
    if (downloadBps === null || downloadBps === -1) {
      body.download_bps = null
    } else if (downloadBps > 0) {
      body.download_bps = downloadBps
    }
    if (uploadBps === null || uploadBps === -1) {
      body.upload_bps = null
    } else if (uploadBps > 0) {
      body.upload_bps = uploadBps
    }
    return this.request('/torrents/limits', { method: 'POST', body })
  }

  async getHaves(id) {
    return this.request(`/torrents/${id}/haves`, {
      headers: { Accept: 'application/octet-stream' },
    })
  }

  buildStreamUrl(id, fileIndex, fileName = '') {
    const encodedName = fileName ? `/${encodeURIComponent(fileName)}` : ''
    return `${this.baseUrl}/torrents/${id}/stream/${fileIndex}${encodedName}`
  }

  /** 将 rqbit stats 映射为应用层字段 */
  static mapStats(stats) {
    if (!stats) {
      return {
        progress: 0,
        downloaded: 0,
        length: 0,
        downloadSpeed: 0,
        uploadSpeed: 0,
        numPeers: 0,
        timeRemaining: null,
        finished: false,
        state: 'initializing',
      }
    }

    const total = stats.total_bytes || 0
    const downloaded = stats.progress_bytes || 0
    const live = stats.live
    const progress = total > 0 ? downloaded / total : 0

    let timeRemaining = null
    if (live?.time_remaining?.duration?.secs != null) {
      timeRemaining = live.time_remaining.duration.secs * 1000
    }

    return {
      progress,
      downloaded,
      length: total,
      downloadSpeed: speedToBytesPerSecond(live?.download_speed),
      uploadSpeed: speedToBytesPerSecond(live?.upload_speed),
      numPeers: live?.snapshot?.peer_stats?.live || 0,
      timeRemaining,
      finished: Boolean(stats.finished),
      state: stats.state || 'initializing',
      error: stats.error || null,
    }
  }

  static parseBitfield(buffer, bitLength) {
    return parseBitfield(buffer, bitLength)
  }

  static firstMissingPiece(buffer, bitLength, startPiece = 0) {
    return firstMissingPiece(buffer, bitLength, startPiece)
  }
}
