<template>
  <Transition name="splash_fade">
    <div v-if="visible" class="startup_splash" aria-hidden="true">
      <div class="startup_splash_frame">
        <img
          class="startup_splash_poster"
          :src="posterUrl"
          alt="MagnetFlow"
          draggable="false"
        />
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import posterUrl from "@renderer/assets/splash-poster.png";

const props = defineProps({
  durationMs: {
    type: Number,
    default: 1600,
  },
});

const visible = ref(true);
let timer = null;

onMounted(() => {
  timer = setTimeout(() => {
    visible.value = false;
  }, props.durationMs);
});

onUnmounted(() => {
  clearTimeout(timer);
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
  /* padding: 18px; */
  box-sizing: border-box;
}

.startup_splash_poster {
  width: 100%;
  height: 100%;
  object-fit: cover;
  /* border: 2px solid #252830; */
  /* border-radius: 13px; */
  box-shadow: 5px 5px 0 rgba(37, 40, 48, 0.22);
  background: #ede9df;
}

.splash_fade-leave-active {
  transition: opacity 0.35s ease;
}

.splash_fade-leave-to {
  opacity: 0;
}
</style>
