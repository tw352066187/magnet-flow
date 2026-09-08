const VIDEO_EXTS = new Set([
  "mp4",
  "mkv",
  "webm",
  "avi",
  "mov",
  "m4v",
  "ts",
  "m2ts",
  "mts",
  "m2t",
  "flv",
  "wmv",
  "mpg",
  "mpeg",
  "ogv",
  "vob",
  "iso",
  "mpv",
  "divx",
  "xvid",
  "rmvb",
  "rm",
  "3gp",
  "f4v",
  "asf",
  "tp",
  "trp",
]);

const SUB_EXTS = new Set(["srt", "vtt", "ass", "ssa", "sub", "idx", "sup"]);

const JUNK_EXTS = new Set([
  "nfo",
  "txt",
  "jpg",
  "jpeg",
  "png",
  "gif",
  "bmp",
  "webp",
  "svg",
  "url",
  "md5",
  "sfv",
  "cue",
  "log",
  "m3u",
  "m3u8",
  "html",
  "htm",
  "xml",
  "pdf",
  "exe",
  "dll",
  "db",
  "ini",
  "mpls",
  "clpi",
  "bdmv",
  "bdjo",
]);

const MIN_VIDEO_BYTES = 8 * 1024 * 1024;

function extOf(name) {
  const base =
    String(name || "")
      .split(/[/\\]/)
      .pop() || "";
  const index = base.lastIndexOf(".");
  return index >= 0 ? base.slice(index + 1).toLowerCase() : "";
}

function fileBaseName(name = "") {
  const base = String(name).split(/[/\\]/).pop() || String(name);
  const index = base.lastIndexOf(".");
  return (index >= 0 ? base.slice(0, index) : base).toLowerCase();
}

function isPaddingFile(file = {}) {
  if (file.attributes?.padding || file.padding) {
    return true;
  }
  const name = String(file.name || file.path || "").toLowerCase();
  return name.includes("_____padding_file") || name.includes(".pad");
}

function isVideoFile(file) {
  if (isPaddingFile(file)) {
    return false;
  }
  const ext = file.ext || extOf(file.name || file.path);
  if (VIDEO_EXTS.has(ext)) {
    return true;
  }
  if (SUB_EXTS.has(ext) || JUNK_EXTS.has(ext)) {
    return false;
  }
  return (Number(file.length) || 0) >= MIN_VIDEO_BYTES;
}

export function compareFilePath(a, b) {
  const left = String(a.path || a.name || "");
  const right = String(b.path || b.name || "");
  return left.localeCompare(right, "zh-CN", {
    numeric: true,
    sensitivity: "base",
  });
}

export function classifyFiles(files) {
  const mapped = files.map((file, index) => {
    const name = file.name || file.path || "";
    return {
      index: file.index ?? index,
      name,
      path: file.path || name,
      length: Number(file.length) || 0,
      ext: extOf(name),
      padding: isPaddingFile(file),
    };
  });
  const usable = mapped.filter((item) => !item.padding);

  return {
    videos: usable.filter((item) => isVideoFile(item)).sort(compareFilePath),
    subtitles: usable
      .filter((item) => SUB_EXTS.has(item.ext))
      .sort(compareFilePath),
    all: usable,
  };
}

export function pickDefaultVideo(files) {
  const { videos } = classifyFiles(files);
  return videos[0] || null;
}

/** 按视频文件名匹配字幕（不含扩展名） */
export function matchSubtitlesForVideos(videos = [], subtitles = []) {
  const names = new Set(videos.map((item) => fileBaseName(item.name)));
  return subtitles.filter((item) => names.has(fileBaseName(item.name)));
}

export function buildOnlyFileIndexes(videos = [], subtitles = []) {
  return [
    ...new Set([
      ...videos.map((item) => item.index),
      ...subtitles.map((item) => item.index),
    ]),
  ].sort((a, b) => a - b);
}

export function buildStreamUrl(apiPort, infoHash, fileIndex, fileName = "") {
  const encodedName = fileName ? `/${encodeURIComponent(fileName)}` : "";
  return `http://127.0.0.1:${apiPort}/torrents/${infoHash}/stream/${fileIndex}${encodedName}`;
}

export function isHtml5Friendly(fileName = "") {
  const ext = extOf(fileName);
  return ext === "mp4" || ext === "webm" || ext === "ogv" || ext === "m4v";
}
