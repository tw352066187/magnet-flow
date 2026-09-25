/**
 * 完成时间只认「这次会话里真正下完」或「以前落盘的记录」。
 * 没有记录时，才用明显早于本次启动的文件修改时间补一次。
 *
 * rqbit 每次启动都会对已选文件 set_len。Windows 上这会把 mtime
 * 刷成打开软件的时刻。若拿这个 mtime 当完成时间，已完成列表会在
 * 每次启动时全部显示成「刚刚」。
 */

/** 启动前这几毫秒内的 mtime 仍视为本次启动碰到的，不用 */
export const MTIME_BEFORE_START_SLACK_MS = 2000;

/**
 * 落盘时间比可信的文件修改时间晚过这个间隔，就认为落盘值是以前
 * 被「打开软件的时间」盖掉的，改回文件时间。
 * 真正下完时两者只差几秒，不会被这条规则换掉。
 */
export const STORED_NEWER_THAN_FILE_MS = 2 * 60 * 1000;

export function normalizeCompletedAt(value) {
  const time = Number(value);
  return Number.isFinite(time) && time > 0 ? Math.round(time) : 0;
}

/** 早于本次进程启动的修改时间才可信；启动后被改过的返回 0 */
export function trustworthyMtime(mtimeMs, startedAt, now = Date.now()) {
  const time = normalizeCompletedAt(mtimeMs);
  const started = normalizeCompletedAt(startedAt) || now;
  if (!time || time >= started - MTIME_BEFORE_START_SLACK_MS) {
    return 0;
  }
  return time;
}

/**
 * @param {object} input
 * @param {number} [input.current] 记录里已有的完成时间
 * @param {boolean} [input.finished] 当前是否已完成
 * @param {boolean} [input.wasFinished] 本次观察前是否已完成
 * @param {boolean} [input.justFinished] 这次从「未完成」变成「已完成」
 * @param {number} [input.mtimeMs] 所选视频里最晚的文件修改时间
 * @param {number} [input.now]
 * @param {number} [input.startedAt] 本次进程启动时间
 * @returns {number} 毫秒时间戳；未知时为 0
 */
export function nextCompletedAt({
  current = 0,
  finished = false,
  wasFinished = false,
  justFinished = false,
  mtimeMs = 0,
  now = Date.now(),
  startedAt = now,
} = {}) {
  const existing = normalizeCompletedAt(current);
  const inferred = trustworthyMtime(mtimeMs, startedAt, now);
  // 没有旧记录、且这次是从「未完成」变成「已完成」：用现在。
  // 重新下载会先把记录清掉，所以这里不会盖掉真正的历史时间。
  if (justFinished && finished && !existing) {
    return normalizeCompletedAt(now);
  }
  if (existing) {
    if (inferred && existing > inferred + STORED_NEWER_THAN_FILE_MS) {
      return inferred;
    }
    return existing;
  }
  if (!finished && !wasFinished) {
    return 0;
  }
  return inferred;
}

/**
 * 实时进度还没就绪时，不能把已记下的完成时间清掉。
 * 只有分文件进度已经给出、并且明确没下完，才算真的变回未完成。
 */
export function shouldForgetCompletion({
  wasFinished = false,
  finished = false,
  progressKnown = false,
} = {}) {
  return Boolean(wasFinished && !finished && progressKnown);
}
