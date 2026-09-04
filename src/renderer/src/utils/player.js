export function openPlayer(taskOrHash, fileIndex) {
  const infoHash =
    typeof taskOrHash === "string" ? taskOrHash : taskOrHash?.infoHash;
  if (!infoHash) {
    return Promise.reject(new Error("缺少 infoHash"));
  }
  const file =
    fileIndex ??
    (typeof taskOrHash === "object" ? taskOrHash.selectedFileIndex : 0) ??
    0;
  return window.magnetAPI.openPlayerWindow(infoHash, Number(file) || 0);
}

export async function openExternal(taskOrHash) {
  const task = typeof taskOrHash === "object" ? taskOrHash : null;
  const infoHash = task ? task.infoHash : taskOrHash;
  if (!infoHash && !task?.streamUrl) {
    throw new Error("无效任务或缺少播放地址");
  }
  return window.magnetAPI.openExternalPlayer(
    task?.streamUrl || "",
    undefined,
    infoHash,
  );
}
