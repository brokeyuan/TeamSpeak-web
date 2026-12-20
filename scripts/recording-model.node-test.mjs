import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_RECORDING_BUCKETS,
  RECORDING_BUCKET_MS,
  RECORDING_MODE,
  RECORDING_STATE,
  RecordingSession,
  RecordingWriteBudget,
  TRACK_KIND,
  TRACK_STATE,
  displayRecordingTrackName,
  encodeWavPcm16,
  formatRecordingDuration,
  nextRecordingTrackInstance,
  normalizeRecordingMode,
  normalizeTrackState,
  orderRecordingTracks,
  recordingTrackColor,
} from "../public/js/recording-model.js";

test("recording modes match the native bit values and fall back to Both", () => {
  assert.equal(RECORDING_MODE.Multitrack, 1);
  assert.equal(RECORDING_MODE.MasterMix, 2);
  assert.equal(RECORDING_MODE.Both, 3);
  assert.equal(normalizeRecordingMode("1"), RECORDING_MODE.Multitrack);
  assert.equal(normalizeRecordingMode(2), RECORDING_MODE.MasterMix);
  assert.equal(normalizeRecordingMode(0), RECORDING_MODE.Both);
  assert.equal(normalizeRecordingMode(4), RECORDING_MODE.Both);
  assert.equal(normalizeRecordingMode(undefined), RECORDING_MODE.Both);
});

test("sample windows preserve silent gaps and clip packets crossing start or resume", () => {
  for (const rate of [44100, 48000]) {
    const session = new RecordingSession();
    const now = frame => frame * 1000 / rate;
    session.start({ now: now(128) });
    assert.deepEqual(session.sampleWindow(0, 256, rate), { skip: 128, position: 0 });
    assert.deepEqual(session.sampleWindow(128 + rate, 960, rate), { skip: 0, position: rate });
    session.pause(now(128 + 2 * rate));
    assert.equal(session.sampleWindow(128 + 2 * rate, 960, rate), null);
    const resume = 128 + 5 * rate;
    session.resume(now(resume));
    assert.equal(session.sampleWindow(resume - 960, 960, rate), null);
    assert.deepEqual(session.sampleWindow(resume - 64, 960, rate), { skip: 64, position: 2 * rate });
    assert.deepEqual(session.sampleWindow(resume + rate, 960, rate), { skip: 0, position: 3 * rate });
    session.stop(now(resume + 2 * rate));
    assert.equal(session.sampleWindow(resume + 2 * rate, 960, rate), null);
    assert.equal(Math.round(session.frozenElapsedMs * rate / 1000), 4 * rate);
  }
});

test("pause and resume exclude paused wall time from session elapsed", () => {
  const session = new RecordingSession();

  assert.equal(session.start({ now: 1_000, mode: RECORDING_MODE.Multitrack }), true);
  assert.equal(session.state, RECORDING_STATE.Recording);
  assert.equal(session.isCapturing, true);
  assert.equal(session.sessionElapsedMs(1_500), 500);

  assert.equal(session.pause(2_000), true);
  assert.equal(session.state, RECORDING_STATE.Paused);
  assert.equal(session.isRecording, true);
  assert.equal(session.isCapturing, false);
  assert.equal(session.sessionElapsedMs(7_000), 1_000);

  assert.equal(session.resume(7_000), true);
  assert.equal(session.state, RECORDING_STATE.Recording);
  assert.equal(session.isCapturing, true);
  assert.equal(session.sessionElapsedMs(9_000), 3_000);
});

test("stop freezes elapsed time and a new start resets the session", () => {
  const session = new RecordingSession({ mode: RECORDING_MODE.Both });

  session.start({ now: 5_000 });
  session.pause(6_000);
  session.resume(9_000);
  assert.equal(session.stop(12_000), true);
  assert.equal(session.state, RECORDING_STATE.Stopped);
  assert.equal(session.sessionElapsedMs(100_000), 4_000);

  session.start({ now: 200_000, mode: RECORDING_MODE.MasterMix });
  assert.equal(session.sessionNumber, 2);
  assert.equal(session.mode, RECORDING_MODE.MasterMix);
  assert.equal(session.state, RECORDING_STATE.Recording);
  assert.equal(session.sessionElapsedMs(200_250), 250);
});

test("100ms waveform buckets aggregate peak and level by maximum", () => {
  const session = new RecordingSession();
  session.start({ now: 0 });

  session.addWaveformSample({
    trackId: "client:42",
    elapsedMs: 100,
    peak: 0.2,
    level: 0.1,
  });
  session.addWaveformSample({
    trackId: "client:42",
    elapsedMs: 199,
    peak: 0.8,
    level: 0.5,
  });
  session.addWaveformSample({
    trackId: "client:42",
    elapsedMs: 200,
    peak: 0.4,
    level: 0.3,
  });

  assert.equal(RECORDING_BUCKET_MS, 100);
  assert.deepEqual(session.waveform.getBuckets("client:42"), [
    { bucket: 1, peak: 0.8, level: 0.5 },
    { bucket: 2, peak: 0.4, level: 0.3 },
  ]);
});

test("waveform retention keeps only the newest 6000 buckets", () => {
  const session = new RecordingSession();
  session.start({ now: 0 });

  for (let bucket = 0; bucket <= MAX_RECORDING_BUCKETS + 5; bucket += 1) {
    session.addWaveformSample({
      trackId: "master",
      kind: TRACK_KIND.Master,
      bucket,
      peak: 0.5,
    });
  }

  const buckets = session.waveform.getBuckets("master");
  assert.equal(MAX_RECORDING_BUCKETS, 6000);
  assert.equal(buckets.length, MAX_RECORDING_BUCKETS);
  assert.equal(buckets[0].bucket, 6);
  assert.equal(buckets.at(-1).bucket, 6005);
});

test("tracks use native category order and preserve Recorded/Gone/Idle", () => {
  const ordered = orderRecordingTracks(
    [
      { trackId: "master", kind: TRACK_KIND.Master, state: TRACK_STATE.Idle },
      { trackId: "gone", kind: TRACK_KIND.Client, state: TRACK_STATE.Gone },
      { trackId: "capture", kind: TRACK_KIND.Capture, state: TRACK_STATE.Recorded },
      { trackId: "self", kind: TRACK_KIND.Client, state: TRACK_STATE.Recorded, isSelf: true },
      {
        trackId: "peer",
        kind: TRACK_KIND.Client,
        state: TRACK_STATE.Recorded,
        channelId: 7,
      },
    ],
    { currentChannelId: 7 },
  );

  assert.deepEqual(
    ordered.map((track) => track.trackId),
    ["self", "peer", "gone", "capture", "master"],
  );
  assert.equal(normalizeTrackState(0), TRACK_STATE.Recorded);
  assert.equal(normalizeTrackState(1), TRACK_STATE.Gone);
  assert.equal(normalizeTrackState(2), TRACK_STATE.Idle);
  assert.equal(normalizeTrackState("unknown"), TRACK_STATE.Idle);
});

test("PCM16 WAV output contains the canonical RIFF, fmt and data headers", () => {
  const sampleRate = 48_000;
  const wav = encodeWavPcm16([0, -1, 1], { sampleRate });
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

  assert.equal(Buffer.from(wav.subarray(0, 4)).toString("ascii"), "RIFF");
  assert.equal(view.getUint32(4, true), 36 + 3 * 2);
  assert.equal(Buffer.from(wav.subarray(8, 12)).toString("ascii"), "WAVE");
  assert.equal(Buffer.from(wav.subarray(12, 16)).toString("ascii"), "fmt ");
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), sampleRate);
  assert.equal(view.getUint16(32, true), 2);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(Buffer.from(wav.subarray(36, 40)).toString("ascii"), "data");
  assert.equal(view.getUint32(40, true), 6);
  assert.equal(view.getInt16(44, true), 0);
  assert.equal(view.getInt16(46, true), -32768);
  assert.equal(view.getInt16(48, true), 32767);
  assert.equal((wav.byteLength - 44) / 2 / sampleRate, 3 / sampleRate);
});

test("PCM16 WAV output accepts typed multichannel input", () => {
  const wav = encodeWavPcm16(
    [new Float32Array([0, 1]), new Float32Array([-1, 0])],
    { sampleRate: 24_000 },
  );
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(28, true), 24_000 * 4);
  assert.equal(view.getUint16(32, true), 4);
  assert.equal(view.getUint32(40, true), 8);
  assert.deepEqual(
    [
      view.getInt16(44, true),
      view.getInt16(46, true),
      view.getInt16(48, true),
      view.getInt16(50, true),
    ],
    [0, -32768, 32767, 0],
  );
});

test("paused sessions do not accept waveform samples", () => {
  const session = new RecordingSession();
  session.start({ now: 0 });
  session.pause(1_000);

  assert.equal(session.addWaveformSample({
    trackId: "client:42",
    elapsedMs: 1_100,
    peak: 1,
  }), null);
  assert.deepEqual(session.waveform.getBuckets("client:42"), []);
});

test("recording duration formatting uses native hh:mm:ss output", () => {
  assert.equal(formatRecordingDuration(0), "00:00:00");
  assert.equal(formatRecordingDuration(65_999), "00:01:05");
  assert.equal(formatRecordingDuration(3_661_000), "01:01:01");
});

test("recording write budget drops only when all pending slots are occupied", () => {
  const budget = new RecordingWriteBudget(2);

  assert.equal(budget.tryReserve(), true);
  assert.equal(budget.tryReserve(), true);
  assert.equal(budget.pendingChunks, 2);
  assert.equal(budget.droppedChunks, 0);

  assert.equal(budget.tryReserve(), false);
  assert.equal(budget.pendingChunks, 2);
  assert.equal(budget.droppedChunks, 1);

  budget.release();
  assert.equal(budget.pendingChunks, 1);
  assert.equal(budget.tryReserve(), true);
  assert.equal(budget.pendingChunks, 2);

  budget.release();
  budget.release();
  budget.release();
  assert.equal(budget.pendingChunks, 0);
  assert.equal(budget.droppedChunks, 1);

  budget.recordDrop();
  assert.equal(budget.droppedChunks, 2);
  budget.reset();
  assert.equal(budget.pendingChunks, 0);
  assert.equal(budget.droppedChunks, 0);
});

test("recording write budget rejects invalid capacities", () => {
  assert.throws(() => new RecordingWriteBudget(0), RangeError);
  assert.throws(() => new RecordingWriteBudget(1.5), RangeError);
});

test("recording write budget keeps pending bounded across repeated overflow", () => {
  const budget = new RecordingWriteBudget(2);

  assert.equal(budget.tryReserve(), true);
  assert.equal(budget.tryReserve(), true);
  for (let index = 0; index < 5; index += 1) {
    assert.equal(budget.tryReserve(), false);
    assert.equal(budget.pendingChunks, 2);
  }

  assert.equal(budget.droppedChunks, 5);
});

test("recording write budget keeps reservation and explicit drops independent", () => {
  const budget = new RecordingWriteBudget(1);

  assert.equal(budget.tryReserve(), true);
  assert.equal(budget.tryReserve(), false);
  assert.equal(budget.droppedChunks, 1);

  budget.recordDrop();
  assert.equal(budget.pendingChunks, 1);
  assert.equal(budget.droppedChunks, 2);
});

test("recording write budget models multiple tracks sharing one session limit", () => {
  const budget = new RecordingWriteBudget(3);
  const trackQueues = [[], []];

  for (let chunk = 0; chunk < 6; chunk += 1) {
    const track = trackQueues[chunk % trackQueues.length];
    if (budget.tryReserve()) track.push(chunk);
    assert.equal(budget.pendingChunks <= 3, true);
  }

  assert.equal(budget.pendingChunks, 3);
  assert.equal(budget.droppedChunks, 3);
  assert.equal(trackQueues.flat().length, 3);
});

test("recording track colors follow the native deterministic hash", () => {
  assert.equal(recordingTrackColor("Recording Operator", "#2b3346"), "#7DCA33");
  assert.equal(recordingTrackColor("Recording Guest", "#2b3346"), "#318EA9");
  assert.equal(recordingTrackColor("Parity Alpha", "#2b3346"), "#2D7BEB");
  assert.equal(recordingTrackColor("Recording Operator", "#2b3346"), "#7DCA33");
  assert.equal(
    recordingTrackColor("Recording Operator", "not-a-color"),
    "#7DCA33",
  );
});

test("recording track instances suffix only unmatched Gone tracks", () => {
  const tracks = [
    {
      kind: TRACK_KIND.Client,
      name: "Parity Guest",
      instance: 1,
    },
    {
      kind: TRACK_KIND.Master,
      name: "Parity Guest",
      instance: 9,
    },
  ];

  assert.equal(nextRecordingTrackInstance(tracks, "Parity Guest"), 2);
  assert.equal(
    displayRecordingTrackName({
      kind: TRACK_KIND.Client,
      name: "Parity Guest",
      instance: 2,
      state: TRACK_STATE.Gone,
    }),
    "Parity Guest (2)",
  );
  assert.equal(
    displayRecordingTrackName({
      kind: TRACK_KIND.Client,
      name: "Parity Guest",
      instance: 2,
      state: TRACK_STATE.Recorded,
    }),
    "Parity Guest",
  );
  assert.equal(
    displayRecordingTrackName({
      kind: TRACK_KIND.Client,
      name: "Parity Guest",
      instance: 1,
      state: TRACK_STATE.Gone,
    }),
    "Parity Guest",
  );
});
