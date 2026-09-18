<template>
  <div
    ref="cardRef"
    class="ticket_card"
    tabindex="0"
    role="button"
    @click="$emit('select', item)"
    @keydown.enter.prevent="$emit('select', item)"
  >
    <div class="ticket_head_strip">
      <div class="sprocket_holes" aria-hidden="true">
        <span class="sprocket" />
        <span class="sprocket" />
        <span class="sprocket" />
        <span class="sprocket" />
      </div>
      <span class="ticket_serial">№ {{ ticketSerial }}</span>
      <span class="ticket_type_tag" :class="item.contentType">
        {{ item.contentType === "show" ? "SERIES" : "MOVIE" }}
      </span>
    </div>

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
          <icon-video-camera class="fallback_icon" />
          <span class="fallback_char">{{ posterLetter(item.title) }}</span>
        </div>
        <span class="fallback_label">FILM REEL</span>
      </div>

      <div v-if="rating" class="ticket_rating_stamp">
        <span class="stamp_star">★</span>
        <span class="stamp_score">{{ rating }}</span>
      </div>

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

    <div class="ticket_tear_divider">
      <div class="tear_line" aria-hidden="true" />
      <div class="tear_label">
        <span class="scissors_icon">✂</span>
        <span>TEAR HERE</span>
      </div>
      <div class="tear_line" aria-hidden="true" />
    </div>

    <div class="ticket_stub_info">
      <div class="ticket_title" :title="item.title">
        {{ item.title }}
      </div>

      <div class="ticket_meta_line">
        <span class="ticket_year_badge">{{ item.year || "----" }}</span>
        <span v-if="genreText" class="ticket_genre_text" :title="genreText">
          {{ genreText }}
        </span>
      </div>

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
          <span class="seed_num">{{ seedersText }} 做种</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { displayRating, posterLetter } from "../helpers/mediaDisplay";
import { bindHoverLift } from "@renderer/utils/motion";

const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
});

defineEmits(["select"]);

const cardRef = ref(null);
let unbindHover = null;

onMounted(() => {
  unbindHover = bindHoverLift(cardRef.value, {
    y: -8,
    rotate: -2.8,
    scaleX: 0.98,
    scaleY: 1.04,
  });
});

onUnmounted(() => {
  unbindHover?.();
});

const rating = computed(() => displayRating(props.item));

const ticketSerial = computed(() => {
  const idStr = String(
    props.item.id ||
      props.item.contentId ||
      props.item.tmdbId ||
      props.item.year ||
      "0000",
  );
  const num = idStr.replace(/\D/g, "").slice(-4).padStart(4, "0");
  return num || "8821";
});

const genreText = computed(() => {
  if (Array.isArray(props.item.genres) && props.item.genres.length) {
    return props.item.genres.slice(0, 2).join(" / ");
  }
  if (
    props.item.titleOriginal &&
    props.item.titleOriginal !== props.item.title
  ) {
    return props.item.titleOriginal;
  }
  return "";
});

const seedersText = computed(() => {
  const n = Number(props.item.maxSeeders);
  if (!Number.isFinite(n) || n <= 0) {
    return "";
  }
  if (n >= 1000) {
    return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  }
  return String(n);
});

function onImageError(e) {
  e.target.style.display = "none";
}
</script>

<style scoped>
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
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    border-color var(--transition-fast);
}

.ticket_card:hover,
.ticket_card:focus-visible {
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic-hover);
}

.ticket_card:active {
  box-shadow: var(--shadow-comic-press);
}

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
  font-size: 10px;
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

.ticket_rating_stamp {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 6px;
  background: #fef3c7;
  color: #b45309;
  border: 1.5px dashed #b45309;
  border-radius: var(--radius-sm);
  transform: rotate(6deg);
  box-shadow: 1px 1px 0 rgba(180, 83, 9, 0.28);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-weight: 900;
  font-size: 11px;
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

.ticket_overlay {
  position: absolute;
  inset: 0;
  background: rgba(30, 33, 40, 0.42);
  backdrop-filter: blur(2px);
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
  box-shadow: 2.5px 2.5px 0 var(--ink-black);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  transform: rotate(-14deg) scale(0.75);
  transition: transform var(--anim-pop-duration) var(--ease-pop);
  padding: 3px;
  user-select: none;
}

.ticket_card:hover .admit_stamp {
  transform: rotate(-3deg) scale(1.06);
}

.admit_en {
  font-size: 8px;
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

.tear_line {
  flex: 1;
  height: 0;
  border-top: 2px dashed var(--ink-dim);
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
  font-size: 11px;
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
  gap: 2px;
  height: 13px;
  opacity: 0.5;
}

.ticket_barcode .bar {
  background: var(--ink-black);
  border-radius: 1px;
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
</style>
