import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer, request as requestHttp } from "node:http";
import { createServer as createTcpServer, type AddressInfo } from "node:net";
import test from "node:test";
import { listenForFetch } from "../test-helpers/listen-for-fetch.js";
import { FileTransferError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import {
  AvatarOperationGate,
  AvatarError,
  AvatarUploads,
  MAX_AVATAR_BYTES,
  AVATAR_UPLOAD_NAME,
  classifyAvatarError,
  avatarDigest,
  avatarImageType,
  avatarStoredName,
  deleteClientAvatar,
  readAvatarSizeLimit,
  readOwnClientIdentity,
  uploadClientAvatar,
  type AvatarContentType,
  type AvatarUpload,
} from "./avatar-uploads.js";

const UID = "KqXRNkJgnzjGFbp0GTCPJN1ODJY=";
const CLID = 2392;
const KEY = "fixture-avatar-transfer-key";
const png = (suffix = "avatar") => Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from(suffix),
]);
const jpeg = (suffix = "avatar") => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(suffix)]);
const ownClientInfo = (uid = UID) => [{
  client_id: String(CLID),
  client_channel_id: "1",
  client_database_id: "2104",
  client_unique_identifier: uid,
}];

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function startPut(url: string, length: number) {
  let resolveResponse!: (response: import("node:http").IncomingMessage) => void;
  let rejectResponse!: (error: Error) => void;
  const response = new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
    resolveResponse = resolve;
    rejectResponse = reject;
  });
  const req = requestHttp(url, {
    method: "PUT",
    headers: { "Content-Length": String(length) },
  }, resolveResponse);
  req.on("error", rejectResponse);
  return { req, response };
}

test("sniffs only PNG and JPEG signatures", () => {
  assert.equal(avatarImageType(png()), "image/png");
  assert.equal(avatarImageType(jpeg()), "image/jpeg");
  assert.equal(avatarImageType(Buffer.from("GIF89a....")), undefined);
  assert.equal(avatarImageType(Buffer.from([0x89, 0x50])), undefined);
  assert.equal(avatarImageType(Buffer.alloc(0)), undefined);
});

test("maps TeamSpeak avatar negotiation failures into bridge categories", () => {
  assert.equal(classifyAvatarError(new ServerError("2565", "invalid size")), "invalid");
  assert.equal(classifyAvatarError(new FileTransferError("avatar upload failed (status=2565)")), "invalid");
  assert.equal(classifyAvatarError(new ServerError("2049", "invalid permissions")), "denied");
  assert.equal(classifyAvatarError(new AvatarError("unavailable")), "unavailable");
});

test("avatar operation gate serializes commands and revokes older generations", async () => {
  const gate = new AvatarOperationGate();
  const release = deferred<void>();
  const events: string[] = [];
  const first = gate.enqueue(async () => {
    events.push("first-start");
    await release.promise;
    events.push("first-end");
  });
  const second = gate.enqueue(async () => {
    events.push("second");
  });
  await Promise.resolve();
  assert.deepEqual(events, ["first-start"]);
  release.resolve(undefined);
  await Promise.all([first, second]);
  assert.deepEqual(events, ["first-start", "first-end", "second"]);

  const older = gate.begin();
  const newer = gate.begin();
  assert.equal(older.isCurrent(), false);
  assert.equal(older.signal.aborted, true);
  assert.equal(newer.isCurrent(), true);
  gate.invalidate();
  assert.equal(newer.isCurrent(), false);
  assert.equal(newer.signal.aborted, true);
});

test("avatar publication is serialized by TeamSpeak UID across browser sessions", { timeout: 5000 }, async () => {
  const firstContents = png("first-session");
  const secondContents = png("second-session");
  const listener = createTcpServer(socket => socket.resume());
  await once(listener.listen(0, "127.0.0.1"), "listening");
  const listenedPort = (listener.address() as AddressInfo).port;
  const firstStarted = deferred<void>();
  const releaseFirst = deferred<void>();
  const events: string[] = [];
  const makeClient = (
    name: string,
    initialFlag: string,
    blockInitialization: boolean,
  ) => {
    let flag = initialFlag;
    return {
      execCommandWithResponse: async (command: string) => {
        assert.equal(command, `clientinfo clid=${CLID}`);
        return [{ ...ownClientInfo()[0], client_flag_avatar: flag }];
      },
      clientID: () => CLID,
      execCommand: async (command: string) => {
        events.push(`${name}:${command.split(" ", 1)[0]}`);
        if (command.startsWith("clientupdate client_flag_avatar=")) {
          flag = command.slice("clientupdate client_flag_avatar=".length);
        } else if (command.startsWith("ftdeletefile ")) {
          flag = "";
        }
      },
      fileTransferInitUpload: async () => {
        events.push(`${name}:init`);
        if (blockInitialization) {
          firstStarted.resolve(undefined);
          await releaseFirst.promise;
        }
        return {
          port: listenedPort, fileTransferKey: KEY, seekPosition: 0n,
          clientFileTransferID: 1, serverFileTransferID: 9,
        };
      },
    } as unknown as Client;
  };
  const firstClient = makeClient("first", "", true);
  const secondClient = makeClient("second", "", false);
  try {
    const firstUpload = uploadClientAvatar(firstClient, firstContents, {
      host: "127.0.0.1",
      contentType: "image/png",
      expectedUid: UID,
    });
    await firstStarted.promise;
    const secondUpload = uploadClientAvatar(secondClient, secondContents, {
      host: "127.0.0.1",
      contentType: "image/png",
      expectedUid: UID,
    });
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.deepEqual(events, ["first:init"]);
    releaseFirst.resolve(undefined);
    await Promise.all([firstUpload, secondUpload]);
    assert.deepEqual(events, [
      "first:init",
      "first:clientupdate",
      "second:init",
      "second:clientupdate",
    ]);
  } finally {
    listener.close();
  }
});

test("derives the stored and upload avatar names", () => {
  assert.equal(AVATAR_UPLOAD_NAME, "/avatar_");
  const stored = avatarStoredName(UID);
  assert.ok(stored);
  // 20 bytes of SHA-1 UID on TeamSpeak 3: two letters per byte.
  assert.equal(stored.length, "avatar_".length + 40);
  assert.match(stored, /^avatar_[a-p]+$/);
  // TeamSpeak 6 identities can use a 32-byte digest.
  const storedTs6 = avatarStoredName(Buffer.alloc(32, 0xab).toString("base64"));
  assert.ok(storedTs6);
  assert.equal(storedTs6.length, "avatar_".length + 64);
  assert.match(storedTs6, /^avatar_[a-p]+$/);
  assert.equal(avatarStoredName("not base64!"), undefined);
});

test("upload body is validated, then handed to commit with its MD5", { timeout: 5000 }, async () => {
  const uploads = new AvatarUploads();
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  try {
    const contents = png();
    let received: Buffer | undefined;
    let type: AvatarContentType | undefined;
    const url = origin + uploads.offer({
      owner: {},
      size: contents.length,
      contentType: "image/png",
      online: () => true,
      async commit(data, committed) {
        received = data;
        type = committed;
        return avatarDigest(data);
      },
    } satisfies AvatarUpload);

    const response = await fetch(url, { method: "PUT", body: contents });
    assert.equal(response.status, 200);
    const body = await response.json() as { md5: string; size: number; contentType: string };
    assert.equal(body.md5, avatarDigest(contents));
    assert.equal(body.size, contents.length);
    assert.equal(body.contentType, "image/png");
    assert.deepEqual(received, contents);
    assert.equal(type, "image/png");

    const replay = await fetch(url, { method: "PUT", body: contents });
    assert.equal(replay.status, 404);
    await replay.text();
  } finally {
    http.close();
    http.closeAllConnections();
  }
});

test("a ticket is refused when the bytes are not the declared image type", { timeout: 5000 }, async () => {
  const uploads = new AvatarUploads();
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  try {
    const contents = Buffer.from("GIF89a-not-an-avatar");
    let committed = false;
    const url = origin + uploads.offer({
      owner: {},
      size: contents.length,
      contentType: "image/png",
      online: () => true,
      async commit() {
        committed = true;
        return avatarDigest(contents);
      },
    });
    const response = await fetch(url, { method: "PUT", body: contents });
    assert.equal(response.status, 415);
    assert.equal((await response.json() as { fileError: string }).fileError, "invalid");
    assert.equal(committed, false);
  } finally {
    http.close();
    http.closeAllConnections();
  }
});

test("a ticket rejects a body that does not match the declared size", { timeout: 5000 }, async () => {
  const uploads = new AvatarUploads();
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  try {
    const url = origin + uploads.offer({
      owner: {},
      size: 64,
      contentType: "image/png",
      online: () => true,
      async commit() { assert.fail("a short body was committed"); },
    });
    const response = await fetch(url, { method: "PUT", body: png() });
    assert.equal(response.status, 400);
    assert.equal((await response.json() as { fileError: string }).fileError, "invalid");
  } finally {
    http.close();
    http.closeAllConnections();
  }
});

test("ticket failures keep their TeamSpeak error category", { timeout: 5000 }, async () => {
  const uploads = new AvatarUploads();
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  try {
    const contents = png();
    const url = origin + uploads.offer({
      owner: {},
      size: contents.length,
      contentType: "image/png",
      online: () => true,
      async commit() { throw new AvatarError("denied"); },
    });
    const response = await fetch(url, { method: "PUT", body: contents });
    assert.equal(response.status, 403);
    assert.equal((await response.json() as { fileError: string }).fileError, "denied");

    const offline = origin + uploads.offer({
      owner: {},
      size: contents.length,
      contentType: "image/png",
      online: () => false,
      async commit() { assert.fail("an offline ticket was committed"); },
    });
    const refused = await fetch(offline, { method: "PUT", body: contents });
    assert.equal(refused.status, 404);
    await refused.text();
  } finally {
    http.close();
    http.closeAllConnections();
  }
});

test("uploadClientAvatar retries file verification, streams the bytes and sets the flag", { timeout: 5000 }, async () => {
  const contents = png("uploaded");
  const received = deferred<Buffer>();
  const chunks: Buffer[] = [];
  const listener = createTcpServer(socket => {
    socket.on("data", (chunk: Buffer) => chunks.push(chunk));
    socket.on("end", () => received.resolve(Buffer.concat(chunks)));
  });
  await once(listener.listen(0, "127.0.0.1"), "listening");
  const listenedPort = (listener.address() as AddressInfo).port;
  const commands: string[] = [];
  const upgrades: unknown[][] = [];
  let publishedFlag = "";
  let avatarFlagReads = 0;
  const client = {
    execCommandWithResponse: async (command: string) => {
      if (command === `clientinfo clid=${CLID}`) {
        if (publishedFlag) {
          avatarFlagReads++;
          if (avatarFlagReads === 1) return [{ ...ownClientInfo()[0], client_flag_avatar: "" }];
        }
        return [{ ...ownClientInfo()[0], client_flag_avatar: publishedFlag }];
      }
      return [];
    },
    clientID: () => CLID,
    execCommand: async (command: string) => {
      commands.push(command);
      if (command.startsWith("clientupdate client_flag_avatar=")) {
        publishedFlag = command.slice("clientupdate client_flag_avatar=".length);
      }
    },
    fileTransferInitUpload: async (
      channel: bigint, path: string, password: string, size: bigint, overwrite: boolean,
    ) => {
      upgrades.push([channel, path, password, size, overwrite]);
      return {
        port: listenedPort, fileTransferKey: KEY, seekPosition: 0n,
        clientFileTransferID: 1, serverFileTransferID: 9,
      };
    },
  } as unknown as Client;
  try {
    const md5 = await uploadClientAvatar(client, contents, {
      host: "127.0.0.1",
      contentType: "image/png",
      expectedUid: UID,
    });
    assert.equal(md5, avatarDigest(contents));
    assert.deepEqual(upgrades, [[0n, "/avatar_", "", BigInt(contents.length), true]]);
    assert.equal(avatarFlagReads, 2);
    assert.deepEqual(commands, ["clientupdate client_flag_avatar=" + md5]);
    assert.deepEqual(await received.promise, Buffer.concat([Buffer.from(KEY), contents]));
  } finally {
    listener.close();
  }
});

test("uploadClientAvatar reports an unknown outcome when its lease is revoked during publish", { timeout: 5000 }, async () => {
  const contents = png("revoked");
  const listener = createTcpServer(socket => socket.resume());
  await once(listener.listen(0, "127.0.0.1"), "listening");
  const listenedPort = (listener.address() as AddressInfo).port;
  const controller = new AbortController();
  const commands: string[] = [];
  let publishedFlag = "";
  const client = {
    execCommandWithResponse: async (command: string) => {
      if (command === `clientinfo clid=${CLID}`) {
        return [{ ...ownClientInfo()[0], client_flag_avatar: publishedFlag }];
      }
      return [];
    },
    clientID: () => CLID,
    execCommand: async (command: string) => {
      commands.push(command);
      if (command.startsWith("clientupdate ")) {
        publishedFlag = command.slice("clientupdate client_flag_avatar=".length);
        controller.abort();
      }
    },
    fileTransferInitUpload: async () => ({
      port: listenedPort, fileTransferKey: KEY, seekPosition: 0n,
      clientFileTransferID: 1, serverFileTransferID: 9,
    }),
  } as unknown as Client;
  try {
    await assert.rejects(
      uploadClientAvatar(client, contents, {
        host: "127.0.0.1",
        contentType: "image/png",
        expectedUid: UID,
        signal: controller.signal,
      }),
      (error: unknown) => error instanceof AvatarError && error.failure === "outcomeUnknown",
    );
    assert.deepEqual(commands, [`clientupdate client_flag_avatar=${avatarDigest(contents)}`]);
    assert.equal(commands.some(command => command.startsWith("ftdeletefile ")), false);
    assert.equal(publishedFlag, avatarDigest(contents));
    assert.equal(commands.some(command => command.startsWith("ftstop ")), false);
  } finally {
    listener.close();
  }
});

test("uploadClientAvatar reports an unknown outcome when a newer avatar replaces its target", { timeout: 5000 }, async () => {
  const contents = png("newer-than-rollback");
  const md5 = avatarDigest(contents);
  const listener = createTcpServer(socket => socket.resume());
  await once(listener.listen(0, "127.0.0.1"), "listening");
  const listenedPort = (listener.address() as AddressInfo).port;
  const commands: string[] = [];
  let currentFlag = "";
  const client = {
    execCommandWithResponse: async (command: string) => {
      assert.equal(command, `clientinfo clid=${CLID}`);
      return [{ ...ownClientInfo()[0], client_flag_avatar: currentFlag }];
    },
    clientID: () => CLID,
    execCommand: async (command: string) => {
      commands.push(command);
      if (command === `clientupdate client_flag_avatar=${md5}`) {
        currentFlag = "newer-avatar-md5";
      }
    },
    fileTransferInitUpload: async () => ({
      port: listenedPort, fileTransferKey: KEY, seekPosition: 0n,
      clientFileTransferID: 1, serverFileTransferID: 9,
    }),
  } as unknown as Client;
  try {
    await assert.rejects(
      uploadClientAvatar(client, contents, {
        host: "127.0.0.1",
        contentType: "image/png",
        expectedUid: UID,
        verificationTimeoutMs: 10,
        verificationIntervalMs: 5,
      }),
      (error: unknown) => error instanceof AvatarError && error.failure === "outcomeUnknown",
    );
    assert.deepEqual(commands, [`clientupdate client_flag_avatar=${md5}`]);
    assert.equal(currentFlag, "newer-avatar-md5");
  } finally {
    listener.close();
  }
});

test("uploadClientAvatar reports an unknown outcome when clientupdate throws after the server applied it", { timeout: 5000 }, async () => {
  const contents = png("throw-after-publish");
  const md5 = avatarDigest(contents);
  const listener = createTcpServer(socket => socket.resume());
  await once(listener.listen(0, "127.0.0.1"), "listening");
  const listenedPort = (listener.address() as AddressInfo).port;
  const commands: string[] = [];
  let currentFlag = "";
  const client = {
    execCommandWithResponse: async (command: string) => {
      assert.equal(command, `clientinfo clid=${CLID}`);
      return [{ ...ownClientInfo()[0], client_flag_avatar: currentFlag }];
    },
    clientID: () => CLID,
    execCommand: async (command: string) => {
      commands.push(command);
      if (command === `clientupdate client_flag_avatar=${md5}`) {
        currentFlag = md5;
        throw new ServerError("2052", "response was lost after the command was applied");
      }
    },
    fileTransferInitUpload: async () => ({
      port: listenedPort, fileTransferKey: KEY, seekPosition: 0n,
      clientFileTransferID: 1, serverFileTransferID: 9,
    }),
  } as unknown as Client;
  try {
    await assert.rejects(
      uploadClientAvatar(client, contents, {
        host: "127.0.0.1",
        contentType: "image/png",
        expectedUid: UID,
      }),
      (error: unknown) => error instanceof AvatarError && error.failure === "outcomeUnknown",
    );
    assert.deepEqual(commands, [`clientupdate client_flag_avatar=${md5}`]);
    assert.equal(commands.some(command => command.startsWith("ftdeletefile ")), false);
    assert.equal(currentFlag, md5);
  } finally {
    listener.close();
  }
});

test("uploadClientAvatar verification failure with an external replacement flag does not delete", { timeout: 5000 }, async () => {
  const contents = png("rollback");
  const md5 = avatarDigest(contents);
  const externalFlag = "external-replacement-md5";
  const listener = createTcpServer(socket => socket.resume());
  await once(listener.listen(0, "127.0.0.1"), "listening");
  const listenedPort = (listener.address() as AddressInfo).port;
  const commands: string[] = [];
  let avatarFlag = "";
  let reportedFlag = "";
  const client = {
    execCommandWithResponse: async (command: string) => {
      assert.equal(command, `clientinfo clid=${CLID}`);
      return [{
        ...ownClientInfo()[0],
        client_flag_avatar: reportedFlag,
      }];
    },
    clientID: () => CLID,
    execCommand: async (command: string) => {
      commands.push(command);
      if (command === `clientupdate client_flag_avatar=${md5}`) {
        avatarFlag = externalFlag;
        reportedFlag = externalFlag;
      }
    },
    fileTransferInitUpload: async () => ({
      port: listenedPort, fileTransferKey: KEY, seekPosition: 0n,
      clientFileTransferID: 1, serverFileTransferID: 9,
    }),
  } as unknown as Client;
  try {
    await assert.rejects(
      uploadClientAvatar(client, contents, {
        host: "127.0.0.1",
        contentType: "image/png",
        expectedUid: UID,
        verificationTimeoutMs: 20,
        verificationIntervalMs: 5,
      }),
      (error: unknown) => error instanceof AvatarError && error.failure === "outcomeUnknown",
    );
    assert.deepEqual(commands, [`clientupdate client_flag_avatar=${md5}`]);
    assert.equal(commands.some(command => command.startsWith("ftdeletefile ")), false);
    assert.equal(avatarFlag, externalFlag);
    assert.equal(reportedFlag, externalFlag);
  } finally {
    listener.close();
  }
});

test("uploadClientAvatar refuses unsupported bytes before negotiating", { timeout: 5000 }, async () => {
  const commands: string[] = [];
  const client = {
    execCommandWithResponse: async () => [],
    execCommand: async (command: string) => { commands.push(command); },
    fileTransferInitUpload: async () => {
      assert.fail("an unsupported image was negotiated");
    },
  } as unknown as Client;
  await assert.rejects(
    uploadClientAvatar(client, Buffer.from("GIF89a"), { host: "127.0.0.1" }),
    (error: unknown) => error instanceof AvatarError && error.failure === "invalid",
  );
  assert.deepEqual(commands, []);
});

test("uploadClientAvatar refuses a changed client identity before negotiating", async () => {
  const commands: string[] = [];
  const client = {
    execCommandWithResponse: async (command: string) => {
      assert.equal(command, `clientinfo clid=${CLID}`);
      return ownClientInfo();
    },
    clientID: () => CLID,
    execCommand: async (command: string) => { commands.push(command); },
    fileTransferInitUpload: async () => {
      assert.fail("an avatar was negotiated for a changed identity");
    },
  } as unknown as Client;
  await assert.rejects(
    uploadClientAvatar(client, png(), {
      host: "127.0.0.1",
      contentType: "image/png",
      expectedUid: "AAAAAAAAAAAAAAAAAAAAAA==",
    }),
    (error: unknown) => error instanceof AvatarError && error.failure === "unavailable",
  );
  assert.deepEqual(commands, []);
});

test("a queued avatar deletion checks its lease and live identity before sending", { timeout: 5000 }, async () => {
  const started = deferred<void>();
  const release = deferred<void>();
  let deletes = 0;
  const client = {
    clientID: () => CLID,
    execCommandWithResponse: async () => [{ ...ownClientInfo()[0], client_flag_avatar: "" }],
    execCommand: async () => {
      deletes++;
      started.resolve();
      await release.promise;
    },
  } as unknown as Client;
  const first = deleteClientAvatar(client, { expectedUid: UID });
  await started.promise;
  const controller = new AbortController();
  const second = deleteClientAvatar(client, { expectedUid: UID, signal: controller.signal });
  controller.abort();
  release.resolve();
  await Promise.all([first, assert.rejects(second, { failure: "unavailable" })]);
  await assert.rejects(deleteClientAvatar(client, { expectedUid: "another-identity" }), { failure: "unavailable" });
  assert.equal(deletes, 1);
});

test("deleteClientAvatar uses the measured removal command and tolerates a missing avatar", async () => {
  const commands: string[] = [];
  let avatarFlag = avatarDigest(png());
  const client = {
    execCommand: async (command: string) => {
      commands.push(command);
      avatarFlag = "";
    },
    execCommandWithResponse: async (command: string) => {
      assert.equal(command, `clientinfo clid=${CLID}`);
      return [{ ...ownClientInfo()[0], client_flag_avatar: avatarFlag }];
    },
    clientID: () => CLID,
  } as unknown as Client;
  assert.equal(await deleteClientAvatar(client), true);
  // `cpw` is required by the server even when empty, otherwise 1539.
  assert.deepEqual(commands, ["ftdeletefile cid=0 cpw= name=\\/avatar_"]);

  const missing = {
    execCommandWithResponse: async () => [{ ...ownClientInfo()[0], client_flag_avatar: "" }],
    execCommand: async () => { throw new ServerError("2051", "file not found"); },
    clientID: () => CLID,
  } as unknown as Client;
  assert.equal(await deleteClientAvatar(missing), false);

  // The reference SDK's removeAvatar treats 2054 as "no avatar there".
  const absent = {
    execCommandWithResponse: async () => [{ ...ownClientInfo()[0], client_flag_avatar: "" }],
    execCommand: async () => { throw new ServerError("2054", "invalid path"); },
    clientID: () => CLID,
  } as unknown as Client;
  assert.equal(await deleteClientAvatar(absent), false);
  // ...but on the upload path a malformed path is still an invalid request.
  assert.equal(classifyAvatarError(new ServerError("2054", "invalid path")), "invalid");

  const denied = {
    execCommandWithResponse: async () => [{ ...ownClientInfo()[0] }],
    execCommand: async () => { throw new ServerError("2568", "insufficient permissions"); },
    clientID: () => CLID,
  } as unknown as Client;
  await assert.rejects(deleteClientAvatar(denied), ServerError);

  const ioFailure = {
    execCommandWithResponse: async () => [{ ...ownClientInfo()[0] }],
    execCommand: async () => { throw new ServerError("2052", "file input/output error"); },
    clientID: () => CLID,
  } as unknown as Client;
  await assert.rejects(
    deleteClientAvatar(ioFailure),
    (error: unknown) => classifyAvatarError(error) === "unavailable",
  );

  const staleFlag = {
    execCommandWithResponse: async () => [{
      ...ownClientInfo()[0],
      client_flag_avatar: avatarDigest(png()),
    }],
    execCommand: async () => { throw new ServerError("2051", "file not found"); },
    clientID: () => CLID,
  } as unknown as Client;
  await assert.rejects(
    deleteClientAvatar(staleFlag),
    (error: unknown) => error instanceof AvatarError && error.failure === "outcomeUnknown",
  );
});

test("deleteClientAvatar reports an unknown outcome when TS3 does not clear the flag", async () => {
  const md5 = avatarDigest(png());
  const client = {
    execCommand: async () => {},
    execCommandWithResponse: async () => [{
      ...ownClientInfo()[0],
      client_flag_avatar: md5,
    }],
    clientID: () => CLID,
  } as unknown as Client;
  await assert.rejects(
    deleteClientAvatar(client, { verificationTimeoutMs: 20, verificationIntervalMs: 5 }),
    (error: unknown) => error instanceof AvatarError && error.failure === "outcomeUnknown",
  );
});

for (const [label, rows] of [
  ["an empty row list", []],
  ["an empty row", [{}]],
  ["a row without client_flag_avatar", ownClientInfo()],
] as const) {
  test(`deleteClientAvatar reports an unknown outcome for ${label}`, async () => {
    let reads = 0;
    const client = {
      execCommand: async () => {},
      execCommandWithResponse: async () => {
        reads++;
        return reads === 1 ? ownClientInfo() : [...rows];
      },
      clientID: () => CLID,
    } as unknown as Client;
    await assert.rejects(
      deleteClientAvatar(client, { verificationTimeoutMs: 5, verificationIntervalMs: 100 }),
      (error: unknown) => error instanceof AvatarError && error.failure === "outcomeUnknown",
    );
  });
}

test("readAvatarSizeLimit maps the permission value", async () => {
  const identity = { uid: UID, databaseId: "2104", clientId: "2392", channelId: "1" };
  const commands: string[] = [];
  const value = (rows: Record<string, string>[]) => ({
    execCommandWithResponse: async (command: string) => {
      commands.push(command);
      return rows;
    },
  } as unknown as Client);
  assert.equal(await readAvatarSizeLimit(value([
    { permsid: "i_client_max_avatar_filesize", permvalue: "200000" },
  ]), identity), 200_000);
  assert.equal(await readAvatarSizeLimit(value([
    { permsid: "i_client_max_avatar_filesize", permvalue: "-1" },
  ]), identity), MAX_AVATAR_BYTES);
  assert.equal(await readAvatarSizeLimit(value([
    { permsid: "i_client_max_avatar_filesize", permvalue: "-2" },
  ]), identity), 0);
  assert.equal(await readAvatarSizeLimit(value([
    { permsid: "i_client_max_avatar_filesize", permvalue: "100000000" },
  ]), identity), MAX_AVATAR_BYTES);
  assert.equal(await readAvatarSizeLimit(value([
    { p: "178", v: "200000", n: "0", s: "0" },
    { p: "178", v: "200000", n: "0", s: "0" },
  ]), identity), 200_000);
  assert.equal(await readAvatarSizeLimit(value([
    { permsid: "i_client_max_avatar_filesize", permvalue: "200000", permnegated: "1" },
  ]), identity), 0);
  assert.equal(await readAvatarSizeLimit(value([]), identity), 0);
  assert.equal(
    commands.every(command =>
      command === "permoverview cid=1 cldbid=2104 permsid=i_client_max_avatar_filesize",
    ),
    true,
  );
});

test("readOwnClientIdentity requires the live client and database IDs", async () => {
  const client = {
    execCommandWithResponse: async () => [{
      client_id: String(CLID),
      client_channel_id: "1",
      client_unique_identifier: UID,
      client_database_id: "2104",
    }],
    clientID: () => CLID,
  } as unknown as Client;
  assert.deepEqual(await readOwnClientIdentity(client), {
    uid: UID,
    databaseId: "2104",
    clientId: "2392",
    channelId: "1",
  });

  const emptyChannel = {
    execCommandWithResponse: async () => [{
      client_id: String(CLID),
      client_channel_id: "",
      client_unique_identifier: UID,
      client_database_id: "2104",
    }],
    clientID: () => CLID,
    channelID: () => 73,
  } as unknown as Client;
  assert.equal((await readOwnClientIdentity(emptyChannel)).channelId, "73");

  const fallbackChannel = {
    execCommandWithResponse: async () => [{
      client_id: String(CLID),
      client_channel_id: "",
      cid: "71",
      client_unique_identifier: UID,
      client_database_id: "2104",
    }],
    clientID: () => CLID,
    channelID: () => 73,
  } as unknown as Client;
  assert.equal((await readOwnClientIdentity(fallbackChannel)).channelId, "71");

  const missingId = {
    execCommandWithResponse: async () => [{
      client_id: String(CLID),
      client_channel_id: "1",
      client_unique_identifier: UID,
    }],
    clientID: () => CLID,
  } as unknown as Client;
  await assert.rejects(
    readOwnClientIdentity(missingId),
    (error: unknown) => error instanceof AvatarError && error.failure === "unavailable",
  );
});

test("a JPEG avatar keeps the declared content type", { timeout: 5000 }, async () => {
  const contents = jpeg();
  let committedType: AvatarContentType | undefined;
  const uploads = new AvatarUploads();
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  try {
    const url = origin + uploads.offer({
      owner: {},
      size: contents.length,
      contentType: "image/jpeg",
      online: () => true,
      async commit(_data, type) {
        committedType = type;
        return avatarDigest(contents);
      },
    });
    const response = await fetch(url, { method: "PUT", body: contents });
    assert.equal(response.status, 200);
    await response.text();
    assert.equal(committedType, "image/jpeg");
  } finally {
    http.close();
    http.closeAllConnections();
  }
});

test("one session can have only one active avatar PUT", { timeout: 5000 }, async () => {
  const uploads = new AvatarUploads({ bodyTimeoutMs: 1000 });
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const contents = png("one-active");
  const owner = {};
  const upload = () => uploads.offer({
    owner,
    size: contents.length,
    contentType: "image/png",
    online: () => true,
    async commit(data) { return avatarDigest(data); },
  });
  try {
    const first = startPut(origin + upload(), contents.length);
    first.req.write(contents.subarray(0, 1));
    await new Promise(resolve => setTimeout(resolve, 20));

    const refused = await fetch(origin + upload(), { method: "PUT", body: contents });
    assert.equal(refused.status, 429);
    assert.equal((await refused.json() as { fileError: string }).fileError, "unavailable");

    first.req.end(contents.subarray(1));
    const firstResponse = await first.response;
    assert.equal(firstResponse.statusCode, 200);
    for await (const _chunk of firstResponse) {
      // Drain the successful response before closing the fixture server.
    }
  } finally {
    http.close();
    http.closeAllConnections();
  }
});

test("avatar PUT body timeout releases the session and global slot", { timeout: 5000 }, async () => {
  const uploads = new AvatarUploads({ bodyTimeoutMs: 40 });
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const contents = png("timeout");
  const owner = {};
  const upload = () => uploads.offer({
    owner,
    size: contents.length,
    contentType: "image/png",
    online: () => true,
    async commit(data) { return avatarDigest(data); },
  });
  try {
    const slow = startPut(origin + upload(), contents.length);
    slow.req.write(contents.subarray(0, 1));
    await new Promise(resolve => setTimeout(resolve, 100));

    const recovered = await fetch(origin + upload(), { method: "PUT", body: contents });
    assert.equal(recovered.status, 200);
    await recovered.text();
    slow.req.destroy();
    await slow.response.catch(() => undefined);
  } finally {
    http.close();
    http.closeAllConnections();
  }
});

test("avatar body timeout does not abort a slower TeamSpeak commit", { timeout: 5000 }, async () => {
  const uploads = new AvatarUploads({ bodyTimeoutMs: 40 });
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const contents = png("slow-commit");
  const url = origin + uploads.offer({
    owner: {},
    size: contents.length,
    contentType: "image/png",
    online: () => true,
    async commit(data) {
      await new Promise(resolve => setTimeout(resolve, 80));
      return avatarDigest(data);
    },
  });
  try {
    const response = await fetch(url, { method: "PUT", body: contents });
    assert.equal(response.status, 200);
    assert.equal((await response.json() as { md5: string }).md5, avatarDigest(contents));
  } finally {
    http.close();
    http.closeAllConnections();
  }
});

test("an aborted avatar request releases its owner before the body completes", { timeout: 5000 }, async () => {
  const uploads = new AvatarUploads({ bodyTimeoutMs: 1000 });
  const http = createHttpServer((req, res) => {
    void uploads.serve(req, res).then(handled => {
      if (!handled) res.writeHead(404).end();
    });
  });
  await listenForFetch(http);
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const contents = png("request-abort");
  const owner = {};
  const upload = () => uploads.offer({
    owner,
    size: contents.length,
    contentType: "image/png",
    online: () => true,
    async commit(data) { return avatarDigest(data); },
  });
  try {
    const abandoned = startPut(origin + upload(), contents.length);
    abandoned.req.write(contents.subarray(0, 1));
    await new Promise(resolve => setTimeout(resolve, 20));
    abandoned.req.destroy();
    await abandoned.response.catch(() => undefined);
    await new Promise(resolve => setTimeout(resolve, 20));

    const recovered = await fetch(origin + upload(), { method: "PUT", body: contents });
    assert.equal(recovered.status, 200);
    await recovered.text();
  } finally {
    http.close();
    http.closeAllConnections();
  }
});
