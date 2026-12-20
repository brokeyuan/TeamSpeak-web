import assert from "node:assert/strict";
import test from "node:test";
import { BrowserOpusCodec } from "../public/js/opus.js";
import {
  AudioEngine,
  ReliableAudioClientStateSync,
  StreamingResampler,
} from "../public/js/audio.js";
import { initializeSpeexResampler } from "../public/js/speex-resampler.js";
import {
  getSpeexPreprocessorRuntime,
  initializeSpeexPreprocessor,
  SpeexStreamingPreprocessor,
} from "../public/js/speex-preprocessor.js";

const events = [];
globalThis.window = {
  dispatchEvent(event) {
    events.push(event);
    return true;
  },
};
globalThis.CustomEvent ??= class CustomEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};

await initializeSpeexResampler();
await initializeSpeexPreprocessor();

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolveValue, rejectValue) => {
    resolve = resolveValue;
    reject = rejectValue;
  });
  return { promise, resolve, reject };
}

function mediaStream(deviceId, controls = {}) {
  const track = Object.assign(new EventTarget(), {
    stopped: false,
    readyState: controls.readyState ?? "live",
    applyConstraintsCalls: [],
    stop() {
      this.stopped = true;
    },
    async applyConstraints(constraints) {
      this.applyConstraintsCalls.push({ ...constraints });
      if (controls.applyError) throw controls.applyError;
    },
    getSettings() {
      return {
        deviceId,
        echoCancellation: controls.echoCancellation ?? false,
      };
    },
  });
  const stream = {
    track,
    getTracks: () => [track],
    getAudioTracks: () => [track],
  };
  return stream;
}

function engineWithContext(options) {
  const engine = new AudioEngine(options);
  engine.ctx = {
    currentTime: 0,
    sampleRate: 48000,
    state: "running",
    createMediaStreamSource() {
      return {
        connect() {},
        disconnect() {},
      };
    },
    createGain() {
      return {
        gain: { value: 1 },
        connect() { return this; },
        disconnect() {},
      };
    },
    createScriptProcessor(_bufferSize, _inputChannels, outputChannels = 1) {
      return {
        outputChannels,
        onaudioprocess: null,
        connect() { return this; },
        disconnect() {},
      };
    },
    setSinkId: async () => {},
    close: async () => {},
  };
  engine._captureNode = {};
  engine._micProc = null;
  return engine;
}

function fakeOutputEnvironment({
  worklet = false,
  failAecWorklet = false,
  sampleRate = 48000,
  setSinkId = null,
} = {}) {
  const previousWindow = globalThis.window;
  const previousAudioWorkletNode = globalThis.AudioWorkletNode;
  const workletNodes = [];
  const gainNodes = [];
  const contexts = [];
  class FakeAudioContext {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = sampleRate;
      this.state = "running";
      this.destination = {};
      contexts.push(this);
      if (setSinkId) this.setSinkId = (...args) => setSinkId(this, ...args);
      if (worklet) {
        this.audioWorklet = {
          addModule: async url => {
            if (failAecWorklet && String(url).includes("aec-worklet")) {
              throw new Error("AEC worklet unavailable");
            }
          },
        };
      }
    }

    createGain() {
      const node = {
        connections: [],
        disconnected: false,
        gain: { value: 1, setTargetAtTime() {} },
        connect(destination, output = 0, input = 0) {
          this.connections.push({ destination, input, output });
          return this;
        },
        disconnect() {
          this.disconnected = true;
        },
      };
      gainNodes.push(node);
      return node;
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

    createScriptProcessor(_bufferSize, _inputChannels, outputChannels = 1) {
      return {
        outputChannels,
        onaudioprocess: null,
        connect() { return this; },
        disconnect() {},
      };
    }

    createMediaStreamSource() {
      return {
        connections: [],
        disconnected: false,
        connect(destination, output = 0, input = 0) {
          this.connections.push({ destination, input, output });
          return this;
        },
        disconnect() {
          this.disconnected = true;
        },
      };
    }

    async close() {}
  }
  globalThis.window = { ...previousWindow, AudioContext: FakeAudioContext };
  if (worklet) {
    globalThis.AudioWorkletNode = class FakeAudioWorkletNode {
      constructor(_context, name, options = {}) {
        this.name = name;
        this.options = options;
        this.connections = [];
        this.disconnected = false;
        this.port = {
          messages: [],
          onmessage: null,
          postMessage: message => this.port.messages.push(message),
        };
        workletNodes.push(this);
      }

      connect(destination, output = 0, input = 0) {
        this.connections.push({ destination, input, output });
        return this;
      }

      disconnect() {
        this.disconnected = true;
      }
    };
  } else {
    delete globalThis.AudioWorkletNode;
  }
  return {
    workletNodes,
    gainNodes,
    contexts,
    restore() {
      globalThis.window = previousWindow;
      if (previousAudioWorkletNode === undefined) delete globalThis.AudioWorkletNode;
      else globalThis.AudioWorkletNode = previousAudioWorkletNode;
    },
  };
}

function setMediaDevices(getUserMedia) {
  const mediaDevices = { getUserMedia };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { mediaDevices },
  });
}

const tick = () => new Promise(resolve => setImmediate(resolve));

function makeNoise(length, amplitude = 0.08, seed = 123456789) {
  const output = new Float32Array(length);
  let state = seed >>> 0;
  for (let index = 0; index < length; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    output[index] = ((state / 4294967296) * 2 - 1) * amplitude;
  }
  return output;
}

function fakeVadDetector(verdicts = []) {
  const queue = [...verdicts];
  let lastVoice = null;
  const calls = {
    process: 0,
    reset: 0,
    dispose: 0,
    channels: [],
  };
  return {
    calls,
    process(_samples, channels) {
      calls.process += 1;
      calls.channels.push(channels);
      const verdict = queue.length ? queue.shift() : lastVoice;
      if (typeof verdict === "boolean") lastVoice = verdict;
      return {
        voice: typeof verdict === "boolean" ? verdict : lastVoice,
        verdictUpdated: typeof verdict === "boolean",
        stats: { voice: lastVoice, errors: 0 },
      };
    },
    reset() {
      calls.reset += 1;
      lastVoice = null;
    },
    dispose() {
      calls.dispose += 1;
    },
  };
}

function rms(samples, start = 0, end = samples.length) {
  let sum = 0;
  for (let index = start; index < end; index += 1) {
    sum += samples[index] * samples[index];
  }
  return Math.sqrt(sum / Math.max(1, end - start));
}

test("a denied initial microphone can recover on the same engine after reselecting input", async () => {
  let calls = 0;
  setMediaDevices(async () => {
    calls += 1;
    if (calls === 1) throw new Error("permission denied");
    return mediaStream("recovered");
  });
  const engine = engineWithContext();
  engine._captureNode = null;
  engine._micProc = null;
  engine._workletsReady = false;

  assert.equal(await engine.setCaptureDevice("recovered"), false);
  assert.match(engine.micError.message, /permission denied/);
  assert.ok(engine._micProc, "the reusable capture pipeline must survive a denied initial request");
  assert.equal(await engine.setCaptureDevice("recovered"), true);

  assert.equal(calls, 2);
  assert.equal(engine.micAvailable, true);
  assert.equal(engine.micError, null);
  assert.equal(engine.captureDeviceId, "recovered");
});

test("capture switching ignores a stale request and commits the newest stream", async () => {
  const first = deferred();
  const second = deferred();
  setMediaDevices(constraints =>
    constraints.audio.deviceId.exact === "first" ? first.promise : second.promise
  );
  const engine = engineWithContext();

  const firstResult = engine.setCaptureDevice("first");
  await tick();
  const secondResult = engine.setCaptureDevice("second");
  const firstStream = mediaStream("first");
  const secondStream = mediaStream("second");
  first.resolve(firstStream);
  assert.equal(await firstResult, false);
  await tick();
  second.resolve(secondStream);
  assert.equal(await secondResult, true);

  assert.equal(firstStream.track.stopped, true);
  assert.equal(secondStream.track.stopped, false);
  assert.equal(engine.captureDeviceId, "second");
  assert.equal(engine._stream, secondStream);
  assert.equal(engine.micAvailable, true);
});

test("a stale capture rejection cannot clear the newest successful microphone", async () => {
  const first = deferred();
  const second = deferred();
  setMediaDevices(constraints =>
    constraints.audio.deviceId.exact === "first" ? first.promise : second.promise
  );
  const engine = engineWithContext();

  const firstResult = engine.setCaptureDevice("first");
  await tick();
  const secondResult = engine.setCaptureDevice("second");
  first.reject(new Error("old device failed"));
  assert.equal(await firstResult, false);
  await tick();
  second.resolve(mediaStream("second"));
  assert.equal(await secondResult, true);

  assert.equal(engine.captureDeviceId, "second");
  assert.equal(engine.micAvailable, true);
  assert.equal(engine.micError, null);
});

test("a failed new capture keeps the old stream, device and availability", async () => {
  setMediaDevices(async () => {
    throw new Error("new device unavailable");
  });
  const engine = engineWithContext();
  const oldStream = mediaStream("old");
  const oldSource = {
    connect() {},
    disconnect() {},
  };
  engine._stream = oldStream;
  engine._micSource = oldSource;
  engine.captureDeviceId = "old";
  engine._appliedCaptureDeviceId = "old";
  engine.micAvailable = true;

  assert.equal(await engine.setCaptureDevice("new"), false);

  assert.equal(engine._stream, oldStream);
  assert.equal(engine._micSource, oldSource);
  assert.equal(engine.captureDeviceId, "old");
  assert.equal(engine._appliedCaptureDeviceId, "old");
  assert.equal(engine.micAvailable, true);
  assert.match(engine.micError.message, /new device unavailable/);
});

test("capture retries the same device after the previous stream was unavailable", async () => {
  let calls = 0;
  setMediaDevices(async () => {
    calls += 1;
    return mediaStream("device");
  });
  const engine = engineWithContext();
  engine.captureDeviceId = "device";
  engine._appliedCaptureDeviceId = "device";
  engine.micAvailable = false;

  assert.equal(await engine.setCaptureDevice("device"), true);

  assert.equal(calls, 1);
  assert.equal(engine.micAvailable, true);
});

test("capture coalesces duplicate requests and only the active track can signal loss", async () => {
  let losses = 0;
  const engine = engineWithContext({ onCaptureEnded: () => losses++ });
  const opened = [];
  setMediaDevices(async () => {
    const stream = mediaStream("mic");
    opened.push(stream);
    return stream;
  });
  assert.deepEqual(await Promise.all([engine.setCaptureDevice(), engine.setCaptureDevice()]), [true, true]);
  assert.equal(opened.length, 1);
  opened[0].track.readyState = "ended";
  assert.equal(await engine.setCaptureDevice(), true);
  assert.equal(opened.length, 2);
  opened[0].track.dispatchEvent(new Event("ended"));
  assert.equal(losses, 0);
  opened[1].track.dispatchEvent(new Event("ended"));
  assert.equal(losses, 1);
  assert.equal(engine.getClientStateAvailability().inputHardware, false);
  assert.equal(opened[1].track.stopped, true);
});

test("missing output silences both playback paths without blocking microphone recovery", async () => {
  const engine = engineWithContext();
  engine._outputInitPromise = Promise.resolve(false);
  setMediaDevices(async () => mediaStream("mic"));
  const levels = {};
  const gain = name => ({ gain: { setTargetAtTime: value => { levels[name] = value; } } });
  engine._masterGain = gain("voice");
  engine._audioTestPlaybackGain = gain("test");
  engine.markPlaybackDeviceUnavailable();
  engine.setOutputVolume(0.75);
  assert.equal(await engine.initCapture(), true);
  assert.deepEqual(levels, { voice: 0, test: 0 });
  assert.equal(await engine.setPlaybackDevice(), true);
  assert.deepEqual(levels, { voice: 0.75, test: 0.75 });
  engine.markPlaybackDeviceUnavailable();
  engine.setOutputVolume(0);
  assert.equal(await engine.setPlaybackDevice(), true);
  assert.deepEqual(levels, { voice: 0, test: 0 });
});

test("playback switching serializes out-of-order requests and leaves the latest sink", async () => {
  const firstSink = deferred();
  const secondSink = deferred();
  const applied = [];
  const engine = engineWithContext();
  engine.ctx.setSinkId = async deviceId => {
    applied.push(deviceId);
    if (deviceId === "first") await firstSink.promise;
    else await secondSink.promise;
  };

  const firstResult = engine.setPlaybackDevice("first");
  await tick();
  const secondResult = engine.setPlaybackDevice("second");
  firstSink.resolve();
  assert.equal(await firstResult, false);
  await tick();
  secondSink.resolve();
  assert.equal(await secondResult, true);

  assert.deepEqual(applied, ["first", "second"]);
  assert.equal(engine._playbackDeviceId, "second");
  assert.equal(engine._appliedPlaybackDeviceId, "second");
  assert.equal(engine._playbackDeviceAvailable, true);
});

test("output initialization serializes with a playback switch and leaves the latest sink", async () => {
  const firstSink = deferred();
  const secondSink = deferred();
  const applied = [];
  const environment = fakeOutputEnvironment({
    setSinkId: async (_context, deviceId) => {
      applied.push(deviceId);
      if (deviceId === "first") await firstSink.promise;
      else await secondSink.promise;
    },
  });
  try {
    const engine = new AudioEngine();
    engine.vadEnabled = false;
    assert.equal(await engine.setPlaybackDevice("first"), true);
    const initialized = engine.initOutput();
    for (let attempt = 0; attempt < 20 && applied.length === 0; attempt += 1) await tick();
    assert.deepEqual(applied, ["first"]);

    const switched = engine.setPlaybackDevice("second");
    await tick();
    assert.deepEqual(applied, ["first"]);

    firstSink.reject(new Error("first sink unavailable"));
    assert.equal(await initialized, false);
    for (let attempt = 0; attempt < 20 && applied.length < 2; attempt += 1) await tick();
    assert.deepEqual(applied, ["first", "second"]);

    secondSink.resolve();
    assert.equal(await switched, true);
    assert.equal(engine._playbackDeviceId, "second");
    assert.equal(engine._appliedPlaybackDeviceId, "second");
    assert.equal(engine._playbackDeviceAvailable, true);
  } finally {
    environment.restore();
  }
});

test("a failed playback switch preserves the applied sink", async () => {
  let calls = 0;
  const engine = engineWithContext();
  engine.ctx.setSinkId = async deviceId => {
    calls += 1;
    if (deviceId === "new") throw new Error("sink unavailable");
  };
  engine._playbackDeviceId = "old";
  engine._appliedPlaybackDeviceId = "old";
  engine._playbackDeviceAvailable = true;

  assert.equal(await engine.setPlaybackDevice("new"), false);

  assert.equal(calls, 1);
  assert.equal(engine._playbackDeviceId, "old");
  assert.equal(engine._appliedPlaybackDeviceId, "old");
  assert.equal(engine._playbackDeviceAvailable, false);
  assert.equal(engine.getClientStateAvailability().outputHardware, false);
});

test("client state availability follows live input hardware and the output context", () => {
  const engine = engineWithContext();
  engine.micAvailable = true;
  engine._stream = mediaStream("mic");
  engine._playbackDeviceAvailable = true;

  assert.deepEqual(engine.getClientStateAvailability(), {
    inputHardware: true,
    outputHardware: true,
  });

  engine._stream.track.readyState = "ended";
  engine.ctx.state = "closed";
  assert.deepEqual(engine.getClientStateAvailability(), {
    inputHardware: false,
    outputHardware: false,
  });
});

test("a normal output context remains available when setSinkId is unsupported", async () => {
  const engine = engineWithContext();
  delete engine.ctx.setSinkId;
  engine._playbackDeviceAvailable = false;

  assert.equal(await engine.setPlaybackDevice("speaker"), false);
  assert.equal(engine.getClientStateAvailability().outputHardware, true);

  engine.markPlaybackDeviceUnavailable();
  assert.equal(engine.getClientStateAvailability().outputHardware, false);
});

test("echo cancellation reports the browser's actual track state", async () => {
  const engine = engineWithContext();
  engine._stream = mediaStream("mic", { echoCancellation: false });

  assert.equal(await engine.setOutputProcessing({ echoCancellation: true }), false);
  const status = engine.getCaptureProcessingStatus();

  assert.equal(status.echoCancellation, false);
  assert.equal(status.echoCancellationSupported, false);
  const statusEvent = events.at(-1);
  assert.equal(statusEvent.type, "tsweb:audio-processing-status");
  assert.equal(statusEvent.detail.echoCancellation, false);
});

test("playback DSP changes do not reconfigure the active microphone constraint", async () => {
  const engine = engineWithContext();
  engine._stream = mediaStream("mic");

  await engine.setOutputProcessing({ echoCancellation: true });
  assert.equal(engine._stream.track.applyConstraintsCalls.length, 1);

  await engine.setOutputProcessing({
    automaticGainControl: false,
    echoReductionLevel: -12,
    comfortNoise: true,
    comfortNoiseLevel: -42,
    adaptiveJitterDepth: false,
  });
  assert.equal(engine._stream.track.applyConstraintsCalls.length, 1);

  await engine.setOutputProcessing({ echoCancellation: false });
  assert.equal(engine._stream.track.applyConstraintsCalls.length, 2);
});

test("software input processing changes do not reconfigure the active microphone constraint", async () => {
  const engine = engineWithContext();
  engine._stream = mediaStream("mic");

  await engine.setInputProcessing({
    denoiserLevel: 3,
    typingSuppression: true,
    vadEnabled: true,
    vadMode: "hybrid",
    vadLevelDb: -24,
  });
  assert.equal(engine._stream.track.applyConstraintsCalls.length, 0);

  await engine.setInputProcessing({ noiseSuppression: true });
  assert.equal(engine._stream.track.applyConstraintsCalls.length, 1);

  await engine.setInputProcessing({ noiseSuppression: false });
  assert.equal(engine._stream.track.applyConstraintsCalls.length, 2);
});

test("audio test captures the processed microphone samples before transmit gating", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.noiseSuppression = true;
  engine.denoiserLevel = 3;
  engine.micEnabled = false;
  engine.startAudioTestCapture();

  engine._processMic(new Float32Array([0.005, -0.005]), 0);
  const recorded = engine.stopAudioTestCapture();

  assert.equal(recorded.length, 2);
  assert.ok(Math.abs(recorded[0]) < 0.003);
  assert.ok(Math.abs(recorded[1]) < 0.003);
});

test("audio test capture suppresses live transmission and resumes it after stop", () => {
  const engine = engineWithContext();
  const transmitted = [];
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine.ptt = true;
  engine.pttHeld = true;
  engine.setOnMicFrame(frame => transmitted.push(frame));

  engine.startAudioTestCapture();
  engine._processMic(new Float32Array(960).fill(0.1), 0);
  assert.equal(transmitted.length, 0);

  engine.stopAudioTestCapture();
  engine._processMic(new Float32Array(960).fill(0.1), 0);
  assert.equal(transmitted.length, 1);
});

test("PTT and voice activation independently gate capture in all four broadcast modes", async () => {
  for (const ptt of [false, true]) {
    for (const vadEnabled of [false, true]) {
      const engine = engineWithContext();
      engine._sourceRate = 48000;
      engine.micEnabled = true;
      engine.ptt = ptt;
      await engine.setInputProcessing({ vadEnabled });
      const transmitted = [];
      engine.setOnMicFrame(frame => transmitted.push(frame));
      const check = (level, expected) => {
        const before = transmitted.length;
        engine._processMic(new Float32Array(960).fill(level), engine.ctx.currentTime);
        engine.ctx.currentTime += 0.02;
        assert.equal(transmitted.length - before, Number(expected),
          `ptt=${ptt} held=${engine.pttHeld} vad=${vadEnabled} input=${level}`);
      };
      check(0, !ptt && !vadEnabled);
      if (ptt) {
        check(0.25, false);
        engine.pttHeld = true;
        check(0, !vadEnabled);
      }
      check(0.25, true);
      check(0, true);
      engine.pttHeld = false;
      check(0.25, !ptt);
      engine.micEnabled = false;
      check(0.25, false);
    }
  }
});

test("changing voice activation discards the previous mode's audio and hangover", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  const sent = [];
  engine.setOnMicFrame(frame => sent.push(frame));
  engine._processMic(new Float32Array(480).fill(0.5), 0);
  engine.ctx.currentTime = 0.04;
  await engine.setInputProcessing({ vadEnabled: false });
  engine._processMic(new Float32Array(960).fill(0.5), 0.02);
  engine._processMic(new Float32Array(960), 0.04);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].every(sample => sample === 0));
  engine.ctx.currentTime = 0.06;
  await engine.setInputProcessing({ vadEnabled: true });
  engine._processMic(new Float32Array(960), 0.06);
  assert.equal(sent.length, 1);
});

test("automatic VAD follows the GMM verdict independently of RMS level", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine._vadDetector = fakeVadDetector([false, true, false, false]);
  const sent = [];
  engine.setOnMicFrame(frame => sent.push(frame));

  engine._processMic(new Float32Array(960).fill(0.5), 0);
  assert.equal(sent.length, 0, "loud non-speech must remain gated");

  engine._processMic(new Float32Array(960).fill(0.001), 0.02);
  assert.equal(sent.length, 1, "quiet speech must open automatic VAD");

  engine._processMic(new Float32Array(960).fill(0.001), 0.04);
  assert.equal(sent.length, 2, "VAD hangover must retain the speech tail");

  engine._voiceActiveUntil = performance.now() - 1;
  engine._processMic(new Float32Array(960).fill(0.001), 0.06);
  assert.equal(sent.length, 2, "gate must close after hangover expires");
  assert.equal(engine._vadDetector.calls.process, 4);
  assert.deepEqual(engine._vadDetector.calls.channels, [1, 1, 1, 1]);
  assert.equal(engine.getCaptureProcessingStatus().vadEngine, "webrtc-gmm");
  assert.equal(engine.getCaptureProcessingStatus().vadVoice, false);
});

test("hybrid VAD requires both the GMM verdict and configured power gate", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine._vadDetector = fakeVadDetector([true, true, false, true]);
  const sent = [];
  engine.setOnMicFrame(frame => sent.push(frame));
  await engine.setInputProcessing({ vadMode: "hybrid", vadLevelDb: -20 });

  engine._processMic(new Float32Array(960).fill(0.05), 0);
  assert.equal(sent.length, 0, "speech below the configured power gate must not open");

  engine._processMic(new Float32Array(960).fill(0.2), 0.02);
  assert.equal(sent.length, 2, "speech above both gates must transmit with its onset pre-roll");
  assert.ok(Math.abs(sent[0][0] - 0.05) < 1e-6, "the pre-roll preserves the quiet onset frame");
  assert.ok(Math.abs(sent[1][0] - 0.2) < 1e-6, "the active frame follows the pre-roll in order");

  engine._voiceActiveUntil = performance.now() - 1;
  engine._processMic(new Float32Array(960).fill(0.2), 0.04);
  assert.equal(sent.length, 2, "loud non-speech must not open hybrid VAD");

  engine._processMic(new Float32Array(960).fill(0.05), 0.06);
  assert.equal(sent.length, 2);
});

test("active GMM warm-up keeps the gate closed instead of falling back to RMS", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine._vadDetector = fakeVadDetector([null, true]);
  const sent = [];
  engine.setOnMicFrame(frame => sent.push(frame));

  engine._processMic(new Float32Array(960).fill(0.4), 0);
  assert.equal(sent.length, 0, "loud room noise during warm-up must stay gated");
  assert.equal(engine._micGateOpen, false);

  engine._processMic(new Float32Array(960).fill(0.002), 0.02);
  assert.equal(sent.length, 1, "the first settled voiced verdict opens the gate");
});

test("automatic VAD prefilters a bounded, ordered onset pre-roll", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine.micVolume = 0.5;
  engine._vadDetector = fakeVadDetector([
    false,
    false,
    false,
    false,
    false,
    false,
    false,
    true,
  ]);
  const sent = [];
  engine.setOnMicFrame(frame => sent.push(frame));

  const levels = [0.002, 0.004, 0.006, 0.008, 0.01, 0.012, 0.014];
  for (let index = 0; index < levels.length; index += 1) {
    engine._processMic(new Float32Array(960).fill(levels[index]), index * 0.02);
  }
  assert.equal(sent.length, 0, "unvoiced frames are never transmitted on their own");
  assert.equal(engine._vadPreRoll.length, 5, "pre-roll is bounded to five frames");
  assert.equal(engine.getCaptureProcessingStatus().vadPreRollFrames, 5);

  engine._processMic(new Float32Array(960).fill(0.02), 0.16);
  assert.equal(sent.length, 6, "the latest five frames precede the voiced frame");
  assert.deepEqual(
    sent.map(frame => Number(frame[0].toFixed(4))),
    [0.003, 0.004, 0.005, 0.006, 0.007, 0.01],
    "pre-roll stays chronological and receives the current microphone volume",
  );
  assert.equal(engine._vadPreRoll.length, 0);
  assert.equal(engine.getCaptureProcessingStatus().vadPreRollFrames, 0);
});

test("silent gaps and loud transients break the VAD pre-roll chain", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine._vadDetector = fakeVadDetector([
    false,
    false,
    false,
    false,
    false,
    true,
  ]);
  const sent = [];
  engine.setOnMicFrame(frame => sent.push(frame));

  engine._processMic(new Float32Array(960).fill(0.005), 0);
  engine._processMic(new Float32Array(960).fill(0.5), 0.02);
  assert.equal(engine._vadPreRoll.length, 0, "a loud non-speech transient clears older audio");
  engine._processMic(new Float32Array(960).fill(0.007), 0.04);
  engine._processMic(new Float32Array(960), 0.06);
  assert.equal(engine._vadPreRoll.length, 0, "silence clears the pre-roll chain");
  engine._processMic(new Float32Array(960).fill(0.008), 0.08);
  assert.equal(engine._vadPreRoll.length, 1);
  engine._processMic(new Float32Array(960).fill(0.02), 0.1);
  assert.deepEqual(
    sent.map(frame => Number(frame[0].toFixed(4))),
    [0.008, 0.02],
    "only audio contiguous with the voiced onset is recovered",
  );
});

test("VAD pre-roll is discarded on reset and disabled transmission", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine._vadDetector = fakeVadDetector([
    false,
    true,
    false,
    true,
  ]);
  const sent = [];
  engine.setOnMicFrame(frame => sent.push(frame));

  engine._processMic(new Float32Array(960).fill(0.006), 0);
  assert.equal(engine._vadPreRoll.length, 1);
  engine.resetMicCapture();
  assert.equal(engine._vadPreRoll.length, 0);
  engine._processMic(new Float32Array(960).fill(0.02), 0.02);
  assert.equal(sent.length, 1, "reset audio cannot reappear in a later onset");

  engine._voiceActiveUntil = performance.now() - 1;
  engine.ptt = true;
  engine.pttHeld = false;
  engine._processMic(new Float32Array(960).fill(0.009), 0.04);
  assert.equal(engine._vadPreRoll.length, 0, "released PTT must not buffer audio");
  engine.pttHeld = true;
  engine._processMic(new Float32Array(960).fill(0.03), 0.06);
  assert.deepEqual(
    sent.map(frame => Number(frame[0].toFixed(4))),
    [0.02, 0.03],
    "pressing PTT later must not replay pre-PTT capture",
  );
});

test("volume gate does not invoke GMM processing", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine._vadDetector = fakeVadDetector([false]);
  const sent = [];
  engine.setOnMicFrame(frame => sent.push(frame));
  await engine.setInputProcessing({ vadMode: "volume_gate", vadLevelDb: -30 });

  engine._processMic(new Float32Array(960).fill(0.08), 0);
  assert.equal(sent.length, 1);
  assert.equal(engine._vadDetector.calls.process, 0);
  assert.equal(engine.getCaptureProcessingStatus().vadEngine, "volume-gate");
});

test("GMM VAD runtime errors fall back to the RMS gate without dropping audio", () => {
  const previousWarn = console.warn;
  console.warn = () => {};
  try {
    const engine = engineWithContext();
    engine._sourceRate = 48000;
    engine.micEnabled = true;
    const detector = {
      process() {
        throw new Error("VAD runtime failed");
      },
      reset() {},
      dispose() {
        this.disposed = true;
      },
    };
    engine._vadDetector = detector;
    const sent = [];
    engine.setOnMicFrame(frame => sent.push(frame));

    engine._processMic(new Float32Array(960).fill(0.2), 0);
    assert.equal(sent.length, 1);
    assert.equal(detector.disposed, true);
    assert.equal(engine._vadDetector, null);
    assert.match(engine._vadError.message, /VAD runtime failed/);
    assert.equal(engine.getCaptureProcessingStatus().vadEngine, "rms");
  } finally {
    console.warn = previousWarn;
  }
});

test("VAD detector resets on mode changes and releases on disposal", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  const detector = fakeVadDetector([true]);
  engine._vadDetector = detector;

  await engine.setInputProcessing({ vadMode: "hybrid", vadLevelDb: -24 });
  assert.equal(detector.calls.reset, 1);
  engine.setCaptureChannels(2);
  assert.equal(detector.calls.reset, 2);
  engine.suspendCapture();
  assert.equal(detector.calls.reset, 3);
  engine.dispose();
  assert.equal(detector.calls.dispose, 1);
  assert.equal(engine._vadDetector, null);
});

test("output initialization runs WebRTC GMM VAD in the audio worklet and reports it", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.setInputProcessing({ captureAutomaticGainControl: false });
    assert.equal(await engine.initOutput(), true);
    const aecNode = environment.workletNodes.find(node => node.name === "ts-aec");
    assert.ok(aecNode, "the shared processing worklet must be created for VAD");
    assert.equal(engine._aecNode, aecNode);
    assert.equal(aecNode.options.processorOptions.enabled, false);
    assert.equal(aecNode.options.processorOptions.vadEnabled, true);
    assert.equal(aecNode.options.processorOptions.vadAggressiveness, 2);
    assert.equal(
      aecNode.options.processorOptions.vadGeneration,
      engine._vadGeneration,
    );
    assert.equal(engine._vadWorkletActive, true);
    assert.equal(engine._vadDetector, null);
    assert.deepEqual(
      aecNode.port.messages.find(message => message.type === "vad-config"),
      {
        type: "vad-config",
        enabled: true,
        aggressiveness: 2,
        generation: engine._vadGeneration,
      },
    );
    const status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadEngine, "webrtc-gmm");
    assert.equal(status.vadExecution, "audio-worklet");
    assert.equal(status.vadMode, "automatic");
    assert.equal(status.vadVoice, null);
    assert.equal(status.vadStats, null);
    assert.equal(status.vadError, null);
    engine.dispose();
    assert.deepEqual(aecNode.port.messages.at(-1), { type: "dispose" });
    assert.equal(engine._aecNode, null);
    assert.equal(engine._vadWorkletActive, false);
    assert.equal(engine._vadDetector, null);
    engine = null;
  } finally {
    engine?.dispose();
    environment.restore();
  }
});

test("worklet VAD keeps the microphone and capture pipeline routed through the shared node", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  setMediaDevices(async () => mediaStream("worklet-vad-mic"));
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.setInputProcessing({ captureAutomaticGainControl: false });
    assert.equal(await engine.initOutput(), true);
    assert.equal(await engine.setCaptureDevice("worklet-vad-mic"), true);
    const aecNode = environment.workletNodes.find(node => node.name === "ts-aec");
    const captureNode = environment.workletNodes.find(node => node.name === "ts-capture");
    assert.ok(aecNode);
    assert.ok(captureNode);
    assert.equal(engine._aecNode, aecNode);
    assert.equal(engine._aecActive, false);
    assert.equal(engine._vadWorkletActive, true);
    assert.ok(engine._micSource.connections.some(connection =>
      connection.destination === aecNode && connection.input === 0
    ));
    assert.ok(aecNode.connections.some(connection =>
      connection.destination === captureNode && connection.input === 0
    ));
    assert.ok(engine._aecReference.connections.some(connection =>
      connection.destination === aecNode && connection.input === 1
    ));
    engine.dispose();
    engine = null;
  } finally {
    engine?.dispose();
    environment.restore();
  }
});

test("worklet VAD verdicts gate microphone transmission and reject stale generations", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.setInputProcessing({ captureAutomaticGainControl: false });
    assert.equal(await engine.initOutput(), true);
    const aecNode = engine._aecNode;
    const sent = [];
    engine.setOnMicFrame(frame => sent.push(frame));
    engine._sourceRate = 48000;
    engine.micEnabled = true;

    engine._processMic(new Float32Array(960).fill(0.4), 0);
    assert.equal(sent.length, 0, "no fresh worklet verdict must keep the gate closed");

    const generation = engine._vadGeneration;
    aecNode.port.onmessage({
      data: {
        type: "vad",
        generation,
        voice: true,
        stats: { voice: true, errors: 0 },
      },
    });
    let status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadVoice, true);
    assert.deepEqual(status.vadStats, { voice: true, errors: 0 });
    engine._processMic(new Float32Array(960).fill(0.002), 0);
    assert.equal(sent.length, 1, "a voiced worklet verdict opens the automatic gate");

    engine.resetMicCapture();
    const nextGeneration = engine._vadGeneration;
    assert.equal(nextGeneration, generation + 1);
    assert.deepEqual(aecNode.port.messages.at(-1), {
      type: "vad-reset",
      generation: nextGeneration,
    });
    assert.equal(engine.getCaptureProcessingStatus().vadVoice, null);

    aecNode.port.onmessage({
      data: {
        type: "vad",
        generation,
        voice: true,
        stats: { voice: true, errors: 0 },
      },
    });
    assert.equal(engine._vadLastVoice, null);
    assert.equal(engine._vadLastVoiceAt, 0);

    aecNode.port.onmessage({
      data: {
        type: "vad",
        generation: nextGeneration,
        voice: false,
        stats: { voice: false, errors: 0 },
      },
    });
    engine._processMic(new Float32Array(960).fill(0.4), 0.05);
    assert.equal(sent.length, 1, "a fresh unvoiced verdict closes the automatic gate");
    assert.equal(engine._micGateOpen, false);
    engine.dispose();
    engine = null;
  } finally {
    engine?.dispose();
    environment.restore();
  }
});

test("input processing mode changes keep the worklet VAD backend synchronized", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.setInputProcessing({ captureAutomaticGainControl: false });
    assert.equal(await engine.initOutput(), true);
    const aecNode = engine._aecNode;
    assert.equal(engine._vadWorkletActive, true);

    await engine.setInputProcessing({ vadMode: "volume_gate" });
    assert.equal(engine._vadWorkletActive, false);
    assert.deepEqual(aecNode.port.messages.at(-1), {
      type: "vad-config",
      enabled: false,
      generation: engine._vadGeneration,
    });
    let status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadEngine, "volume-gate");
    assert.equal(status.vadExecution, "volume-gate");

    await engine.setInputProcessing({ vadMode: "hybrid" });
    assert.equal(engine._vadWorkletActive, true);
    assert.equal(engine._vadDetector, null);
    const enabledConfig = aecNode.port.messages.at(-1);
    assert.equal(enabledConfig.type, "vad-config");
    assert.equal(enabledConfig.enabled, true);
    assert.equal(enabledConfig.aggressiveness, 2);
    assert.equal(enabledConfig.generation, engine._vadGeneration);
    status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadEngine, "webrtc-gmm");
    assert.equal(status.vadExecution, "audio-worklet");

    await engine.setInputProcessing({ vadEnabled: false });
    assert.equal(engine._vadWorkletActive, false);
    assert.deepEqual(aecNode.port.messages.at(-1), {
      type: "vad-config",
      enabled: false,
      generation: engine._vadGeneration,
    });
    status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadEngine, null);
    assert.equal(status.vadExecution, null);

    await engine.setInputProcessing({ vadEnabled: true, vadMode: "automatic" });
    assert.equal(engine._vadWorkletActive, true);
    status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadEngine, "webrtc-gmm");
    assert.equal(status.vadExecution, "audio-worklet");
    engine.dispose();
    engine = null;
  } finally {
    engine?.dispose();
    environment.restore();
  }
});

test("worklet VAD runtime errors fall back to the main-thread GMM detector", async () => {
  const previousWarn = console.warn;
  console.warn = () => {};
  const environment = fakeOutputEnvironment({ worklet: true });
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.setInputProcessing({ captureAutomaticGainControl: false });
    assert.equal(await engine.initOutput(), true);
    const aecNode = engine._aecNode;
    const generation = engine._vadGeneration;

    aecNode.port.onmessage({
      data: { type: "vad-error", generation: generation - 1, message: "stale" },
    });
    assert.equal(engine._vadWorkletActive, true);
    assert.equal(engine._vadError, null);

    aecNode.port.onmessage({
      data: { type: "vad-error", generation, message: "worklet failed" },
    });
    assert.equal(engine._vadWorkletActive, false);
    assert.equal(engine._vadWorkletFailed, true);
    assert.match(engine._vadError.message, /worklet failed/);
    assert.deepEqual(aecNode.port.messages.at(-1), {
      type: "vad-config",
      enabled: false,
      generation,
    });

    for (let attempt = 0; attempt < 20 && !engine._vadDetector; attempt += 1) {
      await tick();
    }
    assert.ok(
      engine._vadDetector,
      "main-thread detector must take over after worklet failure",
    );
    const status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadEngine, "webrtc-gmm");
    assert.equal(status.vadExecution, "main-thread");
    assert.match(status.vadError.message, /worklet failed/);
    engine.dispose();
    engine = null;
  } finally {
    console.warn = previousWarn;
    engine?.dispose();
    environment.restore();
  }
});

test("output initialization falls back to the main-thread GMM detector when the worklet fails to load", async () => {
  const previousWarn = console.warn;
  console.warn = () => {};
  const environment = fakeOutputEnvironment({
    worklet: true,
    failAecWorklet: true,
  });
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.setInputProcessing({ captureAutomaticGainControl: false });
    assert.equal(await engine.initOutput(), true);
    assert.equal(engine._aecWorkletReady, false);
    assert.equal(engine._aecNode, null);
    assert.equal(engine._vadWorkletActive, false);
    assert.ok(engine._vadDetector);
    const status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadEngine, "webrtc-gmm");
    assert.equal(status.vadExecution, "main-thread");
    engine.dispose();
    assert.equal(engine._vadDetector, null);
    engine = null;
  } finally {
    console.warn = previousWarn;
    engine?.dispose();
    environment.restore();
  }
});

test("AEC3 and worklet GMM VAD share one processing node without constructing another", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.echoCancellation = true;
    engine.setInputProcessing({ captureAutomaticGainControl: false });
    assert.equal(await engine.initOutput(), true);
    const aecNodes = environment.workletNodes.filter(node => node.name === "ts-aec");
    assert.equal(aecNodes.length, 1);
    const aecNode = aecNodes[0];
    assert.equal(engine._aecNode, aecNode);
    assert.equal(aecNode.options.processorOptions.enabled, true);
    assert.equal(aecNode.options.processorOptions.vadEnabled, true);
    assert.equal(engine._aecActive, true);
    assert.equal(engine._vadWorkletActive, true);
    assert.equal(engine._vadDetector, null);
    const vadConfig = aecNode.port.messages.find(
      message => message.type === "vad-config" && message.enabled === true,
    );
    assert.equal(vadConfig.generation, engine._vadGeneration);
    let status = engine.getCaptureProcessingStatus();
    assert.equal(status.echoCancellationEngine, "webrtc-aec3");
    assert.equal(status.vadEngine, "webrtc-gmm");
    assert.equal(status.vadExecution, "audio-worklet");

    await engine.setOutputProcessing({ echoCancellation: false });
    assert.equal(engine._aecActive, false);
    assert.equal(engine._vadWorkletActive, true, "VAD keeps running while AEC3 is bypassed");
    assert.equal(engine._aecNode, aecNode);
    assert.equal(
      environment.workletNodes.filter(node => node.name === "ts-aec").length,
      1,
    );

    await engine.setOutputProcessing({ echoCancellation: true });
    assert.equal(engine._aecActive, true);
    assert.equal(engine._vadWorkletActive, true);
    assert.equal(engine._aecNode, aecNode);
    assert.equal(
      environment.workletNodes.filter(node => node.name === "ts-aec").length,
      1,
    );
    status = engine.getCaptureProcessingStatus();
    assert.equal(status.vadEngine, "webrtc-gmm");
    assert.equal(status.vadExecution, "audio-worklet");
    engine.dispose();
    engine = null;
  } finally {
    engine?.dispose();
    environment.restore();
  }
});

test("offline meter matches the VAD gate and ignores queued samples after disposal", async () => {
  const engine = engineWithContext();
  engine.micEnabled = true;
  engine._sourceRate = 48000;
  engine.setMicVolume(2);
  const input = new Float32Array(960).fill(0.1);
  function measure() {
    engine._lastLevelEventAt = -Infinity;
    engine._processMic(input, 1);
    return events.at(-1).detail;
  }
  await engine.setInputProcessing({ vadMode: "volume_gate", vadLevelDb: -25 });
  const open = measure();
  assert.ok(Math.abs(open.db + 20) < 0.001);
  assert.equal(open.active, true);
  await engine.setInputProcessing({ vadLevelDb: -15 });
  assert.equal(measure().active, false);
  await engine.setInputProcessing({ vadMode: "automatic" });
  assert.equal(measure().active, true);
  await engine.setInputProcessing({ vadMode: "hybrid" });
  assert.equal(measure().active, false);
  engine.dispose();
  const count = events.length;
  measure();
  assert.equal(events.length, count);
});

test("ducking changes reach the active master gain without a new talk transition", async () => {
  const engine = engineWithContext();
  const gains = [];
  engine._masterGain = {
    gain: {
      setTargetAtTime(value) {
        gains.push(value);
      },
    },
  };
  engine._sourceRate = 48000;
  engine._playbackDeviceAvailable = true;
  engine.micEnabled = true;
  engine.setOutputVolume(0.8);
  await engine.setInputProcessing({ vadEnabled: false });
  await engine.setOutputProcessing({ echoReductionLevel: -6 });

  engine._processMic(new Float32Array(960).fill(0.25), 0);
  assert.equal(engine._duckingActive, true);
  assert.ok(Math.abs(gains.at(-1) - 0.8 * 10 ** (-6 / 20)) < 1e-12);

  await engine.setOutputProcessing({ echoReductionLevel: -18 });
  assert.equal(engine._duckingActive, true);
  assert.ok(Math.abs(gains.at(-1) - 0.8 * 10 ** (-18 / 20)) < 1e-12);

  await engine.setOutputProcessing({ echoReductionLevel: 0 });
  assert.equal(engine._duckingActive, true);
  assert.equal(gains.at(-1), 0.8);
});

test("muted and released PTT samples cannot prefix the next transmitted frame", () => {
  const engine = engineWithContext();
  const transmitted = [];
  engine._sourceRate = 48000;
  engine.setOnMicFrame(frame => transmitted.push(frame));
  engine._processMic(new Float32Array(320).fill(-0.5), 0);
  engine.micEnabled = true;
  engine.ptt = true;
  engine._processMic(new Float32Array(320).fill(-0.25), 0.01);
  engine.pttHeld = true;
  engine._processMic(new Float32Array(960).fill(0.25), 0.02);
  assert.equal(transmitted.length, 1);
  assert.ok(transmitted[0].every(sample => sample === 0.25));
});

test("muted input cannot activate voice detection after unmute", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));
  engine._processMic(new Float32Array(960).fill(0.25), 0);
  engine.micEnabled = true;
  engine._processMic(new Float32Array(960), 0.02);
  assert.equal(transmitted.length, 0);
  engine._processMic(new Float32Array(960).fill(0.25), 0.04);
  assert.equal(transmitted.length, 1);
});

test("stopping a microphone test drops partial frames and delayed worklet input", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));
  engine._processMic(new Float32Array(320).fill(0.5), 0);
  engine.startAudioTestCapture();
  engine._processMic(new Float32Array(320).fill(-0.5), 0.01);
  engine.ctx.currentTime = 0.04;
  assert.equal(engine.stopAudioTestCapture().length, 320);
  engine._processMic(new Float32Array(960).fill(-0.5), 0.02);
  engine._processMic(new Float32Array(960).fill(0.25), 0.04);
  assert.equal(transmitted.length, 1);
  assert.ok(transmitted[0].every(sample => sample === 0.25));
});

test("Speex streaming resampler matches whole-buffer output across arbitrary block sizes", () => {
  const cases = [
    { inputRate: 44100, outputRate: 48000, blocks: [127, 128, 129, 64, 257] },
    { inputRate: 32000, outputRate: 48000, blocks: [128, 173, 111, 255] },
    { inputRate: 96000, outputRate: 48000, blocks: [173, 511, 1024, 97] },
    { inputRate: 48000, outputRate: 44100, blocks: [127, 128, 129, 64, 257] },
  ];
  for (const { inputRate, outputRate, blocks } of cases) {
    const frequency = 1000;
    const amplitude = 0.8;
    const input = new Float32Array(inputRate * 2);
    for (let i = 0; i < input.length; i += 1) {
      input[i] = amplitude * Math.sin(2 * Math.PI * frequency * i / inputRate);
    }
    const wholeResampler = new StreamingResampler(inputRate, outputRate);
    assert.equal(wholeResampler.engine, "speex");
    const wholeOutput = wholeResampler.process(input);
    const resampler = new StreamingResampler(inputRate, outputRate);
    const outputs = [];
    let inputIndex = 0;
    let blockIndex = 0;
    while (inputIndex < input.length) {
      const length = Math.min(blocks[blockIndex++ % blocks.length], input.length - inputIndex);
      outputs.push(resampler.process(input.subarray(inputIndex, inputIndex + length)));
      inputIndex += length;
    }
    const totalOutput = outputs.reduce((sum, chunk) => sum + chunk.length, 0);
    const streamedOutput = new Float32Array(totalOutput);
    let streamedOffset = 0;
    for (const chunk of outputs) {
      streamedOutput.set(chunk, streamedOffset);
      streamedOffset += chunk.length;
    }
    assert.equal(totalOutput, wholeOutput.length);
    assert.ok(Math.abs(totalOutput - outputRate * 2) <= 2);
    assert.deepEqual(streamedOutput, wholeOutput);

    const latency = resampler.latency;
    assert.ok(latency > 0, `${inputRate}->${outputRate} should report filter latency`);
    const warmup = Math.ceil(latency) + 200;
    let maxError = 0;
    for (let outputIndex = warmup; outputIndex < streamedOutput.length; outputIndex += 1) {
      const expected = amplitude * Math.sin(
        2 * Math.PI * frequency * (outputIndex - latency) / outputRate,
      );
      maxError = Math.max(maxError, Math.abs(streamedOutput[outputIndex] - expected));
    }
    assert.ok(maxError < 0.0002, `${inputRate}->${outputRate} maxError=${maxError}`);
    wholeResampler.dispose();
    resampler.dispose();
  }
});

test("microphone capture keeps Speex phase across callbacks and resets with capture state", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 44100;
  engine.micEnabled = true;
  await engine.setInputProcessing({ vadEnabled: false });
  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));
  const fillSine = (start, length, offset) => {
    const block = new Float32Array(length);
    for (let i = 0; i < length; i += 1) {
      block[i] = 0.8 * Math.sin(2 * Math.PI * 1000 * (offset + start + i) / 44100);
    }
    return block;
  };
  let inputIndex = 0;
  for (let block = 0; block < 100; block += 1) {
    engine._processMic(fillSine(inputIndex, 128, 0), inputIndex / 44100);
    inputIndex += 128;
  }
  assert.ok(transmitted.length >= 14);
  assert.equal(engine._micResampler.engine, "speex");
  const latency = engine._micResampler.latency;
  for (let i = Math.ceil(latency) + 200; i < 14 * 960; i += 1) {
    const expected = 0.8 * Math.sin(
      2 * Math.PI * 1000 * (i - latency) / 48000,
    );
    assert.ok(Math.abs(transmitted[Math.floor(i / 960)][i % 960] - expected) < 0.0005);
  }

  engine.resetMicCapture();
  transmitted.length = 0;
  const resetInput = fillSine(0, 1024, 0);
  engine._processMic(resetInput, 0);
  assert.equal(transmitted.length, 1);
  const freshResampler = new StreamingResampler(44100, 48000);
  assert.deepEqual(transmitted[0], freshResampler.process(resetInput).slice(0, 960));
});

test("capture recording keeps native-rate processed samples without a second resample", () => {
  const engine = engineWithContext();
  engine._sourceRate = 44100;
  engine.noiseSuppression = true;
  engine.denoiserLevel = 1;
  engine.micEnabled = false;
  const recorded = [];
  engine._recordingTap = {
    capture(samples, startFrame) {
      recorded.push({ samples, startFrame });
    },
  };

  const input = new Float32Array(128).fill(0.005);
  engine._processMic(input, 1.25);

  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].samples.length, 128);
  assert.equal(recorded[0].startFrame, Math.round(1.25 * 44100));
  assert.ok(recorded[0].samples.every(sample => Math.abs(sample - 0.004) < 1e-7));
});

test("output initialization preloads Speex preprocessor and disposal releases it", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initOutput(), true);
    const preprocessor = engine._micPreprocessor;
    assert.ok(preprocessor instanceof SpeexStreamingPreprocessor);
    assert.equal(preprocessor.sampleRate, 48000);
    assert.equal(engine.captureAutomaticGainControl, true);
    assert.equal(preprocessor.enabled, false);
    assert.equal(preprocessor.agc, true);
    assert.equal(preprocessor.active, true);
    assert.equal(engine._speexPreprocessError, null);

    await engine.setInputProcessing({
      noiseSuppression: true,
      denoiserLevel: 3,
      vadEnabled: false,
    });
    assert.equal(preprocessor.active, true);
    assert.equal(preprocessor.noiseSuppressDb, -24);
    for (const [level, expectedDb] of [[0, -6], [1, -12], [2, -18], [3, -24]]) {
      await engine.setInputProcessing({ denoiserLevel: level });
      assert.equal(preprocessor.noiseSuppressDb, expectedDb);
    }

    engine.dispose();
    assert.equal(preprocessor._disposed, true);
    assert.equal(engine._micPreprocessor, null);
  } finally {
    environment.restore();
  }
});

test("capture AGC defaults on and stays independent from playback AGC", async () => {
  const engine = engineWithContext();
  engine._micPreprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
    agc: false,
  });

  assert.equal(engine.captureAutomaticGainControl, true);
  assert.equal(engine.automaticGainControl, true);
  await engine.setInputProcessing({
    noiseSuppression: false,
    captureAutomaticGainControl: true,
    denoiserLevel: 1,
  });
  assert.equal(engine._micPreprocessor.enabled, false);
  assert.equal(engine._micPreprocessor.agc, true);
  assert.equal(engine._micPreprocessor.active, true);

  engine.setOutputProcessing({ automaticGainControl: false });
  assert.equal(engine.automaticGainControl, false);
  assert.equal(engine.captureAutomaticGainControl, true);
  assert.equal(engine._micPreprocessor.agc, true);
  assert.equal(engine._micPreprocessor.active, true);

  await engine.setInputProcessing({ captureAutomaticGainControl: false });
  assert.equal(engine.automaticGainControl, false);
  assert.equal(engine._micPreprocessor.agc, false);
  assert.equal(engine._micPreprocessor.active, false);

  await engine.setInputProcessing({
    noiseSuppression: true,
    captureAutomaticGainControl: false,
  });
  assert.equal(engine._micPreprocessor.enabled, true);
  assert.equal(engine._micPreprocessor.agc, false);
  assert.equal(engine._micPreprocessor.active, true);
  engine.dispose();
});

test("microphone capture uses SpeexDSP denoising with fixed delay and clean bypass", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine._micPreprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
    agc: false,
  });
  await engine.setInputProcessing({
    noiseSuppression: true,
    captureAutomaticGainControl: false,
    denoiserLevel: 3,
    vadEnabled: false,
  });
  engine.micEnabled = true;
  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));

  const noise = makeNoise(48000 * 3, 0.08, 123);
  for (let offset = 0, frameIndex = 0; offset < noise.length; offset += 960, frameIndex += 1) {
    engine._processMic(noise.slice(offset, offset + 960), frameIndex * 0.02);
  }

  assert.equal(transmitted.length, 150);
  assert.ok(transmitted[0].every(sample => sample === 0));
  assert.deepEqual(transmitted[1], noise.subarray(0, 960));
  const inputRms = rms(noise, 48000, noise.length);
  const lateOutput = new Float32Array(48000);
  for (let index = 0; index < 50; index += 1) {
    lateOutput.set(transmitted[100 + index], index * 960);
  }
  assert.ok(rms(lateOutput) < inputRms * 0.35);

  await engine.setInputProcessing({ noiseSuppression: false });
  transmitted.length = 0;
  const bypass = new Float32Array(960).fill(0.125);
  engine._processMic(bypass, 10);
  assert.deepEqual(transmitted[0], bypass);
  engine.dispose();
});

test("capture AGC keeps fixed 20 ms delay and preserves the first speech frame", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine._micPreprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
    agc: false,
  });
  await engine.setInputProcessing({
    noiseSuppression: false,
    captureAutomaticGainControl: true,
    vadEnabled: false,
  });
  engine.micEnabled = true;
  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));

  const firstFrame = new Float32Array(960).fill(0.05);
  engine._processMic(firstFrame, 0);
  engine._processMic(new Float32Array(960).fill(-0.05), 0.02);

  assert.equal(transmitted.length, 2);
  assert.ok(transmitted[0].every(sample => sample === 0));
  assert.deepEqual(transmitted[1], firstFrame);
  assert.equal(engine._micPreprocessor.active, true);
  engine.dispose();
});

test("capture AGC boosts quiet speech and attenuates loud speech", async () => {
  for (const amplitude of [0.005, 0.1]) {
    const engine = engineWithContext();
    engine._sourceRate = 48000;
    engine._micPreprocessor = new SpeexStreamingPreprocessor(48000, {
      runtime: getSpeexPreprocessorRuntime(),
      enabled: false,
      agc: false,
    });
    await engine.setInputProcessing({
      noiseSuppression: false,
      captureAutomaticGainControl: true,
      vadEnabled: false,
    });
    engine.micEnabled = true;
    const transmitted = [];
    engine.setOnMicFrame(frame => transmitted.push(frame));

    const frameCount = 120;
    for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
      const frame = new Float32Array(960);
      for (let sampleIndex = 0; sampleIndex < 960; sampleIndex += 1) {
        const sampleOffset = frameIndex * 960 + sampleIndex;
        frame[sampleIndex] = amplitude * Math.sin(
          2 * Math.PI * 440 * sampleOffset / 48000,
        );
      }
      engine._processMic(frame, frameIndex * 0.02);
    }

    assert.equal(transmitted.length, frameCount);
    const lateOutput = new Float32Array(20 * 960);
    for (let index = 0; index < 20; index += 1) {
      lateOutput.set(transmitted[frameCount - 20 + index], index * 960);
    }
    const inputRms = amplitude / Math.sqrt(2);
    const outputRms = rms(lateOutput);
    if (amplitude < 0.01) {
      assert.ok(
        outputRms > inputRms * 1.5,
        `quiet AGC output ${outputRms} should exceed input RMS ${inputRms}`,
      );
    } else {
      assert.ok(
        outputRms < inputRms * 0.7,
        `loud AGC output ${outputRms} should stay below input RMS ${inputRms}`,
      );
    }
    engine.dispose();
  }
});

test("recording tap aligns 48 kHz and 44.1 kHz Speex output with source time", async () => {
  for (const sampleRate of [48000, 44100]) {
    const engine = engineWithContext();
    engine._sourceRate = sampleRate;
    engine._micPreprocessor = new SpeexStreamingPreprocessor(sampleRate, {
      runtime: getSpeexPreprocessorRuntime(),
      enabled: false,
    });
    await engine.setInputProcessing({
      noiseSuppression: true,
      captureAutomaticGainControl: false,
      denoiserLevel: 3,
      vadEnabled: false,
    });
    engine.micEnabled = false;
    const recorded = [];
    engine._recordingTap = {
      capture(samples, startFrame) {
        recorded.push({ samples, startFrame });
      },
    };

    const frameSize = engine._micPreprocessor.frameSize;
    const half = Math.floor(frameSize / 2);
    const firstFrame = new Float32Array(frameSize).fill(0.25);
    const blocks = [
      300,
      frameSize - 300,
      half,
      frameSize - half,
      frameSize,
    ];
    const stream = new Float32Array(frameSize * 3).fill(-0.25);
    stream.set(firstFrame, 0);
    let offset = 0;
    for (const length of blocks) {
      engine._processMic(
        stream.slice(offset, offset + length),
        offset / sampleRate,
      );
      offset += length;
    }

    assert.deepEqual(
      recorded.map(entry => entry.startFrame),
      [0, half, frameSize],
      `start frames at ${sampleRate} Hz`,
    );
    const firstOutput = new Float32Array(frameSize);
    firstOutput.set(recorded[0].samples, 0);
    firstOutput.set(recorded[1].samples, half);
    assert.deepEqual(firstOutput, firstFrame);
    assert.equal(recorded[2].startFrame, frameSize);
    engine.dispose();
  }
});

test("recording tap aligns 48 kHz and 44.1 kHz capture AGC output with source time", async () => {
  for (const sampleRate of [48000, 44100]) {
    const engine = engineWithContext();
    engine._sourceRate = sampleRate;
    engine._micPreprocessor = new SpeexStreamingPreprocessor(sampleRate, {
      runtime: getSpeexPreprocessorRuntime(),
      enabled: false,
      agc: false,
    });
    await engine.setInputProcessing({
      noiseSuppression: false,
      captureAutomaticGainControl: true,
      vadEnabled: false,
    });
    engine.micEnabled = false;
    const recorded = [];
    engine._recordingTap = {
      capture(samples, startFrame) {
        recorded.push({ samples, startFrame });
      },
    };

    const frameSize = engine._micPreprocessor.frameSize;
    const half = Math.floor(frameSize / 2);
    const firstFrame = new Float32Array(frameSize).fill(0.25);
    const blocks = [
      300,
      frameSize - 300,
      half,
      frameSize - half,
      frameSize,
    ];
    const stream = new Float32Array(frameSize * 3).fill(-0.25);
    stream.set(firstFrame, 0);
    let offset = 0;
    for (const length of blocks) {
      engine._processMic(
        stream.slice(offset, offset + length),
        offset / sampleRate,
      );
      offset += length;
    }

    assert.deepEqual(
      recorded.map(entry => entry.startFrame),
      [0, half, frameSize],
      `AGC start frames at ${sampleRate} Hz`,
    );
    const firstOutput = new Float32Array(frameSize);
    firstOutput.set(recorded[0].samples, 0);
    firstOutput.set(recorded[1].samples, half);
    assert.deepEqual(firstOutput, firstFrame);
    assert.equal(recorded[2].startFrame, frameSize);
    engine.dispose();
  }
});

test("recording tap drops priming after live denoiser changes without seeking backward", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine._micPreprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
  });
  await engine.setInputProcessing({
    noiseSuppression: true,
    captureAutomaticGainControl: false,
    denoiserLevel: 3,
    vadEnabled: false,
  });
  const recorded = [];
  engine._recordingTap = {
    capture(samples, startFrame) {
      recorded.push({ samples, startFrame });
    },
  };

  for (let frame = 0; frame < 8; frame += 1) {
    engine._processMic(new Float32Array(960).fill(0.1), frame * 0.02);
  }
  assert.equal(recorded.length, 7);
  assert.deepEqual(
    recorded.map(entry => entry.startFrame),
    [0, 960, 1920, 2880, 3840, 4800, 5760],
  );

  await engine.setInputProcessing({ denoiserLevel: 0 });
  const countAfterToggle = recorded.length;
  engine._processMic(new Float32Array(960).fill(0.2), 8 * 0.02);
  assert.equal(recorded.length, countAfterToggle);
  engine._processMic(new Float32Array(960).fill(-0.2), 9 * 0.02);
  assert.equal(recorded.length, countAfterToggle + 1);
  assert.equal(recorded.at(-1).startFrame, 8 * 960);
  engine.dispose();
});

test("capture device switch resets Speex state and engine disposal releases it", async () => {
  setMediaDevices(async () => mediaStream("fresh"));
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  const preprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
  });
  engine._micPreprocessor = preprocessor;
  await engine.setInputProcessing({
    noiseSuppression: true,
    denoiserLevel: 3,
    vadEnabled: false,
  });
  engine._processMic(makeNoise(48000, 0.08, 5), 0);

  assert.equal(await engine.setCaptureDevice("fresh"), true);
  const transmitted = [];
  engine.micEnabled = true;
  engine.setOnMicFrame(frame => transmitted.push(frame));
  const firstFrame = new Float32Array(960).fill(0.2);
  engine._processMic(firstFrame, 0);
  engine._processMic(new Float32Array(960).fill(-0.2), 0.02);
  assert.ok(transmitted[0].every(sample => sample === 0));
  assert.deepEqual(transmitted[1], firstFrame);

  engine.dispose();
  assert.equal(preprocessor._disposed, true);
  assert.equal(engine._micPreprocessor, null);
});

test("capture AGC state resets on device switch and reset and releases on disposal", async () => {
  setMediaDevices(async () => mediaStream("fresh-agc"));
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  const preprocessor = new SpeexStreamingPreprocessor(48000, {
    runtime: getSpeexPreprocessorRuntime(),
    enabled: false,
    agc: false,
  });
  engine._micPreprocessor = preprocessor;
  await engine.setInputProcessing({
    noiseSuppression: false,
    captureAutomaticGainControl: true,
    vadEnabled: false,
  });
  engine.micEnabled = true;
  engine._processMic(new Float32Array(960).fill(0.05), 0);
  assert.equal(preprocessor.agc, true);
  assert.equal(preprocessor.active, true);

  const beforeSwitch = preprocessor.latencyGeneration;
  assert.equal(await engine.setCaptureDevice("fresh-agc"), true);
  assert.equal(preprocessor.agc, true);
  assert.equal(preprocessor.active, true);
  assert.ok(preprocessor.latencyGeneration > beforeSwitch);

  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));
  const firstFrame = new Float32Array(960).fill(0.2);
  engine._processMic(firstFrame, 0);
  engine._processMic(new Float32Array(960).fill(-0.2), 0.02);
  assert.ok(transmitted[0].every(sample => sample === 0));
  assert.deepEqual(transmitted[1], firstFrame);

  const beforeReset = preprocessor.latencyGeneration;
  engine.resetMicCapture();
  assert.ok(preprocessor.latencyGeneration > beforeReset);
  transmitted.length = 0;
  engine._processMic(firstFrame, 0);
  engine._processMic(new Float32Array(960).fill(-0.2), 0.02);
  assert.ok(transmitted[0].every(sample => sample === 0));
  assert.ok(rms(transmitted[1]) > 0.01);
  assert.ok(rms(transmitted[1]) < 0.18);

  engine.dispose();
  assert.equal(preprocessor._disposed, true);
  assert.equal(engine._micPreprocessor, null);
});

test("missing Speex preprocessor keeps RMS denoise fallback with capture AGC enabled", async () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine._micPreprocessor = null;
  await engine.setInputProcessing({
    noiseSuppression: true,
    captureAutomaticGainControl: true,
    denoiserLevel: 3,
    vadEnabled: false,
  });
  engine.micEnabled = true;
  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));

  const quiet = new Float32Array(960).fill(0.005);
  engine._processMic(quiet, 0);
  assert.equal(transmitted.length, 1);
  assert.ok(transmitted[0].every(sample => Math.abs(sample - 0.002) < 1e-6));

  await engine.setInputProcessing({ noiseSuppression: false });
  engine._processMic(quiet, 0.02);
  assert.deepEqual(transmitted[1], quiet);
  engine.dispose();
});

test("playback resampling keeps per-stream Speex state across frames and resets on stream lifecycle", async () => {
  const engine = engineWithContext();
  engine.ctx.sampleRate = 44100;
  const messages = [];
  engine._playNode = { port: { postMessage: message => messages.push(message) } };
  const makeFrame = frameIndex => {
    const frame = new Float32Array(960);
    for (let i = 0; i < 960; i += 1) {
      frame[i] = 0.8 * Math.sin(2 * Math.PI * 1000 * (frameIndex * 960 + i) / 48000);
    }
    return frame;
  };
  for (let frame = 0; frame < 3; frame += 1) {
    engine.play(1, makeFrame(frame));
    engine.play(2, new Float32Array(960).fill(0.15));
  }
  await tick();
  const batch = messages.find(message => message.type === "pushBatch");
  const reference = new StreamingResampler(48000, 44100);
  const expectedChunks = [];
  for (let frame = 0; frame < 3; frame += 1) {
    expectedChunks.push(reference.process(makeFrame(frame)));
  }
  const expectedLength = expectedChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const expectedStreamOne = new Float32Array(expectedLength);
  let expectedOffset = 0;
  for (const chunk of expectedChunks) {
    expectedStreamOne.set(chunk, expectedOffset);
    expectedOffset += chunk.length;
  }
  const streamOne = batch.items
    .filter(item => item.streamId === 1)
    .map(item => item.samples)
    .reduce((all, chunk) => {
      const merged = new Float32Array(all.length + chunk.length);
      merged.set(all);
      merged.set(chunk, all.length);
      return merged;
    }, new Float32Array(0));
  assert.deepEqual(streamOne, expectedStreamOne);

  engine.resetPlayback();
  messages.length = 0;
  const resetInput = new Float32Array(960).fill(0.25);
  engine.play(1, resetInput);
  await tick();
  const resetChunk = messages.find(message => message.type === "pushBatch").items[0].samples;
  const resetReference = new StreamingResampler(48000, 44100);
  assert.deepEqual(resetChunk, resetReference.process(resetInput));

  engine.resetPlayback();
  messages.length = 0;
  engine.play(3, makeFrame(0));
  await tick();
  engine.removeStream(3);
  messages.length = 0;
  engine.play(3, resetInput);
  await tick();
  const removedChunk = messages.find(message => message.type === "pushBatch").items[0].samples;
  const removedReference = new StreamingResampler(48000, 44100);
  assert.deepEqual(removedChunk, removedReference.process(resetInput));
});

test("stereo playback resampling keeps independent left/right Speex state and resets on layout changes", () => {
  const engine = engineWithContext();
  engine.ctx.sampleRate = 44100;
  const expectedLeft = new StreamingResampler(48000, 44100);
  const expectedRight = new StreamingResampler(48000, 44100);
  const blocks = [127, 128, 129, 64, 257];
  let inputIndex = 0;
  let blockIndex = 0;
  for (let call = 0; call < 30; call += 1) {
    const length = blocks[blockIndex++ % blocks.length];
    const left = new Float32Array(length);
    const right = new Float32Array(length);
    const interleaved = new Float32Array(length * 2);
    for (let index = 0; index < length; index += 1) {
      const position = inputIndex + index;
      left[index] = 0.6 * Math.sin(2 * Math.PI * 440 * position / 48000);
      right[index] = 0.3 * Math.sin(2 * Math.PI * 1100 * position / 48000);
      interleaved[index * 2] = left[index];
      interleaved[index * 2 + 1] = right[index];
    }
    inputIndex += length;
    const expectedLeftOutput = expectedLeft.process(left);
    const expectedRightOutput = expectedRight.process(right);
    const actual = engine._resamplePlayback(17, interleaved, 2);
    assert.equal(actual.length, expectedLeftOutput.length * 2);
    for (let frame = 0; frame < expectedLeftOutput.length; frame += 1) {
      assert.equal(actual[frame * 2], expectedLeftOutput[frame]);
      assert.equal(actual[frame * 2 + 1], expectedRightOutput[frame]);
    }
  }
  assert.equal(engine._playbackResamplers.get("17:0").playbackChannels, 2);
  assert.equal(engine._playbackResamplers.get("17:1").playbackChannels, 2);
  assert.notEqual(
    engine._playbackResamplers.get("17:0"),
    engine._playbackResamplers.get("17:1"),
  );

  engine._resamplePlayback(17, new Float32Array(128), 1);
  assert.equal(engine._playbackResamplers.get("17:0").playbackChannels, 1);
  assert.equal(engine._playbackResamplers.has("17:1"), false);
  engine.removeStream(17);
  assert.equal(engine._playbackResamplers.size, 0);
  engine.dispose();
  expectedLeft.dispose();
  expectedRight.dispose();
});

test("playback output requests stereo channels and dispatches stereo packet metadata", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initOutput(), true);
    const playbackNode = environment.workletNodes.find(node => node.name === "ts-playback");
    assert.ok(playbackNode);
    assert.deepEqual(playbackNode.options.outputChannelCount, [2]);

    const stereo = new Float32Array(1920);
    for (let frame = 0; frame < 960; frame += 1) {
      stereo[frame * 2] = 0.4;
      stereo[frame * 2 + 1] = -0.2;
    }
    engine.play(18, stereo, 2);
    await tick();
    const batch = playbackNode.port.messages.find(message => message.type === "pushBatch");
    assert.ok(batch);
    assert.equal(batch.items[0].channels, 2);
    assert.equal(batch.items[0].samples.length, 1920);
    assert.equal(batch.items[0].samples[0], Math.fround(0.4));
    assert.equal(batch.items[0].samples[1], Math.fround(-0.2));
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("ScriptProcessor playback fallback outputs independent stereo channels", async () => {
  const environment = fakeOutputEnvironment();
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initOutput(), true);
    assert.equal(engine._playProc.outputChannels, 2);
    const stereo = new Float32Array(1920);
    for (let frame = 0; frame < 960; frame += 1) {
      stereo[frame * 2] = 0.4;
      stereo[frame * 2 + 1] = -0.2;
    }
    for (let frame = 0; frame < 3; frame += 1) {
      engine.play(19, stereo.slice(), 2);
    }
    const left = new Float32Array(1024);
    const right = new Float32Array(1024);
    engine._playProc.onaudioprocess({
      outputBuffer: {
        numberOfChannels: 2,
        getChannelData: channel => (channel === 0 ? left : right),
      },
      playbackTime: 0,
    });
    assert.ok(left[0] > 0.39 && left[0] < 0.41);
    assert.ok(right[0] < -0.19 && right[0] > -0.21);
    assert.ok(left.at(-1) > 0.39 && left.at(-1) < 0.41);
    assert.ok(right.at(-1) < -0.19 && right.at(-1) > -0.21);
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("removing a speaker discards only their pending decode and playback batches", async () => {
  const codec = new BrowserOpusCodec({});
  const engine = engineWithContext();
  const messages = [];
  const port = { postMessage: message => messages.push(message) };
  engine._playNode = { port };
  codec.worker = port;
  codec.ready = true;
  for (const id of [1, 2]) {
    codec.decode(id, new Uint8Array([248, 255, 254]));
    engine.play(id, new Float32Array(960));
  }
  codec.removeDecoder(1);
  engine.removeStream(1);
  await tick();
  for (const type of ["decode-batch", "pushBatch"]) {
    const batch = messages.find(message => message.type === type);
    assert.deepEqual(batch.items.map(item => item.streamId), [2]);
  }
});

test("queued playback uses the latest mute and gain for each speaker at dispatch", async () => {
  const engine = engineWithContext();
  const messages = [];
  engine._playNode = { port: { postMessage: message => messages.push(message) } };
  engine.setStreamMuted(2, true);
  engine.play(1, new Float32Array(960));
  engine.play(2, new Float32Array(960));
  engine.play(1, new Float32Array(960));
  engine.setStreamMuted(1, true);
  engine.setStreamMuted(2, false);
  engine.setStreamVolumeDb(2, -10);
  await tick();
  const batch = messages.at(-1);
  assert.equal(batch.type, "pushBatch");
  assert.deepEqual(batch.items.map(item => [item.streamId, item.muted, item.volume]), [
    [1, true, 1],
    [2, false, 10 ** (-10 / 20)],
    [1, true, 1],
  ]);
});

test("channel change discards pending playback and keeps local speaker preferences", async () => {
  const engine = engineWithContext();
  const messages = [];
  engine._playNode = { port: { postMessage: message => messages.push(message) } };
  engine.setStreamMuted(1, true);
  engine.play(1, new Float32Array(960).fill(-0.25));
  engine.resetPlayback({ keepSettings: true });
  engine.play(1, new Float32Array(960).fill(0.25));
  await tick();
  assert.deepEqual(messages.map(message => message.type), ["settings", "clear", "pushBatch"]);
  assert.equal(messages.at(-1).items.length, 1);
  assert.equal(messages.at(-1).items[0].muted, true);
  assert.equal(messages.at(-1).items[0].samples[0], 0.25);
  engine.resetPlayback();
  engine.play(1, new Float32Array(960));
  await tick();
  assert.equal(messages.at(-1).items[0].muted, false);
});

test("priority speaker attenuation normalizes ids, clamps dB, and posts gain", () => {
  const engine = engineWithContext();
  const messages = [];
  engine._playNode = { port: { postMessage: message => messages.push(message) } };
  const check = (ids, db, expectedIds, expectedAttenuation) => {
    engine.setPrioritySpeakerAttenuation(ids, db);
    assert.deepEqual([...engine._prioritySpeakers], expectedIds);
    assert.ok(Math.abs(engine._prioritySpeakerAttenuation - expectedAttenuation) < 1e-12);
    const message = messages.at(-1);
    assert.equal(message.type, "priority");
    assert.deepEqual(message.speakers, expectedIds);
    assert.ok(Math.abs(message.attenuation - expectedAttenuation) < 1e-12);
  };

  check([7, "8", 7], -18, ["7", "8"], 10 ** (-18 / 20));
  check([5], 6, ["5"], 1);
  for (const invalid of [NaN, Infinity, -Infinity, "bad", undefined]) {
    check([5], invalid, ["5"], 1);
  }
  check([5], -120, ["5"], 10 ** (-100 / 20));
  check([5], -100, ["5"], 10 ** (-100 / 20));
  check([], -18, [], 1);
});

test("priority speaker state set before output initialization is replayed to the worklet", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  try {
    const engine = new AudioEngine();
    engine.setPrioritySpeakerAttenuation([2, "3", 2], -18);
    assert.equal(engine._playNode, undefined);

    assert.equal(await engine.initOutput(), true);
    const playbackNode = environment.workletNodes.find(node => node.name === "ts-playback");
    assert.ok(playbackNode);
    assert.deepEqual(
      playbackNode.port.messages.find(message => message.type === "priority"),
      {
        type: "priority",
        speakers: ["2", "3"],
        attenuation: 10 ** (-18 / 20),
      },
    );
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("fallback mixer applies priority attenuation with member settings and reset clears it", async () => {
  const environment = fakeOutputEnvironment();
  try {
    const engine = new AudioEngine();
    engine.setPrioritySpeakerAttenuation([1], -12);
    assert.equal(await engine.initOutput(), true);
    const mixer = engine._fallbackMixer;
    const attenuation = 10 ** (-12 / 20);
    assert.deepEqual([...mixer.prioritySpeakers], ["1"]);
    assert.ok(Math.abs(mixer.attenuation - attenuation) < 1e-12);

    const render = (streamId, settings, packets = 3) => {
      for (let i = 0; i < packets; i++) {
        mixer.push(streamId, new Float32Array(960).fill(0.4), settings);
      }
      const output = new Float32Array(960 * packets);
      mixer.mix(output);
      return output;
    };
    assert.ok(Math.abs(render(1, { volume: 0.5, muted: false })[0] - 0.2) < 1e-7);
    assert.ok(
      Math.abs(render(2, { volume: 0.5, muted: false })[0] - 0.2 * attenuation) < 1e-7,
    );
    assert.equal(render(3, { volume: 2, muted: true })[0], 0);

    engine.setPrioritySpeakerAttenuation([], -12);
    // Stream 2 ran dry while stream 3 played, raising its target by one packet.
    assert.equal(mixer.streams.get(2).target, 3840);
    assert.ok(Math.abs(render(2, { volume: 0.5, muted: false }, 4)[0] - 0.2) < 1e-7);

    engine.setPrioritySpeakerAttenuation([1], -12);
    engine.setStreamVolumeDb(2, -6);
    for (let i = 0; i < 4; i++) {
      engine.play(2, new Float32Array(960).fill(0.4));
    }
    const recordedClients = [];
    const withVolumeDb = new Float32Array(3840);
    mixer.mix(withVolumeDb, {
      recordClients: true,
      client(streamId, samples, settings, startFrame) {
        recordedClients.push({ streamId, samples, settings, startFrame });
      },
    }, 0);
    assert.ok(
      Math.abs(
        withVolumeDb[0] - 0.4 * 10 ** (-6 / 20) * attenuation,
      ) < 1e-7,
    );
    assert.equal(recordedClients.length, 4);
    assert.ok(recordedClients.every(entry => entry.streamId === 2));
    assert.ok(recordedClients.every(entry => Math.abs(entry.samples[0] - 0.4) < 1e-7));

    engine.resetPlayback({ keepSettings: true });
    assert.equal(mixer.prioritySpeakers.size, 0);
    assert.equal(mixer.attenuation, 1);
    assert.equal(engine._prioritySpeakers.size, 0);
    assert.equal(engine._prioritySpeakerAttenuation, 1);
    assert.equal(engine._streamSettings.has(2), true);

    for (let i = 0; i < 3; i++) {
      engine.play(2, new Float32Array(960).fill(0.4));
    }
    const restored = new Float32Array(2880);
    mixer.mix(restored);
    assert.ok(Math.abs(restored[0] - 0.4 * 10 ** (-6 / 20)) < 1e-7);
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("resetPlayback clears transient priority state without an extra message or lost member settings", () => {
  const engine = engineWithContext();
  const messages = [];
  engine._playNode = { port: { postMessage: message => messages.push(message) } };
  engine.setStreamMuted(1, true);
  engine.setPrioritySpeakerAttenuation([7], -18);
  messages.length = 0;

  engine.resetPlayback({ keepSettings: true });

  assert.deepEqual(messages.map(message => message.type), ["clear"]);
  assert.equal(engine._prioritySpeakers.size, 0);
  assert.equal(engine._prioritySpeakerAttenuation, 1);
  assert.equal(engine._streamSettings.get(1).muted, true);
  engine.resetPlayback();
  assert.equal(engine._streamSettings.size, 0);
});

test("audio test playback uses an isolated compressor and output chain", () => {
  const engine = engineWithContext();
  const connected = [];
  const source = {
    buffer: null,
    loop: false,
    connect(node) {
      connected.push(node);
    },
    start() {
      this.started = true;
    },
    stop() {
      this.stopped = true;
    },
    disconnect() {},
  };
  engine._audioTestPlaybackAgc = { name: "audio-test-agc" };
  engine._audioTestPlaybackGain = { name: "audio-test-gain" };
  engine.ctx.createBuffer = (_channels, length, sampleRate) => ({
    duration: length / sampleRate,
    copyToChannel() {},
  });
  engine.ctx.createBufferSource = () => source;

  assert.equal(engine.startAudioTestPlayback(new Float32Array(4800)), true);

  assert.equal(source.loop, true);
  assert.equal(source.started, true);
  assert.deepEqual(connected, [engine._audioTestPlaybackAgc]);
  assert.notEqual(engine._audioTestPlaybackAgc, engine._playbackAgc);
  assert.equal(engine.stopAudioTestPlayback(), true);
  assert.equal(source.stopped, true);
});

test("output processing configures the live and audio-test compressors separately", () => {
  const engine = engineWithContext();
  const calls = [];
  const compressor = name => ({
    threshold: { setTargetAtTime: value => calls.push([name, "threshold", value]) },
    knee: { setTargetAtTime: () => {} },
    ratio: { setTargetAtTime: () => {} },
    attack: { setTargetAtTime: () => {} },
    release: { setTargetAtTime: () => {} },
  });
  engine.ctx.currentTime = 10;
  engine._playbackAgc = compressor("live");
  engine._audioTestPlaybackAgc = compressor("test");

  engine.setOutputProcessing({ automaticGainControl: false });

  assert.deepEqual(calls, [
    ["live", "threshold", 0],
    ["test", "threshold", 0],
  ]);
});

test("audio test playback resamples captured 48 kHz PCM to the output context rate", () => {
  const engine = engineWithContext();
  let copiedSamples = null;
  const source = {
    buffer: null,
    loop: false,
    connect() {},
    start() {},
    stop() {},
    disconnect() {},
  };
  engine.ctx.sampleRate = 24000;
  engine.ctx.createBuffer = (_channels, length, sampleRate) => ({
    duration: length / sampleRate,
    copyToChannel(samples) {
      copiedSamples = samples;
    },
  });
  engine.ctx.createBufferSource = () => source;
  engine._audioTestPlaybackAgc = {};
  engine._audioTestPlaybackGain = {};

  assert.equal(engine.startAudioTestPlayback(new Float32Array(4800)), true);

  assert.equal(copiedSamples.length, 2400);
});

test("dispose rejects and stops a capture request that completes later", async () => {
  const request = deferred();
  setMediaDevices(async () => request.promise);
  const engine = engineWithContext();
  const result = engine.setCaptureDevice("late");
  await tick();

  engine.dispose();
  const lateStream = mediaStream("late");
  request.resolve(lateStream);

  assert.equal(await result, false);
  assert.equal(lateStream.track.stopped, true);
  assert.equal(engine._stream, null);
});

test("a late microphone request after initialization timeout is stopped and cannot replace state", async () => {
  const request = deferred();
  setMediaDevices(async () => request.promise);
  const engine = engineWithContext();
  engine._captureNode = null;
  engine._micProc = null;
  engine._workletsReady = false;

  const result = await engine.initCapture({ timeoutMs: 5 });
  assert.equal(result, false);
  assert.match(engine.micError.message, /timed out/);
  const lateStream = mediaStream("late");
  request.resolve(lateStream);
  await tick();

  assert.equal(lateStream.track.stopped, true);
  assert.equal(engine._stream, null);
  assert.equal(engine.micAvailable, false);
});

test("retry can switch input while the timed-out permission prompt is still open", async () => {
  const request = deferred();
  const recovered = mediaStream("usb");
  let calls = 0;
  setMediaDevices(async () => ++calls === 1 ? request.promise : recovered);
  const engine = engineWithContext();

  assert.equal(await engine.initCapture({ timeoutMs: 5 }), false);
  const retry = engine.setCaptureDevice("usb");
  await tick();
  assert.equal(calls, 2);
  assert.equal(await retry, true);

  const late = mediaStream("late");
  request.resolve(late);
  await tick();
  assert.equal(late.track.stopped, true);
  assert.equal(engine._stream, recovered);
  assert.equal(engine.micAvailable, true);
});

test("retry after a constraint timeout is independent of the stopped track", async () => {
  const pending = deferred();
  const first = mediaStream("first");
  first.track.applyConstraints = () => pending.promise;
  const recovered = mediaStream("usb");
  let calls = 0;
  setMediaDevices(async () => ++calls === 1 ? first : recovered);
  const engine = engineWithContext();
  assert.equal(await engine.initCapture({ timeoutMs: 5 }), false);
  assert.equal(first.track.stopped, true);
  let ready = false;
  const retry = engine.setCaptureDevice("usb").then(result => { ready = result; });
  await tick();
  assert.equal(ready, true);
  pending.resolve();
  await retry;
  await tick();
  assert.equal(engine._stream, recovered);
  assert.equal(engine.micAvailable, true);
});

test("output initialization becomes available without waiting for microphone permission", async () => {
  let captureRequests = 0;
  setMediaDevices(async () => {
    captureRequests += 1;
    return new Promise(() => {});
  });
  const previousWindow = globalThis.window;
  const previousAudioWorkletNode = globalThis.AudioWorkletNode;
  globalThis.window = {
    ...previousWindow,
    AudioContext: class FakeAudioContext {
      constructor() {
        this.currentTime = 0;
        this.sampleRate = 48000;
        this.state = "running";
        this.destination = {};
      }

      createGain() {
        return {
          gain: {
            value: 1,
            setTargetAtTime() {},
          },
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
          connect() {},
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
    },
  };
  delete globalThis.AudioWorkletNode;
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initOutput(), true);
    assert.deepEqual(engine.getClientStateAvailability(), {
      inputHardware: false,
      outputHardware: true,
    });
    assert.equal(captureRequests, 0);
    engine.dispose();
  } finally {
    globalThis.window = previousWindow;
    if (previousAudioWorkletNode === undefined) delete globalThis.AudioWorkletNode;
    else globalThis.AudioWorkletNode = previousAudioWorkletNode;
  }
});

test("capture timeout prevents microphone access when output initialization arrives late", async () => {
  const workletReady = deferred();
  let captureRequests = 0;
  setMediaDevices(async () => {
    captureRequests += 1;
    return mediaStream("late-output-mic");
  });
  const previousWindow = globalThis.window;
  const previousAudioWorkletNode = globalThis.AudioWorkletNode;
  globalThis.window = {
    ...previousWindow,
    AudioContext: class SlowAudioContext {
      constructor() {
        this.currentTime = 0;
        this.sampleRate = 48000;
        this.state = "running";
        this.destination = {};
        this.audioWorklet = {
          addModule: () => workletReady.promise,
        };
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
          connect() {},
          disconnect() {},
        };
      }

      async close() {}
    },
  };
  globalThis.AudioWorkletNode = class FakeAudioWorkletNode {
    constructor() {
      this.port = { onmessage: null, postMessage() {} };
    }

    connect() { return this; }
    disconnect() {}
  };
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initCapture({ timeoutMs: 5 }), false);
    workletReady.resolve();
    await tick();
    await tick();

    assert.equal(captureRequests, 0);
    assert.equal(engine._stream, null);
    engine.dispose();
  } finally {
    globalThis.window = previousWindow;
    if (previousAudioWorkletNode === undefined) delete globalThis.AudioWorkletNode;
    else globalThis.AudioWorkletNode = previousAudioWorkletNode;
  }
});

function timerHarness() {
  let nextId = 0;
  const jobs = [];
  return {
    jobs,
    setTimer(callback, delay) {
      const job = { id: ++nextId, callback, delay, cleared: false };
      jobs.push(job);
      return job.id;
    },
    clearTimer(id) {
      const job = jobs.find(entry => entry.id === id);
      if (job) job.cleared = true;
    },
    active(delay) {
      return jobs.find(job => !job.cleared && job.delay === delay);
    },
  };
}

test("initial audio sync trusts only known self fields and never overwrites a local transition", () => {
  const timers = timerHarness();
  const sent = [];
  const member = {
    isSelf: true, id: 7, uid: "self",
    inputMuted: false, outputMuted: false, inputHardware: true, outputHardware: true, isRecording: false,
  };
  const state = {
    client_input_muted: false,
    client_output_muted: false,
    client_input_hardware: true,
    client_output_hardware: true,
    client_is_recording: false,
  };
  const sync = new ReliableAudioClientStateSync({
    sendState(request) { sent.push(request); return true; },
    isConnected: () => true,
    generation: () => 1,
    getState: () => state,
    getFields: () => Object.keys(state),
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });
  const observe = entry => sync.observeInitialState(entry, 7, "self");
  observe(member);
  sync.sync();
  assert.equal(sent.length, 0);
  state.client_is_recording = true;
  sync.sync();
  assert.deepEqual(sent[0].changes, { client_is_recording: true });
  observe(member);
  sync.sync();
  assert.equal(sent.length, 1);
  sync.acknowledge({ requestId: sent[0].requestId, error: "524" });
  observe({ ...member, isRecording: true });
  timers.active(1_000).callback();
  assert.deepEqual(sent[1].changes, state);

  sync.reset();
  state.client_is_recording = false;
  state.client_input_muted = true;
  observe({ ...member, outputHardware: undefined, isRecording: null });
  sync.sync();
  assert.deepEqual(sent.at(-1).changes, {
    client_input_muted: true, client_output_hardware: true, client_is_recording: false,
  });
  for (const other of [undefined, { ...member, id: 8 }, { ...member, uid: "old" }, { ...member, isSelf: false }]) {
    sync.reset();
    observe(other);
    sync.sync();
    assert.deepEqual(sent.at(-1).changes, state);
  }
});

test("audio client state acknowledges failures and retries a full snapshot", () => {
  const timers = timerHarness();
  let generation = 1;
  let connected = true;
  const sent = [];
  const state = {
    client_input_muted: false,
    client_output_muted: false,
    client_input_hardware: true,
    client_output_hardware: true,
  };
  const synchronizer = new ReliableAudioClientStateSync({
    sendState: request => {
      sent.push(request);
      return true;
    },
    isConnected: () => connected,
    generation: () => generation,
    getState: () => state,
    getFields: () => Object.keys(state),
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  assert.equal(synchronizer.sync(state), true);
  assert.equal(synchronizer.acknowledge({ requestId: sent[0].requestId, error: "failed" }), false);
  const retry = timers.active(1_000);
  assert.ok(retry);
  state.client_input_hardware = false;
  assert.equal(synchronizer.sync(state), false);
  state.client_output_muted = true;
  assert.equal(synchronizer.sync(state), false);
  assert.equal(sent.length, 1);
  retry.cleared = true;
  retry.callback();

  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1].changes, state);
  assert.equal(synchronizer.acknowledge({ requestId: sent[1].requestId }), true);

  assert.equal(synchronizer.acknowledge({ requestId: 999, error: "unknown" }), false);
  state.client_input_muted = true;
  assert.equal(synchronizer.sync(state), true);
  const pendingFromOldGeneration = sent[2].requestId;
  generation += 1;
  assert.equal(
    synchronizer.acknowledge({ requestId: pendingFromOldGeneration, error: "old response" }),
    false,
  );
  assert.equal(timers.active(1_000), undefined);
  connected = false;
  assert.equal(synchronizer.sync(state), false);
});

test("audio client state backs off anti-flood retries and restores normal retry timing", () => {
  const timers = timerHarness();
  const sent = [];
  const state = {
    client_input_muted: false,
    client_output_muted: false,
    client_input_hardware: true,
    client_output_hardware: true,
  };
  const synchronizer = new ReliableAudioClientStateSync({
    sendState: request => {
      sent.push(request);
      return true;
    },
    isConnected: () => true,
    generation: () => 1,
    getState: () => state,
    getFields: () => Object.keys(state),
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  assert.equal(synchronizer.sync(state), true);
  assert.equal(
    synchronizer.acknowledge({
      requestId: sent[0].requestId,
      error: "TeamSpeak server error: client is flooding (id=524)",
    }),
    false,
  );
  assert.equal(timers.active(1_000), undefined);
  const floodRetry = timers.active(12_000);
  assert.ok(floodRetry);

  state.client_input_hardware = false;
  assert.equal(synchronizer.sync(state), false);
  state.client_output_muted = true;
  assert.equal(synchronizer.sync(state), false);
  assert.equal(sent.length, 1);
  floodRetry.cleared = true;
  floodRetry.callback();

  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1].changes, state);
  assert.equal(synchronizer.acknowledge({ requestId: sent[1].requestId }), true);

  state.client_input_muted = true;
  assert.equal(synchronizer.sync(state), true);
  assert.equal(
    synchronizer.acknowledge({
      requestId: sent[2].requestId,
      error: { code: 524, message: "TeamSpeak server error: client is flooding (id=524)" },
    }),
    false,
  );
  const objectErrorRetry = timers.active(12_000);
  assert.ok(objectErrorRetry);
  objectErrorRetry.cleared = true;
  objectErrorRetry.callback();
  assert.equal(synchronizer.acknowledge({ requestId: sent[3].requestId }), true);

  state.client_input_muted = false;
  assert.equal(synchronizer.sync(state), true);
  assert.equal(
    synchronizer.acknowledge({ requestId: sent[4].requestId, error: "failed" }),
    false,
  );
  assert.ok(timers.active(1_000));
});

test("adaptive jitter setting and pending packet loss replay to the worklet and fallback after initialization", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  try {
    const engine = new AudioEngine();
    assert.equal(engine._adaptiveJitterDepth, true);
    engine.setAdaptiveJitterDepth(false);
    engine.noteVoicePacketLoss(8);
    assert.equal(engine._pendingVoicePacketLoss.size, 0);
    engine.setAdaptiveJitterDepth(true);
    engine.noteVoicePacketLoss(9);
    engine.noteVoicePacketLoss(9);
    engine.noteVoicePacketLoss(10);
    assert.equal(engine._playNode, undefined);
    assert.equal(engine._pendingVoicePacketLoss.get(9), 2);
    assert.equal(engine._pendingVoicePacketLoss.get(10), 1);

    assert.equal(await engine.initOutput(), true);
    const playbackNode = environment.workletNodes.find(node => node.name === "ts-playback");
    assert.ok(playbackNode);
    const resilience = playbackNode.port.messages.filter(message => message.type === "resilience");
    assert.equal(resilience.at(-1).adaptiveJitterDepth, true);
    const packetLoss = playbackNode.port.messages.filter(message => message.type === "packetLoss");
    assert.deepEqual(packetLoss.map(message => message.streamId), [9, 9, 10]);
    assert.equal(engine._pendingVoicePacketLoss.size, 0);
    assert.equal(engine._fallbackMixer.pendingLossBoosts.get(9), 1920);
    assert.equal(engine._fallbackMixer.pendingLossBoosts.get(10), 960);
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("adaptive jitter disabled before initialization is replayed without queuing packet loss", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  try {
    const engine = new AudioEngine();
    engine.setAdaptiveJitterDepth(false);
    engine.noteVoicePacketLoss(4);
    assert.equal(engine._pendingVoicePacketLoss.size, 0);

    assert.equal(await engine.initOutput(), true);
    const playbackNode = environment.workletNodes.find(node => node.name === "ts-playback");
    assert.ok(playbackNode);
    const resilience = playbackNode.port.messages.filter(message => message.type === "resilience");
    assert.equal(resilience.at(-1).adaptiveJitterDepth, false);
    assert.equal(playbackNode.port.messages.some(message => message.type === "packetLoss"), false);
    assert.equal(engine._fallbackMixer.adaptiveJitterDepth, false);
    assert.equal(engine._fallbackMixer.pendingLossBoosts.size, 0);
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("live packet loss messages update worklet and fallback, and lifecycle cleanup clears pending state", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initOutput(), true);
    const playbackNode = environment.workletNodes.find(node => node.name === "ts-playback");
    assert.ok(playbackNode);
    playbackNode.port.messages.length = 0;

    engine.noteVoicePacketLoss(12);
    assert.deepEqual(playbackNode.port.messages.at(-1), { type: "packetLoss", streamId: 12 });
    assert.equal(engine._fallbackMixer.pendingLossBoosts.has(12), true);

    engine.removeStream(12);
    assert.deepEqual(playbackNode.port.messages.at(-1), { type: "remove", streamId: 12 });
    assert.equal(engine._fallbackMixer.pendingLossBoosts.has(12), false);
    assert.equal(engine._pendingVoicePacketLoss.has(12), false);

    engine.noteVoicePacketLoss(13);
    engine.resetPlayback({ keepSettings: true });
    assert.deepEqual(playbackNode.port.messages.at(-1), { type: "clear" });
    assert.equal(engine._fallbackMixer.pendingLossBoosts.size, 0);
    assert.equal(engine._pendingVoicePacketLoss.size, 0);

    engine.noteVoicePacketLoss(14);
    assert.equal(engine._fallbackMixer.pendingLossBoosts.has(14), true);
    engine.dispose();
    assert.deepEqual(playbackNode.port.messages.at(-1), { type: "clear" });
    assert.equal(engine._pendingVoicePacketLoss.size, 0);
    assert.equal(engine._fallbackMixer.pendingLossBoosts.size, 0);
  } finally {
    environment.restore();
  }
});

test("removeStream and resetPlayback clear pending loss before worklet initialization", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  try {
    const engine = new AudioEngine();
    engine.noteVoicePacketLoss(1);
    engine.noteVoicePacketLoss(2);
    engine.removeStream(1);
    assert.equal(engine._pendingVoicePacketLoss.has(1), false);
    assert.equal(engine._pendingVoicePacketLoss.has(2), true);
    engine.resetPlayback();
    assert.equal(engine._pendingVoicePacketLoss.size, 0);
    engine.noteVoicePacketLoss(3);

    assert.equal(await engine.initOutput(), true);
    const playbackNode = environment.workletNodes.find(node => node.name === "ts-playback");
    assert.ok(playbackNode);
    const packetLoss = playbackNode.port.messages.filter(message => message.type === "packetLoss");
    assert.deepEqual(packetLoss.map(message => message.streamId), [3]);
    assert.equal(engine._pendingVoicePacketLoss.size, 0);
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("capture pipeline requests stereo input and syncs Music mode to the worklet", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  let constraints = null;
  setMediaDevices(async request => {
    constraints = request;
    return mediaStream("stereo-worklet");
  });
  try {
    const engine = new AudioEngine();
    assert.equal(await engine.initOutput(), true);
    engine.setCaptureChannels(2);
    assert.equal(await engine.setCaptureDevice("stereo-worklet"), true);

    const capture = environment.workletNodes.find(node => node.name === "ts-capture");
    assert.ok(capture, "capture worklet must be created");
    assert.equal(capture.options.channelCount, 2);
    assert.equal(capture.options.channelCountMode, "explicit");
    assert.equal(capture.options.channelInterpretation, "speakers");
    assert.deepEqual(capture.port.messages, [
      { type: "channels", channels: 2 },
      { type: "reset" },
    ]);
    assert.deepEqual(constraints.audio.channelCount, { ideal: 2 });
    assert.equal(engine._captureChannels, 2);
    engine.dispose();
  } finally {
    environment.restore();
  }
});

test("stereo capture keeps interleaved frames for encoding while local taps stay mono", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine._micPreprocessor = null;
  engine.micEnabled = true;
  engine.vadEnabled = false;
  engine.setCaptureChannels(2);
  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));

  const stereo = new Float32Array(1_920);
  for (let frame = 0; frame < 960; frame += 1) {
    stereo[frame * 2] = 0.4;
    stereo[frame * 2 + 1] = -0.2;
  }

  engine.startAudioTestCapture();
  engine._processMic(stereo, 0);
  assert.equal(transmitted.length, 0);
  const monitored = engine.stopAudioTestCapture();
  assert.equal(monitored.length, 960);
  assert.ok(monitored.every(sample => Math.abs(sample - 0.1) < 1e-7));

  const recorded = [];
  engine._recordingTap = {
    capture(samples, startFrame) {
      recorded.push({ samples, startFrame });
    },
  };
  engine._processMic(stereo, 2);
  assert.equal(transmitted.length, 1);
  assert.equal(transmitted[0].length, 1_920);
  assert.ok(Math.abs(transmitted[0][0] - 0.4) < 1e-6);
  assert.ok(Math.abs(transmitted[0][1] + 0.2) < 1e-6);
  assert.ok(Math.abs(transmitted[0][1_918] - 0.4) < 1e-6);
  assert.ok(Math.abs(transmitted[0][1_919] + 0.2) < 1e-6);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].samples.length, 960);
  assert.ok(recorded[0].samples.every(sample => Math.abs(sample - 0.1) < 1e-7));
  assert.equal(recorded[0].startFrame, 96_000);

  engine.ptt = true;
  engine.pttHeld = false;
  engine._processMic(stereo, 2.02);
  assert.equal(transmitted.length, 1);
  engine.pttHeld = true;
  engine._processMic(stereo, 2.04);
  assert.equal(transmitted.length, 2);
  engine.dispose();
});

test("stereo microphone resampling keeps independent Speex state for left and right", () => {
  const engine = engineWithContext();
  engine._sourceRate = 44100;
  const expectedLeft = new StreamingResampler(44100, 48000);
  const expectedRight = new StreamingResampler(44100, 48000);
  const blocks = [127, 128, 129, 64, 257];
  let inputIndex = 0;
  let blockIndex = 0;
  for (let call = 0; call < 60; call += 1) {
    const length = blocks[blockIndex++ % blocks.length];
    const left = new Float32Array(length);
    const right = new Float32Array(length);
    const interleaved = new Float32Array(length * 2);
    for (let index = 0; index < length; index += 1) {
      const position = inputIndex + index;
      left[index] = 0.6 * Math.sin(2 * Math.PI * 440 * position / 44100);
      right[index] = 0.3 * Math.sin(2 * Math.PI * 1100 * position / 44100);
      interleaved[index * 2] = left[index];
      interleaved[index * 2 + 1] = right[index];
    }
    inputIndex += length;
    const expectedLeftOutput = expectedLeft.process(left);
    const expectedRightOutput = expectedRight.process(right);
    const actual = engine._resampleMic(interleaved, 2);
    assert.equal(actual.length, expectedLeftOutput.length * 2);
    for (let frame = 0; frame < expectedLeftOutput.length; frame += 1) {
      assert.equal(actual[frame * 2], expectedLeftOutput[frame]);
      assert.equal(actual[frame * 2 + 1], expectedRightOutput[frame]);
    }
  }
  assert.equal(engine._micResamplerChannels, 2);
  assert.ok(engine._micResampler);
  assert.ok(engine._micResamplerRight);
  assert.notEqual(engine._micResampler, engine._micResamplerRight);
  engine.dispose();
  expectedLeft.dispose();
  expectedRight.dispose();
});

test("mode changes discard a partial capture frame before emitting the new channel layout", () => {
  const engine = engineWithContext();
  engine._sourceRate = 48000;
  engine._micPreprocessor = null;
  engine.micEnabled = true;
  engine.vadEnabled = false;
  engine.setCaptureChannels(2);
  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));

  engine._processMic(new Float32Array(960).fill(0.75), 0);
  assert.equal(engine._micFill, 960);
  assert.equal(transmitted.length, 0);

  engine.setCaptureChannels(1);
  assert.equal(engine._micFill, 0);
  engine._processMic(new Float32Array(960).fill(0.1), 0.02);
  assert.equal(transmitted.length, 1);
  assert.equal(transmitted[0].length, 960);
  assert.ok(transmitted[0].every(sample => Math.abs(sample - 0.1) < 1e-6));
  engine.dispose();
});

test("ScriptProcessor fallback preserves stereo Music frames and downmixes Voice frames", async () => {
  setMediaDevices(async () => mediaStream("fallback-mic"));
  const engine = engineWithContext();
  engine._captureNode = null;
  engine._micProc = null;
  engine._workletsReady = false;
  engine._sourceRate = 48000;
  engine._micPreprocessor = null;
  engine.micEnabled = true;
  engine.vadEnabled = false;
  engine.setCaptureChannels(2);
  assert.equal(await engine.setCaptureDevice("fallback-mic"), true);
  assert.ok(engine._micProc);

  const transmitted = [];
  engine.setOnMicFrame(frame => transmitted.push(frame));
  const left = new Float32Array(1_024).fill(0.4);
  const right = new Float32Array(1_024).fill(-0.2);
  const inputBuffer = {
    numberOfChannels: 2,
    duration: 1_024 / 48000,
    getChannelData(channel) {
      return channel === 0 ? left : right;
    },
  };
  engine._micProc.onaudioprocess({
    inputBuffer,
    playbackTime: 1_024 / 48000,
  });
  assert.equal(transmitted.length, 1);
  assert.equal(transmitted[0].length, 1_920);
  assert.ok(Math.abs(transmitted[0][0] - 0.4) < 1e-6);
  assert.ok(Math.abs(transmitted[0][1] + 0.2) < 1e-6);

  engine.setCaptureChannels(1);
  engine._micProc.onaudioprocess({
    inputBuffer,
    playbackTime: 2 * 1_024 / 48000,
  });
  assert.equal(transmitted.length, 2);
  assert.equal(transmitted[1].length, 960);
  assert.ok(transmitted[1].every(sample => Math.abs(sample - 0.1) < 1e-7));
  engine.dispose();
});

test("AEC3 owns capture echo cancellation and stays aligned across toggles and device switches", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  let constraints = null;
  setMediaDevices(async request => {
    constraints = request;
    const stream = mediaStream("aec-mic", { echoCancellation: true });
    stream.track.getSettings = () => ({
      deviceId: "aec-mic",
      echoCancellation:
        stream.track.applyConstraintsCalls.at(-1)?.echoCancellation ?? true,
    });
    return stream;
  });
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.echoCancellation = true;
    engine.setInputProcessing({ captureAutomaticGainControl: false });
    assert.equal(await engine.initOutput(), true);

    const aecNode = environment.workletNodes.find(node => node.name === "ts-aec");
    assert.ok(aecNode, "AEC3 worklet node must be created");
    assert.ok(aecNode.options.processorOptions.module instanceof WebAssembly.Module);
    assert.equal(aecNode.options.processorOptions.enabled, true);
    assert.equal(aecNode.options.processorOptions.channels, 1);
    assert.equal(engine._aecActive, true);
    assert.equal(engine._aecLatencySamples, 910);
    assert.equal(engine.getCaptureProcessingStatus().echoCancellationEngine, "webrtc-aec3");
    assert.ok(engine._aecReference.connections.some(connection =>
      connection.destination === aecNode && connection.input === 1
    ));

    assert.equal(await engine.setCaptureDevice("aec-mic"), true);
    const captureNode = environment.workletNodes.find(node => node.name === "ts-capture");
    assert.ok(captureNode);
    assert.equal(constraints.audio.echoCancellation, false);
    assert.ok(aecNode.connections.some(connection =>
      connection.destination === captureNode && connection.input === 0
    ));
    assert.ok(engine._micSource.connections.some(connection =>
      connection.destination === aecNode && connection.input === 0
    ));
    assert.deepEqual(captureNode.port.messages.slice(0, 3), [
      { type: "channels", channels: 1 },
      { type: "latency", samples: 910 },
      { type: "reset" },
    ]);
    assert.equal(engine._stream.track.applyConstraintsCalls.at(-1).echoCancellation, false);
    assert.equal(engine.getCaptureProcessingStatus().echoCancellation, true);

    const recorded = [];
    engine._recordingTap = {
      capture(samples, startFrame) {
        recorded.push({ samples, startFrame });
      },
    };
    captureNode.port.onmessage({
      data: {
        type: "mic",
        samples: new Float32Array(960).fill(0.2),
        channels: 1,
        startTime: 1 - 910 / 48000,
      },
    });
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0].startFrame, 48000 - 910);
    engine._recordingTap = null;

    await engine.setOutputProcessing({ echoCancellation: false });
    assert.equal(engine._aecActive, false);
    assert.deepEqual(aecNode.port.messages.at(-1), { type: "enabled", enabled: false });
    assert.equal(captureNode.port.messages.filter(message => message.type === "latency").at(-1).samples, 0);
    assert.equal(engine.getCaptureProcessingStatus().echoCancellationEngine, null);
    assert.equal(engine.getCaptureProcessingStatus().echoCancellation, false);
    assert.equal(engine._stream.track.applyConstraintsCalls.at(-1).echoCancellation, false);

    await engine.setOutputProcessing({ echoCancellation: true });
    assert.equal(engine._aecActive, true);
    assert.deepEqual(aecNode.port.messages.at(-1), {
      type: "reset",
      enabled: true,
      channels: 1,
    });
    assert.equal(captureNode.port.messages.filter(message => message.type === "latency").at(-1).samples, 910);
    assert.equal(engine.getCaptureProcessingStatus().echoCancellationEngine, "webrtc-aec3");
    assert.equal(engine.getCaptureProcessingStatus().echoCancellation, true);

    const firstSource = engine._micSource;
    assert.equal(await engine.setCaptureDevice("aec-mic-2"), true);
    assert.equal(firstSource.disconnected, true);
    assert.ok(engine._micSource.connections.some(connection =>
      connection.destination === aecNode && connection.input === 0
    ));
    assert.deepEqual(aecNode.port.messages.at(-1), { type: "reset" });

    engine.suspendCapture();
    assert.equal(engine._micSource, null);
    assert.deepEqual(aecNode.port.messages.at(-1), { type: "reset" });
    engine.dispose();
    assert.deepEqual(aecNode.port.messages.at(-1), { type: "dispose" });
    assert.equal(aecNode.disconnected, true);
    assert.equal(engine._aecReference, null);
    engine = null;
  } finally {
    engine?.dispose();
    environment.restore();
  }
});

test("AEC3 worklet load failure keeps browser echo cancellation active", async () => {
  const previousWarn = console.warn;
  console.warn = () => {};
  const environment = fakeOutputEnvironment({
    worklet: true,
    failAecWorklet: true,
  });
  setMediaDevices(async () => mediaStream("browser-ec", {
    echoCancellation: true,
  }));
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.echoCancellation = true;
    assert.equal(await engine.initOutput(), true);
    assert.equal(engine._aecWorkletReady, false);
    assert.equal(engine._aecActive, false);
    assert.equal(await engine.setCaptureDevice("browser-ec"), true);

    const status = engine.getCaptureProcessingStatus();
    assert.equal(status.echoCancellationEngine, "browser");
    assert.equal(status.echoCancellation, true);
    assert.equal(status.echoCancellationSupported, true);
    assert.equal(engine._stream.track.applyConstraintsCalls.at(-1).echoCancellation, true);
    engine.dispose();
    engine = null;
  } finally {
    console.warn = previousWarn;
    engine?.dispose();
    environment.restore();
  }
});

test("AEC3 runtime errors fall back to browser constraints", async () => {
  const environment = fakeOutputEnvironment({ worklet: true });
  setMediaDevices(async () => mediaStream("fallback-ec", {
    echoCancellation: true,
  }));
  let engine = null;
  try {
    engine = new AudioEngine();
    engine.echoCancellation = true;
    assert.equal(await engine.initOutput(), true);
    assert.equal(await engine.setCaptureDevice("fallback-ec"), true);

    const aecNode = environment.workletNodes.find(node => node.name === "ts-aec");
    aecNode.port.onmessage({
      data: { type: "error", message: "AEC3 processing failed" },
    });
    await engine.whenCaptureConstraintsSettled();
    assert.equal(engine._aecActive, false);
    assert.equal(engine._aecError.message, "AEC3 processing failed");
    assert.equal(engine.getCaptureProcessingStatus().echoCancellationEngine, "browser");
    assert.equal(engine.getCaptureProcessingStatus().echoCancellation, true);
    assert.equal(engine._stream.track.applyConstraintsCalls.at(-1).echoCancellation, true);
    engine.dispose();
    engine = null;
  } finally {
    engine?.dispose();
    environment.restore();
  }
});

test("AEC3 and GMM VAD worklets resample 44.1 and 32 kHz contexts", async () => {
  for (const { sampleRate, latency } of [
    { sampleRate: 44100, latency: 840 },
    { sampleRate: 32000, latency: 610 },
  ]) {
    const environment = fakeOutputEnvironment({
      worklet: true,
      sampleRate,
    });
    let constraints = null;
    setMediaDevices(async request => {
      constraints = request;
      const stream = mediaStream(`aec-${sampleRate}`, { echoCancellation: true });
      stream.track.getSettings = () => ({
        deviceId: `aec-${sampleRate}`,
        echoCancellation:
          stream.track.applyConstraintsCalls.at(-1)?.echoCancellation ?? true,
      });
      return stream;
    });
    let engine = null;
    try {
      engine = new AudioEngine();
      engine.echoCancellation = true;
      engine.setInputProcessing({ captureAutomaticGainControl: false });
      assert.equal(await engine.initOutput(), true);

      const aecNode = environment.workletNodes.find(node => node.name === "ts-aec");
      assert.ok(aecNode, `${sampleRate} Hz must use the shared processing worklet`);
      assert.equal(aecNode.options.processorOptions.enabled, true);
      assert.equal(aecNode.options.processorOptions.vadEnabled, true);
      assert.equal(engine._aecActive, true);
      assert.equal(engine._aecLatencySamples, latency);
      assert.equal(engine._captureLatencySamples, latency);

      let status = engine.getCaptureProcessingStatus();
      assert.equal(status.echoCancellationEngine, "webrtc-aec3");
      assert.equal(status.aecLatencySamples, latency);
      assert.equal(status.vadEngine, "webrtc-gmm");
      assert.equal(status.vadExecution, "audio-worklet");

      assert.equal(await engine.setCaptureDevice(`aec-${sampleRate}`), true);
      const captureNode = environment.workletNodes.find(node => node.name === "ts-capture");
      assert.ok(captureNode);
      assert.equal(constraints.audio.echoCancellation, false);
      assert.deepEqual(captureNode.port.messages.slice(0, 3), [
        { type: "channels", channels: 1 },
        { type: "latency", samples: latency },
        { type: "reset" },
      ]);
      assert.ok(engine._micSource.connections.some(connection =>
        connection.destination === aecNode && connection.input === 0
      ));
      assert.ok(aecNode.connections.some(connection =>
        connection.destination === captureNode && connection.input === 0
      ));

      aecNode.port.onmessage({
        data: {
          type: "stats",
          latencySamples: latency,
          channels: 1,
          stats: { errors: 0 },
          channelStats: [{ errors: 0 }],
        },
      });
      status = engine.getCaptureProcessingStatus();
      assert.equal(status.aecStats.errors, 0);

      const generation = engine._vadGeneration;
      aecNode.port.onmessage({
        data: {
          type: "vad",
          generation,
          voice: true,
          stats: { errors: 0, voice: true },
        },
      });
      status = engine.getCaptureProcessingStatus();
      assert.equal(status.vadVoice, true);
      assert.equal(status.vadStats.voice, true);

      await engine.setOutputProcessing({ echoCancellation: false });
      assert.equal(engine._aecActive, false);
      assert.equal(engine._aecNode, aecNode);
      assert.equal(engine._vadWorkletActive, true);
      assert.equal(
        captureNode.port.messages.filter(message => message.type === "latency").at(-1).samples,
        0,
      );
      assert.ok(aecNode.port.messages.some(message =>
        message.type === "enabled" && message.enabled === false
      ));
      status = engine.getCaptureProcessingStatus();
      assert.equal(status.vadExecution, "audio-worklet");
      assert.equal(status.echoCancellationEngine, null);
      assert.equal(status.echoCancellation, false);

      await engine.setOutputProcessing({ echoCancellation: true });
      assert.equal(engine._aecActive, true);
      assert.equal(engine._aecLatencySamples, latency);
      assert.equal(
        captureNode.port.messages.filter(message => message.type === "latency").at(-1).samples,
        latency,
      );
      assert.equal(engine.getCaptureProcessingStatus().echoCancellationEngine, "webrtc-aec3");
      assert.equal(engine._stream.track.applyConstraintsCalls.at(-1).echoCancellation, false);

      aecNode.port.onmessage({
        data: { type: "error", message: "resampled AEC3 processing failed" },
      });
      await engine.whenCaptureConstraintsSettled();
      assert.equal(engine._aecActive, false);
      assert.equal(engine._aecError.message, "resampled AEC3 processing failed");
      assert.equal(engine.getCaptureProcessingStatus().echoCancellationEngine, "browser");
      assert.equal(engine.getCaptureProcessingStatus().vadExecution, "audio-worklet");
      assert.equal(engine._stream.track.applyConstraintsCalls.at(-1).echoCancellation, true);

      engine.dispose();
      assert.deepEqual(aecNode.port.messages.at(-1), { type: "dispose" });
      engine = null;
    } finally {
      engine?.dispose();
      environment.restore();
    }
  }
});
