<template>
  <div class="video_overlay_center is_loading">
    <div class="glow_spinner_wrap">
      <div class="glow_spinner_ring" />
      <div class="glow_spinner_core">
        <icon-play-circle-fill class="glow_spinner_icon" />
      </div>
    </div>
    <div class="overlay_title_group">
      <div class="overlay_title">{{ label }}…</div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  label: {
    type: String,
    default: "加载中",
  },
});
</script>
