import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { createFileTransferStore, TRANSFER_PAUSE } from "../public/js/file-transfers.js";
import { createResumableDownload } from "../public/js/resumable-download.js";
import { createResumableUpload, sendChannelUpload } from "../public/js/resumable-upload.js";

function uploadFixture() {
  const xhr = {
    upload: {}, status: 0, aborted: false,
    open() {},
    setRequestHeader() {},
    send(body) { this.body = body; },
    abort() { this.aborted = true; this.onabort(); },
  };
  const signal = new AbortController();
  const transfers = new Map();
  const pauses = [];
  const progress = [];
  const result = sendChannelUpload({
    ticket: { requestId: 4, url: "/api/channel-upload/test", uploadId: "fixture", offset: 2 },
    file: new Blob([new Uint8Array([1, 2, 3, 4, 5])]),
    path: "/example.bin",
    job: { signal: signal.signal, onProgress: value => progress.push(value) },
    transfers, xhr,
    sendPause: id => { pauses.push(id); return true; },
  });
  return { xhr, signal, transfers, pauses, progress, result };
}

test("upload sends only the remainder and waits for the TeamSpeak checkpoint after HTTP interruption", async () => {
  const { xhr, signal, transfers, pauses, progress, result } = uploadFixture();
  const notify = transfers.get(4);
  assert.deepEqual(new Uint8Array(await xhr.body.arrayBuffer()), new Uint8Array([3, 4, 5]));
  notify({ status: "running", loaded: 4, size: 5 });
  signal.abort(TRANSFER_PAUSE);
  xhr.onerror();
  assert.deepEqual(pauses, [4]);
  assert.equal(xhr.aborted, false);
  assert(transfers.has(4));
  notify({ status: "paused", loaded: 3, size: 5 });
  assert.deepEqual(await result, { paused: true, offset: 3 });
  assert.deepEqual(progress, [4]);
  assert.equal(transfers.has(4), false);
});

test("completed HTTP upload still succeeds when a late pause is rejected", async () => {
  const { xhr, signal, transfers, result } = uploadFixture();
  signal.abort(TRANSFER_PAUSE);
  xhr.status = 204;
  xhr.onload();
  transfers.get(4)({ status: "pauseRejected" });
  assert.deepEqual(await result, { path: "/example.bin" });
  assert.equal(xhr.aborted, false);
});

test("explicit cancel aborts the body without requesting pause and discards the checkpoint", async () => {
  const { xhr, signal, pauses, result } = uploadFixture();
  signal.abort();
  assert.deepEqual(await result, { fileError: "cancelled" });
  assert.equal(xhr.aborted, true);
  assert.deepEqual(pauses, []);
  const discarded = [];
  const upload = createResumableUpload(id => discarded.push(id));
  upload.remember("fixture");
  upload.dispose();
  assert.deepEqual(discarded, ["fixture"]);
  assert.deepEqual(upload.request(), { resumable: true, uploadId: undefined });
});

test("pausing keeps the destination uncommitted and resume requests exactly the last written offset", async () => {
  const report = { writes: [], requests: [], created: 0, committed: false };
  const destination = {
    async createWritable() {
      report.created++;
      return new WritableStream({
        write(chunk) { report.writes.push(...chunk); },
        close() { report.committed = true; },
      });
    },
  };
  const resumable = createResumableDownload(destination, {
    async fetchFile(_url, options) {
      report.requests.push(options.headers.Range ?? null);
      const offset = options.headers.Range ? 2 : 0;
      const body = new ReadableStream({
        start(out) {
          if (!offset) out.enqueue(Uint8Array.from([1, 2]));
          out.enqueue(Uint8Array.from([3, 4]));
          out.close();
        },
      });
      return new Response(body, { status: offset ? 206 : 200, headers: {
        "Content-Length": String(4 - offset),
        ...(offset ? { "Content-Range": "bytes 2-3/4" } : {}),
      } });
    },
  });
  const pause = new AbortController();
  const first = await resumable.receive("https://fixture.invalid/file", { offset: 0, size: 4, fileVersion: "demo" }, {
    signal: pause.signal,
    setPausable() {},
    onProgress(loaded) { if (loaded === 2) pause.abort(TRANSFER_PAUSE); },
  });
  assert.deepEqual(first, { paused: true });
  assert.deepEqual(resumable.request(), { offset: 2, fileVersion: "demo", resumable: true });
  assert.deepEqual(report.writes, [1, 2]);
  assert.equal(report.committed, false);
  const second = await resumable.receive("https://fixture.invalid/resume", { offset: 2, size: 4, fileVersion: "demo" }, {
    signal: new AbortController().signal,
    setPausable() {},
    onProgress() {},
  });
  assert.deepEqual(second, { ok: true });
  assert.deepEqual(report, { writes: [1, 2, 3, 4], requests: [null, "bytes=2-"], created: 1, committed: true });
});

test("a changed source cannot be appended to a paused destination and cancelling discards it", async () => {
  const pause = new AbortController();
  let discarded = false;
  let fetches = 0;
  const resumable = createResumableDownload({
    async createWritable() {
      return new WritableStream({ abort() { discarded = true; } });
    },
  }, { async fetchFile() {
    fetches++;
    return new Response(new Uint8Array([4]), { headers: { "Content-Length": "2" } });
  } });
  const job = {
    signal: pause.signal,
    setPausable() {},
    onProgress() { pause.abort(TRANSFER_PAUSE); },
  };
  assert.deepEqual(await resumable.receive("https://fixture.invalid/path", { offset: 0, size: 2, fileVersion: "first" }, job), { paused: true });
  assert.deepEqual(await resumable.receive("https://fixture.invalid/path", { offset: 1, size: 2, fileVersion: "changed" }, job),
    { fileError: "unavailable" });
  assert.equal(fetches, 1);
  resumable.dispose();
  await setImmediate();
  assert.equal(discarded, true);
  assert.deepEqual(resumable.request(), { offset: 0, fileVersion: undefined, resumable: true });
});

test("force start pauses the active transfer, respects capacity, and resumes from retained progress", async () => {
  const completed = [];
  const store = createFileTransferStore({ parallel: () => 1, onComplete: entry => completed.push(entry.name) });
  store.connect("fixture");
  let simultaneous = 0;
  let max = 0;
  const starts = [];
  const finishes = new Map();
  function run(name) {
    return job => {
      simultaneous++;
      max = Math.max(max, simultaneous);
      starts.push(name);
      job.setPausable(true);
      job.onProgress(1, 2);
      return new Promise(resolve => {
        const finish = result => { simultaneous--; resolve(result); };
        job.signal.addEventListener("abort", () =>
          finish(job.signal.reason === TRANSFER_PAUSE ? { paused: true } : { fileError: "cancelled" }), { once: true });
        finishes.set(name, finish);
      });
    };
  }
  const first = store.enqueue({ name: "First", channelId: "1", direction: "down", run: run("First") });
  const second = store.enqueue({ name: "Second", channelId: "1", direction: "down", run: run("Second") });
  await setImmediate();
  store.forceStart(second);
  await setImmediate();
  assert.deepEqual(starts, ["First", "Second"]);
  assert.equal(store.snapshot().entries.find(item => item.id === first).status, "paused");
  assert.equal(store.snapshot().entries.find(item => item.id === first).loaded, 1);
  assert.deepEqual(completed, []);
  finishes.get("Second")({ ok: true });
  await setImmediate();
  assert.deepEqual(starts, ["First", "Second"]);
  store.resume(first);
  await setImmediate();
  assert.deepEqual(starts, ["First", "Second", "First"]);
  finishes.get("First")({ ok: true });
  await setImmediate();
  assert.equal(store.snapshot().totals.down, 4);
  assert.equal(max, 1);
  assert.deepEqual(completed, ["Second", "First"]);
});
