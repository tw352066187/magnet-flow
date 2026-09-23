const MAX_FAVORITES = 200;

const MOVIE_FIELDS = [
  "id",
  "contentId",
  "tmdbId",
  "imdbId",
  "title",
  "titleOriginal",
  "year",
  "posterUrl",
  "genres",
  "rating",
  "ratingTmdb",
  "ratingImdb",
  "maxSeeders",
];

const COLLECTION_FIELDS = [
  "id",
  "name",
  "posterUrl",
  "movieCount",
  "partCount",
  "totalSeeders",
];

function textId(value) {
  if (value == null) {
    return "";
  }
  return String(value).trim();
}

/** 合集只用合集编号。tmdbId 在合集票根上只是编号装饰，不能和电影合并。 */
export function favoriteKey(item = {}) {
  if (item.contentType === "collection") {
    const id = textId(item.id ?? item.collectionId);
    if (id) {
      return `collection:${id}`;
    }
  }
  const tmdbId = textId(item.tmdbId);
  if (tmdbId) {
    return `tmdb:${tmdbId}`;
  }
  const imdbId = textId(item.imdbId);
  if (imdbId) {
    return `imdb:${imdbId}`;
  }
  const id = textId(item.id);
  const contentType = item.contentType === "show" ? "show" : "movie";
  if (id) {
    return `${contentType}:${id}`;
  }
  const title = String(item.title || item.name || "").trim();
  const year = item.year != null ? String(item.year) : "";
  return `${contentType}:${title}:${year}`;
}

function plainValue(value) {
  if (value == null) {
    return value;
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return undefined;
  }
}

function pickFields(item, fields) {
  const record = {};
  for (const field of fields) {
    if (item[field] === undefined) {
      continue;
    }
    const value = plainValue(item[field]);
    if (value !== undefined) {
      record[field] = value;
    }
  }
  return record;
}

export function toFavoriteRecord(item = {}) {
  const contentType = item.contentType === "collection"
    ? "collection"
    : item.contentType === "show"
      ? "show"
      : "movie";
  const fields = contentType === "collection" ? COLLECTION_FIELDS : MOVIE_FIELDS;
  return {
    ...pickFields(item, fields),
    contentType,
    favoriteKey: favoriteKey({ ...item, contentType }),
  };
}

export function toggleFavoriteList(list = [], item = {}) {
  const record = toFavoriteRecord(item);
  const rest = list.filter((row) => row.favoriteKey !== record.favoriteKey);
  const exists = rest.length !== list.length;
  if (exists) {
    return rest;
  }
  return [record, ...rest].slice(0, MAX_FAVORITES);
}
