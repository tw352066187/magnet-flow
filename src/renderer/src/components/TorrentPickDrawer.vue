<template>
  <a-drawer
    v-model:visible="visible"
    width="100%"
    unmount-on-close
    :footer="false"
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
      <!-- 1. 顶部 Hero 看板 (对齐官网 Backdrop + 海报 + 标题 + 评分 + 流派 + 简介) -->
      <header class="tc_hero_section">
        <!-- 背景图与渐变遮罩 -->
        <div class="hero_backdrop_wrap">
          <img
            v-if="heroBackdropUrl"
            :src="heroBackdropUrl"
            alt=""
            class="hero_backdrop_img"
            referrerpolicy="no-referrer"
          />
          <div class="hero_backdrop_overlay" />
        </div>

        <div class="tc_container hero_content_inner">
          <!-- 海报 -->
          <div class="hero_poster_box">
            <div class="hero_poster_fallback">
              <div class="fallback_stamp">
                <icon-film class="fallback_icon" />
                <span class="fallback_char">{{
                  posterLetter(item.title)
                }}</span>
              </div>
              <span class="fallback_label">FILM REEL</span>
            </div>
            <img
              v-if="item.posterUrl"
              :src="item.posterUrl"
              :alt="item.title"
              class="hero_poster_img"
              referrerpolicy="no-referrer"
              @error="onImageError"
            />
            <div v-if="displayRating(item)" class="hero_poster_rating_badge">
              ★ {{ displayRating(item) }}
            </div>
          </div>

          <!-- 影视元数据 -->
          <div class="hero_details_box">
            <div class="hero_title_row">
              <h1 class="hero_title">
                {{ item.title }}
                <span v-if="item.year" class="hero_year"
                  >({{ item.year }})</span
                >
              </h1>
            </div>

            <div
              v-if="item.titleOriginal && item.titleOriginal !== item.title"
              class="hero_original_title"
            >
              原始片名: {{ item.titleOriginal }}
            </div>

            <div class="hero_meta_line">
              <span class="meta_pill type_pill">
                {{ item.contentType === "show" ? "剧集" : "电影" }}
              </span>
              <span v-if="displayRating(item)" class="meta_pill rating_pill">
                <icon-star-fill class="star_icon" />
                <span>{{ displayRating(item) }} TMDB</span>
              </span>
              <span
                v-if="isShowBrowse && seasonList.length"
                class="meta_pill season_stat_pill"
              >
                共 {{ seasonList.length }} 季
              </span>
              <span
                v-for="genre in genreList(item)"
                :key="genre"
                class="meta_pill genre_pill"
              >
                {{ genre }}
              </span>
            </div>

            <p class="hero_overview_text">
              {{ item.overview || "暂未收录该影片剧情档案。" }}
            </p>

            <div v-if="missingMagnets" class="sources_key_notice">
              <icon-exclamation-circle-fill class="notice_icon" />
              <span
                >当前片源暂无磁力。未配置 TorrentClaw API Key
                时服务端不返回磁力链接，请到应用设置填写免费 Key。</span
              >
            </div>
          </div>
        </div>
      </header>

      <!-- 2. 主体工作区 (对齐官网流式垂直排版) -->
      <main class="tc_container tc_main_section">
        <!-- 剧集模式 -->
        <template v-if="isShowBrowse">
          <!-- 官网同款：分季海报横向挑选栏（无原生滚动条，左右浮动翻页 + 鼠标滚轮翻页） -->
          <div class="seasons_carousel_wrapper">
            <!-- 左侧半浮动翻页按钮与微弱羽化遮罩 -->
            <transition name="fade_nav">
              <div
                v-show="canScrollLeft"
                class="carousel_nav_edge nav_edge_left"
              >
                <button
                  type="button"
                  class="carousel_nav_btn"
                  title="向左翻页"
                  aria-label="向左翻页"
                  @click="scrollSeasons(-1)"
                >
                  <icon-left />
                </button>
              </div>
            </transition>

            <div
              ref="seasonsTrackRef"
              class="seasons_poster_section"
              @scroll.passive="onSeasonsScroll"
              @wheel="onSeasonsWheel"
            >
              <div class="seasons_poster_track">
                <button
                  v-for="season in seasonList"
                  :key="season.season"
                  type="button"
                  class="season_poster_card"
                  :class="{
                    is_active: selectedSeason === season.season,
                    has_poster: Boolean(seasonPoster(season)),
                  }"
                  @click="onSelectSeason(season.season)"
                >
                  <div class="season_poster_img_box">
                    <div class="season_poster_fallback">
                      <div class="fallback_stamp">
                        <icon-film class="fallback_icon" />
                        <span class="fallback_char">{{
                          seasonShortCode(season)
                        }}</span>
                      </div>
                      <span class="fallback_label">SEASON</span>
                    </div>
                    <img
                      v-if="seasonPoster(season)"
                      :src="seasonPoster(season)"
                      :alt="seasonTitle(season)"
                      loading="lazy"
                      referrerpolicy="no-referrer"
                      class="season_poster_img"
                      @error="onSeasonImageError"
                    />
                    <div
                      v-if="seasonPoster(season)"
                      class="season_poster_overlay"
                    />
                    <div
                      v-if="selectedSeason === season.season"
                      class="season_active_indicator"
                    >
                      <icon-check />
                    </div>
                    <div
                      class="season_poster_caption"
                      :class="{ is_fallback: !seasonPoster(season) }"
                    >
                      <div class="season_caption_title">
                        {{ seasonTitle(season) }}
                      </div>
                      <div
                        v-if="seasonCountText(season)"
                        class="season_caption_count"
                      >
                        {{ seasonCountText(season) }}
                      </div>
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <!-- 右侧半浮动翻页按钮与微弱羽化遮罩 -->
            <transition name="fade_nav">
              <div
                v-show="canScrollRight"
                class="carousel_nav_edge nav_edge_right"
              >
                <button
                  type="button"
                  class="carousel_nav_btn"
                  title="向右翻页"
                  aria-label="向右翻页"
                  @click="scrollSeasons(1)"
                >
                  <icon-right />
                </button>
              </div>
            </transition>
          </div>

          <!-- 整季资源合集包卡片 (独立卡片，展开式) -->
          <div class="season_pack_card" :class="{ is_expanded: packOpen }">
            <div class="pack_header_row" @click="toggleSeasonPacks">
              <div class="pack_title_left">
                <span class="pack_icon_wrap">
                  <icon-folder />
                </span>
                <span class="pack_title_text">
                  整季合集资源 (第
                  {{ selectedSeason === 0 ? "特别篇" : selectedSeason }} 季)
                </span>
                <span v-if="packTorrents.length" class="pack_badge">
                  {{ packTorrents.length }} 条整季包
                </span>
                <span v-else-if="packLoading" class="pack_loading_tag">
                  <icon-sync spin /> 正在检索整季包…
                </span>
              </div>
              <button type="button" class="pack_toggle_btn">
                <span>{{ packOpen ? "收起合集包" : "查看整季合集" }}</span>
                <icon-down :class="['toggle_chevron', { is_open: packOpen }]" />
              </button>
            </div>

            <!-- 整季资源展开列表 -->
            <div v-if="packOpen" class="pack_body_panel">
              <div v-if="packLoading" class="panel_loading">
                <icon-sync spin /> 正在调度整季合集种子…
              </div>
              <div v-else-if="!packTorrents.length" class="panel_empty">
                本季暂未检索到整季合集包，请在下方按集挑选单集资源。
              </div>
              <ul v-else class="torrents_flow_list">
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
          </div>

          <!-- 分集列表 (官网同款卡片流，每集带剧照+集名+展开查看磁力) -->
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
              <div
                v-for="episode in episodeList"
                :key="episode.episode"
                class="episode_flow_card"
                :class="{ is_open: expandedEpisode === episode.episode }"
              >
                <!-- 分集卡片头部 (点击展开/收起) -->
                <div
                  class="ep_card_header"
                  @click="toggleEpisode(episode.episode)"
                >
                  <!-- 剧照缩略图 -->
                  <div class="ep_still_box">
                    <div class="ep_still_fallback">
                      <div class="ep_fallback_stamp">
                        <icon-film class="ep_fallback_icon" />
                        <span class="ep_fallback_label">EPISODE</span>
                      </div>
                    </div>
                    <img
                      v-if="episode.stillUrl"
                      :src="episode.stillUrl"
                      :alt="episodeName(episode)"
                      loading="lazy"
                      referrerpolicy="no-referrer"
                      class="ep_still_img"
                      @error="onImageError"
                    />
                    <div class="ep_still_badge">
                      E{{ String(episode.episode).padStart(2, "0") }}
                    </div>
                  </div>

                  <!-- 分集信息 -->
                  <div class="ep_info_box">
                    <div class="ep_title_row">
                      <h4 class="ep_title">
                        <span class="ep_num_text"
                          >第 {{ episode.episode }} 集</span
                        >
                        <span
                          v-if="
                            episode.name &&
                            episode.name !== `第 ${episode.episode} 集`
                          "
                          class="ep_name_text"
                        >
                          · {{ episode.name }}
                        </span>
                      </h4>
                    </div>

                    <div class="ep_meta_row">
                      <span v-if="formatAirDate(episode.airDate)">{{
                        formatAirDate(episode.airDate)
                      }}</span>
                      <span
                        v-if="formatAirDate(episode.airDate) && episode.runtime"
                        class="meta_dot"
                        >·</span
                      >
                      <span v-if="episode.runtime"
                        >{{ episode.runtime }} 分钟</span
                      >
                      <span v-if="episode.voteAverage" class="meta_dot">·</span>
                      <span v-if="episode.voteAverage" class="ep_rating"
                        >★ {{ Number(episode.voteAverage).toFixed(1) }}</span
                      >
                    </div>

                    <p v-if="episode.overview" class="ep_overview_snippet">
                      {{ episode.overview }}
                    </p>
                  </div>

                  <!-- 展开按钮与状态 -->
                  <div class="ep_action_box">
                    <button type="button" class="ep_toggle_btn">
                      <span
                        v-if="
                          expandedEpisode === episode.episode && episodeLoading
                        "
                        >调度中…</span
                      >
                      <span v-else-if="expandedEpisode === episode.episode"
                        >收起</span
                      >
                      <span v-else>查看磁力</span>
                      <icon-loading
                        v-if="
                          expandedEpisode === episode.episode && episodeLoading
                        "
                        spin
                      />
                      <icon-down
                        v-else
                        :class="[
                          'toggle_chevron',
                          { is_open: expandedEpisode === episode.episode },
                        ]"
                      />
                    </button>
                  </div>
                </div>

                <!-- 分集展开的磁力源列表 -->
                <div
                  v-if="expandedEpisode === episode.episode"
                  class="ep_torrents_panel"
                >
                  <div v-if="episodeLoading" class="panel_loading">
                    <icon-sync spin /> 正在调度第
                    {{ episode.episode }} 集的最佳磁力源…
                  </div>
                  <div v-else-if="!episodeTorrents.length" class="panel_empty">
                    本集暂未检索到可用磁力链接，建议尝试其它集或检索整季合集包。
                  </div>
                  <ul v-else class="torrents_flow_list">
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
              </div>
            </div>
          </div>
        </template>

        <!-- 电影模式 -->
        <template v-else>
          <div class="movie_section_head">
            <div class="section_head_left">
              <span class="section_title_indicator" />
              <h3 class="section_head_title">可用磁力源档案</h3>
              <span v-if="movieTorrents.length" class="section_count_badge">
                共 {{ movieTorrents.length }} 条资源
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

          <div v-else-if="!movieTorrents.length" class="sources_empty_box">
            <div class="empty_tape_sm">NO SEEDS / 暂无资源</div>
            <icon-cloud-download class="empty_sources_icon" />
            <div class="empty_sources_title">暂未检索到该影片的可用磁力</div>
            <div class="empty_sources_desc">
              建议稍后重试，或尝试搜索影片的原名 / 英文别名以获取更多发布组源。
            </div>
          </div>

          <ul v-else class="torrents_flow_list">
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
      </main>
    </div>
  </a-drawer>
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
import TorrentSourceCard from "@renderer/components/TorrentSourceCard.vue";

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
  actingHash: {
    type: String,
    default: "",
  },
  actingMode: {
    type: String,
    default: "",
  },
});

defineEmits(["play", "add"]);

const selectedSeason = ref(null);
const expandedEpisode = ref(null);
const packOpen = ref(false);
const episodeLoading = ref(false);
const packLoading = ref(false);
const episodeTorrents = ref([]);
const packTorrents = ref([]);
const torrentCache = new Map();

// 季横轴 Carousel 滚动状态与控制器
const seasonsTrackRef = ref(null);
const canScrollLeft = ref(false);
const canScrollRight = ref(false);
let seasonsResizeObserver = null;
let isWheelThrottled = false;
let wheelTimer = null;

function updateScrollButtonsState() {
  const el = seasonsTrackRef.value;
  if (!el) {
    canScrollLeft.value = false;
    canScrollRight.value = false;
    return;
  }
  const { scrollLeft, scrollWidth, clientWidth } = el;
  // 容差 2px
  canScrollLeft.value = scrollLeft > 2;
  canScrollRight.value = scrollLeft + clientWidth < scrollWidth - 2;
}

function onSeasonsScroll() {
  updateScrollButtonsState();
}

function onSeasonsWheel(event) {
  const el = seasonsTrackRef.value;
  if (!el) return;
  // 未撑满一屏无需横向翻页
  if (el.scrollWidth <= el.clientWidth) return;

  const delta =
    Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ? event.deltaX
      : event.deltaY;

  // 过滤微小抖动
  if (Math.abs(delta) < 15) return;

  // 阻断默认页面垂直滚动，专供横向卡片翻页
  event.preventDefault();

  // 若处于单次翻页冷却期内，拦截高频连续脉冲，确保“滚一下只翻一页”
  if (isWheelThrottled) return;

  // 滚一下等同于点一下翻页按钮效果（顺畅平滑翻一页）
  const direction = delta > 0 ? 1 : -1;
  scrollSeasons(direction);

  // 约 350ms 冷却时间，与 smooth 翻页动画时长契合
  isWheelThrottled = true;
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => {
    isWheelThrottled = false;
  }, 350);
}

function scrollSeasons(direction) {
  const el = seasonsTrackRef.value;
  if (!el) return;
  // 翻动约一个视口可视区域（80% 可视宽度），平滑不失上下文
  const scrollAmount = Math.max(el.clientWidth * 0.8, 200);
  el.scrollBy({
    left: direction * scrollAmount,
    behavior: "smooth",
  });
}

function scrollToActiveSeason() {
  nextTick(() => {
    const el = seasonsTrackRef.value;
    if (!el) return;
    const activeCard = el.querySelector(".season_poster_card.is_active");
    if (activeCard) {
      activeCard.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
    updateScrollButtonsState();
  });
}

onMounted(() => {
  if (typeof window !== "undefined" && window.ResizeObserver) {
    seasonsResizeObserver = new ResizeObserver(() => {
      updateScrollButtonsState();
    });
  }
});

onBeforeUnmount(() => {
  if (seasonsResizeObserver) {
    seasonsResizeObserver.disconnect();
    seasonsResizeObserver = null;
  }
  if (wheelTimer) {
    clearTimeout(wheelTimer);
    wheelTimer = null;
  }
});

watch(seasonsTrackRef, (el, oldEl) => {
  if (oldEl && seasonsResizeObserver) {
    seasonsResizeObserver.unobserve(oldEl);
  }
  if (el && seasonsResizeObserver) {
    seasonsResizeObserver.observe(el);
  }
  nextTick(() => {
    updateScrollButtonsState();
  });
});

const heroBackdropUrl = computed(() => {
  return (
    props.item?.backdropUrl ||
    props.item?.backdrop ||
    props.item?.posterUrl ||
    ""
  );
});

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
      expandedEpisode.value = null;
      packOpen.value = false;
      episodeTorrents.value = [];
      packTorrents.value = [];
      torrentCache.clear();
      selectedSeason.value = pickDefaultSeason(seasonList.value);
    }
    if (selectedSeason.value == null && seasonList.value.length) {
      selectedSeason.value = pickDefaultSeason(seasonList.value);
    }
    // 目录加载完成且未打开任何分集时，自动展开第 1 集，对齐官网直观体验
    if (
      !curr.loading &&
      isShowBrowse.value &&
      expandedEpisode.value == null &&
      !packOpen.value
    ) {
      const firstEp = episodeList.value[0]?.episode;
      if (firstEp != null) {
        toggleEpisode(firstEp);
      }
    }
  },
  { immediate: true },
);

watch(selectedSeason, () => {
  scrollToActiveSeason();
});

watch(visible, (val) => {
  if (val) {
    scrollToActiveSeason();
  }
});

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

function posterLetter(title = "") {
  const text = String(title).trim();
  return text ? text.slice(0, 1).toUpperCase() : "M";
}

function seasonShortCode(season) {
  const num = Number(season.season);
  if (num === 0) {
    return "SP";
  }
  return `S${num}`;
}

function onImageError(e) {
  e.target.style.display = "none";
}

function onSeasonImageError(e) {
  e.target.style.display = "none";
  const parent = e.target.closest(".season_poster_card");
  if (parent) {
    const overlay = parent.querySelector(".season_poster_overlay");
    if (overlay) {
      overlay.style.display = "none";
    }
    const caption = parent.querySelector(".season_poster_caption");
    if (caption) {
      caption.classList.add("is_fallback");
    }
  }
}

function seasonPoster(season) {
  return season.posterUrl || props.item?.posterUrl || "";
}

function seasonTitle(season) {
  if (Number(season.season) === 0) {
    return "特别篇";
  }
  return `第 ${season.season} 季`;
}

function seasonCountText(season) {
  const count = season.episodeCount || season.episodes?.length || 0;
  return count ? `${count} 集` : "";
}

function seasonTabLabel(season) {
  const count = season.episodeCount || season.episodes?.length || 0;
  if (Number(season.season) === 0) {
    return count ? `特别篇 · ${count} 集` : "特别篇";
  }
  return count
    ? `第 ${season.season} 季 (${count} 集)`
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

function genreList(item) {
  if (Array.isArray(item.genres) && item.genres.length) {
    return item.genres.slice(0, 5);
  }
  return [];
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

  // 切换季后自动展开第 1 集
  const firstEp = episodeList.value[0]?.episode;
  if (firstEp != null) {
    toggleEpisode(firstEp);
  }
  scrollToActiveSeason();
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
/* 顶栏控制条 */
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

/* 全屏内容视口容器 */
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

/* 居中固定最大宽幅容器 (对齐官网 max-w-5xl) */
.tc_container {
  max-width: 1040px;
  margin: 0 auto;
  padding: 0 24px;
}

/* 1. 顶部 Hero 看板 */
.tc_hero_section {
  position: relative;
  overflow: hidden;
  border-bottom: 2px solid var(--ink-black);
  background: #ffffff;
}

.hero_backdrop_wrap {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  overflow: hidden;
  pointer-events: none;
}

.hero_backdrop_img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.12;
  filter: blur(8px) saturate(1.2);
  transform: scale(1.08);
}

.hero_backdrop_overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to bottom,
    rgba(255, 255, 255, 0.4) 0%,
    rgba(255, 255, 255, 0.95) 100%
  );
}

.hero_content_inner {
  position: relative;
  display: flex;
  gap: 28px;
  padding-top: 28px;
  padding-bottom: 28px;
  z-index: 1;
}

.hero_poster_box {
  position: relative;
  width: 180px;
  aspect-ratio: 2 / 3;
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  overflow: hidden;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 12px 12px;
  box-shadow: var(--shadow-comic);
  flex-shrink: 0;
  align-self: flex-start;
}

.hero_poster_img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  z-index: 1;
}

.hero_poster_fallback {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 12px 12px;
  color: var(--ink-medium);
  z-index: 0;
}

.fallback_stamp {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.fallback_icon {
  font-size: 22px;
  opacity: 0.65;
}

.fallback_char {
  font-size: 18px;
  font-weight: 900;
  color: var(--ink-dark);
}

.fallback_label {
  font-size: 10px;
  font-weight: 800;
  color: var(--ink-dim);
  letter-spacing: 0.06em;
}

.hero_poster_rating_badge {
  position: absolute;
  top: 8px;
  left: 8px;
  background: #eab308;
  color: #000000;
  font-size: 11px;
  font-weight: 900;
  padding: 2px 7px;
  border-radius: var(--radius-xs);
  border: 1px solid var(--ink-black);
  box-shadow: 1px 1px 0 var(--ink-black);
}

.hero_details_box {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hero_title_row {
  margin: 0;
}

.hero_title {
  margin: 0;
  font-size: 24px;
  font-weight: 900;
  color: var(--ink-black);
  line-height: 1.3;
}

.hero_year {
  font-size: 20px;
  font-weight: 700;
  color: var(--ink-dim);
  margin-left: 6px;
}

.hero_original_title {
  font-size: 13px;
  color: var(--ink-medium);
  font-style: italic;
  margin-top: -4px;
}

.hero_meta_line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.meta_pill {
  font-size: 12px;
  font-weight: 800;
  padding: 3px 10px;
  border-radius: 999px;
  border: var(--border-ink-thin);
  background: var(--paper-warm);
  color: var(--ink-black);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.meta_pill.type_pill {
  background: #fef3c7;
  color: #92400e;
  border-color: #b45309;
}

.meta_pill.rating_pill {
  background: #fef9c3;
  color: #854d0e;
  border-color: #ca8a04;
}

.star_icon {
  color: #eab308;
}

.meta_pill.season_stat_pill {
  background: #ede9fe;
  color: #5b21b6;
  border-color: #8b5cf6;
}

.meta_pill.genre_pill {
  background: #ffffff;
  color: var(--ink-dark);
}

.hero_overview_text {
  margin: 4px 0 0;
  font-size: 14px;
  line-height: 1.75;
  color: var(--ink-dark);
  max-width: 780px;
}

.sources_key_notice {
  margin-top: 6px;
  padding: 8px 12px;
  border: 1.5px solid #b45309;
  border-radius: var(--radius-sm);
  background: #fffbeb;
  font-size: 12px;
  line-height: 1.5;
  color: #92400e;
  display: flex;
  align-items: center;
  gap: 8px;
}

.notice_icon {
  font-size: 16px;
  color: #b45309;
  flex-shrink: 0;
}

/* 2. 主体工作区 */
.tc_main_section {
  padding-top: 24px;
  padding-bottom: 60px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* 官网同款：分季海报横向挑选栏（Carousel 横轴流） */
.seasons_carousel_wrapper {
  position: relative;
  width: 100%;
  margin-bottom: 4px;
}

.seasons_poster_section {
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none; /* Firefox */
  -ms-overflow-style: none; /* IE 10+ */
  padding-bottom: 4px;
}

.seasons_poster_section::-webkit-scrollbar {
  display: none; /* Chrome / Safari / Electron */
}

/* 左右两端半浮动微羽化遮罩 */
.carousel_nav_edge {
  position: absolute;
  top: 0;
  bottom: 12px;
  z-index: 8;
  display: flex;
  align-items: center;
  pointer-events: none;
}

.nav_edge_left {
  left: 0;
  padding-left: 6px;
  padding-right: 36px;
  background: linear-gradient(
    to right,
    rgba(246, 243, 235, 0.95) 25%,
    rgba(246, 243, 235, 0) 100%
  );
}

.nav_edge_right {
  right: 0;
  padding-right: 6px;
  padding-left: 36px;
  background: linear-gradient(
    to left,
    rgba(246, 243, 235, 0.95) 25%,
    rgba(246, 243, 235, 0) 100%
  );
}

.carousel_nav_btn {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: var(--border-ink-thick);
  background: var(--paper-warm);
  color: var(--ink-black);
  font-size: 14px;
  cursor: pointer;
  box-shadow: var(--shadow-comic-sm);
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast);
}

.carousel_nav_btn:hover {
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic);
  background: var(--paper-base);
}

.carousel_nav_btn:active {
  box-shadow: var(--shadow-comic-xs);
}

.fade_nav-enter-active,
.fade_nav-leave-active {
  transition: opacity 180ms ease;
}

.fade_nav-enter-from,
.fade_nav-leave-to {
  opacity: 0;
}

.seasons_poster_track {
  display: flex;
  align-items: stretch;
  gap: 12px;
  padding: 2px 2px 8px;
}

.season_poster_card {
  position: relative;
  width: 110px;
  aspect-ratio: 2 / 3;
  border-radius: var(--radius-md);
  border: var(--border-ink-thick);
  background: var(--paper-warm);
  cursor: pointer;
  overflow: hidden;
  flex-shrink: 0;
  padding: 0;
  opacity: 0.85;
  box-shadow: var(--shadow-comic-xs);
  transition:
    opacity var(--transition-fast),
    border-color var(--transition-fast),
    box-shadow 180ms ease;
}

.season_poster_card:hover {
  opacity: 1;
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic-sm);
}

.season_poster_card.is_active {
  opacity: 1;
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic);
  outline: 2px solid var(--ink-black);
  outline-offset: 1px;
}

.season_poster_img_box {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 10px 10px;
}

.season_poster_img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  z-index: 1;
}

.season_poster_fallback {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding-bottom: 24px;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 10px 10px;
  color: var(--ink-medium);
  z-index: 0;
}

.season_poster_overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(20, 22, 28, 0.92) 0%,
    rgba(20, 22, 28, 0.35) 50%,
    transparent 100%
  );
  pointer-events: none;
  z-index: 1;
}

.season_active_indicator {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #eab308;
  color: #000000;
  border: 1px solid var(--ink-black);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 900;
  box-shadow: 1px 1px 0 var(--ink-black);
  z-index: 3;
}

.season_poster_caption {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 8px;
  text-align: left;
  z-index: 2;
}

.season_caption_title {
  font-size: 13px;
  font-weight: 900;
  color: #ffffff;
  line-height: 1.25;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
}

.season_caption_count {
  font-size: 11px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.78);
  margin-top: 2px;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
}

/* 占位状态下的文字样式（深墨色，确保米色底清晰可读） */
.season_poster_caption.is_fallback {
  background: rgba(255, 255, 255, 0.9);
  border-top: 1px solid var(--border-color, rgba(37, 40, 48, 0.15));
  backdrop-filter: blur(2px);
  padding: 5px 8px;
}

.season_poster_caption.is_fallback .season_caption_title {
  color: var(--ink-black);
  text-shadow: none;
}

.season_poster_caption.is_fallback .season_caption_count {
  color: var(--ink-medium);
  text-shadow: none;
}

/* 整季合集卡片 */
.season_pack_card {
  border: 2px dashed var(--ink-black);
  border-radius: var(--radius-md);
  background: #ffffff;
  overflow: hidden;
  box-shadow: var(--shadow-comic-xs);
  transition: all var(--transition-fast);
}

.season_pack_card.is_expanded {
  border-style: solid;
  box-shadow: var(--shadow-comic-sm);
}

.pack_header_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 18px;
  background: var(--paper-card);
  cursor: pointer;
  user-select: none;
}

.pack_header_row:hover {
  background: var(--paper-card-hover);
}

.pack_title_left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.pack_icon_wrap {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-xs);
  background: #fef3c7;
  border: 1px solid #b45309;
  color: #b45309;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex-shrink: 0;
}

.pack_title_text {
  font-size: 14px;
  font-weight: 900;
  color: var(--ink-black);
}

.pack_badge {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
  background: #d97706;
  color: #ffffff;
}

.pack_loading_tag {
  font-size: 12px;
  color: var(--ink-dim);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.pack_toggle_btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: var(--radius-xs);
  border: var(--border-ink-thin);
  background: #ffffff;
  color: var(--ink-black);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.toggle_chevron {
  font-size: 12px;
  transition: transform var(--transition-normal);
}

.toggle_chevron.is_open {
  transform: rotate(180deg);
}

.pack_body_panel {
  padding: 16px;
  background: var(--paper-warm);
  border-top: 1.5px solid var(--ink-black);
}

/* 分集列表区 */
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

.section_head_tip {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-dim);
}

/* 分集流式卡片 */
.episodes_cards_flow {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.episode_flow_card {
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  background: #ffffff;
  overflow: hidden;
  box-shadow: var(--shadow-comic-xs);
  transition: all var(--transition-fast);
}

.episode_flow_card:hover {
  box-shadow: var(--shadow-comic-sm);
}

.episode_flow_card.is_open {
  box-shadow: var(--shadow-comic-sm);
  border-color: var(--ink-black);
}

.ep_card_header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  cursor: pointer;
  user-select: none;
  background: #ffffff;
  transition: background var(--transition-fast);
}

.ep_card_header:hover {
  background: var(--paper-card-hover);
}

.ep_still_box {
  position: relative;
  width: 150px;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-xs);
  overflow: hidden;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 10px 10px;
  border: var(--border-ink-thin);
  flex-shrink: 0;
}

.ep_still_img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  z-index: 1;
}

.ep_still_fallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 10px 10px;
  color: var(--ink-medium);
  z-index: 0;
}

.ep_fallback_stamp {
  display: flex;
  align-items: center;
  gap: 5px;
}

.ep_fallback_icon {
  font-size: 18px;
  opacity: 0.65;
  color: var(--ink-dark);
}

.ep_fallback_label {
  font-size: 11px;
  font-weight: 800;
  color: var(--ink-dim);
  letter-spacing: 0.08em;
}

.ep_still_badge {
  position: absolute;
  bottom: 4px;
  left: 4px;
  background: rgba(37, 40, 48, 0.88);
  color: #ffffff;
  font-size: 11px;
  font-weight: 900;
  padding: 1px 6px;
  border-radius: 3px;
  letter-spacing: 0.05em;
  z-index: 2;
}

.ep_info_box {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ep_title_row {
  margin: 0;
}

.ep_title {
  margin: 0;
  font-size: 15px;
  font-weight: 900;
  color: var(--ink-black);
  display: flex;
  align-items: center;
  gap: 6px;
}

.ep_num_text {
  color: var(--ink-black);
}

.ep_name_text {
  color: var(--ink-dark);
  font-weight: 800;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ep_meta_row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-dim);
}

.meta_dot {
  color: var(--line-light);
}

.ep_rating {
  color: #d97706;
}

.ep_overview_snippet {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-medium);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ep_action_box {
  flex-shrink: 0;
}

.ep_toggle_btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: var(--radius-sm);
  border: var(--border-ink-thick);
  background: var(--paper-warm);
  color: var(--ink-black);
  font-size: 13px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: var(--shadow-comic-xs);
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    box-shadow 180ms ease;
}

.ep_toggle_btn:hover {
  background: #ffffff;
  box-shadow: var(--shadow-comic-sm);
}

/* 分集展开种子区 */
.ep_torrents_panel {
  padding: 16px;
  background: var(--paper-warm);
  border-top: 1.5px solid var(--ink-black);
}

/* 种子流列表 (垂直排列，单条宽幅自适应) */
.torrents_flow_list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 内部加载与空状态 */
.panel_loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 28px 16px;
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-dark);
}

.panel_empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px 16px;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-dim);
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
