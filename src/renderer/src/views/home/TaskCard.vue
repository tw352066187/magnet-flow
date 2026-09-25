<template>
  <article
    class="task_card"
    :class="{ is_selected: selected }"
    :data-hash="task.infoHash"
  >
    <label class="task_check_wrap pdt" @click.stop>
      <a-checkbox v-model="selected" />
    </label>

    <div class="task_main_col">
      <!-- 任务标题行：格式标签 + 文件名 -->
      <div class="task_title_row">
        <span class="task_file_badge">{{ fileExt }}</span>
        <span class="task_name">{{ task.name || "正在解析磁力元数据…" }}</span>
        <button
          v-if="selectedVideos.length > 1"
          type="button"
          class="task_video_count"
          :aria-expanded="filesExpanded"
          @click.stop="filesExpanded = !filesExpanded"
        >
          {{ selectedVideos.length }} 个视频
          <icon-down
            class="task_video_chevron"
            :class="{ is_open: filesExpanded }"
          />
        </button>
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

        <time
          v-if="task.status === 'done' && completedTime"
          class="task_done_time"
          :datetime="completedTime.iso"
          :title="completedTime.exact"
        >
          <icon-clock-circle class="meta_icon" />
          <span>完成于 {{ completedTime.label }}</span>
        </time>
        <span
          v-else-if="task.status === 'done'"
          class="task_done_time"
          title="没有记录到完成时间"
        >
          <icon-clock-circle class="meta_icon" />
          <span>完成时间未知</span>
        </span>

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
          @click="onRetry"
        >
          重试
        </a-button>
      </div>

      <div
        v-if="selectedVideos.length > 1 && filesExpanded"
        class="task_file_list"
      >
        <div
          v-for="file in selectedVideos"
          :key="file.index"
          class="task_file_row"
        >
          <span class="task_file_name" :title="file.path || file.name">{{
            displayFileName(file)
          }}</span>
          <span class="task_file_status" :class="`is_${fileStatus(file)}`">
            <i class="status_dot" :class="`is_${fileStatus(file)}`" />
            {{ fileStatusText(file) }}
          </span>
          <span class="task_file_progress tabular_num">{{
            formatPercent(fileProgress(file))
          }}</span>
          <button
            v-if="fileStatus(file) !== 'done'"
            type="button"
            class="task_file_ctrl"
            :disabled="!task.ready"
            @click.stop="onToggleFile(file)"
          >
            <icon-play-arrow v-if="fileStatus(file) === 'paused'" />
            <icon-pause v-else />
            {{ fileStatus(file) === "paused" ? "继续" : "暂停" }}
          </button>
          <button
            type="button"
            class="task_file_play"
            :disabled="!task.ready"
            @click.stop="onPlay(file.index)"
          >
            <icon-play-arrow />
            播放
          </button>
          <a-popconfirm
            content="确定删除此分集并清除已下载文件吗？"
            ok-text="删除"
            cancel-text="取消"
            type="warning"
            @ok="onRemoveFile(file.index)"
          >
            <button type="button" class="task_file_delete" @click.stop>
              <icon-delete />
            </button>
          </a-popconfirm>
        </div>
      </div>
    </div>

    <!-- 右侧操作栏：严格固定宽度 212px，3 槽位标准对齐 -->
    <div class="task_actions pdt">
      <!-- 槽位 1：主行动按钮（固定 80px） -->
      <a-button
        type="primary"
        size="medium"
        class="task_btn_play"
        :disabled="!task.ready"
        @click="onPlay()"
      >
        <template #icon><icon-play-arrow /></template>
        播放
      </a-button>

      <!-- 槽位 2：状态核心操作（固定 80px） -->
      <a-button
        v-if="task.status === 'done'"
        size="medium"
        class="task_btn_secondary"
        @click="onOpenExternal"
      >
        <template #icon><icon-desktop /></template>
        打开
      </a-button>

      <a-button
        v-else-if="task.needsFilePick && !task.filePickConfirmed"
        size="medium"
        class="task_btn_secondary"
        disabled
      >
        选片中
      </a-button>

      <a-button
        v-else-if="task.status === 'error'"
        size="medium"
        class="task_btn_secondary"
        @click="onRetry"
      >
        <template #icon><icon-refresh /></template>
        重试
      </a-button>

      <a-button
        v-else-if="showTaskResume"
        size="medium"
        class="task_btn_secondary"
        @click="onResume"
      >
        <template #icon><icon-play-arrow /></template>
        继续
      </a-button>

      <a-button
        v-else-if="incompleteVideos.length"
        size="medium"
        class="task_btn_secondary"
        :disabled="!task.ready"
        @click="onPause"
      >
        <template #icon><icon-pause /></template>
        暂停
      </a-button>

      <a-button
        v-else
        size="medium"
        class="task_btn_secondary"
        @click="onOpenExternal"
      >
        <template #icon><icon-desktop /></template>
        打开
      </a-button>

      <!-- 槽位 3：任务管理操作（固定 36px 方形危险删除按钮） -->
      <a-popconfirm
        content="确定删除此任务并清除已下载的临时文件吗？"
        ok-text="确认删除"
        cancel-text="取消"
        type="warning"
        @ok="onRemove"
      >
        <a-button size="medium" status="danger" class="task_btn_delete">
          <template #icon><icon-delete /></template>
        </a-button>
      </a-popconfirm>
    </div>
  </article>
</template>

<script setup>
import { computed, ref } from "vue";
import { Message, Modal } from "@arco-design/web-vue";
import {
  formatBytes,
  formatCompletedAt,
  formatPercent,
  formatSpeed,
  STATUS_TEXT,
} from "@renderer/utils/format";
import { openExternal } from "@renderer/utils/player";
import { usePlayMagnet } from "@renderer/composables/usePlayMagnet";
import { useTorrentStore } from "@renderer/stores/torrent";

const props = defineProps({
  task: {
    type: Object,
    required: true,
  },
});

const selected = defineModel("selected", {
  type: Boolean,
  default: false,
});

const torrentStore = useTorrentStore();
const { goPlay } = usePlayMagnet();
const filesExpanded = ref(false);

const selectedVideos = computed(() => {
  const videos = props.task.videos || [];
  const indexes = props.task.selectedFileIndexes;
  if (!Array.isArray(indexes) || !indexes.length) {
    return videos;
  }
  const allowed = new Set(indexes);
  return videos.filter((file) => allowed.has(file.index));
});

const incompleteVideos = computed(() =>
  selectedVideos.value.filter((file) => fileStatus(file) !== "done"),
);

const showTaskResume = computed(() => {
  // 任务级已暂停时直接显示「继续」，避免启动瞬间分集状态还没跟上
  if (
    props.task.status === "paused" &&
    !(props.task.needsFilePick && !props.task.filePickConfirmed)
  ) {
    return true;
  }
  return incompleteVideos.value.some((file) => fileStatus(file) === "paused");
});

const statusText = computed(
  () => STATUS_TEXT[props.task.status] || props.task.status,
);

const completedTime = computed(() => formatCompletedAt(props.task.completedAt));

const fileExt = computed(() => {
  const name = props.task.selectedFileName || props.task.name || "";
  const ext = name.split(".").pop();
  if (ext && ext.length <= 4 && ext !== name) {
    return ext.toUpperCase();
  }
  return "VIDEO";
});

function displayFileName(file) {
  const name = file.path || file.name || "";
  return name.split(/[/\\]/).pop() || name;
}

function fileProgress(file) {
  const length = Number(file.length) || 0;
  if (length <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, (Number(file.downloaded) || 0) / length));
}

function fileStatus(file) {
  return file.status || "downloading";
}

function fileStatusText(file) {
  return STATUS_TEXT[fileStatus(file)] || fileStatus(file);
}

async function onPlay(fileIndex) {
  try {
    await goPlay(props.task, fileIndex);
  } catch (error) {
    Message.error(error.message || "无法打开播放窗口");
  }
}

async function onPause() {
  try {
    await torrentStore.pauseTorrent(props.task.infoHash);
  } catch (error) {
    Message.error(error.message || "暂停失败");
  }
}

async function onResume() {
  try {
    await torrentStore.resumeTorrent(props.task.infoHash);
  } catch (error) {
    Message.error(error.message || "恢复失败");
  }
}

async function onRetry() {
  try {
    await torrentStore.retryTorrent(props.task.infoHash);
    Message.info("正在重新连接并获取元数据…");
  } catch (error) {
    Message.error(error.message || "重试失败");
  }
}

async function onOpenExternal() {
  try {
    await openExternal(props.task);
    Message.success("已调起外部播放器");
  } catch (error) {
    Message.error(error.message || "无法打开外部播放器，请在设置中指定路径");
  }
}

async function onRemove() {
  try {
    await torrentStore.removeTorrent(props.task.infoHash, true);
    Message.success("任务已移除");
  } catch (error) {
    Modal.error({ title: "删除失败", content: error.message });
  }
}

async function onToggleFile(file) {
  try {
    if (fileStatus(file) === "paused") {
      await torrentStore.resumeFile(props.task.infoHash, file.index);
      return;
    }
    await torrentStore.pauseFile(props.task.infoHash, file.index);
  } catch (error) {
    Message.error(
      error.message ||
        (fileStatus(file) === "paused" ? "继续分集失败" : "暂停分集失败"),
    );
  }
}

async function onRemoveFile(fileIndex) {
  try {
    await torrentStore.removeFile(props.task.infoHash, fileIndex);
  } catch (error) {
    Message.error(error.message || "删除分集失败");
  }
}
</script>

<style scoped>
.task_card {
  height: auto;
  align-items: start;
}

.task_card:hover {
  border-color: var(--ink-dark);
  box-shadow: var(--shadow-comic-hover);
}

.task_card:active {
  box-shadow: var(--shadow-comic);
}

.task_card.is_selected {
  background: var(--paper-warm);
}
.pdt {
  padding-top: 25px;
}
.task_check_wrap {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  align-self: stretch;
  cursor: pointer;
  padding: 2px 2px 0;
}

.task_check_wrap :deep(.arco-checkbox) {
  padding: 0;
}

.task_check_wrap :deep(.arco-checkbox-icon) {
  width: 16px;
  height: 16px;
  border: 1.5px solid var(--ink-black);
  border-radius: 4px;
  background: #ffffff;
}

.task_check_wrap :deep(.arco-checkbox-checked .arco-checkbox-icon) {
  background: var(--ink-black);
  border-color: var(--ink-black);
}

/* 元数据与流速栏 */
.task_meta_bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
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

.task_done_time {
  display: flex;
  align-items: center;
  align-self: center;
  gap: 4px;
  margin-left: auto;
  flex-shrink: 0;
  color: var(--ink-medium);
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

.task_done_time :deep(.arco-icon) {
  display: block;
  width: 13px;
  height: 13px;
  font-size: 13px;
  vertical-align: 0;
  flex-shrink: 0;
  color: var(--ink-black);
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
  font-size: 12px;
  font-weight: 700;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    box-shadow var(--transition-fast),
    color var(--transition-fast);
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
  font-size: 12px;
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
  transition:
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    background 120ms ease,
    border-color 120ms ease !important;
}

.task_btn_secondary:hover:not(:disabled) {
  background: var(--paper-warm) !important;
  box-shadow: var(--shadow-comic) !important;
}

.task_btn_secondary:active:not(:disabled) {
  box-shadow: var(--comic-btn-press-shadow) !important;
  transition-duration: var(--comic-btn-press-duration) !important;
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
  transition:
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    background 120ms ease,
    border-color 120ms ease !important;
}

.task_btn_delete:hover {
  background: var(--paper-warm) !important;
  box-shadow: var(--shadow-comic) !important;
}

.task_btn_delete:active {
  box-shadow: var(--comic-btn-press-shadow) !important;
  transition-duration: var(--comic-btn-press-duration) !important;
}

.task_video_count {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: var(--radius-sm);
  border: 1.5px solid var(--ink-black);
  background: var(--paper-warm);
  color: var(--ink-black);
  cursor: pointer;
  line-height: 1.2;
}

.task_video_count:hover {
  background: #ffffff;
}

.task_video_chevron {
  font-size: 12px;
  transition: transform 160ms ease;
}

.task_video_chevron.is_open {
  transform: rotate(180deg);
}

.task_file_list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
}

.task_file_row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto auto auto auto;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  border: 1.5px solid var(--ink-black);
  border-radius: var(--radius-sm);
  background: #ffffff;
  box-shadow: var(--shadow-comic-xs);
  text-align: left;
  color: var(--ink-black);
}

.task_file_status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-medium);
  white-space: nowrap;
}

.task_file_status.is_downloading,
.task_file_status.is_stalled {
  color: var(--ink-black);
}

.task_file_status.is_done {
  color: var(--ink-black);
}

.task_file_ctrl,
.task_file_play,
.task_file_delete {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  flex-shrink: 0;
  min-width: 52px;
  padding: 3px 8px;
  border: 1.5px solid var(--ink-black);
  border-radius: var(--radius-sm);
  background: #ffffff;
  box-shadow: var(--shadow-comic-xs);
  color: var(--ink-black);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.task_file_ctrl:hover:not(:disabled),
.task_file_play:hover:not(:disabled),
.task_file_delete:hover {
  background: var(--paper-warm);
}

.task_file_delete {
  min-width: 32px;
  padding: 3px 6px;
}

.task_file_ctrl:disabled,
.task_file_play:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.task_file_name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 700;
}

.task_file_progress {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-medium);
}
</style>
