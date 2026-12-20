import assert from "node:assert/strict";
import test from "node:test";
import { CommandTimeoutError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import { attachVoiceRows } from "./voice-rows.js";
import {
  BanOutcomeUnknownError,
  BanReplacementError,
  buildBanAddCommand,
  operateServerBans,
  readBanPage,
} from "./server-bans.js";
import type { ServerBanFields } from "./protocol.js";

const fields: ServerBanFields = {
  name: "^Fixture Member$", ip: "", myTsId: "", uid: "", reason: "Fixture test", duration: 300,
};
const permission = (permsid: string, permvalue = "1") => ({ permsid, permvalue });
const capabilities = [
  permission("b_client_ban_list"), permission("b_client_ban_create"),
  permission("b_client_ban_delete_own"), permission("i_client_ban_max_bantime", "3600"),
];
const fixture = (options: {
  allowed?: boolean;
  actor?: string;
  replacementFails?: boolean;
  replacementTimeout?: boolean;
  noPermissionOverview?: boolean;
  onDelete?: () => void;
  permissions?: ReturnType<typeof permission>[];
} = {}) => {
  const commands: string[] = [];
  let feed: (name: string, row: Record<string, string>) => void;
  const client = {
    async execCommandWithResponse(command: string) {
      if (command.startsWith("permget ")) {
        if (options.noPermissionOverview) throw new ServerError("2568", "insufficient client permissions");
        return options.allowed === false ? [] : options.permissions ?? capabilities;
      }
      assert.match(command, /^banlist start=\d+ duration=\d+ -count$/);
      commands.push(command);
      feed("notifybanlist", {
        banid: "17", name: fields.name, duration: "360", created: String(Math.floor(Date.now() / 1000) - 30),
        invokername: "Fixture Admin", invokeruid: options.actor ?? "fixture-owner", reason: fields.reason, enforcements: "2",
      });
      feed("notifybanlistfinished", { count: "54" });
      return [];
    },
    async execCommand(command: string) {
      commands.push(command);
      if (command.startsWith("bandel ")) options.onDelete?.();
      if (command.startsWith("banadd ")) {
        if (options.replacementFails) throw new ServerError("2568", "Fixture write refusal");
        if (options.replacementTimeout) throw new CommandTimeoutError(command);
      }
    },
  } as unknown as Client;
  feed = attachVoiceRows(client);
  return { client, commands };
};

test("banadd encoder preserves strict server-ban limits and encodes identity rules", () => {
  assert.equal(
    buildBanAddCommand({
      name: "^Fixture Member$",
      ip: "",
      myTsId: "",
      uid: "",
      reason: "Fixture test",
    }, 300),
    "banadd name=^Fixture\\sMember$ banreason=Fixture\\stest time=300",
  );
  assert.throws(() => buildBanAddCommand({
    name: "Fixture",
    ip: "",
    myTsId: "",
    uid: "",
    reason: "r".repeat(65),
  }, 60), /Invalid TeamSpeak ban field/);
  assert.equal(
    buildBanAddCommand({
      name: "Normal / Name",
      ip: "",
      myTsId: "",
      uid: "",
      reason: "Reason | detail",
    }, 60, {
      reasonLimit: 80,
      validateNameAndIpPatterns: false,
    }),
    "banadd name=Normal\\s\\/\\sName banreason=Reason\\s\\p\\sdetail time=60",
  );
  assert.doesNotThrow(() => buildBanAddCommand({
    name: "Normal",
    ip: "",
    myTsId: "",
    uid: "",
    reason: "r".repeat(80),
  }, 60, {
    reasonLimit: 80,
    validateNameAndIpPatterns: false,
  }));
  assert.throws(() => buildBanAddCommand({
    name: "Normal",
    ip: "",
    myTsId: "",
    uid: "",
    reason: "r".repeat(81),
  }, 60, {
    reasonLimit: 80,
    validateNameAndIpPatterns: false,
  }), /Invalid TeamSpeak ban field/);
});

test("scopes the native ban listing to the requested page and keeps the server count and order", async () => {
  const { client, commands } = fixture();
  const page = await readBanPage(client, 25, 25, "fixture-owner");
  assert.deepEqual(commands, ["banlist start=25 duration=25 -count"]);
  assert.equal(page.total, 54);
  assert.equal(page.rows[0]?.id, "17");
  assert.equal(page.rows[0]?.own, true);
  assert.equal(page.rows[0]?.enforced, 2);
  await assert.rejects(readBanPage(client, 0, 201, ""), /Invalid TeamSpeak ban list page/);
});

test("enforces list and clear permissions before sending mutation commands", async () => {
  const { client, commands } = fixture({ allowed: false });
  const caps = await operateServerBans(client, { action: "capabilities" }, "", () => true);
  assert.equal(caps.capabilities?.list, false);
  await assert.rejects(operateServerBans(client, { action: "list", offset: 0, limit: 25 }, "", () => true), /Insufficient/);
  await assert.rejects(operateServerBans(client, { action: "create", fields }, "", () => true), /Insufficient/);
  await assert.rejects(operateServerBans(fixture().client, { action: "clear", confirmed: true }, "", () => true), /permission and confirmation/);
  assert.deepEqual(commands, []);
});

test("allows ban creation with create permission even when ban listing is unavailable", async () => {
  const { client, commands } = fixture({
    permissions: [
      permission("b_client_ban_create"),
      permission("i_client_ban_max_bantime", "3600"),
    ],
  });
  await operateServerBans(client, { action: "create", fields }, "", () => true);
  assert.deepEqual(commands, ["banadd name=^Fixture\\sMember$ banreason=Fixture\\stest time=300"]);
});

test("rejects ban creation without create permission even when the ban list is readable", async () => {
  const { client, commands } = fixture({
    permissions: [
      permission("b_client_ban_list"),
      permission("i_client_ban_max_bantime", "3600"),
    ],
  });
  await assert.rejects(operateServerBans(client, { action: "create", fields }, "", () => true), /Insufficient/);
  assert.deepEqual(commands, []);
});

test("checks the native list capability when permission inspection is denied", async () => {
  const { client, commands } = fixture({ noPermissionOverview: true });
  const result = await operateServerBans(client, { action: "capabilities" }, "", () => true);
  assert.deepEqual(result.capabilities, { list: true, create: false, deleteAny: false, deleteOwn: false, maxDuration: 0 });
  await assert.rejects(operateServerBans(client, { action: "create", fields }, "", () => true), /Insufficient/);
  assert.deepEqual(commands, ["banlist start=0 duration=10 -count"]);
});

test("validates a replacement before deleting and preserves expiration from the server creation time", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_796_300_000_000 });
  const { client, commands } = fixture({ onDelete: () => t.mock.timers.tick(3000) });
  const edit = { action: "edit", id: "17", offset: 0, limit: 25, fields, originalDurationRemainder: 0 } as const;
  await assert.rejects(
    operateServerBans(client, { ...edit, fields: { ...fields, name: "[", duration: 300 } }, "fixture-owner", () => true),
    SyntaxError,
  );
  assert.deepEqual(commands, ["banlist start=0 duration=25 -count"]);
  await operateServerBans(client, edit, "fixture-owner", () => true);
  assert.deepEqual(commands.slice(1, 3), ["banlist start=0 duration=25 -count", "bandel banid=17"]);
  assert.equal(commands[3], "banadd name=^Fixture\\sMember$ banreason=Fixture\\stest time=267");
});

test("reports an already removed original and preserves the requested expiry on a definite refusal", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_796_300_000_000 });
  const { client } = fixture({ replacementFails: true });
  const edit = { action: "edit", id: "17", offset: 0, limit: 25, fields, originalDurationRemainder: 10 } as const;
  await assert.rejects(operateServerBans(client, edit, "fixture-owner", () => true), error => (
    error instanceof BanReplacementError && error.retryExpiresAt === 1_796_300_280
  ));
  const foreign = fixture({ actor: "different-id" });
  await assert.rejects(operateServerBans(foreign.client, edit, "fixture-owner", () => true), /Insufficient/);
  assert.equal(foreign.commands.length, 1);
});

test("an expired edit never starts a mutation after reading the original", async () => {
  const { client, commands } = fixture();
  const edit = { action: "edit", id: "17", offset: 0, limit: 25, fields } as const;
  await assert.rejects(operateServerBans(client, edit, "fixture-owner", () => true, Date.now() - 1), /expired before sending/);
  assert.deepEqual(commands, ["banlist start=0 duration=25 -count"]);
});

test("keeps a newly selected finite duration anchored after a definite replacement refusal", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_796_300_000_000 });
  const { client } = fixture({ replacementFails: true, onDelete: () => t.mock.timers.tick(3000) });
  const edit = { action: "edit", id: "17", offset: 0, limit: 25, fields } as const;
  await assert.rejects(operateServerBans(client, edit, "fixture-owner", () => true), error => (
    error instanceof BanReplacementError && error.retryExpiresAt === 1_796_300_300
  ));
});

test("a replacement with no reply is indeterminate and never reported as a definite failure", async () => {
  const { client, commands } = fixture({ replacementTimeout: true });
  const edit = { action: "edit", id: "17", offset: 0, limit: 25, fields } as const;
  await assert.rejects(operateServerBans(client, edit, "fixture-owner", () => true), BanOutcomeUnknownError);
  assert.deepEqual(commands, ["banlist start=0 duration=25 -count", "bandel banid=17", "banadd name=^Fixture\\sMember$ banreason=Fixture\\stest time=300"]);
});
