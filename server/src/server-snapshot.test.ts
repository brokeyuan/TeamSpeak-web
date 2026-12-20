import assert from "node:assert/strict";
import test from "node:test";
import type { Client } from "@honeybbq/teamspeak-client";
import {
  countServerGroupMembers,
  countSnapshotChannels,
  compileServerSnapshotCatalog,
  extractSnapshotVariables,
  loadServerSnapshot,
  replaceSnapshotChannelIconIds,
  replaceSnapshotIconIds,
  replaceSnapshotVariables,
  resolveSnapshotNameConflict,
  serverSnapshotDefaultCatalogDescription,
  serverSnapshotLimits,
  serverSnapshotSchemaVersion,
  serverSnapshotType,
  unsignedSnapshotIconId,
  validateServerSnapshot,
  type ServerSnapshotDocument,
  type ServerSnapshotMember,
} from "./server-snapshot.js";
import {
  applyServerSnapshotLive,
  buildServerGroupAssignRequest,
  createServerSnapshotLive,
  requestServerGroupAssignByIds,
  ServerSnapshotCancelledError,
  serverSnapshotCapabilities,
  type ServerSnapshotLiveContext,
  type ServerSnapshotIssue,
} from "./server-snapshot-live.js";

type Row = Record<string, string>;

function liveClient(
  response: (command: string) => Row[] | Promise<Row[]>,
  onCommand: (command: string) => void = () => {},
): Client {
  return {
    execCommandWithResponse(command: string) {
      return Promise.resolve(response(command));
    },
    async execCommand(command: string) {
      onCommand(command);
    },
  } as unknown as Client;
}

function liveContext(client: Client): ServerSnapshotLiveContext {
  return {
    client,
    fileTransferHost: "127.0.0.1",
    active: () => true,
  };
}

test("selects snapshot catalogs on the server before deployment", () => {
  const snapshot: ServerSnapshotDocument = {
    type: serverSnapshotType,
    schemaVersion: serverSnapshotSchemaVersion,
    meta: { createdAt: "2026-12-06T00:00:00.000Z" },
    catalog: [
      {
        id: "layout-a",
        server: { name: "A" },
        channels: [{ name: "Lobby A" }],
      },
      {
        id: "layout-b",
        server: { name: "B" },
        channels: [{ name: "Lobby B" }],
      },
      {
        id: "groups-a",
        serverGroups: [{ name: "Members", permissions: [], members: [{ uid: "u1" }] }],
      },
      {
        id: "groups-b",
        serverGroups: [{ name: "Admins", permissions: [] }],
      },
      {
        id: "channels-a",
        channelGroups: [{ name: "Channel A", permissions: [] }],
      },
      {
        id: "icons-a",
        icons: [{ id: "7", data: "YQ==" }],
      },
      {
        id: "icons-b",
        icons: [{ id: "8", data: "Yg==" }],
      },
    ],
  };
  const selected = compileServerSnapshotCatalog(snapshot, {
    selection: {
      serverCatalogId: "layout-b",
      serverGroupsCatalogId: "groups-a",
      channelGroupsCatalogId: "channels-a",
      iconCatalogIds: ["icons-a"],
    },
    assignServerGroupMembers: false,
    includeReferencedIcons: false,
  });
  assert.equal(selected?.server?.["name"], "B");
  assert.deepEqual(selected?.channels?.map(channel => channel.name), ["Lobby B"]);
  assert.deepEqual(selected?.serverGroups?.map(group => group.name), ["Members"]);
  assert.equal(selected?.serverGroups?.[0]?.members, undefined);
  assert.deepEqual(selected?.channelGroups?.map(group => group.name), ["Channel A"]);
  assert.deepEqual(selected?.icons?.map(icon => icon.id), ["7"]);
});

test("builds the native version 1 server-group assignment request", () => {
  const longUid = "a".repeat(33);
  const request = JSON.parse(buildServerGroupAssignRequest([
    { uid: longUid, vsGroupId: "7" },
    { uid: "legacy-uid", vsGroupId: "9" },
  ]));
  assert.deepEqual(request, {
    version: 1,
    add: [
      { client_uid: longUid, vs_group_id: "7" },
      { migration: "legacy-uid", vs_group_id: "9" },
    ],
  });
});

test("assigns snapshot members through the native batch contract", async () => {
  const commands: string[] = [];
  const client = liveClient(
    command => {
      const uid = /cluid=([^ ]+)/.exec(command)?.[1];
      return uid === "long-uid" ? [{ cldbid: "41" }] : [{ cldbid: "42" }];
    },
    command => commands.push(command),
  );
  const members: ServerSnapshotMember[] = [
    { uid: "long-uid", nickname: "Alpha" },
    { uid: "short", nickname: "Beta" },
  ];
  const issues: ServerSnapshotIssue[] = [];
  const assigned = await requestServerGroupAssignByIds(client, [
    { id: "7", name: "Members", members },
  ], issues);

  assert.deepEqual(assigned, ["long-uid", "short"]);
  assert.deepEqual(issues, []);
  assert.equal(commands.length, 2);
  assert.match(commands[0], /servergroupaddclient cldbid=41 sgid=7|servergroupaddclient sgid=7 cldbid=41/);
  assert.match(commands[1], /servergroupaddclient cldbid=42 sgid=7|servergroupaddclient sgid=7 cldbid=42/);
});

test("returns one native batch failure instead of a partial success list", async () => {
  let assignmentCalls = 0;
  const client: Client = {
    execCommandWithResponse(command: string) {
      const uid = /cluid=([^ ]+)/.exec(command)?.[1];
      return Promise.resolve([{ cldbid: uid === "alpha" ? "41" : "42" }]);
    },
    async execCommand() {
      assignmentCalls += 1;
      if (assignmentCalls === 2) throw new Error("flood prevention");
    },
  } as unknown as Client;
  const issues: ServerSnapshotIssue[] = [];
  const assigned = await requestServerGroupAssignByIds(client, [
    {
      id: "7",
      name: "Members",
      members: [
        { uid: "alpha", nickname: "Alpha" },
        { uid: "beta", nickname: "Beta" },
      ],
    },
  ], issues);

  assert.deepEqual(assigned, []);
  assert.equal(assignmentCalls, 2);
  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.type, "serverGroupMemberAssignment");
  assert.equal(issues[0]?.identifier, "batch");
  assert.match(issues[0]?.details ?? "", /Beta.*Members/);
});

test("includes icons referenced by the selected snapshot content", () => {
  const snapshot: ServerSnapshotDocument = {
    type: serverSnapshotType,
    schemaVersion: serverSnapshotSchemaVersion,
    meta: { createdAt: "2026-12-06T00:00:00.000Z" },
    catalog: [
      {
        id: "layout",
        server: { iconId: 7 },
        channels: [{
          name: "Lobby",
          permissions: [{ id: "i_icon_id", value: 9 }],
          channels: [],
        }],
      },
      {
        id: "icons",
        icons: [
          { id: "7", data: "YQ==" },
          { id: "9", data: "Yg==" },
          { id: "10", data: "Yw==" },
        ],
      },
    ],
  };
  const selected = compileServerSnapshotCatalog(snapshot, {
    selection: {
      serverCatalogId: "layout",
      serverGroupsCatalogId: null,
      channelGroupsCatalogId: null,
      iconCatalogIds: [],
    },
    includeReferencedIcons: true,
  });
  assert.deepEqual(selected?.icons?.map(icon => icon.id), ["7", "9"]);
});

function document(): Record<string, unknown> {
  return {
    type: serverSnapshotType,
    schemaVersion: serverSnapshotSchemaVersion,
    meta: { createdAt: "2026-12-05T00:00:00.000Z" },
    futureExtension: { preserved: true },
    catalog: [{
      id: "default",
      server: { name: "Fixture" },
      channels: [{
        name: "Lobby",
        channels: [{ name: "Nested", permissions: [{ id: "i_channel_needed_join_power", value: 10 }] }],
      }],
      serverGroups: [{
        name: "Members",
        permissions: [{
          id: "b_channel_join_permanent",
          value: 1,
          negate: false,
          negated: false,
          grant: 5,
          skip: false,
        }],
        members: [{ uid: "fixture-uid", nickname: "Fixture" }],
      }],
      channelGroups: [{ name: "Channel Members", permissions: [] }],
      icons: [{ id: "icon-1", data: Buffer.from("icon-data").toString("base64") }],
    }],
  };
}

test("accepts the native client snapshot envelope and preserves extensions", () => {
  const result = loadServerSnapshot(JSON.stringify(document()));
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.document.catalog[0]?.id, "default");
  assert.deepEqual(result.document.catalog[0]?.futureExtension, undefined);
  assert.deepEqual((result.document as unknown as Record<string, unknown>).futureExtension, { preserved: true });
});

test("rejects TeamSpeak server-side snapshot text", () => {
  assert.deepEqual(loadServerSnapshot("version=1\ncatalog=fixture"), {
    success: false,
    document: null,
    errors: ["Server-side snapshot files are not supported. Please use a client snapshot file."],
  });
});

test("reports malformed JSON with the native error category", () => {
  const result = loadServerSnapshot("{");
  assert.equal(result.success, false);
  assert.match(result.errors[0] ?? "", /^Invalid JSON:/);
});

test("validates the top-level type, schema version, metadata and catalog", () => {
  assert.deepEqual(validateServerSnapshot(null), ["Snapshot must be an object"]);
  assert.deepEqual(validateServerSnapshot({}), [
    'Invalid snapshot type. Expected "teamspeak.server.snapshot"',
    "Missing or invalid schemaVersion",
    "Missing or invalid meta object",
    "Missing or invalid catalog array",
  ]);
  assert.deepEqual(validateServerSnapshot({
    type: serverSnapshotType,
    schemaVersion: "",
    meta: { createdAt: "" },
    catalog: [],
  }), [
    "Missing or invalid schemaVersion",
    "Missing or invalid meta.createdAt",
    "Catalog array must contain at least one entry",
  ]);
});

test("validates nested channels, groups and permissions with native paths", () => {
  const input = document();
  const catalog = input.catalog as Record<string, unknown>[];
  catalog[0]!.channels = [{
    name: "",
    channels: [{ permissions: [{}] }],
    permissions: [{ id: "permission", value: "1" }],
  }];
  catalog[0]!.serverGroups = [{ name: "", permissions: "invalid" }];
  assert.deepEqual(validateServerSnapshot(input), [
    "Catalog entry 0.channels[0] missing or invalid name",
    "Catalog entry 0.channels[0].channels[0] missing or invalid name",
    "Catalog entry 0.channels[0].channels[0].permissions[0] missing or invalid id",
    "Catalog entry 0.channels[0].channels[0].permissions[0] missing or invalid value",
    "Catalog entry 0.channels[0].permissions[0] missing or invalid value",
    "Catalog entry 0 serverGroups[0] missing or invalid name",
    "Catalog entry 0 serverGroups[0].permissions must be an array",
  ]);
});

test("accepts a native snapshot when catalog extensions and server details are absent", () => {
  assert.deepEqual(validateServerSnapshot({
    type: serverSnapshotType,
    schemaVersion: "0.0.1",
    meta: { createdAt: "fixture" },
    catalog: [{ id: "default" }],
  }), []);
});

test("implements the native variable extraction and replacement order", () => {
  const variables = { ServerName: "Alpha", Short: "Al" };
  assert.equal(
    extractSnapshotVariables("Alpha Hall and Al", variables),
    "${ServerName} Hall and ${Short}",
  );
  assert.equal(
    replaceSnapshotVariables("${ServerName} Hall and ${Missing}", variables),
    "Alpha Hall and ${Missing}",
  );
});

test("counts nested snapshot channels and server-group members", () => {
  const channels = [{
    name: "Lobby",
    channels: [{ name: "Nested", channels: [{ name: "Deep" }] }],
  }];
  assert.equal(countSnapshotChannels(channels), 3);
  assert.equal(countServerGroupMembers([
    { name: "Members", permissions: [], members: [{ uid: "a" }, { uid: "b" }] },
    { name: "Guests", permissions: [] },
  ]), 2);
});

test("maps imported icon permissions recursively and drops missing custom icons", () => {
  const mapped = replaceSnapshotChannelIconIds([
    {
      name: "Lobby",
      permissions: [
        { id: "i_icon_id", value: 1000 },
        { id: "i_icon_id", value: 3001 },
        { id: "i_icon_id", value: 3002 },
        { id: "i_channel_needed_join_power", value: 5 },
      ],
      channels: [{ name: "Nested", permissions: [{ id: "i_icon_id", value: 3001 }] }],
    },
  ], new Map([["3001", 5001]]));
  assert.deepEqual(mapped[0]?.permissions, [
    { id: "i_icon_id", value: 1000 },
    { id: "i_icon_id", value: 5001 },
    { id: "i_channel_needed_join_power", value: 5 },
  ]);
  assert.deepEqual(mapped[0]?.channels?.[0]?.permissions, [{ id: "i_icon_id", value: 5001 }]);
  assert.equal(unsignedSnapshotIconId(-1), 0xffff_ffff);
  assert.deepEqual(replaceSnapshotIconIds([], new Map()), []);
});

test("resolves snapshot conflicts using the three native policies", () => {
  const existing = new Set(["Lobby", "OLD Lobby"]);
  assert.deepEqual(resolveSnapshotNameConflict("Lobby Room", existing, "skip"), {
    action: "create",
    name: "Lobby Room",
  });
  assert.deepEqual(resolveSnapshotNameConflict("Lobby", existing, "skip"), { action: "skip" });
  assert.deepEqual(resolveSnapshotNameConflict("Lobby", existing, "rename_new"), {
    action: "create",
    name: "Lobby (1)",
  });
  assert.deepEqual(resolveSnapshotNameConflict("Lobby", existing, "rename_existing"), {
    action: "renameExisting",
    existingName: "Lobby",
    newName: "OLD Lobby (2)",
  });
});

test("uses the native negate field while accepting the legacy negated field", () => {
  const input = document();
  const catalog = input.catalog as Record<string, unknown>[];
  catalog[0]!.serverGroups = [{
    name: "Members",
    permissions: [
      { id: "b_channel_join_permanent", value: 1, negate: true, grant: 8, skip: true },
      { id: "b_channel_join_temporary", value: 1, negated: true },
    ],
  }];
  assert.deepEqual(validateServerSnapshot(input), []);

  catalog[0]!.serverGroups = [{
    name: "Members",
    permissions: [{ id: "b_channel_join_permanent", value: 1, grant: "8" }],
  }];
  assert.deepEqual(validateServerSnapshot(input), [
    "Catalog entry 0 serverGroups[0].permissions[0] missing or invalid grant",
  ]);
});

test("matches the native rename conflict limits", () => {
  const existing = new Set(["Lobby"]);
  for (let suffix = 1; suffix <= 150; suffix += 1) existing.add(`Lobby (${suffix})`);
  assert.deepEqual(resolveSnapshotNameConflict("Lobby", existing, "rename_new"), {
    action: "create",
    name: "Lobby (151)",
  });

  for (let suffix = 1; suffix <= 100; suffix += 1) {
    existing.add(suffix === 1 ? "OLD Lobby" : `OLD Lobby (${suffix})`);
  }
  assert.deepEqual(resolveSnapshotNameConflict("Lobby", existing, "rename_existing"), {
    action: "skip",
  });
});

test("enforces bounded snapshot structure and decoded icon size", () => {
  const base = () => document();

  const tooManyCatalogEntries = base();
  tooManyCatalogEntries.catalog = Array.from(
    { length: serverSnapshotLimits.maxCatalogEntries + 1 },
    (_, index) => ({ id: `entry-${index}` }),
  );
  assert.match(
    validateServerSnapshot(tooManyCatalogEntries).join("\n"),
    /catalog exceeds the 64-entry limit/,
  );

  let deepChannel: Record<string, unknown> = { name: "Leaf" };
  for (let depth = 0; depth < serverSnapshotLimits.maxChannelDepth; depth += 1) {
    deepChannel = { name: `Level ${depth}`, channels: [deepChannel] };
  }
  const deep = base();
  (deep.catalog as Record<string, unknown>[])[0]!.channels = [deepChannel];
  assert.match(
    validateServerSnapshot(deep).join("\n"),
    /channel nesting exceeds the 64-level limit/,
  );

  const tooManyChannels = base();
  (tooManyChannels.catalog as Record<string, unknown>[])[0]!.channels = Array.from(
    { length: serverSnapshotLimits.maxChannels + 1 },
    (_, index) => ({ name: `Channel ${index}` }),
  );
  assert.match(
    validateServerSnapshot(tooManyChannels).join("\n"),
    /channels exceed the 4096-entry limit/,
  );

  const tooManyGroups = base();
  (tooManyGroups.catalog as Record<string, unknown>[])[0]!.serverGroups = Array.from(
    { length: serverSnapshotLimits.maxGroups + 1 },
    (_, index) => ({ name: `Group ${index}`, permissions: [] }),
  );
  assert.match(
    validateServerSnapshot(tooManyGroups).join("\n"),
    /groups exceed the 2048-entry limit/,
  );

  const tooManyPermissions = base();
  (tooManyPermissions.catalog as Record<string, unknown>[])[0]!.channels = [{
    name: "Lobby",
    permissions: Array.from(
      { length: serverSnapshotLimits.maxPermissionEntries + 1 },
      (_, index) => ({ id: `b_fixture_${index}`, value: 1 }),
    ),
  }];
  assert.match(
    validateServerSnapshot(tooManyPermissions).join("\n"),
    /permissions exceed the 32768-entry limit/,
  );

  const tooManyMembers = base();
  (tooManyMembers.catalog as Record<string, unknown>[])[0]!.serverGroups = [{
    name: "Members",
    permissions: [],
    members: Array.from(
      { length: serverSnapshotLimits.maxServerGroupMembers + 1 },
      (_, index) => ({ uid: `uid-${index}` }),
    ),
  }];
  assert.match(
    validateServerSnapshot(tooManyMembers).join("\n"),
    /server-group members exceed the 16384-entry limit/,
  );

  const tooManyIcons = base();
  (tooManyIcons.catalog as Record<string, unknown>[])[0]!.icons = Array.from(
    { length: serverSnapshotLimits.maxIcons + 1 },
    (_, index) => ({ id: `icon-${index}`, data: "AA==" }),
  );
  assert.match(
    validateServerSnapshot(tooManyIcons).join("\n"),
    /icons exceed the 64-entry limit/,
  );

  const oversizedIcons = base();
  (oversizedIcons.catalog as Record<string, unknown>[])[0]!.icons = [{
    id: "icon-large",
    data: Buffer.alloc(serverSnapshotLimits.maxIconBytes + 1).toString("base64"),
  }];
  assert.match(
    validateServerSnapshot(oversizedIcons).join("\n"),
    /icons exceed the 8388608-byte decoded limit/,
  );

  const oversizedDocument = '{"padding":"' +
    "a".repeat(serverSnapshotLimits.maxDocumentBytes) + '"}';
  assert.deepEqual(loadServerSnapshot(oversizedDocument), {
    success: false,
    document: null,
    errors: ["Snapshot exceeds the 16777216-byte document limit"],
  });
});

test("creates the native server export shape with storage and SFU fields", async () => {
  const client = liveClient(() => [{
    virtualserver_name: "Fixture",
    virtualserver_welcomemessage: "",
    virtualserver_weblist_enabled: "0",
    virtualserver_sfu_endpoint: "turn:voice.example.test",
    virtualserver_maxclients: "32",
    virtualserver_download_quota: "0",
    virtualserver_storage_quota: "64",
    virtualserver_log_client: "0",
    virtualserver_log_server: "1",
  }]);
  const result = await createServerSnapshotLive(liveContext(client), {
    createdBy: "qa",
    includeServerSettings: true,
    includeChannels: false,
    includeServerGroups: false,
    includeServerGroupMembers: false,
    includeChannelGroups: false,
    includeIcons: false,
  });

  assert.equal(result.document.catalog[0]?.description, serverSnapshotDefaultCatalogDescription);
  assert.deepEqual(result.document.catalog[0]?.server, {
    name: "Fixture",
    sfuEndpoint: "turn:voice.example.test",
    maxUsers: 32,
    storageQuota: 64,
    logServer: true,
  });
});

test("distinguishes an intentional snapshot cancellation from a disconnect", async () => {
  let active = true;
  const client = liveClient(() => {
    active = false;
    return [{ virtualserver_name: "Fixture" }];
  });
  const context: ServerSnapshotLiveContext = {
    client,
    fileTransferHost: "127.0.0.1",
    active: () => active,
    cancelRequested: () => true,
  };

  await assert.rejects(
    createServerSnapshotLive(context, {
      createdBy: "qa",
      includeServerSettings: true,
      includeChannels: true,
      includeServerGroups: false,
      includeServerGroupMembers: false,
      includeChannelGroups: false,
      includeIcons: false,
    }),
    ServerSnapshotCancelledError,
  );
});

test("creates channel permissions with the native negate field", async () => {
  const client = liveClient((command) => {
    if (command.startsWith("serverinfo")) return [{ virtualserver_version: "3.13.9" }];
    if (command.startsWith("channellist")) {
      return [{
        cid: "1",
        pid: "0",
        channel_name: "Lobby",
        channel_order: "0",
        channel_flag_permanent: "1",
        channel_description: "",
      }];
    }
    if (command.startsWith("channelpermlist")) {
      return [{
        permsid: "b_channel_join_permanent",
        permvalue: "1",
        permnegated: "1",
        permskip: "1",
      }];
    }
    return [];
  });
  const result = await createServerSnapshotLive(liveContext(client), {
    createdBy: "qa",
    includeServerSettings: false,
    includeChannels: true,
    includeServerGroups: false,
    includeServerGroupMembers: false,
    includeChannelGroups: false,
    includeIcons: false,
  });

  assert.deepEqual(result.document.catalog[0]?.channels?.[0]?.permissions, [{
    id: "b_channel_join_permanent",
    value: 1,
    negate: true,
    skip: true,
  }]);
});

test("applies SFU endpoints before probing unrelated server permissions", async () => {
  const commands: string[] = [];
  const client = liveClient((command) => {
    if (command.startsWith("permget")) throw new Error("SFU endpoint must not probe permissions");
    if (command.startsWith("serverinfo")) return [{ virtualserver_version: "3.13.9" }];
    if (command.startsWith("channellist")) return [];
    if (command.startsWith("ftgetfilelist")) return [];
    return [];
  }, command => commands.push(command));
  const snapshot: ServerSnapshotDocument = {
    type: serverSnapshotType,
    schemaVersion: serverSnapshotSchemaVersion,
    meta: { createdAt: "2026-12-06T00:00:00.000Z" },
    catalog: [{
      id: "default",
      server: { sfuEndpoint: "turn:${Region}.example.test" },
    }],
  };

  const result = await applyServerSnapshotLive(
    liveContext(client),
    snapshot,
    "skip",
    { Region: "cn" },
  );
  assert.equal(result.success, true);
  const edit = commands.find(command => command.startsWith("serveredit"));
  assert.match(edit ?? "", /virtualserver_sfu_endpoint=turn:cn\.example\.test/);
});

test("writes negate and skip flags for every permission scope and ignores grant", async () => {
  const commands: string[] = [];
  const client = liveClient((command) => {
    if (command.startsWith("serverinfo")) return [{ virtualserver_version: "3.13.9" }];
    if (command.startsWith("channellist")) return [];
    if (command.startsWith("ftgetfilelist")) return [];
    if (command.startsWith("servergrouplist")) return [];
    if (command.startsWith("channelgrouplist")) return [];
    if (command.startsWith("channelcreate")) return [{ cid: "101" }];
    if (command.startsWith("servergroupadd ")) return [{ sgid: "201" }];
    if (command.startsWith("channelgroupadd ")) return [{ cgid: "301" }];
    return [];
  }, command => commands.push(command));

  const snapshot: Record<string, unknown> = {
    type: serverSnapshotType,
    schemaVersion: serverSnapshotSchemaVersion,
    meta: { createdAt: "2026-12-06T00:00:00.000Z" },
    catalog: [{
      id: "default",
      channels: [{
        name: "Lobby",
        permissions: [
          {
            id: "b_channel_join_permanent",
            value: 1,
            negate: true,
            grant: 30,
            skip: true,
          },
          { id: "i_group_auto_update_max_value", value: 99 },
        ],
      }],
      serverGroups: [{
        name: "Members",
        permissions: [
          { id: "b_channel_join_temporary", value: 1, negated: true, skip: false },
          { id: "i_group_auto_update_max_value", value: 99 },
        ],
      }],
      channelGroups: [{
        name: "Channel Members",
        permissions: [
          { id: "b_channel_join_permanent", value: 1, negate: false, skip: true },
        ],
      }],
    }],
  };

  const result = await applyServerSnapshotLive(
    liveContext(client),
    snapshot as unknown as ServerSnapshotDocument,
    "skip",
    undefined,
  );
  assert.equal(result.success, true);
  const channelPermission = commands.find(command => command.startsWith("channeladdperm"));
  const serverGroupPermission = commands.find(command => command.startsWith("servergroupaddperm"));
  const channelGroupPermission = commands.find(command => command.startsWith("channelgroupaddperm"));
  assert.match(channelPermission ?? "", /permnegated=1/);
  assert.match(channelPermission ?? "", /permskip=1/);
  assert.match(serverGroupPermission ?? "", /permnegated=1/);
  assert.match(serverGroupPermission ?? "", /permskip=0/);
  assert.match(channelGroupPermission ?? "", /permnegated=0/);
  assert.match(channelGroupPermission ?? "", /permskip=1/);
  assert.doesNotMatch(commands.join("\n"), /i_group_auto_update_max_value/);
  assert.doesNotMatch(commands.join("\n"), /\bgrant=/);
});

test("reports granular snapshot capabilities and preserves legacy flags", async () => {
  const values: Row[] = [
    ["b_virtualserver_servergroup_list", "1"],
    ["b_virtualserver_channelgroup_list", "0"],
    ["b_channel_create_permanent", "1"],
    ["b_virtualserver_servergroup_create", "1"],
    ["b_virtualserver_channelgroup_create", "1"],
    ["b_icon_manage", "1"],
    ["i_group_member_add_power", "75"],
    ["i_max_icon_filesize", "2097152"],
    ["b_virtualserver_modify_name", "1"],
  ].map(([permsid, permvalue]) => ({ permsid: permsid!, permvalue: permvalue! }));
  const capabilities = await serverSnapshotCapabilities(liveClient(() => values));
  assert.deepEqual(capabilities, {
    create: true,
    deploy: true,
    revert: true,
    createServerSettings: true,
    createChannels: true,
    createServerGroups: true,
    createChannelGroups: true,
    manageIcons: true,
    assignServerGroupMembers: true,
    maxIconBytes: 2 * 1024 * 1024,
    maxDocumentBytes: serverSnapshotLimits.maxDocumentBytes,
  });
});

test("honors a server-advertised zero icon size limit", async () => {
  const capabilities = await serverSnapshotCapabilities(liveClient(() => [{
    permsid: "i_max_icon_filesize",
    permvalue: "0",
  }]));

  assert.equal(capabilities.maxIconBytes, 0);
  assert.equal(capabilities.maxDocumentBytes, serverSnapshotLimits.maxDocumentBytes);
});
