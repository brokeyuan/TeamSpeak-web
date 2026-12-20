import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  AUDIO_CLIENT_STATE_FIELDS,
  AUDIO_IMMEDIATE_STATE_FIELDS,
  audioClientStateChanges,
  createAudioClientStateSynchronizer,
  normalizeAudioClientState,
} from "../public/js/audio-client-state.js";

test("normalizes all five TeamSpeak audio client state fields to booleans", () => {
  const state = normalizeAudioClientState({
    client_input_muted: 1,
    client_output_muted: true,
    client_is_recording: true,
    client_input_hardware: "true",
    client_output_hardware: false,
  });

  assert.deepEqual(AUDIO_CLIENT_STATE_FIELDS, [
    "client_input_muted",
    "client_output_muted",
    "client_is_recording",
    "client_input_hardware",
    "client_output_hardware",
  ]);
  assert.deepEqual(state, {
    client_input_muted: false,
    client_output_muted: true,
    client_is_recording: true,
    client_input_hardware: false,
    client_output_hardware: false,
  });
});

test("the first snapshot contains five fields and later snapshots contain only changes", () => {
  const synchronizer = createAudioClientStateSynchronizer();
  const initial = {
    client_input_muted: false,
    client_output_muted: false,
    client_is_recording: false,
    client_input_hardware: true,
    client_output_hardware: true,
  };

  assert.deepEqual(synchronizer.diff(initial), initial);
  assert.deepEqual(synchronizer.diff({
    ...initial,
    client_input_muted: true,
    client_is_recording: true,
    client_output_hardware: false,
  }), {
    client_input_muted: true,
    client_is_recording: true,
    client_output_hardware: false,
  });
  assert.deepEqual(synchronizer.diff({
    ...initial,
    client_input_muted: true,
    client_is_recording: true,
    client_output_hardware: false,
  }), {});
  assert.deepEqual(synchronizer.diff({
    ...initial,
    client_input_muted: true,
    client_is_recording: false,
    client_output_hardware: false,
  }), {
    client_is_recording: false,
  });
});

test("an early synchronization can defer hardware fields until audio is ready", () => {
  const synchronizer = createAudioClientStateSynchronizer();
  const state = {
    client_input_muted: false,
    client_output_muted: true,
    client_is_recording: false,
    client_input_hardware: false,
    client_output_hardware: false,
  };

  assert.deepEqual(synchronizer.diff(state, AUDIO_IMMEDIATE_STATE_FIELDS), {
    client_input_muted: false,
    client_output_muted: true,
    client_is_recording: false,
  });
  assert.deepEqual(synchronizer.diff(state, AUDIO_IMMEDIATE_STATE_FIELDS), {});
  const recording = { ...state, client_is_recording: true };
  assert.deepEqual(synchronizer.diff(recording, AUDIO_IMMEDIATE_STATE_FIELDS), {
    client_is_recording: true,
  });
  assert.deepEqual(synchronizer.diff(recording), {
    client_input_hardware: false,
    client_output_hardware: false,
  });
  assert.deepEqual(synchronizer.diff({
    ...state,
    client_is_recording: false,
    client_input_hardware: true,
    client_output_hardware: true,
  }), {
    client_is_recording: false,
    client_input_hardware: true,
    client_output_hardware: true,
  });
});

test("reset forces the next snapshot to include all five fields again", () => {
  const synchronizer = createAudioClientStateSynchronizer();
  synchronizer.diff({
    client_input_muted: false,
    client_output_muted: false,
    client_is_recording: false,
    client_input_hardware: true,
    client_output_hardware: true,
  });
  synchronizer.reset();

  assert.deepEqual(audioClientStateChanges(null, {
    client_input_muted: true,
    client_output_muted: true,
    client_is_recording: true,
    client_input_hardware: false,
    client_output_hardware: false,
  }), {
    client_input_muted: true,
    client_output_muted: true,
    client_is_recording: true,
    client_input_hardware: false,
    client_output_hardware: false,
  });
  assert.deepEqual(synchronizer.diff({
    client_input_muted: true,
    client_output_muted: true,
    client_is_recording: true,
    client_input_hardware: false,
    client_output_hardware: false,
  }), {
    client_input_muted: true,
    client_output_muted: true,
    client_is_recording: true,
    client_input_hardware: false,
    client_output_hardware: false,
  });
});

test("main wiring waits for device transactions before refreshing microphone state", async () => {
  const source = await readFile(
    new URL("../public/js/main.js", import.meta.url),
    "utf8",
  );
  const settingHandler = source.slice(
    source.indexOf('window.addEventListener("tsweb:setting-change"'),
    source.indexOf('let voiceCodecErrorShown', source.indexOf('window.addEventListener("tsweb:setting-change"')),
  );

  assert.match(settingHandler, /"tsweb:setting-change", async event/);
  assert.match(settingHandler, /await applyAudioProcessing\(\)/);
  assert.match(
    source,
    /await Promise\.allSettled\(transactions\);\s+if \(audio !== sessionAudio\) return false;\s+refreshAudioReadiness\(\);/,
  );
});

test("initial audio processing starts after microphone readiness is initialized", async () => {
  const source = await readFile(
    new URL("../public/js/main.js", import.meta.url),
    "utf8",
  );
  const microphoneDeclaration = source.indexOf("let microphoneReady = null;");
  const initialProcessing = source.indexOf("void applyAudioProcessing();");

  assert.ok(microphoneDeclaration >= 0);
  assert.ok(initialProcessing > microphoneDeclaration);
});
