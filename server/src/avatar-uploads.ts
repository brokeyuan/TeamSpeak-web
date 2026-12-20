import { createHash, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { finished } from "node:stream/promises";
import { setTimeout as delay } from "node:timers/promises";
import {
  ServerError,
  type Client,
  dialFileTransfer,
  type FileUploadInfo,
} from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import {
  channelFileErrorCode,
  classifyChannelFileError,
  deleteChannelFile,
  type ChannelFileFailure,
} from "./channel-files.js";
import { cachedPermissionValues } from "./needed-permissions.js";

/**
 * Own-avatar contract for the TeamSpeak 6 client.
 *
 * Flow (TeamSpeak 6 desktop client, `TeamSpeak.dll`, and the reference SDK):
 *  - `ftinitupload cid=0 name=/avatar_ cpw= size=<bytes> overwrite=1 resume=0`
 *  - the bytes, over the file transfer port advertised by that answer
 *  - `clientupdate client_flag_avatar=<md5 hex>`
 *  - removal: `ftdeletefile cid=0 cpw= name=/avatar_` (the server resolves the
 *    caller's own stored avatar; it is kept as `avatar_<uid in a..p letters>`)
 *
 * The server renames the uploaded file after the uploader's unique id, so the
 * stored name is derived from the caller's UID, never from the MD5.
 */

const PREFIX = "/api/avatar-upload/";
const TICKET_TTL = 60_000;
const MAX_TICKETS = 64;
const MAX_CONCURRENT = 4;
const DEFAULT_BODY_TIMEOUT_MS = 15_000;
const AVATAR_VERIFY_TIMEOUT_MS = 3_000;
const AVATAR_VERIFY_INTERVAL_MS = 100;
/** Hard ceiling for the in-memory ticket buffer, even when the permission allows more. */
export const MAX_AVATAR_BYTES = 4 * 1024 * 1024;

const avatarUidTails = new Map<string, Promise<void>>();

export type AvatarContentType = "image/png" | "image/jpeg";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A validated avatar failure, carried to the browser as a `fileError` category. */
export class AvatarError extends Error {
  readonly failure: ChannelFileFailure;

  constructor(failure: ChannelFileFailure, message?: string) {
    super(message ?? "TeamSpeak avatar is unavailable");
    this.name = "AvatarError";
    this.failure = failure;
  }
}

export function classifyAvatarError(error: unknown): ChannelFileFailure {
  if (error instanceof AvatarError) return error.failure;
  if (channelFileErrorCode(error) === 2565) return "invalid";
  return classifyChannelFileError(error);
}

export interface AvatarOperationLease {
  readonly generation: number;
  readonly signal: AbortSignal;
  isCurrent(): boolean;
}

/**
 * Serializes TeamSpeak avatar commands for one browser session and gives each
 * request a generation that can be revoked by a newer avatar operation.
 */
export class AvatarOperationGate {
  #generation = 0;
  #controller?: AbortController;
  #tail: Promise<void> = Promise.resolve();

  begin(): AvatarOperationLease {
    this.#generation++;
    this.#controller?.abort();
    const controller = new AbortController();
    const generation = this.#generation;
    this.#controller = controller;
    return {
      generation,
      signal: controller.signal,
      isCurrent: () => generation === this.#generation && !controller.signal.aborted,
    };
  }

  invalidate(): void {
    this.#generation++;
    this.#controller?.abort();
    this.#controller = undefined;
  }

  enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#tail.then(work, work);
    this.#tail = result.then(() => undefined, () => undefined);
    return result;
  }
}

/**
 * Serializes avatar mutations for the same TeamSpeak identity across all
 * browser sessions in this process. Session-local ordering alone cannot stop
 * one browser from replacing an avatar while another browser compensates for
 * a failed verification.
 */
async function withAvatarUidOperation<T>(uid: string, work: () => Promise<T>): Promise<T> {
  const previous = avatarUidTails.get(uid) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => {
    release = resolve;
  });
  const tail = previous.then(() => current, () => current);
  avatarUidTails.set(uid, tail);
  await previous.catch(() => undefined);
  try {
    return await work();
  } finally {
    release();
    if (avatarUidTails.get(uid) === tail) avatarUidTails.delete(uid);
  }
}

function checkAvatarOperation(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new AvatarError("unavailable", "The TeamSpeak avatar operation was superseded");
  }
}

/** PNG or JPEG sniffed from the leading bytes; anything else is refused. */
export function avatarImageType(data: Buffer): AvatarContentType | undefined {
  if (data.length >= 8 && data.subarray(0, 8).equals(PNG_SIGNATURE)) return "image/png";
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  return undefined;
}

/** Lower-case hex MD5, the value TeamSpeak expects in `client_flag_avatar`. */
export function avatarDigest(data: Buffer): string {
  return createHash("md5").update(data).digest("hex");
}

/** TeamSpeak resolves this fixed upload name to the caller's UID. */
export const AVATAR_UPLOAD_NAME = "/avatar_" as const;

const NIBBLE_LETTERS = "abcdefghijklmnop";

/**
 * The name the server stores a client's avatar under, without the leading
 * slash: `avatar_` plus the unique id spelled as two letters (`a` + value) per
 * byte. Same contract as the reference SDK's `avatarFileName`.
 */
export function avatarStoredName(uid: string): string | undefined {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(uid) || uid.length % 4 !== 0) return undefined;
  const bytes = Buffer.from(uid, "base64");
  if (bytes.length === 0) return undefined;
  let letters = "";
  for (const byte of bytes) {
    letters += NIBBLE_LETTERS[byte >> 4]! + NIBBLE_LETTERS[byte & 15]!;
  }
  return "avatar_" + letters;
}

export interface OwnClientIdentity {
  uid: string;
  databaseId: string;
  clientId: string;
  channelId: string;
}

function positiveIntegerId(value: string | undefined): string | undefined {
  return value && /^[1-9]\d{0,19}$/.test(value) ? value : undefined;
}

function nonnegativeIntegerId(value: string | undefined): string | undefined {
  return value && /^(0|[1-9]\d{0,19})$/.test(value) ? value : undefined;
}

async function readOwnClientInfo(client: Client): Promise<Record<string, string>> {
  const clientId = positiveIntegerId(String(client.clientID()));
  if (!clientId) {
    throw new AvatarError("unavailable", "TeamSpeak did not report the live client ID");
  }
  const rows = await client.execCommandWithResponse(
    buildCommand("clientinfo", { clid: clientId }),
    3_500,
  );
  const row = rows[0];
  if (!row) {
    throw new AvatarError("unavailable", "TeamSpeak did not report the client identity");
  }
  return { ...row, client_id: clientId };
}

/** The caller's live TeamSpeak identity, read from the active client connection. */
export async function readOwnClientIdentity(client: Client): Promise<OwnClientIdentity> {
  const info = await readOwnClientInfo(client);
  const uid = info["client_unique_identifier"];
  if (typeof uid !== "string" || !/^[A-Za-z0-9+/]{16,88}={0,2}$/.test(uid)) {
    throw new AvatarError("unavailable", "TeamSpeak did not report the client identity");
  }
  let databaseId = positiveIntegerId(info["client_database_id"] ?? info["cldbid"]);
  let clientId = positiveIntegerId(info["client_id"] ?? info["clid"]);
  if (!databaseId || !clientId) {
    const online = await client.execCommandWithResponse("clientlist", 3_500);
    const own = online.find(row => row["client_unique_identifier"] === uid);
    databaseId = positiveIntegerId(own?.["client_database_id"] ?? own?.["cldbid"]);
    clientId = positiveIntegerId(own?.["clid"] ?? own?.["client_id"]);
  }
  if (!databaseId || !clientId) {
    throw new AvatarError("unavailable", "TeamSpeak did not report the client IDs");
  }
  let channelId = nonnegativeIntegerId(info["client_channel_id"]);
  if (!channelId) channelId = nonnegativeIntegerId(info["cid"]);
  if (!channelId) {
    try {
      channelId = nonnegativeIntegerId(String(client.channelID()));
    } catch {
      channelId = undefined;
    }
  }
  if (!channelId) {
    throw new AvatarError("unavailable", "TeamSpeak did not report the client channel ID");
  }
  return { uid, databaseId, clientId, channelId };
}

/** The caller's own unique id, read from the live connection. */
export async function readOwnUid(client: Client): Promise<string> {
  const uid = (await readOwnClientInfo(client))["client_unique_identifier"];
  if (typeof uid !== "string" || !/^[A-Za-z0-9+/]{16,88}={0,2}$/.test(uid)) {
    throw new AvatarError("unavailable", "TeamSpeak did not report the client identity");
  }
  return uid;
}

/**
 * `i_client_max_avatar_filesize`, capped to {@link MAX_AVATAR_BYTES}.
 * `-1` means unlimited on the server; `0` (or an unreadable value) disables
 * avatars for this client.
 */
export async function readAvatarSizeLimit(
  client: Client,
  identity?: OwnClientIdentity,
): Promise<number> {
  const cached = await cachedPermissionValues(
    client,
    ["i_client_max_avatar_filesize"],
    250,
  );
  const cachedValue = cached?.byName.get("i_client_max_avatar_filesize");
  if (cachedValue !== undefined) {
    if (cachedValue === -1) return MAX_AVATAR_BYTES;
    if (cachedValue < 0) return 0;
    return Math.min(cachedValue, MAX_AVATAR_BYTES);
  }
  const caller = identity ?? await readOwnClientIdentity(client);
  const command = buildCommand("permoverview", {
    cid: caller.channelId,
    cldbid: caller.databaseId,
  }) + " permsid=i_client_max_avatar_filesize";
  let rows: Record<string, string>[];
  try {
    rows = await client.execCommandWithResponse(command, 3_500);
  } catch (error) {
    if (error instanceof ServerError && error.id === "2568") return 0;
    throw error;
  }
  const values: number[] = [];
  for (const row of rows) {
    const name = row["permsid"] ?? row["permname"];
    const permissionId = row["permid"] ?? row["p"];
    if (name !== "i_client_max_avatar_filesize" && permissionId !== "178") continue;
    const negated = row["permnegated"] ?? row["n"];
    if (negated === "1") return 0;
    const value = Number(row["permvalue"] ?? row["v"]);
    if (Number.isSafeInteger(value)) values.push(value);
  }
  if (values.length === 0) return 0;
  const value = Math.max(...values);
  if (value === -1) return MAX_AVATAR_BYTES;
  if (value < 0) return 0;
  return Math.min(value, MAX_AVATAR_BYTES);
}

function stopUpload(client: Client, info: FileUploadInfo): Promise<void> {
  return client.execCommand(buildCommand("ftstop", {
    serverftfid: String(info.serverFileTransferID), delete: "1",
  }), 4_000).then(() => undefined);
}

export interface AvatarVerificationOptions {
  verificationTimeoutMs?: number;
  verificationIntervalMs?: number;
}

function verificationTimings(options: AvatarVerificationOptions): {
  timeoutMs: number;
  intervalMs: number;
} {
  const timeoutMs = options.verificationTimeoutMs ?? AVATAR_VERIFY_TIMEOUT_MS;
  const intervalMs = options.verificationIntervalMs ?? AVATAR_VERIFY_INTERVAL_MS;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error("Avatar verification timeout must be a positive integer");
  }
  if (!Number.isSafeInteger(intervalMs) || intervalMs <= 0) {
    throw new Error("Avatar verification interval must be a positive integer");
  }
  return { timeoutMs, intervalMs };
}

async function verifyPublishedAvatar(
  client: Client,
  md5: string,
  options: AvatarVerificationOptions,
): Promise<void> {
  const clid = client.clientID();
  if (!Number.isSafeInteger(clid) || clid <= 0) {
    throw new AvatarError("unavailable", "TeamSpeak did not report the client identity");
  }
  const { timeoutMs, intervalMs } = verificationTimings(options);
  const deadline = Date.now() + timeoutMs;
  let rows: Record<string, string>[] = [];
  let lastError: unknown;
  while (true) {
    try {
      rows = await client.execCommandWithResponse(`clientinfo clid=${clid}`, 5_000);
      if (rows[0]?.["client_flag_avatar"] === md5) return;
    } catch (error) {
      lastError = error;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await delay(Math.min(intervalMs, remaining));
  }
  if (process.env["TSWEB_AVATAR_DEBUG"] === "1") {
    console.error(
      `[avatar-upload] avatar flag verification failed expected=${md5} rows=${JSON.stringify(rows)} ` +
      `error=${lastError instanceof Error ? lastError.message : String(lastError ?? "")}`,
    );
  }
  throw new AvatarError("unavailable", "TeamSpeak did not confirm the uploaded avatar");
}

async function verifyRemovedAvatar(
  client: Client,
  options: AvatarVerificationOptions,
): Promise<void> {
  const clid = client.clientID();
  if (!Number.isSafeInteger(clid) || clid <= 0) {
    throw new AvatarError("unavailable", "TeamSpeak did not report the client identity");
  }
  const { timeoutMs, intervalMs } = verificationTimings(options);
  const deadline = Date.now() + timeoutMs;
  let rows: Record<string, string>[] = [];
  let lastError: unknown;
  while (true) {
    try {
      rows = await client.execCommandWithResponse(
        buildCommand("clientinfo", { clid: String(clid) }),
        5_000,
      );
      const row = rows[0];
      if (row &&
          Object.hasOwn(row, "client_flag_avatar") &&
          typeof row["client_flag_avatar"] === "string" &&
          row["client_flag_avatar"] === "") return;
    } catch (error) {
      lastError = error;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await delay(Math.min(intervalMs, remaining));
  }
  if (process.env["TSWEB_AVATAR_DEBUG"] === "1") {
    console.error(
      `[avatar-delete] avatar flag was not cleared rows=${JSON.stringify(rows)} ` +
      `error=${lastError instanceof Error ? lastError.message : String(lastError ?? "")}`,
    );
  }
  throw new AvatarError("outcomeUnknown", "TeamSpeak did not confirm the deleted avatar");
}

async function readClientAvatarFlag(client: Client): Promise<string | undefined> {
  const clid = client.clientID();
  if (!Number.isSafeInteger(clid) || clid <= 0) return undefined;
  try {
    const rows = await client.execCommandWithResponse(`clientinfo clid=${clid}`, 5_000);
    const row = rows[0];
    if (!row || !Object.hasOwn(row, "client_flag_avatar")) return undefined;
    return typeof row["client_flag_avatar"] === "string"
      ? row["client_flag_avatar"]
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Upload `data` as the caller's own avatar and point `client_flag_avatar` at
 * its MD5. Returns that MD5 (lower-case hex).
 */
export async function uploadClientAvatar(
  client: Client,
  data: Buffer,
  options: {
    host: string;
    contentType?: AvatarContentType;
    expectedUid?: string;
    signal?: AbortSignal;
    verificationTimeoutMs?: number;
    verificationIntervalMs?: number;
  },
): Promise<string> {
  const { signal } = options;
  checkAvatarOperation(signal);
  if (!Number.isSafeInteger(data.length) || data.length <= 0 || data.length > MAX_AVATAR_BYTES) {
    throw new AvatarError("invalid", "Invalid TeamSpeak avatar size");
  }
  const detected = avatarImageType(data);
  if (!detected || (options.contentType !== undefined && options.contentType !== detected)) {
    throw new AvatarError("invalid", "Unsupported TeamSpeak avatar format");
  }
  const md5 = avatarDigest(data);
  const uid = await readOwnUid(client);
  checkAvatarOperation(signal);
  if (options.expectedUid !== undefined && uid !== options.expectedUid) {
    throw new AvatarError("unavailable", "The TeamSpeak identity changed during the upload");
  }
  return withAvatarUidOperation(uid, async () => {
    checkAvatarOperation(signal);
    const info = await client.fileTransferInitUpload(
      0n,
      AVATAR_UPLOAD_NAME,
      "",
      BigInt(data.length),
      true,
    );
    if (signal?.aborted) {
      await stopUpload(client, info).catch(() => {});
      checkAvatarOperation(signal);
    }
    if (info.seekPosition !== 0n || !info.fileTransferKey ||
        !Number.isInteger(info.port) || info.port < 1 || info.port > 65_535) {
      await stopUpload(client, info).catch(() => {});
      throw new AvatarError("invalid", "Invalid TeamSpeak avatar upload");
    }
    let connection: Awaited<ReturnType<typeof dialFileTransfer>> | undefined;
    let publishAttempted = false;
    const abortTransfer = () => connection?.destroy(
      new AvatarError("unavailable", "The TeamSpeak avatar operation was superseded"),
    );
    signal?.addEventListener("abort", abortTransfer, { once: true });
    try {
      connection = await dialFileTransfer(options.host, info.port, info.fileTransferKey);
      checkAvatarOperation(signal);
      const sent = finished(connection, { readable: false, cleanup: true });
      connection.end(data);
      await sent;
      checkAvatarOperation(signal);
      publishAttempted = true;
      await client.execCommand(buildCommand("clientupdate", { client_flag_avatar: md5 }), 5_000);
      checkAvatarOperation(signal);
      await verifyPublishedAvatar(client, md5, options);
    } catch (error) {
      if (publishAttempted) {
        throw new AvatarError(
          "outcomeUnknown",
          "TeamSpeak did not confirm the uploaded avatar and its final state is unknown",
        );
      }
      throw error;
    } finally {
      signal?.removeEventListener("abort", abortTransfer);
      connection?.destroy();
      if (!publishAttempted) await stopUpload(client, info).catch(() => {});
    }
    return md5;
  });
}

/**
 * Remove the caller's own avatar. `ftdeletefile cid=0 cpw= name=/avatar_` is
 * the removal the server accepts; it also empties `client_flag_avatar`.
 *
 * `cpw` is a required parameter even when the channel has no password: without
 * it the server answers 1539 (parameter not found) instead of deleting.
 * Resolves false when the caller had no avatar (2051, 2054 — the
 * reference SDK's `removeAvatar` treats 2054 as "none there"). Deleting the
 * file by its stored `avatar_<uid letters>` name is refused by the server
 * (1540), so only the fixed `/avatar_` name is used.
 */
async function deleteClientAvatarUnlocked(
  client: Client,
  options: AvatarVerificationOptions = {},
): Promise<boolean> {
  try {
    await deleteChannelFile(client, "0", AVATAR_UPLOAD_NAME, "");
    await verifyRemovedAvatar(client, options);
    return true;
  } catch (error) {
    if (error instanceof ServerError &&
        (error.id === "2051" || error.id === "2054")) {
      const currentFlag = await readClientAvatarFlag(client);
      if (currentFlag === "") return false;
      throw new AvatarError(
        "outcomeUnknown",
        "TeamSpeak reported no avatar file but did not confirm a cleared avatar flag",
      );
    }
    throw error;
  }
}

export async function deleteClientAvatar(
  client: Client,
  options: AvatarVerificationOptions & { expectedUid?: string; signal?: AbortSignal } = {},
): Promise<boolean> {
  checkAvatarOperation(options.signal);
  const uid = options.expectedUid ?? await readOwnUid(client);
  return withAvatarUidOperation(uid, async () => {
    checkAvatarOperation(options.signal);
    if (options.expectedUid !== undefined && await readOwnUid(client) !== uid) {
      throw new AvatarError("unavailable", "The TeamSpeak identity changed before avatar deletion");
    }
    checkAvatarOperation(options.signal);
    return deleteClientAvatarUnlocked(client, options);
  });
}

export interface AvatarUpload {
  /** Browser session that owns this upload; one active PUT is allowed per owner. */
  owner: object;
  /** Declared size; the PUT body must match it exactly. */
  size: number;
  contentType: AvatarContentType;
  online(): boolean;
  /** Stores the bytes and resolves with the MD5 that is now published. */
  commit(data: Buffer, contentType: AvatarContentType): Promise<string>;
}

function fail(res: ServerResponse, status: number, fileError: ChannelFileFailure, message?: string): void {
  if (res.destroyed) return;
  res.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  }).end(JSON.stringify(message === undefined ? { fileError } : { fileError, message }));
}

/**
 * Short-lived, single-use HTTP tickets for one avatar upload. The browser PUTs
 * the encoded image to the returned URL; the bridge validates it, then runs the
 * TeamSpeak transfer itself so the ticket never exposes a transfer key.
 */
export class AvatarUploads {
  #tickets = new Map<string, AvatarUpload>();
  #active = 0;
  #activeOwners = new Set<object>();
  #bodyTimeoutMs: number;

  constructor(options: { bodyTimeoutMs?: number } = {}) {
    const bodyTimeoutMs = options.bodyTimeoutMs ?? DEFAULT_BODY_TIMEOUT_MS;
    if (!Number.isSafeInteger(bodyTimeoutMs) || bodyTimeoutMs <= 0) {
      throw new Error("Avatar upload body timeout must be a positive integer");
    }
    this.#bodyTimeoutMs = bodyTimeoutMs;
  }

  offer(upload: AvatarUpload): string {
    for (const [id, ticket] of this.#tickets) {
      if (!ticket.online()) this.#tickets.delete(id);
    }
    if (this.#tickets.size >= MAX_TICKETS) throw new Error("Too many pending TeamSpeak avatar uploads");
    const id = randomBytes(24).toString("base64url");
    this.#tickets.set(id, upload);
    setTimeout(() => this.#tickets.delete(id), TICKET_TTL).unref();
    return PREFIX + id;
  }

  async serve(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const path = (req.url ?? "").split("?", 1)[0]!;
    if (!path.startsWith(PREFIX)) return false;
    if (req.method !== "PUT") {
      res.writeHead(405, { Allow: "PUT", "Cache-Control": "no-store" }).end();
      return true;
    }
    const id = path.slice(PREFIX.length);
    const ticket = this.#tickets.get(id);
    if (!ticket?.online()) {
      this.#tickets.delete(id);
      fail(res, 404, "unavailable");
      return true;
    }
    // Single use: a replay, even a concurrent one, never sees this ticket again.
    this.#tickets.delete(id);
    if (req.headers["content-length"] !== String(ticket.size) || req.headers["transfer-encoding"]) {
      fail(res, 400, "invalid");
      return true;
    }
    if (this.#active >= MAX_CONCURRENT) {
      fail(res, 503, "unavailable");
      return true;
    }
    if (this.#activeOwners.has(ticket.owner)) {
      fail(res, 429, "unavailable", "An avatar upload is already active for this session");
      return true;
    }
    this.#active++;
    this.#activeOwners.add(ticket.owner);
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timeout = setTimeout(() => {
      controller.abort(new DOMException("Avatar upload timed out", "TimeoutError"));
    }, this.#bodyTimeoutMs);
    timeout.unref();
    res.once("close", abort);
    req.once("aborted", abort);
    req.once("error", abort);
    try {
      const data = await readExactBody(req, ticket.size, controller.signal);
      // The request deadline covers body delivery only. TeamSpeak negotiation
      // has its own command timeouts and may legitimately outlive this window.
      clearTimeout(timeout);
      if (!ticket.online()) throw new AvatarError("unavailable");
      const detected = avatarImageType(data);
      if (!detected || detected !== ticket.contentType) {
        fail(res, 415, "invalid", "Unsupported TeamSpeak avatar format");
        return true;
      }
      const md5 = await ticket.commit(data, detected);
      if (res.destroyed) return true;
      const body = Buffer.from(JSON.stringify({ md5, size: data.length, contentType: detected }));
      res.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      }).end(body);
    } catch (error) {
      const fileError = classifyAvatarError(error);
      if (process.env["TSWEB_AVATAR_DEBUG"] === "1") {
        console.error(
          `[avatar-upload] commit failed category=${fileError} ` +
          `error=${error instanceof Error ? error.message : String(error)}`,
        );
      }
      let status = 502;
      const timedOut = controller.signal.reason instanceof DOMException &&
        controller.signal.reason.name === "TimeoutError";
      if (timedOut) {
        status = 408;
        res.shouldKeepAlive = false;
      }
      if (fileError === "invalid") status = 400;
      else if (fileError === "denied") status = 403;
      else if (fileError === "exists") status = 409;
      fail(res, status, fileError);
    } finally {
      clearTimeout(timeout);
      res.off("close", abort);
      req.off("aborted", abort);
      req.off("error", abort);
      this.#activeOwners.delete(ticket.owner);
      this.#active--;
      if (!req.complete) req.resume();
    }
    return true;
  }
}

async function readExactBody(
  req: IncomingMessage,
  size: number,
  signal: AbortSignal,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let received = 0;
    let settled = false;
    const cleanup = () => {
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
      req.off("aborted", onAborted);
      signal.removeEventListener("abort", onSignalAbort);
    };
    const settle = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };
    const onData = (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      received += buffer.length;
      if (received > size) {
        settle(() => reject(new AvatarError("invalid", "Unexpected TeamSpeak avatar data")));
        return;
      }
      chunks.push(buffer);
    };
    const onEnd = () => {
      settle(() => {
        if (received !== size) {
          reject(new AvatarError("invalid", "Incomplete TeamSpeak avatar upload"));
          return;
        }
        resolve(Buffer.concat(chunks, received));
      });
    };
    const onError = (error: Error) => settle(() => reject(error));
    const onAborted = () => settle(() => reject(new Error("Avatar upload request aborted")));
    const onSignalAbort = () => settle(() => reject(
      signal.reason instanceof Error ? signal.reason : new Error("Avatar upload request aborted"),
    ));
    req.on("data", onData);
    req.once("end", onEnd);
    req.once("error", onError);
    req.once("aborted", onAborted);
    signal.addEventListener("abort", onSignalAbort, { once: true });
  });
}
