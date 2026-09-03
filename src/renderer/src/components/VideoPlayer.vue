<template>
  <div
    ref="shellRef"
    class="video_shell"
    @mousemove="showControls"
    @click="onShellClick"
  >
    <mpv-video
      ref="mpvRef"
      class="mpv_surface"
      render-mode="shared-texture"
      volume="80"
      @mpv-state="onState"
      @mpv-error="onMpvError"
    />

    <div v-if="buffering && !failed" class="video_overlay">
      <div>缓冲中，正在拉取数据块…</div>
    </div>
    <div v-if="failed" class="video_overlay" style="pointer-events: auto">
      <div style="text-align: center; max-width: 420px">
        <p>
          内置 mpv 内核起播失败{{ errorMessage ? `：${errorMessage}` : "。" }}
        </p>
        <a-button type="primary" @click="$emit('fallback')"
          >用外部播放器打开</a-button
        >
      </div>
    </div>

    <div class="video_controls" @click.stop>
      <div class="progress_track" @click="seekByEvent">
        <span
          class="progress_played"
          :style="{ width: `${playedRatio * 100}%` }"
        />
      </div>
      <div class="control_row">
        <a-button size="mini" @click="togglePlay">
          {{ paused ? "播放" : "暂停" }}
        </a-button>
        <span
          >{{ formatDuration(currentTime) }} /
          {{ formatDuration(duration) }}</span
        >
        <a-slider
          :model-value="volume"
          :max="1"
          :step="0.01"
          style="width: 120px"
          @change="setVolume"
        />
        <span class="control_spacer" />
        <a-button size="mini" @click="toggleFullscreen">全屏</a-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { formatDuration } from "@renderer/utils/format";

const props = defineProps({
  src: {
    type: String,
    default: "",
  },
  startTime: {
    type: Number,
    default: 0,
  },
});

const emit = defineEmits(["time", "fallback", "duration"]);

const mpvRef = ref(null);
const shellRef = ref(null);
const paused = ref(true);
const buffering = ref(true);
const failed = ref(false);
const errorMessage = ref("");
const currentTime = ref(0);
const duration = ref(0);
const volume = ref(0.8);
const controlsVisible = ref(true);
let hideTimer = null;
let appliedStart = false;
let startedPlayback = false;
let renderFallbackStage = 0;

const playedRatio = computed(() =>
  duration.value ? currentTime.value / duration.value : 0,
);

function playerEl() {
  const el = mpvRef.value;
  if (!el) {
    return null;
  }
  if (typeof el.open === "function") {
    return el;
  }
  return el.$el || null;
}

function errorText(error) {
  if (!error) {
    return "";
  }
  if (typeof error === "string") {
    return error;
  }
  return error.message || error.detail || String(error);
}

function isProbeError(error) {
  const text = errorText(error);
  return /shared.?texture|webgpu|GPUDevice|getContext|WebGL/i.test(text);
}

async function openSource(url) {
  await nextTick();
  const el = playerEl();
  if (!url) {
    return;
  }
  if (!el || typeof el.open !== "function") {
    failed.value = true;
    buffering.value = false;
    errorMessage.value = "播放器元素未就绪";
    emit("fallback");
    return;
  }
  failed.value = false;
  errorMessage.value = "";
  buffering.value = true;
  appliedStart = false;
  currentTime.value = 0;
  try {
    await el.open(url);
    startedPlayback = true;
    await el.setVolume(Math.round(volume.value * 100));
    await el.play();
    paused.value = false;
  } catch (error) {
    console.error(error);
    failed.value = true;
    buffering.value = false;
    errorMessage.value = errorText(error);
    emit("fallback");
  }
}

watch(
  () => props.src,
  (url) => {
    if (url) {
      openSource(url);
    }
  },
);

function onState(event) {
  const state = event.detail || {};
  if (Number.isFinite(state.time)) {
    currentTime.value = state.time;
  }
  if (Number.isFinite(state.duration) && state.duration > 0) {
    duration.value = state.duration;
    emit("duration", state.duration);
    if (
      !appliedStart &&
      props.startTime > 0 &&
      props.startTime < state.duration - 2
    ) {
      appliedStart = true;
      playerEl()?.seek(props.startTime);
    }
  }
  if (state.status === "Playing") {
    paused.value = false;
    buffering.value = false;
  } else if (state.status === "Paused") {
    paused.value = true;
  } else if (state.status === "Opening" || state.status === "Loaded") {
    buffering.value = true;
  }
  emit("time", currentTime.value, duration.value);
}

async function onMpvError(event) {
  const detail = event.detail || event;
  console.error(detail);
  if (!startedPlayback || isProbeError(detail)) {
    return;
  }
  const el = playerEl();
  // canvas2d 每帧 8MB RGBA IPC 会把进程卡死，失败时只回退到 webgl
  if (el && el.mode === "shared-texture" && renderFallbackStage === 0) {
    renderFallbackStage = 1;
    try {
      await el.setRenderMode("webgl");
      if (props.src) {
        await openSource(props.src);
      }
      return;
    } catch (error) {
      console.error(error);
    }
  }
  failed.value = true;
  buffering.value = false;
  errorMessage.value = errorText(detail);
  emit("fallback");
}

async function togglePlay() {
  const el = playerEl();
  if (!el || failed.value) {
    return;
  }
  if (paused.value) {
    await el.play();
    paused.value = false;
  } else {
    await el.pause();
    paused.value = true;
  }
}

function onShellClick(event) {
  if (event.target !== shellRef.value) {
    return;
  }
  togglePlay();
}

function seekByEvent(event) {
  const el = playerEl();
  if (!el?.duration) {
    return;
  }
  const rect = event.currentTarget.getBoundingClientRect();
  const ratio = (event.clientX - rect.left) / rect.width;
  buffering.value = true;
  el.seek(ratio * el.duration);
}

function setVolume(value) {
  volume.value = value;
  playerEl()?.setVolume(Math.round(value * 100));
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen();
    return;
  }
  shellRef.value?.requestFullscreen?.();
}

function showControls() {
  controlsVisible.value = true;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!paused.value) {
      controlsVisible.value = false;
    }
  }, 2200);
}

function maybeHideControls() {
  if (!paused.value) {
    controlsVisible.value = false;
  }
}

function onKeydown(event) {
  if (event.code === "Space") {
    event.preventDefault();
    togglePlay();
  } else if (event.code === "ArrowLeft") {
    playerEl()?.seek(Math.max(0, currentTime.value - 5));
  } else if (event.code === "ArrowRight") {
    buffering.value = true;
    playerEl()?.seek(currentTime.value + 5);
  } else if (event.code === "ArrowUp") {
    setVolume(Math.min(1, volume.value + 0.05));
  } else if (event.code === "ArrowDown") {
    setVolume(Math.max(0, volume.value - 0.05));
  } else if (event.key.toLowerCase() === "f") {
    toggleFullscreen();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  if (props.src) {
    openSource(props.src);
  }
});

onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown);
  clearTimeout(hideTimer);
  playerEl()?.destroy?.();
});

defineExpose({
  getCurrentTime: () => playerEl()?.currentTime || currentTime.value || 0,
  getDuration: () => playerEl()?.duration || duration.value || 0,
});
</script>
