import createSpeexResamplerModule from "../vendor/echogarden-speex-resampler-wasm/speex-resampler-nonsimd.js";

const SPEEX_QUALITY_DEFAULT = 4;
const MIN_SCRATCH_SAMPLES = 4096;
const OUTPUT_HEADROOM_SAMPLES = 64;
const MAX_PROCESS_ATTEMPTS = 64;

let runtime = null;
let runtimePromise = null;

function validateRate(value, label) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`Speex resampler ${label} must be a positive finite number`);
  }
}

function describeError(code) {
  if (code === 1) return "allocation failed";
  if (code === 2) return "invalid state";
  if (code === 3) return "invalid argument";
  return "unknown error";
}

function fail(operation, code) {
  throw new Error(
    `Speex resampler ${operation} failed (${code}: ${describeError(code)})`,
  );
}

function ensureBuffer(runtimeState, key, requiredSamples) {
  const pointerKey = `${key}Ptr`;
  const capacityKey = `${key}Capacity`;
  if (runtimeState[capacityKey] >= requiredSamples) return runtimeState[pointerKey];

  const nextCapacity = Math.max(
    requiredSamples,
    MIN_SCRATCH_SAMPLES,
    runtimeState[capacityKey] * 2,
  );
  const nextPointer = runtimeState.module._malloc(
    nextCapacity * Float32Array.BYTES_PER_ELEMENT,
  );
  if (!nextPointer) throw new Error(`Speex resampler ${key} buffer allocation failed`);
  if (runtimeState[pointerKey]) runtimeState.module._free(runtimeState[pointerKey]);
  runtimeState[pointerKey] = nextPointer;
  runtimeState[capacityKey] = nextCapacity;
  return nextPointer;
}

export async function initializeSpeexResampler() {
  if (runtime) return runtime;
  if (!runtimePromise) {
    runtimePromise = createSpeexResamplerModule()
      .then((module) => {
        const lengthsPointer = module._malloc(12);
        if (!lengthsPointer) throw new Error("Speex resampler scratch allocation failed");
        runtime = {
          module,
          lengthsPointer,
          inputPtr: 0,
          inputCapacity: 0,
          outputPtr: 0,
          outputCapacity: 0,
        };
        return runtime;
      })
      .catch((error) => {
        runtimePromise = null;
        throw error;
      });
  }
  return runtimePromise;
}

export function getSpeexResamplerRuntime() {
  return runtime;
}

export function isSpeexResamplerReady() {
  return runtime !== null;
}

/**
 * Stateful SpeexDSP resampler with the same synchronous process/reset shape as
 * the legacy JavaScript compatibility resampler.
 */
export class SpeexStreamingResampler {
  constructor(inputRate, outputRate, options = {}) {
    validateRate(inputRate, "input rate");
    validateRate(outputRate, "output rate");
    const runtimeState = options.runtime ?? runtime;
    if (!runtimeState) {
      throw new Error("Speex resampler WASM has not been initialized");
    }
    const quality = Number.isInteger(options.quality)
      ? Math.max(0, Math.min(10, options.quality))
      : SPEEX_QUALITY_DEFAULT;

    this.inputRate = inputRate;
    this.outputRate = outputRate;
    this.engine = "speex";
    this.inputLatency = 0;
    this.latency = 0;
    this._runtime = runtimeState;
    this._module = runtimeState.module;
    this._state = 0;
    if (inputRate === outputRate) return;

    const errorPointer = runtimeState.lengthsPointer + 8;
    this._module.HEAP32[errorPointer >>> 2] = 0;
    this._state = this._module._speex_resampler_init(
      1,
      inputRate,
      outputRate,
      quality,
      errorPointer,
    );
    const error = this._module.HEAP32[errorPointer >>> 2];
    if (!this._state || error !== 0) {
      if (this._state) this._module._speex_resampler_destroy(this._state);
      this._state = 0;
      if (error !== 0) fail("initialization", error);
      throw new Error("Speex resampler initialization returned no state");
    }
    this.inputLatency = this._module._speex_resampler_get_input_latency(this._state);
    this.latency = this.inputLatency * outputRate / inputRate;
  }

  reset() {
    if (!this._state) return;
    const result = this._module._speex_resampler_reset_mem(this._state);
    if (result !== 0) fail("reset", result);
  }

  process(input) {
    if (!(input instanceof Float32Array)) {
      throw new TypeError("Resampler input must be a Float32Array");
    }
    if (input.length === 0 || this.inputRate === this.outputRate) return input;
    if (!this._state) throw new Error("Speex resampler has been disposed");

    const runtimeState = this._runtime;
    const module = this._module;
    const inputPointer = ensureBuffer(runtimeState, "input", input.length);
    module.HEAPF32.set(input, inputPointer >>> 2);

    const chunks = [];
    let totalOutput = 0;
    let inputOffset = 0;
    let attempts = 0;
    while (inputOffset < input.length) {
      attempts += 1;
      if (attempts > MAX_PROCESS_ATTEMPTS) {
        throw new Error("Speex resampler exceeded its per-call processing limit");
      }
      const remaining = input.length - inputOffset;
      const requestedOutput = Math.max(
        OUTPUT_HEADROOM_SAMPLES,
        Math.ceil(remaining * this.outputRate / this.inputRate) + OUTPUT_HEADROOM_SAMPLES,
      );
      const outputPointer = ensureBuffer(runtimeState, "output", requestedOutput);
      const inputLengthPointer = runtimeState.lengthsPointer;
      const outputLengthPointer = runtimeState.lengthsPointer + 4;
      let heap32 = module.HEAP32;
      heap32[inputLengthPointer >>> 2] = remaining;
      heap32[outputLengthPointer >>> 2] = runtimeState.outputCapacity;

      const result = module._speex_resampler_process_float(
        this._state,
        0,
        inputPointer + inputOffset * Float32Array.BYTES_PER_ELEMENT,
        inputLengthPointer,
        outputPointer,
        outputLengthPointer,
      );
      if (result !== 0) fail("processing", result);

      heap32 = module.HEAP32;
      const consumed = heap32[inputLengthPointer >>> 2] >>> 0;
      const produced = heap32[outputLengthPointer >>> 2] >>> 0;
      if (consumed === 0 && produced === 0) {
        throw new Error("Speex resampler made no progress");
      }
      if (produced > 0) {
        const outputStart = outputPointer >>> 2;
        chunks.push(module.HEAPF32.slice(outputStart, outputStart + produced));
        totalOutput += produced;
      }
      inputOffset += consumed;
    }

    if (chunks.length === 0) return new Float32Array(0);
    if (chunks.length === 1) return chunks[0];
    const output = new Float32Array(totalOutput);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.length;
    }
    return output;
  }

  dispose() {
    if (!this._state) return;
    this._module._speex_resampler_destroy(this._state);
    this._state = 0;
  }
}
