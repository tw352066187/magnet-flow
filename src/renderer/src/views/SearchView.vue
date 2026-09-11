<template>
  <section id="search_page_view" class="page_view search_page_view">
    <!-- 页面标题头部 -->
    <header class="page_header search_view_header">
      <div class="header_titles">
        <h1 class="page_title">
          <icon-search class="page_title_icon" />
          <span>影视资源搜索</span>
        </h1>
        <p class="page_desc">
          聚合 30+ 国际索引站点与 TMDB 影视元数据，选定高分磁力源秒级起播。
        </p>
      </div>

      <div class="header_badge_box">
        <div class="engine_status_pill">
          <span class="status_ping_dot" />
          <span>TORRENTCLAW ONLINE</span>
        </div>
      </div>
    </header>

    <!-- 页面正文滚动区 -->
    <div ref="pageBodyRef" class="page_body">
      <!-- 搜索卡片与筛选器 -->
      <SearchBar
        v-model:query="query"
        v-model:type="type"
        v-model:quality="quality"
        :searching="searching"
        :suggestions="suggestions"
        @search="onSearch"
        @suggest="onSuggest"
      />

      <!-- 未配置 API Key 时仍能浏览片源，但磁力字段会被服务端剥离 -->
      <div v-if="needsApiKey" class="search_error_banner search_key_banner">
        <icon-exclamation-circle-fill class="error_banner_icon" />
        <div class="error_banner_content">
          <div class="error_banner_title">尚未配置 TorrentClaw API Key</div>
          <div class="error_banner_desc">
            未填写 Key 时只能看到片源列表，加入下载 /
            立即播放会提示没有磁力链接。
          </div>
        </div>
        <router-link to="/settings" class="error_retry_btn">
          去设置
        </router-link>
      </div>

      <!-- 异常状态提示条 -->
      <div v-if="error" class="search_error_banner">
        <icon-exclamation-circle-fill class="error_banner_icon" />
        <div class="error_banner_content">
          <div class="error_banner_title">检索遇到问题</div>
          <div class="error_banner_desc">{{ error }}</div>
        </div>
        <button type="button" class="error_retry_btn" @click="onRetry">
          <icon-refresh /> 重试
        </button>
      </div>

      <!-- 章节分界控制栏 -->
      <div class="search_section_head">
        <div class="section_title_wrap">
          <span
            class="section_indicator"
            :class="{ is_searching: gridLoading }"
          />
          <h2 class="search_section_title">
            {{ mode === "search" ? "检索匹配档案" : "热门胶卷精选" }}
          </h2>
          <span v-if="mode === 'search' && total" class="search_section_count">
            共收录 {{ total }} 部影视资源
          </span>
          <span v-else-if="popular.length" class="search_section_count">
            实时 P2P 做种活跃推荐 ({{ popular.length }})
          </span>
        </div>

        <div class="section_actions">
          <button
            v-if="mode === 'search'"
            type="button"
            class="section_action_link"
            @click="backToPopular"
          >
            <icon-left /> 返回热门胶卷
          </button>
          <button
            v-else
            type="button"
            class="section_action_link"
            :disabled="loadingPopular"
            @click="loadPopular"
          >
            <icon-sync :spin="loadingPopular" /> 刷新榜单
          </button>
        </div>
      </div>

      <!-- 海报卡片网格 -->
      <SearchResultGrid
        :items="visibleItems"
        :loading="gridLoading"
        :empty-text="emptyText"
        @select="onSelectCard"
        @reset="backToPopular"
      />

      <!-- 加载更多结果按钮条 -->
      <div v-if="mode === 'search' && hasMore" class="search_more_section">
        <button
          type="button"
          class="load_more_reel_btn"
          :disabled="loadingMore"
          @click="loadMore"
        >
          <icon-loading v-if="loadingMore" spin />
          <icon-arrow-down v-else />
          <span>
            {{
              loadingMore
                ? "正在调度下一卷档案..."
                : `翻阅更多结果 (已加载 ${results.length} / ${total})`
            }}
          </span>
        </button>
      </div>
    </div>

    <!-- 选源抽屉 -->
    <TorrentPickDrawer
      v-model:visible="drawerVisible"
      popup-container="#search_page_view"
      :item="selectedItem"
      :loading="loadingDetail"
      :acting-hash="actingHash"
      :acting-mode="actingMode"
      @play="onPlayTorrent"
      @add="onAddTorrent"
    />
  </section>
</template>

<script setup>
import { computed, onActivated, onDeactivated, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import { Message } from "@arco-design/web-vue";
import SearchBar from "@renderer/components/SearchBar.vue";
import SearchResultGrid from "@renderer/components/SearchResultGrid.vue";
import TorrentPickDrawer from "@renderer/components/TorrentPickDrawer.vue";
import { usePlayMagnet } from "@renderer/composables/usePlayMagnet";
import { useSearchStore } from "@renderer/stores/search";
import { useSettingStore } from "@renderer/stores/setting";
import { resolveMagnetUri } from "@renderer/utils/magnet";
import { normalizeSearchQuery } from "@renderer/utils/torrentclawQuery";

defineOptions({
  name: "SearchView",
});

const { addMagnet } = usePlayMagnet();
const settingStore = useSettingStore();
const searchStore = useSearchStore();
const {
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
} = storeToRefs(searchStore);
const needsApiKey = computed(
  () => !String(settingStore.settings.torrentClawApiKey || "").trim(),
);

const searching = ref(false);
const loadingPopular = ref(false);
const loadingMore = ref(false);
const loadingDetail = ref(false);
const suggestions = ref([]);
const drawerVisible = ref(false);
const selectedItem = ref(null);
const actingHash = ref("");
const actingMode = ref("");
const pageBodyRef = ref(null);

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
    return "网络连接失败或响应超时，请检查网络设置或稍后重试。";
  }
  return mode.value === "search"
    ? "未能检索到符合条件的磁力资源，请尝试精简关键词或调整清晰度筛选。"
    : "暂未获取到热门影视列表，请点击右上角刷新重试。";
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

function onSearch(payload) {
  const overrideQ =
    payload && typeof payload === "object" ? payload.q : undefined;
  runSearch({ overrideQ });
}

function onRetry() {
  if (mode.value === "search") {
    runSearch({ overrideQ: activeSearchQ.value });
  } else {
    loadPopular();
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
  runSearch({ append: true });
}

function onSuggest(keyword) {
  clearTimeout(suggestTimer);
  if (!keyword || keyword.length < 2) {
    suggestSeq += 1;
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

function buildDetailParams(item) {
  const isShow = item.contentType === "show";
  const hasExactId = Boolean(item.tmdbId || item.imdbId);
  const params = {
    locale: "zh",
    availability: "available",
    limit: isShow && hasExactId ? 1 : 15,
  };
  if (isShow && hasExactId) {
    params.include = "episodes";
  }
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
  if (quality.value && !(isShow && hasExactId)) {
    params.quality = quality.value;
  }
  return params;
}

async function onSelectCard(item) {
  suggestSeq += 1;
  suggestions.value = [];
  const isShow = item.contentType === "show";
  // 剧集必须补拉季/集目录；电影若已带种子可直接打开
  if (!isShow && item.torrents?.length) {
    selectedItem.value = item;
    drawerVisible.value = true;
    return;
  }

  loadingDetail.value = true;
  selectedItem.value = { ...item, torrents: item.torrents || [] };
  drawerVisible.value = true;
  try {
    const data = await window.magnetAPI.search(buildDetailParams(item));
    const match =
      (data.results || []).find((row) => row.id === item.id) ||
      data.results?.[0];
    selectedItem.value = match
      ? { ...item, ...match }
      : { ...item, torrents: item.torrents || [] };
  } catch (err) {
    Message.error(err.message || "获取磁力失败");
    selectedItem.value = { ...item, torrents: item.torrents || [] };
  } finally {
    loadingDetail.value = false;
  }
}

async function useTorrent(torrent, playNow) {
  const magnetUri = resolveMagnetUri(torrent);
  if (!magnetUri) {
    Message.error(
      needsApiKey.value
        ? "未配置 API Key，无法获取磁力链接，请到应用设置中填写"
        : "该资源没有磁力链接",
    );
    return;
  }
  actingHash.value = torrent.infoHash || magnetUri;
  actingMode.value = playNow ? "play" : "add";
  try {
    await addMagnet(magnetUri, { playNow });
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

function saveScroll() {
  if (pageBodyRef.value) {
    searchStore.scrollTop = pageBodyRef.value.scrollTop;
  }
}

function restoreScroll() {
  requestAnimationFrame(() => {
    if (pageBodyRef.value) {
      pageBodyRef.value.scrollTop = searchStore.scrollTop;
    }
  });
}

onMounted(() => {
  if (searchStore.hasCachedList()) {
    restoreScroll();
    return;
  }
  if (mode.value === "popular") {
    loadPopular();
  }
});

onActivated(() => {
  restoreScroll();
});

onDeactivated(() => {
  saveScroll();
});
</script>

<style scoped>
.search_page_view {
  position: relative;
  overflow: hidden;
}

.search_page_view :deep(.page_body) {
  isolation: isolate;
}

.search_view_header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.page_title_icon {
  color: var(--ink-black);
}

.header_badge_box {
  flex-shrink: 0;
}

.engine_status_pill {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  padding: 4px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: var(--border-ink);
  box-shadow: var(--shadow-comic-xs);
  color: var(--ink-black);
}

.status_ping_dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.2);
}

/* 异常提示条 */
.search_error_banner {
  margin: -8px 0 18px;
  padding: 12px 16px;
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  background: #fffbeb;
  box-shadow: var(--shadow-comic-sm);
  display: flex;
  align-items: center;
  gap: 12px;
}

.error_banner_icon {
  font-size: 20px;
  color: #b45309;
  flex-shrink: 0;
}

.error_banner_content {
  flex: 1;
  min-width: 0;
}

.error_banner_title {
  font-size: 13px;
  font-weight: 800;
  color: #92400e;
}

.error_banner_desc {
  font-size: 12px;
  color: #78350f;
  margin-top: 2px;
}

.search_key_banner {
  margin-top: 16px;
}

.error_retry_btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 12px;
  border: 1.5px solid #92400e;
  border-radius: var(--radius-sm);
  background: #ffffff;
  color: #92400e;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  text-decoration: none;
  flex-shrink: 0;
  transition: all var(--transition-fast);
}

.error_retry_btn:hover {
  background: #fef3c7;
}

/* 章节分界栏 */
.search_section_head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding-bottom: 8px;
  border-bottom: 1.5px dashed var(--line-light);
}

.section_title_wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}

.section_indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ink-black);
  border: 1px solid var(--ink-black);
  transition:
    transform 0.3s ease,
    background 0.3s ease;
}

.section_indicator.is_searching {
  background: #d97706;
  animation: pulse-indicator 1s infinite alternate;
}

@keyframes pulse-indicator {
  from {
    transform: scale(0.85);
  }
  to {
    transform: scale(1.3);
  }
}

.search_section_title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 900;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ink-black);
}

.search_section_count {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
}

.section_actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section_action_link {
  display: flex;
  align-items: center;
  gap: 5px;
  border: none;
  background: transparent;
  font-size: 12.5px;
  font-weight: 800;
  color: var(--ink-dark);
  cursor: pointer;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  transition: all var(--transition-fast);
}

.section_action_link:hover {
  color: var(--ink-black);
  background: var(--paper-warm);
}

/* 加载更多结果大胶卷条 */
.search_more_section {
  display: flex;
  justify-content: center;
  margin-top: 26px;
  padding-bottom: 10px;
}

.load_more_reel_btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 24px;
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  background: #ffffff;
  color: var(--ink-black);
  font-size: 13.5px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: var(--shadow-comic-sm);
  transition:
    transform var(--anim-pop-duration) var(--ease-pop),
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    background var(--transition-fast);
}

.load_more_reel_btn:hover:not(:disabled) {
  transform: translateY(-2px);
  background: var(--paper-warm);
  box-shadow: var(--shadow-comic);
}

.load_more_reel_btn:active:not(:disabled) {
  transform: translateY(1px);
  box-shadow: var(--shadow-comic-press);
}

.load_more_reel_btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}
</style>
