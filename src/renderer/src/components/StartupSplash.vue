<template>
  <div
    v-if="mounted"
    ref="splashRef"
    class="startup_splash"
    aria-hidden="true"
  >
    <div ref="frameRef" class="startup_splash_frame">
      <img
        class="startup_splash_poster"
        :src="posterUrl"
        alt="MagnetFlow"
        draggable="false"
      />
    </div>
  </div>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import posterUrl from "@renderer/assets/splash-poster.png";
import { DUR, gsap, prefersReducedMotion, stampIn } from "@renderer/utils/motion";

const props = defineProps({
  durationMs: {
    type: Number,
    default: 1600,
  },
});

const mounted = ref(true);
const splashRef = ref(null);
const frameRef = ref(null);
let timer = null;
let safetyTimer = null;

onMounted(async () => {
  await nextTick();
  const splash = splashRef.value;
  const frame = frameRef.value;

  if (frame && !prefersReducedMotion()) {
    try {
      stampIn(frame, { duration: 0.52 });
    } catch (err) {
      console.warn("[splash] stampIn fallback", err);
    }
  }

  // 终极安全超时保底，防止极端情况下启动遮罩永久停留在界面上
  safetyTimer = setTimeout(() => {
    mounted.value = false;
  }, props.durationMs + 800);

  timer = setTimeout(() => {
    if (!splash || !frame) {
      mounted.value = false;
      return;
    }

    splash.style.pointerEvents = "none";

    if (prefersReducedMotion()) {
      gsap.to(splash, {
        opacity: 0,
        duration: DUR.fast,
        onComplete: () => {
          mounted.value = false;
        },
      });
      return;
    }

    try {
      // 1930s 胶片卷入弹簧退场 (Comic Iris/Snappy Collapse)
      const tl = gsap.timeline({
        onComplete: () => {
          mounted.value = false;
        },
      });
      tl.to(frame, {
        scale: 1.05,
        rotate: -1.5,
        duration: 0.14,
        ease: "power2.out",
      })
        .to(frame, {
          scale: 0.25,
          rotate: 12,
          y: 40,
          opacity: 0,
          duration: 0.32,
          ease: "power3.in",
        })
        .to(
          splash,
          {
            opacity: 0,
            duration: 0.2,
            ease: "power2.in",
          },
          "-=0.15",
        );
    } catch {
      mounted.value = false;
    }
  }, props.durationMs);
});

onUnmounted(() => {
  clearTimeout(timer);
  clearTimeout(safetyTimer);
});
</script>

<style scoped>
.startup_splash {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f6f4ee;
  pointer-events: all;
}

.startup_splash_frame {
  width: min(100%, 1280px);
  height: min(100%, 800px);
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  transform-origin: 50% 50%;
}

.startup_splash_poster {
  width: 100%;
  height: 100%;
  object-fit: cover;
  box-shadow: 6px 6px 0 rgba(37, 40, 48, 0.28);
  border: 2px solid var(--ink-black);
  border-radius: var(--radius-lg);
  background: #ede9df;
}
</style>
