import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  RECORDING_STATE_CUES,
  createRecordingStateTracker,
  recordingStateCue,
} from "../public/js/recording-state-cue.js";

const workspaceSource = readFileSync(
  new URL("../public/js/recording-workspace.js", import.meta.url),
  "utf8",
);
const mainSource = readFileSync(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);

const idle = { isRecording: false, isPaused: false };
const recording = { isRecording: true, isPaused: false };
const paused = { isRecording: true, isPaused: true };

test("recording state cues follow the bundled TS6 stateCueFor branches", () => {
  assert.equal(recordingStateCue(idle, recording), RECORDING_STATE_CUES.started);
  assert.equal(recordingStateCue(recording, paused), RECORDING_STATE_CUES.paused);
  assert.equal(recordingStateCue(paused, recording), RECORDING_STATE_CUES.resumed);
  assert.equal(recordingStateCue(recording, idle), RECORDING_STATE_CUES.stopped);
  assert.equal(recordingStateCue(paused, idle), RECORDING_STATE_CUES.stopped);
  assert.equal(recordingStateCue(recording, recording), null);
  assert.equal(recordingStateCue(paused, paused), null);
});

test("the first status synchronization is silent and later changes play once", () => {
  const tracker = createRecordingStateTracker(idle);

  assert.deepEqual(tracker.apply(idle), {
    cue: null,
    suppressedCue: null,
    stateSynced: true,
  });
  assert.deepEqual(tracker.apply(recording), {
    cue: RECORDING_STATE_CUES.started,
    suppressedCue: null,
    stateSynced: true,
  });
  assert.equal(tracker.apply(paused).cue, RECORDING_STATE_CUES.paused);
  assert.equal(tracker.apply(recording).cue, RECORDING_STATE_CUES.resumed);
  assert.equal(tracker.apply(idle).cue, RECORDING_STATE_CUES.stopped);
});

test("the first observed active state is synchronized without sound", () => {
  const tracker = createRecordingStateTracker(idle);

  assert.deepEqual(tracker.apply(recording), {
    cue: null,
    suppressedCue: RECORDING_STATE_CUES.started,
    stateSynced: true,
  });
  assert.equal(tracker.apply(paused).cue, RECORDING_STATE_CUES.paused);
});

test("an explicit synchronization can safely reconcile a rebuilt session", () => {
  const tracker = createRecordingStateTracker(recording);
  tracker.sync(recording);

  assert.deepEqual(tracker.state, recording);
  assert.equal(tracker.stateSynced, true);
  assert.equal(tracker.apply(idle).cue, RECORDING_STATE_CUES.stopped);
});

test("invalid or partial states normalize to non-recording flags", () => {
  assert.equal(recordingStateCue({}, { isRecording: true }), RECORDING_STATE_CUES.started);
  assert.equal(recordingStateCue({ isPaused: true }, idle), null);
  assert.equal(recordingStateCue(undefined, undefined), null);
});

test("recording workspace has one transition-based cue authority", () => {
  assert.match(workspaceSource, /const recordingStateTracker = createRecordingStateTracker/);
  assert.match(workspaceSource, /applyRecordingTransition\(\{ emit: false \}\);/);
  assert.match(workspaceSource, /if \(transition\.cue\) api\.playRecordingCue\?\.\(transition\.cue\);/);
  assert.equal(
    (workspaceSource.match(/api\.playRecordingCue\?\.\(/g) || []).length,
    1,
  );
  assert.doesNotMatch(
    workspaceSource,
    /api\.playRecordingCue\?\.\(["']recording(?:Started|Stopped|Paused|Resumed)["']\)/,
  );
});

test("main preserves the zero-valued recording started subtype", () => {
  assert.match(
    mainSource,
    /const key = notificationSubtypeForRecordingCue\(subtype\);/,
  );
  assert.match(mainSource, /if \(key !== undefined\) \{\s*playNotification\(/);
  assert.doesNotMatch(mainSource, /if \(key\) playNotification\(/);
});

test("socket recording events do not duplicate the state cue", () => {
  const branch = mainSource.match(
    /case "localRecordingEvent":([\s\S]*?)case "joined":/,
  )?.[1];
  assert.ok(branch, "localRecordingEvent branch must remain explicitly handled");
  assert.doesNotMatch(branch, /playNotification/);
  assert.doesNotMatch(branch, /playRecordingCue/);
});

test("main publishes native recording state only when recording activity changes", () => {
  assert.match(
    mainSource,
    /function audioClientStateSnapshot\(\) \{[\s\S]*?client_is_recording: state\.recordingStatus\?\.isRecording === true,/,
  );
  const syncBlock = mainSource.match(
    /function syncLocalRecordingStatus\(status\) \{([\s\S]*?)\n\}\r?\n\r?\nfunction appendRecordingBadge/,
  )?.[1];
  assert.ok(syncBlock, "recording status synchronizer must remain explicit");
  assert.match(syncBlock, /const recordingChanged =/);
  assert.match(syncBlock, /if \(recordingChanged\) \{[\s\S]*?renderChannels\(\);[\s\S]*?syncAudioClientState\(\);/);
  assert.match(syncBlock, /Boolean\(previous\?\.isRecording\) !== Boolean\(state\.recordingStatus\?\.isRecording\)/);
  assert.doesNotMatch(syncBlock, /recordingChanged[\s\S]*isPaused/);
});

test("directory selection distinguishes unavailable, cancelled, and failed results", () => {
  assert.match(
    mainSource,
    /if \(typeof window\.showDirectoryPicker !== "function"\) \{\s*const error = new Error\([^)]*\);\s*error\.name = "NotSupportedError";\s*throw error;/,
  );
  assert.match(
    workspaceSource,
    /if \(error\?\.name === "AbortError"\) return START_CANCELLED;/,
  );
  assert.match(
    workspaceSource,
    /if \(error\?\.name === "NotSupportedError"\) \{\s*const unsupported = new Error\(copy\("unsupportedFolder"\)\);/,
  );
  assert.match(
    workspaceSource,
    /if \(!handle\) \{\s*const error = new Error\(copy\("folderPickerFailed"\)\);/,
  );
  assert.doesNotMatch(workspaceSource, /if \(!handle\) return START_CANCELLED;/);
  assert.match(
    workspaceSource,
    /reportDirectorySelectionError\(failureAction, error\);/,
  );
});

test("recording track counts include every native recording track", () => {
  assert.match(workspaceSource, /const trackCount = tracks\.size;/);
  assert.doesNotMatch(
    workspaceSource,
    /trackCount:\s*\[\.\.\.tracks\.values\(\)\]\.filter\(track => shouldRecordKind\(track\.kind\)\)\.length/,
  );
});
