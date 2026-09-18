<template>
  <div ref="cardRef" class="video_overlay_center is_loading">
    <div class="glow_spinner_wrap">
      <div class="glow_spinner_ring" />
      <div class="glow_spinner_core">
        <icon-play-circle-fill class="glow_spinner_icon" />
      </div>
    </div>
    <div class="overlay_title_group">
      <div class="overlay_title">{{ label }}…</div>
    </div>
  </div>
</template>

<script setup>
import { nextTick, onMounted, ref } from "vue";
import { stampIn } from "@renderer/utils/motion";

defineProps({
  label: {
    type: String,
    default: "加载中",
  },
});

const cardRef = ref(null);

onMounted(async () => {
  await nextTick();
  stampIn(cardRef.value);
});
</script>

<style scoped>
.glow_spinner_wrap {
  position: relative;
  width: 54px;
  height: 54px;
  display: grid;
  place-items: center;
  margin-bottom: 2px;
}

.glow_spinner_ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 3.5px solid var(--paper-warm);
  border-top-color: var(--ink-black);
  border-right-color: var(--ink-black);
  animation: spinner_rotate 0.8s cubic-bezier(0.5, 0.1, 0.5, 0.9) infinite;
}

.glow_spinner_core {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--ink-black);
  color: #ffffff;
  display: grid;
  place-items: center;
  animation: spinner_pulse 1.6s ease-in-out infinite;
}

.glow_spinner_icon {
  font-size: 16px;
  color: #ffffff;
}

@keyframes spinner_rotate {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

@keyframes spinner_pulse {
  0%,
  100% {
    transform: scale(0.92);
  }
  50% {
    transform: scale(1.08);
  }
}

.video_overlay_center.is_loading {
  width: 200px;
  min-width: 200px;
  max-width: 200px;
  flex-shrink: 0;
  padding: 28px 20px 24px;
}

.overlay_title_group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.overlay_title {
  font-size: 16px;
  font-weight: 800;
  color: var(--ink-black);
  letter-spacing: 0;
  white-space: nowrap;
  line-height: 22px;
}
</style>
