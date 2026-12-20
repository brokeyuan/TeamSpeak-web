import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";
import type { ServerDefaultGroups, ServerSettingsValues } from "./protocol.js";
import { readDefaultGroupOptions } from "./workspace.js";

const fields = {
  name: { permission: "name", wire: "name" },
  namePhonetic: { permission: "name", wire: "name_phonetic" },
  webListEnabled: { permission: "weblist", wire: "weblist_enabled" },
  maxClients: { permission: "maxclients", wire: "maxclients" },
  reservedSlots: { permission: "reserved_slots", wire: "reserved_slots" },
  welcomeMessage: { permission: "welcomemessage", wire: "welcomemessage" },
  defaultServerGroup: { permission: "default_servergroup", wire: "default_server_group" },
  defaultChannelGroup: { permission: "default_channelgroup", wire: "default_channel_group" },
  defaultChannelAdminGroup: { permission: "default_channeladmingroup", wire: "default_channel_admin_group" },
  hostButtonGfxUrl: { permission: "hostbutton", wire: "hostbutton_gfx_url" },
  hostButtonUrl: { permission: "hostbutton", wire: "hostbutton_url" },
  hostButtonTooltip: { permission: "hostbutton", wire: "hostbutton_tooltip" },
  hostMessage: { permission: "hostmessage", wire: "hostmessage" },
  hostMessageMode: { permission: "hostmessage", wire: "hostmessage_mode" },
  legacyDownloadBandwidth: { permission: "ft_settings", wire: "max_download_total_bandwidth" },
  legacyUploadBandwidth: { permission: "ft_settings", wire: "max_upload_total_bandwidth" },
  uploadQuotaMiB: { permission: "ft_quotas", wire: "upload_quota" },
  downloadQuotaMiB: { permission: "ft_quotas", wire: "download_quota" },
  minClientsInChannelBeforeForcedSilence: { permission: "channel_forced_silence", wire: "min_clients_in_channel_before_forced_silence" },
  neededIdentitySecurityLevel: { permission: "needed_identity_security_level", wire: "needed_identity_security_level" },
  codecEncryptionMode: { permission: "codec_encryption_mode", wire: "codec_encryption_mode" },
  logClient: { permission: "log_settings", wire: "log_client" },
  logQuery: { permission: "log_settings", wire: "log_query" },
  logChannel: { permission: "log_settings", wire: "log_channel" },
  logPermissions: { permission: "log_settings", wire: "log_permissions" },
  logServer: { permission: "log_settings", wire: "log_server" },
  logFiletransfer: { permission: "log_settings", wire: "log_filetransfer" },
  antiFloodPointsTickReduce: { permission: "antiflood", wire: "antiflood_points_tick_reduce" },
  antiFloodPointsNeededCommandBlock: { permission: "antiflood", wire: "antiflood_points_needed_command_block" },
  antiFloodPointsNeededIpBlock: { permission: "antiflood", wire: "antiflood_points_needed_ip_block" },
  prioritySpeakerDimmModificator: {
    permission: "priority_speaker_dimm_modificator", wire: "priority_speaker_dimm_modificator",
  },
  channelTempDeleteDelayDefault: {
    permission: "channel_temp_delete_delay_default", wire: "channel_temp_delete_delay_default",
  },
  hostBannerUrl: { permission: "hostbanner", wire: "hostbanner_url" },
  hostBannerGfxUrl: { permission: "hostbanner", wire: "hostbanner_gfx_url" },
  hostBannerGfxInterval: { permission: "hostbanner", wire: "hostbanner_gfx_interval" },
  hostBannerMode: { permission: "hostbanner", wire: "hostbanner_mode" },
} as const;

type Field = keyof typeof fields;
type EditableField = Field | "password";
type SettingsSnapshot = ServerSettingsValues & { passwordRequired?: boolean; passwordRevision?: number };
type PasswordChange = { value: string; expectedRequired: boolean; revision: number };
type ServerSettingsFailure = {
  error: "denied" | "unavailable";
  code?: number;
  message?: string;
  failedProperties?: string[];
};
const permissionFor = (field: EditableField) => "b_virtualserver_modify_" + (field === "password" ? field : fields[field].permission);
const fieldNames = Object.keys(fields) as Field[];
const groupKinds: Partial<Record<Field, keyof ServerDefaultGroups>> = {
  defaultServerGroup: "server",
  defaultChannelGroup: "channel",
  defaultChannelAdminGroup: "channel",
};
const modifyingServers = new Set<string>();

export class ServerSettingsCatalogueUnavailable extends Error {
  constructor() {
    super("TeamSpeak default group catalogue is unavailable");
    this.name = "ServerSettingsCatalogueUnavailable";
  }
}

export function acquireServerSettingsMutation(endpoint: string): (() => void) | undefined {
  if (modifyingServers.has(endpoint)) return undefined;
  modifyingServers.add(endpoint);
  return () => { modifyingServers.delete(endpoint); };
}

function serverErrorFailure(error: ServerError, failedProperties?: string[]): ServerSettingsFailure {
  const code = Number(error.id);
  const message = error.serverMessage.trim();
  return {
    error: error.id === "2568" ? "denied" : "unavailable",
    ...(Number.isFinite(code) ? { code } : {}),
    ...(message ? { message } : {}),
    ...(failedProperties?.length ? { failedProperties } : {}),
  };
}

async function allowedFields(client: Client, requested: EditableField[]): Promise<Set<EditableField>> {
  const args = [...new Set(requested.map(permissionFor))].map(name => "permsid=" + name).join("|");
  try {
    const rows = await client.execCommandWithResponse("permget " + args, 3500);
    const permissions = new Set(rows.filter(row => row.permvalue === "1").map(row => row.permsid));
    return new Set(requested.filter(field => permissions.has(permissionFor(field))));
  } catch (error) {
    if (error instanceof ServerError && error.id === "2568") return new Set();
    throw error;
  }
}

async function readDefaultGroups(client: Client, keys: Field[]): Promise<ServerDefaultGroups> {
  const kinds = [...new Set(keys.flatMap(key => groupKinds[key] ?? []))];
  const entries = await Promise.all(kinds.map(async kind =>
    [kind, await readDefaultGroupOptions(client, kind, true)] as const));
  if (entries.some(([, options]) => options === undefined)) throw new ServerSettingsCatalogueUnavailable();
  return Object.fromEntries(entries.filter(([, options]) => options?.length));
}

export async function readEditableServerSettings(client: Client, current: SettingsSnapshot) {
  try {
    const allowed = await allowedFields(client, [...fieldNames, "password"]);
    const keys = fieldNames.filter(key => allowed.has(key) && current[key] !== undefined && (key !== "name" || current.name));
    const defaultGroups = await readDefaultGroups(client, keys);
    const currentFields: ServerSettingsValues = Object.fromEntries(keys.filter(key => {
      const kind = groupKinds[key];
      return !kind || Boolean(defaultGroups[kind]);
    }).map(key => [key, current[key]]));
    return {
      fields: currentFields,
      ...(Object.keys(defaultGroups).length ? { defaultGroups } : {}),
      ...(allowed.has("password") && current.passwordRequired !== undefined && current.passwordRevision !== undefined
        ? { password: { required: current.passwordRequired, revision: current.passwordRevision } } : {}),
    };
  } catch (error) {
    if (error instanceof ServerError) return serverErrorFailure(error);
    throw error;
  }
}

function validValue(field: Field, value: unknown): value is string | number | boolean {
  if (field === "webListEnabled") return typeof value === "boolean";
  if (field === "maxClients" || field === "reservedSlots") {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0x7fff_ffff;
  }
  if (field === "hostMessageMode") return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3;
  if (field === "legacyDownloadBandwidth" || field === "legacyUploadBandwidth" ||
      field === "uploadQuotaMiB" || field === "downloadQuotaMiB") {
    return typeof value === "number" && Number.isInteger(value) && value >= -1 && value <= 0x7fff_ffff;
  }
  if (field === "codecEncryptionMode") return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2;
  if (field === "neededIdentitySecurityLevel") return typeof value === "number" && Number.isInteger(value) && value >= 8 && value <= 255;
  if (field === "minClientsInChannelBeforeForcedSilence") return typeof value === "number" && Number.isInteger(value) && value >= 0;
  if (field === "antiFloodPointsTickReduce" || field === "antiFloodPointsNeededCommandBlock" ||
      field === "antiFloodPointsNeededIpBlock") return typeof value === "number" && Number.isInteger(value) && value >= 1;
  if (field === "prioritySpeakerDimmModificator") {
    return typeof value === "number" && Number.isInteger(value) && value >= -100 && value <= 0x7fff_ffff;
  }
  if (field === "channelTempDeleteDelayDefault") {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0x7fff_ffff;
  }
  if (field === "hostBannerGfxInterval") return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0x7fff_ffff;
  if (field === "hostBannerMode") return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2;
  if (field.startsWith("log")) return typeof value === "boolean";
  if (typeof value !== "string") return false;
  if (groupKinds[field]) return /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= 0xffff_ffff_ffff_ffffn;
  if (field === "welcomeMessage") {
    return value.length <= 1024 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
  }
  const limit = field === "name" || field === "namePhonetic" ? 64
    : field === "hostBannerUrl" || field === "hostBannerGfxUrl" ? 512
    : field === "hostButtonTooltip" ? 50 : field === "hostMessage" ? 200 : 512;
  return value.length <= limit && (field !== "name" || Boolean(value.trim())) &&
    !/[\u0000-\u001f\u007f]/.test(value);
}

function isValues(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validPasswordChange(value: unknown): value is PasswordChange {
  return isValues(value) && typeof value.value === "string"
    && !/[\u0000-\u001f\u007f]/.test(value.value) && typeof value.expectedRequired === "boolean"
    && typeof value.revision === "number" && Number.isSafeInteger(value.revision) && value.revision >= 0;
}

export async function writeServerSettings(
  client: Client, changes: unknown, expected: unknown, readCurrent: () => Promise<SettingsSnapshot | undefined>,
  active: () => boolean, passwordChange?: unknown,
): Promise<{
  fields?: ServerSettingsValues;
  error?: string;
  code?: number;
  message?: string;
  failedProperties?: string[];
  outcomeUnknown?: boolean;
}> {
  if (!isValues(changes) || !isValues(expected)) return { error: "invalid" };
  if (passwordChange !== undefined && !validPasswordChange(passwordChange)) return { error: "invalid" };
  const names = Object.keys(changes) as Field[];
  if ((!names.length && passwordChange === undefined) || names.some(field => !Object.hasOwn(fields, field) || !Object.hasOwn(expected, field) ||
      !validValue(field, changes[field]) || !validValue(field, expected[field]))) return { error: "invalid" };
  const requested: EditableField[] = passwordChange ? [...names, "password"] : names;
  let allowed: Set<EditableField>;
  try {
    allowed = await allowedFields(client, requested);
  } catch (error) {
    if (error instanceof ServerError) return serverErrorFailure(error);
    throw error;
  }
  if (allowed.size !== requested.length) return { error: "denied" };
  if (!active()) return { error: "unavailable" };
  const changedGroups = names.filter(key => groupKinds[key] && changes[key] !== expected[key]);
  if (changedGroups.length) {
    let defaultGroups: ServerDefaultGroups;
    try {
      defaultGroups = await readDefaultGroups(client, changedGroups);
    } catch (error) {
      if (error instanceof ServerError) return serverErrorFailure(error);
      throw error;
    }
    for (const key of changedGroups) {
      const options = defaultGroups[groupKinds[key]!];
      if (!options) return { error: "unavailable" };
      if (!options.some(group => group.id === changes[key])) return { error: "changed" };
    }
  }
  if (!active()) return { error: "unavailable" };
  let observed: SettingsSnapshot | undefined;
  try {
    observed = await readCurrent();
  } catch (error) {
    if (error instanceof ServerError) return serverErrorFailure(error);
    throw error;
  }
  if (!active() || !observed || names.some(key => observed[key] === undefined)) return { error: "unavailable" };
  if (names.some(key => observed[key] !== expected[key])) return { error: "changed" };
  if (passwordChange) {
    if (observed.passwordRequired === undefined || observed.passwordRevision === undefined) return { error: "unavailable" };
    if (observed.passwordRequired !== passwordChange.expectedRequired || observed.passwordRevision !== passwordChange.revision) {
      return { error: "changed" };
    }
  }
  const values = Object.fromEntries(names.filter(key => observed[key] !== changes[key]).map(key => [key, changes[key]]));
  const args = Object.fromEntries(Object.entries(values).map(([key, value]) => {
    const field = key as Field;
    if (field === "legacyDownloadBandwidth" || field === "legacyUploadBandwidth") {
      return ["virtualserver_" + fields[field].wire, String(Number(value) < 0 ? -1 : Number(value) * 1024)];
    }
    if (field === "uploadQuotaMiB" || field === "downloadQuotaMiB") {
      return ["virtualserver_" + fields[field].wire, String(Number(value) < 0 ? -1 : Number(value) * 1024 * 1024)];
    }
    return ["virtualserver_" + fields[field].wire, typeof value === "boolean" ? (value ? "1" : "0") : String(value)];
  }));
  if (passwordChange && (passwordChange.value || observed.passwordRequired)) args.virtualserver_password = passwordChange.value;
  if (!Object.keys(args).length) return { fields: {} };
  try {
    await client.execCommand(buildCommand("serveredit", args), 5000);
    return { fields: values };
  } catch (error) {
    if (error instanceof ServerError) {
      return serverErrorFailure(error, names);
    }
    return { error: "unavailable", outcomeUnknown: true };
  }
}
