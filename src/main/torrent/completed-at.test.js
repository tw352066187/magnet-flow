import assert from "node:assert/strict";
import test from "node:test";
import {
  nextCompletedAt,
  shouldForgetCompletion,
  trustworthyMtime,
} from "./completed-at.js";

const startedAt = 1_700_000_000_000;
const lastNight = startedAt - 12 * 60 * 60 * 1000;
const now = startedAt + 4_000;
const freshMtime = startedAt + 2_000;

test("重启后保留已落盘的完成时间，不用本次启动刷出来的 mtime", () => {
  const reopened = nextCompletedAt({
    current: lastNight,
    finished: true,
    wasFinished: true,
    justFinished: false,
    mtimeMs: freshMtime,
    now,
    startedAt,
  });
  assert.equal(reopened, lastNight);
});

test("上次打开时记下的时间，再次打开不会被改成现在", () => {
  const firstOpen = nextCompletedAt({
    current: 0,
    finished: true,
    wasFinished: false,
    justFinished: true,
    mtimeMs: freshMtime,
    now: startedAt + 1_000,
    startedAt,
  });
  const nextStart = firstOpen + 24 * 60 * 60 * 1000;
  const secondOpen = nextCompletedAt({
    current: firstOpen,
    finished: true,
    wasFinished: true,
    justFinished: false,
    mtimeMs: nextStart + 1_500,
    now: nextStart + 3_000,
    startedAt: nextStart,
  });
  assert.equal(firstOpen, startedAt + 1_000);
  assert.equal(secondOpen, firstOpen);
});

test("以前就完成、但没有记录时，用早于本次启动的文件时间", () => {
  assert.equal(
    nextCompletedAt({
      current: 0,
      finished: true,
      wasFinished: true,
      justFinished: false,
      mtimeMs: lastNight,
      now,
      startedAt,
    }),
    lastNight,
  );
});

test("没有记录且文件时间是本次启动刷出来的，不编造完成时间", () => {
  assert.equal(
    nextCompletedAt({
      current: 0,
      finished: true,
      wasFinished: true,
      justFinished: false,
      mtimeMs: freshMtime,
      now,
      startedAt,
    }),
    0,
  );
  assert.equal(trustworthyMtime(freshMtime, startedAt, now), 0);
  assert.equal(trustworthyMtime(lastNight, startedAt, now), lastNight);
});

test("本次会话里刚下完，记下现在，不用更早的文件时间", () => {
  assert.equal(
    nextCompletedAt({
      current: 0,
      finished: true,
      wasFinished: false,
      justFinished: true,
      mtimeMs: lastNight,
      now,
      startedAt,
    }),
    now,
  );
});

test("落盘时间比文件修改时间晚很多时，改回文件时间", () => {
  const bogusOpen = lastNight + 8 * 60 * 60 * 1000;
  assert.equal(
    nextCompletedAt({
      current: bogusOpen,
      finished: true,
      wasFinished: true,
      justFinished: false,
      mtimeMs: lastNight,
      now: bogusOpen + 60_000,
      startedAt: bogusOpen + 30_000,
    }),
    lastNight,
  );
});

test("完成时间就在文件修改时间附近时，保留落盘记录", () => {
  assert.equal(
    nextCompletedAt({
      current: lastNight + 30_000,
      finished: true,
      wasFinished: true,
      justFinished: false,
      mtimeMs: lastNight,
      now,
      startedAt,
    }),
    lastNight + 30_000,
  );
});

test("已有记录时，误判成刚完成也不会改成现在", () => {
  assert.equal(
    nextCompletedAt({
      current: lastNight,
      finished: true,
      wasFinished: false,
      justFinished: true,
      mtimeMs: freshMtime,
      now,
      startedAt,
    }),
    lastNight,
  );
});

test("还没完成时不写完成时间", () => {
  assert.equal(
    nextCompletedAt({
      current: 0,
      finished: false,
      wasFinished: false,
      justFinished: false,
      mtimeMs: lastNight,
      now,
      startedAt,
    }),
    0,
  );
});

test("进度未知时不清除已有完成记录；进度明确未完成时才清除", () => {
  assert.equal(
    shouldForgetCompletion({
      wasFinished: true,
      finished: false,
      progressKnown: false,
    }),
    false,
  );
  assert.equal(
    shouldForgetCompletion({
      wasFinished: true,
      finished: false,
      progressKnown: true,
    }),
    true,
  );
  assert.equal(
    shouldForgetCompletion({
      wasFinished: true,
      finished: true,
      progressKnown: true,
    }),
    false,
  );

  const savedAt = lastNight;
  const forget = shouldForgetCompletion({
    wasFinished: true,
    finished: false,
    progressKnown: false,
  });
  const kept = nextCompletedAt({
    current: forget ? 0 : savedAt,
    finished: true,
    wasFinished: !forget,
    justFinished: false,
    mtimeMs: freshMtime,
    now,
    startedAt,
  });
  assert.equal(kept, savedAt);
});
