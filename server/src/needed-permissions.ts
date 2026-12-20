import type { Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import { readFile } from "node:fs/promises";
import { readVoiceRows } from "./voice-rows.js";
import { parseDataRow, splitRows } from "./welcome.js";

const NATIVE_CACHE_TRIGGER = buildCommand("clientupdate", {
  client_badges: "overwolf=0:badges=",
  return_code: "1",
});
const CATALOG_TIMEOUT_MS = 5_000;
export const NEEDED_PERMISSION_WAIT_MS = 4_000;
const NEEDED_PERMISSION_QUIET_MS = 100;
const MAX_PENDING_NEEDED_ROWS = 8_192;
const PACKET_TRACE_LIMIT = 80;
const BUNDLED_CATALOG_URL = new URL("../../public/ts3-permission-catalog.json", import.meta.url);
const ATTACHED = new WeakMap<Client, NeededPermissionConnection>();
const TRACED_PACKET_COUNTS = new WeakMap<NeededPermissionConnection, number>();

export interface PermissionSnapshot {
  byName: Map<string, number>;
  byId: Map<string, string>;
}

export interface PermissionCatalogEntry {
  id: number;
  name: string;
  description: string;
}

export interface PermissionCatalogSnapshot {
  permissions: PermissionCatalogEntry[];
  groupEndIds: number[];
}

interface BundledPermissionCatalog {
  permissions?: unknown;
  groupEndIds?: unknown;
}

function integer(value: string | undefined): number | undefined {
  return value !== undefined && /^-?\d+$/.test(value) ? Number(value) : undefined;
}

function permissionName(value: string | undefined): string | undefined {
  return value !== undefined && /^[bi]_[a-z0-9_]+$/.test(value) ? value : undefined;
}

function values(value: string | undefined): string[] {
  return value === undefined ? [] : value.split(",").filter(Boolean);
}

function bundledCatalog(value: unknown): PermissionCatalogSnapshot | undefined {
  if (value === null || typeof value !== "object") return undefined;
  const source = value as BundledPermissionCatalog;
  if (!Array.isArray(source.permissions)) return undefined;
  const permissions: PermissionCatalogEntry[] = [];
  for (const item of source.permissions) {
    if (item === null || typeof item !== "object") continue;
    const candidate = item as Record<string, unknown>;
    const id = candidate["id"];
    const name = candidate["name"];
    const description = candidate["description"];
    if (
      typeof id !== "number" ||
      !Number.isInteger(id) ||
      id < 0 ||
      id >= 32_768 ||
      typeof name !== "string" ||
      permissionName(name) === undefined
    ) {
      continue;
    }
    permissions.push({
      id,
      name,
      description: typeof description === "string" ? description : name,
    });
  }
  if (!permissions.length) return undefined;
  return {
    permissions,
    groupEndIds: Array.isArray(source.groupEndIds)
      ? source.groupEndIds.filter((id): id is number =>
        typeof id === "number" && Number.isInteger(id) && id >= 0)
      : [],
  };
}

let baseCatalog: Promise<PermissionCatalogSnapshot | undefined> | undefined;

function loadBundledCatalog(): Promise<PermissionCatalogSnapshot | undefined> {
  baseCatalog ??= readFile(BUNDLED_CATALOG_URL, "utf8")
    .then(text => bundledCatalog(JSON.parse(text)))
    .catch(() => undefined);
  return baseCatalog;
}

/**
 * The native client builds these two maps during connection setup.
 * `PermissionList` turns permission names into numeric IDs, while
 * `NeededPermissions` supplies the effective values for those IDs.
 */
export class NeededPermissionState {
  readonly #catalogById = new Map<number, PermissionCatalogEntry>();
  readonly #catalogByName = new Map<string, PermissionCatalogEntry>();
  readonly #groupEndIds = new Set<number>();
  #neededById = new Map<number, number>();
  #catalogReady = false;
  #neededReady = false;
  #hasNeededSnapshot = false;
  #neededVersion = 0;

  seedCatalog(snapshot: PermissionCatalogSnapshot): void {
    for (const entry of snapshot.permissions) {
      const name = permissionName(entry.name);
      if (
        name === undefined ||
        !Number.isInteger(entry.id) ||
        entry.id < 0 ||
        entry.id >= 32_768
      ) {
        continue;
      }
      if (this.#catalogById.has(entry.id)) continue;
      const normalized = {
        id: entry.id,
        name,
        description: entry.description || name,
      };
      this.#catalogById.set(entry.id, normalized);
      this.#catalogByName.set(name, normalized);
    }
    for (const id of snapshot.groupEndIds) {
      if (Number.isInteger(id) && id >= 0) this.#groupEndIds.add(id);
    }
    this.#catalogReady = this.#catalogById.size > 0;
  }

  observe(name: string, row: Record<string, string>): void {
    this.observeBatch(name, [row]);
  }

  observeBatch(name: string, rows: readonly Record<string, string>[]): void {
    if (name === "notifypermissionlist") {
      for (const row of rows) {
        const groupEnd = integer(row["group_id_end"]);
        if (groupEnd !== undefined && groupEnd >= 0) this.#groupEndIds.add(groupEnd);

        const ids = values(row["permid"]);
        const names = values(row["permname"] ?? row["permsid"]);
        const descriptions = values(row["permdesc"] ?? row["description"]);
        if (!names.length || (ids.length !== names.length && ids.length !== 1)) continue;
        for (let index = 0; index < names.length; index += 1) {
          const name = permissionName(names[index]);
          const id = integer(ids[ids.length === 1 ? 0 : index]);
          if (id === undefined || id < 0 || id >= 32_768 || name === undefined) continue;
          const entry = {
            id,
            name,
            description: descriptions[descriptions.length === 1 ? 0 : index] ?? name,
          };
          this.#catalogById.set(id, entry);
          this.#catalogByName.set(name, entry);
          this.#catalogReady = true;
        }
      }
      return;
    }

    if (name === "notifyclientneededpermissions") {
      const next = this.#parseNeededRows(rows);
      if (next) {
        // A complete native NeededPermissions event replaces the map. Raw
        // transport notifications use observeIncrementalBatch instead.
        this.#neededById = next;
        this.#neededReady = true;
        this.#hasNeededSnapshot = true;
        this.#neededVersion += 1;
      }
      // Raw transport packets can include a header-only notification or a
      // fragmented row. Malformed raw rows must not erase the last valid
      // snapshot. A genuine revocation has a valid row with value zero.
    }
  }

  /**
   * Raw transport notifications carry incremental permission-map fragments.
   * Validate the whole batch before atomically merging it so a malformed row
   * cannot leave a partially applied update.
   */
  observeIncrementalBatch(name: string, rows: readonly Record<string, string>[]): void {
    if (name !== "notifyclientneededpermissions") {
      this.observeBatch(name, rows);
      return;
    }
    const updates = this.#parseNeededRows(rows);
    if (!updates) return;
    const next = new Map(this.#neededById);
    for (const [id, value] of updates) next.set(id, value);
    this.#neededById = next;
    this.#neededReady = true;
    this.#hasNeededSnapshot = true;
    this.#neededVersion += 1;
  }

  #parseNeededRows(rows: readonly Record<string, string>[]): Map<number, number> | undefined {
    if (rows.length === 0) return undefined;
    const parsed = new Map<number, number>();
    for (const row of rows) {
      const ids = values(row["permid"]);
      const permissionValues = values(row["permvalue"]);
      if (!ids.length || ids.length !== permissionValues.length) return undefined;
      for (let index = 0; index < ids.length; index += 1) {
        const id = integer(ids[index]);
        const value = integer(permissionValues[index]);
        if (id === undefined || id < 0 || id >= 32_768 || value === undefined) {
          return undefined;
        }
        parsed.set(id, value);
      }
    }
    return parsed;
  }

  get ready(): boolean {
    return this.#catalogReady && this.#neededReady;
  }

  get neededVersion(): number {
    return this.#neededVersion;
  }

  markNeededStale(): void {
    this.#neededReady = false;
  }

  snapshot(names: readonly string[]): PermissionSnapshot | undefined {
    if (!this.ready) return undefined;
    return this.#snapshot(names);
  }

  /** Last complete snapshot, retained while a native refresh is in flight. */
  snapshotLast(names: readonly string[]): PermissionSnapshot | undefined {
    if (!this.#catalogReady || !this.#hasNeededSnapshot) return undefined;
    return this.#snapshot(names);
  }

  #snapshot(names: readonly string[]): PermissionSnapshot {
    const byName = new Map<string, number>();
    for (const name of new Set(names)) {
      const entry = this.#catalogByName.get(name);
      const value = entry === undefined ? undefined : this.#neededById.get(entry.id);
      if (value !== undefined) byName.set(name, value);
    }
    return {
      byName,
      byId: new Map([...this.#catalogById].map(([id, entry]) => [String(id), entry.name])),
    };
  }

  catalog(): PermissionCatalogSnapshot | undefined {
    if (!this.#catalogReady) return undefined;
    return {
      permissions: [...this.#catalogById.values()].sort((left, right) => left.id - right.id),
      groupEndIds: [...this.#groupEndIds].sort((left, right) => left - right),
    };
  }

  /** Used only by deterministic tests and diagnostics. */
  counts(): { catalog: number; needed: number } {
    return { catalog: this.#catalogById.size, needed: this.#neededById.size };
  }
}

export class NeededPermissionConnection {
  readonly state = new NeededPermissionState();
  #initializing: Promise<boolean> | undefined;
  #refreshing = false;
  #refreshQueued = false;
  #refreshBaselineVersion: number | undefined;
  #observedNeededAt = 0;
  #pendingNeededRows: Record<string, string>[] = [];
  #pendingNeededStartedAt = 0;
  #neededCommitTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly client: Client,
    private readonly onPacket: ((name: string, row: Record<string, string>) => void) | undefined,
    private readonly catalogLoader: () => Promise<PermissionCatalogSnapshot | undefined>,
  ) {}

  observe(name: string, row: Record<string, string>): void {
    if (name === "notifyclientneededpermissions") {
      this.state.observeIncrementalBatch(name, [row]);
    } else {
      this.state.observe(name, row);
    }
    if (name === "notifyclientneededpermissions") this.#observedNeededAt = Date.now();
    this.onPacket?.(name, row);
  }

  observeBatch(name: string, rows: readonly Record<string, string>[]): void {
    if (name === "notifyclientneededpermissions") {
      if (this.#pendingNeededRows.length === 0) {
        this.#pendingNeededStartedAt = Date.now();
      }
      this.#observedNeededAt = Date.now();
      for (const row of rows) {
        if (this.#pendingNeededRows.length >= MAX_PENDING_NEEDED_ROWS) break;
        this.#pendingNeededRows.push(row);
      }
      if (this.#neededCommitTimer) clearTimeout(this.#neededCommitTimer);
      this.#neededCommitTimer = setTimeout(() => {
        this.#neededCommitTimer = undefined;
        const pending = this.#pendingNeededRows;
        this.#pendingNeededRows = [];
        this.state.observeIncrementalBatch(name, pending);
        if (process.env["TSWEB_PERMISSION_DEBUG"] === "1") {
          console.log(
            "[ts] permission snapshot committed " +
            JSON.stringify({
              ...this.state.counts(),
              pendingRows: pending.length,
              pendingWindowMs: Date.now() - this.#pendingNeededStartedAt,
            }),
          );
        }
      }, NEEDED_PERMISSION_QUIET_MS);
    } else {
      this.state.observeBatch(name, rows);
    }
    for (const row of rows) this.onPacket?.(name, row);
  }

  initialize(): Promise<boolean> {
    if (this.#initializing) return this.#initializing;
    this.#initializing = this.#initialize().finally(() => {
      this.#initializing = undefined;
    });
    return this.#initializing;
  }

  refresh(): void {
    if (this.client.status !== 2 || this.client.clientID() <= 0) return;
    // Raw TS3 notifications are incremental. Once any valid needed-permission
    // fragment has arrived, keep the merged map usable while later fragments
    // replace individual IDs. Repeated refreshes commonly follow client moves
    // and group changes, and invalidating the whole map here would hide a menu
    // after the server had already delivered the complete replacement.
    if (this.state.counts().needed === 0) this.state.markNeededStale();
    else if (!this.#refreshing && this.#refreshBaselineVersion === undefined) {
      this.#refreshBaselineVersion = this.state.neededVersion;
    }
    if (this.#refreshing) {
      this.#refreshQueued = true;
      return;
    }
    this.#refreshing = true;
    void this.client.sendCommandNoWait(NATIVE_CACHE_TRIGGER).catch(() => {}).finally(() => {
      this.#refreshing = false;
      if (this.#refreshQueued) {
        this.#refreshQueued = false;
        this.refresh();
      }
    });
  }

  async waitForReady(timeoutMs = 250): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const refreshedAfterRequest =
        this.#refreshBaselineVersion !== undefined &&
        this.state.neededVersion > this.#refreshBaselineVersion;
      if (refreshedAfterRequest) this.#refreshBaselineVersion = undefined;
      if (
        this.state.ready &&
        this.#refreshBaselineVersion === undefined
      ) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    // Keep the last valid map usable if TS3 does not answer a refresh. Action
    // permissions still prefer the post-refresh version for the wait window.
    this.#refreshBaselineVersion = undefined;
    return this.state.ready;
  }

  async waitForCatalog(timeoutMs = 250): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (!this.catalog() && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    return this.catalog() !== undefined;
  }

  snapshot(names: readonly string[]): PermissionSnapshot | undefined {
    return this.state.snapshot(names);
  }

  snapshotLast(names: readonly string[]): PermissionSnapshot | undefined {
    return this.state.snapshotLast(names);
  }

  catalog(): PermissionCatalogSnapshot | undefined {
    return this.state.catalog();
  }

  async #initialize(): Promise<boolean> {
    const catalog = this.#loadCatalog();
    await this.client.sendCommandNoWait(NATIVE_CACHE_TRIGGER).catch(() => {});
    const deadline = Date.now() + NEEDED_PERMISSION_WAIT_MS;
    while (this.#observedNeededAt === 0 && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    await catalog;
    return this.waitForReady(NEEDED_PERMISSION_QUIET_MS * 4);
  }

  async #loadCatalog(): Promise<void> {
    const bundled = await this.catalogLoader();
    if (bundled) this.state.seedCatalog(bundled);
    if (this.state.counts().catalog > 0) {
      // The runtime notifypermissionlist packets still overwrite entries by
      // numeric ID. The explicit command is unnecessary when the bundled
      // TS3 catalogue already populated the same map.
      return;
    }
    try {
      const rows = await readVoiceRows(this.client, "permissionlist", CATALOG_TIMEOUT_MS, {
        allowEmpty: true,
      });
      for (const row of rows) this.state.observe("notifypermissionlist", row);
    } catch {
      // A server may reject the explicit catalog command. Keep any catalog rows
      // observed during the welcome sequence and leave the cache fail-closed.
    }
  }
}

function observePacket(
  packet: Packet,
  connection: NeededPermissionConnection,
): void {
  const packetType = packet.typeFlagged & 0x0f;
  if ((packetType !== 2 && packetType !== 3) || packet.data.length === 0) return;
  const payload = Buffer.from(packet.data).toString("utf8");
  const trace =
    process.env["TSWEB_PACKET_TRACE"] === "1" &&
    (TRACED_PACKET_COUNTS.get(connection) ?? 0) < PACKET_TRACE_LIMIT;
  const traceCommands = new Map<string, { rows: number; fields: Set<string> }>();
  for (const line of payload.split("\0").join("\n").split("\n")) {
    const trimmed = line.replace(/\r$/, "");
    if (!trimmed) continue;
    const rows = splitRows(trimmed).flatMap(row => {
      const parsed = parseDataRow(row);
      return parsed?.name ? [{ name: parsed.name, params: parsed.params }] : [];
    });
    const rowsByName = new Map<string, Record<string, string>[]>();
    for (const row of rows) {
      const group = rowsByName.get(row.name) ?? [];
      group.push(row.params);
      rowsByName.set(row.name, group);
      if (trace) {
        const command = row.name || "<data-row>";
        const summary = traceCommands.get(command) ?? { rows: 0, fields: new Set<string>() };
        summary.rows += 1;
        for (const field of Object.keys(row.params)) summary.fields.add(field);
        traceCommands.set(command, summary);
      }
    }
    for (const [name, groupedRows] of rowsByName) connection.observeBatch(name, groupedRows);
  }
  if (!trace) return;

  const packetNumber = (TRACED_PACKET_COUNTS.get(connection) ?? 0) + 1;
  TRACED_PACKET_COUNTS.set(connection, packetNumber);
  const commandSummary = [...traceCommands]
    .map(([name, summary]) =>
      `${name}:${summary.rows}/${[...summary.fields].sort().join("+") || "no-fields"}`)
    .join(",") || "<unparsed>";
  console.log(
    `[ts] packet-trace #${packetNumber} type=${packetType} bytes=${packet.data.length} ` +
    `commands=${commandSummary}`,
  );
}

export function attachNeededPermissions(
  client: Client,
  onPacket?: (name: string, row: Record<string, string>) => void,
  catalogLoader: () => Promise<PermissionCatalogSnapshot | undefined> = loadBundledCatalog,
): NeededPermissionConnection {
  const existing = ATTACHED.get(client);
  if (existing) return existing;
  const connection = new NeededPermissionConnection(client, onPacket, catalogLoader);
  ATTACHED.set(client, connection);
  const previousOnPacket = client.handler.onPacket;
  client.handler.onPacket = packet => {
    try {
      observePacket(packet, connection);
    } finally {
      previousOnPacket?.(packet);
    }
  };
  return connection;
}

export function neededPermissionConnection(client: Client): NeededPermissionConnection | undefined {
  return ATTACHED.get(client);
}

export async function cachedPermissionValues(
  client: Client,
  names: readonly string[],
  waitMs = 0,
  allowStale = false,
): Promise<PermissionSnapshot | undefined> {
  const connection = ATTACHED.get(client);
  if (!connection) return undefined;
  if (waitMs > 0) await connection.waitForReady(waitMs);
  return connection.snapshot(names) ??
    (allowStale ? connection.snapshotLast(names) : undefined);
}

export async function cachedPermissionCatalog(
  client: Client,
  waitMs = 0,
): Promise<PermissionCatalogSnapshot | undefined> {
  const connection = ATTACHED.get(client);
  if (!connection) return undefined;
  if (waitMs > 0) await connection.waitForCatalog(waitMs);
  return connection.catalog();
}
