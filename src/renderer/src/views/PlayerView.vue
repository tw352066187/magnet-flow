<template>
  <section class="player_page">
    <div class="player_toolbar">
      <div>
        <a-button size="small" @click="router.push('/')">返回</a-button>
        <div class="player_title">
          {{ current?.selectedFileName || current?.name || "加载中…" }}
        </div>
      </div>
      <div class="task_actions">
        <a-select
          v-if="current?.videos?.length > 1"
          :model-value="fileIndex"
          size="small"
          style="width: 280px"
          @change="onSelectFile"
        >
          <a-option
            v-for="file in current.videos"
            :key="file.index"
            :value="file.index"
          >
            {{ file.name }}
          </a-option>
        </a-select>
        <a-button size="small" @click="openExternal">外部播放器</a-button>
      </div>
    </div>

    <VideoPlayer
      v-if="canStartPlayer"
      ref="playerRef"
      :src="current.streamUrl"
      :start-time="startTime"
      @time="onTime"
      @fallback="onUnsupported"
      @duration="duration = $event"
    />
    <div v-else class="video_shell video_overlay">{{ waitHint }}</div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Message } from "@arco-design/web-vue";
import VideoPlayer from "@renderer/components/VideoPlayer.vue";
import { useTorrentStore } from "@renderer/stores/torrent";
import { useSettingStore } from "@renderer/stores/setting";

const route = useRoute();
const router = useRouter();
const torrentStore = useTorrentStore();
const settingStore = useSettingStore();
const HEAD_BYTES = 2 * 1024 * 1024;
const HEAD_WAIT_MS = 20000;

const playerRef = ref(null);
const startTime = ref(0);
const duration = ref(0);
const waitedOut = ref(false);
let saveTimer = null;
let waitTimer = null;

const infoHash = computed(() => String(route.params.infoHash || ""));
const fileIndex = computed(() => Number(route.query.file || 0));
const current = computed(() => torrentStore.getTask(infoHash.value));

const canStartPlayer = computed(() => {
  const task = current.value;
  if (!task?.streamUrl) {
    return false;
  }
  if (task.status === "done") {
    return true;
  }
  const headOk = (task.selectedDownloaded || 0) >= HEAD_BYTES;
  // MP4 的 moov 在文件尾，片头够了也起不来，必须等尾部索引
  if (task.html5Friendly) {
    return headOk && Boolean(task.tailReady);
  }
  if (waitedOut.value) {
    return true;
  }
  return headOk;
});

const waitHint = computed(() => {
  if (current.value?.html5Friendly && !current.value?.tailReady) {
    const done = current.value?.lastDone || 0;
    const need = current.value?.lastNeed || 0;
    return need
      ? `正在拉取 MP4 文件尾部索引（${done}/${need}），随后开始播放…`
      : "正在拉取 MP4 文件尾部索引，随后开始播放…";
  }
  if (current.value?.streamUrl) {
    return "正在预缓冲片头，随后开始播放…";
  }
  return "正在准备播放地址，请稍候…";
});

watch(
  () => [infoHash.value, fileIndex.value],
  async () => {
    if (!infoHash.value) {
      return;
    }
    startTime.value = await window.magnetAPI.getPosition(
      infoHash.value,
      fileIndex.value,
    );
  },
  { immediate: true },
);

watch(
  () => current.value?.streamUrl,
  (url) => {
    waitedOut.value = false;
    clearTimeout(waitTimer);
    if (url) {
      waitTimer = setTimeout(() => {
        waitedOut.value = true;
      }, HEAD_WAIT_MS);
    }
  },
  { immediate: true },
);

async function onSelectFile(index) {
  await torrentStore.selectFile(infoHash.value, index);
  router.replace({
    params: { infoHash: infoHash.value },
    query: { file: String(index) },
  });
}

async function persistHistory(currentTime) {
  const task = current.value;
  if (!task) {
    return;
  }
  await settingStore.saveHistory({
    infoHash: task.infoHash,
    magnetUri: task.magnetUri,
    name: task.name,
    fileIndex: task.selectedFileIndex,
    fileName: task.selectedFileName,
    currentTime,
    duration: duration.value,
  });
}

function onTime(currentTime, total) {
  duration.value = total;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persistHistory(currentTime), 1200);
}

async function onUnsupported() {
  Message.warning("内置 mpv 起播失败，可改用外部播放器");
}

async function openExternal() {
  const task = current.value;
  if (!task?.streamUrl) {
    Message.warning("播放地址尚未就绪");
    return;
  }
  try {
    await window.magnetAPI.openExternalPlayer(
      task.streamUrl,
      settingStore.settings.playerPath,
    );
  } catch (error) {
    Message.error(error.message || "无法打开外部播放器，请到设置中指定路径");
  }
}

watch(
  () => infoHash.value,
  async (hash) => {
    if (hash) {
      await torrentStore.focusTorrent(hash);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  torrentStore.unfocusTorrents();
  clearTimeout(waitTimer);
  const time = playerRef.value?.getCurrentTime() || 0;
  persistHistory(time);
});
</script>
