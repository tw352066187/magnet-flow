import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import WebTorrent from "webtorrent";
import {
  classifyFiles,
  pickDefaultVideo,
  buildStreamUrl,
  isHtml5Friendly,
} from "./stream.js";
import {
  getCachedTorrentPath,
  removeTorrentCache,
  saveTorrentCache,
} from "./metadata-cache.js";

const METADATA_TIMEOUT = 90_000;
const STATS_INTERVAL = 1000;

const PLAY_HEAD_BYTES = 8 * 1024 * 1024;
const PLAY_TAIL_BYTES = 512 * 1024;

const PUBLIC_TRACKERS = [
  "udp://tracker.opentrackr.org:1337/announce",
  "udp://open.stealth.si:80/announce",
  "udp://tracker.torrent.eu.org:451/announce",
  "udp://exodus.desync.com:6969/announce",
  "udp://open.demonii.com:1337/announce",
  "udp://tracker.openbittorrent.com:6969/announce",
  "udp://explodie.org:6969/announce",
  "udp://tracker.moeking.me:6969/announce",
  "http://tracker.opentrackr.org:1337/announce",
  "wss://tracker.openwebtorrent.com",
  "wss://tracker.webtorrent.dev",
];

let client = null;
let server = null;
let serverPort = 0;
let downloadPath = "";
let broadcast = () => {};
let statsTimer = null;
const torrents = new Map();
const autoPaused = new Set();

function parseInfoHash(magnetUri) {
  const match = String(magnetUri).match(/xt=urn:btih:([a-zA-Z0-9]+)/i);
  return match ? match[1].toLowerCase() : "";
}

function parseDisplayName(magnetUri) {
  const match = String(magnetUri).match(/[?&]dn=([^&]+)/i);
  if (!match) {
    return "";
  }
  try {
    return decodeURIComponent(match[1].replace(/\+/g, " "));
  } catch {
    return match[1];
  }
}

function enrichMagnet(uri) {
  let result = uri.trim();
  for (const tracker of PUBLIC_TRACKERS) {
    const encoded = encodeURIComponent(tracker);
    if (!result.includes(encoded) && !result.includes(tracker)) {
      result += `&tr=${encoded}`;
    }
  }
  return result;
}

function resolveTorrentId(infoHash, magnetUri) {
  const cachedPath = getCachedTorrentPath(infoHash);
  if (cachedPath) {
    return cachedPath;
  }
  return enrichMagnet(magnetUri);
}

function cacheTorrentMetadata(record) {
  const torrent = record?.torrent;
  if (!torrent?.torrentFile || !record.infoHash) {
    return;
  }
  saveTorrentCache(record.infoHash, torrent.torrentFile);
}

function waitForReady(torrent, timeoutMs) {
  if (torrent.ready) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("获取种子元数据超时，可继续等待或检查网络"));
    }, timeoutMs);
    const onReady = () => {
      clearTimeout(timer);
      torrent.off("error", onError);
      resolve();
    };
    const onError = (error) => {
      clearTimeout(timer);
      torrent.off("ready", onReady);
      reject(error);
    };
    torrent.once("ready", onReady);
    torrent.once("error", onError);
  });
}

function selectOnly(torrent, fileIndex) {
  torrent.files.forEach((file, index) => {
    if (index === fileIndex) {
      file.select(1);
    } else {
      file.deselect();
    }
  });
}

function tailPieceRange(file, torrent) {
  const start = file._startPiece;
  const end = file._endPiece;
  const tailPieces = Math.max(
    2,
    Math.ceil(PLAY_TAIL_BYTES / torrent.pieceLength),
  );
  return {
    from: Math.max(start, end - tailPieces + 1),
    to: end,
  };
}

function countDonePieces(torrent, from, to) {
  if (!torrent.bitfield) {
    return 0;
  }
  let done = 0;
  for (let index = from; index <= to; index += 1) {
    if (torrent.bitfield.get(index)) {
      done += 1;
    }
  }
  return done;
}

// 片头优先；MP4 还必须拉到文件尾（moov），否则解不出时长
function prioritizeStreaming(torrent, fileIndex) {
  selectOnly(torrent, fileIndex);
  const file = torrent.files[fileIndex];
  if (!file || !torrent.pieceLength) {
    return;
  }
  const start = file._startPiece;
  const end = file._endPiece;
  const headPieces = Math.max(
    1,
    Math.ceil(PLAY_HEAD_BYTES / torrent.pieceLength),
  );
  torrent.critical(start, Math.min(end, start + headPieces - 1));
  const tail = tailPieceRange(file, torrent);
  if (tail.from > start) {
    torrent.select(tail.from, tail.to, 10);
    torrent.critical(tail.from, tail.to);
  }
}

function snapshotOf(record) {
  const torrent = record.torrent;
  const classified = torrent.ready
    ? classifyFiles(torrent.files)
    : { videos: [], subtitles: [], all: [] };
  const selected = torrent.ready
    ? torrent.files[record.selectedFileIndex] ||
      torrent.files[classified.videos[0]?.index]
    : null;

  let status = record.status;
  if (record.errorMessage) {
    status = "error";
  } else if (record.userPaused || torrent.paused) {
    status = "paused";
  } else if (torrent.done) {
    status = "done";
  } else if (!torrent.ready) {
    status = "metadata";
  } else if (torrent.numPeers === 0 && torrent.progress < 1) {
    status = "stalled";
  } else {
    status = "downloading";
  }

  return {
    infoHash: record.infoHash,
    magnetUri: record.magnetUri,
    name: torrent.name || record.name || record.infoHash,
    progress: torrent.progress || 0,
    downloadSpeed:
      record.userPaused || torrent.paused ? 0 : torrent.downloadSpeed || 0,
    uploadSpeed: torrent.uploadSpeed || 0,
    numPeers: torrent.numPeers || 0,
    downloaded: torrent.downloaded || 0,
    uploaded: torrent.uploaded || 0,
    length: torrent.length || 0,
    timeRemaining: torrent.timeRemaining || 0,
    status,
    errorMessage: record.errorMessage || "",
    ready: Boolean(torrent.ready),
    files: classified.all,
    videos: classified.videos,
    subtitles: classified.subtitles.map((item) => {
      const file = torrent.files[item.index];
      return {
        ...item,
        streamUrl: file && serverPort ? buildStreamUrl(serverPort, file) : "",
      };
    }),
    selectedFileIndex: selected
      ? torrent.files.indexOf(selected)
      : record.selectedFileIndex,
    selectedFileName: selected ? selected.name : "",
    selectedDownloaded: selected ? selected.downloaded || 0 : 0,
    selectedLength: selected ? selected.length || 0 : 0,
    streamUrl:
      selected && serverPort ? buildStreamUrl(serverPort, selected) : "",
    html5Friendly: selected ? isHtml5Friendly(selected.name) : false,
    ...(() => {
      if (!selected || !torrent.ready || !torrent.pieceLength) {
        return {
          tailReady: true,
          tailDone: 0,
          tailNeed: 0,
          lastDone: 0,
          lastNeed: 0,
        };
      }
      const tail = tailPieceRange(selected, torrent);
      const lastFrom = Math.max(tail.from, tail.to - 1);
      const lastNeed = tail.to - lastFrom + 1;
      const lastDone = countDonePieces(torrent, lastFrom, tail.to);
      const tailNeed = tail.to - tail.from + 1;
      const tailDone = countDonePieces(torrent, tail.from, tail.to);
      const needsTail = isHtml5Friendly(selected.name);
      return {
        tailReady: !needsTail || lastDone >= lastNeed,
        tailDone,
        tailNeed,
        lastDone,
        lastNeed,
      };
    })(),
  };
}

function stopTailPrefetch(record) {
  if (!record?.tailStream) {
    return;
  }
  try {
    record.tailStream.destroy();
  } catch {
    // 预拉流关掉即可
  }
  record.tailStream = null;
}

function startTailPrefetch(record) {
  stopTailPrefetch(record);
  const torrent = record.torrent;
  const file = torrent?.files?.[record.selectedFileIndex];
  if (
    !file ||
    !isHtml5Friendly(file.name) ||
    file.length < PLAY_TAIL_BYTES * 2
  ) {
    return;
  }
  const tail = tailPieceRange(file, torrent);
  const tailBytes = (tail.to - tail.from + 1) * torrent.pieceLength;
  const start = Math.max(0, file.length - tailBytes);
  const stream = file.createReadStream({ start, end: file.length - 1 });
  stream.on("error", () => {});
  stream.on("end", () => {
    record.tailStream = null;
    pushUpdate();
  });
  stream.resume();
  record.tailStream = stream;
}

function uniqueRecords() {
  return [...new Set(torrents.values())];
}

function pushUpdate() {
  const snapshots = uniqueRecords().map(snapshotOf);
  broadcast("torrent:update", snapshots);
}

export function listTasks() {
  return uniqueRecords().map(snapshotOf);
}

export function persistableTasks() {
  return uniqueRecords().map((record) => ({
    infoHash: record.infoHash,
    magnetUri: record.magnetUri,
    name: record.torrent?.name || record.name,
    selectedFileIndex: record.selectedFileIndex,
  }));
}

export async function initEngine({
  downloadPath: path,
  uploadLimit,
  onBroadcast,
}) {
  broadcast = onBroadcast || (() => {});
  downloadPath = path;
  mkdirSync(downloadPath, { recursive: true });

  client = new WebTorrent({
    dht: true,
    lsd: true,
    utPex: true,
    maxConns: 100,
    downloadLimit: -1,
    uploadLimit: Number(uploadLimit) || 128 * 1024,
  });

  server = client.createServer();
  await new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", (error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
  serverPort = server.address().port;

  client.on("error", (error) => {
    console.error("[webtorrent]", error);
  });

  statsTimer = setInterval(pushUpdate, STATS_INTERVAL);
}

// 元数据就绪后选片、建流；可重复调用，内部有防重入
function finalizePrepare(record, selectedFileIndex = -1) {
  const torrent = record.torrent;
  if (!torrent?.ready) {
    return;
  }

  cacheTorrentMetadata(record);

  if (record._finalized) {
    if (record.errorMessage) {
      record.errorMessage = "";
      pushUpdate();
    }
    return;
  }

  const defaultVideo = pickDefaultVideo(torrent.files);
  if (!defaultVideo) {
    record.errorMessage = "种子中没有可识别的视频文件";
    record.status = "error";
    pushUpdate();
    return;
  }

  const fileIndex =
    selectedFileIndex >= 0 ? selectedFileIndex : defaultVideo.index;
  record.selectedFileIndex = fileIndex;
  record.errorMessage = "";
  record._finalized = true;
  prioritizeStreaming(torrent, fileIndex);
  startTailPrefetch(record);
  record.name = torrent.name;
  pushUpdate();
}

// 后台等待元数据并选片，不阻塞 addMagnet 返回
async function prepareTorrent(record, selectedFileIndex = -1) {
  const torrent = record.torrent;

  const finish = () => finalizePrepare(record, selectedFileIndex);

  if (torrent.ready) {
    finish();
    return;
  }

  torrent.once("ready", finish);

  try {
    await waitForReady(torrent, METADATA_TIMEOUT);
    finish();
  } catch (error) {
    record.errorMessage = error.message;
    pushUpdate();
    // 超时后仍保留 ready 监听，后台拿到元数据时会自动 finalize
  }
}

export function addMagnet(
  magnetUri,
  { downloadPath, selectedFileIndex = -1 } = {},
) {
  if (!magnetUri || !magnetUri.trim().toLowerCase().startsWith("magnet:")) {
    throw new Error("请输入有效的磁力链接");
  }

  const infoHash = parseInfoHash(magnetUri);
  if (!infoHash) {
    throw new Error("磁力链接缺少 infoHash");
  }

  if (torrents.has(infoHash) || torrents.has(infoHash.toUpperCase())) {
    const existing =
      torrents.get(infoHash) ||
      [...torrents.values()].find((item) => item.infoHash === infoHash);
    return snapshotOf(existing);
  }

  mkdirSync(downloadPath, { recursive: true });

  const torrent = client.add(resolveTorrentId(infoHash, magnetUri), {
    path: downloadPath,
    strategy: "sequential",
    storeCacheSlots: 100,
    deselect: true,
  });

  const record = {
    infoHash,
    magnetUri,
    name: parseDisplayName(magnetUri) || infoHash,
    torrent,
    selectedFileIndex,
    status: "metadata",
    errorMessage: "",
    userPaused: false,
    _finalized: false,
  };
  torrents.set(infoHash, record);
  torrents.set(torrent.infoHash || infoHash, record);
  pushUpdate();

  torrent.on("metadata", () => {
    cacheTorrentMetadata(record);
  });

  torrent.on("infoHash", () => {
    torrents.set(torrent.infoHash, record);
    record.infoHash = torrent.infoHash;
  });

  torrent.on("error", (error) => {
    record.errorMessage = error.message || String(error);
    record.status = "error";
    pushUpdate();
  });

  torrent.on("noPeers", () => {
    if (record.userPaused || torrent.paused || torrent.done) {
      return;
    }
    record.status = "stalled";
    pushUpdate();
  });

  prepareTorrent(record, selectedFileIndex);
  return snapshotOf(record);
}

function sameHash(left, right) {
  return String(left || "").toLowerCase() === String(right || "").toLowerCase();
}

function findRecord(infoHash) {
  if (!infoHash) {
    return null;
  }
  return (
    torrents.get(infoHash) ||
    torrents.get(String(infoHash).toLowerCase()) ||
    torrents.get(String(infoHash).toUpperCase()) ||
    uniqueRecords().find((item) => sameHash(item.infoHash, infoHash)) ||
    null
  );
}

// WebTorrent 的 pause() 只阻止新连接，已有节点会继续下，必须取消选片并断开 wire
function applyPause(record, { auto = false } = {}) {
  stopTailPrefetch(record);
  if (auto) {
    autoPaused.add(record.infoHash);
  } else {
    record.userPaused = true;
    autoPaused.delete(record.infoHash);
  }
  const torrent = record.torrent;
  if (torrent.ready) {
    torrent.files.forEach((file) => file.deselect());
  }
  torrent.pause();
  [...(torrent.wires || [])].forEach((wire) => {
    try {
      wire.destroy();
    } catch {
      // 断开即可
    }
  });
  record.status = "paused";
}

function applyResume(record) {
  record.userPaused = false;
  autoPaused.delete(record.infoHash);
  record.torrent.resume();
  if (record.torrent.ready && record.selectedFileIndex >= 0) {
    prioritizeStreaming(record.torrent, record.selectedFileIndex);
    startTailPrefetch(record);
  }
  record.status = record.torrent.done ? "done" : "downloading";
}

export function selectFile(infoHash, fileIndex) {
  const record = findRecord(infoHash);
  if (!record?.torrent?.ready) {
    throw new Error("任务尚未就绪");
  }
  record.selectedFileIndex = fileIndex;
  prioritizeStreaming(record.torrent, fileIndex);
  startTailPrefetch(record);
  pushUpdate();
  return snapshotOf(record);
}

export function pauseTorrent(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  applyPause(record, { auto: false });
  pushUpdate();
  return snapshotOf(record);
}

export function resumeTorrent(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  applyResume(record);
  pushUpdate();
  return snapshotOf(record);
}

export function focusTorrent(infoHash) {
  uniqueRecords().forEach((record) => {
    if (sameHash(record.infoHash, infoHash)) {
      if (record.userPaused || record.torrent.paused) {
        applyResume(record);
      }
      return;
    }
    if (record.userPaused || record.torrent.done || record.errorMessage) {
      return;
    }
    applyPause(record, { auto: true });
  });
  pushUpdate();
  return listTasks();
}

export function unfocusTorrents() {
  uniqueRecords().forEach((record) => {
    if (autoPaused.has(record.infoHash) && !record.userPaused) {
      applyResume(record);
    }
  });
  autoPaused.clear();
  pushUpdate();
  return listTasks();
}

export function getTorrentLocation(infoHash) {
  const record = findRecord(infoHash);
  if (!record?.torrent) {
    return null;
  }
  const torrent = record.torrent;
  const basePath = torrent.path;
  if (!basePath) {
    return null;
  }
  const selectedIndex =
    record.selectedFileIndex >= 0 ? record.selectedFileIndex : 0;
  const selected = torrent.files?.[selectedIndex] || torrent.files?.[0];
  if (selected?.path) {
    const fullPath = join(basePath, selected.path);
    if (existsSync(fullPath)) {
      return { type: "file", path: fullPath };
    }
  }
  if (torrent.name) {
    const folderPath = join(basePath, torrent.name);
    if (existsSync(folderPath)) {
      return { type: "folder", path: folderPath };
    }
  }
  if (existsSync(basePath)) {
    return { type: "folder", path: basePath };
  }
  return null;
}

export function removeTorrent(infoHash, deleteFiles = false) {
  const record = findRecord(infoHash);
  if (!record) {
    return { ok: true };
  }
  stopTailPrefetch(record);
  if (deleteFiles) {
    removeTorrentCache(record.infoHash);
  }
  return new Promise((resolve, reject) => {
    record.torrent.destroy({ destroyStore: deleteFiles }, (error) => {
      if (error) {
        reject(error);
        return;
      }
      torrents.delete(infoHash);
      torrents.delete(record.infoHash);
      pushUpdate();
      resolve({ ok: true });
    });
  });
}

export async function restoreTasks(savedTasks, path) {
  const basePath = path || downloadPath;
  for (const item of savedTasks) {
    if (!item?.magnetUri) {
      continue;
    }
    try {
      await addMagnet(item.magnetUri, {
        downloadPath: basePath,
        selectedFileIndex: item.selectedFileIndex ?? -1,
      });
    } catch (error) {
      console.error("恢复任务失败", item.infoHash, error);
    }
  }
}

function purgeRecord(record) {
  const keys = [record.infoHash];
  if (record.torrent?.infoHash) {
    keys.push(record.torrent.infoHash);
  }
  for (const key of keys) {
    torrents.delete(key);
    torrents.delete(String(key).toLowerCase());
    torrents.delete(String(key).toUpperCase());
  }
  autoPaused.delete(record.infoHash);
}

export async function retryTorrent(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }

  record.errorMessage = "";

  if (record.torrent?.ready) {
    record._finalized = false;
    finalizePrepare(record, record.selectedFileIndex);
    return snapshotOf(record);
  }

  const magnetUri = record.magnetUri;
  const selectedFileIndex = record.selectedFileIndex ?? -1;

  stopTailPrefetch(record);
  await new Promise((resolve, reject) => {
    record.torrent.destroy({ destroyStore: false }, (error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
  purgeRecord(record);
  pushUpdate();

  return addMagnet(magnetUri, {
    downloadPath,
    selectedFileIndex,
  });
}

export async function destroyEngine({ deleteFiles = false } = {}) {
  if (statsTimer) {
    clearInterval(statsTimer);
    statsTimer = null;
  }

  const hashes = uniqueRecords().map((item) => item.infoHash);
  for (const hash of hashes) {
    try {
      await removeTorrent(hash, deleteFiles);
    } catch (error) {
      console.error("销毁任务失败", hash, error);
    }
  }

  if (server) {
    await new Promise((resolve) => server.close(resolve));
    server = null;
  }

  if (client) {
    await new Promise((resolve) => client.destroy(resolve));
    client = null;
  }
}

export function applyUploadLimit(limit) {
  if (client && typeof client.throttleUpload === "function") {
    client.throttleUpload(limit);
  }
}
