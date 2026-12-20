const WASM_URL = new URL(
  "../vendor/ai-ecoverse-wasm-webrtc-audio-processing/dist/webrtc-audio-processing.wasm",
  import.meta.url,
);

const AEC3_LATENCY_SAMPLES = Object.freeze({
  16000: 288,
  48000: 910,
});

const AEC3_NOISE_SUPPRESSION_LATENCY_SAMPLES = Object.freeze({
  16000: 96,
  48000: 288,
});

let runtime = null;
let runtimePromise = null;

export function aecSampleRate(sampleRate) {
  const numericRate = Number(sampleRate);
  return Object.hasOwn(AEC3_LATENCY_SAMPLES, numericRate) ? numericRate : null;
}

export function aec3LatencySamples(sampleRate, options = {}) {
  const supportedRate = aecSampleRate(sampleRate);
  if (!supportedRate) return 0;
  const base = AEC3_LATENCY_SAMPLES[supportedRate];
  return options.noiseSuppression === true
    ? base + AEC3_NOISE_SUPPRESSION_LATENCY_SAMPLES[supportedRate]
    : base;
}

const WORKLET_RESAMPLER_LATENCY_SAMPLES = 2;

export function webRtcAecInternalSampleRate(contextSampleRate) {
  const rate = Number(contextSampleRate);
  if (!Number.isFinite(rate) || rate <= 0) return null;
  return rate === 16000 ? 16000 : 48000;
}

export function aecWorkletLatencySamples(contextSampleRate) {
  const contextRate = Number(contextSampleRate);
  const internalRate = webRtcAecInternalSampleRate(contextRate);
  if (!internalRate) return 0;
  const nativeLatency = aec3LatencySamples(internalRate);
  if (contextRate === internalRate) return nativeLatency;
  // The worklet uses a two-sample-delayed cubic Hermite stage both before
  // and after AEC3 when the AudioContext rate differs from the native rate.
  return Math.round(
    WORKLET_RESAMPLER_LATENCY_SAMPLES +
    (nativeLatency + WORKLET_RESAMPLER_LATENCY_SAMPLES) *
      contextRate / internalRate,
  );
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
      `Unable to load WebRTC AEC3 WASM (${response.status})`,
    );
  }
  return new Uint8Array(await response.arrayBuffer());
}

function validateWasmBinary(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : new Uint8Array(input ?? []);
  if (bytes.byteLength === 0 || !WebAssembly.validate(bytes)) {
    throw new Error("WebRTC AEC3 WASM binary is invalid");
  }
  return bytes;
}

/**
 * Compiles the vendored WebRTC AEC3 module once. The resulting
 * WebAssembly.Module is passed to the audio worklet so processing can start
 * synchronously without fetching or compiling on the realtime thread.
 */
export async function initializeWebRtcAec(options = {}) {
  if (runtime) return runtime;
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const suppliedBinary = options.wasmBinary ?? await loadNodeWasmBinary();
      const wasmBinary = validateWasmBinary(
        suppliedBinary ?? await loadBrowserWasmBinary(),
      );
      const module = await WebAssembly.compile(wasmBinary);
      runtime = {
        module,
        wasmBinary,
        wasmUrl: WASM_URL.href,
      };
      return runtime;
    })().catch((error) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

export function getWebRtcAecRuntime() {
  return runtime;
}

export function isWebRtcAecReady() {
  return runtime !== null;
}
