import type { Client } from "@honeybbq/teamspeak-client";
import { parseCommand } from "@honeybbq/teamspeak-client/command";

const replies = {
  channellist: ["notifychannellist"],
  clientlist: ["notifyclientlist"],
  permissionlist: ["notifypermissionlist"],
  servergrouplist: ["notifyservergrouplist"],
  servergroupclientlist: ["notifyservergroupclientlist", "sgid"],
  channelgrouplist: ["notifychannelgrouplist"],
  servergroupsbyclientid: ["notifyservergroupsbyclientid", "cldbid"],
  servergrouppermlist: ["notifyservergrouppermlist", "sgid"],
  channelgrouppermlist: ["notifychannelgrouppermlist", "cgid"],
  channelpermlist: ["notifychannelpermlist", "cid"],
  clientpermlist: ["notifyclientpermlist", "cldbid"],
  channelclientpermlist: ["notifychannelclientpermlist", "cid", "cldbid"],
  permoverview: ["notifypermoverview", "cid", "cldbid"],
  ftgetfilelist: ["notifyfilelist", "cid", "path"],
  banlist: ["notifybanlist"],
  servertemppasswordlist: ["notifyservertemppasswordlist"],
  tokenlist: ["notifytokenlist"],
} as const;

type Row = Record<string, string>;
interface PendingReply {
  notification: string;
  scope: { field: string; value: string }[];
  scopeMatched: boolean;
  seen: boolean;
  finish?: string;
  trailer?: string;
  finished: boolean;
  rows: Row[];
}

interface VoiceReadState {
  tail: Promise<void>;
  pending?: PendingReply;
}

const voiceReads = new WeakMap<Client, VoiceReadState>();

export class MissingVoiceRowsError extends Error {}

/** Collect list notifications which do not include the SDK request's return_code. */
export function attachVoiceRows(client: Client): (name: string, row: Row) => void {
  const state: VoiceReadState = { tail: Promise.resolve() };
  voiceReads.set(client, state);
  return (name, row) => {
    const reply = state.pending;
    if (!reply || (reply.notification !== name && reply.finish !== name && reply.trailer !== name)) return;
    if (reply.scope.length) {
      if (reply.scope.some(({ field, value }) => row[field] !== undefined && row[field] !== value)) reply.scopeMatched = false;
      if (reply.scope.every(({ field, value }) => row[field] === value)) reply.scopeMatched = true;
      if (!reply.scopeMatched) return;
    }
    if (reply.finish === name) {
      reply.finished = true;
      return;
    }
    reply.seen = true;
    if (Object.keys(row).length > 0) reply.rows.push(row);
  };
}

export function readVoiceRows(
  client: Client,
  command: string,
  timeoutMs: number,
  options: { allowEmpty?: boolean } = {},
): Promise<Row[]> {
  const parsed = parseCommand(command);
  const key = parsed?.name as keyof typeof replies;
  const reply = Object.hasOwn(replies, key) ? replies[key] : undefined;
  const state = voiceReads.get(client);
  if (!state || !parsed || !reply) return client.execCommandWithResponse(command, timeoutMs);
  const [notification, ...fields] = reply;
  const scope = fields.flatMap(field => parsed.params[field] ? [{ field, value: parsed.params[field] }] : []);

  // TS3 delivers each list before the command acknowledgement. Do not overlap
  // these reads because their notifications do not identify the request.
  const result = state.tail.then(async () => {
    const pending: PendingReply = {
      notification,
      scope,
      scopeMatched: false,
      seen: false,
      ...(key === "ftgetfilelist" ? { finish: "notifyfilelistfinished" } : {}),
      ...(key === "banlist" ? { trailer: "notifybanlistfinished" } : {}),
      finished: false,
      rows: [],
    };
    state.pending = pending;
    try {
      const sdkRows = await client.execCommandWithResponse(command, timeoutMs);
      if (pending.finish) {
        if (!pending.finished) throw new Error("TeamSpeak did not finish the channel file listing");
        return pending.rows;
      }
      if (pending.seen) {
        return key === "banlist"
          ? [...pending.rows, ...sdkRows.filter(row => row["count"] !== undefined && !row["banid"])]
          : pending.rows;
      }
      if (sdkRows.length) return sdkRows;
      if (options.allowEmpty) return [];
      throw new MissingVoiceRowsError("TeamSpeak acknowledged the list command without returning its data");
    } finally {
      state.pending = undefined;
    }
  });
  state.tail = result.then(() => {}, () => {});
  return result;
}
