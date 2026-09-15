<template>
  <div class="search_bar magnet_box">
    <!-- 复古卡片头部：标题与快捷探索标签 -->
    <div class="search_bar_header">
      <div class="search_title_box">
        <icon-search class="search_title_icon" />
        <span class="search_title_text">影视胶卷检索档案</span>
        <span class="search_sub_tag">TORRENTCLAW</span>
      </div>

      <div class="search_quick_tags">
        <span class="quick_tags_label">快捷探索:</span>
        <button
          v-for="tag in quickSearchTags"
          :key="tag.text"
          type="button"
          class="quick_tag_btn"
          @click="onQuickTag(tag)"
        >
          {{ tag.label }}
        </button>
      </div>
    </div>

    <!-- 搜索输入主体 -->
    <div class="search_bar_input_row">
      <div class="search_input_wrap">
        <span class="search_input_prefix">
          <icon-search />
        </span>
        <input
          ref="inputRef"
          v-model="query"
          type="text"
          class="vintage_search_input"
          placeholder="输入电影或剧集名称，如：星际穿越、奥本海默、绝命毒师..."
          autocomplete="off"
          spellcheck="false"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="
            suggestOpen && suggestionOptions.length ? 'true' : 'false'
          "
          aria-controls="search-suggest-list"
          :aria-activedescendant="
            suggestOpen && activeSuggestIndex >= 0
              ? 'search-suggest-option-' + activeSuggestIndex
              : undefined
          "
          @input="onQueryInput"
          @focus="onInputFocus"
          @keydown.enter.prevent="onEnterKey"
          @keydown.down.prevent="onSuggestArrow(1)"
          @keydown.up.prevent="onSuggestArrow(-1)"
          @keydown.esc.prevent="closeSuggest"
        />
        <button
          v-if="query"
          type="button"
          class="input_clear_btn"
          title="清空输入"
          @click="onClearInput"
        >
          <icon-close />
        </button>
      </div>

      <button
        type="button"
        class="vintage_search_btn"
        :disabled="searching"
        @click="onSubmit"
      >
        <icon-loading v-if="searching" spin />
        <icon-play-arrow v-else />
        <span>{{ searching ? "检索中..." : "检索资源" }}</span>
      </button>

      <!-- 搜索建议下拉浮层：仅在主动联想且未提交检索时展示 -->
      <transition name="suggest-fade">
        <ul
          v-if="suggestOpen && suggestionOptions.length"
          id="search-suggest-list"
          class="search_suggest_popup"
          role="listbox"
          @mousedown.prevent
        >
          <li
            v-for="(item, idx) in suggestionOptions"
            :id="'search-suggest-option-' + idx"
            :key="item.id || item.value + idx"
            class="suggest_item"
            :class="{ is_active: idx === activeSuggestIndex }"
            role="option"
            :aria-selected="idx === activeSuggestIndex ? 'true' : 'false'"
            @mouseenter="activeSuggestIndex = idx"
            @click="onSelectSuggestion(item)"
          >
            <div class="suggest_main">
              <icon-video-camera class="suggest_icon" />
              <span class="suggest_title">{{
                item.matchedAlt || item.title
              }}</span>
              <span v-if="item.year" class="suggest_year"
                >({{ item.year }})</span
              >
            </div>
            <span class="suggest_badge" :class="item.contentType">
              {{ contentTypeLabel(item.contentType) }}
            </span>
          </li>
        </ul>
      </transition>
    </div>

    <!-- 筛选面板：类型与清晰度；重置固定在第一排右侧 -->
    <div class="search_filters_bar">
      <div class="search_filters_main">
        <!-- 类型筛选 -->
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

        <!-- 清晰度筛选 -->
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
      </div>

      <button
        v-if="hasResetAction"
        type="button"
        class="quick_tag_btn clear_tag_btn"
        @click="onResetAll"
      >
        <icon-close /> 重置
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import {
  pickSuggestionDisplayTitle,
  pickSuggestionSearchQuery,
} from "@renderer/utils/torrentclawQuery";
import { useSearchStore } from "@renderer/stores/search";

const searchStore = useSearchStore();
const { query, type, quality, sort, yearMin, minRating, searching } =
  storeToRefs(searchStore);

const inputRef = ref(null);
const suggestOpen = ref(false);
const suggestions = ref([]);
const activeSuggestIndex = ref(-1);
let suggestTimer = null;
let suggestSeq = 0;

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

const quickSearchTags = [
  { label: "星际穿越", text: "星际穿越", type: "movie" },
  { label: "奥本海默", text: "奥本海默", type: "movie" },
  { label: "黑客帝国", text: "黑客帝国", type: "movie" },
  { label: "绝命毒师", text: "Breaking Bad", type: "show" },
  { label: "指环王", text: "指环王", type: "movie" },
  { label: "Sintel 样片", text: "Sintel", type: "movie" },
];

const suggestionOptions = computed(() =>
  (suggestions.value || []).map((item) => ({
    id: item.id,
    value: item.title,
    title: item.title,
    titleOriginal: item.titleOriginal,
    matchedAlt: item.matchedAlt,
    year: item.year,
    contentType: item.contentType,
  })),
);

function contentTypeLabel(contentType) {
  if (contentType === "show") {
    return "剧集";
  }
  if (contentType === "collection") {
    return "合集";
  }
  return "电影";
}

const hasResetAction = computed(
  () =>
    Boolean(query.value) ||
    (type.value && type.value !== "all") ||
    (quality.value && quality.value !== "any") ||
    Boolean(sort.value) ||
    Boolean(yearMin.value) ||
    Boolean(minRating.value),
);

function closeSuggest() {
  suggestOpen.value = false;
  activeSuggestIndex.value = -1;
}

function clearSuggestResults() {
  closeSuggest();
  suggestSeq += 1;
  suggestions.value = [];
}

function onSuggest(keyword) {
  clearTimeout(suggestTimer);
  if (!keyword || keyword.length < 2) {
    clearSuggestResults();
    return;
  }
  const seq = ++suggestSeq;
  suggestTimer = setTimeout(async () => {
    try {
      const data = await window.magnetAPI.autocomplete({
        q: keyword,
        locale: "zh",
      });
      if (seq !== suggestSeq) {
        return;
      }
      suggestions.value = data.suggestions || [];
      activeSuggestIndex.value = suggestions.value.length ? 0 : -1;
    } catch {
      if (seq === suggestSeq) {
        suggestions.value = [];
        activeSuggestIndex.value = -1;
      }
    }
  }, 280);
}

function onQueryInput() {
  const keyword = String(query.value || "").trim();
  if (keyword.length < 2) {
    clearSuggestResults();
    return;
  }
  suggestOpen.value = true;
  onSuggest(keyword);
}

function onInputFocus() {
  if (suggestionOptions.value.length) {
    suggestOpen.value = true;
  }
}

function onDocumentPointerDown(event) {
  const wrap = inputRef.value?.closest?.(".search_bar_input_row");
  if (wrap && wrap.contains(event.target)) {
    return;
  }
  closeSuggest();
}

onMounted(() => {
  document.addEventListener("pointerdown", onDocumentPointerDown);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocumentPointerDown);
  clearTimeout(suggestTimer);
});

function onSuggestArrow(step) {
  const list = suggestionOptions.value;
  if (!suggestOpen.value || !list.length) {
    return;
  }
  const len = list.length;
  let next = activeSuggestIndex.value;
  if (next < 0) {
    next = step > 0 ? 0 : len - 1;
  } else {
    next = (next + step + len) % len;
  }
  activeSuggestIndex.value = next;
}

function onEnterKey() {
  if (
    suggestOpen.value &&
    activeSuggestIndex.value >= 0 &&
    suggestionOptions.value[activeSuggestIndex.value]
  ) {
    onSelectSuggestion(suggestionOptions.value[activeSuggestIndex.value]);
    return;
  }
  onSubmit();
}

function onSubmit() {
  clearSuggestResults();
  searchStore.runSearch({ resetRefinement: true });
}

function onClearInput() {
  query.value = "";
  clearSuggestResults();
  searchStore.runSearch();
  inputRef.value?.focus();
}

function onResetAll() {
  searchStore.resetSearchFilters();
  clearSuggestResults();
  searchStore.runSearch();
  inputRef.value?.focus();
}

function onSelectSuggestion(item) {
  query.value = pickSuggestionDisplayTitle(item);
  if (item.contentType === "collection") {
    clearSuggestResults();
    searchStore.openCollection(item.id);
    return;
  }
  if (item.contentType === "movie" || item.contentType === "show") {
    type.value = item.contentType;
  }
  clearSuggestResults();
  searchStore.runSearch({
    overrideQ: pickSuggestionSearchQuery(item),
    resetRefinement: true,
  });
}

function onQuickTag(tag) {
  query.value = tag.text;
  if (tag.type) {
    type.value = tag.type;
  }
  clearSuggestResults();
  searchStore.runSearch({ resetRefinement: true });
}

function onTypeFilter(value) {
  type.value = value === "all" ? "" : value;
  searchStore.runSearch();
}

function onQualityFilter(value) {
  quality.value = value === "any" ? "" : value;
  searchStore.runSearch();
}

function onSortFilter(value) {
  sort.value = value === "relevance" ? "" : value;
  searchStore.runSearch();
}

function onYearFilter(value) {
  yearMin.value = value;
  searchStore.runSearch();
}

function onRatingFilter(value) {
  minRating.value = value;
  searchStore.runSearch();
}
</script>

<style scoped>
.search_bar {
  padding: 16px 20px;
  margin-bottom: 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* 顶部标题与快捷推荐 */
.search_bar_header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.search_title_box {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-black);
}

.search_title_icon {
  font-size: 15px;
  color: var(--ink-black);
}

.search_title_text {
  letter-spacing: 0.03em;
}

.search_sub_tag {
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.08em;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  background: var(--paper-elevated);
  border: 1px solid var(--ink-black);
  color: var(--ink-dark);
}

.search_quick_tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.quick_tags_label {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
  margin-right: 2px;
}

.quick_tag_btn {
  border: 1.5px solid var(--ink-black);
  background: #ffffff;
  color: var(--ink-black);
  font-size: 12px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
  transition: all var(--transition-fast);
}

.quick_tag_btn:hover {
  background: var(--paper-warm);
  /* transform: translateY(-1px); */
  box-shadow: 2px 2px 0 var(--shadow-color);
}

.quick_tag_btn:active {
  /* transform: translateY(0); */
  box-shadow: 0.5px 0.5px 0 var(--shadow-color);
}

.clear_tag_btn {
  flex-shrink: 0;
  background: var(--paper-warm);
  color: var(--ink-medium);
  border-style: dashed;
  padding: 4px 8px;
  font-size: 14px;
}

.clear_tag_btn:hover {
  color: var(--ink-black);
  border-style: solid;
}

/* 搜索输入条 */
.search_bar_input_row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
}

.search_input_wrap {
  flex: 1;
  display: flex;
  align-items: center;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  padding: 0 12px;
  height: 44px;
  box-shadow: inset 1.5px 1.5px 0 rgba(0, 0, 0, 0.04);
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
}

.search_input_wrap:focus-within {
  border-color: var(--ink-black);
  box-shadow:
    var(--shadow-comic-xs),
    inset 1.5px 1.5px 0 rgba(0, 0, 0, 0.04);
}

.search_input_prefix {
  font-size: 16px;
  color: var(--ink-medium);
  margin-right: 10px;
  display: flex;
  align-items: center;
}

.vintage_search_input {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 14px;
  font-weight: 700;
  color: var(--ink-black);
  min-width: 0;
}

.vintage_search_input::placeholder {
  color: var(--ink-muted);
  font-weight: 500;
}

.input_clear_btn {
  background: transparent;
  border: none;
  color: var(--ink-medium);
  padding: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  border-radius: 50%;
  transition:
    color var(--transition-fast),
    background var(--transition-fast);
}

.input_clear_btn:hover {
  color: var(--ink-black);
  background: var(--paper-warm);
}

/* 检索按钮 */
.vintage_search_btn {
  height: 44px;
  /* padding: 0 22px; */

  background: var(--ink-black);
  color: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-sm);
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.04em;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 120px;
  gap: 8px;
  cursor: pointer;
  box-shadow: var(--shadow-comic-sm);
  transition:
    transform var(--anim-pop-duration) var(--ease-pop),
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    background var(--transition-fast);
  white-space: nowrap;
}

.vintage_search_btn:hover:not(:disabled) {
  /* transform: translateY(-1.5px); */
  box-shadow: var(--shadow-comic);
}

.vintage_search_btn:active:not(:disabled) {
  box-shadow: var(--shadow-comic-press);
}

.vintage_search_btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

/* 搜索建议浮层 */
.search_suggest_popup {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 140px;
  z-index: 50;
  margin: 0;
  padding: 8px;
  list-style: none;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic-lg);
  /* max-height: 280px;
  overflow-y: auto; */
}

.suggest_item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.suggest_item:hover,
.suggest_item.is_active {
  background: var(--paper-warm);
}

.suggest_item.is_active {
  box-shadow: inset 0 0 0 1.5px var(--ink-black);
}

.suggest_main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.suggest_icon {
  font-size: 14px;
  color: var(--ink-medium);
  flex-shrink: 0;
}

.suggest_title {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-black);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.suggest_year {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
}

.suggest_badge {
  font-size: 11px;
  font-weight: 900;
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--ink-black);
  color: var(--ink-black);
  background: var(--paper-base);
  flex-shrink: 0;
}

.suggest_badge.show {
  background: var(--paper-elevated);
}

.suggest_badge.collection {
  background: var(--paper-warm);
}

/* 底部筛选药丸栏：左侧换行，重置钉在第一排右侧 */
.search_filters_bar {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding-top: 4px;
  border-top: 1.5px dashed var(--line-light);
}

.search_filters_main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  flex: 1;
  min-width: 0;
}

.filter_group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.filter_label {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-medium);
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.filter_pills {
  display: flex;
  align-items: center;
  gap: 6px;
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
  transition: all var(--transition-fast);
}

.pill_btn:hover {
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

.suggest-fade-enter-active,
.suggest-fade-leave-active {
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.suggest-fade-enter-from,
.suggest-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
