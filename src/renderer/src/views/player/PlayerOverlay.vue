<template>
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

  <div v-else-if="failed" class="video_overlay" style="pointer-events: auto">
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
</template>

<script setup>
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
});

defineEmits(["fallback"]);
</script>
