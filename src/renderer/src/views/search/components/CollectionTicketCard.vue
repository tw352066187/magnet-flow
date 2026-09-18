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
      <span class="ticket_type_tag">COLLECTION</span>
    </div>

    <div class="ticket_poster_frame">
      <img
        v-if="item.posterUrl"
        :src="item.posterUrl"
        :alt="item.name"
        class="poster_image"
        referrerpolicy="no-referrer"
        loading="lazy"
        @error="onImageError"
      />
      <div v-else class="poster_fallback">
        <div class="fallback_stamp">
          <icon-video-camera class="fallback_icon" />
          <span class="fallback_char">{{ posterLetter(item.name) }}</span>
        </div>
        <span class="fallback_label">SAGA REEL</span>
      </div>

      <div class="ticket_overlay">
        <div class="admit_stamp">
          <span class="admit_en">SERIES SET</span>
          <div class="admit_action">
            <icon-folder class="admit_icon" />
            <span>打开合集</span>
          </div>
          <span class="admit_sub">COLLECTION</span>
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
      <div class="ticket_title" :title="item.name">
        {{ item.name }}
      </div>
      <div class="ticket_meta_line">
        <span class="ticket_year_badge">{{ partLabel }}</span>
        <span v-if="seedersText" class="ticket_seed_badge">
          <span class="seed_dot" />
          <span class="seed_num">{{ seedersText }} 做种</span>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { posterLetter } from "../helpers/mediaDisplay";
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

const ticketSerial = computed(() => {
  const idStr = String(props.item.id || props.item.tmdbId || "0000");
  return idStr.replace(/\D/g, "").slice(-4).padStart(4, "0") || "2305";
});

const partLabel = computed(() => {
  const count = Number(props.item.movieCount || props.item.partCount) || 0;
  return count > 0 ? `${count} 部电影` : "系列合集";
});

const seedersText = computed(() => {
  const n = Number(props.item.totalSeeders);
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
  background: var(--paper-elevated);
  color: var(--ink-black);
  border: 1px solid var(--ink-black);
  line-height: 1.2;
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

.ticket_overlay {
  position: absolute;
  inset: 0;
  background: rgba(30, 33, 40, 0.42);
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
  padding: 3px;
  user-select: none;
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
}

.ticket_meta_line {
  display: flex;
  align-items: center;
  justify-content: space-between;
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
