/**
 * 通过 HTTP 种子缓存解析磁力元数据。
 * 走独立 Chromium session，可使用 Clash SOCKS；rqbit 本身不走 SOCKS，以免掐死 DHT/UDP。
 */
import { net, session } from "electron";

const FETCH_TIMEOUT_MS = 10_000;

let proxyUrl = "";
let metaSession = null;
let appliedProxy = null;

export function setMetadataProxy(url = "") {
  proxyUrl = String(url || "").trim();
}

function looksLikeTorrent(buffer) {
  if (!buffer || buffer.length < 32) {
    return false;
  }
  // bencode 字典以 'd' 开头；失败页 / 劫持响应也可能是字典，必须再看到 info
  if (buffer[0] !== 0x64) {
    return false;
  }
  const probe = buffer.subarray(0, Math.min(buffer.length, 1024 * 1024));
  return probe.includes(Buffer.from("4:info"));
}

function cacheUrls(infoHash) {
  const upper = String(infoHash).toUpperCase();
  const lower = String(infoHash).toLowerCase();
  return [
    `https://itorrents.org/torrent/${upper}.torrent`,
    `https://torrage.info/torrent.php?h=${lower}`,
    `https://btcache.me/torrent/${lower}`,
  ];
}

async function getMetaSession() {
  if (!metaSession) {
    metaSession = session.fromPartition("magnet-flow-meta");
  }
  if (appliedProxy !== proxyUrl) {
    if (proxyUrl) {
      await metaSession.setProxy({
        proxyRules: proxyUrl,
        proxyBypassRules: "<local>",
      });
    } else {
      await metaSession.setProxy({ mode: "system" });
    }
    appliedProxy = proxyUrl;
  }
  return metaSession;
}

async function fetchTorrentUrl(url) {
  const ses = await getMetaSession();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await (typeof ses.fetch === "function"
      ? ses.fetch(url, {
          method: "GET",
          headers: {
            "User-Agent": "Mozilla/5.0 MagnetFlow/2.2",
            Accept: "application/x-bittorrent,*/*",
          },
          signal: controller.signal,
        })
      : net.fetch(url, {
          method: "GET",
          session: ses,
          headers: {
            "User-Agent": "Mozilla/5.0 MagnetFlow/2.2",
            Accept: "application/x-bittorrent,*/*",
          },
          signal: controller.signal,
        }));
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!looksLikeTorrent(buffer)) {
      throw new Error("响应不是种子文件");
    }
    return buffer;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 按 infoHash 从公开缓存拉取 .torrent 字节。失败返回 null。
 */
export async function fetchTorrentByInfoHash(infoHash) {
  const hash = String(infoHash || "").trim();
  if (!hash) {
    return null;
  }

  const urls = cacheUrls(hash);
  const errors = [];
  const tasks = urls.map((url) =>
    fetchTorrentUrl(url)
      .then((buffer) => {
        console.info("[engine] 已从缓存获取种子", url);
        return buffer;
      })
      .catch((error) => {
        errors.push(`${url}: ${error.message || error}`);
        throw error;
      }),
  );

  try {
    return await Promise.any(tasks);
  } catch {
    console.warn("[engine] 种子缓存全部失败", errors.join(" | "));
    return null;
  }
}
