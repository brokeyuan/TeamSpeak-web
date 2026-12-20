import { CommandTimeoutError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import type {
  ChannelEntry,
  PrivilegeKeyCapabilities,
  PrivilegeKeyEntry,
  PrivilegeKeyFailure,
  PrivilegeKeyManagementFailure,
  PrivilegeKeyGroup,
  PrivilegeKeyGroups,
  PrivilegeKeyOperation,
} from "./protocol.js";
import { cachedPermissionValues } from "./needed-permissions.js";
import { readVoiceRows } from "./voice-rows.js";

const tokenList = "b_virtualserver_token_list";
const tokenAdd = "b_virtualserver_token_add";
const tokenDelete = "b_virtualserver_token_delete";
const tokenUse = "b_virtualserver_token_use";
const memberAddPower = "i_group_member_add_power";
const blankGroups: PrivilegeKeyGroups = { available: false, server: [], channel: [] };

export class PrivilegeKeyError extends Error {
  constructor(readonly failure: PrivilegeKeyManagementFailure, readonly code?: string) {
    super(failure);
  }
}

export class PrivilegeKeyUseError extends Error {
  constructor(readonly failure: PrivilegeKeyFailure, readonly code?: number) {
    super(failure);
  }
}

const validId = (value: unknown): value is string => typeof value === "string" && /^[1-9]\d{0,19}$/.test(value);
const validDescription = (value: unknown): value is string => typeof value === "string" && value.length <= 100 &&
  !/[\u0000-\u001f\u007f]/.test(value);
const validKey = (value: unknown): value is string => typeof value === "string" && value.length > 0 &&
  value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value);
const integer = (value: string | undefined): number | undefined => value !== undefined && /^-?\d+$/.test(value)
  ? Number(value) : undefined;
const errorId = (error: ServerError): string => error.id.replace(/^0+/, "") || "0";
const privilegeKeyServerError = (code: string): PrivilegeKeyUseError => {
  if (!/^\d{1,6}$/.test(code)) return new PrivilegeKeyUseError("unavailable");
  const value = Number(code);
  return Number.isSafeInteger(value)
    ? new PrivilegeKeyUseError("serverError", value)
    : new PrivilegeKeyUseError("unavailable");
};
const epoch = (value: string | undefined): number | undefined => {
  if (!/^\d{1,13}$/.test(value ?? "")) return undefined;
  const time = Number(value);
  return time >= 1_000_000_000_000 ? Math.floor(time / 1000) : time;
};

interface CommandError {
  id: string;
  returnCode?: number;
}

function packetErrors(packet: Packet): CommandError[] {
  const packetType = packet.typeFlagged & 0x0f;
  if (packetType !== 2 && packetType !== 3) return [];
  const text = Buffer.from(packet.data).toString("utf8");
  return text.split(/[\0\r\n]+/).flatMap(record => {
    if (!/(?:^|\s)error(?:\s|$)/.test(record)) return [];
    const id = record.match(/(?:^|\s)id=(\d+)(?=\s|$)/)?.[1]?.replace(/^0+/, "");
    if (!id) return [];
    const wireReturnCode = record.match(/(?:^|\s)return_code=(\d+)(?=\s|$)/)?.[1];
    const returnCode = wireReturnCode === undefined ? undefined : Number(wireReturnCode);
    return [{
      id,
      ...(returnCode !== undefined && Number.isSafeInteger(returnCode) ? { returnCode } : {}),
    }];
  });
}

/**
 * The TypeScript SDK currently waits only for the `return_code` parameter.
 * TS3 can omit it on an error response. Observe the same packet stream the
 * native handler receives so command errors still map to native-client
 * behavior instead of becoming misleading timeouts.
 */
function observeTokenUseErrors(client: Client): {
  next: Promise<string>;
  dispose: () => void;
} {
  const handler = client.handler;
  const previousPacket = handler.onPacket;
  const previousSend = handler.sendPacket;
  let expectedReturnCode: number | undefined;
  let observing = true;
  const debug = process.env["TSWEB_PRIVILEGE_KEY_DEBUG"] === "1";
  let resolveNext!: (code: string) => void;
  const next = new Promise<string>(resolve => {
    resolveNext = resolve;
  });
  const observePacket = (packet: Packet): void => {
    if (!observing) {
      previousPacket?.(packet);
      return;
    }
    const errors = packetErrors(packet);
    if (debug && errors.length > 0) {
      console.info(
        "[ts] privilege-key packet errors=" +
        errors.map(error => `${error.id}:${error.returnCode ?? "none"}`).join(",") +
        ` expected=${expectedReturnCode ?? "pending"}`,
      );
    }
    if (expectedReturnCode !== undefined) {
      const match = errors.find(error => error.returnCode === expectedReturnCode);
      if (match) resolveNext(match.id);
    }
    previousPacket?.(packet);
  };
  const observeSend = (packetType: number, data: Uint8Array, flags: number): void => {
    if (observing && packetType === 2) {
      const command = Buffer.from(data).toString("utf8");
      if (/^tokenuse(?:\s|$)/.test(command)) {
        const wireReturnCode = command.match(/(?:^|\s)return_code=(\d+)(?=\s|$)/)?.[1];
        const returnCode = wireReturnCode === undefined ? undefined : Number(wireReturnCode);
        if (returnCode !== undefined && Number.isSafeInteger(returnCode)) {
          expectedReturnCode = returnCode;
        }
        if (debug) {
          console.info(`[ts] privilege-key tokenuse correlation=${returnCode ?? "none"}`);
        }
      }
    }
    previousSend.call(handler, packetType, data, flags);
  };
  handler.onPacket = observePacket;
  handler.sendPacket = observeSend;
  return {
    next,
    dispose() {
      observing = false;
      if (handler.onPacket === observePacket) handler.onPacket = previousPacket;
      if (handler.sendPacket === observeSend) handler.sendPacket = previousSend;
    },
  };
}

interface PermissionSnapshot {
  capabilities: PrivilegeKeyCapabilities;
  memberAddPower?: number;
  queryAvailable: boolean;
}

async function readPermissions(client: Client): Promise<PermissionSnapshot> {
  const names = [tokenList, tokenAdd, tokenDelete, tokenUse, memberAddPower];
  const debug = process.env["TSWEB_PRIVILEGE_KEY_DEBUG"] === "1";
  const cached = await cachedPermissionValues(client, names, 250, true);
  let values: ReadonlyMap<string, number>;
  if (cached) {
    values = cached.byName;
  } else {
    let rows: Record<string, string>[];
    try {
      rows = await client.execCommandWithResponse(
        "permget " + names.map(name => "permsid=" + name).join("|"),
        3500,
      );
    } catch (error) {
      if (!(error instanceof ServerError) || errorId(error) !== "2568") throw error;
      if (debug) console.info("[ts] privilege-key combined permission probe unavailable; probing individually");
      // One unavailable permission rejects the combined probe. Probe each value
      // independently so token-use permission remains discoverable for guests.
      rows = [];
      for (const name of names) {
        try {
          rows.push(...await client.execCommandWithResponse("permget permsid=" + name, 3500));
        } catch (permissionError) {
          if (!(permissionError instanceof ServerError) || errorId(permissionError) !== "2568") {
            throw permissionError;
          }
          if (debug) console.info(`[ts] privilege-key permission unavailable: ${name}`);
        }
      }
    }
    values = new Map(rows.flatMap(row => {
      const name = row["permsid"];
      const value = integer(row["permvalue"]);
      return name && value !== undefined ? [[name, value] as const] : [];
    }));
  }
  if (debug) {
    console.info(`[ts] privilege-key permission source: ${cached ? "needed-permissions" : "permget"}`);
    console.info("[ts] privilege-key permission values: " + names
      .map(name => `${name}=${values.get(name) ?? "unavailable"}`)
      .join(" "));
  }
  return {
    capabilities: {
      list: values.get(tokenList) === 1,
      create: values.get(tokenAdd) === 1,
      delete: values.get(tokenDelete) === 1,
      use: (values.get(tokenUse) ?? 0) > 0,
    },
    memberAddPower: values.get(memberAddPower),
    queryAvailable: cached !== undefined || values.size > 0,
  };
}

/**
 * Redeem a privilege key without retaining or echoing its value. The duplicate
 * result is intentionally successful because TS3 already applied the token.
 */
export async function usePrivilegeKey(
  client: Client,
  key: string,
  active: () => boolean,
  timeoutMs = 9_000,
): Promise<"applied" | "duplicate"> {
  if (typeof key !== "string" || key.length === 0 || key.length > 40 ||
      /[\u0000-\u001f\u007f]/.test(key)) {
    throw new PrivilegeKeyUseError("invalid");
  }
  if (!active()) throw new PrivilegeKeyUseError("disconnected");
  const deadline = Date.now() + timeoutMs;
  let floodAttempt = 0;
  for (;;) {
    const remaining = deadline - Date.now();
    if (!active()) throw new PrivilegeKeyUseError("disconnected");
    if (remaining <= 0) throw new PrivilegeKeyUseError("timeout");
    const observer = observeTokenUseErrors(client);
    try {
      const observedError = observer.next.then(code => ({
        kind: "serverError" as const,
        code,
      }));
      const command = client.execCommand(buildCommand("tokenuse", { token: key }), remaining);
      const result = await Promise.race([
        command.then(() => ({ kind: "completed" as const })),
        observedError,
      ]);
      if (result.kind === "completed") return "applied";
      if (result.code === "2561") return "duplicate";
      if (result.code === "3840") throw new PrivilegeKeyUseError("invalid");
      if (result.code === "2564") throw new PrivilegeKeyUseError("defaultGroup");
      if (result.code === "524") {
        const wait = Math.min(
          1_500 * 2 ** Math.min(floodAttempt, 1),
          deadline - Date.now(),
        );
        if (wait <= 0) throw new PrivilegeKeyUseError("timeout");
        floodAttempt++;
        await new Promise(resolve => setTimeout(resolve, wait));
        continue;
      }
      throw privilegeKeyServerError(result.code);
    } catch (error) {
      if (error instanceof PrivilegeKeyUseError) throw error;
      if (error instanceof ServerError) {
        const code = errorId(error);
        if (process.env["TSWEB_PRIVILEGE_KEY_DEBUG"] === "1") {
          console.info(`[ts] privilege-key tokenuse server error id=${code}`);
        }
        // PermissionDuplicateEntry means the rights from this token are already
        // held by the current identity, so the native client treats it as done.
        if (code === "2561") return "duplicate";
        if (code === "3840") throw new PrivilegeKeyUseError("invalid");
        if (code === "2564") throw new PrivilegeKeyUseError("defaultGroup");
        if (code === "524") {
          const wait = Math.min(
            1_500 * 2 ** Math.min(floodAttempt, 1),
            deadline - Date.now(),
          );
          if (wait <= 0) throw new PrivilegeKeyUseError("timeout");
          floodAttempt++;
          await new Promise(resolve => setTimeout(resolve, wait));
          continue;
        }
        if (!active()) throw new PrivilegeKeyUseError("disconnected");
        throw privilegeKeyServerError(code);
      }
      if (error instanceof CommandTimeoutError) {
        if (process.env["TSWEB_PRIVILEGE_KEY_DEBUG"] === "1") {
          console.info("[ts] privilege-key tokenuse command timeout");
        }
        throw new PrivilegeKeyUseError(active() ? "timeout" : "disconnected");
      }
      if (!active()) throw new PrivilegeKeyUseError("disconnected");
      if (process.env["TSWEB_PRIVILEGE_KEY_DEBUG"] === "1") {
        const name = error instanceof Error && /^[A-Za-z][A-Za-z0-9]*$/.test(error.name)
          ? error.name
          : "unknown";
        const message = error instanceof Error
          ? error.message.split(key).join("[redacted]").slice(0, 300)
          : "";
        const stack = error instanceof Error
          ? error.stack?.split(key).join("[redacted]").slice(0, 800)
          : "";
        console.info(
          `[ts] privilege-key tokenuse non-server error=${name} message=${message} stack=${stack}`,
        );
      }
      // SDK failures can include the complete command and token. Never expose
      // either value to the browser or server logs.
      throw new PrivilegeKeyUseError("unavailable");
    } finally {
      observer.dispose();
    }
  }
}

function parseGroup(row: Record<string, string>, idField: "sgid" | "cgid"): PrivilegeKeyGroup {
  const id = row[idField];
  const type = integer(row["type"]);
  const neededMemberAddPower = integer(row["n_member_addp"]);
  const wireIconId = integer(row["iconid"]);
  if (!validId(id) || typeof row["name"] !== "string" || type === undefined || neededMemberAddPower === undefined) {
    throw new PrivilegeKeyError("unavailable");
  }
  const iconId = wireIconId !== undefined && wireIconId >= -0x8000_0000 && wireIconId <= 0xffff_ffff
    ? wireIconId >>> 0 : undefined;
  return {
    id,
    name: row["name"],
    type,
    neededMemberAddPower,
    isDefault: integer(row["flagdefault"]) === 1,
    ...(iconId ? { iconId } : {}),
  };
}

function sortedGroups(rows: Record<string, string>[], idField: "sgid" | "cgid"): PrivilegeKeyGroup[] {
  return rows.map(row => ({
    group: parseGroup(row, idField),
    sortId: /^\d{1,20}$/.test(row["sortid"] ?? "") ? row["sortid"]! : "0",
  })).sort((left, right) => {
    const primary = BigInt(left.sortId) - BigInt(right.sortId);
    const order = primary || BigInt(left.group.id) - BigInt(right.group.id);
    return order < 0n ? -1 : order > 0n ? 1 : 0;
  }).map(entry => entry.group);
}

async function optionalGroupRows(client: Client, command: string): Promise<Record<string, string>[] | undefined> {
  try {
    return await readVoiceRows(client, command, 4000);
  } catch (error) {
    if (error instanceof ServerError && errorId(error) === "1281") return [];
    if (error instanceof ServerError && errorId(error) === "2568") return undefined;
    throw error;
  }
}

async function readGroups(client: Client, permissions: PermissionSnapshot): Promise<PrivilegeKeyGroups> {
  const [serverRows, channelRows] = await Promise.all([
    optionalGroupRows(client, "servergrouplist"),
    optionalGroupRows(client, "channelgrouplist"),
  ]);
  if (!serverRows || !channelRows) {
    return { ...blankGroups, ...(permissions.memberAddPower !== undefined ? { memberAddPower: permissions.memberAddPower } : {}) };
  }
  try {
    return {
      available: true,
      ...(permissions.memberAddPower !== undefined ? { memberAddPower: permissions.memberAddPower } : {}),
      server: sortedGroups(serverRows, "sgid"),
      channel: sortedGroups(channelRows, "cgid"),
    };
  } catch {
    throw new PrivilegeKeyError("unavailable");
  }
}

async function readTokenRows(client: Client): Promise<Record<string, string>[]> {
  try {
    return await readVoiceRows(client, "tokenlist", 5000);
  } catch (error) {
    if (error instanceof ServerError && errorId(error) === "1281") return [];
    throw error;
  }
}

function normalizeRows(
  rows: Record<string, string>[],
  groups: PrivilegeKeyGroups,
  channels: ReadonlyMap<string, ChannelEntry>,
): PrivilegeKeyEntry[] {
  return rows.map(row => {
    const key = row["token"];
    const type = integer(row["token_type"]);
    const groupId = row["token_id1"];
    const channelId = row["token_id2"];
    const description = row["token_description"] ?? "";
    const created = epoch(row["token_created"]);
    if (!validKey(key) || (type !== 0 && type !== 1) || !validId(groupId) || created === undefined ||
        !validDescription(description) || channelId === undefined) {
      throw new PrivilegeKeyError("unavailable");
    }
    if (type === 1 && !validId(channelId)) throw new PrivilegeKeyError("unavailable");
    const group = (type === 0 ? groups.server : groups.channel).find(item => item.id === groupId);
    const channel = type === 1 ? channels.get(channelId) : undefined;
    return {
      key,
      type,
      groupId,
      groupName: group?.name ?? "Unknown Group",
      ...(group?.iconId ? { groupIconId: group.iconId } : {}),
      ...(type === 1 ? { channelId, channelName: channel?.name ?? "Unknown Channel" } : {}),
      description,
      created,
    };
  });
}

function selectedGroup(
  groups: PrivilegeKeyGroups,
  op: Extract<PrivilegeKeyOperation, { action: "create" }>,
): PrivilegeKeyGroup {
  const collection = op.type === 0 ? groups.server : groups.channel;
  const group = collection.find(item => item.id === op.groupId && item.type === 1);
  if (!group) throw new PrivilegeKeyError("invalid");
  if (groups.memberAddPower === undefined || groups.memberAddPower < group.neededMemberAddPower) {
    throw new PrivilegeKeyError("denied");
  }
  return group;
}

export async function operatePrivilegeKeys(
  client: Client,
  op: PrivilegeKeyOperation,
  channels: ReadonlyMap<string, ChannelEntry>,
  active: () => boolean,
  deadline = Date.now() + 18_000,
) {
  if (!op || typeof op !== "object" || !["capabilities", "list", "create", "delete"].includes(op.action)) {
    throw new PrivilegeKeyError("invalid");
  }
  const permissions = await readPermissions(client);
  if (!active()) throw new PrivilegeKeyError("unavailable");
  // Menu capability checks only need the cached PermissionManager values.
  // Group catalogues are required when the workspace opens, but querying them
  // here makes the whole server menu compete for TS3's anti-flood budget.
  if (op.action === "capabilities") {
    return { capabilities: permissions.capabilities, groups: blankGroups };
  }
  const groups = await readGroups(client, permissions);
  if (!active()) throw new PrivilegeKeyError("unavailable");
  if (op.action === "list") {
    if (!permissions.capabilities.list) throw new PrivilegeKeyError("denied");
    const rows = normalizeRows(await readTokenRows(client), groups, channels);
    return { capabilities: permissions.capabilities, groups, rows };
  }

  const send = async (command: string) => {
    const remaining = deadline - Date.now();
    if (!active() || remaining <= 0) throw new PrivilegeKeyError("unavailable");
    try {
      await client.execCommand(command, Math.min(5000, remaining));
    } catch (error) {
      if (error instanceof ServerError) {
        if (errorId(error) === "2568") throw new PrivilegeKeyError("denied");
        throw new PrivilegeKeyError("unavailable", /^\d{1,6}$/.test(errorId(error)) ? errorId(error) : undefined);
      }
      // SDK timeout messages can include command arguments. Expose only the category.
      throw new PrivilegeKeyError("outcomeUnknown");
    }
  };

  if (op.action === "delete") {
    if (!permissions.capabilities.delete) throw new PrivilegeKeyError("denied");
    if (!validKey(op.key)) throw new PrivilegeKeyError("invalid");
    await send(buildCommand("tokendelete", { token: op.key }));
    return { capabilities: permissions.capabilities, groups };
  }

  if (!permissions.capabilities.create) throw new PrivilegeKeyError("denied");
  if ((op.type !== 0 && op.type !== 1) || !validId(op.groupId) || !validDescription(op.description)) {
    throw new PrivilegeKeyError("invalid");
  }
  selectedGroup(groups, op);
  if (op.type === 1 && (!validId(op.channelId) || !channels.has(op.channelId))) {
    throw new PrivilegeKeyError("invalid");
  }
  await send(buildCommand("tokenadd", {
    tokentype: String(op.type),
    tokenid1: op.groupId,
    tokenid2: op.type === 1 ? op.channelId! : "0",
    tokendescription: op.description,
  }));
  return { capabilities: permissions.capabilities, groups };
}
