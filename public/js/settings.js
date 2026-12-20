import { treeMemberIcons, treeStylePreview } from "./tree-member-appearance.js";
import { normalizeTransferPreferences, TRANSFER_DEFAULTS } from "./transfer-preferences.js";
import { videoSettingsMarkup, setupVideoSettings } from "./video-settings.js";
import {
  comboFromEvent,
  formatBindingDisplay,
  keybindSettingsMarkup,
  setupKeybindSettings,
} from "./keybind-settings.js";
import { dbToGain, notificationSoundForNativePair } from "./notification-sounds.js";
import {
  markdownHelpSyntax,
  normalizeIgnoredUsers,
  renderMarkdownHelpPage,
} from "./markdown-help.js";
import {
  IGNORED_USERS_TRANSLATION_KEYS,
  createIgnoredUsersModel,
} from "./settings-ignored-users.js";
import {
  AUDIO_DEVICE_ROLE,
  audioDeviceRoleIsAvailable,
  createAudioDeviceDirectory,
} from "./audio-devices.js";
import {
  AUDIO_FLOW,
  AUDIO_SETTING_KEYS,
  AudioSettingsModel,
} from "./audio-settings-model.js";
import {
  resolveMissingHotkeyAccess,
  setupPttHotkeyEditor,
} from "./ptt-hotkey-editor.js";
import {
  ABOUT_LATEST_CHANGELOG,
  ABOUT_RUNTIME,
  ABOUT_SOCIAL_LINKS,
  ABOUT_UPDATE_MIN_DURATION_MS,
  HIDE_WINDOW_MODES,
  hideWindowMinimumWidth,
  hideWindowModeFromPreferenceValue,
  hideWindowModeRequiresConfirmation,
  hideWindowPreferencesFromMode,
  hideWindowPreferenceValueFromMode,
  normalizeHideWindowMode,
  updateCheckRemainingDelay,
} from "./settings-os-about-model.js";
import {
  INSTALLED_LANGUAGES,
  SIDEBAR_ICON_VIEW_MODE,
  getDisplaySizePreview,
  getLanguageOption,
  languageRequiresRestartDialog,
  languageWillChange,
  migrateAppearanceSettings,
  normalizeLanguage,
  normalizeSidebarIconViewMode,
} from "./appearance-settings-model.js";
import { renderChatMarkdown } from "./chat-tools.js";
import {
  loadUserThemeRegistry,
  normalizeUserThemeRegistry,
  resolveUserTheme,
} from "./user-themes.js";
import {
  clearTrustedHosts,
  isTrustedExternalUrl,
  readTrustedHosts,
  removeTrustedHost,
} from "./trusted-hosts.js";
import {
  accountSettingsMarkup,
  setupAccountSettings,
} from "./account-settings.js";
import {
  loadAndRepairWhisperReceiveMode,
  normalizeWhisperReceiveMode,
  receiveModeFromStorageEvent,
  WHISPER_RECEIVE_MODE,
  WHISPER_RECEIVE_STORAGE_KEY,
  whisperReceiveModeSegmentKey,
  writeWhisperReceiveMode,
} from "./whisper-receive-mode.js";
import {
  BOOKMARK_STORAGE_KEY,
  bookmarksForIdentity,
  readBookmarkStore,
} from "./identity-bookmarks.js";

export const SETTING_KEYS = Object.freeze({
  clientsBeforeChannels: "settings.appearance.server.show.clients_before_channels",
  showUserBadges: "settings.appearance.server.show.badges",
  showCountryFlags: "settings.appearance.server.show.flags",
  highlightContacts: "settings.appearance.server.show.contact_highlight",
  showChannelBanners: "settings.appearance.server.show.channel.banner",
  channelBackground: "settings.appearance.server.show.channel.bg",
  showCommanderAsLamp: "settings.appearance.server.show.channel.commander",
  chatUse24Hour: "settings.chat.timestamp.format.24",
  chatShowModeration: "settings.chat.filter.moderation",
  chatToolbarVisibility: "settings.chat.text_edit.toolbar_visibility",
  chatContactAlphabetical: "settings.chat.contacts.sort",
  chatShowOfflineContacts: "settings.chat.contacts.show_offline",
  chatGroupOfflineContacts: "settings.chat.contacts.group_offline",
  chatRichText: "settings.chat.text_edit.rich_text",
  chatMermaidAutoload: "settings.chat.text_edit.mermaid_autoload",
  chatAutoOpenIncoming: "settings.chat.direct.auto_open",
  chatAutoAcceptDirect: "settings.chat.server.direct.auto_accept",
  chatUseHistory: "settings.chat.history",
  chatAutoDownloadImages: "settings.chat.auto_download_images",
  notificationDevice: "settings.notifications.device",
  notificationVolume: "settings.notifications.volume",
  notificationPokeSound: "settings.notifications.poke_sound",
  notificationChannelSwitchSound: "settings.notifications.channel_switch_sound",
  notificationEventFeed: "settings.notifications.event_feed",
  osAutoStart: "settings.os.windows.auto_start",
  osHideWindow: "settings.os.windows.hide_in_taskbar.mode",
  osMinimizeToTray: "application.minimize_to_tray",
  osIgnoreExitRequest: "application.ignore_exit_request",
  osFlashOnPoke: "settings.os.windows.flash.on_poke",
  osFlashOnMessage: "settings.os.windows.flash.on_message",
  osMuteOnLock: "settings.os.windows.locked.mute_microphone",
  videoOpenH264: "settings.video.codec.h264.openh264",
  videoHardwareAcceleration: "settings.video.codec.hw_accel",
  captureDevice: "settings.audio.capture_device",
  playbackDevice: "settings.audio.playback_device",
  pushToTalk: "settings.audio.push_to_talk",
  pttReleaseDelay: "settings.audio.push_to_talk.release_delay",
  vadEnabled: "settings.audio.vad",
  vadMode: "settings.audio.vad.mode",
  vadLevel: "settings.audio.vad.level",
  automaticMicEnable: "settings.audio.microphone.auto_enable",
  reactivatePreviousTarget: "settings.audio.microphone.reactivate_previous_target",
  automaticGainControl: "settings.audio.processing.gain",
  denoise: "settings.audio.processing.denoise",
  denoiserLevel: "settings.audio.processing.denoise.level",
  typingSuppression: "settings.audio.processing.typing",
  echoCancellation: "settings.audio.processing.echo_reduction",
  echoReductionLevel: "settings.audio.processing.echo_reduction.level",
  comfortNoise: "settings.audio.processing.comfort_noise",
  comfortNoiseLevel: "settings.audio.processing.comfort_noise.level",
  opusFecSend: "settings.dev.loss_resilience.opus_fec_send",
  opusFecRecovery: "settings.dev.loss_resilience.opus_fec_recovery",
  opusDeepPlc: "settings.dev.loss_resilience.opus_deep_plc",
  adaptiveJitterDepth: "settings.dev.loss_resilience.adaptive_jitter_depth",
});

export const SETTING_VALUES = Object.freeze({
  toolbarVisibility: Object.freeze(["inactive", "dynamic", "always-visible"]),
  mermaidAutoload: Object.freeze(["never", "only-simple"]),
  playbackDevices: Object.freeze([""]),
  notificationDevices: Object.freeze(["voice", "", "none"]),
  hideWindowModes: HIDE_WINDOW_MODES,
  vadModes: Object.freeze(["automatic", "volume_gate", "hybrid"]),
  pttReleaseDelays: Object.freeze(["0", "100", "300", "500"]),
});

export function normalizeNotificationDevicePreference(value) {
  if (value === "default_device" || value === "browser_default") return "";
  if (value === "playback_device") return "voice";
  if (value === "voice" || value === "" || value === "none") return value;
  return typeof value === "string" && value.length > 0
    ? value
    : SETTINGS_DEFAULTS[SETTING_KEYS.notificationDevice];
}

export const SETTINGS_CATEGORY_SIDEBAR_BREAKPOINT = 900;

const SETTINGS_VIEW_SIZE_CATEGORIES = Object.freeze([
  Object.freeze({ width: 0, className: "tsv-view-size-category-h-compressed" }),
  Object.freeze({ width: 440, className: "tsv-view-size-category-h-minimal" }),
  Object.freeze({ width: 800, className: "tsv-view-size-category-h-small" }),
  Object.freeze({ width: 1000, className: "tsv-view-size-category-h-regular" }),
  Object.freeze({ width: 1200, className: "tsv-view-size-category-h-large" }),
  Object.freeze({ width: 1400, className: "tsv-view-size-category-h-xlarge" }),
  Object.freeze({ width: 1800, className: "tsv-view-size-category-h-xxlarge" }),
]);

export function settingsActivityAction(isOpen) {
  return isOpen === true ? "close" : "open";
}

export function settingsViewSizeCategory(clientWidth) {
  const width = Number(clientWidth);
  if (!Number.isFinite(width) || width < 0) {
    return SETTINGS_VIEW_SIZE_CATEGORIES[0].className;
  }
  for (let index = SETTINGS_VIEW_SIZE_CATEGORIES.length - 1; index >= 0; index -= 1) {
    const category = SETTINGS_VIEW_SIZE_CATEGORIES[index];
    if (category.width < width) return category.className;
  }
  return SETTINGS_VIEW_SIZE_CATEGORIES[0].className;
}

export function settingsCategoriesInSidebar(viewportWidth, explicitInSidebar) {
  if (typeof explicitInSidebar === "boolean") return explicitInSidebar;
  const width = Number(viewportWidth);
  return Number.isFinite(width) && width < SETTINGS_CATEGORY_SIDEBAR_BREAKPOINT;
}

export function settingsSidebarCloseVisible(inSidebar) {
  return inSidebar === true;
}

export function settingsOperatingSystemVisible(
  platform = globalThis.window?.os,
  navigatorPlatform = globalThis.navigator?.userAgentData?.platform ||
    globalThis.navigator?.platform,
) {
  const detected = String(platform || navigatorPlatform || "").trim().toLowerCase();
  return detected === "win32" ||
    detected === "win64" ||
    detected === "windows" ||
    detected.startsWith("windows ");
}

export function settingsPageAvailable(
  page,
  platform = globalThis.window?.os,
  navigatorPlatform = globalThis.navigator?.userAgentData?.platform ||
    globalThis.navigator?.platform,
) {
  return page !== "os" || settingsOperatingSystemVisible(platform, navigatorPlatform);
}

export function notificationSystemSettingsVisible(platform = globalThis.window?.os) {
  const detected = String(
    platform ||
    globalThis.navigator?.userAgentData?.platform ||
    globalThis.navigator?.platform ||
    globalThis.navigator?.userAgent ||
    "",
  ).toLowerCase();
  return !detected.includes("mac");
}

export function notificationContextAction({ isSubevent = false, hasAdvanced = false, isAdvanced = false } = {}) {
  if (!isSubevent && !hasAdvanced) return null;
  if (isSubevent || isAdvanced) {
    return Object.freeze({
      disabled: true,
      icon: "empty",
      labelKey: "universal.no_actions",
      showAdvanced: false,
    });
  }
  return Object.freeze({
    disabled: false,
    icon: "notificationExpand",
    labelKey: "universal.show.advanced",
    showAdvanced: true,
  });
}

export function notificationPlaybackRoute(preference, voiceDeviceId = "") {
  const normalized = normalizeNotificationDevicePreference(preference);
  if (normalized === "none") return Object.freeze({ play: false, sinkId: null });
  if (normalized === "") return Object.freeze({ play: true, sinkId: "" });
  if (normalized === "voice") {
    const selected = String(voiceDeviceId || "");
    return Object.freeze({
      play: true,
      sinkId: selected === "browser_default" || selected === "default_device"
        ? ""
        : selected,
    });
  }
  return Object.freeze({ play: true, sinkId: normalized });
}

export function transferNumberAllowsDraft(input, draft) {
  const minimum = Number(input.min);
  const disableText = input.dataset?.disableValue;
  const disableValue = disableText === undefined || disableText === ""
    ? null
    : Number(disableText);
  const allowNegative = minimum < 0 || (disableValue !== null && disableValue < 0);
  const sign = allowNegative ? "^-?" : "^";
  const number = input.dataset?.integer === "true" ? "\\d*$" : "\\d*[.,]?\\d*$";
  return new RegExp(sign + number).test(draft);
}

export function transferNumberDraftWidth(draft) {
  return ("00" + draft).length + "ch";
}

const OS_HIDE_WINDOW_OPTIONS = Object.freeze([
  Object.freeze({ value: "default", label: "osNever", icon: "checkboxTick" }),
  Object.freeze({ value: "minimize", label: "osMinimize", icon: "chatPoke" }),
  Object.freeze({ value: "this-is-crazy", label: "osClose", icon: "osWarning" }),
  Object.freeze({ value: "you-did-what", label: "osBoth", icon: "osWarning" }),
]);

export const SETTINGS_DEFAULTS = Object.freeze({
  [SETTING_KEYS.clientsBeforeChannels]: true,
  [SETTING_KEYS.showUserBadges]: true,
  [SETTING_KEYS.showCountryFlags]: false,
  [SETTING_KEYS.highlightContacts]: true,
  [SETTING_KEYS.showChannelBanners]: true,
  [SETTING_KEYS.channelBackground]: true,
  [SETTING_KEYS.showCommanderAsLamp]: true,
  [SETTING_KEYS.chatUse24Hour]: true,
  [SETTING_KEYS.chatShowModeration]: true,
  [SETTING_KEYS.chatToolbarVisibility]: "always-visible",
  [SETTING_KEYS.chatContactAlphabetical]: true,
  [SETTING_KEYS.chatShowOfflineContacts]: true,
  [SETTING_KEYS.chatGroupOfflineContacts]: true,
  [SETTING_KEYS.chatRichText]: true,
  [SETTING_KEYS.chatMermaidAutoload]: "only-simple",
  [SETTING_KEYS.chatAutoOpenIncoming]: true,
  [SETTING_KEYS.chatAutoAcceptDirect]: false,
  [SETTING_KEYS.chatUseHistory]: false,
  [SETTING_KEYS.chatAutoDownloadImages]: false,
  [SETTING_KEYS.notificationDevice]: "voice",
  [SETTING_KEYS.notificationVolume]: -23,
  [SETTING_KEYS.osAutoStart]: false,
  [SETTING_KEYS.osHideWindow]: "default",
  [SETTING_KEYS.osMinimizeToTray]: false,
  [SETTING_KEYS.osIgnoreExitRequest]: false,
  [SETTING_KEYS.osFlashOnPoke]: true,
  [SETTING_KEYS.osFlashOnMessage]: true,
  [SETTING_KEYS.osMuteOnLock]: false,
  [SETTING_KEYS.videoOpenH264]: true,
  [SETTING_KEYS.videoHardwareAcceleration]: true,
  [SETTING_KEYS.notificationPokeSound]: true,
  [SETTING_KEYS.notificationChannelSwitchSound]: true,
  [SETTING_KEYS.notificationEventFeed]: true,
  [SETTING_KEYS.captureDevice]: "",
  [SETTING_KEYS.playbackDevice]: "",
  [SETTING_KEYS.pushToTalk]: false,
  [SETTING_KEYS.pttReleaseDelay]: 0,
  [SETTING_KEYS.vadEnabled]: true,
  [SETTING_KEYS.vadMode]: "automatic",
  [SETTING_KEYS.vadLevel]: -30,
  [SETTING_KEYS.automaticMicEnable]: false,
  [SETTING_KEYS.reactivatePreviousTarget]: true,
  [SETTING_KEYS.automaticGainControl]: true,
  [SETTING_KEYS.denoise]: false,
  [SETTING_KEYS.denoiserLevel]: 1,
  [SETTING_KEYS.typingSuppression]: false,
  [SETTING_KEYS.echoCancellation]: false,
  [SETTING_KEYS.echoReductionLevel]: 0,
  [SETTING_KEYS.comfortNoise]: false,
  [SETTING_KEYS.comfortNoiseLevel]: -60,
  [SETTING_KEYS.opusFecSend]: true,
  [SETTING_KEYS.opusFecRecovery]: true,
  [SETTING_KEYS.opusDeepPlc]: true,
  [SETTING_KEYS.adaptiveJitterDepth]: true,
});

export const SETTINGS_CHANGE_EVENT = "tsweb:setting-change";
export const SETTINGS_READY_EVENT = "tsweb:settings-ready";
export const REMOTE_APPS_SETTINGS_STORAGE_KEY = "tsweb.settings.remoteApps.v1";
export const REMOTE_APPS_DOCUMENTATION_URL =
  "https://community.teamspeak.com/t/teamspeak-remote-apps/23250";
export const REMOTE_APPS_PORT = Object.freeze({
  minimum: 1025,
  maximum: 65535,
  default: 5899,
});
export const REMOTE_APPS_DEFAULTS = Object.freeze({
  enabled: true,
  port: REMOTE_APPS_PORT.default,
  allowLanAccess: false,
  apps: Object.freeze([]),
  authRequests: Object.freeze([]),
  failedToStart: false,
});

export function remoteAppsPortIsValid(value) {
  if (typeof value === "number") {
    return Number.isInteger(value) &&
      value >= REMOTE_APPS_PORT.minimum &&
      value <= REMOTE_APPS_PORT.maximum;
  }
  if (typeof value !== "string") return false;
  const draft = value.trim();
  if (!/^\d+$/.test(draft)) return false;
  const port = Number(draft);
  return Number.isInteger(port) &&
    port >= REMOTE_APPS_PORT.minimum &&
    port <= REMOTE_APPS_PORT.maximum;
}

function normalizedRemoteAppsEntries(value) {
  const entries = [];
  const visit = (candidate, seen) => {
    if (Array.isArray(candidate)) {
      candidate.forEach(item => visit(item, seen));
      return;
    }
    if (!candidate || typeof candidate !== "object" || seen.has(candidate)) return;
    seen.add(candidate);
    const looksLikeEntry = [
      "identifier",
      "id",
      "name",
      "displayName",
      "description",
      "detailText",
      "image",
      "allowed",
    ].some(key => Object.hasOwn(candidate, key));
    if (looksLikeEntry) {
      entries.push(candidate);
      return;
    }
    Object.values(candidate).forEach(item => visit(item, seen));
  };
  visit(value, new Set());
  return entries;
}

function normalizeRemoteAppEntry(value, index) {
  const entry = value && typeof value === "object" ? value : {};
  return {
    identifier: String(entry.identifier ?? entry.id ?? "remote-app-" + index),
    name: String(entry.name ?? entry.displayName ?? ""),
    description: String(entry.description ?? entry.detailText ?? ""),
    image: String(entry.image ?? ""),
    allowed: entry.allowed !== false,
  };
}

export function normalizeRemoteAppsSettings(value) {
  const source = value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
  return {
    enabled: typeof source.enabled === "boolean"
      ? source.enabled
      : REMOTE_APPS_DEFAULTS.enabled,
    port: remoteAppsPortIsValid(source.port)
      ? Number(source.port)
      : REMOTE_APPS_DEFAULTS.port,
    allowLanAccess: typeof source.allowLanAccess === "boolean"
      ? source.allowLanAccess
      : REMOTE_APPS_DEFAULTS.allowLanAccess,
    apps: normalizedRemoteAppsEntries(source.apps)
      .map(normalizeRemoteAppEntry),
    authRequests: normalizedRemoteAppsEntries(source.authRequests)
      .map(normalizeRemoteAppEntry),
    failedToStart: source.failedToStart === true,
  };
}

export function readRemoteAppsSettings(storage = globalThis.localStorage) {
  if (!storage || typeof storage.getItem !== "function") {
    return normalizeRemoteAppsSettings(REMOTE_APPS_DEFAULTS);
  }
  try {
    const serialized = storage.getItem(REMOTE_APPS_SETTINGS_STORAGE_KEY);
    if (!serialized) return normalizeRemoteAppsSettings(REMOTE_APPS_DEFAULTS);
    return normalizeRemoteAppsSettings(JSON.parse(serialized));
  } catch {
    return normalizeRemoteAppsSettings(REMOTE_APPS_DEFAULTS);
  }
}

export function writeRemoteAppsSettings(
  value,
  storage = globalThis.localStorage,
) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    storage.setItem(
      REMOTE_APPS_SETTINGS_STORAGE_KEY,
      JSON.stringify(normalizeRemoteAppsSettings(value)),
    );
    return true;
  } catch {
    return false;
  }
}

const AUDIO_SETTINGS_STORAGE_KEY = "tsweb_audio_processing_preferences";
const IGNORED_USERS_STORAGE_KEY = "tsweb_ignored_users";
const SOUND_NOTIFICATIONS_STORAGE_KEY = "soundNotifications";
const MESSAGE_NOTIFICATIONS_STORAGE_KEY = "messageNotifications";
const PERSISTED_AUDIO_SETTING_KEYS = new Set([
  SETTING_KEYS.captureDevice,
  SETTING_KEYS.playbackDevice,
  SETTING_KEYS.pushToTalk,
  SETTING_KEYS.pttReleaseDelay,
  SETTING_KEYS.vadEnabled,
  SETTING_KEYS.vadMode,
  SETTING_KEYS.vadLevel,
  SETTING_KEYS.automaticMicEnable,
  SETTING_KEYS.reactivatePreviousTarget,
  SETTING_KEYS.automaticGainControl,
  SETTING_KEYS.denoise,
  SETTING_KEYS.denoiserLevel,
  SETTING_KEYS.typingSuppression,
  SETTING_KEYS.echoCancellation,
  SETTING_KEYS.echoReductionLevel,
  SETTING_KEYS.comfortNoise,
  SETTING_KEYS.comfortNoiseLevel,
  SETTING_KEYS.opusFecSend,
  SETTING_KEYS.opusFecRecovery,
  SETTING_KEYS.opusDeepPlc,
  SETTING_KEYS.adaptiveJitterDepth,
]);

function createLocalIgnoredUsersAdapter() {
  const readRecords = () => {
    try {
      const value = JSON.parse(localStorage.getItem(IGNORED_USERS_STORAGE_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };
  const connection = {
    userId: "web-local-chat",
    async getIgnoredUsers() {
      return normalizeIgnoredUsers(readRecords()).map(user => ({
        id: user.matrixId || user.id,
        matrixId: user.matrixId,
        displayname: user.displayName,
        server: user.server,
      }));
    },
    async removeIgnoredUser(matrixId) {
      const records = readRecords();
      const target = String(matrixId);
      const removeIndexes = new Set(
        normalizeIgnoredUsers(records)
          .filter(user => user.matrixId === target || user.id === target)
          .map(user => user.sourceIndex),
      );
      if (!removeIndexes.size) return;
      localStorage.setItem(
        IGNORED_USERS_STORAGE_KEY,
        JSON.stringify(records.filter((_, index) => !removeIndexes.has(index))),
      );
    },
  };
  return {
    async getConnections() {
      return [connection];
    },
    async getDefaultHosts() {
      return [];
    },
  };
}

const LEGACY_SETTING_KEYS = Object.freeze({
  [SETTING_KEYS.chatContactAlphabetical]: "settings.chat.contacts.alphabetical",
  [SETTING_KEYS.chatAutoOpenIncoming]: "settings.chat.options.auto_open_incoming",
  [SETTING_KEYS.chatAutoAcceptDirect]: "settings.chat.options.auto_accept_direct",
  [SETTING_KEYS.chatUseHistory]: "settings.chat.options.history",
  [SETTING_KEYS.chatAutoDownloadImages]: "settings.chat.options.auto_download_images",
});

const NOTIFICATION_LOCALE_COPY = Object.freeze({
  zh: Object.freeze({
    "universal.connections": "连接",
    "universal.status": "状态",
    "universal.moderation": "审核",
    "universal.settings": "设置",
    "universal.warnings": "警告",
    "universal.show.advanced": "显示高级",
    "universal.no_actions": "无操作",
    "universal.close": "关闭",
    "universal.listen": "聆听",
    "universal.disabled": "已禁用",
    "universal.enabled": "已启用",
    "universal.channel_chat": "频道聊天",
    "settings.notifications.mode.when_muted": "当扬声器或耳机静音或 AFK 时播放",
    "settings.notifications.advanced.editing.info": "正在编辑此设置的高级选项…",
    "settings.notifications.advanced.close.warning": "如果关闭此部分，所做的任何更改都不会继续有效",
    "settings.notifications.connection.connected": "您已连接到服务器",
    "settings.notifications.connection.disconnected": "您已从服务器断开连接",
    "settings.notifications.connection.connection_failed": "您未能连接到服务器",
    "settings.notifications.messaging.title": "消息",
    "settings.notifications.messaging.received": "您收到了一条消息",
    "settings.notifications.messaging.sent": "您发送了一条消息",
    "settings.notifications.channel_switch.title": "频道切换",
    "settings.notifications.moved.self.out": "您已移至另一个频道",
    "settings.notifications.moved.in": "有人被移至您的频道",
    "settings.notifications.moved.out": "有人被移出您的频道",
    "settings.notifications.status.input_status_changed": "您更改了麦克风状态",
    "settings.notifications.status.output_status_changed": "您更改了扬声器状态",
    "settings.notifications.status.afk.changed": "您更改了离开状态",
    "settings.notifications.status.group_changed": "您分配的权限组已更改",
    "settings.notifications.status.recording_changed": "您频道中的某人正在录音",
    "settings.notifications.moderation.talk_power.self": "您已请求发言权限",
    "settings.notifications.moderation.talk_power.requested": "有人正在请求发言权限",
    "settings.notifications.moderation.current_channel.client_removed.self": "您已被移出频道",
    "settings.notifications.current_channel.client_removed.removed": "有人被从您的频道移除",
    "settings.notifications.settings.server_channel.self": "您更改了频道或服务器的设置",
    "settings.notifications.settings.server_channel": "有人更改了频道或服务器的设置",
    "settings.notifications.whisper.title": "密语",
    "settings.notifications.whisper.received": "有人对您密语",
    "whisper.error.while_muted": "静音或没有发言权限时发送密语",
    "whisper.error.generic": "密语时出错",
    "whisper.error.not_found": "未找到有效的密语目标",
    "settings.whisper.error.invalid_list": "密语列表无效或已损坏",
    "settings.notifications.stream.title": "直播活动",
    "settings.notifications.stream.started": "直播已开始",
    "settings.notifications.stream.stopped": "直播已停止",
    "settings.notifications.call.title": "通话",
    "settings.notifications.call.incoming": "来电",
    "settings.notifications.call.outgoing": "呼出通话",
    "settings.notifications.local_recording.title": "录音",
    "settings.notifications.local_recording.started": "录音已开始",
    "settings.notifications.local_recording.stopped": "录音已停止",
    "settings.notifications.local_recording.paused": "录音已暂停",
    "settings.notifications.local_recording.resumed": "录音已继续",
    "settings.notifications.warnings.talking_while_muted": "您正在静音状态下发言",
    "error.generic": "发生了错误",
    "server.error.insufficient_permission": "权限不足错误",
    "settings.notifications.self.connected": "已连接到服务器",
    "settings.notifications.self.disconnected": "已从服务器断开连接",
    "settings.notifications.self.lost_connection": "服务器连接已丢失",
    "settings.notifications.self.text.from.client": "您收到了一条来自客户端的文本消息",
    "settings.notifications.self.text.from.channel": "您在频道聊天中收到了一条文本消息",
    "settings.notifications.self.text.from.server": "您在服务器聊天中收到了一条文本消息",
    "settings.notifications.messenger.incoming.msg.first": "您收到了一条新的全局消息",
    "settings.notifications.messenger.incoming.msg.follow_up": "您收到了一条后续全局消息",
    "settings.notifications.messenger.incoming.invite": "您收到了一个聊天邀请",
    "settings.notifications.self.poke.from.client": "您被戳了一下",
    "settings.notifications.self.text.to.client": "您向一个客户端发送了一条文本消息",
    "settings.notifications.self.text.to.channel": "您向频道聊天发送了一条文本消息",
    "settings.notifications.self.text.to.server": "您向服务器聊天发送了一条文本消息",
    "settings.notifications.messenger.outgoing.msg": "您发送了一条全局消息",
    "settings.notifications.self.switched_channel": "您切换了频道",
    "settings.notifications.self.got_moved": "您已被移至另一个频道",
    "settings.notifications.current_channel.joined": "有人加入了您的频道",
    "settings.notifications.current_channel.moved.in": "有人被移至您的频道",
    "settings.notifications.current_channel.kicked.in": "有人被踢到您的频道",
    "settings.notifications.current_channel.connected": "有人加入了服务器到您的频道",
    "settings.notifications.current_channel.left": "有人离开了您的频道",
    "settings.notifications.current_channel.moved.out": "有人被移出您的频道",
    "settings.notifications.current_channel.kicked.out": "有人被踢出您的频道",
    "settings.notifications.current_channel.disconnected": "您频道中的某人与服务器断开了连接",
    "settings.notifications.current_channel.lost_connection": "您频道中的某人失去了连接",
    "settings.notifications.self.capture.activated": "麦克风已激活",
    "settings.notifications.self.capture.deactivated": "麦克风已静音",
    "settings.notifications.self.playback.activated": "声音已激活",
    "settings.notifications.self.playback.deactivated": "已静音",
    "settings.notifications.self.afk.away": "您已离开",
    "settings.notifications.self.afk.back": "您回来了",
    "settings.notifications.self.group.channel.changed": "您的频道组已更改",
    "settings.notifications.self.group.server.assigned": "您被分配了一个服务器组",
    "settings.notifications.self.group.server.revoked": "您被撤销了一个服务器组",
    "settings.notifications.current_channel.recording.started": "您频道中的某人开始录音",
    "settings.notifications.current_channel.recording.stopped": "您频道中的某人停止录音",
    "settings.notifications.self.switched_channel.recording": "你切换到了一个有人在录音的频道",
    "settings.notifications.self.talk_power.granted": "您已被授予发言权限",
    "settings.notifications.self.talk_power.revoked": "您的发言权限被撤销",
    "settings.notifications.current_channel.talk_power.requested": "有人请求了发言权限",
    "settings.notifications.self.got_kicked.channel": "您已被频道踢出",
    "settings.notifications.self.got_kicked.server": "您已被服务器踢出",
    "settings.notifications.self.got_banned": "您已被服务器封禁",
    "settings.notifications.current_channel.kicked.out.server": "您频道中的某人被踢出服务器",
    "settings.notifications.current_channel.banned": "您频道中的某人已被服务器封禁",
    "settings.notifications.self.server.edited": "您编辑了服务器配置",
    "settings.notifications.self.channel.created": "您创建了频道",
    "settings.notifications.self.channel.edited": "您编辑了频道",
    "settings.notifications.self.channel.deleted": "您删除了频道",
    "settings.notifications.self.channel.moved": "您移动了频道",
    "settings.notifications.current_channel.edited": "您的当前频道已被编辑",
  }),
  en: Object.freeze({
    "universal.connections": "Connections",
    "universal.status": "Status",
    "universal.moderation": "Moderation",
    "universal.settings": "Settings",
    "universal.warnings": "Warnings",
    "universal.show.advanced": "Show Advanced",
    "universal.no_actions": "No Actions",
    "universal.close": "Close",
    "universal.listen": "Listen",
    "universal.disabled": "Disabled",
    "universal.enabled": "Enabled",
    "universal.channel_chat": "Channel Chat",
    "settings.notifications.mode.when_muted": "Play when speakers or headphones muted or afk",
    "settings.notifications.advanced.editing.info": "Editing advanced options for this setting…",
    "settings.notifications.advanced.close.warning": "Any changes made won't remain active if you close this section",
    "settings.notifications.connection.connected": "You connected to a server",
    "settings.notifications.connection.disconnected": "You disconnected from a server",
    "settings.notifications.connection.connection_failed": "You failed to connect to a server",
    "settings.notifications.messaging.title": "Messaging",
    "settings.notifications.messaging.received": "You received a message",
    "settings.notifications.messaging.sent": "You sent a message",
    "settings.notifications.channel_switch.title": "Channel Switching",
    "settings.notifications.moved.self.out": "You moved to another channel",
    "settings.notifications.moved.in": "Someone moved to your channel",
    "settings.notifications.moved.out": "Someone moved out of your channel",
    "settings.notifications.status.input_status_changed": "You changed your microphone status",
    "settings.notifications.status.output_status_changed": "You changed your speakers status",
    "settings.notifications.status.afk.changed": "You changed your away status",
    "settings.notifications.status.group_changed": "Your assigned permission group changed",
    "settings.notifications.status.recording_changed": "Someone in your channel is recording",
    "settings.notifications.moderation.talk_power.self": "You have requested Talk Power",
    "settings.notifications.moderation.talk_power.requested": "Someone is requesting Talk Power",
    "settings.notifications.moderation.current_channel.client_removed.self": "You were removed from the channel",
    "settings.notifications.current_channel.client_removed.removed": "Someone was removed from your channel",
    "settings.notifications.settings.server_channel.self": "You changed the settings of a channel or server",
    "settings.notifications.settings.server_channel": "Someone changed the settings of a channel or server",
    "settings.notifications.whisper.title": "Whisper",
    "settings.notifications.whisper.received": "Someone whispers to you",
    "whisper.error.while_muted": "Whisper when muted or no Talk Power",
    "whisper.error.generic": "Errors while whispering",
    "whisper.error.not_found": "No valid whisper targets found",
    "settings.whisper.error.invalid_list": "Invalid or broken whisper list",
    "settings.notifications.stream.title": "Stream Events",
    "settings.notifications.stream.started": "Stream Started",
    "settings.notifications.stream.stopped": "Stream Stopped",
    "settings.notifications.call.title": "Calls",
    "settings.notifications.call.incoming": "Incoming call",
    "settings.notifications.call.outgoing": "Outgoing call",
    "settings.notifications.local_recording.title": "Recording",
    "settings.notifications.local_recording.started": "Recording started",
    "settings.notifications.local_recording.stopped": "Recording stopped",
    "settings.notifications.local_recording.paused": "Recording paused",
    "settings.notifications.local_recording.resumed": "Recording resumed",
    "settings.notifications.warnings.talking_while_muted": "You are talking while being muted",
    "error.generic": "An error occurred",
    "server.error.insufficient_permission": "Insufficient permission error",
    "settings.notifications.self.connected": "Connected to server",
    "settings.notifications.self.disconnected": "Disconnected from server",
    "settings.notifications.self.lost_connection": "Lost connection to server",
    "settings.notifications.self.text.from.client": "You received a text message from a client",
    "settings.notifications.self.text.from.channel": "You received a text message in channel chat",
    "settings.notifications.self.text.from.server": "You received a text message in server chat",
    "settings.notifications.messenger.incoming.msg.first": "You received a new global message",
    "settings.notifications.messenger.incoming.msg.follow_up": "You received a follow-up global message",
    "settings.notifications.messenger.incoming.invite": "You received a chat invite",
    "settings.notifications.self.poke.from.client": "You were poked",
    "settings.notifications.self.text.to.client": "You sent a text message to a client",
    "settings.notifications.self.text.to.channel": "You sent a text message to channel chat",
    "settings.notifications.self.text.to.server": "You sent a text message to server chat",
    "settings.notifications.messenger.outgoing.msg": "You sent a global message",
    "settings.notifications.self.switched_channel": "You switched channels",
    "settings.notifications.self.got_moved": "You were moved to another channel",
    "settings.notifications.current_channel.joined": "Someone joined your channel",
    "settings.notifications.current_channel.moved.in": "Someone was moved to your channel",
    "settings.notifications.current_channel.kicked.in": "Someone was kicked to your channel",
    "settings.notifications.current_channel.connected": "Someone joined the server to your channel",
    "settings.notifications.current_channel.left": "Someone left your channel",
    "settings.notifications.current_channel.moved.out": "Someone was moved out of your channel",
    "settings.notifications.current_channel.kicked.out": "Someone was kicked from your channel",
    "settings.notifications.current_channel.disconnected": "Someone in your channel disconnected from the server",
    "settings.notifications.current_channel.lost_connection": "Someone in your channel lost connection",
    "settings.notifications.self.capture.activated": "Microphone activated",
    "settings.notifications.self.capture.deactivated": "Microphone muted",
    "settings.notifications.self.playback.activated": "Sound activated",
    "settings.notifications.self.playback.deactivated": "Sound muted",
    "settings.notifications.self.afk.away": "You are away",
    "settings.notifications.self.afk.back": "You are back",
    "settings.notifications.self.group.channel.changed": "Your channel group changed",
    "settings.notifications.self.group.server.assigned": "A server group was assigned to you",
    "settings.notifications.self.group.server.revoked": "A server group was revoked from you",
    "settings.notifications.current_channel.recording.started": "Someone in your channel started recording",
    "settings.notifications.current_channel.recording.stopped": "Someone in your channel stopped recording",
    "settings.notifications.self.switched_channel.recording": "You switched to a channel where someone is recording",
    "settings.notifications.self.talk_power.granted": "You were granted Talk Power",
    "settings.notifications.self.talk_power.revoked": "Your Talk Power was revoked",
    "settings.notifications.current_channel.talk_power.requested": "Someone requested Talk Power",
    "settings.notifications.self.got_kicked.channel": "You were kicked from the channel",
    "settings.notifications.self.got_kicked.server": "You were kicked from the server",
    "settings.notifications.self.got_banned": "You were banned from the server",
    "settings.notifications.current_channel.kicked.out.server": "Someone in your channel was kicked from the server",
    "settings.notifications.current_channel.banned": "Someone in your channel was banned from the server",
    "settings.notifications.self.server.edited": "You edited the server configuration",
    "settings.notifications.self.channel.created": "Channel created by you",
    "settings.notifications.self.channel.edited": "Channel edited by you",
    "settings.notifications.self.channel.deleted": "Channel deleted by you",
    "settings.notifications.self.channel.moved": "Channel moved by you",
    "settings.notifications.current_channel.edited": "Your current channel was edited",
  }),
});

const copy = {
  zh: {
    ...NOTIFICATION_LOCALE_COPY.zh,
    transferGeneral: "常规",
    transferLimits: "传输限制",
    transferPreferencesSaveFailed: "无法在此浏览器中保存传输设置。更改仅在当前会话中生效。",
    transferAsk: "总是询问下载位置",
    transferAskInfo: "每次都询问文件保存位置，还是始终保存到下面配置的目录",
    transferAskUnsupported: "下载位置由浏览器管理。",
    transferLocation: "选择下载位置",
    transferLocationCopy: "复制目录名称",
    transferLocationFailure: "无法保存下载目录。",
    transferLocationCopyFailure: "无法复制目录名称。",
    transferLocationCopied: "已复制目录名称。",
    transferUploadLimit: "限制上传速度",
    transferUploadInfo: "是否限制用于上传的带宽",
    transferUploadSpeed: "上传速度限制 (MiB/s)",
    transferDownloadLimit: "限制下载速度",
    transferDownloadInfo: "是否限制用于下载的带宽",
    transferDownloadSpeed: "下载速度限制 (MiB/s)",
    transferConcurrentUploads: "并发上传数",
    transferConcurrentUploadsInfo: "限制每个服务器的并发上传数",
    transferConcurrentDownloads: "并发下载数",
    transferConcurrentDownloadsInfo: "限制每个服务器的并发下载数",
    transferSpeedUnsupported: "传输限速需要支持此功能的网桥。",
    transferDecrease: "减少",
    transferIncrease: "增加",
    serverAppearance: "服务器",
    treeStyle: "树样式",
    treeStyleInfo: "配置服务器树的样式",
    treeDetailed: "详细",
    chatStyle: "样式",
    chatStyleInfo: "配置聊天消息的样式",
    clientsBeforeChannels: "在频道前面显示客户端",
    clientsBeforeChannelsOn: "客户端将在服务器树中的子频道上方排序。",
    clientsBeforeChannelsOff: "客户端将在服务器树中的子频道下方排序。",
    showUserBadges: "显示用户徽章",
    showUserBadgesOn: "徽章将显示在服务器树中的用户旁边。",
    showUserBadgesOff: "点击用户时，徽章将显示在信息窗格中。",
    showCountryFlags: "在客户端上显示国旗",
    showCountryFlagsOn: "国旗将显示在服务器树中的用户旁边。",
    showCountryFlagsOff: "不显示国旗。",
    highlightContacts: "在服务器树中突出显示联系人",
    highlightContactsOn: "联系人将突出显示",
    highlightContactsOff: "联系人不会突出显示。",
    showChannelBanners: "显示频道横幅",
    showChannelBannersOn: "频道横幅将在服务器树中可见。",
    showChannelBannersOff: "频道横幅将在服务器树中隐藏。",
    channelBackground: "显示频道背景",
    channelBackgroundOn: "没有横幅的频道将使用默认背景",
    channelBackgroundOff: "没有横幅的频道不使用背景",
    commanderLamp: "为频道指挥官显示灯图标",
    commanderLampInfo: "为频道指挥官显示不同颜色的灯图标，而不是显示单独的频道指挥官图标。该图标在详细树模式下始终显示。",
    accountTab: "账户", accountManage: "管理", account2faTitle: "双因素身份验证",
    account2faEntryTitle: "身份验证器 OTP", account2faEntryInfo: "使用身份验证器应用程序生成验证码。",
    account2faSetup: "设置", accountSignInTitle: "登录到",
    accountEmail: "电子邮件地址", accountPassword: "密码", accountLogin: "登录",
    accountSignInIntro: "TeamSpeak 账户允许您：",
    accountSignInContacts: "在任何 TeamSpeak 服务器上与您的联系人安全聊天",
    accountSignInSync: "在所有设备上保持书签同步",
    accountNoAccount: "还没有账户？", accountRegister: "立即注册",
    accountShowPassword: "显示密码", accountHidePassword: "隐藏密码",
    accountMyTsRequired: "此功能需要您使用 myTS 账户登录",
    accountBadgesTitle: "徽章", accountBadgesLoginRequired: "向其他用户展示您的成就",
    accountLoginFailed: "电子邮件或密码无效",
    accountEmailPending: "此电子邮件尚未验证，如果您还没有收到该电子邮件，可以点击这里重新发送验证",
    accountServiceUnavailable: "此网页当前未连接 myTS 账户服务。",
    privacyTab: "隐私", videoTab: "视频", chatsTab: "聊天", whispersTab: "密语", notificationsTab: "通知", filesTab: "文件传输", osTab: "操作系统特定", extensionsGroup: "扩展", remoteAppsTab: "远程应用程序", desktopOnly: "此页面可在 TeamSpeak 桌面客户端使用。",
    remoteAppsGlobal: "全局", remoteAppsEnabled: "已启用",
    remoteAppsEnabledInfo: "打开或关闭 TeamSpeak WebSocket 服务器。",
    remoteAppsPort: "端口", remoteAppsPortInfo: "第三方应用程序可以通过此端口连接到 TeamSpeak。",
    remoteAppsAllowLan: "允许局域网访问", remoteAppsComingSoon: "即将推出",
    remoteAppsAllowLanInfo: "我们只接受来自您本地计算机的连接吗？",
    remoteAppsPermissions: "权限请求", remoteAppsPermissionsEmpty: "没有待处理的权限请求",
    remoteAppsInstalled: "应用程序", remoteAppsInstalledEmpty: "没有已注册的应用程序",
    remoteAppsDocumentation: "显示文档",
    remoteAppsStartError: "远程应用程序启动失败。请确保配置的端口在您的系统上未被使用，或更改为其他端口。",
    remoteAppsInvalidPort: "请输入 1025 到 65535 之间的完整端口号。",
    remoteAppsStorageError: "无法在此浏览器中保存远程应用程序设置。更改仅在当前会话中生效。",
    remoteAppsDeny: "拒绝", remoteAppsAllow: "允许", remoteAppsRemove: "删除应用程序",
    remoteAppsUnknownApp: "未知应用程序",
    confirmations: "确认",
    chatPrivacy: "聊天隐私", chatShareServer: "发布当前 TeamSpeak 服务器连接",
    chatShareServerInfo: "启用后，其他人可以看到你当前连接的 TeamSpeak 服务器并加入。",
    chatTyping: "发送输入状态通知", chatTypingInfo: "启用后，其他人可以看到你的输入状态。",
    externalLinks: "外部链接", allowWhitelistMalicious: "允许信任被标记为恶意的网站",
    allowWhitelistMaliciousInfo: "启用后，可以将被标记为潜在恶意的网站标记为可信，请谨慎使用。",
    manageTrusted: "管理受信任网站", manageTrustedInfo: "查看并移除你已标记为受信任的网站。",
    trustedHostsClearAll: "全部清除", trustedHostsEmpty: "尚无受信任网站",
    trustedHostsRemoveConfirm: "确定要从受信任网站中移除 {hostname} 吗？",
    trustedHostsCancel: "取消", trustedHostsRemove: "移除", trustedHostsBack: "返回",
    analytics: "诊断和反馈", moreInformation: "更多信息", analyticsInfo: "我们只为改善未来的 TeamSpeak 使用体验而收集数据，并与可信的第三方合作进行分析，同时维护严格的数据安全和隐私措施。",
    limited: "有限", extended: "扩展", analyticsLimitedInfo: "基本系统信息、客户端启动时间和客户端使用时长。",
    analyticsExtendedInfo: "有限模式中的全部数据、客户端性能和功能使用情况。",
    resetConfirmations: "重置确认",
    resetConfirmationsInfo: "重置所有确认对话框。这意味着再次显示所有确认弹出窗口，即使您之前选择不再看到它们。",
    reset: "重置",
    runtime: "运行环境",
    interfaceLanguage: "界面语言",
    settings: "设置",
    userGroup: "用户",
    applicationGroup: "应用程序",
    informationGroup: "信息",
    identity: "身份",
    identitySummary: "管理用于身份验证和权限分配的数字签名。",
    identityInfo: "身份是 TeamSpeak 服务器用于对您进行身份验证并分配权限的数字签名。您可以创建多个身份并在它们之间切换。",
    identityNickname: "昵称",
    selectIdentity: "选择身份",
    identityPhoneticNickname: "音标昵称",
    identityNicknameInfo: "您的昵称会显示给 TeamSpeak 服务器上的其他用户",
    identityNicknamePlaceholder: "使用身份名称",
    identityPhoneticPlaceholder: "音标昵称",
    identityBookmarks: "书签",
    identityBookmarksEmpty: "未找到相关书签",
    identityName: "身份名称",
    newIdentityPlaceholder: "新身份名称",
    defaultBadge: "默认",
    uniqueIdentifier: "唯一标识符",
    details: "详细信息",
    addIdentity: "添加身份",
    renameIdentity: "重命名身份",
    deleteIdentity: "删除身份",
    makeDefault: "用作默认值",
    importIdentity: "从文件导入身份",
    acceptIdentityName: "确认身份名称",
    cancelIdentityName: "取消重命名",
    identityDeleteWarning: "您确定要删除此身份吗？TeamSpeak 服务器将无法唯一识别您。",
    identityUidInfo: "TeamSpeak 服务器用于唯一识别此身份的标识符。",
    identityNameRequired: "请输入身份名称。",
    identityImportFailed: "无法导入此身份文件。",
    identityImportSucceeded: "身份已导入。",
    identityAdded: "身份已创建。",
    identityRemoved: "身份已删除。",
    identityDefaultChanged: "默认身份已更新。",
    identityDefaultFailed: "无法更新默认身份。",
    untitledIdentity: "未命名身份",
    warningTitle: "警告",
    cancel: "取消",
    confirm: "确认",
    securityLevel: "安全级别",
    securityLevelInfo: "作为垃圾信息防护机制，某些服务器可能需要更高的安全级别才能连接。您可以在此处提高自己的安全级别，每提升一级所需的时间呈指数级增长。",
    securityLevelTarget: "目标安全级别",
    decreaseSecurityLevel: "降低目标安全级别",
    increaseSecurityLevel: "提高目标安全级别",
    improve: "提升",
    stop: "停止",
    securityLevelReading: "正在读取当前安全级别…",
    securityLevelImproving: "正在从 {level} 级提升到 {target} 级…",
    securityLevelReady: "安全级别 {level} 已达到连接要求。",
    securityLevelFailed: "无法提升安全级别。",
    currentIdentity: "当前身份",
    identityDetails: "详细信息",
    localPreferences: "此身份和偏好设置保存在当前浏览器中。",
    publicUid: "公开 UID",
    publicUidInfo: "服务器可见的唯一身份标识，可安全复制给服务器管理员。",
    uidUnavailable: "连接服务器后显示公开 UID",
    copyUid: "复制 UID",
    uidCopied: "已复制 UID",
    uidCopyFailed: "无法访问剪贴板，请手动选择 UID。",
    privateKeyProtected: "身份私钥受保护",
    privateKeyInfo: "私钥仅保存在浏览器本地，不会显示或复制到此页面。",
    appearance: "外观",
    appearanceSummary: "配置客户端外观、侧栏密度和界面语言。",
    general: "常规",
    servers: "服务器",
    chats: "聊天",
    stockTheme: "默认主题",
    stockThemeInfo: "配置 TeamSpeak 客户端的外观。",
    userTheme: "用户主题",
    userThemeDisabled: "用户主题已关闭。选择主题以应用自定义外观。",
    userThemeEnabled: "用户主题已启用。选择已安装的主题。",
    noThemes: "未安装用户主题。",
    openThemeDirectory: "打开主题文件夹",
    reloadThemes: "刷新主题",
    chooseThemeAbove: "选择上面的主题",
    themeDocumentation: "显示文档",
    themeLoading: "正在加载主题…",
    themeLoadFailed: "无法加载主题列表。",
    themeApplyFailed: "无法应用所选主题。",
    themeApplied: "主题已应用。",
    dark: "深色", light: "浅色", auto: "跟随系统",
    systemTheme: "跟随系统",
    systemThemeInfo: "自动使用操作系统的浅色或深色外观。",
    displaySize: "显示大小",
    displaySizeInfo: "配置客户端中项目的显示大小。",
    expanded: "展开", compact: "紧凑",
    small: "小", medium: "中", large: "大",
    language: "语言",
    languageInfo: "选择客户端使用的语言。",
    languageWarning: "语言更改将在客户端重新启动后生效。",
    languageRestartPrompt: "更改显示语言需要重新加载客户端。现在重新加载吗？",
    sidebarIconMode: "侧边栏图标视图",
    sidebarIconModeInfo: "选择服务器侧边栏图标的显示大小。",
    iconSmall: "小",
    iconLarge: "大",
    iconLargeCollapsed: "折叠时显示大图标",
    audio: "音频",
    audioSummary: "配置设备、音量、麦克风模式和音频处理。",
    microphone: "麦克风",
    microphoneInfo: "使用免提通信，并在您开始说话时启用麦克风。",
    open: "自动", ptt: "按键通话 (PTT)", muted: "静音",
    captureDevice: "捕获设备",
    captureDeviceInfo: "浏览器将使用系统允许的默认输入设备。",
    browserDefault: "默认设备",
    deviceUnavailable: "设备不可用",
    audioBroadcast: "TeamSpeak 将广播您的语音…",
    audioBroadcastActivity: "当检测到语音活动时自动广播。",
    audioBroadcastActivityPtt: "您按下“按键通话”按钮并检测到语音活动时。",
    audioBroadcastContinuously: "当您在具有足够发言权限的服务器中时持续广播。",
    audioBroadcastPtt: "当您按下“按键通话”按钮时。",
    pushToTalk: "按键通话",
    pushToTalkInfo: "只有当您想要发言时按住按钮才会启用麦克风。",
    pushToTalkNoAccess: "缺少对按键绑定的访问权限",
    visitKeybindings: "查看按键绑定",
    pttReleaseDelay: "松开延迟:",
    pttDelayOff: "关闭",
    vadTitle: "语音活动检测 (VAD)",
    vadDisabledInfo: "采用免提通讯，并在开始讲话时启用麦克风。",
    vadMode: "模式",
    automaticVad: "自动",
    volumeGate: "音量门限",
    hybrid: "混合",
    automaticVadInfo: "使用智能算法确定输入信号是否包含语音。",
    volumeGateInfo: "使用音量门限，说话声音足够大即开始传输。",
    hybridInfo: "使用音量门限和智能算法确定语音存在概率。",
    automaticMicEnable: "切换服务器时自动激活麦克风",
    automaticMicEnableOn: "您始终在您查看的 TeamSpeak 服务器上发言。",
    automaticMicEnableOff: "您决定要在哪个 TeamSpeak 服务器上发言。",
    reactivatePreviousTarget: "自动在之前的服务器或通话中重新激活麦克风",
    reactivatePreviousTargetOn: "通话结束或您离开服务器后，麦克风将回到之前激活的位置。",
    reactivatePreviousTargetOff: "通话结束或您离开服务器后，麦克风将保持关闭，直到您重新开启。",
    micVolume: "麦克风音量",
    micVolumeInfo: "调整发送给其他用户的麦克风输入增益。",
    outputVolume: "输出音量",
    outputVolumeInfo: "降低其他人语音的整体播放音量。",
    speakersHeadphones: "扬声器/耳机",
    playbackDevice: "播放设备",
    playbackDeviceInfo: "浏览器的当前输出设备。",
    audioProcessing: "音频处理",
    automaticGainControl: "自动增益控制",
    automaticGainControlInfo: "自动调整其他用户的音量。",
    denoise: "噪声消除",
    denoiseInfo: "消除您麦克风输入信号中的背景噪音。",
    denoiserLevel: "降噪等级",
    denoiseLevelLow: "低",
    denoiseLevelModerate: "适中",
    denoiseLevelHigh: "高",
    denoiseLevelVeryHigh: "非常高",
    typingSuppression: "打字消音",
    typingSuppressionInfo: "检测并减少打字发出的声音。",
    audioTest: "麦克风测试",
    audioTestRecord: "录音测试",
    audioTestFinish: "完成",
    audioTestListen: "聆听",
    audioTestStop: "停止",
    audioTestInfo: "录制自己的语音样本，测试其他用户听到您语音的效果。您可以在回放录音时进行实时更改。",
    audioTestUnavailable: "此浏览器不支持麦克风测试。",
    audioTestFailed: "无法启动麦克风测试。",
    echoCancellationUnavailable: "当前麦克风或浏览器无法应用回声消除，已自动关闭。",
    echoCancellation: "回声消除",
    echoCancellationInfo: "调整输入信号，以减少周围环境的回声。",
    echoReductionLevel: "回声消除/减弱",
    echoReductionLevelInfo: "在您发言时，降低其他用户的音量。",
    comfortNoise: "舒适噪音",
    comfortNoiseInfo: "添加合成的背景噪音，以填补无人说话时的人为寂静。",
    comfortNoiseLevel: "舒适噪音音量",
    comfortNoiseLevelInfo: "调整合成的背景噪音音量；关闭舒适噪音时不可用。",
    lossResilience: "丢包韧性（诊断）",
    lossResilienceInfo: "关闭这些功能可与引入前的行为对比。更改会立即生效。",
    opusFecSend: "Opus 带内 FEC（发送）",
    opusFecSendInfo: "发送近期语音帧的冗余副本，并按测得的丢包率调整冗余量。影响其他人听到您的声音。",
    opusFecRecovery: "Opus FEC 恢复（接收）",
    opusFecRecoveryInfo: "使用下一个数据包携带的冗余信息重建丢失的接收帧。",
    opusDeepPlc: "Opus 深度 PLC（接收）",
    opusDeepPlcInfo: "使用 Opus 神经网络补充丢失的接收语音帧。",
    adaptiveJitterDepth: "自适应抖动缓冲深度（接收）",
    adaptiveJitterDepthInfo: "接收数据包丢失时增加一帧缓冲。",
    shortcuts: "按键绑定",
    shortcutsSummary: "查看当前浏览器的按键通话配置。",
    hotkeyProfile: "配置文件",
    hotkeyProfileInfo: "当前浏览器的按键绑定配置。",
    defaultProfile: "浏览器默认",
    pttKey: "按键通话 (PTT)",
    pttKeyInfo: "只有按住此按键时，麦克风才会启用。",
    pttKeyHint: "按键绑定仅在连接服务器且设置窗口关闭时生效。",
    space: "空格",
    about: "关于",
    aboutSummary: "查看网页客户端版本和运行环境。",
    chatsSummary: "设置消息时间、系统事件和文本编辑工具栏。",
    chatTextEditing: "文本编辑",
    chatContacts: "联系人",
    chatAlphabetical: "按字母顺序排序联系人",
    chatAlphabeticalInfo: "您的联系人按其显示名称以字母顺序排序。",
    chatAlphabeticalOff: "您的联系人按其状态排序。",
    chatShowOffline: "显示离线联系人",
    chatShowOfflineInfo: "离线联系人显示在配置的类别中。",
    chatShowOfflineOff: "没有未读消息的离线联系人将被隐藏。",
    chatGroupOffline: "分组离线联系人",
    chatGroupOfflineInfo: "离线联系人显示在专门的离线联系人类别中。",
    chatGroupOfflineOff: "离线联系人显示在实际联系人类别中。",
    toolbarVisibility: "编辑工具栏可见性",
    toolbarVisibilityInfo: "选择聊天输入框上方的 Markdown 编辑工具栏何时显示。",
    toolbarVisibilityChoices: "编辑工具栏可见性",
    inactive: "隐藏",
    dynamic: "动态",
    "always-visible": "始终显示",
    always_visible: "始终显示",
    richText: "使用富文本编辑器",
    richTextInfo: "准确查看您输入的文本，包括文本样式标记。",
    richTextOff: "输入时查看并更改文本样式。",
    mermaidAutoload: "图表自动加载",
    mermaidAutoloadInfo: "控制图表是自动渲染还是等待手动加载。复杂图表需要手动加载。",
    never: "从不",
    "only-simple": "仅简单",
    simple: "仅简单",
    markdownHelp: "Markdown 帮助",
    markdownHelpInfo: "打开受支持语法和聊天专用 markdown 行为的完整参考。",
    markdownHeading: "标题和分隔线",
    markdownLists: "有序列表和无序列表",
    markdownCode: "行内代码和代码块",
    markdownTables: "表格和引用",
    markdownMath: "KaTeX 数学公式",
    markdownMermaid: "Mermaid 图表",
    markdownFootnotes: "脚注和链接",
    chatOptions: "选项",
    autoOpenIncoming: "自动打开传入聊天",
    autoOpenIncomingInfo: "当您收到新消息时，聊天会自动在侧边栏中打开。",
    autoOpenIncomingOff: "当有未读消息时，聊天将突出显示。",
    autoAcceptDirect: "自动接受传入的直接聊天",
    autoAcceptDirectInfo: "TeamSpeak 服务器上的直接聊天邀请需要手动接受",
    autoAcceptDirectOn: "TeamSpeak 服务器上的直接聊天邀请将自动接受",
    chatSystemMessages: "显示审核事件",
    chatSystemMessagesOn: "用户加入和离开聊天等额外信息将与聊天消息一起显示。",
    chatSystemMessagesOff: "用户加入和离开聊天等额外信息不会显示。",
    chatUse24Hour: "将时间戳格式化为 24 小时制",
    chatUse24HourOn: "时间戳以 24 小时格式显示。",
    chatUse24HourOff: "时间戳以 12 小时格式显示。",
    chatHistory: "使用聊天历史记录",
    chatHistoryInfo: "未读消息通知将直接显示在您的联系人和群聊列表中。",
    chatHistoryOn: "所有聊天和未读消息通知都将显示在专门的侧边栏部分中。",
    chatHistoryOff: "未读消息通知将直接显示在您的联系人和群聊列表中。",
    chatAutoDownloadImages: "自动下载图片",
    chatAutoDownloadImagesInfo: "自动下载聊天中的图片附件",
    chatAutoDownloadImagesOn: "自动下载聊天中的图片附件",
    chatAutoDownloadImagesOff: "自动下载聊天中的图片附件",
    ignoredUsers: "忽略的用户",
    noIgnoredUsers: "没有被忽略的用户",
    ignoredUsersInfo: "您可以将其他聊天用户设置为“忽略”，这意味着 TeamSpeak 将忽略来自他们的任何邀请和消息",
    removeIgnoredUser: "移除忽略",
    unknownIgnoredUser: "<未知>",
    ignoredUserDefaultServer: "默认聊天服务器",
    osApplication: "应用程序",
    osAutoStart: "随 Windows 启动",
    osAutoStartInfo: "随 Windows 启动 TeamSpeak。",
    osHideWindow: "在任务栏中隐藏 TeamSpeak",
    osHideWindowInfo: "选择是否（以及何时）将 TeamSpeak 隐藏到任务栏",
    osNever: "从不",
    osMinimize: "最小化时",
    osClose: "关闭时",
    osBoth: "两者",
    osHideWindowWarning: "这样在尝试除了系统托盘中的退出选项以外的任何方式关闭应用程序时，应用程序会继续在后台运行！\n我们建议改用“最小化时”将窗口最小化而不是将其关闭。",
    osWarningTitle: "警告",
    osWarningConfirmRequired: "我确定",
    osWarningCancel: "取消",
    osWarningConfirm: "确认",
    aboutReportIssue: "报告问题",
    aboutReportContent: "举报内容",
    aboutUpdates: "更新",
    aboutUpToDate: "TeamSpeak 已是最新版本",
    aboutCheckingForUpdates: "正在检查更新…",
    aboutCheckForUpdates: "检查更新",
    aboutLatestChanges: "最新变更",
    aboutChangelog: "更新日志",
    aboutWebBuildSummary: "TeamSpeak 网页客户端源码复刻构建",
    aboutShowMore: "显示更多",
    aboutShowLess: "收起",
    aboutOpenSourceLicenses: "开源许可证",
    aboutLicensesUnavailable: "无法加载许可证数据。",
    aboutChangelogUnavailable: "无法加载更新日志。",
    aboutChangelogNewFeatures: "新功能",
    aboutChangelogFixes: "修复",
    aboutChangelogImprovements: "改进",
    aboutChangelogChanges: "变更",
    aboutChangelogRemoved: "移除",
    aboutChangelogKnownIssues: "已知问题",
    aboutChangelogStreaming: "串流",
    today: "今天",
    aboutTerms: "条款和条件",
    aboutBuildDate: "构建日期",
    aboutChromium: "Chromium 版本",
    aboutWebRuntime: "网页运行时",
    osFlashOnPoke: "戳一戳时闪烁任务栏",
    osFlashOnPokeOn: "收到戳一戳时闪烁任务栏图标",
    osFlashOnPokeOff: "戳一戳时不闪烁任务栏",
    osFlashOnMessage: "收到消息时闪烁任务栏",
    osFlashOnMessageOn: "收到新消息时闪烁任务栏图标",
    osFlashOnMessageOff: "收到新消息时不闪烁任务栏",
    osMuteOnLock: "锁定时麦克风静音",
    osMuteOnLockInfo: "锁定计算机时麦克风静音。",
    whispering: "密语",
    whisperReceive: "接收密语",
    whisperReceiveInfo: "选择谁可以对您发送密语。",
    whisperReceiveAll: "全部允许",
    whisperReceiveAllInfo: "允许所有人对您发送密语",
    whisperReceiveDeny: "全部拒绝",
    whisperReceiveDenyInfo: "没有人可以对您发送密语",
    whisperListsSettings: "密语列表",
    whisperListsSettingsInfo: "管理客户端、频道和组范围的密语目标。",
    openWhisperLists: "打开密语列表",
    whisperListsUnavailable: "连接服务器后才能读取组范围密语。",
    noWhisperLists: "还没有密语列表。",
    whisperGeneral: "常规",
    whisperLivePreview: "启用实时预览",
    whisperLivePreviewEnabled: "客户端和频道将在服务器树中突出显示。",
    whisperLivePreviewDisabled: "服务器树中的密语预览已关闭。",
    whisperList: "密语列表",
    whisperNewList: "新建密语列表",
    whisperRenameList: "重命名密语列表",
    whisperDeleteList: "删除密语列表",
    whisperDeleteConfirm: "确定要删除这个密语列表及所有关联热键吗？",
    whisperKeybindings: "按键绑定",
    whisperEdit: "编辑",
    whisperListEmpty: "尚未选择密语列表。",
    whisperListSelect: "选择密语列表",
    whisperListNewPlaceholder: "新建密语列表名称",
    whisperHotkey: "密语列表",
    whisperHotkeyValue: "按住 Shift + Y",
    videoHardware: "硬件加速",
    openH264: "使用 Cisco OpenH264",
    openH264On: "允许客户端使用 Cisco Systems, Inc. 提供的 OpenH264 视频编解码器进行视频编码和解码",
    openH264Off: "客户端不使用 Cisco Systems, Inc. 提供的 OpenH264 视频编解码器进行视频编码和解码",
    hardwareAcceleration: "使用硬件加速",
    hardwareAccelerationOn: "允许客户端使用专用硬件对直播进行编码/解码",
    hardwareAccelerationOff: "客户端不使用专用硬件对直播进行编码/解码",
    videoAdvanced: "更改特定硬件后端并配置高级设置",
    videoEncoding: "编码",
    videoDecoding: "解码",
    videoBackendInfo: "浏览器使用可用的 WebRTC 编解码后端。",
    videoAV1: "AV1",
    videoH264: "H.264",
    videoVP9: "VP9",
    videoVP8: "VP8",
    videoUnsupported: "编解码器不受支持",
    notificationsSummary: "设置戳一戳声音和事件通知列表。",
    notificationBehavior: "网页通知",
    notificationBehaviorInfo: "只显示网页客户端能够直接处理的本地提醒。",
    pokeSound: "戳一戳声音",
    pokeSoundOn: "收到戳一戳时播放一次简短提示音。",
    pokeSoundOff: "戳一戳仅在聊天和通知列表中显示。",
    channelSwitchSound: "切换频道声音",
    channelSwitchSoundOn: "服务器确认切换频道后播放原版提示音。",
    channelSwitchSoundOff: "切换时仅显示频道状态。",
    eventFeed: "保留事件通知",
    eventFeedOn: "将连接、错误、戳一戳和频道事件保留在顶部通知菜单。",
    eventFeedOff: "停止向顶部通知菜单添加新事件。",
    notificationSound: "声音通知",
    notificationDevice: "输出设备",
    voice: "使用播放设备",
    default_device: "默认设备",
    none: "无",
    notificationDeviceInfo: "要用于声音通知的设备",
    notificationVolume: "音量",
    notificationVolumeInfo: "调整声音通知的音量。",
    notificationSystem: "系统通知",
    notificationGlobalPrivate: "全局私聊",
    notificationGlobalGroup: "全局群聊",
    notificationServerPrivate: "服务器私聊",
    notificationChannelChat: "频道聊天",
    notificationSystemInfo: "您将收到系统通知。",
    systemNotificationMode: "系统通知状态",
    systemDisabledTooltip: "无通知",
    systemEnabledTooltip: "系统通知警报",
    systemDisabledDesc: "您将不会收到系统通知.",
    systemEnabledDesc: "您将收到系统通知.",
    notificationConnections: "连接",
    notificationMessaging: "消息",
    notificationChannelSwitching: "切换频道",
    notificationStatus: "状态",
    notificationModeration: "审核",
    notificationSettings: "设置",
    notificationWhisper: "密语",
    notificationStream: "直播活动",
    notificationCalls: "通话",
    notificationRecording: "录音",
    notificationWarnings: "警告",
    notificationConnected: "您已连接到服务器",
    notificationDisconnected: "您已与服务器断开连接",
    notificationFailed: "您连接服务器失败",
    notificationReceived: "您收到一条消息",
    notificationSent: "您发送了一条消息",
    notificationMovedSelf: "您移动到了另一个频道",
    notificationMovedIn: "有人移动到了您的频道",
    notificationMovedOut: "有人离开了您的频道",
    notificationMicrophone: "您更改了麦克风状态",
    notificationSpeakers: "您更改了扬声器状态",
    notificationAway: "您更改了离开状态",
    notificationPermission: "您的权限组已更改",
    notificationChannelRecording: "您频道中的某人正在录音",
    notificationTalkPowerSelf: "您请求了发言权",
    notificationTalkPowerOther: "有人正在请求发言权限",
    notificationRemovedSelf: "您已从频道中移除",
    notificationRemovedOther: "有人已从您的频道中移除",
    notificationSettingsSelf: "您更改了频道或服务器设置",
    notificationSettingsOther: "有人更改了频道或服务器设置",
    notificationWhisperReceived: "有人对您密语",
    notificationWhisperMuted: "静音或没有发言权限时发送密语",
    notificationWhisperError: "密语时出错",
    notificationWhisperNoTarget: "未找到有效的密语目标",
    notificationWhisperInvalidList: "密语列表无效或已损坏",
    notificationPermissionError: "权限不足错误",
    notificationStreamStarted: "直播已开始",
    notificationStreamStopped: "直播已停止",
    notificationIncomingCall: "来电",
    notificationOutgoingCall: "呼出通话",
    notificationRecordingStarted: "录音已开始",
    notificationRecordingStopped: "录音已停止",
    notificationRecordingPaused: "录音已暂停",
    notificationRecordingResumed: "录音已继续",
    notificationMutedTalking: "您正在静音状态下发言",
    notificationError: "发生了错误",
    notificationSelfConnected: "已连接到服务器",
    notificationConnectionLost: "服务器连接已丢失",
    notificationSelfDisconnected: "已从服务器断开连接",
    notificationConnectionFailed: "连接服务器失败",
    notificationTextFromClient: "您收到了一条来自客户端的文本消息",
    notificationTextFromChannel: "您在频道聊天中收到了一条文本消息",
    notificationTextFromServer: "您在服务器聊天中收到了一条文本消息",
    notificationGlobalFirst: "您收到了一条新的全局消息",
    notificationGlobalFollowUp: "您收到了一条后续全局消息",
    notificationChatInvite: "您收到了一个聊天邀请",
    notificationPoke: "您被戳了一下",
    notificationTextToClient: "您向一个客户端发送了一条文本消息",
    notificationTextToChannel: "您向频道聊天发送了一条文本消息",
    notificationTextToServer: "您向服务器聊天发送了一条文本消息",
    notificationGlobalSent: "您发送了一条全局消息",
    notificationSelfSwitched: "您切换了频道",
    notificationSelfGotMoved: "您已被移至另一个频道",
    notificationSelfSwitchedRecording: "你切换到了一个有人在录音的频道",
    notificationCurrentJoined: "有人加入了您的频道",
    notificationCurrentMovedIn: "有人被移至您的频道",
    notificationCurrentKickedIn: "有人被踢到您的频道",
    notificationCurrentConnected: "有人加入了服务器到您的频道",
    notificationCurrentLeft: "有人离开了您的频道",
    notificationCurrentMovedOut: "有人被移出您的频道",
    notificationCurrentKickedOut: "有人被踢出您的频道",
    notificationCurrentDisconnected: "您频道中的某人与服务器断开了连接",
    notificationCurrentLost: "您频道中的某人失去了连接",
    notificationMicActivated: "麦克风已激活",
    notificationMicDeactivated: "麦克风已静音",
    notificationSpeakersActivated: "声音已激活",
    notificationSpeakersDeactivated: "已静音",
    notificationAwayStarted: "您已离开",
    notificationAwayBack: "您回来了",
    notificationChannelGroupChanged: "您的频道组已更改",
    notificationServerGroupAssigned: "您被分配了一个服务器组",
    notificationServerGroupRevoked: "您被撤销了一个服务器组",
    notificationRecordingStartedInChannel: "您频道中的某人开始录音",
    notificationRecordingStoppedInChannel: "您频道中的某人停止录音",
    notificationTalkPowerGranted: "您已被授予发言权限",
    notificationTalkPowerRevoked: "您的发言权限被撤销",
    notificationSelfKickedChannel: "您已被频道踢出",
    notificationSelfKickedServer: "您已被服务器踢出",
    notificationSelfBanned: "您已被服务器封禁",
    notificationCurrentRemoved: "有人被从您的频道移除",
    notificationCurrentKickedServer: "您频道中的某人被踢出服务器",
    notificationCurrentBanned: "您频道中的某人已被服务器封禁",
    notificationSelfServerEdited: "您编辑了服务器配置",
    notificationSelfChannelCreated: "您创建了频道",
    notificationSelfChannelEdited: "您编辑了频道",
    notificationSelfChannelDeleted: "您删除了频道",
    notificationSelfChannelMoved: "您移动了频道",
    notificationServerChannelEdited: "有人更改了频道或服务器的设置",
    notificationCurrentChannelEdited: "您的当前频道已被编辑",
    showAdvanced: "显示高级",
    noActions: "无操作",
    hideAdvanced: "隐藏高级",
    warnings: "警告",
    cancel: "取消",
    confirm: "确认",
    advancedEditingInfo: "正在编辑此设置的高级选项…",
    advancedCloseWarning: "如果关闭此部分，所做的任何更改都不会继续有效",
    listen: "聆听",
    notificationGroupOn: "此部分中的声音通知已启用。",
    notificationGroupOff: "此部分中的所有声音通知均已禁用。",
    notificationMode: "声音通知状态",
    disabled: "已禁用",
    enabled: "已启用",
    important: "静音或离开时播放",
    "0": "已禁用",
    "1": "已启用",
    "2": "当扬声器或耳机静音或 AFK 时播放",
    clientName: "TeamSpeak 兼容网页客户端",
    version: "版本", buildNumber: "内部版本号", details: "客户端详情",
    close: "关闭", settingsNavigation: "设置分类",
    themeChoices: "默认主题", layoutChoices: "服务器侧栏", microphoneChoices: "麦克风模式",
    guest: "访客", disconnected: "未连接",
  },
  en: {
    ...NOTIFICATION_LOCALE_COPY.en,
    transferGeneral: "General",
    transferLimits: "Transfer Limits",
    transferPreferencesSaveFailed: "Couldn't save transfer settings in this browser. Changes apply only to this session.",
    transferAsk: "Always ask for download location",
    transferAskInfo: "Whether to ask where to save the file for every time, or always save to the configured directory below",
    transferAskUnsupported: "The browser manages download locations.",
    transferLocation: "Choose download location",
    transferLocationCopy: "Copy folder name",
    transferLocationFailure: "Couldn't save the download folder.",
    transferLocationCopyFailure: "Couldn't copy the folder name.",
    transferLocationCopied: "Folder name copied.",
    transferUploadLimit: "Limit upload speed",
    transferUploadInfo: "Whether to limit the bandwidth used for uploads",
    transferUploadSpeed: "Upload speed limit in MiB/s",
    transferDownloadLimit: "Limit download speed",
    transferDownloadInfo: "Whether to limit the bandwidth used for downloads",
    transferDownloadSpeed: "Download speed limit in MiB/s",
    transferConcurrentUploads: "Concurrent Uploads",
    transferConcurrentUploadsInfo: "Limit the number of concurrent uploads per server",
    transferConcurrentDownloads: "Concurrent Downloads",
    transferConcurrentDownloadsInfo: "Limit the number of concurrent downloads per server",
    transferSpeedUnsupported: "Speed limits require a compatible bridge.",
    transferDecrease: "Decrease",
    transferIncrease: "Increase",
    serverAppearance: "Server",
    treeStyle: "Tree Style",
    treeStyleInfo: "Configure the style of the Server Tree",
    treeDetailed: "Detailed",
    chatStyle: "Style",
    chatStyleInfo: "Configure the style of chat messages",
    clientsBeforeChannels: "Show Clients Before Channels",
    clientsBeforeChannelsOn: "Clients will be sorted above subchannels in the server tree.",
    clientsBeforeChannelsOff: "Clients will be sorted below subchannels in the server tree.",
    showUserBadges: "Show User Badges",
    showUserBadgesOn: "Badges will be shown next to the user in the server tree.",
    showUserBadgesOff: "Badges will be shown in the info pane when clicking on a user.",
    showCountryFlags: "Show Country Flags on Clients",
    showCountryFlagsOn: "Country flag will be shown next to the user in the server tree.",
    showCountryFlagsOff: "Country flag will not be shown.",
    highlightContacts: "Highlight Contacts in the server tree",
    highlightContactsOn: "Contacts will be highlighted",
    highlightContactsOff: "Contacts will not be highlighted.",
    showChannelBanners: "Show Channel Banners",
    showChannelBannersOn: "Channel banners will be visible in the server tree.",
    showChannelBannersOff: "Channel banners will be hidden in the server tree.",
    channelBackground: "Show Channel Background",
    channelBackgroundOn: "Channels without banner will use a default background",
    channelBackgroundOff: "Channels without banner don't use a background",
    commanderLamp: "Show Channel Commander as Lamp",
    commanderLampInfo: "Show Channel Commanders with a different lamp color, instead of displaying a separate Channel Commander icon. The icon is always displayed in detailed tree mode.",
    accountTab: "Account", accountManage: "Manage", account2faTitle: "Two-Factor Authentication",
    account2faEntryTitle: "Authenticator OTP", account2faEntryInfo: "Use an authenticator application to generate verification codes.",
    account2faSetup: "Set up", accountSignInTitle: "Sign in to",
    accountEmail: "Email address", accountPassword: "Password", accountLogin: "Login",
    accountSignInIntro: "A TeamSpeak account allows you to:",
    accountSignInContacts: "Chat securely with your contacts on any TeamSpeak server",
    accountSignInSync: "Keep bookmarks synchronized across all your devices",
    accountNoAccount: "Don't have an account yet?", accountRegister: "Register Now",
    accountShowPassword: "Reveal Password", accountHidePassword: "Hide Password",
    accountMyTsRequired: "This feature requires you to be logged in with myTS Account",
    accountBadgesTitle: "Badges", accountBadgesLoginRequired: "Show off your achievements to other users",
    accountLoginFailed: "Email or password is invalid",
    accountEmailPending: "This email is not yet verified, if you haven't received that email yet, you can click here to resend the verification",
    accountServiceUnavailable: "This web client is not connected to a myTS account service.",
    privacyTab: "Privacy", videoTab: "Video", chatsTab: "Chats", whispersTab: "Whispers", notificationsTab: "Notifications", filesTab: "File Transfer", osTab: "OS Specific", extensionsGroup: "Extensions", remoteAppsTab: "Remote Apps", desktopOnly: "Available in the TeamSpeak desktop client.",
    remoteAppsGlobal: "Global", remoteAppsEnabled: "Enabled",
    remoteAppsEnabledInfo: "Toggle the TeamSpeak WebSockets server on or off.",
    remoteAppsPort: "Port", remoteAppsPortInfo: "Third party applications can connect to TeamSpeak on this port.",
    remoteAppsAllowLan: "Allow LAN Access", remoteAppsComingSoon: "Coming Soon",
    remoteAppsAllowLanInfo: "Shall we only accept connections from your local computer?",
    remoteAppsPermissions: "Permission Requests", remoteAppsPermissionsEmpty: "No permission request pending",
    remoteAppsInstalled: "Apps", remoteAppsInstalledEmpty: "No apps registered",
    remoteAppsDocumentation: "Show Documentation",
    remoteAppsStartError: "Remote applications failed to start. Make sure the configured port is not already in use on your system, or change to a different port.",
    remoteAppsInvalidPort: "Enter a whole port number between 1025 and 65535.",
    remoteAppsStorageError: "Remote Apps settings could not be saved in this browser. Changes only apply to the current session.",
    remoteAppsDeny: "Deny", remoteAppsAllow: "Allow", remoteAppsRemove: "Remove App",
    remoteAppsUnknownApp: "Unknown app",
    confirmations: "Confirmations",
    chatPrivacy: "Chat Privacy", chatShareServer: "Publish current TeamSpeak server connection",
    chatShareServerInfo: "When enabled other people will see the TeamSpeak server you're currently connected to and can join you.",
    chatTyping: "Send typing notifications", chatTypingInfo: "When enabled other people will see your typing status.",
    externalLinks: "External Links", allowWhitelistMalicious: "Allow trusting sites flagged as malicious",
    allowWhitelistMaliciousInfo: "When enabled, you can mark sites flagged as potentially malicious as trusted. Use with caution.",
    manageTrusted: "Manage trusted sites", manageTrustedInfo: "View and remove sites you have marked as trusted.",
    trustedHostsClearAll: "Clear all", trustedHostsEmpty: "No trusted sites yet",
    trustedHostsRemoveConfirm: "Are you sure you want to remove {hostname} from your trusted sites?",
    trustedHostsCancel: "Cancel", trustedHostsRemove: "Remove", trustedHostsBack: "Back",
    analytics: "Diagnostics and Feedback", moreInformation: "More information", analyticsInfo: "We collect data for the sole purpose of improving your future TeamSpeak experiences through analysis conducted in partnership with trusted third parties, all while maintaining strict data security and privacy measures.",
    limited: "Limited", extended: "Extended", analyticsLimitedInfo: "Basic System Information, Client Launch Time and Client Usage Duration.",
    analyticsExtendedInfo: "All data from Limited, Client Performance and Usage of features.",
    resetConfirmations: "Reset Confirmations",
    resetConfirmationsInfo: "Resets all confirmation dialogs. This means getting all confirmation popups again, even if you've previously chosen not to see them anymore.",
    reset: "Reset",
    runtime: "Runtime",
    interfaceLanguage: "Interface language",
    settings: "Settings",
    userGroup: "User",
    applicationGroup: "Application",
    informationGroup: "Information",
    identity: "Identities",
    identitySummary: "Manage the digital signature used for authentication and permissions.",
    identityInfo: "Identities are digital signatures used by the TeamSpeak Server to authenticate you and assign permissions. You can create multiple identities and switch between them.",
    identityNickname: "Nickname",
    selectIdentity: "Select identity",
    identityPhoneticNickname: "Phonetic nickname",
    identityNicknameInfo: "Your nickname is displayed to other users on a TeamSpeak Server",
    identityNicknamePlaceholder: "Use Identity Name",
    identityPhoneticPlaceholder: "Phonetic nickname",
    identityBookmarks: "Bookmarks",
    identityBookmarksEmpty: "No related bookmarks found",
    identityName: "Identity name",
    newIdentityPlaceholder: "New Identity Name",
    defaultBadge: "Default",
    uniqueIdentifier: "Unique Identifier",
    details: "Details",
    addIdentity: "Add identity",
    renameIdentity: "Rename identity",
    deleteIdentity: "Delete identity",
    makeDefault: "Use as Default",
    importIdentity: "Import Identity from File",
    acceptIdentityName: "Accept identity name",
    cancelIdentityName: "Cancel identity rename",
    identityDeleteWarning: "Are sure you want to delete this identity? TeamSpeak servers will not be able to uniquely identify you.",
    identityUidInfo: "The identifier used by TeamSpeak servers to uniquely identify this identity.",
    identityNameRequired: "Enter an identity name.",
    identityImportFailed: "This identity file could not be imported.",
    identityImportSucceeded: "Identity imported.",
    identityAdded: "Identity created.",
    identityRemoved: "Identity removed.",
    identityDefaultChanged: "The default identity was updated.",
    identityDefaultFailed: "The default identity could not be updated.",
    untitledIdentity: "Untitled Identity",
    warningTitle: "Warning",
    cancel: "Cancel",
    confirm: "Confirm",
    securityLevel: "Security Level",
    securityLevelInfo: "Some servers may require a higher security level to connect as a spam protection mechanism. You can increase your own security level here, which takes exponentially longer per level.",
    securityLevelTarget: "Target security level",
    decreaseSecurityLevel: "Decrease target security level",
    increaseSecurityLevel: "Increase target security level",
    improve: "Improve",
    stop: "Stop",
    securityLevelReading: "Reading the current security level…",
    securityLevelImproving: "Improving from level {level} to {target}…",
    securityLevelReady: "Security level {level} meets the connection requirement.",
    securityLevelFailed: "The security level could not be improved.",
    currentIdentity: "Current identity",
    identityDetails: "Details",
    localPreferences: "This identity and your preferences are stored in this browser.",
    publicUid: "Public UID",
    publicUidInfo: "The unique identifier visible to the server. It is safe to copy for a server administrator.",
    uidUnavailable: "Connect to a server to view your public UID",
    copyUid: "Copy UID",
    uidCopied: "UID copied",
    uidCopyFailed: "Clipboard access failed. Select the UID and copy it manually.",
    privateKeyProtected: "Identity private key protected",
    privateKeyInfo: "The private key stays in this browser and is never displayed or copied on this page.",
    appearance: "Appearance",
    appearanceSummary: "Configure the client appearance, sidebar density, and interface language.",
    general: "General",
    servers: "Servers",
    chats: "Chats",
    stockTheme: "Stock Theme",
    stockThemeInfo: "Configure how the TeamSpeak client should look.",
    userTheme: "User Theme",
    userThemeDisabled: "User themes are disabled. Select a theme to apply a custom appearance.",
    userThemeEnabled: "User themes are enabled. Select an installed theme.",
    noThemes: "No user themes are installed.",
    openThemeDirectory: "Open theme directory",
    reloadThemes: "Refresh themes",
    chooseThemeAbove: "Choose a theme above",
    themeDocumentation: "Show documentation",
    themeLoading: "Loading themes…",
    themeLoadFailed: "Unable to load the theme registry.",
    themeApplyFailed: "Unable to apply the selected theme.",
    themeApplied: "Theme applied.",
    dark: "Dark", light: "Light", auto: "System",
    systemTheme: "Follow system",
    systemThemeInfo: "Automatically use the operating system light or dark appearance.",
    displaySize: "Display Size",
    displaySizeInfo: "Configure the sizing of items in the TeamSpeak client",
    expanded: "Expanded", compact: "Compact",
    small: "Small", medium: "Medium", large: "Large",
    language: "Language",
    languageInfo: "Select the language to use in the client.",
    languageWarning: "The language change takes effect after the client restarts.",
    languageRestartPrompt: "Changing the display language requires reloading the client. Reload now?",
    sidebarIconMode: "Sidebar Icon View Mode",
    sidebarIconModeInfo: "Choose how large the icons in the server sidebar appear.",
    iconSmall: "Small",
    iconLarge: "Large",
    iconLargeCollapsed: "Large when collapsed",
    audio: "Audio",
    audioSummary: "Configure devices, volume, microphone mode, and audio processing.",
    microphone: "Microphone",
    microphoneInfo: "Use hands-free communication and enable your microphone when you start speaking.",
    open: "Automatic", ptt: "Push to Talk (PTT)", muted: "Mute",
    captureDevice: "Capture Device",
    captureDeviceInfo: "The browser uses the default input device allowed by your system.",
    browserDefault: "Default device",
    deviceUnavailable: "device unavailable",
    audioBroadcast: "TeamSpeak will broadcast your voice…",
    audioBroadcastActivity: "automatically when voice activity is detected.",
    audioBroadcastActivityPtt: "you press the Push to Talk button and voice activity is detected.",
    audioBroadcastContinuously: "continuously when you're in a server with sufficient Talk Power.",
    audioBroadcastPtt: "when you press the Push to Talk button.",
    pushToTalk: "Push to Talk",
    pushToTalkInfo: "Only enable your microphone while holding a button when you want to speak.",
    pushToTalkNoAccess: "Missing access for Key Bindings",
    visitKeybindings: "Visit Key Bindings",
    pttReleaseDelay: "Release Delay:",
    pttDelayOff: "Off",
    vadTitle: "Voice Activity Detection (VAD)",
    vadDisabledInfo: "Use hands-free communication and have your microphone enabled as you start speaking.",
    vadMode: "Mode",
    automaticVad: "Automatic",
    volumeGate: "Volume Gate",
    hybrid: "Hybrid",
    automaticVadInfo: "Uses intelligent algorithms to determine that your input signal contains speech.",
    volumeGateInfo: "Uses a volume gate to start transmitting by speaking loud enough.",
    hybridInfo: "Uses a volume gate and intelligent algorithms to determine speech presence probability.",
    automaticMicEnable: "Automatically Activate Microphone when switching Servers",
    automaticMicEnableOn: "You are always talking on the TeamSpeak Server you're looking at.",
    automaticMicEnableOff: "You decide on which of your TeamSpeak Servers you want to talk.",
    reactivatePreviousTarget: "Automatically reactivate microphone on the previous server or call",
    reactivatePreviousTargetOn: "After a call ends or you leave a server, your mic returns to where it was active before.",
    reactivatePreviousTargetOff: "After a call ends or you leave a server, your microphone stays off until you turn it back on.",
    micVolume: "Microphone Volume",
    micVolumeInfo: "Adjust the microphone input gain sent to other users.",
    outputVolume: "Output Volume",
    outputVolumeInfo: "Reduce the overall playback volume of other users.",
    speakersHeadphones: "Speakers/Headphones",
    playbackDevice: "Playback Device",
    playbackDeviceInfo: "The current output device selected by the browser.",
    audioProcessing: "Audio Processing",
    automaticGainControl: "Automatic Gain Control",
    automaticGainControlInfo: "Automatically level the volume of other users.",
    denoise: "Noise Reduction",
    denoiseInfo: "Remove background noise from your microphone input signal.",
    denoiserLevel: "Noise Reduction Level",
    denoiseLevelLow: "Low",
    denoiseLevelModerate: "Moderate",
    denoiseLevelHigh: "High",
    denoiseLevelVeryHigh: "Very High",
    typingSuppression: "Typing Attenuation",
    typingSuppressionInfo: "Detect and reduce the sounds made by typing.",
    audioTest: "Microphone Test",
    audioTestRecord: "Record Test",
    audioTestFinish: "Finish",
    audioTestListen: "Listen",
    audioTestStop: "Stop",
    audioTestInfo: "Record a sample of yourself speaking to test how your voice sounds to other users. You can make real-time changes whilst playing back your recording.",
    audioTestUnavailable: "Microphone testing is not supported by this browser.",
    audioTestFailed: "Unable to start the microphone test.",
    echoCancellationUnavailable: "The current microphone or browser could not apply echo cancellation, so it was turned off.",
    echoCancellation: "Echo Cancellation",
    echoCancellationInfo: "Adjust your input signal to reduce echoes from your surroundings.",
    echoReductionLevel: "Echo Reduction / Ducking",
    echoReductionLevelInfo: "Reduce the volume of other users while you're speaking.",
    comfortNoise: "Comfort Noise",
    comfortNoiseInfo: "Add synthetic background noise to fill the artificial silence when no one is speaking.",
    comfortNoiseLevel: "Comfort noise level",
    comfortNoiseLevelInfo: "Adjust the synthetic background noise level. Unavailable when Comfort Noise is off.",
    lossResilience: "Voice loss resilience (diagnostics)",
    lossResilienceInfo: "Turn features off to compare against the behavior before they existed. Changes apply immediately.",
    opusFecSend: "Opus in-band FEC (send)",
    opusFecSendInfo: "Send redundant copies of recent voice frames, scaled to measured packet loss. Affects what others hear from you.",
    opusFecRecovery: "Opus FEC recovery (receive)",
    opusFecRecoveryInfo: "Rebuild lost incoming frames from the redundancy carried in the next packet.",
    opusDeepPlc: "Opus deep PLC (receive)",
    opusDeepPlcInfo: "Use Opus neural concealment for lost incoming frames.",
    adaptiveJitterDepth: "Adaptive jitter buffer depth (receive)",
    adaptiveJitterDepthInfo: "Add one frame of buffering while incoming packets are being lost.",
    shortcuts: "Key Bindings",
    shortcutsSummary: "Review the Push to Talk configuration for this browser.",
    hotkeyProfile: "Profile",
    hotkeyProfileInfo: "The active key binding profile for this browser.",
    defaultProfile: "Browser default",
    pttKey: "Push to Talk (PTT)",
    pttKeyInfo: "Your microphone is enabled only while this key is held.",
    pttKeyHint: "Key bindings take effect while connected and after this Settings window is closed.",
    space: "Space",
    about: "About",
    aboutSummary: "View the web client version and runtime.",
    chatsSummary: "Configure message times, system events, and the text editing toolbar.",
    chatTextEditing: "Text Editing",
    chatContacts: "Contacts",
    chatAlphabetical: "Sort Contacts Alphabetically",
    chatAlphabeticalInfo: "Your contacts are sorted alphabetically by their display name.",
    chatAlphabeticalOff: "Your contacts are sorted by their status.",
    chatShowOffline: "Show Offline Contacts",
    chatShowOfflineInfo: "Offline contacts are shown in the configured category.",
    chatShowOfflineOff: "Offline contacts without unread messages are hidden from view.",
    chatGroupOffline: "Group Offline Contacts",
    chatGroupOfflineInfo: "Offline contacts are shown in a dedicated offline contacts category.",
    chatGroupOfflineOff: "Offline contacts are shown in their actual contact category.",
    toolbarVisibility: "Editing Toolbar Visibility",
    toolbarVisibilityInfo: "Choose when the markdown editing toolbar is shown above the chat input.",
    toolbarVisibilityChoices: "Editing Toolbar Visibility",
    inactive: "Hidden",
    dynamic: "Dynamic",
    "always-visible": "Always Visible",
    always_visible: "Always Visible",
    richText: "Use Rich Text Editor",
    richTextInfo: "See exactly the text you have typed, including text style marks.",
    richTextOff: "See and change the style of text as you type.",
    mermaidAutoload: "Diagram Auto-Load",
    mermaidAutoloadInfo: "Control if diagrams render automatically or wait for manual loading. Non-simple diagrams require manual loading.",
    never: "Never",
    "only-simple": "Only Simple",
    simple: "Only Simple",
    markdownHelp: "Markdown Help",
    markdownHelpInfo: "Open a full reference of supported syntax and chat-specific markdown behavior.",
    markdownHeading: "Headings and separators",
    markdownLists: "Ordered and unordered lists",
    markdownCode: "Inline code and code blocks",
    markdownTables: "Tables and quotes",
    markdownMath: "KaTeX math",
    markdownMermaid: "Mermaid diagrams",
    markdownFootnotes: "Footnotes and links",
    chatOptions: "Options",
    autoOpenIncoming: "Automatically Open Incoming Chats",
    autoOpenIncomingInfo: "Chats automatically open in the Sidebar when you receive new messages.",
    autoOpenIncomingOff: "Chats are highlighted when you have unread messages.",
    autoAcceptDirect: "Automatically Accept Incoming Direct Chats",
    autoAcceptDirectInfo: "Invitations to direct chats on TeamSpeak Servers need to be manually accepted",
    autoAcceptDirectOn: "Invitations to direct chats on TeamSpeak Servers are automatically accepted",
    chatSystemMessages: "Show Moderation Events",
    chatSystemMessagesOn: "Extra information like users joining and leaving a chat will be shown alongside chat messages.",
    chatSystemMessagesOff: "Extra information like users joining and leaving a chat will not be displayed.",
    chatUse24Hour: "Format timestamps to display as 24-hour",
    chatUse24HourOn: "Timestamps are shown in the 24-hour format.",
    chatUse24HourOff: "Timestamps are shown in the 12-hour format.",
    chatHistory: "Use Chats History",
    chatHistoryInfo: "Unread message notifications will be displayed right in your contact and group chats list.",
    chatHistoryOn: "All chats and unread message notifications will be displayed in a dedicated sidebar section.",
    chatHistoryOff: "Unread message notifications will be displayed right in your contact and group chats list.",
    chatAutoDownloadImages: "Automatically download images",
    chatAutoDownloadImagesInfo: "Automatically download image attachments in chats",
    chatAutoDownloadImagesOn: "Automatically download image attachments in chats",
    chatAutoDownloadImagesOff: "Automatically download image attachments in chats",
    ignoredUsers: "Ignored Users",
    noIgnoredUsers: "No ignored users",
    ignoredUsersInfo: "You can set other chat users as Ignored, meaning TeamSpeak will ignore any invites and messages from them",
    removeIgnoredUser: "Remove ignore",
    unknownIgnoredUser: "<Unknown>",
    ignoredUserDefaultServer: "Default chat server",
    osApplication: "Application",
    osAutoStart: "Start with Windows",
    osAutoStartInfo: "Start TeamSpeak with Windows.",
    osHideWindow: "Hide TeamSpeak in the taskbar",
    osHideWindowInfo: "Choose whether (and when) TeamSpeak is hidden in the taskbar",
    osNever: "Never",
    osMinimize: "When minimized",
    osClose: "When closed",
    osBoth: "Both",
    osHideWindowWarning: "This will cause the application to continue running in the background when attempting to close it by any means other than the exit option in the Systray!\nWe would recommend to use 'On Minimize' instead and minimize the window rather than closing it.",
    osWarningTitle: "Warning",
    osWarningConfirmRequired: "I'm sure",
    osWarningCancel: "Cancel",
    osWarningConfirm: "Confirm",
    aboutReportIssue: "Report Issue",
    aboutReportContent: "Report Content",
    aboutUpdates: "Updates",
    aboutUpToDate: "TeamSpeak is up to date",
    aboutCheckingForUpdates: "Checking for updates…",
    aboutCheckForUpdates: "Check for Updates",
    aboutLatestChanges: "Latest Changes",
    aboutChangelog: "Changelog",
    aboutWebBuildSummary: "Source-replica build of the TeamSpeak web client",
    aboutShowMore: "Show more",
    aboutShowLess: "Show less",
    aboutOpenSourceLicenses: "Open Source Licenses",
    aboutLicensesUnavailable: "Unable to load license data.",
    aboutChangelogUnavailable: "Unable to load changelog.",
    aboutChangelogNewFeatures: "New Features",
    aboutChangelogFixes: "Fixes",
    aboutChangelogImprovements: "Improvements",
    aboutChangelogChanges: "Changes",
    aboutChangelogRemoved: "Removed",
    aboutChangelogKnownIssues: "Known Issues",
    aboutChangelogStreaming: "Streaming",
    today: "Today",
    aboutTerms: "Terms and Conditions",
    aboutBuildDate: "Build Date",
    aboutChromium: "Chromium Version",
    aboutWebRuntime: "Web Runtime",
    osFlashOnPoke: "Flash taskbar on poke",
    osFlashOnPokeOn: "Flash the taskbar icon when you receive a poke",
    osFlashOnPokeOff: "Do not flash the taskbar on poke",
    osFlashOnMessage: "Flash taskbar on message",
    osFlashOnMessageOn: "Flash the taskbar icon when you receive a new message",
    osFlashOnMessageOff: "Do not flash the taskbar on new messages",
    osMuteOnLock: "Mute microphone when locked",
    osMuteOnLockInfo: "Mute the microphone when the computer is locked.",
    whispering: "Whispering",
    whisperReceive: "Receive whispers",
    whisperReceiveInfo: "Select who may whisper you.",
    whisperReceiveAll: "Allow All",
    whisperReceiveAllInfo: "Allow everybody to whisper you",
    whisperReceiveDeny: "Deny All",
    whisperReceiveDenyInfo: "Nobody may whisper you",
    whisperListsSettings: "Whisper lists",
    whisperListsSettingsInfo: "Manage whisper targets for clients, channels, and groups.",
    openWhisperLists: "Open whisper lists",
    whisperListsUnavailable: "Connect to a server to read group whisper targets.",
    noWhisperLists: "No whisper lists yet.",
    whisperGeneral: "General",
    whisperLivePreview: "Enable live preview",
    whisperLivePreviewEnabled: "Clients and channels are highlighted in the server tree.",
    whisperLivePreviewDisabled: "Whisper previews are disabled in the server tree.",
    whisperList: "Whisper list",
    whisperNewList: "New whisper list",
    whisperRenameList: "Rename whisper list",
    whisperDeleteList: "Delete whisper list",
    whisperDeleteConfirm: "Delete this whisper list and all associated hotkeys?",
    whisperKeybindings: "Keybindings",
    whisperEdit: "Edit",
    whisperListEmpty: "No whisper list selected.",
    whisperListSelect: "Select whisper list",
    whisperListNewPlaceholder: "New whisper list name",
    whisperHotkey: "Whisper list",
    whisperHotkeyValue: "Hold Shift + Y",
    videoHardware: "Hardware Acceleration",
    openH264: "Use Cisco OpenH264",
    openH264On: "The client is allowed to use the OpenH264 Video Codec provided by Cisco Systems, Inc. for video encoding and decoding",
    openH264Off: "The client doesn't use the OpenH264 Video Codec provided by Cisco Systems, Inc. for video encoding and decoding",
    hardwareAcceleration: "Use Hardware Acceleration",
    hardwareAccelerationOn: "The client is allowed to use dedicated hardware for encoding/decoding of streams",
    hardwareAccelerationOff: "The client doesn't use dedicated hardware for encoding/decoding of streams",
    videoAdvanced: "Change specific hardware backends and configure advanced settings",
    videoEncoding: "Encoding",
    videoDecoding: "Decoding",
    videoBackendInfo: "The browser uses the available WebRTC codec backends.",
    videoAV1: "AV1",
    videoH264: "H.264",
    videoVP9: "VP9",
    videoVP8: "VP8",
    videoUnsupported: "Unsupported Codec",
    notificationsSummary: "Configure poke sounds and the event notification list.",
    notificationBehavior: "Web notifications",
    notificationBehaviorInfo: "Only local alerts that this web client can handle directly are shown.",
    pokeSound: "Poke sound",
    pokeSoundOn: "Play one short alert when someone pokes you.",
    pokeSoundOff: "Show incoming pokes only in Chat and Notifications.",
    channelSwitchSound: "Channel switch sound",
    channelSwitchSoundOn: "Play the channel switch sound when the server confirms the move.",
    channelSwitchSoundOff: "Show the channel change in the interface.",
    eventFeed: "Keep event notifications",
    eventFeedOn: "Keep connection, error, poke, and channel events in the top notification menu.",
    eventFeedOff: "Stop adding new events to the top notification menu.",
    notificationSound: "Sound notifications",
    notificationDevice: "Output device",
    voice: "Use playback device",
    default_device: "Default device",
    none: "None",
    notificationDeviceInfo: "The device used for sound notifications",
    notificationVolume: "Volume",
    notificationVolumeInfo: "Adjust the volume of sound notifications.",
    notificationSystem: "System notifications",
    notificationGlobalPrivate: "Global private chat",
    notificationGlobalGroup: "Global group chat",
    notificationServerPrivate: "Server private chat",
    notificationChannelChat: "Channel chat",
    notificationSystemInfo: "You will receive system notifications.",
    systemNotificationMode: "System notification state",
    systemDisabledTooltip: "No notifications",
    systemEnabledTooltip: "System notification alert",
    systemDisabledDesc: "You will not receive system notifications.",
    systemEnabledDesc: "You will receive system notifications.",
    notificationConnections: "Connections",
    notificationMessaging: "Messaging",
    notificationChannelSwitching: "Channel Switching",
    notificationStatus: "Status",
    notificationModeration: "Moderation",
    notificationSettings: "Settings",
    notificationWhisper: "Whisper",
    notificationStream: "Stream Events",
    notificationCalls: "Calls",
    notificationRecording: "Recording",
    notificationWarnings: "Warnings",
    notificationConnected: "You connected to a server",
    notificationDisconnected: "You disconnected from a server",
    notificationFailed: "You failed to connect to a server",
    notificationReceived: "You received a message",
    notificationSent: "You sent a message",
    notificationMovedSelf: "You moved to another channel",
    notificationMovedIn: "Someone moved to your channel",
    notificationMovedOut: "Someone moved out of your channel",
    notificationMicrophone: "You changed your microphone status",
    notificationSpeakers: "You changed your speakers status",
    notificationAway: "You changed your away status",
    notificationPermission: "Your assigned permission group changed",
    notificationChannelRecording: "Someone in your channel is recording",
    notificationTalkPowerSelf: "You have requested Talk Power",
    notificationTalkPowerOther: "Someone is requesting Talk Power",
    notificationRemovedSelf: "You were removed from the channel",
    notificationRemovedOther: "Someone was removed from your channel",
    notificationSettingsSelf: "You changed the settings of a channel or server",
    notificationSettingsOther: "Someone changed the settings of a channel or server",
    notificationWhisperReceived: "Someone whispers to you",
    notificationWhisperMuted: "Whisper when muted or without Talk Power",
    notificationWhisperError: "Whisper error",
    notificationWhisperNoTarget: "No valid whisper target found",
    notificationWhisperInvalidList: "The whisper list is invalid or corrupted",
    notificationPermissionError: "Insufficient permission",
    notificationStreamStarted: "Stream Started",
    notificationStreamStopped: "Stream Stopped",
    notificationIncomingCall: "Incoming call",
    notificationOutgoingCall: "Outgoing call",
    notificationRecordingStarted: "Recording started",
    notificationRecordingStopped: "Recording stopped",
    notificationRecordingPaused: "Recording paused",
    notificationRecordingResumed: "Recording resumed",
    notificationMutedTalking: "You are talking while being muted",
    notificationError: "An error occurred",
    notificationSelfConnected: "Connected to a server",
    notificationConnectionLost: "Server connection lost",
    notificationSelfDisconnected: "Disconnected from a server",
    notificationConnectionFailed: "Connection failed",
    notificationTextFromClient: "You received a text message from a client",
    notificationTextFromChannel: "You received a text message in channel chat",
    notificationTextFromServer: "You received a text message in server chat",
    notificationGlobalFirst: "You received a new global message",
    notificationGlobalFollowUp: "You received a follow-up global message",
    notificationChatInvite: "You received a chat invitation",
    notificationPoke: "You were poked",
    notificationTextToClient: "You sent a text message to a client",
    notificationTextToChannel: "You sent a text message to channel chat",
    notificationTextToServer: "You sent a text message to server chat",
    notificationGlobalSent: "You sent a global message",
    notificationSelfSwitched: "You switched channels",
    notificationSelfGotMoved: "You were moved to another channel",
    notificationSelfSwitchedRecording: "You switched to a channel where someone is recording",
    notificationCurrentJoined: "Someone joined your channel",
    notificationCurrentMovedIn: "Someone was moved to your channel",
    notificationCurrentKickedIn: "Someone was kicked into your channel",
    notificationCurrentConnected: "Someone connected to the server in your channel",
    notificationCurrentLeft: "Someone left your channel",
    notificationCurrentMovedOut: "Someone was moved out of your channel",
    notificationCurrentKickedOut: "Someone was kicked out of your channel",
    notificationCurrentDisconnected: "Someone in your channel disconnected from the server",
    notificationCurrentLost: "Someone in your channel lost connection",
    notificationMicActivated: "Microphone activated",
    notificationMicDeactivated: "Microphone muted",
    notificationSpeakersActivated: "Sound activated",
    notificationSpeakersDeactivated: "Sound muted",
    notificationAwayStarted: "You went away",
    notificationAwayBack: "You came back",
    notificationChannelGroupChanged: "Your channel group changed",
    notificationServerGroupAssigned: "A server group was assigned to you",
    notificationServerGroupRevoked: "A server group was revoked from you",
    notificationRecordingStartedInChannel: "Someone in your channel started recording",
    notificationRecordingStoppedInChannel: "Someone in your channel stopped recording",
    notificationTalkPowerGranted: "You were granted Talk Power",
    notificationTalkPowerRevoked: "Your Talk Power was revoked",
    notificationSelfKickedChannel: "You were kicked from the channel",
    notificationSelfKickedServer: "You were kicked from the server",
    notificationSelfBanned: "You were banned from the server",
    notificationCurrentRemoved: "Someone was removed from your channel",
    notificationCurrentKickedServer: "Someone in your channel was kicked from the server",
    notificationCurrentBanned: "Someone in your channel was banned from the server",
    notificationSelfServerEdited: "You edited the server configuration",
    notificationSelfChannelCreated: "You created a channel",
    notificationSelfChannelEdited: "You edited a channel",
    notificationSelfChannelDeleted: "You deleted a channel",
    notificationSelfChannelMoved: "You moved a channel",
    notificationServerChannelEdited: "Someone changed channel or server settings",
    notificationCurrentChannelEdited: "Your current channel was edited",
    showAdvanced: "Show advanced",
    noActions: "No actions",
    hideAdvanced: "Hide advanced",
    warnings: "Warning",
    cancel: "Cancel",
    confirm: "Confirm",
    advancedEditingInfo: "Editing the advanced options for this setting…",
    advancedCloseWarning: "If you close this section, any changes you made will no longer take effect",
    listen: "Listen",
    notificationGroupOn: "Sound notifications in this section are enabled.",
    notificationGroupOff: "All sound notifications in this section are disabled.",
    notificationMode: "Sound notification state",
    disabled: "Disabled",
    enabled: "Enabled",
    important: "Play while muted or away",
    "0": "Disabled",
    "1": "Enabled",
    "2": "Play while muted or away",
    clientName: "TeamSpeak-compatible web client",
    version: "Version", buildNumber: "Build Number", details: "Client Details",
    close: "Close", settingsNavigation: "Settings categories",
    themeChoices: "Stock Theme", layoutChoices: "Server Sidebar", microphoneChoices: "Microphone mode",
    guest: "Guest", disconnected: "Disconnected",
  },
};

const settingsSymbols = {
  settings: "settings", identity: "identity", appearance: "appearance",
  account: "account", privacy: "privacy", video: "stream_playing", chats: "settings_chat", whispers: "whispers",
  notifications: "settings_notifications", files: "files", os: "behavior", remote: "settings_addons",
  audio: "settings_audio", keybindings: "keybindings", info: "mode_info", chevron: "chevron",
  audioInput: "audio_input", audioOutput: "audio_output",
  notificationDisabled: "item_close", notificationEnabled: "item_accept", notificationImportant: "item_pin",
  notificationListen: "phonetic_available", notificationCollapse: "item_collapse", notificationExpand: "item_expand",
  transferCopy: "item_copy", transferFolder: "folder_action",
  transferAdd: "add", transferRemove: "remove",
  empty: "empty", navigationBack: "navigation_back", navigationForward: "navigation_forward",
  globe: "globe", itemClose: "item_close",
  itemIndent: "navigation_forward",
  teamspeakLogo: "teamspeak_logo", teamspeakLabel: "teamspeak_label",
  checkboxTick: "checkbox_tick",
  identityAdd: "add", identityRemove: "remove", identityEdit: "item_edit",
  identityCurrent: "mode_server_compact",
  identityExpand: "item_expand", identityHome: "bookmark",
  identityAccept: "item_accept", identityCancel: "item_close",
  twitter: "brands-twitter", facebook: "brands-facebook", instagram: "brands-instagram",
  twitch: "brands-twitch", youtube: "brands-youtube",
};

const icons = Object.fromEntries(Object.entries(settingsSymbols).map(([name, symbol]) => [
  name,
  '<svg viewBox="0 0 22 22" aria-hidden="true"><use href="/ts-icons.svg#' + symbol + '"></use></svg>',
]));
for (const [name, symbol] of Object.entries({
  folder: "folder",
  refresh: "refresh",
  notificationDisabled: "item_close",
  notificationEnabled: "item_accept",
  notificationListen: "phonetic_available",
})) {
  icons[name] = '<svg viewBox="0 0 16 16" aria-hidden="true"><use href="/ts-icons.svg#' + symbol + '"></use></svg>';
}
icons.close = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>';
icons.chatContact = '<svg viewBox="0 0 23 23" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" d="M20.629 11.653a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM7.169 13.381a3.125 3.125 0 0 1 2.21-.915h4.5c.829 0 1.624.33 2.21.915.586.586.915 1.381.915 2.21v1.125a.875.875 0 1 1-1.75 0V15.59c0-.365-.145-.714-.402-.972a1.375 1.375 0 0 0-.973-.403h-4.5c-.365 0-.715.145-.973.403-.258.258-.403.607-.403.972v1.125a.875.875 0 1 1-1.75 0V15.59c0-.829.33-1.624.916-2.21ZM10.254 8.488a1.375 1.375 0 1 1 2.75 0 1.375 1.375 0 0 1-2.75 0Zm1.375-3.126a3.125 3.125 0 1 0 0 6.25 3.125 3.125 0 0 0 0-6.25Z"/></svg>';
icons.decline = '<svg viewBox="0 0 23 23" aria-hidden="true"><path d="m7.043 6.04 9.056 9.055M16.099 7.137 7.043 16.192"/></svg>';
icons.chatPoke = '<svg viewBox="0 0 16 16" aria-hidden="true"><use href="/ts-icons.svg#chat_poke_solid"></use></svg>';
icons.osWarning = '<svg viewBox="0 0 22 22" aria-hidden="true"><use href="/ts-icons.svg#warning"></use></svg>';
icons.teamspeakLogo = '<svg viewBox="0 0 22 22" aria-hidden="true"><use href="/ts-icons.svg#teamspeak_logo"></use></svg>';
icons.teamspeakLabel = '<svg viewBox="0 0 106 34" aria-hidden="true"><use href="/ts-icons.svg#teamspeak_label"></use></svg>';

const sections = [
  { id: "account", group: "user", label: "accountTab", icon: "account" },
  { id: "identity", group: "user", label: "identity", icon: "identity" },
  { id: "privacy", group: "user", label: "privacyTab", icon: "privacy" },
  { id: "appearance", group: "application", label: "appearance", icon: "appearance" },
  { id: "audio", group: "application", label: "audio", icon: "audio" },
  { id: "video", group: "application", label: "videoTab", icon: "video" },
  { id: "shortcuts", group: "application", label: "shortcuts", icon: "keybindings" },
  { id: "chats", group: "application", label: "chatsTab", icon: "chats" },
  { id: "whispers", group: "application", label: "whispersTab", icon: "whispers" },
  { id: "notifications", group: "application", label: "notificationsTab", icon: "notifications" },
  { id: "files", group: "application", label: "filesTab", icon: "files" },
  { id: "os", group: "application", label: "osTab", icon: "os" },
  { id: "remote-apps", group: "extensions", label: "remoteAppsTab", icon: "remote" },
  { id: "about", group: "information", label: "about", icon: "info" },
];

const groups = [
  { id: "user", label: "userGroup" },
  { id: "application", label: "applicationGroup" },
  { id: "extensions", label: "extensionsGroup" },
  { id: "information", label: "informationGroup" },
];

const choices = {
  theme: ["dark", "light"],
  micMode: ["open", "ptt", "muted"],
  pttKey: ["Space", "KeyV", "KeyB"],
  toolbarVisibility: SETTING_VALUES.toolbarVisibility,
  notificationMode: ["0", "1", "2"],
  notificationDevice: SETTING_VALUES.notificationDevices,
};

const NOTIFICATION_GROUPS = Object.freeze([
  { id: "connections", label: "notificationConnections", events: [
    ["connected", "notificationConnected"], ["disconnected", "notificationDisconnected"], ["failed", "notificationFailed"],
  ] },
  { id: "messaging", label: "notificationMessaging", events: [
    ["received", "notificationReceived"], ["sent", "notificationSent"],
  ] },
  { id: "channel_switching", label: "notificationChannelSwitching", events: [
    ["moved_self", "notificationMovedSelf"], ["moved_in", "notificationMovedIn"], ["moved_out", "notificationMovedOut"],
  ] },
  { id: "status", label: "notificationStatus", events: [
    ["microphone", "notificationMicrophone"], ["speakers", "notificationSpeakers"], ["away", "notificationAway"],
    ["permission", "notificationPermission"], ["recording", "notificationChannelRecording"],
  ] },
  { id: "moderation", label: "notificationModeration", events: [
    ["talk_power_self", "notificationTalkPowerSelf"], ["talk_power_other", "notificationTalkPowerOther"],
    ["removed_self", "notificationRemovedSelf"], ["removed_other", "notificationRemovedOther"],
  ] },
  { id: "settings", label: "notificationSettings", events: [
    ["changed_self", "notificationSettingsSelf"], ["changed_other", "notificationSettingsOther"],
  ] },
  { id: "whisper", label: "notificationWhisper", events: [
    ["received", "notificationWhisperReceived"], ["muted", "notificationWhisperMuted"], ["error", "notificationWhisperError"],
  ] },
  { id: "stream", label: "notificationStream", events: [
    ["started", "notificationStreamStarted"], ["stopped", "notificationStreamStopped"],
  ] },
  { id: "calls", label: "notificationCalls", events: [
    ["incoming", "notificationIncomingCall"], ["outgoing", "notificationOutgoingCall"],
  ] },
  { id: "recording", label: "notificationRecording", events: [
    ["started", "notificationRecordingStarted"], ["stopped", "notificationRecordingStopped"],
    ["paused", "notificationRecordingPaused"], ["resumed", "notificationRecordingResumed"],
  ] },
  { id: "warnings", label: "notificationWarnings", events: [
    ["muted_talking", "notificationMutedTalking"], ["error", "notificationError"],
  ] },
]);

const NOTIFICATION_DEFAULTS = Object.freeze(Object.fromEntries(
  NOTIFICATION_GROUPS.flatMap(group => [
    [`settings.notifications.group.${group.id}`, true],
    ...group.events.map(([event]) => [
      `settings.notifications.event.${group.id}.${event}`,
      group.id === "warnings" && event === "muted_talking" ? "0" : "1",
    ]),
  ]),
));

const NOTIFICATION_MESSAGE_DEFAULTS = Object.freeze({
  "settings.notifications.message.global_private": "1",
  "settings.notifications.message.global_group": "1",
  "settings.notifications.message.server_private": "1",
  "settings.notifications.message.channel": "1",
});

const NOTIFICATION_ADVANCED = Object.freeze({
  "connections.connected": [
    ["self_connected", "notificationSelfConnected"],
  ],
  "connections.disconnected": [
    ["self_disconnected", "notificationSelfDisconnected"],
    ["connection_lost", "notificationConnectionLost"],
  ],
  "connections.failed": [
    ["connection_failed", "notificationConnectionFailed"],
  ],
  "messaging.received": [
    ["text_client", "notificationTextFromClient"],
    ["text_channel", "notificationTextFromChannel"],
    ["text_server", "notificationTextFromServer"],
    ["global_first", "notificationGlobalFirst"],
    ["global_follow_up", "notificationGlobalFollowUp"],
    ["chat_invite", "notificationChatInvite"],
    ["poke", "notificationPoke"],
  ],
  "messaging.sent": [
    ["text_client", "notificationTextToClient"],
    ["text_channel", "notificationTextToChannel"],
    ["text_server", "notificationTextToServer"],
    ["global", "notificationGlobalSent"],
  ],
  "channel_switching.moved_self": [
    ["switched", "notificationSelfSwitched"],
    ["got_moved", "notificationSelfGotMoved"],
  ],
  "channel_switching.moved_in": [
    ["joined", "notificationCurrentJoined"],
    ["moved_in", "notificationCurrentMovedIn"],
    ["kicked_in", "notificationCurrentKickedIn"],
    ["connected", "notificationCurrentConnected"],
  ],
  "channel_switching.moved_out": [
    ["left", "notificationCurrentLeft"],
    ["moved_out", "notificationCurrentMovedOut"],
    ["kicked_out", "notificationCurrentKickedOut"],
    ["disconnected", "notificationCurrentDisconnected"],
    ["lost_connection", "notificationCurrentLost"],
  ],
  "status.microphone": [
    ["activated", "notificationMicActivated"],
    ["deactivated", "notificationMicDeactivated"],
  ],
  "status.speakers": [
    ["activated", "notificationSpeakersActivated"],
    ["deactivated", "notificationSpeakersDeactivated"],
  ],
  "status.away": [
    ["away", "notificationAwayStarted"],
    ["back", "notificationAwayBack"],
  ],
  "status.permission": [
    ["channel_group", "notificationChannelGroupChanged"],
    ["server_assigned", "notificationServerGroupAssigned"],
    ["server_revoked", "notificationServerGroupRevoked"],
  ],
  "status.recording": [
    ["started", "notificationRecordingStartedInChannel"],
    ["stopped", "notificationRecordingStoppedInChannel"],
    ["switched_recording", "notificationSelfSwitchedRecording"],
  ],
  "moderation.talk_power_self": [
    ["granted", "notificationTalkPowerGranted"],
    ["revoked", "notificationTalkPowerRevoked"],
  ],
  "moderation.talk_power_other": [
    ["requested", "notificationTalkPowerOther"],
  ],
  "moderation.removed_self": [
    ["channel_kick", "notificationSelfKickedChannel"],
    ["server_kick", "notificationSelfKickedServer"],
    ["ban", "notificationSelfBanned"],
  ],
  "moderation.removed_other": [
    ["channel_removed", "notificationCurrentRemoved"],
    ["server_kick", "notificationCurrentKickedServer"],
    ["ban", "notificationCurrentBanned"],
  ],
  "settings.changed_self": [
    ["server", "notificationSelfServerEdited"],
    ["channel_created", "notificationSelfChannelCreated"],
    ["channel_edited", "notificationSelfChannelEdited"],
    ["channel_deleted", "notificationSelfChannelDeleted"],
    ["channel_moved", "notificationSelfChannelMoved"],
  ],
  "settings.changed_other": [
    ["current_channel", "notificationCurrentChannelEdited"],
  ],
  "whisper.received": [["received", "notificationWhisperReceived"]],
  "whisper.muted": [["no_input", "notificationWhisperMuted"]],
  "whisper.error": [
    ["no_selection", "notificationWhisperNoTarget"],
    ["invalid_list", "notificationWhisperInvalidList"],
  ],
  "stream.started": [["started", "notificationStreamStarted"]],
  "stream.stopped": [["stopped", "notificationStreamStopped"]],
  "calls.incoming": [["incoming", "notificationIncomingCall"]],
  "calls.outgoing": [["outgoing", "notificationOutgoingCall"]],
  "recording.started": [["started", "notificationRecordingStarted"]],
  "recording.stopped": [["stopped", "notificationRecordingStopped"]],
  "recording.paused": [["paused", "notificationRecordingPaused"]],
  "recording.resumed": [["resumed", "notificationRecordingResumed"]],
  "warnings.muted_talking": [["muted_talking", "notificationMutedTalking"]],
  "warnings.error": [
    ["generic", "notificationError"],
    ["permission", "notificationPermissionError"],
  ],
});

const NOTIFICATION_ADVANCED_DEFAULTS = Object.freeze(Object.fromEntries(
  Object.entries(NOTIFICATION_ADVANCED).flatMap(([eventKey, children]) => children.map(([childId]) => [
    `settings.notifications.advanced.${eventKey}.${childId}`, "1",
  ])),
));

const NOTIFICATION_NATIVE_CATEGORIES = Object.freeze({
  channel_switching: 0,
  messaging: 1,
  connections: 2,
  status: 3,
  moderation: 4,
  settings: 5,
  whisper: 6,
  warnings: 7,
  stream: 8,
  calls: 9,
  recording: 10,
});

const NOTIFICATION_NATIVE_COALESCED = Object.freeze({
  "channel_switching.moved_self": 0,
  "channel_switching.moved_in": 1,
  "channel_switching.moved_out": 2,
  "messaging.received": 0,
  "messaging.sent": 1,
  "connections.connected": 0,
  "connections.disconnected": 1,
  "connections.failed": 2,
  "status.microphone": 0,
  "status.speakers": 1,
  "status.away": 2,
  "status.permission": 3,
  "status.recording": 4,
  "moderation.talk_power_self": 0,
  "moderation.talk_power_other": 1,
  "moderation.removed_self": 2,
  "moderation.removed_other": 3,
  "settings.changed_self": 0,
  "settings.changed_other": 1,
  "whisper.received": 0,
  "whisper.muted": 1,
  "whisper.error": 2,
  "stream.started": 0,
  "stream.stopped": 1,
  "calls.incoming": 0,
  "calls.outgoing": 1,
  "recording.started": 10,
  "recording.stopped": 11,
  "recording.paused": 12,
  "recording.resumed": 13,
  "warnings.muted_talking": 0,
  "warnings.error": 1,
});

const NOTIFICATION_NATIVE_EVENTS = Object.freeze({
  "connections.connected.self_connected": [2, 0],
  "connections.disconnected.self_disconnected": [2, 1],
  "connections.disconnected.connection_lost": [2, 2],
  "connections.failed.connection_failed": [2, 3],
  "messaging.received.text_client": [1, 0],
  "messaging.received.text_channel": [1, 2],
  "messaging.received.text_server": [1, 4],
  "messaging.received.global_first": [7, 1],
  "messaging.received.global_follow_up": [7, 2],
  "messaging.received.chat_invite": [7, 3],
  "messaging.received.poke": [1, 6],
  "messaging.sent.text_client": [1, 1],
  "messaging.sent.text_channel": [1, 3],
  "messaging.sent.text_server": [1, 5],
  "messaging.sent.global": [7, 0],
  "channel_switching.moved_self.switched": [0, 0],
  "channel_switching.moved_self.got_moved": [0, 1],
  "channel_switching.moved_self.switched_recording": [0, 16],
  "channel_switching.moved_in.joined": [0, 5],
  "channel_switching.moved_in.moved_in": [0, 7],
  "channel_switching.moved_in.kicked_in": [0, 9],
  "channel_switching.moved_in.connected": [0, 13],
  "channel_switching.moved_out.left": [0, 6],
  "channel_switching.moved_out.moved_out": [0, 8],
  "channel_switching.moved_out.kicked_out": [0, 10],
  "channel_switching.moved_out.disconnected": [0, 14],
  "channel_switching.moved_out.lost_connection": [0, 15],
  "status.microphone.activated": [3, 4],
  "status.microphone.deactivated": [3, 3],
  "status.speakers.activated": [3, 6],
  "status.speakers.deactivated": [3, 5],
  "status.away.away": [3, 7],
  "status.away.back": [3, 8],
  "status.permission.channel_group": [3, 9],
  "status.permission.server_assigned": [3, 10],
  "status.permission.server_revoked": [3, 11],
  "status.recording.started": [3, 12],
  "status.recording.stopped": [3, 13],
  "status.recording.switched_recording": [0, 16],
  "moderation.talk_power_self.granted": [3, 0],
  "moderation.talk_power_self.revoked": [3, 1],
  "moderation.talk_power_other.requested": [3, 2],
  "moderation.removed_self.channel_kick": [0, 2],
  "moderation.removed_self.server_kick": [0, 3],
  "moderation.removed_self.ban": [0, 4],
  "moderation.removed_other.channel_removed": [0, 10],
  "moderation.removed_other.server_kick": [0, 11],
  "moderation.removed_other.ban": [0, 12],
  "settings.changed_self.server": [5, 0],
  "settings.changed_self.channel_created": [4, 0],
  "settings.changed_self.channel_edited": [4, 1],
  "settings.changed_self.channel_deleted": [4, 2],
  "settings.changed_self.channel_moved": [4, 3],
  "settings.changed_other.server_channel": [5, 1],
  "settings.changed_other.current_channel": [4, 4],
  "whisper.received.received": [11, 0],
  "whisper.muted.no_input": [10, 0],
  "whisper.error.no_selection": [10, 1],
  "whisper.error.invalid_list": [10, 2],
  "stream.started.started": [13, 0],
  "stream.stopped.stopped": [13, 1],
  "calls.incoming.incoming": [14, 0],
  "calls.outgoing.outgoing": [14, 1],
  "recording.started.started": [15, 0],
  "recording.stopped.stopped": [15, 1],
  "recording.paused.paused": [15, 2],
  "recording.resumed.resumed": [15, 3],
  "warnings.muted_talking.muted_talking": [6, 0],
  "warnings.error.generic": [8, 0],
  "warnings.error.permission": [9, 0],
});

export function parseNotificationStoredJson(raw, fallback) {
  try {
    let value = JSON.parse(raw || "null");
    if (typeof value === "string") value = JSON.parse(value);
    return value && typeof value === "object" ? value : fallback;
  } catch (_) {
    return fallback;
  }
}

function readStoredJson(key, fallback) {
  return parseNotificationStoredJson(localStorage.getItem(key), fallback);
}

function nativeNotificationStorageOverrides() {
  const overrides = {};
  const categoryToGroup = Object.fromEntries(
    Object.entries(NOTIFICATION_NATIVE_CATEGORIES).map(([group, category]) => [String(category), group]),
  );
  const sound = readStoredJson(SOUND_NOTIFICATIONS_STORAGE_KEY, []);
  if (Array.isArray(sound)) {
    for (const category of sound) {
      const groupId = categoryToGroup[String(category.eventCategory)];
      if (!groupId) continue;
      overrides[`settings.notifications.group.${groupId}`] = category.globalEnabledState !== false;
      for (const item of category.groupItems || []) {
        const eventId = Object.entries(NOTIFICATION_NATIVE_COALESCED)
          .find(([key, value]) => key.startsWith(`${groupId}.`) && value === item.coalescedEventType)?.[0]
          ?.split(".").slice(1).join(".");
        if (!eventId) continue;
        overrides[`settings.notifications.event.${groupId}.${eventId}`] = normalizeStoredNotificationMode(item.state);
        if (item.isAdvanced === true) overrides[`settings.notifications.advanced.open.${groupId}.${eventId}`] = true;
        for (const child of item.coalescedSettings || []) {
          const childId = Object.entries(NOTIFICATION_NATIVE_EVENTS)
            .find(([key, pair]) => key.startsWith(`${groupId}.${eventId}.`)
              && pair[0] === child.mapper?.defaultEventType && pair[1] === child.mapper?.subType)?.[0]
            ?.split(".").slice(2).join(".");
          if (childId) overrides[`settings.notifications.advanced.${groupId}.${eventId}.${childId}`] = normalizeStoredNotificationMode(child.state);
        }
      }
    }
  }
  const messages = readStoredJson(MESSAGE_NOTIFICATIONS_STORAGE_KEY, {});
  for (const [scope, state] of Object.entries(messages)) {
    if (["0", "1", "2", "3"].includes(scope)) overrides[
      [
        "settings.notifications.message.global_private",
        "settings.notifications.message.global_group",
        "settings.notifications.message.server_private",
        "settings.notifications.message.channel",
      ][Number(scope)]
    ] = normalizeStoredNotificationMode(state);
  }
  return overrides;
}

function normalizeStoredNotificationMode(value) {
  const aliases = { disabled: "0", enabled: "1", important: "2" };
  const normalized = aliases[value] ?? String(value ?? "");
  return ["0", "1", "2"].includes(normalized) ? normalized : "1";
}

function nativeNotificationBlobs(prefs) {
  const sound = [...NOTIFICATION_GROUPS].sort((a, b) =>
    NOTIFICATION_NATIVE_CATEGORIES[a.id] - NOTIFICATION_NATIVE_CATEGORIES[b.id]
  ).map(group => ({
    eventCategory: NOTIFICATION_NATIVE_CATEGORIES[group.id],
    globalEnabledState: prefs[`settings.notifications.group.${group.id}`] !== false,
    groupItems: group.events.map(([eventId]) => {
      const eventKey = `${group.id}.${eventId}`;
      const children = NOTIFICATION_ADVANCED[eventKey] || [];
      return {
        coalescedSettings: children.map(([childId]) => {
          const pair = NOTIFICATION_NATIVE_EVENTS[`${eventKey}.${childId}`] || [0, 0];
          return {
            mapper: { defaultEventType: pair[0], subType: pair[1] },
            state: Number(prefs[`settings.notifications.advanced.${group.id}.${eventId}.${childId}`] ?? "1"),
          };
        }),
        state: Number(prefs[`settings.notifications.event.${group.id}.${eventId}`] ?? "1"),
        isAdvanced: prefs[`settings.notifications.advanced.open.${group.id}.${eventId}`] === true,
        coalescedEventType: NOTIFICATION_NATIVE_COALESCED[eventKey],
      };
    }),
  }));
  const message = {
    "0": Number(prefs["settings.notifications.message.global_private"] ?? "1"),
    "1": Number(prefs["settings.notifications.message.global_group"] ?? "1"),
    "2": Number(prefs["settings.notifications.message.server_private"] ?? "1"),
    "3": Number(prefs["settings.notifications.message.channel"] ?? "1"),
  };
  return { sound, message };
}

function persistNativeNotificationBlobs(prefs) {
  try {
    const blobs = nativeNotificationBlobs(prefs);
    localStorage.setItem(SOUND_NOTIFICATIONS_STORAGE_KEY, JSON.stringify(blobs.sound));
    localStorage.setItem(MESSAGE_NOTIFICATIONS_STORAGE_KEY, JSON.stringify(blobs.message));
  } catch (_) {}
}

const LANGUAGE_TITLES = Object.freeze({
  de: "Deutsch",
  en: "English",
  es: "Español",
  es_MX: "Español (México)",
  fr: "Français",
  pl: "Polski",
  pt_BR: "Português (Brasil)",
  ru: "Русский",
  zh_Hans: "简体中文",
});

const SIDEBAR_ICON_OPTIONS = Object.freeze([
  Object.freeze({
    value: SIDEBAR_ICON_VIEW_MODE.SMALL,
    label: "iconSmall",
    image: "/images/icons/delay_low.svg",
  }),
  Object.freeze({
    value: SIDEBAR_ICON_VIEW_MODE.LARGE,
    label: "iconLarge",
    image: "/images/icons/delay_medium.svg",
  }),
  Object.freeze({
    value: SIDEBAR_ICON_VIEW_MODE.LARGE_WHEN_COLLAPSED,
    label: "iconLargeCollapsed",
    image: "/images/icons/delay_high.svg",
  }),
]);

const NATIVE_LOCALE_CACHE = new Map();
const notificationEventContainers = new WeakMap();
let nativeLocaleRequest = 0;

const fixedLabels = { zh: "简体中文", en: "English", KeyV: "V", KeyB: "B" };

function translationLanguage(language) {
  return normalizeLanguage(language) === "zh_Hans" ? "zh" : "en";
}

function selectLocaleCount(value, count) {
  const choices = String(value ?? "")
    .split("|")
    .map(choice => choice.trim());
  if (choices.length < 2) return choices[0] || "";
  return count === 1 ? choices[0] : choices[1];
}

function labelsForLanguage(language) {
  const code = normalizeLanguage(language);
  const builtIn = copy[translationLanguage(code)] || copy.en;
  const original = NATIVE_LOCALE_CACHE.get(code) || {};
  return {
    ...copy.en,
    ...builtIn,
    ...original,
    general: original["universal.general"] || builtIn.general,
    servers: selectLocaleCount(original["universal.servers"] || builtIn.servers, 1),
    chats: selectLocaleCount(original["universal.chats"] || builtIn.chats, 28),
    stockTheme: original["settings.appearance.theme.stock"] || builtIn.stockTheme,
    stockThemeInfo: original["settings.appearance.theme.stock.info"] || builtIn.stockThemeInfo,
    userTheme: original["settings.appearance.theme.user"] || builtIn.userTheme,
    userThemeDisabled: original["settings.appearance.theme.user.disabled"] || builtIn.userThemeDisabled,
    userThemeEnabled: original["settings.appearance.theme.user.enabled"] || builtIn.userThemeEnabled,
    displaySize: original["settings.appearance.display_size"] || builtIn.displaySize,
    displaySizeInfo: original["settings.appearance.display_size.info"] || builtIn.displaySizeInfo,
    language: original["settings.appearance.language"] || builtIn.language,
    languageInfo: original["settings.appearance.language.info"] || builtIn.languageInfo,
    languageWarning: original["settings.appearance.language.warning.restart_required"] || builtIn.languageWarning,
    languageRestartPrompt: original["settings.appearance.language.warning.restart_required.popup"] || builtIn.languageRestartPrompt,
    warningTitle: selectLocaleCount(original["universal.warnings"] || builtIn.warningTitle, 1),
    cancel: original["universal.cancel"] || builtIn.cancel,
    confirm: original["universal.confirm"] || builtIn.confirm,
    sidebarIconMode: original["settings.appearance.sidebar.icon_view_mode"] || builtIn.sidebarIconMode,
    sidebarIconModeInfo: original["settings.appearance.sidebar.icon_view_mode.info"] || builtIn.sidebarIconModeInfo,
    iconLargeCollapsed: original["settings.appearance.sidebar.icon_view_mode.large_collapsed"] || builtIn.iconLargeCollapsed,
    treeStyle: original["settings.appearance.server.tree_style"] || builtIn.treeStyle,
    treeStyleInfo: original["settings.appearance.server.tree_style.info"] || builtIn.treeStyleInfo,
    chatStyle: original["settings.appearance.chat.style"] || builtIn.chatStyle,
    chatStyleInfo: original["settings.appearance.chat.style.info"] || builtIn.chatStyleInfo,
    noThemes: original["settings.themes.empty"] || builtIn.noThemes,
    openThemeDirectory: original["settings.themes.open_directory.title"] || builtIn.openThemeDirectory,
    reloadThemes: original["settings.themes.refresh.tooltip"] || builtIn.reloadThemes,
    chooseThemeAbove: original["settings.themes.choose_above"] || builtIn.chooseThemeAbove,
    themeDocumentation: original["settings.remote_apps.documentation.tooltip"] || builtIn.themeDocumentation,
    remoteAppsTab: original["settings.remote_apps.title"] || builtIn.remoteAppsTab,
    remoteAppsGlobal: original["universal.global"] || builtIn.remoteAppsGlobal,
    remoteAppsEnabled: original["universal.enabled"] || builtIn.remoteAppsEnabled,
    remoteAppsEnabledInfo: original["settings.remote_apps.enabled.info"] ||
      builtIn.remoteAppsEnabledInfo,
    remoteAppsPort: original["universal.port"] || builtIn.remoteAppsPort,
    remoteAppsPortInfo: original["settings.remote_apps.port.info"] ||
      builtIn.remoteAppsPortInfo,
    remoteAppsAllowLan: original["settings.remote_apps.remote_access.title"] ||
      builtIn.remoteAppsAllowLan,
    remoteAppsComingSoon: original["universal.coming_soon"] ||
      original["settings.remote_apps.remote_access.not_available"] ||
      builtIn.remoteAppsComingSoon,
    remoteAppsAllowLanInfo: original["settings.remote_apps.remote_access.info"] ||
      builtIn.remoteAppsAllowLanInfo,
    remoteAppsPermissions: original["settings.remote_apps.permissions.title"] ||
      builtIn.remoteAppsPermissions,
    remoteAppsPermissionsEmpty: original["settings.remote_apps.permissions.empty"] ||
      builtIn.remoteAppsPermissionsEmpty,
    remoteAppsInstalled: original["settings.remote_apps.installed.title"] ||
      builtIn.remoteAppsInstalled,
    remoteAppsInstalledEmpty: original["settings.remote_apps.installed.empty"] ||
      builtIn.remoteAppsInstalledEmpty,
    remoteAppsDocumentation: original["settings.remote_apps.documentation.tooltip"] ||
      builtIn.remoteAppsDocumentation,
    remoteAppsStartError: original["settings.remote_apps.error.start"] ||
      builtIn.remoteAppsStartError,
    remoteAppsDeny: original["settings.remote_apps.app.deny"] || builtIn.remoteAppsDeny,
    remoteAppsAllow: original["settings.remote_apps.app.allow"] || builtIn.remoteAppsAllow,
    remoteAppsRemove: original["settings.remote_apps.remove"] || builtIn.remoteAppsRemove,
    themeLoading: builtIn.themeLoading,
    themeLoadFailed: builtIn.themeLoadFailed,
    themeApplyFailed: builtIn.themeApplyFailed,
    themeApplied: builtIn.themeApplied,
    compact: original["universal.compact"] || builtIn.compact,
    treeDetailed: original["filetransfer.info.detailed"] || builtIn.treeDetailed,
    small: original["universal.small"] || builtIn.small,
    medium: original["universal.quality.medium"] || builtIn.medium,
    large: original["universal.large"] || builtIn.large,
    lossResilience: original["settings.dev.loss_resilience.title"] || builtIn.lossResilience,
    lossResilienceInfo: original["settings.dev.loss_resilience.info"] || builtIn.lossResilienceInfo,
    opusFecSend: original["settings.dev.loss_resilience.opus_fec_send"] || builtIn.opusFecSend,
    opusFecSendInfo: original["settings.dev.loss_resilience.opus_fec_send.info"] || builtIn.opusFecSendInfo,
    opusFecRecovery: original["settings.dev.loss_resilience.opus_fec_recovery"] || builtIn.opusFecRecovery,
    opusFecRecoveryInfo: original["settings.dev.loss_resilience.opus_fec_recovery.info"] || builtIn.opusFecRecoveryInfo,
    opusDeepPlc: original["settings.dev.loss_resilience.opus_deep_plc"] || builtIn.opusDeepPlc,
    opusDeepPlcInfo: original["settings.dev.loss_resilience.opus_deep_plc.info"] || builtIn.opusDeepPlcInfo,
    adaptiveJitterDepth: original["settings.dev.loss_resilience.adaptive_jitter_depth"] || builtIn.adaptiveJitterDepth,
    adaptiveJitterDepthInfo: original["settings.dev.loss_resilience.adaptive_jitter_depth.info"] || builtIn.adaptiveJitterDepthInfo,
  };
}

async function ensureNativeLocale(language) {
  const code = normalizeLanguage(language);
  if (NATIVE_LOCALE_CACHE.has(code)) return NATIVE_LOCALE_CACHE.get(code);

  const request = ++nativeLocaleRequest;
  try {
    const response = await fetch("/locales/" + encodeURIComponent(code) + ".json", {
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const locale = await response.json();
    if (locale && typeof locale === "object" && !Array.isArray(locale)) {
      NATIVE_LOCALE_CACHE.set(code, locale);
      return locale;
    }
  } catch (error) {
    console.debug("Unable to load the original settings locale:", code, error);
  }

  if (request === nativeLocaleRequest) NATIVE_LOCALE_CACHE.set(code, {});
  return NATIVE_LOCALE_CACHE.get(code) || {};
}

const SETTINGS_APPLICATION_SEARCH_ALIASES = Object.freeze({
  account: Object.freeze({
    en: Object.freeze([
      "myteamspeak", "my ts", "profile", "email", "password", "recovery key",
      "avatar", "badges", "username", "two-factor", "2fa",
    ]),
    zh: Object.freeze([
      "账号", "账户", "我的teamspeak", "个人资料", "邮箱", "密码", "恢复密钥",
      "头像", "徽章", "用户名", "双因素", "两步验证",
    ]),
  }),
  identity: Object.freeze({
    en: Object.freeze(["identities", "security level", "unique identifier", "uid"]),
    zh: Object.freeze(["身份", "安全级别", "唯一标识", "昵称"]),
  }),
  privacy: Object.freeze({
    en: Object.freeze([
      "analytics", "diagnostics", "feedback", "external links", "trusted sites",
      "chat privacy",
    ]),
    zh: Object.freeze(["分析", "诊断", "反馈", "外部链接", "可信网站", "聊天隐私"]),
  }),
  appearance: Object.freeze({
    en: Object.freeze([
      "theme", "themes", "dark", "light", "display size", "language", "sidebar",
      "server tree", "chat style",
    ]),
    zh: Object.freeze(["外观", "主题", "深色", "浅色", "显示大小", "语言", "侧栏", "服务器树", "聊天样式"]),
  }),
  audio: Object.freeze({
    en: Object.freeze([
      "microphone", "capture device", "playback device", "output volume",
      "push to talk", "ptt", "voice activity",
    ]),
    zh: Object.freeze(["音频", "麦克风", "采集设备", "播放设备", "输出音量", "按键说话", "语音活动"]),
  }),
  video: Object.freeze({
    en: Object.freeze([
      "camera", "stream", "codec", "openh264", "hardware acceleration",
    ]),
    zh: Object.freeze(["视频", "摄像头", "串流", "编解码器", "硬件加速"]),
  }),
  shortcuts: Object.freeze({
    en: Object.freeze(["keybindings", "hotkeys", "push to talk", "ptt"]),
    zh: Object.freeze(["快捷键", "热键", "按键说话"]),
  }),
  chats: Object.freeze({
    en: Object.freeze([
      "messages", "rich text", "history", "images", "markdown help",
    ]),
    zh: Object.freeze(["聊天", "消息", "富文本", "历史", "图片", "Markdown 帮助"]),
  }),
  whispers: Object.freeze({
    en: Object.freeze(["whisper", "whisper lists", "voice targets"]),
    zh: Object.freeze(["密语", "密语列表", "语音目标"]),
  }),
  notifications: Object.freeze({
    en: Object.freeze([
      "sound notifications", "system notifications", "events", "warnings",
    ]),
    zh: Object.freeze(["声音通知", "系统通知", "事件", "警告"]),
  }),
  files: Object.freeze({
    en: Object.freeze([
      "file transfer", "download", "upload", "bandwidth", "download directory",
    ]),
    zh: Object.freeze(["文件传输", "下载", "上传", "带宽", "下载目录"]),
  }),
  os: Object.freeze({
    en: Object.freeze([
      "windows", "operating system", "startup", "tray", "taskbar", "lock",
    ]),
    zh: Object.freeze(["操作系统", "Windows", "开机启动", "托盘", "任务栏", "锁定"]),
  }),
  "remote-apps": Object.freeze({
    en: Object.freeze(["remote apps", "extensions", "addons", "websocket", "permissions"]),
    zh: Object.freeze(["远程应用程序", "扩展", "附加组件", "WebSocket", "权限"]),
  }),
  about: Object.freeze({
    en: Object.freeze(["version", "changelog", "licenses", "updates", "report issue"]),
    zh: Object.freeze(["关于", "版本", "更新日志", "许可证", "更新", "报告问题"]),
  }),
});

function settingSearchAliases(id, language) {
  const aliases = SETTINGS_APPLICATION_SEARCH_ALIASES[id];
  if (!aliases) return Object.freeze([]);
  const localized = language === "zh_Hans" ? aliases.zh : aliases.en;
  return Object.freeze([...localized, ...aliases.en, id.replaceAll("-", " ")]);
}

export function settingsApplicationSearchEntries(
  language = "en",
  platform = globalThis.window?.os,
  navigatorPlatform = globalThis.navigator?.userAgentData?.platform ||
    globalThis.navigator?.platform,
) {
  const normalizedLanguage = normalizeLanguage(language);
  const labels = labelsForLanguage(normalizedLanguage);
  const pageEntries = sections
    .filter(section => settingsPageAvailable(section.id, platform, navigatorPlatform))
    .map(section => Object.freeze({
      id: section.id,
      page: section.id,
      kind: "settings-page",
      title: labels[section.label] || section.label,
      icon: section.icon,
      aliases: settingSearchAliases(section.id, normalizedLanguage),
    }));
  return Object.freeze([
    Object.freeze({
      id: "settings",
      page: "account",
      kind: "settings-root",
      title: labels.settings,
      icon: "settings",
      aliases: settingSearchAliases("account", normalizedLanguage),
    }),
    ...pageEntries,
  ]);
}

export function matchingSettingsApplications(
  query,
  language = "en",
  platform = globalThis.window?.os,
  navigatorPlatform = globalThis.navigator?.userAgentData?.platform ||
    globalThis.navigator?.platform,
) {
  const term = String(query || "").trim().toLocaleLowerCase();
  if (term.length < 2) return [];
  return settingsApplicationSearchEntries(language, platform, navigatorPlatform)
    .filter((entry) => [entry.title, ...entry.aliases]
      .some(value => String(value).toLocaleLowerCase().includes(term)))
    .sort((left, right) => {
      const leftExact = left.title.toLocaleLowerCase() === term;
      const rightExact = right.title.toLocaleLowerCase() === term;
      return Number(rightExact) - Number(leftExact);
    });
}

function icon(name, extraClass = "") {
  return '<span class="settings-icon ' + extraClass + '" aria-hidden="true">' + icons[name] + '</span>';
}

export function ignoredUsersWidgetMarkup() {
  return '<div class="ts-card ts-widget full settings-ignored-users-card">' +
    '<li class="ts-list-simple-cell tsv-item tsv-item-active-secondary settings-ignored-users-empty" ' +
      'data-ignored-users-empty role="status">' +
      '<div class="tsv-item-container tsv-item-multiline">' +
        '<div class="tsv-item-content">' +
          icon("empty", "icon-container settings-ignored-users-empty-icon") +
          '<div class="tsv-item-text tsv-flex-grow tsv-text-truncate">' +
            '<strong class="settings-ignored-users-empty-title" data-copy="noIgnoredUsers"></strong>' +
          '</div>' +
        '</div>' +
        '<div class="tsv-item-content">' +
          '<div class="tsv-item-text-additional tsv-text-truncate settings-ignored-users-empty-description" ' +
            'data-copy="ignoredUsersInfo"></div>' +
        '</div>' +
      '</div>' +
    '</li>' +
    '<div class="settings-ignored-users-list" data-ignored-users-list role="list" hidden></div>' +
  '</div>';
}

export function createIgnoredUserCell(documentRef, user, labels) {
  const row = documentRef.createElement("li");
  row.className = "ts-list-simple-cell tsv-item tsv-item-active-secondary settings-ignored-user";
  row.setAttribute("role", "listitem");

  const container = documentRef.createElement("div");
  container.className = "tsv-item-container tsv-item-multiline";
  const primary = documentRef.createElement("div");
  primary.className = "tsv-item-content";
  const userIcon = documentRef.createElement("span");
  userIcon.className = "settings-icon icon-container settings-ignored-user-icon";
  userIcon.setAttribute("aria-hidden", "true");
  userIcon.innerHTML = icons.chatContact;
  const summary = documentRef.createElement("div");
  summary.className = "tsv-item-text tsv-flex-grow settings-ignored-user-copy";
  const name = documentRef.createElement("strong");
  name.className = "tsv-text-truncate settings-ignored-user-title";
  name.textContent = user.displayName;
  summary.append(name);
  const subtitle = user.subtitle || user.server;
  if (subtitle) {
    const server = documentRef.createElement("span");
    server.className = "tsv-item-text-detail tsv-text-truncate ts-card-subtitle settings-ignored-user-server";
    server.textContent = subtitle;
    summary.append(server);
  }
  primary.append(userIcon, summary);
  container.append(primary);

  const accessory = documentRef.createElement("span");
  accessory.className = "tsv-item-accessory settings-ignored-user-accessory";
  const remove = documentRef.createElement("button");
  remove.type = "button";
  remove.className = "settings-ignored-user-remove";
  remove.dataset.unignoreUser = String(user.id ?? user.sourceIndex);
  remove.title = labels.removeIgnoredUser;
  remove.setAttribute("aria-label", labels.removeIgnoredUser);
  remove.innerHTML = icons.decline;
  accessory.append(remove);
  row.append(container, accessory);
  return row;
}

function widget(titleKey, content, extraClass = "", headerAction = "", titleAttributes = "") {
  return '<section class="ts-widget-wrapper tsv-widget-wrapper settings-widget ' + extraClass + '">' +
    '<div class="ts-widget-section-header tsv-widget-section-header settings-widget-heading"><div class="title" data-copy="' + titleKey + '"' + titleAttributes + '></div>' +
      headerAction + '</div>' +
    content +
  '</section>';
}

function transferWidget(titleKey, content, extraClass = "") {
  return '<section class="ts-widget-wrapper settings-widget settings-transfer-widget ' + extraClass + '">' +
    '<div class="ts-widget-section-header settings-widget-heading">' +
      '<div class="title" data-copy="' + titleKey + '"></div>' +
    '</div>' +
    '<div class="ts-card ts-widget full settings-transfer-card">' + content + '</div>' +
  '</section>';
}

function audioWidget(titleKey, content, extraClass = "") {
  return '<section class="ts-widget-wrapper settings-widget ts-audio-widget ' + extraClass + '">' +
    '<div class="ts-widget-section-header settings-widget-heading">' +
      '<div class="title" data-copy="' + titleKey + '"></div>' +
    '</div>' +
    content +
  '</section>';
}

function audioDeviceRow(labelKey, iconName, control) {
  return '<div class="ts-card-setting-container settings-row settings-audio-device-row">' +
    '<label data-copy="' + labelKey + '"></label>' +
    '<div class="ts-device-selection">' +
      icon(iconName, "settings-audio-device-icon") +
      '<div class="ts-audio-device-selector">' + control + '</div>' +
    '</div>' +
  '</div>';
}

function audioVolumeRow(labelKey, descriptionKey, name) {
  return '<div class="ts-card-setting-container settings-row settings-audio-volume-row">' +
    '<label data-copy="' + labelKey + '"></label>' +
    rangeControl(name) +
    '<p class="tsv-font-subtitle" data-copy="' + descriptionKey + '"></p>' +
  '</div>';
}

function pttReleaseDelayChoice() {
  return '<div class="ts-ptt-release-delay-container">' +
    icon("itemIndent", "ts-ptt-indent-icon") +
    '<label data-copy="pttReleaseDelay"></label>' +
    '<div class="tsv-flex-grow"></div>' +
    '<div class="tsv-segmented-control settings-segmented settings-audio-delay-choice" role="radiogroup" data-label-copy="pttReleaseDelay">' +
      SETTING_VALUES.pttReleaseDelays.map((value, index) =>
        '<label class="tsv-segmented-button settings-segment">' +
          '<input class="settings-visually-hidden" type="radio" name="' + SETTING_KEYS.pttReleaseDelay +
            '" value="' + value + '" data-label-copy="pttDelay' + value + '">' +
          '<span>' + (index === 0 ? '<span data-copy="pttDelayOff"></span>' : value + ' ms') + '</span>' +
        '</label>').join("") +
    '</div>' +
  '</div>';
}

function vadModeControl() {
  return '<div class="ts-vadmode-container">' +
    icon("itemIndent", "ts-vad-indent-icon") +
    '<label data-copy="vadMode"></label>' +
    '<span class="tsv-flex-grow"></span>' +
    selectControl(SETTING_KEYS.vadMode, SETTING_VALUES.vadModes) +
  '</div>';
}

function audioTestMarkup() {
  return '<div class="ts-settings-audio-test tsv-clearance-h" data-audio-test>' +
    '<div class="ts-settings-audio-test-buttons">' +
      '<button type="button" class="ts-settings-audio-record" data-audio-test-record><span data-copy="audioTestRecord"></span></button>' +
      '<button type="button" class="ts-settings-audio-play" data-audio-test-play disabled><span data-copy="audioTestListen"></span></button>' +
    '</div>' +
    '<div class="ts-settings-audio-test-position">' +
      '<span data-audio-test-current>00:00</span>' +
      '<input class="ts-settings-audio-test-track" type="range" min="0" max="100" step="0.1" value="0" data-audio-test-progress>' +
      '<span data-audio-test-duration>00:00</span>' +
    '</div>' +
    '<p class="tsv-font-subtitle respect-whitespace" data-copy="audioTestInfo"></p>' +
    '<p class="ts-settings-audio-test-status" data-audio-test-status hidden aria-live="polite"></p>' +
  '</div>';
}

function audioLossResilienceSection() {
  return '<div class="ts-card-setting-container settings-audio-loss-resilience" data-audio-loss-resilience>' +
    '<label class="ts-card-caption"><span data-copy="lossResilience"></span>' +
      '<p class="tsv-font-subtitle" data-copy="lossResilienceInfo"></p></label>' +
    toggleSetting(SETTING_KEYS.opusFecSend, "opusFecSend",
      "opusFecSendInfo", "opusFecSendInfo") +
    toggleSetting(SETTING_KEYS.opusFecRecovery, "opusFecRecovery",
      "opusFecRecoveryInfo", "opusFecRecoveryInfo") +
    toggleSetting(SETTING_KEYS.opusDeepPlc, "opusDeepPlc",
      "opusDeepPlcInfo", "opusDeepPlcInfo") +
    toggleSetting(SETTING_KEYS.adaptiveJitterDepth, "adaptiveJitterDepth",
      "adaptiveJitterDepthInfo", "adaptiveJitterDepthInfo") +
  '</div>';
}

function audioFlowItem(scope, markup) {
  return '<div class="settings-audio-flow-item" data-audio-flow-item="' + scope + '">' +
    markup +
  '</div>';
}

function choiceCard(value) {
  const preview = value === "light"
    ? { background: "#bccbeb", color: "#1a1a1a" }
    : { background: "#1c2539", color: "#ffffff" };
  const title = value === "light" ? "Light" : "Dark";
  return '<div class="tsv-settings-theme-picker-item settings-theme-choice" ' +
    'data-theme-choice="' + value + '" style="--preview-bg:' + preview.background +
    ';--preview-color:' + preview.color + '" role="radio" tabindex="-1" ' +
    'aria-checked="false">' + title + '</div>';
}

function displaySizeChoice(value) {
  const geometry = getDisplaySizePreview(value);
  const style = [
    "--tsv-settings-window-scale-preview-item-size:" + geometry.row + "px",
    "--tsv-settings-window-scale-preview-icon-size:" + geometry.icon + "px",
    "--tsv-settings-window-scale-preview-border-radius:" + geometry.radius + "px",
    "--tsv-settings-window-scale-preview-padding-v:" + geometry.padV + "px",
    "--tsv-settings-window-scale-preview-padding-h:" + geometry.padH + "px",
  ].join(";");
  return '<label class="ts-collection-item ts-magnify-container small settings-size-choice" ' +
    'data-size-preview="' + value + '">' +
    '<input class="settings-visually-hidden" type="radio" name="displaySize" value="' + value + '">' +
    '<span class="ts-tree-preview-title settings-size-choice-title"><span data-copy="' + value + '"></span></span>' +
    '<span class="ts-tree-preview-container">' +
      '<span class="preview"><span class="preview-inner">' +
        '<span class="tsv-settings-window-scale-preview" style="' + style + '" aria-hidden="true">' +
          '<span class="tsv-settings-window-scale-preview-item" style="max-width:60%"></span>' +
          '<span class="tsv-settings-window-scale-preview-item" style="max-width:80%"></span>' +
          '<span class="tsv-settings-window-scale-preview-item" style="max-width:80%"></span>' +
          '<span class="tsv-settings-window-scale-preview-item" style="max-width:60%"></span>' +
          '<span class="tsv-settings-window-scale-preview-item" style="max-width:45%"></span>' +
        '</span>' +
      '</span></span>' +
    '</span>' +
  '</label>';
}

function treeStyleChoice(mode, label) {
  return '<label class="ts-collection-item ts-magnify-container settings-size-choice">' +
    '<input class="settings-visually-hidden" type="radio" name="treeStyle" value="' + mode + '">' +
    '<span class="ts-tree-preview-title settings-size-choice-title"><span data-copy="' + label + '"></span></span>' +
    '<span class="ts-tree-preview-container"><span class="preview"><span class="preview-inner">' +
      treeStylePreview(mode) +
    '</span></span></span></label>';
}

const CHAT_STYLE_SAMPLES = Object.freeze([
  ["Tim", "I like cookies"],
  ["Andrea", "I also like code \n```js\nconst all = (arr, fn = Boolean) => arr.every(fn);\n```"],
  ["Andrea", "Or maybe some formatted text..."],
  ["Tim", "__cookies rule__"],
  ["Andrea", "**setting bold works**"],
  ["Andrea", "Compact mode sure reminds me of IRC"],
  ["Tim", "It really does!"],
  ["Tim", "Plus, Markdown formatting is super useful"],
]);

function chatStyleChoice(mode, label) {
  const lines = CHAT_STYLE_SAMPLES.map(([name, message], index) => '<span class="chat-line' +
    (index > 0 && CHAT_STYLE_SAMPLES[index - 1][0] === name ? ' chat-continuation' : '') +
    '"><img class="chat-avatar" src="/client-placeholder.svg" alt="">' +
    '<span class="who"><span class="chat-author">' + name + '</span><time>15:22</time></span>' +
    '<span class="message-body" data-chat-preview-message="' + index + '"></span></span>').join("");
  return '<label class="ts-collection-item ts-magnify-container settings-size-choice">' +
    '<input class="settings-visually-hidden" type="radio" name="chatStyle" value="' + mode + '">' +
    '<span class="ts-tree-preview-title settings-size-choice-title"><span data-copy="' + label + '"></span></span>' +
    '<span class="ts-tree-preview-container"><span class="preview"><span class="preview-inner">' +
      '<span class="settings-chat-preview chat-log" data-chat-style="' + mode + '" aria-hidden="true">' + lines + '</span>' +
    '</span></span></span></label>';
}

function renderAppearanceChatPreviews(root, languageValue) {
  root.querySelectorAll("[data-chat-preview-message]").forEach(node => {
    const sample = CHAT_STYLE_SAMPLES[Number(node.dataset.chatPreviewMessage)];
    if (sample) renderChatMarkdown(node, sample[1], { language: languageValue });
  });
}

function escapeUserThemeMarkup(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function appearanceOptionMarkup(option) {
  return '<li class="multiselect__element" data-appearance-option-item="' + option.value + '">' +
    '<button type="button" class="multiselect__option settings-appearance-option" ' +
      'data-appearance-option="' + option.value + '" role="option">' +
      '<span class="option__image"><img src="' + option.image + '" alt=""></span>' +
      '<div class="option__desc"><span class="option__title">' + option.title + '</span></div>' +
    '</button></li>';
}

function appearanceSelect(name, options, selected, labelKey) {
  const selectedOption = options.find(option => String(option.value) === String(selected)) || options[0];
  return '<div class="settings-native-select settings-appearance-select" data-appearance-select="' + name + '">' +
    '<input class="settings-visually-hidden" type="hidden" name="' + name + '" value="' + selectedOption.value + '">' +
    '<div class="multiselect medium ts-select settings-multiselect settings-native-select-trigger" ' +
      'data-appearance-select-trigger role="combobox" aria-haspopup="listbox" ' +
      'aria-expanded="false" tabindex="0" data-label-copy="' + labelKey + '">' +
      '<div class="multiselect__select" aria-hidden="true"></div>' +
      '<div class="multiselect__tags"><div class="multiselect__single">' +
        '<span class="option__image"><img src="' + selectedOption.image + '" alt="" data-appearance-selected-image></span>' +
        '<div class="option__desc"><span class="option__title settings-native-select-value" data-appearance-selected-title>' +
          selectedOption.title +
        '</span></div>' +
      '</div></div>' +
    '</div>' +
    '<div class="multiselect__content-wrapper settings-multiselect-menu ' +
      'settings-native-select-menu settings-appearance-select-menu" ' +
      'data-appearance-select-menu hidden>' +
      '<ul class="multiselect__content" role="listbox">' +
        options.map(appearanceOptionMarkup).join("") +
      '</ul>' +
    '</div>' +
  '</div>';
}

function languageSelect() {
  const options = INSTALLED_LANGUAGES.map(language => ({
    value: language.code,
    title: LANGUAGE_TITLES[language.code] || language.code,
    image: "/images/countries/" + language.country + ".svg",
  }));
  return appearanceSelect("language", options, normalizeLanguage(), "language");
}

function sidebarIconSelect() {
  const options = SIDEBAR_ICON_OPTIONS.map(option => ({
    value: option.value,
    title: option.label,
    image: option.image,
  }));
  return appearanceSelect(
    "sidebarIconViewMode",
    options,
    SIDEBAR_ICON_VIEW_MODE.LARGE_WHEN_COLLAPSED,
    "sidebarIconMode",
  );
}

function userStylePickerMarkup() {
  return '<div class="ts-user-style-container settings-user-style-picker" data-user-style-picker hidden>' +
    '<div class="tsv-view tsv-scroll-area tsv-clearance">' +
      '<div class="ts-user-style ts-flex column">' +
        '<div class="floating-buttons">' +
          '<button type="button" class="settings-user-style-tool" data-theme-directory data-title-copy="openThemeDirectory">' +
            icon("folder") + '</button>' +
          '<button type="button" class="settings-user-style-tool" data-theme-docs data-title-copy="themeDocumentation">' +
            icon("info") + '</button>' +
          '<button type="button" class="settings-user-style-tool" data-theme-refresh data-title-copy="reloadThemes">' +
            icon("refresh") + '</button>' +
        '</div>' +
        '<div class="settings-user-style-content" data-user-theme-content></div>' +
        '<p class="settings-user-style-status" data-user-theme-status aria-live="polite"></p>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function segmentedChoice(name, values, labelCopy, extraClass = "") {
  return '<div class="tsv-segmented-control settings-segmented ' + extraClass + '" role="radiogroup" data-label-copy="' + labelCopy + '">' +
    values.map(value => '<div class="tsv-segmented-button tsv-action settings-segment"' +
      ' role="radio" tabindex="-1" aria-checked="false" data-segmented-choice="' + name + '">' +
      '<input class="settings-visually-hidden" tabindex="-1" type="radio" name="' + name +
        '" value="' + value + '" data-label-copy="' + value + '">' +
      '<span data-copy="' + value + '"></span></div>').join("") +
  '</div>';
}

function nativeSegmentedChoice(name, values, labelCopy, extraClass = "") {
  return '<div class="tsv-segmented-control settings-segmented ' + extraClass + '" data-label-copy="' + labelCopy + '">' +
    values.map(value => '<div class="tsv-segmented-button tsv-action settings-segment"' +
      ' data-segmented-setting="' + name + '" data-segmented-value="' + value + '">' +
      '<span data-copy="' + value + '"></span></div>').join("") +
  '</div>';
}

function settingRow(label, description, control) {
  return '<div class="ts-card-setting-container settings-row">' +
    '<div class="settings-row-copy"><strong data-copy="' + label + '"></strong>' +
      '<span class="ts-card-subtitle" data-copy="' + description + '"></span></div>' +
    '<div class="settings-row-control">' + control + '</div>' +
  '</div>';
}

function nativeSettingRow(label, description, control) {
  return '<div class="ts-card-setting-container">' +
    '<div class="tsv-flex-row tsv-flex-wrap">' +
      '<div class="tsv-flex-column-center tsv-pad-r tsv-flex-basis-120-grow">' +
        '<label data-copy="' + label + '"></label>' +
        '<span class="ts-card-subtitle" data-copy="' + description + '"></span>' +
      '</div>' +
      control +
    '</div>' +
  '</div>';
}

function toggleSetting(name, label, descriptionOn, descriptionOff) {
  const inputId = "settings-toggle-" + name;
  return '<div class="ts-toggle-wrapper ts-flex row settings-toggle-row settings-setting-toggle"' +
      ' data-ts-toggle-wrapper>' +
    '<label class="tsv-flex-column settings-row-copy" for="' + inputId + '">' +
      '<strong data-copy="' + label + '"></strong>' +
      '<span class="ts-card-subtitle" data-toggle-description="' + name + '"' +
        ' data-on-copy="' + descriptionOn + '" data-off-copy="' + descriptionOff + '"></span>' +
    '</label>' +
    '<div class="tsv-flex tsv-flex-wrap tsv-flex-snd-center settings-toggle-control">' +
      '<div class="ts-toggle visible">' +
        '<div class="ts-toggle-inner visible" data-ts-toggle-inner>' +
          '<input id="' + inputId + '" type="checkbox" name="' + name + '">' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function nativeToggleSetting(name, label, descriptionOn, descriptionOff) {
  const inputId = "settings-toggle-" + name;
  return '<div class="ts-card-setting-container">' +
    '<div class="ts-toggle-wrapper ts-flex row settings-toggle-row settings-setting-toggle"' +
        ' data-ts-toggle-wrapper>' +
      '<label class="tsv-flex-column settings-row-copy" for="' + inputId + '">' +
        '<span data-copy="' + label + '"></span>' +
        '<p class="tsv-font-subtitle ts-card-subtitle" data-toggle-description="' + name + '"' +
          ' data-on-copy="' + descriptionOn + '" data-off-copy="' + descriptionOff + '"></p>' +
      '</label>' +
      '<div class="tsv-flex tsv-flex-wrap tsv-flex-snd-center settings-toggle-control">' +
        '<div class="ts-toggle visible">' +
          '<div class="ts-toggle-inner visible" data-ts-toggle-inner>' +
            '<input id="' + inputId + '" type="checkbox" name="' + name + '">' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

const SETTINGS_RANGE_KNOB_SVG =
  '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
    '<path class="ts-slider-knob-outer" d="M14.782 4.979c.163-.221.188-.515.064-.76a.73.73 0 0 0-.649-.399H1.803a.73.73 0 0 0-.649.399c-.124.245-.099.539.064.76l6.197 8.407A.718.718 0 0 0 8 13.682c.231 0 .448-.11.585-.296l6.197-8.407Z"/>' +
    '<path class="ts-slider-knob-inner" d="M12.371 6.205c.163-.22.187-.514.063-.759a.724.724 0 0 0-.649-.399H4.215c-.275 0-.526.154-.649.399-.124.245-.1.539.063.759l3.786 5.136A.718.718 0 0 0 8 11.637c.231 0 .448-.11.585-.296l3.786-5.136Z"/>' +
  '</svg>';

export function settingsRangeKnobMarkup({ taperedFader = false } = {}) {
  const outputMarkup = taperedFader
    ? '<output aria-live="off"></output>'
    : '<output class="ts-slider-knob-bubble" aria-live="off"></output>';
  return '<span class="ts-slider-track ts-slider-track-knob">' +
      '<span class="ts-slider-knob">' +
        '<span class="ts-slider-knob-svg">' + SETTINGS_RANGE_KNOB_SVG + '</span>' +
        (taperedFader ? '' : outputMarkup) +
      '</span>' +
    '</span>';
}

export function setSettingsRangeInputDisabled(input, disabled) {
  if (!input) return false;
  const nextDisabled = Boolean(disabled);
  const range = input.closest?.(".settings-range") ||
    (input.parentElement?.classList.contains("settings-range") ? input.parentElement : null);
  input.disabled = nextDisabled;
  if (nextDisabled) input.setAttribute("aria-disabled", "true");
  else input.removeAttribute("aria-disabled");
  range?.classList.toggle("is-disabled", nextDisabled);

  const slider = range?.querySelector(".ts-slider");
  const knob = slider?.querySelector(".ts-slider-track-knob");
  if (nextDisabled) {
    knob?.remove();
  } else if (!knob) {
    slider?.insertAdjacentHTML("beforeend", settingsRangeKnobMarkup({
      taperedFader: range?.dataset.rangeTaper === "db",
    }));
  }
  return nextDisabled;
}

export function settingsRangeControlMarkup({
  name,
  min = 0,
  max = 200,
  step = 5,
  unit = "%",
  disabled = false,
  taperedFader = false,
  segmentCount = 1,
  vadMeter = false,
}) {
  const segments = Math.max(1, Number(segmentCount) || 1);
  const segmentMarkup = Array.from({ length: segments }, () =>
    '<span class="ts-slider-segment ts-slider-segment-placeholder"></span>').join("");
  const segmentValueMarkup = Array.from({ length: segments }, () =>
    '<span class="ts-slider-segment"><i class="ts-slider-segment-value"></i></span>').join("");
  const knobMarkup = disabled
    ? ''
    : settingsRangeKnobMarkup({ taperedFader });
  return '<span class="settings-range settings-native-range' +
      (taperedFader ? ' settings-range-tapered' : '') +
      (disabled ? ' is-disabled' : '') + '" ' +
      'style="--settings-range-position:0%" data-range-unit="' + unit + '"' +
      (taperedFader ? ' data-range-taper="db"' : '') +
      (segments > 1 ? ' data-range-segments="' + segments + '"' : '') + '>' +
    '<input class="settings-range-input" type="range" name="' + name + '" min="' + min +
      '" max="' + max + '" step="' + step + '"' +
      (taperedFader ? ' data-tapered-fader' : '') +
      (disabled ? ' disabled aria-disabled="true"' : '') + '>' +
    (vadMeter
      ? '<i class="ts-vad-bar-overlay" data-audio-vad-meter aria-hidden="true"></i>'
      : '') +
    '<span class="ts-slider" aria-hidden="true">' +
      '<span class="ts-slider-track overlay ts-slider-track-fill"><i></i></span>' +
      '<span class="ts-slider-track ts-slider-track-placeholder">' + segmentMarkup + '</span>' +
      '<span class="ts-slider-track ts-slider-track-value">' + segmentValueMarkup + '</span>' +
      knobMarkup +
    '</span>' +
    (taperedFader ? '<output aria-live="off"></output>' : '') +
    (taperedFader
      ? '<span class="settings-notification-fader-visual" aria-hidden="true">' +
          '<span class="settings-notification-fader-track"><i></i></span>' +
          '<svg viewBox="0 0 16 16"><path class="settings-notification-fader-knob-outer" d="M14.782 4.979c.163-.221.188-.515.064-.76a.73.73 0 0 0-.649-.399H1.803a.73.73 0 0 0-.649.399c-.124.245-.099.539.064.76l6.197 8.407A.718.718 0 0 0 8 13.682c.231 0 .448-.11.585-.296l6.197-8.407Z"/><path class="settings-notification-fader-knob-inner" d="M12.371 6.205c.163-.22.187-.514.063-.759a.724.724 0 0 0-.649-.399H4.215c-.275 0-.526.154-.649.399-.124.245-.1.539.063.759l3.786 5.136A.718.718 0 0 0 8 11.637c.231 0 .448-.11.585-.296l3.786-5.136Z"/></svg>' +
        '</span>'
      : '') +
  '</span>';
}

function rangeControl(name, min = 0, max = 200, step = 5, unit = "%", taperedFader = false) {
  return settingsRangeControlMarkup({
    name,
    min,
    max,
    step,
    unit,
    taperedFader,
    segmentCount: name === SETTING_KEYS.denoiserLevel ? 4 : 1,
    vadMeter: name === SETTING_KEYS.vadLevel,
  });
}

export function settingsSelectControlMarkup(name, options) {
  return '<span class="settings-select-wrap multiselect ts-select settings-multiselect ' +
      'settings-native-control-multiselect" data-native-control-select="' + name + '">' +
    '<span class="multiselect__tags"><span class="multiselect__single">' +
      '<select name="' + name + '" class="settings-select multiselect__input">' +
        options.map(value => '<option value="' + value + '"></option>').join("") +
      '</select>' +
    '</span></span>' +
    '<span class="multiselect__select" aria-hidden="true"></span>' +
  '</span>';
}

function selectControl(name, options) {
  return settingsSelectControlMarkup(name, options);
}

function audioDeviceSelect(role, name) {
  return '<div class="settings-audio-device-select" data-audio-device-select="' + role + '">' +
    '<input type="hidden" name="' + name + '" value="browser_default" data-audio-device-role="' + role + '">' +
    '<div class="multiselect ts-select settings-multiselect ts-selector-w-default-selected-marker" ' +
      'data-audio-device-trigger tabindex="0" role="combobox" aria-haspopup="listbox" aria-expanded="false">' +
      '<div class="multiselect__select" aria-hidden="true"></div>' +
      '<div class="multiselect__tags"><span class="multiselect__single" data-audio-device-current></span></div>' +
    '</div>' +
    '<div class="multiselect__content-wrapper settings-multiselect-menu" data-audio-device-menu hidden>' +
      '<ul class="multiselect__content" role="listbox"></ul>' +
    '</div>' +
  '</div>';
}

function osHideWindowControl() {
  return '<div class="settings-native-select" data-native-select="os-hide-window">' +
    '<input class="settings-visually-hidden" type="hidden" name="' + SETTING_KEYS.osHideWindow + '">' +
    '<div class="multiselect medium ts-select settings-multiselect settings-native-select-trigger" ' +
      'data-native-select-trigger ' +
      'role="combobox" aria-haspopup="listbox" aria-expanded="false" tabindex="0">' +
      '<div class="multiselect__select" aria-hidden="true"></div>' +
      '<div class="multiselect__tags"><div class="multiselect__single">' +
        '<span class="option__image" data-native-select-icon>' + icon(OS_HIDE_WINDOW_OPTIONS[0].icon) + '</span>' +
        '<div class="option__desc"><span class="option__title settings-native-select-value" data-native-select-value></span></div>' +
      '</div></div>' +
    '</div>' +
    '<div class="multiselect__content-wrapper settings-multiselect-menu ' +
      'settings-native-select-menu" data-native-select-menu hidden>' +
      '<ul class="multiselect__content" role="listbox">' +
        OS_HIDE_WINDOW_OPTIONS.map(option =>
          '<li class="multiselect__element" data-native-select-option-item="' + option.value + '">' +
            '<button type="button" class="multiselect__option settings-native-select-option" ' +
              'data-native-select-option="' + option.value + '" role="option">' +
              '<span class="option__image settings-native-select-option-icon" ' +
                'data-native-select-option-icon="' + option.value + '"></span>' +
              '<div class="option__desc"><span class="option__title" ' +
                'data-native-select-option-label="' + option.value + '"></span></div>' +
            '</button>' +
          '</li>').join("") +
      '</ul>' +
    '</div>' +
    '<div class="ts-context-menu settings-os-warning" data-native-select-warning role="dialog" ' +
      'aria-modal="false" aria-labelledby="settings-os-warning-title" hidden>' +
      '<div class="settings-os-warning-heading">' + icon("osWarning") +
        '<strong id="settings-os-warning-title" data-copy="osWarningTitle"></strong>' +
      '</div>' +
      '<p data-copy="osHideWindowWarning"></p>' +
      '<div class="ts-checkbox ts-flex row no-wrap settings-os-warning-confirm">' +
        '<label class="ts-checkbox-label" for="settings-os-warning-confirm" ' +
          'data-copy="osWarningConfirmRequired"></label>' +
        '<div class="ts-checkbox-inner">' +
          '<input id="settings-os-warning-confirm" class="ts-checkbox-native-control" type="checkbox" ' +
            'data-native-select-warning-confirm>' +
          '<div class="ts-checkbox-background">' +
            '<svg class="ts-checkbox-checkmark" viewBox="0 0 16 16" aria-hidden="true" ' +
              'style="fill-rule:evenodd;clip-rule:evenodd;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:1.5;">' +
              '<path class="ts-checkbox-checkmark-path" d="M4.989,6.839L8.075,10.182L13.193,3.376" ' +
                'style="fill:none;stroke:var(--tsv-icon-base);stroke-width:3.12px;"></path>' +
            '</svg>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="settings-os-warning-actions">' +
        '<button type="button" data-native-select-warning-cancel data-copy="osWarningCancel"></button>' +
        '<button type="button" class="is-primary" data-native-select-warning-accept data-copy="osWarningConfirm" disabled></button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function remoteAppsPageMarkup() {
  return '<section class="ts-apps-settings settings-remote-apps tsv-view settings-page" ' +
      'data-setting-page="remote-apps" hidden>' +
    '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
      '<div class="tsv-readability tsv-widget-container settings-remote-apps-readability">' +
        widget("remoteAppsGlobal",
          '<div class="ts-card ts-widget full settings-remote-apps-card">' +
            '<div class="ts-card-content">' +
              '<div class="settings-remote-apps-error" data-remote-apps-error role="alert" hidden>' +
                icon("osWarning", "settings-remote-apps-error-icon") +
                '<span data-remote-apps-error-copy></span>' +
              '</div>' +
              '<div class="ts-toggle-wrapper ts-flex row settings-toggle-row settings-setting-toggle ' +
                  'settings-remote-apps-toggle">' +
                '<label class="tsv-flex-column settings-row-copy" for="remote-apps-enabled">' +
                  '<strong data-copy="remoteAppsEnabled"></strong>' +
                  '<span class="ts-card-subtitle" data-copy="remoteAppsEnabledInfo"></span>' +
                '</label>' +
                '<div class="tsv-flex tsv-flex-wrap tsv-flex-snd-center settings-toggle-control">' +
                  '<div class="ts-toggle visible"><div class="ts-toggle-inner visible">' +
                    '<input id="remote-apps-enabled" type="checkbox" data-remote-apps-enabled>' +
                  '</div></div>' +
                '</div>' +
              '</div>' +
              '<div class="ts-card-setting-container settings-row settings-remote-apps-port-row">' +
                '<div class="settings-row-copy">' +
                  '<label for="remote-apps-port" data-copy="remoteAppsPort"></label>' +
                  '<span class="ts-card-subtitle" id="remote-apps-port-info" ' +
                    'data-copy="remoteAppsPortInfo"></span>' +
                '</div>' +
                '<div class="settings-row-control settings-remote-apps-port-control">' +
                  '<input id="remote-apps-port" class="settings-remote-apps-port-input" ' +
                    'type="number" inputmode="numeric" min="1025" max="65535" step="1" ' +
                    'value="5899" aria-describedby="remote-apps-port-info" ' +
                    'data-remote-apps-port>' +
                '</div>' +
              '</div>' +
              '<div class="ts-toggle-wrapper ts-flex row settings-toggle-row settings-setting-toggle ' +
                  'tsv-disabled settings-remote-apps-toggle settings-remote-apps-lan-row">' +
                '<label class="tsv-flex-column settings-row-copy" for="remote-apps-allow-lan">' +
                  '<span class="settings-remote-apps-label-line">' +
                    '<del data-copy="remoteAppsAllowLan"></del>' +
                    '<small data-copy="remoteAppsComingSoon"></small>' +
                  '</span>' +
                  '<span class="ts-card-subtitle" data-copy="remoteAppsAllowLanInfo"></span>' +
                '</label>' +
                '<div class="tsv-flex tsv-flex-wrap tsv-flex-snd-center settings-toggle-control">' +
                  '<div class="ts-toggle visible"><div class="ts-toggle-inner visible">' +
                    '<input id="remote-apps-allow-lan" type="checkbox" disabled ' +
                      'data-remote-apps-allow-lan>' +
                  '</div></div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>',
          "",
          '<button type="button" class="tsv-button settings-remote-apps-documentation" ' +
            'data-remote-apps-documentation data-setting-label="remoteAppsDocumentation">' +
            icon("info") +
          '</button>') +
        widget("remoteAppsPermissions",
          '<div class="ts-card ts-widget full settings-remote-apps-card">' +
            '<p class="ts-card-setting-container ts-card-subtitle settings-remote-apps-empty" ' +
              'data-remote-apps-permissions-empty data-copy="remoteAppsPermissionsEmpty" ' +
              'role="status"></p>' +
            '<div class="settings-remote-apps-list" data-remote-apps-permissions-list ' +
              'role="list" hidden></div>' +
          '</div>') +
        widget("remoteAppsInstalled",
          '<div class="ts-card ts-widget full settings-remote-apps-card">' +
            '<p class="ts-card-setting-container ts-card-subtitle settings-remote-apps-empty" ' +
              'data-remote-apps-installed-empty data-copy="remoteAppsInstalledEmpty" ' +
              'role="status"></p>' +
            '<div class="settings-remote-apps-list" data-remote-apps-installed-list ' +
              'role="list" hidden></div>' +
          '</div>') +
      '</div>' +
    '</div>' +
  '</section>';
}

function aboutPageMarkup() {
  const detailRow = (label, valueAttribute) =>
    '<div class="ts-about-detail-row">' +
      '<div class="ts-about-detail-label"><span data-copy="' + label + '"></span>:</div>' +
      '<div class="ts-about-detail-value" ' + valueAttribute + '></div>' +
    '</div>';
  const resourceEntry = (copyKey, action, title = "") =>
    '<div class="tsv-item tsv-item-content ts-about-oss-license-entrypoint" role="button" tabindex="0" ' +
      'data-about-action="' + action + '"' + (title ? ' title="' + title + '"' : "") + '>' +
      '<div class="ts-about-link-title" data-copy="' + copyKey + '"></div>' +
      '<button type="button" class="tsv-button settings-about-forward" tabindex="-1" ' +
        'data-about-action="' + action + '">' + icon("navigationForward") + '</button>' +
      '<span class="tsv-item-highlight" aria-hidden="true"></span>' +
    '</div>';
  const socialEntry = (name) =>
    '<div class="tsv-' + name + '-column tsv-social-column" role="button" tabindex="0" ' +
      'data-about-social="' + name + '" aria-label="' + name + '">' +
      icon(name, "settings-about-social-icon") +
    '</div>';
  return '<section class="ts-about-settings tsv-view settings-page" data-setting-page="about" hidden>' +
    '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
      '<div class="tsv-readability ts-widget-container settings-about-readability">' +
      '<div class="ts-card ts-widget full ts-about-settings-header-container">' +
        '<div class="ts-about-settings-header-icon-container">' +
          '<span class="ts-about-settings-header-icon">' + icons.teamspeakLogo + '</span>' +
          '<span class="ts-about-settings-header-icon-label">' + icons.teamspeakLabel + '</span>' +
        '</div>' +
        '<div class="ts-about-settings-header-detail">' +
          '<div class="ts-about-settings-header-detail-title tsv-flex tsv-flex-wrap">' +
            '<div class="tsv-flex-grow">' +
              '<span class="ts-about-settings-header-label">' + icons.teamspeakLabel + '</span>' +
              '<p class="ts-style-large ts-about-version">' +
                '<span class="ts-about-settings-header-left"><span data-copy="version"></span>:</span> ' +
                '<span data-about-version>' + ABOUT_RUNTIME.clientVersion + '</span>' +
              '</p>' +
            '</div>' +
            '<div class="tsv-flex-column tsv-flex-start settings-about-actions">' +
              '<button type="button" class="tsv-button settings-about-tinted-button" data-about-action="report-issue">' +
                '<span data-copy="aboutReportIssue"></span></button>' +
              '<button type="button" class="tsv-button settings-about-tinted-button" data-about-action="report-content">' +
                '<span data-copy="aboutReportContent"></span></button>' +
            '</div>' +
          '</div>' +
          '<div class="ts-about-settings-header-detail-footer">' +
            detailRow("buildNumber", 'data-about-build') +
            detailRow("aboutBuildDate", 'data-about-build-date') +
            detailRow("aboutChromium", 'data-about-chromium') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ts-widget-wrapper settings-about-update-widget">' +
        '<div class="ts-widget-section-header ts-widget-update">' +
          '<div class="title" data-copy="aboutUpdates"></div>' +
          '<div class="ts-about-up-to-date" data-about-up-to-date>' +
            '<span data-copy="aboutUpToDate"></span></div>' +
          '<div class="ts-about-checking-for-updates" data-about-checking hidden>' +
            '<span class="ts-about-loading-indicator" aria-label="Loading"></span></div>' +
          '<div class="ts-check-for-updates available" data-about-check-container>' +
            '<button type="button" class="tsv-button settings-about-tinted-button" data-about-check-updates>' +
              '<span data-copy="aboutCheckForUpdates"></span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ts-changelog-entry settings-about-changelog">' +
        '<div class="ts-widget-wrapper">' +
          '<div class="ts-widget-section-header">' +
            '<div class="title" data-copy="aboutLatestChanges"></div>' +
            '<span class="tsv-font-subtitle">' + ABOUT_LATEST_CHANGELOG.date + '</span>' +
          '</div>' +
          '<div class="ts-widget ts-card full ts-widget-container no-padding ts-changelog-entry">' +
            '<div class="tsv-changelog-entry-note">' + ABOUT_LATEST_CHANGELOG.info + '</div>' +
            '<div class="tsv-flex tsv-flex-main-space-btwn settings-about-changelog-footer">' +
              '<button type="button" class="tsv-button settings-about-tinted-button" data-about-action="changelog">' +
                '<span data-copy="aboutShowMore"></span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ts-widget-wrapper">' +
        '<div class="ts-card ts-widget full settings-about-resources">' +
          resourceEntry("aboutOpenSourceLicenses", "licenses") +
          resourceEntry("aboutTerms", "terms") +
        '</div>' +
      '</div>' +
      '<div class="ts-social-grid">' +
        ABOUT_SOCIAL_LINKS.map(({ id }) => id).map(socialEntry).join("") +
      '</div>' +
      '</div>' +
    '</div>' +
  '</section>' +
  '<section class="ts-appearance-settings tsv-view settings-page settings-about-subpage" ' +
      'data-setting-page="about-licenses" hidden>' +
    '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
      '<div class="tsv-readability ts-widget-container">' +
        '<div class="settings-about-subpage-navigation">' +
          '<button type="button" class="tsv-button settings-about-back" data-about-back ' +
            'aria-label="Back">' + icon("navigationBack") + '</button>' +
          '<strong data-copy="aboutOpenSourceLicenses"></strong>' +
        '</div>' +
        '<div class="ts-card ts-widget full settings-about-license-list" data-about-license-list></div>' +
      '</div>' +
    '</div>' +
  '</section>' +
  '<section class="ts-appearance-settings tsv-view settings-page settings-about-subpage" ' +
      'data-setting-page="about-license-detail" hidden>' +
    '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
      '<div class="tsv-readability ts-widget-container">' +
        '<div class="settings-about-subpage-navigation">' +
          '<button type="button" class="tsv-button settings-about-back" data-about-back ' +
            'aria-label="Back">' + icon("navigationBack") + '</button>' +
          '<strong data-about-license-title></strong>' +
        '</div>' +
        '<div class="ts-card ts-widget full ts-oss-lincese-detail">' +
          '<pre data-about-license-text></pre>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</section>' +
  '<section class="ts-appearance-settings tsv-view settings-page settings-about-subpage" ' +
      'data-setting-page="about-terms" hidden>' +
    '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance settings-about-document-page">' +
      '<div class="settings-about-subpage-navigation">' +
        '<button type="button" class="tsv-button settings-about-back" data-about-back ' +
          'aria-label="Back">' + icon("navigationBack") + '</button>' +
        '<strong data-copy="aboutTerms"></strong>' +
      '</div>' +
      '<iframe class="settings-about-document" data-about-terms-frame title="Terms"></iframe>' +
    '</div>' +
  '</section>' +
  '<section class="ts-appearance-settings tsv-view settings-page settings-about-subpage" ' +
      'data-setting-page="about-changelog" hidden>' +
    '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
      '<div class="tsv-readability ts-widget-container">' +
        '<div class="settings-about-subpage-navigation">' +
          '<button type="button" class="tsv-button settings-about-back" data-about-back ' +
            'aria-label="Back">' + icon("navigationBack") + '</button>' +
          '<strong data-copy="aboutChangelog"></strong>' +
        '</div>' +
        '<div class="ts-card ts-widget full settings-about-full-changelog" data-about-full-changelog></div>' +
      '</div>' +
    '</div>' +
  '</section>';
}

function transferNumber(name, copyKey, maximum, step, { integer = false, lazy = false } = {}) {
  return '<span class="tsv-number-picker settings-transfer-number" data-ts-number-picker>' +
    '<button type="button" class="tsv-button tsv-number-picker-button settings-transfer-number-button"' +
      ' data-transfer-step="-1" data-setting-label-aria="transferDecrease">' +
      icon("transferRemove", "settings-transfer-number-icon") + '</button>' +
    '<span class="tsv-number-picker-field">' +
      '<input type="text" name="' + name + '" min="1" max="' + maximum + '" step="' + step +
        '" role="spinbutton" autocomplete="off" spellcheck="false" inputmode="' +
        (integer ? 'numeric' : 'decimal') + '" data-ts-input-number' +
        ' data-integer="' + String(integer) + '" data-lazy="' + String(lazy) + '"' +
        ' data-disable-value="0" aria-valuemin="1" aria-valuemax="' + maximum + '"' +
        ' data-setting-label-aria="' + copyKey + '">' +
    '</span>' +
    '<button type="button" class="tsv-button tsv-number-picker-button settings-transfer-number-button"' +
      ' data-transfer-step="1" data-setting-label-aria="transferIncrease">' +
      icon("transferAdd", "settings-transfer-number-icon") + '</button>' +
  '</span>';
}

function transferRateMarkup(name, title, info, label) {
  return toggleSetting(name + "Enabled", title, info, info) +
    '<div class="settings-transfer-rate" data-transfer-rate-row="' + name + '" hidden>' +
      '<label data-copy="' + label + '"></label>' +
      transferNumber(name, label, 25600, .5, { lazy: true }) + '</div>';
}

function notificationModeChoice(name) {
  const choices = [
    ["0", "notificationDisabled", "disabled"],
    ["1", "notificationEnabled", "enabled"],
    ["2", "notificationImportant", "important"],
  ];
  return '<div class="tsv-segmented-control settings-segmented settings-segmented-notification settings-notification-mode" role="radiogroup" data-label-copy="notificationMode">' +
    choices.map(([value, iconName, titleKey]) => '<div class="tsv-segmented-button tsv-action settings-segment settings-notification-mode-choice"' +
      ' role="radio" tabindex="-1" aria-checked="false" data-notification-mode-value="' + value + '"' +
      ' data-title-copy="' + titleKey + '">' +
      '<input class="settings-visually-hidden" tabindex="-1" type="radio" name="' + name + '" value="' + value + '"' +
        ' data-label-copy="' + titleKey + '">' +
      icon(iconName) + '</div>').join("") +
  '</div>';
}

function notificationListenButton(name) {
  return '<div class="tsv-item-text ts-notifications-content-item-button settings-notification-listen" role="button" tabindex="0"' +
    ' data-notification-listen="' + name + '" data-setting-label="listen">' +
    icon("notificationListen") + '<span data-copy="listen"></span></div>';
}

function notificationAdvancedNote() {
  return '<div class="tsv-item-text tsv-flex-grow ts-notifications-content-item-subtitle"' +
    ' data-notification-advanced-copy hidden>' +
    '<div class="tsv-text-truncate settings-notification-advanced-note" data-copy="advancedEditingInfo"></div></div>';
}

function notificationSubeventMarkup(groupId, eventId, childId, labelKey) {
  const name = `settings.notifications.advanced.${groupId}.${eventId}.${childId}`;
  return '<li class="tsv-item tsv-inset-right tsv-item-active-secondary settings-notification-subevent" tabindex="-1" data-notification-subevent="' +
      `${groupId}.${eventId}.${childId}` + '">' +
    '<div class="tsv-notifications-content-item tsv-action tsv-action-primary">' +
      '<div class="tsv-item-container">' +
        '<div class="tsv-item-content"><div class="tsv-item-text tsv-flex-grow">' +
          '<div class="tsv-text-truncate settings-notification-label" data-notification-label data-copy="' + labelKey + '"></div>' +
        '</div></div>' +
        '<div class="tsv-item-content">' + notificationListenButton(name) + '</div>' +
      '</div>' +
      '<div class="tsv-bar tsv-bar-item settings-notification-tools">' +
        notificationModeChoice(name) +
      '</div>' +
    '</div>' +
  '</li>';
}

function notificationEventMarkup(groupId, eventId, labelKey) {
  const name = `settings.notifications.event.${groupId}.${eventId}`;
  const advanced = NOTIFICATION_ADVANCED[`${groupId}.${eventId}`] || [];
  const advancedMarkup = advanced.length
    ? '<ul class="tsv-list settings-notification-advanced" data-notification-advanced hidden>' +
        advanced.map(([childId, childLabel]) =>
          notificationSubeventMarkup(groupId, eventId, childId, childLabel)).join("") +
      '</ul>'
    : '';
  return '<li class="tsv-item tsv-no-padding tsv-item-active-secondary settings-notification-event" tabindex="-1" data-notification-event="' +
      `${groupId}.${eventId}` + '">' +
    '<div class="tsv-notifications-content-item tsv-action tsv-action-primary">' +
      '<div class="tsv-item-container">' +
        '<div class="tsv-item-content">' +
          '<div class="tsv-item-text tsv-flex-grow">' +
            '<div class="tsv-text-truncate settings-notification-label" data-notification-label data-copy="' + labelKey + '"></div>' +
          '</div>' +
        '</div>' +
        '<div class="tsv-item-content">' +
          notificationListenButton(name) +
          notificationAdvancedNote() +
        '</div>' +
      '</div>' +
      '<div class="tsv-bar tsv-bar-item settings-notification-tools">' +
        '<div data-notification-normal-tools>' + notificationModeChoice(name) + '</div>' +
        '<div class="tsv-item-content" data-notification-advanced-tools hidden>' +
          '<div class="tsv-item-text ts-notifications-content-item-button settings-notification-advanced-close" role="button" tabindex="0"' +
            ' data-notification-hide-advanced data-setting-label="hideAdvanced">' +
            icon("notificationCollapse") + '<span data-copy="hideAdvanced"></span></div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    advancedMarkup +
  '</li>';
}

function notificationGroupMarkup(group) {
  const groupName = `settings.notifications.group.${group.id}`;
  const events = group.events.map(([eventId, labelKey]) =>
    notificationEventMarkup(group.id, eventId, labelKey)).join("");
  const groupToggle = '<div class="ts-toggle-wrapper settings-notification-group-toggle" data-ts-toggle-wrapper>' +
    '<label class="settings-visually-hidden" for="settings-notification-group-' + group.id + '" ' +
      'data-copy="' + group.label + '"></label>' +
    '<div class="ts-toggle visible">' +
      '<div class="ts-toggle-inner visible" data-ts-toggle-inner>' +
        '<input id="settings-notification-group-' + group.id + '" type="checkbox" name="' + groupName + '" ' +
          'data-label-copy="' + group.label + '">' +
      '</div>' +
    '</div>' +
  '</div>';
  return widget(group.label,
    '<div class="ts-card ts-widget full settings-notification-group" data-notification-group="' + group.id + '">' +
      '<div class="settings-notification-group-disabled" data-notification-group-disabled data-copy="notificationGroupOff" hidden></div>' +
      '<ul class="tsv-list ts-notifications-item settings-notification-events">' + events + '</ul>' +
    '</div>', "", groupToggle);
}

function notificationSoundSetting(name, labelKey, descriptionKey, control) {
  return '<div class="ts-card-setting-container settings-notification-sound-setting settings-notification-sound-' + name + '">' +
    '<label data-copy="' + labelKey + '"></label>' +
    '<div class="settings-notification-sound-control">' + control + '</div>' +
    '<span class="ts-card-subtitle" data-copy="' + descriptionKey + '"></span>' +
  '</div>';
}

function systemNotificationSetting(name, labelKey) {
  const control = '<div class="tsv-segmented-control settings-segmented settings-segmented-system-notification"' +
      ' role="radiogroup" data-label-copy="systemNotificationMode">' +
    '<label class="tsv-segmented-button settings-segment settings-system-notification-choice">' +
      '<input class="settings-visually-hidden" type="radio" name="' + name + '" value="0"' +
        ' data-label-copy="systemDisabledTooltip">' +
      '<span data-title-copy="systemDisabledTooltip">' + icon("notificationDisabled") + '</span></label>' +
    '<label class="tsv-segmented-button settings-segment settings-system-notification-choice">' +
      '<input class="settings-visually-hidden" type="radio" name="' + name + '" value="1"' +
        ' data-label-copy="systemEnabledTooltip">' +
      '<span data-title-copy="systemEnabledTooltip">' + icon("notificationEnabled") + '</span></label>' +
  '</div>';
  return '<div class="tsv-mar-b ts-card-setting-container settings-row settings-system-notification-row">' +
    '<div class="settings-system-notification-copy">' +
      '<span data-copy="' + labelKey + '"></span>' +
      '<p class="ts-card-subtitle" data-system-notification-description="' + name + '" data-on-copy="systemEnabledDesc" data-off-copy="systemDisabledDesc"></p></div>' +
    '<div class="settings-row-control">' +
      control +
    '</div>' +
  '</div>';
}

function navMarkup() {
  return groups.map(group => {
    const groupSections = sections.filter(section =>
      section.group === group.id && settingsPageAvailable(section.id));
    return '<section class="tsv-settings-category settings-nav-group">' +
      '<h3 class="tsv-sidebar-tab-header settings-nav-heading" data-copy="' + group.label + '"></h3>' +
      '<ul class="tsv-activity-group-list settings-nav-list">' + groupSections.map(section =>
        '<li class="settings-nav-list-item">' +
          '<button type="button" class="tsv-item settings-nav-item"' +
            (section.id ? ' data-setting-tab="' + section.id + '" aria-current="false"' : ' disabled data-title-copy="desktopOnly"') + '>' +
            '<span class="tsv-item-highlight settings-nav-highlight" aria-hidden="true"></span>' +
            icon(section.icon, "settings-nav-icon") +
            '<span class="tsv-item-text settings-nav-label" data-copy="' + section.label + '"></span>' +
          '</button>' +
        '</li>').join("") + '</ul></section>';
  }).join("");
}

function pageMarkup() {
  return [
    accountSettingsMarkup(),

    '<section class="tsv-view tsv-settings-subcategory ts-identity-settings ts-identities-root settings-page" ' +
        'data-setting-page="identity" hidden>' +
      '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
        '<div class="tsv-readability ts-widget-container">' +
          widget("identity",
            '<div class="ts-card ts-widget full tsv-settings-identities-card">' +
              '<div class="tsv-settings-identities-card-inner">' +
                '<div class="tsv-bar-item tsv-bar-profile-selection tsv-flex-grow ' +
                    'tsv-no-padding-right tsv-no-padding-left settings-identity-selection">' +
                  '<ul class="tsv-flex-grow tsv-no-padding">' +
                    '<li class="tsv-item tsv-selected ts-identity-item tsv-item-badge-right ' +
                        'tsv-item-active-secondary">' +
                      '<button type="button" class="tsv-item-container tsv-action tsv-action-primary ' +
                          'settings-identity-current" data-settings-identity-picker-toggle ' +
                          'aria-haspopup="listbox" aria-expanded="false">' +
                        '<span class="tsv-item-content">' +
                          icon("identityCurrent", "tsv-icon tsv-icon-primary settings-identity-current-icon") +
                          '<span class="tsv-item-text tsv-flex-grow settings-identity-current-copy">' +
                            '<span class="tsv-text-truncate settings-identity-current-name" ' +
                                'data-settings-identity-name></span>' +
                            '<span class="settings-identity-detail" data-settings-identity-detail hidden></span>' +
                            '<span class="tsv-item-badge-count settings-identity-default-badge" ' +
                              'data-settings-identity-default-badge data-copy="defaultBadge" hidden></span>' +
                          '</span>' +
                        '</span>' +
                      '</button>' +
                      '<div class="tsv-item-accessory settings-identity-row-actions">' +
                        '<button type="button" class="tsv-button tsv-action-subtle settings-icon-button" ' +
                            'data-settings-identity-rename data-setting-label="renameIdentity">' +
                          icon("identityEdit") +
                        '</button>' +
                        '<button type="button" class="tsv-button tsv-action-subtle settings-icon-button ' +
                            'settings-identity-expand-button" data-settings-identity-picker-toggle ' +
                            'aria-haspopup="listbox" aria-expanded="false" ' +
                            'data-setting-label="selectIdentity">' +
                          icon("identityExpand", "settings-identity-expand") +
                        '</button>' +
                      '</div>' +
                    '</li>' +
                  '</ul>' +
                  '<div class="settings-identity-picker" data-settings-identity-picker role="listbox" hidden></div>' +
                '</div>' +
                '<div class="tsv-bar-item settings-identity-actions">' +
                  '<div class="tsv-bar-item" data-settings-identity-default-bar hidden>' +
                    '<button type="button" class="tsv-button settings-identity-default-action" ' +
                        'data-settings-identity-make-default hidden>' +
                      '<span data-copy="makeDefault"></span></button>' +
                  '</div>' +
                  '<div class="tsv-bar-item" data-settings-identity-remove-bar hidden>' +
                    '<button type="button" class="tsv-button settings-icon-button" ' +
                        'data-settings-identity-remove data-setting-label="deleteIdentity" hidden>' +
                      icon("identityRemove") + '</button>' +
                  '</div>' +
                  '<div class="tsv-bar-item" data-settings-identity-add-bar>' +
                    '<button type="button" class="tsv-button settings-icon-button" ' +
                        'data-settings-identity-add data-setting-label="addIdentity">' +
                      icon("identityAdd") + '</button>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<form class="settings-identity-editor" data-settings-identity-editor hidden>' +
                '<input class="settings-identity-editor-input" type="text" maxlength="80" ' +
                  'data-settings-identity-editor-input>' +
                '<button type="submit" class="tsv-button settings-icon-button" ' +
                    'data-settings-identity-editor-accept data-setting-label="acceptIdentityName">' +
                  icon("identityAccept") + '</button>' +
                '<button type="button" class="tsv-button settings-icon-button" ' +
                    'data-settings-identity-editor-cancel data-setting-label="cancelIdentityName">' +
                  icon("identityCancel") + '</button>' +
              '</form>' +
              '<div class="settings-identity-confirm" data-settings-identity-delete-confirm ' +
                  'role="alertdialog" hidden>' +
                '<p data-settings-identity-delete-copy></p>' +
                '<div class="settings-identity-confirm-actions">' +
                  '<button type="button" class="tsv-button" data-settings-identity-delete-cancel>' +
                    '<span data-copy="cancel"></span></button>' +
                  '<button type="button" class="tsv-button settings-danger-button" ' +
                      'data-settings-identity-delete-accept>' +
                    '<span data-copy="deleteIdentity"></span></button>' +
                '</div>' +
              '</div>' +
              '<div class="ts-card-setting-container settings-identity-info">' +
                '<p class="ts-card-subtitle ts-line-breaks" data-copy="identityInfo"></p></div>' +
              '<button type="button" class="tsv-button settings-identity-import" ' +
                  'data-settings-identity-import>' +
                icon("files") + '<span data-copy="importIdentity"></span></button>' +
              '<input class="settings-visually-hidden" type="file" ' +
                'accept=".json,.txt,application/json,text/plain" data-settings-identity-import-file>' +
              '<span class="settings-copy-status" data-settings-identity-status aria-live="polite"></span>' +
            '</div>') +
          widget("identityDetails",
            '<div class="ts-card ts-widget full settings-identity-level" data-settings-identity-details>' +
              '<div class="settings-identity-name-row ts-option-row ts-identity-nickname">' +
                '<p class="ts-style-caption" data-copy="identityNickname"></p>' +
                '<div class="ts-gap-div"></div>' +
                '<div class="ts-text-input-box ts-identity-phonetic" data-settings-identity-phonetic-box>' +
                  '<div class="ts-text-input-box-inner">' +
                    '<div side="l" class="ts-input-wrapper">' +
                      '<input class="ts-input" type="text" maxlength="30" spellcheck="true" ' +
                        'data-settings-identity-nickname placeholder="Use identity name">' +
                      '<input class="ts-input" type="text" maxlength="30" spellcheck="true" hidden ' +
                        'data-settings-identity-phonetic placeholder="Pronunciation">' +
                    '</div>' +
                    '<button type="button" class="ts-text-input-box-accept tsv-action" ' +
                        'data-settings-identity-name-submit data-setting-label="identityNickname">' +
                      icon("navigationForward") + '</button>' +
                    '<button type="button" class="ts-text-input-box-reveal tsv-action" ' +
                        'data-settings-identity-phonetic-reveal ' +
                        'data-setting-label="identityPhoneticNickname">' +
                      '<span class="settings-icon tsv-icon-hidden" data-settings-identity-reveal-icon>' +
                        '<svg viewBox="0 0 22 22" aria-hidden="true">' +
                          '<use href="/ts-icons.svg#hidden"></use></svg></span>' +
                    '</button>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="ts-card-setting-container settings-identity-info">' +
                '<p class="ts-card-subtitle" data-copy="identityNicknameInfo"></p></div>' +
              '<div class="tsv-flex ts-security-level">' +
                '<div class="tsv-flex-vertical ts-security-level tsv-width-fill">' +
                  '<div class="ts-security-level-header">' +
                    '<h5 data-copy="securityLevel"></h5>' +
                    '<div class="tsv-flex-grow"></div>' +
                    '<div class="ts-security-level-header-controls">' +
                      '<div class="tsv-clearance-small ts-security-level-current">' +
                        '<span data-settings-identity-quality>0</span></div>' +
                      '<div class="ts-security-level-improve-symbol">' + icon("navigationForward") + '</div>' +
                      '<div class="tsv-clearance-small server-identity-target">' +
                        '<div class="tsv-number-picker">' +
                          '<div class="tsv-button tsv-item-accessory tsv-number-picker-button ' +
                              'background tsv-button-plain settings-identity-target-decrement" ' +
                              'role="button" tabindex="0" aria-disabled="true" ' +
                              'data-settings-identity-target-step="-1" ' +
                              'data-setting-label-aria="decreaseSecurityLevel">' +
                            '<div class="tsv-button-content tsv-flex tsv-flex-snd-center">' +
                              icon("transferRemove") + '</div></div>' +
                          '<div class="tsv-number-picker-field">' +
                            '<input type="text" role="spinbutton" autocomplete="off" spellcheck="false" ' +
                              'inputmode="numeric" min="0" max="100" step="1" aria-valuemin="0" ' +
                              'aria-valuemax="100" data-settings-identity-target />' +
                          '</div>' +
                          '<div class="tsv-button tsv-item-accessory tsv-number-picker-button ' +
                              'background tsv-button-plain settings-identity-target-increment" ' +
                              'role="button" tabindex="0" aria-disabled="false" ' +
                              'data-settings-identity-target-step="1" ' +
                              'data-setting-label-aria="increaseSecurityLevel">' +
                            '<div class="tsv-button-content tsv-flex tsv-flex-snd-center">' +
                              icon("transferAdd") + '</div></div>' +
                        '</div>' +
                      '</div>' +
                      '<div class="tsv-button ts-security-improve-button tsv-button-filled ' +
                          'tsv-button-small settings-identity-improve" role="button" tabindex="0" ' +
                          'data-settings-identity-improve>' +
                        '<div class="tsv-button-content tsv-flex tsv-flex-snd-center ts-font-small">' +
                          '<span data-settings-identity-improve-copy></span></div></div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="ts-slider ts-slider-compact ts-security-level-slider">' +
                    '<div class="ts-security-level-slider-progress" data-settings-identity-progress></div>' +
                    '<div class="ts-security-level-slider-segments" data-settings-identity-segments></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="ts-card-setting-container settings-identity-info">' +
                '<p class="ts-card-subtitle" data-copy="securityLevelInfo"></p></div>' +
              '<hr>' +
              '<div class="ts-security-level-header ts-unique-id-header settings-identity-unique-id">' +
                '<h5 for="identity-unique-id" data-copy="uniqueIdentifier"></h5>' +
                '<div class="ts-security-level-header-controls">' +
                  '<div id="identity-unique-id" class="ts-identity-unique-id" ' +
                    'data-settings-public-uid data-copy-message="uidUnavailable"></div>' +
                '</div>' +
              '</div>' +
            '</div>') +
          widget("bookmarks",
            '<div class="ts-widget full settings-identity-bookmarks">' +
              '<div class="ts-security-level-header ts-bookmarks-header ts-identity-bookmark-container">' +
                '<span class="tsv-flex-grow"></span>' +
                '<span class="ts-identity-no-bookmarks" data-copy="identityBookmarksEmpty"></span>' +
              '</div>' +
            '</div>') +
        '</div>' +
      '</div>' +
    '</section>',

    '<section class="tsv-view ts-privacy-settings settings-page" data-setting-page="privacy" hidden>',
      widget("chatPrivacy", '<div class="ts-card ts-widget full">' +
        toggleSetting("privacyShareServer", "chatShareServer", "chatShareServerInfo", "chatShareServerInfo") +
        toggleSetting("privacyTyping", "chatTyping", "chatTypingInfo", "chatTypingInfo") + '</div>'),
      widget("externalLinks", '<div class="ts-card ts-widget full">' +
        toggleSetting("privacyAllowMalicious", "allowWhitelistMalicious", "allowWhitelistMaliciousInfo", "allowWhitelistMaliciousInfo") +
        '<button type="button" class="settings-trusted-sites-entry" data-manage-trusted>' +
          '<span class="settings-row-copy"><strong data-copy="manageTrusted"></strong><span class="ts-card-subtitle" data-copy="manageTrustedInfo"></span></span>' +
          icon("chevron") + '</button></div>'),
      widget("confirmations", '<div class="ts-card ts-widget full">' +
        settingRow("resetConfirmations", "resetConfirmationsInfo",
          '<button type="button" class="settings-copy-button" data-reset-confirmations data-setting-label="resetConfirmations">' +
            '<span data-copy="reset"></span></button>') + '</div>'),
      widget("analytics", '<div class="ts-card ts-widget full settings-privacy-analytics">' +
        segmentedChoice("privacyAnalyticsMode", ["limited", "extended"], "analytics") +
        '<div class="settings-privacy-analytics-copy"><p data-copy="analyticsLimitedInfo"></p><p data-copy="analyticsExtendedInfo"></p></div>' +
        '<button type="button" class="settings-copy-button" data-privacy-more><span data-copy="moreInformation"></span></button></div>'),
    '</section>',

    '<section class="tsv-view ts-privacy-settings settings-page settings-about-subpage settings-trusted-hosts-page" ' +
        'data-setting-page="trusted-hosts" hidden>' +
      '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
        '<div class="tsv-readability ts-widget-container">' +
          '<div class="settings-about-subpage-navigation">' +
            '<button type="button" class="tsv-button settings-about-back" data-close-trusted-hosts ' +
              'data-setting-label="trustedHostsBack">' + icon("navigationBack") + '</button>' +
            '<strong data-copy="manageTrusted"></strong>' +
          '</div>' +
          '<div class="ts-widget-wrapper">' +
            '<div class="ts-widget-section-header">' +
              '<div class="title" data-copy="manageTrusted"></div>' +
              '<button type="button" class="tsv-button settings-trusted-hosts-clear" ' +
                'data-clear-trusted-hosts hidden><span data-copy="trustedHostsClearAll"></span></button>' +
            '</div>' +
            '<div class="ts-card ts-widget full settings-trusted-hosts-card">' +
              '<div class="ts-list-simple-cell settings-trusted-hosts-empty" data-trusted-hosts-empty role="status">' +
                icon("empty", "settings-trusted-hosts-icon") +
                '<span data-copy="trustedHostsEmpty"></span>' +
              '</div>' +
              '<ul class="settings-trusted-hosts-list" data-trusted-hosts-list role="list" hidden></ul>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="settings-trusted-hosts-confirm" data-trusted-host-confirm hidden ' +
          'role="dialog" aria-modal="true" aria-labelledby="settings-trusted-host-confirm-copy">' +
        '<div class="settings-trusted-hosts-confirm-card">' +
          '<p id="settings-trusted-host-confirm-copy" data-trusted-host-confirm-copy></p>' +
          '<div class="settings-trusted-hosts-confirm-actions">' +
            '<button type="button" class="tsv-button settings-trusted-hosts-cancel" ' +
              'data-trusted-host-cancel><span data-copy="trustedHostsCancel"></span></button>' +
            '<button type="button" class="tsv-button settings-trusted-hosts-remove-confirm" ' +
              'data-trusted-host-remove-confirm><span data-copy="trustedHostsRemove"></span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</section>',

    '<section class="tsv-view ts-appearance-settings settings-page" data-setting-page="appearance" hidden>',
      widget("general",
        '<div class="ts-card ts-widget full ts-appearance-general-card">' +
          '<div class="ts-card-setting-container">' +
            '<label class="ts-card-caption"><span data-copy="stockTheme"></span>' +
              '<p class="tsv-font-subtitle" data-copy="stockThemeInfo"></p></label>' +
            '<div class="tsv-settings-theme-picker settings-theme-picker" role="radiogroup" data-label-copy="themeChoices">' +
              choices.theme.map(choiceCard).join("") +
            '</div>' +
          '</div>' +
          '<div class="ts-card-setting-container">' +
            '<div class="ts-toggle-wrapper ts-flex row settings-toggle-row settings-setting-toggle ' +
              'settings-user-theme-toggle" data-ts-toggle-wrapper>' +
              '<label class="tsv-flex-column settings-row-copy" for="settings-toggle-userStyleEnabled">' +
                '<strong data-copy="userTheme"></strong>' +
                '<span class="ts-card-subtitle" data-toggle-description="userStyleEnabled" ' +
                  'data-on-copy="userThemeEnabled" data-off-copy="userThemeDisabled"></span>' +
              '</label>' +
              '<div class="ts-toggle visible">' +
                '<div class="ts-toggle-inner visible" data-ts-toggle-inner>' +
                  '<input id="settings-toggle-userStyleEnabled" type="checkbox" name="userStyleEnabled">' +
                '</div>' +
              '</div>' +
            '</div>' +
            userStylePickerMarkup() +
          '</div>' +
          '<div class="ts-card-setting-container">' +
            '<label class="ts-card-caption"><span data-copy="displaySize"></span>' +
              '<p class="tsv-font-subtitle" data-copy="displaySizeInfo"></p></label>' +
            '<div class="ts-collection-container ts-scale-picker" role="radiogroup" data-label-copy="displaySize">' +
              displaySizeChoice("small") +
              displaySizeChoice("medium") +
              displaySizeChoice("large") +
            '</div>' +
          '</div>' +
          '<div class="ts-card-setting-container settings-language-container">' +
            '<div class="tsv-flex-row tsv-flex-main-space-btwn v-center settings-language-setting">' +
              '<label class="ts-card-caption"><span data-copy="language"></span>' +
                '<p class="tsv-font-subtitle" data-copy="languageInfo"></p></label>' +
              languageSelect() +
            '</div>' +
            '<div class="settings-language-warning ts-warning" data-language-restart-warning hidden>' +
              icon("osWarning") + '<span data-copy="languageWarning"></span>' +
            '</div>' +
          '</div>' +
          '<div class="ts-card-setting-container">' +
            '<div class="tsv-flex-row tsv-flex-main-space-btwn v-center settings-sidebar-icon-setting">' +
              '<label class="ts-card-caption"><span data-copy="sidebarIconMode"></span>' +
                '<p class="tsv-font-subtitle" data-copy="sidebarIconModeInfo"></p></label>' +
              sidebarIconSelect() +
            '</div>' +
          '</div>' +
        '</div>'),
      widget("servers", '<div class="ts-card ts-widget full ts-appearance-server-card">' +
        '<div class="ts-card-setting-grid">' +
          '<div class="ts-card-setting-container">' +
            toggleSetting(SETTING_KEYS.showUserBadges, "showUserBadges", "showUserBadgesOn", "showUserBadgesOff") +
            toggleSetting(SETTING_KEYS.showCountryFlags, "showCountryFlags", "showCountryFlagsOn", "showCountryFlagsOff") +
            toggleSetting(SETTING_KEYS.highlightContacts, "highlightContacts", "highlightContactsOn", "highlightContactsOff") +
            toggleSetting(SETTING_KEYS.clientsBeforeChannels, "clientsBeforeChannels", "clientsBeforeChannelsOn", "clientsBeforeChannelsOff") +
          '</div>' +
          '<div class="ts-card-setting-container">' +
            toggleSetting(SETTING_KEYS.showChannelBanners, "showChannelBanners", "showChannelBannersOn", "showChannelBannersOff") +
            toggleSetting(SETTING_KEYS.channelBackground, "channelBackground", "channelBackgroundOn", "channelBackgroundOff") +
            toggleSetting(SETTING_KEYS.showCommanderAsLamp, "commanderLamp", "commanderLampInfo", "commanderLampInfo") +
          '</div>' +
        '</div>' +
        '<div class="ts-card-setting-container settings-section-tree">' +
          '<label class="ts-card-caption"><span data-copy="treeStyle"></span>' +
            '<p class="tsv-font-subtitle" data-copy="treeStyleInfo"></p></label>' +
          '<div class="ts-collection-container settings-tree-collection" role="radiogroup" data-label-copy="treeStyle">' +
            treeStyleChoice("compact", "compact") + treeStyleChoice("detailed", "treeDetailed") +
          '</div>' +
        '</div>' +
      '</div>'),
      widget("chats", '<div class="ts-card ts-widget full ts-appearance-chat-card">' +
        '<div class="ts-card-setting-container">' +
          '<label class="ts-card-caption"><span data-copy="chatStyle"></span>' +
            '<p class="tsv-font-subtitle" data-copy="chatStyleInfo"></p></label>' +
          '<div class="ts-collection-container settings-chat-collection" role="radiogroup" data-label-copy="chatStyle">' +
            chatStyleChoice("compact", "compact") + chatStyleChoice("detailed", "treeDetailed") +
          '</div>' +
        '</div>' +
      '</div>'),
    '</section>',

    '<section class="tsv-view tsv-settings-subcategory ts-audio-settings settings-page" data-setting-page="audio" hidden>',
      '<div class="tsv-readability ts-widget-container">',
        audioWidget("microphone",
          '<div class="ts-card ts-widget full settings-audio-device-card">' +
            '<div class="ts-card-content">' +
              audioDeviceRow("captureDevice", "audioInput",
                audioDeviceSelect("input", SETTING_KEYS.captureDevice)) +
            '</div>' +
          '</div>' +
          '<div class="ts-card ts-widget full settings-audio-broadcast-card" data-audio-flow-region="input">' +
            '<div class="ts-card-content">' +
              '<div class="ts-vad-header">' +
                '<span class="ts-audio-talk-status client" aria-hidden="true"></span>' +
                '<div class="ts-vad-label tsv-flex-grow">' +
                  '<span data-copy="audioBroadcast"></span>' +
                  '<p class="tsv-font-subtitle"><em data-audio-broadcast-status></em></p>' +
                '</div>' +
              '</div>' +
              toggleSetting(SETTING_KEYS.pushToTalk, "pushToTalk",
                "pushToTalkOn", "pushToTalkInfo") +
              '<div class="ts-card-setting-container tsv-bar tsv-no-padding ts-card-subtitle settings-audio-hotkey-access" data-audio-hotkey-access hidden>' +
                '<div class="tsv-bar-item tsv-is-destructive tsv-no-padding" data-copy="pushToTalkNoAccess"></div>' +
                '<div class="tsv-bar-item tsv-no-padding">' +
                  '<button type="button" class="tsv-button tsv-button-tinted" data-audio-visit-keybindings>' +
                    icon("keybindings", "settings-audio-hotkey-access-icon") +
                    '<span data-copy="visitKeybindings"></span>' +
                  '</button>' +
                '</div>' +
              '</div>' +
              '<div class="ts-audio-ptt-editor-root" data-audio-ptt-editor-root hidden></div>' +
              '<div class="settings-audio-ptt-options" data-audio-ptt-options>' +
                pttReleaseDelayChoice() +
              '</div>' +
              toggleSetting(SETTING_KEYS.vadEnabled, "vadTitle",
                "vadEnabledOn", "vadDisabledInfo") +
              '<div class="settings-audio-vad-options" data-audio-vad-options>' +
                vadModeControl() +
                '<div class="settings-audio-vad-level" data-audio-vad-level>' +
                  rangeControl(SETTING_KEYS.vadLevel, -50, 50, 1, "dB") +
                '</div>' +
                '<p class="tsv-font-subtitle settings-audio-vad-description" data-audio-vad-description></p>' +
              '</div>' +
              toggleSetting(SETTING_KEYS.automaticMicEnable, "automaticMicEnable",
                "automaticMicEnableOn", "automaticMicEnableOff") +
              toggleSetting(SETTING_KEYS.reactivatePreviousTarget, "reactivatePreviousTarget",
                "reactivatePreviousTargetOn", "reactivatePreviousTargetOff") +
            '</div>' +
          '</div>', "settings-audio-widget-microphone"),
        audioWidget("speakersHeadphones",
          '<div class="ts-card ts-widget full settings-audio-device-card">' +
            '<div class="ts-card-content">' +
              audioDeviceRow("playbackDevice", "audioOutput",
                audioDeviceSelect("output", SETTING_KEYS.playbackDevice)) +
            '</div>' +
          '</div>' +
          '<div class="ts-widget-container">' +
            '<div class="ts-card ts-widget full settings-audio-volume-card">' +
              '<div class="ts-card-content">' +
                audioVolumeRow("outputVolume", "outputVolumeInfo", "outputVolume") +
              '</div>' +
            '</div>' +
          '</div>', "settings-audio-widget-playback"),
        audioWidget("audioProcessing",
          '<div class="ts-widget-container">' +
            '<div class="ts-card ts-widget full settings-audio-processing">' +
              '<div class="ts-card-content">' +
                audioFlowItem("both", audioTestMarkup()) +
                audioFlowItem("input", '<div class="settings-audio-denoise-row">' +
                  toggleSetting(SETTING_KEYS.denoise, "denoise",
                    "denoiseOn", "denoiseInfo") +
                  '<div class="settings-audio-denoise-level" data-audio-denoise-level>' +
                    rangeControl(SETTING_KEYS.denoiserLevel, 0, 3, 1, "") +
                  '</div>' +
                '</div>') +
                audioFlowItem("output",
                  toggleSetting(SETTING_KEYS.automaticGainControl, "automaticGainControl",
                    "automaticGainControlInfo", "automaticGainControlInfo") +
                  toggleSetting(SETTING_KEYS.echoCancellation, "echoCancellation",
                    "echoCancellationInfo", "echoCancellationInfo") +
                  '<p class="tsv-font-subtitle settings-audio-processing-warning" data-audio-echo-cancellation-warning hidden data-copy="echoCancellationUnavailable"></p>' +
                  settingRow("echoReductionLevel", "echoReductionLevelInfo",
                    rangeControl(SETTING_KEYS.echoReductionLevel, -40, 0, 1, "dB"))) +
                audioFlowItem("input",
                  toggleSetting(SETTING_KEYS.typingSuppression, "typingSuppression",
                    "typingSuppressionOn", "typingSuppressionInfo")) +
                audioFlowItem("output",
                  toggleSetting(SETTING_KEYS.comfortNoise, "comfortNoise",
                    "comfortNoiseOn", "comfortNoiseInfo") +
                  settingRow("comfortNoiseLevel", "comfortNoiseLevelInfo",
                    rangeControl(SETTING_KEYS.comfortNoiseLevel, -97, -23, 1, "dB"))) +
                audioLossResilienceSection() +
              '</div>' +
            '</div>' +
          '</div>', "settings-audio-widget-processing"),
      '</div>',
    '</section>',

    '<section class="tsv-view ts-video-settings settings-page" data-setting-page="video" hidden>',
      videoSettingsMarkup(),
    '</section>',

    '<section class="tsv-view ts-appearance-settings ts-os-settings settings-page" data-setting-page="os" hidden>' +
      '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
        '<div class="tsv-readability">' +
          widget("osApplication", '<div class="ts-card ts-widget full settings-os-card">' +
            toggleSetting(SETTING_KEYS.osAutoStart, "osAutoStart", "osAutoStartInfo", "osAutoStartInfo") +
            settingRow("osHideWindow", "osHideWindowInfo", osHideWindowControl()) +
            toggleSetting(SETTING_KEYS.osFlashOnPoke, "osFlashOnPoke", "osFlashOnPokeOn", "osFlashOnPokeOff") +
            toggleSetting(SETTING_KEYS.osFlashOnMessage, "osFlashOnMessage", "osFlashOnMessageOn", "osFlashOnMessageOff") +
            toggleSetting(SETTING_KEYS.osMuteOnLock, "osMuteOnLock", "osMuteOnLockInfo", "osMuteOnLockInfo") +
          '</div>') +
        '</div>' +
      '</div>' +
    '</section>',

    '<section class="tsv-view ts-keybinds-settings settings-page" data-setting-page="shortcuts" hidden>',
      keybindSettingsMarkup(),
    '</section>',

    '<section class="ts-appearance-settings tsv-view ts-chat-settings settings-page" ' +
        'data-setting-page="chats" hidden>',
      '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance settings-chat-body">',
        '<div class="tsv-readability ts-widget-container settings-chat-readability">',
          widget("chatContacts", '<div class="ts-card ts-widget full">' +
            nativeToggleSetting(SETTING_KEYS.chatContactAlphabetical, "chatAlphabetical", "chatAlphabeticalInfo", "chatAlphabeticalOff") +
            nativeToggleSetting(SETTING_KEYS.chatShowOfflineContacts, "chatShowOffline", "chatShowOfflineInfo", "chatShowOfflineOff") +
            '<div data-chat-offline-contacts-slot></div>' +
          '</div>'),
          widget("chatTextEditing", '<div class="ts-card ts-widget full">' +
            nativeToggleSetting(SETTING_KEYS.chatRichText, "richText", "richTextInfo", "richTextOff") +
            nativeSettingRow("toolbarVisibility", "toolbarVisibilityInfo",
              nativeSegmentedChoice(SETTING_KEYS.chatToolbarVisibility, choices.toolbarVisibility,
                "toolbarVisibilityChoices", "settings-segmented-wide")) +
            nativeSettingRow("mermaidAutoload", "mermaidAutoloadInfo",
              nativeSegmentedChoice(SETTING_KEYS.chatMermaidAutoload, SETTING_VALUES.mermaidAutoload,
                "mermaidAutoload", "settings-segmented-wide")) +
            '<div class="ts-card-setting-container">' +
              '<div class="ts-chat-markdown-help-entry" ' +
                  'aria-controls="settings-markdown-help-page">' +
                '<div class="ts-chat-markdown-help-entry-text">' +
                  '<label data-copy="markdownHelp"></label>' +
                  '<p class="ts-card-subtitle" data-copy="markdownHelpInfo"></p>' +
                '</div>' +
                '<button type="button" class="tsv-button tsv-button-tinted tsv-button-has-image ts-chat-markdown-help-entry-button" ' +
                    'data-setting-label="markdownHelp">' +
                  '<span class="tsv-icon tsv-icon-stack ts-chat-markdown-help-entry-forward">' +
                    icons.navigationForward +
                  '</span>' +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div>'),
          widget("chatOptions", '<div class="ts-card ts-widget full">' +
            nativeToggleSetting(SETTING_KEYS.chatAutoOpenIncoming, "autoOpenIncoming", "autoOpenIncomingInfo", "autoOpenIncomingOff") +
            nativeToggleSetting(SETTING_KEYS.chatAutoAcceptDirect, "autoAcceptDirect", "autoAcceptDirectOn", "autoAcceptDirectInfo") +
            nativeToggleSetting(SETTING_KEYS.chatShowModeration, "chatSystemMessages",
              "chatSystemMessagesOn", "chatSystemMessagesOff") +
            nativeToggleSetting(SETTING_KEYS.chatUseHistory, "chatHistory", "chatHistoryOn", "chatHistoryOff") +
            nativeToggleSetting(SETTING_KEYS.chatUse24Hour, "chatUse24Hour",
              "chatUse24HourOn", "chatUse24HourOff") +
            nativeToggleSetting(SETTING_KEYS.chatAutoDownloadImages, "chatAutoDownloadImages",
              "chatAutoDownloadImagesOn", "chatAutoDownloadImagesOff") +
          '</div>'),
          widget("ignoredUsers", ignoredUsersWidgetMarkup()),
        '</div>',
      '</div>',
    '</section>',

    '<section id="settings-markdown-help-page" ' +
        'class="tsv-view settings-page settings-mode-page settings-markdown-help-page" ' +
        'data-setting-page="markdown-help" hidden>' +
      '<div class="settings-about-subpage-navigation settings-markdown-help-navigation">' +
        '<button type="button" class="tsv-button settings-about-back" data-close-markdown-help ' +
          'data-setting-label="trustedHostsBack">' + icon("navigationBack") + '</button>' +
        '<span class="settings-markdown-help-navigation-title">' +
          icon("info", "settings-markdown-help-title-icon") +
          '<strong data-copy="markdownHelp"></strong>' +
        '</span>' +
      '</div>' +
      '<div class="settings-markdown-help-content" data-markdown-help-content></div>' +
    '</section>',

    '<section class="tsv-view ts-whisper-settings settings-page" data-setting-page="whispers" hidden>',
      '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance settings-whisper-body">' +
        '<div class="tsv-readability settings-whisper-readability">' +
          widget("whispering",
            '<div class="ts-card ts-widget full settings-whisper-receive-card">' +
              '<div class="settings-whisper-receive-margin">' +
                '<div class="settings-whisper-receive-row">' +
                  '<div class="settings-whisper-receive-copy">' +
                    '<label data-copy="whisperReceive"></label>' +
                    '<span class="ts-card-subtitle" data-copy="whisperReceiveInfo"></span>' +
                  '</div>' +
                  '<div class="tsv-segmented-control settings-segmented settings-segmented-full settings-whisper-receive-mode" role="radiogroup" data-label-copy="whisperReceive" data-whisper-receive-mode>' +
                    '<label class="tsv-segmented-button settings-segment" role="radio" aria-checked="false" data-whisper-receive-choice="0" data-title-copy="whisperReceiveAllInfo">' +
                      '<input class="settings-visually-hidden" type="radio" value="0" data-whisper-receive-mode-value="0">' +
                      '<span data-copy="whisperReceiveAll"></span></label>' +
                    '<label class="tsv-segmented-button settings-segment" role="radio" aria-checked="false" data-whisper-receive-choice="1" data-title-copy="whisperReceiveDenyInfo">' +
                      '<input class="settings-visually-hidden" type="radio" value="1" data-whisper-receive-mode-value="1">' +
                      '<span data-copy="whisperReceiveDeny"></span></label>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>',
            "settings-whisper-receive-widget"),
          '<div class="tsv-whisper-view in-settings settings-whisper-manager">' +
            widget("whisperGeneral",
              '<div class="ts-card ts-widget full tsv-whisper-list-card">' +
                '<div class="tsv-pad-b">' +
                  '<div class="ts-toggle-wrapper ts-flex row settings-whisper-preview-toggle" data-ts-toggle-wrapper>' +
                    '<label class="tsv-flex-column" for="settings-toggle-whisper-live-preview">' +
                      '<span data-copy="whisperLivePreview"></span>' +
                      '<p class="ts-card-subtitle" data-whisper-live-preview-state></p>' +
                    '</label>' +
                    '<div class="ts-toggle checked visible">' +
                      '<div class="ts-toggle-inner checked visible" data-ts-toggle-inner>' +
                        '<input id="settings-toggle-whisper-live-preview" type="checkbox" ' +
                          'data-whisper-live-preview checked>' +
                      '</div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<p class="ts-option-title" data-copy="whisperList"></p>' +
                '<div class="tsv-whisper-entry-row settings-whisper-list-row">' +
                  '<div class="tsv-bar-item tsv-whisper-list-selection settings-whisper-list-select" data-whisper-list-select role="button" tabindex="0" aria-haspopup="listbox" aria-expanded="false">' +
                    '<ul class="tsv-flex-grow tsv-no-padding">' +
                      '<li class="tsv-item tsv-selected ts-identity-item tsv-item-badge-right tsv-item-active-secondary">' +
                        '<span class="tsv-item-container tsv-action tsv-action-primary">' +
                          '<span class="tsv-item-content">' +
                            icon("identityCurrent", "settings-whisper-list-icon") +
                            '<span class="tsv-item-text tsv-flex-grow">' +
                              '<span class="settings-whisper-list-name-shell">' +
                                '<span class="tsv-text-truncate settings-whisper-list-name" data-whisper-list-name data-copy="whisperListEmpty"></span>' +
                                '<input class="settings-whisper-list-inline-input" type="text" maxlength="256" data-whisper-list-name-input hidden>' +
                              '</span>' +
                            '</span>' +
                          '</span>' +
                        '</span>' +
                        '<span class="tsv-item-accessory">' +
                          '<button type="button" class="tsv-button tsv-action-subtle tsv-reveal-on-hover tsv-button-plain tsv-button-has-image" data-whisper-list-rename data-setting-label="whisperRenameList">' +
                            icon("identityEdit", "tsv-icon tsv-icon-stack") +
                          '</button>' +
                          '<button type="button" class="tsv-button tsv-action-subtle tsv-button-plain tsv-button-has-image" data-whisper-list-expand aria-haspopup="listbox" aria-expanded="false">' +
                            icon("chevron", "tsv-icon tsv-icon-stack") +
                          '</button>' +
                        '</span>' +
                        '<span class="tsv-item-highlight"></span>' +
                      '</li>' +
                    '</ul>' +
                  '</div>' +
                  '<div class="tsv-bar-item settings-whisper-list-actions">' +
                    '<div class="tsv-bar-item">' +
                      '<button type="button" class="tsv-button tsv-button-plain is-destructive tsv-button-has-image" data-whisper-list-delete data-setting-label="whisperDeleteList">' +
                        icon("identityRemove", "tsv-icon tsv-icon-stack") +
                      '</button>' +
                    '</div>' +
                    '<div class="tsv-bar-item">' +
                      '<button type="button" class="tsv-button tsv-button-plain is-constructive tsv-button-has-image" data-whisper-list-add data-setting-label="whisperNewList">' +
                        icon("identityAdd", "tsv-icon tsv-icon-stack") +
                      '</button>' +
                    '</div>' +
                  '</div>' +
                  '<div class="ts-context-menu settings-whisper-list-menu" data-whisper-list-menu role="listbox" hidden>' +
                    '<div class="tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding" data-whisper-list-menu-items></div>' +
                  '</div>' +
                '</div>' +
              '</div>',
              "settings-whisper-general-widget"),
            widget("whisperKeybindings",
              '<div class="ts-card ts-widget full settings-whisper-hotkey-card">' +
                '<div class="ts-keybinds-hotkeys-container" data-whisper-hotkey-list>' +
                  '<div class="tsv-list tsv-no-padding ts-keybinds-hotkeys-group">' +
                    '<div class="tsv-item ts-keybinds-hotkeys-entry">' +
                      '<div class="ts-keybinds-hotkeys-entry-descriptor">' +
                        '<span class="ts-keybinds-hotkeys-entry-name tsv-text-truncate" data-copy="whisperHotkey"></span>' +
                      '</div>' +
                      '<div class="ts-keybinds-hotkeys-entry-value">' +
                        '<button type="button" class="tsv-flex-center tsv-reveal-on-hover ts-keybinds-hotkeys-entry-details ts-keybinds-hotkeys-entry-unset" data-whisper-hotkey-edit>' +
                          '<span data-whisper-hotkey-value></span>' +
                        '</button>' +
                      '</div>' +
                      '<div class="tsv-item-highlight"></div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="ts-keybinds-hidden-input" aria-hidden="true">' +
                  '<input class="ts-input" tabindex="-1" data-whisper-hotkey-capture>' +
                '</div>' +
              '</div>',
              "settings-whisper-hotkey-widget"),
            widget("whisperEdit",
              '<div class="ts-card ts-widget full tsv-whisper-list-card settings-whisper-edit-card">' +
                '<div class="settings-whisper-editor-root" data-whisper-settings-editor></div>' +
                '<button type="button" class="settings-copy-button settings-whisper-open" data-open-whisper-lists hidden>' +
                  '<span data-copy="openWhisperLists"></span></button>' +
              '</div>',
              "settings-whisper-edit-widget") +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="settings-whisper-confirm" data-whisper-delete-confirm hidden>' +
        '<div class="tsv-user-input-dialog tsv-list tsv-list-compact tsv-no-padding settings-whisper-confirm-card">' +
          '<ul>' +
            '<li class="tsv-item tsv-item-active-secondary">' +
              '<button type="button" class="tsv-item-container tsv-action settings-whisper-confirm-cancel" data-whisper-delete-cancel>' +
                '<span class="tsv-item-content">' +
                  icon("itemClose", "tsv-icon") +
                  '<span class="tsv-item-text tsv-flex-grow"><span class="tsv-text-truncate" data-copy="cancel"></span></span>' +
                '</span>' +
              '</button>' +
              '<div class="tsv-item-highlight" aria-hidden="true"></div>' +
            '</li>' +
          '</ul>' +
          '<div class="tsv-user-input-dialog-title" data-copy="warnings"></div>' +
          '<div class="tsv-user-input-dialog-subtitle"><pre data-copy="whisperDeleteConfirm"></pre></div>' +
          '<div class="tsv-user-input-dialog-action">' +
            '<button type="button" class="tsv-button tsv-button-filled-warning" data-whisper-delete-accept>' +
              '<span class="tsv-button-content" data-copy="confirm"></span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</section>',

    '<section class="tsv-view ts-notification-settings settings-page" data-setting-page="notifications" hidden>',
      widget("notificationSound", '<div class="ts-card ts-widget full settings-notification-sound-card">' +
        '<section class="ts-card-content">' +
          notificationSoundSetting("device", "notificationDevice", "notificationDeviceInfo",
            audioDeviceSelect(AUDIO_DEVICE_ROLE.notification, SETTING_KEYS.notificationDevice)) +
          notificationSoundSetting("volume", "notificationVolume", "notificationVolumeInfo",
            rangeControl(SETTING_KEYS.notificationVolume, -97, 0, 0.5, "dB", true)) +
        '</section>' +
      '</div>'),
      notificationSystemSettingsVisible()
        ? widget("notificationSystem", '<div class="ts-card ts-widget full">' +
            '<section class="ts-card-content">' +
              systemNotificationSetting("settings.notifications.message.global_private", "notificationGlobalPrivate") +
              systemNotificationSetting("settings.notifications.message.global_group", "notificationGlobalGroup") +
              systemNotificationSetting("settings.notifications.message.server_private", "notificationServerPrivate") +
              systemNotificationSetting("settings.notifications.message.channel", "notificationChannelChat") +
            '</section>' +
          '</div>')
        : '',
      NOTIFICATION_GROUPS.map(notificationGroupMarkup).join(""),
      '<div class="ts-context-menu settings-notification-context-menu" ' +
          'data-notification-context-menu hidden>' +
        '<div class="tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding">' +
          '<li class="tsv-item tsv-item-active-secondary tsv-selectable settings-notification-context-item" ' +
              'data-notification-context-action="show" tabindex="-1">' +
            '<div class="tsv-item-container tsv-action">' +
              '<div class="tsv-item-content">' +
                icon("notificationExpand", "icon-container settings-notification-context-icon") +
                '<div class="tsv-item-text tsv-flex-grow">' +
                  '<div class="tsv-text-truncate" data-copy="showAdvanced" data-notification-context-label></div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="tsv-item-accessory"></div>' +
            '<div class="tsv-item-highlight"></div>' +
          '</li>' +
        '</div>' +
      '</div>',
      '<div class="ts-context-menu settings-notification-hide-dialog" data-notification-hide-dialog hidden>' +
        '<div class="tsv-user-input-dialog tsv-list tsv-list-compact tsv-no-padding settings-notification-hide-dialog-inner">' +
          '<ul>' +
            '<li class="tsv-item tsv-item-active-secondary tsv-selectable settings-notification-hide-cancel-row">' +
              '<div class="tsv-item-container tsv-action settings-notification-hide-cancel" data-notification-hide-cancel>' +
                '<div class="tsv-item-content">' +
                  icon("itemClose", "icon-container") +
                  '<div class="tsv-item-text tsv-flex-grow">' +
                    '<div class="tsv-text-truncate" data-copy="cancel"></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="tsv-item-accessory"></div>' +
              '<div class="tsv-item-highlight"></div>' +
            '</li>' +
          '</ul>' +
          '<div class="tsv-user-input-dialog-title settings-notification-hide-title" data-copy="warnings"></div>' +
          '<div class="tsv-user-input-dialog-subtitle settings-notification-hide-subtitle">' +
            '<pre data-copy="advancedCloseWarning"></pre>' +
          '</div>' +
          '<div class="tsv-user-input-dialog-action settings-notification-hide-actions">' +
            '<button type="button" class="tsv-button tsv-button-filled-warning settings-notification-hide-confirm" data-notification-hide-confirm>' +
              '<span class="tsv-button-content tsv-flex tsv-flex-snd-center" data-copy="confirm"></span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>',
    '</section>',

    '<section class="tsv-view ts-filetransfer-settings settings-page" data-setting-page="files" hidden>',
      '<div class="tsv-readability ts-widget-container settings-transfer-readability">',
        '<p class="ts-card-subtitle settings-transfer-support" data-transfer-save-warning role="alert" hidden></p>',
        transferWidget("transferGeneral",
          toggleSetting("transferAskLocation", "transferAsk", "transferAskInfo", "transferAskInfo") +
          '<div class="settings-transfer-location" data-transfer-location-row>' +
            '<div class="settings-row-copy"><strong data-copy="transferLocation"></strong>' +
            '<span class="ts-card-subtitle" data-transfer-location></span>' +
            '<span class="ts-card-subtitle" data-transfer-location-status role="status" hidden></span></div>' +
            '<div class="settings-segmented settings-transfer-location-actions" data-transfer-location-actions hidden>' +
            '<button type="button" class="settings-segment" data-set-download-location="copy" data-setting-label="transferLocationCopy">' + icon("transferCopy") + '</button>' +
            '<button type="button" class="settings-segment" data-set-download-location="pick" data-setting-label="transferLocation">' + icon("transferFolder") + '</button>' +
            '</div></div>'),
        transferWidget("transferLimits",
          transferRateMarkup("transferUploadRate", "transferUploadLimit", "transferUploadInfo", "transferUploadSpeed") +
          transferRateMarkup("transferDownloadRate", "transferDownloadLimit", "transferDownloadInfo", "transferDownloadSpeed") +
          settingRow("transferConcurrentUploads", "transferConcurrentUploadsInfo",
            transferNumber("transferConcurrentUploads", "transferConcurrentUploads", 10, 1, { integer: true })) +
          settingRow("transferConcurrentDownloads", "transferConcurrentDownloadsInfo",
            transferNumber("transferConcurrentDownloads", "transferConcurrentDownloads", 10, 1, { integer: true })) +
          '<p class="ts-card-subtitle settings-transfer-support" data-transfer-support role="status" hidden></p>'),
      '</div>',
    '</section>',

    remoteAppsPageMarkup(),

    aboutPageMarkup(),
  ].join("");
}

export function setupSettings({ read, write, getIdentity, refreshIdentityStatus, setIdentityTarget,
  improveIdentity, cancelIdentityImprove,
  selectIdentity, addIdentity, renameIdentity, setIdentityNickname, makeIdentityDefault,
  deleteIdentity, importIdentity,
  loginAccount,
  chooseTransferDirectory, resetConfirmations,
  getNotificationSinkId = () => "", isWhisperAvailable, readWhisperLists, openWhisperLists, whisperUi,
  whisperListStore,
  commitWhisperListsMutation = null,
  getWhisperReceiveMode: getWhisperReceiveModeExternal,
  setWhisperReceiveMode: setWhisperReceiveModeExternal,
  getMissingHotkeyAccess = resolveMissingHotkeyAccess,
  setAudioPreviewActive = null,
  onUserThemeRegistryRefreshed = null,
  ignoredUsersAdapter = null,
  settingsInSidebar = null }) {
  const dialog = document.querySelector("#settings-dialog");
  dialog.tabIndex = -1;
  const settingsRoot = dialog.closest("#app");
  const mainScreen = document.querySelector("#main-screen");
  const connectScreen = document.querySelector("#connect-screen");
  const connectContent = connectScreen?.querySelector(".entry-main") || null;
  const settingsCategoriesRailHost = document.querySelector(
    "[data-settings-category-sidebar-host]",
  );
  const initialCategoriesInSidebar = settingsCategoriesInSidebar(
    window.innerWidth,
    settingsInSidebar,
  );
  const initialCloseVisible = settingsSidebarCloseVisible(initialCategoriesInSidebar);
  dialog.innerHTML = '<div class="settings-shell">' +
    '<aside class="tsv-settings-categories' +
      (initialCategoriesInSidebar ? "" : " not-in-sidebar") + ' settings-sidebar">' +
      '<div class="tsv-settings-title settings-sidebar-head">' +
        '<div class="settings-sidebar-heading">' + icon("settings", "settings-title-icon") +
          '<strong id="settings-title" data-copy="settings"></strong></div>' +
        '<div data-settings-sidebar-close' +
          (initialCloseVisible ? "" : " hidden") + ' style="display:' +
          (initialCloseVisible ? "flex" : "none") + '">' +
        '<button type="button" class="tsv-button settings-close" data-setting-label="close">' +
          icon("close") + '</button></div></div>' +
      '<nav class="tsv-list settings-nav" data-setting-label-aria="settingsNavigation">' + navMarkup() + '</nav>' +
      '<div class="settings-nav-scrollbar" data-settings-nav-scrollbar aria-hidden="true">' +
        '<i class="settings-nav-scrollbar-thumb" data-settings-nav-scrollbar-thumb></i></div>' +
    '</aside>' +
    '<main class="tsv-settings settings-main settings-content">' +
      pageMarkup() +
    '</main></div>' +
    '<div class="settings-language-restart-popup" data-language-restart-dialog hidden>' +
      '<div class="tsv-user-input-dialog tsv-list tsv-list-compact tsv-no-padding settings-language-restart-dialog">' +
        '<ul><li class="tsv-item tsv-item-active-secondary">' +
          '<button type="button" class="tsv-item-container tsv-action settings-language-restart-cancel" data-language-restart-cancel>' +
            '<span class="tsv-item-content"><svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true"><use href="/ts-icons.svg#item_close"></use></svg>' +
              '<span class="tsv-item-text tsv-flex-grow"><span class="tsv-text-truncate" data-language-restart-cancel-label></span></span>' +
            '</span>' +
          '</button><div class="tsv-item-highlight" aria-hidden="true"></div>' +
        '</li></ul>' +
        '<div class="tsv-user-input-dialog-title" data-language-restart-title></div>' +
        '<div class="tsv-user-input-dialog-subtitle"><pre data-language-restart-subtitle></pre></div>' +
        '<div class="tsv-user-input-dialog-action">' +
          '<button type="button" class="tsv-button tsv-button-filled-warning settings-language-restart-confirm" data-language-restart-confirm>' +
            '<span class="tsv-button-content" data-language-restart-confirm-label></span>' +
          '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  const settingsShell = dialog.querySelector(".settings-shell");
  renderAppearanceChatPreviews(dialog, normalizeLanguage(read().language));
  const accountSettings = setupAccountSettings({
    dialog,
    onLogin: loginAccount,
  });

  const controls = [...dialog.querySelectorAll("input[name], select[name]")];
  const transferPage = dialog.querySelector('[data-setting-page="files"]');
  const audioPage = dialog.querySelector('[data-setting-page="audio"]');
  const audioPttEditorRoot = audioPage.querySelector("[data-audio-ptt-editor-root]");
  let audioDevices = null;
  let pttHotkeyEditor = null;
  let pttHotkeyEditorLanguage = "";
  let audioTestState = "idle";
  let audioTestPcm = null;
  let audioTestTimer = null;
  let audioTestStartedAt = 0;
  let audioTestDuration = 0;
  let audioTestPlaybackStartedAt = 0;
  let audioTestPlaybackOffset = 0;
  let audioTestRequestId = 0;
  let audioTestLifecycle = 0;
  const audioTestPendingRequests = new Map();
  let audioTestStatus = "";
  let audioTestStatusIsError = false;
  let audioEchoCancellationUnavailable = false;
  let vadMeterListening = false;
  const lastLimits = { transferUploadRate: 10, transferDownloadRate: 10 };
  const transferNumberStates = new WeakMap();
  const pointerSteppedButtons = new WeakSet();
  let transferNumberRepeat = null;
  let currentPage = "account";
  let whisperLivePreviewEnabled = true;
  let lastTrigger = null;
  let settingsReturnState = null;
  let settingsAnimationTimer = 0;
  let identityPickerOpen = false;
  let identityPhoneticVisible = false;
  let identityEditorMode = "";
  let pendingIdentityDeleteUuid = "";
  let identityActionPending = false;
  let userThemeRegistry = normalizeUserThemeRegistry({});
  let userThemeLoading = false;
  let userThemeRequestId = 0;
  let userThemeSelectionRevision = 0;
  let userThemeSelectedExtension = "";
  let userThemeStatus = "";
  let userThemeStatusIsError = false;
  let aboutUpdateTimer = 0;
  let aboutCheckingForUpdates = false;
  let aboutNavigationStack = [];
  let aboutNavigationTrigger = null;
  let aboutNavigationGeneration = 0;
  let aboutLicenses = null;
  let aboutLicensesPromise = null;
  let aboutChangelog = null;
  let aboutChangelogPromise = null;
  let markdownHelpTrigger = null;
  let choosingTransferDirectory = false;
  let notificationContextTarget = null;
  let notificationContextTrigger = null;
  let notificationHideTarget = null;
  let notificationHideTrigger = null;
  let notificationFaderPointer = null;
  let languageRestartTrigger = null;
  let languageRestartPending = false;
  let locatingNativeLocale = "";
  const ignoredUsersModel = createIgnoredUsersModel(
    ignoredUsersAdapter || createLocalIgnoredUsersAdapter(),
    {
      translate(key) {
        const labels = labelsForLanguage(normalizedPreferences().language);
        if (key === IGNORED_USERS_TRANSLATION_KEYS.defaultChatServer) {
          return labels.ignoredUserDefaultServer || copy.en.ignoredUserDefaultServer;
        }
        return labels.unknownIgnoredUser || copy.en.unknownIgnoredUser;
      },
    },
  );
  let ignoredUsersSnapshot = ignoredUsersModel.snapshot();
  let ignoredUsersLoaded = false;
  let ignoredUsersRefreshPromise = null;
  const whisperReceiveModeStorage = (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  const settingsNav = dialog.querySelector(".settings-nav");
  const settingsNavScrollbar = dialog.querySelector("[data-settings-nav-scrollbar]");
  const settingsNavScrollbarThumb =
    dialog.querySelector("[data-settings-nav-scrollbar-thumb]");
  const settingsCategories = dialog.querySelector(".tsv-settings-categories");
  const settingsSidebarClose = dialog.querySelector("[data-settings-sidebar-close]");
  const languageRestartPopup = dialog.querySelector("[data-language-restart-dialog]");
  const languageRestartCancel = dialog.querySelector("[data-language-restart-cancel]");
  const languageRestartCancelLabel = dialog.querySelector("[data-language-restart-cancel-label]");
  const languageRestartTitle = dialog.querySelector("[data-language-restart-title]");
  const languageRestartSubtitle = dialog.querySelector("[data-language-restart-subtitle]");
  const languageRestartConfirm = dialog.querySelector("[data-language-restart-confirm]");
  const languageRestartConfirmLabel = dialog.querySelector("[data-language-restart-confirm-label]");
  const markdownHelpPage = dialog.querySelector('[data-setting-page="markdown-help"]');
  const markdownHelpContent = markdownHelpPage.querySelector("[data-markdown-help-content]");
  const trustedHostsPage = dialog.querySelector('[data-setting-page="trusted-hosts"]');
  let trustedHostsTrigger = null;
  let trustedHostConfirmTrigger = null;
  let pendingTrustedHost = "";
  let settingsNavThumbPointer = null;
  const transientOverrides = new Map();
  const remoteAppsPage = dialog.querySelector('[data-setting-page="remote-apps"]');
  const remoteAppsEnabled = remoteAppsPage.querySelector("[data-remote-apps-enabled]");
  const remoteAppsPort = remoteAppsPage.querySelector("[data-remote-apps-port]");
  const remoteAppsAllowLan = remoteAppsPage.querySelector("[data-remote-apps-allow-lan]");
  const remoteAppsError = remoteAppsPage.querySelector("[data-remote-apps-error]");
  const remoteAppsErrorCopy = remoteAppsPage.querySelector("[data-remote-apps-error-copy]");
  const remoteAppsPermissionsList =
    remoteAppsPage.querySelector("[data-remote-apps-permissions-list]");
  const remoteAppsPermissionsEmpty =
    remoteAppsPage.querySelector("[data-remote-apps-permissions-empty]");
  const remoteAppsInstalledList =
    remoteAppsPage.querySelector("[data-remote-apps-installed-list]");
  const remoteAppsInstalledEmpty =
    remoteAppsPage.querySelector("[data-remote-apps-installed-empty]");
  const remoteAppsStorage = (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  let remoteAppsState = readRemoteAppsSettings(remoteAppsStorage);
  let remoteAppsErrorKey = "";

  function remoteAppsImageSource(value) {
    const source = String(value || "").trim();
    if (/^(?:\/[^/]|https:\/\/|data:image\/(?:png|jpe?g|gif|webp);base64,)/i.test(source)) {
      return source;
    }
    return "";
  }

  function remoteAppsPermissionButton(item, action, labels) {
    const button = document.createElement("button");
    const allow = action === "allow";
    button.type = "button";
    button.className = "tsv-button settings-remote-apps-action " +
      (allow ? "is-allow" : "is-deny");
    button.dataset.remoteAppsPermissionAction = action;
    button.dataset.remoteAppsIdentifier = item.identifier;
    button.innerHTML = allow ? icons.notificationEnabled : icons.decline;
    const text = document.createElement("span");
    text.textContent = allow ? labels.remoteAppsAllow : labels.remoteAppsDeny;
    button.append(text);
    return button;
  }

  function remoteAppsInstalledActions(item, labels) {
    const accessory = document.createElement("div");
    accessory.className = "settings-remote-apps-row-actions";

    const toggle = document.createElement("div");
    toggle.className = "ts-toggle visible";
    const inner = document.createElement("div");
    inner.className = "ts-toggle-inner visible";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = item.allowed;
    input.dataset.remoteAppsAppToggle = item.identifier;
    input.setAttribute(
      "aria-label",
      (item.name || labels.remoteAppsUnknownApp) + " " + labels.remoteAppsEnabled,
    );
    inner.append(input);
    toggle.append(inner);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "tsv-button settings-remote-apps-remove";
    remove.dataset.remoteAppsRemove = item.identifier;
    remove.title = labels.remoteAppsRemove;
    remove.setAttribute("aria-label", labels.remoteAppsRemove);
    remove.innerHTML = icons.decline;

    accessory.append(toggle, remove);
    return accessory;
  }

  function remoteAppsRow(item, kind, labels) {
    const row = document.createElement("div");
    row.className = "ts-list-simple-cell tsv-item settings-remote-apps-row";
    row.setAttribute("role", "listitem");
    row.dataset.remoteAppsRow = kind;

    const content = document.createElement("div");
    content.className = "tsv-item-container settings-remote-apps-row-content";

    const imageSource = remoteAppsImageSource(item.image);
    const image = imageSource
      ? document.createElement("img")
      : document.createElement("span");
    image.className = "settings-remote-apps-row-icon " +
      (imageSource ? "" : "settings-remote-apps-row-icon-default");
    if (imageSource) {
      image.src = imageSource;
      image.alt = "";
      image.loading = "lazy";
    } else {
      image.innerHTML = icons.remote;
    }

    const copy = document.createElement("div");
    copy.className = "tsv-item-text tsv-flex-grow settings-remote-apps-row-copy";
    const name = document.createElement("strong");
    name.className = "settings-remote-apps-row-name";
    name.textContent = item.name || labels.remoteAppsUnknownApp;
    const description = document.createElement("span");
    description.className = "ts-card-subtitle settings-remote-apps-row-description";
    description.textContent = item.description || "";
    description.hidden = !description.textContent;
    copy.append(name, description);
    content.append(image, copy);

    const accessory = document.createElement("div");
    accessory.className = "tsv-item-accessory settings-remote-apps-row-accessory";
    if (kind === "permission") {
      accessory.append(
        remoteAppsPermissionButton(item, "deny", labels),
        remoteAppsPermissionButton(item, "allow", labels),
      );
    } else {
      accessory.append(remoteAppsInstalledActions(item, labels));
    }
    row.append(content, accessory);
    return row;
  }

  function renderRemoteAppsList(list, empty, items, kind, labels) {
    const rows = items.map(item => remoteAppsRow(item, kind, labels));
    list.replaceChildren(...rows);
    list.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
  }

  function updateRemoteAppsError(labels) {
    const message = remoteAppsErrorKey
      ? labels[remoteAppsErrorKey] || ""
      : remoteAppsState.failedToStart
        ? labels.remoteAppsStartError
        : "";
    remoteAppsError.hidden = !message;
    remoteAppsErrorCopy.textContent = message;
    remoteAppsPort.toggleAttribute("aria-invalid", remoteAppsErrorKey === "remoteAppsInvalidPort");
  }

  function setRemoteAppsError(labels, key = "") {
    remoteAppsErrorKey = key;
    updateRemoteAppsError(labels);
  }

  function syncRemoteAppsSettings(labels) {
    remoteAppsEnabled.checked = remoteAppsState.enabled;
    remoteAppsAllowLan.checked = remoteAppsState.allowLanAccess;
    if (document.activeElement !== remoteAppsPort ||
        remoteAppsPortIsValid(remoteAppsPort.value)) {
      remoteAppsPort.value = String(remoteAppsState.port);
    }
    remoteAppsPort.min = String(REMOTE_APPS_PORT.minimum);
    remoteAppsPort.max = String(REMOTE_APPS_PORT.maximum);
    updateRemoteAppsError(labels);
    renderRemoteAppsList(
      remoteAppsPermissionsList,
      remoteAppsPermissionsEmpty,
      remoteAppsState.authRequests,
      "permission",
      labels,
    );
    renderRemoteAppsList(
      remoteAppsInstalledList,
      remoteAppsInstalledEmpty,
      remoteAppsState.apps,
      "installed",
      labels,
    );
  }

  function commitRemoteAppsSettings(values) {
    const normalized = normalizeRemoteAppsSettings({
      ...remoteAppsState,
      ...values,
    });
    if ("enabled" in values || "port" in values) normalized.failedToStart = false;
    remoteAppsState = normalized;
    remoteAppsErrorKey = writeRemoteAppsSettings(normalized, remoteAppsStorage)
      ? ""
      : "remoteAppsStorageError";
    sync();
  }

  function resolveRemoteAppsPermission(identifier, allowed) {
    const request = remoteAppsState.authRequests.find(
      item => item.identifier === identifier,
    );
    if (!request) return;
    const apps = remoteAppsState.apps.filter(item => item.identifier !== identifier);
    if (allowed) apps.push({ ...request, allowed: true });
    commitRemoteAppsSettings({
      authRequests: remoteAppsState.authRequests.filter(
        item => item.identifier !== identifier,
      ),
      apps,
    });
  }

  function handleRemoteAppsStorage(event) {
    if (event.key !== REMOTE_APPS_SETTINGS_STORAGE_KEY && event.key !== null) return;
    remoteAppsState = readRemoteAppsSettings(remoteAppsStorage);
    remoteAppsErrorKey = "";
    sync();
  }

  function syncSettingsCategoriesSidebarMode() {
    const inSidebar = settingsCategoriesInSidebar(
      window.innerWidth,
      settingsInSidebar,
    );
    const viewSizeCategory = settingsViewSizeCategory(
      dialog.clientWidth || window.innerWidth,
    );
    dialog.classList.remove(
      ...SETTINGS_VIEW_SIZE_CATEGORIES.map(category => category.className),
    );
    dialog.classList.add(viewSizeCategory);
    dialog.dataset.settingsViewSizeCategory = viewSizeCategory;
    const closeVisible = settingsSidebarCloseVisible(inSidebar);
    settingsCategories?.classList.toggle("not-in-sidebar", !inSidebar);
    const railHostActive = !dialog.hidden
      && dialog.dataset.settingsSurface === "connected"
      && inSidebar
      && window.innerWidth >= 769;
    if (settingsCategories && settingsCategoriesRailHost && settingsShell) {
      const settingsMain = settingsShell.querySelector(".settings-main");
      if (railHostActive) {
        if (settingsCategories.parentElement !== settingsCategoriesRailHost) {
          settingsCategoriesRailHost.append(settingsCategories);
        }
        settingsCategoriesRailHost.hidden = false;
        settingsCategoriesRailHost.dataset.settingsPhase =
          dialog.dataset.settingsPhase || "";
      } else {
        if (settingsCategories.parentElement !== settingsShell) {
          settingsShell.insertBefore(settingsCategories, settingsMain);
        }
        settingsCategoriesRailHost.hidden = true;
        delete settingsCategoriesRailHost.dataset.settingsPhase;
      }
    }
    if (!settingsSidebarClose) return;
    settingsSidebarClose.hidden = !closeVisible;
    settingsSidebarClose.style.display = closeVisible ? "flex" : "none";
  }
  syncSettingsCategoriesSidebarMode();

  const videoSettings = setupVideoSettings({
    root: dialog.querySelector('[data-setting-page="video"]'),
    settingKeys: {
      openH264: SETTING_KEYS.videoOpenH264,
      hardware: SETTING_KEYS.videoHardwareAcceleration,
    },
    readSetting: key => normalizedPreferences()[key],
    writeSetting: (key, value) => write(key, value),
    notifyChange: (key, value, previousValue) => {
      window.dispatchEvent(new CustomEvent(SETTINGS_CHANGE_EVENT, {
        detail: { key, value, previousValue, source: "settings" },
      }));
    },
    getLanguage: () => normalizedPreferences().language,
  });
  const keybindSettings = setupKeybindSettings({
    root: dialog.querySelector('[data-setting-page="shortcuts"]'),
    getLanguage: () => normalizedPreferences().language,
  });

  function teardownPttHotkeyEditor() {
    pttHotkeyEditor?.destroy();
    pttHotkeyEditor = null;
    pttHotkeyEditorLanguage = "";
  }

  function ensurePttHotkeyEditor() {
    if (!audioPttEditorRoot) return;
    const language = translationLanguage(normalizedPreferences().language);
    if (pttHotkeyEditor && pttHotkeyEditorLanguage !== language) {
      teardownPttHotkeyEditor();
      audioPttEditorRoot.replaceChildren();
    }
    if (!pttHotkeyEditor) {
      pttHotkeyEditor = setupPttHotkeyEditor({
        root: audioPttEditorRoot,
        getLanguage: () => language,
        documentRef: document,
        onChange: () => keybindSettings.sync(),
      });
      pttHotkeyEditorLanguage = language;
    }
  }

  function normalizeBoolean(value, fallback) {
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
    return fallback;
  }

  function normalizeNotificationMode(value, fallback = "1") {
    const aliases = { disabled: "0", enabled: "1", important: "2" };
    const normalized = aliases[value] ?? String(value ?? "");
    return ["0", "1", "2"].includes(normalized) ? normalized : fallback;
  }

  function normalizeNotificationDevice(value) {
    return normalizeNotificationDevicePreference(value);
  }

  function normalizeRange(value, min, max, fallback) {
    if (value === "" || value == null) return fallback;
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
  }

  function normalizePlaybackDevice(value) {
    if (value === "" || value === "browser_default") {
      return SETTINGS_DEFAULTS[SETTING_KEYS.playbackDevice];
    }
    return typeof value === "string" && value.length > 0
      ? value
      : SETTINGS_DEFAULTS[SETTING_KEYS.playbackDevice];
  }

  function normalizeCaptureDevice(value) {
    if (value === "" || value === "browser_default") {
      return SETTINGS_DEFAULTS[SETTING_KEYS.captureDevice];
    }
    return typeof value === "string" && value.length > 0
      ? value
      : SETTINGS_DEFAULTS[SETTING_KEYS.captureDevice];
  }

  function readPersistedAudioSettings() {
    try {
      const model = AudioSettingsModel.fromStorage(
        localStorage.getItem(AUDIO_SETTINGS_STORAGE_KEY),
      );
      return model.toSettingValues();
    } catch (_) {
      return {};
    }
  }

  function storedSetting(source, key) {
    return source[key] ?? source[LEGACY_SETTING_KEYS[key]];
  }

  function persistAudioSetting(name, value) {
    if (!PERSISTED_AUDIO_SETTING_KEYS.has(name)) return;
    try {
      const model = AudioSettingsModel.fromStorage(
        localStorage.getItem(AUDIO_SETTINGS_STORAGE_KEY),
      );
      if (!model.setSettingValue(name, value)) return;
      localStorage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(model.snapshot()));
      transientOverrides.delete(name);
    } catch (error) {
      console.error("Unable to persist audio setting:", name, error);
    }
  }

  function formatRangeValue(control) {
    const unit = control.parentElement?.dataset.rangeUnit || "";
    const value = String(control.value);
    return unit === "%" || unit === "dB" ? value + unit : value + (unit ? " " + unit : "");
  }

  function notificationDbToUi(db) {
    let offset;
    if (db >= 10) offset = 0;
    else if (db > -10) offset = -2.4 * (db - 10);
    else if (db > -40) offset = 48 - 1.2 * (db + 10);
    else if (db > -60) offset = 84 - 0.6 * (db + 40);
    else if (db > -200) offset = 96 - (db + 60) / 35;
    else offset = 100;
    return Math.max(0, Math.min(100, 100 - offset));
  }

  function notificationUiToDb(position) {
    const offset = 100 - Math.max(0, Math.min(100, position));
    let db;
    if (offset <= 0) db = 10;
    else if (offset < 48) db = 10 - (5 / 12) * offset;
    else if (offset < 84) db = -10 - (10 / 12) * (offset - 48);
    else if (offset < 96) db = -40 - (20 / 12) * (offset - 84);
    else if (offset < 100) db = -60 - 35 * (offset - 96);
    else db = -200;
    return Math.round(db * 2) / 2;
  }

  function notificationFaderDbAt(control, clientX) {
    const track = control.parentElement;
    if (!track) return Number(control.value);
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return Number(control.value);
    const position = ((clientX - rect.left) / rect.width) * 100;
    const step = Number(control.step) || 0.5;
    const minimum = Number(control.min);
    const maximum = Number(control.max);
    const db = Math.round(notificationUiToDb(position) / step) * step;
    return Math.max(minimum, Math.min(maximum, db));
  }

  function updateRangeOutput(control) {
    const output = control.nextElementSibling;
    if (control.classList.contains("ts-vad-bar-overlay")) return;
    const rangeOutput = output?.matches?.("output")
      ? output
      : control.parentElement?.querySelector("output");
    if (!rangeOutput) return;
    const labels = labelsForLanguage(normalizedPreferences().language);
    const denoiseLabelKeys = [
      "denoiseLevelLow",
      "denoiseLevelModerate",
      "denoiseLevelHigh",
      "denoiseLevelVeryHigh",
    ];
    const value = control.name === SETTING_KEYS.denoiserLevel
      ? labels[denoiseLabelKeys[Number(control.value)] || denoiseLabelKeys[0]]
      : formatRangeValue(control);
    rangeOutput.value = value;
    control.setAttribute("aria-valuetext", value);
    const minimum = Number(control.min);
    const maximum = Number(control.max);
    const current = Number(control.value);
    const span = maximum - minimum;
    const percent = control.parentElement?.dataset.rangeTaper === "db"
      ? notificationDbToUi(current)
      : span > 0 ? Math.max(0, Math.min(100, ((current - minimum) / span) * 100)) : 0;
    const visualPercent = control.parentElement?.dataset.rangeTaper === "db"
      ? Math.round(percent)
      : percent;
    control.parentElement?.style.setProperty("--settings-range-position", `${visualPercent}%`);
    control.setAttribute("aria-valuenow", String(current));
    const segmentValues = control.parentElement?.querySelectorAll(".ts-slider-segment-value");
    if (segmentValues?.length) {
      const activeCount = Math.min(
        segmentValues.length,
        Math.ceil((percent / 100) * segmentValues.length),
      );
      segmentValues.forEach((segment, index) => {
        const active = index < activeCount;
        segment.classList.toggle("is-active", active);
        segment.classList.toggle("ts-slider-segment-value-on", active);
        segment.classList.toggle("ts-slider-segment-value-off", !active);
      });
    }
  }

  function transferNumberState(input) {
    let state = transferNumberStates.get(input);
    if (!state) {
      state = {
        dirty: false,
        invalid: false,
        focusStart: input.value,
        draft: input.value,
      };
      transferNumberStates.set(input, state);
    }
    return state;
  }

  function setTransferNumberDraft(input, draft, state = transferNumberState(input)) {
    state.draft = draft;
    input.value = draft;
    input.style.width = transferNumberDraftWidth(draft);
    input.style.setProperty("--tsv-number-characters", String(("00" + draft).length));
  }

  function transferNumberStepDecimals(step) {
    const text = String(step);
    const decimal = text.indexOf(".");
    return decimal < 0 ? 0 : Math.min(6, text.length - decimal - 1);
  }

  function roundTransferNumber(value, step) {
    const decimals = transferNumberStepDecimals(step);
    const rounded = Math.round((value + Number.EPSILON) / step) * step;
    return Number(rounded.toFixed(decimals));
  }

  function formatTransferNumber(value, step) {
    if (!Number.isFinite(value)) return "";
    return String(Number(value.toFixed(transferNumberStepDecimals(step))));
  }

  function parseTransferNumberDraft(input) {
    const raw = input.value;
    const compact = raw.trim().replace(",", ".");
    const minimum = Number(input.min);
    const maximum = Number(input.max);
    const step = Number(input.step);
    const numericText = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(compact);
    const value = numericText ? Number(compact) : Number.NaN;
    const integer = input.dataset.integer === "true";
    const inRange = Number.isFinite(value) && value >= minimum && value <= maximum;
    const stepMatches = inRange &&
      Math.abs(value / step - Math.round(value / step)) < 1e-9;
    return {
      raw,
      value,
      minimum,
      maximum,
      step,
      integer,
      numeric: numericText && Number.isFinite(value),
      inRange,
      stepMatches,
      valid: inRange && stepMatches && (!integer || Number.isInteger(value)),
    };
  }

  function renderTransferNumberDraft(input, info = parseTransferNumberDraft(input)) {
    const state = transferNumberState(input);
    const invalid = state.dirty && !info.valid;
    state.invalid = invalid;
    input.classList.toggle("tsv-invalid", invalid);
    input.setAttribute("aria-invalid", String(invalid));
    setTransferNumberDraft(input, info.raw || "", state);
    if (info.valid) input.setAttribute("aria-valuenow", formatTransferNumber(info.value, info.step));
  }

  function updateTransferNumberButtons(input) {
    const picker = input.closest("[data-ts-number-picker]");
    if (!picker) return;
    const info = parseTransferNumberDraft(input);
    const fallback = Number(normalizedPreferences()[input.name]);
    const current = info.valid ? info.value : fallback;
    for (const button of picker.querySelectorAll("[data-transfer-step]")) {
      const decrease = Number(button.dataset.transferStep) < 0;
      const disabled = input.disabled || !Number.isFinite(current) ||
        (decrease ? current <= info.minimum : current >= info.maximum);
      button.disabled = disabled;
      button.classList.toggle("disabled", disabled);
    }
  }

  function updateTransferNumberDraft(input, { live = true } = {}) {
    const state = transferNumberState(input);
    if (!transferNumberAllowsDraft(input, input.value)) {
      setTransferNumberDraft(input, state.draft, state);
      return parseTransferNumberDraft(input);
    }
    state.dirty = true;
    const info = parseTransferNumberDraft(input);
    renderTransferNumberDraft(input, info);
    updateTransferNumberButtons(input);
    if (live && !state.invalid && input.dataset.lazy !== "true") {
      const previousValue = normalizedPreferences()[input.name];
      setTransfer(input.name, info.value);
      const normalized = normalizedPreferences()[input.name];
      if (normalized !== previousValue) input.setAttribute(
        "aria-valuenow", formatTransferNumber(normalized, info.step));
    }
    return info;
  }

  function clampTransferNumberInput(input, info) {
    const candidate = Number.isFinite(info.value)
      ? info.value
      : Number(normalizedPreferences()[input.name]);
    const rounded = roundTransferNumber(
      Number.isFinite(candidate) ? candidate : info.minimum,
      info.step,
    );
    return Math.max(info.minimum, Math.min(info.maximum, rounded));
  }

  function animateTransferNumberClamp(input) {
    input.classList.remove("tsv-clamped");
    void input.offsetWidth;
    input.classList.add("tsv-clamped");
    input.addEventListener("animationend", () => {
      input.classList.remove("tsv-clamped");
    }, { once: true });
  }

  function commitTransferNumber(input) {
    if (!input) return false;
    const state = transferNumberState(input);
    if (!state.dirty) return false;
    const info = parseTransferNumberDraft(input);
    if (!info.numeric) {
      input.value = formatTransferNumber(
        Number(normalizedPreferences()[input.name]), info.step);
      state.dirty = false;
      state.focusStart = input.value;
      renderTransferNumberDraft(input, parseTransferNumberDraft(input));
      updateTransferNumberButtons(input);
      return false;
    }
    const value = clampTransferNumberInput(input, info);
    const clamped = !info.valid || value !== info.value;
    state.dirty = false;
    state.invalid = false;
    input.classList.remove("tsv-invalid");
    input.setAttribute("aria-invalid", "false");
    setTransfer(input.name, value);
    setTransferNumberDraft(input, formatTransferNumber(value, info.step), state);
    state.focusStart = input.value;
    input.setAttribute("aria-valuenow", input.value);
    updateTransferNumberButtons(input);
    if (clamped) animateTransferNumberClamp(input);
    return true;
  }

  function nudgeTransferNumber(input, direction) {
    const info = parseTransferNumberDraft(input);
    const state = transferNumberState(input);
    state.dirty = true;
    const persisted = Number(normalizedPreferences()[input.name]);
    const current = info.numeric ? info.value : (Number.isFinite(persisted) ? persisted : info.minimum);
    const value = Math.max(
      info.minimum,
      Math.min(info.maximum, roundTransferNumber(current + info.step * direction, info.step)),
    );
    input.value = formatTransferNumber(value, info.step);
    const nextInfo = parseTransferNumberDraft(input);
    renderTransferNumberDraft(input, nextInfo);
    updateTransferNumberButtons(input);
    if (input.dataset.lazy !== "true") setTransfer(input.name, value);
    return value;
  }

  function stopTransferNumberRepeat(button = null) {
    if (!transferNumberRepeat || (button && transferNumberRepeat.button !== button)) return;
    clearTimeout(transferNumberRepeat.timer);
    transferNumberRepeat = null;
  }

  function transferNumberAtBoundary(button) {
    const input = button.closest("[data-ts-number-picker]")?.querySelector("input");
    if (!input || input.disabled || button.disabled) return true;
    const info = parseTransferNumberDraft(input);
    const value = info.numeric ? info.value : Number(normalizedPreferences()[input.name]);
    if (!Number.isFinite(value)) return true;
    return Number(button.dataset.transferStep) < 0
      ? value <= info.minimum
      : value >= info.maximum;
  }

  function applyTransferButtonStep(button, commit = true) {
    if (!button || button.disabled || transferNumberAtBoundary(button)) {
      stopTransferNumberRepeat(button);
      return false;
    }
    const input = button.closest("[data-ts-number-picker]")?.querySelector("input");
    const direction = Number(button.dataset.transferStep);
    if (!input || !Number.isFinite(direction)) return false;
    nudgeTransferNumber(input, direction);
    if (commit) commitTransferNumber(input);
    updateTransferNumberButtons(input);
    if (transferNumberAtBoundary(button)) stopTransferNumberRepeat(button);
    return true;
  }

  function scheduleTransferNumberRepeat(delay) {
    if (!transferNumberRepeat) return;
    const repeat = transferNumberRepeat;
    repeat.timer = setTimeout(() => {
      if (transferNumberRepeat !== repeat) return;
      if (!applyTransferButtonStep(repeat.button)) return;
      repeat.steps += 1;
      const progress = Math.min(1, repeat.steps / 30);
      const interval = 200 - 160 * Math.sin(progress * Math.PI / 2);
      scheduleTransferNumberRepeat(interval);
    }, delay);
  }

  function startTransferNumberRepeat(button, event) {
    if (event.button !== 0 || button.disabled) return;
    event.preventDefault();
    button.focus({ preventScroll: true });
    pointerSteppedButtons.add(button);
    stopTransferNumberRepeat();
    transferNumberRepeat = { button, pointerId: event.pointerId, steps: 0, timer: 0 };
    if (!applyTransferButtonStep(button)) return;
    scheduleTransferNumberRepeat(500);
  }

  function normalizedPreferences() {
    const source = read() || {};
    const persistedAudio = readPersistedAudioSettings();
    const nativeOverrides = nativeNotificationStorageOverrides();
    const genericOverrides = Object.fromEntries(
      [...transientOverrides].filter(([key]) => !Object.hasOwn(TRANSFER_DEFAULTS, key)));
    const merged = { ...source, ...persistedAudio, ...nativeOverrides, ...genericOverrides };
    const hasNativeHideWindowFlags =
      Object.hasOwn(source, SETTING_KEYS.osMinimizeToTray) ||
      Object.hasOwn(source, SETTING_KEYS.osIgnoreExitRequest);
    const nativeHideWindowValue =
      (normalizeBoolean(merged[SETTING_KEYS.osMinimizeToTray], false) ? 1 : 0) |
      (normalizeBoolean(merged[SETTING_KEYS.osIgnoreExitRequest], false) ? 2 : 0);
    const hideWindowMode = hasNativeHideWindowFlags
      ? hideWindowModeFromPreferenceValue(nativeHideWindowValue)
      : normalizeHideWindowMode(merged[SETTING_KEYS.osHideWindow]);
    const hideWindowPreferences = hideWindowPreferencesFromMode(hideWindowMode);
    const transfers = normalizeTransferPreferences(source);
    const appearanceSettings = migrateAppearanceSettings({
      ...merged,
      theme: source.theme,
      displaySize: merged.displaySize,
    });
    const appearanceValues = {
      [SETTING_KEYS.clientsBeforeChannels]: appearanceSettings.clientsBeforeChannels,
      [SETTING_KEYS.showUserBadges]: appearanceSettings.showUserBadges,
      [SETTING_KEYS.showCountryFlags]: appearanceSettings.showCountryFlags,
      [SETTING_KEYS.highlightContacts]: appearanceSettings.highlightContacts,
      [SETTING_KEYS.showChannelBanners]: appearanceSettings.showChannelBanners,
      [SETTING_KEYS.channelBackground]: appearanceSettings.channelBackground,
      [SETTING_KEYS.showCommanderAsLamp]: appearanceSettings.showCommanderAsLamp,
    };
    const appearance = Object.fromEntries([
      SETTING_KEYS.clientsBeforeChannels,
      SETTING_KEYS.showUserBadges,
      SETTING_KEYS.showCountryFlags,
      SETTING_KEYS.highlightContacts,
      SETTING_KEYS.showChannelBanners,
      SETTING_KEYS.channelBackground,
      SETTING_KEYS.showCommanderAsLamp,
    ].map(key => [key, appearanceValues[key] ?? SETTINGS_DEFAULTS[key]]));
    return {
      ...merged,
      ...Object.fromEntries(Object.entries(NOTIFICATION_DEFAULTS).map(([key, fallback]) => [
        key, key.includes(".group.") ? normalizeBoolean(merged[key], fallback) : normalizeNotificationMode(merged[key], fallback),
      ])),
      ...Object.fromEntries(Object.entries(NOTIFICATION_ADVANCED_DEFAULTS).map(([key, fallback]) => [
        key, normalizeNotificationMode(merged[key], fallback),
      ])),
      ...Object.fromEntries(Object.entries(NOTIFICATION_MESSAGE_DEFAULTS).map(([key, fallback]) => [
        key, normalizeNotificationMode(merged[key], fallback),
      ])),
      ...transfers,
      ...appearance,
      language: appearanceSettings.language,
      displaySize: appearanceSettings.displaySize,
      sidebarIconViewMode: appearanceSettings.sidebarIconViewMode,
      treeStyle: appearanceSettings.treeStyle,
      chatStyle: appearanceSettings.chatStyle,
      chatToolbarVisibility: appearanceSettings.chatToolbarVisibility,
      chatMermaidAutoload: appearanceSettings.chatMermaidAutoload,
      chatShowSystemMessages: appearanceSettings.chatShowSystemMessages,
      [SETTING_KEYS.chatContactAlphabetical]: appearanceSettings.chatContactAlphabetical,
      [SETTING_KEYS.chatShowOfflineContacts]: appearanceSettings.chatShowOfflineContacts,
      [SETTING_KEYS.chatGroupOfflineContacts]: appearanceSettings.chatGroupOfflineContacts,
      userStyleEnabled: appearanceSettings.userStyleEnabled,
      userStyleId: appearanceSettings.userStyleId,
      transferUploadRateEnabled: transfers.transferUploadRate > 0,
      transferDownloadRateEnabled: transfers.transferDownloadRate > 0,
      [SETTING_KEYS.chatUse24Hour]: normalizeBoolean(
        merged[SETTING_KEYS.chatUse24Hour], SETTINGS_DEFAULTS[SETTING_KEYS.chatUse24Hour]),
      [SETTING_KEYS.chatShowModeration]: normalizeBoolean(
        merged[SETTING_KEYS.chatShowModeration], SETTINGS_DEFAULTS[SETTING_KEYS.chatShowModeration]),
      [SETTING_KEYS.notificationPokeSound]: normalizeBoolean(
        merged[SETTING_KEYS.notificationPokeSound], SETTINGS_DEFAULTS[SETTING_KEYS.notificationPokeSound]),
      [SETTING_KEYS.notificationChannelSwitchSound]: normalizeBoolean(
        merged[SETTING_KEYS.notificationChannelSwitchSound], SETTINGS_DEFAULTS[SETTING_KEYS.notificationChannelSwitchSound]),
      [SETTING_KEYS.notificationEventFeed]: normalizeBoolean(
        merged[SETTING_KEYS.notificationEventFeed], SETTINGS_DEFAULTS[SETTING_KEYS.notificationEventFeed]),
      [SETTING_KEYS.captureDevice]: normalizeCaptureDevice(merged[SETTING_KEYS.captureDevice]),
      [SETTING_KEYS.playbackDevice]: normalizePlaybackDevice(merged[SETTING_KEYS.playbackDevice]),
      [SETTING_KEYS.pushToTalk]: normalizeBoolean(
        merged[SETTING_KEYS.pushToTalk], SETTINGS_DEFAULTS[SETTING_KEYS.pushToTalk]),
      [SETTING_KEYS.pttReleaseDelay]: SETTING_VALUES.pttReleaseDelays.includes(
        String(merged[SETTING_KEYS.pttReleaseDelay]))
        ? Number(merged[SETTING_KEYS.pttReleaseDelay])
        : SETTINGS_DEFAULTS[SETTING_KEYS.pttReleaseDelay],
      [SETTING_KEYS.vadEnabled]: normalizeBoolean(
        merged[SETTING_KEYS.vadEnabled], SETTINGS_DEFAULTS[SETTING_KEYS.vadEnabled]),
      [SETTING_KEYS.vadMode]: SETTING_VALUES.vadModes.includes(merged[SETTING_KEYS.vadMode])
        ? merged[SETTING_KEYS.vadMode]
        : SETTINGS_DEFAULTS[SETTING_KEYS.vadMode],
      [SETTING_KEYS.vadLevel]: normalizeRange(
        merged[SETTING_KEYS.vadLevel], -50, 50, SETTINGS_DEFAULTS[SETTING_KEYS.vadLevel]),
      [SETTING_KEYS.automaticMicEnable]: normalizeBoolean(
        merged[SETTING_KEYS.automaticMicEnable], SETTINGS_DEFAULTS[SETTING_KEYS.automaticMicEnable]),
      [SETTING_KEYS.reactivatePreviousTarget]: normalizeBoolean(
        merged[SETTING_KEYS.reactivatePreviousTarget], SETTINGS_DEFAULTS[SETTING_KEYS.reactivatePreviousTarget]),
      [SETTING_KEYS.automaticGainControl]: normalizeBoolean(
        merged[SETTING_KEYS.automaticGainControl], SETTINGS_DEFAULTS[SETTING_KEYS.automaticGainControl]),
      [SETTING_KEYS.denoise]: normalizeBoolean(
        merged[SETTING_KEYS.denoise], SETTINGS_DEFAULTS[SETTING_KEYS.denoise]),
      [SETTING_KEYS.denoiserLevel]: normalizeRange(
        merged[SETTING_KEYS.denoiserLevel], 0, 3, SETTINGS_DEFAULTS[SETTING_KEYS.denoiserLevel]),
      [SETTING_KEYS.typingSuppression]: normalizeBoolean(
        merged[SETTING_KEYS.typingSuppression], SETTINGS_DEFAULTS[SETTING_KEYS.typingSuppression]),
      [SETTING_KEYS.echoCancellation]: normalizeBoolean(
        merged[SETTING_KEYS.echoCancellation], SETTINGS_DEFAULTS[SETTING_KEYS.echoCancellation]),
      [SETTING_KEYS.echoReductionLevel]: normalizeRange(
        merged[SETTING_KEYS.echoReductionLevel], -40, 0, SETTINGS_DEFAULTS[SETTING_KEYS.echoReductionLevel]),
      [SETTING_KEYS.comfortNoise]: normalizeBoolean(
        merged[SETTING_KEYS.comfortNoise], SETTINGS_DEFAULTS[SETTING_KEYS.comfortNoise]),
      [SETTING_KEYS.comfortNoiseLevel]: normalizeRange(
        merged[SETTING_KEYS.comfortNoiseLevel], -97, -23, SETTINGS_DEFAULTS[SETTING_KEYS.comfortNoiseLevel]),
      [SETTING_KEYS.opusFecSend]: normalizeBoolean(
        merged[SETTING_KEYS.opusFecSend], SETTINGS_DEFAULTS[SETTING_KEYS.opusFecSend]),
      [SETTING_KEYS.opusFecRecovery]: normalizeBoolean(
        merged[SETTING_KEYS.opusFecRecovery], SETTINGS_DEFAULTS[SETTING_KEYS.opusFecRecovery]),
      [SETTING_KEYS.opusDeepPlc]: normalizeBoolean(
        merged[SETTING_KEYS.opusDeepPlc], SETTINGS_DEFAULTS[SETTING_KEYS.opusDeepPlc]),
      [SETTING_KEYS.adaptiveJitterDepth]: normalizeBoolean(
        merged[SETTING_KEYS.adaptiveJitterDepth], SETTINGS_DEFAULTS[SETTING_KEYS.adaptiveJitterDepth]),
      [SETTING_KEYS.notificationDevice]: normalizeNotificationDevice(merged[SETTING_KEYS.notificationDevice]),
      [SETTING_KEYS.notificationVolume]: normalizeRange(
        merged[SETTING_KEYS.notificationVolume], -97, 0, SETTINGS_DEFAULTS[SETTING_KEYS.notificationVolume]),
      [SETTING_KEYS.osAutoStart]: normalizeBoolean(
        merged[SETTING_KEYS.osAutoStart], SETTINGS_DEFAULTS[SETTING_KEYS.osAutoStart]),
      [SETTING_KEYS.osHideWindow]: hideWindowMode,
      [SETTING_KEYS.osMinimizeToTray]: hideWindowPreferences.minimizeToTray,
      [SETTING_KEYS.osIgnoreExitRequest]: hideWindowPreferences.ignoreExitRequest,
      [SETTING_KEYS.osFlashOnPoke]: normalizeBoolean(
        merged[SETTING_KEYS.osFlashOnPoke], SETTINGS_DEFAULTS[SETTING_KEYS.osFlashOnPoke]),
      [SETTING_KEYS.osFlashOnMessage]: normalizeBoolean(
        merged[SETTING_KEYS.osFlashOnMessage], SETTINGS_DEFAULTS[SETTING_KEYS.osFlashOnMessage]),
      [SETTING_KEYS.osMuteOnLock]: normalizeBoolean(
        merged[SETTING_KEYS.osMuteOnLock], SETTINGS_DEFAULTS[SETTING_KEYS.osMuteOnLock]),
      [SETTING_KEYS.videoOpenH264]: normalizeBoolean(
        merged[SETTING_KEYS.videoOpenH264], SETTINGS_DEFAULTS[SETTING_KEYS.videoOpenH264]),
      [SETTING_KEYS.videoHardwareAcceleration]: normalizeBoolean(
        merged[SETTING_KEYS.videoHardwareAcceleration], SETTINGS_DEFAULTS[SETTING_KEYS.videoHardwareAcceleration]),
      [SETTING_KEYS.chatToolbarVisibility]: appearanceSettings.chatToolbarVisibility,
      [SETTING_KEYS.chatContactAlphabetical]: appearanceSettings.chatContactAlphabetical,
      [SETTING_KEYS.chatShowOfflineContacts]: appearanceSettings.chatShowOfflineContacts,
      [SETTING_KEYS.chatGroupOfflineContacts]: appearanceSettings.chatGroupOfflineContacts,
      [SETTING_KEYS.chatRichText]: normalizeBoolean(
        merged[SETTING_KEYS.chatRichText], SETTINGS_DEFAULTS[SETTING_KEYS.chatRichText]),
      [SETTING_KEYS.chatMermaidAutoload]: appearanceSettings.chatMermaidAutoload,
      [SETTING_KEYS.chatAutoOpenIncoming]: normalizeBoolean(
        storedSetting(merged, SETTING_KEYS.chatAutoOpenIncoming), SETTINGS_DEFAULTS[SETTING_KEYS.chatAutoOpenIncoming]),
      [SETTING_KEYS.chatAutoAcceptDirect]: normalizeBoolean(
        storedSetting(merged, SETTING_KEYS.chatAutoAcceptDirect), SETTINGS_DEFAULTS[SETTING_KEYS.chatAutoAcceptDirect]),
      [SETTING_KEYS.chatUseHistory]: normalizeBoolean(
        storedSetting(merged, SETTING_KEYS.chatUseHistory), SETTINGS_DEFAULTS[SETTING_KEYS.chatUseHistory]),
      [SETTING_KEYS.chatAutoDownloadImages]: normalizeBoolean(
        storedSetting(merged, SETTING_KEYS.chatAutoDownloadImages), SETTINGS_DEFAULTS[SETTING_KEYS.chatAutoDownloadImages]),
    };
  }

  function managedValues(prefs = normalizedPreferences()) {
    return Object.fromEntries(Object.values(SETTING_KEYS).map(key => [key, prefs[key]]));
  }

  function settingsScrollerForPage(pageNode) {
    return pageNode?.querySelector(":scope > .tsv-body") ||
      dialog.querySelector(".settings-content");
  }

  function selectPage(page, { refreshProcessingStatus = true } = {}) {
    const availablePage = settingsPageAvailable(page) ? page : "account";
    const pageNode = availablePage === "markdown-help"
      ? markdownHelpPage
      : (dialog.querySelector('[data-setting-page="' + availablePage + '"]') ||
        dialog.querySelector('[data-setting-page="appearance"]'));
    const pageId = pageNode.dataset.settingPage;
    const changed = pageId !== currentPage;
    if (changed && currentPage === "account") accountSettings.reset();
    if (changed && currentPage === "video") videoSettings.resetToBase();
    if (changed && currentPage === "shortcuts") keybindSettings.finishRecording();
    if (changed && currentPage === "audio") {
      stopAudioTest();
      detachVadMeterListener();
      teardownPttHotkeyEditor();
    }
    if (changed) stopTransferNumberRepeat();
    if (changed && currentPage === "whispers") {
      closeWhisperListMenu();
      closeWhisperListInlineEditor();
      closeWhisperDeleteConfirm({ restoreFocus: false });
      whisperUi?.unmountEmbedded?.();
    }
    currentPage = pageId;
    dialog.querySelectorAll(".tsv-settings-subcategory").forEach(node => {
      node.classList.remove("tsv-settings-subcategory");
    });
    pageNode.classList.add("tsv-settings-subcategory");
    const selectedNavPage = currentPage === "markdown-help"
      ? "chats"
      : currentPage === "trusted-hosts"
        ? "privacy"
        : currentPage.startsWith("about-")
          ? "about"
          : currentPage;
    dialog.querySelectorAll("[data-setting-tab]").forEach(button => {
      const selected = button.dataset.settingTab === selectedNavPage;
      button.setAttribute("aria-current", selected ? "page" : "false");
      button.tabIndex = selected ? 0 : -1;
    });
    dialog.querySelectorAll("[data-setting-page]").forEach(pageNode => {
      pageNode.hidden = pageNode.dataset.settingPage !== currentPage;
    });
    if (currentPage === "whispers") mountWhisperSettingsEditor();
    if (changed) dispatchWhisperPreview();
    if (currentPage === "audio") ensurePttHotkeyEditor();
    if (currentPage === "audio" && !dialog.hidden && dialog.dataset.settingsPhase !== "closing") {
      attachVadMeterListener();
    }
    if (refreshProcessingStatus && currentPage === "audio") {
      void refreshAudioProcessingStatus();
    }
    if (changed && currentPage === "chats") {
      void refreshIgnoredUsers(labelsForLanguage(normalizedPreferences().language));
    }
    if (changed && currentPage === "identity") void refreshIdentityStatus?.();
    if (changed && currentPage === "appearance") refreshUserThemesForAppearance();
    if (changed) settingsScrollerForPage(pageNode).scrollTop = 0;
  }

  function renderMarkdownHelp(language) {
    renderMarkdownHelpPage(markdownHelpContent, language);
  }

  function openMarkdownHelp(trigger) {
    markdownHelpTrigger = trigger || dialog.querySelector(".ts-chat-markdown-help-entry");
    selectPage("markdown-help");
    requestAnimationFrame(() => dialog.querySelector("[data-close-markdown-help]")?.focus());
  }

  function closeMarkdownHelp({ restoreFocus = true } = {}) {
    selectPage("chats");
    if (restoreFocus) {
      requestAnimationFrame(() => markdownHelpTrigger?.focus({ preventScroll: true }));
    }
  }

  function closeTrustedHostConfirm({ restoreFocus = true } = {}) {
    const confirm = trustedHostsPage.querySelector("[data-trusted-host-confirm]");
    const trigger = trustedHostConfirmTrigger;
    if (confirm) confirm.hidden = true;
    trustedHostConfirmTrigger = null;
    pendingTrustedHost = "";
    if (restoreFocus) requestAnimationFrame(() => trigger?.focus({ preventScroll: true }));
  }

  function renderTrustedHosts(labels = labelsForLanguage(normalizedPreferences().language)) {
    const list = trustedHostsPage.querySelector("[data-trusted-hosts-list]");
    const empty = trustedHostsPage.querySelector("[data-trusted-hosts-empty]");
    const clear = trustedHostsPage.querySelector("[data-clear-trusted-hosts]");
    const hosts = readTrustedHosts();

    list.replaceChildren();
    empty.hidden = hosts.length > 0;
    list.hidden = hosts.length === 0;
    clear.hidden = hosts.length === 0;

    for (const hostname of hosts) {
      const row = document.createElement("li");
      row.className = "settings-trusted-hosts-row";

      const iconNode = document.createElement("span");
      iconNode.className = "tsv-item-content settings-trusted-hosts-main";
      iconNode.innerHTML = icon("globe", "settings-trusted-hosts-icon");

      const name = document.createElement("span");
      name.className = "settings-trusted-hosts-name";
      name.textContent = hostname;
      iconNode.append(name);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "tsv-button settings-trusted-hosts-remove";
      remove.dataset.removeTrustedHost = hostname;
      remove.setAttribute("aria-label", `${labels.trustedHostsRemove}: ${hostname}`);
      remove.title = labels.trustedHostsRemove;
      remove.innerHTML = icon("itemClose");

      row.append(iconNode, remove);
      list.append(row);
    }
  }

  function openTrustedHosts(trigger) {
    trustedHostsTrigger = trigger || dialog.querySelector("[data-manage-trusted]");
    closeTrustedHostConfirm({ restoreFocus: false });
    renderTrustedHosts();
    selectPage("trusted-hosts");
    requestAnimationFrame(() => pageNodeFocus("[data-close-trusted-hosts]"));
  }

  function closeTrustedHosts({ restoreFocus = true } = {}) {
    closeTrustedHostConfirm({ restoreFocus: false });
    selectPage("privacy");
    if (restoreFocus) {
      requestAnimationFrame(() => trustedHostsTrigger?.focus({ preventScroll: true }));
    }
  }

  function openTrustedHostConfirm(hostname, trigger) {
    const labels = labelsForLanguage(normalizedPreferences().language);
    const confirm = trustedHostsPage.querySelector("[data-trusted-host-confirm]");
    const copy = trustedHostsPage.querySelector("[data-trusted-host-confirm-copy]");
    pendingTrustedHost = hostname;
    trustedHostConfirmTrigger = trigger;
    copy.textContent = labels.trustedHostsRemoveConfirm.replace("{hostname}", hostname);
    confirm.hidden = false;
    trustedHostsPage.querySelector("[data-trusted-host-cancel]")
      ?.focus({ preventScroll: true });
  }

  function openTrustedExternalUrl(url) {
    const trusted = isTrustedExternalUrl(url, {
      trustedHosts: readTrustedHosts(),
      includeNativeHosts: true,
    });
    if (trusted) window.open(url, "_blank", "noopener,noreferrer");
    return trusted;
  }

  function identityRecordName(record, index, labels) {
    return String(
      record?.name ||
      (record?.hasCustomNickname ? record?.nickname : "") ||
      `${labels.untitledIdentity || labels.guest} ${index + 1}`,
    );
  }

  function identityView(labels) {
    const identity = typeof getIdentity === "function" ? (getIdentity() || {}) : {};
    const identities = Array.isArray(identity.identities)
      ? identity.identities.filter(record => record && typeof record === "object")
      : [];
    const current = identity.current && typeof identity.current === "object"
      ? identity.current
      : identities.find(record => record.uuid === identity.currentUuid) || identities[0];
    return { identity, identities, current };
  }

  function closeIdentityPicker({ restoreFocus = false } = {}) {
    identityPickerOpen = false;
    const picker = dialog.querySelector("[data-settings-identity-picker]");
    const toggles = dialog.querySelectorAll("[data-settings-identity-picker-toggle]");
    if (picker) picker.hidden = true;
    toggles.forEach(toggle => toggle.setAttribute("aria-expanded", "false"));
    if (restoreFocus) {
      requestAnimationFrame(() => toggles[0]?.focus({ preventScroll: true }));
    }
  }

  function setIdentityPhoneticVisible(visible, { focus = true } = {}) {
    identityPhoneticVisible = visible;
    const normal = dialog.querySelector("[data-settings-identity-nickname]");
    const phonetic = dialog.querySelector("[data-settings-identity-phonetic]");
    const reveal = dialog.querySelector("[data-settings-identity-phonetic-reveal]");
    const revealIcon = reveal?.querySelector("use");
    if (!normal || !phonetic) return;
    normal.hidden = visible;
    phonetic.hidden = !visible;
    reveal?.setAttribute("aria-pressed", String(visible));
    revealIcon?.setAttribute("href", visible ? "/ts-icons.svg#visible" : "/ts-icons.svg#hidden");
    if (focus) {
      requestAnimationFrame(() => {
        const input = visible ? phonetic : normal;
        input.focus({ preventScroll: true });
        input.select();
      });
    }
  }

  function renderIdentityPicker(labels, identities, current) {
    const picker = dialog.querySelector("[data-settings-identity-picker]");
    if (!picker) return;
    picker.replaceChildren();
    identities
      .slice()
      .sort((left, right) => {
        const leftName = identityRecordName(left, identities.indexOf(left), labels);
        const rightName = identityRecordName(right, identities.indexOf(right), labels);
        return leftName < rightName ? -1 : leftName > rightName ? 1 : 0;
      })
      .sort((left, right) => Number(right.uuid === current?.uuid) - Number(left.uuid === current?.uuid))
      .forEach(record => {
        const index = identities.findIndex(item => item.uuid === record.uuid);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "settings-identity-picker-item";
        button.dataset.identityUuid = String(record.uuid || "");
        button.setAttribute("role", "option");
        button.setAttribute("aria-selected", String(record.uuid === current?.uuid));
        const copy = document.createElement("span");
        copy.className = "settings-identity-picker-copy";
        const name = document.createElement("strong");
        name.textContent = identityRecordName(record, index, labels);
        const level = document.createElement("span");
        level.textContent = `Level ${Number(record.quality) || 0}`;
        copy.append(name, level);
        button.append(copy);
        if (record.isDefault) {
          const badge = document.createElement("span");
          badge.className = "settings-identity-default-badge";
          badge.textContent = labels.defaultBadge;
          button.append(badge);
        }
        picker.append(button);
      });
    picker.hidden = !identityPickerOpen || identities.length <= 1;
  }

  function setIdentityEditor(mode, current, labels) {
    identityEditorMode = mode;
    const form = dialog.querySelector("[data-settings-identity-editor]");
    const input = dialog.querySelector("[data-settings-identity-editor-input]");
    if (!form || !input) return;
    form.hidden = mode === "";
    input.value = mode === "rename" ? String(current?.name || "") : "";
    input.placeholder = mode === "add" ? labels.newIdentityPlaceholder : labels.identityName;
    if (mode) {
      requestAnimationFrame(() => {
        input.focus({ preventScroll: true });
        input.select();
      });
    }
  }

  function closeIdentityDeleteConfirm({ restoreFocus = true } = {}) {
    const confirm = dialog.querySelector("[data-settings-identity-delete-confirm]");
    const removeButton = dialog.querySelector("[data-settings-identity-remove]");
    const deletingUuid = pendingIdentityDeleteUuid;
    pendingIdentityDeleteUuid = "";
    if (confirm) confirm.hidden = true;
    if (restoreFocus && deletingUuid) {
      requestAnimationFrame(() => removeButton?.focus({ preventScroll: true }));
    }
  }

  function setIdentityStatus(message, isError = false) {
    const status = dialog.querySelector("[data-settings-identity-status]");
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("is-error", isError);
  }

  function renderIdentityBookmarks(current, labels) {
    const container = dialog.querySelector(".ts-identity-bookmark-container");
    if (!container) return;
    const spacer = document.createElement("span");
    spacer.className = "tsv-flex-grow";
    container.replaceChildren(spacer);
    const bookmarks = bookmarksForIdentity(readBookmarkStore(), current);
    if (bookmarks.length === 0) {
      const empty = document.createElement("span");
      empty.className = "ts-identity-no-bookmarks";
      empty.textContent = labels.identityBookmarksEmpty;
      container.append(empty);
      return;
    }
    for (const bookmark of bookmarks) {
      const item = document.createElement("span");
      item.className = "ts-identity-bookmark";
      item.classList.toggle("ts-identity-bookmark-explicit", bookmark.explicit);
      item.textContent = bookmark.name;
      container.append(item);
    }
  }

  function setIdentityActionPending(pending) {
    identityActionPending = pending;
    const labels = labelsForLanguage(normalizedPreferences().language);
    const identities = identityView(labels).identities;
    const toggle = dialog.querySelector("[data-settings-identity-picker-toggle]");
    if (toggle) toggle.disabled = pending || identities.length <= 1;
    for (const control of dialog.querySelectorAll([
      "[data-settings-identity-rename]",
      "[data-settings-identity-make-default]",
      "[data-settings-identity-remove]",
      "[data-settings-identity-add]",
      "[data-settings-identity-editor-input]",
      "[data-settings-identity-editor-accept]",
      "[data-settings-identity-editor-cancel]",
      "[data-settings-identity-delete-cancel]",
      "[data-settings-identity-delete-accept]",
      "[data-settings-identity-import]",
    ].join(","))) {
      control.disabled = pending;
    }
    dialog.querySelector(".tsv-settings-identities-card")
      ?.setAttribute("aria-busy", String(pending));
  }

  async function invokeIdentityAction(action, ...args) {
    if (typeof action !== "function" || identityActionPending) return false;
    setIdentityActionPending(true);
    try {
      const result = await action(...args);
      return result !== false;
    } catch (error) {
      setIdentityStatus(error instanceof Error ? error.message : String(error), true);
      return false;
    } finally {
      setIdentityActionPending(false);
    }
  }

  function updateIdentity(labels) {
    const { identity, identities, current } = identityView(labels);
    const connected = identity.connected
      ?? !document.querySelector("#main-screen")?.classList.contains("hidden");
    const address = (identity.address || document.querySelector("#f-addr")?.value || "").trim();
    const currentIndex = identities.findIndex(record => record.uuid === current?.uuid);
    const displayName = current
      ? identityRecordName(current, currentIndex, labels)
      : (identity.nickname || labels.guest);
    const currentQuality = Number(current?.quality ?? identity.quality);
    dialog.querySelector("[data-settings-identity-name]").textContent = displayName;
    dialog.querySelector("[data-settings-identity-detail]").textContent =
      current ? `Level ${Number.isFinite(currentQuality) ? currentQuality : 0}` :
        (connected && address ? address : labels.disconnected);
    const defaultBadge = dialog.querySelector("[data-settings-identity-default-badge]");
    if (defaultBadge) defaultBadge.hidden = current?.isDefault !== true;
    dialog
      .querySelectorAll("[data-settings-identity-picker-toggle]")
      .forEach(pickerToggle => {
        pickerToggle.disabled = identityActionPending || identities.length <= 1;
        pickerToggle.setAttribute("aria-expanded", String(identityPickerOpen));
      });
    const makeDefault = dialog.querySelector("[data-settings-identity-make-default]");
    const makeDefaultVisible = identities.length > 1 && current?.isDefault !== true;
    if (makeDefault) makeDefault.hidden = !makeDefaultVisible;
    const makeDefaultBar = dialog.querySelector("[data-settings-identity-default-bar]");
    if (makeDefaultBar) makeDefaultBar.hidden = !makeDefaultVisible;
    const remove = dialog.querySelector("[data-settings-identity-remove]");
    const removeVisible = identities.length > 1 && current?.isDefault !== true;
    if (remove) remove.hidden = !removeVisible;
    const removeBar = dialog.querySelector("[data-settings-identity-remove-bar]");
    if (removeBar) removeBar.hidden = !removeVisible;
    renderIdentityPicker(labels, identities, current);

    const nicknameInput = dialog.querySelector("[data-settings-identity-nickname]");
    const phoneticInput = dialog.querySelector("[data-settings-identity-phonetic]");
    if (nicknameInput) {
      nicknameInput.placeholder = labels.identityNicknamePlaceholder;
      nicknameInput.setAttribute("aria-label", labels.identityNickname);
      if (document.activeElement !== nicknameInput) {
        nicknameInput.value = String(current?.nickname || "");
      }
    }
    if (phoneticInput) {
      phoneticInput.placeholder = labels.identityPhoneticPlaceholder;
      phoneticInput.setAttribute("aria-label", labels.identityPhoneticNickname);
      if (document.activeElement !== phoneticInput) {
        phoneticInput.value = String(current?.phoneticNickname || "");
      }
    }

    const publicUid = String(current?.uid || identity.uid || "").replace(/\s+/g, "").slice(0, 256);
    const uidNode = dialog.querySelector("[data-settings-public-uid]");
    if (uidNode) uidNode.textContent = publicUid || labels.uidUnavailable;
    renderIdentityBookmarks(current, labels);
    setIdentityPhoneticVisible(identityPhoneticVisible, { focus: false });

    const levelModel = globalThis.TeamSpeakIdentityLevelModel;
    const quality = levelModel?.normalizeLevel(currentQuality) ?? 0;
    const target = levelModel?.clampTarget(quality, identity.targetQuality) ?? quality;
    const qualityNode = dialog.querySelector("[data-settings-identity-quality]");
    const targetInput = dialog.querySelector("[data-settings-identity-target]");
    const improveButton = dialog.querySelector("[data-settings-identity-improve]");
    const improveCopy = dialog.querySelector("[data-settings-identity-improve-copy]");
    const progress = dialog.querySelector("[data-settings-identity-progress]");
    const segments = dialog.querySelector("[data-settings-identity-segments]");
    qualityNode.textContent = String(quality);
    targetInput.min = String(quality);
    targetInput.max = "100";
    targetInput.setAttribute("aria-valuemin", String(quality));
    targetInput.setAttribute("aria-valuemax", "100");
    targetInput.setAttribute("aria-valuenow", String(target));
    targetInput.setAttribute("aria-label", labels.securityLevelTarget);
    targetInput.title = `${quality} – 100`;
    if (document.activeElement !== targetInput) targetInput.value = String(target);
    improveCopy.textContent = identity.improving ? labels.stop : labels.improve;
    const improveDisabled = !levelModel || identity.statusPending === true;
    improveButton.classList.toggle("disabled", improveDisabled);
    improveButton.setAttribute("aria-disabled", String(improveDisabled));
    const decrement = dialog.querySelector("[data-settings-identity-target-step='-1']");
    const increment = dialog.querySelector("[data-settings-identity-target-step='1']");
    decrement?.classList.toggle("disabled", target <= quality);
    decrement?.setAttribute("aria-disabled", String(target <= quality));
    increment?.classList.toggle("disabled", target >= 100);
    increment?.setAttribute("aria-disabled", String(target >= 100));
    progress.style.width = `${levelModel?.progressPercent(quality, target) ?? 0}%`;
    progress.classList.toggle("is-improving", identity.improving === true);
    const segmentCount = levelModel?.sliderSegments(quality, target) ?? 1;
    segments.replaceChildren(...Array.from({ length: segmentCount }, (_, index) => {
      const segment = document.createElement("i");
      segment.style.left = `${segmentCount === 1 ? 0 : (index / (segmentCount - 1)) * 100}%`;
      return segment;
    }));
  }

  function normalizedIdentityTarget(value) {
    const levelModel = globalThis.TeamSpeakIdentityLevelModel;
    const identity = typeof getIdentity === "function" ? (getIdentity() || {}) : {};
    const quality = levelModel?.normalizeLevel(identity.quality) ?? 0;
    return levelModel?.clampTarget(quality, value) ?? quality;
  }

  function optionLabel(value, labels) {
    if (value === "Space") return labels.space;
    if (value === "browser_default") return labels.browserDefault;
    if (value === "default") return labels.osNever;
    if (value === "minimize") return labels.osMinimize;
    if (value === "this-is-crazy" || value === "close") return labels.osClose;
    if (value === "you-did-what" || value === "both") return labels.osBoth;
    if (value === "automatic") return labels.automaticVad;
    if (value === "volume_gate") return labels.volumeGate;
    if (value === "hybrid") return labels.hybrid;
    if (value === "0") return labels.low;
    if (value === "1") return labels.moderate;
    if (value === "2") return labels.high;
    if (value === "3") return labels.veryHigh;
    return labels[value] || fixedLabels[value] || value;
  }

  function audioDeviceRoleForControl(control) {
    const role = control?.dataset?.audioDeviceRole;
    if (role === AUDIO_DEVICE_ROLE.input) return AUDIO_DEVICE_ROLE.input;
    if (role === AUDIO_DEVICE_ROLE.notification) return AUDIO_DEVICE_ROLE.notification;
    return AUDIO_DEVICE_ROLE.output;
  }

  function audioSettingKey(role) {
    if (role === AUDIO_DEVICE_ROLE.input) return SETTING_KEYS.captureDevice;
    if (role === AUDIO_DEVICE_ROLE.notification) return SETTING_KEYS.notificationDevice;
    return SETTING_KEYS.playbackDevice;
  }

  function audioSelectionId(role, prefs) {
    const value = prefs[audioSettingKey(role)];
    return value === "" || value == null || value === "browser_default"
      ? ""
      : String(value);
  }

  function ensureAudioDevices(prefs = normalizedPreferences()) {
    if (audioDevices) return audioDevices;
    audioDevices = createAudioDeviceDirectory({
      selected: {
        input: audioSelectionId(AUDIO_DEVICE_ROLE.input, prefs),
        output: audioSelectionId(AUDIO_DEVICE_ROLE.output, prefs),
        notification: audioSelectionId(AUDIO_DEVICE_ROLE.notification, prefs),
      },
    });
    audioDevices.subscribe(state => renderAudioDeviceSelects(normalizedPreferences(), state));
    return audioDevices;
  }

  function audioDeviceName(device, labels) {
    if (device.id === "") return labels.browserDefault;
    if (device.role === AUDIO_DEVICE_ROLE.notification) {
      if (device.id === "voice") return labels.voice;
      if (device.id === "none") return labels.none;
    }
    return device.name;
  }

  function audioDeviceSecondaryName(device, roleState, playbackState) {
    if (device.id === "voice") {
      return playbackState?.selected?.name || playbackState?.defaultDeviceName || "";
    }
    return device.id === "" ? roleState.defaultDeviceName : "";
  }

  function setAudioDeviceMenuOpen(root, open, restoreFocus = false) {
    const trigger = root?.querySelector("[data-audio-device-trigger]");
    const menu = root?.querySelector("[data-audio-device-menu]");
    if (!trigger || !menu) return;
    if (open) {
      dialog.querySelectorAll("[data-audio-device-select]").forEach(other => {
        if (other !== root) setAudioDeviceMenuOpen(other, false);
      });
    }
    trigger.classList.toggle("multiselect--active", open);
    trigger.setAttribute("aria-expanded", String(open));
    root.classList.toggle("is-open", open);
    menu.hidden = !open;
    if (!open && restoreFocus) trigger.focus({ preventScroll: true });
  }

  function audioDeviceOptions(roleState, selectedId, labels, playbackState = null) {
    return roleState.devices.map(device => ({
      id: device.id,
      name: audioDeviceName(device, labels),
      secondaryName: audioDeviceSecondaryName(device, roleState, playbackState),
      value: device.id === "" ? "browser_default" : device.id,
      selected: device.id === selectedId,
      stale: device.stale === true,
    }));
  }

  function renderAudioDeviceMenu(root, options, labels) {
    const trigger = root.querySelector("[data-audio-device-trigger]");
    const menu = root.querySelector("[data-audio-device-menu]");
    const list = menu.querySelector(".multiselect__content");
    const role = audioDeviceRoleForControl(root.querySelector("[data-audio-device-role]"));
    const wasOpen = trigger.classList.contains("multiselect--active");
    const activeId = document.activeElement?.dataset?.audioDeviceOption;
    const selected = options.find(option => option.selected) || options[0];
    const current = root.querySelector("[data-audio-device-current]");
    current.replaceChildren();
    const currentContent = document.createElement("span");
    currentContent.className = "ts-selector-w-default-option-content";
    const currentTitle = document.createElement("span");
    currentTitle.className = "ts-selector-w-default-option-title";
    currentTitle.classList.toggle("ts-strikethrough", selected?.stale === true);
    currentTitle.textContent = selected?.name || labels.browserDefault;
    const currentSecondary = document.createElement("span");
    currentSecondary.className = "ts-selector-w-default-option-small";
    currentSecondary.textContent = selected?.secondaryName || "";
    currentContent.append(currentTitle, currentSecondary);
    current.append(currentContent);

    list.replaceChildren();
    for (const option of options) {
      const element = document.createElement("li");
      element.className = "multiselect__element";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "multiselect__option";
      button.dataset.audioDeviceOption = option.id;
      button.dataset.audioDeviceValue = option.value;
      button.dataset.audioDeviceName = option.name;
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(option.selected));
      button.classList.toggle("multiselect__option--selected", option.selected);
      const content = document.createElement("span");
      content.className = "ts-selector-w-default-option-content";
      const title = document.createElement("span");
      title.className = "ts-selector-w-default-option-title";
      title.classList.toggle("ts-strikethrough", option.stale);
      title.textContent = option.name;
      const secondary = document.createElement("span");
      secondary.className = "ts-selector-w-default-option-small";
      secondary.textContent = option.secondaryName;
      content.append(title, secondary);
      button.append(content);
      element.append(button);
      list.append(element);
    }
    trigger.dataset.audioDeviceRole = role;
    if (wasOpen) {
      menu.hidden = false;
      requestAnimationFrame(() => {
        const target = activeId === undefined
          ? list.querySelector('[aria-selected="true"]')
          : list.querySelector('[data-audio-device-option="' + CSS.escape(activeId) + '"]');
        target?.focus({ preventScroll: true });
      });
    }
  }

  function renderAudioDeviceSelects(prefs = normalizedPreferences(), snapshot = null) {
    const directory = ensureAudioDevices(prefs);
    const state = snapshot ?? { ...directory.getSnapshot() };
    if (!snapshot) {
      for (const role of Object.values(AUDIO_DEVICE_ROLE)) {
        const selectedId = audioSelectionId(role, prefs);
        if (state[role].selectedId !== selectedId) {
          state[role] = directory.setSelected(role, selectedId);
        }
      }
    }
    const labels = labelsForLanguage(prefs.language);
    for (const root of dialog.querySelectorAll("[data-audio-device-select]")) {
      const hidden = root.querySelector("[data-audio-device-role]");
      const trigger = root.querySelector("[data-audio-device-trigger]");
      const role = audioDeviceRoleForControl(hidden);
      const roleState = state[role];
      const selectedId = audioSelectionId(role, prefs);
      const preferredValue = selectedId || "browser_default";
      hidden.value = preferredValue;
      hidden.dataset.audioDeviceName = roleState.selected?.name || labels.browserDefault;
      trigger.setAttribute(
        "aria-label",
        labels[
          role === AUDIO_DEVICE_ROLE.input
            ? "captureDevice"
            : role === AUDIO_DEVICE_ROLE.notification
              ? "notificationDevice"
              : "playbackDevice"
        ],
      );
      renderAudioDeviceMenu(
        root,
        audioDeviceOptions(roleState, selectedId, labels, state[AUDIO_DEVICE_ROLE.output]),
        labels,
      );
      root.closest(".settings-audio-device-row")
        ?.classList.toggle("tsv-device-disconnected", roleState.selectedStale);
    }
    updateAudioFlowAvailability(state);
    return state;
  }

  function updateAudioFlowAvailability(state) {
    const next = {
      input: audioDeviceRoleIsAvailable(state?.input),
      output: audioDeviceRoleIsAvailable(state?.output),
    };
    for (const node of audioPage.querySelectorAll("[data-audio-flow-item]")) {
      const scope = node.dataset.audioFlowItem;
      node.hidden = scope === "both"
        ? !(next.input && next.output)
        : next[scope] !== true;
    }
    for (const node of audioPage.querySelectorAll("[data-audio-flow-region]")) {
      const scope = node.dataset.audioFlowRegion;
      node.hidden = next[scope] !== true;
    }
  }

  function flashAudioFlow(deviceName) {
    const selectors = deviceName === SETTING_KEYS.captureDevice
      ? [".settings-audio-broadcast-card", ".settings-audio-processing"]
      : deviceName === SETTING_KEYS.playbackDevice
        ? [".settings-audio-volume-card", ".settings-audio-processing"]
        : [];
    for (const selector of selectors) {
      const node = audioPage.querySelector(selector);
      if (!node) continue;
      node.classList.remove("tsquickflash-enter-active");
      void node.offsetWidth;
      node.classList.add("tsquickflash-enter-active");
      node.addEventListener(
        "animationend",
        () => node.classList.remove("tsquickflash-enter-active"),
        { once: true },
      );
    }
  }

  function updateAbout() {
    dialog.querySelectorAll("[data-about-build-date]").forEach(node => {
      node.textContent = ABOUT_RUNTIME.buildDate;
    });
    const version = dialog.querySelector("[data-about-version]");
    if (version) version.textContent = ABOUT_RUNTIME.clientVersion;
    const build = dialog.querySelector("[data-about-build]");
    if (build) build.textContent = ABOUT_RUNTIME.buildNumber;
    const chromium = dialog.querySelector("[data-about-chromium]");
    if (chromium) chromium.textContent = ABOUT_RUNTIME.chromiumVersion;
    const upToDate = dialog.querySelector("[data-about-up-to-date]");
    const checking = dialog.querySelector("[data-about-checking]");
    const checkContainer = dialog.querySelector("[data-about-check-container]");
    const checkButton = dialog.querySelector("[data-about-check-updates]");
    if (upToDate) upToDate.hidden = aboutCheckingForUpdates;
    if (checking) checking.hidden = !aboutCheckingForUpdates;
    checkContainer?.classList.toggle("available", !aboutCheckingForUpdates);
    if (checkButton) checkButton.disabled = aboutCheckingForUpdates;
  }

  function checkAboutUpdates() {
    if (aboutCheckingForUpdates) return;
    aboutCheckingForUpdates = true;
    const startedAt = Date.now();
    updateAbout();
    clearTimeout(aboutUpdateTimer);
    aboutUpdateTimer = setTimeout(() => {
      aboutUpdateTimer = setTimeout(() => {
        aboutCheckingForUpdates = false;
        updateAbout();
      }, updateCheckRemainingDelay(startedAt, Date.now(), ABOUT_UPDATE_MIN_DURATION_MS));
    }, 350);
  }

  async function loadAboutLicenses() {
    if (aboutLicenses) return aboutLicenses;
    aboutLicensesPromise ||= fetch("/licenses/licenses.json", { cache: "force-cache" })
      .then(response => {
        if (!response.ok) throw new Error("Unable to load licenses");
        return response.json();
      })
      .then(data => {
        aboutLicenses = data && typeof data === "object" ? data : {};
        return aboutLicenses;
      })
      .finally(() => {
        aboutLicensesPromise = null;
      });
    return aboutLicensesPromise;
  }

  async function loadAboutChangelog() {
    if (aboutChangelog) return aboutChangelog;
    aboutChangelogPromise ||= fetch("/changelog-native.json", { cache: "force-cache" })
      .then(response => {
        if (!response.ok) throw new Error("Unable to load changelog");
        return response.json();
      })
      .then(data => {
        if (!Array.isArray(data?.entries)) throw new Error("Invalid changelog data");
        aboutChangelog = data.entries;
        return aboutChangelog;
      })
      .finally(() => {
        aboutChangelogPromise = null;
      });
    return aboutChangelogPromise;
  }

  function renderAboutLicenseList(licenses) {
    const list = dialog.querySelector("[data-about-license-list]");
    if (!list) return;
    list.replaceChildren();
    for (const [name, license] of Object.entries(licenses)) {
      const row = document.createElement("div");
      row.className = "tsv-item tsv-item-content ts-about-oss-license";
      row.classList.toggle("odd", list.childElementCount % 2 === 0);
      row.dataset.aboutLicenseKey = name;
      row.tabIndex = 0;
      row.setAttribute("role", "button");

      if (license.icon) {
        const image = document.createElement("img");
        image.src = license.icon;
        image.alt = "";
        row.append(image);
      } else {
        const spacer = document.createElement("div");
        spacer.className = "ts-about-oss-license-spacer";
        row.append(spacer);
      }

      const details = document.createElement("div");
      details.className = "ts-about-oss-license-right";
      const licenseName = document.createElement("p");
      licenseName.className = "ts-about-oss-license-name";
      licenseName.textContent = name;
      const repositoryLine = document.createElement("p");
      const repository = document.createElement("a");
      repository.className = "ts-about-oss-license-link";
      repository.textContent = license.repository || "";
      repository.dataset.aboutRepository = license.repository || "";
      repository.href = license.repository || "#";
      repository.target = "_blank";
      repository.rel = "noopener noreferrer";
      if (!license.repository) repository.removeAttribute("href");
      repositoryLine.append(repository);
      details.append(licenseName, repositoryLine);
      row.append(details);

      const forward = document.createElement("button");
      forward.type = "button";
      forward.className = "tsv-button";
      forward.tabIndex = -1;
      forward.dataset.aboutLicenseKey = name;
      forward.innerHTML = icon("navigationForward");
      row.append(forward);

      const highlight = document.createElement("div");
      highlight.className = "tsv-item-highlight";
      row.append(highlight);
      list.append(row);
    }
  }

  function appendNativeChangelogText(container, text) {
    container.textContent = String(text || "");
  }

  function renderAboutChangelog(entries) {
    const root = dialog.querySelector("[data-about-full-changelog]");
    if (!root) return;
    root.replaceChildren();
    const labels = labelsForLanguage(normalizedPreferences().language);
    const widgetLabels = {
      NEW_FEATURES: labels.aboutChangelogNewFeatures || "New Features",
      FIXES: labels.aboutChangelogFixes || "Fixes",
      IMPROVEMENTS: labels.aboutChangelogImprovements || "Improvements",
      CHANGES: labels.aboutChangelogChanges || "Changes",
      REMOVED: labels.aboutChangelogRemoved || "Removed",
      KNOWN_ISSUES: labels.aboutChangelogKnownIssues || "Known Issues",
      STREAMING: labels.aboutChangelogStreaming || "Streaming",
    };
    const today = new Date();
    for (const entry of entries) {
      const wrapper = document.createElement("article");
      wrapper.className = "tsv-changelog-entry settings-about-changelog-version";
      const header = document.createElement("div");
      header.className = "ts-widget-section-header";
      const title = document.createElement("div");
      title.className = "title";
      title.textContent = (labels.aboutUpdates || "Updates") + " " + entry.version;
      const date = document.createElement("span");
      date.className = "tsv-font-subtitle";
      const parsedDate = new Date(entry.date);
      date.textContent = parsedDate.getFullYear() === today.getFullYear() &&
          parsedDate.getMonth() === today.getMonth() &&
          parsedDate.getDate() === today.getDate()
        ? (labels.today || "Today")
        : parsedDate.toLocaleDateString();
      header.append(title, date);
      const content = document.createElement("div");
      content.className = "ts-widget ts-card full ts-widget-container no-padding ts-changelog-entry";
      const widgets = Array.isArray(entry.widgets) && entry.widgets.length
        ? entry.widgets
        : [{
          style: "PLAIN_TEXT",
          entries: entry.changes || [],
          info: Array.isArray(entry.info) ? entry.info.join("\n") : entry.info || "",
        }];
      for (const widget of widgets) {
        if (!widget) continue;
        const section = document.createElement("section");
        section.className = "ts-changelog-entry__widget";
        if (widget.style) {
          section.classList.add("ts-changelog-widget--" + widget.style.toLowerCase().replaceAll("_", "-"));
        }
        const widgetLabel = widgetLabels[widget.style] || "";
        if (widgetLabel) {
          const headingNode = document.createElement("p");
          headingNode.className = "ts-changelog-entry__widget__header tsv-mar-b";
          headingNode.textContent = widgetLabel;
          section.append(headingNode);
        }
        if (widget.info) {
          const info = document.createElement("p");
          appendNativeChangelogText(info, widget.info);
          section.append(info);
        }
        if (Array.isArray(widget.entries) && widget.entries.length) {
          const list = document.createElement("ul");
          list.className = "tsv-changelog";
          for (const text of widget.entries) {
            const item = document.createElement("li");
            appendNativeChangelogText(item, text);
            list.append(item);
          }
          section.append(list);
        }
        content.append(section);
      }
      if (Array.isArray(entry.issues) && entry.issues.length) {
        const heading = document.createElement("h5");
        heading.textContent = labels.aboutChangelogKnownIssues || "Known Issues";
        const list = document.createElement("ul");
        list.className = "tsv-changelog";
        for (const text of entry.issues) {
          const item = document.createElement("li");
          appendNativeChangelogText(item, text);
          list.append(item);
        }
        content.append(heading, list);
      }
      wrapper.append(header, content);
      root.append(wrapper);
    }
  }

  async function openAboutSubpage(page, trigger, licenseKey = "") {
    const labels = labelsForLanguage(normalizedPreferences().language);
    if (currentPage === page) return;
    const generation = ++aboutNavigationGeneration;
    const previousPage = currentPage;
    const previousPageNode = dialog.querySelector(
      '[data-setting-page="' + previousPage + '"]',
    );
    const previousScrollTop = settingsScrollerForPage(previousPageNode)?.scrollTop || 0;
    aboutNavigationStack.push({
      page: previousPage,
      trigger: trigger || aboutNavigationTrigger,
      scrollTop: previousScrollTop,
    });
    selectPage(page);
    requestAnimationFrame(() => pageNodeFocus("[data-about-back]"));

    if (page === "about-licenses") {
      try {
        const licenses = await loadAboutLicenses();
        if (currentPage !== page || generation !== aboutNavigationGeneration) return;
        renderAboutLicenseList(licenses);
      } catch {
        if (currentPage !== page || generation !== aboutNavigationGeneration) return;
        const list = dialog.querySelector("[data-about-license-list]");
        if (list) list.textContent = labels.aboutLicensesUnavailable;
      }
    } else if (page === "about-license-detail") {
      try {
        const licenses = await loadAboutLicenses();
        if (currentPage !== page || generation !== aboutNavigationGeneration) return;
        const license = licenses[licenseKey];
        if (!license) throw new Error("Unknown license");
        dialog.querySelector("[data-about-license-title]").textContent = licenseKey;
        dialog.querySelector("[data-about-license-text]").textContent = license.licenseText || "";
      } catch {
        if (currentPage === page && generation === aboutNavigationGeneration) {
          dialog.querySelector("[data-about-license-title]").textContent = licenseKey;
          dialog.querySelector("[data-about-license-text]").textContent = labels.aboutLicensesUnavailable;
        }
      }
    } else if (page === "about-terms") {
      const frame = dialog.querySelector("[data-about-terms-frame]");
      frame.src = "/terms/la_desktop.en.html";
      frame.title = labels.aboutTerms;
    } else if (page === "about-changelog") {
      try {
        const entries = await loadAboutChangelog();
        if (currentPage !== page || generation !== aboutNavigationGeneration) return;
        renderAboutChangelog(entries);
      } catch {
        if (currentPage === page && generation === aboutNavigationGeneration) {
          const root = dialog.querySelector("[data-about-full-changelog]");
          if (root) root.textContent = labels.aboutChangelogUnavailable || "Unable to load changelog";
        }
      }
    }
  }

  function pageNodeFocus(selector) {
    dialog.querySelector('[data-setting-page="' + currentPage + '"] ' + selector)
      ?.focus({ preventScroll: true });
  }

  function closeAboutSubpage() {
    aboutNavigationGeneration += 1;
    const previous = aboutNavigationStack.pop();
    if (!previous) {
      selectPage("about");
      return;
    }
    selectPage(previous.page);
    requestAnimationFrame(() => {
      const previousPageNode = dialog.querySelector(
        '[data-setting-page="' + previous.page + '"]',
      );
      const content = settingsScrollerForPage(previousPageNode);
      if (content) content.scrollTop = previous.scrollTop || 0;
      previous.trigger?.focus({ preventScroll: true });
    });
  }

  function syncActiveChoices() {
    dialog.querySelectorAll(".settings-theme-choice, .settings-segment, .settings-size-choice").forEach(choice => {
      const control = choice.querySelector("input[type=radio]");
      const active = choice.matches("[data-segmented-setting]")
        ? String(normalizedPreferences()[choice.dataset.segmentedSetting]) ===
          choice.dataset.segmentedValue
        : choice.matches("[data-theme-choice]")
          ? String(normalizedPreferences().theme) === choice.dataset.themeChoice
          : Boolean(control?.checked);
      choice.classList.toggle("active", active);
      if (choice.matches("[data-theme-choice]")) {
        choice.setAttribute("aria-checked", String(active));
        choice.tabIndex = active ? 0 : -1;
      }
      if (choice.matches("[data-notification-mode-value]")) {
        choice.setAttribute("aria-checked", String(active));
        choice.tabIndex = active ? 0 : -1;
      }
      if (choice.matches("[data-segmented-choice]")) {
        choice.setAttribute("aria-checked", String(active));
        choice.tabIndex = active ? 0 : -1;
      }
    });
    dialog.querySelectorAll(".settings-toggle-row").forEach(row => {
      const control = row.querySelector("input[name]");
      row.classList.toggle("active", Boolean(control?.checked));
    });
    dialog.querySelectorAll("[data-ts-toggle-wrapper]").forEach(wrapper => {
      const checked = Boolean(wrapper.querySelector("input[type=checkbox]")?.checked);
      wrapper.querySelectorAll(".ts-toggle, .ts-toggle-inner").forEach(toggle => {
        toggle.classList.toggle("checked", checked);
      });
    });
  }

  function syncToggleDescriptions(labels) {
    dialog.querySelectorAll("[data-toggle-description]").forEach(node => {
      const control = dialog.querySelector('[name="' + node.dataset.toggleDescription + '"]');
      const copyKey = control?.checked ? node.dataset.onCopy : node.dataset.offCopy;
      node.textContent = copyKey ? (labels[copyKey] || "") : "";
    });
  }

  function syncAudioSettings() {
    const prefs = normalizedPreferences();
    const labels = labelsForLanguage(prefs.language);
    const talkStatus = audioPage.querySelector(".ts-audio-talk-status");
    if (talkStatus && talkStatus.dataset.treeStyle !== prefs.treeStyle) {
      talkStatus.dataset.treeStyle = prefs.treeStyle;
      talkStatus.innerHTML = treeMemberIcons(prefs.treeStyle === "compact", {});
    }
    const pushToTalk = audioPage.querySelector('[name="' + SETTING_KEYS.pushToTalk + '"]');
    const vadEnabled = audioPage.querySelector('[name="' + SETTING_KEYS.vadEnabled + '"]');
    const vadMode = prefs[SETTING_KEYS.vadMode];
    const denoise = audioPage.querySelector('[name="' + SETTING_KEYS.denoise + '"]');
    const denoiseLevel = audioPage.querySelector('[name="' + SETTING_KEYS.denoiserLevel + '"]');
    const comfortNoise = audioPage.querySelector('[name="' + SETTING_KEYS.comfortNoise + '"]');
    const comfortNoiseLevel = audioPage.querySelector('[name="' + SETTING_KEYS.comfortNoiseLevel + '"]');
    const pttOptions = audioPage.querySelector("[data-audio-ptt-options]");
    const pttEditorRoot = audioPage.querySelector("[data-audio-ptt-editor-root]");
    const hotkeyAccess = audioPage.querySelector("[data-audio-hotkey-access]");
    const vadOptions = audioPage.querySelector("[data-audio-vad-options]");
    const vadLevel = audioPage.querySelector("[data-audio-vad-level]");
    const vadDescription = audioPage.querySelector("[data-audio-vad-description]");
    const broadcastStatus = audioPage.querySelector("[data-audio-broadcast-status]");
    const setDisabled = (input, disabled) => {
      if (!input) return;
      setSettingsRangeInputDisabled(input, disabled);
      if (!disabled) updateRangeOutput(input);
    };
    if (pttOptions) pttOptions.hidden = !pushToTalk?.checked;
    if (pttEditorRoot) pttEditorRoot.hidden = !pushToTalk?.checked;
    if (hotkeyAccess) {
      const missingHotkeyAccess = Boolean(getMissingHotkeyAccess());
      hotkeyAccess.hidden = !(pushToTalk?.checked && missingHotkeyAccess);
    }
    if (vadOptions) vadOptions.hidden = !vadEnabled?.checked;
    if (vadLevel) {
      vadLevel.hidden = !vadEnabled?.checked ||
        (vadMode !== "volume_gate" && vadMode !== "hybrid");
    }
    if (broadcastStatus) {
      const key = pushToTalk?.checked
        ? (vadEnabled?.checked ? "audioBroadcastActivityPtt" : "audioBroadcastPtt")
        : (vadEnabled?.checked ? "audioBroadcastActivity" : "audioBroadcastContinuously");
      broadcastStatus.dataset.copy = key;
      broadcastStatus.textContent = labels[key] || "";
    }
    if (vadDescription) {
      const key = vadMode === "volume_gate"
        ? "volumeGateInfo"
        : vadMode === "hybrid"
          ? "hybridInfo"
          : "automaticVadInfo";
      vadDescription.dataset.copy = key;
      vadDescription.textContent = labels[key] || "";
    }
    setDisabled(denoiseLevel, !denoise?.checked);
    setDisabled(comfortNoiseLevel, !comfortNoise?.checked);
    updateAudioEchoCancellationWarning();
    renderAudioDeviceSelects();
    renderAudioTest();
  }

  function updateVadMeter(event) {
    if (dialog.hidden || currentPage !== "audio") return;
    const meter = audioPage.querySelector("[data-audio-vad-meter]");
    if (!meter) return;
    const db = Number(event.detail?.db);
    const percentage = Number.isFinite(db)
      ? Math.max(0, Math.min(100, db + 50))
      : 0;
    meter.style.width = percentage + "%";
  }

  function attachVadMeterListener() {
    if (vadMeterListening) return;
    window.addEventListener("tsweb:audio-level", updateVadMeter);
    vadMeterListening = true;
    setAudioPreviewActive?.(true);
  }

  function detachVadMeterListener() {
    if (!vadMeterListening) return;
    window.removeEventListener("tsweb:audio-level", updateVadMeter);
    vadMeterListening = false;
    setAudioPreviewActive?.(false);
    const meter = audioPage.querySelector("[data-audio-vad-meter]");
    if (meter) meter.style.width = "0%";
  }

  function formatAudioTestTime(milliseconds) {
    const totalSeconds = Math.max(0, Math.floor(Number(milliseconds || 0) / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const twoDigit = value => String(value).padStart(2, "0");
    return hours > 0
      ? `${hours}:${twoDigit(minutes)}:${twoDigit(seconds)}`
      : `${twoDigit(minutes)}:${twoDigit(seconds)}`;
  }

  function audioTestLabels() {
    return labelsForLanguage(normalizedPreferences().language);
  }

  function setAudioTestStatus(message = "", isError = false) {
    audioTestStatus = message;
    audioTestStatusIsError = isError;
    renderAudioTest();
  }

  function requestAudioTestCommand(command, payload = {}) {
    const requestId = ++audioTestRequestId;
    return new Promise((resolve, reject) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => {
        controller.abort();
        audioTestPendingRequests.delete(requestId);
        reject(new Error(`Audio test command timed out: ${command}`));
      }, 5000);
      audioTestPendingRequests.set(requestId, { resolve, reject, timeout, controller });
      window.dispatchEvent(new CustomEvent("tsweb:audio-test-command", {
        detail: { requestId, command, signal: controller.signal, ...payload },
      }));
    });
  }

  function handleAudioTestResult(event) {
    const requestId = event.detail?.requestId;
    const pending = audioTestPendingRequests.get(requestId);
    if (!pending) return;
    audioTestPendingRequests.delete(requestId);
    clearTimeout(pending.timeout);
    if (event.detail?.error) {
      pending.reject(event.detail.error instanceof Error
        ? event.detail.error
        : new Error(String(event.detail.error)));
      return;
    }
    pending.resolve(event.detail?.result ?? null);
  }
  window.addEventListener("tsweb:audio-test-result", handleAudioTestResult);

  function renderAudioTest() {
    const record = audioPage.querySelector("[data-audio-test-record]");
    const play = audioPage.querySelector("[data-audio-test-play]");
    const current = audioPage.querySelector("[data-audio-test-current]");
    const duration = audioPage.querySelector("[data-audio-test-duration]");
    const progress = audioPage.querySelector("[data-audio-test-progress]");
    const status = audioPage.querySelector("[data-audio-test-status]");
    if (!record || !play || !current || !duration || !progress || !status) return;
    const labels = audioTestLabels();
    const recording = audioTestState === "recording";
    const playing = audioTestState === "playing";
    const busy = audioTestState === "starting-recording" ||
      audioTestState === "finishing-recording" ||
      audioTestState === "starting-playback";
    record.textContent = recording ? labels.audioTestFinish : labels.audioTestRecord;
    record.classList.toggle("active", recording);
    play.textContent = playing ? labels.audioTestStop : labels.audioTestListen;
    play.disabled = busy || (!recording && !(audioTestPcm?.length > 0));
    record.disabled = busy;
    progress.classList.toggle("is-recording", recording);
    progress.min = recording ? "0" : "0";
    progress.max = recording ? "1" : String(Math.max(1, audioTestDuration));
    progress.step = recording ? "1" : "1";
    progress.value = recording ? "0" : String(audioTestPlaybackOffset);
    const percentage = !recording && audioTestDuration > 0
      ? Math.max(0, Math.min(100, (audioTestPlaybackOffset / audioTestDuration) * 100))
      : 0;
    current.textContent = formatAudioTestTime(recording ? 0 : audioTestPlaybackOffset);
    duration.textContent = formatAudioTestTime(audioTestDuration);
    progress.style.setProperty("--audio-test-progress", `${percentage}%`);
    progress.setAttribute("aria-label", labels.audioTest);
    status.hidden = !audioTestStatus;
    status.textContent = audioTestStatus;
    status.dataset.error = String(audioTestStatusIsError);
  }

  function stopAudioTestClock() {
    if (audioTestTimer !== null) clearInterval(audioTestTimer);
    audioTestTimer = null;
  }

  function updateAudioTestClock() {
    const now = performance.now();
    if (audioTestState === "recording") {
      audioTestDuration = Math.max(
        0,
        Math.floor((now - audioTestStartedAt) / 150) * 150,
      );
      audioTestPlaybackOffset = 0;
    } else if (audioTestState === "playing") {
      const elapsed = Math.max(0, now - audioTestPlaybackStartedAt);
      audioTestPlaybackOffset = audioTestDuration > 0
        ? elapsed % audioTestDuration
        : 0;
    }
    renderAudioTest();
  }

  function stopAudioTestPlayback({ notify = true } = {}) {
    const wasPlaying = audioTestState === "playing" ||
      audioTestState === "starting-playback";
    if (audioTestState === "playing" || audioTestState === "starting-playback") {
      audioTestState = "idle";
    }
    stopAudioTestClock();
    audioTestPlaybackOffset = 0;
    renderAudioTest();
    if (!notify || !wasPlaying) return Promise.resolve(false);
    return requestAudioTestCommand("stopPlayback")
      .then(result => result === true)
      .catch(() => false);
  }

  async function stopAudioTestRecording() {
    if (audioTestState !== "recording") return audioTestPcm;
    const lifecycle = audioTestLifecycle;
    audioTestState = "finishing-recording";
    stopAudioTestClock();
    audioTestDuration = Math.max(0, performance.now() - audioTestStartedAt);
    audioTestPlaybackOffset = 0;
    renderAudioTest();
    try {
      const pcm = await requestAudioTestCommand("stopCapture");
      if (lifecycle !== audioTestLifecycle) return audioTestPcm;
      if (pcm instanceof Float32Array && pcm.length > 0) {
        audioTestPcm = pcm;
        audioTestStatus = "";
        audioTestStatusIsError = false;
      } else {
        audioTestPcm = null;
        audioTestStatus = audioTestLabels().audioTestFailed;
        audioTestStatusIsError = true;
      }
    } catch {
      if (lifecycle !== audioTestLifecycle) return audioTestPcm;
      audioTestPcm = null;
      audioTestStatus = audioTestLabels().audioTestFailed;
      audioTestStatusIsError = true;
    }
    audioTestState = "idle";
    renderAudioTest();
    return audioTestPcm;
  }

  async function startAudioTestRecording() {
    await stopAudioTestPlayback();
    const lifecycle = ++audioTestLifecycle;
    audioTestState = "starting-recording";
    audioTestStatus = "";
    audioTestStatusIsError = false;
    renderAudioTest();
    try {
      const started = await requestAudioTestCommand("startCapture");
      if (lifecycle !== audioTestLifecycle) return false;
      if (started !== true) throw new Error("Audio capture did not start");
    } catch {
      if (lifecycle !== audioTestLifecycle) return false;
      audioTestState = "idle";
      setAudioTestStatus(audioTestLabels().audioTestFailed, true);
      return false;
    }
    audioTestDuration = 0;
    audioTestPlaybackOffset = 0;
    audioTestStartedAt = performance.now();
    audioTestState = "recording";
    audioTestTimer = setInterval(updateAudioTestClock, 150);
    renderAudioTest();
    return true;
  }

  async function startAudioTestPlayback() {
    if (audioTestState === "recording" ||
        audioTestState === "starting-recording" ||
        audioTestState === "finishing-recording") {
      await stopAudioTestRecording();
    }
    if (!(audioTestPcm?.length > 0)) return false;
    if (audioTestState === "starting-recording" ||
        audioTestState === "finishing-recording" ||
        audioTestState === "starting-playback") return false;
    await stopAudioTestPlayback();
    const lifecycle = ++audioTestLifecycle;
    audioTestState = "starting-playback";
    audioTestStatus = "";
    audioTestStatusIsError = false;
    renderAudioTest();
    try {
      const started = await requestAudioTestCommand("startPlayback", {
        pcm: audioTestPcm,
        loop: true,
      });
      if (lifecycle !== audioTestLifecycle) {
        void requestAudioTestCommand("stopPlayback").catch(() => {});
        return false;
      }
      if (started !== true) throw new Error("Audio playback did not start");
    } catch {
      if (lifecycle !== audioTestLifecycle) return false;
      audioTestState = "idle";
      setAudioTestStatus(audioTestLabels().audioTestFailed, true);
      return false;
    }
    audioTestState = "playing";
    audioTestPlaybackStartedAt = performance.now();
    audioTestPlaybackOffset = 0;
    audioTestTimer = setInterval(updateAudioTestClock, 150);
    renderAudioTest();
    return true;
  }

  async function toggleAudioTestRecording() {
    if (audioTestState === "recording") {
      await stopAudioTestRecording();
      return;
    }
    if (audioTestState === "playing") await stopAudioTestPlayback();
    if (audioTestState === "starting-recording" ||
        audioTestState === "finishing-recording" ||
        audioTestState === "starting-playback") return;
    await startAudioTestRecording();
  }

  async function toggleAudioTestPlayback() {
    if (audioTestState === "playing") {
      await stopAudioTestPlayback();
      return;
    }
    await startAudioTestPlayback();
  }

  function stopAudioTest({ discard = false } = {}) {
    const state = audioTestState;
    ++audioTestLifecycle;
    for (const pending of audioTestPendingRequests.values()) pending.controller.abort();
    if (state === "recording" ||
        state === "starting-recording" ||
        state === "finishing-recording") {
      void requestAudioTestCommand("stopCapture").catch(() => {});
    }
    if (state === "playing" || state === "starting-playback") {
      void requestAudioTestCommand("stopPlayback").catch(() => {});
    }
    audioTestState = "idle";
    stopAudioTestClock();
    audioTestPlaybackOffset = 0;
    if (discard) {
      audioTestPcm = null;
      audioTestDuration = 0;
      audioTestStartedAt = 0;
      audioTestPlaybackStartedAt = 0;
      audioTestStatus = "";
      audioTestStatusIsError = false;
    }
    renderAudioTest();
  }

  function updateAudioEchoCancellationWarning() {
    const warning = audioPage.querySelector("[data-audio-echo-cancellation-warning]");
    if (warning) warning.hidden = !audioEchoCancellationUnavailable;
  }

  function applyAudioProcessingStatus(detail, requestedEchoCancellation) {
    const requested = requestedEchoCancellation === true ||
      detail?.requested?.echoCancellation === true;
    const actual = detail?.echoCancellation;
    if (requested && actual === false) {
      audioEchoCancellationUnavailable = true;
      const control = audioPage.querySelector(
        '[name="' + SETTING_KEYS.echoCancellation + '"]',
      );
      if (control?.checked) {
        control.checked = false;
        transientOverrides.set(SETTING_KEYS.echoCancellation, false);
        try {
          write(SETTING_KEYS.echoCancellation, false);
        } catch (error) {
          console.error("Unable to disable unsupported echo cancellation:", error);
        }
        persistAudioSetting(SETTING_KEYS.echoCancellation, false);
        window.dispatchEvent(new CustomEvent(SETTINGS_CHANGE_EVENT, {
          detail: {
            key: SETTING_KEYS.echoCancellation,
            value: false,
            previousValue: true,
            source: "settings",
          },
        }));
      }
    } else if (requested && actual === true) {
      audioEchoCancellationUnavailable = false;
    }
    updateAudioEchoCancellationWarning();
  }

  function handleAudioProcessingStatus(event) {
    applyAudioProcessingStatus(
      event.detail,
      normalizedPreferences()[SETTING_KEYS.echoCancellation] === true,
    );
  }
  window.addEventListener("tsweb:audio-processing-status", handleAudioProcessingStatus);

  async function refreshAudioProcessingStatus() {
    try {
      const status = await requestAudioTestCommand("getProcessingStatus");
      applyAudioProcessingStatus(
        status,
        normalizedPreferences()[SETTING_KEYS.echoCancellation] === true,
      );
    } catch {}
  }

  function syncChatSettings(labels = labelsForLanguage(normalizedPreferences().language)) {
    const chatPage = dialog.querySelector('[data-setting-page="chats"]');
    const slot = chatPage?.querySelector("[data-chat-offline-contacts-slot]");
    if (!slot) return;

    const prefs = normalizedPreferences();
    if (prefs[SETTING_KEYS.chatShowOfflineContacts] !== true) {
      slot.replaceChildren();
      return;
    }

    if (!slot.querySelector(".settings-toggle-row")) {
      slot.innerHTML = toggleSetting(
        SETTING_KEYS.chatGroupOfflineContacts,
        "chatGroupOffline",
        "chatGroupOfflineInfo",
        "chatGroupOfflineOff",
      );
      slot.querySelectorAll("[data-copy]").forEach(node => {
        node.textContent = labels[node.dataset.copy] || "";
      });
    }

    const groupOffline = slot.querySelector(
      'input[name="' + SETTING_KEYS.chatGroupOfflineContacts + '"]',
    );
    if (groupOffline) {
      groupOffline.checked = prefs[SETTING_KEYS.chatGroupOfflineContacts] === true;
    }
  }

  function syncIgnoredUsers(labels) {
    const list = dialog.querySelector("[data-ignored-users-list]");
    const empty = dialog.querySelector("[data-ignored-users-empty]");
    if (!list || !empty) return;
    const users = ignoredUsersSnapshot.users;
    list.replaceChildren();
    empty.hidden = users.length > 0;
    list.hidden = users.length === 0;
    for (const user of users) {
      list.append(createIgnoredUserCell(document, user, labels));
    }
    if (!ignoredUsersLoaded && !ignoredUsersRefreshPromise) {
      void refreshIgnoredUsers(labels);
    }
  }

  async function refreshIgnoredUsers(labels = labelsForLanguage(normalizedPreferences().language)) {
    if (ignoredUsersRefreshPromise) return ignoredUsersRefreshPromise;
    ignoredUsersRefreshPromise = ignoredUsersModel.refresh()
      .then(snapshot => {
        ignoredUsersSnapshot = snapshot;
        ignoredUsersLoaded = true;
        syncIgnoredUsers(labels);
        return snapshot;
      })
      .finally(() => {
        ignoredUsersRefreshPromise = null;
      });
    return ignoredUsersRefreshPromise;
  }

  function syncNotificationSettings(prefs) {
    for (const group of NOTIFICATION_GROUPS) {
      const groupName = `settings.notifications.group.${group.id}`;
      const groupControl = dialog.querySelector('[name="' + groupName + '"]');
      const groupCard = dialog.querySelector('[data-notification-group="' + group.id + '"]');
      let eventContainer = groupCard?.querySelector(".settings-notification-events");
      const detachedEventContainer = groupCard && notificationEventContainers.get(groupCard);
      const disabledMessage = groupCard?.querySelector("[data-notification-group-disabled]");
      if (eventContainer?.parentElement === groupCard) {
        notificationEventContainers.set(groupCard, eventContainer);
      } else if (groupControl?.checked && detachedEventContainer && !detachedEventContainer.isConnected) {
        groupCard.append(detachedEventContainer);
        eventContainer = detachedEventContainer;
      }
      if (disabledMessage) disabledMessage.hidden = Boolean(groupControl?.checked);
      eventContainer?.querySelectorAll("input, button").forEach(control => {
        control.disabled = !groupControl?.checked;
      });
      if (groupControl?.checked) {
        if (eventContainer) eventContainer.hidden = false;
      } else if (eventContainer) {
        notificationEventContainers.set(groupCard, eventContainer);
        eventContainer.remove();
      }
      for (const [eventId] of group.events) {
        const name = `settings.notifications.event.${group.id}.${eventId}`;
        dialog.querySelectorAll('[name="' + name + '"]').forEach(control => {
          control.disabled = !groupControl?.checked;
        });
        const row = dialog.querySelector('[data-notification-event="' + group.id + '.' + eventId + '"]');
        if (row) setNotificationAdvanced(row, prefs?.[`settings.notifications.advanced.open.${group.id}.${eventId}`] === true);
      }
    }
  }

  function syncSystemNotificationDescriptions(labels) {
    dialog.querySelectorAll("[data-system-notification-description]").forEach(node => {
      const control = dialog.querySelector('[name="' + node.dataset.systemNotificationDescription + '"]:checked');
      const key = control?.value === "1" ? node.dataset.onCopy : node.dataset.offCopy;
      node.textContent = labels[key] || "";
    });
  }

  function setNotificationAdvanced(row, expanded) {
    const advanced = row.querySelector("[data-notification-advanced]");
    if (!advanced) return;
    advanced.hidden = !expanded;
    row.querySelector("[data-notification-label]")
      ?.classList.toggle("tsv-notifications-content-item-disabled", expanded);
    const listen = row.querySelector("[data-notification-listen]");
    if (listen) listen.hidden = expanded;
    row.querySelectorAll("[data-notification-advanced-copy]").forEach(node => {
      node.hidden = !expanded;
    });
    const normalTools = row.querySelector("[data-notification-normal-tools]");
    if (normalTools) normalTools.hidden = expanded;
    const advancedTools = row.querySelector("[data-notification-advanced-tools]");
    if (advancedTools) advancedTools.hidden = !expanded;
    row.classList.toggle("is-advanced", expanded);
    const eventName = `settings.notifications.event.${row.dataset.notificationEvent}`;
    row.querySelectorAll("input[type=radio]").forEach(control => {
      if (control.name !== eventName) return;
      control.disabled = expanded;
      control.closest(".settings-notification-mode-choice")?.classList.toggle("is-advanced-disabled", expanded);
    });
  }

  function closeNotificationContextMenu({ restoreFocus = false } = {}) {
    const menu = dialog.querySelector("[data-notification-context-menu]");
    const trigger = notificationContextTrigger;
    if (!menu) return;
    menu.hidden = true;
    notificationContextTarget = null;
    notificationContextTrigger = null;
    if (restoreFocus) {
      requestAnimationFrame(() => {
        if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      });
    }
  }

  function positionNotificationLayer(layer, viewportLeft, viewportTop) {
    const rect = layer.getBoundingClientRect();
    const offsetParent = layer.offsetParent instanceof HTMLElement
      ? layer.offsetParent
      : document.documentElement;
    const parentRect = offsetParent.getBoundingClientRect();
    const parentLeft = parentRect.left + offsetParent.clientLeft;
    const parentTop = parentRect.top + offsetParent.clientTop;
    const left = Math.max(8, Math.min(viewportLeft, window.innerWidth - rect.width - 8));
    const top = Math.max(8, Math.min(viewportTop, window.innerHeight - rect.height - 8));
    layer.style.left = `${left - parentLeft}px`;
    layer.style.top = `${top - parentTop}px`;
  }

  function openNotificationContextMenu(target, event) {
    const menu = dialog.querySelector("[data-notification-context-menu]");
    const action = menu?.querySelector("[data-notification-context-action]");
    const subevent = target.closest("[data-notification-subevent]");
    const row = subevent?.closest("[data-notification-event]") ||
      target.closest("[data-notification-event]");
    if (!menu || !action || !row) return;
    const contextAction = notificationContextAction({
      isSubevent: Boolean(subevent),
      hasAdvanced: Boolean(row.querySelector("[data-notification-advanced]")),
      isAdvanced: row.classList.contains("is-advanced"),
    });
    if (!contextAction) return;
    event.preventDefault();
    closeNotificationContextMenu();
    notificationContextTarget = contextAction.showAdvanced ? row : null;
    notificationContextTrigger = subevent || row;
    action.disabled = contextAction.disabled;
    action.setAttribute("aria-disabled", String(contextAction.disabled));
    action.classList.toggle("tsv-is-disabled", contextAction.disabled);
    action.dataset.copy = contextAction.showAdvanced ? "showAdvanced" : "noActions";
    const actionIcon = action.querySelector("[data-notification-context-icon]");
    const actionLabel = action.querySelector("[data-notification-context-label]");
    if (actionIcon) actionIcon.innerHTML = icons[contextAction.icon] || "";
    const labels = labelsForLanguage(normalizedPreferences().language);
    if (actionLabel) actionLabel.textContent = labels[action.dataset.copy];
    menu.hidden = false;
    positionNotificationLayer(menu, event.clientX, event.clientY);
  }

  function closeNotificationHideDialog(restoreFocus = false) {
    const hideDialog = dialog.querySelector("[data-notification-hide-dialog]");
    const trigger = notificationHideTrigger;
    if (!hideDialog) return;
    hideDialog.hidden = true;
    notificationHideTarget = null;
    notificationHideTrigger = null;
    if (restoreFocus) trigger?.focus({ preventScroll: true });
  }

  function openNotificationHideDialog(row, trigger) {
    const hideDialog = dialog.querySelector("[data-notification-hide-dialog]");
    if (!hideDialog || !row) return;
    closeNotificationContextMenu();
    notificationHideTarget = row;
    notificationHideTrigger = trigger;
    hideDialog.hidden = false;
    const triggerRect = trigger?.getBoundingClientRect();
    const menuRect = hideDialog.getBoundingClientRect();
    const menuWidth = menuRect.width || 200;
    const menuHeight = menuRect.height || 148.4;
    const left = Math.max(8, Math.min(
      (triggerRect?.right || window.innerWidth - 10) - 160,
      window.innerWidth - menuWidth - 8,
    ));
    const top = Math.max(8, Math.min(
      (triggerRect?.bottom || 8) + 4,
      window.innerHeight - menuHeight - 8,
    ));
    positionNotificationLayer(hideDialog, left, top);
  }

  function notificationPreviewFile(eventKey) {
    if (!eventKey) return "";
    if (eventKey.startsWith("settings.notifications.advanced.")) {
      const nativeKey = eventKey.slice("settings.notifications.advanced.".length);
      const sound = notificationSoundForNativePair(NOTIFICATION_NATIVE_EVENTS[nativeKey]);
      return sound ? `${sound}.wav` : "";
    }
    if (eventKey.startsWith("settings.notifications.event.")) {
      const nativePrefix = eventKey.slice("settings.notifications.event.".length) + ".";
      const match = Object.entries(NOTIFICATION_NATIVE_EVENTS).find(([key]) => key.startsWith(nativePrefix));
      const sound = notificationSoundForNativePair(match?.[1]);
      return sound ? `${sound}.wav` : "";
    }
    return "";
  }

  function playNotificationPreview(eventKey) {
    const preferences = normalizedPreferences();
    const route = notificationPlaybackRoute(
      preferences[SETTING_KEYS.notificationDevice],
      getNotificationSinkId(),
    );
    if (!route.play) return;
    const file = notificationPreviewFile(eventKey);
    if (!file) return;
    const volumeDb = Number(preferences[SETTING_KEYS.notificationVolume]);
    const sound = new Audio(`/sound/${file}`);
    sound.volume = dbToGain(Number.isFinite(volumeDb) ? volumeDb : -23);
    sound.preload = "auto";
    const startPlayback = () => void sound.play().catch(() => {});
    if (route.sinkId !== null && typeof sound.setSinkId === "function") {
      try {
        const routed = sound.setSinkId(route.sinkId);
        if (typeof routed?.then === "function") void routed.then(startPlayback, () => {});
        else startPlayback();
      } catch (_) {}
      return;
    }
    startPlayback();
  }

  function syncTransferSettings(prefs, labels) {
    const ask = transferPage.querySelector('[name="transferAskLocation"]');
    ask.disabled = !prefs.transferLocationSupported;
    if (ask.disabled) {
      transferPage.querySelector('[data-toggle-description="transferAskLocation"]').textContent = labels.transferAskUnsupported;
    }
    transferPage.querySelector("[data-transfer-location-row]").hidden = !ask.disabled && ask.checked;
    transferPage.querySelector("[data-transfer-location]").textContent = prefs.transferLocationLabel || "";
    transferPage.querySelector("[data-transfer-location-actions]").hidden = !prefs.transferDirectorySupported;
    transferPage.querySelector('[data-set-download-location="pick"]').disabled = choosingTransferDirectory;
    transferPage.querySelector('[data-set-download-location="copy"]').disabled = !prefs.transferDirectoryName || choosingTransferDirectory;
    const support = transferPage.querySelector("[data-transfer-support]");
    support.textContent = prefs.transferRateSyncError || (!prefs.transferSpeedSupported ? labels.transferSpeedUnsupported : "");
    support.hidden = !support.textContent;
    const saveWarning = transferPage.querySelector("[data-transfer-save-warning]");
    saveWarning.hidden = !prefs.transferPreferencesSaveFailed;
    const saveMessage = prefs.transferPreferencesSaveFailed ? labels.transferPreferencesSaveFailed : "";
    if (saveWarning.textContent !== saveMessage) saveWarning.textContent = saveMessage;
    const speedSupported = prefs.transferSpeedSupported !== false;
    for (const key of Object.keys(lastLimits)) {
      const enabled = prefs[key] > 0;
      if (enabled) lastLimits[key] = prefs[key];
      transferPage.querySelector('[name="' + key + 'Enabled"]').disabled = !speedSupported;
      transferPage.querySelector('[name="' + key + '"]').disabled = !speedSupported;
      transferPage.querySelector('[data-transfer-rate-row="' + key + '"]').hidden = !enabled;
    }
    const concurrentInputs = [
      transferPage.querySelector('[name="transferConcurrentUploads"]'),
      transferPage.querySelector('[name="transferConcurrentDownloads"]'),
    ];
    concurrentInputs[0].max = String(10 - prefs.transferConcurrentDownloads);
    concurrentInputs[1].max = String(10 - prefs.transferConcurrentUploads);
    for (const input of transferPage.querySelectorAll("[data-ts-input-number]")) {
      input.setAttribute("aria-valuemin", input.min);
      input.setAttribute("aria-valuemax", input.max);
      const state = transferNumberStates.get(input);
      if (state?.dirty) renderTransferNumberDraft(input);
      updateTransferNumberButtons(input);
    }
    for (const button of transferPage.querySelectorAll("[data-transfer-step]")) {
      const input = button.closest("[data-ts-number-picker]")?.querySelector("input");
      if (!input) continue;
      const decrease = Number(button.dataset.transferStep) < 0;
      button.setAttribute("aria-label",
        labels[decrease ? "transferDecrease" : "transferIncrease"] + " " +
        labels[input.dataset.settingLabelAria]);
    }
  }

  function readWhisperReceiveMode() {
    if (typeof getWhisperReceiveModeExternal === "function") {
      try {
        const value = getWhisperReceiveModeExternal();
        const receiveMode = value && typeof value === "object"
          ? value.receiveMode
          : value;
        return normalizeWhisperReceiveMode(
          receiveMode,
          WHISPER_RECEIVE_MODE.DenyAll,
        );
      } catch (error) {
        console.error("Unable to read the whisper receive mode:", error);
      }
    }
    return loadAndRepairWhisperReceiveMode(
      whisperReceiveModeStorage,
      WHISPER_RECEIVE_STORAGE_KEY,
    ).mode;
  }

  function renderWhisperReceiveMode() {
    const root = dialog.querySelector("[data-whisper-receive-mode]");
    if (!root) return;
    const mode = readWhisperReceiveMode();
    const selectedKey = whisperReceiveModeSegmentKey(mode);
    root.dataset.receiveMode = String(mode);
    root.setAttribute("aria-label",
      labelsForLanguage(normalizedPreferences().language).whisperReceive);
    root.querySelectorAll("[data-whisper-receive-choice]").forEach(choice => {
      const choiceMode = Number(choice.dataset.whisperReceiveChoice);
      const active = Number.isFinite(choiceMode) && choiceMode === mode;
      const input = choice.querySelector("[data-whisper-receive-mode-value]");
      if (input) input.checked = active;
      choice.classList.toggle("active", active);
      choice.setAttribute("aria-checked", String(active));
    });
    root.dataset.selectedMode = selectedKey;
  }

  function applyWhisperReceiveMode(value) {
    const normalized = normalizeWhisperReceiveMode(
      value,
      WHISPER_RECEIVE_MODE.DenyAll,
    );
    if (typeof setWhisperReceiveModeExternal === "function") {
      try {
        setWhisperReceiveModeExternal(normalized);
      } catch (error) {
        console.error("Unable to set the whisper receive mode:", error);
      }
    } else {
      writeWhisperReceiveMode(
        whisperReceiveModeStorage,
        normalized,
        WHISPER_RECEIVE_STORAGE_KEY,
      );
    }
    renderWhisperReceiveMode();
    return normalized;
  }

  function handleWhisperReceiveModeStorage(event) {
    if (receiveModeFromStorageEvent(event) === null) return;
    renderWhisperReceiveMode();
  }

  function handleIdentityBookmarkStorage(event) {
    if (event.key !== BOOKMARK_STORAGE_KEY) return;
    const labels = labelsForLanguage(normalizedPreferences().language);
    renderIdentityBookmarks(identityView(labels).current, labels);
  }

  const whisperSettingsPage = dialog.querySelector('[data-setting-page="whispers"]');
  const whisperEditorRoot = whisperSettingsPage.querySelector("[data-whisper-settings-editor]");
  const whisperListTrigger = whisperSettingsPage.querySelector("[data-whisper-list-select]");
  const whisperListMenu = whisperSettingsPage.querySelector("[data-whisper-list-menu]");
  const whisperListMenuItems = whisperSettingsPage.querySelector("[data-whisper-list-menu-items]");
  const whisperListNameInput = whisperSettingsPage.querySelector("[data-whisper-list-name-input]");
  const whisperListNameNode = whisperSettingsPage.querySelector("[data-whisper-list-name]");
  const whisperDeleteConfirm = whisperSettingsPage.querySelector("[data-whisper-delete-confirm]");
  let selectedWhisperListId = null;
  let whisperListEditorMode = "";
  let pendingWhisperDeleteId = null;
  let whisperDeleteTrigger = null;
  let recordingWhisperHotkey = false;

  function whisperListsForSettings() {
    const lists = whisperListStore && typeof whisperListStore.getLists === "function"
      ? whisperListStore.getLists()
      : (typeof readWhisperLists === "function" ? readWhisperLists() : []);
    return (Array.isArray(lists) ? lists : [])
      .filter(list => list && typeof list.id === "string")
      .sort((left, right) => {
        const leftName = String(left.name || "");
        const rightName = String(right.name || "");
        return leftName < rightName ? -1 : leftName > rightName ? 1 : 0;
      });
  }

  function selectedWhisperList(lists = whisperListsForSettings()) {
    const selected = lists.find(list => list.id === selectedWhisperListId) || lists[0] || null;
    selectedWhisperListId = selected?.id || null;
    return selected;
  }

  function dispatchWhisperPreview(
    enabled = whisperLivePreviewEnabled,
    visible = !dialog.hidden && currentPage === "whispers",
  ) {
    const lists = whisperListsForSettings();
    const selected = selectedWhisperList(lists);
    window.dispatchEvent(new CustomEvent("tsweb:whisper-preview", {
      detail: {
        enabled,
        visible: enabled && visible,
        listId: selected?.id || null,
        lists,
      },
    }));
  }

  function renderWhisperLivePreview(labels) {
    const toggle = whisperSettingsPage.querySelector("[data-whisper-live-preview]");
    const state = whisperSettingsPage.querySelector("[data-whisper-live-preview-state]");
    const toggleVisual = toggle?.closest(".ts-toggle");
    if (!toggle || !state) return;
    toggle.checked = whisperLivePreviewEnabled;
    state.textContent = toggle.checked
      ? labels.whisperLivePreviewEnabled
      : labels.whisperLivePreviewDisabled;
    toggleVisual?.classList.toggle("checked", toggle.checked);
    toggleVisual?.classList.toggle("visible", true);
    toggleVisual?.querySelector(".ts-toggle-inner")?.classList.toggle("checked", toggle.checked);
  }

  function renderWhisperHotkeyControls(labels) {
    const button = whisperSettingsPage.querySelector("[data-whisper-hotkey-edit]");
    const value = whisperSettingsPage.querySelector("[data-whisper-hotkey-value]");
    if (!button || !value) return;
    const list = selectedWhisperList();
    const state = keybindSettings.getState();
    const profile = state.profiles.find(item => item.id === state.selectedProfileId) ||
      state.profiles.find(item => item.id === state.activeProfileId) ||
      state.profiles[0];
    const bindings = profile?.bindings?.whisperList || [];
    const binding = bindings.find(item =>
      list?.id && item.targetUuid === list.id) || null;
    const display = binding
      ? formatBindingDisplay(binding.combo, normalizedPreferences().language)
      : labels.whisperHotkeyValue;
    button.disabled = !list;
    button.classList.toggle("ts-keybinds-hotkeys-entry-unset", !binding);
    button.setAttribute("aria-label", list
      ? display
      : labels.whisperListEmpty);
    value.textContent = display;
  }

  function beginWhisperHotkeyRecording() {
    const list = selectedWhisperList();
    const button = whisperSettingsPage.querySelector("[data-whisper-hotkey-edit]");
    const value = whisperSettingsPage.querySelector("[data-whisper-hotkey-value]");
    if (!list || !button || !value) return;
    recordingWhisperHotkey = true;
    button.classList.add("is-recording");
    button.setAttribute("aria-pressed", "true");
    value.textContent = translationLanguage(normalizedPreferences().language) === "zh"
      ? "按组合键"
      : "Press key combination";
    button.focus({ preventScroll: true });
  }

  function closeWhisperHotkeyRecording() {
    recordingWhisperHotkey = false;
    const button = whisperSettingsPage.querySelector("[data-whisper-hotkey-edit]");
    button?.classList.remove("is-recording");
    button?.setAttribute("aria-pressed", "false");
    renderWhisperHotkeyControls(
      labelsForLanguage(normalizedPreferences().language),
    );
  }

  function closeWhisperListMenu({ restoreFocus = false } = {}) {
    whisperListMenu.hidden = true;
    whisperListTrigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) whisperListTrigger.focus({ preventScroll: true });
  }

  function renderWhisperListMenu(lists, labels) {
    whisperListMenuItems.replaceChildren();
    const ordered = lists.slice();
    const selectedIndex = ordered.findIndex(list => list.id === selectedWhisperListId);
    if (selectedIndex > 0) ordered.unshift(...ordered.splice(selectedIndex, 1));
    for (const list of ordered) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "tsv-item";
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", String(list.id === selectedWhisperListId));
      item.classList.toggle("whisper-tool-active", list.id === selectedWhisperListId);
      item.dataset.whisperListId = list.id;
      item.append(icon("identityCurrent", "settings-whisper-list-icon"));
      const name = document.createElement("span");
      name.className = "tsv-item-text tsv-text-truncate";
      name.textContent = String(list.name || labels.whisperListEmpty);
      item.append(name);
      whisperListMenuItems.append(item);
    }
  }

  function mountWhisperSettingsEditor() {
    const lists = whisperListsForSettings();
    const selected = selectedWhisperList(lists);
    if (typeof whisperUi?.mountEmbedded === "function") {
      whisperUi.mountEmbedded(whisperEditorRoot, selected?.id || null);
    }
    dispatchWhisperPreview();
  }

  function selectWhisperSettingsList(id) {
    selectedWhisperListId = id;
    closeWhisperListMenu();
    renderWhisperListControls();
    if (currentPage === "whispers") {
      if (typeof whisperUi?.selectEmbeddedList === "function") whisperUi.selectEmbeddedList(id);
      else mountWhisperSettingsEditor();
    }
    dispatchWhisperPreview();
  }

  function closeWhisperListInlineEditor({ restoreFocus = false } = {}) {
    whisperListNameInput.hidden = true;
    whisperListNameNode.hidden = false;
    whisperListEditorMode = "";
    whisperListNameInput.value = "";
    whisperListNameInput.placeholder = "";
    whisperListNameInput.setCustomValidity("");
    if (restoreFocus) whisperListTrigger.focus({ preventScroll: true });
  }

  function openWhisperListInlineEditor(mode) {
    const list = selectedWhisperList();
    if (mode === "rename" && !list) return;
    whisperListEditorMode = mode;
    whisperListNameInput.value = mode === "rename" ? String(list?.name || "") : "";
    whisperListNameInput.placeholder = mode === "add"
      ? labelsForLanguage(normalizedPreferences().language).whisperListNewPlaceholder
      : "";
    whisperListNameInput.setCustomValidity("");
    whisperListNameNode.hidden = true;
    whisperListNameInput.hidden = false;
    whisperListTrigger.setAttribute("aria-disabled", "false");
    whisperListTrigger.tabIndex = 0;
    requestAnimationFrame(() => {
      whisperListNameInput.focus();
      whisperListNameInput.select();
    });
  }

  function commitWhisperListInlineEditor() {
    if (!whisperListStore || !whisperListEditorMode) return true;
    const mode = whisperListEditorMode;
    const current = selectedWhisperList();
    const value = whisperListNameInput.value.trim();
    if (mode === "rename" && (!value || value === String(current?.name || ""))) {
      closeWhisperListInlineEditor();
      return true;
    }
    try {
      let list;
      if (mode === "add") {
        list = whisperListStore.create(whisperListNameInput.value);
      } else {
        list = whisperListStore.rename(selectedWhisperListId, whisperListNameInput.value);
      }
      selectedWhisperListId = list.id;
      closeWhisperListInlineEditor();
      renderWhisperListControls();
      if (currentPage === "whispers") {
        if (typeof whisperUi?.selectEmbeddedList === "function") whisperUi.selectEmbeddedList(list.id);
        else mountWhisperSettingsEditor();
      }
      dispatchWhisperPreview();
      return true;
    } catch (error) {
      whisperListNameInput.setCustomValidity(
        error instanceof Error ? error.message : String(error),
      );
      whisperListNameInput.reportValidity();
      return false;
    }
  }

  function renderWhisperListControls(labels = labelsForLanguage(normalizedPreferences().language)) {
    const lists = whisperListsForSettings();
    const selected = selectedWhisperList(lists);
    const identity = typeof getIdentity === "function" ? (getIdentity() || {}) : {};
    const available = typeof isWhisperAvailable === "function"
      ? isWhisperAvailable()
      : Boolean(identity.connected);
    const nameNode = whisperSettingsPage.querySelector("[data-whisper-list-name]");
    const rename = whisperSettingsPage.querySelector("[data-whisper-list-rename]");
    const remove = whisperSettingsPage.querySelector("[data-whisper-list-delete]");
    const add = whisperSettingsPage.querySelector("[data-whisper-list-add]");
    const expand = whisperSettingsPage.querySelector("[data-whisper-list-expand]");
    nameNode.textContent = selected?.name || (available ? labels.whisperListEmpty : labels.whisperListsUnavailable);
    const unavailable = !available || lists.length === 0;
    whisperListTrigger.setAttribute("aria-disabled", String(unavailable));
    whisperListTrigger.tabIndex = unavailable ? -1 : 0;
    whisperListTrigger.title = unavailable
      ? labels.whisperListsUnavailable
      : labels.whisperListSelect;
    rename.hidden = !available || !selected;
    rename.disabled = rename.hidden;
    remove.disabled = !available || !selected;
    add.disabled = !available;
    expand.hidden = lists.length <= 1;
    expand.disabled = lists.length <= 1;
    renderWhisperListMenu(lists, labels);
    renderWhisperLivePreview(labels);
    renderWhisperHotkeyControls(labels);
  }

  function syncWhisperSettings(labels) {
    renderWhisperReceiveMode();
    renderWhisperListControls(labels);
  }

  let pendingOsHideWindowValue = "";
  let osHideWindowTextCanvas = null;

  function syncOsHideWindowWidth(root, labels) {
    const trigger = root.querySelector("[data-native-select-trigger]");
    const valueNode = root.querySelector("[data-native-select-value]");
    const iconNode = trigger?.querySelector("[data-native-select-icon]");
    if (!trigger || !valueNode || !iconNode) return;
    osHideWindowTextCanvas ||= document.createElement("canvas");
    const context = osHideWindowTextCanvas.getContext("2d");
    const textStyle = getComputedStyle(valueNode);
    const triggerStyle = getComputedStyle(trigger);
    const iconStyle = getComputedStyle(iconNode);
    if (context) context.font = textStyle.font;
    const horizontalChrome = [
      triggerStyle.paddingLeft,
      triggerStyle.paddingRight,
      triggerStyle.borderLeftWidth,
      triggerStyle.borderRightWidth,
      triggerStyle.columnGap,
      iconStyle.width,
    ].reduce((total, value) => total + (Number.parseFloat(value) || 0), 0);
    root.style.minWidth = hideWindowMinimumWidth(
      OS_HIDE_WINDOW_OPTIONS.map(option => {
        const text = optionLabel(option.value, labels);
        return context ? context.measureText(text).width : text.length * 8;
      }),
      horizontalChrome,
    ) + "px";
  }

  function setOsHideWindowMenuOpen(root, open, restoreFocus = false) {
    const trigger = root.querySelector("[data-native-select-trigger]");
    const menu = root.querySelector("[data-native-select-menu]");
    if (!trigger || !menu) return;
    menu.hidden = !open;
    if (open) {
      const triggerRect = trigger.getBoundingClientRect();
      const menuHeight = menu.getBoundingClientRect().height || 92;
      const availableBelow = window.innerHeight - triggerRect.bottom - 40;
      const availableAbove = triggerRect.top - 40;
      const opensAbove = menuHeight > availableBelow && availableAbove > availableBelow;
      menu.classList.toggle("is-above", opensAbove);
    } else {
      menu.classList.remove("is-above");
    }
    trigger.setAttribute("aria-expanded", String(open));
    if (!open && restoreFocus) trigger.focus({ preventScroll: true });
  }

  function closeOsHideWindowWarning(root, restoreFocus = false) {
    const warning = root.querySelector("[data-native-select-warning]");
    const confirm = root.querySelector("[data-native-select-warning-confirm]");
    const accept = root.querySelector("[data-native-select-warning-accept]");
    if (!warning) return;
    warning.hidden = true;
    if (confirm) confirm.checked = false;
    warning.querySelector(".ts-checkbox-background")?.classList.remove("checked");
    if (accept) accept.disabled = true;
    pendingOsHideWindowValue = "";
    if (restoreFocus) root.querySelector("[data-native-select-trigger]")?.focus({ preventScroll: true });
  }

  function showOsHideWindowWarning(root, value) {
    const warning = root.querySelector("[data-native-select-warning]");
    const confirm = root.querySelector("[data-native-select-warning-confirm]");
    const accept = root.querySelector("[data-native-select-warning-accept]");
    if (!warning) return;
    const trigger = root.querySelector("[data-native-select-trigger]");
    const triggerRect = trigger?.getBoundingClientRect();
    pendingOsHideWindowValue = value;
    setOsHideWindowMenuOpen(root, false);
    warning.hidden = false;
    if (triggerRect) {
      const warningRect = warning.getBoundingClientRect();
      const left = Math.max(
        8,
        Math.min(triggerRect.right - 200, window.innerWidth - warningRect.width - 8),
      );
      const top = Math.max(
        8,
        Math.min(triggerRect.y, window.innerHeight - warningRect.height - 8),
      );
      warning.style.left = left + "px";
      warning.style.top = top + "px";
    }
    if (confirm) confirm.checked = false;
    if (accept) accept.disabled = true;
    confirm?.focus({ preventScroll: true });
  }

  function syncOsHideWindowControl(prefs, labels) {
    const root = dialog.querySelector('[data-native-select="os-hide-window"]');
    if (!root) return;
    const value = SETTING_VALUES.hideWindowModes.includes(prefs[SETTING_KEYS.osHideWindow])
      ? prefs[SETTING_KEYS.osHideWindow] : SETTINGS_DEFAULTS[SETTING_KEYS.osHideWindow];
    const hidden = root.querySelector('input[name="' + SETTING_KEYS.osHideWindow + '"]');
    const trigger = root.querySelector("[data-native-select-trigger]");
    const valueNode = root.querySelector("[data-native-select-value]");
    const iconNode = root.querySelector("[data-native-select-icon]");
    const selectedOption = OS_HIDE_WINDOW_OPTIONS.find(option => option.value === value);
    if (hidden) hidden.value = value;
    if (valueNode) valueNode.textContent = optionLabel(value, labels);
    if (iconNode && selectedOption) iconNode.innerHTML = icon(selectedOption.icon);
    if (trigger) {
      trigger.setAttribute("aria-expanded", String(!root.querySelector("[data-native-select-menu]").hidden));
      trigger.setAttribute("aria-label", labels.osHideWindow + " " + optionLabel(value, labels));
    }
    root.querySelectorAll("[data-native-select-option]").forEach(option => {
      const selected = option.dataset.nativeSelectOption === value;
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-selected", String(selected));
      option.closest("[data-native-select-option-item]").hidden = selected;
      const optionIcon = root.querySelector(
        '[data-native-select-option-icon="' + option.dataset.nativeSelectOption + '"]',
      );
      const label = root.querySelector('[data-native-select-option-label="' + option.dataset.nativeSelectOption + '"]');
      const definition = OS_HIDE_WINDOW_OPTIONS.find(candidate =>
        candidate.value === option.dataset.nativeSelectOption);
      if (optionIcon && definition) optionIcon.innerHTML = icon(definition.icon);
      if (label) label.textContent = optionLabel(option.dataset.nativeSelectOption, labels);
    });
    syncOsHideWindowWidth(root, labels);
  }

  function appearanceSelectOptions(root, labels) {
    if (root.dataset.appearanceSelect === "language") {
      return INSTALLED_LANGUAGES.map(language => ({
        value: language.code,
        title: LANGUAGE_TITLES[language.code] || language.code,
        image: "/images/countries/" + language.country + ".svg",
      }));
    }
    return SIDEBAR_ICON_OPTIONS.map(option => ({
      value: option.value,
      title: labels[option.label] || option.label,
      image: option.image,
    }));
  }

  function setAppearanceSelectMenuOpen(root, open, restoreFocus = false) {
    const trigger = root?.querySelector("[data-appearance-select-trigger]");
    const menu = root?.querySelector("[data-appearance-select-menu]");
    if (!trigger || !menu) return;
    menu.hidden = !open;
    trigger.classList.toggle("multiselect--active", open);
    trigger.setAttribute("aria-expanded", String(open));
    if (!open && restoreFocus) trigger.focus({ preventScroll: true });
  }

  function closeAppearanceSelectMenus(except = null) {
    dialog.querySelectorAll("[data-appearance-select]").forEach(root => {
      if (root !== except) setAppearanceSelectMenuOpen(root, false);
    });
  }

  function closeLanguageRestartDialog({ restoreFocus = true } = {}) {
    if (!languageRestartPopup || languageRestartPopup.hidden) {
      languageRestartTrigger = null;
      languageRestartPending = false;
      return;
    }
    const trigger = languageRestartTrigger;
    languageRestartPopup.hidden = true;
    languageRestartTrigger = null;
    languageRestartPending = false;
    if (restoreFocus) {
      requestAnimationFrame(() => trigger?.focus({ preventScroll: true }));
    }
  }

  function openLanguageRestartDialog(trigger, labels) {
    if (!languageRestartPopup || !trigger || !labels) return;
    languageRestartTrigger = trigger;
    languageRestartPending = false;
    languageRestartCancelLabel.textContent = labels.cancel || "";
    languageRestartTitle.textContent = labels.warningTitle || "";
    languageRestartSubtitle.textContent = labels.languageRestartPrompt || "";
    languageRestartConfirmLabel.textContent = labels.confirm || "";
    languageRestartPopup.hidden = false;
    requestAnimationFrame(() => {
      if (languageRestartPopup.hidden) return;
      const triggerRect = trigger.getBoundingClientRect();
      const popupRect = languageRestartPopup.getBoundingClientRect();
      const maxLeft = Math.max(4, window.innerWidth - popupRect.width - 4);
      const maxTop = Math.max(4, window.innerHeight - popupRect.height - 4);
      const left = Math.min(maxLeft, Math.max(4, triggerRect.right - 200));
      const top = Math.min(maxTop, Math.max(4, triggerRect.top));
      languageRestartPopup.style.left = `${left}px`;
      languageRestartPopup.style.top = `${top}px`;
      languageRestartCancel.focus({ preventScroll: true });
    });
  }

  function confirmLanguageRestart() {
    if (!languageRestartPopup || languageRestartPopup.hidden || languageRestartPending) return;
    languageRestartPending = true;
    closeLanguageRestartDialog({ restoreFocus: false });
    window.location.reload();
  }

  function selectedUserTheme(prefs = normalizedPreferences()) {
    return resolveUserTheme(userThemeRegistry, prefs.userStyleId);
  }

  function userThemeCard(theme, selected) {
    return '<button type="button" class="ts-user-style-card' +
      (selected ? " ts-user-style-current" : "") + '" data-user-theme-id="' +
      escapeUserThemeMarkup(theme.id) + '" role="option" aria-selected="' +
      String(selected) + '">' +
      '<span class="ts-user-style-name">' + escapeUserThemeMarkup(theme.name) + '</span>' +
      '<span class="ts-user-style-preview">' +
        (theme.image
          ? '<img src="' + escapeUserThemeMarkup(theme.image) + '" alt="">'
          : '<span class="settings-user-style-placeholder" aria-hidden="true"></span>') +
      '</span></button>';
  }

  function userThemeExtensionCard(extension, selected) {
    return '<button type="button" class="ts-user-style-extension' +
      (selected ? " ts-user-style-current" : "") + '" data-user-theme-extension-id="' +
      escapeUserThemeMarkup(extension.identifier) + '" aria-pressed="' + String(selected) + '">' +
      '<span class="ts-user-style-name">' + escapeUserThemeMarkup(extension.name) + '</span>' +
      '<span class="ts-user-style-preview">' +
        (extension.image
          ? '<img src="' + escapeUserThemeMarkup(extension.image) + '" alt="">'
          : '<span class="settings-user-style-placeholder" aria-hidden="true"></span>') +
      '</span></button>';
  }

  function renderUserThemePicker(prefs, labels) {
    const picker = dialog.querySelector("[data-user-style-picker]");
    const content = picker?.querySelector("[data-user-theme-content]");
    const status = picker?.querySelector("[data-user-theme-status]");
    if (!picker || !content || !status) return;
    if (userThemeSelectedExtension &&
        !userThemeRegistry.extensions.some(extension =>
          extension.identifier === userThemeSelectedExtension)) {
      userThemeSelectedExtension = "";
    }
    const selectedTheme = selectedUserTheme(prefs);
    if (!userThemeSelectedExtension && selectedTheme) {
      userThemeSelectedExtension = selectedTheme.extensionIdentifier;
    }
    userThemeSelectedExtension ||= userThemeRegistry.extensions[0]?.identifier || "";
    const selectedExtension = userThemeRegistry.extensions.find(extension =>
      extension.identifier === userThemeSelectedExtension);
    const statusText = userThemeStatus || (userThemeLoading ? labels.themeLoading : "");

    if (userThemeLoading) {
      content.innerHTML = '<div class="settings-user-style-empty"><p>' +
        escapeUserThemeMarkup(labels.themeLoading) + '</p></div>';
    } else if (userThemeRegistry.extensions.length === 0) {
      content.innerHTML = '<div class="settings-user-style-empty" role="status">' +
        '<p>' + escapeUserThemeMarkup(labels.noThemes) + '</p>' +
        '<button type="button" class="settings-copy-button" data-theme-directory>' +
          escapeUserThemeMarkup(labels.openThemeDirectory) +
        '</button></div>';
    } else {
      content.innerHTML =
        '<div class="ts-user-style-cards" role="listbox" aria-label="' +
          escapeUserThemeMarkup(labels.userTheme) + '">' +
          userThemeRegistry.extensions.map(extension =>
            userThemeExtensionCard(extension, extension.identifier === userThemeSelectedExtension)
          ).join("") +
        '</div>' +
        (selectedExtension
          ? '<div class="ts-user-style-cards ts-user-style-expanded" role="listbox" aria-label="' +
              escapeUserThemeMarkup(selectedExtension.name) + '">' +
              selectedExtension.themes.map(theme =>
                userThemeCard(theme, selectedTheme?.id === theme.id)
              ).join("") +
            '</div>'
          : '<p class="settings-user-style-hint">' +
              escapeUserThemeMarkup(labels.chooseThemeAbove) + '</p>');
    }
    status.textContent = statusText;
    status.dataset.tone = userThemeStatusIsError ? "error" : "success";
  }

  async function refreshUserThemeRegistry(force, prefs = normalizedPreferences(), labels = labelsForLanguage(prefs.language)) {
    const requestId = ++userThemeRequestId;
    userThemeLoading = true;
    userThemeStatus = "";
    userThemeStatusIsError = false;
    renderUserThemePicker(prefs, labels);
    try {
      const registry = await loadUserThemeRegistry({ force });
      if (requestId !== userThemeRequestId) return;
      userThemeRegistry = registry;
      await onUserThemeRegistryRefreshed?.(registry);
      if (requestId !== userThemeRequestId) return;
    } catch (error) {
      if (requestId !== userThemeRequestId) return;
      userThemeStatus = labels.themeLoadFailed;
      userThemeStatusIsError = true;
      console.error("Unable to load user themes:", error);
    } finally {
      if (requestId === userThemeRequestId) {
        userThemeLoading = false;
        const currentPreferences = normalizedPreferences();
        renderUserThemePicker(
          currentPreferences,
          labelsForLanguage(currentPreferences.language),
        );
      }
    }
  }

  async function selectUserTheme(styleId) {
    const revision = ++userThemeSelectionRevision;
    const prefs = normalizedPreferences();
    const labels = labelsForLanguage(prefs.language);
    try {
      let applied;
      if (prefs.userStyleEnabled) {
        applied = await write("userStyleId", styleId);
      } else {
        write("userStyleId", styleId);
        applied = await write("userStyleEnabled", true);
      }
      if (revision !== userThemeSelectionRevision) return;
      if (!applied) throw new Error("The selected user theme is unavailable");
      userThemeStatus = labels.themeApplied;
      userThemeStatusIsError = false;
    } catch (error) {
      if (revision !== userThemeSelectionRevision) return;
      userThemeStatus = labels.themeApplyFailed;
      userThemeStatusIsError = true;
      console.error("Unable to apply user theme:", error);
    }
    sync();
  }

  async function setUserThemeEnabled(enabled) {
    const revision = ++userThemeSelectionRevision;
    const prefs = normalizedPreferences();
    const labels = labelsForLanguage(prefs.language);
    userThemeStatus = "";
    userThemeStatusIsError = false;
    if (!enabled) {
      await write("userStyleEnabled", false);
      if (revision !== userThemeSelectionRevision) return;
      sync();
      return;
    }
    if (prefs.userStyleId) {
      const applied = await write("userStyleEnabled", true);
      if (revision !== userThemeSelectionRevision) return;
      if (!applied) {
        userThemeStatus = labels.themeApplyFailed;
        userThemeStatusIsError = true;
      }
    } else {
      await write("userStyleEnabled", true);
      if (revision !== userThemeSelectionRevision) return;
      const enabledPreferences = normalizedPreferences();
      await refreshUserThemeRegistry(
        false,
        enabledPreferences,
        labelsForLanguage(enabledPreferences.language),
      );
      if (revision !== userThemeSelectionRevision) return;
    }
    sync();
  }

  function handleUserThemeRuntimeState(event) {
    const detail = event.detail || {};
    const prefs = normalizedPreferences();
    if (detail.status === "disabled") {
      userThemeStatus = "";
      userThemeStatusIsError = false;
      sync();
      return;
    }
    if (detail.styleId && detail.styleId !== String(prefs.userStyleId || "")) return;
    const labels = labelsForLanguage(prefs.language);
    if (detail.status === "error") {
      userThemeStatus = labels.themeApplyFailed;
      userThemeStatusIsError = true;
    } else if (detail.status === "applied") {
      userThemeStatus = labels.themeApplied;
      userThemeStatusIsError = false;
    }
    renderUserThemePicker(prefs, labels);
  }

  function syncAppearanceSettings(prefs, labels) {
    dialog.querySelectorAll("[data-appearance-select]").forEach(root => {
      const options = appearanceSelectOptions(root, labels);
      const requested = root.dataset.appearanceSelect === "language"
        ? normalizeLanguage(prefs.language)
        : normalizeSidebarIconViewMode(prefs.sidebarIconViewMode);
      const selected = options.find(option => String(option.value) === String(requested)) || options[0];
      const hidden = root.querySelector('input[name="' + root.dataset.appearanceSelect + '"]');
      const trigger = root.querySelector("[data-appearance-select-trigger]");
      const selectedImage = root.querySelector("[data-appearance-selected-image]");
      const selectedTitle = root.querySelector("[data-appearance-selected-title]");
      if (hidden) hidden.value = selected.value;
      if (selectedImage) selectedImage.src = selected.image;
      if (selectedTitle) selectedTitle.textContent = selected.title;
      trigger?.setAttribute(
        "aria-label",
        (labels[root.dataset.appearanceSelect === "language" ? "language" : "sidebarIconMode"] || "") +
          " " + selected.title,
      );
      root.querySelectorAll("[data-appearance-option]").forEach(option => {
        const definition = options.find(candidate =>
          String(candidate.value) === option.dataset.appearanceOption);
        const title = option.querySelector(".option__title");
        if (definition && title) title.textContent = definition.title;
        const isSelected = String(option.dataset.appearanceOption) === String(selected.value);
        option.classList.toggle("is-selected", isSelected);
        option.setAttribute("aria-selected", String(isSelected));
        const item = option.closest("[data-appearance-option-item]");
        if (item) item.hidden = isSelected;
      });
    });

    const userThemeToggle = dialog.querySelector('input[name="userStyleEnabled"]');
    const userStylePicker = dialog.querySelector("[data-user-style-picker]");
    if (userThemeToggle) {
      userThemeToggle.checked = Boolean(prefs.userStyleEnabled);
      userThemeToggle.disabled = false;
    }
    if (userStylePicker) {
      userStylePicker.hidden = !prefs.userStyleEnabled;
      if (prefs.userStyleEnabled) {
        renderUserThemePicker(prefs, labels);
      }
    }
    const warning = dialog.querySelector("[data-language-restart-warning]");
    if (warning) {
      warning.hidden = !languageWillChange(prefs.language, navigator.language);
    }
  }

  function sync() {
    const prefs = normalizedPreferences();
    const labels = labelsForLanguage(prefs.language);
    accountSettings.sync(labels);
    if (!NATIVE_LOCALE_CACHE.has(prefs.language) && locatingNativeLocale !== prefs.language) {
      locatingNativeLocale = prefs.language;
      void ensureNativeLocale(prefs.language).then(() => {
        locatingNativeLocale = "";
        if (normalizedPreferences().language === prefs.language) sync();
      });
    }
    keybindSettings.sync();
    syncChatSettings(labels);
    dialog.querySelectorAll("[data-copy]").forEach(node => {
      const textLabels = node.dataset.copyLanguage === "en" ? copy.en : labels;
      node.textContent = textLabels[node.dataset.copy] || "";
    });
    dialog.querySelectorAll("[data-label-copy]").forEach(node => {
      node.setAttribute("aria-label", labels[node.dataset.labelCopy] || node.dataset.labelCopy);
    });
    dialog.querySelectorAll("[data-title-copy]").forEach(node => {
      node.title = labels[node.dataset.titleCopy] || node.dataset.titleCopy;
    });
    syncRemoteAppsSettings(labels);
    dialog.querySelectorAll("[data-setting-label]").forEach(node => {
      node.setAttribute("aria-label", labels[node.dataset.settingLabel]);
      node.title = labels[node.dataset.settingLabel];
    });
    dialog.querySelectorAll("[data-setting-label-aria]").forEach(node => {
      node.setAttribute("aria-label", labels[node.dataset.settingLabelAria]);
    });
    document.querySelectorAll("[data-open-settings]").forEach(button => {
      button.title = labels.settings;
      button.setAttribute("aria-label", labels.settings);
    });
    for (const control of controls) {
      if (control.matches?.("[data-ts-input-number]")) {
        const state = transferNumberStates.get(control);
        if (state?.dirty) {
          renderTransferNumberDraft(control);
          updateTransferNumberButtons(control);
          continue;
        }
        setTransferNumberDraft(
          control,
          formatTransferNumber(Number(prefs[control.name]), Number(control.step)),
        );
        control.setAttribute("aria-valuenow", control.value);
        control.classList.remove("tsv-invalid");
        control.setAttribute("aria-invalid", "false");
        continue;
      }
      if (control.matches?.("[data-audio-device-role]")) continue;
      if (control.type === "radio") control.checked = String(prefs[control.name]) === control.value;
      else if (control.type === "checkbox") control.checked = prefs[control.name] === true;
      else control.value = prefs[control.name] ?? "";
      if (control.type === "range") {
        updateRangeOutput(control);
      }
      if (control.tagName === "SELECT") {
        for (const option of control.options || []) option.textContent = optionLabel(option.value, labels);
      }
    }
    syncToggleDescriptions(labels);
    syncAudioSettings();
    syncIgnoredUsers(labels);
    renderMarkdownHelp(prefs.language);
    renderTrustedHosts(labels);
    syncNotificationSettings(prefs);
    syncSystemNotificationDescriptions(labels);
    syncTransferSettings(prefs, labels);
    syncWhisperSettings(labels);
    videoSettings.sync();
    syncOsHideWindowControl(prefs, labels);
    syncAppearanceSettings(prefs, labels);
    syncActiveChoices();
    updateIdentity(labels);
    updateAbout(prefs);
    persistNativeNotificationBlobs(prefs);
    selectPage(currentPage, { refreshProcessingStatus: false });
  }

  function refreshUserThemesForAppearance() {
    const prefs = normalizedPreferences();
    if (currentPage !== "appearance" ||
        userThemeLoading) {
      return;
    }
    void refreshUserThemeRegistry(
      false,
      prefs,
      labelsForLanguage(prefs.language),
    );
  }

  function commitControl(control, { confirmed = false } = {}) {
    if (!control) return;
    if (control.matches?.("[data-ts-input-number]")) {
      commitTransferNumber(control);
      return;
    }
    if (transferPage.contains(control)) {
      if (control.name.endsWith("RateEnabled")) {
        const key = control.name.slice(0, -"Enabled".length);
        setTransfer(key, control.checked ? lastLimits[key] : 0);
      } else if (Object.hasOwn(TRANSFER_DEFAULTS, control.name)) {
        const value = control.type === "checkbox" ? control.checked : control.value;
        if (value === "" || (control.name.endsWith("Rate") && Number(value) < 1)) sync();
        else setTransfer(control.name, value);
      }
      return;
    }
    const previousValue = normalizedPreferences()[control.name];
    const value = control.type === "checkbox" ? control.checked : control.value;
    if (control.name === SETTING_KEYS.echoCancellation && value === true) {
      audioEchoCancellationUnavailable = false;
      updateAudioEchoCancellationWarning();
    }
    if (!confirmed && control.name === SETTING_KEYS.osHideWindow &&
        hideWindowModeRequiresConfirmation(value)) {
      const root = dialog.querySelector('[data-native-select="os-hide-window"]');
      if (root) showOsHideWindowWarning(root, value);
      return;
    }
    if (control.matches("[data-audio-device-role]")) {
      const role = audioDeviceRoleForControl(control);
      ensureAudioDevices().setSelected(
        role,
        value === "browser_default" ? "" : value,
        control.dataset.audioDeviceName || "",
      );
    }
    transientOverrides.set(control.name, value);
    try {
      if (control.name === SETTING_KEYS.osHideWindow) {
        const hideWindowPreferences = hideWindowPreferencesFromMode(value);
        transientOverrides.set(
          SETTING_KEYS.osMinimizeToTray,
          hideWindowPreferences.minimizeToTray,
        );
        transientOverrides.set(
          SETTING_KEYS.osIgnoreExitRequest,
          hideWindowPreferences.ignoreExitRequest,
        );
        write(SETTING_KEYS.osMinimizeToTray, hideWindowPreferences.minimizeToTray);
        write(SETTING_KEYS.osIgnoreExitRequest, hideWindowPreferences.ignoreExitRequest);
      } else {
        write(control.name, value);
      }
    } catch (error) {
      console.error("Unable to apply setting:", control.name, error);
    }
    persistAudioSetting(control.name, value);
    if (previousValue !== value) flashAudioFlow(control.name);
    sync();
    window.dispatchEvent(new CustomEvent(SETTINGS_CHANGE_EVENT, {
      detail: { key: control.name, value, previousValue, source: "settings" },
    }));
  }

  function commitStandaloneSetting(name, value) {
    const previousValue = normalizedPreferences()[name];
    if (previousValue === value) return;
    transientOverrides.set(name, value);
    try {
      write(name, value);
    } catch (error) {
      console.error("Unable to apply setting:", name, error);
      return;
    }
    sync();
    window.dispatchEvent(new CustomEvent(SETTINGS_CHANGE_EVENT, {
      detail: { key: name, value, previousValue, source: "settings" },
    }));
  }

  dialog.addEventListener("input", event => {
    const portInput = event.target.closest("[data-remote-apps-port]");
    if (!portInput) return;
    const labels = labelsForLanguage(normalizedPreferences().language);
    if (!remoteAppsPortIsValid(portInput.value)) {
      setRemoteAppsError(labels, "remoteAppsInvalidPort");
      return;
    }
    const port = Number(portInput.value);
    if (port === remoteAppsState.port) {
      setRemoteAppsError(labels);
      return;
    }
    remoteAppsState = normalizeRemoteAppsSettings({
      ...remoteAppsState,
      port,
      failedToStart: false,
    });
    remoteAppsErrorKey = writeRemoteAppsSettings(remoteAppsState, remoteAppsStorage)
      ? ""
      : "remoteAppsStorageError";
    updateRemoteAppsError(labels);
  });

  dialog.addEventListener("change", event => {
    const remoteAppsToggle = event.target.closest("[data-remote-apps-enabled]");
    if (remoteAppsToggle) {
      commitRemoteAppsSettings({ enabled: remoteAppsToggle.checked });
      return;
    }
    const remoteAppsPortInput = event.target.closest("[data-remote-apps-port]");
    if (remoteAppsPortInput) {
      const labels = labelsForLanguage(normalizedPreferences().language);
      if (!remoteAppsPortIsValid(remoteAppsPortInput.value)) {
        setRemoteAppsError(labels, "remoteAppsInvalidPort");
        return;
      }
      commitRemoteAppsSettings({ port: Number(remoteAppsPortInput.value) });
      return;
    }
    const remoteAppToggle = event.target.closest("[data-remote-apps-app-toggle]");
    if (remoteAppToggle) {
      const identifier = remoteAppToggle.dataset.remoteAppsAppToggle;
      commitRemoteAppsSettings({
        apps: remoteAppsState.apps.map(item =>
          item.identifier === identifier
            ? { ...item, allowed: remoteAppToggle.checked }
            : item),
      });
      return;
    }
    const identityNickname = event.target.closest("[data-settings-identity-nickname]");
    if (identityNickname) {
      const { current } = identityView(labelsForLanguage(normalizedPreferences().language));
      if (current?.uuid) {
        void invokeIdentityAction(
          setIdentityNickname,
          current.uuid,
          identityNickname.value,
          current.phoneticNickname || "",
        ).then(changed => {
          if (changed) setIdentityStatus("");
          sync();
        });
      }
      return;
    }
    const identityPhonetic = event.target.closest("[data-settings-identity-phonetic]");
    if (identityPhonetic) {
      const { current } = identityView(labelsForLanguage(normalizedPreferences().language));
      if (current?.uuid) {
        void invokeIdentityAction(
          setIdentityNickname,
          current.uuid,
          current.nickname || "",
          identityPhonetic.value,
        ).then(changed => {
          if (changed) setIdentityStatus("");
          sync();
        });
      }
      return;
    }
    const identityImportFile = event.target.closest("[data-settings-identity-import-file]");
    if (identityImportFile) {
      const labels = labelsForLanguage(normalizedPreferences().language);
      const file = identityImportFile.files?.[0];
      identityImportFile.value = "";
      if (!file || file.size > 1024 * 1024) {
        setIdentityStatus(labels.identityImportFailed, true);
        return;
      }
      void file.text()
        .then(serialized => invokeIdentityAction(importIdentity, serialized))
        .then(imported => {
          setIdentityStatus(
            imported ? labels.identityImportSucceeded : labels.identityImportFailed,
            !imported,
          );
          sync();
        })
        .catch(() => setIdentityStatus(labels.identityImportFailed, true));
      return;
    }
    const identityTarget = event.target.closest("[data-settings-identity-target]");
    if (identityTarget) {
      const target = normalizedIdentityTarget(identityTarget.value);
      identityTarget.value = String(target);
      identityTarget.setAttribute("aria-valuenow", String(target));
      setIdentityTarget?.(target);
      sync();
      return;
    }
    const whisperReceiveChoice = event.target.closest(
      "[data-whisper-receive-mode-value]",
    );
    if (whisperReceiveChoice) {
      applyWhisperReceiveMode(whisperReceiveChoice.value);
      return;
    }
    const warningConfirm = event.target.closest("[data-native-select-warning-confirm]");
    if (warningConfirm) {
      const accept = warningConfirm.closest("[data-native-select-warning]")
        ?.querySelector("[data-native-select-warning-accept]");
      warningConfirm.closest(".ts-checkbox")
        ?.querySelector(".ts-checkbox-background")
        ?.classList.toggle("checked", warningConfirm.checked);
      if (accept) accept.disabled = !warningConfirm.checked;
      return;
    }
    const toggleWrapper = event.target.closest("[data-ts-toggle-wrapper]");
    if (
      toggleWrapper &&
      !event.target.matches("input[type=checkbox]") &&
      !event.target.closest("label, button, a, select, textarea")
    ) {
      const toggle = toggleWrapper.querySelector("input[type=checkbox]");
      if (toggle && !toggle.disabled) toggle.click();
      return;
    }
    const control = event.target.closest("input[name], select[name]");
    if (control?.name === "userStyleEnabled") {
      void setUserThemeEnabled(control.checked);
      return;
    }
    commitControl(control);
  });

  dialog.addEventListener("submit", event => {
    const editor = event.target.closest("[data-settings-identity-editor]");
    if (!editor) return;
    event.preventDefault();
    const labels = labelsForLanguage(normalizedPreferences().language);
    const input = editor.querySelector("[data-settings-identity-editor-input]");
    const name = String(input?.value || "").trim().slice(0, 80);
    if (!name) {
      setIdentityStatus(labels.identityNameRequired, true);
      input?.focus({ preventScroll: true });
      return;
    }
    const mode = identityEditorMode;
    const { current } = identityView(labels);
    identityEditorMode = "";
    void invokeIdentityAction(
      mode === "add" ? addIdentity : renameIdentity,
      mode === "add" ? name : current?.uuid,
      mode === "add" ? undefined : name,
    ).then(changed => {
      if (!changed) return;
      editor.hidden = true;
      setIdentityStatus(mode === "add" ? labels.identityAdded : "");
      sync();
    });
  });

  dialog.addEventListener("keydown", event => {
    if (!languageRestartPopup.hidden) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeLanguageRestartDialog();
        return;
      }
      if (event.key === "Tab") {
        const buttons = [languageRestartCancel, languageRestartConfirm];
        const index = buttons.indexOf(document.activeElement);
        if (index !== -1) {
          event.preventDefault();
          const next = event.shiftKey
            ? buttons[(index - 1 + buttons.length) % buttons.length]
            : buttons[(index + 1) % buttons.length];
          next.focus({ preventScroll: true });
          return;
        }
      }
    }
    const tsvButton = event.target.closest(
      "[data-settings-identity-target-step], [data-settings-identity-improve]",
    );
    if (tsvButton && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      if (tsvButton.getAttribute("aria-disabled") !== "true") tsvButton.click();
      return;
    }
    if (event.key === "Escape" && identityEditorMode) {
      const labels = labelsForLanguage(normalizedPreferences().language);
      event.preventDefault();
      identityEditorMode = "";
      const editor = dialog.querySelector("[data-settings-identity-editor]");
      if (editor) editor.hidden = true;
      requestAnimationFrame(() => dialog.querySelector("[data-settings-identity-picker-toggle]")
        ?.focus({ preventScroll: true }));
      setIdentityStatus("");
      return;
    }
    if (event.key === "Escape" && identityPickerOpen) {
      event.preventDefault();
      closeIdentityPicker({ restoreFocus: true });
      return;
    }
    if (event.key === "Escape") {
      const confirm = dialog.querySelector("[data-settings-identity-delete-confirm]");
      if (confirm && !confirm.hidden) {
        event.preventDefault();
        closeIdentityDeleteConfirm();
        return;
      }
    }
    const pickerItem = event.target.closest(".settings-identity-picker-item");
    if (identityPickerOpen && pickerItem &&
        ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const items = [...dialog.querySelectorAll(".settings-identity-picker-item")];
      const currentIndex = items.indexOf(pickerItem);
      const nextIndex = event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : event.key === "ArrowDown"
            ? Math.min(items.length - 1, currentIndex + 1)
            : Math.max(0, currentIndex - 1);
      items[nextIndex]?.focus({ preventScroll: true });
      return;
    }
    if (event.key === "Enter" &&
        (event.target.matches("[data-settings-identity-nickname]") ||
         event.target.matches("[data-settings-identity-phonetic]"))) {
      event.preventDefault();
      event.target.blur();
    }
  });

  dialog.addEventListener("focusin", event => {
    const input = event.target.closest("[data-ts-input-number]");
    if (!input) return;
    const state = transferNumberState(input);
    state.focusStart = input.value;
    state.draft = input.value;
  });

  dialog.addEventListener("focusout", event => {
    const input = event.target.closest("[data-ts-input-number]");
    if (input) commitTransferNumber(input);
  });

  dialog.addEventListener("click", async event => {
    const labels = labelsForLanguage(normalizedPreferences().language);
    const remoteAppsDocumentation = event.target.closest("[data-remote-apps-documentation]");
    if (remoteAppsDocumentation) {
      event.preventDefault();
      const opened = window.open(
        REMOTE_APPS_DOCUMENTATION_URL,
        "_blank",
        "noopener,noreferrer",
      );
      if (opened) opened.opener = null;
      return;
    }
    const remoteAppsPermissionAction =
      event.target.closest("[data-remote-apps-permission-action]");
    if (remoteAppsPermissionAction) {
      resolveRemoteAppsPermission(
        remoteAppsPermissionAction.dataset.remoteAppsIdentifier,
        remoteAppsPermissionAction.dataset.remoteAppsPermissionAction === "allow",
      );
      return;
    }
    const remoteAppsRemove = event.target.closest("[data-remote-apps-remove]");
    if (remoteAppsRemove) {
      commitRemoteAppsSettings({
        apps: remoteAppsState.apps.filter(
          item => item.identifier !== remoteAppsRemove.dataset.remoteAppsRemove,
        ),
      });
      return;
    }
    const settingToggle = event.target.closest("[data-ts-toggle-wrapper]");
    if (settingToggle) {
      const control = settingToggle.querySelector("input[type=checkbox]");
      if (control && event.target !== control) {
        event.preventDefault();
        control.click();
      }
      return;
    }
    const nativeSettingSegment = event.target.closest("[data-segmented-setting]");
    if (nativeSettingSegment) {
      event.preventDefault();
      commitStandaloneSetting(
        nativeSettingSegment.dataset.segmentedSetting,
        nativeSettingSegment.dataset.segmentedValue,
      );
      return;
    }
    const settingSegment = event.target.closest("[data-segmented-choice]");
    if (settingSegment) {
      const control = settingSegment.querySelector("input[type=radio]");
      if (control && event.target !== control) {
        event.preventDefault();
        control.click();
      }
      return;
    }
    if (event.target.closest("[data-language-restart-cancel]")) {
      closeLanguageRestartDialog();
      return;
    }
    if (event.target.closest("[data-language-restart-confirm]")) {
      confirmLanguageRestart();
      return;
    }
    if (!languageRestartPopup.hidden &&
        !event.target.closest("[data-language-restart-dialog]")) {
      closeLanguageRestartDialog();
    }
    const identityState = identityView(labels);
    const currentIdentity = identityState.current;
    if (!event.target.closest(".settings-identity-selection")) closeIdentityPicker();
    const deleteConfirm = dialog.querySelector("[data-settings-identity-delete-confirm]");
    if (deleteConfirm && !deleteConfirm.hidden &&
        !event.target.closest("[data-settings-identity-delete-confirm]")) {
      closeIdentityDeleteConfirm();
    }

    const identityPickerToggle = event.target.closest("[data-settings-identity-picker-toggle]");
    if (identityPickerToggle) {
      if (identityState.identities.length > 1) {
        identityPickerOpen = !identityPickerOpen;
        updateIdentity(labels);
        if (identityPickerOpen) {
          requestAnimationFrame(() => dialog.querySelector(
            '.settings-identity-picker-item[aria-selected="true"]',
          )?.focus({ preventScroll: true }));
        }
      }
      return;
    }
    if (event.target.closest("[data-settings-identity-name-submit]")) {
      const activeInput = identityPhoneticVisible
        ? dialog.querySelector("[data-settings-identity-phonetic]")
        : dialog.querySelector("[data-settings-identity-nickname]");
      activeInput?.blur();
      return;
    }
    if (event.target.closest("[data-settings-identity-phonetic-reveal]")) {
      setIdentityPhoneticVisible(!identityPhoneticVisible);
      return;
    }
    const identityPickerItem = event.target.closest("[data-identity-uuid]");
    if (identityPickerItem) {
      const selected = await invokeIdentityAction(selectIdentity, identityPickerItem.dataset.identityUuid);
      if (selected) {
        closeIdentityPicker({ restoreFocus: true });
        setIdentityStatus("");
        sync();
        void refreshIdentityStatus?.();
      }
      return;
    }
    if (event.target.closest("[data-settings-identity-rename]")) {
      closeIdentityPicker();
      setIdentityStatus("");
      setIdentityEditor("rename", currentIdentity, labels);
      return;
    }
    if (event.target.closest("[data-settings-identity-add]")) {
      closeIdentityPicker();
      setIdentityStatus("");
      setIdentityEditor("add", currentIdentity, labels);
      return;
    }
    if (event.target.closest("[data-settings-identity-editor-cancel]")) {
      identityEditorMode = "";
      const editor = dialog.querySelector("[data-settings-identity-editor]");
      if (editor) editor.hidden = true;
      setIdentityStatus("");
      return;
    }
    if (event.target.closest("[data-settings-identity-make-default]")) {
      const changed = await invokeIdentityAction(makeIdentityDefault, currentIdentity?.uuid);
      setIdentityStatus(
        changed ? labels.identityDefaultChanged : labels.identityDefaultFailed,
        !changed,
      );
      sync();
      return;
    }
    if (event.target.closest("[data-settings-identity-remove]")) {
      if (!currentIdentity?.uuid) return;
      pendingIdentityDeleteUuid = currentIdentity.uuid;
      const confirm = dialog.querySelector("[data-settings-identity-delete-confirm]");
      const copy = dialog.querySelector("[data-settings-identity-delete-copy]");
      if (copy) copy.textContent = labels.identityDeleteWarning;
      if (confirm) confirm.hidden = false;
      requestAnimationFrame(() => dialog.querySelector("[data-settings-identity-delete-cancel]")
        ?.focus({ preventScroll: true }));
      return;
    }
    if (event.target.closest("[data-settings-identity-delete-cancel]")) {
      closeIdentityDeleteConfirm();
      return;
    }
    if (event.target.closest("[data-settings-identity-delete-accept]")) {
      const uuid = pendingIdentityDeleteUuid;
      const changed = await invokeIdentityAction(deleteIdentity, uuid);
      closeIdentityDeleteConfirm({ restoreFocus: false });
      setIdentityStatus(changed ? labels.identityRemoved : "", !changed);
      sync();
      return;
    }
    if (event.target.closest("[data-settings-identity-import]")) {
      setIdentityStatus("");
      dialog.querySelector("[data-settings-identity-import-file]")?.click();
      return;
    }
    const identityTargetStep = event.target.closest("[data-settings-identity-target-step]");
    if (identityTargetStep) {
      if (identityTargetStep.getAttribute("aria-disabled") === "true") return;
      const input = dialog.querySelector("[data-settings-identity-target]");
      if (!input) return;
      const step = Number(identityTargetStep.dataset.settingsIdentityTargetStep || 0);
      const target = normalizedIdentityTarget(Number(input.value || 0) + step);
      input.value = String(target);
      input.setAttribute("aria-valuenow", String(target));
      setIdentityTarget?.(target);
      sync();
      return;
    }
    const identityImprove = event.target.closest("[data-settings-identity-improve]");
    if (identityImprove) {
      if (identityImprove.getAttribute("aria-disabled") === "true") return;
      const identity = typeof getIdentity === "function" ? (getIdentity() || {}) : {};
      if (identity.improving) {
        cancelIdentityImprove?.();
      } else {
        const input = dialog.querySelector("[data-settings-identity-target]");
        const target = normalizedIdentityTarget(input?.value);
        if (input) input.value = String(target);
        improveIdentity?.(target);
      }
      sync();
      return;
    }
    const themeChoice = event.target.closest("[data-theme-choice]");
    if (themeChoice) {
      commitStandaloneSetting("theme", themeChoice.dataset.themeChoice);
      return;
    }
    const appearanceTrigger = event.target.closest("[data-appearance-select-trigger]");
    if (appearanceTrigger) {
      const root = appearanceTrigger.closest("[data-appearance-select]");
      const menu = root.querySelector("[data-appearance-select-menu]");
      closeAppearanceSelectMenus(root);
      setAppearanceSelectMenuOpen(root, menu.hidden);
      if (!menu.hidden) {
        const selected = menu.querySelector('[data-appearance-option-item]:not([hidden]) [data-appearance-option]') ||
          menu.querySelector("[data-appearance-option]");
        selected?.focus({ preventScroll: true });
      }
      return;
    }
    const appearanceOption = event.target.closest("[data-appearance-option]");
    if (appearanceOption) {
      const root = appearanceOption.closest("[data-appearance-select]");
      const hidden = root.querySelector('input[name="' + root.dataset.appearanceSelect + '"]');
      const value = appearanceOption.dataset.appearanceOption;
      const labels = labelsForLanguage(normalizedPreferences().language);
      setAppearanceSelectMenuOpen(root, false);
      if (!hidden || value === hidden.value) {
        root.querySelector("[data-appearance-select-trigger]")?.focus({ preventScroll: true });
        return;
      }
      hidden.value = value;
      commitControl(hidden);
      const trigger = root.querySelector("[data-appearance-select-trigger]");
      if (root.dataset.appearanceSelect === "language" &&
          languageRequiresRestartDialog(value, navigator.language)) {
        openLanguageRestartDialog(trigger, labels);
        return;
      }
      trigger?.focus({ preventScroll: true });
      return;
    }
    const userThemeExtension = event.target.closest("[data-user-theme-extension-id]");
    if (userThemeExtension) {
      userThemeSelectedExtension = userThemeExtension.dataset.userThemeExtensionId;
      renderUserThemePicker(
        normalizedPreferences(),
        labelsForLanguage(normalizedPreferences().language),
      );
      dialog.querySelector('[data-user-theme-extension-id="' +
        CSS.escape(userThemeExtension.dataset.userThemeExtensionId) + '"]')
        ?.focus({ preventScroll: true });
      return;
    }
    const userTheme = event.target.closest("[data-user-theme-id]");
    if (userTheme) {
      await selectUserTheme(userTheme.dataset.userThemeId);
      return;
    }
    const themeRefresh = event.target.closest("[data-theme-refresh]");
    if (themeRefresh) {
      const prefs = normalizedPreferences();
      await refreshUserThemeRegistry(true, prefs, labelsForLanguage(prefs.language));
      return;
    }
    const themeDirectory = event.target.closest("[data-theme-directory]");
    if (themeDirectory) {
      window.open("/themes/", "_blank", "noopener,noreferrer");
      return;
    }
    const themeDocs = event.target.closest("[data-theme-docs]");
    if (themeDocs) {
      window.open("/themes/docs.html", "_blank", "noopener,noreferrer");
      return;
    }
    if (!event.target.closest("[data-appearance-select]")) closeAppearanceSelectMenus();
    const aboutBack = event.target.closest("[data-about-back]");
    if (aboutBack) {
      closeAboutSubpage();
      return;
    }
    const aboutRepository = event.target.closest("[data-about-repository]");
    if (aboutRepository) {
      event.preventDefault();
      event.stopPropagation();
      const repository = aboutRepository.dataset.aboutRepository;
      if (repository) window.open(repository, "_blank", "noopener,noreferrer");
      return;
    }
    const aboutLicense = event.target.closest("[data-about-license-key]");
    if (aboutLicense) {
      await openAboutSubpage(
        "about-license-detail",
        aboutLicense,
        aboutLicense.dataset.aboutLicenseKey,
      );
      return;
    }
    const aboutSocial = event.target.closest("[data-about-social]");
    if (aboutSocial) {
      const social = ABOUT_SOCIAL_LINKS.find(({ id }) => id === aboutSocial.dataset.aboutSocial);
      if (social) window.open(social.url, "_blank", "noopener,noreferrer");
      return;
    }
    const aboutAction = event.target.closest("[data-about-action]");
    if (aboutAction) {
      const destinations = {
        "report-issue": "https://community.teamspeak.com/c/ts-client/14",
        "report-content": "https://netzdg.teamspeak.com/form",
      };
      const action = aboutAction.dataset.aboutAction;
      const destination = destinations[action];
      if (destination) {
        window.open(destination, "_blank", "noopener,noreferrer");
      } else if (action === "licenses" || action === "terms" || action === "changelog") {
        aboutNavigationTrigger = aboutAction;
        await openAboutSubpage("about-" + action, aboutAction);
      }
      return;
    }
    const aboutCheckUpdates = event.target.closest("[data-about-check-updates]");
    if (aboutCheckUpdates) {
      checkAboutUpdates();
      return;
    }
    const visitKeybindings = event.target.closest("[data-audio-visit-keybindings]");
    if (visitKeybindings) {
      selectPage("shortcuts");
      return;
    }
    const audioTestRecord = event.target.closest("[data-audio-test-record]");
    if (audioTestRecord) {
      await toggleAudioTestRecording();
      return;
    }
    const audioTestPlay = event.target.closest("[data-audio-test-play]");
    if (audioTestPlay) {
      await toggleAudioTestPlayback();
      return;
    }
    const openHelp = event.target.closest(
      ".ts-chat-markdown-help-entry, [data-open-markdown-help]",
    );
    if (openHelp) {
      openMarkdownHelp(openHelp);
      return;
    }
    const closeHelp = event.target.closest("[data-close-markdown-help]");
    if (closeHelp) {
      closeMarkdownHelp();
      return;
    }
    const copySyntaxButton = event.target.closest("[data-markdown-copy-id]");
    if (copySyntaxButton) {
      const language = normalizedPreferences().language;
      const syntax = markdownHelpSyntax(language, copySyntaxButton.dataset.markdownCopyId);
      if (syntax) {
        try {
          await copyText(syntax);
        } catch (error) {
          console.error("Unable to copy Markdown syntax:", error);
        }
      }
      return;
    }
    const copyCodeButton = event.target.closest(".md-codeblock-copy-button");
    if (copyCodeButton) {
      const encoded = copyCodeButton
        .closest(".md-codeblock-with-copy")
        ?.querySelector("code")
        ?.dataset.code;
      if (encoded) {
        try {
          const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
          await copyText(new TextDecoder().decode(bytes));
        } catch (error) {
          console.error("Unable to copy Markdown code:", error);
        }
      }
      return;
    }
    const audioOption = event.target.closest("[data-audio-device-option]");
    if (audioOption) {
      const root = audioOption.closest("[data-audio-device-select]");
      const hidden = root.querySelector("[data-audio-device-role]");
      const trigger = root.querySelector("[data-audio-device-trigger]");
      setAudioDeviceMenuOpen(root, false);
      hidden.value = audioOption.dataset.audioDeviceValue;
      hidden.dataset.audioDeviceName = audioOption.dataset.audioDeviceName || "";
      commitControl(hidden);
      trigger.focus({ preventScroll: true });
      return;
    }
    const audioTrigger = event.target.closest("[data-audio-device-trigger]");
    if (audioTrigger) {
      const root = audioTrigger.closest("[data-audio-device-select]");
      const open = !audioTrigger.classList.contains("multiselect--active");
      setAudioDeviceMenuOpen(root, open);
      if (open) {
        const menu = root.querySelector("[data-audio-device-menu]");
        const selected = menu.querySelector('[aria-selected="true"]') ||
          menu.querySelector("[role=option]");
        selected?.focus({ preventScroll: true });
      }
      return;
    }
    if (!event.target.closest("[data-audio-device-select]")) {
      dialog.querySelectorAll("[data-audio-device-select]").forEach(root => {
        setAudioDeviceMenuOpen(root, false);
      });
    }
    const osTrigger = event.target.closest("[data-native-select-trigger]");
    if (osTrigger) {
      const root = osTrigger.closest("[data-native-select]");
      const menu = root.querySelector("[data-native-select-menu]");
      closeOsHideWindowWarning(root);
      setOsHideWindowMenuOpen(root, menu.hidden);
      if (!menu.hidden) {
        const selected = menu.querySelector('[aria-selected="true"]') || menu.querySelector("[role=option]");
        selected?.focus({ preventScroll: true });
      }
      return;
    }
    const osOption = event.target.closest("[data-native-select-option]");
    if (osOption) {
      const root = osOption.closest("[data-native-select]");
      const menu = root.querySelector("[data-native-select-menu]");
      const hidden = root.querySelector('input[name="' + SETTING_KEYS.osHideWindow + '"]');
      setOsHideWindowMenuOpen(root, false);
      if (hidden) {
        hidden.value = osOption.dataset.nativeSelectOption;
        commitControl(hidden);
      }
      if (root.querySelector("[data-native-select-warning]")?.hidden !== false) {
        root.querySelector("[data-native-select-trigger]")?.focus({ preventScroll: true });
      }
      return;
    }
    const osWarningCancel = event.target.closest("[data-native-select-warning-cancel]");
    if (osWarningCancel) {
      const root = osWarningCancel.closest("[data-native-select]");
      closeOsHideWindowWarning(root, true);
      sync();
      return;
    }
    const osWarningAccept = event.target.closest("[data-native-select-warning-accept]");
    if (osWarningAccept) {
      const root = osWarningAccept.closest("[data-native-select]");
      const hidden = root.querySelector('input[name="' + SETTING_KEYS.osHideWindow + '"]');
      const value = pendingOsHideWindowValue;
      closeOsHideWindowWarning(root);
      if (hidden && value) {
        hidden.value = value;
        commitControl(hidden, { confirmed: true });
      }
      root.querySelector("[data-native-select-trigger]")?.focus({ preventScroll: true });
      return;
    }
    if (!event.target.closest("[data-native-select]")) {
      dialog.querySelectorAll("[data-native-select]").forEach(root => {
        setOsHideWindowMenuOpen(root, false);
        closeOsHideWindowWarning(root);
      });
    }
    const notificationMode = event.target.closest("[data-notification-mode-value]");
    if (notificationMode) {
      const control = notificationMode.querySelector('input[type="radio"][name]');
      if (control && !control.disabled && !control.checked) {
        control.checked = true;
        commitControl(control);
        dialog.querySelector(
          '[data-notification-mode-value="' + control.value + '"][aria-checked="true"]',
        )?.focus({ preventScroll: true });
      }
      return;
    }
    const contextAction = event.target.closest("[data-notification-context-action]");
    if (contextAction) {
      if (contextAction.getAttribute("aria-disabled") !== "true" && notificationContextTarget) {
        setNotificationAdvanced(notificationContextTarget, true);
        const key = `settings.notifications.advanced.open.${notificationContextTarget.dataset.notificationEvent}`;
        write(key, true);
        persistNativeNotificationBlobs(normalizedPreferences());
      }
      closeNotificationContextMenu({ restoreFocus: true });
      return;
    }
    if (!event.target.closest("[data-notification-context-menu]")) closeNotificationContextMenu();
    const hideCancel = event.target.closest("[data-notification-hide-cancel]");
    if (hideCancel) {
      closeNotificationHideDialog(true);
      return;
    }
    const hideConfirm = event.target.closest("[data-notification-hide-confirm]");
    if (hideConfirm) {
      const row = notificationHideTarget;
      closeNotificationHideDialog();
      if (row) {
        setNotificationAdvanced(row, false);
        const key = `settings.notifications.advanced.open.${row.dataset.notificationEvent}`;
        write(key, false);
        persistNativeNotificationBlobs(normalizedPreferences());
      }
      return;
    }
    const hide = event.target.closest("[data-notification-hide-advanced]");
    if (hide) {
      const row = hide.closest("[data-notification-event]");
      if (row) openNotificationHideDialog(row, hide);
      return;
    }
    if (!event.target.closest("[data-notification-hide-dialog]")) closeNotificationHideDialog();
    const listen = event.target.closest("[data-notification-listen]");
    if (listen) {
      playNotificationPreview(listen.dataset.notificationListen);
      return;
    }
    const remove = event.target.closest("[data-unignore-user]");
    if (!remove) return;
    const ignoredUserId = remove.dataset.unignoreUser;
    if (!ignoredUserId) return;
    remove.disabled = true;
    const result = await ignoredUsersModel.removeIgnoredUser(ignoredUserId);
    if (result.refresh) ignoredUsersSnapshot = result.refresh;
    syncIgnoredUsers(labelsForLanguage(normalizedPreferences().language));
    if (!result.ok) remove.disabled = false;
  });
  dialog.addEventListener("cancel", event => {
    const trustedConfirm = trustedHostsPage.querySelector("[data-trusted-host-confirm]");
    if (currentPage === "trusted-hosts" && trustedConfirm?.hidden === false) {
      event.preventDefault();
      closeTrustedHostConfirm();
      return;
    }
    if (currentPage === "trusted-hosts") {
      event.preventDefault();
      closeTrustedHosts();
      return;
    }
    if (currentPage === "markdown-help") {
      event.preventDefault();
      closeMarkdownHelp();
      return;
    }
    if (currentPage.startsWith("about-")) {
      event.preventDefault();
      closeAboutSubpage();
      return;
    }
    if (currentPage === "video" && videoSettings.getState().activeAdvanced) {
      event.preventDefault();
      videoSettings.closeAdvanced();
    }
  });

  dialog.addEventListener("keydown", event => {
    const settingSegment = event.target.closest("[data-segmented-choice]");
    if (settingSegment) {
      const group = settingSegment.closest('[role="radiogroup"]');
      const choices = [...group.querySelectorAll("[data-segmented-choice]")];
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        settingSegment.click();
        return;
      }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const currentIndex = choices.indexOf(settingSegment);
        const nextIndex = event.key === "Home"
          ? 0
          : event.key === "End"
            ? choices.length - 1
            : (currentIndex + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1) + choices.length) %
              choices.length;
        const next = choices[nextIndex];
        if (next) {
          next.focus({ preventScroll: true });
          next.click();
        }
        return;
      }
    }
    const themeChoice = event.target.closest("[data-theme-choice]");
    if (themeChoice) {
      const choices = [...themeChoice.closest("[data-label-copy]").querySelectorAll("[data-theme-choice]")];
      const currentIndex = choices.indexOf(themeChoice);
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        themeChoice.click();
        return;
      }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const nextIndex = event.key === "Home"
          ? 0
          : event.key === "End"
            ? choices.length - 1
            : (currentIndex + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1) + choices.length) % choices.length;
        const next = choices[nextIndex];
        if (next) {
          next.focus({ preventScroll: true });
          next.click();
        }
        return;
      }
    }
    const aboutRoleButton = event.target.closest(
      '[role="button"][data-about-action], [role="button"][data-about-social], ' +
      '[role="button"][data-about-license-key]',
    );
    if (aboutRoleButton && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      aboutRoleButton.click();
      return;
    }
    const transferInput = event.target.closest("[data-ts-input-number]");
    if (transferInput) {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        nudgeTransferNumber(transferInput, event.key === "ArrowUp" ? 1 : -1);
        commitTransferNumber(transferInput);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        commitTransferNumber(transferInput);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        const state = transferNumberState(transferInput);
        const info = parseTransferNumberDraft(transferInput);
        const restored = state.focusStart || formatTransferNumber(
          Number(normalizedPreferences()[transferInput.name]), info.step);
        setTransferNumberDraft(transferInput, restored, state);
        state.dirty = false;
        transferInput.classList.remove("tsv-invalid", "tsv-clamped");
        transferInput.setAttribute("aria-invalid", "false");
        transferInput.setAttribute("aria-valuenow", restored);
        updateTransferNumberButtons(transferInput);
        transferInput.blur();
        return;
      }
    }
    if (event.key === "Escape" && currentPage === "markdown-help") {
      event.preventDefault();
      event.stopPropagation();
      closeMarkdownHelp();
      return;
    }
    if (event.key === "Escape" && currentPage === "trusted-hosts" &&
        trustedHostsPage.querySelector("[data-trusted-host-confirm]")?.hidden === false) {
      event.preventDefault();
      event.stopPropagation();
      closeTrustedHostConfirm();
      return;
    }
    if (event.key === "Escape" && currentPage === "trusted-hosts") {
      event.preventDefault();
      event.stopPropagation();
      closeTrustedHosts();
      return;
    }
    if (event.key === "Escape" && currentPage.startsWith("about-")) {
      event.preventDefault();
      event.stopPropagation();
      closeAboutSubpage();
      return;
    }
    if (event.key === "Escape" &&
        dialog.querySelector("[data-notification-hide-dialog]")?.hidden === false) {
      event.preventDefault();
      closeNotificationHideDialog(true);
      return;
    }
    const notificationContextMenu = dialog.querySelector("[data-notification-context-menu]");
    if (notificationContextMenu?.hidden === false) {
      const notificationContextActionButton =
        notificationContextMenu.querySelector("[data-notification-context-action]");
      if (event.key === "Escape") {
        event.preventDefault();
        closeNotificationContextMenu({ restoreFocus: true });
        return;
      }
      if ((event.key === "Enter" || event.key === " ") &&
          notificationContextActionButton?.getAttribute("aria-disabled") !== "true") {
        event.preventDefault();
        notificationContextActionButton.click();
        return;
      }
      if (["Tab", "ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        if (notificationContextActionButton?.getAttribute("aria-disabled") === "true") {
          notificationContextMenu.focus({ preventScroll: true });
        } else {
          notificationContextActionButton?.focus({ preventScroll: true });
        }
        return;
      }
    }
    if (event.key === "Escape" && currentPage === "video" &&
      videoSettings.getState().activeAdvanced) {
      event.preventDefault();
      videoSettings.closeAdvanced();
      return;
    }
    const notificationMode = event.target.closest("[data-notification-mode-value]");
    if (notificationMode) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        notificationMode.click();
        return;
      }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const choices = [...notificationMode.parentElement.querySelectorAll("[data-notification-mode-value]")]
          .filter(choice => !choice.querySelector("input")?.disabled);
        const currentIndex = choices.indexOf(notificationMode);
        const nextIndex = event.key === "Home"
          ? 0
          : event.key === "End"
            ? choices.length - 1
            : (currentIndex + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1) + choices.length) % choices.length;
        const next = choices[nextIndex];
        if (next) {
          next.click();
          requestAnimationFrame(() => next.focus({ preventScroll: true }));
        }
        return;
      }
    }
    const notificationButton = event.target.closest(
      "[data-notification-listen], [data-notification-hide-advanced]",
    );
    if (notificationButton && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      notificationButton.click();
      return;
    }
    const focusedAudioOption = event.target.closest("[data-audio-device-option]");
    if (focusedAudioOption) {
      const options = [
        ...focusedAudioOption.closest("[role=listbox]").querySelectorAll("[role=option]"),
      ];
      if (event.key === "Escape") {
        event.preventDefault();
        setAudioDeviceMenuOpen(
          focusedAudioOption.closest("[data-audio-device-select]"),
          false,
          true,
        );
      } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const index = options.indexOf(focusedAudioOption);
        const next = event.key === "Home"
          ? 0
          : event.key === "End"
            ? options.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
        options[next]?.focus({ preventScroll: true });
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        focusedAudioOption.click();
      }
      return;
    }
    const audioTrigger = event.target.closest("[data-audio-device-trigger]");
    if (audioTrigger) {
      const root = audioTrigger.closest("[data-audio-device-select]");
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        setAudioDeviceMenuOpen(root, true);
        const menu = root.querySelector("[data-audio-device-menu]");
        (menu.querySelector('[aria-selected="true"]') || menu.querySelector("[role=option]"))
          ?.focus({ preventScroll: true });
        return;
      }
      if (event.key === "Escape") {
        const menu = root.querySelector("[data-audio-device-menu]");
        if (!menu.hidden) {
          event.preventDefault();
          setAudioDeviceMenuOpen(root, false, true);
        }
        return;
      }
    }
    const appearanceTrigger = event.target.closest("[data-appearance-select-trigger]");
    if (appearanceTrigger) {
      const root = appearanceTrigger.closest("[data-appearance-select]");
      const menu = root.querySelector("[data-appearance-select-menu]");
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        closeAppearanceSelectMenus(root);
        setAppearanceSelectMenuOpen(root, true);
        menu.querySelector('[data-appearance-option-item]:not([hidden]) [data-appearance-option]')
          ?.focus({ preventScroll: true });
        return;
      }
      if (event.key === "Escape" && !menu.hidden) {
        event.preventDefault();
        setAppearanceSelectMenuOpen(root, false, true);
        return;
      }
    }
    const focusedAppearanceOption = event.target.closest("[data-appearance-option]");
    if (focusedAppearanceOption) {
      const root = focusedAppearanceOption.closest("[data-appearance-select]");
      const options = [
        ...root.querySelectorAll("[data-appearance-option-item]:not([hidden]) [data-appearance-option]"),
      ];
      if (event.key === "Escape") {
        event.preventDefault();
        setAppearanceSelectMenuOpen(root, false, true);
      } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const index = options.indexOf(focusedAppearanceOption);
        const next = event.key === "Home"
          ? 0
          : event.key === "End"
            ? options.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
        options[next]?.focus({ preventScroll: true });
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        focusedAppearanceOption.click();
      }
      return;
    }
    const warningRoot = event.target.closest("[data-native-select]");
    const warning = warningRoot?.querySelector("[data-native-select-warning]");
    if (event.key === "Escape" && warning && !warning.hidden) {
      event.preventDefault();
      closeOsHideWindowWarning(warningRoot, true);
      sync();
      return;
    }
    const trigger = event.target.closest("[data-native-select-trigger]");
    if (trigger && ["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      const root = trigger.closest("[data-native-select]");
      closeOsHideWindowWarning(root);
      setOsHideWindowMenuOpen(root, true);
      const menu = root.querySelector("[data-native-select-menu]");
      menu.querySelector(".multiselect__element:not([hidden]) [role=option]")
        ?.focus({ preventScroll: true });
      return;
    }
    if (trigger && event.key === "Escape") {
      const root = trigger.closest("[data-native-select]");
      const menu = root.querySelector("[data-native-select-menu]");
      if (!menu.hidden) {
        event.preventDefault();
        setOsHideWindowMenuOpen(root, false, true);
      }
      return;
    }
    const option = event.target.closest("[data-native-select-option]");
    if (!option) return;
    const options = [
      ...option.closest("[data-native-select]").querySelectorAll("[data-native-select-option-item]:not([hidden]) [role=option]"),
    ];
    if (event.key === "Escape") {
      event.preventDefault();
      setOsHideWindowMenuOpen(option.closest("[data-native-select]"), false, true);
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const index = options.indexOf(option);
      const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 :
        (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
      options[next].focus();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      option.click();
    }
  });
  dialog.addEventListener("contextmenu", event => {
    const target = event.target.closest(
      "[data-notification-subevent], [data-notification-event]",
    );
    if (target) openNotificationContextMenu(target, event);
  });
  function setTransfer(key, value) {
    const previousValue = normalizedPreferences()[key];
    try {
      write(key, value);
    } catch (error) {
      console.error("Unable to apply setting:", key, error);
    }
    const normalized = normalizedPreferences()[key];
    sync();
    if (normalized !== previousValue) window.dispatchEvent(new CustomEvent(SETTINGS_CHANGE_EVENT, {
      detail: { key, value: normalized, previousValue, source: "settings" },
    }));
  }
  transferPage.addEventListener("click", async event => {
    const locationButton = event.target.closest("[data-set-download-location]");
    if (locationButton) {
      const prefs = normalizedPreferences();
      const labels = labelsForLanguage(prefs.language);
      const status = transferPage.querySelector("[data-transfer-location-status]");
      status.hidden = true;
      if (locationButton.dataset.setDownloadLocation === "copy") {
        try {
          await copyText(prefs.transferDirectoryName);
          status.textContent = labels.transferLocationCopied;
        } catch {
          status.textContent = labels.transferLocationCopyFailure;
        }
        status.hidden = false;
        return;
      }
      choosingTransferDirectory = true;
      try {
        const pending = chooseTransferDirectory?.();
        sync();
        await pending;
      } catch (error) {
        if (error?.name !== "AbortError") {
          status.textContent = labels.transferLocationFailure;
          status.hidden = false;
        }
      } finally {
        choosingTransferDirectory = false;
        sync();
      }
      return;
    }
    const button = event.target.closest("[data-transfer-step]");
    if (!button) return;
    if (pointerSteppedButtons.has(button)) {
      pointerSteppedButtons.delete(button);
      return;
    }
    applyTransferButtonStep(button);
  });
  transferPage.addEventListener("pointerdown", event => {
    const button = event.target.closest("[data-transfer-step]");
    if (!button) return;
    startTransferNumberRepeat(button, event);
  });
  for (const button of transferPage.querySelectorAll("[data-transfer-step]")) {
    button.addEventListener("pointerleave", () => {
      stopTransferNumberRepeat(button);
      setTimeout(() => pointerSteppedButtons.delete(button), 0);
    });
  }
  dialog.addEventListener("input", event => {
    const transferInput = event.target.closest("[data-ts-input-number]");
    if (transferInput) {
      updateTransferNumberDraft(transferInput);
      return;
    }
    const control = event.target.closest("input[type=range][name]");
    if (!control) return;
    transientOverrides.set(control.name, control.value);
    try {
      write(control.name, control.value);
    } catch (error) {
      console.error("Unable to apply setting:", control.name, error);
    }
    persistAudioSetting(control.name, control.value);
    updateRangeOutput(control);
  });
  dialog.addEventListener("pointerdown", event => {

    const standardRange = event.target.closest(
      "input[type=range]:not([data-tapered-fader])",
    );
    if (standardRange && event.button === 0) {
      standardRange.closest(".settings-range")?.classList.add("is-dragging");
    }
    const control = event.target.closest("input[data-tapered-fader]");
    if (!control || control.disabled || event.button !== 0) return;
    event.preventDefault();
    control.focus({ preventScroll: true });
    notificationFaderPointer = { control, pointerId: event.pointerId };
    control.parentElement?.classList.add("is-dragging");
    control.setPointerCapture(event.pointerId);
    control.value = String(notificationFaderDbAt(control, event.clientX));
    control.dispatchEvent(new Event("input", { bubbles: true }));
  });
  dialog.addEventListener("pointermove", event => {
    if (!notificationFaderPointer || notificationFaderPointer.pointerId !== event.pointerId) return;
    const { control } = notificationFaderPointer;
    event.preventDefault();
    control.value = String(notificationFaderDbAt(control, event.clientX));
    control.dispatchEvent(new Event("input", { bubbles: true }));
  });
  function finishNotificationFaderPointer(event) {
    if (!notificationFaderPointer || notificationFaderPointer.pointerId !== event.pointerId) return;
    const { control } = notificationFaderPointer;
    control.parentElement?.classList.remove("is-dragging");
    if (control.hasPointerCapture(event.pointerId)) control.releasePointerCapture(event.pointerId);
    notificationFaderPointer = null;
    control.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function finishStandardRangePointer(event) {
    const range = event.target.closest?.("input[type=range]:not([data-tapered-fader])");
    range?.closest(".settings-range")?.classList.remove("is-dragging");
    if (notificationFaderPointer || !range) return;
    dialog.querySelectorAll(".settings-range.is-dragging").forEach(node => {
      if (!node.contains(document.activeElement)) node.classList.remove("is-dragging");
    });
  }
  dialog.addEventListener("pointerup", finishNotificationFaderPointer);
  dialog.addEventListener("pointercancel", finishNotificationFaderPointer);
  dialog.addEventListener("pointerup", finishStandardRangePointer);
  dialog.addEventListener("pointercancel", finishStandardRangePointer);
  function finishTransferNumberPointer(event) {
    if (!transferNumberRepeat || transferNumberRepeat.pointerId !== event.pointerId) return;
    const button = transferNumberRepeat.button;
    if (event.type === "pointercancel") pointerSteppedButtons.delete(button);
    else setTimeout(() => pointerSteppedButtons.delete(button), 0);
    stopTransferNumberRepeat();
  }
  dialog.addEventListener("pointerup", finishTransferNumberPointer);
  dialog.addEventListener("pointercancel", finishTransferNumberPointer);

  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch (_) {}
    }
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.className = "settings-visually-hidden";
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (!copied) throw new Error("Copy command was rejected");
  }

  dialog.querySelector("[data-manage-trusted]").addEventListener("click", event => {
    openTrustedHosts(event.currentTarget);
  });
  dialog.querySelector("[data-close-trusted-hosts]").addEventListener("click", () => {
    closeTrustedHosts();
  });
  trustedHostsPage.addEventListener("click", event => {
    if (event.target.closest("[data-clear-trusted-hosts]")) {
      clearTrustedHosts();
      renderTrustedHosts();
      dialog.querySelector("[data-close-trusted-hosts]")?.focus({ preventScroll: true });
      return;
    }

    const removeButton = event.target.closest("[data-remove-trusted-host]");
    if (removeButton) {
      openTrustedHostConfirm(removeButton.dataset.removeTrustedHost, removeButton);
      return;
    }

    if (event.target.closest("[data-trusted-host-cancel]")) {
      closeTrustedHostConfirm();
      return;
    }

    if (event.target.closest("[data-trusted-host-remove-confirm]")) {
      const hostname = pendingTrustedHost;
      const removeButtons = [...trustedHostsPage.querySelectorAll("[data-remove-trusted-host]")];
      const removedIndex = removeButtons.indexOf(trustedHostConfirmTrigger);
      closeTrustedHostConfirm({ restoreFocus: false });
      if (!hostname) return;
      removeTrustedHost(hostname);
      renderTrustedHosts();
      requestAnimationFrame(() => {
        const remaining = [...trustedHostsPage.querySelectorAll("[data-remove-trusted-host]")];
        const target = remaining[Math.min(removedIndex, remaining.length - 1)] ||
          dialog.querySelector("[data-close-trusted-hosts]");
        target?.focus({ preventScroll: true });
      });
      return;
    }

    if (event.target.matches("[data-trusted-host-confirm]")) {
      closeTrustedHostConfirm();
    }
  });
  dialog.querySelector("[data-privacy-more]").addEventListener("click", () => {
    openTrustedExternalUrl("https://www.teamspeak.com/en/privacy-and-terms/");
  });
  dialog.querySelector("[data-reset-confirmations]").addEventListener("click", () => {
    if (typeof resetConfirmations === "function") resetConfirmations();
  });
  whisperListTrigger.addEventListener("click", event => {
    if (whisperListTrigger.getAttribute("aria-disabled") === "true") return;
    if (event.target.closest("[data-whisper-list-rename]")) return;
    if (event.target.closest("[data-whisper-list-name-input]")) return;
    const willOpen = whisperListMenu.hidden;
    if (willOpen) {
      renderWhisperListMenu(
        whisperListsForSettings(),
        labelsForLanguage(normalizedPreferences().language),
      );
      whisperListMenu.hidden = false;
      whisperListTrigger.setAttribute("aria-expanded", "true");
      whisperListMenuItems.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
    } else {
      closeWhisperListMenu({ restoreFocus: true });
    }
  });
  whisperListTrigger.addEventListener("keydown", event => {
    if (event.target !== whisperListTrigger || !["Enter", " "].includes(event.key)) {
      return;
    }
    event.preventDefault();
    whisperListTrigger.click();
  });
  whisperListMenuItems.addEventListener("click", event => {
    const item = event.target.closest("[data-whisper-list-id]");
    if (!item) return;
    selectWhisperSettingsList(item.dataset.whisperListId);
  });
  whisperListMenuItems.addEventListener("keydown", event => {
    const items = [...whisperListMenuItems.querySelectorAll("[data-whisper-list-id]")];
    const current = items.indexOf(document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      closeWhisperListMenu({ restoreFocus: true });
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1]?.focus({ preventScroll: true });
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      items[(current + direction + items.length) % items.length]?.focus({ preventScroll: true });
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && current >= 0) {
      event.preventDefault();
      items[current].click();
    }
  });
  whisperSettingsPage.querySelector("[data-whisper-list-add]").addEventListener("click", () => {
    closeWhisperListMenu();
    openWhisperListInlineEditor("add");
  });
  whisperSettingsPage.querySelector("[data-whisper-list-rename]").addEventListener("click", event => {
    event.stopPropagation();
    closeWhisperListMenu();
    openWhisperListInlineEditor("rename");
  });
  whisperListNameInput.addEventListener("click", event => event.stopPropagation());
  whisperListNameInput.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      closeWhisperListInlineEditor({ restoreFocus: true });
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    commitWhisperListInlineEditor();
  });
  whisperListNameInput.addEventListener("blur", () => {
    if (!whisperListNameInput.isConnected || whisperListNameInput.hidden) return;
    if (whisperListEditorMode === "add") {
      closeWhisperListInlineEditor({ restoreFocus: true });
      return;
    }
    if (whisperListEditorMode === "rename") commitWhisperListInlineEditor();
  });
  whisperListNameInput.addEventListener("input", () => {
    whisperListNameInput.setCustomValidity("");
  });
  whisperSettingsPage.querySelector("[data-whisper-list-delete]").addEventListener("click", event => {
    closeWhisperListMenu();
    if (!selectedWhisperListId) return;
    pendingWhisperDeleteId = selectedWhisperListId;
    whisperDeleteTrigger = event.currentTarget;
    whisperDeleteConfirm.hidden = false;
    requestAnimationFrame(() => {
      const rect = whisperDeleteTrigger?.getBoundingClientRect();
      const popup = whisperDeleteConfirm.querySelector(".settings-whisper-confirm-card");
      if (rect && popup) {
        const popupRect = popup.getBoundingClientRect();
        const left = Math.max(8, Math.min(window.innerWidth - popupRect.width - 8, event.clientX || rect.left));
        const top = Math.max(8, Math.min(window.innerHeight - popupRect.height - 8, event.clientY || rect.top));
        whisperDeleteConfirm.style.left = `${left}px`;
        whisperDeleteConfirm.style.top = `${top}px`;
      }
    });
  });
  function closeWhisperDeleteConfirm({ restoreFocus = true } = {}) {
    whisperDeleteConfirm.hidden = true;
    pendingWhisperDeleteId = null;
    const trigger = whisperDeleteTrigger;
    whisperDeleteTrigger = null;
    if (restoreFocus) {
      requestAnimationFrame(() => {
        const fallback = whisperSettingsPage.querySelector("[data-whisper-list-delete]");
        (trigger?.isConnected ? trigger : fallback)?.focus({ preventScroll: true });
      });
    }
  }
  whisperSettingsPage.querySelector("[data-whisper-delete-cancel]").addEventListener("click", () => {
    closeWhisperDeleteConfirm();
  });
  whisperSettingsPage.querySelector("[data-whisper-delete-accept]").addEventListener("click", async () => {
    const deletedId = pendingWhisperDeleteId;
    const before = whisperListStore?.getLists?.() || [];
    const previousSelection = selectedWhisperListId;
    if (!whisperListStore || !deletedId) {
      closeWhisperDeleteConfirm();
      return;
    }
    closeWhisperDeleteConfirm();
    const restoreDeletedList = () => {
      whisperListStore.replaceLists?.(before);
      selectedWhisperListId = before.some(list => list.id === deletedId) ? deletedId : previousSelection;
      renderWhisperListControls();
      if (currentPage === "whispers") mountWhisperSettingsEditor();
    };
    let committed = true;
    try {
      const deleteList = () => {
        whisperListStore.remove(deletedId);
      };
      committed = typeof commitWhisperListsMutation === "function"
        ? await commitWhisperListsMutation(deleteList, restoreDeletedList)
        : (deleteList(), true);
    } catch (error) {
      restoreDeletedList();
      console.error("Unable to delete the whisper list:", error);
      committed = false;
    }
    keybindSettings.removeBindingsForTarget("whisperList", deletedId);
    if (!committed) return;
    const remaining = whisperListsForSettings();
    if (!remaining.some(list => list.id === previousSelection)) {
      selectedWhisperListId = remaining[0]?.id || null;
    }
    renderWhisperListControls();
    if (currentPage === "whispers") mountWhisperSettingsEditor();
  });
  whisperSettingsPage.querySelector("[data-whisper-live-preview]").addEventListener("change", event => {
    whisperLivePreviewEnabled = event.currentTarget.checked === true;
    renderWhisperLivePreview(labelsForLanguage(normalizedPreferences().language));
    dispatchWhisperPreview();
  });
  whisperSettingsPage.querySelector("[data-whisper-hotkey-edit]").addEventListener("click", event => {
    event.preventDefault();
    beginWhisperHotkeyRecording();
  });
  window.addEventListener("keydown", event => {
    if (!recordingWhisperHotkey || currentPage !== "whispers") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape") {
      closeWhisperHotkeyRecording();
      return;
    }
    if (event.key === "Tab") {
      closeWhisperHotkeyRecording();
      return;
    }
    const list = selectedWhisperList();
    const combo = comboFromEvent(event);
    if (!list || !combo) return;
    if (keybindSettings.setBindingTarget("whisperList", combo, list.id)) {
      closeWhisperHotkeyRecording();
    }
  }, true);
  dialog.addEventListener("pointerdown", event => {
    if (!whisperDeleteConfirm.hidden && !event.target.closest("[data-whisper-delete-confirm]") &&
        !event.target.closest("[data-whisper-list-delete]")) {
      closeWhisperDeleteConfirm();
    }
    if (!whisperListMenu.hidden && !event.target.closest(".settings-whisper-list-row")) {
      closeWhisperListMenu();
    }
  }, true);
  dialog.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (!whisperDeleteConfirm.hidden) {
      event.preventDefault();
      event.stopPropagation();
      closeWhisperDeleteConfirm();
      return;
    }
    if (whisperListMenu.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    closeWhisperListMenu({ restoreFocus: true });
  }, true);
  whisperSettingsPage.querySelector("[data-open-whisper-lists]").addEventListener("click", event => {
    const button = event.currentTarget;
    if (typeof whisperUi?.open === "function" && whisperUi.element) {
      dialog.append(whisperUi.element);
      whisperUi.open(button);
    } else if (typeof openWhisperLists === "function") openWhisperLists();
  });
  dialog.querySelectorAll("[data-setting-tab]").forEach(button => {
    button.addEventListener("click", () => {
      aboutNavigationGeneration += 1;
      aboutNavigationStack = [];
      aboutNavigationTrigger = null;
      selectPage(button.dataset.settingTab);
    });
    button.addEventListener("keydown", event => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const buttons = [...dialog.querySelectorAll("[data-setting-tab]")];
      const currentIndex = buttons.indexOf(button);
      const nextIndex = event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : (currentIndex + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[nextIndex].focus();
      selectPage(buttons[nextIndex].dataset.settingTab);
    });
  });

  function updateSettingsNavigationScrollbar() {
    const trackHeight = settingsNavScrollbar.clientHeight;
    const thumbHeight = Math.max(
      36,
      trackHeight * (settingsNav.clientHeight / settingsNav.scrollHeight),
    );
    const travel = Math.max(0, trackHeight - thumbHeight);
    const scrollRange = Math.max(0, settingsNav.scrollHeight - settingsNav.clientHeight);
    const thumbTop = scrollRange ? (settingsNav.scrollTop / scrollRange) * travel : 0;
    settingsNavScrollbarThumb.style.height = `${thumbHeight}px`;
    settingsNavScrollbarThumb.style.transform = `translateY(${thumbTop}px)`;
    settingsNavScrollbar.hidden = settingsNav.scrollHeight <= settingsNav.clientHeight + 1;
  }

  settingsNav.addEventListener("scroll", updateSettingsNavigationScrollbar, { passive: true });
  settingsNavScrollbar.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    event.preventDefault();
    const trackRect = settingsNavScrollbar.getBoundingClientRect();
    const thumbRect = settingsNavScrollbarThumb.getBoundingClientRect();
    settingsNavThumbPointer = {
      pointerId: event.pointerId,
      dragging: event.target === settingsNavScrollbarThumb,
      startY: event.clientY,
      startScrollTop: settingsNav.scrollTop,
      trackHeight: trackRect.height,
      thumbHeight: thumbRect.height,
    };
    if (settingsNavThumbPointer.dragging) {
      settingsNavScrollbar.setPointerCapture(event.pointerId);
      settingsNavScrollbar.classList.add("is-dragging");
    } else {
      const direction = event.clientY < thumbRect.top ? -1 : 1;
      settingsNav.scrollBy({
        top: direction * settingsNav.clientHeight,
        behavior: "auto",
      });
    }
  });
  settingsNavScrollbar.addEventListener("pointermove", event => {
    if (!settingsNavThumbPointer?.dragging ||
        settingsNavThumbPointer.pointerId !== event.pointerId) return;
    const trackTravel = Math.max(
      0,
      settingsNavThumbPointer.trackHeight - settingsNavThumbPointer.thumbHeight,
    );
    const scrollRange = Math.max(0, settingsNav.scrollHeight - settingsNav.clientHeight);
    settingsNav.scrollTop = settingsNavThumbPointer.startScrollTop +
      ((event.clientY - settingsNavThumbPointer.startY) / trackTravel) * scrollRange;
  });
  function finishSettingsNavigationThumbPointer(event) {
    if (settingsNavThumbPointer?.pointerId !== event.pointerId) return;
    if (settingsNavScrollbar.hasPointerCapture(event.pointerId)) {
      settingsNavScrollbar.releasePointerCapture(event.pointerId);
    }
    settingsNavThumbPointer = null;
    settingsNavScrollbar.classList.remove("is-dragging");
  }
  settingsNavScrollbar.addEventListener("pointerup", finishSettingsNavigationThumbPointer);
  settingsNavScrollbar.addEventListener("pointercancel", finishSettingsNavigationThumbPointer);
  if ("ResizeObserver" in window) {
    const settingsNavResizeObserver = new ResizeObserver(updateSettingsNavigationScrollbar);
    settingsNavResizeObserver.observe(settingsNav);
    settingsNavResizeObserver.observe(settingsNavScrollbar);
    const settingsActivityResizeObserver = new ResizeObserver(
      syncSettingsCategoriesSidebarMode,
    );
    settingsActivityResizeObserver.observe(dialog);
  }

  function settingsSurfaceForTrigger(trigger) {
    if (trigger?.closest("#connect-screen")) return "connect";
    if (trigger?.closest("#main-screen")) return "connected";
    return mainScreen
      && !mainScreen.classList.contains("hidden")
      && mainScreen.getClientRects().length > 0
      ? "connected"
      : "connect";
  }

  function settingsTriggerForSurface(surface) {
    const screen = surface === "connected" ? mainScreen : connectScreen;
    return screen?.querySelector("[data-open-settings]") || null;
  }

  function settingsSidebarAnimationEnabled() {
    return window.innerWidth > 720
      && settingsCategoriesInSidebar(window.innerWidth, settingsInSidebar)
      && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function captureSettingsReturnState(trigger, surface) {
    const activeElement = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const scrollables = [
      "#channel-tree",
      "#clients-panel .client-list",
      "#chat-panel .chat-log",
      "#channel-details",
      ".ts-details-scroll",
    ];
    return {
      surface,
      trigger,
      activeElement: activeElement && !dialog.contains(activeElement)
        ? activeElement
        : null,
      connectContent: connectContent
        ? {
            ariaHidden: connectContent.getAttribute("aria-hidden"),
            inert: connectContent.inert,
          }
        : null,
      scrollPositions: scrollables.map(selector => {
        const element = document.querySelector(selector);
        return { selector, element, scrollTop: element?.scrollTop ?? 0 };
      }),
    };
  }

  function settingsEntrySurface(button) {
    if (button.closest("#connect-screen")) return "connect";
    if (button.closest("#main-screen")) return "connected";
    return null;
  }

  function syncSettingsEntryState(isOpen, surface = null) {
    const compactSettingsOpen = isOpen
      && settingsCategoriesInSidebar(window.innerWidth, settingsInSidebar);
    document.querySelectorAll("[data-open-settings]").forEach(button => {
      const buttonActive = isOpen && settingsEntrySurface(button) === surface;
      button.setAttribute("aria-expanded", String(buttonActive));
      button.setAttribute("aria-pressed", String(buttonActive));
      button.classList.toggle("active", buttonActive);
      const iconUse = button.querySelector("use");
      if (!iconUse) return;
      if (!iconUse.dataset.settingsDefaultIcon) {
        iconUse.dataset.settingsDefaultIcon =
          iconUse.getAttribute("href") || "/ts-icons.svg#settings";
      }
      iconUse.setAttribute(
        "href",
        compactSettingsOpen && buttonActive
          ? "/ts-icons.svg#item_close"
          : iconUse.dataset.settingsDefaultIcon,
      );
    });
  }

  function restoreSettingsReturnState(snapshot, restoreFocus) {
    const restoreScrollPositions = () => {
      snapshot?.scrollPositions.forEach(({ element, scrollTop }) => {
        if (element?.isConnected) element.scrollTop = scrollTop;
      });
    };
    if (!restoreFocus) {
      requestAnimationFrame(restoreScrollPositions);
      return;
    }
    const focusTargetWhenVisible = attemptsRemaining => {
      const activeElement = snapshot?.activeElement;
      const trigger = snapshot?.trigger;
      const triggerIsVisible = trigger?.isConnected
        && trigger.getClientRects().length > 0
        ? trigger
        : null;
      const surface = snapshot?.surface;
      const surfaceTrigger = [
        ...(surface === "connected" ? mainScreen : connectScreen)
          ?.querySelectorAll("[data-open-settings]") || [],
      ].find(element => element.isConnected && element.getClientRects().length > 0);
      const activeElementIsVisible = activeElement
          && activeElement !== document.body
          && activeElement !== document.documentElement
          && activeElement.isConnected
          && !dialog.contains(activeElement)
          && activeElement.getClientRects().length > 0
          ? activeElement
          : null;
      const focusTarget = triggerIsVisible || surfaceTrigger || activeElementIsVisible;
      if (!focusTarget && attemptsRemaining > 0) {
        requestAnimationFrame(() => focusTargetWhenVisible(attemptsRemaining - 1));
        return;
      }
      focusTarget?.focus?.({ preventScroll: true });
      restoreScrollPositions();
    };
    requestAnimationFrame(() => focusTargetWhenVisible(6));
  }

  function closeSettingsActivity({ restoreFocus = true } = {}) {
    if (dialog.hidden) return;

    const returnState = settingsReturnState;
    const shouldAnimate = restoreFocus && settingsSidebarAnimationEnabled();
    window.clearTimeout(settingsAnimationTimer);
    settingsAnimationTimer = 0;

    const finishClose = () => {
      dialog.hidden = true;
      dialog.removeAttribute("data-settings-surface");
      delete dialog.dataset.settingsPhase;
      syncSettingsCategoriesSidebarMode();
      settingsRoot?.removeAttribute("data-settings-open");
      settingsRoot?.removeAttribute("data-settings-surface");
      mainScreen?.removeAttribute("data-settings-open");
      if (connectContent && returnState?.connectContent) {
        connectContent.inert = returnState.connectContent.inert;
        if (returnState.connectContent.ariaHidden === null) {
          connectContent.removeAttribute("aria-hidden");
        } else {
          connectContent.setAttribute("aria-hidden", returnState.connectContent.ariaHidden);
        }
      }
      syncSettingsEntryState(false);
      restoreSettingsReturnState(returnState, restoreFocus);
      settingsReturnState = null;
    };

    closeNotificationContextMenu();
    closeNotificationHideDialog();
    closeLanguageRestartDialog({ restoreFocus: false });
    stopTransferNumberRepeat();
    accountSettings.reset();
    if (currentPage === "trusted-hosts") {
      closeTrustedHosts({ restoreFocus: false });
    }
    if (currentPage === "markdown-help") {
      currentPage = "chats";
      selectPage("chats");
    }
    if (currentPage.startsWith("about-")) selectPage("about");
    aboutNavigationGeneration += 1;
    aboutNavigationStack = [];
    aboutNavigationTrigger = null;
    keybindSettings.stopRecording();
    keybindSettings.releaseHeldActions();
    stopAudioTest({ discard: true });
    teardownPttHotkeyEditor();
    detachVadMeterListener();
    audioDevices?.stop();
    closeWhisperListMenu();
    closeWhisperListInlineEditor();
    closeWhisperDeleteConfirm({ restoreFocus: false });
    whisperUi?.unmountEmbedded?.();
    whisperUi?.close();
    dispatchWhisperPreview(whisperLivePreviewEnabled, false);
    whisperLivePreviewEnabled = true;
    renderWhisperLivePreview(labelsForLanguage(normalizedPreferences().language));
    syncSettingsEntryState(false);
    if (shouldAnimate) {
      dialog.dataset.settingsPhase = "closing";
      if (settingsCategoriesRailHost) {
        settingsCategoriesRailHost.dataset.settingsPhase = "closing";
      }
      settingsAnimationTimer = window.setTimeout(finishClose, 200);
    } else {
      finishClose();
    }
  }
  dialog.querySelector("[data-settings-sidebar-close] button")?.addEventListener(
    "click",
    () => closeSettingsActivity(),
  );
  function openSettings({ page = currentPage, trigger = null } = {}) {
    const opensActivity = dialog.hidden;
    if (opensActivity) {
      window.clearTimeout(settingsAnimationTimer);
      settingsAnimationTimer = 0;
      const surface = settingsSurfaceForTrigger(trigger);
      lastTrigger = trigger || settingsTriggerForSurface(surface);
      settingsReturnState = captureSettingsReturnState(
        lastTrigger,
        surface,
      );
      settingsRoot?.setAttribute("data-settings-open", "");
      settingsRoot?.setAttribute("data-settings-surface", surface);
      dialog.dataset.settingsSurface = surface;
      syncSettingsCategoriesSidebarMode();
      mainScreen?.toggleAttribute("data-settings-open", surface === "connected");
      if (connectContent && surface === "connect") {
        connectContent.inert = true;
        connectContent.setAttribute("aria-hidden", "true");
      }
    }
    if (!languageRestartPopup.hidden) closeLanguageRestartDialog({ restoreFocus: false });
    sync();
    refreshUserThemesForAppearance();
    ensureAudioDevices().start();
    void ensureAudioDevices().refresh();
    selectPage(page);
    if (dialog.hidden) {
      dialog.hidden = false;
      dialog.dataset.settingsPhase = "opening";
      syncSettingsCategoriesSidebarMode();
      syncSettingsEntryState(
        true,
        dialog.dataset.settingsSurface || settingsSurfaceForTrigger(),
      );
      if (settingsSidebarAnimationEnabled()) {
        settingsAnimationTimer = window.setTimeout(() => {
          if (!dialog.hidden && dialog.dataset.settingsPhase === "opening") {
            dialog.dataset.settingsPhase = "open";
          }
          settingsAnimationTimer = 0;
        }, 200);
      } else {
        dialog.dataset.settingsPhase = "open";
      }
    }
    if (currentPage === "audio") attachVadMeterListener();
    dispatchWhisperPreview();
    const focusAtOpen = document.activeElement;
    requestAnimationFrame(() => {
      if (dialog.hidden) return;
      updateSettingsNavigationScrollbar();
      if (document.activeElement !== focusAtOpen && document.activeElement !== document.body) return;
      const selectedNavigation = dialog.querySelector('[data-setting-tab][aria-current="page"]');
      if (trigger && selectedNavigation) {
        selectedNavigation.focus({ preventScroll: true });
      } else {
        dialog.focus({ preventScroll: true });
      }
    });
  }
  document.querySelectorAll("[data-open-settings]").forEach(button => {
    button.addEventListener("click", event => {
      if (settingsActivityAction(!dialog.hidden) === "close") {
        closeSettingsActivity();
        return;
      }
      openSettings({
        page: currentPage,
        trigger: button,
      });
    });
  });
  function handleSettingsEscape(event) {
    if (event.key !== "Escape" || event.defaultPrevented || dialog.hidden) return;
    event.preventDefault();
    closeSettingsActivity();
  }
  document.addEventListener("keydown", handleSettingsEscape);

  window.addEventListener("tsweb:user-theme-state", handleUserThemeRuntimeState);
  window.addEventListener("resize", () => {
    syncSettingsCategoriesSidebarMode();
    syncSettingsEntryState(
      !dialog.hidden,
      dialog.hidden ? null : dialog.dataset.settingsSurface,
    );
    closeNotificationContextMenu();
    closeNotificationHideDialog();
  });
  window.addEventListener("storage", handleWhisperReceiveModeStorage);
  window.addEventListener("storage", handleIdentityBookmarkStorage);
  window.addEventListener("storage", handleRemoteAppsStorage);
  whisperListStore?.subscribe?.(() => {
    renderWhisperListControls();
    if (!dialog.hidden && currentPage === "whispers") dispatchWhisperPreview();
  });
  selectPage("account");
  if (document.fonts?.ready) {
    document.fonts.ready.then(updateSettingsNavigationScrollbar);
  }
  updateSettingsNavigationScrollbar();
  syncSettingsEntryState(!dialog.hidden);
  sync();
  queueMicrotask(() => {
    window.dispatchEvent(new CustomEvent(SETTINGS_READY_EVENT, {
      detail: {
        version: 1,
        defaults: { ...SETTINGS_DEFAULTS },
        values: managedValues(),
      },
    }));
  });
  return {
    close: closeSettingsActivity,
    containsFocus: () => !dialog.hidden && dialog.contains(document.activeElement),
    setLocalTalking(talking) {
      audioPage.querySelector(".ts-audio-talk-status")?.classList.toggle("talking", talking);
    },
    sync,
    open: openSettings,
    chooseServerAvatar: accountSettings.chooseServerAvatar,
    deleteServerAvatar: accountSettings.deleteServerAvatar,
    getValues: () => managedValues(),
    getSetting: key => managedValues()[key],
    dispose() {
      stopAudioTest({ discard: true });
      detachVadMeterListener();
      teardownPttHotkeyEditor();
      window.removeEventListener("tsweb:audio-test-result", handleAudioTestResult);
      window.removeEventListener("tsweb:audio-processing-status", handleAudioProcessingStatus);
      window.removeEventListener("tsweb:user-theme-state", handleUserThemeRuntimeState);
      document.removeEventListener("keydown", handleSettingsEscape);
      window.removeEventListener("storage", handleWhisperReceiveModeStorage);
      window.removeEventListener("storage", handleIdentityBookmarkStorage);
      window.removeEventListener("storage", handleRemoteAppsStorage);
      for (const pending of audioTestPendingRequests.values()) {
        clearTimeout(pending.timeout);
        pending.reject(new Error("Settings were disposed"));
      }
      audioTestPendingRequests.clear();
      audioDevices?.stop();
    },
  };
}
