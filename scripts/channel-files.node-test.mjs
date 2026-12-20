import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import vm from "node:vm";

import {
  channelFileIcon,
  formatChannelFileSize,
  settleChannelDownloadResult,
} from "../public/js/channel-files.js";
import { formatChannelFileFailure } from "../public/js/channel-file-notices.js";
import { createFileTransferStore, TRANSFER_PAUSE } from "../public/js/file-transfers.js";

const mainSource = readFileSync(new URL("../public/js/main.js", import.meta.url), "utf8");

function runtimeDownloadChannelFile() {
  const start = mainSource.indexOf(
    "  async downloadChannelFile(target, path, password, job, destination, resumable) {",
  );
  const end = mainSource.indexOf("\n  async uploadChannelFile(", start);
  assert.ok(start >= 0 && end > start, "downloadChannelFile runtime wrapper must be present");

  const context = {
    URL,
    bridgeWebSocketUrl: () => "ws://fixture.invalid",
    channelDownloads: new Map(),
    saveChannelDownload: assert.fail,
    workspaceRequest: async () => ({
      url: "/api/channel-file/" + "a".repeat(32),
      cancellable: true,
      requestId: "fixture-request",
    }),
    send() {},
  };
  vm.runInNewContext(
    `this.downloadChannelFile = ({\n${mainSource.slice(start, end)}\n}).downloadChannelFile;`,
    context,
  );
  return context.downloadChannelFile;
}

test("channel file sizes follow the original TeamSpeak formatter", () => {
  assert.equal(formatChannelFileSize(0), "0 KB");
  assert.equal(formatChannelFileSize(25), "25 bytes");
  assert.equal(formatChannelFileSize(1024), "1 KB");
  assert.equal(formatChannelFileSize(1536), "2 KB");
  assert.equal(formatChannelFileSize(1536, 1), "1.5 KB");
  assert.equal(formatChannelFileSize(1024, 1), "1 KB");
  assert.equal(formatChannelFileSize(0, 1), "0 KB");
  assert.equal(formatChannelFileSize(1024 ** 2), "1 MB");
});

test("requested channel file icons follow the original extension decisions", () => {
  assert.equal(channelFileIcon({ kind: "directory", name: "Folder" }), "folder");
  assert.equal(channelFileIcon({ kind: "file", name: "empty-file.bin" }), "file_text");
  assert.equal(channelFileIcon({ kind: "file", name: "ReadMe.txt" }), "file_text");
  assert.equal(channelFileIcon({ kind: "file", name: "README.DOCX" }), "file_text");
  assert.equal(channelFileIcon({ kind: "file", name: "photo.PNG" }), "generic_file_attachment");
  assert.equal(channelFileIcon({ kind: "file", name: "LICENSE" }), "empty");
});

test("reports download destination failures through the file notification center", () => {
  assert.equal(
    formatChannelFileFailure("en", "download", "Folder", {
      fileError: "downloadDirectoryUnsupported",
    }),
    "Couldn't download file Folder: this browser cannot save folders to a selected download location",
  );
  assert.equal(
    formatChannelFileFailure("zh", "download", "文件夹", {
      fileError: "downloadLocationPermission",
    }),
    "无法下载文件 文件夹：下载位置的写入权限被拒绝",
  );
});

test("runtime wrapper keeps a paused resumable download paused and resumes from its offset", async () => {
  const downloadChannelFile = runtimeDownloadChannelFile();
  const store = createFileTransferStore({ parallel: () => 1 });
  store.connect("fixture");
  let offset = 0;
  let receives = 0;
  let rawResult;
  const requestOffsets = [];
  const resumable = {
    request() {
      requestOffsets.push(offset);
      return { resumable: true, offset, fileVersion: "fixture-version" };
    },
    receive(_url, _metadata, job) {
      receives++;
      if (receives > 1) {
        job.setPausable(false);
        return Promise.resolve({ ok: true });
      }
      return new Promise(resolve => {
        job.setPausable(true);
        job.signal.addEventListener("abort", () => {
          offset = 5;
          resolve({ paused: true, offset });
        }, { once: true });
      });
    },
  };
  const id = store.enqueue({
    name: "resume.txt",
    size: 10,
    direction: "down",
    channelId: "1",
    run: async job => {
      rawResult = await downloadChannelFile(
        { type: 0, id: "1" },
        "/resume.txt",
        "",
        job,
        { kind: "directory" },
        resumable,
      );
      return settleChannelDownloadResult(rawResult, job.signal);
    },
  });

  await setImmediate();
  store.pause(id);
  await setImmediate();
  let entry = store.snapshot("channel", "1").entries[0];
  assert.equal(entry.status, "paused");
  assert.equal(entry.loaded, 5);
  assert.equal(entry.error, undefined);
  assert.equal(entry.canRetry, false);
  assert.deepEqual(rawResult, { paused: true, offset: 5 });

  store.resume(id);
  await setImmediate();
  entry = store.snapshot("channel", "1").entries[0];
  assert.equal(entry.status, "done");
  assert.deepEqual(requestOffsets, [0, 5]);
});

test("runtime wrapper still reports user cancellation when a paused-looking result races the abort", async () => {
  const downloadChannelFile = runtimeDownloadChannelFile();
  const store = createFileTransferStore({ parallel: () => 1 });
  store.connect("fixture");
  let rawResult;
  const resumable = {
    request: () => ({ resumable: true, offset: 0, fileVersion: "fixture-version" }),
    receive(_url, _metadata, job) {
      return new Promise(resolve => {
        job.setPausable(true);
        job.signal.addEventListener("abort", () => {
          assert.notEqual(job.signal.reason, TRANSFER_PAUSE);
          resolve({ paused: true, offset: 0 });
        }, { once: true });
      });
    },
  };
  const id = store.enqueue({
    name: "cancel.txt",
    size: 10,
    direction: "down",
    channelId: "1",
    run: async job => {
      rawResult = await downloadChannelFile(
        { type: 0, id: "1" },
        "/cancel.txt",
        "",
        job,
        { kind: "directory" },
        resumable,
      );
      return settleChannelDownloadResult(rawResult, job.signal);
    },
  });

  await setImmediate();
  store.cancel(id);
  await setImmediate();
  const entry = store.snapshot("channel", "1").entries[0];
  assert.equal(entry.status, "cancelled");
  assert.equal(entry.error, "cancelled");
  assert.equal(entry.canRetry, false);
  assert.deepEqual(rawResult, { paused: true, offset: 0 });
});
