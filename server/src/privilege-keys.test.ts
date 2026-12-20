import assert from "node:assert/strict";
import test from "node:test";
import { CommandTimeoutError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import type { ChannelEntry } from "./protocol.js";
import {
  operatePrivilegeKeys,
  PrivilegeKeyError,
  PrivilegeKeyUseError,
  usePrivilegeKey,
} from "./privilege-keys.js";
import { attachVoiceRows } from "./voice-rows.js";

const channels = new Map<string, ChannelEntry>([
  ["7", { id: "7", parentID: "0", name: "Fixture Channel", passwordProtected: false }],
]);

const fake = (options: {
  denied?: boolean;
  denyCombinedPermget?: boolean;
  denyMemberAddPower?: boolean;
  noRows?: boolean;
  noReply?: boolean;
  invalidToken?: boolean;
  listAllowed?: boolean;
  createAllowed?: boolean;
  deleteAllowed?: boolean;
  useAllowed?: boolean;
  sameGroupIds?: boolean;
  useError?: string;
  floodAttempts?: number;
  timeoutPacketError?: string;
  returnCode?: number;
  responseReturnCode?: number | null;
} = {}) => {
  const commands: string[] = [];
  let feed!: (name: string, row: Record<string, string>) => void;
  let remainingFloodAttempts = options.floodAttempts ?? 0;
  const client = {
    handler: {
      onPacket: null as ((packet: {
        typeFlagged: number;
        id: number;
        clientID: number;
        generationID: number;
        data: Uint8Array;
        receivedAt: number;
      }) => void) | null,
      sendPacket(_type: number, _data: Uint8Array, _flags: number) {},
    },
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (command.startsWith("permget ")) {
        if (options.denied || (options.denyCombinedPermget && command.includes("|"))) {
          throw new ServerError("2568", "denied");
        }
        if (options.denyMemberAddPower && command.endsWith("i_group_member_add_power")) {
          throw new ServerError("2568", "denied");
        }
        const requested = new Set(
          [...command.matchAll(/permsid=([^| ]+)/g)].map(match => match[1]),
        );
        return [
          { permsid: "b_virtualserver_token_list", permvalue: options.listAllowed === false ? "0" : "1" },
          { permsid: "b_virtualserver_token_add", permvalue: options.createAllowed === false ? "0" : "1" },
          { permsid: "b_virtualserver_token_delete", permvalue: options.deleteAllowed === false ? "0" : "1" },
          { permsid: "b_virtualserver_token_use", permvalue: options.useAllowed === false ? "0" : "1" },
          { permsid: "i_group_member_add_power", permvalue: "75" },
        ].filter(row => requested.has(row.permsid));
      }
      if (command === "servergrouplist") {
        feed("notifyservergrouplist", {
          sgid: "6", name: "Server Admin", type: "1", sortid: "6", n_member_addp: "75",
        });
        return [];
      }
      if (command === "channelgrouplist") {
        feed("notifychannelgrouplist", {
          cgid: options.sameGroupIds ? "6" : "5", name: "Channel Admin", type: "1",
          sortid: options.sameGroupIds ? "6" : "5", n_member_addp: "50",
        });
        return [];
      }
      if (command === "tokenlist") {
        if (options.noRows) throw new ServerError("1281", "empty");
        feed("notifytokenlist", {
          token: options.invalidToken ? "" : "server-key", token_type: "0", token_id1: "6", token_id2: "0",
          token_created: "1796300000", token_description: "Fixture key", token_customset: "",
        });
        feed("notifytokenlist", {
          token: "channel-key", token_type: "1", token_id1: options.sameGroupIds ? "6" : "5", token_id2: "7",
          token_created: "1796300000", token_description: "", token_customset: "fixture",
        });
        return [];
      }
      return [];
    },
    async execCommand(command: string) {
      commands.push(command);
      client.handler.sendPacket(
        2,
        Buffer.from(`${command} return_code=${options.returnCode ?? 41}`),
        0,
      );
      if (options.timeoutPacketError) {
        const returnCode = options.responseReturnCode === null
          ? ""
          : ` return_code=${options.responseReturnCode ?? options.returnCode ?? 41}`;
        client.handler.onPacket?.({
          typeFlagged: 2,
          id: 1,
          clientID: 0,
          generationID: 0,
          data: Buffer.from(
            `error id=${options.timeoutPacketError} msg=fixture${returnCode}`,
          ),
          receivedAt: Date.now(),
        });
      }
      if (remainingFloodAttempts > 0) {
        remainingFloodAttempts -= 1;
        throw new ServerError("524", "client is flooding");
      }
      if (options.noReply) throw new CommandTimeoutError(command);
      if (options.useError) throw new ServerError(options.useError, "fixture");
    },
  } as unknown as Client;
  feed = attachVoiceRows(client);
  return { client, commands };
};

test("probes the original privilege-key permissions and reads native fields", async () => {
  const { client, commands } = fake();
  const result = await operatePrivilegeKeys(client, { action: "list" }, channels, () => true);
  assert.deepEqual(result.capabilities, { list: true, create: true, delete: true, use: true });
  assert.equal(result.groups?.memberAddPower, 75);
  assert.deepEqual(result.groups?.server.map(group => group.name), ["Server Admin"]);
  assert.deepEqual(result.rows?.map(row => [row.key, row.type, row.groupName, row.channelName]), [
    ["server-key", 0, "Server Admin", undefined],
    ["channel-key", 1, "Channel Admin", "Fixture Channel"],
  ]);
  assert.equal(
    commands[0],
    "permget permsid=b_virtualserver_token_list|permsid=b_virtualserver_token_add|" +
    "permsid=b_virtualserver_token_delete|permsid=b_virtualserver_token_use|" +
    "permsid=i_group_member_add_power",
  );
});

test("falls back to individual permission probes when one combined value is unavailable", async () => {
  const { client, commands } = fake({
    denyCombinedPermget: true,
    denyMemberAddPower: true,
  });
  const result = await operatePrivilegeKeys(
    client,
    { action: "capabilities" },
    channels,
    () => true,
  );
  assert.deepEqual(result.capabilities, { list: true, create: true, delete: true, use: true });
  assert.equal(result.groups?.memberAddPower, undefined);
  assert.deepEqual(commands.slice(1).filter(command => command.startsWith("permget ")), [
    "permget permsid=b_virtualserver_token_list",
    "permget permsid=b_virtualserver_token_add",
    "permget permsid=b_virtualserver_token_delete",
    "permget permsid=b_virtualserver_token_use",
    "permget permsid=i_group_member_add_power",
  ]);
  assert.equal(commands.includes("servergrouplist"), false);
  assert.equal(commands.includes("channelgrouplist"), false);
});

test("keeps server and channel group identities separate when their ids match", async () => {
  const { client } = fake({ sameGroupIds: true });
  const result = await operatePrivilegeKeys(client, { action: "list" }, channels, () => true);
  assert.deepEqual(result.rows?.map(row => [row.type, row.groupId, row.groupName, row.channelName]), [
    [0, "6", "Server Admin", undefined],
    [1, "6", "Channel Admin", "Fixture Channel"],
  ]);
});

test("creates original server-group and channel-group privilege keys", async () => {
  const server = fake();
  await operatePrivilegeKeys(server.client, {
    action: "create", type: 0, groupId: "6", description: "Server key",
  }, channels, () => true);
  assert.ok(server.commands.includes("tokenadd tokentype=0 tokenid1=6 tokenid2=0 tokendescription=Server\\skey"));

  const channel = fake();
  await operatePrivilegeKeys(channel.client, {
    action: "create", type: 1, groupId: "5", channelId: "7", description: "Channel key",
  }, channels, () => true);
  assert.ok(channel.commands.includes("tokenadd tokentype=1 tokenid1=5 tokenid2=7 tokendescription=Channel\\skey"));
});

test("rejects invalid groups, channels and descriptions before mutation", async () => {
  for (const op of [
    { action: "create", type: 0, groupId: "404", description: "" },
    { action: "create", type: 1, groupId: "5", channelId: "404", description: "" },
    { action: "create", type: 0, groupId: "6", description: "x".repeat(101) },
    { action: "create", type: 0, groupId: "6", description: "line\nbreak" },
  ] as const) {
    const { client, commands } = fake();
    await assert.rejects(
      operatePrivilegeKeys(client, op, channels, () => true),
      error => error instanceof PrivilegeKeyError && error.failure === "invalid",
    );
    assert.equal(commands.some(command => command.startsWith("tokenadd ")), false);
  }
});

test("requires token permissions for direct operations", async () => {
  const denied = fake({ denied: true });
  const capabilities = await operatePrivilegeKeys(denied.client, { action: "capabilities" }, channels, () => true);
  assert.deepEqual(capabilities.capabilities, { list: false, create: false, delete: false, use: false });
  for (const op of [
    { action: "list" },
    { action: "create", type: 0, groupId: "6", description: "" },
    { action: "delete", key: "server-key" },
  ] as const) {
    await assert.rejects(
      operatePrivilegeKeys(denied.client, op, channels, () => true),
      error => error instanceof PrivilegeKeyError && error.failure === "denied",
    );
  }

  const readOnly = fake({ listAllowed: true, createAllowed: false, deleteAllowed: false });
  for (const op of [
    { action: "create", type: 0, groupId: "6", description: "" },
    { action: "delete", key: "server-key" },
  ] as const) {
    await assert.rejects(
      operatePrivilegeKeys(readOnly.client, op, channels, () => true),
      error => error instanceof PrivilegeKeyError && error.failure === "denied",
    );
  }
  assert.equal(readOnly.commands.some(command => /^token(?:add|delete) /.test(command)), false);
});

test("deletes with the original command and redacts timeout command values", async () => {
  const accepted = fake();
  await operatePrivilegeKeys(accepted.client, { action: "delete", key: "server-key" }, channels, () => true);
  assert.ok(accepted.commands.includes("tokendelete token=server-key"));

  const timeout = fake({ noReply: true });
  await assert.rejects(
    operatePrivilegeKeys(timeout.client, { action: "delete", key: "server-key" }, channels, () => true),
    error => error instanceof PrivilegeKeyError && error.failure === "outcomeUnknown" && error.message === "outcomeUnknown",
  );
});

test("maps an empty privilege-key list to a successful empty result", async () => {
  const { client } = fake({ noRows: true });
  const result = await operatePrivilegeKeys(client, { action: "list" }, channels, () => true);
  assert.deepEqual(result.rows, []);
});

test("does not accept a response after the voice client becomes inactive", async () => {
  const { client } = fake();
  await assert.rejects(
    operatePrivilegeKeys(client, { action: "list" }, channels, () => false),
    error => error instanceof PrivilegeKeyError && error.failure === "unavailable",
  );
});

test("uses a privilege key without putting it in an error message", async () => {
  const accepted = fake();
  assert.equal(await usePrivilegeKey(accepted.client, "native-key", () => true), "applied");
  assert.ok(accepted.commands.includes("tokenuse token=native-key"));

  const duplicate = fake({ useError: "2561" });
  assert.equal(await usePrivilegeKey(duplicate.client, "already-used", () => true), "duplicate");

  const sdkTimeoutDuplicate = fake({
    noReply: true,
    timeoutPacketError: "2561",
  });
  assert.equal(
    await usePrivilegeKey(sdkTimeoutDuplicate.client, "already-held", () => true, 500),
    "duplicate",
  );

  for (const [code, failure] of [["3840", "invalid"], ["2564", "defaultGroup"]] as const) {
    const rejected = fake({ useError: code });
    await assert.rejects(
      usePrivilegeKey(rejected.client, "secret-token", () => true),
      error => error instanceof PrivilegeKeyUseError &&
        error.failure === failure &&
        !error.message.includes("secret-token"),
    );

    const observedRejected = fake({
      noReply: true,
      timeoutPacketError: code,
    });
    await assert.rejects(
      usePrivilegeKey(observedRejected.client, "observed-secret-token", () => true, 500),
      error => error instanceof PrivilegeKeyUseError &&
        error.failure === failure &&
        !error.message.includes("observed-secret-token"),
    );
  }
});

test("preserves unexpected server error codes without treating them as duplicates", async () => {
  for (const code of ["2568", "999"]) {
    const rejected = fake({ useError: code });
    await assert.rejects(
      usePrivilegeKey(rejected.client, "secret-token", () => true),
      error => error instanceof PrivilegeKeyUseError &&
        error.failure === "serverError" &&
        error.code === Number(code) &&
        !error.message.includes("secret-token"),
    );

    const observedRejected = fake({
      noReply: true,
      timeoutPacketError: code,
    });
    await assert.rejects(
      usePrivilegeKey(observedRejected.client, "observed-secret-token", () => true, 500),
      error => error instanceof PrivilegeKeyUseError &&
        error.failure === "serverError" &&
        error.code === Number(code) &&
        !error.message.includes("observed-secret-token"),
    );
  }
});

test("requires an observed privilege-key error to match this tokenuse request", async () => {
  const mismatched = fake({
    noReply: true,
    timeoutPacketError: "3840",
    returnCode: 41,
    responseReturnCode: 42,
  });
  await assert.rejects(
    usePrivilegeKey(mismatched.client, "mismatched-token", () => true, 500),
    error => error instanceof PrivilegeKeyUseError && error.failure === "timeout",
  );

  const unassociated = fake({
    noReply: true,
    timeoutPacketError: "3840",
    responseReturnCode: null,
  });
  await assert.rejects(
    usePrivilegeKey(unassociated.client, "unassociated-token", () => true, 500),
    error => error instanceof PrivilegeKeyUseError && error.failure === "timeout",
  );
});

test("retries a privilege key after the native TS3 anti-flood response", async () => {
  const flood = fake({ floodAttempts: 1 });
  await usePrivilegeKey(flood.client, "flooded-key", () => true, 6_000);
  assert.deepEqual(
    flood.commands.filter(command => command.startsWith("tokenuse ")),
    ["tokenuse token=flooded-key", "tokenuse token=flooded-key"],
  );
});

test("maps privilege-key timeout and connection changes to stable failures", async () => {
  const timeout = fake({ noReply: true });
  await assert.rejects(
    usePrivilegeKey(timeout.client, "timed-out", () => true),
    error => error instanceof PrivilegeKeyUseError && error.failure === "timeout",
  );

  const switched = fake();
  await assert.rejects(
    usePrivilegeKey(switched.client, "switched", () => false),
    error => error instanceof PrivilegeKeyUseError && error.failure === "disconnected",
  );
  assert.equal(switched.commands.some(command => command.startsWith("tokenuse ")), false);
});

test("rejects empty, oversized and control-character privilege keys before command use", async () => {
  for (const key of ["", "x".repeat(41), "line\nbreak"]) {
    const rejected = fake();
    await assert.rejects(
      usePrivilegeKey(rejected.client, key, () => true),
      error => error instanceof PrivilegeKeyUseError && error.failure === "invalid",
    );
    assert.equal(rejected.commands.some(command => command.startsWith("tokenuse ")), false);
  }

  const boundary = fake();
  await usePrivilegeKey(boundary.client, "x".repeat(40), () => true);
  assert.ok(boundary.commands.includes(`tokenuse token=${"x".repeat(40)}`));
});
