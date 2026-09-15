<template>
  <div class="catalog_filters_bar">
    <div class="catalog_filters_browse">
      <div class="catalog_filters_row catalog_filters_row_inline">
        <div class="filter_group">
          <span class="filter_label">发现</span>
          <div class="filter_pills">
            <button
              type="button"
              class="pill_btn"
              :class="{ is_active: searchStore.mode === 'popular' }"
              @click="searchStore.selectPopular()"
            >
              热门
            </button>
            <button
              type="button"
              class="pill_btn"
              :class="{ is_active: searchStore.mode === 'recent' }"
              @click="searchStore.selectRecent()"
            >
              最新
            </button>
            <button
              type="button"
              class="pill_btn"
              :class="{
                is_active:
                  searchStore.mode === 'collections' ||
                  searchStore.mode === 'collection',
              }"
              @click="searchStore.selectCollections()"
            >
              合集
            </button>
          </div>
        </div>

        <div class="filter_group">
          <span class="filter_label">榜单</span>
          <div class="filter_pills">
            <button
              v-for="item in CHART_SERVICES"
              :key="item.value"
              type="button"
              class="pill_btn"
              :class="{
                is_active:
                  searchStore.mode === 'chart' &&
                  searchStore.chartService === item.value,
              }"
              @click="searchStore.selectChart(item.value)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>
      </div>

      <div class="catalog_filters_row">
        <span class="filter_label">题材</span>
        <div class="filter_pills">
          <button
            type="button"
            class="pill_btn"
            :class="{ is_active: searchStore.mode !== 'genre' }"
            @click="searchStore.selectGenre('')"
          >
            全部
          </button>
          <button
            v-for="item in GENRE_OPTIONS"
            :key="item.value"
            type="button"
            class="pill_btn"
            :class="{
              is_active:
                searchStore.mode === 'genre' &&
                searchStore.genre === item.value,
            }"
            @click="searchStore.selectGenre(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="catalog_filters_server">
      <div class="catalog_filters_server_main">
        <div class="filter_group">
          <span class="filter_label">类型</span>
          <div class="filter_pills">
            <button
              v-for="opt in typeOptions"
              :key="opt.value"
              type="button"
              class="pill_btn"
              :class="{ is_active: (type || 'all') === opt.value }"
              @click="onTypeFilter(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="filter_group">
          <span class="filter_label">清晰度</span>
          <div class="filter_pills">
            <button
              v-for="opt in qualityOptions"
              :key="opt.value"
              type="button"
              class="pill_btn"
              :class="{ is_active: (quality || 'any') === opt.value }"
              @click="onQualityFilter(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="filter_group">
          <span class="filter_label">评分</span>
          <div class="filter_pills">
            <button
              v-for="opt in ratingOptions"
              :key="opt.value || 'any'"
              type="button"
              class="pill_btn"
              :class="{ is_active: (minRating || '') === opt.value }"
              @click="onRatingFilter(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="filter_group">
          <span class="filter_label">年份</span>
          <div class="filter_pills">
            <button
              v-for="opt in yearOptions"
              :key="opt.value || 'any'"
              type="button"
              class="pill_btn"
              :class="{ is_active: (yearMin || '') === opt.value }"
              @click="onYearFilter(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </div>

      <div class="catalog_filters_server_reset">
        <button
          type="button"
          class="reset_btn"
          :class="{ is_layout_hidden: !hasResetAction }"
          :disabled="!hasResetAction"
          :tabindex="hasResetAction ? 0 : -1"
          :aria-hidden="hasResetAction ? 'false' : 'true'"
          @click="onResetAll"
        >
          <icon-close /> 重置
        </button>
      </div>
    </div>

    <div class="catalog_filters_local">
      <div class="catalog_filters_row">
        <span class="filter_label">排序</span>
        <div class="filter_pills">
          <button
            v-for="opt in sortOptions"
            :key="opt.value"
            type="button"
            class="pill_btn"
            :class="{ is_active: (sort || 'relevance') === opt.value }"
            @click="onSortFilter(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
        <span class="catalog_filters_local_hint">仅重排当前列表</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useSearchStore } from "@renderer/stores/search";
import { CHART_SERVICES, GENRE_OPTIONS } from "./helpers/browseOptions";

const emit = defineEmits(["focus-search", "clear-suggest"]);

const searchStore = useSearchStore();
const { query, type, quality, sort, yearMin, minRating } =
  storeToRefs(searchStore);

const typeOptions = [
  { label: "全部", value: "all" },
  { label: "电影", value: "movie" },
  { label: "剧集", value: "show" },
];

const qualityOptions = [
  { label: "不限", value: "any" },
  { label: "4K 超清", value: "2160p" },
  { label: "1080P 高清", value: "1080p" },
  { label: "720P", value: "720p" },
];

const sortOptions = [
  { label: "相关", value: "relevance" },
  { label: "做种", value: "seeders" },
  { label: "年份", value: "year" },
  { label: "评分", value: "rating" },
];

const yearOptions = computed(() => {
  const recentYear = String(new Date().getFullYear() - 2);
  return [
    { label: "不限", value: "" },
    { label: "近 3 年", value: recentYear },
    { label: "2020 起", value: "2020" },
    { label: "2010 起", value: "2010" },
  ];
});

const ratingOptions = [
  { label: "不限", value: "" },
  { label: "7.0+", value: "7" },
  { label: "8.0+", value: "8" },
];

const hasResetAction = computed(
  () =>
    Boolean(query.value) ||
    (type.value && type.value !== "all") ||
    (quality.value && quality.value !== "any") ||
    Boolean(sort.value) ||
    Boolean(yearMin.value) ||
    Boolean(minRating.value),
);

function onResetAll() {
  searchStore.resetSearchFilters();
  emit("clear-suggest");
  searchStore.runSearch();
  emit("focus-search");
}

function onTypeFilter(value) {
  type.value = value === "all" ? "" : value;
  searchStore.refetchCatalog();
}

function onQualityFilter(value) {
  quality.value = value === "any" ? "" : value;
  searchStore.refetchCatalog();
}

function onSortFilter(value) {
  searchStore.applySortToCurrentView(value);
}

function onYearFilter(value) {
  yearMin.value = value;
  searchStore.refetchCatalog();
}

function onRatingFilter(value) {
  minRating.value = value;
  searchStore.refetchCatalog();
}
</script>

<style scoped>
.catalog_filters_bar {
  --catalog_row_gap: 12px;
  --catalog_label_width: 40px;
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: -6px 0 18px;
  padding: 14px;
  border: var(--border-ink-thin);
  border-radius: var(--radius-md);
  background: var(--paper-warm);
}

.catalog_filters_browse {
  display: flex;
  flex-direction: column;
  gap: var(--catalog_row_gap);
}

.catalog_filters_row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 28px;
}

.catalog_filters_row_inline {
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  min-height: 28px;
}

.catalog_filters_row_inline .filter_group {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 28px;
}

.catalog_filters_row .filter_pills {
  flex: 1;
  flex-wrap: wrap;
  min-width: 0;
  gap: 6px;
}

.catalog_filters_server {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin-top: var(--catalog_row_gap);
  padding-top: 0;
}

.catalog_filters_server_main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  row-gap: var(--catalog_row_gap);
  flex: 1;
  min-width: 0;
}

.catalog_filters_server_reset {
  flex-shrink: 0;
  align-self: flex-start;
  min-height: 28px;
  display: flex;
  align-items: center;
}

.catalog_filters_server_reset .reset_btn.is_layout_hidden {
  visibility: hidden;
  pointer-events: none;
}

.catalog_filters_local {
  margin-top: var(--catalog_row_gap);
  padding-top: 0;
}

.catalog_filters_local .catalog_filters_row {
  flex-wrap: wrap;
}

.catalog_filters_local_hint {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-dim);
  letter-spacing: 0.02em;
  flex-shrink: 0;
}

.filter_label {
  flex-shrink: 0;
  width: var(--catalog_label_width);
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-medium);
  letter-spacing: 0.03em;
  line-height: 28px;
}

.filter_group {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 28px;
}

.filter_pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.pill_btn {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1.5px solid var(--line-light);
  background: var(--paper-base);
  color: var(--ink-dark);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast),
    color var(--transition-fast);
}

.pill_btn:hover:not(:disabled) {
  border-color: var(--ink-black);
  color: var(--ink-black);
  background: #ffffff;
}

.pill_btn.is_active {
  background: var(--ink-black);
  color: #ffffff;
  border-color: var(--ink-black);
  font-weight: 800;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
}

.pill_btn:disabled {
  cursor: default;
}

.reset_btn {
  flex-shrink: 0;
  border: 1.5px dashed var(--ink-black);
  background: var(--paper-warm);
  color: var(--ink-medium);
  font-size: 14px;
  font-weight: 800;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast),
    color var(--transition-fast);
}

.reset_btn:hover:not(:disabled) {
  color: var(--ink-black);
  border-style: solid;
  background: #ffffff;
}
</style>
