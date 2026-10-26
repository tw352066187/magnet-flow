import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { parseEmbeddedTracks } from "@renderer/utils/subtitle";
import { useSettingStore } from "@renderer/stores/setting";
import {
  IconBackward,
  IconExclamationCircleFill,
  IconForward,
  IconPause,
  IconPlayArrow,
} from "@arco-design/web-vue/es/icon";

export function useMpvPlayback(props, emit) {
  const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const SEEK_SAFETY_SECONDS = 10;
  const SEEK_WATCHDOG_MS = 20000;
  const SEEK_ADVANCE_NEEDED = 2;
  const RECOVER_MAX = 2;
  const START_WATCHDOG_DONE_MS = 10000;
  const START_WATCHDOG_PARTIAL_MS = 25000;
  const SESSION_RESET_MS = 1000;
  const NEAR_END_SECONDS = 5;
  const DEFAULT_VOLUME = 0.8;
  const VOLUME_SAVE_DELAY = 300;

  const settingStore = useSettingStore();

  function clampVolume(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) {
      return DEFAULT_VOLUME;
    }
    return Number(Math.min(1, Math.max(0, n)).toFixed(2));
  }

  const mpvRef = ref(null);
  const shellRef = ref(null);

  const paused = ref(true);
  const buffering = ref(true);
  const hasPlayedOnce = ref(false);
  const failed = ref(false);
  const errorMessage = ref("");
  const currentTime = ref(0);
  const duration = ref(0);
  const hasHours = computed(() => duration.value >= 3600);
  const volume = ref(clampVolume(settingStore.settings.playerVolume));
  const playbackRate = ref(1);
  const isMuted = ref(false);
  const isFullscreen = ref(false);
  const controlsVisible = ref(true);
  const cacheAhead = ref(0);
  const pausedForCache = ref(false);
  const pointerOnControls = ref(false);
  let menuOpenCount = 0;

  const displayVolumeRatio = computed(() => {
    if (isMuted.value) {
      return 0;
    }
    return Math.min(1, Math.max(0, volume.value));
  });

  // 进度条悬浮时间
  const hoverTime = ref(null);
  const hoverRatio = ref(0);
  const dragRatio = ref(null);

  // 居中 HUD 反馈（临时交互反馈与常驻暂停状态）
  const startedPlayback = ref(false);
  const hudVisible = ref(false);
  const hudIcon = shallowRef(IconPause);
  const hudText = ref("暂停");
  const isHudPausedPermanent = ref(false);
  let hudTimer = null;

  let hideTimer = null;
  let cacheTimer = null;
  let seekWatchdogTimer = null;
  let appliedStart = false;
  let expectingPlay = false;
  let awaitingStartSeek = false;
  let cachePollReady = false;
  let lastNonMuteVolume = volume.value || DEFAULT_VOLUME;
  let volumeSaveTimer = null;
  let isDraggingSeek = false;
  let sourceToken = 0;
  let lastPlaybackTime = 0;
  let pendingResumeTime = null;
  let recoverCount = 0;
  let recovering = false;
  let advanceSinceSeek = 0;
  let startWatchdogTimer = null;
  let startRecoverCount = 0;
  let teardownPromise = null;

  // 长按 ←/→ 加速：按住超 400ms 进 3x，400ms 内松开算点按快退/快进
  const LONG_PRESS_MS = 400;
  const BOOST_RATE = 3;
  let pressTimer = null;
  let pressCode = null;
  let pressOriginalRate = 1;
  let inBoost = false;

  const playedRatio = computed(() => {
    if (dragRatio.value !== null) {
      return dragRatio.value;
    }
    return duration.value > 0
      ? Math.min(1, Math.max(0, currentTime.value / duration.value))
      : 0;
  });

  const downloadRatio = computed(() =>
    props.playableKnown
      ? Math.min(1, Math.max(0, Number(props.playableRatio) || 0))
      : 0,
  );

  const isFullyDownloaded = computed(
    () => props.playableKnown && downloadRatio.value >= 0.999,
  );

  // 已下载字节按 CBR 折算成秒，VBR 片源有偏差，故再退一段安全余量
  const seekLimitTime = computed(() => {
    if (
      !props.playableKnown ||
      duration.value <= 0 ||
      isFullyDownloaded.value
    ) {
      return Infinity;
    }
    return Math.max(
      0,
      downloadRatio.value * duration.value - SEEK_SAFETY_SECONDS,
    );
  });

  const showDownloadHatch = computed(
    () => props.playableKnown && !isFullyDownloaded.value && duration.value > 0,
  );

  function playerEl() {
    const el = mpvRef.value;
    if (!el) {
      return null;
    }
    if (typeof el.open === "function") {
      return el;
    }
    return el.$el || null;
  }

  async function readCacheDuration() {
    const el = playerEl();
    if (!el?.getProperty) {
      return 0;
    }
    try {
      const raw = await el.getProperty("demuxer-cache-duration");
      const value = Number(raw);
      return Number.isFinite(value) && value > 0 ? value : 0;
    } catch {
      return 0;
    }
  }

  async function readPausedForCache() {
    const el = playerEl();
    if (!el?.getProperty) {
      return null;
    }
    try {
      const raw = await el.getProperty("paused-for-cache");
      if (raw === undefined || raw === null) {
        return null;
      }
      return raw === true || raw === "yes" || raw === "true" || raw === 1;
    } catch {
      return null;
    }
  }

  function maybeClearBuffering(fromTimeAdvance = false) {
    if (failed.value || pausedForCache.value || awaitingStartSeek) {
      return;
    }
    if (duration.value <= 0 || !startedPlayback.value) {
      return;
    }
    if (!fromTimeAdvance && !cachePollReady) {
      return;
    }
    buffering.value = false;
    hasPlayedOnce.value = true;
    startRecoverCount = 0;
    clearStartWatchdog();
  }

  function clearStartWatchdog() {
    clearTimeout(startWatchdogTimer);
    startWatchdogTimer = null;
  }

  function armStartWatchdog(token) {
    clearStartWatchdog();
    const startedAt = Date.now();
    const check = () => {
      startWatchdogTimer = null;
      if (token !== sourceToken || failed.value || !buffering.value) {
        return;
      }
      const downloaded =
        props.playableKnown && (Number(props.playableRatio) || 0) >= 0.999;
      const limit = downloaded
        ? START_WATCHDOG_DONE_MS
        : START_WATCHDOG_PARTIAL_MS;
      if (Date.now() - startedAt < limit) {
        startWatchdogTimer = setTimeout(check, 1000);
        return;
      }
      // 另一次重开还卡在 open 里时，直接结束，避免看门狗互相让开后 loading 不再关闭
      if (recovering) {
        failStuck();
        return;
      }
      const resumeAt =
        pendingResumeTime != null
          ? pendingResumeTime
          : Number(props.startTime) || 0;
      void recoverFromStuckStart(resumeAt);
    };
    startWatchdogTimer = setTimeout(check, 1000);
  }

  function failStuck() {
    sourceToken += 1;
    clearStartWatchdog();
    clearSeekWatchdog();
    stopCachePolling();
    recovering = false;
    expectingPlay = false;
    failed.value = true;
    buffering.value = false;
    errorMessage.value = "播放卡住，请关闭后重试";
  }

  async function resetPlayerSession() {
    stopCachePolling();
    clearSeekWatchdog();
    clearStartWatchdog();
    const el = playerEl();
    if (!el || typeof el.destroy !== "function") {
      return true;
    }
    try {
      return await Promise.race([
        el.destroy().then(
          () => true,
          () => false,
        ),
        new Promise((resolve) => {
          setTimeout(() => resolve(false), SESSION_RESET_MS);
        }),
      ]);
    } catch {
      return false;
    }
  }

  async function recoverFromStuckStart(resumeAt) {
    if (recovering || failed.value || !props.src) {
      return;
    }
    if (startRecoverCount >= 1) {
      failStuck();
      return;
    }
    startRecoverCount += 1;
    recovering = true;
    clearSeekWatchdog();
    clearStartWatchdog();
    let reset = false;
    try {
      reset = await resetPlayerSession();
    } finally {
      recovering = false;
    }
    if (!reset || failed.value || !props.src) {
      failStuck();
      return;
    }
    await openSource(props.src, {
      resumeTime: Number.isFinite(resumeAt) && resumeAt > 0 ? resumeAt : 0,
    });
  }

  async function pollCacheState() {
    if (failed.value) {
      return;
    }
    const seconds = await readCacheDuration();
    cacheAhead.value = seconds;
    const waiting = await readPausedForCache();
    if (waiting == null) {
      return;
    }
    pausedForCache.value = waiting;
    cachePollReady = true;
    if (waiting) {
      buffering.value = true;
    } else {
      maybeClearBuffering();
    }
  }

  function startCachePolling() {
    clearInterval(cacheTimer);
    void pollCacheState();
    cacheTimer = setInterval(() => {
      void pollCacheState();
    }, 500);
  }

  function stopCachePolling() {
    clearInterval(cacheTimer);
    cacheTimer = null;
  }

  function showHud(iconComp, text, duration = 650) {
    clearTimeout(hudTimer);
    hudTimer = null;
    hudIcon.value = iconComp;
    hudText.value = text;
    hudVisible.value = true;

    if (duration && duration > 0) {
      isHudPausedPermanent.value = false;
      hudTimer = setTimeout(() => {
        hudTimer = null;
        // 如果当前是暂停状态（且非缓冲、非失败），且已经开始播放，恢复常驻暂停提示
        if (
          paused.value &&
          !buffering.value &&
          !failed.value &&
          startedPlayback.value
        ) {
          hudIcon.value = IconPause;
          hudText.value = "暂停";
          isHudPausedPermanent.value = true;
        } else {
          // 播放中：直接淡出隐藏；此时务必保留当前的 hudIcon 与 hudText，确保淡出过程中绝不闪变
          hudVisible.value = false;
          isHudPausedPermanent.value = false;
        }
      }, duration);
    } else {
      // duration 为 0 或 null 时表示常驻显示（如暂停）
      isHudPausedPermanent.value = true;
    }
  }

  function onHudClick() {
    if (isHudPausedPermanent.value && paused.value) {
      togglePlay();
    }
  }

  function errorText(error) {
    if (!error) {
      return "";
    }
    if (typeof error === "string") {
      return error;
    }
    return error.message || error.detail || String(error);
  }

  function isProbeError(error) {
    const text = errorText(error);
    return /shared.?texture|webgpu|GPUDevice|getContext|WebGL/i.test(text);
  }

  function clearSeekWatchdog() {
    clearTimeout(seekWatchdogTimer);
    seekWatchdogTimer = null;
    advanceSinceSeek = 0;
  }

  function armSeekWatchdog() {
    clearTimeout(seekWatchdogTimer);
    advanceSinceSeek = 0;
    seekWatchdogTimer = setTimeout(() => {
      seekWatchdogTimer = null;
      if (failed.value || !startedPlayback.value) {
        return;
      }
      // 用户主动暂停时不重开源，只在真正卡住（缓冲/等缓存）时恢复
      if (paused.value && !pausedForCache.value && !buffering.value) {
        return;
      }
      void recoverStream(lastPlaybackTime || currentTime.value);
    }, SEEK_WATCHDOG_MS);
  }

  function noteSeekAdvance() {
    if (!seekWatchdogTimer) {
      recoverCount = 0;
      return;
    }
    advanceSinceSeek += 1;
    if (advanceSinceSeek >= SEEK_ADVANCE_NEEDED) {
      clearSeekWatchdog();
      recoverCount = 0;
    }
  }

  function commitSeek(target) {
    const el = playerEl();
    if (!el) {
      return false;
    }
    buffering.value = true;
    el.seek(target);
    currentTime.value = target;
    emit("time", currentTime.value, duration.value);
    armSeekWatchdog();
    return true;
  }

  function requestSeek(target, { clamp = false } = {}) {
    const el = playerEl();
    const durationSec = duration.value || el?.duration || 0;
    if (!el || durationSec <= 0) {
      return false;
    }
    let next = Math.min(durationSec, Math.max(0, Number(target) || 0));
    if (next > seekLimitTime.value + 0.05) {
      if (!clamp) {
        dragRatio.value = null;
        showHud(IconExclamationCircleFill, "该位置尚未下载");
        return false;
      }
      next = Number.isFinite(seekLimitTime.value)
        ? Math.max(0, seekLimitTime.value)
        : next;
    }
    return commitSeek(next);
  }

  async function recoverStream(resumeAt) {
    if (recovering || failed.value || !props.src) {
      return;
    }
    if (recoverCount >= RECOVER_MAX) {
      failed.value = true;
      buffering.value = false;
      errorMessage.value = "播放卡住，请关闭后重试";
      return;
    }
    recoverCount += 1;
    recovering = true;
    clearSeekWatchdog();
    try {
      await openSource(props.src, { resumeTime: resumeAt });
    } finally {
      recovering = false;
    }
  }

  async function openSource(url, { resumeTime } = {}) {
    const token = ++sourceToken;
    clearStartWatchdog();
    await nextTick();
    const el = playerEl();
    if (!url) {
      return;
    }
    startedPlayback.value = false;
    lastPlaybackTime = 0;
    duration.value = 0;
    cacheAhead.value = 0;
    pausedForCache.value = false;
    awaitingStartSeek = false;
    cachePollReady = false;
    pendingResumeTime =
      Number.isFinite(resumeTime) && resumeTime > 0 ? resumeTime : null;
    clearSeekWatchdog();
    if (!el || typeof el.open !== "function") {
      failed.value = true;
      buffering.value = false;
      errorMessage.value = "播放器元素未就绪";
      return;
    }
    failed.value = false;
    errorMessage.value = "";
    buffering.value = true;
    appliedStart = false;
    expectingPlay = true;
    currentTime.value = 0;
    playbackRate.value = 1;
    armStartWatchdog(token);
    try {
      await el.open(url);
      if (token !== sourceToken) {
        return;
      }
      startedPlayback.value = true;
      await el.setVolume(Math.round((isMuted.value ? 0 : volume.value) * 100));
      if (token !== sourceToken) {
        return;
      }
      // 默认字幕字号：mpv 默认 55，这里改为 50
      if (typeof el.runCommand === "function") {
        await el.runCommand(["set", "sub-font-size", "50"]);
      }
      if (token !== sourceToken) {
        return;
      }
      startCachePolling();
      await el.play();
      if (token !== sourceToken) {
        return;
      }
      paused.value = false;
      hudVisible.value = false;
      isHudPausedPermanent.value = false;
      maybeClearBuffering();
    } catch (error) {
      if (token !== sourceToken) {
        return;
      }
      clearStartWatchdog();
      expectingPlay = false;
      console.error(error);
      failed.value = true;
      buffering.value = false;
      errorMessage.value = errorText(error);
    }
  }

  async function retryPlayback() {
    recoverCount = 0;
    startRecoverCount = 0;
    failed.value = false;
    errorMessage.value = "";
    if (!props.src) {
      return;
    }
    const resumeAt = lastPlaybackTime || currentTime.value;
    const resume = Number.isFinite(resumeAt) && resumeAt > 1 ? resumeAt : 0;
    const reset = await resetPlayerSession();
    if (!reset) {
      failStuck();
      return;
    }
    startRecoverCount = 0;
    await openSource(props.src, { resumeTime: resume });
  }

  watch(
    () => props.src,
    (url) => {
      hasPlayedOnce.value = false;
      if (url) {
        openSource(url);
      }
    },
  );

  function onState(event) {
    const state = event.detail || {};
    if (Number.isFinite(state.time)) {
      const advanced = state.time > lastPlaybackTime + 0.01;
      currentTime.value = state.time;
      if (awaitingStartSeek && advanced && state.time > 0) {
        awaitingStartSeek = false;
      }
      if (
        advanced &&
        duration.value > 0 &&
        !paused.value &&
        startedPlayback.value
      ) {
        noteSeekAdvance();
        maybeClearBuffering(true);
      }
      lastPlaybackTime = state.time;
    }
    if (Number.isFinite(state.duration) && state.duration > 0) {
      duration.value = state.duration;
      emit("duration", state.duration);
      const resumeAt =
        pendingResumeTime != null ? pendingResumeTime : props.startTime;
      if (!appliedStart && resumeAt > 0 && resumeAt < state.duration - 2) {
        appliedStart = true;
        pendingResumeTime = null;
        awaitingStartSeek = true;
        requestSeek(resumeAt, { clamp: true });
      } else {
        maybeClearBuffering();
      }
    }
    if (state.status === "Playing") {
      expectingPlay = false;
      startedPlayback.value = true;
      paused.value = false;
      hudVisible.value = false;
      isHudPausedPermanent.value = false;
      maybeClearBuffering();
      readCacheDuration().then((seconds) => {
        cacheAhead.value = seconds;
      });
    } else if (state.status === "Paused") {
      // libmpv 打开文件时默认 pause=yes，起播过程中的暂停事件要忽略
      if (expectingPlay || pausedForCache.value) {
        return;
      }
      paused.value = true;
      if (!buffering.value && !failed.value && startedPlayback.value) {
        if (!hudTimer || isHudPausedPermanent.value) {
          showHud(IconPause, "暂停", 0);
        }
      }
    } else if (state.status === "Opening") {
      buffering.value = true;
    } else if (state.status === "Ended") {
      const nearEnd =
        duration.value > 0 &&
        lastPlaybackTime >= duration.value - NEAR_END_SECONDS;
      if (nearEnd) {
        paused.value = true;
      } else {
        void recoverStream(lastPlaybackTime || currentTime.value);
      }
    }
    emit("time", currentTime.value, duration.value);
  }

  async function onMpvError(event) {
    const detail = event.detail || event;
    console.error(detail);
    // 初始化时 WebGPU/WebGL 探测失败是噪音；不要回退到 webgl，
    // 软件渲染每帧整幅 RGBA 走主进程 IPC，会把程序卡死
    if (!startedPlayback.value && isProbeError(detail)) {
      return;
    }
    failed.value = true;
    buffering.value = false;
    errorMessage.value = errorText(detail);
  }

  async function togglePlay() {
    const el = playerEl();
    if (!el || failed.value) {
      return;
    }
    expectingPlay = false;
    if (paused.value) {
      await el.play();
      paused.value = false;
      showHud(IconPlayArrow, "播放", 500);
    } else {
      await el.pause();
      paused.value = true;
      showHud(IconPause, "暂停", 0);
    }
  }

  function handleShellClick(event) {
    // 如果直接点击视口区域，切换播放/暂停
    if (
      event.target === shellRef.value ||
      event.target?.tagName?.toLowerCase() === "mpv-video"
    ) {
      togglePlay();
    }
  }

  function seekDelta(seconds) {
    if (!duration.value) {
      return;
    }
    const target = Math.min(
      duration.value,
      Math.max(0, currentTime.value + seconds),
    );
    if (!requestSeek(target)) {
      return;
    }
    if (seconds > 0) {
      showHud(IconForward, `+${seconds}s`);
    } else {
      showHud(IconBackward, `${seconds}s`);
    }
  }

  function onProgressHover(event) {
    const area = event.currentTarget;
    if (!area || !duration.value) {
      return;
    }
    const rect = area.getBoundingClientRect();
    const ratio = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width),
    );
    hoverRatio.value = ratio;
    hoverTime.value = ratio * duration.value;
  }

  function startProgressSeek(event) {
    const area = event.currentTarget;
    if (!duration.value || !area) {
      return;
    }
    isDraggingSeek = true;
    const rect = area.getBoundingClientRect();
    const ratioFromEvent = (clientX) =>
      Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));

    dragRatio.value = ratioFromEvent(event.clientX);
    hoverRatio.value = dragRatio.value;
    hoverTime.value = dragRatio.value * duration.value;

    const onMouseMove = (moveEvent) => {
      if (!isDraggingSeek) {
        return;
      }
      const moveRatio = ratioFromEvent(moveEvent.clientX);
      dragRatio.value = moveRatio;
      hoverRatio.value = moveRatio;
      hoverTime.value = moveRatio * duration.value;
    };

    const onMouseUp = (upEvent) => {
      isDraggingSeek = false;
      const upRatio = ratioFromEvent(upEvent.clientX);
      dragRatio.value = null;
      hoverTime.value = null;
      requestSeek(upRatio * duration.value);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  function persistVolume(immediate = false) {
    const next = clampVolume(volume.value);
    const saved = clampVolume(settingStore.settings.playerVolume);
    if (next === saved) {
      clearTimeout(volumeSaveTimer);
      volumeSaveTimer = null;
      return;
    }
    const write = () => {
      volumeSaveTimer = null;
      settingStore.update({ playerVolume: next });
    };
    clearTimeout(volumeSaveTimer);
    if (immediate) {
      write();
      return;
    }
    volumeSaveTimer = setTimeout(write, VOLUME_SAVE_DELAY);
  }

  function restoreVolume(saved) {
    const next = clampVolume(saved);
    volume.value = next;
    if (next > 0) {
      lastNonMuteVolume = next;
    }
  }

  function onVolumeChange(val) {
    const normalized = clampVolume(val);
    volume.value = normalized;
    if (normalized > 0) {
      isMuted.value = false;
      lastNonMuteVolume = normalized;
    }
    playerEl()?.setVolume(Math.round(normalized * 100));
    persistVolume();
  }

  function startVolumeSeek(event) {
    const slider = event.currentTarget;
    if (!slider) {
      return;
    }
    const rect = slider.getBoundingClientRect();
    const calculateVolume = (clientX) => {
      const ratio = (clientX - rect.left) / rect.width;
      return Math.min(1, Math.max(0, ratio));
    };

    const initialVal = calculateVolume(event.clientX);
    onVolumeChange(initialVal);

    const onMouseMove = (moveEvent) => {
      const nextVal = calculateVolume(moveEvent.clientX);
      onVolumeChange(nextVal);
    };

    const onMouseUp = () => {
      persistVolume(true);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  function onVolumeWheel(event) {
    const delta = event.deltaY < 0 ? 0.05 : -0.05;
    const nextVal = Math.min(
      1,
      Math.max(0, (isMuted.value ? 0 : volume.value) + delta),
    );
    onVolumeChange(Number(nextVal.toFixed(2)));
  }

  function toggleMute() {
    if (isMuted.value) {
      isMuted.value = false;
      volume.value = lastNonMuteVolume || DEFAULT_VOLUME;
      playerEl()?.setVolume(Math.round(volume.value * 100));
    } else {
      lastNonMuteVolume = volume.value;
      isMuted.value = true;
      playerEl()?.setVolume(0);
    }
  }

  async function setPlaybackRate(rate, options = {}) {
    const next = Number(rate?.value ?? rate);
    if (!SPEED_OPTIONS.includes(next)) {
      return;
    }
    const el = playerEl();
    if (!el?.runCommand) {
      return;
    }
    await el.runCommand(["set", "speed", String(next)]);
    playbackRate.value = next;
    if (!options.silent) {
      showHud(IconForward, `倍速 ${next}x`);
    }
  }

  async function getEmbeddedTracks(options = {}) {
    const retry = options.retry !== false;
    const el = playerEl();
    if (!el?.getProperty) {
      return { subtitles: [], audios: [] };
    }
    const attempts = retry ? 6 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const raw = await el.getProperty("track-list");
      const tracks = parseEmbeddedTracks(raw);
      if (tracks.subtitles.length || attempt >= attempts - 1) {
        return tracks;
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    return { subtitles: [], audios: [] };
  }

  async function getEmbeddedSubtitleTracks(options = {}) {
    const tracks = await getEmbeddedTracks(options);
    return tracks.subtitles;
  }

  async function applySubtitleOption(option) {
    const el = playerEl();
    if (!el?.runCommand) {
      return;
    }
    if (!option || option.source === "off") {
      await el.runCommand(["set", "sid", "no"]);
      return;
    }
    if (option.source === "embedded") {
      await el.runCommand(["set", "sid", String(option.trackId)]);
      await el.runCommand(["set", "sub-visibility", "yes"]);
      return;
    }
    const source = option.streamUrl || option.filePath;
    if (!source) {
      return;
    }
    await el.runCommand(["set", "sid", "no"]);
    await el.runCommand(["sub-add", source, "select"]);
    await el.runCommand(["set", "sub-visibility", "yes"]);
  }

  async function applyAudioOption(option) {
    const el = playerEl();
    if (!el?.runCommand || !option?.trackId) {
      return;
    }
    await el.runCommand(["set", "aid", String(option.trackId)]);
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
      isFullscreen.value = false;
    } else {
      shellRef.value?.requestFullscreen?.();
      isFullscreen.value = true;
    }
  }

  function onFullscreenClick(event) {
    toggleFullscreen();
    event.currentTarget?.blur();
  }

  function handleFullscreenChange() {
    isFullscreen.value = Boolean(document.fullscreenElement);
  }

  function keepControlsVisible() {
    controlsVisible.value = true;
    clearTimeout(hideTimer);
    hideTimer = null;
  }

  function shouldKeepControls() {
    return (
      paused.value ||
      isDraggingSeek ||
      pointerOnControls.value ||
      menuOpenCount > 0
    );
  }

  function scheduleHideControls() {
    clearTimeout(hideTimer);
    hideTimer = null;
    if (shouldKeepControls()) {
      return;
    }
    hideTimer = setTimeout(() => {
      hideTimer = null;
      if (!shouldKeepControls()) {
        controlsVisible.value = false;
      }
    }, 2400);
  }

  function onControlsEnter() {
    pointerOnControls.value = true;
    keepControlsVisible();
  }

  function onControlsLeave(event) {
    if (isLeavingToMenu(event)) {
      return;
    }
    pointerOnControls.value = false;
    scheduleHideControls();
  }

  function onMenuVisibleChange(visible) {
    menuOpenCount += visible ? 1 : -1;
    if (menuOpenCount < 0) {
      menuOpenCount = 0;
    }
    if (visible) {
      keepControlsVisible();
      return;
    }
    scheduleHideControls();
  }

  function isLeavingToMenu(event) {
    const next = event?.relatedTarget;
    if (!next || typeof next.closest !== "function") {
      return false;
    }
    return Boolean(
      next.closest(".arco-dropdown") ||
      next.closest(".arco-trigger-popup") ||
      next.closest(".arco-tooltip-popup"),
    );
  }

  function handleMouseMove() {
    keepControlsVisible();
    scheduleHideControls();
  }

  function handleMouseLeave(event) {
    if (isLeavingToMenu(event) || menuOpenCount > 0) {
      return;
    }
    pointerOnControls.value = false;
    scheduleHideControls();
  }

  function cancelPressTimer() {
    clearTimeout(pressTimer);
    pressTimer = null;
  }

  async function enterBoost() {
    pressTimer = null;
    if (inBoost) {
      return;
    }
    inBoost = true;
    pressOriginalRate = playbackRate.value;
    if (pressOriginalRate !== BOOST_RATE) {
      await setPlaybackRate(BOOST_RATE, { silent: true });
    }
  }

  async function exitBoost() {
    inBoost = false;
    await setPlaybackRate(pressOriginalRate, { silent: true });
  }

  function onKeydown(event) {
    // 如果焦点在 input 或 textarea 上则不拦截快捷键
    const tag = document.activeElement?.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea") {
      return;
    }

    if (event.code === "Space") {
      event.preventDefault();
      togglePlay();
    } else if (event.code === "ArrowLeft" || event.code === "ArrowRight") {
      event.preventDefault();
      if (event.repeat) {
        return;
      }
      // 合集上下集：Shift + ←/→，按住不连跳
      if (event.shiftKey) {
        if (event.code === "ArrowLeft") {
          if (props.hasPrev) {
            emit("prev-episode");
          }
        } else if (props.hasNext) {
          emit("next-episode");
        }
        return;
      }
      // 点按快退/快进 10s，长按 3x：先计时，松开时再决定
      cancelPressTimer();
      pressCode = event.code;
      pressTimer = setTimeout(() => {
        void enterBoost();
      }, LONG_PRESS_MS);
    } else if (event.code === "ArrowUp") {
      event.preventDefault();
      const next = Math.min(1, volume.value + 0.05);
      onVolumeChange(Number(next.toFixed(2)));
    } else if (event.code === "ArrowDown") {
      event.preventDefault();
      const next = Math.max(0, volume.value - 0.05);
      onVolumeChange(Number(next.toFixed(2)));
    } else if (event.key.toLowerCase() === "f") {
      event.preventDefault();
      toggleFullscreen();
    } else if (event.key.toLowerCase() === "m") {
      event.preventDefault();
      toggleMute();
    }
  }

  function onKeyup(event) {
    if (!pressCode || event.code !== pressCode) {
      return;
    }
    const code = pressCode;
    cancelPressTimer();
    pressCode = null;
    if (inBoost) {
      void exitBoost();
      return;
    }
    seekDelta(code === "ArrowRight" ? 10 : -10);
  }

  function onWindowBlur() {
    if (!pressCode && !inBoost) {
      return;
    }
    cancelPressTimer();
    pressCode = null;
    if (inBoost) {
      void exitBoost();
    }
  }

  onMounted(async () => {
    window.addEventListener("keydown", onKeydown);
    window.addEventListener("keyup", onKeyup);
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    await settingStore.load();
    restoreVolume(settingStore.settings.playerVolume);
    if (props.src) {
      openSource(props.src);
    }
  });

  function destroy() {
    if (teardownPromise) {
      return teardownPromise;
    }
    persistVolume(true);
    stopCachePolling();
    clearSeekWatchdog();
    clearStartWatchdog();
    clearTimeout(hideTimer);
    clearTimeout(hudTimer);
    clearTimeout(volumeSaveTimer);
    const el = playerEl();
    teardownPromise = (async () => {
      if (!el) {
        return;
      }
      // 必须先 stop：destroy 可能卡在共享纹理释放，不先停就会继续出声
      try {
        if (typeof el.stop === "function") {
          await el.stop();
        }
      } catch {
        // ignore
      }
      try {
        if (typeof el.destroy === "function") {
          await el.destroy();
        }
      } catch {
        // ignore
      }
    })();
    return teardownPromise;
  }

  onUnmounted(() => {
    window.removeEventListener("keydown", onKeydown);
    window.removeEventListener("keyup", onKeyup);
    window.removeEventListener("blur", onWindowBlur);
    document.removeEventListener("fullscreenchange", handleFullscreenChange);
    cancelPressTimer();
    pressCode = null;
    destroy();
  });

  return {
    SPEED_OPTIONS,
    mpvRef,
    shellRef,
    paused,
    buffering,
    hasPlayedOnce,
    failed,
    errorMessage,
    currentTime,
    duration,
    hasHours,
    volume,
    playbackRate,
    isMuted,
    isFullscreen,
    controlsVisible,
    displayVolumeRatio,
    hoverTime,
    hoverRatio,
    hudVisible,
    hudIcon,
    hudText,
    isHudPausedPermanent,
    playedRatio,
    downloadRatio,
    showDownloadHatch,
    onState,
    onMpvError,
    onHudClick,
    handleMouseMove,
    handleMouseLeave,
    handleShellClick,
    toggleFullscreen,
    togglePlay,
    seekDelta,
    onProgressHover,
    startProgressSeek,
    onVolumeWheel,
    toggleMute,
    startVolumeSeek,
    setPlaybackRate,
    onMenuVisibleChange,
    onControlsEnter,
    onControlsLeave,
    onFullscreenClick,
    getEmbeddedTracks,
    getEmbeddedSubtitleTracks,
    applySubtitleOption,
    applyAudioOption,
    retryPlayback,
    destroy,
    readCacheDuration,
    getCurrentTime: () => currentTime.value || playerEl()?.currentTime || 0,
    getDuration: () => duration.value || playerEl()?.duration || 0,
  };
}
