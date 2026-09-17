<template>
  <div
    class="video_hud"
    :class="{
      is_active: hudVisible && !buffering && !failed,
      is_paused: isHudPausedPermanent && !buffering && !failed,
    }"
    @click.stop="$emit('click')"
  >
    <div class="video_hud_halo" />
    <div class="video_hud_icon_wrap">
      <component
        :is="hudIcon"
        class="video_hud_icon"
        :class="{
          is_play_icon: hudText === '播放',
        }"
      />
    </div>
    <div class="video_hud_text">{{ hudText }}</div>
  </div>
</template>

<script setup>
defineProps({
  hudVisible: {
    type: Boolean,
    default: false,
  },
  isHudPausedPermanent: {
    type: Boolean,
    default: false,
  },
  buffering: {
    type: Boolean,
    default: false,
  },
  failed: {
    type: Boolean,
    default: false,
  },
  hudIcon: {
    type: [Object, Function],
    default: null,
  },
  hudText: {
    type: String,
    default: "",
  },
});

defineEmits(["click"]);
</script>

<style scoped>
.video_hud {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) scale(0.85);
  z-index: 20;
  box-sizing: border-box;
  width: 110px;
  height: 110px;
  min-width: 110px;
  max-width: 110px;
  padding: 12px 10px;
  background: #ffffff;
  justify-content: center;
  border: var(--border-ink-thick);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-comic-lg);
  color: var(--ink-black);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
  overflow: hidden;
  transition:
    opacity 140ms ease,
    transform 180ms var(--ease-rubber),
    visibility 140ms ease;
}

.video_hud.is_active {
  opacity: 1;
  visibility: visible;
  transform: translate(-50%, -50%) scale(1);
}

.video_hud.is_paused {
  pointer-events: auto;
  cursor: pointer;
  user-select: none;
}

.video_hud.is_paused:hover {
  box-shadow: 6px 6px 0 var(--shadow-color);
}

.video_hud.is_paused:active {
  box-shadow: var(--shadow-comic-sm);
}

.video_hud_icon_wrap {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--ink-black);
  color: #ffffff;
  border: 1.5px solid var(--ink-black);
  box-shadow: var(--shadow-comic-xs);
  position: relative;
  z-index: 1;
}

.video_hud_icon {
  font-size: 24px;
  width: 24px;
  height: 24px;
  display: block;
  color: #ffffff;
}

.video_hud_icon.is_play_icon,
.video_hud_icon.arco-icon-play-arrow {
  transform: translateX(2px);
}

.video_hud_text {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--ink-black);
  position: relative;
  z-index: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
</style>
