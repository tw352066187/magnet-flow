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
        <span class="task_section_title">播放任务列表</span>
        <span class="task_count_badge"
          >{{ torrentStore.tasks.length }} 个任务</span
        >
      </div>

      <div class="task_list">
        <TaskCard
          v-for="task in torrentStore.tasks"
          :key="task.infoHash"
          :task="task"
          @play="goPlay"
          @pause="onPause"
          @resume="onResume"
          @remove="onRemove"
          @open-folder="onOpenFolder"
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
import { ref } from "vue";
import { Message, Modal } from "@arco-design/web-vue";
import MagnetInput from "@renderer/components/MagnetInput.vue";
import TaskCard from "@renderer/components/TaskCard.vue";
import { useTorrentStore } from "@renderer/stores/torrent";
import { openExternal, openPlayer } from "@renderer/utils/player";

const torrentStore = useTorrentStore();
const magnetInputRef = ref(null);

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

async function onOpenFolder(task) {
  try {
    await window.magnetAPI?.openFolder(task.infoHash);
  } catch (error) {
    Message.error(error.message || "打开目录失败");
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
  padding: 0 4px;
}

.task_section_title {
  font-size: 16px;
  font-weight: 800;
  color: var(--ink-black);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.task_count_badge {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-black);
  background: #ffffff;
  border: 1px solid var(--ink-black);
  box-shadow: 1.5px 1.5px 0 var(--shadow-color);
  padding: 2px 10px;
  border-radius: var(--radius-full);
}

.page_title_icon {
  color: var(--ink-black);
  filter: drop-shadow(2px 2px 0 var(--paper-warm));
}
</style>
