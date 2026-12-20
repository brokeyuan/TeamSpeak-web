import assert from "node:assert/strict";
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from "node:http";
import { PassThrough, Writable } from "node:stream";
import test from "node:test";
import type { FileDownloadInfo } from "@honeybbq/teamspeak-client";
import { ChannelDownloads, type ChannelDownload } from "./channel-downloads.js";
import type { ChannelDownloadTransferStatus } from "./protocol.js";

type TransferEvent = {
  status: ChannelDownloadTransferStatus;
  loaded: number;
  size: number;
};

class TestResponse extends Writable {
  headersSent = false;
  statusCode = 0;
  headers: OutgoingHttpHeaders | undefined;
  body: Buffer[] = [];

  writeHead(statusCode: number, headers?: OutgoingHttpHeaders): this {
    this.statusCode = statusCode;
    this.headersSent = true;
    this.headers = headers;
    return this;
  }

  _write(chunk: Buffer | string, _encoding: BufferEncoding, done: (error?: Error | null) => void): void {
    this.body.push(Buffer.from(chunk));
    done();
  }
}

function fakeDownload(size: bigint) {
  const events: TransferEvent[] = [];
  let online = true;
  let cancel: (() => boolean) | undefined;
  const info: FileDownloadInfo = {
    fileTransferKey: "key",
    size,
    clientFileTransferID: 1,
    serverFileTransferID: 2,
    port: 30_033,
  };
  const download: ChannelDownload = {
    requestId: 17,
    host: "127.0.0.1",
    name: "example.bin",
    info,
    online: () => online,
    reportTransfer(status, loaded, reportedSize) {
      events.push({ status, loaded, size: reportedSize });
    },
    registerCancel(candidate) {
      cancel = candidate;
      return true;
    },
  };
  return {
    download,
    events,
    cancel: () => cancel?.() ?? false,
    setOnline(value: boolean) { online = value; },
  };
}

function request(url: string, range?: string): IncomingMessage {
  return { url, method: "GET", headers: { range } } as IncomingMessage;
}

function transferManager(connection: PassThrough): ChannelDownloads {
  return new ChannelDownloads((async () => connection) as unknown as ConstructorParameters<typeof ChannelDownloads>[0]);
}

test("cancelling a pending ticket emits cancelled and consumes the URL", async () => {
  const source = fakeDownload(5n);
  const manager = new ChannelDownloads();
  const url = manager.offer(source.download);

  assert.equal(source.cancel(), true);
  assert.deepEqual(source.events, [{ status: "cancelled", loaded: 0, size: 5 }]);

  const response = new TestResponse();
  assert.equal(await manager.serve(request(url), response as unknown as ServerResponse), true);
  assert.equal(response.statusCode, 404);
});

test("a rejected cancel registration does not publish a download ticket", () => {
  const source = fakeDownload(5n);
  source.download.registerCancel = () => false;
  const manager = new ChannelDownloads();

  assert.throws(() => manager.offer(source.download), /no longer available/);
  assert.deepEqual(source.events, []);
});

test("a download without a cancel hook remains injectable and complete", async () => {
  const source = fakeDownload(5n);
  delete source.download.registerCancel;
  const connection = new PassThrough();
  const manager = transferManager(connection);
  const url = manager.offer(source.download);
  const response = new TestResponse();

  const serving = manager.serve(request(url), response as unknown as ServerResponse);
  connection.end(Buffer.from("abcde"));

  assert.equal(await serving, true);
  assert.equal(Buffer.concat(response.body).toString(), "abcde");
  assert.deepEqual(source.events, [
    { status: "running", loaded: 0, size: 5 },
    { status: "done", loaded: 5, size: 5 },
  ]);
});

test("an exact HTTP pipeline completion emits done after running", async () => {
  const source = fakeDownload(5n);
  const connection = new PassThrough();
  const manager = transferManager(connection);
  const url = manager.offer(source.download);
  const response = new TestResponse();

  const serving = manager.serve(request(url), response as unknown as ServerResponse);
  connection.end(Buffer.from("abcde"));

  assert.equal(await serving, true);
  assert.equal(Buffer.concat(response.body).toString(), "abcde");
  assert.deepEqual(source.events, [
    { status: "running", loaded: 0, size: 5 },
    { status: "done", loaded: 5, size: 5 },
  ]);
});

test("an offset ticket sends exactly the remainder and reports cumulative progress", async () => {
  const source = fakeDownload(5n);
  source.download.offset = 2;
  const connection = new PassThrough();
  const manager = transferManager(connection);
  const url = manager.offer(source.download);
  const response = new TestResponse();
  const serving = manager.serve(request(url, "bytes=2-"), response as unknown as ServerResponse);
  connection.end(Buffer.from("cde"));
  await serving;
  assert.equal(response.statusCode, 206);
  assert.equal(response.headers?.["Content-Range"], "bytes 2-4/5");
  assert.equal(response.headers?.["Content-Length"], "3");
  assert.equal(Buffer.concat(response.body).toString(), "cde");
  assert.deepEqual(source.events, [
    { status: "running", loaded: 2, size: 5 },
    { status: "done", loaded: 5, size: 5 },
  ]);
});

test("a mismatched HTTP range cannot open the TeamSpeak transfer", async () => {
  const source = fakeDownload(7n);
  source.download.offset = 3;
  let opened = false;
  const dial = async () => { opened = true; throw new Error("unexpected dial"); };
  const manager = new ChannelDownloads(dial);
  const response = new TestResponse();
  await manager.serve(request(manager.offer(source.download), "bytes=2-"), response as unknown as ServerResponse);
  assert.equal(response.statusCode, 416);
  assert.equal(response.headers?.["Content-Range"], "bytes */7");
  assert.equal(opened, false);
});

test("a short stream emits error and never reports done", async () => {
  const source = fakeDownload(5n);
  const connection = new PassThrough();
  const manager = transferManager(connection);
  const url = manager.offer(source.download);
  const response = new TestResponse();

  const serving = manager.serve(request(url), response as unknown as ServerResponse);
  connection.end(Buffer.from("abc"));

  assert.equal(await serving, true);
  assert.deepEqual(source.events, [
    { status: "running", loaded: 0, size: 5 },
    { status: "error", loaded: 3, size: 5 },
  ]);
});

test("cancelling an active transfer emits cancelled without a trailing error", async () => {
  const source = fakeDownload(5n);
  const connection = new PassThrough();
  const manager = transferManager(connection);
  const url = manager.offer(source.download);
  const response = new TestResponse();

  const serving = manager.serve(request(url), response as unknown as ServerResponse);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(source.events, [{ status: "running", loaded: 0, size: 5 }]);
  assert.equal(source.cancel(), true);

  assert.equal(await serving, true);
  assert.deepEqual(source.events, [
    { status: "running", loaded: 0, size: 5 },
    { status: "cancelled", loaded: 0, size: 5 },
  ]);
});

test("an offline ticket is rejected before any transfer event", async () => {
  const source = fakeDownload(5n);
  const manager = new ChannelDownloads();
  const url = manager.offer(source.download);
  source.setOnline(false);
  const response = new TestResponse();

  assert.equal(await manager.serve(request(url), response as unknown as ServerResponse), true);
  assert.equal(response.statusCode, 404);
  assert.deepEqual(source.events, []);
});
