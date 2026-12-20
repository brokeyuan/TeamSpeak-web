import {
  ComfortNoiseGenerator,
  fillComfortNoiseIfSilent,
} from "./pink-noise.js";

const FRAME_MS = 20;
const BASE_PREBUFFER_MS = 60;
const MAX_PREBUFFER_MS = 140;
const MAX_BUFFER_MS = 300;
const PACKET_LOSS_BOOST_MS = 20;
const MAX_PENDING_LOSS_STREAMS = 256;
const PENDING_STREAM_EXPIRY_MS = 600;
const ADAPTIVE_DECAY_STEP_MS = 20;
const ADAPTIVE_DECAY_INTERVAL_MS = 400;
const CROSSFADE_MS = 5;

function normalizeChannels(channels) {
  return channels === 2 ? 2 : 1;
}

function chunkFrameLength(chunk) {
  return Math.floor((chunk?.length ?? 0) / normalizeChannels(chunk?.channels));
}

function recordingSamples(chunk, startFrame = 0) {
  const channels = normalizeChannels(chunk.channels);
  const frames = chunkFrameLength(chunk);
  const start = Math.min(Math.max(0, startFrame), frames);
  if (channels === 1) return chunk.subarray(start);
  const output = new Float32Array(frames - start);
  for (let frame = 0; frame < output.length; frame += 1) {
    const source = (start + frame) * 2;
    output[frame] = (chunk[source] + chunk[source + 1]) * 0.5;
  }
  return output;
}

class TeamSpeakCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.channels = 1;
    this.latencySamples = 0;
    this.#configure(1);
    this.port.onmessage = (event) => {
      const message = event.data;
      if (message?.type === "channels") this.#setChannels(message.channels);
      if (message?.type === "latency") {
        const samples = Math.round(Number(message.samples) || 0);
        this.latencySamples = Math.max(0, samples);
      }
      if (message?.type === "reset") {
        this.accumulator = new Float32Array(this.frameSamples * this.channels);
        this.fill = 0;
      }
    };
  }

  #configure(channels) {
    this.frameSamples = Math.round(sampleRate * FRAME_MS / 1000);
    this.accumulator = new Float32Array(this.frameSamples * channels);
    this.fill = 0;
  }

  #setChannels(value) {
    const channels = Number(value) === 2 ? 2 : 1;
    if (channels === this.channels) return;
    this.channels = channels;
    this.#configure(channels);
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0]?.[0];
    if (output) output.fill(0);
    if (!input?.length || !input[0]?.length) return true;

    const inputChannels = input.length;
    const inputFrames = input[0].length;
    let offset = 0;
    while (offset < inputFrames) {
      const take = Math.min(this.frameSamples - this.fill, inputFrames - offset);
      if (this.channels === 1) {
        if (inputChannels === 1) {
          this.accumulator.set(input[0].subarray(offset, offset + take), this.fill);
        } else {
          for (let index = 0; index < take; index += 1) {
            let mixed = 0;
            for (let channel = 0; channel < inputChannels; channel += 1) {
              mixed += input[channel][offset + index] ?? 0;
            }
            this.accumulator[this.fill + index] = mixed / inputChannels;
          }
        }
      } else {
        const left = input[0];
        const right = inputChannels > 1 ? input[1] : left;
        for (let index = 0; index < take; index += 1) {
          const destination = (this.fill + index) * 2;
          this.accumulator[destination] = left[offset + index];
          this.accumulator[destination + 1] = right[offset + index];
        }
      }
      this.fill += take;
      offset += take;
      if (this.fill === this.frameSamples) {
        const frame = this.accumulator;
        const startTime =
          (currentFrame + offset - this.frameSamples - this.latencySamples) /
          sampleRate;
        this.port.postMessage(
          { type: "mic", samples: frame, channels: this.channels, startTime },
          [frame.buffer],
        );
        this.accumulator = new Float32Array(this.frameSamples * this.channels);
        this.fill = 0;
      }
    }
    return true;
  }
}

class TeamSpeakPlaybackProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.streams = new Map();
    this.baseTarget = Math.round(sampleRate * BASE_PREBUFFER_MS / 1000);
    this.maxTarget = Math.round(sampleRate * MAX_PREBUFFER_MS / 1000);
    this.maxBuffered = Math.round(sampleRate * MAX_BUFFER_MS / 1000);
    this.pendingExpireSamples = Math.round(sampleRate * PENDING_STREAM_EXPIRY_MS / 1000);
    this.adaptiveDecayStep = Math.round(sampleRate * ADAPTIVE_DECAY_STEP_MS / 1000);
    this.adaptiveStableSamples = Math.round(sampleRate * ADAPTIVE_DECAY_INTERVAL_MS / 1000);
    this.crossfadeSamples = Math.max(1, Math.round(sampleRate * CROSSFADE_MS / 1000));
    this.meterCounter = 0;
    this.comfortNoise = false;
    this.comfortNoiseLevel = -60;
    this.comfortNoiseGenerator = new ComfortNoiseGenerator();
    this.recordingId = 0;
    this.prioritySpeakers = new Set();
    this.attenuation = 1;
    this.adaptiveJitterDepth = true;
    this.pendingLossBoosts = new Map();
    this.port.onmessage = (event) => this.handleMessage(event.data);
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
    const boost = Math.round(sampleRate * PACKET_LOSS_BOOST_MS / 1000);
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

  handleMessage(message) {
    if (message.type === "resilience") {
      this.setAdaptiveJitterDepth(message.adaptiveJitterDepth);
      return;
    }
    if (message.type === "packetLoss") {
      this.notePacketLoss(message.streamId);
      return;
    }
    if (message.type === "priority") {
      this.prioritySpeakers = new Set(
        Array.from(message.speakers ?? [], (id) => String(id)),
      );
      this.attenuation = Number.isFinite(message.attenuation)
        ? Math.max(0, Math.min(1, message.attenuation))
        : 1;
      return;
    }
    if (message.type === "recording") {
      this.recordingId = message.id;
      return;
    }
    if (message.type === "clear") {
      this.streams.clear();
      this.pendingLossBoosts.clear();
      this.prioritySpeakers.clear();
      this.attenuation = 1;
      return;
    }
    if (message.type === "remove") {
      this.streams.delete(message.streamId);
      this.pendingLossBoosts.delete(message.streamId);
      return;
    }
    if (message.type === "settings") {
      const stream = this.streams.get(message.streamId);
      if (stream) {
        stream.volume = message.volume;
        stream.muted = message.muted;
      }
      return;
    }
    if (message.type === "processing") {
      this.comfortNoise = message.comfortNoise === true;
      const level = Number(message.comfortNoiseLevel);
      this.comfortNoiseLevel = Number.isFinite(level) ? level : -60;
      return;
    }
    if (message.type === "pushBatch") {
      for (const item of message.items ?? []) this.push(item);
      return;
    }
    if (message.type === "push") this.push(message);
  }

  push(message) {
    if (!message.samples?.length) return;
    const channels = normalizeChannels(message.channels);
    const frames = Math.floor(message.samples.length / channels);
    if (!frames) return;

    let stream = this.streams.get(message.streamId);
    if (!stream) {
      const pendingBoost = this.pendingLossBoosts.get(message.streamId) ?? 0;
      this.pendingLossBoosts.delete(message.streamId);
      stream = {
        channels,
        chunks: [],
        buffered: 0,
        started: false,
        idleSamples: 0,
        stableSamples: 0,
        target: Math.min(this.maxTarget, this.baseTarget + pendingBoost),
        volume: message.volume ?? 1,
        muted: message.muted ?? false,
      };
      this.streams.set(message.streamId, stream);
    } else {
      if (stream.channels !== channels) {
        stream.channels = channels;
        stream.chunks.length = 0;
        stream.buffered = 0;
        stream.started = false;
        stream.idleSamples = 0;
        stream.stableSamples = 0;
      }
      stream.volume = message.volume ?? stream.volume;
      stream.muted = message.muted ?? stream.muted;
    }
    message.samples.playOffset = 0;
    message.samples.recordOffset = 0;
    message.samples.channels = channels;
    stream.chunks.push(message.samples);
    stream.buffered += frames;
    stream.idleSamples = 0;
    if (stream.buffered > this.maxBuffered) {
      this.crossfadeTrim(stream, stream.buffered - stream.target);
    }
  }

  sampleAt(stream, position, outputChannel = 0) {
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

  trim(stream, framesToDrop) {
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

  crossfadeTrim(stream, framesToDrop) {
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
      this.trim(stream, drop);
      return;
    }
    const channels = normalizeChannels(stream.channels);
    const blended = new Float32Array(fade * channels);
    for (let i = 0; i < fade; i++) {
      const fraction = (i + 0.5) / fade;
      if (channels === 1) {
        const outgoing = this.sampleAt(stream, i);
        const incoming = this.sampleAt(stream, drop + i);
        blended[i] = outgoing * (1 - fraction) + incoming * fraction;
      } else {
        for (let channel = 0; channel < channels; channel += 1) {
          const outgoing = this.sampleAt(stream, i, channel);
          const incoming = this.sampleAt(stream, drop + i, channel);
          blended[i * 2 + channel] = outgoing * (1 - fraction) + incoming * fraction;
        }
      }
    }
    this.trim(stream, drop + fade);
    blended.playOffset = 0;
    blended.recordOffset = 0;
    blended.channels = channels;
    stream.chunks.unshift(blended);
    stream.buffered += fade;
  }

  process(_inputs, outputs) {
    const outputChannels = (outputs[0] ?? []).filter(Boolean);
    const output = outputChannels[0];
    if (!output) return true;
    const outputFrames = output.length;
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
          // Timestamp the unscaled PCM where it actually left the jitter buffer.
          if (this.recordingId) {
            const samples = recordingSamples(chunk, chunk.recordOffset ?? 0);
            this.port.postMessage({
              type: "recordedClient",
              recordingId: this.recordingId,
              streamId: id,
              startFrame: currentFrame + written - samples.length,
              samples,
            }, [samples.buffer]);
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
          stream.target = Math.min(this.maxTarget, stream.target + Math.round(sampleRate * 0.02));
        }
      } else if (this.adaptiveJitterDepth && stream.target > this.baseTarget) {
        const previousTarget = stream.target;
        if (stream.buffered > stream.target + this.adaptiveDecayStep * 2) {
          stream.target = Math.max(this.baseTarget, stream.target - Math.round(sampleRate * 0.01));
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
          this.crossfadeTrim(stream, Math.min(excess, safeLimit));
        }
      }
    }

    let peak = 0;
    const comfortNoiseFilled =
      this.comfortNoise &&
      fillComfortNoiseIfSilent(
        outputChannels,
        this.comfortNoiseGenerator,
        this.comfortNoiseLevel,
      );
    for (const channel of outputChannels) {
      for (let i = 0; i < outputFrames; i++) {
        if (active > 1 && !comfortNoiseFilled) channel[i] /= Math.sqrt(active);
        channel[i] = Math.max(-1, Math.min(1, channel[i]));
        peak = Math.max(peak, Math.abs(channel[i]));
      }
    }
    if (++this.meterCounter >= 8) {
      this.port.postMessage({ type: "level", value: Math.min(1, peak * 4) });
      this.meterCounter = 0;
    }
    return true;
  }
}

class TeamSpeakRecordingTapProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bucketSamples = Math.max(1, Math.round(sampleRate * FRAME_MS / 1000));
    this.accumulator = new Float32Array(this.bucketSamples);
    this.fill = 0;
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    let offset = 0;
    while (offset < input.length) {
      const take = Math.min(this.bucketSamples - this.fill, input.length - offset);
      this.accumulator.set(input.subarray(offset, offset + take), this.fill);
      this.fill += take;
      offset += take;
      if (this.fill === this.bucketSamples) {
        this.port.postMessage({
          type: "master",
          startFrame: currentFrame + offset - this.bucketSamples,
          samples: this.accumulator,
        }, [this.accumulator.buffer]);
        this.accumulator = new Float32Array(this.bucketSamples);
        this.fill = 0;
      }
    }
    return true;
  }
}

registerProcessor("ts-capture", TeamSpeakCaptureProcessor);
registerProcessor("ts-playback", TeamSpeakPlaybackProcessor);
registerProcessor("ts-recording-tap", TeamSpeakRecordingTapProcessor);
