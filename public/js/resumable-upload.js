import { TRANSFER_PAUSE } from "./file-transfers.js";

export function createResumableUpload(discard) {
  let id;
  return {
    request: () => ({ resumable: true, uploadId: id }),
    remember(uploadId) { id = uploadId; },
    dispose() {
      if (id) discard(id);
      id = undefined;
    },
  };
}

export function sendChannelUpload({ ticket, file, path, job, transfers, sendPause, xhr = new XMLHttpRequest() }) {
  const { signal, onProgress, setPausable } = job;
  const { requestId } = ticket;
  const tracked = typeof ticket.uploadId === "string";
  const offset = tracked ? ticket.offset : 0;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > file.size) return Promise.resolve({ fileError: "invalid" });
  if (signal?.aborted) return Promise.resolve({ fileError: "cancelled" });
  return new Promise(resolve => {
    let finished = false;
    let pausePending = false;
    let pauseTimer;
    let response;

    function done(result) {
      if (finished) return;
      finished = true;
      signal?.removeEventListener("abort", cancel);
      clearTimeout(pauseTimer);
      if (tracked) transfers.delete(requestId);
      resolve(result);
    }

    function cancel() {
      if (!tracked || signal.reason !== TRANSFER_PAUSE) {
        xhr.abort();
        done({ fileError: "cancelled" });
        return;
      }
      pausePending = true;
      if (!sendPause(requestId)) {
        xhr.abort();
        done({ fileError: "unavailable" });
        return;
      }
      pauseTimer = setTimeout(() => {
        xhr.abort();
        done({ fileError: "unavailable" });
      }, 15_000);
    }

    function onResponse(result) {
      response = result;
      if (!pausePending) done(result);
    }

    if (tracked) transfers.set(requestId, event => {
      if (event.status === "pauseRejected") {
        pausePending = false;
        clearTimeout(pauseTimer);
        if (response) done(response);
      } else if (event.status === "running") {
        onProgress?.(event.loaded, event.size);
        setPausable?.(event.loaded > offset && event.loaded < event.size);
      } else if (event.status === "paused") {
        done({ paused: true, offset: event.loaded });
      } else if (event.status === "done") {
        done({ path });
      } else if (event.status === "error") {
        done({ fileError: event.fileError || "unavailable" });
      }
    });
    xhr.open("PUT", ticket.url);
    xhr.responseType = "json";
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    if (!tracked && xhr.upload) xhr.upload.onprogress = event => onProgress?.(event.loaded, file.size);
    xhr.onload = () => onResponse(xhr.status === 204
      ? { path } : { fileError: xhr.response?.fileError || "unavailable" });
    xhr.onabort = () => onResponse({ fileError: "cancelled" });
    xhr.onerror = () => onResponse({ fileError: "unavailable" });
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      xhr.send(offset === 0 ? file : file.slice(offset));
    } catch {
      done({ fileError: "unavailable" });
    }
  });
}
