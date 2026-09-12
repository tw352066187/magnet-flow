/** 与磁力卡片「中文字幕/音轨」徽章一致的判定 */
export function hasChineseTorrent(torrent = {}) {
  const langs = (torrent.languages || []).map((l) => String(l).toLowerCase());
  const subs = (torrent.subtitleLanguages || []).map((s) =>
    String(s).toLowerCase(),
  );
  const isZh =
    langs.includes("zh") ||
    langs.includes("chi") ||
    langs.includes("zho") ||
    langs.includes("zh-cn") ||
    langs.includes("zh-tw") ||
    langs.includes("zh-hans") ||
    langs.includes("zh-hant") ||
    subs.includes("zh") ||
    subs.includes("chi") ||
    subs.includes("zho") ||
    subs.includes("zh-cn") ||
    subs.includes("zh-tw") ||
    subs.includes("zh-hans") ||
    subs.includes("zh-hant");
  const raw = String(torrent.rawTitle || torrent.title || "").toLowerCase();
  const rawZh =
    raw.includes("chinese") ||
    raw.includes("chs") ||
    raw.includes("cht") ||
    raw.includes("zh-cn") ||
    raw.includes("zh-tw") ||
    raw.includes("中字") ||
    raw.includes("中文字幕") ||
    raw.includes("国配") ||
    raw.includes("国语") ||
    raw.includes("简繁") ||
    raw.includes("简体") ||
    raw.includes("繁体") ||
    raw.includes("繁中") ||
    raw.includes("简中") ||
    raw.includes("双语") ||
    raw.includes("中英");
  return isZh || rawZh;
}
