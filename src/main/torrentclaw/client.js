/**
 * TorrentClaw 搜索客户端。
 * 走独立 Chromium session，与种子缓存共用 SOCKS 代理规则。
 */
import { net, session } from "electron";

const BASE_URL = "https://torrentclaw.com";
const FETCH_TIMEOUT_MS = 20_000;

const SEARCH_KEYS = [
  "q",
  "imdbid",
  "tmdbid",
  "type",
  "quality",
  "locale",
  "availability",
  "sort",
  "page",
  "limit",
  "year_min",
  "year_max",
  "season",
  "episode",
  "include",
  "lang",
  "subs",
  "genre",
  "min_rating",
];

const POPULAR_KEYS = ["limit", "page", "locale", "type"];
const RECENT_KEYS = ["limit", "page", "locale"];
const COLLECTION_LIST_KEYS = ["limit", "page", "locale"];
const COLLECTION_DETAIL_KEYS = ["locale"];
const AUTOCOMPLETE_KEYS = ["q", "locale"];
const STREAMING_TOP_KEYS = ["service", "country", "show_type", "locale"];

let proxyUrl = "";
let searchSession = null;
let appliedProxy = null;

export function setSearchProxy(url = "") {
  proxyUrl = String(url || "").trim();
}

async function getSearchSession() {
  if (!searchSession) {
    searchSession = session.fromPartition("magnet-flow-search");
  }
  if (appliedProxy !== proxyUrl) {
    if (proxyUrl) {
      await searchSession.setProxy({
        proxyRules: proxyUrl,
        proxyBypassRules: "<local>",
      });
    } else {
      await searchSession.setProxy({ mode: "system" });
    }
    appliedProxy = proxyUrl;
  }
  return searchSession;
}

function pickParams(input = {}, allowed) {
  const params = {};
  for (const key of allowed) {
    const value = input[key];
    if (value == null || value === "") {
      continue;
    }
    params[key] = String(value);
  }
  return params;
}

/** 全角 ASCII 标点转半角，避免完整中文译名全文搜索空结果 */
function normalizeSearchQuery(text = "") {
  return String(text || "")
    .replace(/\u3000/g, " ")
    .replace(/[\uFF01-\uFF5E]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
    )
    .replace(/[\u301C\u3030\u2053]/g, "~")
    .replace(/\s+/g, " ")
    .trim();
}

function buildUrl(path, params) {
  const url = new URL(path, BASE_URL);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

function statusMessage(status, retryAfter) {
  if (status === 401 || status === 403) {
    return "API Key 无效或权限不足，请在设置中检查";
  }
  if (status === 429) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return `请求过于频繁，请 ${Math.ceil(seconds)} 秒后再试`;
    }
    return "请求过于频繁，请稍后再试";
  }
  if (status >= 500) {
    return "TorrentClaw 服务暂时不可用";
  }
  return `搜索失败（HTTP ${status}）`;
}

async function getJson(path, params, apiKey) {
  const ses = await getSearchSession();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const headers = {
    Accept: "application/json",
    "User-Agent": "Mozilla/5.0 MagnetFlow/2.3",
  };
  const key = String(apiKey || "").trim();
  if (key) {
    headers.Authorization = `Bearer ${key}`;
  }

  try {
    const url = buildUrl(path, params);
    const response = await (typeof ses.fetch === "function"
      ? ses.fetch(url, {
          method: "GET",
          headers,
          signal: controller.signal,
        })
      : net.fetch(url, {
          method: "GET",
          session: ses,
          headers,
          signal: controller.signal,
        }));

    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.json();
        detail = body?.error ? String(body.error) : "";
      } catch {
        detail = "";
      }
      const retryAfter = response.headers.get("Retry-After");
      throw new Error(detail || statusMessage(response.status, retryAfter));
    }

    return await response.json();
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("搜索超时，请稍后重试");
    }
    if (error?.message) {
      throw error;
    }
    throw new Error("无法连接 TorrentClaw");
  } finally {
    clearTimeout(timer);
  }
}

export function searchContent(input = {}, apiKey = "") {
  const params = pickParams(input, SEARCH_KEYS);
  if (params.q) {
    params.q = normalizeSearchQuery(params.q);
  }
  if (!params.locale) {
    params.locale = "zh";
  }
  if (!params.availability) {
    params.availability = "available";
  }
  if (!params.limit) {
    params.limit = "20";
  }
  if (
    !params.q &&
    !params.imdbid &&
    !params.tmdbid &&
    !params.type &&
    !params.genre &&
    !params.year_min &&
    !params.year_max &&
    !params.min_rating &&
    !params.quality
  ) {
    throw new Error("请输入搜索关键词");
  }
  return getJson("/api/v1/search", params, apiKey);
}

function asPagedList(data, fallbackPage = 1) {
  const items = Array.isArray(data) ? data : data?.items || data?.results || [];
  return {
    items,
    total: Number(data?.total) || items.length,
    page: Number(data?.page) || fallbackPage,
    pageSize: Number(data?.pageSize) || items.length,
  };
}

export function getPopular(input = {}, apiKey = "") {
  const params = pickParams(input, POPULAR_KEYS);
  if (!params.locale) {
    params.locale = "zh";
  }
  if (!params.limit) {
    params.limit = "24";
  }
  return getJson("/api/v1/popular", params, apiKey);
}

export async function getStreamingTop(input = {}, apiKey = "") {
  const params = pickParams(input, STREAMING_TOP_KEYS);
  if (!params.locale) {
    params.locale = "zh";
  }
  if (!params.service) {
    params.service = "netflix";
  }
  if (!params.country) {
    params.country = "US";
  }
  const data = await getJson("/api/v1/streaming-top", params, apiKey);
  const items = Array.isArray(data) ? data : data?.items || [];
  return { items };
}

export async function getRecent(input = {}, apiKey = "") {
  const params = pickParams(input, RECENT_KEYS);
  if (!params.locale) {
    params.locale = "zh";
  }
  if (!params.limit) {
    params.limit = "24";
  }
  const data = await getJson("/api/v1/recent", params, apiKey);
  return asPagedList(data, Number(params.page) || 1);
}

export async function getCollections(input = {}, apiKey = "") {
  const params = pickParams(input, COLLECTION_LIST_KEYS);
  if (!params.locale) {
    params.locale = "zh";
  }
  if (!params.limit) {
    params.limit = "24";
  }
  const data = await getJson("/api/v1/collections", params, apiKey);
  return asPagedList(data, Number(params.page) || 1);
}

export function getCollection(input = {}, apiKey = "") {
  const id = String(input.id ?? input.collectionId ?? "").trim();
  if (!id) {
    throw new Error("缺少合集编号");
  }
  const params = pickParams(input, COLLECTION_DETAIL_KEYS);
  if (!params.locale) {
    params.locale = "zh";
  }
  return getJson(
    `/api/v1/collections/${encodeURIComponent(id)}`,
    params,
    apiKey,
  );
}

export function autocomplete(input = {}, apiKey = "") {
  const params = pickParams(input, AUTOCOMPLETE_KEYS);
  const query = String(params.q || "").trim();
  if (query.length < 2) {
    return Promise.resolve({ suggestions: [] });
  }
  if (!params.locale) {
    params.locale = "zh";
  }
  params.q = query;
  return getJson("/api/v1/autocomplete", params, apiKey);
}
