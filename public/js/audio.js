import { createAudioClientStateSynchronizer } from "./audio-client-state.js";
import { dbToGain, snapDb } from "./audio-fader-taper.js";
import {
  getSpeexResamplerRuntime,
  initializeSpeexResampler,
  SpeexStreamingResampler,
} from "./speex-resampler.js";
import {
  initializeSpeexPreprocessor,
  SpeexStreamingPreprocessor,
} from "./speex-preprocessor.js";
import {
  aecWorkletLatencySamples,
  initializeWebRtcAec,
  webRtcAecInternalSampleRate,
} from "./webrtc-aec.js";
import {
  createWebRtcGmmVad,
  WEBRTC_VAD_AGGRESSIVENESS,
} from "./webrtc-vad.js";
import {
  ComfortNoiseGenerator,
  fillComfortNoiseIfSilent,
} from "./pink-noise.js";

const SAMPLE_RATE = 48000;
const FRAME_SAMPLES = 960;
const VAD_THRESHOLD = 0.018;
const VAD_HANGOVER_MS = 500;
const VAD_PREROLL_FRAMES = 5;
const VAD_PREROLL_MIN_RMS = 0.0005;
const VAD_PREROLL_MAX_RMS = 0.12;
const BASE_PREBUFFER_MS = 60;
const MAX_PREBUFFER_MS = 140;
const MAX_BUFFER_MS = 300;
const PACKET_LOSS_BOOST_MS = 20;
const MAX_PENDING_LOSS_STREAMS = 256;
const PENDING_STREAM_EXPIRY_MS = 600;
const ADAPTIVE_DECAY_STEP_MS = 20;
const ADAPTIVE_DECAY_INTERVAL_MS = 400;
const CROSSFADE_MS = 5;
const MAX_LOSS_BOOSTS_PER_STREAM = Math.ceil(
  (MAX_PREBUFFER_MS - BASE_PREBUFFER_MS) / PACKET_LOSS_BOOST_MS,
);
const AUDIO_INPUT_INITIALIZATION_TIMEOUT_MS = 10_000;

function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(1, samples.length));
}

function clamp(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

function deinterleaveStereo(samples) {
  const frames = Math.floor(samples.length / 2);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame += 1) {
    left[frame] = samples[frame * 2];
    right[frame] = samples[frame * 2 + 1];
  }
  return { left, right };
}

function interleaveStereo(left, right) {
  const frames = Math.min(left.length, right.length);
  const output = new Float32Array(frames * 2);
  for (let frame = 0; frame < frames; frame += 1) {
    output[frame * 2] = left[frame];
    output[frame * 2 + 1] = right[frame];
  }
  return output;
}

function downmixStereo(samples) {
  const frames = Math.floor(samples.length / 2);
  const output = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame += 1) {
    output[frame] = (samples[frame * 2] + samples[frame * 2 + 1]) * 0.5;
  }
  return output;
}

function normalizeChannels(channels) {
  return channels === 2 ? 2 : 1;
}

function chunkFrameLength(chunk) {
  const channels = normalizeChannels(chunk?.channels);
  return Math.floor((chunk?.length ?? 0) / channels);
}

function recordingSamples(chunk, startFrame = 0) {
  const channels = normalizeChannels(chunk.channels);
  const frames = chunkFrameLength(chunk);
  const start = Math.min(Math.max(0, startFrame), frames);
  if (channels === 1) return chunk.subarray(start);
  return downmixStereo(chunk.subarray(start * 2));
}

/**
 * Phase-continuous cubic Hermite resampler for streamed PCM blocks.
 * One input sample of look-ahead keeps interpolation continuous across block
 * boundaries instead of clamping the final sample of every callback.
 */
export class StreamingResampler {
  constructor(inputRate, outputRate) {
    if (
      !Number.isFinite(inputRate) ||
      inputRate <= 0 ||
      !Number.isFinite(outputRate) ||
      outputRate <= 0
    ) {
      throw new RangeError("Resampler rates must be positive finite numbers");
    }
    this.inputRate = inputRate;
    this.outputRate = outputRate;
    this.engine = "hermite";
    this.inputLatency = 0;
    this.latency = 0;
    this._speex = null;
    this._step = inputRate / outputRate;
    if (inputRate !== outputRate) {
      const runtime = getSpeexResamplerRuntime();
      if (runtime) {
        this._speex = new SpeexStreamingResampler(inputRate, outputRate, { runtime });
        this.engine = "speex";
        this.inputLatency = this._speex.inputLatency;
        this.latency = this._speex.latency;
      }
    }
    this.reset();
  }

  reset() {
    if (this._speex) {
      this._speex.reset();
      return;
    }
    this._tail = new Float32Array(0);
    this._position = 1;
    this._primed = false;
  }

  process(input) {
    if (!(input instanceof Float32Array)) {
      throw new TypeError("Resampler input must be a Float32Array");
    }
    if (input.length === 0 || this.inputRate === this.outputRate) return input;
    if (this._speex) return this._speex.process(input);

    let combined;
    if (!this._primed) {
      combined = new Float32Array(input.length + 1);
      combined[0] = input[0];
      combined.set(input, 1);
      this._primed = true;
      this._position = 1;
    } else {
      combined = new Float32Array(this._tail.length + input.length);
      combined.set(this._tail, 0);
      combined.set(input, this._tail.length);
    }

    let scan = this._position;
    let count = 0;
    while (Math.floor(scan) + 2 < combined.length) {
      count += 1;
      scan += this._step;
    }

    const output = new Float32Array(count);
    let position = this._position;
    for (let index = 0; index < count; index += 1) {
      const base = Math.floor(position);
      output[index] = this.#cubic(
        combined[base - 1],
        combined[base],
        combined[base + 1],
        combined[base + 2],
        position - base,
      );
      position += this._step;
    }

    const keepFrom = Math.min(
      combined.length - 1,
      Math.max(0, Math.floor(position) - 1),
    );
    this._tail = combined.slice(keepFrom);
    this._position = position - keepFrom;
    return output;
  }

  dispose() {
    this._speex?.dispose();
    this._speex = null;
  }

  #cubic(previous, current, next, following, fraction) {
    const a0 = -0.5 * previous + 1.5 * current - 1.5 * next + 0.5 * following;
    const a1 = previous - 2.5 * current + 2 * next - 0.5 * following;
    const a2 = -0.5 * previous + 0.5 * next;
    return ((a0 * fraction + a1) * fraction + a2) * fraction + current;
  }
}

class StreamBuffer {
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this.streams = new Map();
    this.baseTarget = Math.round(sampleRate * BASE_PREBUFFER_MS / 1000);
    this.maxTarget = Math.round(sampleRate * MAX_PREBUFFER_MS / 1000);
    this.maxBuffered = Math.round(sampleRate * MAX_BUFFER_MS / 1000);
    this.pendingExpireSamples = Math.round(sampleRate * PENDING_STREAM_EXPIRY_MS / 1000);
    this.adaptiveDecayStep = Math.round(sampleRate * ADAPTIVE_DECAY_STEP_MS / 1000);
    this.adaptiveStableSamples = Math.round(sampleRate * ADAPTIVE_DECAY_INTERVAL_MS / 1000);
    this.crossfadeSamples = Math.max(1, Math.round(sampleRate * CROSSFADE_MS / 1000));
    this.prioritySpeakers = new Set();
    this.attenuation = 1;
    this.adaptiveJitterDepth = true;
    this.pendingLossBoosts = new Map();
    this.comfortNoiseGenerator = new ComfortNoiseGenerator();
  }

  setAdaptiveJitterDepth(enabled) {
    const adaptive = enabled !== false;
    this.adaptiveJitterDepth = adaptive;
    if (!adaptive) {
      this.pendingLossBoosts.clear();
      for (const stream of this.streams.values()) {
        stream.target = this.baseTarget;
        stream.stableSamples = 0;
      }
    }
  }

  notePacketLoss(streamId) {
    if (!this.adaptiveJitterDepth) return;
    const boost = Math.round(this.sampleRate * PACKET_LOSS_BOOST_MS / 1000);
    const stream = this.streams.get(streamId);
    if (stream) {
      stream.target = Math.min(this.maxTarget, stream.target + boost);
      stream.stableSamples = 0;
      return;
    }
    if (
      !this.pendingLossBoosts.has(streamId) &&
      this.pendingLossBoosts.size >= MAX_PENDING_LOSS_STREAMS
    ) {
      const oldest = this.pendingLossBoosts.keys().next().value;
      this.pendingLossBoosts.delete(oldest);
    }
    const pending = this.pendingLossBoosts.get(streamId) ?? 0;
    this.pendingLossBoosts.set(
      streamId,
      Math.min(this.maxTarget - this.baseTarget, pending + boost),
    );
  }

  push(streamId, samples, settings = {}, channels = 1) {
    if (!samples?.length) return;
    const streamChannels = normalizeChannels(channels);
    const frames = Math.floor(samples.length / streamChannels);
    if (!frames) return;
    let stream = this.streams.get(streamId);
    if (!stream) {
      const pendingBoost = this.pendingLossBoosts.get(streamId) ?? 0;
      this.pendingLossBoosts.delete(streamId);
      stream = {
        channels: streamChannels,
        chunks: [],
        buffered: 0,
        started: false,
        idleSamples: 0,
        stableSamples: 0,
        target: Math.min(this.maxTarget, this.baseTarget + pendingBoost),
        volume: settings.volume ?? 1,
        muted: settings.muted ?? false,
      };
      this.streams.set(streamId, stream);
    } else {
      if (stream.channels !== streamChannels) {
        stream.channels = streamChannels;
        stream.chunks.length = 0;
        stream.buffered = 0;
        stream.started = false;
        stream.idleSamples = 0;
        stream.stableSamples = 0;
      }
      if (typeof settings.volume === "number") stream.volume = settings.volume;
      if (typeof settings.muted === "boolean") stream.muted = settings.muted;
    }
    samples.playOffset = 0;
    samples.recordOffset = 0;
    samples.channels = streamChannels;
    stream.chunks.push(samples);
    stream.buffered += frames;
    stream.idleSamples = 0;
    if (stream.buffered > this.maxBuffered) {
      this.#crossfadeTrim(stream, stream.buffered - stream.target);
    }
  }

  mix(output, recordingTap, startFrame, { comfortNoise = false, comfortNoiseLevel = -60 } = {}) {
    const outputChannels = (Array.isArray(output) ? output : [output]).filter(Boolean);
    const outputFrames = outputChannels[0]?.length ?? 0;
    if (!outputFrames) return 0;
    for (const channel of outputChannels) channel.fill(0);
    let active = 0;
    for (const [id, stream] of this.streams) {
      if (!stream.started) {
        if (stream.buffered < stream.target) {
          stream.idleSamples += outputFrames;
          if (stream.idleSamples >= this.pendingExpireSamples) this.streams.delete(id);
          continue;
        }
        stream.started = true;
        stream.idleSamples = 0;
        stream.stableSamples = 0;
      }

      let written = 0;
      const priorityGain = this.prioritySpeakers.has(String(id)) ? 1 : this.attenuation;
      const gain = stream.muted ? 0 : stream.volume * priorityGain;
      while (written < outputFrames && stream.chunks.length) {
        const chunk = stream.chunks[0];
        const chunkChannels = normalizeChannels(chunk.channels);
        const chunkFrames = chunkFrameLength(chunk);
        const offset = chunk.playOffset ?? 0;
        const take = Math.min(outputFrames - written, chunkFrames - offset);
        if (gain > 0) {
          if (chunkChannels === 1) {
            for (let i = 0; i < take; i++) {
              const sample = chunk[offset + i] * gain;
              for (const channel of outputChannels) channel[written + i] += sample;
            }
          } else if (outputChannels.length > 1) {
            for (let i = 0; i < take; i++) {
              const source = (offset + i) * 2;
              outputChannels[0][written + i] += chunk[source] * gain;
              outputChannels[1][written + i] += chunk[source + 1] * gain;
            }
          } else {
            for (let i = 0; i < take; i++) {
              const source = (offset + i) * 2;
              outputChannels[0][written + i] +=
                (chunk[source] + chunk[source + 1]) * 0.5 * gain;
            }
          }
        }
        written += take;
        stream.buffered -= take;
        if (offset + take >= chunkFrames) {
          stream.chunks.shift();
          if (recordingTap && recordingTap.recordClients !== false) {
            const samples = recordingSamples(chunk, chunk.recordOffset ?? 0);
            const settings = { volume: stream.volume, muted: stream.muted };
            recordingTap.client(id, samples, settings, startFrame + written - samples.length);
          }
        } else {
          chunk.playOffset = offset + take;
        }
      }

      if (written > 0 && gain > 0) active++;
      if (written > 0) stream.idleSamples = 0;
      if (written < outputFrames) {
        stream.started = false;
        stream.stableSamples = 0;
        if (this.adaptiveJitterDepth) {
          stream.target = Math.min(this.maxTarget, stream.target + Math.round(this.sampleRate * 0.02));
        }
      } else if (this.adaptiveJitterDepth && stream.target > this.baseTarget) {
        const previousTarget = stream.target;
        if (stream.buffered > stream.target + this.adaptiveDecayStep * 2) {
          stream.target = Math.max(this.baseTarget, stream.target - Math.round(this.sampleRate * 0.01));
          stream.stableSamples = 0;
        } else {
          stream.stableSamples += outputFrames;
          if (stream.stableSamples >= this.adaptiveStableSamples) {
            stream.target = Math.max(this.baseTarget, stream.target - this.adaptiveDecayStep);
            stream.stableSamples = 0;
          }
        }
        const targetDrop = previousTarget - stream.target;
        if (targetDrop > 0) {
          const excess = Math.max(0, stream.buffered - stream.target);
          const safeLimit = Math.max(0, stream.buffered - this.crossfadeSamples);
          this.#crossfadeTrim(stream, Math.min(excess, safeLimit));
        }
      }
    }

    const comfortNoiseFilled =
      comfortNoise &&
      fillComfortNoiseIfSilent(
        outputChannels,
        this.comfortNoiseGenerator,
        comfortNoiseLevel,
      );

    let peak = 0;
    for (const channel of outputChannels) {
      for (let i = 0; i < outputFrames; i++) {
        if (active > 1 && !comfortNoiseFilled) channel[i] /= Math.sqrt(active);
        channel[i] = clamp(channel[i]);
        peak = Math.max(peak, Math.abs(channel[i]));
      }
    }
    return peak;
  }

  remove(streamId) {
    this.streams.delete(streamId);
    this.pendingLossBoosts.delete(streamId);
  }

  setStreamSettings(streamId, settings) {
    const stream = this.streams.get(streamId);
    if (!stream) return;
    if (typeof settings.volume === "number") stream.volume = settings.volume;
    if (typeof settings.muted === "boolean") stream.muted = settings.muted;
  }

  setPrioritySpeakerState(speakerIds, attenuation) {
    this.prioritySpeakers = new Set(
      Array.from(speakerIds ?? [], (id) => String(id)),
    );
    this.attenuation = Number.isFinite(attenuation)
      ? Math.max(0, Math.min(1, attenuation))
      : 1;
  }

  clear() {
    this.streams.clear();
    this.pendingLossBoosts.clear();
    this.prioritySpeakers.clear();
    this.attenuation = 1;
  }

  #sampleAt(stream, position, outputChannel = 0) {
    let remaining = position;
    for (const chunk of stream.chunks) {
      const channels = normalizeChannels(chunk.channels);
      const frames = chunkFrameLength(chunk);
      const start = chunk.playOffset ?? 0;
      const available = frames - start;
      if (remaining < available) {
        const frame = start + remaining;
        if (channels === 1) return chunk[frame];
        return chunk[frame * 2 + (outputChannel === 1 ? 1 : 0)];
      }
      remaining -= available;
    }
    return 0;
  }

  #trim(stream, framesToDrop) {
    let remaining = framesToDrop;
    while (remaining > 0 && stream.chunks.length) {
      const chunk = stream.chunks[0];
      const frames = chunkFrameLength(chunk);
      const offset = chunk.playOffset ?? 0;
      const available = frames - offset;
      const take = Math.min(available, remaining);
      stream.buffered -= take;
      remaining -= take;
      if (offset + take >= frames) {
        stream.chunks.shift();
      } else {
        chunk.playOffset = offset + take;
        chunk.recordOffset = (chunk.recordOffset ?? 0) + take;
      }
    }
  }

  #crossfadeTrim(stream, framesToDrop) {
    const drop = Math.min(Math.max(0, Math.floor(framesToDrop)), stream.buffered);
    if (drop <= 0) return;
    if (drop >= stream.buffered) {
      stream.chunks.length = 0;
      stream.buffered = 0;
      return;
    }
    const remaining = stream.buffered - drop;
    const fade = Math.min(this.crossfadeSamples, drop, remaining);
    if (fade < 2) {
      this.#trim(stream, drop);
      return;
    }
    const channels = normalizeChannels(stream.channels);
    const blended = new Float32Array(fade * channels);
    for (let i = 0; i < fade; i++) {
      const fraction = (i + 0.5) / fade;
      if (channels === 1) {
        const outgoing = this.#sampleAt(stream, i);
        const incoming = this.#sampleAt(stream, drop + i);
        blended[i] = outgoing * (1 - fraction) + incoming * fraction;
      } else {
        for (let channel = 0; channel < channels; channel += 1) {
          const outgoing = this.#sampleAt(stream, i, channel);
          const incoming = this.#sampleAt(stream, drop + i, channel);
          blended[i * 2 + channel] = outgoing * (1 - fraction) + incoming * fraction;
        }
      }
    }
    this.#trim(stream, drop + fade);
    blended.playOffset = 0;
    blended.recordOffset = 0;
    blended.channels = channels;
    stream.chunks.unshift(blended);
    stream.buffered += fade;
  }
}

/** Microphone capture, per-speaker buffering, mixing and device playback. */
export class AudioEngine {
  constructor({ onCaptureEnded, onMicGateChange } = {}) {
    this._onCaptureEnded = onCaptureEnded;
    this._onMicGateChange = onMicGateChange;
    this.ctx = null;
    this.micAvailable = false;
    this.micError = null;
    this.micEnabled = false;
    this.ptt = false;
    this.pttHeld = false;
    this.micLevel = 0;
    this.outLevel = 0;
    this.micVolume = 1;
    this.outputVolume = 1;
    this.captureDeviceId = "";
    this.automaticGainControl = true;
    // TS6 capture DSP enables AGC by default while the visible AGC setting
    // controls playback DSP. Keep the two stages independent.
    this.captureAutomaticGainControl = true;
    this.echoCancellation = false;
    this.denoiserLevel = 1;
    this.typingSuppression = false;
    this.echoReductionLevel = 0;
    this.duckingDb = 0;
    this.comfortNoise = false;
    this.comfortNoiseLevel = -60;
    this.vadEnabled = true;
    this.vadMode = "automatic";
    this.vadLevelDb = -30;
    this.noiseSuppression = false;
    this._duckingActive = false;
    this._rawOutLevel = 0;
    this._lastLevelEventAt = 0;
    this._typingHoldUntil = 0;
    this._typingGain = 1;
    this._streamSettings = new Map();
    this._prioritySpeakers = new Set();
    this._prioritySpeakerAttenuation = 1;
    this._adaptiveJitterDepth = true;
    this._pendingVoicePacketLoss = new Map();
    this._playbackResamplers = new Map();
    this._micResampler = null;
    this._micResamplerRight = null;
    this._micResamplerChannels = 0;
    this._micPreprocessor = null;
    this._micPreprocessorRight = null;
    this._speexPreprocessorRuntime = null;
    this._micPreprocessorLatencyGeneration = -1;
    this._micPreprocessorPendingLatency = 0;
    this._speexPreprocessError = null;
    this._aecNode = null;
    this._aecReference = null;
    this._aecWorkletReady = false;
    this._aecOutputConnected = false;
    this._aecActive = false;
    this._aecLatencySamples = 0;
    this._aecStats = null;
    this._aecChannelStats = null;
    this._aecError = null;
    this._vadDetector = null;
    this._vadInitPromise = null;
    this._vadWorkletActive = false;
    this._vadWorkletFailed = false;
    this._vadRuntimeModule = null;
    this._vadGeneration = 0;
    this._vadLastVoiceAt = 0;
    this._vadError = null;
    this._vadLastVoice = null;
    this._vadStats = null;
    this._captureLatencySamples = 0;
    this._captureLatencyReported = 0;
    this._micConnectedToAec = false;
    this._echoProcessingGeneration = 0;
    this._onMicFrame = null;
    this._micGateOpen = false;
    this._captureChannels = 1;
    this._micAcc = new Float32Array(FRAME_SAMPLES);
    this._micFill = 0;
    this._micPreRollAcc = new Float32Array(FRAME_SAMPLES);
    this._micPreRollFill = 0;
    this._vadPreRoll = [];
    this._captureDeviceGeneration = 0;
    this._pendingCaptureGeneration = null;
    this._captureInitGeneration = 0;
    this._captureRoutingAllowed = true;
    this._appliedCaptureDeviceId = "";
    this._captureDeviceTransaction = Promise.resolve(false);
    this._captureConstraintGeneration = 0;
    this._captureConstraintTransaction = Promise.resolve(false);
    this._playbackDeviceGeneration = 0;
    this._playbackDeviceId = "";
    this._requestedPlaybackDeviceId = "";
    this._appliedPlaybackDeviceId = "";
    this._playbackDeviceAvailable = false;
    this._playbackDeviceTransaction = Promise.resolve(false);
    this.echoCancellationApplied = null;
    this.echoCancellationSupported = null;
    this._captureProcessingError = null;
    this._disposed = false;
    this._captureCutoff = -Infinity;
    this._sourceRate = SAMPLE_RATE;
    this._outputInitPromise = null;
    this.outputError = null;
    this._voiceActiveUntil = 0;
    this._playQueue = [];
    this._playFlushScheduled = false;
    this._audioTestCapture = null;
    this._audioTestTransmitSuppressed = false;
    this._audioTestPlaybackAgc = null;
    this._audioTestPlaybackGain = null;
    this._audioTestSource = null;
    this._audioTestStartedAt = 0;
    this._workletsReady = false;
    this._recordingTap = null;
    this._recordingId = 0;
    this._recordingNode = null;
    this._recordingFallbackNode = null;
    this._recordingFallbackSink = null;
  }

  #captureAudioConstraints(deviceId = this.captureDeviceId) {
    return {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      echoCancellation: this.echoCancellation && !this._aecActive,
      noiseSuppression: this.noiseSuppression,
      autoGainControl: false,
      channelCount: { ideal: 2 },
    };
  }

  #applyCaptureConstraints() {
    const generation = ++this._captureConstraintGeneration;
    const useAec3 = this._aecActive;
    const logicalEchoCancellation = this.echoCancellation;
    const requested = {
      echoCancellation: logicalEchoCancellation && !useAec3,
      noiseSuppression: this.noiseSuppression,
      autoGainControl: false,
    };
    const transaction = this._captureConstraintTransaction.then(async () => {
      if (generation !== this._captureConstraintGeneration) return false;
      const track = this._stream?.getAudioTracks?.()[0];
      if (!track?.applyConstraints) return false;
      try {
        await track.applyConstraints(requested);
        if (generation !== this._captureConstraintGeneration) return false;
        const actual = track.getSettings?.() ?? {};
        this.echoCancellationApplied = useAec3
          ? true
          : typeof actual.echoCancellation === "boolean"
            ? actual.echoCancellation
            : null;
        this.echoCancellationSupported = useAec3
          ? true
          : this.echoCancellationApplied === logicalEchoCancellation;
        this._captureProcessingError = null;
      } catch (error) {
        if (generation !== this._captureConstraintGeneration) return false;
        this.echoCancellationApplied = useAec3 ? true : null;
        this.echoCancellationSupported = useAec3
          ? true
          : logicalEchoCancellation === false;
        this._captureProcessingError = error;
      }
      try {
        const status = this.getCaptureProcessingStatus();
        window.dispatchEvent(new CustomEvent("tsweb:audio-processing-status", {
          detail: {
            requested: {
              echoCancellation: logicalEchoCancellation,
              noiseSuppression: this.noiseSuppression,
              autoGainControl: false,
            },
            browserConstraint: requested,
            ...status,
          },
        }));
      } catch {}
      return this.echoCancellationSupported !== false;
    });
    this._captureConstraintTransaction = transaction.catch(() => false);
    return transaction;
  }

  async whenCaptureConstraintsSettled() {
    return this._captureConstraintTransaction;
  }

  getCaptureProcessingStatus() {
    const vadGmmActive = this._vadWorkletActive || Boolean(this._vadDetector);
    return Object.freeze({
      echoCancellation: this.echoCancellationApplied,
      echoCancellationSupported: this.echoCancellationSupported,
      echoCancellationEngine: this._aecActive
        ? "webrtc-aec3"
        : this.echoCancellationApplied === true
          ? "browser"
          : null,
      aecLatencySamples: this._aecActive ? this._aecLatencySamples : 0,
      aecStats: this._aecStats ? Object.freeze({ ...this._aecStats }) : null,
      vadEngine: !this.vadEnabled
        ? null
        : this.vadMode === "volume_gate"
          ? "volume-gate"
          : vadGmmActive
            ? "webrtc-gmm"
            : "rms",
      vadExecution: !this.vadEnabled
        ? null
        : this.vadMode === "volume_gate"
          ? "volume-gate"
          : this._vadWorkletActive
            ? "audio-worklet"
            : this._vadDetector
              ? "main-thread"
              : "rms",
      vadMode: this.vadMode,
      vadVoice: this._vadLastVoice,
      vadStats: this._vadStats ? Object.freeze({ ...this._vadStats }) : null,
      vadPreRollFrames: this._vadPreRoll.length,
      vadError: this._vadError,
      error: this._captureProcessingError,
    });
  }

  async init() {
    const [output, capture] = await Promise.allSettled([
      this.initOutput(),
      this.initCapture(),
    ]);
    return output.status === "fulfilled" && output.value === true &&
      capture.status === "fulfilled" && capture.value === true;
  }

  initOutput() {
    if (this._outputInitPromise) return this._outputInitPromise;
    this._outputInitPromise = this.#initializeOutput();
    return this._outputInitPromise;
  }

  async ensureOutputRunning() {
    const ctx = this.ctx;
    if (this._disposed || !ctx || ctx.state === "closed") return false;
    if (ctx.state === "running") return true;
    if (ctx.state !== "suspended" || typeof ctx.resume !== "function") return false;
    try {
      await ctx.resume();
    } catch {
      return false;
    }
    return this.ctx === ctx && !this._disposed && ctx.state === "running";
  }

  async #initializeOutput() {
    if (this._disposed) return false;
    if (this.ctx) {
      this._playbackDeviceAvailable = this.ctx.state !== "closed";
      return this._playbackDeviceAvailable;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (typeof Ctx !== "function") {
      this.outputError = new Error("this browser does not support audio playback");
      return false;
    }
    let ctx;
    try { ctx = new Ctx({ sampleRate: SAMPLE_RATE, latencyHint: "interactive" }); }
    catch { ctx = new Ctx({ latencyHint: "interactive" }); }
    if (this._disposed) {
      try { await ctx.close?.(); } catch {}
      return false;
    }
    this.ctx = ctx;
    const initialPlaybackDeviceGeneration = this._playbackDeviceGeneration;
    this._sourceRate = ctx.sampleRate;
    const resamplerReady = initializeSpeexResampler().catch((error) => {
      console.warn(
        "Speex resampler unavailable, using compatibility resampler:",
        error,
      );
      return null;
    });
    const preprocessorReady = initializeSpeexPreprocessor().catch((error) => {
      console.warn(
        "Speex preprocessor unavailable, using compatibility capture path:",
        error,
      );
      return null;
    });
    this._fallbackMixer = new StreamBuffer(ctx.sampleRate);
    this._fallbackMixer.setPrioritySpeakerState(
      this._prioritySpeakers,
      this._prioritySpeakerAttenuation,
    );
    this._fallbackMixer.setAdaptiveJitterDepth(this._adaptiveJitterDepth);
    for (const [streamId, count] of this._pendingVoicePacketLoss) {
      for (let i = 0; i < count; i++) this._fallbackMixer.notePacketLoss(streamId);
    }
    this._comfortNoise = this.comfortNoise;
    this._comfortNoiseLevel = this.comfortNoiseLevel;
    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = this.outputVolume;
    this._masterGain.connect(ctx.destination);
    this._playbackAgc = ctx.createDynamicsCompressor();
    this.#configurePlaybackAgc();
    this._playbackAgc.connect(this._masterGain);

    this._audioTestPlaybackGain = ctx.createGain();
    this._audioTestPlaybackGain.gain.value = this.outputVolume;
    this._audioTestPlaybackGain.connect(ctx.destination);
    this._audioTestPlaybackAgc = ctx.createDynamicsCompressor();
    this.#configurePlaybackAgc(this._audioTestPlaybackAgc);
    this._audioTestPlaybackAgc.connect(this._audioTestPlaybackGain);
    this._aecReference = ctx.createGain();
    this._aecReference.gain.value = 1;
    this._masterGain.connect(this._aecReference);
    this._audioTestPlaybackGain.connect(this._aecReference);

    let workletsReady = false;
    if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
      try {
        await ctx.audioWorklet.addModule("/js/audio-worklet.js");
        if (this.ctx !== ctx || this._disposed) return false;
        try {
          await ctx.audioWorklet.addModule("/js/aec-worklet.js");
          if (this.ctx !== ctx || this._disposed) return false;
          this._aecWorkletReady = true;
        } catch (error) {
          this._aecWorkletReady = false;
          console.warn("WebRTC AEC3 worklet unavailable, using browser echo cancellation:", error);
        }
        this._playNode = new AudioWorkletNode(ctx, "ts-playback", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        this.#sendPrioritySpeakerState();
        this.#sendAdaptiveJitterDepth();
        this.#sendPendingVoicePacketLoss();
        this._playNode.port.onmessage = (event) => {
          const message = event.data;
          if (message?.type === "recordedClient" && message.recordingId === this._recordingId) {
            this._recordingTap?.client(message.streamId, message.samples,
              this._streamSettings.get(message.streamId), message.startFrame);
          }
          if (event.data?.type === "level") {
            this._rawOutLevel = event.data.value;
            this.outLevel = Math.min(1, this._rawOutLevel * this.outputVolume);
          }
        };
        this._playNode.connect(this._playbackAgc);
        this.#sendPlaybackProcessing();
        this._workletsReady = true;
        workletsReady = true;
      } catch (err) {
        try {
          this._playNode?.disconnect?.();
          this._playNode?.port?.close?.();
        } catch {}
        this._playNode = null;
        console.warn("AudioWorklet unavailable, using compatibility audio path:", err);
      }
    }

    if (this.ctx !== ctx || this._disposed) return false;
    if (!workletsReady) {
      this._pendingVoicePacketLoss.clear();
      this._playProc = ctx.createScriptProcessor(1024, 1, 2);
      this._playProc.onaudioprocess = (event) => {
        const outputBuffer = event.outputBuffer;
        const channelCount = Math.max(
          1,
          Math.min(2, outputBuffer.numberOfChannels ?? 1),
        );
        const outputs = [];
        for (let channel = 0; channel < channelCount; channel += 1) {
          outputs.push(outputBuffer.getChannelData(channel));
        }
        const startFrame = Math.round(event.playbackTime * ctx.sampleRate);
        const peak = this._fallbackMixer.mix(
          outputs,
          this._recordingTap,
          startFrame,
          {
            comfortNoise: this._comfortNoise,
            comfortNoiseLevel: this._comfortNoiseLevel,
          },
        );
        this._rawOutLevel = Math.min(1, peak * 4);
        this.outLevel = Math.min(1, this._rawOutLevel * this.outputVolume);
      };
      this._playProc.connect(this._playbackAgc);
    }

    const [, preprocessorRuntime] = await Promise.all([
      resamplerReady,
      preprocessorReady,
      this.#prepareVad(),
    ]);
    if (this.ctx !== ctx || this._disposed) return false;
    this._speexPreprocessorRuntime = preprocessorRuntime ?? null;
    if (preprocessorRuntime) {
      try {
        this._micPreprocessor?.dispose();
        this._micPreprocessorRight?.dispose();
        this._micPreprocessor = new SpeexStreamingPreprocessor(this._sourceRate, {
          runtime: preprocessorRuntime,
        });
        this._micPreprocessorRight = new SpeexStreamingPreprocessor(this._sourceRate, {
          runtime: preprocessorRuntime,
        });
        this.#configureMicPreprocessor();
        this._speexPreprocessError = null;
      } catch (error) {
        this._micPreprocessor?.dispose();
        this._micPreprocessorRight?.dispose();
        this._micPreprocessor = null;
        this._micPreprocessorRight = null;
        this._speexPreprocessError = error;
        console.warn(
          "Speex preprocessor unavailable, using compatibility capture path:",
          error,
        );
      }
    }
    if (this.echoCancellation && this._workletsReady && this._aecWorkletReady) {
      await this.#activateAec();
      if (this.ctx !== ctx || this._disposed) return false;
    }
    this.#syncVadWorklet();

    const playbackDeviceReady = this._playbackDeviceTransaction.then(async () => {
      if (this.ctx !== ctx || this._disposed) return false;
      if (initialPlaybackDeviceGeneration !== this._playbackDeviceGeneration) {
        return this._playbackDeviceAvailable;
      }
      if (!this._playbackDeviceId || typeof ctx.setSinkId !== "function") {
        this._appliedPlaybackDeviceId = "";
        this._playbackDeviceAvailable = true;
        return true;
      }
      try {
        await ctx.setSinkId(this._playbackDeviceId);
        if (this.ctx !== ctx || this._disposed) return false;
        this._appliedPlaybackDeviceId = this._playbackDeviceId;
        this._playbackDeviceAvailable = true;
        return true;
      } catch {
        if (this.ctx !== ctx || this._disposed) return false;
        this.#setPlaybackAvailable(false);
        return false;
      }
    });
    this._playbackDeviceTransaction = playbackDeviceReady.catch(() => false);
    await playbackDeviceReady;
    if (this.ctx !== ctx || this._disposed) return false;

    if (ctx.state === "suspended") {
      try { await ctx.resume(); } catch {}
      if (ctx.state === "suspended") {
        const resume = () => {
          void ctx.resume();
          window.removeEventListener("pointerdown", resume);
          window.removeEventListener("keydown", resume);
          window.removeEventListener("touchstart", resume);
        };
        window.addEventListener("pointerdown", resume);
        window.addEventListener("keydown", resume);
        window.addEventListener("touchstart", resume);
      }
    }
    this.outputError = null;
    return this._playbackDeviceAvailable;
  }

  async initCapture({ timeoutMs = AUDIO_INPUT_INITIALIZATION_TIMEOUT_MS } = {}) {
    if (!this._captureRoutingAllowed) return false;
    const attempt = ++this._captureInitGeneration;
    const operation = this.#initializeCaptureAttempt(attempt);
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return operation;

    let timedOut = false;
    let timer = null;
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve(false);
      }, Math.max(1, Math.round(timeoutMs)));
    });
    const result = await Promise.race([operation, timeout]);
    if (timer !== null) clearTimeout(timer);
    if (!result && timedOut && attempt === this._captureInitGeneration && !this._disposed) {
      this._captureInitGeneration += 1;
      this.suspendCapture(new DOMException("audio input initialization timed out", "TimeoutError"));
    }
    return result;
  }

  async #initializeCaptureAttempt(attempt) {
    if (!this._captureRoutingAllowed) return false;
    await this.initOutput();
    if (
      !this._captureRoutingAllowed ||
      !this.ctx || this.ctx.state === "closed" ||
      this._disposed ||
      attempt !== this._captureInitGeneration
    ) return false;
    if (!navigator.mediaDevices?.getUserMedia) {
      const secure = globalThis.location?.protocol === "https:"
        || globalThis.location?.hostname === "localhost"
        || globalThis.location?.hostname === "127.0.0.1";
      this.micError = new Error(
        secure
          ? "this browser does not support microphone access"
          : "microphone access requires https:// or localhost",
      );
      this.micAvailable = false;
      return false;
    }

    const requestedDevice = this._requestedCaptureDeviceId ?? this.captureDeviceId;
    const operation = this.setCaptureDevice(requestedDevice);
    return attempt === this._captureInitGeneration ? operation : false;
  }

  #scriptCaptureInput(inputBuffer) {
    const inputChannels = inputBuffer?.numberOfChannels ?? 1;
    const left = inputBuffer?.getChannelData?.(0) ?? new Float32Array(0);
    const right = inputChannels > 1
      ? inputBuffer.getChannelData(1)
      : left;
    if (this._captureChannels === 2) {
      return interleaveStereo(left, right);
    }
    if (inputChannels <= 1) return left;
    const output = new Float32Array(left.length);
    for (let frame = 0; frame < left.length; frame += 1) {
      let mixed = 0;
      for (let channel = 0; channel < inputChannels; channel += 1) {
        mixed += inputBuffer.getChannelData(channel)[frame] ?? 0;
      }
      output[frame] = mixed / inputChannels;
    }
    return output;
  }

  #ensureCapturePipeline() {
    if (this._captureNode || this._micProc) return true;
    if (!this.ctx || this._disposed) return false;
    if (this._workletsReady && typeof AudioWorkletNode !== "undefined") {
      this._captureNode = new AudioWorkletNode(this.ctx, "ts-capture", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 2,
        channelCountMode: "explicit",
        channelInterpretation: "speakers",
      });
      this._captureNode.port.postMessage({
        type: "channels",
        channels: this._captureChannels,
      });
      this._captureLatencyReported = 0;
      if (this._aecNode) {
        this._aecNode.connect(this._captureNode);
        this._aecOutputConnected = true;
      }
      this.#sendCaptureLatency();
      this._captureNode.port.onmessage = (event) => {
        if (
          this.micAvailable &&
          event.data?.type === "mic" &&
          (event.data.channels === undefined ||
            event.data.channels === this._captureChannels)
        ) {
          this._processMic(event.data.samples, event.data.startTime);
        }
      };
      const mute = this.ctx.createGain();
      mute.gain.value = 0;
      this._captureNode.connect(mute).connect(this.ctx.destination);
      this._micMute = mute;
      return true;
    }
    if (typeof this.ctx.createScriptProcessor !== "function") return false;
    this._micProc = this.ctx.createScriptProcessor(1024, 2, 1);
    this._micProc.onaudioprocess = (event) => this.micAvailable && this._processMic(
      this.#scriptCaptureInput(event.inputBuffer),
      event.playbackTime - event.inputBuffer.duration,
    );
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    this._micProc.connect(mute).connect(this.ctx.destination);
    this._micMute = mute;
    return true;
  }

  setOnMicFrame(callback) {
    this._onMicFrame = callback;
  }

  setCaptureChannels(channels = 1) {
    const normalized = Number(channels) === 2 ? 2 : 1;
    if (normalized === this._captureChannels) return normalized;
    this._captureChannels = normalized;
    this._micAcc = new Float32Array(FRAME_SAMPLES * normalized);
    this._micPreRollAcc = new Float32Array(FRAME_SAMPLES * normalized);
    this._micPreRollFill = 0;
    this._vadPreRoll = [];
    this._captureNode?.port?.postMessage({
      type: "channels",
      channels: normalized,
    });
    this._aecNode?.port?.postMessage({
      type: "channels",
      channels: normalized,
    });
    this.resetMicCapture({ resetCapture: true });
    this._micResamplerRight?.dispose?.();
    this._micResamplerRight = null;
    return normalized;
  }

  setOnMicGateChange(callback) {
    this._onMicGateChange = callback;
  }

  setInputProcessing(settings = {}) {
    const previousNoiseSuppression = this.noiseSuppression;
    const previousVadEnabled = this.vadEnabled;
    const previousVadMode = this.vadMode;
    const previousVadLevel = this.vadLevelDb;
    if (typeof settings.noiseSuppression === "boolean") this.noiseSuppression = settings.noiseSuppression;
    if (typeof settings.captureAutomaticGainControl === "boolean") {
      this.captureAutomaticGainControl = settings.captureAutomaticGainControl;
    }
    if (Number.isFinite(Number(settings.denoiserLevel))) {
      this.denoiserLevel = Math.max(0, Math.min(3, Math.round(Number(settings.denoiserLevel))));
    }
    if (typeof settings.typingSuppression === "boolean") {
      this.typingSuppression = settings.typingSuppression;
    }
    if (typeof settings.vadEnabled === "boolean") {
      this.vadEnabled = settings.vadEnabled;
    }
    if (["automatic", "volume_gate", "hybrid"].includes(settings.vadMode)) this.vadMode = settings.vadMode;
    if (Number.isFinite(Number(settings.vadLevelDb))) {
      this.vadLevelDb = Math.max(-50, Math.min(50, Number(settings.vadLevelDb)));
    }
    const vadEnabledChanged = previousVadEnabled !== this.vadEnabled;
    const vadModeChanged = previousVadMode !== this.vadMode;
    const vadLevelChanged = previousVadLevel !== this.vadLevelDb;
    if (vadEnabledChanged || vadModeChanged) {
      this._vadWorkletFailed = false;
    }
    if (
      vadEnabledChanged ||
      (this.vadEnabled && (vadModeChanged || vadLevelChanged))
    ) {
      this.resetMicCapture();
    }
    if (vadEnabledChanged || vadModeChanged) {
      void this.#syncVadBackend();
    }
    this.#configureMicPreprocessor();
    return previousNoiseSuppression === this.noiseSuppression
      ? Promise.resolve(this.echoCancellationSupported !== false)
      : this.#applyCaptureConstraints();
  }

  #vadNeedsGmm() {
    return this.vadEnabled && this.vadMode !== "volume_gate";
  }

  #vadWorkletUsable() {
    return Boolean(
      this._workletsReady &&
      this._aecWorkletReady &&
      this.ctx &&
      Number.isFinite(Number(this.ctx.sampleRate)) &&
      Number(this.ctx.sampleRate) > 0 &&
      typeof AudioWorkletNode !== "undefined",
    );
  }

  #ensureWebRtcVadRuntime() {
    if (this._vadRuntimeModule) return Promise.resolve(this._vadRuntimeModule);
    return initializeWebRtcAec()
      .then((runtime) => {
        if (this._disposed) return null;
        this._vadRuntimeModule = runtime.module;
        if (!this._vadWorkletFailed) this._vadError = null;
        return runtime.module;
      })
      .catch((error) => {
        if (this._disposed) return null;
        this._vadError = error;
        this._vadLastVoice = null;
        this._vadLastVoiceAt = 0;
        this._vadStats = null;
        console.warn("WebRTC GMM VAD runtime unavailable, using RMS fallback:", error);
        this.#notifyCaptureProcessingStatus();
        return null;
      });
  }

  async #prepareVad() {
    if (this._disposed || !this.#vadNeedsGmm()) return null;
    if (this.#vadWorkletUsable() && !this._vadWorkletFailed) {
      return this.#ensureWebRtcVadRuntime();
    }
    return this.#ensureVadDetector();
  }

  #syncVadBackend() {
    if (this._disposed || !this.ctx) return Promise.resolve(false);
    if (!this.#vadNeedsGmm()) {
      this._vadWorkletActive = false;
      this._aecNode?.port?.postMessage({
        type: "vad-config",
        enabled: false,
        generation: this._vadGeneration,
      });
      this.#notifyCaptureProcessingStatus();
      return Promise.resolve(false);
    }
    if (this.#vadWorkletUsable() && !this._vadWorkletFailed) {
      if (this._vadRuntimeModule) {
        const active = this.#syncVadWorklet();
        this.#notifyCaptureProcessingStatus();
        return Promise.resolve(active);
      }
      return this.#ensureWebRtcVadRuntime().then((module) => {
        if (
          !module ||
          this._disposed ||
          !this.#vadNeedsGmm() ||
          !this.#vadWorkletUsable() ||
          this._vadWorkletFailed
        ) {
          return false;
        }
        const active = this.#syncVadWorklet();
        this.#notifyCaptureProcessingStatus();
        return active;
      });
    }
    return this.#ensureVadDetector().then(detector => Boolean(detector));
  }

  #syncVadWorklet() {
    const desired = Boolean(
      this.#vadNeedsGmm() &&
      this.#vadWorkletUsable() &&
      this._vadRuntimeModule &&
      !this._vadWorkletFailed,
    );
    if (!desired) {
      this._vadWorkletActive = false;
      this._aecNode?.port?.postMessage({
        type: "vad-config",
        enabled: false,
        generation: this._vadGeneration,
      });
      return false;
    }
    try {
      if (!this._aecNode) {
        this.#createProcessingWorkletNode(this._vadRuntimeModule, false);
      }
      if (this._vadDetector) {
        try {
          this._vadDetector.dispose();
        } catch {}
        this._vadDetector = null;
      }
      this._aecNode.port.postMessage({
        type: "vad-config",
        enabled: true,
        aggressiveness: WEBRTC_VAD_AGGRESSIVENESS,
        generation: this._vadGeneration,
      });
      this._vadWorkletActive = true;
      this._vadLastVoice = null;
      this._vadLastVoiceAt = 0;
      this._vadStats = null;
      return true;
    } catch (error) {
      this.#handleVadFailure(error, { worklet: true });
      return false;
    }
  }

  #ensureVadDetector() {
    if (this._disposed || !this.#vadNeedsGmm()) return Promise.resolve(null);
    if (this._vadDetector) return Promise.resolve(this._vadDetector);
    if (this._vadInitPromise) return this._vadInitPromise;
    const ctx = this.ctx;
    const promise = createWebRtcGmmVad()
      .then((detector) => {
        if (
          this._disposed ||
          (ctx && this.ctx !== ctx) ||
          !this.#vadNeedsGmm() ||
          this._vadWorkletActive
        ) {
          detector.dispose();
          return null;
        }
        this._vadDetector = detector;
        if (!this._vadWorkletFailed) this._vadError = null;
        this._vadLastVoice = null;
        this._vadLastVoiceAt = 0;
        this._vadStats = null;
        this.#notifyCaptureProcessingStatus();
        return detector;
      })
      .catch((error) => {
        if (this._disposed) return null;
        this._vadError = error;
        this._vadLastVoice = null;
        this._vadLastVoiceAt = 0;
        this._vadStats = null;
        console.warn("WebRTC GMM VAD unavailable, using RMS fallback:", error);
        this.#notifyCaptureProcessingStatus();
        return null;
      })
      .finally(() => {
        if (this._vadInitPromise === promise) this._vadInitPromise = null;
      });
    this._vadInitPromise = promise;
    return promise;
  }

  #handleVadFailure(error, { worklet = false } = {}) {
    this._vadError = error;
    this._vadLastVoice = null;
    this._vadLastVoiceAt = 0;
    this._vadStats = null;
    if (worklet) {
      this._vadWorkletActive = false;
      this._vadWorkletFailed = true;
      this._aecNode?.port?.postMessage({
        type: "vad-config",
        enabled: false,
        generation: this._vadGeneration,
      });
      console.warn(
        "WebRTC GMM VAD worklet failed, using main-thread fallback:",
        error,
      );
      this.#notifyCaptureProcessingStatus();
      if (this.#vadNeedsGmm() && this.ctx && !this._disposed) {
        void this.#ensureVadDetector();
      }
      return;
    }
    try {
      this._vadDetector?.dispose();
    } catch {}
    this._vadDetector = null;
    console.warn("WebRTC GMM VAD failed, using RMS fallback:", error);
    this.#notifyCaptureProcessingStatus();
  }

  #notifyCaptureProcessingStatus() {
    try {
      const status = this.getCaptureProcessingStatus();
      window.dispatchEvent(new CustomEvent("tsweb:audio-processing-status", {
        detail: {
          requested: {
            echoCancellation: this.echoCancellation,
            noiseSuppression: this.noiseSuppression,
            autoGainControl: false,
          },
          browserConstraint: {
            echoCancellation: this.echoCancellation && !this._aecActive,
            noiseSuppression: this.noiseSuppression,
            autoGainControl: false,
          },
          ...status,
        },
      }));
    } catch {}
  }

  #configureMicPreprocessor() {
    const settings = {
      enabled: this.noiseSuppression,
      agc: this.captureAutomaticGainControl,
      denoiserLevel: this.denoiserLevel,
    };
    this._micPreprocessor?.configure(settings);
    this._micPreprocessorRight?.configure(settings);
  }

  async #syncEchoCancellationEngine(generation) {
    if (this.echoCancellation) {
      if (this.ctx && !this._disposed && !this._aecActive) {
        await this.#activateAec(generation);
      }
    } else {
      this.#deactivateAec();
    }
    if (generation !== this._echoProcessingGeneration) {
      return this.echoCancellationSupported !== false;
    }
    if (!this.ctx || this._disposed) {
      return this.echoCancellationSupported !== false;
    }
    return this.#applyCaptureConstraints();
  }

  #createProcessingWorkletNode(module, enabled = false) {
    if (this._aecNode || !this.ctx || !module) return false;
    const vadEnabled = Boolean(
      this.#vadNeedsGmm() &&
      this.#vadWorkletUsable() &&
      this._vadRuntimeModule &&
      !this._vadWorkletFailed,
    );
    this._aecNode = new AudioWorkletNode(this.ctx, "ts-aec", {
      numberOfInputs: 2,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: "explicit",
      channelInterpretation: "speakers",
      processorOptions: {
        module,
        channels: this._captureChannels,
        enabled,
        vadEnabled,
        vadAggressiveness: WEBRTC_VAD_AGGRESSIVENESS,
        vadGeneration: this._vadGeneration,
      },
    });
    this._aecNode.port.onmessage = (event) => {
      this.#handleAecMessage(event.data);
    };
    this._aecReference?.connect(this._aecNode, 0, 1);
    if (this._captureNode && !this._aecOutputConnected) {
      this._aecNode.connect(this._captureNode, 0, 0);
      this._aecOutputConnected = true;
    }
    if (this._micSource && !this._micConnectedToAec) {
      try {
        this._micSource.disconnect?.();
      } catch {}
      this._micSource.connect(this._aecNode, 0, 0);
      this._micConnectedToAec = true;
    }
    return true;
  }

  async #activateAec(generation = this._echoProcessingGeneration) {
    if (this._aecActive) return true;
    const ctx = this.ctx;
    if (
      this._disposed ||
      !ctx ||
      ctx.state === "closed" ||
      !this._workletsReady ||
      !this._aecWorkletReady ||
      typeof AudioWorkletNode === "undefined"
    ) {
      this._aecError = new Error("WebRTC AEC3 AudioWorklet is unavailable");
      this.#deactivateAec({ preserveError: true });
      return false;
    }
    if (!webRtcAecInternalSampleRate(ctx.sampleRate)) {
      this._aecError = new Error(
        `WebRTC AEC3 requires a positive audio context sample rate, got ${ctx.sampleRate}`,
      );
      this.#deactivateAec({ preserveError: true });
      return false;
    }
    let runtime;
    try {
      runtime = await initializeWebRtcAec();
    } catch (error) {
      this._aecError = error;
      this.#deactivateAec({ preserveError: true });
      return false;
    }
    if (
      this._disposed ||
      this.ctx !== ctx ||
      ctx.state === "closed" ||
      generation !== this._echoProcessingGeneration ||
      !this.echoCancellation
    ) {
      return false;
    }
    try {
      const created = this.#createProcessingWorkletNode(runtime.module, true);
      this._aecLatencySamples = aecWorkletLatencySamples(ctx.sampleRate);
      this._captureLatencySamples = this._aecLatencySamples;
      this._aecActive = true;
      this._aecError = null;
      this._aecStats = null;
      this._aecChannelStats = null;
      this._captureConstraintGeneration += 1;
      this.#sendCaptureLatency();
      this.resetMicCapture({ resetCapture: true });
      if (!created) {
        this._aecNode.port.postMessage({
          type: "reset",
          enabled: true,
          channels: this._captureChannels,
        });
      }
      return true;
    } catch (error) {
      this._aecError = error;
      this.#deactivateAec({ preserveError: true });
      return false;
    }
  }

  #deactivateAec({ preserveError = false } = {}) {
    const wasActive = this._aecActive;
    this._aecActive = false;
    this._aecLatencySamples = 0;
    this._captureLatencySamples = 0;
    this._aecStats = null;
    this._aecChannelStats = null;
    if (!preserveError) this._aecError = null;
    this.#sendCaptureLatency();
    if (this._captureNode) {
      this._captureNode.port?.postMessage({ type: "reset" });
    }
    this.resetMicCapture();
    this._aecNode?.port?.postMessage({ type: "enabled", enabled: false });
    if (wasActive) this._captureConstraintGeneration += 1;
  }

  #handleAecMessage(message) {
    if (!message) return;
    if (message.type === "vad") {
      if (
        !this._vadWorkletActive ||
        Number(message.generation) !== this._vadGeneration
      ) {
        return;
      }
      this._vadLastVoice =
        typeof message.voice === "boolean" ? message.voice : null;
      this._vadLastVoiceAt = performance.now();
      this._vadStats = message.stats ? { ...message.stats } : null;
      return;
    }
    if (message.type === "vad-error") {
      if (!this._vadWorkletActive) return;
      if (
        message.generation !== undefined &&
        Number(message.generation) !== this._vadGeneration
      ) {
        return;
      }
      this.#handleVadFailure(
        new Error(message.message || "WebRTC GMM VAD worklet processing failed"),
        { worklet: true },
      );
      return;
    }
    if (message.type === "stats") {
      if (!this._aecActive) return;
      this._aecStats = message.stats ?? null;
      this._aecChannelStats = Array.isArray(message.channelStats)
        ? message.channelStats
        : null;
      return;
    }
    if (message.type === "error") {
      if (!this._aecActive) return;
      this._aecError = new Error(message.message || "WebRTC AEC3 processing failed");
      this.#deactivateAec({ preserveError: true });
      void this.#applyCaptureConstraints().catch(() => false);
    }
  }

  #sendCaptureLatency() {
    if (!this._captureNode?.port?.postMessage) return;
    if (this._captureLatencyReported === this._captureLatencySamples) return;
    this._captureLatencyReported = this._captureLatencySamples;
    this._captureNode.port.postMessage({
      type: "latency",
      samples: this._captureLatencySamples,
    });
  }

  setOutputProcessing(settings = {}) {
    const previousEchoCancellation = this.echoCancellation;
    if (typeof settings.automaticGainControl === "boolean") {
      this.automaticGainControl = settings.automaticGainControl;
    }
    if (typeof settings.echoCancellation === "boolean") {
      this.echoCancellation = settings.echoCancellation;
    }
    if (Number.isFinite(Number(settings.echoReductionLevel))) {
      this.echoReductionLevel = Math.max(-40, Math.min(0, Number(settings.echoReductionLevel)));
      this.setDuckingDb(Math.abs(this.echoReductionLevel));
    }
    if (typeof settings.comfortNoise === "boolean") {
      this.comfortNoise = settings.comfortNoise;
    }
    if (Number.isFinite(Number(settings.comfortNoiseLevel))) {
      this.comfortNoiseLevel = Math.max(-200, Math.min(0, Number(settings.comfortNoiseLevel)));
    }
    this._comfortNoise = this.comfortNoise;
    this._comfortNoiseLevel = this.comfortNoiseLevel;
    if (typeof settings.adaptiveJitterDepth === "boolean") {
      this.setAdaptiveJitterDepth(settings.adaptiveJitterDepth);
    }
    const echoChanged = previousEchoCancellation !== this.echoCancellation;
    const captureConstraints = echoChanged
      ? this.#syncEchoCancellationEngine(++this._echoProcessingGeneration)
      : Promise.resolve(this.echoCancellationSupported !== false);
    this.#configurePlaybackAgc();
    this.#configurePlaybackAgc(this._audioTestPlaybackAgc);
    this.#sendPlaybackProcessing();
    return captureConstraints;
  }

  #sendPlaybackProcessing() {
    this._playNode?.port.postMessage({
      type: "processing",
      comfortNoise: this.comfortNoise,
      comfortNoiseLevel: this.comfortNoiseLevel,
    });
  }

  async setCaptureDevice(deviceId = "browser_default") {
    const normalizedDeviceId = deviceId === "browser_default" ? "" : String(deviceId || "");
    if (this._pendingCaptureGeneration === this._captureDeviceGeneration &&
        this._requestedCaptureDeviceId === normalizedDeviceId) {
      return this._captureDeviceTransaction;
    }
    this._requestedCaptureDeviceId = normalizedDeviceId;
    const generation = ++this._captureDeviceGeneration;
    if (this._disposed) return false;
    if (!this._captureRoutingAllowed) return false;
    if (!this.ctx) {
      if (generation === this._captureDeviceGeneration) {
        this.captureDeviceId = normalizedDeviceId;
        this._appliedCaptureDeviceId = normalizedDeviceId;
      }
      return true;
    }
    this._pendingCaptureGeneration = generation;
    const transaction = this._captureDeviceTransaction
      .then(() => this.#applyCaptureDevice(normalizedDeviceId, generation))
      .finally(() => {
        if (this._pendingCaptureGeneration === generation) this._pendingCaptureGeneration = null;
      });
    this._captureDeviceTransaction = transaction.catch(() => false);
    return transaction;
  }

  async #applyCaptureDevice(deviceId, generation) {
    if (
      !this._captureRoutingAllowed ||
      this._disposed ||
      generation !== this._captureDeviceGeneration
    ) return false;
    if (
      deviceId === this._appliedCaptureDeviceId &&
      this._micSource &&
      this.getClientStateAvailability().inputHardware
    ) {
      return true;
    }
    if (!navigator.mediaDevices?.getUserMedia || !this.#ensureCapturePipeline()) {
      if (!navigator.mediaDevices?.getUserMedia) {
        this.micError = new Error("microphone access is unavailable");
      }
      return false;
    }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: this.#captureAudioConstraints(deviceId),
      });
      const track = stream.getAudioTracks()[0];
      if (track?.readyState !== "live") throw new Error("audio input track is unavailable");
      if (
        !this._captureRoutingAllowed ||
        this._disposed ||
        generation !== this._captureDeviceGeneration ||
        (!this._captureNode && !this._micProc)
      ) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }
      const source = this.ctx.createMediaStreamSource(stream);
      if (this._aecNode) {
        source.connect(this._aecNode, 0, 0);
        this._micConnectedToAec = true;
      } else if (this._captureNode) {
        source.connect(this._captureNode);
        this._micConnectedToAec = false;
      }
      else source.connect(this._micProc);
      const previousSource = this._micSource;
      const previousStream = this._stream;
      this._stream = stream;
      this._micSource = source;
      track.addEventListener?.("ended", () => {
        if (this._disposed || this._stream !== stream) return;
        this.suspendCapture(new Error("audio input track ended"));
        this._onCaptureEnded?.(this);
      }, { once: true });
      previousSource?.disconnect?.();
      previousStream?.getTracks().forEach(track => track.stop());
      this.captureDeviceId = deviceId;
      this._appliedCaptureDeviceId = deviceId;
      this.micAvailable = true;
      this.micError = null;
      this.resetMicCapture({ resetAec: true, resetCapture: true });
      this._micPreprocessor?.reset();
      await this.#applyCaptureConstraints();
      return generation === this._captureDeviceGeneration;
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (
        this._captureRoutingAllowed &&
        generation === this._captureDeviceGeneration &&
        !this._disposed
      ) {
        this.micError = error;
        this.micAvailable = Boolean(this._micSource && this.getClientStateAvailability().inputHardware);
      }
      return false;
    }
  }

  setDuckingDb(value) {
    this.duckingDb = Math.max(0, Math.min(40, Math.abs(Number(value) || 0)));
    this.#applyMasterGain(
      this._duckingActive
        ? this.outputVolume * 10 ** (-this.duckingDb / 20)
        : this.outputVolume,
    );
  }

  async setPlaybackDevice(deviceId = "browser_default", options = {}) {
    const normalizedDeviceId =
      deviceId === "browser_default" || deviceId === "" ? "" : String(deviceId || "");
    this._requestedPlaybackDeviceId = normalizedDeviceId;
    const generation = ++this._playbackDeviceGeneration;
    if (this._disposed) return false;
    if (!this.ctx) {
      if (generation === this._playbackDeviceGeneration) {
        this._playbackDeviceId = normalizedDeviceId;
        this._appliedPlaybackDeviceId = normalizedDeviceId;
        this._playbackDeviceAvailable = true;
      }
      return true;
    }
    const transaction = this._playbackDeviceTransaction.then(async () => {
      if (this._disposed || generation !== this._playbackDeviceGeneration) return false;
      if (
        normalizedDeviceId === this._appliedPlaybackDeviceId &&
        this._playbackDeviceAvailable &&
        options.force !== true
      ) {
        return true;
      }
      if (typeof this.ctx?.setSinkId !== "function") {
        if (generation === this._playbackDeviceGeneration) {
          this.#setPlaybackAvailable(true);
        }
        return false;
      }
      try {
        await this.ctx.setSinkId(normalizedDeviceId);
        if (this._disposed || generation !== this._playbackDeviceGeneration) return false;
        this._playbackDeviceId = normalizedDeviceId;
        this._appliedPlaybackDeviceId = normalizedDeviceId;
        this.#setPlaybackAvailable(true);
        return true;
      } catch {
        if (generation === this._playbackDeviceGeneration && !this._disposed) {
          this.#setPlaybackAvailable(false);
        }
        return false;
      }
    });
    this._playbackDeviceTransaction = transaction.catch(() => false);
    return transaction;
  }

  suspendCapture(error = null) {
    ++this._captureDeviceGeneration;
    ++this._captureInitGeneration;
    ++this._captureConstraintGeneration;
    // Permission prompts and track constraints can stay pending indefinitely.
    // New capture requests must not wait for an invalidated generation.
    this._pendingCaptureGeneration = null;
    this._captureDeviceTransaction = Promise.resolve(false);
    this._captureConstraintTransaction = Promise.resolve(false);
    try {
      this._micSource?.disconnect?.();
      this._stream?.getTracks().forEach(track => track.stop());
    } catch {}
    this._micSource = null;
    this._stream = null;
    this._micConnectedToAec = false;
    this.micAvailable = false;
    this.micError = error;
    this.micLevel = 0;
    this.resetMicCapture({ resetAec: true, resetCapture: true });
    if (this._duckingActive) {
      this._duckingActive = false;
      this.#applyMasterGain(this.outputVolume);
    }
  }

  setCaptureRoutingAllowed(allowed = true) {
    this._captureRoutingAllowed = Boolean(allowed);
    if (!this._captureRoutingAllowed) this.suspendCapture();
    return this._captureRoutingAllowed;
  }

  markPlaybackDeviceUnavailable() {
    ++this._playbackDeviceGeneration;
    this.#setPlaybackAvailable(false);
  }

  #setPlaybackAvailable(available) {
    this._playbackDeviceAvailable = available;
    this.setOutputVolume(this.outputVolume);
  }

  getClientStateAvailability() {
    const inputTrack = this._stream
      ?.getAudioTracks?.()
      .find(track => track.readyState === "live");
    return Object.freeze({
      inputHardware: Boolean(this.micAvailable && inputTrack),
      outputHardware: Boolean(
        this._playbackDeviceAvailable &&
        this.ctx &&
        this.ctx.state !== "closed"
      ),
    });
  }

  resetMicCapture({ resetAec = false, resetCapture = false } = {}) {
    this._captureCutoff = this.ctx?.currentTime ?? -Infinity;
    this._micFill = 0;
    this._micPreRollFill = 0;
    this._vadPreRoll = [];
    this._voiceActiveUntil = 0;
    this._micGateOpen = false;
    this._vadLastVoice = null;
    this._vadLastVoiceAt = 0;
    this._vadStats = null;
    this._vadGeneration += 1;
    if (this._vadDetector) {
      try {
        this._vadDetector.reset();
      } catch (error) {
        this.#handleVadFailure(error);
      }
    }
    this._micResampler?.reset();
    this._micResamplerRight?.reset();
    this._micPreprocessor?.flush();
    this._micPreprocessorRight?.flush();
    if (resetCapture) {
      this._captureNode?.port?.postMessage({ type: "reset" });
    }
    if (this._vadWorkletActive) {
      this._aecNode?.port?.postMessage({
        type: "vad-reset",
        generation: this._vadGeneration,
      });
    }
    if (resetAec) {
      this._aecNode?.port?.postMessage({ type: "reset" });
    }
  }

  #ensureStereoMicPreprocessor() {
    if (this._micPreprocessorRight) return this._micPreprocessorRight;
    const runtime = this._speexPreprocessorRuntime ?? this._micPreprocessor?._runtime;
    if (!runtime) return null;
    try {
      this._micPreprocessorRight = new SpeexStreamingPreprocessor(this._sourceRate, {
        runtime,
      });
      this.#configureMicPreprocessor();
    } catch {
      this._micPreprocessorRight = null;
    }
    return this._micPreprocessorRight;
  }

  #clearVadPreRoll() {
    this._micPreRollFill = 0;
    this._vadPreRoll = [];
  }

  #bufferVadPreRoll(samples, channels) {
    if (!samples.length) return;
    const frameLength = FRAME_SAMPLES * channels;
    if (this._micPreRollAcc.length !== frameLength) {
      this._micPreRollAcc = new Float32Array(frameLength);
      this._micPreRollFill = 0;
      this._vadPreRoll = [];
    }
    let offset = 0;
    while (offset < samples.length) {
      const take = Math.min(
        frameLength - this._micPreRollFill,
        samples.length - offset,
      );
      this._micPreRollAcc.set(
        samples.subarray(offset, offset + take),
        this._micPreRollFill,
      );
      this._micPreRollFill += take;
      offset += take;
      if (this._micPreRollFill !== frameLength) continue;
      const frame = this._micPreRollAcc.slice();
      this._micPreRollFill = 0;
      const frameLevel = rms(frame);
      if (
        frameLevel < VAD_PREROLL_MIN_RMS ||
        frameLevel > VAD_PREROLL_MAX_RMS
      ) {
        this._vadPreRoll = [];
        continue;
      }
      this._vadPreRoll.push(frame);
      if (this._vadPreRoll.length > VAD_PREROLL_FRAMES) {
        this._vadPreRoll.shift();
      }
    }
  }

  #emitMicFrame(rawFrame) {
    const frame = rawFrame.slice();
    if (this.micVolume !== 1) {
      for (let index = 0; index < frame.length; index += 1) {
        frame[index] = clamp(frame[index] * this.micVolume);
      }
    }
    this._onMicFrame(frame);
  }

  #feedMicFrames(samples, channels) {
    const frameLength = FRAME_SAMPLES * channels;
    if (this._micAcc.length !== frameLength) {
      this._micAcc = new Float32Array(frameLength);
      this._micFill = 0;
    }
    let offset = 0;
    while (offset < samples.length) {
      const take = Math.min(
        frameLength - this._micFill,
        samples.length - offset,
      );
      this._micAcc.set(samples.subarray(offset, offset + take), this._micFill);
      this._micFill += take;
      offset += take;
      if (this._micFill === frameLength) {
        this._micFill = 0;
        this.#emitMicFrame(this._micAcc);
      }
    }
  }

  _processMic(input, startTime) {
    if (this._disposed || !this._captureRoutingAllowed) return;
    if (startTime < this._captureCutoff) return;
    const channels = this._captureChannels === 2 && input.length % 2 === 0 ? 2 : 1;
    const inputFrames = input.length / channels;
    const preprocessor = this._micPreprocessor;
    if (
      preprocessor &&
      preprocessor.latencyGeneration !== this._micPreprocessorLatencyGeneration
    ) {
      this._micPreprocessorLatencyGeneration = preprocessor.latencyGeneration;
      this._micPreprocessorPendingLatency = preprocessor.latencySamples;
    }
    let primingFrames = 0;
    let processedNative = null;
    if (preprocessor?.active) {
      if (channels === 1) {
        primingFrames = Math.min(inputFrames, this._micPreprocessorPendingLatency);
        this._micPreprocessorPendingLatency -= primingFrames;
        processedNative = preprocessor.process(input);
      } else {
        const rightPreprocessor = this.#ensureStereoMicPreprocessor();
        if (rightPreprocessor) {
          primingFrames = Math.min(inputFrames, this._micPreprocessorPendingLatency);
          this._micPreprocessorPendingLatency -= primingFrames;
          const { left, right } = deinterleaveStereo(input);
          processedNative = interleaveStereo(
            preprocessor.process(left),
            rightPreprocessor.process(right),
          );
        }
      }
    }
    const preprocessLatencyFrames = processedNative
      ? preprocessor.latencySamples - primingFrames
      : 0;
    const samples = this._resampleMic(processedNative ?? input, channels);
    const rawLevel = rms(samples);
    const noiseThresholds = [0.006, 0.009, 0.014, 0.022];
    let captureGain = 1;
    if (
      !processedNative &&
      this.noiseSuppression &&
      rawLevel < noiseThresholds[this.denoiserLevel]
    ) {
      const attenuation = 1 - Math.min(0.82, this.denoiserLevel * 0.2);
      captureGain *= attenuation;
      for (let i = 0; i < samples.length; i++) samples[i] *= attenuation;
    }
    const level = rms(samples);
    if (this.typingSuppression) {
      let peak = 0;
      for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
      if (peak > 0.035 && peak > level * 3.5) {
        this._typingHoldUntil = performance.now() + 140;
      }
      this._typingGain = performance.now() < this._typingHoldUntil ? 0.18 : 1;
      if (this._typingGain < 1) {
        captureGain *= this._typingGain;
        for (let i = 0; i < samples.length; i++) samples[i] *= this._typingGain;
      }
    }
    let gmmVoice = null;
    let gmmActive = false;
    if (this.#vadNeedsGmm()) {
      if (this._vadWorkletActive) {
        gmmActive = true;
        const verdictAge = performance.now() - this._vadLastVoiceAt;
        if (
          typeof this._vadLastVoice === "boolean" &&
          this._vadLastVoiceAt > 0 &&
          verdictAge <= 250
        ) {
          gmmVoice = this._vadLastVoice;
        }
      } else if (this._vadDetector) {
        gmmActive = true;
        try {
          const result = this._vadDetector.process(samples, channels);
          this._vadLastVoice = result.voice ?? null;
          this._vadStats = result.stats ?? null;
          if (typeof result.voice === "boolean") gmmVoice = result.voice;
        } catch (error) {
          this.#handleVadFailure(error);
          gmmActive = this._vadDetector !== null;
        }
      }
    }
    this.micLevel = Math.min(1, level * this.micVolume * 8);
    if (this._audioTestCapture) {
      this._audioTestCapture.push(
        channels === 2 ? downmixStereo(samples) : samples.slice(),
      );
    }
    if (this._recordingTap) {
      const captureOffsetFrames = processedNative ? primingFrames : 0;
      const captureFrames = inputFrames - captureOffsetFrames;
      if (captureFrames > 0) {
        let capture;
        if (this._sourceRate === SAMPLE_RATE) {
          const sampleStart = captureOffsetFrames * channels;
          capture = samples.slice(
            sampleStart,
            sampleStart + captureFrames * channels,
          );
          if (channels === 2) capture = downmixStereo(capture);
        } else {
          const source = processedNative ?? input;
          capture = new Float32Array(captureFrames);
          for (let frame = 0; frame < captureFrames; frame += 1) {
            let mixed = 0;
            for (let channel = 0; channel < channels; channel += 1) {
              mixed += source[
                (captureOffsetFrames + frame) * channels + channel
              ] ?? 0;
            }
            capture[frame] = (mixed / channels) * captureGain;
          }
        }
        const captureStartTime = preprocessLatencyFrames > 0
          ? startTime - preprocessLatencyFrames / this._sourceRate
          : startTime;
        this._recordingTap.capture(
          capture,
          Math.round(captureStartTime * this._sourceRate),
        );
      }
    }
    const now = performance.now();
    const configuredThreshold = Math.max(0.0001, Math.min(1, 10 ** (this.vadLevelDb / 20)));
    let voiceDetected;
    if (this.vadMode === "volume_gate") {
      voiceDetected = level > configuredThreshold;
    } else if (gmmActive && typeof gmmVoice === "boolean") {
      voiceDetected = this.vadMode === "hybrid"
        ? gmmVoice && level > configuredThreshold
        : gmmVoice;
    } else if (gmmActive) {
      // The GMM detector is active but still warming up or waiting for a fresh
      // verdict. Keep the gate closed instead of falling back to a loud RMS
      // frame, which would leak startup noise.
      voiceDetected = false;
    } else {
      const fallbackThreshold = this.vadMode === "hybrid"
        ? Math.max(VAD_THRESHOLD, configuredThreshold)
        : VAD_THRESHOLD;
      voiceDetected = level > fallbackThreshold;
    }
    const canTransmit = this.micEnabled && !this._audioTestTransmitSuppressed && (!this.ptt || this.pttHeld);
    if (!canTransmit || !this.vadEnabled) this._voiceActiveUntil = 0;
    else if (voiceDetected) this._voiceActiveUntil = now + VAD_HANGOVER_MS;
    const gated = canTransmit && (!this.vadEnabled || now < this._voiceActiveUntil);
    const opened = gated && !this._micGateOpen;
    const canPreRoll = gmmActive && canTransmit;
    if (!canPreRoll) this.#clearVadPreRoll();
    if (now - this._lastLevelEventAt >= 80) {
      this._lastLevelEventAt = now;
      window.dispatchEvent(new CustomEvent("tsweb:audio-level", {
        detail: {
          level: this.micLevel,
          // The VAD slider must measure the same signal as the gate.
          db: level > 0 ? 20 * Math.log10(level) : -Infinity,
          active: gated,
        },
      }));
    }
    if (gated !== this._duckingActive) {
      this._duckingActive = gated;
      this.#applyMasterGain(gated ? this.outputVolume * 10 ** (-this.duckingDb / 20) : this.outputVolume);
    }
    if (gated !== this._micGateOpen) {
      this._micGateOpen = gated;
      this._onMicGateChange?.(gated);
    }

    // Device callbacks need not align with the 20 ms encoder frame boundary.
    if (!this._onMicFrame) {
      this._micFill = 0;
      this.#clearVadPreRoll();
      return;
    }
    if (!gated) {
      this._micFill = 0;
      if (canPreRoll) this.#bufferVadPreRoll(samples, channels);
      return;
    }
    if (opened && canPreRoll) {
      const preRoll = this._vadPreRoll;
      this._vadPreRoll = [];
      for (const frame of preRoll) this.#emitMicFrame(frame);
      if (this._micPreRollFill > 0) {
        const partial = this._micPreRollAcc.slice(0, this._micPreRollFill);
        this._micPreRollFill = 0;
        this.#feedMicFrames(partial, channels);
      }
    } else {
      this.#clearVadPreRoll();
    }
    this.#feedMicFrames(samples, channels);
  }

  _resample(input, inRate, outRate) {
    const ratio = outRate / inRate;
    const output = new Float32Array(Math.round(input.length * ratio));
    for (let i = 0; i < output.length; i++) {
      const position = i / ratio;
      const a = Math.floor(position);
      const b = Math.min(a + 1, input.length - 1);
      const fraction = position - a;
      output[i] = input[a] * (1 - fraction) + input[b] * fraction;
    }
    return output;
  }

  _resampleMic(input, channels = 1) {
    if (this._sourceRate === SAMPLE_RATE) return input;
    if (this._micResamplerChannels !== channels) {
      this._micResampler?.dispose?.();
      this._micResamplerRight?.dispose?.();
      this._micResampler = null;
      this._micResamplerRight = null;
      this._micResamplerChannels = channels;
    }
    if (
      !this._micResampler ||
      this._micResampler.inputRate !== this._sourceRate ||
      this._micResampler.outputRate !== SAMPLE_RATE
    ) {
      this._micResampler?.dispose?.();
      this._micResampler = new StreamingResampler(this._sourceRate, SAMPLE_RATE);
    }
    if (channels === 1) return this._micResampler.process(input);
    if (
      !this._micResamplerRight ||
      this._micResamplerRight.inputRate !== this._sourceRate ||
      this._micResamplerRight.outputRate !== SAMPLE_RATE
    ) {
      this._micResamplerRight?.dispose?.();
      this._micResamplerRight = new StreamingResampler(this._sourceRate, SAMPLE_RATE);
    }
    const { left, right } = deinterleaveStereo(input);
    return interleaveStereo(
      this._micResampler.process(left),
      this._micResamplerRight.process(right),
    );
  }

  #disposePlaybackResamplers(streamId) {
    const key = String(streamId);
    for (const suffix of [":0", ":1"]) {
      const resamplerKey = `${key}${suffix}`;
      this._playbackResamplers.get(resamplerKey)?.dispose?.();
      this._playbackResamplers.delete(resamplerKey);
    }
  }

  #playbackResampler(key, outputRate, channels) {
    let resampler = this._playbackResamplers.get(key);
    if (
      !resampler ||
      resampler.inputRate !== SAMPLE_RATE ||
      resampler.outputRate !== outputRate ||
      resampler.playbackChannels !== channels
    ) {
      resampler?.dispose?.();
      resampler = new StreamingResampler(SAMPLE_RATE, outputRate);
      resampler.playbackChannels = channels;
      this._playbackResamplers.set(key, resampler);
    }
    return resampler;
  }

  _resamplePlayback(streamId, input, channels = 1) {
    const normalizedChannels = normalizeChannels(channels);
    const outputRate = this.ctx?.sampleRate ?? SAMPLE_RATE;
    if (outputRate === SAMPLE_RATE) return input;
    const key = String(streamId);
    const leftKey = `${key}:0`;
    const existing = this._playbackResamplers.get(leftKey);
    if (
      existing?.playbackChannels &&
      existing.playbackChannels !== normalizedChannels
    ) {
      this.#disposePlaybackResamplers(streamId);
    }
    if (normalizedChannels === 1) {
      return this.#playbackResampler(leftKey, outputRate, 1).process(input);
    }
    const { left, right } = deinterleaveStereo(input);
    const leftOutput = this.#playbackResampler(leftKey, outputRate, 2).process(left);
    const rightOutput = this.#playbackResampler(
      `${key}:1`,
      outputRate,
      2,
    ).process(right);
    return interleaveStereo(leftOutput, rightOutput);
  }

  play(streamId, pcm, channels = 1) {
    if (!this.ctx) return;
    const streamChannels = normalizeChannels(channels);
    const samples = this._resamplePlayback(streamId, pcm, streamChannels);
    const settings = this._streamSettings.get(streamId) ?? { volume: 1, muted: false };
    if (this._playNode) {
      this._playQueue.push({
        type: "push",
        streamId,
        samples,
        channels: streamChannels,
      });
      if (!this._playFlushScheduled) {
        this._playFlushScheduled = true;
        queueMicrotask(() => this._flushPlayQueue());
      }
    } else {
      this._fallbackMixer.push(streamId, samples, settings, streamChannels);
    }
  }

  startAudioTestCapture() {
    this.resetMicCapture();
    this._audioTestCapture = [];
    this._audioTestTransmitSuppressed = true;
    return true;
  }

  stopAudioTestCapture() {
    if (this._audioTestTransmitSuppressed) this.resetMicCapture();
    const chunks = this._audioTestCapture ?? [];
    this._audioTestCapture = null;
    this._audioTestTransmitSuppressed = false;
    const length = chunks.reduce((total, samples) => total + samples.length, 0);
    const pcm = new Float32Array(length);
    let offset = 0;
    for (const samples of chunks) {
      pcm.set(samples, offset);
      offset += samples.length;
    }
    return pcm;
  }

  startAudioTestPlayback(pcm, { loop = true } = {}) {
    this.stopAudioTestPlayback();
    if (
      !this.ctx ||
      !this._audioTestPlaybackAgc ||
      !this._audioTestPlaybackGain ||
      !(pcm instanceof Float32Array) ||
      pcm.length === 0
    ) {
      return false;
    }
    try {
      const samples = this.ctx.sampleRate === SAMPLE_RATE
        ? pcm
        : this._resample(pcm, SAMPLE_RATE, this.ctx.sampleRate);
      const buffer = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.connect(this._audioTestPlaybackAgc);
      source.start();
      this._audioTestSource = source;
      this._audioTestStartedAt = this.ctx.currentTime;
      return true;
    } catch {
      this._audioTestSource = null;
      return false;
    }
  }

  stopAudioTestPlayback() {
    const source = this._audioTestSource;
    this._audioTestSource = null;
    this._audioTestStartedAt = 0;
    if (!source) return false;
    try {
      source.stop();
      source.disconnect?.();
    } catch {}
    return true;
  }

  startRecordingTap(tap) {
    if (
      !this.ctx ||
      !tap ||
      typeof tap.capture !== "function" ||
      typeof tap.client !== "function" ||
      typeof tap.master !== "function"
    ) {
      return false;
    }
    this.stopRecordingTap();
    this._recordingTap = tap;
    this._recordingId++;
    if (tap.recordClients !== false) {
      this._playNode?.port.postMessage({ type: "recording", id: this._recordingId });
    }

    if (this._workletsReady && this._masterGain) {
      try {
        this._recordingNode = new AudioWorkletNode(this.ctx, "ts-recording-tap", {
          numberOfInputs: 1,
          numberOfOutputs: 0,
          channelCount: 1,
          channelCountMode: "explicit",
        });
        this._recordingNode.port.onmessage = (event) => {
          if (event.data?.type !== "master" || this._recordingTap !== tap) return;
          const samples = event.data.samples;
          if (samples instanceof Float32Array) tap.master(samples, event.data.startFrame);
        };
        this._masterGain.connect(this._recordingNode);
        return true;
      } catch (error) {
        this._recordingNode = null;
        console.warn("Recording master tap unavailable, using compatibility path:", error);
      }
    }

    if (this._masterGain) {
      try {
        this._recordingFallbackNode = this.ctx.createScriptProcessor(1024, 1, 1);
        this._recordingFallbackNode.onaudioprocess = (event) => {
          if (this._recordingTap !== tap) return;
          const samples = event.inputBuffer.getChannelData(0).slice();
          tap.master(samples, Math.round(event.playbackTime * this.ctx.sampleRate) - samples.length);
        };
        this._recordingFallbackSink = this.ctx.createGain();
        this._recordingFallbackSink.gain.value = 0;
        this._masterGain.connect(this._recordingFallbackNode);
        this._recordingFallbackNode.connect(this._recordingFallbackSink).connect(this.ctx.destination);
        return true;
      } catch (error) {
        console.warn("Recording master tap unavailable:", error);
      }
    }
    this.stopRecordingTap();
    return false;
  }

  stopRecordingTap() {
    const hadTap = this._recordingTap !== null;
    if (hadTap) this._playNode?.port.postMessage({ type: "recording", id: 0 });
    this._recordingTap = null;
    try {
      if (this._recordingNode) this._masterGain?.disconnect(this._recordingNode);
      if (this._recordingFallbackNode) this._masterGain?.disconnect(this._recordingFallbackNode);
      this._recordingNode?.disconnect();
      this._recordingNode?.port?.close?.();
      if (this._recordingFallbackNode) this._recordingFallbackNode.onaudioprocess = null;
      this._recordingFallbackNode?.disconnect();
      this._recordingFallbackSink?.disconnect();
    } catch {}
    this._recordingNode = null;
    this._recordingFallbackNode = null;
    this._recordingFallbackSink = null;
    return hadTap;
  }

  getAudioTestPlaybackPosition() {
    const source = this._audioTestSource;
    const buffer = source?.buffer;
    if (!source || !buffer || !this.ctx) return 0;
    const elapsed = Math.max(0, this.ctx.currentTime - this._audioTestStartedAt);
    if (source.loop) return buffer.duration > 0 ? elapsed % buffer.duration : 0;
    return Math.min(buffer.duration, elapsed);
  }

  _flushPlayQueue() {
    this._playFlushScheduled = false;
    if (!this._playNode || this._playQueue.length === 0) return;
    const items = this._playQueue;
    this._playQueue = [];
    // A settings message can reach the worklet between play() and this microtask.
    for (const item of items) {
      Object.assign(item, this._streamSettings.get(item.streamId) ?? { volume: 1, muted: false });
    }
    this._playNode.port.postMessage({ type: "pushBatch", items }, items.map((item) => item.samples.buffer));
  }

  setMicVolume(volume) {
    this.micVolume = Math.max(0, Math.min(2, volume));
  }

  setOutputVolume(volume) {
    this.outputVolume = Math.max(0, Math.min(2, volume));
    this.outLevel = Math.min(1, this._rawOutLevel * this.outputVolume);
    this.#applyMasterGain(this._duckingActive ? this.outputVolume * 10 ** (-this.duckingDb / 20) : this.outputVolume);
    this.#applyAudioTestGain(this.outputVolume);
  }

  #applyMasterGain(value) {
    if (this._masterGain && this.ctx) {
      this._masterGain.gain.setTargetAtTime(this._playbackDeviceAvailable ? value : 0, this.ctx.currentTime, 0.015);
    }
  }

  #applyAudioTestGain(value) {
    if (this._audioTestPlaybackGain && this.ctx) {
      this._audioTestPlaybackGain.gain.setTargetAtTime(this._playbackDeviceAvailable ? value : 0, this.ctx.currentTime, 0.015);
    }
  }

  #sendPrioritySpeakerState() {
    this._playNode?.port.postMessage({
      type: "priority",
      speakers: [...this._prioritySpeakers],
      attenuation: this._prioritySpeakerAttenuation,
    });
  }

  #sendAdaptiveJitterDepth() {
    this._playNode?.port.postMessage({
      type: "resilience",
      adaptiveJitterDepth: this._adaptiveJitterDepth,
    });
  }

  #sendPendingVoicePacketLoss() {
    if (!this._playNode) return;
    for (const [streamId, count] of this._pendingVoicePacketLoss) {
      for (let i = 0; i < count; i++) {
        this._playNode.port.postMessage({ type: "packetLoss", streamId });
      }
    }
    this._pendingVoicePacketLoss.clear();
  }

  #queuePendingVoicePacketLoss(streamId) {
    const pending = this._pendingVoicePacketLoss.get(streamId) ?? 0;
    if (pending >= MAX_LOSS_BOOSTS_PER_STREAM) return;
    if (
      !this._pendingVoicePacketLoss.has(streamId) &&
      this._pendingVoicePacketLoss.size >= MAX_PENDING_LOSS_STREAMS
    ) {
      const oldest = this._pendingVoicePacketLoss.keys().next().value;
      this._pendingVoicePacketLoss.delete(oldest);
    }
    this._pendingVoicePacketLoss.set(
      streamId,
      Math.min(MAX_LOSS_BOOSTS_PER_STREAM, pending + 1),
    );
  }

  #configurePlaybackAgc(compressor = this._playbackAgc) {
    if (!compressor || !this.ctx) return;
    const now = this.ctx.currentTime;
    const enabled = this.automaticGainControl === true;
    compressor.threshold.setTargetAtTime(enabled ? -24 : 0, now, 0.02);
    compressor.knee.setTargetAtTime(enabled ? 24 : 0, now, 0.02);
    compressor.ratio.setTargetAtTime(enabled ? 3 : 1, now, 0.02);
    compressor.attack.setTargetAtTime(enabled ? 0.003 : 0, now, 0.02);
    compressor.release.setTargetAtTime(enabled ? 0.25 : 0, now, 0.02);
  }

  setStreamVolume(streamId, volume) {
    const current = this._streamSettings.get(streamId) ?? { volume: 1, muted: false };
    const { volumeDb: _volumeDb, ...linearSettings } = current;
    const settings = {
      ...linearSettings,
      volume: Math.max(0, Math.min(2, volume)),
    };
    this._streamSettings.set(streamId, settings);
    this._playNode?.port.postMessage({ type: "settings", streamId, ...settings });
    this._fallbackMixer?.setStreamSettings(streamId, settings);
  }

  setStreamVolumeDb(streamId, db) {
    const current = this._streamSettings.get(streamId) ?? { volume: 1, muted: false };
    const settings = {
      ...current,
      volume: dbToGain(db),
      volumeDb: snapDb(db),
    };
    this._streamSettings.set(streamId, settings);
    this._playNode?.port.postMessage({ type: "settings", streamId, ...settings });
    this._fallbackMixer?.setStreamSettings(streamId, settings);
  }

  setStreamMuted(streamId, muted) {
    const current = this._streamSettings.get(streamId) ?? { volume: 1, muted: false };
    const settings = { ...current, muted: Boolean(muted) };
    this._streamSettings.set(streamId, settings);
    this._playNode?.port.postMessage({ type: "settings", streamId, ...settings });
    this._fallbackMixer?.setStreamSettings(streamId, settings);
  }

  setPrioritySpeakerAttenuation(speakerIds, db) {
    this._prioritySpeakers = new Set(
      Array.from(speakerIds ?? [], (id) => String(id)),
    );
    const finiteDb = Number.isFinite(db) ? db : 0;
    const clampedDb = finiteDb < 0 ? Math.max(-100, finiteDb) : 0;
    this._prioritySpeakerAttenuation = this._prioritySpeakers.size === 0
      ? 1
      : 10 ** (clampedDb / 20);
    this.#sendPrioritySpeakerState();
    this._fallbackMixer?.setPrioritySpeakerState(
      this._prioritySpeakers,
      this._prioritySpeakerAttenuation,
    );
  }

  setAdaptiveJitterDepth(enabled) {
    const adaptive = enabled !== false;
    this._adaptiveJitterDepth = adaptive;
    if (!adaptive) this._pendingVoicePacketLoss.clear();
    this.#sendAdaptiveJitterDepth();
    this._fallbackMixer?.setAdaptiveJitterDepth(adaptive);
  }

  noteVoicePacketLoss(streamId) {
    if (!this._adaptiveJitterDepth) return;
    if (this._playNode) {
      this._playNode.port.postMessage({ type: "packetLoss", streamId });
      this._fallbackMixer?.notePacketLoss(streamId);
      return;
    }
    if (this._playProc) {
      this._fallbackMixer?.notePacketLoss(streamId);
      return;
    }
    this._fallbackMixer?.notePacketLoss(streamId);
    this.#queuePendingVoicePacketLoss(streamId);
  }

  removeStream(streamId) {
    this._pendingVoicePacketLoss.delete(streamId);
    this.#disposePlaybackResamplers(streamId);
    this._playQueue = this._playQueue.filter(item => item.streamId !== streamId);
    if (this._playNode) this._playNode.port.postMessage({ type: "remove", streamId });
    this._fallbackMixer?.remove(streamId);
    this._streamSettings.delete(streamId);
  }

  resetPlayback({ keepSettings = false } = {}) {
    this._playQueue.length = 0;
    this._pendingVoicePacketLoss.clear();
    for (const resampler of this._playbackResamplers.values()) resampler.dispose?.();
    this._playbackResamplers.clear();
    this._prioritySpeakers.clear();
    this._prioritySpeakerAttenuation = 1;
    if (this._playNode) this._playNode.port.postMessage({ type: "clear" });
    this._fallbackMixer?.clear();
    if (!keepSettings) this._streamSettings.clear();
    this._rawOutLevel = 0;
    this.outLevel = 0;
  }

  dispose() {
    this._disposed = true;
    this.stopRecordingTap();
    ++this._captureDeviceGeneration;
    ++this._captureInitGeneration;
    ++this._playbackDeviceGeneration;
    ++this._captureConstraintGeneration;
    ++this._echoProcessingGeneration;
    this.stopAudioTestPlayback();
    this._pendingVoicePacketLoss.clear();
    for (const resampler of this._playbackResamplers.values()) resampler.dispose?.();
    this._playbackResamplers.clear();
    this._micResampler?.dispose?.();
    this._micResampler = null;
    this._micResamplerRight?.dispose?.();
    this._micResamplerRight = null;
    this._micResamplerChannels = 0;
    this._micPreprocessor?.dispose();
    this._micPreprocessor = null;
    this._micPreprocessorRight?.dispose();
    this._micPreprocessorRight = null;
    this._speexPreprocessorRuntime = null;
    this._micPreprocessorLatencyGeneration = -1;
    this._micPreprocessorPendingLatency = 0;
    this._aecActive = false;
    this._aecLatencySamples = 0;
    this._captureLatencySamples = 0;
    this._captureLatencyReported = 0;
    this._aecStats = null;
    this._aecChannelStats = null;
    this._aecError = null;
    this._vadInitPromise = null;
    this._vadWorkletActive = false;
    this._vadWorkletFailed = false;
    this._vadRuntimeModule = null;
    this._vadGeneration += 1;
    this._vadLastVoiceAt = 0;
    this._vadError = null;
    this._vadLastVoice = null;
    this._vadStats = null;
    this._micFill = 0;
    this.#clearVadPreRoll();
    try {
      this._vadDetector?.dispose();
    } catch {}
    this._vadDetector = null;
    this._aecWorkletReady = false;
    this._micConnectedToAec = false;
    this._aecNode?.port?.postMessage({ type: "dispose" });
    this._playNode?.port?.postMessage({ type: "clear" });
    this._fallbackMixer?.clear();
    this._audioTestCapture = null;
    this._audioTestTransmitSuppressed = false;
    try {
      this._micSource?.disconnect();
      this._captureNode?.disconnect();
      this._micProc?.disconnect();
      this._micMute?.disconnect();
      this._aecNode?.disconnect();
      this._aecReference?.disconnect();
      this._playNode?.disconnect();
      this._playProc?.disconnect();
      this._masterGain?.disconnect();
      this._audioTestPlaybackAgc?.disconnect();
      this._audioTestPlaybackGain?.disconnect();
      this._stream?.getTracks().forEach((track) => track.stop());
      void this.ctx?.close();
    } catch {}
    this.ctx = null;
    this._stream = null;
    this._micSource = null;
    this._aecNode = null;
    this._aecReference = null;
  }
}

/**
 * Sends audio client fields with acknowledgements and retries a full snapshot
 * after any uncertain update. Each connection generation owns its requests.
 */
function isAntiFloodRejection(error) {
  if (!error) return false;
  if (Number(error.code) === 524) return true;
  const message = typeof error === "string"
    ? error
    : String(error.message ?? error);
  return /\bflood(?:ing)?\b|\bid=524\b/i.test(message);
}

export class ReliableAudioClientStateSync {
  #synchronizer = createAudioClientStateSynchronizer();
  #awaitingInitialState = true;
  #sendState;
  #isConnected;
  #generation;
  #getState;
  #getFields;
  #setTimer;
  #clearTimer;
  #requestTimeoutMs;
  #minimumRetryDelayMs;
  #maximumRetryDelayMs;
  #floodRetryDelayMs;
  #nextRequestId = 0;
  #inFlight = new Map();
  #retryTimer = null;
  #retryDelayMs;
  #needsFullSnapshot = false;

  constructor({
    sendState,
    isConnected,
    generation,
    getState,
    getFields,
    setTimer = (callback, delay) => setTimeout(callback, delay),
    clearTimer = timer => clearTimeout(timer),
    requestTimeoutMs = 5_000,
    minimumRetryDelayMs = 1_000,
    maximumRetryDelayMs = 30_000,
    floodRetryDelayMs = 12_000,
  }) {
    if (typeof sendState !== "function") throw new TypeError("sendState must be a function");
    if (typeof isConnected !== "function") throw new TypeError("isConnected must be a function");
    if (typeof generation !== "function") throw new TypeError("generation must be a function");
    if (typeof getState !== "function") throw new TypeError("getState must be a function");
    if (typeof getFields !== "function") throw new TypeError("getFields must be a function");
    this.#sendState = sendState;
    this.#isConnected = isConnected;
    this.#generation = generation;
    this.#getState = getState;
    this.#getFields = getFields;
    this.#setTimer = setTimer;
    this.#clearTimer = clearTimer;
    this.#requestTimeoutMs = Math.max(1, Number(requestTimeoutMs) || 5_000);
    this.#minimumRetryDelayMs = Math.max(1, Number(minimumRetryDelayMs) || 1_000);
    this.#maximumRetryDelayMs = Math.max(
      this.#minimumRetryDelayMs,
      Number(maximumRetryDelayMs) || 30_000,
    );
    this.#floodRetryDelayMs = Math.min(
      this.#maximumRetryDelayMs,
      Math.max(
        this.#minimumRetryDelayMs,
        Number(floodRetryDelayMs) || 12_000,
      ),
    );
    this.#retryDelayMs = this.#minimumRetryDelayMs;
  }

  // Only trust the current user's raw server entry before the first local diff.
  // Later roster refreshes can lag behind a mute, hardware switch or REC update.
  observeInitialState(member, clientId, uid) {
    if (!this.#awaitingInitialState || !this.#isConnected() || !uid || !member ||
        member.id !== clientId || member.uid !== uid || member.isSelf !== true) return;
    const initial = {
      client_input_muted: member.inputMuted,
      client_output_muted: member.outputMuted,
      client_is_recording: member.isRecording,
      client_input_hardware: member.inputHardware,
      client_output_hardware: member.outputHardware,
    };
    const known = Object.keys(initial).filter(field => typeof initial[field] === "boolean");
    this.#synchronizer.diff(initial, known);
  }

  sync(nextState = this.#getState()) {
    if (!this.#isConnected() || this.#retryTimer !== null) return false;
    this.#awaitingInitialState = false;
    if (this.#needsFullSnapshot) this.#synchronizer.reset();
    const changes = this.#synchronizer.diff(nextState, this.#getFields());
    if (Object.keys(changes).length === 0) return true;

    const requestId = ++this.#nextRequestId;
    const generation = this.#generation();
    let sent = false;
    try {
      sent = this.#sendState({ requestId, changes }) === true;
    } catch {
      sent = false;
    }
    if (!sent) {
      this.#synchronizer.reset();
      this.#needsFullSnapshot = true;
      this.#scheduleRetry(generation);
      return false;
    }

    this.#needsFullSnapshot = false;
    const request = {
      generation,
      timer: this.#setTimer(() => this.#expireRequest(requestId, generation), this.#requestTimeoutMs),
    };
    this.#inFlight.set(requestId, request);
    return true;
  }

  acknowledge({ requestId, error } = {}) {
    if (!Number.isSafeInteger(requestId)) return false;
    const request = this.#inFlight.get(requestId);
    if (!request) return false;
    this.#inFlight.delete(requestId);
    this.#clearTimer(request.timer);
    if (request.generation !== this.#generation() || !this.#isConnected()) return false;
    if (error !== undefined) {
      if (isAntiFloodRejection(error)) {
        this.#retryDelayMs = Math.max(
          this.#retryDelayMs,
          this.#floodRetryDelayMs,
        );
      }
      this.#markUncertain(request.generation);
      return false;
    }
    if (this.#inFlight.size === 0 && !this.#needsFullSnapshot) {
      this.#retryDelayMs = this.#minimumRetryDelayMs;
    }
    return true;
  }

  reset() {
    this.#awaitingInitialState = true;
    this.#synchronizer.reset();
    this.#clearRetryTimer();
    for (const request of this.#inFlight.values()) this.#clearTimer(request.timer);
    this.#inFlight.clear();
    this.#needsFullSnapshot = false;
    this.#retryDelayMs = this.#minimumRetryDelayMs;
  }

  #expireRequest(requestId, generation) {
    if (!this.#inFlight.has(requestId) || generation !== this.#generation()) return;
    this.#inFlight.delete(requestId);
    this.#markUncertain(generation);
  }

  #markUncertain(generation) {
    this.#synchronizer.reset();
    this.#needsFullSnapshot = true;
    this.#scheduleRetry(generation);
  }

  #scheduleRetry(generation = this.#generation()) {
    if (this.#retryTimer !== null) return;
    const delay = this.#retryDelayMs;
    this.#retryDelayMs = Math.min(this.#maximumRetryDelayMs, Math.ceil(delay * 1.8));
    this.#retryTimer = this.#setTimer(() => {
      this.#retryTimer = null;
      if (generation !== this.#generation() || !this.#isConnected()) return;
      this.#needsFullSnapshot = true;
      this.sync(this.#getState());
    }, delay);
  }

  #clearRetryTimer() {
    if (this.#retryTimer === null) return;
    this.#clearTimer(this.#retryTimer);
    this.#retryTimer = null;
  }
}

export { SAMPLE_RATE, FRAME_SAMPLES, StreamBuffer };
