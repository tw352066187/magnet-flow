<template>
  <a-drawer
    :visible="visible"
    :width="600"
    unmount-on-close
    :footer="false"
    class="vintage_torrent_drawer"
    @update:visible="$emit('update:visible', $event)"
  >
    <template #title>
      <div class="drawer_custom_header">
        <icon-film class="drawer_header_icon" />
        <span class="drawer_header_title">磁力片源档案卷宗</span>
        <span class="drawer_header_tape">ARCHIVE DISPATCH</span>
      </div>
    </template>

    <div v-if="item" class="drawer_content_body">
      <div class="film_banner_card">
        <div class="banner_poster_box">
          <img
            v-if="item.posterUrl"
            :src="item.posterUrl"
            :alt="item.title"
            class="banner_poster_img"
            referrerpolicy="no-referrer"
          />
          <div v-else class="banner_poster_fallback">
            <icon-film />
          </div>
        </div>

        <div class="banner_info_box">
          <div class="banner_title_row">
            <h2 class="banner_title" :title="item.title">{{ item.title }}</h2>
          </div>

          <div
            v-if="item.titleOriginal && item.titleOriginal !== item.title"
            class="banner_original_title"
          >
            {{ item.titleOriginal }}
          </div>

          <div class="banner_meta_badges">
            <span v-if="item.year" class="meta_badge year_badge">{{
              item.year
            }}</span>
            <span class="meta_badge type_badge">
              {{ item.contentType === "show" ? "电视连续剧" : "电影长片" }}
            </span>
            <span v-if="displayRating(item)" class="meta_badge rating_badge">
              <icon-star-fill class="star_icon" />
              <span>{{ displayRating(item) }}</span>
            </span>
            <span v-if="genreText(item)" class="meta_badge genre_badge">
              {{ genreText(item) }}
            </span>
          </div>

          <div v-if="item.overview" class="banner_overview_wrap">
            <p
              class="banner_overview_text"
              :class="{ is_clamped: !overviewExpanded }"
              @click="overviewExpanded = !overviewExpanded"
            >
              {{ item.overview }}
            </p>
            <span
              v-if="item.overview.length > 80"
              class="overview_toggle_btn"
              @click="overviewExpanded = !overviewExpanded"
            >
              {{ overviewExpanded ? "收起简介" : "展开全部" }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="missingMagnets" class="sources_key_notice">
        当前片源没有磁力链接。未配置 TorrentClaw API Key
        时，服务端只会返回片名与做种信息。请到「应用设置」填写免费 Key。
      </div>

      <!-- 剧集：季 / 集分层 -->
      <template v-if="isShowBrowse">
        <div class="sources_section_header">
          <div class="sources_header_left">
            <span class="sources_section_title">按季选集</span>
            <span v-if="seasonList.length" class="sources_count_pill">
              {{ seasonList.length }} 季
            </span>
          </div>
          <div class="sources_header_right">
            <span class="sources_sort_tip">点开一集后按质量评分排序</span>
          </div>
        </div>

        <div v-if="loading" class="sources_loading_state">
          <div class="loading_spinner_box">
            <icon-sync spin class="loading_spin_icon" />
          </div>
          <div class="loading_text">正在载入季集目录…</div>
          <div class="loading_sub">拉取分季分集与播出信息</div>
        </div>

        <template v-else>
          <div class="season_tabs">
            <button
              v-for="season in seasonList"
              :key="season.season"
              type="button"
              class="season_tab_btn"
              :class="{ is_active: selectedSeason === season.season }"
              @click="onSelectSeason(season.season)"
            >
              {{ seasonTabLabel(season) }}
            </button>
          </div>

          <button
            type="button"
            class="season_pack_btn"
            :class="{ is_open: packOpen }"
            @click="toggleSeasonPacks"
          >
            <icon-folder />
            <span>整季资源</span>
            <span v-if="packTorrents.length" class="pack_count">
              {{ packTorrents.length }}
            </span>
            <icon-loading v-if="packLoading" spin />
          </button>

          <div v-if="packOpen" class="episode_torrent_panel">
            <div v-if="packLoading" class="inline_loading">
              <icon-sync spin /> 正在检索整季合集包…
            </div>
            <div v-else-if="!packTorrents.length" class="inline_empty">
              这一季暂未检索到整季合集包
            </div>
            <ul v-else class="torrent_list">
              <TorrentSourceCard
                v-for="(torrent, idx) in packTorrents"
                :key="torrent.infoHash || `pack-${idx}`"
                :torrent="torrent"
                :acting-hash="actingHash"
                :acting-mode="actingMode"
                hide-episode
                @play="$emit('play', torrent)"
                @add="$emit('add', torrent)"
              />
            </ul>
          </div>

          <ul class="episode_list">
            <li
              v-for="episode in episodeList"
              :key="episode.episode"
              class="episode_row"
              :class="{ is_open: expandedEpisode === episode.episode }"
            >
              <button
                type="button"
                class="episode_row_btn"
                @click="toggleEpisode(episode.episode)"
              >
                <div class="episode_still">
                  <img
                    v-if="episode.stillUrl"
                    :src="episode.stillUrl"
                    :alt="episodeName(episode)"
                    referrerpolicy="no-referrer"
                    loading="lazy"
                  />
                  <icon-play-arrow v-else />
                </div>
                <div class="episode_meta">
                  <div class="episode_title_line">
                    <span class="episode_index">
                      E{{ String(episode.episode).padStart(2, "0") }}
                    </span>
                    <span class="episode_name" :title="episodeName(episode)">
                      {{ episodeName(episode) }}
                    </span>
                  </div>
                  <div class="episode_sub_line">
                    <span v-if="formatAirDate(episode.airDate)">{{
                      formatAirDate(episode.airDate)
                    }}</span>
                    <span v-if="episode.runtime"
                      >{{ episode.runtime }} 分钟</span
                    >
                    <span v-if="episode.voteAverage">
                      ★ {{ Number(episode.voteAverage).toFixed(1) }}
                    </span>
                  </div>
                </div>
                <icon-down class="episode_chevron" />
              </button>

              <div
                v-if="expandedEpisode === episode.episode"
                class="episode_torrent_panel"
              >
                <div v-if="episodeLoading" class="inline_loading">
                  <icon-sync spin /> 正在调度这一集的磁力源…
                </div>
                <div v-else-if="!episodeTorrents.length" class="inline_empty">
                  这一集暂未检索到可用磁力
                </div>
                <ul v-else class="torrent_list">
                  <TorrentSourceCard
                    v-for="(torrent, idx) in episodeTorrents"
                    :key="torrent.infoHash || `ep-${episode.episode}-${idx}`"
                    :torrent="torrent"
                    :acting-hash="actingHash"
                    :acting-mode="actingMode"
                    hide-episode
                    @play="$emit('play', torrent)"
                    @add="$emit('add', torrent)"
                  />
                </ul>
              </div>
            </li>
          </ul>
        </template>
      </template>

      <!-- 电影 / 无季集目录：扁平种子列表 -->
      <template v-else>
        <div class="sources_section_header">
          <div class="sources_header_left">
            <span class="sources_section_title">可用磁力源</span>
            <span v-if="movieTorrents.length" class="sources_count_pill">
              共 {{ movieTorrents.length }} 条
            </span>
          </div>
          <div class="sources_header_right">
            <span class="sources_sort_tip">按质量评分智能排序</span>
          </div>
        </div>

        <div v-if="loading" class="sources_loading_state">
          <div class="loading_spinner_box">
            <icon-sync spin class="loading_spin_icon" />
          </div>
          <div class="loading_text">正在从 30+ 索引站点调度可用磁力…</div>
          <div class="loading_sub">TrueSpec 校验编码格式与做种健康度</div>
        </div>

        <div v-else-if="!movieTorrents.length" class="sources_empty_box">
          <div class="empty_tape_sm">NO SEEDS / 暂无资源</div>
          <icon-cloud-download class="empty_sources_icon" />
          <div class="empty_sources_title">暂未检索到该影片的可用磁力</div>
          <div class="empty_sources_desc">
            建议稍后重试，或尝试搜索影片的原名 / 英文别名以获取更多发布组源。
          </div>
        </div>

        <ul v-else class="torrent_list">
          <TorrentSourceCard
            v-for="(torrent, idx) in movieTorrents"
            :key="torrent.infoHash || idx"
            :torrent="torrent"
            :acting-hash="actingHash"
            :acting-mode="actingMode"
            @play="$emit('play', torrent)"
            @add="$emit('add', torrent)"
          />
        </ul>
      </template>
    </div>
  </a-drawer>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import TorrentSourceCard from "@renderer/components/TorrentSourceCard.vue";

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  item: {
    type: Object,
    default: null,
  },
  loading: {
    type: Boolean,
    default: false,
  },
  actingHash: {
    type: String,
    default: "",
  },
  actingMode: {
    type: String,
    default: "",
  },
});

defineEmits(["update:visible", "play", "add"]);

const overviewExpanded = ref(false);
const selectedSeason = ref(null);
const expandedEpisode = ref(null);
const packOpen = ref(false);
const episodeLoading = ref(false);
const packLoading = ref(false);
const episodeTorrents = ref([]);
const packTorrents = ref([]);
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

const movieTorrents = computed(() => sortTorrents(props.item?.torrents || []));

const visibleTorrents = computed(() => {
  if (!isShowBrowse.value) {
    return movieTorrents.value;
  }
  if (packOpen.value) {
    return packTorrents.value;
  }
  if (expandedEpisode.value != null) {
    return episodeTorrents.value;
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
    visible: props.visible,
    id: props.item?.id,
    tmdbId: props.item?.tmdbId,
    seasonCount: Array.isArray(props.item?.seasons)
      ? props.item.seasons.length
      : 0,
  }),
  (curr, prev) => {
    if (!props.visible || !props.item) {
      return;
    }
    const itemChanged =
      !prev || curr.id !== prev.id || curr.tmdbId !== prev.tmdbId;
    if (itemChanged) {
      expandedEpisode.value = null;
      packOpen.value = false;
      episodeTorrents.value = [];
      packTorrents.value = [];
      torrentCache.clear();
      selectedSeason.value = pickDefaultSeason(seasonList.value);
      return;
    }
    if (selectedSeason.value == null && seasonList.value.length) {
      selectedSeason.value = pickDefaultSeason(seasonList.value);
    }
  },
  { immediate: true },
);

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

function seasonTabLabel(season) {
  const count = season.episodeCount || season.episodes?.length || 0;
  if (Number(season.season) === 0) {
    return count ? `特别篇 · ${count} 集` : "特别篇";
  }
  return count
    ? `第 ${season.season} 季 · ${count} 集`
    : `第 ${season.season} 季`;
}

function episodeName(episode) {
  return String(episode.name || `第 ${episode.episode} 集`).trim();
}

function formatAirDate(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function displayRating(item) {
  const rate = item.rating || item.ratingTmdb || item.ratingImdb;
  if (!rate) {
    return "";
  }
  const n = Number(rate);
  return Number.isFinite(n) && n > 0 ? n.toFixed(1) : "";
}

function genreText(item) {
  if (Array.isArray(item.genres) && item.genres.length) {
    return item.genres.slice(0, 3).join(" · ");
  }
  return "";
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
  expandedEpisode.value = null;
  packOpen.value = false;
  episodeTorrents.value = [];
  packTorrents.value = [];
}

async function toggleEpisode(episode) {
  if (expandedEpisode.value === episode) {
    expandedEpisode.value = null;
    return;
  }
  packOpen.value = false;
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
  expandedEpisode.value = null;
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
.drawer_custom_header {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.drawer_header_icon {
  font-size: 18px;
  color: var(--ink-black);
}

.drawer_header_title {
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 0.04em;
  color: var(--ink-black);
}

.drawer_header_tape {
  margin-left: auto;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 2px 7px;
  border-radius: 4px;
  background: var(--paper-warm);
  border: 1px solid var(--ink-black);
  color: var(--ink-dark);
}

.drawer_content_body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-bottom: 24px;
}

.film_banner_card {
  display: flex;
  gap: 14px;
  padding: 14px;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic-sm);
}

.banner_poster_box {
  width: 86px;
  height: 126px;
  flex-shrink: 0;
  border: var(--border-ink);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--paper-elevated);
  box-shadow: var(--shadow-comic-xs);
}

.banner_poster_img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.banner_poster_fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  color: var(--ink-medium);
  background: var(--paper-warm);
}

.banner_info_box {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.banner_title_row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.banner_title {
  margin: 0;
  font-size: 16px;
  font-weight: 900;
  color: var(--ink-black);
  line-height: 1.35;
  letter-spacing: -0.01em;
}

.banner_original_title {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
}

.banner_meta_badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 2px;
}

.meta_badge {
  font-size: 11px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--ink-black);
  background: var(--paper-warm);
  color: var(--ink-black);
}

.year_badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.rating_badge {
  display: flex;
  align-items: center;
  gap: 3px;
  background: #ffffff;
}

.star_icon {
  font-size: 11px;
  color: #d97706;
}

.genre_badge {
  background: #ffffff;
  color: var(--ink-dark);
}

.banner_overview_wrap {
  margin-top: 4px;
  position: relative;
}

.banner_overview_text {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-medium);
  font-weight: 500;
  cursor: pointer;
}

.banner_overview_text.is_clamped {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.overview_toggle_btn {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  color: var(--ink-black);
  margin-top: 2px;
  cursor: pointer;
  text-decoration: underline;
}

.sources_key_notice {
  margin-bottom: 4px;
  padding: 10px 12px;
  border: 1.5px dashed var(--ink-black);
  border-radius: var(--radius-md);
  background: #fffbeb;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.55;
  color: #78350f;
}

.sources_section_header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
}

.sources_header_left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sources_section_title {
  font-size: 13.5px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ink-black);
}

.sources_count_pill {
  font-size: 11px;
  font-weight: 800;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--ink-black);
  color: #ffffff;
}

.sources_sort_tip {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink-medium);
}

.season_tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.season_tab_btn {
  height: 30px;
  padding: 0 12px;
  border-radius: var(--radius-sm);
  border: 1.5px solid var(--line-light);
  background: #ffffff;
  color: var(--ink-dark);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.season_tab_btn:hover {
  border-color: var(--ink-black);
  color: var(--ink-black);
}

.season_tab_btn.is_active {
  background: var(--ink-black);
  color: #ffffff;
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic-xs);
}

.season_pack_btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border: var(--border-ink);
  border-radius: var(--radius-md);
  background: var(--paper-warm);
  color: var(--ink-black);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.season_pack_btn.is_open {
  background: #ffffff;
  box-shadow: var(--shadow-comic-xs);
}

.pack_count {
  margin-left: auto;
  font-size: 11px;
  font-weight: 800;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--ink-black);
  color: #ffffff;
}

.episode_list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.episode_row {
  background: #ffffff;
  border: var(--border-ink);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic-xs);
  overflow: hidden;
}

.episode_row.is_open {
  box-shadow: var(--shadow-comic-sm);
}

.episode_row_btn {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.episode_still {
  width: 88px;
  height: 50px;
  flex-shrink: 0;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--paper-elevated);
  border: 1px solid var(--ink-faint);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-medium);
}

.episode_still img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.episode_meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.episode_title_line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.episode_index {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 900;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  background: var(--ink-black);
  color: #ffffff;
}

.episode_name {
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-black);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.episode_sub_line {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-medium);
}

.episode_chevron {
  flex-shrink: 0;
  color: var(--ink-dim);
  transition: transform var(--transition-fast);
}

.episode_row.is_open .episode_chevron {
  transform: rotate(180deg);
}

.episode_torrent_panel {
  padding: 0 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.inline_loading,
.inline_empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 16px 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
  background: var(--paper-warm);
  border-radius: var(--radius-sm);
}

.sources_loading_state {
  padding: 40px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic-sm);
  text-align: center;
}

.loading_spinner_box {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: var(--border-ink);
  background: var(--paper-warm);
  display: grid;
  place-items: center;
  margin-bottom: 12px;
  box-shadow: var(--shadow-comic-xs);
}

.loading_spin_icon {
  font-size: 20px;
  color: var(--ink-black);
}

.loading_text {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-black);
  margin-bottom: 4px;
}

.loading_sub {
  font-size: 12px;
  color: var(--ink-medium);
}

.sources_empty_box {
  padding: 36px 16px;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic-sm);
}

.empty_tape_sm {
  position: absolute;
  top: 10px;
  right: 12px;
  font-size: 9.5px;
  font-weight: 800;
  padding: 2px 6px;
  background: var(--paper-warm);
  border: 1px solid var(--ink-black);
  border-radius: 3px;
  transform: rotate(1.5deg);
}

.empty_sources_icon {
  font-size: 36px;
  color: var(--ink-medium);
  margin-bottom: 10px;
}

.empty_sources_title {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-black);
  margin-bottom: 6px;
}

.empty_sources_desc {
  font-size: 12px;
  color: var(--ink-medium);
  max-width: 320px;
  line-height: 1.5;
}

.torrent_list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
