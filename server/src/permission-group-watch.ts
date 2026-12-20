import type {
  GroupPermissionCatalogs,
  GroupPermissionGroup,
} from "./server-permissions.js";

export interface PermissionGroupCatalogChanges {
  groups: boolean;
  defaults: boolean;
  groupListPermissions: boolean;
  listPermissions: boolean;
}

export interface PermissionGroupWatchErrorPolicy {
  stop: boolean;
  delayMs: number;
  catalogUnavailable: boolean;
}

function groupWithoutDefaults(
  group: GroupPermissionGroup,
): Omit<GroupPermissionGroup, "isDefault" | "isChannelAdminDefault" | "defaultGroupIds"> {
  const {
    isDefault: _isDefault,
    isChannelAdminDefault: _isChannelAdminDefault,
    defaultGroupIds: _defaultGroupIds,
    ...ordinary
  } = group;
  return ordinary;
}

function ordinaryCatalogSignature(groups: GroupPermissionGroup[]): string {
  return JSON.stringify(groups.map(groupWithoutDefaults));
}

function defaultGroupState(catalogs: GroupPermissionCatalogs) {
  const defaultGroupIds =
    catalogs.defaultGroupIds ??
    catalogs.server.find(group => group.defaultGroupIds !== undefined)?.defaultGroupIds ??
    catalogs.channel.find(group => group.defaultGroupIds !== undefined)?.defaultGroupIds;
  if (defaultGroupIds !== undefined) {
    return {
      server: defaultGroupIds.defaultServerGroup,
      channel: defaultGroupIds.defaultChannelGroup,
      channelAdmin: defaultGroupIds.defaultChannelAdminGroup,
    };
  }
  return {
    server: catalogs.server.find(group => group.isDefault === true)?.id ?? null,
    channel: catalogs.channel.find(group => group.isDefault === true)?.id ?? null,
    channelAdmin:
      catalogs.channel.find(group => group.isChannelAdminDefault === true)?.id ?? null,
  };
}

function defaultsSignature(catalogs: GroupPermissionCatalogs): string {
  return JSON.stringify(defaultGroupState(catalogs));
}

function listPermissionsSignature(catalogs: GroupPermissionCatalogs): string | undefined {
  if (catalogs.listPermissions === undefined) return undefined;
  return JSON.stringify(catalogs.listPermissions);
}

function groupListPermissionsSignature(
  catalogs: GroupPermissionCatalogs,
): string | undefined {
  if (catalogs.groupListPermissions === undefined) return undefined;
  return JSON.stringify(catalogs.groupListPermissions);
}

export function permissionGroupCatalogChanges(
  previous: GroupPermissionCatalogs,
  next: GroupPermissionCatalogs,
): PermissionGroupCatalogChanges {
  const previousGroupListPermissions = groupListPermissionsSignature(previous);
  const nextGroupListPermissions = groupListPermissionsSignature(next);
  const previousListPermissions = listPermissionsSignature(previous);
  const nextListPermissions = listPermissionsSignature(next);
  return {
    groups:
      ordinaryCatalogSignature(previous.server) !== ordinaryCatalogSignature(next.server) ||
      ordinaryCatalogSignature(previous.channel) !== ordinaryCatalogSignature(next.channel),
    defaults:
      previous.defaultsAvailable !== false &&
      next.defaultsAvailable !== false &&
      defaultsSignature(previous) !== defaultsSignature(next),
    groupListPermissions:
      previousGroupListPermissions !== undefined &&
      nextGroupListPermissions !== undefined &&
      previousGroupListPermissions !== nextGroupListPermissions,
    listPermissions:
      previousListPermissions !== undefined &&
      nextListPermissions !== undefined &&
      previousListPermissions !== nextListPermissions,
  };
}

export function permissionGroupCatalogSignature(catalogs: GroupPermissionCatalogs): string {
  return JSON.stringify({
    groups: {
      server: catalogs.server.map(groupWithoutDefaults),
      channel: catalogs.channel.map(groupWithoutDefaults),
    },
    defaults: defaultGroupState(catalogs),
    groupListPermissions: catalogs.groupListPermissions ?? null,
    listPermissions: catalogs.listPermissions ?? null,
  });
}

/**
 * A failed catalogue read must not be retried at the normal cadence forever.
 * TS3 returns code 2568 when the list permission is denied and code 524 when
 * the voice client has crossed its flood threshold. A denied directory must
 * stay watched so that permission recovery can restore the workspace.
 */
export function permissionGroupWatchErrorPolicy(
  error: unknown,
): PermissionGroupWatchErrorPolicy {
  const text = error instanceof Error ? error.message : String(error);
  if (/\bid=2568\b|\binsufficient (?:client )?permissions\b/i.test(text)) {
    return { stop: false, delayMs: 30_000, catalogUnavailable: true };
  }
  if (/\bid=524\b|\bclient is flooding\b/i.test(text)) {
    return { stop: false, delayMs: 30_000, catalogUnavailable: false };
  }
  return { stop: false, delayMs: 5_000, catalogUnavailable: false };
}
