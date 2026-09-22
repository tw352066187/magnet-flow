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
