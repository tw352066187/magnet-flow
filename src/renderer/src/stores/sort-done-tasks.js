/** 有效完成时间（毫秒）；0 / 空 / 非法都视为未知 */
function completedAtValue(task) {
  const time = Number(task?.completedAt);
  return Number.isFinite(time) && time > 0 ? time : 0;
}

/**
 * 已完成列表：有完成时间的按 completedAt 从新到旧。
 * 没有完成时间的排在所有有时间的任务之后，彼此保持原列表相对顺序。
 */
export function sortDoneTasks(list = []) {
  return list
    .filter((task) => task?.status === "done")
    .sort((a, b) => {
      const aTime = completedAtValue(a);
      const bTime = completedAtValue(b);
      if (aTime === bTime) {
        return 0;
      }
      if (!aTime) {
        return 1;
      }
      if (!bTime) {
        return -1;
      }
      return bTime - aTime;
    });
}
