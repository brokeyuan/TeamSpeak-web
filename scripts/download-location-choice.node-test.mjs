import assert from "node:assert/strict";
import test from "node:test";

import {
  channelDownloadLocationSupport,
  chooseChannelDownloadLocation,
} from "../public/js/download-location.js";

function secureWindow(overrides = {}) {
  return { isSecureContext: true, ...overrides };
}

test("reports directory and save-picker support only in a secure same-origin context", () => {
  const windowObject = secureWindow({
    showDirectoryPicker() {},
    showSaveFilePicker() {},
  });
  assert.deepEqual(channelDownloadLocationSupport({ windowObject }), { directory: true, file: true });
  assert.deepEqual(channelDownloadLocationSupport({
    windowObject,
    sameOrigin: false,
  }), { directory: false, file: false });
  assert.deepEqual(channelDownloadLocationSupport({
    windowObject: secureWindow({ showDirectoryPicker() {} }),
  }), { directory: true, file: false });
});

test("opens the directory picker for an explicit destination request", async () => {
  const directory = { name: "Downloads" };
  const startIn = { name: "Previous" };
  let options;
  const windowObject = secureWindow({
    showDirectoryPicker(value) {
      options = value;
      return directory;
    },
  });
  const location = await chooseChannelDownloadLocation({
    filename: "report.txt",
    ask: true,
    lastDirectory: startIn,
    windowObject,
  });
  assert.equal(location.directory, directory);
  assert.deepEqual(options, {
    id: "teamspeak-channel-files",
    mode: "readwrite",
    startIn,
  });
});

test("reuses a preferred directory when its permission is already granted", async () => {
  const directory = {
    async queryPermission(options) {
      assert.deepEqual(options, { mode: "readwrite" });
      return "granted";
    },
    async requestPermission() {
      throw new Error("requestPermission should not run");
    },
  };
  let pickerCalls = 0;
  const windowObject = secureWindow({
    async showDirectoryPicker() {
      pickerCalls++;
    },
  });
  const location = await chooseChannelDownloadLocation({
    filename: "report.txt",
    preferredDirectory: directory,
    windowObject,
  });
  assert.equal(location.directory, directory);
  assert.equal(pickerCalls, 0);
});

test("surfaces a recoverable permission failure for a preferred directory", async () => {
  const directory = {
    async queryPermission() {
      return "prompt";
    },
    async requestPermission() {
      return "denied";
    },
  };
  await assert.rejects(
    chooseChannelDownloadLocation({
      filename: "report.txt",
      preferredDirectory: directory,
      windowObject: secureWindow({
        showDirectoryPicker() {
          throw new Error("a granted preferred directory should not open the picker");
        },
      }),
    }),
    error => error.name === "NotAllowedError" && error.fileError === "downloadLocationPermission",
  );
});

test("keeps older permissionless directory handles compatible", async () => {
  const directory = { name: "Downloads" };
  const location = await chooseChannelDownloadLocation({
    filename: "report.txt",
    preferredDirectory: directory,
    windowObject: secureWindow({ showDirectoryPicker() {} }),
  });
  assert.equal(location.directory, directory);
});

test("falls back to a browser download when directory access is unavailable", async () => {
  const location = await chooseChannelDownloadLocation({
    filename: "report.txt",
    windowObject: secureWindow(),
  });
  assert.deepEqual(location, { fallback: "browser" });
});

test("reports unsupported folder downloads without pretending a file picker succeeded", async () => {
  await assert.rejects(
    chooseChannelDownloadLocation({
      filename: "Folder",
      hasDirectory: true,
      windowObject: secureWindow({
        async showSaveFilePicker() {
          throw new Error("folder requests must not use the save-file picker");
        },
      }),
    }),
    error => error.name === "NotSupportedError" &&
      error.fileError === "downloadDirectoryUnsupported",
  );
});

test("propagates picker cancellation and supports the single-file save picker", async () => {
  const cancelledWindow = secureWindow({
    async showDirectoryPicker() {
      throw new DOMException("Picker cancelled", "AbortError");
    },
  });
  await assert.rejects(
    chooseChannelDownloadLocation({
      filename: "report.txt",
      ask: true,
      windowObject: cancelledWindow,
    }),
    error => error.name === "AbortError",
  );

  const file = { name: "report.txt" };
  const saveWindow = secureWindow({
    async showSaveFilePicker(options) {
      assert.equal(options.suggestedName, "report.txt");
      return file;
    },
  });
  assert.deepEqual(await chooseChannelDownloadLocation({
    filename: "report.txt",
    ask: true,
    windowObject: saveWindow,
  }), { file });
});
