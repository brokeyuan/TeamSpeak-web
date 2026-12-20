import {
  Application,
  Signal,
  createDecoder,
  createEncoder,
} from "../vendor/libopus-wasm/index.js";
import {
  OPUS_MUSIC_CODEC,
  OPUS_VOICE_CODEC,
  normalizeOpusResilience,
  opusEncoderOptions,
  opusEncoderProfile,
  opusMaxPacketBytes,
  opusPacketChannels,
} from "./opus-settings-model.js";

const SAMPLE_RATE = 48_000;
const FRAME_SAMPLES = 960;
const MAX_RECOVERY_GAP = 5;
const STANDARD_DECODER_COMPLEXITY = 0;
const DEEP_PLC_COMPLEXITY = 5;
let encoder = null;
let encoderKey = "";
let appliedEncodingResilienceKey = "";
let encodeRoute;
let resilience = normalizeOpusResilience();
const decoders = new Map();
const decoderSequences = new Map();

function encodingResilienceKey(config = resilience) {
  return `${config.fecSend ? 1 : 0}:${config.packetLossPercent}`;
}

function newEncoder(profile, config = resilience) {
  const options = opusEncoderOptions(profile, config);
  return createEncoder({
    ...options,
    application: options.application === "audio"
      ? Application.Audio
      : Application.Voip,
    signal: options.signal === "music"
      ? Signal.Music
      : Signal.Voice,
  });
}

function normalizedProfile(profile) {
  if (
    profile &&
    (profile.codec === 4 || profile.codec === 5) &&
    Number.isInteger(profile.quality) &&
    profile.quality >= 0 &&
    profile.quality <= 10 &&
    Number.isInteger(profile.bitrate) &&
    profile.bitrate > 0 &&
    (profile.application === "audio" || profile.application === "voip") &&
    (profile.signal === "music" || profile.signal === "voice")
  ) {
    const canonical = opusEncoderProfile({
      codec: profile.codec,
      codecQuality: profile.quality,
    });
    if (
      canonical.application !== profile.application ||
      canonical.signal !== profile.signal
    ) {
      return opusEncoderProfile();
    }
    return {
      ...canonical,
      key: `${canonical.codec}:q${canonical.quality}:${canonical.bitrate}:${canonical.application}:${canonical.signal}`,
    };
  }
  return opusEncoderProfile();
}

function encoderInputSamples(samples, profile) {
  if (profile.codec !== OPUS_MUSIC_CODEC) {
    return samples;
  }
  if (samples.length === FRAME_SAMPLES * 2) {
    return samples;
  }
  if (samples.length !== FRAME_SAMPLES) return samples;
  // Compatibility for older callers that still provide mono Music frames.
  const stereo = new Float32Array(FRAME_SAMPLES * 2);
  for (let index = 0; index < FRAME_SAMPLES; index += 1) {
    const sample = samples[index];
    stereo[index * 2] = sample;
    stereo[index * 2 + 1] = sample;
  }
  return stereo;
}

function report(error) {
  self.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
}

function applyDecoderResilience(decoder, deepPlc) {
  const complexity = deepPlc
    ? DEEP_PLC_COMPLEXITY
    : STANDARD_DECODER_COMPLEXITY;
  if (typeof decoder.setComplexity === "function") {
    decoder.setComplexity(complexity);
    return;
  }
  if (typeof decoder.decoderCtl === "function") {
    decoder.decoderCtl(4010, complexity);
    return;
  }
  throw new Error("Opus decoder does not support complexity control.");
}

async function decoderFor(streamId, channels) {
  let entry = decoders.get(streamId);
  if (entry && entry.channels !== channels) {
    await removeDecoder(streamId);
    entry = null;
  }
  if (!entry) {
    const decoder = createDecoder({
      sampleRate: SAMPLE_RATE,
      channels,
      maxFrameSize: 5760,
    }).then(instance => {
      applyDecoderResilience(instance, resilience.deepPlc);
      return instance;
    });
    entry = {
      channels,
      decoder,
    };
    decoders.set(streamId, entry);
  }
  return entry.decoder;
}

async function removeDecoder(streamId, preserveLastSequence) {
  if (preserveLastSequence === undefined) {
    decoderSequences.delete(streamId);
  } else {
    decoderSequences.set(streamId, {
      lastSequence: preserveLastSequence >>> 0,
      token: decoderSequences.get(streamId)?.token,
    });
  }
  const entry = decoders.get(streamId);
  if (!entry) return;
  decoders.delete(streamId);
  try { (await entry.decoder).free(); } catch {}
}

function normalizedSequence(value) {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) return null;
  return value >>> 0;
}

function concealedFrame(decoder, packet, useFec, channels) {
  if (useFec) {
    try {
      // libopus also returns audio through PLC when a packet lacks redundancy.
      const recovered = decoder.hasLbrr(packet);
      return {
        samples: decoder.decodeFloat(packet, {
          decodeFec: true,
          frameSize: FRAME_SAMPLES,
        }),
        recovered,
        channels,
      };
    } catch {
      // A malformed or non-FEC packet still gets ordinary PLC below.
    }
  }
  return {
    samples: decoder.decodeFloat(null, { frameSize: FRAME_SAMPLES }),
    recovered: false,
    channels,
  };
}

// A remove/reset must finish between the old and new batches for a reused
// stream id, even when decoder creation yields. Encoding stays independent.
let decoderQueue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data?.type === "encode" || data?.type === "init" || data?.type === "setResilience") {
    return handleMessage(data);
  }
  decoderQueue = decoderQueue.then(() => handleMessage(data));
  return decoderQueue;
};

async function handleMessage(message) {
  try {
    switch (message?.type) {
      case "init":
        if (!encoder) {
          const profile = opusEncoderProfile();
          encoder = newEncoder(profile, resilience);
          encoderKey = profile.key;
          appliedEncodingResilienceKey = encodingResilienceKey();
        }
        await encoder;
        self.postMessage({ type: "ready" });
        break;
      case "setResilience":
        {
          const previousDeepPlc = resilience.deepPlc;
          resilience = normalizeOpusResilience(message.resilience);
          if (resilience.deepPlc !== previousDeepPlc) {
            const targetDeepPlc = resilience.deepPlc;
            for (const [streamId, entry] of [...decoders.entries()]) {
              try {
                const decoder = await entry.decoder;
                if (
                  decoders.get(streamId) === entry &&
                  resilience.deepPlc === targetDeepPlc
                ) {
                  applyDecoderResilience(decoder, targetDeepPlc);
                }
              } catch (error) {
                report(error);
              }
            }
          }
        }
        break;
      case "encode": {
        if (!encoder || !message.samples?.length) break;
        const profile = normalizedProfile(message.profile);
        const nextKey = `${message.route}:${profile.key}`;
        if (encoderKey !== nextKey) {
          // Codec history and in-band FEC must never cross a recipient or
          // channel-codec change.
          const previous = encoder;
          encoder = newEncoder(profile, resilience);
          encoderKey = nextKey;
          appliedEncodingResilienceKey = encodingResilienceKey();
          encodeRoute = message.route;
          void previous.then(instance => instance.free()).catch(report);
        }
        const active = encoder;
        let instance;
        try {
          instance = await active;
        } catch (error) {
          if (active !== encoder) break;
          encoder = null;
          encoderKey = "";
          appliedEncodingResilienceKey = "";
          encodeRoute = undefined;
          self.postMessage({ type: "fatal", message: String(error) });
          break;
        }
        if (active !== encoder) break;
        const nextResilienceKey = encodingResilienceKey();
        if (
          profile.codec === OPUS_VOICE_CODEC &&
          appliedEncodingResilienceKey !== nextResilienceKey
        ) {
          instance.setFec(resilience.fecSend);
          instance.setPacketLossPercent(resilience.packetLossPercent);
        }
        appliedEncodingResilienceKey = nextResilienceKey;
        const packet = instance.encodeFloat(
          encoderInputSamples(message.samples, profile),
          { maxPacketBytes: opusMaxPacketBytes(profile) },
        );
        self.postMessage({
          type: "encoded",
          packet,
          route: message.route,
          codec: profile.codec,
        }, [packet.buffer]);
        break;
      }
      case "decode-batch": {
        const decodedItems = [];
        const lossEvents = [];
        for (const item of message.items ?? []) {
          if (!item.packet?.length) continue;
          try {
            const channels = item.channels === 1 || item.channels === 2
              ? item.channels
              : opusPacketChannels(item.packet);
            let decoder = await decoderFor(item.streamId, channels);
            const sequence = normalizedSequence(item.sequence);
            let previousSequence = null;
            if (sequence !== null) {
              const state = decoderSequences.get(item.streamId);
              previousSequence = state?.lastSequence ?? null;
              if (previousSequence !== null) {
                const delta = (sequence - previousSequence) >>> 0;
                if (delta === 0 || delta >= 0x80000000) continue;
                const gap = delta - 1;
                if (gap > 0) {
                  let recoveredFrames = 0;
                  let concealedFrames = 0;
                  if (gap <= MAX_RECOVERY_GAP) {
                    for (let index = 0; index < gap; index += 1) {
                      const useFec = resilience.fecRecovery && index === gap - 1;
                      const recovered = concealedFrame(decoder, item.packet, useFec, channels);
                      if (recovered.recovered) recoveredFrames += 1;
                      else concealedFrames += 1;
                      decodedItems.push({
                        streamId: item.streamId,
                        token: item.token,
                        samples: recovered.samples,
                        channels: recovered.channels,
                        sequence: (previousSequence + 1 + index) >>> 0,
                        recovered: recovered.recovered,
                        concealed: !recovered.recovered,
                      });
                    }
                  } else {
                    // Resynchronize after a long interruption instead of
                    // synthesizing an unbounded run of concealment frames.
                    await removeDecoder(item.streamId);
                    decoder = await decoderFor(item.streamId, channels);
                  }
                  lossEvents.push({
                    streamId: item.streamId,
                    token: item.token,
                    lostFrames: gap,
                    recoveredFrames,
                    concealedFrames,
                  });
                }
              }
            }
            const samples = decoder.decodeFloat(item.packet);
            const decodedItem = {
              streamId: item.streamId,
              token: item.token,
              samples,
              channels,
            };
            if (sequence !== null) {
              decodedItem.sequence = sequence;
              decoderSequences.set(item.streamId, {
                lastSequence: sequence,
                token: item.token,
              });
            }
            decodedItems.push(decodedItem);
          } catch (error) {
            await removeDecoder(item.streamId);
            report(error);
          }
        }
        if (lossEvents.length) {
          self.postMessage({ type: "voice-loss", items: lossEvents });
        }
        if (decodedItems.length) {
          self.postMessage(
            { type: "decoded-batch", items: decodedItems },
            decodedItems.map((item) => item.samples.buffer),
          );
        }
        break;
      }
      case "finish": {
        const streamId = message.streamId;
        const entry = decoders.get(streamId);
        const endSequence = normalizedSequence(message.endSequence);
        const state = decoderSequences.get(streamId);
        if (!entry) {
          // A whole burst can be lost after the preceding decoder was freed.
          // Consume its terminator without synthesizing audio for the next burst.
          if (state && endSequence !== null) {
            const delta = (endSequence - state.lastSequence) >>> 0;
            if (delta < 0x80000000) state.lastSequence = endSequence;
          }
          break;
        }
        if (endSequence === null) {
          await removeDecoder(streamId);
          break;
        }
        try {
          const decoder = await entry.decoder;
          const channels = entry.channels;
          const previousSequence = state?.lastSequence ?? null;
          const decodedItems = [];
          let lossEvent = null;
          let boundary = endSequence;
          if (previousSequence !== null) {
            const delta = (endSequence - previousSequence) >>> 0;
            if (delta >= 0x80000000) {
              // A stale end marker cannot rewind the next speech sequence.
              boundary = previousSequence;
            } else {
              const gap = delta - 1;
              if (gap > 0 && gap <= MAX_RECOVERY_GAP) {
                for (let index = 0; index < gap; index += 1) {
                  const concealed = concealedFrame(decoder, null, false, channels);
                  decodedItems.push({
                    streamId,
                    token: state.token,
                    samples: concealed.samples,
                    channels: concealed.channels,
                    sequence: (previousSequence + 1 + index) >>> 0,
                    recovered: false,
                    concealed: true,
                  });
                }
                lossEvent = {
                  streamId,
                  token: state.token,
                  lostFrames: gap,
                  recoveredFrames: 0,
                  concealedFrames: gap,
                };
              } else if (gap > MAX_RECOVERY_GAP) {
                lossEvent = {
                  streamId,
                  token: state.token,
                  lostFrames: gap,
                  recoveredFrames: 0,
                  concealedFrames: 0,
                };
              }
            }
          }
          if (lossEvent) {
            self.postMessage({ type: "voice-loss", items: [lossEvent] });
          }
          if (decodedItems.length) {
            self.postMessage(
              { type: "decoded-batch", items: decodedItems },
              decodedItems.map((item) => item.samples.buffer),
            );
          }
          await removeDecoder(streamId, boundary);
        } catch (error) {
          await removeDecoder(streamId);
          report(error);
        }
        break;
      }
      case "remove":
        await removeDecoder(message.streamId);
        break;
      case "reset":
        await Promise.all([...decoders.keys()].map(removeDecoder));
        decoderSequences.clear();
        break;
      case "close":
        await Promise.all([...decoders.keys()].map(removeDecoder));
        decoderSequences.clear();
        if (encoder) void encoder.then(instance => instance.free()).catch(report);
        encoder = null;
        encoderKey = "";
        appliedEncodingResilienceKey = "";
        encodeRoute = undefined;
        break;
      default:
        break;
    }
  } catch (error) {
    if (message?.type === "encode") {
      self.postMessage({ type: "fatal", message: String(error) });
    } else {
      report(error);
    }
  }
}
