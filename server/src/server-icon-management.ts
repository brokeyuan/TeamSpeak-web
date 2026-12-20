import type { Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import { deleteChannelFile, validServerIconId } from "./channel-files.js";
import { writeClientPermission } from "./client-permissions.js";
import type { ClientEntry, ServerIconTarget } from "./protocol.js";

const positiveDatabaseId = /^[1-9]\d{0,19}$/;
const commandUniqueIdentifier = /^[A-Za-z0-9+/=_-]{1,128}$/;

export async function canManageServerIcons(client: Client): Promise<boolean> {
  try {
    const rows = await client.execCommandWithResponse("permget permsid=b_icon_manage", 3500);
    return rows.some(row => row["permsid"] === "b_icon_manage" && row["permvalue"] === "1");
  } catch {
    return false;
  }
}

export async function deleteServerIcon(client: Client, iconId: unknown): Promise<void> {
  if (!validServerIconId(iconId) || iconId < 1000) throw new Error("Invalid TeamSpeak server icon");
  await deleteChannelFile(client, "0", "/icon_" + iconId, "");
}

export async function assignServerIcon(
  client: Client, iconId: unknown, target: ServerIconTarget, member?: ClientEntry,
): Promise<void> {
  if (iconId !== 0 && !validServerIconId(iconId)) throw new Error("Invalid TeamSpeak server icon");
  if (target.kind === "server") {
    await client.execCommand(buildCommand("serveredit", { virtualserver_icon_id: String(iconId) }), 5000);
    return;
  }
  const value = iconId | 0;
  if (target.kind === "member") {
    if (!member || member.uid !== target.uid || member.id !== target.id) throw new Error("The TeamSpeak member is no longer available");
    await writeClientPermission(client, member, "client", { id: "i_icon_id", value });
    return;
  }
  if (target.kind === "clientDatabase") {
    if (!positiveDatabaseId.test(target.databaseId ?? "")) throw new Error("Invalid TeamSpeak icon target");
    if (target.uid !== undefined && (
      typeof target.uid !== "string" ||
      !commandUniqueIdentifier.test(target.uid)
    )) {
      throw new Error("Invalid TeamSpeak icon target");
    }
    await writeClientPermission(client, target, "client", {
      id: "i_icon_id",
      value: iconId === 0 ? null : value,
    });
    return;
  }
  if (iconId === 0) throw new Error("Invalid TeamSpeak server icon");
  if (typeof target.id !== "string" || !/^[1-9]\d{0,19}$/.test(target.id)) throw new Error("Invalid TeamSpeak icon target");
  const permission = { permsid: "i_icon_id", permvalue: String(value) };
  switch (target.kind) {
    case "serverGroup":
      await client.execCommand(buildCommand("servergroupaddperm", {
        sgid: target.id, ...permission, permnegated: "0", permskip: "0",
      }), 5000);
      break;
    case "channelGroup":
      await client.execCommand(buildCommand("channelgroupaddperm", { cgid: target.id, ...permission }), 5000);
      break;
    case "channel":
      await client.execCommand(buildCommand("channeladdperm", { cid: target.id, ...permission }), 5000);
      break;
    default:
      throw new Error("Invalid TeamSpeak icon target");
  }
}
