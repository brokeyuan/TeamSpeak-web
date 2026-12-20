import assert from "node:assert/strict";
import test from "node:test";
import { AudioEngine } from "../public/js/audio.js";

globalThis.window = {
  dispatchEvent() {
    return true;
  },
};
globalThis.CustomEvent ??= class CustomEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolveValue, rejectValue) => {
    resolve = resolveValue;
    reject = rejectValue;
  });
  return { promise, resolve, reject };
}

function mediaStream(deviceId) {
  const track = {
    readyState: "live",
    stopped: false,
    async applyConstraints() {},
    getSettings() {
      return {
        deviceId,
        echoCancellation: false,
      };
    },
    stop() {
      this.stopped = true;
      this.readyState = "ended";
    },
  };
  return {
    track,
    getTracks: () => [track],
    getAudioTracks: () => [track],
  };
}

function engineWithContext(state = "running") {
  const engine = new AudioEngine();
  engine.ctx = {
    currentTime: 0,
    sampleRate: 48000,
    state,
    async resume() {
      this.resumeCalls = (this.resumeCalls ?? 0) + 1;
      this.state = "running";
    },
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
    createScriptProcessor() {
      return {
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

function setMediaDevices(getUserMedia) {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { mediaDevices: { getUserMedia } },
  });
}

const tick = () => new Promise(resolve => setImmediate(resolve));

test("capture routing defaults on and disabling it stops capture immediately", () => {
  const engine = engineWithContext();
  const stream = mediaStream("active");
  engine._stream = stream;
  engine._micSource = { disconnect() {} };
  engine.micAvailable = true;

  assert.equal(engine._captureRoutingAllowed, true);
  assert.equal(engine.setCaptureRoutingAllowed(false), false);
  assert.equal(stream.track.stopped, true);
  assert.equal(engine._stream, null);
  assert.equal(engine._micSource, null);
  assert.equal(engine.micAvailable, false);
});

test("disabled routing blocks direct capture and remembers the desired device", async () => {
  let calls = 0;
  setMediaDevices(async () => {
    calls += 1;
    return mediaStream("unexpected");
  });
  const engine = engineWithContext();

  assert.equal(engine.setCaptureRoutingAllowed(false), false);
  assert.equal(await engine.initCapture(), false);
  assert.equal(await engine.setCaptureDevice("desk-mic"), false);
  assert.equal(calls, 0);
  assert.equal(engine._requestedCaptureDeviceId, "desk-mic");
  assert.equal(engine.captureDeviceId, "");
});

test("allowing routing does not auto-capture and reselection uses the remembered device", async () => {
  const requestedDevices = [];
  setMediaDevices(async constraints => {
    requestedDevices.push(constraints.audio.deviceId.exact);
    return mediaStream(constraints.audio.deviceId.exact);
  });
  const engine = engineWithContext();

  engine.setCaptureRoutingAllowed(false);
  await engine.setCaptureDevice("desk-mic");
  assert.equal(requestedDevices.length, 0);

  assert.equal(engine.setCaptureRoutingAllowed(true), true);
  assert.equal(requestedDevices.length, 0);
  assert.equal(await engine.initCapture(), true);
  assert.deepEqual(requestedDevices, ["desk-mic"]);
  assert.equal(engine.captureDeviceId, "desk-mic");
  assert.equal(engine.micAvailable, true);
});

test("disabling routing invalidates and stops a late capture request", async () => {
  const request = deferred();
  setMediaDevices(async () => request.promise);
  const engine = engineWithContext();

  const capture = engine.setCaptureDevice("late-mic");
  await tick();
  engine.setCaptureRoutingAllowed(false);

  const stream = mediaStream("late-mic");
  request.resolve(stream);

  assert.equal(await capture, false);
  assert.equal(stream.track.stopped, true);
  assert.equal(engine._stream, null);
  assert.equal(engine.micAvailable, false);
});

test("frame processing stays blocked until routing is restored", () => {
  const engine = engineWithContext();
  const transmitted = [];
  engine._sourceRate = 48000;
  engine.micEnabled = true;
  engine.ptt = true;
  engine.pttHeld = true;
  engine.setOnMicFrame(frame => transmitted.push(frame));

  engine.setCaptureRoutingAllowed(false);
  engine._processMic(new Float32Array(960).fill(0.1), 0);
  assert.equal(transmitted.length, 0);

  engine.setCaptureRoutingAllowed(true);
  engine._processMic(new Float32Array(960).fill(0.1), 0);
  assert.equal(transmitted.length, 1);
});

test("output recovery resumes only an existing suspended context", async () => {
  const running = engineWithContext("running");
  assert.equal(await running.ensureOutputRunning(), true);
  assert.equal(running.ctx.resumeCalls, undefined);

  const suspended = engineWithContext("suspended");
  const originalContext = suspended.ctx;
  assert.equal(await suspended.ensureOutputRunning(), true);
  assert.equal(suspended.ctx, originalContext);
  assert.equal(originalContext.resumeCalls, 1);
  assert.equal(originalContext.state, "running");
});

test("output recovery handles rejection without changing the existing output chain", async () => {
  const engine = engineWithContext("suspended");
  const originalContext = engine.ctx;
  const originalAvailability = engine._playbackDeviceAvailable;
  const originalOutputError = engine.outputError;
  originalContext.resume = async () => {
    throw new Error("user gesture required");
  };

  assert.equal(await engine.ensureOutputRunning(), false);
  assert.equal(engine.ctx, originalContext);
  assert.equal(engine._playbackDeviceAvailable, originalAvailability);
  assert.equal(engine.outputError, originalOutputError);
});
