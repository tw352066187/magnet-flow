import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { normalizeSearchQuery } from "@renderer/utils/torrentclawQuery";

export const useSearchStore = defineStore("search", () => {
  const query = ref("");
  const type = ref("");
  const quality = ref("");
  const mode = ref("popular");
  const results = ref([]);
  const popular = ref([]);
  const page = ref(1);
  const total = ref(0);
  const error = ref("");
  const activeSearchQ = ref("");
  const scrollTop = ref(0);
  const searching = ref(false);
  const loadingPopular = ref(false);
  const loadingMore = ref(false);

  const visibleItems = computed(() =>
    mode.value === "search" ? results.value : popular.value,
  );

  const gridLoading = computed(() =>
    mode.value === "search" ? searching.value : loadingPopular.value,
  );

  const hasMore = computed(() => results.value.length < total.value);

  function hasCachedList() {
    if (mode.value === "search") {
      return results.value.length > 0;
    }
    return popular.value.length > 0;
  }

  function buildSearchParams(extra = {}) {
    const params = {
      locale: "zh",
      availability: "available",
      sort: "relevance",
      page: 1,
      limit: 20,
      ...extra,
    };
    const keyword = normalizeSearchQuery(params.q || query.value);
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

  async function runSearch({ append = false, overrideQ } = {}) {
    if (!append) {
      activeSearchQ.value = String(overrideQ ?? query.value ?? "").trim();
    }
    const keyword = activeSearchQ.value.trim();
    if (!keyword) {
      mode.value = "popular";
      results.value = [];
      total.value = 0;
      await loadPopular();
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
    mode.value = "popular";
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
    return runSearch({ append: true });
  }

  function retry() {
    if (mode.value === "search") {
      return runSearch({ overrideQ: activeSearchQ.value });
    }
    return loadPopular();
  }

  return {
    query,
    type,
    quality,
    mode,
    results,
    popular,
    page,
    total,
    error,
    activeSearchQ,
    scrollTop,
    searching,
    loadingPopular,
    loadingMore,
    visibleItems,
    gridLoading,
    hasMore,
    hasCachedList,
    loadPopular,
    runSearch,
    backToPopular,
    loadMore,
    retry,
  };
});
