import { FileTransferError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand, escape } from "@honeybbq/teamspeak-client/command";
import { readVoiceRows } from "./voice-rows.js";

export interface ChannelFileEntry {
  name: string;
  kind: "directory" | "file";
  size: number;
  modifiedAt: number;
}

export type ChannelFileFailure =
  | "denied"
  | "password"
  | "missing"
  | "unavailable"
  | "invalid"
  | "exists"
  | "outcomeUnknown";

export const MAX_SERVER_ICON_BYTES = 1024 * 1024;

export function validServerIconId(id: unknown): id is number {
  return typeof id === "number" && Number.isInteger(id) && id > 0 && id <= 0xffff_ffff;
}

export async function readServerIcons(client: Client): Promise<number[]> {
  const files = await readChannelFiles(client, "0", "/icons", "");
  return files.flatMap(file => {
    const match = /^icon_([1-9]\d{0,9})$/.exec(file.name);
    const id = Number(match?.[1]);
    return file.kind === "file" && file.size > 0 && validServerIconId(id) ? [id] : [];
  });
}

export function validChannelFilePath(path: unknown): path is string {
  if (typeof path !== "string" || !path.startsWith("/") || /[\\\x00-\x1f\x7f]/.test(path) ||
      Buffer.byteLength(path, "utf8") > 4096 || Buffer.from(path).toString() !== path) return false;
  return path === "/" || path.slice(1).split("/").every(part => part !== "." && part !== ".." && part.length > 0);
}

export function classifyChannelFileError(error: unknown): ChannelFileFailure {
  const code = channelFileErrorCode(error);
  if (code === 781) return "password";
  if (code === 2568 || code === 2049) return "denied";
  if (code === 2050) return "exists";
  if (code === 2051) return "missing";
  if (code === 2048 || code === 768 || code === 2054) return "invalid";
  return "unavailable";
}

/** Expose only a canonical, safe numeric TS3 error id without changing the UI category. */
export function channelFileErrorCode(error: unknown): number | undefined {
  const id = error instanceof ServerError ? error.id : error instanceof FileTransferError
    ? /\(status=(\d+)\)$/.exec(error.message)?.[1] : undefined;
  if (!id || !/^\d+$/.test(id)) return undefined;
  const code = Number(id);
  return Number.isSafeInteger(code) ? code : undefined;
}

export async function createChannelFolder(client: Client, cid: string, path: string, passwordHash: string): Promise<void> {
  await client.execCommand(buildCommand("ftcreatedir", { cid, dirname: path, cpw: passwordHash }), 8_000);
}

export async function moveChannelFile(
  client: Client,
  cid: string,
  path: string,
  destinationPath: string,
  passwordHash: string,
  destinationChannelId = cid,
  destinationPasswordHash = "",
): Promise<void> {
  const params: Record<string, string> = { cid, cpw: passwordHash, oldname: path, newname: destinationPath };
  if (destinationChannelId !== cid) {
    params["tcid"] = destinationChannelId;
    params["tcpw"] = destinationPasswordHash;
  }
  await client.execCommand(buildCommand("ftrenamefile", params), 8_000);
}

export async function deleteChannelFile(
  client: Client, cid: string, path: string, passwordHash: string, additionalPaths: string[] = [],
): Promise<void> {
  const first = buildCommand("ftdeletefile", { cid, cpw: passwordHash, name: path });
  const rest = additionalPaths.map(name => `|name=${escape(name)}`).join("");
  await client.execCommand(first + rest, 8_000);
}

export async function readChannelFiles(client: Client, cid: string, path: string, passwordHash: string): Promise<ChannelFileEntry[]> {
  const command = buildCommand("ftgetfilelist", { cid, path, cpw: passwordHash });
  let rows: Record<string, string>[];
  try {
    rows = await readVoiceRows(client, command, 8_000);
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") return [];
    throw error;
  }
  return rows.flatMap(({ name, type, size, datetime }) => {
    const bytes = Number(size);
    const modifiedAt = Number(datetime) * 1000;
    if (!name || name.includes("/") || !validChannelFilePath("/" + name) ||
        (type !== "0" && type !== "1") || !Number.isSafeInteger(bytes) || bytes < 0 ||
        !Number.isSafeInteger(modifiedAt) || modifiedAt < 0 || modifiedAt > 8.64e15) return [];
    return [{ name, kind: type === "0" ? "directory" : "file", size: bytes, modifiedAt }];
  });
}
