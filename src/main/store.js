import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { app } from "electron";

const FILE_NAMES = {
  settings: "settings.json",
  tasks: "tasks.json",
  history: "history.json",
};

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
