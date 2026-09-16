const STORAGE_KEY = "magnet-flow:search-query-history";
const MAX_STORED = 30;

export function loadSearchQueryHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) {
      return [];
    }
    return list.map((item) => String(item || "").trim()).filter(Boolean);
  } catch {
    return [];
  }
}

export function pushSearchQueryHistory(keyword) {
  const q = String(keyword || "").trim();
  if (!q) {
    return loadSearchQueryHistory();
  }
  const prev = loadSearchQueryHistory().filter((item) => item !== q);
  const next = [q, ...prev].slice(0, MAX_STORED);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function removeSearchQueryHistory(keyword) {
  const q = String(keyword || "").trim();
  if (!q) {
    return loadSearchQueryHistory();
  }
  const next = loadSearchQueryHistory().filter((item) => item !== q);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
