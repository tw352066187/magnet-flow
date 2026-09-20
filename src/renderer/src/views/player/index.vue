<template>
  <section class="player_page">
    <VideoPlayer
      v-if="canStartPlayer"
      ref="playerRef"
      :src="current.streamUrl"
      :start-time="startTime"
      :playable-ratio="playableRatio"
      :playable-known="playableKnown"
      :has-multiple="hasMultiple"
      :has-prev="hasPrev"
      :has-next="hasNext"
      @time="onTime"
      @fallback="onUnsupported"
      @retry="onRetryPlayback"
      @duration="duration = $event"
      @prev-episode="onPrevEpisode"
      @next-episode="onNextEpisode"
    >
      <template #extra-controls="{ onMenuVisibleChange, popupContainer }">
        <PlayerExtraControls
          :subtitle-options="subtitleOptions"
          :selected-subtitle="selectedSubtitle"
          :current-subtitle-label="currentSubtitleLabel"
          :audio-options="audioOptions"
          :selected-audio="selectedAudio"
          :current-audio-label="currentAudioLabel"
          :playable-videos="playableVideos"
          :file-index="fileIndex"
          :current-episode-title="currentEpisodeTitle"
          :current-episode-label="currentEpisodeLabel"
          :popup-container="popupContainer"
          :on-menu-visible-change="onMenuVisibleChange"
          @select-subtitle="onSelectSubtitle"
          @select-audio="onSelectAudio"
          @select-file="onSelectFile"
        />
      </template>
    </VideoPlayer>

    <div v-else class="video_shell">
      <div class="video_overlay">
        <PlayerLoadingCard :label="loadingLabel" />
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref } from "vue";
import VideoPlayer from "./VideoPlayer.vue";
import PlayerExtraControls from "./PlayerExtraControls.vue";
import PlayerLoadingCard from "./PlayerLoadingCard.vue";
import { usePlayerSession } from "./composables/usePlayerSession";

const playerRef = ref(null);
const {
  current,
  fileIndex,
  startTime,
  playableRatio,
  playableKnown,
  canStartPlayer,
  loadingLabel,
  subtitleOptions,
  selectedSubtitle,
  currentSubtitleLabel,
  audioOptions,
  selectedAudio,
  currentAudioLabel,
  playableVideos,
  currentEpisodeTitle,
  currentEpisodeLabel,
  hasMultiple,
  hasPrev,
  hasNext,
  onSelectSubtitle,
  onSelectAudio,
  onSelectFile,
  onPrevEpisode,
  onNextEpisode,
  onTime,
  onUnsupported,
  onRetryPlayback,
  duration,
} = usePlayerSession(playerRef);
</script>

<style scoped>
.player_page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
  height: 100%;
}
</style>
