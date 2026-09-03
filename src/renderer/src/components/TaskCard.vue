<template>
  <article class="task_card">
    <div class="task_main_col">
      <div class="task_title_row">
        <span class="task_file_badge">{{ fileExt }}</span>
        <span class="task_name" :title="task.name">{{
          task.name || "正在解析磁力元数据…"
        }}</span>
      </div>

      <div class="task_progress_wrap">
        <a-progress
          :percent="Math.min(1, Math.max(0, Number(task.progress || 0)))"
          :status="task.status === 'error' ? 'danger' : undefined"
          :show-text="false"
          size="medium"
        />
      </div>

      <div class="task_meta_grid">
        <div class="task_meta_item">
          <i class="status_dot" :class="`is_${task.status}`" />
          <span>{{ statusText }}</span>
        </div>

        <div
          class="task_meta_item"
          style="font-weight: 600; color: var(--text-sub)"
        >
          <span>{{ formatPercent(task.progress) }}</span>
        </div>

        <div
          class="task_meta_item"
          :style="{
            color: task.downloadSpeed > 0 ? 'var(--ok)' : 'var(--text-dim)',
          }"
        >
          <icon-arrow-fall v-if="task.downloadSpeed > 0" />
          <span>↓ {{ formatSpeed(task.downloadSpeed) }}</span>
        </div>

        <div class="task_meta_item">
          <span>↑ {{ formatSpeed(task.uploadSpeed) }}</span>
        </div>

        <div class="task_meta_item">
          <icon-user-group />
          <span>{{ task.numPeers || 0 }} 节点</span>
        </div>

        <div class="task_meta_item">
          <span
            >{{ formatBytes(task.downloaded) }} /
            {{ formatBytes(task.length) }}</span
          >
        </div>
      </div>

      <div v-if="task.errorMessage" class="task_error_alert">
        <icon-exclamation-circle-fill />
        <span>{{ task.errorMessage }}</span>
      </div>
    </div>

    <div class="task_actions">
      <a-button
        type="primary"
        size="medium"
        :disabled="!task.ready"
        @click="$emit('play', task)"
      >
        <template #icon><icon-play-arrow /></template>
        播放
      </a-button>

      <a-button
        v-if="task.status === 'paused'"
        size="medium"
        @click="$emit('resume', task)"
      >
        <template #icon><icon-play-arrow /></template>
        继续
      </a-button>
      <a-button
        v-else
        size="medium"
        :disabled="!task.ready"
        @click="$emit('pause', task)"
      >
        <template #icon><icon-pause /></template>
        暂停
      </a-button>

      <a-popconfirm
        content="确定删除此任务并清除已下载的临时文件吗？"
        ok-text="确认删除"
        cancel-text="取消"
        type="warning"
        @ok="$emit('remove', task, true)"
      >
        <a-button size="medium" status="danger">
          <template #icon><icon-delete /></template>
        </a-button>
      </a-popconfirm>
    </div>
  </article>
</template>

<script setup>
import { computed } from "vue";
import {
  formatBytes,
  formatPercent,
  formatSpeed,
  STATUS_TEXT,
} from "@renderer/utils/format";

const props = defineProps({
  task: {
    type: Object,
    required: true,
  },
});

defineEmits(["play", "pause", "resume", "remove"]);

const statusText = computed(
  () => STATUS_TEXT[props.task.status] || props.task.status,
);

const fileExt = computed(() => {
  const name = props.task.selectedFileName || props.task.name || "";
  const ext = name.split(".").pop();
  if (ext && ext.length <= 4 && ext !== name) {
    return ext.toUpperCase();
  }
  return "VIDEO";
});
</script>

<style scoped>
.task_error_alert {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--danger);
  background: var(--danger-bg);
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(239, 68, 68, 0.2);
}
</style>
