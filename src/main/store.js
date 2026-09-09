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
  uploadLimit: 1024 * 1024,
  downloadLimit: -1,
  listenPort: 4240,
  socksProxy: "",
  deleteOnExit: false,
  closeToTray: true,
  playerPath: "",
  maxConcurrentDownloads: 3,
  torrentClawApiKey: "",
};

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

export function loadSettings() {
  const saved = readJson(FILE_NAMES.settings, {});
  const downloadPath = saved.downloadPath || join(dataDir(), "downloads");
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    downloadPath,
    closeToTray: saved.closeToTray !== false,
    maxConcurrentDownloads: clampConcurrentDownloads(
      saved.maxConcurrentDownloads ?? DEFAULT_SETTINGS.maxConcurrentDownloads,
    ),
  };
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
