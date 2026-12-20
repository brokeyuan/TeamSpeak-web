import assert from "node:assert/strict";
import test from "node:test";
import { serverMenuCapabilitiesFromValues } from "./server-menu-capabilities.js";

test("derives the native server menu capabilities from cached permissions", () => {
  const capabilities = serverMenuCapabilitiesFromValues(new Map([
    ["b_virtualserver_servergroup_permission_list", 1],
    ["b_client_ban_list", 1],
    ["b_virtualserver_token_use", 1],
    ["b_virtualserver_modify_temporary_passwords_own", 1],
    ["b_icon_manage", 0],
    ["b_virtualserver_client_dblist", 1],
    ["b_virtualserver_servergroup_list", 1],
    ["b_virtualserver_channelgroup_list", 1],
  ]));
  assert.deepEqual(capabilities, {
    serverPermissions: true,
    serverBans: true,
    privilegeKeys: false,
    usePrivilegeKey: true,
    temporaryPasswords: true,
    serverIcons: false,
    clientList: true,
    serverSnapshots: true,
  });
});

test("keeps every management action hidden when a permission snapshot is unavailable", () => {
  assert.deepEqual(serverMenuCapabilitiesFromValues(new Map()), {
    serverPermissions: false,
    serverBans: false,
    privilegeKeys: false,
    usePrivilegeKey: false,
    temporaryPasswords: false,
    serverIcons: false,
    clientList: false,
    serverSnapshots: false,
  });
});

test("requires positive token_use permission to expose Use Privilege Key", () => {
  const managementOnly = serverMenuCapabilitiesFromValues(new Map([
    ["b_virtualserver_token_list", 1],
    ["b_virtualserver_token_add", 1],
    ["b_virtualserver_token_use", 0],
  ]));
  assert.equal(managementOnly.privilegeKeys, true);
  assert.equal(managementOnly.usePrivilegeKey, false);

  const usable = serverMenuCapabilitiesFromValues(new Map([
    ["b_virtualserver_token_use", 2],
  ]));
  assert.equal(usable.privilegeKeys, false);
  assert.equal(usable.usePrivilegeKey, true);
});
