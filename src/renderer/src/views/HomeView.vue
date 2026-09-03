<template>
  <section>
    <h1 class="page_title">开始播放</h1>
    <p class="page_desc">
      粘贴磁力链接即可边下边播。内置 mpv 内核覆盖 MKV / HEVC 等常见格式。
    </p>
    <MagnetInput :adding="torrentStore.adding" @add="onAdd" />
    <div v-if="torrentStore.tasks.length" class="task_list">
      <TaskCard
        v-for="task in torrentStore.tasks"
        :key="task.infoHash"
        :task="task"
        @play="goPlay"
        @pause="onPause"
        @resume="onResume"
        @remove="onRemove"
      />
    </div>
    <div v-else class="empty_state magnet_box">
      还没有任务。填入测试磁力，或使用 Sintel 样片验证边下边播。
    </div>
  </section>
</template>

<script setup>
import { useRouter } from "vue-router";
import { Message, Modal } from "@arco-design/web-vue";
import MagnetInput from "@renderer/components/MagnetInput.vue";
import TaskCard from "@renderer/components/TaskCard.vue";
import { useTorrentStore } from "@renderer/stores/torrent";

const router = useRouter();
const torrentStore = useTorrentStore();

async function onAdd(magnetUri, playNow) {
  try {
    const task = await torrentStore.addMagnet(magnetUri);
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

function goPlay(task) {
  router.push({
    name: "player",
    params: { infoHash: task.infoHash },
    query: { file: String(task.selectedFileIndex ?? 0) },
  });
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

async function onRemove(task, deleteFiles) {
  try {
    await torrentStore.removeTorrent(task.infoHash, deleteFiles);
  } catch (error) {
    Modal.error({ title: "删除失败", content: error.message });
  }
}
</script>
