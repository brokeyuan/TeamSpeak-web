import { getUidFromPublicKey, type Client, type ChannelInfo } from "@honeybbq/teamspeak-client";
import { parseCommand } from "@honeybbq/teamspeak-client/command";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import { attachVoiceRows } from "./voice-rows.js";
import { parseChannelProperties, parseClientProperties } from "./metadata.js";
import type { ChannelEntry, ClientEntry, ServerInfo } from "./protocol.js";

export type CapturedClient = Partial<ClientEntry> & Pick<
  ClientEntry,
  "id" | "nickname" | "uid" | "cid" | "type"
>;

interface WelcomeCaptureHandlers {
  onChannels(channels: ChannelInfo[]): void;
  onServerInfo(info: ServerInfo): void;
  onServerUpdated?(update: Partial<ServerInfo>): void;
  onPermissionGroupsChanged?(): void;
  onServerEdited?(invoker?: { id?: number; nickname?: string; uid?: string }): void;
  onClientEnter(client: CapturedClient): void;
  onClientMoved(id: number, cid: string, metadata?: {
    invokerID?: number;
    invokerName?: string;
    invokerUID?: string;
    reasonID?: number;
    reasonMsg?: string;
  }): void;
  onClientLeaveMetadata?(id: number, metadata: {
    targetID?: number;
    reasonID?: number;
    duration?: number;
    invoker?: { id?: number; nickname?: string; uid?: string };
  }): void;
  onClientBanned?(id: number, metadata: {
    invoker?: string;
    duration?: number;
    permanent: boolean;
    isAntiflood?: boolean;
  }): void;
  onChannelUpdate?(
    update: Partial<ChannelEntry> & { id: string },
    detailChanged?: boolean,
    orderChanged?: boolean,
    invoker?: { id?: number; nickname?: string; uid?: string },
    eventType?: "created" | "edited" | "moved",
  ): void;
  onChannelRemove?(id: string, invoker?: { id?: number; nickname?: string; uid?: string }): void;
  onClientUpdate?(
    update: Partial<ClientEntry> & { id: number },
    invoker?: { id?: number; nickname?: string; uid?: string },
  ): void;
  onClientGroupChanged?(
    kind: "server" | "channel",
    clientId: number,
    groupId: string,
    added: boolean,
    invoker?: { id?: number; nickname?: string; uid?: string },
    inheritedChannelId?: string,
  ): void;
}

/**
 * Observe the normal client welcome sequence before the SDK discards its data
 * rows. This is the same data a desktop TeamSpeak client uses to build its UI,
 * and unlike explicit list queries it does not require ServerQuery permissions.
 */
export function attachWelcomeCapture(client: Client, handlers: WelcomeCaptureHandlers): void {
  const original = client.handler.onPacket;
  const channels = new Map<bigint, ChannelInfo>();
  const onVoiceRow = attachVoiceRows(client);
  const handshake = { serverUid: "" };

  client.handler.onPacket = (packet) => {
    try {
      capturePacket(packet, channels, handlers, onVoiceRow, handshake);
    } catch (err) {
      console.warn("[ts] welcome capture failed:", err);
    } finally {
      original?.(packet);
    }
  };
}

function capturePacket(
  packet: Packet,
  channels: Map<bigint, ChannelInfo>,
  handlers: WelcomeCaptureHandlers,
  onVoiceRow: (name: string, row: Record<string, string>) => void,
  handshake: { serverUid: string },
): void {
  const packetType = packet.typeFlagged & 0x0f;
  if ((packetType !== 2 && packetType !== 3) || packet.data.length === 0) return;

  const payload = Buffer.from(packet.data).toString("utf8");
  let channelSnapshotChanged = false;

  for (const line of payload.split("\0").join("\n").split("\n")) {
    const trimmed = line.replace(/\r$/, "");
    if (!trimmed) continue;

    let inheritedChannelID: string | undefined;
    for (const row of splitRows(trimmed)) {
      const parsed = parseDataRow(row);
      if (!parsed) continue;
      onVoiceRow(parsed.name, parsed.params);
      if (
        parsed.name === "notifychannelpermhints" &&
        !isValidChannelPermissionHintsUpdate(row, parsed.params)
      ) {
        continue;
      }

      const rowChannelID = parsed.params["ctid"] ?? parsed.params["cid"];
      if (rowChannelID !== undefined) inheritedChannelID = rowChannelID;

      if (parsed.name === "notifycliententerview") {
        const properties = parseClientProperties(parsed.params);
        const id = properties.id ?? 0;
        if (id > 0) {
          handlers.onClientEnter({
            ...properties,
            id,
            nickname: properties.nickname ?? "",
            uid: properties.uid ?? "",
            cid: properties.cid ?? rowChannelID ?? inheritedChannelID ?? "0",
            type: properties.type ?? 0,
            ...(properties.serverGroups === undefined ? {} : { serverGroups: properties.serverGroups }),
          });

          if (handlers.onClientUpdate && hasAdditionalClientProperties(parsed.params)) {
            handlers.onClientUpdate({ ...properties, id });
          }
        }
      } else if (parsed.name === "notifyclientmoved") {
        const id = parseNumber(parsed.params["clid"]);
        const cid = rowChannelID ?? inheritedChannelID;
        if (id > 0 && cid !== undefined) {
          handlers.onClientMoved(id, cid, {
            invokerID: parseOptionalNumber(parsed.params["invokerid"]),
            invokerName: parsed.params["invokername"],
            invokerUID: parsed.params["invokeruid"],
            reasonID: parseOptionalNumber(parsed.params["reasonid"]),
            reasonMsg: parsed.params["reasonmsg"] ?? parsed.params["msg"],
          });
        }
      } else if (parsed.name === "notifyclientleftview") {
        const id = parseNumber(parsed.params["clid"]);
        const seconds = parsed.params["bantime"] ?? parsed.params["ban_time"] ?? parsed.params["time"];
        const duration = seconds !== undefined && /^-?\d{1,10}$/.test(seconds) ? Number(seconds) : undefined;
        if (id > 0) {
          handlers.onClientLeaveMetadata?.(id, {
            targetID: parseOptionalNumber(parsed.params["targetid"]),
            reasonID: parseOptionalNumber(parsed.params["reasonid"]),
            duration,
            invoker: {
              id: parseOptionalNumber(parsed.params["invokerid"]),
              nickname: parsed.params["invokername"],
              uid: parsed.params["invokeruid"],
            },
          });
          if (parsed.params["reasonid"] === "6") {
            handlers.onClientBanned?.(id, {
              invoker: parsed.params["invokername"],
              duration,
              permanent: duration === undefined || duration <= 0,
              isAntiflood: parsed.params["is_antiflood"] === "1",
            });
          }
        }
      } else if (parsed.name === "notifyclientupdated") {
        const update = parseClientProperties(parsed.params);
        const id = update.id;
        if (id !== undefined && id > 0) {
          handlers.onClientUpdate?.({ ...update, id }, {
            id: parseOptionalNumber(parsed.params["invokerid"]),
            nickname: parsed.params["invokername"],
            uid: parsed.params["invokeruid"],
          });
        }
      } else if (parsed.name === "notifyservergroupclientadded" ||
          parsed.name === "notifyservergroupclientdeleted") {
        const clientId = parseNumber(parsed.params["clid"]);
        const groupId = parsed.params["sgid"];
        if (clientId > 0 && groupId) {
          handlers.onClientGroupChanged?.(
            "server",
            clientId,
            groupId,
            parsed.name === "notifyservergroupclientadded",
            readInvoker(parsed.params),
          );
        }
      } else if (parsed.name === "notifyclientchannelgroupchanged") {
        const clientId = parseNumber(parsed.params["clid"]);
        const groupId = parsed.params["cgid"];
        if (clientId > 0 && groupId) {
          handlers.onClientGroupChanged?.(
            "channel",
            clientId,
            groupId,
            true,
            readInvoker(parsed.params),
            parsed.params["client_channel_group_inherited_channel_id"] ||
               parsed.params["cgi"] ||
              parsed.params["ctid"],
          );
        }
      }

      // TS3 normally omits the server UID from a guest's initserver. The
      // server public key in the SDK handshake identifies this connection.
      if (parsed.name === "initivexpand2" || parsed.name === "clientinitiv") {
        const publicKey = parsed.params["omega"];
        if (publicKey && !handshake.serverUid) handshake.serverUid = getUidFromPublicKey(publicKey);
      }
      if (parsed.name === "initserver") {
        if (
          parsed.params["virtualserver_name"] !== undefined ||
          parsed.params["virtualserver_unique_identifier"] !== undefined ||
          parsed.params["virtualserver_maxclients"] !== undefined
        ) {
          handlers.onServerInfo(toServerInfo(parsed.params, handshake.serverUid));
        }
      }
      if (parsed.name === "notifyserverupdated" || parsed.name === "notifyserveredited") {
        const update = parseServerProperties(parsed.params);
        if (Object.keys(update).length) handlers.onServerUpdated?.(update);
        if (parsed.name === "notifyserveredited") {
          handlers.onServerEdited?.({
            id: parseOptionalNumber(parsed.params["invokerid"]),
            nickname: parsed.params["invokername"],
            uid: parsed.params["invokeruid"],
          });
        }
      }

      const channelProperties = parseChannelProperties(parsed.params);
      const channelID = channelProperties.id;
      const detailsEdited = parsed.name === "notifychanneledited";
      const channelStateUpdate = detailsEdited ||
        parsed.name === "notifychanneldescriptionchanged" ||
        parsed.name === "notifychannelupdated" ||
        parsed.name === "notifychannelpermhints";
      const isChannelEvent = parsed.name === "notifychannelcreated" ||
        detailsEdited ||
        parsed.name === "notifychannelmoved" ||
        parsed.name === "notifychanneldeleted";

      if (channelID !== undefined && channelID !== "" &&
          (isChannelEvent || channelStateUpdate || channelProperties.name !== undefined)) {
        const invoker = readInvoker(parsed.params);
        const update = { ...channelProperties, id: channelID };
        const eventType = parsed.name === "notifychannelcreated"
          ? "created"
          : parsed.name === "notifychannelmoved"
            ? "moved"
            : "edited";
        const orderChanged = parsed.name === "notifychannelmoved";
        channelSnapshotChanged = true;

        if (parsed.name === "notifychanneldeleted") {
          try {
            channels.delete(BigInt(channelID));
          } catch {
            // Keep the callback for malformed-but-notifiable ids.
          }
          handlers.onChannelRemove?.(channelID, invoker);
        } else if (isChannelEvent || channelStateUpdate || channelProperties.name !== undefined) {
          applyChannelProperties(channels, channelProperties);
          handlers.onChannelUpdate?.(update, detailsEdited, orderChanged, invoker, eventType);
        }
      } else if (parsed.name === "notifychanneldeleted") {
        const deletedID = parsed.params["cid"];
        if (deletedID !== undefined && deletedID !== "") {
          const invoker = readInvoker(parsed.params);
          channelSnapshotChanged = true;
          try {
            channels.delete(BigInt(deletedID));
          } catch {
            // Keep the callback for malformed-but-notifiable ids.
          }
          handlers.onChannelRemove?.(deletedID, invoker);
        }
      }
    }
  }

  if (channelSnapshotChanged && channels.size > 0 && !handlers.onChannelUpdate) {
    handlers.onChannels([...channels.values()]);
  }
}

function readInvoker(params: Record<string, string>): { id?: number; nickname?: string; uid?: string } | undefined {
  const invoker = {
    id: parseOptionalNumber(params["invokerid"]),
    nickname: params["invokername"],
    uid: params["invokeruid"],
  };
  return invoker.id !== undefined || invoker.nickname !== undefined || invoker.uid !== undefined
    ? invoker : undefined;
}

function isValidChannelPermissionHintsUpdate(
  row: string,
  params: Record<string, string>,
): boolean {
  const channelID = params["cid"];
  const rawHints = params["channel_permission_hints"];
  if (
    channelID === undefined ||
    !/^[1-9]\d{0,19}$/.test(channelID) ||
    rawHints === undefined
  ) {
    return false;
  }

  // The desktop client initializes this value to -1. Every other valid value
  // is a non-negative permission bit mask.
  if (rawHints !== "-1") {
    if (!/^\d{1,16}$/.test(rawHints)) return false;
    const hints = Number(rawHints);
    if (!Number.isSafeInteger(hints)) return false;
  }

  // A duplicated wire field has ambiguous authority. Keep the last confirmed
  // snapshot rather than letting parser order choose one of the values.
  const count = (name: string) =>
    row.match(new RegExp(`(?:^|\\s)${name}=`, "g"))?.length ?? 0;
  return count("cid") === 1 && count("channel_permission_hints") === 1;
}

function applyChannelProperties(
  channels: Map<bigint, ChannelInfo>,
  update: Partial<ChannelEntry>,
): void {
  if (update.id === undefined || update.id === "") return;

  try {
    const id = BigInt(update.id);
    const previous = channels.get(id);
    const name = update.name ?? previous?.name;
    const parentID = update.parentID ?? previous?.parentID.toString();
    if (name === undefined || parentID === undefined) return;

    channels.set(id, {
      id,
      parentID: BigInt(parentID),
      name,
      description: update.description ?? previous?.description ?? "",
    });
  } catch {
    // Ignore malformed rows without letting one packet prevent later updates.
  }
}

function hasAdditionalClientProperties(params: Record<string, string>): boolean {
  return [
    "client_channel_group_id",
    "client_channel_group_inherited_channel_id",
    "client_nickname_phonetic",
    "client_description",
    "client_platform",
    "client_version",
    "client_away",
    "client_away_message",
    "client_input_muted",
    "client_output_muted",
    "client_outputonly_muted",
    "client_input_hardware",
    "client_output_hardware",
    "client_input_deactivated",
    "client_is_recording",
    "client_is_streaming",
    "client_talk_power",
    "client_is_talker",
    "client_is_priority_speaker",
    "client_icon_id",
    "client_database_id",
    "client_myteamspeak_id",
    "client_myteamspeak_avatar",
    "client_user_tag",
    "client_meta_data",
    "client_permission_hints",
    "client_needed_serverquery_view_power",
    "client_month_bytes_uploaded",
    "client_month_bytes_downloaded",
    "client_total_bytes_uploaded",
    "client_total_bytes_downloaded",
    "client_unread_messages",
    "client_idle_time",
    "client_talk_request",
    "client_talk_request_msg",
    "client_integrations",
    "client_active_integrations_info",
    "client_volume_modificator",
    "client_default_channel",
    "client_default_token",
    "client_badges",
    "client_signed_badges",
    "client_flag_avatar",
  ].some((key) => Object.prototype.hasOwnProperty.call(params, key));
}

export function splitRows(line: string): string[] {
  if (!line.includes("|")) return [line];

  const firstSpace = line.indexOf(" ");
  if (firstSpace < 0) return line.split("|").filter(Boolean);

  const name = line.slice(0, firstSpace);
  const rest = line.slice(firstSpace + 1);
  if (name.includes("=")) return line.split("|").filter(Boolean);
  return rest.split("|").filter(Boolean).map((part) => `${name} ${part}`);
}

export function parseDataRow(row: string): { name: string; params: Record<string, string> } | null {
  const command = parseCommand(row);
  if (!command) return null;

  if (!command.name.includes("=")) return command;
  const equals = command.name.indexOf("=");
  return {
    name: "",
    params: {
      [command.name.slice(0, equals)]: command.name.slice(equals + 1),
      ...command.params,
    },
  };
}

export function toServerInfo(params: Record<string, string>, fallbackUid = ""): ServerInfo {
  return {
    name: "",
    uid: params["virtualserver_unique_identifier"] || fallbackUid,
    version: "",
    platform: "",
    clientsOnline: 0,
    maxClients: 0,
    channelsOnline: 0,
    uptime: "0",
    ...parseServerProperties(params),
  };
}

export function parseServerProperties(params: Record<string, unknown>): Partial<ServerInfo> {
  const props: Partial<ServerInfo> = {};
  const serverId = params["virtualserver_id"];
  if (typeof serverId === "string" && /^\d{1,20}$/.test(serverId)) props.serverId = serverId;
  const textFields = {
    name: "name", welcomeMessage: "welcomemessage", iconId: "icon_id",
    namePhonetic: "name_phonetic",
    version: "version", platform: "platform", capabilityExtensions: "capability_extensions",
    hostButtonUrl: "hostbutton_url", hostButtonGfxUrl: "hostbutton_gfx_url",
    hostButtonTooltip: "hostbutton_tooltip", hostMessage: "hostmessage",
    hostBannerUrl: "hostbanner_url", hostBannerGfxUrl: "hostbanner_gfx_url",
  } as const;
  const countFields = {
    clientsOnline: "clientsonline", queryClientsOnline: "queryclientsonline", maxClients: "maxclients",
    channelsOnline: "channelsonline", licenseType: "license_type", reservedSlots: "reserved_slots", hostMessageMode: "hostmessage_mode",
    hostBannerGfxInterval: "hostbanner_gfx_interval", hostBannerMode: "hostbanner_mode",
  } as const;
  const wireCounters = {
    uptime: "uptime", uploadQuota: "upload_quota", downloadQuota: "download_quota",
    monthlyUploaded: "month_bytes_uploaded", monthlyDownloaded: "month_bytes_downloaded",
  } as const;
  for (const property of Object.keys(textFields) as (keyof typeof textFields)[]) {
    const value = params["virtualserver_" + textFields[property]];
    if (typeof value === "string") props[property] = value;
  }
  const groupFields = {
    defaultServerGroup: "default_server_group",
    defaultChannelGroup: "default_channel_group",
    defaultChannelAdminGroup: "default_channel_admin_group",
  } as const;
  for (const property of Object.keys(groupFields) as (keyof typeof groupFields)[]) {
    const value = params["virtualserver_" + groupFields[property]];
    if (typeof value === "string" && /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= 0xffff_ffff_ffff_ffffn) props[property] = value;
  }
  for (const property of Object.keys(countFields) as (keyof typeof countFields)[]) {
    const value = params["virtualserver_" + countFields[property]];
    if (typeof value === "string" && /^-?\d{1,9}$/.test(value)) props[property] = Number(value);
  }
  for (const property of Object.keys(wireCounters) as (keyof typeof wireCounters)[]) {
    const value = params["virtualserver_" + wireCounters[property]];
    if (typeof value === "string" && /^\d{1,20}$/.test(value) && BigInt(value) <= 0xffff_ffff_ffff_ffffn) props[property] = value;
  }
  const created = params["virtualserver_created"];
  if (typeof created === "string" && /^\d{1,12}$/.test(created)) props.created = Number(created);
  const webList = params["virtualserver_weblist_enabled"];
  if (webList === "0" || webList === "1") props.webListEnabled = webList === "1";
  const passwordFlag = params["virtualserver_flag_password"];
  if (passwordFlag === "0" || passwordFlag === "1") props.passwordRequired = passwordFlag === "1";
  const parseBandwidth = (value: unknown) => {
    if (typeof value !== "string" || !/^\d{1,20}$/.test(value)) return undefined;
    const raw = BigInt(value);
    if (raw >= 0xffff_ffff_ffff_ffffn) return -1;
    const kb = raw / 1024n;
    return kb <= 0x7fff_ffffn ? Number(kb) : undefined;
  };
  const parseQuotaMiB = (value: unknown) => {
    if (typeof value !== "string" || !/^\d{1,20}$/.test(value)) return undefined;
    const raw = BigInt(value);
    if (raw >= 0xffff_ffff_ffff_ffffn) return -1;
    const mib = raw / (1024n * 1024n);
    return mib <= 0x7fff_ffffn ? Number(mib) : undefined;
  };
  const legacyDownloadBandwidth = parseBandwidth(params["virtualserver_max_download_total_bandwidth"]);
  const legacyUploadBandwidth = parseBandwidth(params["virtualserver_max_upload_total_bandwidth"]);
  const uploadQuotaMiB = parseQuotaMiB(params["virtualserver_upload_quota"]);
  const downloadQuotaMiB = parseQuotaMiB(params["virtualserver_download_quota"]);
  if (legacyDownloadBandwidth !== undefined) props.legacyDownloadBandwidth = legacyDownloadBandwidth;
  if (legacyUploadBandwidth !== undefined) props.legacyUploadBandwidth = legacyUploadBandwidth;
  if (uploadQuotaMiB !== undefined) props.uploadQuotaMiB = uploadQuotaMiB;
  if (downloadQuotaMiB !== undefined) props.downloadQuotaMiB = downloadQuotaMiB;
  const boolFields = {
    logClient: "log_client", logQuery: "log_query", logChannel: "log_channel",
    logPermissions: "log_permissions", logServer: "log_server", logFiletransfer: "log_filetransfer",
    askForPrivilegeKey: "ask_for_privilegekey",
  } as const;
  const integerFields = {
    neededIdentitySecurityLevel: "needed_identity_security_level",
    codecEncryptionMode: "codec_encryption_mode",
    minClientsInChannelBeforeForcedSilence: "min_clients_in_channel_before_forced_silence",
    antiFloodPointsTickReduce: "antiflood_points_tick_reduce",
    antiFloodPointsNeededCommandBlock: "antiflood_points_needed_command_block",
    antiFloodPointsNeededIpBlock: "antiflood_points_needed_ip_block",
    channelTempDeleteDelayDefault: "channel_temp_delete_delay_default",
  } as const;
  for (const property of Object.keys(integerFields) as (keyof typeof integerFields)[]) {
    const value = params["virtualserver_" + integerFields[property]];
    if (typeof value === "string" && /^\d{1,9}$/.test(value)) props[property] = Number(value);
  }
  const priorityDimm = params["virtualserver_priority_speaker_dimm_modificator"];
  if (typeof priorityDimm === "string" && /^-?\d+(?:\.\d+)?$/.test(priorityDimm)) props.prioritySpeakerDimmModificator = Number(priorityDimm);
  for (const property of Object.keys(boolFields) as (keyof typeof boolFields)[]) {
    const value = params["virtualserver_" + boolFields[property]];
    if (value === "0" || value === "1") props[property] = value === "1";
  }
  return props;
}

function parseNumber(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "0", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseOptionalNumber(value: string | undefined): number | undefined {
  if (value === undefined || value === "") return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}
