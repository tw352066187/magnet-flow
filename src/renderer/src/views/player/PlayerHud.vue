<template>
  <div
    class="video_hud"
    :class="{
      is_active: hudVisible && !buffering && !failed,
      is_paused: isHudPausedPermanent && !buffering && !failed,
    }"
    @click.stop="$emit('click')"
  >
    <div class="video_hud_halo" />
    <div class="video_hud_icon_wrap">
      <component
        :is="hudIcon"
        class="video_hud_icon"
        :class="{
          is_play_icon: hudText === '播放',
        }"
      />
    </div>
    <div class="video_hud_text">{{ hudText }}</div>
  </div>
</template>

<script setup>
defineProps({
  hudVisible: {
    type: Boolean,
    default: false,
  },
  isHudPausedPermanent: {
    type: Boolean,
    default: false,
  },
  buffering: {
    type: Boolean,
    default: false,
  },
  failed: {
    type: Boolean,
    default: false,
  },
  hudIcon: {
    type: [Object, Function],
    default: null,
  },
  hudText: {
    type: String,
    default: "",
  },
});

defineEmits(["click"]);
</script>
