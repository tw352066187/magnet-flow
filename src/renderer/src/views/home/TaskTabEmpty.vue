<template>
  <div ref="rootRef" class="empty_state magnet_box">
    <div class="empty_tape">
      {{
        activeTab === "done"
          ? "ARCHIVE EMPTY"
          : doneCount
            ? "ALL TRANSFERS FINISHED"
            : "STANDBY"
      }}
    </div>

    <div class="empty_icon_box" :class="{ is_done: activeTab === 'done' }">
      <icon-check-circle-fill v-if="activeTab === 'done'" />
      <icon-cloud-download v-else-if="doneCount" />
      <icon-download v-else />
    </div>

    <div class="empty_title">
      {{
        activeTab === "done"
          ? downloadingCount
            ? "还没有已完成的任务"
            : "暂无已完成的视频任务"
          : doneCount
            ? "所有下载任务已全部就绪"
            : "当前没有正在下载的任务"
      }}
    </div>

    <div class="empty_desc">
      <template v-if="activeTab === 'downloading'">
        <span v-if="doneCount">
          当前下载队列已清空，已有
          <strong>{{ doneCount }}</strong>
          个视频完成下载，可切换查看即刻播放，或在上方粘贴新磁力继续添加。
        </span>
        <span v-else>
          在上方粘贴磁力链接或种子特征码，内置高性能内核解析后即可秒级起播并加入下载队列。
        </span>
      </template>
      <template v-else>
        <span v-if="downloadingCount">
          当前有
          <strong>{{ downloadingCount }}</strong>
          个任务正在后台全力传输中，下载完成后将自动归档至已完成列表。
        </span>
        <span v-else>
          下载完成的视频将会在此留存，方便随时离线回放与文件管理。
        </span>
      </template>
    </div>

    <div class="empty_actions">
      <a-button
        v-if="activeTab === 'downloading' && doneCount"
        type="primary"
        size="medium"
        class="empty_btn"
        @click="activeTab = 'done'"
      >
        <template #icon><icon-check-circle /></template>
        前往已完成任务 ({{ doneCount }})
        <template #suffix><icon-arrow-right /></template>
      </a-button>

      <a-button
        v-else-if="activeTab === 'done' && downloadingCount"
        type="primary"
        size="medium"
        class="empty_btn"
        @click="activeTab = 'downloading'"
      >
        <template #icon><icon-download /></template>
        查看正在下载 ({{ downloadingCount }})
        <template #suffix><icon-arrow-right /></template>
      </a-button>

      <a-button size="medium" class="empty_btn" @click="$emit('fill-test')">
        <template #icon><icon-play-arrow /></template>
        填入测试磁力试播
      </a-button>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from "vue";
import { emptyStateIn } from "@renderer/utils/motion";
import { useTorrentStore } from "@renderer/stores/torrent";

defineEmits(["fill-test"]);

const torrentStore = useTorrentStore();
const downloadingCount = computed(
  () => torrentStore.downloadingTasks.length,
);
const doneCount = computed(() => torrentStore.doneTasks.length);

const activeTab = defineModel("activeTab", { type: String, required: true });
const rootRef = ref(null);

onMounted(async () => {
  await nextTick();
  emptyStateIn(rootRef.value);
});
</script>

<style scoped>
.empty_icon_box.is_done {
  transform: rotate(3deg);
}

.empty_desc strong {
  color: var(--ink-black);
  font-weight: 800;
}
</style>
