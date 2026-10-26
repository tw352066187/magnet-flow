import { defineStore } from "pinia";
import { ref } from "vue";

export const useSettingStore = defineStore("setting", () => {
  const settings = ref({
    downloadPath: "",
    uploadLimit: 0,
    stopUploadWhenIdle: false,
    downloadLimit: -1,
    listenPort: 4240,
    socksProxy: "",
    deleteOnExit: false,
    closeToTray: true,
    playerPath: "",
    maxConcurrentDownloads: 3,
    torrentClawApiKey: "",
    playerVolume: 0.8,
    torrentPickFilters: {
      sortBy: "score",
      verifiedOnly: false,
      audioLang: "",
      onlyChineseSubtitle: false,
    },
  });
  const players = ref([]);
  const history = ref([]);

  async function load() {
    settings.value = await window.magnetAPI.getSettings();
    players.value = await window.magnetAPI.detectPlayers();
    history.value = await window.magnetAPI.listHistory();
  }

  async function update(patch) {
    settings.value = await window.magnetAPI.updateSettings(patch);
    return settings.value;
  }

  async function selectDownloadDir() {
    settings.value = await window.magnetAPI.selectDownloadDir();
    return settings.value;
  }

  async function openDownloadDir() {
    await window.magnetAPI.openDownloadDir();
  }

  async function resetEngineSession() {
    return window.magnetAPI.resetEngineSession();
  }

  async function getProxyStatus() {
    return window.magnetAPI.getProxyStatus();
  }

  async function redetectProxy() {
    return window.magnetAPI.redetectProxy();
  }

  async function saveHistory(item) {
    history.value = await window.magnetAPI.saveHistory(item);
  }

  async function refreshHistory() {
    history.value = await window.magnetAPI.listHistory();
  }

  function setHistory(items) {
    history.value = items;
  }

  async function clearHistory() {
    history.value = await window.magnetAPI.clearHistory();
  }

  return {
    settings,
    players,
    history,
    load,
    update,
    selectDownloadDir,
    openDownloadDir,
    resetEngineSession,
    getProxyStatus,
    redetectProxy,
    saveHistory,
    refreshHistory,
    setHistory,
    clearHistory,
  };
});
