import assert from "node:assert/strict";
import test from "node:test";
import type { Client } from "@honeybbq/teamspeak-client";
import { parseCommand } from "@honeybbq/teamspeak-client/command";
import {
  PacketType,
  type Packet,
} from "@honeybbq/teamspeak-client/transport";
import {
  attachConnectionInfoReporter,
  reportedConnectionInfo,
} from "./connection-info-reporter.js";

function packet(type: PacketType, data = "", id = 1): Packet {
  return {
    id,
    clientID: 42,
    generationID: 0,
    receivedAt: 0,
    typeFlagged: type,
    data: Buffer.from(data),
  };
}

async function flush(): Promise<void> {
  await new Promise<void>(resolve => setImmediate(resolve));
}

test("answers requests serially with keepalive timing and traffic counters", async () => {
  let now = 1_000;
  let received = 0;
  let sent = 0;
  const reportFieldCounts: number[] = [];
  const commands: string[] = [];
  const completions: Array<() => void> = [];
  const listeners = new Map<string, () => void>();
  const originalOnPacket = () => { received += 1; };
  const fake = {
    handler: {
      onPacket: originalOnPacket as ((packet: Packet) => void) | null,
      sendPacket() { sent += 1; },
    },
    get status() { return 2; },
    clientID: () => 42,
    execCommand(command: string) {
      commands.push(command);
      return new Promise<void>(resolve => completions.push(resolve));
    },
    on(event: string, listener: () => void) {
      listeners.set(event, listener);
      return this;
    },
  } as unknown as Client;

  const reporter = attachConnectionInfoReporter(fake, {
    now: () => now,
    onReport: fieldCount => reportFieldCounts.push(fieldCount),
  });
  reporter.markConnected();
  fake.handler.sendPacket(PacketType.Ping, new Uint8Array(0), 0);
  now = 1_094;
  fake.handler.onPacket?.(packet(PacketType.Pong, "\0\u0001"));
  fake.handler.onPacket?.(packet(
    PacketType.Command,
    "notifyconnectioninforequest clid=42",
  ));
  await flush();
  assert.equal(commands.length, 1);
  assert.equal(commands[0]!.startsWith("setconnectioninfo "), true);

  fake.handler.onPacket?.(packet(
    PacketType.Command,
    "notifyconnectioninforequest clid=42",
  ));
  await flush();
  assert.equal(commands.length, 1);

  completions.shift()!();
  await flush();
  assert.equal(commands.length, 2);
  const parsed = parseCommand(commands[0]!)!;
  assert.equal(parsed.params.connection_ping, "94.0000");
  assert.equal(parsed.params.connection_ping_deviation, "0.0000");
  assert.equal(parsed.params.connection_packets_sent_keepalive, "1");
  assert.equal(parsed.params.connection_packets_received_control, "1");
  assert.equal(parsed.params.connection_bytes_sent_keepalive, "13");
  assert.ok(Number(parsed.params.connection_bytes_received_control) > 1);
  assert.equal(parsed.params.connection_server2client_packetloss_total, "0.0000");
  assert.equal(parsed.params.connection_server2client_packetloss_control, "0.0000");
  assert.equal(Object.keys(parsed.params).length, 30);
  assert.equal("connection_connected_time" in parsed.params, false);
  assert.equal("connection_packets_sent_total" in parsed.params, false);
  assert.equal("connection_bandwidth_sent_last_second_total" in parsed.params, false);
  assert.equal(reportedConnectionInfo(fake)?.connection_ping, "94.0000");
  assert.equal(reportedConnectionInfo(fake)?.connection_connected_time, "94");
  assert.equal(reportedConnectionInfo(fake)?.connection_packets_sent_total, "1");
  assert.equal(reportedConnectionInfo(fake)?.connection_bytes_sent_total, "13");
  assert.equal(reportedConnectionInfo(fake)?.connection_packets_received_total, "3");
  assert.equal(reportedConnectionInfo(fake)?.connection_bandwidth_sent_last_second_total, "0");
  assert.equal(reporter.latest()?.connection_ping, "94.0000");
  assert.deepEqual(reportFieldCounts, [30, 30]);
  assert.equal(sent, 1);
  assert.equal(received, 3);

  completions.shift()!();
  await flush();
  reporter.dispose();
  assert.equal(fake.handler.onPacket, originalOnPacket);
  assert.equal(reportedConnectionInfo(fake), null);
});

test("stops answering and restores packet hooks after disconnect", async () => {
  let commands = 0;
  let listener = () => {};
  const fake = {
    handler: {
      onPacket: null,
      sendPacket() {},
    },
    get status() { return 2; },
    clientID: () => 42,
    async execCommand() { commands += 1; },
    on(_event: string, next: () => void) {
      listener = next;
      return this;
    },
  } as unknown as Client;
  const reporter = attachConnectionInfoReporter(fake);
  listener();
  fake.handler.onPacket?.(packet(
    PacketType.Command,
    "notifyconnectioninforequest clid=42",
  ));
  await flush();
  assert.equal(commands, 0);
  reporter.dispose();
});

test("answers the alternate TS3 connection update request", async () => {
  let command = "";
  const fake = {
    handler: {
      onPacket: null,
      sendPacket() {},
    },
    get status() { return 2; },
    clientID: () => 42,
    async execCommand(next: string) { command = next; },
    on() { return this; },
  } as unknown as Client;
  const reporter = attachConnectionInfoReporter(fake);
  fake.handler.onPacket?.(packet(
    PacketType.Command,
    "notifyclientconnectioninfoupdaterequest",
  ));
  await flush();
  assert.equal(command.startsWith("setconnectioninfo "), true);
  reporter.dispose();
});

test("reports only safe command failure diagnostics", async () => {
  const failures: Array<{ name: string; serverErrorId?: string }> = [];
  const fake = {
    handler: {
      onPacket: null,
      sendPacket() {},
    },
    get status() { return 2; },
    clientID: () => 42,
    async execCommand() {
      throw Object.assign(new Error("sensitive command details"), {
        name: "CommandTimeoutError",
      });
    },
    on() { return this; },
  } as unknown as Client;
  const reporter = attachConnectionInfoReporter(fake, {
    onCommandError: diagnostic => failures.push(diagnostic),
  });
  fake.handler.onPacket?.(packet(
    PacketType.Command,
    "notifyconnectioninforequest clid=42",
  ));
  await flush();
  assert.deepEqual(failures, [{ name: "CommandTimeoutError" }]);
  reporter.dispose();
});

test("reports incoming packet sequence gaps instead of inventing a zero loss value", async () => {
  let now = 2_000;
  let command = "";
  const fake = {
    handler: {
      onPacket: null,
      sendPacket() {},
    },
    get status() { return 2; },
    clientID: () => 42,
    async execCommand(next: string) {
      command = next;
    },
    on() { return this; },
  } as unknown as Client;
  const reporter = attachConnectionInfoReporter(fake, { now: () => now });

  fake.handler.onPacket?.(packet(PacketType.Command, "first", 10));
  fake.handler.onPacket?.(packet(PacketType.Command, "second", 14));
  now = 2_000;
  fake.handler.onPacket?.(packet(
    PacketType.Command,
    "notifyconnectioninforequest clid=42",
    15,
  ));
  await flush();

  const parsed = parseCommand(command)!;
  assert.equal(parsed.params.connection_packets_received_control, "3");
  assert.equal(parsed.params.connection_server2client_packetloss_control, "0.5000");
  assert.equal(parsed.params.connection_server2client_packetloss_total, "0.5000");
  reporter.dispose();
});
