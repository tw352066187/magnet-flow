<template>
  <div v-if="buffering && !failed" class="video_overlay">
    <PlayerLoadingCard :label="hasPlayedOnce ? '加载中' : '正在起播'" />
  </div>

  <div v-else-if="failed" class="video_overlay" style="pointer-events: auto">
    <div class="video_overlay_center">
      <icon-exclamation-circle-fill
        :style="{ fontSize: '36px', color: 'var(--danger)' }"
      />
      <div style="font-size: 15px; font-weight: 600">内置播放内核起播失败</div>
      <div style="font-size: 13px; color: var(--text-dim); line-height: 1.5">
        {{
          errorMessage ||
          "当前格式可能需要特定解码配置，推荐使用外部专业播放器播放。"
        }}
      </div>
      <div class="overlay_actions">
        <a-button size="medium" @click="$emit('retry')">
          <template #icon><icon-refresh /></template>
          重试内置播放
        </a-button>
        <a-button type="primary" size="medium" @click="$emit('fallback')">
          <template #icon><icon-desktop /></template>
          用外部播放器打开
        </a-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import PlayerLoadingCard from "./PlayerLoadingCard.vue";

defineProps({
  buffering: {
    type: Boolean,
    default: false,
  },
  failed: {
    type: Boolean,
    default: false,
  },
  errorMessage: {
    type: String,
    default: "",
  },
  hasPlayedOnce: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["fallback", "retry"]);
</script>

<style scoped>
.overlay_actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 6px;
}
</style>
