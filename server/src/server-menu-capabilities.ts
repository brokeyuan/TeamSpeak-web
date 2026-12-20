import type { Client } from "@honeybbq/teamspeak-client";
import { cachedPermissionValues } from "./needed-permissions.js";
import type { ServerMenuCapabilities } from "./protocol.js";

const permissionNames = [
  "b_virtualserver_servergroup_permission_list",
  "b_virtualserver_channelgroup_permission_list",
  "b_client_ban_list",
  "b_virtualserver_token_list",
  "b_virtualserver_token_add",
  "b_virtualserver_token_use",
  "b_virtualserver_modify_temporary_passwords",
  "b_virtualserver_modify_temporary_passwords_own",
  "b_icon_manage",
  "b_virtualserver_client_dblist",
  "b_virtualserver_servergroup_list",
  "b_virtualserver_channelgroup_list",
] as const;

export function serverMenuCapabilitiesFromValues(
  values: ReadonlyMap<string, number>,
): ServerMenuCapabilities {
  const enabled = (name: string) => values.get(name) === 1;
  return {
    serverPermissions:
      enabled("b_virtualserver_servergroup_permission_list") ||
      enabled("b_virtualserver_channelgroup_permission_list"),
    serverBans: enabled("b_client_ban_list"),
    privilegeKeys:
      enabled("b_virtualserver_token_list") ||
      enabled("b_virtualserver_token_add"),
    usePrivilegeKey: (values.get("b_virtualserver_token_use") ?? 0) > 0,
    temporaryPasswords:
      enabled("b_virtualserver_modify_temporary_passwords") ||
      enabled("b_virtualserver_modify_temporary_passwords_own"),
    serverIcons: enabled("b_icon_manage"),
    clientList: enabled("b_virtualserver_client_dblist"),
    serverSnapshots:
      enabled("b_virtualserver_servergroup_list") &&
      enabled("b_virtualserver_channelgroup_list"),
  };
}

/**
 * The native TS6 server context menu reads resolved values from
 * PermissionManager. Use the same cached notification source so opening the
 * menu does not consume the voice connection's TS3 anti-flood budget.
 */
export async function readServerMenuCapabilities(client: Client): Promise<ServerMenuCapabilities> {
  const snapshot = await cachedPermissionValues(client, permissionNames, 250, true);
  return serverMenuCapabilitiesFromValues(snapshot?.byName ?? new Map());
}
