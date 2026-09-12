<template>
  <header class="tc_hero_section">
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
      <button
        type="button"
        class="hero_poster_box"
        :class="{ is_zh_filter_on: chineseFilterOn }"
        :aria-pressed="chineseFilterOn ? 'true' : 'false'"
        :aria-label="
          chineseFilterOn
            ? '关闭有中文筛选，显示全部磁力'
            : '开启有中文筛选，仅显示中文字幕资源'
        "
        title="点击海报切换「有中文」筛选"
        @click="$emit('toggle-chinese-filter')"
      >
        <div class="hero_poster_fallback">
          <div class="fallback_stamp">
            <icon-film class="fallback_icon" />
            <span class="fallback_char">{{ posterLetter(item.title) }}</span>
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
        <span
          class="zh_seal_stamp"
          :class="{ is_on: chineseFilterOn }"
          aria-hidden="true"
        >
          <span class="zh_seal_ring">
            <span class="zh_seal_text">有中文</span>
          </span>
        </span>
        <span class="zh_seal_hint" aria-hidden="true">点此筛选中字</span>
      </button>

      <div class="hero_details_box">
        <div class="hero_title_row">
          <h1 class="hero_title">
            {{ item.title }}
            <span v-if="item.year" class="hero_year">({{ item.year }})</span>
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
          <span v-if="seasonCount" class="meta_pill season_stat_pill">
            共 {{ seasonCount }} 季
          </span>
          <span
            v-for="genre in genreList"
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
</template>

<script setup>
import { computed } from "vue";
import { displayRating, posterLetter } from "../helpers/mediaDisplay";

const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
  seasonCount: {
    type: Number,
    default: 0,
  },
  missingMagnets: {
    type: Boolean,
    default: false,
  },
  chineseFilterOn: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["toggle-chinese-filter"]);

const heroBackdropUrl = computed(
  () =>
    props.item?.backdropUrl ||
    props.item?.backdrop ||
    props.item?.posterUrl ||
    "",
);

const genreList = computed(() => {
  if (Array.isArray(props.item?.genres) && props.item.genres.length) {
    return props.item.genres.slice(0, 5);
  }
  return [];
});

function onImageError(e) {
  e.target.style.display = "none";
}
</script>

<style scoped>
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

.tc_container {
  max-width: 1040px;
  margin: 0 auto;
  padding: 0 24px;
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
  padding: 0;
  margin: 0;
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  font: inherit;
  color: inherit;
  text-align: left;
  transition:
    transform 160ms var(--ease-rubber),
    box-shadow 160ms ease;
}

.hero_poster_box:hover {
  transform: translate(-1px, -1px);
  box-shadow: 5px 5px 0 var(--ink-black);
}

.hero_poster_box:focus-visible {
  outline: 3px solid #dc2626;
  outline-offset: 3px;
}

.hero_poster_box.is_zh_filter_on {
  box-shadow: var(--shadow-comic);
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
  z-index: 3;
  background: #eab308;
  color: #000000;
  font-size: 11px;
  font-weight: 900;
  padding: 2px 7px;
  border-radius: var(--radius-xs);
  border: 1px solid var(--ink-black);
  box-shadow: 1px 1px 0 var(--ink-black);
}

/* 复古圆形墨印：海报右上角，点击切换「有中文」筛选 */
.zh_seal_stamp {
  position: absolute;
  top: 8px;
  right: 8px;
  bottom: auto;
  z-index: 4;
  width: 68px;
  height: 68px;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  opacity: 0;
  transform: rotate(12deg) scale(0.55);
  transition:
    opacity 180ms ease,
    transform var(--transition-rubber);
}

.zh_seal_stamp.is_on {
  opacity: 1;
  transform: rotate(8deg) scale(1);
}

.zh_seal_ring {
  width: 62px;
  height: 62px;
  border-radius: var(--radius-full);
  border: 2.5px solid var(--ink-black);
  background:
    radial-gradient(
      circle at 32% 28%,
      rgba(246, 244, 238, 0.55),
      transparent 58%
    ),
    rgba(220, 38, 38, 0.14);
  box-shadow:
    inset 0 0 0 2px rgba(185, 28, 28, 0.85),
    inset 0 0 0 4px rgba(246, 244, 238, 0.35),
    var(--shadow-comic-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  mix-blend-mode: multiply;
  filter: contrast(1.04) saturate(1.08);
}

.zh_seal_text {
  font-family: "Songti SC", "STSong", "Noto Serif SC", "SimSun", serif;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.18em;
  color: #9f1239;
  writing-mode: vertical-rl;
  text-orientation: upright;
  line-height: 1.15;
  user-select: none;
  text-shadow: 0 1px 0 rgba(246, 244, 238, 0.5);
}

.zh_seal_hint {
  position: absolute;
  left: 50%;
  bottom: 8px;
  z-index: 4;
  transform: translateX(-50%);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: #ffffff;
  background: rgba(37, 40, 48, 0.78);
  border: 1px solid var(--ink-black);
  border-radius: var(--radius-full);
  padding: 2px 8px;
  opacity: 0;
  pointer-events: none;
  white-space: nowrap;
  box-shadow: var(--shadow-comic-xs);
  transition: opacity 160ms ease;
}

.hero_poster_box:hover .zh_seal_hint,
.hero_poster_box:focus-visible .zh_seal_hint {
  opacity: 1;
}

.hero_poster_box.is_zh_filter_on .zh_seal_hint {
  opacity: 0;
}

.hero_poster_box.is_zh_filter_on {
  box-shadow: var(--shadow-comic);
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
</style>
