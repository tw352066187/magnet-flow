<template>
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
</template>

<script setup>
import { computed } from "vue";
import { Message } from "@arco-design/web-vue";
import { useTorrentStore } from "@renderer/stores/torrent";

const activeTab = defineModel("activeTab", { type: String, required: true });
const selectedHashes = defineModel("selectedHashes", {
  type: Array,
  required: true,
});

const torrentStore = useTorrentStore();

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
</script>

<style scoped>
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

.task_batch_count {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-black);
  background: #ffffff;
  border: 1.5px solid var(--ink-black);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
  padding: 4px 10px;
  border-radius: var(--radius-md);
  white-space: nowrap;
}

.task_batch_bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
</style>
