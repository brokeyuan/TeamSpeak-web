import assert from "node:assert/strict";
import test from "node:test";

import {
  OPUS_MUSIC_CODEC,
  OPUS_VOICE_CODEC,
  opusEncoderProfile,
} from "../public/js/opus-settings-model.js";
import { getPacketInfo } from "../public/vendor/libopus-wasm/index.js";

function sineFrame(frameIndex, frequency = 440) {
  const samples = new Float32Array(960);
  for (let sample = 0; sample < samples.length; sample += 1) {
    const index = frameIndex * samples.length + sample;
    samples[sample] = 0.25 * Math.sin((2 * Math.PI * frequency * index) / 48_000);
  }
  return samples;
}

function rms(samples) {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / samples.length);
}

async function openWorker(query) {
  const posted = [];
  globalThis.self = {
    onmessage: null,
    postMessage(message, transfer) {
      posted.push({ message, transfer });
    },
  };
  await import(`../public/js/opus-worker.js?${query}`);
  const send = async (data) => {
    const start = posted.length;
    await globalThis.self.onmessage({ data });
    return posted.slice(start);
  };
  const readyMessages = await send({ type: "init" });
  assert.equal(readyMessages.at(-1).message.type, "ready");
  return { send, posted };
}

test("queued removal and reset isolate successive users of the same stream id", async () => {
  for (const type of ["remove", "reset"]) {
    const { posted, send } = await openWorker("reuse-" + type);
    const decode = (token, sequence) => send({
      type: "decode-batch",
      items: [{ streamId: 7, token, sequence, packet: Uint8Array.of(0xf8, 0xff, 0xfe) }],
    });
    await Promise.all([decode(1, 99), send({ type, streamId: 7 }), decode(2, 1)]);
    await decode(2, 1);
    await decode(2, 2);
    assert.deepEqual(posted.flatMap(({ message }) => message.items ?? []).map(item =>
      [item.token, item.sequence]), [[1, 99], [2, 1], [2, 2]]);
    assert.ok(posted.every(({ message }) => ["ready", "decoded-batch"].includes(message.type)));
    await send({ type: "close" });
  }
});

test("FEC enabled without packet redundancy counts concealment only", async () => {
  const { send } = await openWorker("no-lbrr");
  await send({ type: "setResilience", resilience: { fecRecovery: true } });
  const messages = await send({
    type: "decode-batch",
    items: [1, 3].map(sequence => ({
      streamId: 7, token: 2, sequence, packet: Uint8Array.of(0xf8, 0xff, 0xfe),
    })),
  });
  const loss = messages.find(({ message }) => message.type === "voice-loss");
  assert.deepEqual(loss.message.items, [{
    streamId: 7, token: 2, lostFrames: 1, recoveredFrames: 0, concealedFrames: 1,
  }]);
  await send({ type: "close" });
});

test("Opus worker performs sequenced FEC recovery, PLC fallback, resync and wrap handling", async () => {
  const posted = [];
  globalThis.self = {
    onmessage: null,
    postMessage(message, transfer) {
      posted.push({ message, transfer });
    },
  };
  await import("../public/js/opus-worker.js?resilience-test");
  const send = async (data) => {
    const start = posted.length;
    await globalThis.self.onmessage({ data });
    return posted.slice(start);
  };

  const readyMessages = await send({ type: "init" });
  assert.equal(readyMessages.at(-1).message.type, "ready");
  const resilience = {
    fecSend: true,
    packetLossPercent: 50,
    fecRecovery: true,
    deepPlc: true,
    adaptiveJitterDepth: true,
  };
  await send({ type: "setResilience", resilience });

  const profile = opusEncoderProfile({ codec: 4, codecQuality: 6 });
  const packets = [];
  for (let frame = 0; frame < 5; frame += 1) {
    const samples = new Float32Array(960);
    for (let sample = 0; sample < samples.length; sample += 1) {
      const index = frame * samples.length + sample;
      samples[sample] = 0.25 * Math.sin((2 * Math.PI * 440 * index) / 48_000);
    }
    const messages = await send({
      type: "encode",
      samples,
      route: 1,
      profile,
    });
    const encoded = messages.find(entry => entry.message.type === "encoded");
    assert.ok(encoded, "worker must return an encoded packet");
    packets.push(new Uint8Array(encoded.message.packet));
  }

  const firstLossRecovery = await send({
    type: "decode-batch",
    items: [1, 2, 4].map(sequence => ({
      streamId: 1,
      token: 1,
      sequence,
      packet: packets[sequence - 1],
    })),
  });
  const firstDecoded = firstLossRecovery.find(entry => entry.message.type === "decoded-batch");
  const firstLoss = firstLossRecovery.find(entry => entry.message.type === "voice-loss");
  assert.deepEqual(
    firstDecoded.message.items.map(item => item.sequence),
    [1, 2, 3, 4],
  );
  assert.deepEqual(firstDecoded.message.items[2].recovered, true);
  assert.deepEqual(firstLoss.message.items, [{
    streamId: 1,
    token: 1,
    lostFrames: 1,
    recoveredFrames: 1,
    concealedFrames: 0,
  }]);

  await send({
    type: "setResilience",
    resilience: { ...resilience, fecRecovery: false },
  });
  const plcResult = await send({
    type: "decode-batch",
    items: [1, 2, 4].map(sequence => ({
      streamId: 2,
      token: 2,
      sequence,
      packet: packets[sequence - 1],
    })),
  });
  const plcDecoded = plcResult.find(entry => entry.message.type === "decoded-batch");
  const plcLoss = plcResult.find(entry => entry.message.type === "voice-loss");
  assert.deepEqual(
    plcDecoded.message.items.map(item => item.sequence),
    [1, 2, 3, 4],
  );
  assert.deepEqual(plcDecoded.message.items[2].concealed, true);
  assert.deepEqual(plcLoss.message.items, [{
    streamId: 2,
    token: 2,
    lostFrames: 1,
    recoveredFrames: 0,
    concealedFrames: 1,
  }]);

  const resyncResult = await send({
    type: "decode-batch",
    items: [
      { streamId: 3, token: 3, sequence: 1, packet: packets[0] },
      { streamId: 3, token: 3, sequence: 10, packet: packets[1] },
    ],
  });
  const resyncDecoded = resyncResult.find(entry => entry.message.type === "decoded-batch");
  const resyncLoss = resyncResult.find(entry => entry.message.type === "voice-loss");
  assert.deepEqual(
    resyncDecoded.message.items.map(item => item.sequence),
    [1, 10],
  );
  assert.deepEqual(resyncLoss.message.items, [{
    streamId: 3,
    token: 3,
    lostFrames: 8,
    recoveredFrames: 0,
    concealedFrames: 0,
  }]);

  const duplicateResult = await send({
    type: "decode-batch",
    items: [
      { streamId: 4, token: 4, sequence: 5, packet: packets[0] },
      { streamId: 4, token: 4, sequence: 5, packet: packets[0] },
      { streamId: 4, token: 4, sequence: 4, packet: packets[0] },
      { streamId: 4, token: 4, sequence: 0xffffffff, packet: packets[1] },
      { streamId: 4, token: 4, sequence: 0, packet: packets[2] },
    ],
  });
  const duplicateDecoded = duplicateResult.find(entry => entry.message.type === "decoded-batch");
  // Duplicate and stale packets are ignored, including the old side of a
  // signed-half-range comparison.
  assert.deepEqual(duplicateDecoded.message.items.map(item => item.sequence), [5]);

  const wrapped = await send({
    type: "decode-batch",
    items: [
      { streamId: 5, token: 5, sequence: 0xffffffff, packet: packets[0] },
      { streamId: 5, token: 5, sequence: 0, packet: packets[1] },
    ],
  });
  assert.deepEqual(
    wrapped.find(entry => entry.message.type === "decoded-batch").message
      .items.map(item => item.sequence),
    [0xffffffff, 0],
  );
  assert.equal(wrapped.some(entry => entry.message.type === "voice-loss"), false);

  await send({ type: "close" });
  delete globalThis.self;
});

test("end markers skip a wholly lost burst before the next decode, including wraparound", async () => {
  const { send } = await openWorker("lost-burst");
  const decode = sequence => send({
    type: "decode-batch",
    items: [{ streamId: 7, token: 1, sequence, packet: Uint8Array.of(0xf8, 0xff, 0xfe) }],
  });
  const finish = endSequence => send({ type: "finish", streamId: 7, endSequence });
  try {
    await decode(0xfffffffc);
    await finish(0xfffffffd);
    await finish();
    // Only the terminator survived for frames fffffffe, ffffffff and 0.
    assert.deepEqual(await finish(1), []);
    await finish();
    await finish(0xfffffffd);
    const next = await decode(2);
    assert.deepEqual(next.map(({ message }) => message.type), ["decoded-batch"]);
    assert.deepEqual(next[0].message.items.map(item => item.sequence), [2]);
  } finally {
    await send({ type: "close" });
    delete globalThis.self;
  }
});

test("explicit speech end recovers bounded tail PLC and next-speech head FEC", async () => {
  const { send } = await openWorker("finish-speech-boundaries");
  try {
    const resilience = {
      fecSend: true,
      packetLossPercent: 50,
      fecRecovery: true,
      deepPlc: true,
      adaptiveJitterDepth: true,
    };
    await send({ type: "setResilience", resilience });
    const profile = opusEncoderProfile({ codec: 4, codecQuality: 6 });
    const packets = [];
    for (let frame = 0; frame < 7; frame += 1) {
      const encodedMessages = await send({
        type: "encode",
        samples: sineFrame(frame),
        route: 1,
        profile,
      });
      const encoded = encodedMessages.find(entry => entry.message.type === "encoded");
      assert.ok(encoded, "worker must return an encoded packet");
      packets.push(new Uint8Array(encoded.message.packet));
    }

    const first = await send({
      type: "decode-batch",
      items: [1, 2].map(sequence => ({
        streamId: 7,
        token: 1,
        sequence,
        packet: packets[sequence - 1],
      })),
    });
    assert.deepEqual(
      first.find(entry => entry.message.type === "decoded-batch").message.items
        .map(item => item.sequence),
      [1, 2],
    );

    const finished = await send({
      type: "finish",
      streamId: 7,
      endSequence: 5,
    });
    const tail = finished.find(entry => entry.message.type === "decoded-batch");
    assert.deepEqual(
      tail.message.items.map(item => [item.sequence, item.concealed]),
      [[3, true], [4, true]],
    );
    assert.deepEqual(
      finished.find(entry => entry.message.type === "voice-loss").message.items,
      [{
        streamId: 7,
        token: 1,
        lostFrames: 2,
        recoveredFrames: 0,
        concealedFrames: 2,
      }],
    );

    // The terminator used sequence 5, so the next burst starts at 6. If packet
    // 6 is lost, packet 7 carries its LBRR data and recovers the head frame.
    const next = await send({
      type: "decode-batch",
      items: [{
        streamId: 7,
        token: 2,
        sequence: 7,
        packet: packets[6],
      }],
    });
    const head = next.find(entry => entry.message.type === "decoded-batch");
    assert.deepEqual(
      head.message.items.map(item => [item.sequence, item.recovered]),
      [[6, true], [7, undefined]],
    );
    assert.deepEqual(
      next.find(entry => entry.message.type === "voice-loss").message.items,
      [{
        streamId: 7,
        token: 2,
        lostFrames: 1,
        recoveredFrames: 1,
        concealedFrames: 0,
      }],
    );
  } finally {
    await send({ type: "close" });
    delete globalThis.self;
  }
});

test("Opus worker encodes Voice mono and Music stereo and decodes with packet channel metadata", async () => {
  const { send } = await openWorker("codec-channels-test");
  try {
    const voiceProfile = opusEncoderProfile({
      codec: OPUS_VOICE_CODEC,
      codecQuality: 6,
    });
    const voiceMessages = await send({
      type: "encode",
      samples: sineFrame(0),
      route: 1,
      profile: voiceProfile,
    });
    const voiceEncoded = voiceMessages.find(entry => entry.message.type === "encoded");
    assert.ok(voiceEncoded, "worker must return a Voice packet");
    assert.equal(voiceEncoded.message.codec, OPUS_VOICE_CODEC);
    const voicePacket = new Uint8Array(voiceEncoded.message.packet);
    const voiceInfo = await getPacketInfo(voicePacket);
    assert.equal(voiceInfo.channels, 1);
    assert.equal(voiceInfo.samples, 960);
    assert.equal(voiceInfo.durationMs, 20);

    const musicProfile = opusEncoderProfile({
      codec: OPUS_MUSIC_CODEC,
      codecQuality: 6,
    });
    const musicMessages = await send({
      type: "encode",
      samples: sineFrame(0),
      route: 2,
      profile: musicProfile,
    });
    const musicEncoded = musicMessages.find(entry => entry.message.type === "encoded");
    assert.ok(musicEncoded, "worker must return a Music packet");
    assert.equal(musicEncoded.message.codec, OPUS_MUSIC_CODEC);
    const musicPacket = new Uint8Array(musicEncoded.message.packet);
    assert.ok(musicPacket.length > 0 && musicPacket.length <= 3_840);
    const musicInfo = await getPacketInfo(musicPacket);
    assert.equal(musicInfo.channels, 2);
    assert.equal(musicInfo.samples, 960);
    assert.equal(musicInfo.durationMs, 20);

    const voiceDecodedMessages = await send({
      type: "decode-batch",
      items: [{
        streamId: 2,
        token: 2,
        sequence: 1,
        packet: voicePacket,
      }],
    });
    const voiceDecoded = voiceDecodedMessages.find(
      entry => entry.message.type === "decoded-batch",
    );
    assert.ok(voiceDecoded, "worker must decode the mono Voice packet");
    assert.equal(voiceDecoded.message.items[0].channels, 1);
    assert.equal(voiceDecoded.message.items[0].samples.length, 960);

    const decodedMessages = await send({
      type: "decode-batch",
      items: [{
        streamId: 1,
        token: 1,
        sequence: 1,
        packet: musicPacket,
      }],
    });
    const decoded = decodedMessages.find(entry => entry.message.type === "decoded-batch");
    assert.ok(decoded, "worker must decode the stereo Music packet");
    assert.equal(decoded.message.items[0].channels, 2);
    assert.equal(decoded.message.items[0].samples.length, 1_920);
    assert.ok(rms(decoded.message.items[0].samples) > 0.01, "decoded Music audio must carry signal");

    const switchedMessages = await send({
      type: "decode-batch",
      items: [{
        streamId: 1,
        token: 1,
        sequence: 2,
        packet: voicePacket,
      }],
    });
    const switched = switchedMessages.find(entry => entry.message.type === "decoded-batch");
    assert.ok(switched, "worker must decode Voice after Music on the same stream");
    assert.equal(switched.message.items[0].channels, 1);
    assert.equal(switched.message.items[0].samples.length, 960);
  } finally {
    await send({ type: "close" });
    delete globalThis.self;
  }
});

test("Opus worker ignores Voice resilience for Music and caps Voice quality 0 packets", async () => {
  const { send } = await openWorker("codec-resilience-test");
  try {
    const musicProfile = opusEncoderProfile({
      codec: OPUS_MUSIC_CODEC,
      codecQuality: 6,
    });
    const encodeMusicRoute = async (route, resilience) => {
      await send({ type: "setResilience", resilience });
      const packets = [];
      for (let frame = 0; frame < 4; frame += 1) {
        const messages = await send({
          type: "encode",
          samples: sineFrame(frame),
          route,
          profile: musicProfile,
        });
        const encoded = messages.find(entry => entry.message.type === "encoded");
        assert.ok(encoded, "worker must return a Music packet");
        packets.push(new Uint8Array(encoded.message.packet));
      }
      return packets;
    };

    const musicWithResilience = await encodeMusicRoute(1, {
      fecSend: true,
      packetLossPercent: 50,
      fecRecovery: true,
      deepPlc: true,
      adaptiveJitterDepth: true,
    });
    const musicWithoutResilience = await encodeMusicRoute(2, {
      fecSend: false,
      packetLossPercent: 0,
      fecRecovery: false,
      deepPlc: false,
      adaptiveJitterDepth: false,
    });
    assert.deepEqual(
      musicWithoutResilience.map(packet => [...packet]),
      musicWithResilience.map(packet => [...packet]),
      "Music encoder output must not depend on Voice FEC or packet-loss settings",
    );

    const voiceZeroProfile = opusEncoderProfile({
      codec: OPUS_VOICE_CODEC,
      codecQuality: 0,
    });
    for (let frame = 0; frame < 4; frame += 1) {
      const messages = await send({
        type: "encode",
        samples: sineFrame(frame),
        route: 3,
        profile: voiceZeroProfile,
      });
      const encoded = messages.find(entry => entry.message.type === "encoded");
      assert.ok(encoded, "worker must return a Voice quality 0 packet");
      const packet = new Uint8Array(encoded.message.packet);
      assert.ok(packet.length > 0 && packet.length <= 11);
      const info = await getPacketInfo(packet);
      assert.equal(info.channels, 1);
      assert.equal(info.samples, 960);
    }

    await send({
      type: "setResilience",
      resilience: {
        fecSend: true,
        packetLossPercent: 25,
        fecRecovery: true,
        deepPlc: true,
        adaptiveJitterDepth: true,
      },
    });
    const voiceAfterMusic = await send({
      type: "encode",
      samples: sineFrame(0),
      route: 4,
      profile: opusEncoderProfile({
        codec: OPUS_VOICE_CODEC,
        codecQuality: 6,
      }),
    });
    const voiceEncoded = voiceAfterMusic.find(entry => entry.message.type === "encoded");
    assert.ok(voiceEncoded, "worker must switch back from Music to Voice");
    const info = await getPacketInfo(new Uint8Array(voiceEncoded.message.packet));
    assert.equal(info.channels, 1);
    assert.equal(info.samples, 960);
  } finally {
    await send({ type: "close" });
    delete globalThis.self;
  }
});

test("Opus worker encodes independent interleaved Music stereo without mirroring", async () => {
  const { send } = await openWorker("music-stereo-independent-test");
  try {
    const profile = opusEncoderProfile({
      codec: OPUS_MUSIC_CODEC,
      codecQuality: 6,
    });
    const packets = [];
    for (let frameIndex = 0; frameIndex < 6; frameIndex += 1) {
      const stereo = new Float32Array(1_920);
      for (let sample = 0; sample < 960; sample += 1) {
        const index = frameIndex * 960 + sample;
        stereo[sample * 2] = 0.3 * Math.sin(2 * Math.PI * 440 * index / 48_000);
        stereo[sample * 2 + 1] = 0.3 * Math.sin(2 * Math.PI * 1100 * index / 48_000);
      }
      const messages = await send({
        type: "encode",
        samples: stereo,
        route: 1,
        profile,
      });
      const encoded = messages.find(entry => entry.message.type === "encoded");
      assert.ok(encoded, "worker must return a Music packet");
      packets.push(new Uint8Array(encoded.message.packet));
    }
    const info = await getPacketInfo(packets.at(-1));
    assert.equal(info.channels, 2);
    assert.equal(info.samples, 960);

    const decodedMessages = await send({
      type: "decode-batch",
      items: packets.map((packet, index) => ({
        streamId: 7,
        token: 7,
        sequence: index + 1,
        packet,
      })),
    });
    const decodedBatch = decodedMessages.find(
      entry => entry.message.type === "decoded-batch",
    );
    assert.ok(decodedBatch, "worker must decode the stereo Music stream");
    const lastItem = decodedBatch.message.items.at(-1);
    assert.equal(lastItem.channels, 2);
    const decoded = lastItem.samples;
    assert.equal(decoded.length, 1_920);
    let leftEnergy = 0;
    let rightEnergy = 0;
    let channelDifference = 0;
    for (let frame = 0; frame < 960; frame += 1) {
      const left = decoded[frame * 2];
      const right = decoded[frame * 2 + 1];
      leftEnergy += left * left;
      rightEnergy += right * right;
      channelDifference += Math.abs(left - right);
    }
    assert.ok(leftEnergy / 960 > 0.005, "left Music channel must carry signal");
    assert.ok(rightEnergy / 960 > 0.005, "right Music channel must carry signal");
    assert.ok(
      channelDifference / 960 > 0.15,
      "decoded Music channels must not be a mirrored mono signal",
    );
  } finally {
    await send({ type: "close" });
    delete globalThis.self;
  }
});
