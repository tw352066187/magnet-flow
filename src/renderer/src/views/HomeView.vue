<template>
  <section class="page_view">
    <header class="page_header">
      <h1 class="page_title">
        <icon-play-circle-fill class="page_title_icon" />
        <span>磁力边下边播</span>
      </h1>
      <p class="page_desc">
        粘贴磁力链接或种子特征码，内置高性能 mpv 渲染内核，支持 MKV、MP4、HEVC
        等多格式即刻起播。
      </p>
    </header>

    <div class="page_body">
      <MagnetInput
        ref="magnetInputRef"
        :adding="torrentStore.adding"
        @add="onAdd"
      />

      <div v-if="torrentStore.tasks.length" class="task_section">
        <div class="task_section_header">
          <div class="task_tabs" role="tablist">
            <button
              type="button"
              class="task_tab"
              :class="{ is_active: activeTab === 'downloading' }"
              role="tab"
              :aria-selected="activeTab === 'downloading'"
              @click="activeTab = 'downloading'"
            >
              正在下载
              <span class="task_tab_count">{{ downloadingTasks.length }}</span>
            </button>
            <button
              type="button"
              class="task_tab"
              :class="{ is_active: activeTab === 'done' }"
              role="tab"
              :aria-selected="activeTab === 'done'"
              @click="activeTab = 'done'"
            >
              已完成
              <span class="task_tab_count">{{ doneTasks.length }}</span>
            </button>
          </div>
          <div class="task_header_actions">
            <div v-if="visibleSelectedHashes.length" class="task_batch_bar">
              <a-button
                v-if="activeTab === 'downloading'"
                size="mini"
                :disabled="!pausableSelected.length"
                @click="onBatchPause"
              >
                <template #icon><icon-pause /></template>
                暂停
              </a-button>
              <a-button
                v-if="activeTab === 'downloading'"
                size="mini"
                :disabled="!resumableSelected.length"
                @click="onBatchResume"
              >
                <template #icon><icon-download /></template>
                下载
              </a-button>
              <a-popconfirm
                :content="`确定删除选中的 ${visibleSelectedHashes.length} 个任务并清除已下载的临时文件吗？`"
                ok-text="确认删除"
                cancel-text="取消"
                type="warning"
                @ok="onBatchRemove"
              >
                <a-button size="mini" status="danger">
                  <template #icon><icon-delete /></template>
                  删除
                </a-button>
              </a-popconfirm>
              <span class="task_batch_count"
                >已选 {{ visibleSelectedHashes.length }}</span
              >
            </div>
            <label v-if="visibleTasks.length" class="task_select_all">
              <a-checkbox
                :model-value="isAllSelected"
                :indeterminate="isPartialSelected"
                @change="onSelectAllChange"
              />
              <span>全选</span>
            </label>
          </div>
        </div>

        <div v-if="visibleTasks.length" class="task_list">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.infoHash"
            :task="task"
            :selected="isSelected(task.infoHash)"
            @update:selected="(value) => setSelected(task.infoHash, value)"
            @play="goPlay"
            @pause="onPause"
            @resume="onResume"
            @remove="onRemove"
            @retry="onRetry"
            @open-external="onOpenExternal"
            @pause-file="onPauseFile"
            @resume-file="onResumeFile"
            @remove-file="onRemoveFile"
          />
        </div>

        <!-- Tab 切换空状态（复古漫画纸张卡片） -->
        <div v-else class="task_tab_empty">
          <div class="task_empty_tape">
            {{
              activeTab === "done"
                ? "ARCHIVE EMPTY"
                : doneTasks.length
                  ? "ALL TRANSFERS FINISHED"
                  : "STANDBY"
            }}
          </div>

          <div
            class="task_empty_icon_box"
            :class="{ is_done: activeTab === 'done' }"
          >
            <icon-check-circle-fill v-if="activeTab === 'done'" />
            <icon-cloud-download v-else-if="doneTasks.length" />
            <icon-download v-else />
          </div>

          <div class="task_empty_title">
            {{
              activeTab === "done"
                ? downloadingTasks.length
                  ? "还没有已完成的任务"
                  : "暂无已完成的视频任务"
                : doneTasks.length
                  ? "所有下载任务已全部就绪"
                  : "当前没有正在下载的任务"
            }}
          </div>

          <div class="task_empty_desc">
            <template v-if="activeTab === 'downloading'">
              <span v-if="doneTasks.length">
                当前下载队列已清空，已有
                <strong>{{ doneTasks.length }}</strong>
                个视频完成下载，可切换查看即刻播放，或在上方粘贴新磁力继续添加。
              </span>
              <span v-else>
                在上方粘贴磁力链接或种子特征码，内置高性能内核解析后即可秒级起播并加入下载队列。
              </span>
            </template>
            <template v-else>
              <span v-if="downloadingTasks.length">
                当前有
                <strong>{{ downloadingTasks.length }}</strong>
                个任务正在后台全力传输中，下载完成后将自动归档至已完成列表。
              </span>
              <span v-else>
                下载完成的视频将会在此留存，方便随时离线回放与文件管理。
              </span>
            </template>
          </div>

          <div class="task_empty_actions">
            <a-button
              v-if="activeTab === 'downloading' && doneTasks.length"
              type="primary"
              size="medium"
              class="task_empty_btn"
              @click="activeTab = 'done'"
            >
              <template #icon><icon-check-circle /></template>
              前往已完成任务 ({{ doneTasks.length }})
              <template #suffix><icon-arrow-right /></template>
            </a-button>

            <a-button
              v-else-if="activeTab === 'done' && downloadingTasks.length"
              type="primary"
              size="medium"
              class="task_empty_btn"
              @click="activeTab = 'downloading'"
            >
              <template #icon><icon-download /></template>
              查看正在下载 ({{ downloadingTasks.length }})
              <template #suffix><icon-arrow-right /></template>
            </a-button>

            <a-button
              size="medium"
              class="task_empty_btn"
              @click="onFillTestMagnet"
            >
              <template #icon><icon-play-arrow /></template>
              填入测试磁力试播
            </a-button>
          </div>
        </div>
      </div>

      <!-- 暂无任务的优雅复古空状态 -->
      <div v-else class="empty_state magnet_box">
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
            @click="onFillSample"
          >
            <template #icon><icon-play-arrow /></template>
            填入 Sintel 样片体验
          </a-button>
          <a-button
            size="medium"
            class="empty_btn"
            @click="onPasteFromClipboard"
          >
            <template #icon><icon-copy /></template>
            从剪贴板粘贴
          </a-button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { Message, Modal } from "@arco-design/web-vue";
import MagnetInput from "@renderer/components/MagnetInput.vue";
import TaskCard from "@renderer/components/TaskCard.vue";
import { useTorrentStore } from "@renderer/stores/torrent";
import { openExternal, openPlayer } from "@renderer/utils/player";

const torrentStore = useTorrentStore();
const magnetInputRef = ref(null);
const selectedHashes = ref([]);
const activeTab = ref("downloading");

const downloadingTasks = computed(() =>
  torrentStore.tasks.filter((task) => task.status !== "done"),
);

const doneTasks = computed(() =>
  torrentStore.tasks.filter((task) => task.status === "done"),
);

const visibleTasks = computed(() =>
  activeTab.value === "done" ? doneTasks.value : downloadingTasks.value,
);

const visibleSelectedHashes = computed(() => {
  const visible = new Set(visibleTasks.value.map((task) => task.infoHash));
  return selectedHashes.value.filter((hash) => visible.has(hash));
});

const selectedTasks = computed(() =>
  visibleTasks.value.filter((task) =>
    selectedHashes.value.includes(task.infoHash),
  ),
);

const isAllSelected = computed(
  () =>
    visibleTasks.value.length > 0 &&
    visibleSelectedHashes.value.length === visibleTasks.value.length,
);

const isPartialSelected = computed(
  () =>
    visibleSelectedHashes.value.length > 0 &&
    visibleSelectedHashes.value.length < visibleTasks.value.length,
);

const pausableSelected = computed(() =>
  selectedTasks.value.filter(
    (task) =>
      task.ready &&
      task.status !== "paused" &&
      task.status !== "done" &&
      task.status !== "error",
  ),
);

const resumableSelected = computed(() =>
  selectedTasks.value.filter(
    (task) => task.status === "paused" && !task.needsFilePick,
  ),
);

watch(
  () => torrentStore.tasks.map((task) => task.infoHash),
  (hashes) => {
    const alive = new Set(hashes);
    selectedHashes.value = selectedHashes.value.filter((hash) =>
      alive.has(hash),
    );
  },
);

function isSelected(infoHash) {
  return selectedHashes.value.includes(infoHash);
}

function setSelected(infoHash, value) {
  if (value) {
    if (!selectedHashes.value.includes(infoHash)) {
      selectedHashes.value = [...selectedHashes.value, infoHash];
    }
    return;
  }
  selectedHashes.value = selectedHashes.value.filter(
    (hash) => hash !== infoHash,
  );
}

function onSelectAllChange(checked) {
  if (checked) {
    const visibleHashes = visibleTasks.value.map((task) => task.infoHash);
    selectedHashes.value = [
      ...new Set([...selectedHashes.value, ...visibleHashes]),
    ];
    return;
  }
  const visible = new Set(visibleTasks.value.map((task) => task.infoHash));
  selectedHashes.value = selectedHashes.value.filter(
    (hash) => !visible.has(hash),
  );
}

function summarizeBatch(results, successText) {
  const failed = results.filter((item) => item.status === "rejected");
  const okCount = results.length - failed.length;
  if (failed.length && okCount) {
    Message.warning(
      `${successText} ${okCount} 项，失败 ${failed.length} 项：${failed[0].reason?.message || "未知错误"}`,
    );
    return;
  }
  if (failed.length) {
    Message.error(failed[0].reason?.message || "批量操作失败");
    return;
  }
  Message.success(successText);
}

async function onBatchPause() {
  const results = await Promise.allSettled(
    pausableSelected.value.map((task) =>
      torrentStore.pauseTorrent(task.infoHash),
    ),
  );
  summarizeBatch(results, "已暂停选中任务");
}

async function onBatchResume() {
  const results = await Promise.allSettled(
    resumableSelected.value.map((task) =>
      torrentStore.resumeTorrent(task.infoHash),
    ),
  );
  summarizeBatch(results, "已开始下载选中任务");
}

async function onBatchRemove() {
  const hashes = [...visibleSelectedHashes.value];
  const results = await Promise.allSettled(
    hashes.map((hash) => torrentStore.removeTorrent(hash, true)),
  );
  const removed = new Set(hashes);
  selectedHashes.value = selectedHashes.value.filter(
    (hash) => !removed.has(hash),
  );
  summarizeBatch(results, "已删除选中任务");
}

async function onAdd(magnetUri, playNow) {
  try {
    const task = await torrentStore.addMagnet(magnetUri);
    magnetInputRef.value?.clearDraft();
    activeTab.value = "downloading";
    if (playNow && task.infoHash) {
      if (task.needsFilePick || task.status === "metadata" || !task.ready) {
        torrentStore.requestPlayAfterPick(task.infoHash);
        Message.info(
          task.needsFilePick
            ? task.filePickConfirmed
              ? "请选择要追加的视频，就绪后自动起播"
              : "请选择要下载的视频"
            : "正在获取元数据，就绪后自动起播",
        );
        return;
      }
      goPlay(task);
    } else if (task.needsFilePick) {
      Message.info(
        task.reused
          ? task.filePickConfirmed
            ? "任务已在列表中，请选择要追加的视频"
            : "任务已在列表中，请选择要下载的视频"
          : "请选择要下载的视频",
      );
    } else if (task.reused) {
      Message.info("该任务已在列表中");
    } else {
      Message.success("已加入任务列表");
    }
  } catch (error) {
    Message.error(error.message || "添加失败");
  }
}

async function goPlay(task, fileIndex) {
  try {
    const index =
      fileIndex == null ? task.selectedFileIndex : Number(fileIndex);
    if (
      Number.isFinite(index) &&
      index >= 0 &&
      index !== task.selectedFileIndex
    ) {
      await torrentStore.selectFile(task.infoHash, index);
    }
    await openPlayer(task, index);
  } catch (error) {
    Message.error(error.message || "无法打开播放窗口");
  }
}

async function onPause(task) {
  try {
    await torrentStore.pauseTorrent(task.infoHash);
  } catch (error) {
    Message.error(error.message || "暂停失败");
  }
}

async function onResume(task) {
  try {
    await torrentStore.resumeTorrent(task.infoHash);
  } catch (error) {
    Message.error(error.message || "恢复失败");
  }
}

async function onPauseFile(task, fileIndex) {
  try {
    await torrentStore.pauseFile(task.infoHash, fileIndex);
  } catch (error) {
    Message.error(error.message || "暂停分集失败");
  }
}

async function onResumeFile(task, fileIndex) {
  try {
    await torrentStore.resumeFile(task.infoHash, fileIndex);
  } catch (error) {
    Message.error(error.message || "继续分集失败");
  }
}

async function onRemoveFile(task, fileIndex) {
  try {
    await torrentStore.removeFile(task.infoHash, fileIndex);
  } catch (error) {
    Message.error(error.message || "删除分集失败");
  }
}

async function onRetry(task) {
  try {
    await torrentStore.retryTorrent(task.infoHash);
    Message.info("正在重新连接并获取元数据…");
  } catch (error) {
    Message.error(error.message || "重试失败");
  }
}

async function onOpenExternal(task) {
  try {
    await openExternal(task);
    Message.success("已调起外部播放器");
  } catch (error) {
    Message.error(error.message || "无法打开外部播放器，请在设置中指定路径");
  }
}

async function onRemove(task, deleteFiles) {
  try {
    await torrentStore.removeTorrent(task.infoHash, deleteFiles);
    Message.success("任务已移除");
  } catch (error) {
    Modal.error({ title: "删除失败", content: error.message });
  }
}

function onFillTestMagnet() {
  magnetInputRef.value?.fillTest();
}

function onFillSample() {
  magnetInputRef.value?.fillSample();
}

function onPasteFromClipboard() {
  magnetInputRef.value?.handlePaste();
}
</script>

<style scoped>
.task_section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.task_section_header {
  position: sticky;
  top: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 -8px;
  padding: 0px 8px 15px;
  min-height: 32px;
  background-color: var(--paper-base);
  background-image: radial-gradient(
    rgba(37, 40, 48, 0.04) 1px,
    transparent 1px
  );
  background-size: 16px 16px;
}

.task_tabs {
  display: inline-flex;
  align-items: center;
  gap: 0;
  border: 1.5px solid var(--ink-black);
  border-radius: var(--radius-md);
  overflow: hidden;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
  background: #ffffff;
}

.task_tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 6px 14px;
  border: none;
  border-right: 1.5px solid var(--ink-black);
  background: #ffffff;
  color: var(--ink-medium);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  letter-spacing: 0.02em;
}

.task_tab:last-child {
  border-right: none;
}

.task_tab.is_active {
  background: var(--ink-black);
  color: #ffffff;
}

.task_tab_count {
  min-width: 18px;
  padding: 0 5px;
  border-radius: var(--radius-full);
  font-size: 11px;
  font-weight: 800;
  line-height: 18px;
  text-align: center;
  background: var(--paper-warm);
  color: var(--ink-black);
}

.task_tab.is_active .task_tab_count {
  background: #ffffff;
  color: var(--ink-black);
}

.task_header_actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.task_select_all {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-black);
  user-select: none;
}

.task_select_all :deep(.arco-checkbox) {
  padding: 0;
}

.task_select_all :deep(.arco-checkbox-icon) {
  width: 16px;
  height: 16px;
  border: 1.5px solid var(--ink-black);
  border-radius: 4px;
  background: #ffffff;
}

.task_select_all :deep(.arco-checkbox-checked .arco-checkbox-icon),
.task_select_all :deep(.arco-checkbox-indeterminate .arco-checkbox-icon) {
  background: var(--ink-black);
  border-color: var(--ink-black);
}

.task_count_badge,
.task_batch_count {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-black);
  background: #ffffff;
  border: 1.5px solid var(--ink-black);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
  padding: 3.5px 10px;
  border-radius: var(--radius-md);
  white-space: nowrap;
}

.task_batch_bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.task_tab_empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 38px 24px 34px;
  background-color: #ffffff;
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 16px 16px;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic);
  position: relative;
  overflow: hidden;
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease;
}

.task_tab_empty:hover {
  border-color: var(--ink-dark);
  box-shadow: var(--shadow-comic-hover);
}

.task_empty_tape {
  position: absolute;
  top: 14px;
  right: 16px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-black);
  background: var(--paper-warm);
  border: 1.5px solid var(--ink-black);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
  padding: 3px 9px;
  border-radius: 4px;
  transform: rotate(1.2deg);
  pointer-events: none;
  z-index: 2;
}

.task_empty_icon_box {
  width: 58px;
  height: 58px;
  border-radius: var(--radius-lg);
  background: var(--paper-warm);
  border: var(--border-ink-thick);
  box-shadow: var(--shadow-comic-sm);
  display: grid;
  place-items: center;
  font-size: 26px;
  color: var(--ink-black);
  margin-bottom: 14px;
  transform: rotate(-3deg);
  transition:
    transform var(--anim-pop-duration) var(--ease-pop),
    box-shadow 180ms ease;
  position: relative;
  z-index: 1;
}

.task_empty_icon_box.is_done {
  transform: rotate(3deg);
}

.task_tab_empty:hover .task_empty_icon_box {
  transform: rotate(0deg) scale(1.08);
  box-shadow: var(--shadow-comic);
}

.task_empty_title {
  font-size: 16px;
  font-weight: 800;
  color: var(--ink-black);
  letter-spacing: 0.02em;
  margin-bottom: 6px;
  position: relative;
  z-index: 1;
}

.task_empty_desc {
  font-size: 13px;
  color: var(--ink-medium);
  max-width: 450px;
  line-height: 1.6;
  font-weight: 500;
  margin-bottom: 20px;
  position: relative;
  z-index: 1;
}

.task_empty_desc strong {
  color: var(--ink-black);
  font-weight: 800;
}

.task_empty_actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
  position: relative;
  z-index: 1;
}

.task_empty_btn {
  font-weight: 800 !important;
}

.page_title_icon {
  color: var(--ink-black);
  filter: drop-shadow(2px 2px 0 var(--paper-warm));
}
</style>
