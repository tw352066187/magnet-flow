import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { normalizeSearchQuery } from "@renderer/utils/torrentclawQuery";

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

export const useSearchStore = defineStore("search", () => {
  const query = ref("");
  const type = ref("");
  const quality = ref("");
  const sort = ref("");
  const yearMin = ref("");
  const minRating = ref("");
  const mode = ref("popular");
  const lastBrowseMode = ref("popular");
  const chartService = ref("netflix");
  const chartCountry = ref("US");
  const genre = ref("");
  const results = ref([]);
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
  const scrollTop = ref(0);
  const searching = ref(false);
  const loadingPopular = ref(false);
  const loadingChart = ref(false);
  const loadingRecent = ref(false);
  const loadingCollections = ref(false);
  const loadingCollection = ref(false);
  const loadingMore = ref(false);

  const typedRecentItems = computed(() => {
    if (!type.value) {
      return recentItems.value;
    }
    return recentItems.value.filter((item) => item.contentType === type.value);
  });

  const visibleItems = computed(() => {
    if (mode.value === "search" || mode.value === "genre") {
      return results.value;
    }
    if (mode.value === "chart") {
      return chartItems.value;
    }
    if (mode.value === "recent") {
      return typedRecentItems.value;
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
    if (type.value) {
      params.type = type.value;
    }
    if (quality.value) {
      params.quality = quality.value;
    }
    if (sort.value) {
      params.sort = sort.value;
    }
    if (yearMin.value) {
      params.year_min = yearMin.value;
    }
    if (minRating.value) {
      params.min_rating = minRating.value;
    }
    return params;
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
      if (type.value) {
        params.type = type.value;
      }
      const data = await window.magnetAPI.popular(params);
      popular.value = data.items || [];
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
      const showTypes =
        type.value === "movie"
          ? ["movie"]
          : type.value === "show"
            ? ["series"]
            : ["movie", "series"];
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
      collectionItems.value = append ? [...collectionItems.value, ...list] : list;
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
    const nextPage = append ? page.value + 1 : 1;
    if (append) {
      loadingMore.value = true;
    } else {
      searching.value = true;
    }
    error.value = "";
    try {
      const data = await window.magnetAPI.search(
        buildSearchParams({
          page: nextPage,
          genre: genre.value,
          sort: sort.value || "seeders",
          q: "",
        }),
      );
      page.value = data.page || nextPage;
      total.value = data.total || 0;
      const list = data.results || [];
      results.value = append ? [...results.value, ...list] : list;
    } catch (err) {
      error.value = err.message || "加载题材列表失败";
      if (!append) {
        results.value = [];
        total.value = 0;
      }
    } finally {
      searching.value = false;
      loadingMore.value = false;
    }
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

  function selectCountry(country) {
    const nextCountry = String(country || "US");
    if (chartCountry.value === nextCountry && mode.value === "chart") {
      return;
    }
    chartCountry.value = nextCountry;
    if (mode.value !== "chart") {
      return;
    }
    return loadChart();
  }

  async function runSearch({ append = false, overrideQ } = {}) {
    if (!append) {
      activeSearchQ.value = String(overrideQ ?? query.value ?? "").trim();
    }
    const keyword = activeSearchQ.value.trim();
    if (!keyword) {
      results.value = [];
      total.value = 0;
      await reloadBrowse();
      return;
    }

    mode.value = "search";
    const nextPage = append ? page.value + 1 : 1;
    if (append) {
      loadingMore.value = true;
    } else {
      searching.value = true;
    }
    error.value = "";
    try {
      const data = await window.magnetAPI.search(
        buildSearchParams({ page: nextPage, q: keyword }),
      );
      page.value = data.page || nextPage;
      total.value = data.total || 0;
      const list = data.results || [];
      results.value = append ? [...results.value, ...list] : list;
    } catch (err) {
      error.value = err.message || "搜索失败";
      if (!append) {
        results.value = [];
        total.value = 0;
      }
    } finally {
      searching.value = false;
      loadingMore.value = false;
    }
  }

  function resetSearchFilters() {
    query.value = "";
    type.value = "";
    quality.value = "";
    sort.value = "";
    yearMin.value = "";
    minRating.value = "";
    activeSearchQ.value = "";
  }

  function backToPopular() {
    resetSearchFilters();
    genre.value = "";
    mode.value = "popular";
    rememberBrowseMode("popular");
    results.value = [];
    total.value = 0;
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
    if (mode.value === "search") {
      return runSearch({ overrideQ: activeSearchQ.value });
    }
    return reloadBrowse();
  }

  return {
    query,
    type,
    quality,
    sort,
    yearMin,
    minRating,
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
    selectCountry,
    openCollection,
    backToCollections,
    runSearch,
    backToPopular,
    resetSearchFilters,
    loadMore,
    retry,
  };
});
