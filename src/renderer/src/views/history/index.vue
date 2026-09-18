<template>
  <section class="page_view">
    <header class="page_header history_header">
      <div>
        <h1 class="page_title">
          <icon-history class="page_title_icon" />
          <span>播放历史</span>
        </h1>
        <p class="page_desc">记录每个视频的最后播放进度，点击即可无缝续播。</p>
      </div>

      <a-popconfirm
        v-if="settingStore.history.length"
        content="确定清空全部播放历史记录吗？"
        type="warning"
        ok-text="确认清空"
        cancel-text="取消"
        @ok="handleClearHistory"
      >
        <a-button status="danger" size="medium" class="history_clear_btn">
          <template #icon><icon-delete /></template>
          清空历史
        </a-button>
      </a-popconfirm>
    </header>

    <div class="page_body">
      <div v-if="settingStore.history.length" class="history_list">
        <article
          v-for="item in settingStore.history"
          :key="`${item.infoHash}-${item.fileIndex}`"
          class="history_card task_card"
        >
          <div class="task_main_col">
            <div class="task_title_row">
              <span class="task_file_badge">历史</span>
              <span class="task_name" :title="item.fileName || item.name">
                {{ item.fileName || item.name }}
              </span>
            </div>

            <div class="task_progress_wrap">
              <a-progress
                :percent="getProgressPercent(item)"
                :show-text="false"
                size="small"
              />
            </div>

            <div class="task_meta_grid">
              <div class="task_meta_item">
                <icon-play-circle />
                <span
                  >进度: {{ formatDuration(item.currentTime) }} /
                  {{ formatDuration(item.duration) }}</span
                >
              </div>
              <div class="task_meta_item history_percent">
                <span>{{ (getProgressPercent(item) * 100).toFixed(0) }}%</span>
              </div>
            </div>
          </div>

          <div class="task_actions history_actions">
            <a-button
              type="primary"
              size="medium"
              class="history_resume_btn"
              @click="resume(item)"
            >
              <template #icon><icon-play-arrow /></template>
              继续播放
            </a-button>
          </div>
        </article>
      </div>

      <!-- 暂无历史空状态 -->
      <div v-else class="empty_state magnet_box">
        <div class="empty_tape">NO RECORDS / 留白</div>
        <div class="empty_icon_box">
          <icon-history />
        </div>
        <div class="empty_title">暂无播放历史</div>
        <div class="empty_desc">
          播放过的磁力视频将自动记录在此处，方便随时继续观看与回顾。
        </div>
        <div class="empty_actions">
          <a-button
            type="primary"
            size="medium"
            class="empty_btn"
            @click="$router.push('/')"
          >
            <template #icon><icon-play-arrow /></template>
            前往添加磁力播放
          </a-button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { onMounted } from "vue";
import { Message } from "@arco-design/web-vue";
import { useSettingStore } from "@renderer/stores/setting";
import { useTorrentStore } from "@renderer/stores/torrent";
import { formatDuration } from "@renderer/utils/format";
import { usePlayMagnet } from "@renderer/composables/usePlayMagnet";

const settingStore = useSettingStore();
const torrentStore = useTorrentStore();
const { addMagnet, goPlay } = usePlayMagnet();

onMounted(async () => {
  await settingStore.refreshHistory();
});

function getProgressPercent(item) {
  if (!item.duration || item.duration <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, (item.currentTime || 0) / item.duration));
}

async function handleClearHistory() {
  await settingStore.clearHistory();
  Message.success("已清空播放历史");
}

async function resume(item) {
  try {
    let task = torrentStore.getTask(item.infoHash);
    if (!task && item.magnetUri) {
      task = await addMagnet(item.magnetUri);
    }
    if (!task) {
      Message.error("无法恢复播放");
      return;
    }
    if (task.needsFilePick || task.status === "metadata" || !task.ready) {
      torrentStore.requestPlayAfterPick(item.infoHash);
      Message.info(
        task.needsFilePick
          ? task.filePickConfirmed
            ? "请选择要追加的视频"
            : "请选择要下载的视频"
          : "正在获取元数据，就绪后自动起播",
      );
      return;
    }
    await goPlay(task, item.fileIndex || 0);
  } catch (error) {
    Message.error(error.message || "恢复播放失败");
  }
}
</script>

<style scoped>
.history_list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.history_card.task_card {
  padding: 16px 20px;
  grid-template-columns: minmax(0, 1fr) auto;
}

.task_meta_grid {
  display: flex;
  align-items: center;
  gap: 14px;
  color: var(--ink-medium);
  font-size: 13px;
  font-weight: 600;
  flex-wrap: wrap;
}

.task_meta_item {
  display: flex;
  align-items: center;
  gap: 5px;
}

.history_header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.page_title_icon {
  color: var(--ink-black);
}

.history_clear_btn {
  font-weight: 800 !important;
}

.history_percent {
  color: var(--ink-black);
  font-weight: 800;
  font-family: monospace;
}

.history_actions {
  width: auto !important;
  min-width: 112px;
  padding-top: 22px;
}

.history_resume_btn {
  min-width: 112px;
  font-weight: 800 !important;
}
</style>
