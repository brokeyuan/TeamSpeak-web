import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_OPUS_RESILIENCE,
  normalizeOpusResilience,
  opusEncoderBitrate,
  opusEncoderOptions,
  opusEncoderProfile,
  opusMaxPacketBytes,
} from "../public/js/opus-settings-model.js";
import { BrowserOpusCodec } from "../public/js/opus.js";
import { channelCodecBitrate } from "../public/js/channel-editor-model.js";
import {
  MIC_OPUS_CODEC_FRAME,
  MIC_WHISPER_CODEC_FRAME,
  encodeMicVoiceFrame,
} from "../public/js/voice-wire.js";

test("Opus Voice channels use VoIP encoding and the native voice bitrate table", () => {
  for (let quality = 0; quality <= 10; quality++) {
    const profile = opusEncoderProfile({ codec: 4, codecQuality: quality });
    assert.equal(profile.codec, 4);
    assert.equal(profile.quality, quality);
    assert.equal(profile.bitrate, opusEncoderBitrate(4, quality));
    assert.equal(profile.bitrate, 4_096 * (quality + 1));
    assert.equal(profile.displayBitrate, channelCodecBitrate(4, quality));
    assert.equal(profile.application, "voip");
    assert.equal(profile.signal, "voice");
    assert.equal(profile.fallback, false);
    assert.equal(opusMaxPacketBytes(profile), quality === 0 ? 11 : 3_840);
  }
  const options = opusEncoderOptions(opusEncoderProfile({ codec: 4, codecQuality: 6 }));
  assert.deepEqual(options, {
    sampleRate: 48_000,
    channels: 1,
    frameSize: 960,
    application: "voip",
    signal: "voice",
    bitrate: 28_672,
    complexity: 9,
    vbr: true,
    fec: true,
    packetLossPercent: 0,
    dtx: false,
  });
});

test("Opus Music channels use full-bandwidth audio encoding and their own bitrates", () => {
  const profile = opusEncoderProfile({ codec: 5, codecQuality: 6 });
  assert.equal(profile.codec, 5);
  assert.equal(profile.bitrate, opusEncoderBitrate(5, 6));
  assert.equal(profile.bitrate, 7_200 * 7);
  assert.equal(profile.displayBitrate, channelCodecBitrate(5, 6));
  assert.equal(profile.application, "audio");
  assert.equal(profile.signal, "music");
  assert.equal(profile.fallback, false);
  assert.notEqual(profile.key, opusEncoderProfile({ codec: 4, codecQuality: 6 }).key);
  assert.notEqual(profile.key, opusEncoderProfile({ codec: 5, codecQuality: 8 }).key);
  assert.equal(opusMaxPacketBytes(profile), 3_840);
});

test("missing metadata and legacy Speex/Celt channels fall back to Opus Voice", () => {
  const missing = opusEncoderProfile();
  assert.equal(missing.codec, 4);
  assert.equal(missing.quality, 6);
  assert.equal(missing.bitrate, 28_672);
  assert.equal(missing.displayBitrate, 28_800);
  assert.equal(missing.fallback, true);

  for (const codec of [0, 1, 2, 3]) {
    const profile = opusEncoderProfile({ codec, codecQuality: 8 });
    assert.equal(profile.codec, 4);
    assert.equal(profile.quality, 8);
    assert.equal(profile.bitrate, 4_096 * 9);
    assert.equal(profile.displayBitrate, channelCodecBitrate(4, 8));
    assert.equal(profile.fallback, true);
  }
});

test("legacy quality aliases work and malformed qualities use the safe default", () => {
  const alias = opusEncoderProfile({ codec: 5, quality: 4 });
  assert.equal(alias.quality, 4);
  assert.equal(alias.bitrate, 7_200 * 5);
  assert.equal(alias.displayBitrate, channelCodecBitrate(5, 4));

  for (const codecQuality of [-1, 11, 2.5, "high", null, undefined]) {
    const profile = opusEncoderProfile({ codec: 4, codecQuality });
    assert.equal(profile.quality, 6);
  }
});

test("outgoing voice frames carry the effective codec for normal and whisper speech", () => {
  const packet = Uint8Array.of(0xf8, 0xff, 0xfe);
  const voice = encodeMicVoiceFrame(packet, 4);
  assert.deepEqual([...voice], [MIC_OPUS_CODEC_FRAME, 4, ...packet]);

  const whisper = encodeMicVoiceFrame(packet, 5, 0x01020304);
  assert.deepEqual(
    [...whisper],
    [MIC_WHISPER_CODEC_FRAME, 1, 2, 3, 4, 5, ...packet],
  );
  assert.throws(() => encodeMicVoiceFrame(packet, 3), RangeError);
  assert.throws(() => encodeMicVoiceFrame(new Uint8Array(), 4), RangeError);
});

test("BrowserOpusCodec forwards the channel profile and reports the encoded codec", async () => {
  const encoded = [];
  const codec = new BrowserOpusCodec({
    onEncoded: (packet, route, encodedCodec) => {
      encoded.push({ packet: [...packet], route, codec: encodedCodec });
    },
  });
  const originalWorker = globalThis.Worker;
  let worker;
  globalThis.Worker = class {
    constructor(url, options) {
      this.url = url;
      this.options = options;
      this.posted = [];
      worker = this;
    }
    postMessage(message, transfer) {
      this.posted.push({ message, transfer });
    }
    terminate() {}
  };

  try {
    const initPromise = codec.init();
    worker.onmessage({ data: { type: "ready" } });
    assert.equal(await initPromise, true);
    assert.equal(worker.url, "/js/opus-worker.js");
    assert.deepEqual(worker.posted[0].message, { type: "init" });

    const profile = opusEncoderProfile({ codec: 5, codecQuality: 8 });
    const samples = new Float32Array(960).fill(0.125);
    codec.encode(samples, 17, profile);
    assert.equal(worker.posted.length, 2);
    assert.equal(worker.posted[1].message.type, "encode");
    assert.equal(worker.posted[1].message.route, 17);
    assert.deepEqual(worker.posted[1].message.profile, profile);
    assert.deepEqual(worker.posted[1].transfer, [samples.buffer]);

    worker.onmessage({
      data: {
        type: "encoded",
        packet: Uint8Array.of(0xf8, 0xff).buffer,
        route: 17,
        codec: 5,
      },
    });
    assert.deepEqual(encoded, [{ packet: [0xf8, 0xff], route: 17, codec: 5 }]);
  } finally {
    codec.close();
    if (originalWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = originalWorker;
  }
});

test("Opus loss resilience keeps native defaults and normalizes disabled controls", () => {
  assert.deepEqual(normalizeOpusResilience(), DEFAULT_OPUS_RESILIENCE);
  assert.deepEqual(normalizeOpusResilience({
    opusFecSend: false,
    opusFecRecovery: false,
    opusDeepPlc: false,
    adaptiveJitterDepth: false,
    packetLossPercent: 27.6,
  }), {
    fecSend: false,
    packetLossPercent: 28,
    fecRecovery: false,
    deepPlc: false,
    adaptiveJitterDepth: false,
  });
  assert.equal(normalizeOpusResilience({ packetLossPercent: -4 }).packetLossPercent, 0);
  assert.equal(normalizeOpusResilience({ packetLossPercent: 140 }).packetLossPercent, 100);
  assert.equal(normalizeOpusResilience({ packetLossPercent: "bad" }).packetLossPercent, 0);
});

test("encoder options apply FEC and measured speech loss without changing defaults", () => {
  const profile = opusEncoderProfile({ codec: 4, codecQuality: 6 });
  const disabled = opusEncoderOptions(profile, {
    fecSend: false,
    packetLossPercent: 35,
  });
  assert.equal(disabled.fec, false);
  assert.equal(disabled.packetLossPercent, 35);
  assert.equal(opusEncoderOptions(profile).fec, true);
  assert.equal(opusEncoderOptions(profile).packetLossPercent, 0);

  const music = opusEncoderProfile({ codec: 5, codecQuality: 6 });
  const musicOptions = opusEncoderOptions(music, {
    fecSend: true,
    packetLossPercent: 35,
  });
  assert.equal(musicOptions.channels, 2);
  assert.equal(musicOptions.fec, false);
  assert.equal(musicOptions.packetLossPercent, 0);
  assert.equal(musicOptions.complexity, 9);
});

test("BrowserOpusCodec replays resilience after worker readiness and forwards sequence/loss", async () => {
  const losses = [];
  const decoded = [];
  const codec = new BrowserOpusCodec({
    onEncoded() {},
    onDecoded: (streamId, samples, channels) => decoded.push({ streamId, samples, channels }),
    onLoss: (loss) => losses.push(loss),
  });
  const originalWorker = globalThis.Worker;
  let worker;
  globalThis.Worker = class {
    constructor() {
      this.posted = [];
      worker = this;
    }
    postMessage(message, transfer) {
      this.posted.push({ message, transfer });
    }
    terminate() {}
  };

  try {
    const initPromise = codec.init();
    codec.setResilience({
      fecSend: false,
      packetLossPercent: 42,
      fecRecovery: false,
      deepPlc: false,
      adaptiveJitterDepth: false,
    });
    assert.equal(worker.posted.length, 1);
    worker.onmessage({ data: { type: "ready" } });
    assert.equal(await initPromise, true);
    assert.deepEqual(worker.posted[1], {
      message: {
        type: "setResilience",
        resilience: {
          fecSend: false,
          packetLossPercent: 42,
          fecRecovery: false,
          deepPlc: false,
          adaptiveJitterDepth: false,
        },
      },
      transfer: undefined,
    });

    codec.setResilience({ fecSend: true, packetLossPercent: 7, deepPlc: true });
    assert.equal(worker.posted.at(-1).message.resilience.fecSend, true);
    assert.equal(worker.posted.at(-1).message.resilience.packetLossPercent, 7);
    assert.equal(worker.posted.at(-1).message.resilience.deepPlc, true);

    const packet = Uint8Array.of(0xf8, 0xff, 0xfe);
    codec.decode(9, packet, 0xffffffff);
    await Promise.resolve();
    assert.equal(worker.posted.at(-1).message.items[0].sequence, 0xffffffff);
    assert.equal(worker.posted.at(-1).message.items[0].channels, 1);
    worker.onmessage({
      data: {
        type: "decoded-batch",
        items: [{
          streamId: 9,
          token: codec._decoderTokens.get(9),
          samples: Float32Array.of(0.25, -0.25).buffer,
        }],
      },
    });
    assert.equal(decoded.length, 1);
    assert.deepEqual([...decoded[0].samples], [0.25, -0.25]);
    assert.equal(decoded[0].channels, 1);

    worker.onmessage({
      data: {
        type: "voice-loss",
        items: [{
          streamId: 9,
          token: codec._decoderTokens.get(9),
          lostFrames: 1,
          recoveredFrames: 1,
          concealedFrames: 0,
        }],
      },
    });
    assert.deepEqual(losses, [
      { streamId: 9, lostFrames: 1, recoveredFrames: 1, concealedFrames: 0 },
    ]);

    // A removed decoder can be replaced while worker messages for the old
    // stream are still queued. Both decoded audio and loss accounting must be
    // tied to the decoder token so the replacement stream starts clean.
    const staleToken = codec._decoderTokens.get(9);
    codec.removeDecoder(9);
    codec.decode(9, packet, 9);
    await Promise.resolve();
    const replacementToken = codec._decoderTokens.get(9);
    assert.notEqual(replacementToken, staleToken);
    worker.onmessage({
      data: {
        type: "decoded-batch",
        items: [{
          streamId: 9,
          token: staleToken,
          samples: Float32Array.of(0.125).buffer,
        }],
      },
    });
    worker.onmessage({
      data: {
        type: "voice-loss",
        items: [{
          streamId: 9,
          token: staleToken,
          lostFrames: 3,
          recoveredFrames: 1,
          concealedFrames: 2,
        }],
      },
    });
    assert.equal(decoded.length, 1);
    assert.equal(losses.length, 1);
    worker.onmessage({
      data: {
        type: "voice-loss",
        items: [{
          streamId: 9,
          token: replacementToken,
          lostFrames: 1,
          recoveredFrames: 0,
          concealedFrames: 1,
        }],
      },
    });
    assert.equal(losses.length, 2);
    assert.equal(losses[1].lostFrames, 1);

    // Whisper frames use a separate decoder stream ID while callbacks keep
    // addressing the client's shared playback and loss state.
    codec.decode(0x1_0009, packet, 7, 9);
    await Promise.resolve();
    assert.equal(worker.posted.at(-1).message.items[0].streamId, 0x1_0009);
    worker.onmessage({
      data: {
        type: "decoded-batch",
        items: [{
          streamId: 0x1_0009,
          token: codec._decoderTokens.get(0x1_0009),
          samples: Float32Array.of(0.5).buffer,
        }],
      },
    });
    assert.equal(decoded.length, 2);
    assert.equal(decoded[1].streamId, 9);
    assert.deepEqual([...decoded[1].samples], [0.5]);

    worker.onmessage({
      data: {
        type: "voice-loss",
        items: [{
          streamId: 0x1_0009,
          token: codec._decoderTokens.get(0x1_0009),
          lostFrames: 2,
          recoveredFrames: 1,
          concealedFrames: 1,
        }],
      },
    });
    assert.deepEqual(losses[2], {
      streamId: 9,
      lostFrames: 2,
      recoveredFrames: 1,
      concealedFrames: 1,
    });

    const stereoPacket = Uint8Array.of(0xfc, 0xff, 0xfe);
    codec.decode(10, stereoPacket, 1);
    await Promise.resolve();
    assert.equal(worker.posted.at(-1).message.items[0].channels, 2);
    worker.onmessage({
      data: {
        type: "decoded-batch",
        items: [{
          streamId: 10,
          token: codec._decoderTokens.get(10),
          channels: 2,
          samples: Float32Array.of(0.25, -0.25, 0.5, -0.5).buffer,
        }],
      },
    });
    assert.equal(decoded.length, 3);
    assert.equal(decoded[2].streamId, 10);
    assert.equal(decoded[2].channels, 2);
    assert.deepEqual([...decoded[2].samples], [0.25, -0.25, 0.5, -0.5]);
  } finally {
    codec.close();
    if (originalWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = originalWorker;
  }
});
