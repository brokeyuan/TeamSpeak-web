import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import type { Client, CommandMiddleware, FileDownloadInfo } from "@honeybbq/teamspeak-client";
import { attachFileTransferInit, initChannelDownload, initChannelUpload } from "./file-transfer-init.js";

test("SDK download offset rewriting is isolated to the corresponding async command", async () => {
  const sent: string[] = [];
  const info: FileDownloadInfo = { fileTransferKey: "", size: 20n, clientFileTransferID: 1, serverFileTransferID: 2, port: 30_033 };
  const send = async (command: string) => { sent.push(command); };
  let wire = send;
  const client = {
    useCommandMiddleware(middleware: CommandMiddleware) {
      wire = middleware(send);
    },
    async fileTransferInitDownload(_channel: bigint, file: string) {
      await setImmediate();
      await wire("ftinitdownload name=" + file + " seekpos=0 return_code=2");
      await wire("ftgetfileinfo name=" + file + " seekpos=0");
      return info;
    },
  } as unknown as Client;
  attachFileTransferInit(client);
  await Promise.all([
    initChannelDownload(client, 1n, "/one", "", 3),
    initChannelDownload(client, 1n, "/two", "", 8),
    initChannelDownload(client, 1n, "/old", "", 0),
  ]);
  assert.deepEqual(sent, [
    "ftinitdownload name=/one seekpos=3 return_code=2",
    "ftgetfileinfo name=/one seekpos=0",
    "ftinitdownload name=/two seekpos=8 return_code=2",
    "ftgetfileinfo name=/two seekpos=0",
    "ftinitdownload name=/old seekpos=0 return_code=2",
    "ftgetfileinfo name=/old seekpos=0",
  ]);
});

test("resume modifies the upload option while keeping overwrite disabled", async () => {
  const sent: string[] = [];
  let wire = async (command: string) => { sent.push(command); };
  const client = {
    useCommandMiddleware(middleware: CommandMiddleware) {
      wire = middleware(wire);
    },
    async fileTransferInitUpload(_channel: bigint, file: string, _password: string, size: bigint, overwrite: boolean) {
      await setImmediate();
      await wire("ftinitupload name=" + file + " size=" + size + " overwrite=" + Number(overwrite) + " resume=0 return_code=3");
    },
  } as unknown as Client;
  attachFileTransferInit(client);
  await Promise.all([
    initChannelUpload(client, 1n, "/partial", "", 40n, true),
    initChannelUpload(client, 1n, "/new", "", 80n, false),
  ]);
  assert.deepEqual(sent, [
    "ftinitupload name=/partial size=40 overwrite=0 resume=1 return_code=3",
    "ftinitupload name=/new size=80 overwrite=0 resume=0 return_code=3",
  ]);
});
