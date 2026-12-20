import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTransferPreferences, TRANSFER_DEFAULTS, transferRatesInBytes, updateTransferPreference } from "../public/js/transfer-preferences.js";
import {
  createChannelDownloadDestination,
  MAX_CHANNEL_DOWNLOAD_DEPTH,
  planChannelDownloads,
  saveChannelDownload,
} from "../public/js/download-location.js";
import { createFileTransferStore } from "../public/js/file-transfers.js";
import { setImmediate } from "node:timers/promises";

test("restores native defaults and preserves the opposite concurrency limit while editing", () => {
  assert.deepEqual(normalizeTransferPreferences(null), TRANSFER_DEFAULTS);
  assert.equal(updateTransferPreference(TRANSFER_DEFAULTS, "transferConcurrentUploads", "15"), 7);
  assert.equal(updateTransferPreference({ ...TRANSFER_DEFAULTS, transferConcurrentUploads: 7 }, "transferConcurrentDownloads", 9), 3);
  assert.equal(updateTransferPreference(TRANSFER_DEFAULTS, "transferConcurrentUploads", "foo"), 3);
  assert.equal(updateTransferPreference(TRANSFER_DEFAULTS, "transferConcurrentDownloads", 1.5), 3);
  const restored = normalizeTransferPreferences({ transferConcurrentUploads: 9, transferConcurrentDownloads: 9, transferAskLocation: true });
  assert.equal(restored.transferConcurrentDownloads, 1);
  assert.equal(restored.transferAskLocation, true);
  assert.deepEqual(transferRatesInBytes({ transferUploadRate: 1.5, transferDownloadRate: 0 }), {
    uploadBps: 1_572_864, downloadBps: 0,
  });
});

test("applies an increased concurrency preference to an already queued transfer", async () => {
  let limit = 1;
  const store = createFileTransferStore({ parallel: () => limit });
  store.connect("isolate");
  const started = [];
  for (const name of ["one", "two", "three"]) {
    store.enqueue({
      name, channelId: "2", direction: "up",
      run: ({ signal }) => new Promise(resolve => {
        started.push(name);
        signal.addEventListener("abort", () => resolve({ fileError: "cancelled" }), { once: true });
      }),
    });
  }
  await setImmediate();
  assert.deepEqual(started, ["one"]);
  limit = 2;
  store.refreshParallel();
  await setImmediate();
  assert.deepEqual(started, ["one", "two"]);
  store.disconnect();
});

function responseOf(chunks, declared) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const bytes of chunks) controller.enqueue(new Uint8Array(bytes));
      controller.close();
    },
  }), { headers: { "Content-Length": declared } });
}

function writableFixture() {
  const result = { chunks: [], closed: false, aborted: false };
  const destination = {
    async createWritable() {
      return new WritableStream({
        write: chunk => result.chunks.push(...chunk),
        close: () => { result.closed = true; },
        abort: () => { result.aborted = true; },
      });
    },
  };
  return { destination, result };
}

test("commits the chosen download only after an exact-length stream", async () => {
  const { destination, result } = writableFixture();
  const progress = [];
  const status = await saveChannelDownload("https://fixture.invalid/file", destination, {
    signal: new AbortController().signal,
    onProgress: (loaded, total) => progress.push([loaded, total]),
    fetchFile: async () => responseOf([[1, 2], [3]], "3"),
  });
  assert.deepEqual(status, { ok: true });
  assert.deepEqual(progress, [[2, 3], [3, 3]]);
  assert.deepEqual(result, { chunks: [1, 2, 3], closed: true, aborted: false });
});

test("a truncated or cancelled download aborts the chosen-file writer", async () => {
  for (const cancel of [false, true]) {
    const { destination, result } = writableFixture();
    const controller = new AbortController();
    const status = await saveChannelDownload("https://fixture.invalid/file", destination, {
      signal: controller.signal,
      onProgress: () => { if (cancel) controller.abort(); },
      fetchFile: async () => responseOf([[1]], "2"),
    });
    assert.deepEqual(status, { fileError: cancel ? "cancelled" : "unavailable" });
    assert.equal(result.closed, false);
    assert.equal(result.aborted, true);
  }
});

test("plans selected directory roots with their names, nested directories, files, and no empty tasks", async () => {
  const selections = [
    { path: "/archive", kind: "directory", name: "archive", size: 0, modifiedAt: 1 },
    { path: "/loose.txt", kind: "file", name: "loose.txt", size: 4, modifiedAt: 2 },
  ];
  const originalSelections = structuredClone(selections);
  const listings = new Map([
    ["/archive", [
      { name: "root.txt", kind: "file", size: 3, modifiedAt: 3 },
      { name: "nested", kind: "directory", size: 0, modifiedAt: 4 },
      { name: "empty", kind: "directory", size: 0, modifiedAt: 5 },
    ]],
    ["/archive/nested", [
      { name: "deep.txt", kind: "file", size: 7, modifiedAt: 6 },
      { name: "same.txt", kind: "file", size: 8, modifiedAt: 7 },
    ]],
    ["/archive/empty", []],
  ]);
  const originalListings = structuredClone([...listings]);
  const reads = [];
  const result = await planChannelDownloads(selections, async (path, signal) => {
    reads.push({ path, aborted: signal?.aborted ?? false });
    return listings.get(path);
  });

  assert.deepEqual(selections, originalSelections);
  assert.deepEqual([...listings], originalListings);
  assert.deepEqual(reads, [
    { path: "/archive", aborted: false },
    { path: "/archive/nested", aborted: false },
    { path: "/archive/empty", aborted: false },
  ]);
  assert.deepEqual(result, [
    { name: "root.txt", kind: "file", size: 3, modifiedAt: 3, path: "/archive/root.txt", directories: ["archive"] },
    { name: "deep.txt", kind: "file", size: 7, modifiedAt: 6, path: "/archive/nested/deep.txt", directories: ["archive", "nested"] },
    { name: "same.txt", kind: "file", size: 8, modifiedAt: 7, path: "/archive/nested/same.txt", directories: ["archive", "nested"] },
    { path: "/loose.txt", kind: "file", name: "loose.txt", size: 4, modifiedAt: 2, directories: [] },
  ]);
});

test("keeps same-named leaf files in separate selected directory roots", async () => {
  const result = await planChannelDownloads([
    { path: "/one", kind: "directory", name: "one", size: 0, modifiedAt: 1 },
    { path: "/two", kind: "directory", name: "two", size: 0, modifiedAt: 2 },
  ], async path => [
    { name: "same.txt", kind: "file", size: path.length, modifiedAt: 3 },
  ]);

  assert.deepEqual(result.map(file => [file.path, file.directories]), [
    ["/one/same.txt", ["one"]],
    ["/two/same.txt", ["two"]],
  ]);
});

test("rejects mismatched names, duplicate paths, excessive depth, and aborts recursive reads", async () => {
  await assert.rejects(
    planChannelDownloads([{ path: "/archive", kind: "directory", name: "other" }], async () => []),
    /name must match its path/,
  );
  await assert.rejects(
    planChannelDownloads([
      { path: "/archive", kind: "directory", name: "archive" },
      { path: "/archive", kind: "directory", name: "archive" },
    ], async () => []),
    /duplicate download path/,
  );
  await assert.rejects(
    planChannelDownloads(
      [{ path: "/archive", kind: "directory", name: "archive" }],
      async () => ({ name: "same.txt", kind: "file", size: 1, modifiedAt: 1 }),
    ),
    /readDirectory must return an array/,
  );

  let depth = 0;
  await assert.rejects(
    planChannelDownloads([{ path: "/root", kind: "directory", name: "root" }], async () => [
      { name: "next-" + depth++, kind: "directory", size: 0, modifiedAt: 1 },
    ]),
    /depth exceeds/,
  );
  assert.equal(depth, MAX_CHANNEL_DOWNLOAD_DEPTH + 1);

  const controller = new AbortController();
  const pending = planChannelDownloads(
    [{ path: "/archive", kind: "directory", name: "archive" }],
    () => new Promise(() => {}),
    controller.signal,
  );
  controller.abort();
  await assert.rejects(pending, error => error.name === "AbortError");
});

function fileSystemFixture({ beforeDirectory, beforeWritable } = {}) {
  const calls = [];
  let activeDirectories = 0;
  let maxActiveDirectories = 0;
  const activeWritables = new Map();
  const maxActiveWritables = new Map();

  function beginWritable(path) {
    const active = (activeWritables.get(path) || 0) + 1;
    activeWritables.set(path, active);
    maxActiveWritables.set(path, Math.max(maxActiveWritables.get(path) || 0, active));
  }

  function finishWritable(path) {
    activeWritables.set(path, (activeWritables.get(path) || 1) - 1);
  }

  function directory(path) {
    return {
      async getDirectoryHandle(name, options) {
        activeDirectories++;
        maxActiveDirectories = Math.max(maxActiveDirectories, activeDirectories);
        await setImmediate();
        try {
          const next = path + "/" + name;
          calls.push({ type: "directory", path: next, options });
          await beforeDirectory?.({ path: next, options });
          return directory(next);
        } finally {
          activeDirectories--;
        }
      },
      async getFileHandle(name, options) {
        const filePath = path + "/" + name;
        calls.push({ type: "file", path: filePath, options });
        return {
          async createWritable(writableOptions) {
            calls.push({ type: "writable", path: filePath, options: writableOptions });
              await beforeWritable?.({ path: filePath, options: writableOptions });
              beginWritable(filePath);
            return {
                async abort() {
                  finishWritable(filePath);
                },
                async close() {
                  finishWritable(filePath);
                },
              async write() {},
                async pipeTo(destination) {
                  try {
                    const writer = destination.getWriter();
                    await writer.close();
                  } finally {
                    finishWritable(filePath);
                  }
                },
            };
          },
        };
      },
    };
  }

  return {
    root: directory(""),
    calls,
    maxActiveDirectories: () => maxActiveDirectories,
    maxActiveWritables: path => maxActiveWritables.get(path) || 0,
  };
}

test("creates download directories lazily and passes writable options through", async () => {
  const fixture = fileSystemFixture();
  const controller = new AbortController();
  const destination = createChannelDownloadDestination(
    fixture.root,
    ["archive", "nested"],
    "deep.txt",
  );

  assert.deepEqual(fixture.calls, []);
  const first = await destination.createWritable({ signal: controller.signal, keepExistingData: true });
  await first.close();
  const second = await destination.createWritable({ signal: controller.signal, keepExistingData: false });
  await second.close();
  assert.deepEqual(fixture.calls, [
    { type: "directory", path: "/archive", options: { create: true } },
    { type: "directory", path: "/archive/nested", options: { create: true } },
    { type: "file", path: "/archive/nested/deep.txt", options: { create: true } },
    { type: "writable", path: "/archive/nested/deep.txt", options: { keepExistingData: true } },
    { type: "writable", path: "/archive/nested/deep.txt", options: { keepExistingData: false } },
  ]);
});

test("serializes concurrent destinations that share a root and directory prefix", async () => {
  const fixture = fileSystemFixture();
  const first = new AbortController();
  const second = new AbortController();
  const writables = await Promise.all([
    createChannelDownloadDestination(fixture.root, ["archive", "nested"], "one.txt")
      .createWritable({ signal: first.signal }),
    createChannelDownloadDestination(fixture.root, ["archive", "nested"], "two.txt")
      .createWritable({ signal: second.signal }),
  ]);
  await Promise.all(writables.map(writable => writable.close()));

  assert.equal(fixture.maxActiveDirectories(), 1);
  assert.deepEqual(fixture.calls.filter(call => call.type === "file").map(call => call.path), [
    "/archive/nested/one.txt",
    "/archive/nested/two.txt",
  ]);
});

test("uses the per-call signal between directory levels and can retry after failure", async () => {
  const controller = new AbortController();
  let failOnce = true;
  const fixture = fileSystemFixture({
    beforeDirectory: async ({ path }) => {
      if (path === "/archive" && failOnce) {
        failOnce = false;
        throw new Error("fixture failure");
      }
    },
  });
  const destination = createChannelDownloadDestination(fixture.root, ["archive", "nested"], "file.txt");
  await assert.rejects(destination.createWritable(), /fixture failure/);
  assert.deepEqual(fixture.calls.map(call => call.path), ["/archive"]);
  const retried = await destination.createWritable();
  await retried.close();
  assert.deepEqual(fixture.calls.filter(call => call.type === "file").map(call => call.path), [
    "/archive/nested/file.txt",
  ]);

  const abortFixture = fileSystemFixture({
    beforeDirectory: async ({ path }) => {
      if (path === "/archive") controller.abort();
    },
  });
  const aborted = createChannelDownloadDestination(
    abortFixture.root,
    ["archive", "nested"],
    "cancelled.txt",
  );
  await assert.rejects(
    aborted.createWritable({ signal: controller.signal }),
    error => error.name === "AbortError",
  );
  assert.deepEqual(abortFixture.calls.map(call => call.path), ["/archive"]);
});

test("serializes overlapping writable lifetimes for the same destination file", async () => {
  const fixture = fileSystemFixture();
  const firstDestination = createChannelDownloadDestination(
    fixture.root,
    ["archive", "nested"],
    "same.txt",
  );
  const secondDestination = createChannelDownloadDestination(
    fixture.root,
    ["archive", "nested"],
    "same.txt",
  );
  const first = await firstDestination.createWritable();
  let secondCreated = false;
  const secondPromise = secondDestination.createWritable().then(writable => {
    secondCreated = true;
    return writable;
  });

  await setImmediate();
  assert.equal(secondCreated, false);
  assert.equal(fixture.maxActiveWritables("/archive/nested/same.txt"), 1);

  await first.close();
  const second = await secondPromise;
  assert.equal(secondCreated, true);
  assert.equal(fixture.maxActiveWritables("/archive/nested/same.txt"), 1);

  await second.abort();
  const third = await firstDestination.createWritable();
  await third.close();
  assert.equal(fixture.maxActiveWritables("/archive/nested/same.txt"), 1);
});

test("allows different destination files in the same directory to create writables in parallel", async () => {
  const fixture = fileSystemFixture();
  const first = await createChannelDownloadDestination(
    fixture.root,
    ["archive", "nested"],
    "one.txt",
  ).createWritable();
  const second = await createChannelDownloadDestination(
    fixture.root,
    ["archive", "nested"],
    "two.txt",
  ).createWritable();

  assert.equal(fixture.maxActiveWritables("/archive/nested/one.txt"), 1);
  assert.equal(fixture.maxActiveWritables("/archive/nested/two.txt"), 1);
  await Promise.all([first.close(), second.close()]);
});

test("keeps different destination file locks independent while they overlap", async () => {
  let entered = 0;
  let bothEntered;
  const bothEnteredPromise = new Promise(resolve => { bothEntered = resolve; });
  let release;
  const releasePromise = new Promise(resolve => { release = resolve; });
  const fixture = fileSystemFixture({
    beforeWritable: async () => {
      entered++;
      if (entered === 2) bothEntered();
      await releasePromise;
    },
  });
  const firstPromise = createChannelDownloadDestination(
    fixture.root,
    ["archive", "nested"],
    "one.txt",
  ).createWritable();
  const secondPromise = createChannelDownloadDestination(
    fixture.root,
    ["archive", "nested"],
    "two.txt",
  ).createWritable();

  await Promise.race([
    bothEnteredPromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("different file locks did not overlap")), 1000)),
  ]);
  assert.equal(entered, 2);
  release();
  const [first, second] = await Promise.all([firstPromise, secondPromise]);
  await Promise.all([first.close(), second.close()]);
});

test("releases the destination file lock when writable creation fails or pipeTo settles", async () => {
  let failOnce = true;
  const fixture = fileSystemFixture({
    beforeWritable: async () => {
      if (!failOnce) return;
      failOnce = false;
      throw new Error("writable creation failed");
    },
  });
  const destination = createChannelDownloadDestination(
    fixture.root,
    ["archive", "nested"],
    "recover.txt",
  );

  await assert.rejects(destination.createWritable(), /writable creation failed/);
  const piped = await destination.createWritable();
  await piped.pipeTo(new WritableStream());
  const recovered = await destination.createWritable();
  await recovered.close();
});
