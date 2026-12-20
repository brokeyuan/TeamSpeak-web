const INVALID_SEGMENT_CHARACTERS = /[\/\\\u0000-\u001f\u007f]/u;

function createAbortError() {
  const error = new Error("Channel upload planning was aborted");
  error.name = "AbortError";
  error.code = "ABORT_ERR";
  return error;
}

function abortReason(signal) {
  return signal?.reason === undefined ? createAbortError() : signal.reason;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortReason(signal);
}

function waitForAbortable(value, signal) {
  throwIfAborted(signal);
  if (!signal || typeof signal.addEventListener !== "function") {
    return Promise.resolve(value);
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = callback => result => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      callback(result);
    };
    const onAbort = () => finish(reject)(abortReason(signal));
    signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(value).then(finish(resolve), finish(reject));
  });
}

function validateSegment(value, label) {
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError(`${label} must be a non-empty path segment`);
  }
  if (value === "." || value === "..") {
    throw new TypeError(`${label} cannot be '.' or '..'`);
  }
  if (INVALID_SEGMENT_CHARACTERS.test(value)) {
    throw new TypeError(`${label} contains a path separator or control character`);
  }
  return value;
}

function pathKey(segments) {
  return JSON.stringify(segments);
}

function registerDirectory(path, state) {
  const key = pathKey(path);
  const existing = state.nodes.get(key);
  if (existing === "file") {
    throw new Error(`Path is both a file and a directory: ${path.join("/")}`);
  }
  if (existing === "directory") {
    throw new Error(`Duplicate dropped directory: ${path.join("/")}`);
  }
  state.nodes.set(key, "directory");
  state.directories.push(path.slice());
}

function registerFile(file, directories, state) {
  if (!file || typeof file.name !== "string") {
    throw new TypeError("Dropped files must have a name");
  }
  const name = validateSegment(file.name, "File name");
  const path = [...directories, name];
  const key = pathKey(path);
  const existing = state.nodes.get(key);
  if (existing === "directory") {
    throw new Error(`Path is both a file and a directory: ${path.join("/")}`);
  }
  if (existing === "file") {
    throw new Error(`Duplicate dropped file: ${path.join("/")}`);
  }
  state.nodes.set(key, "file");
  state.files.push({ file, directories: directories.slice() });
}

function captureEntry(item) {
  for (const method of ["webkitGetAsEntry", "getAsEntry"]) {
    if (typeof item[method] !== "function") continue;
    try {
      const entry = item[method]();
      if (entry) return entry;
    } catch {
      // Prefer the other synchronous entry API, then the file fallbacks below.
    }
  }
  return null;
}

function captureHandle(item) {
  if (typeof item.getAsFileSystemHandle !== "function") return null;
  try {
    const handle = item.getAsFileSystemHandle();
    return Promise.resolve(handle).then(
      value => ({ handle: value, error: null }),
      error => ({ handle: null, error }),
    );
  } catch (error) {
    return Promise.resolve({ handle: null, error });
  }
}

function captureFile(item) {
  if (typeof item.getAsFile !== "function") return null;
  try {
    return item.getAsFile();
  } catch {
    return null;
  }
}

function fileListItems(files) {
  if (!files) return [];
  if (typeof files.length === "number") return Array.from(files);
  if (typeof files[Symbol.iterator] === "function") return Array.from(files);
  return [];
}

/**
 * Snapshots a drop while its DataTransferItem capabilities are still available.
 * Directory entries and file-system handle promises are read synchronously here.
 */
export function captureChannelUploadItems(dataTransfer) {
  const captured = [];
  const items = dataTransfer?.items;
  const itemCount = typeof items?.length === "number" ? items.length : 0;

  for (let index = 0; index < itemCount; index += 1) {
    const item = items[index];
    if (!item || (item.kind && item.kind !== "file")) continue;
    const entry = captureEntry(item);
    const handlePromise = captureHandle(item);
    const file = captureFile(item);
    if (entry || handlePromise || file) captured.push({ entry, handlePromise, file });
  }

  if (captured.length > 0) return captured;
  return fileListItems(dataTransfer?.files).map(file => ({
    entry: null,
    handlePromise: null,
    file,
  }));
}

function readEntryBatch(reader) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const succeed = value => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    try {
      const returned = reader.readEntries(succeed, fail);
      if (returned && typeof returned.then === "function") returned.then(succeed, fail);
      else if (returned !== undefined) succeed(returned);
    } catch (error) {
      fail(error);
    }
  });
}

function readEntryFile(entry) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const succeed = value => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    try {
      const returned = entry.file(succeed, fail);
      if (returned && typeof returned.then === "function") returned.then(succeed, fail);
      else if (returned && typeof returned.name === "string") succeed(returned);
    } catch (error) {
      fail(error);
    }
  });
}

async function walkEntry(entry, parentPath, state, signal) {
  throwIfAborted(signal);
  if (!entry || typeof entry.name !== "string") {
    throw new TypeError("Directory entries must have a name");
  }

  if (entry.isDirectory) {
    const name = validateSegment(entry.name, "Directory name");
    const path = [...parentPath, name];
    registerDirectory(path, state);
    const reader = entry.createReader();
    if (!reader || typeof reader.readEntries !== "function") {
      throw new TypeError(`Directory entry cannot be read: ${name}`);
    }
    for (;;) {
      throwIfAborted(signal);
      const batch = await waitForAbortable(readEntryBatch(reader), signal);
      if (!Array.isArray(batch)) {
        throw new TypeError(`Directory reader returned an invalid batch: ${name}`);
      }
      if (batch.length === 0) break;
      for (const child of batch) {
        await walkEntry(child, path, state, signal);
      }
    }
    return;
  }

  if (entry.isFile) {
    throwIfAborted(signal);
    const file = await waitForAbortable(readEntryFile(entry), signal);
    registerFile(file, parentPath, state);
    return;
  }

  throw new TypeError(`Unsupported directory entry: ${entry.name}`);
}

function handleKind(handle) {
  if (handle?.kind === "directory" || handle?.kind === "file") return handle.kind;
  if (typeof handle?.getFile === "function") return "file";
  return null;
}

function handleEntryPair(value) {
  if (!value) throw new TypeError("File-system handle iterator returned no entry");
  if (Array.isArray(value)) {
    return { name: value[0], handle: value[1] };
  }
  if (value.handle) {
    return { name: value.name, handle: value.handle };
  }
  return { name: value.name, handle: value };
}

function releaseIterator(iterator) {
  try {
    const returned = iterator.return?.();
    if (returned && typeof returned.catch === "function") returned.catch(() => {});
  } catch {
    // Iterator cleanup is best-effort after the plan has already failed.
  }
}

function directoryEntries(handle) {
  if (typeof handle.entries === "function") return handle.entries();
  if (typeof handle.values === "function") return handle.values();
  if (typeof handle[Symbol.asyncIterator] === "function") return handle;
  return null;
}

async function walkDirectoryHandleChildren(handle, parentPath, state, signal) {
  const entries = directoryEntries(handle);
  if (!entries || typeof entries[Symbol.asyncIterator] !== "function") {
    throw new TypeError(`Directory handle cannot be listed: ${handle.name}`);
  }
  const iterator = entries[Symbol.asyncIterator]();
  try {
    for (;;) {
      throwIfAborted(signal);
      const result = await waitForAbortable(iterator.next(), signal);
      if (result.done) break;
      const { name: listedName, handle: child } = handleEntryPair(result.value);
      const name = validateSegment(listedName ?? child?.name, "Directory entry name");
      await walkHandle(child, parentPath, state, signal, name);
    }
  } finally {
    releaseIterator(iterator);
  }
}

async function walkHandle(handle, parentPath, state, signal, listedName) {
  throwIfAborted(signal);
  const kind = handleKind(handle);
  if (kind === "directory") {
    const name = validateSegment(listedName ?? handle.name, "Directory name");
    const path = [...parentPath, name];
    registerDirectory(path, state);
    await walkDirectoryHandleChildren(handle, path, state, signal);
    return;
  }
  if (kind === "file") {
    if (typeof handle.getFile !== "function") {
      throw new TypeError(`File handle cannot be read: ${handle.name}`);
    }
    const file = await waitForAbortable(handle.getFile(), signal);
    if (listedName !== undefined && file?.name !== listedName) {
      throw new Error(`File handle name changed while planning: ${listedName}`);
    }
    registerFile(file, parentPath, state);
    return;
  }
  throw new TypeError("Unsupported file-system handle");
}

async function planCapturedItem(item, state, signal) {
  if (!item || typeof item !== "object") {
    throw new TypeError("Channel upload items must be captured from a drop");
  }
  if (item.entry) {
    await walkEntry(item.entry, [], state, signal);
    return;
  }
  if (item.handlePromise) {
    const outcome = await waitForAbortable(item.handlePromise, signal);
    if (outcome?.handle && handleKind(outcome.handle)) {
      await walkHandle(outcome.handle, [], state, signal);
      return;
    }
    if (item.file) {
      registerFile(item.file, [], state);
      return;
    }
    if (outcome?.error) throw outcome.error;
  }
  if (item.file) {
    registerFile(item.file, [], state);
    return;
  }
  throw new TypeError("Dropped item contains no readable file or directory");
}

/**
 * Recursively plans captured drop items. Directory paths are emitted before
 * their descendants. Duplicate paths fail before any transfer is scheduled.
 */
export async function planChannelUpload(items, signal) {
  throwIfAborted(signal);
  const state = { directories: [], files: [], nodes: new Map() };
  for (const item of Array.from(items ?? [])) {
    throwIfAborted(signal);
    await planCapturedItem(item, state, signal);
  }
  throwIfAborted(signal);
  return { directories: state.directories, files: state.files };
}
