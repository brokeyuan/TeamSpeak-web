import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  Application,
  Signal,
  createDecoder,
  createEncoder,
  loadLibopus,
} from "../vendor/libopus-wasm/index.js";
import {
  opusEncoderOptions,
  opusEncoderProfile,
} from "../public/js/opus-settings-model.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function speechFrame(frameIndex) {
  const samples = new Float32Array(960);
  const fundamental = 125 + 8 * Math.sin(frameIndex * 0.23);
  for (let sample = 0; sample < samples.length; sample += 1) {
    const index = frameIndex * samples.length + sample;
    const time = index / 48_000;
    const envelope = 0.55 + 0.35 * Math.sin(2 * Math.PI * 3.2 * time);
    const voice = 0.20 * Math.sin(2 * Math.PI * fundamental * time)
      + 0.11 * Math.sin(2 * Math.PI * 2 * fundamental * time + 0.3)
      + 0.07 * Math.sin(2 * Math.PI * 3 * fundamental * time + 0.7)
      + 0.04 * Math.sin(2 * Math.PI * 5 * fundamental * time + 1.1);
    const fricative = 0.015
      * Math.sin(2 * Math.PI * 2_600 * time)
      * Math.sin(2 * Math.PI * 17 * time);
    samples[sample] = envelope * voice + fricative;
  }
  return samples;
}

function rms(samples) {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / samples.length);
}

function maxAbsDiff(left, right) {
  assert.equal(left.length, right.length);
  let maximum = 0;
  for (let index = 0; index < left.length; index += 1) {
    maximum = Math.max(maximum, Math.abs(left[index] - right[index]));
  }
  return maximum;
}

function arrayBytes(samples) {
  return Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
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
  const ready = await send({ type: "init" });
  assert.equal(ready.at(-1)?.message.type, "ready");
  return { posted, send };
}

async function encodeSpeechPackets(send, profile, frameCount = 16) {
  const packets = [];
  for (let frame = 0; frame < frameCount; frame += 1) {
    const messages = await send({
      type: "encode",
      samples: speechFrame(frame),
      route: 1,
      profile,
    });
    const encoded = messages.find(entry => entry.message.type === "encoded");
    assert.ok(encoded, "worker must return an encoded speech packet");
    packets.push(new Uint8Array(encoded.message.packet));
  }
  return packets;
}

async function workerConcealment(send, packets, streamId) {
  await send({
    type: "decode-batch",
    items: Array.from({ length: 10 }, (_, index) => ({
      streamId,
      token: streamId,
      sequence: index + 1,
      packet: packets[index],
    })),
  });
  const lossMessages = await send({
    type: "decode-batch",
    items: [{
      streamId,
      token: streamId,
      sequence: 12,
      packet: packets[11],
    }],
  });
  const decoded = lossMessages.find(
    entry => entry.message.type === "decoded-batch",
  )?.message.items;
  const concealed = decoded?.find(item => item.sequence === 11);
  assert.ok(concealed, "missing sequence must produce a concealed frame");
  assert.equal(concealed.concealed, true);
  assert.equal(concealed.channels, 1);
  return concealed.samples;
}

test("Deep PLC WASM build metadata and decoder complexity controls are consistent", async () => {
  const buildInfoText = await readFile(
    path.join(repoRoot, "vendor", "libopus-wasm", "BUILD-INFO.json"),
    "utf8",
  );
  const buildInfo = JSON.parse(buildInfoText);
  const generated = await readFile(
    path.join(repoRoot, "vendor", "libopus-wasm", "generated", "libopus.generated.mjs"),
  );
  const publicGenerated = await readFile(
    path.join(repoRoot, "public", "vendor", "libopus-wasm", "generated", "libopus.generated.mjs"),
  );

  assert.equal(buildInfo.opusVersion, "1.6.1");
  assert.equal(buildInfo.deepPlc, true);
  assert.equal(buildInfo.decoderComplexityCtl, 4010);
  assert.equal(buildInfo.generatedBytes, generated.byteLength);
  assert.equal(buildInfo.generatedSha256, sha256(generated));
  assert.equal(sha256(publicGenerated), buildInfo.generatedSha256);
  assert.match(await loadLibopus().then(info => info.version), /1\.6\.1/);

  const decoder = await createDecoder({
    sampleRate: 48_000,
    channels: 1,
    maxFrameSize: 5_760,
  });
  try {
    assert.throws(() => decoder.setComplexity(11), /complexity/);
    assert.throws(() => decoder.setComplexity(-1), /complexity/);
    decoder.setComplexity(5);
    decoder.decoderCtl(4010, 0);
    decoder.setComplexity(5);
  } finally {
    decoder.free();
  }
  assert.throws(() => decoder.setComplexity(5), /freed/);
});

test("Opus decoder switches between standard PLC and neural Deep PLC without recreating state", async () => {
  const profile = opusEncoderProfile({ codec: 4, codecQuality: 6 });
  const options = opusEncoderOptions(profile, {
    fecSend: false,
    packetLossPercent: 0,
    fecRecovery: false,
    deepPlc: true,
    adaptiveJitterDepth: true,
  });
  const encoder = await createEncoder({
    ...options,
    application: Application.Voip,
    signal: Signal.Voice,
  });
  const decoders = [];
  try {
    const packets = [];
    for (let frame = 0; frame < 12; frame += 1) {
      packets.push(encoder.encodeFloat(speechFrame(frame)));
    }
    const create = async (complexity) => {
      const decoder = await createDecoder({
        sampleRate: 48_000,
        channels: 1,
        maxFrameSize: 5_760,
      });
      decoder.setComplexity(complexity);
      decoders.push(decoder);
      for (const packet of packets) decoder.decodeFloat(packet);
      return decoder;
    };
    const standard = await create(0);
    const deep = await create(5);
    const toggledOff = await create(5);
    toggledOff.setComplexity(0);
    const toggledOn = await create(0);
    toggledOn.setComplexity(5);

    const standardPlc = standard.decodeFloat(null, { frameSize: 960 });
    const deepPlc = deep.decodeFloat(null, { frameSize: 960 });
    const toggledOffPlc = toggledOff.decodeFloat(null, { frameSize: 960 });
    const toggledOnPlc = toggledOn.decodeFloat(null, { frameSize: 960 });

    assert.ok(rms(standardPlc) > 0.005, "standard PLC must generate audible output");
    assert.ok(rms(deepPlc) > 0.005, "Deep PLC must generate audible output");
    assert.ok(
      maxAbsDiff(standardPlc, deepPlc) > 0.01,
      "Deep PLC must differ materially from ordinary libopus PLC",
    );
    assert.equal(arrayBytes(toggledOffPlc).compare(arrayBytes(standardPlc)), 0);
    assert.equal(arrayBytes(toggledOnPlc).compare(arrayBytes(deepPlc)), 0);
  } finally {
    for (const decoder of decoders) decoder.free();
    encoder.free();
  }
});

test("Opus worker applies, disables, and re-enables Deep PLC immediately", async () => {
  const { posted, send } = await openWorker("deep-plc-toggle-test");
  let closed = false;
  try {
    const resilience = {
      fecSend: false,
      packetLossPercent: 0,
      fecRecovery: false,
      deepPlc: true,
      adaptiveJitterDepth: true,
    };
    await send({ type: "setResilience", resilience });
    const profile = opusEncoderProfile({ codec: 4, codecQuality: 6 });
    const packets = await encodeSpeechPackets(send, profile);

    const deepPlc = await workerConcealment(send, packets, 1);
    await send({ type: "setResilience", resilience: { ...resilience, deepPlc: false } });
    const standardPlc = await workerConcealment(send, packets, 2);
    assert.ok(maxAbsDiff(deepPlc, standardPlc) > 0.01);

    await send({ type: "setResilience", resilience: { ...resilience, deepPlc: true } });
    await send({
      type: "decode-batch",
      items: Array.from({ length: 10 }, (_, index) => ({
        streamId: 3,
        token: 3,
        sequence: index + 1,
        packet: packets[index],
      })),
    });
    await send({ type: "setResilience", resilience: { ...resilience, deepPlc: false } });
    const disabledExisting = (await send({
      type: "decode-batch",
      items: [{ streamId: 3, token: 3, sequence: 12, packet: packets[11] }],
    })).find(entry => entry.message.type === "decoded-batch")
      .message.items.find(item => item.sequence === 11).samples;
    assert.equal(arrayBytes(disabledExisting).compare(arrayBytes(standardPlc)), 0);

    await send({ type: "decode-batch", items: Array.from({ length: 10 }, (_, index) => ({
      streamId: 4,
      token: 4,
      sequence: index + 1,
      packet: packets[index],
    })) });
    await send({ type: "setResilience", resilience: { ...resilience, deepPlc: true } });
    const enabledExisting = (await send({
      type: "decode-batch",
      items: [{ streamId: 4, token: 4, sequence: 12, packet: packets[11] }],
    })).find(entry => entry.message.type === "decoded-batch")
      .message.items.find(item => item.sequence === 11).samples;
    assert.equal(arrayBytes(enabledExisting).compare(arrayBytes(deepPlc)), 0);

    for (let index = 0; index < 8; index += 1) {
      await send({
        type: "setResilience",
        resilience: { ...resilience, deepPlc: index % 2 === 0 },
      });
      const streamId = 100 + index;
      await send({
        type: "decode-batch",
        items: [{
          streamId,
          token: streamId,
          sequence: 1,
          packet: packets[index],
        }],
      });
    }
    await send({ type: "remove", streamId: 1 });
    await send({ type: "reset" });
    await send({ type: "close" });
    closed = true;
    assert.deepEqual(
      posted.filter(entry => entry.message.type === "error"),
      [],
    );
  } finally {
    if (!closed) await send({ type: "close" }).catch(() => {});
    delete globalThis.self;
  }
});

test("Opus worker prefers FEC recovery over Deep PLC and falls back to Deep PLC", async () => {
  const { posted, send } = await openWorker("deep-plc-fec-priority-test");
  let closed = false;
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
    const packets = await encodeSpeechPackets(send, profile);

    await send({
      type: "decode-batch",
      items: Array.from({ length: 10 }, (_, index) => ({
        streamId: 1,
        token: 1,
        sequence: index + 1,
        packet: packets[index],
      })),
    });
    const recoveredMessages = await send({
      type: "decode-batch",
      items: [{ streamId: 1, token: 1, sequence: 12, packet: packets[11] }],
    });
    const recoveredItem = recoveredMessages
      .find(entry => entry.message.type === "decoded-batch")
      .message.items.find(item => item.sequence === 11);
    const recoveredLoss = recoveredMessages
      .find(entry => entry.message.type === "voice-loss")
      .message.items.at(-1);
    assert.equal(recoveredItem.recovered, true);
    assert.equal(recoveredItem.concealed, false);
    assert.deepEqual(recoveredLoss, {
      streamId: 1,
      token: 1,
      lostFrames: 1,
      recoveredFrames: 1,
      concealedFrames: 0,
    });

    await send({
      type: "setResilience",
      resilience: { ...resilience, fecRecovery: false },
    });
    const deepPlc = await workerConcealment(send, packets, 2);
    assert.deepEqual(
      await workerConcealment(send, packets, 3).then(samples => arrayBytes(samples)),
      arrayBytes(deepPlc),
    );
    assert.ok(
      arrayBytes(recoveredItem.samples).compare(arrayBytes(deepPlc)) !== 0,
      "recovered FEC audio must replace Deep PLC output",
    );

    await send({ type: "close" });
    closed = true;
    assert.deepEqual(
      posted.filter(entry => entry.message.type === "error"),
      [],
    );
  } finally {
    if (!closed) await send({ type: "close" }).catch(() => {});
    delete globalThis.self;
  }
});
