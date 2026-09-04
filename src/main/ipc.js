import { BrowserWindow, dialog, shell } from "electron";
import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import {
  addMagnet,
  pauseTorrent,
  resumeTorrent,
  removeTorrent,
  selectFile,
  listTasks,
  persistableTasks,
  applyUploadLimit,
  focusTorrent,
  unfocusTorrents,
  getTorrentLocation,
} from "./torrent/engine.js";
import {
  loadSettings,
  saveSettings,
  saveTasks,
  loadHistory,
  saveHistory,
} from "./store.js";
import { detectPlayers, openExternalPlayer } from "./player/external.js";
import { closePlayerWindow, openPlayerWindow } from "./player-window.js";

let mainWindow = null;
let settings = null;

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
    if (channel === "torrent:update") {
      clearTimeout(persistTimer);
      persistTimer = setTimeout(persistTasks, 3000);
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
  ipcMain.handle("torrent:focus", (_event, infoHash) => focusTorrent(infoHash));
  ipcMain.handle("torrent:unfocus", () => unfocusTorrents());
  ipcMain.handle("torrent:remove", async (_event, infoHash, deleteFiles) => {
    const result = await removeTorrent(infoHash, deleteFiles);
    persistTasks();
    return result;
  });
  ipcMain.handle("torrent:openFolder", async (_event, infoHash) => {
    const loc = getTorrentLocation(infoHash);
    if (loc?.path) {
      if (loc.type === "file") {
        shell.showItemInFolder(loc.path);
      } else {
        await shell.openPath(loc.path);
      }
      return { ok: true };
    }
    if (settings?.downloadPath && existsSync(settings.downloadPath)) {
      await shell.openPath(settings.downloadPath);
      return { ok: true };
    }
    throw new Error("未找到对应文件或下载目录");
  });
  ipcMain.handle("torrent:selectFile", (_event, infoHash, fileIndex) => {
    const task = selectFile(infoHash, fileIndex);
    persistTasks();
    return task;
  });
  ipcMain.handle("torrent:list", () => listTasks());

  ipcMain.handle("settings:get", () => settings);
  ipcMain.handle("settings:update", (_event, patch) => {
    settings = { ...settings, ...patch };
    saveSettings(settings);
    if (patch.uploadLimit != null) {
      applyUploadLimit(settings.uploadLimit);
    }
    return settings;
  });
  ipcMain.handle("player:openWindow", async (_event, infoHash, fileIndex) => {
    return openPlayerWindow(infoHash, fileIndex);
  });
  ipcMain.handle("player:closeWindow", () => {
    closePlayerWindow();
    return { ok: true };
  });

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
  ipcMain.handle("player:open", (_event, streamUrl, playerPath) => {
    const path = playerPath || settings.playerPath;
    const detected = detectPlayers();
    return openExternalPlayer(path || detected[0]?.path, streamUrl);
  });

  ipcMain.handle("history:list", () => loadHistory());
  ipcMain.handle("history:save", (_event, item) => {
    const history = loadHistory().filter(
      (entry) =>
        !(
          entry.infoHash === item.infoHash && entry.fileIndex === item.fileIndex
        ),
    );
    history.unshift({ ...item, updatedAt: Date.now() });
    saveHistory(history.slice(0, 50));
    return history.slice(0, 50);
  });
  ipcMain.handle("history:clear", () => {
    saveHistory([]);
    return [];
  });
  ipcMain.handle("history:getPosition", (_event, infoHash, fileIndex) => {
    const item = loadHistory().find(
      (entry) => entry.infoHash === infoHash && entry.fileIndex === fileIndex,
    );
    return item?.currentTime || 0;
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
