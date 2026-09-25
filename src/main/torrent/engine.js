import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { app } from "electron";
import {
  classifyFiles,
  pickDefaultVideo,
  matchSubtitlesForVideos,
  buildOnlyFileIndexes,
  buildStreamUrl,
  isHtml5Friendly,
} from "./stream.js";
import { RqbitClient } from "./rqbit-client.js";
import {
  getProxyStatus,
  getResolvedSocksProxy,
  getRqbitApiPort,
  getRqbitClient,
  restartRqbit,
  startRqbit,
  stopRqbit,
} from "./rqbit-process.js";
import { fetchTorrentByInfoHash, setMetadataProxy } from "./magnet-metadata.js";
import { setSearchProxy } from "../torrentclaw/client.js";
import { enrichMagnet } from "./trackers.js";
import {
  nextCompletedAt,
  normalizeCompletedAt,
  shouldForgetCompletion,
} from "./completed-at.js";

const STATS_INTERVAL = 1000;
const HAVES_CACHE_MS = 500;
/** 按文件大小分档的播放预取量：大文件给足头部缓冲与 moov 尾部 */
function prefetchPlan(fileLength) {
  const length = Number(fileLength) || 0;
  if (length > 4 * 1024 * 1024 * 1024) {
    return { head: 12 * 1024 * 1024, tail: 2 * 1024 * 1024 };
  }
  if (length >= 1024 * 1024 * 1024) {
    return { head: 8 * 1024 * 1024, tail: 1024 * 1024 };
  }
  return { head: 4 * 1024 * 1024, tail: 512 * 1024 };
}

// 判定 faststart 需采集的文件头部大小
const MOOV_PROBE_BYTES = 2 * 1024 * 1024;
const METADATA_TIMEOUT = 120_000;
const MAGNET_ADD_TIMEOUT = 45_000;
const TORRENT_FILE_TIMEOUT = 15_000;
const METADATA_POLL_INTERVAL = 1000;
const TAIL_PREFETCH_TIMEOUT_MS = 12_000;

let broadcast = () => {};
let statsTimer = null;
let downloadPath = "";
/** 模块加载时刻，用来识别「这次启动才被改过」的文件修改时间 */
const engineStartedAt = Date.now();
let listenPort = 4240;
let socksProxy = "";
let uploadLimit = 0;
let stopUploadWhenIdle = false;
let downloadLimit = -1;
let maxConcurrentDownloads = 3;

const MIN_CONCURRENT_DOWNLOADS = 1;
const MAX_CONCURRENT_DOWNLOADS = 10;

/** @type {Map<string, object>} */
const records = new Map();
/** 因并发上限而排队等待的任务 */
const queued = new Set();
const tailPrefetches = new Map();
const headPrefetches = new Map();
/** @type {Map<string, { expires: number, promise: Promise<{ buffer: Buffer, bitLength: number }> }>} */
const havesCache = new Map();
let enforcingSlots = false;
let pendingEnforcePreferHash = null;
let syncingIdleSeeding = false;
let pendingIdleSeeding = false;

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
  return files.map((file, index) => {
    const fromComponents = Array.isArray(file.components)
      ? file.components
          .filter((part) => typeof part === "string" && part)
          .join("/")
      : "";
    const name = fromComponents || file.name || file.path || "";
    return {
      index,
      name,
      path: name,
      length: Number(file.length ?? file.len) || 0,
      included: file.included !== false,
      padding: Boolean(file.attributes?.padding),
      attributes: file.attributes || null,
    };
  });
}

function detailHasVideos(detail) {
  return classifyFiles(mapRqbitFiles(detail?.files || [])).videos.length > 0;
}

function detailHashMatches(detail, expectedHash) {
  const got = normalizeHash(detail?.info_hash);
  const expected = normalizeHash(expectedHash);
  if (!got || !expected) {
    return true;
  }
  return got === expected;
}

function isUsableDetail(detail, expectedHash) {
  return (
    Boolean(detail?.files?.length) &&
    detailHashMatches(detail, expectedHash) &&
    detailHasVideos(detail)
  );
}

/** 文件条目在但无名且无长度，多半是元数据还没写完 */
function isIncompleteDetail(detail) {
  const files = mapRqbitFiles(detail?.files || []);
  if (!files.length) {
    return true;
  }
  return files.every((file) => !file.name && !(file.length > 0));
}

function logRejectedDetail(reason, infoHash, detail) {
  const files = mapRqbitFiles(detail?.files || []);
  console.warn(
    "[engine] 丢弃不可用种子",
    reason,
    infoHash,
    `hash=${detail?.info_hash || "?"}`,
    `文件 ${files.length} 个`,
    files.slice(0, 8).map((item) => `${item.name || "(无名)"}:${item.length}`),
  );
}

async function discardTorrentHashes(...hashes) {
  const client = getRqbitClient();
  if (!client) {
    return;
  }
  const unique = [
    ...new Set(hashes.map((item) => normalizeHash(item)).filter(Boolean)),
  ];
  await Promise.all(
    unique.map((hash) => client.forgetTorrent(hash).catch(() => {})),
  );
}

function applyTotalPieces(record, detail) {
  const pieces = Number(detail?.total_pieces);
  if (pieces > 0) {
    record.totalPieces = pieces;
  }
}

function derivePieceLength(totalLength, totalPieces) {
  if (!(totalLength > 0) || !(totalPieces > 0)) {
    return 0;
  }
  const guess = 2 ** Math.round(Math.log2(totalLength / totalPieces));
  if (guess > 0 && Math.ceil(totalLength / guess) === totalPieces) {
    return guess;
  }
  for (let exp = 14; exp <= 26; exp += 1) {
    const size = 2 ** exp;
    if (Math.ceil(totalLength / size) === totalPieces) {
      return size;
    }
  }
  return 0;
}

function fileOffsetInTorrent(files, fileIndex) {
  let offset = 0;
  for (const file of files || []) {
    if (file.index === fileIndex) {
      return offset;
    }
    offset += Number(file.length) || 0;
  }
  return 0;
}

function torrentTotalLength(files = []) {
  return files.reduce((sum, file) => sum + (Number(file.length) || 0), 0);
}

function clearHavesCache(infoHash) {
  if (infoHash) {
    havesCache.delete(normalizeHash(infoHash));
    return;
  }
  havesCache.clear();
}

function getHavesCached(infoHash) {
  const hash = normalizeHash(infoHash);
  const now = Date.now();
  const cached = havesCache.get(hash);
  if (cached && cached.expires > now) {
    return cached.promise;
  }
  const promise = getClient()
    .getHaves(hash)
    .catch((error) => {
      havesCache.delete(hash);
      throw error;
    });
  havesCache.set(hash, {
    expires: now + HAVES_CACHE_MS,
    promise,
  });
  return promise;
}

async function ensureTotalPieces(record) {
  if (Number(record?.totalPieces) > 0) {
    return Number(record.totalPieces);
  }
  try {
    const detail = await getClient().getTorrent(record.infoHash);
    applyTotalPieces(record, detail);
  } catch {
    // ignore
  }
  return Number(record?.totalPieces) || 0;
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

function isFileComplete(file, fileProgress = []) {
  const length = Number(file?.length) || 0;
  const downloaded = Number(fileProgress[file?.index]) || 0;
  return length > 0 && downloaded >= length * 0.999;
}

function hasSettledStats(stats) {
  return Boolean(stats) && !isInitializingStats(stats);
}

function isProgressFinished(record, fileProgress = [], stats = null) {
  const selected = selectedVideoEntries(record);
  if (!selected.length) {
    return Boolean(stats?.finished || stats?.state === "done");
  }
  return selected.every((file) => isFileComplete(file, fileProgress));
}

/** 初始化/校验期间沿用上次落盘的进度，避免已完成任务被当成还在下 */
function effectiveFileProgress(record, stats) {
  const live = stats?.file_progress || [];
  if (hasSettledStats(stats) && live.length) {
    return live;
  }
  if (record?.persistedFinished && record.files?.length) {
    return record.files.map((file) => Number(file.length) || 0);
  }
  if (
    Array.isArray(record?.persistedFileProgress) &&
    record.persistedFileProgress.length
  ) {
    return record.persistedFileProgress;
  }
  return live;
}

function fileMtimeMs(filePath) {
  if (!filePath || !existsSync(filePath)) {
    return 0;
  }
  try {
    return normalizeCompletedAt(statSync(filePath).mtimeMs);
  } catch {
    return 0;
  }
}

/** 已完成任务没有记录时，用所选视频里最晚的文件修改时间补一次 */
function inferCompletedAt(record) {
  let latest = 0;
  for (const file of selectedVideoEntries(record)) {
    latest = Math.max(
      latest,
      fileMtimeMs(resolveDownloadFilePath(record, file)),
    );
  }
  return latest;
}

/**
 * 记下任务完成时间。
 * 本次从「未完成」变为「已完成」时用当前时间。
 * 已有记录默认保留；若它比文件修改时间晚很多，改回文件时间
 * （以前被「打开软件的时间」盖掉的情况）。
 * 没有记录时，只用早于本次启动的文件修改时间，否则留空，界面显示「未知」。
 */
function ensureCompletedAt(record, { justFinished = false } = {}) {
  if (!record) {
    return;
  }
  if (record._completedAtResolved && !justFinished) {
    return;
  }
  const existing = normalizeCompletedAt(record.completedAt);
  if (justFinished && !existing) {
    record.completedAt = nextCompletedAt({
      current: 0,
      finished: true,
      wasFinished: false,
      justFinished: true,
      startedAt: engineStartedAt,
    });
    record._completedAtResolved = true;
    return;
  }
  const finished = isRecordFinished(record) || record.persistedFinished;
  if (!finished && !existing) {
    return;
  }
  // 文件列表还没到：有记录就先用着，没有就等下一轮再补
  if (!selectedVideoEntries(record).length) {
    if (existing) {
      record._completedAtResolved = true;
    }
    return;
  }
  record.completedAt = nextCompletedAt({
    current: existing,
    finished: true,
    wasFinished: true,
    justFinished: false,
    mtimeMs: inferCompletedAt(record),
    startedAt: engineStartedAt,
  });
  record._completedAtResolved = true;
}

function applySavedCompletion(record, saved) {
  if (!record || !saved) {
    return;
  }
  const savedAt = normalizeCompletedAt(saved.completedAt);
  if (savedAt) {
    record.completedAt = savedAt;
  }
  if (saved.finished != null) {
    record.persistedFinished = Boolean(saved.finished);
  }
  ensureCompletedAt(record);
}

function rememberFinishedState(record) {
  const stats = record?._lastStats;
  if (!hasSettledStats(stats)) {
    return;
  }
  const progress = Array.isArray(stats.file_progress) ? stats.file_progress : [];
  const progressKnown = progress.length > 0;
  const wasFinished = Boolean(record.persistedFinished);
  // 分文件进度还是空数组时，不能当成「没下完」——启动校验阶段就是这样
  const finished = progressKnown
    ? isProgressFinished(record, progress, stats)
    : Boolean(stats.finished || stats.state === "done" || wasFinished);

  if (progressKnown) {
    record.persistedFileProgress = progress;
  }

  if (!finished) {
    if (shouldForgetCompletion({ wasFinished, finished, progressKnown })) {
      record.persistedFinished = false;
      record.completedAt = 0;
      record._completedAtResolved = false;
    }
    return;
  }

  record.persistedFinished = true;
  ensureCompletedAt(record, { justFinished: !wasFinished });
}

function pausedFileSet(record) {
  return new Set(normalizeSelectedIndexes(record?.pausedFileIndexes, -1));
}

function planFileDownloads(record, fileProgress = []) {
  const paused = pausedFileSet(record);
  const selected = selectedVideoEntries(record);
  const completed = selected.filter((file) =>
    isFileComplete(file, fileProgress),
  );
  const waiting = selected.filter(
    (file) => !paused.has(file.index) && !isFileComplete(file, fileProgress),
  );
  const downloading = waiting.slice(0, maxConcurrentDownloads);
  const queuedFiles = waiting.slice(maxConcurrentDownloads);
  const classified = classifyFiles(record.files || []);
  const activeVideos = [...completed, ...downloading];
  const matchedSubs = matchSubtitlesForVideos(
    activeVideos,
    classified.subtitles,
  );
  return {
    downloadIndexes: downloading.map((file) => file.index),
    queuedIndexes: queuedFiles.map((file) => file.index),
    pausedIndexes: [...paused],
    doneIndexes: completed.map((file) => file.index),
    onlyFiles: buildOnlyFileIndexes(activeVideos, matchedSubs),
    waitingCount: waiting.length,
  };
}

function isRecordFinished(record) {
  const stats = record?._lastStats;
  if (hasSettledStats(stats)) {
    const progress = Array.isArray(stats.file_progress) ? stats.file_progress : [];
    if (progress.length) {
      return isProgressFinished(record, progress, stats);
    }
    // 进度还没填上时，沿用 rqbit 的 finished 或上次落盘，避免启动瞬间被判成未完成
    if (stats.finished || stats.state === "done" || record?.persistedFinished) {
      return true;
    }
    return false;
  }
  if (record?.persistedFinished) {
    return true;
  }
  if (record?.persistedFileProgress?.length) {
    return isProgressFinished(record, record.persistedFileProgress, stats);
  }
  return false;
}

function wantsDownloadSlot(record) {
  if (
    !record ||
    record.userPaused ||
    (record.needsFilePick && !record.filePickConfirmed) ||
    record.errorMessage ||
    isRecordFinished(record)
  ) {
    return false;
  }
  const plan = planFileDownloads(
    record,
    effectiveFileProgress(record, record._lastStats),
  );
  return plan.waitingCount > 0;
}

function hasActiveDownloads() {
  for (const record of records.values()) {
    if (!wantsDownloadSlot(record)) {
      continue;
    }
    if (queued.has(record.infoHash)) {
      continue;
    }
    return true;
  }
  return false;
}

function canToggleSeeder(record) {
  return Boolean(
    record &&
    !record.userPaused &&
    !record._preparing &&
    !(record.needsFilePick && !record.filePickConfirmed) &&
    !isInitializingStats(record._lastStats) &&
    isRecordFinished(record),
  );
}

/** 无下载任务时 pause 已完成种子以停做种；有下载或关闭该选项时再拉起 */
async function syncIdleSeeding() {
  if (syncingIdleSeeding) {
    pendingIdleSeeding = true;
    return;
  }
  const client = getRqbitClient();
  if (!client) {
    return;
  }
  syncingIdleSeeding = true;
  try {
    const keepSeeding = !stopUploadWhenIdle || hasActiveDownloads();
    for (const record of records.values()) {
      if (!canToggleSeeder(record)) {
        continue;
      }
      const paused = torrentState(record._lastStats) === "paused";
      if (keepSeeding) {
        if (paused) {
          await client.startTorrent(record.infoHash).catch(() => {});
          if (record._lastStats) {
            record._lastStats = { ...record._lastStats, state: "live" };
          }
        }
        continue;
      }
      if (!paused) {
        await client.pauseTorrent(record.infoHash).catch(() => {});
        if (record._lastStats) {
          record._lastStats = { ...record._lastStats, state: "paused" };
        }
      }
    }
  } finally {
    syncingIdleSeeding = false;
    if (pendingIdleSeeding) {
      pendingIdleSeeding = false;
      await syncIdleSeeding();
    }
  }
}

function normalizeSelectedIndexes(indexes, fallbackIndex = -1) {
  const list = Array.isArray(indexes)
    ? indexes.map((item) => Number(item)).filter((item) => item >= 0)
    : [];
  if (list.length) {
    return [...new Set(list)];
  }
  if (fallbackIndex >= 0) {
    return [fallbackIndex];
  }
  return [];
}

function selectedVideoEntries(record) {
  const classified = classifyFiles(record.files || []);
  const indexSet = new Set(
    normalizeSelectedIndexes(
      record.selectedFileIndexes,
      record.selectedFileIndex,
    ),
  );
  if (!indexSet.size) {
    return classified.videos;
  }
  return classified.videos.filter((item) => indexSet.has(item.index));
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
      if (
        (record.userPaused ||
          (record.needsFilePick && !record.filePickConfirmed)) &&
        !record._preparing
      ) {
        queued.delete(record.infoHash);
        stopPlayPrefetch(record.infoHash);
        // 选片阶段不要在 initializing 时 pause，否则 rqbit 会卡死
        if (
          record.needsFilePick &&
          (!record._lastStats || isInitializingStats(record._lastStats))
        ) {
          continue;
        }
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
        }
        startPlayPrefetch(record);
        continue;
      }
      if (record._preparing) {
        continue;
      }
      queued.add(record.infoHash);
      stopPlayPrefetch(record.infoHash);
      await client.pauseTorrent(record.infoHash).catch(() => {});
    }
  } finally {
    enforcingSlots = false;
    if (pendingEnforcePreferHash) {
      const nextPrefer = pendingEnforcePreferHash;
      pendingEnforcePreferHash = null;
      await enforceDownloadSlots({ preferHash: nextPrefer });
    } else {
      await syncIdleSeeding();
    }
  }
}

function mapStatus({
  state,
  finished,
  error,
  numPeers,
  userPaused,
  queued,
  needsFilePick,
}) {
  if (error) {
    return "error";
  }
  if (needsFilePick) {
    return "paused";
  }
  if (finished || state === "done") {
    return "done";
  }
  if (userPaused) {
    return "paused";
  }
  if (queued) {
    return "queued";
  }
  // rqbit 未拉起或槽位调度时也会是 paused，不能当成用户暂停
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

async function waitForTorrentFiles(infoHash, timeoutMs = METADATA_TIMEOUT) {
  const client = getClient();
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const detail = await client.getTorrent(infoHash);
      // 可识别视频直接用；完整但非视频列表交给 finalize 区分报错；空壳继续等
      if (isUsableDetail(detail, infoHash)) {
        return detail;
      }
      if (
        detail?.files?.length &&
        !isIncompleteDetail(detail) &&
        detailHashMatches(detail, infoHash)
      ) {
        return detail;
      }
    } catch {
      // 种子可能尚未加入 session，继续轮询
    }
    await sleep(METADATA_POLL_INTERVAL);
  }

  throw new Error("获取种子元数据超时，可继续等待或检查网络");
}

function torrentState(stats) {
  return String(stats?.state || "").toLowerCase();
}

function isInitializingStats(stats) {
  return torrentState(stats) === "initializing";
}

function isInitializingError(error) {
  const message = error?.message || "";
  return (
    message.includes("can't update initializing") ||
    message.includes("initializing torrent")
  );
}

/**
 * rqbit 在 initializing 期间 pause 会中断校验并永远卡死。
 * 若已被 pause，需要 start 才能走完 initializing → paused/live。
 */
async function waitUntilTorrentSettled(infoHash, timeoutMs = METADATA_TIMEOUT) {
  const client = getClient();
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const stats = await client.getStats(infoHash).catch(() => null);
    const state = torrentState(stats);
    if (state === "error") {
      throw new Error(stats?.error || "种子初始化失败");
    }
    if (state && state !== "initializing") {
      return stats;
    }
    await client.startTorrent(infoHash).catch(() => {});
    await sleep(METADATA_POLL_INTERVAL);
  }

  throw new Error("种子仍在初始化，请稍后再试");
}

async function updateOnlyFilesWhenReady(infoHash, onlyFiles) {
  const client = getClient();
  await waitUntilTorrentSettled(infoHash);
  let lastError = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      await client.updateOnlyFiles(infoHash, onlyFiles);
      return;
    } catch (error) {
      lastError = error;
      if (!isInitializingError(error)) {
        throw error;
      }
      await client.startTorrent(infoHash).catch(() => {});
      await sleep(400);
      await waitUntilTorrentSettled(infoHash, 30_000);
    }
  }
  throw lastError || new Error("无法更新下载文件");
}

async function pauseAfterInitializing(record) {
  const client = getClient();
  const deadline = Date.now() + METADATA_TIMEOUT;
  while (Date.now() < deadline) {
    if (!record.needsFilePick || record.filePickConfirmed) {
      return;
    }
    const stats = await client.getStats(record.infoHash).catch(() => null);
    if (stats) {
      record._lastStats = stats;
    }
    const state = torrentState(stats);
    if (state === "error") {
      return;
    }
    if (state === "initializing") {
      if (stats?.initializing_paused) {
        await client.startTorrent(record.infoHash).catch(() => {});
      }
      await sleep(METADATA_POLL_INTERVAL);
      continue;
    }
    await client.pauseTorrent(record.infoHash).catch(() => {});
    return;
  }
}

function isAlreadyExistsError(error) {
  const message = error?.message || "";
  return (
    message.includes("already") ||
    message.includes("exist") ||
    message.includes("存在")
  );
}

function isTimeoutError(error) {
  const message = error?.message || "";
  return (
    message.includes("timeout") ||
    message.includes("超时") ||
    message.includes("initializing")
  );
}

/** 将会话中无元数据的磁力替换为完整种子文件 */
async function addOrReplaceTorrent(
  infoHash,
  source,
  { outputFolder, timeoutMs } = {},
) {
  const client = getClient();
  try {
    return await client.addTorrent(source, {
      outputFolder,
      timeoutMs,
      overwrite: true,
    });
  } catch (error) {
    if (!isAlreadyExistsError(error)) {
      throw error;
    }
    const existing = await client.getTorrent(infoHash).catch(() => null);
    if (isUsableDetail(existing, infoHash)) {
      return { details: existing };
    }
    if (existing) {
      logRejectedDetail("already-exists", infoHash, existing);
    }
    await client.forgetTorrent(infoHash).catch(() => {});
    return client.addTorrent(source, {
      outputFolder,
      timeoutMs,
      overwrite: true,
    });
  }
}

async function syncFileDownloadSelection(record, { waitReady = false } = {}) {
  if (record.needsFilePick || record._preparing || !record.files?.length) {
    return;
  }
  const plan = planFileDownloads(
    record,
    effectiveFileProgress(record, record._lastStats),
  );
  const key = plan.onlyFiles.join(",");
  if (key === record._onlyFilesKey) {
    return;
  }

  const client = getClient();
  if (!plan.onlyFiles.length) {
    record._onlyFilesKey = "";
    queued.delete(record.infoHash);
    await client.pauseTorrent(record.infoHash).catch(() => {});
    return;
  }

  if (waitReady) {
    await updateOnlyFilesWhenReady(record.infoHash, plan.onlyFiles);
  } else if (!isInitializingStats(record._lastStats)) {
    await client.updateOnlyFiles(record.infoHash, plan.onlyFiles);
  } else {
    return;
  }
  record._onlyFilesKey = key;
}

function resolveFileStatus(
  file,
  { torrentStatus, plan, fileProgress, record },
) {
  if (isFileComplete(file, fileProgress)) {
    return "done";
  }
  if (plan.pausedIndexes.includes(file.index)) {
    return "paused";
  }
  if (
    (record.needsFilePick && !record.filePickConfirmed) ||
    record._preparing ||
    torrentStatus === "metadata"
  ) {
    return "metadata";
  }
  if (torrentStatus === "paused") {
    return "paused";
  }
  if (torrentStatus === "error") {
    return "error";
  }
  if (torrentStatus === "queued" || plan.queuedIndexes.includes(file.index)) {
    return "queued";
  }
  if (torrentStatus === "stalled") {
    return "stalled";
  }
  return "downloading";
}

function unselectedVideoIndexes(record) {
  const classified = classifyFiles(record.files || []);
  const selected = new Set(
    normalizeSelectedIndexes(
      record.selectedFileIndexes,
      record.selectedFileIndex,
    ),
  );
  return classified.videos
    .map((item) => item.index)
    .filter((index) => !selected.has(index));
}

async function applyDownloadSelection(
  record,
  videoIndexes,
  { merge = false } = {},
) {
  const classified = classifyFiles(record.files || []);
  const prevSelected = new Set(
    normalizeSelectedIndexes(
      record.selectedFileIndexes,
      record.selectedFileIndex,
    ),
  );
  const indexSet = new Set(
    merge ? [...prevSelected, ...videoIndexes] : videoIndexes,
  );
  const selectedVideos = classified.videos.filter((item) =>
    indexSet.has(item.index),
  );
  if (!selectedVideos.length) {
    throw new Error("请至少选择一个视频文件");
  }
  const keepPlayIndex = Number(record.selectedFileIndex);
  const playIndex = selectedVideos.some((item) => item.index === keepPlayIndex)
    ? keepPlayIndex
    : selectedVideos[0].index;

  record.selectedFileIndexes = selectedVideos.map((item) => item.index);
  record.selectedFileIndex = playIndex;
  record.pausedFileIndexes = normalizeSelectedIndexes(
    record.pausedFileIndexes,
    -1,
  ).filter((index) => indexSet.has(index) && prevSelected.has(index));
  record.needsFilePick = false;
  record.filePickConfirmed = true;
  record.errorMessage = "";
  record.persistedFinished = false;
  record.persistedFileProgress = undefined;
  record.completedAt = 0;
  record._completedAtResolved = false;
  record.tailReady = !isHtml5Friendly(record.files?.[playIndex]?.name);
  if (record.headPrefetchKey !== playIndex) {
    record.headPrefetchKey = undefined;
    record.faststart = undefined;
  }
  record._static = null;
  record._onlyFilesKey = undefined;

  await syncFileDownloadSelection(record, { waitReady: true });
}

async function enterFilePick(record) {
  const classified = classifyFiles(record.files || []);
  record.needsFilePick = true;
  record.selectedFileIndexes = classified.videos.map((item) => item.index);
  record.selectedFileIndex = classified.videos[0]?.index ?? 0;
  record.tailReady = true;
  record._static = null;
  queued.delete(record.infoHash);
  // 初始化未完成时 pause 会卡死，等 paused/live 后再暂停
  pauseAfterInitializing(record).catch((error) => {
    console.warn("[engine] 选片等待初始化失败", record.infoHash, error);
  });
}

async function finalizeRecord(
  record,
  detail,
  { selectedFileIndex = -1, selectedFileIndexes, skipFilePick = false } = {},
) {
  const client = getClient();
  const files = mapRqbitFiles(detail?.files || []);
  const classified = classifyFiles(files);
  if (!classified.videos.length) {
    const sample = files.slice(0, 8).map((item) => ({
      name: item.name || "(无名)",
      ext: item.ext,
      length: item.length,
    }));
    console.warn(
      "[engine] 无可用视频",
      record.infoHash,
      `hash=${detail?.info_hash || "?"}`,
      `文件 ${files.length} 个`,
      sample,
    );
    if (!files.length || isIncompleteDetail(detail)) {
      throw new Error("尚未获取到种子文件列表，请重试或检查网络");
    }
    throw new Error("种子中没有可识别的视频文件");
  }

  record.files = files;
  record.name = detail.name || record.name;
  record.infoHash = normalizeHash(detail.info_hash || record.infoHash);
  applyTotalPieces(record, detail);
  record.errorMessage = "";
  record._preparing = false;
  record._static = null;

  if (!files.length) {
    await waitForTorrentFiles(record.infoHash);
  }

  const explicitIndexes = Array.isArray(selectedFileIndexes)
    ? selectedFileIndexes
        .map((item) => Number(item))
        .filter((item) => item >= 0)
    : [];
  const shouldPick =
    classified.videos.length > 1 &&
    !skipFilePick &&
    explicitIndexes.length === 0;

  console.info(
    "[engine] 文件列表",
    record.infoHash,
    `共 ${files.length} 个，视频 ${classified.videos.length} 个`,
    classified.videos.map((item) => item.name),
  );

  if (shouldPick) {
    await enterFilePick(record);
    await enforceDownloadSlots();
    const stats = await client.getStats(record.infoHash).catch(() => null);
    record._lastStats = stats;
    pushUpdate();
    return snapshotOf(record, stats);
  }

  const videoIndexes = explicitIndexes.length
    ? explicitIndexes
    : normalizeSelectedIndexes(selectedFileIndexes, selectedFileIndex);
  await applyDownloadSelection(
    record,
    videoIndexes.length ? videoIndexes : [classified.videos[0].index],
  );
  await enforceDownloadSlots();

  const stats = await client.getStats(record.infoHash).catch(() => null);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

/** 磁力链路：加入 session，超时则轮询等元数据（原串行逻辑） */
async function resolveMagnetDetail(infoHash, enriched, targetPath) {
  try {
    const result = await addOrReplaceTorrent(infoHash, enriched, {
      outputFolder: targetPath,
      timeoutMs: MAGNET_ADD_TIMEOUT,
    });
    return result.details || result;
  } catch (error) {
    if (isAlreadyExistsError(error)) {
      return getClient().getTorrent(infoHash);
    }
    if (isTimeoutError(error)) {
      return waitForTorrentFiles(infoHash);
    }
    throw error;
  }
}

/**
 * 双轨取元数据：磁力 DHT 立即启动，同时跑 HTTP 种子缓存。
 * 谁先拿到可用元数据用谁；缓存命中但磁力已先赢则丢弃缓存。
 */
async function resolveDetailParallel(infoHash, enriched, targetPath) {
  let magnetDetail = null;
  let magnetFailed = null;
  const magnetDone = (async () => {
    try {
      const result = await addOrReplaceTorrent(infoHash, enriched, {
        outputFolder: targetPath,
        timeoutMs: MAGNET_ADD_TIMEOUT,
      });
      magnetDetail = result.details || result;
      if (
        !isUsableDetail(magnetDetail, infoHash) &&
        isIncompleteDetail(magnetDetail)
      ) {
        magnetDetail = await waitForTorrentFiles(infoHash);
      }
    } catch (error) {
      try {
        if (isAlreadyExistsError(error)) {
          magnetDetail = await getClient().getTorrent(infoHash);
        } else if (isTimeoutError(error)) {
          magnetDetail = await waitForTorrentFiles(infoHash);
        } else {
          magnetFailed = error;
        }
      } catch (inner) {
        magnetFailed = inner;
      }
    }
  })();

  const cacheBytes = await fetchTorrentByInfoHash(infoHash).catch(() => null);
  if (cacheBytes && !isUsableDetail(magnetDetail, infoHash)) {
    try {
      const result = await addOrReplaceTorrent(infoHash, cacheBytes, {
        outputFolder: targetPath,
        timeoutMs: TORRENT_FILE_TIMEOUT,
      });
      const cached = result.details || result;
      if (isUsableDetail(cached, infoHash)) {
        console.info("[engine] 已用种子文件加入任务", infoHash);
        return cached;
      }
      // 缓存种子不可用（无视频/坏元数据），交还磁力链路做最终判定
      logRejectedDetail("http-cache", infoHash, cached);
    } catch (error) {
      console.warn("[engine] 种子文件加入失败，回退磁力", error?.message);
      // 替换途中若清空了会话，补回磁力任务，磁力轮询会自行收敛
      addOrReplaceTorrent(infoHash, enriched, {
        outputFolder: targetPath,
        timeoutMs: MAGNET_ADD_TIMEOUT,
      }).catch(() => {});
    }
  } else if (cacheBytes) {
    console.info("[engine] 磁力已先拿到元数据，丢弃缓存种子", infoHash);
  }

  await magnetDone;
  if (magnetFailed) {
    throw magnetFailed;
  }
  return magnetDetail;
}

async function prepareMagnet(record, magnetUri, options = {}) {
  const targetPath = options.downloadPath || downloadPath;
  const enriched = enrichMagnet(magnetUri);
  const skipCache = Boolean(options.skipCache);

  try {
    let detail = null;

    if (skipCache) {
      detail = await resolveMagnetDetail(record.infoHash, enriched, targetPath);
    } else {
      detail = await resolveDetailParallel(
        record.infoHash,
        enriched,
        targetPath,
      );
    }

    if (
      !isUsableDetail(detail, record.infoHash) &&
      isIncompleteDetail(detail)
    ) {
      detail = await waitForTorrentFiles(record.infoHash);
    }

    if (detail && !detailHashMatches(detail, record.infoHash)) {
      logRejectedDetail("hash-mismatch", record.infoHash, detail);
      await discardTorrentHashes(record.infoHash, detail.info_hash);
      throw new Error("种子元数据与磁力不匹配，请重试");
    }

    await finalizeRecord(record, detail, options);
  } catch (error) {
    record.errorMessage = error.message || String(error);
    record._preparing = false;
    await enforceDownloadSlots();
    pushUpdate();
  }
}

function abortPrefetchMap(map, infoHash) {
  const entry = map.get(infoHash);
  if (!entry) {
    return;
  }
  try {
    entry.controller.abort();
  } catch {
    // ignore
  }
  map.delete(infoHash);
}

function stopHeadPrefetch(infoHash) {
  abortPrefetchMap(headPrefetches, infoHash);
}

function stopTailPrefetch(infoHash) {
  abortPrefetchMap(tailPrefetches, infoHash);
}

function stopPlayPrefetch(infoHash) {
  stopHeadPrefetch(infoHash);
  stopTailPrefetch(infoHash);
}

async function readStreamRange(
  url,
  start,
  end,
  signal,
  { collectPrefixBytes = 0 } = {},
) {
  const response = await fetch(url, {
    headers: { Range: `bytes=${start}-${end}` },
    signal,
  });
  if (!response.ok && response.status !== 206) {
    return { ok: false, prefix: null };
  }
  const reader = response.body?.getReader();
  if (!reader) {
    return { ok: false, prefix: null };
  }
  let prefix = collectPrefixBytes > 0 ? Buffer.alloc(0) : null;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (prefix && prefix.length < collectPrefixBytes && value) {
      prefix = Buffer.concat([
        prefix,
        Buffer.from(value.subarray(0, collectPrefixBytes - prefix.length)),
      ]);
    }
  }
  return { ok: true, prefix };
}

/**
 * 判定 MP4/m4v 是否 faststart（moov 在 mdat/moof 之前）。
 * prefix 为文件头部字节；截断、非 MP4、探测失败一律返回 false（保持拉尾部）。
 */
function isFaststartMp4(prefix) {
  if (!prefix || prefix.length < 8) {
    return false;
  }
  if (prefix.toString("ascii", 4, 8) !== "ftyp") {
    return false;
  }
  let offset = 0;
  while (offset + 8 <= prefix.length) {
    let size = prefix.readUInt32BE(offset);
    const type = prefix.toString("ascii", offset + 4, offset + 8);
    if (type === "moov") {
      return true;
    }
    if (type === "mdat" || type === "moof") {
      return false;
    }
    let headerLen = 8;
    if (size === 1) {
      // 64 位 largesize
      if (offset + 16 > prefix.length) {
        return false;
      }
      const high = prefix.readUInt32BE(offset + 8);
      const low = prefix.readUInt32BE(offset + 12);
      if (high > 0x1fffff) {
        return false;
      }
      size = high * 0x100000000 + low;
      headerLen = 16;
    } else if (size === 0) {
      // box 延续到文件尾，无法判定
      return false;
    }
    if (size < headerLen || offset + size > prefix.length) {
      return false;
    }
    offset += size;
  }
  return false;
}

function isMp4Family(fileName = "") {
  return /\.(mp4|m4v)$/i.test(String(fileName || ""));
}

function shouldSkipPrefetch(map, record, fileIndex) {
  const entry = map.get(record.infoHash);
  return Boolean(entry && entry.fileIndex === fileIndex);
}

async function startHeadPrefetch(record) {
  const fileIndex = record.selectedFileIndex;
  const file = record.files?.[fileIndex];
  if (!file || !(file.length > 0)) {
    return;
  }
  if (record.headPrefetchKey === fileIndex) {
    return;
  }
  if (shouldSkipPrefetch(headPrefetches, record, fileIndex)) {
    return;
  }
  if (isFileComplete(file, effectiveFileProgress(record, record._lastStats))) {
    record.headPrefetchKey = fileIndex;
    stopHeadPrefetch(record.infoHash);
    return;
  }

  stopHeadPrefetch(record.infoHash);
  const plan = prefetchPlan(file.length);
  const bytes = Math.min(plan.head, file.length);
  // 仅 MP4 家族需要探测 faststart，顺带采集头部供判定
  const probeMp4 = isMp4Family(file.name);
  const client = getClient();
  const url = client.buildStreamUrl(record.infoHash, fileIndex, file.name);
  const controller = new AbortController();
  headPrefetches.set(record.infoHash, { controller, fileIndex });

  try {
    const { ok, prefix } = await readStreamRange(
      url,
      0,
      bytes - 1,
      controller.signal,
      {
        collectPrefixBytes: probeMp4 ? MOOV_PROBE_BYTES : 0,
      },
    );
    if (ok) {
      record.headPrefetchKey = fileIndex;
      // faststart 的 moov 已在头部，无需再拉尾部
      if (probeMp4 && isFaststartMp4(prefix)) {
        record.faststart = true;
        record.tailReady = true;
        stopTailPrefetch(record.infoHash);
        console.info(
          "[engine] 检测到 faststart，跳过尾部预取",
          record.infoHash,
        );
        pushUpdate();
      }
    }
  } catch (error) {
    if (error?.name !== "AbortError") {
      // 片头预拉失败不阻断主流程
    }
  } finally {
    const current = headPrefetches.get(record.infoHash);
    if (current?.controller === controller) {
      headPrefetches.delete(record.infoHash);
    }
  }
}

async function startTailPrefetch(record) {
  const fileIndex = record.selectedFileIndex;
  const file = record.files?.[fileIndex];
  const plan = prefetchPlan(file?.length);
  if (
    !file ||
    !isHtml5Friendly(file.name) ||
    file.length < plan.tail * 2 ||
    // 头部已判定 faststart，moov 不在尾部
    record.faststart === true
  ) {
    record.tailReady = true;
    return;
  }
  if (shouldSkipPrefetch(tailPrefetches, record, fileIndex)) {
    return;
  }
  if (isFileComplete(file, effectiveFileProgress(record, record._lastStats))) {
    record.tailReady = true;
    stopTailPrefetch(record.infoHash);
    return;
  }

  stopTailPrefetch(record.infoHash);
  record.tailReady = false;
  const start = Math.max(0, file.length - plan.tail);
  const client = getClient();
  const url = client.buildStreamUrl(record.infoHash, fileIndex, file.name);
  const controller = new AbortController();
  tailPrefetches.set(record.infoHash, { controller, fileIndex });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TAIL_PREFETCH_TIMEOUT_MS);

  try {
    await readStreamRange(url, start, file.length - 1, controller.signal);
    // 预取失败也放行：mpv 开流时会自己再要片尾
    record.tailReady = true;
  } catch (error) {
    if (error?.name === "AbortError") {
      if (timedOut) {
        record.tailReady = true;
      }
    } else {
      record.tailReady = true;
    }
  } finally {
    clearTimeout(timeout);
    const current = tailPrefetches.get(record.infoHash);
    if (current?.controller === controller) {
      tailPrefetches.delete(record.infoHash);
    }
    pushUpdate();
  }
}

function startPlayPrefetch(record) {
  if (
    !record ||
    record.userPaused ||
    (record.needsFilePick && !record.filePickConfirmed) ||
    queued.has(record.infoHash)
  ) {
    return;
  }
  void startHeadPrefetch(record);
  void startTailPrefetch(record);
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
    selectedFileIndexes: normalizeSelectedIndexes(
      record.selectedFileIndexes,
      record.selectedFileIndex,
    ),
    selectedFileName: selected?.name || "",
    selectedLength: selected?.length || 0,
    needsFilePick: Boolean(record.needsFilePick),
    filePickConfirmed: Boolean(record.filePickConfirmed),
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
  const fileProgress = effectiveFileProgress(record, stats);
  const selectedVideos = selectedVideoEntries(record);
  const selectedLength = selectedVideos.reduce(
    (sum, item) => sum + (item.length || 0),
    0,
  );
  const selectedDownloaded = selectedVideos.reduce(
    (sum, item) => sum + (Number(fileProgress[item.index]) || 0),
    0,
  );
  const progress =
    selectedLength > 0 ? selectedDownloaded / selectedLength : mapped.progress;

  const staticPart = record._static || buildStaticSnapshot(record);
  if (!record._static && record.files?.length) {
    record._static = staticPart;
  }

  const finishedFromProgress =
    selectedLength > 0
      ? selectedDownloaded >= selectedLength
      : Boolean(mapped.finished || mapped.state === "done");
  const initializing = !hasSettledStats(stats);
  const finished = initializing
    ? Boolean(record.persistedFinished || finishedFromProgress)
    : finishedFromProgress;

  const tailReady =
    !staticPart.html5Friendly ||
    finished ||
    mapped.finished ||
    Boolean(record.tailReady);

  const torrentStatus = record._preparing
    ? "metadata"
    : mapStatus({
        state: mapped.state,
        finished,
        error: record.errorMessage || mapped.error,
        numPeers: mapped.numPeers,
        userPaused: record.userPaused,
        queued: queued.has(record.infoHash),
        needsFilePick: record.needsFilePick && !record.filePickConfirmed,
      });
  const plan = planFileDownloads(record, fileProgress);

  return {
    ...staticPart,
    videos: staticPart.videos.map((item) => ({
      ...item,
      downloaded: Number(fileProgress[item.index]) || 0,
      status: resolveFileStatus(item, {
        torrentStatus,
        plan,
        fileProgress,
        record,
      }),
      paused: plan.pausedIndexes.includes(item.index),
    })),
    progress,
    downloadSpeed: mapped.downloadSpeed,
    uploadSpeed: mapped.uploadSpeed,
    numPeers: mapped.numPeers,
    downloaded: selectedDownloaded || mapped.downloaded,
    uploaded: stats?.uploaded_bytes || 0,
    length: selectedLength || mapped.length,
    timeRemaining: mapped.timeRemaining,
    status: torrentStatus,
    errorMessage: record.errorMessage || mapped.error || "",
    ready:
      !record._preparing &&
      !(record.needsFilePick && !record.filePickConfirmed) &&
      (mapped.state !== "initializing" || finished) &&
      Boolean(record.files?.length),
    selectedDownloaded,
    needsFilePick: Boolean(record.needsFilePick),
    filePickConfirmed: Boolean(record.filePickConfirmed),
    selectedFileIndexes: normalizeSelectedIndexes(
      record.selectedFileIndexes,
      record.selectedFileIndex,
    ),
    pausedFileIndexes: normalizeSelectedIndexes(record.pausedFileIndexes, -1),
    tailReady,
    tailDone: tailReady ? 1 : 0,
    tailNeed: 1,
    lastDone: tailReady ? 1 : 0,
    lastNeed: 1,
    completedAt:
      torrentStatus === "done" ? normalizeCompletedAt(record.completedAt) : 0,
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
  return [...records.values()].map((record) => {
    const stats = record._lastStats;
    const finished = isRecordFinished(record);
    return {
      infoHash: record.infoHash,
      magnetUri: record.magnetUri,
      name: record.name,
      selectedFileIndex: record.selectedFileIndex,
      selectedFileIndexes: normalizeSelectedIndexes(
        record.selectedFileIndexes,
        record.selectedFileIndex,
      ),
      pausedFileIndexes: normalizeSelectedIndexes(record.pausedFileIndexes, -1),
      userPaused: Boolean(record.userPaused),
      finished,
      completedAt:
        finished && normalizeCompletedAt(record.completedAt)
          ? normalizeCompletedAt(record.completedAt)
          : undefined,
      fileProgress:
        hasSettledStats(stats) && stats.file_progress?.length
          ? stats.file_progress
          : record.persistedFileProgress || [],
    };
  });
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
      rememberFinishedState(record);
      if (remote.stats?.error) {
        record.errorMessage = remote.stats.error;
      }
      if (!record.files?.length) {
        await ensureRecordFiles(record);
      }
      await syncFileDownloadSelection(record).catch((error) => {
        console.warn("[engine] 同步分集下载失败", record.infoHash, error);
      });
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

/** 等 rqbit fastresume 出结果，避免已完成任务首屏被标成下载中 */
async function settleRestoredTorrents(timeoutMs = 2000) {
  const client = getRqbitClient();
  if (!client || !records.size) {
    return;
  }
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const torrents = await client
      .listTorrents({ withStats: true })
      .catch(() => []);
    const byHash = new Map(
      torrents.map((item) => [normalizeHash(item.info_hash), item]),
    );
    let pending = 0;
    for (const record of records.values()) {
      const remote = byHash.get(normalizeHash(record.infoHash));
      if (remote?.stats) {
        record.name = remote.name || record.name;
        record._lastStats = remote.stats;
        rememberFinishedState(record);
      }
      if (
        isInitializingStats(record._lastStats) &&
        !record.persistedFinished &&
        !record.persistedFileProgress?.length
      ) {
        pending += 1;
      }
    }
    if (!pending) {
      return;
    }
    await sleep(200);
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
    const selectedFileIndexes = normalizeSelectedIndexes(
      saved?.selectedFileIndexes,
      saved?.selectedFileIndex >= 0
        ? saved.selectedFileIndex
        : (defaultVideo?.index ?? -1),
    );
    const selectedFileIndex =
      selectedFileIndexes[0] ?? defaultVideo?.index ?? 0;

    const remoteFinished = Boolean(
      remote.stats?.finished || remote.stats?.state === "done",
    );
    records.set(infoHash, {
      infoHash,
      magnetUri:
        saved?.magnetUri ||
        `magnet:?xt=urn:btih:${infoHash}&dn=${encodeURIComponent(remote.name || "")}`,
      name: remote.name || detail.name || infoHash,
      files,
      selectedFileIndex,
      selectedFileIndexes,
      pausedFileIndexes: normalizeSelectedIndexes(saved?.pausedFileIndexes, -1),
      needsFilePick: false,
      filePickConfirmed:
        Array.isArray(saved?.selectedFileIndexes) &&
        saved.selectedFileIndexes.length > 0,
      userPaused: Boolean(saved?.userPaused),
      errorMessage: remote.stats?.error || "",
      persistedFinished: Boolean(saved?.finished) || remoteFinished,
      completedAt: normalizeCompletedAt(saved?.completedAt),
      persistedFileProgress: Array.isArray(saved?.fileProgress)
        ? saved.fileProgress
        : remote.stats?.file_progress || [],
      tailReady: !isHtml5Friendly(files[selectedFileIndex]?.name),
      totalPieces: Number(detail.total_pieces) || 0,
      _lastStats: remote.stats || null,
      _static: null,
    });

    const record = records.get(infoHash);
    ensureCompletedAt(record);
    if (record?.userPaused) {
      pauseAllIncompleteFiles(record);
    }

    if (
      saved &&
      !saved.userPaused &&
      !saved.finished &&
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
  applyTotalPieces(record, detail);
  record._static = null;
}

async function applyPlaybackFile(record, fileIndex) {
  record.selectedFileIndex = fileIndex;
  record.tailReady = !isHtml5Friendly(record.files?.[fileIndex]?.name);
  record.headPrefetchKey = undefined;
  record.faststart = undefined;
  await ensureRecordFiles(record);
  record._static = null;
  startPlayPrefetch(record);
}

export async function initEngine({
  downloadPath: path,
  uploadLimit: upload,
  stopUploadWhenIdle: stopIdleUpload,
  downloadLimit: download,
  listenPort: btPort,
  socksProxy: proxy,
  maxConcurrentDownloads: concurrent,
  savedTasks = [],
  onBroadcast,
}) {
  broadcast = onBroadcast || (() => {});
  downloadPath = path;
  // 0 = 不限速，注意不能用 || 回退，否则 0 会被误判回旧默认
  {
    const up = Number(upload);
    uploadLimit = Number.isFinite(up) && up >= 0 ? up : 0;
  }
  stopUploadWhenIdle = Boolean(stopIdleUpload);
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
  setMetadataProxy(getResolvedSocksProxy());
  setSearchProxy(getResolvedSocksProxy());

  const client = getClient();
  await client.setLimits({
    uploadBps: uploadLimit > 0 ? uploadLimit : null,
    downloadBps: downloadLimit > 0 ? downloadLimit : null,
  });

  await syncExistingTorrents(savedTasks);
  await settleRestoredTorrents();
  pushUpdate();

  statsTimer = setInterval(() => {
    refreshStats().catch((error) => {
      console.error("[engine] stats 轮询失败", error);
    });
  }, STATS_INTERVAL);
}

export async function addMagnet(
  magnetUri,
  {
    downloadPath: path,
    selectedFileIndex = -1,
    selectedFileIndexes,
    skipFilePick = false,
    skipCache = false,
  } = {},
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
    if (!skipFilePick) {
      const classified = classifyFiles(existing.files || []);
      if (classified.videos.length > 1) {
        if (!existing.filePickConfirmed) {
          existing._static = null;
          await enterFilePick(existing);
        } else if (unselectedVideoIndexes(existing).length) {
          existing.needsFilePick = true;
          existing._static = null;
          pushUpdate();
        }
      }
    }
    const snapshot = snapshotOf(existing, existing._lastStats);
    snapshot.reused = true;
    return snapshot;
  }

  const targetPath = path || downloadPath;
  mkdirSync(targetPath, { recursive: true });

  const client = getClient();

  // 已在 rqbit session 中，直接同步；坏元数据要丢掉再走磁力
  try {
    const detail = await client.getTorrent(infoHash);
    if (isUsableDetail(detail, infoHash)) {
      const record = {
        infoHash: normalizeHash(detail.info_hash || infoHash),
        magnetUri,
        name: detail.name || parseDisplayName(magnetUri) || infoHash,
        files: mapRqbitFiles(detail.files || []),
        selectedFileIndex,
        selectedFileIndexes: normalizeSelectedIndexes(
          selectedFileIndexes,
          selectedFileIndex,
        ),
        pausedFileIndexes: [],
        needsFilePick: false,
        userPaused: false,
        errorMessage: "",
        _preparing: false,
        tailReady: true,
        totalPieces: Number(detail.total_pieces) || 0,
        _lastStats: null,
        _static: null,
      };
      records.set(record.infoHash, record);
      pushUpdate();
      try {
        return await finalizeRecord(record, detail, {
          selectedFileIndex,
          selectedFileIndexes,
          skipFilePick,
        });
      } catch (error) {
        record.errorMessage = error.message || String(error);
        record._preparing = false;
        await enforceDownloadSlots();
        pushUpdate();
        return snapshotOf(record, record._lastStats);
      }
    }
    logRejectedDetail("session", infoHash, detail);
    await discardTorrentHashes(infoHash, detail?.info_hash);
  } catch {
    // 尚未加入 rqbit，走新建流程
  }

  const record = {
    infoHash,
    magnetUri,
    name: parseDisplayName(magnetUri) || infoHash,
    files: [],
    selectedFileIndex,
    selectedFileIndexes: normalizeSelectedIndexes(
      selectedFileIndexes,
      selectedFileIndex,
    ),
    pausedFileIndexes: [],
    needsFilePick: false,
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
    selectedFileIndexes,
    skipFilePick,
    skipCache,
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
  await applyPlaybackFile(record, Number(fileIndex));
  const stats = record._lastStats;
  pushUpdate();
  return snapshotOf(record, stats);
}

export async function pauseFile(infoHash, fileIndex) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  const index = Number(fileIndex);
  const selected = new Set(
    normalizeSelectedIndexes(
      record.selectedFileIndexes,
      record.selectedFileIndex,
    ),
  );
  if (!selected.has(index)) {
    throw new Error("该文件不在当前下载列表中");
  }
  const paused = pausedFileSet(record);
  paused.add(index);
  record.pausedFileIndexes = [...paused];
  record._static = null;
  record._onlyFilesKey = undefined;
  await syncFileDownloadSelection(record, { waitReady: true });
  await enforceDownloadSlots();
  const stats = await getClient()
    .getStats(record.infoHash)
    .catch(() => null);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

export async function resumeFile(infoHash, fileIndex) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  const index = Number(fileIndex);
  record.pausedFileIndexes = normalizeSelectedIndexes(
    record.pausedFileIndexes,
    -1,
  ).filter((item) => item !== index);
  record.userPaused = false;
  record._static = null;
  record._onlyFilesKey = undefined;
  await syncFileDownloadSelection(record, { waitReady: true });
  await enforceDownloadSlots({ preferHash: record.infoHash });
  const stats = await getClient()
    .getStats(record.infoHash)
    .catch(() => null);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

function pauseAllIncompleteFiles(record) {
  const progress = effectiveFileProgress(record, record._lastStats);
  const paused = pausedFileSet(record);
  for (const file of selectedVideoEntries(record)) {
    if (!isFileComplete(file, progress)) {
      paused.add(file.index);
    }
  }
  record.pausedFileIndexes = [...paused];
}

function resolveDownloadFilePath(record, file) {
  const rel = String(file.path || file.name || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..");
  if (!rel.length) {
    return "";
  }
  const candidates = [
    join(downloadPath, record.name || "", ...rel),
    join(downloadPath, ...rel),
  ];
  return candidates.find((item) => existsSync(item)) || candidates[0];
}

export async function removeFile(infoHash, fileIndex) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  const index = Number(fileIndex);
  const selected = normalizeSelectedIndexes(
    record.selectedFileIndexes,
    record.selectedFileIndex,
  );
  if (!selected.includes(index)) {
    throw new Error("该文件不在当前下载列表中");
  }
  const next = selected.filter((item) => item !== index);
  if (!next.length) {
    return removeTorrent(infoHash, true);
  }
  const file = record.files?.[index];
  const diskPath = file ? resolveDownloadFilePath(record, file) : "";
  record.selectedFileIndexes = next;
  if (record.selectedFileIndex === index) {
    record.selectedFileIndex = next[0];
  }
  record.pausedFileIndexes = normalizeSelectedIndexes(
    record.pausedFileIndexes,
    -1,
  ).filter((item) => item !== index);
  record._static = null;
  record._onlyFilesKey = undefined;
  await syncFileDownloadSelection(record, { waitReady: true });
  if (diskPath && existsSync(diskPath)) {
    try {
      rmSync(diskPath, { force: true });
    } catch (error) {
      console.warn("[engine] 删除分集文件失败", diskPath, error);
    }
  }
  await enforceDownloadSlots();
  const stats = await getClient()
    .getStats(record.infoHash)
    .catch(() => null);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

export async function cancelFilePick(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    return { ok: true };
  }
  if (!record.filePickConfirmed) {
    return removeTorrent(infoHash, true);
  }
  record.needsFilePick = false;
  record._static = null;
  await enforceDownloadSlots({ preferHash: record.infoHash });
  const stats = await getClient()
    .getStats(record.infoHash)
    .catch(() => null);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

export async function confirmFiles(infoHash, indexes) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  const videoIndexes = normalizeSelectedIndexes(indexes, -1);
  if (!videoIndexes.length) {
    throw new Error("请至少选择一个视频文件");
  }
  await applyDownloadSelection(record, videoIndexes, {
    merge: Boolean(record.filePickConfirmed),
  });
  record.userPaused = false;
  await enforceDownloadSlots({ preferHash: record.infoHash });
  const stats = await getClient()
    .getStats(record.infoHash)
    .catch(() => null);
  record._lastStats = stats;
  pushUpdate();
  return snapshotOf(record, stats);
}

export async function pauseTorrent(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  stopPlayPrefetch(record.infoHash);
  pauseAllIncompleteFiles(record);
  record.userPaused = true;
  queued.delete(record.infoHash);
  record._static = null;
  record._onlyFilesKey = undefined;
  await syncFileDownloadSelection(record, { waitReady: true }).catch(() => {});
  try {
    await getClient().pauseTorrent(record.infoHash);
  } catch (error) {
    const message = error?.message || "";
    // 全部子任务暂停后 only_files 为空时，前面已经把种子停掉了
    if (!message.includes("already paused")) {
      throw error;
    }
  }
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
  record.pausedFileIndexes = [];
  record.userPaused = false;
  queued.delete(record.infoHash);
  record._static = null;
  record._onlyFilesKey = undefined;
  await syncFileDownloadSelection(record, { waitReady: true });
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

export async function getPlayableBytes(infoHash, fileIndex) {
  const unknown = {
    contiguousBytes: 0,
    fileLength: 0,
    complete: false,
    unknown: true,
  };
  const record = findRecord(infoHash);
  if (!record) {
    return unknown;
  }

  const files = record.files || [];
  const index = Number(fileIndex);
  const file =
    files.find((item) => item.index === index) ||
    (Number.isFinite(index) && index >= 0 ? files[index] : null);
  const fileLength = Number(file?.length) || 0;
  if (!file || fileLength <= 0) {
    return { ...unknown, fileLength };
  }

  const fileProgress = effectiveFileProgress(record, record._lastStats);
  if (isFileComplete(file, fileProgress)) {
    return {
      contiguousBytes: fileLength,
      fileLength,
      complete: true,
      unknown: false,
    };
  }

  const totalPieces = await ensureTotalPieces(record);
  const pieceLength = derivePieceLength(torrentTotalLength(files), totalPieces);
  if (!pieceLength) {
    return { contiguousBytes: 0, fileLength, complete: false, unknown: true };
  }

  try {
    const haves = await getHavesCached(record.infoHash);
    const bitLength = Number(haves?.bitLength) || totalPieces;
    const offset = fileOffsetInTorrent(files, file.index);
    const startPiece = Math.floor(offset / pieceLength);
    const missing = RqbitClient.firstMissingPiece(
      haves.buffer,
      bitLength,
      startPiece,
    );
    const contiguousBytes = Math.min(
      fileLength,
      Math.max(0, missing * pieceLength - offset),
    );
    return {
      contiguousBytes,
      fileLength,
      complete: contiguousBytes >= fileLength,
      unknown: false,
    };
  } catch {
    return { contiguousBytes: 0, fileLength, complete: false, unknown: true };
  }
}

export async function removeTorrent(infoHash, deleteFiles = false) {
  const record = findRecord(infoHash);
  if (!record) {
    return { ok: true };
  }
  stopPlayPrefetch(record.infoHash);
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
  clearHavesCache(record.infoHash);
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
      if (existing && item.selectedFileIndexes) {
        existing.selectedFileIndexes = normalizeSelectedIndexes(
          item.selectedFileIndexes,
          item.selectedFileIndex,
        );
        existing.filePickConfirmed = existing.selectedFileIndexes.length > 0;
      }
      if (existing && item.pausedFileIndexes) {
        existing.pausedFileIndexes = normalizeSelectedIndexes(
          item.pausedFileIndexes,
          -1,
        );
      }
      if (existing && Array.isArray(item.fileProgress)) {
        existing.persistedFileProgress = item.fileProgress;
      }
      applySavedCompletion(existing, item);
      continue;
    }
    try {
      await addMagnet(item.magnetUri, {
        downloadPath: basePath,
        selectedFileIndex: item.selectedFileIndex ?? -1,
        selectedFileIndexes: item.selectedFileIndexes,
        skipFilePick: true,
      });
      applySavedCompletion(findRecord(item.infoHash), item);
    } catch (error) {
      console.error("恢复任务失败", item.infoHash, error);
    }
  }

  // 重启后仍停在「获取元数据」的任务，走 HTTP 缓存 / 磁力补解析
  for (const record of records.values()) {
    if (record.files?.length || record._preparing) {
      continue;
    }
    record._preparing = true;
    record.errorMessage = "";
    prepareMagnet(record, record.magnetUri, {
      downloadPath: basePath,
      selectedFileIndex: record.filePickConfirmed
        ? record.selectedFileIndex
        : -1,
      selectedFileIndexes: record.filePickConfirmed
        ? record.selectedFileIndexes
        : [],
      skipFilePick: Boolean(record.filePickConfirmed),
    });
  }

  for (const record of records.values()) {
    if (
      record.filePickConfirmed ||
      record.needsFilePick ||
      record._preparing ||
      record.errorMessage
    ) {
      continue;
    }
    const classified = classifyFiles(record.files || []);
    if (classified.videos.length > 1) {
      await enterFilePick(record);
    }
  }

  for (const record of records.values()) {
    if (record.userPaused) {
      pauseAllIncompleteFiles(record);
    }
  }

  await settleRestoredTorrents();
  await enforceDownloadSlots();
  pushUpdate();
}

export async function retryTorrent(infoHash) {
  const record = findRecord(infoHash);
  if (!record) {
    throw new Error("任务不存在");
  }
  record.errorMessage = "";
  const classified = classifyFiles(record.files || []);
  if (classified.videos.length) {
    const indexes = normalizeSelectedIndexes(
      record.selectedFileIndexes,
      record.selectedFileIndex,
    );
    await applyDownloadSelection(
      record,
      indexes.length ? indexes : [classified.videos[0].index],
    );
    record.userPaused = false;
    await enforceDownloadSlots({ preferHash: record.infoHash });
    const stats = await getClient()
      .getStats(record.infoHash)
      .catch(() => null);
    record._lastStats = stats;
    pushUpdate();
    return snapshotOf(record, stats);
  }
  const selected = record.selectedFileIndex;
  const selectedFileIndexes = record.selectedFileIndexes;
  const magnetUri = record.magnetUri;
  await removeTorrent(infoHash, false);
  return addMagnet(magnetUri, {
    downloadPath,
    selectedFileIndex: selected,
    selectedFileIndexes,
    skipFilePick: true,
    skipCache: true,
  });
}

/** 清空 rqbit 会话后重启引擎，并按已保存任务重新拉取元数据 */
export async function resetEngineSession() {
  const saved = persistableTasks();
  for (const hash of records.keys()) {
    stopPlayPrefetch(hash);
  }
  records.clear();
  queued.clear();
  clearHavesCache();

  await stopRqbit({ immediate: true });
  const persist = sessionPath();
  if (existsSync(persist)) {
    rmSync(persist, { recursive: true, force: true });
  }
  mkdirSync(persist, { recursive: true });

  await startRqbit({
    downloadPath,
    persistencePath: persist,
    listenPort,
    socksProxy,
  });
  setMetadataProxy(getResolvedSocksProxy());
  setSearchProxy(getResolvedSocksProxy());
  const client = getClient();
  await client.setLimits({
    uploadBps: uploadLimit > 0 ? uploadLimit : null,
    downloadBps: downloadLimit > 0 ? downloadLimit : null,
  });

  pushUpdate();
  await restoreTasks(saved, downloadPath);
  return { ok: true };
}

export async function destroyEngine({ deleteFiles = false } = {}) {
  if (statsTimer) {
    clearInterval(statsTimer);
    statsTimer = null;
  }

  for (const hash of records.keys()) {
    stopPlayPrefetch(hash);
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
  clearHavesCache();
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

export async function applyStopUploadWhenIdle(enabled) {
  stopUploadWhenIdle = Boolean(enabled);
  await syncIdleSeeding();
  pushUpdate();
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
  for (const record of records.values()) {
    record._onlyFilesKey = undefined;
    await syncFileDownloadSelection(record).catch(() => {});
  }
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
  setMetadataProxy(getResolvedSocksProxy());
  setSearchProxy(getResolvedSocksProxy());
  return getProxyStatus();
}

/** 重新检测 HTTP 代理并以当前手动 SOCKS 规则重启引擎 */
export async function redetectAndRestartProxy() {
  await restartRqbit({
    downloadPath,
    persistencePath: sessionPath(),
    listenPort,
    socksProxy,
  });
  setMetadataProxy(getResolvedSocksProxy());
  setSearchProxy(getResolvedSocksProxy());
  return getProxyStatus();
}

export { getProxyStatus };
