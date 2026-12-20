const DATABASE_NAME = "ts-voice-bookmark-credentials";
const DATABASE_VERSION = 1;
const KEY_STORE = "keys";
const RECORD_STORE = "credentials";
const KEY_ID = "aes-gcm-256-v1";
const AAD_VERSION = 1;
const IV_BYTES = 12;
const MAX_CIPHERTEXT_BYTES = 64 * 1024;

const textEncoder = new TextEncoder();
const memoryCredentials = new Map();

let operationQueue = Promise.resolve();
let cachedPersistentKey;
let persistentKeyInFlight;

function enqueueOperation(operation) {
  const result = operationQueue.then(operation, operation);
  operationQueue = result.catch(() => undefined);
  return result;
}

function emptyCredentials(persistent = false) {
  return {
    serverPassword: "",
    channelPassword: "",
    persistent,
  };
}

function bindingContext(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  if (entry.type !== undefined && entry.type !== "server") return null;
  if (typeof entry.id !== "string" || !entry.id) return null;
  if (typeof entry.address !== "string") return null;

  const address = entry.address
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .toLowerCase();
  if (!address) return null;

  const defaultChannel = typeof entry.defaultChannel === "string"
    ? entry.defaultChannel
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
    : "";

  return {
    id: entry.id,
    address,
    defaultChannel,
  };
}

function credentialValue(value) {
  return typeof value === "string" ? value : "";
}

function subtleCrypto() {
  try {
    const subtle = globalThis.crypto?.subtle;
    return subtle
      && typeof subtle.generateKey === "function"
      && typeof subtle.encrypt === "function"
      && typeof subtle.decrypt === "function"
      ? subtle
      : null;
  } catch {
    return null;
  }
}

function indexedDatabaseApi() {
  try {
    const database = globalThis.indexedDB;
    return database && typeof database.open === "function" ? database : null;
  } catch {
    return null;
  }
}

function openDatabase() {
  const factory = indexedDatabaseApi();
  if (!factory) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    let request;
    try {
      request = factory.open(DATABASE_NAME, DATABASE_VERSION);
    } catch {
      reject(new Error("Bookmark credential database is unavailable."));
      return;
    }

    let blocked = false;
    let settled = false;

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(KEY_STORE)) {
        database.createObjectStore(KEY_STORE);
      }
      if (!database.objectStoreNames.contains(RECORD_STORE)) {
        database.createObjectStore(RECORD_STORE);
      }
    };
    request.onblocked = () => {
      blocked = true;
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error || new Error("Bookmark credential database could not open."));
    };
    request.onsuccess = () => {
      if (settled) return;
      settled = true;
      if (blocked) {
        request.result.close();
        reject(new Error("Bookmark credential database upgrade was blocked."));
        return;
      }
      resolve(request.result);
    };
  });
}

function runRequest(database, storeName, mode, createRequest) {
  return new Promise((resolve, reject) => {
    let transaction;
    let request;

    try {
      transaction = database.transaction(storeName, mode);
      request = createRequest(transaction.objectStore(storeName));
    } catch {
      reject(new Error("Bookmark credential storage request failed."));
      return;
    }

    let result;
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      reject(transaction.error || request.error || new Error("Bookmark credential request failed."));
    };

    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = fail;
    transaction.onabort = fail;
    transaction.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
  });
}

function validPersistentKey(key) {
  return Boolean(
    key
    && typeof key === "object"
    && key.type === "secret"
    && key.algorithm?.name === "AES-GCM"
    && key.extractable === false
    && Array.isArray(key.usages)
    && key.usages.includes("encrypt")
    && key.usages.includes("decrypt")
  );
}

function addPersistentKey(database, key) {
  return new Promise((resolve, reject) => {
    let transaction;
    let request;

    try {
      transaction = database.transaction(KEY_STORE, "readwrite");
      request = transaction.objectStore(KEY_STORE).add(key, KEY_ID);
    } catch {
      reject(new Error("Bookmark credential key could not be stored."));
      return;
    }

    let requestError;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    request.onsuccess = () => undefined;
    request.onerror = (event) => {
      event?.preventDefault?.();
      requestError = request.error;
    };
    transaction.onerror = (event) => {
      event?.preventDefault?.();
    };
    transaction.onabort = () => {
      if (requestError?.name === "ConstraintError") {
        finish({ stored: false, error: requestError });
        return;
      }
      if (settled) return;
      settled = true;
      reject(transaction.error || requestError || new Error("Bookmark credential key transaction aborted."));
    };
    transaction.oncomplete = () => {
      finish({ stored: !requestError, error: requestError });
    };
  });
}

async function loadPersistentKey() {
  const database = await openDatabase();
  if (!database) return null;

  try {
    const stored = await runRequest(
      database,
      KEY_STORE,
      "readonly",
      (store) => store.get(KEY_ID),
    );
    if (stored !== undefined) {
      return validPersistentKey(stored) ? stored : null;
    }

    const subtle = subtleCrypto();
    if (!subtle) return null;
    const candidate = await subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    const added = await addPersistentKey(database, candidate);
    if (added.stored) return candidate;
    if (added.error?.name !== "ConstraintError") return null;

    const winner = await runRequest(
      database,
      KEY_STORE,
      "readonly",
      (store) => store.get(KEY_ID),
    );
    return validPersistentKey(winner) ? winner : null;
  } finally {
    database.close();
  }
}

function persistentKey() {
  if (cachedPersistentKey) return Promise.resolve(cachedPersistentKey);
  if (persistentKeyInFlight) return persistentKeyInFlight;

  const pending = loadPersistentKey()
    .catch(() => null)
    .then((key) => {
      if (key) cachedPersistentKey = key;
      return key;
    })
    .finally(() => {
      if (persistentKeyInFlight === pending) persistentKeyInFlight = undefined;
    });
  persistentKeyInFlight = pending;
  return pending;
}

function additionalData(kind, context) {
  const value = kind === "channel"
    ? ["ts-voice-bookmark-credentials", AAD_VERSION, kind, context.id, context.address, context.defaultChannel]
    : ["ts-voice-bookmark-credentials", AAD_VERSION, kind, context.id, context.address];
  return textEncoder.encode(JSON.stringify(value));
}

async function encryptValue(key, context, kind, value) {
  const subtle = subtleCrypto();
  if (!subtle) throw new Error("Web Crypto is unavailable.");
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encrypted = await subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: additionalData(kind, context),
    },
    key,
    textEncoder.encode(value),
  );
  return {
    iv: Array.from(iv),
    ciphertext: Array.from(new Uint8Array(encrypted)),
  };
}

function byteArray(value, expectedLength) {
  if (!Array.isArray(value) || value.length > MAX_CIPHERTEXT_BYTES) return null;
  if (expectedLength !== undefined && value.length !== expectedLength) return null;
  if (!value.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
    return null;
  }
  return Uint8Array.from(value);
}

async function decryptValue(key, context, kind, envelope) {
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    return { ok: false, value: "" };
  }
  const iv = byteArray(envelope.iv, IV_BYTES);
  const ciphertext = byteArray(envelope.ciphertext);
  if (!iv || !ciphertext) return { ok: false, value: "" };

  try {
    const subtle = subtleCrypto();
    if (!subtle) return { ok: false, value: "" };
    const decrypted = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: additionalData(kind, context),
      },
      key,
      ciphertext,
    );
    return { ok: true, value: new TextDecoder().decode(decrypted) };
  } catch {
    return { ok: false, value: "" };
  }
}

async function readPersistentRecord(id) {
  const database = await openDatabase();
  if (!database) return undefined;
  try {
    return await runRequest(
      database,
      RECORD_STORE,
      "readonly",
      (store) => store.get(id),
    );
  } finally {
    database.close();
  }
}

async function writePersistentRecord(record) {
  const database = await openDatabase();
  if (!database) return false;
  try {
    await runRequest(
      database,
      RECORD_STORE,
      "readwrite",
      (store) => store.put(record, record.id),
    );
    return true;
  } finally {
    database.close();
  }
}

async function deletePersistentRecord(id) {
  const database = await openDatabase();
  if (!database) return;
  try {
    await runRequest(
      database,
      RECORD_STORE,
      "readwrite",
      (store) => store.delete(id),
    );
  } finally {
    database.close();
  }
}

async function savePersistentCredentials(context, serverPassword, channelPassword) {
  const key = await persistentKey();
  if (!key) return false;

  const record = {
    version: AAD_VERSION,
    id: context.id,
    serverPassword: await encryptValue(key, context, "server", serverPassword),
    channelPassword: await encryptValue(key, context, "channel", channelPassword),
  };
  return writePersistentRecord(record);
}

async function readPersistentCredentials(context) {
  const record = await readPersistentRecord(context.id);
  if (!record || typeof record !== "object" || Array.isArray(record)) return null;
  if (record.version !== AAD_VERSION || record.id !== context.id) return null;

  const key = await persistentKey();
  if (!key) return null;
  const server = await decryptValue(key, context, "server", record.serverPassword);
  const channel = await decryptValue(key, context, "channel", record.channelPassword);
  if (!server.ok && !channel.ok) return null;

  return {
    serverPassword: server.ok ? server.value : "",
    channelPassword: channel.ok ? channel.value : "",
    persistent: true,
  };
}

function readMemoryCredentials(context) {
  const record = memoryCredentials.get(context.id);
  if (!record) return null;
  if (record.address !== context.address) return emptyCredentials(false);
  return {
    serverPassword: record.serverPassword,
    channelPassword: record.defaultChannel === context.defaultChannel
      ? record.channelPassword
      : "",
    persistent: false,
  };
}

async function readBoundCredentials(context) {
  const memory = readMemoryCredentials(context);
  if (memory) return memory;
  try {
    return await readPersistentCredentials(context) || emptyCredentials(false);
  } catch {
    return emptyCredentials(false);
  }
}

async function writeBoundCredentials(context, { serverPassword, channelPassword }) {
  const server = credentialValue(serverPassword);
  const channel = credentialValue(channelPassword);
  try {
    if (await savePersistentCredentials(context, server, channel)) {
      memoryCredentials.delete(context.id);
      return { persistent: true };
    }
  } catch {
    // Keep this page usable when the browser rejects persistent storage.
  }
  memoryCredentials.set(context.id, {
    address: context.address,
    defaultChannel: context.defaultChannel,
    serverPassword: server,
    channelPassword: channel,
  });
  return { persistent: false };
}

export function readBookmarkCredentials(entry) {
  const context = bindingContext(entry);
  return enqueueOperation(() => context ? readBoundCredentials(context) : emptyCredentials(false));
}

export function saveBookmarkCredentials(entry, { serverPassword, channelPassword } = {}) {
  const context = bindingContext(entry);
  return enqueueOperation(() => context
    ? writeBoundCredentials(context, { serverPassword, channelPassword })
    : { persistent: false });
}

// Re-encrypt under the new id before a subsequent open or delete can run.
export function copyBookmarkCredentials(source, target) {
  const from = bindingContext(source);
  const to = bindingContext(target);
  return enqueueOperation(async () => {
    if (!from || !to || from.id === to.id || from.address !== to.address ||
        from.defaultChannel !== to.defaultChannel) return;
    const credentials = await readBoundCredentials(from);
    if (credentials.serverPassword || credentials.channelPassword) {
      return writeBoundCredentials(to, credentials);
    }
  });
}

export async function removeBookmarkCredentials(id) {
  return enqueueOperation(async () => {
    if (typeof id !== "string" || !id) return;
    memoryCredentials.delete(id);
    try {
      await deletePersistentRecord(id);
    } catch {
      // Removal is best-effort, and memory has already been cleared.
    }
  }).catch(() => undefined);
}
