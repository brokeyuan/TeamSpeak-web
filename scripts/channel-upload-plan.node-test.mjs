import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import {
  captureChannelUploadItems,
  planChannelUpload,
} from "../public/js/channel-upload-plan.js";

function fileEntry(name, file) {
  return {
    isDirectory: false,
    isFile: true,
    name,
    file(resolve, reject) {
      queueMicrotask(() => file ? resolve(file) : reject(new Error(`Cannot read ${name}`)));
    },
  };
}

function directoryEntry(name, batches) {
  const reader = {
    calls: 0,
    readEntries(resolve) {
      reader.calls += 1;
      const batch = batches[reader.calls - 1] ?? [];
      queueMicrotask(() => resolve(batch));
    },
  };
  return {
    isDirectory: true,
    isFile: false,
    name,
    readCount() { return reader.calls; },
    createReader() { return reader; },
  };
}

function dropWithItems(items, files = []) {
  return { items, files };
}

function fileItem(entry, file = null) {
  return {
    kind: "file",
    entry,
    webkitCalls: 0,
    handleCalls: 0,
    fileCalls: 0,
    webkitGetAsEntry() {
      this.webkitCalls += 1;
      return this.entry;
    },
    getAsFileSystemHandle() {
      this.handleCalls += 1;
      return Promise.resolve(null);
    },
    getAsFile() {
      this.fileCalls += 1;
      return file;
    },
  };
}

test("capture reads entry, handle promise, and file synchronously while preserving entry priority", async () => {
  const looseFile = { name: "loose.txt", size: 0 };
  const entry = directoryEntry("Folder", [[],]);
  const item = fileItem(entry, looseFile);
  let resolveHandle;
  item.getAsFileSystemHandle = function getAsFileSystemHandle() {
    this.handleCalls += 1;
    return new Promise(resolve => { resolveHandle = resolve; });
  };

  const captured = captureChannelUploadItems(dropWithItems([item], [looseFile]));
  assert.equal(item.webkitCalls, 1);
  assert.equal(item.handleCalls, 1);
  assert.equal(item.fileCalls, 1);

  resolveHandle({
    kind: "directory",
    name: "Folder",
    async *values() {},
  });
  const plan = await planChannelUpload(captured);
  assert.deepEqual(plan.directories, [["Folder"]]);
  assert.deepEqual(plan.files, []);
});

test("webkit entries plan several readEntries batches, empty folders, and same leaf names", async () => {
  const nestedSame = { name: "same.txt", size: 7 };
  const nestedZero = { name: "zero.bin", size: 0 };
  const rootSame = { name: "same.txt", size: 0 };
  const rootZero = { name: "zero.bin", size: 0 };
  const nested = directoryEntry("Nested", [
    [fileEntry("same.txt", nestedSame), fileEntry("zero.bin", nestedZero)],
    [],
  ]);
  const empty = directoryEntry("Empty", [[],]);
  const album = directoryEntry("Album", [
    [nested, empty],
    [fileEntry("same.txt", rootSame), fileEntry("zero.bin", rootZero)],
    [],
  ]);

  const captured = captureChannelUploadItems(dropWithItems([fileItem(album)]));
  const plan = await planChannelUpload(captured);

  assert.deepEqual(plan.directories, [
    ["Album"],
    ["Album", "Nested"],
    ["Album", "Empty"],
  ]);
  assert.deepEqual(plan.files, [
    { file: nestedSame, directories: ["Album", "Nested"] },
    { file: nestedZero, directories: ["Album", "Nested"] },
    { file: rootSame, directories: ["Album"] },
    { file: rootZero, directories: ["Album"] },
  ]);
  assert.equal(album.readCount(), 3);
  assert.equal(nested.readCount(), 2);
  assert.equal(empty.readCount(), 1);
});

test("modern directory handles are an asynchronous fallback and retain empty folders", async () => {
  const zeroFile = { name: "zero.bin", size: 0 };
  const nestedFile = { name: "nested.txt", size: 4 };
  const nested = {
    kind: "directory",
    name: "Nested",
    async *values() {},
  };
  const root = {
    kind: "directory",
    name: "Modern",
    async *values() {
      yield { kind: "file", name: "zero.bin", async getFile() { return zeroFile; } };
      yield nested;
    },
  };
  const item = {
    kind: "file",
    getAsFileSystemHandle: async () => root,
    getAsFile: () => null,
  };

  const captured = captureChannelUploadItems(dropWithItems([item]));
  const plan = await planChannelUpload(captured);
  assert.deepEqual(plan.directories, [["Modern"], ["Modern", "Nested"]]);
  assert.deepEqual(plan.files, [{ file: zeroFile, directories: ["Modern"] }]);

  nested.values = async function *values() {
    yield { kind: "file", name: "nested.txt", async getFile() { return nestedFile; } };
  };
  const replacement = captureChannelUploadItems(dropWithItems([item]));
  const replacementPlan = await planChannelUpload(replacement);
  assert.deepEqual(replacementPlan.files, [
    { file: zeroFile, directories: ["Modern"] },
    { file: nestedFile, directories: ["Modern", "Nested"] },
  ]);
});

test("files fallback is used when DataTransfer has no usable items", async () => {
  const one = { name: "one.txt", size: 1 };
  const zero = { name: "zero.txt", size: 0 };
  const captured = captureChannelUploadItems(dropWithItems([], [one, zero]));
  const plan = await planChannelUpload(captured);
  assert.deepEqual(plan.directories, []);
  assert.deepEqual(plan.files, [
    { file: one, directories: [] },
    { file: zero, directories: [] },
  ]);
});

test("capture falls back to getAsEntry and direct getAsFile snapshots", async () => {
  const entryFile = { name: "entry.txt", size: 0 };
  const directFile = { name: "direct.txt", size: 0 };
  const legacyEntry = fileEntry("entry.txt", entryFile);
  let legacyCalls = 0;
  const items = [
    {
      kind: "file",
      webkitGetAsEntry: () => null,
      getAsEntry() {
        legacyCalls += 1;
        return legacyEntry;
      },
      getAsFile: () => null,
    },
    {
      kind: "file",
      getAsFile: () => directFile,
    },
  ];

  const plan = await planChannelUpload(captureChannelUploadItems(dropWithItems(items)));
  assert.equal(legacyCalls, 1);
  assert.deepEqual(plan.files, [
    { file: entryFile, directories: [] },
    { file: directFile, directories: [] },
  ]);
});

test("a failed modern handle uses the synchronously captured File fallback", async () => {
  const file = { name: "fallback.txt", size: 0 };
  const item = {
    kind: "file",
    getAsFileSystemHandle: async () => { throw new Error("handle unavailable"); },
    getAsFile: () => file,
  };
  const plan = await planChannelUpload(captureChannelUploadItems(dropWithItems([item])));
  assert.deepEqual(plan.files, [{ file, directories: [] }]);
});

test("duplicate files, duplicate directories and file-directory path collisions fail", async () => {
  const duplicateFile = { name: "same.txt", size: 0 };
  const duplicateItems = [
    fileItem(fileEntry("same.txt", duplicateFile)),
    fileItem(fileEntry("same.txt", duplicateFile)),
  ];
  await assert.rejects(
    planChannelUpload(captureChannelUploadItems(dropWithItems(duplicateItems))),
    /Duplicate dropped file: same\.txt/,
  );

  const duplicateDirectories = [
    fileItem(directoryEntry("Same", [[]])),
    fileItem(directoryEntry("Same", [[fileEntry("other.txt", { name: "other.txt", size: 0 })], []])),
  ];
  await assert.rejects(
    planChannelUpload(captureChannelUploadItems(dropWithItems(duplicateDirectories))),
    /Duplicate dropped directory: Same/,
  );

  const conflictItems = [
    fileItem(directoryEntry("Conflict", [[],])),
    fileItem(fileEntry("Conflict", { name: "Conflict", size: 0 })),
  ];
  await assert.rejects(
    planChannelUpload(captureChannelUploadItems(dropWithItems(conflictItems))),
    /Path is both a file and a directory: Conflict/,
  );
});

test("invalid path segments are rejected before they reach a destination path", async () => {
  for (const name of ["", ".", "..", "a/b", "a\\b", "line\nbreak"]) {
    const captured = captureChannelUploadItems(dropWithItems([
      fileItem(fileEntry(name, { name, size: 0 })),
    ]));
    await assert.rejects(
      planChannelUpload(captured),
      /path segment|path separator|control character|cannot be '\.' or '\.\.'/,
    );
  }
});

test("abort stops a pending webkit readEntries batch", async () => {
  let calls = 0;
  const reader = {
    readEntries(resolve) {
      calls += 1;
      if (calls === 1) queueMicrotask(() => resolve([
        fileEntry("first.txt", { name: "first.txt", size: 0 }),
      ]));
    },
  };
  const directory = {
    isDirectory: true,
    isFile: false,
    name: "Pending",
    createReader: () => reader,
  };
  const controller = new AbortController();
  const planning = planChannelUpload(
    captureChannelUploadItems(dropWithItems([fileItem(directory)])),
    controller.signal,
  );
  await setImmediate();
  controller.abort();
  await assert.rejects(planning, error => error.name === "AbortError");
});

test("abort before planning rejects immediately", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(planChannelUpload([], controller.signal), error => error.name === "AbortError");
});
