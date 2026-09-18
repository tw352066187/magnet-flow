<template>
  <div
    class="video_controls_container"
    :class="{ is_hidden: !controlsVisible && !paused }"
    @click.stop
    @mouseenter="$emit('controls-enter')"
    @mouseleave="$emit('controls-leave', $event)"
  >
    <div
      class="progress_area"
      @mousemove="$emit('progress-hover', $event)"
      @mouseleave="$emit('progress-leave')"
      @mousedown="$emit('progress-seek', $event)"
    >
      <div
        v-if="hoverTime !== null"
        class="progress_hover_time"
        :class="{ is_unplayable: hoverUnplayable }"
        :style="{ left: `${hoverRatio * 100}%` }"
      >
        <span class="progress_hover_time_value">{{
          formatDuration(hoverTime, hasHours)
        }}</span>
        <span v-if="hoverUnplayable" class="progress_hover_time_hint"
          >暂未下载</span
        >
      </div>

      <div class="progress_track">
        <span
          v-if="downloadRatio > 0"
          class="progress_buffer"
          :style="{ width: `${downloadRatio * 100}%` }"
        />
        <span
          v-if="showDownloadHatch"
          class="progress_hatch"
          :style="{
            left: `${downloadRatio * 100}%`,
            width: `${(1 - downloadRatio) * 100}%`,
          }"
        />
        <span
          class="progress_played"
          :style="{ width: `${playedRatio * 100}%` }"
        />
        <span
          class="progress_thumb"
          :style="{ left: `${playedRatio * 100}%` }"
        />
      </div>
    </div>

    <div class="control_row">
      <div class="control_group_left">
        <a-tooltip
          :content="paused ? '播放 (Space)' : '暂停 (Space)'"
          position="top"
          :popup-container="shellRef"
        >
          <button class="control_btn" @click="$emit('toggle-play')">
            <icon-play-arrow v-if="paused" :style="{ fontSize: '20px' }" />
            <icon-pause v-else :style="{ fontSize: '20px' }" />
          </button>
        </a-tooltip>

        <template v-if="!hasMultiple">
          <a-tooltip
            content="快退 10s (←，长按 3x)"
            position="top"
            :popup-container="shellRef"
          >
            <button class="control_btn" @click="$emit('seek-delta', -10)">
              <icon-backward :style="{ fontSize: '18px' }" />
            </button>
          </a-tooltip>

          <a-tooltip
            content="快进 10s (→，长按 3x)"
            position="top"
            :popup-container="shellRef"
          >
            <button class="control_btn" @click="$emit('seek-delta', 10)">
              <icon-forward :style="{ fontSize: '18px' }" />
            </button>
          </a-tooltip>
        </template>

        <template v-else>
          <a-tooltip
            content="上一集 (Shift+←)"
            position="top"
            :popup-container="shellRef"
          >
            <span class="control_btn_wrap">
              <button
                class="control_btn"
                :disabled="!hasPrev"
                @click="$emit('prev-episode')"
              >
                <icon-skip-previous :style="{ fontSize: '18px' }" />
              </button>
            </span>
          </a-tooltip>

          <a-tooltip
            content="下一集 (Shift+→)"
            position="top"
            :popup-container="shellRef"
          >
            <span class="control_btn_wrap">
              <button
                class="control_btn"
                :disabled="!hasNext"
                @click="$emit('next-episode')"
              >
                <icon-skip-next :style="{ fontSize: '18px' }" />
              </button>
            </span>
          </a-tooltip>
        </template>

        <div class="control_time" :class="{ has_hours: hasHours }">
          <span class="control_time_current">{{
            formatDuration(currentTime, hasHours)
          }}</span>
          <span class="control_time_sep">/</span>
          <span class="control_time_total">{{
            formatDuration(duration, hasHours)
          }}</span>
        </div>

        <div class="control_divider" />

        <div class="volume_wrap" @wheel.prevent="$emit('volume-wheel', $event)">
          <a-tooltip
            :content="isMuted ? '取消静音 (M)' : '静音 (M)'"
            position="top"
            :popup-container="shellRef"
          >
            <button class="control_btn" @click="$emit('toggle-mute')">
              <icon-mute-fill
                v-if="isMuted || volume === 0"
                :style="{ fontSize: '18px' }"
              />
              <icon-sound-fill v-else :style="{ fontSize: '18px' }" />
            </button>
          </a-tooltip>

          <div
            class="volume_slider_box"
            @mousedown="$emit('volume-seek', $event)"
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
          <slot />
        </div>

        <a-dropdown
          trigger="click"
          position="top"
          :popup-container="shellRef"
          @select="$emit('set-rate', $event)"
          @popup-visible-change="$emit('menu-visible-change', $event)"
        >
          <button class="control_btn speed_btn" type="button">
            {{ playbackRate }}x
          </button>
          <template #content>
            <a-doption
              v-for="rate in speedOptions"
              :key="rate"
              :value="rate"
              :class="{ is_active_rate: rate === playbackRate }"
            >
              {{ rate }}x
            </a-doption>
          </template>
        </a-dropdown>

        <a-tooltip
          :content="isFullscreen ? '退出全屏 (F)' : '全屏 (F)'"
          position="top"
          :popup-container="shellRef"
        >
          <button
            class="control_btn"
            type="button"
            @click="$emit('fullscreen', $event)"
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
</template>

<script setup>
import { computed } from "vue";
import { formatDuration } from "@renderer/utils/format";

const props = defineProps({
  controlsVisible: { type: Boolean, default: true },
  paused: { type: Boolean, default: true },
  hoverTime: { type: [Number, null], default: null },
  hoverRatio: { type: Number, default: 0 },
  hasHours: { type: Boolean, default: false },
  downloadRatio: { type: Number, default: 0 },
  showDownloadHatch: { type: Boolean, default: false },
  playedRatio: { type: Number, default: 0 },
  currentTime: { type: Number, default: 0 },
  duration: { type: Number, default: 0 },
  shellRef: { type: Object, default: null },
  isMuted: { type: Boolean, default: false },
  volume: { type: Number, default: 0.8 },
  displayVolumeRatio: { type: Number, default: 0.8 },
  playbackRate: { type: Number, default: 1 },
  isFullscreen: { type: Boolean, default: false },
  speedOptions: { type: Array, default: () => [] },
  hasMultiple: { type: Boolean, default: false },
  hasPrev: { type: Boolean, default: false },
  hasNext: { type: Boolean, default: false },
});

const hoverUnplayable = computed(
  () =>
    props.showDownloadHatch && props.hoverRatio >= props.downloadRatio - 0.0001,
);

defineEmits([
  "controls-enter",
  "controls-leave",
  "progress-hover",
  "progress-leave",
  "progress-seek",
  "toggle-play",
  "seek-delta",
  "volume-wheel",
  "toggle-mute",
  "volume-seek",
  "set-rate",
  "menu-visible-change",
  "fullscreen",
  "prev-episode",
  "next-episode",
]);
</script>

<style scoped>
.video_controls_container {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  padding: 38px 20px 16px;
  background: linear-gradient(
    180deg,
    transparent 0%,
    rgba(0, 0, 0, 0.5) 30%,
    rgba(0, 0, 0, 0.9) 100%
  );
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition:
    opacity 240ms ease,
    transform 240ms ease;
  pointer-events: auto;
}

.video_controls_container.is_hidden {
  opacity: 0;
  transform: translateY(10px);
  pointer-events: none;
}

.progress_area {
  position: relative;
  height: 18px;
  display: flex;
  align-items: center;
  cursor: pointer;
}

.progress_track {
  position: relative;
  width: 100%;
  height: 5px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.28);
  border: 1px solid rgba(0, 0, 0, 0.4);
  transition: height 140ms ease;
}

.progress_area:hover .progress_track {
  height: 8px;
}

.progress_buffer {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 1;
  background: rgba(255, 255, 255, 0.5);
  border-radius: var(--radius-full);
  pointer-events: none;
  transition: width 300ms ease;
}

.progress_hatch {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 1;
  pointer-events: none;
  background-color: rgba(132, 58, 52, 0.16);
  background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20width%3D'9'%20height%3D'9'%20viewBox%3D'0%200%209%209'%3E%3Cpath%20d%3D'M-2%2C2.5%20l5%2C-5%20M0%2C9%20l9%2C-9%20M6.5%2C11.5%20l5%2C-5'%20stroke%3D'rgba(148%2C72%2C62%2C0.55)'%20stroke-width%3D'2.25'%20fill%3D'none'%20stroke-linecap%3D'square'%2F%3E%3C%2Fsvg%3E");
  background-size: 10px 10px;
  background-repeat: repeat;
}

.progress_played {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 2;
  background: #ffffff;
  border-radius: var(--radius-full);
  pointer-events: none;
}

.progress_thumb {
  position: absolute;
  top: 50%;
  z-index: 3;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #ffffff;
  border: 2px solid var(--ink-black);
  transform: translate(-50%, -50%) scale(0);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
  transition: transform 160ms var(--ease-rubber);
  pointer-events: none;
}

.progress_area:hover .progress_thumb {
  transform: translate(-50%, -50%) scale(1);
}

.progress_hover_time {
  position: absolute;
  bottom: 24px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  background: #ffffff;
  border: 1.5px dashed var(--ink-black);
  color: var(--ink-black);
  font-size: 12px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  pointer-events: none;
  white-space: nowrap;
  font-family: monospace;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
}

.progress_hover_time_value {
  line-height: 1.2;
}

.progress_hover_time_hint {
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  color: rgba(148, 72, 62, 0.95);
}

.progress_hover_time.is_unplayable {
  border-color: rgba(148, 72, 62, 0.9);
}

.control_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: #ffffff;
}

.control_group_left,
.control_group_right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.video_controls_container *:focus,
.video_controls_container *:focus-visible {
  outline: none;
}

.control_time {
  font-size: 12px;
  color: #ffffff;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum";
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 90px;
  flex-shrink: 0;
  user-select: none;
  margin-left: 2px;
  white-space: nowrap;
}

.control_time.has_hours {
  min-width: 126px;
}

.control_time_current {
  color: #ffffff;
  font-weight: 800;
  min-width: 38px;
  text-align: right;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.control_time.has_hours .control_time_current {
  min-width: 56px;
}

.control_time_sep {
  color: rgba(255, 255, 255, 0.45);
  margin: 0 4px;
  flex-shrink: 0;
}

.control_time_total {
  color: rgba(255, 255, 255, 0.7);
  min-width: 38px;
  text-align: left;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.control_time.has_hours .control_time_total {
  min-width: 56px;
}

.control_divider {
  width: 1px;
  height: 14px;
  background: rgba(255, 255, 255, 0.3);
  margin: 0 4px;
}

.volume_wrap {
  display: flex;
  align-items: center;
  gap: 2px;
}

.volume_slider_box {
  width: 76px;
  height: 24px;
  display: flex;
  align-items: center;
  cursor: pointer;
  padding: 0 2px;
}

.volume_track {
  position: relative;
  width: 100%;
  height: 4px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.3);
  transition: height 140ms ease;
}

.volume_slider_box:hover .volume_track {
  height: 6px;
}

.volume_fill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  background: #ffffff;
  border-radius: var(--radius-full);
  pointer-events: none;
}

.volume_thumb {
  position: absolute;
  top: 50%;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #ffffff;
  border: 1.5px solid var(--ink-black);
  transform: translate(-50%, -50%) scale(0.9);
  box-shadow: 1px 1px 0 var(--shadow-color);
  transition: transform 140ms ease;
  pointer-events: none;
}

.volume_slider_box:hover .volume_thumb {
  transform: translate(-50%, -50%) scale(1.2);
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

.control_btn_wrap {
  display: inline-flex;
}

.control_btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.control_btn:disabled:hover {
  background: transparent;
  color: #ffffff;
  border-color: transparent;
  box-shadow: none;
}
</style>
