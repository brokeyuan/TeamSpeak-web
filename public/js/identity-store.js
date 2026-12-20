export const IDENTITY_STORE_KEY = "tsweb_identity_store_v1";
export const LEGACY_IDENTITY_STORAGE_KEY = "tsweb_identity";
export const IDENTITY_STORE_VERSION = 1;
export const MAX_IDENTITIES = 128;
export const MAX_IDENTITY_NAME_LENGTH = 80;
export const MAX_IDENTITY_NICKNAME_LENGTH = 30;

function safeText(value, maxLength) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLength)
    : "";
}

function safeIdentity(value) {
  return typeof value === "string" ? value.trim() : "";
}

function safeLevel(value) {
  const level = Number(value);
  return Number.isSafeInteger(level) && level >= 0 && level <= 100 ? level : 0;
}

function storageHash(value) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

function randomUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function identityRecordUuid(identity, fallback = randomUuid()) {
  const normalized = safeIdentity(identity);
  return normalized ? `identity-${storageHash(normalized)}` : fallback;
}

export function normalizeIdentityRecord(value, index = 0) {
  if (!value || typeof value !== "object") return null;
  const identity = safeIdentity(value.identity);
  if (!identity) return null;
  const uuid = safeText(value.uuid, 96) || identityRecordUuid(identity);
  return {
    uuid,
    identity,
    uid: safeText(value.uid, 256),
    quality: safeLevel(value.quality),
    name: safeText(value.name, MAX_IDENTITY_NAME_LENGTH),
    nickname: safeText(value.nickname, MAX_IDENTITY_NICKNAME_LENGTH),
    phoneticNickname: safeText(
      value.phoneticNickname ?? value.phonetic_nickname,
      MAX_IDENTITY_NICKNAME_LENGTH,
    ),
    hasCustomNickname: value.hasCustomNickname === true ||
      value.has_custom_nickname === true,
    isDefault: value.isDefault === true || value.is_default === true,
  };
}

function uniqueIdentities(records) {
  const byUuid = new Map();
  for (const record of records) {
    if (!record) continue;
    const existing = byUuid.get(record.uuid);
    if (!existing) {
      byUuid.set(record.uuid, record);
      continue;
    }
    byUuid.set(record.uuid, {
      ...existing,
      ...record,
      quality: Math.max(existing.quality, record.quality),
      isDefault: existing.isDefault || record.isDefault,
    });
  }
  return [...byUuid.values()].slice(0, MAX_IDENTITIES);
}

function ensureDefault(identities, activeUuid = "") {
  if (identities.length === 0) return { identities: [], activeUuid: "" };
  const defaults = identities.filter(record => record.isDefault);
  const selected = identities.find(record => record.uuid === activeUuid) ||
    defaults[0] ||
    identities[0];
  const defaultRecord = defaults[0] || selected;
  return {
    identities: identities.map(record => ({
      ...record,
      isDefault: record.uuid === defaultRecord.uuid,
    })),
    activeUuid: selected.uuid,
  };
}

export function emptyIdentityStore() {
  return { version: IDENTITY_STORE_VERSION, activeUuid: "", identities: [] };
}

export function parseIdentityStore(raw, legacyIdentity = "") {
  let parsed = null;
  if (typeof raw === "string" && raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  const records = Array.isArray(parsed?.identities)
    ? parsed.identities.map(normalizeIdentityRecord).filter(Boolean)
    : [];
  const legacy = safeIdentity(legacyIdentity);
  if (legacy && !records.some(record => record.identity === legacy)) {
    records.push(normalizeIdentityRecord({
      identity: legacy,
      uuid: identityRecordUuid(legacy),
    }));
  }
  const normalized = ensureDefault(
    uniqueIdentities(records),
    safeText(parsed?.activeUuid, 96),
  );
  return {
    version: IDENTITY_STORE_VERSION,
    activeUuid: normalized.activeUuid,
    identities: normalized.identities,
  };
}

export function serializeIdentityStore(store) {
  const normalized = parseIdentityStore(JSON.stringify(store));
  return JSON.stringify(normalized);
}

export function readIdentityStore(storage = globalThis.localStorage) {
  if (!storage) return emptyIdentityStore();
  try {
    return parseIdentityStore(
      storage.getItem(IDENTITY_STORE_KEY),
      storage.getItem(LEGACY_IDENTITY_STORAGE_KEY) || "",
    );
  } catch {
    return emptyIdentityStore();
  }
}

export function writeIdentityStore(storage = globalThis.localStorage, store) {
  if (!storage) return null;
  const normalized = parseIdentityStore(JSON.stringify(store));
  storage.setItem(IDENTITY_STORE_KEY, JSON.stringify(normalized));
  const active = activeIdentity(normalized);
  if (active?.identity) storage.setItem(LEGACY_IDENTITY_STORAGE_KEY, active.identity);
  return normalized;
}

export function activeIdentity(store) {
  if (!store || !Array.isArray(store.identities)) return null;
  return store.identities.find(record => record.uuid === store.activeUuid) ||
    store.identities.find(record => record.isDefault) ||
    store.identities[0] ||
    null;
}

export function identityDisplayName(record, index = 0, untitledLabel = "Identity") {
  return record?.name || record?.nickname || `${untitledLabel} ${index + 1}`;
}

export function upsertIdentity(store, record, { select = false } = {}) {
  const normalizedRecord = normalizeIdentityRecord({
    ...record,
    isDefault: record?.isDefault,
  });
  if (!normalizedRecord) return parseIdentityStore(JSON.stringify(store));
  const current = parseIdentityStore(JSON.stringify(store));
  const existingIndex = current.identities.findIndex(item =>
    item.uuid === normalizedRecord.uuid ||
    item.identity === normalizedRecord.identity
  );
  const identities = current.identities.slice();
  if (existingIndex >= 0) {
    identities[existingIndex] = {
      ...identities[existingIndex],
      ...normalizedRecord,
      isDefault: identities[existingIndex].isDefault || normalizedRecord.isDefault,
      uuid: identities[existingIndex].uuid,
    };
  } else {
    identities.push(normalizedRecord);
  }
  return parseIdentityStore(JSON.stringify({
    version: IDENTITY_STORE_VERSION,
    activeUuid: select
      ? identities[existingIndex >= 0 ? existingIndex : identities.length - 1].uuid
      : current.activeUuid,
    identities,
  }));
}

export function selectIdentity(store, uuid) {
  const current = parseIdentityStore(JSON.stringify(store));
  if (!current.identities.some(record => record.uuid === uuid)) return current;
  return { ...current, activeUuid: uuid };
}

export function updateIdentity(store, uuid, changes) {
  const current = parseIdentityStore(JSON.stringify(store));
  if (!current.identities.some(record => record.uuid === uuid)) return current;
  return parseIdentityStore(JSON.stringify({
    ...current,
    identities: current.identities.map(record =>
      record.uuid === uuid
        ? normalizeIdentityRecord({ ...record, ...changes, uuid: record.uuid })
        : record
    ),
  }));
}

export function setDefaultIdentity(store, uuid) {
  const current = parseIdentityStore(JSON.stringify(store));
  if (!current.identities.some(record => record.uuid === uuid)) return current;
  return parseIdentityStore(JSON.stringify({
    ...current,
    identities: current.identities.map(record => ({
      ...record,
      isDefault: record.uuid === uuid,
    })),
  }));
}

export function removeIdentity(store, uuid) {
  const current = parseIdentityStore(JSON.stringify(store));
  if (current.identities.length <= 1) return current;
  const removed = current.identities.find(record => record.uuid === uuid);
  if (!removed) return current;
  const identities = current.identities.filter(record => record.uuid !== uuid);
  if (removed.isDefault && identities.length > 0) identities[0].isDefault = true;
  return parseIdentityStore(JSON.stringify({
    version: IDENTITY_STORE_VERSION,
    activeUuid: current.activeUuid === uuid
      ? (identities.find(record => record.isDefault) || identities[0]).uuid
      : current.activeUuid,
    identities,
  }));
}

export function sortIdentitiesForPicker(store, untitledLabel = "Identity") {
  const current = parseIdentityStore(JSON.stringify(store));
  const active = activeIdentity(current);
  return current.identities
    .slice()
    .sort((left, right) => {
      const leftName = identityDisplayName(
        left,
        current.identities.indexOf(left),
        untitledLabel,
      );
      const rightName = identityDisplayName(
        right,
        current.identities.indexOf(right),
        untitledLabel,
      );
      return leftName < rightName ? -1 : leftName > rightName ? 1 : 0;
    })
    .sort((left, right) => Number(right.uuid === active?.uuid) - Number(left.uuid === active?.uuid));
}
