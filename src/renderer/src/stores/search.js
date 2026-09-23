import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { normalizeSearchQuery } from "@renderer/utils/torrentclawQuery";
import {
  loadSearchQueryHistory,
  pushSearchQueryHistory,
  removeSearchQueryHistory,
} from "@renderer/utils/searchQueryHistory";

const BROWSE_MODES = [
  "popular",
  "chart",
  "genre",
  "recent",
  "collections",
  "collection",
];

function tagCollections(items = []) {
  return items.map((item) => ({
    ...item,
    contentType: "collection",
  }));
}

function catalogRating(item = {}) {
  return Number(item.ratingTmdb || item.rating || item.ratingImdb || 0);
}

function catalogSeeders(item = {}) {
  const direct = Number(
    item.maxSeeders || item.totalSeeders || item.seeders || 0,
  );
  if (direct) {
    return direct;
  }
  const torrents = Array.isArray(item.torrents) ? item.torrents : [];
  return torrents.reduce(
    (max, torrent) => Math.max(max, Number(torrent.seeders || 0)),
    0,
  );
}

function sortCatalogItems(list = [], sortBy = "") {
  const copy = [...list];
  if (sortBy === "year") {
    return copy.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
  }
  if (sortBy === "rating") {
    return copy.sort((a, b) => catalogRating(b) - catalogRating(a));
  }
  if (sortBy === "seeders") {
    return copy.sort((a, b) => catalogSeeders(b) - catalogSeeders(a));
  }
  return copy;
}

export const useSearchStore = defineStore("search", () => {
  const query = ref("");
  const sort = ref("");
  const year_min = ref("");
  const min_rating = ref("");
  const mode = ref("popular");
  const lastBrowseMode = ref("popular");
  const chartService = ref("netflix");
  const chartCountry = ref("US");
  const genre = ref("");
  const results = ref([]);
  const resultsRaw = ref([]);
  const lastFilterKey = ref("");
  const popular = ref([]);
  const chartItems = ref([]);
  const recentItems = ref([]);
  const collectionItems = ref([]);
  const collectionTitles = ref([]);
  const activeCollection = ref(null);
  const page = ref(1);
  const total = ref(0);
  const recentTotal = ref(0);
  const collectionTotal = ref(0);
  const error = ref("");
  const activeSearchQ = ref("");
  const queryHistory = ref(loadSearchQueryHistory());
  const scrollTop = ref(0);
  const searching = ref(false);
  const loadingPopular = ref(false);
  const loadingChart = ref(false);
  const loadingRecent = ref(false);
  const loadingCollections = ref(false);
  const loadingCollection = ref(false);
  const loadingMore = ref(false);
  let searchSeq = 0;
  let modeBeforeFavorites = "popular";

  const visibleItems = computed(() => {
    if (mode.value === "search" || mode.value === "genre") {
      return results.value;
    }
    if (mode.value === "chart") {
      return chartItems.value;
    }
    if (mode.value === "recent") {
      return recentItems.value;
    }
    if (mode.value === "collections") {
      return collectionItems.value;
    }
    if (mode.value === "collection") {
      return collectionTitles.value;
    }
    return popular.value;
  });

  const gridLoading = computed(() => {
    if (mode.value === "search" || mode.value === "genre") {
      return searching.value;
    }
    if (mode.value === "chart") {
      return loadingChart.value;
    }
    if (mode.value === "recent") {
      return loadingRecent.value;
    }
    if (mode.value === "collections") {
      return loadingCollections.value;
    }
    if (mode.value === "collection") {
      return loadingCollection.value;
    }
    if (mode.value === "favorites") {
      return false;
    }
    return loadingPopular.value;
  });

  const hasMore = computed(() => {
    if (mode.value === "search" || mode.value === "genre") {
      return results.value.length < total.value;
    }
    if (mode.value === "recent") {
      return recentItems.value.length < recentTotal.value;
    }
    if (mode.value === "collections") {
      return collectionItems.value.length < collectionTotal.value;
    }
    return false;
  });

  function hasCachedList() {
    if (mode.value === "search" || mode.value === "genre") {
      return results.value.length > 0;
    }
    if (mode.value === "chart") {
      return chartItems.value.length > 0;
    }
    if (mode.value === "recent") {
      return recentItems.value.length > 0;
    }
    if (mode.value === "collections") {
      return collectionItems.value.length > 0;
    }
    if (mode.value === "collection") {
      return collectionTitles.value.length > 0;
    }
    return popular.value.length > 0;
  }

  function rememberBrowseMode(nextMode) {
    if (BROWSE_MODES.includes(nextMode)) {
      lastBrowseMode.value = nextMode;
    }
  }

  function buildSearchParams(extra = {}) {
    const { q: extraQ, ...rest } = extra;
    const params = {
      locale: "zh",
      availability: "available",
      sort: "relevance",
      page: 1,
      limit: 20,
      ...rest,
    };
    const keyword = normalizeSearchQuery(
      extraQ !== undefined ? extraQ : query.value,
    );
    if (keyword) {
      params.q = keyword;
    } else {
      delete params.q;
    }
    if (year_min.value) {
      params.year_min = year_min.value;
    }
    if (min_rating.value) {
      params.min_rating = min_rating.value;
    }
    return params;
  }

  function filterKey() {
    return [
      activeSearchQ.value.trim(),
      year_min.value || "",
      min_rating.value || "",
      genre.value || "",
    ].join("|");
  }

  function activeSort() {
    if (sort.value) {
      return sort.value;
    }
    if (mode.value === "genre") {
      return "seeders";
    }
    return "";
  }

  function commitResults(list, { append = false, totalCount = 0 } = {}) {
    resultsRaw.value = append ? [...resultsRaw.value, ...list] : list;
    results.value = sortCatalogItems(resultsRaw.value, activeSort());
    total.value = totalCount;
    lastFilterKey.value = filterKey();
  }

  function applyResultSort() {
    if (!resultsRaw.value.length) {
      return false;
    }
    results.value = sortCatalogItems(resultsRaw.value, activeSort());
    return true;
  }

  async function executeSearch(extra = {}, { append = false } = {}) {
    const seq = ++searchSeq;
    const nextPage = append ? page.value + 1 : 1;
    if (append) {
      loadingMore.value = true;
    } else {
      searching.value = true;
      resultsRaw.value = [];
      results.value = [];
      total.value = 0;
    }
    error.value = "";
    try {
      const data = await window.magnetAPI.search(
        buildSearchParams({ page: nextPage, ...extra }),
      );
      if (seq !== searchSeq) {
        return;
      }
      page.value = data.page || nextPage;
      commitResults(data.results || [], {
        append,
        totalCount: data.total || 0,
      });
    } catch (err) {
      if (seq !== searchSeq) {
        return;
      }
      error.value = err.message || "搜索失败";
      if (!append) {
        resultsRaw.value = [];
        results.value = [];
        total.value = 0;
        lastFilterKey.value = "";
      }
    } finally {
      if (seq === searchSeq) {
        searching.value = false;
        loadingMore.value = false;
      }
    }
  }

  function hasNarrowingSearchFilter() {
    return Boolean(year_min.value || min_rating.value);
  }

  function applyLocalSort() {
    const sorted = (list) => sortCatalogItems(list, sort.value);
    if (mode.value === "chart") {
      chartItems.value = sorted(chartItems.value);
      return;
    }
    if (mode.value === "recent") {
      recentItems.value = sorted(recentItems.value);
      return;
    }
    if (mode.value === "collections") {
      collectionItems.value = sorted(collectionItems.value);
      return;
    }
    if (mode.value === "collection") {
      collectionTitles.value = sorted(collectionTitles.value);
      return;
    }
    if (mode.value === "favorites") {
      return;
    }
    popular.value = sorted(popular.value);
  }

  async function runFilteredCatalog({ append = false } = {}) {
    mode.value = "search";
    return executeSearch({ q: "" }, { append });
  }

  async function loadPopular() {
    loadingPopular.value = true;
    error.value = "";
    try {
      const params = {
        locale: "zh",
        limit: 24,
        page: 1,
      };
      const data = await window.magnetAPI.popular(params);
      popular.value = data.items || [];
      if (sort.value) {
        applyLocalSort();
      }
    } catch (err) {
      error.value = err.message || "加载热门推荐失败";
      popular.value = [];
    } finally {
      loadingPopular.value = false;
    }
  }

  async function loadChart() {
    loadingChart.value = true;
    error.value = "";
    try {
      const showTypes = ["movie", "series"];
      const settled = await Promise.allSettled(
        showTypes.map((showType) =>
          window.magnetAPI.streamingTop({
            service: chartService.value,
            country: chartCountry.value,
            show_type: showType,
            locale: "zh",
          }),
        ),
      );
      const items = settled.flatMap((entry) =>
        entry.status === "fulfilled" ? entry.value?.items || [] : [],
      );
      if (
        !items.length &&
        settled.length &&
        settled.every((entry) => entry.status === "rejected")
      ) {
        throw settled[0].reason;
      }
      chartItems.value = items;
      if (sort.value) {
        applyLocalSort();
      }
    } catch (err) {
      error.value = err.message || "加载流媒体榜单失败";
      chartItems.value = [];
    } finally {
      loadingChart.value = false;
    }
  }

  async function loadRecent({ append = false } = {}) {
    mode.value = "recent";
    rememberBrowseMode("recent");
    const nextPage = append ? page.value + 1 : 1;
    if (append) {
      loadingMore.value = true;
    } else {
      loadingRecent.value = true;
    }
    error.value = "";
    try {
      const data = await window.magnetAPI.recent({
        locale: "zh",
        limit: 24,
        page: nextPage,
      });
      page.value = data.page || nextPage;
      recentTotal.value = data.total || 0;
      const list = data.items || [];
      recentItems.value = append ? [...recentItems.value, ...list] : list;
      if (sort.value) {
        applyLocalSort();
      }
    } catch (err) {
      error.value = err.message || "加载最新收录失败";
      if (!append) {
        recentItems.value = [];
        recentTotal.value = 0;
      }
    } finally {
      loadingRecent.value = false;
      loadingMore.value = false;
    }
  }

  async function loadCollections({ append = false } = {}) {
    mode.value = "collections";
    rememberBrowseMode("collections");
    const nextPage = append ? page.value + 1 : 1;
    if (append) {
      loadingMore.value = true;
    } else {
      loadingCollections.value = true;
    }
    error.value = "";
    try {
      const data = await window.magnetAPI.collections({
        locale: "zh",
        limit: 24,
        page: nextPage,
      });
      page.value = data.page || nextPage;
      collectionTotal.value = data.total || 0;
      const list = tagCollections(data.items || []);
      collectionItems.value = append
        ? [...collectionItems.value, ...list]
        : list;
      if (sort.value) {
        applyLocalSort();
      }
    } catch (err) {
      error.value = err.message || "加载系列合集失败";
      if (!append) {
        collectionItems.value = [];
        collectionTotal.value = 0;
      }
    } finally {
      loadingCollections.value = false;
      loadingMore.value = false;
    }
  }

  async function openCollection(id) {
    const collectionId = String(id || "").trim();
    if (!collectionId) {
      return;
    }
    mode.value = "collection";
    rememberBrowseMode("collection");
    genre.value = "";
    loadingCollection.value = true;
    error.value = "";
    try {
      const data = await window.magnetAPI.collection({
        id: collectionId,
        locale: "zh",
      });
      activeCollection.value = data;
      collectionTitles.value = data.movies || data.items || [];
      if (sort.value) {
        applyLocalSort();
      }
    } catch (err) {
      error.value = err.message || "加载合集详情失败";
      activeCollection.value = { id: collectionId };
      collectionTitles.value = [];
    } finally {
      loadingCollection.value = false;
    }
  }

  async function loadGenre({ append = false } = {}) {
    if (!genre.value) {
      mode.value = "popular";
      rememberBrowseMode("popular");
      return loadPopular();
    }

    mode.value = "genre";
    rememberBrowseMode("genre");
    return executeSearch(
      {
        q: "",
        genre: genre.value,
      },
      { append },
    );
  }

  function reloadBrowse() {
    if (mode.value === "search") {
      mode.value = lastBrowseMode.value || "popular";
    }
    if (mode.value === "chart") {
      rememberBrowseMode("chart");
      return loadChart();
    }
    if (mode.value === "genre") {
      rememberBrowseMode("genre");
      return loadGenre();
    }
    if (mode.value === "recent") {
      rememberBrowseMode("recent");
      return loadRecent();
    }
    if (mode.value === "collections") {
      rememberBrowseMode("collections");
      return loadCollections();
    }
    if (mode.value === "collection") {
      rememberBrowseMode("collection");
      if (activeCollection.value?.id) {
        return openCollection(activeCollection.value.id);
      }
      return loadCollections();
    }
    mode.value = "popular";
    rememberBrowseMode("popular");
    return loadPopular();
  }

  function selectPopular() {
    genre.value = "";
    mode.value = "popular";
    rememberBrowseMode("popular");
    error.value = "";
    if (popular.value.length) {
      return;
    }
    return loadPopular();
  }

  function selectRecent() {
    genre.value = "";
    const sameTab = mode.value === "recent";
    mode.value = "recent";
    rememberBrowseMode("recent");
    if (sameTab && recentItems.value.length) {
      return;
    }
    return loadRecent();
  }

  function selectCollections() {
    genre.value = "";
    if (mode.value === "collections" && collectionItems.value.length) {
      return;
    }
    if (mode.value === "collection" && collectionItems.value.length) {
      mode.value = "collections";
      rememberBrowseMode("collections");
      return;
    }
    return loadCollections();
  }

  function backToCollections() {
    query.value = "";
    activeSearchQ.value = "";
    activeCollection.value = null;
    collectionTitles.value = [];
    if (collectionItems.value.length) {
      mode.value = "collections";
      rememberBrowseMode("collections");
      error.value = "";
      return;
    }
    return loadCollections();
  }

  function selectChart(service) {
    const nextService = String(service || chartService.value);
    const sameTab =
      mode.value === "chart" && chartService.value === nextService;
    genre.value = "";
    chartService.value = nextService;
    mode.value = "chart";
    rememberBrowseMode("chart");
    if (sameTab && chartItems.value.length) {
      return;
    }
    return loadChart();
  }

  function selectGenre(value) {
    const nextGenre = String(value || "").trim();
    if (!nextGenre) {
      genre.value = "";
      if (mode.value === "chart") {
        return;
      }
      return selectPopular();
    }
    const sameTab = mode.value === "genre" && genre.value === nextGenre;
    genre.value = nextGenre;
    mode.value = "genre";
    rememberBrowseMode("genre");
    if (sameTab && results.value.length) {
      return;
    }
    return loadGenre();
  }

  async function refetchCatalog({ append = false } = {}) {
    if (!append) {
      lastFilterKey.value = "";
    }
    const keyword = activeSearchQ.value.trim();
    if (keyword) {
      mode.value = "search";
      return executeSearch({ q: keyword }, { append });
    }
    if (genre.value) {
      return loadGenre({ append });
    }
    if (hasNarrowingSearchFilter()) {
      return runFilteredCatalog({ append });
    }
    if (!append) {
      results.value = [];
      resultsRaw.value = [];
      total.value = 0;
    }
    return reloadBrowse();
  }

  function applySortToCurrentView(value) {
    sort.value = value;
    if (
      (mode.value === "search" || mode.value === "genre") &&
      resultsRaw.value.length
    ) {
      applyResultSort();
      return;
    }
    applyLocalSort();
  }

  async function runSearch({
    append = false,
    overrideQ,
    resetRefinement = false,
  } = {}) {
    if (resetRefinement && !append) {
      sort.value = "";
      year_min.value = "";
      min_rating.value = "";
      lastFilterKey.value = "";
    }
    if (!append) {
      activeSearchQ.value = String(overrideQ ?? query.value ?? "").trim();
      if (activeSearchQ.value) {
        queryHistory.value = pushSearchQueryHistory(activeSearchQ.value);
      }
    }
    return refetchCatalog({ append });
  }

  function removeQueryHistory(keyword) {
    queryHistory.value = removeSearchQueryHistory(keyword);
  }

  function resetSearchFilters() {
    query.value = "";
    sort.value = "";
    year_min.value = "";
    min_rating.value = "";
    activeSearchQ.value = "";
  }

  /** 清空筛选与浏览 Tab，保留搜索框 query / 已提交关键词 activeSearchQ */
  async function resetCatalogFiltersKeepQuery() {
    sort.value = "";
    year_min.value = "";
    min_rating.value = "";
    genre.value = "";
    lastFilterKey.value = "";
    const keyword = activeSearchQ.value.trim();
    if (keyword) {
      mode.value = "search";
      return executeSearch({ q: keyword });
    }
    mode.value = "popular";
    rememberBrowseMode("popular");
    return loadPopular();
  }

  function openFavorites() {
    if (mode.value === "favorites") {
      leaveFavorites();
      return;
    }
    modeBeforeFavorites = mode.value || "popular";
    mode.value = "favorites";
    error.value = "";
  }

  function leaveFavorites() {
    const back =
      modeBeforeFavorites === "favorites" ? "popular" : modeBeforeFavorites;
    modeBeforeFavorites = "popular";
    mode.value = back || "popular";
  }

  function backToPopular() {
    resetSearchFilters();
    genre.value = "";
    mode.value = "popular";
    rememberBrowseMode("popular");
    results.value = [];
    resultsRaw.value = [];
    total.value = 0;
    lastFilterKey.value = "";
    searchSeq += 1;
    error.value = "";
    if (!popular.value.length) {
      loadPopular();
    }
  }

  function loadMore() {
    if (!hasMore.value || loadingMore.value) {
      return;
    }
    if (mode.value === "genre") {
      return loadGenre({ append: true });
    }
    if (mode.value === "recent") {
      return loadRecent({ append: true });
    }
    if (mode.value === "collections") {
      return loadCollections({ append: true });
    }
    return runSearch({ append: true });
  }

  function retry() {
    lastFilterKey.value = "";
    if (mode.value === "search") {
      return refetchCatalog();
    }
    return reloadBrowse();
  }

  return {
    query,
    sort,
    year_min,
    min_rating,
    mode,
    lastBrowseMode,
    chartService,
    chartCountry,
    genre,
    results,
    popular,
    chartItems,
    recentItems,
    collectionItems,
    collectionTitles,
    activeCollection,
    page,
    total,
    recentTotal,
    collectionTotal,
    error,
    activeSearchQ,
    queryHistory,
    scrollTop,
    searching,
    loadingPopular,
    loadingChart,
    loadingRecent,
    loadingCollections,
    loadingCollection,
    loadingMore,
    visibleItems,
    gridLoading,
    hasMore,
    hasCachedList,
    loadPopular,
    loadChart,
    loadRecent,
    loadCollections,
    loadGenre,
    reloadBrowse,
    selectPopular,
    selectRecent,
    selectCollections,
    selectChart,
    selectGenre,
    openCollection,
    openFavorites,
    leaveFavorites,
    backToCollections,
    runSearch,
    removeQueryHistory,
    refetchCatalog,
    applySortToCurrentView,
    backToPopular,
    resetSearchFilters,
    resetCatalogFiltersKeepQuery,
    loadMore,
    retry,
  };
});
