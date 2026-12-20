const DATABASE_NAME = "ts-voice-download-directory";
const DATABASE_VERSION = 1;
const STORE_NAME = "preferences";
const DIRECTORY_KEY = "default-directory";
const RECORDING_DIRECTORY_KEY = "recording-directory";

let operationQueue = Promise.resolve();

function requireIndexedDb() {
  let database;

  try {
    database = globalThis.indexedDB;
  } catch {
    database = undefined;
  }

  if (!database || typeof database.open !== "function") {
    throw new Error("This browser does not support IndexedDB-backed download directory preferences.");
  }

  return database;
}

function enqueueOperation(operation) {
  const result = operationQueue.then(operation, operation);
  operationQueue = result.catch(() => undefined);
  return result;
}

function openDatabase(database) {
  return new Promise((resolve, reject) => {
    const request = database.open(DATABASE_NAME, DATABASE_VERSION);
    let blocked = false;

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("The download directory preference database upgrade is blocked."));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

async function runPreferenceTransaction(mode, createRequest) {
  const db = await openDatabase(requireIndexedDb());

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const request = createRequest(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error("Download directory preference transaction was aborted."));
    });
  } finally {
    db.close();
  }
}

function isDirectoryHandle(value) {
  if (!value || typeof value !== "object") return false;
  if (value.kind !== "directory" || typeof value.name !== "string") return false;
  if (typeof value.getFileHandle !== "function") return false;
  if (typeof value.getDirectoryHandle !== "function") return false;

  const DirectoryHandle = globalThis.FileSystemDirectoryHandle;
  return typeof DirectoryHandle !== "function" || value instanceof DirectoryHandle;
}

async function readDirectoryPreference(key) {
  requireIndexedDb();

  return enqueueOperation(async () => {
    try {
      const value = await runPreferenceTransaction("readonly", store => store.get(key));
      return isDirectoryHandle(value) ? value : undefined;
    } catch {
      return undefined;
    }
  });
}

async function writeDirectoryPreference(key, handle) {
  if (handle !== undefined && !isDirectoryHandle(handle)) {
    throw new TypeError("A directory preference expects a FileSystemDirectoryHandle or undefined.");
  }

  requireIndexedDb();

  return enqueueOperation(async () => {
    await runPreferenceTransaction("readwrite", store => (
      handle === undefined
        ? store.delete(key)
        : store.put(handle, key)
    ));
  });
}

export function readDownloadDirectory() {
  return readDirectoryPreference(DIRECTORY_KEY);
}

export function writeDownloadDirectory(handle) {
  return writeDirectoryPreference(DIRECTORY_KEY, handle);
}

export function readRecordingDirectory() {
  return readDirectoryPreference(RECORDING_DIRECTORY_KEY);
}

export function writeRecordingDirectory(handle) {
  return writeDirectoryPreference(RECORDING_DIRECTORY_KEY, handle);
}
