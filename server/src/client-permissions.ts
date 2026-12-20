import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import { readFile } from "node:fs/promises";
import { readVoiceRows } from "./voice-rows.js";
import { cachedPermissionCatalog } from "./needed-permissions.js";
import type { ClientEntry, WorkspaceClientTarget } from "./protocol.js";

type ClientPermissionTarget = ClientEntry | WorkspaceClientTarget;

export type ClientPermissionScope = "client" | "channelClient";
export type PermissionScope = ClientPermissionScope;

export interface ClientPermissionCatalogRow {
  /** TeamSpeak permission name, used as the stable protocol identifier. */
  id: string;
  name: string;
  editable?: boolean;
}
export type PermissionCatalogRow = ClientPermissionCatalogRow;

export interface ClientPermissionRow extends ClientPermissionCatalogRow {
  /** Null marks a catalog permission which is not assigned in this scope. */
  value: number | null;
  negated?: boolean;
  skip?: boolean;
}

export type PermissionRow = ClientPermissionRow;

export interface ClientPermissionGrantedRow extends ClientPermissionCatalogRow {
  value: number;
  negated?: boolean;
  skip?: boolean;
}
export type PermissionGrantedRow = ClientPermissionGrantedRow;

export interface ClientPermissionEdit {
  /** TeamSpeak permission name. A null value removes the assignment. */
  id: string;
  value: number | null;
  negated?: boolean;
  skip?: boolean;
}

export type PermissionEdit = ClientPermissionEdit;

export interface ClientPermissionReport {
  /** Present for Channel Client Permissions to reject a stale channel target. */
  channelId?: string;
  canListPermissions: boolean;
  serverVersion: string;
  serverVersionIncompatible: boolean;
  editable: boolean;
  granted: ClientPermissionGrantedRow[];
  catalog: ClientPermissionCatalogRow[];
  /** Catalog-ordered complete view, including unassigned rows. */
  rows: ClientPermissionRow[];
}
export type PermissionReport = ClientPermissionReport;

const permissionName = /^[a-z][a-z0-9_]{0,127}$/;
const positiveId = /^[1-9]\d{0,19}$/;
const catalogCache = new WeakMap<Client, Promise<ClientPermissionCatalogRow[]>>();
const serverVersionCache = new WeakMap<Client, Promise<string>>();
const observedServerVersion = new WeakMap<Client, string>();
let bundledCatalogCache: Promise<ClientPermissionCatalogRow[]> | undefined;
let bundledNumericCatalogCache: Promise<Map<string, number>> | undefined;

function integer(value: string | undefined): number | undefined {
  if (value === undefined || !/^-?\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function flag(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === "0") return false;
  if (value === "1") return true;
  throw new Error("TeamSpeak returned an invalid permission flag");
}

function target(
  clientTarget: ClientPermissionTarget,
  scope: ClientPermissionScope,
  fallbackChannelId?: string,
): { dbId: string; channelId?: string } {
  if (scope !== "client" && scope !== "channelClient") throw new Error("Invalid TeamSpeak permission scope");
  if ("kind" in clientTarget && clientTarget.kind === "clientDatabase") {
    if (scope === "channelClient") throw new Error("Channel Client Permissions require an online TeamSpeak member");
    if (!positiveId.test(clientTarget.databaseId ?? "")) {
      throw new Error("The TeamSpeak client database ID is unavailable");
    }
    return {
      dbId: clientTarget.databaseId,
      channelId: fallbackChannelId && positiveId.test(fallbackChannelId) ? fallbackChannelId : undefined,
    };
  }
  if ("kind" in clientTarget && clientTarget.kind !== "member") {
    throw new Error("Invalid TeamSpeak permission target");
  }
  if (!("type" in clientTarget) || clientTarget.type !== 0) {
    throw new Error("The TeamSpeak member is no longer available");
  }
  const channelId = clientTarget.cid && positiveId.test(clientTarget.cid) ? clientTarget.cid :
    fallbackChannelId && positiveId.test(fallbackChannelId) ? fallbackChannelId : undefined;
  if (scope === "channelClient" && !channelId) throw new Error("The TeamSpeak channel is unavailable");
  const dbId = clientTarget.dbId;
  if (!dbId || !positiveId.test(dbId)) throw new Error("The TeamSpeak member database ID is unavailable");
  return { dbId, channelId };
}

function catalogFrom(rows: Record<string, string>[]): ClientPermissionCatalogRow[] {
  const seen = new Set<string>();
  const catalog: ClientPermissionCatalogRow[] = [];
  for (const row of rows) {
    const name = row["permname"] ?? row["permsid"];
    if (!name || !permissionName.test(name) || seen.has(name)) continue;
    seen.add(name);
    catalog.push({ id: name, name });
  }
  if (!catalog.length) throw new Error("TeamSpeak did not return the permission catalog");
  return catalog;
}

async function bundledPermissionCatalog(): Promise<ClientPermissionCatalogRow[]> {
  bundledCatalogCache ??= readFile(
    new URL("../../public/permission-labels.json", import.meta.url),
    "utf8",
  ).then((text) => {
    const labels = JSON.parse(text) as {
      en?: Record<string, string>;
      groups?: Array<{ sections?: Array<{ permissions?: string[] }> }>;
    };
    const grouped = (labels.groups ?? []).flatMap(group =>
      (group.sections ?? []).flatMap(section => section.permissions ?? []));
    const ids = grouped.length ? grouped : Object.keys(labels.en ?? {}).sort();
    const catalog = ids.flatMap((id) => {
      if (!permissionName.test(id)) return [];
      const name = labels.en?.[id] ?? id;
      return [{ id, name: name || id }];
    });
    if (!catalog.length) throw new Error("The bundled permission catalog is empty");
    return catalog;
  });
  return bundledCatalogCache;
}

function bundledNumericPermissionCatalog(): Promise<Map<string, number>> {
  bundledNumericCatalogCache ??= readFile(
    new URL("../../public/ts3-permission-catalog.json", import.meta.url),
    "utf8",
  ).then((text) => {
    const catalog = JSON.parse(text) as {
      permissions?: Array<{ id?: unknown; name?: unknown }>;
    };
    const byName = new Map<string, number>();
    for (const permission of catalog.permissions ?? []) {
      if (
        typeof permission.id !== "number" ||
        !Number.isSafeInteger(permission.id) ||
        permission.id < 0 ||
        typeof permission.name !== "string" ||
        !permissionName.test(permission.name)
      ) {
        continue;
      }
      byName.set(permission.name, permission.id);
    }
    if (!byName.size) throw new Error("The bundled numeric permission catalog is empty");
    return byName;
  });
  return bundledNumericCatalogCache;
}

async function permissionNumericId(client: Client, name: string): Promise<number> {
  const observed = await cachedPermissionCatalog(client, 250);
  const live = observed?.permissions.find(permission => permission.name === name);
  if (live) return live.id;

  const bundled = await bundledNumericPermissionCatalog();
  const id = bundled.get(name);
  if (id === undefined) {
    throw new Error(`TeamSpeak did not provide a numeric ID for ${name}`);
  }
  return id;
}

function permissionCatalog(client: Client): Promise<ClientPermissionCatalogRow[]> {
  let pending = catalogCache.get(client);
  if (!pending) {
    pending = cachedPermissionCatalog(client, 150)
      .then(cache => cache
        ? cache.permissions.map(permission => ({
          id: permission.name,
          name: permission.name,
        }))
        : readVoiceRows(client, "permissionlist", 8_000).then(catalogFrom))
      .catch((error) => {
        // The native client uses the catalogue delivered by its voice
        // connection. Some TS3 identities can list a target member's
        // permissions without holding the broader ServerQuery permission-list
        // capability. The bundled catalogue is the same set used by the
        // native labels and keeps the workspace usable in that valid case.
        if (error instanceof ServerError && error.id === "2568") {
          return bundledPermissionCatalog();
        }
        throw error;
      });
    catalogCache.set(client, pending);
    pending.catch(() => {
      if (catalogCache.get(client) === pending) catalogCache.delete(client);
    });
  }
  return pending;
}

function normalizeServerVersion(version: string | undefined): string {
  const trimmed = version?.trim() ?? "";
  const buildMarker = trimmed.indexOf(" [");
  return (buildMarker < 0 ? trimmed : trimmed.slice(0, buildMarker)).trim();
}

/** Retain the version delivered by the voice welcome packet. */
export function rememberServerVersion(client: Client, version: string | undefined): void {
  const normalized = normalizeServerVersion(version);
  if (/^\d+\.\d+\.\d+$/.test(normalized)) observedServerVersion.set(client, normalized);
}

function serverVersion(client: Client): Promise<string> {
  const observed = observedServerVersion.get(client);
  if (observed) return Promise.resolve(observed);
  let pending = serverVersionCache.get(client);
  if (!pending) {
    pending = client.execCommandWithResponse("serverinfo", 3_500)
      .then(([row]) => normalizeServerVersion(row?.["virtualserver_version"]));
    serverVersionCache.set(client, pending);
    pending.catch(() => {
      if (serverVersionCache.get(client) === pending) serverVersionCache.delete(client);
    });
  }
  return pending;
}

function grantedFrom(rows: Record<string, string>[]): ClientPermissionGrantedRow[] {
  const granted = new Map<string, ClientPermissionGrantedRow>();
  for (const row of rows) {
    const name = row["permsid"] ?? row["permname"];
    const value = integer(row["permvalue"]);
    if (!name || !permissionName.test(name) || value === undefined) {
      throw new Error("TeamSpeak returned an incomplete permission assignment");
    }
    const negated = flag(row["permnegated"]);
    const skip = flag(row["permskip"]);
    granted.set(name, {
      id: name,
      name,
      value,
      ...(negated === undefined ? {} : { negated }),
      ...(skip === undefined ? {} : { skip }),
    });
  }
  return [...granted.values()];
}

async function readGranted(
  client: Client,
  scope: ClientPermissionScope,
  ids: { dbId: string; channelId?: string },
): Promise<ClientPermissionGrantedRow[]> {
  const command = scope === "client"
    ? buildCommand("clientpermlist", { cldbid: ids.dbId }) + " -permsid"
    : buildCommand("channelclientpermlist", { cid: ids.channelId!, cldbid: ids.dbId }) + " -permsid";
  try {
    return grantedFrom(await readVoiceRows(client, command, 5_000));
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") return [];
    throw error;
  }
}

/**
 * Read one TS3 member permission scope through the current voice identity.
 * Both list commands deliver their rows as notifications before the SDK ack.
 */
export async function readClientPermissions(
  client: Client,
  member: ClientPermissionTarget,
  scope: ClientPermissionScope,
  fallbackChannelId?: string,
): Promise<ClientPermissionReport> {
  const ids = target(member, scope, fallbackChannelId);
  const version = await serverVersion(client);
  let assigned: ClientPermissionGrantedRow[];
  try {
    // The list command itself is the authoritative capability check. Unlike
    // permget, it does not require b_client_info_view in addition to the
    // native permission-list privilege.
    assigned = await readGranted(client, scope, ids);
  } catch (error) {
    if (!(error instanceof ServerError) || error.id !== "2568") throw error;
    return {
      ...(scope === "channelClient" ? { channelId: ids.channelId } : {}),
      canListPermissions: false,
      serverVersion: version,
      serverVersionIncompatible: version === "3.12.0",
      editable: false,
      granted: [],
      catalog: [],
      rows: [],
    };
  }
  const catalog = await permissionCatalog(client);
  const byName = new Map(assigned.map(row => [row.id, row]));
  const rows: ClientPermissionRow[] = catalog.map(row => {
    const grant = byName.get(row.id);
    return grant ? { ...row, ...grant } : { ...row, value: null };
  });
  const catalogNames = new Set(catalog.map(row => row.id));
  for (const grant of assigned) {
    if (!catalogNames.has(grant.id)) rows.push({ ...grant, editable: false });
  }
  return {
    ...(scope === "channelClient" ? { channelId: ids.channelId } : {}),
    canListPermissions: true,
    serverVersion: version,
    serverVersionIncompatible: version === "3.12.0",
    editable: version !== "3.12.0",
    granted: assigned,
    catalog,
    rows,
  };
}

/** Probe the exact list command used by the native permission workspace. */
export async function hasClientPermissionList(
  client: Client,
  member: ClientPermissionTarget,
  scope: ClientPermissionScope,
  fallbackChannelId?: string,
): Promise<boolean> {
  try {
    const ids = target(member, scope, fallbackChannelId);
    await readGranted(client, scope, ids);
    return true;
  } catch (error) {
    if (error instanceof ServerError && error.id === "2568") return false;
    throw error;
  }
}

function validateEdit(edit: ClientPermissionEdit): ClientPermissionEdit {
  if (!edit || typeof edit !== "object" || typeof edit.id !== "string" || !permissionName.test(edit.id)) {
    throw new Error("Invalid TeamSpeak permission");
  }
  if (edit.value !== null && (!Number.isSafeInteger(edit.value) || edit.value < -2_147_483_648 || edit.value > 2_147_483_647)) {
    throw new Error("Invalid TeamSpeak permission value");
  }
  if (edit.value !== null && edit.id.startsWith("b_") && edit.value !== 0 && edit.value !== 1) {
    throw new Error("Boolean TeamSpeak permissions must be 0 or 1");
  }
  for (const key of ["negated", "skip"] as const) {
    if (edit[key] !== undefined && typeof edit[key] !== "boolean") {
      throw new Error("Invalid TeamSpeak permission flag");
    }
  }
  return edit;
}

function permissionEditDebug(
  stage: "start" | "complete" | "failed",
  scope: ClientPermissionScope,
  ids: { dbId: string; channelId?: string },
  edit: ClientPermissionEdit,
  error?: unknown,
): void {
  if (process.env["TSWEB_PERMISSION_DEBUG"] !== "1") return;
  const suffix = error === undefined
    ? ""
    : ` error=${error instanceof Error ? error.message : String(error)}`;
  console.log(
    `[workspace] client permission edit stage=${stage} scope=${scope}` +
    ` cldbid=${ids.dbId} cid=${ids.channelId ?? ""} permission=${edit.id}` +
    ` value=${edit.value === null ? "remove" : edit.value}` +
    ` negated=${edit.negated === true ? 1 : 0}` +
    ` skip=${edit.skip === true ? 1 : 0}${suffix}`,
  );
}

/** Write one permission through the voice client rather than a ServerQuery session. */
export async function writeClientPermission(
  client: Client,
  member: ClientPermissionTarget,
  scope: ClientPermissionScope,
  edit: ClientPermissionEdit,
  fallbackChannelId?: string,
): Promise<void> {
  const ids = target(member, scope, fallbackChannelId);
  const valid = validateEdit(edit);
  permissionEditDebug("start", scope, ids, valid);
  try {
    const permid = await permissionNumericId(client, valid.id);
    if (scope === "client") {
      if (valid.value === null) {
        await client.execCommand(buildCommand("clientdelperm", { cldbid: ids.dbId, permid: String(permid) }), 5_000);
      } else {
        await client.execCommand(buildCommand("clientaddperm", {
          cldbid: ids.dbId,
          permid: String(permid),
          permvalue: String(valid.value),
          permnegated: valid.negated ? "1" : "0",
          permskip: valid.skip ? "1" : "0",
        }), 5_000);
      }
    } else if (valid.value === null) {
      await client.execCommand(buildCommand("channelclientdelperm", {
        cid: ids.channelId!,
        cldbid: ids.dbId,
        permid: String(permid),
      }), 5_000);
    } else {
      await client.execCommand(buildCommand("channelclientaddperm", {
        cid: ids.channelId!,
        cldbid: ids.dbId,
        permid: String(permid),
        permvalue: String(valid.value),
        permnegated: valid.negated ? "1" : "0",
        permskip: valid.skip ? "1" : "0",
      }), 5_000);
    }
    permissionEditDebug("complete", scope, ids, valid);
  } catch (error) {
    permissionEditDebug("failed", scope, ids, valid, error);
    throw error;
  }
}
