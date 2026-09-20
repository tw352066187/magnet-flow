import { Message } from "@arco-design/web-vue";
import { useTorrentStore } from "@renderer/stores/torrent";
import { openPlayer } from "@renderer/utils/player";

function pickMessage(task) {
  if (task.needsFilePick) {
    if (task.filePickConfirmed) {
      return task.reused
        ? "任务已在列表中，请选择要追加的视频，就绪后自动起播"
        : "请选择要追加的视频，就绪后自动起播";
    }
    return task.reused
      ? "任务已在列表中，请选择要下载的视频"
      : "请选择要下载的视频";
  }
  return "正在获取元数据，就绪后自动起播";
}

export function usePlayMagnet() {
  const torrentStore = useTorrentStore();

  async function goPlay(task, fileIndex) {
    const index =
      fileIndex == null ? task.selectedFileIndex : Number(fileIndex);
    if (
      Number.isFinite(index) &&
      index >= 0 &&
      index !== task.selectedFileIndex
    ) {
      await torrentStore.selectFile(task.infoHash, index);
    }
    await openPlayer(task, index);
  }

  async function addMagnet(magnetUri, { playNow = false, fileIndex } = {}) {
    const task = await torrentStore.addMagnet(magnetUri);
    if (playNow && task.infoHash) {
      if (task.needsFilePick || task.status === "metadata" || !task.ready) {
        torrentStore.requestPlayAfterPick(task.infoHash, fileIndex);
        Message.info(pickMessage(task));
        return task;
      }
      await goPlay(task, fileIndex);
      return task;
    }
    if (task.needsFilePick) {
      Message.info(
        task.reused
          ? task.filePickConfirmed
            ? "任务已在列表中，请选择要追加的视频"
            : "任务已在列表中，请选择要下载的视频"
          : "请选择要下载的视频",
      );
    } else if (task.reused) {
      Message.info("该任务已在列表中");
    } else {
      Message.success("已加入任务列表");
    }
    return task;
  }

  return {
    addMagnet,
    goPlay,
  };
}
