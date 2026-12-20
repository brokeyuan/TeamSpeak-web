import assert from "node:assert/strict";
import test from "node:test";
import { CommandTimeoutError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import {
  attachNeededPermissions,
  neededPermissionConnection,
} from "./needed-permissions.js";
import type {
  ChannelEntry,
  ClientEntry,
  WorkspaceBanMemberResult,
  WorkspaceMemberPermissions,
  WorkspacePermissions,
} from "./protocol.js";
import { BanOutcomeUnknownError } from "./server-bans.js";
import { attachVoiceRows } from "./voice-rows.js";
import {
  executeWorkspaceAction,
  readChannelNeededJoinPower,
  readChannelPermissionRows,
  readWhisperGroups,
  workspacePermissions,
  type WorkspacePermissionContext,
} from "./workspace.js";

function permissionRows(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    b_channel_create_child: "1",
    b_channel_create_temporary: "1",
    b_channel_create_permanent: "1",
    b_channel_create_semi_permanent: "1",
    b_channel_create_with_sortorder: "1",
    b_channel_create_with_password: "1",
    b_channel_create_modify_with_force_password: "0",
    b_channel_delete_permanent: "1",
    b_channel_delete_flag_force: "0",
    b_virtualserver_channel_permission_list: "1",
    b_channel_modify_name: "1",
    b_channel_modify_topic: "1",
    b_channel_modify_description: "1",
    b_channel_modify_password: "1",
    b_channel_modify_banner: "1",
    b_channel_modify_codec: "1",
    b_channel_modify_codec_quality: "1",
    b_channel_modify_maxclients: "1",
    b_channel_modify_maxfamilyclients: "1",
    b_channel_modify_needed_talk_power: "1",
    b_channel_modify_make_codec_encrypted: "1",
    b_channel_modify_temp_delete_delay: "1",
    b_channel_modify_make_default: "1",
    b_channel_modify_make_permanent: "1",
    b_channel_modify_make_semi_permanent: "1",
    b_channel_modify_make_temporary: "1",
    b_channel_modify_ft_quotas: "1",
    b_icon_manage: "1",
    i_channel_create_modify_with_codec_maxquality: "10",
    b_channel_create_modify_with_codec_speex8: "1",
    b_channel_create_modify_with_codec_speex16: "1",
    b_channel_create_modify_with_codec_speex32: "1",
    b_channel_create_modify_with_codec_celtmono48: "1",
    b_channel_create_modify_with_codec_opusvoice: "1",
    b_channel_create_modify_with_codec_opusmusic: "1",
    i_channel_modify_power: "50",
    i_channel_delete_power: "50",
    i_channel_needed_modify_power: "20",
    i_channel_needed_delete_power: "20",
    i_ft_file_browse_power: "25",
    i_ft_needed_file_browse_power: "10",
    b_channel_join_ignore_password: "0",
    b_client_set_flag_talker: "0",
    ...overrides,
  };
  return Object.entries(values).map(([permsid, permvalue]) => ({ permsid, permvalue }));
}

function seedPermissionCache(client: Client, overrides: Record<string, string> = {}) {
  const rows = permissionRows(overrides);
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
  return cache;
}

function fixture(
  overrides: Record<string, string> = {},
  commandFailure?: (command: string) => Error | undefined,
) {
  const issued: string[] = [];
  const queries: string[] = [];
  const client = {
    handler: { onPacket: null },
    status: 2,
    clientID: () => 7,
    async sendCommandNoWait() {},
    async execCommandWithResponse(command: string) {
      queries.push(command);
      if (command.startsWith("permoverview ")) return [{ permvalue: "0" }];
      if (command.startsWith("clientlist ")) return [];
      if (command.startsWith("channelpermlist ")) return [];
      throw new Error(`Unexpected lookup: ${command}`);
    },
    async execCommand(command: string) {
      issued.push(command);
      const failure = commandFailure?.(command);
      if (failure) throw failure;
    },
  } as unknown as Client;
  seedPermissionCache(client, overrides);
  return { client, issued, queries };
}

function channel(id: string, parentID: string, extra: Partial<ChannelEntry> = {}): ChannelEntry {
  return { id, parentID, name: `Channel ${id}`, ...extra };
}

const validMemberUid = "ABCDEFGHIJKLMNOPQRSTUVWX1234";

function memberEntry(id: number, extra: Partial<ClientEntry> = {}): ClientEntry {
  return {
    id,
    nickname: `Member ${id}`,
    cid: "1",
    uid: validMemberUid,
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
    permissionHints: "255",
    ...extra,
  };
}

function memberPermissions(
  overrides: Partial<WorkspaceMemberPermissions> = {},
): WorkspaceMemberPermissions {
  return {
    canBeKickedFromServer: false,
    canBeKickedFromChannel: false,
    canBeBanned: true,
    canBeMoved: false,
    canReceiveTextMessages: false,
    canBePoked: false,
    canBeWhispered: false,
    canBeComplained: false,
    canJoinChannel: true,
    canCreateBanIdentities: false,
    canGrantTalkPower: false,
    ...overrides,
  };
}

function banPermissions(
  canCreateBanIdentities: boolean,
  maxBanDuration = 60,
): WorkspacePermissions {
  return {
    available: true,
    actions: ["banMember"],
    maxBanDuration,
    member: memberPermissions({ canCreateBanIdentities }),
  };
}

function banActionResult(
  result: Awaited<ReturnType<typeof executeWorkspaceAction>>,
): WorkspaceBanMemberResult {
  assert.ok(result && "baseSucceeded" in result);
  return result;
}

function context(
  channels: ChannelEntry[],
  clients: WorkspacePermissionContext["clients"] = [],
  extra: Partial<WorkspacePermissionContext> = {},
): WorkspacePermissionContext {
  return {
    channels: new Map(channels.map(item => [item.id, item])),
    clients,
    ...extra,
  };
}

function groupMenuFixture() {
  const state = fixture({
    i_group_member_add_power: "100",
    i_group_member_remove_power: "100",
  });
  state.client.execCommandWithResponse = async (command: string) => {
    state.queries.push(command);
    if (command === "servergrouplist") {
      return [
        {
          sgid: "90",
          name: "Nine quintillion",
          type: "1",
          sortid: "9000000000000000000",
          n_member_addp: "10",
          n_member_removep: "10",
          icon_url: "javascript:alert(1)",
        },
        {
          sgid: "2",
          name: "Ten quintillion",
          type: "1",
          sortid: "10000000000000000000",
          n_member_addp: "10",
          n_member_removep: "10",
          icon_url: "data:image/svg+xml,unsafe",
        },
        {
          sgid: "10",
          name: "Same sort, lower id",
          type: "1",
          sortid: "9000000000000000000",
          n_member_addp: "10",
          n_member_removep: "10",
          icon_url: "https://cdn.example.test/server-10.svg",
        },
      ];
    }
    if (command === "channelgrouplist") {
      return [
        {
          cgid: "80",
          name: "High sort",
          type: "1",
          sortid: "8000000000000000000",
          n_member_addp: "10",
          n_member_removep: "10",
          icon_url: "//evil.example.test/channel-80.svg",
        },
        {
          cgid: "3",
          name: "Highest sort",
          type: "1",
          sortid: "9000000000000000000",
          n_member_addp: "10",
          n_member_removep: "10",
          icon_url: "javascript:alert(2)",
        },
        {
          cgid: "11",
          name: "Same channel sort, lower id",
          type: "1",
          sortid: "8000000000000000000",
          n_member_addp: "10",
          n_member_removep: "10",
          icon_url: "/icons/channel-11.svg",
        },
        {
          cgid: "98",
          name: "Default channel group",
          type: "1",
          sortid: "9800000000000000000",
          n_member_addp: "10",
          n_member_removep: "10",
          icon_url: "/icons/channel-98.svg",
        },
      ];
    }
    if (command.startsWith("servergroupsbyclientid ")) return [];
    if (command === "serverinfo") {
      return [{
        virtualserver_default_server_group: "99",
        virtualserver_default_channel_group: "98",
      }];
    }
    throw new Error(`Unexpected lookup: ${command}`);
  };
  return state;
}

test("server and channel group menus use native BigInt sortId and id ordering", async () => {
  const { client } = groupMenuFixture();
  const member: ClientEntry = {
    id: 7,
    dbId: "8",
    cid: "1",
    nickname: "Target",
    uid: "target-uid",
    channelGroupId: "11",
    channelGroupInheritedChannelId: "1",
    permissionHints: "255",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
  const live = context([channel("1", "0")], [member]);

  const report = await workspacePermissions(
    client,
    live.channels?.get("1"),
    member,
    "1",
    live,
    { kind: "member", id: 7 },
  );

  assert.deepEqual(report.groups?.server.map(group => group.id), ["10", "90", "2"]);
  assert.deepEqual(report.groups?.channel.map(group => group.id), ["11", "80", "3"]);
});

test("group menus expose only safely filtered native icon URLs", async () => {
  const { client } = groupMenuFixture();
  const member: ClientEntry = {
    id: 7,
    dbId: "8",
    cid: "1",
    nickname: "Target",
    uid: "target-uid",
    channelGroupId: "11",
    channelGroupInheritedChannelId: "2",
    permissionHints: "255",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };

  const report = await workspacePermissions(
    client,
    channel("1", "0"),
    member,
    "1",
    context([channel("1", "0"), channel("2", "0")], [member]),
    { kind: "member", id: 7 },
  );
  const server = new Map(report.groups?.server.map(group => [group.id, group]));
  const channelGroups = new Map(report.groups?.channel.map(group => [group.id, group]));

  assert.equal(server.get("10")?.iconUrl, "https://cdn.example.test/server-10.svg");
  assert.equal("iconUrl" in (server.get("90") ?? {}), false);
  assert.equal("iconUrl" in (server.get("2") ?? {}), false);
  assert.equal(channelGroups.get("11")?.iconUrl, "/icons/channel-11.svg");
  assert.equal("iconUrl" in (channelGroups.get("80") ?? {}), false);
  assert.equal("iconUrl" in (channelGroups.get("3") ?? {}), false);
});

test("channel groups mark the resolved current group selected and visually disabled", async () => {
  for (const inheritedChannelId of ["1", "2", undefined]) {
    const { client } = groupMenuFixture();
    const member: ClientEntry = {
      id: 7,
      dbId: "8",
      cid: "1",
      nickname: "Target",
      uid: "target-uid",
      channelGroupId: "11",
      ...(inheritedChannelId === undefined ? {} : { channelGroupInheritedChannelId: inheritedChannelId }),
      permissionHints: "255",
      type: 0,
      serverGroups: [],
      isSelf: false,
      talking: false,
    };

    const report = await workspacePermissions(
      client,
      channel("1", "0"),
      member,
      "1",
      context([channel("1", "0"), channel("2", "0")], [member]),
      { kind: "member", id: 7 },
    );
    const current = report.groups?.channel.find(group => group.id === "11");

    assert.equal(current?.selected, true);
    assert.equal(current?.visuallyDisabled, true);
    if (inheritedChannelId === undefined) {
      assert.equal("inheritedChannelId" in (current ?? {}), false);
    } else {
      assert.equal(current?.inheritedChannelId, inheritedChannelId);
    }
    for (const group of report.groups?.channel ?? []) {
      if (group.id === "11") continue;
      assert.equal(group.selected, false);
      assert.equal("visuallyDisabled" in group, false);
    }
    assert.equal(report.groups?.canResetChannelGroup, true);
  }
});

test("own description requires the self permission and supports escaped text and clearing", async () => {
  const { client, issued } = fixture({ b_client_modify_own_description: "1" });
  const self = memberEntry(7, { isSelf: true });
  const permissions = await workspacePermissions(client, undefined, self, "1");
  assert.ok(permissions.actions.includes("editClientDescription"));
  const target = { kind: "member", id: self.id, uid: self.uid } as const;
  for (const value of ["个人 简介|一\n二", "a".repeat(200), ""]) {
    await executeWorkspaceAction(client, {
      type: "itemAction", requestId: 1, target, action: "editClientDescription", value,
    }, "1", self, permissions);
  }
  assert.deepEqual(issued, [
    "clientedit clid=7 client_description=个人\\s简介\\p一\\n二",
    "clientedit clid=7 client_description=" + "a".repeat(200),
    "clientedit clid=7 client_description=",
  ]);
});

test("own description refuses stale identities, other clients, missing permission and invalid text", async () => {
  const { client, issued } = fixture({ b_client_modify_own_description: "1" });
  const self = memberEntry(7, { isSelf: true });
  const other = memberEntry(8);
  const permissions = await workspacePermissions(client, undefined, self, "1");
  const denied = await workspacePermissions(fixture().client, undefined, self, "1");
  assert.ok(!denied.actions.includes("editClientDescription"));
  assert.ok(!(await workspacePermissions(client, undefined, other, "1")).actions.includes("editClientDescription"));
  const request = {
    type: "itemAction", requestId: 1, action: "editClientDescription",
    target: { kind: "member", id: self.id, uid: self.uid }, value: "description",
  } as const;
  await assert.rejects(executeWorkspaceAction(client, request, "1", self, denied));
  await assert.rejects(executeWorkspaceAction(client, request, "1", other, permissions));
  for (const target of [
    { ...request.target, uid: "old-uid" }, { ...request.target, id: 8 }, { ...request.target, uid: "" },
  ]) {
    await assert.rejects(executeWorkspaceAction(client, { ...request, target }, "1", self, permissions));
  }
  for (const value of [undefined, "a".repeat(201), "\0"]) {
    await assert.rejects(executeWorkspaceAction(client, { ...request, value }, "1", self, permissions));
  }
  assert.deepEqual(issued, []);
});

test("Channel Commander writes both states through the current client connection", async () => {
  const { client, issued } = fixture();
  const self = {
    id: 42,
    uid: "self-uid",
    nickname: "Self",
    type: 0,
    isSelf: true,
    cid: "1",
    serverGroups: [],
    talking: false,
  } as ClientEntry;
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["toggleChannelCommander"],
    clientPermissionScopes: [],
  };

  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 101,
    target: { kind: "member", id: 42, uid: "self-uid" },
    action: "toggleChannelCommander",
    value: "1",
  }, "1", self, permissions);
  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 102,
    target: { kind: "member", id: 42, uid: "self-uid" },
    action: "toggleChannelCommander",
    value: "0",
  }, "1", self, permissions);

  assert.deepEqual(issued, [
    "clientupdate client_is_channel_commander=1",
    "clientupdate client_is_channel_commander=0",
  ]);
});

test("Channel Commander refuses another client and invalid values", async () => {
  const { client, issued } = fixture();
  const other = {
    id: 7,
    uid: "other-uid",
    nickname: "Other",
    type: 0,
    isSelf: false,
    cid: "1",
    serverGroups: [],
    talking: false,
  } as ClientEntry;
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["toggleChannelCommander"],
    clientPermissionScopes: [],
  };

  await assert.rejects(
    executeWorkspaceAction(client, {
      type: "itemAction",
      requestId: 103,
      target: { kind: "member", id: 7, uid: "other-uid" },
      action: "toggleChannelCommander",
      value: "1",
    }, "1", other, permissions),
    /only be changed for the current client/,
  );
  await assert.rejects(
    executeWorkspaceAction(client, {
      type: "itemAction",
      requestId: 104,
      target: { kind: "member", id: 42, uid: "self-uid" },
      action: "toggleChannelCommander",
      value: "yes",
    }, "1", { ...other, id: 42, uid: "self-uid", isSelf: true }, permissions),
    /Invalid Channel Commander state/,
  );
  assert.deepEqual(issued, []);
});

test("whisper groups follow the native TS6 group-row contract", async () => {
  const client = {
    async execCommandWithResponse(command: string) {
      if (command === "servergrouplist") {
        return [
          {
            sgid: "9",
            name: "Zeta",
            type: "1",
            sortid: "99",
            iconid: "10",
            namemode: "2",
            icon_url: "https://cdn.example.test/group-9.svg",
          },
          { sgid: "2", name: "Guest", type: "0", sortid: "0" },
          { sgid: "3", name: "Query", type: "2", sortid: "1" },
          { sgid: "7", name: "Alpha", type: "3", sortid: "1" },
        ];
      }
      if (command === "channelgrouplist") {
        return [
          { cgid: "8", name: "Operators", type: "1", sortid: "50", iconUrl: "/icons/group-8.svg" },
          { cgid: "4", name: "Channel Guest", type: "0", sortid: "0" },
        ];
      }
      throw new Error(`Unexpected lookup: ${command}`);
    },
  } as unknown as Client;

  const groups = await readWhisperGroups(client);

  assert.deepEqual(groups.server, [
    { id: "7", name: "Alpha", kind: "server", type: 3, sortId: "1" },
    {
      id: "9",
      name: "Zeta",
      kind: "server",
      type: 1,
      iconId: 10,
      sortId: "99",
      nameMode: 2,
      iconUrl: "https://cdn.example.test/group-9.svg",
      icon_url: "https://cdn.example.test/group-9.svg",
    },
  ]);
  assert.deepEqual(groups.channel, [
    {
      id: "8",
      name: "Operators",
      kind: "channel",
      type: 1,
      sortId: "50",
      iconUrl: "/icons/group-8.svg",
      icon_url: "/icons/group-8.svg",
    },
  ]);
});

test("whisper groups do not synthesize icon URLs or accept unsafe explicit URLs", async () => {
  const client = {
    async execCommandWithResponse(command: string) {
      if (command === "servergrouplist") {
        return [
          { sgid: "5", name: "Icon id only", type: "1", iconid: "44" },
          { sgid: "6", name: "Unsafe URL", type: "1", icon_url: "javascript:alert(1)" },
        ];
      }
      if (command === "channelgrouplist") return [];
      throw new Error(`Unexpected lookup: ${command}`);
    },
  } as unknown as Client;

  const groups = await readWhisperGroups(client);

  assert.deepEqual(groups.server, [
    { id: "5", name: "Icon id only", kind: "server", type: 1, iconId: 44 },
    { id: "6", name: "Unsafe URL", kind: "server", type: 1 },
  ]);
  assert.equal("iconUrl" in groups.server[0], false);
  assert.equal("icon_url" in groups.server[0], false);
});

test("whisper group rows use the same native BigInt ordering", async () => {
  const client = {
    async execCommandWithResponse(command: string) {
      if (command === "servergrouplist") {
        return [
          { sgid: "30", name: "Thirty", type: "1", sortid: "3000000000000000000" },
          { sgid: "4", name: "Two then four", type: "1", sortid: "2000000000000000000" },
          { sgid: "2", name: "Two then two", type: "1", sortid: "2000000000000000000" },
        ];
      }
      if (command === "channelgrouplist") {
        return [
          { cgid: "70", name: "Seventy", type: "1", sortid: "7000000000000000000" },
          { cgid: "6", name: "Six", type: "1", sortid: "10000000000000000000" },
        ];
      }
      throw new Error(`Unexpected lookup: ${command}`);
    },
  } as unknown as Client;

  const groups = await readWhisperGroups(client);

  assert.deepEqual(groups.server.map(group => group.id), ["2", "4", "30"]);
  assert.deepEqual(groups.channel.map(group => group.id), ["70", "6"]);
});

test("channel permissions expose the native menu capabilities conservatively", async () => {
  const { client } = fixture();
  const live = context([
    channel("1", "0"),
    channel("2", "1", { permanent: true, isDefault: false }),
  ]);
  const report = await workspacePermissions(client, live.channels?.get("2"), undefined, "2", live);

  assert.equal(report.available, true);
  const { editing, ...channelCapabilities } = report.channel!;
  assert.deepEqual(channelCapabilities, {
    canBrowseFiles: true,
    canModify: true,
    canDelete: true,
    canOpenPermissions: true,
    canCreateChild: true,
    canInsertBelow: true,
    canCreatePassword: true,
    createPasswordRequired: false,
    canCreatePermanent: true,
    canCreateSemiPermanent: true,
    canCreateTemporary: true,
  });
  assert.equal(editing?.available, true);
  assert.ok(editing?.fields.includes("name"));
  assert.deepEqual(editing?.codecs, [0, 1, 2, 3, 4, 5]);
  assert.ok(report.actions.includes("createChannel"));
  assert.ok(report.actions.includes("editChannel"));
  assert.ok(report.actions.includes("renameChannel"));
  assert.ok(report.actions.includes("deleteChannel"));
});

test("an empty channel uses the native lifecycle delete permission", async () => {
  const { client } = fixture({
    i_channel_delete_power: "0",
    i_channel_needed_delete_power: "100",
  });
  const live = context([
    channel("1", "0"),
    channel("2", "1", { permanent: true, isDefault: false }),
  ]);
  const report = await workspacePermissions(client, live.channels?.get("2"), undefined, "2", live);

  assert.equal(report.channel?.canDelete, true);
  assert.ok(report.actions.includes("deleteChannel"));
});

test("default channels retain the native delete menu capability", async () => {
  const { client } = fixture();
  const live = context([
    channel("1", "0", { permanent: true, isDefault: true }),
  ]);

  const report = await workspacePermissions(client, live.channels?.get("1"), undefined, "1", live);

  assert.equal(report.channel?.canDelete, true);
  assert.ok(report.actions.includes("deleteChannel"));
});

test("delete capability requires force permission for a non-empty channel", async () => {
  const live = context([
    channel("1", "0"),
    channel("2", "1", { permanent: true, isDefault: false }),
    channel("3", "2"),
  ]);
  const withoutForce = await workspacePermissions(
    fixture().client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );
  assert.equal(withoutForce.channel?.canDelete, false);

  const withForce = await workspacePermissions(
    fixture({ b_channel_delete_flag_force: "1" }).client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );
  assert.equal(withForce.channel?.canDelete, true);
});

test("delete capability follows the native lifecycle permission mapping", async () => {
  const cases = [
    {
      channel: channel("2", "1"),
      permission: "b_channel_delete_temporary",
    },
    {
      channel: channel("2", "1", { semiPermanent: true }),
      permission: "b_channel_delete_semi_permanent",
    },
    {
      channel: channel("2", "1", { permanent: true }),
      permission: "b_channel_delete_permanent",
    },
  ] as const;

  for (const item of cases) {
    const { client } = fixture({
      b_channel_delete_temporary: "0",
      b_channel_delete_semi_permanent: "0",
      b_channel_delete_permanent: "0",
      [item.permission]: "1",
    });
    const live = context([channel("1", "0"), item.channel]);
    const report = await workspacePermissions(
      client,
      item.channel,
      undefined,
      item.channel.id,
      live,
    );

    assert.equal(report.channel?.canDelete, true);
  }
});

test("delete capability ignores another lifecycle deletion permission", async () => {
  const live = context([
    channel("1", "0"),
    channel("2", "1", { permanent: true }),
  ]);
  const report = await workspacePermissions(
    fixture({
      b_channel_delete_temporary: "1",
      b_channel_delete_semi_permanent: "1",
      b_channel_delete_permanent: "0",
    }).client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  assert.equal(report.channel?.canDelete, false);
});

test("native permission hints do not suppress the channel deletion menu gate", async () => {
  for (const permissionHints of ["0", "4", "8", "12", "-1"]) {
    const emptyLive = context([
      channel("1", "0"),
      channel("2", "1", { permanent: true, permissionHints }),
    ]);
    const empty = await workspacePermissions(
      fixture().client,
      emptyLive.channels?.get("2"),
      undefined,
      "2",
      emptyLive,
    );
    assert.equal(empty.channel?.canDelete, true);

    const occupiedLive = context([
      channel("1", "0"),
      channel("2", "1", { permanent: true, permissionHints }),
      channel("3", "2"),
    ]);
    const occupied = await workspacePermissions(
      fixture({ b_channel_delete_flag_force: "1" }).client,
      occupiedLive.channels?.get("2"),
      undefined,
      "2",
      occupiedLive,
    );
    assert.equal(occupied.channel?.canDelete, true);
  }
});

test("delete capability treats a direct child channel as occupied", async () => {
  const live = context([
    channel("1", "0"),
    channel("2", "1", { permanent: true, isDefault: false }),
    channel("3", "2"),
  ]);
  const report = await workspacePermissions(
    fixture().client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );
  assert.equal(report.channel?.canDelete, false);
});

test("delete capability treats a direct client as occupied", async () => {
  const live = context(
    [
      channel("1", "0"),
      channel("2", "1", { permanent: true, isDefault: false }),
    ],
    [{
      id: 4,
      dbId: "5",
      cid: "2",
      nickname: "Guest",
      uid: "guest-uid",
      type: 0,
      serverGroups: [],
      isSelf: false,
      talking: false,
    }],
  );
  const report = await workspacePermissions(
    fixture().client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );
  assert.equal(report.channel?.canDelete, false);
});

test("delete capability reconciles a missing cached member with the live client list", async () => {
  const { client } = fixture();
  client.execCommandWithResponse = async (command: string) => {
    if (command.startsWith("clientlist ")) {
      return [{ cid: "2", client_type: "0", clid: "4" }];
    }
    throw new Error(`Unexpected lookup: ${command}`);
  };
  const live = context([
    channel("1", "0"),
    channel("2", "1", { permanent: true, isDefault: false }),
  ]);
  const report = await workspacePermissions(client, live.channels?.get("2"), undefined, "2", live);

  assert.equal(report.channel?.canDelete, false);
});

test("delete capability falls back to temporary-channel permission when lifecycle flags are absent", async () => {
  const live = context([
    channel("1", "0"),
    channel("2", "1"),
  ]);
  const report = await workspacePermissions(
    fixture({ b_channel_delete_temporary: "1" }).client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  assert.equal(report.channel?.canDelete, true);
});

test("deleteChannel sends the force flag from live occupancy", async () => {
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["deleteChannel"],
    channel: {
      canBrowseFiles: false,
      canModify: false,
      canDelete: true,
      canOpenPermissions: false,
      canCreateChild: false,
      canInsertBelow: false,
      canCreatePassword: false,
      createPasswordRequired: false,
      canCreatePermanent: false,
      canCreateSemiPermanent: false,
      canCreateTemporary: false,
    },
  };
  const occupied = context([
    channel("1", "0"),
    channel("2", "1"),
    channel("3", "2"),
  ]);
  const occupiedFixture = fixture();
  await executeWorkspaceAction(occupiedFixture.client, {
    type: "itemAction",
    requestId: 14,
    target: { kind: "channel", id: "2" },
    action: "deleteChannel",
  }, "1", undefined, permissions, occupied);
  assert.match(occupiedFixture.issued[0] ?? "", /channeldelete /);
  assert.match(occupiedFixture.issued[0] ?? "", /force=1/);

  const empty = context([
    channel("1", "0"),
    channel("2", "1"),
    channel("3", "0"),
  ]);
  const emptyFixture = fixture();
  await executeWorkspaceAction(emptyFixture.client, {
    type: "itemAction",
    requestId: 15,
    target: { kind: "channel", id: "2" },
    action: "deleteChannel",
  }, "1", undefined, permissions, empty);
  assert.match(emptyFixture.issued[0] ?? "", /force=0/);
});

test("deleteChannel sends force=1 for direct clients and mixed client/channel occupancy", async () => {
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["deleteChannel"],
    channel: {
      canBrowseFiles: false,
      canModify: false,
      canDelete: true,
      canOpenPermissions: false,
      canCreateChild: false,
      canInsertBelow: false,
      canCreatePassword: false,
      createPasswordRequired: false,
      canCreatePermanent: false,
      canCreateSemiPermanent: false,
      canCreateTemporary: false,
    },
  };
  const member: ClientEntry = {
    id: 4,
    dbId: "5",
    cid: "2",
    nickname: "Guest",
    uid: "guest-uid",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
  const clientOnly = context([
    channel("1", "0"),
    channel("2", "1"),
  ], [member]);
  const clientOnlyFixture = fixture();
  await executeWorkspaceAction(clientOnlyFixture.client, {
    type: "itemAction",
    requestId: 16,
    target: { kind: "channel", id: "2" },
    action: "deleteChannel",
  }, "1", undefined, permissions, clientOnly);
  assert.match(clientOnlyFixture.issued[0] ?? "", /channeldelete .*force=1/);

  const mixed = context([
    channel("1", "0"),
    channel("2", "1"),
    channel("3", "2"),
  ], [member]);
  const mixedFixture = fixture();
  await executeWorkspaceAction(mixedFixture.client, {
    type: "itemAction",
    requestId: 17,
    target: { kind: "channel", id: "2" },
    action: "deleteChannel",
  }, "1", undefined, permissions, mixed);
  assert.match(mixedFixture.issued[0] ?? "", /channeldelete .*force=1/);
});

test("createChannel uses the related channel parent and order and sends the native channelcreate fields", async () => {
  const { client, issued } = fixture();
  const live = context([channel("1", "0"), channel("2", "1")]);
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["createChannel"],
    channel: {
      canBrowseFiles: true,
      canModify: true,
      canDelete: true,
      canOpenPermissions: true,
      canCreateChild: true,
      canInsertBelow: true,
      canCreatePassword: true,
      createPasswordRequired: false,
      canCreatePermanent: true,
      canCreateSemiPermanent: true,
      canCreateTemporary: true,
    },
  };

  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 9,
    target: { kind: "channel", id: "2" },
    action: "createChannel",
    args: {
      parentId: "1",
      order: "2",
      name: "  New channel  ",
      password: "secret",
      permanent: true,
      semiPermanent: false,
    },
  }, "2", undefined, permissions, live);

  assert.equal(issued.length, 1);
  assert.match(issued[0] ?? "", /^channelcreate /);
  assert.match(issued[0] ?? "", /cpid=1/);
  assert.match(issued[0] ?? "", /channel_name=New\\schannel/);
  assert.match(issued[0] ?? "", /channel_flag_permanent=1/);
  assert.match(issued[0] ?? "", /channel_flag_semi_permanent=0/);
  assert.match(issued[0] ?? "", /channel_password=secret/);
  assert.match(issued[0] ?? "", /channel_flag_password=1/);
  assert.match(issued[0] ?? "", /channel_order=2/);
});

test("child channel creation accepts an omitted order position", async () => {
  const { client, issued } = fixture();
  const live = context([channel("1", "0"), channel("2", "1")]);
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["createChannel"],
    channel: {
      canBrowseFiles: false,
      canModify: false,
      canDelete: false,
      canOpenPermissions: false,
      canCreateChild: true,
      canInsertBelow: false,
      canCreatePassword: false,
      createPasswordRequired: false,
      canCreatePermanent: false,
      canCreateSemiPermanent: true,
      canCreateTemporary: false,
    },
  };

  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 11,
    target: { kind: "channel", id: "2" },
    action: "createChannel",
    args: { parentId: "2", name: "Child", semiPermanent: true },
  }, "2", undefined, permissions, live);

  assert.equal(issued.length, 1);
  assert.match(issued[0] ?? "", /cpid=2/);
  assert.match(issued[0] ?? "", /channel_flag_semi_permanent=1/);
  assert.match(issued[0] ?? "", /channel_flag_password=0/);
  assert.doesNotMatch(issued[0] ?? "", /channel_password=/);
  assert.doesNotMatch(issued[0] ?? "", /channel_order=/);
});

test("channel drag inside a row creates its first child with order zero", async () => {
  const { client, issued } = fixture();
  const live = context([
    channel("1", "0", { order: "0" }),
    channel("2", "1", { order: "0" }),
  ]);
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["createChannel"],
    channel: {
      canBrowseFiles: false,
      canModify: false,
      canDelete: false,
      canOpenPermissions: false,
      canCreateChild: true,
      canInsertBelow: true,
      canCreatePassword: false,
      createPasswordRequired: false,
      canCreatePermanent: false,
      canCreateSemiPermanent: false,
      canCreateTemporary: true,
    },
  };

  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 12,
    target: { kind: "channel", id: "2" },
    action: "createChannel",
    args: { parentId: "2", order: "0", name: "First child" },
  }, "2", undefined, permissions, live);

  assert.match(issued[0] ?? "", /cpid=2/);
  assert.match(issued[0] ?? "", /channel_order=0/);
});

test("channel drag before a row uses that row's live order anchor", async () => {
  const { client, issued } = fixture();
  const live = context([
    channel("1", "0", { order: "0" }),
    channel("2", "1", { order: "18" }),
    channel("18", "1", { order: "0" }),
  ]);
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["createChannel"],
    channel: {
      canBrowseFiles: false,
      canModify: false,
      canDelete: false,
      canOpenPermissions: false,
      canCreateChild: true,
      canInsertBelow: true,
      canCreatePassword: false,
      createPasswordRequired: false,
      canCreatePermanent: false,
      canCreateSemiPermanent: false,
      canCreateTemporary: true,
    },
  };

  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 13,
    target: { kind: "channel", id: "2" },
    action: "createChannel",
    args: { parentId: "1", order: "18", name: "Before target" },
  }, "1", undefined, permissions, live);

  assert.match(issued[0] ?? "", /cpid=1/);
  assert.match(issued[0] ?? "", /channel_order=18/);
});

test("channel drag before the first child accepts order zero as its live anchor", async () => {
  const { client, issued } = fixture();
  const live = context([
    channel("1", "0", { order: "0" }),
    channel("2", "1", { order: "0" }),
  ]);
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["createChannel"],
    channel: {
      canBrowseFiles: false,
      canModify: false,
      canDelete: false,
      canOpenPermissions: false,
      canCreateChild: true,
      canInsertBelow: true,
      canCreatePassword: false,
      createPasswordRequired: false,
      canCreatePermanent: false,
      canCreateSemiPermanent: false,
      canCreateTemporary: true,
    },
  };

  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 14,
    target: { kind: "channel", id: "2" },
    action: "createChannel",
    args: { parentId: "1", order: "0", name: "Before first child" },
  }, "1", undefined, permissions, live);

  assert.equal(issued.length, 1);
  assert.match(issued[0] ?? "", /cpid=1/);
  assert.match(issued[0] ?? "", /channel_order=0/);
});

test("the server root exposes native top-level channel creation permissions", async () => {
  const { client } = fixture();
  const report = await workspacePermissions(
    client,
    undefined,
    undefined,
    "1",
    context([channel("1", "0")]),
    { kind: "server", id: "0" },
  );

  assert.equal(report.available, true);
  assert.deepEqual(report.root, {
    canCreate: true,
    canCreateWithSortOrder: true,
    canCreatePassword: true,
    createPasswordRequired: false,
    canCreatePermanent: true,
    canCreateSemiPermanent: true,
    canCreateTemporary: true,
  });
  assert.ok(report.actions.includes("createChannel"));
  assert.equal(report.actions.includes("createTemporaryChannel"), false);
  assert.equal(report.actions.includes("createPermanentChannel"), false);
});

test("member permission menus use only the native permission cache", async () => {
  const { client, queries } = fixture({
    b_virtualserver_client_permission_list: "1",
    b_virtualserver_channelclient_permission_list: "0",
  });
  const member: ClientEntry = {
    id: 7,
    dbId: "8",
    cid: "1",
    nickname: "Target",
    uid: "target-uid",
    permissionHints: "255",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };

  const report = await workspacePermissions(
    client,
    channel("1", "0"),
    member,
    "1",
    context([channel("1", "0")], [member]),
    { kind: "member", id: 7 },
  );

  assert.equal(report.available, true);
  assert.deepEqual(report.clientPermissionScopes, ["client"]);
  assert.deepEqual(report.member, {
    canBeKickedFromServer: true,
    canBeKickedFromChannel: true,
    canBeBanned: true,
    canBeMoved: true,
    canReceiveTextMessages: true,
    canBePoked: true,
    canBeWhispered: true,
    canBeComplained: true,
    canJoinChannel: true,
    canCreateBanIdentities: false,
    canGrantTalkPower: false,
  });
  assert.equal(queries.some(command => command.startsWith("permget ")), false);
  assert.equal(queries.some(command => command.startsWith("permoverview ")), false);
  assert.equal(queries.some(command => command.startsWith("clientpermlist ")), false);
  assert.equal(queries.some(command => command.startsWith("channelclientpermlist ")), false);
});

test("member ban identity capability is true only for the literal value one", async () => {
  const target = memberEntry(8);
  const capabilities: Array<readonly [string | undefined, boolean]> = [
    ["0", false],
    ["true", false],
    ["-1", false],
    [undefined, false],
    ["1", true],
  ];
  for (const [permissionValue, expected] of capabilities) {
    const { client } = fixture(
      permissionValue === undefined ? {} : { b_client_ban_create: permissionValue },
    );
    const report = await workspacePermissions(
      client,
      channel("1", "0"),
      target,
      "1",
      context([channel("1", "0")], [target]),
      { kind: "member", id: target.id, uid: target.uid },
    );
    assert.equal(report.member?.canCreateBanIdentities, expected);
  }
});

test("Grant Talk Power requires the literal permission and another member's live request", async () => {
  const cases = [
    ["1", true, false, true],
    ["1", 1_700_000_000, false, true],
    ["1", 0, false, false],
    ["0", true, false, false],
    ["2", true, false, false],
    ["-1", true, false, false],
    ["true", true, false, false],
    ["1", false, false, false],
    ["1", true, true, false],
    ["1", true, false, false, "2"],
  ] as const;

  for (const [permissionValue, talkRequest, isSelf, expected, memberCid = "1"] of cases) {
    const target = memberEntry(8, { talkRequest, isSelf, cid: memberCid });
    const { client } = fixture({ b_client_set_flag_talker: permissionValue });
    const report = await workspacePermissions(
      client,
      channel("1", "0"),
      target,
      "1",
      context([channel("1", "0")], [target]),
      { kind: "member", id: target.id, uid: target.uid },
    );

    assert.equal(report.member?.canGrantTalkPower, expected);
    assert.equal(report.actions.includes("grantTalkPower"), expected);
    assert.equal(report.actions.includes("rejectTalkPower"), expected);
  }
});

test("Talk Power menu state treats a numeric request timestamp as pending", async () => {
  const cases = [
    ["1", 1_700_000_000, ["cancelTalkPower"]],
    ["1", true, ["cancelTalkPower"]],
    ["1", 0, ["requestTalkPower"]],
    ["1", false, ["requestTalkPower"]],
    ["0", 1_700_000_000, []],
  ] as const;

  for (const [permissionValue, talkRequest, expectedActions] of cases) {
    const target = memberEntry(8, {
      isSelf: true,
      talkPower: 10,
      talkRequest,
    });
    const { client } = fixture({ b_client_request_talker: permissionValue });
    const targetChannel = channel("1", "0", { neededTalkPower: 20 });
    const report = await workspacePermissions(
      client,
      targetChannel,
      target,
      "1",
      context([targetChannel], [target]),
      { kind: "member", id: target.id, uid: target.uid },
    );

    assert.deepEqual(
      report.actions.filter(action =>
        action === "requestTalkPower" || action === "cancelTalkPower"
      ),
      expectedActions,
    );
  }
});

test("Talk Power decisions recheck the permission snapshot and target before sending", async () => {
  const { client, issued } = fixture();
  const targetMember = memberEntry(7, { talkRequest: 1_700_000_000 });
  const target = { kind: "member" as const, id: targetMember.id, uid: targetMember.uid };
  const allowed: WorkspacePermissions = {
    available: true,
    actions: ["grantTalkPower", "rejectTalkPower"],
    member: memberPermissions({ canGrantTalkPower: true }),
  };

  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 421,
    target,
    action: "grantTalkPower",
  }, "1", targetMember, allowed);
  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 422,
    target,
    action: "rejectTalkPower",
  }, "1", targetMember, allowed);
  assert.deepEqual(issued, [
    "clientedit clid=7 client_is_talker=1",
    "clientedit clid=7 client_is_talker=0",
  ]);

  const deniedCases: Array<{
    permissions: WorkspacePermissions;
    member: ClientEntry | undefined;
    target?: { kind: "member"; id: number; uid?: string };
    action?: "grantTalkPower" | "rejectTalkPower";
  }> = [
    { permissions: { available: true, actions: [] }, member: targetMember },
    {
      permissions: {
        available: true,
        actions: ["grantTalkPower", "rejectTalkPower"],
        member: memberPermissions({ canGrantTalkPower: false }),
      },
      member: targetMember,
    },
    { permissions: allowed, member: memberEntry(7, { talkRequest: 0 }) },
    { permissions: allowed, member: memberEntry(7, { talkRequest: 1_700_000_000, isSelf: true }) },
    { permissions: allowed, member: undefined },
    {
      permissions: allowed,
      member: targetMember,
      target: { ...target, uid: "DIFFERENTTARGETUID1234567890" },
    },
    {
      permissions: allowed,
      member: targetMember,
      target: { kind: "member", id: targetMember.id },
    },
    {
      permissions: allowed,
      member: memberEntry(7, { cid: "2", talkRequest: 1_700_000_000 }),
    },
    {
      permissions: {
        available: true,
        actions: ["grantTalkPower"],
        member: memberPermissions({ canGrantTalkPower: true }),
      },
      member: targetMember,
      action: "rejectTalkPower",
    },
  ];

  for (const [index, denied] of deniedCases.entries()) {
    await assert.rejects(
      executeWorkspaceAction(client, {
        type: "itemAction",
        requestId: 423 + index,
        target: denied.target ?? target,
        action: denied.action ?? "grantTalkPower",
      }, "1", denied.member, denied.permissions),
      /Grant Talk Power is not available|Reject Talk Power is not available|Talk Power request changed/,
    );
  }
  assert.equal(issued.length, 2);
});

test("member permissions expose only known ban duration limits", async () => {
  const cases = [
    ["3600", 3600, true],
    ["0", 0, false],
    ["-1", -1, true],
    [undefined, undefined, false],
  ] as const;

  for (const [permissionValue, expectedLimit, canBan] of cases) {
    const { client } = fixture(
      permissionValue === undefined ? {} : { i_client_ban_max_bantime: permissionValue },
    );
    const member: ClientEntry = {
      id: 7,
      dbId: "8",
      cid: "1",
      nickname: "Target",
      uid: "target-uid",
      permissionHints: "4",
      type: 0,
      serverGroups: [],
      isSelf: false,
      talking: false,
    };

    const report = await workspacePermissions(
      client,
      channel("1", "0"),
      member,
      "1",
      context([channel("1", "0")], [member]),
      { kind: "member", id: 7 },
    );

    if (expectedLimit === undefined) {
      assert.equal("maxBanDuration" in report, false);
    } else {
      assert.equal(report.maxBanDuration, expectedLimit);
    }
    assert.equal(report.actions.includes("banMember"), canBan);
  }
});

test("member permission menus honor cleared target permission hints", async () => {
  const queries: string[] = [];
  const client = {
    handler: { onPacket: null },
    status: 2,
    clientID: () => 7,
    async sendCommandNoWait() {},
    async execCommandWithResponse(command: string) {
      queries.push(command);
      throw new ServerError("2568", "insufficient client permissions");
    },
    async execCommand() {},
  } as unknown as Client;
  const cache = attachNeededPermissions(client, undefined, async () => ({
    permissions: [{
      id: 159,
      name: "b_virtualserver_client_permission_list",
      description: "List client permissions",
    }],
    groupEndIds: [],
  }));
  cache.state.seedCatalog({
    permissions: [{
      id: 159,
      name: "b_virtualserver_client_permission_list",
      description: "List client permissions",
    }],
    groupEndIds: [],
  });
  cache.state.observe("notifyclientneededpermissions", {
    permid: "159",
    permvalue: "1",
  });
  const member: ClientEntry = {
    id: 7,
    nickname: "Permission Target",
    cid: "1",
    uid: "target-uid",
    dbId: "42",
    permissionHints: "0",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
  const report = await workspacePermissions(
    client,
    channel("1", "0"),
    member,
    "1",
    context([channel("1", "0")], [member]),
    { kind: "member", id: 7 },
  );

  assert.equal(report.available, true);
  assert.deepEqual(report.clientPermissionScopes, ["client"]);
  assert.equal(report.actions.includes("moveMemberHere"), false);
  assert.equal(report.actions.includes("kickFromChannel"), false);
  assert.equal(report.actions.includes("kickFromServer"), false);
  assert.equal(report.actions.includes("banMember"), false);
  assert.equal(report.member?.canBePoked, false);
  assert.equal(report.member?.canBeWhispered, false);
  assert.equal(queries.some(command => command.startsWith("permget ")), false);
  assert.equal(queries.some(command => command.startsWith("permoverview ")), false);
});

test("member target hints remain authoritative while the own permission cache is not ready", async () => {
  const queries: string[] = [];
  const client = {
    handler: { onPacket: null },
    status: 2,
    clientID: () => 7,
    async sendCommandNoWait() {},
    async execCommandWithResponse(command: string) {
      queries.push(command);
      throw new ServerError("2568", "insufficient client permissions");
    },
    async execCommand() {},
  } as unknown as Client;
  attachNeededPermissions(client, undefined, async () => ({
    permissions: [
      { id: 204, name: "i_client_move_power", description: "Move power" },
      { id: 205, name: "i_client_needed_move_power", description: "Needed move power" },
    ],
    groupEndIds: [],
  }));

  const member: ClientEntry = {
    id: 7,
    nickname: "Permission Target",
    cid: "1",
    uid: "target-uid",
    dbId: "42",
    permissionHints: "8",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
  const live = context([
    channel("1", "0"),
    channel("2", "0", { passwordProtected: true }),
  ], [member]);
  const report = await workspacePermissions(
    client,
    live.channels?.get("1"),
    member,
    "2",
    live,
    { kind: "member", id: 7 },
  );

  assert.equal(report.available, true);
  assert.equal(report.actions.includes("moveMemberHere"), true);
  assert.equal(report.actions.includes("kickFromServer"), false);
  assert.equal(report.actions.includes("banMember"), false);
  assert.deepEqual(report.clientPermissionScopes, []);
  assert.equal(queries.some(command => command.startsWith("permget ")), false);
  assert.equal(queries.some(command => command.startsWith("permoverview ")), false);
});

test("member move permission reports a protected own-channel password requirement", async () => {
  const makeClient = (ignorePassword: boolean) => fixture({
    i_client_move_power: "50",
    i_client_needed_move_power: "10",
    b_channel_join_ignore_password: ignorePassword ? "1" : "0",
  });
  const member: ClientEntry = {
    id: 7,
    dbId: "8",
    cid: "1",
    nickname: "Target",
    uid: "target-uid",
    permissionHints: "8",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
  const live = context([
    channel("1", "0"),
    channel("2", "0", { passwordProtected: true }),
  ], [member]);

  const protectedFixture = makeClient(false);
  const protectedReport = await workspacePermissions(
    protectedFixture.client,
    live.channels?.get("1"),
    member,
    "2",
    live,
    { kind: "member", id: 7 },
  );
  assert.ok(protectedReport.actions.includes("moveMemberHere"));
  assert.equal(protectedReport.moveMemberHerePasswordRequired, true);

  const allowedFixture = makeClient(true);
  const allowedReport = await workspacePermissions(
    allowedFixture.client,
    live.channels?.get("1"),
    member,
    "2",
    live,
    { kind: "member", id: 7 },
  );
  assert.ok(allowedReport.actions.includes("moveMemberHere"));
  assert.equal(allowedReport.moveMemberHerePasswordRequired, false);

  const openChannel = context([
    channel("1", "0"),
    channel("2", "0", { passwordProtected: false }),
  ], [member]);
  const openFixture = makeClient(false);
  const openReport = await workspacePermissions(
    openFixture.client,
    openChannel.channels?.get("1"),
    member,
    "2",
    openChannel,
    { kind: "member", id: 7 },
  );
  assert.equal(openReport.moveMemberHerePasswordRequired, false);
  for (const fixtureState of [protectedFixture, allowedFixture, openFixture]) {
    assert.equal(
      fixtureState.queries.some(command => command.startsWith("permget ")),
      false,
    );
    assert.equal(
      fixtureState.queries.some(command => command.startsWith("permoverview ")),
      false,
    );
  }
});

test("member moderation actions follow each native permission-hint bit", async () => {
  const cases = [
    [1, ["kickFromServer"]],
    [2, ["kickFromChannel"]],
    [4, ["banMember"]],
    [8, ["moveMemberHere"]],
    [3, ["kickFromChannel", "kickFromServer"]],
    [15, ["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"]],
    [
      Number.MAX_SAFE_INTEGER,
      ["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"],
    ],
  ] as const;

  for (const [permissionHints, expected] of cases) {
    const { client, queries } = fixture({ i_client_ban_max_bantime: "3600" });
    const member: ClientEntry = {
      id: 7,
      dbId: "8",
      cid: "1",
      nickname: "Target",
      uid: "target-uid",
      permissionHints: String(permissionHints),
      type: 0,
      serverGroups: [],
      isSelf: false,
      talking: false,
    };
    const live = context([
      channel("1", "0"),
      channel("2", "0"),
    ], [member]);
    const report = await workspacePermissions(
      client,
      live.channels?.get("1"),
      member,
      "2",
      live,
      { kind: "member", id: 7 },
    );

    assert.deepEqual(
      report.actions.filter(action =>
        ["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"].includes(action)
      ),
      expected,
    );
    assert.equal(queries.some(command => command.startsWith("permoverview ")), false);
  }
});

test("same-channel members keep kick from channel unless they are in the default channel", async () => {
  const { client } = fixture();
  const member: ClientEntry = {
    id: 7,
    dbId: "8",
    cid: "1",
    nickname: "Same Channel Target",
    uid: "target-uid",
    permissionHints: "3",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
  const live = context([
    channel("1", "0"),
    channel("2", "0"),
  ], [member]);
  const report = await workspacePermissions(
    client,
    live.channels?.get("1"),
    member,
    "1",
    live,
    { kind: "member", id: 7 },
  );

  assert.equal(report.actions.includes("kickFromChannel"), true);
  assert.equal(report.actions.includes("kickFromServer"), true);
  assert.equal(report.actions.includes("moveMemberHere"), false);
});

test("default-channel members hide kick from channel", async () => {
  const { client } = fixture();
  const member: ClientEntry = {
    id: 7,
    dbId: "8",
    cid: "1",
    nickname: "Default Channel Target",
    uid: "target-uid",
    permissionHints: "3",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
  const live = context([
    channel("1", "0", { isDefault: true }),
  ], [member]);
  const report = await workspacePermissions(
    client,
    live.channels?.get("1"),
    member,
    "1",
    live,
    { kind: "member", id: 7 },
  );

  assert.equal(report.actions.includes("kickFromChannel"), false);
  assert.equal(report.actions.includes("kickFromServer"), true);
  assert.equal(report.actions.includes("moveMemberHere"), false);
});

test("cleared member permission hints fail closed while -1 remains permissive", async () => {
  for (const [permissionHints, expected] of [
    [undefined, false],
    ["", false],
    ["invalid", false],
    ["-1", true],
  ] as const) {
    const { client } = fixture({ i_client_ban_max_bantime: "-1" });
    const member: ClientEntry = {
      id: 7,
      nickname: "Target",
      cid: "1",
      uid: "target-uid",
      dbId: "42",
      ...(permissionHints === undefined ? {} : { permissionHints }),
      type: 0,
      serverGroups: [],
      isSelf: false,
      talking: false,
    };
    const live = context([
      channel("1", "0"),
      channel("2", "0", { permissionHints: "-1" }),
    ], [member]);
    const report = await workspacePermissions(
      client,
      live.channels?.get("1"),
      member,
      "2",
      live,
      { kind: "member", id: 7 },
    );

    assert.equal(report.actions.includes("moveMemberHere"), expected);
    assert.equal(report.actions.includes("kickFromChannel"), expected);
    assert.equal(report.actions.includes("kickFromServer"), expected);
    assert.equal(report.actions.includes("banMember"), expected);
    assert.equal(report.member?.canReceiveTextMessages, expected);
    assert.equal(report.member?.canBePoked, expected);
    assert.equal(report.member?.canBeWhispered, expected);
    assert.equal(report.member?.canJoinChannel, true);
  }
});

test("protected member moves send the channel password and retain server failures", async () => {
  const issued: Array<[string, number | undefined]> = [];
  let fail = false;
  const client = {
    async execCommand(command: string, timeout?: number) {
      issued.push([command, timeout]);
      if (fail) throw new ServerError("3329", "invalid channel password");
    },
  } as unknown as Client;
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["moveMemberHere"],
    moveMemberHerePasswordRequired: true,
  };
  const request = {
    type: "itemAction" as const,
    requestId: 901,
    target: { kind: "member" as const, id: 7, uid: "target-uid" },
    action: "moveMemberHere" as const,
  };

  await executeWorkspaceAction(
    client,
    { ...request, value: "channel-secret" },
    "2",
    undefined,
    permissions,
  );
  assert.deepEqual(issued, [["clientmove clid=7 cid=2 cpw=channel-secret", 10000]]);

  fail = true;
  await assert.rejects(
    executeWorkspaceAction(
      client,
      { ...request, requestId: 902, value: "wrong-secret" },
      "2",
      undefined,
      permissions,
    ),
    /invalid channel password/,
  );
  assert.deepEqual(issued[1], ["clientmove clid=7 cid=2 cpw=wrong-secret", 10000]);
  await assert.rejects(
    executeWorkspaceAction(
      client,
      { ...request, requestId: 903 },
      "2",
      undefined,
      permissions,
    ),
    /Invalid value/,
  );
});

test("member permission menus require the matching list capability", async () => {
  const client = {
    async execCommandWithResponse(command: string) {
      throw new ServerError("2568", "insufficient client permissions");
    },
    async execCommand() {},
  } as unknown as Client;
  const member: ClientEntry = {
    id: 7,
    dbId: "8",
    cid: "1",
    nickname: "Target",
    uid: "target-uid",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };

  const report = await workspacePermissions(
    client,
    channel("1", "0"),
    member,
    "1",
    context([channel("1", "0")], [member]),
    { kind: "member", id: 7 },
  );

  assert.equal(report.available, true);
  assert.deepEqual(report.clientPermissionScopes, []);
});

test("root channel creation uses cpid zero at the top and omits order at the bottom", async () => {
  const permissions: WorkspacePermissions = {
    available: true,
    actions: ["createChannel"],
    root: {
      canCreate: true,
      canCreateWithSortOrder: true,
      canCreatePassword: false,
      createPasswordRequired: false,
      canCreatePermanent: false,
      canCreateSemiPermanent: false,
      canCreateTemporary: true,
    },
  };
  const baseline = {
    type: "itemAction" as const,
    requestId: 16,
    target: { kind: "server" as const, id: "0" as const },
    action: "createChannel" as const,
    args: {
      parentId: "0",
      name: "Root channel",
      permanent: false,
      semiPermanent: false,
    },
  };
  const top = fixture();
  await executeWorkspaceAction(top.client, {
    ...baseline,
    args: { ...baseline.args, order: "0" },
  }, "1", undefined, permissions, context([channel("1", "0")]));
  assert.match(top.issued[0] ?? "", /^channelcreate /);
  assert.match(top.issued[0] ?? "", /cpid=0/);
  assert.match(top.issued[0] ?? "", /channel_order=0/);

  const bottom = fixture();
  await executeWorkspaceAction(bottom.client, baseline, "1", undefined, permissions, context([channel("1", "0")]));
  assert.match(bottom.issued[0] ?? "", /^channelcreate /);
  assert.match(bottom.issued[0] ?? "", /cpid=0/);
  assert.doesNotMatch(bottom.issued[0] ?? "", /channel_order=/);
});

test("createChannel rejects missing live positions and conflicting or unauthorized flags", async () => {
  const base = {
    type: "itemAction" as const,
    requestId: 10,
    target: { kind: "channel" as const, id: "2" },
    action: "createChannel" as const,
    args: {
      parentId: "1",
      order: "2",
      name: "Child",
      permanent: false,
      semiPermanent: false,
    },
  };
  const capabilities = {
    canBrowseFiles: false,
    canModify: false,
    canDelete: false,
    canOpenPermissions: false,
    canCreateChild: true,
    canInsertBelow: true,
    canCreatePassword: false,
    createPasswordRequired: false,
    canCreatePermanent: false,
    canCreateSemiPermanent: false,
    canCreateTemporary: true,
  };
  const permissions: WorkspacePermissions = { available: true, actions: ["createChannel"], channel: capabilities };
  const live = context([channel("1", "0"), channel("2", "1"), channel("3", "0")]);
  const invalid = [
    { ...base, args: { ...base.args, parentId: "99" } },
    { ...base, args: { ...base.args, parentId: "3" } },
    { ...base, args: { ...base.args, parentId: "3", order: undefined } },
    { ...base, args: { ...base.args, parentId: "1", order: "3" } },
    { ...base, args: { ...base.args, order: "3" } },
    { ...base, args: { ...base.args, name: "x".repeat(41) } },
    { ...base, args: { ...base.args, permanent: true, semiPermanent: true } },
    { ...base, args: { ...base.args, password: "secret" } },
  ];

  for (const message of invalid) {
    await assert.rejects(executeWorkspaceAction(
      fixture().client,
      message,
      "2",
      undefined,
      permissions,
      live,
    ));
  }

  await assert.rejects(executeWorkspaceAction(
    fixture().client,
    base,
    "2",
    undefined,
    { ...permissions, channel: { ...capabilities, canCreateTemporary: false } },
    live,
  ), /Temporary channel creation is not permitted/);

  await assert.rejects(executeWorkspaceAction(
    fixture().client,
    { ...base, args: { ...base.args, parentId: "2", order: undefined, password: undefined } },
    "2",
    undefined,
    {
      ...permissions,
      channel: { ...capabilities, createPasswordRequired: true },
    },
    live,
  ), /A password is required for this channel/);
});

test("channel editing exposes the fixed field and parent-aware capability snapshot", async () => {
  const fixtureState = fixture();
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      permanent: true,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const editableContext = { ...live, fileTransfer: true, codecEncryptionMode: 0 };
  const report = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    editableContext,
  );

  assert.ok(report.actions.includes("editChannel"));
  assert.deepEqual(report.channel?.editing, {
    available: true,
    fields: [
      "name",
      "namePhonetic",
      "topic",
      "description",
      "password",
      "bannerGfxUrl",
      "bannerMode",
      "iconId",
      "codec",
      "codecQuality",
      "codecIsUnencrypted",
      "neededTalkPower",
      "permanent",
      "semiPermanent",
      "isDefault",
      "deleteDelay",
      "maxClients",
      "maxClientsUnlimited",
      "maxFamilyClients",
      "maxFamilyClientsUnlimited",
      "maxFamilyClientsInherited",
      "storageQuota",
    ],
    canModifyJoinPower: true,
    codecs: [0, 1, 2, 3, 4, 5],
    types: ["permanent", "semiPermanent", "temporary"],
    maxCodecQuality: 10,
    fileTransfer: true,
    codecEncryptionMode: 0,
  });

  const traditional = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    { ...live, fileTransfer: false },
  );
  assert.equal(traditional.channel?.editing?.fileTransfer, false);
  assert.equal(traditional.channel?.editing?.fields.includes("storageQuota"), false);
});

test("channel edit entry follows permission hints instead of modify power", async () => {
  const hintsAllowed = fixture();
  const allowed = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      permissionHints: "2",
      neededModifyPower: 999,
      neededDeletePower: 999,
    }),
  ]);
  const allowedReport = await workspacePermissions(
    hintsAllowed.client,
    allowed.channels?.get("2"),
    undefined,
    "2",
    allowed,
  );
  assert.equal(allowedReport.actions.includes("editChannel"), true);
  assert.equal(allowedReport.channel?.canModify, true);

  const hintsDenied = fixture();
  const denied = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      permissionHints: "0",
      neededModifyPower: 999,
      neededDeletePower: 999,
    }),
  ]);
  const deniedReport = await workspacePermissions(
    hintsDenied.client,
    denied.channels?.get("2"),
    undefined,
    "2",
    denied,
  );
  assert.equal(deniedReport.actions.includes("editChannel"), false);
  assert.equal(deniedReport.channel?.canModify, false);
});

test("channel edit waits for a post-refresh permission snapshot", async () => {
  const { client } = fixture();
  const cache = neededPermissionConnection(client)!;
  const modifyPermissionsOff = Object.fromEntries(
    permissionRows()
      .filter(row => row.permsid.startsWith("b_channel_modify_"))
      .map(row => [row.permsid, "0"]),
  );
  const rows = permissionRows(modifyPermissionsOff);
  cache.state.observe("notifyclientneededpermissions", {
    permid: rows.map((_, index) => String(index + 1)).join(","),
    permvalue: rows.map(row => row.permvalue).join(","),
  });
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      permissionHints: "2",
      neededModifyPower: 0,
      neededDeletePower: 0,
    }),
  ]);
  const target = live.channels?.get("2");

  const before = await workspacePermissions(client, target, undefined, "2", live);
  assert.equal(before.actions.includes("editChannel"), false);

  const versionBeforeRefresh = cache.state.neededVersion;
  cache.refresh();
  assert.equal(cache.state.ready, true);
  assert.equal(cache.state.neededVersion, versionBeforeRefresh);
  const refreshed = workspacePermissions(client, target, undefined, "2", live);
  setTimeout(() => {
    const grantedRows = permissionRows({
      ...modifyPermissionsOff,
      b_channel_modify_name: "1",
    });
    cache.observeBatch("notifyclientneededpermissions", [{
      permid: grantedRows.map((_, index) => String(index + 1)).join(","),
      permvalue: grantedRows.map(row => row.permvalue).join(","),
    }]);
  }, 200);

  const after = await refreshed;
  assert.equal(after.channel?.canModify, true);
  assert.ok(after.actions.includes("editChannel"));
  assert.ok(cache.state.neededVersion > versionBeforeRefresh);
});

test("channel edit entry follows the native encryption-only permission gate", async () => {
  const modifyPermissions = [
    "b_channel_modify_make_default",
    "b_channel_modify_make_permanent",
    "b_channel_modify_make_semi_permanent",
    "b_channel_modify_make_temporary",
    "b_channel_modify_name",
    "b_channel_modify_topic",
    "b_channel_modify_description",
    "b_channel_modify_password",
    "b_channel_modify_banner",
    "b_channel_modify_codec",
    "b_channel_modify_codec_quality",
    "b_channel_modify_maxclients",
    "b_channel_modify_maxfamilyclients",
    "b_channel_modify_needed_talk_power",
    "b_channel_modify_make_codec_encrypted",
    "b_channel_modify_temp_delete_delay",
  ];
  const encryptionOnly = Object.fromEntries(modifyPermissions.map(permission => [
    permission,
    permission === "b_channel_modify_make_codec_encrypted" ? "1" : "0",
  ]));
  encryptionOnly["b_icon_manage"] = "0";
  const { client } = fixture(encryptionOnly);
  const target = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      permissionHints: "2",
      neededModifyPower: 0,
      neededDeletePower: 0,
    }),
  ]);

  const report = await workspacePermissions(
    client,
    target.channels?.get("2"),
    undefined,
    "2",
    target,
  );

  assert.equal(report.actions.includes("editChannel"), true);
  assert.equal(report.channel?.canModify, true);
  assert.equal(report.channel?.editing?.available, true);
  assert.deepEqual(report.channel?.editing?.fields, []);
});

test("channel needed join power reads the channel permission and falls back to zero", async () => {
  const issued: string[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      issued.push(command);
      return [{ permsid: "i_channel_needed_join_power", permid: "140", permvalue: "30" }];
    },
  } as unknown as Client;

  assert.deepEqual(await readChannelNeededJoinPower(client, "2"), {
    value: 30,
    permissionId: 140,
  });
  assert.deepEqual(issued, ["channelpermlist cid=2 -permsid"]);

  const emptyClient = {
    async execCommandWithResponse() {
      return [];
    },
  } as unknown as Client;
  assert.deepEqual(await readChannelNeededJoinPower(emptyClient, "2"), { value: 0 });
});

test("channel detail reuses one permission reply without treating missing data as a file grant", async () => {
  const { client } = fixture();
  attachVoiceRows(client);
  const selected = channel("2", "0");
  const requests: string[] = [];
  for (const outcome of ["data", "missing", "1281", "2568", "524"]) {
    Object.assign(client, {
      async execCommandWithResponse(command: string) {
        if (command === "clientlist cid=2") return [];
        requests.push(command);
        if (outcome === "missing") return [];
        if (outcome !== "data") throw new ServerError(outcome, "channel permission lookup");
        return [
          { permsid: "i_channel_needed_join_power", permid: "140", permvalue: "30" },
          { permsid: "i_channel_needed_modify_power", permid: "141", permvalue: "40" },
        ];
      },
    });
    const channelPermissionRows = readChannelPermissionRows(client, selected.id);
    const join = readChannelNeededJoinPower(client, selected.id, channelPermissionRows);
    if (outcome === "2568" || outcome === "524") {
      await assert.rejects(join, { id: outcome });
    } else {
      assert.equal((await join).value, outcome === "data" ? 30 : 0);
    }
    const report = await workspacePermissions(client, selected, undefined, "1", {
      ...context([selected]),
      channelPermissionRows,
    });
    assert.equal(report.available, outcome === "data" || outcome === "1281", outcome);
    assert.equal(report.channel?.canBrowseFiles === true, report.available, outcome);
    assert.deepEqual(requests.splice(0), ["channelpermlist cid=2 -permsid"]);
  }
});

test("member join capability uses only the native channel permission hints", async () => {
  const member = memberEntry(8, { cid: "2" });
  const scenarios = [
    {
      name: "missing hint keeps the native permissive initial value",
      permissionHints: undefined,
      expected: true,
    },
    {
      name: "all permission hints allow join",
      permissionHints: "-1",
      expected: true,
    },
    {
      name: "the join bit allows join",
      permissionHints: "1",
      expected: true,
    },
    {
      name: "an explicit cleared join bit hides join",
      permissionHints: "0",
      expected: false,
    },
    {
      name: "additional permission bits retain join",
      permissionHints: "3",
      expected: true,
    },
    {
      name: "other permission bits do not imply join",
      permissionHints: "6",
      expected: false,
    },
    {
      name: "malformed hints do not override the permissive initial value",
      permissionHints: "not-a-number",
      expected: true,
    },
  ] as const;

  for (const scenario of scenarios) {
    const state = fixture();
    const live = context([
      channel("1", "0", { permissionHints: "1" }),
      channel("2", "1", {
        ...(scenario.permissionHints === undefined
          ? {}
          : { permissionHints: scenario.permissionHints }),
      }),
    ], [member]);

    const report = await workspacePermissions(
      state.client,
      live.channels?.get("2"),
      member,
      "1",
      live,
      { kind: "member", id: member.id, uid: member.uid },
    );

    assert.equal(report.available, true, scenario.name);
    assert.equal(report.member?.canJoinChannel, scenario.expected, scenario.name);
    assert.equal(
      state.queries.some(command => command.startsWith("channelpermlist ")),
      false,
      scenario.name,
    );
  }
});

test("own-member permission refresh never performs a target-channel join lookup", async () => {
  const state = fixture({ i_channel_join_power: "0" });
  const self = memberEntry(7, {
    cid: "2",
    isSelf: true,
    permissionHints: "255",
  });
  state.client.execCommandWithResponse = async (command: string) => {
    state.queries.push(command);
    throw new Error(`Unexpected lookup: ${command}`);
  };
  const live = context([
    channel("1", "0"),
    channel("2", "1", { permissionHints: "0" }),
  ], [self]);

  const report = await workspacePermissions(
    state.client,
    live.channels?.get("2"),
    self,
    "2",
    live,
    { kind: "member", id: self.id, uid: self.uid },
  );

  assert.equal(report.available, true);
  assert.equal(
    state.queries.some(command => command.startsWith("channelpermlist ")),
    false,
  );
});

test("the native channel editor does not expose needed join power", async () => {
  const fixtureState = fixture({
    b_virtualserver_channel_permission_list: "0",
  });
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      name: "Old name",
      neededJoinPower: 0,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ], [], {
    neededJoinPower: 0,
    neededJoinPowerPermissionId: 140,
  });
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  assert.equal(permissions.channel?.editing?.fields.includes("neededJoinPower"), false);
  await assert.rejects(
    executeWorkspaceAction(fixtureState.client, {
      type: "itemAction",
      requestId: 320,
      target: { kind: "channel", id: "2" },
      action: "editChannel",
      channelEdit: { neededJoinPower: 30 },
    }, "2", undefined, permissions, live),
    /Changing neededJoinPower is not permitted/,
  );
  assert.deepEqual(fixtureState.issued, []);
});

test("channel permission listing permits the hidden needed join power action", async () => {
  const fixtureState = fixture({
    b_virtualserver_channel_permission_list: "1",
  });
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      neededJoinPower: 0,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ], [], {
    neededJoinPower: 0,
    neededJoinPowerPermissionId: 140,
  });
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  assert.equal(permissions.channel?.editing?.canModifyJoinPower, true);
  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 3201,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: { neededJoinPower: 30 },
  }, "2", undefined, permissions, live);
  assert.deepEqual(fixtureState.issued, [
    "channeladdperm cid=2 permid=140 permvalue=30",
  ]);
});

test("editChannel writes banner URL and mode through channeledit", async () => {
  const fixtureState = fixture();
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      bannerGfxUrl: "",
      bannerMode: 0,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 323,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: {
      bannerGfxUrl: "https://example.invalid/channel.png",
      bannerMode: 2,
    },
  }, "2", undefined, permissions, live);

  assert.deepEqual(fixtureState.issued, [
    "channeledit cid=2 channel_banner_gfx_url=https:\\/\\/example.invalid\\/channel.png",
    "channeledit cid=2 channel_banner_mode=2",
  ]);
});

test("editChannel writes and removes the channel icon permission", async () => {
  const fixtureState = fixture();
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      iconId: "0",
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
    channel("3", "1", {
      iconId: "1234",
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const addPermissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );
  const removePermissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("3"),
    undefined,
    "3",
    live,
  );

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 324,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: { iconId: 1234 },
  }, "2", undefined, addPermissions, live);
  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 325,
    target: { kind: "channel", id: "3" },
    action: "editChannel",
    channelEdit: { iconId: 0 },
  }, "3", undefined, removePermissions, live);

  assert.deepEqual(fixtureState.issued, [
    "channeladdperm cid=2 permsid=i_icon_id permvalue=1234",
    "channeldelperm cid=3 permsid=i_icon_id",
  ]);
});

test("editChannel removes zero needed join power without sending channeledit", async () => {
  const fixtureState = fixture();
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      neededJoinPower: 30,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ], [], {
    neededJoinPower: 30,
    neededJoinPowerPermissionId: 140,
  });
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );
  const permissionsWithHiddenPower: WorkspacePermissions = {
    ...permissions,
    channel: {
      ...permissions.channel!,
      editing: {
        ...permissions.channel!.editing!,
        canModifyJoinPower: true,
      },
    },
  };

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 321,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: { neededJoinPower: 0 },
  }, "2", undefined, permissionsWithHiddenPower, live);

  assert.deepEqual(fixtureState.issued, ["channeldelperm cid=2 permid=140"]);
});

test("editChannel does not rewrite unchanged needed join power", async () => {
  const fixtureState = fixture();
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      neededJoinPower: 30,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ], [], {
    neededJoinPower: 30,
    neededJoinPowerPermissionId: 140,
  });
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 322,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: { neededJoinPower: 30 },
  }, "2", undefined, permissions, live);

  assert.deepEqual(fixtureState.issued, []);
});

test("channel editing excludes permanent types beneath a temporary parent", async () => {
  const live = context([
    channel("1", "0"),
    channel("2", "1", {
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const report = await workspacePermissions(
    fixture().client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  assert.deepEqual(report.channel?.editing?.types, ["temporary"]);
  assert.equal(report.channel?.editing?.fields.includes("permanent"), false);
  assert.equal(report.channel?.editing?.fields.includes("semiPermanent"), false);
  assert.equal(report.channel?.editing?.fields.includes("isDefault"), false);
});

test("make-temporary permission can convert a current permanent channel without make-permanent", async () => {
  const fixtureState = fixture({
    b_channel_modify_make_permanent: "0",
    b_channel_modify_make_semi_permanent: "0",
    b_channel_modify_make_temporary: "1",
  });
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      permanent: true,
      maxClients: -1,
      maxClientsUnlimited: true,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  assert.ok(permissions.channel?.editing?.fields.includes("permanent"));
  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 307,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: {
      permanent: false,
      semiPermanent: false,
      maxClients: -1,
      maxClientsUnlimited: true,
    },
  }, "2", undefined, permissions, live);

  assert.deepEqual(fixtureState.issued, ["channeledit cid=2 channel_flag_permanent=0"]);
});

test("editChannel sends only changed normalized properties in field groups", async () => {
  const fixtureState = fixture({
    i_channel_create_modify_with_codec_maxquality: "8",
  });
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      name: "Old name",
      codecQuality: 6,
      passwordProtected: true,
      maxClients: 20,
      maxClientsUnlimited: false,
      maxFamilyClients: 20,
      maxFamilyClientsUnlimited: false,
      maxFamilyClientsInherited: false,
      permanent: false,
      semiPermanent: false,
      isDefault: false,
      storageQuota: -1,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const editableContext = { ...live, fileTransfer: true, codecEncryptionMode: 0 };
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    editableContext,
  );

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 301,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: {
      name: "Renamed",
      password: "",
      codecQuality: 10,
      maxClients: 50,
      maxClientsUnlimited: true,
      maxFamilyClients: 50,
      maxFamilyClientsUnlimited: false,
      maxFamilyClientsInherited: true,
      storageQuota: 64,
    },
  }, "2", undefined, permissions, editableContext);

  assert.deepEqual(fixtureState.issued, [
    "channeledit cid=2 channel_name=Renamed",
    "channeledit cid=2 channel_codec_quality=8",
    "channeledit cid=2 channel_password= channel_flag_password=0",
    "channeledit cid=2 channel_flag_maxclients_unlimited=1 channel_maxclients=-1",
    "channeledit cid=2 channel_flag_maxfamilyclients_inherited=1 channel_maxfamilyclients=-1",
    "channeledit cid=2 channel_storage_quota=64",
  ]);
});

test("editChannel returns field errors and applies independent properties after a rejection", async () => {
  const fixtureState = fixture(
    {},
    command => command.includes("channel_topic=")
      ? new ServerError("768", "invalid channel topic")
      : undefined,
  );
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      name: "Old name",
      topic: "",
      description: "",
      permanent: true,
      maxClients: -1,
      maxClientsUnlimited: true,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  const result = await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 306,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: {
      name: "Renamed",
      topic: "New topic",
      description: "New description",
    },
  }, "2", undefined, permissions, live);

  assert.deepEqual(fixtureState.issued, [
    "channeledit cid=2 channel_name=Renamed",
    "channeledit cid=2 channel_topic=New\\stopic",
    "channeledit cid=2 channel_description=New\\sdescription",
  ]);
  assert.deepEqual(result?.appliedFields, ["name", "description"]);
  assert.deepEqual(result?.propertyErrors, [{
    field: "topic",
    property: "channel_topic",
    code: 768,
    message: "invalid channel topic",
  }]);
  assert.equal(result?.outcomeUnknown, undefined);
});

test("editChannel delegates a concurrently revoked field permission to TS3", async () => {
  const fixtureState = fixture(
    {},
    command => command.includes("channel_topic=")
      ? new ServerError("2568", "insufficient client permissions")
      : undefined,
  );
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      topic: "Previous topic",
      permanent: true,
      maxClients: -1,
      maxClientsUnlimited: true,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );
  const editing = permissions.channel?.editing;
  const stalePermissions: WorkspacePermissions = {
    ...permissions,
    channel: {
      ...permissions.channel!,
      editing: {
        ...editing!,
        fields: editing!.fields.filter(field => field !== "topic"),
      },
    },
  };

  const result = await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 309,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: { topic: "Rejected topic" },
  }, "2", undefined, stalePermissions, live);

  assert.deepEqual(fixtureState.issued, [
    "channeledit cid=2 channel_topic=Rejected\\stopic",
  ]);
  assert.deepEqual(result?.appliedFields, []);
  assert.deepEqual(result?.propertyErrors, [{
    field: "topic",
    property: "channel_topic",
    code: 2568,
    message: "insufficient client permissions",
  }]);
});

test("editChannel reports confirmed icon and join-power writes with a later field failure", async () => {
  const fixtureState = fixture(
    {},
    command => command.includes("channel_name=")
      ? new ServerError("2568", "insufficient client permissions")
      : undefined,
  );
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      name: "Old name",
      iconId: "0",
      permanent: true,
      maxClients: -1,
      maxClientsUnlimited: true,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ], [], { neededJoinPower: 0, neededJoinPowerPermissionId: 140 });
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  const result = await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 307,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: {
      neededJoinPower: 12,
      iconId: 77,
      name: "Renamed",
    },
  }, "2", undefined, permissions, live);

  assert.deepEqual(fixtureState.issued, [
    "channeladdperm cid=2 permid=140 permvalue=12",
    "channeladdperm cid=2 permsid=i_icon_id permvalue=77",
    "channeledit cid=2 channel_name=Renamed",
  ]);
  assert.deepEqual(result?.appliedFields, ["neededJoinPower", "iconId"]);
  assert.equal(result?.propertyErrors[0]?.field, "name");
  assert.equal(result?.propertyErrors[0]?.code, 2568);
  assert.equal(result?.outcomeUnknown, undefined);
});

test("editChannel stops after an unknown command result and keeps confirmed writes", async () => {
  const fixtureState = fixture(
    {},
    command => command.includes("channel_topic=") ? new Error("command timed out") : undefined,
  );
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      name: "Old name",
      topic: "",
      description: "",
      permanent: true,
      maxClients: -1,
      maxClientsUnlimited: true,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  const result = await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 308,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: {
      name: "Renamed",
      topic: "New topic",
      description: "Must not be attempted",
    },
  }, "2", undefined, permissions, live);

  assert.deepEqual(fixtureState.issued, [
    "channeledit cid=2 channel_name=Renamed",
    "channeledit cid=2 channel_topic=New\\stopic",
  ]);
  assert.deepEqual(result?.appliedFields, ["name"]);
  assert.deepEqual(result?.propertyErrors, [{
    field: "-1",
    message: "command timed out",
  }]);
  assert.equal(result?.outcomeUnknown, true);
});

test("codec quality limits apply only when the user changes quality", async () => {
  const fixtureState = fixture({ i_channel_create_modify_with_codec_maxquality: "4" });
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      codecQuality: 8,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 326,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: { codecQuality: 8 },
  }, "2", undefined, permissions, live);

  assert.deepEqual(fixtureState.issued, []);
});

test("codec encryption follows the native codec gate rather than its dedicated modifier", async () => {
  const fixtureState = fixture({ b_channel_modify_make_codec_encrypted: "0" });
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ], [], { codecEncryptionMode: 0 });
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    { ...live, codecEncryptionMode: 0 },
  );

  assert.equal(
    permissions.channel?.editing?.fields.includes("codecIsUnencrypted"),
    true,
  );

  const noCodecFixture = fixture({ b_channel_modify_codec: "0" });
  const noCodecPermissions = await workspacePermissions(
    noCodecFixture.client,
    live.channels?.get("2"),
    undefined,
    "2",
    { ...live, codecEncryptionMode: 0 },
  );
  assert.equal(
    noCodecPermissions.channel?.editing?.fields.includes("codecIsUnencrypted"),
    false,
  );
});

test("editChannel sends no command when the draft matches the live channel", async () => {
  const fixtureState = fixture();
  const live = context([
    channel("1", "0", { permanent: true }),
    channel("2", "1", {
      name: "Same",
      namePhonetic: "Same",
      topic: "Topic",
      description: "Description",
      codec: 4,
      codecQuality: 8,
      codecIsUnencrypted: false,
      neededJoinPower: 0,
      neededTalkPower: 0,
      permanent: false,
      semiPermanent: false,
      isDefault: false,
      deleteDelay: 0,
      maxClients: 20,
      maxClientsUnlimited: false,
      maxFamilyClients: 50,
      maxFamilyClientsUnlimited: false,
      maxFamilyClientsInherited: false,
      storageQuota: -1,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const editableContext = { ...live, fileTransfer: true, codecEncryptionMode: 0 };
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    editableContext,
  );

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 302,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: {
      name: "Same",
      namePhonetic: "Same",
      topic: "Topic",
      description: "Description",
      codec: 4,
      codecQuality: 8,
      codecIsUnencrypted: false,
      neededJoinPower: 0,
      neededTalkPower: 0,
      permanent: false,
      semiPermanent: false,
      isDefault: false,
      deleteDelay: 0,
      maxClients: 20,
      maxClientsUnlimited: false,
      maxFamilyClients: 50,
      maxFamilyClientsUnlimited: false,
      maxFamilyClientsInherited: false,
      storageQuota: -1,
    },
  }, "2", undefined, permissions, editableContext);

  assert.deepEqual(fixtureState.issued, []);
});

test("editChannel clears a default channel password without applying the replacement", async () => {
  const fixtureState = fixture();
  const live = context([
    channel("1", "0"),
    channel("2", "1", {
      permanent: true,
      isDefault: true,
      passwordProtected: true,
      maxClients: -1,
      maxClientsUnlimited: true,
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 303,
    target: { kind: "channel", id: "2" },
    action: "editChannel",
    channelEdit: {
      password: "replacement",
      permanent: true,
      semiPermanent: false,
      isDefault: true,
      maxClients: -1,
      maxClientsUnlimited: true,
    },
  }, "2", undefined, permissions, live);

  assert.equal(fixtureState.issued.length, 1);
  assert.match(fixtureState.issued[0] ?? "", /channel_password=/);
  assert.match(fixtureState.issued[0] ?? "", /channel_flag_password=0/);
  assert.doesNotMatch(fixtureState.issued[0] ?? "", /replacement/);
});

test("editChannel rejects parent-incompatible types and disabled file quotas", async () => {
  const fixtureState = fixture();
  const live = context([
    channel("1", "0"),
    channel("2", "1", {
      neededModifyPower: 10,
      neededDeletePower: 10,
    }),
  ]);
  const permissions = await workspacePermissions(
    fixtureState.client,
    live.channels?.get("2"),
    undefined,
    "2",
    live,
  );
  const editing = permissions.channel?.editing;
  const bypassedPermissions: WorkspacePermissions = {
    ...permissions,
    channel: {
      ...permissions.channel!,
      editing: {
        ...editing!,
        fields: [...editing!.fields, "permanent", "storageQuota"],
        types: ["permanent", "temporary"],
        fileTransfer: false,
      },
    },
  };

  await assert.rejects(executeWorkspaceAction(
    fixtureState.client,
    {
      type: "itemAction",
      requestId: 304,
      target: { kind: "channel", id: "2" },
      action: "editChannel",
      channelEdit: { permanent: true },
    },
    "2",
    undefined,
    bypassedPermissions,
    live,
  ), /parent channel does not permit/);

  await assert.rejects(executeWorkspaceAction(
    fixtureState.client,
    {
      type: "itemAction",
      requestId: 305,
      target: { kind: "channel", id: "2" },
      action: "editChannel",
      channelEdit: { storageQuota: 10 },
    },
    "2",
    undefined,
    bypassedPermissions,
    live,
  ), /file transfer quotas are unavailable/);
  assert.deepEqual(fixtureState.issued, []);
});

test("member ban sends all eligible identity rules with an 80 character reason", async () => {
  const fixtureState = fixture({ b_client_ban_create: "1" });
  const reason = "r".repeat(80);
  const myTsId = "m".repeat(44);
  const member = memberEntry(10, { myTeamSpeakId: myTsId });
  const result = banActionResult(await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 390,
    target: { kind: "member", id: member.id, uid: member.uid },
    action: "banMember",
    value: reason,
    duration: 60,
  }, "1", member, banPermissions(true)));

  assert.equal(result.baseSucceeded, true);
  assert.deepEqual(result.identityRules, [
    { field: "mytsid", attempted: true, succeeded: true },
    { field: "name", attempted: true, succeeded: true },
    { field: "uid", attempted: true, succeeded: true },
  ]);
  assert.deepEqual(fixtureState.issued, [
    `banclient clid=10 time=60 banreason=${reason}`,
    `banadd mytsid=${myTsId} banreason=${reason} time=60`,
    `banadd name=Member\\s10 banreason=${reason} time=60`,
    `banadd uid=${validMemberUid} banreason=${reason} time=60`,
  ]);
  assert.equal(fixtureState.issued.some(command => command.includes(" ip=")), false);
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes(myTsId), false);
  assert.equal(serialized.includes(validMemberUid), false);
  assert.equal(serialized.includes("Member 10"), false);
  assert.equal(serialized.includes(reason), false);
});

test("identity rules require the exact capability and skip default nicknames or empty identifiers", async () => {
  const disabled = fixture({ b_client_ban_create: "0" });
  const eligibleMember = memberEntry(11, { myTeamSpeakId: "m".repeat(44) });
  const disabledResult = banActionResult(await executeWorkspaceAction(disabled.client, {
    type: "itemAction",
    requestId: 391,
    target: { kind: "member", id: eligibleMember.id, uid: eligibleMember.uid },
    action: "banMember",
    duration: 60,
  }, "1", eligibleMember, banPermissions(false)));
  assert.deepEqual(disabledResult.identityRules, [
    { field: "mytsid", attempted: false, succeeded: false },
    { field: "name", attempted: false, succeeded: false },
    { field: "uid", attempted: false, succeeded: false },
  ]);
  assert.equal(disabled.issued.length, 1);

  const skipped = fixture({ b_client_ban_create: "1" });
  const skippedMember = memberEntry(12, {
    nickname: "TeamSpeakUser42",
    myTeamSpeakId: "",
    uid: "",
  });
  const skippedResult = banActionResult(await executeWorkspaceAction(skipped.client, {
    type: "itemAction",
    requestId: 392,
    target: { kind: "member", id: skippedMember.id, uid: skippedMember.uid },
    action: "banMember",
    duration: 60,
  }, "1", skippedMember, banPermissions(true)));
  assert.equal(skippedResult.identityRules.every(rule => rule.attempted === false), true);
  assert.equal(skipped.issued.length, 1);
});

test("identity rule failures remain subordinate to a successful base ban", async () => {
  const state = fixture({ b_client_ban_create: "1" }, command => {
    if (command.startsWith("banadd mytsid=")) return new ServerError("2568", "myTS refusal");
    if (command.startsWith("banadd name=")) return new CommandTimeoutError(command);
    return undefined;
  });
  const member = memberEntry(13, { myTeamSpeakId: "m".repeat(44) });
  const result = banActionResult(await executeWorkspaceAction(state.client, {
    type: "itemAction",
    requestId: 393,
    target: { kind: "member", id: member.id, uid: member.uid },
    action: "banMember",
    value: "reason",
    duration: 30,
  }, "1", member, banPermissions(true)));

  assert.equal(result.baseSucceeded, true);
  assert.deepEqual(result.identityRules, [
    {
      field: "mytsid", attempted: true, succeeded: false,
      code: 2568, error: "myTS refusal",
    },
    {
      field: "name", attempted: true, succeeded: false,
      error: "TeamSpeak did not confirm the identity ban rule", outcomeUnknown: true,
    },
    { field: "uid", attempted: true, succeeded: true },
  ]);
  assert.equal(state.issued.length, 4);
});

test("a single failed identity rule does not fail the base ban", async () => {
  const state = fixture({ b_client_ban_create: "1" }, command => (
    command.startsWith("banadd uid=") ? new ServerError("2568", "UID refusal") : undefined
  ));
  const member = memberEntry(14);
  const result = banActionResult(await executeWorkspaceAction(state.client, {
    type: "itemAction",
    requestId: 394,
    target: { kind: "member", id: member.id, uid: member.uid },
    action: "banMember",
    value: "reason",
    duration: 30,
  }, "1", member, banPermissions(true)));

  assert.equal(result.baseSucceeded, true);
  assert.equal(result.identityRules.filter(rule => rule.succeeded).length, 1);
  assert.equal(
    result.identityRules.find(rule => rule.field === "uid")?.code,
    2568,
  );
});

test("base banclient failure or timeout sends no identity rules", async () => {
  const failure = fixture({ b_client_ban_create: "1" }, command => (
    command.startsWith("banclient ") ? new ServerError("2568", "ban refused") : undefined
  ));
  const member = memberEntry(15, { myTeamSpeakId: "m".repeat(44) });
  await assert.rejects(executeWorkspaceAction(failure.client, {
    type: "itemAction",
    requestId: 395,
    target: { kind: "member", id: member.id, uid: member.uid },
    action: "banMember",
    value: "reason",
    duration: 30,
  }, "1", member, banPermissions(true)), /ban refused/);
  assert.equal(failure.issued.length, 1);
  assert.equal(failure.issued[0]?.startsWith("banclient "), true);

  const timeout = fixture({ b_client_ban_create: "1" }, command => (
    command.startsWith("banclient ") ? new CommandTimeoutError(command) : undefined
  ));
  await assert.rejects(executeWorkspaceAction(timeout.client, {
    type: "itemAction",
    requestId: 396,
    target: { kind: "member", id: member.id, uid: member.uid },
    action: "banMember",
    value: "reason",
    duration: 30,
  }, "1", member, banPermissions(true)), BanOutcomeUnknownError);
  assert.equal(timeout.issued.length, 1);
  assert.equal(timeout.issued[0]?.startsWith("banclient "), true);
});

test("member moderation accepts native 80 character reasons within the live ban limit", async () => {
  const fixtureState = fixture();
  const reason80 = "r".repeat(80);

  for (const [duration, maxBanDuration, requestId] of [
    [0, -1, 400],
    [1, 1, 401],
    [31_536_000, 31_536_000, 402],
  ] as const) {
    await executeWorkspaceAction(fixtureState.client, {
      type: "itemAction",
      requestId,
      target: { kind: "member", id: 7, uid: "member-uid" },
      action: "banMember",
      value: reason80,
      duration,
    }, "1", undefined, {
      available: true,
      actions: ["banMember"],
      maxBanDuration,
    });
  }

  assert.equal(fixtureState.issued.length, 3);
  assert.match(fixtureState.issued[0] ?? "", /^banclient clid=7 time=0 banreason=/);
  assert.match(fixtureState.issued[1] ?? "", /^banclient clid=7 time=1 banreason=/);
  assert.match(fixtureState.issued[2] ?? "", /^banclient clid=7 time=31536000 banreason=/);
});

test("member moderation rejects over-limit unknown and invalid ban durations", async () => {
  const fixtureState = fixture();

  await assert.rejects(executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 410,
    target: { kind: "member", id: 7, uid: "member-uid" },
    action: "banMember",
    value: "reason",
    duration: 11,
  }, "1", undefined, {
    available: true,
    actions: ["banMember"],
    maxBanDuration: 10,
  }), /exceeds the current client limit/);

  await assert.rejects(executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 411,
    target: { kind: "member", id: 7, uid: "member-uid" },
    action: "banMember",
    value: "reason",
    duration: 1,
  }, "1", undefined, {
    available: true,
    actions: ["banMember"],
    maxBanDuration: -1,
  }), /exceeds the current client limit/);

  for (const maxBanDuration of [undefined, 0]) {
    await assert.rejects(executeWorkspaceAction(fixtureState.client, {
      type: "itemAction",
      requestId: maxBanDuration === undefined ? 412 : 413,
      target: { kind: "member", id: 7, uid: "member-uid" },
      action: "banMember",
      value: "reason",
      duration: 0,
    }, "1", undefined, {
      available: true,
      actions: ["banMember"],
      ...(maxBanDuration === undefined ? {} : { maxBanDuration }),
    }), /Ban duration is unavailable/);
  }

  await assert.rejects(executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 414,
    target: { kind: "member", id: 7, uid: "member-uid" },
    action: "banMember",
    value: "reason",
    duration: -1,
  }, "1"), /Invalid ban duration/);

  await assert.rejects(executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 415,
    target: { kind: "member", id: 7, uid: "member-uid" },
    action: "banMember",
    value: "r".repeat(81),
    duration: 60,
  }, "1", undefined, {
    available: true,
    actions: ["banMember"],
    maxBanDuration: 60,
  }), /Invalid value for the TeamSpeak operation/);

  await assert.rejects(executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 416,
    target: { kind: "member", id: 7, uid: "member-uid" },
    action: "kickFromServer",
    value: "r".repeat(81),
  }, "1"), /Invalid value for the TeamSpeak operation/);

  assert.deepEqual(fixtureState.issued, []);
});

test("talk power request and cancellation use the native 50 character command contract", async () => {
  const issued: string[] = [];
  const client = {
    async execCommand(command: string) {
      issued.push(command);
    },
  } as unknown as Client;
  const target = { kind: "member" as const, id: 7, uid: "member-uid" };

  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 417,
    target,
    action: "requestTalkPower",
    value: "Please allow voice",
  }, "1");
  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 418,
    target,
    action: "requestTalkPower",
    value: "r".repeat(50),
  }, "1");
  await executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 419,
    target,
    action: "cancelTalkPower",
  }, "1");

  assert.deepEqual(issued, [
    "clientupdate client_talk_request=1 client_talk_request_msg=Please\\sallow\\svoice",
    `clientupdate client_talk_request=1 client_talk_request_msg=${"r".repeat(50)}`,
    "clientupdate client_talk_request=0 client_talk_request_msg=",
  ]);

  await assert.rejects(executeWorkspaceAction(client, {
    type: "itemAction",
    requestId: 420,
    target,
    action: "requestTalkPower",
    value: "r".repeat(51),
  }, "1"), /Invalid value for the TeamSpeak operation/);
  assert.equal(issued.length, 3);
});

test("legacy single-property channel edit actions remain available", async () => {
  const fixtureState = fixture();
  const permissions: WorkspacePermissions = { available: true, actions: ["renameChannel"] };
  const live = context([channel("1", "0")]);

  await executeWorkspaceAction(fixtureState.client, {
    type: "itemAction",
    requestId: 306,
    target: { kind: "channel", id: "1" },
    action: "renameChannel",
    value: "Legacy",
  }, "1", undefined, permissions, live);

  assert.deepEqual(fixtureState.issued, ["channeledit cid=1 channel_name=Legacy"]);
});
