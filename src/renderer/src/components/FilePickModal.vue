<template>
  <a-modal
    :visible="Boolean(task)"
    modal-class="pick_modal"
    :ok-text="okText"
    :ok-button-props="{ disabled: !canConfirm || confirming }"
    :confirm-loading="confirming"
    unmount-on-close
    render-to-body
    :mask-closable="false"
    title-align="start"
    width="640px"
    @before-ok="onBeforeOk"
    @cancel="onCancel"
  >
    <template #title>
      <span class="pick_modal_title" :title="modalTitle">{{ modalTitle }}</span>
    </template>

    <div v-if="task" class="pick_body">
      <div v-if="isMerge" class="pick_hint">
        已加入的分集会保留，勾选新文件后追加到当前任务。
      </div>
      <div class="pick_toolbar" @click="onToggleAll(!isAllSelected)">
        <a-checkbox
          :model-value="isAllSelected"
          :indeterminate="isPartialSelected"
          @click.stop="onToggleAll(!isAllSelected)"
        />
        <span class="pick_toolbar_label">{{
          isMerge ? "全选剩余" : "全选"
        }}</span>
        <span class="pick_toolbar_meta">
          <template v-if="isMerge">
            已加入 {{ lockedIndexes.length }} · 追加 {{ addedCount }} ·
            {{ formatBytes(addedBytes) }}
          </template>
          <template v-else>
            已选 {{ selectedIndexes.length }}/{{ videos.length }} ·
            {{ formatBytes(selectedBytes) }}
          </template>
        </span>
      </div>

      <div class="pick_list">
        <div
          v-for="file in videos"
          :key="file.index"
          class="pick_row"
          :class="{
            is_checked: selectedIndexes.includes(file.index),
            is_locked: isLocked(file.index),
          }"
          @click="onToggle(file.index)"
        >
          <a-checkbox
            :model-value="selectedIndexes.includes(file.index)"
            :disabled="isLocked(file.index)"
            @click.stop="onToggle(file.index)"
          />
          <span class="pick_name" :title="file.path || file.name">{{
            file.path || file.name
          }}</span>
          <span class="pick_meta">
            <span v-if="isLocked(file.index)" class="pick_badge">已加入</span>
            <span class="pick_size tabular_num">{{
              formatBytes(file.length)
            }}</span>
          </span>
        </div>
      </div>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, nextTick, ref, watch } from "vue";
import { formatBytes } from "@renderer/utils/format";
import { squashDrop, stampIn } from "@renderer/utils/motion";

const props = defineProps({
  task: {
    type: Object,
    default: null,
  },
  confirming: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["confirm", "cancel"]);

const selectedIndexes = ref([]);

const videos = computed(() => props.task?.videos || []);

const isMerge = computed(() => Boolean(props.task?.filePickConfirmed));

const lockedIndexes = computed(() => {
  if (!isMerge.value) {
    return [];
  }
  return Array.isArray(props.task?.selectedFileIndexes)
    ? props.task.selectedFileIndexes.filter((index) => index >= 0)
    : [];
});

const lockedSet = computed(() => new Set(lockedIndexes.value));

const addedIndexes = computed(() =>
  selectedIndexes.value.filter((index) => !lockedSet.value.has(index)),
);

const addedCount = computed(() => addedIndexes.value.length);

const isAllSelected = computed(
  () =>
    videos.value.length > 0 &&
    selectedIndexes.value.length === videos.value.length,
);

const isPartialSelected = computed(
  () =>
    selectedIndexes.value.length > 0 &&
    selectedIndexes.value.length < videos.value.length,
);

const selectedBytes = computed(() => {
  const chosen = new Set(selectedIndexes.value);
  return videos.value.reduce(
    (sum, file) => (chosen.has(file.index) ? sum + (file.length || 0) : sum),
    0,
  );
});

const addedBytes = computed(() => {
  const chosen = new Set(addedIndexes.value);
  return videos.value.reduce(
    (sum, file) => (chosen.has(file.index) ? sum + (file.length || 0) : sum),
    0,
  );
});

const modalTitle = computed(() => {
  if (isMerge.value) {
    return props.task?.name
      ? `${props.task.name} · 追加视频`
      : "追加要下载的视频";
  }
  return props.task?.name || "选择要下载的视频";
});

const okText = computed(() =>
  isMerge.value
    ? `追加已选 (${addedCount.value})`
    : `下载已选 (${selectedIndexes.value.length})`,
);

const canConfirm = computed(() =>
  isMerge.value ? addedCount.value > 0 : selectedIndexes.value.length > 0,
);

function isLocked(index) {
  return lockedSet.value.has(index);
}

watch(
  () => props.task?.infoHash,
  (hash) => {
    if (!hash) {
      selectedIndexes.value = [];
      return;
    }
    const current = Array.isArray(props.task?.selectedFileIndexes)
      ? props.task.selectedFileIndexes.filter((index) => index >= 0)
      : [];
    selectedIndexes.value = current.length
      ? current
      : videos.value.map((file) => file.index);
    nextTick(() => {
      window.setTimeout(() => {
        const modal = document.querySelector(".pick_modal");
        if (!modal) {
          return;
        }
        stampIn(modal.querySelector(".pick_modal_title"));
        squashDrop(modal.querySelector(".pick_toolbar"), { delay: 0.05 });
        squashDrop(modal.querySelectorAll(".pick_row"), {
          stagger: 0.035,
          delay: 0.1,
        });
      }, 80);
    });
  },
  { immediate: true },
);

function onToggle(index) {
  if (isLocked(index)) {
    return;
  }
  if (selectedIndexes.value.includes(index)) {
    selectedIndexes.value = selectedIndexes.value.filter(
      (item) => item !== index,
    );
    return;
  }
  selectedIndexes.value = [...selectedIndexes.value, index];
}

function onToggleAll(checked) {
  if (checked) {
    selectedIndexes.value = videos.value.map((file) => file.index);
    return;
  }
  selectedIndexes.value = [...lockedIndexes.value];
}

function onBeforeOk() {
  if (!canConfirm.value) {
    return false;
  }
  emit("confirm", [...selectedIndexes.value]);
  return false;
}

function onCancel() {
  emit("cancel");
}
</script>

<style scoped>
.pick_body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 240px;
}

.pick_hint {
  padding: 8px 10px;
  background: var(--paper-warm);
  border: 1.5px dashed var(--ink-black);
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-medium);
  line-height: 1.5;
}

.pick_toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: var(--paper-warm);
  border: 1.5px solid var(--ink-black);
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-weight: 700;
}

.pick_toolbar_label {
  color: var(--ink-black);
}

.pick_toolbar_meta {
  margin-left: auto;
  font-size: 12.5px;
  color: var(--ink-medium);
  font-weight: 700;
}

.pick_list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 360px;
  overflow: auto;
  padding-right: 2px;
}

.pick_row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1.5px solid var(--ink-faint);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.pick_row.is_checked {
  background: var(--paper-warm);
  border-color: var(--ink-black);
}

.pick_row.is_locked {
  cursor: default;
  opacity: 0.78;
}

.pick_badge {
  flex-shrink: 0;
  padding: 1px 6px;
  border: 1px solid var(--ink-black);
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  color: var(--ink-black);
  white-space: nowrap;
}

.pick_name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-black);
}

.pick_meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.pick_size {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
  white-space: nowrap;
}

.tabular_num {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
}
</style>

<style>
/* Modal 挂载到 body，需全局类名约束标题区宽度，为关闭按钮留出空间 */
.pick_modal .arco-modal-header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pick_modal .arco-modal-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  margin-right: 24px;
}

.pick_modal .arco-modal-close-btn {
  flex-shrink: 0;
}

.pick_modal .pick_modal_title {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
