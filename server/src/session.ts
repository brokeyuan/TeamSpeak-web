import {
  Client,
  CommandTimeoutError,
  ServerError,
  generateIdentity,
  identityFromString,
  type Identity,
  getUidFromPublicKey,
  listClients,
  sendTextMessage,
  clientMove,
  poke,
} from "@honeybbq/teamspeak-client";
import { buildCommand, escape } from "@honeybbq/teamspeak-client/command";
import {
  REFERENCE_CLIENT_PLATFORM,
  REFERENCE_CLIENT_VERSION,
} from "./client-version.js";
import { createHash, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import {
  type ClientMessage,
  type ServerMessage,
  type ClientEntry,
  type ChannelEntry,
  type ServerInfo,
  type WorkspaceClientTarget,
  type WorkspaceTarget,
  type WhisperGroupTarget,
  type PermissionEditFailure,
  type AwayFailure,
  SPEAKER_OPUS_FRAME,
  SPEAKER_OPUS_SEQUENCE_FRAME,
  SPEAKER_OPUS_END_SEQUENCE_FRAME,
  SPEAKER_OPUS_STREAM_VOICE,
  SPEAKER_OPUS_STREAM_WHISPER,
  type SpeakerOpusStream,
} from "./protocol.js";
import { attachWelcomeCapture, toServerInfo } from "./welcome.js";
import type { ConnectionQueue } from "./connection-queue.js";
import {
  hasPendingTalkPowerRequest,
  mergeClientEntry,
  parseChannelProperties,
  parseClientProperties,
} from "./metadata.js";
import { parseTalkStatusPacket, type TalkStatusEvent } from "./talk-status.js";
import {
  TALK_ACTIVITY_TIMEOUT_MS,
  TalkActivityTracker,
  type TalkActivityChange,
} from "./talk-activity.js";
import {
  executeWorkspaceAction,
  readChannelNeededJoinPower,
  readChannelPermissionRows,
  readWhisperGroups,
  workspacePermissions,
} from "./workspace.js";
import {
  readClientPermissions,
  rememberServerVersion,
  writeClientPermission,
} from "./client-permissions.js";
import { assignServerIcon, canManageServerIcons, deleteServerIcon } from "./server-icon-management.js";
import { BanOutcomeUnknownError, BanReplacementError, operateServerBans } from "./server-bans.js";
import { operateServerClientList, ServerClientListError } from "./server-client-list.js";
import { operateTemporaryPasswords, TemporaryPasswordError } from "./temporary-passwords.js";
import {
  operatePrivilegeKeys,
  PrivilegeKeyError,
  PrivilegeKeyUseError,
  usePrivilegeKey,
} from "./privilege-keys.js";
import { readServerMenuCapabilities } from "./server-menu-capabilities.js";
import {
  readChannelPermissions,
  readGroupPermissionCatalogs,
  readGroupPermissions,
  type GroupPermissionCatalogs,
  writeChannelPermission,
  writeGroupPermission,
} from "./server-permissions.js";
import {
  permissionGroupCatalogChanges,
  permissionGroupWatchErrorPolicy,
} from "./permission-group-watch.js";
import {
  GroupManagementError,
  operateGroupManagementAction,
  readGroupManagementGroups,
  readGroupManagementMembers,
} from "./group-management.js";
import { mayEditWelcome, writeWelcome } from "./server-welcome.js";
import { acquireServerSettingsMutation, readEditableServerSettings, writeServerSettings } from "./server-settings.js";
import { readConnectionInfo, readServerConnectionInfo } from "./connection-info.js";
import { attachConnectionInfoReporter } from "./connection-info-reporter.js";
import {
  attachConnectionInitErrorObserver,
  ConnectionInitError,
} from "./connection-init-error.js";
import {
  attachNeededPermissions,
  type NeededPermissionConnection,
} from "./needed-permissions.js";
import {
  attachWhisperReceiver,
  normalizeWhisperReceiveMode,
  sendWhisperVoice,
  shouldReceiveWhisper,
  validateWhisperGroupTarget,
  type WhisperReceiveMode,
} from "./whisper-voice.js";
import type {
  ServerSnapshotApplyResult,
  ServerSnapshotConflictResolution,
  ServerSnapshotCreateOptions,
  ServerSnapshotDeploymentOptions,
  ServerSnapshotDeploymentSelection,
  ServerSnapshotRevertResult,
} from "./server-snapshot.js";
import type {
  ServerSnapshotApplyOutput,
  ServerSnapshotCreateResult,
  ServerSnapshotLiveContext,
  ServerSnapshotProgress,
  ServerSnapshotRevertOutput,
} from "./server-snapshot-live.js";
import {
  channelFileErrorCode,
  classifyChannelFileError,
  createChannelFolder,
  deleteChannelFile,
  moveChannelFile,
  readChannelFiles,
  readServerIcons,
  validServerIconId,
  MAX_SERVER_ICON_BYTES,
  validChannelFilePath,
  type ChannelFileFailure,
} from "./channel-files.js";
import type { ChannelDownload } from "./channel-downloads.js";
import type { ChannelUpload } from "./channel-uploads.js";
import {
  AvatarOperationGate,
  AvatarError,
  classifyAvatarError,
  deleteClientAvatar,
  readAvatarSizeLimit,
  readOwnUid,
  uploadClientAvatar,
  type AvatarUpload,
} from "./avatar-uploads.js";
import { ChannelTransferBandwidth, isValidChannelTransferBps } from "./transfer-bandwidth.js";
import { attachFileTransferInit, initChannelDownload, initChannelUpload } from "./file-transfer-init.js";
import { setTimeout as delay } from "node:timers/promises";

const LEGACY_OPUS_CODEC = 5;
const IDENTITY_LEVEL = 8;
const MAX_IDENTITY_SECURITY_LEVEL = 100;
const IDENTITY_PROGRESS_INTERVAL_MS = 250;
const CONNECT_INIT_TIMEOUT_MS = 20_000;
// TS3 can acknowledge clientMove before the SDK dispatches clientMoved. A
// quarter-second grace still allowed the acknowledgement to overtake the event
// on the live 2027 bridge, so keep a wider fallback window for older bridges.
const SELF_MOVE_EVENT_CONFIRM_TIMEOUT_MS = 750;
const CLIENT_LIST_DENIED_RETRY_MS = 30_000;
const PENDING_CLIENT_PATCH_TTL_MS = 5_000;
const MAX_PENDING_CLIENT_PATCHES = 64;
const MAX_PENDING_CLIENT_PATCHES_PER_CLIENT = 16;
const SUBSCRIBE_ALL_FLOOD_RETRY_BASE_MS = 12_000;
const SUBSCRIBE_ALL_FLOOD_RETRY_MAX_MS = 30_000;
let nextSessionDebugId = 1;
let nextConnectionGeneration = 0;
const PERMISSION_GROUP_WATCH_INTERVAL_MS = 12_000;
type GroupPermissionCatalogSeed = {
  server?: GroupPermissionCatalogs["server"];
  channel?: GroupPermissionCatalogs["channel"];
  groupListPermissions?: {
    serverGroup?: boolean;
    channelGroup?: boolean;
  };
};
const MODIFY_NAME_PERMISSION = "b_virtualserver_modify_name";
const MAX_PAUSED_CHANNEL_UPLOADS = 256;
const SNAPSHOT_CONFLICT_RESOLUTIONS = new Set<ServerSnapshotConflictResolution>(
  ["skip", "rename_new", "rename_existing"],
);
let serverSnapshotLiveModule: Promise<typeof import("./server-snapshot-live.js")> | undefined;

function isSubscribeAllFloodError(error: unknown): boolean {
  if (error instanceof ServerError && (error.id.replace(/^0+/, "") || "0") === "524") {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /\bid=524\b|\bclient is flooding\b/i.test(message);
}

type ActiveIdentityUpgrade = {
  requestId: number;
  targetLevel: number;
  identity: Identity;
  controller: AbortController;
  lastLevel: number;
  timer?: ReturnType<typeof setInterval>;
};

type PendingSelfMove = {
  client: Client;
  cid: string;
  promise: Promise<Error | undefined>;
  resolve: (error?: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
  settled: boolean;
};

type ChannelMoveGate = {
  client: Client;
  requestId: number | undefined;
  done: Promise<void>;
  finish: () => void;
};

type ClientEventInvoker = { id?: number; nickname?: string; uid?: string };

type PendingClientPatch =
  | {
    kind: "update";
    update: Partial<ClientEntry> & { id: number };
    invoker?: ClientEventInvoker;
  }
  | {
    kind: "group";
    groupKind: "server" | "channel";
    clientId: number;
    groupId: string;
    added: boolean;
    invoker?: ClientEventInvoker;
    inheritedChannelId?: string;
  };

interface PendingClientPatchBucket {
  uid?: string;
  expiresAt: number;
  patches: PendingClientPatch[];
}

function loadServerSnapshotLive(): Promise<typeof import("./server-snapshot-live.js")> {
  const specifier = [".", "server-snapshot-live.js"].join("/");
  return serverSnapshotLiveModule ??= import(specifier);
}

function normalizeInvoker(
  invoker?: { id?: number; nickname?: string; uid?: string },
): { id?: number; nickname?: string; uid?: string } | undefined {
  if (!invoker) return undefined;
  return {
    id: invoker.id,
    nickname: invoker.nickname === undefined ? undefined : tsUnescape(invoker.nickname),
    uid: invoker.uid,
  };
}

interface PausedChannelUpload {
  client: Client;
  channelId: string;
  path: string;
  size: number;
  offset: number;
  modifiedAt: number;
}

interface ActiveChannelUpload {
  id: string;
  pause(): boolean;
  discarded: boolean;
  settled: Promise<void>;
  settle(): void;
}

export interface ActiveServerSnapshotOperation {
  client: Client;
  operationId: string;
  cancelRequested: boolean;
  cancelRequestId?: number;
  executorFinished: boolean;
}

export interface SavedServerSnapshotApply {
  client: Client;
  operationId: string;
  applyResult: ServerSnapshotApplyResult;
  lastRevertResult?: ServerSnapshotRevertResult;
}

type ServerSnapshotExecutorValue =
  | ServerSnapshotCreateResult
  | (ServerSnapshotApplyOutput & { operationId: string })
  | (ServerSnapshotRevertOutput & { operationId: string });

type CompletedServerSnapshotValue =
  | ServerSnapshotExecutorValue
  | {
    success: true;
    cancelled: true;
    operationId: string;
    result?: ServerSnapshotExecutorValue;
  };

function cancelledServerSnapshotValue(
  operationId: string,
  result?: ServerSnapshotExecutorValue,
): CompletedServerSnapshotValue {
  return {
    success: true,
    cancelled: true,
    operationId,
    ...(result ? { result } : {}),
  };
}

function remainingApplyResult(
  applyResult: ServerSnapshotApplyResult,
  revertResult: ServerSnapshotRevertResult,
): ServerSnapshotApplyResult {
  const deletedChannels = new Set(revertResult.channelIdsDeleted);
  const deletedServerGroups = new Set(revertResult.serverGroupIdsDeleted);
  const deletedChannelGroups = new Set(revertResult.channelGroupIdsDeleted);
  const deletedIcons = new Set(revertResult.iconIdsDeleted);
  const remaining = {
    ...applyResult,
    channelIds: applyResult.channelIds.filter(id => !deletedChannels.has(id)),
    serverGroupIds: applyResult.serverGroupIds.filter(id => !deletedServerGroups.has(id)),
    channelGroupIds: applyResult.channelGroupIds.filter(id => !deletedChannelGroups.has(id)),
    iconIds: applyResult.iconIds.filter(id => !deletedIcons.has(id)),
  };
  return remaining;
}

/**
 * Keeps the request lifecycle separate from the executor result. Cancellation
 * prevents further progress, but it must not erase side effects that already
 * happened or the executor's final partial result.
 */
export class ServerSnapshotOperationLedger {
  #active?: ActiveServerSnapshotOperation;
  #lastApply?: SavedServerSnapshotApply;

  get active(): ActiveServerSnapshotOperation | undefined {
    return this.#active;
  }

  begin(client: Client, operationId: string): ActiveServerSnapshotOperation {
    if (this.#active) throw new Error("A server snapshot operation is already in progress");
    const operation: ActiveServerSnapshotOperation = {
      client,
      operationId,
      cancelRequested: false,
      executorFinished: false,
    };
    this.#active = operation;
    return operation;
  }

  requestCancel(operation: ActiveServerSnapshotOperation, requestId: number): void {
    if (this.#active !== operation) throw new Error("Snapshot operation is not active");
    if (operation.cancelRequestId !== undefined) {
      throw new Error("Snapshot cancellation is already pending");
    }
    operation.cancelRequested = true;
    operation.cancelRequestId = requestId;
  }

  finish(operation: ActiveServerSnapshotOperation): void {
    operation.executorFinished = true;
  }

  retainApply(
    operation: ActiveServerSnapshotOperation,
    applyResult: ServerSnapshotApplyResult,
  ): SavedServerSnapshotApply {
    if (this.#active !== operation) {
      throw new Error("Snapshot operation is not active");
    }
    const saved = {
      client: operation.client,
      operationId: operation.operationId,
      applyResult,
    };
    this.#lastApply = saved;
    return saved;
  }

  findApply(client: Client, operationId: string): SavedServerSnapshotApply | undefined {
    const saved = this.#lastApply;
    if (!saved || saved.client !== client || saved.operationId !== operationId) return undefined;
    return saved;
  }

  retainRevert(
    saved: SavedServerSnapshotApply,
    output: {
      success: boolean;
      revertResult: ServerSnapshotRevertResult;
    },
  ): SavedServerSnapshotApply | undefined {
    saved.lastRevertResult = output.revertResult;
    saved.applyResult = remainingApplyResult(saved.applyResult, output.revertResult);
    if (!output.success) return saved;
    if (this.#lastApply === saved) this.#lastApply = undefined;
    return undefined;
  }

  release(operation: ActiveServerSnapshotOperation): void {
    if (this.#active === operation) this.#active = undefined;
  }
}

function objectValue(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function optionalSnapshotString(
  source: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = source[key];
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new Error(`Snapshot ${key} must be a string`);
  return value;
}

function snapshotVariables(value: unknown): Record<string, string> | undefined {
  if (value === undefined) return undefined;
  if (!objectValue(value)) throw new Error("Snapshot variables must be an object");
  const variables: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string") throw new Error("Snapshot variable values must be strings");
    variables[key] = entry;
  }
  return variables;
}

function snapshotCreateOptions(value: unknown, createdBy: string): ServerSnapshotCreateOptions {
  if (!objectValue(value)) throw new Error("Snapshot options must be an object");
  const booleanKeys = [
    "includeServerSettings",
    "includeChannels",
    "includeServerGroups",
    "includeServerGroupMembers",
    "includeChannelGroups",
    "includeIcons",
  ] as const;
  for (const key of booleanKeys) {
    if (typeof value[key] !== "boolean") throw new Error(`Snapshot ${key} must be a boolean`);
  }
  const catalogId = optionalSnapshotString(value, "catalogId");
  const catalogDescription = optionalSnapshotString(value, "catalogDescription");
  const snapshotDescription =
    optionalSnapshotString(value, "snapshotDescription") ??
    optionalSnapshotString(value, "description");
  return {
    createdBy,
    ...(catalogId === undefined ? {} : { catalogId }),
    ...(catalogDescription === undefined ? {} : { catalogDescription }),
    ...(snapshotDescription === undefined ? {} : { snapshotDescription }),
    includeServerSettings: value["includeServerSettings"] as boolean,
    includeChannels: value["includeChannels"] as boolean,
    includeServerGroups: value["includeServerGroups"] as boolean,
    includeServerGroupMembers: value["includeServerGroupMembers"] as boolean,
    includeChannelGroups: value["includeChannelGroups"] as boolean,
    includeIcons: value["includeIcons"] as boolean,
    ...(value["vars"] === undefined ? {} : { vars: snapshotVariables(value["vars"]) }),
  };
}

function snapshotOperationId(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 128 ||
      !/^[A-Za-z0-9._:-]+$/.test(value)) {
    throw new Error("Invalid snapshot operation id");
  }
  return value;
}

function snapshotDeploymentSelection(
  value: unknown,
): ServerSnapshotDeploymentSelection | undefined {
  if (value === undefined) return undefined;
  if (!objectValue(value)) throw new Error("Snapshot deployment selection must be an object");
  const optionalId = (key: string): string | null | undefined => {
    const entry = value[key];
    if (entry === undefined || entry === null || typeof entry === "string") {
      return entry as string | null | undefined;
    }
    throw new Error(`Snapshot ${key} must be a string or null`);
  };
  const iconCatalogIds = value["iconCatalogIds"];
  if (iconCatalogIds !== undefined &&
      (!Array.isArray(iconCatalogIds) ||
       !iconCatalogIds.every(entry => typeof entry === "string"))) {
    throw new Error("Snapshot iconCatalogIds must be an array of strings");
  }
  return {
    ...(value["serverCatalogId"] === undefined
      ? {}
      : { serverCatalogId: optionalId("serverCatalogId") }),
    ...(value["serverGroupsCatalogId"] === undefined
      ? {}
      : { serverGroupsCatalogId: optionalId("serverGroupsCatalogId") }),
    ...(value["channelGroupsCatalogId"] === undefined
      ? {}
      : { channelGroupsCatalogId: optionalId("channelGroupsCatalogId") }),
    ...(iconCatalogIds === undefined
      ? {}
      : { iconCatalogIds: iconCatalogIds as string[] }),
  };
}

function snapshotDeploymentOptions(
  selection: unknown,
  includeReferencedIcons: unknown,
  assignServerGroupMembers: unknown,
): ServerSnapshotDeploymentOptions {
  if (includeReferencedIcons !== undefined && typeof includeReferencedIcons !== "boolean") {
    throw new Error("Snapshot includeReferencedIcons must be a boolean");
  }
  if (assignServerGroupMembers !== undefined &&
      typeof assignServerGroupMembers !== "boolean") {
    throw new Error("Snapshot assignServerGroupMembers must be a boolean");
  }
  return {
    ...(selection === undefined ? {} : { selection: snapshotDeploymentSelection(selection) }),
    ...(includeReferencedIcons === undefined
      ? {}
      : { includeReferencedIcons: includeReferencedIcons as boolean }),
    ...(assignServerGroupMembers === undefined
      ? {}
      : { assignServerGroupMembers: assignServerGroupMembers as boolean }),
  };
}

function hashChannelPassword(password: string): string {
  return password ? createHash("sha1").update(password).digest("base64") : "";
}

/** Whether the original first-join overlay condition is proven by server data. */
export function shouldPromptForFirstJoinPrivilegeKey(
  info: Pick<ServerInfo, "askForPrivilegeKey">,
  permissions: readonly Record<string, string>[] | ReadonlyMap<string, number> | null,
): boolean {
  if (info.askForPrivilegeKey !== true || permissions === null) return false;
  if (Array.isArray(permissions)) {
    const row = (permissions as readonly Record<string, string>[]).find(entry =>
      (entry.permsid ?? MODIFY_NAME_PERMISSION) === MODIFY_NAME_PERMISSION);
    return Number(row?.permvalue ?? "0") <= 0;
  }
  return ((permissions as ReadonlyMap<string, number>).get(MODIFY_NAME_PERMISSION) ?? 0) <= 0;
}

/** Normalize the submitted browser value without retaining it in session state. */
export function normalizePrivilegeKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const key = trimmed.startsWith("token=") ? trimmed.slice("token=".length) : trimmed;
  return key.length > 0 && key.length <= 40 && !/[\u0000-\u001f\u007f]/.test(key) ? key : null;
}

/** Classify permission mutation failures without exposing SDK command details. */
export function permissionEditFailure(error: unknown): PermissionEditFailure {
  if (error instanceof ServerError) return "denied";
  if (error instanceof CommandTimeoutError) return "timeout";
  return "outcomeUnknown";
}

/** Classify an away-state command failure without retaining user message text. */
export function awayUpdateFailure(error: unknown): AwayFailure {
  if (error instanceof ServerError) return "denied";
  if (error instanceof CommandTimeoutError) return "timeout";
  return "unavailable";
}

export interface SessionTransport {
  sendJson(message: ServerMessage): void;
  sendBinary(data: Uint8Array): void;
  close(): void;
  offerChannelDownload?(download: ChannelDownload): string;
  offerChannelUpload?(upload: ChannelUpload): string;
  offerAvatarUpload?(upload: AvatarUpload): string;
}

/** Apply an authoritative TeamSpeak left-view event to a client snapshot. */
export function applyClientLeave(
  clients: Map<number, ClientEntry>,
  id: number,
  reasonID: number,
): boolean {
  // Reason 0 is a real disconnect. Reasons 1 and 2 describe subscription or
  // channel-view transitions where the client may still be online.
  if (reasonID === 1 || reasonID === 2) return false;
  return clients.delete(id);
}

/**
 * Resolve a `host[:port]` address to an explicit IPv4 literal, preserving the
 * port. Already-numeric addresses (IPv4/IPv6) are returned unchanged, and a
 * failed lookup falls back to the original hostname.
 */
export async function resolveIpv4(addr: string): Promise<string> {
  const input = addr.trim();
  let host = input;
  let port = "9987";

  const bracketedIpv6 = /^\[([^\]]+)](?::(\d+))?$/.exec(input);
  if (bracketedIpv6) {
    host = bracketedIpv6[1]!;
    port = bracketedIpv6[2] ?? port;
  } else if (isIP(input) !== 6) {
    const hostAndPort = /^(.*):(\d+)$/.exec(input);
    if (hostAndPort) {
      host = hostAndPort[1]!;
      port = hostAndPort[2]!;
    }
  }

  // Node lookup treats a numeric TeamSpeak nickname such as "1337" as a packed IPv4 address.
  // Keep the name intact for the SDK's Server Nickname resolver.
  if (/^\d+$/.test(host)) return host + ":" + port;
  const ipFamily = isIP(host);
  if (ipFamily) {
    return ipFamily === 6 ? `[${host}]:${port}` : `${host}:${port}`;
  }
  try {
    const { address } = await lookup(host, { family: 4 });
    return `${address}:${port}`;
  } catch {
    return `${host}:${port}`;
  }
}

interface PublicGateway {
  host?: string;
  target: string;
  allowPrivateTargets?: boolean;
}

// Pin each user-selected destination to its validated IP before handing it to the SDK.
const nonPublic = new BlockList();
for (const network of [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16",
  "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16",
  "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3",
]) {
  const [ip, prefix] = network.split("/");
  nonPublic.addSubnet(ip, Number(prefix));
}

class InvalidVoiceAddress extends Error {}

export async function resolveVoiceTarget(address: string, gateway?: PublicGateway) {
  if (!gateway) return { addr: await resolveIpv4(address), useQueue: true };
  const value = address.trim().toLowerCase();
  if (gateway.host && (value === gateway.host || value === gateway.host + ":9987")) {
    return { addr: await resolveIpv4(gateway.target), useQueue: true };
  }
  if (gateway.allowPrivateTargets) {
    return { addr: await resolveIpv4(address), useQueue: false };
  }
  const addr = await resolveIpv4(value);
  const parts = /^([\d.]+):(\d{1,5})$/.exec(addr);
  if (!parts || isIP(parts[1]) !== 4 || nonPublic.check(parts[1]) ||
      Number(parts[2]) < 1 || Number(parts[2]) > 65535) {
    throw new InvalidVoiceAddress("请输入可解析到公网 IPv4 的 TS 服务器地址，端口范围为 1–65535。");
  }
  return { addr: parts[1] + ":" + Number(parts[2]), useQueue: false };
}

export function connectionEndpointScope(endpoint: string): string {
  return createHash("sha256").update(endpoint.trim().toLowerCase()).digest("hex");
}

/** Unescape a TeamSpeak-protocol-escaped string. */
export function tsUnescape(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c !== "\\" || i + 1 >= s.length) {
      out += c;
      continue;
    }
    const next = s[i + 1]!;
    switch (next) {
      case "\\": out += "\\"; break;
      case "/": out += "/"; break;
      case "s": out += " "; break;
      case "p": out += "|"; break;
      case "a": out += "\x07"; break;
      case "b": out += "\b"; break;
      case "f": out += "\f"; break;
      case "n": out += "\n"; break;
      case "r": out += "\r"; break;
      case "t": out += "\t"; break;
      case "v": out += "\v"; break;
      default: out += next;
    }
    i++;
  }
  return out;
}

/**
 * A single browser connection bridged to one TeamSpeak client instance.
 * Handles control messages and relays voice in both directions.
 */
export class Session {
  #debugId = nextSessionDebugId++;
  #transport: SessionTransport;
  #serverAddress: string | undefined;
  #connectionQueue?: ConnectionQueue;
  #publicGateway?: PublicGateway;
  #pendingConnect?: AbortController;
  #client: Client | null = null;
  #connectionGeneration = 0;
  #disconnecting: Promise<void> | null = null;
  #fileTransferHost = "";
  #voicePort = 9987;
  #identityStr: string | undefined;
  #identityUpgrade?: ActiveIdentityUpgrade;
  #closed = false;
  #avatarOperations = new AvatarOperationGate();
  #banMutation?: Client;
  #tempPasswordMutation?: Client;
  #privilegeKeyMutation?: Client;
  #neededPermissions?: NeededPermissionConnection;
  #privilegeKeyPromptClient?: Client;
  #permissionCommandTail: Promise<void> = Promise.resolve();
  #permissionGroupsWatch = false;
  #permissionGroupsWatchClient?: Client;
  #permissionGroupsWatchGeneration = 0;
  #permissionGroupsWatchTimer?: ReturnType<typeof setTimeout>;
  #permissionGroupsCatalog?: GroupPermissionCatalogs;
  #permissionGroupsCatalogSeed: GroupPermissionCatalogSeed = {};
  #permissionGroupsCatalogUnavailable = false;
  #permissionGroupsReadTail: Promise<void> = Promise.resolve();
  #serverSnapshotOperations = new ServerSnapshotOperationLedger();
  #clientListRequest?: Client;
  #settingsEndpoint = "";
  #serverSettingsRevision = 0;
  #serverPasswordPropertiesRevision = 0;
  #serverPropertiesRequest?: { client: Client; result: Promise<boolean> };
  #serverPropertiesError?: unknown;
  #serverPropertiesRevision = 0;
  #permissionWarned = false;
  #channelQueryDenied = false;
  #clientQueryRetryAt = 0;
  #clientPermissionRevision = 0;
  #serverInfoQueryDenied = false;
  #fallbackQueriesAt = 0;
  #channels = new Map<string, ChannelEntry>();
  #clients = new Map<number, ClientEntry>();
  #visibleClients = new Set<number>();
  #pendingClientPatches = new Map<number, PendingClientPatchBucket>();
  #clientStateRevision = 0;
  #clientReconcile?: {
    client: Client;
    promise: Promise<void>;
    retryRequested: boolean;
  };
  #serverInfoCache: ServerInfo | null = null;
  #subscribedAll = false;
  #subscribeAllInFlight: Promise<void> | null = null;
  #subscribeAllRetryRequested = false;
  #subscribeAllRetryTimer?: ReturnType<typeof setTimeout>;
  #subscribeAllRetryAttempt = 0;
  #pendingSelfMoves = new Set<PendingSelfMove>();
  #channelMoveGates = new Set<ChannelMoveGate>();
  #audioStateSync = Promise.resolve();
  #channelDownloadCancels = new Map<number, () => boolean>();
  #channelUploadPauses = new Map<number, ActiveChannelUpload>();
  #pausedChannelUploads = new Map<string, PausedChannelUpload>();
  #channelTransferBandwidth = new ChannelTransferBandwidth();
  #whisper: { route: number; clientUids: string[]; channelIds: string[]; group?: WhisperGroupTarget } | null = null;
  #whisperReceiveMode: WhisperReceiveMode = 0;
  #detachWhisperReceiver?: () => void;
  #voiceSequenceFrames = false;
  #voiceSequenceByStream = new Map<number, {
    lastRaw: number;
    maxExtended: number;
  }>();
  #voiceDataSequenceQueues = new Map<number, number[]>();
  #talkActivity?: TalkActivityTracker;
  #nativeTalk = new Map<number, { uid: string; mode: "voice" | "whisper" }>();
  #packetTalkSuppression = new Map<number, {
    uid: string;
    timer?: ReturnType<typeof setTimeout>;
  }>();

  constructor(
    transport: SessionTransport, serverAddress?: string, connectionQueue?: ConnectionQueue,
    publicGateway?: PublicGateway,
  ) {
    this.#transport = transport;
    this.#serverAddress = serverAddress?.trim() || undefined;
    this.#connectionQueue = connectionQueue;
    this.#publicGateway = publicGateway;
  }

  #debugConnect(stage: string): void {
    if (process.env["TSWEB_CONNECT_DEBUG"] === "1") {
      console.info(`[ts] session ${this.#debugId} connect: ${stage}`);
    }
  }

  #debugClientSync(stage: string, detail?: Record<string, unknown>): void {
    if (process.env["TSWEB_CLIENT_SYNC_DEBUG"] !== "1") return;
    const suffix = detail === undefined ? "" : ` ${JSON.stringify(detail)}`;
    console.info(`[ts] session ${this.#debugId} client-sync: ${stage}${suffix}`);
  }

  #waitForClientMoveEvent(client: Client, cid: string): PendingSelfMove {
    let resolve!: (error?: Error) => void;
    const promise = new Promise<Error | undefined>(settle => {
      resolve = settle;
    });
    const pending: PendingSelfMove = {
      client,
      cid,
      promise,
      resolve,
      settled: false,
    };
    this.#pendingSelfMoves.add(pending);
    pending.timer = setTimeout(() => {
      // Older bridges may acknowledge clientmove without forwarding the
      // notification. Keep their joined acknowledgement after a bounded grace.
      this.#settleClientMoveConfirmation(pending);
    }, SELF_MOVE_EVENT_CONFIRM_TIMEOUT_MS);
    return pending;
  }

  #settleClientMoveConfirmation(pending: PendingSelfMove, error?: Error): void {
    if (pending.settled) return;
    pending.settled = true;
    if (pending.timer !== undefined) clearTimeout(pending.timer);
    this.#pendingSelfMoves.delete(pending);
    pending.resolve(error);
  }

  #confirmClientMoveEvent(client: Client, cid: string): void {
    for (const pending of this.#pendingSelfMoves) {
      if (pending.client === client && pending.cid === cid) {
        this.#settleClientMoveConfirmation(pending);
      }
    }
  }

  #rejectPendingClientMoves(client: Client, message: string): void {
    const error = new Error(message);
    for (const pending of this.#pendingSelfMoves) {
      if (pending.client === client) this.#settleClientMoveConfirmation(pending, error);
    }
  }

  #trackChannelMove(client: Client, requestId: number | undefined): ChannelMoveGate {
    let finish!: () => void;
    const done = new Promise<void>(resolve => {
      finish = resolve;
    });
    const gate = { client, requestId, done, finish };
    this.#channelMoveGates.add(gate);
    return gate;
  }

  #clearChannelMoveGate(gate: ChannelMoveGate): void {
    this.#channelMoveGates.delete(gate);
    gate.finish();
  }

  #releaseChannelMoveGates(client: Client): void {
    for (const gate of this.#channelMoveGates) {
      if (gate.client === client) this.#clearChannelMoveGate(gate);
    }
  }

  async #waitForChannelMoveGate(client: Client): Promise<void> {
    while (client === this.#client) {
      const gates = [...this.#channelMoveGates].filter(gate => gate.client === client);
      if (gates.length === 0) return;
      await Promise.all(gates.map(gate => gate.done));
    }
  }

  #markClientStateChanged(stage: string): void {
    this.#clientStateRevision += 1;
    this.#debugClientSync("client state changed", {
      stage,
      revision: this.#clientStateRevision,
    });
  }

  send(msg: ServerMessage): void {
    if (this.#closed) return;
    this.#transport.sendJson(msg);
  }

  sendSpeakerOpus(
    clid: number,
    codec: number,
    opus: Uint8Array,
    sequence?: number,
    stream: SpeakerOpusStream = SPEAKER_OPUS_STREAM_VOICE,
  ): void {
    if (this.#closed) return;
    if (
      this.#voiceSequenceFrames &&
      sequence !== undefined &&
      Number.isSafeInteger(sequence) &&
      sequence >= 0 &&
      sequence <= 0xffff_ffff
    ) {
      const frame = Buffer.allocUnsafe(9 + opus.length);
      frame[0] = SPEAKER_OPUS_SEQUENCE_FRAME;
      frame.writeUInt16BE(clid & 0xffff, 1);
      frame[3] = stream;
      frame[4] = codec & 0xff;
      frame.writeUInt32BE(sequence, 5);
      Buffer.from(opus).copy(frame, 9);
      this.#transport.sendBinary(frame);
      return;
    }
    const frame = Buffer.allocUnsafe(4 + opus.length);
    frame[0] = SPEAKER_OPUS_FRAME;
    frame.writeUInt16BE(clid & 0xffff, 1);
    frame[3] = codec & 0xff;
    Buffer.from(opus).copy(frame, 4);
    this.#transport.sendBinary(frame);
  }

  sendSpeakerEndSequence(
    clid: number,
    codec: number,
    endSequence: number,
    stream: SpeakerOpusStream = SPEAKER_OPUS_STREAM_VOICE,
  ): void {
    if (
      this.#closed ||
      !this.#voiceSequenceFrames ||
      (codec !== 4 && codec !== 5) ||
      (stream !== SPEAKER_OPUS_STREAM_VOICE &&
        stream !== SPEAKER_OPUS_STREAM_WHISPER) ||
      !Number.isSafeInteger(endSequence) ||
      endSequence < 0 ||
      endSequence > 0xffff_ffff
    ) {
      return;
    }
    const frame = Buffer.allocUnsafe(9);
    frame[0] = SPEAKER_OPUS_END_SEQUENCE_FRAME;
    frame.writeUInt16BE(clid & 0xffff, 1);
    frame[3] = stream;
    frame[4] = codec;
    frame.writeUInt32BE(endSequence, 5);
    this.#transport.sendBinary(frame);
  }

  #prunePendingClientPatches(now: number): void {
    for (const [clientId, bucket] of this.#pendingClientPatches) {
      if (bucket.expiresAt <= now) this.#pendingClientPatches.delete(clientId);
    }
  }

  #queuePendingClientPatch(
    clientId: number,
    uid: string | undefined,
    patch: PendingClientPatch,
  ): void {
    if (!Number.isSafeInteger(clientId) || clientId <= 0 || clientId > 65_535) return;
    const normalizedUid = typeof uid === "string" && uid.length > 0 && uid.length <= 128
      ? uid
      : undefined;
    if (
      patch.kind === "update" &&
      patch.update.uid !== undefined &&
      normalizedUid !== patch.update.uid
    ) {
      return;
    }
    const now = Date.now();
    this.#prunePendingClientPatches(now);
    let bucket = this.#pendingClientPatches.get(clientId);
    if (bucket?.uid && normalizedUid && bucket.uid !== normalizedUid) {
      this.#pendingClientPatches.delete(clientId);
      return;
    }
    bucket ??= {
      uid: normalizedUid,
      expiresAt: now + PENDING_CLIENT_PATCH_TTL_MS,
      patches: [],
    };
    bucket.uid ??= normalizedUid;
    if (bucket.patches.length >= MAX_PENDING_CLIENT_PATCHES_PER_CLIENT) return;

    let total = 0;
    for (const queued of this.#pendingClientPatches.values()) total += queued.patches.length;
    if (total >= MAX_PENDING_CLIENT_PATCHES) return;

    bucket.patches.push(patch);
    this.#pendingClientPatches.set(clientId, bucket);
  }

  #takePendingClientPatches(clientId: number, uid: string): PendingClientPatch[] {
    this.#prunePendingClientPatches(Date.now());
    const bucket = this.#pendingClientPatches.get(clientId);
    if (!bucket) return [];
    this.#pendingClientPatches.delete(clientId);
    if (bucket.uid && bucket.uid !== uid) return [];
    return bucket.patches;
  }

  #drainPendingClientPatches(
    entry: ClientEntry,
  ): { entry: ClientEntry; messages: ServerMessage[] } {
    const messages: ServerMessage[] = [];
    let updated = entry;
    for (const patch of this.#takePendingClientPatches(entry.id, entry.uid)) {
      // An enter-view metadata patch can be queued before a move and drained
      // by the move's snapshot. Keep the newer channel on both outgoing events.
      if (patch.kind === "update" && patch.update.cid !== undefined && entry.cid !== "0") {
        patch.update.cid = entry.cid;
      }
      const applied = this.#applyClientPatch(updated, patch);
      updated = applied.entry;
      messages.push(applied.message);
    }
    if (messages.length > 0) this.#markClientStateChanged("pending patch applied");
    return { entry: updated, messages };
  }

  #applyClientPatch(
    entry: ClientEntry,
    patch: PendingClientPatch,
  ): { entry: ClientEntry; message: ServerMessage } {
    if (patch.kind === "update") {
      const updated = mergeClientEntry(entry, patch.update);
      return {
        entry: updated,
        message: {
          type: "clientUpdated",
          client: updated,
          invoker: patch.invoker,
        },
      };
    }

    const groups = new Set(entry.serverGroups ?? []);
    if (patch.groupKind === "server") {
      if (patch.added) groups.add(patch.groupId);
      else groups.delete(patch.groupId);
    }
    const updated: ClientEntry = patch.groupKind === "server"
      ? { ...entry, serverGroups: [...groups] }
      : {
          ...entry,
          channelGroupId: patch.added ? patch.groupId : undefined,
          channelGroupInheritedChannelId: patch.added ? patch.inheritedChannelId : undefined,
        };
    return {
      entry: updated,
      message: {
        type: "clientGroupChanged",
        kind: patch.groupKind,
        clientId: patch.clientId,
        groupId: patch.groupId,
        added: patch.added,
        invoker: patch.invoker,
        client: updated,
      },
    };
  }

  #matchesClientUid(currentUid: string, incomingUid: string | undefined): boolean {
    return incomingUid === undefined || incomingUid === currentUid;
  }

  async handleMessage(msg: ClientMessage): Promise<void> {
    try {
      switch (msg.type) {
        case "connect":
          await this.#connect(msg);
          break;
        case "disconnect":
          await this.disconnect();
          this.#transport.close();
          break;
        case "refresh":
          await this.#refresh();
          break;
        case "serverInfo":
          await this.#serverInfo(msg.refresh === true);
          break;
        case "serverWelcome":
          await this.#manageWelcome(msg);
          break;
        case "serverSettings":
          await this.#manageServerSettings(msg);
          break;
        case "join":
          await this.#join(msg);
          break;
        case "setNickname":
          await this.#setNickname(msg);
          break;
        case "identityStatus":
          this.#identityStatus(msg);
          break;
        case "identityCreate":
          this.#identityCreate(msg);
          break;
        case "identityInspect":
          this.#identityInspect(msg);
          break;
        case "improveIdentity":
          await this.#improveIdentity(msg);
          break;
        case "cancelIdentityImprove":
          this.#cancelIdentityImprove(msg);
          break;
        case "chat":
        case "poke":
          await this.#memberMessage(msg);
          break;
        case "itemDetails":
          await this.#itemDetails(msg);
          break;
        case "readChannelFiles":
        case "prepareChannelDownload":
        case "prepareChannelUpload":
        case "createChannelFolder":
        case "moveChannelFile":
        case "deleteChannelFile":
          await this.#channelFiles(msg);
          break;
        case "itemAction":
          await this.#itemAction(msg);
          break;
        case "clientPermissions":
        case "clientPermissionEdit":
          await this.#enqueuePermissionCommand(() => this.#memberDiagnostic(msg));
          break;
        case "connectionInfo":
          await this.#memberDiagnostic(msg);
          break;
        case "serverConnectionInfo":
          await this.#serverConnectionInfo(msg);
          break;
        case "channelPermissions":
        case "channelPermissionEdit":
          await this.#enqueuePermissionCommand(() => this.#channelPermission(msg));
          break;
        case "serverIcons":
        case "prepareServerIcon":
        case "prepareServerIconUpload":
          await this.#serverIconRequest(msg);
          break;
        case "prepareClientAvatarUpload":
        case "deleteClientAvatar":
          await this.#clientAvatar(msg);
          break;
        case "serverIconManagement":
        case "assignServerIcon":
        case "deleteServerIcon":
          await this.#manageServerIcon(msg);
          break;
        case "serverBans":
          await this.#manageBans(msg);
          break;
        case "serverClientList":
          await this.#manageClientList(msg);
          break;
        case "serverTempPasswords":
          await this.#manageTemporaryPasswords(msg);
          break;
        case "privilegeKey":
          await this.#usePrivilegeKey(msg);
          break;
        case "privilegeKeys":
          await this.#managePrivilegeKeys(msg);
          break;
        case "serverMenuCapabilities":
          await this.#readServerMenuCapabilities(msg);
          break;
        case "serverSnapshot/capabilities":
        case "serverSnapshot/create":
        case "serverSnapshot/apply":
        case "serverSnapshot/cancel":
        case "serverSnapshot/revert":
          await this.#manageServerSnapshot(msg);
          break;
        case "serverPermissionGroups":
          await this.#readServerPermissionGroups(msg);
          break;
        case "serverPermissionGroupAction":
          await this.#serverPermissionGroupAction(msg);
          break;
        case "serverPermissionMembers":
          await this.#serverPermissionMembers(msg);
          break;
        case "watchPermissionGroups":
          this.#setPermissionGroupsWatch(msg.active);
          break;
        case "serverPermissions":
          await this.#readServerPermissions(msg);
          break;
        case "serverPermissionEdit":
          await this.#editServerPermission(msg);
          break;
        case "treeDrop":
          await this.#treeDrop(msg);
          break;
        case "whisperGroups":
          await this.#whisperGroups(msg);
          break;
        case "setWhisperReceiveMode":
          this.#setWhisperReceiveMode(msg);
          break;
        case "setWhisperTargets":
          this.#setWhisperTargets(msg);
          break;
        case "cancelChannelDownload":
          this.#cancelChannelDownload(msg.requestId);
          break;
        case "pauseChannelUpload":
          this.#pauseChannelUpload(msg.requestId);
          break;
        case "discardPausedChannelUpload":
          this.#discardPausedChannelUpload(msg.uploadId);
          break;
        case "setChannelTransferLimits":
          this.#setChannelTransferLimits(msg);
          break;
        case "audioState":
          await this.#queueAudioState(msg, msg.requestId);
          break;
        case "setAway":
          await this.#queueAwayState(msg);
          break;
        case "micState":
          await this.#queueAudioState({ client_input_muted: msg.muted });
          break;
        default:
          break;
      }
    } catch (err) {
      const message = (err as Error).message;
      if (msg.type === "join") {
        const serverError = err instanceof ServerError ? err : null;
        this.send({
          type: "joinFailed", cid: msg.cid, requestId: msg.requestId, message,
          passwordRequired: serverError?.id === "781",
          ...(serverError ? { code: Number(serverError.id) } : {}),
        });
      } else if (msg.type === "setNickname") {
        this.send({
          type: "setNicknameResult",
          requestId: msg.requestId,
          error: message,
          ...(err instanceof ServerError ? { code: Number(err.id) } : {}),
        });
      } else if (msg.type === "connect") {
        if (err instanceof ConnectionInitError) {
          this.send({
            type: "connectFailed",
            message: err.serverMessage,
            code: err.code,
            ...(err.extraMessage ? { extraMessage: err.extraMessage } : {}),
            category: err.category,
            retryable: err.retryable,
            passwordRequired: err.passwordRequired,
            serverRejected: err.serverRejected,
            address: msg.addr,
            ...(err.ban ? { ban: err.ban } : {}),
          });
        } else {
          const timedOut = /timed out|timeout/i.test(message);
          this.send({
            type: "connectFailed",
            message,
            category: timedOut ? "timeout-transport" : "initialization",
            retryable: !(err instanceof InvalidVoiceAddress),
            passwordRequired: false,
            serverRejected: false,
            address: msg.addr,
          });
        }
      } else {
        this.send({ type: "error", message });
      }
    }
  }

  handleMicOpus(opus: Uint8Array, codec = LEGACY_OPUS_CODEC): void {
    if (!this.#client) return;
    this.#pruneWhisperTargets();
    if (this.#whisper || (codec !== 4 && codec !== 5) ||
        opus.length === 1 || opus.length > 4_000) return;
    try {
      this.#client.sendVoice(opus, codec);
    } catch {
      // Ignore packets racing with a closed TeamSpeak socket.
    }
  }

  #identityForRequest(): Identity {
    if (this.#identityStr) {
      try {
        return identityFromString(this.#identityStr);
      } catch {
        // A malformed cached value must not prevent identity recovery.
      }
    }
    const identity = generateIdentity(IDENTITY_LEVEL);
    this.#identityStr = identity.toString();
    return identity;
  }

  #identityStatus(msg: Extract<ClientMessage, { type: "identityStatus" }>): void {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const operation = this.#identityUpgrade;
    const identity = operation?.identity ?? this.#identityForRequest();
    try {
      const currentLevel = identity.securityLevel();
      const serialized = identity.toString();
      if (!operation || this.#identityUpgrade === operation) this.#identityStr = serialized;
      this.send({
        type: "identityStatusResult",
        requestId: msg.requestId,
        currentLevel,
        uid: getUidFromPublicKey(identity.publicKeyBase64()),
        identity: serialized,
      });
    } catch (error) {
      this.send({
        type: "identityStatusResult",
        requestId: msg.requestId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  #identityCreate(msg: Extract<ClientMessage, { type: "identityCreate" }>): void {
    if (!Number.isSafeInteger(msg.requestId)) return;
    try {
      const identity = generateIdentity(IDENTITY_LEVEL);
      this.send({
        type: "identityCreateResult",
        requestId: msg.requestId,
        identity: identity.toString(),
        uid: getUidFromPublicKey(identity.publicKeyBase64()),
        level: identity.securityLevel(),
      });
    } catch {
      this.send({
        type: "identityCreateResult",
        requestId: msg.requestId,
        error: "Unable to create identity",
      });
    }
  }

  #identityInspect(msg: Extract<ClientMessage, { type: "identityInspect" }>): void {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const maximumIdentities = 128;
    const maximumIdentityBytes = 64 * 1024;
    if (
      !Array.isArray(msg.identities) ||
      msg.identities.length > maximumIdentities ||
      !msg.identities.every(identity =>
        typeof identity === "string" &&
        identity.length > 0 &&
        Buffer.byteLength(identity, "utf8") <= maximumIdentityBytes
      )
    ) {
      this.send({
        type: "identityInspectResult",
        requestId: msg.requestId,
        error: "Invalid identity inspection request",
      });
      return;
    }
    try {
      const identities = msg.identities.map(serialized => {
        const identity = identityFromString(serialized);
        return {
          identity: identity.toString(),
          uid: getUidFromPublicKey(identity.publicKeyBase64()),
          level: identity.securityLevel(),
        };
      });
      this.send({
        type: "identityInspectResult",
        requestId: msg.requestId,
        identities,
      });
    } catch {
      this.send({
        type: "identityInspectResult",
        requestId: msg.requestId,
        error: "Unable to inspect identity",
      });
    }
  }

  async #improveIdentity(msg: Extract<ClientMessage, { type: "improveIdentity" }>): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    if (this.#identityUpgrade) {
      this.send({
        type: "identityImproveResult",
        requestId: msg.requestId,
        targetLevel: msg.targetLevel,
        error: "An identity security level upgrade is already in progress",
      });
      return;
    }

    let identity: Identity;
    let currentLevel: number;
    try {
      identity = this.#identityForRequest();
      currentLevel = identity.securityLevel();
    } catch (error) {
      this.send({
        type: "identityImproveResult",
        requestId: msg.requestId,
        targetLevel: msg.targetLevel,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    const targetLevel = msg.targetLevel === currentLevel
      ? currentLevel + 1
      : msg.targetLevel;
    if (
      !Number.isSafeInteger(targetLevel) ||
      targetLevel < currentLevel ||
      targetLevel > MAX_IDENTITY_SECURITY_LEVEL
    ) {
      this.send({
        type: "identityImproveResult",
        requestId: msg.requestId,
        targetLevel,
        level: currentLevel,
        identity: identity.toString(),
        error: `Identity security level must be between ${currentLevel} and ${MAX_IDENTITY_SECURITY_LEVEL}`,
      });
      return;
    }

    this.#identityStr = identity.toString();
    const operation: ActiveIdentityUpgrade = {
      requestId: msg.requestId,
      targetLevel,
      identity,
      controller: new AbortController(),
      lastLevel: currentLevel,
    };
    this.#identityUpgrade = operation;
    this.send({
      type: "identityImproveProgress",
      requestId: operation.requestId,
      level: currentLevel,
      targetLevel: operation.targetLevel,
    });
    operation.timer = setInterval(() => {
      if (this.#identityUpgrade !== operation) return;
      let level: number;
      try {
        level = operation.identity.securityLevel();
      } catch {
        return;
      }
      this.#identityStr = operation.identity.toString();
      if (level === operation.lastLevel) return;
      operation.lastLevel = level;
      this.send({
        type: "identityImproveProgress",
        requestId: operation.requestId,
        level,
        targetLevel: operation.targetLevel,
      });
    }, IDENTITY_PROGRESS_INTERVAL_MS);
    operation.timer.unref();

    try {
      await identity.upgradeToLevel(operation.targetLevel, operation.controller.signal);
      if (this.#identityUpgrade !== operation) return;
      const level = identity.securityLevel();
      this.#identityStr = identity.toString();
      this.#finishIdentityUpgrade(operation);
      this.send({
        type: "identityImproveResult",
        requestId: operation.requestId,
        targetLevel: operation.targetLevel,
        level,
        identity: this.#identityStr,
      });
    } catch (error) {
      // Cancellation and close intentionally detach the operation before its
      // asynchronous rejection is observed, so a late result cannot leak into
      // a replacement request.
      if (this.#identityUpgrade !== operation) return;
      const level = identity.securityLevel();
      this.#identityStr = identity.toString();
      this.#finishIdentityUpgrade(operation);
      this.send({
        type: "identityImproveResult",
        requestId: operation.requestId,
        targetLevel: operation.targetLevel,
        level,
        identity: this.#identityStr,
        ...(operation.controller.signal.aborted
          ? { cancelled: true as const }
          : { error: error instanceof Error ? error.message : String(error) }),
      });
    }
  }

  #cancelIdentityImprove(msg: Extract<ClientMessage, { type: "cancelIdentityImprove" }>): void {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const operation = this.#identityUpgrade;
    if (!operation || operation.requestId !== msg.requestId) {
      this.send({
        type: "identityImproveResult",
        requestId: msg.requestId,
        error: "No matching identity security level upgrade is in progress",
      });
      return;
    }
    operation.controller.abort(new DOMException("Identity security level upgrade cancelled", "AbortError"));
    this.#identityStr = operation.identity.toString();
    const level = operation.identity.securityLevel();
    this.#finishIdentityUpgrade(operation);
    this.send({
      type: "identityImproveResult",
      requestId: operation.requestId,
      targetLevel: operation.targetLevel,
      level,
      identity: this.#identityStr,
      cancelled: true,
    });
  }

  #finishIdentityUpgrade(operation: ActiveIdentityUpgrade): boolean {
    if (this.#identityUpgrade !== operation) return false;
    if (operation.timer) clearInterval(operation.timer);
    operation.timer = undefined;
    this.#identityUpgrade = undefined;
    return true;
  }

  #abortIdentityUpgrade(): void {
    const operation = this.#identityUpgrade;
    if (!operation) return;
    operation.controller.abort(new DOMException("Identity security level upgrade superseded", "AbortError"));
    this.#identityStr = operation.identity.toString();
    this.#finishIdentityUpgrade(operation);
  }

  async #whisperGroups(msg: Extract<ClientMessage, { type: "whisperGroups" }>): Promise<void> {
    const client = this.#client;
    if (!client || !Number.isSafeInteger(msg.requestId)) return;
    const reply = { type: "whisperGroupsResult" as const, requestId: msg.requestId };
    try {
      const groups = await readWhisperGroups(client);
      if (client === this.#client) this.send({ ...reply, groups });
    } catch (error) {
      if (client === this.#client) {
        this.send({ ...reply, error: error instanceof Error ? error.message : String(error) });
      }
    }
  }

  #setWhisperReceiveMode(
    msg: Extract<ClientMessage, { type: "setWhisperReceiveMode" }>,
  ): void {
    if (!Number.isSafeInteger(msg.requestId)) return;
    if (msg.mode !== 0 && msg.mode !== 1 && msg.mode !== 2 && msg.mode !== 3) {
      this.send({
        type: "setWhisperReceiveModeResult",
        requestId: msg.requestId,
        error: "Invalid whisper receive mode",
      });
      return;
    }
    const previousMode = this.#whisperReceiveMode;
    this.#whisperReceiveMode = msg.mode;
    if (previousMode !== msg.mode) {
      this.#talkActivity?.clearMode("whisper");
      this.#resetNativeTalkControl();
    }
    this.send({
      type: "setWhisperReceiveModeResult",
      requestId: msg.requestId,
      mode: msg.mode,
    });
  }

  #setWhisperTargets(msg: Extract<ClientMessage, { type: "setWhisperTargets" }>): void {
    if (!this.#client || !Number.isSafeInteger(msg.requestId)) return;
    const reply = { type: "setWhisperTargetsResult" as const, requestId: msg.requestId };
    const { route, clientUids, channelIds } = msg;
    let group: WhisperGroupTarget | undefined;
    try {
      group = msg.group === undefined ? undefined : validateWhisperGroupTarget(msg.group);
    } catch (error) {
      this.send({ ...reply, error: error instanceof Error ? error.message : String(error) });
      return;
    }
    if (!Number.isInteger(route) || route < 0 || route > 0xffffffff ||
        !Array.isArray(clientUids) || !Array.isArray(channelIds)) {
      this.send({ ...reply, error: "Invalid TeamSpeak whisper recipients" });
      return;
    }
    if (
      !clientUids.every(uid => typeof uid === "string" && /^[A-Za-z0-9+/=]{20,64}$/.test(uid)) ||
      !channelIds.every(id => typeof id === "string" && /^[1-9]\d{0,19}$/.test(id) && BigInt(id) <= 0xffffffffffffffffn)
    ) {
      this.send({ ...reply, error: "Invalid TeamSpeak whisper recipients" });
      return;
    }
    const uniqueClientUids = [...new Set(clientUids)];
    const uniqueChannelIds = [...new Set(channelIds)];
    const directTargetCount = uniqueClientUids.length + uniqueChannelIds.length;
    const hasDirectTargets = directTargetCount > 0;
    const hasGroupTarget = group !== undefined;
    if (
        uniqueClientUids.length > 32 ||
        uniqueChannelIds.length > 255 ||
        (route === 0 ? hasDirectTargets || hasGroupTarget : hasDirectTargets === hasGroupTarget)) {
      this.send({ ...reply, error: "Invalid TeamSpeak whisper recipients" });
      return;
    }
    this.#whisper = route ? {
      route,
      clientUids: uniqueClientUids,
      channelIds: uniqueChannelIds,
      group,
    } : null;
    this.send(reply);
  }

  handleWhisperOpus(route: number, opus: Uint8Array, codec = LEGACY_OPUS_CODEC): void {
    const client = this.#client;
    if (!client || !this.#whisper || this.#whisper.route !== route || (codec !== 4 && codec !== 5) ||
        opus.length === 1 || opus.length > 4_000) return;
    this.#pruneWhisperTargets();
    const whisper = this.#whisper;
    if (!whisper || whisper.route !== route) return;
    const recipientsByUid = new Map<string, ClientEntry[]>();
    for (const member of this.#clients.values()) {
      if (member.isSelf || member.type !== 0 || !member.uid) continue;
      const matches = recipientsByUid.get(member.uid);
      if (matches) matches.push(member);
      else recipientsByUid.set(member.uid, [member]);
    }
    const recipients = whisper.clientUids.flatMap(uid => recipientsByUid.get(uid) ?? []);
    const channels = whisper.channelIds.filter(id => this.#channels.has(id));
    if (!recipients.length && !channels.length && !whisper.group) return;
    const targetCount = recipients.length + channels.length + (whisper.group ? 1 : 0);
    try {
      sendWhisperVoice(client, opus, codec, channels.map(BigInt), recipients.map(member => member.id), whisper.group);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/would be \d+ bytes; TeamSpeak accepts at most 500/.test(message)) {
        this.#whisper = null;
        this.send({
          type: "whisperError",
          generation: this.#connectionGeneration,
          code: "packetTooLarge",
          error: message,
          targetCount,
        });
      }
    }
  }

  async #connect(msg: Extract<ClientMessage, { type: "connect" }>): Promise<void> {
    const nickname = typeof msg.nickname === "string" ? msg.nickname.trim() : "";
    if (!nickname) throw new Error("A nickname is required");
    if (nickname.length > 30) {
      throw new Error("A nickname can contain at most 30 characters");
    }
    this.#debugConnect("begin");
    if (this.#closed) return;
    const connectionGeneration = ++nextConnectionGeneration;
    this.#connectionGeneration = connectionGeneration;
    this.#abortIdentityUpgrade();
    this.#pendingConnect?.abort();
    const disconnecting = this.#client || this.#disconnecting ? this.disconnect() : null;
    const pending = new AbortController();
    this.#pendingConnect = pending;
    if (disconnecting) await disconnecting;
    if (pending.signal.aborted) return;
    this.#voiceSequenceFrames = msg.voiceSequenceFrames === true;
    this.#channelDownloadCancels.clear();
    this.#permissionWarned = false;
    this.#channelQueryDenied = false;
    this.#clientQueryRetryAt = 0;
    this.#serverInfoQueryDenied = false;
    this.#fallbackQueriesAt = 0;
    this.#channels.clear();
    this.#clients.clear();
    this.#visibleClients.clear();
    this.#pendingClientPatches.clear();
    this.#resetNativeTalkControl();
    this.#clientStateRevision = 0;
    this.#serverInfoCache = null;
    this.#neededPermissions = undefined;
    this.#privilegeKeyPromptClient = undefined;
    this.#permissionGroupsCatalog = undefined;
    this.#permissionGroupsCatalogSeed = {};
    if (process.env["TSWEB_GROUP_WATCH_DEBUG"] === "1") {
      console.info("[ts] permission group catalog reset: connect");
    }
    this.#serverSettingsRevision = 0;
    this.#serverPasswordPropertiesRevision = 0;
    this.#resetSubscribeAllState();

    let identity;
    if (msg.identity) {
      try {
        identity = identityFromString(msg.identity);
      } catch {
        console.warn("[ts] cached browser identity is invalid; generating a replacement");
        identity = generateIdentity(IDENTITY_LEVEL);
      }
    } else if (this.#identityStr) {
      try {
        identity = identityFromString(this.#identityStr);
      } catch {
        identity = generateIdentity(IDENTITY_LEVEL);
      }
    } else {
      identity = generateIdentity(IDENTITY_LEVEL);
    }
    this.#identityStr = identity.toString();

    // Resolve hostnames to an IPv4 address up-front. A hostname with both A
    // and AAAA records can make the library's `udp4` socket re-resolve to IPv6
    // during sends, which fails with ENETUNREACH on hosts without IPv6 routing.
    const address = this.#serverAddress ?? msg.addr;
    this.#debugConnect("resolve-address");
    const { addr, useQueue } = await resolveVoiceTarget(address, this.#publicGateway);
    if (pending.signal.aborted) return;
    if (useQueue && this.#connectionQueue) {
      await this.#connectionQueue.wait(pending.signal, position => {
        this.send({ type: "connectionQueue", position });
      });
    }
    if (pending.signal.aborted) return;
    this.#pendingConnect = undefined;
    this.#debugConnect("address-resolved");
    this.#voicePort = Number(/:(\d+)$/.exec(addr)?.[1] ?? 9987);
    this.#settingsEndpoint = addr.replace(/:\d+$/, "").toLowerCase() + ":" + this.#voicePort;
    const whisperScope = connectionEndpointScope(addr);
    const whisperScopeLegacy = connectionEndpointScope(address);

    const client = new Client(identity, addr, nickname, {
      serverPassword: typeof msg.serverPassword === "string" ? msg.serverPassword : "",
      defaultChannel: typeof msg.defaultChannel === "string" ? msg.defaultChannel : "",
      defaultChannelPassword: typeof msg.defaultChannelPassword === "string"
        ? msg.defaultChannelPassword : "",
      logger: {
        debug() {},
        info() {},
        warn: (m, ...a) => console.warn("[ts]", m, ...a),
        error: (m, ...a) => console.error("[ts]", m, ...a),
      },
    });
    this.#debugConnect("client-created");
    client.on("connected", () => {
      if (this.#client !== client) return;
      this.#debugConnect("sdk-connected");
      this.#fallbackQueriesAt = Date.now() + 2_000;
      this.send({
        type: "connected",
        memberMessageResults: true,
        generation: connectionGeneration,
        whisperScope,
        whisperScopeLegacy,
        clid: client.clientID(),
        cid: client.channelID().toString(),
        nickname,
        uid: getUidFromPublicKey(identity.publicKeyBase64()),
        identity: this.#identityStr ?? identity.toString(),
      });
      // The welcome sequence may still be streaming; refresh shortly after.
      setTimeout(() => void this.#refresh(), 400);
      setTimeout(() => void this.#refresh(), 1500);
      setTimeout(() => {
        void this.#refreshGroupNames(client).then(succeeded => {
          if (succeeded || this.#client !== client) return;
          setTimeout(() => void this.#refreshGroupNames(client), 2_500);
        });
      }, 500);
      setTimeout(() => {
        void (async () => {
          await this.#refresh();
          await this.#serverInfo();
        })();
      }, 2500);
    });

    let initializationComplete = false;
    client.on("disconnected", (err) => {
      if (this.#client !== client) return;
      if (!initializationComplete) {
        this.#debugConnect("sdk-disconnected during initialization");
        return;
      }
      this.#debugConnect(`sdk-disconnected: ${err?.message ?? "clean"}`);
      this.#releaseChannelMoveGates(client);
      this.#rejectPendingClientMoves(client, "TeamSpeak disconnected before the channel move completed");
      this.send({
        type: "disconnected",
        reason: err?.message,
        errorCode: 1793,
        reconnect: true,
      });
      this.#transport.close();
    });

    client.on("kicked", (reason) => {
      if (this.#client !== client) return;
      this.#debugConnect(`sdk-kicked: ${reason}`);
      const metadata = leaveMetadata.get(client.clientID());
      leaveMetadata.delete(client.clientID());
      this.#releaseChannelMoveGates(client);
      this.#rejectPendingClientMoves(client, "TeamSpeak kicked the client before the channel move completed");
      this.send({
        type: "disconnected",
        kind: "kicked",
        reason: `kicked: ${reason}`,
        reasonID: metadata?.reasonID ?? 5,
        reconnect: false,
        block: metadata?.invoker ? {
          invoker: metadata.invoker.nickname === undefined ? undefined : tsUnescape(metadata.invoker.nickname),
          duration: metadata.duration,
        } : undefined,
      });
      this.#transport.close();
    });

    client.on("clientEnter", (info) => {
      if (this.#client !== client) return;
      const rawEntry = this.#toClientEntry(info, client.clientID(), true);
      if (this.#talkActivity?.isActive(rawEntry.id)) this.#talkActivity.clear(rawEntry.id);
      this.#resetNativeTalkControl(rawEntry.id);
      const captured = this.#clients.get(rawEntry.id);
      const previous = captured?.uid === rawEntry.uid ? captured : undefined;
      let entry = mergeClientEntry(previous, {
        ...rawEntry,
        cid: rawEntry.cid === "0" && previous?.cid ? previous.cid : rawEntry.cid,
      });
      const pending = this.#drainPendingClientPatches(entry);
      entry = pending.entry;
      this.#clients.set(entry.id, entry);
      this.#pruneWhisperTargets();
      this.#visibleClients.add(entry.id);
      this.#markClientStateChanged("client enter");
      this.send({ type: "clientEnter", client: entry });
      for (const message of pending.messages) this.send(message);
      this.#sendClientSnapshot();
      if (entry.isSelf) void this.#subscribeAllChannels(client);
    });

    let ownBan: { invoker?: string; duration?: number; permanent?: boolean; isAntiflood?: boolean } | undefined;
    const leaveMetadata = new Map<number, {
      targetID?: number;
      reasonID?: number;
      duration?: number;
      invoker?: { id?: number; nickname?: string; uid?: string };
    }>();
    const moveMetadata = new Map<number, {
      oldCid?: string;
      cid: string;
      invokerID?: number;
      invokerName?: string;
      invokerUID?: string;
      reasonID?: number;
      reasonMsg?: string;
    }>();
    client.on("clientLeave", (evt) => {
      if (this.#client !== client) return;
      this.#talkActivity?.clear(evt.id);
      this.#resetNativeTalkControl(evt.id);
      const metadata = leaveMetadata.get(evt.id);
      leaveMetadata.delete(evt.id);
      const departed = this.#clients.get(evt.id);
      // The SDK emits "kicked" for 4 and 5 only. A ban (6) also ends our voice session.
      if (evt.id === client.clientID() && evt.reasonID === 6) {
        this.send({
          type: "disconnected",
          kind: "banned",
          reason: tsUnescape(evt.reasonMsg),
          reasonID: evt.reasonID,
          reconnect: false,
          ban: ownBan,
        });
        this.#transport.close();
        return;
      }

      // TS3 uses reason 0 for a real disconnect. Subscription-boundary
      // transitions use reasons 1 and 2 and are resolved by clientlist.
      const transition = evt.reasonID === 1 || evt.reasonID === 2;
      this.#debugClientSync("client leave", {
        clid: evt.id,
        cid: departed?.cid,
        reasonID: evt.reasonID,
        transition,
      });
      if (transition) {
        // A subscription boundary can produce only left-view while the client
        // is still online. Keep the rich cached entry until an authoritative
        // clientlist read confirms that it is absent.
        this.#markClientStateChanged("client transition leave");
        void this.#reconcileClientSnapshot(client);
        return;
      }

      this.#markClientStateChanged("client permanent leave");
      this.#visibleClients.delete(evt.id);
      this.#pendingClientPatches.delete(evt.id);
      applyClientLeave(this.#clients, evt.id, evt.reasonID);
      this.#pruneWhisperTargets();
      this.send({
        type: "clientLeave",
        id: evt.id,
        reasonID: evt.reasonID,
        reasonMsg: tsUnescape(evt.reasonMsg),
        client: departed,
        channel: departed ? this.#channels.get(departed.cid) : undefined,
        targetID: evt.targetID ?? metadata?.targetID,
        duration: metadata?.duration,
        invoker: metadata?.invoker,
      });
      this.#sendClientSnapshot(departed?.type === 0);
      void this.#reconcileClientSnapshot(client);
    });

    client.on("clientMoved", (evt) => {
      if (this.#client !== client) return;
      this.#talkActivity?.clear(evt.id);
      this.#resetNativeTalkControl(evt.id);
      const existing = this.#clients.get(evt.id);
      const metadata = moveMetadata.get(evt.id);
      moveMetadata.delete(evt.id);
      const targetCid = evt.targetChannelID.toString();
      const updated = existing ? { ...existing, cid: targetCid } : undefined;
      if (updated) this.#clients.set(evt.id, updated);
      this.#markClientStateChanged("client moved");
      if (!existing) void this.#reconcileClientSnapshot(client);
      this.send({
        type: "clientMoved",
        id: evt.id,
        cid: targetCid,
        client: updated,
        oldChannel: existing ? this.#channels.get(existing.cid) : undefined,
        channel: this.#channels.get(targetCid),
        oldCid: metadata?.oldCid ?? existing?.cid,
        invokerID: metadata?.invokerID ?? evt.invokerID,
        invokerName: metadata?.invokerName ?? tsUnescape(evt.invokerName),
        invokerUID: metadata?.invokerUID ?? evt.invokerUID,
        reasonID: metadata?.reasonID ?? evt.reasonID,
        reasonMsg: metadata?.reasonMsg === undefined ? undefined : tsUnescape(metadata.reasonMsg),
      });
      this.#sendClientSnapshot();
      this.#confirmClientMoveEvent(client, targetCid);
    });

    client.on("textMessage", (m) => {
      if (this.#client !== client) return;
      const targetID = m.targetID.toString();
      this.send({
        type: "textMessage",
        msg: {
          invokerID: m.invokerID,
          invokerName: tsUnescape(m.invokerName),
          invokerUID: m.invokerUID,
          targetMode: m.targetMode,
          targetID: m.targetMode === 2 && targetID === "0" ? this.#ownChannel(client) : targetID,
          message: m.message,
        },
      });
    });

    client.on("poked", (p) => {
      if (this.#client !== client) return;
      this.send({
        type: "poked",
        invokerID: p.invokerID,
        invokerUID: p.invokerUID,
        invokerName: p.invokerName,
        message: p.message,
      });
    });

    client.on("voiceData", (data) => {
      if (this.#client !== client) return;
      this.#handleVoiceData(
        data.clientId,
        data.codec,
        data.data,
        this.#takeVoiceDataSequence(data.clientId),
      );
    });

    this.#client = client;
    this.#fileTransferHost = isIP(addr) ? addr : addr.replace(/^\[([^\]]+)\]:\d+$/, "$1").replace(
      /^(?!.*:.*:)([^:]+):\d+$/, "$1",
    );
    // Client.connect() replaces the transport handler before it starts the
    // handshake. Install packet wrappers after that reset, but before awaiting
    // the connection, so the first telemetry requests are seen.
    //
    // Do not advertise the TS6 version string alone. TS3 validates it against
    // the client build signature, and a mismatched pair stalls after
    // initivexpand2 without delivering initserver. The UI presents TS6
    // metadata independently; the voice handshake must retain the SDK identity.
    this.#debugConnect("transport-connect");
    const connecting = client.connect();
    let packetCount = 0;
    const originalOnPacket = client.handler.onPacket;
    client.handler.onPacket = packet => {
      if (process.env["TSWEB_CONNECT_DEBUG"] === "1") {
        packetCount++;
        if (packetCount <= 20) {
          this.#debugConnect(
            `packet ${packetCount} type=${packet.typeFlagged & 0x0f} bytes=${packet.data.length}`,
          );
        }
      }
      originalOnPacket?.(packet);

      const packetType = packet.typeFlagged & 0x0f;
      if (packetType !== 2 && packetType !== 3) return;
      const talkEvents = parseTalkStatusPacket(packet.data);
      if (talkEvents.length === 0) return;
      // The SDK emits clientEnter while handling the preceding enter-view
      // command. Defer UID resolution until its notification handlers have
      // finished so a talk event can never invent an unresolved client.
      setImmediate(() => {
        if (
          this.#client !== client ||
          this.#connectionGeneration !== connectionGeneration
        ) {
          return;
        }
        for (const event of talkEvents) {
          const member = this.#clients.get(event.clid);
          if (!member || !member.uid) continue;
          this.#handleNativeTalk(event, member, connectionGeneration);
        }
      });
    };
    const neededPermissions = attachNeededPermissions(client, (name, row) => {
      if (process.env["TSWEB_PERMISSION_DEBUG"] !== "1") return;
      if (name === "notifyclientneededpermissions") {
        console.log(
          `[ts] permission values event=${name} ` +
          `counts=${JSON.stringify(neededPermissions.state.counts())} ` +
          `row=${JSON.stringify(row).slice(0, 600)}`,
        );
      } else if (name === "notifypermissionlist") {
        console.log(
          `[ts] permission catalog event=${name} ` +
          `row=${JSON.stringify(row).slice(0, 600)}`,
        );
      }
    });
    this.#neededPermissions = neededPermissions;
    this.#whisperReceiveMode = normalizeWhisperReceiveMode(msg.whisperReceiveMode, 0);
    const connectionInfoReporter = attachConnectionInfoReporter(client, {
      onReport: process.env["TSWEB_CONNECTION_INFO_DEBUG"] === "1"
        ? fieldCount => console.log(`[ts] connection info report fields=${fieldCount}`)
        : undefined,
      onCommandError: process.env["TSWEB_CONNECTION_INFO_DEBUG"] === "1"
        ? diagnostic => {
          const serverError = diagnostic.serverErrorId === undefined
            ? ""
            : ` serverErrorId=${diagnostic.serverErrorId}`;
          console.warn(
            `[ts] connection info report failed: name=${diagnostic.name}${serverError}`,
          );
        }
        : undefined,
    });
    await connecting;
    this.#debugConnect("transport-connected");
    connectionInfoReporter.markConnected();
    attachFileTransferInit(client);
    this.#detachWhisperReceiver?.();
    // Some TS3 servers never send notifytalkstatuschange. Derive talking and
    // received-whisper state from incoming voice packets, using the same 600 ms
    // end timeout as the browser when an explicit end marker is lost.
    const talkActivity = new TalkActivityTracker(change => {
      if (
        this.#client !== client ||
        this.#connectionGeneration !== connectionGeneration ||
        this.#talkActivity !== talkActivity
      ) {
        return;
      }
      if (change.mode === null) this.#nativeTalk.delete(change.clientId);
      this.#sendTalkActivity(change, connectionGeneration);
    });
    this.#talkActivity = talkActivity;
    this.#detachWhisperReceiver = attachWhisperReceiver(
      client,
      (clientId, codec, data, rawSequence) => {
        if (
          this.#client !== client ||
          this.#connectionGeneration !== connectionGeneration ||
          this.#talkActivity !== talkActivity
        ) {
          return;
        }
        if (!shouldReceiveWhisper(this.#whisperReceiveMode)) {
          talkActivity.end(clientId, "whisper");
          return;
        }
        const sequence = this.#extendVoiceSequence(
          clientId,
          rawSequence,
          SPEAKER_OPUS_STREAM_WHISPER,
        );
        if (data.length <= 1) {
          this.sendSpeakerEndSequence(
            clientId,
            codec,
            sequence,
            SPEAKER_OPUS_STREAM_WHISPER,
          );
          talkActivity.end(clientId, "whisper");
          return;
        }
        if (codec !== 4 && codec !== 5) return;
        this.#observeTalkFrame(talkActivity, clientId, "whisper");
        this.sendSpeakerOpus(
          clientId,
          codec,
          data,
          sequence,
          SPEAKER_OPUS_STREAM_WHISPER,
        );
      },
      packet => {
        if (packet.kind !== "voice") return;
        if (
          this.#client !== client ||
          this.#connectionGeneration !== connectionGeneration ||
          this.#talkActivity !== talkActivity
        ) {
          return;
        }
        const remote = packet.clientId !== client.clientID();
        if (packet.opus.length > 0 && remote) {
          // The installed SDK emits voiceData for every non-empty remote payload,
          // including one-byte terminators, so keep those sequence numbers paired.
          this.#queueVoiceSequence(packet.clientId, packet.sequence);
        }
        if (packet.codec !== 4 && packet.codec !== 5) return;
        if (packet.opus.length <= 1) {
          if (remote) {
            const sequence = this.#extendVoiceSequence(
              packet.clientId,
              packet.sequence,
              SPEAKER_OPUS_STREAM_VOICE,
            );
            this.sendSpeakerEndSequence(packet.clientId, packet.codec, sequence);
          }
          talkActivity.end(packet.clientId, "voice");
          return;
        }
        this.#observeTalkFrame(talkActivity, packet.clientId, "voice");
      },
    );
    attachWelcomeCapture(client, {
      onChannels: (channels) => {
        if (this.#client !== client) return;
        for (const channel of channels) {
          const id = channel.id.toString();
          const entry = {
            ...this.#channels.get(id),
            id,
            parentID: channel.parentID.toString(),
            name: channel.name,
          };
          if (entry.id !== "0" && entry.name) this.#channels.set(entry.id, entry);
        }
        this.#sendChannelSnapshot();
      },
      onServerInfo: (info) => {
        if (this.#client !== client) return;
        rememberServerVersion(client, info.version);
        // The SDK's server-info callback omits properties that arrive in the
        // initial welcome notification, including the query-client count.
        // Retain those authoritative values instead of replacing the snapshot.
        this.#serverInfoCache = { ...this.#serverInfoCache, ...info, voicePort: this.#voicePort };
        this.send({ type: "serverInfo", info: this.#serverInfoCache });
      },
      onServerUpdated: update => {
        if (this.#client !== client) return;
        const defaultGroupKeys = [
          "defaultServerGroup",
          "defaultChannelGroup",
          "defaultChannelAdminGroup",
        ] as const;
        if (defaultGroupKeys.some(key =>
          update[key] !== undefined &&
          String(update[key]) !== String(this.#serverInfoCache?.[key] ?? ""))) {
          this.#notifyPermissionGroupsChanged("defaults");
        }
        if (update.welcomeMessage !== undefined) this.#serverPropertiesRevision++;
        if (update.passwordRequired !== undefined) this.#serverPasswordPropertiesRevision++;
        this.#mergeServerInfo(update);
      },
      onServerEdited: invoker => {
        if (this.#client !== client) return;
        this.#serverSettingsRevision++;
        this.send({
          type: "serverEdited",
          invoker: invoker && {
            id: invoker.id,
            nickname: invoker.nickname === undefined ? undefined : tsUnescape(invoker.nickname),
            uid: invoker.uid,
          },
        });
        if (client.status === 2) void this.#refreshServerProperties(client);
      },
      onClientEnter: (captured) => {
        if (this.#client !== client) return;
        const existing = this.#clients.get(captured.id);
        if (existing && existing.uid !== captured.uid) this.#talkActivity?.clear(captured.id);
        this.#resetNativeTalkControl(captured.id);
        const entry = mergeClientEntry(existing?.uid === captured.uid ? existing : undefined, captured);
        this.#clients.set(captured.id, {
          ...entry,
          isSelf: captured.id === client.clientID(),
          talking: false,
        });
        this.#pruneWhisperTargets();
        this.#markClientStateChanged("captured client enter");
      },
      onClientMoved: (id, cid, metadata) => {
        if (this.#client !== client) return;
        if (id === client.clientID()) neededPermissions.refresh();
        const existing = this.#clients.get(id);
        if (!existing) return;
        moveMetadata.set(id, {
          oldCid: existing.cid,
          cid,
          invokerID: metadata?.invokerID,
          invokerName: metadata?.invokerName === undefined ? undefined : tsUnescape(metadata.invokerName),
          invokerUID: metadata?.invokerUID,
          reasonID: metadata?.reasonID,
          reasonMsg: metadata?.reasonMsg,
        });
      },
      onClientLeaveMetadata: (id, metadata) => {
        if (this.#client !== client) return;
        leaveMetadata.set(id, metadata);
      },
      onClientBanned: (id, detail) => {
        if (this.#client === client && id === client.clientID()) ownBan = detail;
      },
      onChannelUpdate: (update, detailChanged, orderChanged, invoker, eventType) => {
        if (this.#client !== client) return;
        const previous = this.#channels.get(update.id);
        const name = update.name ?? previous?.name;
        if (update.id === "0" || !name) return;
        const channel = { ...previous, ...update, name, parentID: update.parentID ?? previous?.parentID ?? "0" };
        if (orderChanged && (previous?.parentID !== channel.parentID || previous?.order !== channel.order)) {
          this.#updateSiblingOrder(previous, channel);
        }
        this.#channels.set(channel.id, channel);
        this.send({
          type: "channelUpdated",
          channel,
          eventType,
          detailChanged: detailChanged || undefined,
          orderChanged: orderChanged || undefined,
          invoker: normalizeInvoker(invoker),
        });
        if (eventType === "created") {
          void this.#subscribeAllChannels(client, true);
        }
      },
      onChannelRemove: (cid, invoker) => {
        if (this.#client !== client) return;
        const removed = this.#channels.get(cid);
        this.#updateSiblingOrder(removed);
        if (this.#channels.delete(cid)) {
          this.send({
            type: "channelRemoved",
            cid,
            channel: removed,
            invoker: normalizeInvoker(invoker),
          });
        }
        this.#pruneWhisperTargets();
      },
      onClientUpdate: (update, invoker) => {
        if (this.#client !== client) return;
        const normalizedInvoker = normalizeInvoker(invoker);
        const previous = this.#clients.get(update.id);
        if (!previous || !this.#visibleClients.has(update.id)) {
          this.#queuePendingClientPatch(update.id, update.uid, {
            kind: "update",
            update,
            invoker: normalizedInvoker,
          });
          this.#markClientStateChanged("queued client update");
          return;
        }
        if (!this.#matchesClientUid(previous.uid, update.uid)) return;
        const { entry, message } = this.#applyClientPatch(previous, {
          kind: "update",
          update,
          invoker: normalizedInvoker,
        });
        this.#clients.set(entry.id, entry);
        this.#markClientStateChanged("client update");
        this.send(message);
      },
      onClientGroupChanged: (kind, clientId, groupId, added, invoker, inheritedChannelId) => {
        if (this.#client !== client) return;
        const previous = this.#clients.get(clientId);
        // A move also announces the same channel group with a new inheritance
        // origin. The move handler already refreshes our effective permissions.
        const sameChannelGroup = kind === "channel" && added && previous?.channelGroupId === groupId;
        if (clientId === client.clientID() && !sameChannelGroup) {
          this.#clientPermissionRevision++;
          this.#clientQueryRetryAt = 0;
          neededPermissions.refresh();
          void this.#subscribeAllChannels(client, true);
        }
        const normalizedInvoker = normalizeInvoker(invoker);
        if (!previous || !this.#visibleClients.has(clientId)) {
          this.#queuePendingClientPatch(clientId, undefined, {
            kind: "group",
            groupKind: kind,
            clientId,
            groupId,
            added,
            invoker: normalizedInvoker,
            inheritedChannelId,
          });
          this.#markClientStateChanged("queued client group change");
          return;
        }
        const { entry, message } = this.#applyClientPatch(previous, {
          kind: "group",
          groupKind: kind,
          clientId,
          groupId,
          added,
          invoker: normalizedInvoker,
          inheritedChannelId,
        });
        this.#clients.set(clientId, entry);
        this.#markClientStateChanged("client group change");
        this.send(message);
      },
    });
    this.#debugConnect("welcome-capture-attached");
    const initAbort = new AbortController();
    const initTimeout = setTimeout(() => {
      initAbort.abort(new DOMException(
        "TeamSpeak connection initialization timed out",
        "TimeoutError",
      ));
    }, CONNECT_INIT_TIMEOUT_MS);
    const detachInitError = attachConnectionInitErrorObserver(
      client,
      error => initAbort.abort(error),
    );
    try {
      this.#debugConnect("waiting-for-welcome");
      await client.waitConnected(initAbort.signal);
      initializationComplete = true;
      this.#debugConnect("welcome-complete");
      void neededPermissions.initialize().then(ready => {
        if (process.env["TSWEB_PERMISSION_DEBUG"] === "1") {
          console.log(`[ts] permission cache ready=${ready ? 1 : 0}`);
        }
        return this.#maybePromptForFirstJoinPrivilegeKey(client, neededPermissions);
      });
    } catch (error) {
      this.#debugConnect(`welcome-failed: ${(error as Error).message}`);
      if (this.#client === client) this.#client = null;
      await client.disconnect().catch(() => {});
      if (error instanceof ConnectionInitError) throw error;
      if ((error as { name?: string }).name === "TimeoutError") {
        throw new Error("TeamSpeak connection initialization timed out");
      }
      throw error;
    } finally {
      clearTimeout(initTimeout);
      detachInitError();
    }

  }

  async #refreshGroupNames(client: Client): Promise<boolean> {
    if (this.#client !== client) return false;
    try {
      const groups = await readWhisperGroups(client);
      if (this.#client !== client) return false;
      this.send({
        type: "groupNames",
        server: Object.fromEntries(groups.server.map(group => [group.id, group.name])),
        channel: Object.fromEntries(groups.channel.map(group => [group.id, group.name])),
        serverDetails: groups.server,
        channelDetails: groups.channel,
      });
      return true;
    } catch {
      // Group names are display metadata. The server remains authoritative and
      // event rows fall back to the numeric id when this read is unavailable.
      return false;
    }
  }

  #extendVoiceSequence(
    clientId: number,
    rawSequence: number,
    stream: SpeakerOpusStream = SPEAKER_OPUS_STREAM_VOICE,
  ): number {
    const raw = rawSequence & 0xffff;
    const streamKey = clientId * 2 + stream;
    const state = this.#voiceSequenceByStream.get(streamKey);
    if (!state) {
      this.#voiceSequenceByStream.set(streamKey, {
        lastRaw: raw,
        maxExtended: raw,
      });
      return raw;
    }

    let high = Math.floor(state.maxExtended / 0x1_0000);
    if (raw < state.lastRaw && state.lastRaw - raw > 0x8000) {
      high += 1;
    } else if (
      raw > state.lastRaw &&
      raw >= 0xf000 &&
      state.lastRaw <= 0x1000 &&
      high > 0
    ) {
      high -= 1;
    }
    const extended = high * 0x1_0000 + raw;
    if (extended < state.maxExtended) return extended;
    state.lastRaw = raw;
    state.maxExtended = extended;
    return extended;
  }

  #queueVoiceSequence(clientId: number, rawSequence: number): void {
    const sequence = this.#extendVoiceSequence(
      clientId,
      rawSequence,
      SPEAKER_OPUS_STREAM_VOICE,
    );
    const queue = this.#voiceDataSequenceQueues.get(clientId);
    if (queue) queue.push(sequence);
    else this.#voiceDataSequenceQueues.set(clientId, [sequence]);
  }

  #takeVoiceDataSequence(clientId: number): number | undefined {
    const queue = this.#voiceDataSequenceQueues.get(clientId);
    if (!queue?.length) return undefined;
    const sequence = queue.shift();
    if (queue.length === 0) this.#voiceDataSequenceQueues.delete(clientId);
    return sequence;
  }

  #handleVoiceData(
    clientId: number,
    codec: number,
    data: Uint8Array,
    sequence?: number,
  ): void {
    // Only Opus voice (4) and Opus music (5) are supported.
    if (codec !== 4 && codec !== 5) return;
    // One-byte packets are TS voice-stream terminators/DTX markers, not Opus.
    if (data.length <= 1) return;
    this.sendSpeakerOpus(
      clientId,
      codec,
      data,
      sequence,
      SPEAKER_OPUS_STREAM_VOICE,
    );
  }

  #pruneWhisperTargets(): void {
    const whisper = this.#whisper;
    if (!whisper) return;
    const activeUids = new Set(
      [...this.#clients.values()]
        .filter(member => !member.isSelf && member.type === 0 && member.uid)
        .map(member => member.uid),
    );
    const activeChannels = new Set(this.#channels.keys());
    whisper.clientUids = whisper.clientUids.filter(uid => activeUids.has(uid));
    whisper.channelIds = whisper.channelIds.filter(id => activeChannels.has(id));
    if (!whisper.clientUids.length && !whisper.channelIds.length && !whisper.group) {
      this.#whisper = null;
    }
  }

  #clearPacketTalkSuppression(clientId: number): void {
    const suppression = this.#packetTalkSuppression.get(clientId);
    if (!suppression) return;
    if (suppression.timer !== undefined) clearTimeout(suppression.timer);
    this.#packetTalkSuppression.delete(clientId);
  }

  #resetNativeTalkControl(clientId?: number): void {
    if (clientId === undefined) {
      this.#nativeTalk.clear();
      this.#voiceSequenceByStream.clear();
      this.#voiceDataSequenceQueues.clear();
      for (const id of [...this.#packetTalkSuppression.keys()]) {
        this.#clearPacketTalkSuppression(id);
      }
      return;
    }
    this.#nativeTalk.delete(clientId);
    this.#voiceSequenceByStream.delete(clientId * 2 + SPEAKER_OPUS_STREAM_VOICE);
    this.#voiceSequenceByStream.delete(clientId * 2 + SPEAKER_OPUS_STREAM_WHISPER);
    this.#voiceDataSequenceQueues.delete(clientId);
    this.#clearPacketTalkSuppression(clientId);
  }

  #suppressPacketTalk(clientId: number, uid: string): void {
    this.#clearPacketTalkSuppression(clientId);
    const suppression: { uid: string; timer?: ReturnType<typeof setTimeout> } = { uid };
    const timer = setTimeout(() => {
      if (this.#packetTalkSuppression.get(clientId) === suppression) {
        this.#packetTalkSuppression.delete(clientId);
      }
    }, TALK_ACTIVITY_TIMEOUT_MS);
    timer.unref?.();
    suppression.timer = timer;
    this.#packetTalkSuppression.set(clientId, suppression);
  }

  #isPacketTalkSuppressed(clientId: number, uid: string): boolean {
    const suppression = this.#packetTalkSuppression.get(clientId);
    if (!suppression) return false;
    if (suppression.uid === uid) return true;
    this.#clearPacketTalkSuppression(clientId);
    return false;
  }

  #sendNativeTalk(
    member: ClientEntry,
    event: TalkStatusEvent,
    generation: number,
    isReceivedWhisper?: boolean,
  ): void {
    this.send({
      type: "clientTalking",
      clid: member.id,
      uid: member.uid,
      status: event.status,
      talking: event.talking,
      ...(isReceivedWhisper === undefined ? {} : { isReceivedWhisper }),
      generation,
    });
  }

  #handleNativeTalk(
    event: TalkStatusEvent,
    member: ClientEntry,
    generation: number,
  ): void {
    const receiveWhispers = shouldReceiveWhisper(this.#whisperReceiveMode);
    const isReceivedWhisper = event.isReceivedWhisper === undefined
      ? undefined
      : event.isReceivedWhisper && receiveWhispers;
    if (member.isSelf) {
      this.#sendNativeTalk(member, event, generation, isReceivedWhisper);
      return;
    }

    const tracker = this.#talkActivity;
    if (event.status === 1) {
      const mode = isReceivedWhisper === true ? "whisper" : "voice";
      this.#clearPacketTalkSuppression(member.id);
      this.#nativeTalk.set(member.id, { uid: member.uid, mode });
      if (tracker) tracker.frame(member.id, member.uid, mode);
      else this.#sendNativeTalk(member, event, generation, isReceivedWhisper);
      return;
    }
    if (event.status === 2) {
      this.#nativeTalk.delete(member.id);
      tracker?.forget(member.id);
      this.#sendNativeTalk(member, event, generation, isReceivedWhisper);
      return;
    }

    this.#nativeTalk.delete(member.id);
    this.#suppressPacketTalk(member.id, member.uid);
    if (tracker?.isActive(member.id)) tracker.end(member.id);
    else this.#sendNativeTalk(member, event, generation, isReceivedWhisper);
  }

  #observeTalkFrame(
    tracker: TalkActivityTracker,
    clientId: number,
    mode: "voice" | "whisper",
  ): void {
    const member = this.#clients.get(clientId);
    if (!member?.uid || member.isSelf) return;
    if (this.#isPacketTalkSuppressed(clientId, member.uid)) return;
    const native = this.#nativeTalk.get(clientId);
    if (native) {
      if (native.uid !== member.uid) {
        this.#nativeTalk.delete(clientId);
      } else if (native.mode !== mode) {
        return;
      }
    }
    tracker.frame(clientId, member.uid, mode);
  }

  #sendTalkActivity(change: TalkActivityChange, generation: number): void {
    const member = this.#clients.get(change.clientId);
    if (!member?.uid || member.isSelf || member.uid !== change.uid) return;
    if (change.mode === null) {
      this.send({
        type: "clientTalking",
        clid: change.clientId,
        uid: member.uid,
        status: 0,
        talking: false,
        generation,
      });
      return;
    }
    const isReceivedWhisper = change.mode === "whisper";
    this.send({
      type: "clientTalking",
      clid: change.clientId,
      uid: member.uid,
      status: 1,
      talking: true,
      isReceivedWhisper,
      generation,
    });
    if (isReceivedWhisper) {
      this.send({
        type: "whisperReceived",
        clid: change.clientId,
        uid: member.uid,
        generation,
      });
    }
  }

  #clearSubscribeAllRetry(): void {
    if (this.#subscribeAllRetryTimer === undefined) return;
    clearTimeout(this.#subscribeAllRetryTimer);
    this.#subscribeAllRetryTimer = undefined;
  }

  #resetSubscribeAllState(): void {
    this.#clearSubscribeAllRetry();
    this.#subscribedAll = false;
    this.#subscribeAllInFlight = null;
    this.#subscribeAllRetryRequested = false;
    this.#subscribeAllRetryAttempt = 0;
  }

  #scheduleSubscribeAllRetry(client: Client): void {
    this.#clearSubscribeAllRetry();
    const delayMs = Math.min(
      SUBSCRIBE_ALL_FLOOD_RETRY_MAX_MS,
      SUBSCRIBE_ALL_FLOOD_RETRY_BASE_MS * 2 ** Math.min(this.#subscribeAllRetryAttempt, 2),
    );
    this.#subscribeAllRetryAttempt++;
    this.#subscribeAllRetryRequested = false;
    this.#subscribeAllRetryTimer = setTimeout(() => {
      this.#subscribeAllRetryTimer = undefined;
      if (this.#closed || this.#client !== client || client.status !== 2) return;
      this.#debugClientSync("subscribe retry", {
        clid: client.clientID(),
        cid: client.channelID().toString(),
        attempt: this.#subscribeAllRetryAttempt,
      });
      void this.#subscribeAllChannels(client, true);
    }, delayMs);
    this.#debugClientSync("subscribe retry scheduled", {
      clid: client.clientID(),
      cid: client.channelID().toString(),
      delayMs,
    });
  }

  async #subscribeAllChannels(client: Client, force = false): Promise<void> {
    if (this.#client !== client) return;
    if (this.#subscribeAllRetryTimer !== undefined) return;
    if (this.#subscribeAllInFlight) {
      if (force) this.#subscribeAllRetryRequested = true;
      this.#debugClientSync("subscribe coalesced", {
        clid: client.clientID(),
        cid: client.channelID().toString(),
        force,
        inFlight: true,
      });
      await this.#subscribeAllInFlight;
      return;
    }
    if (this.#subscribedAll && !force) return;
    this.#debugClientSync("subscribe start", {
      clid: client.clientID(),
      cid: client.channelID().toString(),
      force,
      channels: this.#channels.size,
    });
    this.#subscribedAll = false;
    const attempt = (async () => {
      try {
        await client.execCommand("channelsubscribeall", 5_000);
        if (this.#client !== client) return;
        this.#subscribedAll = true;
        this.#subscribeAllRetryAttempt = 0;
        this.#clearSubscribeAllRetry();
        this.#debugClientSync("subscribe complete", {
          clid: client.clientID(),
          cid: client.channelID().toString(),
          force,
          channels: this.#channels.size,
        });
        if (this.#client === client) await this.#reconcileClientSnapshot(client);
      } catch (err) {
        if (this.#client !== client) return;
        this.#subscribedAll = false;
        const message = err instanceof Error ? err.message : String(err);
        const flood = isSubscribeAllFloodError(err);
        this.#debugClientSync("subscribe failed", {
          clid: client.clientID(),
          cid: client.channelID().toString(),
          force,
          flood,
          error: message,
        });
        if (flood) {
          // The first 524 is normally transient while TS3 drains its command
          // budget. Retry after that budget recovers instead of abandoning
          // channel subscriptions for the rest of the voice connection.
          if (this.#subscribeAllRetryAttempt > 0) {
            console.warn("[ts] unable to subscribe to all channels:", message);
          }
          this.#scheduleSubscribeAllRetry(client);
        } else {
          this.#subscribeAllRetryAttempt = 0;
          console.warn("[ts] unable to subscribe to all channels:", message);
        }
      }
    })();
    this.#subscribeAllInFlight = attempt;
    try {
      await attempt;
    } finally {
      if (this.#subscribeAllInFlight === attempt) this.#subscribeAllInFlight = null;
    }
    if (
      this.#client === client &&
      this.#subscribeAllRetryRequested &&
      this.#subscribeAllRetryTimer === undefined
    ) {
      this.#subscribeAllRetryRequested = false;
      await this.#subscribeAllChannels(client, true);
    }
  }

  async #refresh(): Promise<void> {
    if (!this.#client) return;

    if (this.#channels.size > 0) {
      this.#sendChannelSnapshot();
    } else if (!this.#channelQueryDenied && Date.now() >= this.#fallbackQueriesAt) {
      try {
        const rows = await this.#client.execCommandWithResponse("channellist", 5_000);
        for (const row of rows) {
          const channel = parseChannelProperties(row);
          if (channel.id !== undefined && channel.id !== "0" && channel.name) {
            this.#channels.set(channel.id, channel as ChannelEntry);
          }
        }
        this.#sendChannelSnapshot();
      } catch (err) {
        this.#channelQueryDenied = this.#isPermissionError(err);
        this.#handleQueryError("channel list", err);
      }
    }

    if (!this.#client) return;
    if (this.#clients.size > 0 || Date.now() < this.#clientQueryRetryAt) {
      this.#sendClientSnapshot();
    } else if (Date.now() >= this.#fallbackQueriesAt) {
      await this.#reconcileClientSnapshot(this.#client);
    }
  }

  async #maybePromptForFirstJoinPrivilegeKey(
    client: Client,
    neededPermissions: NeededPermissionConnection,
  ): Promise<void> {
    if (this.#client !== client || this.#closed || client.status !== 2) return;
    if (this.#privilegeKeyPromptClient === client) return;
    if (this.#serverInfoCache?.askForPrivilegeKey !== true) return;

    const snapshot = neededPermissions.snapshot([MODIFY_NAME_PERMISSION]);
    let modifyNamePower = snapshot
      ? snapshot.byName.get(MODIFY_NAME_PERMISSION) ?? 0
      : undefined;
    if (modifyNamePower === undefined) {
      try {
        const rows = await client.execCommandWithResponse(
          `permget permsid=${MODIFY_NAME_PERMISSION}`,
          3500,
        );
        const row = rows.find(entry =>
          (entry.permsid ?? MODIFY_NAME_PERMISSION) === MODIFY_NAME_PERMISSION);
        const parsed = Number(row?.permvalue ?? "0");
        if (Number.isFinite(parsed)) modifyNamePower = parsed;
      } catch {
        return;
      }
    }
    if (
      this.#client !== client ||
      this.#closed ||
      client.status !== 2 ||
      this.#serverInfoCache?.askForPrivilegeKey !== true ||
      (modifyNamePower ?? 0) > 0
    ) {
      return;
    }
    this.#privilegeKeyPromptClient = client;
    this.send({ type: "privilegeKeyPrompt" });
  }

  #reconcileClientSnapshot(client: Client): Promise<void> {
    if (Date.now() < this.#clientQueryRetryAt) return Promise.resolve();
    const current = this.#clientReconcile;
    if (current?.client === client) {
      current.retryRequested = true;
      this.#debugClientSync("reconcile coalesced", {
        clid: client.clientID(),
        cid: client.channelID().toString(),
        clients: this.#clients.size,
      });
      return current.promise;
    }

    const state = {
      client,
      promise: Promise.resolve(),
      retryRequested: false,
    };
    const operation = this.#drainClientReconcile(client, state);
    const tracked = operation.finally(() => {
      if (this.#clientReconcile === state) this.#clientReconcile = undefined;
    });
    state.promise = tracked;
    this.#clientReconcile = state;
    return tracked;
  }

  async #drainClientReconcile(
    client: Client,
    state: { retryRequested: boolean },
  ): Promise<void> {
    do {
      state.retryRequested = false;
      const revision = this.#clientStateRevision;
      await this.#readAuthoritativeClients(client, revision);
      if (this.#client === client && this.#clientStateRevision !== revision) {
        state.retryRequested = true;
      }
    } while (this.#client === client && state.retryRequested && Date.now() >= this.#clientQueryRetryAt);
  }

  async #readAuthoritativeClients(client: Client, revision: number): Promise<void> {
    const permissionRevision = this.#clientPermissionRevision;
    this.#debugClientSync("reconcile start", {
      clid: client.clientID(),
      cid: client.channelID().toString(),
      cached: this.#clients.size,
      revision,
    });
    try {
      const clients = await listClients(client);
      if (this.#client !== client) return;
      if (this.#clientStateRevision !== revision) {
        this.#debugClientSync("reconcile stale", {
          clid: client.clientID(),
          cid: client.channelID().toString(),
          startedRevision: revision,
          currentRevision: this.#clientStateRevision,
        });
        return;
      }

      const returned = new Set<number>();
      const entries: ClientEntry[] = [];
      for (const item of clients) {
        if (!Number.isSafeInteger(item.id) || item.id <= 0) continue;
        const entry = this.#toClientEntry(item, client.clientID(), false);
        const existing = this.#clients.get(entry.id);
        if (existing && existing.uid !== entry.uid) {
          this.#talkActivity?.clear(entry.id);
          this.#resetNativeTalkControl(entry.id);
        }
        const merged = mergeClientEntry(existing, {
          ...entry,
          talking: existing?.talking ?? entry.talking,
        });
        returned.add(merged.id);
        entries.push(merged);
        this.#clients.set(merged.id, merged);
      }

      if (entries.length > 0) {
        for (const id of [...this.#clients.keys()]) {
          if (returned.has(id)) continue;
          this.#talkActivity?.clear(id);
          this.#resetNativeTalkControl(id);
          this.#clients.delete(id);
          this.#visibleClients.delete(id);
          this.#pendingClientPatches.delete(id);
        }
      }
      this.#pruneWhisperTargets();
      this.#clientQueryRetryAt = 0;
      this.#sendClientSnapshot();
      this.#debugClientSync("reconcile complete", {
        clid: client.clientID(),
        cid: client.channelID().toString(),
        revision,
        count: entries.length,
        retainedEmpty: entries.length === 0,
        clients: entries.map(entry => ({
          clid: entry.id,
          cid: entry.cid,
        })),
      });
    } catch (err) {
      if (this.#client !== client) return;
      // Local notifications still deliver visible members. A new grant or a later
      // event after the cooldown can resume authoritative reads.
      if (permissionRevision === this.#clientPermissionRevision && this.#isPermissionError(err)) {
        this.#clientQueryRetryAt = Date.now() + CLIENT_LIST_DENIED_RETRY_MS;
      }
      this.#debugClientSync("reconcile failed", {
        clid: client.clientID(),
        cid: client.channelID().toString(),
        error: err instanceof Error ? err.message : String(err),
      });
      // Local enter/move/leave notifications remain the fallback when this
      // client cannot query the server-wide client list.
    }
  }

  async #serverInfo(refresh = false): Promise<void> {
    const client = this.#client;
    if (!client) return;
    if (this.#serverInfoCache) {
      this.send({ type: "serverInfo", info: this.#serverInfoCache });
      if (!refresh && this.#serverInfoCache.welcomeMessage === undefined && client.status === 2) {
        await this.#refreshServerProperties(client);
        return;
      }
      if (!refresh) return;
    }
    if (this.#serverInfoQueryDenied && !refresh) return;
    if (Date.now() < this.#fallbackQueriesAt) return;

    try {
      const rows = await client.execCommandWithResponse("serverinfo", 5_000);
      if (this.#client !== client) return;
      const info = {
        ...(this.#serverInfoCache ?? {}),
        ...toServerInfo(rows[0] ?? {}, this.#serverInfoCache?.uid),
        voicePort: this.#voicePort,
      };
      this.#serverInfoCache = info;
      this.#serverInfoQueryDenied = false;
      this.send({ type: "serverInfo", info });
    } catch (err) {
      if (this.#client !== client) return;
      if (!this.#serverInfoCache || !this.#isPermissionError(err)) {
        this.#serverInfoQueryDenied = this.#isPermissionError(err);
      }
      this.#handleQueryError("server info", err);
    }
  }

  #mergeServerInfo(update: Partial<ServerInfo>): void {
    if (!this.#serverInfoCache) return;
    if (!Object.entries(update).some(([key, value]) => this.#serverInfoCache?.[key as keyof ServerInfo] !== value)) return;
    this.#serverInfoCache = { ...this.#serverInfoCache, ...update };
    this.send({ type: "serverInfo", info: this.#serverInfoCache });
  }

  #refreshServerProperties(client: Client): Promise<boolean> {
    if (this.#serverPropertiesRequest?.client === client) return this.#serverPropertiesRequest.result;
    const revision = this.#serverPropertiesRevision;
    const result = client.execCommand("servergetvariables", 5000).then(
      () => {
        this.#serverPropertiesError = undefined;
        return this.#client === client && this.#serverPropertiesRevision !== revision;
      },
      error => {
        this.#serverPropertiesError = error;
        return false;
      },
    ).then(available => {
      if (this.#client === client) this.#mergeServerInfo({ propertiesAvailable: available });
      return available;
    });
    const request = { client, result };
    this.#serverPropertiesRequest = request;
    void result.finally(() => {
      if (this.#serverPropertiesRequest === request) this.#serverPropertiesRequest = undefined;
    });
    return result;
  }

  async #refreshServerPropertiesAfterSettingsChange(client: Client): Promise<boolean> {
    const inFlight = this.#serverPropertiesRequest;
    if (inFlight?.client === client) {
      await inFlight.result.catch(() => false);
    }
    return this.#refreshServerProperties(client);
  }

  async #manageWelcome(msg: Extract<ClientMessage, { type: "serverWelcome" }>): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    if (!client || !active()) return;
    const reply = { type: "serverWelcomeResult", requestId: msg.requestId } as const;
    const mutating = msg.action === "save";
    const release = mutating ? acquireServerSettingsMutation(this.#settingsEndpoint) : undefined;
    if (mutating && !release) {
      this.send({ ...reply, error: "busy" });
      return;
    }
    try {
      if (msg.action === "capabilities") {
        const editable = await mayEditWelcome(client);
        if (active()) this.send({ ...reply, editable });
        return;
      }
      if (msg.action === "read") {
        const updated = await this.#refreshServerProperties(client);
        if (active()) {
          this.send(updated && this.#serverInfoCache?.welcomeMessage !== undefined
            ? { ...reply, value: this.#serverInfoCache.welcomeMessage } : { ...reply, error: "unavailable" });
        }
        return;
      }
      if (msg.action !== "save") return;
      const readCurrent = async () => {
        const available = await this.#refreshServerProperties(client);
        if (!available && this.#serverPropertiesError instanceof ServerError) throw this.#serverPropertiesError;
        return available ? this.#serverInfoCache?.welcomeMessage : undefined;
      };
      const result = await writeWelcome(client, msg.value, msg.expected, readCurrent, active);
      if (!active()) return;
      if (result.value !== undefined && this.#serverInfoCache?.welcomeMessage === msg.expected) {
        this.#mergeServerInfo({ welcomeMessage: result.value });
      }
      this.send({ ...reply, ...result });
      if (result.outcomeUnknown) void this.#refreshServerProperties(client);
    } catch (error) {
      if (active()) {
        const serverError = error instanceof ServerError ? error : undefined;
        this.send({
          ...reply,
          error: "unavailable",
          ...(serverError && Number.isFinite(Number(serverError.id)) ? { code: Number(serverError.id) } : {}),
          ...(serverError?.serverMessage.trim() ? { message: serverError.serverMessage.trim() } : {}),
        });
      }
    } finally {
      release?.();
    }
  }

  async #manageServerSettings(msg: Extract<ClientMessage, { type: "serverSettings" }>): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId) || !["read", "save"].includes(msg.action)) return;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    if (!client || !active()) return;
    const reply = { type: "serverSettingsResult", requestId: msg.requestId } as const;
    const mutating = msg.action === "save";
    const release = mutating ? acquireServerSettingsMutation(this.#settingsEndpoint) : undefined;
    if (mutating && !release) {
      this.send({ ...reply, error: "busy" });
      return;
    }
    const current = async () => {
      const passwordRevision = this.#serverPasswordPropertiesRevision;
      const available = await this.#refreshServerProperties(client);
      if (!available && this.#serverPropertiesError instanceof ServerError) throw this.#serverPropertiesError;
      if (!active() || !this.#serverInfoCache) return undefined;
      const freshPassword = this.#serverPasswordPropertiesRevision !== passwordRevision;
      if (!available && !freshPassword) return undefined;
      return {
        ...(available ? this.#serverInfoCache : {}),
        passwordRequired: freshPassword ? this.#serverInfoCache.passwordRequired : undefined,
        passwordRevision: this.#serverSettingsRevision,
      };
    };
    try {
      if (msg.action === "read") {
        const info = await current();
        const details = info && active() ? await readEditableServerSettings(client, info) : undefined;
        if (active()) this.send(details ? { ...reply, ...details } : { ...reply, error: "unavailable" });
        return;
      }
      const result = await writeServerSettings(client, msg.changes, msg.expected, current, active, msg.passwordChange);
      if (!active()) return;
      const editedDefaults = (["defaultServerGroup", "defaultChannelGroup", "defaultChannelAdminGroup"] as const)
        .filter(key => result.fields?.[key] !== undefined);
      if (result.fields && (msg.passwordChange || editedDefaults.length)) {
        const observed = msg.passwordChange || editedDefaults.length
          ? await (async () => {
            const refreshed = await this.#refreshServerPropertiesAfterSettingsChange(client);
            if (!refreshed || !this.#serverInfoCache) return undefined;
            return { ...this.#serverInfoCache, passwordRevision: this.#serverSettingsRevision };
          })()
          : await current();
        if (!active()) return;
        if ((msg.passwordChange && observed?.passwordRequired !== Boolean(msg.passwordChange.value)) ||
            editedDefaults.some(key => observed?.[key] !== result.fields?.[key])) {
          this.send({ ...reply, error: "unavailable", outcomeUnknown: true });
          return;
        }
      }
      if (result.fields && this.#serverInfoCache) {
        const confirmed = Object.fromEntries(Object.entries(result.fields)
          .filter(([key]) => this.#serverInfoCache?.[key as keyof typeof result.fields] === msg.expected[key as keyof typeof result.fields]));
        this.#mergeServerInfo(confirmed);
      }
      this.send({ ...reply, ...result });
      if (result.outcomeUnknown || (result.fields && !msg.passwordChange && !editedDefaults.length)) void this.#refreshServerProperties(client);
    } catch (error) {
      if (active()) {
        const serverError = error instanceof ServerError ? error : undefined;
        this.send({
          ...reply,
          error: "unavailable",
          ...(serverError && Number.isFinite(Number(serverError.id)) ? { code: Number(serverError.id) } : {}),
          ...(serverError?.serverMessage.trim() ? { message: serverError.serverMessage.trim() } : {}),
        });
      }
    } finally {
      release?.();
    }
  }

  #handleQueryError(operation: string, err: unknown): void {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[ts] ${operation} query failed:`, message);
    if (this.#permissionWarned || !this.#isPermissionError(err)) return;

    this.#permissionWarned = true;
    console.warn("[ts] using the standard welcome-sequence data instead of privileged list queries");
  }

  #isPermissionError(err: unknown): boolean {
    return (err instanceof ServerError && err.id === "2568") ||
      (err instanceof Error ? err.message : String(err)).includes("insufficient client permissions");
  }

  #updateSiblingOrder(previous?: ChannelEntry, next?: ChannelEntry): void {
    // TS3 identifies each sibling by its predecessor. A move changes both neighbouring links.
    for (const sibling of this.#channels.values()) {
      if (sibling.id === (next ?? previous)?.id) continue;
      let order = sibling.order;
      if (previous && sibling.parentID === previous.parentID && order === previous.id) order = previous.order;
      if (next && sibling.parentID === next.parentID && order === next.order) order = next.id;
      if (order === sibling.order || order === undefined) continue;
      const channel = { ...sibling, order };
      this.#channels.set(channel.id, channel);
      this.send({ type: "channelUpdated", channel });
    }
  }

  #sendChannelSnapshot(): void {
    this.send({ type: "channels", channels: [...this.#channels.values()] });
  }

  #sendClientSnapshot(voiceClientLeft = false): void {
    const pendingMessages: ServerMessage[] = [];
    for (const [clientId, cached] of this.#clients) {
      const pending = this.#drainPendingClientPatches(cached);
      if (pending.entry !== cached) this.#clients.set(clientId, pending.entry);
      this.#visibleClients.add(clientId);
      pendingMessages.push(...pending.messages);
    }
    const clients = [...this.#clients.values()];
    this.send({ type: "clients", clients });
    for (const message of pendingMessages) this.send(message);
    // Subscribed channels may expose only part of the server. Visible speakers
    // are a lower bound. Only a confirmed disconnect reduces the cached total.
    const info = this.#serverInfoCache;
    if (info) {
      const visible = clients.filter(member => member.type === 0).length;
      const minimum = visible + (info.queryClientsOnline ?? 0);
      const clientsOnline = Math.max(minimum, info.clientsOnline - Number(voiceClientLeft));
      if (clientsOnline !== info.clientsOnline) this.#mergeServerInfo({ clientsOnline });
    }
  }

  #ownChannel(client: Client): string {
    const cid = this.#clients.get(client.clientID())?.cid;
    return cid && cid !== "0" ? cid : client.channelID().toString();
  }

  #workspaceEntry(target: WorkspaceTarget) {
    if (target?.kind === "server" && target.id === "0") {
      return { channel: undefined, member: undefined };
    }
    if (target?.kind === "channel" && typeof target.id === "string" && /^[1-9]\d{0,19}$/.test(target.id)) {
      return { channel: this.#channels.get(target.id), member: undefined };
    }
    if (target?.kind === "member" && Number.isSafeInteger(target.id) && target.id > 0 && target.id <= 65535) {
      const found = this.#clients.get(target.id);
      const member = found && (target.uid === undefined || found.uid === target.uid) ? found : undefined;
      return { channel: member ? this.#channels.get(member.cid) : undefined, member };
    }
    return { channel: undefined, member: undefined };
  }

  async #restoreSelfCommanderTarget(
    client: Client,
    msg: Extract<ClientMessage, { type: "itemAction" }>,
  ): Promise<void> {
    if (
      msg.action !== "toggleChannelCommander" ||
      msg.target.kind !== "member" ||
      msg.target.id !== client.clientID() ||
      typeof msg.target.uid !== "string" ||
      msg.target.uid.length === 0 ||
      this.#clients.has(msg.target.id)
    ) {
      return;
    }

    const targetId = msg.target.id;
    const targetUid = msg.target.uid;
    try {
      const [row] = await client.execCommandWithResponse(
        buildCommand("clientinfo", { clid: String(targetId) }),
        4000,
      );
      if (this.#client !== client || !row) return;
      const parsed = parseClientProperties(row);
      if (parsed.id !== client.clientID() || parsed.uid !== targetUid) return;
      this.#clients.set(targetId, mergeClientEntry(undefined, {
        ...parsed,
        id: targetId,
        cid: parsed.cid ?? client.channelID().toString(),
        uid: targetUid,
        isSelf: true,
        talking: false,
      }));
    } catch {
      // The normal visibility check below remains the final authority.
    }
  }

  async #workspaceData(client: Client, target: WorkspaceTarget) {
    let { channel, member } = this.#workspaceEntry(target);
    let detailAvailable = false;
    if ((target?.kind === "channel" && channel) || (target?.kind === "member" && member)) {
      try {
        const isChannel = target.kind === "channel";
        const [row] = await client.execCommandWithResponse(
          buildCommand(isChannel ? "channelinfo" : "clientinfo", { [isChannel ? "cid" : "clid"]: String(target.id) }), 4000,
        );
        const current = this.#workspaceEntry(target);
        if (isChannel && current.channel && row) {
          channel = { ...current.channel, ...parseChannelProperties(row), id: current.channel.id };
          for (const [key, property] of [
            ["channel_needed_modify_power", "neededModifyPower"], ["channel_needed_delete_power", "neededDeletePower"],
          ] as const) {
            const threshold = row[key];
            if (threshold !== undefined && /^-?\d+$/.test(threshold)) channel[property] = Number(threshold);
          }
          this.#channels.set(channel.id, channel);
          detailAvailable = true;
        } else if (current.member && current.member.uid === member?.uid && row) {
          const properties = parseClientProperties(row);
          // Do not undo a move or a replacement request delivered while
          // clientinfo was in flight, even if its reply still has the old data.
          if (current.member.cid !== member.cid) delete properties.cid;
          if (current.member.talkRequest !== member.talkRequest) {
            delete properties.talkRequest;
            delete properties.talkRequestMsg;
            delete properties.isTalker;
          }
          member = mergeClientEntry(current.member, {
            ...properties,
            id: current.member.id,
            isSelf: current.member.isSelf,
          });
          this.#clients.set(member.id, member);
          channel = current.channel;
          detailAvailable = true;
        }
      } catch {
        // TS3 can withhold properties from the current connection; use only its visible snapshot in that case.
      }
    }
    return { channel, member, detailAvailable };
  }

  async #serverConnectionInfo(
    msg: Extract<ClientMessage, { type: "serverConnectionInfo" }>,
  ): Promise<void> {
    const client = this.#client;
    if (!client || !Number.isSafeInteger(msg.requestId)) return;
    try {
      const member = this.#clients.get(client.clientID());
      if (!member || member.type !== 0) {
        throw new Error("The TeamSpeak connection is no longer available");
      }
      const info = await readServerConnectionInfo(client, {
        id: member.id,
        uid: member.uid,
        nickname: member.nickname,
        type: member.type,
        platform: member.platform ?? REFERENCE_CLIENT_PLATFORM,
        version: member.version ?? REFERENCE_CLIENT_VERSION,
        dbId: member.dbId,
        self: true,
      }, {
        serverAddress: this.#fileTransferHost,
        serverPort: this.#voicePort,
      });
      if (client === this.#client) {
        this.send({ type: "serverConnectionInfoResult", requestId: msg.requestId, info });
      }
    } catch (error) {
      if (client === this.#client) {
        this.send({
          type: "serverConnectionInfoResult",
          requestId: msg.requestId,
          error: error instanceof Error ? error.message : "Connection information unavailable",
        });
      }
    }
  }

  async #memberDiagnostic(
    msg: Extract<ClientMessage, { type: "clientPermissions" | "clientPermissionEdit" | "connectionInfo" }>,
  ): Promise<void> {
    const client = this.#client;
    if (!client || !Number.isSafeInteger(msg.requestId)) return;
    const requestId = msg.requestId;
    const type = `${msg.type}Result` as const;
    let response: ServerMessage;
    let recoverPermissionReport: (() => ReturnType<typeof readClientPermissions>) | undefined;
    try {
      if (msg.type === "connectionInfo") {
        if (msg.target?.kind !== "member" || typeof msg.target.uid !== "string" || !msg.target.uid) {
          throw new Error("Invalid TeamSpeak member");
        }
        const { member } = this.#workspaceEntry(msg.target);
        if (client !== this.#client) return;
        if (!member || member.type !== 0) throw new Error("The TeamSpeak member is no longer available");
        response = {
          type: "connectionInfoResult",
          requestId,
          info: await readConnectionInfo(client, {
            id: member.id,
            uid: member.uid,
            nickname: member.nickname,
            type: member.type,
            platform: member.platform ?? REFERENCE_CLIENT_PLATFORM,
            version: member.version ?? REFERENCE_CLIENT_VERSION,
            dbId: member.dbId,
            self: member.isSelf,
          }, {
            serverAddress: this.#fileTransferHost,
            serverPort: this.#voicePort,
          }),
        };
      } else {
        if (msg.scope !== "client" && msg.scope !== "channelClient") throw new Error("Invalid TeamSpeak permission scope");
        const expectedChannelId = msg.scope === "channelClient" ? msg.channelId : undefined;
        let permissionTarget: ClientEntry | WorkspaceClientTarget;
        let assertCurrentChannel = () => {};
        if (msg.target?.kind === "member") {
          const memberTarget = msg.target;
          if (typeof msg.target.uid !== "string" || !msg.target.uid) throw new Error("Invalid TeamSpeak member");
          const { member } = await this.#workspaceData(client, memberTarget);
          if (client !== this.#client) return;
          if (!member || member.type !== 0) throw new Error("The TeamSpeak member is no longer available");
          const changedChannels = "The TeamSpeak member changed channels. Reopen Channel Client Permissions.";
          if (msg.scope === "channelClient" && (msg.channelId !== undefined || msg.type === "clientPermissionEdit") &&
              member.cid !== msg.channelId) {
            throw new Error(changedChannels);
          }
          assertCurrentChannel = () => {
            if (expectedChannelId === undefined) return;
            const current = this.#workspaceEntry(memberTarget).member;
            if (current?.uid !== member.uid || current.cid !== expectedChannelId) throw new Error(changedChannels);
          };
          assertCurrentChannel();
          permissionTarget = member;
        } else if (msg.target?.kind === "clientDatabase") {
          if (msg.scope !== "client" || !/^[1-9]\d{0,19}$/.test(msg.target.databaseId ?? "")) {
            throw new Error("Invalid TeamSpeak client database target");
          }
          permissionTarget = msg.target;
        } else {
          throw new Error("Invalid TeamSpeak permission target");
        }
        const fallbackChannelId = msg.target.kind === "clientDatabase"
          ? msg.channelId ?? this.#ownChannel(client) : msg.channelId;
        if (msg.type === "clientPermissionEdit") {
          recoverPermissionReport = async () => {
            const report = await readClientPermissions(
              client,
              permissionTarget,
              msg.scope,
              fallbackChannelId,
            );
            if (client !== this.#client) {
              throw new Error("The TeamSpeak connection changed while permissions were being recovered");
            }
            assertCurrentChannel();
            return report;
          };
        }
        if (msg.type === "clientPermissions") {
          const report = await readClientPermissions(
            client,
            permissionTarget,
            msg.scope,
            fallbackChannelId,
          );
          if (client !== this.#client) return;
          assertCurrentChannel();
          response = { type: "clientPermissionsResult", requestId, report };
        } else {
          await writeClientPermission(
            client,
            permissionTarget,
            msg.scope,
            msg.edit,
            fallbackChannelId,
          );
          if (client !== this.#client) return;
          assertCurrentChannel();
          response = { type: "clientPermissionEditResult", requestId };
        }
      }
    } catch (error) {
      if (msg.type === "clientPermissions" || msg.type === "clientPermissionEdit") {
        console.error(
          `[workspace] ${msg.type} failed:`,
          error instanceof Error ? error.message : String(error),
        );
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (msg.type === "clientPermissionEdit") {
        const numericCode = error instanceof ServerError ? Number(error.id) : NaN;
        const report = client === this.#client && recoverPermissionReport
          ? await recoverPermissionReport().catch(() => undefined)
          : undefined;
        response = {
          type: "clientPermissionEditResult",
          requestId,
          failure: permissionEditFailure(error),
          ...(Number.isSafeInteger(numericCode) ? { code: numericCode } : {}),
          ...(report === undefined ? {} : { report }),
          error: errorMessage,
        };
      } else {
        response = { type, requestId, error: errorMessage };
      }
    }
    if (client === this.#client) this.send(response);
  }

  async #channelPermission(
    msg: Extract<ClientMessage, { type: "channelPermissions" | "channelPermissionEdit" }>,
  ): Promise<void> {
    const client = this.#client;
    if (!client || !Number.isSafeInteger(msg.requestId)) return;
    const channelId = typeof msg.channelId === "string" ? msg.channelId : "";
    const assertCurrentChannel = () => {
      if (!/^[1-9]\d{0,19}$/.test(channelId) || !this.#channels.has(channelId)) {
        throw new Error("The TeamSpeak channel is no longer available");
      }
    };
    try {
      assertCurrentChannel();
      if (msg.type === "channelPermissions") {
        const report = await readChannelPermissions(client, channelId);
        if (client !== this.#client) return;
        assertCurrentChannel();
        this.send({ type: "channelPermissionsResult", requestId: msg.requestId, channelId, report });
      } else {
        await writeChannelPermission(client, channelId, msg.edit);
        if (client !== this.#client) return;
        assertCurrentChannel();
        this.send({ type: "channelPermissionEditResult", requestId: msg.requestId, channelId });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (msg.type === "channelPermissions") {
        if (client !== this.#client) return;
        this.send({ type: "channelPermissionsResult", requestId: msg.requestId, channelId, error: errorMessage });
      } else {
        const failure = client === this.#client
          ? permissionEditFailure(error)
          : "disconnected";
        const numericCode = error instanceof ServerError ? Number(error.id) : NaN;
        const report = client === this.#client && failure !== "disconnected"
          ? await readChannelPermissions(client, channelId).catch(() => undefined)
          : undefined;
        if (this.#closed) return;
        this.send({
          type: "channelPermissionEditResult",
          requestId: msg.requestId,
          channelId,
          failure,
          ...(Number.isSafeInteger(numericCode) ? { code: numericCode } : {}),
          ...(report === undefined ? {} : { report }),
          error: errorMessage,
        });
      }
    }
  }

  async #manageBans(msg: Extract<ClientMessage, { type: "serverBans" }>): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    const reply = { type: "serverBansResult", requestId: msg.requestId } as const;
    if (!client || !active()) return;
    const action = msg.operation?.action;
    const mutating = action !== "list" && action !== "capabilities";
    if (mutating && this.#banMutation === client) {
      this.send({ ...reply, error: "A TeamSpeak ban change is already in progress" });
      return;
    }
    if (mutating) this.#banMutation = client;
    const deadline = Date.now() + 20_000;
    try {
      const result = await operateServerBans(client, msg.operation, this.#clients.get(client.clientID())?.uid ?? "", active, deadline);
      if (active()) this.send({ ...reply, ...result });
    } catch (error) {
      if (active()) {
        this.send({
          ...reply,
          error: error instanceof Error ? error.message : String(error),
          ...(error instanceof BanReplacementError ? { originalRemoved: true, retryExpiresAt: error.retryExpiresAt } : {}),
          ...(error instanceof BanOutcomeUnknownError ? { outcomeUnknown: true } : {}),
        });
      }
    } finally {
      if (mutating && this.#banMutation === client) this.#banMutation = undefined;
    }
  }

  async #manageClientList(msg: Extract<ClientMessage, { type: "serverClientList" }>): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    if (!client || !active()) return;
    const reply = { type: "serverClientListResult", requestId: msg.requestId } as const;
    if (this.#clientListRequest === client) {
      this.send({
        ...reply,
        failure: "unavailable",
        error: "Another client database request is still running",
      });
      return;
    }
    this.#clientListRequest = client;
    try {
      const result = await operateServerClientList(client, msg.operation, active, Date.now() + 15_000);
      if (active()) this.send({ ...reply, ...result });
    } catch (error) {
      if (!active()) return;
      this.send({
        ...reply,
        ...(error instanceof ServerClientListError
          ? { failure: error.failure }
          : { failure: "unavailable" as const }),
        error: error instanceof Error ? error.message : "The client database request failed",
      });
    } finally {
      if (this.#clientListRequest === client) this.#clientListRequest = undefined;
    }
  }

  async #manageTemporaryPasswords(msg: Extract<ClientMessage, { type: "serverTempPasswords" }>): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    if (!client || !active()) return;
    const reply = { type: "serverTempPasswordsResult", requestId: msg.requestId } as const;
    const op = msg.operation;
    const mutating = op?.action === "create" || op?.action === "delete";
    if (mutating && this.#tempPasswordMutation === client) {
      this.send({ ...reply, failure: "unavailable" });
      return;
    }
    if (mutating) this.#tempPasswordMutation = client;
    const channel = op?.action === "create" ? this.#channels.get(op.channelId) : undefined;
    try {
      const result = await operateTemporaryPasswords(
        client, op, this.#clients.get(client.clientID())?.uid ?? "", channel, hashChannelPassword, active,
      );
      if (active()) this.send({ ...reply, ...result });
    } catch (error) {
      if (active()) {
        // Never forward an SDK error containing its command arguments.
        const failure = error instanceof TemporaryPasswordError ? error.failure : "unavailable";
        const code = error instanceof TemporaryPasswordError ? error.code : undefined;
        this.send({ ...reply, failure, code });
      }
    } finally {
      if (mutating && this.#tempPasswordMutation === client) this.#tempPasswordMutation = undefined;
    }
  }

  async #managePrivilegeKeys(msg: Extract<ClientMessage, { type: "privilegeKeys" }>): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    if (!client || !active()) return;
    const reply = { type: "privilegeKeysResult", requestId: msg.requestId } as const;
    const op = msg.operation;
    const mutating = op?.action === "create" || op?.action === "delete";
    if (mutating && this.#privilegeKeyMutation === client) {
      this.send({ ...reply, failure: "unavailable" });
      return;
    }
    if (mutating) this.#privilegeKeyMutation = client;
    try {
      const result = await operatePrivilegeKeys(client, op, this.#channels, active);
      if (active()) this.send({ ...reply, ...result });
    } catch (error) {
      if (active()) {
        // Never forward an SDK error containing its command arguments.
        const failure = error instanceof PrivilegeKeyError ? error.failure : "unavailable";
        const code = error instanceof PrivilegeKeyError ? error.code : undefined;
        this.send({ ...reply, failure, code });
      }
    } finally {
      if (mutating && this.#privilegeKeyMutation === client) this.#privilegeKeyMutation = undefined;
    }
  }

  async #readServerMenuCapabilities(
    msg: Extract<ClientMessage, { type: "serverMenuCapabilities" }>,
  ): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const reply = { type: "serverMenuCapabilitiesResult", requestId: msg.requestId } as const;
    if (!client || this.#closed || client.status !== 2) return;
    try {
      const capabilities = await readServerMenuCapabilities(client);
      if (!this.#closed && this.#client === client && client.status === 2) {
        this.send({ ...reply, capabilities });
      }
    } catch {
      if (!this.#closed && this.#client === client && client.status === 2) {
        this.send({ ...reply, error: "Server menu capabilities are unavailable" });
      }
    }
  }

  async #usePrivilegeKey(msg: Extract<ClientMessage, { type: "privilegeKey" }>): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const reply = { type: "privilegeKeyResult", requestId: msg.requestId } as const;
    if (!client || this.#closed || client.status !== 2) {
      if (!this.#closed) this.send({ ...reply, success: false, error: "disconnected" });
      return;
    }
    const key = normalizePrivilegeKey(msg.key);
    if (!key) {
      this.send({ ...reply, success: false, error: "invalid" });
      return;
    }
    if (this.#privilegeKeyMutation === client) {
      this.send({ ...reply, success: false, error: "unavailable" });
      return;
    }

    this.#privilegeKeyMutation = client;
    const active = () => !this.#closed && this.#client === client && client.status === 2;
    try {
      const outcome = await usePrivilegeKey(client, key, active);
      if (!active()) {
        if (!this.#closed) this.send({ ...reply, success: false, error: "disconnected" });
        return;
      }
      this.send({
        ...reply,
        success: true,
        outcome,
        ...(outcome === "duplicate" ? { code: 2561 } : {}),
      });
      if (outcome === "applied") {
        this.#clientPermissionRevision++;
        this.#clientQueryRetryAt = 0;
        this.#neededPermissions?.refresh();
        // TS3's default flood budget can be exhausted by refreshing the server
        // info and complete directory concurrently with the next client action.
        // The token result and permission cache are already current, so defer
        // only the heavy reconciliation until the immediate confirmation is done.
        void delay(4_000, undefined, { ref: false }).then(() => {
          if (!active()) return;
          void this.#serverInfo(true);
          void this.#refresh();
        });
      }
    } catch (error) {
      if (this.#closed) return;
      this.send({
        ...reply,
        success: false,
        error: error instanceof PrivilegeKeyUseError ? error.failure : "unavailable",
        ...(error instanceof PrivilegeKeyUseError && Number.isSafeInteger(error.code)
          ? { code: error.code }
          : {}),
      });
    } finally {
      if (this.#privilegeKeyMutation === client) this.#privilegeKeyMutation = undefined;
    }
  }

  async #manageServerSnapshot(
    msg: Extract<ClientMessage, { type: `serverSnapshot/${string}` }>,
  ): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const { requestId } = msg;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    const reply = { type: "serverSnapshotResult", requestId } as const;
    if (!client || !active()) {
      this.send({ ...reply, error: "Not connected to a TeamSpeak server" });
      return;
    }

    if (msg.type === "serverSnapshot/capabilities") {
      try {
        const { serverSnapshotCapabilities } = await loadServerSnapshotLive();
        const capabilities = await serverSnapshotCapabilities(client);
        if (active()) this.send({ ...reply, value: { capabilities } });
      } catch (error) {
        if (active()) {
          this.send({ ...reply, error: error instanceof Error ? error.message : String(error) });
        }
      }
      return;
    }

    if (msg.type === "serverSnapshot/cancel") {
      let operationId: string;
      try {
        operationId = snapshotOperationId(msg.operationId);
      } catch (error) {
        this.send({
          ...reply,
          error: error instanceof Error ? error.message : String(error),
        });
        return;
      }
      const operation = this.#serverSnapshotOperations.active;
      if (!operation || operation.client !== client || operation.operationId !== operationId) {
        this.send({ ...reply, operationId, error: "Snapshot operation is not active" });
        return;
      }
      try {
        this.#serverSnapshotOperations.requestCancel(operation, requestId);
      } catch (error) {
        this.send({
          ...reply,
          operationId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }

    let operationId: string;
    try {
      operationId = snapshotOperationId(msg.operationId);
    } catch (error) {
      this.send({
        ...reply,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    let operation: ActiveServerSnapshotOperation;
    try {
      operation = this.#serverSnapshotOperations.begin(client, operationId);
    } catch (error) {
      this.send({
        ...reply,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    const operationActive = () =>
      active() &&
      this.#serverSnapshotOperations.active === operation &&
      !operation.cancelRequested;
    const context: ServerSnapshotLiveContext = {
      client,
      fileTransferHost: this.#fileTransferHost,
      active: operationActive,
      cancelRequested: () => operation.cancelRequested && active(),
      progress: (update: ServerSnapshotProgress) => {
        if (operationActive()) {
          this.send({
            type: "serverSnapshotProgress",
            requestId,
            operationId,
            value: update,
          });
        }
      },
    };
    const completionFlags = () => ({
      executorFinished: true as const,
      ...(operation.cancelRequested
        ? { cancelRequested: true as const, cancelled: true as const }
        : {}),
    });
    const complete = (value: ServerSnapshotExecutorValue) => {
      this.#serverSnapshotOperations.finish(operation);
      if (!active()) return;
      const flags = completionFlags();
      const reportedValue = operation.cancelRequested
        ? cancelledServerSnapshotValue(operationId, value)
        : value;
      this.send({
        ...reply,
        operationId,
        ...flags,
        value: reportedValue,
      });
      if (operation.cancelRequestId !== undefined) {
        this.send({
          type: "serverSnapshotResult",
          requestId: operation.cancelRequestId,
          operationId,
          cancelled: true,
          ...flags,
          value: reportedValue,
        });
      }
    };
    const fail = (error: unknown) => {
      this.#serverSnapshotOperations.finish(operation);
      if (!active()) return;
      if (operation.cancelRequested) {
        const flags = completionFlags();
        const value = cancelledServerSnapshotValue(operationId);
        this.send({
          ...reply,
          operationId,
          ...flags,
          value,
        });
        if (operation.cancelRequestId !== undefined) {
          this.send({
            type: "serverSnapshotResult",
            requestId: operation.cancelRequestId,
            operationId,
            ...flags,
            value,
          });
        }
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      const flags = completionFlags();
      this.send({ ...reply, operationId, ...flags, error: message });
      if (operation.cancelRequestId !== undefined) {
        this.send({
          type: "serverSnapshotResult",
          requestId: operation.cancelRequestId,
          operationId,
          ...flags,
          error: message,
        });
      }
    };
    try {
      const {
        applyServerSnapshotLive,
        createServerSnapshotLive,
        revertServerSnapshotLive,
      } = await loadServerSnapshotLive();
      if (msg.type === "serverSnapshot/create") {
        const createdBy = this.#clients.get(client.clientID())?.nickname ?? "Unknown";
        const options = snapshotCreateOptions(msg.options, createdBy);
        const value = await createServerSnapshotLive(context, options);
        this.#serverSnapshotOperations.finish(operation);
        complete({ ...value, operationId });
        return;
      }
      if (msg.type === "serverSnapshot/apply") {
        if (!SNAPSHOT_CONFLICT_RESOLUTIONS.has(msg.conflictResolution)) {
          throw new Error("Invalid snapshot conflict resolution");
        }
        const value = await applyServerSnapshotLive(
          context,
          msg.document,
          msg.conflictResolution,
          snapshotVariables(msg.variables),
          snapshotDeploymentOptions(
            msg.selection,
            msg.includeReferencedIcons,
            msg.assignServerGroupMembers,
          ),
        );
        this.#serverSnapshotOperations.finish(operation);
        this.#serverSnapshotOperations.retainApply(operation, value.applyResult);
        complete({ ...value, operationId });
        return;
      }
      const lastApply = this.#serverSnapshotOperations.findApply(client, operationId);
      if (!lastApply) {
        throw new Error("Snapshot apply result is no longer available");
      }
      const value = await revertServerSnapshotLive(context, lastApply.applyResult);
      this.#serverSnapshotOperations.finish(operation);
      this.#serverSnapshotOperations.retainRevert(lastApply, value);
      complete({ ...value, operationId });
    } catch (error) {
      fail(error);
    } finally {
      this.#serverSnapshotOperations.release(operation);
    }
  }

  async #readServerPermissionGroups(
    msg: Extract<ClientMessage, { type: "serverPermissionGroups" }>,
  ): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    await this.#enqueuePermissionGroupRead(() =>
      this.#performReadServerPermissionGroups(msg)
    );
  }

  #enqueuePermissionGroupRead<T>(read: () => Promise<T>): Promise<T> {
    const operation = this.#permissionGroupsReadTail.then(read);
    this.#permissionGroupsReadTail = operation.then(() => {}, () => {});
    return operation;
  }

  #enqueuePermissionCommand<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#permissionCommandTail.then(operation, operation);
    this.#permissionCommandTail = result.then(() => {}, () => {});
    return result;
  }

  async #performReadServerPermissionGroups(
    msg: Extract<ClientMessage, { type: "serverPermissionGroups" }>,
  ): Promise<void> {
    const client = this.#client;
    if (!client || client.status !== 2) {
      this.send({
        type: "serverPermissionGroupsResult",
        requestId: msg.requestId,
        scope: msg.scope,
        error: "Not connected to a TeamSpeak server",
      });
      return;
    }
    try {
      const result = await readGroupManagementGroups(client, msg.scope);
      if (client === this.#client && client.status === 2) {
        this.#rememberPermissionGroupCatalog(
          msg.scope,
          result.groups,
          result.capabilities.list === true,
        );
        this.send({
          type: "serverPermissionGroupsResult",
          requestId: msg.requestId,
          scope: result.scope,
          capabilities: result.capabilities,
          groups: result.groups,
        });
      }
    } catch (error) {
      if (client === this.#client) {
        this.send({
          type: "serverPermissionGroupsResult",
          requestId: msg.requestId,
          scope: msg.scope,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  #clearPermissionGroupsWatchTimer(): void {
    if (this.#permissionGroupsWatchTimer === undefined) return;
    clearTimeout(this.#permissionGroupsWatchTimer);
    this.#permissionGroupsWatchTimer = undefined;
  }

  #stopPermissionGroupsWatch(): void {
    if (process.env["TSWEB_GROUP_WATCH_DEBUG"] === "1") {
      console.info(
        "[ts] permission group watch stop:",
        "active",
        this.#permissionGroupsWatch,
        "has client",
        this.#permissionGroupsWatchClient !== undefined,
      );
    }
    this.#permissionGroupsWatchGeneration += 1;
    this.#permissionGroupsWatch = false;
    this.#permissionGroupsWatchClient = undefined;
    this.#permissionGroupsCatalog = undefined;
    this.#permissionGroupsCatalogSeed = {};
    this.#permissionGroupsCatalogUnavailable = false;
    this.#clearPermissionGroupsWatchTimer();
  }

  #rememberPermissionGroupCatalog(
    scope: "serverGroup" | "channelGroup",
    groups: GroupPermissionCatalogs["server"],
    canList: boolean,
  ): void {
    if (scope === "serverGroup") {
      this.#permissionGroupsCatalogSeed.server = groups;
    } else {
      this.#permissionGroupsCatalogSeed.channel = groups;
    }
    const controls = this.#permissionGroupsCatalogSeed.groupListPermissions ?? {};
    if (scope === "serverGroup") {
      controls.serverGroup = canList;
    } else {
      controls.channelGroup = canList;
    }
    this.#permissionGroupsCatalogSeed.groupListPermissions = controls;
    if (this.#permissionGroupsCatalogSeed.server !== undefined &&
        this.#permissionGroupsCatalogSeed.channel !== undefined) {
      this.#permissionGroupsCatalog = {
        server: this.#permissionGroupsCatalogSeed.server,
        channel: this.#permissionGroupsCatalogSeed.channel,
        defaultsAvailable: true,
        groupListPermissions: {
          serverGroup: controls.serverGroup === true,
          channelGroup: controls.channelGroup === true,
        },
      };
    }
    if (process.env["TSWEB_GROUP_WATCH_DEBUG"] === "1") {
      console.info(
        "[ts] permission group catalog seed:",
        scope,
        "groups",
        groups.length,
        "complete",
        this.#permissionGroupsCatalog !== undefined,
      );
    }
  }

  #notifyPermissionGroupsChanged(
    source: "group" | "defaults" | "listPermissions" | "catalog",
    catalogs?: GroupPermissionCatalogs,
  ): void {
    if (!this.#permissionGroupsWatch ||
        this.#closed ||
        !this.#client ||
        this.#permissionGroupsWatchClient !== this.#client) {
      return;
    }
    this.send({
      type: "permissionGroupsChanged",
      source,
      ...(catalogs === undefined ? {} : { catalogs }),
    });
  }

  #schedulePermissionGroupsWatch(
    client: Client,
    generation: number,
    delayMs: number,
  ): void {
    this.#clearPermissionGroupsWatchTimer();
    if (!this.#permissionGroupsWatch ||
        this.#closed ||
        this.#client !== client ||
        this.#permissionGroupsWatchClient !== client ||
        this.#permissionGroupsWatchGeneration !== generation ||
        client.status !== 2) {
      return;
    }
    const timer = setTimeout(() => {
      this.#permissionGroupsWatchTimer = undefined;
      void this.#pollPermissionGroups(client, generation).then(delayMs => {
        this.#schedulePermissionGroupsWatch(client, generation, delayMs);
      });
    }, delayMs);
    timer.unref?.();
    this.#permissionGroupsWatchTimer = timer;
  }

  async #pollPermissionGroups(client: Client, generation: number): Promise<number> {
    if (!this.#permissionGroupsWatch ||
        this.#closed ||
        this.#client !== client ||
        this.#permissionGroupsWatchClient !== client ||
        this.#permissionGroupsWatchGeneration !== generation ||
        client.status !== 2) {
      return PERMISSION_GROUP_WATCH_INTERVAL_MS;
    }
    try {
      if (process.env["TSWEB_GROUP_WATCH_DEBUG"] === "1") {
        console.info(
          "[ts] permission group watch poll:",
          "baseline",
          this.#permissionGroupsCatalog !== undefined,
        );
      }
      const next = await this.#enqueuePermissionGroupRead(() =>
        readGroupPermissionCatalogs(client, this.#permissionGroupsCatalog)
      );
      if (!this.#permissionGroupsWatch ||
          this.#closed ||
          this.#client !== client ||
          this.#permissionGroupsWatchClient !== client ||
          this.#permissionGroupsWatchGeneration !== generation ||
          client.status !== 2) {
        return PERMISSION_GROUP_WATCH_INTERVAL_MS;
      }
      const previous = this.#permissionGroupsCatalog;
      this.#permissionGroupsCatalog = next;
      const wasUnavailable = this.#permissionGroupsCatalogUnavailable;
      this.#permissionGroupsCatalogUnavailable = false;
      if (wasUnavailable) {
        // The catalogue may match an old baseline exactly. Force the browser
        // to re-read capabilities and groups so a restored permission becomes
        // visible without reopening the workspace.
        this.#notifyPermissionGroupsChanged("catalog");
        return PERMISSION_GROUP_WATCH_INTERVAL_MS;
      }
      if (!previous) return PERMISSION_GROUP_WATCH_INTERVAL_MS;
      const changes = permissionGroupCatalogChanges(previous, next);
      if (process.env["TSWEB_GROUP_WATCH_DEBUG"] === "1") {
        console.info(
          "[ts] permission group watch result:",
          "groups",
          next.server.length,
          next.channel.length,
          "changed",
          changes.groups,
          changes.defaults,
          changes.groupListPermissions,
          changes.listPermissions,
        );
      }
      if (changes.groupListPermissions) {
        this.#notifyPermissionGroupsChanged("catalog");
      }
      if (changes.groups) this.#notifyPermissionGroupsChanged("group", next);
      if (changes.defaults) this.#notifyPermissionGroupsChanged("defaults", next);
      if (changes.listPermissions) {
        this.#notifyPermissionGroupsChanged("listPermissions", next);
      }
      return PERMISSION_GROUP_WATCH_INTERVAL_MS;
    } catch (error) {
      if (process.env["TSWEB_GROUP_WATCH_DEBUG"] === "1") {
        console.warn(
          "[ts] permission group watch failed:",
          error instanceof Error ? error.message : String(error),
        );
      }
      const policy = permissionGroupWatchErrorPolicy(error);
      if (policy.stop) this.#stopPermissionGroupsWatch();
      if (policy.catalogUnavailable) {
        const becameUnavailable = !this.#permissionGroupsCatalogUnavailable;
        this.#permissionGroupsCatalogUnavailable = true;
        if (becameUnavailable) this.#notifyPermissionGroupsChanged("catalog");
      }
      return policy.delayMs;
    }
  }

  #setPermissionGroupsWatch(active: boolean): void {
    if (active !== true) {
      this.#stopPermissionGroupsWatch();
      return;
    }
    const client = this.#client;
    if (!client || client.status !== 2) {
      this.#stopPermissionGroupsWatch();
      return;
    }
    if (this.#permissionGroupsWatchClient !== client) {
      this.#permissionGroupsWatchGeneration += 1;
      this.#clearPermissionGroupsWatchTimer();
      if (this.#permissionGroupsWatchClient !== undefined) {
        this.#permissionGroupsCatalog = undefined;
        this.#permissionGroupsCatalogSeed = {};
        this.#permissionGroupsCatalogUnavailable = false;
      }
      this.#permissionGroupsWatchClient = client;
    }
    if (this.#permissionGroupsWatch) return;
    this.#permissionGroupsWatch = true;
    if (process.env["TSWEB_GROUP_WATCH_DEBUG"] === "1") {
      console.info(
        "[ts] permission group watch active:",
        "baseline",
        this.#permissionGroupsCatalog !== undefined,
      );
    }
    // The workspace overview seeds the comparison baseline. Polling is only a
    // fallback for changes the TS3 voice protocol does not push to clients.
    this.#schedulePermissionGroupsWatch(
      client,
      this.#permissionGroupsWatchGeneration,
      PERMISSION_GROUP_WATCH_INTERVAL_MS,
    );
  }

  async #serverPermissionGroupAction(
    msg: Extract<ClientMessage, { type: "serverPermissionGroupAction" }>,
  ): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    const reply = {
      type: "serverPermissionGroupActionResult",
      requestId: msg.requestId,
      scope: msg.scope,
      action: msg.action,
    } as const;
    if (!client || !active()) {
      this.send({ ...reply, error: "Not connected to a TeamSpeak server" });
      return;
    }
    await this.#enqueuePermissionCommand(async () => {
      try {
        const result = await operateGroupManagementAction(client, msg.scope, msg, active);
        const refreshed = result.capabilities.list
          ? await this.#enqueuePermissionGroupRead(() =>
              readGroupManagementGroups(client, msg.scope)
            ).catch(() => undefined)
          : undefined;
        if (active()) {
          this.send({
            ...reply,
            ...result,
            ...(refreshed === undefined ? {} : { groups: refreshed.groups }),
          });
          if (msg.action !== "removeMember") {
            this.#notifyPermissionGroupsChanged(
              msg.action === "setDefault" ? "defaults" : "group",
            );
          }
        }
      } catch (error) {
        if (active()) {
          const failure = error instanceof GroupManagementError ? error.failure : "unavailable";
          this.send({
            ...reply,
            failure,
            ...(failure === "outcomeUnknown" ? { outcomeUnknown: true } : {}),
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    });
  }

  async #serverPermissionMembers(
    msg: Extract<ClientMessage, { type: "serverPermissionMembers" }>,
  ): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    const active = () => !this.#closed && this.#client === client && client?.status === 2;
    const reply = {
      type: "serverPermissionMembersResult",
      requestId: msg.requestId,
      scope: msg.scope,
      groupId: msg.groupId,
    } as const;
    if (!client || !active()) {
      this.send({ ...reply, error: "Not connected to a TeamSpeak server" });
      return;
    }
    try {
      const result = await readGroupManagementMembers(client, msg.scope, msg.groupId, active);
      if (active()) this.send({ ...reply, ...result });
    } catch (error) {
      if (active()) {
        const failure = error instanceof GroupManagementError ? error.failure : "unavailable";
        this.send({
          ...reply,
          failure,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  async #readServerPermissions(
    msg: Extract<ClientMessage, { type: "serverPermissions" }>,
  ): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    if (!client || client.status !== 2) {
      this.send({
        type: "serverPermissionsResult",
        requestId: msg.requestId,
        error: "Not connected to a TeamSpeak server",
      });
      return;
    }
    const active = () => !this.#closed && this.#client === client && client.status === 2;
    await this.#enqueuePermissionCommand(async () => {
      if (!active()) {
        this.send({
          type: "serverPermissionsResult",
          requestId: msg.requestId,
          error: "TeamSpeak connection changed before the permission read started",
        });
        return;
      }
      try {
        const report = await readGroupPermissions(client, msg.scope, msg.groupId);
        if (active()) {
          this.send({ type: "serverPermissionsResult", requestId: msg.requestId, report });
        }
      } catch (error) {
        if (active()) {
          this.send({
            type: "serverPermissionsResult",
            requestId: msg.requestId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    });
  }

  async #editServerPermission(
    msg: Extract<ClientMessage, { type: "serverPermissionEdit" }>,
  ): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const client = this.#client;
    if (!client || client.status !== 2) {
      this.send({
        type: "serverPermissionEditResult",
        requestId: msg.requestId,
        failure: "disconnected",
        error: "Not connected to a TeamSpeak server",
      });
      return;
    }
    const active = () => !this.#closed && this.#client === client && client.status === 2;
    await this.#enqueuePermissionCommand(async () => {
      if (!active()) {
        this.send({
          type: "serverPermissionEditResult",
          requestId: msg.requestId,
          failure: "disconnected",
          error: "TeamSpeak connection changed before the permission update started",
        });
        return;
      }
      try {
        await writeGroupPermission(client, msg.scope, msg.groupId, msg.edit);
        if (active()) {
          this.send({ type: "serverPermissionEditResult", requestId: msg.requestId });
        }
      } catch (error) {
        if (!active()) {
          this.send({
            type: "serverPermissionEditResult",
            requestId: msg.requestId,
            failure: "disconnected",
            error: "TeamSpeak connection changed while the permission update was running",
          });
          return;
        }
        const failure = error instanceof ServerError
          ? "denied"
          : error instanceof CommandTimeoutError
            ? "timeout"
            : "outcomeUnknown";
        const numericCode = error instanceof ServerError ? Number(error.id) : NaN;
        const report = await readGroupPermissions(client, msg.scope, msg.groupId).catch(() => undefined);
        if (!active()) return;
        this.send({
          type: "serverPermissionEditResult",
          requestId: msg.requestId,
          failure,
          ...(Number.isSafeInteger(numericCode) ? { code: numericCode } : {}),
          ...(report === undefined ? {} : { report }),
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });
  }

  async #manageServerIcon(
    msg: Extract<ClientMessage, { type: "serverIconManagement" | "assignServerIcon" | "deleteServerIcon" }>,
  ): Promise<void> {
    if (!Number.isSafeInteger(msg.requestId)) return;
    const { requestId } = msg;
    const client = this.#client;
    const allowed = client?.status === 2 && await canManageServerIcons(client);
    if (client !== this.#client) return;
    if (msg.type === "serverIconManagement") {
      const groups = client && allowed && msg.groups === true
        ? await readWhisperGroups(client).catch(() => undefined) : undefined;
      if (client === this.#client) this.send({ type: "serverIconManagementResult", requestId, allowed, groups });
      return;
    }
    const type = `${msg.type}Result` as const;
    try {
      if (!client || !allowed) throw new Error("Insufficient client permissions");
      if (msg.type === "deleteServerIcon") await deleteServerIcon(client, msg.iconId);
      else {
        const { target } = msg;
        if (!target || (target.kind === "channel" && !this.#channels.has(target.id))) {
          throw new Error("Invalid TeamSpeak icon target");
        }
        const member = target.kind === "member" ? (await this.#workspaceData(client, target)).member : undefined;
        if (client !== this.#client) return;
        if (target.kind === "member" && !this.#workspaceEntry(target).member) throw new Error("The TeamSpeak member is no longer available");
        if (target.kind === "clientDatabase" &&
            (!/^[1-9]\d{0,19}$/.test(target.databaseId ?? "") ||
             (target.uid !== undefined && (typeof target.uid !== "string" || !target.uid)))) {
          throw new Error("Invalid TeamSpeak icon target");
        }
        await assignServerIcon(client, msg.iconId, target, member);
      }
      if (client === this.#client) {
        this.send({ type, requestId });
        if (msg.type === "assignServerIcon" && msg.target.kind === "server") void this.#serverInfo();
      }
    } catch (error) {
      if (client === this.#client) this.send({ type, requestId, error: error instanceof Error ? error.message : String(error) });
    }
  }

  async #serverIconRequest(
    msg: Extract<ClientMessage, { type: "serverIcons" | "prepareServerIcon" | "prepareServerIconUpload" }>,
  ): Promise<void> {
    const { requestId } = msg;
    if (!Number.isSafeInteger(requestId)) return;
    const client = this.#client;
    const online = () => !this.#closed && this.#client === client && client?.status === 2;
    const type = msg.type === "prepareServerIconUpload" ? "prepareChannelUploadResult" : `${msg.type}Result` as const;
    try {
      if (!client || !online()) throw new Error("Not connected to TeamSpeak");
      if (msg.type === "serverIcons") {
        const icons = await readServerIcons(client);
        if (online()) this.send({ type: "serverIconsResult", requestId, icons });
        return;
      }
      const { iconId } = msg;
      const host = this.#fileTransferHost;
      if (!validServerIconId(iconId) || iconId < 1000 || !isIP(host)) throw new Error("TeamSpeak icon is unavailable");
      const name = "icon_" + iconId;
      if (msg.type === "prepareServerIconUpload") {
        if (!Number.isSafeInteger(msg.size) || msg.size <= 0 || msg.size > MAX_SERVER_ICON_BYTES) {
          throw new Error("Invalid TeamSpeak icon size");
        }
        this.#prepareChannelUpload(
          { type: "prepareChannelUpload", target: { kind: "channel", id: "0" }, requestId, path: "/" + name, size: msg.size },
          client, host, "", online,
        );
        return;
      }
      const offer = this.#transport.offerChannelDownload;
      if (!offer) throw new Error("TeamSpeak icon is unavailable");
      const info = await initChannelDownload(client, 0n, "/" + name, "", 0);
      if (!online()) return;
      if (info.size <= 0n || info.size > BigInt(MAX_SERVER_ICON_BYTES)) throw new Error("TeamSpeak icon cannot be previewed");
      const url = offer({ requestId, host, name, info, online, reportTransfer() {} });
      this.send({ type: "prepareServerIconResult", requestId, url });
    } catch (error) {
      if (this.#client === client) {
        if (type === "prepareChannelUploadResult") {
          this.send({ type, requestId, fileError: classifyChannelFileError(error) });
        } else {
          this.send({ type, requestId, error: error instanceof Error ? error.message : String(error) });
        }
      }
    }
  }

  /**
   * Own-avatar contract: hand the browser a short-lived upload ticket, or
   * remove the caller's avatar. The TeamSpeak transfer itself runs in the
   * ticket's commit hook so the transfer key never reaches the browser.
   */
  async #clientAvatar(msg: Extract<ClientMessage, {
    type: "prepareClientAvatarUpload" | "deleteClientAvatar";
  }>): Promise<void> {
    const { requestId } = msg;
    if (!Number.isSafeInteger(requestId)) return;
    const client = this.#client;
    const lease = this.#avatarOperations.begin();
    const online = () =>
      !this.#closed &&
      this.#client === client &&
      lease.isCurrent() &&
      client?.status === 2;
    if (!client || !online()) {
      if (msg.type === "prepareClientAvatarUpload") {
        this.send({ type: "prepareClientAvatarUploadResult", requestId, fileError: "unavailable" });
      } else {
        this.send({ type: "deleteClientAvatarResult", requestId, fileError: "unavailable" });
      }
      return;
    }
    await this.#avatarOperations.enqueue(async () => {
      try {
        if (!online()) throw new AvatarError("unavailable");
        if (msg.type === "deleteClientAvatar") {
          const expectedUid = this.#clients.get(client.clientID())?.uid || await readOwnUid(client);
          const deleted = await deleteClientAvatar(client, { expectedUid, signal: lease.signal });
          if (client === this.#client) this.send({ type: "deleteClientAvatarResult", requestId, deleted });
          return;
        }
        const { size, contentType } = msg;
        const offer = this.#transport.offerAvatarUpload;
        const host = this.#fileTransferHost;
        if (!Number.isSafeInteger(size) || size <= 0 ||
            (contentType !== "image/png" && contentType !== "image/jpeg")) {
          this.send({ type: "prepareClientAvatarUploadResult", requestId, fileError: "invalid" });
          return;
        }
        if (!offer || !isIP(host)) {
          this.send({ type: "prepareClientAvatarUploadResult", requestId, fileError: "unavailable" });
          return;
        }
        const maxBytes = await readAvatarSizeLimit(client);
        if (process.env["TSWEB_AVATAR_DEBUG"] === "1") {
          console.log(`[avatar] maxBytes=${maxBytes}`);
        }
        if (!online()) throw new AvatarError("unavailable");
        if (maxBytes <= 0) {
          this.send({ type: "prepareClientAvatarUploadResult", requestId, fileError: "denied" });
          return;
        }
        if (size > maxBytes) {
          this.send({ type: "prepareClientAvatarUploadResult", requestId, fileError: "invalid", maxBytes });
          return;
        }
        // Bind the ticket to this connection's identity; the commit re-reads it.
        const uid = await readOwnUid(client);
        if (!online()) throw new AvatarError("unavailable");
        const url = offer({
          owner: this,
          size,
          contentType,
          online,
          commit: (data, type) => this.#avatarOperations.enqueue(async () => {
            if (!online()) throw new AvatarError("unavailable");
            return uploadClientAvatar(client, data, {
              host,
              contentType: type,
              expectedUid: uid,
              signal: lease.signal,
            });
          }),
        });
        this.send({ type: "prepareClientAvatarUploadResult", requestId, url, maxBytes });
      } catch (error) {
        if (client !== this.#client) return;
        const fileError = classifyAvatarError(error);
        if (process.env["TSWEB_AVATAR_DEBUG"] === "1") {
          console.error(
            `[avatar] ${msg.type} failed category=${fileError} ` +
            `error=${error instanceof Error ? error.message : String(error)}`,
          );
        }
        if (msg.type === "prepareClientAvatarUpload") {
          this.send({ type: "prepareClientAvatarUploadResult", requestId, fileError });
        } else {
          this.send({ type: "deleteClientAvatarResult", requestId, fileError });
        }
      }
    });
  }

  async #channelFiles(msg: Extract<ClientMessage, {
    type: "readChannelFiles" | "prepareChannelDownload" | "prepareChannelUpload" | "createChannelFolder" |
      "moveChannelFile" | "deleteChannelFile";
  }>): Promise<void> {
    const { requestId, target, path, password = "" } = msg;
    const client = this.#client;
    if (!Number.isSafeInteger(requestId)) return;
    const type = `${msg.type}Result` as const;
    const fail = (fileError: ChannelFileFailure, fileErrorCode?: number) => this.send({
      type, requestId, fileError, ...(fileErrorCode === undefined ? {} : { fileErrorCode }),
    });
    if (!client) return fail("unavailable");
    if (target?.kind !== "channel" || !this.#channels.has(target.id) || !validChannelFilePath(path) ||
        typeof password !== "string" || password.length > 256 || password.includes("\0")) return fail("invalid");
    const passwordHash = hashChannelPassword(password);
    try {
      if (msg.type === "readChannelFiles") {
        const files = await readChannelFiles(client, target.id, path, passwordHash);
        if (client === this.#client) this.send({ type: "readChannelFilesResult", requestId, path, files });
        return;
      }
      if (path === "/") return fail("invalid");
      if (msg.type === "moveChannelFile") {
        const destinationChannelId = msg.destinationChannelId ?? target.id;
        const destinationPassword = msg.destinationPassword ?? "";
        const changingChannel = destinationChannelId !== target.id;
        if (!validChannelFilePath(msg.destinationPath) || msg.destinationPath === "/" ||
            (destinationChannelId === target.id && msg.destinationPath === path) || !this.#channels.has(destinationChannelId) ||
            typeof destinationPassword !== "string" || destinationPassword.length > 256 ||
            destinationPassword.includes("\0") ||
            (!changingChannel && destinationPassword.length > 0)) return fail("invalid");
        await moveChannelFile(
          client,
          target.id,
          path,
          msg.destinationPath,
          passwordHash,
          destinationChannelId,
          hashChannelPassword(destinationPassword),
        );
        if (client === this.#client) this.send({
          type: "moveChannelFileResult", requestId, path: msg.destinationPath,
        });
        return;
      }
      if (msg.type === "deleteChannelFile") {
        const { additionalPaths = [] } = msg;
        if (!Array.isArray(additionalPaths) ||
            additionalPaths.some(name => !validChannelFilePath(name) || name === "/")) return fail("invalid");
        await deleteChannelFile(client, target.id, path, passwordHash, additionalPaths);
        if (client === this.#client) this.send({ type: "deleteChannelFileResult", requestId, path });
        return;
      }
      if (msg.type === "createChannelFolder") {
        await createChannelFolder(client, target.id, path, passwordHash);
        if (client === this.#client) this.send({ type: "createChannelFolderResult", requestId, path });
        return;
      }
      const host = this.#fileTransferHost;
      const online = () => !this.#closed && this.#client === client && client.status === 2;
      const name = path.slice(path.lastIndexOf("/") + 1);
      if (msg.type === "prepareChannelUpload") {
        this.#prepareChannelUpload(msg, client, host, passwordHash, online);
        return;
      }
      if (msg.type !== "prepareChannelDownload") return;
      const offer = this.#transport.offerChannelDownload;
      if (!offer || !isIP(host)) return fail("unavailable");
      const { offset = 0, resumable } = msg;
      if (!Number.isSafeInteger(offset) || offset < 0 ||
          (resumable !== true && (offset !== 0 || msg.fileVersion !== undefined))) return fail("invalid");
      let metadata: { offset: number; size: number; fileVersion: string } | undefined;
      if (resumable === true) {
        const directory = path.slice(0, path.lastIndexOf("/")) || "/";
        const files = await readChannelFiles(client, target.id, directory, passwordHash);
        const source = files.find(file => file.name === name && file.kind === "file");
        if (!source) return fail("missing");
        const fileVersion = createHash("sha256").update(JSON.stringify([
          this.#serverAddress ?? host, target.id, path, source.size, source.modifiedAt,
        ])).digest("base64url");
        if (offset >= source.size && offset !== 0) return fail("invalid");
        if (offset !== 0 && msg.fileVersion !== fileVersion) return fail("invalid");
        metadata = { offset, size: source.size, fileVersion };
      }
      if (!online()) return;
      const info = await initChannelDownload(client, BigInt(target.id), path, passwordHash, offset);
      if (client !== this.#client) return;
      if (metadata && info.size !== BigInt(metadata.size)) return fail("unavailable");
      let registeredCancel: (() => boolean) | undefined;
      const url = offer({
        requestId,
        host,
        name,
        info,
        offset,
        online,
        bandwidth: this.#channelTransferBandwidth,
        reportTransfer: (status, loaded, size) => {
          if (status !== "running" && registeredCancel &&
              this.#channelDownloadCancels.get(requestId) === registeredCancel) {
            this.#channelDownloadCancels.delete(requestId);
          }
          if (online()) this.send({ type: "channelDownloadTransfer", requestId, status, loaded, size });
        },
        registerCancel: cancel => {
          if (!online() || this.#channelDownloadCancels.has(requestId)) return false;
          registeredCancel = cancel;
          this.#channelDownloadCancels.set(requestId, cancel);
          return true;
        },
      });
      this.send({
        type: "prepareChannelDownloadResult",
        requestId,
        url,
        tracking: true,
        ...metadata,
        ...(registeredCancel ? { cancellable: true } : {}),
      });
    } catch (error) {
      if (client === this.#client) {
        const code = msg.type === "prepareChannelUpload" ? undefined : channelFileErrorCode(error);
        fail(classifyChannelFileError(error), code);
      }
    }
  }

  #prepareChannelUpload(msg: Extract<ClientMessage, { type: "prepareChannelUpload" }>,
    client: Client, host: string, passwordHash: string, online: () => boolean): void {
    const { target, requestId, path, size } = msg;
    const fail = (fileError: ChannelFileFailure) => this.send({ type: "prepareChannelUploadResult", requestId, fileError });
    if (!Number.isSafeInteger(size) || size < 0) return fail("invalid");
    const offer = this.#transport.offerChannelUpload;
    if (!offer || !isIP(host)) return fail("unavailable");
    if (msg.uploadId !== undefined && (msg.resumable !== true || typeof msg.uploadId !== "string" ||
        !/^[\w-]{24}$/.test(msg.uploadId))) return fail("invalid");
    const uploadId = msg.resumable === true ? msg.uploadId ?? randomBytes(18).toString("base64url") : undefined;
    const checkpoint = msg.uploadId === undefined ? undefined : this.#pausedChannelUploads.get(msg.uploadId);
    if (msg.uploadId !== undefined && (!checkpoint || checkpoint.client !== client || checkpoint.path !== path ||
        checkpoint.channelId !== target.id || checkpoint.size !== size)) return fail("invalid");
    const offset = checkpoint?.offset ?? 0;
    const canStopTransfer = () => client.status === 2;
    const directory = target.id === "0" ? "/icons" : path.slice(0, path.lastIndexOf("/")) || "/";
    const name = path.slice(path.lastIndexOf("/") + 1);
    const readFile = async () => (await readChannelFiles(client, target.id, directory, passwordHash))
      .find(file => file.kind === "file" && file.name === name);
    const stop = (info: { serverFileTransferID: number }, preserve: boolean) => client.execCommand(buildCommand("ftstop", {
      serverftfid: String(info.serverFileTransferID), delete: preserve ? "0" : "1",
    }), 4_000);
    const requireCheckpoint = async (saved: PausedChannelUpload) => {
      const current = await readFile();
      if (!online() || current?.size !== saved.offset || current.modifiedAt !== saved.modifiedAt) {
        throw new Error("The paused TeamSpeak upload changed");
      }
    };
    let control: ActiveChannelUpload | undefined;
    const url = offer({
      host, size, offset, online, bandwidth: this.#channelTransferBandwidth,
      start: async () => {
        if (!checkpoint || !uploadId) return initChannelUpload(client, BigInt(target.id), path, passwordHash, BigInt(size), false);
        await requireCheckpoint(checkpoint);
        if (this.#pausedChannelUploads.get(uploadId) !== checkpoint) throw new Error("Upload checkpoint already used");
        this.#pausedChannelUploads.delete(uploadId);
        let info;
        try {
          info = await initChannelUpload(client, BigInt(target.id), path, passwordHash, BigInt(size), true);
        } catch (error) {
          if (online() && error instanceof ServerError && error.id === "781") this.#pausedChannelUploads.set(uploadId, checkpoint);
          throw error;
        }
        try {
          await requireCheckpoint(checkpoint);
        } catch (error) {
          if (online()) await stop(info, true).catch(() => {});
          throw error;
        }
        return info;
      },
      async verify() {
        for (let attempt = 0; attempt < 4 && online(); attempt++) {
          if ((await readFile())?.size === size) return;
          await delay(100);
        }
        throw new Error("TeamSpeak did not confirm the uploaded file");
      },
      async abort(info, preserve) {
        if (canStopTransfer()) await stop(info, Boolean(preserve) || !online() && Boolean(uploadId));
      },
      ...(uploadId ? {
        registerPause: (pause: () => boolean) => {
          if (!online() || this.#channelUploadPauses.has(requestId)) {
            throw new Error("Upload request no longer available");
          }
          let settle!: () => void;
          const settled = new Promise<void>(resolve => { settle = resolve; });
          control = { id: uploadId, pause, discarded: false, settled, settle };
          this.#channelUploadPauses.set(requestId, control);
        },
        paused: async (info) => {
          if (!canStopTransfer()) throw new Error("TeamSpeak disconnected during upload pause");
          await stop(info, true);
          if (!online()) throw new Error("TeamSpeak disconnected during upload pause");
          const partial = await readFile();
          if (!online() || !partial || partial.size < offset || partial.size > size) {
            throw new Error("TeamSpeak did not confirm the partial upload");
          }
          if (partial.size < size && !control?.discarded) {
            if (this.#pausedChannelUploads.size >= MAX_PAUSED_CHANNEL_UPLOADS) {
              const oldest = this.#pausedChannelUploads.keys().next().value;
              if (oldest !== undefined) this.#pausedChannelUploads.delete(oldest);
            }
            this.#pausedChannelUploads.set(uploadId, {
              client, channelId: target.id, path, size, offset: partial.size, modifiedAt: partial.modifiedAt,
            });
          }
          return partial.size;
        },
        report: (status, loaded, fileError) => {
          if (status !== "running") {
            control?.settle();
            if (control && this.#channelUploadPauses.get(requestId) === control) {
              this.#channelUploadPauses.delete(requestId);
            }
          }
          if (online()) this.send({ type: "channelUploadTransfer", requestId, status, loaded, size, fileError });
        },
      } satisfies Partial<ChannelUpload> : {}),
    });
    this.send({ type: "prepareChannelUploadResult", requestId, url, ...(uploadId ? { uploadId, offset } : {}) });
  }

  #pauseChannelUpload(requestId: number): void {
    if (!Number.isSafeInteger(requestId)) return;
    if (!this.#channelUploadPauses.get(requestId)?.pause()) {
      this.send({ type: "channelUploadTransfer", requestId, status: "pauseRejected", loaded: 0, size: 0 });
    }
  }

  #discardPausedChannelUpload(uploadId: string): void {
    if (typeof uploadId !== "string") return;
    this.#pausedChannelUploads.delete(uploadId);
    for (const control of this.#channelUploadPauses.values()) {
      if (control.id === uploadId) control.discarded = true;
    }
  }

  async #itemDetails(msg: Extract<ClientMessage, { type: "itemDetails" }>): Promise<void> {
    const client = this.#client;
    if (!client || !Number.isSafeInteger(msg.requestId)) return;
    await this.#waitForChannelMoveGate(client);
    if (client !== this.#client) return;
    await this.#clientReconcile?.promise;
    if (client !== this.#client) return;
    // Talk prompts and moderation follow the live channel roster. Opening them
    // must not issue clientinfo and group queries for every pending speaker.
    const talkPowerOnly = msg.talkPowerOnly === true && msg.target?.kind === "member";
    const { channel, member, detailAvailable } = talkPowerOnly
      ? { ...this.#workspaceEntry(msg.target), detailAvailable: false }
      : await this.#workspaceData(client, msg.target);
    if (client !== this.#client) return;
    const channelPermissionRows = channel && msg.target?.kind === "channel" && msg.includePermissions
      ? readChannelPermissionRows(client, channel.id)
      : undefined;
    const neededJoinPower = channel && channelPermissionRows
      ? await readChannelNeededJoinPower(client, channel.id, channelPermissionRows).catch(error => {
        console.warn(
          "[workspace] channel needed join power unavailable:",
          error instanceof Error ? error.message : String(error),
        );
        return undefined;
      })
      : undefined;
    if (client !== this.#client) return;
    const detailChannel = channel && msg.target?.kind === "channel"
      ? { ...channel, neededJoinPower: neededJoinPower?.value ?? channel.neededJoinPower ?? 0 }
      : channel;
    const permissionsAvailable = msg.target?.kind === "server"
      ? msg.target.id === "0"
      : msg.target?.kind === "channel" ? Boolean(detailChannel) : Boolean(member);
    const permissions = msg.includePermissions === true && permissionsAvailable
      ? await workspacePermissions(client, detailChannel, member, this.#ownChannel(client), {
        talkPowerOnly,
        channelPermissionRows,
        channels: this.#channels,
        clients: this.#clients.values(),
        fileTransfer: this.#serverInfoCache?.capabilityExtensions?.includes("HTTPFT") === true,
        ...(this.#serverInfoCache?.codecEncryptionMode === undefined
          ? {}
          : { codecEncryptionMode: this.#serverInfoCache.codecEncryptionMode }),
        ...(neededJoinPower === undefined
          ? {}
          : {
            neededJoinPower: neededJoinPower.value,
            ...(neededJoinPower.permissionId === undefined
              ? {}
              : { neededJoinPowerPermissionId: neededJoinPower.permissionId }),
          }),
      }, msg.target)
      : undefined;
    if (client !== this.#client) return;
    this.send({
      type: "itemDetails", target: msg.target, requestId: msg.requestId, detailAvailable, permissions,
      channel: msg.target?.kind === "channel" ? detailChannel : undefined,
      client: member,
    });
  }

  async #itemAction(msg: Extract<ClientMessage, { type: "itemAction" }>): Promise<void> {
    const client = this.#client;
    if (!client || !Number.isSafeInteger(msg.requestId)) return;
    const reply = { type: "itemActionResult" as const, target: msg.target, requestId: msg.requestId, action: msg.action };
    try {
      await this.#clientReconcile?.promise;
      if (client !== this.#client) return;
      await this.#restoreSelfCommanderTarget(client, msg);
      if (client !== this.#client) return;
      const { channel, member } = await this.#workspaceData(client, msg.target);
      if (client !== this.#client) return;
      const talkPowerDecision = msg.action === "grantTalkPower" ||
        msg.action === "rejectTalkPower";
      const selectedTalkPowerRequest = talkPowerDecision && member
        ? {
            id: member.id,
            uid: member.uid,
            cid: member.cid,
            talkRequest: member.talkRequest,
          }
        : undefined;
      const targetAvailable = msg.target?.kind === "server"
        ? msg.target.id === "0"
        : msg.target?.kind === "channel" ? Boolean(channel) : Boolean(member);
      if (!targetAvailable) throw new Error("This TeamSpeak item is no longer visible");
      const ownChannel = this.#ownChannel(client);
      const channelPermissionRows = channel && msg.target.kind === "channel" &&
        msg.action === "editChannel" && msg.channelEdit &&
        Object.hasOwn(msg.channelEdit, "neededJoinPower")
        ? readChannelPermissionRows(client, channel.id)
        : undefined;
      const needsJoinPowerSnapshot = channel && channelPermissionRows
        ? await readChannelNeededJoinPower(client, channel.id, channelPermissionRows)
        : undefined;
      if (client !== this.#client) return;
      const workspaceContext = {
        channelPermissionRows,
        talkPowerOnly: talkPowerDecision || msg.action === "requestTalkPower" || msg.action === "cancelTalkPower",
        channels: this.#channels,
        clients: this.#clients.values(),
        fileTransfer: this.#serverInfoCache?.capabilityExtensions?.includes("HTTPFT") === true,
        ...(this.#serverInfoCache?.codecEncryptionMode === undefined
          ? {}
          : { codecEncryptionMode: this.#serverInfoCache.codecEncryptionMode }),
        ...(needsJoinPowerSnapshot === undefined
          ? {}
          : {
            neededJoinPower: needsJoinPowerSnapshot.value,
            ...(needsJoinPowerSnapshot.permissionId === undefined
              ? {}
              : { neededJoinPowerPermissionId: needsJoinPowerSnapshot.permissionId }),
          }),
      };
      const permissions = await workspacePermissions(
        client,
        channel,
        member,
        ownChannel,
        workspaceContext,
        msg.target,
      );
      const { actions, groups } = permissions;
      if (client !== this.#client) return;
      await this.#restoreSelfCommanderTarget(client, msg);
      if (client !== this.#client) return;
      const current = this.#workspaceEntry(msg.target);
      const currentAvailable = msg.target.kind === "server"
        ? msg.target.id === "0"
        : msg.target.kind === "channel"
          ? Boolean(current.channel)
          : Boolean(current.member && current.member.uid === member?.uid);
      if (!currentAvailable) {
        throw new Error("This TeamSpeak item is no longer visible");
      }
      if (talkPowerDecision) {
        const selected = selectedTalkPowerRequest;
        const currentRequest = current.member?.talkRequest;
        if (
          msg.target.kind !== "member" ||
          !selected ||
          !msg.target.uid ||
          msg.target.uid !== selected.uid ||
          !hasPendingTalkPowerRequest(selected.talkRequest) ||
          (msg.value !== undefined && msg.value !== String(selected.talkRequest)) ||
          !/^[1-9]\d{0,19}$/.test(selected.cid) ||
          selected.cid !== ownChannel ||
          this.#ownChannel(client) !== ownChannel ||
          !current.member ||
          current.member.id !== selected.id ||
          current.member.uid !== selected.uid ||
          current.member.cid !== selected.cid ||
          currentRequest !== selected.talkRequest ||
          !hasPendingTalkPowerRequest(currentRequest)
        ) {
          throw new Error("The Talk Power request changed or the selected member is unavailable");
        }
      }
      // NeededPermissions can lag behind a group assignment. Channel Commander
      // only ever changes this connection's own client, so let TS3 remain the
      // authority instead of rejecting against a stale permission snapshot.
      const authoritativeSelfCommanderAction =
        msg.action === "toggleChannelCommander" &&
        msg.target.kind === "member" &&
        member?.isSelf === true &&
        member.id === msg.target.id;
      if (!actions.includes(msg.action) && !authoritativeSelfCommanderAction) {
        throw new Error("This TeamSpeak operation is not available for the current permissions");
      }
      if (msg.action === "assignServerGroup" || msg.action === "unassignServerGroup" || msg.action === "setChannelGroup") {
        const options = msg.action === "setChannelGroup" ? groups?.channel : groups?.server;
        const choice = options?.find(group => group.id === msg.value);
        const removing = msg.action === "unassignServerGroup";
        const resettingChannelGroup = msg.action === "setChannelGroup" &&
          msg.value === groups?.defaultChannelGroupId;
        const allowed = msg.action === "setChannelGroup"
          ? resettingChannelGroup
            ? groups?.canResetChannelGroup === true
            : choice?.allowed === true
          : choice?.allowed === true && choice.selected === removing;
        if (!allowed) throw new Error("This TeamSpeak group operation is not available");
        if (msg.target.kind !== "member" || !msg.target.uid || !member?.dbId || !current.member ||
            (current.member.dbId && current.member.dbId !== member.dbId) || current.member.cid !== member.cid) {
          throw new Error("The selected member changed while TeamSpeak checked permissions");
        }
      }
      if (msg.action === "moveMemberHere" && ownChannel !== this.#ownChannel(client)) throw new Error("The active TeamSpeak channel changed");
      const actionResult = await executeWorkspaceAction(
        client,
        msg,
        ownChannel,
        member,
        permissions,
        workspaceContext,
      );
      if (msg.action === "editChannel" && actionResult && "propertyErrors" in actionResult) {
        const channelEditResult = actionResult;
        const refreshed = await this.#workspaceData(client, msg.target);
        if (client !== this.#client) return;
        if (!refreshed.detailAvailable) {
          channelEditResult.propertyErrors.push({
            field: "flush",
            message: "Channel properties were updated, but the server state could not be refreshed",
          });
          channelEditResult.outcomeUnknown = true;
        }
        const firstError = channelEditResult.propertyErrors[0];
        if (firstError) {
          this.send({
            ...reply,
            channelEditResult,
            error: firstError.message,
            ...(firstError.code === undefined ? {} : { code: firstError.code }),
            ...(channelEditResult.outcomeUnknown ? { outcomeUnknown: true } : {}),
          });
        } else {
          this.send({ ...reply, channelEditResult });
        }
        return;
      }
      if (msg.action === "banMember" && actionResult && "baseSucceeded" in actionResult) {
        if (client === this.#client) {
          this.send({ ...reply, banMemberResult: actionResult });
        }
        return;
      }
      if (client === this.#client) this.send(reply);
    } catch (error) {
      if (client === this.#client) {
        const outcomeUnknown = error instanceof BanOutcomeUnknownError;
        this.send({
          ...reply,
          error: error instanceof Error ? error.message : String(error),
          code: error instanceof ServerError ? Number(error.id) : undefined,
          ...(outcomeUnknown ? { outcomeUnknown: true } : {}),
          ...(msg.action === "banMember"
            ? {
              banMemberResult: {
                baseSucceeded: false,
                identityRules: [],
                ...(outcomeUnknown ? { outcomeUnknown: true as const } : {}),
              },
            }
            : {}),
        });
      }
    }
  }

  async #treeDrop(msg: Extract<ClientMessage, { type: "treeDrop" }>): Promise<void> {
    const client = this.#client;
    if (!client || !Number.isSafeInteger(msg.requestId)) return;
    const reply = { type: "treeDropResult" as const, requestId: msg.requestId };
    let moved = 0;
    let failed = 0;
    const progress = (
      kind: "channel" | "member",
      id: string | number,
      error?: unknown,
    ): void => {
      if (client !== this.#client) return;
      this.send({
        type: "treeDropProgress",
        requestId: msg.requestId,
        kind,
        id,
        moved,
        failed,
        ...(error === undefined ? {} : {
          error: error instanceof Error ? error.message : String(error),
          ...(error instanceof ServerError ? { code: Number(error.id) } : {}),
        }),
      });
    };
    const isChannel = (id: unknown): id is string => typeof id === "string" && /^[1-9]\d{0,19}$/.test(id);
    try {
      const { destination, members, placement = "inside", channels = [] } = msg;
      if (!isChannel(destination) || !Array.isArray(members) || !Array.isArray(channels) ||
          members.length + channels.length > 25 || !["inside", "before", "after"].includes(placement)) {
        throw new Error("Invalid TeamSpeak drop");
      }
      const target = this.#channels.get(destination);
      if (!target || !channels.every(isChannel) || channels.includes(destination)) throw new Error("Invalid TeamSpeak channel");
      const chosen = new Set(channels);
      const selected = channels.map(id => this.#channels.get(id));
      if (chosen.size !== channels.length || selected.some(channel => !channel)) throw new Error("A selected channel is no longer visible");
      const parentID = placement === "inside" ? destination : target.parentID;
      const allowedOrders = new Set([target.order ?? "0"]);
      const checkDestination = () => {
        const current = this.#channels.get(destination);
        if (!current) throw new Error("The destination channel is no longer visible");
        if (placement !== "inside" && (current.parentID !== parentID || !allowedOrders.has(current.order ?? "0"))) {
          throw new Error("The destination channel changed while moving the selection");
        }
        const seen = new Set<string>();
        for (let parent = parentID; parent !== "0" && !seen.has(parent); parent = this.#channels.get(parent)?.parentID ?? "0") {
          if (chosen.has(parent)) throw new Error("A channel cannot be moved inside its own subtree");
          seen.add(parent);
        }
        return current;
      };
      if (channels.length) checkDestination();
      const movingMembers = new Map<number, ClientEntry>();
      for (const source of members) {
        const member = source && this.#clients.get(source.id);
        if (!member || member.type !== 0 || member.uid !== source.uid) throw new Error("A selected member is no longer visible");
        if (member.cid !== destination) movingMembers.set(member.id, member);
      }
      let order = placement === "after" ? target.id : placement === "before" ? target.order ?? "0" : "0";
      for (const previous = new Set<string>(); chosen.has(order) && !previous.has(order); order = this.#channels.get(order)?.order ?? "0") {
        previous.add(order);
      }
      if (chosen.has(order)) throw new Error("Invalid TeamSpeak channel order");
      for (const channel of selected) {
        if (!channel) continue;
        if (client !== this.#client) return;
        try {
          const activeDestination = checkDestination();
          const source = this.#channels.get(channel.id);
          if (!source) throw new Error("A selected channel is no longer visible");
          if (activeDestination.order === source.id) allowedOrders.add(source.order ?? "0");
          if (placement === "before") allowedOrders.add(source.id);
          if (source.parentID === parentID) {
            if (source.order !== order) {
              await client.execCommand(buildCommand("channeledit", { cid: source.id, channel_order: order }), 4000);
            }
          } else {
            await client.execCommand(buildCommand("channelmove", { cid: source.id, cpid: parentID, order }), 4000);
          }
          order = channel.id;
          moved++;
          progress("channel", channel.id);
        } catch (error) {
          failed++;
          progress("channel", channel.id, error);
        }
      }
      for (const member of movingMembers.values()) {
        if (client !== this.#client) return;
        try {
          if (!this.#channels.has(destination)) throw new Error("The destination channel is no longer visible");
          if (this.#clients.get(member.id)?.uid !== member.uid) throw new Error("A selected member is no longer visible");
          await clientMove(client, member.id, BigInt(destination));
          moved++;
          progress("member", member.id);
        } catch (error) {
          failed++;
          progress("member", member.id, error);
        }
      }
      if (client === this.#client) this.send({ ...reply, moved, failed });
    } catch (error) {
      if (client === this.#client) this.send({
        ...reply, moved, failed, error: error instanceof Error ? error.message : String(error),
        code: error instanceof ServerError ? Number(error.id) : undefined,
      });
    }
  }
  #queueAudioState(
    state: Partial<Record<
      "client_input_muted"
      | "client_output_muted"
      | "client_is_recording"
      | "client_input_hardware"
      | "client_output_hardware",
      unknown
    >>,
    requestId?: number,
  ): Promise<void> {
    const client = this.#client;
    const reply = (error?: string): void => {
      if (!Number.isSafeInteger(requestId)) return;
      this.send({
        type: "audioStateResult",
        requestId: requestId as number,
        ...(error ? { error } : {}),
      });
    };
    if (!client) {
      reply("Not connected to a TeamSpeak server");
      return Promise.resolve();
    }
    const fields = [
      "client_input_muted",
      "client_output_muted",
      "client_is_recording",
      "client_input_hardware",
      "client_output_hardware",
    ] as const;
    const update: Record<string, string> = {};
    let requested = false;
    for (const field of fields) {
      if (!Object.hasOwn(state, field)) continue;
      requested = true;
      const value = state[field];
      if (typeof value !== "boolean") {
        reply("Invalid audio state update");
        return Promise.resolve();
      }
      update[field] = value ? "1" : "0";
    }
    if (!requested) {
      reply("No audio state fields were supplied");
      return Promise.resolve();
    }
    const operation = this.#audioStateSync.then(async () => {
      if (client !== this.#client) {
        reply("TeamSpeak connection changed before the audio state update completed");
        return;
      }
      try {
        await client.execCommand(buildCommand("clientupdate", update), 3000);
      } catch (error) {
        reply(error instanceof Error ? error.message : String(error));
        return;
      }
      if (client === this.#client) reply();
      else reply("TeamSpeak connection changed before the audio state update completed");
    });
    this.#audioStateSync = operation.catch(() => {});
    return operation.catch(() => {});
  }

  #queueAwayState({
    requestId,
    away,
    message,
  }: Extract<ClientMessage, { type: "setAway" }>): Promise<void> {
    if (!Number.isSafeInteger(requestId)) return Promise.resolve();
    const failureMessages: Record<AwayFailure, string> = {
      invalid: "Invalid away state update",
      denied: "The TeamSpeak server denied the away state update",
      timeout: "The TeamSpeak server did not confirm the away state update in time",
      disconnected: "The TeamSpeak connection changed before the away state update completed",
      unavailable: "The away state update could not be sent",
    };
    const reply = (failure?: AwayFailure, code?: number): void => {
      this.send({
        type: "setAwayResult",
        requestId,
        ...(failure ? { failure, error: failureMessages[failure] } : {}),
        ...(code === undefined ? {} : { code }),
      });
    };
    if (
      typeof away !== "boolean" ||
      (message !== undefined && (typeof message !== "string" || message.length > 80))
    ) {
      reply("invalid");
      return Promise.resolve();
    }
    const client = this.#client;
    if (!client) {
      reply("disconnected");
      return Promise.resolve();
    }
    const update: Record<string, string> = {
      client_away: away ? "1" : "0",
    };
    // Away messages are bounded by the native 80-character input. An absent
    // message leaves the server value unchanged, while an empty message clears it.
    if (away && message !== undefined) update.client_away_message = message;
    const operation = this.#audioStateSync.then(async () => {
      if (client !== this.#client) {
        reply("disconnected");
        return;
      }
      try {
        await client.execCommand(buildCommand("clientupdate", update), 3000);
      } catch (error) {
        if (client !== this.#client) {
          reply("disconnected");
          return;
        }
        const failure = awayUpdateFailure(error);
        reply(
          failure,
          error instanceof ServerError ? Number(error.id) : undefined,
        );
        return;
      }
      if (client === this.#client) reply();
      else reply("disconnected");
    });
    this.#audioStateSync = operation.catch(() => {});
    return operation.catch(() => {});
  }

  async #setNickname({ nickname, requestId }: Extract<ClientMessage, { type: "setNickname" }>): Promise<void> {
    if (!Number.isSafeInteger(requestId)) return;
    const value = typeof nickname === "string" ? nickname.trim() : "";
    if (!value) throw new Error("A nickname is required");
    if (value.length > 30) throw new Error("A nickname can contain at most 30 characters");
    const client = this.#client;
    if (!client) throw new Error("Not connected to a TeamSpeak server");
    if (value === this.#clients.get(client.clientID())?.nickname) {
      this.send({ type: "setNicknameResult", requestId, nickname: value });
      return;
    }
    await client.execCommand(buildCommand("clientupdate", { client_nickname: value }), 3000);
    if (client === this.#client) this.send({ type: "setNicknameResult", requestId, nickname: value });
  }

  async #join({ cid, password, requestId }: Extract<ClientMessage, { type: "join" }>): Promise<void> {
    const client = this.#client;
    if (!client) throw new Error("Not connected to a TeamSpeak server");
    const moveGate = this.#trackChannelMove(client, requestId);
    try {
      const moveConfirmation = this.#waitForClientMoveEvent(client, cid);
      // The voice-client move command expects the TS3 password digest.
      const channelPassword = hashChannelPassword(password ?? "");
      try {
        await clientMove(client, client.clientID(), BigInt(cid), channelPassword);
      } catch (error) {
        this.#settleClientMoveConfirmation(
          moveConfirmation,
          error instanceof Error ? error : new Error(String(error)),
        );
        throw error;
      }
      const confirmationError = await moveConfirmation.promise;
      if (confirmationError) throw confirmationError;
      if (client === this.#client) this.send({ type: "joined", cid, requestId });
    } finally {
      this.#clearChannelMoveGate(moveGate);
    }
  }

  #cancelChannelDownload(requestId: number): void {
    if (!Number.isSafeInteger(requestId)) return;
    const cancel = this.#channelDownloadCancels.get(requestId);
    if (!cancel) return;
    if (!cancel()) this.#channelDownloadCancels.delete(requestId);
  }

  #setChannelTransferLimits(msg: Extract<ClientMessage, { type: "setChannelTransferLimits" }>): void {
    if (!Number.isSafeInteger(msg.requestId)) return;
    if (!isValidChannelTransferBps(msg.uploadBps) || !isValidChannelTransferBps(msg.downloadBps)) {
      this.send({
        type: "setChannelTransferLimitsResult",
        requestId: msg.requestId,
        error: "Channel transfer limits must be 0 or between 1048576 and 26843545600 bytes per second",
      });
      return;
    }
    this.#channelTransferBandwidth.setLimits({ uploadBps: msg.uploadBps, downloadBps: msg.downloadBps });
    this.send({
      type: "setChannelTransferLimitsResult",
      requestId: msg.requestId,
      ...this.#channelTransferBandwidth.limits,
    });
  }

  async #memberMessage(msg: Extract<ClientMessage, { type: "chat" | "poke" }>): Promise<void> {
    const { requestId, message } = msg;
    const client = this.#client;
    // Existing chat tabs and older clients use uncorrelated messages.
    if (requestId === undefined) {
      if (!client) return;
      if (msg.type === "poke") await poke(client, msg.clid, message);
      else await sendTextMessage(client, msg.targetMode, BigInt(msg.target), message);
      return;
    }
    if (!Number.isSafeInteger(requestId)) return;
    try {
      if (!client || client.status !== 2) throw new Error("Not connected to TeamSpeak");
      const clid = msg.type === "poke" ? msg.clid : Number(msg.target);
      const member = this.#clients.get(clid);
      if (!member || member.type !== 0 || member.isSelf || !msg.uid || member.uid !== msg.uid) {
        throw new Error("The TeamSpeak member is no longer available");
      }
      if (typeof message !== "string" || message.length > (msg.type === "poke" ? 100 : 8192)) {
        throw new Error("Invalid TeamSpeak message");
      }
      if (msg.type === "poke") {
        await poke(client, clid, message);
      } else {
        if (msg.targetMode !== 1) throw new Error("Invalid private message target");
        await client.execCommand(buildCommand("sendtextmessage", {
          targetmode: "1", target: String(clid), msg: message,
        }), 10000);
      }
      if (this.#client === client) this.send({ type: "memberMessageResult", requestId });
    } catch (error) {
      if (this.#client === client) this.send({
        type: "memberMessageResult", requestId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  #toClientEntry(info: { id: number; nickname: string; uid: string; channelID: bigint; type: number; serverGroups: string[] }, selfId: number, unescapeNick: boolean): ClientEntry {
    return {
      id: info.id,
      nickname: unescapeNick ? tsUnescape(info.nickname) : info.nickname,
      cid: info.channelID.toString(),
      uid: info.uid,
      type: info.type,
      serverGroups: info.serverGroups,
      isSelf: info.id === selfId,
      talking: false,
    };
  }

  async disconnect(): Promise<void> {
    this.#pendingConnect?.abort();
    this.#pendingConnect = undefined;
    if (this.#disconnecting) return this.#disconnecting;
    this.#avatarOperations.invalidate();
    this.#stopPermissionGroupsWatch();
    const client = this.#client;
    if (client) {
      this.#releaseChannelMoveGates(client);
      this.#rejectPendingClientMoves(client, "TeamSpeak disconnected before the channel move completed");
    }
    this.#client = null;
    this.#neededPermissions = undefined;
    this.#privilegeKeyPromptClient = undefined;
    this.#audioStateSync = Promise.resolve();
    this.#resetSubscribeAllState();
    this.#visibleClients.clear();
    this.#pendingClientPatches.clear();
    const uploads = [...this.#channelUploadPauses.values()];
    this.#channelDownloadCancels.clear();
    this.#channelUploadPauses.clear();
    this.#pausedChannelUploads.clear();
    this.#whisper = null;
    this.#voiceSequenceFrames = false;
    this.#talkActivity?.clearAll();
    this.#talkActivity = undefined;
    this.#resetNativeTalkControl();
    this.#detachWhisperReceiver?.();
    this.#detachWhisperReceiver = undefined;
    for (const upload of uploads) {
      upload.discarded = true;
      upload.pause();
    }
    this.#channelTransferBandwidth.cancelPending();
    if (!client) return;
    this.#disconnecting = (async () => {
      if (uploads.length > 0) {
        await Promise.race([Promise.all(uploads.map(upload => upload.settled)), delay(4_500, undefined, { ref: false })]);
      }
      try {
        await client.disconnect();
      } catch {
        // best-effort
      }
    })();
    try { await this.#disconnecting; }
    finally { this.#disconnecting = null; }
  }

  close(): void {
    this.#abortIdentityUpgrade();
    this.#avatarOperations.invalidate();
    this.#closed = true;
    void this.disconnect();
  }
}
