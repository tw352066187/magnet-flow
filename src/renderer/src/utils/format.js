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

export function formatEta(ms = 0) {
  if (!ms || !Number.isFinite(ms) || ms < 0 || ms === Number.MAX_SAFE_INTEGER) {
    return "--";
  }
  return formatDuration(ms / 1000);
}

export function formatPercent(progress = 0) {
  return `${Math.min(100, Math.max(0, progress * 100)).toFixed(1)}%`;
}

export function srtToVtt(srt = "") {
  const body = srt
    .replace(/\r+/g, "")
    .replace(/^\uFEFF/, "")
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  if (body.trim().startsWith("WEBVTT")) {
    return body;
  }
  return `WEBVTT\n\n${body}`;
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
