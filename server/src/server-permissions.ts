import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import {
  cachedPermissionCatalog,
  cachedPermissionValues,
} from "./needed-permissions.js";
import { readVoiceRows } from "./voice-rows.js";

export type GroupPermissionScope = "serverGroup" | "channelGroup";
export type PermissionValueKind = "boolean" | "integer" | "power" | "icon";

export interface PermissionCategory {
  key: string;
  order: number;
  root: string;
  section: string | null;
}

export interface GroupPermissionCatalogRow {
  id: string;
  name: string;
  description: string;
  numericId?: number;
  order: number;
  category: PermissionCategory;
  valueKind: PermissionValueKind;
  grantPermission: string;
}

export interface GroupPermissionRow extends GroupPermissionCatalogRow {
  value: number | null;
  negated: boolean;
  skip: boolean;
  editable: boolean;
}

export interface GroupPermissionEdit {
  id: string;
  value: number | null;
  negated?: boolean;
  skip?: boolean;
}

export interface GroupPermissionReport {
  scope: GroupPermissionScope;
  groupId: string;
  canList: boolean;
  editable: boolean;
  supportsFlags: boolean;
  groupModifyPower?: number;
  neededGroupModifyPower?: number;
  permissionModifyPower?: number;
  categories: PermissionCategory[];
  rows: GroupPermissionRow[];
}

export interface ChannelPermissionTarget {
  channelId: string;
}

export interface ChannelPermissionReport {
  target: ChannelPermissionTarget;
  canList: boolean;
  editable: boolean;
  supportsFlags: false;
  canModifyChannel: boolean;
  channelModifyPower?: number;
  neededChannelModifyPower?: number;
  channelPermissionModifyPower?: number;
  neededChannelPermissionModifyPower?: number;
  permissionModifyPower?: number;
  categories: PermissionCategory[];
  rows: GroupPermissionRow[];
}

export interface GroupPermissionGroup {
  id: string;
  name: string;
  sortId?: string;
  iconId?: number;
  neededMemberRemovePower?: number;
  isDefault?: boolean;
  isChannelAdminDefault?: boolean;
  defaultGroupIds?: GroupPermissionDefaultIds;
}

export interface GroupPermissionDefaultIds {
  available: true;
  defaultServerGroup: string | null;
  defaultChannelGroup: string | null;
  defaultChannelAdminGroup: string | null;
}

export interface GroupPermissionCatalogs {
  server: GroupPermissionGroup[];
  channel: GroupPermissionGroup[];
  defaultsAvailable?: boolean;
  defaultGroupIds?: GroupPermissionDefaultIds;
  groupListPermissions?: {
    serverGroup: boolean;
    channelGroup: boolean;
  };
  listPermissions?: {
    serverGroup: boolean;
    channelGroup: boolean;
  };
}

export interface GroupPermissionCatalogControlState {
  groupListPermissions: {
    serverGroup: boolean;
    channelGroup: boolean;
  };
  listPermissions: {
    serverGroup: boolean;
    channelGroup: boolean;
  };
}

interface RawPermission {
  id: string;
  description: string;
  numericId?: number;
  rawOrder: number;
}

interface PermissionCatalog {
  permissions: RawPermission[];
  groupEndIds: number[];
}

interface AssignedPermission {
  id: string;
  value: number;
  negated: boolean;
  skip: boolean;
}

const permissionName = /^[a-z][a-z0-9_]{0,127}$/;
const positiveId = /^[1-9]\d{0,19}$/;
const signedInteger = /^-?\d+$/;
const maximumGroupId = 0xffff_ffff_ffff_ffffn;
const catalogCache = new WeakMap<Client, Promise<PermissionCatalog>>();

const scopeConfig = {
  serverGroup: {
    id: "sgid",
    list: "servergrouppermlist",
    add: "servergroupaddperm",
    remove: "servergroupdelperm",
    listPermission: "b_virtualserver_servergroup_permission_list",
    groupsPermission: "b_virtualserver_servergroup_list",
    groups: "servergrouplist",
    defaultField: "virtualserver_default_server_group",
  },
  channelGroup: {
    id: "cgid",
    list: "channelgrouppermlist",
    add: "channelgroupaddperm",
    remove: "channelgroupdelperm",
    listPermission: "b_virtualserver_channelgroup_permission_list",
    groupsPermission: "b_virtualserver_channelgroup_list",
    groups: "channelgrouplist",
    defaultField: "virtualserver_default_channel_group",
  },
} as const;

const permissionModifyNames = [
  "b_permission_modify_power_ignore",
  "i_group_modify_power",
  "i_permission_modify_power",
] as const;

/**
 * This is the category sequence used by the TS6 permission tree. Index zero is
 * a root itself, and the remaining entries are child sections.
 */
const categorySequence = [
  ["global", null],
  ["global", "information"],
  ["global", "virtualServerManagement"],
  ["global", "administration"],
  ["global", "settings"],
  ["virtualServer", null],
  ["virtualServer", "information"],
  ["virtualServer", "administration"],
  ["virtualServer", "settings"],
  ["channel", null],
  ["channel", "information"],
  ["channel", "create"],
  ["channel", "modify"],
  ["channel", "delete"],
  ["channel", "access"],
  ["group", null],
  ["group", "information"],
  ["group", "create"],
  ["group", "modify"],
  ["group", "delete"],
  ["client", null],
  ["client", "information"],
  ["client", "administration"],
  ["client", "basic"],
  ["client", "modify"],
  ["fileTransfer", null],
] as const satisfies readonly (readonly [string, string | null])[];

function integer(value: string | undefined): number | undefined {
  if (value === undefined || !signedInteger.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function permissionFlag(value: string | undefined): boolean {
  if (value === undefined || value === "0") return false;
  if (value === "1") return true;
  throw new Error("TeamSpeak returned an invalid group permission flag");
}

function assertScope(scope: GroupPermissionScope): asserts scope is GroupPermissionScope {
  if (scope !== "serverGroup" && scope !== "channelGroup") {
    throw new Error("Invalid TeamSpeak group permission scope");
  }
}

function groupId(value: string): string {
  if (!positiveId.test(value) || BigInt(value) > maximumGroupId) {
    throw new Error("Invalid TeamSpeak group ID");
  }
  return value;
}

function channelId(value: string): string {
  if (!positiveId.test(value) || BigInt(value) > maximumGroupId) {
    throw new Error("Invalid TeamSpeak channel ID");
  }
  return value;
}

function validPermissionName(value: string): string {
  if (!permissionName.test(value)) throw new Error("Invalid TeamSpeak permission");
  return value;
}

function splitWire(value: string | undefined): string[] {
  return value ? value.split("|").filter(Boolean) : [];
}

function categoryFor(index: number): PermissionCategory {
  const known = categorySequence[index];
  if (known) {
    const [root, section] = known;
    return {
      key: "category:" + index,
      order: index,
      root,
      section,
    };
  }
  return {
    key: "uncategorized:" + index,
    order: index,
    root: "uncategorized",
    section: null,
  };
}

function valueKind(name: string): PermissionValueKind {
  if (name === "i_icon_id") return "icon";
  if (name.startsWith("b_")) return "boolean";
  if (name.startsWith("i_") && name.endsWith("_power")) return "power";
  return "integer";
}

function grantPermission(name: string): string {
  // Grant permissions edit the value they describe. Other permissions use the
  // corresponding i_needed_modify_power_* permission as their grant power.
  if (name.startsWith("i_needed_modify_power_")) return name;
  return "i_needed_modify_power_" + name.slice(2);
}

function catalogFrom(rows: Record<string, string>[]): PermissionCatalog {
  const permissions: RawPermission[] = [];
  const groupEndIds: number[] = [];
  const seen = new Set<string>();
  let rawOrder = 0;

  for (const row of rows) {
    const endpoint = integer(row["group_id_end"]);
    if (endpoint !== undefined && endpoint >= 0) groupEndIds.push(endpoint);

    const ids = splitWire(row["permid"]);
    const names = splitWire(row["permname"] ?? row["permsid"]);
    const descriptions = splitWire(row["permdesc"] ?? row["description"]);
    for (let index = 0; index < names.length; index += 1) {
      const name = names[index];
      if (!permissionName.test(name) || seen.has(name)) continue;
      const numericId = integer(ids[index] ?? (names.length === 1 ? ids[0] : undefined));
      if (numericId !== undefined && (numericId < 0 || numericId >= 32_768)) continue;
      seen.add(name);
      permissions.push({
        id: name,
        description: descriptions[index] ?? name,
        ...(numericId === undefined ? {} : { numericId }),
        rawOrder,
      });
      rawOrder += 1;
    }
  }

  if (!permissions.length) throw new Error("TeamSpeak did not return the permission catalog");
  permissions.sort((left, right) => {
    if (left.numericId !== undefined && right.numericId !== undefined) {
      return left.numericId - right.numericId;
    }
    return left.rawOrder - right.rawOrder;
  });
  return { permissions, groupEndIds };
}

function permissionCatalog(client: Client): Promise<PermissionCatalog> {
  let pending = catalogCache.get(client);
  if (!pending) {
    pending = cachedPermissionCatalog(client, 150).then(cache => {
      if (cache) {
        return {
          permissions: cache.permissions.map(permission => ({
            id: permission.name,
            description: permission.description,
            numericId: permission.id,
            rawOrder: permission.id,
          })),
          groupEndIds: cache.groupEndIds,
        };
      }
      return readVoiceRows(client, "permissionlist", 8_000).then(catalogFrom);
    });
    catalogCache.set(client, pending);
    pending.catch(() => {
      if (catalogCache.get(client) === pending) catalogCache.delete(client);
    });
  }
  return pending;
}

function categoryIndexes(catalog: PermissionCatalog): number[] {
  if (!catalog.groupEndIds.length) return catalog.permissions.map(() => 0);

  const indexes: number[] = [];
  let endpointIndex = 0;
  let previousEnd = -1;
  for (const permission of catalog.permissions) {
    if (permission.numericId === undefined) {
      indexes.push(Math.min(endpointIndex, categorySequence.length - 1));
      continue;
    }
    while (
      endpointIndex < catalog.groupEndIds.length &&
      permission.numericId > catalog.groupEndIds[endpointIndex]
    ) {
      previousEnd = catalog.groupEndIds[endpointIndex];
      endpointIndex += 1;
    }
    const endpoint = catalog.groupEndIds[endpointIndex];
    const index = endpoint !== undefined &&
      permission.numericId > previousEnd &&
      permission.numericId <= endpoint
      ? endpointIndex
      : categorySequence.length;
    indexes.push(index);
  }
  return indexes;
}

function decoratedCatalog(catalog: PermissionCatalog): GroupPermissionCatalogRow[] {
  const indexes = categoryIndexes(catalog);
  return catalog.permissions.map((permission, index) => ({
    id: permission.id,
    name: permission.id,
    description: permission.description,
    ...(permission.numericId === undefined ? {} : { numericId: permission.numericId }),
    order: index,
    category: categoryFor(indexes[index]),
    valueKind: valueKind(permission.id),
    grantPermission: grantPermission(permission.id),
  }));
}

async function assignedPermissions(
  client: Client,
  scope: GroupPermissionScope,
  id: string,
): Promise<AssignedPermission[]> {
  const config = scopeConfig[scope];
  const command = buildCommand(config.list, { [config.id]: id }) + " -permsid";
  return readAssignedPermissions(client, command, scope === "serverGroup");
}

async function readAssignedPermissions(
  client: Client,
  command: string,
  supportsFlags: boolean,
): Promise<AssignedPermission[]> {
  try {
    const rows = await readVoiceRows(client, command, 5_000);
    const assigned = new Map<string, AssignedPermission>();
    for (const row of rows) {
      const name = row["permsid"] ?? row["permname"];
      const value = integer(row["permvalue"]);
      if (!name || !permissionName.test(name) || value === undefined) {
        throw new Error("TeamSpeak returned an incomplete permission assignment");
      }
      assigned.set(name, {
        id: name,
        value,
        negated: supportsFlags ? permissionFlag(row["permnegated"]) : false,
        skip: supportsFlags ? permissionFlag(row["permskip"]) : false,
      });
    }
    return [...assigned.values()];
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") return [];
    throw error;
  }
}

function permissionArgs(names: readonly string[]): string {
  return names.map(name => "permsid=" + validPermissionName(name)).join("|");
}

interface OwnPermissionOptions {
  refreshAll?: boolean;
  fallbackDeniedIndividually?: boolean;
  maxIndividualRetries?: number;
  requireFresh?: boolean;
}

interface PermissionQueryResult {
  values: Map<string, number>;
  freshNames: Set<string>;
  error?: unknown;
}

async function queryPermissionValues(
  client: Client,
  names: readonly string[],
): Promise<PermissionQueryResult> {
  const values = new Map<string, number>();
  const freshNames = new Set<string>();
  const batchSize = 40;
  for (let index = 0; index < names.length; index += batchSize) {
    const batch = names.slice(index, index + batchSize);
    let rows: Record<string, string>[];
    try {
      rows = await client.execCommandWithResponse("permget " + permissionArgs(batch), 3_500);
    } catch (error) {
      return { values, freshNames, error };
    }
    if (process.env["TSWEB_PERMISSION_DEBUG"] === "1") {
      console.info(
        "[ts] permission grant query",
        "requested",
        batch.length,
        "returned",
        rows.length,
      );
    }
    for (const row of rows) {
      const name = row["permsid"] ?? row["permname"];
      const value = integer(row["permvalue"]);
      if (!name || value === undefined) continue;
      values.set(name, value);
      freshNames.add(name);
    }
  }
  return { values, freshNames };
}

async function ownPermissionValues(
  client: Client,
  names: readonly string[],
  options: OwnPermissionOptions = {},
): Promise<Map<string, number>> {
  const values = new Map<string, number>();
  const unique = [...new Set(names.filter(name => permissionName.test(name)))];
  const cached = await cachedPermissionValues(client, unique, 150);
  if (cached) {
    for (const [name, value] of cached.byName) values.set(name, value);
  }
  // The native cache can become available between calls, and it may contain
  // only part of the requested set. Query every value still absent so a
  // transient incomplete snapshot does not leave otherwise editable rows
  // permanently read-only.
  const requested = options.refreshAll ? unique : unique.filter(name => !values.has(name));
  if (!requested.length) return values;
  const freshNames = new Set<string>();
  const queried = await queryPermissionValues(client, requested);
  for (const [name, value] of queried.values) values.set(name, value);
  for (const name of queried.freshNames) freshNames.add(name);
  if (queried.error && (
    !options.fallbackDeniedIndividually ||
    !(queried.error instanceof ServerError) ||
    queried.error.id !== "2568"
  )) {
    throw queried.error;
  }
  if (options.fallbackDeniedIndividually) {
    // TeamSpeak can reject a combined probe when any requested permission is
    // unavailable. The control set is deliberately small, so retry only the
    // still-missing control values one at a time.
    const missing = requested.filter(candidate => !freshNames.has(candidate));
    const retry = missing.slice(0, options.maxIndividualRetries ?? missing.length);
    for (const name of retry) {
      const single = await queryPermissionValues(client, [name]);
      for (const [observed, value] of single.values) values.set(observed, value);
      for (const observed of single.freshNames) freshNames.add(observed);
      if (single.error) {
        if (single.error instanceof ServerError && single.error.id === "2568") {
          // A denied individual probe is an authoritative "not granted"
          // result for a boolean control permission.
          values.set(name, 0);
          freshNames.add(name);
          continue;
        }
        throw single.error;
      }
    }
  }
  if (options.requireFresh) {
    const unresolved = requested.filter(name => !freshNames.has(name));
    if (unresolved.length) {
      throw new Error(
        "TeamSpeak did not return permission values for " + unresolved.join(", "),
      );
    }
  }
  return values;
}

async function ownValuesForCatalog(
  client: Client,
  rows: GroupPermissionCatalogRow[],
  listPermission: string,
  assigned: readonly AssignedPermission[],
) {
  // NeededPermissions is a cached notification stream. A role can be changed
  // on the server after that snapshot without a matching UI refresh. The list
  // and edit controls decide whether the workspace is available at all, so
  // always refresh these four values from the server. Grant values remain
  // cache-first to avoid hundreds of individual permission probes.
  const controls = await ownPermissionValues(
    client,
    [listPermission, ...permissionModifyNames],
    { refreshAll: true, fallbackDeniedIndividually: true, requireFresh: true },
  );
  const values = new Map(controls);
  const assignedNames = new Set(assigned.map(row => row.id));
  const grantNames = [
    ...rows
      .filter(row => assignedNames.has(row.id))
      .map(row => row.grantPermission),
    ...rows.map(row => row.grantPermission),
  ];
  try {
    // A combined grant probe can be denied by one unavailable "needed modify
    // power" value. Retry a bounded set, with permissions already assigned to
    // the target group first, so the visible rows remain editable without a
    // flood of 248 individual server commands.
    const grants = await ownPermissionValues(client, grantNames, {
      fallbackDeniedIndividually: true,
      maxIndividualRetries: 16,
    });
    for (const [name, value] of grants) values.set(name, value);
  } catch (error) {
    if (process.env["TSWEB_PERMISSION_DEBUG"] === "1") {
      console.info("[ts] permission grant values unavailable", error);
    }
  }
  return values;
}

function permissionReportRows(
  catalogRows: GroupPermissionCatalogRow[],
  assigned: AssignedPermission[],
  own: Map<string, number>,
  baseEditable: boolean,
  permissionModifyPower: number | undefined,
  ignoreModifyPower: boolean,
) {
  const assignedByName = new Map(assigned.map(row => [row.id, row]));
  const catalogNames = new Set(catalogRows.map(row => row.id));
  const categories = new Map<string, PermissionCategory>();
  const rows: GroupPermissionRow[] = catalogRows.map(row => {
    const grant = own.get(row.grantPermission);
    const editable = baseEditable && (
      ignoreModifyPower ||
      (
        permissionModifyPower !== undefined &&
        grant !== undefined &&
        grant !== 0 &&
        permissionModifyPower >= grant
      )
    );
    categories.set(row.category.key, row.category);
    const value = assignedByName.get(row.id);
    return {
      ...row,
      value: value?.value ?? null,
      negated: value?.negated ?? false,
      skip: value?.skip ?? false,
      editable,
    };
  });

  // Unknown assignments remain visible after the catalogue so an operator can
  // copy the permission name even when the local client has an older catalog.
  for (const value of assigned) {
    if (catalogNames.has(value.id)) continue;
    const unknown: GroupPermissionRow = {
      id: value.id,
      name: value.id,
      description: value.id,
      order: rows.length,
      category: categoryFor(categorySequence.length),
      valueKind: valueKind(value.id),
      grantPermission: grantPermission(value.id),
      value: value.value,
      negated: value.negated,
      skip: value.skip,
      editable: false,
    };
    categories.set(unknown.category.key, unknown.category);
    rows.push(unknown);
  }

  return {
    categories: [...categories.values()].sort((left, right) => left.order - right.order),
    rows,
  };
}

async function defaultGroupFields(
  client: Client,
  required = false,
): Promise<Record<string, string> | undefined> {
  try {
    return (await client.execCommandWithResponse("serverinfo", 3_500))[0];
  } catch (error) {
    // Listing a group scope and reading server defaults are separate TS3
    // permissions. Keep the group catalogue useful when only defaults are
    // denied, but fail the snapshot for transient or flood errors.
    if (error instanceof ServerError && error.id === "2568") return undefined;
    if (required) throw error;
    return undefined;
  }
}

function groupPermissionGroups(
  scope: GroupPermissionScope,
  rows: Record<string, string>[],
  serverInfo: Record<string, string> | undefined,
): GroupPermissionGroup[] {
  const config = scopeConfig[scope];
  const groups: GroupPermissionGroup[] = [];
  const defaultGroupIds = permissionGroupDefaultIds(serverInfo);
  for (const row of rows) {
    const id = row[config.id];
    const type = integer(row["type"]);
    if (!id || !positiveId.test(id) || typeof row["name"] !== "string" || type !== 1) continue;
    const sortId = /^\d{1,20}$/.test(row["sortid"] ?? "") ? row["sortid"] : undefined;
    const icon = integer(row["iconid"]);
    const iconId = icon !== undefined && icon >= -0x8000_0000 && icon <= 0xffff_ffff
      ? icon >>> 0
      : undefined;
    const neededMemberRemovePower = integer(row["n_member_remp"] ?? row["n_member_removep"]);
    const defaultGroup = serverInfo?.[config.defaultField];
    const channelAdminGroup = serverInfo?.["virtualserver_default_channel_admin_group"];
    groups.push({
      id,
      name: row["name"],
      ...(sortId === undefined ? {} : { sortId }),
      ...(iconId === undefined ? {} : { iconId }),
      ...(neededMemberRemovePower === undefined ? {} : { neededMemberRemovePower }),
      ...(defaultGroup === id ? { isDefault: true } : {}),
      ...(scope === "channelGroup" && channelAdminGroup === id ? { isChannelAdminDefault: true } : {}),
      ...(defaultGroupIds === undefined ? {} : { defaultGroupIds }),
    });
  }
  groups.sort((left, right) => {
    const bySort = BigInt(left.sortId ?? "0") - BigInt(right.sortId ?? "0");
    if (bySort !== 0n) return bySort < 0n ? -1 : 1;
    const byId = BigInt(left.id) - BigInt(right.id);
    return byId < 0n ? -1 : byId > 0n ? 1 : 0;
  });
  return groups;
}

function permissionGroupDefaultIds(
  serverInfo: Record<string, string> | undefined,
): GroupPermissionDefaultIds | undefined {
  if (serverInfo === undefined) return undefined;
  const snapshotId = (value: string | undefined) =>
    value !== undefined && positiveId.test(value) ? value : null;
  return {
    available: true,
    defaultServerGroup: snapshotId(serverInfo["virtualserver_default_server_group"]),
    defaultChannelGroup: snapshotId(serverInfo["virtualserver_default_channel_group"]),
    defaultChannelAdminGroup: snapshotId(serverInfo["virtualserver_default_channel_admin_group"]),
  };
}

export async function readGroupPermissionCatalogControls(
  client: Client,
): Promise<GroupPermissionCatalogControlState> {
  const values = await ownPermissionValues(
    client,
    [
      scopeConfig.serverGroup.groupsPermission,
      scopeConfig.channelGroup.groupsPermission,
      scopeConfig.serverGroup.listPermission,
      scopeConfig.channelGroup.listPermission,
    ],
    { refreshAll: true, fallbackDeniedIndividually: true, requireFresh: true },
  );
  return {
    groupListPermissions: {
      serverGroup: values.get(scopeConfig.serverGroup.groupsPermission) === 1,
      channelGroup: values.get(scopeConfig.channelGroup.groupsPermission) === 1,
    },
    listPermissions: {
      serverGroup: values.get(scopeConfig.serverGroup.listPermission) === 1,
      channelGroup: values.get(scopeConfig.channelGroup.listPermission) === 1,
    },
  };
}

/**
 * Read both ordinary group catalogs while keeping the native separation
 * between directory access and permission-entry access. A denied directory is
 * represented by the previous snapshot and a false control flag, so polling
 * can observe recovery without replacing known groups with an empty array.
 */
export async function readGroupPermissionCatalogs(
  client: Client,
  previous?: GroupPermissionCatalogs,
): Promise<GroupPermissionCatalogs> {
  const controls = await readGroupPermissionCatalogControls(client);
  // Read sequentially. The native bridge refreshes both scopes together, but
  // overlapping SDK commands with TS3 list notifications can exhaust the
  // server's per-client command budget and trigger flood prevention.
  const serverRows = controls.groupListPermissions.serverGroup
    ? await readVoiceRows(
        client,
        scopeConfig.serverGroup.groups,
        5_000,
        { allowEmpty: true },
      )
    : undefined;
  const channelRows = controls.groupListPermissions.channelGroup
    ? await readVoiceRows(
        client,
        scopeConfig.channelGroup.groups,
        5_000,
        { allowEmpty: true },
      )
    : undefined;
  // TS3 always has built-in guest and administrator groups. A successful list
  // command with no rows therefore means the list was withheld, not that the
  // server genuinely has an empty directory.
  const serverDeniedByEmpty = serverRows?.length === 0;
  const channelDeniedByEmpty = channelRows?.length === 0;
  const groupListPermissions = {
    serverGroup:
      controls.groupListPermissions.serverGroup && !serverDeniedByEmpty,
    channelGroup:
      controls.groupListPermissions.channelGroup && !channelDeniedByEmpty,
  };
  const serverInfo =
    groupListPermissions.serverGroup ||
    groupListPermissions.channelGroup
      ? await defaultGroupFields(client, true)
      : undefined;
  const defaultGroupIds = permissionGroupDefaultIds(serverInfo);
  return {
    server: serverRows === undefined || serverDeniedByEmpty
      ? previous?.server ?? []
      : groupPermissionGroups("serverGroup", serverRows, serverInfo),
    channel: channelRows === undefined || channelDeniedByEmpty
      ? previous?.channel ?? []
      : groupPermissionGroups("channelGroup", channelRows, serverInfo),
    defaultsAvailable: serverInfo !== undefined
      ? true
      : previous?.defaultsAvailable ?? false,
    ...(defaultGroupIds === undefined ? {} : { defaultGroupIds }),
    groupListPermissions,
    listPermissions: controls.listPermissions,
  };
}

/** Read ordinary groups in the same sort order as the native permission workspace. */
export async function readGroupPermissionGroups(
  client: Client,
  scope: GroupPermissionScope,
): Promise<GroupPermissionGroup[]> {
  assertScope(scope);
  const config = scopeConfig[scope];
  const rows = await readVoiceRows(client, config.groups, 5_000);
  const serverInfo = await defaultGroupFields(client);
  return groupPermissionGroups(scope, rows, serverInfo);
}

/**
 * Read a server or channel group permission scope through the connected voice
 * identity. List notifications arrive before the SDK acknowledgement, so this
 * uses the shared serialized voice-row reader. TS3 remains the final authority
 * when a permission is written.
 */
export async function readGroupPermissions(
  client: Client,
  scope: GroupPermissionScope,
  rawGroupId: string,
): Promise<GroupPermissionReport> {
  assertScope(scope);
  const id = groupId(rawGroupId);
  const [catalog, assigned] = await Promise.all([
    permissionCatalog(client),
    assignedPermissions(client, scope, id),
  ]);
  const catalogRows = decoratedCatalog(catalog);
  const config = scopeConfig[scope];
  const neededGroupModifyPower = assigned.find(row => row.id === "i_group_needed_modify_power")?.value;

  const own = await ownValuesForCatalog(
    client,
    catalogRows,
    config.listPermission,
    assigned,
  );

  const canList = own.get(config.listPermission) === 1;
  const groupModifyPower = own.get("i_group_modify_power");
  const permissionModifyPower = own.get("i_permission_modify_power");
  const ignoreModifyPower = own.get("b_permission_modify_power_ignore") === 1;
  const baseEditable = canList && (
    ignoreModifyPower ||
    (
      groupModifyPower !== undefined &&
      neededGroupModifyPower !== undefined &&
      groupModifyPower >= neededGroupModifyPower &&
      permissionModifyPower !== undefined &&
      permissionModifyPower > 0
    )
  );

  const reportRows = permissionReportRows(
    catalogRows,
    assigned,
    own,
    baseEditable,
    permissionModifyPower,
    ignoreModifyPower,
  );

  return {
    scope,
    groupId: id,
    canList,
    editable: reportRows.rows.some(row => row.editable),
    supportsFlags: scope === "serverGroup",
    ...(groupModifyPower === undefined ? {} : { groupModifyPower }),
    ...(neededGroupModifyPower === undefined ? {} : { neededGroupModifyPower }),
    ...(permissionModifyPower === undefined ? {} : { permissionModifyPower }),
    categories: reportRows.categories,
    rows: reportRows.rows,
  };
}

/**
 * Read channel-level permissions through the connected voice identity. The
 * command uses the same voice notification rows as other permission lists.
 */
export async function readChannelPermissions(
  client: Client,
  rawChannelId: string,
): Promise<ChannelPermissionReport> {
  const id = channelId(rawChannelId);
  const command = buildCommand("channelpermlist", { cid: id }) + " -permsid";
  const [catalog, assigned] = await Promise.all([
    permissionCatalog(client),
    readAssignedPermissions(client, command, false),
  ]);
  const catalogRows = decoratedCatalog(catalog);
  const neededChannelModifyPower =
    assigned.find(row => row.id === "i_channel_needed_modify_power")?.value ?? 0;
  const neededChannelPermissionModifyPower =
    assigned.find(row => row.id === "i_channel_needed_permission_modify_power")?.value ?? 0;

  const own = new Map(await ownPermissionValues(client, [
      "b_virtualserver_channel_permission_list",
      ...permissionModifyNames,
      "i_channel_modify_power",
      "i_channel_permission_modify_power",
    ], {
      refreshAll: true,
      fallbackDeniedIndividually: true,
      requireFresh: true,
    }));
  try {
    const grants = await ownPermissionValues(
      client,
      [
        ...catalogRows
          .filter(row => assigned.some(value => value.id === row.id))
          .map(row => row.grantPermission),
        ...catalogRows.map(row => row.grantPermission),
      ],
      { fallbackDeniedIndividually: true, maxIndividualRetries: 16 },
    );
    for (const [name, value] of grants) own.set(name, value);
  } catch (error) {
    if (process.env["TSWEB_PERMISSION_DEBUG"] === "1") {
      console.info("[ts] channel permission grant values unavailable", error);
    }
  }

  const canList = own.get("b_virtualserver_channel_permission_list") === 1;
  const permissionModifyPower = own.get("i_permission_modify_power");
  const channelModifyPower = own.get("i_channel_modify_power");
  const channelPermissionModifyPower = own.get("i_channel_permission_modify_power");
  const ignoreModifyPower = own.get("b_permission_modify_power_ignore") === 1;
  const canModifyChannel = ignoreModifyPower ||
    (channelModifyPower !== undefined && channelModifyPower >= neededChannelModifyPower);
  const canModifyChannelPermissions = ignoreModifyPower || (
    permissionModifyPower !== undefined &&
    permissionModifyPower > 0 &&
    channelPermissionModifyPower !== undefined &&
    channelPermissionModifyPower >= neededChannelPermissionModifyPower
  );
  const reportRows = permissionReportRows(
    catalogRows,
    assigned,
    own,
    canList && canModifyChannelPermissions,
    permissionModifyPower,
    ignoreModifyPower,
  );

  return {
    target: { channelId: id },
    canList,
    editable: reportRows.rows.some(row => row.editable),
    supportsFlags: false,
    canModifyChannel,
    ...(channelModifyPower === undefined ? {} : { channelModifyPower }),
    neededChannelModifyPower,
    ...(channelPermissionModifyPower === undefined ? {} : { channelPermissionModifyPower }),
    neededChannelPermissionModifyPower,
    ...(permissionModifyPower === undefined ? {} : { permissionModifyPower }),
    categories: reportRows.categories,
    rows: reportRows.rows,
  };
}

function validateEdit(
  edit: GroupPermissionEdit,
  supportsFlags: boolean,
  scopeLabel: string,
): GroupPermissionEdit {
  if (!edit || typeof edit !== "object") throw new Error("Invalid TeamSpeak permission edit");
  const id = validPermissionName(edit.id);
  if (
    edit.value !== null &&
    (!Number.isSafeInteger(edit.value) || edit.value < -2_147_483_648 || edit.value > 2_147_483_647)
  ) {
    throw new Error("Invalid TeamSpeak permission value");
  }
  if (edit.value !== null && id.startsWith("b_") && edit.value !== 0 && edit.value !== 1) {
    throw new Error("Boolean TeamSpeak permissions must be 0 or 1");
  }
  for (const key of ["negated", "skip"] as const) {
    if (edit[key] !== undefined && typeof edit[key] !== "boolean") {
      throw new Error("Invalid TeamSpeak permission flag");
    }
    if (!supportsFlags && edit[key] === true) {
      throw new Error(scopeLabel + " do not support negated or skip flags");
    }
  }
  return { id, value: edit.value, negated: edit.negated ?? false, skip: edit.skip ?? false };
}

/** Add, update, or remove one group permission through the current voice identity. */
export async function writeGroupPermission(
  client: Client,
  scope: GroupPermissionScope,
  rawGroupId: string,
  edit: GroupPermissionEdit,
): Promise<void> {
  assertScope(scope);
  const id = groupId(rawGroupId);
  const valid = validateEdit(edit, scope === "serverGroup", "Channel group permissions");
  const config = scopeConfig[scope];
  if (valid.value === null) {
    await client.execCommand(buildCommand(config.remove, {
      [config.id]: id,
      permsid: valid.id,
    }), 5_000);
    return;
  }

  const parameters: Record<string, string> = {
    [config.id]: id,
    permsid: valid.id,
    permvalue: String(valid.value),
  };
  if (scope === "serverGroup") {
    parameters["permnegated"] = valid.negated ? "1" : "0";
    parameters["permskip"] = valid.skip ? "1" : "0";
  }
  await client.execCommand(buildCommand(config.add, parameters), 5_000);
}

/** Add, update, or remove one channel permission through the current voice identity. */
export async function writeChannelPermission(
  client: Client,
  rawChannelId: string,
  edit: GroupPermissionEdit,
): Promise<void> {
  const id = channelId(rawChannelId);
  const valid = validateEdit(edit, false, "Channel permissions");
  if (valid.value === null) {
    await client.execCommand(buildCommand("channeldelperm", {
      cid: id,
      permsid: valid.id,
    }), 5_000);
    return;
  }

  await client.execCommand(buildCommand("channeladdperm", {
    cid: id,
    permsid: valid.id,
    permvalue: String(valid.value),
  }), 5_000);
}
