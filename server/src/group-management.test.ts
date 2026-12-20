import assert from "node:assert/strict";
import test from "node:test";
import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import {
  GroupManagementError,
  operateGroupManagementAction,
  readGroupManagementGroups,
  readGroupManagementMembers,
} from "./group-management.js";
import type { GroupPermissionScope } from "./server-permissions.js";
import { attachVoiceRows } from "./voice-rows.js";
import { attachWelcomeCapture } from "./welcome.js";

type Row = Record<string, string>;

const permissions = {
  serverGroup: {
    list: "b_virtualserver_servergroup_list",
    create: "b_virtualserver_servergroup_create",
    delete: "b_virtualserver_servergroup_delete",
    setDefault: "b_virtualserver_modify_default_servergroup",
    setDefaultChannelAdmin: "",
    members: "b_virtualserver_servergroup_client_list",
    removeMembers: "i_group_member_remove_power",
  },
  channelGroup: {
    list: "b_virtualserver_channelgroup_list",
    create: "b_virtualserver_channelgroup_create",
    delete: "b_virtualserver_channelgroup_delete",
    setDefault: "b_virtualserver_modify_default_channelgroup",
    setDefaultChannelAdmin: "b_virtualserver_modify_default_channeladmingroup",
    members: "b_virtualserver_channelgroup_client_list",
    removeMembers: "",
  },
} as const;

const defaultServerInfo = {
  virtualserver_default_server_group: "1",
  virtualserver_default_channel_group: "8",
  virtualserver_default_channel_admin_group: "6",
};

function permissionRows(
  scope: GroupPermissionScope,
  denied: readonly (keyof typeof permissions.serverGroup)[] = [],
  values: Partial<Record<keyof typeof permissions.serverGroup, number>> = {},
): Row[] {
  const deniedNames = new Set(denied.map(key => permissions[scope][key]));
  return Object.values(permissions[scope]).map(name => ({
    permsid: name,
    permvalue: deniedNames.has(name)
      ? (name.startsWith("i_") ? "-1" : "0")
      : String(Object.entries(values).find(([key]) =>
        permissions[scope][key as keyof typeof permissions.serverGroup] === name
      )?.[1] ?? 1),
  }));
}

function fixture(respond: (
  command: string,
  feed: (packet: string) => void,
) => Promise<Row[] | void>) {
  const issued: string[] = [];
  let fake: Client;
  const feed = (text: string) => fake.handler.onPacket?.({
    id: 0,
    clientID: 7,
    generationID: 0,
    receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from(text),
  } as Packet);
  fake = {
    handler: {},
    async execCommandWithResponse(command: string) {
      issued.push(command);
      return await respond(command, feed) ?? [];
    },
  } as unknown as Client;
  attachWelcomeCapture(fake, {
    onChannels() {},
    onServerInfo() {},
    onClientEnter() {},
    onClientMoved() {},
  });
  return { client: fake, issued };
}

test("group capabilities use TS6 permissions and preserve native group order and defaults", async () => {
  const { client, issued } = fixture(async (command, feed) => {
    if (command.startsWith("permget ")) return permissionRows("serverGroup");
    if (command === "servergrouplist") {
      feed("notifyservergrouplist sgid=20 type=1 name=Later sortid=20");
      feed("notifyservergrouplist sgid=7 type=1 name=First sortid=10");
      feed("notifyservergrouplist sgid=6 type=1 name=Guest sortid=10 iconid=4294967295");
      feed("notifyservergrouplist sgid=99 type=0 name=Query sortid=1");
      return;
    }
    if (command === "serverinfo") {
      return [{
        virtualserver_default_server_group: "6",
        virtualserver_default_channel_admin_group: "9",
      }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const result = await readGroupManagementGroups(client, "serverGroup");
  assert.deepEqual(result.capabilities, {
    list: true,
    create: true,
    rename: true,
    delete: true,
    setDefault: true,
    setDefaultChannelAdmin: false,
    members: true,
    removeMembers: true,
  });
  assert.equal(
    issued[0],
    "permget permsid=b_virtualserver_servergroup_list" +
    "|permsid=b_virtualserver_servergroup_create" +
    "|permsid=b_virtualserver_servergroup_delete" +
    "|permsid=b_virtualserver_modify_default_servergroup" +
    "|permsid=b_virtualserver_servergroup_client_list" +
    "|permsid=i_group_member_remove_power",
  );
  assert.deepEqual(result.groups.map(group => [
    group.id,
    group.name,
    group.isDefault === true,
    group.iconId,
  ]), [
    ["6", "Guest", true, 4_294_967_295],
    ["7", "First", false, undefined],
    ["20", "Later", false, undefined],
  ]);
});

test("missing capabilities fail closed before any group or mutation command", async () => {
  const { client, issued } = fixture(async command => {
    if (command.startsWith("permget ")) return [];
    throw new Error(`Unexpected command: ${command}`);
  });

  const result = await readGroupManagementGroups(client, "channelGroup");
  assert.deepEqual(result.capabilities, {
    list: false,
    create: false,
    rename: false,
    delete: false,
    setDefault: false,
    setDefaultChannelAdmin: false,
    members: false,
    removeMembers: false,
  });
  assert.deepEqual(result.groups, []);
  await assert.rejects(
    operateGroupManagementAction(client, "channelGroup", { action: "create", name: "Ops" }),
    error => error instanceof GroupManagementError && error.failure === "denied",
  );
  assert.equal(issued.length, 2, issued.join("\n"));
  assert.ok(issued.every(command => command.startsWith("permget ")));
});

test("a denied combined probe keeps capabilities that are readable alone", async () => {
  const { client, issued } = fixture(async (command, feed) => {
    if (command.startsWith("permget ")) {
      if (command.includes("|")) throw new ServerError("2568", "insufficient client permissions");
      if (command === "permget permsid=b_virtualserver_channelgroup_list") {
        return [{ permsid: "b_virtualserver_channelgroup_list", permvalue: "1" }];
      }
      throw new ServerError("2568", "insufficient client permissions");
    }
    if (command === "channelgrouplist") {
      feed("notifychannelgrouplist cgid=9 type=1 name=Role sortid=1");
      return;
    }
    if (command === "serverinfo") {
      return [{
        virtualserver_default_channel_group: "8",
        virtualserver_default_channel_admin_group: "6",
      }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const result = await readGroupManagementGroups(client, "channelGroup");
  assert.equal(result.capabilities.list, true);
  assert.equal(result.capabilities.create, false);
  assert.equal(result.capabilities.members, false);
  assert.deepEqual(result.groups.map(group => group.id), ["9"]);
  assert.ok(issued.filter(command => command.startsWith("permget ")).length > 1);
});

test("ordinary group rename and deletion follow the native renderer and let TS3 enforce permission", async () => {
  const { client, issued } = fixture(async command => {
    if (command.startsWith("permget ")) return [];
    if (command === "servergrouprename sgid=6 name=Renamed\\sGuests") return [];
    if (command === "servergroupdel sgid=6 force=1") return [];
    throw new Error(`Unexpected command: ${command}`);
  });

  await operateGroupManagementAction(
    client,
    "serverGroup",
    { action: "rename", groupId: "6", name: "Renamed Guests" },
  );
  const result = await operateGroupManagementAction(
    client,
    "serverGroup",
    { action: "delete", groupId: "6" },
  );
  assert.equal(result.capabilities.delete, false);
  assert.equal(issued.length, 4);
  assert.equal(issued[0], "servergrouprename sgid=6 name=Renamed\\sGuests");
  assert.match(issued[1] ?? "", /^permget /);
  assert.equal(issued[2], "servergroupdel sgid=6 force=1");
  assert.match(issued[3] ?? "", /^permget /);
});

test("a failed post-mutation capability probe cannot turn a committed rename into an error", async () => {
  const { client, issued } = fixture(async command => {
    if (command === "servergrouprename sgid=7 name=Renamed") return [];
    if (command.startsWith("permget ")) {
      throw new Error("capability probe unavailable");
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const result = await operateGroupManagementAction(
    client,
    "serverGroup",
    { action: "rename", groupId: "7", name: "Renamed" },
  );

  assert.equal(result.groupId, "7");
  assert.equal(result.capabilities.list, false);
  assert.equal(issued[0], "servergrouprename sgid=7 name=Renamed");
  assert.match(issued[1] ?? "", /^permget /);
});

test("server rejection of group deletion maps to a denied result", async () => {
  const { client, issued } = fixture(async command => {
    if (command.startsWith("permget ")) return [];
    if (command === "channelgroupdel cgid=9 force=1") {
      throw new ServerError("2568", "insufficient client permissions");
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  await assert.rejects(
    operateGroupManagementAction(
      client,
      "channelGroup",
      { action: "delete", groupId: "9" },
    ),
    error => error instanceof GroupManagementError && error.failure === "denied",
  );
  assert.deepEqual(issued, ["channelgroupdel cgid=9 force=1"]);
});

test("group actions map to native TS3 commands and create ordinary groups", async () => {
  const { client, issued } = fixture(async command => {
    if (command.startsWith("permget ")) {
      return permissionRows(command.includes("channelgroup") ? "channelGroup" : "serverGroup");
    }
    if (command.startsWith("servergroupadd ")) return [{ sgid: "41" }];
    if (command.startsWith("channelgroupadd ")) return [{ cgid: "52" }];
    return [];
  });

  const serverCreate = await operateGroupManagementAction(
    client,
    "serverGroup",
    { action: "create", name: "Ops Team" },
  );
  const channelCreate = await operateGroupManagementAction(
    client,
    "channelGroup",
    { action: "create", name: "Stage Crew" },
  );
  await operateGroupManagementAction(
    client,
    "channelGroup",
    { action: "rename", groupId: "9", name: "Renamed Channel" },
  );
  await operateGroupManagementAction(
    client,
    "serverGroup",
    { action: "delete", groupId: "6" },
  );
  await operateGroupManagementAction(
    client,
    "channelGroup",
    { action: "delete", groupId: "9" },
  );
  await operateGroupManagementAction(
    client,
    "channelGroup",
    { action: "setDefault", groupId: "9" },
  );
  await operateGroupManagementAction(
    client,
    "channelGroup",
    { action: "setDefault", groupId: "9", field: "channelAdmin" },
  );
  await operateGroupManagementAction(
    client,
    "serverGroup",
    { action: "setDefault", groupId: "6" },
  );

  assert.equal(serverCreate.groupId, "41");
  assert.equal(channelCreate.groupId, "52");
  assert.deepEqual(issued.filter(command => !command.startsWith("permget ")), [
    "servergroupadd name=Ops\\sTeam type=1",
    "channelgroupadd name=Stage\\sCrew type=1",
    "channelgrouprename cgid=9 name=Renamed\\sChannel",
    "servergroupdel sgid=6 force=1",
    "channelgroupdel cgid=9 force=1",
    "serveredit virtualserver_default_channel_group=9",
    "serveredit virtualserver_default_channel_admin_group=9",
    "serveredit virtualserver_default_server_group=6",
  ]);
});

test("member lists stay inside the requested group and expose only minimal client details", async () => {
  const { client, issued } = fixture(async command => {
    if (command.startsWith("permget ")) return permissionRows("serverGroup", ["list"]);
    if (command === "serverinfo") return [defaultServerInfo];
    if (command === "servergrouplist") {
      return [{ sgid: "6", n_member_remp: "0" }];
    }
    if (command === "servergroupclientlist sgid=6 -names") {
      return [
        {
          sgid: "6",
          cldbid: "12",
          client_nickname: "Alice",
          client_unique_identifier: "uid-alice",
          connection_client_ip: "secret",
        },
        {
          sgid: "7",
          cldbid: "13",
          client_nickname: "Other",
          client_unique_identifier: "uid-other",
        },
      ];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const result = await readGroupManagementMembers(client, "serverGroup", "6");
  assert.equal(result.groupId, "6");
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.members, [{
    databaseId: "12",
    nickname: "Alice",
    uid: "uid-alice",
  }]);
  assert.deepEqual(issued.filter(command => !command.startsWith("permget ")), [
    "serverinfo",
    "servergrouplist",
    "servergroupclientlist sgid=6 -names",
  ]);
});

test("server group members are read from the notifications the SDK omits", async () => {
  let feed: (name: string, row: Row) => void;
  const issued: string[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      issued.push(command);
      if (command.startsWith("permget ")) {
        return permissionRows("serverGroup", ["list"]);
      }
      if (command === "serverinfo") return [defaultServerInfo];
      if (command === "servergrouplist") {
        feed("notifyservergrouplist", { sgid: "6", n_member_remp: "0" });
        return [];
      }
      if (command === "servergroupclientlist sgid=6 -names") {
        feed("notifyservergroupclientlist", {
          sgid: "6",
          cldbid: "12",
          client_nickname: "Alice",
          client_unique_identifier: "uid-alice",
        });
        return [];
      }
      throw new Error(`Unexpected command: ${command}`);
    },
  } as unknown as Client;
  feed = attachVoiceRows(client);

  const result = await readGroupManagementMembers(client, "serverGroup", "6");
  assert.deepEqual(result.members, [{
    databaseId: "12",
    nickname: "Alice",
    uid: "uid-alice",
  }]);
  assert.deepEqual(issued.filter(command => !command.startsWith("permget ")), [
    "serverinfo",
    "servergrouplist",
    "servergroupclientlist sgid=6 -names",
  ]);
});

test("channel group members keep channel context and resolve only nickname and uid", async () => {
  const { client, issued } = fixture(async command => {
    if (command.startsWith("permget ")) return permissionRows("channelGroup", ["list"]);
    if (command === "channelgroupclientlist cgid=9") {
      return [
        { cgid: "9", cid: "2", cldbid: "21" },
        { cgid: "8", cid: "3", cldbid: "22" },
      ];
    }
    if (command === "clientdbinfo cldbid=21") {
      return [{
        client_nickname: "Bob",
        client_unique_identifier: "uid-bob",
        connection_client_ip: "secret",
      }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const result = await readGroupManagementMembers(client, "channelGroup", "9");
  assert.deepEqual(result.members, [{
    databaseId: "21",
    nickname: "Bob",
    uid: "uid-bob",
    channelId: "2",
  }]);
  assert.deepEqual(issued.filter(command => !command.startsWith("permget ")), [
    "channelgroupclientlist cgid=9",
    "clientdbinfo cldbid=21",
  ]);
});

test("members permission is required and malformed input fails before commands", async () => {
  const denied = fixture(async command => {
    if (command.startsWith("permget ")) return permissionRows("serverGroup", ["members"]);
    throw new Error(`Unexpected command: ${command}`);
  });
  await assert.rejects(
    readGroupManagementMembers(denied.client, "serverGroup", "6"),
    error => error instanceof GroupManagementError && error.failure === "denied",
  );
  assert.equal(denied.issued.length, 1, denied.issued.join("\n"));

  const invalid = fixture(async command => {
    throw new Error(`Unexpected command: ${command}`);
  });
  await assert.rejects(
    readGroupManagementGroups(invalid.client, "not-a-scope"),
    /Invalid TeamSpeak group scope/,
  );
  await assert.rejects(
    operateGroupManagementAction(
      invalid.client,
      "serverGroup",
      { action: "setDefault", groupId: "0" },
    ),
    /Invalid TeamSpeak group ID/,
  );
  await assert.rejects(
    operateGroupManagementAction(
      invalid.client,
      "channelGroup",
      { action: "rename", groupId: "9", name: "bad\nname" },
    ),
    /Invalid TeamSpeak group name/,
  );
  await assert.rejects(
    readGroupManagementMembers(invalid.client, "serverGroup", "0"),
    /Invalid TeamSpeak group ID/,
  );
  assert.deepEqual(invalid.issued, []);
});

test("server group member removal uses the native command and remove permission", async () => {
  for (const [power, threshold, expected] of [
    [10, 10, true],
    [20, 10, true],
    [9, 10, false],
  ] as const) {
    const candidate = fixture(async command => {
      if (command.startsWith("permget ")) {
        return permissionRows("serverGroup", [], { removeMembers: power });
      }
      if (command === "serverinfo") return [defaultServerInfo];
      if (command === "servergrouplist") {
        return [{ sgid: "6", n_member_remp: String(threshold) }];
      }
      if (command === "servergroupdelclient sgid=6 cldbid=12") return [];
      throw new Error(`Unexpected command: ${command}`);
    });

    if (expected) {
      const result = await operateGroupManagementAction(
        candidate.client,
        "serverGroup",
        { action: "removeMember", groupId: "6", databaseId: "12" },
      );
      assert.equal(result.groupId, "6");
      assert.equal(result.capabilities.removeMembers, true);
    } else {
      await assert.rejects(
        operateGroupManagementAction(
          candidate.client,
          "serverGroup",
          { action: "removeMember", groupId: "6", databaseId: "12" },
        ),
        error => error instanceof GroupManagementError && error.failure === "denied",
      );
    }
  }

  const allowed = fixture(async command => {
    if (command.startsWith("permget ")) {
      return permissionRows("serverGroup", [], { removeMembers: 20 });
    }
    if (command === "serverinfo") return [defaultServerInfo];
    if (command === "servergrouplist") {
      return [{ sgid: "6", n_member_remp: "10" }];
    }
    if (command === "servergroupdelclient sgid=6 cldbid=12") return [];
    throw new Error(`Unexpected command: ${command}`);
  });

  const result = await operateGroupManagementAction(
    allowed.client,
    "serverGroup",
    { action: "removeMember", groupId: "6", databaseId: "12" },
  );
  assert.equal(result.groupId, "6");
  assert.equal(result.capabilities.removeMembers, true);
  assert.deepEqual(allowed.issued.filter(command => !command.startsWith("permget ")), [
    "serverinfo",
    "servergrouplist",
    "servergroupdelclient sgid=6 cldbid=12",
  ]);

  const denied = fixture(async command => {
    if (command.startsWith("permget ")) {
      return permissionRows("serverGroup", [], { removeMembers: 5 });
    }
    if (command === "serverinfo") return [defaultServerInfo];
    if (command === "servergrouplist") {
      return [{ sgid: "6", n_member_remp: "10" }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });
  await assert.rejects(
    operateGroupManagementAction(
      denied.client,
      "serverGroup",
      { action: "removeMember", groupId: "6", databaseId: "12" },
    ),
    error => error instanceof GroupManagementError && error.failure === "denied",
  );
  assert.deepEqual(denied.issued.filter(command => !command.startsWith("permget ")), [
    "serverinfo",
    "servergrouplist",
  ]);

  const channel = fixture(async command => {
    if (command.startsWith("permget ")) return permissionRows("channelGroup");
    throw new Error(`Unexpected command: ${command}`);
  });
  await assert.rejects(
    operateGroupManagementAction(
      channel.client,
      "channelGroup",
      { action: "removeMember", groupId: "9", databaseId: "12" },
    ),
    error => error instanceof GroupManagementError && error.failure === "denied",
  );
  assert.deepEqual(channel.issued.filter(command => !command.startsWith("permget ")), []);
});

test("member removal fails closed when the target threshold cannot be read", async () => {
  for (const thresholdRows of [undefined, []]) {
    const candidate = fixture(async command => {
      if (command.startsWith("permget ")) {
        return permissionRows("serverGroup", [], { removeMembers: 50 });
      }
      if (command === "serverinfo") return [defaultServerInfo];
      if (command === "servergrouplist") return [];
      if (command === "servergrouppermlist sgid=6 -permsid") {
        if (thresholdRows === undefined) throw new Error("permission list unavailable");
        return thresholdRows;
      }
      throw new Error(`Unexpected command: ${command}`);
    });
    await assert.rejects(
      operateGroupManagementAction(
        candidate.client,
        "serverGroup",
        { action: "removeMember", groupId: "6", databaseId: "12" },
      ),
      error => error instanceof GroupManagementError && error.failure === "denied",
    );
    assert.deepEqual(
      candidate.issued.filter(command => !command.startsWith("permget ")),
      ["serverinfo", "servergrouplist", "servergrouppermlist sgid=6 -permsid"],
    );
  }
});

test("group member details expose removal only when the target threshold is satisfied", async () => {
  const { client } = fixture(async command => {
    if (command.startsWith("permget ")) {
      return permissionRows("serverGroup", ["list"], { removeMembers: 19 });
    }
    if (command === "serverinfo") return [defaultServerInfo];
    if (command === "servergrouplist") {
      return [{ sgid: "6", n_member_remp: "20" }];
    }
    if (command === "servergroupclientlist sgid=6 -names") {
      return [{ sgid: "6", cldbid: "12", client_nickname: "Alice" }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });
  const result = await readGroupManagementMembers(client, "serverGroup", "6");
  assert.equal(result.capabilities.removeMembers, false);
  assert.equal(result.members.length, 1);
});

test("default server group member management is rejected on the backend", async () => {
  const members = fixture(async command => {
    if (command.startsWith("permget ")) return permissionRows("serverGroup", [], { removeMembers: 100 });
    if (command === "serverinfo") return [defaultServerInfo];
    throw new Error(`Unexpected command: ${command}`);
  });
  await assert.rejects(
    readGroupManagementMembers(members.client, "serverGroup", "1"),
    error => error instanceof GroupManagementError && error.failure === "denied",
  );
  assert.deepEqual(members.issued.slice(1), ["serverinfo"]);

  const removal = fixture(async command => {
    if (command.startsWith("permget ")) return permissionRows("serverGroup", [], { removeMembers: 100 });
    if (command === "serverinfo") return [defaultServerInfo];
    throw new Error(`Unexpected command: ${command}`);
  });
  await assert.rejects(
    operateGroupManagementAction(
      removal.client,
      "serverGroup",
      { action: "removeMember", groupId: "1", databaseId: "12" },
    ),
    error => error instanceof GroupManagementError && error.failure === "denied",
  );
  assert.deepEqual(removal.issued.slice(1), ["serverinfo"]);
});

test("member remove powers use signed TS3 integers", async () => {
  for (const [power, threshold, expected] of [
    [-1, -1, true],
    [-2, -1, false],
    [0, -1, true],
    [-0x8000_0000, -0x8000_0000, true],
    [0x7fff_ffff, -0x8000_0000, true],
  ] as const) {
    const candidate = fixture(async command => {
      if (command.startsWith("permget ")) {
        return permissionRows("serverGroup", [], { removeMembers: power });
      }
      if (command === "serverinfo") return [defaultServerInfo];
      if (command === "servergrouplist") {
        return [{ sgid: "6", n_member_remp: String(threshold) }];
      }
      if (command === "servergroupdelclient sgid=6 cldbid=12") return [];
      throw new Error(`Unexpected command: ${command}`);
    });
    const operation = operateGroupManagementAction(
      candidate.client,
      "serverGroup",
      { action: "removeMember", groupId: "6", databaseId: "12" },
    );
    if (expected) {
      await operation;
      assert.equal(candidate.issued.includes("servergroupdelclient sgid=6 cldbid=12"), true);
    } else {
      await assert.rejects(
        operation,
        error => error instanceof GroupManagementError && error.failure === "denied",
      );
      assert.equal(candidate.issued.includes("servergroupdelclient sgid=6 cldbid=12"), false);
    }
  }
});

test("empty member lists are a successful empty state", async () => {
  const { client } = fixture(async command => {
    if (command.startsWith("permget ")) return permissionRows("serverGroup", ["list"]);
    if (command === "serverinfo") return [defaultServerInfo];
    if (command === "servergrouplist") return [{ sgid: "6", n_member_remp: "0" }];
    if (command === "servergroupclientlist sgid=6 -names") return [];
    throw new Error(`Unexpected command: ${command}`);
  });
  const result = await readGroupManagementMembers(client, "serverGroup", "6");
  assert.deepEqual(result.members, []);
});

test("capability transport failures are unavailable rather than permission denied", async () => {
  const { client } = fixture(async command => {
    if (command.startsWith("permget ")) throw new Error("TeamSpeak connection initialization timed out");
    throw new Error(`Unexpected command: ${command}`);
  });
  await assert.rejects(
    readGroupManagementGroups(client, "serverGroup"),
    error => error instanceof GroupManagementError && error.failure === "unavailable",
  );
});
