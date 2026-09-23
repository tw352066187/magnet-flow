export function formatBytes(bytes = 0) {
  if (!bytes || bytes < 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** index;
  return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${units[index]}`;
}

export function formatSpeed(bytesPerSecond = 0) {
  return `${formatBytes(bytesPerSecond)}/s`;
}

export function formatDuration(seconds = 0, forceHours = false) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return forceHours ? "00:00:00" : "00:00";
  }
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(rest).padStart(2, "0");
  if (hours > 0 || forceHours) {
    const hh = String(hours).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatPercent(progress = 0) {
  return `${Math.min(100, Math.max(0, progress * 100)).toFixed(1)}%`;
}

function padTime(value) {
  return String(value).padStart(2, "0");
}

/** 已完成任务的完成时间：今天/昨天用相对日期，更早的用月日 */
export function formatCompletedAt(timestamp) {
  const date = new Date(Number(timestamp));
  if (!timestamp || Number.isNaN(date.getTime())) {
    return null;
  }
  const hm = `${padTime(date.getHours())}:${padTime(date.getMinutes())}`;
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfThatDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const dayDiff = Math.round((startOfToday - startOfThatDay) / 86400000);
  let label = `${padTime(date.getMonth() + 1)}-${padTime(date.getDate())} ${hm}`;
  if (dayDiff === 0) {
    label = `今天 ${hm}`;
  } else if (dayDiff === 1) {
    label = `昨天 ${hm}`;
  } else if (date.getFullYear() !== now.getFullYear()) {
    label = `${date.getFullYear()}-${label}`;
  }
  return {
    label,
    exact: `${date.getFullYear()}-${padTime(date.getMonth() + 1)}-${padTime(date.getDate())} ${hm}`,
    iso: date.toISOString(),
  };
}

export const STATUS_TEXT = {
  metadata: "获取元数据",
  downloading: "下载中",
  queued: "排队中",
  paused: "已暂停",
  done: "已完成",
  stalled: "暂无节点",
  error: "出错",
};
