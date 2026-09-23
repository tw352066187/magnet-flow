<template>
  <section
    id="search_page_view"
    ref="pageRef"
    class="page_view search_page_view"
  >
    <Header />

    <div ref="pageBodyRef" class="page_body">
      <SearchBar ref="searchBarRef" class="motion_enter" />

      <CatalogFiltersBar
        class="motion_enter"
        @focus-search="searchBarRef?.focusInput?.()"
        @clear-suggest="searchBarRef?.clearSuggest?.()"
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
      <div v-if="searchStore.error" class="search_error_banner">
        <icon-exclamation-circle-fill class="error_banner_icon" />
        <div class="error_banner_content">
          <div class="error_banner_title">检索遇到问题</div>
          <div class="error_banner_desc">{{ searchStore.error }}</div>
        </div>
        <button
          type="button"
          class="error_retry_btn"
          @click="searchStore.retry()"
        >
          <icon-refresh /> 重试
        </button>
      </div>

      <SearchSectionHead />

      <!-- 主浏览网格：热门/榜单/题材/最新/搜索共用，进出合集馆时冻结保留 -->
      <SearchResultGrid
        v-if="searchStore.mode === 'favorites' && favoriteStore.items.length"
        :items="favoriteStore.items"
        @select="onSelectCard"
      />

      <div
        v-else-if="searchStore.mode === 'favorites'"
        class="empty_state magnet_box"
      >
        <div class="empty_tape">NO STARS / 留白</div>
        <div class="empty_icon_box">
          <icon-star />
        </div>
        <div class="empty_title">还没有收藏</div>
        <div class="empty_desc">
          点票根顶栏的星标，电影、剧集和合集会出现在这里。
        </div>
      </div>

      <SearchResultGrid
        v-show="
          searchStore.mode !== 'collections' &&
          searchStore.mode !== 'collection' &&
          searchStore.mode !== 'favorites'
        "
        :items="mainGridItems"
        :loading="mainGridLoading"
        :empty-text="emptyText"
        @select="onSelectCard"
        @reset="searchStore.backToPopular()"
      />

      <!-- 合集馆网格：首次进入时挂载，之后常驻，进详情仅隐藏，返回零重建 -->
      <SearchResultGrid
        v-if="collectionsGridMounted"
        v-show="searchStore.mode === 'collections'"
        :items="searchStore.collectionItems"
        :loading="searchStore.loadingCollections"
        :empty-text="emptyText"
        @select="onSelectCard"
        @reset="searchStore.backToPopular()"
      />

      <!-- 合集详情网格：常驻，与馆网格只做 v-show 翻转 -->
      <SearchResultGrid
        v-if="collectionGridMounted"
        v-show="searchStore.mode === 'collection'"
        :items="searchStore.collectionTitles"
        :loading="searchStore.loadingCollection"
        :empty-text="emptyText"
        @select="onSelectCard"
        @reset="searchStore.backToPopular()"
      />

      <div
        v-if="
          (searchStore.mode === 'search' ||
            searchStore.mode === 'genre' ||
            searchStore.mode === 'recent' ||
            searchStore.mode === 'collections') &&
          searchStore.hasMore
        "
        class="search_more_section"
      >
        <button
          type="button"
          class="load_more_reel_btn"
          :disabled="searchStore.loadingMore"
          @click="searchStore.loadMore()"
        >
          <icon-loading v-if="searchStore.loadingMore" spin />
          <icon-arrow-down v-else />
          <span>
            {{
              searchStore.loadingMore
                ? "正在调度下一卷档案..."
                : `翻阅更多结果 (已加载 ${loadedCount} / ${loadedTotal})`
            }}
          </span>
        </button>
      </div>
    </div>

    <!-- 选源抽屉：点卡片补详情后打开 -->
    <TorrentPickDrawer
      v-model:visible="drawerVisible"
      popup-container="#search_page_view"
      :item="selectedItem"
      :loading="loadingDetail"
    />
  </section>
</template>

<script setup>
import {
  computed,
  nextTick,
  onActivated,
  onDeactivated,
  onMounted,
  ref,
  watch,
} from "vue";
import { Message } from "@arco-design/web-vue";
import Header from "./Header.vue";
import SearchBar from "./SearchBar.vue";
import CatalogFiltersBar from "./CatalogFiltersBar.vue";
import SearchSectionHead from "./SearchSectionHead.vue";
import SearchResultGrid from "./SearchResultGrid.vue";
import TorrentPickDrawer from "./TorrentPickDrawer.vue";
import {
  buildContentLookupParams,
  isSameContent,
} from "./helpers/contentLookup";
import { useSearchStore } from "@renderer/stores/search";
import { useSettingStore } from "@renderer/stores/setting";
import { useFavoriteStore } from "@renderer/stores/favorite";
import { playPageEnter } from "@renderer/utils/motion";

defineOptions({
  name: "SearchView",
});

const settingStore = useSettingStore();
const searchStore = useSearchStore();
const favoriteStore = useFavoriteStore();

const needsApiKey = computed(
  () => !String(settingStore.settings.torrentClawApiKey || "").trim(),
);

const loadingDetail = ref(false);
const drawerVisible = ref(false);
const selectedItem = ref(null);
let detailSeq = 0;
const pageBodyRef = ref(null);
const searchBarRef = ref(null);
const pageRef = ref(null);

const loadedCount = computed(() => {
  if (searchStore.mode === "recent") {
    return searchStore.recentItems.length;
  }
  if (searchStore.mode === "collections") {
    return searchStore.collectionItems.length;
  }
  return searchStore.results.length;
});

const loadedTotal = computed(() => {
  if (searchStore.mode === "recent") {
    return searchStore.recentTotal;
  }
  if (searchStore.mode === "collections") {
    return searchStore.collectionTotal;
  }
  return searchStore.total;
});

const emptyText = computed(() => {
  if (searchStore.error) {
    return "网络连接失败或响应超时，请检查网络设置或稍后重试。";
  }
  if (searchStore.mode === "search") {
    return "未能检索到符合条件的磁力资源，请尝试精简关键词或调整评分、年份筛选。";
  }
  if (searchStore.mode === "chart") {
    return "暂未获取到该流媒体榜单，请切换国家或点击右上角刷新重试。";
  }
  if (searchStore.mode === "genre") {
    return "该题材暂无可用片源，请尝试其他题材或调整评分、年份筛选。";
  }
  if (searchStore.mode === "recent") {
    return "暂未获取到最新收录，请点击右上角刷新重试。";
  }
  if (searchStore.mode === "collections") {
    return "暂未获取到系列合集，请点击右上角刷新重试。";
  }
  if (searchStore.mode === "collection") {
    return "该系列暂无收录影片，请返回合集馆另选一套。";
  }
  return "暂未获取到热门影视列表，请点击右上角刷新重试。";
});

async function onSelectCard(item) {
  if (item.contentType === "collection") {
    await searchStore.openCollection(item.id);
    return;
  }
  const isShow = item.contentType === "show";
  // 剧集必须补拉季/集目录；电影若已带种子可直接打开
  if (!isShow && item.torrents?.length) {
    detailSeq += 1;
    selectedItem.value = item;
    drawerVisible.value = true;
    loadingDetail.value = false;
    return;
  }

  const seq = ++detailSeq;
  loadingDetail.value = true;
  selectedItem.value = { ...item, torrents: item.torrents || [] };
  drawerVisible.value = true;
  try {
    const data = await window.magnetAPI.search(
      buildContentLookupParams(item, {
        includeEpisodes: true,
        yearFallback: true,
      }),
    );
    if (seq !== detailSeq) {
      return;
    }
    const match = (data.results || []).find((row) => isSameContent(row, item));
    selectedItem.value = match
      ? { ...item, ...match }
      : { ...item, torrents: item.torrents || [] };
    if (!match && (data.results || []).length) {
      Message.warning("未找到与当前影片匹配的磁力详情");
    }
  } catch (err) {
    if (seq !== detailSeq) {
      return;
    }
    Message.error(err.message || "获取磁力失败");
    selectedItem.value = { ...item, torrents: item.torrents || [] };
  } finally {
    if (seq === detailSeq) {
      loadingDetail.value = false;
    }
  }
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

// 三网格常驻：馆/详情网格首次进入时挂载后不再卸载，切换只翻 v-show；
// 主网格在馆家族模式下冻结输入，避免隐藏时被误触更新。
const collectionsGridMounted = ref(searchStore.mode === "collections");
const collectionGridMounted = ref(searchStore.mode === "collection");
const mainGridItems = ref([]);
const mainGridLoading = ref(false);

watch(
  () => [searchStore.mode, searchStore.visibleItems, searchStore.gridLoading],
  ([mode, items, loading]) => {
    if (mode === "collections") {
      collectionsGridMounted.value = true;
      return;
    }
    if (mode === "collection") {
      collectionGridMounted.value = true;
      return;
    }
    if (mode === "favorites") {
      return;
    }
    mainGridItems.value = items;
    mainGridLoading.value = loading;
  },
  { immediate: true },
);

// 合集馆滚动记忆：进详情前记住位置，返回时恢复（馆列表有缓存不重载）
const collectionsScrollTop = ref(0);

watch(
  () => searchStore.mode,
  async (mode, prev) => {
    if (!pageBodyRef.value) {
      return;
    }
    if (mode === "favorites") {
      pageBodyRef.value.scrollTop = 0;
      searchStore.scrollTop = 0;
      return;
    }
    if (mode === "collection") {
      if (prev === "collections") {
        collectionsScrollTop.value = pageBodyRef.value.scrollTop;
      }
      pageBodyRef.value.scrollTop = 0;
      searchStore.scrollTop = 0;
      return;
    }
    if (mode === "collections" && prev === "collection") {
      await nextTick();
      const target = collectionsScrollTop.value || 0;
      requestAnimationFrame(() => {
        if (pageBodyRef.value) {
          pageBodyRef.value.scrollTop = target;
        }
        searchStore.scrollTop = target;
      });
    }
  },
);

onMounted(() => {
  playPageEnter(pageRef.value);
  if (searchStore.hasCachedList()) {
    restoreScroll();
    return;
  }
  searchStore.reloadBrowse();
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
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast);
}

.error_retry_btn:hover {
  background: #fef3c7;
}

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
  font-size: 14px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: var(--shadow-comic-sm);
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast),
    transform var(--anim-pop-duration) var(--ease-pop);
}

.load_more_reel_btn:hover:not(:disabled) {
  background: var(--paper-warm);
  box-shadow: var(--shadow-comic);
}

.load_more_reel_btn:active:not(:disabled) {
  box-shadow: var(--comic-btn-press-shadow);
}

.load_more_reel_btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}
</style>
