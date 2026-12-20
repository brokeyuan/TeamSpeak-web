import { TRANSFER_PAUSE } from "./file-transfers.js";

export function createResumableDownload(destination, { fetchFile = fetch } = {}) {
  let writer;
  let offset = 0;
  let fileVersion;
  let generation = 0;

  function dispose() {
    generation++;
    if (writer) void writer.abort().catch(() => {});
    writer = undefined;
    offset = 0;
    fileVersion = undefined;
  }

  async function receive(url, metadata, { signal, setPausable, setCancellable, onProgress }) {
    const started = generation;
    const size = metadata.size;
    const version = metadata.fileVersion;
    if (!Number.isSafeInteger(size) || size < offset || metadata.offset !== offset ||
        typeof version !== "string" || (fileVersion !== undefined && fileVersion !== version)) {
      return { fileError: "unavailable" };
    }
    fileVersion = version;
    let reader;
    try {
      signal.throwIfAborted();
      const range = offset > 0 ? { Range: "bytes=" + offset + "-" } : {};
      const response = await fetchFile(url, { method: "GET", cache: "no-store", headers: range, signal });
      const rangeHeader = offset > 0 ? "bytes " + offset + "-" + (size - 1) + "/" + size : null;
      if (response.status !== (offset ? 206 : 200) ||
          response.headers.get("content-range") !== rangeHeader ||
          response.headers.get("content-length") !== String(size - offset) || !response.body) {
        await response.body?.cancel().catch(() => {});
        return { fileError: "unavailable" };
      }
      reader = response.body.getReader();
      if (!writer) {
        const stream = await destination.createWritable({ signal });
        if (started !== generation) {
          await stream.abort().catch(() => {});
          return { fileError: "cancelled" };
        }
        writer = stream.getWriter();
      }
      const activeWriter = writer;
      setPausable(true);
      while (offset < size) {
        signal.throwIfAborted();
        const { done, value } = await reader.read();
        signal.throwIfAborted();
        if (done) break;
        if (offset + value.byteLength > size) throw new Error("Download exceeds its declared length");
        await activeWriter.write(value);
        if (started !== generation) return { fileError: "cancelled" };
        offset += value.byteLength;
        onProgress(offset, size);
      }
      if (offset !== size) throw new Error("Incomplete download");
      setPausable(false);
      setCancellable?.(false);
      await activeWriter.close();
      writer = undefined;
      return { ok: true };
    } catch {
      if (signal.reason === TRANSFER_PAUSE && started === generation && (offset < size || size === 0)) {
        return { paused: true };
      }
      return { fileError: signal.aborted ? "cancelled" : "unavailable" };
    } finally {
      if (reader) {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    }
  }

  return {
    request: () => ({ resumable: true, offset, fileVersion }),
    receive,
    dispose,
  };
}
