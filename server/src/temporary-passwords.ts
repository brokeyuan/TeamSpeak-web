import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import type { ChannelEntry, TemporaryPasswordEntry, TemporaryPasswordFailure, TemporaryPasswordOperation } from "./protocol.js";
import { readVoiceRows } from "./voice-rows.js";

const modify = "b_virtualserver_modify_temporary_passwords";
const modifyOwn = "b_virtualserver_modify_temporary_passwords_own";
const maxDuration = 31_536_000;

export class TemporaryPasswordError extends Error {
  constructor(readonly failure: TemporaryPasswordFailure, readonly code?: string) {
    super(failure);
  }
}

function epoch(value: string | undefined): number | undefined {
  if (!/^\d{1,13}$/.test(value ?? "")) return undefined;
  const time = Number(value);
  return time >= 1_000_000_000_000 ? Math.floor(time / 1000) : time;
}

async function readTemporaryPasswords(client: Client, ownUid: string): Promise<TemporaryPasswordEntry[]> {
  let rows: Record<string, string>[];
  try {
    rows = await readVoiceRows(client, "servertemppasswordlist", 5000);
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") return [];
    throw error;
  }
  return rows.map(row => {
    const password = row["pw_clear"];
    const channelId = row["tcid"];
    const start = epoch(row["start"]);
    const end = epoch(row["end"]);
    if (!password || !/^\d{1,20}$/.test(channelId ?? "") || start === undefined || end === undefined) {
      throw new TemporaryPasswordError("unavailable");
    }
    return {
      password,
      description: row["desc"] ?? "",
      creator: row["nickname"] ?? "",
      own: Boolean(ownUid && ownUid === row["uid"]),
      start,
      end,
      channelId: channelId!,
    };
  });
}

async function permissions(client: Client) {
  let rows: Record<string, string>[];
  try {
    rows = await client.execCommandWithResponse("permget permsid=" + modify + "|permsid=" + modifyOwn, 3500);
  } catch (error) {
    if (!(error instanceof ServerError) || error.id !== "2568") throw error;
    return null;
  }
  const allowed = (name: string) => rows.some(row => row["permsid"] === name && row["permvalue"] === "1");
  const all = allowed(modify);
  const own = allowed(modifyOwn);
  return { list: all || own, create: all || own, deleteAny: all, deleteOwn: own };
}

const validField = (value: unknown): value is string => typeof value === "string" && value.length <= 100 &&
  !/[\u0000-\u001f\u007f]/.test(value);

export async function operateTemporaryPasswords(
  client: Client, op: TemporaryPasswordOperation, ownUid: string,
  channel: ChannelEntry | undefined, protectedPassword: (password: string) => string,
  active: () => boolean, deadline = Date.now() + 18_000,
) {
  if (!op || typeof op !== "object" || !["capabilities", "list", "create", "delete"].includes(op.action)) {
    throw new TemporaryPasswordError("invalid");
  }
  const capabilities = await permissions(client);
  if (!active()) throw new TemporaryPasswordError("unavailable");
  if (!capabilities) {
    const restricted = { list: false, create: false, deleteAny: false, deleteOwn: false };
    if (op.action !== "capabilities" && op.action !== "list") throw new TemporaryPasswordError("denied");
    try {
      const rows = await readTemporaryPasswords(client, ownUid);
      const readOnly = { ...restricted, list: true };
      return op.action === "list" ? { capabilities: readOnly, rows } : { capabilities: readOnly };
    } catch (error) {
      if (!(error instanceof ServerError) || error.id !== "2568") throw error;
      if (op.action === "list") throw new TemporaryPasswordError("denied");
      return { capabilities: restricted };
    }
  }
  if (op.action === "capabilities") return { capabilities };
  if (!capabilities.list) throw new TemporaryPasswordError("denied");
  if (op.action === "list") return { capabilities, rows: await readTemporaryPasswords(client, ownUid) };

  const send = async (command: string, mutating: boolean) => {
    const remaining = deadline - Date.now();
    if (!active() || remaining <= 0) throw new TemporaryPasswordError("unavailable");
    try {
      await client.execCommand(command, Math.min(5000, remaining));
    } catch (error) {
      if (error instanceof ServerError) {
        if (error.id === "1282") throw new TemporaryPasswordError("duplicate");
        if (error.id === "2568") throw new TemporaryPasswordError("denied");
        if (error.id === "781" && !mutating) throw new TemporaryPasswordError("wrongChannelPassword");
        throw new TemporaryPasswordError("unavailable", /^\d{1,6}$/.test(error.id) ? error.id : undefined);
      }
      // SDK timeouts can contain an unredacted command. Only report the outcome category.
      throw new TemporaryPasswordError(mutating ? "outcomeUnknown" : "unavailable");
    }
  };
  if (!validField(op.password) || !op.password) throw new TemporaryPasswordError("invalid");
  if (op.action === "delete") {
    if (!capabilities.deleteAny && !capabilities.deleteOwn) throw new TemporaryPasswordError("denied");
    await send(buildCommand("servertemppassworddel", { pw: op.password }), true);
    return {};
  }
  if (!capabilities.create) throw new TemporaryPasswordError("denied");
  if (!channel || channel.id !== op.channelId || !/^[1-9]\d{0,19}$/.test(channel.id) ||
      !validField(op.description) || !validField(op.channelPassword) ||
      !Number.isSafeInteger(op.duration) || op.duration < 60 || op.duration > maxDuration) {
    throw new TemporaryPasswordError("invalid");
  }
  if (channel.passwordProtected) {
    if (!op.channelPassword) throw new TemporaryPasswordError("channelPasswordRequired");
    await send(buildCommand("verifychannelpassword", { cid: channel.id, password: protectedPassword(op.channelPassword) }), false);
  }
  await send(buildCommand("servertemppasswordadd", {
    pw: op.password, desc: op.description, duration: String(op.duration), tcid: channel.id,
    tcpw: channel.passwordProtected ? op.channelPassword : "",
  }), true);
  return {};
}
