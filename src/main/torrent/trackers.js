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
 * 核心兜底名单：高可用公共 UDP+HTTPS Trackers
 */
const FALLBACK_TRACKERS = [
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

const UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 小时检查更新一次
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

/**
 * 获取 Trackers 路径。
 * 优先使用 userData 中动态更新的最新名单；若不存在或条目过少，则回退到静态 resources/trackers.txt。
 */
export function resolveTrackersFile() {
  const userFile = getUserTrackersPath();
  if (userFile && existsSync(userFile)) {
    try {
      const content = readFileSync(userFile, "utf8");
      const lines = content
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith("#"));
      if (lines.length >= 10) {
        return userFile;
      }
    } catch {
      // ignore
    }
  }
  return resolveResourcePath("trackers.txt");
}

/** 读取 Tracker 名单并去重；文件缺失或过短时用内置兜底 */
export function loadTrackerList() {
  if (cached) {
    return cached;
  }
  try {
    const file = resolveTrackersFile();
    if (file && existsSync(file)) {
      const list = readFileSync(file, "utf8")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(
          (line) =>
            line && !line.startsWith("#") && /^(udp|https?):\/\//i.test(line),
        );
      const unique = [...new Set(list)];
      if (unique.length >= 10) {
        cached = unique;
        return cached;
      }
      console.warn(`[trackers] 名单仅 ${unique.length} 个，回退内置名单`);
    }
  } catch (error) {
    console.warn("[trackers] 读取名单失败，回退内置名单", error?.message);
  }
  cached = [...FALLBACK_TRACKERS];
  return cached;
}

/**
 * 给磁力链接补齐核心 tr 参数（默认仅保留前 12 个最高优先级的 Tracker）。
 * 既确保冷门资源有核心节点可用，又防止磁力 URI 膨胀数千字节；全量 Trackers 已由 rqbit --trackers-filename 负责。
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
 * 异步静默检查并更新 Trackers（24 小时冷却周期，不阻塞主流程）
 */
export async function updateTrackersSilently() {
  const userFile = getUserTrackersPath();
  if (!userFile) {
    return false;
  }

  // 冷却检查：如果 24 小时内刚更新过，跳过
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
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          line && !line.startsWith("#") && /^(udp|https?):\/\//i.test(line),
      );
    const merged = [...new Set([...FALLBACK_TRACKERS, ...lines])];
    if (merged.length < 10) {
      return false;
    }

    mkdirSync(dirname(userFile), { recursive: true });
    writeFileSync(userFile, merged.join("\n") + "\n", "utf8");
    cached = merged;
    console.info(
      `[trackers] 动态更新 Trackers 成功，共 ${merged.length} 个（已写入 ${userFile}）`,
    );
    return true;
  } catch (err) {
    console.warn("[trackers] 写入更新 Trackers 失败", err?.message);
    return false;
  }
}
