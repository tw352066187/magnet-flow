import { defineStore } from "pinia";
import { computed, ref } from "vue";

export const useTorrentStore = defineStore("torrent", () => {
  const tasks = ref([]);
  const adding = ref(false);

  const taskMap = computed(() => {
    const map = new Map();
    for (const task of tasks.value) {
      map.set(task.infoHash, task);
    }
    return map;
  });

  function setTasks(next) {
    tasks.value = next || [];
  }

  function getTask(infoHash) {
    return (
      taskMap.value.get(infoHash) ||
      tasks.value.find(
        (item) => item.infoHash?.toLowerCase() === infoHash?.toLowerCase(),
      )
    );
  }

  async function addMagnet(magnetUri) {
    adding.value = true;
    try {
      const task = await window.magnetAPI.addMagnet(magnetUri);
      const exists = tasks.value.some(
        (item) => item.infoHash === task.infoHash,
      );
      if (!exists) {
        tasks.value = [task, ...tasks.value];
      } else {
        tasks.value = tasks.value.map((item) =>
          item.infoHash === task.infoHash ? task : item,
        );
      }
      return task;
    } finally {
      adding.value = false;
    }
  }

  async function pauseTorrent(infoHash) {
    const task = await window.magnetAPI.pauseTorrent(infoHash);
    upsert(task);
    return task;
  }

  async function resumeTorrent(infoHash) {
    const task = await window.magnetAPI.resumeTorrent(infoHash);
    upsert(task);
    return task;
  }

  async function retryTorrent(infoHash) {
    const task = await window.magnetAPI.retryTorrent(infoHash);
    upsert(task);
    return task;
  }

  async function removeTorrent(infoHash, deleteFiles) {
    await window.magnetAPI.removeTorrent(infoHash, deleteFiles);
    tasks.value = tasks.value.filter((item) => item.infoHash !== infoHash);
  }

  async function selectFile(infoHash, fileIndex) {
    const task = await window.magnetAPI.selectFile(infoHash, fileIndex);
    upsert(task);
    return task;
  }

  async function focusTorrent(infoHash) {
    const next = await window.magnetAPI.focusTorrent(infoHash);
    if (Array.isArray(next)) {
      tasks.value = next;
    }
  }

  async function unfocusTorrents() {
    const next = await window.magnetAPI.unfocusTorrents();
    if (Array.isArray(next)) {
      tasks.value = next;
    }
  }

  function upsert(task) {
    const index = tasks.value.findIndex(
      (item) => item.infoHash === task.infoHash,
    );
    if (index >= 0) {
      tasks.value[index] = task;
    } else {
      tasks.value.unshift(task);
    }
  }

  async function refresh() {
    tasks.value = await window.magnetAPI.listTasks();
  }

  return {
    tasks,
    adding,
    getTask,
    setTasks,
    addMagnet,
    pauseTorrent,
    resumeTorrent,
    retryTorrent,
    removeTorrent,
    selectFile,
    focusTorrent,
    unfocusTorrents,
    refresh,
  };
});
