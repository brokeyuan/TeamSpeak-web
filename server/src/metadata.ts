import type { ChannelEntry, ClientEntry } from "./protocol.js";

type Properties = Record<string, string>;

export function hasPendingTalkPowerRequest(value: ClientEntry["talkRequest"]): boolean {
  return value === true || (typeof value === "number" && Number.isFinite(value) && value > 0);
}

const hasOwn = (params: Properties, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(params, key);

function stringProperty(params: Properties, key: string): string | undefined {
  return hasOwn(params, key) ? (params[key] ?? "") : undefined;
}

function numberProperty(params: Properties, key: string): number | undefined {
  if (!hasOwn(params, key)) return undefined;

  const raw = params[key] ?? "";
  if (raw.trim() === "") return undefined;

  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function booleanProperty(params: Properties, key: string): boolean | undefined {
  if (!hasOwn(params, key)) return undefined;

  const value = params[key] ?? "";
  return value === "1" || value.toLowerCase() === "true";
}

function unescapeTeamSpeakProperty(value: string): string {
  const escapes: Record<string, string> = {
    "\\": "\\",
    "/": "/",
    s: " ",
    p: "|",
    a: "\x07",
    b: "\b",
    f: "\f",
    n: "\n",
    r: "\r",
    t: "\t",
    v: "\v",
  };
  let result = "";
  for (let index = 0; index < value.length; index++) {
    const character = value[index]!;
    if (character !== "\\" || index + 1 >= value.length) {
      result += character;
      continue;
    }
    const escaped = value[++index]!;
    result += escapes[escaped] ?? escaped;
  }
  return result;
}

function firstStringProperty(params: Properties, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = stringProperty(params, key);
    if (value !== undefined) return value;
  }
  return undefined;
}

function stringListProperty(params: Properties, key: string): string[] | undefined {
  const value = stringProperty(params, key);
  if (value === undefined) return undefined;
  return value.split(",").map(item => item.trim()).filter(Boolean);
}

/**
 * Convert the channel properties available in a TS3 command row. Absent
 * properties are omitted so callers can merge the result into existing data.
 */
export function parseChannelProperties(params: Record<string, string>): Partial<ChannelEntry> {
  const channel: Partial<ChannelEntry> = {};

  const id = stringProperty(params, "cid");
  if (id !== undefined) channel.id = id;

  const parentID = firstStringProperty(params, "pid", "cpid");
  if (parentID !== undefined) channel.parentID = parentID;

  const name = stringProperty(params, "channel_name");
  if (name !== undefined) channel.name = name;

  const namePhonetic = stringProperty(params, "channel_name_phonetic");
  if (namePhonetic !== undefined) channel.namePhonetic = namePhonetic;

  const topic = stringProperty(params, "channel_topic");
  if (topic !== undefined) channel.topic = topic;

  const description = stringProperty(params, "channel_description");
  if (description !== undefined) channel.description = description;

  const maxClients = numberProperty(params, "channel_maxclients");
  if (maxClients !== undefined) channel.maxClients = maxClients;

  const maxFamilyClients = numberProperty(params, "channel_maxfamilyclients");
  if (maxFamilyClients !== undefined) channel.maxFamilyClients = maxFamilyClients;

  const maxClientsUnlimited = booleanProperty(params, "channel_flag_maxclients_unlimited");
  if (maxClientsUnlimited !== undefined) channel.maxClientsUnlimited = maxClientsUnlimited;

  const maxFamilyClientsUnlimited = booleanProperty(params, "channel_flag_maxfamilyclients_unlimited");
  if (maxFamilyClientsUnlimited !== undefined) channel.maxFamilyClientsUnlimited = maxFamilyClientsUnlimited;

  const maxFamilyClientsInherited = booleanProperty(params, "channel_flag_maxfamilyclients_inherited");
  if (maxFamilyClientsInherited !== undefined) channel.maxFamilyClientsInherited = maxFamilyClientsInherited;

  const codec = numberProperty(params, "channel_codec");
  if (codec !== undefined) channel.codec = codec;

  const codecQuality = numberProperty(params, "channel_codec_quality");
  if (codecQuality !== undefined) channel.codecQuality = codecQuality;

  const codecLatencyFactor = numberProperty(params, "channel_codec_latency_factor");
  if (codecLatencyFactor !== undefined) channel.codecLatencyFactor = codecLatencyFactor;

  const unencrypted = booleanProperty(params, "channel_codec_is_unencrypted");
  const encrypted = booleanProperty(params, "channel_flag_encrypted") ?? (unencrypted === undefined ? undefined : !unencrypted);
  if (unencrypted !== undefined) channel.codecIsUnencrypted = unencrypted;
  if (encrypted !== undefined) channel.encrypted = encrypted;

  const passwordProtected = booleanProperty(params, "channel_flag_password");
  if (passwordProtected !== undefined) channel.passwordProtected = passwordProtected;

  const permanent = booleanProperty(params, "channel_flag_permanent");
  if (permanent !== undefined) channel.permanent = permanent;

  const semiPermanent = booleanProperty(params, "channel_flag_semi_permanent");
  if (semiPermanent !== undefined) channel.semiPermanent = semiPermanent;

  const subscribed = booleanProperty(params, "channel_flag_are_subscribed");
  if (subscribed !== undefined) channel.subscribed = subscribed;

  const isDefault = booleanProperty(params, "channel_flag_default");
  if (isDefault !== undefined) channel.isDefault = isDefault;

  const forcedSilence = booleanProperty(params, "channel_forced_silence");
  if (forcedSilence !== undefined) channel.forcedSilence = forcedSilence;

  const neededTalkPower = numberProperty(params, "channel_needed_talk_power");
  if (neededTalkPower !== undefined) channel.neededTalkPower = neededTalkPower;

  const neededModifyPower = numberProperty(params, "channel_needed_modify_power");
  if (neededModifyPower !== undefined) channel.neededModifyPower = neededModifyPower;

  const neededDeletePower = numberProperty(params, "channel_needed_delete_power");
  if (neededDeletePower !== undefined) channel.neededDeletePower = neededDeletePower;

  const iconId = stringProperty(params, "channel_icon_id");
  if (iconId !== undefined) channel.iconId = iconId;

  const bannerUrl = stringProperty(params, "channel_banner_url");
  if (bannerUrl !== undefined) channel.bannerUrl = bannerUrl;
  const bannerGfxUrl = stringProperty(params, "channel_banner_gfx_url");
  if (bannerGfxUrl !== undefined) channel.bannerGfxUrl = bannerGfxUrl;
  const bannerMode = numberProperty(params, "channel_banner_mode");
  if (bannerMode !== undefined) channel.bannerMode = bannerMode;

  const order = firstStringProperty(params, "channel_order", "order");
  if (order !== undefined) channel.order = order;

  const deleteDelay = numberProperty(params, "channel_delete_delay");
  if (deleteDelay !== undefined) channel.deleteDelay = deleteDelay;

  const storageQuota = numberProperty(
    params,
    "channel_storage_quota",
  ) ?? numberProperty(params, "channel_storagequota");
  if (storageQuota !== undefined) channel.storageQuota = storageQuota;

  const permissionHints = stringProperty(params, "channel_permission_hints");
  if (permissionHints !== undefined) channel.permissionHints = permissionHints;

  const uniqueIdentifier = stringProperty(params, "channel_unique_identifier");
  if (uniqueIdentifier !== undefined) channel.uniqueIdentifier = uniqueIdentifier;

  return channel;
}

/**
 * Convert the client properties available in a TS3 command row. Contextual
 * fields such as isSelf and talking are intentionally left to the session.
 */
export function parseClientProperties(params: Record<string, string>): Partial<ClientEntry> {
  const client: Partial<ClientEntry> = {};

  const id = numberProperty(params, "clid");
  if (id !== undefined) client.id = id;

  const nickname = stringProperty(params, "client_nickname");
  if (nickname !== undefined) client.nickname = nickname;

  const cid = firstStringProperty(params, "ctid", "cid");
  if (cid !== undefined) client.cid = cid;

  const uid = stringProperty(params, "client_unique_identifier");
  if (uid !== undefined) client.uid = uid;

  const type = numberProperty(params, "client_type");
  if (type !== undefined) client.type = type;

  const serverGroups = stringProperty(params, "client_servergroups");
  if (serverGroups !== undefined) {
    client.serverGroups = serverGroups === "" ? [] : serverGroups.split(",");
  }

  const channelGroupId = stringProperty(params, "client_channel_group_id");
  if (channelGroupId !== undefined) client.channelGroupId = channelGroupId;

  const channelGroupInheritedChannelId = stringProperty(
    params,
    "client_channel_group_inherited_channel_id",
  );
  if (channelGroupInheritedChannelId !== undefined) {
    client.channelGroupInheritedChannelId = channelGroupInheritedChannelId;
  }

  const connectedMs = numberProperty(params, "connection_connected_time");
  if (connectedMs !== undefined) client.connectedMs = connectedMs;
  const createdAt = numberProperty(params, "client_created");
  if (createdAt !== undefined) client.createdAt = createdAt;
  const lastConnected = numberProperty(params, "client_lastconnected");
  if (lastConnected !== undefined) client.lastConnected = lastConnected;
  const totalConnections = numberProperty(params, "client_totalconnections");
  if (totalConnections !== undefined) client.totalConnections = totalConnections;
  const location = stringProperty(params, "client_country");
  if (location !== undefined) client.location = location;
  const account = stringProperty(params, "client_myteamspeak_id");
  if (account !== undefined) {
    client.hasMyTeamSpeak = account !== "";
    client.myTeamSpeakId = account;
  }

  const myTeamSpeakAvatar = stringProperty(params, "client_myteamspeak_avatar");
  if (myTeamSpeakAvatar !== undefined) client.myTeamSpeakAvatar = myTeamSpeakAvatar;
  const userTag = stringProperty(params, "client_user_tag");
  if (userTag !== undefined) client.userTag = userTag;

  const metaData = stringProperty(params, "client_meta_data");
  if (metaData !== undefined) client.metaData = metaData;

  const description = stringProperty(params, "client_description");
  if (description !== undefined) client.description = description;

  const nicknamePhonetic = stringProperty(params, "client_nickname_phonetic");
  if (nicknamePhonetic !== undefined) client.nicknamePhonetic = nicknamePhonetic;

  const platform = stringProperty(params, "client_platform");
  if (platform !== undefined) client.platform = platform;

  const version = stringProperty(params, "client_version");
  if (version !== undefined) client.version = version;

  const away = booleanProperty(params, "client_away");
  if (away !== undefined) client.away = away;

  const awayMessage = stringProperty(params, "client_away_message");
  if (awayMessage !== undefined) client.awayMessage = unescapeTeamSpeakProperty(awayMessage);

  const inputMuted = booleanProperty(params, "client_input_muted");
  if (inputMuted !== undefined) client.inputMuted = inputMuted;

  const outputMuted = booleanProperty(params, "client_output_muted");
  if (outputMuted !== undefined) client.outputMuted = outputMuted;

  const outputOnlyMuted = booleanProperty(params, "client_outputonly_muted");
  if (outputOnlyMuted !== undefined) client.outputOnlyMuted = outputOnlyMuted;

  const inputHardware = booleanProperty(params, "client_input_hardware");
  if (inputHardware !== undefined) client.inputHardware = inputHardware;
  const outputHardware = booleanProperty(params, "client_output_hardware");
  if (outputHardware !== undefined) client.outputHardware = outputHardware;
  const inputDeactivated = booleanProperty(params, "client_input_deactivated");
  if (inputDeactivated !== undefined) client.inputDeactivated = inputDeactivated;

  const isRecording = booleanProperty(params, "client_is_recording");
  if (isRecording !== undefined) client.isRecording = isRecording;
  const isStreaming = booleanProperty(params, "client_is_streaming");
  if (isStreaming !== undefined) client.isStreaming = isStreaming;

  const talkPower = numberProperty(params, "client_talk_power");
  if (talkPower !== undefined) client.talkPower = talkPower;

  const isTalker = booleanProperty(params, "client_is_talker");
  if (isTalker !== undefined) client.isTalker = isTalker;
  const talkRequest = numberProperty(params, "client_talk_request");
  if (talkRequest !== undefined) client.talkRequest = talkRequest;

  const isPrioritySpeaker = booleanProperty(params, "client_is_priority_speaker");
  if (isPrioritySpeaker !== undefined) client.isPrioritySpeaker = isPrioritySpeaker;

  const isChannelCommander = booleanProperty(params, "client_is_channel_commander");
  if (isChannelCommander !== undefined) client.isChannelCommander = isChannelCommander;

  const iconId = stringProperty(params, "client_icon_id");
  if (iconId !== undefined) client.iconId = iconId;

  const dbId = stringProperty(params, "client_database_id");
  if (dbId !== undefined) client.dbId = dbId;

  const permissionHints = stringProperty(params, "client_permission_hints");
  if (permissionHints !== undefined) client.permissionHints = permissionHints;
  const neededServerQueryViewPower = numberProperty(
    params,
    "client_needed_serverquery_view_power",
  );
  if (neededServerQueryViewPower !== undefined) {
    client.neededServerQueryViewPower = neededServerQueryViewPower;
  }

  const monthBytesUploaded = numberProperty(params, "client_month_bytes_uploaded");
  if (monthBytesUploaded !== undefined) client.monthBytesUploaded = monthBytesUploaded;
  const monthBytesDownloaded = numberProperty(params, "client_month_bytes_downloaded");
  if (monthBytesDownloaded !== undefined) client.monthBytesDownloaded = monthBytesDownloaded;
  const totalBytesUploaded = numberProperty(params, "client_total_bytes_uploaded");
  if (totalBytesUploaded !== undefined) client.totalBytesUploaded = totalBytesUploaded;
  const totalBytesDownloaded = numberProperty(params, "client_total_bytes_downloaded");
  if (totalBytesDownloaded !== undefined) client.totalBytesDownloaded = totalBytesDownloaded;

  const unreadMessages = numberProperty(params, "client_unread_messages");
  if (unreadMessages !== undefined) client.unreadMessages = unreadMessages;
  const idleTime = numberProperty(params, "client_idle_time");
  if (idleTime !== undefined) client.idleTime = idleTime;
  const talkRequestMsg = stringProperty(params, "client_talk_request_msg");
  if (talkRequestMsg !== undefined) client.talkRequestMsg = talkRequestMsg;
  const integrations = stringProperty(params, "client_integrations");
  if (integrations !== undefined) client.integrations = integrations;
  const activeIntegrationsInfo = stringProperty(params, "client_active_integrations_info");
  if (activeIntegrationsInfo !== undefined) client.activeIntegrationsInfo = activeIntegrationsInfo;
  const volumeModificator = numberProperty(params, "client_volume_modificator");
  if (volumeModificator !== undefined) client.volumeModificator = volumeModificator;
  const defaultChannel = stringProperty(params, "client_default_channel");
  if (defaultChannel !== undefined) client.defaultChannel = defaultChannel;
  const defaultToken = stringProperty(params, "client_default_token");
  if (defaultToken !== undefined) client.defaultToken = defaultToken;

  const badges = stringListProperty(params, "client_badges");
  if (badges !== undefined) client.badges = badges;
  const signedBadges = stringListProperty(params, "client_signed_badges");
  if (signedBadges !== undefined) client.signedBadges = signedBadges;

  const flagAvatar = stringProperty(params, "client_flag_avatar");
  if (flagAvatar !== undefined) client.flagAvatar = flagAvatar;

  return client;
}

/**
 * Apply a sparse TS3 client patch without replacing cached fields that were
 * omitted from the packet. Explicit empty strings and arrays remain updates.
 */
export function mergeClientEntry(
  previous: ClientEntry | undefined,
  patch: Partial<ClientEntry> & { id: number },
): ClientEntry {
  const merged: Partial<ClientEntry> = { ...previous };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      (merged as Record<string, unknown>)[key] = value;
    }
  }
  merged.id = previous?.id ?? patch.id;
  merged.nickname ??= "";
  merged.uid ??= "";
  merged.cid ??= "0";
  merged.type ??= 0;
  merged.serverGroups ??= [];
  merged.isSelf ??= false;
  merged.talking ??= false;
  // Native TS6 initializes a new client as permissively allowed until the
  // first permission-hint event replaces the value. Explicit empty or invalid
  // values must remain invalid so the permission getters fail closed.
  merged.permissionHints ??= String(Number.MAX_SAFE_INTEGER);
  return merged as ClientEntry;
}
