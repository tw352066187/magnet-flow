<template>
  <section>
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

    <MagnetInput
      ref="magnetInputRef"
      :adding="torrentStore.adding"
      @add="onAdd"
    />

    <div v-if="torrentStore.tasks.length" class="task_section">
      <div class="task_section_header">
        <div class="task_section_left">
          <span class="task_section_title">播放任务列表</span>
          <span class="task_count_badge"
            >{{ torrentStore.tasks.length }} 个任务</span
          >
        </div>

        <div v-if="selectedHashes.length" class="task_batch_bar">
          <span class="task_batch_count">已选 {{ selectedHashes.length }}</span>
          <a-button size="mini" @click="toggleSelectAll">
            {{ isAllSelected ? "取消全选" : "全选" }}
          </a-button>
          <a-button
            size="mini"
            :disabled="!pausableSelected.length"
            @click="onBatchPause"
          >
            <template #icon><icon-pause /></template>
            暂停
          </a-button>
          <a-button
            size="mini"
            :disabled="!resumableSelected.length"
            @click="onBatchResume"
          >
            <template #icon><icon-download /></template>
            下载
          </a-button>
          <a-popconfirm
            :content="`确定删除选中的 ${selectedHashes.length} 个任务并清除已下载的临时文件吗？`"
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
        </div>
      </div>

      <div class="task_list">
        <TaskCard
          v-for="task in torrentStore.tasks"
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
        />
      </div>
    </div>

    <!-- 暂无任务的优雅复古空状态 -->
    <div v-else class="empty_state magnet_box">
      <div class="empty_icon_box">
        <icon-download />
      </div>
      <div class="empty_title">暂无正在进行的播放任务</div>
      <div class="empty_desc">
        在上方粘贴磁力链接，或点击「填入 Sintel 样片 /
        测试磁力」即可快速体验秒级边下边播。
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

const selectedTasks = computed(() =>
  torrentStore.tasks.filter((task) =>
    selectedHashes.value.includes(task.infoHash),
  ),
);

const isAllSelected = computed(
  () =>
    torrentStore.tasks.length > 0 &&
    selectedHashes.value.length === torrentStore.tasks.length,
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
  selectedTasks.value.filter((task) => task.status === "paused"),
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

function toggleSelectAll() {
  if (isAllSelected.value) {
    selectedHashes.value = [];
    return;
  }
  selectedHashes.value = torrentStore.tasks.map((task) => task.infoHash);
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
  const hashes = [...selectedHashes.value];
  const results = await Promise.allSettled(
    hashes.map((hash) => torrentStore.removeTorrent(hash, true)),
  );
  selectedHashes.value = [];
  summarizeBatch(results, "已删除选中任务");
}

async function onAdd(magnetUri, playNow) {
  try {
    const task = await torrentStore.addMagnet(magnetUri);
    magnetInputRef.value?.clearDraft();
    if (playNow && task.infoHash) {
      goPlay(task);
      if (!task.streamUrl) {
        Message.info("正在获取元数据，就绪后自动起播");
      }
    } else {
      Message.success("已加入任务列表");
    }
  } catch (error) {
    Message.error(error.message || "添加失败");
  }
}

async function goPlay(task) {
  try {
    await openPlayer(task);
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
</script>

<style scoped>
.task_section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.task_section_header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 4px;
  min-height: 32px;
}

.task_section_left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.task_section_title {
  font-size: 16px;
  font-weight: 800;
  color: var(--ink-black);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.task_count_badge,
.task_batch_count {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-black);
  background: #ffffff;
  border: 1px solid var(--ink-black);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
  padding: 2px 10px;
  border-radius: var(--radius-full);
  white-space: nowrap;
}

.task_batch_bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.page_title_icon {
  color: var(--ink-black);
  filter: drop-shadow(2px 2px 0 var(--paper-warm));
}
</style>
