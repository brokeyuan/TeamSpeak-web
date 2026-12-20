import {
  loadSpeexModule,
  SpeexPreprocessor,
} from "../vendor/sapphi-red-speex-preprocess-wasm/speex-preprocess.js";

const FRAME_MS = 20;
const NOISE_SUPPRESS_DB = Object.freeze([-6, -12, -18, -24]);
const WASM_URL = new URL(
  "../vendor/sapphi-red-speex-preprocess-wasm/speex.wasm",
  import.meta.url,
);
const SPEEX_VAD_WARNING =
  "warning: The VAD has been replaced by a hack pending a complete rewrite";

let runtime = null;
let runtimePromise = null;

function validateSampleRate(sampleRate) {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new RangeError("Speex preprocessor sample rate must be a positive finite number");
  }
}

function normalizeDenoiserLevel(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.max(0, Math.min(NOISE_SUPPRESS_DB.length - 1, Math.round(number)));
}

function clampSample(value) {
  if (value < -1) return -1;
  if (value > 1) return 1;
  return Number.isFinite(value) ? value : 0;
}

async function loadNodeWasmBinary() {
  if (
    typeof process !== "object" ||
    typeof process.versions?.node !== "string"
  ) {
    return undefined;
  }
  const { readFile } = await import("node:fs/promises");
  return readFile(WASM_URL);
}

async function loadBrowserWasmBinary() {
  const response = await fetch(WASM_URL, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(
      `Unable to load Speex preprocessor WASM (${response.status})`,
    );
  }
  return new Uint8Array(await response.arrayBuffer());
}

function validateWasmBinary(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : new Uint8Array(input ?? []);
  if (bytes.byteLength === 0 || !WebAssembly.validate(bytes)) {
    throw new Error("Speex preprocessor WASM binary is invalid");
  }
  return bytes;
}

async function loadSpeexModuleWithoutVadWarning(options) {
  const originalConsoleError = console.error;
  const filteredConsoleError = (...args) => {
    if (args.length === 1 && args[0] === SPEEX_VAD_WARNING) return;
    Reflect.apply(originalConsoleError, console, args);
  };
  console.error = filteredConsoleError;
  try {
    return await loadSpeexModule(options);
  } finally {
    if (console.error === filteredConsoleError) {
      console.error = originalConsoleError;
    }
  }
}

export async function initializeSpeexPreprocessor(options = {}) {
  if (runtime) return runtime;
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const suppliedBinary = options.wasmBinary ?? await loadNodeWasmBinary();
      const wasmBinary = validateWasmBinary(
        suppliedBinary ?? await loadBrowserWasmBinary(),
      );
      const module = await loadSpeexModuleWithoutVadWarning({
        ...(options.locateFile ? { locateFile: options.locateFile } : {}),
        wasmBinary,
      });
      runtime = { module };
      return runtime;
    })().catch((error) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

export function getSpeexPreprocessorRuntime() {
  return runtime;
}

export function isSpeexPreprocessorReady() {
  return runtime !== null;
}

/**
 * Fixed-frame SpeexDSP capture processor with independent denoise and AGC
 * switches and a bounded, constant 20 ms latency. Arbitrary input block sizes
 * produce the same streamed output as one whole buffer, so capture callbacks
 * never need to align with the codec frame size.
 */
export class SpeexStreamingPreprocessor {
  constructor(sampleRate = 48000, options = {}) {
    validateSampleRate(sampleRate);
    const runtimeState = options.runtime ?? runtime;
    if (!runtimeState) {
      throw new Error("Speex preprocessor WASM has not been initialized");
    }

    this.sampleRate = sampleRate;
    this.frameSize = Math.max(1, Math.round(sampleRate * FRAME_MS / 1000));
    this.latencySamples = this.frameSize;
    this.engine = "speex";
    this.enabled = options.enabled === true;
    this.agc = options.agc === true;
    this.denoiserLevel = normalizeDenoiserLevel(options.denoiserLevel);
    this._runtime = runtimeState;
    this._module = runtimeState.module;
    this._native = null;
    this._inputFrame = new Float32Array(this.frameSize);
    this._inputFill = 0;
    this._outputChunks = [];
    this._outputAvailable = 0;
    this._warmupFrames = 1;
    this._disposed = false;
    this.latencyGeneration = 0;
    this._createNative();
  }

  get active() {
    return (this.enabled || this.agc) && !this._disposed;
  }

  get noiseSuppressDb() {
    return NOISE_SUPPRESS_DB[this.denoiserLevel];
  }

  configure(settings = {}) {
    if (this._disposed) return false;
    const previousActive = this.active;
    const previousEnabled = this.enabled;
    const previousAgc = this.agc;
    const previousLevel = this.denoiserLevel;
    if (typeof settings.enabled === "boolean") this.enabled = settings.enabled;
    if (typeof settings.agc === "boolean") this.agc = settings.agc;
    if (settings.denoiserLevel !== undefined) {
      this.denoiserLevel = normalizeDenoiserLevel(settings.denoiserLevel);
    }
    if (
      previousEnabled === this.enabled &&
      previousAgc === this.agc &&
      previousLevel === this.denoiserLevel
    ) {
      return this.active;
    }
    if (!this.active) {
      if (previousActive) this.flush();
      return false;
    }
    if (!previousActive) {
      this._recreateNative();
    } else {
      this._native.denoise = this.enabled;
      this._native.noiseSuppress = this.noiseSuppressDb;
      this._native.agc = this.agc;
      this._native.vad = false;
      this.flush();
    }
    return this.active;
  }

  process(input) {
    if (!(input instanceof Float32Array)) {
      throw new TypeError("Speex preprocessor input must be a Float32Array");
    }
    if (this._disposed) {
      throw new Error("Speex preprocessor has been disposed");
    }
    if (!this.active || input.length === 0) return input;

    let inputOffset = 0;
    while (inputOffset < input.length) {
      const take = Math.min(
        this.frameSize - this._inputFill,
        input.length - inputOffset,
      );
      this._inputFrame.set(
        input.subarray(inputOffset, inputOffset + take),
        this._inputFill,
      );
      this._inputFill += take;
      inputOffset += take;
      if (this._inputFill === this.frameSize) {
        this._enqueueProcessedFrame();
        this._inputFill = 0;
      }
    }

    const output = new Float32Array(input.length);
    let written = 0;
    while (written < input.length && this._outputChunks.length > 0) {
      const head = this._outputChunks[0];
      const available = head.data.length - head.offset;
      const take = Math.min(available, input.length - written);
      output.set(
        head.data.subarray(head.offset, head.offset + take),
        written,
      );
      head.offset += take;
      written += take;
      this._outputAvailable -= take;
      if (head.offset === head.data.length) this._outputChunks.shift();
    }
    return output;
  }

  flush() {
    if (this._disposed) return;
    this._inputFill = 0;
    this._outputChunks = [];
    this._outputAvailable = 0;
    this._primeLatency();
  }

  reset() {
    if (this._disposed) return;
    this._recreateNative();
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._destroyNative();
    this._inputFill = 0;
    this._outputChunks = [];
    this._outputAvailable = 0;
  }

  _createNative() {
    const native = new SpeexPreprocessor(
      this._module,
      this.frameSize,
      this.sampleRate,
    );
    // TS6 forwards only the capture AGC boolean. SpeexDSP's built-in target
    // and gain limits stay in place as the bounded software approximation.
    native.agc = this.agc;
    native.denoise = this.enabled;
    native.noiseSuppress = this.noiseSuppressDb;
    // SpeexDSP's experimental VAD is not a substitute for TS6's capture VAD.
    native.vad = false;
    this._native = native;
    this._inputFill = 0;
    this._outputChunks = [];
    this._outputAvailable = 0;
    this._warmupFrames = 1;
    this._primeLatency();
  }

  _recreateNative() {
    this._destroyNative();
    this._createNative();
  }

  _destroyNative() {
    const native = this._native;
    if (!native) return;
    this._native = null;
    const state = native.state;
    try {
      native.destroy();
    } finally {
      if (state) this._module._speex_preprocess_state_destroy(state);
    }
  }

  _primeLatency() {
    this.latencyGeneration += 1;
    this._outputChunks.push({
      data: new Float32Array(this.frameSize),
      offset: 0,
    });
    this._outputAvailable += this.frameSize;
  }

  _enqueueProcessedFrame() {
    const original = this._inputFrame.slice();
    const processed = new Float32Array(this.frameSize);
    for (let index = 0; index < this.frameSize; index += 1) {
      processed[index] = clampSample(original[index]);
    }
    // The SpeexDSP VAD return value is intentionally ignored. Capture gating
    // remains on the AudioEngine RMS VAD path until a native-equivalent model
    // is verified.
    this._native.process(processed);

    // SpeexDSP treats its first active frame as initial state. Pass that frame
    // through unchanged so capture startup never drops a word while the
    // denoiser and AGC state settle.
    let emitted = processed;
    if (this._warmupFrames > 0) {
      this._warmupFrames -= 1;
      emitted = original;
    }
    this._outputChunks.push({ data: emitted, offset: 0 });
    this._outputAvailable += emitted.length;
  }
}
