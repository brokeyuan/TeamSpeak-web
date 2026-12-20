export const serverSnapshotType = "teamspeak.server.snapshot";
export const serverSnapshotSchemaVersion = "0.0.1";
export const serverSnapshotDefaultCatalogDescription = "Server snapshot";

/**
 * Client snapshot files are untrusted input. These limits preserve the native
 * document shape while bounding allocation, recursion and server-side work.
 */
export const serverSnapshotLimits = {
  maxDocumentBytes: 16 * 1024 * 1024,
  maxCatalogEntries: 64,
  maxChannelDepth: 64,
  maxChannels: 4_096,
  maxGroups: 2_048,
  maxPermissionEntries: 32_768,
  maxServerGroupMembers: 16_384,
  maxIcons: 64,
  maxIconBytes: 8 * 1024 * 1024,
} as const;

export interface ServerSnapshotPermission {
  id: string;
  value: number;
  /** Native snapshot field. */
  negate?: boolean;
  /** Legacy web snapshot field accepted for compatibility. */
  negated?: boolean;
  grant?: number;
  skip?: boolean;
}

export interface ServerSnapshotChannel {
  name: string;
  channels?: ServerSnapshotChannel[];
  permissions?: ServerSnapshotPermission[];
  [key: string]: unknown;
}

export interface ServerSnapshotGroup {
  name: string;
  permissions: ServerSnapshotPermission[];
  members?: ServerSnapshotMember[];
  default?: boolean;
  defaultChannelAdmin?: boolean;
  [key: string]: unknown;
}

export interface ServerSnapshotMember {
  nickname?: string;
  uid: string;
}

export interface ServerSnapshotIcon {
  id: string;
  data: string;
  mimeType?: string;
}

export interface ServerSnapshotCatalogEntry {
  id: string;
  description?: string;
  server?: Record<string, unknown>;
  channels?: ServerSnapshotChannel[];
  serverGroups?: ServerSnapshotGroup[];
  channelGroups?: ServerSnapshotGroup[];
  icons?: ServerSnapshotIcon[];
  [key: string]: unknown;
}

export interface ServerSnapshotDocument {
  type: typeof serverSnapshotType;
  schemaVersion: string;
  meta: {
    description?: string;
    createdAt: string;
    createdBy?: string;
    source?: {
      serverVersion?: string;
      platform?: string;
    };
    [key: string]: unknown;
  };
  vars?: Record<string, string>;
  catalog: ServerSnapshotCatalogEntry[];
}

export interface ServerSnapshotCreateOptions {
  createdBy: string;
  catalogId?: string;
  catalogDescription?: string;
  snapshotDescription?: string;
  includeServerSettings: boolean;
  includeChannels: boolean;
  includeServerGroups: boolean;
  includeServerGroupMembers: boolean;
  includeChannelGroups: boolean;
  includeIcons: boolean;
  vars?: Record<string, string>;
}

export type ServerSnapshotConflictResolution = "skip" | "rename_new" | "rename_existing";

export interface ServerSnapshotDeploymentSelection {
  serverCatalogId?: string | null;
  serverGroupsCatalogId?: string | null;
  channelGroupsCatalogId?: string | null;
  iconCatalogIds?: string[];
}

export interface ServerSnapshotDeploymentOptions {
  selection?: ServerSnapshotDeploymentSelection;
  includeReferencedIcons?: boolean;
  assignServerGroupMembers?: boolean;
}

export interface ServerSnapshotDeploymentCatalog extends ServerSnapshotCatalogEntry {
  id: "compiled";
  description: string;
}

export interface ServerSnapshotRename {
  id: string;
  originalName: string;
  newName: string;
}

export interface ServerSnapshotPreviousState {
  serverSettings?: Record<string, unknown>;
  defaultServerGroup?: string;
  defaultChannelGroup?: string;
  defaultChannelAdminGroup?: string;
  defaultChannelId?: string;
  renamedChannels?: ServerSnapshotRename[];
  renamedServerGroups?: ServerSnapshotRename[];
  renamedChannelGroups?: ServerSnapshotRename[];
}

export interface ServerSnapshotApplyResult {
  success: boolean;
  errors: unknown[];
  channelIds: string[];
  serverGroupIds: string[];
  channelGroupIds: string[];
  iconIds: number[];
  channelsSkipped?: string[];
  serverGroupsSkipped?: string[];
  channelGroupsSkipped?: string[];
  serverGroupMembersAssigned?: string[];
  previousState?: ServerSnapshotPreviousState;
}

export interface ServerSnapshotRevertResult {
  success: boolean;
  errors: unknown[];
  channelIdsDeleted: string[];
  serverGroupIdsDeleted: string[];
  channelGroupIdsDeleted: string[];
  iconIdsDeleted: number[];
  channelIdsFailed: string[];
  serverGroupIdsFailed: string[];
  channelGroupIdsFailed: string[];
  iconIdsFailed: number[];
}

export type ServerSnapshotLoadResult =
  | { success: true; document: ServerSnapshotDocument; errors: [] }
  | { success: false; document: null; errors: string[] };

function objectValue(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/**
 * Implements the structural checks shipped in the TeamSpeak 6 client source.
 * The original loader accepts every schemaVersion string and intentionally
 * ignores unknown extension fields.
 */
export function validateServerSnapshot(value: unknown): string[] {
  const errors: string[] = [];
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return ["Snapshot must be JSON-serializable"];
  }
  if (Buffer.byteLength(serialized, "utf8") > serverSnapshotLimits.maxDocumentBytes) {
    errors.push(
      `Snapshot exceeds the ${serverSnapshotLimits.maxDocumentBytes}-byte document limit`,
    );
  }
  if (!objectValue(value)) {
    errors.push("Snapshot must be an object");
    return errors;
  }
  const root = value as Record<string, unknown>;
  if (root.type !== serverSnapshotType) {
    errors.push('Invalid snapshot type. Expected "teamspeak.server.snapshot"');
  }
  if (!nonEmptyString(root.schemaVersion)) errors.push("Missing or invalid schemaVersion");
  if (!objectValue(root.meta)) {
    errors.push("Missing or invalid meta object");
  } else if (!nonEmptyString((root.meta as Record<string, unknown>).createdAt)) {
    errors.push("Missing or invalid meta.createdAt");
  }
  if (!Array.isArray(root.catalog)) {
    errors.push("Missing or invalid catalog array");
    return errors;
  }
  if (root.catalog.length === 0) errors.push("Catalog array must contain at least one entry");
  if (root.catalog.length > serverSnapshotLimits.maxCatalogEntries) {
    errors.push(
      `Snapshot catalog exceeds the ${serverSnapshotLimits.maxCatalogEntries}-entry limit`,
    );
  }

  const stats: SnapshotValidationStats = {
    channels: 0,
    channelDepth: 0,
    groups: 0,
    permissions: 0,
    members: 0,
    icons: 0,
    iconBytes: 0,
    reportedLimits: new Set(),
  };
  const catalogLimit = Math.min(root.catalog.length, serverSnapshotLimits.maxCatalogEntries);
  for (let index = 0; index < catalogLimit; index += 1) {
    const rawEntry = root.catalog[index];
    const prefix = `Catalog entry ${index}`;
    if (!objectValue(rawEntry)) {
      errors.push(`${prefix} is not an object`);
      continue;
    }
    const entry = rawEntry as Record<string, unknown>;
    if (!nonEmptyString(entry.id)) errors.push(`${prefix} missing or invalid id`);
    if (entry.server && !objectValue(entry.server)) errors.push(`${prefix} missing or invalid server object`);
    if (entry.channels !== undefined) {
      if (Array.isArray(entry.channels)) validateChannels(entry.channels, prefix, errors, stats, 1);
      else errors.push(`${prefix} channels must be an array`);
    }
    if (entry.serverGroups !== undefined) {
      if (Array.isArray(entry.serverGroups)) {
        validateGroups(entry.serverGroups, `${prefix} serverGroups`, errors, stats);
      }
      else errors.push(`${prefix} serverGroups must be an array`);
    }
    if (entry.channelGroups !== undefined) {
      if (Array.isArray(entry.channelGroups)) {
        validateGroups(entry.channelGroups, `${prefix} channelGroups`, errors, stats);
      } else {
        errors.push(`${prefix} channelGroups must be an array`);
      }
    }
    if (entry.icons !== undefined) {
      if (Array.isArray(entry.icons)) validateIcons(entry.icons, `${prefix} icons`, errors, stats);
      else errors.push(`${prefix} icons must be an array`);
    }
  }
  return errors;
}

type SnapshotLimitKey =
  | "channels"
  | "channelDepth"
  | "groups"
  | "permissions"
  | "members"
  | "icons"
  | "iconBytes";

interface SnapshotValidationStats {
  channels: number;
  channelDepth: number;
  groups: number;
  permissions: number;
  members: number;
  icons: number;
  iconBytes: number;
  reportedLimits: Set<SnapshotLimitKey>;
}

function addLimitError(
  errors: string[],
  error: string,
  key: SnapshotLimitKey,
  stats: SnapshotValidationStats,
): void {
  if (stats.reportedLimits.has(key)) return;
  stats.reportedLimits.add(key);
  errors.push(error);
}

function validateChannels(
  values: unknown[],
  prefix: string,
  errors: string[],
  stats: SnapshotValidationStats,
  depth: number,
): void {
  stats.channelDepth = Math.max(stats.channelDepth, depth);
  if (depth > serverSnapshotLimits.maxChannelDepth) {
    addLimitError(
      errors,
      `Snapshot channel nesting exceeds the ${serverSnapshotLimits.maxChannelDepth}-level limit`,
      "channelDepth",
      stats,
    );
    return;
  }
  const remainingChannels = serverSnapshotLimits.maxChannels - stats.channels;
  stats.channels += values.length;
  if (stats.channels > serverSnapshotLimits.maxChannels) {
    addLimitError(
      errors,
      `Snapshot channels exceed the ${serverSnapshotLimits.maxChannels}-entry limit`,
      "channels",
      stats,
    );
  }
  const limit = Math.max(0, Math.min(values.length, remainingChannels));
  for (let index = 0; index < limit; index += 1) {
    const path = `${prefix}.channels[${index}]`;
    const raw = values[index];
    if (!objectValue(raw)) {
      errors.push(`${path} is not an object`);
      continue;
    }
    const channel = raw as Record<string, unknown>;
    if (!nonEmptyString(channel.name)) errors.push(`${path} missing or invalid name`);
    if (channel.channels !== undefined) {
      if (Array.isArray(channel.channels)) {
        validateChannels(channel.channels, path, errors, stats, depth + 1);
      }
      else errors.push(`${path}.channels must be an array`);
    }
    if (channel.permissions !== undefined) {
      if (Array.isArray(channel.permissions)) {
        validatePermissions(channel.permissions, path, errors, stats);
      }
      else errors.push(`${path}.permissions must be an array`);
    }
  }
}

function validateGroups(
  values: unknown[],
  prefix: string,
  errors: string[],
  stats: SnapshotValidationStats,
): void {
  const remainingGroups = serverSnapshotLimits.maxGroups - stats.groups;
  stats.groups += values.length;
  if (stats.groups > serverSnapshotLimits.maxGroups) {
    addLimitError(
      errors,
      `Snapshot groups exceed the ${serverSnapshotLimits.maxGroups}-entry limit`,
      "groups",
      stats,
    );
  }
  const limit = Math.max(0, Math.min(values.length, remainingGroups));
  for (let index = 0; index < limit; index += 1) {
    const path = `${prefix}[${index}]`;
    const raw = values[index];
    if (!objectValue(raw)) {
      errors.push(`${path} is not an object`);
      continue;
    }
    const group = raw as Record<string, unknown>;
    if (!nonEmptyString(group.name)) errors.push(`${path} missing or invalid name`);
    if (Array.isArray(group.permissions)) {
      validatePermissions(group.permissions, path, errors, stats);
    }
    else errors.push(`${path}.permissions must be an array`);
    if (group.members !== undefined) {
      if (Array.isArray(group.members)) {
        validateMembers(group.members, path, errors, stats);
      } else {
        errors.push(`${path}.members must be an array`);
      }
    }
  }
}

function validatePermissions(
  values: unknown[],
  prefix: string,
  errors: string[],
  stats: SnapshotValidationStats,
): void {
  const remainingPermissions = serverSnapshotLimits.maxPermissionEntries - stats.permissions;
  stats.permissions += values.length;
  if (stats.permissions > serverSnapshotLimits.maxPermissionEntries) {
    addLimitError(
      errors,
      `Snapshot permissions exceed the ${serverSnapshotLimits.maxPermissionEntries}-entry limit`,
      "permissions",
      stats,
    );
  }
  const limit = Math.max(0, Math.min(values.length, remainingPermissions));
  for (let index = 0; index < limit; index += 1) {
    const path = `${prefix}.permissions[${index}]`;
    const raw = values[index];
    if (!objectValue(raw)) {
      errors.push(`${path} is not an object`);
      continue;
    }
    const permission = raw as Record<string, unknown>;
    if (!nonEmptyString(permission.id)) errors.push(`${path} missing or invalid id`);
    if (typeof permission.value !== "number" || !Number.isFinite(permission.value)) {
      errors.push(`${path} missing or invalid value`);
    }
    if (permission.negate !== undefined && typeof permission.negate !== "boolean") {
      errors.push(`${path} missing or invalid negate`);
    }
    if (permission.negated !== undefined && typeof permission.negated !== "boolean") {
      errors.push(`${path} missing or invalid negated`);
    }
    if (permission.grant !== undefined &&
        (typeof permission.grant !== "number" || !Number.isFinite(permission.grant))) {
      errors.push(`${path} missing or invalid grant`);
    }
    if (permission.skip !== undefined && typeof permission.skip !== "boolean") {
      errors.push(`${path} missing or invalid skip`);
    }
  }
}

function validateMembers(
  values: unknown[],
  prefix: string,
  errors: string[],
  stats: SnapshotValidationStats,
): void {
  const remainingMembers = serverSnapshotLimits.maxServerGroupMembers - stats.members;
  stats.members += values.length;
  if (stats.members > serverSnapshotLimits.maxServerGroupMembers) {
    addLimitError(
      errors,
      `Snapshot server-group members exceed the ${serverSnapshotLimits.maxServerGroupMembers}-entry limit`,
      "members",
      stats,
    );
  }
  const limit = Math.max(0, Math.min(values.length, remainingMembers));
  for (let index = 0; index < limit; index += 1) {
    const path = `${prefix}.members[${index}]`;
    const raw = values[index];
    if (!objectValue(raw)) {
      errors.push(`${path} is not an object`);
      continue;
    }
    if (!nonEmptyString(raw.uid)) errors.push(`${path} missing or invalid uid`);
  }
}

function validateIcons(
  values: unknown[],
  prefix: string,
  errors: string[],
  stats: SnapshotValidationStats,
): void {
  const remainingIcons = serverSnapshotLimits.maxIcons - stats.icons;
  stats.icons += values.length;
  if (stats.icons > serverSnapshotLimits.maxIcons) {
    addLimitError(
      errors,
      `Snapshot icons exceed the ${serverSnapshotLimits.maxIcons}-entry limit`,
      "icons",
      stats,
    );
  }
  const limit = Math.max(0, Math.min(values.length, remainingIcons));
  for (let index = 0; index < limit; index += 1) {
    const path = `${prefix}[${index}]`;
    const raw = values[index];
    if (!objectValue(raw)) {
      errors.push(`${path} is not an object`);
      continue;
    }
    if (!nonEmptyString(raw.id)) errors.push(`${path} missing or invalid id`);
    if (!nonEmptyString(raw.data)) {
      errors.push(`${path} missing or invalid data`);
    } else {
      const compact = raw.data.replace(/\s+/g, "");
      if (compact.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) {
        errors.push(`${path} missing or invalid base64 data`);
      } else {
        stats.iconBytes += Buffer.byteLength(compact, "base64");
      }
    }
    if (raw.mimeType !== undefined && !nonEmptyString(raw.mimeType)) {
      errors.push(`${path} missing or invalid mimeType`);
    }
  }
  if (stats.iconBytes > serverSnapshotLimits.maxIconBytes) {
    addLimitError(
      errors,
      `Snapshot icons exceed the ${serverSnapshotLimits.maxIconBytes}-byte decoded limit`,
      "iconBytes",
      stats,
    );
  }
}

function failed(message: string): ServerSnapshotLoadResult {
  return { success: false, document: null, errors: [message] };
}

/**
 * Matches the native client-file loader. Server-generated snapshots beginning
 * with `version=` are rejected because they are not the structured JSON file.
 */
export function loadServerSnapshot(text: string): ServerSnapshotLoadResult {
  if (typeof text !== "string") return failed("Failed to load snapshot: expected UTF-8 text");
  const byteLength = Buffer.byteLength(text, "utf8");
  if (byteLength > serverSnapshotLimits.maxDocumentBytes) {
    return failed(
      `Snapshot exceeds the ${serverSnapshotLimits.maxDocumentBytes}-byte document limit`,
    );
  }
  if (text.trimStart().startsWith("version=")) {
    return failed("Server-side snapshot files are not supported. Please use a client snapshot file.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return failed(`Invalid JSON: ${error.message}`);
    return failed(`Failed to load snapshot: ${error instanceof Error ? error.message : String(error)}`);
  }
  const errors = validateServerSnapshot(parsed);
  return errors.length > 0
    ? { success: false, document: null, errors }
    : { success: true, document: parsed as ServerSnapshotDocument, errors: [] };
}

/** Replace the native `${name}` placeholders used in snapshot strings. */
export function replaceSnapshotVariables(
  value: string | undefined,
  variables: Record<string, string> | undefined,
): string | undefined {
  if (!value || !variables) return value;
  return value.replace(/\$\{([^}]+)\}/g, (placeholder, name: string) =>
    variables[name] === undefined ? placeholder : variables[name]);
}

/**
 * Convert literal variable values back to placeholders in longest-first order,
 * matching the TeamSpeak 6 snapshot creator.
 */
export function extractSnapshotVariables(
  value: string | undefined,
  variables: Record<string, string> | undefined,
): string | undefined {
  if (!value || !variables) return value;
  const entries = Object.entries(variables).sort((left, right) => right[1].length - left[1].length);
  let result = value;
  for (const [name, replacement] of entries) {
    if (!replacement) continue;
    const escaped = replacement.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "g"), "${" + name + "}");
  }
  return result;
}

export function unsignedSnapshotIconId(value: number): number {
  return value >>> 0;
}

export function countSnapshotChannels(channels: ServerSnapshotChannel[]): number {
  let count = channels.length;
  for (const channel of channels) {
    if (channel.channels?.length) count += countSnapshotChannels(channel.channels);
  }
  return count;
}

export function countServerGroupMembers(groups: ServerSnapshotGroup[]): number {
  return groups.reduce((count, group) => count + (group.members?.length ?? 0), 0);
}

function selectedCatalogId(
  entries: ServerSnapshotCatalogEntry[],
  requested: string | null | undefined,
): string | null {
  if (requested === null) return null;
  if (requested !== undefined) {
    return entries.some(entry => entry.id === requested) ? requested : null;
  }
  return entries[0]?.id ?? null;
}

function collectPermissionIconIds(
  permissions: ServerSnapshotPermission[] | undefined,
  ids: Set<string>,
): void {
  for (const permission of permissions ?? []) {
    if (permission.id === "i_icon_id" && String(permission.value) !== "0") {
      ids.add(String(permission.value));
    }
  }
}

function collectChannelIconIds(
  channels: ServerSnapshotChannel[] | undefined,
  ids: Set<string>,
): void {
  for (const channel of channels ?? []) {
    collectPermissionIconIds(channel.permissions, ids);
    collectChannelIconIds(channel.channels, ids);
  }
}

/**
 * Select one server layout, one server-group entry, one channel-group entry
 * and any number of icon entries. This mirrors the native Deploy workspace
 * before it combines the chosen catalogs into one deployment document.
 */
export function compileServerSnapshotCatalog(
  documentValue: ServerSnapshotDocument,
  options: ServerSnapshotDeploymentOptions = {},
): ServerSnapshotDeploymentCatalog | null {
  const catalogs = documentValue.catalog;
  const serverEntries = catalogs.filter(entry =>
    Object.hasOwn(entry, "server") || Object.hasOwn(entry, "channels"),
  );
  const serverGroupEntries = catalogs.filter(entry =>
    Object.hasOwn(entry, "serverGroups"),
  );
  const channelGroupEntries = catalogs.filter(entry =>
    Object.hasOwn(entry, "channelGroups"),
  );
  const iconEntries = catalogs.filter(entry => Object.hasOwn(entry, "icons"));
  const selection = options.selection ?? {};
  const serverId = selectedCatalogId(serverEntries, selection.serverCatalogId);
  const serverGroupId = selectedCatalogId(
    serverGroupEntries,
    selection.serverGroupsCatalogId,
  );
  const channelGroupId = selectedCatalogId(
    channelGroupEntries,
    selection.channelGroupsCatalogId,
  );
  const requestedIconIds = options.selection?.iconCatalogIds;
  const selectedIconIds = new Set(
    requestedIconIds === undefined
      ? iconEntries.slice(0, 1).map(entry => entry.id)
      : requestedIconIds,
  );
  const compiled: ServerSnapshotDeploymentCatalog = {
    id: "compiled",
    description: "Combined snapshot from selected catalog entries",
  };
  let hasSelection = false;

  const server = serverEntries.find(entry => entry.id === serverId);
  if (server) {
    hasSelection = true;
    if (server.server) compiled.server = { ...server.server };
    if (server.channels) compiled.channels = server.channels;
  }

  const serverGroups = serverGroupEntries.find(entry => entry.id === serverGroupId);
  if (serverGroups?.serverGroups) {
    hasSelection = true;
    compiled.serverGroups = options.assignServerGroupMembers === false
      ? serverGroups.serverGroups.map(({ members: _members, ...group }) => group)
      : serverGroups.serverGroups;
  }

  const channelGroups = channelGroupEntries.find(entry => entry.id === channelGroupId);
  if (channelGroups?.channelGroups) {
    hasSelection = true;
    compiled.channelGroups = channelGroups.channelGroups;
  }

  const icons = new Map<string, ServerSnapshotIcon>();
  for (const entry of iconEntries) {
    if (!selectedIconIds.has(entry.id)) continue;
    for (const icon of entry.icons ?? []) icons.set(icon.id, icon);
  }
  if (options.includeReferencedIcons === true) {
    const referenced = new Set<string>();
    const serverIcon = server?.server?.["iconId"];
    if (serverIcon != null && String(serverIcon) !== "0") {
      referenced.add(String(serverIcon));
    }
    collectChannelIconIds(server?.channels, referenced);
    for (const group of [
      ...(serverGroups?.serverGroups ?? []),
      ...(channelGroups?.channelGroups ?? []),
    ]) {
      collectPermissionIconIds(group.permissions, referenced);
    }
    for (const entry of catalogs) {
      for (const icon of entry.icons ?? []) {
        if (referenced.has(icon.id)) icons.set(icon.id, icon);
      }
    }
  }
  if (icons.size > 0) {
    hasSelection = true;
    compiled.icons = [...icons.values()];
  }
  return hasSelection ? compiled : null;
}

/**
 * Map imported icon ids to ids allocated by the target server. Icons in the
 * 0..1000 range are built in and remain unchanged, matching the native client.
 */
export function replaceSnapshotIconIds(
  permissions: ServerSnapshotPermission[],
  iconIds: ReadonlyMap<string, number>,
): ServerSnapshotPermission[] {
  return permissions.flatMap(permission => {
    if (permission.id !== "i_icon_id") return [permission];
    const id = String(permission.value);
    if ((permission.value >= 0 && permission.value <= 1000) || iconIds.has(id)) {
      return [{
        ...permission,
        value: permission.value > 1000 && iconIds.has(id)
          ? iconIds.get(id)!
          : permission.value,
      }];
    }
    return [];
  });
}

export function replaceSnapshotChannelIconIds(
  channels: ServerSnapshotChannel[],
  iconIds: ReadonlyMap<string, number>,
): ServerSnapshotChannel[] {
  return channels.map(channel => ({
    ...channel,
    ...(channel.permissions
      ? { permissions: replaceSnapshotIconIds(channel.permissions, iconIds) }
      : {}),
    ...(channel.channels?.length
      ? { channels: replaceSnapshotChannelIconIds(channel.channels, iconIds) }
      : {}),
  }));
}

export type SnapshotConflictName =
  | { action: "create"; name: string }
  | { action: "skip" }
  | { action: "renameExisting"; existingName: string; newName: string };

/**
 * Resolve one same-kind name conflict according to the three native modes.
 * Existing names are compared exactly, as TeamSpeak names are case-sensitive.
 */
export function resolveSnapshotNameConflict(
  requestedName: string,
  existingNames: ReadonlySet<string>,
  resolution: ServerSnapshotConflictResolution,
): SnapshotConflictName {
  if (!existingNames.has(requestedName)) return { action: "create", name: requestedName };
  if (resolution === "skip") return { action: "skip" };
  if (resolution === "rename_new") {
    for (let suffix = 1; ; suffix += 1) {
      const candidate = `${requestedName} (${suffix})`;
      if (!existingNames.has(candidate)) return { action: "create", name: candidate };
    }
  }
  for (let suffix = 1; suffix <= 100; suffix += 1) {
    const candidate = suffix === 1 ? `OLD ${requestedName}` : `OLD ${requestedName} (${suffix})`;
    if (!existingNames.has(candidate)) {
      return { action: "renameExisting", existingName: requestedName, newName: candidate };
    }
  }
  return { action: "skip" };
}
