import type { Client } from "@honeybbq/teamspeak-client";
import { PacketFlags, PacketType } from "@honeybbq/teamspeak-client/transport";
import type { WhisperGroupKind, WhisperGroupRange, WhisperGroupTarget } from "./protocol.js";

const MAX_CLIENT_TARGETS = 32;
const MAX_CHANNEL_TARGETS = 255;
const MAX_UDP_PACKET_SIZE = 500;
const WHISPER_PACKET_OVERHEAD = 13;
const DIRECT_WHISPER_HEADER_SIZE = 5;
const GROUP_WHISPER_HEADER_SIZE = 13;
const VOICE_WHISPER_PACKET_TYPE = 0x0f;
const DIRECT_PACKET_FLAGS = 0;

const GROUP_TYPE_CODES: Readonly<Record<WhisperGroupKind, number>> = {
  serverGroup: 0,
  channelGroup: 1,
  channelCommander: 2,
  allClients: 3,
};

const GROUP_RANGE_CODES: Readonly<Record<WhisperGroupRange, number>> = {
  allChannels: 0,
  currentChannel: 1,
  parentChannel: 2,
  allParentChannels: 3,
  channelFamily: 4,
  parentChannelFamily: 5,
  subChannels: 6,
};

export type WhisperReceiveMode = 0 | 1 | 2 | 3;

/**
 * The native settings map invalid modes to DenyAll. Callers that distinguish a
 * missing setting from an invalid one supply the setup fallback explicitly.
 */
export function normalizeWhisperReceiveMode(
  value: unknown,
  fallback: WhisperReceiveMode = 1,
): WhisperReceiveMode {
  if (value === undefined || value === null || value === "") return fallback;
  const mode = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim() !== ""
      ? Number(value)
      : Number.NaN;
  return mode === 0 || mode === 1 || mode === 2 || mode === 3 ? mode : 1;
}

/**
 * Contacts are supplied by the caller. The account integration is optional, so
 * unknown sender identities are treated as non-contacts.
 */
export function shouldReceiveWhisper(
  mode: WhisperReceiveMode,
  isContact = false,
): boolean {
  switch (mode) {
    case 0:
      return true;
    case 1:
      return false;
    case 2:
      return !isContact;
    case 3:
      return isContact;
  }
}

const voicePacketIds = new WeakMap<Client, number>();

function isKnownLabel<T extends string>(labels: Readonly<Record<T, number>>, value: unknown): value is T {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(labels, value);
}

/** Validate and normalize the labeled group target accepted over the WSS API. */
export function validateWhisperGroupTarget(value: unknown): WhisperGroupTarget {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("Whisper group target must be an object");
  }
  const group = value as { kind?: unknown; targetId?: unknown; range?: unknown };
  if (!isKnownLabel(GROUP_TYPE_CODES, group.kind)) throw new RangeError("Whisper group kind is invalid");
  if (!isKnownLabel(GROUP_RANGE_CODES, group.range)) throw new RangeError("Whisper group range is invalid");

  const kind = group.kind;
  const range = group.range;
  if (kind === "serverGroup" || kind === "channelGroup") {
    if (typeof group.targetId !== "string" || !/^[1-9]\d{0,19}$/.test(group.targetId)) {
      throw new RangeError("Whisper group targetId must be a positive unsigned 64-bit decimal string");
    }
    const targetId = BigInt(group.targetId);
    if (targetId > 0xffffffffffffffffn) {
      throw new RangeError("Whisper group targetId must be a positive unsigned 64-bit decimal string");
    }
    return { kind, targetId: targetId.toString(), range };
  }
  if (group.targetId !== undefined) {
    throw new RangeError("Whisper group targetId must be omitted for channelCommander and allClients");
  }
  return { kind, range };
}

function nextVoicePacketId(client: Client): number {
  const voicePacketId = voicePacketIds.get(client) ?? 0;
  voicePacketIds.set(client, (voicePacketId + 1) & 0xffff);
  return voicePacketId;
}

/**
 * Send one encoded frame to direct clients/channels and/or a TeamSpeak group.
 * Direct targets use the original VoiceWhisper format with NewProtocol clear.
 * Group targets use the NewProtocol format from the TS3 voice protocol. An
 * empty frame is a valid end-of-speech marker.
 */
export function sendWhisperVoice(
  client: Client,
  opus: Uint8Array,
  codec: number,
  channelIds: bigint[],
  clientIds: number[],
  group?: WhisperGroupTarget,
): void {
  if (!client || client.status !== 2) throw new Error("Not connected to a TeamSpeak server");
  if (!(opus instanceof Uint8Array)) throw new TypeError("Whisper audio must be a Uint8Array");
  if (codec !== 4 && codec !== 5) throw new RangeError("Whisper codec must be Opus voice (4) or Opus music (5)");
  if (!Array.isArray(channelIds) || !Array.isArray(clientIds)) throw new TypeError("Whisper targets must be arrays");
  if (channelIds.length > MAX_CHANNEL_TARGETS) throw new RangeError(`A whisper supports at most ${MAX_CHANNEL_TARGETS} channels`);
  if (clientIds.length > MAX_CLIENT_TARGETS) throw new RangeError(`A whisper supports at most ${MAX_CLIENT_TARGETS} clients`);
  const directTargetCount = channelIds.length + clientIds.length;
  if (directTargetCount === 0 && group === undefined) throw new RangeError("A whisper needs at least one receiver");

  const uniqueChannels = new Set<string>();
  for (const channelId of channelIds) {
    if (typeof channelId !== "bigint" || channelId <= 0n || channelId > 0xffffffffffffffffn) {
      throw new RangeError("Whisper channel IDs must be non-zero unsigned 64-bit integers");
    }
    if (uniqueChannels.has(channelId.toString())) throw new RangeError("Whisper channel IDs must be unique");
    uniqueChannels.add(channelId.toString());
  }

  const uniqueClients = new Set<number>();
  for (const clientId of clientIds) {
    if (!Number.isSafeInteger(clientId) || clientId <= 0 || clientId > 0xffff) {
      throw new RangeError("Whisper client IDs must be non-zero unsigned 16-bit integers");
    }
    if (uniqueClients.has(clientId)) throw new RangeError("Whisper client IDs must be unique");
    uniqueClients.add(clientId);
  }

  const groupTarget = group === undefined ? undefined : validateWhisperGroupTarget(group);
  const directTargetBytes = channelIds.length * 8 + clientIds.length * 2;
  const directPacketSize = WHISPER_PACKET_OVERHEAD + DIRECT_WHISPER_HEADER_SIZE + directTargetBytes + opus.length;
  const groupPacketSize = WHISPER_PACKET_OVERHEAD + GROUP_WHISPER_HEADER_SIZE + opus.length;
  if (directTargetCount > 0 && directPacketSize > MAX_UDP_PACKET_SIZE) {
    throw new RangeError(`Whisper packet would be ${directPacketSize} bytes; TeamSpeak accepts at most ${MAX_UDP_PACKET_SIZE}`);
  }
  if (groupTarget && groupPacketSize > MAX_UDP_PACKET_SIZE) {
    throw new RangeError(`Whisper packet would be ${groupPacketSize} bytes; TeamSpeak accepts at most ${MAX_UDP_PACKET_SIZE}`);
  }

  if (directTargetCount > 0) {
    const directData = new Uint8Array(DIRECT_WHISPER_HEADER_SIZE + directTargetBytes + opus.length);
    const view = new DataView(directData.buffer);
    view.setUint16(0, nextVoicePacketId(client), false);
    directData[2] = codec;
    directData[3] = channelIds.length;
    directData[4] = clientIds.length;

    let offset = DIRECT_WHISPER_HEADER_SIZE;
    for (const channelId of channelIds) {
      view.setBigUint64(offset, channelId, false);
      offset += 8;
    }
    for (const clientId of clientIds) {
      view.setUint16(offset, clientId, false);
      offset += 2;
    }
    directData.set(opus, offset);
    client.handler.sendPacket(PacketType.VoiceWhisper, directData, DIRECT_PACKET_FLAGS);
  }

  if (groupTarget) {
    const groupData = new Uint8Array(GROUP_WHISPER_HEADER_SIZE + opus.length);
    const view = new DataView(groupData.buffer);
    view.setUint16(0, nextVoicePacketId(client), false);
    groupData[2] = codec;
    groupData[3] = GROUP_TYPE_CODES[groupTarget.kind];
    groupData[4] = GROUP_RANGE_CODES[groupTarget.range];
    view.setBigUint64(5, groupTarget.targetId === undefined ? 0n : BigInt(groupTarget.targetId), false);
    groupData.set(opus, GROUP_WHISPER_HEADER_SIZE);
    client.handler.sendPacket(PacketType.VoiceWhisper, groupData, PacketFlags.NewProtocol);
  }
}

export type WhisperReceiverCallback = (
  clientId: number,
  codec: number,
  opus: Uint8Array,
  sequence: number,
) => void;

export interface InboundVoicePacket {
  sequence: number;
  clientId: number;
  codec: number;
  opus: Uint8Array;
  kind: "voice" | "whisper";
}

export type VoicePacketObserver = (packet: InboundVoicePacket) => void;

function parseInboundVoicePacket(data: Uint8Array): Omit<InboundVoicePacket, "kind"> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return {
    sequence: view.getUint16(0, false),
    clientId: view.getUint16(2, false),
    codec: data[4]!,
    opus: data.slice(5),
  };
}

/**
 * Observe incoming VoiceWhisper packets. The installed 0.2 client reports normal
 * and whispered voice through the same event, so this intercepts whispers before
 * the SDK's voiceData dispatch. That keeps the normal relay from receiving the
 * same whisper a second time. An optional observer also sees ordinary Voice
 * packets before they reach the SDK, so the bridge can derive talk state from
 * both packet types.
 */
export function attachWhisperReceiver(
  client: Client,
  callback: WhisperReceiverCallback,
  observer?: VoicePacketObserver,
): () => void {
  const handler = client.handler;
  const previous = handler.onPacket;
  const receiver = (packet: Parameters<NonNullable<typeof handler.onPacket>>[0]) => {
    const packetType = packet.typeFlagged & VOICE_WHISPER_PACKET_TYPE;
    if (packetType === PacketType.VoiceWhisper) {
      if (packet.data.length < 5) return;
      const parsed = parseInboundVoicePacket(packet.data);
      observer?.({ ...parsed, kind: "whisper" });
      callback(parsed.clientId, parsed.codec, parsed.opus, parsed.sequence);
      return;
    }
    if (packetType === PacketType.Voice && packet.data.length >= 5) {
      observer?.({ ...parseInboundVoicePacket(packet.data), kind: "voice" });
    }
    previous?.(packet);
  };

  handler.onPacket = receiver;
  return () => {
    if (handler.onPacket === receiver) handler.onPacket = previous;
  };
}
