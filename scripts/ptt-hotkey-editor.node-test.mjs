import assert from "node:assert/strict";
import test from "node:test";

import {
  PTT_RECORDING_PHASE,
  createPttRecordingState,
  findPttHotkeyConflict,
  pttHotkeyEditorMarkup,
  pttRecordingReducer,
  readPttHotkeyBinding,
  resolveMissingHotkeyAccess,
  setupPttHotkeyEditor,
  updatePttHotkeyBinding,
} from "../public/js/ptt-hotkey-editor.js";

function keybindState(bindings = {}) {
  return {
    version: 2,
    activeProfileId: "default",
    selectedProfileId: "default",
    profiles: [{
      id: "default",
      name: "Default",
      isDefault: true,
      bindings: {
        ptt: ["KeyV"],
        ...bindings,
      },
      defaultModes: {},
    }],
  };
}

function keyEvent(code, overrides = {}) {
  return {
    code,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    preventDefault() {},
    stopPropagation() {},
    ...overrides,
  };
}

function fakeElement(initial = {}) {
  const listeners = new Map();
  return {
    hidden: initial.hidden ?? false,
    disabled: initial.disabled ?? false,
    textContent: initial.textContent ?? "",
    dataset: initial.dataset ?? {},
    classList: {
      toggle() {},
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    setAttribute(name, value) {
      this[name] = String(value);
    },
    focus() {},
    emit(type, event = {}) {
      for (const listener of listeners.get(type) || []) listener(event);
    },
  };
}

test("markup displays the current binding and exposes accessible editor controls", () => {
  const markup = pttHotkeyEditorMarkup({
    language: "zh",
    binding: { combo: "Control+F8", mode: "" },
  });

  assert.match(markup, /Ctrl \+ F8/);
  assert.match(markup, /role="group"/);
  assert.match(markup, /role="status"/);
  assert.match(markup, /aria-live="polite"/);
  assert.match(markup, /aria-label="完成"/);
  assert.match(markup, /aria-label="取消"/);
  assert.match(markup, /ts-icons\.svg#item_accept/);
  assert.match(markup, /ts-icons\.svg#item_decline/);
  assert.match(markup, /tsv-is-constructive/);
  assert.match(markup, /tsv-is-destructive/);
  assert.doesNotMatch(markup, /data-ptt-confirm[\s\S]*?<path/);
  assert.doesNotMatch(markup, /data-ptt-cancel[\s\S]*?<path/);
});

test("missing hotkey access defaults to false and reads an optional capability", () => {
  assert.equal(resolveMissingHotkeyAccess(), false);
  assert.equal(resolveMissingHotkeyAccess({}), false);
  assert.equal(resolveMissingHotkeyAccess({ missingHotkeyAccess: false }), false);
  assert.equal(resolveMissingHotkeyAccess({ missingHotkeyAccess: true }), true);
  assert.equal(resolveMissingHotkeyAccess({
    missingHotkeyAccess: () => true,
  }), true);
  assert.equal(resolveMissingHotkeyAccess({
    missingHotkeyAccess() {
      throw new Error("unavailable");
    },
  }), false);
});

test("reads and updates the primary PTT binding on the active profile", () => {
  const state = keybindState();
  const current = readPttHotkeyBinding({ state });
  assert.equal(current.combo, "KeyV");
  assert.equal(current.display, "V");

  let written = null;
  const updated = updatePttHotkeyBinding("Control+Shift+F8", {
    state,
    writeState(next) {
      written = next;
      return next;
    },
  });

  assert.equal(updated.ok, true);
  assert.equal(updated.combo, "Control+Shift+F8");
  assert.equal(written.profiles[0].bindings.ptt[0].combo, "Control+Shift+F8");
});

test("PTT changes bubble from the editor document to the application window", () => {
  let dispatched = null;
  const result = updatePttHotkeyBinding("Control+F8", {
    state: keybindState(),
    writeState: next => next,
    documentRef: {
      dispatchEvent(event) {
        dispatched = event;
        return true;
      },
    },
  });

  assert.equal(result.ok, true);
  assert.equal(dispatched.type, "tsweb:hotkey-changed");
  assert.equal(dispatched.bubbles, true);
  assert.equal(dispatched.detail.combo, "Control+F8");
});

test("detects and refuses a conflicting PTT binding", () => {
  const state = keybindState({
    pushMute: ["F9"],
  });
  assert.deepEqual(findPttHotkeyConflict(state, "F9", 0), {
    actionId: "pushMute",
    index: 0,
    combo: "F9",
  });

  let writeCount = 0;
  const result = updatePttHotkeyBinding("F9", {
    state,
    writeState(next) {
      writeCount += 1;
      return next;
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, "conflict");
  assert.equal(writeCount, 0);
});

test("starts recording from the current PTT binding", () => {
  const idle = createPttRecordingState({
    currentCombo: "KeyV",
    language: "zh",
  });
  const recording = pttRecordingReducer(idle, {
    type: "start",
    combo: "KeyV",
  });

  assert.equal(recording.phase, PTT_RECORDING_PHASE.RECORDING);
  assert.equal(recording.draftCombo, "KeyV");
  assert.equal(recording.commitCombo, "KeyV");
});

test("commits a successfully recorded binding only after confirmation", () => {
  let state = createPttRecordingState({
    currentCombo: "KeyV",
    language: "en",
  });
  state = pttRecordingReducer(state, { type: "start", combo: "KeyV" });
  state = pttRecordingReducer(state, {
    type: "keydown",
    event: keyEvent("F8", { ctrlKey: true }),
  });

  assert.equal(state.phase, PTT_RECORDING_PHASE.RECORDING);
  assert.equal(state.commitCombo, "KeyV");

  state = pttRecordingReducer(state, { type: "confirm" });
  assert.equal(state.phase, PTT_RECORDING_PHASE.COMMITTED);
  assert.equal(state.commitCombo, "Control+F8");
});

test("Escape cancels recording without changing the PTT binding", () => {
  let state = createPttRecordingState({
    currentCombo: "KeyV",
    language: "zh",
  });
  state = pttRecordingReducer(state, { type: "start", combo: "KeyV" });
  state = pttRecordingReducer(state, {
    type: "keydown",
    event: keyEvent("Escape"),
  });

  assert.equal(state.phase, PTT_RECORDING_PHASE.CANCELLED);
  assert.equal(state.commitCombo, "KeyV");
});

test("reserved ignored keys do not replace or submit the current draft", () => {
  let state = createPttRecordingState({
    currentCombo: "KeyV",
    language: "zh",
  });
  state = pttRecordingReducer(state, { type: "start", combo: "KeyV" });
  state = pttRecordingReducer(state, {
    type: "keydown",
    event: keyEvent("Enter"),
  });

  assert.equal(state.phase, PTT_RECORDING_PHASE.RECORDING);
  assert.equal(state.draftCombo, "KeyV");
  assert.equal(state.commitCombo, "KeyV");
  assert.equal(state.ignoredKey, "Enter");
  assert.match(state.feedback, /不会作为按键通话快捷键/);
});

test("reports conflicts and blocks confirmation", () => {
  let state = createPttRecordingState({
    currentCombo: "KeyV",
    language: "zh",
  });
  state = pttRecordingReducer(state, { type: "start", combo: "KeyV" });
  state = pttRecordingReducer(state, {
    type: "keydown",
    event: keyEvent("F9"),
    conflict: { actionId: "pushMute", index: 0, combo: "F9" },
  });

  assert.equal(state.phase, PTT_RECORDING_PHASE.RECORDING);
  assert.equal(state.draftCombo, "F9");
  assert.match(state.feedback, /按键静音/);

  state = pttRecordingReducer(state, { type: "confirm" });
  assert.equal(state.phase, PTT_RECORDING_PHASE.RECORDING);
  assert.equal(state.commitCombo, "KeyV");
});

test("blur commits a changed recording like the native stopRecording path", () => {
  let state = createPttRecordingState({
    currentCombo: "KeyV",
    language: "en",
  });
  state = pttRecordingReducer(state, { type: "start", combo: "KeyV" });
  state = pttRecordingReducer(state, {
    type: "keydown",
    event: keyEvent("F10"),
  });
  state = pttRecordingReducer(state, { type: "blur" });

  assert.equal(state.phase, PTT_RECORDING_PHASE.COMMITTED);
  assert.equal(state.commitCombo, "F10");
});

test("blur keeps a conflicting recording from replacing the previous binding", () => {
  let state = createPttRecordingState({
    currentCombo: "KeyV",
    language: "en",
  });
  state = pttRecordingReducer(state, { type: "start", combo: "KeyV" });
  state = pttRecordingReducer(state, {
    type: "keydown",
    event: keyEvent("F10"),
    conflict: { actionId: "pushMute", index: 0, combo: "F10" },
  });
  state = pttRecordingReducer(state, { type: "blur" });

  assert.equal(state.phase, PTT_RECORDING_PHASE.IDLE);
  assert.equal(state.commitCombo, "KeyV");
  assert.equal(state.conflict.actionId, "pushMute");
  assert.match(state.feedback, /Push to Mute/);
});

test("blur stops recording without reporting a cancellation when the binding is unchanged", () => {
  let state = createPttRecordingState({
    currentCombo: "KeyV",
    language: "en",
  });
  state = pttRecordingReducer(state, { type: "start", combo: "KeyV" });
  state = pttRecordingReducer(state, { type: "blur" });

  assert.equal(state.phase, PTT_RECORDING_PHASE.IDLE);
  assert.equal(state.commitCombo, "KeyV");
  assert.equal(state.feedback, "");
});

test("setup attaches to an injected DOM root and persists a completed recording", () => {
  const editor = fakeElement({ dataset: { enabled: "true" } });
  const row = fakeElement();
  const display = fakeElement();
  const status = fakeElement();
  const recordingStatus = fakeElement({ hidden: true });
  const confirm = fakeElement({ hidden: true });
  const cancel = fakeElement({ hidden: true });
  const elements = new Map([
    ["[data-ptt-hotkey-editor]", editor],
    ["[data-ptt-row]", row],
    ["[data-ptt-display]", display],
    ["[data-ptt-status]", status],
    ["[data-ptt-recording-status]", recordingStatus],
    ["[data-ptt-confirm]", confirm],
    ["[data-ptt-cancel]", cancel],
  ]);
  const listeners = new Map();
  const root = {
    querySelector(selector) {
      return elements.get(selector) || null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    contains() {
      return false;
    },
  };

  let state = keybindState();
  let written = null;
  const controller = setupPttHotkeyEditor({
    root,
    readState: () => state,
    writeState(next) {
      written = next;
      state = next;
      return next;
    },
    getLanguage: () => "zh",
  });

  row.emit("click", {});
  assert.equal(controller.getState().phase, PTT_RECORDING_PHASE.RECORDING);
  row.emit("keydown", keyEvent("F11"));
  assert.equal(controller.getState().draftCombo, "F11");

  confirm.emit("click", {
    stopPropagation() {},
  });

  assert.equal(controller.getState().phase, PTT_RECORDING_PHASE.COMMITTED);
  assert.equal(written.profiles[0].bindings.ptt[0].combo, "F11");
  assert.match(status.textContent, /已设置/);
  controller.destroy();
});

test("focusout uses the blur commit path and persists a changed binding", () => {
  const editor = fakeElement({ dataset: { enabled: "true" } });
  const row = fakeElement();
  const display = fakeElement();
  const status = fakeElement();
  const recordingStatus = fakeElement({ hidden: true });
  const confirm = fakeElement({ hidden: true });
  const cancel = fakeElement({ hidden: true });
  const elements = new Map([
    ["[data-ptt-hotkey-editor]", editor],
    ["[data-ptt-row]", row],
    ["[data-ptt-display]", display],
    ["[data-ptt-status]", status],
    ["[data-ptt-recording-status]", recordingStatus],
    ["[data-ptt-confirm]", confirm],
    ["[data-ptt-cancel]", cancel],
  ]);
  const listeners = new Map();
  const root = {
    querySelector(selector) {
      return elements.get(selector) || null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    contains() {
      return false;
    },
    emit(type, event = {}) {
      for (const listener of listeners.get(type) || []) listener(event);
    },
  };

  let state = keybindState();
  const controller = setupPttHotkeyEditor({
    root,
    readState: () => state,
    writeState(next) {
      state = next;
      return next;
    },
    getLanguage: () => "en",
  });

  controller.start();
  row.emit("keydown", keyEvent("F12"));
  root.emit("focusout", {
    relatedTarget: null,
    stopPropagation() {},
  });

  assert.equal(controller.getState().phase, PTT_RECORDING_PHASE.COMMITTED);
  assert.equal(state.profiles[0].bindings.ptt[0].combo, "F12");
  controller.destroy();
});
