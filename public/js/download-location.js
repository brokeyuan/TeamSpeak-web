export const MAX_CHANNEL_DOWNLOAD_DEPTH = 64;

const destinationStates = new WeakMap();

function downloadLocationError(message, name, fileError) {
  const error = new DOMException(message, name);
  error.fileError = fileError;
  return error;
}

async function invokeDirectoryPermission(handle, method, mode) {
  try {
    return await method.call(handle, { mode });
  } catch (error) {
    if (error?.name !== "TypeError") throw error;
    return method.call(handle);
  }
}

async function ensureDirectoryPermission(directory) {
  if (!directory || typeof directory !== "object") {
    throw downloadLocationError("Download directory is not a File System handle",
      "NotAllowedError", "downloadLocationPermission");
  }
  try {
    let state;
    if (typeof directory.queryPermission === "function") {
      state = await invokeDirectoryPermission(directory, directory.queryPermission, "readwrite");
      if (state === "granted") return;
    }
    if (typeof directory.requestPermission === "function") {
      state = await invokeDirectoryPermission(directory, directory.requestPermission, "readwrite");
    }
    if (state && state !== "granted") {
      throw downloadLocationError("Download directory write permission was denied",
        "NotAllowedError", "downloadLocationPermission");
    }
  } catch (error) {
    if (error?.name === "AbortError" || error?.fileError) throw error;
    throw downloadLocationError("Could not request write permission for the download directory",
      "NotAllowedError", "downloadLocationPermission");
  }
}

export function channelDownloadLocationSupport({
  windowObject = globalThis.window,
  sameOrigin = true,
  secureContext = windowObject?.isSecureContext,
} = {}) {
  const supportedOrigin = sameOrigin !== false && secureContext === true;
  return {
    directory: supportedOrigin && typeof windowObject?.showDirectoryPicker === "function",
    file: supportedOrigin && typeof windowObject?.showSaveFilePicker === "function",
  };
}

export async function chooseChannelDownloadLocation({
  filename,
  hasDirectory = false,
  multiple = false,
  ask = false,
  preferredDirectory,
  lastDirectory,
  windowObject = globalThis.window,
  sameOrigin = true,
  secureContext = windowObject?.isSecureContext,
} = {}) {
  const support = channelDownloadLocationSupport({ windowObject, sameOrigin, secureContext });
  if (support.directory) {
    if (!ask && preferredDirectory) {
      await ensureDirectoryPermission(preferredDirectory);
      return { directory: preferredDirectory };
    }
    if (ask || hasDirectory) {
      const startIn = lastDirectory || preferredDirectory;
      const directory = await windowObject.showDirectoryPicker({
        id: "teamspeak-channel-files",
        mode: "readwrite",
        ...(startIn ? { startIn } : {}),
      });
      return { directory };
    }
  } else if (hasDirectory) {
    throw downloadLocationError("This browser cannot write a selected download directory",
      "NotSupportedError", "downloadDirectoryUnsupported");
  }

  if (ask && !multiple && !hasDirectory) {
    if (support.file) {
      const file = await windowObject.showSaveFilePicker({
        suggestedName: filename,
        id: "teamspeak-channel-files",
      });
      return { file };
    }
    return { fallback: "browser" };
  }
  return { fallback: "browser" };
}

function abortReason(signal) {
  if (signal?.reason instanceof Error) return signal.reason;
  return new DOMException("The operation was aborted", "AbortError");
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortReason(signal);
}

function abortable(promise, signal) {
  throwIfAborted(signal);
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", cancel);
      callback(value);
    };
    const cancel = () => finish(reject, abortReason(signal));
    signal.addEventListener("abort", cancel, { once: true });
    Promise.resolve(promise).then(
      value => finish(resolve, value),
      error => finish(reject, error),
    );
  });
}

function isPathName(value) {
  return typeof value === "string" && value.length > 0 && value !== "." && value !== ".." &&
    !/[\\/\x00-\x1f\x7f]/.test(value);
}

function absolutePathSegments(value, label = "path") {
  if (typeof value !== "string" || !value.startsWith("/")) {
    throw new TypeError(label + " must be an absolute path");
  }
  if (value === "/") return [];
  if (value.endsWith("/")) throw new TypeError(label + " must not end with a slash");
  const segments = value.slice(1).split("/");
  if (!segments.every(isPathName)) throw new TypeError(label + " contains an invalid name");
  return segments;
}

function childPath(parent, name) {
  return (parent === "/" ? "" : parent) + "/" + name;
}

function selectedPath(selection, index) {
  if (!selection || typeof selection !== "object" || Array.isArray(selection)) {
    throw new TypeError("selection " + index + " must be an object");
  }
  if (selection.kind !== "directory" && selection.kind !== "file") {
    throw new TypeError("selection " + index + " has an invalid kind");
  }
  const segments = absolutePathSegments(selection.path, "selection path");
  const expectedName = segments.at(-1);
  if (!expectedName || selection.name !== expectedName) {
    throw new TypeError("selection name must match its path");
  }
  return selection.path;
}

function listedPath(entry, directory) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    throw new TypeError("directory " + directory + " returned a non-object entry");
  }
  if (!isPathName(entry.name)) {
    throw new TypeError("directory " + directory + " returned an invalid name");
  }
  if (entry.kind !== "directory" && entry.kind !== "file") {
    throw new TypeError(entry.name + " has an invalid kind");
  }
  const path = childPath(directory, entry.name);
  if (entry.path !== undefined) {
    absolutePathSegments(entry.path, entry.name + " path");
    if (entry.path !== path) throw new TypeError(entry.name + " path does not match its directory");
  }
  return path;
}

function validateHandle(handle, method, label) {
  if (!handle || typeof handle[method] !== "function") {
    throw new TypeError(label + " is not a File System handle");
  }
}

function destinationState(root) {
  let state = destinationStates.get(root);
  if (!state) {
    state = { tail: Promise.resolve(), files: new Map() };
    destinationStates.set(root, state);
  }
  return state;
}

async function withDestinationLock(root, signal, operation) {
  const state = destinationState(root);
  const previous = state.tail;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  state.tail = previous.then(() => gate, () => gate);
  try {
    await abortable(previous, signal);
    throwIfAborted(signal);
    return await operation();
  } finally {
    release();
  }
}

async function acquireDestinationFileLock(root, key, signal) {
  const state = destinationState(root);
  const previous = state.files.get(key) ?? Promise.resolve();
  let releaseGate;
  const gate = new Promise(resolve => { releaseGate = resolve; });
  const tail = previous.catch(() => {}).then(() => gate);
  state.files.set(key, tail);

  try {
    await abortable(previous, signal);
    throwIfAborted(signal);
  } catch (error) {
    releaseGate();
    if (state.files.get(key) === tail) state.files.delete(key);
    throw error;
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    releaseGate();
    if (state.files.get(key) === tail) state.files.delete(key);
  };
}

function lockWritable(writable, release) {
  let released = false;
  const releaseOnce = () => {
    if (released) return;
    released = true;
    release();
  };
  const wrapSettler = method => async (...args) => {
    try {
      return await method(...args);
    } finally {
      releaseOnce();
    }
  };
  const wrapWriter = writer => new Proxy(writer, {
    get(target, property) {
      if (property === "close" || property === "abort") {
        return wrapSettler(target[property].bind(target));
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  return new Proxy(writable, {
    get(target, property) {
      if (property === "close" || property === "abort" || property === "pipeTo") {
        return wrapSettler(target[property].bind(target));
      }
      if (property === "getWriter") {
        return (...args) => wrapWriter(target.getWriter(...args));
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

function createWritableWithAbort(fileHandle, options, signal) {
  throwIfAborted(signal);
  let writablePromise;
  try {
    writablePromise = options === undefined ? fileHandle.createWritable() : fileHandle.createWritable(options);
  } catch (error) {
    return Promise.reject(error);
  }
  if (!signal) return Promise.resolve(writablePromise);
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", cancel);
      callback(value);
    };
    const cancel = () => {
      finish(reject, abortReason(signal));
      Promise.resolve(writablePromise).then(
        writable => writable?.abort?.().catch?.(() => {}),
        () => {},
      );
    };
    signal.addEventListener("abort", cancel, { once: true });
    Promise.resolve(writablePromise).then(
      writable => finish(resolve, writable),
      error => finish(reject, error),
    );
  });
}

export async function planChannelDownloads(selections, readDirectory, signal) {
  if (!Array.isArray(selections)) throw new TypeError("selections must be an array");
  if (typeof readDirectory !== "function") throw new TypeError("readDirectory must be a function");
  throwIfAborted(signal);

  const files = [];
  const pathKinds = new Map();

  function claim(path, kind) {
    if (pathKinds.has(path)) throw new Error("duplicate download path: " + path);
    pathKinds.set(path, kind);
  }

  function addFile(entry, path, directories) {
    claim(path, "file");
    files.push({ ...entry, path, directories: [...directories] });
  }

  async function visitDirectory(path, directories, depth) {
    throwIfAborted(signal);
    if (depth > MAX_CHANNEL_DOWNLOAD_DEPTH) {
      throw new RangeError("download directory depth exceeds " + MAX_CHANNEL_DOWNLOAD_DEPTH);
    }
    claim(path, "directory");
    let entries;
    try {
      entries = await abortable(
        Promise.resolve().then(() => readDirectory(path, signal)),
        signal,
      );
    } catch (error) {
      throwIfAborted(signal);
      throw error;
    }
    throwIfAborted(signal);
    if (!Array.isArray(entries)) {
      throw new TypeError("readDirectory must return an array for " + path);
    }

    const names = new Set();
    for (const entry of entries) {
      throwIfAborted(signal);
      const entryPath = listedPath(entry, path);
      if (names.has(entry.name)) throw new Error("duplicate directory entry: " + entryPath);
      names.add(entry.name);
      if (entry.kind === "directory") {
        await visitDirectory(entryPath, [...directories, entry.name], depth + 1);
      } else {
        addFile(entry, entryPath, directories);
      }
    }
  }

  for (let index = 0; index < selections.length; index++) {
    throwIfAborted(signal);
    const selection = selections[index];
    const path = selectedPath(selection, index);
    if (selection.kind === "file") {
      addFile(selection, path, []);
    } else {
      await visitDirectory(path, [selection.name], 0);
    }
  }
  throwIfAborted(signal);
  return files;
}

export function createChannelDownloadDestination(root, directories, filename) {
  validateHandle(root, "getDirectoryHandle", "root");
  validateHandle(root, "getFileHandle", "root");
  if (!Array.isArray(directories) || !directories.every(isPathName)) {
    throw new TypeError("directories must be an array of valid names");
  }
  if (!isPathName(filename)) throw new TypeError("filename must be a valid name");
  const directoryNames = [...directories];
  let fileHandle;

  async function resolveFileHandle(signal) {
    if (fileHandle) return fileHandle;
    return withDestinationLock(root, signal, async () => {
      if (fileHandle) return fileHandle;
      throwIfAborted(signal);
      let directoryHandle = root;
      for (const name of directoryNames) {
        throwIfAborted(signal);
        directoryHandle = await directoryHandle.getDirectoryHandle(name, { create: true });
        validateHandle(directoryHandle, "getDirectoryHandle", name);
        throwIfAborted(signal);
      }
      const createdFileHandle = await directoryHandle.getFileHandle(filename, { create: true });
      validateHandle(createdFileHandle, "createWritable", filename);
      throwIfAborted(signal);
      fileHandle = createdFileHandle;
      return fileHandle;
    });
  }

  return {
    async createWritable(options) {
      if (options !== undefined && (!options || typeof options !== "object" || Array.isArray(options))) {
        throw new TypeError("createWritable options must be an object");
      }
      const { signal, ...nativeOptions } = options ?? {};
      throwIfAborted(signal);
      const lockKey = JSON.stringify([...directoryNames, filename]);
      const release = await acquireDestinationFileLock(root, lockKey, signal);
      try {
        const destinationFileHandle = await resolveFileHandle(signal);
        const writable = await createWritableWithAbort(
          destinationFileHandle,
          options === undefined ? undefined : nativeOptions,
          signal,
        );
        return lockWritable(writable, release);
      } catch (error) {
        release();
        throw error;
      }
    },
  };
}

export async function saveChannelDownload(url, destination, { signal, onProgress, fetchFile = fetch }) {
  try {
    const response = await fetchFile(url, { signal, cache: "no-store" });
    const length = response.headers.get("content-length");
    const size = /^\d+$/.test(length ?? "") ? Number(length) : -1;
    if (!response.ok || !response.body || !Number.isSafeInteger(size) || size < 0) {
      await response.body?.cancel().catch(() => {});
      return { fileError: "unavailable" };
    }
    let loaded = 0;
    const meter = new TransformStream({
      transform(chunk, controller) {
        loaded += chunk.byteLength;
        if (loaded > size) throw new Error("Download exceeds its declared length");
        onProgress?.(loaded, size);
        controller.enqueue(chunk);
      },
      flush() {
        if (loaded !== size) throw new Error("Download ended before its declared length");
      },
    });
    let writable;
    try {
      signal?.throwIfAborted();
      writable = await destination.createWritable({ signal });
    } catch (error) {
      await response.body.cancel().catch(() => {});
      throw error;
    }
    await response.body.pipeThrough(meter, { signal }).pipeTo(writable, { signal });
    return { ok: true };
  } catch {
    return { fileError: signal?.aborted ? "cancelled" : "unavailable" };
  }
}

