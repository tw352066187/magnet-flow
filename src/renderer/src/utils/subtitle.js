const LANG_LABELS = {
  eng: "英语",
  en: "英语",
  jpn: "日语",
  ja: "日语",
  chi: "中文",
  zho: "中文",
  zh: "中文",
  cmn: "普通话",
  yue: "粤语",
  kor: "韩语",
  ko: "韩语",
  fra: "法语",
  fre: "法语",
  fr: "法语",
  deu: "德语",
  ger: "德语",
  de: "德语",
  spa: "西班牙语",
  es: "西班牙语",
  rus: "俄语",
  ru: "俄语",
  ita: "意大利语",
  it: "意大利语",
  por: "葡萄牙语",
  pt: "葡萄牙语",
  tha: "泰语",
  th: "泰语",
  vie: "越南语",
  vi: "越南语",
  und: "未知",
};

const SCRIPT_NONE = 0;
const SCRIPT_GENERIC = 1;
const SCRIPT_TRADITIONAL = 2;
const SCRIPT_SIMPLIFIED = 3;

const SIMPLIFIED_TOKENS = new Set([
  "zh-hans",
  "zhhans",
  "hans",
  "zh-cn",
  "zhcn",
  "chs",
  "sc",
  "gb",
  "gb2312",
  "simplified",
  "cmn-hans",
]);

const TRADITIONAL_TOKENS = new Set([
  "zh-hant",
  "zhhant",
  "hant",
  "zh-tw",
  "zhtw",
  "zh-hk",
  "zhhk",
  "cht",
  "tc",
  "big5",
  "big-5",
  "traditional",
  "cmn-hant",
]);

const GENERIC_TOKENS = new Set([
  "chi",
  "zho",
  "zh",
  "cmn",
  "chinese",
  "mandarin",
]);

function normalizeTag(value = "") {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/zh[-_]hans/g, "zh-hans")
    .replace(/zh[-_]hant/g, "zh-hant")
    .replace(/zh[-_]cn/g, "zh-cn")
    .replace(/zh[-_]sg/g, "zh-cn")
    .replace(/zh[-_]tw/g, "zh-tw")
    .replace(/zh[-_]hk/g, "zh-hk")
    .replace(/zh[-_]mo/g, "zh-hk");
}

function collectHaystack(option = {}) {
  return [option.lang, option.title, option.fileName, option.label]
    .filter(Boolean)
    .join(" ");
}

function tokenize(text = "") {
  return normalizeTag(text)
    .replace(/zh-hans/g, " zhhans ")
    .replace(/zh-hant/g, " zhhant ")
    .replace(/zh-cn/g, " zhcn ")
    .replace(/zh-tw/g, " zhtw ")
    .replace(/zh-hk/g, " zhhk ")
    .replace(/cmn-hans/g, " zhhans ")
    .replace(/cmn-hant/g, " zhhant ")
    .replace(/big-5/g, " big5 ")
    .split(/[-_.\[\](){}&+,/\\~\s]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function classifyChineseScript(option = {}) {
  const raw = collectHaystack(option);
  if (!raw) {
    return SCRIPT_NONE;
  }

  if (/简体|简中/.test(raw)) {
    return SCRIPT_SIMPLIFIED;
  }
  if (/繁體|繁体|繁中/.test(raw)) {
    return SCRIPT_TRADITIONAL;
  }

  const tokens = new Set(tokenize(raw));
  const normalized = normalizeTag(raw);

  if (
    SIMPLIFIED_TOKENS.has(normalized) ||
    [...tokens].some((token) => SIMPLIFIED_TOKENS.has(token))
  ) {
    return SCRIPT_SIMPLIFIED;
  }
  if (
    TRADITIONAL_TOKENS.has(normalized) ||
    [...tokens].some((token) => TRADITIONAL_TOKENS.has(token))
  ) {
    return SCRIPT_TRADITIONAL;
  }

  if (/中文|汉语|漢語|国语|國語|普通话|普通話/.test(raw)) {
    return SCRIPT_GENERIC;
  }
  if ([...tokens].some((token) => GENERIC_TOKENS.has(token))) {
    return SCRIPT_GENERIC;
  }

  return SCRIPT_NONE;
}

function formatScriptLangLabel(lang, script) {
  if (script === SCRIPT_SIMPLIFIED) {
    return "中文简体";
  }
  if (script === SCRIPT_TRADITIONAL) {
    return "中文繁体";
  }
  return formatLangCode(lang);
}

export function formatLangCode(code) {
  if (!code) {
    return "";
  }
  const key = String(code).toLowerCase();
  return LANG_LABELS[key] || key.toUpperCase();
}

function parseTrackList(trackListJson) {
  if (!trackListJson) {
    return [];
  }
  try {
    const tracks = JSON.parse(trackListJson);
    return Array.isArray(tracks) ? tracks : [];
  } catch {
    return [];
  }
}

function mapSubtitleTrack(track) {
  const lang = track.lang || "";
  const title = track.title || track["external-title"] || "";
  const script = classifyChineseScript({ lang, title });
  const langLabel = formatScriptLangLabel(lang, script);
  const label =
    [langLabel, title].filter(Boolean).join(" · ") || `字幕轨 ${track.id}`;
  return {
    id: `embedded:${track.id}`,
    trackId: track.id,
    lang,
    title,
    label,
    source: "embedded",
  };
}

function mapAudioTrack(track) {
  const lang = track.lang || "";
  const title = track.title || track["external-title"] || "";
  const script = classifyChineseScript({ lang, title });
  const langLabel = formatScriptLangLabel(lang, script);
  const label =
    [langLabel, title].filter(Boolean).join(" · ") || `音轨 ${track.id}`;
  return {
    id: `audio:${track.id}`,
    trackId: track.id,
    lang,
    title,
    label,
    selected: Boolean(track.selected),
    source: "embedded",
  };
}

export function parseEmbeddedSubtitleTracks(trackListJson) {
  return parseTrackList(trackListJson)
    .filter((track) => track?.type === "sub")
    .map(mapSubtitleTrack);
}

export function parseEmbeddedAudioTracks(trackListJson) {
  return parseTrackList(trackListJson)
    .filter((track) => track?.type === "audio")
    .map(mapAudioTrack);
}

export function parseEmbeddedTracks(trackListJson) {
  const tracks = parseTrackList(trackListJson);
  return {
    subtitles: tracks
      .filter((track) => track?.type === "sub")
      .map(mapSubtitleTrack),
    audios: tracks
      .filter((track) => track?.type === "audio")
      .map(mapAudioTrack),
  };
}

export function buildExternalSubtitleOptions(subtitles = []) {
  return subtitles.map((item) => {
    const fileName = item.name || item.path || "";
    return {
      id: `external:${item.index}`,
      fileIndex: item.index,
      fileName,
      label: fileName,
      streamUrl: item.streamUrl,
      source: "external",
    };
  });
}

function isAutoPickable(option) {
  if (!option) {
    return false;
  }
  if (
    option.source === "off" ||
    option.source === "action" ||
    option.source === "local"
  ) {
    return false;
  }
  if (option.id === "off" || option.id === "load-local") {
    return false;
  }
  return true;
}

export function pickPreferredChineseSubtitle(options = []) {
  let best = null;
  let bestScore = SCRIPT_NONE;
  for (const option of options) {
    if (!isAutoPickable(option)) {
      continue;
    }
    const score = classifyChineseScript(option);
    if (score > bestScore) {
      bestScore = score;
      best = option;
    }
  }
  return bestScore > SCRIPT_NONE ? best : null;
}
