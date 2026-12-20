import { instantiate } from "../vendor/ai-ecoverse-wasm-webrtc-audio-processing/index.js";

export const WEBRTC_VAD_SAMPLE_RATE = 48000;
// WebRTC's GMM VAD uses 0..3 for increasing non-speech rejection. Level 2
// keeps steady background noise out while retaining typical speech after
// TeamSpeak's capture preprocessing.
export const WEBRTC_VAD_AGGRESSIVENESS = 2;
// WebRTC's noise estimator treats the first few frames as voiced while it
// settles. Ignore that short warm-up so joining a server cannot open the gate
// on room noise before any speech has occurred.
export const WEBRTC_VAD_WARMUP_MS = 100;

function normalizeChannels(value) {
  return Number(value) === 2 ? 2 : 1;
}

/**
 * Runs WebRTC's GMM voice activity detector on the final 48 kHz capture
 * signal. The vendored APM wrapper exposes VAD through its canceller output;
 * the cancelled PCM is discarded because AEC3 has its own dedicated worklet.
 */
export class WebRtcGmmVad {
  constructor({
    module,
    sampleRate = WEBRTC_VAD_SAMPLE_RATE,
    aggressiveness = WEBRTC_VAD_AGGRESSIVENESS,
  } = {}) {
    if (!(module instanceof WebAssembly.Module)) {
      throw new TypeError("WebRTC GMM VAD requires a compiled WebAssembly.Module");
    }
    if (sampleRate !== WEBRTC_VAD_SAMPLE_RATE) {
      throw new RangeError(
        `WebRTC GMM VAD requires ${WEBRTC_VAD_SAMPLE_RATE} Hz input`,
      );
    }
    if (!Number.isInteger(aggressiveness) || aggressiveness < 0 || aggressiveness > 3) {
      throw new RangeError("WebRTC GMM VAD aggressiveness must be an integer from 0 to 3");
    }
    this.sampleRate = sampleRate;
    this.aggressiveness = aggressiveness;
    this._instance = instantiate(module);
    this._canceller = null;
    this._lastVoice = null;
    this._disposed = false;
    this._monoScratch = new Float32Array(0);
    this._referenceScratch = new Float32Array(0);
    this._outputScratch = new Float32Array(0);
    this._bufferedSamples = 0;
    this._processedSamples = 0;
    this._canceller = this.#createCanceller();
  }

  get disposed() {
    return this._disposed;
  }

  get lastVoice() {
    return this._lastVoice;
  }

  #createCanceller() {
    return this._instance.create({
      sampleRate: this.sampleRate,
      noiseSuppression: false,
      vad: this.aggressiveness,
    });
  }

  #ensureScratch(frames) {
    if (this._referenceScratch.length >= frames) return;
    this._referenceScratch = new Float32Array(frames);
    this._outputScratch = new Float32Array(frames);
  }

  reset() {
    if (this._disposed) {
      throw new Error("WebRTC GMM VAD detector was disposed");
    }
    const previous = this._canceller;
    this._canceller = this.#createCanceller();
    this._lastVoice = null;
    this._bufferedSamples = 0;
    this._processedSamples = 0;
    try {
      previous?.destroy();
    } catch {}
  }

  process(samples, channels = 1) {
    if (this._disposed) {
      throw new Error("WebRTC GMM VAD detector was disposed");
    }
    if (!(samples instanceof Float32Array)) {
      throw new TypeError("WebRTC GMM VAD expects Float32Array samples");
    }
    const channelCount = normalizeChannels(channels);
    const frames = Math.floor(samples.length / channelCount);
    if (frames === 0) {
      const stats = this._canceller.stats();
      return {
        voice: this._lastVoice,
        verdictUpdated: false,
        stats,
      };
    }

    let mono;
    if (channelCount === 1) {
      mono = samples.subarray(0, frames);
    } else {
      if (this._monoScratch.length < frames) {
        this._monoScratch = new Float32Array(frames);
      }
      for (let frame = 0; frame < frames; frame += 1) {
        const offset = frame * 2;
        this._monoScratch[frame] =
          ((samples[offset] ?? 0) + (samples[offset + 1] ?? 0)) * 0.5;
      }
      mono = this._monoScratch.subarray(0, frames);
    }

    this.#ensureScratch(frames);
    const bufferedSamples = this._bufferedSamples + frames;
    const processedFrames = Math.floor(
      bufferedSamples / this._canceller.frameSize,
    );
    this._bufferedSamples = bufferedSamples % this._canceller.frameSize;
    this._canceller.cancel(
      mono,
      this._referenceScratch.subarray(0, frames),
      this._outputScratch,
    );
    const stats = this._canceller.stats();
    if (stats.errors > 0) {
      throw new Error(`WebRTC GMM VAD processing failed (${stats.errors})`);
    }
    this._processedSamples += processedFrames * this._canceller.frameSize;
    const warmupSamples =
      this.sampleRate * WEBRTC_VAD_WARMUP_MS / 1000;
    const warmupComplete = this._processedSamples >= warmupSamples;
    const verdictUpdated =
      warmupComplete && processedFrames > 0 && typeof stats.voice === "boolean";
    if (verdictUpdated) this._lastVoice = stats.voice;
    return {
      voice: this._lastVoice,
      verdictUpdated,
      stats,
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    try {
      this._canceller?.destroy();
    } catch {}
    this._canceller = null;
    this._lastVoice = null;
  }
}

export async function createWebRtcGmmVad(options = {}) {
  // AudioWorkletGlobalScope has no URL/fetch globals, so keep the
  // main-thread runtime loader out of the worklet's static module graph.
  const { initializeWebRtcAec } = await import("./webrtc-aec.js");
  const runtime = await initializeWebRtcAec(options);
  return new WebRtcGmmVad({
    module: runtime.module,
    sampleRate: WEBRTC_VAD_SAMPLE_RATE,
    aggressiveness: options.aggressiveness ?? WEBRTC_VAD_AGGRESSIVENESS,
  });
}
