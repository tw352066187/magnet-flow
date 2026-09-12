import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { normalizeSearchQuery } from "@renderer/utils/torrentclawQuery";

export const useSearchStore = defineStore("search", () => {
  const query = ref("");
  const type = ref("");
  const quality = ref("");
  const mode = ref("popular");
  const lastBrowseMode = ref("popular");
  const chartService = ref("netflix");
  const chartCountry = ref("US");
  const genre = ref("");
  const results = ref([]);
  const popular = ref([]);
  const chartItems = ref([]);
  const page = ref(1);
  const total = ref(0);
  const error = ref("");
  const activeSearchQ = ref("");
  const scrollTop = ref(0);
  const searching = ref(false);
  const loadingPopular = ref(false);
  const loadingChart = ref(false);
  const loadingMore = ref(false);

  const visibleItems = computed(() => {
    if (mode.value === "search" || mode.value === "genre") {
      return results.value;
    }
    if (mode.value === "chart") {
      return chartItems.value;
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
    return loadingPopular.value;
  });

  const hasMore = computed(
    () =>
      (mode.value === "search" || mode.value === "genre") &&
      results.value.length < total.value,
  );

  function hasCachedList() {
    if (mode.value === "search" || mode.value === "genre") {
      return results.value.length > 0;
    }
    if (mode.value === "chart") {
      return chartItems.value.length > 0;
    }
    return popular.value.length > 0;
  }

  function rememberBrowseMode(nextMode) {
    if (
      nextMode === "popular" ||
      nextMode === "chart" ||
      nextMode === "genre"
    ) {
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
          sort: "seeders",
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

  function backToPopular() {
    query.value = "";
    type.value = "";
    quality.value = "";
    activeSearchQ.value = "";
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
    mode,
    lastBrowseMode,
    chartService,
    chartCountry,
    genre,
    results,
    popular,
    chartItems,
    page,
    total,
    error,
    activeSearchQ,
    scrollTop,
    searching,
    loadingPopular,
    loadingChart,
    loadingMore,
    visibleItems,
    gridLoading,
    hasMore,
    hasCachedList,
    loadPopular,
    loadChart,
    loadGenre,
    reloadBrowse,
    selectPopular,
    selectChart,
    selectGenre,
    selectCountry,
    runSearch,
    backToPopular,
    loadMore,
    retry,
  };
});
