<template>
  <a-drawer
    v-model:visible="visible"
    width="100%"
    unmount-on-close
    :footer="false"
    :popup-container="popupContainer"
    :body-style="{ zIndex: 4000 }"
    class="vintage_torrent_drawer vintage_fullscreen_drawer"
    @close="onDrawerAfterClose"
  >
    <template #title>
      <div class="tc_drawer_topbar">
        <div class="topbar_left">
          <icon-video-camera class="topbar_icon" />
          <span class="topbar_brand">影视磁力档案卷宗</span>
          <span class="topbar_tag">TORRENTCLAW SYNC</span>
        </div>

        <div v-if="item" class="topbar_center">
          <span class="topbar_type_badge" :class="item.contentType">
            {{ item.contentType === "show" ? "连续剧" : "电影长片" }}
          </span>
          <span class="topbar_film_title" :title="item.title">{{
            item.title
          }}</span>
          <span v-if="item.year" class="topbar_film_year"
            >({{ item.year }})</span
          >
        </div>

        <div class="topbar_right">
          <span class="topbar_esc_hint">按 ESC 关闭</span>
        </div>
      </div>
    </template>

    <div v-if="item" ref="viewportRef" class="tc_drawer_viewport">
      <DrawerHero
        :item="item"
        :season-count="isShowBrowse ? seasonList.length : 0"
        :missing-magnets="missingMagnets"
      />

      <div
        ref="toolbarStickySentinelRef"
        class="toolbar_sticky_sentinel"
        aria-hidden="true"
      />

      <div
        class="tc_container source_toolbar_wrap"
        :class="{ is_stuck: toolbarStickyStuck }"
      >
        <TorrentSourceToolbar
          v-model:sort-by="sortBy"
          v-model:verified-only="verifiedOnly"
          v-model:audio-lang="audioLang"
          v-model:chinese-filter="onlyChineseSubtitle"
          :searching="toolbarSearching"
          @search="onToolbarRemoteSearch"
        />
      </div>

      <main class="tc_container tc_main_section">
        <template v-if="isShowBrowse">
          <SeasonCarousel
            :seasons="seasonList"
            :selected-season="selectedSeason"
            :fallback-poster="item.posterUrl"
            @select="onSelectSeason"
          />

          <SeasonPackPanel
            :selected-season="selectedSeason"
            :open="packOpen"
            :loading="packLoading"
            :torrents="displayedPackTorrents"
            :empty-kind="packEmptyKind"
            @toggle="toggleSeasonPacks"
            @retry="loadSeasonPacks({ force: true })"
          />

          <div class="episodes_list_section">
            <div class="episodes_section_head">
              <div class="section_head_left">
                <span class="section_title_indicator" />
                <h3 class="section_head_title">
                  分集资源档案 (第
                  {{ selectedSeason === 0 ? "特别篇" : selectedSeason }} 季 · 共
                  {{ episodeList.length }} 集)
                </h3>
              </div>
              <span class="section_head_tip"
                >点击分集直接展开该集可用磁力源</span
              >
            </div>

            <div v-if="loading" class="sources_loading_state">
              <icon-sync spin class="loading_spin_icon" />
              <div class="loading_text">正在载入分集目录与磁力档案…</div>
            </div>

            <div v-else ref="episodeFlowRef" class="episodes_cards_flow">
              <div
                class="episodes_virtual_spacer"
                :style="{ height: `${episodeListSize}px` }"
              >
                <div
                  v-for="row in episodeVirtualRows"
                  :key="row.key"
                  class="episode_virtual_row"
                  :data-index="row.index"
                  :ref="measureEpisodeRow"
                  :style="{
                    transform: `translateY(${row.start - episodeScrollMargin}px)`,
                  }"
                >
                  <EpisodeCard
                    :episode="episodeList[row.index]"
                    :open="expandedEpisode === episodeList[row.index]?.episode"
                    :loading="
                      expandedEpisode === episodeList[row.index]?.episode &&
                      episodeLoading
                    "
                    :torrents="
                      expandedEpisode === episodeList[row.index]?.episode
                        ? displayedEpisodeTorrents
                        : []
                    "
                    :empty-kind="
                      expandedEpisode === episodeList[row.index]?.episode
                        ? episodeEmptyKind
                        : ''
                    "
                    :torrent-count="
                      getEpisodeTorrentCount(episodeList[row.index]?.episode)
                    "
                    @toggle="toggleEpisode(episodeList[row.index].episode)"
                    @retry="reloadExpandedEpisode"
                  />
                </div>
              </div>
            </div>
          </div>
        </template>

        <template v-else>
          <div class="movie_section_head">
            <div class="section_head_left">
              <span class="section_title_indicator" />
              <h3 class="section_head_title">可用磁力源档案</h3>
              <span
                v-if="displayedMovieTorrents.length"
                class="section_count_badge"
              >
                共 {{ displayedMovieTorrents.length }} 条资源
              </span>
              <span
                v-else-if="movieEmptyKind && movieEmptyKind !== 'none'"
                class="section_count_badge filter_empty_badge"
              >
                {{ movieEmptyCopy.badge }}
              </span>
            </div>
            <span class="section_head_tip"
              >按画质分组，组内再按当前排序排列</span
            >
          </div>

          <div v-if="loading || movieLoading" class="sources_loading_state">
            <icon-sync spin class="loading_spin_icon" />
            <div class="loading_text">正在检索最佳磁力资源…</div>
          </div>

          <Transition
            v-else-if="visible"
            :css="false"
            mode="out-in"
            @leave="onSourceLeave"
            @enter="onSourceEnter"
          >
            <div
              v-if="movieLoadError && !displayedMovieTorrents.length"
              key="movie-error"
              class="sources_empty_box"
            >
              <div class="empty_tape_sm">FETCH FAILED / 检索失败</div>
              <icon-exclamation-circle-fill class="empty_sources_icon" />
              <div class="empty_sources_title">磁力检索失败</div>
              <div class="empty_sources_desc">
                {{ movieLoadError }}。请检查网络后重试，不要当成没有资源。
              </div>
              <button
                type="button"
                class="empty_retry_btn"
                :disabled="movieLoading"
                @click="loadMovieTorrents({ forceRemote: true })"
              >
                <icon-refresh /> 重试检索
              </button>
            </div>

            <div
              v-else-if="!displayedMovieTorrents.length"
              key="movie-empty"
              class="sources_empty_box"
            >
              <div class="empty_tape_sm">{{ movieEmptyCopy.tape }}</div>
              <icon-cloud-download class="empty_sources_icon" />
              <div class="empty_sources_title">{{ movieEmptyCopy.title }}</div>
              <div class="empty_sources_desc">{{ movieEmptyCopy.desc }}</div>
            </div>

            <TorrentQualityGroups
              v-else
              key="movie-groups"
              :groups="movieQualityGroups"
            />
          </Transition>
        </template>
      </main>

      <Transition :css="false" @enter="onFabEnter" @leave="onFabLeave">
        <button
          v-if="showScrollTopFab"
          ref="scrollTopFabRef"
          type="button"
          class="scroll_top_fab"
          :class="{ is_scrolling_top: isScrollingToTop }"
          title="回到顶部"
          aria-label="回到顶部"
          @click="scrollDrawerToTop"
        >
          <svg
            class="scroll_top_paint_bg"
            viewBox="0 0 44 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <clipPath id="scroll_top_paint_clip">
                <circle cx="22" cy="22" r="18" />
              </clipPath>
            </defs>
            <circle
              class="scroll_top_disc"
              cx="22"
              cy="22"
              r="18"
              stroke="currentColor"
              stroke-width="2"
            />
            <g
              clip-path="url(#scroll_top_paint_clip)"
              class="scroll_top_strokes"
            >
              <path
                d="M8 15h28"
                stroke="#ffd4cc"
                stroke-width="4"
                stroke-linecap="round"
                opacity="0.55"
              />
              <path
                d="M7 19.5h30"
                stroke="#f0a89e"
                stroke-width="4.5"
                stroke-linecap="round"
                opacity="0.45"
              />
              <path
                d="M8 24h28"
                stroke="#e89288"
                stroke-width="4"
                stroke-linecap="round"
                opacity="0.32"
              />
              <path
                d="M9 28.5h26"
                stroke="#ffc8c0"
                stroke-width="3.5"
                stroke-linecap="round"
                opacity="0.4"
              />
              <path
                d="M10 32.5h24"
                stroke="#dea098"
                stroke-width="3"
                stroke-linecap="round"
                opacity="0.28"
              />
            </g>
          </svg>
          <span class="scroll_top_icon_wrap" aria-hidden="true">
            <icon-up class="scroll_top_icon is_idle" />
            <icon-arrow-up class="scroll_top_icon is_arrow" />
          </span>
        </button>
      </Transition>
    </div>
  </a-drawer>
</template>

<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { useVirtualizer } from "@tanstack/vue-virtual";
import DrawerHero from "./components/DrawerHero.vue";
import SeasonCarousel from "./components/SeasonCarousel.vue";
import SeasonPackPanel from "./components/SeasonPackPanel.vue";
import EpisodeCard from "./components/EpisodeCard.vue";
import TorrentSourceToolbar from "./components/TorrentSourceToolbar.vue";
import TorrentQualityGroups from "./components/TorrentQualityGroups.vue";
import {
  buildContentLookupParams,
  isSameContent,
} from "./helpers/contentLookup";
import {
  applyTorrentView,
  describeTorrentEmpty,
  groupTorrentsByQuality,
  sortTorrents,
} from "./helpers/torrentFilters";
import {
  DUR,
  animateFresh,
  drawerPull,
  gsap,
  playDrawerEnter,
  prefersReducedMotion,
  scrollElementToTop,
  sourceListEnter,
  sourceListLeave,
} from "@renderer/utils/motion";
import { useSettingStore } from "@renderer/stores/setting";

const settingStore = useSettingStore();

const SORT_BY_OPTIONS = new Set(["score", "seeders", "size"]);
const AUDIO_LANG_OPTIONS = new Set(["", "zh"]);

function normalizeTorrentPickFilters(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    sortBy: SORT_BY_OPTIONS.has(src.sortBy) ? src.sortBy : "score",
    verifiedOnly: src.verifiedOnly === true,
    audioLang: AUDIO_LANG_OPTIONS.has(src.audioLang) ? src.audioLang : "",
    onlyChineseSubtitle: src.onlyChineseSubtitle === true,
  };
}

function readPersistedFilters() {
  return normalizeTorrentPickFilters(
    settingStore.settings?.torrentPickFilters,
  );
}

const visible = defineModel("visible", {
  type: Boolean,
  default: false,
});

const props = defineProps({
  item: {
    type: Object,
    default: null,
  },
  loading: {
    type: Boolean,
    default: false,
  },
  popupContainer: {
    type: [String, Object],
    default: "body",
  },
});

const selectedSeason = ref(null);
const expandedEpisode = ref(null);
const packOpen = ref(false);
const episodeLoading = ref(false);
const packLoading = ref(false);
const episodeTorrents = ref([]);
const packTorrents = ref([]);
const persistedFilters = readPersistedFilters();
const onlyChineseSubtitle = ref(persistedFilters.onlyChineseSubtitle);
const sortBy = ref(persistedFilters.sortBy);
const verifiedOnly = ref(persistedFilters.verifiedOnly);
const audioLang = ref(persistedFilters.audioLang);
let filterPersistTimer = 0;
let filterPersistSeq = 0;
const movieTorrents = ref([]);
const movieLoading = ref(false);
const movieLoadError = ref("");
const packLoadError = ref("");
const episodeLoadError = ref("");
const toolbarRemoteSearching = ref(false);
let movieSeq = 0;
let packSeq = 0;
let episodeSeq = 0;
const torrentCache = new Map();
const viewportRef = ref(null);
const episodeFlowRef = ref(null);
const episodeScrollMargin = ref(0);
const showScrollTopFab = ref(false);
const scrollTopFabRef = ref(null);
const isScrollingToTop = ref(false);
const SCROLL_TOP_THRESHOLD = 240;
let scrollTopTween = null;
const episodeListCacheTick = ref(0);
const toolbarStickyStuck = ref(false);
const toolbarStickySentinelRef = ref(null);
let viewportScrollTarget = null;
let toolbarStickyObserver = null;
let drawerEnterTimer = 0;
let drawerEnterTl = null;

function bumpEpisodeListCache() {
  episodeListCacheTick.value += 1;
}

function getEpisodeTorrentCount(episodeNum) {
  episodeListCacheTick.value;
  const season = selectedSeason.value;
  if (season == null || episodeNum == null) {
    return null;
  }
  const fp = remoteFingerprintFromView();
  const hasLoaded =
    torrentCache.has(cacheKey(season, episodeNum, fp)) ||
    torrentCache.has(cacheKey(season, episodeNum, "all"));
  if (!hasLoaded) {
    return null;
  }
  const raw = resolveRawTorrentList(season, episodeNum, []);
  const total = applyTorrentView(raw, viewOptions.value).length;
  return total > 0 ? total : null;
}

const viewOptions = computed(() => ({
  sortBy: sortBy.value,
  verifiedOnly: verifiedOnly.value,
  audioLang: audioLang.value,
  chineseFilterOn: onlyChineseSubtitle.value,
}));

const toolbarSearching = computed(
  () =>
    toolbarRemoteSearching.value ||
    movieLoading.value ||
    packLoading.value ||
    episodeLoading.value,
);

const seasonList = computed(() => {
  const raw = props.item?.seasons;
  if (!Array.isArray(raw) || !raw.length) {
    return [];
  }
  return [...raw].sort((a, b) => Number(a.season) - Number(b.season));
});

const isShowBrowse = computed(
  () => props.item?.contentType === "show" && seasonList.value.length > 0,
);

const currentSeasonMeta = computed(
  () =>
    seasonList.value.find((row) => row.season === selectedSeason.value) || null,
);

const episodeList = computed(() => {
  const meta = currentSeasonMeta.value;
  const list = meta?.episodes;
  if (Array.isArray(list) && list.length) {
    return [...list].sort((a, b) => Number(a.episode) - Number(b.episode));
  }
  const count = Number(meta?.episodeCount) || 0;
  if (count <= 0) {
    return [];
  }
  return Array.from({ length: count }, (_, index) => ({
    episode: index + 1,
    name: `第 ${index + 1} 集`,
  }));
});

const episodeVirtualizer = useVirtualizer(
  computed(() => ({
    count: episodeList.value.length,
    getScrollElement: () => viewportRef.value,
    estimateSize: () => 148,
    overscan: 8,
    gap: 12,
    scrollMargin: episodeScrollMargin.value,
    enabled:
      visible.value &&
      isShowBrowse.value &&
      !props.loading &&
      episodeList.value.length > 0,
    getItemKey: (index) => episodeList.value[index]?.episode ?? index,
  })),
);
const episodeVirtualRows = computed(() =>
  episodeVirtualizer.value.getVirtualItems(),
);
const episodeListSize = computed(() => episodeVirtualizer.value.getTotalSize());
const seenEpisodeKeys = new Set();
let episodeMotionScope = "";

function episodeCardEls() {
  return episodeFlowRef.value?.querySelectorAll(".episode_flow_card");
}

function episodeMotionKey(el) {
  const id = props.item?.tmdbId || props.item?.id || "x";
  return `${id}:${selectedSeason.value}:${el.dataset.episode}`;
}

function resetEpisodeMotion() {
  gsap.killTweensOf(episodeCardEls());
  seenEpisodeKeys.clear();
  episodeMotionScope = "";
}

function syncEpisodeScrollMargin() {
  const viewport = viewportRef.value;
  const list = episodeFlowRef.value;
  if (!viewport || !list) {
    episodeScrollMargin.value = 0;
    return;
  }
  episodeScrollMargin.value =
    list.getBoundingClientRect().top -
    viewport.getBoundingClientRect().top +
    viewport.scrollTop;
}

function measureEpisodeRow(el) {
  if (el) {
    episodeVirtualizer.value.measureElement(el);
  }
}

async function relayoutEpisodeList() {
  await nextTick();
  syncEpisodeScrollMargin();
  episodeVirtualizer.value.getVirtualItems().forEach((row) => {
    const node = episodeFlowRef.value?.querySelector(
      `[data-index="${row.index}"]`,
    );
    if (node) {
      episodeVirtualizer.value.measureElement(node);
    }
  });
}

/** 工具栏 pill：本地筛排；同条件优先用该指纹下的接口缓存，再回退 all 基线。 */
const displayedMovieTorrents = computed(() =>
  applyTorrentView(
    resolveRawTorrentList("_", "movie", movieTorrents.value),
    viewOptions.value,
  ),
);
const displayedPackTorrents = computed(() => {
  const season = selectedSeason.value;
  if (season == null) {
    return [];
  }
  return applyTorrentView(
    resolveRawTorrentList(season, "pack", packTorrents.value),
    viewOptions.value,
  );
});
const displayedEpisodeTorrents = computed(() => {
  const season = selectedSeason.value;
  const episode = expandedEpisode.value;
  if (season == null || episode == null) {
    return [];
  }
  return applyTorrentView(
    resolveRawTorrentList(season, episode, episodeTorrents.value),
    viewOptions.value,
  );
});
const movieQualityGroups = computed(() =>
  groupTorrentsByQuality(displayedMovieTorrents.value),
);
const movieEmptyKind = computed(() =>
  describeTorrentEmpty({
    rawCount: resolveRawTorrentList("_", "movie", movieTorrents.value).length,
    filteredCount: displayedMovieTorrents.value.length,
    chineseFilterOn: onlyChineseSubtitle.value,
    verifiedOnly: verifiedOnly.value,
    audioLang: audioLang.value,
  }),
);
const MOVIE_EMPTY_COPY = {
  "zh-sub": {
    badge: "中字筛选中",
    tape: "NO ZH SUB / 无中字",
    title: "当前筛选下没有中文字幕资源",
    desc: "把字幕切回「全部」，即可查看没有中文字幕的片源。",
  },
  verified: {
    badge: "TrueSpec 筛选中",
    tape: "NO TRUESPEC / 未核验",
    title: "当前没有 TrueSpec 核验过的磁力",
    desc: "关掉工具栏里的「仅 TrueSpec」，即可查看尚未核验的片源。",
  },
  "zh-audio": {
    badge: "中文音轨筛选中",
    tape: "NO ZH AUDIO / 无中文音轨",
    title: "当前没有中文音轨资源",
    desc: "把音轨切回「全部」，即可查看更多语言版本。",
  },
  filtered: {
    badge: "筛选中",
    tape: "NO MATCH / 筛选为空",
    title: "当前筛选下没有匹配的磁力",
    desc: "试试关掉 TrueSpec、中文音轨或中字筛选。",
  },
  none: {
    badge: "",
    tape: "NO SEEDS / 暂无资源",
    title: "暂未检索到该影片的可用磁力",
    desc: "建议稍后重试，或尝试搜索影片的原名 / 英文别名以获取更多发布组源。",
  },
};
const movieEmptyCopy = computed(
  () => MOVIE_EMPTY_COPY[movieEmptyKind.value] || MOVIE_EMPTY_COPY.none,
);
const packEmptyKind = computed(() => {
  if (packLoadError.value && !displayedPackTorrents.value.length) {
    return "error";
  }
  const season = selectedSeason.value;
  const rawCount =
    season == null
      ? 0
      : resolveRawTorrentList(season, "pack", packTorrents.value).length;
  return describeTorrentEmpty({
    rawCount,
    filteredCount: displayedPackTorrents.value.length,
    chineseFilterOn: onlyChineseSubtitle.value,
    verifiedOnly: verifiedOnly.value,
    audioLang: audioLang.value,
  });
});
const episodeEmptyKind = computed(() => {
  if (episodeLoadError.value && !displayedEpisodeTorrents.value.length) {
    return "error";
  }
  const season = selectedSeason.value;
  const episode = expandedEpisode.value;
  const rawCount =
    season == null || episode == null
      ? 0
      : resolveRawTorrentList(season, episode, episodeTorrents.value).length;
  return describeTorrentEmpty({
    rawCount,
    filteredCount: displayedEpisodeTorrents.value.length,
    chineseFilterOn: onlyChineseSubtitle.value,
    verifiedOnly: verifiedOnly.value,
    audioLang: audioLang.value,
  });
});

const visibleTorrents = computed(() => {
  if (!isShowBrowse.value) {
    return displayedMovieTorrents.value;
  }
  if (packOpen.value) {
    return displayedPackTorrents.value;
  }
  if (expandedEpisode.value != null) {
    return displayedEpisodeTorrents.value;
  }
  return [];
});

const missingMagnets = computed(() => {
  if (props.loading || movieLoading.value || !visibleTorrents.value.length) {
    return false;
  }
  return visibleTorrents.value.every(
    (torrent) => !torrent.magnetUrl && !torrent.magnet && !torrent.infoHash,
  );
});

watch(
  () => ({
    visible: visible.value,
    id: props.item?.id,
    tmdbId: props.item?.tmdbId,
    seasonCount: Array.isArray(props.item?.seasons)
      ? props.item.seasons.length
      : 0,
    loading: props.loading,
  }),
  (curr, prev) => {
    if (!visible.value || !props.item) {
      return;
    }
    const itemChanged =
      !prev || curr.id !== prev.id || curr.tmdbId !== prev.tmdbId;
    if (itemChanged) {
      resetBrowseState({ resetFilter: true });
      torrentCache.clear();
      bumpEpisodeListCache();
      setMovieAllBaseline(sortTorrents(props.item?.torrents || []));
      selectedSeason.value = pickDefaultSeason(seasonList.value);
      if (!isShowBrowse.value && !movieTorrents.value.length) {
        loadMovieTorrents();
      }
    } else if (!isShowBrowse.value) {
      setMovieAllBaseline(sortTorrents(props.item?.torrents || []));
    }
    if (selectedSeason.value == null && seasonList.value.length) {
      selectedSeason.value = pickDefaultSeason(seasonList.value);
    }
  },
  { immediate: true },
);

watch(visible, (val) => {
  if (!val) {
    // 关闭时不要同步 resetBrowseState：会与 Arco leave / empty→list Transition 竞态，
    // 残留 .arco-drawer-mask 导致搜索页无法点击。重置改到 @close（leave 结束后）。
    detachViewportScroll();
    detachToolbarStickyObserver();
    cancelDrawerEnter();
    resetEpisodeMotion();
    cancelScrollToTop();
    showScrollTopFab.value = false;
    return;
  }
  // 打开时再套一次，兼容 settings 异步加载完成后的值
  applyPersistedFilters();
  relayoutEpisodeList();
  nextTick(() => {
    attachViewportScroll();
    attachToolbarStickyObserver();
    playDrawerCascade();
  });
});

function onDrawerAfterClose() {
  persistFiltersNow();
  resetBrowseState({ resetFilter: true });
  purgeStrayDrawerOverlay();
}

function purgeStrayDrawerOverlay() {
  if (visible.value) return;
  const raw = props.popupContainer;
  const sel =
    typeof raw === "string"
      ? raw
      : raw && typeof raw === "object" && "value" in raw
        ? raw.value
        : "#search_page_view";
  const selector =
    typeof sel === "string" && (sel.startsWith("#") || sel.startsWith("."))
      ? sel
      : "#search_page_view";
  const root = document.querySelector(selector);
  if (!root) return;
  root
    .querySelectorAll(".arco-drawer-container")
    .forEach((node) => node.remove());
}

watch([sortBy, verifiedOnly, audioLang, onlyChineseSubtitle], () => {
  relayoutEpisodeList();
  schedulePersistFilters();
});

function applyPersistedFilters() {
  const next = readPersistedFilters();
  onlyChineseSubtitle.value = next.onlyChineseSubtitle;
  sortBy.value = next.sortBy;
  verifiedOnly.value = next.verifiedOnly;
  audioLang.value = next.audioLang;
}

function currentFilterSnapshot() {
  return {
    sortBy: sortBy.value,
    verifiedOnly: verifiedOnly.value,
    audioLang: audioLang.value,
    onlyChineseSubtitle: onlyChineseSubtitle.value,
  };
}

function schedulePersistFilters() {
  if (filterPersistTimer) {
    clearTimeout(filterPersistTimer);
  }
  filterPersistTimer = setTimeout(() => {
    filterPersistTimer = 0;
    persistFiltersNow();
  }, 200);
}

function persistFiltersNow() {
  if (filterPersistTimer) {
    clearTimeout(filterPersistTimer);
    filterPersistTimer = 0;
  }
  const torrentPickFilters = normalizeTorrentPickFilters(
    currentFilterSnapshot(),
  );
  // 先写本地，关闭抽屉立刻 reset 时也能读到最新值
  settingStore.settings.torrentPickFilters = torrentPickFilters;
  const seq = ++filterPersistSeq;
  settingStore.update({ torrentPickFilters }).catch((error) => {
    if (seq === filterPersistSeq) {
      console.error("保存来源抽屉筛选条件失败", error);
    }
  });
}

function onViewportScroll() {
  const viewport = viewportRef.value;
  if (!viewport) {
    showScrollTopFab.value = false;
    return;
  }
  // 回顶动画进行中保持按钮可见，便于箭头图标撑过整段滚动
  if (isScrollingToTop.value) {
    showScrollTopFab.value = true;
    return;
  }
  showScrollTopFab.value = viewport.scrollTop > SCROLL_TOP_THRESHOLD;
}

function attachViewportScroll() {
  detachViewportScroll();
  const viewport = viewportRef.value;
  if (!viewport) {
    return;
  }
  viewportScrollTarget = viewport;
  viewport.addEventListener("scroll", onViewportScroll, { passive: true });
  onViewportScroll();
}

function detachViewportScroll() {
  if (viewportScrollTarget) {
    viewportScrollTarget.removeEventListener("scroll", onViewportScroll);
    viewportScrollTarget = null;
  }
}

function attachToolbarStickyObserver() {
  detachToolbarStickyObserver();
  const root = viewportRef.value;
  const sentinel = toolbarStickySentinelRef.value;
  if (!root || !sentinel) {
    return;
  }
  toolbarStickyObserver = new IntersectionObserver(
    ([entry]) => {
      toolbarStickyStuck.value = !entry.isIntersecting;
    },
    { root, threshold: 0 },
  );
  toolbarStickyObserver.observe(sentinel);
}

function detachToolbarStickyObserver() {
  toolbarStickyObserver?.disconnect();
  toolbarStickyObserver = null;
  toolbarStickyStuck.value = false;
}

function cancelDrawerEnter() {
  window.clearTimeout(drawerEnterTimer);
  drawerEnterTimer = 0;
  drawerEnterTl?.kill();
  drawerEnterTl = null;
}

function playDrawerCascade() {
  const viewport = viewportRef.value;
  if (!viewport) {
    return;
  }
  cancelDrawerEnter();
  // 与抽屉滑入同步播放内部翻飞，不再延迟等待
  drawerEnterTl = playDrawerEnter(viewport);
}

function onSourceLeave(el, done) {
  sourceListLeave(el, done);
}

function onSourceEnter(el, done) {
  sourceListEnter(el, done);
}

function onFabEnter(el, done) {
  if (prefersReducedMotion()) {
    gsap.fromTo(
      el,
      { opacity: 0 },
      { opacity: 1, duration: DUR.fast, onComplete: done },
    );
    return;
  }
  const tl = gsap.timeline({ onComplete: done });
  tl.fromTo(
    el,
    { opacity: 0, y: 36, scaleX: 0.7, scaleY: 1.35, rotate: -15 },
    {
      opacity: 1,
      y: 4,
      scaleX: 1.22,
      scaleY: 0.8,
      rotate: 3,
      duration: 0.26,
      ease: "power2.in",
    },
  )
    .to(el, {
      y: -6,
      scaleX: 0.94,
      scaleY: 1.08,
      rotate: -1,
      duration: 0.14,
      ease: "power1.out",
    })
    .to(el, {
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotate: 0,
      duration: 0.18,
      ease: "rubberJelly",
      clearProps: "transform",
    });
}

function onFabLeave(el, done) {
  if (prefersReducedMotion()) {
    gsap.to(el, { opacity: 0, duration: DUR.fast, onComplete: done });
    return;
  }
  gsap.to(el, {
    opacity: 0,
    y: 20,
    scale: 0.6,
    rotate: 15,
    duration: 0.22,
    ease: "power2.in",
    onComplete: done,
  });
}

function cancelScrollToTop() {
  if (scrollTopTween) {
    scrollTopTween.eventCallback("onComplete", null);
    scrollTopTween.eventCallback("onInterrupt", null);
    scrollTopTween.kill();
    scrollTopTween = null;
  }
  isScrollingToTop.value = false;
}

function finishScrollToTop() {
  scrollTopTween = null;
  isScrollingToTop.value = false;
  onViewportScroll();
}

function scrollDrawerToTop() {
  const viewport = viewportRef.value;
  if (!viewport) {
    return;
  }
  cancelScrollToTop();
  const tween = scrollElementToTop(viewport);
  if (!tween) {
    finishScrollToTop();
    return;
  }
  isScrollingToTop.value = true;
  showScrollTopFab.value = true;
  scrollTopTween = tween;
  tween.eventCallback("onComplete", finishScrollToTop);
  tween.eventCallback("onInterrupt", finishScrollToTop);
}

onUnmounted(() => {
  detachViewportScroll();
  detachToolbarStickyObserver();
  cancelDrawerEnter();
  cancelScrollToTop();
  resetEpisodeMotion();
});

watch(
  [
    () => props.loading,
    selectedSeason,
    packOpen,
    expandedEpisode,
    episodeLoading,
    () => episodeList.value.length,
  ],
  () => {
    relayoutEpisodeList();
  },
);

// 分集卡数据后到 / 虚拟行滚动出现：只给没播过的集拉抽屉
watch(
  () => ({
    open: visible.value,
    loading: props.loading,
    season: selectedSeason.value,
    itemId: props.item?.tmdbId || props.item?.id || "",
    keys: episodeVirtualRows.value.map((row) => row.key).join(","),
  }),
  async (curr) => {
    if (!curr.open || curr.loading || curr.season == null || !curr.keys) {
      return;
    }
    const scope = `${curr.itemId}:${curr.season}`;
    if (scope !== episodeMotionScope) {
      gsap.killTweensOf(episodeCardEls());
      seenEpisodeKeys.clear();
      episodeMotionScope = scope;
    }
    await nextTick();
    animateFresh(
      episodeCardEls(),
      seenEpisodeKeys,
      episodeMotionKey,
      drawerPull,
      { stagger: 0.06 },
    );
  },
  { flush: "post" },
);

watch(
  () => [
    visible.value,
    isShowBrowse.value,
    selectedSeason.value,
    props.loading,
  ],
  ([isOpen, show, season, loading]) => {
    if (!isOpen || !show || loading || season == null) {
      return;
    }
    loadSeasonPacks();
  },
  { immediate: true },
);

function resetBrowseState({ resetFilter = false } = {}) {
  movieSeq += 1;
  packSeq += 1;
  episodeSeq += 1;
  expandedEpisode.value = null;
  episodeTorrents.value = [];
  packTorrents.value = [];
  movieLoading.value = false;
  movieLoadError.value = "";
  packLoadError.value = "";
  episodeLoadError.value = "";
  if (resetFilter) {
    packOpen.value = false;
    // 恢复上次筛选，而不是写死默认值
    applyPersistedFilters();
  }
}

function pickDefaultSeason(seasons) {
  if (!seasons.length) {
    return null;
  }
  const regular = seasons.filter((row) => Number(row.season) > 0);
  const pool = regular.length ? regular : seasons;
  return pool.reduce((max, row) =>
    Number(row.season) > Number(max.season) ? row : max,
  ).season;
}

function isSeasonPack(torrent) {
  if (torrent.episode == null) {
    return true;
  }
  const raw = String(torrent.rawTitle || "");
  const hasEpisodeCode = /S\d{1,2}E\d{1,2}|\b\d{1,2}x\d{1,2}\b/i.test(raw);
  if (hasEpisodeCode) {
    return false;
  }
  return /\b(season\s*\d+|complete|batch|整季|合集|pack)\b|\bS\d{1,2}(?!\s*E\d)/i.test(
    raw,
  );
}

const CHINESE_SUBTITLE_API_CODE = "zh";

function withChineseSubtitleApiParam(params = {}, enabled = false) {
  const next = { ...params };
  if (enabled) {
    next.subs = CHINESE_SUBTITLE_API_CODE;
  } else {
    delete next.subs;
  }
  return next;
}

function drawerRemoteCacheFingerprint({
  chineseFilterOn = false,
  audioLang = "",
} = {}) {
  const parts = [];
  if (chineseFilterOn) {
    parts.push("subzh");
  }
  if (audioLang === "zh") {
    parts.push("langzh");
  }
  return parts.length ? parts.join("_") : "all";
}

function buildDrawerRemoteParams(
  base = {},
  { sortBy = "score", chineseFilterOn = false, audioLang = "" } = {},
) {
  const params = withChineseSubtitleApiParam(base, chineseFilterOn);
  if (audioLang === "zh") {
    params.lang = CHINESE_SUBTITLE_API_CODE;
  } else {
    delete params.lang;
  }
  if (sortBy === "seeders" || sortBy === "size") {
    params.sort = sortBy;
  } else {
    delete params.sort;
  }
  return params;
}

function remoteFingerprintFromView() {
  return drawerRemoteCacheFingerprint({
    chineseFilterOn: onlyChineseSubtitle.value,
    audioLang: audioLang.value,
  });
}

function cacheKey(season, episodeKey, remoteFp = "all") {
  const id = props.item?.tmdbId || props.item?.id || "x";
  return `${id}:${remoteFp}:${season}:${episodeKey}`;
}

function movieAllCacheKey() {
  return cacheKey("_", "movie", "all");
}

function setMovieAllBaseline(list = []) {
  const sorted = sortTorrents(list);
  movieTorrents.value = sorted;
  torrentCache.set(movieAllCacheKey(), sorted);
}

/**
 * 当前筛选指纹下：有接口缓存则用接口列表；否则用 all 基线再本地筛。
 */
function resolveRawTorrentList(season, episodeKey, fallback = []) {
  const fp = remoteFingerprintFromView();
  const fpKey = cacheKey(season, episodeKey, fp);
  if (torrentCache.has(fpKey)) {
    return torrentCache.get(fpKey);
  }
  const allKey = cacheKey(season, episodeKey, "all");
  if (torrentCache.has(allKey)) {
    return torrentCache.get(allKey);
  }
  if (Array.isArray(fallback)) {
    return fallback;
  }
  return fallback?.value || [];
}

function hasAllScopeCache(season, episodeKey) {
  return torrentCache.has(cacheKey(season, episodeKey, "all"));
}

function buildLookupParams() {
  return buildContentLookupParams(props.item, {
    limit: 50,
    typeFallback: isShowBrowse.value ? "show" : "",
  });
}

async function loadSeasonPacks({ force = false } = {}) {
  const season = selectedSeason.value;
  if (!visible.value || !props.item || !isShowBrowse.value || season == null) {
    return;
  }
  if (!force && hasAllScopeCache(season, "pack")) {
    packTorrents.value = torrentCache.get(cacheKey(season, "pack", "all"));
    packLoadError.value = "";
    packLoading.value = false;
    return;
  }
  const seq = ++packSeq;
  packLoading.value = true;
  packLoadError.value = "";
  try {
    const list = await fetchSeasonTorrents(season, "pack", { force });
    if (seq !== packSeq || selectedSeason.value !== season) {
      return;
    }
    packTorrents.value = list;
  } catch (err) {
    if (seq !== packSeq || selectedSeason.value !== season) {
      return;
    }
    packLoadError.value = err.message || "整季包检索失败";
  } finally {
    if (seq === packSeq && selectedSeason.value === season) {
      packLoading.value = false;
    }
  }
}

async function fetchSeasonTorrents(
  season,
  episodeKey,
  { force = false, remote = false } = {},
) {
  const remoteFp = remote ? remoteFingerprintFromView() : "all";
  const key = cacheKey(season, episodeKey, remoteFp);
  if (!force && torrentCache.has(key)) {
    return torrentCache.get(key);
  }
  const base = remote
    ? buildDrawerRemoteParams(buildLookupParams(), viewOptions.value)
    : buildLookupParams();
  const params = {
    ...base,
    season,
  };
  if (episodeKey !== "pack") {
    params.episode = episodeKey;
  }
  const data = await window.magnetAPI.search(params);
  const match = (data.results || []).find((row) =>
    isSameContent(row, props.item),
  );
  const list = sortTorrents(match?.torrents || []);
  const filtered =
    episodeKey === "pack"
      ? list.filter(
          (torrent) => isSeasonPack(torrent) || torrent.episode == null,
        )
      : list.filter((torrent) => !isSeasonPack(torrent));
  torrentCache.set(key, filtered);
  bumpEpisodeListCache();
  return filtered;
}

async function loadMovieTorrents({ forceRemote = false } = {}) {
  if (!props.item || isShowBrowse.value) {
    return;
  }
  if (
    !forceRemote &&
    Array.isArray(props.item.torrents) &&
    props.item.torrents.length
  ) {
    setMovieAllBaseline(props.item.torrents);
    return;
  }
  const seq = ++movieSeq;
  movieLoading.value = true;
  movieLoadError.value = "";
  try {
    const params = forceRemote
      ? buildDrawerRemoteParams(buildLookupParams(), viewOptions.value)
      : buildLookupParams();
    const data = await window.magnetAPI.search(params);
    if (seq !== movieSeq) {
      return;
    }
    const match = (data.results || []).find((row) =>
      isSameContent(row, props.item),
    );
    const list = sortTorrents(match?.torrents || []);
    if (forceRemote) {
      const fp = remoteFingerprintFromView();
      torrentCache.set(cacheKey("_", "movie", fp), list);
      if (fp === "all") {
        setMovieAllBaseline(list);
      }
    } else {
      setMovieAllBaseline(list);
    }
  } catch (err) {
    if (seq !== movieSeq) {
      return;
    }
    movieLoadError.value = err.message || "检索磁力失败";
  } finally {
    if (seq === movieSeq) {
      movieLoading.value = false;
    }
  }
}

function onSelectSeason(season) {
  if (selectedSeason.value === season) {
    return;
  }
  packSeq += 1;
  episodeSeq += 1;
  selectedSeason.value = season;
  expandedEpisode.value = null;
  episodeTorrents.value = [];
  packTorrents.value = [];
  packLoadError.value = "";
  episodeLoadError.value = "";
}

function toggleSeasonPacks() {
  packOpen.value = !packOpen.value;
}

async function toggleEpisode(episode) {
  if (expandedEpisode.value === episode) {
    expandedEpisode.value = null;
    return;
  }
  expandedEpisode.value = episode;
  const season = selectedSeason.value;
  if (hasAllScopeCache(season, episode)) {
    episodeTorrents.value = torrentCache.get(cacheKey(season, episode, "all"));
    episodeLoadError.value = "";
    return;
  }
  const seq = ++episodeSeq;
  episodeLoading.value = true;
  episodeLoadError.value = "";
  episodeTorrents.value = [];
  try {
    const list = await fetchSeasonTorrents(selectedSeason.value, episode);
    if (seq !== episodeSeq) {
      return;
    }
    episodeTorrents.value = list;
  } catch (err) {
    if (seq !== episodeSeq) {
      return;
    }
    episodeLoadError.value = err.message || "本集检索失败";
  } finally {
    if (seq === episodeSeq) {
      episodeLoading.value = false;
    }
  }
}

async function reloadExpandedEpisode() {
  const episode = expandedEpisode.value;
  const season = selectedSeason.value;
  if (episode == null || season == null) {
    return;
  }
  const seq = ++episodeSeq;
  episodeLoading.value = true;
  episodeLoadError.value = "";
  try {
    const list = await fetchSeasonTorrents(season, episode, { force: true });
    if (seq !== episodeSeq) {
      return;
    }
    episodeTorrents.value = list;
  } catch (err) {
    if (seq !== episodeSeq) {
      return;
    }
    episodeLoadError.value = err.message || "本集检索失败";
  } finally {
    if (seq === episodeSeq) {
      episodeLoading.value = false;
    }
  }
}

async function onToolbarRemoteSearch() {
  if (!props.item || toolbarSearching.value) {
    return;
  }
  if (!isShowBrowse.value) {
    await loadMovieTorrents({ forceRemote: true });
    return;
  }
  const season = selectedSeason.value;
  if (season == null) {
    return;
  }
  const packToken = ++packSeq;
  const episodeToken = ++episodeSeq;
  toolbarRemoteSearching.value = true;
  packLoading.value = true;
  packLoadError.value = "";
  const episode = expandedEpisode.value;
  if (episode != null) {
    episodeLoading.value = true;
    episodeLoadError.value = "";
  }
  try {
    const packList = await fetchSeasonTorrents(season, "pack", {
      force: true,
      remote: true,
    });
    if (packToken === packSeq && selectedSeason.value === season) {
      packTorrents.value = packList;
    }
    if (episode != null) {
      const epList = await fetchSeasonTorrents(season, episode, {
        force: true,
        remote: true,
      });
      if (
        episodeToken === episodeSeq &&
        selectedSeason.value === season &&
        expandedEpisode.value === episode
      ) {
        episodeTorrents.value = epList;
      }
    }
  } catch (err) {
    const message = err.message || "远程检索失败";
    if (packToken === packSeq && selectedSeason.value === season) {
      packLoadError.value = message;
    }
    if (
      episode != null &&
      episodeToken === episodeSeq &&
      expandedEpisode.value === episode
    ) {
      episodeLoadError.value = message;
    }
  } finally {
    if (packToken === packSeq) {
      packLoading.value = false;
    }
    if (episodeToken === episodeSeq) {
      episodeLoading.value = false;
    }
    toolbarRemoteSearching.value = false;
  }
}
</script>

<style scoped src="./TorrentPickDrawer.css"></style>

<style scoped>
/* 抽屉挂载到 body，使用 :global 保持样式归属本组件 */
:global(.vintage_torrent_drawer .arco-drawer) {
  background: var(--paper-base) !important;
  border-left: var(--border-ink-thick) !important;
  box-shadow: -6px 0 0 var(--shadow-color) !important;
}

:global(.vintage_torrent_drawer.vintage_fullscreen_drawer) {
  z-index: 80 !important;
}

:global(.vintage_torrent_drawer.vintage_fullscreen_drawer .arco-drawer) {
  width: 100% !important;
  max-width: 100% !important;
}

:global(.vintage_torrent_drawer .arco-drawer-header) {
  height: 54px !important;
  padding: 0 24px !important;
  background: #ffffff !important;
  border-bottom: 1.5px solid var(--ink-black) !important;
}

:global(.vintage_torrent_drawer .arco-drawer-body) {
  padding: 20px !important;
  background-color: var(--paper-base) !important;
  background-image: radial-gradient(
    rgba(37, 40, 48, 0.04) 1px,
    transparent 1px
  ) !important;
  background-size: 14px 14px !important;
}

:global(.vintage_torrent_drawer.vintage_fullscreen_drawer .arco-drawer-body) {
  padding: 0 !important;
  overflow: hidden !important;
}

:global(.vintage_torrent_drawer .arco-drawer-close-btn) {
  color: var(--ink-black) !important;
  font-size: 16px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 32px !important;
  height: 32px !important;
  border-radius: var(--radius-sm) !important;
  border: 1.5px solid var(--ink-black) !important;
  background: #ffffff !important;
  box-shadow: var(--shadow-comic-xs) !important;
  cursor: pointer !important;
  transition:
    background var(--transition-fast),
    box-shadow 180ms ease !important;
}

:global(.vintage_torrent_drawer .arco-drawer-close-btn:hover) {
  background: var(--paper-warm) !important;
  box-shadow: var(--shadow-comic-sm) !important;
}
</style>
