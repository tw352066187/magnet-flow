import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { app } from "electron";
import {
  classifyFiles,
  pickDefaultVideo,
  buildStreamUrl,
  isHtml5Friendly,
} from "./stream.js";
import { RqbitClient } from "./rqbit-client.js";
import {
  getRqbitApiPort,
  getRqbitClient,
  pauseAllTorrents,
  restartRqbit,
  startRqbit,
  stopRqbit,
} from "./rqbit-process.js";
import { resolveSocksProxy } from "./proxy-detect.js";

const STATS_INTERVAL = 1000;
const TAIL_PREFETCH_BYTES = 512 * 1024;
const METADATA_TIMEOUT = 120_000;
const METADATA_POLL_INTERVAL = 1000;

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
  "http://explodie.org:6969/announce",
];

let broadcast = () => {};
let statsTimer = null;
let downloadPath = "";
let listenPort = 4240;
let socksProxy = "";
let uploadLimit = 1024 * 1024;
let downloadLimit = -1;
let maxConcurrentDownloads = 3;

const MIN_CONCURRENT_DOWNLOADS = 1;
const MAX_CONCURRENT_DOWNLOADS = 10;

/** @type {Map<string, object>} */
const records = new Map();
/** 因并发上限而排队等待的任务 */
const queued = new Set();
const tailPrefetches = new Map();
let enforcingSlots = false;
let pendingEnforcePreferHash = null;

function normalizeHash(hash = "") {
  return String(hash || "").toLowerCase();
}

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

function getClient() {
  const client = getRqbitClient();
  if (!client) {
    throw new Error("下载引擎尚未就绪");
  }
  return client;
}

function sessionPath() {
  return join(app.getPath("userData"), "rqbit-session");
}

function mapRqbitFiles(files = []) {
  return files.map((file, index) => ({
    index,
    name: file.name,
    path: file.name,
    length: file.length || 0,
    included: file.included !== false,
  }));
}

function clampConcurrentDownloads(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return 3;
  }
  return Math.min(
    MAX_CONCURRENT_DOWNLOADS,
    Math.max(MIN_CONCURRENT_DOWNLOADS, Math.round(n)),
  );
}

function isRecordFinished(record) {
  const stats = record?._lastStats;
  return Boolean(stats?.finished || stats?.state === "done");
}

function wantsDownloadSlot(record) {
  return (
    record &&
    !record.userPaused &&
    !record.errorMessage &&
    !isRecordFinished(record)
  );
}

/**
 * 按并发上限调度：保留优先任务与先加入的任务，超出的自动排队暂停。
 */
async function enforceDownloadSlots({ preferHash } = {}) {
  if (enforcingSlots) {
    pendingEnforcePreferHash = preferHash || pendingEnforcePreferHash;
    return;
  }

  const client = getRqbitClient();
  if (!client) {
    return;
  }

  enforcingSlots = true;
  try {
    const preferred = preferHash ? normalizeHash(preferHash) : "";
    const wanting = [...records.values()].filter(wantsDownloadSlot);
    if (preferred) {
      const index = wanting.findIndex((item) => item.infoHash === preferred);
      if (index > 0) {
        const [record] = wanting.splice(index, 1);
        wanting.unshift(record);
      }
    }

    const keep = wanting.slice(0, maxConcurrentDownloads);
    const keepSet = new Set(keep.map((item) => item.infoHash));

    for (const record of records.values()) {
      if (record.userPaused && !record._preparing) {
        queued.delete(record.infoHash);
        stopTailPrefetch(record.infoHash);
        await client.pauseTorrent(record.infoHash).catch(() => {});
      }
    }

    for (const record of wanting) {
      if (keepSet.has(record.infoHash)) {
        const wasQueued = queued.has(record.infoHash);
        queued.delete(record.infoHash);
        if (
          !record._preparing &&
          (wasQueued || record._lastStats?.state === "paused")
        ) {
          await client.startTorrent(record.infoHash).catch(() => {});
          startTailPrefetch(record);
        }
        continue;
      }
      if (record._preparing) {
        continue;
      }
      queued.add(record.infoHash);
      stopTailPrefetch(record.infoHash);
      await client.pauseTorrent(record.infoHash).catch(() => {});
    }
  } finally {
    enforcingSlots = false;
    if (pendingEnforcePreferHash) {
      const nextPrefer = pendingEnforcePreferHash;
      pendingEnforcePreferHash = null;
      await enforceDownloadSlots({ preferHash: nextPrefer });
    }
  }
}

function mapStatus({ state, finished, error, numPeers, userPaused, queued }) {
  if (error) {
    return "error";
  }
  if (userPaused) {
    return "paused";
  }
  if (queued) {
    return "queued";
  }
  if (state === "paused") {
    return "paused";
  }
  if (finished || state === "done") {
    return "done";
  }
  if (state === "initializing") {
    return "metadata";
  }
  if (numPeers === 0) {
    return "stalled";
  }
  return "downloading";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForTorrentReady(infoHash, timeoutMs = METADATA_TIMEOUT) {
  const client = getClient();
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const detail = await client.getTorrent(infoHash);
      if (detail?.files?.length) {
        const stats = await client.getStats(infoHash).catch(() => null);
        if (!stats || stats.state !== "initializing") {
          return detail;
        }
      }
    } catch {
      // 种子可能尚未加入 session，继续轮询
    }
    await sleep(METADATA_POLL_INTERVAL);
  }

  throw new Error("获取种子元数据超时，可继续等待或检查网络");
}

async function finalizeRecord(record, detail, { selectedFileIndex = -1 } = {}) {
  const client = getClient();
  const files = mapRqbitFiles(detail.files || []);
  const defaultVideo = pickDefaultVideo(files);
  if (!defaultVideo) {
    throw new Error("种子中没有可识别的视频文件");
  }

  const fileIndex =
    selectedFileIndex >= 0 ? selectedFileIndex : defaultVideo.index;

  record.files = files;
  record.name = detail.name || record.name;
  record.infoHash = normalizeHash(detail.info_hash || record.infoHash);
  record.selectedFileIndex = fileIndex;
  record.tailReady = !isHtml5Friendly(files[fileIndex]?.name);
  record.errorMessage = "";
  record._preparing = false;
  record._static = null;

  await waitForTorrentReady(record.infoHash);
  await client.updateOnlyFiles(record.infoHash, [fileIndex]);
  await enforceDownloadSlots();

  const stats = await client.getStats(record.infoHash).catch(() => null);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

async function prepareMagnet(record, magnetUri, options = {}) {
  const client = getClient();
  const targetPath = options.downloadPath || downloadPath;
  const enriched = enrichMagnet(magnetUri);

  try {
    let detail = null;
    try {
      const result = await client.addTorrent(enriched, {
        outputFolder: targetPath,
        timeoutMs: METADATA_TIMEOUT,
        overwrite: true,
      });
      detail = result.details || result;
    } catch (error) {
      const message = error.message || "";
      const maybeExists =
        message.includes("already") ||
        message.includes("exist") ||
        message.includes("存在");

      if (maybeExists) {
        detail = await client.getTorrent(record.infoHash);
      } else if (
        message.includes("timeout") ||
        message.includes("超时") ||
        message.includes("initializing")
      ) {
        detail = await waitForTorrentReady(record.infoHash);
      } else {
        throw error;
      }
    }

    if (!detail?.files?.length) {
      detail = await waitForTorrentReady(record.infoHash);
    }

    await finalizeRecord(record, detail, options);
  } catch (error) {
    record.errorMessage = error.message || String(error);
    record._preparing = false;
    await enforceDownloadSlots();
    pushUpdate();
  }
}

function stopTailPrefetch(infoHash) {
  const controller = tailPrefetches.get(infoHash);
  if (!controller) {
    return;
  }
  try {
    controller.abort();
  } catch {
    // ignore
  }
  tailPrefetches.delete(infoHash);
}

async function startTailPrefetch(record) {
  stopTailPrefetch(record.infoHash);
  const file = record.files?.[record.selectedFileIndex];
  if (
    !file ||
    !isHtml5Friendly(file.name) ||
    file.length < TAIL_PREFETCH_BYTES * 2
  ) {
    record.tailReady = true;
    return;
  }

  record.tailReady = false;
  const client = getClient();
  const start = Math.max(0, file.length - TAIL_PREFETCH_BYTES);
  const url = client.buildStreamUrl(
    record.infoHash,
    record.selectedFileIndex,
    file.name,
  );
  const controller = new AbortController();
  tailPrefetches.set(record.infoHash, controller);

  try {
    const response = await fetch(url, {
      headers: { Range: `bytes=${start}-${file.length - 1}` },
      signal: controller.signal,
    });
    if (!response.ok && response.status !== 206) {
      return;
    }
    const reader = response.body?.getReader();
    if (!reader) {
      return;
    }
    while (true) {
      const { done } = await reader.read();
      if (done) {
        break;
      }
    }
    record.tailReady = true;
  } catch (error) {
    if (error?.name !== "AbortError") {
      // 尾部预拉失败不阻断主流程
    }
  } finally {
    tailPrefetches.delete(record.infoHash);
    pushUpdate();
  }
}

function buildStaticSnapshot(record) {
  const classified = classifyFiles(record.files || []);
  const selected =
    record.files?.[record.selectedFileIndex] || classified.videos[0] || null;
  const apiPort = getRqbitApiPort();

  return {
    infoHash: record.infoHash,
    magnetUri: record.magnetUri,
    name: record.name || record.infoHash,
    files: classified.all,
    videos: classified.videos,
    subtitles: classified.subtitles.map((item) => ({
      ...item,
      streamUrl:
        apiPort > 0
          ? getClient().buildStreamUrl(record.infoHash, item.index, item.name)
          : "",
    })),
    selectedFileIndex: selected ? selected.index : record.selectedFileIndex,
    selectedFileName: selected?.name || "",
    selectedLength: selected?.length || 0,
    html5Friendly: selected ? isHtml5Friendly(selected.name) : false,
    streamUrl:
      selected && apiPort > 0
        ? buildStreamUrl(
            apiPort,
            record.infoHash,
            selected.index,
            selected.name,
          )
        : "",
  };
}

function snapshotOf(record, stats) {
  const mapped = RqbitClient.mapStats(stats);
  const selected = record.files?.[record.selectedFileIndex];
  const fileProgress = stats?.file_progress || [];
  const selectedDownloaded = selected
    ? fileProgress[record.selectedFileIndex] || mapped.downloaded
    : mapped.downloaded;

  const staticPart = record._static || buildStaticSnapshot(record);
  if (!record._static && record.files?.length) {
    record._static = staticPart;
  }

  const tailReady =
    !staticPart.html5Friendly || mapped.finished || Boolean(record.tailReady);

  return {
    ...staticPart,
    progress: mapped.progress,
    downloadSpeed: mapped.downloadSpeed,
    uploadSpeed: mapped.uploadSpeed,
    numPeers: mapped.numPeers,
    downloaded: mapped.downloaded,
    uploaded: stats?.uploaded_bytes || 0,
    length: mapped.length,
    timeRemaining: mapped.timeRemaining,
    status: record._preparing
      ? "metadata"
      : mapStatus({
          state: mapped.state,
          finished: mapped.finished,
          error: record.errorMessage || mapped.error,
          numPeers: mapped.numPeers,
          userPaused: record.userPaused,
          queued: queued.has(record.infoHash),
        }),
    errorMessage: record.errorMessage || mapped.error || "",
    ready:
      !record._preparing &&
      mapped.state !== "initializing" &&
      Boolean(record.files?.length),
    selectedDownloaded,
    tailReady,
    tailDone: tailReady ? 1 : 0,
    tailNeed: 1,
    lastDone: tailReady ? 1 : 0,
    lastNeed: 1,
  };
}

function pushUpdate() {
  const snapshots = [...records.values()].map((record) =>
    snapshotOf(record, record._lastStats),
  );
  broadcast("torrent:update", snapshots);
}

export function listTasks() {
  return [...records.values()].map((record) =>
    snapshotOf(record, record._lastStats),
  );
}

export function persistableTasks() {
  return [...records.values()].map((record) => ({
    infoHash: record.infoHash,
    magnetUri: record.magnetUri,
    name: record.name,
    selectedFileIndex: record.selectedFileIndex,
    userPaused: Boolean(record.userPaused),
  }));
}

async function refreshStats() {
  const client = getRqbitClient();
  if (!client) {
    return;
  }
  try {
    const torrents = await client.listTorrents({ withStats: true });
    const byHash = new Map(
      torrents.map((item) => [normalizeHash(item.info_hash), item]),
    );

    let slotFreed = false;
    for (const record of records.values()) {
      const remote = byHash.get(normalizeHash(record.infoHash));
      if (!remote) {
        continue;
      }
      const prevFinished = isRecordFinished(record);
      const prevError = Boolean(record.errorMessage);
      record.name = remote.name || record.name;
      record._lastStats = remote.stats || null;
      if (remote.stats?.error) {
        record.errorMessage = remote.stats.error;
      }
      if (!record.files?.length) {
        await ensureRecordFiles(record);
      }
      if (
        (!prevFinished && isRecordFinished(record)) ||
        (!prevError && record.errorMessage)
      ) {
        slotFreed = true;
      }
    }
    if (slotFreed) {
      await enforceDownloadSlots();
    }
    pushUpdate();
  } catch (error) {
    console.error("[engine] 刷新任务状态失败", error);
  }
}

async function syncExistingTorrents(savedTasks = []) {
  const client = getClient();
  const remoteList = await client.listTorrents({ withStats: true });
  const savedByHash = new Map(
    savedTasks.map((item) => [normalizeHash(item.infoHash), item]),
  );

  for (const remote of remoteList) {
    const infoHash = normalizeHash(remote.info_hash);
    if (records.has(infoHash)) {
      continue;
    }
    const saved = savedByHash.get(infoHash);
    const detail = await client.getTorrent(infoHash);
    const files = mapRqbitFiles(detail.files || []);
    const defaultVideo = pickDefaultVideo(files);
    const selectedFileIndex =
      saved?.selectedFileIndex >= 0
        ? saved.selectedFileIndex
        : (defaultVideo?.index ?? 0);

    records.set(infoHash, {
      infoHash,
      magnetUri:
        saved?.magnetUri ||
        `magnet:?xt=urn:btih:${infoHash}&dn=${encodeURIComponent(remote.name || "")}`,
      name: remote.name || detail.name || infoHash,
      files,
      selectedFileIndex,
      userPaused: saved
        ? Boolean(saved.userPaused)
        : remote.stats?.state === "paused",
      errorMessage: remote.stats?.error || "",
      tailReady: !isHtml5Friendly(files[selectedFileIndex]?.name),
      _lastStats: remote.stats || null,
      _static: null,
    });

    if (
      saved &&
      !saved.userPaused &&
      remote.stats?.state === "paused" &&
      !remote.stats?.finished
    ) {
      queued.add(infoHash);
    }
  }
}

async function ensureRecordFiles(record) {
  if (record.files?.length) {
    return;
  }
  const client = getClient();
  const detail = await client.getTorrent(record.infoHash);
  record.files = mapRqbitFiles(detail.files || []);
  record.name = detail.name || record.name;
  record._static = null;
}

async function applyOnlyFile(record, fileIndex) {
  const client = getClient();
  record.selectedFileIndex = fileIndex;
  record.tailReady = !isHtml5Friendly(record.files?.[fileIndex]?.name);
  await waitForTorrentReady(record.infoHash).catch(() => {});
  await client.updateOnlyFiles(record.infoHash, [fileIndex]);
  await ensureRecordFiles(record);
  record._static = null;
  startTailPrefetch(record);
}

export async function initEngine({
  downloadPath: path,
  uploadLimit: upload,
  downloadLimit: download,
  listenPort: btPort,
  socksProxy: proxy,
  maxConcurrentDownloads: concurrent,
  onBroadcast,
}) {
  broadcast = onBroadcast || (() => {});
  downloadPath = path;
  uploadLimit = Number(upload) || 1024 * 1024;
  downloadLimit = download ?? -1;
  maxConcurrentDownloads = clampConcurrentDownloads(concurrent);
  listenPort = Number(btPort) || 4240;
  socksProxy = String(proxy || "").trim();
  mkdirSync(downloadPath, { recursive: true });

  await startRqbit({
    downloadPath,
    persistencePath: sessionPath(),
    listenPort,
    socksProxy,
  });

  const client = getClient();
  await client.setLimits({
    uploadBps: uploadLimit > 0 ? uploadLimit : null,
    downloadBps: downloadLimit > 0 ? downloadLimit : null,
  });

  await syncExistingTorrents();
  pushUpdate();

  statsTimer = setInterval(() => {
    refreshStats().catch((error) => {
      console.error("[engine] stats 轮询失败", error);
    });
  }, STATS_INTERVAL);
}

export async function addMagnet(
  magnetUri,
  { downloadPath: path, selectedFileIndex = -1 } = {},
) {
  if (!magnetUri || !magnetUri.trim().toLowerCase().startsWith("magnet:")) {
    throw new Error("请输入有效的磁力链接");
  }

  const infoHash = parseInfoHash(magnetUri);
  if (!infoHash) {
    throw new Error("磁力链接缺少 infoHash");
  }

  const existing = records.get(infoHash);
  if (existing) {
    return snapshotOf(existing, existing._lastStats);
  }

  const targetPath = path || downloadPath;
  mkdirSync(targetPath, { recursive: true });

  const client = getClient();

  // 已在 rqbit session 中，直接同步
  try {
    const detail = await client.getTorrent(infoHash);
    const record = {
      infoHash: normalizeHash(detail.info_hash || infoHash),
      magnetUri,
      name: detail.name || parseDisplayName(magnetUri) || infoHash,
      files: mapRqbitFiles(detail.files || []),
      selectedFileIndex,
      userPaused: false,
      errorMessage: "",
      _preparing: !detail.files?.length,
      tailReady: true,
      _lastStats: null,
      _static: null,
    };
    records.set(record.infoHash, record);
    pushUpdate();

    if (detail.files?.length) {
      return finalizeRecord(record, detail, { selectedFileIndex });
    }

    prepareMagnet(record, magnetUri, {
      downloadPath: targetPath,
      selectedFileIndex,
    });
    return snapshotOf(record, null);
  } catch {
    // 尚未加入 rqbit，走新建流程
  }

  const record = {
    infoHash,
    magnetUri,
    name: parseDisplayName(magnetUri) || infoHash,
    files: [],
    selectedFileIndex,
    userPaused: false,
    errorMessage: "",
    _preparing: true,
    tailReady: true,
    _lastStats: null,
    _static: null,
  };

  records.set(infoHash, record);
  pushUpdate();

  prepareMagnet(record, magnetUri, {
    downloadPath: targetPath,
    selectedFileIndex,
  });

  return snapshotOf(record, null);
}

function findRecord(infoHash) {
  return records.get(normalizeHash(infoHash)) || null;
}

export async function selectFile(infoHash, fileIndex) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  await applyOnlyFile(record, fileIndex);
  const stats = await getClient().getStats(record.infoHash);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

export async function pauseTorrent(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  stopTailPrefetch(record.infoHash);
  record.userPaused = true;
  queued.delete(record.infoHash);
  await getClient().pauseTorrent(record.infoHash);
  await enforceDownloadSlots();
  const stats = await getClient().getStats(record.infoHash);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

export async function resumeTorrent(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  record.userPaused = false;
  queued.delete(record.infoHash);
  await enforceDownloadSlots({ preferHash: record.infoHash });
  const stats = await getClient().getStats(record.infoHash);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

export function getTorrentLocation(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    return null;
  }
  const selected = record.files?.[record.selectedFileIndex];
  if (!selected?.name) {
    return null;
  }
  const folder = join(downloadPath, record.name);
  const fullPath = join(folder, selected.name);
  if (existsSync(fullPath)) {
    return { type: "file", path: fullPath };
  }
  if (existsSync(folder)) {
    return { type: "folder", path: folder };
  }
  if (existsSync(downloadPath)) {
    return { type: "folder", path: downloadPath };
  }
  return null;
}

export async function removeTorrent(infoHash, deleteFiles = false) {
  const record = findRecord(infoHash);
  if (!record) {
    return { ok: true };
  }
  stopTailPrefetch(record.infoHash);
  const client = getClient();
  try {
    if (deleteFiles) {
      await client.deleteTorrent(record.infoHash);
    } else {
      await client.forgetTorrent(record.infoHash);
    }
  } catch (error) {
    const message = error.message || "";
    if (!message.includes("no such torrent")) {
      throw error;
    }
  }
  records.delete(record.infoHash);
  queued.delete(record.infoHash);
  await enforceDownloadSlots();
  pushUpdate();
  return { ok: true };
}

export async function restoreTasks(savedTasks, path) {
  const basePath = path || downloadPath;
  await syncExistingTorrents(savedTasks);

  for (const item of savedTasks) {
    if (!item?.magnetUri) {
      continue;
    }
    if (records.has(normalizeHash(item.infoHash))) {
      const existing = records.get(normalizeHash(item.infoHash));
      if (existing && item.userPaused != null) {
        existing.userPaused = Boolean(item.userPaused);
      }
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
  await enforceDownloadSlots();
  pushUpdate();
}

export async function retryTorrent(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  record.errorMessage = "";
  const selected = record.selectedFileIndex;
  const magnetUri = record.magnetUri;
  await removeTorrent(infoHash, false);
  return addMagnet(magnetUri, {
    downloadPath,
    selectedFileIndex: selected,
  });
}

export async function destroyEngine({ deleteFiles = false } = {}) {
  if (statsTimer) {
    clearInterval(statsTimer);
    statsTimer = null;
  }

  for (const hash of records.keys()) {
    stopTailPrefetch(hash);
  }

  // 退出时不要逐个 await HTTP：rqbit 一旦无响应就会把主进程卡死，窗口关掉后进程还在
  if (deleteFiles) {
    const hashes = [...records.keys()];
    await Promise.race([
      Promise.all(
        hashes.map((hash) => removeTorrent(hash, true).catch(() => {})),
      ),
      new Promise((resolve) => setTimeout(resolve, 1200)),
    ]);
  }

  records.clear();
  queued.clear();
  await stopRqbit({ immediate: true });
}

export async function applyUploadLimit(limit) {
  uploadLimit = Number(limit) || 0;
  const client = getRqbitClient();
  if (!client) {
    return;
  }
  await client.setLimits({
    uploadBps: uploadLimit > 0 ? uploadLimit : null,
    downloadBps: downloadLimit > 0 ? downloadLimit : null,
  });
}

export async function applyDownloadLimit(limit) {
  downloadLimit = Number(limit);
  const client = getRqbitClient();
  if (!client) {
    return;
  }
  await client.setLimits({
    uploadBps: uploadLimit > 0 ? uploadLimit : null,
    downloadBps: downloadLimit > 0 ? downloadLimit : null,
  });
}

export async function applyMaxConcurrentDownloads(limit) {
  maxConcurrentDownloads = clampConcurrentDownloads(limit);
  await enforceDownloadSlots();
  pushUpdate();
}

export async function applySocksProxy(proxy) {
  socksProxy = String(proxy || "").trim();
  await restartRqbit({
    downloadPath,
    persistencePath: sessionPath(),
    listenPort,
    socksProxy,
  });
}
