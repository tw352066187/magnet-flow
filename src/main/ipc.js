import { BrowserWindow, dialog, shell } from "electron";
import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import {
  addMagnet,
  pauseTorrent,
  resumeTorrent,
  removeTorrent,
  selectFile,
  confirmFiles,
  pauseFile,
  resumeFile,
  removeFile,
  cancelFilePick,
  listTasks,
  persistableTasks,
  applyUploadLimit,
  applyStopUploadWhenIdle,
  applyDownloadLimit,
  applyMaxConcurrentDownloads,
  applySocksProxy,
  getProxyStatus,
  redetectAndRestartProxy,
  getTorrentLocation,
  getPlayableBytes,
  retryTorrent,
  resetEngineSession,
} from "./torrent/engine.js";
import {
  loadSettings,
  saveSettings,
  saveTasks,
  loadHistory,
  saveHistory,
  loadFavorites,
  saveFavorites,
  clampPlayerVolume,
  normalizeTorrentPickFilters,
} from "./store.js";
import { detectPlayers, openExternalPlayer } from "./player/external.js";
import { closePlayerWindow, openPlayerWindow } from "./player-window.js";
import {
  autocomplete as torrentClawAutocomplete,
  getCollection,
  getCollections,
  getPopular,
  getRecent,
  getStreamingTop,
  searchContent,
} from "./torrentclaw/client.js";

let mainWindow = null;
let settings = null;

function normalizeHistoryItem(item) {
  const next = {
    ...item,
    infoHash: String(item.infoHash || "").toLowerCase(),
    fileIndex: Number(item.fileIndex) || 0,
    currentTime: Math.max(0, Number(item.currentTime) || 0),
    duration: Math.max(0, Number(item.duration) || 0),
  };
  const updatedAt = Number(item.updatedAt);
  if (Number.isFinite(updatedAt) && updatedAt > 0) {
    next.updatedAt = updatedAt;
  }
  if (item?.subtitleManual != null) {
    next.subtitleManual = Boolean(item.subtitleManual);
  }
  if (item?.subtitleId != null && item.subtitleId !== "") {
    next.subtitleId = String(item.subtitleId);
  }
  if (item?.audioManual != null) {
    next.audioManual = Boolean(item.audioManual);
  }
  if (item?.audioId != null && item.audioId !== "") {
    next.audioId = String(item.audioId);
  }
  return next;
}

function isSameHistoryEntry(entry, infoHash, fileIndex) {
  return (
    String(entry.infoHash || "").toLowerCase() ===
      String(infoHash || "").toLowerCase() &&
    Number(entry.fileIndex) === Number(fileIndex)
  );
}

function findHistoryEntry(infoHash, fileIndex) {
  return loadHistory().find((entry) =>
    isSameHistoryEntry(entry, infoHash, fileIndex),
  );
}

function broadcastHistoryUpdate(history) {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send("history:update", history);
    }
  }
}

function getPlaybackState(infoHash, fileIndex) {
  const item = findHistoryEntry(infoHash, fileIndex);
  return {
    currentTime: item?.currentTime || 0,
    subtitleManual: Boolean(item?.subtitleManual),
    subtitleId: String(item?.subtitleId || ""),
    audioManual: Boolean(item?.audioManual),
    audioId: String(item?.audioId || ""),
  };
}

function upsertHistoryItem(item) {
  const incoming = item || {};
  if (!String(incoming.infoHash || "").trim()) {
    return loadHistory();
  }
  const existing = findHistoryEntry(incoming.infoHash, incoming.fileIndex);
  const normalized = normalizeHistoryItem({
    ...existing,
    ...incoming,
  });
  const history = loadHistory().filter(
    (entry) =>
      !isSameHistoryEntry(entry, normalized.infoHash, normalized.fileIndex),
  );
  history.unshift({ ...normalized, updatedAt: Date.now() });
  const next = history.slice(0, 50);
  saveHistory(next);
  broadcastHistoryUpdate(next);
  return next;
}

function upsertSubtitlePreference(params = {}) {
  const infoHash = String(params.infoHash || "").trim();
  const fileIndex = Number(params.fileIndex) || 0;
  if (!infoHash) {
    return loadHistory();
  }
  const existing = findHistoryEntry(infoHash, fileIndex) || {
    infoHash,
    fileIndex,
    currentTime: 0,
    duration: 0,
  };
  return upsertHistoryItem({
    ...existing,
    magnetUri: params.magnetUri || existing.magnetUri,
    name: params.name || existing.name,
    fileName: params.fileName || existing.fileName,
    subtitleManual: Boolean(params.subtitleManual),
    subtitleId: String(params.subtitleId || "off"),
  });
}

function upsertAudioPreference(params = {}) {
  const infoHash = String(params.infoHash || "").trim();
  const fileIndex = Number(params.fileIndex) || 0;
  if (!infoHash) {
    return loadHistory();
  }
  const existing = findHistoryEntry(infoHash, fileIndex) || {
    infoHash,
    fileIndex,
    currentTime: 0,
    duration: 0,
  };
  return upsertHistoryItem({
    ...existing,
    magnetUri: params.magnetUri || existing.magnetUri,
    name: params.name || existing.name,
    fileName: params.fileName || existing.fileName,
    audioManual: Boolean(params.audioManual),
    audioId: String(params.audioId || ""),
  });
}

function removeHistoryByInfoHash(infoHash) {
  const hash = String(infoHash || "").toLowerCase();
  const next = loadHistory().filter(
    (entry) => String(entry.infoHash || "").toLowerCase() !== hash,
  );
  saveHistory(next);
  broadcastHistoryUpdate(next);
  return next;
}

export function setMainWindow(win) {
  mainWindow = win;
}

export function getMainWindow() {
  return mainWindow;
}

function parentWindow(event) {
  return BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
}

export function getSettings() {
  return settings;
}

export function setSettings(next) {
  settings = next;
}

function broadcast(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

function persistTasks() {
  saveTasks(persistableTasks());
}

let persistTimer = null;
export function createBroadcast() {
  return (channel, payload) => {
    broadcast(channel, payload);
    if (channel === "torrent:update" && !persistTimer) {
      persistTimer = setTimeout(() => {
        persistTimer = null;
        persistTasks();
      }, 3000);
    }
  };
}

export function registerIpc(ipcMain) {
  ipcMain.handle("torrent:add", async (_event, magnetUri) => {
    const task = await addMagnet(magnetUri, {
      downloadPath: settings.downloadPath,
    });
    persistTasks();
    return task;
  });

  ipcMain.handle("torrent:pause", (_event, infoHash) => pauseTorrent(infoHash));
  ipcMain.handle("torrent:resume", (_event, infoHash) =>
    resumeTorrent(infoHash),
  );
  ipcMain.handle("torrent:retry", async (_event, infoHash) => {
    const task = await retryTorrent(infoHash);
    persistTasks();
    return task;
  });
  ipcMain.handle("torrent:remove", async (_event, infoHash, deleteFiles) => {
    const result = await removeTorrent(infoHash, deleteFiles);
    removeHistoryByInfoHash(infoHash);
    persistTasks();
    return result;
  });
  ipcMain.handle("torrent:selectFile", async (_event, infoHash, fileIndex) => {
    const task = await selectFile(infoHash, fileIndex);
    persistTasks();
    return task;
  });
  ipcMain.handle("torrent:confirmFiles", async (_event, infoHash, indexes) => {
    const task = await confirmFiles(infoHash, indexes);
    persistTasks();
    return task;
  });
  ipcMain.handle("torrent:pauseFile", async (_event, infoHash, fileIndex) => {
    const task = await pauseFile(infoHash, fileIndex);
    persistTasks();
    return task;
  });
  ipcMain.handle("torrent:resumeFile", async (_event, infoHash, fileIndex) => {
    const task = await resumeFile(infoHash, fileIndex);
    persistTasks();
    return task;
  });
  ipcMain.handle("torrent:removeFile", async (_event, infoHash, fileIndex) => {
    const result = await removeFile(infoHash, fileIndex);
    persistTasks();
    return result;
  });
  ipcMain.handle("torrent:cancelFilePick", async (_event, infoHash) => {
    const result = await cancelFilePick(infoHash);
    persistTasks();
    return result;
  });
  ipcMain.handle("torrent:list", () => listTasks());

  ipcMain.handle("settings:get", () => settings);
  ipcMain.handle("settings:proxyStatus", () => getProxyStatus());
  ipcMain.handle("settings:redetectProxy", () => redetectAndRestartProxy());
  ipcMain.handle("settings:update", async (_event, patch) => {
    const prevSocks = settings.socksProxy;
    const next = { ...settings, ...patch };
    if (patch.maxConcurrentDownloads != null) {
      next.maxConcurrentDownloads = Math.min(
        10,
        Math.max(1, Math.round(Number(next.maxConcurrentDownloads) || 3)),
      );
    }
    if (patch.playerVolume != null) {
      next.playerVolume = clampPlayerVolume(patch.playerVolume);
    }
    if (patch.torrentPickFilters != null) {
      next.torrentPickFilters = normalizeTorrentPickFilters(
        patch.torrentPickFilters,
      );
    }
    if (patch.stopUploadWhenIdle != null) {
      next.stopUploadWhenIdle = Boolean(patch.stopUploadWhenIdle);
    }
    settings = next;
    saveSettings(settings);
    if (patch.uploadLimit != null) {
      applyUploadLimit(settings.uploadLimit);
    }
    if (patch.stopUploadWhenIdle != null) {
      applyStopUploadWhenIdle(settings.stopUploadWhenIdle).catch((error) => {
        console.error("应用无下载关闭上行失败", error);
      });
    }
    if (patch.downloadLimit != null) {
      applyDownloadLimit(settings.downloadLimit);
    }
    if (patch.maxConcurrentDownloads != null) {
      applyMaxConcurrentDownloads(settings.maxConcurrentDownloads).catch(
        (error) => {
          console.error("应用同时下载数量失败", error);
        },
      );
    }
    const nextSocks = String(settings.socksProxy || "").trim();
    if (
      patch.socksProxy != null &&
      nextSocks !== String(prevSocks || "").trim()
    ) {
      await applySocksProxy(settings.socksProxy);
    }
    return settings;
  });
  ipcMain.handle("player:openWindow", async (_event, infoHash, fileIndex) => {
    return openPlayerWindow(infoHash, fileIndex);
  });
  ipcMain.handle("player:closeWindow", async () => {
    await closePlayerWindow();
    return { ok: true };
  });
  ipcMain.handle("player:playable", (_event, infoHash, fileIndex) =>
    getPlayableBytes(infoHash, fileIndex),
  );

  ipcMain.handle("settings:selectDir", async (event) => {
    const result = await dialog.showOpenDialog(parentWindow(event), {
      title: "选择下载目录",
      defaultPath: settings.downloadPath,
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || !result.filePaths[0]) {
      return settings;
    }
    settings = { ...settings, downloadPath: result.filePaths[0] };
    saveSettings(settings);
    return settings;
  });

  ipcMain.handle("engine:resetSession", async () => {
    await closePlayerWindow();
    const result = await resetEngineSession();
    persistTasks();
    return result;
  });

  ipcMain.handle("settings:openDir", async () => {
    const dir = settings?.downloadPath;
    if (!dir) {
      throw new Error("未指定下载保存目录");
    }
    if (!existsSync(dir)) {
      throw new Error("下载目录不存在");
    }
    const errMsg = await shell.openPath(dir);
    if (errMsg) {
      throw new Error(errMsg);
    }
    return { ok: true };
  });

  ipcMain.handle("player:detect", () => detectPlayers());
  ipcMain.handle("player:select", async (event) => {
    const result = await dialog.showOpenDialog(parentWindow(event), {
      title: "选择外部播放器",
      filters: [{ name: "可执行文件", extensions: ["exe"] }],
      properties: ["openFile"],
    });
    if (
      result.canceled ||
      !result.filePaths[0] ||
      !existsSync(result.filePaths[0])
    ) {
      return settings;
    }
    settings = { ...settings, playerPath: result.filePaths[0] };
    saveSettings(settings);
    return settings;
  });
  ipcMain.handle(
    "player:open",
    async (_event, streamUrl, playerPath, infoHash) => {
      const path = playerPath || settings.playerPath;
      const detected = detectPlayers();
      const chosenPlayer = path || detected[0]?.path;
      let target = streamUrl;

      if (infoHash) {
        const loc = getTorrentLocation(infoHash);
        if (loc?.type === "file" && loc.path && existsSync(loc.path)) {
          target = loc.path;
        }
      }

      if (chosenPlayer) {
        return openExternalPlayer(chosenPlayer, target);
      }

      if (
        target &&
        !target.startsWith("http://") &&
        !target.startsWith("https://") &&
        existsSync(target)
      ) {
        const errMsg = await shell.openPath(target);
        if (errMsg) {
          throw new Error(`打开文件失败: ${errMsg}`);
        }
        return { ok: true };
      }

      throw new Error("未找到外部播放器，请在设置中指定路径");
    },
  );

  ipcMain.handle("favorites:list", () => loadFavorites());
  ipcMain.handle("favorites:save", (_event, favorites) => {
    return saveFavorites(favorites);
  });

  ipcMain.handle("history:list", () => loadHistory());
  ipcMain.handle("history:save", (_event, item) => {
    return upsertHistoryItem(item);
  });
  ipcMain.on("history:saveSync", (event, item) => {
    event.returnValue = upsertHistoryItem(item);
  });
  ipcMain.handle("history:clear", () => {
    saveHistory([]);
    broadcastHistoryUpdate([]);
    return [];
  });
  ipcMain.handle("history:getPosition", (_event, infoHash, fileIndex) => {
    const item = findHistoryEntry(infoHash, fileIndex);
    return item?.currentTime || 0;
  });
  ipcMain.handle("history:getPlaybackState", (_event, infoHash, fileIndex) => {
    return getPlaybackState(infoHash, fileIndex);
  });
  ipcMain.handle("history:saveSubtitle", (_event, params) => {
    return upsertSubtitlePreference(params || {});
  });
  ipcMain.handle("history:saveAudio", (_event, params) => {
    return upsertAudioPreference(params || {});
  });

  ipcMain.handle("search:query", async (_event, params) => {
    return searchContent(params || {}, settings?.torrentClawApiKey);
  });
  ipcMain.handle("search:popular", async (_event, params) => {
    return getPopular(params || {}, settings?.torrentClawApiKey);
  });
  ipcMain.handle("search:streamingTop", async (_event, params) => {
    return getStreamingTop(params || {}, settings?.torrentClawApiKey);
  });
  ipcMain.handle("search:autocomplete", async (_event, params) => {
    return torrentClawAutocomplete(params || {}, settings?.torrentClawApiKey);
  });
  ipcMain.handle("search:recent", async (_event, params) => {
    return getRecent(params || {}, settings?.torrentClawApiKey);
  });
  ipcMain.handle("search:collections", async (_event, params) => {
    return getCollections(params || {}, settings?.torrentClawApiKey);
  });
  ipcMain.handle("search:collection", async (_event, params) => {
    return getCollection(params || {}, settings?.torrentClawApiKey);
  });

  ipcMain.handle("dialog:openSubtitle", async (event) => {
    const result = await dialog.showOpenDialog(parentWindow(event), {
      title: "选择字幕文件",
      filters: [{ name: "字幕", extensions: ["vtt", "srt"] }],
      properties: ["openFile"],
    });
    if (result.canceled || !result.filePaths[0]) {
      return null;
    }
    const filePath = result.filePaths[0];
    return {
      name: basename(filePath),
      path: filePath,
      content: readFileSync(filePath, "utf8"),
    };
  });
}
