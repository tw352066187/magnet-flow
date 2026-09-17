import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * 名单来源：ngosang/trackerslist 的 trackers_all（2026-09-16 同步精选，
 * 去除 wss / 重复 / 存疑域名，保留约 60 个 udp+http+https）。
 * resources/trackers.txt 为准，磁力 tr 参数与 rqbit --trackers-filename 共用同一份。
 * 文件缺失时的最小兜底名单。
 */
const FALLBACK_TRACKERS = [
  "udp://tracker.opentrackr.org:1337/announce",
  "http://tracker.opentrackr.org:1337/announce",
  "udp://open.stealth.si:80/announce",
  "udp://tracker.torrent.eu.org:451/announce",
  "udp://exodus.desync.com:6969/announce",
  "udp://open.demonii.com:1337/announce",
  "udp://explodie.org:6969/announce",
  "udp://tracker.qu.ax:6969/announce",
  "https://tracker.bt4g.com:443/announce",
  "https://tracker.nekomi.cn:443/announce",
];

let cached = null;

export function resolveResourcePath(...parts) {
  // process.resourcesPath 仅 Electron 主进程存在，缺失时跳过该候选
  const bases = [
    process.resourcesPath,
    join(process.cwd(), "resources"),
    join(__dirname, "../../resources"),
    join(__dirname, "../../../resources"),
  ].filter((base) => typeof base === "string" && base);
  for (const base of bases) {
    const candidate = join(base, ...parts);
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function resolveTrackersFile() {
  return resolveResourcePath("trackers.txt");
}

/** 读取 Tracker 名单并去重；文件缺失或过短时用内置兜底 */
export function loadTrackerList() {
  if (cached) {
    return cached;
  }
  try {
    const file = resolveTrackersFile();
    if (file) {
      const list = readFileSync(file, "utf8")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(
          (line) =>
            line &&
            !line.startsWith("#") &&
            /^(udp|https?):\/\//i.test(line),
        );
      const unique = [...new Set(list)];
      if (unique.length >= 10) {
        cached = unique;
        return cached;
      }
      console.warn(
        `[trackers] 名单仅 ${unique.length} 个，回退内置名单`,
      );
    }
  } catch (error) {
    console.warn("[trackers] 读取名单失败，回退内置名单", error?.message);
  }
  cached = [...FALLBACK_TRACKERS];
  return cached;
}

/** 给磁力链接补齐 tr 参数，避免冷门资源只靠 DHT 找节点 */
export function enrichMagnet(uri, trackers = loadTrackerList()) {
  let result = String(uri || "").trim();
  for (const tracker of trackers) {
    const encoded = encodeURIComponent(tracker);
    if (!result.includes(encoded) && !result.includes(tracker)) {
      result += `&tr=${encoded}`;
    }
  }
  return result;
}
