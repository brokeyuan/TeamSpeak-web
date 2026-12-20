import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  createWebRtcGmmVad,
  WEBRTC_VAD_AGGRESSIVENESS,
  WEBRTC_VAD_SAMPLE_RATE,
  WEBRTC_VAD_WARMUP_MS,
  WebRtcGmmVad,
} from "../public/js/webrtc-vad.js";

const SAMPLE_RATE = 48000;
const FRAME_SAMPLES = 960;

function whiteNoise(length, amplitude, seed = 1) {
  const output = new Float32Array(length);
  let state = seed >>> 0;
  for (let index = 0; index < length; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    output[index] = ((state / 4294967296) * 2 - 1) * amplitude;
  }
  return output;
}

function vowelBlock(frameIndex, amplitude = 0.08) {
  const output = new Float32Array(FRAME_SAMPLES);
  for (let index = 0; index < FRAME_SAMPLES; index += 1) {
    const sampleIndex = frameIndex * FRAME_SAMPLES + index;
    const time = sampleIndex / SAMPLE_RATE;
    const pitch = 150 + 10 * Math.sin(2 * Math.PI * 3 * time);
    const phase = 2 * Math.PI * pitch * time;
    const envelope = 0.55 + 0.45 * Math.sin(2 * Math.PI * 4 * time);
    output[index] = amplitude * envelope * (
      Math.sin(phase) +
      0.55 * Math.sin(2 * phase) +
      0.3 * Math.sin(3 * phase) +
      0.15 * Math.sin(4 * phase)
    ) / 2;
  }
  return output;
}

function interleave(left, right) {
  const output = new Float32Array(left.length * 2);
  for (let index = 0; index < left.length; index += 1) {
    output[index * 2] = left[index];
    output[index * 2 + 1] = right[index];
  }
  return output;
}

test("WebRTC GMM VAD validates inputs and exposes its runtime configuration", () => {
  assert.throws(
    () => new WebRtcGmmVad({ module: null }),
    /compiled WebAssembly.Module/,
  );
  assert.equal(WEBRTC_VAD_SAMPLE_RATE, 48000);
  assert.equal(WEBRTC_VAD_AGGRESSIVENESS, 2);
  assert.equal(WEBRTC_VAD_WARMUP_MS, 100);
});

test("WebRTC GMM VAD rejects steady noise and detects speech-like harmonics", async () => {
  const detector = await createWebRtcGmmVad();
  try {
    assert.equal(detector.sampleRate, 48000);
    assert.equal(detector.aggressiveness, 2);

    let noiseVoiced = 0;
    let noiseVerdicts = 0;
    for (let frame = 0; frame < 100; frame += 1) {
      const result = detector.process(
        whiteNoise(FRAME_SAMPLES, 0.03, frame + 1),
        1,
      );
      assert.equal(result.stats.errors, 0);
      if (frame < 4) {
        assert.equal(result.verdictUpdated, false, "noise warm-up must be ignored");
        assert.equal(result.voice, null, "noise warm-up must not expose a voiced verdict");
      }
      if (result.verdictUpdated) {
        noiseVerdicts += 1;
        if (result.voice) noiseVoiced += 1;
      }
    }
    assert.ok(noiseVerdicts >= 90);
    assert.ok(
      noiseVoiced <= 15,
      `steady noise produced ${noiseVoiced}/${noiseVerdicts} voiced frames`,
    );

    detector.reset();
    let speechVoiced = 0;
    let speechVerdicts = 0;
    for (let frame = 0; frame < 100; frame += 1) {
      const result = detector.process(vowelBlock(frame, 0.08), 1);
      assert.equal(result.stats.errors, 0);
      if (result.verdictUpdated) {
        speechVerdicts += 1;
        if (result.voice) speechVoiced += 1;
      }
    }
    assert.ok(speechVerdicts >= 90);
    assert.ok(
      speechVoiced >= 75,
      `speech-like harmonics produced only ${speechVoiced}/${speechVerdicts} voiced frames`,
    );
    assert.equal(detector.lastVoice, true);
  } finally {
    detector.dispose();
  }
});

test("WebRTC GMM VAD downmixes stereo capture before classification", async () => {
  const detector = await createWebRtcGmmVad();
  try {
    let voiced = 0;
    for (let frame = 0; frame < 100; frame += 1) {
      const speech = vowelBlock(frame, 0.08);
      const result = detector.process(interleave(speech, speech), 2);
      if (result.voice) voiced += 1;
    }
    assert.ok(voiced >= 75, `stereo speech detected in only ${voiced}/100 frames`);

    detector.reset();
    const silence = new Float32Array(FRAME_SAMPLES);
    for (let frame = 0; frame < 40; frame += 1) {
      detector.process(interleave(silence, silence), 2);
    }
    assert.equal(detector.lastVoice, false);
  } finally {
    detector.dispose();
  }
});

test("WebRTC GMM VAD resets its frame state and releases native handles", async () => {
  const detector = await createWebRtcGmmVad();
  for (let frame = 0; frame < 40; frame += 1) {
    detector.process(vowelBlock(frame, 0.08), 1);
  }
  assert.equal(detector.lastVoice, true);

  detector.reset();
  assert.equal(detector.lastVoice, null);
  const shortFrame = detector.process(new Float32Array(240), 1);
  assert.equal(shortFrame.voice, null);
  assert.equal(shortFrame.verdictUpdated, false);
  let fullFrame = detector.process(new Float32Array(480), 1);
  for (let frame = 0; frame < 9 && !fullFrame.verdictUpdated; frame += 1) {
    assert.equal(fullFrame.voice, null);
    fullFrame = detector.process(new Float32Array(480), 1);
  }
  assert.equal(typeof fullFrame.voice, "boolean");
  assert.equal(fullFrame.verdictUpdated, true);

  detector.dispose();
  assert.equal(detector.disposed, true);
  assert.throws(() => detector.process(new Float32Array(FRAME_SAMPLES), 1), /disposed/);
  assert.throws(() => detector.reset(), /disposed/);
});

test("WebRTC GMM VAD keeps the main-thread runtime loader out of the worklet import graph", async () => {
  const vadSource = await readFile(
    new URL("../public/js/webrtc-vad.js", import.meta.url),
    "utf8",
  );
  const workletSource = await readFile(
    new URL("../public/js/aec-worklet.js", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(
    vadSource,
    /^\s*import\s+[^;]*from\s+["']\.\/webrtc-aec\.js["']/m,
  );
  assert.match(vadSource, /import\(["']\.\/webrtc-aec\.js["']\)/);
  assert.match(workletSource, /from\s+["']\.\/webrtc-vad\.js["']/);
});
