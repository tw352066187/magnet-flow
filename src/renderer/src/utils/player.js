export function openPlayer(taskOrHash, fileIndex) {
  const infoHash =
    typeof taskOrHash === 'string' ? taskOrHash : taskOrHash?.infoHash
  if (!infoHash) {
    return Promise.reject(new Error('缺少 infoHash'))
  }
  const file =
    fileIndex ??
    (typeof taskOrHash === 'object' ? taskOrHash.selectedFileIndex : 0) ??
    0
  return window.magnetAPI.openPlayerWindow(infoHash, Number(file) || 0)
}
