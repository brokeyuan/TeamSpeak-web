import assert from "node:assert/strict";
import test from "node:test";
import {
  aec3LatencySamples,
  aecSampleRate,
  aecWorkletLatencySamples,
  initializeWebRtcAec,
  isWebRtcAecReady,
  webRtcAecInternalSampleRate,
} from "../public/js/webrtc-aec.js";

const SAMPLE_RATE = 48000;
const QUANTUM = 128;
let workletImportId = 0;

function noiseBlock(length, amplitude, seed) {
  const output = new Float32Array(length);
  let state = seed >>> 0;
  for (let index = 0; index < length; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    output[index] = ((state / 4294967296) * 2 - 1) * amplitude;
  }
  return output;
}

function speechSignal(
  length,
  amplitude = 0.08,
  startSample = 0,
  sampleRate = SAMPLE_RATE,
) {
  const output = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    const time = (startSample + index) / sampleRate;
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

function rms(samples, start = 0, end = samples.length) {
  let sum = 0;
  for (let index = start; index < end; index += 1) {
    sum += samples[index] * samples[index];
  }
  return Math.sqrt(sum / Math.max(1, end - start));
}

async function loadAecWorklet(
  runtime,
  processorOptions,
  contextSampleRate = SAMPLE_RATE,
) {
  const names = ["AudioWorkletProcessor", "sampleRate", "registerProcessor"];
  const previous = new Map(
    names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]),
  );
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
  let Processor = null;
  Object.defineProperty(globalThis, "AudioWorkletProcessor", {
    configurable: true,
    writable: true,
    value: FakeAudioWorkletProcessor,
  });
  Object.defineProperty(globalThis, "sampleRate", {
    configurable: true,
    writable: true,
    value: contextSampleRate,
  });
  Object.defineProperty(globalThis, "registerProcessor", {
    configurable: true,
    writable: true,
    value(name, processor) {
      if (name === "ts-aec") Processor = processor;
    },
  });

  const moduleUrl = new URL("../public/js/aec-worklet.js", import.meta.url);
  await import(`${moduleUrl.href}?test=${++workletImportId}`);
  assert.equal(typeof Processor, "function");
  const processor = new Processor({
    processorOptions: {
      module: runtime.module,
      enabled: false,
      channels: 1,
      ...processorOptions,
    },
  });
  return {
    processor,
    messages: processor.port.messages,
    send(message) {
      processor.port.onmessage({ data: message });
    },
    process(micChannels, referenceChannels, frames = QUANTUM) {
      const mic = micChannels.map(channel => channel.subarray(0, frames));
      const reference = referenceChannels.map(channel => channel.subarray(0, frames));
      const left = new Float32Array(frames);
      const right = new Float32Array(frames);
      const running = processor.process(
        [mic, reference],
        [[left, right]],
      );
      return { running, left, right };
    },
    restore() {
      for (const name of names) {
        const descriptor = previous.get(name);
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else delete globalThis[name];
      }
    },
  };
}

test("vendored WebRTC AEC3 compiles once and reports fixed latency", async () => {
  await assert.rejects(
    initializeWebRtcAec({ wasmBinary: new Uint8Array([0, 1, 2, 3]) }),
    /WASM binary is invalid/,
  );
  assert.equal(isWebRtcAecReady(), false);

  const runtime = await initializeWebRtcAec();
  assert.ok(runtime.module instanceof WebAssembly.Module);
  assert.ok(runtime.wasmBinary.byteLength > 0);
  assert.equal(isWebRtcAecReady(), true);
  assert.equal(await initializeWebRtcAec(), runtime);
  assert.equal(aecSampleRate(48000), 48000);
  assert.equal(aecSampleRate(16000), 16000);
  assert.equal(aecSampleRate(44100), null);
  assert.equal(aec3LatencySamples(48000), 910);
  assert.equal(aec3LatencySamples(48000, { noiseSuppression: true }), 1198);
  assert.equal(aec3LatencySamples(16000), 288);
  assert.equal(aec3LatencySamples(44100), 0);
  assert.equal(webRtcAecInternalSampleRate(16000), 16000);
  assert.equal(webRtcAecInternalSampleRate(48000), 48000);
  assert.equal(webRtcAecInternalSampleRate(44100), 48000);
  assert.equal(webRtcAecInternalSampleRate(32000), 48000);
  assert.equal(webRtcAecInternalSampleRate(0), null);
  assert.equal(webRtcAecInternalSampleRate(Number.NaN), null);
  assert.equal(aecWorkletLatencySamples(48000), 910);
  assert.equal(aecWorkletLatencySamples(16000), 288);
  assert.equal(aecWorkletLatencySamples(44100), 840);
  assert.equal(aecWorkletLatencySamples(32000), 610);
  assert.equal(aecWorkletLatencySamples(96000), 1826);
});

test("AEC worklet bypass preserves stereo and downmixes a mono destination", async () => {
  const runtime = await initializeWebRtcAec();
  const harness = await loadAecWorklet(runtime, { enabled: false, channels: 2 });
  try {
    const left = new Float32Array(QUANTUM).fill(0.75);
    const right = new Float32Array(QUANTUM).fill(-0.25);
    const stereo = harness.process([left, right], [], QUANTUM);
    assert.equal(stereo.running, true);
    assert.ok(stereo.left.every(sample => sample === 0.75));
    assert.ok(stereo.right.every(sample => sample === -0.25));

    const mono = new Float32Array(QUANTUM);
    const outputMono = new Float32Array(QUANTUM);
    const outputLeft = new Float32Array(QUANTUM);
    harness.processor.process(
      [[left, right], []],
      [[outputLeft, outputMono]],
    );
    assert.ok(outputLeft.every(sample => sample === 0.75));
    assert.ok(outputMono.every(sample => sample === -0.25));

    const singleOutput = new Float32Array(QUANTUM);
    harness.processor.process(
      [[left, right], []],
      [[singleOutput]],
    );
    assert.ok(singleOutput.every(sample => Math.abs(sample - 0.25) < 1e-7));

    harness.send({ type: "dispose" });
    assert.equal(harness.processor.port.onmessage, null);
    assert.equal(harness.processor.process([[], []], [[mono]]), false);
  } finally {
    harness.restore();
  }
});

test("AEC3 worklet suppresses a synthetic mono echo and reports channel statistics", async () => {
  const runtime = await initializeWebRtcAec();
  const harness = await loadAecWorklet(runtime, { enabled: true, channels: 1 });
  try {
    const totalFrames = SAMPLE_RATE * 5;
    const input = new Float32Array(totalFrames);
    const output = new Float32Array(totalFrames);
    let seed = 0x51f15e;
    for (let offset = 0; offset < totalFrames; offset += QUANTUM) {
      const reference = noiseBlock(QUANTUM, 0.25, seed);
      seed += 97;
      const mic = new Float32Array(QUANTUM);
      for (let index = 0; index < QUANTUM; index += 1) {
        mic[index] = reference[index] * 0.4;
      }
      input.set(mic, offset);
      const rendered = harness.process([mic], [reference], QUANTUM);
      output.set(rendered.left, offset);
    }

    const latency = aec3LatencySamples(SAMPLE_RATE);
    const compareStart = SAMPLE_RATE * 3;
    const compareEnd = totalFrames - latency;
    const inputLevel = rms(input, compareStart, compareEnd);
    const outputLevel = rms(output, compareStart + latency, compareEnd + latency);
    assert.ok(inputLevel > 0.05, `expected measurable echo input, got ${inputLevel}`);
    assert.ok(
      outputLevel < inputLevel * 0.2,
      `expected at least 14 dB echo reduction, input=${inputLevel}, output=${outputLevel}`,
    );

    const statsMessages = harness.messages.filter(message => message.type === "stats");
    assert.ok(statsMessages.length > 0, "AEC worklet must report processing statistics");
    const lastStats = statsMessages.at(-1);
    assert.equal(lastStats.latencySamples, latency);
    assert.equal(lastStats.channels, 1);
    assert.equal(lastStats.channelStats.length, 1);
    assert.equal(typeof lastStats.channelStats[0].errors, "number");

    harness.send({ type: "enabled", enabled: false });
    const bypassInput = new Float32Array(QUANTUM).fill(0.125);
    const bypass = harness.process([bypassInput], [], QUANTUM);
    assert.ok(bypass.left.every(sample => Math.abs(sample - 0.125) < 1e-7));
  } finally {
    harness.restore();
  }
});

test("AEC3 worklet processes stereo channels independently", async () => {
  const runtime = await initializeWebRtcAec();
  const harness = await loadAecWorklet(runtime, { enabled: true, channels: 2 });
  try {
    const totalFrames = SAMPLE_RATE * 4;
    const inputLeft = new Float32Array(totalFrames);
    const inputRight = new Float32Array(totalFrames);
    const outputLeft = new Float32Array(totalFrames);
    const outputRight = new Float32Array(totalFrames);
    let leftSeed = 0x12345;
    let rightSeed = 0x98765;
    for (let offset = 0; offset < totalFrames; offset += QUANTUM) {
      const referenceLeft = noiseBlock(QUANTUM, 0.25, leftSeed);
      const referenceRight = noiseBlock(QUANTUM, 0.25, rightSeed);
      leftSeed += 131;
      rightSeed += 257;
      const micLeft = referenceLeft.map(sample => sample * 0.4);
      const micRight = referenceRight.map(sample => sample * 0.4);
      inputLeft.set(micLeft, offset);
      inputRight.set(micRight, offset);
      const rendered = harness.process(
        [micLeft, micRight],
        [referenceLeft, referenceRight],
        QUANTUM,
      );
      outputLeft.set(rendered.left, offset);
      outputRight.set(rendered.right, offset);
    }

    const latency = aec3LatencySamples(SAMPLE_RATE);
    const compareStart = SAMPLE_RATE * 2;
    const compareEnd = totalFrames - latency;
    for (const [label, input, output] of [
      ["left", inputLeft, outputLeft],
      ["right", inputRight, outputRight],
    ]) {
      const inputLevel = rms(input, compareStart, compareEnd);
      const outputLevel = rms(output, compareStart + latency, compareEnd + latency);
      assert.ok(
        outputLevel < inputLevel * 0.3,
        `${label} channel did not converge: input=${inputLevel}, output=${outputLevel}`,
      );
    }

    const statsMessages = harness.messages.filter(message => message.type === "stats");
    assert.ok(statsMessages.length > 0);
    assert.equal(statsMessages.at(-1).channelStats.length, 2);
    assert.equal(statsMessages.at(-1).channels, 2);
  } finally {
    harness.restore();
  }
});

test("AEC worklet bypass runs GMM VAD on the output and honours reset generations", async () => {
  const runtime = await initializeWebRtcAec();
  const harness = await loadAecWorklet(runtime, {
    enabled: false,
    channels: 1,
    vadEnabled: true,
    vadAggressiveness: 2,
    vadGeneration: 7,
  });
  try {
    assert.equal(harness.processor.vadEnabled, true);
    assert.ok(harness.processor.vadDetector);
    harness.messages.length = 0;

    const totalSamples = SAMPLE_RATE * 2;
    let seed = 101;
    for (let offset = 0; offset < totalSamples; offset += QUANTUM) {
      const noise = noiseBlock(QUANTUM, 0.03, seed++);
      const rendered = harness.process([noise], [], QUANTUM);
      if (offset === 0) {
        assert.ok(
          rendered.left.every((sample, index) => sample === noise[index]),
          "VAD-only worklet must pass the microphone through unchanged",
        );
        assert.ok(
          rendered.right.every((sample, index) => sample === noise[index]),
          "VAD-only worklet must duplicate mono bypass into both outputs",
        );
      }
    }
    const noiseMessages = harness.messages.filter(message => message.type === "vad");
    assert.ok(
      noiseMessages.length >= 150,
      `expected noise verdicts, got ${noiseMessages.length}`,
    );
    let noiseVoiced = 0;
    for (const message of noiseMessages) {
      assert.equal(message.generation, 7);
      assert.equal(message.stats.errors, 0);
      if (message.voice) noiseVoiced += 1;
    }
    assert.ok(
      noiseVoiced <= noiseMessages.length * 0.2,
      `steady noise produced ${noiseVoiced}/${noiseMessages.length} voiced frames`,
    );

    harness.send({ type: "vad-reset", generation: 8 });
    assert.equal(harness.processor.vadGeneration, 8);
    assert.equal(harness.processor.vadDetector.lastVoice, null);
    harness.messages.length = 0;

    for (let offset = 0; offset < totalSamples; offset += QUANTUM) {
      harness.process(
        [speechSignal(QUANTUM, 0.08, offset)],
        [],
        QUANTUM,
      );
    }
    const speechMessages = harness.messages.filter(message => message.type === "vad");
    assert.ok(
      speechMessages.length >= 150,
      `expected speech verdicts, got ${speechMessages.length}`,
    );
    const speechVoiced = speechMessages.filter(message => message.voice).length;
    assert.ok(
      speechVoiced >= speechMessages.length * 0.7,
      `speech-like harmonics produced only ${speechVoiced}/${speechMessages.length} voiced frames`,
    );
    assert.ok(
      speechMessages.every(message => message.generation === 8),
      "reset must stamp new verdicts with the new generation",
    );
    assert.equal(harness.processor.vadDetector.lastVoice, true);

    harness.send({ type: "vad-config", enabled: false });
    assert.equal(harness.processor.vadEnabled, false);
    assert.equal(harness.processor.vadDetector, null);
    harness.messages.length = 0;
    for (let offset = 0; offset < SAMPLE_RATE * 0.2; offset += QUANTUM) {
      harness.process([speechSignal(QUANTUM, 0.08, offset)], [], QUANTUM);
    }
    assert.equal(
      harness.messages.filter(message => message.type === "vad").length,
      0,
      "disabled VAD must stop posting verdicts",
    );

    harness.send({ type: "vad-config", enabled: true, aggressiveness: 9, generation: 9 });
    assert.equal(harness.processor.vadEnabled, true);
    assert.equal(harness.processor.vadAggressiveness, 3);
    assert.equal(harness.processor.vadGeneration, 9);
    assert.ok(harness.processor.vadDetector);

    harness.send({
      type: "reset",
      enabled: false,
      channels: 1,
      vadEnabled: true,
      vadGeneration: 12,
    });
    assert.equal(harness.processor.vadGeneration, 12);
    assert.ok(harness.processor.vadDetector);

    harness.send({ type: "dispose" });
    assert.equal(harness.processor.vadDetector, null);
    assert.equal(harness.processor.disposed, true);
    assert.equal(harness.processor.port.onmessage, null);
  } finally {
    harness.restore();
  }
});

test("AEC worklet VAD classifies the mono downmix of stereo output", async () => {
  const runtime = await initializeWebRtcAec();
  const harness = await loadAecWorklet(runtime, {
    enabled: false,
    channels: 2,
    vadEnabled: true,
    vadGeneration: 3,
  });
  try {
    assert.equal(harness.processor.vadEnabled, true);
    harness.messages.length = 0;
    const totalSamples = SAMPLE_RATE * 2;
    for (let offset = 0; offset < totalSamples; offset += QUANTUM) {
      const speech = speechSignal(QUANTUM, 0.08, offset);
      const inverted = speech.map(sample => -sample);
      const rendered = harness.process([speech, inverted], [], QUANTUM);
      if (offset === 0) {
        assert.ok(rendered.left.every((sample, index) => sample === speech[index]));
        assert.ok(rendered.right.every((sample, index) => sample === -speech[index]));
      }
    }
    const cancelledChannels = harness.messages.filter(message => message.type === "vad");
    assert.ok(
      cancelledChannels.length >= 150,
      `expected stereo verdicts, got ${cancelledChannels.length}`,
    );
    const cancelledVoiced = cancelledChannels.filter(message => message.voice).length;
    assert.ok(
      cancelledVoiced <= cancelledChannels.length * 0.2,
      `opposite stereo channels should cancel in the downmix, got ${cancelledVoiced}/${cancelledChannels.length} voiced`,
    );

    harness.send({ type: "vad-reset", generation: 4 });
    harness.messages.length = 0;
    for (let offset = 0; offset < totalSamples; offset += QUANTUM) {
      const speech = speechSignal(QUANTUM, 0.08, offset);
      harness.process([speech, speech], [], QUANTUM);
    }
    const identicalChannels = harness.messages.filter(message => message.type === "vad");
    assert.ok(identicalChannels.length >= 150);
    const voiced = identicalChannels.filter(message => message.voice).length;
    assert.ok(
      voiced >= identicalChannels.length * 0.7,
      `identical stereo speech should remain voiced after downmix, got ${voiced}/${identicalChannels.length}`,
    );
    assert.ok(identicalChannels.every(message => message.generation === 4));
  } finally {
    harness.restore();
  }
});

test("AEC3 worklet runs GMM VAD alongside echo cancellation on one node", async () => {
  const runtime = await initializeWebRtcAec();
  const harness = await loadAecWorklet(runtime, {
    enabled: true,
    channels: 1,
    vadEnabled: true,
    vadAggressiveness: 2,
    vadGeneration: 5,
  });
  try {
    assert.equal(harness.processor.cancellers.length, 1);
    assert.ok(harness.processor.vadDetector);
    harness.messages.length = 0;
    const totalSamples = SAMPLE_RATE * 2;
    for (let offset = 0; offset < totalSamples; offset += QUANTUM) {
      harness.process(
        [speechSignal(QUANTUM, 0.08, offset)],
        [new Float32Array(QUANTUM)],
        QUANTUM,
      );
    }
    const vadMessages = harness.messages.filter(message => message.type === "vad");
    const statsMessages = harness.messages.filter(message => message.type === "stats");
    assert.ok(
      vadMessages.length >= 150,
      `expected VAD verdicts alongside AEC, got ${vadMessages.length}`,
    );
    assert.ok(
      vadMessages.filter(message => message.voice).length >= vadMessages.length * 0.7,
      "speech must remain voiced on the AEC-cleaned output",
    );
    assert.ok(statsMessages.length > 0, "AEC statistics must continue on the shared node");
    assert.equal(statsMessages.at(-1).channels, 1);
    assert.ok(vadMessages.every(message => message.generation === 5));
  } finally {
    harness.restore();
  }
});

test("AEC3 worklet resamples non-48 kHz contexts and suppresses synthetic echo", async () => {
  const runtime = await initializeWebRtcAec();
  for (const contextRate of [44100, 32000]) {
    const harness = await loadAecWorklet(runtime, {
      enabled: true,
      channels: 1,
      vadEnabled: true,
      vadGeneration: 9,
    }, contextRate);
    try {
      assert.equal(harness.processor.resampledAec, true);
      assert.equal(harness.processor.aecInternalRate, 48000);
      assert.equal(harness.processor._micResamplers.length, 1);
      assert.equal(harness.processor._refResamplers.length, 1);
      assert.equal(harness.processor._outResamplers.length, 1);

      const totalFrames = Math.floor((contextRate * 5) / QUANTUM) * QUANTUM;
      const input = new Float32Array(totalFrames);
      const output = new Float32Array(totalFrames);
      let seed = 0x51f15e;
      for (let offset = 0; offset < totalFrames; offset += QUANTUM) {
        const reference = noiseBlock(QUANTUM, 0.25, seed);
        seed += 97;
        const mic = new Float32Array(QUANTUM);
        for (let index = 0; index < QUANTUM; index += 1) {
          mic[index] = reference[index] * 0.4;
        }
        input.set(mic, offset);
        const rendered = harness.process([mic], [reference], QUANTUM);
        output.set(rendered.left, offset);
      }

      const latency = aecWorkletLatencySamples(contextRate);
      const compareStart = contextRate * 2;
      const inputLevel = rms(input, compareStart, totalFrames - latency);
      const outputLevel = rms(output, compareStart + latency, totalFrames);
      assert.ok(
        inputLevel > 0.05,
        `${contextRate} Hz expected measurable echo input, got ${inputLevel}`,
      );
      assert.ok(
        outputLevel < inputLevel * 0.25,
        `${contextRate} Hz echo was not suppressed enough: input=${inputLevel}, output=${outputLevel}`,
      );

      const statsMessages = harness.messages.filter(message => message.type === "stats");
      assert.ok(statsMessages.length > 0);
      const lastStats = statsMessages.at(-1);
      assert.equal(lastStats.latencySamples, latency);
      assert.equal(lastStats.channels, 1);
      assert.equal(lastStats.stats.errors, 0);
      assert.equal(lastStats.stats.referenceShort, 0);
      assert.equal(lastStats.stats.referenceDropped, 0);

      const vadMessages = harness.messages.filter(message => message.type === "vad");
      assert.ok(vadMessages.length >= 150);
      assert.ok(vadMessages.every(message => message.generation === 9));

      harness.send({ type: "reset", enabled: true, channels: 1 });
      assert.equal(harness.processor.latencySamples, latency);
      assert.equal(harness.processor.cancellers.length, 1);
      assert.equal(harness.processor._micResamplers.length, 1);

      harness.send({ type: "enabled", enabled: false });
      assert.equal(harness.processor.latencySamples, 0);
      const bypassInput = new Float32Array(QUANTUM).fill(0.125);
      const bypass = harness.process([bypassInput], [], QUANTUM);
      assert.ok(bypass.left.every(sample => Math.abs(sample - 0.125) < 1e-7));
    } finally {
      harness.restore();
    }
  }
});

test("AEC3 worklet resamples stereo echo independently at 44.1 kHz", async () => {
  const runtime = await initializeWebRtcAec();
  const contextRate = 44100;
  const harness = await loadAecWorklet(runtime, {
    enabled: true,
    channels: 2,
  }, contextRate);
  try {
    assert.equal(harness.processor._micResamplers.length, 2);
    assert.equal(harness.processor._refResamplers.length, 2);
    assert.equal(harness.processor._outResamplers.length, 2);

    const totalFrames = Math.floor((contextRate * 4) / QUANTUM) * QUANTUM;
    const inputLeft = new Float32Array(totalFrames);
    const inputRight = new Float32Array(totalFrames);
    const outputLeft = new Float32Array(totalFrames);
    const outputRight = new Float32Array(totalFrames);
    let leftSeed = 0x12345;
    let rightSeed = 0x98765;
    for (let offset = 0; offset < totalFrames; offset += QUANTUM) {
      const referenceLeft = noiseBlock(QUANTUM, 0.25, leftSeed);
      const referenceRight = noiseBlock(QUANTUM, 0.25, rightSeed);
      leftSeed += 131;
      rightSeed += 257;
      const micLeft = referenceLeft.map(sample => sample * 0.4);
      const micRight = referenceRight.map(sample => sample * 0.4);
      inputLeft.set(micLeft, offset);
      inputRight.set(micRight, offset);
      const rendered = harness.process(
        [micLeft, micRight],
        [referenceLeft, referenceRight],
        QUANTUM,
      );
      outputLeft.set(rendered.left, offset);
      outputRight.set(rendered.right, offset);
    }

    const latency = aecWorkletLatencySamples(contextRate);
    const compareStart = contextRate * 2;
    for (const [label, input, output] of [
      ["left", inputLeft, outputLeft],
      ["right", inputRight, outputRight],
    ]) {
      const inputLevel = rms(input, compareStart, totalFrames - latency);
      const outputLevel = rms(output, compareStart + latency, totalFrames);
      assert.ok(
        outputLevel < inputLevel * 0.35,
        `${label} channel did not converge at ${contextRate} Hz: input=${inputLevel}, output=${outputLevel}`,
      );
    }

    const statsMessages = harness.messages.filter(message => message.type === "stats");
    assert.ok(statsMessages.length > 0);
    assert.equal(statsMessages.at(-1).latencySamples, latency);
    assert.equal(statsMessages.at(-1).channels, 2);
    assert.equal(statsMessages.at(-1).channelStats.length, 2);

    harness.send({ type: "channels", channels: 1 });
    assert.equal(harness.processor.cancellers.length, 1);
    assert.equal(harness.processor._micResamplers.length, 1);
    assert.equal(harness.processor.latencySamples, latency);
    harness.send({ type: "dispose" });
    assert.equal(harness.processor.cancellers.length, 0);
    assert.equal(harness.processor._micResamplers.length, 0);
    assert.equal(harness.processor.vadDetector, null);
  } finally {
    harness.restore();
  }
});

test("AEC worklet resamples GMM VAD capture and preserves 100 ms warm-up", async () => {
  const runtime = await initializeWebRtcAec();
  for (const contextRate of [44100, 32000, 16000]) {
    const harness = await loadAecWorklet(runtime, {
      enabled: false,
      channels: 1,
      vadEnabled: true,
      vadGeneration: 17,
    }, contextRate);
    try {
      assert.ok(harness.processor._vadInputResampler);
      harness.messages.length = 0;
      let firstNoiseVerdictFrame = null;
      const noiseFrames = contextRate * 2;
      let seed = 101;
      for (let offset = 0; offset < noiseFrames; offset += QUANTUM) {
        const before = harness.messages.length;
        const noise = noiseBlock(QUANTUM, 0.03, seed++);
        const rendered = harness.process([noise], [], QUANTUM);
        assert.ok(rendered.left.every((sample, index) => sample === noise[index]));
        assert.ok(rendered.right.every((sample, index) => sample === noise[index]));
        if (
          firstNoiseVerdictFrame === null &&
          harness.messages.slice(before).some(message => message.type === "vad")
        ) {
          firstNoiseVerdictFrame = offset + QUANTUM;
        }
      }
      assert.ok(
        firstNoiseVerdictFrame >= Math.floor(contextRate * 0.095) &&
          firstNoiseVerdictFrame <= Math.ceil(contextRate * 0.12),
        `unexpected first noise verdict at ${firstNoiseVerdictFrame} frames`,
      );
      const noiseMessages = harness.messages.filter(message => message.type === "vad");
      assert.ok(noiseMessages.length >= 150);
      assert.ok(
        noiseMessages.filter(message => message.voice).length <= noiseMessages.length * 0.2,
      );
      assert.ok(noiseMessages.every(message =>
        message.generation === 17 && message.stats.errors === 0
      ));

      harness.send({ type: "vad-reset", generation: 18 });
      harness.messages.length = 0;
      let firstSpeechVerdictFrame = null;
      const speechFrames = contextRate * 2;
      for (let offset = 0; offset < speechFrames; offset += QUANTUM) {
        const before = harness.messages.length;
        harness.process(
          [speechSignal(QUANTUM, 0.08, offset, contextRate)],
          [],
          QUANTUM,
        );
        if (
          firstSpeechVerdictFrame === null &&
          harness.messages.slice(before).some(message => message.type === "vad")
        ) {
          firstSpeechVerdictFrame = offset + QUANTUM;
        }
      }
      assert.ok(
        firstSpeechVerdictFrame >= Math.floor(contextRate * 0.095) &&
          firstSpeechVerdictFrame <= Math.ceil(contextRate * 0.12),
        `unexpected first speech verdict at ${firstSpeechVerdictFrame} frames`,
      );
      const speechMessages = harness.messages.filter(message => message.type === "vad");
      assert.ok(speechMessages.length >= 150);
      assert.ok(
        speechMessages.filter(message => message.voice).length >= speechMessages.length * 0.7,
      );
      assert.ok(speechMessages.every(message => message.generation === 18));
    } finally {
      harness.restore();
    }
  }
});
