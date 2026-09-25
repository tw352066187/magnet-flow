import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { sortDoneTasks } from "./sort-done-tasks";

export const useTorrentStore = defineStore("torrent", () => {
  const tasks = ref([]);
  const adding = ref(false);
  const playAfterPick = ref(new Map());

  const taskMap = computed(() => {
    const map = new Map();
    for (const task of tasks.value) {
      map.set(task.infoHash, task);
    }
    return map;
  });

  const downloadingTasks = computed(() =>
    tasks.value.filter((task) => task.status !== "done"),
  );

  const doneTasks = computed(() => sortDoneTasks(tasks.value));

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

  async function confirmFiles(infoHash, indexes) {
    const task = await window.magnetAPI.confirmFiles(infoHash, indexes);
    upsert(task);
    return task;
  }

  async function pauseFile(infoHash, fileIndex) {
    const task = await window.magnetAPI.pauseFile(infoHash, fileIndex);
    upsert(task);
    return task;
  }

  async function resumeFile(infoHash, fileIndex) {
    const task = await window.magnetAPI.resumeFile(infoHash, fileIndex);
    upsert(task);
    return task;
  }

  async function removeFile(infoHash, fileIndex) {
    const result = await window.magnetAPI.removeFile(infoHash, fileIndex);
    if (result?.ok && !result.infoHash) {
      tasks.value = tasks.value.filter((item) => item.infoHash !== infoHash);
      return result;
    }
    if (result?.infoHash) {
      upsert(result);
    }
    return result;
  }

  async function cancelFilePick(infoHash) {
    const result = await window.magnetAPI.cancelFilePick(infoHash);
    if (result?.ok && !result.infoHash) {
      tasks.value = tasks.value.filter((item) => item.infoHash !== infoHash);
      return result;
    }
    if (result?.infoHash) {
      upsert(result);
    }
    return result;
  }

  function requestPlayAfterPick(infoHash, fileIndex) {
    const next = new Map(playAfterPick.value);
    const index = Number(fileIndex);
    next.set(infoHash, Number.isFinite(index) && index >= 0 ? index : null);
    playAfterPick.value = next;
  }

  function takePlayAfterPick(infoHash) {
    if (!playAfterPick.value.has(infoHash)) {
      return null;
    }
    const fileIndex = playAfterPick.value.get(infoHash);
    const next = new Map(playAfterPick.value);
    next.delete(infoHash);
    playAfterPick.value = next;
    return { fileIndex };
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
    downloadingTasks,
    doneTasks,
    getTask,
    setTasks,
    addMagnet,
    pauseTorrent,
    resumeTorrent,
    retryTorrent,
    removeTorrent,
    selectFile,
    confirmFiles,
    pauseFile,
    resumeFile,
    removeFile,
    cancelFilePick,
    requestPlayAfterPick,
    takePlayAfterPick,
    refresh,
  };
});
