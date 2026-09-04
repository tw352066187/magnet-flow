<template>
  <article class="task_card">
    <div class="task_main_col">
      <!-- 任务标题行：格式标签 + 文件名 + 快捷工具 -->
      <div class="task_title_row">
        <span class="task_file_badge">{{ fileExt }}</span>
        <span class="task_name">{{ task.name || "正在解析磁力元数据…" }}</span>

        <div class="task_quick_tools">
          <a-tooltip content="打开所在目录" mini>
            <button
              type="button"
              class="quick_tool_btn"
              @click.stop="$emit('open-folder', task)"
            >
              <icon-folder />
            </button>
          </a-tooltip>

          <a-tooltip content="复制特征码 / 磁力链" mini>
            <button
              type="button"
              class="quick_tool_btn"
              @click.stop="onCopyMagnet"
            >
              <icon-copy />
            </button>
          </a-tooltip>
        </div>
      </div>

      <!-- 进度条（黑白墨水胶卷轨） -->
      <div class="task_progress_wrap">
        <a-progress
          :percent="Math.min(1, Math.max(0, Number(task.progress || 0)))"
          :status="task.status === 'error' ? 'danger' : undefined"
          :show-text="false"
          size="medium"
        />
      </div>

      <!-- 两端自适应元数据栏 -->
      <div class="task_meta_bar">
        <!-- 左侧：基础状态与容量信息 -->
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

          <span v-if="task.status !== 'done'" class="task_meta_dot" />

          <div v-if="task.status !== 'done'" class="task_peers_box">
            <icon-user-group class="meta_icon" />
            <span class="tabular_num">{{ task.numPeers || 0 }}</span>
            <span>节点</span>
          </div>
        </div>

        <!-- 右侧：实时网络流速与完成进度 -->
        <div v-if="task.status !== 'done'" class="task_meta_right">
          <div
            class="speed_pill dl"
            :class="{ is_active: task.downloadSpeed > 0 }"
          >
            <icon-arrow-fall class="pill_icon" />
            <span class="tabular_num">{{
              formatSpeed(task.downloadSpeed)
            }}</span>
          </div>

          <div
            class="speed_pill ul"
            :class="{ is_active: task.uploadSpeed > 0 }"
          >
            <icon-arrow-rise class="pill_icon" />
            <span class="tabular_num">{{ formatSpeed(task.uploadSpeed) }}</span>
          </div>

          <div class="progress_pill">
            <span class="tabular_num">{{ formatPercent(task.progress) }}</span>
          </div>
        </div>
      </div>

      <!-- 错误警告提示条 -->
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

    <!-- 右侧操作栏：严格固定宽度 212px，3 槽位标准对齐 -->
    <div class="task_actions">
      <!-- 槽位 1：主行动按钮（固定 80px） -->
      <a-button
        type="primary"
        size="medium"
        class="task_btn_play"
        :disabled="!task.ready"
        @click="$emit('play', task)"
      >
        <template #icon><icon-play-arrow /></template>
        播放
      </a-button>

      <!-- 槽位 2：状态核心操作（固定 80px） -->
      <a-button
        v-if="task.status === 'done'"
        size="medium"
        class="task_btn_secondary"
        @click="$emit('open-external', task)"
      >
        <template #icon><icon-desktop /></template>
        打开
      </a-button>

      <a-button
        v-else-if="task.status === 'paused'"
        size="medium"
        class="task_btn_secondary"
        @click="$emit('resume', task)"
      >
        <template #icon><icon-play-arrow /></template>
        继续
      </a-button>

      <a-button
        v-else-if="task.status === 'error'"
        size="medium"
        class="task_btn_secondary"
        @click="$emit('retry', task)"
      >
        <template #icon><icon-refresh /></template>
        重试
      </a-button>

      <a-button
        v-else
        size="medium"
        class="task_btn_secondary"
        :disabled="!task.ready"
        @click="$emit('pause', task)"
      >
        <template #icon><icon-pause /></template>
        暂停
      </a-button>

      <!-- 槽位 3：任务管理操作（固定 36px 方形危险删除按钮） -->
      <a-popconfirm
        content="确定删除此任务并清除已下载的临时文件吗？"
        ok-text="确认删除"
        cancel-text="取消"
        type="warning"
        @ok="$emit('remove', task, true)"
      >
        <a-button size="medium" status="danger" class="task_btn_delete">
          <template #icon><icon-delete /></template>
        </a-button>
      </a-popconfirm>
    </div>
  </article>
</template>

<script setup>
import { computed } from "vue";
import { Message } from "@arco-design/web-vue";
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

defineEmits([
  "play",
  "pause",
  "resume",
  "remove",
  "open-folder",
  "retry",
  "open-external",
]);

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

function onCopyMagnet() {
  const text =
    props.task.magnetUri ||
    (props.task.infoHash ? `magnet:?xt=urn:btih:${props.task.infoHash}` : "");
  if (text) {
    navigator.clipboard?.writeText(text);
    Message.success("已复制磁力链接至剪贴板");
  } else {
    Message.warning("暂无可用磁力链接");
  }
}
</script>

<style scoped>
/* 标题行快捷工具 */
.task_quick_tools {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  opacity: 0;
  transform: translateX(-4px);
  transition:
    opacity var(--transition-fast),
    transform var(--transition-fast);
  flex-shrink: 0;
  margin-left: auto;
}

.task_card:hover .task_quick_tools {
  opacity: 1;
  transform: translateX(0);
}

.quick_tool_btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--ink-black);
  background: var(--paper-warm);
  color: var(--ink-black);
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 13px;
  box-shadow: 1px 1px 0 var(--shadow-color);
  transform-origin: center center;
  transition:
    transform var(--transition-rubber),
    background var(--transition-fast),
    box-shadow var(--transition-rubber);
}

.quick_tool_btn:hover {
  background: #ffffff;
  transform: translateY(-1px);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
}

.quick_tool_btn:active {
  transform: translateY(1px);
  box-shadow: 0 0 0 transparent;
  transition-duration: 80ms;
}

/* 元数据与流速栏 */
.task_meta_bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
  color: var(--ink-medium);
  flex-wrap: nowrap;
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
  color: var(--ink-black);
  font-weight: 700;
}

.task_meta_dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--ink-black);
  flex-shrink: 0;
}

.task_size_box {
  display: flex;
  align-items: center;
  gap: 3px;
  color: var(--ink-medium);
  font-weight: 600;
}

.size_sep {
  opacity: 0.5;
  margin: 0 1px;
}

.task_peers_box {
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
}

.task_peers_box .meta_icon {
  font-size: 12px;
  color: var(--ink-black);
}

.task_meta_right {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  flex-shrink: 0;
}

/* 橡皮管风格流速药丸与进度标签 */
.speed_pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 78px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--paper-warm);
  border: 1px solid var(--ink-black);
  box-shadow: 1px 1px 0 var(--shadow-color);
  color: var(--ink-medium);
  font-size: 11.5px;
  font-weight: 700;
  transition: all var(--transition-fast);
}

.speed_pill.dl.is_active,
.speed_pill.ul.is_active {
  background: #ffffff;
  color: var(--ink-black);
  border-color: var(--ink-black);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
}

.pill_icon {
  font-size: 11px;
  flex-shrink: 0;
  color: var(--ink-black);
}

.progress_pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 58px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--ink-black);
  border: 1px solid var(--ink-black);
  color: #ffffff;
  font-weight: 800;
  font-size: 11.5px;
  box-shadow: 1px 1px 0 var(--shadow-color);
}

/* 等宽数字排版 */
.tabular_num {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

/* 漫画对话框感错误提示 */
.task_error_alert {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-black);
  background: var(--paper-warm);
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  border: 1.5px solid var(--ink-black);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
}

.task_retry_btn {
  margin-left: auto;
  flex-shrink: 0;
}

/* 按钮尺寸严格锁定与统一（柔和立体质感，消除死黑块） */
.task_btn_play {
  width: 80px;
  min-width: 80px;
  max-width: 80px;
  flex-shrink: 0;
  font-weight: 800 !important;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.task_btn_secondary {
  width: 80px;
  min-width: 80px;
  max-width: 80px;
  flex-shrink: 0;
  font-weight: 800 !important;
  background: #ffffff !important;
  border: 1.5px solid var(--ink-black) !important;
  box-shadow: var(--shadow-comic-xs) !important;
  color: var(--ink-black) !important;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transform-origin: center center;
  transition:
    transform var(--transition-rubber),
    background 120ms ease,
    border-color 120ms ease,
    box-shadow var(--transition-rubber) !important;
}

.task_btn_secondary:hover:not(:disabled) {
  background: var(--paper-warm) !important;
  transform: translateY(-1px) !important;
  box-shadow: var(--shadow-comic-sm) !important;
}

.task_btn_secondary:active:not(:disabled) {
  transform: translateY(1px) !important;
  box-shadow: var(--shadow-comic-press) !important;
  transition-duration: 80ms !important;
}

.task_btn_delete {
  width: 36px;
  min-width: 36px;
  max-width: 36px;
  padding: 0;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #ffffff !important;
  border: 1.5px solid var(--ink-black) !important;
  box-shadow: var(--shadow-comic-xs) !important;
  color: var(--ink-black) !important;
  font-size: 15px !important;
  transform-origin: center center;
  transition:
    transform var(--transition-rubber),
    background 120ms ease,
    border-color 120ms ease,
    box-shadow var(--transition-rubber) !important;
}

.task_btn_delete:hover {
  background: var(--paper-warm) !important;
  transform: translateY(-1px) !important;
  box-shadow: var(--shadow-comic-sm) !important;
}

.task_btn_delete:active {
  transform: translateY(1px) !important;
  box-shadow: var(--shadow-comic-press) !important;
  transition-duration: 80ms !important;
}
</style>
