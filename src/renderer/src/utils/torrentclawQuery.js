/**
 * TorrentClaw 全文搜索对带全角标点的完整中文译名经常返回空结果。
 * 全角 ASCII（：～等）转半角后即可命中。
 */
export function normalizeSearchQuery(text = "") {
  return String(text || "")
    .replace(/\u3000/g, " ")
    .replace(/[\uFF01-\uFF5E]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
    )
    .replace(/[\u301C\u3030\u2053]/g, "~")
    .replace(/\s+/g, " ")
    .trim();
}

/** 输入框展示用：优先简体别名 */
export function pickSuggestionDisplayTitle(item = {}) {
  return String(
    item.matchedAlt || item.title || item.titleOriginal || "",
  ).trim();
}

/**
 * 选中建议后的实际检索词：
 * 含拉丁字母的原名索引更稳；否则用译名并规范化标点。
 */
export function pickSuggestionSearchQuery(item = {}) {
  const original = String(item.titleOriginal || "").trim();
  if (/[A-Za-z]/.test(original)) {
    return normalizeSearchQuery(original);
  }
  return normalizeSearchQuery(
    item.matchedAlt || item.title || item.titleOriginal || "",
  );
}

/** TorrentClaw OpenAPI: subs = subtitle language ISO 639 (e.g. zh) */
export const CHINESE_SUBTITLE_API_CODE = "zh";

/**
 * When enabled, attach API subtitle filter `subs=zh`.
 * When disabled, omit the param so the server returns all languages.
 */
export function withChineseSubtitleApiParam(params = {}, enabled = false) {
  const next = { ...params };
  if (enabled) {
    next.subs = CHINESE_SUBTITLE_API_CODE;
  } else {
    delete next.subs;
  }
  return next;
}
