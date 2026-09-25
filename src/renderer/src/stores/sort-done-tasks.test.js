import assert from "node:assert/strict";
import test from "node:test";
import { sortDoneTasks } from "./sort-done-tasks.js";

const older = 1_700_000_000_000;
const newer = older + 60_000;

function task(infoHash, status, completedAt) {
  return { infoHash, status, completedAt };
}

test("已完成任务按完成时间从新到旧", () => {
  const sorted = sortDoneTasks([
    task("a", "done", older),
    task("b", "downloading", newer),
    task("c", "done", newer),
    task("d", "done", older + 1),
  ]);
  assert.deepEqual(
    sorted.map((item) => item.infoHash),
    ["c", "d", "a"],
  );
});

test("没有完成时间的排在有时间的后面，并保持原相对顺序", () => {
  const sorted = sortDoneTasks([
    task("unknown-1", "done", 0),
    task("newest", "done", newer),
    task("unknown-2", "done", null),
    task("middle", "done", older),
    task("unknown-3", "done", undefined),
    task("bad", "done", Number.NaN),
  ]);
  assert.deepEqual(
    sorted.map((item) => item.infoHash),
    ["newest", "middle", "unknown-1", "unknown-2", "unknown-3", "bad"],
  );
});

test("完成时间相同则保持原相对顺序", () => {
  const sorted = sortDoneTasks([
    task("first", "done", older),
    task("second", "done", older),
  ]);
  assert.deepEqual(
    sorted.map((item) => item.infoHash),
    ["first", "second"],
  );
});
