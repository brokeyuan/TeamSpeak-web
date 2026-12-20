import { channelCodecBitrate } from "./channel-editor-model.js";

export const OPUS_VOICE_CODEC = 4;
export const OPUS_MUSIC_CODEC = 5;
export const DEFAULT_OPUS_CODEC = OPUS_VOICE_CODEC;
export const DEFAULT_OPUS_QUALITY = 6;
export const DEFAULT_OPUS_RESILIENCE = Object.freeze({
  fecSend: true,
  packetLossPercent: 0,
  fecRecovery: true,
  deepPlc: true,
  adaptiveJitterDepth: true,
});

/**
 * The Opus TOC stereo bit is authoritative for each packet. Channel metadata
 * can change when a sender moves between Voice and Music channels.
 */
export function opusPacketChannels(packet) {
  return packet?.length > 0 && (packet[0] & 0x04) !== 0 ? 2 : 1;
}

function normalizedResilienceBoolean(value, fallback) {
  if (value === undefined || value === null) return fallback;
  return value === true || value === "true";
}

function normalizedPacketLossPercent(value) {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_OPUS_RESILIENCE.packetLossPercent;
  }
  const percentage = Number(value);
  if (!Number.isFinite(percentage)) return DEFAULT_OPUS_RESILIENCE.packetLossPercent;
  return Math.max(0, Math.min(100, Math.round(percentage)));
}

/**
 * Normalize the TeamSpeak 6 loss-resilience controls shared by the encoder
 * worker and the playback jitter buffer.
 */
export function normalizeOpusResilience(resilience = {}) {
  return {
    fecSend: normalizedResilienceBoolean(
      resilience?.fecSend ?? resilience?.opusFecSend,
      DEFAULT_OPUS_RESILIENCE.fecSend,
    ),
    packetLossPercent: normalizedPacketLossPercent(
      resilience?.packetLossPercent,
    ),
    fecRecovery: normalizedResilienceBoolean(
      resilience?.fecRecovery ?? resilience?.opusFecRecovery,
      DEFAULT_OPUS_RESILIENCE.fecRecovery,
    ),
    deepPlc: normalizedResilienceBoolean(
      resilience?.deepPlc ?? resilience?.opusDeepPlc,
      DEFAULT_OPUS_RESILIENCE.deepPlc,
    ),
    adaptiveJitterDepth: normalizedResilienceBoolean(
      resilience?.adaptiveJitterDepth,
      DEFAULT_OPUS_RESILIENCE.adaptiveJitterDepth,
    ),
  };
}

function normalizedQuality(value) {
  const quality = Number(value);
  return Number.isInteger(quality) && quality >= 0 && quality <= 10
    ? quality
    : DEFAULT_OPUS_QUALITY;
}

/**
 * TeamSpeak's EncodeOPUS applies its target bitrate directly to libopus.
 * The channel editor displays a separate 20 ms packet-rounded bandwidth
 * value, so keep both values explicit instead of using the UI table for
 * encoding.
 */
export function opusEncoderBitrate(codec, quality) {
  if ((codec !== OPUS_VOICE_CODEC && codec !== OPUS_MUSIC_CODEC) ||
      !Number.isInteger(quality) || quality < 0 || quality > 10) {
    return 0;
  }
  return (codec === OPUS_VOICE_CODEC ? 4_096 : 7_200) * (quality + 1);
}

/**
 * The native encoder allocates a 3840-byte packet buffer. At Voice quality 0
 * it narrows the libopus packet cap to 11 bytes, which keeps the 4 kbit/s
 * stream within one 20 ms packet.
 */
export function opusMaxPacketBytes(profile) {
  return profile?.codec === OPUS_VOICE_CODEC && profile?.quality === 0
    ? 11
    : 3_840;
}

/**
 * TeamSpeak 6 channels select Opus Voice (4) or Opus Music (5). Older
 * Speex/Celt channels are distinct native codecs that this browser encoder
 * does not implement, so keep voice usable there with an explicit Opus Voice
 * fallback instead of mislabeling Opus as Speex.
 */
export function opusEncoderProfile(channel = {}) {
  const rawCodec = Number(channel?.codec);
  const usesMusicCodec = rawCodec === OPUS_MUSIC_CODEC;
  const codec = usesMusicCodec ? OPUS_MUSIC_CODEC : OPUS_VOICE_CODEC;
  const fallback = rawCodec !== OPUS_VOICE_CODEC && rawCodec !== OPUS_MUSIC_CODEC;
  const quality = normalizedQuality(channel?.codecQuality ?? channel?.quality);
  const bitrate = opusEncoderBitrate(codec, quality);
  const displayBitrate = channelCodecBitrate(codec, quality);
  const application = usesMusicCodec ? "audio" : "voip";
  const signal = usesMusicCodec ? "music" : "voice";
  return Object.freeze({
    codec,
    quality,
    bitrate,
    displayBitrate,
    application,
    signal,
    fallback,
    key: `${codec}:q${quality}:${bitrate}`,
  });
}

export function opusEncoderOptions(profile, resilience = {}) {
  const normalized = normalizeOpusResilience(resilience);
  const usesMusicCodec = profile.codec === OPUS_MUSIC_CODEC;
  return {
    sampleRate: 48_000,
    channels: usesMusicCodec ? 2 : 1,
    frameSize: 960,
    application: profile.application,
    signal: profile.signal,
    bitrate: profile.bitrate,
    complexity: 9,
    vbr: true,
    fec: usesMusicCodec ? false : normalized.fecSend,
    packetLossPercent: usesMusicCodec ? 0 : normalized.packetLossPercent,
    dtx: false,
  };
}
