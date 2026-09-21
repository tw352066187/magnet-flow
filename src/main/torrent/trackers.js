import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "electron";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * 固定锚点（UDP/HTTPS 优先）。
 * 会排在名单最前，供 enrichMagnet 取前 12 条；文件缺失时也作兜底。
 */
const ANCHOR_TRACKERS = [
  "udp://tracker.opentrackr.org:1337/announce",
  "http://tracker.opentrackr.org:1337/announce",
  "https://tracker.opentrackr.org:1337/announce",
  "udp://open.stealth.si:80/announce",
  "udp://tracker.torrent.eu.org:451/announce",
  "udp://exodus.desync.com:6969/announce",
  "udp://open.demonii.com:1337/announce",
  "udp://explodie.org:6969/announce",
  "udp://tracker.qu.ax:6969/announce",
  "https://tracker.bt4g.com:443/announce",
  "https://tracker.nekomi.cn:443/announce",
];

const REMOTE_TRACKER_URLS = [
  "https://cdn.jsdelivr.net/gh/XIU2/TrackersListCollection/best.txt",
  "https://cf.trackerslist.com/best.txt",
  "https://fastly.jsdelivr.net/gh/XIU2/TrackersListCollection/best.txt",
];

const UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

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

function getUserTrackersPath() {
  try {
    if (app && typeof app.getPath === "function") {
      return join(app.getPath("userData"), "trackers.txt");
    }
  } catch {
    // 尚未初始化或在非 Electron 环境下运行
  }
  return null;
}

function parseTrackerLines(text = "") {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line && !line.startsWith("#") && /^(udp|https?):\/\//i.test(line),
    );
}

/** 锚点在前，远端精选在后，去重。不与过期旧名单拼接。 */
function mergeTrackerList(remoteLines = []) {
  return [...new Set([...ANCHOR_TRACKERS, ...remoteLines])];
}

/**
 * 优先用 userData 里上次拉到的名单（下次启动才交给 rqbit）。
 * 不存在或过短则回退 resources/trackers.txt。
 */
export function resolveTrackersFile() {
  const userFile = getUserTrackersPath();
  if (userFile && existsSync(userFile)) {
    try {
      const lines = parseTrackerLines(readFileSync(userFile, "utf8"));
      if (lines.length >= 10) {
        return userFile;
      }
    } catch {
      // ignore
    }
  }
  return resolveResourcePath("trackers.txt");
}

/** 读取 Tracker 名单并去重；文件缺失或过短时用锚点兜底 */
export function loadTrackerList() {
  if (cached) {
    return cached;
  }
  try {
    const file = resolveTrackersFile();
    if (file && existsSync(file)) {
      const unique = [
        ...new Set(parseTrackerLines(readFileSync(file, "utf8"))),
      ];
      if (unique.length >= 10) {
        cached = unique;
        return cached;
      }
      console.warn(`[trackers] 名单仅 ${unique.length} 个，回退内置锚点`);
    }
  } catch (error) {
    console.warn("[trackers] 读取名单失败，回退内置锚点", error?.message);
  }
  cached = [...ANCHOR_TRACKERS];
  return cached;
}

/**
 * 只往磁力补前 12 条（锚点优先）。
 * 全量名单由 rqbit --trackers-filename 负责，避免 URI 膨胀。
 */
export function enrichMagnet(
  uri,
  trackers = loadTrackerList(),
  maxTrackers = 12,
) {
  let result = String(uri || "").trim();
  const primaryList = Array.isArray(trackers)
    ? trackers.slice(0, maxTrackers)
    : [];
  for (const tracker of primaryList) {
    const encoded = encodeURIComponent(tracker);
    if (!result.includes(encoded) && !result.includes(tracker)) {
      result += `&tr=${encoded}`;
    }
  }
  return result;
}

/**
 * 后台拉取 XIU2 best.txt，写入 userData。
 * 24 小时冷却；失败静默跳过。当次 rqbit 不会重载该文件。
 */
export async function updateTrackersSilently() {
  const userFile = getUserTrackersPath();
  if (!userFile) {
    return false;
  }

  try {
    if (existsSync(userFile)) {
      const stat = statSync(userFile);
      if (Date.now() - stat.mtimeMs < UPDATE_INTERVAL_MS) {
        return false;
      }
    }
  } catch {
    // 忽略检测错误
  }

  let text = "";
  for (const url of REMOTE_TRACKER_URLS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        text = await res.text();
        if (text && text.length > 200) {
          break;
        }
      }
    } catch {
      // 尝试下一个镜像
    }
  }

  if (!text) {
    return false;
  }

  try {
    const merged = mergeTrackerList(parseTrackerLines(text));
    if (merged.length < 10) {
      return false;
    }

    mkdirSync(dirname(userFile), { recursive: true });
    writeFileSync(userFile, merged.join("\n") + "\n", "utf8");
    // 仅影响本进程后续 enrichMagnet；rqbit 仍用启动时的 --trackers-filename
    cached = merged;
    console.info(
      `[trackers] 已更新名单 ${merged.length} 条，下次启动生效（${userFile}）`,
    );
    return true;
  } catch (err) {
    console.warn("[trackers] 写入更新 Trackers 失败", err?.message);
    return false;
  }
}
