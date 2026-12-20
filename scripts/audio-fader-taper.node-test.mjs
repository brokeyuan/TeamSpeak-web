import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { AudioEngine } from "../public/js/audio.js";
import {
  AUDIO_FADER_MAX_DB,
  AUDIO_FADER_MIN_DB,
  AUDIO_FADER_ZERO_UI,
  createAudioFaderInteractionState,
  dbToGain,
  dbToUi,
  formatDb,
  formatDbCompact,
  gainToDb,
  reduceAudioFaderEvent,
  snapDb,
  uiToDb,
} from "../public/js/audio-fader-taper.js";

const projectRoot = new URL("../", import.meta.url);
const recordingSource = await readFile(
  new URL("public/js/recording-workspace.js", projectRoot),
  "utf8",
);
const recordingCss = await readFile(
  new URL("public/css/recording-workspace.css", projectRoot),
  "utf8",
);
const mainSource = await readFile(
  new URL("public/js/main.js", projectRoot),
  "utf8",
);
const workspaceActionsSource = await readFile(
  new URL("public/js/workspace-actions.js", projectRoot),
  "utf8",
);

function applyFaderEvent(state, event) {
  return reduceAudioFaderEvent(state, event);
}

test("audio fader taper matches the native TeamSpeak 6 anchors", () => {
  const anchors = new Map([
    [0, -200],
    [4, -60],
    [16, -40],
    [52, -10],
    [76, 0],
    [88, 5],
    [100, 10],
  ]);
  for (const [position, db] of anchors) {
    assert.equal(uiToDb(position), db);
    assert.equal(dbToUi(db), position);
  }
  assert.equal(AUDIO_FADER_ZERO_UI, 76);
  assert.equal(dbToUi(0), 76);
});

test("audio fader dB values snap to half-decibel steps and remain finite", () => {
  assert.equal(snapDb(0.24), 0);
  assert.equal(snapDb(0.25), 0.5);
  assert.equal(snapDb(9.76), 10);
  assert.equal(snapDb(99), AUDIO_FADER_MAX_DB);
  assert.equal(snapDb(-999), AUDIO_FADER_MIN_DB);
  for (const value of [NaN, Infinity, -Infinity, undefined, "invalid"]) {
    assert.ok(Number.isFinite(snapDb(value)));
    assert.ok(Number.isFinite(uiToDb(value)));
    assert.ok(Number.isFinite(dbToUi(value)));
    assert.ok(Number.isFinite(dbToGain(value)));
    assert.ok(Number.isFinite(gainToDb(value)));
  }
  for (let position = 0; position <= 100; position += 0.25) {
    const db = uiToDb(position);
    assert.equal(db * 2, Math.round(db * 2));
    assert.ok(db >= AUDIO_FADER_MIN_DB && db <= AUDIO_FADER_MAX_DB);
  }
});

test("dB converts to the Web Audio linear gain expected by the mixer", () => {
  assert.ok(Math.abs(dbToGain(-200) - 1e-10) < 1e-20);
  assert.equal(dbToGain(0), 1);
  assert.ok(Math.abs(dbToGain(10) - 3.1622776601683795) < 1e-12);
  assert.equal(gainToDb(0), -200);
  assert.equal(gainToDb(1), 0);
  assert.equal(gainToDb(dbToGain(5)), 5);
  assert.equal(formatDb(0), "0 dB");
  assert.equal(formatDb(5), "+5 dB");
  assert.equal(formatDb(-10.5), "-10.5 dB");
  assert.equal(formatDbCompact(0), "0dB");
  assert.equal(formatDbCompact(5), "+5dB");
  assert.equal(formatDbCompact(-10.5), "-10.5dB");
});

test("drag emits live updates and release commits exactly once", () => {
  let state = createAudioFaderInteractionState({ db: 0 });
  let result = applyFaderEvent(state, { type: "pointerdown", altKey: false });
  state = result.state;
  assert.deepEqual(result.actions, []);

  result = applyFaderEvent(state, { type: "input", position: 52 });
  state = result.state;
  assert.deepEqual(result.actions, [{ type: "live", db: -10 }]);

  result = applyFaderEvent(state, { type: "change", position: 52 });
  state = result.state;
  assert.deepEqual(result.actions, [{ type: "commit", db: -10 }]);

  result = applyFaderEvent(state, { type: "input", position: 88 });
  state = result.state;
  assert.deepEqual(result.actions, [{ type: "live", db: 5 }]);

  result = applyFaderEvent(state, { type: "change", position: 88 });
  state = result.state;
  assert.deepEqual(result.actions, [{ type: "commit", db: 5 }]);
});

test("Alt-click suppresses the drag value and commits zero dB once", () => {
  let state = createAudioFaderInteractionState({ db: 5 });
  state = applyFaderEvent(state, { type: "pointerdown", altKey: true }).state;

  let result = applyFaderEvent(state, { type: "input", position: 12 });
  state = result.state;
  assert.deepEqual(result.actions, []);

  result = applyFaderEvent(state, { type: "change", position: 12 });
  state = result.state;
  assert.deepEqual(result.actions, [
    { type: "live", db: 0 },
    { type: "commit", db: 0 },
  ]);
  assert.equal(result.actions.filter(action => action.type === "commit").length, 1);
  assert.equal(state.currentDb, 0);
  assert.equal(state.altKey, false);
});

test("AudioEngine keeps the linear API and adds a dB stream-volume API", () => {
  const messages = [];
  const mixerSettings = [];
  const engine = new AudioEngine();
  engine._playNode = {
    port: {
      postMessage(message) {
        messages.push(message);
      },
    },
  };
  engine._fallbackMixer = {
    setStreamSettings(streamId, settings) {
      mixerSettings.push({ streamId, settings });
    },
  };

  engine.setStreamVolumeDb("remote-client", 0);
  assert.equal(engine._streamSettings.get("remote-client").volume, 1);
  assert.equal(engine._streamSettings.get("remote-client").volumeDb, 0);
  assert.equal(messages.at(-1).volume, 1);
  assert.equal(mixerSettings.at(-1).settings.volume, 1);

  engine.setStreamVolumeDb("remote-client", 10);
  assert.ok(
    Math.abs(engine._streamSettings.get("remote-client").volume - 3.1622776601683795) <
      1e-12,
  );

  engine.setStreamVolumeDb("remote-client", Number.NaN);
  assert.equal(engine._streamSettings.get("remote-client").volumeDb, -200);
  assert.ok(engine._streamSettings.get("remote-client").volume > 0);

  engine.setStreamVolume("remote-client", 1.25);
  assert.equal(engine._streamSettings.get("remote-client").volume, 1.25);
  assert.equal(engine._streamSettings.get("remote-client").volumeDb, undefined);
});

test("recording DOM uses the native fader hierarchy and event timing", () => {
  assert.match(
    recordingSource,
    /clientVolume\.className = "ts-client-volume ts-mixer-row-fader";/,
  );
  assert.match(
    recordingSource,
    /faderTaper\.className = "audio-fader-taper client-fader";/,
  );
  assert.match(
    recordingSource,
    /slider\.className = "ts-slider ts-client-volume-slider";/,
  );
  assert.match(recordingSource, /className = "ts-slider-zero-mark";/);
  assert.match(recordingSource, /className = "ts-slider-knob-bubble";/);
  assert.match(recordingSource, /input\.min = "0";/);
  assert.match(recordingSource, /input\.max = "100";/);
  assert.match(recordingSource, /input\.step = "0\.01";/);
  assert.match(recordingSource, /altKey: event\.altKey/);
  assert.match(recordingSource, /type: "input",[\s\S]+?position: Number\(input\.value\)/);
  assert.match(recordingSource, /type: "change",[\s\S]+?position: Number\(input\.value\)/);
  assert.match(recordingSource, /commit: action\.type === "commit"/);
  assert.match(recordingSource, /api\.setMemberAudioLive/);
  assert.match(recordingSource, /api\.commitMemberAudio/);
  assert.match(recordingSource, /audio\.setStreamVolumeDb\(client\.id, volumeDb\)/);
  assert.match(recordingSource, /if \(client\) faderLine\.append\(createClientVolume/);
  assert.match(recordingSource, /if \(client\.isSelf\) continue;/);
});

test("recording CSS keeps the fader compact, themed, and mute at 16 by 16", () => {
  assert.match(recordingCss, /\.ts-client-volume \.ts-slider-track\s*\{/);
  assert.match(recordingCss, /width: var\(--ts-client-volume-position, 76%\);/);
  assert.match(recordingCss, /\.ts-client-volume \.ts-slider-zero-mark\s*\{/);
  assert.match(recordingCss, /\.ts-client-volume \.ts-slider-knob-bubble\s*\{/);
  assert.match(recordingCss, /\.ts-client-volume \.ts-slider-input\s*\{/);
  assert.match(recordingCss, /var\(--tsv-font-color, var\(--site-text-bright\)\)/);
  assert.match(recordingCss, /var\(--tsv-shaded-bg, #222a3c\)/);
  assert.match(
    recordingCss,
    /\.ts-recording-mute\s*\{[\s\S]+?width: 16px;[\s\S]+?height: 16px;/,
  );
  assert.doesNotMatch(
    recordingCss,
    /\.ts-recording-track-fader-line input\[type="range"\]/,
  );
});

test("member list and context menu share the native dB fader contract", () => {
  assert.match(mainSource, /audio\.setStreamVolumeDb\(client\.id, settings\.volumeDb\)/);
  assert.match(mainSource, /input\.max = "100";/);
  assert.match(mainSource, /input\.step = "0\.01";/);
  assert.match(mainSource, /setMemberAudioLive\(client, changes, input\)/);
  assert.match(mainSource, /commitMemberAudio\(client, changes\)/);
  assert.match(mainSource, /async toggleMute\(client\)/);
  assert.match(mainSource, /await Promise\.resolve\(\);/);

  assert.match(workspaceActionsSource, /slider\.max = "100";/);
  assert.match(workspaceActionsSource, /slider\.step = "1";/);
  assert.match(workspaceActionsSource, /\(event\.clientX - bounds\.left - 3\) \/ available/);
  assert.match(workspaceActionsSource, /api\.setMemberAudioLive\(client/);
  assert.match(workspaceActionsSource, /api\.commitMemberAudio\(client/);
  assert.match(workspaceActionsSource, /await api\.toggleMute\(client\)/);
  assert.match(
    workspaceActionsSource,
    /volumeDb: 0,\s+muted: false,/,
  );
});
