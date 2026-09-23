<template>
  <div class="search_section_head">
    <div class="section_title_wrap">
      <span
        class="section_indicator"
        :class="{ is_searching: searchStore.gridLoading }"
      />
      <h2 class="search_section_title">{{ sectionTitle }}</h2>
      <span v-if="sectionCount" class="search_section_count">
        {{ sectionCount }}
      </span>
    </div>

    <div class="section_actions">
      <button
        v-if="searchStore.mode === 'search'"
        type="button"
        class="section_action_link"
        @click="searchStore.backToPopular()"
      >
        <icon-left /> 返回热门胶卷
      </button>
      <button
        v-else-if="searchStore.mode === 'collection'"
        type="button"
        class="section_action_link"
        @click="searchStore.backToCollections()"
      >
        <icon-left /> 返回合集馆
      </button>
      <button
        v-else-if="searchStore.mode === 'favorites'"
        type="button"
        class="section_action_link"
        @click="searchStore.leaveFavorites()"
      >
        <icon-left /> 返回
      </button>
      <button
        v-else
        type="button"
        class="section_action_link"
        :disabled="searchStore.gridLoading"
        @click="searchStore.reloadBrowse()"
      >
        <icon-sync :spin="searchStore.gridLoading" /> 刷新榜单
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useSearchStore } from "@renderer/stores/search";
import { useFavoriteStore } from "@renderer/stores/favorite";
import { browseSectionTitle } from "./helpers/browseOptions";

const searchStore = useSearchStore();
const favoriteStore = useFavoriteStore();

const sectionTitle = computed(() =>
  browseSectionTitle({
    mode: searchStore.mode,
    chartService: searchStore.chartService,
    chartCountry: searchStore.chartCountry,
    genre: searchStore.genre,
    collectionName: searchStore.activeCollection?.name,
  }),
);

const sectionCount = computed(() => {
  if (searchStore.mode === "search" && searchStore.total) {
    return `共收录 ${searchStore.total} 部影视资源`;
  }
  if (searchStore.mode === "genre" && searchStore.total) {
    return `共收录 ${searchStore.total} 部影视资源`;
  }
  if (searchStore.mode === "chart" && searchStore.chartItems.length) {
    return `官方观看榜 (${searchStore.chartItems.length})`;
  }
  if (searchStore.mode === "recent" && searchStore.recentTotal) {
    return `已载入 ${searchStore.recentItems.length} / ${searchStore.recentTotal}`;
  }
  if (searchStore.mode === "collections" && searchStore.collectionTotal) {
    return `共 ${searchStore.collectionTotal} 个系列`;
  }
  if (searchStore.mode === "favorites") {
    return favoriteStore.items.length
      ? `${favoriteStore.items.length} 张票根`
      : "";
  }
  if (searchStore.mode === "collection") {
    const count =
      searchStore.activeCollection?.movieCount ||
      searchStore.collectionTitles.length;
    return count ? `${count} 部影片` : "";
  }
  if (searchStore.mode === "popular" && searchStore.popular.length) {
    return `实时 P2P 做种活跃推荐 (${searchStore.popular.length})`;
  }
  return "";
});
</script>

<style scoped>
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

@media (prefers-reduced-motion: reduce) {
  .section_indicator.is_searching {
    animation: none;
  }
}

.search_section_title {
  margin: 0;
  font-size: 15px;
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
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-dark);
  cursor: pointer;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  transition:
    color var(--transition-fast),
    background var(--transition-fast);
}

.section_action_link:hover {
  color: var(--ink-black);
  background: var(--paper-warm);
}
</style>
