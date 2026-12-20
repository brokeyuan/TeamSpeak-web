import assert from "node:assert/strict";
import test from "node:test";
import {
  PERMISSION_GROUP_KIND,
  filterPermissionGroupMembers,
  filterPermissionGroups,
  normalizePermissionGroupDefaultIds,
  permissionGroupActionAvailability,
  permissionGroupBadges,
  permissionGroupDefaultFlags,
  permissionGroupDefaultIdsFromGroups,
  permissionCapabilityEnabled,
  permissionGroupMemberButtonLabel,
  PERMISSION_ROW_ACTIVATION,
  permissionRowActivation,
  permissionRowMenu,
  permissionRowValueKind,
  permissionCopyLanguage,
  permissionGroupSections,
  sortPermissionGroups,
} from "../public/js/permission-group-model.js";
import { localizedPermissionDescription } from "../public/js/permission-labels.js";

test("groups use native sort ID then numeric ID ordering", () => {
  const groups = [
    { id: "20", name: "Twenty", sortId: "10" },
    { id: "3", name: "Three", sortId: "2" },
    { id: "7", name: "Seven", sortId: "10" },
  ];
  assert.deepEqual(filterPermissionGroups(groups).map(group => group.id), ["3", "7", "20"]);
});

test("group sorting is shared by navigation and preserves large numeric IDs", () => {
  const groups = [
    { id: "9007199254740994", name: "Later ID", sortId: "10" },
    { id: "3", name: "Same sort first", sortId: "2" },
    { id: "3", name: "Updated same sort first", sortId: "2" },
    { id: "9007199254740993", name: "Earlier ID", sortId: "10" },
    { id: "12", name: "Same sort later", sortId: "2" },
    { id: "4", name: "First sort", sortId: "1" },
  ];

  assert.deepEqual(sortPermissionGroups(groups).map(group => group.id), [
    "4",
    "3",
    "12",
    "9007199254740993",
    "9007199254740994",
  ]);
  assert.equal(
    sortPermissionGroups(groups).find(group => group.id === "3")?.name,
    "Updated same sort first",
    "a later catalogue row replaces a stale row for the same native group id",
  );
  assert.deepEqual(groups.map(group => group.sortId), ["10", "2", "2", "10", "2", "1"]);
});

test("group search ignores case and only matches names", () => {
  const groups = [
    { id: "1", name: "Moderators", sortId: "0" },
    { id: "2", name: "Senior Members", sortId: "1" },
  ];
  assert.deepEqual(filterPermissionGroups(groups, "MOD").map(group => group.id), ["1"]);
  assert.deepEqual(filterPermissionGroups(groups, "2"), []);
  assert.deepEqual(filterPermissionGroups(groups, " MEMBERS ").map(group => group.id), []);
  assert.deepEqual(filterPermissionGroups(groups, " members").map(group => group.id), ["2"]);
  assert.deepEqual(filterPermissionGroups(groups, " ").map(group => group.id), ["2"]);
});

test("server and channel default badges follow native meaning", () => {
  assert.deepEqual(permissionGroupBadges({ isDefault: true }, "serverGroup"), ["Server Guests"]);
  assert.deepEqual(
    permissionGroupBadges({ isDefault: true, isChannelAdminDefault: true }, "channelGroup"),
    ["Channel Admins"],
  );
  assert.deepEqual(permissionGroupBadges({ isDefault: true }, "channelGroup"), ["Channel Guests"]);
});

test("authoritative server-snapshot group IDs override stale catalogue booleans", () => {
  const defaultGroupIds = {
    available: true,
    defaultServerGroup: "6",
    defaultChannelGroup: "8",
    defaultChannelAdminGroup: "9",
  };

  assert.equal(permissionGroupDefaultFlags(
    { id: "7", isDefault: true },
    "serverGroup",
    defaultGroupIds,
  ).serverGuest, false);
  assert.equal(permissionGroupDefaultFlags(
    { id: "6", isDefault: false },
    "serverGroup",
    defaultGroupIds,
  ).serverGuest, true);
  assert.deepEqual(permissionGroupBadges(
    { id: "9", isDefault: true, isChannelAdminDefault: false },
    "channelGroup",
    {},
    defaultGroupIds,
  ), ["Channel Admins"]);
  assert.deepEqual(permissionGroupBadges(
    { id: "8", isDefault: false },
    "channelGroup",
    {},
    defaultGroupIds,
  ), ["Channel Guests"]);
});

test("default group IDs are recovered from the authoritative catalogue payload", () => {
  const defaultGroupIds = {
    available: true,
    defaultServerGroup: "61",
    defaultChannelGroup: "81",
    defaultChannelAdminGroup: "91",
  };
  assert.deepEqual(
    permissionGroupDefaultIdsFromGroups([
      { id: "61", defaultGroupIds },
      { id: "81", defaultGroupIds },
    ]),
    defaultGroupIds,
  );
  assert.deepEqual(normalizePermissionGroupDefaultIds({
    defaultGroupIds: {
      available: false,
      defaultServerGroup: "61",
      defaultChannelGroup: "81",
      defaultChannelAdminGroup: "91",
    },
  }), {
    available: false,
    defaultServerGroup: "61",
    defaultChannelGroup: "81",
    defaultChannelAdminGroup: "91",
  });
});

test("permission capabilities fail closed unless the native value is one", () => {
  assert.equal(permissionCapabilityEnabled(() => {}, true), true);
  assert.equal(permissionCapabilityEnabled(() => {}, false), false);
  assert.equal(permissionCapabilityEnabled(() => {}, 1), false);
  assert.equal(permissionCapabilityEnabled(() => {}, undefined), false);
  assert.equal(permissionCapabilityEnabled(undefined, true), false);
});

test("default actions and members are capability-gated", () => {
  assert.deepEqual(permissionGroupActionAvailability(
    { id: "4", isDefault: false },
    "serverGroup",
    { rename: true, delete: true, setDefaultServerGroup: true, listServerGroupMembers: true },
  ), {
    rename: true,
    delete: true,
    setServerGuest: true,
    setChannelGuest: false,
    setChannelAdmin: false,
    members: true,
  });
  assert.equal(permissionGroupActionAvailability(
    { id: "1", isDefault: true },
    "serverGroup",
    { rename: true, delete: true, setDefaultServerGroup: true, listServerGroupMembers: true },
  ).members, false);
  assert.deepEqual(permissionGroupActionAvailability(
    { id: "6", isDefault: false },
    "serverGroup",
    { rename: true, delete: true, setDefaultServerGroup: true, listServerGroupMembers: true },
    {
      available: true,
      defaultServerGroup: "6",
      defaultChannelGroup: "8",
      defaultChannelAdminGroup: "9",
    },
  ), {
    rename: true,
    delete: true,
    setServerGuest: false,
    setChannelGuest: false,
    setChannelAdmin: false,
    members: false,
  });
});

test("sections expose both scopes and independent create capabilities", () => {
  const sections = permissionGroupSections({
    serverGroups: [{ id: "1", name: "Server", sortId: "0" }],
    channelGroups: [{ id: "2", name: "Channel", sortId: "0" }],
    serverCapabilities: { create: true },
    channelCapabilities: { create: false },
    query: "cha",
  });
  assert.equal(sections[0].kind, PERMISSION_GROUP_KIND.server);
  assert.equal(sections[0].groups.length, 0);
  assert.equal(sections[0].canCreate, true);
  assert.equal(sections[1].groups[0].name, "Channel");
  assert.equal(sections[1].canCreate, false);
});

test("member search uses case-sensitive nickname substring and exact UID", () => {
  const members = [
    { databaseId: "8", nickname: "alice", uid: "uid-a" },
    { databaseId: "2", nickname: "Alice", uid: "uid-b" },
    { databaseId: "3", nickname: "Bob", uid: "uid-c" },
  ];
  assert.deepEqual(
    filterPermissionGroupMembers(members, "Alice").map(member => member.databaseId),
    ["2"],
  );
  assert.deepEqual(
    filterPermissionGroupMembers(members, "uid-c").map(member => member.databaseId),
    ["3"],
  );
  assert.deepEqual(
    filterPermissionGroupMembers(members).map(member => member.databaseId),
    ["8", "2", "3"],
  );
});

test("members button reports the loaded member count", () => {
  assert.equal(permissionGroupMemberButtonLabel(12), "Members (12)");
  assert.equal(permissionGroupMemberButtonLabel(-1), "Members (0)");
});

test("permission copy language maps normalized tags to table keys", () => {
  assert.equal(permissionCopyLanguage("zh-Hans"), "zh");
  assert.equal(permissionCopyLanguage("zh-Hant"), "zh");
  assert.equal(permissionCopyLanguage("zh_Hans"), "zh");
  assert.equal(permissionCopyLanguage("en"), "en");
  assert.equal(permissionCopyLanguage("de-DE"), "de");
  assert.equal(permissionCopyLanguage(""), "en");
  assert.equal(permissionCopyLanguage(undefined), "en");
});

test("permission descriptions resolve from the localized catalog", () => {
  const labels = {
    en: { i_client_talk_power: "Client Talk Power" },
    zh: { i_client_talk_power: "客户端发言权限", b_client_join_server: "加入服务器" },
  };
  assert.equal(
    localizedPermissionDescription(labels, "zh-Hans", "i_client_talk_power"),
    "客户端发言权限",
  );
  assert.equal(
    localizedPermissionDescription(labels, "zh_Hans", "b_client_join_server"),
    "加入服务器",
  );
  assert.equal(
    localizedPermissionDescription(labels, "de-DE", "i_client_talk_power"),
    "Client Talk Power",
  );
  assert.equal(
    localizedPermissionDescription(labels, "zh-Hans", "unknown_permission", "fallback"),
    "fallback",
  );
  assert.equal(localizedPermissionDescription(null, "zh-Hans", "x", ""), "");
});

test("permission row menu follows the native granted server-group order", () => {
  const copy = {
    removePermission: "Remove Permission",
    copyName: "Copy Permission Name",
    addNegateFlag: "Add Negate Flag",
    removeNegateFlag: "Remove Negate Flag",
    addSkipFlag: "Add Skip Flag",
    removeSkipFlag: "Remove Skip Flag",
  };
  assert.deepEqual(
    permissionRowMenu(
      { id: "i_channel_needed_join_power", value: 50, negated: false, skip: true },
      { scope: PERMISSION_GROUP_KIND.server, copy },
    ),
    [
      {
        kind: "remove",
        label: "Remove Permission",
        icon: "delete",
        destructive: true,
      },
      {
        kind: "negate",
        label: "Add Negate Flag",
        icon: "permission_negate",
        destructive: false,
      },
      {
        kind: "skip",
        label: "Remove Skip Flag",
        icon: "permission_skip",
        destructive: false,
      },
      {
        kind: "copy",
        label: "Copy Permission Name",
        icon: "item_copy",
        destructive: false,
      },
    ],
  );
});

test("read-only permission rows keep only the native copy action", () => {
  const copy = {
    addPermission: "Add Permission",
    removePermission: "Remove Permission",
    copyName: "Copy Permission Name",
  };
  assert.deepEqual(
    permissionRowMenu(
      { id: "i_channel_needed_join_power", value: 1, negated: false, skip: false },
      { scope: "serverGroup", copy, editable: false },
    ),
    [{
      kind: "copy",
      label: "Copy Permission Name",
      icon: "item_copy",
      destructive: false,
    }],
  );
});

test("permission row menu follows native grant and scope rules", () => {
  const copy = { addPermission: "Add Permission", copyName: "Copy Permission Name" };
  assert.deepEqual(
    permissionRowMenu(
      { id: "b_client_join_server", value: null },
      { scope: PERMISSION_GROUP_KIND.server, copy },
    ).map(action => action.kind),
    ["add", "copy"],
  );
  assert.deepEqual(
    permissionRowMenu(
      { id: "i_channel_needed_join_power", value: 50 },
      { scope: PERMISSION_GROUP_KIND.channel, copy: {
        ...copy,
        removePermission: "Remove Permission",
      } },
    ).map(action => action.kind),
    ["remove", "copy"],
  );
  assert.deepEqual(
    permissionRowMenu(
      { id: "i_channel_needed_join_power", value: 50 },
      { scope: PERMISSION_GROUP_KIND.server, copy },
    ).map(action => action.kind),
    ["remove", "negate", "skip", "copy"],
  );
});

test("permission row activation follows the native value type order", () => {
  assert.equal(permissionRowValueKind({ id: "b_client_join_server" }), "boolean");
  assert.equal(permissionRowValueKind({ id: "i_icon_id", valueKind: "integer" }), "icon");
  assert.equal(permissionRowValueKind({ id: "i_client_talk_power", valueKind: "power" }), "power");
  assert.equal(permissionRowValueKind({ id: "i_channel_needed_join_power" }), "power");
  assert.equal(permissionRowValueKind({ id: "i_client_note" }), "integer");
  assert.equal(permissionRowValueKind({ id: "i_foo" }), "integer");
  assert.equal(permissionRowValueKind({ id: "" }), "none");
  assert.equal(permissionRowValueKind({ id: "x_client_power" }), "none");
  assert.equal(permissionRowValueKind({ id: "x_client_unknown" }), "none");

  assert.equal(permissionRowActivation({
    id: "i_client_talk_power",
    value: 23,
  }), PERMISSION_ROW_ACTIVATION.none);
  assert.equal(permissionRowActivation({
    id: "b_client_join_server",
    value: null,
  }), PERMISSION_ROW_ACTIVATION.add);
  assert.equal(permissionRowActivation({
    id: "i_icon_id",
    value: null,
  }), PERMISSION_ROW_ACTIVATION.selectIcon);
  assert.equal(permissionRowActivation({
    id: "i_client_talk_power",
    value: null,
  }), PERMISSION_ROW_ACTIVATION.edit);
  assert.equal(permissionRowActivation({
    id: "x_client_unknown",
    value: null,
  }), PERMISSION_ROW_ACTIVATION.none);
});
