import assert from "node:assert/strict";
import test from "node:test";

import {
  HOTKEY_ACTION_EVENT,
  KEYBIND_STORAGE_KEY,
  bindingMatches,
  comboFromEvent,
  findBindingConflict,
  isIgnoredRecordingKey,
  normalizeCombo,
  normalizeKeybindState,
  selectedKeybindProfile,
  setupKeybindSettings,
} from "../public/js/keybind-settings.js";

function keyboardFixture(t, bindings) {
  const storage = {
    getItem(key) {
      if (key !== KEYBIND_STORAGE_KEY) return null;
      return JSON.stringify({ profiles: [{ id: "default", name: "Default", bindings }] });
    },
  };
  const keyboard = new EventTarget();
  const globals = { window: keyboard, document: new EventTarget(), Element: class {}, localStorage: storage };
  for (const [key, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, key, prior);
      else delete globalThis[key];
    });
  }
  document.querySelector = () => null;
  const root = new EventTarget();
  root.querySelector = () => null;
  const settings = setupKeybindSettings({ root });
  const press = (type, code) => keyboard.dispatchEvent(Object.assign(new Event(type), { code }));
  return { keyboard, settings, press };
}

test("settings refresh preserves push mute until keyup or rebinding", t => {
  const bindings = { pushMute: ["F9"] };
  const { keyboard, settings, press } = keyboardFixture(t, bindings);
  const phases = [];
  keyboard.addEventListener(HOTKEY_ACTION_EVENT, event => phases.push(event.detail.phase));

  press("keydown", "F9");
  settings.sync();
  assert.deepEqual(phases, ["down"]);
  press("keyup", "F9");
  assert.deepEqual(phases, ["down", "up"]);
  press("keydown", "F9");
  bindings.pushMute = ["F10"];
  settings.sync();
  assert.deepEqual(phases, ["down", "up", "down", "up"]);
  press("keyup", "F9");
  assert.deepEqual(phases, ["down", "up", "down", "up"]);
});

test("a held action stays down until the last binding for its target is released", t => {
  const bindings = {
    ptt: ["F1", "F2"],
    pushMute: ["F3", "F4"],
    quickWhisper: ["F5", "F6"],
    whisperList: [
      { combo: "F7", targetUuid: "a" },
      { combo: "F8", targetUuid: "b" },
      { combo: "F9", targetUuid: "a" },
    ],
  };
  const { keyboard, press } = keyboardFixture(t, bindings);
  const events = [];
  keyboard.addEventListener(HOTKEY_ACTION_EVENT, ({ detail }) => {
    events.push([detail.combo, detail.phase, detail.targetUuid]);
  });
  for (const [first, second] of [bindings.ptt, bindings.pushMute, bindings.quickWhisper]) {
    for (const reverse of [false, true]) {
      press("keydown", first);
      press("keydown", second);
      press("keyup", reverse ? second : first);
      assert.deepEqual(events, [[first, "down", undefined]]);
      press("keyup", reverse ? first : second);
      assert.deepEqual(events.pop(), [first, "up", undefined]);
      events.length = 0;
    }
  }
  for (const key of ["F7", "F8", "F9"]) press("keydown", key);
  press("keyup", "F7");
  press("keyup", "F8");
  keyboard.dispatchEvent(new Event("blur"));
  assert.deepEqual(events, [
    ["F7", "down", "a"], ["F8", "down", "b"],
    ["F8", "up", "b"], ["F7", "up", "a"],
  ]);
});

function stateWithProfiles(profiles, overrides = {}) {
  return normalizeKeybindState({
    version: 2,
    activeProfileId: profiles[0].id,
    selectedProfileId: profiles[0].id,
    profiles,
    ...overrides,
  });
}

test("normalizes modifiers and keyboard event codes consistently", () => {
  assert.equal(normalizeCombo("shift+ctrl+f8"), "Control+Shift+f8");
  assert.equal(normalizeCombo("Alt+F8"), "Alt+F8");
  assert.equal(normalizeCombo("Control"), "");
  assert.equal(comboFromEvent({
    code: "KeyV",
    ctrlKey: true,
    altKey: false,
    shiftKey: true,
    metaKey: false,
  }), "Control+Shift+KeyV");
});

test("matches the native reserved keys while recording a shortcut", () => {
  assert.equal(isIgnoredRecordingKey("Enter"), true);
  assert.equal(isIgnoredRecordingKey("Backspace"), true);
  assert.equal(isIgnoredRecordingKey("Delete"), true);
  assert.equal(isIgnoredRecordingKey("F8"), false);
});

test("supports prefix and exact keyboard matching", () => {
  const event = {
    code: "KeyM",
    ctrlKey: true,
    altKey: false,
    shiftKey: false,
    metaKey: false,
  };
  assert.equal(bindingMatches("Control+KeyM", event, false), true);
  assert.equal(bindingMatches("Control+KeyM", event, true), true);
  assert.equal(bindingMatches("Control+Shift+KeyM", event, false), false);
  assert.equal(bindingMatches("KeyM", event, true), false);
});

test("migrates legacy profile modes onto every existing binding", () => {
  const state = normalizeKeybindState({
    version: 1,
    profiles: [{
      id: "default",
      name: "Default",
      isDefault: true,
      modes: { mic: "mute" },
      bindings: {
        mic: ["F6", { combo: "F7" }],
      },
    }],
  });

  assert.deepEqual(state.profiles[0].bindings.mic, [
    { combo: "F6", mode: "mute" },
    { combo: "F7", mode: "mute" },
  ]);
  assert.equal(state.version, 2);
});

test("limits every action to six bindings", () => {
  const state = normalizeKeybindState({
    profiles: [{
      id: "default",
      name: "Default",
      isDefault: true,
      bindings: {
        ptt: ["F1", "F2", "F3", "F4", "F5", "F6", "F7"],
      },
    }],
  });

  assert.deepEqual(
    state.profiles[0].bindings.ptt.map(binding => binding.combo),
    ["F1", "F2", "F3", "F4", "F5", "F6"],
  );
});

test("keeps selected profile independent from the active profile", () => {
  const state = stateWithProfiles([
    {
      id: "default",
      name: "Default",
      isDefault: true,
      bindings: { ptt: ["F8"] },
    },
    {
      id: "parity",
      name: "Parity QA",
      isDefault: false,
      bindings: { ptt: ["F9"] },
    },
  ], {
    activeProfileId: "default",
    selectedProfileId: "parity",
  });

  const selected = selectedKeybindProfile(state);
  assert.equal(state.activeProfileId, "default");
  assert.equal(state.selectedProfileId, "parity");
  assert.equal(selected.id, "parity");
  assert.equal(selected.bindings.ptt[0].combo, "F9");
});

test("normalization enforces a single default profile", () => {
  const state = stateWithProfiles([
    { id: "one", name: "One", isDefault: true },
    { id: "two", name: "Two", isDefault: true },
  ]);

  assert.deepEqual(
    state.profiles.filter(profile => profile.isDefault).map(profile => profile.id),
    ["one"],
  );
});

test("normalization keeps the active profile on the declared default profile", () => {
  const state = stateWithProfiles([
    { id: "default", name: "Default", isDefault: true },
    { id: "other", name: "Other", isDefault: false },
  ], {
    activeProfileId: "other",
    selectedProfileId: "other",
  });

  assert.equal(state.activeProfileId, "default");
  assert.equal(state.selectedProfileId, "other");
});

test("conflicts ignore only the binding row being edited", () => {
  const state = stateWithProfiles([{
    id: "default",
    name: "Default",
    isDefault: true,
    bindings: {
      ptt: ["F8"],
      pushMute: ["F9"],
    },
  }]);

  assert.equal(findBindingConflict(state, "ptt", "F8", 0), null);
  assert.deepEqual(findBindingConflict(state, "ptt", "F9", 0), {
    actionId: "pushMute",
    index: 0,
  });
});

test("migrates the legacy workspace PTT key into the default profile", () => {
  const state = normalizeKeybindState(null, "V");
  assert.deepEqual(state.profiles[0].bindings.ptt, [{
    combo: "V",
    mode: "",
  }]);
});

test("migrates a legacy PTT key when every stored profile entry is invalid", () => {
  const state = normalizeKeybindState({ profiles: [null, "invalid"] }, "V");
  assert.deepEqual(state.profiles[0].bindings.ptt, [{
    combo: "V",
    mode: "",
  }]);
});
