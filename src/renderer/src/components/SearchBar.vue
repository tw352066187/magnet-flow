<template>
  <div class="search_bar magnet_box">
    <div class="search_bar_row">
      <a-input-search
        v-model="query"
        class="search_bar_input"
        placeholder="搜索电影或剧集名称"
        size="large"
        search-button
        allow-clear
        :loading="searching"
        @search="onSubmit"
        @clear="onClear"
      >
        <template #button-default>搜索</template>
      </a-input-search>
      <ul v-if="suggestionOptions.length" class="search_suggest">
        <li v-for="item in suggestionOptions" :key="item.label">
          <button
            type="button"
            class="search_suggest_item"
            @click="onSelectSuggestion(item)"
          >
            {{ item.label }}
          </button>
        </li>
      </ul>
    </div>

    <div class="search_bar_filters">
      <div class="search_filter">
        <span class="search_filter_label">类型</span>
        <a-radio-group
          :model-value="type || 'all'"
          type="button"
          size="small"
          @change="onTypeFilter"
        >
          <a-radio value="all">全部</a-radio>
          <a-radio value="movie">电影</a-radio>
          <a-radio value="show">剧集</a-radio>
        </a-radio-group>
      </div>
      <div class="search_filter">
        <span class="search_filter_label">清晰度</span>
        <a-radio-group
          :model-value="quality || 'any'"
          type="button"
          size="small"
          @change="onQualityFilter"
        >
          <a-radio value="any">不限</a-radio>
          <a-radio value="720p">720p</a-radio>
          <a-radio value="1080p">1080p</a-radio>
          <a-radio value="2160p">2160p</a-radio>
        </a-radio-group>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, watch } from "vue";

const query = defineModel("query", { type: String, default: "" });
const type = defineModel("type", { type: String, default: "" });
const quality = defineModel("quality", { type: String, default: "" });

const props = defineProps({
  searching: {
    type: Boolean,
    default: false,
  },
  suggestions: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits(["search", "suggest"]);

const suggestionOptions = computed(() =>
  (props.suggestions || []).map((item) => {
    const year = item.year ? ` (${item.year})` : "";
    const kind = item.contentType === "show" ? "剧集" : "电影";
    return {
      value: item.title,
      label: `${item.title}${year} · ${kind}`,
    };
  }),
);

watch(query, (value) => {
  emit("suggest", String(value || "").trim());
});

function onSubmit() {
  emit("search");
}

function onClear() {
  query.value = "";
  emit("search");
}

function onSelectSuggestion(item) {
  query.value = item.value;
  emit("search");
}

function onTypeFilter(value) {
  type.value = value === "all" ? "" : value;
  emit("search");
}

function onQualityFilter(value) {
  quality.value = value === "any" ? "" : value;
  emit("search");
}
</script>

<style scoped>
.search_bar {
  padding: 16px 20px 14px;
  margin-bottom: 22px;
}

.search_bar_row {
  position: relative;
  width: 100%;
}

.search_bar_input {
  width: 100%;
}

.search_suggest {
  position: absolute;
  z-index: 20;
  left: 0;
  right: 0;
  top: calc(100% + 6px);
  margin: 0;
  padding: 6px;
  list-style: none;
  background: #ffffff;
  border: var(--border-ink);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic);
  max-height: 260px;
  overflow-y: auto;
}

.search_suggest_item {
  width: 100%;
  border: 0;
  background: transparent;
  text-align: left;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-black);
  cursor: pointer;
}

.search_suggest_item:hover {
  background: var(--paper-warm);
}

.search_bar_filters {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  margin-top: 14px;
}

.search_filter {
  display: flex;
  align-items: center;
  gap: 10px;
}

.search_filter_label {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--ink-medium);
  letter-spacing: 0.04em;
}
</style>
