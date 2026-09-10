<template>
  <section class="player_page">
    <!-- 播放器视口 -->
    <VideoPlayer
      v-if="canStartPlayer"
      ref="playerRef"
      :src="current.streamUrl"
      :start-time="startTime"
      :playable-ratio="playableRatio"
      :playable-known="playableKnown"
      @time="onTime"
      @fallback="onUnsupported"
      @duration="duration = $event"
    >
      <template #extra-controls="{ onMenuVisibleChange, popupContainer }">
        <!-- 字幕 -->
        <a-dropdown
          trigger="click"
          position="top"
          :popup-container="popupContainer"
          @select="onSelectSubtitle"
          @popup-visible-change="onMenuVisibleChange"
        >
          <button class="control_btn extra_ctrl_btn" type="button">
            {{ currentSubtitleLabel }}
          </button>
          <template #content>
            <a-doption
              v-for="item in subtitleOptions"
              :key="item.id"
              :value="item.id"
              :class="{ is_active_rate: item.id === selectedSubtitle }"
            >
              {{ item.label }}
            </a-doption>
          </template>
        </a-dropdown>

        <!-- 多视频文件选集 -->
        <a-dropdown
          v-if="playableVideos.length > 1"
          trigger="click"
          position="top"
          :popup-container="popupContainer"
          @select="onSelectFile"
          @popup-visible-change="onMenuVisibleChange"
        >
          <button
            class="control_btn extra_ctrl_btn extra_ctrl_episode"
            type="button"
            :title="currentEpisodeTitle"
          >
            {{ currentEpisodeLabel }}
          </button>
          <template #content>
            <a-doption
              v-for="file in playableVideos"
              :key="file.index"
              :value="file.index"
              :class="{ is_active_rate: file.index === fileIndex }"
            >
              {{ file.name }}
            </a-doption>
          </template>
        </a-dropdown>
      </template>
    </VideoPlayer>

    <!-- 片头准备状态：仅固定加载动画 -->
    <div v-else class="video_shell">
      <div class="video_overlay">
        <div class="video_overlay_center">
          <div class="glow_spinner_wrap">
            <div class="glow_spinner_ring" />
            <div class="glow_spinner_core">
              <icon-play-circle-fill class="glow_spinner_icon" />
            </div>
          </div>
          <div class="overlay_title_group">
            <div class="overlay_title">加载中…</div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { Message } from "@arco-design/web-vue";
import VideoPlayer from "@renderer/components/VideoPlayer.vue";
import { useTorrentStore } from "@renderer/stores/torrent";
import { useSettingStore } from "@renderer/stores/setting";
import {
  buildExternalSubtitleOptions,
  pickPreferredChineseSubtitle,
} from "@renderer/utils/subtitle";

const route = useRoute();
const router = useRouter();
const torrentStore = useTorrentStore();
const settingStore = useSettingStore();
const MIN_HEAD_BYTES = 256 * 1024;
const PLAYABLE_POLL_MS = 1500;

const playerRef = ref(null);
const startTime = ref(0);
const duration = ref(0);
const selectedSubtitle = ref("off");
const embeddedTracks = ref([]);
const localSubtitleOptions = ref([]);
const lastPlaybackTime = ref(0);
const playableRatio = ref(0);
const playableKnown = ref(false);
let saveTimer = null;
let playableTimer = null;
let playableRequestId = 0;
let stopBeforeUnload = null;
let handleVisibilityChange = null;

const infoHash = computed(() => String(route.params.infoHash || ""));
const fileIndex = computed(() => Number(route.query.file || 0));
const isPopup = computed(() => route.query.popup === "1");
const current = computed(() => torrentStore.getTask(infoHash.value));

const playableVideos = computed(() => {
  const videos = current.value?.videos || [];
  const indexes = current.value?.selectedFileIndexes;
  if (!Array.isArray(indexes) || !indexes.length) {
    return videos;
  }
  const allowed = new Set(indexes);
  return videos.filter((file) => allowed.has(file.index));
});

const currentVideo = computed(() => {
  const videos = current.value?.videos || [];
  return (
    videos.find((item) => item.index === fileIndex.value) ||
    videos.find((item) => item.index === current.value?.selectedFileIndex) ||
    null
  );
});

const headReady = computed(() => {
  const file = currentVideo.value;
  if (playableKnown.value) {
    const length = Number(file?.length) || 0;
    return playableRatio.value * length >= MIN_HEAD_BYTES;
  }
  return (Number(file?.downloaded) || 0) >= MIN_HEAD_BYTES;
});

const canStartPlayer = computed(() => {
  const task = current.value;
  if (!task?.streamUrl) {
    return false;
  }
  if (task.status === "done") {
    return true;
  }
  if (!headReady.value) {
    return false;
  }
  if (task.html5Friendly) {
    return Boolean(task.tailReady);
  }
  return true;
});

const subtitleOptions = computed(() => {
  const options = [{ id: "off", label: "关闭字幕", source: "off" }];
  options.push(...embeddedTracks.value);
  options.push(...buildExternalSubtitleOptions(current.value?.subtitles || []));
  options.push(...localSubtitleOptions.value);
  options.push({ id: "load-local", label: "加载本地字幕…", source: "action" });
  return options;
});

const subtitleOptionMap = computed(() => {
  const map = new Map();
  for (const item of subtitleOptions.value) {
    map.set(item.id, item);
  }
  return map;
});

const currentSubtitleLabel = computed(() => {
  const item = subtitleOptions.value.find(
    (entry) => entry.id === selectedSubtitle.value,
  );
  if (!item || item.id === "off") {
    return "字幕";
  }
  return truncateLabel(item.label || "字幕", 8);
});

const currentEpisodeTitle = computed(
  () => current.value?.selectedFileName || current.value?.name || "剧集",
);

const currentEpisodeLabel = computed(() =>
  truncateLabel(currentEpisodeTitle.value, 10),
);

function truncateLabel(text, max) {
  const value = String(text || "");
  if (value.length <= max) {
    return value;
  }
  return `${value.slice(0, max)}…`;
}

async function applyPreferredChineseSubtitle() {
  if (selectedSubtitle.value !== "off") {
    return;
  }
  await nextTick();
  const preferred = pickPreferredChineseSubtitle(subtitleOptions.value);
  if (!preferred) {
    return;
  }
  selectedSubtitle.value = preferred.id;
  try {
    await playerRef.value?.applySubtitleOption(preferred);
  } catch {
    selectedSubtitle.value = "off";
  }
}

async function refreshEmbeddedTracks() {
  if (!canStartPlayer.value) {
    embeddedTracks.value = [];
    return;
  }
  await nextTick();
  try {
    embeddedTracks.value =
      (await playerRef.value?.getEmbeddedSubtitleTracks()) || [];
  } catch {
    embeddedTracks.value = [];
  }
  await applyPreferredChineseSubtitle();
}

async function onSelectSubtitle(id) {
  if (id === "load-local") {
    const previous = selectedSubtitle.value;
    try {
      const file = await window.magnetAPI.openSubtitle();
      if (!file?.path) {
        selectedSubtitle.value = previous;
        return;
      }
      const localId = `local:${file.path}`;
      localSubtitleOptions.value = [
        {
          id: localId,
          label: file.name,
          source: "local",
          filePath: file.path,
        },
      ];
      selectedSubtitle.value = localId;
      await playerRef.value?.applySubtitleOption(
        subtitleOptionMap.value.get(localId),
      );
    } catch (error) {
      selectedSubtitle.value = previous;
      Message.error(error.message || "加载字幕失败");
    }
    return;
  }

  selectedSubtitle.value = id;
  try {
    await playerRef.value?.applySubtitleOption(subtitleOptionMap.value.get(id));
  } catch (error) {
    Message.error(error.message || "切换字幕失败");
  }
}

watch(
  () => current.value?.streamUrl,
  async (url) => {
    selectedSubtitle.value = "off";
    localSubtitleOptions.value = [];
    embeddedTracks.value = [];
    if (url && canStartPlayer.value) {
      await refreshEmbeddedTracks();
    }
  },
  { immediate: true },
);

watch(
  () => canStartPlayer.value,
  async (ready) => {
    if (!ready) {
      return;
    }
    await refreshEmbeddedTracks();
  },
);

watch(
  () => [infoHash.value, fileIndex.value],
  async () => {
    startPlayablePolling();
    if (!infoHash.value) {
      return;
    }
    lastPlaybackTime.value = 0;
    duration.value = 0;
    startTime.value = await window.magnetAPI.getPosition(
      infoHash.value,
      fileIndex.value,
    );
  },
  { immediate: true },
);

async function refreshPlayable() {
  const hash = infoHash.value;
  const index = fileIndex.value;
  if (!hash) {
    playableRatio.value = 0;
    playableKnown.value = false;
    return;
  }
  const requestId = ++playableRequestId;
  try {
    const result = await window.magnetAPI.getPlayable(hash, index);
    if (requestId !== playableRequestId) {
      return;
    }
    if (!result || result.unknown) {
      playableRatio.value = 0;
      playableKnown.value = false;
      return;
    }
    const length = Number(result.fileLength) || 0;
    const bytes = Number(result.contiguousBytes) || 0;
    playableRatio.value =
      result.complete || length <= 0
        ? 1
        : Math.min(1, Math.max(0, bytes / length));
    playableKnown.value = true;
  } catch {
    if (requestId !== playableRequestId) {
      return;
    }
    playableRatio.value = 0;
    playableKnown.value = false;
  }
}

function stopPlayablePolling() {
  clearInterval(playableTimer);
  playableTimer = null;
}

function startPlayablePolling() {
  stopPlayablePolling();
  playableRequestId += 1;
  if (!infoHash.value) {
    playableRatio.value = 0;
    playableKnown.value = false;
    return;
  }
  void refreshPlayable();
  playableTimer = setInterval(() => {
    void refreshPlayable();
  }, PLAYABLE_POLL_MS);
}

async function onSelectFile(index) {
  await torrentStore.selectFile(infoHash.value, Number(index));
  router.replace({
    params: { infoHash: infoHash.value },
    query: {
      file: String(index),
      ...(isPopup.value ? { popup: "1" } : {}),
    },
  });
}

function destroyPlayer() {
  playerRef.value?.destroy?.();
}

function buildHistoryPayload() {
  const task = current.value;
  if (!task || !canStartPlayer.value) {
    return null;
  }

  const totalDuration = Math.max(
    duration.value,
    playerRef.value?.getDuration() || 0,
  );
  const playerTime = playerRef.value?.getCurrentTime();
  let currentTime = Number.isFinite(playerTime)
    ? playerTime
    : lastPlaybackTime.value;

  if (!Number.isFinite(currentTime) || currentTime < 0) {
    currentTime = 0;
  }

  // 从未真正起播时不写入历史
  if (currentTime < 1 && lastPlaybackTime.value < 1) {
    return null;
  }

  // 临近片尾视为已看完，下次从头播放
  if (totalDuration > 0 && currentTime >= totalDuration - 5) {
    currentTime = 0;
  }

  return {
    infoHash: task.infoHash,
    magnetUri: task.magnetUri,
    name: task.name,
    fileIndex: task.selectedFileIndex,
    fileName: task.selectedFileName,
    currentTime,
    duration: totalDuration,
  };
}

async function persistHistory() {
  const payload = buildHistoryPayload();
  if (!payload) {
    return;
  }
  await settingStore.saveHistory(payload);
}

function flushHistorySync() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const payload = buildHistoryPayload();
  if (!payload) {
    return;
  }
  window.magnetAPI.saveHistorySync(payload);
}

function onTime(currentTime, total) {
  if (Number.isFinite(currentTime)) {
    lastPlaybackTime.value = currentTime;
  }
  if (total > 0) {
    duration.value = total;
  }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persistHistory(), 400);
}

function handlePageHide() {
  flushHistorySync();
}

async function onUnsupported() {
  Message.warning("内置 mpv 起播失败，可改用外部播放器");
}

watch(
  () => current.value?.selectedFileName || current.value?.name,
  (title) => {
    if (title && isPopup.value) {
      document.title = `${title} - MagnetFlow`;
    }
  },
  { immediate: true },
);

watch(
  () => infoHash.value,
  async (hash) => {
    if (!hash) {
      return;
    }
    const task = torrentStore.getTask(hash);
    if (task?.status === "paused" || task?.status === "queued") {
      await torrentStore.resumeTorrent(hash);
    }
  },
  { immediate: true },
);

onMounted(() => {
  window.__flushPlayerHistory = flushHistorySync;
  window.__stopPlayer = () => {
    if (window.__playerClosing !== true) {
      return;
    }
    flushHistorySync();
    destroyPlayer();
  };
  stopBeforeUnload = () => flushHistorySync();
  handleVisibilityChange = () => {
    if (document.visibilityState === "hidden") {
      flushHistorySync();
    }
  };
  window.addEventListener("beforeunload", stopBeforeUnload);
  window.addEventListener("pagehide", handlePageHide);
  document.addEventListener("visibilitychange", handleVisibilityChange);
});

onBeforeUnmount(() => {
  delete window.__flushPlayerHistory;
  delete window.__stopPlayer;
  window.removeEventListener("beforeunload", stopBeforeUnload);
  window.removeEventListener("pagehide", handlePageHide);
  if (handleVisibilityChange) {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  }
  stopPlayablePolling();
  clearTimeout(saveTimer);
  flushHistorySync();
  destroyPlayer();
});
</script>

<style scoped>
.extra_ctrl_btn {
  min-width: 44px;
  max-width: 132px;
  font-size: 12px;
  font-weight: 700;
  padding: 6px 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
