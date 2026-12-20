import type { Client } from "@honeybbq/teamspeak-client";
import { parseCommand } from "@honeybbq/teamspeak-client/command";
import type { Packet } from "@honeybbq/teamspeak-client/transport";

export type ConnectionInitErrorCategory =
  | "authentication-identity"
  | "server-password"
  | "initialization"
  | "timeout-transport"
  | "channel-capacity"
  | "server-rejected"
  | "unknown";

interface ConnectionInitErrorClassification {
  category: ConnectionInitErrorCategory;
  retryable: boolean;
}

export interface ConnectionInitBanInfo {
  duration: number;
  permanent: boolean;
  isAntiflood: boolean;
  reason?: string;
}

const AUTHENTICATION_IDENTITY_CODES = new Set([
  518, // ClientNotLoggedIn
  519, // ClientCouldNotValidateIdentity
  520, // ClientInvalidPassword
  525, // ClientHacked
  526, // ClientCannotVerifyNow
  527, // ClientLoginNotPermitted
  4608, // InvalidMytsidData
  4609, // InvalidIntegration
  4610, // MytsidNeeded
  4864, // Ed25519RngFail
  4865, // Ed25519SignatureInvalid
  4866, // Ed25519InvalidKey
  4867, // Ed25519UnableToCreateValidKey
  4868, // Ed25519OutOfMemory
  4869, // Ed25519Exists
  4870, // Ed25519ReadBeyondEof
  4871, // Ed25519WriteBeyondEof
  4872, // Ed25519Version
  4873, // Ed25519Invalid
  4874, // Ed25519InvalidDate
  4875, // Ed25519Unauthorized
  4876, // Ed25519InvalidType
  4877, // Ed25519AddressNomatch
  4878, // Ed25519NotValidYet
  4879, // Ed25519Expired
  4880, // Ed25519IndexOutOfRange
  4881, // Ed25519InvalidSize
]);

const INITIALIZATION_CODES = new Set([
  1792, // VsCritical
  1797, // FailedConnectionInitialisation
  1799, // InvalidServerConnectionHandlerId
  1800, // CouldNotInitialiseInputManager
  1801, // ClientlibraryNotInitialised
  1802, // ServerlibraryNotInitialised
  1807, // IllegalServerLicense
]);

const TIMEOUT_TRANSPORT_CODES = new Set([
  257, // UnableToBindNetworkPort
  258, // NoNetworkPortAvailable
  259, // PortAlreadyInUse
  524, // ClientIsFlooding
  1793, // ConnectionLost
  1794, // NotConnected
  1795, // NoCachedConnectionInfo
  1796, // CurrentlyNotPossible
  1798, // CouldNotResolveHostname
  1805, // ConnectionIpProtocolMissing
  1806, // HandshakeFailed
  2062, // FileTransferConnectionTimeout
]);

const CHANNEL_CAPACITY_CODES = new Set([
  777, // ChannelMaxclientsReached
  778, // ChannelMaxfamilyReached
]);

const RETRYABLE_SERVER_REJECTION_CODES = new Set([
  769, // ChannelProtocolLimitReached
  777, // ChannelMaxclientsReached
  778, // ChannelMaxfamilyReached
  1026, // ServerIsShuttingDown
  1027, // ServerMaxclientsReached
  1033, // ServerIsNotRunning
  1034, // ServerIsBooting
]);

function isKnownTs3ErrorCode(code: number): boolean {
  return (
    (code >= 256 && code <= 262) ||
    (code >= 512 && code <= 528) ||
    (code >= 768 && code <= 783) ||
    (code >= 1024 && code <= 1041) ||
    (code >= 1280 && code <= 1285) ||
    (code >= 1536 && code <= 1543) ||
    (code >= 1792 && code <= 1807) ||
    (code >= 2048 && code <= 2074) ||
    (code >= 2304 && code <= 2329) ||
    (code >= 2560 && code <= 2573) ||
    (code >= 2816 && code <= 2830) ||
    code === 3072 ||
    (code >= 3328 && code <= 3331) ||
    code === 3584 ||
    code === 3840 ||
    (code >= 4096 && code <= 4103) ||
    (code >= 4352 && code <= 4378) ||
    AUTHENTICATION_IDENTITY_CODES.has(code) ||
    (code >= 5120 && code <= 5124) ||
    code === 5376 ||
    (code >= 5632 && code <= 5640)
  );
}

function classifyConnectionInitError(code: number): ConnectionInitErrorClassification {
  if (AUTHENTICATION_IDENTITY_CODES.has(code)) {
    return { category: "authentication-identity", retryable: false };
  }
  if (code === 1028) {
    return { category: "server-password", retryable: true };
  }
  if (INITIALIZATION_CODES.has(code)) {
    return { category: "initialization", retryable: false };
  }
  if (TIMEOUT_TRANSPORT_CODES.has(code)) {
    return { category: "timeout-transport", retryable: true };
  }
  if (CHANNEL_CAPACITY_CODES.has(code)) {
    return { category: "channel-capacity", retryable: true };
  }
  if (isKnownTs3ErrorCode(code)) {
    return {
      category: "server-rejected",
      retryable: RETRYABLE_SERVER_REJECTION_CODES.has(code),
    };
  }
  return { category: "unknown", retryable: false };
}

export class ConnectionInitError extends Error {
  readonly code: number;
  readonly serverMessage: string;
  readonly extraMessage: string | undefined;
  readonly category: ConnectionInitErrorCategory;
  readonly retryable: boolean;
  readonly passwordRequired: boolean;
  readonly serverRejected: boolean;
  readonly ban: ConnectionInitBanInfo | undefined;

  constructor(code: number, message: string, extraMessage?: string) {
    super(`TeamSpeak connection initialization failed: ${message} (id=${code})`);
    this.name = "ConnectionInitError";
    this.code = code;
    this.serverMessage = message;
    this.extraMessage = extraMessage;

    const classification = classifyConnectionInitError(code);
    this.category = classification.category;
    this.retryable = classification.retryable;
    this.passwordRequired = code === 1028;
    this.serverRejected = true;
    this.ban = connectionInitBanInfo(code, extraMessage);
  }
}

export function connectionInitBanInfo(
  code: number,
  extraMessage: string | undefined,
): ConnectionInitBanInfo | undefined {
  if (code !== 3329) return undefined;

  let duration = -1;
  const durationMatch = /([0-9]+a)? ?([0-9]+d)? ?([0-9]+:[0-5][0-9]:[0-5][0-9])/g.exec(
    extraMessage ?? "",
  );
  if (durationMatch) {
    duration = 0;
    const years = durationMatch[1];
    if (years) duration += 60 * Number.parseInt(years.replace("a", ""), 10) * 60 * 24 * 365;
    const days = durationMatch[2];
    if (days) duration += 60 * Number.parseInt(days.replace("d", ""), 10) * 60 * 24;
    const [hours, minutes, seconds] = durationMatch[3].split(":").map(Number);
    duration += 60 * hours * 60;
    duration += 60 * minutes;
    duration += seconds;
  }

  let reason = /Reason: "(.*?)"/.exec(extraMessage ?? "")?.[1] ?? "";
  if (!reason && extraMessage?.includes("flood prevention")) reason = extraMessage;
  return {
    duration,
    // TS6's native parser starts at -1 and treats a timed ban that has reached
    // 00:00:00 as permanent. Keep the wire duration finite when the server
    // supplied one, and carry permanence separately so UI state is unambiguous.
    permanent: durationMatch === null,
    isAntiflood: duration === -1 && reason.includes("flood prevention"),
    ...(reason ? { reason } : {}),
  };
}

export function parseConnectionInitError(packet: Packet): ConnectionInitError | null {
  const packetType = packet.typeFlagged & 0x0f;
  if ((packetType !== 2 && packetType !== 3) || packet.data.length === 0) return null;

  const payload = Buffer.from(packet.data).toString("utf8");
  for (const line of payload.split(/\0|\r?\n/)) {
    const command = parseCommand(line.trim());
    if (command?.name !== "error") continue;

    const rawCode = command.params["id"] ?? "0";
    if (!/^\d+$/.test(rawCode) || rawCode === "0") continue;

    const code = Number(rawCode);
    const message = command.params["msg"]?.trim() || "The server rejected the connection";
    const extraMessage = command.params["extra_msg"]?.trim() || undefined;
    return new ConnectionInitError(code, message, extraMessage);
  }
  return null;
}

/**
 * The installed SDK buffers an initialization-time `error` command but never
 * rejects `waitConnected()`. Observe the packet boundary so the bridge can
 * return the server's actual reason instead of waiting for its own timeout.
 */
export function attachConnectionInitErrorObserver(
  client: Client,
  onError: (error: ConnectionInitError) => void,
): () => void {
  const handler = client.handler;
  const previousOnPacket = handler.onPacket;
  let detached = false;
  let reported = false;

  const scopedOnPacket = (packet: Packet): void => {
    if (!reported) {
      const error = parseConnectionInitError(packet);
      if (error) {
        reported = true;
        onError(error);
      }
    }
    previousOnPacket?.(packet);
  };
  handler.onPacket = scopedOnPacket;

  return () => {
    if (detached) return;
    detached = true;
    if (handler.onPacket === scopedOnPacket) handler.onPacket = previousOnPacket;
  };
}
