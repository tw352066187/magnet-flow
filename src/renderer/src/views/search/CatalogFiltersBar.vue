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
          <div class="filter_pills filter_pills_sort">
            <a-tooltip
              v-for="opt in sortOptions"
              :key="opt.value"
              :content="opt.label"
              position="top"
            >
              <button
                type="button"
                class="pill_btn pill_btn_icon"
                :class="{ is_active: sort === opt.value }"
                :aria-label="opt.label"
                @click="onSortFilter(opt.value)"
              >
                <!-- 做种：种子发芽 🌱 (双叶萌芽，契合 BT 做种生态) -->
                <svg
                  v-if="opt.value === 'seeders'"
                  class="sort_pill_icon sort_pill_icon_sprout"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <!-- 破土小主茎 -->
                  <path
                    d="M12 21c0-5 .5-7.8 1.2-9.5"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                  />
                  <!-- 左侧初展小嫩叶 -->
                  <path
                    d="M12 14.2c-1.8-3.4-5-4.4-7-3.2-.9 2 .2 4.6 3.8 5.6 1.6.4 2.6-.2 3.2-2.4Z"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <!-- 右侧挺拔萌发大嫩叶 -->
                  <path
                    d="M13 11.8c1.8-4.2 5.5-5.6 7.8-4.2 1.1 2.2-.2 5.6-4.4 6.8-1.7.5-2.9-.2-3.4-2.6Z"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
                <svg
                  v-else-if="opt.value === 'year'"
                  class="sort_pill_icon sort_pill_icon_calendar"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect
                    x="4.5"
                    y="5.5"
                    width="15"
                    height="14.5"
                    rx="2.5"
                    stroke="currentColor"
                    stroke-width="1.8"
                  />
                  <path
                    d="M4.5 10h15"
                    stroke="currentColor"
                    stroke-width="1.8"
                  />
                  <path
                    d="M8.5 3.5v3M15.5 3.5v3"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                  />
                  <circle cx="8.5" cy="13.5" r="0.85" fill="currentColor" />
                  <circle cx="12" cy="13.5" r="0.85" fill="currentColor" />
                  <circle cx="15.5" cy="13.5" r="0.85" fill="currentColor" />
                  <circle cx="8.5" cy="16.5" r="0.85" fill="currentColor" />
                  <circle cx="12" cy="16.5" r="0.85" fill="currentColor" />
                  <circle cx="15.5" cy="16.5" r="0.85" fill="currentColor" />
                </svg>
                <svg
                  v-else-if="opt.value === 'rating'"
                  class="sort_pill_icon sort_pill_icon_star"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M12 3.2l2.6 5.8 6.3.7-4.7 4.3 1.3 6.3-5.5-3.2-5.5 3.2 1.3-6.3-4.7-4.3 6.3-.7L12 3.2Z"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
            </a-tooltip>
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
const { sort, yearMin, minRating, genre, mode } = storeToRefs(searchStore);

/** 默认收起：只展示第一行 */
const expanded = ref(false);

const sortOptions = [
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
    Boolean(sort.value) ||
    Boolean(yearMin.value) ||
    Boolean(minRating.value) ||
    Boolean(genre.value) ||
    mode.value !== "popular",
);

function onResetAll() {
  void searchStore.resetCatalogFiltersKeepQuery();
  emit("clear-suggest");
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
    color var(--transition-fast),
    transform var(--anim-pop-duration) var(--ease-pop);
}

.pill_btn:not(.is_active):hover:not(:disabled) {
  border-color: var(--ink-black);
  color: var(--ink-black);
  background: #ffffff;
  transform: translateY(-2.5px) scale(1.03);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
}

.pill_btn:active:not(:disabled) {
  transform: translateY(1.5px) scale(0.96);
}

.pill_btn.is_active,
.pill_btn.is_active:hover {
  background: var(--ink-black);
  color: #ffffff;
  border-color: var(--ink-black);
  font-weight: 800;
  box-shadow: 2px 2px 0 var(--shadow-color-subtle);
}

.pill_btn.is_active:hover {
  transform: translateY(-2px) scale(1.02);
  box-shadow: var(--shadow-comic-sm);
}

.pill_btn_icon {
  width: var(--catalog_action_height);
  min-width: var(--catalog_action_height);
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.filter_pills_sort :deep(.arco-tooltip-content) {
  font-size: 12px;
}

.sort_pill_icon {
  width: 15px;
  height: 15px;
  display: block;
  flex-shrink: 0;
  transition: transform var(--transition-fast);
}

.pill_btn.is_active .sort_pill_icon_sprout,
.pill_btn.is_active .sort_pill_icon_star {
  fill: currentColor;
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
  flex: none;
  width: 30px;
  height: 30px;
  min-width: 30px;
  min-height: 30px;
  max-width: 30px;
  max-height: 30px;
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
