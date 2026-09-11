<template>
  <div :class="['page_shell', { page_shell_popup: isPlayerPopup }]">
    <StartupSplash v-if="!isPlayerPopup" />
    <aside v-if="!isPlayerPopup" class="side_nav">
      <div class="side_top">
        <div class="brand">
          <div class="brand_mark">
            <span class="brand_mark_char">M</span>
          </div>
          <div>
            <div class="brand_name">MagnetFlow</div>
            <div class="brand_sub">1930s 边下边播</div>
          </div>
        </div>

        <nav class="nav_list">
          <router-link class="nav_item" to="/">
            <icon-play-arrow :style="{ fontSize: '18px' }" />
            <span>播放任务</span>
          </router-link>
          <router-link class="nav_item" to="/search">
            <icon-search :style="{ fontSize: '18px' }" />
            <span>资源搜索</span>
          </router-link>
          <router-link class="nav_item" to="/history">
            <icon-history :style="{ fontSize: '18px' }" />
            <span>播放历史</span>
          </router-link>
          <router-link class="nav_item" to="/settings">
            <icon-settings :style="{ fontSize: '18px' }" />
            <span>应用设置</span>
          </router-link>
        </nav>
      </div>

      <!-- 侧边栏底部实时速率与状态卡片（老式机械仪表盒） -->
      <div class="side_footer">
        <div class="side_speed_grid">
          <div
            class="side_speed_card"
            :class="{ is_active: totalDownloadSpeed > 0 }"
          >
            <div class="side_speed_label">
              <icon-arrow-fall class="speed_icon dl" />
              <span>下载</span>
            </div>
            <div class="side_speed_val">
              {{ formatSpeed(totalDownloadSpeed) }}
            </div>
          </div>

          <div
            class="side_speed_card"
            :class="{ is_active: totalUploadSpeed > 0 }"
          >
            <div class="side_speed_label">
              <icon-arrow-rise class="speed_icon ul" />
              <span>上传</span>
            </div>
            <div class="side_speed_val">
              {{ formatSpeed(totalUploadSpeed) }}
            </div>
          </div>
        </div>

        <div class="side_tasks_bar">
          <div class="side_tasks_label">
            <span
              class="status_dot"
              :class="activeTasksCount > 0 ? 'is_downloading' : 'is_paused'"
            />
            <span>活动任务</span>
          </div>
          <div class="side_tasks_val">
            <span class="active_num">{{ activeTasksCount }}</span>
            <span class="total_num"> / {{ torrentStore.tasks.length }}</span>
          </div>
        </div>
      </div>
    </aside>

    <main :class="['page_main', { page_main_popup: isPlayerPopup }]">
      <router-view v-slot="{ Component }">
        <keep-alive include="SearchView">
          <component :is="Component" />
        </keep-alive>
      </router-view>
    </main>

    <FilePickModal
      v-if="!isPlayerPopup"
      :task="pickTask"
      :confirming="confirmingPick"
      @confirm="onConfirmPick"
      @cancel="onCancelPick"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Message } from "@arco-design/web-vue";
import { useTorrentStore } from "@renderer/stores/torrent";
import { useSettingStore } from "@renderer/stores/setting";
import { formatSpeed } from "@renderer/utils/format";
import FilePickModal from "@renderer/components/FilePickModal.vue";
import StartupSplash from "@renderer/components/StartupSplash.vue";
import { openPlayer } from "@renderer/utils/player";

const route = useRoute();
const torrentStore = useTorrentStore();
const settingStore = useSettingStore();
const confirmingPick = ref(false);
let stopListen = null;
let stopHistoryListen = null;

const pickTask = computed(
  () => torrentStore.tasks.find((task) => task.needsFilePick) || null,
);

const isPlayerPopup = computed(
  () => route.name === "player" && route.query.popup === "1",
);

const totalDownloadSpeed = computed(() => {
  return torrentStore.tasks.reduce(
    (sum, task) => sum + (task.downloadSpeed || 0),
    0,
  );
});

const totalUploadSpeed = computed(() => {
  return torrentStore.tasks.reduce(
    (sum, task) => sum + (task.uploadSpeed || 0),
    0,
  );
});

const activeTasksCount = computed(() => {
  return torrentStore.tasks.filter((task) => task.status === "downloading")
    .length;
});

watch(
  () =>
    torrentStore.tasks.map(
      (task) => `${task.infoHash}:${task.ready}:${task.needsFilePick}`,
    ),
  async () => {
    for (const task of torrentStore.tasks) {
      if (task.needsFilePick || task.status === "metadata" || !task.ready) {
        continue;
      }
      if (!torrentStore.takePlayAfterPick(task.infoHash)) {
        continue;
      }
      try {
        await openPlayer(task);
      } catch (error) {
        Message.error(error.message || "无法打开播放窗口");
      }
    }
  },
);

async function onConfirmPick(indexes) {
  const task = pickTask.value;
  if (!task) {
    return;
  }
  confirmingPick.value = true;
  try {
    await torrentStore.confirmFiles(task.infoHash, indexes);
  } catch (error) {
    Message.error(error.message || "确认下载文件失败");
  } finally {
    confirmingPick.value = false;
  }
}

async function onCancelPick() {
  const task = pickTask.value;
  if (!task) {
    return;
  }
  torrentStore.takePlayAfterPick(task.infoHash);
  try {
    await torrentStore.cancelFilePick(task.infoHash);
  } catch (error) {
    Message.error(error.message || "取消任务失败");
  }
}

onMounted(async () => {
  await settingStore.load();
  await torrentStore.refresh();
  stopListen = window.magnetAPI.onTaskUpdate((tasks) => {
    torrentStore.setTasks(tasks);
  });
  stopHistoryListen = window.magnetAPI.onHistoryUpdate((history) => {
    settingStore.setHistory(history);
  });
});

onUnmounted(() => {
  stopListen?.();
  stopHistoryListen?.();
});
</script>

<style scoped>
.side_top {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.brand_mark_char {
  display: inline-block;
  font-family: "Arial Black", Impact, sans-serif;
  text-shadow: 1px 1px 0 #ffffff;
  color: var(--ink-black);
}
</style>
