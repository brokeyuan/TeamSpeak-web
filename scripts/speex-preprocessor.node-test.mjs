import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  getSpeexPreprocessorRuntime,
  initializeSpeexPreprocessor,
  isSpeexPreprocessorReady,
  SpeexStreamingPreprocessor,
} from "../public/js/speex-preprocessor.js";

function makeNoise(length, amplitude = 0.08, seed = 123456789) {
  const output = new Float32Array(length);
  let state = seed >>> 0;
  for (let index = 0; index < length; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    output[index] = ((state / 4294967296) * 2 - 1) * amplitude;
  }
  return output;
}

function makeSine(length, amplitude, frequency = 440, sampleRate = 48000) {
  const output = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    output[index] = amplitude * Math.sin(
      2 * Math.PI * frequency * index / sampleRate,
    );
  }
  return output;
}

function rms(samples, start = 0, end = samples.length) {
  let sum = 0;
  for (let index = start; index < end; index += 1) {
    sum += samples[index] * samples[index];
  }
  return Math.sqrt(sum / Math.max(1, end - start));
}

function streamInBlocks(preprocessor, input, blocks) {
  const chunks = [];
  let offset = 0;
  let blockIndex = 0;
  while (offset < input.length) {
    const size = Math.min(
      blocks[blockIndex % blocks.length],
      input.length - offset,
    );
    chunks.push(preprocessor.process(input.subarray(offset, offset + size)));
    offset += size;
    blockIndex += 1;
  }
  const output = new Float32Array(input.length);
  let written = 0;
  for (const chunk of chunks) {
    output.set(chunk, written);
    written += chunk.length;
  }
  assert.equal(written, input.length);
  return output;
}

test("initializes the vendored Speex preprocessor runtime once", async () => {
  assert.equal(isSpeexPreprocessorReady(), false);
  assert.equal(getSpeexPreprocessorRuntime(), null);

  const [first, second] = await Promise.all([
    initializeSpeexPreprocessor(),
    initializeSpeexPreprocessor(),
  ]);
  assert.equal(first, second);
  assert.equal(isSpeexPreprocessorReady(), true);
  assert.equal(getSpeexPreprocessorRuntime(), first);
  assert.equal(await initializeSpeexPreprocessor(), first);
  assert.equal(typeof first.module._speex_preprocess_state_destroy, "function");
});

test("uses 20 ms fixed frames for 48 kHz and 44.1 kHz input", () => {
  const runtime = getSpeexPreprocessorRuntime();
  const at48k = new SpeexStreamingPreprocessor(48000, { runtime });
  const at441k = new SpeexStreamingPreprocessor(44100, { runtime });
  try {
    assert.equal(at48k.frameSize, 960);
    assert.equal(at48k.latencySamples, 960);
    assert.equal(at441k.frameSize, 882);
    assert.equal(at441k.latencySamples, 882);
    assert.equal(at48k.frameSize / 48000, 0.02);
    assert.equal(at441k.frameSize / 44100, 0.02);
    assert.equal(at48k.agc, false);
    assert.equal(at48k.active, false);
  } finally {
    at48k.dispose();
    at441k.dispose();
  }

  assert.throws(() => new SpeexStreamingPreprocessor(0), /positive finite/);
  assert.throws(() => new SpeexStreamingPreprocessor(Number.NaN), /positive finite/);
  assert.throws(
    () => new SpeexStreamingPreprocessor(48000, { runtime: { module: {} } }),
    TypeError,
  );
});

test("disabled preprocessing passes microphone samples through unchanged", () => {
  const preprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
  });
  try {
    const input = new Float32Array([0.25, -0.5, 0.75]);
    assert.equal(preprocessor.active, false);
    assert.equal(preprocessor.process(input), input);
    assert.equal(preprocessor.configure({ enabled: false }), false);
  } finally {
    preprocessor.dispose();
  }
});

test("denoise and capture AGC switches are independent", () => {
  const preprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
    agc: false,
  });
  try {
    const bypass = new Float32Array([0.25, -0.5, 0.75]);
    assert.equal(preprocessor.active, false);
    assert.equal(preprocessor.process(bypass), bypass);
    assert.equal(preprocessor._native.agc, false);
    assert.equal(preprocessor._native.denoise, false);
    assert.equal(preprocessor._native.vad, false);

    assert.equal(preprocessor.configure({ agc: true }), true);
    assert.equal(preprocessor.active, true);
    assert.equal(preprocessor.enabled, false);
    assert.equal(preprocessor.agc, true);
    assert.equal(preprocessor._native.agc, true);
    assert.equal(preprocessor._native.denoise, false);
    assert.equal(preprocessor._native.vad, false);

    assert.equal(preprocessor.configure({ agc: false }), false);
    assert.equal(preprocessor.process(bypass), bypass);

    assert.equal(preprocessor.configure({ enabled: true }), true);
    assert.equal(preprocessor.enabled, true);
    assert.equal(preprocessor.agc, false);
    assert.equal(preprocessor._native.denoise, true);
    assert.equal(preprocessor._native.agc, false);

    assert.equal(preprocessor.configure({ agc: true }), true);
    assert.equal(preprocessor._native.denoise, true);
    assert.equal(preprocessor._native.agc, true);

    assert.equal(preprocessor.configure({ enabled: false }), true);
    assert.equal(preprocessor.active, true);
    assert.equal(preprocessor._native.denoise, false);
    assert.equal(preprocessor._native.agc, true);

    assert.equal(preprocessor.configure({ agc: false }), false);
    assert.equal(preprocessor.active, false);
  } finally {
    preprocessor.dispose();
  }
});

test("preserves the first speech frame behind a single 20 ms delay", () => {
  const preprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: true,
    denoiserLevel: 3,
  });
  try {
    const firstFrame = new Float32Array(960).fill(0.25);
    const secondFrame = new Float32Array(960).fill(-0.25);
    const firstOutput = preprocessor.process(firstFrame);
    const secondOutput = preprocessor.process(secondFrame);
    assert.ok(firstOutput.every(sample => sample === 0));
    assert.deepEqual(secondOutput, firstFrame);
  } finally {
    preprocessor.dispose();
  }
});

test("capture AGC boosts quiet speech and attenuates loud speech without denoising", () => {
  const sampleRate = 48000;
  const quiet = makeSine(sampleRate * 3, 0.01);
  const loud = makeSine(sampleRate * 3, 0.1);
  const quietInputRms = rms(quiet, sampleRate);
  const loudInputRms = rms(loud, sampleRate);
  const results = [];

  for (const input of [quiet, loud]) {
    const preprocessor = new SpeexStreamingPreprocessor(sampleRate, {
      runtime: getSpeexPreprocessorRuntime(),
      enabled: false,
      agc: true,
    });
    try {
      const output = preprocessor.process(input);
      assert.equal(preprocessor.active, true);
      assert.equal(preprocessor._native.denoise, false);
      assert.equal(preprocessor._native.agc, true);
      assert.equal(preprocessor._native.vad, false);
      assert.ok(
        output.subarray(0, preprocessor.frameSize).every(sample => sample === 0),
      );
      assert.deepEqual(
        output.subarray(preprocessor.frameSize, preprocessor.frameSize * 2),
        input.subarray(0, preprocessor.frameSize),
      );
      results.push(rms(output, sampleRate));
    } finally {
      preprocessor.dispose();
    }
  }

  const [quietOutputRms, loudOutputRms] = results;
  assert.ok(quietOutputRms > quietInputRms * 1.5);
  assert.ok(loudOutputRms < loudInputRms * 0.7);
  assert.ok(
    loudOutputRms / quietOutputRms < (loudInputRms / quietInputRms) * 0.5,
  );

  const bypass = new SpeexStreamingPreprocessor(sampleRate, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
    agc: false,
  });
  try {
    assert.equal(bypass.process(quiet), quiet);
  } finally {
    bypass.dispose();
  }
});

test("streamed preprocessing matches whole-buffer output across arbitrary block sizes", () => {
  const cases = [
    { sampleRate: 48000, blocks: [127, 128, 129, 64, 257, 960, 31] },
    { sampleRate: 44100, blocks: [127, 128, 129, 64, 257, 882, 31] },
  ];
  for (const { sampleRate, blocks } of cases) {
    const input = makeNoise(sampleRate * 2, 0.12, sampleRate);
    for (let index = 0; index < input.length; index += 1) {
      input[index] += 0.2 * Math.sin(2 * Math.PI * 440 * index / sampleRate);
    }
    const whole = new SpeexStreamingPreprocessor(sampleRate, {
      runtime: getSpeexPreprocessorRuntime(),
      enabled: true,
      denoiserLevel: 2,
    });
    const streamed = new SpeexStreamingPreprocessor(sampleRate, {
      runtime: getSpeexPreprocessorRuntime(),
      enabled: true,
      denoiserLevel: 2,
    });
    try {
      const wholeOutput = whole.process(input);
      const streamedOutput = streamInBlocks(streamed, input, blocks);
      assert.deepEqual(streamedOutput, wholeOutput);
      assert.ok(
        wholeOutput.subarray(0, whole.frameSize).every(sample => sample === 0),
      );
    } finally {
      whole.dispose();
      streamed.dispose();
    }
  }
});

test("streamed capture AGC matches whole-buffer output at 48 and 44.1 kHz", () => {
  const cases = [
    { sampleRate: 48000, blocks: [127, 128, 129, 64, 257, 960, 31] },
    { sampleRate: 44100, blocks: [127, 128, 129, 64, 257, 882, 31] },
  ];
  for (const { sampleRate, blocks } of cases) {
    const input = makeNoise(sampleRate * 2, 0.03, sampleRate);
    for (let index = 0; index < input.length; index += 1) {
      input[index] += 0.05 * Math.sin(2 * Math.PI * 440 * index / sampleRate);
    }
    for (const settings of [
      { enabled: false, agc: true },
      { enabled: true, agc: true, denoiserLevel: 2 },
    ]) {
      const whole = new SpeexStreamingPreprocessor(sampleRate, {
        runtime: getSpeexPreprocessorRuntime(),
        ...settings,
      });
      const streamed = new SpeexStreamingPreprocessor(sampleRate, {
        runtime: getSpeexPreprocessorRuntime(),
        ...settings,
      });
      try {
        const wholeOutput = whole.process(input);
        const streamedOutput = streamInBlocks(streamed, input, blocks);
        assert.deepEqual(streamedOutput, wholeOutput);
        assert.ok(
          wholeOutput.subarray(0, whole.frameSize).every(sample => sample === 0),
        );
      } finally {
        whole.dispose();
        streamed.dispose();
      }
    }
  }
});

test("stationary noise is attenuated and higher denoiser levels suppress more", () => {
  const sampleRate = 48000;
  const input = makeNoise(sampleRate * 3, 0.08, 42);
  const inputRms = rms(input, sampleRate, input.length);
  const levels = [];

  for (let level = 0; level < 4; level += 1) {
    const preprocessor = new SpeexStreamingPreprocessor(sampleRate, {
      runtime: getSpeexPreprocessorRuntime(),
      enabled: true,
      denoiserLevel: level,
    });
    try {
      const output = preprocessor.process(input);
      assert.equal(preprocessor.noiseSuppressDb, [-6, -12, -18, -24][level]);
      assert.deepEqual(
        output.subarray(preprocessor.frameSize, preprocessor.frameSize * 2),
        input.subarray(0, preprocessor.frameSize),
      );
      levels.push(rms(output, sampleRate, output.length));
    } finally {
      preprocessor.dispose();
    }
  }

  assert.ok(levels[0] < inputRms * 0.8);
  assert.ok(levels[3] < inputRms * 0.25);
  assert.ok(levels[3] < levels[0] * 0.75);
  for (let index = 1; index < levels.length; index += 1) {
    assert.ok(levels[index] <= levels[index - 1]);
  }
});

test("configuration changes rebuild or flush the stream without stale audio", () => {
  const preprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
  });
  try {
    assert.equal(preprocessor.configure({ enabled: true, denoiserLevel: 2 }), true);
    assert.equal(preprocessor.noiseSuppressDb, -18);
    assert.ok(preprocessor.process(new Float32Array(960).fill(0.2)).every(sample => sample === 0));

    const bypass = new Float32Array([0.1, -0.2]);
    assert.equal(preprocessor.configure({ enabled: false }), false);
    assert.equal(preprocessor.process(bypass), bypass);

    assert.equal(preprocessor.configure({ enabled: true, denoiserLevel: 0 }), true);
    assert.equal(preprocessor.noiseSuppressDb, -6);
    assert.ok(preprocessor.process(new Float32Array(960).fill(0.3)).every(sample => sample === 0));
    assert.deepEqual(
      preprocessor.process(new Float32Array(960).fill(-0.4)),
      new Float32Array(960).fill(0.3),
    );

    preprocessor.configure({ denoiserLevel: 3 });
    assert.equal(preprocessor.noiseSuppressDb, -24);
    assert.ok(preprocessor.process(new Float32Array(960).fill(0.1)).every(sample => sample === 0));
  } finally {
    preprocessor.dispose();
  }
});

test("flush drops partial audio while reset restores a fresh stream", () => {
  const runtime = getSpeexPreprocessorRuntime();
  const flushed = new SpeexStreamingPreprocessor(48000, {
    runtime,
    enabled: true,
    denoiserLevel: 2,
  });
  try {
    flushed.process(new Float32Array(100).fill(0.9));
    flushed.flush();
    const firstFrame = new Float32Array(960).fill(0.2);
    assert.ok(flushed.process(firstFrame).every(sample => sample === 0));
    assert.deepEqual(flushed.process(new Float32Array(960).fill(-0.1)), firstFrame);
  } finally {
    flushed.dispose();
  }

  const reset = new SpeexStreamingPreprocessor(48000, {
    runtime,
    enabled: true,
    denoiserLevel: 2,
  });
  const fresh = new SpeexStreamingPreprocessor(48000, {
    runtime,
    enabled: true,
    denoiserLevel: 2,
  });
  try {
    reset.process(makeNoise(48000, 0.1, 9));
    reset.reset();
    const input = makeNoise(960 * 4, 0.1, 17);
    assert.deepEqual(reset.process(input), fresh.process(input));
  } finally {
    reset.dispose();
    fresh.dispose();
  }
});

test("dispose releases native state and rejects later processing safely", () => {
  const preprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: true,
  });
  preprocessor.process(new Float32Array(960).fill(0.1));
  assert.equal(preprocessor.active, true);

  preprocessor.dispose();
  assert.equal(preprocessor.active, false);
  assert.equal(preprocessor.configure({ enabled: true }), false);
  assert.doesNotThrow(() => preprocessor.flush());
  assert.doesNotThrow(() => preprocessor.reset());
  assert.doesNotThrow(() => preprocessor.dispose());
  assert.throws(
    () => preprocessor.process(new Float32Array(1)),
    /has been disposed/,
  );
});

test("repeated create, configure, and dispose keeps the WASM heap stable", () => {
  const runtime = getSpeexPreprocessorRuntime();
  const heapBytes = () => runtime.module.HEAP16.buffer.byteLength;

  for (let index = 0; index < 20; index += 1) {
    const preprocessor = new SpeexStreamingPreprocessor(48000, {
      runtime,
      enabled: true,
      denoiserLevel: index % 4,
    });
    preprocessor.process(new Float32Array(960));
    preprocessor.dispose();
  }
  const baseline = heapBytes();
  for (let index = 0; index < 500; index += 1) {
    const preprocessor = new SpeexStreamingPreprocessor(48000, {
      runtime,
      enabled: true,
      agc: index % 2 === 0,
      denoiserLevel: index % 4,
    });
    preprocessor.configure({
      denoiserLevel: (index + 1) % 4,
      agc: index % 2 === 1,
    });
    preprocessor.process(new Float32Array(960));
    preprocessor.dispose();
  }
  assert.equal(heapBytes(), baseline);
});

test("failed WASM validation keeps the loader retryable", async () => {
  const isolated = await import(
    "../public/js/speex-preprocessor.js?failed-initialization-test=1"
  );
  assert.equal(isolated.isSpeexPreprocessorReady(), false);
  await assert.rejects(
    isolated.initializeSpeexPreprocessor({
      wasmBinary: new Uint8Array([0, 1, 2]),
    }),
    /WASM binary is invalid/,
  );
  assert.equal(isolated.isSpeexPreprocessorReady(), false);

  const wasmBinary = await readFile(
    new URL(
      "../public/vendor/sapphi-red-speex-preprocess-wasm/speex.wasm",
      import.meta.url,
    ),
  );
  const runtime = await isolated.initializeSpeexPreprocessor({ wasmBinary });
  assert.equal(isolated.isSpeexPreprocessorReady(), true);
  assert.equal(isolated.getSpeexPreprocessorRuntime(), runtime);
});

test("filters the known SpeexDSP VAD warning without changing capture AGC", async () => {
  const originalConsoleError = console.error;
  const captured = [];
  const mockConsoleError = (...args) => {
    captured.push(args.map(String).join(" "));
  };
  console.error = mockConsoleError;
  let preprocessor = null;
  try {
    const isolated = await import(
      "../public/js/speex-preprocessor.js?vad-warning-filter-test=1"
    );
    const wasmBinary = await readFile(
      new URL(
        "../public/vendor/sapphi-red-speex-preprocess-wasm/speex.wasm",
        import.meta.url,
      ),
    );
    const runtime = await isolated.initializeSpeexPreprocessor({ wasmBinary });
    assert.equal(console.error, mockConsoleError, "replacement must not leak");

    console.error = originalConsoleError;
    preprocessor = new isolated.SpeexStreamingPreprocessor(48000, {
      runtime,
      enabled: false,
      agc: true,
    });
    const quiet = makeSine(96000, 0.01);
    const output = preprocessor.process(quiet);
    assert.ok(rms(output, 48000) > rms(quiet, 48000) * 1.5);
    assert.deepEqual(captured, []);
  } finally {
    console.error = originalConsoleError;
    preprocessor?.dispose();
  }
});
