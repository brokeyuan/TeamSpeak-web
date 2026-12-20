export const MIC_OPUS_CODEC_FRAME = 0x06;
export const MIC_WHISPER_CODEC_FRAME = 0x07;
export const SPEAKER_OPUS_SEQUENCE_FRAME = 0x08;
export const SPEAKER_OPUS_END_SEQUENCE_FRAME = 0x09;
export const SPEAKER_OPUS_STREAM_VOICE = 0;
export const SPEAKER_OPUS_STREAM_WHISPER = 1;
const VOICE_DECODE_STREAM_STRIDE = 0x1_0000;

function validDecodeClientId(clientId) {
  return Number.isInteger(clientId) && clientId >= 0 && clientId <= 0xffff;
}

function validDecodeStream(stream) {
  return stream === SPEAKER_OPUS_STREAM_VOICE ||
    stream === SPEAKER_OPUS_STREAM_WHISPER;
}

/**
 * Decode the sequenced speaker frame shared with the bridge. Normal voice and
 * whisper have independent uint32 sequence spaces, so the stream byte is part
 * of the decoder identity as well as the sequence validation.
 */
export function decodeSpeakerVoiceFrame(frame) {
  if (
    !(frame instanceof Uint8Array) ||
    frame.length <= 9 ||
    frame[0] !== SPEAKER_OPUS_SEQUENCE_FRAME ||
    !validDecodeStream(frame[3]) ||
    (frame[4] !== 4 && frame[4] !== 5)
  ) {
    return null;
  }
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  return {
    clid: view.getUint16(1, false),
    stream: frame[3],
    codec: frame[4],
    sequence: view.getUint32(5, false),
    opus: frame.slice(9),
  };
}

/**
 * Decode an explicit end-of-speech sequence boundary. The terminator consumes
 * endSequence, so the last audio frame is endSequence - 1 and the next speech
 * sequence starts at endSequence + 1.
 */
export function decodeSpeakerVoiceEndFrame(frame) {
  if (
    !(frame instanceof Uint8Array) ||
    frame.length !== 9 ||
    frame[0] !== SPEAKER_OPUS_END_SEQUENCE_FRAME ||
    !validDecodeStream(frame[3]) ||
    (frame[4] !== 4 && frame[4] !== 5)
  ) {
    return null;
  }
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  return {
    clid: view.getUint16(1, false),
    stream: frame[3],
    codec: frame[4],
    endSequence: view.getUint32(5, false),
  };
}

/**
 * Keep ordinary voice on the historical client ID and offset whisper decoder
 * state so both streams can be decoded concurrently. BrowserOpusCodec maps
 * decoded and loss callbacks back to the playback client ID.
 */
export function voiceDecodeStreamId(
  clientId,
  stream = SPEAKER_OPUS_STREAM_VOICE,
) {
  if (!validDecodeClientId(clientId)) {
    throw new RangeError("A 16-bit client ID is required.");
  }
  if (!validDecodeStream(stream)) {
    throw new RangeError("Unknown speaker voice stream.");
  }
  return stream === SPEAKER_OPUS_STREAM_WHISPER
    ? clientId + VOICE_DECODE_STREAM_STRIDE
    : clientId;
}

export function voiceDecoderStreamIds(clientId) {
  return [
    voiceDecodeStreamId(clientId, SPEAKER_OPUS_STREAM_VOICE),
    voiceDecodeStreamId(clientId, SPEAKER_OPUS_STREAM_WHISPER),
  ];
}

/**
 * Encode an outgoing browser voice frame. Both normal and whisper frames carry
 * the effective Opus codec so the bridge does not have to infer it.
 */
export function encodeMicVoiceFrame(packet, codec, whisperRoute = 0) {
  if (!packet?.length || (codec !== 4 && codec !== 5)) {
    throw new RangeError("A valid Opus packet and codec are required.");
  }
  if (whisperRoute) {
    const out = new Uint8Array(6 + packet.length);
    out[0] = MIC_WHISPER_CODEC_FRAME;
    new DataView(out.buffer).setUint32(1, whisperRoute >>> 0);
    out[5] = codec;
    out.set(packet, 6);
    return out;
  }
  const out = new Uint8Array(2 + packet.length);
  out[0] = MIC_OPUS_CODEC_FRAME;
  out[1] = codec;
  out.set(packet, 2);
  return out;
}

/**
 * Encode an empty Opus payload as an explicit end-of-speech marker for the
 * current ordinary or whisper route.
 */
export function encodeMicVoiceEndFrame(codec, whisperRoute = 0) {
  if (codec !== 4 && codec !== 5) {
    throw new RangeError("A valid Opus codec is required.");
  }
  if (whisperRoute) {
    const out = new Uint8Array(6);
    out[0] = MIC_WHISPER_CODEC_FRAME;
    new DataView(out.buffer).setUint32(1, whisperRoute >>> 0);
    out[5] = codec;
    return out;
  }
  const out = new Uint8Array(2);
  out[0] = MIC_OPUS_CODEC_FRAME;
  out[1] = codec;
  return out;
}
