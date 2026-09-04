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

      <!-- 重新排版：两端自适应元数据栏（左侧稳定属性，右侧动态流速与进度，彻底消除抖动） -->
      <div class="task_meta_bar">
        <!-- 左侧：基础状态与容量信息（自然左对齐，完全不受流速波动影响） -->
        <div class="task_meta_left">
          <div class="task_status_box">
            <i class="status_dot" :class="`is_${task.status}`" />
            <span class="status_text">{{ statusText }}</span>
          </div>

          <span class="task_meta_dot" />

          <div class="task_size_box">
            <span class="tabular_num">{{ formatBytes(task.downloaded) }}</span>
            <span class="size_sep">/</span>
            <span class="tabular_num">{{ formatBytes(task.length) }}</span>
          </div>

          <span class="task_meta_dot" />

          <div class="task_peers_box">
            <icon-user-group class="meta_icon" />
            <span class="tabular_num">{{ task.numPeers || 0 }}</span>
            <span>节点</span>
          </div>
        </div>

        <!-- 右侧：实时网络流速与完成进度（右对齐自适应胶囊，向左弹性伸缩） -->
        <div class="task_meta_right">
          <div
            class="speed_pill dl"
            :class="{ is_active: task.downloadSpeed > 0 }"
            title="实时下载速率"
          >
            <icon-arrow-fall class="pill_icon" />
            <span class="tabular_num">{{
              formatSpeed(task.downloadSpeed)
            }}</span>
          </div>

          <div
            class="speed_pill ul"
            :class="{ is_active: task.uploadSpeed > 0 }"
            title="实时上传速率"
          >
            <icon-arrow-rise class="pill_icon" />
            <span class="tabular_num">{{ formatSpeed(task.uploadSpeed) }}</span>
          </div>

          <div class="progress_pill" title="下载完成度">
            <span class="tabular_num">{{ formatPercent(task.progress) }}</span>
          </div>
        </div>
      </div>

      <div v-if="task.errorMessage" class="task_error_alert">
        <icon-exclamation-circle-fill />
        <span>{{ task.errorMessage }}</span>
        <a-button
          size="mini"
          type="outline"
          class="task_retry_btn"
          @click="$emit('retry', task)"
        >
          重试
        </a-button>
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

      <!-- 已完成状态：无缝替换为打开目录，实用且彻底消除布局抖动 -->
      <a-button
        v-if="task.status === 'done'"
        size="medium"
        title="在资源管理器中打开所在目录"
        @click="$emit('open-folder', task)"
      >
        <template #icon><icon-folder /></template>
        打开目录
      </a-button>

      <!-- 已暂停状态：显示继续 -->
      <a-button
        v-else-if="task.status === 'paused'"
        size="medium"
        @click="$emit('resume', task)"
      >
        <template #icon><icon-play-arrow /></template>
        继续
      </a-button>

      <!-- 下载中/元数据阶段：显示暂停 -->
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

defineEmits(["play", "pause", "resume", "remove", "open-folder", "retry"]);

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
.task_meta_bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  color: var(--text-dim);
  flex-wrap: wrap;
  width: 100%;
}

.task_meta_left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-shrink: 0;
}

.task_status_box {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text-sub);
  font-weight: 500;
}

.task_meta_dot {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--line);
  opacity: 0.8;
  flex-shrink: 0;
}

.task_size_box {
  display: flex;
  align-items: center;
  gap: 3px;
  color: var(--text-dim);
}

.size_sep {
  opacity: 0.4;
  margin: 0 1px;
}

.task_peers_box {
  display: flex;
  align-items: center;
  gap: 4px;
}

.task_peers_box .meta_icon {
  font-size: 12px;
  opacity: 0.8;
}

.task_meta_right {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  flex-shrink: 0;
}

/* 自适应精致指标徽章 */
.speed_pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(255, 255, 255, 0.06);
  color: var(--text-dim);
  font-size: 11.5px;
  transition: all var(--transition-fast);
}

.speed_pill.dl.is_active {
  background: rgba(16, 185, 129, 0.08);
  border-color: rgba(16, 185, 129, 0.22);
  color: var(--ok);
}

.speed_pill.ul.is_active {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.12);
  color: var(--text-sub);
}

.pill_icon {
  font-size: 11px;
  flex-shrink: 0;
}

.progress_pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: rgba(255, 125, 0, 0.08);
  border: 1px solid rgba(255, 125, 0, 0.2);
  color: var(--accent);
  font-weight: 600;
  font-size: 11.5px;
}

/* 等宽数字排版，防字符宽度抖动 */
.tabular_num {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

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

.task_retry_btn {
  margin-left: auto;
  flex-shrink: 0;
}
</style>
