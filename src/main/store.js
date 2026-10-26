import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { app } from "electron";

const FILE_NAMES = {
  settings: "settings.json",
  tasks: "tasks.json",
  history: "history.json",
  favorites: "favorites.json",
};

const MAX_FAVORITES = 200;

const DEFAULT_SETTINGS = {
  downloadPath: "",
  // 0 = 不限速。BT 互惠算法下上传越少越容易被远端 choke，默认不限速对下载更友好
  uploadLimit: 0,
  // 默认关闭：下完后仍做种。开启后仅在有下载任务时按 uploadLimit 上传
  stopUploadWhenIdle: false,
  downloadLimit: -1,
  listenPort: 4240,
  socksProxy: "",
  deleteOnExit: false,
  closeToTray: true,
  playerPath: "",
  maxConcurrentDownloads: 3,
  torrentClawApiKey: "",
  playerVolume: 0.8,
  // 来源抽屉上次使用的筛选条件（排序 / 中字 / 音轨 / TrueSpec）
  torrentPickFilters: {
    sortBy: "score",
    verifiedOnly: false,
    audioLang: "",
    onlyChineseSubtitle: false,
  },
};

// 历史默认上传限速（v3.6.x 及之前为 1 MB/s），用于一次性迁移存量配置
const LEGACY_DEFAULT_UPLOAD_LIMIT = 1024 * 1024;

function dataDir() {
  return app.getPath("userData");
}

function filePath(name) {
  return join(dataDir(), name);
}

function readJson(name, fallback) {
  const target = filePath(name);
  if (!existsSync(target)) {
    return fallback;
  }
  try {
    return JSON.parse(readFileSync(target, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(name, data) {
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(filePath(name), JSON.stringify(data, null, 2), "utf8");
}

function clampConcurrentDownloads(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return 3;
  }
  return Math.min(10, Math.max(1, Math.round(n)));
}

export function clampPlayerVolume(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return DEFAULT_SETTINGS.playerVolume;
  }
  return Number(Math.min(1, Math.max(0, n)).toFixed(2));
}

const TORRENT_PICK_SORT = new Set(["score", "seeders", "size"]);
const TORRENT_PICK_AUDIO = new Set(["", "zh"]);

/** 规范化来源抽屉筛选条件，非法值回落到默认 */
export function normalizeTorrentPickFilters(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    sortBy: TORRENT_PICK_SORT.has(src.sortBy) ? src.sortBy : "score",
    verifiedOnly: src.verifiedOnly === true,
    audioLang: TORRENT_PICK_AUDIO.has(src.audioLang) ? src.audioLang : "",
    onlyChineseSubtitle: src.onlyChineseSubtitle === true,
  };
}

export function loadSettings() {
  const saved = readJson(FILE_NAMES.settings, {});
  const downloadPath = saved.downloadPath || join(dataDir(), "downloads");
  const settings = {
    ...DEFAULT_SETTINGS,
    ...saved,
    downloadPath,
    closeToTray: saved.closeToTray !== false,
    stopUploadWhenIdle: saved.stopUploadWhenIdle === true,
    maxConcurrentDownloads: clampConcurrentDownloads(
      saved.maxConcurrentDownloads ?? DEFAULT_SETTINGS.maxConcurrentDownloads,
    ),
    playerVolume: clampPlayerVolume(
      saved.playerVolume ?? DEFAULT_SETTINGS.playerVolume,
    ),
    torrentPickFilters: normalizeTorrentPickFilters(saved.torrentPickFilters),
  };
  // 一次性迁移：存量配置若仍是旧默认 1 MB/s（且用户未手动调整过标记），改为不限速
  if (
    saved.uploadLimitMigrated !== true &&
    saved.uploadLimit === LEGACY_DEFAULT_UPLOAD_LIMIT
  ) {
    settings.uploadLimit = 0;
    settings.uploadLimitMigrated = true;
    console.info("[settings] 上传限速已从旧默认 1 MB/s 迁移为不限速");
    writeJson(FILE_NAMES.settings, settings);
  }
  return settings;
}

export function saveSettings(settings) {
  writeJson(FILE_NAMES.settings, settings);
}

export function loadTasks() {
  return readJson(FILE_NAMES.tasks, []);
}

export function saveTasks(tasks) {
  writeJson(FILE_NAMES.tasks, tasks);
}

export function loadHistory() {
  return readJson(FILE_NAMES.history, []);
}

export function saveHistory(history) {
  writeJson(FILE_NAMES.history, history);
}

export function loadFavorites() {
  const saved = readJson(FILE_NAMES.favorites, []);
  return Array.isArray(saved) ? saved.slice(0, MAX_FAVORITES) : [];
}

/** 整表写回。只校验数组、截断长度、去掉种子列表，不去重。 */
export function saveFavorites(payload) {
  let favorites = payload;
  if (typeof payload === "string") {
    try {
      favorites = JSON.parse(payload);
    } catch {
      favorites = [];
    }
  }
  const list = Array.isArray(favorites) ? favorites : [];
  const next = list.slice(0, MAX_FAVORITES).flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return [];
    }
    const record = { ...item };
    delete record.torrents;
    return [record];
  });
  writeJson(FILE_NAMES.favorites, next);
  return next;
}
