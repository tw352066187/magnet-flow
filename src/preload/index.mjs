import { contextBridge, ipcRenderer } from "electron";
import { exposeMpvApi } from "electron-mpv-video/preload";

exposeMpvApi();

const magnetAPI = {
  addMagnet: (magnetUri) => ipcRenderer.invoke("torrent:add", magnetUri),
  pauseTorrent: (infoHash) => ipcRenderer.invoke("torrent:pause", infoHash),
  resumeTorrent: (infoHash) => ipcRenderer.invoke("torrent:resume", infoHash),
  retryTorrent: (infoHash) => ipcRenderer.invoke("torrent:retry", infoHash),
  removeTorrent: (infoHash, deleteFiles) =>
    ipcRenderer.invoke("torrent:remove", infoHash, deleteFiles),
  selectFile: (infoHash, fileIndex) =>
    ipcRenderer.invoke("torrent:selectFile", infoHash, fileIndex),
  confirmFiles: (infoHash, indexes) =>
    ipcRenderer.invoke("torrent:confirmFiles", infoHash, indexes),
  pauseFile: (infoHash, fileIndex) =>
    ipcRenderer.invoke("torrent:pauseFile", infoHash, fileIndex),
  resumeFile: (infoHash, fileIndex) =>
    ipcRenderer.invoke("torrent:resumeFile", infoHash, fileIndex),
  removeFile: (infoHash, fileIndex) =>
    ipcRenderer.invoke("torrent:removeFile", infoHash, fileIndex),
  cancelFilePick: (infoHash) =>
    ipcRenderer.invoke("torrent:cancelFilePick", infoHash),
  listTasks: () => ipcRenderer.invoke("torrent:list"),
  resetEngineSession: () => ipcRenderer.invoke("engine:resetSession"),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  updateSettings: (patch) => ipcRenderer.invoke("settings:update", patch),
  getProxyStatus: () => ipcRenderer.invoke("settings:proxyStatus"),
  redetectProxy: () => ipcRenderer.invoke("settings:redetectProxy"),
  selectDownloadDir: () => ipcRenderer.invoke("settings:selectDir"),
  openDownloadDir: () => ipcRenderer.invoke("settings:openDir"),
  detectPlayers: () => ipcRenderer.invoke("player:detect"),
  selectPlayer: () => ipcRenderer.invoke("player:select"),
  openExternalPlayer: (streamUrl, playerPath, infoHash) =>
    ipcRenderer.invoke("player:open", streamUrl, playerPath, infoHash),
  openPlayerWindow: (infoHash, fileIndex) =>
    ipcRenderer.invoke("player:openWindow", infoHash, fileIndex),
  closePlayerWindow: () => ipcRenderer.invoke("player:closeWindow"),
  getPlayable: (infoHash, fileIndex) =>
    ipcRenderer.invoke("player:playable", infoHash, fileIndex),
  listFavorites: () => ipcRenderer.invoke("favorites:list"),
  saveFavorites: (favorites) => ipcRenderer.invoke("favorites:save", favorites),
  listHistory: () => ipcRenderer.invoke("history:list"),
  saveHistory: (item) => ipcRenderer.invoke("history:save", item),
  saveHistorySync: (item) => ipcRenderer.sendSync("history:saveSync", item),
  clearHistory: () => ipcRenderer.invoke("history:clear"),
  getPosition: (infoHash, fileIndex) =>
    ipcRenderer.invoke("history:getPosition", infoHash, fileIndex),
  getPlaybackState: (infoHash, fileIndex) =>
    ipcRenderer.invoke("history:getPlaybackState", infoHash, fileIndex),
  saveSubtitlePreference: (params) =>
    ipcRenderer.invoke("history:saveSubtitle", params),
  saveAudioPreference: (params) =>
    ipcRenderer.invoke("history:saveAudio", params),
  openSubtitle: () => ipcRenderer.invoke("dialog:openSubtitle"),
  search: (params) => ipcRenderer.invoke("search:query", params),
  popular: (params) => ipcRenderer.invoke("search:popular", params),
  streamingTop: (params) => ipcRenderer.invoke("search:streamingTop", params),
  autocomplete: (params) => ipcRenderer.invoke("search:autocomplete", params),
  recent: (params) => ipcRenderer.invoke("search:recent", params),
  collections: (params) => ipcRenderer.invoke("search:collections", params),
  collection: (params) => ipcRenderer.invoke("search:collection", params),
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
