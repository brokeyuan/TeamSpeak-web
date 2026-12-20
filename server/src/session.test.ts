import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import {
  Client,
  CommandTimeoutError,
  Identity,
  ServerError,
  generateIdentity,
  getUidFromPublicKey,
  identityFromString,
} from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import { PacketFlags, PacketType } from "@honeybbq/teamspeak-client/transport";
import { executeWorkspaceAction, workspacePermissions } from "./workspace.js";
import { attachNeededPermissions, neededPermissionConnection } from "./needed-permissions.js";
import { attachWelcomeCapture } from "./welcome.js";
import { readVoiceRows } from "./voice-rows.js";
import type { ClientEntry, ClientMessage, ServerMessage } from "./protocol.js";
import {
  applyClientLeave,
  awayUpdateFailure,
  connectionEndpointScope,
  normalizePrivilegeKey,
  resolveIpv4,
  resolveVoiceTarget,
  ServerSnapshotOperationLedger,
  Session,
  shouldPromptForFirstJoinPrivilegeKey,
} from "./session.js";
import {
  serverSnapshotSchemaVersion,
  serverSnapshotType,
  type ServerSnapshotApplyResult,
  type ServerSnapshotDocument,
  type ServerSnapshotRevertResult,
} from "./server-snapshot.js";
import { sendWhisperVoice, validateWhisperGroupTarget } from "./whisper-voice.js";

function seedWorkspacePermissions(
  client: Client,
  values: Record<string, string>,
): void {
  const rows = Object.entries(values).map(([permsid, permvalue]) => ({
    permsid,
    permvalue,
  }));
  const catalog = {
    permissions: rows.map((row, index) => ({
      id: index + 1,
      name: row.permsid,
      description: row.permsid,
    })),
    groupEndIds: [],
  };
  const cache = attachNeededPermissions(client, undefined, async () => catalog);
  cache.state.seedCatalog(catalog);
  cache.state.observe("notifyclientneededpermissions", {
    permid: rows.map((_, index) => String(index + 1)).join(","),
    permvalue: rows.map(row => row.permvalue).join(","),
  });
}

test("numeric TeamSpeak server nicknames reach the SDK resolver intact", async () => {
  assert.equal(await resolveIpv4("1337"), "1337:9987");
  assert.equal(await resolveIpv4("1337:9991"), "1337:9991");
});

test("public gateway queues its own server and pins custom destinations to public IPs", async () => {
  const gateway = { host: "voice.example", target: "127.0.0.1:19985" };
  for (const input of ["voice.example", "VOICE.example:9987"]) {
    assert.deepEqual(await resolveVoiceTarget(input, gateway), { addr: gateway.target, useQueue: true });
  }
  assert.deepEqual(await resolveVoiceTarget("1.1.1.1:10022", gateway), { addr: "1.1.1.1:10022", useQueue: false });
  for (const input of ["localhost", "127.0.0.1:19985", "10.1.2.3", "169.254.169.254",
    "192.168.1.1", "224.0.0.1", "[::1]", "1337", "1.1.1.1:0", "1.1.1.1:65536"]) {
    await assert.rejects(resolveVoiceTarget(input, gateway), /IPv4/);
  }
  assert.equal((await resolveVoiceTarget(gateway.target)).addr, gateway.target);
});

test("private target access must be explicitly enabled for local development", async () => {
  const developmentGateway = {
    target: "127.0.0.1:19985",
    allowPrivateTargets: true,
  };
  assert.deepEqual(
    await resolveVoiceTarget("127.0.0.1:19985", developmentGateway),
    { addr: "127.0.0.1:19985", useQueue: false },
  );
  await assert.rejects(
    resolveVoiceTarget("127.0.0.1:19985", { target: developmentGateway.target }),
    /IPv4/,
  );
});

test("connection endpoint scopes normalize omitted and explicit default ports", async () => {
  const omitted = await resolveIpv4("127.0.0.1");
  const explicit = await resolveIpv4("127.0.0.1:9987");

  assert.equal(omitted, "127.0.0.1:9987");
  assert.equal(explicit, omitted);
  assert.equal(connectionEndpointScope(omitted), connectionEndpointScope(explicit));
  assert.match(connectionEndpointScope(omitted), /^[a-f0-9]{64}$/);
});

test("normalizes only an optional token prefix and enforces the native 40-character limit", () => {
  assert.equal(normalizePrivilegeKey(" token=native-key "), "native-key");
  assert.equal(normalizePrivilegeKey("token=token=later"), "token=later");
  assert.equal(normalizePrivilegeKey("x".repeat(40)), "x".repeat(40));
  for (const value of ["", "token=", "x".repeat(41), "line\nbreak", null]) {
    assert.equal(normalizePrivilegeKey(value), null);
  }
});

test("session duplicate privilege-key result preserves code 2561 without echoing the key", async t => {
  const { session, replies, connectedClient } = await connectForClientEvents(t);
  const secret = "already-used-session-token";
  connectedClient._markConnected();
  t.mock.method(Client.prototype, "execCommand", async function execCommand() {
    throw new ServerError("2561", "duplicate privilege key");
  });

  await session.handleMessage({
    type: "privilegeKey",
    requestId: 77,
    key: secret,
  });

  const result = replies.find(message => message.type === "privilegeKeyResult");
  assert.deepEqual(result, {
    type: "privilegeKeyResult",
    requestId: 77,
    success: true,
    outcome: "duplicate",
    code: 2561,
  });
  assert.equal(JSON.stringify(result).includes(secret), false);
});

test("requires the original first-join prompt condition and missing modify-name power", () => {
  const permissions = new Map([["b_virtualserver_modify_name", 0]]);
  assert.equal(shouldPromptForFirstJoinPrivilegeKey({ askForPrivilegeKey: true }, permissions), true);
  assert.equal(shouldPromptForFirstJoinPrivilegeKey({
    askForPrivilegeKey: true,
  }, new Map([["b_virtualserver_modify_name", 1]])), false);
  assert.equal(shouldPromptForFirstJoinPrivilegeKey({
    askForPrivilegeKey: false,
  }, permissions), false);
  assert.equal(shouldPromptForFirstJoinPrivilegeKey({
    askForPrivilegeKey: true,
  }, null), false);
});

test("connect rejects a missing nickname before the voice client is initialized", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });

  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: undefined as unknown as string,
  });

  assert.deepEqual(replies, [{
    type: "connectFailed",
    message: "A nickname is required",
    category: "initialization",
    retryable: true,
    passwordRequired: false,
    serverRejected: false,
    address: "127.0.0.1:9987",
  }]);
});

test("relays native connection ban details for error 3329", async t => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });
  t.mock.method(Client.prototype, "connect", async function connect() {});
  t.mock.method(
    Client.prototype,
    "waitConnected",
    async function waitConnected(this: Client, signal?: AbortSignal) {
      this.handler.onPacket?.({
        id: 0,
        clientID: 42,
        generationID: 0,
        receivedAt: Date.now(),
        typeFlagged: 2,
        data: Buffer.from(
          "error id=3329 msg=connect\\sfailed extra_msg=You\\sare\\sbanned\\sfor\\s1a\\s2d\\s03:04:05.\\sReason:\\s\"QA\\sban\"",
        ),
      } as Packet);
      throw signal?.reason ?? new Error("connection aborted");
    },
  );
  t.mock.method(Client.prototype, "disconnect", async function disconnect() {});
  t.after(() => session.close());

  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Banned connection test",
    identity: generateIdentity(0).toString(),
  });

  assert.deepEqual(replies, [{
    type: "connectFailed",
    message: "connect failed",
    code: 3329,
    extraMessage: "You are banned for 1a 2d 03:04:05. Reason: \"QA ban\"",
    category: "server-rejected",
    retryable: false,
    passwordRequired: false,
    serverRejected: true,
    address: "127.0.0.1:9987",
    ban: {
      duration: 365 * 86400 + 2 * 86400 + 3 * 3600 + 4 * 60 + 5,
      permanent: false,
      isAntiflood: false,
      reason: "QA ban",
    },
  }]);
});

test("keeps a 3329 connectFailed when the SDK emits disconnected during initialization", async t => {
  const replies: ServerMessage[] = [];
  const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });
  t.mock.method(Client.prototype, "connect", async function connect() {});
  t.mock.method(
    Client.prototype,
    "on",
    function on(this: Client, event: string, handler: (...args: unknown[]) => void) {
      handlers.set(event, [...(handlers.get(event) ?? []), handler]);
      return this;
    } as typeof Client.prototype.on,
  );
  t.mock.method(
    Client.prototype,
    "waitConnected",
    async function waitConnected(this: Client, signal?: AbortSignal) {
      this.handler.onPacket?.({
        id: 0,
        clientID: 42,
        generationID: 0,
        receivedAt: Date.now(),
        typeFlagged: 2,
        data: Buffer.from(
          "error id=3329 msg=connect\\sfailed extra_msg=You\\sare\\sbanned.\\sReason:\\s\"QA\\sban\"",
        ),
      } as Packet);
      for (const handler of handlers.get("disconnected") ?? []) handler(undefined);
      throw signal?.reason ?? new Error("connection aborted");
    },
  );
  t.mock.method(Client.prototype, "disconnect", async function disconnect() {});
  t.after(() => session.close());

  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Banned initialization test",
    identity: generateIdentity(0).toString(),
  });

  assert.equal(replies.length, 1);
  assert.equal(replies[0]?.type, "connectFailed");
  assert.equal(
    replies[0]?.type === "connectFailed" ? replies[0].code : undefined,
    3329,
  );
  assert.equal(
    replies[0]?.type === "connectFailed" ? replies[0].ban?.reason : undefined,
    "QA ban",
  );
  assert.equal(
    replies[0]?.type === "connectFailed" ? replies[0].ban?.permanent : undefined,
    true,
  );
});

async function connectForIdentityTest(
  t: TestContext,
  identity: Identity,
): Promise<{ session: Session; replies: ServerMessage[] }> {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });
  t.mock.method(Client.prototype, "connect", async function connect() {});
  t.mock.method(Client.prototype, "waitConnected", async function waitConnected() {});
  t.mock.method(Client.prototype, "disconnect", async function disconnect() {});
  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Identity test",
    identity: identity.toString(),
  });
  return { session, replies };
}

async function connectForClientEvents(
  t: TestContext,
  connectOverrides: Partial<Extract<ClientMessage, { type: "connect" }>> = {},
) {
  const replies: ServerMessage[] = [];
  const binary: Uint8Array[] = [];
  const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
  let connectedClient: Client | undefined;
  const connectedClients: Client[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary(data) {
      binary.push(Uint8Array.from(data));
    },
    close() {},
  });
  t.mock.method(Client.prototype, "connect", async function connect(this: Client) {
    connectedClient = this;
    connectedClients.push(this);
  });
  t.mock.method(Client.prototype, "waitConnected", async function waitConnected() {});
  t.mock.method(Client.prototype, "disconnect", async function disconnect() {});
  t.mock.method(Client.prototype, "clientID", function clientID() {
    return 42;
  });
  t.mock.method(Client.prototype, "channelID", function channelID() {
    return 1n;
  });
  t.mock.method(
    Client.prototype,
    "on",
    function on(this: Client, event: string, handler: (...args: unknown[]) => void) {
      handlers.set(event, [...(handlers.get(event) ?? []), handler]);
      return this;
    } as typeof Client.prototype.on,
  );
  t.after(() => session.close());
  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Client event test",
    identity: generateIdentity(0).toString(),
    ...connectOverrides,
  });
  assert.ok(connectedClient);
  Object.defineProperty(connectedClient, "status", {
    value: 2,
    configurable: true,
  });
  const feed = (text: string) => connectedClient!.handler.onPacket?.({
    id: 0,
    clientID: 42,
    generationID: 0,
    receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from(text),
  } as Packet);
  const emit = (event: string, payload: unknown) => {
    for (const handler of handlers.get(event) ?? []) handler(payload);
  };
  return { session, replies, binary, feed, emit, connectedClient, connectedClients };
}

function inboundVoicePacket(
  clientId: number,
  sequence: number,
  codec = 4,
  opus: number[] = [8, 7],
  whisper = false,
): Packet {
  const data = new Uint8Array(5 + opus.length);
  const view = new DataView(data.buffer);
  view.setUint16(0, sequence, false);
  view.setUint16(2, clientId, false);
  data[4] = codec;
  data.set(opus, 5);
  return {
    id: sequence,
    clientID: 0,
    generationID: 0,
    receivedAt: 0,
    typeFlagged: whisper ? PacketType.VoiceWhisper : PacketType.Voice,
    data,
  } as Packet;
}

function decodeSpeakerFrame(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const sequenced = data[0] === 0x08;
  return {
    opcode: data[0],
    clientId: view.getUint16(1, false),
    ...(sequenced ? { stream: data[3] } : {}),
    codec: data[sequenced ? 4 : 3],
    sequence: sequenced ? view.getUint32(5, false) : undefined,
    opus: [...data.subarray(sequenced ? 9 : 4)],
  };
}

function decodeSpeakerEndFrame(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return {
    opcode: data[0],
    clientId: view.getUint16(1, false),
    stream: data[3],
    codec: data[4],
    endSequence: view.getUint32(5, false),
  };
}

test("reports one inbound whisper per allowed Opus stream with the live UID", async t => {
  const { session, replies, feed, emit, connectedClient } = await connectForClientEvents(t);
  feed("notifycliententerview clid=7 client_nickname=Talker client_unique_identifier=target-uid cid=1 client_type=0");
  emit("connected", undefined);
  await new Promise<void>(resolve => setImmediate(resolve));
  const connected = replies.find(message => message.type === "connected");
  assert.ok(connected);
  function whisper(clid: number, codec: number, ...data: number[]) {
    connectedClient.handler.onPacket?.({
      typeFlagged: 1, data: Uint8Array.of(0, 17, 0, clid, codec, ...data),
    } as Packet);
  }
  const events = () => replies.filter(message => message.type === "whisperReceived");
  whisper(8, 4, 8, 7);
  whisper(7, 2, 8, 7);
  whisper(7, 4, 0);
  assert.deepEqual(events(), []);
  whisper(7, 4, 8, 7);
  whisper(7, 4, 5, 6);
  assert.deepEqual(events(), [{
    type: "whisperReceived", clid: 7, uid: "target-uid", generation: connected.generation,
  }]);
  whisper(7, 4, 0);
  whisper(7, 5, 5, 6);
  assert.equal(events().length, 2);
  await session.handleMessage({ type: "setWhisperReceiveMode", requestId: 90, mode: 1 });
  whisper(7, 4, 0);
  whisper(7, 4, 5, 6);
  assert.equal(events().length, 2);
});

test("relays real talk status with UID and generation isolation", async t => {
  const { session, replies, feed, emit, connectedClients } =
    await connectForClientEvents(t);
  const waitForImmediate = () => new Promise<void>(resolve => setImmediate(resolve));
  const feedClient = (client: Client, text: string) => {
    client.handler.onPacket?.({
      id: 0,
      clientID: 42,
      generationID: 0,
      receivedAt: Date.now(),
      typeFlagged: 2,
      data: Buffer.from(text),
    } as Packet);
  };

  feed("notifycliententerview clid=7 client_nickname=Talker client_unique_identifier=target-uid cid=1 client_type=0");
  emit("connected", undefined);
  await waitForImmediate();

  const firstConnected = replies.find(message => message.type === "connected");
  assert.equal(firstConnected?.type, "connected");
  assert.equal(typeof firstConnected?.generation, "number");
  const firstGeneration = firstConnected?.type === "connected"
    ? firstConnected.generation
    : 0;
  assert.ok(firstGeneration > 0);

  feed("notifytalkstatuschange clid=7 status=1 isreceivedwhisper=0");
  await waitForImmediate();
  assert.deepEqual(replies.filter(message => message.type === "clientTalking").at(-1), {
    type: "clientTalking",
    clid: 7,
    uid: "target-uid",
    status: 1,
    talking: true,
    isReceivedWhisper: false,
    generation: firstGeneration,
  });

  feed("notifytalkstatuschange clid=7 status=2 isreceivedwhisper=1");
  await waitForImmediate();
  assert.deepEqual(replies.filter(message => message.type === "clientTalking").at(-1), {
    type: "clientTalking",
    clid: 7,
    uid: "target-uid",
    status: 2,
    talking: false,
    isReceivedWhisper: true,
    generation: firstGeneration,
  });

  feed("notifytalkstatuschange clid=7 status=0");
  await waitForImmediate();
  assert.deepEqual(replies.filter(message => message.type === "clientTalking").at(-1), {
    type: "clientTalking",
    clid: 7,
    uid: "target-uid",
    status: 0,
    talking: false,
    generation: firstGeneration,
  });

  const relayedBeforeUnknown = replies.filter(message => message.type === "clientTalking").length;
  feed("notifytalkstatuschange clid=999 status=1");
  await waitForImmediate();
  assert.equal(
    replies.filter(message => message.type === "clientTalking").length,
    relayedBeforeUnknown,
  );

  feed("notifycliententerview clid=7 client_nickname=Replacement client_unique_identifier=replacement-uid cid=1 client_type=0");
  feed("notifytalkstatuschange clid=7 status=1");
  await waitForImmediate();
  const replacement = replies.filter(message => message.type === "clientTalking").at(-1);
  assert.equal(
    replacement?.type === "clientTalking" ? replacement.uid : undefined,
    "replacement-uid",
  );

  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Client event test reconnect",
    identity: generateIdentity(0).toString(),
  });
  emit("connected", undefined);
  await waitForImmediate();
  const connectedMessages = replies.filter(message => message.type === "connected");
  assert.equal(connectedMessages.length, 2);
  const secondGeneration = connectedMessages[1]?.type === "connected"
    ? connectedMessages[1].generation
    : 0;
  assert.ok(secondGeneration > firstGeneration);

  const relayedBeforeStale = replies.filter(message => message.type === "clientTalking").length;
  feedClient(connectedClients[0]!, "notifytalkstatuschange clid=7 status=0");
  await waitForImmediate();
  assert.equal(
    replies.filter(message => message.type === "clientTalking").length,
    relayedBeforeStale,
  );

  feed("notifycliententerview clid=7 client_nickname=Current client_unique_identifier=current-uid cid=1 client_type=0");
  feed("notifytalkstatuschange clid=7 status=1");
  await waitForImmediate();
  const current = replies.filter(message => message.type === "clientTalking").at(-1);
  assert.equal(
    current?.type === "clientTalking" ? current.generation : undefined,
    secondGeneration,
  );
  assert.equal(
    current?.type === "clientTalking" ? current.uid : undefined,
    "current-uid",
  );

  const independentReplies: ServerMessage[] = [];
  const independentSession = new Session({
    sendJson: message => independentReplies.push(message),
    sendBinary() {},
    close() {},
  });
  t.after(() => independentSession.close());
  await independentSession.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Independent connection",
    identity: generateIdentity(0).toString(),
  });
  emit("connected", undefined);
  await waitForImmediate();
  const independentConnected = independentReplies.find(
    message => message.type === "connected",
  );
  assert.ok(
    independentConnected?.type === "connected" &&
    independentConnected.generation > secondGeneration,
  );
});

test("derives talking and received-whisper state from incoming voice packets", async t => {
  const { session, replies, feed, emit, connectedClient } =
    await connectForClientEvents(t);
  feed("notifycliententerview clid=7 client_nickname=Talker client_unique_identifier=target-uid cid=1 client_type=0");
  emit("connected", undefined);
  await new Promise<void>(resolve => setImmediate(resolve));
  const connected = replies.find(message => message.type === "connected");
  assert.ok(connected?.type === "connected");

  const voice = (
    clientId: number,
    codec: number,
    opus: number[],
    whisper: boolean,
  ) => {
    const data = new Uint8Array(5 + opus.length);
    const view = new DataView(data.buffer);
    view.setUint16(0, 17, false);
    view.setUint16(2, clientId, false);
    data[4] = codec;
    data.set(opus, 5);
    connectedClient.handler.onPacket?.({
      id: 17,
      clientID: 0,
      generationID: 0,
      receivedAt: 0,
      typeFlagged: whisper ? PacketType.VoiceWhisper : PacketType.Voice,
      data,
    } as Packet);
  };
  const talking = () => replies.filter(message => message.type === "clientTalking");
  const whispers = () => replies.filter(message => message.type === "whisperReceived");

  voice(7, 4, [8, 7], false);
  voice(7, 4, [5, 6], false);
  assert.equal(talking().length, 1);
  assert.deepEqual(talking().at(-1), {
    type: "clientTalking",
    clid: 7,
    uid: "target-uid",
    status: 1,
    talking: true,
    isReceivedWhisper: false,
    generation: connected.generation,
  });

  voice(7, 4, [8, 7], true);
  voice(7, 4, [5, 6], true);
  assert.equal(talking().length, 2);
  assert.deepEqual(talking().at(-1), {
    type: "clientTalking",
    clid: 7,
    uid: "target-uid",
    status: 1,
    talking: true,
    isReceivedWhisper: true,
    generation: connected.generation,
  });
  assert.deepEqual(whispers(), [{
    type: "whisperReceived",
    clid: 7,
    uid: "target-uid",
    generation: connected.generation,
  }]);

  voice(7, 5, [8, 7], false);
  assert.equal(talking().length, 3);
  assert.equal(
    talking().at(-1)?.type === "clientTalking"
      ? talking().at(-1)?.isReceivedWhisper
      : undefined,
    false,
  );

  voice(7, 5, [8, 7], true);
  assert.equal(whispers().length, 2);
  voice(7, 5, [0], true);
  assert.deepEqual(talking().at(-1), {
    type: "clientTalking",
    clid: 7,
    uid: "target-uid",
    status: 0,
    talking: false,
    generation: connected.generation,
  });
});

test("negotiates sequenced speaker frames while keeping legacy 0x04 frames for older clients", async t => {
  const first = await connectForClientEvents(t, { voiceSequenceFrames: true });

  first.connectedClient.handler.onPacket?.(inboundVoicePacket(7, 9));
  first.emit("voiceData", {
    clientId: 7,
    codec: 4,
    data: Uint8Array.of(8, 7),
  });
  assert.deepEqual(first.binary.map(decodeSpeakerFrame), [{
    opcode: 0x08,
    clientId: 7,
    stream: 0,
    codec: 4,
    sequence: 9,
    opus: [8, 7],
  }]);

  await first.session.disconnect();
  first.binary.length = 0;
  await first.session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Legacy client",
    identity: generateIdentity(0).toString(),
  });
  const legacyClient = first.connectedClients.at(-1);
  assert.ok(legacyClient);
  assert.notEqual(legacyClient, first.connectedClient);

  legacyClient.handler.onPacket?.(inboundVoicePacket(7, 10, 4, [5, 6]));
  first.emit("voiceData", {
    clientId: 7,
    codec: 4,
    data: Uint8Array.of(5, 6),
  });
  legacyClient.handler.onPacket?.(inboundVoicePacket(8, 11, 4, [4, 3], true));
  legacyClient.handler.onPacket?.(inboundVoicePacket(7, 12, 4, [0]));

  assert.deepEqual(first.binary.map(decodeSpeakerFrame), [
    { opcode: 0x04, clientId: 7, codec: 4, sequence: undefined, opus: [5, 6] },
    { opcode: 0x04, clientId: 8, codec: 4, sequence: undefined, opus: [4, 3] },
  ]);
});

test("forwards exact voiced-stream end sequences before derived talk stop", async t => {
  const { binary, replies, feed, emit, connectedClient } =
    await connectForClientEvents(t, { voiceSequenceFrames: true });
  feed(
    "notifycliententerview clid=7 client_nickname=Talker " +
    "client_unique_identifier=target-uid cid=1 client_type=0",
  );
  emit("connected", undefined);
  await new Promise<void>(resolve => setImmediate(resolve));
  const connected = replies.find(message => message.type === "connected");
  assert.ok(connected?.type === "connected");

  connectedClient.handler.onPacket?.(
    inboundVoicePacket(7, 65534, 4, [8, 7]),
  );
  emit("voiceData", {
    clientId: 7,
    codec: 4,
    data: Uint8Array.of(8, 7),
  });
  binary.length = 0;

  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 65535, 4, [0]));
  assert.deepEqual(binary.map(decodeSpeakerEndFrame), [{
    opcode: 0x09,
    clientId: 7,
    stream: 0,
    codec: 4,
    endSequence: 65535,
  }]);
  assert.deepEqual(replies.filter(message => message.type === "clientTalking").at(-1), {
    type: "clientTalking",
    clid: 7,
    uid: "target-uid",
    status: 0,
    talking: false,
    generation: connected.generation,
  });

  binary.length = 0;
  connectedClient.handler.onPacket?.(
    inboundVoicePacket(7, 10, 4, [8, 7], true),
  );
  connectedClient.handler.onPacket?.(
    inboundVoicePacket(7, 11, 4, [0], true),
  );
  assert.equal(binary.length, 2);
  assert.deepEqual(decodeSpeakerFrame(binary[0]!), {
    opcode: 0x08,
    clientId: 7,
    stream: 1,
    codec: 4,
    sequence: 10,
    opus: [8, 7],
  });
  assert.deepEqual(decodeSpeakerEndFrame(binary.at(-1)!), {
    opcode: 0x09,
    clientId: 7,
    stream: 1,
    codec: 4,
    endSequence: 11,
  });
});

test("keeps normal voice sequences aligned across terminator voiceData events", async t => {
  const { binary, emit, connectedClient } = await connectForClientEvents(t, {
    voiceSequenceFrames: true,
  });
  const packetFor = (sequence: number, opus: number[]) => {
    connectedClient.handler.onPacket?.(inboundVoicePacket(7, sequence, 4, opus));
    emit("voiceData", {
      clientId: 7,
      codec: 4,
      data: Uint8Array.from(opus),
    });
  };

  packetFor(65535, [8, 7]);
  packetFor(0, [0]);
  binary.length = 0;
  packetFor(1, [6, 5]);

  assert.deepEqual(decodeSpeakerFrame(binary[0]!), {
    opcode: 0x08,
    clientId: 7,
    stream: 0,
    codec: 4,
    sequence: 65537,
    opus: [6, 5],
  });
});

test("pairs asynchronous voiceData with per-client packet sequences and unwraps uint16", async t => {
  const { binary, emit, connectedClient } = await connectForClientEvents(t, {
    voiceSequenceFrames: true,
  });

  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 100, 4, [10, 1]));
  connectedClient.handler.onPacket?.(inboundVoicePacket(8, 200, 4, [20, 2]));
  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 101, 4, [11, 3]));

  // The SDK dispatches voiceData asynchronously and may interleave senders.
  emit("voiceData", { clientId: 8, codec: 4, data: Uint8Array.of(20, 2) });
  emit("voiceData", { clientId: 7, codec: 4, data: Uint8Array.of(10, 1) });
  emit("voiceData", { clientId: 7, codec: 4, data: Uint8Array.of(11, 3) });

  for (const [sequence, opus] of [
    [65534, [1, 4]],
    [65535, [2, 5]],
    [0, [3, 6]],
    [1, [4, 7]],
  ] as const) {
    connectedClient.handler.onPacket?.(
      inboundVoicePacket(9, sequence, 4, [...opus]),
    );
    emit("voiceData", {
      clientId: 9,
      codec: 4,
      data: Uint8Array.from(opus),
    });
  }

  assert.deepEqual(
    binary.map(decodeSpeakerFrame).map(frame => [
      frame.clientId,
      frame.sequence,
      frame.opus,
    ]),
    [
      [8, 200, [20, 2]],
      [7, 100, [10, 1]],
      [7, 101, [11, 3]],
      [9, 65534, [1, 4]],
      [9, 65535, [2, 5]],
      [9, 65536, [3, 6]],
      [9, 65537, [4, 7]],
    ],
  );
});

test("forwards whisper and normal voice as independent sequenced streams per client", async t => {
  const { binary, emit, connectedClient } = await connectForClientEvents(t, {
    voiceSequenceFrames: true,
  });

  // Normal voice is paired asynchronously through the SDK voiceData event,
  // while whispers reach the receiver directly. Each stream wraps on its own
  // uint16 counter without borrowing the other stream's extension state.
  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 65535, 4, [1, 1]));
  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 65535, 4, [2, 2], true));
  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 0, 4, [3, 3], true));
  emit("voiceData", {
    clientId: 7,
    codec: 4,
    data: Uint8Array.of(1, 1),
  });
  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 0, 4, [4, 4]));
  emit("voiceData", {
    clientId: 7,
    codec: 4,
    data: Uint8Array.of(4, 4),
  });

  assert.deepEqual(binary.map(decodeSpeakerFrame), [
    { opcode: 0x08, clientId: 7, stream: 1, codec: 4, sequence: 65535, opus: [2, 2] },
    { opcode: 0x08, clientId: 7, stream: 1, codec: 4, sequence: 65536, opus: [3, 3] },
    { opcode: 0x08, clientId: 7, stream: 0, codec: 4, sequence: 65535, opus: [1, 1] },
    { opcode: 0x08, clientId: 7, stream: 0, codec: 4, sequence: 65536, opus: [4, 4] },
  ]);
});

test("clears voice sequence association on move, leave, and identity replacement", async t => {
  const { binary, emit, connectedClient } = await connectForClientEvents(t, {
    voiceSequenceFrames: true,
  });
  const sendVoice = (clientId: number, sequence: number, whisper = false) => {
    connectedClient.handler.onPacket?.(
      inboundVoicePacket(clientId, sequence, 4, [8, 7], whisper),
    );
    if (!whisper) {
      emit("voiceData", {
        clientId,
        codec: 4,
        data: Uint8Array.of(8, 7),
      });
    }
  };
  const lastFrame = () => decodeSpeakerFrame(binary.at(-1)!);
  const expectVoiceSequences = (
    clientId: number,
    normalSequence: number,
    whisperSequence: number,
  ) => {
    sendVoice(clientId, normalSequence);
    assert.equal(lastFrame().stream, 0);
    assert.equal(lastFrame().sequence, normalSequence);
    sendVoice(clientId, whisperSequence, true);
    assert.equal(lastFrame().stream, 1);
    assert.equal(lastFrame().sequence, whisperSequence);
  };
  const enter = (id: number, uid: string) => emit("clientEnter", {
    id,
    nickname: "Member",
    uid,
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  sendVoice(7, 65535);
  sendVoice(7, 0);
  sendVoice(7, 65535, true);
  sendVoice(7, 0, true);
  assert.equal(lastFrame().stream, 1);
  assert.equal(lastFrame().sequence, 65536);

  emit("clientMoved", {
    id: 7,
    targetChannelID: 2n,
    invokerID: 0,
    invokerName: "",
    invokerUID: "",
    reasonID: 1,
    reasonMsg: "",
  });
  expectVoiceSequences(7, 5, 5);

  enter(7, "first-uid");
  expectVoiceSequences(7, 6, 6);
  emit("clientLeave", { id: 7, reasonID: 0, reasonMsg: "" });
  expectVoiceSequences(7, 7, 7);

  enter(8, "identity-a");
  expectVoiceSequences(8, 10, 10);
  enter(8, "identity-b");
  expectVoiceSequences(8, 2, 2);
});

test("clears voice sequence association when snapshot reconciliation removes a member", async t => {
  const { binary, emit, connectedClient } = await connectForClientEvents(t, {
    voiceSequenceFrames: true,
  });
  const sendVoice = (clientId: number, sequence: number) => {
    connectedClient.handler.onPacket?.(
      inboundVoicePacket(clientId, sequence, 4, [8, 7]),
    );
    emit("voiceData", {
      clientId,
      codec: 4,
      data: Uint8Array.of(8, 7),
    });
  };
  emit("clientEnter", {
    id: 7,
    nickname: "Member",
    uid: "departing-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  sendVoice(7, 65535);
  assert.equal(decodeSpeakerFrame(binary.at(-1)!).sequence, 65535);

  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse(command: string) {
      if (command !== "clientlist -uid -away -voice -groups") return [];
      return [{
        clid: "9",
        cid: "1",
        client_nickname: "Other",
        client_unique_identifier: "other-uid",
        client_type: "0",
        client_servergroups: "",
      }];
    },
  );
  emit("clientLeave", { id: 8, reasonID: 1, reasonMsg: "" });
  for (let attempt = 0; attempt < 8; attempt++) {
    await new Promise<void>(resolve => setImmediate(resolve));
  }

  sendVoice(7, 2);
  assert.equal(decodeSpeakerFrame(binary.at(-1)!).sequence, 2);
});

test("clears pending voice sequence queues across reconnect", async t => {
  const { session, binary, emit, connectedClient, connectedClients } =
    await connectForClientEvents(t, { voiceSequenceFrames: true });

  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 65535));
  connectedClient.handler.onPacket?.(inboundVoicePacket(7, 65535, 4, [8, 7], true));
  await session.disconnect();
  binary.length = 0;
  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Reconnected client",
    identity: generateIdentity(0).toString(),
    voiceSequenceFrames: true,
  });
  const reconnected = connectedClients.at(-1);
  assert.ok(reconnected);

  reconnected.handler.onPacket?.(inboundVoicePacket(7, 3, 4, [8, 7]));
  emit("voiceData", {
    clientId: 7,
    codec: 4,
    data: Uint8Array.of(8, 7),
  });
  reconnected.handler.onPacket?.(inboundVoicePacket(7, 4, 4, [6, 5], true));

  assert.equal(binary.length, 2);
  assert.deepEqual(binary.map(decodeSpeakerFrame), [
    {
      opcode: 0x08,
      clientId: 7,
      stream: 0,
      codec: 4,
      sequence: 3,
      opus: [8, 7],
    },
    {
      opcode: 0x08,
      clientId: 7,
      stream: 1,
      codec: 4,
      sequence: 4,
      opus: [6, 5],
    },
  ]);
});

test("clears derived talk state on denied whisper, member move, and leave", async t => {
  const { session, replies, feed, emit, connectedClient } =
    await connectForClientEvents(t);
  feed("notifycliententerview clid=7 client_nickname=Talker client_unique_identifier=target-uid cid=1 client_type=0");
  emit("connected", undefined);
  await new Promise<void>(resolve => setImmediate(resolve));

  const voice = (whisper: boolean, ...opus: number[]) => {
    const data = new Uint8Array(5 + opus.length);
    const view = new DataView(data.buffer);
    view.setUint16(0, 17, false);
    view.setUint16(2, 7, false);
    data[4] = 4;
    data.set(opus, 5);
    connectedClient.handler.onPacket?.({
      id: 17,
      clientID: 0,
      generationID: 0,
      receivedAt: 0,
      typeFlagged: whisper ? PacketType.VoiceWhisper : PacketType.Voice,
      data,
    } as Packet);
  };
  const emitEvent = (event: string, payload: unknown) => emit(event, payload);
  const talking = () => replies.filter(message => message.type === "clientTalking");

  voice(true, 8, 7);
  assert.equal(talking().length, 1);
  await session.handleMessage({ type: "setWhisperReceiveMode", requestId: 91, mode: 1 });
  assert.equal(
    talking().at(-1)?.type === "clientTalking" ? talking().at(-1)?.status : undefined,
    0,
  );
  const beforeDenied = talking().length;
  const whispersBeforeDenied = replies.filter(message => message.type === "whisperReceived").length;
  voice(true, 8, 7);
  assert.equal(talking().length, beforeDenied);
  assert.equal(
    replies.filter(message => message.type === "whisperReceived").length,
    whispersBeforeDenied,
  );

  voice(false, 8, 7);
  const beforeMove = talking().length;
  emitEvent("clientMoved", {
    id: 7,
    targetChannelID: 2n,
    invokerID: 0,
    invokerName: "",
    invokerUID: "",
    reasonID: 1,
  });
  assert.equal(talking().length, beforeMove + 1);
  assert.equal(
    talking().at(-1)?.type === "clientTalking" ? talking().at(-1)?.status : undefined,
    0,
  );

  voice(false, 8, 7);
  const beforeLeave = talking().length;
  emitEvent("clientLeave", { id: 7, reasonID: 0, reasonMsg: "" });
  assert.equal(talking().length, beforeLeave + 1);
  assert.equal(
    talking().at(-1)?.type === "clientTalking" ? talking().at(-1)?.status : undefined,
    0,
  );
});

test("sends each audio state update as one clientupdate and ignores invalid fields", async t => {
  const { session } = await connectForClientEvents(t);
  const commands: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    return "";
  });

  await session.handleMessage({
    type: "audioState",
    client_input_muted: true,
    client_output_muted: false,
    client_is_recording: true,
    client_input_hardware: true,
    client_output_hardware: false,
  });
  await session.handleMessage({
    type: "audioState",
    client_input_muted: false,
    client_output_hardware: true,
  });
  await session.handleMessage({ type: "audioState" });
  await session.handleMessage({
    type: "audioState",
    client_input_muted: "true",
    client_output_muted: false,
  } as unknown as ClientMessage);

  assert.deepEqual(commands, [
    "clientupdate client_input_muted=1 client_output_muted=0 client_is_recording=1 client_input_hardware=1 client_output_hardware=0",
    "clientupdate client_input_muted=0 client_output_hardware=1",
  ]);
});

test("publishes recording start and stop through the native clientupdate field", async t => {
  const { session } = await connectForClientEvents(t);
  const commands: string[] = [];

  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    return "";
  });

  await session.handleMessage({
    type: "audioState",
    requestId: 301,
    client_is_recording: true,
  });
  await session.handleMessage({
    type: "audioState",
    requestId: 302,
    client_is_recording: false,
  });

  assert.deepEqual(commands, [
    "clientupdate client_is_recording=1",
    "clientupdate client_is_recording=0",
  ]);
});

test("audio state updates stay serialized and continue after a failed command", async t => {
  const { session } = await connectForClientEvents(t);
  const commands: string[] = [];
  let releaseFirst!: () => void;
  let markFirstStarted!: () => void;
  const firstStarted = new Promise<void>(resolve => {
    markFirstStarted = resolve;
  });
  const firstGate = new Promise<void>(resolve => {
    releaseFirst = resolve;
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    if (commands.length === 1) {
      markFirstStarted();
      await firstGate;
      throw new Error("first update failed");
    }
    return "";
  });

  const first = session.handleMessage({
    type: "audioState",
    client_input_muted: true,
    client_output_muted: false,
    client_input_hardware: true,
    client_output_hardware: true,
  });
  await firstStarted;
  const second = session.handleMessage({
    type: "audioState",
    client_output_muted: true,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(commands.length, 1);

  releaseFirst();
  await Promise.all([first, second]);

  assert.deepEqual(commands, [
    "clientupdate client_input_muted=1 client_output_muted=0 client_input_hardware=1 client_output_hardware=1",
    "clientupdate client_output_muted=1",
  ]);
});

test("away updates send the native clientupdate fields and acknowledge each request", async t => {
  const { session, replies } = await connectForClientEvents(t);
  const commands: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    return "";
  });

  await session.handleMessage({
    type: "setAway",
    requestId: 201,
    away: true,
    message: "On vacation",
  });
  await session.handleMessage({
    type: "setAway",
    requestId: 202,
    away: true,
  });
  await session.handleMessage({
    type: "setAway",
    requestId: 203,
    away: false,
    message: "ignored while available",
  });

  assert.deepEqual(commands, [
    "clientupdate client_away=1 client_away_message=On\\svacation",
    "clientupdate client_away=1",
    "clientupdate client_away=0",
  ]);
  assert.deepEqual(
    replies.filter(message => message.type === "setAwayResult"),
    [
      { type: "setAwayResult", requestId: 201 },
      { type: "setAwayResult", requestId: 202 },
      { type: "setAwayResult", requestId: 203 },
    ],
  );
});

test("away messages use TS3 escaping and reject values over the native 80-character limit", async t => {
  const { session, replies } = await connectForClientEvents(t);
  const commands: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    return "";
  });

  await session.handleMessage({
    type: "setAway",
    requestId: 211,
    away: true,
    message: "On vacation | back\\soon",
  });
  await session.handleMessage({
    type: "setAway",
    requestId: 212,
    away: true,
    message: "x".repeat(80),
  });
  await session.handleMessage({
    type: "setAway",
    requestId: 213,
    away: true,
    message: "x".repeat(81),
  });

  assert.deepEqual(commands, [
    "clientupdate client_away=1 client_away_message=On\\svacation\\s\\p\\sback\\\\soon",
    `clientupdate client_away=1 client_away_message=${"x".repeat(80)}`,
  ]);
  assert.deepEqual(
    replies.filter(message => message.type === "setAwayResult"),
    [
      { type: "setAwayResult", requestId: 211 },
      { type: "setAwayResult", requestId: 212 },
      {
        type: "setAwayResult",
        requestId: 213,
        failure: "invalid",
        error: "Invalid away state update",
      },
    ],
  );
  assert.equal(
    replies.some(message =>
      message.type === "setAwayResult" &&
      message.error?.includes("x".repeat(81))
    ),
    false,
  );
});

test("away command failures are classified without exposing away message contents", async t => {
  const { session, replies } = await connectForClientEvents(t);
  let attempt = 0;
  t.mock.method(Client.prototype, "execCommand", async function execCommand() {
    attempt++;
    if (attempt === 1) throw new CommandTimeoutError("secret clientupdate");
    if (attempt === 2) throw new ServerError("2568", "secret permission failure");
    throw new Error("secret transport failure");
  });

  for (const requestId of [221, 222, 223]) {
    await session.handleMessage({
      type: "setAway",
      requestId,
      away: true,
      message: "private away message",
    });
  }

  const results = replies.filter(message => message.type === "setAwayResult");
  assert.deepEqual(results, [
    {
      type: "setAwayResult",
      requestId: 221,
      failure: "timeout",
      error: "The TeamSpeak server did not confirm the away state update in time",
    },
    {
      type: "setAwayResult",
      requestId: 222,
      failure: "denied",
      error: "The TeamSpeak server denied the away state update",
      code: 2568,
    },
    {
      type: "setAwayResult",
      requestId: 223,
      failure: "unavailable",
      error: "The away state update could not be sent",
    },
  ]);
  assert.doesNotMatch(JSON.stringify(results), /private away message|secret/);
  assert.equal(awayUpdateFailure(new CommandTimeoutError("secret")), "timeout");
  assert.equal(awayUpdateFailure(new ServerError("2568", "secret")), "denied");
  assert.equal(awayUpdateFailure(new Error("secret")), "unavailable");
});

test("away updates queued on an old connection cannot affect its replacement", async t => {
  const { session, replies } = await connectForClientEvents(t);
  const commands: string[] = [];
  let releaseOld!: () => void;
  let markOldStarted!: () => void;
  const oldStarted = new Promise<void>(resolve => {
    markOldStarted = resolve;
  });
  const oldGate = new Promise<void>(resolve => {
    releaseOld = resolve;
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    if (commands.length === 1) {
      markOldStarted();
      await oldGate;
    }
    return "";
  });

  const oldRunning = session.handleMessage({
    type: "setAway",
    requestId: 231,
    away: true,
    message: "old connection",
  });
  await oldStarted;
  const oldQueued = session.handleMessage({
    type: "setAway",
    requestId: 232,
    away: false,
  });
  await session.disconnect();
  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Away replacement connection",
    identity: generateIdentity(0).toString(),
  });
  const current = session.handleMessage({
    type: "setAway",
    requestId: 233,
    away: false,
  });

  await current;
  releaseOld();
  await Promise.all([oldRunning, oldQueued]);

  assert.deepEqual(commands, [
    "clientupdate client_away=1 client_away_message=old\\sconnection",
    "clientupdate client_away=0",
  ]);
  assert.deepEqual(
    replies.filter(message => message.type === "setAwayResult"),
    [
      { type: "setAwayResult", requestId: 233 },
      {
        type: "setAwayResult",
        requestId: 231,
        failure: "disconnected",
        error: "The TeamSpeak connection changed before the away state update completed",
      },
      {
        type: "setAwayResult",
        requestId: 232,
        failure: "disconnected",
        error: "The TeamSpeak connection changed before the away state update completed",
      },
    ],
  );
});

test("audio state request IDs receive success and failure acknowledgements", async t => {
  const { session, replies } = await connectForClientEvents(t);
  let fail = true;
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    assert.equal(command, "clientupdate client_input_muted=1");
    if (fail) throw new Error("clientupdate rejected");
    return "";
  });

  await session.handleMessage({
    type: "audioState",
    requestId: 41,
    client_input_muted: true,
  });
  fail = false;
  await session.handleMessage({
    type: "audioState",
    requestId: 42,
    client_input_muted: true,
  });
  await session.handleMessage({
    type: "audioState",
    requestId: 43,
    client_input_muted: "invalid",
  } as unknown as ClientMessage);

  assert.deepEqual(
    replies.filter(message => message.type === "audioStateResult"),
    [
      {
        type: "audioStateResult",
        requestId: 41,
        error: "clientupdate rejected",
      },
      {
        type: "audioStateResult",
        requestId: 42,
      },
      {
        type: "audioStateResult",
        requestId: 43,
        error: "Invalid audio state update",
      },
    ],
  );
});

test("queued audio state from an old connection is not sent to its replacement", async t => {
  const { session } = await connectForClientEvents(t);
  const commands: string[] = [];
  let releaseOld!: () => void;
  let markOldStarted!: () => void;
  const oldStarted = new Promise<void>(resolve => {
    markOldStarted = resolve;
  });
  const oldGate = new Promise<void>(resolve => {
    releaseOld = resolve;
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    if (commands.length === 1) {
      markOldStarted();
      await oldGate;
    }
    return "";
  });

  const oldRunning = session.handleMessage({
    type: "audioState",
    client_input_muted: true,
  });
  await oldStarted;
  const oldQueued = session.handleMessage({
    type: "audioState",
    client_output_muted: true,
  });
  await session.disconnect();
  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Replacement connection",
    identity: generateIdentity(0).toString(),
  });
  const current = session.handleMessage({
    type: "audioState",
    client_input_muted: false,
  });

  releaseOld();
  await Promise.all([oldRunning, oldQueued, current]);

  assert.deepEqual(commands, [
    "clientupdate client_input_muted=1",
    "clientupdate client_input_muted=0",
  ]);
});

test("lets TS3 authorize a self Channel Commander action when the permission cache is stale", async t => {
  const { session, replies, feed, emit } = await connectForClientEvents(t);
  const issued: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    issued.push(command);
    return "";
  });
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse() {
    throw new ServerError("2568", "group directory unavailable");
  });

  feed("notifyclientneededpermissions permid=1 permvalue=1");
  emit("clientEnter", {
    id: 42,
    nickname: "Client event test",
    uid: "self-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  await session.handleMessage({
    type: "itemAction",
    requestId: 73,
    target: { kind: "member", id: 42, uid: "self-uid" },
    action: "toggleChannelCommander",
    value: "1",
  });

  assert.deepEqual(
    issued.filter(command => command.startsWith("clientupdate ")),
    ["clientupdate client_is_channel_commander=1"],
  );
  const result = replies.find(message =>
    message.type === "itemActionResult" && message.requestId === 73
  );
  assert.equal(result?.type, "itemActionResult");
  assert.equal(result?.type === "itemActionResult" ? result.error : "missing result", undefined);
});

test("Talk Power decisions reject a target leaving the channel during permission lookup", async t => {
  const { session, replies, feed, emit, connectedClient } = await connectForClientEvents(t);
  feed([
    "notifycliententerview clid=42 client_nickname=Self client_unique_identifier=self-uid cid=1 client_type=0",
    "notifycliententerview clid=7 client_nickname=Target client_unique_identifier=target-uid cid=1 client_type=0 " +
      "client_database_id=12 client_talk_request=1700000000",
  ].join("\0"));
  await new Promise<void>(resolve => setImmediate(resolve));
  const permissions = neededPermissionConnection(connectedClient!);
  assert.ok(permissions);
  t.mock.method(permissions, "snapshot", () => ({
    byName: new Map([["b_client_set_flag_talker", 1]]),
    byId: new Map<string, string>(),
  }));

  const commands: string[] = [];
  let moved = false;
  let readTarget = false;
  t.mock.method(connectedClient, "execCommandWithResponse", async function lookup(command: string) {
    commands.push(command);
    if (command === "clientinfo clid=7") readTarget = true;
    return [];
  });
  t.mock.method(permissions, "waitForReady", async function waitForReady() {
    if (!moved && readTarget) {
      moved = true;
      emit("clientMoved", {
        id: 7,
        targetChannelID: 2n,
        invokerID: 42,
        invokerName: "Self",
        invokerUID: "self-uid",
        reasonID: 0,
        reasonMsg: "",
      });
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    return true;
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
  });

  await session.handleMessage({
    type: "itemDetails",
    requestId: 74,
    target: { kind: "member", id: 7, uid: "target-uid" },
    includePermissions: true,
    talkPowerOnly: true,
  });
  const preview = replies.find(message => message.type === "itemDetails" && message.requestId === 74);
  assert.ok(preview?.type === "itemDetails");
  assert.deepEqual(preview.permissions?.actions, ["grantTalkPower", "rejectTalkPower"]);
  assert.equal(commands.length, 0);

  await session.handleMessage({
    type: "itemAction",
    requestId: 75,
    target: { kind: "member", id: 7, uid: "target-uid" },
    action: "grantTalkPower",
  });

  assert.equal(moved, true);
  const movement = replies.find(message => message.type === "clientMoved" && message.id === 7);
  assert.equal(movement?.type === "clientMoved" && movement.client?.cid, "2");
  const update = replies.find(message => message.type === "clientUpdated" && message.client.id === 7);
  assert.equal(update?.type === "clientUpdated" && update.client.cid, "2");
  assert.deepEqual(commands, ["clientinfo clid=7"]);
  const result = replies.find(message =>
    message.type === "itemActionResult" && message.requestId === 75
  );
  assert.equal(
    result?.type === "itemActionResult" ? result.error : "missing result",
    "The Talk Power request changed or the selected member is unavailable",
  );
});

test("a delayed clientinfo cannot approve a replacement Talk Power request", async t => {
  const { session, replies, feed, emit, connectedClient } = await connectForClientEvents(t);
  const permissions = neededPermissionConnection(connectedClient);
  assert.ok(permissions);
  t.mock.method(permissions, "snapshot", () => ({
    byName: new Map([["b_client_set_flag_talker", 1]]),
    byId: new Map<string, string>(),
  }));
  t.mock.method(permissions, "waitForReady", async () => true);
  emit("clientEnter", {
    id: 7, nickname: "Target", uid: "target-uid", channelID: 1n, type: 0, serverGroups: [],
  });
  feed("notifyclientupdated clid=7 client_talk_request=1700000000");
  t.mock.method(connectedClient, "execCommandWithResponse", async () => {
    feed("notifyclientupdated clid=7 client_talk_request=1700000001");
    return [{ clid: "7", cid: "1", client_talk_request: "1700000000" }];
  });
  const write = t.mock.method(connectedClient, "execCommand", async () => {});
  await session.handleMessage({
    type: "itemAction",
    requestId: 76,
    target: { kind: "member", id: 7, uid: "target-uid" },
    action: "grantTalkPower",
    value: "1700000000",
  });
  const result = replies.find(message => message.type === "itemActionResult" && message.requestId === 76);
  assert.ok(result?.type === "itemActionResult" && result.error?.includes("request changed"));
  assert.equal(write.mock.callCount(), 0);
});

function commanderClientInfoRow(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    clid: "42",
    client_nickname: "Client event test",
    client_unique_identifier: "self-uid",
    cid: "1",
    client_type: "0",
    client_servergroups: "",
    client_channel_group_id: "8",
    client_channel_group_inherited_channel_id: "1",
    client_database_id: "100",
    client_permission_hints: "3",
    ...overrides,
  };
}

test("selfheals a missing self entry for a Channel Commander action", async t => {
  const { session, replies, feed } = await connectForClientEvents(t);
  const commands: string[] = [];
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse(command: string) {
    commands.push(command);
    if (command === "clientinfo clid=42") return [commanderClientInfoRow()];
    return [];
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
  });
  feed("notifyclientneededpermissions permid=1 permvalue=1");

  await session.handleMessage({
    type: "itemAction",
    requestId: 74,
    target: { kind: "member", id: 42, uid: "self-uid" },
    action: "toggleChannelCommander",
    value: "1",
  });

  assert.deepEqual(
    commands.filter(command => command.startsWith("clientupdate ")),
    ["clientupdate client_is_channel_commander=1"],
  );
  assert.equal(commands.filter(command => command === "clientinfo clid=42").length, 2);
  const result = replies.find(message =>
    message.type === "itemActionResult" && message.requestId === 74
  );
  assert.equal(result?.type === "itemActionResult" ? result.error : "missing result", undefined);
});

test("rejects Channel Commander recovery for mismatched, failed, or missing clientinfo rows", async t => {
  const { session, replies } = await connectForClientEvents(t);
  const commands: string[] = [];
  let mode: "uid-mismatch" | "query-failure" | "missing-row" = "uid-mismatch";
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse(command: string) {
    commands.push(command);
    if (mode === "query-failure") throw new Error("clientinfo unavailable");
    if (mode === "missing-row") return [];
    return [commanderClientInfoRow({ client_unique_identifier: "different-uid" })];
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
  });

  for (const [index, nextMode] of (["uid-mismatch", "query-failure", "missing-row"] as const).entries()) {
    mode = nextMode;
    await session.handleMessage({
      type: "itemAction",
      requestId: 80 + index,
      target: { kind: "member", id: 42, uid: "self-uid" },
      action: "toggleChannelCommander",
      value: "1",
    });
    const result = replies.find(message =>
      message.type === "itemActionResult" && message.requestId === 80 + index
    );
    assert.equal(
      result?.type === "itemActionResult" ? result.error : "missing result",
      "This TeamSpeak item is no longer visible",
    );
  }

  assert.equal(commands.some(command => command.startsWith("clientupdate ")), false);
});

test("does not selfheal for another member or a different self action", async t => {
  const { session, replies } = await connectForClientEvents(t);
  const commands: string[] = [];
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse(command: string) {
    commands.push(command);
    return [];
  });

  await session.handleMessage({
    type: "itemAction",
    requestId: 84,
    target: { kind: "member", id: 7, uid: "other-uid" },
    action: "toggleChannelCommander",
    value: "1",
  });
  await session.handleMessage({
    type: "itemAction",
    requestId: 85,
    target: { kind: "member", id: 42, uid: "self-uid" },
    action: "kickFromServer",
    value: "reason",
  });

  assert.deepEqual(commands, []);
  for (const requestId of [84, 85]) {
    const result = replies.find(message =>
      message.type === "itemActionResult" && message.requestId === requestId
    );
    assert.equal(
      result?.type === "itemActionResult" ? result.error : "missing result",
      "This TeamSpeak item is no longer visible",
    );
  }
});

test("selfheals again when a permission-read reconciliation removes the self entry", async t => {
  const { session, replies, feed, emit } = await connectForClientEvents(t);
  const commands: string[] = [];
  let removedDuringPermissions = false;
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse(command: string) {
    commands.push(command);
    if (command === "clientinfo clid=42") return [commanderClientInfoRow()];
    if (command === "servergrouplist" && !removedDuringPermissions) {
      removedDuringPermissions = true;
      emit("clientLeave", {
        id: 42,
        reasonID: 0,
        reasonMsg: "temporary reconciliation gap",
      });
    }
    return [];
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
  });
  feed("notifyclientneededpermissions permid=1 permvalue=1");

  await session.handleMessage({
    type: "itemAction",
    requestId: 86,
    target: { kind: "member", id: 42, uid: "self-uid" },
    action: "toggleChannelCommander",
    value: "0",
  });

  assert.equal(removedDuringPermissions, true);
  assert.equal(commands.filter(command => command === "clientinfo clid=42").length, 3);
  assert.deepEqual(
    commands.filter(command => command.startsWith("clientupdate ")),
    ["clientupdate client_is_channel_commander=0"],
  );
  const result = replies.find(message =>
    message.type === "itemActionResult" && message.requestId === 86
  );
  assert.equal(result?.type === "itemActionResult" ? result.error : "missing result", undefined);
});

test("merges early client patches in arrival order before forwarding them", async t => {
  const { replies, feed, emit } = await connectForClientEvents(t);
  feed([
    "notifycliententerview clid=7 client_nickname=Joined client_unique_identifier=target-uid",
    "notifyclientupdated clid=7 client_nickname=First client_unique_identifier=target-uid",
    "notifyservergroupclientadded clid=7 sgid=10 invokerid=42 invokername=Operator invokeruid=operator-uid",
    "notifyclientupdated clid=7 client_nickname=Second client_unique_identifier=target-uid",
    "notifyclientchannelgroupchanged clid=7 cgid=20 cgi=1",
  ].join("\0"));

  emit("clientEnter", {
    id: 7,
    nickname: "Joined",
    uid: "target-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const clientEvents = replies.filter(message =>
    message.type === "clientEnter" ||
    message.type === "clientUpdated" ||
    message.type === "clientGroupChanged"
  );
  assert.deepEqual(clientEvents.map(message => message.type), [
    "clientEnter",
    "clientUpdated",
    "clientGroupChanged",
    "clientUpdated",
    "clientGroupChanged",
  ]);
  const entered = clientEvents[0];
  assert.equal(entered?.type, "clientEnter");
  assert.equal(entered?.type === "clientEnter" ? entered.client.nickname : undefined, "Second");
  assert.deepEqual(
    entered?.type === "clientEnter" ? entered.client.serverGroups : undefined,
    ["10"],
  );
  assert.equal(
    entered?.type === "clientEnter" ? entered.client.channelGroupId : undefined,
    "20",
  );
  assert.equal(
    entered?.type === "clientEnter"
      ? entered.client.channelGroupInheritedChannelId
      : undefined,
    "1",
  );

  feed("notifyclientupdated clid=7 client_nickname=Third client_unique_identifier=target-uid");
  const latest = replies.filter(message =>
    message.type === "clientUpdated" &&
    message.client.nickname === "Third"
  ).at(-1);
  assert.equal(latest?.type, "clientUpdated");
});

test("raw clientEnter initializes and preserves native permission hints", async t => {
  const { replies, feed, emit } = await connectForClientEvents(t);
  const waitForImmediate = () => new Promise<void>(resolve => setImmediate(resolve));
  const enter = (uid: string) => emit("clientEnter", {
    id: 7,
    nickname: "Joined",
    uid,
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  const latestHints = () => {
    const event = replies
      .filter(message => message.type === "clientEnter" || message.type === "clientUpdated")
      .at(-1);
    assert.ok(event?.type === "clientEnter" || event?.type === "clientUpdated");
    return event.client?.permissionHints;
  };

  enter("target-uid");
  assert.equal(latestHints(), String(Number.MAX_SAFE_INTEGER));

  feed("notifyclientupdated clid=7 client_nickname=Renamed client_unique_identifier=target-uid");
  await waitForImmediate();
  assert.equal(latestHints(), String(Number.MAX_SAFE_INTEGER));

  feed("notifyclientupdated clid=7 client_unique_identifier=target-uid client_permission_hints=0");
  await waitForImmediate();
  assert.equal(latestHints(), "0");

  feed("notifyclientupdated clid=7 client_nickname=Renamed Again client_unique_identifier=target-uid");
  await waitForImmediate();
  assert.equal(latestHints(), "0");

  feed("notifyclientupdated clid=7 client_unique_identifier=target-uid client_permission_hints=-1");
  await waitForImmediate();
  assert.equal(latestHints(), "-1");

  enter("replacement-uid");
  assert.equal(latestHints(), String(Number.MAX_SAFE_INTEGER));
});

test("same-group moves update inheritance without resubscribing or repeating a denied client list", async t => {
  const { feed, emit, replies, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", { configurable: true, value: 2 });
  let subscriptions = 0;
  let reads = 0;
  let refreshes = 0;
  t.mock.method(Client.prototype, "execCommand", async (command: string) => {
    if (command === "channelsubscribeall") subscriptions++;
  });
  t.mock.method(Client.prototype, "sendCommandNoWait", async () => { refreshes++; });
  t.mock.method(Client.prototype, "execCommandWithResponse", async (command: string) => {
    if (command.startsWith("clientlist")) {
      reads++;
      if (reads === 1) throw new ServerError("2568", "permission denied");
    }
    return [];
  });
  feed("notifycliententerview clid=42 client_nickname=Self client_unique_identifier=self-uid cid=1 client_type=0 client_channel_group_id=8");
  emit("clientEnter", { id: 42, nickname: "Self", uid: "self-uid", channelID: 1n, type: 0, serverGroups: [] });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads, 1);
  feed("notifyclientmoved ctid=4 clid=42 reasonid=0");
  feed("notifyclientchannelgroupchanged clid=42 cgid=8 cgi=4");
  emit("clientLeave", { id: 17, reasonID: 0, reasonMsg: "" });
  await new Promise(resolve => setImmediate(resolve));
  const group = replies.filter(message => message.type === "clientGroupChanged").at(-1);
  assert.equal(group?.client.channelGroupInheritedChannelId, "4");
  assert.deepEqual({ subscriptions, reads, refreshes }, { subscriptions: 1, reads: 1, refreshes: 1 });
  feed("notifyclientchannelgroupchanged clid=42 cgid=9 cgi=4");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual({ subscriptions, reads, refreshes }, { subscriptions: 2, reads: 2, refreshes: 2 });
});

test("retries subscribing to all channels after the client's own server group changes", async t => {
  const { feed, emit, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", {
    configurable: true,
    value: 2,
  });

  const subscribeAttempts: string[] = [];
  let rejectFirstAttempt!: (error: Error) => void;
  let markFirstAttemptStarted!: () => void;
  const firstAttemptStarted = new Promise<void>(resolve => {
    markFirstAttemptStarted = resolve;
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    if (command !== "channelsubscribeall") return "";
    subscribeAttempts.push(command);
    if (subscribeAttempts.length === 1) {
      markFirstAttemptStarted();
      await new Promise<void>((_resolve, reject) => {
        rejectFirstAttempt = reject;
      });
      return "";
    }
    return "";
  });

  let permissionRefreshes = 0;
  t.mock.method(Client.prototype, "sendCommandNoWait", async function sendCommandNoWait() {
    permissionRefreshes++;
    return "";
  });
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse() {
      return [];
    },
  );

  emit("clientEnter", {
    id: 42,
    nickname: "Client event test",
    uid: "self-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  await firstAttemptStarted;
  assert.deepEqual(subscribeAttempts, ["channelsubscribeall"]);
  assert.equal(permissionRefreshes, 0);

  feed("notifyservergroupclientadded clid=42 sgid=6 invokerid=7 invokername=Operator invokeruid=operator-uid");
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(permissionRefreshes, 1);
  assert.deepEqual(subscribeAttempts, ["channelsubscribeall"]);

  rejectFirstAttempt(
    new ServerError("2568", "Insufficient permission to subscribe to all channels"),
  );
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(subscribeAttempts, ["channelsubscribeall", "channelsubscribeall"]);
});

test("resubscribes when a channel is created while the initial subscription is in flight", async t => {
  const { feed, emit, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", {
    configurable: true,
    value: 2,
  });

  const subscribeAttempts: string[] = [];
  let releaseFirstAttempt!: () => void;
  let markFirstAttemptStarted!: () => void;
  const firstAttemptStarted = new Promise<void>(resolve => {
    markFirstAttemptStarted = resolve;
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    if (command !== "channelsubscribeall") return "";
    subscribeAttempts.push(command);
    if (subscribeAttempts.length === 1) {
      markFirstAttemptStarted();
      await new Promise<void>(resolve => {
        releaseFirstAttempt = resolve;
      });
    }
    return "";
  });
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse() {
    return [];
  });

  emit("clientEnter", {
    id: 42,
    nickname: "Client event test",
    uid: "self-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  await firstAttemptStarted;
  assert.deepEqual(subscribeAttempts, ["channelsubscribeall"]);

  feed("notifychannelcreated cid=20 cpid=0 channel_name=Created order=10");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(subscribeAttempts, ["channelsubscribeall"]);

  releaseFirstAttempt();
  for (let attempt = 0; attempt < 4 && subscribeAttempts.length < 2; attempt++) {
    await new Promise(resolve => setImmediate(resolve));
  }

  assert.deepEqual(subscribeAttempts, ["channelsubscribeall", "channelsubscribeall"]);
});

test("waits out TS3 anti-flood before retrying subscribe all channels", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { feed, emit, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", {
    configurable: true,
    value: 2,
  });

  const subscribeAttempts: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    if (command !== "channelsubscribeall") return "";
    subscribeAttempts.push(command);
    if (subscribeAttempts.length === 1) {
      throw new ServerError("524", "client is flooding");
    }
    return "";
  });
  t.mock.method(Client.prototype, "sendCommandNoWait", async function sendCommandNoWait() {
    return "";
  });
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse() {
    return [];
  });
  const warnings: unknown[][] = [];
  t.mock.method(console, "warn", (...args: unknown[]) => {
    warnings.push(args);
  });

  emit("clientEnter", {
    id: 42,
    nickname: "Client event test",
    uid: "self-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(subscribeAttempts, ["channelsubscribeall"]);
  assert.equal(warnings.length, 0);

  feed("notifychannelcreated cid=20 cpid=0 channel_name=Created order=10");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(subscribeAttempts, ["channelsubscribeall"]);

  t.mock.timers.tick(11_999);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(subscribeAttempts, ["channelsubscribeall"]);

  t.mock.timers.tick(1);
  for (let attempt = 0; attempt < 4 && subscribeAttempts.length < 2; attempt++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.deepEqual(subscribeAttempts, ["channelsubscribeall", "channelsubscribeall"]);
  assert.equal(warnings.length, 0);
});

test("serializes concurrent TeamSpeak permission writes instead of rejecting the later one", async t => {
  const { session, replies, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", {
    configurable: true,
    value: 2,
  });
  let activeWrites = 0;
  let maximumActiveWrites = 0;
  const commands: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    activeWrites++;
    maximumActiveWrites = Math.max(maximumActiveWrites, activeWrites);
    await new Promise(resolve => setTimeout(resolve, 25));
    activeWrites--;
  });

  await Promise.all([
    session.handleMessage({
      type: "serverPermissionEdit",
      requestId: 101,
      scope: "serverGroup",
      groupId: "6",
      edit: { id: "b_channel_join_ignore_password", value: 1 },
    }),
    session.handleMessage({
      type: "serverPermissionEdit",
      requestId: 102,
      scope: "serverGroup",
      groupId: "6",
      edit: { id: "i_channel_join_power", value: 50 },
    }),
  ]);

  assert.equal(maximumActiveWrites, 1);
  assert.equal(commands.length, 2);
  assert.deepEqual(
    replies
      .filter(message => message.type === "serverPermissionEditResult")
      .map(message => [message.requestId, message.error]),
    [
      [101, undefined],
      [102, undefined],
    ],
  );
});

test("keeps the permission queue moving after a typed server denial", async t => {
  const { session, replies, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", {
    configurable: true,
    value: 2,
  });
  const commands: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    if (command.includes("permvalue=50")) {
      throw new ServerError("2568", "Insufficient permission modify power");
    }
  });
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse() {
    throw new Error("Permission readback unavailable");
  });

  await Promise.all([
    session.handleMessage({
      type: "serverPermissionEdit",
      requestId: 111,
      scope: "serverGroup",
      groupId: "6",
      edit: { id: "i_channel_join_power", value: 50 },
    }),
    session.handleMessage({
      type: "serverPermissionEdit",
      requestId: 112,
      scope: "serverGroup",
      groupId: "6",
      edit: { id: "i_channel_join_power", value: 30 },
    }),
  ]);

  assert.equal(commands.length, 2);
  const results = replies.filter(message => message.type === "serverPermissionEditResult");
  assert.equal(results.length, 2);
  assert.deepEqual(results[0], {
    type: "serverPermissionEditResult",
    requestId: 111,
    failure: "denied",
    code: 2568,
    error: "TeamSpeak server error: Insufficient permission modify power (id=2568)",
  });
  assert.deepEqual(results[1], {
    type: "serverPermissionEditResult",
    requestId: 112,
  });
});

test("marks a permission command timeout as outcome-unknown", async t => {
  const { session, replies, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", {
    configurable: true,
    value: 2,
  });
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    throw new CommandTimeoutError(command);
  });
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse() {
    throw new Error("Permission readback timed out");
  });

  await session.handleMessage({
    type: "serverPermissionEdit",
    requestId: 121,
    scope: "serverGroup",
    groupId: "6",
    edit: { id: "i_client_talk_power", value: 23 },
  });

  const result = replies.find(message =>
    message.type === "serverPermissionEditResult" && message.requestId === 121
  );
  assert.equal(result?.type, "serverPermissionEditResult");
  assert.equal(result?.type === "serverPermissionEditResult" ? result.failure : undefined, "timeout");
  assert.equal(result?.type === "serverPermissionEditResult" ? result.code : undefined, undefined);
});

test("waits for an active permission write before reading the same scope", async t => {
  const { session, replies, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", {
    configurable: true,
    value: 2,
  });
  let releaseWrite!: () => void;
  let markWriteStarted!: () => void;
  const writeStarted = new Promise<void>(resolve => {
    markWriteStarted = resolve;
  });
  const writeGate = new Promise<void>(resolve => {
    releaseWrite = resolve;
  });
  const readCommands: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    assert.match(command, /^servergroupaddperm\b/);
    markWriteStarted();
    await writeGate;
  });
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse(command: string) {
      readCommands.push(command);
      return [];
    },
  );

  const write = session.handleMessage({
    type: "serverPermissionEdit",
    requestId: 131,
    scope: "serverGroup",
    groupId: "6",
    edit: { id: "i_client_talk_power", value: 25 },
  });
  await writeStarted;
  const read = session.handleMessage({
    type: "serverPermissions",
    requestId: 132,
    scope: "serverGroup",
    groupId: "6",
  });
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.deepEqual(readCommands, []);

  releaseWrite();
  await Promise.all([write, read]);
  assert.match(readCommands.join("\n"), /^servergrouppermlist /m);
  assert.ok(replies.some(message =>
    message.type === "serverPermissionsResult" && message.requestId === 132
  ));
});

test("does not run a queued permission write against a disconnected client", async t => {
  const { session, replies, connectedClient } = await connectForClientEvents(t);
  Object.defineProperty(connectedClient, "status", {
    configurable: true,
    value: 2,
  });
  let releaseWrite!: () => void;
  let markWriteStarted!: () => void;
  const writeStarted = new Promise<void>(resolve => {
    markWriteStarted = resolve;
  });
  const writeGate = new Promise<void>(resolve => {
    releaseWrite = resolve;
  });
  const commands: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(command: string) {
    commands.push(command);
    markWriteStarted();
    await writeGate;
  });

  const first = session.handleMessage({
    type: "serverPermissionEdit",
    requestId: 141,
    scope: "serverGroup",
    groupId: "6",
    edit: { id: "i_client_talk_power", value: 25 },
  });
  await writeStarted;
  const second = session.handleMessage({
    type: "serverPermissionEdit",
    requestId: 142,
    scope: "serverGroup",
    groupId: "6",
    edit: { id: "i_client_talk_power", value: 26 },
  });
  await session.disconnect();
  releaseWrite();
  await Promise.all([first, second]);

  assert.equal(commands.length, 1);
  const secondResult = replies.find(message =>
    message.type === "serverPermissionEditResult" && message.requestId === 142
  );
  assert.equal(secondResult?.type, "serverPermissionEditResult");
  assert.equal(
    secondResult?.type === "serverPermissionEditResult"
      ? secondResult.failure
      : undefined,
    "disconnected",
  );
});

test("drops early client patches whose UID does not match clientEnter", async t => {
  const { replies, feed, emit } = await connectForClientEvents(t);
  feed("notifyclientupdated clid=7 client_nickname=Stale client_unique_identifier=old-uid");

  emit("clientEnter", {
    id: 7,
    nickname: "Current",
    uid: "current-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const clientEvents = replies.filter(message =>
    message.type === "clientEnter" || message.type === "clientUpdated"
  );
  assert.deepEqual(clientEvents.map(message => message.type), ["clientEnter"]);
  assert.equal(
    clientEvents[0]?.type === "clientEnter" ? clientEvents[0].client.nickname : undefined,
    "Current",
  );
});

test("applies a group change that arrives before any client identity metadata", async t => {
  const { replies, feed, emit } = await connectForClientEvents(t);
  feed("notifyservergroupclientadded clid=7 sgid=10");

  emit("clientEnter", {
    id: 7,
    nickname: "Current",
    uid: "target-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const entered = replies.find(message => message.type === "clientEnter");
  assert.equal(entered?.type, "clientEnter");
  assert.deepEqual(
    entered?.type === "clientEnter" ? entered.client.serverGroups : undefined,
    ["10"],
  );
  assert.equal(
    replies.filter(message => message.type === "clientGroupChanged").length,
    1,
  );
});

test("expires early client patches before clientEnter", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_796_300_000_000 });
  const { replies, feed, emit } = await connectForClientEvents(t);
  feed("notifyclientupdated clid=7 client_nickname=Expired client_unique_identifier=target-uid");
  t.mock.timers.tick(5_001);

  emit("clientEnter", {
    id: 7,
    nickname: "Current",
    uid: "target-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const clientEvents = replies.filter(message =>
    message.type === "clientEnter" || message.type === "clientUpdated"
  );
  assert.deepEqual(clientEvents.map(message => message.type), ["clientEnter"]);
  assert.equal(
    clientEvents[0]?.type === "clientEnter" ? clientEvents[0].client.nickname : undefined,
    "Current",
  );
});

test("bounds the pending client patch queue per client", async t => {
  const { replies, feed, emit } = await connectForClientEvents(t);
  feed(Array.from(
    { length: 17 },
    (_, index) => `notifyclientupdated clid=7 client_nickname=name-${index} client_unique_identifier=target-uid`,
  ).join("\0"));

  emit("clientEnter", {
    id: 7,
    nickname: "Joined",
    uid: "target-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const entered = replies.find(message => message.type === "clientEnter");
  assert.equal(entered?.type, "clientEnter");
  assert.equal(entered?.type === "clientEnter" ? entered.client.nickname : undefined, "name-15");
  assert.equal(
    replies.filter(message => message.type === "clientUpdated").length,
    16,
  );
});

test("bounds the pending client patch queue across clients", async t => {
  const { replies, feed, emit } = await connectForClientEvents(t);
  feed(Array.from(
    { length: 65 },
    (_, index) => {
      const clientId = index + 1;
      return `notifyclientupdated clid=${clientId} client_nickname=name-${clientId} client_unique_identifier=uid-${clientId}`;
    },
  ).join("\0"));
  const enter = (clientId: number) => emit("clientEnter", {
    id: clientId,
    nickname: `joined-${clientId}`,
    uid: `uid-${clientId}`,
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  enter(1);
  enter(65);

  const enters = replies.filter(message => message.type === "clientEnter");
  assert.equal(
    enters[0]?.type === "clientEnter" ? enters[0].client.nickname : undefined,
    "name-1",
  );
  assert.equal(
    enters[1]?.type === "clientEnter" ? enters[1].client.nickname : undefined,
    "joined-65",
  );
});

test("clears pending patches after a permanent leave before enter", async t => {
  const { replies, feed, emit } = await connectForClientEvents(t);
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse() {
    return [];
  });
  feed("notifyclientupdated clid=7 client_nickname=Stale client_unique_identifier=target-uid");
  emit("clientLeave", { id: 7, reasonID: 3, reasonMsg: "timeout" });
  emit("clientEnter", {
    id: 7,
    nickname: "Rejoined",
    uid: "target-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const entered = replies.find(message => message.type === "clientEnter");
  assert.equal(entered?.type, "clientEnter");
  assert.equal(entered?.type === "clientEnter" ? entered.client.nickname : undefined, "Rejoined");
  assert.equal(replies.some(message => message.type === "clientUpdated"), false);
});

test("keeps a member through a move transition and recovers its new channel from clientlist", async t => {
  const { replies, emit } = await connectForClientEvents(t);
  emit("clientEnter", {
    id: 7,
    nickname: "Guest",
    uid: "guest-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const commands: string[] = [];
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse(command: string) {
      commands.push(command);
      if (command !== "clientlist -uid -away -voice -groups") return [];
      return [{
        clid: "7",
        cid: "9",
        client_nickname: "Guest",
        client_unique_identifier: "guest-uid",
        client_type: "0",
        client_servergroups: "10",
      }];
    },
  );

  emit("clientLeave", { id: 7, reasonID: 1, reasonMsg: "" });
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(commands, ["clientlist -uid -away -voice -groups"]);
  assert.equal(replies.some(message => message.type === "clientLeave"), false);
  const snapshots = replies.filter(message => message.type === "clients");
  const final = snapshots.at(-1);
  assert.equal(final?.type, "clients");
  const guest = final?.type === "clients"
    ? final.clients.find(member => member.uid === "guest-uid")
    : undefined;
  assert.equal(guest?.cid, "9");
  assert.deepEqual(guest?.serverGroups, ["10"]);
});

test("removes a member immediately when a reason 0 leave is a real disconnect", async t => {
  const { replies, emit } = await connectForClientEvents(t);
  emit("clientEnter", {
    id: 7,
    nickname: "Guest",
    uid: "guest-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  emit("clientLeave", { id: 7, reasonID: 0, reasonMsg: "" });
  await new Promise(resolve => setImmediate(resolve));

  const leave = replies.find(message => message.type === "clientLeave");
  assert.equal(leave?.type, "clientLeave");
  assert.equal(leave?.type === "clientLeave" ? leave.id : undefined, 7);
  const leaveIndex = replies.indexOf(leave!);
  const final = replies
    .slice(leaveIndex + 1)
    .filter(message => message.type === "clients")
    .at(-1);
  assert.equal(
    final?.type === "clients" && final.clients.some(member => member.id === 7),
    false,
  );
});

test("an empty authoritative clientlist keeps the cached member during a transition", async t => {
  const { replies, emit } = await connectForClientEvents(t);
  emit("clientEnter", {
    id: 7,
    nickname: "Guest",
    uid: "guest-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  t.mock.method(Client.prototype, "execCommandWithResponse", async function execCommandWithResponse() {
    return [];
  });

  emit("clientLeave", { id: 7, reasonID: 2, reasonMsg: "" });
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(replies.some(message => message.type === "clientLeave"), false);
  const final = replies.filter(message => message.type === "clients").at(-1);
  assert.equal(final?.type, "clients");
  assert.equal(
    final?.type === "clients" ? final.clients.some(member => member.uid === "guest-uid") : false,
    true,
  );
});

for (const reasonID of [1, 2]) {
  test(`a denied clientlist keeps a reason ${reasonID} transition member and accepts later moves`, async t => {
    const { replies, emit } = await connectForClientEvents(t);
    emit("clientEnter", {
      id: 7,
      nickname: "Guest",
      uid: "guest-uid",
      channelID: 1n,
      type: 0,
      serverGroups: [],
    });

    const commands: string[] = [];
    t.mock.method(
      Client.prototype,
      "execCommandWithResponse",
      async function execCommandWithResponse(command: string) {
        commands.push(command);
        if (command === "clientlist -uid -away -voice -groups") {
          throw new ServerError("2568", "insufficient client permissions");
        }
        return [];
      },
    );

    emit("clientLeave", { id: 7, reasonID, reasonMsg: "" });
    await new Promise(resolve => setImmediate(resolve));

    assert.deepEqual(commands, ["clientlist -uid -away -voice -groups"]);
    assert.equal(replies.some(message => message.type === "clientLeave"), false);
    const retained = replies.filter(message => message.type === "clients").at(-1);
    assert.equal(retained?.type, "clients");
    assert.equal(
      retained?.type === "clients"
        ? retained.clients.some(member => member.uid === "guest-uid" && member.cid === "1")
        : false,
      true,
    );

    emit("clientMoved", {
      id: 7,
      targetChannelID: 9n,
      invokerID: 0,
      invokerName: "",
      invokerUID: "",
      reasonID: 1,
      reasonMsg: "",
    });

    const moved = replies.find(message => message.type === "clientMoved");
    assert.equal(moved?.type, "clientMoved");
    assert.equal(
      moved?.type === "clientMoved" ? moved.client?.cid : undefined,
      "9",
    );
    const final = replies.filter(message => message.type === "clients").at(-1);
    assert.equal(final?.type, "clients");
    assert.equal(
      final?.type === "clients"
        ? final.clients.some(member => member.uid === "guest-uid" && member.cid === "9")
        : false,
      true,
    );
  });
}

test("a denied background clientlist cannot undo a reason 0 disconnect", async t => {
  const { replies, emit } = await connectForClientEvents(t);
  emit("clientEnter", {
    id: 7,
    nickname: "Guest",
    uid: "guest-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const commands: string[] = [];
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse(command: string) {
      commands.push(command);
      if (command === "clientlist -uid -away -voice -groups") {
        throw new ServerError("2568", "insufficient client permissions");
      }
      return [];
    },
  );

  emit("clientLeave", { id: 7, reasonID: 0, reasonMsg: "" });
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(commands, ["clientlist -uid -away -voice -groups"]);
  const leave = replies.find(message => message.type === "clientLeave");
  assert.equal(leave?.type, "clientLeave");
  assert.equal(leave?.type === "clientLeave" ? leave.id : undefined, 7);
  const leaveIndex = replies.indexOf(leave!);
  const snapshotAfterLeave = replies
    .slice(leaveIndex + 1)
    .find(message => message.type === "clients");
  assert.equal(snapshotAfterLeave?.type, "clients");
  assert.equal(
    snapshotAfterLeave?.type === "clients"
      ? snapshotAfterLeave.clients.some(member => member.uid === "guest-uid")
      : true,
    false,
  );
  const final = replies.filter(message => message.type === "clients").at(-1);
  assert.equal(final?.type, "clients");
  assert.equal(
    final?.type === "clients"
      ? final.clients.some(member => member.uid === "guest-uid")
      : true,
    false,
  );
});

test("queues a tail clientlist read when reconciliation is requested in flight", async t => {
  const { replies, emit } = await connectForClientEvents(t);
  const enter = (id: number, nickname: string, uid: string) => emit("clientEnter", {
    id,
    nickname,
    uid,
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  enter(7, "Guest", "guest-uid");
  enter(8, "Ghost", "ghost-uid");

  const commands: string[] = [];
  let resolveFirst!: (rows: Record<string, string>[]) => void;
  const firstResult = new Promise<Record<string, string>[]>(resolve => {
    resolveFirst = resolve;
  });
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse(command: string) {
      commands.push(command);
      if (command !== "clientlist -uid -away -voice -groups") return [];
      if (commands.length === 1) return firstResult;
      return [
        {
          clid: "7",
          cid: "9",
          client_nickname: "Guest",
          client_unique_identifier: "guest-uid",
          client_type: "0",
          client_servergroups: "",
        },
        {
          clid: "9",
          cid: "10",
          client_nickname: "Late",
          client_unique_identifier: "late-uid",
          client_type: "0",
          client_servergroups: "",
        },
      ];
    },
  );

  emit("clientLeave", { id: 7, reasonID: 1, reasonMsg: "" });
  emit("clientLeave", { id: 8, reasonID: 2, reasonMsg: "" });
  assert.deepEqual(commands, ["clientlist -uid -away -voice -groups"]);

  resolveFirst([{
    clid: "7",
    cid: "9",
    client_nickname: "Guest",
    client_unique_identifier: "guest-uid",
    client_type: "0",
    client_servergroups: "",
  }]);
  for (let attempt = 0; attempt < 4 && commands.length < 2; attempt++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(commands, [
    "clientlist -uid -away -voice -groups",
    "clientlist -uid -away -voice -groups",
  ]);
  const final = replies.filter(message => message.type === "clients").at(-1);
  assert.equal(final?.type, "clients");
  assert.deepEqual(
    final?.type === "clients" ? final.clients.map(member => member.uid).sort() : [],
    ["guest-uid", "late-uid"],
  );
});

test("does not let a stale clientlist overwrite a move that arrives in flight", async t => {
  const { replies, emit } = await connectForClientEvents(t);
  emit("clientEnter", {
    id: 7,
    nickname: "Guest",
    uid: "guest-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const commands: string[] = [];
  let resolveFirst!: (rows: Record<string, string>[]) => void;
  const firstResult = new Promise<Record<string, string>[]>(resolve => {
    resolveFirst = resolve;
  });
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse(command: string) {
      commands.push(command);
      if (command !== "clientlist -uid -away -voice -groups") return [];
      if (commands.length === 1) return firstResult;
      return [{
        clid: "7",
        cid: "9",
        client_nickname: "Guest",
        client_unique_identifier: "guest-uid",
        client_type: "0",
        client_servergroups: "",
      }];
    },
  );

  emit("clientLeave", { id: 7, reasonID: 1, reasonMsg: "" });
  emit("clientMoved", {
    id: 7,
    targetChannelID: 9n,
    invokerID: 0,
    invokerName: "",
    invokerUID: "",
    reasonID: 1,
    reasonMsg: "",
  });
  const snapshotsAfterMove = replies.filter(message => message.type === "clients").length;

  resolveFirst([{
    clid: "7",
    cid: "1",
    client_nickname: "Guest",
    client_unique_identifier: "guest-uid",
    client_type: "0",
    client_servergroups: "",
  }]);
  for (let attempt = 0; attempt < 8 && commands.length < 2; attempt++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(commands, [
    "clientlist -uid -away -voice -groups",
    "clientlist -uid -away -voice -groups",
  ]);
  const snapshots = replies
    .filter(message => message.type === "clients")
    .slice(snapshotsAfterMove);
  assert.ok(snapshots.length > 0);
  for (const snapshot of snapshots) {
    const guest = snapshot.clients.find(member => member.uid === "guest-uid");
    assert.equal(guest?.cid, "9");
  }
});

test("does not let an in-flight clientlist delete a member that enters later", async t => {
  const { replies, emit } = await connectForClientEvents(t);
  emit("clientEnter", {
    id: 7,
    nickname: "Guest",
    uid: "guest-uid",
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });

  const commands: string[] = [];
  let resolveFirst!: (rows: Record<string, string>[]) => void;
  const firstResult = new Promise<Record<string, string>[]>(resolve => {
    resolveFirst = resolve;
  });
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse(command: string) {
      commands.push(command);
      if (command !== "clientlist -uid -away -voice -groups") return [];
      if (commands.length === 1) return firstResult;
      return [
        {
          clid: "7",
          cid: "9",
          client_nickname: "Guest",
          client_unique_identifier: "guest-uid",
          client_type: "0",
          client_servergroups: "",
        },
        {
          clid: "8",
          cid: "10",
          client_nickname: "Late",
          client_unique_identifier: "late-uid",
          client_type: "0",
          client_servergroups: "",
        },
      ];
    },
  );

  emit("clientLeave", { id: 7, reasonID: 1, reasonMsg: "" });
  emit("clientEnter", {
    id: 8,
    nickname: "Late",
    uid: "late-uid",
    channelID: 10n,
    type: 0,
    serverGroups: [],
  });
  const snapshotsAfterEnter = replies.filter(message => message.type === "clients").length;

  resolveFirst([{
    clid: "7",
    cid: "9",
    client_nickname: "Guest",
    client_unique_identifier: "guest-uid",
    client_type: "0",
    client_servergroups: "",
  }]);
  for (let attempt = 0; attempt < 8 && commands.length < 2; attempt++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(commands, [
    "clientlist -uid -away -voice -groups",
    "clientlist -uid -away -voice -groups",
  ]);
  const snapshots = replies
    .filter(message => message.type === "clients")
    .slice(snapshotsAfterEnter);
  assert.ok(snapshots.length > 0);
  for (const snapshot of snapshots) {
    assert.equal(
      snapshot.clients.some(member => member.uid === "late-uid"),
      true,
    );
  }
});

test("tail reconciliation removes a true ghost while preserving consecutive moves and a new member", async t => {
  const { replies, emit } = await connectForClientEvents(t);
  const enter = (id: number, nickname: string, uid: string) => emit("clientEnter", {
    id,
    nickname,
    uid,
    channelID: 1n,
    type: 0,
    serverGroups: [],
  });
  enter(7, "Guest", "guest-uid");
  enter(8, "Ghost", "ghost-uid");

  const commands: string[] = [];
  let resolveFirst!: (rows: Record<string, string>[]) => void;
  const firstResult = new Promise<Record<string, string>[]>(resolve => {
    resolveFirst = resolve;
  });
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse(command: string) {
      commands.push(command);
      if (command !== "clientlist -uid -away -voice -groups") return [];
      if (commands.length === 1) return firstResult;
      return [
        {
          clid: "7",
          cid: "10",
          client_nickname: "Guest",
          client_unique_identifier: "guest-uid",
          client_type: "0",
          client_servergroups: "",
        },
        {
          clid: "9",
          cid: "11",
          client_nickname: "New",
          client_unique_identifier: "new-uid",
          client_type: "0",
          client_servergroups: "",
        },
      ];
    },
  );

  emit("clientLeave", { id: 7, reasonID: 1, reasonMsg: "" });
  emit("clientMoved", {
    id: 7,
    targetChannelID: 9n,
    invokerID: 0,
    invokerName: "",
    invokerUID: "",
    reasonID: 1,
    reasonMsg: "",
  });
  emit("clientMoved", {
    id: 7,
    targetChannelID: 10n,
    invokerID: 0,
    invokerName: "",
    invokerUID: "",
    reasonID: 1,
    reasonMsg: "",
  });
  enter(9, "New", "new-uid");

  resolveFirst([
    {
      clid: "7",
      cid: "1",
      client_nickname: "Guest",
      client_unique_identifier: "guest-uid",
      client_type: "0",
      client_servergroups: "",
    },
    {
      clid: "8",
      cid: "1",
      client_nickname: "Ghost",
      client_unique_identifier: "ghost-uid",
      client_type: "0",
      client_servergroups: "",
    },
  ]);
  for (let attempt = 0; attempt < 8 && commands.length < 2; attempt++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(commands, [
    "clientlist -uid -away -voice -groups",
    "clientlist -uid -away -voice -groups",
  ]);
  const final = replies.filter(message => message.type === "clients").at(-1);
  assert.equal(final?.type, "clients");
  assert.deepEqual(
    final?.type === "clients" ? final.clients.map(member => [member.uid, member.cid]).sort() : [],
    [
      ["guest-uid", "10"],
      ["new-uid", "11"],
    ],
  );
});

test("a channel tree drop reports a failed item and continues moving the selection", async t => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });
  let connectedClient: Client | undefined;
  t.mock.method(Client.prototype, "connect", async function connect(this: Client) {
    connectedClient = this;
  });
  t.mock.method(Client.prototype, "waitConnected", async function waitConnected() {});
  t.mock.method(Client.prototype, "disconnect", async function disconnect() {});
  t.after(() => session.close());
  await session.handleMessage({
    type: "connect",
    addr: "127.0.0.1:9987",
    nickname: "Tree drop test",
    identity: generateIdentity(0).toString(),
  });
  assert.ok(connectedClient);
  const feed = (text: string) => connectedClient!.handler.onPacket?.({
    id: 0,
    clientID: 42,
    generationID: 0,
    receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from(text),
  } as Packet);
  feed("notifychannelcreated cid=20 cpid=0 channel_name=Target order=10");
  feed("notifychannelcreated cid=7 cpid=1 channel_name=First order=30");
  feed("notifychannelcreated cid=8 cpid=1 channel_name=Second order=31");

  const attempts: string[] = [];
  t.mock.method(Client.prototype, "execCommand", async function execCommand(this: Client, command: string) {
    attempts.push(command);
    if (attempts.length === 1) throw new Error("Channel move denied");
    return "";
  });
  await session.handleMessage({
    type: "treeDrop",
    requestId: 71,
    destination: "20",
    placement: "inside",
    channels: ["7", "8"],
    members: [],
  });

  assert.equal(attempts.length, 2);
  assert.match(attempts[0] ?? "", /^channelmove cid=7 cpid=20 order=0$/);
  assert.match(attempts[1] ?? "", /^channelmove cid=8 cpid=20 order=0$/);
  assert.deepEqual(
    replies.filter(message => message.type === "treeDropProgress" || message.type === "treeDropResult"),
    [
      {
        type: "treeDropProgress",
        requestId: 71,
        kind: "channel",
        id: "7",
        moved: 0,
        failed: 1,
        error: "Channel move denied",
      },
      {
        type: "treeDropProgress",
        requestId: 71,
        kind: "channel",
        id: "8",
        moved: 1,
        failed: 1,
      },
      {
        type: "treeDropResult",
        requestId: 71,
        moved: 1,
        failed: 1,
      },
    ],
  );
});

function whisperClient() {
  const sent: { type: PacketType; data: Uint8Array; flags: number }[] = [];
  const fake = {
    status: 2,
    handler: {
      sendPacket(type: PacketType, data: Uint8Array, flags: number) {
        sent.push({ type, data, flags });
      },
    },
  } as unknown as Client;
  return { fake, sent };
}

function client(id: number): ClientEntry {
  return {
    id,
    nickname: `client-${id}`,
    cid: "1",
    uid: `uid-${id}`,
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
}

test("identity status reports the persisted identity and rejects unsafe targets", async t => {
  const identity = generateIdentity(0);
  const { session, replies } = await connectForIdentityTest(t, identity);
  let level = 12;
  t.mock.method(Identity.prototype, "securityLevel", function securityLevel() {
    return level;
  });
  t.mock.method(
    Identity.prototype,
    "upgradeToLevel",
    async function upgradeToLevel(targetLevel: number) {
      level = targetLevel;
    },
  );

  await session.handleMessage({ type: "identityStatus", requestId: 1 });
  await session.handleMessage({ type: "improveIdentity", requestId: 2, targetLevel: 11 });
  await session.handleMessage({ type: "improveIdentity", requestId: 3, targetLevel: 101 });
  await session.handleMessage({ type: "improveIdentity", requestId: 4, targetLevel: 12.5 });
  await session.handleMessage({ type: "improveIdentity", requestId: 5, targetLevel: 12 });

  assert.deepEqual(replies, [
    {
      type: "identityStatusResult",
      requestId: 1,
      currentLevel: 12,
      uid: getUidFromPublicKey(identity.publicKeyBase64()),
      identity: identity.toString(),
    },
    {
      type: "identityImproveResult",
      requestId: 2,
      targetLevel: 11,
      level: 12,
      identity: identity.toString(),
      error: "Identity security level must be between 12 and 100",
    },
    {
      type: "identityImproveResult",
      requestId: 3,
      targetLevel: 101,
      level: 12,
      identity: identity.toString(),
      error: "Identity security level must be between 12 and 100",
    },
    {
      type: "identityImproveResult",
      requestId: 4,
      targetLevel: 12.5,
      level: 12,
      identity: identity.toString(),
      error: "Identity security level must be between 12 and 100",
    },
    {
      type: "identityImproveProgress",
      requestId: 5,
      level: 12,
      targetLevel: 13,
    },
    {
      type: "identityImproveResult",
      requestId: 5,
      targetLevel: 13,
      level: 13,
      identity: identity.toString(),
    },
  ]);
  session.close();
});

test("identity status exposes a local UID before any server connection", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });

  await session.handleMessage({ type: "identityStatus", requestId: 41 });

  const result = replies.find(message =>
    message.type === "identityStatusResult" && message.requestId === 41
  );
  assert.equal(result?.type, "identityStatusResult");
  assert.equal(
    result?.type === "identityStatusResult" ? result.uid : undefined,
    result?.type === "identityStatusResult" && result.identity
      ? getUidFromPublicKey(identityFromString(result.identity).publicKeyBase64())
      : undefined,
  );
  assert.ok(result?.type === "identityStatusResult" ? result.uid : undefined);
  session.close();
});

test("identity creation returns a new serializable identity without changing the current one", async t => {
  const currentIdentity = generateIdentity(0);
  const { session, replies } = await connectForIdentityTest(t, currentIdentity);

  await session.handleMessage({ type: "identityCreate", requestId: 42 });
  await session.handleMessage({ type: "identityStatus", requestId: 43 });

  const created = replies.find(message =>
    message.type === "identityCreateResult" && message.requestId === 42
  );
  assert.equal(created?.type, "identityCreateResult");
  assert.equal(created?.error, undefined);
  const serialized = created?.type === "identityCreateResult" ? created.identity : undefined;
  assert.equal(typeof serialized, "string");
  const parsed = identityFromString(serialized || "");
  assert.equal(created?.type === "identityCreateResult" ? created.uid : undefined,
    getUidFromPublicKey(parsed.publicKeyBase64()));
  assert.equal(created?.type === "identityCreateResult" ? created.level : undefined,
    parsed.securityLevel());

  const current = replies.find(message =>
    message.type === "identityStatusResult" && message.requestId === 43
  );
  assert.equal(
    current?.type === "identityStatusResult" ? current.uid : undefined,
    getUidFromPublicKey(currentIdentity.publicKeyBase64()),
  );
  session.close();
});

test("identity inspection returns UID and level for every bounded identity", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });
  const identities = [generateIdentity(0), generateIdentity(8)];

  await session.handleMessage({
    type: "identityInspect",
    requestId: 44,
    identities: identities.map(identity => identity.toString()),
  });

  const result = replies.find(message =>
    message.type === "identityInspectResult" && message.requestId === 44
  );
  assert.equal(result?.type, "identityInspectResult");
  assert.equal(result?.error, undefined);
  const inspected = result?.type === "identityInspectResult" ? result.identities : undefined;
  assert.equal(inspected?.length, identities.length);
  inspected?.forEach((entry, index) => {
    const parsed = identityFromString(entry.identity);
    const source = identities[index];
    assert.equal(entry.uid, getUidFromPublicKey(source.publicKeyBase64()));
    assert.equal(entry.uid, getUidFromPublicKey(parsed.publicKeyBase64()));
    assert.equal(entry.level, source.securityLevel());
    assert.equal(entry.level, parsed.securityLevel());
  });
  session.close();
});

test("identity inspection rejects malformed, oversized and excessive inputs without echoing them", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });
  const privateMarker = "private-identity-must-not-be-echoed";

  await session.handleMessage({
    type: "identityInspect",
    requestId: 45,
    identities: [privateMarker],
  });
  await session.handleMessage({
    type: "identityInspect",
    requestId: 46,
    identities: [privateMarker.repeat(2_500)],
  });
  await session.handleMessage({
    type: "identityInspect",
    requestId: 47,
    identities: Array.from({ length: 129 }, () => privateMarker),
  });

  const results = replies.filter(message => message.type === "identityInspectResult");
  assert.equal(results.length, 3);
  results.forEach((result, index) => {
    assert.equal(result.type, "identityInspectResult");
    assert.equal(result.type === "identityInspectResult" ? result.requestId : undefined, 45 + index);
    assert.equal(
      result.type === "identityInspectResult" ? result.identities : undefined,
      undefined,
    );
    assert.equal(typeof result.error, "string");
    assert.equal(result.error?.includes(privateMarker), false);
  });
  session.close();
});

test("identity improvement updates the persisted identity before reporting completion", async t => {
  const identity = generateIdentity(0);
  const initialIdentity = identity.toString();
  const { session, replies } = await connectForIdentityTest(t, identity);
  let level = 8;
  let receivedSignal: AbortSignal | undefined;
  t.mock.method(Identity.prototype, "securityLevel", function securityLevel() {
    return level;
  });
  t.mock.method(
    Identity.prototype,
    "upgradeToLevel",
    async function upgradeToLevel(this: Identity, targetLevel: number, signal?: AbortSignal) {
      receivedSignal = signal;
      this.offset = 987_654_321n;
      level = targetLevel;
    },
  );

  await session.handleMessage({ type: "improveIdentity", requestId: 21, targetLevel: 10 });
  await session.handleMessage({ type: "identityStatus", requestId: 22 });

  const upgradeResult = replies.find(message =>
    message.type === "identityImproveResult" && message.requestId === 21
  );
  const upgradedIdentity = upgradeResult?.type === "identityImproveResult"
    ? upgradeResult.identity
    : undefined;
  assert.equal(receivedSignal?.aborted, false);
  assert.equal(level, 10);
  assert.ok(upgradedIdentity);
  assert.notEqual(upgradedIdentity, initialIdentity);
  assert.deepEqual(replies, [
    {
      type: "identityImproveProgress",
      requestId: 21,
      level: 8,
      targetLevel: 10,
    },
    {
      type: "identityImproveResult",
      requestId: 21,
      targetLevel: 10,
      level: 10,
      identity: upgradedIdentity,
    },
    {
      type: "identityStatusResult",
      requestId: 22,
      currentLevel: 10,
      uid: getUidFromPublicKey(identity.publicKeyBase64()),
      identity: upgradedIdentity,
    },
  ]);
  session.close();
});

test("identity improvement reports progress, rejects overlap and cancels stale work", async t => {
  const identity = generateIdentity(0);
  const { session, replies } = await connectForIdentityTest(t, identity);
  let level = 8;
  let upgradeSignal: AbortSignal | undefined;
  t.mock.method(Identity.prototype, "securityLevel", function securityLevel() {
    return level;
  });
  t.mock.method(
    Identity.prototype,
    "upgradeToLevel",
    async function upgradeToLevel(_targetLevel: number, signal?: AbortSignal) {
      upgradeSignal = signal;
      return new Promise<void>((_resolve, reject) => {
        if (signal?.aborted) {
          reject(signal.reason);
          return;
        }
        signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    },
  );

  const firstUpgrade = session.handleMessage({
    type: "improveIdentity",
    requestId: 31,
    targetLevel: 12,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(upgradeSignal);

  await session.handleMessage({ type: "improveIdentity", requestId: 32, targetLevel: 12 });
  level = 9;
  await new Promise(resolve => setTimeout(resolve, 300));
  await session.handleMessage({ type: "identityStatus", requestId: 9001 });
  assert.ok(replies.some(message =>
    message.type === "identityImproveProgress" &&
    message.requestId === 31 &&
    message.level === 9
  ));

  await session.handleMessage({ type: "cancelIdentityImprove", requestId: 31 });
  await firstUpgrade;

  assert.equal(upgradeSignal.aborted, true);
  assert.deepEqual(
    replies.find(message =>
      message.type === "identityStatusResult" && message.requestId === 9001
    ),
    {
      type: "identityStatusResult",
      requestId: 9001,
      currentLevel: 9,
      uid: getUidFromPublicKey(identity.publicKeyBase64()),
      identity: identity.toString(),
    },
  );
  assert.deepEqual(
    replies.filter(message =>
      message.type === "identityImproveResult" && message.requestId === 31
    ),
    [{
      type: "identityImproveResult",
      requestId: 31,
      targetLevel: 12,
      level: 9,
      identity: identity.toString(),
      cancelled: true,
    }],
  );
  assert.deepEqual(
    replies.find(message =>
      message.type === "identityImproveResult" && message.requestId === 32
    ),
    {
      type: "identityImproveResult",
      requestId: 32,
      targetLevel: 12,
      error: "An identity security level upgrade is already in progress",
    },
  );

  let closeSignal: AbortSignal | undefined;
  t.mock.method(
    Identity.prototype,
    "upgradeToLevel",
    async function upgradeToLevel(_targetLevel: number, signal?: AbortSignal) {
      closeSignal = signal;
      return new Promise<void>((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    },
  );
  const secondUpgrade = session.handleMessage({
    type: "improveIdentity",
    requestId: 33,
    targetLevel: 11,
  });
  await new Promise(resolve => setImmediate(resolve));
  session.close();
  await secondUpgrade;

  assert.equal(closeSignal?.aborted, true);
  assert.equal(
    replies.some(message =>
      message.type === "identityImproveResult" && message.requestId === 33
    ),
    false,
  );
});

for (const reasonID of [1, 2]) {
  test(`left-view transition reason ${reasonID} retains the client`, () => {
    const clients = new Map([[42, client(42)]]);

    assert.equal(applyClientLeave(clients, 42, reasonID), false);
    assert.equal(clients.has(42), true);
  });
}

for (const reasonID of [0, 3, 4, 5, 6, 8]) {
  test(`left-view permanent reason ${reasonID} removes the client`, () => {
    const clients = new Map([[42, client(42)]]);

    assert.equal(applyClientLeave(clients, 42, reasonID), true);
    assert.equal(clients.has(42), false);
  });
}

test("waits for clientMoved before acknowledging an own channel move", async t => {
  const { session, replies, emit } = await connectForClientEvents(t);
  t.mock.method(Client.prototype, "execCommand", async function execCommand() {});
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse() {
      return [];
    },
  );

  const joining = session.handleMessage({ type: "join", cid: "50", requestId: 9 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(replies.some(message => message.type === "joined"), false);

  emit("clientMoved", {
    id: 42,
    targetChannelID: 50n,
    invokerID: 42,
    invokerName: "Client event test",
    invokerUID: "self-uid",
    reasonID: 1,
  });
  await joining;

  assert.deepEqual(
    replies
      .filter(message => message.type === "clientMoved" || message.type === "joined")
      .map(message => message.type),
    ["clientMoved", "joined"],
  );
});

test("item details wait for an in-flight channel move before reading workspace state", async t => {
  const { session, replies, emit } = await connectForClientEvents(t);
  t.mock.method(Client.prototype, "execCommand", async function execCommand() {});
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse() {
      return [];
    },
  );

  const joining = session.handleMessage({ type: "join", cid: "50", requestId: 12 });
  await new Promise(resolve => setImmediate(resolve));
  const details = session.handleMessage({
    type: "itemDetails",
    target: { kind: "server", id: "0" },
    includePermissions: false,
    requestId: 13,
  });
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(replies.some(message => message.type === "itemDetails"), false);

  emit("clientMoved", {
    id: 42,
    targetChannelID: 50n,
    invokerID: 42,
    invokerName: "Client event test",
    invokerUID: "self-uid",
    reasonID: 1,
  });
  await Promise.all([joining, details]);

  assert.deepEqual(
    replies
      .filter(message => message.type === "joined" || message.type === "itemDetails")
      .map(message => message.type),
    ["joined", "itemDetails"],
  );
});

test("a failed concurrent channel move releases only its own workspace gate", async t => {
  const { session, replies, emit } = await connectForClientEvents(t);
  t.mock.method(Client.prototype, "execCommand", async function execCommand() {});
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse() {
      return [];
    },
  );

  const failed = session.handleMessage({ type: "join", cid: "invalid", requestId: 14 });
  const joining = session.handleMessage({ type: "join", cid: "60", requestId: 15 });
  await new Promise(resolve => setImmediate(resolve));
  const details = session.handleMessage({
    type: "itemDetails",
    target: { kind: "server", id: "0" },
    includePermissions: false,
    requestId: 16,
  });
  await failed;
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(replies.some(message => message.type === "joined"), false);
  assert.equal(replies.some(message => message.type === "itemDetails"), false);

  emit("clientMoved", {
    id: 42,
    targetChannelID: 60n,
    invokerID: 42,
    invokerName: "Client event test",
    invokerUID: "self-uid",
    reasonID: 1,
  });
  await Promise.all([joining, details]);

  assert.deepEqual(
    replies
      .filter(message =>
        message.type === "joined" ||
        message.type === "joinFailed" ||
        message.type === "itemDetails"
      )
      .map(message => message.type),
    ["joinFailed", "joined", "itemDetails"],
  );
});

test("keeps the legacy joined acknowledgement when clientMoved is unavailable", async t => {
  const { session, replies } = await connectForClientEvents(t);
  t.mock.method(Client.prototype, "execCommand", async function execCommand() {});
  t.mock.timers.enable({ apis: ["setTimeout"] });

  const joining = session.handleMessage({ type: "join", cid: "50", requestId: 10 });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(replies.some(message => message.type === "joined"), false);

  t.mock.timers.tick(750);
  await joining;

  assert.deepEqual(
    replies.find(message => message.type === "joined"),
    { type: "joined", cid: "50", requestId: 10 },
  );
});

test("finishes a pending channel move when TeamSpeak disconnects", async t => {
  const { session, replies, emit } = await connectForClientEvents(t);
  t.mock.method(Client.prototype, "execCommand", async function execCommand() {});
  t.mock.method(
    Client.prototype,
    "execCommandWithResponse",
    async function execCommandWithResponse() {
      return [];
    },
  );

  const joining = session.handleMessage({ type: "join", cid: "50", requestId: 11 });
  await Promise.resolve();
  const details = session.handleMessage({
    type: "itemDetails",
    target: { kind: "server", id: "0" },
    includePermissions: false,
    requestId: 12,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(replies.some(message => message.type === "itemDetails"), false);

  emit("disconnected", new Error("socket lost"));
  assert.equal(replies.some(message => message.type === "disconnected"), true);
  await Promise.all([joining, details]);

  assert.equal(replies.some(message => message.type === "joined"), false);
  const failure = replies.find(message => message.type === "joinFailed");
  assert.equal(failure?.type, "joinFailed");
  assert.equal(
    failure?.type === "joinFailed" ? failure.message : undefined,
    "TeamSpeak disconnected before the channel move completed",
  );
  assert.equal(replies.some(message => message.type === "itemDetails"), true);
});

test("a failed channel move preserves its channel and request ID", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });

  await session.handleMessage({ type: "join", cid: "42", requestId: 7 });

  assert.deepEqual(replies, [{
    type: "joinFailed",
    cid: "42",
    requestId: 7,
    message: "Not connected to a TeamSpeak server",
    passwordRequired: false,
  }]);
});

test("acknowledges valid whisper receive modes and rejects unsupported values", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });

  await session.handleMessage({
    type: "setWhisperReceiveMode",
    requestId: 12,
    mode: 1,
  });
  await session.handleMessage({
    type: "setWhisperReceiveMode",
    requestId: 13,
    mode: 2,
  });
  await session.handleMessage({
    type: "setWhisperReceiveMode",
    requestId: 14,
    mode: 4,
  });

  assert.deepEqual(replies, [
    { type: "setWhisperReceiveModeResult", requestId: 12, mode: 1 },
    { type: "setWhisperReceiveModeResult", requestId: 13, mode: 2 },
    {
      type: "setWhisperReceiveModeResult",
      requestId: 14,
      error: "Invalid whisper receive mode",
    },
  ]);
});

test("nickname updates reject impossible values with a correlated result", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });

  await session.handleMessage({ type: "setNickname", nickname: "x".repeat(31), requestId: 8 });

  assert.deepEqual(replies, [{
    type: "setNicknameResult",
    requestId: 8,
    error: "A nickname can contain at most 30 characters",
  }]);
});

test("channel transfer limits accept 0 and reject unsafe values", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });

  await session.handleMessage({
    type: "setChannelTransferLimits",
    requestId: 11,
    uploadBps: 1_048_576,
    downloadBps: 0,
  });
  await session.handleMessage({
    type: "setChannelTransferLimits",
    requestId: 12,
    uploadBps: 1,
    downloadBps: 26_843_545_601,
  });

  assert.deepEqual(replies, [
    {
      type: "setChannelTransferLimitsResult",
      requestId: 11,
      uploadBps: 1_048_576,
      downloadBps: 0,
    },
    {
      type: "setChannelTransferLimitsResult",
      requestId: 12,
      error: "Channel transfer limits must be 0 or between 1048576 and 26843545600 bytes per second",
    },
  ]);
});

test("server snapshot workspace requests preserve request correlation", async () => {
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  });
  const document: ServerSnapshotDocument = {
    type: serverSnapshotType,
    schemaVersion: serverSnapshotSchemaVersion,
    meta: { createdAt: "2026-12-06T00:00:00.000Z" },
    catalog: [{ id: "test" }],
  };
  const applyResult: ServerSnapshotApplyResult = {
    success: true,
    errors: [],
    channelIds: [],
    serverGroupIds: [],
    channelGroupIds: [],
    iconIds: [],
  };
  const requests: ClientMessage[] = [
    { type: "serverSnapshot/capabilities", requestId: 21 },
    {
      type: "serverSnapshot/create",
      requestId: 22,
      operationId: "snapshot-create-test",
      options: {
        createdBy: "test",
        includeServerSettings: true,
        includeChannels: true,
        includeServerGroups: true,
        includeServerGroupMembers: false,
        includeChannelGroups: true,
        includeIcons: false,
      },
    },
    {
      type: "serverSnapshot/apply",
      requestId: 23,
      operationId: "snapshot-apply-test",
      document,
      conflictResolution: "skip",
    },
    { type: "serverSnapshot/revert", requestId: 24, operationId: "snapshot-apply-test" },
  ];

  for (const request of requests) await session.handleMessage(request);
  await session.handleMessage({ type: "serverSnapshot/capabilities", requestId: 1.5 });

  assert.deepEqual(replies, [21, 22, 23, 24].map(requestId => ({
    type: "serverSnapshotResult",
    requestId,
    error: "Not connected to a TeamSpeak server",
  })));
});

test("retains a failed or partial snapshot apply for revert", () => {
  const ledger = new ServerSnapshotOperationLedger();
  const connectedClient = {} as Client;
  const operation = ledger.begin(connectedClient, "snapshot-apply-partial");
  ledger.finish(operation);
  const applyResult: ServerSnapshotApplyResult = {
    success: false,
    errors: [{ message: "second channel failed" }],
    channelIds: ["101", "102"],
    serverGroupIds: ["201"],
    channelGroupIds: [],
    iconIds: [301],
    previousState: { defaultChannelId: "1" },
  };

  ledger.retainApply(operation, applyResult);

  assert.equal(operation.executorFinished, true);
  assert.equal(operation.cancelRequested, false);
  assert.equal(
    ledger.findApply(connectedClient, "snapshot-apply-partial")?.applyResult,
    applyResult,
  );
  assert.equal(ledger.findApply({} as Client, "snapshot-apply-partial"), undefined);
  assert.equal(ledger.findApply(connectedClient, "unknown"), undefined);
  ledger.release(operation);
});

test("keeps the executor result after cancellation and records partial revert progress", () => {
  const ledger = new ServerSnapshotOperationLedger();
  const connectedClient = {} as Client;
  const apply = ledger.begin(connectedClient, "snapshot-apply-cancelled");
  ledger.requestCancel(apply, 71);

  assert.deepEqual({
    cancelRequested: apply.cancelRequested,
    executorFinished: apply.executorFinished,
  }, {
    cancelRequested: true,
    executorFinished: false,
  });

  ledger.finish(apply);
  ledger.retainApply(apply, {
    success: false,
    errors: [{ message: "cancelled after creating channels" }],
    channelIds: ["101", "102"],
    serverGroupIds: ["201"],
    channelGroupIds: ["301"],
    iconIds: [401],
    previousState: { defaultChannelId: "1" },
  });
  ledger.release(apply);

  const saved = ledger.findApply(connectedClient, "snapshot-apply-cancelled");
  assert.ok(saved);
  const revert = ledger.begin(connectedClient, "snapshot-apply-cancelled");
  ledger.requestCancel(revert, 72);
  ledger.finish(revert);
  const revertResult: ServerSnapshotRevertResult = {
    success: false,
    errors: [{ message: "revert cancelled" }],
    channelIdsDeleted: ["102"],
    serverGroupIdsDeleted: [],
    channelGroupIdsDeleted: ["301"],
    iconIdsDeleted: [],
    channelIdsFailed: [],
    serverGroupIdsFailed: [],
    channelGroupIdsFailed: [],
    iconIdsFailed: [],
  };

  const retained = ledger.retainRevert(saved, {
    success: false,
    revertResult,
  });

  assert.equal(retained, saved);
  assert.equal(saved.lastRevertResult, revertResult);
  assert.deepEqual(saved.applyResult.channelIds, ["101"]);
  assert.deepEqual(saved.applyResult.serverGroupIds, ["201"]);
  assert.deepEqual(saved.applyResult.channelGroupIds, []);
  assert.deepEqual(saved.applyResult.iconIds, [401]);
  assert.equal(ledger.findApply(connectedClient, "snapshot-apply-cancelled"), saved);
  ledger.release(revert);
});

test("clears the apply record only after a complete revert", () => {
  const ledger = new ServerSnapshotOperationLedger();
  const connectedClient = {} as Client;
  const apply = ledger.begin(connectedClient, "snapshot-apply-complete-revert");
  ledger.finish(apply);
  ledger.retainApply(apply, {
    success: true,
    errors: [],
    channelIds: ["101"],
    serverGroupIds: [],
    channelGroupIds: [],
    iconIds: [],
  });
  ledger.release(apply);

  const saved = ledger.findApply(connectedClient, "snapshot-apply-complete-revert");
  assert.ok(saved);
  const revert = ledger.begin(connectedClient, "snapshot-apply-complete-revert");
  ledger.finish(revert);
  const cleared = ledger.retainRevert(saved, {
    success: true,
    revertResult: {
      success: true,
      errors: [],
      channelIdsDeleted: ["101"],
      serverGroupIdsDeleted: [],
      channelGroupIdsDeleted: [],
      iconIdsDeleted: [],
      channelIdsFailed: [],
      serverGroupIdsFailed: [],
      channelGroupIdsFailed: [],
      iconIdsFailed: [],
    },
  });

  assert.equal(cleared, undefined);
  assert.equal(
    ledger.findApply(connectedClient, "snapshot-apply-complete-revert"),
    undefined,
  );
  ledger.release(revert);
});

test("imports ban actor and duration before forwarding the original event", () => {
  const observed: unknown[] = [];
  const fake = { handler: { onPacket() { observed.push("forwarded"); } } } as unknown as Client;
  attachWelcomeCapture(fake, {
    onChannels() {}, onServerInfo() {}, onClientEnter() {}, onClientMoved() {},
    onClientBanned(id, detail) { observed.push({ id, ...detail }); },
  });
  fake.handler.onPacket?.({
    id: 0, clientID: 42, generationID: 0, receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from("notifyclientleftview clid=42 reasonid=6 invokername=QA\\sOperator bantime=60"),
  } as Packet);
  assert.deepEqual(observed, [{
    id: 42,
    invoker: "QA Operator",
    duration: 60,
    permanent: false,
    isAntiflood: false,
  }, "forwarded"]);
});

test("forwards the TS3 anti-flood ban flag", () => {
  const observed: unknown[] = [];
  const fake = { handler: { onPacket() {} } } as unknown as Client;
  attachWelcomeCapture(fake, {
    onChannels() {}, onServerInfo() {}, onClientEnter() {}, onClientMoved() {},
    onClientBanned(id, detail) { observed.push({ id, ...detail }); },
  });
  fake.handler.onPacket?.({
    id: 0, clientID: 42, generationID: 0, receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from("notifyclientleftview clid=42 reasonid=6 is_antiflood=1 bantime=30"),
  } as Packet);
  assert.deepEqual(observed, [{
    id: 42,
    invoker: undefined,
    duration: 30,
    permanent: false,
    isAntiflood: true,
  }]);
});

test("preserves a negative ban duration as the native permanent-ban marker", () => {
  const observed: unknown[] = [];
  const fake = { handler: { onPacket() {} } } as unknown as Client;
  attachWelcomeCapture(fake, {
    onChannels() {}, onServerInfo() {}, onClientEnter() {}, onClientMoved() {},
    onClientBanned(id, detail) { observed.push({ id, ...detail }); },
  });
  fake.handler.onPacket?.({
    id: 0, clientID: 42, generationID: 0, receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from("notifyclientleftview clid=42 reasonid=6 bantime=-1"),
  } as Packet);
  assert.deepEqual(observed, [{
    id: 42,
    invoker: undefined,
    duration: -1,
    permanent: true,
    isAntiflood: false,
  }]);
});

test("keeps move reason text alongside the native invoker metadata", () => {
  const observed: unknown[] = [];
  const fake = { handler: { onPacket() { observed.push("forwarded"); } } } as unknown as Client;
  attachWelcomeCapture(fake, {
    onChannels() {}, onServerInfo() {}, onClientEnter() {},
    onClientMoved(id, cid, metadata) { observed.push({ id, cid, metadata }); },
  });
  fake.handler.onPacket?.({
    id: 0, clientID: 42, generationID: 0, receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from(
      "notifyclientmoved ctid=7 clid=42 reasonid=1 invokerid=11 invokername=QA\\sOperator invokeruid=invoker-uid reasonmsg=QA\\sReason",
    ),
  } as Packet);

  assert.deepEqual(observed, [{
    id: 42,
    cid: "7",
    metadata: {
      invokerID: 11,
      invokerName: "QA Operator",
      invokerUID: "invoker-uid",
      reasonID: 1,
      reasonMsg: "QA Reason",
    },
  }, "forwarded"]);
});

test("captures the channel event actor without consuming the packet", () => {
  const observed: unknown[] = [];
  const fake = { handler: { onPacket() { observed.push("forwarded"); } } } as unknown as Client;
  attachWelcomeCapture(fake, {
    onChannels() {}, onServerInfo() {}, onClientEnter() {}, onClientMoved() {},
    onChannelUpdate(update, detailChanged, orderChanged, invoker, eventType) {
      observed.push({ update, detailChanged, orderChanged, invoker, eventType });
    },
  });
  fake.handler.onPacket?.({
    id: 0, clientID: 42, generationID: 0, receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from(
      "notifychanneledited cid=7 channel_name=QA\\sChannel invokerid=11 invokername=QA\\sOperator invokeruid=invoker-uid",
    ),
  } as Packet);

  assert.deepEqual(observed, [{
    update: { id: "7", name: "QA Channel" },
    detailChanged: true,
    orderChanged: false,
    invoker: { id: 11, nickname: "QA Operator", uid: "invoker-uid" },
    eventType: "edited",
  }, "forwarded"]);
});

test("preserves every ordered channel notification inside one packet", () => {
  const observed: unknown[] = [];
  const fake = { handler: { onPacket() { observed.push("forwarded"); } } } as unknown as Client;
  attachWelcomeCapture(fake, {
    onChannels() {}, onServerInfo() {}, onClientEnter() {}, onClientMoved() {},
    onChannelUpdate(update, detailChanged, orderChanged, invoker, eventType) {
      observed.push({ kind: "update", update, detailChanged, orderChanged, invoker, eventType });
    },
    onChannelRemove(id, invoker) {
      observed.push({ kind: "remove", id, invoker });
    },
  });
  fake.handler.onPacket?.({
    id: 0, clientID: 42, generationID: 0, receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from([
      "notifychannelcreated cid=7 cpid=1 channel_name=First order=1 invokerid=11 invokername=Creator",
      "notifychanneledited cid=7 channel_name=Second invokerid=12 invokername=Editor",
      "notifychannelmoved cid=7 cpid=2 order=3 invokerid=13 invokername=Mover",
      "notifychanneldeleted cid=7 invokerid=14 invokername=Deleter",
    ].join("\0")),
  } as Packet);

  assert.deepEqual(observed, [
    {
      kind: "update",
      update: { id: "7", parentID: "1", name: "First", order: "1" },
      detailChanged: false,
      orderChanged: false,
      invoker: { id: 11, nickname: "Creator", uid: undefined },
      eventType: "created",
    },
    {
      kind: "update",
      update: { id: "7", name: "Second" },
      detailChanged: true,
      orderChanged: false,
      invoker: { id: 12, nickname: "Editor", uid: undefined },
      eventType: "edited",
    },
    {
      kind: "update",
      update: { id: "7", parentID: "2", order: "3" },
      detailChanged: false,
      orderChanged: true,
      invoker: { id: 13, nickname: "Mover", uid: undefined },
      eventType: "moved",
    },
    {
      kind: "remove",
      id: "7",
      invoker: { id: 14, nickname: "Deleter", uid: undefined },
    },
    "forwarded",
  ]);
});

test("group assignment can remain available when moderation lookup is denied", async () => {
  const target = { ...client(42), channelGroupId: "8", dbId: "12" };
  const group = (idKey: string, id: string, name: string, add: string) => ({
    [idKey]: id, name, type: "1", n_member_addp: add, n_member_removep: "20",
  });
  const issued: string[] = [];
  const fake = {
    handler: { onPacket: null },
    status: 2,
    async execCommandWithResponse(command: string) {
      const base = command.split(" ")[0];
      switch (base) {
        case "servergrouplist": return [group("sgid", "7", "Member", "20"), group("sgid", "6", "Administrator", "75")];
        case "channelgrouplist": return [group("cgid", "8", "Guest", "20"), group("cgid", "9", "Operator", "20")];
        case "servergroupsbyclientid": return [{ sgid: "7" }];
        default: throw new Error("Permission denied on this separate lookup");
      }
    },
    async execCommand(command: string) { issued.push(command); },
  } as unknown as Client;
  seedWorkspacePermissions(fake, {
    i_group_member_add_power: "50",
    i_group_member_remove_power: "50",
  });
  const permissions = await workspacePermissions(fake, undefined, target, "1");
  assert.deepEqual(permissions.actions, ["unassignServerGroup", "setChannelGroup"]);
  assert.equal(permissions.groups?.server.some(group => group.id === "6"), false);
  await executeWorkspaceAction(fake, {
    type: "itemAction", requestId: 7, action: "setChannelGroup",
    target: { kind: "member", id: target.id, uid: target.uid }, value: "9",
  }, "1", target);
  assert.deepEqual(issued, ["setclientchannelgroup cgid=9 cldbid=12 cid=1"]);
});

test("channel modifications and deletion require known thresholds", async () => {
  const room = { id: "2", name: "Private", parentID: "0", isDefault: false, permanent: true };
  let allowedToRead = false;
  const fake = {
    handler: { onPacket: null },
    status: 2,
    async execCommandWithResponse(command: string) {
      if (!allowedToRead) throw new Error("Permission lookup not allowed");
      return [
        { permsid: "i_channel_needed_modify_power", permvalue: "31" },
        { permsid: "i_channel_needed_delete_power", permvalue: "50" },
      ];
    },
  } as unknown as Client;
  seedWorkspacePermissions(fake, {
    i_channel_modify_power: "40",
    i_channel_delete_power: "40",
    b_channel_modify_name: "1",
    b_channel_delete_permanent: "1",
  });
  assert.deepEqual((await workspacePermissions(fake, room, undefined, "1")).actions, []);
  allowedToRead = true;
  assert.deepEqual((await workspacePermissions(fake, room, undefined, "1")).actions, ["editChannel", "renameChannel"]);
});

test("group lists without embedded thresholds use the individual permission lists", async () => {
  const target = { ...client(42), channelGroupId: "8", dbId: "12" };
  let allowChannelGroups = true;
  const fake = {
    handler: { onPacket: null },
    status: 2,
    async execCommandWithResponse(command: string) {
      if (command === "servergrouplist") return [
        { sgid: "7", type: "1", name: "Member", iconid: "7", sortid: "20", namemode: "1", savedb: "1" },
        { sgid: "6", type: "1", name: "Admin" },
      ];
      if (allowChannelGroups && command === "channelgrouplist") return [
        { cgid: "8", type: "1", name: "Guest", iconid: "4294967295", sortid: "10", namemode: "2", savedb: "0" },
        { cgid: "9", type: "1", name: "Operator" },
      ];
      if (command === "serverinfo") return [{ virtualserver_default_server_group: "8", virtualserver_default_channel_group: "8" }];
      if (command.startsWith("servergroupsbyclientid ")) return [];
      if (command === "servergrouppermlist sgid=7 -permsid") return [{ permsid: "i_group_needed_member_add_power", permvalue: "30" }];
      if (command.startsWith("channelgrouppermlist ")) return [];
      throw new Error("Permission lookup unavailable");
    },
  } as unknown as Client;
  seedWorkspacePermissions(fake, {
    i_group_member_add_power: "50",
    i_group_member_remove_power: "50",
  });
  const permissions = await workspacePermissions(fake, undefined, target, "1");
  assert.deepEqual(permissions.actions, ["assignServerGroup", "setChannelGroup"]);
  assert.deepEqual(permissions.groups?.server.map(option => [option.id, option.allowed]), [["7", true]]);
  assert.deepEqual(permissions.groups?.server.find(option => option.id === "7"), {
    id: "7",
    name: "Member",
    selected: false,
    allowed: true,
    iconId: 7,
    sortId: "20",
    nameMode: 1,
    permanent: true,
    type: 1,
  });
  assert.equal(permissions.groups?.defaultChannelGroupId, "8");
  assert.equal(permissions.groups?.canResetChannelGroup, true);
  assert.deepEqual(permissions.groups?.channel.map(option => option.id), ["9"]);
  allowChannelGroups = false;
  assert.deepEqual((await workspacePermissions(fake, undefined, target, "1")).actions, ["assignServerGroup"]);
});

test("group menus follow native zero-power, default, and inherited-channel rules", async () => {
  const target = {
    ...client(42),
    channelGroupId: "9",
    channelGroupInheritedChannelId: "2",
    dbId: "12",
  };
  const group = (
    idKey: "sgid" | "cgid",
    id: string,
    name: string,
    add = "0",
    remove = "0",
  ) => ({
    [idKey]: id,
    name,
    type: "1",
    n_member_addp: add,
    n_member_removep: remove,
  });
  const fake = {
    handler: { onPacket: null },
    status: 2,
    async execCommandWithResponse(command: string) {
      if (command === "servergrouplist") return [
        group("sgid", "1", "Default"),
        group("sgid", "7", "Member"),
        group("sgid", "11", "Open"),
        group("sgid", "6", "Restricted", "1"),
      ];
      if (command === "channelgrouplist") return [
        group("cgid", "8", "Guest"),
        group("cgid", "9", "Operator"),
        group("cgid", "10", "Restricted", "1"),
      ];
      if (command === "serverinfo") return [{
        virtualserver_default_server_group: "1",
        virtualserver_default_channel_group: "8",
      }];
      if (command === "servergroupsbyclientid cldbid=12") return [{ sgid: "7" }];
      throw new Error("Permission lookup unavailable");
    },
    async execCommand() {},
  } as unknown as Client;
  seedWorkspacePermissions(fake, {
    i_group_member_add_power: "0",
    i_group_member_remove_power: "0",
  });

  const permissions = await workspacePermissions(fake, undefined, target, "1");

  assert.deepEqual(permissions.groups?.server.map(option => [
    option.id,
    option.selected,
    option.allowed,
  ]), [
    ["7", true, true],
    ["11", false, true],
  ]);
  assert.deepEqual(permissions.groups?.channel, [{
    id: "9",
    name: "Operator",
    selected: true,
    allowed: true,
    inheritedChannelId: "2",
    visuallyDisabled: true,
    type: 1,
  }]);
  assert.equal(permissions.groups?.defaultChannelGroupId, "8");
  assert.equal(permissions.groups?.canResetChannelGroup, true);
  assert.ok(permissions.actions.includes("unassignServerGroup"));
  assert.ok(permissions.actions.includes("assignServerGroup"));
  assert.ok(permissions.actions.includes("setChannelGroup"));
});

test("consumes uncorrelated voice group batches and target-bound permission replies", async () => {
  let fake: Client;
  const feed = (text: string) => fake.handler.onPacket?.({
    id: 0, clientID: 42, generationID: 0, receivedAt: Date.now(), typeFlagged: 2, data: Buffer.from(text),
  } as Packet);
  const issued: string[] = [];
  fake = {
    handler: {},
    async execCommandWithResponse(command: string) {
      issued.push(command);
      if (command === "servergrouplist") {
        feed("notifyservergrouplist sgid=7 name=Parity\\sMembers|sgid=8 name=Guest");
      } else {
        feed("notifypermoverview cid=1 cldbid=99 p=205 v=120");
        feed("notifypermoverview cid=1 cldbid=12 p=205 v=35|p=205 v=40");
      }
      return [];
    },
  } as unknown as Client;
  attachWelcomeCapture(fake, { onChannels() {}, onServerInfo() {}, onClientEnter() {}, onClientMoved() {} });
  const permsCommand = "permoverview cid=1 cldbid=12 permsid=i_client_needed_move_power";
  const [groups, threshold] = await Promise.all([readVoiceRows(fake, "servergrouplist", 3500), readVoiceRows(fake, permsCommand, 3500)]);
  assert.deepEqual(issued, ["servergrouplist", permsCommand]);
  assert.deepEqual(groups, [{ sgid: "7", name: "Parity Members" }, { sgid: "8", name: "Guest" }]);
  assert.deepEqual(threshold.map(row => row.v), ["35", "40"]);
});

test("direct whispers keep the original VoiceWhisper packet format", () => {
  const { fake, sent } = whisperClient();
  sendWhisperVoice(fake, Uint8Array.from([0xaa]), 5, [0x0102030405060708n], [0x1234]);

  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.type, PacketType.VoiceWhisper);
  assert.equal(sent[0]?.flags, 0);
  assert.deepEqual([...sent[0]!.data], [
    0, 0, 5, 1, 1,
    1, 2, 3, 4, 5, 6, 7, 8,
    0x12, 0x34,
    0xaa,
  ]);
});

test("direct whispers serialize multiple channels and clients in native byte order", () => {
  const { fake, sent } = whisperClient();
  sendWhisperVoice(
    fake,
    Uint8Array.from([0xaa, 0xbb]),
    4,
    [2n, 0x0102030405060708n],
    [0x1234, 0xabcd],
  );

  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.type, PacketType.VoiceWhisper);
  assert.equal(sent[0]?.flags, 0);
  assert.deepEqual([...sent[0]!.data], [
    0, 0, 4, 2, 2,
    0, 0, 0, 0, 0, 0, 0, 2,
    1, 2, 3, 4, 5, 6, 7, 8,
    0x12, 0x34,
    0xab, 0xcd,
    0xaa, 0xbb,
  ]);
});

test("server-group whispers use the TS3 NewProtocol group packet", () => {
  const { fake, sent } = whisperClient();
  sendWhisperVoice(fake, Uint8Array.from([0xbb]), 5, [], [], {
    kind: "serverGroup", targetId: "9", range: "allChannels",
  });

  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.type, PacketType.VoiceWhisper);
  assert.equal(sent[0]?.flags, PacketFlags.NewProtocol);
  assert.deepEqual([...sent[0]!.data], [
    0, 0, 5, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 9,
    0xbb,
  ]);
});

test("direct and group destinations produce one packet of each wire format", () => {
  const { fake, sent } = whisperClient();
  sendWhisperVoice(fake, Uint8Array.from([0xcc]), 4, [], [42], {
    kind: "channelGroup", targetId: "9", range: "channelFamily",
  });

  assert.equal(sent.length, 2);
  assert.equal(sent[0]?.flags, 0);
  assert.equal(sent[1]?.flags, PacketFlags.NewProtocol);
  assert.deepEqual([...sent[1]!.data.slice(3, 5)], [1, 4]);
  const view = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength);
  assert.equal(view(sent[0]!.data).getUint16(0, false), 0);
  assert.equal(view(sent[1]!.data).getUint16(0, false), 1);
});

test("group labels preserve every TS6 range and ignore ids where TS3 does", () => {
  const cases = [
    ["serverGroup", "allChannels"],
    ["channelGroup", "currentChannel"],
    ["channelCommander", "parentChannel"],
    ["allClients", "allParentChannels"],
    ["allClients", "channelFamily"],
    ["allClients", "parentChannelFamily"],
    ["allClients", "subChannels"],
  ] as const;
  for (const [kind, range] of cases) {
    const group = validateWhisperGroupTarget({
      kind,
      range,
      ...(kind === "serverGroup" || kind === "channelGroup" ? { targetId: "9" } : {}),
    });
    const { fake, sent } = whisperClient();
    sendWhisperVoice(fake, new Uint8Array(), 5, [], [], group);
    assert.deepEqual([...sent[0]!.data.slice(3, 5)], [
      { serverGroup: 0, channelGroup: 1, channelCommander: 2, allClients: 3 }[kind],
      {
        allChannels: 0, currentChannel: 1, parentChannel: 2, allParentChannels: 3,
        channelFamily: 4, parentChannelFamily: 5, subChannels: 6,
      }[range],
    ]);
  }
});

test("group target validation keeps labels strict", () => {
  assert.throws(() => validateWhisperGroupTarget({ kind: "serverGroup", range: "allChannels" }), /targetId/);
  assert.throws(() => validateWhisperGroupTarget({ kind: "allClients", targetId: "9", range: "allChannels" }), /omitted/);
  assert.throws(() => validateWhisperGroupTarget({ kind: "allClients", range: "everything" }), /range/);
  assert.throws(() => validateWhisperGroupTarget({ kind: "serverGroup", targetId: "0", range: "allChannels" }), /targetId/);
});

test("whisper frames enforce the 500-byte UDP boundary for direct and group packets", () => {
  const direct = whisperClient();
  sendWhisperVoice(direct.fake, new Uint8Array(472), 4, [1n], [42]);
  assert.equal(direct.sent.length, 1);
  assert.equal(direct.sent[0]?.data.length, 487);
  assert.throws(
    () => sendWhisperVoice(direct.fake, new Uint8Array(473), 4, [1n], [42]),
    /would be 501 bytes/,
  );

  const group = whisperClient();
  const groupTarget = { kind: "allClients", range: "allChannels" } as const;
  sendWhisperVoice(group.fake, new Uint8Array(474), 4, [], [], groupTarget);
  assert.equal(group.sent.length, 1);
  assert.equal(group.sent[0]?.data.length, 487);
  assert.throws(
    () => sendWhisperVoice(group.fake, new Uint8Array(475), 4, [], [], groupTarget),
    /would be 501 bytes/,
  );
});

test("whisper target quotas count unique values after duplicate removal", async t => {
  const { session, replies } = await connectForClientEvents(t);
  const clientUids = Array.from(
    { length: 32 },
    (_, index) => "A".repeat(30) + String(index).padStart(2, "0"),
  );
  const channelIds = Array.from({ length: 255 }, (_, index) => String(index + 1));

  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 1,
    route: 1,
    clientUids: [...clientUids, ...clientUids],
    channelIds: [...channelIds, ...channelIds],
  });
  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 2,
    route: 2,
    clientUids: [...clientUids, "A".repeat(30) + "32"],
    channelIds: [],
  });
  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 3,
    route: 3,
    clientUids: [],
    channelIds: Array.from({ length: 256 }, (_, index) => String(index + 1)),
  });
  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 4,
    route: 0,
    clientUids: [clientUids[0]!],
    channelIds: [],
  });
  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 5,
    route: 0,
    clientUids: [],
    channelIds: [],
  });

  assert.deepEqual(
    replies
      .filter(message => message.type === "setWhisperTargetsResult")
      .map(message => ({ requestId: message.requestId, error: message.error })),
    [
      { requestId: 1, error: undefined },
      { requestId: 2, error: "Invalid TeamSpeak whisper recipients" },
      { requestId: 3, error: "Invalid TeamSpeak whisper recipients" },
      { requestId: 4, error: "Invalid TeamSpeak whisper recipients" },
      { requestId: 5, error: undefined },
    ],
  );
});

test("route zero clears an active whisper and drops late frames", async t => {
  const { session, replies, feed, emit, connectedClient } =
    await connectForClientEvents(t);
  const uid = "A".repeat(32);
  feed(`notifycliententerview clid=7 client_nickname=Target client_unique_identifier=${uid} cid=1 client_type=0`);
  emit("connected", undefined);
  await new Promise<void>(resolve => setImmediate(resolve));

  const sent: { type: PacketType; data: Uint8Array; flags: number }[] = [];
  t.mock.method(connectedClient.handler, "sendPacket", function sendPacket(
    type: PacketType,
    data: Uint8Array,
    flags: number,
  ) {
    sent.push({ type, data, flags });
  });

  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 11,
    route: 7,
    clientUids: [uid],
    channelIds: [],
  });
  session.handleWhisperOpus(7, Uint8Array.from([8, 7]), 4);
  assert.equal(sent.length, 1);

  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 12,
    route: 0,
    clientUids: [],
    channelIds: [],
  });
  session.handleWhisperOpus(7, Uint8Array.from([8, 7]), 4);
  session.handleWhisperOpus(0, Uint8Array.from([8, 7]), 4);
  assert.equal(sent.length, 1);
  assert.deepEqual(
    replies.filter(message => message.type === "setWhisperTargetsResult"),
    [
      { type: "setWhisperTargetsResult", requestId: 11 },
      { type: "setWhisperTargetsResult", requestId: 12 },
    ],
  );
});

test("empty voice frames are forwarded as explicit end-of-speech markers", async t => {
  const { session, feed, emit, connectedClient } =
    await connectForClientEvents(t);
  const uid = "G".repeat(32);
  feed(`notifycliententerview clid=7 client_nickname=Target client_unique_identifier=${uid} cid=1 client_type=0`);
  emit("connected", undefined);
  await new Promise<void>(resolve => setImmediate(resolve));

  const voiceCalls: { opus: Uint8Array; codec: number }[] = [];
  t.mock.method(connectedClient, "sendVoice", function sendVoice(
    opus: Uint8Array,
    codec: number,
  ) {
    voiceCalls.push({ opus: Uint8Array.from(opus), codec });
  });
  session.handleMicOpus(new Uint8Array(), 4);
  session.handleMicOpus(Uint8Array.of(1), 4);
  assert.deepEqual(voiceCalls, [{ opus: new Uint8Array(), codec: 4 }]);

  const sent: { type: PacketType; data: Uint8Array; flags: number }[] = [];
  t.mock.method(connectedClient.handler, "sendPacket", function sendPacket(
    type: PacketType,
    data: Uint8Array,
    flags: number,
  ) {
    sent.push({ type, data: Uint8Array.from(data), flags });
  });
  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 13,
    route: 9,
    clientUids: [uid],
    channelIds: [],
  });
  session.handleWhisperOpus(9, new Uint8Array(), 5);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.type, PacketType.VoiceWhisper);
  assert.deepEqual([...sent[0]!.data], [0, 0, 5, 0, 1, 0, 7]);
});

test("an oversized whisper frame clears the route and reports a correlated failure", async t => {
  const { session, replies, feed, emit, connectedClient } =
    await connectForClientEvents(t);
  const uid = "B".repeat(32);
  feed(`notifycliententerview clid=7 client_nickname=Target client_unique_identifier=${uid} cid=1 client_type=0`);
  emit("connected", undefined);
  await new Promise<void>(resolve => setImmediate(resolve));
  const connected = replies.find(message => message.type === "connected");
  assert.ok(connected?.type === "connected");

  const sent: unknown[] = [];
  t.mock.method(connectedClient.handler, "sendPacket", function sendPacket() {
    sent.push(true);
  });
  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 21,
    route: 9,
    clientUids: [uid],
    channelIds: [],
  });

  session.handleWhisperOpus(9, new Uint8Array(481), 4);
  const failure = replies.find(message => message.type === "whisperError");
  assert.deepEqual(failure, {
    type: "whisperError",
    generation: connected.generation,
    code: "packetTooLarge",
    error: "Whisper packet would be 501 bytes; TeamSpeak accepts at most 500",
    targetCount: 1,
  });
  assert.equal(sent.length, 0);

  session.handleWhisperOpus(9, Uint8Array.from([8, 7]), 4);
  assert.equal(sent.length, 0);
});

test("departed members, replacement identities, and removed channels do not revive whisper targets", async t => {
  const { session, replies, feed, emit, connectedClient } =
    await connectForClientEvents(t);
  const firstUid = "C".repeat(32);
  const secondUid = "D".repeat(32);
  const thirdUid = "E".repeat(32);
  feed("notifychannelcreated cid=2 cpid=1 channel_name=Two order=1");
  feed("notifychannelcreated cid=3 cpid=1 channel_name=Three order=2");
  feed(`notifycliententerview clid=7 client_nickname=First client_unique_identifier=${firstUid} cid=2 client_type=0`);
  feed(`notifycliententerview clid=8 client_nickname=Second client_unique_identifier=${secondUid} cid=2 client_type=0`);
  feed(`notifycliententerview clid=9 client_nickname=Shared client_unique_identifier=${firstUid} cid=3 client_type=0`);
  feed(`notifycliententerview clid=10 client_nickname=Replacement client_unique_identifier=${thirdUid} cid=3 client_type=0`);
  emit("connected", undefined);
  await new Promise<void>(resolve => setImmediate(resolve));

  const sent: { type: PacketType; data: Uint8Array; flags: number }[] = [];
  t.mock.method(connectedClient.handler, "sendPacket", function sendPacket(
    type: PacketType,
    data: Uint8Array,
    flags: number,
  ) {
    sent.push({ type, data, flags });
  });
  const voiceCalls: { opus: Uint8Array; codec: number }[] = [];
  t.mock.method(connectedClient, "sendVoice", function sendVoice(
    opus: Uint8Array,
    codec: number,
  ) {
    voiceCalls.push({ opus, codec });
  });
  const view = (data: Uint8Array) =>
    new DataView(data.buffer, data.byteOffset, data.byteLength);

  await session.handleMessage({
    type: "setWhisperTargets",
    requestId: 31,
    route: 5,
    clientUids: [firstUid, secondUid],
    channelIds: ["2", "3"],
  });

  emit("clientLeave", { id: 7, reasonID: 0, reasonMsg: "" });
  session.handleWhisperOpus(5, Uint8Array.from([8, 7]), 4);
  const afterFirstLeave = sent.at(-1)!.data;
  assert.equal(afterFirstLeave[3], 2);
  assert.equal(afterFirstLeave[4], 2);
  assert.equal(view(afterFirstLeave).getBigUint64(5, false), 2n);
  assert.equal(view(afterFirstLeave).getBigUint64(13, false), 3n);
  assert.equal(view(afterFirstLeave).getUint16(21, false), 9);
  assert.equal(view(afterFirstLeave).getUint16(23, false), 8);

  emit("clientLeave", { id: 9, reasonID: 0, reasonMsg: "" });
  feed(`notifycliententerview clid=7 client_nickname=First client_unique_identifier=${firstUid} cid=2 client_type=0`);
  session.handleWhisperOpus(5, Uint8Array.from([8, 7]), 4);
  const afterUidPrune = sent.at(-1)!.data;
  assert.equal(afterUidPrune[3], 2);
  assert.equal(afterUidPrune[4], 1);
  assert.equal(view(afterUidPrune).getUint16(21, false), 8);

  feed(`notifycliententerview clid=8 client_nickname=Replaced client_unique_identifier=${thirdUid} cid=2 client_type=0`);
  feed("notifychanneldeleted cid=2");
  session.handleWhisperOpus(5, Uint8Array.from([8, 7]), 4);
  const afterChannelPrune = sent.at(-1)!.data;
  assert.equal(afterChannelPrune[3], 1);
  assert.equal(view(afterChannelPrune).getBigUint64(5, false), 3n);
  assert.equal(afterChannelPrune[4], 0);

  feed("notifychannelcreated cid=2 cpid=1 channel_name=Recreated order=1");
  session.handleWhisperOpus(5, Uint8Array.from([8, 7]), 4);
  const afterRecreate = sent.at(-1)!.data;
  assert.equal(afterRecreate[3], 1);
  assert.equal(view(afterRecreate).getBigUint64(5, false), 3n);

  feed("notifychanneldeleted cid=3");
  session.handleMicOpus(Uint8Array.from([8, 7]), 4);
  assert.equal(voiceCalls.length, 1);
  assert.equal(voiceCalls[0]?.codec, 4);
  assert.equal(replies.filter(message => message.type === "whisperError").length, 0);
});

test("native whisper talk notifications obey receive mode and pair once with packet-derived activity", async t => {
  const { session, replies, feed, emit, connectedClient } =
    await connectForClientEvents(t);
  const uid = "F".repeat(32);
  const waitForImmediate = () => new Promise<void>(resolve => setImmediate(resolve));
  feed(`notifycliententerview clid=7 client_nickname=Talker client_unique_identifier=${uid} cid=1 client_type=0`);
  emit("connected", undefined);
  await waitForImmediate();
  const connected = replies.find(message => message.type === "connected");
  assert.ok(connected?.type === "connected");

  const voiceWhisper = (...opus: number[]) => {
    const data = new Uint8Array(5 + opus.length);
    const view = new DataView(data.buffer);
    view.setUint16(0, 17, false);
    view.setUint16(2, 7, false);
    data[4] = 4;
    data.set(opus, 5);
    connectedClient.handler.onPacket?.({
      id: 17,
      clientID: 0,
      generationID: 0,
      receivedAt: 0,
      typeFlagged: PacketType.VoiceWhisper,
      data,
    } as Packet);
  };
  const talking = () => replies.filter(message => message.type === "clientTalking");
  const whispers = () => replies.filter(message => message.type === "whisperReceived");

  feed("notifytalkstatuschange clid=7 status=1 isreceivedwhisper=1");
  await waitForImmediate();
  assert.deepEqual(whispers(), [{
    type: "whisperReceived",
    clid: 7,
    uid,
    generation: connected.generation,
  }]);
  voiceWhisper(8, 7);
  voiceWhisper(5, 6);
  feed("notifytalkstatuschange clid=7 status=1 isreceivedwhisper=1");
  await waitForImmediate();
  assert.equal(whispers().length, 1);
  assert.equal(talking().at(-1)?.type, "clientTalking");

  feed("notifytalkstatuschange clid=7 status=0");
  await waitForImmediate();
  assert.equal(
    talking().at(-1)?.type === "clientTalking"
      ? talking().at(-1)?.status
      : undefined,
    0,
  );
  const talkingAfterStop = talking().length;
  voiceWhisper(8, 7);
  assert.equal(talking().length, talkingAfterStop);
  assert.equal(whispers().length, 1);

  feed("notifytalkstatuschange clid=7 status=1 isreceivedwhisper=1");
  await waitForImmediate();
  assert.equal(whispers().length, 2);

  feed("notifytalkstatuschange clid=7 status=1 isreceivedwhisper=0");
  await waitForImmediate();
  voiceWhisper(8, 7);
  assert.equal(whispers().length, 2);

  await session.handleMessage({
    type: "setWhisperReceiveMode",
    requestId: 41,
    mode: 1,
  });
  feed("notifytalkstatuschange clid=7 status=1 isreceivedwhisper=1");
  await waitForImmediate();
  assert.equal(whispers().length, 2);
  assert.equal(
    talking().at(-1)?.type === "clientTalking"
      ? talking().at(-1)?.isReceivedWhisper
      : undefined,
    false,
  );

  await session.handleMessage({
    type: "setWhisperReceiveMode",
    requestId: 42,
    mode: 0,
  });
  voiceWhisper(8, 7);
  assert.equal(whispers().length, 3);
  feed("notifytalkstatuschange clid=7 status=1 isreceivedwhisper=1");
  await waitForImmediate();
  assert.equal(whispers().length, 3);
});
