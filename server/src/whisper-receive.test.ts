import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import { PacketFlags, PacketType } from "@honeybbq/teamspeak-client/transport";
import { Session } from "./session.js";
import {
  attachWhisperReceiver,
  normalizeWhisperReceiveMode,
  shouldReceiveWhisper,
} from "./whisper-voice.js";

function inboundVoiceWhisper(
  clientId: number,
  codec: number,
  opus: number[],
  flags = 0,
): Packet {
  const data = new Uint8Array(5 + opus.length);
  const view = new DataView(data.buffer);
  view.setUint16(0, 17, false);
  view.setUint16(2, clientId, false);
  data[4] = codec;
  data.set(opus, 5);
  return {
    id: 17,
    clientID: 0,
    generationID: 0,
    receivedAt: 0,
    typeFlagged: PacketType.VoiceWhisper | flags,
    data,
  };
}

test("normalizes the native whisper receive modes and resets unknown values", () => {
  assert.equal(normalizeWhisperReceiveMode(undefined, 0), 0);
  assert.equal(normalizeWhisperReceiveMode(0, 1), 0);
  assert.equal(normalizeWhisperReceiveMode("1", 0), 1);
  assert.equal(normalizeWhisperReceiveMode(2, 0), 2);
  assert.equal(normalizeWhisperReceiveMode("2", 0), 2);
  assert.equal(normalizeWhisperReceiveMode(3, 1), 3);
  assert.equal(normalizeWhisperReceiveMode("invalid", 0), 1);
});

test("applies allow, deny and both contact receive semantics", () => {
  assert.equal(shouldReceiveWhisper(0), true);
  assert.equal(shouldReceiveWhisper(1), false);
  assert.equal(shouldReceiveWhisper(2), true);
  assert.equal(shouldReceiveWhisper(2, true), false);
  assert.equal(shouldReceiveWhisper(3), false);
  assert.equal(shouldReceiveWhisper(3, true), true);
});

test("intercepts only VoiceWhisper packets and leaves normal voice to the SDK", () => {
  const forwarded: Packet[] = [];
  const received: {
    clientId: number;
    codec: number;
    opus: number[];
    sequence: number;
  }[] = [];
  const fake = {
    handler: {
      onPacket(packet: Packet) {
        forwarded.push(packet);
      },
    },
  } as unknown as Client;

  const detach = attachWhisperReceiver(fake, (clientId, codec, opus, sequence) => {
    received.push({ clientId, codec, opus: [...opus], sequence });
  });
  const normal = {
    typeFlagged: PacketType.Voice,
    data: Uint8Array.of(1, 2, 3),
  } as Packet;
  const whisper = {
    typeFlagged: PacketType.VoiceWhisper,
    data: Uint8Array.of(0, 9, 0, 42, 4, 8, 7),
  } as Packet;

  fake.handler.onPacket?.(normal);
  fake.handler.onPacket?.(whisper);

  assert.deepEqual(forwarded, [normal]);
  assert.deepEqual(received, [{
    clientId: 42,
    codec: 4,
    opus: [8, 7],
    sequence: 9,
  }]);

  detach();
  fake.handler.onPacket?.(whisper);
  assert.deepEqual(forwarded, [normal, whisper]);
});

test("observes voice sequence metadata without swallowing normal Voice packets", () => {
  const forwarded: Packet[] = [];
  const observed: Array<{
    kind: "voice" | "whisper";
    clientId: number;
    codec: number;
    opus: number[];
    sequence: number;
  }> = [];
  const fake = {
    handler: {
      onPacket(packet: Packet) {
        forwarded.push(packet);
      },
    },
  } as unknown as Client;

  const detach = attachWhisperReceiver(fake, () => {}, packet => {
    observed.push({
      kind: packet.kind,
      clientId: packet.clientId,
      codec: packet.codec,
      opus: [...packet.opus],
      sequence: packet.sequence,
    });
  });
  const normal = {
    ...inboundVoiceWhisper(42, 4, [8, 7]),
    typeFlagged: PacketType.Voice,
  };
  const whisper = inboundVoiceWhisper(43, 5, [5, 6]);

  fake.handler.onPacket?.(normal);
  fake.handler.onPacket?.(whisper);

  assert.deepEqual(forwarded, [normal]);
  assert.deepEqual(observed, [
    { kind: "voice", clientId: 42, codec: 4, opus: [8, 7], sequence: 17 },
    { kind: "whisper", clientId: 43, codec: 5, opus: [5, 6], sequence: 17 },
  ]);
  detach();
});

test("Session forwards direct and NewProtocol-flagged whispers when receive mode is AllowAll", async t => {
  const audio: Uint8Array[] = [];
  const replies: unknown[] = [];
  const session = new Session({
    sendJson(message) {
      replies.push(message);
    },
    sendBinary(data) {
      audio.push(Uint8Array.from(data));
    },
    close() {},
  });
  let connectedClient: Client | undefined;
  t.mock.method(Client.prototype, "connect", async function connect(this: Client) {
    connectedClient = this;
  });
  t.mock.method(Client.prototype, "waitConnected", async function waitConnected() {});

  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Whisper test receiver",
    whisperReceiveMode: 0,
  });

  assert.ok(connectedClient);
  connectedClient.handler.onPacket?.(inboundVoiceWhisper(42, 5, [8, 7, 6]));
  connectedClient.handler.onPacket?.(
    inboundVoiceWhisper(43, 4, [5, 4, 3], PacketFlags.NewProtocol),
  );

  assert.equal(audio.length, 2);
  assert.deepEqual([...audio[0]!], [0x04, 0x00, 42, 5, 8, 7, 6]);
  assert.deepEqual([...audio[1]!], [0x04, 0x00, 43, 4, 5, 4, 3]);
  assert.equal(
    replies.some(message =>
      typeof message === "object" && message !== null && "type" in message &&
      (message as { type?: unknown }).type === "connected"
    ),
    false,
  );
});

test("Session blocks direct and NewProtocol-flagged whispers when receive mode is DenyAll", async t => {
  const audio: Uint8Array[] = [];
  const replies: unknown[] = [];
  const session = new Session({
    sendJson(message) {
      replies.push(message);
    },
    sendBinary(data) {
      audio.push(Uint8Array.from(data));
    },
    close() {},
  });
  let connectedClient: Client | undefined;
  t.mock.method(Client.prototype, "connect", async function connect(this: Client) {
    connectedClient = this;
  });
  t.mock.method(Client.prototype, "waitConnected", async function waitConnected() {});

  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Whisper test receiver",
    whisperReceiveMode: 1,
  });

  assert.ok(connectedClient);
  connectedClient.handler.onPacket?.(inboundVoiceWhisper(42, 5, [8, 7, 6]));
  connectedClient.handler.onPacket?.(
    inboundVoiceWhisper(43, 4, [5, 4, 3], PacketFlags.NewProtocol),
  );

  assert.deepEqual(audio, []);
});

test("Session treats callers as non-contacts for AllowAllExceptContacts", async t => {
  const audio: Uint8Array[] = [];
  const replies: unknown[] = [];
  const session = new Session({
    sendJson(message) {
      replies.push(message);
    },
    sendBinary(data) {
      audio.push(Uint8Array.from(data));
    },
    close() {},
  });
  let connectedClient: Client | undefined;
  t.mock.method(Client.prototype, "connect", async function connect(this: Client) {
    connectedClient = this;
  });
  t.mock.method(Client.prototype, "waitConnected", async function waitConnected() {});

  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Whisper test receiver",
    whisperReceiveMode: 2,
  });

  assert.ok(connectedClient);
  connectedClient.handler.onPacket?.(inboundVoiceWhisper(42, 5, [8, 7, 6]));

  assert.equal(audio.length, 1);
  assert.deepEqual([...audio[0]!], [0x04, 0x00, 42, 5, 8, 7, 6]);
  assert.equal(
    replies.some(message =>
      typeof message === "object" && message !== null && "type" in message &&
      (message as { type?: unknown }).type === "connected"
    ),
    false,
  );
});

test("Session rejects callers when no contact source marks them as contacts", async t => {
  const audio: Uint8Array[] = [];
  const replies: unknown[] = [];
  const session = new Session({
    sendJson(message) {
      replies.push(message);
    },
    sendBinary(data) {
      audio.push(Uint8Array.from(data));
    },
    close() {},
  });
  let connectedClient: Client | undefined;
  t.mock.method(Client.prototype, "connect", async function connect(this: Client) {
    connectedClient = this;
  });
  t.mock.method(Client.prototype, "waitConnected", async function waitConnected() {});

  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Whisper test receiver",
    whisperReceiveMode: 3,
  });

  assert.ok(connectedClient);
  connectedClient.handler.onPacket?.(inboundVoiceWhisper(42, 5, [8, 7, 6]));

  assert.deepEqual(audio, []);
  assert.equal(
    replies.some(message =>
      typeof message === "object" && message !== null && "type" in message &&
      (message as { type?: unknown }).type === "connected"
    ),
    false,
  );
});
