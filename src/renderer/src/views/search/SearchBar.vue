<template>
  <div class="search_bar magnet_box input_panel">
    <!-- 复古卡片头部：标题与我的收藏 -->
    <div class="search_bar_header">
      <div class="search_title_box">
        <icon-search class="search_title_icon" />
        <span class="search_title_text">影视胶卷检索档案</span>
        <span class="search_sub_tag">TORRENTCLAW</span>
      </div>

      <button
        type="button"
        class="favorites_entry_btn"
        :class="{ is_active: searchStore.mode === 'favorites' }"
        @click="searchStore.openFavorites()"
      >
        <icon-star-fill
          v-if="searchStore.mode === 'favorites'"
          class="favorites_entry_icon"
        />
        <icon-star v-else class="favorites_entry_icon" />
        <span>我的收藏</span>
        <span v-if="favoriteStore.items.length" class="favorites_entry_count">
          {{ favoriteStore.items.length }}
        </span>
      </button>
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

    <div v-if="queryHistory.length" class="search_history_row">
      <span class="search_history_label">历史</span>
      <div ref="historyTrackRef" class="search_history_track">
        <div
          v-for="keyword in visibleHistory"
          :key="keyword"
          class="search_history_chip_item"
        >
          <button
            type="button"
            class="search_history_chip_main"
            :title="keyword"
            @click="onHistoryKeyword(keyword)"
          >
            {{ keyword }}
          </button>
          <button
            type="button"
            class="search_history_chip_remove"
            title="删除此条历史"
            aria-label="删除此条历史"
            @click.stop="onRemoveHistory(keyword)"
          >
            <icon-close />
          </button>
        </div>
      </div>
      <div
        ref="historyMeasureRef"
        class="search_history_measure"
        aria-hidden="true"
      >
        <div
          v-for="keyword in queryHistory"
          :key="'measure-' + keyword"
          class="search_history_chip_item"
        >
          <span class="search_history_chip_main">{{ keyword }}</span>
          <span class="search_history_chip_remove_measure" aria-hidden="true">
            ×
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { storeToRefs } from "pinia";
import { normalizeSearchQuery } from "@renderer/utils/torrentclawQuery";
import { loadSearchQueryHistory } from "@renderer/utils/searchQueryHistory";
import { useSearchStore } from "@renderer/stores/search";
import { useFavoriteStore } from "@renderer/stores/favorite";

const searchStore = useSearchStore();
const favoriteStore = useFavoriteStore();
const { query, searching, queryHistory } = storeToRefs(searchStore);

const inputRef = ref(null);
const historyTrackRef = ref(null);
const historyMeasureRef = ref(null);
const visibleHistoryCount = ref(0);
const suggestOpen = ref(false);
const suggestions = ref([]);
const activeSuggestIndex = ref(-1);
let suggestTimer = null;
let suggestSeq = 0;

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

/** 历史已按时间新→旧；只取当前行宽能完整放下的前缀 */
const visibleHistory = computed(() => {
  const list = queryHistory.value;
  if (!list.length) {
    return [];
  }
  const limit = visibleHistoryCount.value;
  if (limit <= 0) {
    return [];
  }
  return list.slice(0, limit);
});

const HISTORY_CHIP_GAP = 6;

function recalcVisibleHistory() {
  const track = historyTrackRef.value;
  const measure = historyMeasureRef.value;
  const list = queryHistory.value;
  if (!track || !measure || !list.length) {
    visibleHistoryCount.value = 0;
    return;
  }
  const maxWidth = track.clientWidth;
  if (maxWidth <= 0) {
    return;
  }
  const chips = measure.querySelectorAll(".search_history_chip_item");
  let used = 0;
  let count = 0;
  for (let i = 0; i < chips.length; i += 1) {
    const chipWidth = chips[i].getBoundingClientRect().width;
    const nextWidth =
      count === 0 ? chipWidth : used + HISTORY_CHIP_GAP + chipWidth;
    if (nextWidth > maxWidth + 0.5) {
      break;
    }
    used = nextWidth;
    count += 1;
  }
  visibleHistoryCount.value = Math.max(count, 0);
}

let historyResizeObserver = null;

function scheduleRecalcVisibleHistory() {
  nextTick(() => {
    recalcVisibleHistory();
  });
}

function contentTypeLabel(contentType) {
  if (contentType === "show") {
    return "剧集";
  }
  if (contentType === "collection") {
    return "合集";
  }
  return "电影";
}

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
  queryHistory.value = loadSearchQueryHistory();
  scheduleRecalcVisibleHistory();
  if (historyTrackRef.value && typeof ResizeObserver !== "undefined") {
    historyResizeObserver = new ResizeObserver(() => {
      recalcVisibleHistory();
    });
    historyResizeObserver.observe(historyTrackRef.value);
  }
});

watch(queryHistory, () => {
  scheduleRecalcVisibleHistory();
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocumentPointerDown);
  clearTimeout(suggestTimer);
  historyResizeObserver?.disconnect();
  historyResizeObserver = null;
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

/** 输入框展示用：优先简体别名 */
function pickSuggestionDisplayTitle(item = {}) {
  return String(
    item.matchedAlt || item.title || item.titleOriginal || "",
  ).trim();
}

/**
 * 选中建议后的实际检索词：
 * 含拉丁字母的原名索引更稳；否则用译名并规范化标点。
 */
function pickSuggestionSearchQuery(item = {}) {
  const original = String(item.titleOriginal || "").trim();
  if (/[A-Za-z]/.test(original)) {
    return normalizeSearchQuery(original);
  }
  return normalizeSearchQuery(
    item.matchedAlt || item.title || item.titleOriginal || "",
  );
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

function onSelectSuggestion(item) {
  query.value = pickSuggestionDisplayTitle(item);
  if (item.contentType === "collection") {
    clearSuggestResults();
    searchStore.openCollection(item.id);
    return;
  }
  clearSuggestResults();
  searchStore.runSearch({
    overrideQ: pickSuggestionSearchQuery(item),
    resetRefinement: true,
  });
}

function onHistoryKeyword(keyword) {
  query.value = keyword;
  clearSuggestResults();
  searchStore.runSearch({ resetRefinement: true });
  inputRef.value?.focus();
}

function onRemoveHistory(keyword) {
  searchStore.removeQueryHistory(keyword);
}

defineExpose({
  focusInput() {
    inputRef.value?.focus();
  },
  clearSuggest() {
    clearSuggestResults();
  },
});
</script>

<style scoped>
.search_bar {
  padding: 16px 20px;
  margin-bottom: 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.search_bar.input_panel {
  overflow: visible;
  z-index: 20;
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

.favorites_entry_btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1.5px solid var(--ink-black);
  background: #ffffff;
  color: var(--ink-black);
  font-size: 12px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
  transition:
    background 180ms ease,
    box-shadow 180ms ease,
    border-color var(--transition-fast);
}

.favorites_entry_btn:hover,
.favorites_entry_btn.is_active {
  background: var(--paper-warm);
  box-shadow: 2.5px 2.5px 0 var(--shadow-color);
}

.favorites_entry_btn:active {
  box-shadow: var(--comic-btn-press-shadow);
}

.favorites_entry_icon {
  font-size: 14px;
}

.favorites_entry_btn.is_active .favorites_entry_icon {
  color: #b45309;
}

.favorites_entry_count {
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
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

.search_history_row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.search_history_label {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
}

.search_history_track {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 6px;
}

.search_history_measure {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  visibility: hidden;
  pointer-events: none;
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  height: 0;
  overflow: hidden;
}

.search_history_chip_item {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  max-width: 180px;
  height: 28px;
  padding-right: 3px;
  border: 1.5px solid var(--line-light);
  border-radius: var(--radius-sm);
  background: var(--paper-base);
  overflow: hidden;
  box-sizing: border-box;
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast);
}

.search_history_chip_item:hover {
  border-color: var(--ink-black);
  background: #ffffff;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
}

.search_history_chip_main {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  background: transparent;
  color: var(--ink-dark);
  font-size: 12px;
  font-weight: 700;
  padding: 0 2px 0 8px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: left;
  transition: color var(--transition-fast);
}

.search_history_chip_item:hover .search_history_chip_main {
  color: var(--ink-black);
}

.search_history_chip_remove {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--ink-medium);
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  transition:
    color var(--transition-fast),
    background var(--transition-fast);
}

.search_history_chip_remove:hover {
  color: var(--ink-black);
  background: var(--paper-warm);
}

.search_history_chip_remove :deep(svg) {
  width: 10px;
  height: 10px;
}

.search_history_chip_remove_measure {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  margin-right: 3px;
  font-size: 10px;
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
  box-shadow: var(--shadow-comic-lg);
}

.vintage_search_btn:active:not(:disabled) {
  box-shadow: var(--comic-btn-press-shadow);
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
  z-index: 120;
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
