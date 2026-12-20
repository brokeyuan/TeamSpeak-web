import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { createFileTransferStore } from "../public/js/file-transfers.js";

test("runs three uploads at a time and starts queued transfers after completion or cancellation", async () => {
  const store = createFileTransferStore();
  store.connect("isolate");
  const jobs = new Map();
  const ids = Array.from({ length: 5 }, (_, index) => store.enqueue({
    name: String(index), size: 8, direction: "up", channelId: "1",
    run: ({ signal, onProgress }) => new Promise(resolve => {
      jobs.set(index, { onProgress, resolve });
      signal.addEventListener("abort", () => resolve({ fileError: "cancelled" }), { once: true });
    }),
  }));
  await setImmediate();
  assert.deepEqual([...jobs.keys()], [0, 1, 2]);
  jobs.get(0).onProgress(3, 8);
  assert.equal(store.snapshot("server").totals.up, 3);
  jobs.get(0).resolve({ ok: true });
  store.cancel(ids[1]);
  await setImmediate();
  assert.deepEqual([...jobs.keys()], [0, 1, 2, 3, 4]);
  const entries = store.snapshot("channel", "1").entries;
  assert.equal(entries.find(item => item.id === ids[0]).status, "done");
  assert.equal(entries.find(item => item.id === ids[1]).status, "cancelled");
  assert.equal(store.snapshot("channel", "1").totals.up, 8);
  store.disconnect();
});

test("keeps connection-scoped history, supports retry, and clears finished rows without losing traffic totals", async () => {
  let now = 0;
  const store = createFileTransferStore({ now: () => now });
  store.connect("one");
  let attempt = 0;
  const id = store.enqueue({
    name: "report.txt", size: 10, channelId: "1", direction: "down",
    run: async ({ onProgress }) => {
      if (++attempt === 1) {
        onProgress(2, 10);
        return { fileError: "unavailable" };
      }
      onProgress(10, 10);
      return { ok: true };
    },
  });
  await setImmediate();
  assert.equal(store.snapshot("server").entries[0].canRetry, true);
  now += 1000;
  store.retry(id);
  await setImmediate();
  assert.equal(store.snapshot("server").entries[0].status, "done");
  assert.equal(store.snapshot("server").totals.down, 12);
  assert.deepEqual(store.snapshot("server").samples.down.slice(-2), [2, 10]);
  store.clear("channel", "2");
  assert.equal(store.snapshot("server").entries.length, 1);
  store.disconnect();
  store.connect("two");
  assert.equal(store.snapshot("server").entries.length, 0);
  assert.equal(store.snapshot("app").entries.length, 1);
  store.clear("app");
  assert.equal(store.snapshot("app").entries.length, 0);
  assert.equal(store.snapshot("app").totals.down, 12);
});

test("ignores late completion and rejects retry across a disconnected session", async () => {
  const store = createFileTransferStore();
  store.connect("one");
  let finish;
  const id = store.enqueue({
    name: "unfinished", direction: "up", channelId: "1",
    run: () => new Promise(resolve => { finish = resolve; }),
  });
  await setImmediate();
  store.disconnect();
  store.connect("two");
  finish({ ok: true });
  store.retry(id);
  await setImmediate();
  assert.equal(store.snapshot("app").entries[0].status, "cancelled");
  assert.equal(store.snapshot("server").entries.length, 0);
  assert.equal(store.snapshot("app").entries[0].canRetry, false);
});

test("replacing the connection invalidates running and queued tasks even without a separate disconnect", async () => {
  const store = createFileTransferStore({ parallel: () => 1 });
  store.connect("one");
  let completeRunning;
  let aborted = false;
  let startedQueued = false;
  store.enqueue({
    name: "current", direction: "up", channelId: "1", run: ({ signal }) =>
      new Promise(resolve => {
        completeRunning = resolve;
        signal.addEventListener("abort", () => { aborted = true; }, { once: true });
      }),
  });
  store.enqueue({
    name: "queued", direction: "up", channelId: "1", run: async () => {
      startedQueued = true;
      return { ok: true };
    },
  });
  await setImmediate();
  store.connect("two");
  completeRunning({ ok: true });
  await setImmediate();
  assert.equal(aborted, true);
  assert.equal(startedQueued, false);
  assert.equal(store.snapshot("server").entries.length, 0);
  assert.deepEqual(store.snapshot("app").entries.map(entry => entry.status), ["cancelled", "cancelled"]);
});

test("matches native row selection and activity ordering", async () => {
  let now = 100;
  const store = createFileTransferStore({ now: () => now, parallel: () => 1 });
  store.connect("one");
  let finish;
  const running = store.enqueue({
    name: "running", direction: "up", channelId: "1",
    run: () => new Promise(resolve => { finish = resolve; }),
  });
  const queued = store.enqueue({
    name: "queued", direction: "up", channelId: "1",
    run: async () => ({ ok: true }),
  });
  await setImmediate();
  assert.deepEqual(store.snapshot("server").entries.map(entry => entry.name), ["running", "queued"]);
  store.select(queued);
  assert.equal(store.snapshot("server").entries.find(entry => entry.id === queued).selected, true);
  assert.equal(store.snapshot("server").entries.find(entry => entry.id === running).selected, false);
  now += 100;
  finish({ ok: true });
  await setImmediate();
  const ordered = store.snapshot("server").entries;
  assert.deepEqual(ordered.map(entry => entry.name), ["queued", "running"]);
  assert.equal(ordered.find(entry => entry.id === queued).status, "done");
  store.disconnect();
});

test("turns thrown transfer failures into retryable errors and clears progress before retry", async () => {
  const store = createFileTransferStore();
  store.connect("one");
  let attempt = 0;
  const id = store.enqueue({
    name: "retry.txt",
    size: 8,
    direction: "down",
    channelId: "1",
    run: async ({ onProgress }) => {
      attempt++;
      if (attempt === 1) {
        onProgress(3, 8);
        throw new Error("network failed");
      }
      onProgress(8, 8);
      return { ok: true };
    },
  });
  await setImmediate();
  const failed = store.snapshot("channel", "1").entries[0];
  assert.equal(failed.status, "error");
  assert.equal(failed.error, "unavailable");
  assert.equal(failed.loaded, 3);
  assert.equal(failed.canRetry, true);

  store.retry(id);
  assert.equal(store.snapshot("channel", "1").entries[0].loaded, 0);
  await setImmediate();
  const retried = store.snapshot("channel", "1").entries[0];
  assert.equal(attempt, 2);
  assert.equal(retried.status, "done");
  assert.equal(retried.error, undefined);
  assert.equal(retried.canRetry, false);
});

test("does not offer retry after the user cancels a transfer", async () => {
  const store = createFileTransferStore();
  store.connect("one");
  let attempts = 0;
  const id = store.enqueue({
    name: "cancelled.txt",
    direction: "down",
    channelId: "1",
    run: ({ signal }) => {
      attempts++;
      return new Promise(resolve => {
        signal.addEventListener("abort", () => resolve({ fileError: "cancelled" }), { once: true });
      });
    },
  });
  await setImmediate();
  store.cancel(id);
  await setImmediate();
  const entry = store.snapshot("channel", "1").entries[0];
  assert.equal(entry.status, "cancelled");
  assert.equal(entry.canRetry, false);
  store.retry(id);
  await setImmediate();
  assert.equal(attempts, 1);
});
