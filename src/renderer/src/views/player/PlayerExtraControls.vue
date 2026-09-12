<template>
  <a-dropdown
    trigger="click"
    position="top"
    :popup-container="popupContainer"
    @select="$emit('select-subtitle', $event)"
    @popup-visible-change="onMenuVisibleChange"
  >
    <button class="control_btn extra_ctrl_btn" type="button">
      {{ currentSubtitleLabel }}
    </button>
    <template #content>
      <a-doption
        v-for="item in subtitleOptions"
        :key="item.id"
        :value="item.id"
        :class="{ is_active_rate: item.id === selectedSubtitle }"
      >
        {{ item.label }}
      </a-doption>
    </template>
  </a-dropdown>

  <a-dropdown
    v-if="audioOptions.length > 1"
    trigger="click"
    position="top"
    :popup-container="popupContainer"
    @select="$emit('select-audio', $event)"
    @popup-visible-change="onMenuVisibleChange"
  >
    <button class="control_btn extra_ctrl_btn" type="button">
      {{ currentAudioLabel }}
    </button>
    <template #content>
      <a-doption
        v-for="item in audioOptions"
        :key="item.id"
        :value="item.id"
        :class="{ is_active_rate: item.id === selectedAudio }"
      >
        {{ item.label }}
      </a-doption>
    </template>
  </a-dropdown>

  <a-dropdown
    v-if="playableVideos.length > 1"
    trigger="click"
    position="top"
    :popup-container="popupContainer"
    @select="$emit('select-file', $event)"
    @popup-visible-change="onMenuVisibleChange"
  >
    <button
      class="control_btn extra_ctrl_btn extra_ctrl_episode"
      type="button"
      :title="currentEpisodeTitle"
    >
      {{ currentEpisodeLabel }}
    </button>
    <template #content>
      <a-doption
        v-for="file in playableVideos"
        :key="file.index"
        :value="file.index"
        :class="{ is_active_rate: file.index === fileIndex }"
      >
        {{ file.name }}
      </a-doption>
    </template>
  </a-dropdown>
</template>

<script setup>
defineProps({
  subtitleOptions: {
    type: Array,
    default: () => [],
  },
  selectedSubtitle: {
    type: String,
    default: "off",
  },
  currentSubtitleLabel: {
    type: String,
    default: "字幕",
  },
  audioOptions: {
    type: Array,
    default: () => [],
  },
  selectedAudio: {
    type: String,
    default: "",
  },
  currentAudioLabel: {
    type: String,
    default: "音轨",
  },
  playableVideos: {
    type: Array,
    default: () => [],
  },
  fileIndex: {
    type: Number,
    default: 0,
  },
  currentEpisodeTitle: {
    type: String,
    default: "",
  },
  currentEpisodeLabel: {
    type: String,
    default: "",
  },
  popupContainer: {
    type: [Object, String],
    default: "body",
  },
  onMenuVisibleChange: {
    type: Function,
    default: () => {},
  },
});

defineEmits(["select-subtitle", "select-audio", "select-file"]);
</script>

<style scoped>
.extra_ctrl_btn {
  min-width: 44px;
  max-width: 132px;
  font-size: 12px;
  font-weight: 700;
  padding: 6px 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
