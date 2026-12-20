import assert from "node:assert/strict";
import test from "node:test";
import {
  CommandTimeoutError,
  ServerError,
  type Client,
} from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import {
  CONNECTION_INFO_STAT_KEYS,
  SERVER_CONNECTION_INFO_STAT_KEYS,
  readConnectionInfo,
  readServerConnectionInfo,
} from "./connection-info.js";
import { attachConnectionInfoReporter } from "./connection-info-reporter.js";

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
}

function deferred<T>(): Deferred<T> {
  let resolve = (_value: T): void => {};
  const promise = new Promise<T>(settle => {
    resolve = settle;
  });
  return { promise, resolve };
}

function fakeClient(row: Record<string, string>, commands: string[] = []): Client {
  return {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      return [row];
    },
  } as unknown as Client;
}

function eventPacket(data: string): Packet {
  return {
    id: 1,
    clientID: 9,
    generationID: 0,
    receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from(data),
  } as Packet;
}

function fakeClientWithReporter(
  connectionRow: Record<string, string> | undefined,
  infoRow: Record<string, string>,
  now: { value: number },
): Client {
  let observer: ((packet: Packet) => void) | null = null;
  const client = {
    handler: {
      get onPacket() { return observer; },
      set onPacket(next: ((packet: Packet) => void) | null) { observer = next; },
      sendPacket() {},
    },
    status: 2,
    clientID: () => 42,
    on() { return client; },
    async execCommand() {},
    async execCommandWithResponse(command: string) {
      return command.startsWith("getconnectioninfo ")
        ? connectionRow ? [connectionRow] : []
        : [infoRow];
    },
  } as unknown as Client;
  attachConnectionInfoReporter(client, { now: () => now.value }).markConnected();
  return client;
}

test("reads all reported connection data without turning zero into unavailable", async () => {
  const commands: string[] = [];
  const report = await readConnectionInfo(fakeClient({
    client_unique_identifier: "uid-42",
    client_nickname: "Member 42",
    client_database_id: "4200",
    client_type: "0",
    client_platform: "Windows",
    client_version: "6.0.0",
    client_country: "DE",
    client_idle_time: "1600",
    connection_connected_time: "3723000",
    connection_bytes_received_total: "18446744073709551615",
    connection_bytes_sent_total: "0",
    connection_packets_received_total: "17",
    connection_packets_sent_total: "18",
    connection_ping: "0",
    connection_ping_deviation: "0.0",
    connection_server2client_packetloss_total: "0.125",
    connection_client2server_packetloss_total: "0",
    connection_bandwidth_received_last_second_total: "2048",
    connection_client_ip: "10.0.2.15",
  }, commands), { id: 42, uid: "uid-42", nickname: "Fallback", dbId: "1" });

  assert.deepEqual(commands, ["getconnectioninfo clid=42", "clientinfo clid=42"]);
  assert.deepEqual(report.target, {
    clid: 42,
    uid: "uid-42",
    nickname: "Member 42",
    databaseId: "4200",
  });
  assert.deepEqual(report.client, { type: 0, platform: "Windows", version: "6.0.0", country: "DE" });
  assert.equal(report.stats.idleTimeMs, "1600");
  assert.equal(report.stats.bytesSentTotal, "18446744073709551615");
  assert.equal(report.stats.bytesReceivedTotal, "0");
  assert.equal(report.stats.pingMs, "0");
  assert.equal(report.stats.packetLossInTotal, "0.125");
  assert.equal(report.stats.packetLossOutTotal, "0");
  assert.equal(report.stats.clientIpAddress, "10.0.2.15");
  assert.equal(report.unavailable.includes("packetLossInTotal"), false);
  assert.equal(report.unavailable.includes("serverPort"), true);
  assert.equal(report.unavailable.length + Object.keys(report.stats).length, CONNECTION_INFO_STAT_KEYS.length);
});

test("self connection reads reuse the cached member and skip a redundant clientinfo command", async () => {
  const commands: string[] = [];
  const report = await readConnectionInfo(fakeClient({
    connection_ping: "7",
    connection_server2client_packetloss_total: "0",
  }, commands), {
    id: 42,
    uid: "uid-self",
    nickname: "Self member",
    type: 0,
    platform: "Browser",
    version: "0.1.0",
    self: true,
  }, {
    serverAddress: "127.0.0.1",
    serverPort: 19985,
  });

  assert.deepEqual(commands, ["getconnectioninfo clid=42"]);
  assert.deepEqual(report.target, {
    clid: 42,
    uid: "uid-self",
    nickname: "Self member",
    databaseId: null,
  });
  assert.deepEqual(report.client, {
    type: 0,
    platform: "Browser",
    version: "0.1.0",
    country: null,
  });
  assert.equal(report.stats.pingMs, "7");
  assert.equal(report.stats.packetLossInTotal, "0");
  assert.equal(report.stats.serverIpAddress, "127.0.0.1");
  assert.equal(report.stats.serverPort, "19985");
  assert.equal(report.unavailable.includes("serverIpAddress"), false);
  assert.equal(report.unavailable.includes("serverPort"), false);
});

test("marks fields the server omits as unavailable", async () => {
  const report = await readConnectionInfo(fakeClient({
    client_unique_identifier: "uid-7",
    client_nickname: "Limited",
    client_totalconnections: "12",
    connection_connected_time: "2500",
    connection_client_ip: "",
    connection_ping: "not-a-number",
  }), { id: 7, uid: "uid-7" });

  assert.equal(report.stats.connectedTimeMs, "2500");
  assert.equal(report.stats.idleTimeMs, undefined);
  assert.equal(report.stats.clientIpAddress, undefined);
  assert.equal(report.unavailable.includes("idleTimeMs"), true);
  assert.equal(report.unavailable.includes("clientIpAddress"), true);
  assert.equal(report.unavailable.includes("pingMs"), true);
});

test("remote members never inherit the bridge client's reporter telemetry or IP", async () => {
  const now = { value: 0 };
  const client = fakeClientWithReporter(
    { connection_ping: "7" },
    {
      client_unique_identifier: "uid-remote",
      client_nickname: "Remote member",
    },
    now,
  );
  now.value = 86_400_000;

  const report = await readConnectionInfo(client, {
    id: 42,
    uid: "uid-remote",
    nickname: "Remote member",
    self: false,
  });

  assert.equal(report.stats.connectedTimeMs, undefined);
  assert.equal(report.stats.clientIpAddress, undefined);
  assert.equal(report.unavailable.includes("connectedTimeMs"), true);
  assert.equal(report.unavailable.includes("clientIpAddress"), true);
  assert.equal(report.stats.pingMs, "7");
});

test("the bridge client's own reporter fills only its missing telemetry", async () => {
  const now = { value: 0 };
  const client = fakeClientWithReporter(
    undefined,
    {
      client_unique_identifier: "uid-self",
      client_nickname: "Self member",
    },
    now,
  );
  now.value = 86_400_000;

  const report = await readConnectionInfo(client, {
    id: 42,
    uid: "uid-self",
    nickname: "Self member",
    self: true,
  });

  assert.equal(report.stats.connectedTimeMs, "86400000");
  assert.equal(report.unavailable.includes("connectedTimeMs"), false);
});

test("captures a matching notifyconnectioninfo even when its ACK arrives first", async () => {
  const commands: string[] = [];
  let forwarded = 0;
  const originalObserver = () => { forwarded += 1; };
  let observer: ((packet: Packet) => void) | null = originalObserver;
  const fake = {
    handler: {
      get onPacket() { return observer; },
      set onPacket(next: ((packet: Packet) => void) | null) { observer = next; },
    },
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command.startsWith("getconnectioninfo ")) {
        setTimeout(() => observer?.({
          id: 1, clientID: 9, generationID: 0, receivedAt: Date.now(), typeFlagged: 2,
          data: Buffer.from("notifyconnectioninfo clid=7 connection_ping=99"),
        } as Packet), 4);
        setTimeout(() => observer?.({
          id: 1, clientID: 9, generationID: 0, receivedAt: Date.now(), typeFlagged: 2,
          data: Buffer.from(
            "notifyconnectioninfo clid=42 connection_ping=4.5 connection_ping_deviation=0.25 " +
            "connection_connected_time=3723000 connection_idle_time=62000 " +
            "connection_server2client_packetloss_total=0.01 " +
            "connection_client2server_packetloss_total=0.02",
          ),
        } as Packet), 5);
        return [];
      }
      return [{
        client_unique_identifier: "uid-42",
        client_nickname: "Native member",
        client_bytes_sent_total: "ignored",
        connection_bytes_received_total: "1632",
        connection_bytes_sent_total: "6064",
      }];
    },
  } as unknown as Client;

  const report = await readConnectionInfo(fake, { id: 42, uid: "uid-42" });
  assert.deepEqual(commands, ["getconnectioninfo clid=42", "clientinfo clid=42"]);
  assert.equal(observer, originalObserver);
  assert.equal(forwarded, 2);
  assert.equal(report.stats.pingMs, "4.5");
  assert.equal(report.stats.pingDeviationMs, "0.25");
  assert.equal(report.stats.packetLossInTotal, "0.01");
  assert.equal(report.stats.packetLossOutTotal, "0.02");
  assert.equal(report.stats.idleTimeMs, "62000");
  assert.equal(report.stats.connectedTimeMs, "3723000");
  assert.equal(report.stats.bytesReceivedTotal, "6064");
  assert.equal(report.stats.bytesSentTotal, "1632");
});

test("reads connection metrics from the getconnectioninfo response rows", async () => {
  const commands: string[] = [];
  const fake = {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command.startsWith("getconnectioninfo ")) {
        return [{
          connection_ping: "82",
          connection_ping_deviation: "3.5",
          connection_server2client_packetloss_total: "0.025",
          connection_client2server_packetloss_total: "0.011",
          connection_connected_time: "482000",
          connection_idle_time: "1500",
        }];
      }
      return [{
        client_unique_identifier: "uid-response",
        client_nickname: "Response member",
        client_database_id: "88",
        client_idle_time: "1600",
        connection_filetransfer_bandwidth_received: "2048",
      }];
    },
  } as unknown as Client;

  const report = await readConnectionInfo(fake, { id: 12, uid: "uid-response" });

  assert.deepEqual(commands, ["getconnectioninfo clid=12", "clientinfo clid=12"]);
  assert.equal(report.stats.pingMs, "82");
  assert.equal(report.stats.pingDeviationMs, "3.5");
  assert.equal(report.stats.packetLossInTotal, "0.025");
  assert.equal(report.stats.packetLossOutTotal, "0.011");
  assert.equal(report.stats.idleTimeMs, "1500");
  assert.equal(report.stats.fileTransferBandwidthIn, "2048");
  assert.equal(report.unavailable.includes("pingMs"), false);
  assert.equal(report.unavailable.includes("packetLossInTotal"), false);
});

test("maps client-to-server speech loss from server and member connection views", async () => {
  const directClient = {
    async execCommandWithResponse(command: string) {
      assert.equal(command, "serverrequestconnectioninfo");
      return [{
        connection_ping: "42",
        connection_client2server_packetloss_speech: "0.0375",
        connection_client2server_packetloss_total: "0.05",
      }];
    },
  } as unknown as Client;
  const direct = await readServerConnectionInfo(directClient, {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
  });

  assert.equal(direct.stats.packetLossOutSpeech, "0.0375");
  assert.equal(direct.stats.packetLossOutTotal, "0.05");
  assert.equal(direct.unavailable.includes("packetLossOutSpeech"), false);

  const commands: string[] = [];
  const fallbackClient = {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command === "serverrequestconnectioninfo") {
        throw new ServerError("2568", "insufficient client permissions");
      }
      if (command === "getconnectioninfo clid=42") {
        return [{
          connection_ping: "30",
          connection_client2server_packetloss_speech: "0.02",
        }];
      }
      throw new Error(`Unexpected command ${command}`);
    },
  } as unknown as Client;
  const fallback = await readServerConnectionInfo(fallbackClient, {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    self: true,
  });

  assert.equal(fallback.source, "memberConnectionInfo");
  assert.equal(fallback.stats.packetLossOutSpeech, "0.02");
  assert.equal(fallback.unavailable.includes("packetLossOutSpeech"), false);
  assert.deepEqual(commands, [
    "serverrequestconnectioninfo",
    "getconnectioninfo clid=42",
  ]);
});

test("converts server-side traffic counters to the selected client perspective", async () => {
  const fake = {
    async execCommandWithResponse(command: string) {
      if (command.startsWith("getconnectioninfo ")) {
        return [{
          connection_bytes_sent_total: "2200",
          connection_bytes_received_total: "1100",
          connection_packets_sent_total: "22",
          connection_packets_received_total: "11",
          connection_bandwidth_sent_last_second_total: "220",
          connection_bandwidth_received_last_second_total: "110",
        }];
      }
      return [{
        client_unique_identifier: "uid-perspective",
        client_nickname: "Perspective member",
      }];
    },
  } as unknown as Client;

  const report = await readConnectionInfo(
    fake,
    { id: 18, uid: "uid-perspective" },
  );

  assert.equal(report.stats.bytesReceivedTotal, "2200");
  assert.equal(report.stats.bytesSentTotal, "1100");
  assert.equal(report.stats.packetsReceivedTotal, "22");
  assert.equal(report.stats.packetsSentTotal, "11");
  assert.equal(report.stats.bandwidthReceivedLastSecondTotal, "220");
  assert.equal(report.stats.bandwidthSentLastSecondTotal, "110");
});

test("captures an unlabelled connection response row before the SDK consumes it", async () => {
  let forwarded = 0;
  const originalObserver = () => { forwarded += 1; };
  let observer: ((packet: Packet) => void) | null = originalObserver;
  const fake = {
    handler: {
      get onPacket() { return observer; },
      set onPacket(next: ((packet: Packet) => void) | null) { observer = next; },
    },
    async execCommandWithResponse(command: string) {
      if (command.startsWith("getconnectioninfo ")) {
        setTimeout(() => observer?.({
          id: 1,
          clientID: 9,
          generationID: 0,
          receivedAt: Date.now(),
          typeFlagged: 2,
          data: Buffer.from(
            "connection_ping=96 connection_ping_deviation=1.5 " +
            "connection_server2client_packetloss_total=0.04",
          ),
        } as Packet), 2);
        return [];
      }
      return [{
        client_unique_identifier: "uid-row",
        client_nickname: "Row member",
      }];
    },
  } as unknown as Client;

  const report = await readConnectionInfo(fake, { id: 12, uid: "uid-row" });

  assert.equal(observer, originalObserver);
  assert.equal(forwarded, 1);
  assert.equal(report.stats.pingMs, "96");
  assert.equal(report.stats.pingDeviationMs, "1.5");
  assert.equal(report.stats.packetLossInTotal, "0.04");
});

test("rejects stale member identities and missing rows", async () => {
  await assert.rejects(
    readConnectionInfo(fakeClient({ client_unique_identifier: "different" }), { id: 8, uid: "expected" }),
    /changed/,
  );
  const empty = {
    async execCommandWithResponse() { return []; },
  } as unknown as Client;
  await assert.rejects(readConnectionInfo(empty, { id: 8 }), /did not return/);
});

test("captures the private server connection notification after an empty ACK", async () => {
  let forwarded = 0;
  const originalObserver = () => { forwarded += 1; };
  let observer: ((packet: Packet) => void) | null = originalObserver;
  const commands: string[] = [];
  const client = {
    handler: {
      get onPacket() { return observer; },
      set onPacket(next: ((packet: Packet) => void) | null) { observer = next; },
    },
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command !== "serverrequestconnectioninfo") {
        throw new Error("Unexpected member fallback");
      }
      setTimeout(() => observer?.(
        eventPacket(
          "notifyserverconnectioninfo " +
          "connection_filetransfer_bandwidth_sent=2048 " +
          "connection_filetransfer_bandwidth_received=1024 " +
          "connection_packets_sent_total=18 " +
          "connection_bytes_sent_total=4096 " +
          "connection_packets_received_total=17 " +
          "connection_bytes_received_total=3072 " +
          "connection_bandwidth_sent_last_second_total=256 " +
          "connection_bandwidth_sent_last_minute_total=128 " +
          "connection_bandwidth_received_last_second_total=512 " +
          "connection_bandwidth_received_last_minute_total=64 " +
          "connection_connected_time=5500 " +
          "connection_packetloss_total=0.125 " +
          "connection_ping=44.5",
        ),
      ), 2);
      return [];
    },
  } as unknown as Client;

  const report = await readServerConnectionInfo(client, {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    dbId: "4200",
  }, {
    serverAddress: "127.0.0.1",
    serverPort: 19985,
  });

  assert.deepEqual(commands, ["serverrequestconnectioninfo"]);
  assert.equal(observer, originalObserver);
  assert.equal(forwarded, 1);
  assert.equal(report.source, "serverRequestConnectionInfo");
  assert.deepEqual(report.target, {
    clid: 42,
    uid: "uid-self",
    nickname: "Self",
    databaseId: "4200",
  });
  assert.equal(report.stats.pingMs, "44.5");
  assert.equal(report.stats.connectedTimeMs, "5500");
  assert.equal(report.stats.packetLossInTotal, "0.125");
  assert.equal(report.stats.bytesSentTotal, "4096");
  assert.equal(report.stats.bandwidthReceivedLastSecondTotal, "512");
  assert.equal(report.stats.fileTransferBandwidthIn, "1024");
  assert.equal(report.stats.fileTransferBandwidthOut, "2048");
  assert.equal(report.stats.serverIpAddress, "127.0.0.1");
  assert.equal(report.stats.serverPort, "19985");
  assert.equal(report.unavailable.includes("pingDeviationMs"), true);
  assert.equal(
    report.unavailable.length + Object.keys(report.stats).length,
    SERVER_CONNECTION_INFO_STAT_KEYS.length,
  );
});

test("server connection info falls back without inventing permission-gated fields", async () => {
  const commands: string[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command === "serverrequestconnectioninfo") {
        throw new ServerError("2568", "insufficient client permissions");
      }
      if (command === "getconnectioninfo clid=42") {
        return [{
          connection_ping: "31",
          connection_ping_deviation: "2.0",
          connection_connected_time: "8000",
          connection_server2client_packetloss_total: "0.05",
          connection_client2server_packetloss_total: "0.01",
          connection_bytes_sent_total: "700",
          connection_bytes_received_total: "900",
        }];
      }
      throw new Error("Unexpected command " + command);
    },
  } as unknown as Client;
  const member = {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    self: true,
  };

  const first = await readServerConnectionInfo(client, member);
  const second = await readServerConnectionInfo(client, member);

  assert.equal(first.source, "memberConnectionInfo");
  assert.equal(first.stats.pingMs, "31");
  assert.equal(first.stats.pingDeviationMs, "2.0");
  assert.equal(first.stats.packetLossInTotal, "0.05");
  assert.equal(first.stats.packetLossOutTotal, "0.01");
  assert.equal(first.stats.clientIpAddress, undefined);
  assert.equal(first.unavailable.includes("clientIpAddress"), true);
  assert.equal(second.source, "memberConnectionInfo");
  assert.deepEqual(commands, [
    "serverrequestconnectioninfo",
    "getconnectioninfo clid=42",
    "getconnectioninfo clid=42",
  ]);
});

test("server connection errors other than 2568 are rethrown and restore the observer", async (t) => {
  const cases: Array<[string, Error]> = [
    ["server", new ServerError("1033", "server is shutting down")],
    ["transport", new Error("transport exploded")],
    ["timeout", new CommandTimeoutError("serverrequestconnectioninfo")],
  ];

  for (const [label, expected] of cases) {
    await t.test(label, async () => {
      const originalObserver: (packet: Packet) => void = () => {};
      let observer: ((packet: Packet) => void) | null = originalObserver;
      const commands: string[] = [];
      const client = {
        handler: {
          get onPacket() { return observer; },
          set onPacket(next: ((packet: Packet) => void) | null) { observer = next; },
        },
        async execCommandWithResponse(command: string) {
          commands.push(command);
          throw expected;
        },
      } as unknown as Client;

      await assert.rejects(
        readServerConnectionInfo(client, {
          id: 42,
          uid: "uid-self",
          nickname: "Self",
          self: true,
        }),
        error => error === expected,
      );
      assert.deepEqual(commands, ["serverrequestconnectioninfo"]);
      assert.equal(observer, originalObserver);
    });
  }
});

test("server connection info does not degrade an id-shaped Error", async () => {
  const expected = Object.assign(new Error("fake permission error"), { id: "2568" });
  const commands: string[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command === "serverrequestconnectioninfo") {
        if (commands.length === 1) throw expected;
        return [{
          connection_ping: "41",
          connection_connected_time: "1000",
        }];
      }
      throw new Error("Unexpected member fallback " + command);
    },
  } as unknown as Client;
  const member = {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    self: true,
  };

  await assert.rejects(readServerConnectionInfo(client, member), error => error === expected);
  const report = await readServerConnectionInfo(client, member);

  assert.equal(report.source, "serverRequestConnectionInfo");
  assert.equal(report.stats.pingMs, "41");
  assert.deepEqual(commands, [
    "serverrequestconnectioninfo",
    "serverrequestconnectioninfo",
  ]);
});

test("server connection fallback cache expires after 30 seconds", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_796_300_000_000 });
  const commands: string[] = [];
  let serverRequests = 0;
  const client = {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command === "serverrequestconnectioninfo") {
        serverRequests += 1;
        if (serverRequests === 1) {
          throw new ServerError("2568", "insufficient client permissions");
        }
        return [{
          connection_ping: "52",
          connection_connected_time: "1000",
        }];
      }
      if (command === "getconnectioninfo clid=42") {
        return [{ connection_ping: "51" }];
      }
      throw new Error("Unexpected command " + command);
    },
  } as unknown as Client;
  const member = {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    self: true,
  };

  assert.equal((await readServerConnectionInfo(client, member)).source, "memberConnectionInfo");
  assert.equal((await readServerConnectionInfo(client, member)).source, "memberConnectionInfo");
  t.mock.timers.tick(30_001);
  const refreshed = await readServerConnectionInfo(client, member);

  assert.equal(refreshed.source, "serverRequestConnectionInfo");
  assert.equal(refreshed.stats.pingMs, "52");
  assert.deepEqual(commands, [
    "serverrequestconnectioninfo",
    "getconnectioninfo clid=42",
    "getconnectioninfo clid=42",
    "serverrequestconnectioninfo",
  ]);
});

test("server notification timeout restores the observer before member fallback", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const originalObserver: (packet: Packet) => void = () => {};
  let observer: ((packet: Packet) => void) | null = originalObserver;
  const commands: string[] = [];
  const serverCommandEntered = deferred<void>();
  const fallbackCommandEntered = deferred<void>();
  const observerAssignments: Array<((packet: Packet) => void) | null> = [];
  let observerAtFallback: ((packet: Packet) => void) | null = null;
  let observerAssignmentsAtFallback: Array<((packet: Packet) => void) | null> = [];
  const client = {
    handler: {
      get onPacket() { return observer; },
      set onPacket(next: ((packet: Packet) => void) | null) {
        observer = next;
        observerAssignments.push(next);
      },
    },
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command === "serverrequestconnectioninfo") {
        serverCommandEntered.resolve();
        return [];
      }
      if (command.startsWith("getconnectioninfo ")) {
        observerAtFallback = observer;
        observerAssignmentsAtFallback = [...observerAssignments];
        fallbackCommandEntered.resolve();
        observer?.(eventPacket(
          "notifyconnectioninfo clid=42 connection_ping=27 connection_connected_time=9000",
        ));
        return [{
          connection_ping: "27",
          connection_connected_time: "9000",
        }];
      }
      throw new Error("Unexpected command " + command);
    },
  } as unknown as Client;

  const pending = readServerConnectionInfo(client, {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    self: true,
  });
  await serverCommandEntered.promise;
  t.mock.timers.tick(2_000);
  await fallbackCommandEntered.promise;
  const report = await pending;

  assert.equal(report.source, "memberConnectionInfo");
  assert.equal(report.stats.pingMs, "27");
  assert.equal(report.stats.connectedTimeMs, "9000");
  assert.deepEqual(commands, [
    "serverrequestconnectioninfo",
    "getconnectioninfo clid=42",
  ]);
  assert.notEqual(observerAtFallback, originalObserver);
  const restorationIndex = observerAssignmentsAtFallback.indexOf(originalObserver);
  assert.ok(restorationIndex > 0);
  assert.ok(
    observerAssignmentsAtFallback
      .slice(restorationIndex + 1)
      .some(assignedObserver => assignedObserver !== originalObserver),
  );
  assert.equal(observer, originalObserver);
});

test("same-client connection reads are serial and do not cross responses", async () => {
  const commands: string[] = [];
  let releaseMemberRead = () => {};
  const client = {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command === "getconnectioninfo clid=42") {
        return new Promise<Record<string, string>[]>(resolve => {
          releaseMemberRead = () => resolve([{ connection_ping: "11" }]);
        });
      }
      if (command === "serverrequestconnectioninfo") {
        return [{
          connection_ping: "22",
          connection_connected_time: "1000",
        }];
      }
      throw new Error("Unexpected command " + command);
    },
  } as unknown as Client;
  const member = {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    self: true,
  };

  const memberRead = readConnectionInfo(client, member);
  const serverRead = readServerConnectionInfo(client, member);
  await Promise.resolve();
  assert.deepEqual(commands, ["getconnectioninfo clid=42"]);

  releaseMemberRead();
  const [memberReport, serverReport] = await Promise.all([memberRead, serverRead]);

  assert.equal(memberReport.stats.pingMs, "11");
  assert.equal(serverReport.stats.pingMs, "22");
  assert.deepEqual(commands, [
    "getconnectioninfo clid=42",
    "serverrequestconnectioninfo",
  ]);
});

test("a rejected connection read releases the same-client queue", async () => {
  const expected = new Error("first read failed");
  const commands: string[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command === "getconnectioninfo clid=42") {
        return [{
          client_unique_identifier: "uid-self",
          client_nickname: "Self",
        }];
      }
      if (command === "clientinfo clid=42") throw expected;
      if (command === "serverrequestconnectioninfo") {
        return [{
          connection_ping: "33",
          connection_connected_time: "2000",
        }];
      }
      throw new Error("Unexpected command " + command);
    },
  } as unknown as Client;
  const member = {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    self: false,
  };

  await assert.rejects(readConnectionInfo(client, member), error => error === expected);
  const report = await readServerConnectionInfo(client, member);

  assert.equal(report.stats.pingMs, "33");
  assert.deepEqual(commands, [
    "getconnectioninfo clid=42",
    "clientinfo clid=42",
    "serverrequestconnectioninfo",
  ]);
});

test("different clients read connection information independently", async () => {
  const commands: string[] = [];
  const releases: Array<() => void> = [];
  const pending = [1, 2].map(ping => ({
    async execCommandWithResponse(command: string) {
      commands.push(command);
      return new Promise<Record<string, string>[]>(resolve => {
        releases.push(() => resolve([{
          connection_ping: String(ping),
          connection_connected_time: String(ping * 1000),
        }]));
      });
    },
  } as unknown as Client));
  const member = {
    id: 42,
    uid: "uid-self",
    nickname: "Self",
    self: true,
  };

  const first = readServerConnectionInfo(pending[0]!, member);
  const second = readServerConnectionInfo(pending[1]!, member);
  await Promise.resolve();
  assert.deepEqual(commands, [
    "serverrequestconnectioninfo",
    "serverrequestconnectioninfo",
  ]);

  releases[0]!();
  releases[1]!();
  const [firstReport, secondReport] = await Promise.all([first, second]);

  assert.equal(firstReport.stats.pingMs, "1");
  assert.equal(secondReport.stats.pingMs, "2");
});
