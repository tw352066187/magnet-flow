<template>
  <div class="catalog_filters_bar" :class="{ is_collapsed: !expanded }">
    <div class="catalog_filters_top">
      <div class="catalog_filters_top_main">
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

        <div class="filter_group">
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
        </div>
      </div>

      <div class="catalog_filters_actions">
        <button
          type="button"
          class="reset_btn"
          :class="{ is_layout_hidden: !hasResetAction }"
          :disabled="!hasResetAction"
          :tabindex="hasResetAction ? 0 : -1"
          :aria-hidden="hasResetAction ? 'false' : 'true'"
          @click="onResetAll"
        >
          重置
        </button>
        <button
          type="button"
          class="expand_toggle_btn"
          :aria-expanded="expanded ? 'true' : 'false'"
          :title="expanded ? '收起筛选' : '展开筛选'"
          @click="expanded = !expanded"
        >
          <svg
            class="expand_toggle_icon"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              :d="expanded ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="square"
              stroke-linejoin="miter"
            />
          </svg>
        </button>
      </div>
    </div>

    <div v-show="expanded" class="catalog_filters_more">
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

      <div class="catalog_filters_row catalog_filters_row_inline">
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
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { storeToRefs } from "pinia";
import { useSearchStore } from "@renderer/stores/search";
import { CHART_SERVICES, GENRE_OPTIONS } from "./helpers/browseOptions";

const emit = defineEmits(["focus-search", "clear-suggest"]);

const searchStore = useSearchStore();
const { query, sort, yearMin, minRating } = storeToRefs(searchStore);

/** 默认收起：只展示第一行 */
const expanded = ref(false);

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
  --catalog_label_width: 28px;
  --catalog_action_height: 28px;
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: -6px 0 18px;
  padding: 14px;
  border: var(--border-ink-thin);
  border-radius: var(--radius-md);
  background: var(--paper-warm);
}

.catalog_filters_top {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--catalog_action_height);
}

.catalog_filters_top_main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
}

.catalog_filters_actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  align-self: flex-start;
  min-height: var(--catalog_action_height);
}

.catalog_filters_more {
  display: flex;
  flex-direction: column;
  gap: var(--catalog_row_gap);
  margin-top: var(--catalog_row_gap);
}

.catalog_filters_row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--catalog_action_height);
}

.catalog_filters_row_inline {
  flex-wrap: wrap;
  gap: 16px;
}

.catalog_filters_row .filter_pills {
  flex: 1;
  flex-wrap: wrap;
  min-width: 0;
  gap: 6px;
}

.filter_label {
  flex-shrink: 0;
  width: var(--catalog_label_width);
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-medium);
  letter-spacing: 0.03em;
  line-height: var(--catalog_action_height);
}

.filter_group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--catalog_action_height);
  min-width: 0;
}

.filter_pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.pill_btn {
  height: var(--catalog_action_height);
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
  box-sizing: border-box;
  height: var(--catalog_action_height);
  flex-shrink: 0;
  border: 1.5px dashed var(--ink-black);
  background: var(--paper-warm);
  color: var(--ink-medium);
  font-size: 12px;
  font-weight: 800;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  line-height: calc(var(--catalog_action_height) - 3px);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast),
    color var(--transition-fast);
}

.reset_btn.is_layout_hidden {
  visibility: hidden;
  pointer-events: none;
}

.reset_btn:hover:not(:disabled) {
  color: var(--ink-black);
  border-style: solid;
  background: #ffffff;
}

.expand_toggle_btn {
  box-sizing: border-box;
  width: var(--catalog_action_height);
  height: var(--catalog_action_height);
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1.5px solid var(--ink-black);
  border-radius: 50%;
  background: var(--paper-warm);
  color: var(--ink-black);
  cursor: pointer;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast),
    color var(--transition-fast);
}

.expand_toggle_btn:hover {
  background: #ffffff;
}

.expand_toggle_icon {
  width: 14px;
  height: 14px;
  display: block;
}
</style>
