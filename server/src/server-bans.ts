import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import type { ServerBan, ServerBanCapabilities, ServerBanFields, ServerBanOperation } from "./protocol.js";
import { readVoiceRows } from "./voice-rows.js";

const listPermission = "b_client_ban_list";
const createPermission = "b_client_ban_create";
const deletePermission = "b_client_ban_delete";
const deleteOwnPermission = "b_client_ban_delete_own";
const durationPermission = "i_client_ban_max_bantime";
const permissions = [listPermission, createPermission, deletePermission, deleteOwnPermission, durationPermission];
const limits = [10, 25, 50, 100, 200];
const validId = (value: unknown): value is string => typeof value === "string" && /^[1-9]\d{0,19}$/.test(value);

export async function readBanCapabilities(client: Client, probeList: boolean): Promise<ServerBanCapabilities> {
  const params = permissions.map(name => "permsid=" + name).join("|");
  let rows: Record<string, string>[];
  try {
    rows = await client.execCommandWithResponse("permget " + params, 3500);
  } catch (error) {
    if (!(error instanceof ServerError) || error.id !== "2568") throw error;
    // Some roles can list bans but cannot query their resolved permissions.
    // The native list command checks b_client_ban_list on the voice identity.
    let list = false;
    if (probeList) {
      try {
        await readBanPage(client, 0, 10, "");
        list = true;
      } catch (listError) {
        if (!(listError instanceof ServerError) || listError.id !== "2568") throw listError;
      }
    }
    return { list, create: false, deleteAny: false, deleteOwn: false, maxDuration: 0 };
  }
  const values = new Map(rows.map(row => [row["permsid"], row["permvalue"]]));
  const reportedDuration = Number(values.get(durationPermission));
  const maxDuration = Number.isSafeInteger(reportedDuration) && reportedDuration >= -1 ? reportedDuration : 0;
  return {
    list: values.get(listPermission) === "1",
    create: values.get(createPermission) === "1" && maxDuration !== 0,
    deleteAny: values.get(deletePermission) === "1",
    deleteOwn: values.get(deleteOwnPermission) === "1",
    maxDuration,
  };
}

function unsigned(value: string | undefined): number | undefined {
  const result = /^\d{1,16}$/.test(value ?? "") ? Number(value) : NaN;
  return Number.isSafeInteger(result) ? result : undefined;
}

export async function readBanPage(client: Client, offset: number, limit: number, ownUid: string) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 0xffff_ffff || !limits.includes(limit)) {
    throw new Error("Invalid TeamSpeak ban list page");
  }
  let data: Record<string, string>[];
  try {
    const command = buildCommand("banlist", { start: String(offset), duration: String(limit) }) + " -count";
    data = await readVoiceRows(client, command, 5000);
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") return { rows: [], total: 0 };
    throw error;
  }
  const total = data.reduce<number | undefined>((count, row) => unsigned(row["count"]) ?? count, undefined);
  const rows: ServerBan[] = data.filter(row => validId(row["banid"])).map(row => {
    const declaredTime = unsigned(row["created"]);
    const duration = unsigned(row["duration"] ?? "0");
    if (declaredTime === undefined || duration === undefined) throw new Error("TeamSpeak returned invalid ban timing");
    const created = declaredTime >= 1_000_000_000_000 ? Math.floor(declaredTime / 1000) : declaredTime;
    return {
      id: row["banid"]!,
      name: row["name"] ?? "",
      ip: row["ip"] ?? "",
      myTsId: row["mytsid"] ?? "",
      uid: row["uid"] ?? "",
      reason: row["reason"] ?? "",
      created,
      duration,
      author: row["invokername"] ?? "",
      own: Boolean(ownUid && ownUid === row["invokeruid"]),
      enforced: unsigned(row["enforcements"]) ?? 0,
    };
  });
  if (total === undefined) throw new Error("TeamSpeak did not return the ban count");
  return { rows, total };
}

type BanAddFields = Omit<ServerBanFields, "duration">;

interface BanAddCommandOptions {
  reasonLimit?: 64 | 80;
  validateNameAndIpPatterns?: boolean;
  maxDuration?: number;
}

export function buildBanAddCommand(
  fields: BanAddFields,
  duration: number,
  {
    reasonLimit = 64,
    validateNameAndIpPatterns = true,
    maxDuration,
  }: BanAddCommandOptions = {},
): string {
  for (const key of ["name", "ip", "myTsId", "uid", "reason"] as const) {
    const value = fields?.[key];
    const limit = key === "reason" ? reasonLimit : 64;
    if (typeof value !== "string" || value.length > limit || /[\u0000-\u001f\u007f]/.test(value)) {
      throw new Error("Invalid TeamSpeak ban field");
    }
  }
  const { name, ip, myTsId, uid, reason } = fields;
  if (!name && !ip && !myTsId && !uid) throw new Error("Enter a name, IP address, myTS ID or unique identifier");
  if (myTsId && myTsId !== "empty" && !/^[A-Za-z0-9\-/]{44}$/.test(myTsId)) throw new Error("Invalid myTS ID");
  if (uid && uid.length !== 28) throw new Error("Invalid TeamSpeak unique identifier");
  if (/[G-Zg-z]/.test(ip)) throw new Error("Invalid TeamSpeak IP pattern");
  if (validateNameAndIpPatterns) {
    new RegExp(name);
    new RegExp(ip);
  }
  if (
    !Number.isSafeInteger(duration) ||
    duration < 0 ||
    (maxDuration !== undefined && maxDuration !== -1 && (duration === 0 || duration > maxDuration))
  ) {
    throw new Error("Invalid TeamSpeak ban duration");
  }
  const patterns = { name, ip, mytsid: myTsId, uid, banreason: reason };
  return buildCommand("banadd", { ...Object.fromEntries(Object.entries(patterns).filter(([, value]) => value)), time: String(duration) });
}

function banCommand(fields: ServerBanFields, maxDuration: number, duration: number): string {
  return buildBanAddCommand(fields, duration, { maxDuration });
}

export class BanReplacementError extends Error {
  constructor(message: string, readonly retryExpiresAt?: number) {
    super(message);
  }
}

export class BanOutcomeUnknownError extends Error {}

export async function operateServerBans(
  client: Client, op: ServerBanOperation, ownUid: string, active: () => boolean,
  deadline = Date.now() + 20_000,
) {
  if (!op || typeof op !== "object") throw new Error("Invalid TeamSpeak ban operation");
  const capabilities = await readBanCapabilities(client, op.action === "capabilities" || op.action === "list");
  if (!active()) throw new Error("The TeamSpeak connection changed");
  if (op.action === "capabilities") return { capabilities };
  if (
    (op.action === "list" || op.action === "clear" || op.action === "delete" || op.action === "edit") &&
    !capabilities.list
  ) {
    throw new Error("Insufficient client permissions");
  }

  const send = async (command: string) => {
    if (!active()) throw new Error("The TeamSpeak connection changed");
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error("The TeamSpeak ban request expired before sending");
    try {
      await client.execCommand(command, Math.min(5000, remaining));
    } catch (error) {
      if (error instanceof ServerError) throw error;
      throw new BanOutcomeUnknownError("TeamSpeak did not confirm the ban operation");
    }
  };
  if (op.action === "list") return { capabilities, ...await readBanPage(client, op.offset, op.limit, ownUid) };
  if (op.action === "clear") {
    if (!capabilities.deleteAny || op.confirmed !== true) throw new Error("Clearing the ban list requires permission and confirmation");
    await send("bandelall");
    return {};
  }
  if (op.action === "delete") {
    if (!validId(op.id)) throw new Error("Invalid TeamSpeak ban ID");
    if (!capabilities.deleteAny && !capabilities.deleteOwn) throw new Error("Insufficient client permissions");
    await send(buildCommand("bandel", { banid: op.id }));
    return {};
  }
  if (op.action !== "create" && op.action !== "edit") throw new Error("Invalid TeamSpeak ban operation");
  if (!capabilities.create) throw new Error("Insufficient client permissions");
  const duration = op.fields?.duration;
  if (!Number.isSafeInteger(duration) || duration < 0) throw new Error("Invalid TeamSpeak ban duration");
  if (op.action === "create") {
    let seconds = duration;
    if (op.expiresAt !== undefined) {
      if (!Number.isSafeInteger(op.expiresAt)) throw new Error("Invalid TeamSpeak ban expiry");
      seconds = op.expiresAt - Math.floor(Date.now() / 1000);
      if (seconds <= 0) throw new Error("The new expiry is in the past");
    }
    await send(banCommand(op.fields, capabilities.maxDuration, seconds));
    return {};
  }
  if (!validId(op.id)) throw new Error("Invalid TeamSpeak ban ID");
  const listing = await readBanPage(client, op.offset, op.limit, ownUid);
  const old = listing.rows.find(row => row.id === op.id);
  if (!old) throw new Error("The TeamSpeak ban is no longer on this page");
  if (!(capabilities.deleteAny || (old.own && capabilities.deleteOwn)) ||
      (capabilities.maxDuration !== -1 && (!old.duration || old.duration > capabilities.maxDuration))) {
    throw new Error("Insufficient client permissions");
  }
  let remaining = duration;
  const now = Math.floor(Date.now() / 1000);
  let retryExpiresAt = duration > 0 ? now + duration : undefined;
  if (op.originalDurationRemainder !== undefined) {
    const remainder = op.originalDurationRemainder;
    if (!Number.isSafeInteger(remainder) || remainder < 0 || remainder > old.duration || duration <= 0) {
      throw new Error("Invalid original duration remainder");
    }
    retryExpiresAt = old.created + duration + remainder;
    remaining = retryExpiresAt - now;
    if (remaining <= 0) throw new Error("The new expiry is in the past");
  }
  if (retryExpiresAt !== undefined && !Number.isSafeInteger(retryExpiresAt)) throw new Error("Invalid TeamSpeak ban expiry");
  const replacement = banCommand(op.fields, capabilities.maxDuration, remaining);
  await send(buildCommand("bandel", { banid: op.id }));
  try {
    if (retryExpiresAt === undefined) {
      await send(replacement);
    } else {
      const seconds = retryExpiresAt - Math.floor(Date.now() / 1000);
      if (seconds <= 0) throw new Error("The new expiry is in the past");
      await send(banCommand(op.fields, capabilities.maxDuration, seconds));
    }
  } catch (error) {
    if (error instanceof BanOutcomeUnknownError) throw error;
    throw new BanReplacementError(error instanceof Error ? error.message : String(error), retryExpiresAt);
  }
  return {};
}
