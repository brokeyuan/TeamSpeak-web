import { randomBytes } from "node:crypto";
import { Readable, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as delay } from "node:timers/promises";
import {
  ServerError,
  dialFileTransfer,
  type Client,
} from "@honeybbq/teamspeak-client";
import { buildCommand, escape } from "@honeybbq/teamspeak-client/command";
import { readServerIcons, MAX_SERVER_ICON_BYTES } from "./channel-files.js";
import { initChannelDownload, initChannelUpload } from "./file-transfer-init.js";
import { deleteServerIcon } from "./server-icon-management.js";
import {
  countServerGroupMembers,
  countSnapshotChannels,
  extractSnapshotVariables,
  replaceSnapshotChannelIconIds,
  replaceSnapshotIconIds,
  replaceSnapshotVariables,
  resolveSnapshotNameConflict,
  serverSnapshotDefaultCatalogDescription,
  serverSnapshotLimits,
  serverSnapshotSchemaVersion,
  serverSnapshotType,
  unsignedSnapshotIconId,
  validateServerSnapshot,
  compileServerSnapshotCatalog,
  type ServerSnapshotApplyResult,
  type ServerSnapshotCatalogEntry,
  type ServerSnapshotChannel,
  type ServerSnapshotConflictResolution,
  type ServerSnapshotCreateOptions,
  type ServerSnapshotDocument,
  type ServerSnapshotDeploymentOptions,
  type ServerSnapshotGroup,
  type ServerSnapshotIcon,
  type ServerSnapshotMember,
  type ServerSnapshotPermission,
  type ServerSnapshotPreviousState,
  type ServerSnapshotRename,
  type ServerSnapshotRevertResult,
} from "./server-snapshot.js";
import { readGroupPermissionGroups, readGroupPermissions } from "./server-permissions.js";
import { readVoiceRows } from "./voice-rows.js";

type Row = Record<string, string>;
type Scope = "serverGroup" | "channelGroup";

export interface ServerSnapshotIssue {
  type:
    | "server"
    | "channel"
    | "serverGroup"
    | "channelGroup"
    | "permission"
    | "channelPermission"
    | "groupPermission"
    | "serverGroupMemberAssignment"
    | "icon"
    | "validation"
    | "exception";
  identifier: string;
  message: string;
  details?: string;
  severity?: "warning";
}

export interface ServerSnapshotProgress {
  message: string;
  progress: number;
  current?: number;
  total?: number;
}

export interface ServerSnapshotCreateResult {
  document: ServerSnapshotDocument;
  errors: ServerSnapshotIssue[];
  warnings: ServerSnapshotIssue[];
}

export interface ServerSnapshotApplyOutput {
  success: boolean;
  applyResult: ServerSnapshotApplyResult;
  errors: ServerSnapshotIssue[];
  warnings: ServerSnapshotIssue[];
}

export interface ServerSnapshotRevertOutput {
  success: boolean;
  revertResult: ServerSnapshotRevertResult;
  errors: ServerSnapshotIssue[];
  warnings: ServerSnapshotIssue[];
}

export interface ServerSnapshotLiveContext {
  client: Client;
  fileTransferHost: string;
  active(): boolean;
  cancelRequested?(): boolean;
  progress?(update: ServerSnapshotProgress): void;
}

export class ServerSnapshotCancelledError extends Error {
  constructor() {
    super("Snapshot operation was cancelled");
    this.name = "ServerSnapshotCancelledError";
  }
}

const positiveId = /^[1-9]\d{0,19}$/;
const snapshotFallbackMaxIconBytes = MAX_SERVER_ICON_BYTES;

async function readSnapshotIconBytesLimit(client: Client): Promise<number> {
  try {
    const [row] = await client.execCommandWithResponse(
      "permget permsid=i_max_icon_filesize",
      5_000,
    );
    const configured = numberValue(row?.["permvalue"], 0);
    if (configured === undefined) return snapshotFallbackMaxIconBytes;
    return Math.min(configured, serverSnapshotLimits.maxIconBytes);
  } catch (error) {
    if (error instanceof ServerError && (error.id === "1281" || error.id === "2568")) {
      return snapshotFallbackMaxIconBytes;
    }
    throw error;
  }
}

const serverSettingFields = {
  name: { wire: "virtualserver_name", permission: "b_virtualserver_modify_name" },
  namePhonetic: { wire: "virtualserver_name_phonetic", permission: "b_virtualserver_modify_name" },
  welcomeMessage: { wire: "virtualserver_welcomemessage", permission: "b_virtualserver_modify_welcomemessage" },
  webListEnabled: { wire: "virtualserver_weblist_enabled", permission: "b_virtualserver_modify_weblist" },
  maxUsers: { wire: "virtualserver_maxclients", permission: "b_virtualserver_modify_maxclients" },
  reservedSlots: { wire: "virtualserver_reserved_slots", permission: "b_virtualserver_modify_reserved_slots" },
  iconId: { wire: "virtualserver_icon_id", permission: "b_virtualserver_modify_name" },
  bannerGfxUrl: { wire: "virtualserver_hostbanner_gfx_url", permission: "b_virtualserver_modify_hostbanner" },
  bannerUrl: { wire: "virtualserver_hostbanner_url", permission: "b_virtualserver_modify_hostbanner" },
  bannerGfxInterval: { wire: "virtualserver_hostbanner_gfx_interval", permission: "b_virtualserver_modify_hostbanner" },
  bannerMode: { wire: "virtualserver_hostbanner_mode", permission: "b_virtualserver_modify_hostbanner" },
  hostButtonGfxUrl: { wire: "virtualserver_hostbutton_gfx_url", permission: "b_virtualserver_modify_hostbutton" },
  hostButtonUrl: { wire: "virtualserver_hostbutton_url", permission: "b_virtualserver_modify_hostbutton" },
  hostButtonTooltip: { wire: "virtualserver_hostbutton_tooltip", permission: "b_virtualserver_modify_hostbutton" },
  hostMessage: { wire: "virtualserver_hostmessage", permission: "b_virtualserver_modify_hostmessage" },
  hostMessageMode: { wire: "virtualserver_hostmessage_mode", permission: "b_virtualserver_modify_hostmessage" },
  maxDownloadTotalBandwidth: {
    wire: "virtualserver_max_download_total_bandwidth",
    permission: "b_virtualserver_modify_ft_settings",
  },
  maxUploadTotalBandwidth: {
    wire: "virtualserver_max_upload_total_bandwidth",
    permission: "b_virtualserver_modify_ft_settings",
  },
  downloadQuota: { wire: "virtualserver_download_quota", permission: "b_virtualserver_modify_ft_quotas" },
  uploadQuota: { wire: "virtualserver_upload_quota", permission: "b_virtualserver_modify_ft_quotas" },
  storageQuota: { wire: "virtualserver_storage_quota", permission: "b_virtualserver_modify_ft_quotas" },
  minClientsInChannelBeforeForcedSilence: {
    wire: "virtualserver_min_clients_in_channel_before_forced_silence",
    permission: "b_virtualserver_modify_channel_forced_silence",
  },
  antiFloodPointsTickReduce: {
    wire: "virtualserver_antiflood_points_tick_reduce",
    permission: "b_virtualserver_modify_antiflood",
  },
  antiFloodPointsNeededCommandBlock: {
    wire: "virtualserver_antiflood_points_needed_command_block",
    permission: "b_virtualserver_modify_antiflood",
  },
  antiFloodPointsNeededIpBlock: {
    wire: "virtualserver_antiflood_points_needed_ip_block",
    permission: "b_virtualserver_modify_antiflood",
  },
  prioritySpeakerDimmModificator: {
    wire: "virtualserver_priority_speaker_dimm_modificator",
    permission: "b_virtualserver_modify_priority_speaker_dimm_modificator",
  },
  channelTempDeleteDelayDefault: {
    wire: "virtualserver_channel_temp_delete_delay_default",
    permission: "b_virtualserver_modify_channel_temp_delete_delay_default",
  },
  neededIdentitySecurityLevel: {
    wire: "virtualserver_needed_identity_security_level",
    permission: "b_virtualserver_modify_needed_identity_security_level",
  },
  codecEncryptionMode: {
    wire: "virtualserver_codec_encryption_mode",
    permission: "b_virtualserver_modify_codec_encryption_mode",
  },
  logClient: { wire: "virtualserver_log_client", permission: "b_virtualserver_modify_log_settings" },
  logQuery: { wire: "virtualserver_log_query", permission: "b_virtualserver_modify_log_settings" },
  logChannel: { wire: "virtualserver_log_channel", permission: "b_virtualserver_modify_log_settings" },
  logPermissions: { wire: "virtualserver_log_permissions", permission: "b_virtualserver_modify_log_settings" },
  logServer: { wire: "virtualserver_log_server", permission: "b_virtualserver_modify_log_settings" },
  logFiletransfer: { wire: "virtualserver_log_filetransfer", permission: "b_virtualserver_modify_log_settings" },
} as const;

type ServerSettingKey = keyof typeof serverSettingFields;

function issue(
  type: ServerSnapshotIssue["type"],
  identifier: string,
  error: unknown,
  details?: string,
  severity?: "warning",
): ServerSnapshotIssue {
  return {
    type,
    identifier,
    message: error instanceof Error ? error.message : String(error),
    ...(details ? { details } : {}),
    ...(severity ? { severity } : {}),
  };
}

function numberValue(value: string | undefined, minimum?: number): number | undefined {
  if (value === undefined || !/^-?\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || (minimum !== undefined && parsed < minimum)) return undefined;
  return parsed;
}

function booleanValue(value: string | undefined): boolean | undefined {
  if (value === "1") return true;
  if (value === "0") return false;
  return undefined;
}

function nonEmpty(value: string | undefined): string | undefined {
  return value && value.length > 0 ? value : undefined;
}

function assertActive(context: ServerSnapshotLiveContext): void {
  if (context.active()) return;
  if (context.cancelRequested?.()) throw new ServerSnapshotCancelledError();
  throw new Error("TeamSpeak disconnected during the snapshot operation");
}

function report(context: ServerSnapshotLiveContext, update: ServerSnapshotProgress): void {
  assertActive(context);
  context.progress?.(update);
}

function splitIssues(issues: ServerSnapshotIssue[]) {
  return {
    warnings: issues.filter(item => item.severity === "warning"),
    errors: issues.filter(item => item.severity !== "warning"),
  };
}

async function readServerRow(client: Client): Promise<Row> {
  const [row] = await client.execCommandWithResponse("serverinfo", 8_000);
  if (!row) throw new Error("TeamSpeak did not return server information");
  return row;
}

function readServerSettings(
  row: Row,
  variables: Record<string, string> | undefined,
): Record<string, unknown> {
  const settings: Record<string, unknown> = {};
  for (const [key, config] of Object.entries(serverSettingFields) as [ServerSettingKey, { wire: string }][]) {
    const raw = row[config.wire];
    if (raw === undefined || raw === "") continue;
    if (key === "webListEnabled" || key.startsWith("log")) {
      const parsed = booleanValue(raw);
      if (parsed === true) settings[key] = true;
      continue;
    }
    if (key === "name" || key === "namePhonetic" || key === "welcomeMessage" ||
        key === "bannerGfxUrl" || key === "bannerUrl" || key === "hostButtonGfxUrl" ||
        key === "hostButtonUrl" || key === "hostButtonTooltip" || key === "hostMessage") {
      const parsed = extractSnapshotVariables(raw, variables);
      if (parsed) settings[key] = parsed;
      continue;
    }
    const parsed = numberValue(raw);
    if (parsed !== undefined && parsed !== 0) {
      settings[key] = key === "iconId" ? unsignedSnapshotIconId(parsed) : parsed;
    }
  }
  const sfuEndpoint = nonEmpty(row["virtualserver_sfu_endpoint"]);
  const extractedSfuEndpoint = extractSnapshotVariables(sfuEndpoint, variables);
  if (extractedSfuEndpoint) settings.sfuEndpoint = extractedSfuEndpoint;
  return settings;
}

async function readChannelPermissions(
  client: Client,
  channelId: string,
  issues: ServerSnapshotIssue[],
): Promise<ServerSnapshotPermission[]> {
  try {
    const rows = await readVoiceRows(
      client,
      buildCommand("channelpermlist", { cid: channelId }) + " -permsid",
      7_000,
    );
    return rows.flatMap(row => {
      const id = row["permsid"] ?? row["permname"];
      const value = numberValue(row["permvalue"]);
      if (!id || value === undefined) return [];
      return [{
        id,
        value: id === "i_icon_id" ? unsignedSnapshotIconId(value) : value,
        ...(booleanValue(row["permnegated"]) ? { negate: true } : {}),
        ...(booleanValue(row["permskip"]) ? { skip: true } : {}),
      }];
    });
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") return [];
    issues.push(issue("channelPermission", channelId, error));
    return [];
  }
}

interface RawChannelNode {
  id: string;
  name: string;
  row: Row;
  children: RawChannelNode[];
}

function rawChannelTree(rows: Row[]): RawChannelNode[] {
  const nodes = new Map<string, RawChannelNode>();
  for (const row of rows) {
    const id = row["cid"];
    const name = row["channel_name"];
    if (!id || !positiveId.test(id) || !name) continue;
    nodes.set(id, { id, name, row, children: [] });
  }
  const roots: RawChannelNode[] = [];
  for (const node of nodes.values()) {
    const parent = nodes.get(node.row["pid"] ?? "0");
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const byOrder = (left: RawChannelNode, right: RawChannelNode) => {
    const leftOrder = BigInt(left.row["channel_order"] ?? "0");
    const rightOrder = BigInt(right.row["channel_order"] ?? "0");
    if (leftOrder !== rightOrder) return leftOrder < rightOrder ? -1 : 1;
    const leftId = BigInt(left.id);
    const rightId = BigInt(right.id);
    return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
  };
  const sortTree = (nodesToSort: RawChannelNode[]) => {
    nodesToSort.sort(byOrder);
    for (const node of nodesToSort) sortTree(node.children);
  };
  sortTree(roots);
  return roots;
}

async function readSnapshotChannels(
  context: ServerSnapshotLiveContext,
  variables: Record<string, string> | undefined,
  issues: ServerSnapshotIssue[],
): Promise<ServerSnapshotChannel[]> {
  const rows = await readVoiceRows(
    context.client,
    "channellist -topic -flags -voice -limits -icon",
    10_000,
  );
  const permanentRows = rows.filter(row => booleanValue(row["channel_flag_permanent"]) === true);
  const total = permanentRows.length;
  let current = 0;

  const convert = async (node: RawChannelNode): Promise<ServerSnapshotChannel | null> => {
    assertActive(context);
    const permanent = booleanValue(node.row["channel_flag_permanent"]) === true;
    if (!permanent) return null;
    current += 1;
    report(context, {
      message: `Processing channels (${current}/${total})`,
      progress: total > 0 ? 15 + Math.floor(current / total * 70) : 85,
      current,
      total,
    });
    const channel: ServerSnapshotChannel = {
      name: extractSnapshotVariables(node.name, variables) || node.name,
    };
    const topic = nonEmpty(node.row["channel_topic"]);
    if (topic) channel.topic = extractSnapshotVariables(topic, variables);
    if (booleanValue(node.row["channel_flag_default"]) === true) channel.default = true;
    const codec = numberValue(node.row["channel_codec"], 1);
    if (codec !== undefined) channel.codec = codec;
    const quality = numberValue(node.row["channel_codec_quality"], 1);
    if (quality !== undefined) channel.quality = quality;
    const maxUsers = numberValue(node.row["channel_maxclients"], 0);
    if (maxUsers !== undefined) channel.maxUsers = maxUsers;
    const maxFamilyUsers = numberValue(node.row["channel_maxfamilyclients"], 0);
    if (maxFamilyUsers !== undefined) channel.maxFamilyUsers = maxFamilyUsers;
    if (node.row["channel_banner_gfx_url"] !== undefined) {
      channel.bannerGfxUrl = node.row["channel_banner_gfx_url"];
    }
    const bannerMode = numberValue(node.row["channel_banner_mode"], 0);
    if (bannerMode !== undefined) channel.bannerMode = bannerMode;

    let description = node.row["channel_description"];
    if (description === undefined) {
      try {
        const [detail] = await context.client.execCommandWithResponse(
          buildCommand("channelinfo", { cid: node.id }),
          7_000,
        );
        description = detail?.["channel_description"];
      } catch (error) {
        issues.push(issue("channel", node.name, error, "Failed to read the channel description", "warning"));
      }
    }
    if (description !== undefined) channel.description = extractSnapshotVariables(description, variables) ?? "";

    const permissions = await readChannelPermissions(context.client, node.id, issues);
    if (permissions.length) channel.permissions = permissions;
    if (node.children.length) {
      const children = (await Promise.all(node.children.map(convert))).filter(
        (child): child is ServerSnapshotChannel => child !== null,
      );
      if (children.length) channel.channels = children;
    }
    return channel;
  };

  return (await Promise.all(rawChannelTree(permanentRows).map(convert))).filter(
    (channel): channel is ServerSnapshotChannel => channel !== null,
  );
}

function snapshotPermissions(
  rows: { id: string; value: number | null; negated: boolean; skip: boolean }[],
): ServerSnapshotPermission[] {
  return rows.flatMap(row => row.value === null ? [] : [{
    id: row.id,
    value: row.id === "i_icon_id" ? unsignedSnapshotIconId(row.value) : row.value,
    ...(row.negated ? { negate: true } : {}),
    ...(row.skip ? { skip: true } : {}),
  }]);
}

async function readServerGroupMembers(
  client: Client,
  groupId: string,
  issues: ServerSnapshotIssue[],
): Promise<ServerSnapshotMember[]> {
  try {
    const rows = await readVoiceRows(
      client,
      buildCommand("servergroupclientlist", { sgid: groupId }) + " -names",
      8_000,
    );
    return rows.flatMap(row => {
      const uid = row["client_unique_identifier"] ?? row["cluid"];
      if (!uid) return [];
      return [{
        uid,
        ...(row["client_nickname"] ? { nickname: row["client_nickname"] } : {}),
      }];
    });
  } catch (error) {
    issues.push(issue("serverGroup", groupId, error, "Failed to read server group members", "warning"));
    return [];
  }
}

async function readSnapshotGroups(
  context: ServerSnapshotLiveContext,
  scope: Scope,
  variables: Record<string, string> | undefined,
  includeMembers: boolean,
  issues: ServerSnapshotIssue[],
): Promise<ServerSnapshotGroup[]> {
  const groups = await readGroupPermissionGroups(context.client, scope);
  const output: ServerSnapshotGroup[] = [];
  for (const group of groups) {
    assertActive(context);
    try {
      const reportData = await readGroupPermissions(context.client, scope, group.id);
      const snapshotGroup: ServerSnapshotGroup = {
        name: extractSnapshotVariables(group.name, variables) || group.name,
        permissions: snapshotPermissions(reportData.rows),
      };
      if (group.isDefault) snapshotGroup.default = true;
      if (group.isChannelAdminDefault) snapshotGroup.defaultChannelAdmin = true;
      if (scope === "serverGroup" && includeMembers && !group.isDefault) {
        const members = await readServerGroupMembers(context.client, group.id, issues);
        if (members.length) snapshotGroup.members = members;
      }
      output.push(snapshotGroup);
    } catch (error) {
      issues.push(issue(
        scope === "serverGroup" ? "serverGroup" : "channelGroup",
        group.name,
        error,
        `Failed to process ${scope === "serverGroup" ? "server" : "channel"} group`,
        "warning",
      ));
    }
  }
  return output;
}

function sniffImageMime(bytes: Buffer): string {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 6).toString("ascii") === "GIF87a" ||
      bytes.subarray(0, 6).toString("ascii") === "GIF89a") return "image/gif";
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
      bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (bytes.subarray(0, 4).equals(Buffer.from([0x00, 0x00, 0x01, 0x00]))) return "image/x-icon";
  if (bytes.subarray(0, 512).toString("utf8").toLowerCase().includes("<svg")) return "image/svg+xml";
  return "application/octet-stream";
}

async function downloadServerIcon(
  client: Client,
  host: string,
  iconId: number,
  maxIconBytes: number,
): Promise<{ bytes: Buffer; mimeType: string }> {
  if (!Number.isInteger(iconId) || iconId <= 1_000 || iconId > 0xffff_ffff) {
    throw new Error("Invalid TeamSpeak icon id");
  }
  const info = await initChannelDownload(client, 0n, "/icons/icon_" + iconId, "", 0);
  if (info.size <= 0n || info.size > BigInt(maxIconBytes) ||
      !info.fileTransferKey || !Number.isInteger(info.port)) {
    throw new Error("Invalid TeamSpeak icon download");
  }
  const chunks: Buffer[] = [];
  let loaded = 0;
  const sink = new Writable({
    write(chunk: Buffer, _encoding, done) {
      loaded += chunk.length;
      if (loaded > maxIconBytes) {
        done(new Error("TeamSpeak icon exceeded the configured size limit"));
        return;
      }
      chunks.push(Buffer.from(chunk));
      done();
    },
  });
  const socket = await dialFileTransfer(host, info.port, info.fileTransferKey);
  try {
    await pipeline(socket, sink);
  } finally {
    socket.destroy();
  }
  if (BigInt(loaded) !== info.size) throw new Error("TeamSpeak icon download was truncated");
  const bytes = Buffer.concat(chunks);
  return { bytes, mimeType: sniffImageMime(bytes) };
}

async function readSnapshotIcons(
  context: ServerSnapshotLiveContext,
  issues: ServerSnapshotIssue[],
): Promise<ServerSnapshotIcon[]> {
  const ids = await readServerIcons(context.client);
  const maxIconBytes = await readSnapshotIconBytesLimit(context.client);
  const icons: ServerSnapshotIcon[] = [];
  for (const id of ids) {
    assertActive(context);
    try {
      const icon = await downloadServerIcon(
        context.client,
        context.fileTransferHost,
        id,
        maxIconBytes,
      );
      icons.push({
        id: String(id),
        data: icon.bytes.toString("base64"),
        mimeType: icon.mimeType,
      });
    } catch (error) {
      issues.push(issue("icon", String(id), error, "Failed to read server icon", "warning"));
    }
  }
  return icons;
}

export async function createServerSnapshotLive(
  context: ServerSnapshotLiveContext,
  options: ServerSnapshotCreateOptions,
): Promise<ServerSnapshotCreateResult> {
  assertActive(context);
  const issues: ServerSnapshotIssue[] = [];
  const variables = options.vars && Object.keys(options.vars).length ? options.vars : undefined;
  report(context, { message: "Starting snapshot creation", progress: 0 });
  const serverRow = await readServerRow(context.client);
  const server = options.includeServerSettings ? readServerSettings(serverRow, variables) : undefined;

  report(context, { message: "Processing channel structure", progress: 15 });
  const channels = options.includeChannels
    ? await readSnapshotChannels(context, variables, issues)
    : undefined;

  report(context, {
    message: options.includeServerGroupMembers
      ? "Processing server groups and members"
      : "Processing server groups",
    progress: 85,
  });
  const serverGroups = options.includeServerGroups
    ? await readSnapshotGroups(
      context,
      "serverGroup",
      variables,
      options.includeServerGroupMembers,
      issues,
    )
    : undefined;

  report(context, { message: "Processing channel groups", progress: 90 });
  const channelGroups = options.includeChannelGroups
    ? await readSnapshotGroups(context, "channelGroup", variables, false, issues)
    : undefined;

  report(context, { message: "Collecting server icons", progress: 92 });
  const icons = options.includeIcons ? await readSnapshotIcons(context, issues) : undefined;

  report(context, { message: "Finalizing snapshot", progress: 95 });
  const document: ServerSnapshotDocument = {
    type: serverSnapshotType,
    schemaVersion: serverSnapshotSchemaVersion,
    meta: {
      ...(options.snapshotDescription ? { description: options.snapshotDescription } : {}),
      createdAt: new Date().toISOString(),
      createdBy: options.createdBy || "Unknown",
      source: {
        ...(serverRow["virtualserver_version"] ? { serverVersion: serverRow["virtualserver_version"] } : {}),
        ...(serverRow["virtualserver_platform"] ? { platform: serverRow["virtualserver_platform"] } : {}),
      },
    },
    ...(variables ? { vars: variables } : {}),
    catalog: [{
      id: options.catalogId || "default",
      description: options.catalogDescription || serverSnapshotDefaultCatalogDescription,
      ...(server ? { server } : {}),
      ...(channels ? { channels } : {}),
      ...(serverGroups ? { serverGroups } : {}),
      ...(channelGroups ? { channelGroups } : {}),
      ...(icons?.length ? { icons } : {}),
    }],
  };
  const errors = validateServerSnapshot(document);
  if (errors.length) {
    throw new Error(errors.join("; "));
  }
  const separated = splitIssues(issues);
  report(context, { message: "Snapshot creation complete!", progress: 100 });
  return { document, errors: separated.errors, warnings: separated.warnings };
}

function compileCatalog(
  document: ServerSnapshotDocument,
  options: ServerSnapshotDeploymentOptions | undefined,
): ServerSnapshotCatalogEntry {
  if (options) {
    const compiled = compileServerSnapshotCatalog(document, options);
    if (!compiled) throw new Error("No snapshot content was selected for deployment");
    return compiled;
  }
  const compiled: ServerSnapshotCatalogEntry = { id: "compiled" };
  for (const entry of document.catalog) {
    if (entry.server) compiled.server = { ...compiled.server, ...entry.server };
    if (entry.channels?.length) compiled.channels = [...(compiled.channels ?? []), ...entry.channels];
    if (entry.serverGroups?.length) {
      compiled.serverGroups = [...(compiled.serverGroups ?? []), ...entry.serverGroups];
    }
    if (entry.channelGroups?.length) {
      compiled.channelGroups = [...(compiled.channelGroups ?? []), ...entry.channelGroups];
    }
    if (entry.icons?.length) compiled.icons = [...(compiled.icons ?? []), ...entry.icons];
  }
  return compiled;
}

function channelCount(channels: ServerSnapshotChannel[] | undefined): number {
  return channels ? countSnapshotChannels(channels) : 0;
}

function currentObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

async function capturePreviousState(client: Client): Promise<ServerSnapshotPreviousState> {
  const serverRow = await readServerRow(client);
  const channels = await readVoiceRows(client, "channellist -flags", 8_000);
  const defaultChannel = channels.find(row => row["channel_flag_default"] === "1")?.["cid"];
  return {
    serverSettings: readServerSettings(serverRow, undefined),
    ...(serverRow["virtualserver_default_server_group"]
      ? { defaultServerGroup: serverRow["virtualserver_default_server_group"] } : {}),
    ...(serverRow["virtualserver_default_channel_group"]
      ? { defaultChannelGroup: serverRow["virtualserver_default_channel_group"] } : {}),
    ...(serverRow["virtualserver_default_channel_admin_group"]
      ? { defaultChannelAdminGroup: serverRow["virtualserver_default_channel_admin_group"] } : {}),
    ...(defaultChannel ? { defaultChannelId: defaultChannel } : {}),
  };
}

async function uploadSnapshotIcons(
  context: ServerSnapshotLiveContext,
  icons: ServerSnapshotIcon[],
  oldIds: Set<string>,
  issues: ServerSnapshotIssue[],
  maxIconBytes: number,
): Promise<Map<string, number>> {
  const mapping = new Map<string, number>();
  for (const icon of icons) {
    assertActive(context);
    try {
      if (!icon.id || typeof icon.data !== "string" || !icon.data) throw new Error("Invalid snapshot icon");
      const bytes = Buffer.from(icon.data, "base64");
      if (!bytes.length || bytes.length > maxIconBytes) throw new Error("Invalid snapshot icon size");
      const path = "/icons/icon_" + randomBytes(6).toString("hex");
      const info = await initChannelUpload(
        context.client,
        0n,
        path,
        "",
        BigInt(bytes.length),
        false,
      );
      if (!info.fileTransferKey || !Number.isInteger(info.port)) throw new Error("Invalid icon upload");
      const socket = await dialFileTransfer(context.fileTransferHost, info.port, info.fileTransferKey);
      try {
        await pipeline(Readable.from([bytes]), socket);
      } finally {
        socket.destroy();
      }
      let assigned: number | undefined;
      for (let attempt = 0; attempt < 8 && assigned === undefined; attempt += 1) {
        assertActive(context);
        const ids = await readServerIcons(context.client);
        assigned = ids.find(id => !oldIds.has(String(id)));
        if (assigned === undefined) await delay(100);
      }
      if (assigned === undefined) throw new Error("TeamSpeak did not expose the uploaded icon");
      oldIds.add(String(assigned));
      mapping.set(icon.id, assigned);
    } catch (error) {
      issues.push(issue("icon", icon.id, error, "Failed to upload snapshot icon"));
    }
  }
  return mapping;
}

async function readPermittedServerSettings(client: Client): Promise<Set<string>> {
  const names = [...new Set(Object.values(serverSettingFields).map(field => field.permission))];
  const batches: string[][] = [];
  for (let index = 0; index < names.length; index += 30) batches.push(names.slice(index, index + 30));
  const permitted = new Set<string>();
  for (const batch of batches) {
    const command = "permget " + batch.map(name => "permsid=" + name).join("|");
    try {
      const rows = await client.execCommandWithResponse(command, 5_000);
      for (const row of rows) {
        if (row["permvalue"] === "1" && row["permsid"]) permitted.add(row["permsid"]);
      }
    } catch (error) {
      if (error instanceof ServerError && (error.id === "2568" || error.id === "1281")) return new Set();
      throw error;
    }
  }
  return permitted;
}

async function applySnapshotServerSettings(
  client: Client,
  rawSettings: unknown,
  variables: Record<string, string> | undefined,
  iconIds: ReadonlyMap<string, number>,
  issues: ServerSnapshotIssue[],
): Promise<void> {
  const settings = currentObject(rawSettings);
  const args: Record<string, string> = {};
  const handled = new Set<string>();
  if (Object.prototype.hasOwnProperty.call(settings, "sfuEndpoint")) {
    handled.add("sfuEndpoint");
    const value = replaceSnapshotVariables(
      typeof settings.sfuEndpoint === "string" ? settings.sfuEndpoint : undefined,
      variables,
    ) || (typeof settings.sfuEndpoint === "string" ? settings.sfuEndpoint : undefined);
    if (value !== undefined && !/[\u0000-\u001f\u007f]/.test(value)) {
      args["virtualserver_sfu_endpoint"] = value;
    } else {
      issues.push(issue(
        "server",
        "sfuEndpoint",
        new Error("Invalid SFU endpoint"),
        undefined,
        "warning",
      ));
    }
  }
  const configurable = Object.entries(settings).some(([rawKey]) =>
    !handled.has(rawKey) && Boolean(serverSettingFields[rawKey as ServerSettingKey]));
  const permitted = configurable ? await readPermittedServerSettings(client) : new Set<string>();
  for (const [rawKey, rawValue] of Object.entries(settings)) {
    if (handled.has(rawKey)) continue;
    const key = rawKey as ServerSettingKey;
    const config = serverSettingFields[key];
    if (!config) {
      issues.push(issue("server", rawKey, new Error("Unsupported server property"), undefined, "warning"));
      continue;
    }
    if (!permitted.has(config.permission)) {
      issues.push(issue(
        "server",
        rawKey,
        new Error("Missing permission"),
        `Skipped server property '${rawKey}': insufficient permissions`,
        "warning",
      ));
      continue;
    }
    let value: unknown = rawValue;
    if (key === "name" || key === "welcomeMessage" || key === "bannerGfxUrl" ||
        key === "bannerUrl" || key === "hostButtonGfxUrl" || key === "hostButtonUrl" ||
        key === "hostButtonTooltip" || key === "hostMessage") {
      value = replaceSnapshotVariables(typeof value === "string" ? value : undefined, variables);
    }
    if (key === "iconId") {
      const numeric = typeof value === "number" ? value : Number(value);
      if (numeric > 1_000) {
        const mapped = iconIds.get(String(numeric));
        if (mapped === undefined) {
          issues.push(issue(
            "server",
            "iconId",
            new Error("Referenced icon was not imported"),
            undefined,
            "warning",
          ));
          continue;
        }
        value = mapped;
      }
    }
    if (typeof value === "boolean") args[config.wire] = value ? "1" : "0";
    else if ((typeof value === "number" && Number.isSafeInteger(value)) ||
             (typeof value === "string" && !/[\u0000-\u001f\u007f]/.test(value))) {
      args[config.wire] = String(value);
    }
  }
  if (Object.keys(args).length) {
    try {
      await client.execCommand(buildCommand("serveredit", args), 8_000);
    } catch (error) {
      issues.push(issue("server", "settings", error, "Failed to apply server settings"));
    }
  }
}

async function createSnapshotChannel(
  context: ServerSnapshotLiveContext,
  source: ServerSnapshotChannel,
  parentId: string,
  resolution: ServerSnapshotConflictResolution,
  variables: Record<string, string> | undefined,
  createdIds: string[],
  issues: ServerSnapshotIssue[],
  renamed: ServerSnapshotRename[],
): Promise<void> {
  assertActive(context);
  const name = replaceSnapshotVariables(source.name, variables) || source.name;
  let existing = new Set(
    (await readVoiceRows(context.client, "channellist -flags", 8_000))
      .flatMap(row => row["channel_name"] ? [row["channel_name"]] : []),
  );
  const conflict = resolveSnapshotNameConflict(name, existing, resolution);
  if (conflict.action === "skip") {
    issues.push(issue(
      "channel",
      name,
      new Error("Name already exists"),
      "Skipped existing channel",
      "warning",
    ));
    return;
  }
  if (conflict.action === "renameExisting") {
    const row = (await readVoiceRows(context.client, "channellist -flags", 8_000))
      .find(candidate => candidate["channel_name"] === conflict.existingName);
    if (!row?.["cid"]) throw new Error("The conflicting channel disappeared");
    await context.client.execCommand(buildCommand("channeledit", {
      cid: row["cid"],
      channel_name: conflict.newName,
    }), 8_000);
    renamed.push({
      id: row["cid"],
      originalName: conflict.existingName,
      newName: conflict.newName,
    });
    existing = new Set([...existing].filter(existingName => existingName !== conflict.existingName));
    existing.add(conflict.newName);
  }
  const finalName = conflict.action === "renameExisting" ? name : conflict.name;
  let createdId: string | undefined;
  try {
    const [row] = await context.client.execCommandWithResponse(buildCommand("channelcreate", {
      channel_name: finalName,
      cpid: parentId,
      channel_flag_permanent: "1",
      channel_flag_default: source.default ? "1" : "0",
    }), 10_000);
    if (row?.["cid"] && positiveId.test(row["cid"])) createdId = row["cid"];
  } catch (error) {
    issues.push(issue("channel", finalName, error, `Failed to create channel '${finalName}'`));
    return;
  }
  if (!createdId) {
    const row = (await readVoiceRows(context.client, "channellist -flags -topic -voice -limits -icon", 8_000))
      .find(candidate => candidate["channel_name"] === finalName && candidate["pid"] === parentId);
    createdId = row?.["cid"];
  }
  if (!createdId) {
    issues.push(issue("channel", finalName, new Error("TeamSpeak did not return the channel id")));
    return;
  }
  createdIds.push(createdId);

  const edits: Record<string, string> = {};
  if (typeof source.topic === "string") {
    edits["channel_topic"] = replaceSnapshotVariables(source.topic, variables) ?? "";
  }
  if (typeof source.description === "string") {
    edits["channel_description"] = replaceSnapshotVariables(source.description, variables) ?? "";
  }
  if (source.codec !== undefined) edits["channel_codec"] = String(source.codec);
  if (source.quality !== undefined) edits["channel_codec_quality"] = String(source.quality);
  if (source.maxUsers !== undefined) edits["channel_maxclients"] = String(source.maxUsers);
  if (source.maxFamilyUsers !== undefined) edits["channel_maxfamilyclients"] = String(source.maxFamilyUsers);
  if (source.bannerGfxUrl !== undefined) {
    edits["channel_banner_gfx_url"] = replaceSnapshotVariables(String(source.bannerGfxUrl), variables) ?? "";
  }
  if (source.bannerMode !== undefined) edits["channel_banner_mode"] = String(source.bannerMode);
  if (Object.keys(edits).length) {
    try {
      await context.client.execCommand(buildCommand("channeledit", { cid: createdId, ...edits }), 8_000);
    } catch (error) {
      issues.push(issue("channel", finalName, error, `Failed to edit channel '${finalName}'`));
    }
  }
  await writeSnapshotPermissions(
    context.client,
    "channel",
    createdId,
    source.permissions,
    finalName,
    new Map(),
    issues,
  );
  if (source.channels?.length) {
    for (const child of source.channels) {
      await createSnapshotChannel(
        context,
        child,
        createdId,
        resolution,
        variables,
        createdIds,
        issues,
        renamed,
      );
    }
  }
}

async function writeSnapshotPermissions(
  client: Client,
  scope: "channel" | Scope,
  targetId: string,
  permissions: ServerSnapshotPermission[] | undefined,
  identifier: string,
  iconIds: ReadonlyMap<string, number>,
  issues: ServerSnapshotIssue[],
): Promise<void> {
  if (!permissions?.length) return;
  const mapped = replaceSnapshotIconIds(permissions, iconIds);
  for (const permission of mapped) {
    if (permission.id === "i_group_auto_update_max_value") continue;
    try {
      const base: Record<string, string> = {
        permsid: permission.id,
        permvalue: String(permission.value),
        permnegated: (permission.negate ?? permission.negated ?? false) ? "1" : "0",
        permskip: permission.skip ? "1" : "0",
      };
      const command = scope === "channel"
        ? buildCommand("channeladdperm", { cid: targetId, ...base })
        : scope === "serverGroup"
          ? buildCommand("servergroupaddperm", { sgid: targetId, ...base })
          : buildCommand("channelgroupaddperm", { cgid: targetId, ...base });
      await client.execCommand(command, 7_000);
    } catch (error) {
      issues.push(issue(
        scope === "channel" ? "channelPermission" : "groupPermission",
        `${identifier}.${permission.id}`,
        error,
        `Failed to apply permission '${permission.id}'`,
      ));
    }
  }
}

async function createPermissionGroup(
  client: Client,
  scope: Scope,
  name: string,
  resolution: ServerSnapshotConflictResolution,
  issues: ServerSnapshotIssue[],
  renamed: ServerSnapshotRename[],
): Promise<string | undefined> {
  const existingGroups = await readGroupPermissionGroups(client, scope);
  const existingNames = new Set(existingGroups.map(group => group.name));
  const conflict = resolveSnapshotNameConflict(name, existingNames, resolution);
  if (conflict.action === "skip") {
    issues.push(issue(
      scope,
      name,
      new Error("Name already exists"),
      "Skipped existing permission group",
      "warning",
    ));
    return undefined;
  }
  if (conflict.action === "renameExisting") {
    const existing = existingGroups.find(group => group.name === conflict.existingName);
    if (!existing) throw new Error("The conflicting permission group disappeared");
    await client.execCommand(buildCommand(
      scope === "serverGroup" ? "servergrouprename" : "channelgrouprename",
      scope === "serverGroup"
        ? { sgid: existing.id, name: conflict.newName }
        : { cgid: existing.id, name: conflict.newName },
    ), 8_000);
    renamed.push({
      id: existing.id,
      originalName: conflict.existingName,
      newName: conflict.newName,
    });
  }
  const finalName = conflict.action === "renameExisting" ? name : conflict.name;
  const command = scope === "serverGroup"
    ? buildCommand("servergroupadd", { name: finalName, type: "1" })
    : buildCommand("channelgroupadd", { name: finalName, type: "1" });
  try {
    const [row] = await client.execCommandWithResponse(command, 10_000);
    const field = scope === "serverGroup" ? "sgid" : "cgid";
    const id = row?.[field];
    if (id && positiveId.test(id)) return id;
  } catch (error) {
    issues.push(issue(scope, finalName, error, "Failed to create permission group"));
    return undefined;
  }
  const created = (await readGroupPermissionGroups(client, scope))
    .find(group => group.name === finalName);
  return created?.id;
}

export interface ServerGroupAssignmentMember {
  uid: string;
  vsGroupId: string;
}

export function buildServerGroupAssignRequest(
  assignments: ServerGroupAssignmentMember[],
): string {
  return JSON.stringify({
    version: 1,
    add: assignments.map(member => member.uid.length > 32
      ? { client_uid: member.uid, vs_group_id: member.vsGroupId }
      : { migration: member.uid, vs_group_id: member.vsGroupId }),
  });
}

export async function requestServerGroupAssignByIds(
  client: Client,
  assignments: { id: string; name: string; members: ServerSnapshotMember[] }[],
  issues: ServerSnapshotIssue[],
): Promise<string[]> {
  const pending = assignments.flatMap(assignment => assignment.members
    .filter(member => member.uid)
    .map(member => ({
      uid: member.uid,
      nickname: member.nickname,
      groupId: assignment.id,
      groupName: assignment.name,
    })));
  if (!pending.length) return [];
  const request = JSON.parse(buildServerGroupAssignRequest(pending.map(member => ({
    uid: member.uid,
    vsGroupId: member.groupId,
  })))) as {
    version: 1;
    add: ({ client_uid: string; vs_group_id: string } | { migration: string; vs_group_id: string })[];
  };
  const assigned: string[] = [];
  let firstFailure: { member: (typeof pending)[number]; error: unknown } | undefined;
  for (const [index, member] of pending.entries()) {
    try {
      const wireMember = request.add[index];
      const identity = wireMember && ("client_uid" in wireMember
        ? wireMember.client_uid
        : wireMember?.migration);
      const groupId = wireMember?.vs_group_id;
      if (!identity || !groupId || !positiveId.test(groupId)) {
        throw new Error("Invalid TeamSpeak server group assignment request");
      }
      const [row] = await client.execCommandWithResponse(
        buildCommand("clientgetdbidfromuid", { cluid: identity }),
        8_000,
      );
      const databaseId = row?.["cldbid"];
      if (!databaseId || !positiveId.test(databaseId)) {
        throw new Error("TeamSpeak did not resolve the client unique identifier");
      }
      await client.execCommand(buildCommand("servergroupaddclient", {
        sgid: groupId,
        cldbid: databaseId,
      }), 8_000);
      assigned.push(member.uid);
    } catch (error) {
      firstFailure ??= { member, error };
    }
  }
  if (firstFailure) {
    const { member, error } = firstFailure;
    issues.push(issue(
      "serverGroupMemberAssignment",
      "batch",
      error,
      `Failed to assign members to server groups; member '${member.nickname || member.uid}' in '${member.groupName}' failed`,
    ));
    return [];
  }
  return assigned;
}

export async function applyServerSnapshotLive(
  context: ServerSnapshotLiveContext,
  document: ServerSnapshotDocument,
  resolution: ServerSnapshotConflictResolution,
  variables: Record<string, string> | undefined,
  options?: ServerSnapshotDeploymentOptions,
): Promise<ServerSnapshotApplyOutput> {
  assertActive(context);
  const validation = validateServerSnapshot(document);
  if (validation.length) {
    const errors = validation.map(message => issue("validation", "snapshot", new Error(message)));
    return {
      success: false,
      errors,
      warnings: [],
      applyResult: {
        success: false,
        errors,
        channelIds: [],
        serverGroupIds: [],
        channelGroupIds: [],
        iconIds: [],
      },
    };
  }
  const catalog = compileCatalog(document, options);
  const issues: ServerSnapshotIssue[] = [];
  const channelIds: string[] = [];
  const serverGroupIds: string[] = [];
  const channelGroupIds: string[] = [];
  const iconIds: number[] = [];
  const channelsSkipped: string[] = [];
  const serverGroupsSkipped: string[] = [];
  const channelGroupsSkipped: string[] = [];
  let previousState: ServerSnapshotPreviousState | undefined;
  try {
    report(context, { message: "Capturing current server state", progress: 0 });
    previousState = await capturePreviousState(context.client);
    const existingIcons = new Set((await readServerIcons(context.client)).map(String));
    const maxIconBytes = catalog.icons?.length
      ? await readSnapshotIconBytesLimit(context.client)
      : snapshotFallbackMaxIconBytes;
    const iconMapping = catalog.icons?.length
      ? await uploadSnapshotIcons(context, catalog.icons, existingIcons, issues, maxIconBytes)
      : new Map<string, number>();
    iconIds.push(...iconMapping.values());
    for (const icon of catalog.icons ?? []) {
      if (!iconMapping.has(icon.id)) {
        issues.push(issue(
          "icon",
          icon.id,
          new Error("Referenced icon was not imported"),
          undefined,
          "warning",
        ));
      }
    }

    if (catalog.server && Object.keys(catalog.server).length) {
      report(context, { message: "Applying server settings", progress: 5 });
      await applySnapshotServerSettings(context.client, catalog.server, variables, iconMapping, issues);
    }

    const allChannels = catalog.channels
      ? replaceSnapshotChannelIconIds(catalog.channels, iconMapping)
      : [];
    const totalChannels = channelCount(allChannels);
    if (totalChannels) {
      report(context, { message: `Creating channels (0/${totalChannels})`, progress: 12 });
      const renamedChannels: ServerSnapshotRename[] = [];
      for (const channel of allChannels) {
        assertActive(context);
        await createSnapshotChannel(
          context,
          channel,
          "0",
          resolution,
          variables,
          channelIds,
          issues,
          renamedChannels,
        );
        if (previousState && renamedChannels.length) {
          previousState.renamedChannels = renamedChannels;
        }
        report(context, {
          message: `Creating channels (${channelIds.length}/${totalChannels})`,
          progress: 12 + Math.floor(channelIds.length / totalChannels * 38),
          current: channelIds.length,
          total: totalChannels,
        });
      }
      for (const item of issues) {
        if (item.type === "channel" && item.details === "Skipped existing channel" && !channelsSkipped.includes(item.identifier)) {
          channelsSkipped.push(item.identifier);
        }
      }
    }

    const groupKinds: {
      scope: Scope;
      groups: ServerSnapshotGroup[] | undefined;
      ids: string[];
      skipped: string[];
      renameKey: "renamedServerGroups" | "renamedChannelGroups";
    }[] = [
      {
        scope: "serverGroup",
        groups: catalog.serverGroups?.map(group => ({
          ...group,
          permissions: replaceSnapshotIconIds(group.permissions, iconMapping),
        })),
        ids: serverGroupIds,
        skipped: serverGroupsSkipped,
        renameKey: "renamedServerGroups",
      },
      {
        scope: "channelGroup",
        groups: catalog.channelGroups?.map(group => ({
          ...group,
          permissions: replaceSnapshotIconIds(group.permissions, iconMapping),
        })),
        ids: channelGroupIds,
        skipped: channelGroupsSkipped,
        renameKey: "renamedChannelGroups",
      },
    ];
    const pendingMembers: { id: string; name: string; members: ServerSnapshotMember[] }[] = [];
    let defaultServerGroupId: string | undefined;
    let defaultChannelGroupId: string | undefined;
    let defaultChannelAdminGroupId: string | undefined;
    for (const kind of groupKinds) {
      for (const group of kind.groups ?? []) {
        assertActive(context);
        const name = replaceSnapshotVariables(group.name, variables) || group.name;
        const renamed: ServerSnapshotRename[] = [];
        let id: string | undefined;
        try {
          id = await createPermissionGroup(
            context.client,
            kind.scope,
            name,
            resolution,
            issues,
            renamed,
          );
        } catch (error) {
          issues.push(issue(kind.scope, name, error, "Failed to create permission group"));
        }
        if (previousState && renamed.length) {
          previousState[kind.renameKey] = [
            ...(previousState[kind.renameKey] ?? []),
            ...renamed,
          ];
        }
        if (!id) {
          if (!kind.skipped.includes(name)) kind.skipped.push(name);
          continue;
        }
        kind.ids.push(id);
        if (group.default && kind.scope === "serverGroup") defaultServerGroupId = id;
        if (group.default && kind.scope === "channelGroup") defaultChannelGroupId = id;
        if (group.defaultChannelAdmin && kind.scope === "channelGroup") {
          defaultChannelAdminGroupId = id;
        }
        await writeSnapshotPermissions(
          context.client,
          kind.scope,
          id,
          group.permissions,
          name,
          iconMapping,
          issues,
        );
        if (kind.scope === "serverGroup" && group.members?.length) {
          pendingMembers.push({ id, name, members: group.members });
        }
      }
    }

    const defaults: Record<string, string> = {};
    if (defaultServerGroupId) defaults["virtualserver_default_server_group"] = defaultServerGroupId;
    if (defaultChannelGroupId) defaults["virtualserver_default_channel_group"] = defaultChannelGroupId;
    if (defaultChannelAdminGroupId) {
      defaults["virtualserver_default_channel_admin_group"] = defaultChannelAdminGroupId;
    }
    if (Object.keys(defaults).length) {
      try {
        await context.client.execCommand(buildCommand("serveredit", defaults), 8_000);
      } catch (error) {
        issues.push(issue("server", "defaultGroups", error, "Failed to set default group server properties"));
      }
    }

    const pendingMemberCount = pendingMembers.reduce(
      (count, assignment) => count + assignment.members.length,
      0,
    );
    if (pendingMemberCount) {
      report(context, {
        message: `Assigning ${pendingMemberCount} members to server groups`,
        progress: 0,
        current: 0,
        total: pendingMemberCount,
      });
    }
    const assigned = pendingMembers.length
      ? await requestServerGroupAssignByIds(context.client, pendingMembers, issues)
      : [];
    if (assigned.length) {
      report(context, {
        message: `Assigned ${pendingMemberCount} members to server groups`,
        progress: 100,
        current: pendingMemberCount,
        total: pendingMemberCount,
      });
    }
    const separated = splitIssues(issues);
    const success = separated.errors.length === 0;
    report(context, { message: "Snapshot application complete!", progress: 100 });
    return {
      success,
      errors: separated.errors,
      warnings: separated.warnings,
      applyResult: {
        success,
        errors: separated.errors,
        channelIds,
        serverGroupIds,
        channelGroupIds,
        iconIds,
        ...(channelsSkipped.length ? { channelsSkipped } : {}),
        ...(serverGroupsSkipped.length ? { serverGroupsSkipped } : {}),
        ...(channelGroupsSkipped.length ? { channelGroupsSkipped } : {}),
        ...(assigned.length ? { serverGroupMembersAssigned: assigned } : {}),
        ...(previousState ? { previousState } : {}),
      },
    };
  } catch (error) {
    const unexpected = error instanceof ServerSnapshotCancelledError
      ? []
      : [issue("exception", "snapshot", error, "Unexpected error during snapshot application")];
    const separated = splitIssues([...issues, ...unexpected]);
    return {
      success: false,
      errors: separated.errors,
      warnings: separated.warnings,
      applyResult: {
        success: false,
        errors: separated.errors,
        channelIds,
        serverGroupIds,
        channelGroupIds,
        iconIds,
        ...(channelsSkipped.length ? { channelsSkipped } : {}),
        ...(serverGroupsSkipped.length ? { serverGroupsSkipped } : {}),
        ...(channelGroupsSkipped.length ? { channelGroupsSkipped } : {}),
        ...(previousState ? { previousState } : {}),
      },
    };
  }
}

async function restoreRenamedItems(
  client: Client,
  previous: ServerSnapshotPreviousState,
  issues: ServerSnapshotIssue[],
): Promise<void> {
  for (const rename of previous.renamedChannels ?? []) {
    try {
      await client.execCommand(buildCommand("channeledit", {
        cid: rename.id,
        channel_name: rename.originalName,
      }), 8_000);
    } catch (error) {
      issues.push(issue("channel", rename.id, error, `Failed to restore channel '${rename.newName}'`));
    }
  }
  for (const [scope, renames] of [
    ["serverGroup", previous.renamedServerGroups ?? []],
    ["channelGroup", previous.renamedChannelGroups ?? []],
  ] as const) {
    for (const rename of renames) {
      try {
        await client.execCommand(buildCommand(
          scope === "serverGroup" ? "servergrouprename" : "channelgrouprename",
          scope === "serverGroup"
            ? { sgid: rename.id, name: rename.originalName }
            : { cgid: rename.id, name: rename.originalName },
        ), 8_000);
      } catch (error) {
        issues.push(issue(scope, rename.id, error, `Failed to restore permission group '${rename.newName}'`));
      }
    }
  }
}

export async function revertServerSnapshotLive(
  context: ServerSnapshotLiveContext,
  applyResult: ServerSnapshotApplyResult,
): Promise<ServerSnapshotRevertOutput> {
  assertActive(context);
  const issues: ServerSnapshotIssue[] = [];
  const channelIdsDeleted: string[] = [];
  const serverGroupIdsDeleted: string[] = [];
  const channelGroupIdsDeleted: string[] = [];
  const iconIdsDeleted: number[] = [];
  const channelIdsFailed: string[] = [];
  const serverGroupIdsFailed: string[] = [];
  const channelGroupIdsFailed: string[] = [];
  const iconIdsFailed: number[] = [];
  try {
    if (applyResult.previousState) {
      report(context, { message: "Restoring previous server defaults", progress: 0 });
      if (applyResult.previousState.serverSettings) {
        await applySnapshotServerSettings(
          context.client,
          applyResult.previousState.serverSettings,
          undefined,
          new Map(),
          issues,
        );
      }
      const defaults: Record<string, string> = {};
      if (applyResult.previousState.defaultServerGroup) {
        defaults["virtualserver_default_server_group"] = applyResult.previousState.defaultServerGroup;
      }
      if (applyResult.previousState.defaultChannelGroup) {
        defaults["virtualserver_default_channel_group"] = applyResult.previousState.defaultChannelGroup;
      }
      if (applyResult.previousState.defaultChannelAdminGroup) {
        defaults["virtualserver_default_channel_admin_group"] =
          applyResult.previousState.defaultChannelAdminGroup;
      }
      if (Object.keys(defaults).length) {
        try {
          await context.client.execCommand(buildCommand("serveredit", defaults), 8_000);
        } catch (error) {
          issues.push(issue("server", "defaultGroups", error, "Failed to restore default group settings"));
        }
      }
      if (applyResult.previousState.defaultChannelId) {
        try {
          await context.client.execCommand(buildCommand("channeledit", {
            cid: applyResult.previousState.defaultChannelId,
            channel_flag_default: "1",
          }), 8_000);
        } catch (error) {
          issues.push(issue(
            "channel",
            applyResult.previousState.defaultChannelId,
            error,
            "Failed to restore the previous default channel",
          ));
        }
      }
    }

    for (const id of [...applyResult.channelIds].reverse()) {
      assertActive(context);
      try {
        await context.client.execCommand(buildCommand("channeldelete", { cid: id, force: "1" }), 8_000);
        channelIdsDeleted.push(id);
      } catch (error) {
        channelIdsFailed.push(id);
        issues.push(issue("channel", id, error, "Failed to delete snapshot channel"));
      }
    }
    for (const id of applyResult.serverGroupIds) {
      assertActive(context);
      try {
        await context.client.execCommand(buildCommand("servergroupdel", {
          sgid: id,
          force: "1",
        }), 8_000);
        serverGroupIdsDeleted.push(id);
      } catch (error) {
        serverGroupIdsFailed.push(id);
        issues.push(issue("serverGroup", id, error, "Failed to delete snapshot server group"));
      }
    }
    for (const id of applyResult.channelGroupIds) {
      assertActive(context);
      try {
        await context.client.execCommand(buildCommand("channelgroupdel", {
          cgid: id,
          force: "1",
        }), 8_000);
        channelGroupIdsDeleted.push(id);
      } catch (error) {
        channelGroupIdsFailed.push(id);
        issues.push(issue("channelGroup", id, error, "Failed to delete snapshot channel group"));
      }
    }
    for (const id of applyResult.iconIds) {
      assertActive(context);
      try {
        await deleteServerIcon(context.client, id);
        iconIdsDeleted.push(id);
      } catch (error) {
        iconIdsFailed.push(id);
        issues.push(issue("icon", String(id), error, "Failed to delete snapshot icon"));
      }
    }
    if (applyResult.previousState) {
      report(context, { message: "Restoring renamed items", progress: 95 });
      await restoreRenamedItems(context.client, applyResult.previousState, issues);
    }
    const separated = splitIssues(issues);
    const success = separated.errors.length === 0;
    report(context, { message: "Snapshot revert complete!", progress: 100 });
    return {
      success,
      errors: separated.errors,
      warnings: separated.warnings,
      revertResult: {
        success,
        errors: separated.errors,
        channelIdsDeleted,
        serverGroupIdsDeleted,
        channelGroupIdsDeleted,
        iconIdsDeleted,
        channelIdsFailed,
        serverGroupIdsFailed,
        channelGroupIdsFailed,
        iconIdsFailed,
      },
    };
  } catch (error) {
    const unexpected = error instanceof ServerSnapshotCancelledError
      ? []
      : [issue("exception", "revert", error, "Unexpected error during snapshot revert")];
    const separated = splitIssues([...issues, ...unexpected]);
    return {
      success: false,
      errors: separated.errors,
      warnings: separated.warnings,
      revertResult: {
        success: false,
        errors: separated.errors,
        channelIdsDeleted,
        serverGroupIdsDeleted,
        channelGroupIdsDeleted,
        iconIdsDeleted,
        channelIdsFailed,
        serverGroupIdsFailed,
        channelGroupIdsFailed,
        iconIdsFailed,
      },
    };
  }
}

export async function serverSnapshotCapabilities(client: Client): Promise<{
  create: boolean;
  deploy: boolean;
  revert: boolean;
  createServerSettings: boolean;
  createChannels: boolean;
  createServerGroups: boolean;
  createChannelGroups: boolean;
  manageIcons: boolean;
  assignServerGroupMembers: boolean;
  maxIconBytes: number;
  maxDocumentBytes: number;
}> {
  const names = [
    "b_virtualserver_servergroup_list",
    "b_virtualserver_channelgroup_list",
    "b_channel_create_permanent",
    "b_virtualserver_servergroup_create",
    "b_virtualserver_channelgroup_create",
    "b_icon_manage",
    "i_group_member_add_power",
    "i_max_icon_filesize",
    ...new Set(Object.values(serverSettingFields).map(field => field.permission)),
  ];
  const command = "permget " + names.map(name => "permsid=" + escape(name)).join("|");
  try {
    const rows = await client.execCommandWithResponse(command, 5_000);
    const values = new Map(rows.flatMap(row => {
      if (!row["permsid"] || !/^-?\d+$/.test(row["permvalue"] ?? "")) return [];
      return [[row["permsid"], Number(row["permvalue"])] as const];
    }));
    const create = values.get("b_virtualserver_servergroup_list") === 1 ||
      values.get("b_virtualserver_channelgroup_list") === 1;
    const createChannels = values.get("b_channel_create_permanent") === 1;
    const createServerGroups = values.get("b_virtualserver_servergroup_create") === 1;
    const createChannelGroups = values.get("b_virtualserver_channelgroup_create") === 1;
    const manageIcons = values.get("b_icon_manage") === 1;
    const deploy = create || createChannels || createServerGroups ||
      createChannelGroups || manageIcons;
    const configuredMaxIconBytes = values.get("i_max_icon_filesize");
    const maxIconBytes = configuredMaxIconBytes !== undefined &&
      Number.isSafeInteger(configuredMaxIconBytes) && configuredMaxIconBytes >= 0
      ? Math.min(configuredMaxIconBytes, serverSnapshotLimits.maxIconBytes)
      : snapshotFallbackMaxIconBytes;
    return {
      create,
      deploy,
      revert: deploy,
      createServerSettings: [...new Set(
        Object.values(serverSettingFields).map(field => field.permission),
      )].some(permission => (values.get(permission) ?? 0) > 0),
      createChannels,
      createServerGroups,
      createChannelGroups,
      manageIcons,
      assignServerGroupMembers: (values.get("i_group_member_add_power") ?? 0) > 0,
      maxIconBytes,
      maxDocumentBytes: serverSnapshotLimits.maxDocumentBytes,
    };
  } catch {
    return {
      create: false,
      deploy: false,
      revert: false,
      createServerSettings: false,
      createChannels: false,
      createServerGroups: false,
      createChannelGroups: false,
      manageIcons: false,
      assignServerGroupMembers: false,
      maxIconBytes: snapshotFallbackMaxIconBytes,
      maxDocumentBytes: serverSnapshotLimits.maxDocumentBytes,
    };
  }
}
