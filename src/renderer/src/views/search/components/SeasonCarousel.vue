<template>
  <div class="seasons_carousel_wrapper">
    <transition name="fade_nav">
      <div v-show="canScrollLeft" class="carousel_nav_edge nav_edge_left">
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
    >
      <div class="seasons_poster_track">
        <button
          v-for="season in seasons"
          :key="season.season"
          type="button"
          class="season_poster_card"
          :class="{
            is_active: selectedSeason === season.season,
            has_poster: Boolean(seasonPoster(season)),
          }"
          @click="$emit('select', season.season)"
        >
          <div class="season_poster_img_box">
            <div class="season_poster_fallback">
              <div class="fallback_stamp">
                <icon-video-camera class="fallback_icon" />
                <span class="fallback_char">{{ seasonShortCode(season) }}</span>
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
            <div v-if="seasonPoster(season)" class="season_poster_overlay" />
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
              <div v-if="seasonCountText(season)" class="season_caption_count">
                {{ seasonCountText(season) }}
              </div>
            </div>
          </div>
        </button>
      </div>
    </div>

    <transition name="fade_nav">
      <div v-show="canScrollRight" class="carousel_nav_edge nav_edge_right">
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
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { slideRowIn } from "@renderer/utils/motion";

const props = defineProps({
  seasons: {
    type: Array,
    default: () => [],
  },
  selectedSeason: {
    type: [Number, String],
    default: null,
  },
  fallbackPoster: {
    type: String,
    default: "",
  },
});

defineEmits(["select"]);

const seasonsTrackRef = ref(null);
const canScrollLeft = ref(false);
const canScrollRight = ref(false);
let seasonsResizeObserver = null;
const playedSeasonEnter = ref(false);

function updateScrollButtonsState() {
  const el = seasonsTrackRef.value;
  if (!el) {
    canScrollLeft.value = false;
    canScrollRight.value = false;
    return;
  }
  const { scrollLeft, scrollWidth, clientWidth } = el;
  canScrollLeft.value = scrollLeft > 2;
  canScrollRight.value = scrollLeft + clientWidth < scrollWidth - 2;
}

function onSeasonsScroll() {
  updateScrollButtonsState();
}

function scrollSeasons(direction) {
  const el = seasonsTrackRef.value;
  if (!el) return;
  const scrollAmount = Math.max(el.clientWidth * 0.8, 200);
  el.scrollBy({
    left: direction * scrollAmount,
    behavior: "smooth",
  });
}

function scrollActiveSeasonIntoView(behavior = "smooth") {
  const el = seasonsTrackRef.value;
  if (!el) return;
  const activeCard = el.querySelector(".season_poster_card.is_active");
  if (activeCard) {
    activeCard.scrollIntoView({
      behavior,
      block: "nearest",
      inline: "center",
    });
  }
  updateScrollButtonsState();
}

function scrollToActiveSeason() {
  nextTick(() => scrollActiveSeasonIntoView("smooth"));
}

function seasonPoster(season) {
  return season.posterUrl || props.fallbackPoster || "";
}

function seasonShortCode(season) {
  const num = Number(season.season);
  if (num === 0) {
    return "SP";
  }
  return `S${num}`;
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

watch(
  () => props.selectedSeason,
  (val, oldVal) => {
    // 初次选中由 seasons 到达分支 instant 定位，这里只处理用户切季
    if (val == null || oldVal == null) {
      return;
    }
    scrollToActiveSeason();
  },
);

// 季数据多为异步后到：首次到达时播一次横向滑入，之后切季不再重播
watch(
  () => props.seasons.length,
  async (len) => {
    if (!len || playedSeasonEnter.value) {
      return;
    }
    playedSeasonEnter.value = true;
    await nextTick();
    // 先把高亮季 instant 定位进可视区，再播滑入（顺序不能反，否则滚动会按变换后的位置算偏）
    scrollActiveSeasonIntoView("auto");
    slideRowIn(seasonsTrackRef.value?.querySelectorAll(".season_poster_card"), {
      stagger: 0.06,
    });
  },
  { immediate: true },
);
</script>

<style scoped>
.seasons_carousel_wrapper {
  position: relative;
  width: 100%;
  margin-bottom: 4px;
}

.seasons_poster_section {
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  -ms-overflow-style: none;
  padding-bottom: 4px;
}

.seasons_poster_section::-webkit-scrollbar {
  display: none;
}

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
  box-shadow: var(--comic-btn-press-shadow);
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
  /* 顶部防高亮 outline 被 overflow-y 裁剪；左侧防首卡描边被裁；右侧不靠 padding（内层 padding 撑不出滚动区），靠末卡 margin */
  padding: 4px 0 8px 8px;
}

/* 末卡右外边距：outline（2px+1px 偏移）与硬阴影（3.5px）不计入滚动宽度，用实体 margin 撑出可视边距，滑到头也不裁 */
.season_poster_card:last-child {
  margin-right: 8px;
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
  outline: none;
}

/* 高亮环内嵌：外圈 outline 不占滚动空间，滑到头必被裁；
   改用伪元素双环（纸白隔离线 + 墨线）盖在海报上层，质感一致且永不被裁 */
.season_poster_card.is_active::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 4;
  border-radius: inherit;
  box-shadow:
    inset 0 0 0 1px #fdfcf9,
    inset 0 0 0 3px var(--ink-black);
  pointer-events: none;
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
</style>
