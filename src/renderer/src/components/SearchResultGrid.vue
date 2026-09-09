<template>
  <div class="search_grid_container">
    <!-- 加载中骨架屏 -->
    <div v-if="loading && !items.length" class="search_grid skeleton_grid">
      <div v-for="n in 12" :key="n" class="skeleton_card">
        <div class="skeleton_poster" />
        <div class="skeleton_meta">
          <div class="skeleton_line title" />
          <div class="skeleton_line subtitle" />
        </div>
      </div>
    </div>

    <!-- 空状态：复古胶片档案空状态 -->
    <div v-else-if="!items.length" class="empty_state magnet_box">
      <div class="empty_tape">NO REELS FOUND / 留白档案</div>
      <div class="empty_icon_box">
        <icon-film />
      </div>
      <div class="empty_title">未能找到相关胶卷资源</div>
      <div class="empty_desc">
        {{
          emptyText ||
          "尝试更换更通用的影片译名，或在上方调整类型与清晰度筛选条件。"
        }}
      </div>
      <div class="empty_actions">
        <a-button
          type="primary"
          size="medium"
          class="empty_btn"
          @click="$emit('reset')"
        >
          <template #icon><icon-refresh /></template>
          重置筛选并探索热门
        </a-button>
      </div>
    </div>

    <!-- 正常海报网格 -->
    <div v-else class="search_grid">
      <div
        v-for="item in items"
        :key="cardKey(item)"
        class="search_card"
        tabindex="0"
        role="button"
        @click="$emit('select', item)"
        @keydown.enter.prevent="$emit('select', item)"
      >
        <!-- 海报区域 -->
        <div class="search_card_poster">
          <img
            v-if="item.posterUrl"
            :src="item.posterUrl"
            :alt="item.title"
            referrerpolicy="no-referrer"
            loading="lazy"
            @error="onImageError"
          />
          <div v-else class="poster_fallback">
            <icon-film class="fallback_icon" />
            <span class="fallback_char">{{ posterLetter(item.title) }}</span>
          </div>

          <!-- 悬停快捷蒙层 -->
          <div class="poster_overlay">
            <div class="poster_play_pill">
              <icon-play-circle-fill class="play_pill_icon" />
              <span>选源播放</span>
            </div>
          </div>

          <!-- 左上角类型徽章 -->
          <span class="card_type_badge" :class="item.contentType">
            {{ item.contentType === "show" ? "剧集" : "电影" }}
          </span>

          <!-- 右上角评分胶囊 -->
          <span v-if="displayRating(item)" class="card_rating_badge">
            <icon-star-fill class="rating_star" />
            <span>{{ displayRating(item) }}</span>
          </span>

          <!-- 底部做种活跃标识 (如果有) -->
          <span v-if="item.maxSeeders" class="card_seeders_badge">
            ↑ {{ item.maxSeeders }} 做种
          </span>
        </div>

        <!-- 文本描述区域 -->
        <div class="search_card_meta">
          <div class="search_card_title" :title="item.title">
            {{ item.title }}
          </div>
          <div class="search_card_sub">
            <span class="card_year">{{ item.year || "年代未知" }}</span>
            <span
              v-if="subText(item)"
              class="card_genre"
              :title="subText(item)"
            >
              {{ subText(item) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  items: {
    type: Array,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: false,
  },
  emptyText: {
    type: String,
    default: "",
  },
});

defineEmits(["select", "reset"]);

function cardKey(item) {
  return `${item.contentType || "movie"}-${item.id || item.tmdbId || item.title}`;
}

function posterLetter(title = "") {
  const text = String(title).trim();
  return text ? text.slice(0, 1).toUpperCase() : "M";
}

function displayRating(item) {
  const rate = item.rating || item.ratingTmdb || item.ratingImdb;
  if (!rate) {
    return "";
  }
  const n = Number(rate);
  return Number.isFinite(n) && n > 0 ? n.toFixed(1) : "";
}

function subText(item) {
  if (Array.isArray(item.genres) && item.genres.length) {
    return item.genres.slice(0, 2).join(" / ");
  }
  if (item.titleOriginal && item.titleOriginal !== item.title) {
    return item.titleOriginal;
  }
  return "";
}

function onImageError(e) {
  e.target.style.display = "none";
}
</script>

<style scoped>
.search_grid_container {
  width: 100%;
}

/* 海报网格布局 */
.search_grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(154px, 1fr));
  gap: 16px;
}

/* 海报卡片本体 */
.search_card {
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic-sm);
  overflow: hidden;
  cursor: pointer;
  outline: none;
  transition:
    transform var(--anim-pop-duration) var(--ease-pop),
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    border-color var(--transition-fast);
  position: relative;
}

.search_card:hover,
.search_card:focus-visible {
  /* transform: translateY(-4px); */
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic-hover);
}

.search_card:active {
  /* transform: translateY(-1px); */
  box-shadow: var(--shadow-comic-press);
}

/* 海报画框 */
.search_card_poster {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 3;
  background: var(--paper-elevated);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.search_card_poster img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.28s ease;
}

.search_card:hover .search_card_poster img {
  transform: scale(1.05);
}

/* 占位图 */
.poster_fallback {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 12px 12px;
  color: var(--ink-medium);
}

.fallback_icon {
  font-size: 28px;
  opacity: 0.6;
}

.fallback_char {
  font-size: 22px;
  font-weight: 900;
  color: var(--ink-dark);
}

/* 悬停快捷蒙层 */
.poster_overlay {
  position: absolute;
  inset: 0;
  background: rgba(37, 40, 48, 0.45);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease;
  z-index: 3;
}

.search_card:hover .poster_overlay {
  opacity: 1;
}

.poster_play_pill {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #ffffff;
  color: var(--ink-black);
  border: 1.5px solid var(--ink-black);
  box-shadow: var(--shadow-comic-sm);
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.04em;
  transform: scale(0.9);
  transition: transform var(--anim-pop-duration) var(--ease-pop);
}

.search_card:hover .poster_play_pill {
  transform: scale(1);
}

.play_pill_icon {
  font-size: 14px;
}

/* 左上角类型徽章 */
.card_type_badge {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  font-size: 10.5px;
  font-weight: 900;
  padding: 2px 7px;
  border-radius: var(--radius-sm);
  background: var(--ink-black);
  color: #ffffff;
  border: 1px solid var(--ink-black);
  box-shadow: var(--shadow-comic-xs);
  letter-spacing: 0.04em;
}

.card_type_badge.show {
  background: #ffffff;
  color: var(--ink-black);
}

/* 右上角评分胶囊 */
.card_rating_badge {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 900;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  background: #ffffff;
  color: var(--ink-black);
  border: 1px solid var(--ink-black);
  box-shadow: var(--shadow-comic-xs);
}

.rating_star {
  font-size: 11px;
  color: #d97706;
}

/* 底部做种信息小标 */
.card_seeders_badge {
  position: absolute;
  bottom: 6px;
  right: 6px;
  z-index: 2;
  font-size: 10px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.92);
  color: var(--ink-black);
  border: 1px solid var(--ink-black);
}

/* 下方文本信息 */
.search_card_meta {
  padding: 10px 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: #ffffff;
}

.search_card_title {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--ink-black);
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 2.7em;
  word-break: break-all;
}

.search_card_sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink-medium);
}

.card_year {
  color: var(--ink-dark);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.card_genre {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
}

/* 骨架屏动画 */
.skeleton_grid {
  pointer-events: none;
}

.skeleton_card {
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic-sm);
  overflow: hidden;
}

.skeleton_poster {
  width: 100%;
  aspect-ratio: 2 / 3;
  background: var(--paper-warm);
  animation: pulse-paper 1.4s ease-in-out infinite;
}

.skeleton_meta {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skeleton_line {
  height: 12px;
  border-radius: 4px;
  background: var(--paper-warm);
  animation: pulse-paper 1.4s ease-in-out infinite;
}

.skeleton_line.title {
  width: 85%;
  height: 14px;
}

.skeleton_line.subtitle {
  width: 50%;
}

@keyframes pulse-paper {
  0%,
  100% {
    opacity: 0.6;
  }
  50% {
    opacity: 1;
  }
}
</style>
