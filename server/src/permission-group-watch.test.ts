import assert from "node:assert/strict";
import test from "node:test";
import {
  permissionGroupCatalogChanges,
  permissionGroupCatalogSignature,
  permissionGroupWatchErrorPolicy,
} from "./permission-group-watch.js";
import type { GroupPermissionCatalogs } from "./server-permissions.js";

function catalogs(): GroupPermissionCatalogs {
  return {
    server: [
      { id: "6", name: "Guest", sortId: "10", isDefault: true, neededMemberRemovePower: 50 },
      { id: "7", name: "Member", sortId: "20", iconId: 1 },
    ],
    channel: [
      { id: "8", name: "Channel Guest", sortId: "10", isDefault: true },
      { id: "9", name: "Channel Admin", sortId: "20", isChannelAdminDefault: true },
    ],
  };
}

test("stable permission catalogs produce no synthetic change", () => {
  const current = catalogs();
  assert.deepEqual(permissionGroupCatalogChanges(current, structuredClone(current)), {
    groups: false,
    defaults: false,
    groupListPermissions: false,
    listPermissions: false,
  });
  assert.equal(
    permissionGroupCatalogSignature(current),
    permissionGroupCatalogSignature(structuredClone(current)),
  );
});

test("group creates, renames, order and threshold edits invalidate only groups", () => {
  for (const mutate of [
    (value: GroupPermissionCatalogs) => value.server.push({ id: "10", name: "New" }),
    (value: GroupPermissionCatalogs) => { value.channel[0]!.name = "Renamed"; },
    (value: GroupPermissionCatalogs) => { value.server[0]!.neededMemberRemovePower = 75; },
    (value: GroupPermissionCatalogs) => { value.server.reverse(); },
  ]) {
    const next = catalogs();
    mutate(next);
    assert.deepEqual(permissionGroupCatalogChanges(catalogs(), next), {
      groups: true,
      defaults: false,
      groupListPermissions: false,
      listPermissions: false,
    });
  }
});

test("default server and channel group changes invalidate only defaults", () => {
  const serverDefault = catalogs();
  serverDefault.server[0]!.isDefault = false;
  serverDefault.server[1]!.isDefault = true;
  assert.deepEqual(permissionGroupCatalogChanges(catalogs(), serverDefault), {
    groups: false,
    defaults: true,
    groupListPermissions: false,
    listPermissions: false,
  });

  const channelDefaults = catalogs();
  channelDefaults.channel[0]!.isDefault = false;
  channelDefaults.channel[0]!.isChannelAdminDefault = true;
  assert.deepEqual(permissionGroupCatalogChanges(catalogs(), channelDefaults), {
    groups: false,
    defaults: true,
    groupListPermissions: false,
    listPermissions: false,
  });
});

test("default ids alone invalidate defaults without a duplicate group refresh", () => {
  const oldDefaultGroupIds = {
    available: true as const,
    defaultServerGroup: "6",
    defaultChannelGroup: "8",
    defaultChannelAdminGroup: "9",
  };
  const newDefaultGroupIds = {
    ...oldDefaultGroupIds,
    defaultServerGroup: "7",
  };
  const previous = catalogs();
  previous.defaultGroupIds = oldDefaultGroupIds;
  previous.server.forEach(group => {
    group.defaultGroupIds = oldDefaultGroupIds;
  });
  previous.channel.forEach(group => {
    group.defaultGroupIds = oldDefaultGroupIds;
  });

  const next = structuredClone(previous);
  next.defaultGroupIds = newDefaultGroupIds;
  next.server.forEach(group => {
    group.defaultGroupIds = newDefaultGroupIds;
  });
  next.channel.forEach(group => {
    group.defaultGroupIds = newDefaultGroupIds;
  });

  assert.deepEqual(permissionGroupCatalogChanges(previous, next), {
    groups: false,
    defaults: true,
    groupListPermissions: false,
    listPermissions: false,
  });

  const ordinaryChange = structuredClone(next);
  ordinaryChange.server[1]!.name = "Renamed member";
  assert.deepEqual(permissionGroupCatalogChanges(next, ordinaryChange), {
    groups: true,
    defaults: false,
    groupListPermissions: false,
    listPermissions: false,
  });
});

test("an unavailable defaults snapshot cannot produce a synthetic defaults event", () => {
  const unavailable = catalogs();
  unavailable.defaultsAvailable = false;
  assert.deepEqual(permissionGroupCatalogChanges(catalogs(), unavailable), {
    groups: false,
    defaults: false,
    groupListPermissions: false,
    listPermissions: false,
  });
  assert.deepEqual(permissionGroupCatalogChanges(unavailable, catalogs()), {
    groups: false,
    defaults: false,
    groupListPermissions: false,
    listPermissions: false,
  });
});

test("directory access changes invalidate only the directory control", () => {
  const previous = catalogs();
  previous.groupListPermissions = { serverGroup: true, channelGroup: true };
  const next = structuredClone(previous);
  next.groupListPermissions = { serverGroup: false, channelGroup: true };

  assert.deepEqual(permissionGroupCatalogChanges(previous, next), {
    groups: false,
    defaults: false,
    groupListPermissions: true,
    listPermissions: false,
  });
});

test("list permission changes invalidate the report without a catalogue refresh", () => {
  const previous = catalogs();
  previous.listPermissions = { serverGroup: true, channelGroup: false };
  const next = structuredClone(previous);
  next.listPermissions = { serverGroup: false, channelGroup: true };

  assert.deepEqual(permissionGroupCatalogChanges(previous, next), {
    groups: false,
    defaults: false,
    groupListPermissions: false,
    listPermissions: true,
  });
  assert.notEqual(
    permissionGroupCatalogSignature(previous),
    permissionGroupCatalogSignature(next),
  );
});

test("an unavailable list-permission snapshot cannot produce a synthetic event", () => {
  const previous = catalogs();
  previous.listPermissions = { serverGroup: true, channelGroup: true };

  assert.deepEqual(permissionGroupCatalogChanges(previous, catalogs()), {
    groups: false,
    defaults: false,
    groupListPermissions: false,
    listPermissions: false,
  });
  assert.deepEqual(permissionGroupCatalogChanges(catalogs(), previous), {
    groups: false,
    defaults: false,
    groupListPermissions: false,
    listPermissions: false,
  });
});

test("keeps watching denied catalogue reads so recovery is observable", () => {
  assert.deepEqual(
    permissionGroupWatchErrorPolicy(
      new Error("TeamSpeak server error: insufficient client permissions (id=2568)"),
    ),
    { stop: false, delayMs: 30_000, catalogUnavailable: true },
  );
});

test("backs off after TS3 flood prevention without dropping the watch", () => {
  assert.deepEqual(
    permissionGroupWatchErrorPolicy(
      new Error("TeamSpeak server error: client is flooding (id=524)"),
    ),
    { stop: false, delayMs: 30_000, catalogUnavailable: false },
  );
});

test("uses a bounded retry delay for transient catalogue failures", () => {
  assert.deepEqual(
    permissionGroupWatchErrorPolicy(new Error("TeamSpeak response timed out")),
    { stop: false, delayMs: 5_000, catalogUnavailable: false },
  );
});
