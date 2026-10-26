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
import { useTorrentStore } from "@renderer/stores/torrent";
import { useSettingStore } from "@renderer/stores/setting";
import {
  buildExternalSubtitleOptions,
  pickPreferredChineseSubtitle,
} from "@renderer/utils/subtitle";
import { openExternal } from "@renderer/utils/player";

const MIN_HEAD_BYTES = 256 * 1024;
const PLAYABLE_POLL_MS = 1500;
const TAIL_WAIT_BYPASS_MS = 12000;

function truncateLabel(text, max) {
  const value = String(text || "");
  if (value.length <= max) {
    return value;
  }
  return `${value.slice(0, max)}…`;
}

/** 播放页加载卡：当前所处阶段 */
function resolveLoadingLabel({ task, headReady }) {
  const status = task?.status || "";
  const needTail = Boolean(task?.html5Friendly) && status !== "done";
  const tailReady = Boolean(task?.tailReady) || status === "done";
  const hasStream = Boolean(task?.streamUrl);

  if (!task) {
    return "连接任务";
  }
  if (status === "error") {
    return "出错";
  }
  if (status === "metadata" || !hasStream) {
    return "获取元数据";
  }
  if (status === "queued") {
    return "排队等待";
  }
  if (status === "paused") {
    return "已暂停";
  }
  if (
    status === "stalled" ||
    ((Number(task.numPeers) || 0) === 0 && status !== "done" && !headReady)
  ) {
    return "寻找节点";
  }
  if (!headReady) {
    return "准备片头";
  }
  if (needTail && !tailReady) {
    return "准备片尾";
  }
  return "正在起播";
}

export function usePlayerSession(playerRef) {
  const route = useRoute();
  const router = useRouter();
  const torrentStore = useTorrentStore();
  const settingStore = useSettingStore();

  const startTime = ref(0);
  const duration = ref(0);
  const selectedSubtitle = ref("off");
  const subtitleManual = ref(false);
  const pendingSubtitleId = ref("");
  const selectedAudio = ref("");
  const audioManual = ref(false);
  const pendingAudioId = ref("");
  const preferenceReady = ref(false);
  const embeddedTracks = ref([]);
  const audioTracks = ref([]);
  const localSubtitleOptions = ref([]);
  const lastPlaybackTime = ref(0);
  const playableRatio = ref(0);
  const playableKnown = ref(false);
  let saveTimer = null;
  let playableTimer = null;
  let playableRequestId = 0;
  let subtitlePollTimer = null;
  let subtitleRefreshId = 0;
  let subtitlePollGen = 0;
  let emptyProbeAfterPlay = 0;
  const EMPTY_PROBES_AFTER_PLAY = 3;
  let appliedSubtitleId = "";
  let appliedAudioId = "";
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

  const tailWaitBypass = ref(false);
  let tailWaitTimer = null;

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
      return Boolean(task.tailReady) || tailWaitBypass.value;
    }
    return true;
  });

  watch(
    () => {
      const task = current.value;
      const waiting =
        Boolean(task?.html5Friendly) &&
        task?.status !== "done" &&
        !task?.tailReady &&
        headReady.value;
      return `${infoHash.value}:${fileIndex.value}:${waiting ? 1 : 0}`;
    },
    (key) => {
      const waiting = key.endsWith(":1");
      clearTimeout(tailWaitTimer);
      tailWaitBypass.value = false;
      if (!waiting) {
        return;
      }
      tailWaitTimer = setTimeout(() => {
        tailWaitBypass.value = true;
      }, TAIL_WAIT_BYPASS_MS);
    },
    { immediate: true },
  );

  const loadingLabel = computed(() =>
    resolveLoadingLabel({
      task: current.value,
      headReady: headReady.value,
    }),
  );

  const subtitleOptions = computed(() => {
    const options = [{ id: "off", label: "关闭字幕", source: "off" }];
    options.push(...embeddedTracks.value);
    options.push(
      ...buildExternalSubtitleOptions(current.value?.subtitles || []),
    );
    options.push(...localSubtitleOptions.value);
    options.push({
      id: "load-local",
      label: "加载本地字幕…",
      source: "action",
    });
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

  const audioOptions = computed(() => audioTracks.value);

  const currentAudioLabel = computed(() => {
    const item = audioOptions.value.find(
      (entry) => entry.id === selectedAudio.value,
    );
    if (!item) {
      return "音轨";
    }
    return truncateLabel(item.label || "音轨", 8);
  });

  const currentEpisodeTitle = computed(
    () => current.value?.selectedFileName || current.value?.name || "剧集",
  );

  const currentEpisodeLabel = computed(() =>
    truncateLabel(currentEpisodeTitle.value, 10),
  );

  // 合集：可选分集多于 1 个时，控制区快退/快进换成上一集/下一集
  const hasMultiple = computed(() => playableVideos.value.length > 1);

  const currentPos = computed(() =>
    playableVideos.value.findIndex((file) => file.index === fileIndex.value),
  );

  const hasPrev = computed(() => hasMultiple.value && currentPos.value > 0);

  const hasNext = computed(
    () =>
      hasMultiple.value &&
      currentPos.value >= 0 &&
      currentPos.value < playableVideos.value.length - 1,
  );

  async function onPrevEpisode() {
    if (!hasPrev.value) {
      return;
    }
    const prev = playableVideos.value[currentPos.value - 1];
    if (prev) {
      await onSelectFile(prev.index);
    }
  }

  async function onNextEpisode() {
    if (!hasNext.value) {
      return;
    }
    const next = playableVideos.value[currentPos.value + 1];
    if (next) {
      await onSelectFile(next.index);
    }
  }

  function trackSignature(tracks = []) {
    return tracks.map((item) => item.id).join("|");
  }

  function localOptionFromId(id) {
    const value = String(id || "");
    if (!value.startsWith("local:")) {
      return null;
    }
    const filePath = value.slice("local:".length);
    if (!filePath) {
      return null;
    }
    const name = filePath.split(/[/\\]/).pop() || filePath;
    return {
      id: value,
      label: name,
      source: "local",
      filePath,
    };
  }

  function applyLoadedPreference(state) {
    appliedSubtitleId = "";
    appliedAudioId = "";
    preferenceReady.value = true;
    subtitleManual.value = Boolean(state?.subtitleManual);
    const id = String(state?.subtitleId || "");
    if (subtitleManual.value) {
      pendingSubtitleId.value = id || "off";
      selectedSubtitle.value = id || "off";
      const local = localOptionFromId(id);
      localSubtitleOptions.value = local ? [local] : [];
    } else {
      pendingSubtitleId.value = "";
      selectedSubtitle.value = "off";
      localSubtitleOptions.value = [];
    }

    audioManual.value = Boolean(state?.audioManual);
    const audioId = String(state?.audioId || "");
    if (audioManual.value) {
      pendingAudioId.value = audioId;
      selectedAudio.value = audioId;
      return;
    }
    pendingAudioId.value = "";
    selectedAudio.value = "";
  }

  async function persistSubtitlePreference() {
    if (!infoHash.value) {
      return;
    }
    await window.magnetAPI.saveSubtitlePreference({
      infoHash: infoHash.value,
      fileIndex: fileIndex.value,
      subtitleManual: subtitleManual.value,
      subtitleId: selectedSubtitle.value || "off",
      magnetUri: current.value?.magnetUri,
      name: current.value?.name,
      fileName: current.value?.selectedFileName,
    });
  }

  async function persistAudioPreference() {
    if (!infoHash.value) {
      return;
    }
    await window.magnetAPI.saveAudioPreference({
      infoHash: infoHash.value,
      fileIndex: fileIndex.value,
      audioManual: audioManual.value,
      audioId: selectedAudio.value || "",
      magnetUri: current.value?.magnetUri,
      name: current.value?.name,
      fileName: current.value?.selectedFileName,
    });
  }

  async function waitForPlayer(timeoutMs = 8000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (playerRef.value?.getEmbeddedTracks) {
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
  }

  async function applyPreferredChineseSubtitle() {
    if (
      !preferenceReady.value ||
      subtitleManual.value ||
      selectedSubtitle.value !== "off"
    ) {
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
      appliedSubtitleId = preferred.id;
    } catch {
      selectedSubtitle.value = "off";
      appliedSubtitleId = "";
    }
  }

  async function applySubtitleAfterRefresh() {
    if (!preferenceReady.value) {
      return;
    }
    const hash = infoHash.value;
    const index = fileIndex.value;
    if (subtitleManual.value) {
      const id = pendingSubtitleId.value || selectedSubtitle.value || "off";
      if (id === "off") {
        selectedSubtitle.value = "off";
        if (appliedSubtitleId !== "off") {
          try {
            await playerRef.value?.applySubtitleOption({
              id: "off",
              source: "off",
            });
          } catch {
            // 保持关闭即可
          }
          if (infoHash.value === hash && fileIndex.value === index) {
            appliedSubtitleId = "off";
          }
        }
        return;
      }
      const option = subtitleOptionMap.value.get(id);
      if (option) {
        selectedSubtitle.value = id;
        if (appliedSubtitleId !== id) {
          try {
            await playerRef.value?.applySubtitleOption(option);
            if (infoHash.value === hash && fileIndex.value === index) {
              appliedSubtitleId = id;
            }
          } catch {
            // 选项在，稍后再套
          }
        }
        return;
      }
      selectedSubtitle.value = id;
      if (current.value?.status === "done") {
        subtitleManual.value = false;
        pendingSubtitleId.value = "";
        selectedSubtitle.value = "off";
        appliedSubtitleId = "";
        await applyPreferredChineseSubtitle();
      }
      return;
    }

    if (selectedSubtitle.value !== "off") {
      const option = subtitleOptionMap.value.get(selectedSubtitle.value);
      if (option && appliedSubtitleId !== option.id) {
        try {
          await playerRef.value?.applySubtitleOption(option);
          if (infoHash.value === hash && fileIndex.value === index) {
            appliedSubtitleId = option.id;
          }
        } catch {
          selectedSubtitle.value = "off";
          appliedSubtitleId = "";
          await applyPreferredChineseSubtitle();
        }
      }
      return;
    }

    await applyPreferredChineseSubtitle();
  }

  function syncDefaultAudio(options = []) {
    const currentOption = options.find(
      (item) => item.id === selectedAudio.value,
    );
    if (currentOption) {
      return;
    }
    const fallback =
      options.find((item) => item.selected) || options[0] || null;
    if (!fallback) {
      return;
    }
    selectedAudio.value = fallback.id;
    appliedAudioId = fallback.id;
  }

  async function applyAudioAfterRefresh() {
    if (!preferenceReady.value) {
      return;
    }
    const hash = infoHash.value;
    const index = fileIndex.value;
    const options = audioTracks.value;

    if (audioManual.value) {
      const id = pendingAudioId.value || selectedAudio.value;
      const option = options.find((item) => item.id === id);
      if (option) {
        selectedAudio.value = id;
        if (appliedAudioId !== id) {
          try {
            await playerRef.value?.applyAudioOption(option);
            if (infoHash.value === hash && fileIndex.value === index) {
              appliedAudioId = id;
            }
          } catch {
            // 选项在，稍后再套
          }
        }
        return;
      }
      if (current.value?.status === "done") {
        audioManual.value = false;
        pendingAudioId.value = "";
        selectedAudio.value = "";
        appliedAudioId = "";
        syncDefaultAudio(options);
      }
      return;
    }

    syncDefaultAudio(options);
  }

  function playerHasDuration() {
    return (playerRef.value?.getDuration?.() || 0) > 0;
  }

  // 空的 track-list 不覆盖已有字幕。画面已经起来之后，连续几次仍为空才认定没有内嵌字幕。
  function applyProbedTracks(next) {
    const subs = next?.subtitles || [];
    const audios = next?.audios || [];
    if (
      audios.length > 0 &&
      trackSignature(audios) !== trackSignature(audioTracks.value)
    ) {
      audioTracks.value = audios;
    }
    if (subs.length > 0) {
      if (trackSignature(subs) !== trackSignature(embeddedTracks.value)) {
        embeddedTracks.value = subs;
      }
      emptyProbeAfterPlay = 0;
      return true;
    }
    if (embeddedTracks.value.length) {
      return true;
    }
    if (!playerHasDuration()) {
      return false;
    }
    emptyProbeAfterPlay += 1;
    return emptyProbeAfterPlay >= EMPTY_PROBES_AFTER_PLAY;
  }

  async function refreshEmbeddedTracks({ retry = true } = {}) {
    const requestId = ++subtitleRefreshId;
    if (!canStartPlayer.value) {
      return false;
    }
    const ready = await waitForPlayer();
    if (!ready || requestId !== subtitleRefreshId || !canStartPlayer.value) {
      return false;
    }
    let next = { subtitles: [], audios: [] };
    try {
      next = (await playerRef.value.getEmbeddedTracks({ retry })) || next;
    } catch {
      next = { subtitles: [], audios: [] };
    }
    if (requestId !== subtitleRefreshId) {
      return false;
    }
    const settled = applyProbedTracks(next);
    await applySubtitleAfterRefresh();
    await applyAudioAfterRefresh();
    return settled;
  }

  function stopSubtitlePolling() {
    clearInterval(subtitlePollTimer);
    subtitlePollTimer = null;
    subtitlePollGen += 1;
  }

  async function pollEmbeddedTracks(gen) {
    if (!canStartPlayer.value) {
      return;
    }
    const settled = await refreshEmbeddedTracks({ retry: false });
    if (settled && gen === subtitlePollGen) {
      stopSubtitlePolling();
    }
  }

  async function startSubtitlePolling() {
    stopSubtitlePolling();
    const gen = subtitlePollGen;
    emptyProbeAfterPlay = 0;
    if (!infoHash.value) {
      return;
    }
    const settled = await refreshEmbeddedTracks({ retry: true });
    if (gen !== subtitlePollGen || settled) {
      return;
    }
    subtitlePollTimer = setInterval(() => {
      void pollEmbeddedTracks(gen);
    }, PLAYABLE_POLL_MS);
  }

  async function markManualSubtitle(id) {
    subtitleManual.value = true;
    pendingSubtitleId.value = id;
    selectedSubtitle.value = id;
    appliedSubtitleId = id;
    await persistSubtitlePreference();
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
        await playerRef.value?.applySubtitleOption(
          subtitleOptionMap.value.get(localId),
        );
        await markManualSubtitle(localId);
      } catch (error) {
        selectedSubtitle.value = previous;
        Message.error(error.message || "加载字幕失败");
      }
      return;
    }

    try {
      await playerRef.value?.applySubtitleOption(
        subtitleOptionMap.value.get(id),
      );
    } catch (error) {
      Message.error(error.message || "切换字幕失败");
    }
    await markManualSubtitle(id);
  }

  async function onSelectAudio(id) {
    const option = audioOptions.value.find((item) => item.id === id);
    if (!option) {
      return;
    }
    try {
      await playerRef.value?.applyAudioOption(option);
    } catch (error) {
      Message.error(error.message || "切换音轨失败");
    }
    audioManual.value = true;
    pendingAudioId.value = id;
    selectedAudio.value = id;
    appliedAudioId = id;
    await persistAudioPreference();
  }

  watch(
    () => current.value?.streamUrl,
    async (url) => {
      embeddedTracks.value = [];
      audioTracks.value = [];
      emptyProbeAfterPlay = 0;
      appliedSubtitleId = "";
      appliedAudioId = "";
      if (url && canStartPlayer.value) {
        await refreshEmbeddedTracks();
      }
    },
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
    () => (current.value?.subtitles || []).map((item) => item.index).join(","),
    async (next, prev) => {
      if (!canStartPlayer.value || next === prev) {
        return;
      }
      await applySubtitleAfterRefresh();
    },
  );

  watch(
    () => [infoHash.value, fileIndex.value],
    async () => {
      preferenceReady.value = false;
      startPlayablePolling();
      if (!infoHash.value) {
        stopSubtitlePolling();
        return;
      }
      lastPlaybackTime.value = 0;
      duration.value = 0;
      try {
        const state = await window.magnetAPI.getPlaybackState(
          infoHash.value,
          fileIndex.value,
        );
        startTime.value = state.currentTime || 0;
        applyLoadedPreference(state);
      } catch {
        startTime.value = 0;
        applyLoadedPreference({});
      }
      await startSubtitlePolling();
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
    return playerRef.value?.destroy?.();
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

    if (currentTime < 1 && lastPlaybackTime.value < 1) {
      return null;
    }

    if (totalDuration > 0 && currentTime >= totalDuration - 5) {
      currentTime = 0;
    }

    const payload = {
      infoHash: task.infoHash,
      magnetUri: task.magnetUri,
      name: task.name,
      fileIndex: task.selectedFileIndex,
      fileName: task.selectedFileName,
      currentTime,
      duration: totalDuration,
    };
    if (subtitleManual.value) {
      payload.subtitleManual = true;
      payload.subtitleId = selectedSubtitle.value || "off";
    }
    if (audioManual.value) {
      payload.audioManual = true;
      payload.audioId = selectedAudio.value || "";
    }
    return payload;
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
    try {
      await openExternal(current.value);
    } catch (error) {
      Message.error(error.message || "无法打开外部播放器，请到应用设置中指定");
    }
  }

  function onRetryPlayback() {
    playerRef.value?.retryPlayback?.();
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
        return undefined;
      }
      flushHistorySync();
      return destroyPlayer();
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
    stopSubtitlePolling();
    clearTimeout(saveTimer);
    clearTimeout(tailWaitTimer);
    flushHistorySync();
    destroyPlayer();
  });

  return {
    current,
    fileIndex,
    startTime,
    playableRatio,
    playableKnown,
    canStartPlayer,
    loadingLabel,
    subtitleOptions,
    selectedSubtitle,
    currentSubtitleLabel,
    audioOptions,
    selectedAudio,
    currentAudioLabel,
    playableVideos,
    currentEpisodeTitle,
    currentEpisodeLabel,
    hasMultiple,
    hasPrev,
    hasNext,
    onSelectSubtitle,
    onSelectAudio,
    onSelectFile,
    onPrevEpisode,
    onNextEpisode,
    onTime,
    onUnsupported,
    onRetryPlayback,
    duration,
  };
}
