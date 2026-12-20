import assert from "node:assert/strict";
import test from "node:test";
import { CommandTimeoutError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import {
  ServerClientListError,
  classifyServerClientListError,
  operateServerClientList,
  readServerClientListCapabilities,
  readServerClientListPage,
  searchServerClientDatabase,
  validateClientListPage,
} from "./server-client-list.js";

const uid = "DZhdQU58qyooEK4Fr8Ly738hEmc=";
const secondUid = "FPMPSC6MXqXq751dX7BKV0JniSo=";

function pageRow(id: string, nickname: string, count?: string): Record<string, string> {
  return {
    ...(count === undefined ? {} : { count }),
    cldbid: id,
    client_unique_identifier: uid,
    client_nickname: nickname,
    client_created: "1700000000",
    client_lastconnected: "1700000100",
    client_totalconnections: "3",
    client_description: `<b>${nickname}</b>`,
    client_lastip: "fixture-address",
    client_login_name: "fixture-login",
  };
}

function infoRow(id: string, nickname: string, unique = uid): Record<string, string> {
  return {
    client_database_id: id,
    client_unique_identifier: unique,
    client_nickname: nickname,
    client_created: "1700000000",
    client_lastconnected: "1700000100",
    client_totalconnections: "3",
    client_description: nickname,
    client_lastip: "fixture-address",
  };
}

const fixture = (options: {
  permissions?: Record<string, string>[];
  noPermissionOverview?: boolean;
  listError?: ServerError;
  findRows?: Record<string, string>[];
  infoRows?: Record<string, string>[];
  ownDatabaseId?: string;
  banPower?: string;
  onlineClients?: Record<string, string>[];
  channels?: Record<string, string>[];
  banThresholds?: Record<string, string>;
  timeout?: boolean;
} = {}) => {
  const commands: string[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      commands.push(command);
      if (options.timeout) throw new CommandTimeoutError(command);
      if (command.startsWith("permget ")) {
        if (options.noPermissionOverview) throw new ServerError("2568", "Fixture permission refusal");
        return options.permissions ?? [
          { permsid: "b_virtualserver_client_dblist", permvalue: "1" },
          { permsid: "b_virtualserver_client_dbsearch", permvalue: "1" },
          { permsid: "b_virtualserver_client_dbinfo", permvalue: "1" },
          { permsid: "b_client_delete_dbproperties", permvalue: "1" },
          { permsid: "b_client_ban_create", permvalue: "1" },
          { permsid: "i_client_ban_max_bantime", permvalue: "3600" },
          { permsid: "i_client_ban_power", permvalue: options.banPower ?? "50" },
          { permsid: "b_icon_manage", permvalue: "1" },
          { permsid: "b_virtualserver_client_permission_list", permvalue: "1" },
          { permsid: "b_virtualserver_homebase_list", permvalue: "1" },
          { permsid: "b_virtualserver_homebase_manage", permvalue: "1" },
        ];
      }
      if (command === "whoami") {
        return [{ client_database_id: options.ownDatabaseId ?? "100" }];
      }
      if (command === "clientlist") {
        return options.onlineClients ?? [
          { client_database_id: "100", cid: "2" },
          { client_database_id: "9", cid: "2" },
        ];
      }
      if (command === "channellist") {
        return options.channels ?? [{ cid: "1", channel_flag_default: "1" }];
      }
      if (command.startsWith("permoverview ")) {
        const target = /cldbid=(\d+)/.exec(command)?.[1];
        const value = options.banThresholds?.[target ?? ""] ?? "20";
        return [{ cid: "2", cldbid: target ?? "7", p: "203", v: value }];
      }
      if (command.startsWith("clientdblist ")) {
        if (options.listError) throw options.listError;
        return [pageRow("7", "Fixture One", "52"), pageRow("9", "Fixture Two")];
      }
      if (command.startsWith("clientdbfind ")) return options.findRows ?? [{ cldbid: "9" }, { cldbid: "7" }];
      if (command.startsWith("clientdbinfo ")) return options.infoRows ?? [
        infoRow("7", "Fixture One"),
        infoRow("9", "Fixture Two", secondUid),
      ];
      if (command.startsWith("clientdbdelete ")) return [];
      throw new Error("Unexpected fixture command");
    },
  } as unknown as Client;
  return { client, commands };
};

test("scopes clientdblist to the requested page and keeps the native total", async () => {
  const { client, commands } = fixture();
  const page = await readServerClientListPage(client, 25, 25);
  assert.deepEqual(commands, ["clientdblist start=25 duration=25 -count"]);
  assert.equal(page.total, 52);
  assert.deepEqual(page.rows.map(row => row.id), ["7", "9"]);
  assert.equal(page.rows[0]?.lastNickname, "Fixture One");
  assert.equal(page.rows[0]?.description, "<b>Fixture One</b>");
  assert.equal(page.rows[0]?.loginName, "fixture-login");
});

test("accepts the non-28-character identities stored by TeamSpeak query clients", async () => {
  const row = pageRow("7", "Query Identity", "1");
  row.client_unique_identifier = "serveradmin";
  const { client } = fixture();
  client.execCommandWithResponse = async command => {
    assert.equal(command, "clientdblist start=0 duration=10 -count");
    return [row];
  };
  const page = await readServerClientListPage(client, 0, 10);
  assert.equal(page.rows[0]?.uid, "serveradmin");
});

test("accepts an independent count-only row before the client database records", async () => {
  const { client } = fixture();
  client.execCommandWithResponse = async command => {
    assert.equal(command, "clientdblist start=0 duration=10 -count");
    return [
      { count: "53" },
      pageRow("7", "Fixture One"),
      pageRow("9", "Fixture Two"),
    ];
  };

  const page = await readServerClientListPage(client, 0, 10);
  assert.equal(page.total, 53);
  assert.deepEqual(page.rows.map(row => row.id), ["7", "9"]);
});

test("treats the TS3 empty database result as an empty page", async () => {
  const { client } = fixture({ listError: new ServerError("1281", "database empty result set") });
  assert.deepEqual(await readServerClientListPage(client, 0, 10), {
    offset: 0,
    limit: 10,
    total: 0,
    rows: [],
  });
});

test("reads resolved list, search, detail and delete permissions", async () => {
  const allowed = await readServerClientListCapabilities(fixture().client);
  assert.deepEqual(allowed, {
    list: true,
    search: true,
    details: true,
    deleteDatabase: true,
    banCreate: true,
    maxBanDuration: 3600,
    manageIcons: true,
    clientPermissions: true,
    homebaseList: true,
    homebaseManage: true,
  });
  const partial = await readServerClientListCapabilities(fixture({
    permissions: [
      { permsid: "b_virtualserver_client_dblist", permvalue: "1", permnegated: "1" },
      { permsid: "b_virtualserver_client_dbsearch", permvalue: "1" },
      { permsid: "b_virtualserver_client_dbinfo", permvalue: "0" },
    ],
  }).client);
  assert.deepEqual(partial, {
    list: false,
    search: true,
    details: false,
    deleteDatabase: false,
    banCreate: false,
    maxBanDuration: 0,
    manageIcons: false,
    clientPermissions: false,
    homebaseList: false,
    homebaseManage: false,
  });
});

test("gates ban creation on a non-negated boolean and a usable maximum duration", async () => {
  const permanent = await readServerClientListCapabilities(fixture({
    permissions: [
      { permsid: "b_client_ban_create", permvalue: "1", permnegated: "0" },
      { permsid: "i_client_ban_max_bantime", permvalue: "-1", permnegated: "0" },
    ],
  }).client);
  assert.equal(permanent.banCreate, true);
  assert.equal(permanent.maxBanDuration, -1);

  const zeroBoolean = await readServerClientListCapabilities(fixture({
    permissions: [
      { permsid: "b_client_ban_create", permvalue: "0", permnegated: "0" },
      { permsid: "i_client_ban_max_bantime", permvalue: "3600", permnegated: "0" },
    ],
  }).client);
  assert.equal(zeroBoolean.banCreate, false);
  assert.equal(zeroBoolean.maxBanDuration, 3600);

  const negatedBoolean = await readServerClientListCapabilities(fixture({
    permissions: [
      { permsid: "b_client_ban_create", permvalue: "1", permnegated: "1" },
      { permsid: "i_client_ban_max_bantime", permvalue: "3600", permnegated: "0" },
    ],
  }).client);
  assert.equal(negatedBoolean.banCreate, false);

  const zeroDuration = await readServerClientListCapabilities(fixture({
    permissions: [
      { permsid: "b_client_ban_create", permvalue: "1", permnegated: "0" },
      { permsid: "i_client_ban_max_bantime", permvalue: "0", permnegated: "0" },
    ],
  }).client);
  assert.equal(zeroDuration.banCreate, false);
  assert.equal(zeroDuration.maxBanDuration, 0);
});

test("probes the list when resolved permission inspection is denied", async () => {
  const { client, commands } = fixture({ noPermissionOverview: true });
  assert.deepEqual(await readServerClientListCapabilities(client, true), {
    list: true,
    search: false,
    details: false,
    deleteDatabase: false,
    banCreate: false,
    maxBanDuration: 0,
    manageIcons: false,
    clientPermissions: false,
    homebaseList: false,
    homebaseManage: false,
  });
  assert.deepEqual(commands.slice(-1), ["clientdblist start=0 duration=10 -count"]);
});

test("clientdbfind searches nickname or UID and restores the server order", async () => {
  const nickname = fixture();
  const result = await searchServerClientDatabase(nickname.client, "One", "nickname");
  assert.deepEqual(nickname.commands, [
    "clientdbfind pattern=%One%",
    "clientdbinfo cldbid=9|cldbid=7",
  ]);
  assert.deepEqual(result.rows.map(row => row.id), ["9", "7"]);
  assert.equal(result.rows[0]?.uid, secondUid);

  const uidFixture = fixture({ findRows: [{ cldbid: "9" }], infoRows: [infoRow("9", "Fixture Two", uid)] });
  const byUid = await searchServerClientDatabase(uidFixture.client, uid, "uid");
  assert.deepEqual(uidFixture.commands, [
    "clientdbfind pattern=DZhdQU58qyooEK4Fr8Ly738hEmc= -uid",
    "clientdbinfo cldbid=9",
  ]);
  assert.deepEqual(byUid.rows.map(row => row.id), ["9"]);
});

test("classifies permission, empty and transport failures without exposing commands", () => {
  assert.equal(classifyServerClientListError(new ServerError("1281", "empty")), "empty");
  assert.equal(classifyServerClientListError(new ServerError("2568", "denied")), "denied");
  assert.equal(classifyServerClientListError(new CommandTimeoutError("secret command")), "unavailable");
});

test("gates search on the native database-search permission and keeps detail permission separate", async () => {
  const allowed = fixture({
    permissions: [
      { permsid: "b_virtualserver_client_dbsearch", permvalue: "1" },
      { permsid: "b_virtualserver_client_dbinfo", permvalue: "0" },
    ],
  });
  const result = await operateServerClientList(
    allowed.client,
    { action: "search", query: "One", by: "nickname" },
    () => true,
  );
  assert.equal(result.capabilities?.search, true);
  assert.equal(result.capabilities?.details, false);
  assert.equal(allowed.commands.filter(command => command.startsWith("clientdbfind ")).length, 1);

  const denied = fixture({
    permissions: [
      { permsid: "b_virtualserver_client_dbsearch", permvalue: "0" },
      { permsid: "b_virtualserver_client_dbinfo", permvalue: "1" },
    ],
  });
  await assert.rejects(
    operateServerClientList(denied.client, { action: "search", query: "One", by: "nickname" }, () => true),
    error => error instanceof ServerClientListError && error.failure === "denied",
  );
  assert.equal(denied.commands.filter(command => command.startsWith("clientdbfind ")).length, 0);
});

test("deletes exactly the selected database client after checking the native permission", async () => {
  const { client, commands } = fixture();
  const result = await operateServerClientList(
    client,
    { action: "delete", id: "7" },
    () => true,
  );
  assert.equal("deletedId" in result ? result.deletedId : undefined, "7");
  assert.deepEqual(commands.slice(-1), ["clientdbdelete cldbid=7"]);

  const denied = fixture({
    permissions: [
      { permsid: "b_virtualserver_client_dblist", permvalue: "1" },
    ],
  });
  await assert.rejects(
    operateServerClientList(denied.client, { action: "delete", id: "7" }, () => true),
    error => error instanceof ServerClientListError && error.failure === "denied",
  );
  assert.equal(denied.commands.filter(command => command.startsWith("clientdbdelete ")).length, 0);
});

test("resolves per-target Ban power and excludes the actor and over-power targets", async () => {
  const { client, commands } = fixture({
    banPower: "50",
    ownDatabaseId: "100",
    banThresholds: {
      "7": "20",
      "9": "75",
      "100": "0",
    },
  });
  const result = await operateServerClientList(
    client,
    { action: "list", offset: 0, limit: 10 },
    () => true,
  );
  assert.deepEqual(
    "rows" in result ? result.rows.map(row => [row.id, row.canBan]) : [],
    [["7", true], ["9", false]],
  );
  assert.equal(
    commands.some(command =>
      command.startsWith("permoverview ") &&
      command.includes("cldbid=9") &&
      command.includes("permsid=i_client_needed_ban_power"),
    ),
    true,
  );

  const selfFixture = fixture({
    ownDatabaseId: "7",
    onlineClients: [{ client_database_id: "7", cid: "2" }],
  });
  const self = await operateServerClientList(
    selfFixture.client,
    { action: "list", offset: 0, limit: 10 },
    () => true,
  );
  assert.equal("rows" in self ? self.rows[0]?.canBan : undefined, false);
  assert.equal(selfFixture.commands.some(command => command.includes("cldbid=7")), false);
});

test("rejects invalid pages and search values before sending", async () => {
  assert.throws(() => validateClientListPage(-1, 10), /Invalid TeamSpeak client list page/);
  assert.throws(() => validateClientListPage(0, 15 as 10), /Invalid TeamSpeak client list page/);
  const { client, commands } = fixture();
  await assert.rejects(searchServerClientDatabase(client, "", "nickname"), /Invalid/);
  for (const value of [
    "uid\ninjection",
    "uid\tinjection",
    "uid injection",
    "uid\"injection",
    "uid'injection",
    "uid\\injection",
  ]) {
    await assert.rejects(searchServerClientDatabase(client, value, "uid"), /Invalid/);
  }
  assert.deepEqual(commands, []);
});
