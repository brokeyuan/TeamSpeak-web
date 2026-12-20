import { clientMove, ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import { hasPendingTalkPowerRequest } from "./metadata.js";
import { BanOutcomeUnknownError, buildBanAddCommand } from "./server-bans.js";
import {
  cachedPermissionCatalog,
  cachedPermissionValues,
  NEEDED_PERMISSION_WAIT_MS,
  neededPermissionConnection,
} from "./needed-permissions.js";
import { MissingVoiceRowsError, readVoiceRows } from "./voice-rows.js";
import type {
  ChannelEntry,
  ClientEntry,
  ClientMessage,
  WorkspaceAction,
  WorkspaceChannelCodec,
  WorkspaceChannelEditDraft,
  WorkspaceChannelEditField,
  WorkspaceChannelEditResult,
  WorkspaceChannelEditingPermissions,
  WorkspaceChannelPermissions,
  WorkspaceGroupOption,
  WorkspaceGroups,
  WorkspacePermissions,
  WorkspaceRootPermissions,
  WorkspaceTarget,
  WorkspaceChannelType,
  WorkspaceBanIdentityField,
  WorkspaceBanIdentityRuleResult,
  WorkspaceBanMemberResult,
  ServerDefaultGroupOption,
  TeamSpeakGroupEntry,
} from "./protocol.js";

const CLIENT_PERMISSION_HINT = {
  canBeKickedFromServer: 1,
  canBeKickedFromChannel: 2,
  canBeBanned: 4,
  canBeMoved: 8,
  canReceiveTextMessages: 16,
  canBePoked: 32,
  canBeWhispered: 64,
  canBeComplained: 128,
} as const;
const CHANNEL_CAN_BE_JOINED = 1;
const EDIT = [
  ["renameChannel", "b_channel_modify_name", "channel_name", 40],
  ["editChannelTopic", "b_channel_modify_topic", "channel_topic", 255],
  ["editChannelDescription", "b_channel_modify_description", "channel_description", 8192],
] as const;
const MODIFY_PERMISSIONS = [
  "b_channel_modify_make_default",
  "b_channel_modify_make_permanent",
  "b_channel_modify_make_semi_permanent",
  "b_channel_modify_make_temporary",
  "b_channel_modify_name",
  "b_channel_modify_topic",
  "b_channel_modify_description",
  "b_channel_modify_password",
  "b_channel_modify_banner",
  "b_channel_modify_codec",
  "b_channel_modify_codec_quality",
  "b_channel_modify_maxclients",
  "b_channel_modify_maxfamilyclients",
  "b_channel_modify_needed_talk_power",
  "b_channel_modify_make_codec_encrypted",
  "b_channel_modify_temp_delete_delay",
] as const;
const CHANNEL_CODEC_PERMISSIONS = [
  "b_channel_create_modify_with_codec_speex8",
  "b_channel_create_modify_with_codec_speex16",
  "b_channel_create_modify_with_codec_speex32",
  "b_channel_create_modify_with_codec_celtmono48",
  "b_channel_create_modify_with_codec_opusvoice",
  "b_channel_create_modify_with_codec_opusmusic",
] as const;
const channelPermissions = [
  "b_channel_create_child",
  "b_channel_create_temporary",
  "b_channel_create_permanent",
  "b_channel_create_semi_permanent",
  "b_channel_create_with_sortorder",
  "b_channel_create_with_password",
  "b_channel_create_modify_with_force_password",
  "b_channel_delete_temporary",
  "b_channel_delete_semi_permanent",
  "b_channel_delete_permanent",
  "b_channel_delete_flag_force",
  "b_virtualserver_channel_permission_list",
  "i_channel_modify_power",
  "i_channel_delete_power",
  "i_channel_needed_modify_power",
  "i_channel_needed_delete_power",
  "b_icon_manage",
  "i_ft_file_browse_power",
  "i_ft_needed_file_browse_power",
  "i_channel_create_modify_with_codec_maxquality",
  "b_channel_modify_ft_quotas",
  ...CHANNEL_CODEC_PERMISSIONS,
  ...MODIFY_PERMISSIONS,
];
const MEMBER_PERMISSIONS = [
  "i_client_ban_max_bantime",
  "b_client_ban_create",
  "b_client_set_flag_talker",
  "b_channel_join_ignore_password",
] as const;
const GROUP_POWERS = ["i_group_member_add_power", "i_group_member_remove_power"] as const;
const CLIENT_PERMISSION_SCOPES = [
  ["client", "b_virtualserver_client_permission_list"],
  ["channelClient", "b_virtualserver_channelclient_permission_list"],
] as const;
const requiredNumber = (value: string | undefined) => value !== undefined && /^-?\d+$/.test(value) ? Number(value) : undefined;
const validId = (value: unknown): value is string => typeof value === "string" && /^[1-9]\d{0,19}$/.test(value);
const validParentId = (value: unknown): value is string => value === "0" || validId(value);
const permissionDebug = process.env["TSWEB_PERMISSION_DEBUG"] === "1";

function parsedPermissionHints(rawHints: string | undefined): number | undefined {
  if (rawHints === undefined || !/^-?\d+$/.test(rawHints)) return undefined;
  const hints = Number(rawHints);
  return Number.isSafeInteger(hints) ? hints : undefined;
}

function permissionHintsAllow(rawHints: string | undefined, flag: number): boolean {
  const hints = parsedPermissionHints(rawHints);
  return hints !== undefined && (hints === -1 || (hints & flag) !== 0);
}

function channelPermissionHintsAllow(
  channel: ChannelEntry | undefined,
  flag: number,
): boolean {
  // Native channels initialize the hint value to -1. Missing or malformed
  // wire values therefore stay permissive until a valid event explicitly
  // clears the requested permission bit.
  const hints = parsedPermissionHints(channel?.permissionHints);
  return hints === undefined || hints === -1 || (hints & flag) !== 0;
}

function memberCapabilities(
  member: ClientEntry,
  channel: ChannelEntry | undefined,
  canCreateBanIdentities: boolean,
  canDecideTalkPower: boolean,
) {
  return {
    canBeKickedFromServer: permissionHintsAllow(
      member.permissionHints,
      CLIENT_PERMISSION_HINT.canBeKickedFromServer,
    ),
    canBeKickedFromChannel: permissionHintsAllow(
      member.permissionHints,
      CLIENT_PERMISSION_HINT.canBeKickedFromChannel,
    ),
    canBeBanned: permissionHintsAllow(
      member.permissionHints,
      CLIENT_PERMISSION_HINT.canBeBanned,
    ),
    canBeMoved: permissionHintsAllow(
      member.permissionHints,
      CLIENT_PERMISSION_HINT.canBeMoved,
    ),
    canReceiveTextMessages: permissionHintsAllow(
      member.permissionHints,
      CLIENT_PERMISSION_HINT.canReceiveTextMessages,
    ),
    canBePoked: permissionHintsAllow(
      member.permissionHints,
      CLIENT_PERMISSION_HINT.canBePoked,
    ),
    canBeWhispered: permissionHintsAllow(
      member.permissionHints,
      CLIENT_PERMISSION_HINT.canBeWhispered,
    ),
    canBeComplained: permissionHintsAllow(
      member.permissionHints,
      CLIENT_PERMISSION_HINT.canBeComplained,
    ),
    canJoinChannel: channelPermissionHintsAllow(channel, CHANNEL_CAN_BE_JOINED),
    canCreateBanIdentities,
    canGrantTalkPower: canDecideTalkPower,
  };
}

async function ownPermissions(client: Client, names: readonly string[]) {
  const cached = await cachedPermissionValues(client, names, NEEDED_PERMISSION_WAIT_MS);
  if (permissionDebug) {
    const connection = neededPermissionConnection(client);
    console.log(
      "[workspace] own permission cache",
      JSON.stringify({
        cache: cached
          ? Object.fromEntries(cached.byName)
          : null,
        counts: connection?.state.counts(),
        requested: names.length,
      }),
    );
  }
  // NeededPermissions is the authoritative native-client map. TS3 voice
  // connections do not grant permission-query access merely because a
  // permission is effective for the client, so permget can reject the entire
  // batch and then flood the server with individually rejected requests.
  // Missing entries remain absent and every dependent capability fails closed.
  return cached ?? { byName: new Map<string, number>(), byId: new Map<string, string>() };
}

// Share the same reply (including a denial) within one menu or edit request.
export async function readChannelPermissionRows(client: Client, channelId: string) {
  if (!validId(channelId)) throw new Error("Invalid TeamSpeak channel");
  return readVoiceRows(client, buildCommand("channelpermlist", { cid: channelId }) + " -permsid", 3_500);
}

async function channelThresholds(client: Client, channel: ChannelEntry, ownChannelId: string,
  byName: Map<string, number>, byId: Map<string, string>,
  channelPermissionRows?: ReturnType<typeof readChannelPermissionRows>) {
  let modify = channel.neededModifyPower;
  let remove = channel.neededDeletePower;
  let fileBrowse = byName.get("i_ft_needed_file_browse_power");
  if (channel.id === ownChannelId) {
    modify ??= byName.get("i_channel_needed_modify_power");
    remove ??= byName.get("i_channel_needed_delete_power");
  }
  if (modify !== undefined && remove !== undefined && fileBrowse !== undefined) {
    return { modify, remove, fileBrowse };
  }
  try {
    const rows = await (channelPermissionRows ?? readChannelPermissionRows(client, channel.id));
    const thresholds = new Map<string, number>();
    for (const row of rows) {
      const name = row["permsid"] || byId.get(row["permid"] ?? "");
      const value = requiredNumber(row["permvalue"]);
      if (!name || value === undefined) return { modify, remove, fileBrowse };
      thresholds.set(name, value);
    }
    modify ??= thresholds.get("i_channel_needed_modify_power") ?? 0;
    remove ??= thresholds.get("i_channel_needed_delete_power") ?? 0;
    fileBrowse ??= thresholds.get("i_ft_needed_file_browse_power") ?? 0;
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") {
      // A successful channel permissions lookup with no assignments has no channel-level threshold.
      modify ??= 0;
      remove ??= 0;
      fileBrowse ??= 0;
    } else {
      throw error;
    }
  }
  return { modify, remove, fileBrowse };
}

export interface WorkspacePermissionContext {
  channelPermissionRows?: ReturnType<typeof readChannelPermissionRows>;
  talkPowerOnly?: boolean;
  channels?: ReadonlyMap<string, ChannelEntry>;
  clients?: Iterable<ClientEntry>;
  /** Server feature flag. Undefined falls back to channel storage-quota support. */
  fileTransfer?: boolean;
  codecEncryptionMode?: number;
  /** Live channel permission value. Absence follows TS3 semantics and means 0. */
  neededJoinPower?: number;
  /** Numeric catalog ID used by the native client for channel permission updates. */
  neededJoinPowerPermissionId?: number;
}

export interface ChannelNeededJoinPowerSnapshot {
  value: number;
  permissionId?: number;
}

/**
 * Read the one channel permission which is not part of channeledit. The native
 * client refreshes this value when its advanced channel editor opens.
 */
export async function readChannelNeededJoinPower(
  client: Client,
  rawChannelId: string,
  channelPermissionRows = readChannelPermissionRows(client, String(rawChannelId)),
): Promise<ChannelNeededJoinPowerSnapshot> {
  let rows: Record<string, string>[];
  try {
    rows = await channelPermissionRows;
  } catch (error) {
    // The editor accepts an empty acknowledgement. Threshold checks still require data.
    if (error instanceof MissingVoiceRowsError || (error instanceof ServerError && error.id === "1281")) {
      rows = [];
    } else {
      throw error;
    }
  }

  const row = rows.find(item =>
    item["permsid"] === "i_channel_needed_join_power" ||
    item["permname"] === "i_channel_needed_join_power"
  );
  const parsedValue = requiredNumber(row?.["permvalue"]);
  const rowPermissionId = requiredNumber(row?.["permid"]);
  let permissionId = rowPermissionId !== undefined &&
    Number.isSafeInteger(rowPermissionId) && rowPermissionId >= 0
    ? rowPermissionId
    : undefined;

  if (permissionId === undefined) {
    const catalog = await cachedPermissionCatalog(client, 1_500).catch(() => undefined);
    permissionId = catalog?.permissions.find(
      entry => entry.name === "i_channel_needed_join_power",
    )?.id;
  }

  return {
    value: parsedValue !== undefined && Number.isSafeInteger(parsedValue) ? parsedValue : 0,
    ...(permissionId === undefined ? {} : { permissionId }),
  };
}

function channelTypeOf(channel: ChannelEntry): WorkspaceChannelType {
  return channel.permanent === true ? "permanent" :
    channel.semiPermanent === true ? "semiPermanent" : "temporary";
}

function channelParent(
  channel: ChannelEntry,
  context: WorkspacePermissionContext,
): ChannelEntry | "root" | undefined {
  if (channel.parentID === "0") return "root";
  return context.channels?.get(channel.parentID);
}

function parentAllowsType(parent: ChannelEntry | "root" | undefined, type: WorkspaceChannelType): boolean {
  if (parent === "root") return true;
  if (!parent) return type === "temporary";
  if (type === "permanent") return parent.permanent === true;
  if (type === "semiPermanent") return parent.permanent === true || parent.semiPermanent === true;
  return true;
}

function channelEditingPermissions(
  channel: ChannelEntry,
  context: WorkspacePermissionContext,
  byName: ReadonlyMap<string, number>,
  canModify: boolean,
): WorkspaceChannelEditingPermissions {
  const has = (name: string) => (byName.get(name) ?? 0) > 0;
  const fields: WorkspaceChannelEditField[] = [];
  const addField = (allowed: boolean, field: WorkspaceChannelEditField) => {
    if (allowed && !fields.includes(field)) fields.push(field);
  };
  const currentType = channelTypeOf(channel);
  const parent = channelParent(channel, context);

  addField(canModify && has("b_channel_modify_name"), "name");
  addField(canModify && has("b_channel_modify_name"), "namePhonetic");
  addField(canModify && has("b_channel_modify_topic"), "topic");
  addField(canModify && has("b_channel_modify_description"), "description");
  addField(canModify && has("b_channel_modify_password"), "password");
  addField(canModify && has("b_channel_modify_banner"), "bannerGfxUrl");
  addField(canModify && has("b_channel_modify_banner"), "bannerMode");
  addField(canModify && has("b_icon_manage"), "iconId");
  addField(canModify && has("b_channel_modify_codec"), "codec");
  addField(canModify && has("b_channel_modify_codec_quality"), "codecQuality");
  addField(
    canModify && has("b_channel_modify_codec") &&
      context.codecEncryptionMode === 0,
    "codecIsUnencrypted",
  );
  addField(canModify && has("b_channel_modify_needed_talk_power"), "neededTalkPower");

  const types: WorkspaceChannelType[] = [];
  const canMakePermanent = canModify && has("b_channel_modify_make_permanent");
  const canMakeSemiPermanent = canModify && has("b_channel_modify_make_semi_permanent");
  const canMakeTemporary = canModify && has("b_channel_modify_make_temporary");
  if ((canMakePermanent || currentType === "permanent") && parentAllowsType(parent, "permanent")) {
    types.push("permanent");
  }
  if ((canMakeSemiPermanent || currentType === "semiPermanent") &&
      parentAllowsType(parent, "semiPermanent")) {
    types.push("semiPermanent");
  }
  if (canMakeTemporary || currentType === "temporary" || types.length === 0) {
    types.push("temporary");
  }

  addField(types.includes("permanent") || currentType === "permanent", "permanent");
  addField(types.includes("semiPermanent") || currentType === "semiPermanent", "semiPermanent");
  addField(
    canModify && has("b_channel_modify_make_default") && parentAllowsType(parent, "permanent"),
    "isDefault",
  );
  addField(canModify && has("b_channel_modify_temp_delete_delay"), "deleteDelay");
  addField(canModify && has("b_channel_modify_maxclients"), "maxClients");
  addField(canModify && has("b_channel_modify_maxclients"), "maxClientsUnlimited");
  addField(canModify && has("b_channel_modify_maxfamilyclients"), "maxFamilyClients");
  addField(canModify && has("b_channel_modify_maxfamilyclients"), "maxFamilyClientsUnlimited");
  addField(canModify && has("b_channel_modify_maxfamilyclients"), "maxFamilyClientsInherited");

  const fileTransfer = context.fileTransfer ?? channel.storageQuota !== undefined;
  addField(
    canModify && fileTransfer && has("b_channel_modify_ft_quotas"),
    "storageQuota",
  );

  const currentCodec = channel.codec;
  const codecs: WorkspaceChannelCodec[] = [];
  const addCodec = (
    codec: WorkspaceChannelCodec,
    permission: string,
    retainedForCurrentCodec: WorkspaceChannelCodec,
  ) => {
    if (has(permission) || currentCodec === retainedForCurrentCodec) codecs.push(codec);
  };
  addCodec(0, "b_channel_create_modify_with_codec_speex8", 0);
  // Keep the native TS6 condition verbatim: both wider Speex choices are
  // retained only for a current narrowband channel.
  addCodec(1, "b_channel_create_modify_with_codec_speex16", 0);
  addCodec(2, "b_channel_create_modify_with_codec_speex32", 0);
  addCodec(3, "b_channel_create_modify_with_codec_celtmono48", 3);
  addCodec(4, "b_channel_create_modify_with_codec_opusvoice", 4);
  addCodec(5, "b_channel_create_modify_with_codec_opusmusic", 5);

  const permissionMaxCodecQuality = byName.get("i_channel_create_modify_with_codec_maxquality");
  const maxCodecQuality = permissionMaxCodecQuality !== undefined &&
    Number.isSafeInteger(permissionMaxCodecQuality) && permissionMaxCodecQuality >= 0
    ? permissionMaxCodecQuality
    : undefined;
  const codecEncryptionMode = context.codecEncryptionMode;
  return {
    // Native TS6 exposes the edit workspace when any channel-modify permission
    // is present, even when the only permission has no field rendered in this
    // build (for example b_channel_modify_make_codec_encrypted by itself).
    available: canModify,
    fields,
    canModifyJoinPower:
      canModify && has("b_virtualserver_channel_permission_list"),
    codecs,
    types,
    ...(maxCodecQuality === undefined ? {} : { maxCodecQuality }),
    fileTransfer,
    ...(codecEncryptionMode === 0 || codecEncryptionMode === 1 || codecEncryptionMode === 2
      ? { codecEncryptionMode }
      : {}),
  };
}

interface ChannelOccupancy {
  clientCount: number;
  childCount: number;
  occupied: boolean;
}

function channelOccupancy(context: WorkspacePermissionContext, channelId: string): ChannelOccupancy | undefined {
  if (!context.channels || !context.clients) return undefined;
  const childCount = [...context.channels.values()]
    .filter(channel => channel.parentID === channelId).length;
  const clientCount = [...context.clients]
    .filter(member => member.cid === channelId).length;
  return {
    clientCount,
    childCount,
    occupied: childCount > 0 || clientCount > 0,
  };
}

async function authoritativeChannelOccupancy(
  client: Client,
  context: WorkspacePermissionContext,
  channelId: string,
): Promise<ChannelOccupancy | undefined> {
  const cached = channelOccupancy(context, channelId);
  if (!cached || cached.occupied) return cached;
  try {
    const rows = await readVoiceRows(
      client,
      buildCommand("clientlist", { cid: channelId }),
      3_000,
      { allowEmpty: true },
    );
    const clientCount = rows.filter(row =>
      row["cid"] === channelId && (row["client_type"] ?? "0") === "0",
    ).length;
    return {
      ...cached,
      clientCount,
      occupied: cached.childCount > 0 || clientCount > 0,
    };
  } catch {
    return cached;
  }
}

interface GroupRecord {
  id: string;
  name: string;
  type: number | null;
  sortId?: string;
  neededAddPower: number | null;
  neededRemovePower: number | null;
  iconId?: number;
  iconUrl?: string;
  nameMode?: number;
  permanent?: boolean;
}

interface GroupAccess {
  public: WorkspaceGroups;
  canAddServerGroup: boolean;
  canRemoveServerGroup: boolean;
  canSetChannelGroup: boolean;
}

function groupList(rows: Record<string, string>[], idKey: "sgid" | "cgid"): GroupRecord[] {
  return rows.map(row => {
    const id = row[idKey];
    const type = requiredNumber(row["type"]);
    const neededAddPower = requiredNumber(row["n_member_addp"]) ?? null;
    const neededRemovePower = requiredNumber(row["n_member_removep"]) ?? null;
    if (!validId(id) || typeof row["name"] !== "string" || type === undefined) {
      throw new Error("TeamSpeak returned incomplete group metadata");
    }
    const sortId = /^\d{1,20}$/.test(row["sortid"] ?? "") ? row["sortid"] : undefined;
    const wireIconId = requiredNumber(row["iconid"]);
    const iconId = wireIconId !== undefined && wireIconId >= -0x8000_0000 && wireIconId <= 0xffff_ffff
      ? wireIconId >>> 0 : undefined;
    const iconUrl = explicitGroupIconUrl(row["icon_url"] ?? row["iconUrl"]);
    const wireNameMode = requiredNumber(row["namemode"]);
    const nameMode = wireNameMode === 0 || wireNameMode === 1 || wireNameMode === 2
      ? wireNameMode : undefined;
    const saveDb = row["savedb"];
    const permanent = saveDb === "1" ? true : saveDb === "0" ? false : undefined;
    return {
      id,
      name: row["name"],
      type,
      sortId,
      neededAddPower,
      neededRemovePower,
      iconId,
      iconUrl,
      nameMode,
      permanent,
    };
  });
}

function compareGroupRecords(left: GroupRecord, right: GroupRecord): number {
  if (left.sortId !== undefined || right.sortId !== undefined) {
    if (left.sortId === undefined) return 1;
    if (right.sortId === undefined) return -1;
    const leftSortId = BigInt(left.sortId);
    const rightSortId = BigInt(right.sortId);
    if (leftSortId < rightSortId) return -1;
    if (leftSortId > rightSortId) return 1;
  }
  const leftId = BigInt(left.id);
  const rightId = BigInt(right.id);
  return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
}

function explicitGroupIconUrl(value: string | undefined): string | undefined {
  const url = value?.trim();
  if (!url || url.length > 4096) return undefined;
  return /^(?:https?:\/\/|\/(?!\/))/i.test(url) ? url : undefined;
}

export async function readDefaultGroupOptions(
  client: Client,
  kind: "server" | "channel",
  propagateErrors = false,
): Promise<ServerDefaultGroupOption[] | undefined> {
  const rows = await groupRows(
    client,
    kind === "server" ? "servergrouplist" : "channelgrouplist",
    4000,
    propagateErrors,
  );
  if (!rows) return undefined;
  try {
    return groupList(rows, kind === "server" ? "sgid" : "cgid")
      .flatMap(({ id, name, type, permanent }) => type === 1 && permanent !== undefined ? [{ id, name, permanent }] : []);
  } catch {
    return undefined;
  }
}

async function groupRows(client: Client, command: string, timeout = 4000, propagateErrors = false) {
  try {
    return await readVoiceRows(client, command, timeout);
  } catch (error) {
    if (error instanceof ServerError && error.id === "1281") return [];
    if (propagateErrors) throw error;
    return undefined;
  }
}

export async function readWhisperGroups(client: Client) {
  const [server, channel] = await Promise.all([
    groupRows(client, "servergrouplist"),
    groupRows(client, "channelgrouplist"),
  ]);
  const normalGroups = (
    rows: Record<string, string>[] | undefined,
    field: "sgid" | "cgid",
    kind: "server" | "channel",
  ): TeamSpeakGroupEntry[] =>
    groupList(rows ?? [], field)
      .filter(group => group.type !== 0 && group.type !== 2)
      .sort(compareGroupRecords)
      .map(({ id, name, type, iconId, sortId, nameMode, iconUrl }) => ({
        id,
        name,
        kind,
        type: type as number,
        ...(iconId === undefined ? {} : { iconId }),
        ...(sortId === undefined ? {} : { sortId }),
        ...(nameMode === undefined ? {} : { nameMode }),
        ...(iconUrl === undefined ? {} : { iconUrl, icon_url: iconUrl }),
      }));
  return {
    server: normalGroups(server, "sgid", "server"),
    channel: normalGroups(channel, "cgid", "channel"),
  };
}

async function groupThresholds(client: Client, group: GroupRecord, idField: "sgid" | "cgid"): Promise<GroupRecord> {
  if (group.type !== 1 || (group.neededAddPower !== null && group.neededRemovePower !== null)) return group;
  const command = idField === "sgid" ? "servergrouppermlist" : "channelgrouppermlist";
  const rows = await groupRows(client, buildCommand(command, { [idField]: group.id }) + " -permsid", 3500);
  if (!rows) return group;
  const powers = new Map<string, number>();
  for (const row of rows) {
    const name = row["permsid"];
    const value = requiredNumber(row["permvalue"]);
    if (!name || value === undefined) return group;
    powers.set(name, value);
  }
  return {
    ...group,
    neededAddPower: group.neededAddPower ?? powers.get("i_group_needed_member_add_power") ?? 0,
    neededRemovePower: group.neededRemovePower ?? powers.get("i_group_needed_member_remove_power") ?? 0,
  };
}

function canUseGroupPower(power: number | undefined, needed: number | null): boolean {
  // The native permission manager accepts the equality case, including 0 >= 0.
  // The TS3 server still performs the authoritative check when the action runs.
  return needed !== null && power !== undefined && power >= needed;
}

async function groupAccess(
  client: Client,
  member: ClientEntry,
  powers: Map<string, number>,
): Promise<GroupAccess> {
  const unavailable: GroupAccess = {
    public: { available: false, server: [], channel: [] },
    canAddServerGroup: false,
    canRemoveServerGroup: false,
    canSetChannelGroup: false,
  };
  if (!validId(member.dbId) || !validId(member.cid)) return unavailable;

  try {
    const [serverRows, channelRows, memberships, serverInfo] = await Promise.all([
      groupRows(client, "servergrouplist"),
      groupRows(client, "channelgrouplist"),
      groupRows(client, buildCommand("servergroupsbyclientid", { cldbid: member.dbId })),
      client.execCommandWithResponse("serverinfo", 3500).then(rows => rows[0]).catch(() => undefined),
    ]);
    const serverList = serverRows && memberships ? groupList(serverRows, "sgid") : [];
    const [serverGroups, channelGroups] = await Promise.all([
      Promise.all(serverList.map(group => groupThresholds(client, group, "sgid"))),
      Promise.all(groupList(channelRows ?? [], "cgid").map(group => groupThresholds(client, group, "cgid"))),
    ]);
    serverGroups.sort(compareGroupRecords);
    channelGroups.sort(compareGroupRecords);
    const selectedServerGroups = new Map((memberships ?? []).map(row => {
      const id = row["sgid"];
      if (!validId(id)) throw new Error("TeamSpeak returned an invalid server group assignment");
      return [id, row["name"] ?? id] as const;
    }));
    const addPower = powers.get("i_group_member_add_power");
    const removePower = powers.get("i_group_member_remove_power");

    const defaultServerGroup = serverInfo?.["virtualserver_default_server_group"];
    const defaultChannelGroup = serverInfo?.["virtualserver_default_channel_group"];
    const server: WorkspaceGroupOption[] = serverGroups.flatMap(group => {
      if (group.type !== 1 || group.id === defaultServerGroup) return [];
      const selected = selectedServerGroups.has(group.id);
      const allowed = selected
        ? canUseGroupPower(removePower, group.neededRemovePower)
        : canUseGroupPower(addPower, group.neededAddPower);
      // The native group menu omits groups for which the current actor cannot
      // perform the corresponding add or remove operation.
      if (!allowed) return [];
      return [{
        id: group.id,
        name: group.name,
        selected,
        allowed,
        ...(group.iconId === undefined ? {} : { iconId: group.iconId }),
        ...(group.iconUrl === undefined ? {} : { iconUrl: group.iconUrl }),
        ...(group.sortId === undefined ? {} : { sortId: group.sortId }),
        ...(group.nameMode === undefined ? {} : { nameMode: group.nameMode }),
        ...(group.permanent === undefined ? {} : { permanent: group.permanent }),
        type: group.type,
      }];
    });

    const selectedChannelGroup = member.channelGroupId;
    const currentChannelGroup = channelGroups.find(group => group.id === selectedChannelGroup);
    const defaultChannelGroupRecord = channelGroups.find(group => group.id === defaultChannelGroup);
    const canRemoveChannel = currentChannelGroup !== undefined && currentChannelGroup.type === 1 &&
      canUseGroupPower(removePower, currentChannelGroup.neededRemovePower);
    const inheritedChannelId = member.channelGroupInheritedChannelId;
    const channel: WorkspaceGroupOption[] = channelGroups.flatMap(group => {
      if (group.type !== 1 || group.id === defaultChannelGroup) return [];
      const allowed = canRemoveChannel && canUseGroupPower(addPower, group.neededAddPower);
      // SetChannelGroup validates both removing the current assignment and
      // adding the requested group. The native menu only renders viable rows.
      if (!allowed) return [];
      const sameGroup = group.id === selectedChannelGroup;
      const selected = sameGroup;
      return [{
        id: group.id,
        name: group.name,
        selected,
        allowed,
        ...(sameGroup && inheritedChannelId !== undefined ? { inheritedChannelId } : {}),
        ...(sameGroup ? { visuallyDisabled: true } : {}),
        ...(group.iconId === undefined ? {} : { iconId: group.iconId }),
        ...(group.iconUrl === undefined ? {} : { iconUrl: group.iconUrl }),
        ...(group.sortId === undefined ? {} : { sortId: group.sortId }),
        ...(group.nameMode === undefined ? {} : { nameMode: group.nameMode }),
        ...(group.permanent === undefined ? {} : { permanent: group.permanent }),
        type: group.type,
      }];
    });

    return {
      public: {
        available: Boolean((serverRows && memberships) || channelRows),
        server,
        channel,
        ...(defaultChannelGroup === undefined ? {} : { defaultChannelGroupId: defaultChannelGroup }),
        canResetChannelGroup: Boolean(
          defaultChannelGroupRecord &&
          canRemoveChannel &&
          canUseGroupPower(addPower, defaultChannelGroupRecord.neededAddPower),
        ),
      },
      canAddServerGroup: server.some(group => !group.selected && group.allowed),
      canRemoveServerGroup: server.some(group => group.selected && group.allowed),
      canSetChannelGroup: channel.some(group => group.allowed),
    };
  } catch (error) {
    if (permissionDebug) {
      console.error(
        "[workspace] group access probe failed:",
        error instanceof Error ? error.message : String(error),
      );
    }
    return unavailable;
  }
}

export async function workspacePermissions(
  client: Client,
  channel: ChannelEntry | undefined,
  member: ClientEntry | undefined,
  ownChannelId: string,
  context: WorkspacePermissionContext = {},
  target?: WorkspaceTarget,
): Promise<WorkspacePermissions> {
  const actions: WorkspaceAction[] = [];
  const targetKind = target?.kind ?? (member ? "member" : channel ? "channel" : "server");
  try {
    if (targetKind === "server") {
      const { byName } = await ownPermissions(client, channelPermissions);
      const has = (name: string) => (byName.get(name) ?? 0) > 0;
      const canCreateTemporary = has("b_channel_create_temporary");
      const canCreatePermanent = has("b_channel_create_permanent");
      const canCreateSemiPermanent = has("b_channel_create_semi_permanent");
      const canCreate = canCreateTemporary || canCreatePermanent || canCreateSemiPermanent;
      if (canCreate) actions.push("createChannel");
      const root: WorkspaceRootPermissions = {
        canCreate,
        canCreateWithSortOrder: has("b_channel_create_with_sortorder"),
        canCreatePassword: has("b_channel_create_with_password"),
        createPasswordRequired: has("b_channel_create_modify_with_force_password"),
        canCreatePermanent,
        canCreateSemiPermanent,
        canCreateTemporary,
      };
      return { available: true, actions, root };
    }
    if (!member && channel) {
      const { byName, byId } = await ownPermissions(client, channelPermissions);
      const has = (name: string) => (byName.get(name) ?? 0) > 0;
      const canCreateChild = has("b_channel_create_child") &&
        ["b_channel_create_temporary", "b_channel_create_permanent", "b_channel_create_semi_permanent"]
          .some(has);
      const canInsertBelow = has("b_channel_create_with_sortorder");
      if (canCreateChild || canInsertBelow) actions.push("createChannel");
      if (canCreateChild) {
        if (has("b_channel_create_temporary")) actions.push("createTemporaryChannel");
        if (has("b_channel_create_permanent")) actions.push("createPermanentChannel");
      }
      const deletePermission = channel.permanent === true ? "b_channel_delete_permanent" :
        channel.semiPermanent === true ? "b_channel_delete_semi_permanent" :
        "b_channel_delete_temporary";
      const hasModifyPermission = MODIFY_PERMISSIONS.some(has);
      const hasDeletePermission = deletePermission !== undefined && has(deletePermission);
      const thresholds = hasModifyPermission || hasDeletePermission || has("i_ft_file_browse_power")
        ? await channelThresholds(client, channel, ownChannelId, byName, byId, context.channelPermissionRows)
        : undefined;
      const permissionHints = channel.permissionHints !== undefined &&
        /^-?\d+$/.test(channel.permissionHints)
        ? Number(channel.permissionHints)
        : -1;
      const canModify = hasModifyPermission && (
        permissionHints === -1 ||
        !Number.isSafeInteger(permissionHints) ||
        (permissionHints & 2) !== 0
      );
      const editing = channelEditingPermissions(channel, context, byName, canModify);
      if (editing.available) actions.push("editChannel");
      for (const [action, permission] of EDIT) {
        if (canModify && has(permission)) actions.push(action);
      }

      // The desktop client uses the lifecycle permission and live occupancy.
      // A non-empty channel requires b_channel_delete_flag_force regardless of
      // the effective delete power. TS3 remains authoritative when the action
      // is executed and returns the final denial.
      const occupancy = await authoritativeChannelOccupancy(client, context, channel.id);
      const canDelete = occupancy?.occupied === false
        ? hasDeletePermission
        : occupancy?.occupied === true
          ? hasDeletePermission && has("b_channel_delete_flag_force")
          : false;
      if (canDelete) actions.push("deleteChannel");

      const browsePower = byName.get("i_ft_file_browse_power");
      const channelCapabilities: WorkspaceChannelPermissions = {
        canBrowseFiles: browsePower !== undefined && thresholds?.fileBrowse !== undefined &&
          browsePower >= thresholds.fileBrowse,
        canModify,
        canDelete,
        canOpenPermissions: has("b_virtualserver_channel_permission_list"),
        canCreateChild,
        canInsertBelow,
        canCreatePassword: has("b_channel_create_with_password"),
        createPasswordRequired: has("b_channel_create_modify_with_force_password"),
        canCreatePermanent: has("b_channel_create_permanent"),
        canCreateSemiPermanent: has("b_channel_create_semi_permanent"),
        canCreateTemporary: has("b_channel_create_temporary"),
        editing,
      };
      return { available: true, actions, channel: channelCapabilities };
    }
    if (!member || member.type !== 0) return { available: false, actions };
    const permissionHintAllowsJoin = channelPermissionHintsAllow(
      channel,
      CHANNEL_CAN_BE_JOINED,
    );
    // Join capability comes from the channel permission hints retained in this
    // session. Missing hints stay permissive, matching the native client's
    // initial -1 state; this path intentionally avoids a channelpermlist probe.
    if (permissionDebug) {
      console.log(
        "[workspace] member join capability",
        JSON.stringify({
          channelId: channel?.id,
          channelPermissionHints: channel?.permissionHints,
          memberChannelId: member.cid,
          memberIsSelf: member.isSelf === true,
          permissionHintAllowsJoin,
        }),
      );
    }
    const { byName } = await ownPermissions(
      client, [
        ...(member.isSelf
          ? [
              "b_client_request_talker", "b_client_use_channel_commander",
              "b_client_modify_own_description", "i_client_max_avatar_filesize",
            ]
          : MEMBER_PERMISSIONS),
        ...GROUP_POWERS,
        ...CLIENT_PERMISSION_SCOPES.map(([, permission]) => permission),
      ],
    );
    const capabilities = memberCapabilities(
      member,
      channel,
      byName.get("b_client_ban_create") === 1,
      !member.isSelf &&
        validId(ownChannelId) &&
        member.cid === ownChannelId &&
        hasPendingTalkPowerRequest(member.talkRequest) &&
        byName.get("b_client_set_flag_talker") === 1,
    );
    const ownChannel = context.channels?.get(ownChannelId);
    const avatarLimit = byName.get("i_client_max_avatar_filesize");
    const canSetAvatar = member.isSelf && (avatarLimit === -1 || (avatarLimit ?? 0) > 0);
    const rawMaxBanDuration = byName.get("i_client_ban_max_bantime");
    const maxBanDuration = rawMaxBanDuration !== undefined &&
      Number.isSafeInteger(rawMaxBanDuration) &&
      (rawMaxBanDuration === -1 || rawMaxBanDuration >= 0)
      ? rawMaxBanDuration
      : undefined;
    const moveMemberHerePasswordRequired = !member.isSelf &&
      ownChannel?.passwordProtected === true &&
      (byName.get("b_channel_join_ignore_password") ?? 0) <= 0;
    if (member.isSelf) {
      if (member.id === client.clientID() && member.type === 0 && member.uid &&
          byName.get("b_client_modify_own_description") === 1) {
        actions.push("editClientDescription");
      }
      if ((byName.get("b_client_use_channel_commander") ?? 0) > 0) {
        actions.push("toggleChannelCommander");
      }
      if ((byName.get("b_client_request_talker") ?? 0) > 0) {
        if (hasPendingTalkPowerRequest(member.talkRequest)) actions.push("cancelTalkPower");
        else if (!member.isTalker && member.talkPower !== undefined && channel?.neededTalkPower !== undefined &&
                 member.talkPower < channel.neededTalkPower) actions.push("requestTalkPower");
      }
    } else {
      if (capabilities.canGrantTalkPower) {
        actions.push("grantTalkPower", "rejectTalkPower");
      }
      if (capabilities.canBeMoved && validId(ownChannelId) && member.cid !== ownChannelId) {
        actions.push("moveMemberHere");
      }
      if (
        capabilities.canBeKickedFromChannel &&
        channel?.isDefault !== true
      ) {
        actions.push("kickFromChannel");
      }
      if (capabilities.canBeKickedFromServer) actions.push("kickFromServer");
      if (capabilities.canBeBanned && (maxBanDuration === -1 || (maxBanDuration ?? 0) > 0)) {
        actions.push("banMember");
      }
    }
    if (context.talkPowerOnly) {
      return {
        available: true,
        actions: actions.filter(action => action === "requestTalkPower" || action === "cancelTalkPower" ||
          action === "grantTalkPower" || action === "rejectTalkPower"),
        member: capabilities,
      };
    }
    const groups = await groupAccess(client, member, byName);
    if (groups?.canAddServerGroup) actions.push("assignServerGroup");
    if (groups?.canRemoveServerGroup) actions.push("unassignServerGroup");
    if (groups?.canSetChannelGroup) actions.push("setChannelGroup");
    // The desktop client reads these two capabilities from its live
    // permission cache. Probing clientpermlist here added an extra round trip
    // and could hide a menu that the native client still displays.
    const clientPermissionScopes = CLIENT_PERMISSION_SCOPES.flatMap(
      ([scope, permission]) => (byName.get(permission) ?? 0) > 0 ? [scope] : [],
    );
    return {
      available: true,
      actions,
      groups: groups?.public,
      clientPermissionScopes,
      member: canSetAvatar ? { ...capabilities, canSetAvatar } : capabilities,
      moveMemberHerePasswordRequired,
      ...(maxBanDuration === undefined ? {} : { maxBanDuration }),
    };
  } catch (error) {
    // Keep the UI fail-closed, but retain the underlying command failure in the
    // bridge log so permission visibility regressions are diagnosable.
    console.error(
      `[workspace] ${targetKind} permission probe failed:`,
      error instanceof Error ? error.message : String(error),
    );
    return { available: false, actions: [] };
  }
}

function field(value: unknown, length: number, required = false): string {
  if (value === undefined && !required) return "";
  if (typeof value !== "string" || Array.from(value).length > length || value.includes("\0") || (required && !value.trim())) {
    throw new Error("Invalid value for the TeamSpeak operation");
  }
  return value;
}

function createChannelFields(
  rawArgs: unknown,
  permissions: WorkspacePermissions | undefined,
  context: WorkspacePermissionContext,
  target: Extract<WorkspaceTarget, { kind: "server" | "channel" }>,
): Record<string, string> {
  if (!rawArgs || typeof rawArgs !== "object" || Array.isArray(rawArgs)) {
    throw new Error("Channel creation arguments are required");
  }
  const args = rawArgs as Record<string, unknown>;
  const parentId = args.parentId;
  const order = args.order;
  const name = args.name;
  const password = args.password;
  const permanent = args.permanent ?? false;
  const semiPermanent = args.semiPermanent ?? false;
  const isRoot = target.kind === "server";
  const targetChannelId = String(target.id);
  const targetChannel = isRoot ? undefined : context.channels?.get(targetChannelId);
  if (!isRoot && !targetChannel) throw new Error("The related TeamSpeak channel is no longer available");
  if (!validParentId(parentId)) throw new Error("Invalid TeamSpeak parent channel");
  if (!new Set(["0", ...(context.channels?.keys() ?? [])]).has(parentId)) {
    throw new Error("The TeamSpeak parent channel is no longer available");
  }
  if (isRoot) {
    if (parentId !== "0") throw new Error("A root channel must use the TeamSpeak root parent");
    if (order !== undefined && order !== "0") {
      throw new Error("A root channel can only be created at the top or bottom");
    }
  } else {
    if (order === undefined) {
      if (parentId !== targetChannelId) {
        throw new Error("A child channel must belong to the related TeamSpeak channel");
      }
    } else {
      if (typeof order !== "string") {
        throw new Error("The TeamSpeak channel order position is no longer available");
      }
      const targetOrder = targetChannel?.order === undefined
        ? undefined
        : String(targetChannel.order);
      const childAtTop = order === "0" && parentId === targetChannelId;
      const insertBelow = order === targetChannelId;
      const insertBefore = order === targetOrder &&
        parentId === (targetChannel?.parentID ?? "0");
      if (!childAtTop && !insertBelow && !insertBefore) {
        throw new Error("The TeamSpeak channel order position is no longer available");
      }
      if (parentId !== (targetChannel?.parentID ?? "0")) {
        if (!childAtTop) throw new Error("The related TeamSpeak channel changed parent");
      } else if (order !== "0") {
        const anchor = context.channels?.get(order);
        if (!anchor || anchor.parentID !== parentId) {
          throw new Error("The TeamSpeak channel order position changed parent");
        }
      }
    }
  }
  if (typeof name !== "string" || !name.trim() || Array.from(name).length > 40 || name.includes("\0")) {
    throw new Error("Channel names must contain 1 to 40 characters");
  }
  if (typeof permanent !== "boolean" || typeof semiPermanent !== "boolean") {
    throw new Error("Channel permanence flags must be boolean");
  }
  if (permanent && semiPermanent) {
    throw new Error("A TeamSpeak channel cannot be both permanent and semi-permanent");
  }

  const rootCapabilities = permissions?.root;
  const channelCapabilities = permissions?.channel;
  if (!permissions?.available ||
      (isRoot ? !rootCapabilities : !channelCapabilities) ||
      !permissions.actions.includes("createChannel")) {
    throw new Error("Channel creation is unavailable for the current permissions");
  }
  if (isRoot) {
    if (order === "0" && !rootCapabilities!.canCreateWithSortOrder) {
      throw new Error("Setting the root channel position is not permitted");
    }
  } else {
    const childAtTop = order === "0" && parentId === targetChannelId;
    if (order === undefined || childAtTop) {
      if (!channelCapabilities!.canCreateChild) {
        throw new Error("Creating a child channel is not permitted");
      }
      if (childAtTop && !channelCapabilities!.canInsertBelow) {
        throw new Error("Setting the child channel position is not permitted");
      }
    } else if (!channelCapabilities!.canInsertBelow) {
      throw new Error("Inserting a channel relative to this channel is not permitted");
    }
  }
  if (permanent && !(isRoot ? rootCapabilities! : channelCapabilities!).canCreatePermanent) {
    throw new Error("Permanent channel creation is not permitted");
  }
  if (semiPermanent && !(isRoot ? rootCapabilities! : channelCapabilities!).canCreateSemiPermanent) {
    throw new Error("Semi-permanent channel creation is not permitted");
  }
  if (!permanent && !semiPermanent && !(isRoot ? rootCapabilities! : channelCapabilities!).canCreateTemporary) {
    throw new Error("Temporary channel creation is not permitted");
  }
  if (password !== undefined && typeof password !== "string") {
    throw new Error("Invalid channel password");
  }
  if (typeof password === "string" &&
      (Array.from(password).length > 255 || password.includes("\0") ||
       password && !(isRoot ? rootCapabilities! : channelCapabilities!).canCreatePassword)) {
    throw new Error(password
      ? "Creating a password-protected channel is not permitted"
      : "Invalid channel password");
  }
  if ((isRoot ? rootCapabilities! : channelCapabilities!).createPasswordRequired && !password) {
    throw new Error("A password is required for this channel");
  }

  const fields: Record<string, string> = {
    cpid: parentId,
    channel_name: name.trim(),
    channel_flag_permanent: permanent ? "1" : "0",
    channel_flag_semi_permanent: semiPermanent ? "1" : "0",
    channel_flag_password: password ? "1" : "0",
  };
  if (typeof password === "string" && password) {
    fields["channel_password"] = password;
  }
  if (typeof order === "string") fields["channel_order"] = order;
  return fields;
}

const CHANNEL_PASSWORD_MASK = "********";
const MAX_CHANNEL_STORAGE_QUOTA = 0xffff_ffff;

function optionalText(value: unknown, length: number, required = false): string | undefined {
  if (value === undefined) return undefined;
  return field(value, length, required);
}

function optionalBoolean(value: unknown, label: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw new Error(`${label} must be boolean`);
  return value;
}

function optionalInteger(
  value: unknown,
  label: string,
  minimum: number,
  maximum = Number.MAX_SAFE_INTEGER,
): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || Number(value) < minimum || Number(value) > maximum) {
    throw new Error(`${label} must be an integer between ${minimum} and ${maximum}`);
  }
  return Number(value);
}

function channelEditDraft(rawDraft: unknown): WorkspaceChannelEditDraft {
  if (!rawDraft || typeof rawDraft !== "object" || Array.isArray(rawDraft)) {
    throw new Error("Channel edit draft is required");
  }
  return rawDraft as WorkspaceChannelEditDraft;
}

interface ChannelEditGroup {
  id: string;
  fields: WorkspaceChannelEditField[];
  properties: Record<string, string>;
}
interface ChannelEditPlan {
  groups: ChannelEditGroup[];
  properties: WorkspaceChannelEditDraft;
  iconId?: number;
  neededJoinPower?: number;
}

const CHANNEL_EDIT_PROPERTY_FIELDS: Record<string, {
  group: string;
  field: WorkspaceChannelEditField;
}> = {
  channel_name: { group: "name", field: "name" },
  channel_name_phonetic: { group: "namePhonetic", field: "namePhonetic" },
  channel_topic: { group: "topic", field: "topic" },
  channel_description: { group: "description", field: "description" },
  channel_password: { group: "password", field: "password" },
  channel_flag_password: { group: "password", field: "password" },
  channel_banner_gfx_url: { group: "bannerGfxUrl", field: "bannerGfxUrl" },
  channel_banner_mode: { group: "bannerMode", field: "bannerMode" },
  channel_codec: { group: "codec", field: "codec" },
  channel_codec_quality: { group: "codecQuality", field: "codecQuality" },
  channel_codec_is_unencrypted: { group: "codecIsUnencrypted", field: "codecIsUnencrypted" },
  channel_needed_talk_power: { group: "neededTalkPower", field: "neededTalkPower" },
  channel_flag_permanent: { group: "permanent", field: "permanent" },
  channel_flag_semi_permanent: { group: "semiPermanent", field: "semiPermanent" },
  channel_flag_default: { group: "isDefault", field: "isDefault" },
  channel_delete_delay: { group: "deleteDelay", field: "deleteDelay" },
  channel_flag_maxclients_unlimited: { group: "maxClients", field: "maxClientsUnlimited" },
  channel_maxclients: { group: "maxClients", field: "maxClients" },
  channel_flag_maxfamilyclients_unlimited: {
    group: "maxFamilyClients",
    field: "maxFamilyClientsUnlimited",
  },
  channel_flag_maxfamilyclients_inherited: {
    group: "maxFamilyClients",
    field: "maxFamilyClientsInherited",
  },
  channel_maxfamilyclients: { group: "maxFamilyClients", field: "maxFamilyClients" },
  channel_storage_quota: { group: "storageQuota", field: "storageQuota" },
};

function groupChannelEditProperties(fields: Record<string, string>): ChannelEditGroup[] {
  const groups: ChannelEditGroup[] = [];
  let current: ChannelEditGroup | undefined;
  for (const [property, value] of Object.entries(fields)) {
    const mapped = CHANNEL_EDIT_PROPERTY_FIELDS[property];
    if (!mapped) {
      current = {
        id: "-1",
        fields: [],
        properties: { [property]: value },
      };
      groups.push(current);
      continue;
    }
    if (!current || current.id !== mapped.group) {
      current = { id: mapped.group, fields: [], properties: {} };
      groups.push(current);
    }
    if (!current.fields.includes(mapped.field)) current.fields.push(mapped.field);
    current.properties[property] = value;
  }
  return groups;
}

function buildChannelEditFields(
  rawDraft: unknown,
  current: ChannelEntry,
  permissions: WorkspacePermissions | undefined,
  context: WorkspacePermissionContext,
  trustServerPermissionValidation = false,
): ChannelEditPlan {
  const editing = permissions?.channel?.editing;
  if (!permissions?.available || !editing?.available || !permissions.actions.includes("editChannel")) {
    throw new Error("Channel editing is unavailable for the current permissions");
  }
  const draft = channelEditDraft(rawDraft);
  const permittedFields = new Set(editing.fields);
  const fields: Record<string, string> = {};
  let iconIdChange: number | undefined;
  let neededJoinPowerChange: number | undefined;
  const requireField = (fieldName: WorkspaceChannelEditField) => {
    if (!permittedFields.has(fieldName) && !trustServerPermissionValidation) {
      throw new Error(`Changing ${fieldName} is not permitted`);
    }
  };

  const name = optionalText(draft.name, 40, true);
  if (name !== undefined && name.trim() !== current.name) {
    requireField("name");
    fields["channel_name"] = name.trim();
  }
  const namePhonetic = optionalText(draft.namePhonetic, 255);
  if (namePhonetic !== undefined && namePhonetic !== (current.namePhonetic ?? "")) {
    requireField("namePhonetic");
    fields["channel_name_phonetic"] = namePhonetic;
  }
  const topic = optionalText(draft.topic, 255);
  if (topic !== undefined && topic !== (current.topic ?? "")) {
    requireField("topic");
    fields["channel_topic"] = topic;
  }
  const description = optionalText(draft.description, 8192);
  if (description !== undefined && description !== (current.description ?? "")) {
    requireField("description");
    fields["channel_description"] = description;
  }
  const bannerGfxUrl = optionalText(draft.bannerGfxUrl, 512);
  if (bannerGfxUrl !== undefined && bannerGfxUrl !== (current.bannerGfxUrl ?? "")) {
    requireField("bannerGfxUrl");
    fields["channel_banner_gfx_url"] = bannerGfxUrl;
  }
  const bannerMode = optionalInteger(draft.bannerMode, "Channel banner mode", 0, 2);
  if (bannerMode !== undefined && bannerMode !== (current.bannerMode ?? 0)) {
    requireField("bannerMode");
    fields["channel_banner_mode"] = String(bannerMode);
  }
  const iconId = optionalInteger(draft.iconId, "Channel icon", 0, 0xffff_ffff);
  if (iconId !== undefined && iconId !== (Number(current.iconId ?? 0) >>> 0)) {
    requireField("iconId");
    iconIdChange = iconId;
  }

  const codec = optionalInteger(draft.codec, "Channel codec", 0, 5) as WorkspaceChannelCodec | undefined;
  if (codec !== undefined && codec !== (current.codec ?? 0)) {
    requireField("codec");
    if (!editing.codecs.includes(codec)) {
      throw new Error("Changing to this channel codec is not permitted");
    }
    fields["channel_codec"] = String(codec);
  }
  const requestedQuality = optionalInteger(draft.codecQuality, "Channel codec quality", 0, 10);
  if (requestedQuality !== undefined && requestedQuality !== (current.codecQuality ?? 0)) {
    const quality = editing.maxCodecQuality === undefined
      ? requestedQuality
      : Math.min(requestedQuality, editing.maxCodecQuality);
    requireField("codecQuality");
    fields["channel_codec_quality"] = String(quality);
  }
  const codecIsUnencrypted = optionalBoolean(draft.codecIsUnencrypted, "Channel codec encryption");
  if (codecIsUnencrypted !== undefined && codecIsUnencrypted !== (current.codecIsUnencrypted === true)) {
    requireField("codecIsUnencrypted");
    if (editing.codecEncryptionMode !== 0) {
      throw new Error("Per-channel codec encryption is unavailable");
    }
    fields["channel_codec_is_unencrypted"] = codecIsUnencrypted ? "1" : "0";
  }
  const neededJoinPower = optionalInteger(
    draft.neededJoinPower,
    "Needed join power",
    -2_147_483_648,
    2_147_483_647,
  );
  if (neededJoinPower !== undefined && neededJoinPower !== (context.neededJoinPower ?? 0)) {
    if (!editing.canModifyJoinPower) {
      throw new Error("Changing neededJoinPower is not permitted");
    }
    neededJoinPowerChange = neededJoinPower;
  }
  const neededTalkPower = optionalInteger(draft.neededTalkPower, "Needed talk power", -100);
  if (neededTalkPower !== undefined && neededTalkPower !== (current.neededTalkPower ?? 0)) {
    requireField("neededTalkPower");
    fields["channel_needed_talk_power"] = String(neededTalkPower);
  }

  const currentPermanent = current.permanent === true;
  const currentSemiPermanent = current.semiPermanent === true;
  const permanent = optionalBoolean(draft.permanent, "Permanent channel state") ?? currentPermanent;
  const semiPermanent = optionalBoolean(draft.semiPermanent, "Semi-permanent channel state") ?? currentSemiPermanent;
  if (permanent && semiPermanent) {
    throw new Error("A TeamSpeak channel cannot be both permanent and semi-permanent");
  }
  const currentChannelType = channelTypeOf(current);
  const targetChannelType: WorkspaceChannelType = permanent
    ? "permanent"
    : semiPermanent ? "semiPermanent" : "temporary";
  if (targetChannelType !== currentChannelType) {
    if (!editing.types.includes(targetChannelType)) {
      throw new Error("Changing to this channel type is not permitted");
    }
    const parent = channelParent(current, context);
    if (!parentAllowsType(parent, targetChannelType)) {
      throw new Error("The parent channel does not permit this channel type");
    }
  }
  if (permanent !== currentPermanent) {
    requireField("permanent");
    fields["channel_flag_permanent"] = permanent ? "1" : "0";
  }
  if (semiPermanent !== currentSemiPermanent) {
    requireField("semiPermanent");
    fields["channel_flag_semi_permanent"] = semiPermanent ? "1" : "0";
  }

  const currentDefault = current.isDefault === true;
  const requestedDefault = optionalBoolean(draft.isDefault, "Default channel state") ?? currentDefault;
  const targetDefault = targetChannelType === "permanent" ? requestedDefault : false;
  if (targetDefault !== currentDefault) {
    requireField("isDefault");
    fields["channel_flag_default"] = targetDefault ? "1" : "0";
  }

  const deleteDelay = optionalInteger(draft.deleteDelay, "Temporary channel delete delay", 0);
  if (deleteDelay !== undefined && deleteDelay !== (current.deleteDelay ?? 0)) {
    if (targetChannelType !== "temporary") {
      throw new Error("Delete delay can only be changed for a temporary channel");
    }
    requireField("deleteDelay");
    fields["channel_delete_delay"] = String(deleteDelay);
  }

  const currentPasswordProtected = current.passwordProtected === true;
  if (targetDefault) {
    if (currentPasswordProtected || (draft.password !== undefined && draft.password !== "" &&
        draft.password !== CHANNEL_PASSWORD_MASK)) {
      fields["channel_password"] = "";
      fields["channel_flag_password"] = "0";
    }
  } else if (draft.password !== undefined) {
    const password = optionalText(draft.password, 255);
    if (password !== undefined && password !== CHANNEL_PASSWORD_MASK) {
      if (password === "") {
        if (currentPasswordProtected) {
          requireField("password");
          fields["channel_password"] = "";
          fields["channel_flag_password"] = "0";
        }
      } else {
        requireField("password");
        fields["channel_password"] = password;
        fields["channel_flag_password"] = "1";
      }
    }
  }

  const currentMaxClients = current.maxClients ?? -1;
  const currentMaxClientsUnlimited = current.maxClientsUnlimited === true ||
    (current.maxClientsUnlimited === undefined && currentMaxClients === -1);
  const maxClientsUnlimited = optionalBoolean(
    draft.maxClientsUnlimited,
    "Unlimited channel users state",
  ) ?? currentMaxClientsUnlimited;
  const requestedMaxClients = optionalInteger(draft.maxClients, "Maximum channel users", -1);
  const targetMaxClients = maxClientsUnlimited ? -1 : requestedMaxClients ?? currentMaxClients;
  if (!maxClientsUnlimited && targetMaxClients < 0) {
    throw new Error("A limited channel requires a non-negative maximum user count");
  }
  if (maxClientsUnlimited !== currentMaxClientsUnlimited) {
    requireField("maxClientsUnlimited");
    fields["channel_flag_maxclients_unlimited"] = maxClientsUnlimited ? "1" : "0";
  }
  if (targetMaxClients !== currentMaxClients) {
    requireField("maxClients");
    fields["channel_maxclients"] = String(targetMaxClients);
  }

  const currentMaxFamilyClients = current.maxFamilyClients ?? 0;
  const currentFamilyInherited = current.maxFamilyClientsInherited === true;
  const currentFamilyUnlimited = current.maxFamilyClientsUnlimited === true ||
    (!currentFamilyInherited && currentMaxFamilyClients === -1);
  const maxFamilyClientsUnlimited = optionalBoolean(
    draft.maxFamilyClientsUnlimited,
    "Unlimited family users state",
  ) ?? currentFamilyUnlimited;
  const maxFamilyClientsInherited = maxFamilyClientsUnlimited
    ? false
    : optionalBoolean(draft.maxFamilyClientsInherited, "Inherited family users state") ?? currentFamilyInherited;
  const requestedMaxFamilyClients = optionalInteger(
    draft.maxFamilyClients,
    "Maximum family users",
    -1,
  );
  const targetMaxFamilyClients = maxFamilyClientsUnlimited || maxFamilyClientsInherited
    ? -1
    : requestedMaxFamilyClients ?? currentMaxFamilyClients;
  if (!maxFamilyClientsUnlimited && !maxFamilyClientsInherited && targetMaxFamilyClients < 0) {
    throw new Error("A limited family tree requires a non-negative maximum user count");
  }
  if (maxFamilyClientsUnlimited !== currentFamilyUnlimited) {
    requireField("maxFamilyClientsUnlimited");
    fields["channel_flag_maxfamilyclients_unlimited"] = maxFamilyClientsUnlimited ? "1" : "0";
  }
  if (maxFamilyClientsInherited !== currentFamilyInherited) {
    requireField("maxFamilyClientsInherited");
    fields["channel_flag_maxfamilyclients_inherited"] = maxFamilyClientsInherited ? "1" : "0";
  }
  if (targetMaxFamilyClients !== currentMaxFamilyClients) {
    requireField("maxFamilyClients");
    fields["channel_maxfamilyclients"] = String(targetMaxFamilyClients);
  }

  const storageQuota = optionalInteger(
    draft.storageQuota,
    "Channel storage quota",
    -1,
    MAX_CHANNEL_STORAGE_QUOTA,
  );
  if (storageQuota !== undefined && storageQuota !== (current.storageQuota ?? -1)) {
    if (!editing.fileTransfer) throw new Error("Channel file transfer quotas are unavailable");
    requireField("storageQuota");
    fields["channel_storage_quota"] = String(storageQuota);
  }

  return {
    groups: groupChannelEditProperties(fields),
    properties: { ...draft },
    ...(iconIdChange === undefined ? {} : { iconId: iconIdChange }),
    ...(neededJoinPowerChange === undefined ? {} : { neededJoinPower: neededJoinPowerChange }),
  };
}

async function updateChannelIcon(
  client: Client,
  channelId: string,
  value: number,
): Promise<void> {
  const permissionParameters: Record<string, string> = {
    cid: channelId,
    permsid: "i_icon_id",
  };
  if (value === 0) {
    await client.execCommand(buildCommand("channeldelperm", permissionParameters), 5_000);
    return;
  }
  await client.execCommand(buildCommand("channeladdperm", {
    ...permissionParameters,
    permvalue: String(value),
  }), 5_000);
}

async function updateNeededJoinPower(
  client: Client,
  channelId: string,
  value: number,
  permissionId: number | undefined,
): Promise<void> {
  const permissionParameters: Record<string, string> = { cid: channelId };
  if (permissionId === undefined) {
    permissionParameters["permsid"] = "i_channel_needed_join_power";
  } else {
    permissionParameters["permid"] = String(permissionId);
  }
  if (value === 0) {
    await client.execCommand(buildCommand("channeldelperm", permissionParameters), 5_000);
    return;
  }
  await client.execCommand(buildCommand("channeladdperm", {
    ...permissionParameters,
    permvalue: String(value),
  }), 5_000);
}

function channelEditCommandError(
  field: WorkspaceChannelEditResult["propertyErrors"][number]["field"],
  property: string | undefined,
  error: unknown,
): WorkspaceChannelEditResult["propertyErrors"][number] {
  const code = error instanceof ServerError && /^\d+$/.test(error.id) ? Number(error.id) : undefined;
  const message = error instanceof ServerError
    ? error.message.replace(/^TeamSpeak server error:\s*/i, "").replace(/\s*\(id=\d+\)\s*$/, "")
    : error instanceof Error ? error.message : String(error);
  return {
    field,
    ...(property === undefined ? {} : { property }),
    ...(code === undefined ? {} : { code }),
    message,
  };
}

async function executeChannelEdit(
  client: Client,
  channelId: string,
  msg: Extract<ClientMessage, { type: "itemAction" }>,
  current: ChannelEntry,
  permissions: WorkspacePermissions | undefined,
  context: WorkspacePermissionContext,
): Promise<WorkspaceChannelEditResult> {
  const plan = buildChannelEditFields(
    msg.channelEdit,
    current,
    permissions,
    context,
    true,
  );
  const appliedFields: WorkspaceChannelEditResult["appliedFields"] = [];
  const propertyErrors: WorkspaceChannelEditResult["propertyErrors"] = [];
  let outcomeUnknown = false;

  if (plan.neededJoinPower !== undefined) {
    try {
      await updateNeededJoinPower(
        client,
        channelId,
        plan.neededJoinPower,
        context.neededJoinPowerPermissionId,
      );
      appliedFields.push("neededJoinPower");
    } catch (error) {
      if (error instanceof ServerError) {
        propertyErrors.push(channelEditCommandError(
          "neededJoinPower",
          "i_channel_needed_join_power",
          error,
        ));
      } else {
        propertyErrors.push(channelEditCommandError("-1", undefined, error));
        outcomeUnknown = true;
      }
    }
  }
  if (!outcomeUnknown && plan.iconId !== undefined) {
    try {
      await updateChannelIcon(client, channelId, plan.iconId);
      appliedFields.push("iconId");
    } catch (error) {
      if (error instanceof ServerError) {
        propertyErrors.push(channelEditCommandError("iconId", "i_icon_id", error));
      } else {
        propertyErrors.push(channelEditCommandError("-1", undefined, error));
        outcomeUnknown = true;
      }
    }
  }
  for (const group of plan.groups) {
    if (outcomeUnknown) break;
    try {
      await client.execCommand(
        buildCommand("channeledit", { cid: channelId, ...group.properties }),
        5_000,
      );
      appliedFields.push(...group.fields);
    } catch (error) {
      if (error instanceof ServerError) {
        propertyErrors.push(channelEditCommandError(
          group.fields[0] ?? "-1",
          Object.keys(group.properties)[0],
          error,
        ));
      } else {
        propertyErrors.push(channelEditCommandError("-1", undefined, error));
        outcomeUnknown = true;
      }
    }
  }

  return {
    properties: plan.properties,
    appliedFields,
    propertyErrors,
    ...(outcomeUnknown ? { outcomeUnknown: true as const } : {}),
  };
}

function skippedBanIdentityRule(
  field: WorkspaceBanIdentityField,
): WorkspaceBanIdentityRuleResult {
  return { field, attempted: false, succeeded: false };
}

function failedBanIdentityRule(
  field: WorkspaceBanIdentityField,
  error: unknown,
): WorkspaceBanIdentityRuleResult {
  if (error instanceof ServerError) {
    const code = Number(error.id);
    const message = error.message
      .replace(/^TeamSpeak server error:\s*/i, "")
      .replace(/\s*\(id=\d+\)\s*$/, "");
    return {
      field,
      attempted: true,
      succeeded: false,
      ...(Number.isSafeInteger(code) ? { code } : {}),
      error: message || "TeamSpeak rejected the identity ban rule",
    };
  }
  return {
    field,
    attempted: true,
    succeeded: false,
    error: "TeamSpeak did not confirm the identity ban rule",
    outcomeUnknown: true,
  };
}

async function appendBanIdentityRules(
  client: Client,
  member: ClientEntry | undefined,
  duration: number,
  reason: string,
  enabled: boolean,
): Promise<WorkspaceBanMemberResult> {
  const myTsId = typeof member?.myTeamSpeakId === "string" ? member.myTeamSpeakId : "";
  const nickname = typeof member?.nickname === "string" ? member.nickname : "";
  const uid = typeof member?.uid === "string" ? member.uid : "";
  const rules: Array<{
    field: WorkspaceBanIdentityField;
    include: boolean;
    fields: { name: string; ip: string; myTsId: string; uid: string; reason: string };
  }> = [
    {
      field: "mytsid",
      include: enabled && myTsId.length > 0,
      fields: { name: "", ip: "", myTsId, uid: "", reason },
    },
    {
      field: "name",
      include: enabled && nickname.length > 0 && !nickname.startsWith("TeamSpeakUser"),
      fields: { name: nickname, ip: "", myTsId: "", uid: "", reason },
    },
    {
      field: "uid",
      include: enabled && uid.length > 0,
      fields: { name: "", ip: "", myTsId: "", uid, reason },
    },
  ];
  const identityRules = await Promise.all(rules.map(async rule => {
    if (!rule.include) return skippedBanIdentityRule(rule.field);
    try {
      await client.execCommand(
        buildBanAddCommand(rule.fields, duration, {
          reasonLimit: 80,
          validateNameAndIpPatterns: false,
        }),
        5_000,
      );
      return { field: rule.field, attempted: true, succeeded: true };
    } catch (error) {
      return failedBanIdentityRule(rule.field, error);
    }
  }));
  return { baseSucceeded: true, identityRules };
}

type WorkspaceItemActionMessage = Extract<ClientMessage, { type: "itemAction" }>;

export function executeWorkspaceAction(
  client: Client,
  msg: WorkspaceItemActionMessage & { action: "editChannel" },
  ownChannelId: string,
  member?: ClientEntry,
  permissions?: WorkspacePermissions,
  context?: WorkspacePermissionContext,
): Promise<WorkspaceChannelEditResult | void>;
export function executeWorkspaceAction(
  client: Client,
  msg: WorkspaceItemActionMessage & { action: "banMember" },
  ownChannelId: string,
  member?: ClientEntry,
  permissions?: WorkspacePermissions,
  context?: WorkspacePermissionContext,
): Promise<WorkspaceBanMemberResult | void>;
export function executeWorkspaceAction(
  client: Client,
  msg: WorkspaceItemActionMessage,
  ownChannelId: string,
  member?: ClientEntry,
  permissions?: WorkspacePermissions,
  context?: WorkspacePermissionContext,
): Promise<WorkspaceChannelEditResult | WorkspaceBanMemberResult | void>;
export async function executeWorkspaceAction(
  client: Client,
  msg: WorkspaceItemActionMessage,
  ownChannelId: string,
  member?: ClientEntry,
  permissions?: WorkspacePermissions,
  context: WorkspacePermissionContext = {},
): Promise<WorkspaceChannelEditResult | WorkspaceBanMemberResult | void> {
  const { action, target, value } = msg;
  const id = String(target.id);
  if (target.kind === "server") {
    if (action === "createChannel") {
      await client.execCommand(buildCommand(
        "channelcreate",
        createChannelFields(msg.args, permissions, context, target),
      ), 5_000);
      return;
    }
    throw new Error("This TeamSpeak operation is unavailable");
  }
  if (target.kind === "channel") {
    if (action === "createChannel") {
      await client.execCommand(buildCommand(
        "channelcreate",
        createChannelFields(msg.args, permissions, context, target),
      ), 5_000);
      return;
    }
    if (action === "createTemporaryChannel" || action === "createPermanentChannel") {
      const fields: Record<string, string> = { cpid: id, channel_name: field(value, 40, true).trim() };
      if (action === "createPermanentChannel") fields["channel_flag_permanent"] = "1";
      await client.execCommand(buildCommand("channelcreate", fields), 5000);
      return;
    }
    if (action === "editChannel") {
      const current = context.channels?.get(id);
      if (!current) throw new Error("The TeamSpeak channel is no longer available");
      return executeChannelEdit(client, id, msg, current, permissions, context);
    }
    const edit = EDIT.find(([name]) => name === action);
    if (edit) {
      const [, , key, limit] = edit;
      const text = field(value, limit, key === "channel_name");
      await client.execCommand(buildCommand("channeledit", { cid: id, [key]: key === "channel_name" ? text.trim() : text }), 5000);
      return;
    }
    if (action === "deleteChannel") {
      const occupied = await authoritativeChannelOccupancy(client, context, id);
      if (occupied === undefined) throw new Error("The TeamSpeak channel occupancy is unavailable");
      await client.execCommand(buildCommand("channeldelete", {
        cid: id,
        force: occupied.occupied ? "1" : "0",
      }), 5_000);
      return;
    }
  }
  if (target.kind === "member") {
    if (action === "editClientDescription") {
      if (!member?.isSelf || member.type !== 0 || member.id !== client.clientID() ||
          member.id !== target.id || !target.uid || member.uid !== target.uid ||
          !permissions?.actions.includes(action)) {
        throw new Error("Editing this client description is not available");
      }
      if (typeof value !== "string") throw new Error("Invalid client description");
      await client.execCommand(buildCommand("clientedit", {
        clid: String(member.id),
        client_description: field(value, 200),
      }), 5_000);
      return;
    }
    if (action === "toggleChannelCommander") {
      if (!member?.isSelf || member.id !== target.id) {
        throw new Error("Channel Commander can only be changed for the current client");
      }
      if (value !== "0" && value !== "1") {
        throw new Error("Invalid Channel Commander state");
      }
      await client.execCommand(buildCommand("clientupdate", {
        client_is_channel_commander: value,
      }), 5_000);
      return;
    }
    if (action === "assignServerGroup" || action === "unassignServerGroup" || action === "setChannelGroup") {
      if (!/^[1-9]\d{0,9}$/.test(id) || !validId(value)) throw new Error("Invalid TeamSpeak group operation");
      if (!member || member.id !== target.id || member.type !== 0 || !validId(member.dbId)) {
        throw new Error("The TeamSpeak group target changed or is unavailable");
      }
      if (action === "assignServerGroup" || action === "unassignServerGroup") {
        await client.execCommand(buildCommand(
          action === "assignServerGroup" ? "servergroupaddclient" : "servergroupdelclient",
          { sgid: value, cldbid: member.dbId },
        ), 5_000);
        return;
      }
      if (!validId(member.cid)) throw new Error("The TeamSpeak channel identity is unavailable");
      await client.execCommand(buildCommand(
        "setclientchannelgroup",
        { cgid: value, cldbid: member.dbId, cid: member.cid },
      ), 5_000);
      return;
    }
    if (action === "moveMemberHere") {
      if (!/^[1-9]\d{0,19}$/.test(ownChannelId)) throw new Error("Current TeamSpeak channel is unavailable");
      const password = permissions?.moveMemberHerePasswordRequired === true
        ? field(value, 128, true)
        : undefined;
      await clientMove(client, target.id, BigInt(ownChannelId), password);
      return;
    }
    if (action === "kickFromChannel" || action === "kickFromServer") {
      await client.execCommand(buildCommand("clientkick", {
        clid: id, reasonid: action === "kickFromChannel" ? "4" : "5", reasonmsg: field(value, 80),
      }), 5000);
      return;
    }
    if (action === "banMember") {
      // TeamSpeak represents permanent bans as time=0 and accepts the duration
      // as a non-negative integer number of seconds for timed bans.
      const duration = msg.duration;
      if (typeof duration !== "number" || !Number.isSafeInteger(duration) || duration < 0) {
        throw new Error("Invalid ban duration");
      }
      const maxBanDuration = permissions?.maxBanDuration;
      if (typeof maxBanDuration !== "number" ||
          !Number.isSafeInteger(maxBanDuration) ||
          (maxBanDuration !== -1 && maxBanDuration <= 0)) {
        throw new Error("Ban duration is unavailable");
      }
      // Permanent bans use duration 0. Timed bans must be within the live
      // i_client_ban_max_bantime limit returned with these permissions.
      if (duration !== 0 && duration > maxBanDuration) {
        throw new Error("Ban duration exceeds the current client limit");
      }
      const reason = field(value, 80);
      try {
        await client.execCommand(
          buildCommand("banclient", { clid: id, time: String(duration), banreason: reason }),
          5_000,
        );
      } catch (error) {
        if (error instanceof ServerError) throw error;
        throw new BanOutcomeUnknownError("TeamSpeak did not confirm the ban operation");
      }
      return appendBanIdentityRules(
        client,
        member,
        duration,
        reason,
        permissions?.member?.canCreateBanIdentities === true,
      );
    }
    if (action === "grantTalkPower" || action === "rejectTalkPower") {
      const actionLabel = action === "grantTalkPower" ? "Grant Talk Power" : "Reject Talk Power";
      const snapshotAllows = permissions?.actions.includes(action) === true &&
        permissions.member?.canGrantTalkPower === true;
      if (!snapshotAllows) {
        throw new Error(`${actionLabel} is not available for the current permissions`);
      }
      if (
        !/^[1-9]\d{0,9}$/.test(id) ||
        !member ||
        member.isSelf === true ||
        member.type !== 0 ||
        member.id !== target.id ||
        !target.uid ||
        target.uid !== member.uid ||
        !validId(ownChannelId) ||
        member.cid !== ownChannelId ||
        !hasPendingTalkPowerRequest(member.talkRequest)
      ) {
        throw new Error("The Talk Power request changed or the selected member is unavailable");
      }
      await client.execCommand(buildCommand("clientedit", {
        clid: id,
        client_is_talker: action === "grantTalkPower" ? "1" : "0",
      }), 5_000);
      return;
    }
    if (action === "requestTalkPower" || action === "cancelTalkPower") {
      await client.execCommand(buildCommand("clientupdate", {
        client_talk_request: action === "requestTalkPower" ? "1" : "0",
        client_talk_request_msg: field(value, 50),
      }), 5000);
      return;
    }
  }
  throw new Error("This TeamSpeak operation is unavailable");
}
