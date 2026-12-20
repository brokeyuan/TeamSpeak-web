import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import {
  readGroupPermissionGroups,
  type GroupPermissionGroup,
  type GroupPermissionScope,
} from "./server-permissions.js";
import { cachedPermissionValues } from "./needed-permissions.js";
import { readVoiceRows } from "./voice-rows.js";

export type GroupManagementFailure = "invalid" | "denied" | "unavailable" | "outcomeUnknown";

export interface GroupManagementCapabilities {
  list: boolean;
  create: boolean;
  rename: boolean;
  delete: boolean;
  setDefault: boolean;
  setDefaultChannelAdmin: boolean;
  members: boolean;
  removeMembers: boolean;
}

export type GroupManagementAction =
  | { action: "create"; name: string }
  | { action: "rename"; groupId: string; name: string }
  | { action: "delete"; groupId: string }
  | { action: "setDefault"; groupId: string; field?: "server" | "channel" | "channelAdmin" }
  | { action: "removeMember"; groupId: string; databaseId: string };

export interface GroupManagementGroups {
  scope: GroupPermissionScope;
  capabilities: GroupManagementCapabilities;
  groups: GroupPermissionGroup[];
}

export interface GroupPermissionMember {
  databaseId: string;
  nickname?: string;
  uid?: string;
  channelId?: string;
}

export interface GroupManagementActionResult {
  capabilities: GroupManagementCapabilities;
  groupId?: string;
}

export interface GroupManagementMembersResult extends GroupManagementGroups {
  groupId: string;
  members: GroupPermissionMember[];
}

export class GroupManagementError extends Error {
  constructor(
    readonly failure: GroupManagementFailure,
    message: string,
  ) {
    super(message);
    this.name = "GroupManagementError";
  }
}

const maximumId = 0xffff_ffff_ffff_ffffn;
const positiveId = /^[1-9]\d{0,19}$/;
const controlCharacter = /[\u0000-\u001f\u007f]/;

const scopeConfig = {
  serverGroup: {
    idField: "sgid",
    create: "servergroupadd",
    rename: "servergrouprename",
    remove: "servergroupdel",
    members: "servergroupclientlist",
    defaultField: "virtualserver_default_server_group",
    listPermission: "b_virtualserver_servergroup_list",
    createPermission: "b_virtualserver_servergroup_create",
    deletePermission: "b_virtualserver_servergroup_delete",
    defaultPermission: "b_virtualserver_modify_default_servergroup",
    membersPermission: "b_virtualserver_servergroup_client_list",
    memberRemove: "servergroupdelclient",
    memberRemovePower: "i_group_member_remove_power",
  },
  channelGroup: {
    idField: "cgid",
    create: "channelgroupadd",
    rename: "channelgrouprename",
    remove: "channelgroupdel",
    members: "channelgroupclientlist",
    defaultField: "virtualserver_default_channel_group",
    channelAdminDefaultField: "virtualserver_default_channel_admin_group",
    listPermission: "b_virtualserver_channelgroup_list",
    createPermission: "b_virtualserver_channelgroup_create",
    deletePermission: "b_virtualserver_channelgroup_delete",
    defaultPermission: "b_virtualserver_modify_default_channelgroup",
    channelAdminDefaultPermission: "b_virtualserver_modify_default_channeladmingroup",
    membersPermission: "b_virtualserver_channelgroup_client_list",
  },
} as const;

const emptyCapabilities: GroupManagementCapabilities = Object.freeze({
  list: false,
  create: false,
  rename: false,
  delete: false,
  setDefault: false,
  setDefaultChannelAdmin: false,
  members: false,
  removeMembers: false,
});

interface CapabilitySnapshot {
  capabilities: GroupManagementCapabilities;
  memberRemovePower?: number;
}

function capabilitySnapshot(
  values: ReadonlyMap<string, number>,
  config: (typeof scopeConfig)[GroupPermissionScope],
): CapabilitySnapshot {
  const allowed = (name: string) => values.get(name) === 1;
  const memberRemovePower =
    "memberRemovePower" in config ? values.get(config.memberRemovePower) : undefined;
  return {
    capabilities: {
      list: allowed(config.listPermission),
      create: allowed(config.createPermission),
      rename: allowed(config.createPermission),
      delete: allowed(config.deletePermission),
      setDefault: allowed(config.defaultPermission),
      setDefaultChannelAdmin:
        "channelAdminDefaultPermission" in config &&
        allowed(config.channelAdminDefaultPermission),
      members: allowed(config.membersPermission),
      removeMembers: memberRemovePower !== undefined,
    },
    ...(memberRemovePower === undefined ? {} : { memberRemovePower }),
  };
}

function groupManagementError(failure: GroupManagementFailure, message: string): never {
  throw new GroupManagementError(failure, message);
}

function denied(error: unknown): boolean {
  return error instanceof ServerError && error.id === "2568";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function validateGroupManagementScope(value: unknown): GroupPermissionScope {
  if (value !== "serverGroup" && value !== "channelGroup") {
    groupManagementError("invalid", "Invalid TeamSpeak group scope");
  }
  return value;
}

function validateGroupId(value: unknown): string {
  if (typeof value !== "string" || !positiveId.test(value) || BigInt(value) > maximumId) {
    groupManagementError("invalid", "Invalid TeamSpeak group ID");
  }
  return value;
}

function validateGroupName(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > 128 ||
    value !== value.trim() ||
    controlCharacter.test(value)
  ) {
    groupManagementError("invalid", "Invalid TeamSpeak group name");
  }
  return value;
}

function validateAction(action: unknown): GroupManagementAction {
  if (!action || typeof action !== "object") {
    groupManagementError("invalid", "Invalid TeamSpeak group action");
  }
  const candidate = action as Record<string, unknown>;
  switch (candidate.action) {
    case "create":
      return { action: "create", name: validateGroupName(candidate.name) };
    case "rename":
      return {
        action: "rename",
        groupId: validateGroupId(candidate.groupId),
        name: validateGroupName(candidate.name),
      };
    case "delete":
      return { action: candidate.action, groupId: validateGroupId(candidate.groupId) };
    case "setDefault": {
      if (
        candidate.field !== undefined &&
        candidate.field !== "server" &&
        candidate.field !== "channel" &&
        candidate.field !== "channelAdmin"
      ) {
        return groupManagementError("invalid", "Invalid TeamSpeak default group field");
      }
      return {
        action: "setDefault",
        groupId: validateGroupId(candidate.groupId),
        ...(candidate.field === undefined ? {} : { field: candidate.field }),
      };
    }
    case "removeMember":
      return {
        action: "removeMember",
        groupId: validateGroupId(candidate.groupId),
        databaseId: validateGroupId(candidate.databaseId),
      };
    default:
      return groupManagementError("invalid", "Invalid TeamSpeak group action");
  }
}

function integer(value: string | undefined): number | undefined {
  if (value === undefined || !/^-?\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function ts3Integer(value: string | undefined): number | undefined {
  const parsed = integer(value);
  return parsed !== undefined && parsed >= -0x8000_0000 && parsed <= 0x7fff_ffff
    ? parsed
    : undefined;
}

function recordPermissionValues(
  values: Map<string, number>,
  rows: readonly Record<string, string>[],
): void {
  for (const row of rows) {
    const name = row["permsid"] ?? row["permname"];
    const value = ts3Integer(row["permvalue"]);
    if (name && value !== undefined) values.set(name, value);
  }
}

async function readCapabilitySnapshot(
  client: Client,
  scope: GroupPermissionScope,
): Promise<CapabilitySnapshot> {
  const config = scopeConfig[scope];
  const permissionNames: (string | undefined)[] = [
    config.listPermission,
    config.createPermission,
    config.deletePermission,
    config.defaultPermission,
    "channelAdminDefaultPermission" in config ? config.channelAdminDefaultPermission : undefined,
    config.membersPermission,
    "memberRemovePower" in config ? config.memberRemovePower : undefined,
  ];
  const names = permissionNames.filter((name): name is string => name !== undefined);
  const values = new Map<string, number>();
  const cached = await cachedPermissionValues(client, names, 150);
  if (cached) {
    for (const [name, value] of cached.byName) values.set(name, value);
  }
  const missing = names.filter(name => !values.has(name));
  if (!missing.length) {
    return capabilitySnapshot(values, config);
  }
  let rows: Record<string, string>[];
  try {
    rows = await client.execCommandWithResponse(
      "permget " + missing.map(name => "permsid=" + name).join("|"),
      3_500,
    );
  } catch (error) {
    if (!denied(error)) groupManagementError("unavailable", errorMessage(error));
    // TeamSpeak may reject a combined probe when any requested permission is
    // unavailable. Query the missing values separately so a known list
    // permission can still expose the native group workspace.
    rows = [];
    for (const name of missing) {
      try {
        rows.push(
          ...await client.execCommandWithResponse("permget permsid=" + name, 3_500),
        );
      } catch (permissionError) {
        if (!denied(permissionError)) {
          groupManagementError("unavailable", errorMessage(permissionError));
        }
      }
    }
  }
  recordPermissionValues(values, rows);
  return capabilitySnapshot(values, config);
}

async function readCapabilities(
  client: Client,
  scope: GroupPermissionScope,
): Promise<GroupManagementCapabilities> {
  return (await readCapabilitySnapshot(client, scope)).capabilities;
}

async function readServerGroupRemoveThreshold(
  client: Client,
  groupId: string,
  active: () => boolean,
): Promise<number | undefined> {
  if (!active()) groupManagementError("unavailable", "The TeamSpeak connection is no longer active");
  try {
    const groups = await readVoiceRows(client, "servergrouplist", 5_000);
    const group = groups.find(row => row["sgid"] === groupId);
    const metadataThreshold = ts3Integer(
      group?.["n_member_remp"] ?? group?.["n_member_removep"],
    );
    if (metadataThreshold !== undefined) return metadataThreshold;
  } catch (error) {
    if (denied(error)) groupManagementError("denied", "Insufficient client permissions");
  }
  let rows: Record<string, string>[];
  try {
    rows = await readVoiceRows(
      client,
      buildCommand("servergrouppermlist", { sgid: groupId }) + " -permsid",
      3_500,
    );
  } catch (error) {
    if (denied(error)) groupManagementError("denied", "Insufficient client permissions");
    return undefined;
  }
  const row = rows.find(candidate =>
    candidate["permsid"] === "i_group_needed_member_remove_power" ||
    candidate["permname"] === "i_group_needed_member_remove_power"
  );
  return ts3Integer(row?.["permvalue"]);
}

function canRemoveMembers(power: number | undefined, threshold: number | undefined): boolean {
  return power !== undefined && threshold !== undefined && power >= threshold;
}

async function readDefaultServerGroup(
  client: Client,
  active: () => boolean,
): Promise<string> {
  if (!active()) groupManagementError("unavailable", "The TeamSpeak connection is no longer active");
  let rows: Record<string, string>[];
  try {
    rows = await client.execCommandWithResponse("serverinfo", 3_500);
  } catch (error) {
    groupManagementError("unavailable", errorMessage(error));
  }
  const groupId = rows[0]?.["virtualserver_default_server_group"];
  if (groupId === undefined || !positiveId.test(groupId) || BigInt(groupId) > maximumId) {
    groupManagementError("unavailable", "TeamSpeak did not return the default server group");
  }
  return groupId;
}

export async function readGroupManagementGroups(
  client: Client,
  rawScope: unknown,
): Promise<GroupManagementGroups> {
  const scope = validateGroupManagementScope(rawScope);
  const capabilities = await readCapabilities(client, scope);
  if (!capabilities.list) {
    return { scope, capabilities, groups: [] };
  }
  const groups = await readGroupPermissionGroups(client, scope);
  return { scope, capabilities, groups };
}

function requires(action: GroupManagementAction, capabilities: GroupManagementCapabilities): boolean {
  switch (action.action) {
    case "create":
      return capabilities.create;
    case "rename":
      return capabilities.rename;
    case "delete":
      return capabilities.delete;
    case "setDefault":
      return action.field === "channelAdmin"
        ? capabilities.setDefaultChannelAdmin
        : capabilities.setDefault;
    case "removeMember":
      return capabilities.removeMembers;
  }
}

async function executeMutation(
  client: Client,
  command: string,
  active: () => boolean,
): Promise<Record<string, string>[]> {
  if (!active()) groupManagementError("unavailable", "The TeamSpeak connection is no longer active");
  try {
    return await client.execCommandWithResponse(command, 5_000);
  } catch (error) {
    if (denied(error)) groupManagementError("denied", "Insufficient client permissions");
    groupManagementError("outcomeUnknown", errorMessage(error));
  }
}

export async function operateGroupManagementAction(
  client: Client,
  rawScope: unknown,
  rawAction: unknown,
  active: () => boolean = () => true,
): Promise<GroupManagementActionResult> {
  const scope = validateGroupManagementScope(rawScope);
  const action = validateAction(rawAction);
  const deferredCapabilityProbe = action.action === "rename" || action.action === "delete";
  let snapshot = deferredCapabilityProbe
    ? { capabilities: emptyCapabilities }
    : await readCapabilitySnapshot(client, scope);
  let capabilities = snapshot.capabilities;
  if (!active()) groupManagementError("unavailable", "The TeamSpeak connection is no longer active");
  if (!deferredCapabilityProbe && !requires(action, capabilities)) {
    groupManagementError("denied", "Insufficient client permissions");
  }

  const config = scopeConfig[scope];
  if (action.action === "removeMember") {
    if (scope === "serverGroup") {
      const defaultGroup = await readDefaultServerGroup(client, active);
      if (action.groupId === defaultGroup) {
        groupManagementError("denied", "The default server group cannot be managed here");
      }
    }
    const threshold = scope === "serverGroup"
      ? await readServerGroupRemoveThreshold(client, action.groupId, active)
      : undefined;
    if (!canRemoveMembers(snapshot.memberRemovePower, threshold)) {
      groupManagementError("denied", "Insufficient client permissions");
    }
    await executeMutation(
      client,
      buildCommand("servergroupdelclient", {
        sgid: action.groupId,
        cldbid: action.databaseId,
      }),
      active,
    );
    return { capabilities, groupId: action.groupId };
  }
  if (action.action === "create") {
    const rows = await executeMutation(
      client,
      buildCommand(config.create, { name: action.name, type: "1" }),
      active,
    );
    const possibleId = rows[0]?.[config.idField];
    let groupId: string | undefined;
    if (possibleId !== undefined) {
      try {
        groupId = validateGroupId(possibleId);
      } catch {
        groupId = undefined;
      }
    }
    return { capabilities, ...(groupId === undefined ? {} : { groupId }) };
  }

  if (action.action === "rename") {
    await executeMutation(
      client,
      buildCommand(config.rename, { [config.idField]: action.groupId, name: action.name }),
      active,
    );
  } else if (action.action === "delete") {
    await executeMutation(
      client,
      buildCommand(config.remove, { [config.idField]: action.groupId, force: "1" }),
      active,
    );
  } else {
    const field = action.action === "setDefault"
      ? action.field ?? (scope === "serverGroup" ? "server" : "channel")
      : undefined;
    if (field === "server" && scope !== "serverGroup") {
      groupManagementError("invalid", "Invalid TeamSpeak default group field");
    }
    if (field !== "server" && scope !== "channelGroup") {
      groupManagementError("invalid", "Invalid TeamSpeak default group field");
    }
    const fieldName = field === "server"
      ? scopeConfig.serverGroup.defaultField
      : field === "channelAdmin"
        ? scopeConfig.channelGroup.channelAdminDefaultField
        : scopeConfig.channelGroup.defaultField;
    await executeMutation(
      client,
      buildCommand("serveredit", { [fieldName]: action.groupId }),
      active,
    );
  }
  if (deferredCapabilityProbe) {
    try {
      snapshot = await readCapabilitySnapshot(client, scope);
    } catch {
      snapshot = { capabilities: emptyCapabilities };
    }
    capabilities = snapshot.capabilities;
  }
  return { capabilities, groupId: action.groupId };
}

function minimalText(value: string | undefined, maximumLength: number): string | undefined {
  if (
    value === undefined ||
    value.length < 1 ||
    value.length > maximumLength ||
    value !== value.trim() ||
    controlCharacter.test(value)
  ) {
    return undefined;
  }
  return value;
}

function validMemberId(value: string | undefined): value is string {
  return value !== undefined && positiveId.test(value) && BigInt(value) <= maximumId;
}

async function executeMemberList(
  client: Client,
  scope: GroupPermissionScope,
  groupId: string,
  active: () => boolean,
): Promise<Record<string, string>[]> {
  if (!active()) groupManagementError("unavailable", "The TeamSpeak connection is no longer active");
  const config = scopeConfig[scope];
  const command = buildCommand(config.members, { [config.idField]: groupId }) +
    (scope === "serverGroup" ? " -names" : "");
  try {
    return await readVoiceRows(client, command, 5_000, { allowEmpty: true });
  } catch (error) {
    if (denied(error)) groupManagementError("denied", "Insufficient client permissions");
    groupManagementError("unavailable", errorMessage(error));
  }
}

async function clientDatabaseDetails(
  client: Client,
  databaseId: string,
  cache: Map<string, { nickname?: string; uid?: string }>,
): Promise<{ nickname?: string; uid?: string }> {
  const cached = cache.get(databaseId);
  if (cached) return cached;
  let details: { nickname?: string; uid?: string } = {};
  try {
    const rows = await client.execCommandWithResponse(`clientdbinfo cldbid=${databaseId}`, 3_500);
    const row = rows[0];
    details = {
      ...(minimalText(row?.["client_nickname"], 255) ? { nickname: row["client_nickname"] } : {}),
      ...(minimalText(row?.["client_unique_identifier"], 128)
        ? { uid: row["client_unique_identifier"] }
        : {}),
    };
  } catch {
    details = {};
  }
  cache.set(databaseId, details);
  return details;
}

export async function readGroupManagementMembers(
  client: Client,
  rawScope: unknown,
  rawGroupId: unknown,
  active: () => boolean = () => true,
): Promise<GroupManagementMembersResult> {
  const scope = validateGroupManagementScope(rawScope);
  const groupId = validateGroupId(rawGroupId);
  const snapshot = await readCapabilitySnapshot(client, scope);
  let capabilities = snapshot.capabilities;
  if (!active()) groupManagementError("unavailable", "The TeamSpeak connection is no longer active");
  if (!capabilities.members) {
    groupManagementError("denied", "Insufficient client permissions");
  }
  if (scope === "serverGroup") {
    const defaultGroup = await readDefaultServerGroup(client, active);
    if (groupId === defaultGroup) {
      groupManagementError("denied", "The default server group cannot be managed here");
    }
    const threshold = await readServerGroupRemoveThreshold(client, groupId, active);
    capabilities = {
      ...capabilities,
      removeMembers: canRemoveMembers(snapshot.memberRemovePower, threshold),
    };
  }

  const groups = capabilities.list
    ? await readGroupPermissionGroups(client, scope).catch(() => [])
    : [];
  const rows = await executeMemberList(client, scope, groupId, active);
  const config = scopeConfig[scope];
  const details = new Map<string, { nickname?: string; uid?: string }>();
  const members = new Map<string, GroupPermissionMember>();

  for (const row of rows) {
    const rowGroupId = row[config.idField];
    if (rowGroupId !== undefined && rowGroupId !== groupId) continue;
    const databaseId = row["cldbid"];
    if (!validMemberId(databaseId)) continue;
    const possibleChannelId = scope === "channelGroup" ? row["cid"] : undefined;
    const channelId = possibleChannelId === undefined ? undefined : validMemberId(possibleChannelId)
      ? possibleChannelId
      : undefined;
    if (scope === "channelGroup" && possibleChannelId !== undefined && channelId === undefined) continue;

    const rowNickname = minimalText(row["client_nickname"], 255);
    const rowUid = minimalText(row["client_unique_identifier"], 128);
    const info = rowNickname
      ? { nickname: rowNickname, ...(rowUid === undefined ? {} : { uid: rowUid }) }
      : await clientDatabaseDetails(client, databaseId, details);
    const member: GroupPermissionMember = {
      databaseId,
      ...(info.nickname === undefined ? {} : { nickname: info.nickname }),
      ...(info.uid === undefined ? {} : { uid: info.uid }),
      ...(channelId === undefined ? {} : { channelId }),
    };
    members.set(databaseId + "\0" + (channelId ?? ""), member);
  }

  return {
    scope,
    groupId,
    capabilities,
    groups,
    members: [...members.values()].sort((left, right) => {
      const byNickname = (left.nickname ?? "").localeCompare(right.nickname ?? "");
      if (byNickname !== 0) return byNickname;
      const byId = BigInt(left.databaseId) - BigInt(right.databaseId);
      return byId < 0n ? -1 : byId > 0n ? 1 : 0;
    }),
  };
}
