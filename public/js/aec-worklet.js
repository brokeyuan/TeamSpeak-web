import { instantiate } from "../vendor/ai-ecoverse-wasm-webrtc-audio-processing/index.js";
import { WebRtcGmmVad } from "./webrtc-vad.js";

const AEC3_LATENCY_SAMPLES = Object.freeze({
  16000: 288,
  48000: 910,
});
const VAD_SAMPLE_RATE = 48000;
const DEFAULT_VAD_AGGRESSIVENESS = 2;
const STATS_INTERVAL_QUANTA = 64;
const RESAMPLER_LATENCY_SAMPLES = 2;
const RESAMPLER_TAIL_SAMPLES = 8;

class StreamingCubicResampler {
  constructor(inputRate, outputRate) {
    this.inputRate = inputRate;
    this.outputRate = outputRate;
    this.step = inputRate / outputRate;
    this._tail = new Float32Array(RESAMPLER_TAIL_SAMPLES);
    this._tailLength = 0;
    this._combined = new Float32Array(256);
    this._output = new Float32Array(256);
    this._totalInput = 0;
    this._emitted = 0;
  }

  reset() {
    this._tailLength = 0;
    this._totalInput = 0;
    this._emitted = 0;
  }

  #ensureCombined(length) {
    if (this._combined.length >= length) return;
    let capacity = this._combined.length;
    while (capacity < length) capacity *= 2;
    this._combined = new Float32Array(capacity);
  }

  #ensureOutput(length) {
    if (this._output.length >= length) return;
    let capacity = this._output.length;
    while (capacity < length) capacity *= 2;
    this._output = new Float32Array(capacity);
  }

  process(input, requestedOutputCount = null) {
    if (!input?.length) return this._output.subarray(0, 0);
    const combinedLength = this._tailLength + input.length;
    this.#ensureCombined(combinedLength);
    this._combined.set(this._tail.subarray(0, this._tailLength), 0);
    this._combined.set(input, this._tailLength);
    const startIndex = this._totalInput - this._tailLength;
    this._totalInput += input.length;

    const target = requestedOutputCount === null
      ? Math.floor(
          (this._totalInput * this.outputRate) / this.inputRate,
        )
      : this._emitted + Math.max(0, Math.floor(requestedOutputCount));
    const count = Math.max(0, target - this._emitted);
    this.#ensureOutput(count);
    const combined = this._combined;
    const lastIndex = combinedLength - 1;
    const output = this._output;

    for (let index = 0; index < count; index += 1) {
      const sourcePosition =
        (this._emitted + index) * this.step - RESAMPLER_LATENCY_SAMPLES;
      if (sourcePosition < 0) {
        output[index] = 0;
        continue;
      }
      const base = Math.floor(sourcePosition);
      const fraction = sourcePosition - base;
      const local = base - startIndex;
      const previous = combined[Math.max(0, Math.min(lastIndex, local - 1))];
      const current = combined[Math.max(0, Math.min(lastIndex, local))];
      const next = combined[Math.max(0, Math.min(lastIndex, local + 1))];
      const following = combined[Math.max(0, Math.min(lastIndex, local + 2))];
      const a0 = -0.5 * previous + 1.5 * current - 1.5 * next + 0.5 * following;
      const a1 = previous - 2.5 * current + 2 * next - 0.5 * following;
      const a2 = -0.5 * previous + 0.5 * next;
      output[index] =
        ((a0 * fraction + a1) * fraction + a2) * fraction + current;
    }

    this._emitted = target;
    const keep = Math.min(RESAMPLER_TAIL_SAMPLES, combinedLength);
    this._tail.set(
      combined.subarray(combinedLength - keep, combinedLength),
      0,
    );
    this._tailLength = keep;
    return output.subarray(0, count);
  }
}

function normalizeChannels(value) {
  return Number(value) === 2 ? 2 : 1;
}

function mixChannels(input, frames, scratch) {
  if (!input?.length) {
    scratch.fill(0, 0, frames);
    return scratch;
  }
  if (input.length === 1) return input[0];
  for (let frame = 0; frame < frames; frame += 1) {
    let sum = 0;
    for (let channel = 0; channel < input.length; channel += 1) {
      sum += input[channel]?.[frame] ?? 0;
    }
    scratch[frame] = sum / input.length;
  }
  return scratch;
}

class TeamSpeakAecProcessor extends AudioWorkletProcessor {
  constructor(options = {}) {
    super();
    const processorOptions = options.processorOptions ?? {};
    this.enabled = processorOptions.enabled === true;
    this.vadEnabled = processorOptions.vadEnabled === true;
    this.vadAggressiveness = Number.isInteger(processorOptions.vadAggressiveness)
      ? Math.max(0, Math.min(3, processorOptions.vadAggressiveness))
      : DEFAULT_VAD_AGGRESSIVENESS;
    this.vadGeneration = Number.isFinite(Number(processorOptions.vadGeneration))
      ? Math.max(0, Math.trunc(Number(processorOptions.vadGeneration)))
      : 0;
    this.channels = normalizeChannels(processorOptions.channels);
    this.module = processorOptions.module ?? null;
    this.contextSampleRate = Number(sampleRate);
    this.supportedRate =
      Number.isFinite(this.contextSampleRate) &&
      this.contextSampleRate > 0;
    this.supportedVadRate = this.supportedRate;
    this.aecInternalRate =
      this.contextSampleRate === 16000 ? 16000 : 48000;
    this.resampledAec = this.contextSampleRate !== this.aecInternalRate;
    this.latencySamples = 0;
    this.failed = false;
    this.vadFailed = false;
    this.disposed = false;
    this.instance = null;
    this.cancellers = [];
    this._micResamplers = [];
    this._refResamplers = [];
    this._outResamplers = [];
    this.vadDetector = null;
    this._vadInputResampler = this.supportedVadRate &&
      this.contextSampleRate !== VAD_SAMPLE_RATE
      ? new StreamingCubicResampler(this.contextSampleRate, VAD_SAMPLE_RATE)
      : null;
    this.statsCounter = 0;
    this._micScratch = new Float32Array(128);
    this._refScratch = new Float32Array(128);
    this._zeroScratch = new Float32Array(128);
    this._outLeft = new Float32Array(128);
    this._outRight = new Float32Array(128);
    this._internalOutLeft = new Float32Array(0);
    this._internalOutRight = new Float32Array(0);
    this._vadScratch = new Float32Array(128);
    this.port.onmessage = (event) => this.handleMessage(event.data);
    this.#initializeAec();
    this.#initializeVad();
  }

  handleMessage(message) {
    if (!message || this.disposed) return;
    if (message.type === "enabled") {
      const enabled = message.enabled === true;
      if (enabled === this.enabled) return;
      this.enabled = enabled;
      if (enabled) {
        this.failed = false;
        this.#initializeAec();
      } else {
        this.#destroyCancellers();
      }
      return;
    }
    if (message.type === "vad-config") {
      const enabled = message.enabled === true;
      const aggressiveness = Number.isInteger(message.aggressiveness)
        ? Math.max(0, Math.min(3, message.aggressiveness))
        : this.vadAggressiveness;
      const changed =
        enabled !== this.vadEnabled ||
        aggressiveness !== this.vadAggressiveness;
      this.vadEnabled = enabled;
      this.vadAggressiveness = aggressiveness;
      if (message.generation !== undefined) this.#applyVadGeneration(message.generation);
      if (!enabled) {
        this.#destroyVad();
        return;
      }
      if (changed || !this.vadDetector) {
        this.vadFailed = false;
        this.#initializeVad();
      }
      return;
    }
    if (message.type === "vad-reset") {
      if (this.#applyVadGeneration(message.generation)) {
        this._vadInputResampler?.reset();
        if (this.vadDetector) {
          try {
            this.vadDetector.reset();
          } catch (error) {
            this.#failVad(error);
          }
        }
      }
      return;
    }
    if (message.type === "channels") {
      const channels = normalizeChannels(message.channels);
      if (channels === this.channels) return;
      this.channels = channels;
      if (this.enabled) {
        this.failed = false;
        this.#initializeAec();
      }
      if (this.vadEnabled) {
        this.vadFailed = false;
        this.#initializeVad();
      }
      return;
    }
    if (message.type === "reset") {
      if (typeof message.enabled === "boolean") this.enabled = message.enabled;
      if (message.channels !== undefined) {
        this.channels = normalizeChannels(message.channels);
      }
      if (message.vadEnabled !== undefined) {
        this.vadEnabled = message.vadEnabled === true;
      }
      if (message.vadGeneration !== undefined) {
        this.#applyVadGeneration(message.vadGeneration);
      }
      if (this.enabled) {
        this.failed = false;
        this.#initializeAec();
      } else {
        this.#destroyCancellers();
      }
      if (this.vadEnabled) {
        this.vadFailed = false;
        this.#initializeVad();
      } else {
        this.#destroyVad();
      }
      return;
    }
    if (message.type === "dispose") {
      this.disposed = true;
      this.enabled = false;
      this.vadEnabled = false;
      this.#destroyCancellers();
      this.#destroyVad();
      this.port.onmessage = null;
    }
  }

  #applyVadGeneration(value) {
    const generation = Number(value);
    if (!Number.isFinite(generation)) return false;
    this.vadGeneration = Math.max(0, Math.trunc(generation));
    return true;
  }

  #ensureScratch(frames) {
    if (this._micScratch.length === frames) return;
    this._micScratch = new Float32Array(frames);
    this._refScratch = new Float32Array(frames);
    this._zeroScratch = new Float32Array(frames);
    this._outLeft = new Float32Array(frames);
    this._outRight = new Float32Array(frames);
    this._vadScratch = new Float32Array(frames);
  }

  #ensureInternalScratch(frames) {
    if (this._internalOutLeft.length >= frames) return;
    this._internalOutLeft = new Float32Array(frames);
    this._internalOutRight = new Float32Array(frames);
  }

  #aecLatencySamples() {
    const nativeLatency = AEC3_LATENCY_SAMPLES[this.aecInternalRate];
    if (this.contextSampleRate === this.aecInternalRate) {
      return nativeLatency;
    }
    return Math.round(
      RESAMPLER_LATENCY_SAMPLES +
      (nativeLatency + RESAMPLER_LATENCY_SAMPLES) *
        this.contextSampleRate / this.aecInternalRate,
    );
  }

  #initializeAec() {
    this.#destroyCancellers();
    if (!this.enabled || !this.supportedRate || !this.module) {
      this.latencySamples = 0;
      return false;
    }
    try {
      if (!this.instance) this.instance = instantiate(this.module);
      this.latencySamples = this.#aecLatencySamples();
      for (let channel = 0; channel < this.channels; channel += 1) {
        this.cancellers.push(this.instance.create({
          sampleRate: this.aecInternalRate,
          noiseSuppression: false,
        }));
        if (this.resampledAec) {
          this._micResamplers.push(
            new StreamingCubicResampler(
              this.contextSampleRate,
              this.aecInternalRate,
            ),
          );
          this._refResamplers.push(
            new StreamingCubicResampler(
              this.contextSampleRate,
              this.aecInternalRate,
            ),
          );
          this._outResamplers.push(
            new StreamingCubicResampler(
              this.aecInternalRate,
              this.contextSampleRate,
            ),
          );
        }
      }
      this.failed = false;
      this.statsCounter = 0;
      return true;
    } catch (error) {
      this.failed = true;
      this.#destroyCancellers();
      this.port.postMessage({
        type: "error",
        message: String(error?.message ?? error),
      });
      return false;
    }
  }

  #initializeVad() {
    this.#destroyVad();
    if (!this.vadEnabled || !this.supportedVadRate || !this.module) return false;
    try {
      this._vadInputResampler?.reset();
      this.vadDetector = new WebRtcGmmVad({
        module: this.module,
        sampleRate: VAD_SAMPLE_RATE,
        aggressiveness: this.vadAggressiveness,
      });
      this.vadFailed = false;
      return true;
    } catch (error) {
      this.vadFailed = true;
      this.port.postMessage({
        type: "vad-error",
        generation: this.vadGeneration,
        message: String(error?.message ?? error),
      });
      return false;
    }
  }

  #destroyVad() {
    try {
      this.vadDetector?.dispose();
    } catch {}
    this.vadDetector = null;
    this._vadInputResampler?.reset();
  }

  #failVad(error) {
    if (this.vadFailed) return;
    this.vadFailed = true;
    this.#destroyVad();
    this.port.postMessage({
      type: "vad-error",
      generation: this.vadGeneration,
      message: String(error?.message ?? error),
    });
  }

  #destroyCancellers() {
    for (const canceller of this.cancellers) {
      try {
        canceller.destroy();
      } catch {}
    }
    this.cancellers = [];
    this._micResamplers = [];
    this._refResamplers = [];
    this._outResamplers = [];
    this.latencySamples = 0;
  }

  #bypass(micInput, outputChannels, frames) {
    const first = micInput[0];
    if (!first) return;
    if (outputChannels.length === 1 && micInput.length > 1) {
      const destination = outputChannels[0];
      for (let frame = 0; frame < frames; frame += 1) {
        let sum = 0;
        for (let channel = 0; channel < micInput.length; channel += 1) {
          sum += micInput[channel]?.[frame] ?? 0;
        }
        destination[frame] = sum / micInput.length;
      }
      return;
    }
    outputChannels[0].set(first.subarray(0, frames));
    for (let channel = 1; channel < outputChannels.length; channel += 1) {
      const source = micInput[channel] ?? first;
      outputChannels[channel].set(source.subarray(0, frames));
    }
  }

  #processVad(outputChannels, frames) {
    if (!this.vadEnabled || this.vadFailed || !this.vadDetector) return;
    try {
      let mono = outputChannels[0];
      if (!mono) return;
      if (outputChannels.length > 1) {
        if (this._vadScratch.length !== frames) {
          this._vadScratch = new Float32Array(frames);
        }
        for (let frame = 0; frame < frames; frame += 1) {
          let sum = 0;
          for (let channel = 0; channel < outputChannels.length; channel += 1) {
            sum += outputChannels[channel][frame] ?? 0;
          }
          this._vadScratch[frame] = sum / outputChannels.length;
        }
        mono = this._vadScratch;
      }
      const vadSamples = this._vadInputResampler
        ? this._vadInputResampler.process(mono)
        : mono;
      if (!vadSamples.length) return;
      const result = this.vadDetector.process(vadSamples, 1);
      if (!result.verdictUpdated) return;
      this.port.postMessage({
        type: "vad",
        generation: this.vadGeneration,
        voice: result.voice,
        stats: result.stats,
      });
    } catch (error) {
      this.#failVad(error);
    }
  }

  #postStats() {
    if (!this.cancellers.length) return;
    try {
      const channelStats = this.cancellers.map((canceller) => canceller.stats());
      this.port.postMessage({
        type: "stats",
        latencySamples: this.latencySamples,
        channels: this.channels,
        stats: channelStats[0],
        channelStats,
      });
    } catch {}
  }

  #processResampledAec(
    micInput,
    referenceInput,
    outputChannels,
    frames,
  ) {
    if (this.channels === 1) {
      const mic = mixChannels(micInput, frames, this._micScratch);
      const reference = mixChannels(
        referenceInput,
        frames,
        this._refScratch,
      );
      const micInternal = this._micResamplers[0].process(mic);
      const referenceInternal = this._refResamplers[0].process(reference);
      this.#ensureInternalScratch(micInternal.length);
      const cleanedInternal = this.cancellers[0].cancel(
        micInternal,
        referenceInternal,
        this._internalOutLeft,
      );
      const cleaned = this._outResamplers[0].process(
        cleanedInternal,
        frames,
      );
      for (const channel of outputChannels) channel.set(cleaned);
      return;
    }

    const leftMic = micInput[0];
    const rightMic = micInput[1] ?? leftMic;
    const leftReference = referenceInput[0] ?? this._zeroScratch;
    const rightReference = referenceInput[1] ?? leftReference;
    const leftMicInternal = this._micResamplers[0].process(leftMic);
    const rightMicInternal = this._micResamplers[1].process(rightMic);
    const leftReferenceInternal = this._refResamplers[0].process(leftReference);
    const rightReferenceInternal = this._refResamplers[1].process(rightReference);
    const internalFrames = Math.min(
      leftMicInternal.length,
      rightMicInternal.length,
      leftReferenceInternal.length,
      rightReferenceInternal.length,
    );
    this.#ensureInternalScratch(internalFrames);
    const leftInternal = this.cancellers[0].cancel(
      leftMicInternal.subarray(0, internalFrames),
      leftReferenceInternal.subarray(0, internalFrames),
      this._internalOutLeft,
    );
    const rightInternal = this.cancellers[1].cancel(
      rightMicInternal.subarray(0, internalFrames),
      rightReferenceInternal.subarray(0, internalFrames),
      this._internalOutRight,
    );
    const left = this._outResamplers[0].process(leftInternal, frames);
    const right = this._outResamplers[1].process(rightInternal, frames);
    if (outputChannels[1]) {
      outputChannels[0].set(left);
      outputChannels[1].set(right);
    } else {
      for (let frame = 0; frame < frames; frame += 1) {
        outputChannels[0][frame] = (left[frame] + right[frame]) * 0.5;
      }
    }
  }

  process(inputs, outputs) {
    const outputChannels = (outputs[0] ?? []).filter(Boolean);
    const output = outputChannels[0];
    if (!output || this.disposed) return !this.disposed;
    const frames = output.length;
    for (const channel of outputChannels) channel.fill(0);

    const micInput = inputs[0] ?? [];
    const referenceInput = inputs[1] ?? [];
    if (!micInput.length || !micInput[0]?.length) return true;

    if (
      !this.enabled ||
      this.failed ||
      !this.supportedRate ||
      this.cancellers.length === 0
    ) {
      this.#bypass(micInput, outputChannels, frames);
      this.#processVad(outputChannels, frames);
      return true;
    }

    this.#ensureScratch(frames);
    try {
      if (this.resampledAec) {
        this.#processResampledAec(
          micInput,
          referenceInput,
          outputChannels,
          frames,
        );
      } else if (this.channels === 1) {
        const mic = mixChannels(micInput, frames, this._micScratch);
        const reference = mixChannels(
          referenceInput,
          frames,
          this._refScratch,
        );
        const cleaned = this.cancellers[0].cancel(
          mic,
          reference,
          this._outLeft,
        );
        for (const channel of outputChannels) channel.set(cleaned);
      } else {
        const leftMic = micInput[0];
        const rightMic = micInput[1] ?? leftMic;
        const leftReference = referenceInput[0] ?? this._zeroScratch;
        const rightReference = referenceInput[1] ?? leftReference;
        const left = this.cancellers[0].cancel(
          leftMic,
          leftReference,
          this._outLeft,
        );
        const right = this.cancellers[1].cancel(
          rightMic,
          rightReference,
          this._outRight,
        );
        outputChannels[0].set(left);
        if (outputChannels[1]) {
          outputChannels[1].set(right);
        } else {
          for (let frame = 0; frame < frames; frame += 1) {
            outputChannels[0][frame] = (left[frame] + right[frame]) * 0.5;
          }
        }
      }
      if (++this.statsCounter >= STATS_INTERVAL_QUANTA) {
        this.statsCounter = 0;
        this.#postStats();
      }
    } catch (error) {
      this.failed = true;
      this.#destroyCancellers();
      this.port.postMessage({
        type: "error",
        message: String(error?.message ?? error),
      });
      this.#bypass(micInput, outputChannels, frames);
    }
    this.#processVad(outputChannels, frames);
    return true;
  }
}

registerProcessor("ts-aec", TeamSpeakAecProcessor);
