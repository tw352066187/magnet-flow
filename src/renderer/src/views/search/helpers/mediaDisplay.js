export function posterLetter(title = "") {
  const text = String(title).trim();
  return text ? text.slice(0, 1).toUpperCase() : "M";
}

export function displayRating(item) {
  const rate = item?.rating || item?.ratingTmdb || item?.ratingImdb;
  if (!rate) {
    return "";
  }
  const n = Number(rate);
  return Number.isFinite(n) && n > 0 ? n.toFixed(1) : "";
}
