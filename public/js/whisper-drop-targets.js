export const WHISPER_DROP_CHANNEL_IDS = "x-ts-channel-id";
export const WHISPER_DROP_CLIENT_IDS = "x-ts-client-id";

function createTargetId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `whisper-target-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function readValue(dataTransfer, dragType, property) {
  if (typeof dataTransfer?.getData === "function") {
    return dataTransfer.getData(dragType);
  }
  return dataTransfer?.[property];
}

function splitIds(value) {
  return typeof value === "string"
    ? value.split(",").map(item => item.trim()).filter(Boolean)
    : [];
}

function cleanText(value, fallback = "") {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : fallback;
}

function channelPath(channel) {
  for (const value of [channel?.path, channel?.fullPath, channel?.subChannelUrl]) {
    if (typeof value === "string") return value;
  }
  return "";
}

function channelId(channel, draggedId) {
  const value = channel?.id ?? channel?.cid ?? draggedId;
  const normalized = String(value ?? "");
  return /^[1-9]\d{0,19}$/.test(normalized) ? normalized : "";
}

function clientUid(client) {
  return cleanText(
    client?.uid ?? client?.uniqueIdentifier ?? client?.clientUniqueIdentifier,
  );
}

function targetId(idFactory) {
  const value = String(idFactory?.() ?? "");
  if (value) return value;
  return createTargetId();
}

function existingKeys(existingTargets) {
  const paths = new Set();
  const uids = new Set();
  for (const target of Array.isArray(existingTargets) ? existingTargets : []) {
    if (target?.kind === "channel") paths.add(cleanText(target.path));
    if (target?.kind === "client") uids.add(cleanText(target.uid));
  }
  return { paths, uids };
}

/**
 * Convert TeamSpeak's native x-ts-channel-id/x-ts-client-id drag payload into
 * target records accepted by WhisperListStore. Channels are processed before
 * clients, matching the native Whispers drop handler.
 */
export function readWhisperDropTargets(dataTransfer, {
  resolveChannel,
  resolveClient,
  existingTargets = [],
  serverUid = "",
  idFactory = createTargetId,
} = {}) {
  if (typeof resolveChannel !== "function") {
    throw new TypeError("resolveChannel must be a function");
  }
  if (typeof resolveClient !== "function") {
    throw new TypeError("resolveClient must be a function");
  }

  const targets = [];
  const channelPathErrors = [];
  const seen = existingKeys(existingTargets);
  const draggedChannelIds = splitIds(
    readValue(dataTransfer, WHISPER_DROP_CHANNEL_IDS, "channelIds"),
  );
  const draggedClientIds = splitIds(
    readValue(dataTransfer, WHISPER_DROP_CLIENT_IDS, "clientIds"),
  );

  for (const draggedId of draggedChannelIds) {
    if (draggedId === "NaN") continue;
    const channel = resolveChannel(draggedId);
    if (!channel) continue;

    const path = channelPath(channel);
    const pathKey = path || channelId(channel, draggedId);
    if (!pathKey || seen.paths.has(pathKey)) continue;
    seen.paths.add(pathKey);

    const displayName = cleanText(
      channel.displayName ?? channel.name,
      path || channelId(channel, draggedId),
    );
    const hasSlashInPath = channel.hasSlashInPath === true || displayName.includes("/");
    if (hasSlashInPath) {
      channelPathErrors.push({
        channelId: channelId(channel, draggedId),
        displayName,
      });
      continue;
    }

    const normalizedChannelId = channelId(channel, draggedId);
    if (!normalizedChannelId) continue;
    targets.push({
      id: targetId(idFactory),
      kind: "channel",
      channelId: normalizedChannelId,
      name: displayName,
      path,
      serverUid: cleanText(channel.serverUid, cleanText(serverUid)),
    });
  }

  for (const draggedId of draggedClientIds) {
    const numericId = Number.parseInt(draggedId, 10);
    if (Number.isNaN(numericId)) continue;
    const client = resolveClient(numericId);
    if (!client) continue;

    const uid = clientUid(client);
    if (!uid || seen.uids.has(uid)) continue;
    seen.uids.add(uid);
    targets.push({
      id: targetId(idFactory),
      kind: "client",
      uid,
      name: cleanText(client.nickname ?? client.name, uid),
      serverUid: cleanText(client.serverUid, cleanText(serverUid)),
    });
  }

  return { targets, channelPathErrors };
}
