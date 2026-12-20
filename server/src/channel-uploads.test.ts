import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer, request } from "node:http";
import { createServer as createTcpServer, type AddressInfo } from "node:net";
import test from "node:test";
import { listenForFetch } from "../test-helpers/listen-for-fetch.js";
import { ChannelUploads } from "./channel-uploads.js";

const host = "127.0.0.1";
const key = "fixture-file-transfer-key";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

async function fixture(onChunk?: (chunk: Buffer) => void) {
  const chunks: Buffer[] = [];
  const finished = deferred<Buffer>();
  const tcp = createTcpServer(socket => {
    socket.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
      onChunk?.(Buffer.concat(chunks));
    });
    socket.on("end", () => finished.resolve(Buffer.concat(chunks)));
  });
  const uploads = new ChannelUploads();
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await Promise.all([once(tcp.listen(0, host), "listening"), listenForFetch(http)]);
  const port = (tcp.address() as AddressInfo).port;
  return {
    uploads,
    finished: finished.promise,
    origin: `http://${host}:${(http.address() as AddressInfo).port}`,
    start: async () => ({
      port, fileTransferKey: key, seekPosition: 0n, clientFileTransferID: 1, serverFileTransferID: 1,
    }),
    close() {
      http.close();
      http.closeAllConnections();
      tcp.close();
    },
  };
}

test("streams the exact declared file and only confirms after server verification", { timeout: 5000 }, async () => {
  const io = await fixture();
  try {
    const contents = Buffer.alloc(131_084, 0xbd);
    const verified = deferred<void>();
    const finishVerify = deferred<void>();
    const url = io.origin + io.uploads.offer({
      host, size: contents.length, online: () => true, start: io.start,
      async verify() {
        assert.deepEqual(await io.finished, Buffer.concat([Buffer.from(key), contents]));
        verified.resolve();
        await finishVerify.promise;
      },
      async abort() { assert.fail("a complete upload was aborted"); },
    });
    const wrongSize = await fetch(url, { method: "PUT", body: Buffer.alloc(1) });
    assert.equal(wrongSize.status, 400);
    assert.equal((await wrongSize.json() as { fileError: string }).fileError, "invalid");
    let completed = false;
    const response = fetch(url, { method: "PUT", body: contents }).then(result => {
      completed = true;
      return result;
    });
    try {
      await verified.promise;
      assert.equal(completed, false);
      const replay = await fetch(url, { method: "PUT", body: contents });
      assert.equal(replay.status, 404);
      await replay.text();
    } finally {
      finishVerify.resolve();
    }
    assert.equal((await response).status, 204);
  } finally {
    io.close();
  }
});

test("cancelling a partially streamed upload aborts the original TeamSpeak transfer", { timeout: 5000 }, async () => {
  const partial = deferred<void>();
  const aborted = deferred<number>();
  const reports: string[] = [];
  const io = await fixture(data => {
    if (data.length > Buffer.byteLength(key)) partial.resolve();
  });
  try {
    const url = io.origin + io.uploads.offer({
      host, size: 20, online: () => true, start: io.start,
      async verify() { assert.fail("a truncated upload was verified"); },
      async abort(info, preserve) {
        assert.equal(preserve, false);
        aborted.resolve(info.serverFileTransferID);
      },
      report(status) { reports.push(status); },
    });
    const upload = request(url, { method: "PUT", headers: { "Content-Length": 20 } });
    upload.on("error", () => {});
    upload.write("partial");
    await partial.promise;
    upload.destroy();
    assert.equal(await aborted.promise, 1);
    assert.deepEqual(await io.finished, Buffer.from(key + "partial"));
    assert.equal(reports.at(-1), "error");
    assert.equal(reports.includes("done"), false);
  } finally {
    io.close();
  }
});

test("resumes from the ticket offset with only the remaining bytes", { timeout: 5000 }, async () => {
  const io = await fixture();
  try {
    const contents = Buffer.from("0123456789abcdef");
    const offset = 7;
    const remaining = contents.subarray(offset);
    const reports: Array<[string, number]> = [];
    const url = io.origin + io.uploads.offer({
      host,
      size: contents.length,
      offset,
      online: () => true,
      async start() { return { ...await io.start(), seekPosition: BigInt(offset) }; },
      async verify() {
        assert.deepEqual(await io.finished, Buffer.concat([Buffer.from(key), remaining]));
      },
      async abort() { assert.fail("a resumed upload was aborted"); },
      report(status, loaded) { reports.push([status, loaded]); },
    });
    const wrongSize = await fetch(url, { method: "PUT", body: contents });
    assert.equal(wrongSize.status, 400);
    await wrongSize.text();

    const response = await fetch(url, { method: "PUT", body: remaining });
    assert.equal(response.status, 204);
    assert.deepEqual(reports[0], ["running", offset]);
    assert.deepEqual(reports.at(-1), ["done", contents.length]);
  } finally {
    io.close();
  }
});

test("preserves the TeamSpeak transfer when its seek position does not match", { timeout: 5000 }, async () => {
  const io = await fixture();
  try {
    const info = { ...await io.start(), seekPosition: 0n };
    const abort = deferred<boolean | undefined>();
    const url = io.origin + io.uploads.offer({
      host,
      size: 12,
      offset: 5,
      online: () => true,
      async start() { return info; },
      async verify() { assert.fail("a mismatched upload was verified"); },
      async abort(_info, preserve) { abort.resolve(preserve); },
    });
    const response = await fetch(url, { method: "PUT", body: Buffer.alloc(7) });
    assert.equal(response.status, 502);
    await response.text();
    assert.equal(await abort.promise, true);
  } finally {
    io.close();
  }
});

test("pausing stops without deleting and reports the server-confirmed size", { timeout: 5000 }, async () => {
  const partial = Buffer.from("part");
  const received = deferred<void>();
  const pauseReady = deferred<() => boolean>();
  const paused = deferred<number>();
  const io = await fixture(data => {
    if (data.length > Buffer.byteLength(key)) received.resolve();
  });
  try {
    const offset = 4;
    const reports: Array<[string, number]> = [];
    const url = io.origin + io.uploads.offer({
      host,
      size: 20,
      offset,
      online: () => true,
      async start() { return { ...await io.start(), seekPosition: BigInt(offset) }; },
      async verify() { assert.fail("a paused upload was verified as complete"); },
      async abort(_info, preserve) {
        if (preserve !== true) assert.fail("a paused upload was deleted");
      },
      registerPause(pause) { pauseReady.resolve(pause); },
      async paused(info) {
        paused.resolve(info.serverFileTransferID);
        return offset + partial.length;
      },
      report(status, loaded) { reports.push([status, loaded]); },
    });
    const upload = request(url, { method: "PUT", headers: { "Content-Length": "16" } });
    upload.on("error", () => {});
    const response = once(upload, "response").then(([res]) => res);
    upload.flushHeaders();
    upload.write(partial);
    await received.promise;
    const pause = await pauseReady.promise;
    assert.equal(pause(), true);
    assert.equal(pause(), false);
    assert.equal(await paused.promise, 1);
    const res = await response;
    assert.equal(res.statusCode, 204);
    res.resume();
    await once(res, "end");
    assert.deepEqual(reports.at(-1), ["paused", offset + partial.length]);
    assert.equal(reports.some(([status]) => status === "done"), false);
  } finally {
    io.close();
  }
});

test("a pause racing completed transfer cannot replace verified completion", { timeout: 5000 }, async () => {
  const io = await fixture();
  try {
    const contents = Buffer.alloc(32, 0x5a);
    const verifyStarted = deferred<void>();
    const finishVerify = deferred<void>();
    const pauseReady = deferred<() => boolean>();
    const reports: string[] = [];
    const url = io.origin + io.uploads.offer({
      host,
      size: contents.length,
      online: () => true,
      start: io.start,
      async verify() {
        verifyStarted.resolve();
        await finishVerify.promise;
      },
      async abort() { assert.fail("a completed upload was aborted"); },
      registerPause(pause) { pauseReady.resolve(pause); },
      async paused() {
        assert.fail("completion was incorrectly paused");
      },
      report(status) { reports.push(status); },
    });
    const response = fetch(url, { method: "PUT", body: contents });
    await verifyStarted.promise;
    assert.equal((await pauseReady.promise)(), false);
    finishVerify.resolve();
    assert.equal((await response).status, 204);
    assert.equal(reports.at(-1), "done");
    assert.equal(reports.includes("paused"), false);
  } finally {
    io.close();
  }
});

test("a paused transfer at the full size is verified and reported done", { timeout: 5000 }, async () => {
  const io = await fixture();
  try {
    const size = 24;
    const reports: string[] = [];
    const events: string[] = [];
    let accepted = false;
    const url = io.origin + io.uploads.offer({
      host,
      size,
      offset: 4,
      online: () => true,
      async start() { return { ...await io.start(), seekPosition: 4n }; },
      async verify() { events.push("verify"); },
      async abort() { assert.fail("a server-confirmed complete pause was deleted"); },
      registerPause(pause) { accepted = pause(); },
      async paused() {
        events.push("paused");
        return size;
      },
      report(status) {
        reports.push(status);
        events.push(`report:${status}`);
      },
    });
    const response = await fetch(url, { method: "PUT", body: Buffer.alloc(size - 4) });
    assert.equal(response.status, 204);
    await response.text();
    assert.equal(accepted, true);
    assert.deepEqual(reports, ["running", "done"]);
    assert.ok(events.indexOf("paused") < events.indexOf("verify"));
  } finally {
    io.close();
  }
});
