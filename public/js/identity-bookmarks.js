export const BOOKMARK_STORAGE_KEY = "tsweb_directory_bookmarks_v1";

function normalizedText(value, maximumLength) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maximumLength)
    : "";
}

function normalizedId(value) {
  return value === undefined || value === null
    ? ""
    : normalizedText(String(value), 256);
}

export function normalizeBookmarkEntry(entry) {
  const id = normalizedId(entry?.id);
  const name = normalizedText(entry?.name, 512);
  if (!id || !name) return null;
  const identityId = normalizedId(
    entry?.identityId ?? entry?.identityUuid ?? entry?.identity,
  );
  return {
    id,
    name,
    ...(identityId ? { identityId } : {}),
  };
}

export function normalizeBookmarkStore(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const store = {};
  for (const [serverKey, entries] of Object.entries(value)) {
    if (!serverKey || !Array.isArray(entries)) continue;
    const seen = new Set();
    const normalized = [];
    for (const entry of entries) {
      const candidate = normalizeBookmarkEntry(entry);
      if (!candidate || seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      normalized.push(candidate);
    }
    store[serverKey] = normalized;
  }
  return store;
}

export function readBookmarkStore(storage = globalThis.localStorage) {
  if (!storage) return {};
  try {
    return normalizeBookmarkStore(JSON.parse(storage.getItem(BOOKMARK_STORAGE_KEY) || "{}"));
  } catch {
    return {};
  }
}

export function writeBookmarkStore(
  store,
  storage = globalThis.localStorage,
) {
  if (!storage) return false;
  try {
    storage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(normalizeBookmarkStore(store)));
    return true;
  } catch {
    return false;
  }
}

export function bookmarksForIdentity(store, currentIdentity) {
  const currentUuid = normalizedId(currentIdentity?.uuid);
  if (!currentUuid) return [];
  const currentIsDefault = currentIdentity?.isDefault === true ||
    currentIdentity?.is_default === true;
  const normalized = normalizeBookmarkStore(store);
  const seen = new Set();
  const bookmarks = [];
  for (const [serverKey, entries] of Object.entries(normalized)) {
    for (const entry of entries) {
      const explicit = entry.identityId === currentUuid;
      if (!explicit && !(currentIsDefault && !entry.identityId)) continue;
      const key = `${serverKey}\u0000${entry.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      bookmarks.push({
        ...entry,
        serverKey,
        explicit,
      });
    }
  }
  return bookmarks;
}
