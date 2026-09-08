<template>
  <a-modal
    :visible="Boolean(task)"
    :title="task?.name || '选择要下载的视频'"
    :ok-text="okText"
    :ok-button-props="{ disabled: !selectedIndexes.length || confirming }"
    :confirm-loading="confirming"
    unmount-on-close
    render-to-body
    :mask-closable="false"
    title-align="start"
    width="640px"
    @before-ok="onBeforeOk"
    @cancel="onCancel"
  >
    <div v-if="task" class="pick_body">
      <div class="pick_toolbar" @click="onToggleAll(!isAllSelected)">
        <a-checkbox
          :model-value="isAllSelected"
          :indeterminate="isPartialSelected"
          @click.stop="onToggleAll(!isAllSelected)"
        />
        <span class="pick_toolbar_label">全选</span>
        <span class="pick_toolbar_meta">
          已选 {{ selectedIndexes.length }}/{{ videos.length }} ·
          {{ formatBytes(selectedBytes) }}
        </span>
      </div>

      <div class="pick_list">
        <div
          v-for="file in videos"
          :key="file.index"
          class="pick_row"
          :class="{ is_checked: selectedIndexes.includes(file.index) }"
          @click="onToggle(file.index)"
        >
          <a-checkbox
            :model-value="selectedIndexes.includes(file.index)"
            @click.stop="onToggle(file.index)"
          />
          <span class="pick_name" :title="file.path || file.name">{{
            file.path || file.name
          }}</span>
          <span class="pick_size tabular_num">{{
            formatBytes(file.length)
          }}</span>
        </div>
      </div>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { formatBytes } from "@renderer/utils/format";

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

const okText = computed(() => `下载已选 (${selectedIndexes.value.length})`);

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
  },
  { immediate: true },
);

function onToggle(index) {
  if (selectedIndexes.value.includes(index)) {
    selectedIndexes.value = selectedIndexes.value.filter(
      (item) => item !== index,
    );
    return;
  }
  selectedIndexes.value = [...selectedIndexes.value, index];
}

function onToggleAll(checked) {
  selectedIndexes.value = checked ? videos.value.map((file) => file.index) : [];
}

function onBeforeOk() {
  if (!selectedIndexes.value.length) {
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

.pick_name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-black);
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
