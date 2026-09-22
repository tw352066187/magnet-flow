<template>
  <div ref="rootRef" class="empty_state magnet_box">
    <div class="empty_tape">MAGNET ARCHIVE / 待命</div>
    <div class="empty_icon_box">
      <icon-play-circle-fill />
    </div>
    <div class="empty_title">暂无正在进行的播放任务</div>
    <div class="empty_desc">
      在上方输入框粘贴磁力链接，或点击快捷样片，内置高性能 mpv
      渲染内核将即刻解析起播。
    </div>
    <div class="empty_actions">
      <a-button
        type="primary"
        size="medium"
        class="empty_btn"
        @click="$emit('fill-sample')"
      >
        <template #icon><icon-play-arrow /></template>
        填入 Sintel 样片体验
      </a-button>
      <a-button size="medium" class="empty_btn" @click="$emit('paste')">
        <template #icon><icon-copy /></template>
        从剪贴板粘贴
      </a-button>
    </div>
  </div>
</template>

<script setup>
import { nextTick, onMounted, ref } from "vue";
import { emptyStateIn } from "@renderer/utils/motion";

defineEmits(["fill-sample", "paste"]);

const rootRef = ref(null);

onMounted(async () => {
  await nextTick();
  emptyStateIn(rootRef.value);
});
</script>
