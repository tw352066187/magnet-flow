<template>
  <section class="page_view">
    <Header />

    <div class="page_body">
      <MagnetInput
        ref="magnetInputRef"
        :adding="torrentStore.adding"
        @add="onAdd"
      />

      <div v-if="torrentStore.tasks.length" class="task_section">
        <TaskToolbar
          v-model:active-tab="activeTab"
          v-model:selected-hashes="selectedHashes"
        />

        <div v-if="visibleTasks.length" class="task_list">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.infoHash"
            :task="task"
            :selected="isSelected(task.infoHash)"
            @update:selected="(value) => setSelected(task.infoHash, value)"
          />
        </div>

        <TaskTabEmpty
          v-else
          v-model:active-tab="activeTab"
          :downloading-count="downloadingTasks.length"
          :done-count="doneTasks.length"
          @fill-test="onFillTestMagnet"
        />
      </div>

      <HomeEmpty
        v-else
        @fill-sample="onFillSample"
        @paste="onPasteFromClipboard"
      />
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { Message } from "@arco-design/web-vue";
import Header from "./Header.vue";
import MagnetInput from "./MagnetInput.vue";
import TaskToolbar from "./TaskToolbar.vue";
import TaskCard from "./TaskCard.vue";
import TaskTabEmpty from "./TaskTabEmpty.vue";
import HomeEmpty from "./HomeEmpty.vue";
import { useTorrentStore } from "@renderer/stores/torrent";
import { usePlayMagnet } from "@renderer/composables/usePlayMagnet";

const torrentStore = useTorrentStore();
const { addMagnet } = usePlayMagnet();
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

async function onAdd(magnetUri, playNow) {
  try {
    await addMagnet(magnetUri, { playNow });
    magnetInputRef.value?.clearDraft();
    activeTab.value = "downloading";
  } catch (error) {
    Message.error(error.message || "添加失败");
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

.task_list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
