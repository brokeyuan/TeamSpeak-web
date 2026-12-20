import assert from "node:assert/strict";
import test from "node:test";
import {
  TALK_ACTIVITY_TIMEOUT_MS,
  TalkActivityTracker,
  type TalkActivityChange,
} from "./talk-activity.js";

test("emits one start per stream, switches mode, and ends explicitly", () => {
  const changes: TalkActivityChange[] = [];
  const tracker = new TalkActivityTracker(change => changes.push(change));

  tracker.frame(7, "target-uid", "voice");
  tracker.frame(7, "target-uid", "voice");
  tracker.frame(7, "target-uid", "whisper");
  tracker.end(7, "voice");
  tracker.end(7, "whisper");

  assert.deepEqual(changes, [
    { clientId: 7, uid: "target-uid", mode: "voice" },
    { clientId: 7, uid: "target-uid", mode: "whisper" },
    { clientId: 7, uid: "target-uid", mode: null },
  ]);
  assert.equal(tracker.isActive(7), false);
});

test("resets the inactivity timeout while frames continue", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const changes: TalkActivityChange[] = [];
  const tracker = new TalkActivityTracker(change => changes.push(change));

  tracker.frame(7, "target-uid", "voice");
  t.mock.timers.tick(TALK_ACTIVITY_TIMEOUT_MS - 1);
  tracker.frame(7, "target-uid", "voice");
  t.mock.timers.tick(TALK_ACTIVITY_TIMEOUT_MS - 1);
  assert.equal(changes.length, 1);
  t.mock.timers.tick(1);

  assert.deepEqual(changes.at(-1), {
    clientId: 7,
    uid: "target-uid",
    mode: null,
  });
  assert.equal(tracker.isActive(7), false);
});

test("clears only the requested mode and cancels timers on clearAll", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const changes: TalkActivityChange[] = [];
  const tracker = new TalkActivityTracker(change => changes.push(change));

  tracker.frame(7, "voice-uid", "voice");
  tracker.frame(8, "whisper-uid", "whisper");
  tracker.clearMode("whisper");
  assert.deepEqual(changes.at(-1), {
    clientId: 8,
    uid: "whisper-uid",
    mode: null,
  });
  assert.equal(tracker.isActive(7), true);

  const count = changes.length;
  tracker.clearAll();
  t.mock.timers.tick(TALK_ACTIVITY_TIMEOUT_MS);
  assert.equal(changes.length, count);
  assert.equal(tracker.isActive(7), false);
});
