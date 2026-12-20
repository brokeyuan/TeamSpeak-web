export const WHISPER_RECEIVE_STORAGE_KEY = "tsweb_whisper_settings";

export const WHISPER_RECEIVE_MODE = Object.freeze({
  AllowAll: 0,
  DenyAll: 1,
  AllowAllExceptContacts: 2,
  DenyAllExceptContacts: 3,
});

const RECEIVE_MODE_VALUES = new Set(Object.values(WHISPER_RECEIVE_MODE));

function parseReceiveMode(value) {
  if (typeof value === "number") {
    return RECEIVE_MODE_VALUES.has(value) ? value : null;
  }
  if (typeof value !== "string") return null;

  const token = value.trim().toLowerCase().replaceAll("_", "").replaceAll("-", "").replaceAll(" ", "");
  if (token === "0" || token === "allowall") {
    return WHISPER_RECEIVE_MODE.AllowAll;
  }
  if (token === "1" || token === "denyall") {
    return WHISPER_RECEIVE_MODE.DenyAll;
  }
  if (token === "2" || token === "allowallexceptcontacts") {
    return WHISPER_RECEIVE_MODE.AllowAllExceptContacts;
  }
  if (token === "3" || token === "denyallexceptcontacts") {
    return WHISPER_RECEIVE_MODE.DenyAllExceptContacts;
  }
  return null;
}

export function normalizeWhisperReceiveMode(
  value,
  fallback = WHISPER_RECEIVE_MODE.DenyAll,
) {
  return parseReceiveMode(value) ?? normalizeWhisperReceiveMode(
    fallback,
    WHISPER_RECEIVE_MODE.DenyAll,
  );
}

function decodeStoredValue(raw) {
  if (raw === null || raw === "" || raw === undefined) {
    return { found: false, value: undefined };
  }

  try {
    let parsed = JSON.parse(raw);
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return { found: true, value: parsed };
      }
    }
    if (parsed && typeof parsed === "object" && Object.hasOwn(parsed, "receiveMode")) {
      return { found: true, value: parsed.receiveMode };
    }
    return { found: true, value: parsed };
  } catch {
    return { found: true, value: undefined };
  }
}

export function readWhisperReceiveMode(
  storage,
  storageKey = WHISPER_RECEIVE_STORAGE_KEY,
) {
  if (!storage || typeof storage.getItem !== "function") {
    return {
      mode: WHISPER_RECEIVE_MODE.AllowAll,
      found: false,
      needsRepair: false,
      storageError: null,
    };
  }

  let raw;
  try {
    raw = storage.getItem(storageKey);
  } catch (storageError) {
    return {
      mode: WHISPER_RECEIVE_MODE.DenyAll,
      found: false,
      needsRepair: false,
      storageError,
    };
  }

  const decoded = decodeStoredValue(raw);
  if (!decoded.found) {
    return {
      mode: WHISPER_RECEIVE_MODE.AllowAll,
      found: false,
      needsRepair: false,
      storageError: null,
    };
  }

  const parsed = parseReceiveMode(decoded.value);
  if (parsed !== null) {
    return {
      mode: parsed,
      found: true,
      needsRepair: false,
      storageError: null,
    };
  }

  return {
    mode: WHISPER_RECEIVE_MODE.DenyAll,
    found: true,
    needsRepair: true,
    storageError: null,
  };
}

export function writeWhisperReceiveMode(
  storage,
  value,
  storageKey = WHISPER_RECEIVE_STORAGE_KEY,
) {
  const mode = normalizeWhisperReceiveMode(value, WHISPER_RECEIVE_MODE.DenyAll);
  if (!storage || typeof storage.setItem !== "function") {
    return { mode, persisted: false, error: null };
  }

  try {
    storage.setItem(storageKey, JSON.stringify({ receiveMode: mode }));
    return { mode, persisted: true, error: null };
  } catch (error) {
    return { mode, persisted: false, error };
  }
}

export function loadAndRepairWhisperReceiveMode(
  storage,
  storageKey = WHISPER_RECEIVE_STORAGE_KEY,
) {
  const result = readWhisperReceiveMode(storage, storageKey);
  if (!result.needsRepair) return result;

  const repaired = writeWhisperReceiveMode(
    storage,
    WHISPER_RECEIVE_MODE.DenyAll,
    storageKey,
  );
  return {
    ...result,
    needsRepair: !repaired.persisted,
    storageError: repaired.error,
  };
}

export function receiveModeFromStorageEvent(
  event,
  storageKey = WHISPER_RECEIVE_STORAGE_KEY,
) {
  if (!event || event.key !== storageKey) return null;
  if (event.newValue === null || event.newValue === "") {
    return WHISPER_RECEIVE_MODE.AllowAll;
  }

  const decoded = decodeStoredValue(event.newValue);
  return parseReceiveMode(decoded.value) ?? WHISPER_RECEIVE_MODE.DenyAll;
}

export function whisperReceiveModeSegmentKey(mode) {
  switch (parseReceiveMode(mode)) {
    case WHISPER_RECEIVE_MODE.AllowAll:
      return "AllowAll";
    case WHISPER_RECEIVE_MODE.DenyAll:
      return "DenyAll";
    case WHISPER_RECEIVE_MODE.AllowAllExceptContacts:
      return "AllowAllExceptContacts";
    case WHISPER_RECEIVE_MODE.DenyAllExceptContacts:
      return "DenyAllExceptContacts";
    default:
      return "DenyAll";
  }
}
