import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_SEQUENCED_VOICE_BUFFER_BYTES,
  MIC_OPUS_CODEC_FRAME,
  MIC_OPUS_FRAME,
  MIC_WHISPER_CODEC_FRAME,
  MIC_WHISPER_FRAME,
  SPEAKER_OPUS_END_SEQUENCE_FRAME,
  SPEAKER_OPUS_FRAME,
  SPEAKER_OPUS_SEQUENCE_FRAME,
  SPEAKER_OPUS_STREAM_VOICE,
  SPEAKER_OPUS_STREAM_WHISPER,
  parseClientVoiceFrame,
  shouldDropQueuedVoiceFrame,
} from "./protocol.js";

function bytes(...values: number[]): Uint8Array {
  return Uint8Array.from(values);
}

test("binary voice frame parser accepts legacy and codec-tagged Opus frames", () => {
  assert.deepEqual(parseClientVoiceFrame(bytes(MIC_OPUS_FRAME, 0xf8, 0xff)), {
    kind: "voice",
    codec: 5,
    opus: bytes(0xf8, 0xff),
  });
  assert.deepEqual(parseClientVoiceFrame(bytes(MIC_OPUS_CODEC_FRAME, 4, 0xf8, 0xff)), {
    kind: "voice",
    codec: 4,
    opus: bytes(0xf8, 0xff),
  });
});

test("binary whisper frames retain the route and codec", () => {
  assert.deepEqual(
    parseClientVoiceFrame(bytes(MIC_WHISPER_FRAME, 1, 2, 3, 4, 0xf8, 0xff)),
    {
      kind: "whisper",
      route: 0x01020304,
      codec: 5,
      opus: bytes(0xf8, 0xff),
    },
  );
  assert.deepEqual(
    parseClientVoiceFrame(bytes(MIC_WHISPER_CODEC_FRAME, 1, 2, 3, 4, 4, 0xf8, 0xff)),
    {
      kind: "whisper",
      route: 0x01020304,
      codec: 4,
      opus: bytes(0xf8, 0xff),
    },
  );
});

test("binary voice frame parser accepts zero-payload end markers", () => {
  assert.deepEqual(parseClientVoiceFrame(bytes(MIC_OPUS_CODEC_FRAME, 4)), {
    kind: "voice",
    codec: 4,
    opus: bytes(),
  });
  assert.deepEqual(
    parseClientVoiceFrame(bytes(MIC_WHISPER_CODEC_FRAME, 1, 2, 3, 4, 5)),
    {
      kind: "whisper",
      route: 0x01020304,
      codec: 5,
      opus: bytes(),
    },
  );
});

test("binary voice frame parser rejects unsupported codecs and truncated packets", () => {
  assert.equal(parseClientVoiceFrame(bytes(0xff, 1, 2)), null);
  assert.equal(parseClientVoiceFrame(bytes(MIC_OPUS_CODEC_FRAME, 3, 1, 2)), null);
  assert.equal(parseClientVoiceFrame(bytes(MIC_OPUS_CODEC_FRAME)), null);
  assert.equal(parseClientVoiceFrame(bytes(MIC_OPUS_CODEC_FRAME, 3)), null);
  assert.equal(parseClientVoiceFrame(bytes(MIC_OPUS_CODEC_FRAME, 4, 1)), null);
  assert.equal(parseClientVoiceFrame(bytes(MIC_OPUS_FRAME, 1)), null);
  assert.equal(parseClientVoiceFrame(bytes(MIC_WHISPER_FRAME, 0, 0, 0, 1, 1)), null);
  assert.equal(
    parseClientVoiceFrame(bytes(MIC_WHISPER_CODEC_FRAME, 0, 0, 0, 1, 5, 1)),
    null,
  );
  assert.equal(
    parseClientVoiceFrame(bytes(MIC_WHISPER_CODEC_FRAME, 1, 2, 3, 4)),
    null,
  );
  assert.equal(
    parseClientVoiceFrame(bytes(MIC_WHISPER_CODEC_FRAME, 1, 2, 3, 4, 5, 1)),
    null,
  );
});

function sequencedVoiceFrame(
  stream = SPEAKER_OPUS_STREAM_VOICE,
  payload = bytes(0xf8, 0xff),
): Uint8Array {
  return Uint8Array.from([
    SPEAKER_OPUS_SEQUENCE_FRAME,
    0,
    42,
    stream,
    5,
    0,
    0,
    0,
    7,
    ...payload,
  ]);
}

test("queued voice protection keeps sequenced audio below the buffer threshold", () => {
  const frame = sequencedVoiceFrame();
  assert.equal(
    shouldDropQueuedVoiceFrame(frame, MAX_SEQUENCED_VOICE_BUFFER_BYTES - 1),
    false,
  );
});

test("queued voice protection drops payload-bearing sequenced audio at the threshold", () => {
  assert.equal(
    shouldDropQueuedVoiceFrame(
      sequencedVoiceFrame(SPEAKER_OPUS_STREAM_VOICE),
      MAX_SEQUENCED_VOICE_BUFFER_BYTES,
    ),
    true,
  );
  assert.equal(
    shouldDropQueuedVoiceFrame(
      sequencedVoiceFrame(SPEAKER_OPUS_STREAM_WHISPER),
      MAX_SEQUENCED_VOICE_BUFFER_BYTES + 4096,
    ),
    true,
  );
});

test("queued voice protection preserves control, legacy, and payload-free frames", () => {
  const bufferedAmount = MAX_SEQUENCED_VOICE_BUFFER_BYTES + 4096;
  const endFrame = bytes(SPEAKER_OPUS_END_SEQUENCE_FRAME, 0, 42, 0, 5, 0, 0, 0, 8);
  const legacyFrame = bytes(SPEAKER_OPUS_FRAME, 0, 42, 5, 0xf8, 0xff);
  const emptySequenceFrame = bytes(SPEAKER_OPUS_SEQUENCE_FRAME, 0, 42, 0, 5, 0, 0, 0, 8);
  const truncatedSequenceFrame = bytes(SPEAKER_OPUS_SEQUENCE_FRAME, 0, 42, 0, 5, 0);
  const invalidStreamFrame = sequencedVoiceFrame(2);
  assert.equal(shouldDropQueuedVoiceFrame(endFrame, bufferedAmount), false);
  assert.equal(shouldDropQueuedVoiceFrame(legacyFrame, bufferedAmount), false);
  assert.equal(shouldDropQueuedVoiceFrame(emptySequenceFrame, bufferedAmount), false);
  assert.equal(shouldDropQueuedVoiceFrame(truncatedSequenceFrame, bufferedAmount), false);
  assert.equal(shouldDropQueuedVoiceFrame(invalidStreamFrame, bufferedAmount), false);
});
