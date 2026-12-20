import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { AudioEngine, StreamBuffer } from "../public/js/audio.js";
import {
  ComfortNoiseGenerator,
  comfortNoiseGain,
} from "../public/js/pink-noise.js";

const SAMPLE_RATE = 48000;
const PREBUFFER_SAMPLES = 2880;
const NATIVE_PINK_NOISE_VECTORS = [
  [
    -2031, -3, -6128, -6937, -1400, 1665, -583, -693,
    -166, 3062, -2651, 4102, 2032, 1242, 5230, 2696,
  ],
  [
    -447, 499, -2443, -3236, 1016, -3933, 680, -257,
    -1776, -5881, -3103, -8691, -10364, -4215, -6402, -4060,
  ],
];
const workletSource = readFileSync(
  new URL("../public/js/audio-worklet.js", import.meta.url),
  "utf8",
);
const pinkNoiseSource = readFileSync(
  new URL("../public/js/pink-noise.js", import.meta.url),
  "utf8",
);
const bundledWorkletSource = `${pinkNoiseSource.replace(/\bexport\s+/g, "")}\n${workletSource.replace(
  /^import\s*\{[\s\S]*?\}\s*from\s*"\.\/pink-noise\.js";\s*/m,
  "",
)}`;

function assertClose(actual, expected, tolerance = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

function loadPlaybackProcessor() {
  let PlaybackProcessor = null;
  class FakeAudioWorkletProcessor {
    constructor() {
      this.port = {
        messages: [],
        onmessage: null,
        postMessage(message) {
          this.messages.push(message);
        },
      };
    }
  }
  const context = vm.createContext({
    AudioWorkletProcessor: FakeAudioWorkletProcessor,
    Math,
    sampleRate: SAMPLE_RATE,
    currentFrame: 0,
    registerProcessor(name, processor) {
      if (name === "ts-playback") PlaybackProcessor = processor;
    },
  });
  vm.runInContext(bundledWorkletSource, context, { filename: "audio-worklet.js" });
  assert.equal(typeof PlaybackProcessor, "function");
  const processor = new PlaybackProcessor();
  return {
    processor,
    send(message) {
      processor.port.onmessage({ data: message });
    },
  };
}

function loadCaptureProcessor() {
  let CaptureProcessor = null;
  class FakeAudioWorkletProcessor {
    constructor() {
      this.port = {
        messages: [],
        onmessage: null,
        postMessage(message) {
          this.messages.push(message);
        },
      };
    }
  }
  const context = vm.createContext({
    AudioWorkletProcessor: FakeAudioWorkletProcessor,
    sampleRate: SAMPLE_RATE,
    currentFrame: 0,
    registerProcessor(name, processor) {
      if (name === "ts-capture") CaptureProcessor = processor;
    },
  });
  vm.runInContext(bundledWorkletSource, context, { filename: "audio-worklet.js" });
  assert.equal(typeof CaptureProcessor, "function");
  const processor = new CaptureProcessor();
  return {
    processor,
    messages: processor.port.messages,
    setCurrentFrame(frame) {
      context.currentFrame = frame;
    },
    send(message) {
      processor.port.onmessage({ data: message });
    },
    process(channels, frame = 0) {
      context.currentFrame = frame;
      return processor.process([channels], [[new Float32Array(channels[0]?.length ?? 128)]]);
    },
  };
}

function render(harness, streamId, sampleValue, settings = {}) {
  const samples = new Float32Array(PREBUFFER_SAMPLES).fill(sampleValue);
  harness.send({ type: "push", streamId, samples, ...settings });
  const output = new Float32Array(PREBUFFER_SAMPLES);
  harness.processor.process([], [[output]]);
  return output;
}

function fakeFallbackEnvironment({
  worklet = false,
  workletConnectError = null,
} = {}) {
  const previousWindow = globalThis.window;
  const previousAudioWorkletNode = globalThis.AudioWorkletNode;
  const workletNodes = [];
  class FakeAudioContext {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = SAMPLE_RATE;
      this.state = "running";
      this.destination = {};
      if (worklet) this.audioWorklet = { addModule: async () => {} };
    }

    createGain() {
      return {
        gain: { value: 1, setTargetAtTime() {} },
        connect() { return this; },
        disconnect() {},
      };
    }

    createDynamicsCompressor() {
      const parameter = { setTargetAtTime() {} };
      return {
        threshold: parameter,
        knee: parameter,
        ratio: parameter,
        attack: parameter,
        release: parameter,
        connect() { return this; },
        disconnect() {},
      };
    }

    createScriptProcessor() {
      return {
        onaudioprocess: null,
        connect() { return this; },
        disconnect() {},
      };
    }

    async close() {}
  }
  globalThis.window = { AudioContext: FakeAudioContext };
  if (worklet) {
    globalThis.AudioWorkletNode = class FakeAudioWorkletNode {
      constructor(_context, name, options = {}) {
        this.name = name;
        this.options = options;
        this.port = {
          messages: [],
          onmessage: null,
          postMessage(message) {
            this.messages.push(message);
          },
        };
        workletNodes.push(this);
      }

      connect() {
        if (workletConnectError) throw workletConnectError;
        return this;
      }
      disconnect() {}
    };
  } else {
    delete globalThis.AudioWorkletNode;
  }
  return {
    workletNodes,
    restore() {
      globalThis.window = previousWindow;
      if (previousAudioWorkletNode === undefined) delete globalThis.AudioWorkletNode;
      else globalThis.AudioWorkletNode = previousAudioWorkletNode;
    },
  };
}

test("stored output processing reaches the playback worklet when output initializes", async () => {
  const environment = fakeFallbackEnvironment({ worklet: true });
  try {
    const engine = new AudioEngine();
    engine.setOutputProcessing({ comfortNoise: true, comfortNoiseLevel: -42 });

    assert.equal(await engine.initOutput(), true);

    const playback = environment.workletNodes.find(node => node.name === "ts-playback");
    assert.ok(playback);
    assert.deepEqual(playback.options.outputChannelCount, [2]);
    assert.equal(engine._comfortNoise, true);
    assert.equal(engine._comfortNoiseLevel, -42);
    assert.deepEqual(
      playback.port.messages.find(message => message.type === "processing"),
      { type: "processing", comfortNoise: true, comfortNoiseLevel: -42 },
    );
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("playback initialization falls back when the worklet node cannot connect", async () => {
  const environment = fakeFallbackEnvironment({
    worklet: true,
    workletConnectError: new Error("worklet connect failed"),
  });
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initOutput(), true);
    assert.equal(engine._playNode, null);
    assert.ok(engine._playProc);

    for (let i = 0; i < 3; i += 1) {
      engine.play(1, new Float32Array(960).fill(0.25));
    }
    assert.equal(engine._playQueue.length, 0);

    const output = new Float32Array(PREBUFFER_SAMPLES);
    engine._playProc.onaudioprocess({
      outputBuffer: {
        numberOfChannels: 1,
        getChannelData: () => output,
      },
      playbackTime: 0,
    });
    assertClose(output[0], 0.25);
    assertClose(output.at(-1), 0.25);
    engine.dispose();
  } finally {
    console.warn = originalWarn;
    environment.restore();
  }
});

test("comfort noise generator matches native pink-noise vectors and state", () => {
  const generator = new ComfortNoiseGenerator();
  assert.deepEqual(
    Array.from(generator.generateBatch()),
    NATIVE_PINK_NOISE_VECTORS[0],
  );
  assert.deepEqual(generator.state(), {
    lfsr: 0xfbf54c53,
    inc: 0x2cc,
    dec: 0xecc,
    accu: 0,
    pncnt: 1,
  });
  assert.deepEqual(
    Array.from(generator.generateBatch()),
    NATIVE_PINK_NOISE_VECTORS[1],
  );
  assert.deepEqual(generator.state(), {
    lfsr: 0xd253cba5,
    inc: 0x14c,
    dec: 0x8cc,
    accu: -6144,
    pncnt: 2,
  });
  assert.equal(comfortNoiseGain(0), 1);
  assert.equal(comfortNoiseGain(-200), 0);
  assertClose(comfortNoiseGain(-30), 0.031622775, 1e-7);
});

test("worklet and fallback interleave native pink noise across stereo silence", () => {
  const firstBatch = NATIVE_PINK_NOISE_VECTORS[0];
  const harness = loadPlaybackProcessor();
  harness.send({ type: "processing", comfortNoise: true, comfortNoiseLevel: 0 });
  const workletLeft = new Float32Array(8);
  const workletRight = new Float32Array(8);
  harness.processor.process([], [[workletLeft, workletRight]]);

  const mixer = new StreamBuffer(SAMPLE_RATE);
  const fallbackLeft = new Float32Array(8);
  const fallbackRight = new Float32Array(8);
  mixer.mix([fallbackLeft, fallbackRight], null, 0, {
    comfortNoise: true,
    comfortNoiseLevel: 0,
  });

  for (let frame = 0; frame < 8; frame += 1) {
    assertClose(workletLeft[frame], firstBatch[frame * 2] / 32768, 0);
    assertClose(workletRight[frame], firstBatch[frame * 2 + 1] / 32768, 0);
    assert.equal(fallbackLeft[frame], workletLeft[frame]);
    assert.equal(fallbackRight[frame], workletRight[frame]);
  }
});

test("comfort noise advances only while the entire interleaved output is silent", () => {
  const firstBatch = NATIVE_PINK_NOISE_VECTORS[0];
  const secondBatch = NATIVE_PINK_NOISE_VECTORS[1];
  const harness = loadPlaybackProcessor();
  harness.send({ type: "processing", comfortNoise: true, comfortNoiseLevel: 0 });

  const leadingSilence = new Float32Array(4);
  harness.processor.process([], [[leadingSilence]]);
  for (let frame = 0; frame < 4; frame += 1) {
    assertClose(leadingSilence[frame], firstBatch[frame] / 32768, 0);
  }

  harness.send({ type: "push", streamId: 1, samples: new Float32Array(2880).fill(0.25) });
  const speech = new Float32Array(2880);
  harness.processor.process([], [[speech]]);
  assertClose(speech[0], 0.25);
  assertClose(speech.at(-1), 0.25);

  const resumedSilence = new Float32Array(4);
  harness.processor.process([], [[resumedSilence]]);
  for (let frame = 0; frame < 4; frame += 1) {
    assertClose(resumedSilence[frame], firstBatch[frame + 4] / 32768, 0);
  }

  harness.send({
    type: "push",
    streamId: 2,
    samples: new Float32Array(2880).fill(0),
  });
  const zeroSpeech = new Float32Array(16);
  harness.processor.process([], [[zeroSpeech]]);
  for (let frame = 0; frame < 16; frame += 1) {
    const expected = frame < 8 ? firstBatch[frame + 8] : secondBatch[frame - 8];
    assertClose(zeroSpeech[frame], expected / 32768, 0);
  }

  harness.send({ type: "remove", streamId: 2 });
  const stereoRightOnly = new Float32Array(2880 * 2);
  for (let frame = 0; frame < 2880; frame += 1) {
    stereoRightOnly[frame * 2 + 1] = 0.25;
  }
  harness.send({
    type: "push",
    streamId: 3,
    channels: 2,
    samples: stereoRightOnly,
  });
  const stereoLeft = new Float32Array(8);
  const stereoRight = new Float32Array(8);
  harness.processor.process([], [[stereoLeft, stereoRight]]);
  assert.deepEqual(stereoLeft, new Float32Array(8));
  assertClose(stereoRight[0], 0.25);
});

test("worklet and fallback keep multi-stream all-zero comfort noise at full level", () => {
  const scale = comfortNoiseGain(-30);
  const expected = sample => Math.trunc(Math.fround(sample * scale)) / 32768;
  const streamIds = [1, 2, 3];

  const harness = loadPlaybackProcessor();
  harness.send({
    type: "processing",
    comfortNoise: true,
    comfortNoiseLevel: -30,
  });
  for (const streamId of streamIds) {
    harness.send({
      type: "push",
      streamId,
      samples: new Float32Array(PREBUFFER_SAMPLES),
    });
  }
  const workletLeft = new Float32Array(16);
  const workletRight = new Float32Array(16);
  harness.processor.process([], [[workletLeft, workletRight]]);

  const mixer = new StreamBuffer(SAMPLE_RATE);
  for (const streamId of streamIds) {
    mixer.push(streamId, new Float32Array(PREBUFFER_SAMPLES));
  }
  const fallbackLeft = new Float32Array(16);
  const fallbackRight = new Float32Array(16);
  mixer.mix([fallbackLeft, fallbackRight], null, 0, {
    comfortNoise: true,
    comfortNoiseLevel: -30,
  });

  for (let frame = 0; frame < 16; frame += 1) {
    const batch = NATIVE_PINK_NOISE_VECTORS[frame < 8 ? 0 : 1];
    const batchOffset = (frame % 8) * 2;
    assertClose(workletLeft[frame], expected(batch[batchOffset]), 0);
    assertClose(workletRight[frame], expected(batch[batchOffset + 1]), 0);
    assert.equal(fallbackLeft[frame], workletLeft[frame]);
    assert.equal(fallbackRight[frame], workletRight[frame]);
  }
});

test("worklet and fallback comfort noise only fill silence and report the same output level", async () => {
  const harness = loadPlaybackProcessor();
  harness.send({
    type: "processing",
    comfortNoise: true,
    comfortNoiseLevel: -30,
  });

  const workletSilence = new Float32Array(PREBUFFER_SAMPLES);
  harness.processor.process([], [[workletSilence]]);

  const environment = fakeFallbackEnvironment();
  try {
    const engine = new AudioEngine();
    engine.setOutputProcessing({ comfortNoise: true, comfortNoiseLevel: -30 });
    assert.equal(await engine.initOutput(), true);

    const fallbackSilence = new Float32Array(PREBUFFER_SAMPLES);
    engine._playProc.onaudioprocess({
      outputBuffer: { getChannelData: () => fallbackSilence },
      playbackTime: 0,
    });

    let peak = 0;
    for (let i = 0; i < PREBUFFER_SAMPLES; i++) {
      assertClose(fallbackSilence[i], workletSilence[i], 0);
      peak = Math.max(peak, Math.abs(fallbackSilence[i]));
    }
    assert.ok(peak > 0);
    assertClose(engine.outLevel, Math.min(1, peak * 4), 1e-7);

    const workletSpeech = render(harness, 1, 0.25);
    for (let i = 0; i < 3; i++) {
      engine.play(1, new Float32Array(960).fill(0.25));
    }
    const fallbackSpeech = new Float32Array(PREBUFFER_SAMPLES);
    engine._playProc.onaudioprocess({
      outputBuffer: { getChannelData: () => fallbackSpeech },
      playbackTime: 0.02,
    });
    for (let i = 0; i < PREBUFFER_SAMPLES; i++) {
      assertClose(fallbackSpeech[i], workletSpeech[i], 1e-7);
      assertClose(fallbackSpeech[i], 0.25, 1e-7);
    }
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("empty priority speakers leave playback unattenuated by default and after an update", () => {
  const harness = loadPlaybackProcessor();
  assertClose(render(harness, 9, 0.25)[0], 0.25);
  harness.send({ type: "priority", speakers: [], attenuation: 1 });
  assertClose(render(harness, 9, 0.25)[0], 0.25);
});

test("priority speakers bypass attenuation while ordinary streams receive it once", () => {
  const harness = loadPlaybackProcessor();
  harness.send({
    type: "priority",
    speakers: [7, "8"],
    attenuation: 0.125,
  });

  assertClose(render(harness, 7, 0.4)[0], 0.4);
  assertClose(render(harness, "8", 0.4)[0], 0.4);
  assertClose(render(harness, 9, 0.4)[0], 0.05);
});

test("priority attenuation multiplies member volume, honors mute, and restores when speakers stop", () => {
  const harness = loadPlaybackProcessor();
  const attenuation = 10 ** (-18 / 20);
  harness.send({ type: "priority", speakers: [1], attenuation });

  assertClose(render(harness, 2, 0.4, { volume: 0.5, muted: false })[0], 0.2 * attenuation);
  assert.equal(render(harness, 3, 0.4, { volume: 2, muted: true })[0], 0);
  assertClose(render(harness, 1, 0.4, { volume: 0.5, muted: false })[0], 0.2);

  harness.send({ type: "priority", speakers: [], attenuation: 1 });
  // Use a fresh one-shot stream so the earlier drained stream can keep its
  // adaptive rebuffer target without affecting this attenuation check.
  assertClose(render(harness, 4, 0.4, { volume: 0.5, muted: false })[0], 0.2);
});

test("clear resets transient priority speakers and attenuation", () => {
  const harness = loadPlaybackProcessor();
  harness.send({ type: "priority", speakers: [1], attenuation: 0.25 });
  harness.send({ type: "clear" });

  assert.equal(harness.processor.prioritySpeakers.size, 0);
  assert.equal(harness.processor.attenuation, 1);
  assertClose(render(harness, 2, 0.4)[0], 0.4);
});

test("client recording receives unscaled PCM while playback is attenuated", () => {
  const harness = loadPlaybackProcessor();
  harness.send({ type: "recording", id: 41 });
  harness.send({ type: "priority", speakers: [1], attenuation: 0.25 });

  const output = render(harness, 2, 0.8, { volume: 0.5, muted: false });

  assertClose(output[0], 0.1);
  const recorded = harness.processor.port.messages.find(
    message => message.type === "recordedClient",
  );
  assert.ok(recorded);
  assert.equal(recorded.streamId, 2);
  assert.equal(recorded.samples.length, PREBUFFER_SAMPLES);
  assertClose(recorded.samples[0], 0.8);
});

test("playback worklet and fallback mixer preserve stereo Music and duplicate mono Voice", () => {
  const harness = loadPlaybackProcessor();
  const mixer = new StreamBuffer(SAMPLE_RATE);
  const stereo = new Float32Array(PREBUFFER_SAMPLES * 2);
  for (let frame = 0; frame < PREBUFFER_SAMPLES; frame += 1) {
    stereo[frame * 2] = 0.4;
    stereo[frame * 2 + 1] = -0.2;
  }

  harness.send({ type: "push", streamId: 51, samples: stereo, channels: 2 });
  mixer.push(51, stereo.slice(), {}, 2);
  const workletLeft = new Float32Array(PREBUFFER_SAMPLES);
  const workletRight = new Float32Array(PREBUFFER_SAMPLES);
  const fallbackLeft = new Float32Array(PREBUFFER_SAMPLES);
  const fallbackRight = new Float32Array(PREBUFFER_SAMPLES);
  harness.processor.process([], [[workletLeft, workletRight]]);
  mixer.mix([fallbackLeft, fallbackRight]);
  assertClose(workletLeft[0], 0.4);
  assertClose(workletLeft.at(-1), 0.4);
  assertClose(workletRight[0], -0.2);
  assertClose(workletRight.at(-1), -0.2);
  assert.deepEqual(workletLeft, fallbackLeft);
  assert.deepEqual(workletRight, fallbackRight);

  const mono = render(harness, 52, 0.25);
  const fallbackMono = new Float32Array(PREBUFFER_SAMPLES);
  mixer.push(52, new Float32Array(PREBUFFER_SAMPLES).fill(0.25));
  mixer.mix(fallbackMono);
  assertClose(mono[0], 0.25);
  assert.deepEqual(mono, fallbackMono);

  const monoOutput = new Float32Array(PREBUFFER_SAMPLES);
  harness.send({ type: "push", streamId: 53, samples: stereo.slice(), channels: 2 });
  harness.processor.process([], [[monoOutput]]);
  assertClose(monoOutput[0], 0.1);
  assertClose(monoOutput.at(-1), 0.1);
});

test("per-client recording downmixes stereo Music to mono without changing duration", () => {
  const harness = loadPlaybackProcessor();
  harness.send({ type: "recording", id: 42 });
  const stereo = new Float32Array(PREBUFFER_SAMPLES * 2);
  for (let frame = 0; frame < PREBUFFER_SAMPLES; frame += 1) {
    stereo[frame * 2] = 0.8;
    stereo[frame * 2 + 1] = 0.2;
  }
  harness.send({ type: "push", streamId: 61, samples: stereo, channels: 2 });
  const left = new Float32Array(PREBUFFER_SAMPLES);
  const right = new Float32Array(PREBUFFER_SAMPLES);
  harness.processor.process([], [[left, right]]);

  const recorded = harness.processor.port.messages.find(
    message => message.type === "recordedClient",
  );
  assert.ok(recorded);
  assert.equal(recorded.samples.length, PREBUFFER_SAMPLES);
  assertClose(recorded.samples[0], 0.5);
  assertClose(recorded.samples.at(-1), 0.5);

  const mixer = new StreamBuffer(SAMPLE_RATE);
  let fallbackRecorded = null;
  mixer.push(61, stereo.slice(), {}, 2);
  mixer.mix(
    [new Float32Array(PREBUFFER_SAMPLES), new Float32Array(PREBUFFER_SAMPLES)],
    {
      recordClients: true,
      client(_streamId, samples, _settings, startFrame) {
        fallbackRecorded = { samples, startFrame };
      },
    },
    1000,
  );
  assert.ok(fallbackRecorded);
  assert.equal(fallbackRecorded.samples.length, PREBUFFER_SAMPLES);
  assert.equal(fallbackRecorded.startFrame, 1000);
  assertClose(fallbackRecorded.samples[0], 0.5);
});

test("playback channel layout changes discard queued audio from the previous codec", () => {
  const harness = loadPlaybackProcessor();
  const mixer = new StreamBuffer(SAMPLE_RATE);
  const mono = new Float32Array(PREBUFFER_SAMPLES).fill(0.75);
  const stereo = new Float32Array(PREBUFFER_SAMPLES * 2);
  for (let frame = 0; frame < PREBUFFER_SAMPLES; frame += 1) {
    stereo[frame * 2] = 0.4;
    stereo[frame * 2 + 1] = -0.2;
  }

  harness.send({ type: "push", streamId: 71, samples: mono });
  mixer.push(71, mono.slice());
  harness.send({ type: "push", streamId: 71, samples: stereo, channels: 2 });
  mixer.push(71, stereo.slice(), {}, 2);
  assert.equal(harness.processor.streams.get(71).channels, 2);
  assert.equal(harness.processor.streams.get(71).buffered, PREBUFFER_SAMPLES);
  assert.equal(mixer.streams.get(71).channels, 2);
  assert.equal(mixer.streams.get(71).buffered, PREBUFFER_SAMPLES);

  const left = new Float32Array(PREBUFFER_SAMPLES);
  const right = new Float32Array(PREBUFFER_SAMPLES);
  harness.processor.process([], [[left, right]]);
  assertClose(left[0], 0.4);
  assertClose(right[0], -0.2);
});

test("worklet and fallback mixer produce identical priority attenuation output", async () => {
  const attenuation = 10 ** (-18 / 20);
  const harness = loadPlaybackProcessor();
  harness.send({ type: "priority", speakers: [1], attenuation });

  const environment = fakeFallbackEnvironment();
  try {
    const engine = new AudioEngine();
    engine.setPrioritySpeakerAttenuation([1], -18);
    assert.equal(await engine.initOutput(), true);
    const cases = [
      { streamId: 1, value: 0.5, settings: {} },
      { streamId: 2, value: 0.4, settings: { volume: 0.5 } },
      { streamId: 3, value: 0.3, settings: { muted: true } },
    ];
    for (const entry of cases) {
      const workletOutput = render(harness, entry.streamId, entry.value, entry.settings);
      if (entry.settings.volume !== undefined) {
        engine.setStreamVolume(entry.streamId, entry.settings.volume);
      }
      if (entry.settings.muted !== undefined) {
        engine.setStreamMuted(entry.streamId, entry.settings.muted);
      }
      for (let i = 0; i < 3; i++) {
        engine.play(entry.streamId, new Float32Array(960).fill(entry.value));
      }
      const fallbackOutput = new Float32Array(PREBUFFER_SAMPLES);
      engine._fallbackMixer.mix(fallbackOutput);
      assertClose(fallbackOutput[0], workletOutput[0]);
      assertClose(fallbackOutput.at(-1), workletOutput.at(-1));
    }
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("packet loss boosts adaptive jitter depth by 20ms, caps at 140ms, and resumes after re-enable", () => {
  const harness = loadPlaybackProcessor();
  const streamId = 11;
  const chunk = () => new Float32Array(960).fill(0.1);
  harness.send({ type: "push", streamId, samples: chunk() });
  const stream = harness.processor.streams.get(streamId);
  assert.equal(stream.target, 2880);

  harness.send({ type: "packetLoss", streamId });
  assert.equal(stream.target, 3840);
  for (let i = 0; i < 10; i++) harness.send({ type: "packetLoss", streamId });
  assert.equal(stream.target, 6720);

  for (let i = 0; i < 14; i++) {
    harness.send({ type: "push", streamId, samples: chunk() });
  }
  harness.processor.process([], [[new Float32Array(128)]]);
  assert.equal(stream.target, 6240);

  harness.send({ type: "resilience", adaptiveJitterDepth: false });
  assert.equal(harness.processor.adaptiveJitterDepth, false);
  assert.equal(stream.target, 2880);
  harness.processor.process([], [[new Float32Array(128)]]);
  assert.equal(stream.target, 2880);

  harness.send({ type: "packetLoss", streamId });
  assert.equal(stream.target, 2880);
  assert.equal(harness.processor.pendingLossBoosts.size, 0);

  harness.send({ type: "resilience", adaptiveJitterDepth: true });
  harness.send({ type: "packetLoss", streamId });
  assert.equal(stream.target, 3840);
  harness.processor.process([], [[new Float32Array(128)]]);
  assert.equal(stream.target, 3360);
});

test("pending loss boosts apply when a stream is created, stay bounded, and clear on remove or clear", () => {
  const harness = loadPlaybackProcessor();
  const chunk = () => new Float32Array(960).fill(0.1);
  harness.send({ type: "packetLoss", streamId: 21 });
  harness.send({ type: "packetLoss", streamId: 21 });
  assert.equal(harness.processor.streams.has(21), false);
  assert.equal(harness.processor.pendingLossBoosts.get(21), 1920);

  harness.send({ type: "push", streamId: 21, samples: chunk() });
  assert.equal(harness.processor.streams.get(21).target, 4800);
  assert.equal(harness.processor.pendingLossBoosts.has(21), false);

  for (let i = 0; i < 8; i++) harness.send({ type: "packetLoss", streamId: 22 });
  assert.equal(harness.processor.pendingLossBoosts.get(22), 3840);
  harness.send({ type: "push", streamId: 22, samples: chunk() });
  assert.equal(harness.processor.streams.get(22).target, 6720);

  harness.send({ type: "packetLoss", streamId: 23 });
  harness.send({ type: "remove", streamId: 23 });
  assert.equal(harness.processor.pendingLossBoosts.has(23), false);

  harness.send({ type: "packetLoss", streamId: 24 });
  harness.send({ type: "clear" });
  assert.equal(harness.processor.streams.size, 0);
  assert.equal(harness.processor.pendingLossBoosts.size, 0);

  for (let i = 0; i < 300; i++) {
    harness.send({ type: "packetLoss", streamId: 1000 + i });
  }
  assert.ok(harness.processor.pendingLossBoosts.size <= 256);
  assert.equal(harness.processor.pendingLossBoosts.has(1000), false);
  assert.equal(harness.processor.pendingLossBoosts.has(1299), true);
});

test("worklet and fallback mixer keep adaptive jitter depth and packet loss boosts in sync", async () => {
  const harness = loadPlaybackProcessor();
  const environment = fakeFallbackEnvironment();
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initOutput(), true);
    const mixer = engine._fallbackMixer;
    const streamId = 5;
    const chunk = () => new Float32Array(960).fill(0.25);

    harness.send({ type: "packetLoss", streamId });
    engine.noteVoicePacketLoss(streamId);
    harness.send({ type: "push", streamId, samples: chunk() });
    engine.play(streamId, chunk());
    assert.equal(harness.processor.streams.get(streamId).target, 3840);
    assert.equal(mixer.streams.get(streamId).target, 3840);

    for (let i = 0; i < 13; i++) {
      harness.send({ type: "push", streamId, samples: chunk() });
      engine.play(streamId, chunk());
    }
    harness.send({ type: "packetLoss", streamId });
    engine.noteVoicePacketLoss(streamId);
    assert.equal(harness.processor.streams.get(streamId).target, 4800);
    assert.equal(mixer.streams.get(streamId).target, 4800);

    harness.processor.process([], [[new Float32Array(128)]]);
    mixer.mix(new Float32Array(128));
    assert.equal(harness.processor.streams.get(streamId).target, 4320);
    assert.equal(mixer.streams.get(streamId).target, 4320);

    harness.send({ type: "resilience", adaptiveJitterDepth: false });
    engine.setAdaptiveJitterDepth(false);
    assert.equal(harness.processor.streams.get(streamId).target, 2880);
    assert.equal(mixer.streams.get(streamId).target, 2880);

    harness.processor.process([], [[new Float32Array(128)]]);
    mixer.mix(new Float32Array(128));
    assert.equal(harness.processor.streams.get(streamId).target, 2880);
    assert.equal(mixer.streams.get(streamId).target, 2880);

    harness.send({ type: "resilience", adaptiveJitterDepth: true });
    engine.setAdaptiveJitterDepth(true);
    harness.send({ type: "packetLoss", streamId });
    engine.noteVoicePacketLoss(streamId);
    assert.equal(harness.processor.streams.get(streamId).target, 3840);
    assert.equal(mixer.streams.get(streamId).target, 3840);
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("pending speech below prebuffer expires after quiet and cannot prefix the next utterance", () => {
  const harness = loadPlaybackProcessor();
  const mixer = new StreamBuffer(SAMPLE_RATE);
  const quantum = 128;
  const shortSamples = 1920;
  const frameSamples = 960;

  harness.send({ type: "push", streamId: 31, samples: new Float32Array(shortSamples).fill(0.25) });
  mixer.push(31, new Float32Array(shortSamples).fill(0.25));
  for (let rendered = 0; rendered < 200 * quantum; rendered += quantum) {
    harness.processor.process([], [[new Float32Array(quantum)]]);
    mixer.mix(new Float32Array(quantum));
  }
  assert.equal(harness.processor.streams.has(31), true);
  assert.equal(mixer.streams.has(31), true);

  harness.send({ type: "push", streamId: 31, samples: new Float32Array(frameSamples).fill(0.25) });
  mixer.push(31, new Float32Array(frameSamples).fill(0.25));
  const resumed = new Float32Array(PREBUFFER_SAMPLES);
  const fallbackResumed = new Float32Array(PREBUFFER_SAMPLES);
  harness.processor.process([], [[resumed]]);
  mixer.mix(fallbackResumed);
  assertClose(resumed[0], 0.25);
  assertClose(resumed.at(-1), 0.25);
  assertClose(fallbackResumed[0], 0.25);
  assertClose(fallbackResumed.at(-1), 0.25);

  const staleId = 32;
  harness.send({ type: "push", streamId: staleId, samples: new Float32Array(shortSamples).fill(0.75) });
  mixer.push(staleId, new Float32Array(shortSamples).fill(0.75));
  for (let rendered = 0; rendered < 225 * quantum; rendered += quantum) {
    harness.processor.process([], [[new Float32Array(quantum)]]);
    mixer.mix(new Float32Array(quantum));
  }
  assert.equal(harness.processor.streams.has(staleId), false);
  assert.equal(mixer.streams.has(staleId), false);

  for (let index = 0; index < 3; index++) {
    harness.send({ type: "push", streamId: staleId, samples: new Float32Array(frameSamples).fill(0.5) });
    mixer.push(staleId, new Float32Array(frameSamples).fill(0.5));
  }
  const next = new Float32Array(PREBUFFER_SAMPLES);
  const fallbackNext = new Float32Array(PREBUFFER_SAMPLES);
  harness.processor.process([], [[next]]);
  mixer.mix(fallbackNext);
  assertClose(next[0], 0.5);
  assertClose(next.at(-1), 0.5);
  assertClose(fallbackNext[0], 0.5);
  assertClose(fallbackNext.at(-1), 0.5);
});

test("adaptive jitter depth decays during stable speech, shortens queued audio, and crossfades the splice", () => {
  const harness = loadPlaybackProcessor();
  const mixer = new StreamBuffer(SAMPLE_RATE);
  const streamId = 41;
  const rampFrame = start => Float32Array.from(
    { length: 960 },
    (_, index) => (start + index) / 1_000_000,
  );
  const initial = Array.from({ length: 5 }, (_, index) => rampFrame(index * 960));

  harness.send({ type: "packetLoss", streamId });
  mixer.notePacketLoss(streamId);
  for (const frame of initial) {
    harness.send({ type: "push", streamId, samples: frame });
    mixer.push(streamId, frame.slice());
  }

  const workletOutputs = [];
  const mixerOutputs = [];
  let played = 0;
  let nextFeedAt = 960;
  let nextInput = 4800;
  for (let step = 0; step < 200; step += 1) {
    while (played >= nextFeedAt) {
      const frame = rampFrame(nextInput);
      const mirroredFrame = rampFrame(nextInput);
      harness.send({ type: "push", streamId, samples: frame });
      mixer.push(streamId, mirroredFrame);
      nextInput += 960;
      nextFeedAt += 960;
    }
    const workletOutput = new Float32Array(128);
    const mixerOutput = new Float32Array(128);
    harness.processor.process([], [[workletOutput]]);
    mixer.mix(mixerOutput);
    workletOutputs.push(workletOutput);
    mixerOutputs.push(mixerOutput);
    played += workletOutput.length;
  }

  const workletStream = harness.processor.streams.get(streamId);
  const mixerStream = mixer.streams.get(streamId);
  assert.equal(workletStream.target, 2880);
  assert.equal(mixerStream.target, 2880);
  assert.ok(workletStream.buffered >= 2880);
  assert.ok(workletStream.buffered < 3840);
  assert.equal(workletStream.buffered, mixerStream.buffered);

  let previous = 0;
  let maxDelta = 0;
  for (let step = 0; step < workletOutputs.length; step += 1) {
    const workletOutput = workletOutputs[step];
    const mixerOutput = mixerOutputs[step];
    for (let index = 0; index < workletOutput.length; index += 1) {
      assertClose(workletOutput[index], mixerOutput[index], 1e-7);
      maxDelta = Math.max(maxDelta, Math.abs(workletOutput[index] - previous));
      previous = workletOutput[index];
    }
  }
  assert.ok(maxDelta < 1e-5, `expected a smooth crossfade, observed sample delta ${maxDelta}`);
  assertClose(previous, 26_559 / 1_000_000, 2e-6);
});

test("adaptive jitter decay never trims buffered audio below the reduced target", () => {
  const harness = loadPlaybackProcessor();
  const mixer = new StreamBuffer(SAMPLE_RATE);
  const streamId = 42;
  const quantum = 128;
  harness.send({ type: "packetLoss", streamId });
  mixer.notePacketLoss(streamId);
  for (let index = 0; index < 4; index += 1) {
    harness.send({ type: "push", streamId, samples: new Float32Array(960) });
    mixer.push(streamId, new Float32Array(960));
  }

  for (let step = 0; step < 150; step += 1) {
    const workletStream = harness.processor.streams.get(streamId);
    if (workletStream.buffered < 2_880) {
      harness.send({ type: "push", streamId, samples: new Float32Array(960) });
      mixer.push(streamId, new Float32Array(960));
    }
    harness.processor.process([], [[new Float32Array(quantum)]]);
    mixer.mix(new Float32Array(quantum));
  }

  const workletStream = harness.processor.streams.get(streamId);
  const mixerStream = mixer.streams.get(streamId);
  assert.equal(workletStream.target, 2_880);
  assert.equal(mixerStream.target, 2_880);
  assert.equal(workletStream.buffered, 2_880);
  assert.equal(mixerStream.buffered, 2_880);
});

test("adaptive jitter depth survives a full underrun until the stream goes quiet", () => {
  const harness = loadPlaybackProcessor();
  const mixer = new StreamBuffer(SAMPLE_RATE);
  const streamId = 43;
  const frame = value => new Float32Array(960).fill(value);
  const render = () => {
    const workletOutput = new Float32Array(960);
    const fallbackOutput = new Float32Array(960);
    harness.processor.process([], [[workletOutput]]);
    mixer.mix(fallbackOutput);
    return { workletOutput, fallbackOutput };
  };

  harness.send({ type: "packetLoss", streamId });
  mixer.notePacketLoss(streamId);
  for (let index = 0; index < 4; index += 1) {
    harness.send({ type: "push", streamId, samples: frame(0.25) });
    mixer.push(streamId, frame(0.25));
  }
  for (let index = 0; index < 5; index += 1) render();

  let workletStream = harness.processor.streams.get(streamId);
  let mixerStream = mixer.streams.get(streamId);
  assert.ok(workletStream);
  assert.ok(mixerStream);
  assert.equal(workletStream.started, false);
  assert.equal(mixerStream.started, false);
  assert.equal(workletStream.target, 4_800);
  assert.equal(mixerStream.target, 4_800);
  assert.equal(workletStream.buffered, 0);
  assert.equal(mixerStream.buffered, 0);

  harness.send({ type: "push", streamId, samples: frame(0.25) });
  mixer.push(streamId, frame(0.25));
  render();
  assert.equal(harness.processor.streams.get(streamId).started, false);
  assert.equal(mixer.streams.get(streamId).started, false);
  assert.equal(harness.processor.streams.get(streamId).buffered, 960);
  assert.equal(mixer.streams.get(streamId).buffered, 960);

  for (let index = 0; index < 4; index += 1) {
    harness.send({ type: "push", streamId, samples: frame(0.25) });
    mixer.push(streamId, frame(0.25));
  }
  const resumed = render();
  assertClose(resumed.workletOutput[0], 0.25);
  assertClose(resumed.fallbackOutput[0], 0.25);
  workletStream = harness.processor.streams.get(streamId);
  mixerStream = mixer.streams.get(streamId);
  assert.equal(workletStream.started, true);
  assert.equal(mixerStream.started, true);
  assert.equal(workletStream.target, 4_800);
  assert.equal(mixerStream.target, 4_800);

  for (let index = 0; index < 5; index += 1) render();
  for (let index = 0; index < 29; index += 1) render();
  assert.equal(harness.processor.streams.has(streamId), true);
  assert.equal(mixer.streams.has(streamId), true);
  render();
  assert.equal(harness.processor.streams.has(streamId), false);
  assert.equal(mixer.streams.has(streamId), false);
});

test("capture worklet emits Voice mono frames and downmixes stereo input", () => {
  const harness = loadCaptureProcessor();
  for (let block = 0; block < 8; block += 1) {
    const left = new Float32Array(128).fill(0.8);
    const right = new Float32Array(128).fill(0.2);
    harness.process([left, right], block * 128);
  }

  assert.equal(harness.messages.length, 1);
  const message = harness.messages[0];
  assert.equal(message.type, "mic");
  assert.equal(message.channels, 1);
  assert.equal(message.samples.length, 960);
  assert.equal(message.startTime, 0);
  assert.ok(message.samples.every(sample => Math.abs(sample - 0.5) < 1e-7));
});

test("capture worklet preserves independent Music stereo channels", () => {
  const harness = loadCaptureProcessor();
  harness.send({ type: "channels", channels: 2 });
  for (let block = 0; block < 8; block += 1) {
    const left = new Float32Array(128);
    const right = new Float32Array(128);
    for (let index = 0; index < 128; index += 1) {
      const frame = block * 128 + index;
      left[index] = (frame + 1) / 10_000;
      right[index] = -(frame + 1) / 20_000;
    }
    harness.process([left, right], block * 128);
  }

  assert.equal(harness.messages.length, 1);
  const message = harness.messages[0];
  assert.equal(message.channels, 2);
  assert.equal(message.samples.length, 1_920);
  for (const frame of [0, 1, 511, 959]) {
    assertClose(message.samples[frame * 2], (frame + 1) / 10_000, 1e-7);
    assertClose(message.samples[frame * 2 + 1], -(frame + 1) / 20_000, 1e-7);
  }
});

test("capture worklet duplicates a mono device into Music stereo", () => {
  const harness = loadCaptureProcessor();
  harness.send({ type: "channels", channels: 2 });
  for (let block = 0; block < 8; block += 1) {
    const mono = new Float32Array(128);
    for (let index = 0; index < 128; index += 1) {
      mono[index] = (block * 128 + index + 1) / 2_000;
    }
    harness.process([mono], block * 128);
  }

  assert.equal(harness.messages.length, 1);
  const { samples } = harness.messages[0];
  assert.equal(samples.length, 1_920);
  for (const frame of [0, 479, 959]) {
    assertClose(samples[frame * 2], (frame + 1) / 2_000, 1e-7);
    assertClose(samples[frame * 2 + 1], (frame + 1) / 2_000, 1e-7);
  }
});

test("capture worklet drops partial frames when switching between mono and stereo", () => {
  const harness = loadCaptureProcessor();
  for (let block = 0; block < 4; block += 1) {
    harness.process([new Float32Array(128).fill(0.9)], block * 128);
  }
  assert.equal(harness.messages.length, 0);

  harness.send({ type: "channels", channels: 2 });
  for (let block = 0; block < 8; block += 1) {
    const left = new Float32Array(128).fill(0.25);
    const right = new Float32Array(128).fill(-0.25);
    harness.process([left, right], block * 128);
  }
  assert.equal(harness.messages.length, 1);
  const stereo = harness.messages[0];
  assert.equal(stereo.channels, 2);
  assert.equal(stereo.samples.length, 1_920);
  assert.ok(stereo.samples.every((sample, index) =>
    Math.abs(sample - (index % 2 === 0 ? 0.25 : -0.25)) < 1e-7
  ));

  harness.send({ type: "channels", channels: 1 });
  for (let block = 0; block < 8; block += 1) {
    harness.process([new Float32Array(128).fill(0.4)], 2_048 + block * 128);
  }
  assert.equal(harness.messages.length, 2);
  const mono = harness.messages[1];
  assert.equal(mono.channels, 1);
  assert.equal(mono.samples.length, 960);
  assert.ok(mono.samples.every(sample => Math.abs(sample - 0.4) < 1e-7));
});

test("capture worklet compensates fixed AEC3 latency in emitted frame timestamps", () => {
  const harness = loadCaptureProcessor();
  harness.send({ type: "latency", samples: 910 });
  for (let block = 0; block < 8; block += 1) {
    harness.process([new Float32Array(128).fill(0.2)], block * 128);
  }

  assert.equal(harness.messages.length, 1);
  assert.equal(harness.messages[0].startTime, -910 / SAMPLE_RATE);
});

test("capture worklet reset discards partial input and keeps latency compensation aligned", () => {
  const harness = loadCaptureProcessor();
  harness.send({ type: "latency", samples: 910 });
  for (let block = 0; block < 4; block += 1) {
    harness.process([new Float32Array(128).fill(0.9)], block * 128);
  }
  assert.equal(harness.messages.length, 0);

  harness.send({ type: "reset" });
  for (let block = 0; block < 8; block += 1) {
    harness.process([new Float32Array(128).fill(0.3)], 1024 + block * 128);
  }

  assert.equal(harness.messages.length, 1);
  assert.equal(harness.messages[0].startTime, (1024 - 910) / SAMPLE_RATE);
  assert.ok(harness.messages[0].samples.every(sample => Math.abs(sample - 0.3) < 1e-7));
});
