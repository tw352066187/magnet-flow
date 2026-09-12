<template>
  <a-drawer
    v-model:visible="visible"
    width="100%"
    unmount-on-close
    :footer="false"
    :popup-container="popupContainer"
    :body-style="{ zIndex: 4000 }"
    class="vintage_torrent_drawer vintage_fullscreen_drawer"
  >
    <template #title>
      <div class="tc_drawer_topbar">
        <div class="topbar_left">
          <icon-film class="topbar_icon" />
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

    <div v-if="item" class="tc_drawer_viewport">
      <DrawerHero
        :item="item"
        :season-count="isShowBrowse ? seasonList.length : 0"
        :missing-magnets="missingMagnets"
        :chinese-filter-on="onlyChineseSubtitle"
        @toggle-chinese-filter="toggleChineseFilter"
      />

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
            :chinese-filter-on="onlyChineseSubtitle"
            :raw-count="packTorrents.length"
            @toggle="toggleSeasonPacks"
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

            <div v-else class="episodes_cards_flow">
              <EpisodeCard
                v-for="episode in episodeList"
                :key="episode.episode"
                :episode="episode"
                :open="expandedEpisode === episode.episode"
                :loading="
                  expandedEpisode === episode.episode && episodeLoading
                "
                :torrents="
                  expandedEpisode === episode.episode
                    ? displayedEpisodeTorrents
                    : []
                "
                :chinese-filter-on="onlyChineseSubtitle"
                :raw-count="
                  expandedEpisode === episode.episode
                    ? episodeTorrents.length
                    : 0
                "
                @toggle="toggleEpisode(episode.episode)"
              />
            </div>
          </div>
        </template>

        <template v-else>
          <div class="movie_section_head">
            <div class="section_head_left">
              <span class="section_title_indicator" />
              <h3 class="section_head_title">可用磁力源档案</h3>
              <span v-if="displayedMovieTorrents.length" class="section_count_badge">
                共 {{ displayedMovieTorrents.length }} 条资源
              </span>
              <span
                v-else-if="onlyChineseSubtitle && allMovieTorrents.length"
                class="section_count_badge filter_empty_badge"
              >
                中字 0 / {{ allMovieTorrents.length }}
              </span>
            </div>
            <span class="section_head_tip"
              >按画质评分、编码格式与做种健康度综合排序</span
            >
          </div>

          <div v-if="loading" class="sources_loading_state">
            <icon-sync spin class="loading_spin_icon" />
            <div class="loading_text">正在检索最佳磁力资源…</div>
          </div>

          <div v-else-if="!allMovieTorrents.length" class="sources_empty_box">
            <div class="empty_tape_sm">NO SEEDS / 暂无资源</div>
            <icon-cloud-download class="empty_sources_icon" />
            <div class="empty_sources_title">暂未检索到该影片的可用磁力</div>
            <div class="empty_sources_desc">
              建议稍后重试，或尝试搜索影片的原名 / 英文别名以获取更多发布组源。
            </div>
          </div>

          <div
            v-else-if="!displayedMovieTorrents.length"
            class="sources_empty_box"
          >
            <div class="empty_tape_sm">NO ZH SUB / 无中字</div>
            <icon-cloud-download class="empty_sources_icon" />
            <div class="empty_sources_title">当前筛选下没有中文字幕资源</div>
            <div class="empty_sources_desc">
              再点一次左上角海报印章，可关闭「有中文」筛选查看全部磁力。
            </div>
          </div>

          <ul v-else class="torrents_flow_list">
            <TorrentSourceCard
              v-for="(torrent, idx) in displayedMovieTorrents"
              :key="torrent.infoHash || idx"
              :torrent="torrent"
            />
          </ul>
        </template>
      </main>
    </div>
  </a-drawer>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import DrawerHero from "./components/DrawerHero.vue";
import SeasonCarousel from "./components/SeasonCarousel.vue";
import SeasonPackPanel from "./components/SeasonPackPanel.vue";
import EpisodeCard from "./components/EpisodeCard.vue";
import TorrentSourceCard from "./components/TorrentSourceCard.vue";
import { hasChineseTorrent } from "@renderer/utils/torrentChinese";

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
const onlyChineseSubtitle = ref(false);
const torrentCache = new Map();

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

const allMovieTorrents = computed(() => sortTorrents(props.item?.torrents || []));

function applyChineseSubtitleFilter(list = []) {
  if (!onlyChineseSubtitle.value) {
    return list;
  }
  return list.filter((torrent) => hasChineseTorrent(torrent));
}

const displayedMovieTorrents = computed(() =>
  applyChineseSubtitleFilter(allMovieTorrents.value),
);
const displayedPackTorrents = computed(() =>
  applyChineseSubtitleFilter(packTorrents.value),
);
const displayedEpisodeTorrents = computed(() =>
  applyChineseSubtitleFilter(episodeTorrents.value),
);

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
  if (props.loading || !visibleTorrents.value.length) {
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
      selectedSeason.value = pickDefaultSeason(seasonList.value);
    }
    if (selectedSeason.value == null && seasonList.value.length) {
      selectedSeason.value = pickDefaultSeason(seasonList.value);
    }
  },
  { immediate: true },
);

watch(visible, (val) => {
  if (!val) {
    resetBrowseState({ resetFilter: true });
  }
});

function resetBrowseState({ resetFilter = false } = {}) {
  expandedEpisode.value = null;
  packOpen.value = false;
  episodeTorrents.value = [];
  packTorrents.value = [];
  if (resetFilter) {
    onlyChineseSubtitle.value = false;
  }
}

function toggleChineseFilter() {
  onlyChineseSubtitle.value = !onlyChineseSubtitle.value;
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

function sortTorrents(list = []) {
  return [...list].sort((a, b) => {
    const scoreDiff = (b.qualityScore || 0) - (a.qualityScore || 0);
    if (scoreDiff !== 0) {
      return scoreDiff;
    }
    return (b.seeders || 0) - (a.seeders || 0);
  });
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

function cacheKey(season, episodeKey) {
  const id = props.item?.tmdbId || props.item?.id || "x";
  return `${id}:${season}:${episodeKey}`;
}

function buildLookupParams() {
  const params = {
    locale: "zh",
    availability: "available",
    limit: 50,
  };
  if (props.item?.tmdbId) {
    params.tmdbid = props.item.tmdbId;
  } else if (props.item?.imdbId) {
    params.imdbid = props.item.imdbId;
  } else {
    params.q = props.item?.title;
    params.type = "show";
  }
  return params;
}

async function fetchSeasonTorrents(season, episodeKey) {
  const key = cacheKey(season, episodeKey);
  if (torrentCache.has(key)) {
    return torrentCache.get(key);
  }
  const params = {
    ...buildLookupParams(),
    season,
  };
  if (episodeKey !== "pack") {
    params.episode = episodeKey;
  }
  const data = await window.magnetAPI.search(params);
  const match =
    (data.results || []).find((row) => row.id === props.item?.id) ||
    data.results?.[0];
  const list = sortTorrents(match?.torrents || []);
  const filtered =
    episodeKey === "pack"
      ? list.filter(
          (torrent) => isSeasonPack(torrent) || torrent.episode == null,
        )
      : list.filter((torrent) => !isSeasonPack(torrent));
  torrentCache.set(key, filtered);
  return filtered;
}

function onSelectSeason(season) {
  if (selectedSeason.value === season) {
    return;
  }
  selectedSeason.value = season;
  resetBrowseState({ resetFilter: true });
}

async function toggleEpisode(episode) {
  if (expandedEpisode.value === episode) {
    expandedEpisode.value = null;
    return;
  }
  expandedEpisode.value = episode;
  const cached = torrentCache.get(cacheKey(selectedSeason.value, episode));
  if (cached) {
    episodeTorrents.value = cached;
    return;
  }
  episodeLoading.value = true;
  episodeTorrents.value = [];
  try {
    episodeTorrents.value = await fetchSeasonTorrents(
      selectedSeason.value,
      episode,
    );
  } catch {
    episodeTorrents.value = [];
  } finally {
    episodeLoading.value = false;
  }
}

async function toggleSeasonPacks() {
  if (packOpen.value) {
    packOpen.value = false;
    return;
  }
  packOpen.value = true;
  const cached = torrentCache.get(cacheKey(selectedSeason.value, "pack"));
  if (cached) {
    packTorrents.value = cached;
    return;
  }
  packLoading.value = true;
  try {
    packTorrents.value = await fetchSeasonTorrents(
      selectedSeason.value,
      "pack",
    );
  } catch {
    packTorrents.value = [];
  } finally {
    packLoading.value = false;
  }
}
</script>

<style scoped>
.tc_drawer_topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 16px;
}

.topbar_left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.topbar_icon {
  font-size: 18px;
  color: var(--ink-black);
}

.topbar_brand {
  font-size: 14px;
  font-weight: 900;
  color: var(--ink-black);
  letter-spacing: 0.05em;
}

.topbar_tag {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 2px 7px;
  background: var(--ink-black);
  color: #ffffff;
  border-radius: var(--radius-xs);
}

.topbar_center {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.topbar_type_badge {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: var(--radius-xs);
  border: var(--border-ink-thin);
  background: var(--paper-warm);
  color: var(--ink-black);
  flex-shrink: 0;
}

.topbar_type_badge.show {
  background: #fef3c7;
  color: #92400e;
  border-color: #b45309;
}

.topbar_film_title {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-black);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.topbar_film_year {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-dim);
  flex-shrink: 0;
}

.topbar_right {
  display: flex;
  align-items: center;
  margin-right: 12px;
  flex-shrink: 0;
}

.topbar_esc_hint {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-dim);
  background: var(--paper-warm);
  padding: 3px 8px;
  border-radius: var(--radius-xs);
  border: 1px dashed var(--ink-dim);
}

.tc_drawer_viewport {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  background-color: var(--paper-base);
  background-image: radial-gradient(
    rgba(37, 40, 48, 0.04) 1px,
    transparent 1px
  );
  background-size: 14px 14px;
}

.tc_container {
  max-width: 1040px;
  margin: 0 auto;
  padding: 0 24px;
}

.tc_main_section {
  padding-top: 24px;
  padding-bottom: 60px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.episodes_list_section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.episodes_section_head,
.movie_section_head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 8px;
  border-bottom: 1.5px dashed var(--line-light);
}

.section_head_left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section_title_indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ink-black);
}

.section_head_title {
  margin: 0;
  font-size: 15px;
  font-weight: 900;
  color: var(--ink-black);
}

.section_count_badge {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-medium);
  background: #ffffff;
  border: var(--border-ink-thin);
  padding: 2px 8px;
  border-radius: 999px;
}

.filter_empty_badge {
  color: #991b1b;
  border-color: #dc2626;
  background: #fef2f2;
}

.section_head_tip {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-dim);
}

.episodes_cards_flow {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.torrents_flow_list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sources_loading_state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 50px 20px;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic-xs);
  gap: 10px;
}

.loading_spin_icon {
  font-size: 28px;
  color: var(--ink-black);
}

.loading_text {
  font-size: 14px;
  font-weight: 900;
  color: var(--ink-black);
}

.sources_empty_box {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 48px 24px;
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  background: #ffffff;
  box-shadow: var(--shadow-comic-sm);
}

.empty_tape_sm {
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.12em;
  padding: 2px 10px;
  background: var(--ink-black);
  color: #ffffff;
  border-radius: var(--radius-xs);
  margin-bottom: 14px;
}

.empty_sources_icon {
  font-size: 40px;
  color: var(--ink-dim);
  margin-bottom: 10px;
}

.empty_sources_title {
  font-size: 15px;
  font-weight: 900;
  color: var(--ink-black);
}

.empty_sources_desc {
  font-size: 13px;
  color: var(--ink-dim);
  margin-top: 6px;
  max-width: 440px;
  line-height: 1.55;
}
</style>
