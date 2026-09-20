<template>
  <section ref="pageRef" class="page_view">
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
      <div
        v-if="settingStore.history.length"
        ref="historyListRef"
        class="history_list"
      >
        <article
          v-for="item in settingStore.history"
          :key="`${item.infoHash}-${item.fileIndex}`"
          :data-key="`${item.infoHash}-${item.fileIndex}`"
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
              <div class="task_meta_left">
                <div class="task_meta_item">
                  <icon-play-circle />
                  <span
                    >进度: {{ formatDuration(item.currentTime) }} /
                    {{ formatDuration(item.duration) }}</span
                  >
                </div>
                <div class="task_meta_item history_percent">
                  <span
                    >{{ (getProgressPercent(item) * 100).toFixed(0) }}%</span
                  >
                </div>
              </div>
              <div
                v-if="item.updatedAt"
                class="task_meta_item history_time"
                :title="formatHistoryExactTime(item.updatedAt)"
              >
                <icon-clock-circle />
                <span>{{ formatHistoryTime(item.updatedAt) }}</span>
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
      <div v-else ref="emptyRef" class="empty_state magnet_box">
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
import { nextTick, onMounted, ref, watch } from "vue";
import { Message } from "@arco-design/web-vue";
import { useSettingStore } from "@renderer/stores/setting";
import { useTorrentStore } from "@renderer/stores/torrent";
import { formatDuration } from "@renderer/utils/format";
import { usePlayMagnet } from "@renderer/composables/usePlayMagnet";
import {
  animateFresh,
  emptyStateIn,
  inkBloom,
  playPageEnter,
} from "@renderer/utils/motion";

const settingStore = useSettingStore();
const torrentStore = useTorrentStore();
const { addMagnet, goPlay } = usePlayMagnet();
const pageRef = ref(null);
const emptyRef = ref(null);
const historyListRef = ref(null);
const seenHistoryKeys = new Set();

// 与下载任务同款增量播法：只给新出现的记录播抽屉拉出
watch(
  () => settingStore.history,
  async () => {
    await nextTick();
    const cards = historyListRef.value?.querySelectorAll(".history_card");
    animateFresh(cards, seenHistoryKeys, (el) => el.dataset.key, inkBloom, {
      stagger: 0.07,
    });
  },
  { flush: "post", immediate: true },
);

onMounted(async () => {
  await settingStore.refreshHistory();
  await nextTick();
  playPageEnter(pageRef.value);
  emptyStateIn(emptyRef.value);
});

function getProgressPercent(item) {
  if (!item.duration || item.duration <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, (item.currentTime || 0) / item.duration));
}

function padTime(value) {
  return String(value).padStart(2, "0");
}

function formatClock(date) {
  return `${padTime(date.getHours())}:${padTime(date.getMinutes())}`;
}

function formatHistoryExactTime(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return `${date.getFullYear()}-${padTime(date.getMonth() + 1)}-${padTime(date.getDate())} ${formatClock(date)}`;
}

function formatHistoryTime(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = Date.now();
  const diff = now - date.getTime();
  const minute = 60 * 1000;
  const hour = 60 * minute;

  if (diff < minute) {
    return "刚刚";
  }
  if (diff < hour) {
    return `${Math.floor(diff / minute)}分钟前`;
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfThatDay = new Date(date);
  startOfThatDay.setHours(0, 0, 0, 0);
  const dayDiff = Math.round((startOfToday - startOfThatDay) / (24 * hour));

  if (dayDiff === 0) {
    return `今天 ${formatClock(date)}`;
  }
  if (dayDiff === 1) {
    return `昨天 ${formatClock(date)}`;
  }
  if (date.getFullYear() === startOfToday.getFullYear()) {
    return `${padTime(date.getMonth() + 1)}-${padTime(date.getDate())} ${formatClock(date)}`;
  }
  return formatHistoryExactTime(timestamp);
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
      torrentStore.requestPlayAfterPick(item.infoHash, item.fileIndex || 0);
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
  justify-content: space-between;
  gap: 14px;
  color: var(--ink-medium);
  font-size: 13px;
  font-weight: 600;
  width: 100%;
}

.task_meta_left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.task_meta_item {
  display: flex;
  align-items: center;
  gap: 5px;
}

.history_time {
  margin-left: auto;
  flex-shrink: 0;
  color: var(--ink-medium);
  font-variant-numeric: tabular-nums;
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

.history_card:hover {
  border-color: var(--ink-dark);
  box-shadow: var(--shadow-comic-hover);
  background: #ffffff;
}

.history_card:active {
  box-shadow: var(--shadow-comic);
}
</style>
