import { parseChannelSpacer } from "./tree-channel-presentation.js";
import { mytsBadgeEntry } from "./myts-badge-catalog.js";
import { parseMytsToken, verifyMytsToken } from "./myts-token.js";
import {
  CHANNEL_TYPE_OPTIONS,
  canEditChannel,
  channelCodecBandwidth,
  channelCodecOptions,
  channelEditingCapabilities,
  channelTypeOptions,
  createChannelEditDraft,
  normalizeChannelEditDraft,
  qualityFromStep,
} from "./channel-editor-model.js";
import {
  hasPendingTalkPowerRequest,
  pendingTalkPowerTimestamp,
} from "./talk-power-notification-model.js";
import {
  appendClientStatusIcon,
  isClientStatusIcon,
} from "./client-status-icons.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const IMAGE_DATA_URL = /^data:image\/(?:avif|gif|jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i;
export const TOOLTIP_SHOW_DELAY_MS = 350;
export const TOOLTIP_DISTANCE_PX = 5;
export const TOOLTIP_TRANSITION_MS = 150;

const COPY = {
  en: {
    channelInfo: "Channel info",
    clientInfo: "Client info",
    channelFallback: "Channel",
    clientFallback: "Unknown user",
    description: "Description",
    topic: "Topic",
    name: "Name",
    information: "Information",
    details: "Details",
    user: "User",
    users: "Users",
    capacity: "Capacity",
    userLimits: "User limits",
    maximumUsers: "Maximum users",
    maximumFamilyUsers: "Maximum users in channel family",
    audio: "Audio",
    quality: "Quality",
    codec: "Codec",
    security: "Security",
    encrypted: "Encrypted",
    notEncrypted: "Not encrypted",
    type: "Type",
    flags: "Flags",
    permanent: "Permanent",
    semiPermanent: "Semi Permanent",
    temporary: "Temporary",
    spacer: "Spacer",
    none: "None",
    default: "Default",
    passwordProtected: "Password",
    moderated: "Moderated",
    unlimited: "Unlimited",
    inherited: "Inherited",
    noDescription: "No description",
    noTopic: "No topic",
    channelId: "Channel ID: {id}",
    parentChannel: "Parent channel",
    order: "Order",
    icon: "Icon",
    neededTalkPower: "Needed Talk Power",
    status: "Status",
    groups: "Groups",
    badges: "Badges",
    inheritedFrom: "inherited from {channel}",
    channelGroup: "Channel group",
    serverGroups: "Server groups",
    noGroups: "This user is not in any groups.",
    clientId: "Client ID",
    uniqueId: "Unique ID",
    platform: "Platform",
    version: "Version",
    connection: "Connection",
    channel: "Channel",
    talking: "Talking",
    talkPower: "Talk power",
    talker: "Talk power granted",
    inputMuted: "Microphone muted",
    outputMuted: "Speakers/Headphones muted",
    away: "Away",
    channelDescriptionDenied: "You don't have permission to view this channel's description.",
    clientDescriptionDenied: "You don't have permission to view this client's description.",
    topicDenied: "You don't have permission to view this channel's topic.",
    groupsDenied: "You don't have permission to view this client's groups.",
    channelDetailsLabel: "Channel details",
    clientDetailsLabel: "Client details",
    channelIconLabel: "Channel icon {id}",
    clientIconLabel: "Client icon {id}",
    personFallback: "Unknown",
    edit: "Edit",
    save: "Save",
    cancel: "Cancel",
    saving: "Saving…",
    editFailed: "Unable to save this change.",
    editField: "Edit {field}",
    required: "This field cannot be empty.",
    subchannels: "Subchannels", manageGroups: "Manage Groups", connected: "Connected", firstConnection: "First Connection",
    location: "Location", totalConnections: "Total Connections", justNow: "a few seconds ago",
    contactAccount: "This user needs a myTeamSpeak account to receive contact requests.",
  },
  zh: {
    channelInfo: "频道信息",
    clientInfo: "成员信息",
    channelFallback: "频道",
    clientFallback: "未知成员",
    description: "描述",
    topic: "主题",
    name: "名称",
    information: "信息",
    details: "详细资料",
    user: "用户",
    users: "用户",
    capacity: "容量",
    userLimits: "人数限制",
    maximumUsers: "最大人数",
    maximumFamilyUsers: "频道家族最大人数",
    audio: "音频",
    quality: "音质",
    codec: "编解码器",
    security: "安全",
    encrypted: "已加密",
    notEncrypted: "未加密",
    type: "类型",
    flags: "国旗",
    permanent: "永久",
    semiPermanent: "半永久",
    temporary: "临时",
    spacer: "间隔",
    none: "无",
    default: "默认",
    passwordProtected: "密码",
    moderated: "受控",
    unlimited: "无限制",
    inherited: "继承",
    noDescription: "暂无描述",
    noTopic: "暂无主题",
    channelId: "频道 ID：{id}",
    parentChannel: "父频道",
    order: "排序",
    icon: "图标",
    neededTalkPower: "必需发言权限",
    status: "状态",
    groups: "群组",
    badges: "徽章",
    inheritedFrom: "继承自 {channel}",
    channelGroup: "频道组",
    serverGroups: "服务器组",
    noGroups: "此成员不在任何群组中。",
    clientId: "成员 ID",
    uniqueId: "唯一 ID",
    platform: "平台",
    version: "版本",
    connection: "连接",
    channel: "频道",
    talking: "正在说话",
    talkPower: "发言能力值",
    talker: "已获得发言权限",
    inputMuted: "麦克风已静音",
    outputMuted: "扬声器/耳机已静音",
    away: "暂离",
    channelDescriptionDenied: "你没有权限查看此频道的描述。",
    clientDescriptionDenied: "你没有权限查看此成员的描述。",
    topicDenied: "你没有权限查看此频道的主题。",
    groupsDenied: "你没有权限查看此成员的群组。",
    channelDetailsLabel: "频道详情",
    clientDetailsLabel: "成员详情",
    channelIconLabel: "频道图标 {id}",
    clientIconLabel: "成员图标 {id}",
    personFallback: "未知",
    edit: "编辑",
    save: "保存",
    cancel: "取消",
    saving: "正在保存…",
    editFailed: "无法保存此更改。",
    editField: "编辑{field}",
    required: "此字段不能为空。",
    subchannels: "子频道", manageGroups: "管理组", connected: "已连接", firstConnection: "首次连接",
    location: "位置", totalConnections: "总连接次数", justNow: "几秒前",
    contactAccount: "此用户需要 myTeamSpeak 账户才能接收联系人请求。",
  },
};

const CHANNEL_PERMISSION_ALIASES = {
  description: ["b_channel_view_description", "channel.description"],
  topic: ["b_channel_view_topic", "channel.topic"],
};

const CLIENT_PERMISSION_ALIASES = {
  description: ["b_client_info_view", "client.description"],
  serverGroups: ["b_client_info_view", "client.groups"],
  channelGroupId: ["b_client_info_view", "client.groups"],
};

const CODEC_NAMES = {
  0: "Speex Narrowband",
  1: "Speex Wideband",
  2: "Speex Ultra-Wideband",
  3: "Celt Mono",
  4: "Opus Voice",
  5: "Opus Music",
};

const CHANNEL_EDIT_COMPARE = {
  name: (next, channel) => next === textValue(channel.name),
  namePhonetic: (next, channel) => next === textValue(channel.namePhonetic),
  topic: (next, channel) => next === textValue(channel.topic),
  description: (next, channel) => next === textValue(channel.description),
  password: () => false,
  bannerGfxUrl: (next, channel) => next === textValue(channel.bannerGfxUrl),
  bannerMode: (next, channel) => Number(next) === Number(channel.bannerMode ?? 0),
  iconId: (next, channel) => Number(next) === (Number(channel.iconId ?? 0) >>> 0),
  codec: (next, channel) => Number(next) === Number(channel.codec),
  codecQuality: (next, channel) => Number(next) === Number(channel.codecQuality),
  codecIsUnencrypted: (next, channel) => Boolean(next) === (channel.codecIsUnencrypted === true),
  neededTalkPower: (next, channel) => Number(next) === Number(channel.neededTalkPower ?? 0),
  neededJoinPower: (next, channel) => Number(next) === Number(channel.neededJoinPower ?? 0),
  permanent: (next, channel) => Boolean(next) === (channel.permanent === true),
  semiPermanent: (next, channel) => Boolean(next) === (channel.semiPermanent === true),
  isDefault: (next, channel) => Boolean(next) === (channel.isDefault === true),
  deleteDelay: (next, channel) => Number(next) === Number(channel.deleteDelay ?? 0),
  maxClients: (next, channel) => Number(next) === Number(channel.maxClients ?? -1),
  maxClientsUnlimited: (next, channel) =>
    Boolean(next) === (channel.maxClientsUnlimited === true || Number(channel.maxClients) < 0),
  maxFamilyClients: (next, channel) => Number(next) === Number(channel.maxFamilyClients ?? -1),
  maxFamilyClientsUnlimited: (next, channel) => Boolean(next) === (channel.maxFamilyClientsUnlimited === true),
  maxFamilyClientsInherited: (next, channel) => Boolean(next) === (channel.maxFamilyClientsInherited === true),
  storageQuota: (next, channel) => Number(next) === Number(channel.storageQuota ?? -1),
};

const NATIVE_COPY = {
  en: {
    "channel.edit.title": "Channel Settings",
    "channel.edit.tooltip": "Edit Channel Settings",
    "channel.edit.name.placeholder": "Your Channel Name",
    "channel.edit.name.phonetic.placeholder": "Your Channel Phonetic Name",
    "channel.edit.password.placeholder": "Your Channel Password",
    "channel.edit.password.information": "Set a channel password to keep random users from joining.",
    "channel.banner.placeholder": "Your Banner Image URL",
    "channel.banner.information":
      "Set an individual banner to customize the look and feel of this channel. Choose from a set of possible banner adjustments below:",
    "channel.edit.audio.codec.title": "Audio Codec",
    "channel.edit.audio.codec.opus_voice.information": "Best for voice chat.",
    "channel.edit.audio.codec.opus_music.information": "Best for music playback.",
    "channel.edit.audio.codec.legacy.information": "This codec is deprecated.",
    "channel.edit.audio.codec.bandwidth": "Bandwidth: {bandwidth}/s",
    "channel.edit.audio.encrypt.title": "Encrypt Voice Chat",
    "channel.edit.audio.quality.title": "Audio Quality",
    "channel.edit.moderation.join_power.title": "Needed Join Power",
    "channel.edit.moderation.join_power.information":
      "Permission users must have to join this channel.",
    "channel.edit.moderation.talk_power.title": "Needed Talk Power",
    "channel.edit.moderation.talk_power.information":
      "Permission users need before speaking in this channel.",
    "channel.edit.default_channel.title": "Use as default channel",
    "channel.edit.default_channel.information":
      "Make this the default channel for every user on your TeamSpeak Server.",
    "channel.edit.delete_delay.title": "Delete Delay when Channel is Empty",
    "channel.edit.delete_delay.information":
      "Specify the time in seconds until the channel is kept before deleting it.",
    "channel.edit.max_users.unlimited": "Allow unlimited Users",
    "channel.edit.max_users.information": "Limit the total number of users inside this channel.",
    "channel.edit.max_users.family.unlimited": "Allow Unlimited Users in Channel Family",
    "channel.edit.max_users.family.inherit": "Inherit User Limit to Channel Family",
    "channel.edit.max_users.family.title": "Maximum Users in Channel Family",
    "channel.edit.max_users.family.information":
      "Limit the total number of users inside this channel and all of its sub channels.",
    "channel.edit.quota.storage.information":
      "How much disk space files in this channel may consume on the server.",
    "server.edit.name.phonetic": "Phonetic Name",
    "server.edit.name.phonetic.info": "The phonetic name is used by screen readers and voice navigation.",
    "server.edit.max_users": "Maximum Users",
    "server.edit.max_users.title": "Maximum Users",
    "server.edit.filetransfer.quota.storage": "Storage Quota",
    "server.edit.host_banner.adjust.disabled": "Disabled",
    "server.edit.host_banner.adjust.stretch": "Stretch",
    "server.edit.host_banner.adjust.keep_ratio": "Keep Ratio",
    "channel.type.permanent.information": "This channel remains available until it is deleted.",
    "channel.type.semi.information": "This channel remains available while it is in use.",
    "channel.type.temporary.information": "This channel is removed after it becomes empty.",
    "channel.type.semi": "Semi Permanent",
    "channel.type.spacer": "Spacer",
    "channel.type.temporary": "Temporary",
    "universal.cancel": "Cancel",
    "universal.default": "Default",
    "universal.general": "General",
    "universal.hide_advanced": "Hide Advanced",
    "universal.image_url": "Image URL",
    "universal.moderation": "Moderation",
    "universal.name": "Name",
    "universal.password": "Password",
    "universal.away": "Away",
    "universal.permanent": "Permanent",
    "universal.quality.excellent": "Excellent",
    "universal.quality.high": "High",
    "universal.quality.good": "Good",
    "universal.quality.medium": "Medium",
    "universal.quality.low": "Low",
    "universal.show.advanced": "Show Advanced",
    "universal.status": "Status",
    "universal.type": "Type",
    "client.status.talk_power.requested": "Requested Talk Power",
    "client.status.talk_power.granted": "Given Talk Power",
    "client.info.priority_speaker.title": "Priority Speaker",
    "client.info.priority_speaker.information":
      "This user has priority. When this user speaks, the volume of other clients will be reduced.",
    "client.info.channel_commander.title": "Channel Commander",
    "client.status.output_disabled": "Speakers/Headphones Disabled",
    "client.status.output_muted": "Speakers/Headphones Muted",
    "client.status.input_disabled": "Microphone Disabled",
    "settings.notifications.self.capture.deactivated": "Microphone muted",
    "client.status.local_muted": "Local Muted",
    "filetransfer.title": "File Transfer",
    "settings.save_options": "Save Options",
    "universal.groups": "Groups",
    "universal.channel_groups": "Channel Group",
    "universal.no_description": "No description",
    "universal.connected": "Connected",
    "universal.unknown": "Unknown",
    "universal.download": "Download",
    "client.info.location": "Location",
    "client.info.total_connections.with_count": "Total Connections: {count}",
    "client.unique_identifier.short.with_id": "UID: {id}",
    "server.client_list.copy.connection.first.with_date": "First Connection: {date}",
    "client.info.advanced_tooltip": "Client ID: {clientId}\nDatabase ID: {databaseId}",
    "client.info.groups.empty": "This user is not in any groups.",
    "client.info.badges.title": "Badge Showcase",
    "chat.error.need_myts_account_for_contact_request":
      "This user needs a myTeamSpeak account to receive contact requests.",
    "chat.error.need_account_for_contact_request":
      "This user needs a chat account to receive contact requests.",
    "filetransfer.quota.title": "File Transfer Info",
    "filetransfer.quota.monthly": "Monthly Quota",
    "filetransfer.quota.space_used": "Space used",
    "filetransfer.quota.loading": "Loading data",
    "filetransfer.upload": "Upload",
  },
  zh: {
    "channel.edit.title": "频道设置",
    "channel.edit.tooltip": "编辑频道设置",
    "channel.edit.name.placeholder": "您的频道名称",
    "channel.edit.name.phonetic.placeholder": "您的频道拼音名称",
    "channel.edit.password.placeholder": "您的频道密码",
    "channel.edit.password.information": "设置频道密码，以防止随机用户加入。",
    "channel.banner.placeholder": "您的频道横幅图片 URL",
    "channel.banner.information": "为频道设置个性化横幅，并从下方选择横幅调整方式。",
    "channel.edit.audio.codec.title": "音频编解码器",
    "channel.edit.audio.codec.opus_voice.information": "最适合语音聊天。",
    "channel.edit.audio.codec.opus_music.information": "最适合音乐播放。",
    "channel.edit.audio.codec.legacy.information": "此编解码器已被弃用。",
    "channel.edit.audio.codec.bandwidth": "带宽：{bandwidth}/s",
    "channel.edit.audio.encrypt.title": "加密语音聊天",
    "channel.edit.audio.quality.title": "音频质量",
    "channel.edit.moderation.join_power.title": "必需加入权限",
    "channel.edit.moderation.join_power.information": "用户必须至少具备此权限才能加入此频道。",
    "channel.edit.moderation.talk_power.title": "必需发言权限",
    "channel.edit.moderation.talk_power.information": "防止一般用户在未先发送请求的情况下在频道中发言。",
    "channel.edit.default_channel.title": "用作默认频道",
    "channel.edit.default_channel.information": "将此频道设为 TeamSpeak 服务器上所有用户的默认频道。",
    "channel.edit.delete_delay.title": "频道为空时的删除延迟",
    "channel.edit.delete_delay.information": "指定在删除频道之前保留频道的时间（以秒为单位）。",
    "channel.edit.max_users.unlimited": "允许用户数量不受限制",
    "channel.edit.max_users.information": "限制此频道内的用户总数。",
    "channel.edit.max_users.family.unlimited": "允许频道系列内的用户数量不受限制",
    "channel.edit.max_users.family.inherit": "将用户限制继承到频道系列",
    "channel.edit.max_users.family.title": "频道系列最大用户数",
    "channel.edit.max_users.family.information": "限制该频道及其所有子频道内的用户总数。",
    "channel.edit.quota.storage.information": "此频道中的文件在服务器上可能占用的磁盘空间。",
    "server.edit.name.phonetic": "拼音名称",
    "server.edit.name.phonetic.info": "拼音名称用于屏幕阅读器和语音导航。",
    "server.edit.max_users": "最大用户数",
    "server.edit.max_users.title": "最大用户数",
    "server.edit.filetransfer.quota.storage": "存储配额",
    "server.edit.host_banner.adjust.disabled": "禁用",
    "server.edit.host_banner.adjust.stretch": "拉伸",
    "server.edit.host_banner.adjust.keep_ratio": "保持比例",
    "channel.type.permanent.information": "此频道将一直保留，直到被删除。",
    "channel.type.semi.information": "此频道在使用期间保留。",
    "channel.type.temporary.information": "此频道在清空后会被删除。",
    "channel.type.semi": "半永久",
    "channel.type.spacer": "间隔",
    "channel.type.temporary": "临时",
    "universal.cancel": "取消",
    "universal.default": "默认",
    "universal.general": "常规",
    "universal.hide_advanced": "隐藏高级",
    "universal.image_url": "图像 URL",
    "universal.moderation": "管理",
    "universal.name": "名称",
    "universal.password": "密码",
    "universal.away": "离开",
    "universal.permanent": "永久",
    "universal.quality.excellent": "极佳",
    "universal.quality.high": "高",
    "universal.quality.good": "良好",
    "universal.quality.medium": "中等",
    "universal.quality.low": "低",
    "universal.show.advanced": "显示高级",
    "universal.status": "状态",
    "universal.type": "类型",
    "client.status.talk_power.requested": "已请求发言权限",
    "client.status.talk_power.granted": "已授予发言权限",
    "client.info.priority_speaker.title": "优先发言人",
    "client.info.priority_speaker.information":
      "此用户具有优先权。当此用户发言时，其他客户端的音量会降低。",
    "client.info.channel_commander.title": "频道指挥官",
    "client.status.output_disabled": "扬声器/耳机已禁用",
    "client.status.output_muted": "扬声器/耳机已静音",
    "client.status.input_disabled": "麦克风已禁用",
    "settings.notifications.self.capture.deactivated": "麦克风已静音",
    "client.status.local_muted": "本地静音",
    "filetransfer.title": "文件传输",
    "settings.save_options": "保存选项",
    "universal.groups": "组",
    "universal.channel_groups": "频道组",
    "universal.no_description": "无描述",
    "universal.connected": "已连接",
    "universal.unknown": "未知",
    "universal.download": "下载",
    "client.info.location": "位置",
    "client.info.total_connections.with_count": "总连接数：{count}",
    "client.unique_identifier.short.with_id": "UID：{id}",
    "server.client_list.copy.connection.first.with_date": "首次连接：{date}",
    "client.info.advanced_tooltip": "客户端 ID：{clientId}\n数据库 ID：{databaseId}",
    "client.info.groups.empty": "此用户不在任何组中。",
    "client.info.badges.title": "徽章展示",
    "chat.error.need_myts_account_for_contact_request": "此用户需要一个 myTeamSpeak 账户才能接收联系请求。",
    "chat.error.need_account_for_contact_request": "此用户需要一个聊天账户才能接收联系请求。",
    "filetransfer.quota.title": "文件传输信息",
    "filetransfer.quota.monthly": "每月配额",
    "filetransfer.quota.space_used": "已用空间",
    "filetransfer.quota.loading": "正在加载数据",
    "filetransfer.upload": "上传",
  },
};

function normalizeLanguage(language) {
  return String(language || "").toLowerCase().startsWith("zh") ? "zh" : "en";
}

function textValue(value) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function clientProperty(client, properties, key) {
  if (properties && Object.prototype.hasOwnProperty.call(properties, key) && properties[key] !== undefined) {
    return properties[key];
  }
  return client?.[key];
}

function translateStatusText(key, variables, { language, translate } = {}) {
  const locale = normalizeLanguage(language);
  const translated = translate?.(key, variables);
  let text = typeof translated === "string" && translated !== key
    ? translated
    : NATIVE_COPY[locale]?.[key] || NATIVE_COPY.en[key] || key;
  for (const [name, replacement] of Object.entries(variables || {})) {
    text = text.replaceAll("{" + name + "}", String(replacement));
  }
  return text;
}

export function formatStatusCalendarTime(timestampSeconds, now = Date.now(), language = "en") {
  const seconds = Number(timestampSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const nowMilliseconds = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  const date = new Date(seconds * 1000);
  const current = new Date(nowMilliseconds);
  if (!Number.isFinite(date.getTime()) || !Number.isFinite(current.getTime())) return "";

  const locale = normalizeLanguage(language) === "zh" ? "zh-CN" : "en";
  const calendarDay = value => Date.UTC(
    value.getFullYear(),
    value.getMonth(),
    value.getDate(),
  ) / 86_400_000;
  const dayDifference = calendarDay(current) - calendarDay(date);
  const time = normalizeLanguage(language) === "zh"
    ? String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0")
    : new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(date);

  if (dayDifference === 0) return (locale === "zh-CN" ? "今天 " : "Today at ") + time;
  if (dayDifference === 1) return (locale === "zh-CN" ? "昨天 " : "Yesterday at ") + time;
  if (dayDifference === -1) return (locale === "zh-CN" ? "明天 " : "Tomorrow at ") + time;
  if (Math.abs(dayDifference) < 7) {
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date);
    return weekday + (locale === "zh-CN" ? " " : " at ") + time;
  }
  const calendarDate = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).format(date);
  return calendarDate + (locale === "zh-CN" ? " " : " at ") + time;
}

function appendTextPart(parts, text) {
  if (!text) return;
  const previous = parts.at(-1);
  if (previous?.type === "text") previous.text += text;
  else parts.push({ type: "text", text });
}

function safeStatusLink(value) {
  const candidate = String(value || "").trim();
  if (!candidate) return "";
  try {
    const url = new URL(/^www\./i.test(candidate) ? "https://" + candidate : candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function appendEmojiAwareText(parts, text) {
  if (!text) return;
  const segmenter = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
  const graphemes = segmenter
    ? Array.from(segmenter.segment(text), item => item.segment)
    : Array.from(text);
  for (const grapheme of graphemes) {
    if (/\p{Extended_Pictographic}/u.test(grapheme)) {
      parts.push({ type: "emoji", text: grapheme, unicode: grapheme });
    } else {
      appendTextPart(parts, grapheme);
    }
  }
}

function appendPlainStatusText(parts, value) {
  const text = String(value ?? "");
  const urlPattern = /(?:https?:\/\/|www\.)[^\s<>"']+/giu;
  let cursor = 0;
  for (const match of text.matchAll(urlPattern)) {
    const start = match.index ?? 0;
    appendEmojiAwareText(parts, text.slice(cursor, start));
    const raw = match[0].replace(/[.,!?;:]+$/u, "");
    const href = safeStatusLink(raw);
    if (href) parts.push({ type: "url", text: raw, href });
    else appendEmojiAwareText(parts, raw);
    cursor = start + raw.length;
  }
  appendEmojiAwareText(parts, text.slice(cursor));
}

function appendStructuredStatusParts(parts, input) {
  if (Array.isArray(input)) {
    for (const part of input) appendStructuredStatusParts(parts, part);
    return;
  }
  if (input && typeof input === "object") {
    if (Array.isArray(input.parts)) {
      appendStructuredStatusParts(parts, input.parts);
      return;
    }
    const type = String(input.type || "text").toLowerCase();
    if (type === "url" || type === "link") {
      const href = safeStatusLink(input.href ?? input.url);
      const label = String(input.text ?? input.label ?? input.href ?? input.url ?? "");
      if (href) parts.push({ type: "url", text: label || href, href });
      else appendEmojiAwareText(parts, label);
      return;
    }
    if (type === "emoji") {
      const unicode = String(input.unicode ?? input.text ?? input.label ?? "").trim();
      if (unicode) parts.push({ type: "emoji", text: unicode, unicode });
      else if (input.shortcode) appendTextPart(parts, ":" + String(input.shortcode) + ":");
      return;
    }
    appendPlainStatusText(parts, input.text ?? input.label ?? "");
    return;
  }
  appendPlainStatusText(parts, input);
}

/**
 * Converts native parsed-text data into a closed, safe token set. Status
 * subtitles can contain plain text, HTTP(S) links and emoji, but never raw
 * HTML or executable URL schemes.
 */
export function parseStatusSubtitle(value) {
  const parts = [];
  appendStructuredStatusParts(parts, value);
  return parts.filter(part => part.text);
}

// Native TS6 gates the "grant talk power" accessory on
// permissionManager.CanExecuteAction(GrantTalkPower). The web bridge only
// exposes this through an explicit resolved action, so no compatibility flag
// may enable the accessory by itself.
function statusPermissionsAllowGrant(permissions) {
  if (!permissions || typeof permissions !== "object" || Array.isArray(permissions)) return false;
  return Array.isArray(permissions.actions) && permissions.actions.includes("grantTalkPower");
}

/**
 * Builds the ordered native TS6 client-status list used by member details.
 * Native properties win over the web client's flat compatibility fields.
 * Every entry carries a stable `kind`/`key`, the native `id`, the TS6
 * translation key, the sprite symbol id, the primary/subtitle text and the
 * accessory-button capability so renderers never re-derive the native rules.
 */
export function clientStatusEntries(client = {}, permissions = {}, options = {}) {
  const record = client && typeof client === "object" ? client : {};
  const properties = record.properties && typeof record.properties === "object" && !Array.isArray(record.properties)
    ? record.properties
    : {};
  let localStatus = {};
  if (typeof options.localStatus === "function") {
    try {
      const candidate = options.localStatus(record);
      if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
        localStatus = candidate;
      }
    } catch {
      // A host-specific status snapshot must not prevent native details from rendering.
    }
  }
  const value = key => {
    if (
      Object.prototype.hasOwnProperty.call(localStatus, key) &&
      typeof localStatus[key] === "boolean"
    ) {
      return localStatus[key];
    }
    if (key === "isMuted" && typeof options.isMuted === "function") {
      try {
        const muted = options.isMuted(record);
        if (typeof muted === "boolean") return muted;
      } catch {
        // A host-specific local preference must not prevent native details from rendering.
      }
    }
    return clientProperty(record, properties, key);
  };
  const canGrant = statusPermissionsAllowGrant(permissions);
  const entries = [];

  const talkRequest = value("talkRequest");
  if (hasPendingTalkPowerRequest(talkRequest)) {
    const timestampValue = pendingTalkPowerTimestamp(talkRequest) ??
      Number(value("talkRequestTime") ?? value("talkRequestTimestamp"));
    const calendarTime = formatStatusCalendarTime(timestampValue, options.now, options.language);
    const reason = value("talkRequestMsg");
    const reasonText = reason ? String(reason) : "";
    const subtitle = calendarTime + (reasonText ? (calendarTime ? ": " : "") + reasonText : "");
    const displayName = translateStatusText("client.status.talk_power.requested", {}, options);
    entries.push({
      id: "talkPower",
      kind: "talkPowerRequest",
      key: "talkPowerRequest",
      translationKey: "client.status.talk_power.requested",
      displayName,
      title: displayName,
      icon: "phonetic_available",
      isSelectable: canGrant,
      subtitle: subtitle || undefined,
      subtitleNoTruncate: true,
      subtitleClasses: [],
      canGrant,
      accessoryButton: canGrant,
      accessoryButtonIcon: canGrant ? "item_accept" : undefined,
      accessoryButtonClass: canGrant ? "ts-talk-power-request-button" : undefined,
      accessoryButtonTooltipKey: canGrant ? "client.status.talk_power.granted" : undefined,
      accessoryButtonTooltip: canGrant
        ? translateStatusText("client.status.talk_power.granted", {}, options)
        : undefined,
    });
  }

  if (value("away")) {
    const awayMessage = value("awayMessage");
    const displayName = translateStatusText("universal.away", {}, options);
    entries.push({
      id: "isAway",
      kind: "away",
      key: "away",
      translationKey: "universal.away",
      displayName,
      title: displayName,
      icon: "away",
      isSelectable: false,
      subtitle: awayMessage ? String(awayMessage) : undefined,
      subtitleNoTruncate: true,
      subtitleClasses: ["ts-away-message-color"],
    });
  }

  if (value("isPrioritySpeaker")) {
    const displayName = translateStatusText("client.info.priority_speaker.title", {}, options);
    entries.push({
      id: "prioritySpeaker",
      kind: "prioritySpeaker",
      key: "prioritySpeaker",
      translationKey: "client.info.priority_speaker.title",
      displayName,
      title: displayName,
      icon: "audio_input",
      isSelectable: false,
      subtitleClasses: [],
    });
  }

  if (value("isChannelCommander")) {
    const displayName = translateStatusText("client.info.channel_commander.title", {}, options);
    entries.push({
      id: "channelCommander",
      kind: "channelCommander",
      key: "channelCommander",
      translationKey: "client.info.channel_commander.title",
      displayName,
      title: displayName,
      icon: "channel_commander",
      isSelectable: false,
      subtitleClasses: [],
    });
  }

  if (!value("outputHardware")) {
    const displayName = translateStatusText("client.status.output_disabled", {}, options);
    entries.push({
      id: "outputMuted",
      kind: "outputDisabled",
      key: "outputDisabled",
      translationKey: "client.status.output_disabled",
      displayName,
      title: displayName,
      icon: "audio_output_muted",
      class: "output-muted hardware-muted",
      isSelectable: false,
      subtitleClasses: [],
    });
  }

  if (value("outputMuted") && !value("isWhispering")) {
    const displayName = translateStatusText("client.status.output_muted", {}, options);
    entries.push({
      id: "outputMuted",
      kind: "outputMuted",
      key: "outputMuted",
      translationKey: "client.status.output_muted",
      displayName,
      title: displayName,
      icon: "audio_output_muted",
      isSelectable: false,
      subtitleClasses: [],
    });
  }

  if (!value("inputHardware")) {
    const displayName = translateStatusText("client.status.input_disabled", {}, options);
    entries.push({
      id: "inputDisabled",
      kind: "inputDisabled",
      key: "inputDisabled",
      translationKey: "client.status.input_disabled",
      displayName,
      title: displayName,
      icon: "audio_input_muted",
      class: "input-muted hardware-muted",
      isSelectable: false,
      subtitleClasses: [],
    });
  }

  if (value("inputMuted")) {
    const displayName = translateStatusText("settings.notifications.self.capture.deactivated", {}, options);
    entries.push({
      id: "inputMuted",
      kind: "inputMuted",
      key: "inputMuted",
      translationKey: "settings.notifications.self.capture.deactivated",
      displayName,
      title: displayName,
      icon: "audio_input_muted",
      isSelectable: false,
      subtitleClasses: [],
    });
  }

  if (value("isMuted")) {
    const displayName = translateStatusText("client.status.local_muted", {}, options);
    entries.push({
      id: "localMuted",
      kind: "localMuted",
      key: "localMuted",
      translationKey: "client.status.local_muted",
      displayName,
      title: displayName,
      icon: "audio_input_muted_local",
      isSelectable: false,
      subtitleClasses: [],
    });
  }

  return entries;
}

export function changedChannelEditFields(channel = {}, normalized = {}) {
  if (!normalized || typeof normalized !== "object" || Array.isArray(normalized)) return {};
  return Object.fromEntries(Object.entries(normalized).filter(([field, value]) => {
    const compare = CHANNEL_EDIT_COMPARE[field];
    return !compare || !compare(value, channel);
  }));
}

const TRANSFER_UNITS = ["Bytes", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB", "ZiB", "YiB"];

/** Byte counts formatted like the original client ("432 Bytes", "1.21 KiB"). */
export function formatTransferBytes(raw) {
  const bytes = Number(raw);
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes === 0) return "0 Bytes";
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), TRANSFER_UNITS.length - 1);
  return parseFloat((bytes / 1024 ** unit).toFixed(2)) + " " + TRANSFER_UNITS[unit];
}

function shiftMonths(date, count) {
  const target = new Date(date.getFullYear(), date.getMonth() + count, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(
    target.getFullYear(),
    target.getMonth(),
    Math.min(date.getDate(), lastDay),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  );
}

const MONTH_DAYS = 146_097 / 4_800;

/**
 * Relative time the way the original renders member durations (moment `fromNow()`
 * with floor rounding). The original keeps these strings English whatever the UI
 * language is, so the web mirrors that instead of localising them.
 */
export function formatRelativeTimeAgo(timestampSeconds, now = Date.now()) {
  const seconds = Number(timestampSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const from = new Date(seconds * 1000);
  const to = new Date(Number(now));
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) return "";
  // moment splits the difference into whole calendar months plus a millisecond remainder.
  let months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
  let anchor = shiftMonths(from, months);
  if (anchor > to) {
    months -= 1;
    anchor = shiftMonths(from, months);
  }
  const remainder = to.getTime() - anchor.getTime();
  const monthDays = Math.round(months * MONTH_DAYS);
  const asMonths = months + remainder / 86_400_000 / MONTH_DAYS;
  const floor = Math.floor;
  const s = floor(monthDays * 86_400 + remainder / 1000);
  const m = floor(monthDays * 1_440 + remainder / 60_000);
  const h = floor(monthDays * 24 + remainder / 3_600_000);
  const d = floor(monthDays + remainder / 86_400_000);
  const bigM = floor(asMonths);
  const y = floor(asMonths / 12);
  const [unit, count] = (s <= 44 && ["s", s]) ||
    (s === 45 && ["m", 1]) ||
    (m <= 44 && ["m", m]) ||
    (m === 45 && ["h", 1]) ||
    (h <= 21 && ["h", h]) ||
    (h === 22 && ["d", 1]) ||
    (d <= 25 && ["d", d]) ||
    (d === 26 && ["M", 1]) ||
    (bigM <= 10 && ["M", bigM]) ||
    (bigM === 11 && ["y", 1]) ||
    (y <= 1 && ["y", y]) ||
    ["yy", y];
  const words = {
    s: "a few seconds",
    m: "a minute",
    mm: count + " minutes",
    h: "an hour",
    hh: count + " hours",
    d: "a day",
    dd: count + " days",
    M: "a month",
    MM: count + " months",
    y: "a year",
    yy: count + " years",
  };
  return words[unit] + " ago";
}

export function formatRegionName(value, language = "en") {
  const raw = textValue(value);
  if (!raw) return "";
  try {
    return new Intl.DisplayNames([normalizeLanguage(language) === "zh" ? "zh-CN" : "en"], { type: "region" }).of(raw.toUpperCase()) || raw;
  } catch {
    return raw;
  }
}

function numericText(value) {
  if (typeof value !== "number" && typeof value !== "string") return "";
  const raw = String(value).trim();
  if (!raw) return "";
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? String(numeric) : "";
}

function hasOwn(record, key) {
  return record != null && Object.prototype.hasOwnProperty.call(record, key);
}

function isKnown(record, key) {
  return hasOwn(record, key) && record[key] !== undefined && record[key] !== null;
}

function createElement(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== "") node.textContent = String(text);
  return node;
}

export function positionTooltip({
  targetRect,
  tooltipRect,
  viewportWidth,
  viewportHeight,
  distance = TOOLTIP_DISTANCE_PX,
} = {}) {
  const target = targetRect ?? {};
  const tooltip = tooltipRect ?? {};
  const width = Math.max(0, Number(tooltip.width) || 0);
  const height = Math.max(0, Number(tooltip.height) || 0);
  const maxLeft = Math.max(0, Number(viewportWidth) - width);
  const maxTop = Math.max(0, Number(viewportHeight) - height);
  const targetLeft = Number(target.left) || 0;
  const targetRight = Number.isFinite(target.right) ? target.right : targetLeft + (Number(target.width) || 0);
  const targetTop = Number(target.top) || 0;
  const targetBottom = Number.isFinite(target.bottom) ? target.bottom : targetTop + (Number(target.height) || 0);
  const targetCenterX = targetLeft + (targetRight - targetLeft) / 2;
  const preferredLeft = targetCenterX - width / 2;
  const left = Math.min(maxLeft, Math.max(0, preferredLeft));
  const side = targetTop - height - distance >= 0 ? "top" : "bottom";
  const preferredTop = side === "top"
    ? targetTop - height - distance
    : targetBottom + distance;
  const top = Math.min(maxTop, Math.max(0, preferredTop));
  const arrowCenter = Math.min(width, Math.max(0, targetCenterX - left));

  return { left, top, side, arrowCenter };
}

function createIcon(name, className = "", nativeName = name) {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("class", ["ts-details__icon", className].filter(Boolean).join(" "));
  svg.setAttribute("name", nativeName);
  svg.setAttribute("aria-hidden", "true");
  if (isClientStatusIcon(name)) {
    appendClientStatusIcon(svg, name);
    return svg;
  }
  const use = document.createElementNS(SVG_NAMESPACE, "use");
  use.setAttribute("href", "/ts-icons.svg#" + name);
  svg.append(use);
  return svg;
}

/**
 * Returns a browser-loadable image URL. TS6 emits opaque avatar identifiers
 * and private tsic/ts3image schemes that a browser cannot dereference without
 * the native host. The original client keeps those values but renders only
 * after its native bridge resolves them.
 */
export function safeMediaUrl(value, { allowDataImage = false } = {}) {
  if (typeof value !== "string") return "";
  const candidate = value.trim();
  if (!candidate) return "";
  if (candidate.startsWith("/") && !candidate.startsWith("//")) return candidate;
  if (allowDataImage && IMAGE_DATA_URL.test(candidate)) return candidate;
  try {
    const url = new URL(candidate.startsWith("//") ? "https:" + candidate : candidate);
    return ["http:", "https:", "blob:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function myTeamSpeakAvatarUrl(value) {
  if (typeof value !== "string") return "";
  const candidate = value.trim();
  if (!candidate) return "";
  // The server property is "<state>,<url>" (sometimes with more state/url pairs).
  // The native client resolves the same entries through its tsic handler.
  const match = candidate.match(/https?:\/\/[^,\s"']+/i);
  return match ? match[0] : candidate;
}

export function memberAvatarUrl(client = {}) {
  for (const value of [
    client.avatarUrl,
    client.avatar_url,
    client.clientAvatar?.url,
    client.avatarSet?.url,
    myTeamSpeakAvatarUrl(client.myTeamSpeakAvatar),
    myTeamSpeakAvatarUrl(client.properties?.myteamspeakAvatar),
  ]) {
    const url = safeMediaUrl(value, { allowDataImage: true });
    if (url) return url;
  }
  return "";
}

function parseUserTagMetadata(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const candidates = [value.trim(), value.trim().replaceAll("\\s", " ").replaceAll('\\"', '"')];
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && typeof parsed.tag === "string") return parsed.tag.trim();
    } catch {
      // Fall through to the tolerant tag extraction below.
    }
  }
  const match = candidates[1].match(/"tag"\s*:\s*"([^"]+)"/);
  return match ? match[1].trim() : "";
}

/**
 * Returns the myTeamSpeak alias shown by the native client as its user tag.
 * The desktop client verifies the token in client_meta_data; the web server
 * does not hold that account session, so rendering is gated on the
 * server-provided myTeamSpeak id plus a matrix-style alias. This keeps
 * arbitrary client metadata from being displayed as an account tag.
 */
export function memberUserTag(client = {}) {
  const properties = client.properties && typeof client.properties === "object" && !Array.isArray(client.properties)
    ? client.properties
    : {};
  const accountId = textValue(client.myTeamSpeakId) || textValue(properties.myteamspeakId);
  const hasAccount = client.hasMyTeamSpeak === true || Boolean(accountId);
  if (!hasAccount) return "";
  for (const value of [
    client.userTag,
    properties.userTag,
    parseUserTagMetadata(client.metaData),
    parseUserTagMetadata(properties.metaData),
  ]) {
    const tag = typeof value === "string" ? value.trim() : "";
    if (/^[^@\s]+@[^@\s]+$/.test(tag)) return tag;
  }
  return "";
}

function staticChannelBannerUrl(value) {
  if (!value || value.startsWith("data:")) return value;
  try {
    const relative = value.startsWith("/") && !value.startsWith("//");
    const url = new URL(value, "https://ts-voice.invalid");
    if (!url.searchParams.has("ts-frame")) url.searchParams.set("ts-frame", "1");
    return relative
      ? url.pathname + url.search + url.hash
      : url.toString();
  } catch {
    return value;
  }
}

export function channelBannerUrl(channel = {}, { animated = false } = {}) {
  const value = safeMediaUrl(channel.bannerGfxUrl, { allowDataImage: true });
  if (!value || value.startsWith("data:") || animated) return value;
  return staticChannelBannerUrl(value);
}

/**
 * Resolves a channel banner without exposing private native protocols to the
 * browser. Direct HTTP/blob/data-image sources stay local. ts3image: sources
 * are delegated to the host bridge and then checked again before rendering.
 */
export async function resolveChannelBannerSource(
  channel = {},
  { animated = false, resolveBannerUrl } = {},
) {
  const directUrl = channelBannerUrl(channel, { animated });
  if (directUrl) return { url: directUrl, cancel: null };

  const source = typeof channel.bannerGfxUrl === "string"
    ? channel.bannerGfxUrl.trim()
    : "";
  if (!source.toLowerCase().startsWith("ts3image:") || typeof resolveBannerUrl !== "function") {
    return null;
  }

  let resolved;
  try {
    resolved = await resolveBannerUrl(channel, { animated });
  } catch {
    return null;
  }
  const rawUrl = typeof resolved === "string" ? resolved : resolved?.url;
  const safeUrl = safeMediaUrl(rawUrl, { allowDataImage: true });
  const cancel = typeof resolved?.cancel === "function" ? resolved.cancel : null;
  if (!safeUrl) {
    cancel?.();
    return null;
  }
  return {
    url: animated ? safeUrl : staticChannelBannerUrl(safeUrl),
    cancel,
  };
}

/**
 * Owns the static-to-animated banner lifecycle. Every state change starts a
 * newer revision, so a late bridge response cannot replace the current source.
 */
export function createChannelBannerLifecycle({
  channel = {},
  hero,
  image,
  resolveBannerUrl,
  bindEvents = true,
} = {}) {
  if (!hero?.classList || !image || typeof image.addEventListener !== "function") {
    throw new TypeError("createChannelBannerLifecycle requires banner hero and image elements.");
  }

  let revision = 0;
  let activeCancel = null;
  let staticUrl = "";
  let disposed = false;
  let latestSettlement = Promise.resolve(false);

  const isCurrent = token => !disposed && token === revision && image.isConnected !== false;
  const cancelActive = () => {
    const cancel = activeCancel;
    activeCancel = null;
    try {
      cancel?.();
    } catch {}
  };
  const hidePending = () => hero.classList.remove("has-banner-pending");
  const showPendingIfEmpty = () => {
    if (!hero.classList.contains("has-banner-image")) {
      hero.classList.add("has-banner-pending");
    }
  };

  function showFallback(token, animated) {
    if (!isCurrent(token)) return;
    activeCancel = null;
    hidePending();
    if (animated && staticUrl) {
      const fallbackToken = ++revision;
      applyUrl(staticUrl, fallbackToken, false);
      return;
    }
    image.hidden = true;
    hero.classList.remove("has-banner-image");
  }

  function applyUrl(url, token, animated) {
    if (!isCurrent(token)) return;
    hidePending();
    if (!hero.classList.contains("has-banner-image")) image.hidden = true;

    const onLoad = () => {
      image.removeEventListener?.("error", onError);
      if (!isCurrent(token)) return;
      activeCancel = null;
      image.hidden = false;
      hidePending();
      hero.classList.add("has-banner-image");
    };
    const onError = () => {
      image.removeEventListener?.("load", onLoad);
      if (!isCurrent(token)) return;
      showFallback(token, animated);
    };
    image.addEventListener("load", onLoad, { once: true });
    image.addEventListener("error", onError, { once: true });
    try {
      image.src = url;
    } catch {
      showFallback(token, animated);
    }
  }

  function request(animated) {
    const token = ++revision;
    cancelActive();
    showPendingIfEmpty();
    const settlement = resolveChannelBannerSource(channel, {
      animated,
      resolveBannerUrl,
    }).then(result => {
      if (!isCurrent(token)) {
        try {
          result?.cancel?.();
        } catch {}
        return false;
      }
      activeCancel = result?.cancel || null;
      if (!result?.url) {
        showFallback(token, animated);
        return false;
      }
      if (!animated) staticUrl = result.url;
      applyUrl(result.url, token, animated);
      return true;
    }).catch(() => {
      showFallback(token, animated);
      return false;
    });
    latestSettlement = settlement;
    return settlement;
  }

  function showStatic() {
    if (!staticUrl) return request(false);
    const token = ++revision;
    cancelActive();
    applyUrl(staticUrl, token, false);
    latestSettlement = Promise.resolve(true);
    return latestSettlement;
  }

  const onMouseEnter = () => void request(true);
  const onMouseLeave = () => void showStatic();
  if (bindEvents) {
    hero.addEventListener("mouseenter", onMouseEnter);
    hero.addEventListener("mouseleave", onMouseLeave);
  }

  const controller = {
    showAnimated() {
      return request(true);
    },
    showStatic() {
      return showStatic();
    },
    settle() {
      return latestSettlement;
    },
    dispose() {
      disposed = true;
      revision += 1;
      cancelActive();
      hidePending();
      image.hidden = true;
      hero.classList.remove("has-banner-image");
      if (bindEvents) {
        hero.removeEventListener?.("mouseenter", onMouseEnter);
        hero.removeEventListener?.("mouseleave", onMouseLeave);
      }
    },
  };
  void request(false);
  return controller;
}

export function channelVoiceIsEncrypted(channel = {}) {
  if (typeof channel.codecIsUnencrypted === "boolean") {
    return !channel.codecIsUnencrypted ||
      Number(channel.codecEncryptionMode) !== 0;
  }
  return channel.encrypted === true;
}

export function visualBadgeEntries(client = {}) {
  const badges = [
    client.badges,
    client.badgesPrivate,
    client.badges_private,
    client.signedBadges,
    client.signed_badges,
  ].find(Array.isArray) ?? [];
  return badges.map((badge, index) => {
    if (typeof badge === "string") {
      if (/^overwolf=\d+(?::badges=.*)?$/i.test(badge)) return null;
      const catalog = mytsBadgeEntry(badge);
      const url = safeMediaUrl(badge, { allowDataImage: true }) ||
        safeMediaUrl(catalog?.svgUrl, { allowDataImage: true });
      return url
        ? {
          id: catalog?.uuid ?? "badge-" + index,
          url,
          title: catalog?.description ?? catalog?.name ?? "",
        }
        : null;
    }
    if (!badge || typeof badge !== "object") return null;
    const catalog = mytsBadgeEntry(badge.uuid ?? badge.id);
    const url = safeMediaUrl(
      badge.url ?? badge.image ?? badge.iconUrl ?? badge.detailedUrl ?? badge.detailed_url,
      { allowDataImage: true },
    ) || safeMediaUrl(catalog?.svgUrl, { allowDataImage: true });
    if (!url) return null;
    return {
      id: String(badge.uuid ?? badge.id ?? "badge-" + index),
      url,
      title: textValue(badge.description ?? badge.title ?? badge.name) ||
        catalog?.description || catalog?.name || "",
    };
  }).filter(Boolean);
}

export function detailsSummaryIcons(kind, data = {}, capacityModel = globalThis.TeamSpeakChannelCapacity) {
  if (kind !== "channel") {
    return Object.freeze([
      Object.freeze({ id: "client_placeholder", nativeName: "client-placeholder" }),
    ]);
  }
  const conversations = Array.isArray(data.conversation) ? data.conversation : [];
  const capacity = capacityModel?.describeChannelCapacity(
    data,
    capacityModel.countChannelOccupants(conversations),
  );
  return capacity?.iconLayers || Object.freeze([
    Object.freeze({ id: "channel", nativeName: "channel-green" }),
  ]);
}

function createImage(className, url, alt = "") {
  const image = createElement("img", className);
  if (url) image.src = url;
  image.alt = alt;
  image.decoding = "async";
  return image;
}

function createHero(kind, data, { resolveIconUrl, resolveBannerUrl, serverId = "" } = {}) {
  const hero = createElement("div", "ts-details__hero ts-details__hero--" + kind);
  const defaultBanner = createElement("div", "ts-details__default-banner");
  if (kind === "member") {
    hero.classList.add("ts-card", "ts-widget", "ts-widget-break", "full", "no-padding", "tsv-client-banner");
    defaultBanner.classList.add("tsv-server-info-default-banner");
  }
  defaultBanner.append(createIcon("teamspeak_logo", "ts-details__default-banner-icon"));

  if (kind === "channel") {
    const bannerSource = typeof data.bannerGfxUrl === "string"
      ? data.bannerGfxUrl.trim()
      : "";
    if (bannerSource) {
      const image = createImage("ts-details__banner-image", "");
      image.hidden = true;
      const mode = Number(data.bannerMode);
      if (mode === 2) image.style.width = "100%";
      if (mode === 1) {
        image.style.width = "100%";
        image.style.maxHeight = "300px";
      }
      hero.append(defaultBanner, image);
      createChannelBannerLifecycle({ channel: data, hero, image, resolveBannerUrl });
    } else {
      hero.append(defaultBanner);
    }
  } else {
    const avatarUrl = memberAvatarUrl(data);
    if (avatarUrl) {
      const background = createElement("div", "ts-details__avatar-banner");
      background.classList.add("tsv-client-avatar-banner");
      background.style.backgroundImage = 'url("' + avatarUrl.replaceAll('"', "%22") + '")';
      hero.classList.add("has-avatar-banner");
      hero.append(background);
    } else {
      hero.append(defaultBanner);
    }
  }

  const summary = createElement("header", "ts-details__summary");
  if (kind === "member") summary.classList.add("tsv-detail-info-topic");
  const media = document.createElement("span");
  media.className = "ts-details__summary-avatar";
  if (kind === "channel") {
    media.classList.add("ts-icon-stack", "tsv-icon-xlarge", "tsv-detail-info-topic-image");
  } else {
    media.classList.add(
      "ts-icon",
      "ts-icon-stack",
      "tsv-detail-info-topic-image",
      "tsv-icon-xlarge",
      "tsv-show-animated-icon",
    );
  }
  const statusIcons = detailsSummaryIcons(kind, data).map((layer, index) =>
    createIcon(
      layer.id,
      [
        "ts-details__summary-icon",
        index === 0 ? "ts-details__summary-base-icon" : "ts-details__summary-status-icon",
      ].join(" "),
      layer.nativeName,
    )
  );
  media.append(...statusIcons);
  const fallback = statusIcons[0];

  const imageUrl = kind === "member" ? memberAvatarUrl(data) : safeMediaUrl(data.iconUrl);
  if (imageUrl) {
    const image = createImage("ts-details__summary-image", imageUrl);
    image.hidden = true;
    media.insertBefore(image, fallback.nextSibling);
    image.addEventListener("load", () => {
      image.hidden = false;
      fallback.hidden = true;
      media.classList.add("has-image");
    }, { once: true });
    image.addEventListener("error", () => {
      image.remove();
      media.classList.remove("has-image");
    }, { once: true });
  } else if (kind === "channel" && Number(data.iconId) > 0 && typeof resolveIconUrl === "function") {
    Promise.resolve(resolveIconUrl(Number(data.iconId), kind)).then(url => {
      const safeUrl = safeMediaUrl(url);
      if (!safeUrl || !media.isConnected) return;
      const image = createImage("ts-details__summary-image", safeUrl);
      media.insertBefore(image, fallback.nextSibling);
      image.addEventListener("load", () => {
        image.hidden = false;
        fallback.hidden = true;
        media.classList.add("has-image");
      }, { once: true });
      image.addEventListener("error", () => image.remove(), { once: true });
    }).catch(() => {});
  }
  if (data.talking === true) fallback.classList.add("is-talking");
  summary.append(media);
  hero.append(summary);
  hero.dataset.serverId = String(serverId || "");
  return { hero, summary };
}

function permissionValue(raw) {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number") return raw !== 0;
  if (raw && typeof raw === "object") {
    for (const key of ["allowed", "granted", "visible", "view", "read"]) {
      if (typeof raw[key] === "boolean" || typeof raw[key] === "number") {
        return Boolean(raw[key]);
      }
    }
  }
  return undefined;
}

function canView(permissions, scope, field, aliases = []) {
  if (permissions === undefined || permissions === null) return true;
  if (typeof permissions === "boolean") return permissions;
  if (Array.isArray(permissions)) return !permissions.includes(field) && !aliases.some(alias => permissions.includes(alias));
  if (typeof permissions !== "object") return true;

  if (hasOwn(permissions, scope)) {
    const scopedPermission = permissionValue(permissions[scope]);
    if (scopedPermission !== undefined) return scopedPermission;
  }

  const scoped = permissions[scope] && typeof permissions[scope] === "object"
    ? permissions[scope]
    : permissions;
  const denied = Array.isArray(scoped.denied)
    ? scoped.denied
    : Array.isArray(permissions.denied) ? permissions.denied : [];
  if (denied.includes(field) || aliases.some(alias => denied.includes(alias))) return false;

  for (const key of [field, ...aliases]) {
    if (!hasOwn(scoped, key)) continue;
    const value = permissionValue(scoped[key]);
    if (value !== undefined) return value;
  }

  return true;
}

function starQuality(value) {
  const numeric = Number(value);
  if (value == null || !Number.isFinite(numeric)) return null;
  const filled = Math.max(0, Math.min(5, Math.floor(numeric / 2)));
  return {
    label: "★".repeat(filled) + "☆".repeat(5 - filled),
    value: String(numeric),
  };
}

function codecName(codec) {
  if (typeof codec === "number" && CODEC_NAMES[codec]) return CODEC_NAMES[codec];
  return textValue(codec) || null;
}

function memberCount(conversation) {
  if (Array.isArray(conversation)) return conversation.length;
  if (!conversation || typeof conversation !== "object") return undefined;
  for (const key of ["count", "memberCount", "clientCount"]) {
    const numeric = Number(conversation[key]);
    if (Number.isInteger(numeric) && numeric >= 0) return numeric;
  }
  for (const key of ["clients", "members", "participants"]) {
    if (Array.isArray(conversation[key])) return conversation[key].length;
  }
  return undefined;
}

function groupLabel(group) {
  if (typeof group === "string" || typeof group === "number") return textValue(group);
  if (!group || typeof group !== "object") return "";
  return textValue(group.name || group.groupName || group.label || group.id);
}

function mergeGroupDisplay(option, display) {
  if (!display) return option;
  if (!option) return display;
  const merged = {
    ...option,
    ...display,
    id: option.id ?? display.id,
    name: textValue(display.name) || textValue(option.name),
  };
  for (const key of ["selected", "allowed", "isDefault"]) {
    if (option[key] !== undefined) merged[key] = option[key];
  }
  return merged;
}

function createTag(text, iconName = "", tone = "neutral") {
  const tag = createElement("span", "ts-details__tag ts-details__tag--" + tone);
  if (iconName) tag.append(createIcon(iconName));
  tag.append(createElement("span", "", text));
  return tag;
}

function createPermissionNote(message, iconName = "privacy") {
  const note = createElement("div", "ts-details__permission-note");
  note.append(createIcon(iconName), createElement("span", "", message));
  return note;
}

function createNativeTooltip() {
  const popper = createElement(
    "div",
    "ts-details__tooltip-popper v-popper__popper v-popper--theme-tooltip ts-tooltip " +
      "v-popper__popper--hidden v-popper__popper--hide-to",
  );
  popper.id = "ts-details-tooltip-" + Math.random().toString(36).slice(2);
  popper.setAttribute("aria-hidden", "true");
  popper.style.position = "absolute";
  popper.style.transform = "translate3d(0px, 0px, 0px)";

  const backdrop = createElement("div", "v-popper__backdrop");
  const wrapper = createElement("div", "v-popper__wrapper");
  const inner = createElement("div", "v-popper__inner");
  const content = createElement("div");
  const text = createElement("div");
  content.append(text);
  inner.append(content);
  const arrowContainer = createElement("div", "v-popper__arrow-container");
  arrowContainer.append(
    createElement("div", "v-popper__arrow-outer"),
    createElement("div", "v-popper__arrow-inner"),
  );
  wrapper.append(inner, arrowContainer);
  popper.append(backdrop, wrapper);
  (document.body || document.documentElement).append(popper);

  let activeTarget = null;
  let showTimer = 0;
  let disposed = false;

  const clearReferences = () => {
    if (activeTarget?.isConnected) activeTarget.removeAttribute("aria-describedby");
    activeTarget = null;
  };

  const position = () => {
    const target = activeTarget;
    if (!target?.isConnected) return false;
    const placement = positionTooltip({
      targetRect: target.getBoundingClientRect(),
      tooltipRect: popper.getBoundingClientRect(),
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    popper.dataset.side = placement.side;
    popper.dataset.popperPlacement = placement.side;
    popper.style.transform = `translate3d(${placement.left}px, ${placement.top}px, 0px)`;
    popper.style.setProperty("--tooltip-arrow-center", placement.arrowCenter + "px");
    return true;
  };

  const hide = () => {
    window.clearTimeout(showTimer);
    showTimer = 0;
    popper.setAttribute("aria-hidden", "true");
    popper.classList.remove("v-popper__popper--shown", "v-popper__popper--show-from");
    popper.classList.add("v-popper__popper--hidden", "v-popper__popper--hide-to");
    clearReferences();
  };

  const show = () => {
    const target = activeTarget;
    if (disposed || !target?.isConnected || !target.dataset.tooltip) {
      hide();
      return;
    }

    text.textContent = target.dataset.tooltip;
    popper.setAttribute("aria-hidden", "false");
    popper.classList.remove("v-popper__popper--hidden", "v-popper__popper--hide-to");
    popper.classList.add("v-popper__popper--shown", "v-popper__popper--show-from");
    if (!position()) return hide();
    target.setAttribute("aria-describedby", popper.id);
  };

  const schedule = target => {
    window.clearTimeout(showTimer);
    if (activeTarget && activeTarget !== target) hide();
    activeTarget = target;
    showTimer = window.setTimeout(show, TOOLTIP_SHOW_DELAY_MS);
  };

  const onScroll = () => {
    // The native tooltip does not survive scrolling; a stale popper must not follow.
    if (popper.getAttribute("aria-hidden") === "false") hide();
  };
  const onPointerDown = event => {
    if (popper.getAttribute("aria-hidden") === "false" && !activeTarget?.contains(event.target)) {
      hide();
    }
  };
  const onKeyDown = event => {
    if (event.key === "Escape" || event.key === "Esc") hide();
  };
  const onResize = () => hide();
  window.addEventListener("scroll", onScroll, true);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("resize", onResize);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    hide();
    window.removeEventListener("scroll", onScroll, true);
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("resize", onResize);
    window.setTimeout(() => popper.remove(), TOOLTIP_TRANSITION_MS);
  };

  return { popper, schedule, hide, dispose };
}

function observeMemberInfoGrid(root, grid) {
  const resize = () => grid.classList.toggle("small", grid.clientWidth < 400);
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(grid);
  root.addEventListener("tsdetailsdispose", () => observer.disconnect(), { once: true });
}

function updateHost(host, root, memberGrid) {
  const previous = host.firstElementChild;
  previous?.dispatchEvent(new Event("tsdetailsdispose"));
  const sameItem = previous?.dataset.kind === root.dataset.kind && previous.dataset.item === root.dataset.item;
  const oldScroll = sameItem ? previous.querySelector(".ts-details__scroll") : null;
  const scrollTop = oldScroll?.scrollTop ?? 0;
  const editor = sameItem ? previous.querySelector(".ts-details__edit-field.is-editing") : null;
  const memberControl = sameItem && previous.contains(document.activeElement)
    ? ["[data-member-description]", "[data-member-editor-cancel]", "[data-member-editor-save]"]
      .find(selector => document.activeElement.matches(selector))
    : null;
  const input = memberControl || editor?.contains?.(document.activeElement) ? document.activeElement : null;
  const range = input?.matches("input, textarea")
    ? [input.selectionStart, input.selectionEnd, input.selectionDirection] : null;
  const replacement = editor && [...root.querySelectorAll("[data-edit-field]")].find(node => node.dataset.editField === editor.dataset.editField);
  replacement?.replaceWith(editor);
  host.replaceChildren(root);
  // Restore scroll only after the two cards have settled into their rows.
  if (memberGrid) observeMemberInfoGrid(root, memberGrid);
  const scroller = root.querySelector(".ts-details__scroll");
  if (scroller) scroller.scrollTop = scrollTop;
  const focusTarget = memberControl ? root.querySelector(memberControl) : replacement && input;
  if (focusTarget) {
    focusTarget.focus({ preventScroll: true });
    if (range && range[0] !== null) focusTarget.setSelectionRange(...range);
  }
  return root;
}

/**
 * Mounts channel or member details.
 *
 * onEdit receives:
 * { target, field, value, originalValue }
 *
 * target is { kind: "channel", id } or { kind: "member", id }. Supported fields
 * are name, topic, and description. onChannelEdit receives a normalized,
 * changed-only { target, channelEdit } payload. Both callbacks may return
 * { error } or reject.
 */
export function createTsDetails(host, {
  language = "en",
  isMuted,
  localStatus,
  onEdit,
  onChannelEdit,
  onChooseChannelIcon,
  onGrantTalkPower,
  onGroups,
  onRemoveGroup,
  onFindMember,
  resolveIconUrl,
  resolveBannerUrl,
  resolveChannelName,
  serverId = "",
  translateKey,
} = {}) {
  const resolvedHost = typeof host === "string" ? document.querySelector(host) : host;
  if (!resolvedHost || typeof resolvedHost.replaceChildren !== "function") {
    throw new TypeError("createTsDetails requires a host element with replaceChildren().");
  }
  if (onEdit !== undefined && typeof onEdit !== "function") {
    throw new TypeError("createTsDetails onEdit option must be a function.");
  }
  if (isMuted !== undefined && typeof isMuted !== "function") {
    throw new TypeError("createTsDetails isMuted option must be a function.");
  }
  if (localStatus !== undefined && typeof localStatus !== "function") {
    throw new TypeError("createTsDetails localStatus option must be a function.");
  }
  if (onChannelEdit !== undefined && typeof onChannelEdit !== "function") {
    throw new TypeError("createTsDetails onChannelEdit option must be a function.");
  }
  if (onChooseChannelIcon !== undefined && typeof onChooseChannelIcon !== "function") {
    throw new TypeError("createTsDetails onChooseChannelIcon option must be a function.");
  }
  if (onGrantTalkPower !== undefined && typeof onGrantTalkPower !== "function") {
    throw new TypeError("createTsDetails onGrantTalkPower option must be a function.");
  }
  if (onRemoveGroup !== undefined && typeof onRemoveGroup !== "function") {
    throw new TypeError("createTsDetails onRemoveGroup option must be a function.");
  }
  if (resolveBannerUrl !== undefined && typeof resolveBannerUrl !== "function") {
    throw new TypeError("createTsDetails resolveBannerUrl option must be a function.");
  }
  if (translateKey !== undefined && typeof translateKey !== "function") {
    throw new TypeError("createTsDetails translateKey option must be a function.");
  }

  const locale = normalizeLanguage(language);
  const t = key => COPY[locale][key] || COPY.en[key] || key;
  const nativeCopy = NATIVE_COPY[locale] || NATIVE_COPY.en;
  const nt = (key, variables = {}) => {
    const translated = translateKey?.(key, variables);
    let value = typeof translated === "string" && translated !== key
      ? translated
      : nativeCopy[key] || NATIVE_COPY.en[key] || key;
    for (const [name, replacement] of Object.entries(variables)) {
      value = value.replaceAll("{" + name + "}", String(replacement));
    }
    return value;
  };
  const format = (key, variables = {}) => {
    let message = t(key);
    for (const [name, value] of Object.entries(variables)) {
      message = message.replaceAll("{" + name + "}", String(value));
    }
    return message;
  };

  const EDIT_ACTIONS = {
    channel: {
      name: "renameChannel",
      topic: "editChannelTopic",
      description: "editChannelDescription",
    },
    member: {
      description: "editClientDescription",
    },
  };
  let currentChannel = null;
  let currentChannelPermissions = {};
  let channelEditor = null;
  let channelEditorFeedback = "";

  function canEditField(kind, field, id, permissions) {
    if (typeof onEdit !== "function" || id === undefined || id === null) return false;
    const explicitFields = permissions?.editableFields ?? permissions?.editing?.fields;
    if (Array.isArray(explicitFields)) return explicitFields.includes(field);
    const actions = permissions?.actions;
    return Array.isArray(actions) && actions.includes(EDIT_ACTIONS[kind]?.[field]);
  }

  function editorActions() {
    const footer = createElement(
      "div",
      "tsv-edit-actions-wrapper tsv-clearance tsv-flex-center ts-details__editor-actions",
    );
    const actions = createElement(
      "div",
      "tsv-edit-actions ts-widget-container tsv-readability tsv-flex tsv-flex-column",
    );
    const buttons = createElement(
      "div",
      "tsv-flex tsv-flex-wrap ts-widget tsv-widget-full tsv-edit-actions__buttons",
    );
    const status = createElement("div", "ts-details__edit-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const cancel = createElement("button", "tsv-button tsv-button-gray", nt("universal.cancel"));
    cancel.type = "button";
    const save = createElement("button", "tsv-button tsv-button-filled", nt("settings.save_options"));
    save.type = "button";
    buttons.append(cancel, save);
    actions.append(buttons, status);
    footer.append(actions);
    return { footer, cancel, save, status };
  }

  function createInlineEditor({
    kind,
    id,
    field,
    value,
    label,
    emptyLabel,
    maxLength,
    multiline = false,
    required = false,
    className = "",
  }) {
    const wrapper = createElement("div", ["ts-details__edit-field", className].filter(Boolean).join(" "));
    wrapper.dataset.editField = field;
    const trigger = createElement("button", "ts-details__edit-trigger");
    trigger.type = "button";
    trigger.setAttribute("aria-expanded", "false");
    const displayedValue = createElement("span", "ts-details__edit-value");
    trigger.append(displayedValue);

    const form = createElement("form", "ts-details__edit-form");
    form.hidden = true;
    form.noValidate = true;
    form.setAttribute("aria-label", format("editField", { field: label }));
    const input = document.createElement(multiline ? "textarea" : "input");
    input.className = "ts-details__edit-input";
    input.maxLength = maxLength;
    input.required = required;
    input.setAttribute("aria-label", label);
    if (!multiline) input.type = "text";
    const actions = createElement("div", "ts-details__edit-actions");
    const save = createElement("button", "ts-details__edit-save", t("save"));
    save.type = "submit";
    const cancel = createElement("button", "ts-details__edit-cancel", t("cancel"));
    cancel.type = "button";
    const status = createElement("span", "ts-details__edit-status");
    status.setAttribute("aria-live", "polite");
    actions.append(save, cancel);
    form.append(input, actions, status);
    wrapper.append(trigger, form);

    let currentValue = textValue(value);
    let pending = false;

    function updateDisplayedValue() {
      const visible = currentValue || emptyLabel || "";
      displayedValue.textContent = visible;
      displayedValue.classList.toggle("ts-details__description-text--empty", !currentValue);
      const editLabel = format("editField", { field: label });
      trigger.setAttribute("aria-label", currentValue ? editLabel + ": " + currentValue : editLabel);
      trigger.title = editLabel;
    }

    function setEditing(editing, restoreFocus = false) {
      wrapper.classList.toggle("is-editing", editing);
      trigger.hidden = editing;
      trigger.setAttribute("aria-expanded", String(editing));
      form.hidden = !editing;
      status.textContent = "";
      status.classList.remove("is-error");
      if (editing) {
        input.value = currentValue;
        requestAnimationFrame(() => {
          input.focus();
          if (!multiline) input.select();
        });
      } else if (restoreFocus) {
        trigger.focus();
      }
    }

    trigger.addEventListener("click", () => {
      const previous = resolvedHost.querySelector(".ts-details__edit-field.is-editing");
      if (previous?.classList.contains("is-pending")) return;
      previous?.querySelector(".ts-details__edit-cancel")?.click();
      setEditing(true);
    });
    cancel.addEventListener("click", () => setEditing(false, true));
    input.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        setEditing(false, true);
        return;
      }
      if (event.key === "Enter" && (!multiline || event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (pending) return;
      const nextValue = required ? input.value.trim() : input.value;
      if (required && !nextValue) {
        status.textContent = t("required");
        status.classList.add("is-error");
        input.setAttribute("aria-invalid", "true");
        input.focus();
        return;
      }
      input.removeAttribute("aria-invalid");
      if (nextValue === currentValue) {
        setEditing(false, true);
        return;
      }

      pending = true;
      wrapper.classList.add("is-pending");
      input.disabled = true;
      save.disabled = true;
      cancel.disabled = true;
      save.textContent = t("saving");
      status.textContent = t("saving");
      status.classList.remove("is-error");
      try {
        const result = await onEdit({
          target: { kind, id },
          field,
          value: nextValue,
          originalValue: currentValue,
        });
        if (result && typeof result === "object" && result.error) throw new Error(String(result.error));
        currentValue = typeof result === "string"
          ? result
          : result && typeof result === "object" && hasOwn(result, "value") ? textValue(result.value) : nextValue;
        updateDisplayedValue();
        setEditing(false, true);
        resolvedHost.dispatchEvent(new CustomEvent("tsdetailsedit", {
          bubbles: true,
          detail: { target: { kind, id }, field, value: currentValue },
        }));
      } catch (error) {
        status.textContent = error instanceof Error && error.message ? error.message : t("editFailed");
        status.classList.add("is-error");
        input.focus();
      } finally {
        pending = false;
        wrapper.classList.remove("is-pending");
        input.disabled = false;
        save.disabled = false;
        cancel.disabled = false;
        save.textContent = t("save");
      }
    });

    updateDisplayedValue();
    return wrapper;
  }

  function integerValue(value, fallback = 0) {
    const numeric = Number(value);
    return Number.isSafeInteger(numeric) ? numeric : fallback;
  }

  function qualityText(step) {
    return nt({
      1: "universal.quality.low",
      2: "universal.quality.medium",
      3: "universal.quality.good",
      4: "universal.quality.high",
      5: "universal.quality.excellent",
    }[integerValue(step, 1)] || "universal.quality.low");
  }

  function channelTypeLabel(type) {
    if (type === "permanent") return nt("universal.permanent");
    if (type === "semiPermanent") return nt("channel.type.semi");
    return nt("channel.type.temporary");
  }

  function channelTypeInformation(type) {
    if (type === "permanent") return nt("channel.type.permanent.information");
    if (type === "semiPermanent") return nt("channel.type.semi.information");
    return nt("channel.type.temporary.information");
  }

  function codecInformation(codec) {
    if (Number(codec) === 4) return nt("channel.edit.audio.codec.opus_voice.information");
    if (Number(codec) === 5) return nt("channel.edit.audio.codec.opus_music.information");
    return nt("channel.edit.audio.codec.legacy.information");
  }

  function editorWidget(titleKey, full = false) {
    const card = createElement(
      "div",
      "ts-card ts-widget" + (full ? " ts-widget-break" : ""),
    );
    if (titleKey) card.append(createElement("h5", "", nt(titleKey)));
    return card;
  }

  function editorOption(labelKey, control, information = "") {
    const group = createElement("div", "ts-details__editor-option-group");
    const row = createElement("div", "ts-option-row");
    const label = createElement("label", "", nt(labelKey) + ":");
    label.htmlFor = control.id;
    row.append(label, control);
    group.append(row);
    if (information) group.append(createElement("div", "ts-information-row", information));
    return group;
  }

  function editorInput({
    field,
    type = "text",
    value = "",
    maxLength,
    min,
    max,
    placeholder = "",
    className = "ts-input",
  }) {
    const input = document.createElement("input");
    input.className = className;
    input.type = type;
    input.value = value == null ? "" : String(value);
    input.placeholder = placeholder;
    input.dataset.channelEditField = field;
    if (maxLength !== undefined) input.maxLength = maxLength;
    if (min !== undefined) input.min = String(min);
    if (max !== undefined) input.max = String(max);
    return input;
  }

  function editorTextarea({
    field,
    value = "",
    maxLength,
    placeholder = "",
  }) {
    const input = document.createElement("textarea");
    input.className = "ts-input ts-textarea";
    input.value = value == null ? "" : String(value);
    input.maxLength = maxLength;
    input.placeholder = placeholder;
    input.dataset.channelEditField = field;
    return input;
  }

  function editorCheckbox(field, checked) {
    const wrapper = createElement("label", "ts-checkbox");
    const input = editorInput({ field, type: "checkbox", className: "" });
    input.checked = checked === true;
    const tick = createElement("span", "ts-checkbox-box");
    wrapper.append(input, tick);
    return { wrapper, input };
  }

  function renderChannelEditor(data, permissions) {
    if (!canEditChannel(permissions)) return false;
    currentChannel = data;
    currentChannelPermissions = permissions;
    channelEditorFeedback = "";

    const capabilities = channelEditingCapabilities(permissions);
    const allowedFields = new Set(capabilities.fields);
    const canEdit = field => allowedFields.has(field);
    const draft = createChannelEditDraft(data);
    let passwordTouched = false;
    let advanced = false;
    let pending = false;
    let fieldSequence = 0;
    const fieldId = field => `channel-edit-${String(data.id ?? "channel")}-${field || ++fieldSequence}`;

    const root = createElement(
      "section",
      "ts-details ts-details--channel-editor tsv-view tsv-server-info tsv-channel-info ts-info-edit-channel",
    );
    root.dataset.kind = "channel-editor";
    root.dataset.item = String(data.id ?? "");
    root.setAttribute("aria-label", nt("channel.edit.title"));

    const scroll = createElement("div", "ts-details__editor-scroll tsv-view tsv-scroll-area-v tsv-clearance");
    const readability = createElement("div", "tsv-readability ts-widget-container");
    scroll.append(readability);

    const banner = editorWidget("", true);
    banner.classList.add("ts-channel-editor-banner");
    const bannerEditor = createElement("div", "tsv-server-info-banner-edit-overlay");
    bannerEditor.hidden = true;
    let bannerEditorOpen = false;
    let hero;
    const renderBannerHero = () => {
      const nextHero = createHero("channel", {
        ...data,
        bannerGfxUrl: draft.bannerGfxUrl,
        bannerMode: draft.bannerMode,
        iconId: draft.iconId,
      }, {
        resolveIconUrl,
        resolveBannerUrl,
        serverId,
      }).hero;
      if (hero) hero.replaceWith(nextHero);
      else banner.prepend(nextHero);
      hero = nextHero;

      if (canEdit("iconId") && typeof onChooseChannelIcon === "function") {
        const overlay = createElement("span", "ts-overlay-icon");
        const choose = createElement("button", "tsv-button ts-action ts-details__icon-edit");
        choose.type = "button";
        choose.dataset.channelEditIcon = "";
        choose.title = nt("channel.edit.tooltip");
        choose.setAttribute("aria-label", nt("channel.edit.tooltip"));
        choose.append(createIcon("item_edit", "tsv-icon-small"));
        choose.addEventListener("click", async () => {
          if (pending) return;
          const result = await onChooseChannelIcon({
            anchor: choose,
            target: { kind: "channel", id: data.id },
            current: draft.iconId,
          });
          if (!result || result.cancelled) return;
          if (result.error) {
            channelEditorFeedback = String(result.error);
            return;
          }
          const iconId = Number(result.iconId ?? result.value);
          if (!Number.isInteger(iconId) || iconId < 0 || iconId > 0xffffffff) return;
          draft.iconId = iconId >>> 0;
          renderBannerHero();
        });
        overlay.append(choose);
        hero.append(overlay);
      }

      if (canEdit("bannerGfxUrl") || canEdit("bannerMode")) {
        const edit = createElement(
          "button",
          "tsv-button tsv-action-subtle tsv-server-info-banner-edit-button",
        );
        edit.type = "button";
        edit.dataset.channelEditBanner = "";
        edit.title = nt("channel.banner.placeholder");
        edit.setAttribute("aria-label", nt("channel.banner.placeholder"));
        edit.append(createIcon(
          bannerEditorOpen ? "item_accept" : "item_edit",
          "tsv-icon-small",
        ));
        edit.addEventListener("click", () => {
          if (pending) return;
          bannerEditorOpen = !bannerEditorOpen;
          bannerEditor.hidden = !bannerEditorOpen;
          edit.replaceChildren(createIcon(
            bannerEditorOpen ? "item_accept" : "item_edit",
            "tsv-icon-small",
          ));
        });
        hero.append(edit);
      }
    };
    renderBannerHero();
    if (canView(permissions, "channel", "topic", CHANNEL_PERMISSION_ALIASES.topic)) {
      const topic = editorTextarea({
        field: "topic",
        value: draft.topic,
        maxLength: 255,
        placeholder: t("noTopic"),
      });
      topic.id = fieldId("topic");
      topic.disabled = !canEdit("topic");
      topic.addEventListener("input", () => { draft.topic = topic.value; });
      banner.append(editorOption("topic", topic));
    } else {
      banner.append(createPermissionNote(t("topicDenied")));
    }
    if (canEdit("bannerGfxUrl") || canEdit("bannerMode")) {
      const overlayCard = createElement("div", "ts-card ts-sidebar-card full");
      if (canEdit("bannerGfxUrl")) {
        const image = editorInput({
          field: "bannerGfxUrl",
          type: "url",
          value: draft.bannerGfxUrl,
          maxLength: 512,
          placeholder: nt("channel.banner.placeholder"),
        });
        image.id = fieldId("bannerGfxUrl");
        image.addEventListener("change", () => {
          draft.bannerGfxUrl = image.value;
          renderBannerHero();
        });
        overlayCard.append(editorOption("universal.image_url", image));
      }
      overlayCard.append(createElement(
        "div",
        "ts-information-row",
        nt("channel.banner.information"),
      ));
      if (canEdit("bannerMode")) {
        const modes = [
          { value: 0, label: "server.edit.host_banner.adjust.disabled", icon: "item_close" },
          { value: 1, label: "server.edit.host_banner.adjust.stretch", icon: "window_collapse_left" },
          { value: 2, label: "server.edit.host_banner.adjust.keep_ratio", icon: "window_collapse" },
        ];
        const segmented = createElement("div", "tsv-segmented-control");
        segmented.setAttribute("role", "radiogroup");
        segmented.setAttribute("aria-label", nt("channel.banner.information"));
        for (const mode of modes) {
          const button = createElement(
            "button",
            "tsv-segmented-button tsv-action" + (draft.bannerMode === mode.value ? " active" : ""),
          );
          button.type = "button";
          button.dataset.channelEditBannerMode = String(mode.value);
          button.setAttribute("role", "radio");
          button.setAttribute("aria-checked", String(draft.bannerMode === mode.value));
          button.title = nt(mode.label);
          button.setAttribute("aria-label", nt(mode.label));
          button.append(
            createIcon(mode.icon, "tsv-icon-small"),
            createElement("span", "", nt(mode.label)),
          );
          button.addEventListener("click", () => {
            if (pending) return;
            draft.bannerMode = mode.value;
            for (const sibling of segmented.querySelectorAll("[data-channel-edit-banner-mode]")) {
              const selected = Number(sibling.dataset.channelEditBannerMode) === mode.value;
              sibling.classList.toggle("active", selected);
              sibling.setAttribute("aria-checked", String(selected));
            }
            renderBannerHero();
          });
          segmented.append(button);
        }
        const row = createElement("div", "tsv-bar ts-option-row");
        row.append(segmented);
        overlayCard.append(row);
      }
      bannerEditor.append(overlayCard);
      banner.append(bannerEditor);
    }
    readability.append(banner);

    const description = editorWidget("", true);
    description.classList.add("ts-channel-editor-description");
    if (canView(permissions, "channel", "description", CHANNEL_PERMISSION_ALIASES.description)) {
      const descriptionArea = editorTextarea({
        field: "description",
        value: draft.description,
        maxLength: 8192,
        placeholder: t("noDescription"),
      });
      descriptionArea.id = fieldId("description");
      descriptionArea.disabled = !canEdit("description");
      descriptionArea.addEventListener("input", () => { draft.description = descriptionArea.value; });
      description.append(descriptionArea);
    } else {
      const denied = createElement("div", "ts-channel-description-denied");
      denied.append(createIcon("privacy", "tsv-icon-small"), createElement(
        "span",
        "",
        t("channelDescriptionDenied"),
      ));
      description.append(denied);
    }
    readability.append(description);

    const settingsCard = editorWidget("", true);
    settingsCard.classList.add("no-padding", "no-margin", "transparent");
    const accordion = createElement("div", "ts-accordion tsv-server-info-settings");
    const majorSection = createElement("div", "tsv-major-section-title");
    const advancedButton = createElement(
      "button",
      "tsv-button tsv-action-subtle tsv-server-settings-advanced",
    );
    advancedButton.type = "button";
    advancedButton.dataset.channelEditorAdvanced = "";
    advancedButton.append(createIcon("item_expand", "tsv-icon-small"));
    const advancedLabel = createElement("span", "", nt("universal.show.advanced"));
    advancedButton.append(advancedLabel);
    const title = createElement("p", "", nt("channel.edit.title"));
    majorSection.append(advancedButton, title);

    const accordionItem = createElement("div", "ts-accordion-item");
    const advancedNodes = [];
    const addAdvanced = node => {
      node.hidden = true;
      advancedNodes.push(node);
      return node;
    };
    advancedButton.addEventListener("click", () => {
      advanced = !advanced;
      advancedLabel.textContent = nt(advanced ? "universal.hide_advanced" : "universal.show.advanced");
      const icon = advancedButton.querySelector(".ts-details__icon");
      icon?.querySelector("use")?.setAttribute(
        "href",
        "/ts-icons.svg#" + (advanced ? "item_collapse" : "item_expand"),
      );
      for (const node of advancedNodes) node.hidden = !advanced;
    });

    const updatePasswordVisibility = () => {
      const passwordRow = accordionItem.querySelector('[data-editor-password-row]');
      if (!passwordRow) return;
      const hide = draft.isDefault === true;
      passwordRow.hidden = hide;
      if (hide) {
        draft.password = "";
        const input = passwordRow.querySelector("input");
        if (input) input.value = "";
      }
    };

    if (canEdit("name") || canEdit("namePhonetic") || canEdit("password")) {
      const general = editorWidget("universal.general", true);
      if (canEdit("name")) {
        const name = editorInput({
          field: "name",
          value: draft.name,
          maxLength: 40,
          placeholder: nt("channel.edit.name.placeholder"),
        });
        name.id = fieldId("name");
        name.required = true;
        name.addEventListener("input", () => { draft.name = name.value; });
        general.append(editorOption("universal.name", name));
      }
      if (canEdit("namePhonetic")) {
        const phonetic = editorInput({
          field: "namePhonetic",
          value: draft.namePhonetic,
          placeholder: nt("channel.edit.name.phonetic.placeholder"),
        });
        phonetic.id = fieldId("namePhonetic");
        phonetic.addEventListener("input", () => { draft.namePhonetic = phonetic.value; });
        const phoneticGroup = createElement("div");
        phoneticGroup.append(
          editorOption("server.edit.name.phonetic", phonetic),
          createElement("div", "ts-information-row", nt("server.edit.name.phonetic.info")),
        );
        general.append(addAdvanced(phoneticGroup));
      }
      if (canEdit("password")) {
        const password = editorInput({
          field: "password",
          type: "password",
          value: "",
          maxLength: 1024,
          placeholder: nt("channel.edit.password.placeholder"),
        });
        password.id = fieldId("password");
        password.autocomplete = "new-password";
        password.addEventListener("input", () => {
          passwordTouched = true;
          draft.password = password.value;
        });
        const passwordGroup = createElement("div");
        passwordGroup.dataset.editorPasswordRow = "";
        passwordGroup.append(
          editorOption("universal.password", password),
          createElement("div", "ts-information-row", nt("channel.edit.password.information")),
        );
        general.append(passwordGroup);
      }
      accordionItem.append(general);
    }

    let renderCodecBandwidth = () => {};
    if (canEdit("codec")) {
      const codecCard = editorWidget("channel.edit.audio.codec.title");
      const codec = document.createElement("select");
      codec.className = "ts-input ts-select-native";
      codec.id = fieldId("codec");
      codec.dataset.channelEditField = "codec";
      for (const option of channelCodecOptions(data, permissions)) {
        const node = document.createElement("option");
        node.value = String(option.id);
        node.textContent = option.name;
        node.selected = Number(option.id) === Number(draft.codec);
        codec.append(node);
      }
      const codecInfo = createElement("div", "ts-information-row", codecInformation(draft.codec));
      codec.addEventListener("change", () => {
        draft.codec = integerValue(codec.value, draft.codec);
        codecInfo.textContent = codecInformation(draft.codec);
        renderCodecBandwidth();
      });
      codecCard.append(editorOption("channel.edit.audio.codec.title", codec), codecInfo);
      if (canEdit("codecIsUnencrypted") && capabilities.codecEncryptionMode === 0) {
        const encrypted = editorCheckbox("codecIsUnencrypted", draft.codecIsUnencrypted === false);
        encrypted.input.id = fieldId("codecIsUnencrypted");
        encrypted.input.addEventListener("change", () => {
          draft.codecIsUnencrypted = encrypted.input.checked === false;
        });
        codecCard.append(addAdvanced(editorOption(
          "channel.edit.audio.encrypt.title",
          encrypted.wrapper,
        )));
      }
      accordionItem.append(codecCard);
    }

    if (canEdit("codecQuality")) {
      const qualityCard = editorWidget("channel.edit.audio.quality.title");
      const slider = editorInput({
        field: "codecQuality",
        type: "range",
        value: draft.codecQualityStep,
        min: 1,
        max: 5,
        className: "ts-slider",
      });
      slider.id = fieldId("codecQuality");
      slider.step = "1";
      const output = createElement("output", "ts-details__quality-value", qualityText(draft.codecQualityStep));
      output.htmlFor = slider.id;
      const bandwidth = createElement(
        "div",
        "ts-information-row ts-codec-bandwidth",
      );
      renderCodecBandwidth = () => {
        bandwidth.textContent = nt("channel.edit.audio.codec.bandwidth", {
          bandwidth: channelCodecBandwidth(draft.codec, draft.codecQuality),
        });
      };
      renderCodecBandwidth();
      slider.addEventListener("input", () => {
        draft.codecQualityTouched = true;
        draft.codecQualityStep = integerValue(slider.value, 1);
        output.textContent = qualityText(draft.codecQualityStep);
      });
      slider.addEventListener("change", () => {
        draft.codecQualityTouched = true;
        draft.codecQuality = qualityFromStep(draft.codecQualityStep);
        renderCodecBandwidth();
      });
      const qualityControl = createElement("div", "ts-details__quality-control");
      qualityControl.append(slider, output);
      qualityCard.append(editorOption("channel.edit.audio.quality.title", qualityControl));
      qualityCard.append(bandwidth);
      accordionItem.append(qualityCard);
    }

    const moderationFields = ["neededTalkPower"].filter(canEdit);
    if (moderationFields.length) {
      const moderation = editorWidget("universal.moderation", true);
      for (const field of moderationFields) {
        const input = editorInput({
          field,
          type: "number",
          value: field === "neededJoinPower" ? draft.neededJoinPower : draft.neededTalkPower,
          min: field === "neededJoinPower" ? 0 : -100,
          className: "ts-input ts-input-number",
        });
        input.id = fieldId(field);
        input.addEventListener("input", () => {
          draft[field] = integerValue(input.value, 0);
        });
        const row = createElement("div");
        row.append(editorOption(
          "channel.edit.moderation." + (field === "neededJoinPower" ? "join_power" : "talk_power") + ".title",
          input,
          nt("channel.edit.moderation." + (field === "neededJoinPower" ? "join_power" : "talk_power") + ".information"),
        ));
        moderation.append(addAdvanced(row));
      }
      accordionItem.append(moderation);
    }

    const typeFields = ["permanent", "semiPermanent", "isDefault", "deleteDelay"].filter(canEdit);
    if (typeFields.length) {
      const typeCard = editorWidget("universal.type");
      const type = document.createElement("select");
      type.className = "ts-input ts-select-native";
      type.id = fieldId("channelType");
      type.dataset.channelEditField = "channelType";
      for (const option of channelTypeOptions(data, permissions)) {
        const node = document.createElement("option");
        node.value = option.id;
        node.textContent = channelTypeLabel(option.id);
        node.selected = option.id === draft.channelType;
        type.append(node);
      }
      const typeInfo = createElement("div", "ts-information-row", channelTypeInformation(draft.channelType));
      const defaultRow = createElement("div");
      const deleteDelayRow = createElement("div");
      const updateTypeRows = () => {
        typeInfo.textContent = channelTypeInformation(draft.channelType);
        defaultRow.hidden = draft.channelType !== "permanent";
        deleteDelayRow.hidden = draft.channelType !== "temporary";
        updatePasswordVisibility();
      };
      type.addEventListener("change", () => {
        draft.channelType = CHANNEL_TYPE_OPTIONS.some(option => option.id === type.value)
          ? type.value
          : "temporary";
        updateTypeRows();
      });
      typeCard.append(editorOption("universal.type", type), typeInfo);

      if (canEdit("isDefault")) {
        const isDefault = editorCheckbox("isDefault", draft.isDefault);
        isDefault.input.id = fieldId("isDefault");
        isDefault.input.addEventListener("change", () => {
          draft.isDefault = isDefault.input.checked;
          updatePasswordVisibility();
        });
        defaultRow.append(
          editorOption("channel.edit.default_channel.title", isDefault.wrapper),
          createElement("div", "ts-information-row", nt("channel.edit.default_channel.information")),
        );
        typeCard.append(addAdvanced(defaultRow));
      }
      if (canEdit("deleteDelay")) {
        const delay = editorInput({
          field: "deleteDelay",
          type: "number",
          value: draft.deleteDelay,
          min: 0,
          className: "ts-input ts-input-number",
        });
        delay.id = fieldId("deleteDelay");
        delay.addEventListener("input", () => { draft.deleteDelay = Math.max(0, integerValue(delay.value, 0)); });
        deleteDelayRow.append(
          editorOption("channel.edit.delete_delay.title", delay),
          createElement("div", "ts-information-row", nt("channel.edit.delete_delay.information")),
        );
        typeCard.append(addAdvanced(deleteDelayRow));
      }
      updateTypeRows();
      accordionItem.append(typeCard);
    }

    const maxUserFields = [
      "maxClients",
      "maxClientsUnlimited",
      "maxFamilyClients",
      "maxFamilyClientsUnlimited",
      "maxFamilyClientsInherited",
    ].filter(canEdit);
    if (maxUserFields.length) {
      const maxUsers = editorWidget("server.edit.max_users.title");
      if (canEdit("maxClientsUnlimited") || canEdit("maxClients")) {
        const unlimited = editorCheckbox("maxClientsUnlimited", draft.maxClientsUnlimited);
        const maximum = editorInput({
          field: "maxClients",
          type: "number",
          value: draft.maxClients,
          min: 0,
          className: "ts-input ts-input-number",
        });
        unlimited.input.id = fieldId("maxClientsUnlimited");
        maximum.id = fieldId("maxClients");
        const maximumRow = createElement("div");
        const sync = () => {
          draft.maxClientsUnlimited = unlimited.input.checked;
          maximum.disabled = draft.maxClientsUnlimited || !canEdit("maxClients");
          maximumRow.hidden = draft.maxClientsUnlimited;
        };
        unlimited.input.addEventListener("change", sync);
        maximum.addEventListener("input", () => { draft.maxClients = Math.max(0, integerValue(maximum.value, 0)); });
        const unlimitedGroup = createElement("div");
        unlimitedGroup.append(addAdvanced(editorOption("channel.edit.max_users.unlimited", unlimited.wrapper)));
        maximumRow.append(
          editorOption("server.edit.max_users", maximum),
          createElement("div", "ts-information-row", nt("channel.edit.max_users.information")),
        );
        if (canEdit("maxClients")) {
          unlimitedGroup.append(addAdvanced(maximumRow));
        }
        sync();
        maxUsers.append(unlimitedGroup);
      }
      if (canEdit("maxFamilyClientsUnlimited") || canEdit("maxFamilyClientsInherited")) {
        const unlimited = editorCheckbox("maxFamilyClientsUnlimited", draft.maxFamilyClientsUnlimited);
        const inherited = editorCheckbox("maxFamilyClientsInherited", draft.maxFamilyClientsInherited);
        const maximum = editorInput({
          field: "maxFamilyClients",
          type: "number",
          value: draft.maxFamilyClients,
          min: 0,
          className: "ts-input ts-input-number",
        });
        unlimited.input.id = fieldId("maxFamilyClientsUnlimited");
        inherited.input.id = fieldId("maxFamilyClientsInherited");
        maximum.id = fieldId("maxFamilyClients");
        const maximumRow = createElement("div");
        const inheritedRow = createElement("div");
        const sync = () => {
          draft.maxFamilyClientsUnlimited = unlimited.input.checked;
          draft.maxFamilyClientsInherited = !unlimited.input.checked && inherited.input.checked;
          inherited.input.disabled = draft.maxFamilyClientsUnlimited;
          maximum.disabled = draft.maxFamilyClientsUnlimited ||
            draft.maxFamilyClientsInherited ||
            !canEdit("maxFamilyClients");
          inheritedRow.hidden = draft.maxFamilyClientsUnlimited;
          maximumRow.hidden = draft.maxFamilyClientsUnlimited || draft.maxFamilyClientsInherited;
        };
        unlimited.input.addEventListener("change", sync);
        inherited.input.addEventListener("change", sync);
        maximum.addEventListener("input", () => {
          draft.maxFamilyClients = Math.max(0, integerValue(maximum.value, 0));
        });
        const group = createElement("div");
        if (canEdit("maxFamilyClientsUnlimited")) {
          group.append(addAdvanced(editorOption(
            "channel.edit.max_users.family.unlimited",
            unlimited.wrapper,
          )));
        }
        if (canEdit("maxFamilyClientsInherited")) {
          inheritedRow.append(addAdvanced(editorOption(
            "channel.edit.max_users.family.inherit",
            inherited.wrapper,
          )));
          group.append(inheritedRow);
        }
        if (canEdit("maxFamilyClients")) {
          maximumRow.append(
            editorOption("channel.edit.max_users.family.title", maximum),
            createElement("div", "ts-information-row", nt("channel.edit.max_users.family.information")),
          );
          group.append(addAdvanced(maximumRow));
        }
        sync();
        maxUsers.append(group);
      }
      accordionItem.append(maxUsers);
    }

    if (canEdit("storageQuota") && capabilities.fileTransfer) {
      const transfer = editorWidget("filetransfer.title");
      const quota = editorInput({
        field: "storageQuota",
        type: "number",
        value: draft.storageQuota,
        min: -1,
        max: 0xffffffff,
        className: "ts-input ts-input-number",
      });
      quota.id = fieldId("storageQuota");
      quota.addEventListener("input", () => { draft.storageQuota = integerValue(quota.value, -1); });
      const unit = createElement("span", "ts-details__input-unit", "MiB");
      transfer.append(addAdvanced(editorOption(
        "server.edit.filetransfer.quota.storage",
        quota,
        nt("channel.edit.quota.storage.information"),
      )));
      transfer.querySelector(".ts-option-row")?.append(unit);
      accordionItem.append(transfer);
    }

    accordion.append(majorSection, accordionItem);
    settingsCard.append(accordion);
    readability.append(settingsCard);
    root.append(scroll);

    const { footer, cancel, save, status } = editorActions();
    cancel.dataset.channelEditorCancel = "";
    save.dataset.channelEditorSave = "";
    root.append(footer);

    const setPending = value => {
      pending = value;
      root.toggleAttribute("aria-busy", value);
      for (const control of root.querySelectorAll("input, textarea, select, button")) {
        if (value) {
          control.dataset.channelEditorWasDisabled = String(control.disabled);
          control.disabled = true;
        } else {
          control.disabled = control.dataset.channelEditorWasDisabled === "true";
          delete control.dataset.channelEditorWasDisabled;
        }
      }
      save.textContent = value ? t("saving") : nt("settings.save_options");
    };

    const closeEditor = () => {
      if (!channelEditor) return false;
      const channel = channelEditor.channel;
      const editorPermissions = channelEditor.permissions;
      channelEditor = null;
      resolvedHost.dispatchEvent(new CustomEvent("tsdetailseditorclose", { bubbles: true }));
      renderChannel(channel, editorPermissions);
      return true;
    };

    cancel.addEventListener("click", () => {
      if (pending) return;
      channelEditorFeedback = "";
      closeEditor();
    });

    save.addEventListener("click", async () => {
      if (pending) return;
      let normalized;
      try {
        normalized = normalizeChannelEditDraft(draft, permissions, { passwordTouched });
      } catch (error) {
        status.textContent = error instanceof Error && error.message
          ? error.message
          : t("editFailed");
        status.classList.add("is-error");
        return;
      }
      const changed = changedChannelEditFields(data, normalized);
      if (!Object.keys(changed).length) {
        channelEditorFeedback = "";
        closeEditor();
        return;
      }
      if (typeof onChannelEdit !== "function") {
        channelEditorFeedback = t("editFailed");
        closeEditor();
        return;
      }

      status.textContent = "";
      status.classList.remove("is-error");
      setPending(true);
      try {
        const result = await onChannelEdit({
          target: { kind: "channel", id: data.id },
          channelEdit: changed,
          value: changed,
        });
        const propertyErrors = Array.isArray(result?.channelEditResult?.propertyErrors)
          ? result.channelEditResult.propertyErrors
          : [];
        if (result && typeof result === "object" && result.error && !result.reported && !propertyErrors.length) {
          throw new Error(String(result.error));
        }
        channelEditorFeedback = "";
      } catch (error) {
        channelEditorFeedback = error instanceof Error && error.message
          ? error.message
          : t("editFailed");
      } finally {
        setPending(false);
        closeEditor();
      }
    });

    channelEditor = {
      root,
      channel: data,
      permissions,
      draft,
    };
    updateHost(resolvedHost, root);
    resolvedHost.dispatchEvent(new CustomEvent("tsdetailseditoropen", {
      bubbles: true,
      detail: { target: { kind: "channel", id: data.id } },
    }));
    focusEditorField(root, "");
    return true;
  }

  function focusEditorField(root, field) {
    requestAnimationFrame(() => {
      const target = field
        ? root.querySelector('[data-channel-edit-field="' + field + '"]')
        : root.querySelector("[data-channel-edit-field]");
      target?.focus({ preventScroll: true });
      target?.select?.();
    });
  }

  function detailLayout(kind, data, label) {
    const root = createElement(
      "section",
      "ts-details tsv-item-view tsv-view-transparent ts-details--" + kind,
    );
    root.dataset.kind = kind;
    root.dataset.item = String(data.uid ?? data.id ?? "");
    root.setAttribute("aria-label", t(label));
    let tooltip = null;
    const ensureTooltip = () => {
      tooltip ??= createNativeTooltip();
      return tooltip;
    };
    const hideTooltip = () => tooltip?.hide();
    const scheduleTooltip = target => ensureTooltip().schedule(target);
    const bindTooltip = (target, content, { role = "img" } = {}) => {
      const value = String(content || "").trim();
      if (!target || !value) return;
      target.dataset.tooltip = value;
      target.removeAttribute("aria-hidden");
      target.setAttribute("aria-label", value);
      if (role) {
        target.setAttribute("role", role);
        target.tabIndex = 0;
      } else {
        target.removeAttribute("role");
        target.removeAttribute("tabindex");
      }
      target.addEventListener("mouseenter", () => scheduleTooltip(target));
      target.addEventListener("mouseleave", hideTooltip);
      target.addEventListener("focusin", () => scheduleTooltip(target));
      target.addEventListener("focusout", hideTooltip);
      target.addEventListener("blur", hideTooltip);
    };
    root.addEventListener("tsdetailsdispose", () => tooltip?.dispose(), { once: true });
    const scroll = createElement("div", "ts-details__scroll");
    const content = createElement("div", "ts-details__readability");
    scroll.append(content);
    root.append(scroll);
    return { root, content, bindTooltip, hideTooltip };
  }

  function infoTile(icon, title, lines) {
    const tile = createElement("div", "ts-details__info-tile");
    const fields = createElement("div", "ts-details__info-lines");
    const visible = lines.filter(([, value]) => value != null && value !== "");
    visible.forEach(([name, value, accessory], index) => {
      const lane = createElement("div", "ts-details__info-line");
      if (name) lane.append(createElement("span", "ts-details__info-label", t(name) + ": "));
      if (index === 0 || accessory) lane.append(createElement("span", "ts-details__info-value", String(value)));
      else lane.append(document.createTextNode(String(value)));
      if (accessory) lane.append(document.createTextNode(" · "), createIcon(accessory));
      fields.append(lane);
    });
    tile.append(createIcon(icon), fields);
    return tile;
  }

  function compactField(data, permissions, kind, field, maxLength, caption, options = {}) {
    const allowed = canView(permissions, kind === "member" ? "client" : "channel", field, options.aliases);
    if (!allowed) return createPermissionNote(t(options.denied || "channelDescriptionDenied"));
    if (kind === "member" && canEditField(kind, field, data.id, permissions)) return createInlineEditor({
      kind, id: data.id, field, value: data[field], label: t(field), emptyLabel: t(caption), maxLength,
      multiline: options.multiline, required: options.required,
      className: options.className,
    });
    const value = textValue(data[field]);
    return createElement("p", "ts-details__compact-value" + (value ? "" : " is-empty"), value || t(caption));
  }

  function renderChannel(channel, permissions = {}) {
    const data = channel ?? {};
    currentChannel = data;
    currentChannelPermissions = permissions;
    if (channelEditor && String(channelEditor.channel?.id) === String(data.id)) {
      channelEditor.channel = data;
      channelEditor.permissions = permissions;
      if (resolvedHost.firstElementChild !== channelEditor.root) {
        updateHost(resolvedHost, channelEditor.root);
      }
      return channelEditor.root;
    }
    const isSpacer = data.isSpacer === true || Boolean(parseChannelSpacer(data.name));
    const { root, content, bindTooltip } = detailLayout("channel", data, "channelDetailsLabel");
    const { hero, summary } = createHero("channel", data, {
      resolveIconUrl,
      resolveBannerUrl,
      serverId,
    });
    const compactTopic = createElement("div", "ts-details__compact-topic");
    compactTopic.append(compactField(data, permissions, "channel", "topic", 255, "noTopic", {
      aliases: CHANNEL_PERMISSION_ALIASES.topic, denied: "topicDenied",
    }));
    summary.append(compactTopic);
    content.append(hero);

    const description = createElement("section", "ts-details__compact-description");
    description.setAttribute("aria-label", t("description"));
    description.append(compactField(data, permissions, "channel", "description", 8192, "noDescription", {
      aliases: CHANNEL_PERMISSION_ALIASES.description, multiline: true,
    }));
    content.append(description);
    if (channelEditorFeedback) {
      content.append(createElement(
        "div",
        "ts-details__edit-status is-error ts-details__editor-feedback",
        channelEditorFeedback,
      ));
    }

    if (canEditField("channel", "name", data.id, permissions)) {
      const name = compactField(data, permissions, "channel", "name", 40, "channelFallback", {
        aliases: [], required: true, className: "ts-details__compact-name",
      });
      content.append(name);
    }

    const stats = createElement("section", "ts-details__info-strip");
    stats.setAttribute("aria-label", t("information"));
    const conversations = Array.isArray(data.conversation) ? data.conversation : [];
    const capacityModel = globalThis.TeamSpeakChannelCapacity;
    const capacityState = capacityModel
      ? capacityModel.describeChannelCapacity(data, capacityModel.countChannelOccupants(conversations))
      : null;
    const capacityText = capacityModel
      ? capacityModel.formatChannelCapacity(capacityState, {
        unlimited: t("unlimited"),
        inherited: t("inherited"),
      })
      : null;
    if (!isSpacer) {
      const connectedCount = capacityText?.users ?? memberCount(conversations) ?? 0;
      stats.append(infoTile("server_info_users", "", [
        ["users", connectedCount],
        ["subchannels", data.subchannelCount ?? 0],
      ]));
      const codec = codecName(data.codec);
      const quality = starQuality(data.codecQuality);
      stats.append(infoTile("audio_input", "", [
        ["quality", quality?.label],
        ["codec", codec, channelVoiceIsEncrypted(data) ? "lock" : undefined],
      ]));
    }
    const channelType = isSpacer
      ? "spacer"
      : data.permanent
        ? "permanent"
        : data.semiPermanent
          ? "semiPermanent"
          : "temporary";
    const flags = [
      data.isDefault && t("default"),
      data.passwordProtected && t("passwordProtected"),
      data.neededTalkPower > 0 && t("moderated"),
    ].filter(Boolean);
    const tooltips = [
      data.id != null && format("channelId", { id: data.id }),
      data.neededTalkPower != null && t("neededTalkPower") + ": " + data.neededTalkPower,
    ];
    const full = infoTile("mode_info", tooltips.filter(Boolean).join("\n"), [
      ["type", t(channelType)], ["flags", flags.join(", ") || t("none")],
    ]);
    bindTooltip(full.firstElementChild, tooltips.filter(Boolean).join("\n"));
    stats.append(full);
    content.append(stats);
    return updateHost(resolvedHost, root);
  }

  function memberDescriptionField(data, permissions, editor) {
    if (!canView(permissions, "client", "description", CLIENT_PERMISSION_ALIASES.description)) {
      return createPermissionNote(t("clientDescriptionDenied"));
    }
    const placeholder = nt("universal.no_description");
    // Original: ts-textarea with paddingTextRegion, shown as an "input as text".
    const field = createElement("div", "ts-textarea-inner tsv-server-info-topic-banner padding ts-details__compact-topic");
    if (editor) {
      const input = createElement("textarea", "ts-details__member-description");
      input.dataset.memberDescription = "";
      input.setAttribute("aria-label", t("description"));
      input.placeholder = placeholder;
      input.maxLength = 200;
      input.rows = 2;
      input.value = editor.value;
      input.readOnly = editor.pending;
      input.addEventListener("input", () => {
        editor.value = input.value;
        if (editor.error) {
          editor.error = "";
          const status = input.closest(".tsv-client-info")?.querySelector(".ts-details__edit-status");
          if (status) status.textContent = "";
        }
      });
      input.addEventListener("keydown", event => {
        if (event.key === "Escape" && !event.isComposing) {
          event.stopPropagation();
          editor.cancel();
        }
      });
      field.append(input);
      return field;
    }
    if (editor === undefined && canEditField("member", "description", data.id, permissions)) {
      field.append(createInlineEditor({
        kind: "member", id: data.id, field: "description", value: data.description,
        label: t("description"), emptyLabel: placeholder, maxLength: 200,
        className: "expandable-input ts-input-as-text",
      }));
      return field;
    }
    const value = textValue(data.description);
    const box = createElement("div", "expandable-input ts-input-as-text" + (value ? "" : " placeholder"));
    box.append(createElement("p", "", value || placeholder));
    field.append(box);
    return field;
  }

  function memberAvatarStack(data) {
    // Original ts-avatar: portrait background, talking layer and a masked avatar image.
    const stack = createElement("div",
      "client tsv-icon tsv-icon-stack tsv-detail-info-topic-image tsv-icon-xlarge tsv-show-animated-icon ts-details__summary-avatar");
    const inner = createElement("div", "tsv-icon tsv-item-icon-stack");
    const needsTalkPower = data.needsTalkPower === true;
    const portrait = createIcon(
      needsTalkPower ? "client_detailed_voiceless" : "client_detailed_normal",
      "tsv-icon " +
        (needsTalkPower
          ? "tsv-icon-client-detailed-voiceless"
          : "tsv-icon-client-detailed-normal") +
        " tsv-icon-portrait ts-details__summary-icon ts-details__summary-base-icon",
      needsTalkPower ? "client-detailed-voiceless" : "client-detailed-normal",
    );
    const talking = createIcon("client_detailed_talking", "tsv-icon tsv-icon-client-detailed-talking tsv-icon-portrait ts-details__summary-icon ts-details__summary-talking-icon", "client-detailed-talking");
    const avatar = createElement("div", "tsv-magnify tsv-scale tsv-avatar ts-details__summary-status-icon");
    avatar.style.mask = "url(/images/icons/client_detailed_mask.svg) center center / no-repeat";
    avatar.style.webkitMask = "url(/images/icons/client_detailed_mask.svg) center center / no-repeat";
    const avatarUrl = memberAvatarUrl(data);
    const placeholder = createIcon("client_detailed_placeholder", "tsv-icon tsv-avatar single-frame tsv-icon-no-animation tsv-icon-client-detailed-placeholder", "client-detailed-placeholder");
    if (avatarUrl) {
      const image = createImage("ts-details__summary-image", avatarUrl);
      image.hidden = true;
      const reveal = () => {
        image.hidden = false;
        placeholder.hidden = true;
        stack.classList.add("has-image");
      };
      image.addEventListener("load", reveal, { once: true });
      image.addEventListener("error", () => image.remove(), { once: true });
      avatar.append(placeholder, image);
      // The image may already be complete when a cached avatar is assigned
      // before the load listener is attached.
      if (image.complete && image.naturalWidth > 0) reveal();
      else if (image.complete) image.remove();
    } else {
      avatar.append(placeholder);
    }
    inner.append(portrait, talking, avatar);
    stack.append(inner);
    if (data.isChannelCommander === true) stack.classList.add("channel-commander");
    if (data.talking === true || data.isWhispering === true) stack.classList.add("is-talking");
    if (data.isWhispering === true) stack.classList.add("is-whispering");
    return stack;
  }

  function memberGroupItems(data, permissions) {
    // Original order: the channel group first when it differs from the server default,
    // then regular server groups except the default one, sorted by sort id then id.
    const choices = permissions?.groups;
    const option = (list, id) => (Array.isArray(list) ? list : [])
      .find(item => item && String(item.id) === String(id));
    const info = (list, id) => (Array.isArray(list) ? list : [])
      .find(item => item && typeof item === "object" && String(item.id) === String(id)) || null;
    const items = [];
    const canUnassignServer = permissions?.actions?.includes("unassignServerGroup") === true;
    const canSetChannel = choices?.canResetChannelGroup === true ||
      permissions?.actions?.includes("setChannelGroup") === true;
    const channelGroup = mergeGroupDisplay(
      option(choices?.channel, data.channelGroupId),
      info(data.channelGroupDetails, data.channelGroupId),
    );
    if (channelGroup && data.channelGroupId && String(data.channelGroupId) !== String(data.defaultChannelGroup ?? "")) {
      items.push({
        kind: "channel",
        id: "channel_" + channelGroup.id,
        entry: channelGroup,
        removable: canSetChannel,
        defaultChannelGroupId: choices?.defaultChannelGroupId ?? data.defaultChannelGroup,
      });
    }
    const defaultServerGroup = String(data.defaultServerGroup ??
      (Array.isArray(choices?.server) ? choices.server.find(item => item?.isDefault)?.id : undefined) ?? "");
    const numeric = value => /^\d+$/.test(String(value ?? ""));
    const serverItems = (Array.isArray(data.serverGroups) ? data.serverGroups : []).map((id, index) => {
      const choice = option(choices?.server, id);
      const entry = mergeGroupDisplay(choice, info(data.serverGroupDetails, id)) ??
        { id: String(id), name: String(id) };
      // The native row only offers removal when the actor may remove this assignment.
      const removable = canUnassignServer &&
        Boolean(choice && choice.selected === true && choice.allowed === true);
      return { kind: "server", id: String(entry.id ?? id), entry, index, removable };
    }).filter(item => {
      const type = item.entry.type;
      return (type === undefined || type === null || Number(type) === 1) && item.id !== defaultServerGroup;
    });
    const rank = item => BigInt(numeric(item.entry.sortId) ? item.entry.sortId : "0");
    serverItems.sort((left, right) => {
      if (rank(left) !== rank(right)) return rank(left) < rank(right) ? -1 : 1;
      const a = BigInt(numeric(left.id) ? left.id : "0");
      const b = BigInt(numeric(right.id) ? right.id : "0");
      return a !== b ? (a < b ? -1 : 1) : left.index - right.index;
    });
    items.push(...serverItems);
    return items;
  }

  function memberGroupList(items, bindTooltip, onRemove) {
    // Original ts-list of ts-list-simple-cell rows.
    const list = createElement("div", "tsv-client-info-groups ts-details__member-group-list");
    const root = createElement("div", "ts-list-root");
    for (const item of items) {
      const entry = item.entry || {};
      const row = createElement("li", "tsv-item tsv-item-active-secondary ts-details__member-group-row");
      row.dataset.groupId = String(item.id);
      row.dataset.groupKind = item.kind;
      const container = createElement("div", "tsv-item-container tsv-action");
      const content = createElement("div", "tsv-item-content");
      const iconBox = createElement("div", "icon-container");
      const name = groupLabel(entry) || String(item.id);
      const iconUrl = safeMediaUrl(entry.iconUrl ?? entry.icon_url ?? entry.image);
      if (iconUrl) {
        const image = createImage("tsv-icon tsv-icon-primary client-group-icon ts-details__group-icon", iconUrl, name);
        image.loading = "lazy";
        iconBox.append(image);
      } else {
        iconBox.append(createIcon("groups", "tsv-icon tsv-icon-primary ts-details__group-icon", "group"));
      }
      const text = createElement("div", "tsv-item-text tsv-flex-grow");
      const label = createElement("div", "tsv-text-truncate ts-details__group-name", name);
      label.title = name;
      text.append(label);
      if (item.kind === "channel") {
        text.append(createElement("span", "tsv-item-badge-count ts-details__group-kind", nt("universal.channel_groups")));
      }
      content.append(iconBox, text);
      container.append(content);
      row.append(container);
      if (item.removable && typeof onRemove === "function") {
        // Original ts-button accessory: decline icon, no visible label.
        const accessory = createElement("div", "tsv-item-accessory");
        const button = createElement("div", "tsv-button tsv-action-subtle-destructive tsv-button-plain tsv-button-has-image");
        button.setAttribute("role", "button");
        button.tabIndex = 0;
        const stack = createElement("div", "tsv-icon tsv-icon-stack");
        const itemStack = createElement("div", "tsv-icon tsv-item-icon-stack");
        itemStack.append(createIcon("item_decline", "tsv-icon", "decline"));
        stack.append(itemStack);
        button.append(stack);
        const requestRemove = event => {
          event.preventDefault();
          event.stopPropagation();
          onRemove(event, item);
        };
        button.addEventListener("click", requestRemove);
        button.addEventListener("contextmenu", requestRemove);
        button.addEventListener("keydown", event => {
          if (event.key !== "Enter" && event.key !== " ") return;
          requestRemove(event);
        });
        accessory.append(button);
        row.append(accessory);
      }
      row.append(createElement("div", "tsv-item-highlight"));
      root.append(row);
    }
    list.append(root);
    return list;
  }

  // The original quota API reports MiB and TSSlider runs with step 1. Values below
  // 100 MiB are converted to KiB first, so small month counters snap to whole KiB
  // (432 Bytes -> 0, 1.21 KiB -> 1).
  function quotaSliderState(usedBytes, quotaBytes) {
    const toUnit = bytes => (bytes < 100 * 1024 * 1024 ? bytes / 1024 : bytes / 1024 / 1024);
    const value = toUnit(Math.max(0, Number(usedBytes) || 0));
    const limit = Math.max(value, quotaBytes === null ? 0 : toUnit(Math.max(0, Number(quotaBytes) || 0)));
    // round_clamp(value, 0, max, 1): nearest whole step, capped at floor(max).
    const snapped = Math.floor(limit);
    let actual = 0;
    if (value > 0) {
      if (value >= snapped) actual = snapped;
      else {
        const base = Math.floor(value);
        actual = value - base < 0.5 ? base : base + 1;
      }
    }
    return { actual, max: Math.max(limit, 0) };
  }

  function quotaMeter(usedBytes, quotaBytes) {
    const { actual, max } = quotaSliderState(usedBytes, quotaBytes);
    const percent = max > 0 ? (actual / max) * 100 : 0;
    const slider = createElement("div", "ts-slider");
    const input = createElement("input", "ts-slider-hidden");
    input.type = "number";
    input.readOnly = true;
    input.tabIndex = -1;
    // Marks slot (TSSlider renders the fallback slot body as an empty div).
    slider.append(input, createElement("div"));
    slider.append(createElement("div", "ts-slider-track overlay ts-slider-track-fill"));
    const placeholder = createElement("div", "ts-slider-track");
    placeholder.append(createElement("div", "ts-slider-segment ts-slider-segment-placeholder"));
    // The value track is revealed by a two-stop mask ending at value / max.
    // The original uses the legacy -webkit-linear-gradient; current Chromium only
    // honours the standard gradient syntax, so the same stops are written both ways.
    const mask = `linear-gradient(to right, #fff ${percent - 0.01}%, rgba(1,1,1,0.2) ${percent + 0.01}%)`;
    const fill = createElement("div", "ts-slider-track");
    fill.style.setProperty("-webkit-mask-image", mask);
    fill.style.setProperty("mask-image", mask);
    fill.style.setProperty("-webkit-mask-repeat", "no-repeat");
    const segment = createElement("div", "ts-slider-segment");
    const value = createElement("div", "ts-slider-segment-value ts-slider-segment-value-on");
    value.style.background = "linear-gradient(to right, rgb(21, 169, 251), rgb(251, 22, 201))";
    value.style.backgroundOrigin = "border-box";
    segment.append(value);
    fill.append(segment);
    slider.append(placeholder, fill);
    return slider;
  }

  // The web channel re-renders the details view on live updates, so UI state that the
  // original keeps in the Vue instance has to survive DOM replacement.
  const memberQuotaExpanded = new Set();

  function memberTransferQuota(data) {
    // Original TSTransferQuotaInfo for the own client: the body only exists while expanded.
    const card = createElement("div", "ts-card ts-widget ts-transfer-quota-outer ts-widget-break ts-details__transfer-quota");
    const expander = createElement("div", "ts-expander collapsed");
    expander.tabIndex = 0;
    expander.setAttribute("role", "button");
    expander.setAttribute("aria-expanded", "false");
    expander.append(
      createElement("span", "label", nt("filetransfer.quota.title")),
      createIcon("item_expand", "tsv-icon ts-expander-chevron tsv-icon-item-expand", "item-expand"),
    );
    const uploaded = data.monthBytesUploaded;
    const downloaded = data.monthBytesDownloaded;
    const known = value => value !== undefined && value !== null && value !== "" && Number.isFinite(Number(value));
    const quotaBytes = mib => Number(mib) > 0 ? Number(mib) * 1024 * 1024 : null;
    const buildBody = () => {
      const info = createElement("div", "ts-transfer-quota-info");
      if (known(uploaded) || known(downloaded)) {
        const usage = (labelKey, icon, used, quotaMiB) => {
          const row = createElement("div", "tsv-flex-start");
          row.append(createIcon(icon, "tsv-icon", icon));
          row.append(createElement("p", "padding", nt(labelKey) + ":"));
          const quota = quotaBytes(quotaMiB);
          const text = formatTransferBytes(used) + (quota ? " / " + formatTransferBytes(quota) : "");
          row.append(createElement("p", "", text));
          const slider = quotaMeter(known(used) ? used : 0, quota);
          return [row, slider];
        };
        info.append(createElement("div"));
        info.append(createElement("div", "ts-flex center padding-vert", nt("filetransfer.quota.monthly")));
        info.append(...usage("filetransfer.upload", "upload", uploaded, data.serverUploadQuotaMiB));
        info.append(...usage("universal.download", "download", downloaded, data.serverDownloadQuotaMiB));
      } else {
        const pending = createElement("div");
        pending.append(createElement("span", "tsv-flex-center", nt("filetransfer.quota.loading")));
        info.append(pending);
      }
      return info;
    };
    let body = null;
    const quotaKey = String(data.id ?? "");
    const toggle = () => {
      const expanded = expander.classList.toggle("collapsed") === false;
      if (expanded) {
        memberQuotaExpanded.add(quotaKey);
        body = body ?? buildBody();
        card.append(body);
      } else if (body) {
        memberQuotaExpanded.delete(quotaKey);
        body.remove();
        body = null;
      }
      expander.setAttribute("aria-expanded", String(expanded));
    };
    expander.addEventListener("click", toggle);
    expander.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });
    card.append(expander);
    if (memberQuotaExpanded.has(quotaKey)) {
      expander.classList.remove("collapsed");
      expander.setAttribute("aria-expanded", "true");
      body = buildBody();
      card.append(body);
    }
    return card;
  }

  function memberInfoGrid(data, bindTooltip) {
    // Original tsv-server-info-grid: connection tile and location tile.
    const grid = createElement(
      "div",
      "ts-card ts-widget full no-padding transparent tsv-server-info-grid no-big-card ts-details__info-strip",
    );
    const localDate = seconds => Number(seconds) > 0 ? new Date(Number(seconds) * 1000).toLocaleString() : "";
    const connectedSeconds = Number(data.lastConnected) > 0
      ? Number(data.lastConnected)
      : Number.isFinite(Number(data.connectedMs)) && Number(data.connectedMs) >= 0
        ? Math.floor(Date.now() / 1000) - Math.floor(Number(data.connectedMs) / 1000)
        : 0;
    const tile = (icon, nativeName, lines) => {
      const item = createElement("div", "tsv-server-info-grid-item ts-details__info-tile");
      item.append(createIcon(icon, "tsv-icon", nativeName));
      const single = createElement("div", "tsv-server-info-grid-item-single ts-details__info-lines");
      single.append(...lines);
      item.append(single);
      return item;
    };
    const value = (text, tip) => {
      const span = createElement("span", "ts-details__info-value", text);
      // Text values keep their inline semantics; the tooltip is hover and focus only.
      if (tip) bindTooltip(span, tip, { role: null });
      return span;
    };
    const unfocused = (...children) => {
      const span = createElement("span", "unfocused ts-details__info-label");
      span.append(...children);
      return span;
    };

    const title = createElement("div", "title ts-details__info-line");
    title.append(unfocused(nt("universal.connected") + ": "));
    title.append(value(
      formatRelativeTimeAgo(connectedSeconds) || nt("universal.unknown"),
      localDate(connectedSeconds),
    ));
    const subtitle = createElement("div", "subtitle ts-details__info-line");
    // "First Connection: {date}" keeps the date inside the label span, like the original i18n tag.
    const [firstPrefix = "", firstSuffix = ""] = nt("server.client_list.copy.connection.first.with_date", { date: "\u0000" }).split("\u0000");
    subtitle.append(unfocused(
      firstPrefix,
      value(formatRelativeTimeAgo(data.createdAt) || nt("universal.unknown"), localDate(data.createdAt)),
      firstSuffix,
    ));
    grid.append(tile("server_connect", "server-connect", [title, subtitle]), createElement("div", "tsv-server-info-grid-item-spacer"));

    const country = textValue(data.country ?? data.location).toUpperCase();
    const locationTitle = createElement("div", "title tsv-flex tsv-client-info-location ts-details__info-line");
    const locationLabel = unfocused(nt("client.info.location") + ":");
    locationLabel.classList.add("tsv-mar-r-minimal");
    locationTitle.append(locationLabel);
    const countryName = /^[A-Z]{2}$/.test(country) ? formatRegionName(country, locale) : "";
    if (countryName) {
      const flag = createElement("span", "tsv-icon ts-server-tree-group-icon tsv-mar-r-minimal");
      flag.style.backgroundImage = 'url("/images/countries/' + country + '.svg")';
      locationTitle.append(flag);
    }
    locationTitle.append(value(countryName || nt("universal.unknown")));
    const total = createElement("div", "subtitle ts-details__info-line");
    total.append(unfocused(nt("client.info.total_connections.with_count", {
      count: Number(data.totalConnections) > 0 ? Number(data.totalConnections) : 0,
    })));
    grid.append(tile("globe", "globe", [locationTitle, total]));
    return grid;
  }

  function renderParsedStatusText(value) {
    const fragment = document.createDocumentFragment();
    for (const part of parseStatusSubtitle(value)) {
      if (part.type === "url") {
        const link = createElement("a", "ts-parsed-text-content-link", part.text);
        link.href = part.href;
        link.rel = "noreferrer noopener";
        fragment.append(link);
      } else if (part.type === "emoji") {
        fragment.append(createElement(
          "span",
          "ts-parsed-text-content-emoji",
          part.unicode || part.text,
        ));
      } else {
        fragment.append(document.createTextNode(part.text));
      }
    }
    return fragment;
  }

  function renderClientStatusCell(entry, client, permissions, bindTooltip) {
    const item = createElement(
      "li",
      ["tsv-item", entry.class].filter(Boolean).join(" "),
    );
    item.dataset.statusId = entry.id;
    if (entry.key) item.dataset.statusKey = entry.key;
    if (entry.kind) item.dataset.statusKind = entry.kind;

    const container = createElement("div", "tsv-item-container");
    if (entry.isSelectable) container.classList.add("tsv-action");
    if (entry.subtitle !== undefined && entry.subtitle !== null) {
      container.classList.add("tsv-item-multiline");
    }

    const content = createElement("div", "tsv-item-content");
    const iconContainer = createElement("div", "icon-container");
    iconContainer.append(createIcon(entry.icon, "tsv-icon-primary"));
    const text = createElement("div", "tsv-item-text tsv-flex-grow");
    text.append(createElement("div", "tsv-text-truncate", entry.displayName));
    content.append(iconContainer, text);
    container.append(content);

    if (entry.subtitle !== undefined && entry.subtitle !== null) {
      const subtitleContent = createElement("div", "tsv-item-content");
      const subtitleClasses = [
        "tsv-item-text-additional",
        "tsv-text-truncate",
        "parsed-text-render",
        ...(entry.subtitleClasses || []),
      ].filter(Boolean);
      const subtitle = createElement("div", subtitleClasses.join(" "));
      subtitle.append(renderParsedStatusText(entry.subtitle));
      subtitleContent.append(subtitle);
      container.append(subtitleContent);
    }
    item.append(container);

    if (entry.accessoryButton) {
      const accessory = createElement("div", "tsv-item-accessory");
      const iconStack = createElement("div", "tsv-icon tsv-icon-stack");
      const itemIconStack = createElement("div", "tsv-icon tsv-item-icon-stack");
      itemIconStack.append(createIcon(entry.accessoryButtonIcon));
      iconStack.append(itemIconStack);
      const button = createElement(
        "div",
        [
          "tsv-button",
          "tsv-button-plain",
          "tsv-button-has-image",
          entry.accessoryButtonClass,
        ].filter(Boolean).join(" "),
      );
      button.append(iconStack);
      bindTooltip(button, entry.accessoryButtonTooltip, { role: null });
      button.addEventListener("click", event => {
        event.stopPropagation();
        if (typeof onGrantTalkPower !== "function") return;
        Promise.resolve(onGrantTalkPower(event, client, permissions)).catch(error => {
          console.error("[details] grant talk power failed", error);
        });
      });
      accessory.append(button);
      item.append(accessory);
    }

    if (entry.isSelectable) {
      item.append(createElement("div", "tsv-item-highlight"));
    }
    return item;
  }

  function memberUserTagCard(data, bindTooltip) {
    const tag = memberUserTag(data);
    if (!tag) return null;
    const section = createElement(
      "div",
      "ts-card ts-widget ts-widget-break full tsv-client-info-groups-container ts-details__member-user-tag",
    );
    const properties = data.properties && typeof data.properties === "object" && !Array.isArray(data.properties)
      ? data.properties
      : {};
    const tokenSource = [data.metaData, properties.metaData]
      .map(value => {
        if (!value) return null;
        if (typeof value === "object") return value;
        try { return JSON.parse(value); } catch { return null; }
      })
      .find(value => typeof value?.myts_token === "string");
    const parsedToken = tokenSource ? parseMytsToken(tokenSource.myts_token) : null;
    if (parsedToken) {
      section.dataset.mytsVerification = "pending";
      const myTeamSpeakId = textValue(data.myTeamSpeakId) ||
        textValue(properties.myteamspeakId);
      void verifyMytsToken(tokenSource.myts_token, {
        tag: parsedToken.tag || tokenSource.tag || tag,
        myTeamSpeakId,
      }).then(result => {
        if (!section.isConnected) return;
        section.dataset.mytsVerification = result.status;
        section.dataset.mytsVerificationSource = result.source || "local";
      }).catch(() => {
        if (section.isConnected) section.dataset.mytsVerification = "invalid";
      });
    }
    section.append(createElement("h5", "", nt("client.info.user_tag")));
    const label = createElement("div", "ts-identifier-label compact tsv-clearance-h-small");
    const value = createElement("div", "value tsv-text-truncate", tag);
    const button = createElement("div", "tsv-button tsv-button-plain tsv-button-has-image");
    button.setAttribute("role", "button");
    button.tabIndex = 0;
    const copyLabel = nt("universal.copy_to_clipboard");
    button.setAttribute("aria-label", copyLabel);
    const stack = createElement("div", "tsv-icon tsv-icon-stack");
    const itemStack = createElement("div", "tsv-icon tsv-item-icon-stack");
    itemStack.append(createIcon("item-copy", "tsv-icon", "item-copy"));
    stack.append(itemStack);
    button.append(stack);
    bindTooltip(button, copyLabel, { role: null });
    const markCopied = () => {
      value.classList.remove("copied");
      void value.offsetWidth;
      value.classList.add("copied");
      window.setTimeout(() => value.classList.remove("copied"), 300);
    };
    const fallbackCopy = () => {
      const area = document.createElement("textarea");
      area.value = tag;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      try {
        if (document.execCommand("copy")) markCopied();
      } finally {
        area.remove();
      }
    };
    const copy = () => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(tag).then(markCopied, fallbackCopy);
      } else {
        fallbackCopy();
      }
    };
    button.addEventListener("click", event => {
      event.stopPropagation();
      copy();
    });
    button.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      copy();
    });
    label.append(value, button);
    section.append(label);
    return section;
  }

  function renderMember(client, permissions = {}, editor) {
    const data = client ?? {};
    const properties = data.properties && typeof data.properties === "object" && !Array.isArray(data.properties)
      ? data.properties
      : {};
    const { root, content, bindTooltip } = detailLayout("member", data, "clientDetailsLabel");
    // Original root: div.tsv-view.tsv-server-info.tsv-client-info
    root.classList.add("tsv-view", "tsv-server-info", "tsv-client-info");
    root.querySelector(".ts-details__scroll")?.classList.add("tsv-view", "tsv-scroll-area-v", "tsv-clearance");
    content.classList.add("tsv-readability", "ts-widget-container");

    // Banner card with the avatar and the description.
    const banner = createElement("div", "ts-details__hero ts-details__hero--member");
    banner.classList.add("ts-card", "ts-widget", "ts-widget-break", "full", "no-padding", "tsv-client-banner");
    banner.dataset.clientId = String(data.id ?? "");
    const avatarUrl = memberAvatarUrl(data);
    if (avatarUrl) {
      const background = createElement("div", "ts-details__avatar-banner");
      background.classList.add("tsv-client-avatar-banner");
      background.style.backgroundImage = 'url("' + avatarUrl.replaceAll('"', "%22") + '")';
      banner.classList.add("has-avatar-banner");
      banner.append(background);
    } else {
      const defaultBanner = createElement("div", "ts-details__default-banner tsv-server-info-default-banner");
      defaultBanner.append(createIcon("teamspeak_logo", "ts-details__default-banner-icon tsv-server-info-default-banner-icon", "teamspeak-logo"));
      banner.append(defaultBanner);
    }
    const summary = createElement("div", "ts-details__summary tsv-detail-info-topic");
    summary.append(memberAvatarStack(data));
    summary.append(memberDescriptionField(data, permissions, editor));
    banner.append(summary);
    content.append(banner);

    const badges = visualBadgeEntries(data);
    if (badges.length) {
      const section = createElement("div",
        "ts-card ts-widget ts-widget-break full tsv-client-badge-showcase tsv-client-info-groups-container ts-details__badges");
      section.append(createElement("h5", "", nt("client.info.badges.title")));
      const list = createElement("div", "ts-badges ts-details__badge-list");
      for (const badge of badges) {
        const image = createImage("ts-details__badge", badge.url, badge.title);
        if (badge.title) image.title = badge.title;
        list.append(image);
      }
      section.append(list);
      if (editor) {
        section.append(createElement("div", "tsv-client-badge-showcase-edit", nt("client.info.badges.information")));
      }
      content.append(section);
    }

    const userTagCard = memberUserTagCard(data, bindTooltip);
    if (userTagCard) content.append(userTagCard);

    // Original: a non-own client without a myTeamSpeak id explains why contacts fail.
    const isSelf = data.isSelf === true;
    if (!isSelf && data.hasMyTeamSpeak === false) {
      content.append(createElement("div",
        "ts-card ts-widget ts-widget-break full tsv-client-myts-info-fallback ts-details__member-note",
        nt("chat.error.need_myts_account_for_contact_request")));
    }

    if (clientProperty(data, properties, "isPrioritySpeaker")) {
      const card = createElement("div", "ts-card ts-widget full priority-speaker");
      const row = createElement("div", "ts-align-row");
      const icon = createElement("span", "tsv-icon ts-client-priority-speaker");
      icon.append(createIcon("audio_input"));
      row.append(icon, createElement("h5", "", nt("client.info.priority_speaker.title")));
      card.append(
        row,
        createElement("span", "ts-card-subtitle", nt("client.info.priority_speaker.information")),
      );
      content.append(card);
    }

    const statusEntries = clientStatusEntries(data, permissions, {
      isMuted,
      localStatus,
      language: locale,
      translate: nt,
    });
    if (statusEntries.length) {
      const section = createElement(
        "div",
        "ts-card ts-widget ts-widget-break full tsv-client-info-groups-container ts-client-info-status",
      );
      section.append(createElement("h5", "", nt("universal.status")));
      const list = createElement("div", "tsv-scroll-area ts-simple-card tsv-no-padding");
      list.append(...statusEntries.map(entry =>
        renderClientStatusCell(entry, data, permissions, bindTooltip)));
      section.append(list);
      content.append(section);
    }

    const choices = permissions?.groups;
    const groups = createElement("div",
      "ts-card ts-widget ts-widget-break full tsv-client-info-groups-container ts-details__member-groups");
    const heading = createElement("h5", "", nt("universal.groups"));
    if (typeof onGroups === "function" && [choices?.server, choices?.channel].some(list => list?.some(item => item.allowed))) {
      const add = createElement("button",
        "tsv-button tsv-item-action ts-server-group-add tsv-button-plain tsv-button-has-image ts-details__group-add");
      add.type = "button";
      add.setAttribute("aria-label", t("manageGroups"));
      add.title = t("manageGroups");
      const stack = createElement("div", "tsv-icon tsv-icon-stack");
      const itemStack = createElement("div", "tsv-icon tsv-item-icon-stack");
      itemStack.append(createIcon("add", "tsv-icon", "add"));
      stack.append(itemStack);
      add.append(stack);
      const openGroups = event => {
        event.stopPropagation();
        onGroups(event, data, choices);
      };
      add.addEventListener("click", openGroups);
      add.addEventListener("contextmenu", event => {
        event.preventDefault();
        openGroups(event);
      });
      heading.append(add);
    }
    groups.append(heading);
    const canViewGroups = canView(permissions, "client", "serverGroups", CLIENT_PERMISSION_ALIASES.serverGroups) &&
      canView(permissions, "client", "channelGroup", CLIENT_PERMISSION_ALIASES.channelGroupId);
    if (canViewGroups) {
      const items = memberGroupItems(data, permissions);
      const channelItems = items.filter(item => item.kind === "channel");
      const serverItems = items.filter(item => item.kind === "server");
      const removeGroup = typeof onRemoveGroup === "function"
        ? (event, item) => onRemoveGroup(event, data, permissions, item)
        : null;
      if (channelItems.length) groups.append(memberGroupList(channelItems, bindTooltip, removeGroup));
      if (serverItems.length) groups.append(memberGroupList(serverItems, bindTooltip, removeGroup));
      if (!items.length) groups.append(createElement("div", "tsv-client-myts-info-fallback", nt("client.info.groups.empty")));
    } else {
      groups.append(createElement("div", "tsv-client-myts-info-fallback", t("groupsDenied")));
    }
    content.append(groups);

    // Original: the transfer quota card is only shown for the own client.
    let memberGrid;
    if (editor) {
      const actions = editorActions();
      actions.cancel.dataset.memberEditorCancel = "";
      actions.save.dataset.memberEditorSave = "";
      actions.cancel.disabled = actions.save.disabled = editor.pending;
      actions.status.textContent = editor.error;
      if (editor.pending) {
        root.setAttribute("aria-busy", "true");
        actions.save.textContent = t("saving");
      }
      actions.cancel.addEventListener("click", editor.cancel);
      actions.save.addEventListener("click", editor.save);
      root.append(actions.footer);
    } else {
      if (isSelf) content.append(memberTransferQuota(data));
      memberGrid = memberInfoGrid(data, bindTooltip);
      content.append(memberGrid);
    }

    const footer = createElement("div", "tsv-server-info-footer ts-details__meta");
    const uidLine = createElement("div", "title");
    const uid = createElement("span", "", nt("client.unique_identifier.short.with_id", {
      id: textValue(data.uid ?? properties.uniqueIdentifier),
    }));
    bindTooltip(uid, nt("client.info.advanced_tooltip", {
      clientId: data.id ?? "",
      databaseId: properties.databaseId ?? data.databaseId ?? data.dbId ?? "",
    }), { role: null });
    uidLine.append(uid);
    const versionLine = createElement("div", "title");
    const rawVersion = textValue(data.version);
    const buildSuffix = rawVersion.indexOf(" [");
    const simpleVersion = buildSuffix >= 0 ? rawVersion.slice(0, buildSuffix) : rawVersion;
    const version = [simpleVersion, data.platform].filter(Boolean).join(" \u2022 ");
    versionLine.append(createElement("span", "", version));
    footer.append(uidLine);
    if (version) footer.append(versionLine);
    content.append(footer);
    return updateHost(resolvedHost, root, memberGrid);
  }

  function setMemberTalking(clientId, talking, whispering = false) {
    const stack = Array.from(resolvedHost.querySelectorAll(".ts-details__hero--member"))
      .find(candidate => candidate.dataset.clientId === String(clientId))
      ?.querySelector(".ts-details__summary-avatar");
    if (!stack) return false;
    stack.classList.toggle("is-talking", talking === true || whispering === true);
    stack.classList.toggle("is-whispering", whispering === true);
    return true;
  }

  function startChannelEdit(field) {
    if (!currentChannel || !canEditChannel(currentChannelPermissions)) return false;
    if (!channelEditor && !renderChannelEditor(currentChannel, currentChannelPermissions)) return false;
    if (field) focusEditorField(channelEditor.root, field);
    return true;
  }

  function cancelEdit() {
    const channelCancel = resolvedHost.querySelector("[data-channel-editor-cancel]");
    if (channelCancel) {
      channelCancel.click();
      return true;
    }
    const inlineCancel = resolvedHost.querySelector(".ts-details__edit-field.is-editing .ts-details__edit-cancel");
    inlineCancel?.click();
    return Boolean(inlineCancel);
  }

  function isChannelEditing() {
    return channelEditor !== null;
  }

  return {
    renderChannel,
    renderMember,
    setMemberTalking,
    startChannelEdit,
    cancelEdit,
    isChannelEditing,
  };
}
