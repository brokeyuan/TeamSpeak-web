export const CHANNEL_CODEC_OPTIONS = Object.freeze([
  Object.freeze({ id: 0, name: "Speex Narrowband", legacy: true }),
  Object.freeze({ id: 1, name: "Speex Wideband", legacy: true }),
  Object.freeze({ id: 2, name: "Speex Ultra-Wideband", legacy: true }),
  Object.freeze({ id: 3, name: "Celt Mono", legacy: true }),
  Object.freeze({ id: 4, name: "Opus Voice", legacy: false }),
  Object.freeze({ id: 5, name: "Opus Music", legacy: false }),
]);

export const CHANNEL_TYPE_OPTIONS = Object.freeze([
  Object.freeze({ id: "permanent", name: "Permanent" }),
  Object.freeze({ id: "semiPermanent", name: "Semi Permanent" }),
  Object.freeze({ id: "temporary", name: "Temporary" }),
]);

const OPUS_VOICE_BITRATES = Object.freeze([
  4096, 8192, 12288, 16384, 20480, 24576,
  28672, 32768, 36864, 40960, 45056,
]);
const OPUS_MUSIC_BITRATES = Object.freeze([
  7200, 14400, 21600, 28800, 36000, 43200,
  50400, 57600, 64800, 72000, 79200,
]);

export const CHANNEL_EDIT_FIELDS = Object.freeze([
  "name",
  "namePhonetic",
  "topic",
  "description",
  "password",
  "bannerGfxUrl",
  "bannerMode",
  "iconId",
  "codec",
  "codecQuality",
  "codecIsUnencrypted",
  "neededTalkPower",
  "permanent",
  "semiPermanent",
  "isDefault",
  "deleteDelay",
  "maxClients",
  "maxClientsUnlimited",
  "maxFamilyClients",
  "maxFamilyClientsUnlimited",
  "maxFamilyClientsInherited",
  "storageQuota",
]);

function finiteInteger(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isSafeInteger(numeric) ? numeric : fallback;
}

function text(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function editingRecord(permissions = {}) {
  const channel = permissions?.channel && typeof permissions.channel === "object"
    ? permissions.channel
    : permissions;
  return channel?.editing ?? channel?.edit ?? permissions?.editing ?? permissions?.edit ?? {};
}

export function channelEditingCapabilities(permissions = {}) {
  const editing = editingRecord(permissions);
  return {
    available: editing?.available === true,
    fields: Array.isArray(editing?.fields)
      ? editing.fields.filter(field => CHANNEL_EDIT_FIELDS.includes(field))
      : [],
    codecs: Array.isArray(editing?.codecs)
      ? editing.codecs.map(Number).filter(codec => Number.isInteger(codec) && codec >= 0 && codec <= 5)
      : [],
    types: Array.isArray(editing?.types)
      ? editing.types.filter(type => CHANNEL_TYPE_OPTIONS.some(option => option.id === type))
      : [],
    maxCodecQuality: Number.isInteger(editing?.maxCodecQuality)
      ? Math.max(0, Math.min(10, editing.maxCodecQuality))
      : 10,
    fileTransfer: editing?.fileTransfer === true,
    codecEncryptionMode: Number.isInteger(editing?.codecEncryptionMode)
      ? editing.codecEncryptionMode
      : null,
  };
}

export function canEditChannel(permissions = {}) {
  return channelEditingCapabilities(permissions).available;
}

export function canEditChannelField(permissions = {}, field) {
  return canEditChannel(permissions) && channelEditingCapabilities(permissions).fields.includes(field);
}

export function channelType(channel = {}) {
  if (channel.permanent === true) return "permanent";
  if (channel.semiPermanent === true) return "semiPermanent";
  return "temporary";
}

export function qualityStep(value) {
  const quality = finiteInteger(value, 0);
  return quality <= 0 ? 1 : Math.max(1, Math.min(5, Math.ceil(quality / 2)));
}

export function qualityFromStep(value) {
  return Math.max(1, Math.min(5, finiteInteger(value, 1))) * 2;
}

export function channelCodecBitrate(codecId, quality) {
  if ((codecId !== 4 && codecId !== 5) || !Number.isInteger(quality) || quality < 0 || quality > 10) {
    return 0;
  }
  const bitrates = codecId === 4 ? OPUS_VOICE_BITRATES : OPUS_MUSIC_BITRATES;
  const packetBytes = bitrates[quality] / 50 / 8;
  return 50 * Math.ceil(packetBytes) * 8;
}

export function channelCodecBandwidth(codecId, quality) {
  const bytesPerSecond = (channelCodecBitrate(codecId, quality) + 18000) / 8;
  return (bytesPerSecond / 1024).toFixed(2) + " KiB";
}

export function createChannelEditDraft(channel = {}) {
  const maxClients = finiteInteger(channel.maxClients, -1);
  const maxFamilyClients = finiteInteger(channel.maxFamilyClients, -1);
  return {
    name: text(channel.name),
    namePhonetic: text(channel.namePhonetic),
    topic: text(channel.topic),
    description: text(channel.description),
    password: "",
    passwordProtected: channel.passwordProtected === true,
    bannerGfxUrl: text(channel.bannerGfxUrl),
    bannerMode: Math.max(0, Math.min(2, finiteInteger(channel.bannerMode, 0))),
    iconId: Number(channel.iconId ?? 0) >>> 0,
    codec: finiteInteger(channel.codec, 4),
    originalCodec: finiteInteger(channel.codec, 4),
    codecQuality: finiteInteger(channel.codecQuality, 0),
    codecQualityStep: qualityStep(channel.codecQuality),
    codecQualityTouched: false,
    originalCodecQuality: finiteInteger(channel.codecQuality, 0),
    codecIsUnencrypted: channel.codecIsUnencrypted === true,
    neededJoinPower: finiteInteger(channel.neededJoinPower, 0),
    neededTalkPower: finiteInteger(channel.neededTalkPower, 0),
    channelType: channelType(channel),
    originalChannelType: channelType(channel),
    isDefault: channel.isDefault === true,
    deleteDelay: Math.max(0, finiteInteger(channel.deleteDelay, 0)),
    maxClients: maxClients > 0 ? maxClients : 0,
    maxClientsUnlimited: channel.maxClientsUnlimited === true || maxClients < 0,
    maxFamilyClients: maxFamilyClients > 0 ? maxFamilyClients : 0,
    maxFamilyClientsUnlimited: channel.maxFamilyClientsUnlimited === true,
    maxFamilyClientsInherited: channel.maxFamilyClientsInherited === true,
    storageQuota: finiteInteger(channel.storageQuota, -1),
  };
}

export function channelCodecOptions(channel = {}, permissions = {}) {
  const capabilities = channelEditingCapabilities(permissions);
  const allowed = new Set(capabilities.codecs);
  return CHANNEL_CODEC_OPTIONS.filter(option => allowed.has(option.id));
}

export function channelTypeOptions(channel = {}, permissions = {}) {
  const capabilities = channelEditingCapabilities(permissions);
  const allowed = new Set(capabilities.types);
  allowed.add(channelType(channel));
  return CHANNEL_TYPE_OPTIONS.filter(option => allowed.has(option.id));
}

export function normalizeChannelEditDraft(
  draft = {},
  permissions = {},
  { passwordTouched = false } = {},
) {
  const capabilities = channelEditingCapabilities(permissions);
  if (!capabilities.available) throw new Error("Channel editing is unavailable");
  const allowed = new Set(capabilities.fields);
  const normalized = {};
  const include = field => allowed.has(field);

  if (include("name")) {
    const name = text(draft.name).trim();
    if (!name || Array.from(name).length > 40) {
      throw new Error("Channel names must contain 1 to 40 characters");
    }
    normalized.name = name;
  }
  if (include("namePhonetic")) normalized.namePhonetic = text(draft.namePhonetic);
  if (include("topic")) normalized.topic = text(draft.topic);
  if (include("description")) normalized.description = text(draft.description);
  if (include("password") && passwordTouched) normalized.password = text(draft.password);
  if (include("bannerGfxUrl")) normalized.bannerGfxUrl = text(draft.bannerGfxUrl);
  if (include("bannerMode")) {
    const mode = finiteInteger(draft.bannerMode, -1);
    if (mode < 0 || mode > 2) throw new Error("Channel banner mode is invalid");
    normalized.bannerMode = mode;
  }
  if (include("iconId")) {
    const iconId = finiteInteger(draft.iconId, -1);
    if (iconId < 0 || iconId > 0xffffffff) {
      throw new Error("The selected channel icon is invalid");
    }
    normalized.iconId = iconId >>> 0;
  }
  if (include("codec")) {
    const codec = finiteInteger(draft.codec, -1);
    if (!channelCodecOptions({ codec: draft.originalCodec }, permissions)
      .some(option => option.id === codec)) {
      throw new Error("The selected channel codec is unavailable");
    }
    normalized.codec = codec;
    if (
      include("codecIsUnencrypted") &&
      capabilities.codecEncryptionMode === 0
    ) {
      normalized.codecIsUnencrypted = draft.codecIsUnencrypted === true;
    }
  }
  if (include("codecQuality")) {
    const original = finiteInteger(draft.originalCodecQuality, 0);
    const requested = draft.codecQualityTouched === true
      ? qualityFromStep(draft.codecQualityStep)
      : finiteInteger(draft.codecQuality, original);
    normalized.codecQuality = requested === original
      ? original
      : Math.min(requested, capabilities.maxCodecQuality);
  }
  if (include("neededTalkPower")) {
    normalized.neededTalkPower = Math.max(-100, finiteInteger(draft.neededTalkPower, 0));
  }

  const type = CHANNEL_TYPE_OPTIONS.some(option => option.id === draft.channelType)
    ? draft.channelType
    : "temporary";
  const originalType = draft.originalChannelType ?? "temporary";
  if (!channelTypeOptions({
    permanent: originalType === "permanent",
    semiPermanent: originalType === "semiPermanent",
  }, permissions).some(option => option.id === type)) {
    throw new Error("The selected channel type is unavailable");
  }
  if (include("permanent")) normalized.permanent = type === "permanent";
  if (include("semiPermanent")) normalized.semiPermanent = type === "semiPermanent";
  if (include("isDefault")) normalized.isDefault = normalized.permanent === true && draft.isDefault === true;
  if (
    normalized.isDefault === true &&
    include("password") &&
    (passwordTouched || draft.passwordProtected === true)
  ) {
    normalized.password = "";
  }
  if (include("deleteDelay")) {
    normalized.deleteDelay = type === "temporary"
      ? Math.max(0, finiteInteger(draft.deleteDelay, 0))
      : 0;
  }
  if (include("maxClientsUnlimited")) {
    normalized.maxClientsUnlimited = draft.maxClientsUnlimited === true;
  }
  if (include("maxClients")) {
    normalized.maxClients = draft.maxClientsUnlimited === true
      ? -1
      : Math.max(0, finiteInteger(draft.maxClients, 0));
  }
  if (include("maxFamilyClientsUnlimited")) {
    normalized.maxFamilyClientsUnlimited = draft.maxFamilyClientsUnlimited === true;
  }
  if (include("maxFamilyClientsInherited")) {
    normalized.maxFamilyClientsInherited =
      !normalized.maxFamilyClientsUnlimited && draft.maxFamilyClientsInherited === true;
  }
  if (include("maxFamilyClients")) {
    normalized.maxFamilyClients =
      normalized.maxFamilyClientsUnlimited || normalized.maxFamilyClientsInherited
        ? -1
        : Math.max(0, finiteInteger(draft.maxFamilyClients, 0));
  }
  if (include("storageQuota") && capabilities.fileTransfer) {
    const quota = finiteInteger(draft.storageQuota, -1);
    if (quota < -1 || quota > 0xffffffff) {
      throw new Error("The channel file transfer quota is out of range");
    }
    normalized.storageQuota = quota;
  }
  return normalized;
}
