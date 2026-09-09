<template>
  <div class="search_grid_container">
    <!-- 加载中骨架屏（对齐复古票根轮廓） -->
    <div v-if="loading && !items.length" class="search_grid skeleton_grid">
      <div v-for="n in 12" :key="n" class="skeleton_ticket">
        <div class="skeleton_ticket_head" />
        <div class="skeleton_poster" />
        <div class="skeleton_tear">
          <!-- <span class="skeleton_notch notch_left" /> -->
          <span class="skeleton_tear_line" />
          <!-- <span class="skeleton_notch notch_right" /> -->
        </div>
        <div class="skeleton_meta">
          <div class="skeleton_line title" />
          <div class="skeleton_line subtitle" />
          <div class="skeleton_line barcode" />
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

    <!-- 正常复古放映票根网格 (Option B: Cinema Ticket Stub) -->
    <div v-else class="search_grid">
      <div
        v-for="item in items"
        :key="cardKey(item)"
        class="ticket_card"
        tabindex="0"
        role="button"
        @click="$emit('select', item)"
        @keydown.enter.prevent="$emit('select', item)"
      >
        <!-- 票头：胶片齿孔与票号 (Sprocket Strip & Serial) -->
        <div class="ticket_head_strip">
          <div class="sprocket_holes" aria-hidden="true">
            <span class="sprocket" />
            <span class="sprocket" />
            <span class="sprocket" />
            <span class="sprocket" />
          </div>
          <span class="ticket_serial">№ {{ ticketSerial(item) }}</span>
          <span class="ticket_type_tag" :class="item.contentType">
            {{ item.contentType === "show" ? "SERIES" : "MOVIE" }}
          </span>
        </div>

        <!-- 票面海报画框 (Poster Frame) -->
        <div class="ticket_poster_frame">
          <img
            v-if="item.posterUrl"
            :src="item.posterUrl"
            :alt="item.title"
            class="poster_image"
            referrerpolicy="no-referrer"
            loading="lazy"
            @error="onImageError"
          />
          <div v-else class="poster_fallback">
            <div class="fallback_stamp">
              <icon-film class="fallback_icon" />
              <span class="fallback_char">{{ posterLetter(item.title) }}</span>
            </div>
            <span class="fallback_label">FILM REEL</span>
          </div>

          <!-- 斜角复古评分印章 (Rubber Stamp) -->
          <div v-if="displayRating(item)" class="ticket_rating_stamp">
            <span class="stamp_star">★</span>
            <span class="stamp_score">{{ displayRating(item) }}</span>
          </div>

          <!-- 悬停检票入场印章 (ADMIT ONE Rubber Seal) -->
          <div class="ticket_overlay">
            <div class="admit_stamp">
              <span class="admit_en">ADMIT ONE</span>
              <div class="admit_action">
                <icon-play-circle-fill class="admit_icon" />
                <span>磁力详情</span>
              </div>
              <span class="admit_sub">CINEMA PASS</span>
            </div>
          </div>
        </div>

        <!-- 票根撕缝撕口：经典左右咬痕与打孔虚线 (Tear Notches & Perforation) -->
        <div class="ticket_tear_divider">
          <!-- <div class="tear_notch notch_left" aria-hidden="true" /> -->
          <div class="tear_line" aria-hidden="true" />
          <div class="tear_label">
            <span class="scissors_icon">✂</span>
            <span>TEAR HERE</span>
          </div>
          <div class="tear_line" aria-hidden="true" />
          <!-- <div class="tear_notch notch_right" aria-hidden="true" /> -->
        </div>

        <!-- 票根下联：片名、年代与票据存根 (Stub Body) -->
        <div class="ticket_stub_info">
          <div class="ticket_title" :title="item.title">
            {{ item.title }}
          </div>

          <div class="ticket_meta_line">
            <span class="ticket_year_badge">{{ item.year || "----" }}</span>
            <span
              v-if="subText(item)"
              class="ticket_genre_text"
              :title="subText(item)"
            >
              {{ subText(item) }}
            </span>
          </div>

          <!-- 票底防伪条形码与做种活跃度 (Barcode & Seeds) -->
          <div class="ticket_barcode_row">
            <div class="ticket_barcode" aria-hidden="true">
              <span class="bar b1" />
              <span class="bar b3" />
              <span class="bar b1" />
              <span class="bar b2" />
              <span class="bar b1" />
              <span class="bar b4" />
              <span class="bar b2" />
              <span class="bar b1" />
              <span class="bar b3" />
              <span class="bar b2" />
              <span class="bar b1" />
              <span class="bar b2" />
            </div>

            <div v-if="item.maxSeeders" class="ticket_seed_badge">
              <span class="seed_dot" />
              <span class="seed_num"
                >{{ formatSeeders(item.maxSeeders) }} 做种</span
              >
            </div>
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

function ticketSerial(item) {
  const idStr = String(item.id || item.tmdbId || item.year || "0000");
  const num = idStr.replace(/\D/g, "").slice(-4).padStart(4, "0");
  return num || "8821";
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

function formatSeeders(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n <= 0) {
    return "";
  }
  if (n >= 1000) {
    return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  }
  return String(n);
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

/* 票根网格布局 */
.search_grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 18px 16px;
}

/* 复古放映票根卡片本体 (Vintage Cinema Ticket Card) */
.ticket_card {
  display: flex;
  flex-direction: column;
  background: #fdfcf9;
  border: var(--border-ink);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic-sm);
  position: relative;
  overflow: hidden;
  cursor: pointer;
  outline: none;
  transition:
    transform var(--anim-pop-duration) var(--ease-pop),
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    border-color var(--transition-fast);
}

.ticket_card:hover,
.ticket_card:focus-visible {
  /* transform: translateY(-5px) rotate(-0.5deg); */
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic-hover);
}

.ticket_card:active {
  transform: translateY(-1px) rotate(0deg);
  box-shadow: var(--shadow-comic-press);
}

/* 顶部票头：胶片齿孔与存根号 */
.ticket_head_strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 8px 4px;
  background: var(--paper-warm);
  border-bottom: 1px solid rgba(37, 40, 48, 0.12);
  user-select: none;
}

.sprocket_holes {
  display: flex;
  gap: 3px;
  align-items: center;
}

.sprocket {
  width: 5px;
  height: 6px;
  background: var(--ink-black);
  opacity: 0.2;
  border-radius: 1px;
}

.ticket_serial {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 800;
  color: var(--ink-medium);
  letter-spacing: 0.05em;
}

.ticket_type_tag {
  font-size: 9.5px;
  font-weight: 900;
  letter-spacing: 0.04em;
  padding: 1px 5px;
  border-radius: var(--radius-sm);
  background: var(--ink-black);
  color: #ffffff;
  line-height: 1.2;
}

.ticket_type_tag.show {
  background: var(--ink-dark);
}

/* 票面海报画框 */
.ticket_poster_frame {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 2.85;
  background: var(--paper-elevated);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.poster_image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.35s var(--ease-mechanical);
}

.ticket_card:hover .poster_image {
  transform: scale(1.04);
}

/* 缺省海报占位 */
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

/* 斜角复古评分印章 (Rubber Stamp) */
.ticket_rating_stamp {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1.5px 6px;
  background: #fef3c7;
  color: #b45309;
  border: 1.5px dashed #b45309;
  border-radius: var(--radius-sm);
  transform: rotate(6deg);
  box-shadow: 1px 1px 0 rgba(180, 83, 9, 0.28);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-weight: 900;
  font-size: 10.5px;
  transition: transform var(--transition-fast);
}

.ticket_card:hover .ticket_rating_stamp {
  transform: rotate(0deg) scale(1.04);
}

.stamp_star {
  font-size: 10px;
}

.stamp_score {
  line-height: 1;
}

/* 悬停检票放映印章蒙层 */
.ticket_overlay {
  position: absolute;
  inset: 0;
  background: rgba(30, 33, 40, 0.42);
  backdrop-filter: blur(1.5px);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease;
  z-index: 3;
}

.ticket_card:hover .ticket_overlay {
  opacity: 1;
}

.admit_stamp {
  width: 94px;
  height: 60px;
  border: 2px solid var(--ink-black);
  border-radius: var(--radius-lg);
  background: #ffffff;
  color: var(--ink-black);
  box-shadow: 2px 2px 0 var(--ink-black);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  transform: rotate(-9deg) scale(0.85);
  transition: transform var(--anim-pop-duration) var(--ease-pop);
  padding: 3px;
  user-select: none;
}

.ticket_card:hover .admit_stamp {
  transform: rotate(-4deg) scale(1);
}

.admit_en {
  font-size: 7.5px;
  font-weight: 900;
  letter-spacing: 0.12em;
  color: var(--ink-medium);
  line-height: 1;
}

.admit_action {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 900;
  color: var(--ink-black);
  margin: 1px 0;
}

.admit_icon {
  font-size: 13px;
}

.admit_sub {
  font-size: 7px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: var(--ink-dim);
  line-height: 1;
}

/* 票根撕缝撕口：经典打孔咬痕与打孔虚线 */
.ticket_tear_divider {
  position: relative;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #fdfcf9;
  padding: 5px 10px 0;
  user-select: none;
}

.tear_notch {
  position: absolute;
  top: 50%;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: var(--bg-deep);
  border: 1.5px solid var(--ink-black);
  z-index: 2;
}

.tear_notch.notch_left {
  left: -9px;
  transform: translateY(-50%);
}

.tear_notch.notch_right {
  right: -9px;
  transform: translateY(-50%);
}

.tear_line {
  flex: 1;
  height: 0;
  border-top: 1.5px dashed var(--ink-dim);
  opacity: 0.45;
}

.tear_label {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 0 5px;
  font-size: 8px;
  font-weight: 900;
  color: var(--ink-dim);
  letter-spacing: 0.08em;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.scissors_icon {
  font-size: 9px;
  transform: rotate(90deg);
  display: inline-block;
}

/* 票根存根信息 */
.ticket_stub_info {
  padding: 5px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  background: #fdfcf9;
}

.ticket_title {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-black);
  /* line-height: 1.35; */
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-bottom: 5px;
  word-break: break-all;
  transition: color var(--transition-fast);
}

.ticket_card:hover .ticket_title {
  color: var(--ink-dark);
}

.ticket_meta_line {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow: hidden;
}

.ticket_year_badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 900;
  padding: 1px 5px;
  background: var(--paper-warm);
  border: 1px solid var(--ink-faint);
  border-radius: var(--radius-sm);
  color: var(--ink-dark);
  flex-shrink: 0;
}

.ticket_genre_text {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-medium);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

/* 底部防伪条形码与做种信息 */
.ticket_barcode_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 5px;
  border-top: 1px dotted var(--ink-faint);
  margin-top: 2px;
}

.ticket_barcode {
  display: flex;
  align-items: stretch;
  gap: 1.5px;
  height: 13px;
  opacity: 0.5;
}

.ticket_barcode .bar {
  background: var(--ink-black);
  border-radius: 0.5px;
}

.ticket_barcode .b1 {
  width: 1px;
}

.ticket_barcode .b2 {
  width: 2px;
}

.ticket_barcode .b3 {
  width: 3px;
}

.ticket_barcode .b4 {
  width: 4px;
}

.ticket_seed_badge {
  display: flex;
  align-items: center;
  gap: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 800;
  color: var(--ink-dark);
  flex-shrink: 0;
}

.seed_dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 4px #10b981;
}

/* 票根骨架屏 */
.skeleton_grid {
  pointer-events: none;
}

.skeleton_ticket {
  display: flex;
  flex-direction: column;
  background: #fdfcf9;
  border: var(--border-ink);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic-sm);
  overflow: hidden;
}

.skeleton_ticket_head {
  height: 22px;
  background: var(--paper-warm);
  animation: pulse-paper 1.4s ease-in-out infinite;
}

.skeleton_poster {
  width: 100%;
  aspect-ratio: 2 / 2.85;
  background: var(--paper-elevated);
  animation: pulse-paper 1.4s ease-in-out infinite;
}

.skeleton_tear {
  position: relative;
  height: 16px;
  background: #fdfcf9;
  display: flex;
  align-items: center;
  padding: 0 10px;
}

.skeleton_notch {
  position: absolute;
  top: 50%;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--bg-deep);
  border: 1.5px solid var(--ink-black);
}

.skeleton_notch.notch_left {
  left: -8px;
  transform: translateY(-50%);
}

.skeleton_notch.notch_right {
  right: -8px;
  transform: translateY(-50%);
}

.skeleton_tear_line {
  flex: 1;
  border-top: 1.5px dashed var(--ink-faint);
}

.skeleton_meta {
  padding: 8px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.skeleton_line {
  height: 11px;
  border-radius: 3px;
  background: var(--paper-warm);
  animation: pulse-paper 1.4s ease-in-out infinite;
}

.skeleton_line.title {
  width: 85%;
  height: 13px;
}

.skeleton_line.subtitle {
  width: 50%;
}

.skeleton_line.barcode {
  width: 40%;
  height: 10px;
  margin-top: 2px;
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
