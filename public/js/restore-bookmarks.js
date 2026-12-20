import { validBookmarkAddress } from "./directory-server-bookmarks.js";

const RESTORE_BOOKMARK_KEY = "tsweb_restore_bookmark_v1";
const RESTORE_BOOKMARKS_VERSION = 2;
const MAX_BOOKMARKS = 32;
const MAX_BOOKMARK_ID_LENGTH = 256;
const MAX_ADDRESS_LENGTH = 512;
const MAX_STORAGE_BYTES = 64 * 1024;

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function storageOrNull(storage) {
  try {
    return storage ?? globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function bookmarkId(value) {
  if (
    typeof value !== "string"
    || !value
    || value.length > MAX_BOOKMARK_ID_LENGTH
    || value.trim() !== value
  ) {
    return "";
  }
  return value;
}

function bookmarkAddress(value, normalize) {
  if (typeof value !== "string") return "";
  const address = normalize ? value.trim() : value;
  if (
    !address
    || address.trim() !== address
    || address.length > MAX_ADDRESS_LENGTH
    || !validBookmarkAddress(address)
  ) {
    return "";
  }
  return address;
}

function normalizedRecord(value, preserveMissingActive, normalizeAddress) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const id = bookmarkId(value.bookmarkId);
  const address = bookmarkAddress(value.address, normalizeAddress);
  if (!id || !address) return null;

  if (preserveMissingActive && typeof value.active !== "boolean") {
    return { bookmarkId: id, address };
  }
  return {
    bookmarkId: id,
    address,
    active: value.active === true,
  };
}

function uniqueRecords(values, preserveMissingActive, normalizeAddress) {
  const records = [];
  const byId = new Map();
  for (const value of values) {
    const record = normalizedRecord(
      value,
      preserveMissingActive,
      normalizeAddress,
    );
    if (!record) continue;

    const existing = byId.get(record.bookmarkId);
    if (existing) {
      if (record.active === true) existing.active = true;
      else if (existing.active === undefined && record.active === false) {
        existing.active = false;
      }
      continue;
    }

    byId.set(record.bookmarkId, record);
    records.push(record);
    if (records.length >= MAX_BOOKMARKS) break;
  }
  return records;
}

function utf8Length(value) {
  let length = 0;
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (codePoint <= 0x7f) length += 1;
    else if (codePoint <= 0x7ff) length += 2;
    else if (codePoint <= 0xffff) length += 3;
    else length += 4;
  }
  return length;
}

function serialize(records) {
  if (records.length === 1 && records[0].active === true) {
    return JSON.stringify({
      bookmarkId: records[0].bookmarkId,
      address: records[0].address,
    });
  }
  return JSON.stringify({
    version: RESTORE_BOOKMARKS_VERSION,
    bookmarks: records.map((record) => ({
      bookmarkId: record.bookmarkId,
      address: record.address,
      active: record.active === true,
    })),
  });
}

function fitCapacity(records) {
  const fitted = records.slice(0, MAX_BOOKMARKS);
  let serialized = serialize(fitted);
  while (fitted.length > 0 && utf8Length(serialized) > MAX_STORAGE_BYTES) {
    fitted.pop();
    serialized = serialize(fitted);
  }
  return { records: fitted, serialized };
}

function storedRecords(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return [];
  }
  if (
    value.version === RESTORE_BOOKMARKS_VERSION
    && Array.isArray(value.bookmarks)
  ) {
    return value.bookmarks;
  }
  if (
    Object.hasOwn(value, "bookmarkId")
    && Object.hasOwn(value, "address")
  ) {
    return [value];
  }
  return [];
}

function readStoredValue(storage) {
  const api = storageOrNull(storage);
  if (!api || typeof api.getItem !== "function") return null;
  try {
    const raw = api.getItem(RESTORE_BOOKMARK_KEY);
    if (typeof raw !== "string" || !raw) return null;
    if (raw.length > MAX_STORAGE_BYTES || utf8Length(raw) > MAX_STORAGE_BYTES) {
      return null;
    }
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveOpenBookmarks(sessions, storage = defaultStorage()) {
  const api = storageOrNull(storage);
  if (!api) return;
  const normalized = Array.isArray(sessions)
    ? uniqueRecords(sessions, true, true)
    : [];
  const records = normalized.map((record, index) => ({
    ...record,
    active: typeof record.active === "boolean"
      ? record.active
      : index === normalized.length - 1,
  }));
  const fitted = fitCapacity(records);

  try {
    if (fitted.records.length === 0) {
      if (typeof api.removeItem === "function") {
        api.removeItem(RESTORE_BOOKMARK_KEY);
      } else if (typeof api.setItem === "function") {
        api.setItem(RESTORE_BOOKMARK_KEY, "");
      }
      return;
    }
    if (typeof api.setItem === "function") {
      api.setItem(RESTORE_BOOKMARK_KEY, fitted.serialized);
    }
  } catch {}
}

export function readOpenBookmarks(
  bookmarks,
  storage = defaultStorage(),
) {
  if (!Array.isArray(bookmarks)) return [];
  const value = readStoredValue(storage);
  if (!value) return [];

  const records = uniqueRecords(storedRecords(value), true, false);
  if (records.length === 0) return [];

  const byId = new Map();
  for (const bookmark of bookmarks) {
    if (
      bookmark?.type === "server"
      && typeof bookmark.id === "string"
      && !byId.has(bookmark.id)
    ) {
      byId.set(bookmark.id, bookmark);
    }
  }

  const matches = [];
  for (const record of records) {
    const bookmark = byId.get(record.bookmarkId);
    if (
      !bookmark
      || bookmark.address !== record.address
      || bookmark.autoConnect !== true
      || !validBookmarkAddress(bookmark.address)
    ) {
      continue;
    }
    matches.push({
      bookmark,
      active: record.active === true,
      activeKnown: typeof record.active === "boolean",
    });
  }

  return matches.map((match, index) => ({
    bookmark: match.bookmark,
    active: match.activeKnown
      ? match.active
      : index === matches.length - 1,
  }));
}
