<template>
  <div
    ref="hudRef"
    class="video_hud"
    :class="{
      is_paused: isHudPausedPermanent && !buffering && !failed,
    }"
    @click.stop="$emit('click')"
  >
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
import { onMounted, ref, watch } from "vue";
import { DUR, gsap, prefersReducedMotion } from "@renderer/utils/motion";

const props = defineProps({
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

const hudRef = ref(null);

function isActive() {
  return props.hudVisible && !props.buffering && !props.failed;
}

/** 仅播放 / 暂停使用橡皮管砸入动效，其余 HUD 提示静态显隐 */
function usePlayPauseMotion() {
  return props.hudText === "播放" || props.hudText === "暂停";
}

function showHud() {
  const el = hudRef.value;
  if (!el) {
    return;
  }
  if (!usePlayPauseMotion()) {
    gsap.set(el, {
      autoAlpha: 1,
      scale: 1,
      rotate: 0,
      xPercent: -50,
      yPercent: -50,
    });
    return;
  }
  if (prefersReducedMotion()) {
    gsap.to(el, {
      autoAlpha: 1,
      duration: DUR.fast,
      xPercent: -50,
      yPercent: -50,
    });
    return;
  }
  const tl = gsap.timeline();
  tl.fromTo(
    el,
    {
      autoAlpha: 0,
      scale: 1.6,
      rotate: -15,
      xPercent: -50,
      yPercent: -50,
    },
    {
      autoAlpha: 1,
      scale: 0.9,
      rotate: 2.5,
      duration: 0.22,
      ease: "power3.in",
      xPercent: -50,
      yPercent: -50,
    },
  )
    .to(el, {
      scale: 1.08,
      rotate: -1,
      duration: 0.14,
      ease: "power1.out",
      xPercent: -50,
      yPercent: -50,
    })
    .to(el, {
      scale: 1,
      rotate: 0,
      duration: 0.18,
      ease: "rubberJelly",
      xPercent: -50,
      yPercent: -50,
    });
}

function hideHud() {
  const el = hudRef.value;
  if (!el) {
    return;
  }
  if (!usePlayPauseMotion()) {
    gsap.to(el, {
      autoAlpha: 0,
      duration: DUR.fast,
      xPercent: -50,
      yPercent: -50,
    });
    return;
  }
  gsap.to(el, {
    autoAlpha: 0,
    scale: prefersReducedMotion() ? 1 : 0.6,
    rotate: prefersReducedMotion() ? 0 : 8,
    duration: 0.16,
    ease: "power2.in",
    xPercent: -50,
    yPercent: -50,
  });
}

onMounted(() => {
  gsap.set(hudRef.value, {
    autoAlpha: 0,
    scale: 0.85,
    xPercent: -50,
    yPercent: -50,
  });
  if (isActive()) {
    showHud();
  }
});

watch(isActive, (active) => {
  if (active) {
    showHud();
  } else {
    hideHud();
  }
});
</script>

<style scoped>
.video_hud {
  position: absolute;
  top: 50%;
  left: 50%;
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
  overflow: hidden;
  visibility: hidden;
  opacity: 0;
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
