import { contextBridge, ipcRenderer } from "electron";
import { exposeMpvApi } from "electron-mpv-video/preload";

exposeMpvApi();

const magnetAPI = {
  addMagnet: (magnetUri) => ipcRenderer.invoke("torrent:add", magnetUri),
  pauseTorrent: (infoHash) => ipcRenderer.invoke("torrent:pause", infoHash),
  resumeTorrent: (infoHash) => ipcRenderer.invoke("torrent:resume", infoHash),
  retryTorrent: (infoHash) => ipcRenderer.invoke("torrent:retry", infoHash),
  focusTorrent: (infoHash) => ipcRenderer.invoke("torrent:focus", infoHash),
  unfocusTorrents: () => ipcRenderer.invoke("torrent:unfocus"),
  removeTorrent: (infoHash, deleteFiles) =>
    ipcRenderer.invoke("torrent:remove", infoHash, deleteFiles),
  openFolder: (infoHash) => ipcRenderer.invoke("torrent:openFolder", infoHash),
  selectFile: (infoHash, fileIndex) =>
    ipcRenderer.invoke("torrent:selectFile", infoHash, fileIndex),
  listTasks: () => ipcRenderer.invoke("torrent:list"),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  updateSettings: (patch) => ipcRenderer.invoke("settings:update", patch),
  selectDownloadDir: () => ipcRenderer.invoke("settings:selectDir"),
  detectPlayers: () => ipcRenderer.invoke("player:detect"),
  selectPlayer: () => ipcRenderer.invoke("player:select"),
  openExternalPlayer: (streamUrl, playerPath, infoHash) =>
    ipcRenderer.invoke("player:open", streamUrl, playerPath, infoHash),
  openPlayerWindow: (infoHash, fileIndex) =>
    ipcRenderer.invoke("player:openWindow", infoHash, fileIndex),
  closePlayerWindow: () => ipcRenderer.invoke("player:closeWindow"),
  listHistory: () => ipcRenderer.invoke("history:list"),
  saveHistory: (item) => ipcRenderer.invoke("history:save", item),
  saveHistorySync: (item) => ipcRenderer.sendSync("history:saveSync", item),
  clearHistory: () => ipcRenderer.invoke("history:clear"),
  getPosition: (infoHash, fileIndex) =>
    ipcRenderer.invoke("history:getPosition", infoHash, fileIndex),
  openSubtitle: () => ipcRenderer.invoke("dialog:openSubtitle"),
  onTaskUpdate: (callback) => {
    const listener = (_event, tasks) => callback(tasks);
    ipcRenderer.on("torrent:update", listener);
    return () => ipcRenderer.removeListener("torrent:update", listener);
  },
  onHistoryUpdate: (callback) => {
    const listener = (_event, history) => callback(history);
    ipcRenderer.on("history:update", listener);
    return () => ipcRenderer.removeListener("history:update", listener);
  },
};

contextBridge.exposeInMainWorld("magnetAPI", magnetAPI);
