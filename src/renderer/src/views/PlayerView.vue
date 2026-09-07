<template>
  <section class="player_page">
    <!-- 顶部沉浸式工具栏 -->
    <div class="player_toolbar">
      <div class="player_toolbar_left">
        <a-button size="medium" class="btn_back" @click="handleBack">
          <template #icon><icon-arrow-left /></template>
          关闭
        </a-button>

        <div class="player_title_wrap">
          <div
            class="player_title"
            :title="current?.selectedFileName || current?.name"
          >
            {{ current?.selectedFileName || current?.name || "加载中…" }}
          </div>
          <div v-if="current" class="player_stream_badge">
            <span class="status_dot" :class="`is_${current.status}`" />
            <span class="tabular_num"
              >↓ {{ formatSpeed(current.downloadSpeed) }}</span
            >
            <span class="player_badge_sep">•</span>
            <span class="tabular_num">{{ current.numPeers || 0 }} 节点</span>
            <span class="player_badge_sep">•</span>
            <span class="tabular_num"
              >已下 {{ formatPercent(current.progress) }}</span
            >
          </div>
        </div>
      </div>

      <div class="player_toolbar_right">
        <!-- 多视频文件选集器 -->
        <a-select
          v-if="current?.videos?.length > 1"
          :model-value="fileIndex"
          size="medium"
          class="player_select_file"
          placeholder="选择分集/文件"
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

        <!-- 字幕选择 -->
        <a-select
          v-if="canStartPlayer"
          :model-value="selectedSubtitle"
          size="medium"
          class="player_select_sub"
          placeholder="字幕"
          @change="onSelectSubtitle"
        >
          <a-option
            v-for="item in subtitleOptions"
            :key="item.id"
            :value="item.id"
          >
            {{ item.label }}
          </a-option>
        </a-select>

        <!-- 外部播放器唤起 -->
        <a-button size="medium" class="player_btn_ext" @click="openExternal">
          <template #icon><icon-desktop /></template>
          外部播放器
        </a-button>
      </div>
    </div>

    <!-- 播放器视口 -->
    <VideoPlayer
      v-if="canStartPlayer"
      ref="playerRef"
      :src="current.streamUrl"
      :start-time="startTime"
      :buffered-ratio="playableRatio"
      @time="onTime"
      @fallback="onUnsupported"
      @duration="duration = $event"
    />

    <!-- 片头缓冲与索引准备状态 -->
    <div v-else class="video_shell">
      <div class="video_overlay">
        <div class="video_overlay_center">
          <!-- 专属发光加载环 -->
          <div class="glow_spinner_wrap">
            <div class="glow_spinner_ring" />
            <div class="glow_spinner_core">
              <icon-play-circle-fill class="glow_spinner_icon" />
            </div>
          </div>

          <!-- 状态标题与说明 -->
          <div class="overlay_title_group">
            <div class="overlay_title">{{ waitTitle }}</div>
            <div class="overlay_desc">{{ waitHint }}</div>
          </div>

          <!-- 缓冲进度条（当有流地址或拉取索引时展示） -->
          <div
            v-if="
              current?.streamUrl ||
              (current?.html5Friendly && !current?.tailReady)
            "
            class="overlay_progress_wrap"
          >
            <div class="overlay_progress_header">
              <span class="overlay_progress_label">{{ bufferDetailText }}</span>
              <span class="overlay_progress_val">{{
                bufferProgressPercent
              }}</span>
            </div>
            <div class="overlay_progress_track">
              <div
                class="overlay_progress_bar"
                :style="{ width: `${bufferProgress * 100}%` }"
              />
            </div>
          </div>

          <!-- 实时指标卡片栏（速率、节点、已下载） -->
          <div v-if="current" class="overlay_stats_grid">
            <div class="overlay_stat_item">
              <span class="stat_label">下载速率</span>
              <span
                class="stat_value"
                :style="{
                  color:
                    current.downloadSpeed > 0 ? 'var(--ok)' : 'var(--text-dim)',
                }"
              >
                <icon-arrow-fall v-if="current.downloadSpeed > 0" />
                ↓ {{ formatSpeed(current.downloadSpeed) }}
              </span>
            </div>

            <div class="overlay_stat_item">
              <span class="stat_label">P2P 节点</span>
              <span class="stat_value">
                <icon-user-group />
                {{ current.numPeers || 0 }} 节点
              </span>
            </div>

            <div class="overlay_stat_item">
              <span class="stat_label">已下总量</span>
              <span class="stat_value">
                {{ formatBytes(current.downloaded || 0) }}
              </span>
            </div>
          </div>

          <!-- 外部播放快捷行 -->
          <div v-if="current?.streamUrl" class="overlay_action_row">
            <a-button
              size="small"
              type="text"
              class="overlay_external_btn"
              @click="openExternal"
            >
              <template #icon><icon-desktop /></template>
              用外部播放器打开
            </a-button>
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
  formatBytes,
  formatPercent,
  formatSpeed,
} from "@renderer/utils/format";
import { buildExternalSubtitleOptions } from "@renderer/utils/subtitle";

const route = useRoute();
const router = useRouter();
const torrentStore = useTorrentStore();
const settingStore = useSettingStore();
const MIN_HEAD_BYTES = 256 * 1024;
const HEAD_WAIT_MS = 20000;

const playerRef = ref(null);
const startTime = ref(0);
const duration = ref(0);
const waitedOut = ref(false);
const selectedSubtitle = ref("off");
const embeddedTracks = ref([]);
const localSubtitleOptions = ref([]);
const lastPlaybackTime = ref(0);
let saveTimer = null;
let waitTimer = null;
let stopBeforeUnload = null;
let handleVisibilityChange = null;

const infoHash = computed(() => String(route.params.infoHash || ""));
const fileIndex = computed(() => Number(route.query.file || 0));
const isPopup = computed(() => route.query.popup === "1");
const current = computed(() => torrentStore.getTask(infoHash.value));

// 当前选中文件已下载比例，映射到进度条可播放灰条
const playableRatio = computed(() => {
  const task = current.value;
  if (!task) {
    return 0;
  }
  if (task.status === "done" || task.progress >= 1) {
    return 1;
  }
  const length = task.selectedLength || 0;
  if (!length) {
    return 0;
  }
  return Math.min(1, Math.max(0, (task.selectedDownloaded || 0) / length));
});

const canStartPlayer = computed(() => {
  const task = current.value;
  if (!task?.streamUrl) {
    return false;
  }
  if (task.status === "done") {
    return true;
  }
  const headOk = (task.selectedDownloaded || 0) >= MIN_HEAD_BYTES;
  if (task.html5Friendly) {
    return headOk && Boolean(task.tailReady);
  }
  if (waitedOut.value) {
    return headOk;
  }
  return headOk;
});

const waitTitle = computed(() => {
  if (current.value?.html5Friendly && !current.value?.tailReady) {
    return "正在获取视频文件结构";
  }
  if (current.value?.streamUrl) {
    return "正在缓冲视频片头";
  }
  return "正在准备流媒体服务";
});

const waitHint = computed(() => {
  if (current.value?.html5Friendly && !current.value?.tailReady) {
    return "正在拉取视频文件尾部索引，完成后即可解析时长与进度…";
  }
  if (current.value?.streamUrl) {
    return "正在预缓冲视频数据，起播后由播放器继续积累缓存…";
  }
  return "正在获取元数据并建立点对点连接，请稍候…";
});

const bufferProgress = computed(() => {
  const task = current.value;
  if (!task) {
    return 0;
  }
  if (task.html5Friendly && !task.tailReady) {
    const need = task.lastNeed || 1;
    const done = task.lastDone || 0;
    return Math.min(1, Math.max(0, done / need));
  }
  if (task.streamUrl) {
    return Math.min(
      1,
      Math.max(0, (task.selectedDownloaded || 0) / MIN_HEAD_BYTES),
    );
  }
  return 0;
});

const bufferProgressPercent = computed(() => {
  return `${Math.round(bufferProgress.value * 100)}%`;
});

const bufferDetailText = computed(() => {
  const task = current.value;
  if (!task) {
    return "";
  }
  if (task.html5Friendly && !task.tailReady) {
    return "拉取尾部索引中";
  }
  if (task.streamUrl) {
    const downloaded = formatBytes(task.selectedDownloaded || 0);
    const total = formatBytes(MIN_HEAD_BYTES);
    return `预缓冲 ${downloaded} / ${total}`;
  }
  return "连接网络节点中";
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
    waitedOut.value = false;
    clearTimeout(waitTimer);
    selectedSubtitle.value = "off";
    localSubtitleOptions.value = [];
    embeddedTracks.value = [];
    if (url) {
      waitTimer = setTimeout(() => {
        waitedOut.value = true;
      }, HEAD_WAIT_MS);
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

async function onSelectFile(index) {
  await torrentStore.selectFile(infoHash.value, index);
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

async function handleBack() {
  await flushHistory();
  destroyPlayer();
  if (isPopup.value) {
    await window.magnetAPI.closePlayerWindow();
    return;
  }
  router.push("/");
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

async function flushHistory() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const payload = buildHistoryPayload();
  if (!payload) {
    return;
  }
  await settingStore.saveHistory(payload);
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
    if (hash) {
      await torrentStore.focusTorrent(hash);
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
  torrentStore.unfocusTorrents();
  clearTimeout(waitTimer);
  clearTimeout(saveTimer);
  flushHistorySync();
  destroyPlayer();
});
</script>

<style scoped>
.player_toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  width: 100%;
}

.player_toolbar_left {
  display: flex;
  align-items: center;
  gap: 14px;
  flex: 1;
  min-width: 0;
}

.btn_back {
  flex-shrink: 0;
}

.player_title_wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  flex: 1;
  min-width: 0;
}

.player_title {
  font-size: 15px;
  font-weight: 800;
  color: var(--ink-black);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  letter-spacing: 0.01em;
  width: 100%;
}

.player_stream_badge {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  width: fit-content;
  gap: 7px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
  background: #ffffff;
  border: 1px solid var(--ink-black);
  padding: 2.5px 10px;
  border-radius: var(--radius-full);
  box-shadow: 1px 1px 0 var(--shadow-color);
  white-space: nowrap;
}

.player_badge_sep {
  color: var(--ink-muted);
  font-weight: 800;
  font-size: 10px;
}

.player_toolbar_right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex-shrink: 0;
}

.player_select_file {
  width: 180px;
}

.player_select_sub {
  width: 140px;
}

.player_btn_ext {
  white-space: nowrap;
  flex-shrink: 0;
}

.tabular_num {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
}
</style>
