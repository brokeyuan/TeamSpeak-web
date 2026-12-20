import assert from "node:assert/strict";
import test from "node:test";
import {
  getSpeexResamplerRuntime,
  initializeSpeexResampler,
  SpeexStreamingResampler,
} from "../public/js/speex-resampler.js";

const runtime = await initializeSpeexResampler();

function makeSine(sampleRate, seconds = 0.25, frequency = 1000, amplitude = 0.8) {
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = amplitude * Math.sin(
      2 * Math.PI * frequency * index / sampleRate,
    );
  }
  return samples;
}

test("vendored SpeexDSP WASM initializes with finite latency metadata", () => {
  const resampler = new SpeexStreamingResampler(44100, 48000);
  assert.equal(resampler.engine, "speex");
  assert.ok(resampler.inputLatency > 0);
  assert.ok(resampler.latency > 0);
  assert.ok(Number.isFinite(resampler.latency));
  resampler.dispose();
});

test("Speex reset reproduces a fresh stream and disposed states reject processing", () => {
  const input = makeSine(44100, 0.1);
  const resampler = new SpeexStreamingResampler(44100, 48000);
  const initial = resampler.process(input);
  resampler.reset();
  const repeated = resampler.process(input);
  const fresh = new SpeexStreamingResampler(44100, 48000).process(input);

  assert.deepEqual(initial, fresh);
  assert.deepEqual(repeated, fresh);
  resampler.dispose();
  resampler.dispose();
  assert.throws(() => resampler.process(input), /disposed/);
});

test("Speex scratch buffers grow safely when large blocks expand WASM memory", () => {
  const resampler = new SpeexStreamingResampler(44100, 48000);
  const largeInput = makeSine(44100, 5);
  const largeOutput = resampler.process(largeInput);
  assert.ok(Math.abs(largeOutput.length - 240000) <= 2);

  const smallInput = makeSine(44100, 0.02);
  const smallOutput = resampler.process(smallInput);
  assert.ok(smallOutput.length > 0);
  assert.ok(smallOutput.every(Number.isFinite));
  assert.ok(runtime.module.HEAPU8.length >= largeInput.byteLength);
  resampler.dispose();
});

test("repeated Speex state lifecycle reuses WASM allocations", () => {
  const warmup = new SpeexStreamingResampler(48000, 44100);
  warmup.dispose();
  const baselineBytes = runtime.module.HEAPU8.length;

  for (let index = 0; index < 256; index += 1) {
    const resampler = new SpeexStreamingResampler(48000, 44100);
    resampler.process(new Float32Array(128));
    resampler.dispose();
  }

  assert.equal(runtime.module.HEAPU8.length, baselineBytes);
});

test("Speex validates rate and input types", () => {
  assert.throws(() => new SpeexStreamingResampler(0, 48000), /input rate/);
  assert.throws(() => new SpeexStreamingResampler(48000, Number.NaN), /output rate/);
  const resampler = new SpeexStreamingResampler(44100, 48000);
  assert.throws(() => resampler.process([1, 2, 3]), /Float32Array/);
  resampler.dispose();
});
