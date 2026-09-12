<template>
  <section class="player_page">
    <VideoPlayer
      v-if="canStartPlayer"
      ref="playerRef"
      :src="current.streamUrl"
      :start-time="startTime"
      :playable-ratio="playableRatio"
      :playable-known="playableKnown"
      @time="onTime"
      @fallback="onUnsupported"
      @duration="duration = $event"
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
    </div>
  </section>
</template>

<script setup>
import { ref } from "vue";
import VideoPlayer from "./VideoPlayer.vue";
import PlayerExtraControls from "./PlayerExtraControls.vue";
import { usePlayerSession } from "./composables/usePlayerSession";

const playerRef = ref(null);
const {
  current,
  fileIndex,
  startTime,
  playableRatio,
  playableKnown,
  canStartPlayer,
  subtitleOptions,
  selectedSubtitle,
  currentSubtitleLabel,
  audioOptions,
  selectedAudio,
  currentAudioLabel,
  playableVideos,
  currentEpisodeTitle,
  currentEpisodeLabel,
  onSelectSubtitle,
  onSelectAudio,
  onSelectFile,
  onTime,
  onUnsupported,
  duration,
} = usePlayerSession(playerRef);
</script>
