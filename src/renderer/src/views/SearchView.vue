<template>
  <section class="page_view">
    <header class="page_header">
      <h1 class="page_title">
        <icon-search class="page_title_icon" />
        <span>资源搜索</span>
      </h1>
      <p class="page_desc">从 TorrentClaw 检索影视磁力，选源后即可边下边播。</p>
    </header>

    <div class="page_body">
      <SearchBar
        v-model:query="query"
        v-model:type="type"
        v-model:quality="quality"
        :searching="searching"
        :suggestions="suggestions"
        @search="onSearch"
        @suggest="onSuggest"
      />

      <div v-if="error" class="search_error">{{ error }}</div>

      <div class="search_section_head">
        <div class="search_section_title">
          {{ mode === "search" ? "搜索结果" : "热门资源" }}
        </div>
        <div v-if="mode === 'search' && total" class="search_section_count">
          共 {{ total }} 部
        </div>
      </div>

      <SearchResultGrid
        :items="visibleItems"
        :loading="gridLoading"
        :empty-text="emptyText"
        @select="onSelectCard"
      />

      <div v-if="mode === 'search' && hasMore" class="search_more">
        <a-button :loading="loadingMore" @click="loadMore">加载更多</a-button>
      </div>
    </div>

    <TorrentPickDrawer
      :visible="drawerVisible"
      :item="selectedItem"
      :loading="loadingDetail"
      :acting-hash="actingHash"
      :acting-mode="actingMode"
      @update:visible="drawerVisible = $event"
      @play="onPlayTorrent"
      @add="onAddTorrent"
    />
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { Message } from "@arco-design/web-vue";
import SearchBar from "@renderer/components/SearchBar.vue";
import SearchResultGrid from "@renderer/components/SearchResultGrid.vue";
import TorrentPickDrawer from "@renderer/components/TorrentPickDrawer.vue";
import { usePlayMagnet } from "@renderer/composables/usePlayMagnet";

const { addMagnet } = usePlayMagnet();

const query = ref("");
const type = ref("");
const quality = ref("");
const mode = ref("popular");
const searching = ref(false);
const loadingPopular = ref(false);
const loadingMore = ref(false);
const loadingDetail = ref(false);
const error = ref("");
const results = ref([]);
const popular = ref([]);
const page = ref(1);
const total = ref(0);
const suggestions = ref([]);
const drawerVisible = ref(false);
const selectedItem = ref(null);
const actingHash = ref("");
const actingMode = ref("");

let suggestTimer = null;
let suggestSeq = 0;

const visibleItems = computed(() =>
  mode.value === "search" ? results.value : popular.value,
);

const gridLoading = computed(() =>
  mode.value === "search" ? searching.value : loadingPopular.value,
);

const hasMore = computed(() => results.value.length < total.value);

const emptyText = computed(() => {
  if (error.value) {
    return "加载失败，请稍后重试";
  }
  return mode.value === "search" ? "没有找到可播放的资源" : "暂无热门资源";
});

function buildSearchParams(extra = {}) {
  const params = {
    locale: "zh",
    availability: "available",
    sort: "relevance",
    page: 1,
    limit: 20,
    ...extra,
  };
  const keyword = query.value.trim();
  if (keyword) {
    params.q = keyword;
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
  suggestSeq += 1;
  suggestions.value = [];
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
    error.value = err.message || "加载热门失败";
    popular.value = [];
  } finally {
    loadingPopular.value = false;
  }
}

async function runSearch({ append = false } = {}) {
  const keyword = query.value.trim();
  if (!keyword) {
    mode.value = "popular";
    results.value = [];
    total.value = 0;
    await loadPopular();
    return;
  }

  mode.value = "search";
  suggestSeq += 1;
  suggestions.value = [];
  const nextPage = append ? page.value + 1 : 1;
  if (append) {
    loadingMore.value = true;
  } else {
    searching.value = true;
  }
  error.value = "";
  try {
    const data = await window.magnetAPI.search(
      buildSearchParams({ page: nextPage }),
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

function onSearch() {
  runSearch();
}

function loadMore() {
  if (!hasMore.value || loadingMore.value) {
    return;
  }
  runSearch({ append: true });
}

function onSuggest(keyword) {
  clearTimeout(suggestTimer);
  if (!keyword || keyword.length < 2) {
    suggestions.value = [];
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
    } catch {
      if (seq === suggestSeq) {
        suggestions.value = [];
      }
    }
  }, 280);
}

async function onSelectCard(item) {
  suggestSeq += 1;
  suggestions.value = [];
  if (item.torrents?.length) {
    selectedItem.value = item;
    drawerVisible.value = true;
    return;
  }

  loadingDetail.value = true;
  selectedItem.value = { ...item, torrents: [] };
  drawerVisible.value = true;
  try {
    const params = {
      locale: "zh",
      availability: "available",
      limit: 5,
    };
    if (item.tmdbId) {
      params.tmdbid = item.tmdbId;
    } else if (item.imdbId) {
      params.imdbid = item.imdbId;
    } else {
      params.q = item.title;
      if (item.contentType) {
        params.type = item.contentType;
      }
      if (item.year) {
        params.year_min = item.year;
        params.year_max = item.year;
      }
    }
    if (quality.value) {
      params.quality = quality.value;
    }
    const data = await window.magnetAPI.search(params);
    const match =
      (data.results || []).find((row) => row.id === item.id) ||
      data.results?.[0];
    selectedItem.value = match || { ...item, torrents: [] };
  } catch (err) {
    Message.error(err.message || "获取磁力失败");
    selectedItem.value = { ...item, torrents: [] };
  } finally {
    loadingDetail.value = false;
  }
}

async function useTorrent(torrent, playNow) {
  if (!torrent?.magnetUrl) {
    Message.error("该资源没有磁力链接");
    return;
  }
  actingHash.value = torrent.infoHash || torrent.magnetUrl;
  actingMode.value = playNow ? "play" : "add";
  try {
    await addMagnet(torrent.magnetUrl, { playNow });
    if (playNow) {
      drawerVisible.value = false;
    }
  } catch (err) {
    Message.error(err.message || (playNow ? "播放失败" : "添加失败"));
  } finally {
    actingHash.value = "";
    actingMode.value = "";
  }
}

function onPlayTorrent(torrent) {
  useTorrent(torrent, true);
}

function onAddTorrent(torrent) {
  useTorrent(torrent, false);
}

onMounted(() => {
  loadPopular();
});
</script>

<style scoped>
.page_title_icon {
  color: var(--ink-black);
}

.search_error {
  margin: -8px 0 16px;
  padding: 10px 14px;
  border: var(--border-ink-thin);
  border-radius: var(--radius-md);
  background: var(--paper-elevated);
  color: var(--ink-dark);
  font-size: 13px;
  font-weight: 700;
}

.search_section_head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 14px;
}

.search_section_title {
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-black);
}

.search_section_count {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-medium);
}

.search_more {
  display: flex;
  justify-content: center;
  margin-top: 22px;
}
</style>
