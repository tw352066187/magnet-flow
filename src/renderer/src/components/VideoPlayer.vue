<template>
  <div
    ref="shellRef"
    class="video_shell"
    :class="{ is_cursor_hidden: !controlsVisible && !paused }"
    @mousemove="handleMouseMove"
    @mouseleave="handleMouseLeave"
    @click="handleShellClick"
    @dblclick="toggleFullscreen"
  >
    <mpv-video
      ref="mpvRef"
      class="mpv_surface"
      render-mode="shared-texture"
      volume="80"
      @mpv-state="onState"
      @mpv-error="onMpvError"
    />

    <!-- 中央交互反馈 HUD 动效（暂停时常驻，其他操作反馈时临时显示） -->
    <div
      class="video_hud"
      :class="{
        is_active: hudVisible && !buffering && !failed,
        is_paused: isHudPausedPermanent && !buffering && !failed,
      }"
      @click.stop="onHudClick"
    >
      <div class="video_hud_halo" />
      <div class="video_hud_icon_wrap">
        <component
          :is="hudIcon"
          class="video_hud_icon"
          :class="{
            is_play_icon: hudIcon === IconPlayArrow || hudText === '播放',
          }"
        />
      </div>
      <div class="video_hud_text">{{ hudText }}</div>
    </div>

    <!-- 缓冲等待层 -->
    <div v-if="buffering && !failed" class="video_overlay">
      <div class="video_overlay_center">
        <div class="glow_spinner_wrap">
          <div class="glow_spinner_ring" />
          <div class="glow_spinner_core">
            <icon-play-circle-fill class="glow_spinner_icon" />
          </div>
        </div>
        <div class="overlay_title_group">
          <div class="overlay_title">加载中…</div>
        </div>
      </div>
    </div>

    <!-- 播放失败/外部播放回退提示 -->
    <div v-if="failed" class="video_overlay" style="pointer-events: auto">
      <div class="video_overlay_center">
        <icon-exclamation-circle-fill
          :style="{ fontSize: '36px', color: 'var(--danger)' }"
        />
        <div style="font-size: 15px; font-weight: 600">
          内置播放内核起播失败
        </div>
        <div style="font-size: 13px; color: var(--text-dim); line-height: 1.5">
          {{
            errorMessage ||
            "当前格式可能需要特定解码配置，推荐使用外部专业播放器播放。"
          }}
        </div>
        <a-button
          type="primary"
          size="medium"
          style="margin-top: 6px"
          @click="$emit('fallback')"
        >
          <template #icon><icon-desktop /></template>
          用外部播放器打开
        </a-button>
      </div>
    </div>

    <!-- 底部控制栏浮层 -->
    <div
      class="video_controls_container"
      :class="{ is_hidden: !controlsVisible && !paused }"
      @click.stop
      @mouseenter="onControlsEnter"
      @mouseleave="onControlsLeave"
    >
      <!-- 悬停/拖拽进度条 -->
      <div
        ref="progressAreaRef"
        class="progress_area"
        @mousemove="onProgressHover"
        @mouseleave="hoverTime = null"
        @mousedown="startProgressSeek"
      >
        <!-- 进度条悬浮时间提示 -->
        <div
          v-if="hoverTime !== null"
          class="progress_hover_time"
          :style="{ left: `${hoverRatio * 100}%` }"
        >
          {{ formatDuration(hoverTime, hasHours) }}
        </div>

        <div class="progress_track">
          <!-- 真实连续下载进度 -->
          <span
            v-if="downloadRatio > 0"
            class="progress_buffer"
            :style="{ width: `${downloadRatio * 100}%` }"
          />
          <!-- 可跳转上限刻度 -->
          <span
            v-if="showSeekLimitMark"
            class="progress_limit_mark"
            :style="{ left: `${seekLimitRatio * 100}%` }"
          />
          <!-- 已播放进度 -->
          <span
            class="progress_played"
            :style="{ width: `${playedRatio * 100}%` }"
          />
          <!-- 进度滑块圆点 -->
          <span
            class="progress_thumb"
            :style="{ left: `${playedRatio * 100}%` }"
          />
        </div>
      </div>

      <!-- 控制按键栏 -->
      <div class="control_row">
        <div class="control_group_left">
          <!-- 播放 / 暂停 -->
          <a-tooltip
            :content="paused ? '播放 (Space)' : '暂停 (Space)'"
            position="top"
            :popup-container="shellRef"
          >
            <button class="control_btn" @click="togglePlay">
              <icon-play-arrow v-if="paused" :style="{ fontSize: '20px' }" />
              <icon-pause v-else :style="{ fontSize: '20px' }" />
            </button>
          </a-tooltip>

          <!-- 快退 10s -->
          <a-tooltip
            content="快退 10s (←)"
            position="top"
            :popup-container="shellRef"
          >
            <button class="control_btn" @click="seekDelta(-10)">
              <icon-backward :style="{ fontSize: '18px' }" />
            </button>
          </a-tooltip>

          <!-- 快进 10s -->
          <a-tooltip
            content="快进 10s (→)"
            position="top"
            :popup-container="shellRef"
          >
            <button class="control_btn" @click="seekDelta(10)">
              <icon-forward :style="{ fontSize: '18px' }" />
            </button>
          </a-tooltip>

          <!-- 时间显示（严格锁死定宽与等宽数字，彻底避免时间变动引发音量等控件抖动） -->
          <div class="control_time" :class="{ has_hours: hasHours }">
            <span class="control_time_current">{{
              formatDuration(currentTime, hasHours)
            }}</span>
            <span class="control_time_sep">/</span>
            <span class="control_time_total">{{
              formatDuration(duration, hasHours)
            }}</span>
          </div>

          <!-- 分隔线 -->
          <div class="control_divider" />

          <!-- 音量控制 -->
          <div class="volume_wrap" @wheel.prevent="onVolumeWheel">
            <a-tooltip
              :content="isMuted ? '取消静音 (M)' : '静音 (M)'"
              position="top"
              :popup-container="shellRef"
            >
              <button class="control_btn" @click="toggleMute">
                <icon-mute-fill
                  v-if="isMuted || volume === 0"
                  :style="{ fontSize: '18px' }"
                />
                <icon-sound-fill v-else :style="{ fontSize: '18px' }" />
              </button>
            </a-tooltip>

            <div
              ref="volumeSliderRef"
              class="volume_slider_box"
              @mousedown="startVolumeSeek"
            >
              <div class="volume_track">
                <span
                  class="volume_fill"
                  :style="{ width: `${displayVolumeRatio * 100}%` }"
                />
                <span
                  class="volume_thumb"
                  :style="{ left: `${displayVolumeRatio * 100}%` }"
                />
              </div>
            </div>
          </div>
        </div>

        <div class="control_group_right">
          <div class="extra_controls">
            <slot
              name="extra-controls"
              :on-menu-visible-change="onMenuVisibleChange"
              :popup-container="shellRef"
            />
          </div>

          <!-- 播放倍速 -->
          <a-dropdown
            trigger="click"
            position="top"
            :popup-container="shellRef"
            @select="setPlaybackRate"
            @popup-visible-change="onMenuVisibleChange"
          >
            <button class="control_btn speed_btn" type="button">
              {{ playbackRate }}x
            </button>
            <template #content>
              <a-doption
                v-for="rate in SPEED_OPTIONS"
                :key="rate"
                :value="rate"
                :class="{ is_active_rate: rate === playbackRate }"
              >
                {{ rate }}x
              </a-doption>
            </template>
          </a-dropdown>

          <!-- 全屏切换 -->
          <a-tooltip
            :content="isFullscreen ? '退出全屏 (F)' : '全屏 (F)'"
            position="top"
            :popup-container="shellRef"
          >
            <button
              class="control_btn"
              type="button"
              @click="onFullscreenClick"
            >
              <icon-fullscreen-exit
                v-if="isFullscreen"
                :style="{ fontSize: '18px' }"
              />
              <icon-fullscreen v-else :style="{ fontSize: '18px' }" />
            </button>
          </a-tooltip>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { formatDuration } from "@renderer/utils/format";
import { parseEmbeddedSubtitleTracks } from "@renderer/utils/subtitle";
import {
  IconBackward,
  IconDesktop,
  IconExclamationCircleFill,
  IconForward,
  IconFullscreen,
  IconFullscreenExit,
  IconMuteFill,
  IconPause,
  IconPlayArrow,
  IconSoundFill,
} from "@arco-design/web-vue/es/icon";

const props = defineProps({
  src: {
    type: String,
    default: "",
  },
  startTime: {
    type: Number,
    default: 0,
  },
  playableRatio: {
    type: Number,
    default: 0,
  },
  playableKnown: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["time", "fallback", "duration", "cache-duration"]);

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const SEEK_SAFETY_SECONDS = 10;
const SEEK_WATCHDOG_MS = 20000;
const SEEK_ADVANCE_NEEDED = 2;
const RECOVER_MAX = 2;
const NEAR_END_SECONDS = 5;

const mpvRef = ref(null);
const shellRef = ref(null);
const progressAreaRef = ref(null);
const volumeSliderRef = ref(null);

const paused = ref(true);
const buffering = ref(true);
const failed = ref(false);
const errorMessage = ref("");
const currentTime = ref(0);
const duration = ref(0);
const hasHours = computed(() => duration.value >= 3600);
const volume = ref(0.8);
const playbackRate = ref(1);
const isMuted = ref(false);
const isFullscreen = ref(false);
const controlsVisible = ref(true);
const cacheAhead = ref(0);
const pausedForCache = ref(false);
const pointerOnControls = ref(false);
let menuOpenCount = 0;

const displayVolumeRatio = computed(() => {
  if (isMuted.value) {
    return 0;
  }
  return Math.min(1, Math.max(0, volume.value));
});

// 进度条悬浮时间
const hoverTime = ref(null);
const hoverRatio = ref(0);
const dragRatio = ref(null);

// 居中 HUD 反馈（临时交互反馈与常驻暂停状态）
const startedPlayback = ref(false);
const hudVisible = ref(false);
const hudIcon = shallowRef(IconPause);
const hudText = ref("暂停");
const isHudPausedPermanent = ref(false);
let hudTimer = null;

let hideTimer = null;
let cacheTimer = null;
let seekWatchdogTimer = null;
let appliedStart = false;
let expectingPlay = false;
let awaitingStartSeek = false;
let cachePollReady = false;
let lastNonMuteVolume = 0.8;
let isDraggingSeek = false;
let sourceToken = 0;
let lastPlaybackTime = 0;
let pendingResumeTime = null;
let recoverCount = 0;
let recovering = false;
let advanceSinceSeek = 0;

const playedRatio = computed(() => {
  if (dragRatio.value !== null) {
    return dragRatio.value;
  }
  return duration.value > 0
    ? Math.min(1, Math.max(0, currentTime.value / duration.value))
    : 0;
});

const downloadRatio = computed(() =>
  props.playableKnown
    ? Math.min(1, Math.max(0, Number(props.playableRatio) || 0))
    : 0,
);

const isFullyDownloaded = computed(
  () => props.playableKnown && downloadRatio.value >= 0.999,
);

// 已下载字节按 CBR 折算成秒，VBR 片源有偏差，故再退一段安全余量
const seekLimitTime = computed(() => {
  if (!props.playableKnown || duration.value <= 0 || isFullyDownloaded.value) {
    return Infinity;
  }
  return Math.max(
    0,
    downloadRatio.value * duration.value - SEEK_SAFETY_SECONDS,
  );
});

const seekLimitRatio = computed(() => {
  if (!Number.isFinite(seekLimitTime.value) || duration.value <= 0) {
    return 1;
  }
  return Math.min(1, Math.max(0, seekLimitTime.value / duration.value));
});

const showSeekLimitMark = computed(
  () => props.playableKnown && !isFullyDownloaded.value && duration.value > 0,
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

async function readCacheDuration() {
  const el = playerEl();
  if (!el?.getProperty) {
    return 0;
  }
  try {
    const raw = await el.getProperty("demuxer-cache-duration");
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

async function readPausedForCache() {
  const el = playerEl();
  if (!el?.getProperty) {
    return null;
  }
  try {
    const raw = await el.getProperty("paused-for-cache");
    if (raw === undefined || raw === null) {
      return null;
    }
    return raw === true || raw === "yes" || raw === "true" || raw === 1;
  } catch {
    return null;
  }
}

function maybeClearBuffering(fromTimeAdvance = false) {
  if (failed.value || pausedForCache.value || awaitingStartSeek) {
    return;
  }
  if (duration.value <= 0 || !startedPlayback.value) {
    return;
  }
  if (!fromTimeAdvance && !cachePollReady) {
    return;
  }
  buffering.value = false;
}

async function pollCacheState() {
  const seconds = await readCacheDuration();
  cacheAhead.value = seconds;
  emit("cache-duration", seconds);
  const waiting = await readPausedForCache();
  if (waiting == null) {
    return;
  }
  pausedForCache.value = waiting;
  cachePollReady = true;
  if (waiting) {
    buffering.value = true;
  } else {
    maybeClearBuffering();
  }
}

function startCachePolling() {
  clearInterval(cacheTimer);
  void pollCacheState();
  cacheTimer = setInterval(() => {
    void pollCacheState();
  }, 500);
}

function stopCachePolling() {
  clearInterval(cacheTimer);
  cacheTimer = null;
}

function showHud(iconComp, text, duration = 650) {
  clearTimeout(hudTimer);
  hudTimer = null;
  hudIcon.value = iconComp;
  hudText.value = text;
  hudVisible.value = true;

  if (duration && duration > 0) {
    isHudPausedPermanent.value = false;
    hudTimer = setTimeout(() => {
      hudTimer = null;
      // 如果当前是暂停状态（且非缓冲、非失败），且已经开始播放，恢复常驻暂停提示
      if (
        paused.value &&
        !buffering.value &&
        !failed.value &&
        startedPlayback.value
      ) {
        hudIcon.value = IconPause;
        hudText.value = "暂停";
        isHudPausedPermanent.value = true;
      } else {
        // 播放中：直接淡出隐藏；此时务必保留当前的 hudIcon 与 hudText，确保淡出过程中绝不闪变
        hudVisible.value = false;
        isHudPausedPermanent.value = false;
      }
    }, duration);
  } else {
    // duration 为 0 或 null 时表示常驻显示（如暂停）
    isHudPausedPermanent.value = true;
  }
}

function onHudClick() {
  if (isHudPausedPermanent.value && paused.value) {
    togglePlay();
  }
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

function clearSeekWatchdog() {
  clearTimeout(seekWatchdogTimer);
  seekWatchdogTimer = null;
  advanceSinceSeek = 0;
}

function armSeekWatchdog() {
  clearTimeout(seekWatchdogTimer);
  advanceSinceSeek = 0;
  seekWatchdogTimer = setTimeout(() => {
    seekWatchdogTimer = null;
    if (failed.value || !startedPlayback.value) {
      return;
    }
    // 用户主动暂停时不重开源，只在真正卡住（缓冲/等缓存）时恢复
    if (paused.value && !pausedForCache.value && !buffering.value) {
      return;
    }
    void recoverStream(lastPlaybackTime || currentTime.value);
  }, SEEK_WATCHDOG_MS);
}

function noteSeekAdvance() {
  if (!seekWatchdogTimer) {
    recoverCount = 0;
    return;
  }
  advanceSinceSeek += 1;
  if (advanceSinceSeek >= SEEK_ADVANCE_NEEDED) {
    clearSeekWatchdog();
    recoverCount = 0;
  }
}

function commitSeek(target) {
  const el = playerEl();
  if (!el) {
    return false;
  }
  buffering.value = true;
  el.seek(target);
  currentTime.value = target;
  emit("time", currentTime.value, duration.value);
  armSeekWatchdog();
  return true;
}

function requestSeek(target, { clamp = false } = {}) {
  const el = playerEl();
  const durationSec = duration.value || el?.duration || 0;
  if (!el || durationSec <= 0) {
    return false;
  }
  let next = Math.min(durationSec, Math.max(0, Number(target) || 0));
  if (next > seekLimitTime.value + 0.05) {
    if (!clamp) {
      dragRatio.value = null;
      showHud(IconExclamationCircleFill, "该位置尚未下载");
      return false;
    }
    next = Number.isFinite(seekLimitTime.value)
      ? Math.max(0, seekLimitTime.value)
      : next;
  }
  return commitSeek(next);
}

async function recoverStream(resumeAt) {
  if (recovering || failed.value || !props.src) {
    return;
  }
  if (recoverCount >= RECOVER_MAX) {
    failed.value = true;
    buffering.value = false;
    errorMessage.value = "播放卡住，请关闭后重试";
    emit("fallback");
    return;
  }
  recoverCount += 1;
  recovering = true;
  clearSeekWatchdog();
  try {
    await openSource(props.src, { resumeTime: resumeAt });
  } finally {
    recovering = false;
  }
}

async function openSource(url, { resumeTime } = {}) {
  const token = ++sourceToken;
  await nextTick();
  const el = playerEl();
  if (!url) {
    return;
  }
  startedPlayback.value = false;
  lastPlaybackTime = 0;
  duration.value = 0;
  cacheAhead.value = 0;
  pausedForCache.value = false;
  awaitingStartSeek = false;
  cachePollReady = false;
  pendingResumeTime =
    Number.isFinite(resumeTime) && resumeTime > 0 ? resumeTime : null;
  clearSeekWatchdog();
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
  expectingPlay = true;
  currentTime.value = 0;
  playbackRate.value = 1;
  try {
    await el.open(url);
    if (token !== sourceToken) {
      return;
    }
    startedPlayback.value = true;
    await el.setVolume(Math.round(volume.value * 100));
    startCachePolling();
    await el.play();
    if (token !== sourceToken) {
      return;
    }
    paused.value = false;
    hudVisible.value = false;
    isHudPausedPermanent.value = false;
    maybeClearBuffering();
  } catch (error) {
    if (token !== sourceToken) {
      return;
    }
    expectingPlay = false;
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
    const advanced = state.time > lastPlaybackTime + 0.01;
    currentTime.value = state.time;
    if (awaitingStartSeek && advanced && state.time > 0) {
      awaitingStartSeek = false;
    }
    if (
      advanced &&
      duration.value > 0 &&
      !paused.value &&
      startedPlayback.value
    ) {
      noteSeekAdvance();
      maybeClearBuffering(true);
    }
    lastPlaybackTime = state.time;
  }
  if (Number.isFinite(state.duration) && state.duration > 0) {
    duration.value = state.duration;
    emit("duration", state.duration);
    const resumeAt =
      pendingResumeTime != null ? pendingResumeTime : props.startTime;
    if (!appliedStart && resumeAt > 0 && resumeAt < state.duration - 2) {
      appliedStart = true;
      pendingResumeTime = null;
      awaitingStartSeek = true;
      requestSeek(resumeAt, { clamp: true });
    } else {
      maybeClearBuffering();
    }
  }
  if (state.status === "Playing") {
    expectingPlay = false;
    startedPlayback.value = true;
    paused.value = false;
    hudVisible.value = false;
    isHudPausedPermanent.value = false;
    maybeClearBuffering();
    readCacheDuration().then((seconds) => {
      cacheAhead.value = seconds;
      emit("cache-duration", seconds);
    });
  } else if (state.status === "Paused") {
    // libmpv 打开文件时默认 pause=yes，起播过程中的暂停事件要忽略
    if (expectingPlay || pausedForCache.value) {
      return;
    }
    paused.value = true;
    if (!buffering.value && !failed.value && startedPlayback.value) {
      if (!hudTimer || isHudPausedPermanent.value) {
        showHud(IconPause, "暂停", 0);
      }
    }
  } else if (state.status === "Opening") {
    buffering.value = true;
  } else if (state.status === "Ended") {
    const nearEnd =
      duration.value > 0 &&
      lastPlaybackTime >= duration.value - NEAR_END_SECONDS;
    if (nearEnd) {
      paused.value = true;
    } else {
      void recoverStream(lastPlaybackTime || currentTime.value);
    }
  }
  emit("time", currentTime.value, duration.value);
}

async function onMpvError(event) {
  const detail = event.detail || event;
  console.error(detail);
  // 初始化时 WebGPU/WebGL 探测失败是噪音；不要回退到 webgl，
  // 软件渲染每帧整幅 RGBA 走主进程 IPC，会把程序卡死
  if (!startedPlayback.value && isProbeError(detail)) {
    return;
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
  expectingPlay = false;
  if (paused.value) {
    await el.play();
    paused.value = false;
    showHud(IconPlayArrow, "播放", 500);
  } else {
    await el.pause();
    paused.value = true;
    showHud(IconPause, "暂停", 0);
  }
}

function handleShellClick(event) {
  // 如果直接点击视口区域，切换播放/暂停
  if (
    event.target === shellRef.value ||
    event.target?.tagName?.toLowerCase() === "mpv-video"
  ) {
    togglePlay();
  }
}

function seekDelta(seconds) {
  if (!duration.value) {
    return;
  }
  const target = Math.min(
    duration.value,
    Math.max(0, currentTime.value + seconds),
  );
  if (!requestSeek(target)) {
    return;
  }
  if (seconds > 0) {
    showHud(IconForward, `+${seconds}s`);
  } else {
    showHud(IconBackward, `${seconds}s`);
  }
}

function onProgressHover(event) {
  if (!progressAreaRef.value || !duration.value) {
    return;
  }
  const rect = progressAreaRef.value.getBoundingClientRect();
  const ratio = Math.min(
    1,
    Math.max(0, (event.clientX - rect.left) / rect.width),
  );
  hoverRatio.value = ratio;
  hoverTime.value = ratio * duration.value;
}

function startProgressSeek(event) {
  if (!duration.value || !progressAreaRef.value) {
    return;
  }
  isDraggingSeek = true;
  const rect = progressAreaRef.value.getBoundingClientRect();
  const ratioFromEvent = (clientX) =>
    Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));

  dragRatio.value = ratioFromEvent(event.clientX);
  hoverRatio.value = dragRatio.value;
  hoverTime.value = dragRatio.value * duration.value;

  const onMouseMove = (moveEvent) => {
    if (!isDraggingSeek) {
      return;
    }
    const moveRatio = ratioFromEvent(moveEvent.clientX);
    dragRatio.value = moveRatio;
    hoverRatio.value = moveRatio;
    hoverTime.value = moveRatio * duration.value;
  };

  const onMouseUp = (upEvent) => {
    isDraggingSeek = false;
    const upRatio = ratioFromEvent(upEvent.clientX);
    dragRatio.value = null;
    hoverTime.value = null;
    requestSeek(upRatio * duration.value);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
  };

  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);
}

function onVolumeChange(val) {
  const normalized = Math.min(1, Math.max(0, val));
  volume.value = normalized;
  if (normalized > 0) {
    isMuted.value = false;
    lastNonMuteVolume = normalized;
  }
  playerEl()?.setVolume(Math.round(normalized * 100));
  showHud(IconSoundFill, `音量 ${Math.round(normalized * 100)}%`);
}

function startVolumeSeek(event) {
  if (!volumeSliderRef.value) {
    return;
  }
  const rect = volumeSliderRef.value.getBoundingClientRect();
  const calculateVolume = (clientX) => {
    const ratio = (clientX - rect.left) / rect.width;
    return Math.min(1, Math.max(0, ratio));
  };

  const initialVal = calculateVolume(event.clientX);
  onVolumeChange(initialVal);

  const onMouseMove = (moveEvent) => {
    const nextVal = calculateVolume(moveEvent.clientX);
    onVolumeChange(nextVal);
  };

  const onMouseUp = () => {
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
  };

  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);
}

function onVolumeWheel(event) {
  const delta = event.deltaY < 0 ? 0.05 : -0.05;
  const nextVal = Math.min(
    1,
    Math.max(0, (isMuted.value ? 0 : volume.value) + delta),
  );
  onVolumeChange(Number(nextVal.toFixed(2)));
}

function toggleMute() {
  if (isMuted.value) {
    isMuted.value = false;
    volume.value = lastNonMuteVolume || 0.8;
    playerEl()?.setVolume(Math.round(volume.value * 100));
    showHud(IconSoundFill, `音量 ${Math.round(volume.value * 100)}%`);
  } else {
    lastNonMuteVolume = volume.value;
    isMuted.value = true;
    playerEl()?.setVolume(0);
    showHud(IconMuteFill, "静音");
  }
}

async function setPlaybackRate(rate) {
  const next = Number(rate?.value ?? rate);
  if (!SPEED_OPTIONS.includes(next)) {
    return;
  }
  const el = playerEl();
  if (!el?.runCommand) {
    return;
  }
  await el.runCommand(["set", "speed", String(next)]);
  playbackRate.value = next;
  showHud(IconForward, `倍速 ${next}x`);
}

async function getEmbeddedSubtitleTracks() {
  const el = playerEl();
  if (!el?.getProperty) {
    return [];
  }
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const raw = await el.getProperty("track-list");
    const tracks = parseEmbeddedSubtitleTracks(raw);
    if (tracks.length || attempt >= 5) {
      return tracks;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return [];
}

async function applySubtitleOption(option) {
  const el = playerEl();
  if (!el?.runCommand) {
    return;
  }
  if (!option || option.source === "off") {
    await el.runCommand(["set", "sid", "no"]);
    return;
  }
  if (option.source === "embedded") {
    await el.runCommand(["set", "sid", String(option.trackId)]);
    await el.runCommand(["set", "sub-visibility", "yes"]);
    return;
  }
  const source = option.streamUrl || option.filePath;
  if (!source) {
    return;
  }
  await el.runCommand(["set", "sid", "no"]);
  await el.runCommand(["sub-add", source, "select"]);
  await el.runCommand(["set", "sub-visibility", "yes"]);
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen();
    isFullscreen.value = false;
  } else {
    shellRef.value?.requestFullscreen?.();
    isFullscreen.value = true;
  }
}

function onFullscreenClick(event) {
  toggleFullscreen();
  event.currentTarget?.blur();
}

function handleFullscreenChange() {
  isFullscreen.value = Boolean(document.fullscreenElement);
}

function keepControlsVisible() {
  controlsVisible.value = true;
  clearTimeout(hideTimer);
  hideTimer = null;
}

function shouldKeepControls() {
  return (
    paused.value ||
    isDraggingSeek ||
    pointerOnControls.value ||
    menuOpenCount > 0
  );
}

function scheduleHideControls() {
  clearTimeout(hideTimer);
  hideTimer = null;
  if (shouldKeepControls()) {
    return;
  }
  hideTimer = setTimeout(() => {
    hideTimer = null;
    if (!shouldKeepControls()) {
      controlsVisible.value = false;
    }
  }, 2400);
}

function onControlsEnter() {
  pointerOnControls.value = true;
  keepControlsVisible();
}

function onControlsLeave(event) {
  if (isLeavingToMenu(event)) {
    return;
  }
  pointerOnControls.value = false;
  scheduleHideControls();
}

function onMenuVisibleChange(visible) {
  menuOpenCount += visible ? 1 : -1;
  if (menuOpenCount < 0) {
    menuOpenCount = 0;
  }
  if (visible) {
    keepControlsVisible();
    return;
  }
  scheduleHideControls();
}

function isLeavingToMenu(event) {
  const next = event?.relatedTarget;
  if (!next || typeof next.closest !== "function") {
    return false;
  }
  return Boolean(
    next.closest(".arco-dropdown") ||
    next.closest(".arco-trigger-popup") ||
    next.closest(".arco-tooltip-popup"),
  );
}

function handleMouseMove() {
  keepControlsVisible();
  scheduleHideControls();
}

function handleMouseLeave(event) {
  if (isLeavingToMenu(event) || menuOpenCount > 0) {
    return;
  }
  pointerOnControls.value = false;
  scheduleHideControls();
}

function onKeydown(event) {
  // 如果焦点在 input 或 textarea 上则不拦截快捷键
  const tag = document.activeElement?.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea") {
    return;
  }

  if (event.code === "Space") {
    event.preventDefault();
    togglePlay();
  } else if (event.code === "ArrowLeft") {
    event.preventDefault();
    seekDelta(-10);
  } else if (event.code === "ArrowRight") {
    event.preventDefault();
    seekDelta(10);
  } else if (event.code === "ArrowUp") {
    event.preventDefault();
    const next = Math.min(1, volume.value + 0.05);
    onVolumeChange(Number(next.toFixed(2)));
  } else if (event.code === "ArrowDown") {
    event.preventDefault();
    const next = Math.max(0, volume.value - 0.05);
    onVolumeChange(Number(next.toFixed(2)));
  } else if (event.key.toLowerCase() === "f") {
    event.preventDefault();
    toggleFullscreen();
  } else if (event.key.toLowerCase() === "m") {
    event.preventDefault();
    toggleMute();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  document.addEventListener("fullscreenchange", handleFullscreenChange);
  if (props.src) {
    openSource(props.src);
  }
});

function destroy() {
  stopCachePolling();
  clearSeekWatchdog();
  clearTimeout(hideTimer);
  clearTimeout(hudTimer);
  const el = playerEl();
  if (!el) {
    return;
  }
  void (async () => {
    // 必须先 stop：destroy 可能卡在共享纹理释放，不先停就会继续出声
    try {
      if (typeof el.stop === "function") {
        await el.stop();
      }
    } catch {
      // ignore
    }
    try {
      if (typeof el.destroy === "function") {
        await el.destroy();
      }
    } catch {
      // ignore
    }
  })();
}

onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown);
  document.removeEventListener("fullscreenchange", handleFullscreenChange);
  destroy();
});

defineExpose({
  getCurrentTime: () => currentTime.value || playerEl()?.currentTime || 0,
  getDuration: () => duration.value || playerEl()?.duration || 0,
  getCacheDuration: readCacheDuration,
  setPlaybackRate,
  getEmbeddedSubtitleTracks,
  applySubtitleOption,
  destroy,
});
</script>

<style scoped>
.video_shell.is_cursor_hidden {
  cursor: none;
}

.control_btn:focus,
.control_btn:focus-visible,
.control_btn:active {
  outline: none;
}

:deep(.arco-trigger),
:deep(.arco-tooltip) {
  outline: none;
}

.speed_btn {
  min-width: 44px;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.extra_controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.extra_controls:empty {
  display: none;
}

.extra_controls :slotted(.extra_ctrl_btn) {
  min-width: 44px;
  max-width: 132px;
  font-size: 12px;
  font-weight: 700;
  padding: 6px 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

:deep(.is_active_rate) {
  color: var(--accent);
  font-weight: 600;
}
</style>
