import assert from "node:assert/strict";
import test from "node:test";

import {
  NON_FAILURE_OVERLAY_ERROR_CODES,
  RECONNECT_DELAY_MS,
  connectionFailureShouldShowOverlay,
  shouldReconnectAfterDisconnect,
  shouldStopReconnectAfterParameterInvalid,
  createReconnectController,
} from "../public/js/connection-reconnect.js";

function fakeTimers() {
  let nextId = 1;
  const tasks = new Map();
  return {
    setTimer(callback, delay) {
      const id = nextId++;
      tasks.set(id, { callback, delay });
      return id;
    },
    clearTimer(id) {
      tasks.delete(id);
    },
    runNext() {
      const [id, task] = tasks.entries().next().value ?? [];
      if (task === undefined) return false;
      tasks.delete(id);
      task.callback();
      return task.delay;
    },
    get size() {
      return tasks.size;
    },
  };
}

test("uses the native two-second reconnect interval", () => {
  const timers = fakeTimers();
  const attempts = [];
  const controller = createReconnectController({
    onAttempt: attempt => attempts.push(attempt),
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  assert.equal(controller.start({ reason: "Connection lost", lastChannelId: "12" }), true);
  assert.equal(timers.size, 1);
  assert.equal(timers.runNext(), RECONNECT_DELAY_MS);
  assert.deepEqual(attempts, [{
    reason: "Connection lost",
    message: "",
    allowAbort: true,
    lastChannelId: "12",
    address: "",
    attempts: 1,
  }]);
  assert.equal(timers.size, 0);
});

test("reconnects only for the native connection-loss and shutdown errors", () => {
  assert.equal(shouldReconnectAfterDisconnect({ errorCode: 1793 }), true);
  assert.equal(shouldReconnectAfterDisconnect({ errorCode: 1026 }), true);
  assert.equal(shouldReconnectAfterDisconnect({ errorCode: 1028 }), false);
  assert.equal(shouldReconnectAfterDisconnect({ errorCode: 519 }), false);
  assert.equal(shouldReconnectAfterDisconnect({ errorCode: 6 }), false);
  assert.equal(shouldReconnectAfterDisconnect({}), false);
});

test("matches the native connection overlay exclusions", () => {
  assert.deepEqual(NON_FAILURE_OVERLAY_ERROR_CODES, [0, 1028, 519]);
  assert.equal(connectionFailureShouldShowOverlay({ errorCode: 0 }), false);
  assert.equal(connectionFailureShouldShowOverlay({ errorCode: 1028 }), false);
  assert.equal(connectionFailureShouldShowOverlay({ errorCode: 519 }), false);
  assert.equal(connectionFailureShouldShowOverlay({ errorCode: "1028" }), false);
  assert.equal(connectionFailureShouldShowOverlay({ errorCode: 6 }), true);
  assert.equal(connectionFailureShouldShowOverlay({}), true);
  assert.equal(connectionFailureShouldShowOverlay({ errorCode: 0, reconnecting: true }), true);
});

test("stops the native retry loop on ParameterInvalid after the first retry", () => {
  assert.equal(
    shouldStopReconnectAfterParameterInvalid({ errorCode: 1538, attempts: 0 }),
    false,
  );
  assert.equal(
    shouldStopReconnectAfterParameterInvalid({ errorCode: 1538, attempts: 1 }),
    false,
  );
  assert.equal(
    shouldStopReconnectAfterParameterInvalid({ errorCode: 1538, attempts: 2 }),
    true,
  );
  assert.equal(
    shouldStopReconnectAfterParameterInvalid({ errorCode: 6, attempts: 8 }),
    false,
  );
});

test("keeps the explicit reconnect field for older bridge compatibility", () => {
  assert.equal(
    shouldReconnectAfterDisconnect({ reconnect: true }),
    false,
    "a legacy reconnect flag cannot broaden the native error-code contract",
  );
  assert.equal(shouldReconnectAfterDisconnect({ reconnect: false }), false);
});

test("coalesces duplicate disconnects and schedules a retry after each attempt", () => {
  const timers = fakeTimers();
  const attempts = [];
  const controller = createReconnectController({
    onAttempt: attempt => attempts.push(attempt.attempts),
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  controller.start({ reason: "lost" });
  assert.equal(controller.start({ reason: "lost again" }), false);
  assert.equal(timers.size, 1);
  timers.runNext();
  controller.retry();
  controller.retry();
  assert.equal(timers.size, 1);
  timers.runNext();
  assert.deepEqual(attempts, [1, 2]);
});

test("channel-full fallback updates the native message and cannot be aborted", () => {
  const timers = fakeTimers();
  let attempt;
  const controller = createReconnectController({
    onAttempt: value => { attempt = value; },
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  controller.start({ reason: "channel full", allowAbort: true });
  controller.retry({
    message: "Channel full, reconnecting to default channel...",
    allowAbort: false,
  });
  timers.runNext();
  assert.equal(attempt.allowAbort, false);
  assert.equal(attempt.message, "Channel full, reconnecting to default channel...");
});

test("stop clears a pending retry and all reconnect state", () => {
  const timers = fakeTimers();
  let attempts = 0;
  const controller = createReconnectController({
    onAttempt: () => { attempts += 1; },
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  controller.start({ reason: "lost" });
  controller.stop();
  assert.equal(timers.size, 0);
  assert.equal(controller.active, false);
  assert.equal(controller.state, null);
  timers.runNext();
  assert.equal(attempts, 0);
});
