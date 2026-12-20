import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand, parseCommand } from "@honeybbq/teamspeak-client/command";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import { reportedConnectionInfo } from "./connection-info-reporter.js";

/**
 * The connection metrics returned by TeamSpeak's ClientLib and ServerQuery
 * definitions. A field is present only when the server sent a usable value.
 */
export const CONNECTION_INFO_STAT_KEYS = [
  "packetLossInSpeech",
  "packetLossInKeepalive",
  "packetLossInControl",
  "packetLossInTotal",
  "packetLossOutSpeech",
  "packetLossOutKeepalive",
  "packetLossOutControl",
  "packetLossOutTotal",
  "packetLossSpeech",
  "packetLossKeepalive",
  "packetLossControl",
  "packetLossTotal",
  "pingMs",
  "pingDeviationMs",
  "idleTimeMs",
  "connectedTimeMs",
  "bytesReceivedSpeech",
  "bytesReceivedKeepalive",
  "bytesReceivedControl",
  "bytesReceivedTotal",
  "bytesSentSpeech",
  "bytesSentKeepalive",
  "bytesSentControl",
  "bytesSentTotal",
  "packetsReceivedSpeech",
  "packetsReceivedKeepalive",
  "packetsReceivedControl",
  "packetsReceivedTotal",
  "packetsSentSpeech",
  "packetsSentKeepalive",
  "packetsSentControl",
  "packetsSentTotal",
  "bandwidthReceivedLastSecondSpeech",
  "bandwidthReceivedLastSecondKeepalive",
  "bandwidthReceivedLastSecondControl",
  "bandwidthReceivedLastSecondTotal",
  "bandwidthSentLastSecondSpeech",
  "bandwidthSentLastSecondKeepalive",
  "bandwidthSentLastSecondControl",
  "bandwidthSentLastSecondTotal",
  "bandwidthReceivedLastMinuteSpeech",
  "bandwidthReceivedLastMinuteKeepalive",
  "bandwidthReceivedLastMinuteControl",
  "bandwidthReceivedLastMinuteTotal",
  "bandwidthSentLastMinuteSpeech",
  "bandwidthSentLastMinuteKeepalive",
  "bandwidthSentLastMinuteControl",
  "bandwidthSentLastMinuteTotal",
  "fileTransferBandwidthIn",
  "fileTransferBandwidthOut",
  "clientIpAddress",
  "clientPort",
  "serverIpAddress",
  "serverPort",
] as const;

export type ConnectionInfoStatKey = (typeof CONNECTION_INFO_STAT_KEYS)[number];

export interface ConnectionInfoMember {
  id: number;
  uid?: string;
  nickname?: string;
  dbId?: string;
  type?: number;
  platform?: string;
  version?: string;
  self?: boolean;
}

export interface ConnectionInfoReadOptions {
  serverAddress?: string;
  serverPort?: number;
}

export interface ConnectionInfo {
  schemaVersion: 1;
  collectedAt: number;
  target: {
    clid: number;
    uid: string;
    nickname: string;
    databaseId: string | null;
  };
  client: {
    type: number | null;
    platform: string | null;
    version: string | null;
    country: string | null;
  };
  /** Numeric values are kept as protocol strings so 64-bit counters stay exact. */
  stats: Partial<Record<ConnectionInfoStatKey, string>>;
  unavailable: ConnectionInfoStatKey[];
}

/**
 * The native ServerConnectionInfo request returns the own client connection
 * from the server's perspective. The status bar only consumes this subset,
 * while the raw numeric values remain protocol strings for exact counters.
 */
export const SERVER_CONNECTION_INFO_STAT_KEYS = [
  "pingMs",
  "pingDeviationMs",
  "idleTimeMs",
  "connectedTimeMs",
  "packetLossInTotal",
  "packetLossOutSpeech",
  "packetLossOutTotal",
  "bytesReceivedTotal",
  "bytesSentTotal",
  "packetsReceivedTotal",
  "packetsSentTotal",
  "bandwidthReceivedLastSecondTotal",
  "bandwidthSentLastSecondTotal",
  "bandwidthReceivedLastMinuteTotal",
  "bandwidthSentLastMinuteTotal",
  "fileTransferBandwidthIn",
  "fileTransferBandwidthOut",
  "clientIpAddress",
  "clientPort",
  "serverIpAddress",
  "serverPort",
] as const satisfies readonly ConnectionInfoStatKey[];

export type ServerConnectionInfoStatKey =
  (typeof SERVER_CONNECTION_INFO_STAT_KEYS)[number];

export type ServerConnectionInfoSource =
  | "serverRequestConnectionInfo"
  | "memberConnectionInfo";

export interface ServerConnectionInfo {
  schemaVersion: 1;
  collectedAt: number;
  source: ServerConnectionInfoSource;
  target: ConnectionInfo["target"];
  stats: Partial<Record<ServerConnectionInfoStatKey, string>>;
  unavailable: ServerConnectionInfoStatKey[];
}

const numericSources = [
  ["pingMs", "connection_ping"],
  ["pingDeviationMs", "connection_ping_deviation"],
  ["connectedTimeMs", "connection_connected_time"],
  ["bytesReceivedSpeech", "connection_bytes_received_speech"],
  ["bytesReceivedKeepalive", "connection_bytes_received_keepalive"],
  ["bytesReceivedControl", "connection_bytes_received_control"],
  ["bytesReceivedTotal", "connection_bytes_received_total"],
  ["bytesSentSpeech", "connection_bytes_sent_speech"],
  ["bytesSentKeepalive", "connection_bytes_sent_keepalive"],
  ["bytesSentControl", "connection_bytes_sent_control"],
  ["bytesSentTotal", "connection_bytes_sent_total"],
  ["packetsReceivedSpeech", "connection_packets_received_speech"],
  ["packetsReceivedKeepalive", "connection_packets_received_keepalive"],
  ["packetsReceivedControl", "connection_packets_received_control"],
  ["packetsReceivedTotal", "connection_packets_received_total"],
  ["packetsSentSpeech", "connection_packets_sent_speech"],
  ["packetsSentKeepalive", "connection_packets_sent_keepalive"],
  ["packetsSentControl", "connection_packets_sent_control"],
  ["packetsSentTotal", "connection_packets_sent_total"],
  ["packetLossSpeech", "connection_packetloss_speech"],
  ["packetLossKeepalive", "connection_packetloss_keepalive"],
  ["packetLossControl", "connection_packetloss_control"],
  ["packetLossTotal", "connection_packetloss_total"],
  ["packetLossInSpeech", "connection_server2client_packetloss_speech"],
  ["packetLossInKeepalive", "connection_server2client_packetloss_keepalive"],
  ["packetLossInControl", "connection_server2client_packetloss_control"],
  ["packetLossInTotal", "connection_server2client_packetloss_total"],
  ["packetLossOutSpeech", "connection_client2server_packetloss_speech"],
  ["packetLossOutKeepalive", "connection_client2server_packetloss_keepalive"],
  ["packetLossOutControl", "connection_client2server_packetloss_control"],
  ["packetLossOutTotal", "connection_client2server_packetloss_total"],
  ["bandwidthReceivedLastSecondSpeech", "connection_bandwidth_received_last_second_speech"],
  ["bandwidthReceivedLastSecondKeepalive", "connection_bandwidth_received_last_second_keepalive"],
  ["bandwidthReceivedLastSecondControl", "connection_bandwidth_received_last_second_control"],
  ["bandwidthReceivedLastSecondTotal", "connection_bandwidth_received_last_second_total"],
  ["bandwidthSentLastSecondSpeech", "connection_bandwidth_sent_last_second_speech"],
  ["bandwidthSentLastSecondKeepalive", "connection_bandwidth_sent_last_second_keepalive"],
  ["bandwidthSentLastSecondControl", "connection_bandwidth_sent_last_second_control"],
  ["bandwidthSentLastSecondTotal", "connection_bandwidth_sent_last_second_total"],
  ["bandwidthReceivedLastMinuteSpeech", "connection_bandwidth_received_last_minute_speech"],
  ["bandwidthReceivedLastMinuteKeepalive", "connection_bandwidth_received_last_minute_keepalive"],
  ["bandwidthReceivedLastMinuteControl", "connection_bandwidth_received_last_minute_control"],
  ["bandwidthReceivedLastMinuteTotal", "connection_bandwidth_received_last_minute_total"],
  ["bandwidthSentLastMinuteSpeech", "connection_bandwidth_sent_last_minute_speech"],
  ["bandwidthSentLastMinuteKeepalive", "connection_bandwidth_sent_last_minute_keepalive"],
  ["bandwidthSentLastMinuteControl", "connection_bandwidth_sent_last_minute_control"],
  ["bandwidthSentLastMinuteTotal", "connection_bandwidth_sent_last_minute_total"],
  ["fileTransferBandwidthIn", "connection_filetransfer_bandwidth_received"],
  ["fileTransferBandwidthOut", "connection_filetransfer_bandwidth_sent"],
  ["clientPort", "connection_client_port"],
  ["serverPort", "connection_server_port"],
] as const satisfies readonly (readonly [ConnectionInfoStatKey, string])[];

const serverConnectionSources = [
  ["pingMs", "connection_ping"],
  ["pingDeviationMs", "connection_ping_deviation"],
  ["connectedTimeMs", "connection_connected_time"],
  ["packetLossInTotal", "connection_packetloss_total"],
  ["packetLossOutSpeech", "connection_client2server_packetloss_speech"],
  ["packetLossOutTotal", "connection_client2server_packetloss_total"],
  ["bytesReceivedTotal", "connection_bytes_received_total"],
  ["bytesSentTotal", "connection_bytes_sent_total"],
  ["packetsReceivedTotal", "connection_packets_received_total"],
  ["packetsSentTotal", "connection_packets_sent_total"],
  ["bandwidthReceivedLastSecondTotal", "connection_bandwidth_received_last_second_total"],
  ["bandwidthSentLastSecondTotal", "connection_bandwidth_sent_last_second_total"],
  ["bandwidthReceivedLastMinuteTotal", "connection_bandwidth_received_last_minute_total"],
  ["bandwidthSentLastMinuteTotal", "connection_bandwidth_sent_last_minute_total"],
  ["fileTransferBandwidthIn", "connection_filetransfer_bandwidth_received"],
  ["fileTransferBandwidthOut", "connection_filetransfer_bandwidth_sent"],
] as const satisfies readonly (readonly [ServerConnectionInfoStatKey, string])[];

const reportedServerConnectionSources = [
  ["pingDeviationMs", "connection_ping_deviation"],
  ["connectedTimeMs", "connection_connected_time"],
  ["packetLossInTotal", "connection_server2client_packetloss_total"],
  ["bytesReceivedTotal", "connection_bytes_received_total"],
  ["bytesSentTotal", "connection_bytes_sent_total"],
  ["packetsReceivedTotal", "connection_packets_received_total"],
  ["packetsSentTotal", "connection_packets_sent_total"],
  ["bandwidthReceivedLastSecondTotal", "connection_bandwidth_received_last_second_total"],
  ["bandwidthSentLastSecondTotal", "connection_bandwidth_sent_last_second_total"],
  ["bandwidthReceivedLastMinuteTotal", "connection_bandwidth_received_last_minute_total"],
  ["bandwidthSentLastMinuteTotal", "connection_bandwidth_sent_last_minute_total"],
] as const satisfies readonly (readonly [ServerConnectionInfoStatKey, string])[];

function value(params: Record<string, string>, key: string): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(params, key)) return undefined;
  const text = params[key]?.trim() ?? "";
  return text === "" ? undefined : text;
}

function numericValue(params: Record<string, string>, key: string): string | undefined {
  const raw = value(params, key);
  return raw && /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw) ? raw : undefined;
}

function integerValue(params: Record<string, string>, key: string): number | null {
  const raw = numericValue(params, key);
  if (raw === undefined) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

interface ConnectionInfoCapture {
  notification: Promise<Record<string, string> | null>;
  dispose(): void;
}

interface NotificationWaiter {
  resolve(params: Record<string, string> | null): void;
  timer: NodeJS.Timeout;
  settled: boolean;
}

/**
 * Notifications from getconnectioninfo are not part of the public event map,
 * so keep one narrowly scoped packet observer for the duration of each read.
 * The previous observer, including welcome capture and voice-list handling,
 * always receives the packet as usual.
 */
function captureConnectionInfo(client: Client, clid: number): ConnectionInfoCapture {
  const previous = client.handler?.onPacket;
  if (typeof previous !== "function") {
    return { notification: Promise.resolve(null), dispose() {} };
  }

  let waiter: NotificationWaiter | undefined;
  const notification = new Promise<Record<string, string> | null>(resolve => {
    const timer = setTimeout(() => {
      if (!waiter || waiter.settled) return;
      waiter.settled = true;
      resolve(null);
    }, 2_000);
    timer.unref?.();
    waiter = { resolve, timer, settled: false };
  });

  const observe = (packet: Packet): void => {
    const type = packet.typeFlagged & 0x0f;
    if ((type !== 2 && type !== 3) || waiter?.settled !== false) return;
    const text = Buffer.from(packet.data).toString("utf8");
    const rows = text.split(/\0|\r?\n|\|/);
    for (const raw of rows) {
      const command = parseCommand(raw.trim());
      if (!command?.name) continue;
      let params = command.params;
      const metricInCommandName = /^(connection_[a-z0-9_]+)=(.+)$/.exec(command.name);
      if (metricInCommandName) {
        params = {
          [metricInCommandName[1]]: metricInCommandName[2],
          ...params,
        };
      }
      const isConnectionNotification = command.name === "notifyconnectioninfo" &&
        params.clid === String(clid);
      const responseClid = value(params, "clid");
      const isConnectionResponse =
        (responseClid === undefined || responseClid === String(clid)) &&
        Object.keys(params).some(key => key.startsWith("connection_"));
      if (!isConnectionNotification && !isConnectionResponse) continue;
      waiter.settled = true;
      clearTimeout(waiter.timer);
      waiter.resolve(params);
      return;
    }
  };

  const scoped = (packet: Packet): void => {
    observe(packet);
    previous(packet);
  };
  client.handler.onPacket = scoped;
  return {
    notification,
    dispose() {
      if (waiter && !waiter.settled) {
        waiter.settled = true;
        clearTimeout(waiter.timer);
        waiter.resolve(null);
      }
      if (client.handler.onPacket === scoped) client.handler.onPacket = previous;
    },
  };
}

/**
 * `serverrequestconnectioninfo` acknowledges with no rows and publishes the
 * native server-side connection payload through `notifyserverconnectioninfo`.
 * Capture that private notification without consuming it from the SDK.
 */
function captureServerConnectionInfo(client: Client): ConnectionInfoCapture {
  const previous = client.handler?.onPacket;
  if (typeof previous !== "function") {
    return { notification: Promise.resolve(null), dispose() {} };
  }

  let waiter: NotificationWaiter | undefined;
  const notification = new Promise<Record<string, string> | null>(resolve => {
    const timer = setTimeout(() => {
      if (!waiter || waiter.settled) return;
      waiter.settled = true;
      resolve(null);
    }, 2_000);
    timer.unref?.();
    waiter = { resolve, timer, settled: false };
  });

  const observe = (packet: Packet): void => {
    const type = packet.typeFlagged & 0x0f;
    if ((type !== 2 && type !== 3) || waiter?.settled !== false) return;
    const text = Buffer.from(packet.data).toString("utf8");
    for (const raw of text.split(/\0|\r?\n|\|/)) {
      const command = parseCommand(raw.trim());
      if (!command?.name) continue;
      let params = command.params;
      const firstProperty = /^([a-z0-9_]+)=(.+)$/.exec(command.name);
      if (firstProperty) {
        params = {
          [firstProperty[1]]: firstProperty[2],
          ...params,
        };
      }
      const isNamedNotification = command.name === "notifyserverconnectioninfo";
      const hasServerConnectionField = value(params, "clid") === undefined &&
        Object.keys(params).some(key => key.startsWith("connection_"));
      if (!isNamedNotification && !hasServerConnectionField) continue;
      waiter.settled = true;
      clearTimeout(waiter.timer);
      waiter.resolve(params);
      return;
    }
  };

  const scoped = (packet: Packet): void => {
    observe(packet);
    previous(packet);
  };
  client.handler.onPacket = scoped;
  return {
    notification,
    dispose() {
      if (waiter && !waiter.settled) {
        waiter.settled = true;
        clearTimeout(waiter.timer);
        waiter.resolve(null);
      }
      if (client.handler.onPacket === scoped) client.handler.onPacket = previous;
    },
  };
}

/**
 * Package responses omit fields that the original native connection-info call
 * exposes, including the target's connection IP. Capture the matching raw row
 * before the SDK consumes it and leave every other packet untouched.
 */
function captureClientInfoRow(
  client: Client,
  uid: string,
): ConnectionInfoCapture {
  const previous = client.handler?.onPacket;
  if (typeof previous !== "function") {
    return { notification: Promise.resolve(null), dispose() {} };
  }

  let waiter: NotificationWaiter | undefined;
  const notification = new Promise<Record<string, string> | null>(resolve => {
    const timer = setTimeout(() => {
      if (!waiter || waiter.settled) return;
      waiter.settled = true;
      resolve(null);
    }, 5_000);
    timer.unref?.();
    waiter = { resolve, timer, settled: false };
  });

  const observe = (packet: Packet): void => {
    const type = packet.typeFlagged & 0x0f;
    if ((type !== 2 && type !== 3) || waiter?.settled !== false) return;
    const text = Buffer.from(packet.data).toString("utf8");
    const rows = text.split(/\0|\r?\n|\|/);
    for (const raw of rows) {
      const command = parseCommand(raw.trim());
      if (!command?.name) continue;
      let params = command.params;
      const firstProperty = /^([a-z0-9_]+)=(.+)$/.exec(command.name);
      if (firstProperty) {
        params = {
          [firstProperty[1]]: firstProperty[2],
          ...params,
        };
      }
      if (params.client_unique_identifier !== uid) continue;
      waiter.settled = true;
      clearTimeout(waiter.timer);
      waiter.resolve(params);
      return;
    }
  };

  const scoped = (packet: Packet): void => {
    observe(packet);
    previous(packet);
  };
  client.handler.onPacket = scoped;
  return {
    notification,
    dispose() {
      if (waiter && !waiter.settled) {
        waiter.settled = true;
        clearTimeout(waiter.timer);
        waiter.resolve(null);
      }
      if (client.handler.onPacket === scoped) client.handler.onPacket = previous;
    },
  };
}

const connectionInfoQueues = new WeakMap<Client, Promise<void>>();

async function serializeConnectionInfo<T>(client: Client, read: () => Promise<T>): Promise<T> {
  const previous = connectionInfoQueues.get(client) ?? Promise.resolve();
  let release = (): void => {};
  const current = new Promise<void>(resolve => { release = resolve; });
  const tail = previous.then(() => current);
  connectionInfoQueues.set(client, tail);
  await previous;
  try {
    return await read();
  } finally {
    release();
    if (connectionInfoQueues.get(client) === tail) connectionInfoQueues.delete(client);
  }
}

/**
 * Read the connection statistics that the installed voice client can obtain
 * from TeamSpeak for one currently connected member. Missing properties stay
 * absent and are listed in `unavailable`; no values are synthesized.
 */
async function readConnectionInfoUnserialized(
  client: Client,
  member: ConnectionInfoMember,
  options: ConnectionInfoReadOptions = {},
): Promise<ConnectionInfo> {
  if (!Number.isSafeInteger(member?.id) || member.id <= 0 || member.id > 65_535) {
    throw new TypeError("A valid TeamSpeak client ID is required");
  }

  const capture = captureConnectionInfo(client, member.id);
  let connectionRows: Record<string, string>[] = [];
  let notification: Record<string, string> | null = null;
  try {
    const acknowledgement = client.execCommandWithResponse(
      buildCommand("getconnectioninfo", { clid: String(member.id) }),
      4_000,
    ).catch(() => []);
    [connectionRows, notification] = await Promise.all([acknowledgement, capture.notification]);
  } finally {
    capture.dispose();
  }

  let rows: Record<string, string>[] = [];
  let rawClientInfo: Record<string, string> | null = null;
  if (member.self !== true) {
    const capture = captureClientInfoRow(client, member.uid ?? "");
    try {
      rows = await client.execCommandWithResponse(
        buildCommand("clientinfo", { clid: String(member.id) }),
        5_000,
      );
      // Packet observers run before the SDK resolves this command. Yield one
      // task turn to collect a matching raw row without delaying a server
      // that legitimately omits the field.
      rawClientInfo = await Promise.race([
        capture.notification,
        new Promise<null>(resolve => setTimeout(() => resolve(null), 0)),
      ]);
    } finally {
      capture.dispose();
    }
  }
  const row = rawClientInfo ? { ...rawClientInfo, ...rows[0] } : rows[0];
  if (!member.self && !row) throw new Error("TeamSpeak did not return connection information");

  const returnedUid = row ? value(row, "client_unique_identifier") : undefined;
  if (member.uid && returnedUid && member.uid !== returnedUid) {
    throw new Error("The TeamSpeak member changed before connection information was read");
  }

  const stats: Partial<Record<ConnectionInfoStatKey, string>> = {};
  const serverPerspectiveSource = (source: string): string => {
    const direction = /^connection_(bytes|packets|bandwidth)_(sent|received)_(.+)$/.exec(source);
    if (!direction) return source;
    return `connection_${direction[1]}_${direction[2] === "sent" ? "received" : "sent"}_${direction[3]}`;
  };
  for (const sourceRow of [notification, ...connectionRows, row]) {
    if (!sourceRow) continue;
    for (const [into, source] of numericSources) {
      const raw = numericValue(sourceRow, serverPerspectiveSource(source));
      if (raw !== undefined) stats[into] = raw;
    }
    const clientIpAddress = value(sourceRow, "connection_client_ip");
    if (clientIpAddress !== undefined) stats.clientIpAddress = clientIpAddress;
    const serverIpAddress = value(sourceRow, "connection_server_ip");
    if (serverIpAddress !== undefined) stats.serverIpAddress = serverIpAddress;
  }

  // The server only starts publishing these figures after the voice client
  // answers notifyconnectioninforequest. Keep the client's own report as a
  // fallback while the getconnectioninfo acknowledgement is in flight.
  const selfReport = member.self === true
    ? reportedConnectionInfo(client)
    : null;
  if (selfReport) {
    for (const [into, source] of numericSources) {
      if (stats[into] !== undefined) continue;
      const raw = numericValue(selfReport, source);
      if (raw !== undefined) stats[into] = raw;
    }
  }
  if (stats.serverIpAddress === undefined && options.serverAddress) {
    stats.serverIpAddress = options.serverAddress;
  }
  if (stats.serverPort === undefined && options.serverPort !== undefined &&
      Number.isSafeInteger(options.serverPort) && options.serverPort > 0) {
    stats.serverPort = String(options.serverPort);
  }

  const idleTime = numericValue(notification ?? {}, "connection_idle_time") ??
    connectionRows.map(sourceRow => numericValue(sourceRow, "connection_idle_time"))
      .find(candidate => candidate !== undefined) ??
    numericValue(row ?? {}, "client_idle_time");
  if (idleTime !== undefined) stats.idleTimeMs = idleTime;

  return {
    schemaVersion: 1,
    collectedAt: Date.now(),
    target: {
      clid: member.id,
      uid: returnedUid ?? member.uid ?? "",
      nickname: row ? value(row, "client_nickname") ?? member.nickname ?? "" : member.nickname ?? "",
      databaseId: row ? value(row, "client_database_id") ?? member.dbId ?? null : member.dbId ?? null,
    },
    client: {
      type: row ? integerValue(row, "client_type") : member.type ?? null,
      platform: row ? value(row, "client_platform") ?? null : member.platform ?? null,
      version: row ? value(row, "client_version") ?? null : member.version ?? null,
      country: row ? value(row, "client_country") ?? null : null,
    },
    stats,
    unavailable: CONNECTION_INFO_STAT_KEYS.filter(key => stats[key] === undefined),
  };
}

export async function readConnectionInfo(
  client: Client,
  member: ConnectionInfoMember,
  options: ConnectionInfoReadOptions = {},
): Promise<ConnectionInfo> {
  return serializeConnectionInfo(
    client,
    () => readConnectionInfoUnserialized(client, member, options),
  );
}

const serverConnectionFallbackUntil = new WeakMap<Client, number>();

function hasConnectionFields(row: Record<string, string>): boolean {
  return Object.keys(row).some(key => key.startsWith("connection_"));
}

function serverConnectionTarget(member: ConnectionInfoMember): ConnectionInfo["target"] {
  return {
    clid: member.id,
    uid: member.uid ?? "",
    nickname: member.nickname ?? "",
    databaseId: member.dbId ?? null,
  };
}

function applyServerConnectionOptions(
  stats: Partial<Record<ServerConnectionInfoStatKey, string>>,
  options: ConnectionInfoReadOptions,
): void {
  if (stats.serverIpAddress === undefined && options.serverAddress) {
    stats.serverIpAddress = options.serverAddress;
  }
  if (stats.serverPort === undefined && options.serverPort !== undefined &&
      Number.isSafeInteger(options.serverPort) && options.serverPort > 0) {
    stats.serverPort = String(options.serverPort);
  }
}

function serverReport(
  member: ConnectionInfoMember,
  source: ServerConnectionInfoSource,
  stats: Partial<Record<ServerConnectionInfoStatKey, string>>,
): ServerConnectionInfo {
  return {
    schemaVersion: 1,
    collectedAt: Date.now(),
    source,
    target: serverConnectionTarget(member),
    stats,
    unavailable: SERVER_CONNECTION_INFO_STAT_KEYS.filter(key => stats[key] === undefined),
  };
}

async function fallbackServerConnectionInfo(
  client: Client,
  member: ConnectionInfoMember,
  options: ConnectionInfoReadOptions,
): Promise<ServerConnectionInfo> {
  const memberInfo = await readConnectionInfoUnserialized(client, {
    ...member,
    self: true,
  }, options);
  const stats: Partial<Record<ServerConnectionInfoStatKey, string>> = {};
  for (const key of SERVER_CONNECTION_INFO_STAT_KEYS) {
    const raw = memberInfo.stats[key];
    if (raw !== undefined) stats[key] = raw;
  }
  applyServerConnectionOptions(stats, options);
  return serverReport(member, "memberConnectionInfo", stats);
}

/**
 * Match the original ServerConnectionInfo call. TS3 normally delivers the
 * result as a private notification. Accounts without the server connection
 * view permission receive no notification, so fall back to the same client's
 * member-level telemetry instead of failing the status bar outright.
 */
export async function readServerConnectionInfo(
  client: Client,
  member: ConnectionInfoMember,
  options: ConnectionInfoReadOptions = {},
): Promise<ServerConnectionInfo> {
  if (!Number.isSafeInteger(member?.id) || member.id <= 0 || member.id > 65_535) {
    throw new TypeError("A valid TeamSpeak client ID is required");
  }

  return serializeConnectionInfo(client, async () => {
    if ((serverConnectionFallbackUntil.get(client) ?? 0) > Date.now()) {
      return fallbackServerConnectionInfo(client, member, options);
    }

    const capture = captureServerConnectionInfo(client);
    let rows: Record<string, string>[] = [];
    try {
      rows = await client.execCommandWithResponse("serverrequestconnectioninfo", 4_000);
    } catch (error) {
      capture.dispose();
      if (error instanceof ServerError && error.id === "2568") {
        serverConnectionFallbackUntil.set(client, Date.now() + 30_000);
        return fallbackServerConnectionInfo(client, member, options);
      }
      throw error;
    }

    let row = rows.find(hasConnectionFields);
    if (!row) {
      const notification = await capture.notification;
      capture.dispose();
      if (!notification) return fallbackServerConnectionInfo(client, member, options);
      row = notification;
    } else {
      capture.dispose();
    }

    const stats: Partial<Record<ServerConnectionInfoStatKey, string>> = {};
    for (const [into, source] of serverConnectionSources) {
      const raw = numericValue(row, source);
      if (raw !== undefined) stats[into] = raw;
    }

    const selfReport = reportedConnectionInfo(client);
    if (selfReport) {
      for (const [into, source] of reportedServerConnectionSources) {
        if (stats[into] !== undefined) continue;
        const raw = numericValue(selfReport, source);
        if (raw !== undefined) stats[into] = raw;
      }
    }
    applyServerConnectionOptions(stats, options);
    return serverReport(member, "serverRequestConnectionInfo", stats);
  });
}
