/**
 * 把片源卡片字段拼成 TorrentClaw search query。
 * 响应体用 tmdbId / imdbId；请求参数用 tmdbid / imdbid。
 */
export function buildContentLookupParams(item = {}, options = {}) {
  const {
    limit,
    includeEpisodes = false,
    yearFallback = false,
    typeFallback = "",
  } = options;
  const isShow = item.contentType === "show";
  const hasExactId = Boolean(item.tmdbId || item.imdbId);
  const params = {
    locale: "zh",
    availability: "available",
    limit: limit ?? (isShow && hasExactId ? 1 : 15),
  };
  if (includeEpisodes && isShow && hasExactId) {
    params.include = "episodes";
  }
  if (item.tmdbId) {
    params.tmdbid = item.tmdbId;
  } else if (item.imdbId) {
    params.imdbid = item.imdbId;
  } else {
    params.q = item.title;
    if (item.contentType) {
      params.type = item.contentType;
    } else if (typeFallback) {
      params.type = typeFallback;
    }
    if (yearFallback && item.year) {
      params.year_min = item.year;
      params.year_max = item.year;
    }
  }
  return params;
}

/** 详情/抽屉补种时判断搜索结果是否仍是当前卡片 */
export function isSameContent(row, item) {
  if (!row || !item) {
    return false;
  }
  if (item.id != null && row.id != null && String(row.id) === String(item.id)) {
    return true;
  }
  if (
    item.contentId != null &&
    row.id != null &&
    String(row.id) === String(item.contentId)
  ) {
    return true;
  }
  if (
    item.tmdbId != null &&
    row.tmdbId != null &&
    String(row.tmdbId) === String(item.tmdbId)
  ) {
    return true;
  }
  return false;
}
