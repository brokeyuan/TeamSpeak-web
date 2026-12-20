import { sessionKindForKey } from "./chat-sessions.js";

export const CHAT_HISTORY_SCHEMA_VERSION = 1;
export const CHAT_HISTORY_STORAGE_PREFIX = "tsweb_chat_history_v1";
export const CHAT_HISTORY_MAX_SESSIONS = 50;
export const CHAT_HISTORY_MAX_MESSAGES = 2_000;
export const CHAT_HISTORY_MAX_BYTES = 2 * 1024 * 1024;

function cleanString(value, limit = 4_096) {
  return String(value ?? "").slice(0, limit);
}

function finiteTime(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function validSessionKind(key) {
  try {
    sessionKindForKey(key);
    return true;
  } catch {
    return false;
  }
}

export function chatHistoryScope({ serverUid = "", selfUid = "" } = {}) {
  const server = cleanString(serverUid, 256).trim();
  const identity = cleanString(selfUid, 256).trim();
  if (!server || !identity) return null;
  return Object.freeze({ serverUid: server, selfUid: identity });
}

export function chatHistoryStorageKey(scope) {
  if (!scope?.serverUid || !scope?.selfUid) {
    throw new TypeError("Chat history requires both a server UID and a self UID");
  }
  return `${CHAT_HISTORY_STORAGE_PREFIX}:${encodeURIComponent(scope.serverUid)}:${encodeURIComponent(scope.selfUid)}`;
}

function sameScope(left, right) {
  return Boolean(
    left
    && right
    && left.serverUid === right.serverUid
    && left.selfUid === right.selfUid
  );
}

function uniqueLegacyScopes(serverScopes, selfUid, activeScope) {
  const scopes = [];
  for (const serverScope of Array.isArray(serverScopes) ? serverScopes : []) {
    const scope = chatHistoryScope({ serverUid: serverScope, selfUid });
    if (!scope || sameScope(scope, activeScope)) continue;
    if (scopes.some(existing => sameScope(existing, scope))) continue;
    scopes.push(scope);
  }
  return scopes;
}

export function planChatHistoryMigration(storage, activeScope, legacyServerScopes) {
  const candidateScopes = uniqueLegacyScopes(
    legacyServerScopes,
    activeScope?.selfUid,
    activeScope,
  );
  const sessions = [];
  const migratedServerScopes = [];
  for (const candidateScope of candidateScopes) {
    const legacySessions = readChatHistory(storage, candidateScope);
    if (legacySessions.length === 0) continue;
    sessions.push(...legacySessions);
    migratedServerScopes.push(candidateScope.serverUid);
  }
  return { sessions, migratedServerScopes };
}

export function removeMigratedChatHistory(storage, activeScope, legacyServerScopes) {
  const removed = [];
  const remaining = [];
  const scopes = uniqueLegacyScopes(
    legacyServerScopes,
    activeScope?.selfUid,
    activeScope,
  );
  for (const scope of scopes) {
    if (removeChatHistory(storage, scope)) removed.push(scope.serverUid);
    else remaining.push(scope.serverUid);
  }
  return { removed, remaining };
}

function sanitizeMessage(message, sessionKey) {
  const messageId = cleanString(message?.messageId ?? message?.eventId ?? message?.id, 256);
  if (!messageId) return null;
  const result = {
    messageId,
    key: sessionKey,
    own: Boolean(message?.own),
    at: finiteTime(message?.at),
  };
  const fields = [
    ["invokerID", message?.invokerID, 128],
    ["invokerUID", message?.invokerUID, 256],
    ["invokerName", message?.invokerName, 512],
    ["targetID", message?.targetID, 128],
    ["message", message?.message, 100_000],
    ["eventType", message?.eventType, 64],
  ];
  for (const [key, value, limit] of fields) {
    if (value === null || value === undefined || value === "") continue;
    result[key] = cleanString(value, limit);
  }
  if (Number.isFinite(Number(message?.targetMode))) {
    result.targetMode = Number(message.targetMode);
  }
  return result;
}

function sanitizeSession(session) {
  const key = cleanString(session?.key, 512);
  if (!key || !validSessionKind(key)) return null;
  const messages = [];
  for (const message of Array.isArray(session?.messages) ? session.messages : []) {
    const sanitized = sanitizeMessage(message, key);
    if (sanitized) messages.push(sanitized);
  }
  messages.sort((left, right) => {
    const timeDifference = (left.at ?? 0) - (right.at ?? 0);
    if (timeDifference) return timeDifference;
    return left.messageId.localeCompare(right.messageId);
  });
  return {
    key,
    kind: sessionKindForKey(key),
    title: cleanString(session?.title, 512),
    channelId: cleanString(session?.channelId, 128),
    peerUid: cleanString(session?.peerUid, 256),
    peerClid: cleanString(session?.peerClid, 128),
    messages,
    draft: cleanString(session?.draft, 100_000),
    unread: Math.max(0, Math.trunc(Number(session?.unread) || 0)),
    opened: session?.opened !== false,
    lastRead: finiteTime(session?.lastRead),
    lastActivityAt: finiteTime(session?.lastActivityAt),
  };
}

function snapshotBytes(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

function removeOldestMessage(sessions) {
  let selected = null;
  let selectedIndex = -1;
  for (const session of sessions) {
    for (let index = 0; index < session.messages.length; index += 1) {
      const message = session.messages[index];
      if (!selected || (message.at ?? 0) < (selected.at ?? 0)) {
        selected = message;
        selectedIndex = index;
      }
    }
  }
  if (!selected) return false;
  for (const session of sessions) {
    const index = session.messages.indexOf(selected);
    if (index !== -1) {
      session.messages.splice(index, 1);
      return true;
    }
  }
  return selectedIndex >= 0;
}

function trimDraftToByteLimit(session, snapshot, maxBytes) {
  const original = session.draft;
  let low = 0;
  let high = original.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    session.draft = draftPrefixAtCodePointBoundary(original, middle);
    if (snapshotBytes(snapshot) <= maxBytes) low = middle;
    else high = middle - 1;
  }
  session.draft = draftPrefixAtCodePointBoundary(original, low);
}

function draftPrefixAtCodePointBoundary(value, length) {
  let end = Math.max(0, Math.min(value.length, length));
  if (
    end > 0
    && end < value.length
    && value.charCodeAt(end - 1) >= 0xD800
    && value.charCodeAt(end - 1) <= 0xDBFF
    && value.charCodeAt(end) >= 0xDC00
    && value.charCodeAt(end) <= 0xDFFF
  ) {
    end -= 1;
  }
  return value.slice(0, end);
}

export function buildChatHistorySnapshot(sessions, options = {}) {
  const maxSessions = Number.isInteger(options.maxSessions) && options.maxSessions > 0
    ? options.maxSessions
    : CHAT_HISTORY_MAX_SESSIONS;
  const maxMessages = Number.isInteger(options.maxMessages) && options.maxMessages > 0
    ? options.maxMessages
    : CHAT_HISTORY_MAX_MESSAGES;
  const maxBytes = Number.isInteger(options.maxBytes) && options.maxBytes > 0
    ? options.maxBytes
    : CHAT_HISTORY_MAX_BYTES;
  const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const emptySnapshot = {
    schemaVersion: CHAT_HISTORY_SCHEMA_VERSION,
    savedAt: now,
    sessions: [],
  };
  const minimumBytes = snapshotBytes(emptySnapshot);
  if (maxBytes < minimumBytes) {
    throw new RangeError(
      `maxBytes must be at least ${minimumBytes} for the current snapshot timestamp`,
    );
  }

  const sanitized = (Array.isArray(sessions) ? sessions : [])
    .map(sanitizeSession)
    .filter(session => session && (session.messages.length > 0 || session.draft))
    .sort((left, right) => (right.lastActivityAt ?? 0) - (left.lastActivityAt ?? 0))
    .slice(0, maxSessions);

  let remaining = maxMessages;
  for (const session of sanitized) {
    if (remaining <= 0) {
      session.messages = [];
      continue;
    }
    session.messages = session.messages.slice(-remaining);
    remaining -= session.messages.length;
  }
  const retainedSessions = sanitized.filter(session => session.messages.length > 0 || session.draft);
  const snapshot = { ...emptySnapshot, sessions: retainedSessions };

  while (snapshotBytes(snapshot) > maxBytes && removeOldestMessage(snapshot.sessions)) {
    snapshot.sessions = snapshot.sessions.filter(session => session.messages.length > 0 || session.draft);
  }
  while (snapshotBytes(snapshot) > maxBytes && snapshot.sessions.length > 1) {
    snapshot.sessions.pop();
  }
  for (let index = snapshot.sessions.length - 1; index >= 0; index -= 1) {
    if (snapshotBytes(snapshot) <= maxBytes) break;
    const session = snapshot.sessions[index];
    if (session?.draft) trimDraftToByteLimit(session, snapshot, maxBytes);
  }
  snapshot.sessions = snapshot.sessions.filter(
    session => session.messages.length > 0 || session.draft,
  );
  return snapshot;
}

export function readChatHistory(storage, scope, options = {}) {
  if (!storage || !scope?.serverUid || !scope?.selfUid) return [];
  try {
    const parsed = JSON.parse(storage.getItem(chatHistoryStorageKey(scope)) || "null");
    if (
      parsed?.schemaVersion !== CHAT_HISTORY_SCHEMA_VERSION
      || !Array.isArray(parsed.sessions)
    ) return [];
    const snapshot = buildChatHistorySnapshot(parsed.sessions, options);
    return snapshot.sessions;
  } catch {
    return [];
  }
}

export function writeChatHistory(storage, scope, sessions, options = {}) {
  if (!storage || !scope?.serverUid || !scope?.selfUid) return false;
  try {
    const snapshot = buildChatHistorySnapshot(sessions, options);
    storage.setItem(chatHistoryStorageKey(scope), JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function removeChatHistory(storage, scope) {
  if (!storage || !scope?.serverUid || !scope?.selfUid) return false;
  try {
    storage.removeItem(chatHistoryStorageKey(scope));
    return true;
  } catch {
    return false;
  }
}
