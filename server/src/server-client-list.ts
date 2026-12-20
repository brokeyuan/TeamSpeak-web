import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import { readVoiceRows } from "./voice-rows.js";

export const clientListPageLimits = [10, 25, 50, 100, 200] as const;
export type ClientListPageLimit = typeof clientListPageLimits[number];

export interface ServerClientListEntry {
  id: string;
  lastNickname: string;
  description: string;
  uid: string;
  ip: string;
  created: number;
  lastConnected: number;
  totalConnections: number;
  loginName: string;
  /** Resolved for the current actor when this page contains target entries. */
  canBan?: boolean;
}

export interface ServerClientListPage {
  offset: number;
  limit: ClientListPageLimit;
  total: number;
  rows: ServerClientListEntry[];
}

export interface ServerClientSearchResult {
  query: string;
  by: "nickname" | "uid";
  rows: ServerClientListEntry[];
}

export interface ServerClientListCapabilities {
  list: boolean;
  search: boolean;
  details: boolean;
  deleteDatabase: boolean;
  banCreate: boolean;
  maxBanDuration: number;
  manageIcons: boolean;
  clientPermissions: boolean;
  homebaseList: boolean;
  homebaseManage: boolean;
}

export type ServerClientListOperation =
  | { action: "capabilities" }
  | { action: "list"; offset: number; limit: ClientListPageLimit }
  | { action: "search"; query: string; by: "nickname" | "uid" }
  | { action: "delete"; id: string };

export type ServerClientListFailure = "empty" | "denied" | "unavailable";

export class ServerClientListError extends Error {
  constructor(
    readonly failure: ServerClientListFailure,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ServerClientListError";
  }
}

const listPermission = "b_virtualserver_client_dblist";
const searchPermission = "b_virtualserver_client_dbsearch";
const detailsPermission = "b_virtualserver_client_dbinfo";
const deletePermission = "b_client_delete_dbproperties";
const banCreatePermission = "b_client_ban_create";
const maxBanDurationPermission = "i_client_ban_max_bantime";
const banPowerPermission = "i_client_ban_power";
const neededBanPowerPermission = "i_client_needed_ban_power";
const manageIconsPermission = "b_icon_manage";
const clientPermissionsPermission = "b_virtualserver_client_permission_list";
const homebaseListPermission = "b_virtualserver_homebase_list";
const homebaseManagePermission = "b_virtualserver_homebase_manage";
const permissions = [
  listPermission,
  searchPermission,
  detailsPermission,
  deletePermission,
  banCreatePermission,
  maxBanDurationPermission,
  banPowerPermission,
  manageIconsPermission,
  clientPermissionsPermission,
  homebaseListPermission,
  homebaseManagePermission,
];
const permissionArguments = permissions.map(name => "permsid=" + name).join("|");
const maximumOffset = 0xffff_ffff;
const maximumDatabaseId = 0xffff_ffff_ffff_ffffn;

function uniqueIdentifier(value: string | undefined): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 &&
    !/[\u0000-\u001f\u007f]/.test(value);
}

function commandUniqueIdentifier(value: string | undefined): value is string {
  return uniqueIdentifier(value) && /^[A-Za-z0-9+/=_-]+$/.test(value);
}

function unsigned(value: string | undefined, maximum = Number.MAX_SAFE_INTEGER): number | undefined {
  if (!/^\d{1,16}$/.test(value ?? "")) return undefined;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) return undefined;
  return parsed;
}

function epoch(value: string | undefined): number | undefined {
  const parsed = unsigned(value);
  if (parsed === undefined) return undefined;
  return parsed >= 1_000_000_000_000 ? Math.floor(parsed / 1000) : parsed;
}

function databaseId(value: string | undefined): string | undefined {
  if (!/^[1-9]\d{0,19}$/.test(value ?? "")) return undefined;
  return BigInt(value!) <= maximumDatabaseId ? value : undefined;
}

function safeField(value: string | undefined): string {
  return value ?? "";
}

export function classifyServerClientListError(error: unknown): ServerClientListFailure {
  if (error instanceof ServerError) {
    if (error.id === "1281") return "empty";
    if (error.id === "2568") return "denied";
  }
  return "unavailable";
}

function classifiedError(error: unknown): ServerClientListError {
  const failure = classifyServerClientListError(error);
  if (failure === "denied") {
    return new ServerClientListError("denied", "Insufficient client permissions", "2568");
  }
  if (error instanceof ServerError) {
    return new ServerClientListError(
      "unavailable",
      "TeamSpeak could not read the client database",
      /^\d{1,6}$/.test(error.id) ? error.id : undefined,
    );
  }
  if (error instanceof Error && error.name === "CommandTimeoutError") {
    return new ServerClientListError("unavailable", "TeamSpeak did not answer the client database request");
  }
  return new ServerClientListError(
    "unavailable",
    error instanceof Error ? error.message : "The client database request failed",
  );
}

export function parseServerClientListEntry(row: Record<string, string>): ServerClientListEntry {
  const id = databaseId(row["client_database_id"] ?? row["cldbid"]);
  const uid = row["client_unique_identifier"] ?? "";
  const created = epoch(row["client_created"]);
  const lastConnected = epoch(row["client_lastconnected"]);
  const totalConnections = unsigned(row["client_totalconnections"]);
  if (id === undefined || !uniqueIdentifier(uid) || created === undefined ||
      lastConnected === undefined || totalConnections === undefined) {
    throw new Error("TeamSpeak returned an invalid client database entry");
  }
  return {
    id,
    lastNickname: safeField(row["client_nickname"]),
    description: safeField(row["client_description"]),
    uid,
    ip: safeField(row["client_lastip"]),
    created,
    lastConnected,
    totalConnections,
    loginName: safeField(row["client_login_name"]),
  };
}

function permissionEnabled(rows: Record<string, string>[], name: string): boolean {
  return rows.some(row => row["permsid"] === name && row["permvalue"] === "1" && row["permnegated"] !== "1");
}

function permissionInteger(rows: Record<string, string>[], name: string): number | undefined {
  const row = rows.find(candidate =>
    candidate["permsid"] === name && candidate["permnegated"] !== "1" &&
    /^-?\d{1,10}$/.test(candidate["permvalue"] ?? ""));
  if (!row) return undefined;
  const value = Number(row["permvalue"]);
  return Number.isSafeInteger(value) && value >= -2_147_483_648 && value <= 2_147_483_647
    ? value : undefined;
}

function rowInteger(row: Record<string, string>, ...names: string[]): number | undefined {
  for (const name of names) {
    const value = row[name];
    if (value === undefined) continue;
    if (!/^-?\d{1,10}$/.test(value)) return undefined;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= -2_147_483_648 && parsed <= 2_147_483_647
      ? parsed : undefined;
  }
  return undefined;
}

async function inspectPermissions(client: Client): Promise<Record<string, string>[]> {
  try {
    return await client.execCommandWithResponse("permget " + permissionArguments, 3500);
  } catch (error) {
    if (error instanceof ServerError && error.id === "2568") return [];
    throw classifiedError(error);
  }
}

/**
 * Checks the exact native menu capabilities. Some restricted roles can list
 * clients but cannot inspect resolved permissions, so callers may request a
 * read-only list probe without elevation.
 */
export async function readServerClientListCapabilities(
  client: Client,
  probeList = false,
): Promise<ServerClientListCapabilities> {
  let rows: Record<string, string>[];
  try {
    rows = await inspectPermissions(client);
  } catch (error) {
    if (!(error instanceof ServerClientListError) || error.failure !== "denied") throw error;
    rows = [];
  }
  let list = permissionEnabled(rows, listPermission);
  if (!list && probeList) {
    try {
      await readServerClientListPage(client, 0, 10);
      list = true;
    } catch (error) {
      if (!(error instanceof ServerClientListError) || error.failure !== "denied") throw error;
    }
  }
  const maxBanDuration = permissionInteger(rows, maxBanDurationPermission) ?? 0;
  const canCreateBan = permissionEnabled(rows, banCreatePermission) &&
    (maxBanDuration === -1 || maxBanDuration > 0);
  return {
    list,
    search: permissionEnabled(rows, searchPermission),
    details: permissionEnabled(rows, detailsPermission),
    deleteDatabase: permissionEnabled(rows, deletePermission),
    banCreate: canCreateBan,
    maxBanDuration,
    manageIcons: permissionEnabled(rows, manageIconsPermission),
    clientPermissions: permissionEnabled(rows, clientPermissionsPermission),
    homebaseList: permissionEnabled(rows, homebaseListPermission),
    homebaseManage: permissionEnabled(rows, homebaseManagePermission),
  };
}

export function validateClientListPage(offset: number, limit: ClientListPageLimit): void {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > maximumOffset ||
      !clientListPageLimits.includes(limit)) {
    throw new Error("Invalid TeamSpeak client list page");
  }
}

export async function readServerClientListPage(
  client: Client,
  offset: number,
  limit: ClientListPageLimit,
): Promise<ServerClientListPage> {
  validateClientListPage(offset, limit);
  let rows: Record<string, string>[];
  try {
    const command = buildCommand("clientdblist", {
      start: String(offset),
      duration: String(limit),
    }) + " -count";
    rows = await client.execCommandWithResponse(command, 5000);
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") {
      return { offset, limit, total: 0, rows: [] };
    }
    throw classifiedError(error);
  }
  const declaredTotal = rows.map(row => unsigned(row["count"])).find(total => total !== undefined);
  if (declaredTotal === undefined) {
    throw new ServerClientListError("unavailable", "TeamSpeak did not return the client database count");
  }
  const entries = rows.filter(row =>
    row["client_database_id"] !== undefined || row["cldbid"] !== undefined,
  );
  return {
    offset,
    limit,
    total: declaredTotal,
    rows: entries.map(parseServerClientListEntry),
  };
}

interface BanContext {
  ownDatabaseId: string | undefined;
  ownBanPower: number;
  onlineChannels: Map<string, string>;
  defaultChannelId: string | undefined;
}

async function readBanContext(
  client: Client,
  capabilities: ServerClientListCapabilities,
  deadline: number,
): Promise<BanContext | undefined> {
  if (!capabilities.banCreate || deadline <= Date.now()) return undefined;
  const permissionRows = await inspectPermissions(client).catch(() => []);
  const ownBanPower = permissionInteger(permissionRows, banPowerPermission);
  if (ownBanPower === undefined || ownBanPower <= 0) return undefined;
  const timeout = Math.max(250, Math.min(3500, deadline - Date.now()));

  const [ownRows, clientRows, channelRows] = await Promise.all([
    client.execCommandWithResponse("whoami", timeout).catch(() => []),
    readVoiceRows(client, "clientlist", timeout).catch(() => []),
    readVoiceRows(client, "channellist", timeout).catch(() => []),
  ]);
  const ownDatabaseId = databaseId(
    ownRows[0]?.["client_database_id"] ?? ownRows[0]?.["cldbid"],
  );
  const onlineChannels = new Map<string, string>();
  for (const row of clientRows) {
    const id = databaseId(row["client_database_id"] ?? row["cldbid"]);
    const channelId = row["cid"];
    if (id !== undefined && channelId !== undefined && /^[1-9]\d{0,19}$/.test(channelId)) {
      onlineChannels.set(id, channelId);
    }
  }
  const defaultChannelId = channelRows
    .find(row => row["channel_flag_default"] === "1")
    ?.["cid"];
  return {
    ownDatabaseId,
    ownBanPower,
    onlineChannels,
    defaultChannelId: defaultChannelId && /^[1-9]\d{0,19}$/.test(defaultChannelId)
      ? defaultChannelId : undefined,
  };
}

async function canBanTarget(
  client: Client,
  context: BanContext,
  targetId: string,
  deadline: number,
): Promise<boolean> {
  if (context.ownDatabaseId === targetId || deadline <= Date.now()) return false;
  const channelId = context.onlineChannels.get(targetId) ?? context.defaultChannelId;
  if (!channelId) return false;
  try {
    const command = buildCommand("permoverview", {
      cid: channelId,
      cldbid: targetId,
    }) + " permsid=" + neededBanPowerPermission;
    const rows = await readVoiceRows(
      client,
      command,
      Math.max(250, Math.min(3500, deadline - Date.now())),
    );
    const values = rows.map(row => rowInteger(row, "permvalue", "v"));
    if (values.some(value => value === undefined)) return false;
    const threshold = values.length === 0
      ? 0
      : values.reduce<number>((maximum, value) => Math.max(maximum, value ?? 0), 0);
    return context.ownBanPower >= threshold;
  } catch {
    return false;
  }
}

async function annotateBanCapabilities(
  client: Client,
  capabilities: ServerClientListCapabilities,
  rows: ServerClientListEntry[],
  deadline: number,
): Promise<ServerClientListEntry[]> {
  const context = await readBanContext(client, capabilities, deadline);
  if (!context) {
    return rows.map(row => ({ ...row, canBan: false }));
  }
  const annotated: ServerClientListEntry[] = [];
  for (const row of rows) {
    annotated.push({
      ...row,
      canBan: await canBanTarget(client, context, row.id, deadline),
    });
  }
  return annotated;
}

function validSearchQuery(value: string, by: "nickname" | "uid"): boolean {
  if (!value || value.length > 100 || /[\u0000-\u001f\u007f]/.test(value)) return false;
  if (by !== "nickname" && by !== "uid") return false;
  return by === "uid" ? commandUniqueIdentifier(value) : true;
}

async function findDatabaseIds(
  client: Client,
  query: string,
  by: "nickname" | "uid",
): Promise<string[]> {
  const pattern = by === "nickname" ? "%" + query + "%" : query;
  let rows: Record<string, string>[];
  try {
    const command = buildCommand("clientdbfind", { pattern }) + (by === "uid" ? " -uid" : "");
    rows = await client.execCommandWithResponse(command, 5000);
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") return [];
    throw classifiedError(error);
  }
  const ids = rows.map(row => databaseId(row["cldbid"]));
  if (ids.some(id => id === undefined)) {
    throw new ServerClientListError("unavailable", "TeamSpeak returned an invalid client database ID");
  }
  return [...new Set(ids as string[])];
}

async function readDatabaseEntries(
  client: Client,
  ids: string[],
  deadline: number,
): Promise<ServerClientListEntry[]> {
  const entries: ServerClientListEntry[] = [];
  for (let index = 0; index < ids.length; index += 50) {
    if (deadline <= Date.now()) {
      throw new ServerClientListError("unavailable", "The client database request expired");
    }
    const batch = ids.slice(index, index + 50);
    if (batch.length === 0) continue;
    let rows: Record<string, string>[];
    try {
      const command = "clientdbinfo " + batch.map(id => `cldbid=${id}`).join("|");
      rows = await client.execCommandWithResponse(command, 5000);
    } catch (error) {
      if (error instanceof ServerError && error.id === "1281") continue;
      throw classifiedError(error);
    }
    const parsed = rows.map(parseServerClientListEntry);
    const byId = new Map(parsed.map(entry => [entry.id, entry]));
    for (const id of batch) {
      const entry = byId.get(id);
      if (entry) entries.push(entry);
    }
  }
  return entries;
}

export async function searchServerClientDatabase(
  client: Client,
  query: string,
  by: "nickname" | "uid",
  deadline = Date.now() + 15_000,
): Promise<ServerClientSearchResult> {
  if (!validSearchQuery(query, by)) throw new Error("Invalid TeamSpeak client database search");
  const ids = await findDatabaseIds(client, query, by);
  return { query, by, rows: await readDatabaseEntries(client, ids, deadline) };
}

export async function deleteServerClientDatabaseEntry(
  client: Client,
  id: string,
): Promise<{ deletedId: string }> {
  const validId = databaseId(id);
  if (validId === undefined) throw new Error("Invalid TeamSpeak client database ID");
  try {
    await client.execCommandWithResponse(`clientdbdelete cldbid=${validId}`, 5000);
  } catch (error) {
    throw classifiedError(error);
  }
  return { deletedId: validId };
}

export async function operateServerClientList(
  client: Client,
  operation: ServerClientListOperation,
  active: () => boolean,
  deadline = Date.now() + 15_000,
) {
  if (!operation || typeof operation !== "object" ||
      !["capabilities", "list", "search", "delete"].includes(operation.action)) {
    throw new Error("Invalid TeamSpeak client list operation");
  }
  if (!active()) throw new ServerClientListError("unavailable", "The TeamSpeak connection changed");
  if (deadline <= Date.now()) throw new ServerClientListError("unavailable", "The client database request expired");
  const capabilities = await readServerClientListCapabilities(client, operation.action === "list");
  if (!active()) throw new ServerClientListError("unavailable", "The TeamSpeak connection changed");
  if (operation.action === "capabilities") return { capabilities };
  if (operation.action === "list") {
    if (!capabilities.list) throw new ServerClientListError("denied", "Insufficient client permissions", "2568");
    const page = await readServerClientListPage(client, operation.offset, operation.limit);
    const rows = await annotateBanCapabilities(client, capabilities, page.rows, deadline);
    if (!active()) throw new ServerClientListError("unavailable", "The TeamSpeak connection changed");
    return {
      capabilities,
      ...page,
      rows,
    };
  }
  if (operation.action === "delete") {
    if (!capabilities.deleteDatabase) {
      throw new ServerClientListError("denied", "Insufficient client permissions", "2568");
    }
    const deleted = await deleteServerClientDatabaseEntry(client, operation.id);
    if (!active()) throw new ServerClientListError("unavailable", "The TeamSpeak connection changed");
    return { capabilities, ...deleted };
  }
  if (!capabilities.search) {
    throw new ServerClientListError("denied", "Insufficient client permissions", "2568");
  }
  const result = await searchServerClientDatabase(client, operation.query, operation.by, deadline);
  const rows = await annotateBanCapabilities(client, capabilities, result.rows, deadline);
  if (!active()) throw new ServerClientListError("unavailable", "The TeamSpeak connection changed");
  return {
    capabilities,
    ...result,
    rows,
  };
}
