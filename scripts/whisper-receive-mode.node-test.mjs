import assert from "node:assert/strict";
import test from "node:test";

import {
  loadAndRepairWhisperReceiveMode,
  normalizeWhisperReceiveMode,
  readWhisperReceiveMode,
  receiveModeFromStorageEvent,
  WHISPER_RECEIVE_MODE,
  WHISPER_RECEIVE_STORAGE_KEY,
  whisperReceiveModeSegmentKey,
  writeWhisperReceiveMode,
} from "../public/js/whisper-receive-mode.js";

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
    value(key) {
      return values.get(key);
    },
  };
}

test("missing settings default to AllowAll", () => {
  const storage = memoryStorage();
  assert.deepEqual(readWhisperReceiveMode(storage), {
    mode: WHISPER_RECEIVE_MODE.AllowAll,
    found: false,
    needsRepair: false,
    storageError: null,
  });
});

test("native numeric and string receive modes are normalized", () => {
  for (const value of [0, "0", "AllowAll", "allow_all"]) {
    assert.equal(normalizeWhisperReceiveMode(value), WHISPER_RECEIVE_MODE.AllowAll);
  }
  for (const value of [1, "1", "DenyAll", "deny-all"]) {
    assert.equal(normalizeWhisperReceiveMode(value), WHISPER_RECEIVE_MODE.DenyAll);
  }
  for (const value of [2, "2", "AllowAllExceptContacts", "allow_all_except_contacts"]) {
    assert.equal(
      normalizeWhisperReceiveMode(value),
      WHISPER_RECEIVE_MODE.AllowAllExceptContacts,
    );
  }
  for (const value of [3, "3", "DenyAllExceptContacts", "deny_all_except_contacts"]) {
    assert.equal(
      normalizeWhisperReceiveMode(value),
      WHISPER_RECEIVE_MODE.DenyAllExceptContacts,
    );
  }
});

test("stored numeric and string receive modes survive the settings blob", () => {
  const cases = [
    [WHISPER_RECEIVE_MODE.AllowAll, WHISPER_RECEIVE_MODE.AllowAll],
    ["0", WHISPER_RECEIVE_MODE.AllowAll],
    [WHISPER_RECEIVE_MODE.DenyAll, WHISPER_RECEIVE_MODE.DenyAll],
    ["1", WHISPER_RECEIVE_MODE.DenyAll],
    [
      WHISPER_RECEIVE_MODE.AllowAllExceptContacts,
      WHISPER_RECEIVE_MODE.AllowAllExceptContacts,
    ],
    ["2", WHISPER_RECEIVE_MODE.AllowAllExceptContacts],
    [
      WHISPER_RECEIVE_MODE.DenyAllExceptContacts,
      WHISPER_RECEIVE_MODE.DenyAllExceptContacts,
    ],
    ["3", WHISPER_RECEIVE_MODE.DenyAllExceptContacts],
  ];
  for (const [storedMode, expectedMode] of cases) {
    const storage = memoryStorage({
      [WHISPER_RECEIVE_STORAGE_KEY]: JSON.stringify({
        receiveMode: storedMode,
      }),
    });
    assert.deepEqual(readWhisperReceiveMode(storage), {
      mode: expectedMode,
      found: true,
      needsRepair: false,
      storageError: null,
    });
  }
});

test("an existing invalid value becomes DenyAll and is repaired", () => {
  const storage = memoryStorage({
    [WHISPER_RECEIVE_STORAGE_KEY]: JSON.stringify({ receiveMode: "sometimes" }),
  });
  const result = loadAndRepairWhisperReceiveMode(storage);
  assert.equal(result.mode, WHISPER_RECEIVE_MODE.DenyAll);
  assert.equal(result.needsRepair, false);
  assert.deepEqual(JSON.parse(storage.value(WHISPER_RECEIVE_STORAGE_KEY)), {
    receiveMode: WHISPER_RECEIVE_MODE.DenyAll,
  });
});

test("double-encoded legacy settings remain readable", () => {
  const storage = memoryStorage({
    [WHISPER_RECEIVE_STORAGE_KEY]: JSON.stringify(
      JSON.stringify({ receiveMode: WHISPER_RECEIVE_MODE.DenyAllExceptContacts }),
    ),
  });
  assert.equal(
    readWhisperReceiveMode(storage).mode,
    WHISPER_RECEIVE_MODE.DenyAllExceptContacts,
  );
});

test("write failures still return the normalized receive mode", () => {
  const storage = {
    setItem() {
      throw new Error("quota exceeded");
    },
  };
  const result = writeWhisperReceiveMode(storage, "AllowAll");
  assert.equal(result.mode, WHISPER_RECEIVE_MODE.AllowAll);
  assert.equal(result.persisted, false);
  assert.match(result.error.message, /quota/);
});

test("unknown writes fall back to DenyAll", () => {
  const storage = memoryStorage();
  const result = writeWhisperReceiveMode(storage, "unknown");
  assert.equal(result.mode, WHISPER_RECEIVE_MODE.DenyAll);
  assert.deepEqual(JSON.parse(storage.value(WHISPER_RECEIVE_STORAGE_KEY)), {
    receiveMode: WHISPER_RECEIVE_MODE.DenyAll,
  });
});

test("storage events deterministically resolve unrelated, cleared and invalid values", () => {
  assert.equal(
    receiveModeFromStorageEvent({ key: "other", newValue: "{}" }),
    null,
  );
  assert.equal(
    receiveModeFromStorageEvent({
      key: WHISPER_RECEIVE_STORAGE_KEY,
      newValue: null,
    }),
    WHISPER_RECEIVE_MODE.AllowAll,
  );
  assert.equal(
    receiveModeFromStorageEvent({
      key: WHISPER_RECEIVE_STORAGE_KEY,
      newValue: "not-json",
    }),
    WHISPER_RECEIVE_MODE.DenyAll,
  );
  assert.equal(
    receiveModeFromStorageEvent({
      key: WHISPER_RECEIVE_STORAGE_KEY,
      newValue: JSON.stringify({ receiveMode: "3" }),
    }),
    WHISPER_RECEIVE_MODE.DenyAllExceptContacts,
  );
});

test("contacts-only mode stays retained without selecting a visible segment", () => {
  assert.equal(
    whisperReceiveModeSegmentKey(WHISPER_RECEIVE_MODE.DenyAllExceptContacts),
    "DenyAllExceptContacts",
  );
  for (const visibleMode of [
    WHISPER_RECEIVE_MODE.AllowAll,
    WHISPER_RECEIVE_MODE.DenyAll,
  ]) {
    assert.notEqual(
      whisperReceiveModeSegmentKey(WHISPER_RECEIVE_MODE.DenyAllExceptContacts),
      visibleMode === WHISPER_RECEIVE_MODE.AllowAll ? "AllowAll" : "DenyAll",
    );
  }
});
