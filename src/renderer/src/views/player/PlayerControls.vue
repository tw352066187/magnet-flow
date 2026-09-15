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

        <a-tooltip
          content="快退 10s (←)"
          position="top"
          :popup-container="shellRef"
        >
          <button class="control_btn" @click="$emit('seek-delta', -10)">
            <icon-backward :style="{ fontSize: '18px' }" />
          </button>
        </a-tooltip>

        <a-tooltip
          content="快进 10s (→)"
          position="top"
          :popup-container="shellRef"
        >
          <button class="control_btn" @click="$emit('seek-delta', 10)">
            <icon-forward :style="{ fontSize: '18px' }" />
          </button>
        </a-tooltip>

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
});

const hoverUnplayable = computed(
  () =>
    props.showDownloadHatch &&
    props.hoverRatio >= props.downloadRatio - 0.0001,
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
]);
</script>

<style scoped>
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
