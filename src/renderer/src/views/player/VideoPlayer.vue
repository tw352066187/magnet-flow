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

    <PlayerHud
      :hud-visible="hudVisible"
      :is-hud-paused-permanent="isHudPausedPermanent"
      :buffering="buffering"
      :failed="failed"
      :hud-icon="hudIcon"
      :hud-text="hudText"
      @click="onHudClick"
    />

    <PlayerOverlay
      :buffering="buffering"
      :failed="failed"
      :error-message="errorMessage"
      :has-played-once="hasPlayedOnce"
      @fallback="$emit('fallback')"
      @retry="$emit('retry')"
    />

    <PlayerControls
      :controls-visible="controlsVisible"
      :paused="paused"
      :hover-time="hoverTime"
      :hover-ratio="hoverRatio"
      :has-hours="hasHours"
      :download-ratio="downloadRatio"
      :show-download-hatch="showDownloadHatch"
      :played-ratio="playedRatio"
      :current-time="currentTime"
      :duration="duration"
      :shell-ref="shellRef"
      :is-muted="isMuted"
      :volume="volume"
      :display-volume-ratio="displayVolumeRatio"
      :playback-rate="playbackRate"
      :is-fullscreen="isFullscreen"
      :speed-options="SPEED_OPTIONS"
      :has-multiple="hasMultiple"
      :has-prev="hasPrev"
      :has-next="hasNext"
      @controls-enter="onControlsEnter"
      @controls-leave="onControlsLeave"
      @progress-hover="onProgressHover"
      @progress-leave="hoverTime = null"
      @progress-seek="startProgressSeek"
      @toggle-play="togglePlay"
      @seek-delta="seekDelta"
      @volume-wheel="onVolumeWheel"
      @toggle-mute="toggleMute"
      @volume-seek="startVolumeSeek"
      @set-rate="setPlaybackRate"
      @menu-visible-change="onMenuVisibleChange"
      @fullscreen="onFullscreenClick"
      @prev-episode="$emit('prev-episode')"
      @next-episode="$emit('next-episode')"
    >
      <slot
        name="extra-controls"
        :on-menu-visible-change="onMenuVisibleChange"
        :popup-container="shellRef"
      />
    </PlayerControls>
  </div>
</template>

<script setup>
import PlayerHud from "./PlayerHud.vue";
import PlayerOverlay from "./PlayerOverlay.vue";
import PlayerControls from "./PlayerControls.vue";
import { useMpvPlayback } from "./composables/useMpvPlayback";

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
  hasMultiple: {
    type: Boolean,
    default: false,
  },
  hasPrev: {
    type: Boolean,
    default: false,
  },
  hasNext: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits([
  "time",
  "fallback",
  "retry",
  "duration",
  "prev-episode",
  "next-episode",
]);

const {
  SPEED_OPTIONS,
  mpvRef,
  shellRef,
  paused,
  buffering,
  hasPlayedOnce,
  failed,
  errorMessage,
  currentTime,
  duration,
  hasHours,
  volume,
  playbackRate,
  isMuted,
  isFullscreen,
  controlsVisible,
  displayVolumeRatio,
  hoverTime,
  hoverRatio,
  hudVisible,
  hudIcon,
  hudText,
  isHudPausedPermanent,
  playedRatio,
  downloadRatio,
  showDownloadHatch,
  onState,
  onMpvError,
  onHudClick,
  handleMouseMove,
  handleMouseLeave,
  handleShellClick,
  toggleFullscreen,
  togglePlay,
  seekDelta,
  onProgressHover,
  startProgressSeek,
  onVolumeWheel,
  toggleMute,
  startVolumeSeek,
  setPlaybackRate,
  onMenuVisibleChange,
  onControlsEnter,
  onControlsLeave,
  onFullscreenClick,
  getEmbeddedTracks,
  getEmbeddedSubtitleTracks,
  applySubtitleOption,
  applyAudioOption,
  destroy,
  retryPlayback,
  getCurrentTime,
  getDuration,
} = useMpvPlayback(props, emit);

defineExpose({
  getCurrentTime,
  getDuration,
  setPlaybackRate,
  getEmbeddedTracks,
  getEmbeddedSubtitleTracks,
  applySubtitleOption,
  applyAudioOption,
  retryPlayback,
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
</style>
