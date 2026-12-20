import { AUDIO_CLIENT_STATE_FIELDS, AUDIO_IMMEDIATE_STATE_FIELDS } from "./audio-client-state.js";
import { AudioEngine, ReliableAudioClientStateSync } from "./audio.js";
import { bannerImageUrl, resolveBannerFile } from "./server-host-banner.js";
import {
  AUDIO_FADER_ZERO_UI,
  bindMemberAudioControl,
  createAudioFaderInteractionState,
  dbToGain,
  dbToUi,
  formatDb,
  formatDbCompact,
  gainToDb,
  reduceAudioFaderEvent,
  snapDb,
  syncMemberAudioControls,
} from "./audio-fader-taper.js";
import { defaultInputIdentity, planAudioDeviceReconciliation } from "./audio-device-reconciler.js";
import {
  AUDIO_FLOW,
  AUDIO_SETTING_KEYS,
  AudioSettingsModel,
} from "./audio-settings-model.js";
import { BrowserOpusCodec } from "./opus.js";
import {
  OPUS_MUSIC_CODEC,
  normalizeOpusResilience,
  opusEncoderProfile,
} from "./opus-settings-model.js";
import {
  decodeSpeakerVoiceEndFrame,
  decodeSpeakerVoiceFrame,
  encodeMicVoiceEndFrame,
  encodeMicVoiceFrame,
  voiceDecodeStreamId,
  voiceDecoderStreamIds,
} from "./voice-wire.js";
import { VoiceTransmissionState } from "./voice-transmission-state.js";
import { SETTING_KEYS, SETTINGS_DEFAULTS, setupSettings } from "./settings.js";
import {
  INSTALLED_LANGUAGES,
  SIDEBAR_ICON_VIEW_MODE,
  displaySizeToWindowScale,
  getLanguageOption,
  migrateAppearanceSettings,
  normalizeLanguage,
  normalizeLanguageTag,
  normalizeMermaidAutoload,
  normalizeSidebarIconViewMode,
  normalizeToolbarVisibility,
  updateNativeAppearanceSettings,
} from "./appearance-settings-model.js";
import { treeMemberAvatarUrl, treeMemberIcons } from "./tree-member-appearance.js";
import { upgradeMemberGroupIconRasters } from "./tree-group-icon-raster.js";
import { upgradeMemberAvatarRaster } from "./tree-member-avatar-raster.js";
import { upgradeMemberHighlightCaps } from "./tree-member-highlight-caps.js";
import { upgradeMemberNickPatch } from "./tree-member-nick-patch.js";
import { upgradeMemberMutePatch } from "./tree-member-mute-patch.js";
import { upgradeMemberStatusPatch } from "./tree-member-status-patch.js";
import { upgradeServerHeadingIcons } from "./server-heading-icons-patch.js";
import { upgradeSidebarStrip } from "./sidebar-native-strip.js";
import { upgradeNativeHeaderIcon } from "./header-icon-native.js";
import { setMytsTokenRemoteVerifier, verifyMytsToken } from "./myts-token.js";
import { memberGroupDisplay } from "./member-group-display.js";
import { createServerIconPreviews } from "./server-icon-previews.js";
import { isWebSocketActive, isWebSocketOpen } from "./websocket-state.js";
import { setupDirectory } from "./directory.js";
import { readBookmarkTree } from "./directory-server-bookmarks.js";
import { readOpenBookmarks } from "./restore-bookmarks.js";
import { setupToolbarMenus } from "./session-toolbar-menu.js";
import { attachServerDocument, isServerDocument } from "./server-sessions.js";
import { setupWorkspaceActions } from "./workspace-actions.js";
import { renderServerWelcome } from "./server-welcome.js";
import { setupRecentServerEvents } from "./recent-server-events.js";
import { setupVoiceMenus } from "./voice-menus.js";
import { readSharedServerLink } from "./shared-server-link.js";
import { parseTs3ImageSource } from "./markdown-image-source.js";
import { WhisperListStore, createWhisperListsUi } from "./whisper-lists.js";
import {
  pruneWhisperDirectTargets,
  resolveWhisperChannelPath,
  resolveWhisperPreviewTargets,
  resolveWhisperWireTargets,
} from "./whisper-preview.js";
import { createWhisperSync, createWhisperSyncStorage } from "./whisper-sync.js";
import { setupTreeSelection } from "./tree-selection.js";
import {
  EXPLICIT_CLICK_KIND,
  createExplicitClickController,
} from "./explicit-click.js";
import {
  ACTIVITY_SLIDEOVER_LAYOUT,
  activitySlideoverGeometry,
} from "./activity-slideover.js";
import {
  browserChannelBannerUrl,
  channelAvatarSources,
  channelPreviewFallback,
  channelTreeInverseIndent,
  channelTreeIndent,
  parseChannelSpacer,
  repeatSpacerCount,
} from "./tree-channel-presentation.js";
import { hydrateNativeChannelTitles } from "./native-title.js";
import { setupConnectionBlocked } from "./connection-blocked.js";
import {
  connectionFailureShouldShowOverlay,
  createReconnectController,
  shouldReconnectAfterDisconnect,
  shouldStopReconnectAfterParameterInvalid,
} from "./connection-reconnect.js";
import { setupConnectionStatus } from "./connection-status.js";
import { withFileTransferRates } from "./connection-info.js";
import {
  ContentModeRegistry,
  EvictableKeepAlive,
  captureDetailViewState,
  renderedViewKey,
  restoreDetailViewState,
} from "./content-mode-cache.js";
import { mountChatTools, renderChatMarkdown } from "./chat-tools.js";
import {
  CHAT_SESSION_KIND,
  ChatSessionStore,
  chatDomMessageKey,
  conversationKeyForMessage,
} from "./chat-sessions.js";
import {
  chatHistoryScope,
  chatHistoryStorageKey,
  planChatHistoryMigration,
  readChatHistory,
  removeMigratedChatHistory,
  writeChatHistory,
} from "./chat-history.js";
import { createChatHistoryServerIdentityState } from "./chat-history-scope-state.js";
import { mountChatSearchWorkspace } from "./chat-search-workspace.js";
import { createTsDetails, safeMediaUrl } from "./ts-details.js";
import { createFileTransferStore } from "./file-transfers.js";
import { normalizeTransferPreferences, transferRatesInBytes, updateTransferPreference } from "./transfer-preferences.js";
import { chooseChannelDownloadLocation, saveChannelDownload } from "./download-location.js";
import {
  readRecordingDirectory,
  writeRecordingDirectory,
} from "./download-directory-preference.js";
import { sendChannelUpload } from "./resumable-upload.js";
import {
  HOTKEY_ACTION_EVENT,
  HOTKEY_CHANGED_EVENT,
  HOTKEY_CONFLICT_EVENT,
  formatBindingDisplay,
  getPrimaryBinding,
} from "./keybind-settings.js";
import {
  NOTIFICATION_EVENT_SUBTYPES,
  NOTIFICATION_EVENT_TYPES,
  createNotificationSoundPlayer,
  notificationSubtypeForRecordingCue,
} from "./notification-sounds.js";
import {
  TALK_POWER_MESSAGE_MAX_LENGTH,
  TALK_POWER_NOTIFICATION_MODE,
  doesClientNeedTalkPower,
  hasPendingTalkPowerRequest,
  normalizeTalkPowerReason,
  resolveTalkPowerNotificationMode,
} from "./talk-power-notification-model.js";
import { createChannelDropAction, createChannelItemAction } from "./channel-create-request.js";
import {
  CHANNEL_JOIN_FAILURE,
  classifyChannelJoinFailure,
} from "./channel-join-result.js";
import {
  buildChannelInviteUrl,
  clearChannelInviteFromUrl,
  readChannelInvite,
} from "./channel-invite.js";
import {
  disableUserTheme,
} from "./user-themes.js";
import {
  createUserThemePreferenceRuntime,
} from "./user-theme-preference.js";
import {
  loadAndRepairWhisperReceiveMode,
  normalizeWhisperReceiveMode,
  receiveModeFromStorageEvent,
  WHISPER_RECEIVE_MODE,
  WHISPER_RECEIVE_STORAGE_KEY,
  writeWhisperReceiveMode,
} from "./whisper-receive-mode.js";
import {
  IDENTITY_STORE_KEY,
  activeIdentity,
  identityRecordUuid,
  readIdentityStore,
  removeIdentity as removeStoredIdentity,
  selectIdentity as selectStoredIdentity,
  setDefaultIdentity as setStoredDefaultIdentity,
  updateIdentity as updateStoredIdentity,
  upsertIdentity as upsertStoredIdentity,
  writeIdentityStore,
} from "./identity-store.js";
import {
  clientIdentityMatches,
  mergeClientFields,
  mergeClientSnapshot,
  resolveEventMemberIdentity,
} from "./client-field-merge.js";

const hostedSession = isServerDocument();
let serverSessions;
let captureOwned = !hostedSession;
function workspaceActive() {
  return serverSessions?.active ?? !hostedSession;
}

const THEME_STORAGE_KEY = "tsweb_theme";
const THEME_MODES = ["auto", "light", "dark"];
const AUDIO_STORAGE_KEY = "tsweb_audio_preferences";
const LAST_CONNECTION_STORAGE_KEY = "tsweb_last_connection";
const MIC_MODES = ["open", "ptt", "muted"];
const PTT_RELEASE_DELAYS = [0, 100, 300, 500];
const REMOVED_CHANNEL_CACHE_TTL_MS = 5000;
const SELF_FOCUS_DURATION_MS = 200;
const LANGUAGE_STORAGE_KEY = "tsweb_language";
const LANGUAGES = INSTALLED_LANGUAGES.map(language => language.code);
const WORKSPACE_STORAGE_KEY = "tsweb_workspace_preferences";
const TRANSFER_STORAGE_KEY = "tsweb_transfer_preferences";
const whisperReceiveModeStorage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();
let whisperReceiveMode = loadAndRepairWhisperReceiveMode(
  whisperReceiveModeStorage,
  WHISPER_RECEIVE_STORAGE_KEY,
).mode;
let whisperReceiveModeRevision = 0;
const identityStorage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();
const chatHistoryStorage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();
let identityStore = readIdentityStore(identityStorage);
if (new URLSearchParams(window.location.search).has("tsweb-capture-identity")) {
  window.__tswebCaptureIdentity = () => activeIdentity(identityStore)?.identity || "";
}
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const runtimeConfig = {
  serverAddressLocked: false, channelFiles: false, channelUploads: false, channelFileMutations: false,
  channelFileBatchDelete: false,
  serverIcons: false,
  serverPermissions: false,
  serverSnapshots: false,
  serverBans: false,
  serverClientList: false,
  serverTempPasswords: false,
  privilegeKeys: false,
  serverWelcome: false,
  serverSettings: false,
  nativeText: false,
  nativeIcons: false,
  channelFileLinkAddress: "", channelFileLinkUid: "",
  channelTransferLimits: false, channelFilesSameOrigin: false, channelDownloadResume: false, channelUploadResume: false,
};
let transferPreferences = normalizeTransferPreferences();
try {
  transferPreferences = normalizeTransferPreferences(JSON.parse(localStorage.getItem(TRANSFER_STORAGE_KEY)));
} catch {}
let transferPreferencesSaveFailed = false;
let transferLimitRevision = 0;
let transferRateSyncFailed = false;
let downloadDirectory;
let lastDownloadDirectory;
const notificationSounds = createNotificationSoundPlayer();
const fileTransfers = createFileTransferStore({
  parallel: direction => direction === "up" ? transferPreferences.transferConcurrentUploads : transferPreferences.transferConcurrentDownloads,
  onComplete: announceFileTransfer,
});
const channelDownloads = new Map();
const channelUploads = new Map();

const TALK_POWER_ENGLISH_FALLBACKS = Object.freeze({
  "client.talk_power.insufficient.info": "You have joined a moderated voice channel. Request Talk Power for the ability to broadcast your voice.",
  "client.talk_power.request.pending": "Request is pending…",
  "client.talk_power.request.pending.info": "Your Talk Power request has been added to the channel moderation queue and is waiting to be reviewed.",
  "universal.more": "more",
});

const TRANSLATIONS = {
  en: {
    "brand.caption": "Browser voice client",
    "nav.server_info": "Server Information",
    "channel.current.chat.button.show": "Show current Channel Chat",
    "channel.current.chat.button.showing": "Showing current Channel Chat",
    "connection.status": "Connection Status",
    "video.action.start_stream": "Start Stream",
    "universal.coming_soon": "Coming Soon",
    "channel.join_timeout": "The server did not confirm the channel change.",
    "channel.error_title": "An error occurred",
    "channel.capacity_warning": "Max clients reached",
    "channel.error_code": "An error occurred: {code}",
    "channel.edit_property_failed": "Failed to set property '{property}' for reason: {reason}",
    "channel.edit_generic_failed": "Failed to set property for reason: {reason}",
    "error.server.client_is_flooding": "client is flooding",
    "server.edit.error.generic": "Failed to set property: {msg}",
    "server.edit.error.property": "Failed to set property {property}: {msg}",
    "hotkey.selection_required": "Select a client or whisper list before using this hotkey.",
    "hotkey.desktop_only": "This hotkey requires the TeamSpeak desktop client.",
    "message.member_joined": "{nickname} joined the channel",
    "message.member_left": "{nickname} left the channel",
    "connect.heading": "Connect to TeamSpeak",
    "connect.subtitle": "Guest connection",
    "entry.servers": "Server",
    "entry.interface_settings": "Interface settings",
    "entry.features_aria": "Connection privacy",
    "entry.feature_guest": "Connect as a guest with a server address and nickname. Official TeamSpeak account credentials are never requested.",
    "entry.feature_local": "Server connection details, including the server password, stay in this browser for your next direct connection.",
    "nav.settings": "Settings",
    "nav.events": "Notifications",
    "filetransfer.finished_upload": "{file} uploaded",
    "filetransfer.finished_download": "{file} downloaded",
    "filetransfer.open_file_browser": "Open File Browser",
    "nav.whisper_lists": "Whisper Lists",
    "common.optional": "(optional)",
    "connect.title": "Connect to server",
    "connect.description": "Enter the server details to start a voice session.",
    "connect.address": "Server address or invite",
    "connect.address_placeholder": "IP / domain / server address",
    "connect.nickname": "Nickname",
    "connect.nickname_placeholder": "Guest nickname",
    "connect.server_password": "Server password",
    "connect.default_channel": "Default channel",
    "connect.channel_placeholder": "Lobby",
    "connect.channel_password": "Channel password",
    "connect.advanced": "Advanced connection options",
    "connect.button": "Connect",
    "connect.connecting_button": "Connecting…",
    "connect.storage_note": "Address and nickname are stored in this browser. Passwords are not stored.",
    "universal.password": "Password",
    "connect.no_account": "No TeamSpeak account or official credentials are required.",
    "identity.saved": "Saved TeamSpeak identity ready; it will be reused.",
    "identity.new": "A private TeamSpeak identity will be created after connecting.",
    "status.not_connected": "Not connected",
    "nav.channels": "Channels",
    "nav.clients": "Members",
    "nav.chat": "Chat",
    "action.join": "Join",
    "action.disconnect": "Disconnect",
    "action.minimize": "Minimize",
    "action.close": "Close",
    "action.fullscreen": "Toggle full screen",
    "chat.placeholder": "Send Message",
    "chat.send": "Send",
    "chat.search.empty": "There seems to be no matches…",
    "chat.search.error.term_required": "Enter a search term",
    "chat.search.in_progress": "Searching…",
    "chat.search.placeholder": "Search… e.g. Cookies from sender:{name}",
    "chat.search.provider.results": "No results | View result | {count} results found",
    "sidebar.search.chat.search": "Local Search",
    "universal.back": "Back",
    "universal.close": "Close",
    "universal.copy_to_clipboard": "Copy to clipboard",
    "client.info.user_tag": "User Tag",
    "channel.create": "Create Channel",
    "channel.flags.moderated": "Moderated",
    "universal.expand": "Expand",
    "universal.next": "Next",
    "universal.previous": "Previous",
    "universal.search": "Search",
    "universal.show.in_chat": "Show in chat",
    "audio.mic_short": "Mic",
    "audio.out_short": "Out",
    "audio.mic_volume": "Microphone volume",
    "audio.output_volume": "Master output volume",
    "audio.mic_on": "Mic on",
    "audio.mic_on_title": "Microphone on · Click for push-to-talk",
    "audio.hold": "Hold to talk",
    "audio.talking": "Talking",
    "audio.ptt_title": "Push-to-talk · Hold this button to talk; click for mute",
    "audio.muted": "Muted",
    "audio.muted_title": "Microphone muted · Click to turn it on",
    "audio.unavailable": "Mic unavailable",
    "audio.unavailable_title": "Microphone is unavailable in this browser",
    "theme.auto": "Auto",
    "theme.light": "Light",
    "theme.dark": "Dark",
    "theme.currently": "currently {theme}",
    "theme.title": "Theme: {theme}{detail}",
    "theme.switch": "Click to switch",
    "language.switch": "切换到中文",
    "message.bridge_closed": "Connection closed before TeamSpeak login completed.",
    "message.password_save_unconfirmed": "The connection closed before the server confirmed the password change.",
    "message.server_request_timeout": "The server did not respond to this request.",
    "message.bridge_failed": "Cannot connect to the local WebSocket bridge.",
    "message.connected": "Connected to server as {nickname}",
    "message.disconnected": "Disconnected{reason}",
    "message.kicked": "Kicked from the server{reason}",
    "connection.lost": "Connection Lost!",
    "connection.reconnecting": "Trying to reconnect…",
    "connection.waiting": "Waiting to connect…",
    "connection.position": "Position in queue",
    "connection.reason": "Reason:",
    "connection.abort": "Abort",
    "connection.unknown_reason": "Connection lost",
    "connection.failed": "Failed to establish connection to TeamSpeak server",
    "connection.address": "Address:",
    "connection.retry": "Retry",
    "connection.password_required": "Server Password Required",
    "connection.password_required_info": "This TeamSpeak Server requires a password to connect",
    "connection.show_password": "Show",
    "connection.hide_password": "Hide",
    "connection.password_required_error": "Enter the server password.",
    "connection.identity_required": "A higher identity security level is required.",
    "connection.security_level_needed": "You need a higher security level to connect to this server.",
    "connection.security_level": "Security Level",
    "connection.security_level_target": "Target security level",
    "connection.security_level_improve": "Improve",
    "connection.security_level_stop": "Stop",
    "connection.security_level_reading": "Reading the current security level…",
    "connection.security_level_improving": "Improving from level {level} to {target}…",
    "connection.security_level_ready": "Security level {level} meets this server's requirement.",
    "connection.security_level_failed": "The security level could not be improved.",
    "message.banned": "Banned from the server{reason}",
    "message.error": "Error: {message}",
    "message.poked": "Poked by {name}: {message}",
    "message.joined": "Joined channel",
    "message.codec_error": "Voice codec error: {message}",
    "message.voice_unavailable": "Voice is unavailable: this browser needs WebAssembly support.",
    "message.mic_unavailable": "Microphone unavailable (you can still hear others): {message}",
    "message.permission_denied": "permission denied",
    "message.connecting": "Connecting to the TeamSpeak server…",
    "message.timeout": "TeamSpeak connection timed out after 35 seconds.",
    "message.connection_init_timeout": "TeamSpeak connection initialization failed. The server did not finish the voice handshake.",
    "server.fallback": "TeamSpeak Server",
    "client.you": "you",
    "client.mute": "Mute {nickname}",
    "client.unmute": "Unmute {nickname}",
    "client.volume": "Volume for {nickname}",
    "client.volume_settings": "Volume",
    "client.empty": "No clients in this channel",
    "client.status.input_disabled": "Microphone Disabled",
    "client.status.local_muted": "Local Muted",
    "client.status.output_disabled": "Speakers/Headphones Disabled",
    "client.status.output_muted": "Speakers/Headphones Muted",
    "client.talk_power": "Talk Power",
    "client.talk_power.request": "Talk Power Request",
    "client.talk_power.request.with_reason": "Talk Power Request:\n{reason}",
    "client.talk_power.insufficient": "Insufficient Talk Power",
    "channel.chat.events.client.poke.received": "{invoker} poked you: {message}",
    "channel.chat.events.client.poked_you": "Poked you",
    "chat.error.sending": "Error while sending the message",
    "client.action.kick.channel.information": "Kick the user back to the Default Channel.",
    "client.action.kick.channel.multi": "Kick {count} users from the Channel",
    "client.action.kick.channel.title": "Kick from Channel",
    "client.action.kick.server.information": "Kick the user from this TeamSpeak Server.",
    "client.action.kick.server.multi": "Kick {count} clients from the Server",
    "client.action.kick.server.title": "Kick from Server",
    "client.action.kick.user": "Kick {name}",
    "client.action.message.button": "Send Message | Send Messages",
    "client.action.message.information": "Send a text message to all selected Users",
    "client.action.message.multi": "Message {count} Users",
    "client.action.message.placeholder": "Optional Message",
    "client.action.message.title": "Text Message",
    "client.action.poke.information": "Get the users attention with a sound notification, along with a message you specify.",
    "client.action.poke.multi": "Poke {count} Users",
    "client.action.poke.placeholder": "Type a reply",
    "client.action.poke.title": "Poke",
    "client.action.poke.user": "Poke {name}",
    "client.action.reason.placeholder": "Optional Reason",
    "client.avatar.set": "Set Avatar",
    "client.avatar.delete": "Delete Avatar",
    "client.avatar.delete.warning": "Delete your Avatar? This cannot be undone!",
    "client.avatar.set.error": "Failed to set avatar: {msg}",
    "client.avatar.delete.error": "Failed to delete avatar: {msg}",
    "universal.dismiss": "Dismiss",
    "universal.error": "Error",
    "universal.reply": "Reply",
    "universal.details": "Details",
    "universal.more": "more",
    "universal.cancel": "Cancel",
    "universal.request": "Request",
    "client.info.streaming": "Streaming",
    "client.info.channel_commander.title": "Channel Commander",
    "client.info.priority_speaker.title": "Priority Speaker",
    "client.info.icon": "Client Icon",
    "client.info.recording": "Recording",
    "client.info.recording.short": "REC",
    "server.recording.title": "Local Recording",
    "server.recording.status.paused": "Paused",
    "server.footer_buttons.server.log.recent": "Recent Server Events",
    "server.footer_buttons.server.log.extended": "Extended Server Events",
    "server.log.empty": "No events",
    "server.log.empty.subtitle": "Nothing happened so far.",
    "notification.pending.tooltip": "Number of pending notifications",
    "notification.dismiss_all": "Dismiss All",
    "settings.whisper.history": "Whisper History",
    "whisper.history.delete": "Delete whisper history",
    "moderation_queue.title": "Moderation Queue",
    "moderation_queue.talk_power.empty": "No Requests",
    "moderation_queue.talk_power.empty.info": "Nobody is requesting Talk Power right now.",
    "universal.disconnected": "Disconnected",
    "universal.reject": "Reject",
    "time.format.last_day": "{timeFormat} - ddd",
    "universal.accept": "Accept",
    "universal.away": "Away",
    "away.toggle.menu.away_message": "Away Message",
    "away.toggle.menu.away_message_description": "Set a message to let others know the reason why you are away.",
    "away.toggle.menu.button.available_on_all_servers": "Available on all servers",
    "away.toggle.menu.button.available_on_current_server": "Available on current server",
    "away.toggle.menu.button.away_on_all_servers": "Away on all servers",
    "away.toggle.menu.button.away_on_current_server": "Away on current server",
    "away.toggle.menu.button.set_away_message": "Set Away Message",
    "away.toggle.menu.first_menu_title": "Online Status",
    "away.toggle.menu.set_on": "Set on",
    "away.toggle.menu.set_on.all_servers": "All Servers",
    "away.toggle.menu.set_on.current_server": "Current Server",
    "settings.audio.speakers_headphones": "Speakers/Headphones",
    "toolbar.mute.all": "Mute on All Servers",
    "toolbar.mute.current": "Mute on Current Server",
    "toolbar.unmute.all": "Unmute on All Servers",
    "toolbar.unmute.current": "Unmute on Current Server",
    "universal.available": "Available",
    "universal.updates": "Update",
    "settings.notifications.self.capture.deactivated": "Microphone muted",
    "text.pm": "PM",
    "text.server": "Server",
    "text.channel": "channel",
    "layout.resize_channels": "Resize channels panel",
    "layout.resize_chat": "Resize chat panel",
    "layout.show_details": "Show details",
    "layout.hide_details": "Hide details",
    ...TALK_POWER_ENGLISH_FALLBACKS,
  },
  zh: {
    "brand.caption": "浏览器语音客户端",
    "connect.heading": "连接 TeamSpeak",
    "connect.subtitle": "访客直连",
    "entry.servers": "服务器",
    "entry.interface_settings": "界面设置",
    "entry.features_aria": "连接隐私说明",
    "entry.feature_guest": "使用服务器地址和访客昵称即可加入，网页不会请求 TeamSpeak 官方账号凭据。",
    "entry.feature_local": "服务器连接信息（包括服务器密码）只保存在当前浏览器中，方便下次直连。",
    "nav.settings": "设置",
    "nav.server_info": "服务器信息",
    "channel.current.chat.button.show": "显示当前频道聊天",
    "channel.current.chat.button.showing": "正在显示当前频道聊天",
    "connection.status": "连接状态",
    "video.action.start_stream": "开始直播",
    "universal.coming_soon": "即将推出",
    "channel.join_timeout": "服务器未确认频道切换。",
    "channel.error_title": "发生了错误",
    "channel.capacity_warning": "达到最大客户端数量",
    "channel.error_code": "发生了错误：{code}",
    "channel.edit_property_failed": "无法设置属性“{property}”，原因：{reason}",
    "channel.edit_generic_failed": "设置属性失败，原因：{reason}",
    "error.server.client_is_flooding": "客户端正在泛洪",
    "server.edit.error.generic": "设置属性失败：{msg}",
    "server.edit.error.property": "设置 {property} 属性失败：{msg}",
    "hotkey.selection_required": "请先选择成员或密语列表，再使用此热键。",
    "hotkey.desktop_only": "此热键需要 TeamSpeak 桌面客户端。",
    "message.member_joined": "{nickname} 加入了频道",
    "message.member_left": "{nickname} 离开了频道",
    "nav.events": "通知",
    "filetransfer.finished_upload": "{file} 已上传",
    "filetransfer.finished_download": "{file} 已下载",
    "filetransfer.open_file_browser": "打开文件浏览器",
    "nav.whisper_lists": "密语列表",
    "common.optional": "（可选）",
    "connect.title": "连接服务器",
    "connect.description": "填写服务器信息以开始语音会话。",
    "connect.address": "服务器地址或邀请链接",
    "connect.address_placeholder": "IP / 域名 / 服务器地址",
    "connect.nickname": "昵称",
    "connect.nickname_placeholder": "访客昵称",
    "connect.server_password": "服务器密码",
    "connect.default_channel": "默认频道",
    "connect.channel_placeholder": "大厅",
    "connect.channel_password": "频道密码",
    "connect.advanced": "高级连接选项",
    "connect.button": "连接",
    "connect.connecting_button": "正在连接…",
    "connect.storage_note": "服务器地址和昵称保存在当前浏览器中，密码不会保存。",
    "universal.password": "密码",
    "connect.no_account": "无需 TeamSpeak 账号或官方账号凭据，使用访客身份即可连接。",
    "identity.saved": "已保存 TeamSpeak 身份，连接时将继续复用。",
    "identity.new": "连接后将创建并保存一个专用 TeamSpeak 身份。",
    "status.not_connected": "未连接",
    "nav.channels": "频道",
    "nav.clients": "成员",
    "nav.chat": "聊天",
    "action.join": "加入",
    "action.disconnect": "断开连接",
    "action.minimize": "最小化",
    "action.close": "关闭",
    "action.fullscreen": "切换全屏",
    "chat.placeholder": "发送消息",
    "chat.send": "发送",
    "chat.search.empty": "似乎没有匹配项…",
    "chat.search.error.term_required": "输入搜索词",
    "chat.search.in_progress": "正在搜索…",
    "chat.search.placeholder": "搜索… 例如来自 sender:{name} 的 Cookie",
    "chat.search.provider.results": "无结果 | 查看结果 | 找到 {count} 个结果",
    "sidebar.search.chat.search": "本地搜索",
    "universal.back": "返回",
    "universal.close": "关闭",
    "universal.copy_to_clipboard": "复制到剪贴板",
    "client.info.user_tag": "用户标签",
    "channel.create": "创建频道",
    "channel.flags.moderated": "受控",
    "universal.expand": "展开",
    "universal.next": "下一个",
    "universal.previous": "上一个",
    "universal.search": "搜索",
    "universal.show.in_chat": "在聊天中显示",
    "audio.mic_short": "麦克风",
    "audio.out_short": "输出",
    "audio.mic_volume": "麦克风音量",
    "audio.output_volume": "总输出音量",
    "audio.mic_on": "麦克风开启",
    "audio.mic_on_title": "麦克风已开启 · 点击切换为按键说话",
    "audio.hold": "按住说话",
    "audio.talking": "正在说话",
    "audio.ptt_title": "按键说话 · 长按此按钮说话，点击切换为静音",
    "audio.muted": "已静音",
    "audio.muted_title": "麦克风已静音 · 点击开启",
    "audio.unavailable": "麦克风不可用",
    "audio.unavailable_title": "此浏览器无法使用麦克风",
    "theme.auto": "自动",
    "theme.light": "日间",
    "theme.dark": "夜间",
    "theme.currently": "当前为{theme}",
    "theme.title": "主题：{theme}{detail}",
    "theme.switch": "点击切换",
    "language.switch": "Switch to English",
    "message.bridge_closed": "TeamSpeak 登录完成前连接已关闭。",
    "message.password_save_unconfirmed": "服务器确认密码更改前，连接已关闭。",
    "message.server_request_timeout": "服务器未响应此请求。",
    "message.bridge_failed": "无法连接本地 WebSocket 网桥。",
    "message.connected": "已以 {nickname} 身份连接服务器",
    "message.disconnected": "已断开连接{reason}",
    "message.kicked": "已被服务器踢出{reason}",
    "connection.lost": "连接丢失！",
    "connection.reconnecting": "正在尝试重新连接…",
    "connection.waiting": "正在等待连接…",
    "connection.position": "排队位置",
    "connection.reason": "原因：",
    "connection.abort": "中止",
    "connection.unknown_reason": "连接丢失",
    "connection.failed": "无法与 TeamSpeak 服务器建立连接",
    "connection.address": "地址：",
    "connection.retry": "重试",
    "connection.password_required": "需要服务器密码",
    "connection.password_required_info": "此 TeamSpeak 服务器需要密码才能连接",
    "connection.show_password": "显示",
    "connection.hide_password": "隐藏",
    "connection.password_required_error": "请输入服务器密码。",
    "connection.identity_required": "该服务器要求更高的身份安全级别。",
    "connection.security_level_needed": "您需要更高的安全级别才能连接到该服务器。",
    "connection.security_level": "安全级别",
    "connection.security_level_target": "目标安全级别",
    "connection.security_level_improve": "提升",
    "connection.security_level_stop": "停止",
    "connection.security_level_reading": "正在读取当前安全级别…",
    "connection.security_level_improving": "正在从 {level} 级提升到 {target} 级…",
    "connection.security_level_ready": "安全级别 {level} 已达到该服务器的要求。",
    "connection.security_level_failed": "无法提升安全级别。",
    "message.banned": "已被服务器封禁{reason}",
    "message.error": "错误：{message}",
    "message.poked": "{name} 戳了你：{message}",
    "message.joined": "已加入频道",
    "message.codec_error": "语音编解码器错误：{message}",
    "message.voice_unavailable": "语音不可用：此浏览器需要支持 WebAssembly。",
    "message.mic_unavailable": "麦克风不可用（仍可听到其他人）：{message}",
    "message.permission_denied": "权限被拒绝",
    "message.connecting": "正在连接 TeamSpeak 服务器…",
    "message.timeout": "TeamSpeak 连接在 35 秒后超时。",
    "message.connection_init_timeout": "TeamSpeak 连接初始化失败，服务器没有完成语音握手。",
    "server.fallback": "TeamSpeak 服务器",
    "client.you": "你",
    "client.mute": "静音 {nickname}",
    "client.unmute": "取消静音 {nickname}",
    "client.volume": "{nickname} 的音量",
    "client.volume_settings": "音量",
    "client.empty": "此频道暂无客户端",
    "client.status.input_disabled": "麦克风已禁用",
    "client.status.local_muted": "本地静音",
    "client.status.output_disabled": "扬声器/耳机已禁用",
    "client.status.output_muted": "扬声器/耳机已静音",
    "client.talk_power": "发言权限",
    "client.talk_power.request": "发言权限请求",
    "client.talk_power.request.with_reason": "发言权限请求：\n{reason}",
    "client.talk_power.insufficient": "发言权限不足",
    "client.talk_power.insufficient.info": "您加入了一个受限制的语音频道。请求发言权限后才能广播语音。",
    "client.talk_power.request.pending": "请求等待处理中…",
    "client.talk_power.request.pending.info": "您的发言权限请求已添加到频道审核队列中，正在等待审核。",
    "channel.chat.events.client.poke.received": "{invoker} 戳了您一下：{message}",
    "channel.chat.events.client.poked_you": "戳了您一下",
    "chat.error.sending": "发送消息时出错",
    "client.action.kick.channel.information": "将用户踢回默认频道。",
    "client.action.kick.channel.multi": "将 {count} 个用户踢出频道",
    "client.action.kick.channel.title": "踢出频道",
    "client.action.kick.server.information": "将该用户踢出此 TeamSpeak 服务器。",
    "client.action.kick.server.multi": "将 {count} 个客户端踢出服务器",
    "client.action.kick.server.title": "踢出服务器",
    "client.action.kick.user": "踢出 {name}",
    "client.action.message.button": "发送消息 | 发送消息",
    "client.action.message.information": "向所有选定的用户发送文本消息",
    "client.action.message.multi": "向 {count} 个用户发送消息",
    "client.action.message.placeholder": "可选消息",
    "client.action.message.title": "文本消息",
    "client.action.poke.information": "通过声音通知以及您指定的消息引起用户的注意。",
    "client.action.poke.multi": "戳一下 {count} 个用户",
    "client.action.poke.placeholder": "输入回复",
    "client.action.poke.title": "戳一下",
    "client.action.poke.user": "戳一下 {name}",
    "client.action.reason.placeholder": "可选原因",
    "client.avatar.set": "设置头像",
    "client.avatar.delete": "删除头像",
    "client.avatar.delete.warning": "删除头像？此操作无法撤消！",
    "client.avatar.set.error": "无法设置头像：{msg}",
    "client.avatar.delete.error": "无法删除头像：{msg}",
    "universal.dismiss": "忽略",
    "universal.error": "错误",
    "universal.reply": "回复",
    "universal.details": "详细信息",
    "universal.more": "更多",
    "universal.cancel": "取消",
    "universal.request": "请求",
    "client.info.streaming": "正在直播",
    "client.info.channel_commander.title": "频道指挥官",
    "client.info.priority_speaker.title": "优先发言人",
    "client.info.icon": "客户端图标",
    "client.info.recording": "正在录制",
    "client.info.recording.short": "REC",
    "server.recording.title": "本地录音",
    "server.recording.status.paused": "已暂停",
    "server.footer_buttons.server.log.recent": "最近的服务器事件",
    "server.footer_buttons.server.log.extended": "扩展服务器事件",
    "server.log.empty": "无事件",
    "server.log.empty.subtitle": "目前为止无事发生。",
    "notification.pending.tooltip": "待处理通知数",
    "notification.dismiss_all": "全部忽略",
    "settings.whisper.history": "密语历史记录",
    "whisper.history.delete": "删除密语历史记录",
    "moderation_queue.title": "审核队列",
    "moderation_queue.talk_power.empty": "无请求",
    "moderation_queue.talk_power.empty.info": "目前没有人请求发言权限。",
    "universal.disconnected": "已断开连接",
    "universal.reject": "拒绝",
    "time.format.last_day": "{timeFormat} - ddd",
    "universal.accept": "接受",
    "universal.away": "离开",
    "away.toggle.menu.away_message": "离开消息",
    "away.toggle.menu.away_message_description": "设置一条消息，让其他人知道您离开的原因。",
    "away.toggle.menu.button.available_on_all_servers": "在所有服务器上设为有空",
    "away.toggle.menu.button.available_on_current_server": "在当前服务器上设为有空",
    "away.toggle.menu.button.away_on_all_servers": "在所有服务器上设为离开",
    "away.toggle.menu.button.away_on_current_server": "在当前服务器上设为离开",
    "away.toggle.menu.button.set_away_message": "设置离开消息",
    "away.toggle.menu.first_menu_title": "在线状态",
    "away.toggle.menu.set_on": "开启于",
    "away.toggle.menu.set_on.all_servers": "所有服务器",
    "away.toggle.menu.set_on.current_server": "当前服务器",
    "settings.audio.speakers_headphones": "扬声器/耳机",
    "toolbar.mute.all": "在所有服务器上静音",
    "toolbar.mute.current": "在当前服务器上静音",
    "toolbar.unmute.all": "在所有服务器上取消静音",
    "toolbar.unmute.current": "在当前服务器上取消静音",
    "universal.available": "有空",
    "universal.updates": "更新",
    "settings.notifications.self.capture.deactivated": "麦克风已静音",
    "text.pm": "私聊",
    "text.server": "服务器",
    "text.channel": "频道",
    "layout.resize_channels": "调整频道栏宽度",
    "layout.resize_chat": "调整聊天栏宽度",
    "layout.show_details": "显示详情",
    "layout.hide_details": "隐藏详情",
  },
};

let language = normalizeLanguage(document.documentElement.dataset.language);
const nativeLocaleLoads = new Map();

function translationLanguage(code) {
  return normalizeLanguage(code) === "zh_Hans" ? "zh" : normalizeLanguage(code);
}

function t(key, variables = {}) {
  const code = translationLanguage(language);
  let value = TRANSLATIONS[code]?.[key] ??
    TRANSLATIONS.en?.[key] ??
    TALK_POWER_ENGLISH_FALLBACKS[key] ??
    key;
  for (const [name, replacement] of Object.entries(variables)) {
    value = value.replaceAll(`{${name}}`, String(replacement));
  }
  return value;
}

function ensureNativeLanguagePack(code) {
  const normalized = normalizeLanguage(code);
  if (normalized === "en" || normalized === "zh_Hans") return Promise.resolve();
  if (nativeLocaleLoads.has(normalized)) return nativeLocaleLoads.get(normalized);
  const request = fetch(`/locales/${encodeURIComponent(normalized)}.json`, {
    credentials: "same-origin",
  })
    .then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then(locale => {
      if (locale && typeof locale === "object" && !Array.isArray(locale)) {
        TRANSLATIONS[normalized] = locale;
      }
    })
    .catch(error => {
      console.debug("Unable to load the TeamSpeak language pack:", normalized, error);
    });
  nativeLocaleLoads.set(normalized, request);
  return request;
}

function localizeGeneratedTitles(root) {
  root.querySelectorAll("[data-title-copy]").forEach(node => {
    const key = node.dataset.titleCopy;
    if (key) node.title = t(key, node.dataset.titleReason ? { reason: node.dataset.titleReason } : {});
  });
}

function readStoredIdentity() {
  return activeIdentity(identityStore)?.identity || undefined;
}

function commitIdentityStore(next) {
  const written = writeIdentityStore(identityStorage, next);
  if (!written) {
    throw new Error(translationLanguage(language) === "zh" ? "浏览器无法保存身份。" : "The browser cannot save identities.");
  }
  identityStore = written;
  const current = activeIdentity(identityStore);
  state.identity = current?.identity;
  state.identityUid = current?.uid || "";
  state.identityQuality = Number.isFinite(Number(current?.quality))
    ? Number(current.quality)
    : null;
  const model = identityLevelModel();
  if (model) {
    state.identityTargetQuality = model.clampTarget(
      currentIdentityQuality(),
      state.identityTargetQuality,
    );
  }
  return identityStore;
}

function storeIdentity(identity, { uid = "", quality, select = false } = {}) {
  if (typeof identity !== "string" || !identity.trim()) return;
  const current = identityStore.identities.find(record => record.identity === identity);
  commitIdentityStore(upsertStoredIdentity(identityStore, {
    ...current,
    uuid: current?.uuid || identityRecordUuid(identity),
    identity,
    uid: uid || current?.uid || "",
    quality: Number.isFinite(Number(quality)) ? Number(quality) : current?.quality || 0,
  }, { select }));
}

function publicIdentityRecord(record) {
  if (!record) return null;
  const { identity: _privateIdentity, ...metadata } = record;
  return metadata;
}

function publicIdentityState() {
  const current = activeIdentity(identityStore);
  return {
    current: publicIdentityRecord(current),
    currentUuid: current?.uuid || "",
    identities: identityStore.identities.map(publicIdentityRecord).filter(Boolean),
  };
}

function applyIdentitySelection(uuid) {
  const current = activeIdentity(identityStore);
  if (!uuid || uuid === current?.uuid) return true;
  const next = selectStoredIdentity(identityStore, String(uuid));
  if (activeIdentity(next)?.uuid !== uuid) return false;
  commitIdentityStore(next);
  refreshDirectory();
  return true;
}

function renameIdentityRecord(uuid, name) {
  const cleaned = cleanStoredString(name, 80).trim();
  if (!uuid || !cleaned) return false;
  const next = updateStoredIdentity(identityStore, String(uuid), { name: cleaned });
  if (!next.identities.some(record => record.uuid === uuid && record.name === cleaned)) return false;
  commitIdentityStore(next);
  return true;
}

function updateIdentityRecordNickname(uuid, nickname, phoneticNickname) {
  if (!uuid) return false;
  const next = updateStoredIdentity(identityStore, String(uuid), {
    nickname: cleanStoredString(nickname, 30).trim(),
    phoneticNickname: cleanStoredString(phoneticNickname, 30).trim(),
    hasCustomNickname: true,
  });
  const updated = next.identities.find(record => record.uuid === uuid);
  if (!updated) return false;
  commitIdentityStore(next);
  return true;
}

function makeIdentityRecordDefault(uuid) {
  if (!uuid) return false;
  const next = setStoredDefaultIdentity(identityStore, String(uuid));
  if (!next.identities.some(record => record.uuid === uuid && record.isDefault)) return false;
  commitIdentityStore(next);
  return true;
}

function deleteIdentityRecord(uuid) {
  if (!uuid) return false;
  const next = removeStoredIdentity(identityStore, String(uuid));
  if (next.identities.length === identityStore.identities.length) return false;
  commitIdentityStore(next);
  return true;
}

function identityImportCandidates(serialized) {
  const source = typeof serialized === "string" ? serialized.trim() : "";
  if (!source) return [];
  const candidates = [];
  const appendCandidate = (value, name = "") => {
    if (typeof value === "string") {
      const identity = value.trim();
      if (identity) candidates.push({ identity, name: cleanStoredString(name, 80).trim() });
      return;
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) return;
    if (typeof value.identity === "string") {
      appendCandidate(
        value.identity,
        value.name || value.displayName || value.display_name || name,
      );
      return;
    }
    if (Array.isArray(value.identities)) {
      value.identities.forEach(entry => appendCandidate(entry));
    }
  };

  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    appendCandidate(source);
    return candidates.slice(0, 128);
  }
  if (Array.isArray(parsed)) {
    parsed.forEach(entry => appendCandidate(entry));
  } else {
    appendCandidate(parsed);
  }
  return candidates.slice(0, 128);
}

function identityBridgeRequest(type, payload, expectedType) {
  const requestId = ++identityRequestSequence;
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(bridgeWebSocketUrl());
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        ws.close();
      } catch {
        // The request has already completed.
      }
      callback(value);
    };
    const timeout = setTimeout(() => {
      finish(
        reject,
        new Error(translationLanguage(language) === "zh" ? "身份操作超时。" : "The identity operation timed out."),
      );
    }, 15_000);
    ws.onopen = () => {
      try {
        ws.send(JSON.stringify({ type, requestId, ...payload }));
      } catch (error) {
        finish(reject, error);
      }
    };
    ws.onmessage = event => {
      if (typeof event.data !== "string") return;
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message?.type === expectedType && message.requestId === requestId) {
        finish(resolve, message);
      }
    };
    ws.onerror = () => {
      finish(
        reject,
        new Error(translationLanguage(language) === "zh" ? "无法连接身份服务。" : "The identity service is unavailable."),
      );
    };
    ws.onclose = () => {
      finish(
        reject,
        new Error(translationLanguage(language) === "zh" ? "身份服务连接已关闭。" : "The identity service connection closed."),
      );
    };
  });
}

async function createIdentityRecord(name) {
  const result = await identityBridgeRequest(
    "identityCreate",
    {},
    "identityCreateResult",
  );
  if (result.error || typeof result.identity !== "string" || !result.identity) {
    throw new Error(result.error || (translationLanguage(language) === "zh" ? "无法创建身份。" : "Unable to create the identity."));
  }
  commitIdentityStore(upsertStoredIdentity(identityStore, {
    uuid: identityRecordUuid(result.identity),
    identity: result.identity,
    uid: cleanStoredString(result.uid, 256).replace(/\s+/g, ""),
    quality: Number(result.level) || 0,
    name: cleanStoredString(name, 80).trim(),
  }, { select: true }));
  renderIdentityLevel();
  settings?.sync();
  return true;
}

async function importIdentityRecords(serialized) {
  const candidates = identityImportCandidates(serialized);
  if (candidates.length === 0) return false;
  const result = await identityBridgeRequest(
    "identityInspect",
    { identities: candidates.map(candidate => candidate.identity) },
    "identityInspectResult",
  );
  if (result.error || !Array.isArray(result.identities) ||
      result.identities.length !== candidates.length) {
    throw new Error(result.error || (translationLanguage(language) === "zh" ? "无法导入身份。" : "Unable to import the identity."));
  }
  let next = identityStore;
  result.identities.forEach((identity, index) => {
    if (!identity || typeof identity.identity !== "string" || !identity.identity) return;
    const existing = next.identities.find(record => record.identity === identity.identity);
    next = upsertStoredIdentity(next, {
      ...existing,
      uuid: existing?.uuid || identityRecordUuid(identity.identity),
      identity: identity.identity,
      uid: cleanStoredString(identity.uid, 256).replace(/\s+/g, ""),
      quality: Number(identity.level) || 0,
      name: candidates[index]?.name || existing?.name || "",
    }, { select: index === result.identities.length - 1 });
  });
  if (next === identityStore || next.identities.length === 0) return false;
  commitIdentityStore(next);
  renderIdentityLevel();
  settings?.sync();
  return true;
}

function cleanStoredString(value, maxLength) {
  return typeof value === "string" ? value.slice(0, maxLength) : "";
}

function readLastConnection() {
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_CONNECTION_STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") return null;
    const profile = {
      address: cleanStoredString(saved.address, 512).trim(),
      nickname: cleanStoredString(saved.nickname, 30).trim(),
      serverPassword: "",
      defaultChannel: cleanStoredString(saved.defaultChannel, 256).trim(),
      channelPassword: "",
      serverName: cleanStoredString(saved.serverName, 256).trim(),
      lastConnectedAt: cleanStoredString(saved.lastConnectedAt, 40),
    };
    return profile.address ? profile : null;
  } catch (_) {
    return null;
  }
}

let lastConnection = readLastConnection();
let activeChannelInvite = readChannelInvite(location.search);
const sharedServerLink = readSharedServerLink(location.search);
let inviteJoinRequested = false;

function saveLastConnection(changes) {
  const next = {
    address: cleanStoredString(changes.address ?? lastConnection?.address, 512).trim(),
    nickname: cleanStoredString(changes.nickname ?? lastConnection?.nickname, 30).trim(),
    serverPassword: "",
    defaultChannel: cleanStoredString(changes.defaultChannel ?? lastConnection?.defaultChannel, 256).trim(),
    channelPassword: "",
    serverName: cleanStoredString(changes.serverName ?? lastConnection?.serverName, 256).trim(),
    lastConnectedAt: cleanStoredString(changes.lastConnectedAt ?? lastConnection?.lastConnectedAt, 40),
  };
  if (!next.address) return;
  lastConnection = next;
  if (!workspaceActive()) return;
  try { localStorage.setItem(LAST_CONNECTION_STORAGE_KEY, JSON.stringify(next)); } catch (_) {}
}

function normalizeVolume(value, fallback = 1) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(2, number)) : fallback;
}

function normalizeMicMode(value) {
  return MIC_MODES.includes(value) ? value : "open";
}

function readAudioPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(AUDIO_STORAGE_KEY) || "null");
    return {
      micVolume: normalizeVolume(saved?.micVolume),
      outputVolume: normalizeVolume(saved?.outputVolume),
      micMode: normalizeMicMode(saved?.micMode),
      clients: saved?.clients && typeof saved.clients === "object" ? saved.clients : {},
    };
  } catch (_) {
    return { micVolume: 1, outputVolume: 1, micMode: "open", clients: {} };
  }
}

const audioPreferences = readAudioPreferences();

function saveAudioPreferences() {
  try { localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(audioPreferences)); } catch (_) {}
}

function clientPreferenceKey(client) {
  return client.uid || `nickname:${client.nickname}`;
}

function clientAudioPreferences(client, preferences = audioPreferences) {
  const saved = preferences.clients[clientPreferenceKey(client)] ?? {};
  const savedDb = Number(saved.volumeDb);
  const volumeDb = Number.isFinite(savedDb)
    ? snapDb(savedDb)
    : saved.volume === undefined
      ? 0
      : snapDb(gainToDb(saved.volume));
  return {
    volume: dbToGain(volumeDb),
    volumeDb,
    muted: saved.muted === true,
  };
}

function persistClientAudioPreferences(client, settings) {
  const savedDb = Number(settings.volumeDb);
  const volumeDb = Number.isFinite(savedDb)
    ? snapDb(savedDb)
    : snapDb(gainToDb(settings.volume));
  audioPreferences.clients[clientPreferenceKey(client)] = {
    volumeDb,
    muted: settings.muted === true,
  };
  saveAudioPreferences();
}

function resolveMemberAudio(client, changes = {}) {
  const current = clientAudioPreferences(client);
  const requestedDb = Number(changes.volumeDb);
  let volumeDb = current.volumeDb;
  if (Number.isFinite(requestedDb)) {
    volumeDb = snapDb(requestedDb);
  } else if (changes.volume !== undefined) {
    volumeDb = snapDb(gainToDb(changes.volume));
  }
  return {
    volume: dbToGain(volumeDb),
    volumeDb,
    muted: changes.muted === undefined ? current.muted : changes.muted === true,
  };
}

function applyMemberAudio(client, settings) {
  audio.setStreamVolumeDb(client.id, settings.volumeDb);
  audio.setStreamMuted(client.id, settings.muted);
}

let memberVolumePreview;

function playbackMemberAudio(client) {
  const preview = memberVolumePreview;
  if (preview?.control.isConnected && preview.id === client.id && preview.uid === client.uid) {
    return preview.settings;
  }
  return clientAudioPreferences(client);
}

function setMemberAudioLive(client, changes, control) {
  if (!currentMember(client)) return undefined;
  const next = resolveMemberAudio(client, changes);
  if (control) {
    memberVolumePreview = { id: client.id, uid: client.uid, control, settings: next };
  } else if (memberVolumePreview?.id === client.id) {
    memberVolumePreview = undefined;
  }
  applyMemberAudio(client, next);
  return next;
}

function refreshMemberAudioControls(client, current, next) {
  if (memberVolumePreview?.id === client.id) memberVolumePreview = undefined;
  syncMemberAudioControls(client);
  if (current.muted !== next.muted) {
    refreshWorkspaceMemberNodes([client]);
    refreshMemberAudioDetails(client);
  }
}

function commitMemberAudio(client, changes) {
  const member = currentMember(client);
  if (!member) return undefined;
  const current = clientAudioPreferences(client);
  const next = resolveMemberAudio(client, changes);
  persistClientAudioPreferences(client, next);
  applyMemberAudio(client, next);
  refreshMemberAudioControls(member, current, next);
  return next;
}

let memberAudioDetailsRefreshQueued = false;

function workspaceDetailMatchesMember(client) {
  return Boolean(
    client &&
    workspaceItem?.kind === "member" &&
    String(workspaceItem.id) === String(client.id) &&
    (!workspaceItem.uid || !client.uid || workspaceItem.uid === client.uid)
  );
}

function refreshMemberAudioDetails(client) {
  if (!workspaceDetailMatchesMember(client) || memberAudioDetailsRefreshQueued) return;
  memberAudioDetailsRefreshQueued = true;
  queueMicrotask(() => {
    memberAudioDetailsRefreshQueued = false;
    if (workspaceDetailMatchesMember(client)) renderWorkspaceItem();
  });
}

function readThemeMode() {
  const bootMode = document.documentElement.dataset.themeMode;
  if (THEME_MODES.includes(bootMode)) return bootMode;
  try {
    const workspace = JSON.parse(localStorage.getItem(WORKSPACE_STORAGE_KEY) || "null");
    if (["dark", "light"].includes(workspace?.current_theme)) return workspace.current_theme;
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return THEME_MODES.includes(saved) ? saved : "auto";
  } catch (_) {
    return "auto";
  }
}

let themeMode = readThemeMode();

function applyTheme(mode, persist = true) {
  themeMode = THEME_MODES.includes(mode) ? mode : "auto";
  const effective = themeMode === "auto" ? (systemTheme.matches ? "dark" : "light") : themeMode;
  const definition = {
    auto: ["◐", t("theme.auto")],
    light: ["☀", t("theme.light")],
    dark: ["☾", t("theme.dark")],
  }[themeMode];

  document.documentElement.dataset.themeMode = themeMode;
  document.documentElement.dataset.theme = effective;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", effective === "dark" ? "#131b2b" : "#ffffff");
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.querySelector("[data-theme-icon]").textContent = definition[0];
    button.querySelector("[data-theme-label]").textContent = definition[1];
    const effectiveLabel = t(`theme.${effective}`);
    const detail = themeMode === "auto" ? ` · ${t("theme.currently", { theme: effectiveLabel })}` : "";
    button.title = t("theme.title", { theme: definition[1], detail });
    button.setAttribute("aria-label", `${button.title}. ${t("theme.switch")}.`);
  });
  if (persist) {
    try {
      workspacePreferences.current_theme = effective;
      workspacePreferences.currentTheme = effective;
      workspacePreferences.default_theme_version = 1;
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences));
    } catch (_) {}
  }
}

let recentServerEvents;
let voiceMenus;

function applyLanguage(nextLanguage, persist = true) {
  language = normalizeLanguage(nextLanguage);
  const languageOption = getLanguageOption(language);
  document.querySelectorAll("[data-i18n-title]").forEach(node => {node.title = t(node.dataset.i18nTitle);});
  document.documentElement.dataset.language = language;
  document.documentElement.lang = languageOption?.tag || "en";
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((node) => {
    node.setAttribute("aria-label", t(node.dataset.i18nAria));
  });
  document.querySelectorAll("[data-language-toggle]").forEach((button) => {
    button.querySelector("[data-language-label]").textContent = language === "en" ? "EN" :
      language === "zh_Hans" ? "中文" : (languageOption?.code || "EN").toUpperCase();
    button.title = t("language.switch");
    button.setAttribute("aria-label", button.title);
  });
  if (persist) {
    try {
      workspacePreferences["application.language"] = language;
      workspacePreferences.language = language;
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences));
    } catch (_) {}
  }
  applyTheme(themeMode, false);
  renderMicMode();
  if (connectTimer) el.connectBtn.textContent = t("connect.connecting_button");
  renderActiveWorkspaceTitle();
  refreshDetailLanguage();
  recentServerEvents?.refresh();
  voiceMenus?.refresh();
  if (state.connected) {
    renderChannels();
    renderClients();
    updateCurrentChannelChatButton();
    void workspaceActions.refreshServerCreation?.();
  }
  chatSearch?.refresh();
  if (!TRANSLATIONS[translationLanguage(language)] && !nativeLocaleLoads.has(language)) {
    void ensureNativeLanguagePack(language).then(() => {
      if (language === nextLanguage) applyLanguage(language, false);
    });
  }
}

const state = {
  ws: null,
  connected: false,
  clid: 0,
  memberMessageResults: false,
  cid: "",
  nickname: "",
  uid: "",
  identity: readStoredIdentity(),
  identityUid: activeIdentity(identityStore)?.uid || "",
  identityQuality: Number.isFinite(Number(activeIdentity(identityStore)?.quality))
    ? Number(activeIdentity(identityStore).quality)
    : null,
  identityRequiredQuality: null,
  identityTargetQuality: 23,
  identityImproving: false,
  identityStatusPending: false,
  connectionIdentity: "",
  channels: [],
  removedChannels: new Map(),
  removedChannelCleanupTimer: null,
  clients: [],
  serverGroupNames: new Map(),
  channelGroupNames: new Map(),
  serverGroupDetails: new Map(),
  channelGroupDetails: new Map(),
  serverInfo: null,
  serverEvents: [],
  serverLogReady: false,
  seenClientEntries: new Set(),
  pendingScrollToTempChannel: "",
  pendingSelfFocusRevision: 0,
  welcomeEventShown: false,
  welcomeServerLogRecorded: false,
  recordedHostMessages: new Set(),
  recordingStatus: null,
  selectedCid: null,
  talking: new Set(),
  whispering: new Set(),
  talkStatusAuthoritative: new Set(),
  generation: 0,
};
const whisperPreviewState = {
  enabled: true,
  visible: false,
  listId: null,
  lists: [],
};
const whisperActiveState = {
  list: null,
  direct: null,
};
const whisperPreviewTargets = {
  clientIds: new Set(),
  channelIds: new Set(),
};
const whisperActiveTargets = {
  clientIds: new Set(),
  channelIds: new Set(),
};
let serverIconPreviews = null;
const memberGroupIconAttempts = new WeakSet();

function applyWhisperPreview() {
  whisperPreviewTargets.clientIds.clear();
  whisperPreviewTargets.channelIds.clear();
  whisperActiveTargets.clientIds.clear();
  whisperActiveTargets.channelIds.clear();
  const list = whisperPreviewState.lists.find(
    item => item?.id === whisperPreviewState.listId,
  );
  const previewActive = whisperPreviewState.enabled &&
    whisperPreviewState.visible &&
    state.connected &&
    Boolean(whisperServerIdentity());

  if (state.connected && whisperActiveState.list) {
    const resolved = resolveWhisperPreviewTargets({
      list: whisperActiveState.list,
      serverUid: whisperServerIdentity(),
      currentChannelId: state.cid,
      channels: state.channels,
      clients: state.clients,
      selfClientId: state.clid,
    });
    for (const id of resolved.clientIds) whisperActiveTargets.clientIds.add(id);
    for (const id of resolved.channelIds) whisperActiveTargets.channelIds.add(id);
  } else if (state.connected && whisperActiveState.direct) {
    const { clientUids, channelIds } = whisperActiveState.direct;
    for (const member of state.clients) {
      if (clientUids.includes(member.uid)) whisperActiveTargets.clientIds.add(String(member.id));
    }
    for (const id of channelIds) whisperActiveTargets.channelIds.add(id);
  }

  if (previewActive && list) {
    const resolved = resolveWhisperPreviewTargets({
      list,
      serverUid: whisperServerIdentity(),
      currentChannelId: state.cid,
      channels: state.channels,
      clients: state.clients,
      selfClientId: state.clid,
    });
    for (const id of resolved.clientIds) whisperPreviewTargets.clientIds.add(id);
    for (const id of resolved.channelIds) whisperPreviewTargets.channelIds.add(id);
  }

  for (const node of el.channelTree.querySelectorAll(".channel-item[data-cid]")) {
    const whispering = whisperActiveTargets.channelIds.has(node.dataset.cid);
    const previewing = !whispering && whisperPreviewTargets.channelIds.has(node.dataset.cid);
    node.classList.toggle("tsv-highlight-whisper", whispering);
    node.classList.toggle("tsv-highlight-whisper-preview", previewing);
  }
  for (const node of el.channelTree.querySelectorAll(".tree-person[data-client-id]")) {
    const whispering = whisperActiveTargets.clientIds.has(node.dataset.clientId);
    const previewing = !whispering && whisperPreviewTargets.clientIds.has(node.dataset.clientId);
    node.classList.toggle("tsv-highlight-whisper", whispering);
    node.classList.toggle("tsv-highlight-whisper-preview", previewing);
  }
}

function reconcileWhisperActiveTargets() {
  if (!state.connected) return;
  if (whisperActiveState.list) {
    const list = whisperActiveState.list;
    const targetMode = list.targetMode === "group" || list.targetMode === "list"
      ? list.targetMode
      : list.targets?.some(target => target?.kind === "group") ? "group" : "list";
    if (targetMode === "group") return;
    const resolved = resolveWhisperWireTargets({
      list,
      serverUid: whisperServerIdentity(),
      currentChannelId: state.cid,
      channels: state.channels,
      clients: state.clients,
      selfClientId: state.clid,
    });
    if (!resolved.clientUids.length && !resolved.channelIds.length) {
      clearWhisperRoute();
    }
    return;
  }
  if (!whisperActiveState.direct) return;
  const direct = whisperActiveState.direct;
  const pruned = pruneWhisperDirectTargets(direct, {
    clients: state.clients,
    channels: state.channels,
  });
  if (!pruned.clientUids.length && !pruned.channelIds.length) {
    clearWhisperRoute();
    return;
  }
  const unchanged =
    pruned.clientUids.length === direct.clientUids.length &&
    pruned.channelIds.length === direct.channelIds.length &&
    pruned.clientUids.every((uid, index) => uid === direct.clientUids[index]) &&
    pruned.channelIds.every((id, index) => id === direct.channelIds[index]);
  if (!unchanged) {
    whisperActiveState.direct = pruned;
    applyWhisperPreview();
  }
}

window.addEventListener("tsweb:whisper-preview", event => {
  const detail = event.detail || {};
  whisperPreviewState.enabled = detail.enabled !== false;
  whisperPreviewState.visible = detail.visible === true;
  whisperPreviewState.listId = typeof detail.listId === "string" ? detail.listId : null;
  whisperPreviewState.lists = Array.isArray(detail.lists) ? detail.lists : [];
  applyWhisperPreview();
});

function mergePermissionGroups(kind, groups) {
  const namesKey = kind + "GroupNames";
  const detailsKey = kind + "GroupDetails";
  const names = new Map(state[namesKey]);
  const details = new Map(state[detailsKey]);
  for (const group of groups) {
    const id = String(group.id);
    const previous = details.get(id);
    const merged = { ...previous, ...group, id, kind };
    // A name-only update omits iconId. Zero explicitly removes the icon.
    if (group.iconId !== undefined && group.iconId !== previous?.iconId) {
      delete merged.iconUrl;
      delete merged.icon_url;
    }
    names.set(id, group.name);
    details.set(id, merged);
  }
  state[namesKey] = names;
  state[detailsKey] = details;
}

function queueMemberGroupIcons(member) {
  const previews = serverIconPreviews;
  if (!previews) return;
  // Request icons only for groups shown on a member, not the whole server catalog.
  for (const key of ["serverGroupDetails", "channelGroupDetails"]) {
    for (const entry of member[key]) {
      const id = String(entry?.id ?? entry);
      const group = state[key].get(id);
      const iconId = Number(group?.iconId);
      if (!Number.isInteger(iconId) || iconId <= 0 || group.iconUrl) continue;
      if (memberGroupIconAttempts.has(group)) continue;
      memberGroupIconAttempts.add(group);
      void previews.get(iconId).then(url => {
        if (!url || previews !== serverIconPreviews || state[key].get(id) !== group) return;
        state[key].set(id, { ...group, iconUrl: url });
        refreshWorkspaceMemberNodes();
        renderWorkspaceItem();
      });
    }
  }
}
const chatSessions = new ChatSessionStore({
  windowFocused: workspaceActive() && document.hasFocus(),
  chatVisible: true,
  distanceToBottom: 0,
});
const CHAT_HISTORY_SAVE_DEBOUNCE_MS = 250;
let chatHistoryActiveScope = null;
let chatHistoryActiveScopeSource = "";
let chatHistoryActiveEndpointHistoryTrusted = false;
let chatHistoryLegacyScopes = [];
let chatHistorySaveTimer = null;
let chatHistoryConnectionServerUid = "";
const chatHistoryServerIdentityState = createChatHistoryServerIdentityState();
let chatHistoryLastWriteStatus = "pending";
let chatHistoryLastWriteAt = 0;
let chatSearch = null;
let connectionStatus;
let identityStatusRequestSequence = 0;
let activeIdentityStatusRequestId = 0;
let identityImproveRequestSequence = 0;
let activeIdentityImproveRequestId = 0;
let identityRequestSequence = 0;
let identityAutoReconnectUsed = false;

function sameChatHistoryScope(left, right) {
  return Boolean(
    left
    && right
    && left.serverUid === right.serverUid
    && left.selfUid === right.selfUid
  );
}

function currentChatHistoryScope() {
  return chatHistoryScope({
    serverUid: chatHistoryConnectionServerUid || whisperScope,
    selfUid: state.uid,
  });
}

function currentChatHistoryScopeSource() {
  if (chatHistoryConnectionServerUid) return "server-uid";
  if (whisperScope) return "endpoint";
  return "";
}

function flushChatHistory() {
  if (chatHistorySaveTimer !== null) clearTimeout(chatHistorySaveTimer);
  chatHistorySaveTimer = null;
  if (!chatHistoryActiveScope) {
    chatHistoryLastWriteStatus = "no-scope";
    chatHistoryLastWriteAt = Date.now();
    updateChatHistoryDiagnostics();
    return false;
  }
  if (
    chatHistoryActiveScopeSource === "endpoint"
    && !chatHistoryActiveEndpointHistoryTrusted
  ) {
    chatHistoryLastWriteStatus = "untrusted-endpoint";
    chatHistoryLastWriteAt = Date.now();
    updateChatHistoryDiagnostics();
    return false;
  }
  const written = writeChatHistory(
    chatHistoryStorage,
    chatHistoryActiveScope,
    chatSessions.listSessions(),
  );
  chatHistoryLastWriteStatus = written ? "ok" : "failed";
  chatHistoryLastWriteAt = Date.now();
  updateChatHistoryDiagnostics();
  return written;
}

function scheduleChatHistorySave() {
  if (!chatHistoryActiveScope) return;
  if (chatHistorySaveTimer !== null) clearTimeout(chatHistorySaveTimer);
  chatHistorySaveTimer = setTimeout(() => {
    chatHistorySaveTimer = null;
    if (flushChatHistory() && mergeLegacyChatHistoryScopes()) {
      restoreChatHistoryUi();
    }
  }, CHAT_HISTORY_SAVE_DEBOUNCE_MS);
}

function restoreChatHistoryUi() {
  if (!state.connected) return;
  const channelKey = chatKeyForChannel(state.cid);
  if (channelKey) {
    chatSessions.ensureSession(channelKey, { title: chatTitleForKey(channelKey) });
    chatSessions.switchChat(channelKey);
    materializeChatSession(channelKey);
  }
  renderChatTabs();
  renderActiveChatSession();
  chatSearch?.refresh();
}

function mergeLegacyChatHistoryScopes() {
  if (!chatHistoryActiveScope || chatHistoryLegacyScopes.length === 0) return false;
  const migration = planChatHistoryMigration(
    chatHistoryStorage,
    chatHistoryActiveScope,
    chatHistoryLegacyScopes,
  );
  if (migration.sessions.length > 0) {
    chatSessions.mergeHistorySessions(migration.sessions);
  }
  if (migration.migratedServerScopes.length === 0) {
    chatHistoryLegacyScopes = [];
    return false;
  }
  if (!flushChatHistory()) {
    chatHistoryLegacyScopes = migration.migratedServerScopes;
    return true;
  }
  chatHistoryLegacyScopes = removeMigratedChatHistory(
    chatHistoryStorage,
    chatHistoryActiveScope,
    migration.migratedServerScopes,
  ).remaining;
  return true;
}

function updateChatHistoryDiagnostics({
  restoredSessionCount = null,
  restoredMessageCount = null,
} = {}) {
  const scope = currentChatHistoryScope();
  const scopeSource = currentChatHistoryScopeSource();
  document.documentElement.dataset.chatHistoryStorageAvailable = String(Boolean(chatHistoryStorage));
  document.documentElement.dataset.chatHistoryScope = scope ? "ready" : "unavailable";
  document.documentElement.dataset.chatHistoryScopeSource = scopeSource || "unavailable";
  document.documentElement.dataset.chatHistoryStorageKey = scope ? chatHistoryStorageKey(scope) : "";
  document.documentElement.dataset.chatHistoryHasServerUid = String(Boolean(chatHistoryConnectionServerUid));
  document.documentElement.dataset.chatHistoryHasEndpointScope = String(Boolean(whisperScope));
  document.documentElement.dataset.chatHistoryHasSelfUid = String(Boolean(state.uid));
  document.documentElement.dataset.chatHistoryLegacyScopeCount = String(chatHistoryLegacyScopes.length);
  document.documentElement.dataset.chatHistoryLastWriteStatus = chatHistoryLastWriteStatus;
  document.documentElement.dataset.chatHistoryLastWriteAt = String(chatHistoryLastWriteAt);
  if (restoredSessionCount !== null) {
    document.documentElement.dataset.chatHistoryRestoredSessionCount = String(restoredSessionCount);
  }
  if (restoredMessageCount !== null) {
    document.documentElement.dataset.chatHistoryRestoredMessageCount = String(restoredMessageCount);
  }
}

function syncChatHistoryScope() {
  const scope = currentChatHistoryScope();
  const scopeSource = currentChatHistoryScopeSource();
  updateChatHistoryDiagnostics();
  if (!scope) return;
  if (sameChatHistoryScope(scope, chatHistoryActiveScope)) {
    if (mergeLegacyChatHistoryScopes()) {
      restoreChatHistoryUi();
    }
    return;
  }

  const migratedProvisionalSessions = (
    chatHistoryActiveScope
    && chatHistoryActiveScopeSource === "endpoint"
    && scopeSource === "server-uid"
    && chatHistoryActiveScope.selfUid === scope.selfUid
  ) ? chatSessions.listSessions() : [];
  const migratedScope = migratedProvisionalSessions.length > 0
    ? chatHistoryActiveScope
    : null;
  const migratedScopeRemovable = Boolean(
    migratedScope
    && chatHistoryActiveScopeSource === "endpoint"
    && chatHistoryActiveEndpointHistoryTrusted,
  );
  if (chatHistoryActiveScope) {
    flushChatHistory();
  }

  const legacyScopes = chatHistoryLegacyScopes.slice();
  chatHistoryActiveScope = null;
  chatHistoryActiveScopeSource = "";
  chatHistoryActiveEndpointHistoryTrusted = false;
  chatSessions.disconnect();
  el.chatLog.replaceChildren();
  chatHistoryActiveScope = scope;
  chatHistoryActiveScopeSource = scopeSource;
  chatHistoryActiveEndpointHistoryTrusted =
    chatHistoryServerIdentityState.endpointHistoryTrusted(scopeSource);
  const history = (
    scopeSource === "endpoint"
    && !chatHistoryActiveEndpointHistoryTrusted
  ) ? [] : readChatHistory(chatHistoryStorage, scope);
  updateChatHistoryDiagnostics({
    restoredSessionCount: history.length,
    restoredMessageCount: history.reduce(
      (total, session) => total + (Array.isArray(session.messages) ? session.messages.length : 0),
      0,
    ),
  });
  if (history.length > 0) chatSessions.mergeHistorySessions(history);
  if (migratedProvisionalSessions.length > 0) {
    chatSessions.mergeHistorySessions(migratedProvisionalSessions);
  }
  chatHistoryLegacyScopes = legacyScopes;
  mergeLegacyChatHistoryScopes();
  restoreChatHistoryUi();
  if (migratedScopeRemovable && flushChatHistory()) {
    removeMigratedChatHistory(
      chatHistoryStorage,
      scope,
      [migratedScope.serverUid],
    );
  }
}

function clearChatHistoryScope() {
  if (chatHistorySaveTimer !== null) clearTimeout(chatHistorySaveTimer);
  chatHistorySaveTimer = null;
  chatHistoryActiveScope = null;
  chatHistoryActiveScopeSource = "";
  chatHistoryActiveEndpointHistoryTrusted = false;
  chatHistoryLegacyScopes = [];
}

function prepareChatHistoryForDifferentServer() {
  flushChatHistory();
  clearChatHistoryScope();
  chatSessions.disconnect();
  el.chatLog.replaceChildren();
  renderChatTabs();
}

chatSessions.subscribe(scheduleChatHistorySave);

const SERVER_EVENT = Object.freeze({
  None: 0,
  ClientConnected: 1,
  ClientDisconnected: 2,
  ClientKicked: 3,
  ClientBanned: 4,
  ClientMoved: 5,
  ClientRenamed: 6,
  ChannelCreated: 7,
  ChannelDeleted: 8,
  ChannelEdited: 9,
  ChannelMoved: 10,
  ServerGroupAdded: 11,
  ServerGroupRemoved: 12,
  ChannelGroupAssigned: 13,
  ServerEdited: 14,
  ServerMessage: 15,
});


const SERVER_LOG_I18N_PATHS = Object.freeze({
  connected: "server.log.events.client.connected",
  disconnected: "server.log.events.client.disconnected",
  disconnectedReason: "server.log.events.client.disconnected.with_reason",
  timeout: "server.log.events.client.timeout",
  kickedChannel: "server.log.events.client.was_kicked.channel",
  kickedChannelReason: "server.log.events.client.was_kicked.channel.with_reason",
  kickedServer: "server.log.events.client.was_kicked.server",
  kickedServerReason: "server.log.events.client.was_kicked.server.with_reason",
  banned: "server.log.events.client.was_banned",
  bannedReason: "server.log.events.client.was_banned.with_reason",
  movedBy: "server.log.events.client.moved_by",
  switched: "server.log.events.switched_channel.from_to",
  switchedTo: "server.log.events.switched_channel.to",
  renamed: "server.log.events.client.rename",
  channelCreated: "server.log.events.channel.create",
  channelDeleted: "server.log.events.channel.delete",
  channelEdited: "server.log.events.channel.edit",
  channelMoved: "server.log.events.channel.move",
  serverGroupAdded: "server.log.events.client.server_group_assigned",
  serverGroupRemoved: "server.log.events.client.server_group_removed",
  channelGroupAssigned: "server.log.events.client.channel_group_changed",
  serverEdited: "server.log.events.server.edited",
  serverMessage: "server.log.events.server.text_message",
});


const SERVER_LOG_COPY = Object.freeze({
  en: Object.freeze({
    connected: "{invoker} connected to {channel}",
    disconnected: "{invoker} disconnected",
    disconnectedReason: "{invoker} disconnected ({reason})",
    timeout: "{invoker} timed out",
    kickedChannel: "{victim} was kicked from channel {channel} by {invoker}",
    kickedChannelReason: "{victim} was kicked from channel {channel} by {invoker} (Reason: {reason})",
    kickedServer: "{victim} was kicked from the server by {invoker}",
    kickedServerReason: "{victim} was kicked from the server by {invoker} (Reason: {reason})",
    banned: "{victim} was banned from the server by {invoker}",
    bannedReason: "{victim} was banned from the server by {invoker} (Reason: {reason})",
    movedBy: "{victim} was moved to {channel} by {invoker}",
    switched: "{invoker} switched from channel {oldChannel} to {channel}",
    switchedTo: "{invoker} switched to {channel}",
    renamed: "{oldNickname} is now known as {newNickname}",
    channelCreated: "{invoker} created channel {channel}",
    channelDeleted: "{invoker} deleted channel {channel}",
    channelEdited: "{invoker} edited channel {channel}",
    channelMoved: "{invoker} moved channel {channel}",
    serverGroupAdded: "{victim} was assigned to server group {serverGroup} by {invoker}",
    serverGroupRemoved: "{victim} was removed from server group {serverGroup} by {invoker}",
    channelGroupAssigned: "{victim} was assigned to channel group {channelGroup} by {invoker}",
    serverEdited: "{invoker} has edited the server",
    serverMessage: "{invoker}: {plainMessage}",
  }),
  zh: Object.freeze({
    connected: "{invoker} 已连接到 {channel}",
    disconnected: "{invoker} 已断开连接",
    disconnectedReason: "{invoker} 已断开连接 ({reason})",
    timeout: "{invoker} 超时",
    kickedChannel: "{victim} 被 {invoker} 从频道 {channel} 中踢出",
    kickedChannelReason: "{victim} 被 {invoker} 从频道 {channel} 中踢出（原因：{reason}）",
    kickedServer: "{victim} 被 {invoker} 从服务器中踢出",
    kickedServerReason: "{victim} 被 {invoker} 从服务器中踢出（原因：{reason}）",
    banned: "{victim} 被 {invoker} 从服务器封禁",
    bannedReason: "{victim} 被 {invoker} 从服务器封禁（原因：{reason}）",
    movedBy: "{victim} 已被 {invoker} 移动至 {channel}",
    switched: "{invoker} 从频道 {oldChannel} 切换到 {channel}",
    switchedTo: "{invoker} 切换到 {channel}",
    renamed: "{oldNickname} 现名为 {newNickname}",
    channelCreated: "{invoker} 创建了频道 {channel}",
    channelDeleted: "{invoker} 删除了频道 {channel}",
    channelEdited: "{invoker} 编辑了频道 {channel}",
    channelMoved: "{invoker} 移动了频道 {channel}",
    serverGroupAdded: "{victim} 已被 {invoker} 分配到服务器组 {serverGroup}",
    serverGroupRemoved: "{victim} 被 {invoker} 从服务器组 {serverGroup} 中移除",
    channelGroupAssigned: "{victim} 已被 {invoker} 分配到频道组 {channelGroup}",
    serverEdited: "{invoker} 编辑了服务器",
    serverMessage: "{invoker}：{plainMessage}",
  }),
});

function memberTalkPower(member) {
  const value = Number(member?.talkPower ?? member?.properties?.talkPower ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function memberIsTalker(member) {
  return member?.isTalker === true || member?.properties?.isTalker === true;
}

function compareWorkspaceMembers(first, second) {
  const talkPowerDifference = memberTalkPower(second) - memberTalkPower(first);
  if (talkPowerDifference !== 0) return talkPowerDifference;

  const firstIsTalker = memberIsTalker(first);
  const secondIsTalker = memberIsTalker(second);
  if (firstIsTalker !== secondIsTalker) return firstIsTalker ? -1 : 1;

  const firstNickname = String(first?.nickname ?? first?.properties?.nickname ?? "");
  const secondNickname = String(second?.nickname ?? second?.properties?.nickname ?? "");
  return firstNickname.localeCompare(secondNickname);
}

function removedChannelIsExpired(entry, now = Date.now()) {
  const removedAt = Number(entry?.removedAt);
  return !Number.isFinite(removedAt) ||
    now - removedAt >= REMOVED_CHANNEL_CACHE_TTL_MS;
}

function pruneExpiredRemovedChannels(now = Date.now()) {
  for (const [id, entry] of state.removedChannels) {
    if (removedChannelIsExpired(entry, now)) state.removedChannels.delete(id);
  }
}

function clearRemovedChannels() {
  if (state.removedChannelCleanupTimer !== null) {
    clearTimeout(state.removedChannelCleanupTimer);
    state.removedChannelCleanupTimer = null;
  }
  state.removedChannels.clear();
}

function scheduleRemovedChannelCleanup(removedAt) {
  if (state.removedChannelCleanupTimer !== null) {
    clearTimeout(state.removedChannelCleanupTimer);
  }
  const delay = Math.max(0, removedAt + REMOVED_CHANNEL_CACHE_TTL_MS - Date.now());
  state.removedChannelCleanupTimer = setTimeout(() => {
    state.removedChannelCleanupTimer = null;
    pruneExpiredRemovedChannels();
  }, delay);
}

function cacheRemovedChannel(channelId, channel, removedAt = Date.now()) {
  state.removedChannels.set(String(channelId), {
    channel: { ...channel, isRemoved: true },
    removedAt,
  });
  scheduleRemovedChannelCleanup(removedAt);
}

function cachedRemovedChannel(channelId, now = Date.now()) {
  const entry = state.removedChannels.get(String(channelId));
  if (!entry) return null;
  if (removedChannelIsExpired(entry, now)) {
    state.removedChannels.delete(String(channelId));
    return null;
  }
  return entry.channel ?? null;
}


function serverEventChannel(channelId) {
  if (channelId == null || channelId === "") return null;
  const id = String(channelId);
  return state.channels.find(channel => channel.id === id) ??
    cachedRemovedChannel(id) ??
    null;
}

function serverEventClient(client) {
  if (!client) return null;
  const known = state.clients.find(candidate => candidate.id === client.id &&
    (!client.uid || !candidate.uid || candidate.uid === client.uid));
  const resolved = known ? { ...known, ...client } : client;
  const properties = { ...(resolved.properties || {}) };
  if (resolved.myTeamSpeakId !== undefined) properties.myteamspeakId = resolved.myTeamSpeakId;
  if (resolved.metaData !== undefined) properties.metaData = resolved.metaData;
  if (resolved.type !== undefined) {
    properties.type = resolved.type === 1 || resolved.type === "SERVERQUERY" ? "SERVERQUERY" : "CLIENT";
  }
  return {
    ...resolved,
    id: resolved.id,
    nickname: resolved.nickname || "",
    uid: resolved.uid || "",
    type: resolved.type === 1 || resolved.type === "SERVERQUERY" ? "SERVERQUERY" : "CLIENT",
    ...(Object.keys(properties).length ? { properties } : {}),
  };
}

function serverEventGroup(group, kind) {
  if (!group) return null;
  const source = typeof group === "object" ? group : { id: group };
  return {
    ...source,
    id: String(source.id ?? group),
    name: source.name || String(source.id ?? group),
    type: kind ?? source.type,
  };
}

function serverEventPart(kind, value, options = {}) {
  if (kind === "client" && value && (value.id != null || value.nickname || value.uid)) {
    const snapshot = serverEventClient(value);
    return {
      kind,
      text: value.nickname || "",
      targetId: value.id,
      uid: value.uid,
      ...(options.slot || value.slot ? { slot: options.slot || value.slot } : {}),
      snapshot: snapshot ? {
        id: snapshot.id,
        nickname: snapshot.nickname,
        uid: snapshot.uid,
        type: snapshot.type,
        cid: snapshot.cid,
        serverGroups: Array.isArray(snapshot.serverGroups) ? [...snapshot.serverGroups] : [],
        channelGroupId: snapshot.channelGroupId,
        isSelf: snapshot.isSelf === true,
      } : null,
    };
  }
  if (kind === "channel" && value && (value.id != null || value.name)) {
    return {
      kind,
      text: value.name || "",
      targetId: value.id,
      ...(options.slot || value.slot ? { slot: options.slot || value.slot } : {}),
      snapshot: {
        id: String(value.id),
        parentID: value.parentID == null ? undefined : String(value.parentID),
        name: value.name || "",
        permanent: value.permanent,
        semiPermanent: value.semiPermanent,
      },
    };
  }
  if ((kind === "serverGroup" || kind === "channelGroup") && value) {
    return {
      kind,
      text: value.name || "",
      targetId: value.targetId ?? value.id,
      clientId: value.clientId,
      clientUid: value.clientUid,
      ...(options.slot || value.slot ? { slot: options.slot || value.slot } : {}),
      snapshot: {
        id: String(value.targetId ?? value.id ?? ""),
        name: value.name || "",
        type: kind,
      },
    };
  }
  if (kind === "client" || kind === "channel" || kind === "serverGroup" || kind === "channelGroup") return null;
  return { text: String(value ?? "") };
}


function serverEventTemplateParts(templateKey, values) {
  const source = SERVER_LOG_COPY[translationLanguage(language)]?.[templateKey] ?? SERVER_LOG_COPY.en[templateKey] ?? "";
  const entries = Object.entries(values);
  let rendered = source;
  const markers = new Map();
  for (const [key, value] of entries) {
    if (!rendered.includes(`{${key}}`)) continue;
    const marker = `\uE000${key}\uE001`;
    markers.set(marker, value);
    rendered = rendered.split(`{${key}}`).join(marker);
  }
  const parts = [];
  const matcher = /\uE000([a-zA-Z]+)\uE001/g;
  let cursor = 0;
  for (let match = matcher.exec(rendered); match; match = matcher.exec(rendered)) {
    if (match.index > cursor) parts.push({ text: rendered.slice(cursor, match.index) });
    const value = markers.get(match[0]);
    const slot = match[1];
    parts.push(value && typeof value === "object"
      ? { ...value, ...(value.kind && !value.slot ? { slot } : {}) }
      : { text: String(value ?? "") });
    cursor = matcher.lastIndex;
  }
  if (cursor < rendered.length) parts.push({ text: rendered.slice(cursor) });
  return parts.filter(part => part.text !== "");
}


function serverEventI18nPath(templateKey) {
  return SERVER_LOG_I18N_PATHS[templateKey] || "";
}


function serverEventInvoker({ id, nickname, uid } = {}) {
  if (id == null && !nickname && !uid) return null;
  return { id, nickname: nickname || "", uid: uid || "" };
}

function serverEventServerActor() {
  return {
    text: state.serverInfo?.name || (translationLanguage(language) === "zh" ? "服务器" : "Server"),
  };
}

function serverEventGroupPart(id, kind = "server", client = null) {
  const value = String(id ?? "");
  const name = (kind === "channel" ? state.channelGroupNames : state.serverGroupNames).get(value);
  if (!value) return null;
  return {
    kind: kind === "channel" ? "channelGroup" : "serverGroup",
    text: name || `#${value}`,
    targetId: value,
    clientId: client?.id,
    clientUid: client?.uid,
  };
}

function notificationActorIsSelf(invoker, selfClientId = state.clid, selfUid = state.uid) {
  const invokerId = Number(invoker?.id);
  const clientId = Number(selfClientId);
  if (Number.isFinite(invokerId) && invokerId > 0 && Number.isFinite(clientId) && clientId > 0) {
    return invokerId === clientId;
  }
  const uid = String(invoker?.uid || "");
  return Boolean(uid && selfUid && uid === String(selfUid));
}

function notificationSubtypeForChannelChange({
  invoker,
  previousChannel,
  channel,
  eventType,
  orderChanged = false,
  detailChanged = false,
  currentChannelId = state.cid,
  selfClientId = state.clid,
  selfUid = state.uid,
}) {
  const actorIsSelf = notificationActorIsSelf(invoker, selfClientId, selfUid);
  if (eventType ? eventType === "created" : !previousChannel) {
    return actorIsSelf ? NOTIFICATION_EVENT_SUBTYPES.channelCreated : null;
  }
  if ((eventType === "moved" || (!eventType && orderChanged)) &&
      (!previousChannel || previousChannel.parentID !== channel.parentID || previousChannel.order !== channel.order)) {
    return actorIsSelf ? NOTIFICATION_EVENT_SUBTYPES.channelMoved : null;
  }
  if (!detailChanged) return null;
  if (actorIsSelf) return NOTIFICATION_EVENT_SUBTYPES.channelEdited;
  return String(channel.id) === String(currentChannelId)
    ? NOTIFICATION_EVENT_SUBTYPES.currentChannelEdited
    : null;
}

function notificationSubtypeForServerEdit({
  invoker,
  selfClientId = state.clid,
  selfUid = state.uid,
}) {
  return notificationActorIsSelf(invoker, selfClientId, selfUid)
    ? NOTIFICATION_EVENT_SUBTYPES.serverEdited
    : null;
}

function notificationSubtypeForChannelDelete({
  invoker,
  selfClientId = state.clid,
  selfUid = state.uid,
}) {
  return notificationActorIsSelf(invoker, selfClientId, selfUid)
    ? NOTIFICATION_EVENT_SUBTYPES.channelDeleted
    : null;
}

function notificationSubtypeForClientMove({
  isSelf,
  reasonID,
  oldChannelId,
  newChannelId,
  currentChannelId = state.cid,
  targetHasRecording = false,
}) {
  const reason = Number(reasonID);
  const oldChannel = String(oldChannelId ?? "");
  const newChannel = String(newChannelId ?? "");
  const currentChannel = String(currentChannelId ?? "");
  const hasOldChannel = Boolean(oldChannel && oldChannel !== "0");
  const hasNewChannel = Boolean(newChannel && newChannel !== "0");

  if (isSelf === true) {
    if (reason === 6) return NOTIFICATION_EVENT_SUBTYPES.banned;
    if (reason === 5) return NOTIFICATION_EVENT_SUBTYPES.kickedServer;
    if (reason === 4) return NOTIFICATION_EVENT_SUBTYPES.kickedChannel;
    if (reason === 1) return NOTIFICATION_EVENT_SUBTYPES.movedChannel;
    if (targetHasRecording && hasNewChannel) {
      return NOTIFICATION_EVENT_SUBTYPES.switchedToRecordingChannel;
    }
    return hasOldChannel && hasNewChannel
      ? NOTIFICATION_EVENT_SUBTYPES.switchedChannel
      : null;
  }

  const wasInCurrentChannel = hasOldChannel && oldChannel === currentChannel;
  const isInCurrentChannel = hasNewChannel && newChannel === currentChannel;
  if (wasInCurrentChannel && !hasNewChannel) {
    if (reason === 3) return NOTIFICATION_EVENT_SUBTYPES.connectionLostInCurrentChannel;
    if (reason === 4) return NOTIFICATION_EVENT_SUBTYPES.kickedAwayFromCurrentChannel;
    if (reason === 5) return NOTIFICATION_EVENT_SUBTYPES.kickedServerFromCurrentChannel;
    if (reason === 6) return NOTIFICATION_EVENT_SUBTYPES.bannedFromCurrentChannel;
    return NOTIFICATION_EVENT_SUBTYPES.disconnectedFromCurrentChannel;
  }
  if (wasInCurrentChannel && !isInCurrentChannel) {
    return reason === 4
      ? NOTIFICATION_EVENT_SUBTYPES.kickedAwayFromCurrentChannel
      : reason === 1
        ? NOTIFICATION_EVENT_SUBTYPES.movedAwayFromCurrentChannel
        : NOTIFICATION_EVENT_SUBTYPES.leftCurrentChannel;
  }
  if (!wasInCurrentChannel && isInCurrentChannel) {
    if (!hasOldChannel) return NOTIFICATION_EVENT_SUBTYPES.connectedToCurrentChannel;
    return reason === 4
      ? NOTIFICATION_EVENT_SUBTYPES.kickedToCurrentChannel
      : reason === 1
        ? NOTIFICATION_EVENT_SUBTYPES.movedToCurrentChannel
        : NOTIFICATION_EVENT_SUBTYPES.joinedCurrentChannel;
  }
  return null;
}

function notificationSubtypeForClientLeave({
  departed,
  reasonID,
  currentChannelId = state.cid,
}) {
  if (!departed || departed.isSelf === true || String(departed.cid) !== String(currentChannelId)) {
    return null;
  }
  if (Number(reasonID) === 3) {
    return NOTIFICATION_EVENT_SUBTYPES.connectionLostInCurrentChannel;
  }
  if (Number(reasonID) === 4) {
    return NOTIFICATION_EVENT_SUBTYPES.kickedAwayFromCurrentChannel;
  }
  if (Number(reasonID) === 5) {
    return NOTIFICATION_EVENT_SUBTYPES.kickedServerFromCurrentChannel;
  }
  if (Number(reasonID) === 6) {
    return NOTIFICATION_EVENT_SUBTYPES.bannedFromCurrentChannel;
  }
  return NOTIFICATION_EVENT_SUBTYPES.disconnectedFromCurrentChannel;
}

function notificationClientUpdateSubtypes({
  previous,
  next,
  currentChannelId = state.cid,
}) {
  const subtypes = [];
  const boolChanged = (before, after) =>
    typeof before === "boolean" && typeof after === "boolean" && before !== after;
  if (next.isSelf) {
    if (boolChanged(previous.inputMuted, next.inputMuted)) {
      subtypes.push(next.inputMuted
        ? NOTIFICATION_EVENT_SUBTYPES.captureMuted
        : NOTIFICATION_EVENT_SUBTYPES.captureUnmuted);
    }
    if (boolChanged(previous.outputMuted, next.outputMuted)) {
      subtypes.push(next.outputMuted
        ? NOTIFICATION_EVENT_SUBTYPES.playbackMuted
        : NOTIFICATION_EVENT_SUBTYPES.playbackUnmuted);
    }
    if (boolChanged(previous.away, next.away)) {
      subtypes.push(next.away
        ? NOTIFICATION_EVENT_SUBTYPES.away
        : NOTIFICATION_EVENT_SUBTYPES.present);
    }
    if (previous.channelGroupId !== undefined && next.channelGroupId !== undefined &&
        previous.channelGroupId !== next.channelGroupId) {
      subtypes.push(NOTIFICATION_EVENT_SUBTYPES.channelGroupChanged);
    }
    const previousGroups = new Set(previous.serverGroups || []);
    const nextGroups = new Set(next.serverGroups || []);
    if ([...nextGroups].some(group => !previousGroups.has(group))) {
      subtypes.push(NOTIFICATION_EVENT_SUBTYPES.serverGroupAssigned);
    } else if ([...previousGroups].some(group => !nextGroups.has(group))) {
      subtypes.push(NOTIFICATION_EVENT_SUBTYPES.serverGroupRevoked);
    }
    if (previous.isTalker === false && next.isTalker === true) {
      subtypes.push(NOTIFICATION_EVENT_SUBTYPES.talkPowerGranted);
    } else if (previous.isTalker === true && next.isTalker === false) {
      subtypes.push(NOTIFICATION_EVENT_SUBTYPES.talkPowerRevoked);
    }
  }
  if (!next.isSelf && next.cid === currentChannelId &&
      !hasPendingTalkPowerRequest(previous.talkRequest) &&
      hasPendingTalkPowerRequest(next.talkRequest)) {
    subtypes.push(NOTIFICATION_EVENT_SUBTYPES.talkPowerRequested);
  }
  if (boolChanged(previous.isRecording, next.isRecording) &&
      (previous.cid === currentChannelId || next.cid === currentChannelId)) {
    subtypes.push(next.isRecording
      ? NOTIFICATION_EVENT_SUBTYPES.channelRecordingStarted
      : NOTIFICATION_EVENT_SUBTYPES.channelRecordingStopped);
  }
  return subtypes;
}

function shouldNotifyTalkingWhileMuted({
  clid,
  talking,
  wasTalking,
  selfClientId = state.clid,
  mode = micMode,
  pushMuted = pushMuteHeld,
}) {
  return talking && !wasTalking && Number(clid) === Number(selfClientId) &&
    (mode === "muted" || pushMuted === true);
}

function notificationSubtypeForWhisperFailure({
  mode = micMode,
  targetCount,
  error = "",
  code = "",
}) {
  if (mode === "muted") return NOTIFICATION_EVENT_SUBTYPES.whisperNoInput;
  if (code === "noInput" || code === "no-input") return NOTIFICATION_EVENT_SUBTYPES.whisperNoInput;
  if (code === "invalidList" || code === "invalid-list") return NOTIFICATION_EVENT_SUBTYPES.whisperInvalidList;
  if (code === "packetTooLarge" || code === "packet-too-large") {
    return NOTIFICATION_EVENT_SUBTYPES.whisperInvalidList;
  }
  if (code === "noTarget" || code === "no-target") return NOTIFICATION_EVENT_SUBTYPES.whisperNoTarget;
  if (targetCount === 0) return NOTIFICATION_EVENT_SUBTYPES.whisperNoTarget;
  const message = String(error || "");
  if (/packet.*(?:too large|exceed)|would be \d+ bytes|accepts at most 500/i.test(message)) {
    return NOTIFICATION_EVENT_SUBTYPES.whisperInvalidList;
  }
  if (/invalid|corrupt/i.test(message)) return NOTIFICATION_EVENT_SUBTYPES.whisperInvalidList;
  if (/no (?:valid )?(?:whisper )?target|not found|no selection/i.test(message)) {
    return NOTIFICATION_EVENT_SUBTYPES.whisperNoTarget;
  }
  if (/muted|no input/i.test(message)) return NOTIFICATION_EVENT_SUBTYPES.whisperNoInput;
  return null;
}

function memberMovedChatMessageKey({
  isSelf,
  clientType,
  oldChannelId,
  newChannelId,
  currentChannelId = state.cid,
}) {
  if (isSelf === true || Number(clientType) !== 0) return null;
  const oldChannel = String(oldChannelId ?? "");
  const newChannel = String(newChannelId ?? "");
  const currentChannel = String(currentChannelId ?? "");
  if (!oldChannel || !newChannel || oldChannel === newChannel) return null;
  if (newChannel === currentChannel) return "message.member_joined";
  if (oldChannel === currentChannel) return "message.member_left";
  return null;
}


function recordServerEvent(type, options = {}) {
  if (!Number.isInteger(type) || type === SERVER_EVENT.None) return null;
  const invoker = serverEventClient(options.invoker);
  const victim = serverEventClient(options.victim);
  const oldChannel = options.oldChannel ? {
    ...options.oldChannel,
    id: String(options.oldChannel.id),
    name: options.oldChannel.name || "",
  } : null;
  const channel = options.channel ? {
    ...options.channel,
    id: String(options.channel.id),
    name: options.channel.name || "",
  } : null;
  const group = serverEventGroup(options.group, options.groupKind);
  const parts = Array.isArray(options.parts) && options.parts.length
    ? options.parts
    : [{ text: options.title || "" }];
  const event = {
    type,
    event: type,
    creationTime: Date.now(),
    title: options.title || parts.map(part => part?.text || "").join(""),
    parts,
    invoker,
    victim,
    oldChannel,
    channel,
    group,
    text: options.text || "",
    detailedText: options.detailedText || "",
    plainMessage: options.plainMessage || "",
    i18nPath: options.i18nPath || serverEventI18nPath(options.templateKey),
    metadata: options.metadata,
    renameOldUsername: options.renameOldUsername,
    renameNewUsername: options.renameNewUsername,
  };
  state.serverEvents.push(event);
  window.dispatchEvent(new CustomEvent("tsweb-server-event", { detail: event }));
  return event;
}


let workspaceItem = null;
let initialChannelSelectionPending = false;
let workspaceDetail = null;
let selfDescriptionEditor = null;
let recentMenuDetail = null;
let menuDetailRequest = 0;
let workspaceDepartedMember = null;
let workspaceDetailRequest = 0;
let workspaceDetailPending = false;
let workspaceMessageId = 0;
let serverSnapshotOperationId = "";
const audioClientStateSync = new ReliableAudioClientStateSync({
  sendState: ({ requestId, changes }) => send({
    type: "audioState",
    requestId,
    ...changes,
  }),
  isConnected: () => state.connected,
  generation: () => audioClientStateGeneration,
  getState: () => audioClientStateSnapshot(),
  getFields: () => audioClientStateReady && hardwareSyncTimer === null
    ? AUDIO_CLIENT_STATE_FIELDS
    : AUDIO_IMMEDIATE_STATE_FIELDS,
  minimumRetryDelayMs: 1_000,
  maximumRetryDelayMs: 30_000,
  requestTimeoutMs: 5_000,
});
let audioClientStateReady = false;
let hardwareSyncTimer = null;
let audioClientStateGeneration = 0;
let voiceCodecSessionReady = false;
let whisperRoute = 0;
let whisperRevision = 0;
let whisperReady = false;
let whisperHotkey = null;
let cancelActiveWhisperHold = () => {};
const heldWhispers = new Map();
let micEncodingRevision = 0;
const voiceTransmission = new VoiceTransmissionState(({ codec, route }) => {
  if (!state.connected || !isWebSocketOpen(state.ws)) return false;
  try {
    state.ws.send(encodeMicVoiceEndFrame(codec, route));
    return true;
  } catch {
    return false;
  }
});
let voiceEncodingProfileKey = "";
let whisperScope = "";
let whisperListScope = "";
let whisperServerUid = "";
const privilegeKeyPromptServers = new Set();

function endVoiceTransmission() {
  return voiceTransmission.finish();
}

function onMicGateChange(open) {
  if (open) return;
  endVoiceTransmission();
  micEncodingRevision++;
}

function currentVoiceEncoderProfile() {
  const channel = state.channels.find(item => String(item.id) === String(state.cid));
  return opusEncoderProfile(channel ?? {});
}

function syncVoiceEncodingProfile() {
  const profile = currentVoiceEncoderProfile();
  if (profile.key === voiceEncodingProfileKey) return profile;
  voiceEncodingProfileKey = profile.key;
  audio.setCaptureChannels(profile.codec === OPUS_MUSIC_CODEC ? 2 : 1);
  if (state.connected) {
    endVoiceTransmission();
    micEncodingRevision++;
  }
  return profile;
}

function whisperServerIdentity() {
  return whisperServerUid || state.serverInfo?.uid || whisperScope;
}

function showPrivilegeKeyPromptOnce() {
  const identity = whisperServerIdentity();
  if (!state.connected || !identity || privilegeKeyPromptServers.has(identity)) return;
  privilegeKeyPromptServers.add(identity);
  const opened = workspaceActions.openPrivilegeKeyPrompt?.({
    onDismiss() {
      privilegeKeyPromptServers.add(identity);
    },
    onSuccess() {
      privilegeKeyPromptServers.add(identity);
      void workspaceActions.refreshServerCreation?.();
    },
  });
  if (opened === false) privilegeKeyPromptServers.delete(identity);
}

const workspaceRequests = new Map();
const permissionGroupChangeListeners = new Set();
let permissionGroupWatchSubscribers = 0;

let audio = new AudioEngine({ onCaptureEnded, onMicGateChange });
audio.setCaptureRoutingAllowed(captureOwned);
audio.setMicVolume(audioPreferences.micVolume);
audio.setOutputVolume(audioPreferences.outputVolume);
const audioProcessingStorageKey = "tsweb_audio_processing_preferences";
const audioProcessingDefaults = Object.freeze({
  captureDevice: "", playbackDevice: "",
  pushToTalk: false, pttReleaseDelay: 0,
  vadEnabled: true, vadMode: "automatic", vadLevel: -30,
  automaticMicEnable: false, reactivatePreviousTarget: true,
  automaticGainControl: true, captureAutomaticGainControl: true,
  echoCancellation: false,
  denoise: false, denoiserLevel: 1, typingSuppression: false,
  echoReductionLevel: 0, comfortNoise: false, comfortNoiseLevel: -60,
  opusFecSend: true, opusFecRecovery: true, opusDeepPlc: true, adaptiveJitterDepth: true,
});
function readAudioProcessingPreferences() {
  try {
    const stored = localStorage.getItem(audioProcessingStorageKey);
    const model = AudioSettingsModel.fromStorage(stored);
    if (stored === null && audioPreferences.micMode === "ptt") {
      model.setSettingValue(AUDIO_SETTING_KEYS.pushToTalk, true);
      try { localStorage.setItem(audioProcessingStorageKey, JSON.stringify(model.snapshot())); } catch {}
    }
    const values = model.toSettingValues();
    const inputProfile = model.profile(AUDIO_FLOW.input);
    return {
      captureDevice: values[AUDIO_SETTING_KEYS.captureDevice],
      playbackDevice: values[AUDIO_SETTING_KEYS.playbackDevice],
      pushToTalk: values[AUDIO_SETTING_KEYS.pushToTalk],
      pttReleaseDelay: values[AUDIO_SETTING_KEYS.pttReleaseDelay],
      vadEnabled: values[AUDIO_SETTING_KEYS.vadEnabled],
      vadMode: values[AUDIO_SETTING_KEYS.vadMode],
      vadLevel: values[AUDIO_SETTING_KEYS.vadLevel],
      automaticMicEnable: values[AUDIO_SETTING_KEYS.automaticMicEnable],
      reactivatePreviousTarget: values[AUDIO_SETTING_KEYS.reactivatePreviousTarget],
      automaticGainControl: values[AUDIO_SETTING_KEYS.automaticGainControl],
      captureAutomaticGainControl: inputProfile.automaticGainControl === true,
      denoise: values[AUDIO_SETTING_KEYS.denoise],
      denoiserLevel: values[AUDIO_SETTING_KEYS.denoiserLevel],
      typingSuppression: values[AUDIO_SETTING_KEYS.typingSuppression],
      echoCancellation: values[AUDIO_SETTING_KEYS.echoCancellation],
      echoReductionLevel: values[AUDIO_SETTING_KEYS.echoReductionLevel],
      comfortNoise: values[AUDIO_SETTING_KEYS.comfortNoise],
      comfortNoiseLevel: values[AUDIO_SETTING_KEYS.comfortNoiseLevel],
      opusFecSend: values[AUDIO_SETTING_KEYS.opusFecSend],
      opusFecRecovery: values[AUDIO_SETTING_KEYS.opusFecRecovery],
      opusDeepPlc: values[AUDIO_SETTING_KEYS.opusDeepPlc],
      adaptiveJitterDepth: values[AUDIO_SETTING_KEYS.adaptiveJitterDepth],
    };
  } catch {
    return { ...audioProcessingDefaults };
  }
}
let audioProcessingPreferences = readAudioProcessingPreferences();
let voicePacketLossPercent = null;
let appliedVoiceResilienceKey = "";
function currentVoiceResilience() {
  return normalizeOpusResilience({
    fecSend: audioProcessingPreferences.opusFecSend,
    packetLossPercent: voicePacketLossPercent ?? undefined,
    fecRecovery: audioProcessingPreferences.opusFecRecovery,
    deepPlc: audioProcessingPreferences.opusDeepPlc,
    adaptiveJitterDepth: audioProcessingPreferences.adaptiveJitterDepth,
  });
}
function syncVoiceResilience() {
  const resilience = currentVoiceResilience();
  const key = `${resilience.fecSend ? 1 : 0}:${resilience.packetLossPercent}:` +
    `${resilience.fecRecovery ? 1 : 0}:${resilience.deepPlc ? 1 : 0}:` +
    `${resilience.adaptiveJitterDepth ? 1 : 0}`;
  if (key !== appliedVoiceResilienceKey) {
    appliedVoiceResilienceKey = key;
    voiceCodec.setResilience(resilience);
  }
  return resilience;
}
function normalizeAudioProcessingValue(name, value) {
  if (typeof audioProcessingDefaults[name] === "boolean") return value === true || value === "true";
  if (name === "captureDevice" || name === "playbackDevice") return String(value || "");
  if (name === "vadMode") {
    return ["automatic", "volume_gate", "hybrid"].includes(String(value))
      ? String(value)
      : audioProcessingDefaults.vadMode;
  }
  if (name === "denoiserLevel") return Math.max(0, Math.min(3, Number(value)));
  if (name === "pttReleaseDelay") {
    const delay = Number(value);
    return PTT_RELEASE_DELAYS.includes(delay) ? delay : 0;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : audioProcessingDefaults[name];
}

function saveAudioProcessingPreferences() {
  try {
    const model = AudioSettingsModel.fromStorage(
      localStorage.getItem(audioProcessingStorageKey),
    );
    model.setSettingValue(
      AUDIO_SETTING_KEYS.pushToTalk,
      audioProcessingPreferences.pushToTalk === true,
    );
    localStorage.setItem(audioProcessingStorageKey, JSON.stringify(model.snapshot()));
  } catch {}
}

function audioProcessingTransactions(sessionAudio) {
  return [
    sessionAudio.setInputProcessing({
      noiseSuppression: audioProcessingPreferences.denoise === true,
      captureAutomaticGainControl:
        audioProcessingPreferences.captureAutomaticGainControl === true,
      denoiserLevel: Number(audioProcessingPreferences.denoiserLevel),
      typingSuppression: audioProcessingPreferences.typingSuppression === true,
      vadEnabled: audioProcessingPreferences.vadEnabled === true,
      vadMode: audioProcessingPreferences.vadMode,
      vadLevelDb: Number(audioProcessingPreferences.vadLevel),
    }),
    sessionAudio.setOutputProcessing({
      automaticGainControl: audioProcessingPreferences.automaticGainControl === true,
      echoCancellation: audioProcessingPreferences.echoCancellation === true,
      echoReductionLevel: Number(audioProcessingPreferences.echoReductionLevel),
      comfortNoise: audioProcessingPreferences.comfortNoise === true,
      comfortNoiseLevel: Number(audioProcessingPreferences.comfortNoiseLevel),
    }),
    sessionAudio.setCaptureDevice(audioProcessingPreferences.captureDevice),
    sessionAudio.setPlaybackDevice(audioProcessingPreferences.playbackDevice),
    sessionAudio.setAdaptiveJitterDepth?.(
      audioProcessingPreferences.adaptiveJitterDepth === true,
    ),
  ];
}

let audioPreview = null;
function setAudioPreviewActive(active) {
  if (!active) {
    if (!audioPreview) return;
    audioPreview.engine.dispose();
    audioPreview = null;
    settings?.setLocalTalking(false);
    return;
  }
  if (audioPreview || state.connected || state.ws || !captureOwned) return;
  // This engine has no encoder or transport. It belongs to the audio page.
  const engine = new AudioEngine({ onCaptureEnded });
  engine.setMicVolume(audioPreferences.micVolume);
  engine.setOutputVolume(audioPreferences.outputVolume);
  engine.micEnabled = true;
  engine.ptt = audioProcessingPreferences.pushToTalk;
  void Promise.allSettled(audioProcessingTransactions(engine));
  audioPreview = { engine, ready: engine.initCapture() };
  void audioPreview.ready.then(ready => {
    if (ready && engine === audioPreview?.engine) void reconcileAudioDevices();
  });
}

window.addEventListener("tsweb:audio-level", event => {
  if (audioPreview) settings?.setLocalTalking(event.detail?.active === true);
});

async function applyAudioProcessing() {
  const sessionAudio = audio;
  syncVoiceResilience();
  if (sessionAudio.vadEnabled !== audioProcessingPreferences.vadEnabled ||
      sessionAudio.vadMode !== audioProcessingPreferences.vadMode ||
      sessionAudio.vadLevelDb !== audioProcessingPreferences.vadLevel) {
    endVoiceTransmission();
    micEncodingRevision++;
  }
  const transactions = audioProcessingTransactions(sessionAudio);
  if (audioPreview) {
    const { engine } = audioPreview;
    engine.ptt = audioProcessingPreferences.pushToTalk;
    transactions.push(...audioProcessingTransactions(engine));
  }
  await Promise.allSettled(transactions);
  if (audio !== sessionAudio) return false;
  refreshAudioReadiness();
  return true;
}

let audioDeviceReconcileGeneration = 0;
const defaultInputs = new WeakMap();

function captureUnavailable(engine) {
  if (engine === audio) {
    deferHardwareSync();
    endVoiceTransmission();
    micEncodingRevision++;
    refreshAudioReadiness();
  } else if (engine === audioPreview?.engine) {
    engine.pttHeld = false;
    settings?.setLocalTalking(false);
  }
  window.dispatchEvent(new CustomEvent("tsweb:audio-level", {
    detail: { level: 0, db: -Infinity, active: false },
  }));
}

function onCaptureEnded(engine) {
  if (engine !== (audioPreview?.engine ?? audio)) return;
  captureUnavailable(engine);
  void reconcileAudioDevices();
}

function stopPreviousInput() {
  const engine = audioPreview?.engine ?? audio;
  if (!engine.ctx) return;
  engine.suspendCapture();
  captureUnavailable(engine);
}

async function reconcileAudioDevices({ retryCapture = true } = {}) {
  const mediaDevices = navigator.mediaDevices;
  if (!mediaDevices?.enumerateDevices) return;
  const engine = audioPreview?.engine ?? audio;
  if (!engine.ctx) return;
  const generation = ++audioDeviceReconcileGeneration;
  const isCurrent = () => generation === audioDeviceReconcileGeneration &&
    engine === (audioPreview?.engine ?? audio);
  let devices;
  try {
    devices = await mediaDevices.enumerateDevices();
  } catch (error) {
    window.dispatchEvent(new CustomEvent("tsweb:audio-devices-reconciled", {
      detail: { error },
    }));
    return;
  }
  if (!isCurrent()) return;

  const plan = planAudioDeviceReconciliation(devices, audioProcessingPreferences);
  const previousInput = defaultInputs.get(engine);
  const defaultInput = defaultInputIdentity(devices);
  defaultInputs.set(engine, defaultInput);
  const deviceUpdates = [];
  if (plan.capture.available) {
    const changedDefault = !plan.capture.deviceId && previousInput && defaultInput && previousInput !== defaultInput;
    if (engine.micAvailable && (changedDefault || !engine.getClientStateAvailability().inputHardware)) {
      stopPreviousInput();
    }
    if (retryCapture || engine.micAvailable || changedDefault) {
      deviceUpdates.push(engine.setCaptureDevice(plan.capture.deviceId));
    }
  } else {
    engine.suspendCapture(new Error(
      `Audio input device is unavailable: ${plan.capture.deviceId || "default"}`,
    ));
    captureUnavailable(engine);
  }
  if (plan.playback.available) {
    deviceUpdates.push(engine.setPlaybackDevice(plan.playback.deviceId, { force: true }));
  } else {
    engine.markPlaybackDeviceUnavailable();
  }
  await Promise.allSettled(deviceUpdates);
  if (!isCurrent()) return;
  if (engine === audio) refreshAudioReadiness();

  window.dispatchEvent(new CustomEvent("tsweb:audio-devices-reconciled", {
    detail: plan,
  }));
}

navigator.mediaDevices?.addEventListener?.("devicechange", () => {
  void reconcileAudioDevices();
});

window.addEventListener("tsweb:audio-test-command", async event => {
  const requestId = event.detail?.requestId;
  const command = String(event.detail?.command || "");
  const preview = audioPreview;
  const engine = preview?.engine ?? audio;
  let result = null;
  let error = null;
  try {
    if (command === "startCapture") {
      if (preview) await preview.ready;
      if (preview !== audioPreview || event.detail.signal?.aborted || !engine.getClientStateAvailability().inputHardware) {
        result = false;
      } else {
        if (!preview) {
          endVoiceTransmission();
          micEncodingRevision++;
        }
        result = engine.startAudioTestCapture();
      }
    } else if (command === "stopCapture") {
      result = engine.stopAudioTestCapture();
    } else if (command === "startPlayback") {
      result = engine.startAudioTestPlayback(event.detail?.pcm, {
        loop: event.detail?.loop !== false,
      });
    } else if (command === "stopPlayback") {
      result = engine.stopAudioTestPlayback();
    } else if (command === "getProcessingStatus") {
      result = engine.getCaptureProcessingStatus();
    } else {
      error = new Error(`Unknown audio test command: ${command}`);
    }
  } catch (caught) {
    error = caught;
  }
  window.dispatchEvent(new CustomEvent("tsweb:audio-test-result", {
    detail: { requestId, command, result, error },
  }));
});

function stopAudioTestForPageExit() {
  setAudioPreviewActive(false);
  try {
    audio.stopAudioTestCapture();
    audio.stopAudioTestPlayback();
  } catch {}
}

window.addEventListener("pagehide", stopAudioTestForPageExit);
window.addEventListener("beforeunload", stopAudioTestForPageExit);
window.addEventListener("pagehide", flushChatHistory);
window.addEventListener("beforeunload", flushChatHistory);

window.addEventListener("tsweb:setting-change", async event => {
  const key = String(event.detail?.key || "");
  const audioKeys = {
    "settings.audio.capture_device": "captureDevice",
    "settings.audio.playback_device": "playbackDevice",
    "settings.audio.push_to_talk": "pushToTalk",
    "settings.audio.push_to_talk.release_delay": "pttReleaseDelay",
    "settings.audio.vad": "vadEnabled",
    "settings.audio.vad.mode": "vadMode",
    "settings.audio.vad.level": "vadLevel",
    "settings.audio.microphone.auto_enable": "automaticMicEnable",
    "settings.audio.microphone.reactivate_previous_target": "reactivatePreviousTarget",
    "settings.audio.processing.gain": "automaticGainControl",
    "settings.audio.processing.denoise": "denoise",
    "settings.audio.processing.denoise.level": "denoiserLevel",
    "settings.audio.processing.typing": "typingSuppression",
    "settings.audio.processing.echo_reduction": "echoCancellation",
    "settings.audio.processing.echo_reduction.level": "echoReductionLevel",
    "settings.audio.processing.comfort_noise": "comfortNoise",
    "settings.audio.processing.comfort_noise.level": "comfortNoiseLevel",
    "settings.dev.loss_resilience.opus_fec_send": "opusFecSend",
    "settings.dev.loss_resilience.opus_fec_recovery": "opusFecRecovery",
    "settings.dev.loss_resilience.opus_deep_plc": "opusDeepPlc",
    "settings.dev.loss_resilience.adaptive_jitter_depth": "adaptiveJitterDepth",
  };
  const name = audioKeys[key];
  if (!name) return;
  const value = event.detail.value;
  const previousPtt = audioProcessingPreferences.pushToTalk;
  const previousInput = audioProcessingPreferences.captureDevice;
  audioProcessingPreferences = name === "captureDevice" || name === "playbackDevice"
    ? readAudioProcessingPreferences()
    : {
        ...audioProcessingPreferences,
        [name]: normalizeAudioProcessingValue(name, value),
      };
  if (previousInput !== audioProcessingPreferences.captureDevice) {
    stopPreviousInput();
  }
  if (name === "pushToTalk" || previousPtt !== audioProcessingPreferences.pushToTalk) {
    const enabled = audioProcessingPreferences.pushToTalk;
    serverSessions.pushToTalk(enabled);
    applyPushToTalk(enabled, true);
  }
  await applyAudioProcessing();
});
let voiceCodecErrorShown = false;
let lastCodecRestart = -Infinity;
const voiceCodec = new BrowserOpusCodec({
  onEncoded: sendOpusFrame,
  onDecoded: (streamId, pcm, channels) => audio.play(streamId, pcm, channels),
  onLoss: (loss) => {
    audio.noteVoicePacketLoss?.(loss.streamId);
  },
  onFatal: recoverVoiceCodec,
  onError: (error) => {
    console.error("Browser Opus error:", error);
    if (!voiceCodecErrorShown) {
      voiceCodecErrorShown = true;
      addChatLine({ system: t("message.codec_error", { message: error.message }) });
    }
  },
});
let voiceCodecReady = startVoiceCodec();

async function startVoiceCodec() {
  try {
    return await voiceCodec.init();
  } catch (error) {
    console.error("Unable to initialize browser Opus:", error);
    return false;
  }
}

async function recoverVoiceCodec(error) {
  voiceCodecSessionReady = false;
  voiceCodecReady = Promise.resolve(false);
  if (!state.connected) return;
  const generation = audioClientStateGeneration;
  // A fast local restart should not send two back-to-back TS3 clientupdates.
  deferHardwareSync({ codecRestart: true });
  endVoiceTransmission();
  micEncodingRevision++;
  audio.resetMicCapture();
  refreshAudioReadiness();
  // A permanently failing worker must not spawn an endless restart loop.
  const now = performance.now();
  if (now - lastCodecRestart < 10_000) {
    addChatLine({ system: t("message.codec_error", { message: error.message }) });
    return;
  }
  lastCodecRestart = now;
  const restart = startVoiceCodec();
  voiceCodecReady = restart;
  const ready = await restart;
  if (!state.connected || generation !== audioClientStateGeneration || restart !== voiceCodecReady) return;
  voiceCodecSessionReady = ready && voiceCodec.ready;
  if (!voiceCodecSessionReady) addChatLine({ system: t("message.voice_unavailable") });
  refreshAudioReadiness();
}
const CONNECT_TIMEOUT_MS = 35_000;
const SELF_MOVE_ORIGIN_TIMEOUT_MS = 1_500;
let connectTimer = null;
let pendingJoinCid = null;
let pendingJoinPoint = null;
let pendingJoinPassword = "";
let pendingSelfMoveOrigin = null;
let pendingSelfMoveOriginTimer = null;
let joinRequestId = 0;
let pendingJoinTimer;
let reconnectContext = null;
let reconnectController = null;

const $ = (sel) => document.querySelector(sel);
const el = {
  connectScreen: $("#connect-screen"),
  mainScreen: $("#main-screen"),
  layout: $(".layout"),
  channelsPanel: $(".channels-panel"),
  chatPanel: $(".chat-panel"),
  form: $("#connect-form"),
  addr: $("#f-addr"),
  nickname: $("#f-nickname"),
  password: $("#f-password"),
  channel: $("#f-channel"),
  channelpw: $("#f-channelpw"),
  connectBtn: $("#connect-btn"),
  connectError: $("#connect-error"),
  serverName: $("#server-name"),
  serverHeading: $(".server-heading"),
  serverHeadingIcon: $(".server-heading-icon"),
  serverHeadingIconImage: $("#server-heading-icon-image"),
  disconnectBtn: $("#disconnect-btn"),
  channelTree: $("#channel-tree"),
  channelChatButton: $("#channel-details-toggle"),
  detailsPanel: $("#channel-details"),
  itemDetails: $("#workspace-item-details"),
  selectedChannelTitle: $("#selected-channel-title"),
  joinBtn: $("#join-btn"),
  clientList: $("#client-list"),
  chatTabs: $("#chat-tabs"),
  chatLog: $("#chat-log"),
  chatForm: $("#chat-form"),
  chatInput: $("#chat-input"),
  awayBtn: $("#away-btn"),
  micBtn: $("#mic-btn"),
  outputBtn: $("#output-btn"),
  micMeter: $("#mic-meter"),
  outMeter: $("#out-meter"),
  micVolume: $("#mic-volume"),
  micVolumeValue: $("#mic-volume-value"),
  outputVolume: $("#output-volume"),
  outputVolumeValue: $("#output-volume-value"),
  notificationsOverlay: $("#ts-notifications-overlay"),
  notificationsContainer: $("#ts-notifications-overlay .ts-notifications-container"),
  reconnectDialog: $("#connection-reconnect"),
  reconnectTitle: $("#connection-reconnect-title"),
  reconnectReasonLabel: $("#connection-reconnect .connection-reconnect-label"),
  reconnectReason: $("#connection-reconnect-reason"),
  reconnectAbort: $("#connection-reconnect-abort"),
  connectionFailedDialog: $("#connection-failed"),
  connectionFailedTitle: $("#connection-failed-title"),
  connectionFailedAddressLabel: $("#connection-failed-address-label"),
  connectionFailedAddress: $("#connection-failed-address"),
  connectionFailedReasonLabel: $("#connection-failed-reason-label"),
  connectionFailedReason: $("#connection-failed-reason"),
  connectionFailedRetry: $("#connection-failed-retry"),
  identityLevelDialog: $("#server-identity-level-dialog"),
  identityLevelTitle: $("#server-identity-level-title"),
  identityCurrent: $("#server-identity-current"),
  identityCurrentFrame: $("#server-identity-current")?.closest(".ts-security-level-current"),
  identityTarget: $("#server-identity-target"),
  identityImproveButton: $("#server-identity-improve"),
  identitySliderProgress: $("#server-identity-slider-progress"),
  identitySliderSegments: $("#server-identity-slider-segments"),
  serverPasswordDialog: $("#server-password-dialog"),
  serverPasswordForm: $("#server-password-form"),
  serverPasswordInput: $("#server-password-input"),
  serverPasswordAccept: $("#server-password-accept"),
  serverPasswordReveal: $("#server-password-reveal"),
  startStreamButton: $("#start-stream-button"),
  recordingStatusButton: $("#recording-status-button"),
  footerEventsButton: $("#footer-events-button"),
};

const treeWidthKey = "tsweb_server_tree_width";
function defaultColumnWidths() {
  return { channels: 500 };
}
let preferredTreeWidth = defaultColumnWidths().channels;
try { preferredTreeWidth = Number(localStorage.getItem(treeWidthKey)) || preferredTreeWidth; } catch {}
const columnWidths = { channels: preferredTreeWidth };
const columnResizers = [...document.querySelectorAll('[data-column-resizer="channels"]')];
function fitColumnWidths() {
  if (isMobileLayout() || !el.layout.clientWidth) return;
  const maxTreeWidth = Math.max(220, el.layout.clientWidth - 295);
  columnWidths.channels = Math.min(Math.max(220, preferredTreeWidth), maxTreeWidth);
  columnResizers[0].setAttribute("aria-valuemax", String(maxTreeWidth));
  el.layout.style.setProperty("--channels-width", columnWidths.channels + "px");
  columnResizers[0].setAttribute("aria-valuenow", String(columnWidths.channels));
}
function saveColumnWidths() {
  try { localStorage.setItem(treeWidthKey, String(columnWidths.channels)); } catch {}
}
function resizeColumn(side, width) {
  preferredTreeWidth = width;
  fitColumnWidths();
  preferredTreeWidth = columnWidths.channels;
}

let activeColumnResize = null;
for (const handle of columnResizers) {
  const side = handle.dataset.columnResizer;
  handle.addEventListener("pointerdown", (event) => {
    if (isMobileLayout() || event.button !== 0) return;
    const panel = side === "channels" ? el.channelsPanel : el.chatPanel;
    activeColumnResize = {
      handle,
      pointerId: event.pointerId,
      side,
      startX: event.clientX,
      startWidth: panel.getBoundingClientRect().width,
    };
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add("column-resizing");
    event.preventDefault();
  });
  handle.addEventListener("pointermove", (event) => {
    if (!activeColumnResize || activeColumnResize.pointerId !== event.pointerId) return;
    const movement = event.clientX - activeColumnResize.startX;
    const direction = activeColumnResize.side === "channels" ? 1 : -1;
    resizeColumn(activeColumnResize.side, activeColumnResize.startWidth + movement * direction);
  });
  const finishResize = (event) => {
    if (!activeColumnResize || activeColumnResize.pointerId !== event.pointerId) return;
    activeColumnResize = null;
    document.body.classList.remove("column-resizing");
    saveColumnWidths();
  };
  handle.addEventListener("pointerup", finishResize);
  handle.addEventListener("pointercancel", finishResize);
  handle.addEventListener("dblclick", () => {
    preferredTreeWidth = defaultColumnWidths().channels;
    fitColumnWidths();
    saveColumnWidths();
  });
  handle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const step = event.shiftKey ? 30 : 10;
    const horizontalDirection = event.key === "ArrowRight" ? 1 : -1;
    // Layout may still be animating the preceding key press.
    resizeColumn(side, columnWidths.channels + horizontalDirection * step);
    saveColumnWidths();
    event.preventDefault();
  });
}

fitColumnWidths();
window.addEventListener("resize", fitColumnWidths);

function restoreLastConnection() {
  if (lastConnection) {
    el.addr.value = lastConnection.address;
    el.nickname.value = lastConnection.nickname;
    el.password.value = lastConnection.serverPassword;
    el.channel.value = lastConnection.defaultChannel;
    el.channelpw.value = lastConnection.channelPassword;
  }
}

restoreLastConnection();

function syncEntryConnectState() {
  const hasAddress = Boolean(el.addr.value.trim());
  if (!connectTimer) el.connectBtn.disabled = !hasAddress;
  el.connectBtn.setAttribute("aria-disabled", String(!hasAddress));
}

syncEntryConnectState();

async function loadRuntimeConfig() {
  if (window.TSWEB_EMBEDDED_NODE) return;
  try {
    const configUrl = new URL(bridgeWebSocketUrl());
    configUrl.protocol = configUrl.protocol === "wss:" ? "https:" : "http:";
    configUrl.pathname = "/api/config";
    configUrl.search = "";
    configUrl.hash = "";
    const response = await fetch(configUrl, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) return;
    const config = await response.json();
    runtimeConfig.serverAddressLocked = config?.serverAddressLocked === true;
    if (!el.addr.value.trim() && typeof config?.defaultServerAddress === "string") {
      el.addr.value = config.defaultServerAddress;
      syncEntryConnectState();
    }
    runtimeConfig.channelFiles = config?.channelFiles === true;
    runtimeConfig.channelFileMutations = config?.channelFileMutations === true;
    runtimeConfig.channelFileBatchDelete = config?.channelFileBatchDelete === true;
    runtimeConfig.serverIcons = config?.serverIcons === true && configUrl.origin === location.origin;
    runtimeConfig.serverPermissions = config?.serverPermissions === true && configUrl.origin === location.origin;
    runtimeConfig.serverSnapshots = config?.serverSnapshots === true && configUrl.origin === location.origin;
    runtimeConfig.serverBans = config?.serverBans === true && configUrl.origin === location.origin;
    runtimeConfig.serverClientList = config?.serverClientList === true && configUrl.origin === location.origin;
    runtimeConfig.serverTempPasswords = config?.serverTempPasswords === true && configUrl.origin === location.origin;
    runtimeConfig.privilegeKeys = config?.privilegeKeys === true && configUrl.origin === location.origin;
    runtimeConfig.serverWelcome = config?.serverWelcome === true && configUrl.origin === location.origin;
    runtimeConfig.serverSettings = config?.serverSettings === true && configUrl.origin === location.origin;
    runtimeConfig.nativeText = config?.nativeText === true && configUrl.origin === location.origin;
    runtimeConfig.nativeIcons = config?.nativeIcons === true && configUrl.origin === location.origin;
    document.documentElement.toggleAttribute("data-native-sidebar", runtimeConfig.nativeIcons);
    runtimeConfig.channelFileLinkAddress = typeof config?.channelFileLinkAddress === "string" ? config.channelFileLinkAddress : "";
    runtimeConfig.channelFileLinkUid = typeof config?.channelFileLinkUid === "string" ? config.channelFileLinkUid : "";
    runtimeConfig.channelUploads = config?.channelUploads === true && configUrl.origin === location.origin;
    runtimeConfig.channelFilesSameOrigin = runtimeConfig.channelFiles && configUrl.origin === location.origin;
    runtimeConfig.channelTransferLimits = config?.channelTransferLimits === true;
    runtimeConfig.channelDownloadResume = config?.channelDownloadResume === true;
    runtimeConfig.channelUploadResume = runtimeConfig.channelUploads && config?.channelUploadResume === true;
  } catch (_) {
    // Older or separately hosted gateways may not expose runtime configuration.
  }
}

await loadRuntimeConfig();
if (runtimeConfig.serverAddressLocked) {
  try {
    el.addr.value = new URL(bridgeWebSocketUrl()).hostname || location.hostname || "localhost";
  } catch (_) {
    el.addr.value = location.hostname || "localhost";
  }
  el.addr.readOnly = true;
  el.addr.setAttribute("aria-readonly", "true");
  syncEntryConnectState();
}
if (!runtimeConfig.serverAddressLocked && sharedServerLink.address) {
  if (serverConnectionAddressKey(el.addr.value) !== serverConnectionAddressKey(sharedServerLink.address)) {
    clearEntryServerFields();
  }
  el.addr.value = sharedServerLink.address;
  syncEntryConnectState();
}
if (activeChannelInvite?.serverAddress && !runtimeConfig.serverAddressLocked) {
  if (serverConnectionAddressKey(el.addr.value) !== serverConnectionAddressKey(activeChannelInvite.serverAddress)) {
    clearEntryServerFields();
  }
  el.addr.value = activeChannelInvite.serverAddress;
  syncEntryConnectState();
}
if (activeChannelInvite?.channelName) el.channel.value = activeChannelInvite.channelName;

let sharedLinkAutoConnectStarted = false;
function firstLaunchIsComplete() {
  try {
    return localStorage.getItem("tsweb_first_launch_complete_v1") === "1";
  } catch (_) {
    return false;
  }
}
function connectSharedServerLink() {
  if (sharedLinkAutoConnectStarted || runtimeConfig.serverAddressLocked || !sharedServerLink.autoconnect ||
      !sharedServerLink.address || !firstLaunchIsComplete() || !el.addr.value.trim()) return;
  sharedLinkAutoConnectStarted = true;
  startConnecting();
  connect(
    el.addr.value.trim(),
    el.nickname.value.trim() || "Guest",
    el.password.value,
    el.channel.value.trim(),
    el.channelpw.value,
  );
}
if (sharedServerLink.autoconnect) {
  window.addEventListener("tsweb:guest-ready", connectSharedServerLink, { once: true });
  if (firstLaunchIsComplete()) queueMicrotask(connectSharedServerLink);
}

function clearEntryServerFields() {
  el.password.value = "";
  el.channel.value = "";
  el.channelpw.value = "";
}

el.addr.addEventListener("input", clearEntryServerFields);

function persistConnectionForm() {
  const address = el.addr.value.trim();
  saveLastConnection({
    address,
    nickname: el.nickname.value.trim(),
    defaultChannel: el.channel.value.trim(),
    serverName: lastConnection?.address === address ? lastConnection.serverName : "",
  });
}

let connectionFormSaveTimer = null;
el.form.addEventListener("input", () => {
  syncEntryConnectState();
  clearTimeout(connectionFormSaveTimer);
  connectionFormSaveTimer = setTimeout(persistConnectionForm, 150);
});
el.form.addEventListener("change", persistConnectionForm);
window.addEventListener("beforeunload", persistConnectionForm);

function renderMasterVolumeControls() {
  el.micVolume.value = String(Math.round(audioPreferences.micVolume * 100));
  el.micVolumeValue.value = `${el.micVolume.value}%`;
  el.outputVolume.value = String(Math.round(audioPreferences.outputVolume * 100));
  el.outputVolumeValue.value = `${el.outputVolume.value}%`;
}

el.micVolume.addEventListener("input", () => {
  audioPreferences.micVolume = normalizeVolume(Number(el.micVolume.value) / 100);
  audio.setMicVolume(audioPreferences.micVolume);
  el.micVolumeValue.value = `${el.micVolume.value}%`;
});
el.micVolume.addEventListener("change", saveAudioPreferences);
el.outputVolume.addEventListener("input", () => {
  audioPreferences.outputVolume = normalizeVolume(Number(el.outputVolume.value) / 100);
  audio.setOutputVolume(outputMuted ? 0 : audioPreferences.outputVolume);
  el.outputVolumeValue.value = `${el.outputVolume.value}%`;
  renderBottomToolbar();
});
el.outputVolume.addEventListener("change", saveAudioPreferences);
renderMasterVolumeControls();

window.addEventListener("tsweb:first-launch-theme", event => {
  if (event.detail === "dark" || event.detail === "light") applyTheme(event.detail);
});

document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const currentIndex = THEME_MODES.indexOf(themeMode);
    applyTheme(THEME_MODES[(currentIndex + 1) % THEME_MODES.length]);
  });
});

document.querySelectorAll("[data-language-toggle]").forEach((button) => {
  button.addEventListener("click", () => applyLanguage(language === "en" ? "zh" : "en"));
});

const handleSystemThemeChange = () => {
  if (themeMode === "auto") applyTheme("auto", false);
};
if (typeof systemTheme.addEventListener === "function") systemTheme.addEventListener("change", handleSystemThemeChange);
else systemTheme.addListener(handleSystemThemeChange);
applyTheme(themeMode, false);

// ---- WebSocket ---------------------------------------------------------------

function bridgeWebSocketUrl() {
  const configured = window.TSWEB_BRIDGE_URL;
  if (configured) {
    const url = new URL(configured, location.href);
    if (url.protocol === "http:") url.protocol = "ws:";
    if (url.protocol === "https:") url.protocol = "wss:";
    return url.toString();
  }
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.host}/ws`;
}

let pendingConnectRequest = null;
let connectionIntent = 0;
let connectionTerminalFailure = false;
let connectionCredentials = {
  serverPassword: "",
  channelPassword: "",
};

function serverConnectionAddressKey(address) {
  const value = String(address ?? "").trim();
  if (!value) return "";
  try {
    const url = new URL(value.includes("://") ? value : `ts3server://${value}`);
    const host = url.hostname.toLocaleLowerCase();
    const port = url.port || url.searchParams.get("port") || "9987";
    return `${host}:${port}`;
  } catch {
    return value.toLocaleLowerCase();
  }
}

function connect(
  addr,
  nickname,
  password,
  channel,
  channelpw,
  {
    resetServerEvents = true,
    rememberCredentials = true,
    identity = state.identity,
    bookmarkId = "",
    preserveChatHistoryServerIdentity = false,
  } = {},
) {
  const previousAddress = pendingConnectRequest?.addr || "";
  setAudioPreviewActive(false);
  const connectingToDifferentServer = Boolean(previousAddress) &&
    serverConnectionAddressKey(previousAddress) !== serverConnectionAddressKey(addr);
  connectionIntent++;
  serverSessions.start({ address: addr, key: serverConnectionAddressKey(addr), nickname,
    identityId: identityStore.identities.find(item => item.identity === identity)?.uuid });
  pendingConnectRequest = { addr, nickname, password, channel, channelpw, identity, bookmarkId };
  beginClientAvatarConnection();
  if (rememberCredentials) {
    connectionCredentials = {
      serverPassword: password,
      channelPassword: channelpw,
    };
  }
  chatHistoryServerIdentityState.beginConnection({
    preserve: preserveChatHistoryServerIdentity,
  });
  chatHistoryConnectionServerUid = "";
  showConnectingWorkspace(addr);
  if (isWebSocketActive(state.ws)) state.ws.close();
  if (resetServerEvents && connectingToDifferentServer) {
    prepareChatHistoryForDifferentServer();
    state.serverInfo = null;
    state.serverEvents = [];
    state.seenClientEntries.clear();
    state.welcomeServerLogRecorded = false;
    state.recordedHostMessages.clear();
    clearRemovedChannels();
  }
  state.serverLogReady = false;
  const ws = window.TSWEB_CREATE_TRANSPORT
    ? window.TSWEB_CREATE_TRANSPORT()
    : new WebSocket(bridgeWebSocketUrl());
  ws.binaryType = "arraybuffer";
  state.ws = ws;

  ws.onopen = () => {
    if (ws !== state.ws) return;
    state.connectionIdentity = identity || "";
    ws.send(
      JSON.stringify({
        type: "connect",
        addr,
        nickname,
        serverPassword: password,
        defaultChannel: channel,
        defaultChannelPassword: channelpw,
        whisperReceiveMode,
        identity,
        voiceSequenceFrames: true,
      }),
    );
  };

  ws.onmessage = (e) => {
    if (ws !== state.ws) return;
    if (typeof e.data === "string") handleJson(JSON.parse(e.data));
    else handleBinary(e.data);
  };

  ws.onclose = () => {
    if (ws !== state.ws) return;
    if (connectionTerminalFailure) {
      onDisconnected({ preserveWorkspace: true, preserveSessionData: true });
      return;
    }
    if (reconnectController?.active) {
      reconnectController.retry();
      onDisconnected({ preserveWorkspace: true, preserveSessionData: true });
      return;
    }
    if (state.connected) {
      startReconnect(t("message.bridge_closed"));
      return;
    }
    if (!state.connected && el.connectError.classList.contains("connecting")) {
      showConnectError(t("message.bridge_closed"));
      onDisconnected({ preserveWorkspace: true, preserveSessionData: true });
      return;
    }
    onDisconnected();
  };
  ws.onerror = () => {
    if (ws !== state.ws) return;
    if (connectionTerminalFailure) return;
    if (reconnectController?.active) return;
    if (!state.connected) showConnectError(t("message.bridge_failed"));
  };
}

function handleJson(msg) {
  switch (msg.type) {
    case "connectionQueue":
      showConnectionQueue(msg.position);
      break;
    case "audioStateResult":
      audioClientStateSync.acknowledge(msg);
      break;
    case "connected":
      serverIconPreviews?.dispose();
      clearServerHeadingIcon();
      serverIconPreviews = createServerIconPreviews(requestServerIcon);
      state.serverGroupDetails.clear();
      state.channelGroupDetails.clear();
      state.serverGroupNames.clear();
      state.channelGroupNames.clear();
      state.generation = Number.isSafeInteger(Number(msg.generation))
        ? Number(msg.generation)
        : 0;
      clearTalkingState();
      stopReconnect();
      connectionTerminalFailure = false;
      inviteJoinRequested = false;
      chatHistoryConnectionServerUid = "";
      whisperScope = msg.whisperScope || "";
      chatHistoryLegacyScopes = [
        msg.whisperScopeLegacy,
        chatHistoryServerIdentityState.hasConfirmedServerUid ? "" : msg.whisperScope,
      ].filter((value, index, values) => (
        typeof value === "string"
        && value.length > 0
        && values.indexOf(value) === index
      ));
      whisperListScope = whisperScope;
      fileTransfers.connect(whisperScope || el.addr.value.trim());
      whisperAnchor.hidden = !whisperScope;
      finishConnecting();
      closeConnectionFailureDialogs();
      if (pendingConnectRequest) {
        pendingConnectRequest.password = "";
        pendingConnectRequest.identity = msg.identity || state.connectionIdentity;
      }
      el.connectError.classList.add("hidden");
      el.connectError.classList.remove("connecting");
      state.connected = true;
      state.serverLogReady = false;
      const connectedQuality = Number.isFinite(Number(msg.identityQuality))
        ? Number(msg.identityQuality)
        : state.identityQuality;
      state.identityRequiredQuality = null;
      state.identityImproving = false;
      state.identityStatusPending = false;
      identityAutoReconnectUsed = false;
      void syncChannelTransferLimits();
      state.clid = msg.clid;
      state.memberMessageResults = msg.memberMessageResults === true;
      state.cid = msg.cid;
      state.nickname = msg.nickname;
      state.uid = msg.uid;
      syncChatSessionContext();
      syncChatHistoryScope();
      connectionStatus?.connect({ kind: "member", id: state.clid, uid: state.uid });
      void whisperSync.connect(whisperListScope, state.uid, msg.whisperListsSync === true);
      clearChannelJoin();
      if (msg.identity) {
        state.connectionIdentity = msg.identity;
        storeIdentity(msg.identity, {
          uid: msg.uid || connectionIdentityRecord()?.uid || "",
          quality: connectedQuality,
          select: !state.identity || state.identity === msg.identity,
        });
      } else {
        state.identityQuality = connectedQuality;
      }
      serverSessions.connected(pendingConnectRequest?.bookmarkId, connectionIdentityRecord()?.uuid);
      if (serverSessions.defaultAway) void toggleAwayToolbar(true, serverSessions.defaultAwayMessage);
      notifyClientAvatarState();
      saveLastConnection({
        address: el.addr.value,
        nickname: msg.nickname,
        defaultChannel: el.channel.value,
        serverName: lastConnection?.address === el.addr.value.trim() ? lastConnection.serverName : "",
        lastConnectedAt: new Date().toISOString(),
      });
      state.selectedCid = msg.cid;
      showMain();
      void workspaceActions.refreshServerCreation?.();
      if (permissionGroupWatchSubscribers > 0) {
        send({ type: "watchPermissionGroups", active: true });
      }
      addChatLine({ system: t("message.connected", { nickname: msg.nickname }) });
      showWelcomeEvent();
      const audioStateGeneration = ++audioClientStateGeneration;
      void initAudio()
        .catch(error => console.warn("Unable to initialize audio:", error))
        .then(() => {
          if (
            !state.connected ||
            audioStateGeneration !== audioClientStateGeneration
          ) return;
          refreshAudioReadiness();
        });
      playNotification(NOTIFICATION_EVENT_TYPES.connectStatus, NOTIFICATION_EVENT_SUBTYPES.connected);
      break;
    case "connectFailed":
      handleConnectFailed(msg);
      break;
    case "identityStatusResult": {
      if (msg.requestId !== activeIdentityStatusRequestId) break;
      activeIdentityStatusRequestId = 0;
      state.identityStatusPending = false;
      const currentLevel = Number(msg.currentLevel ?? msg.currentQuality);
      const responseIdentity = typeof msg.identity === "string" && msg.identity
        ? msg.identity
        : state.connectionIdentity;
      if (typeof msg.identity === "string" && msg.identity) {
        state.connectionIdentity = msg.identity;
        storeIdentity(msg.identity, {
          uid: typeof msg.uid === "string" ? msg.uid : "",
          quality: Number.isFinite(currentLevel) ? currentLevel : undefined,
        });
      } else if (Number.isFinite(currentLevel) && responseIdentity) {
        storeIdentity(responseIdentity, { quality: currentLevel });
      }
      if (responseIdentity === state.identity) {
        if (typeof msg.uid === "string" && msg.uid) state.identityUid = msg.uid;
        if (Number.isFinite(currentLevel)) state.identityQuality = currentLevel;
      }
      if (msg.targetLevel != null) {
        state.identityTargetQuality = identityLevelModel()?.clampTarget(
          currentIdentityQuality(),
          msg.targetLevel,
        ) ?? Number(msg.targetLevel);
      }
      if (msg.error) {
        showTsNotification({
          message: msg.error,
          tag: "identity-security-level",
          level: "error",
        });
      }
      renderIdentityLevel();
      reconnectAfterIdentityLevel();
      settings?.sync();
      break;
    }
    case "identityImproveProgress": {
      if (msg.requestId !== activeIdentityImproveRequestId) break;
      if (state.connectionIdentity === state.identity &&
          Number.isFinite(Number(msg.level ?? msg.currentLevel))) {
        state.identityQuality = Number(msg.level ?? msg.currentLevel);
      }
      if (Number.isFinite(Number(msg.targetLevel))) {
        state.identityTargetQuality = Number(msg.targetLevel);
      }
      state.identityImproving = msg.cancelled !== true;
      renderIdentityLevel({ animate: true });
      settings?.sync();
      reconnectAfterIdentityLevel();
      break;
    }
    case "identityImproveResult": {
      if (msg.requestId !== activeIdentityImproveRequestId) break;
      activeIdentityImproveRequestId = 0;
      state.identityStatusPending = false;
      state.identityImproving = false;
      const currentLevel = Number(msg.level ?? msg.currentLevel);
      if (Number.isFinite(currentLevel) && state.connectionIdentity === state.identity) {
        state.identityQuality = currentLevel;
      }
      if (Number.isFinite(Number(msg.targetLevel))) {
        state.identityTargetQuality = Number(msg.targetLevel);
      }
      if (typeof msg.identity === "string" && msg.identity) {
        state.connectionIdentity = msg.identity;
        storeIdentity(msg.identity, {
          uid: connectionIdentityRecord()?.uid || "",
          quality: Number.isFinite(currentLevel) ? currentLevel : undefined,
        });
      }
      if (msg.error) {
        showTsNotification({
          message: msg.error || t("connection.security_level_failed"),
          tag: "identity-security-level",
          level: "error",
        });
      }
      renderIdentityLevel();
      reconnectAfterIdentityLevel();
      settings?.sync();
      break;
    }
    case "disconnected": {
      connectionStatus?.disconnect();
      const banned = msg.reasonID === 6 || msg.kind === "banned";
      const kicked = !banned && (
        msg.kind === "kicked" ||
        msg.reasonID === 4 ||
        msg.reasonID === 5 ||
        msg.reason?.startsWith("kicked:")
      );
      if (banned || kicked) {
        const blocking = msg.ban || msg.block || {};
        const matchedInvoker = state.clients.find(client => client.nickname === blocking.invoker);
        const victim = serverEventPart("client", {
          id: state.clid,
          nickname: state.nickname,
          uid: state.uid,
        });
        const invoker = serverEventPart("client", serverEventInvoker(matchedInvoker || {
          nickname: blocking.invoker,
        })) ?? serverEventServerActor();
        const reason = String(msg.reason || "").replace(/^kicked:\s*/i, "");
        const channel = serverEventChannel(state.cid);
        const classification =
          globalThis.TeamSpeakServerEventModel?.classifyClientLeave?.({
            reasonID: msg.reasonID,
            reason,
          }) ?? {
            event: banned ? SERVER_EVENT.ClientBanned : SERVER_EVENT.ClientKicked,
            template: reason ? banned ? "bannedReason" : "kickedServerReason" : "kickedServer",
          };
        recordServerEvent(classification.event, {
          templateKey: classification.template,
          parts: serverEventTemplateParts(classification.template, {
            victim,
            invoker,
            channel: serverEventPart("channel", channel) ?? { text: state.cid },
            reason: { text: reason },
          }),
          victim: serverEventClient({ id: state.clid, nickname: state.nickname, uid: state.uid }),
          invoker: serverEventClient(matchedInvoker || { nickname: blocking.invoker }),
          channel,
          metadata: { reasonID: msg.reasonID, duration: blocking.duration },
        });
      }
      const reconnectAlreadyActive = reconnectController?.active === true;
      const reconnect = shouldReconnectAfterDisconnect(msg);
      const disconnectReason = String(msg.reason || "").replace(/^kicked:\s*/i, "");
      const notice = t(banned ? "message.banned" : kicked ? "message.kicked" : "message.disconnected", {
        reason: disconnectReason ? `: ${disconnectReason}` : "",
      });
      if (!reconnectController?.active) {
        addChatLine({ system: notice });
      }
      const server = state.serverInfo?.name || el.serverName.textContent;
      playNotification(
        banned ? NOTIFICATION_EVENT_TYPES.clientMove : NOTIFICATION_EVENT_TYPES.connectStatus,
        banned ? NOTIFICATION_EVENT_SUBTYPES.banned : NOTIFICATION_EVENT_SUBTYPES.disconnected,
      );
      if (banned || kicked) {
        const blocking = msg.ban || msg.block || {};
        connectionTerminalFailure = true;
        stopReconnect();
        onDisconnected({ preserveWorkspace: true });
        closeConnectionFailureDialogs();
        connectionBlocked.open({
          kind: banned ? "banned" : "kicked",
          language,
          server,
          reason: disconnectReason,
          invoker: blocking.invoker,
          duration: blocking.duration,
          permanent: blocking.permanent === true,
          isAntiflood: blocking.isAntiflood ?? blocking.is_antiflood,
        });
      } else if (reconnect || reconnectAlreadyActive) {
        if (reconnectAlreadyActive) {
          handleReconnectError(msg.reason, msg.errorCode);
        } else {
          startReconnect(msg.reason);
        }
      } else {
        onDisconnected();
      }
      break;
    }
    case "joinFailed":
      if (matchesChannelJoin(msg)) failChannelJoin(msg.cid, msg.message, msg.passwordRequired, msg.code);
      break;
    case "error":
      if (!state.connected) {
        if (reconnectController?.active) handleReconnectError(msg.message, msg.code);
        else if (/connection initialization timed out/i.test(msg.message)) {
          showConnectError(t("message.connection_init_timeout"));
        } else if (/\((?:id=)?\d+\)/.test(msg.message)) {
          const code = Number(msg.message.match(/\((?:id=)?(\d+)\)/)?.[1]);
          handleConnectFailed({
            message: msg.message.replace(/\s*\((?:id=)?\d+\)\s*$/, ""),
            code,
            category: "unknown",
            retryable: true,
            passwordRequired: code === 1028,
            serverRejected: true,
            address: pendingConnectRequest?.addr || el.addr.value.trim(),
          });
        } else {
          showConnectError(msg.message);
        }
      } else if (
        pendingJoinCid &&
        (
          Number(msg.code) > 0 ||
          /channel password|channel is full|(?:max\s*(?:family)?\s*clients? reached)|invalid channel|\((?:id=)?(?:781|777|778|2568)\)/i.test(msg.message)
        )
      ) {
        // Older bridge versions return a generic error for channel moves.
        failChannelJoin(pendingJoinCid, msg.message, false, msg.code);
      } else {
        addChatLine({ system: t("message.error", { message: msg.message }) });
        playNotification(
          /permission|insufficient|not enough/i.test(msg.message)
            ? NOTIFICATION_EVENT_TYPES.permissionError
            : NOTIFICATION_EVENT_TYPES.log,
          NOTIFICATION_EVENT_SUBTYPES.logError,
        );
      }
      break;
    case "channels":
      const channelTreeReusable = channelSnapshotCanReuseTree(
        state.channels,
        msg.channels,
      );
      state.channels = msg.channels;
      selectInitialCurrentChannel();
      syncVoiceEncodingProfile();
      reconcileWhisperActiveTargets();
      state.serverLogReady = true;
      renderChannels({ rebuildTree: !channelTreeReusable });
      showWelcomeEvent();
      joinActiveChannelInvite();
      serverSessions.channelsReady();
      invalidateTalkPowerPermission();
      syncTalkPowerPrompts();
      break;
    case "clients": {
      const previousClients = state.clients;
      const members = new Map(msg.clients.map(entry => [entry.id, entry]));
      const self = members.get(state.clid);
      audioClientStateSync.observeInitialState?.(self, state.clid, state.uid);
      for (const entry of state.clients) {
        const update = members.get(entry.id);
        if (!update) treeSelection.remove("m:" + entry.id);
        else if (!clientIdentityMatches(entry, update)) discardReplacedClientIdentity(entry, update);
      }
      const previous = new Map(previousClients.map(entry => [entry.id, entry]));
      state.clients = msg.clients.map(entry =>
        mergeClientSnapshot(previous.get(entry.id), entry));
      if (state.cid === "0" && self?.cid && self.cid !== "0") applyVoiceChannel(self.cid);
      reconcileWhisperActiveTargets();
      reconcileSelfAvatar(members.get(state.clid));
      notifyClientAvatarState();
      const treeUpdated = reconcileWorkspaceMemberTreeSnapshot(
        previousClients,
        state.clients,
      );
      renderClients();
      renderChannels({ rebuildTree: !treeUpdated });
      if (workspaceItem?.kind === "channel") renderWorkspaceItem();
      syncTalkPowerPrompts();
      break;
    }
    case "groupNames":
      state.serverGroupNames = new Map(Object.entries(msg.server));
      state.channelGroupNames = new Map(Object.entries(msg.channel));
      state.serverGroupDetails = new Map(
        (msg.serverDetails ?? Object.entries(msg.server).map(([id, name]) => ({
          id,
          name,
          kind: "server",
        }))).map(group => [String(group.id), group]),
      );
      state.channelGroupDetails = new Map(
        (msg.channelDetails ?? Object.entries(msg.channel).map(([id, name]) => ({
          id,
          name,
          kind: "channel",
        }))).map(group => [String(group.id), group]),
      );
      refreshWorkspaceMemberNodes();
      renderWorkspaceItem();
      break;
    case "permissionGroupsChanged":
      if (msg.catalogs) {
        mergePermissionGroups("server", msg.catalogs.server);
        mergePermissionGroups("channel", msg.catalogs.channel);
        refreshWorkspaceMemberNodes();
        renderWorkspaceItem();
      }
      for (const listener of permissionGroupChangeListeners) {
        try {
          listener({ source: msg.source, catalogs: msg.catalogs });
        } catch (error) {
          console.error("Permission group change listener failed", error);
        }
      }
      invalidateTalkPowerPermission();
      syncTalkPowerPrompts();
      break;
    case "channelUpdated": {
      const index = state.channels.findIndex(channel => channel.id === msg.channel.id);
      const previousChannel = index < 0 ? null : state.channels[index];
      const eventType = msg.eventType ??
        (!previousChannel ? "created" : msg.orderChanged ? "moved" : msg.detailChanged ? "edited" : undefined);
      state.removedChannels.delete(msg.channel.id);
      if (index < 0) state.channels.push(msg.channel);
      else state.channels[index] = msg.channel;
      syncVoiceEncodingProfile();
      const invokerInfo = serverEventInvoker(msg.invoker);
      const actor = serverEventPart("client", invokerInfo);
      const channelPart = serverEventPart("channel", msg.channel);
      const notificationSubtype = notificationSubtypeForChannelChange({
        invoker: invokerInfo,
        previousChannel,
        channel: msg.channel,
        eventType,
        orderChanged: msg.orderChanged === true,
        detailChanged: msg.detailChanged === true,
      });
      if (notificationSubtype !== null) {
        playNotification(NOTIFICATION_EVENT_TYPES.channelEvent, notificationSubtype);
      }
      if (actor && eventType === "created") {
        if (!msg.channel.permanent && !msg.channel.semiPermanent &&
            Number(invokerInfo?.id) === state.clid) {
          state.pendingScrollToTempChannel = String(msg.channel.id);
        }
        if (Number(invokerInfo?.id) === state.clid) {
          workspaceActions.completeChannelDrop(msg.channel.name);
        }
        recordServerEvent(SERVER_EVENT.ChannelCreated, {
          templateKey: "channelCreated",
          parts: serverEventTemplateParts("channelCreated", { invoker: actor, channel: channelPart }),
          invoker: serverEventClient(invokerInfo),
          channel: msg.channel,
        });
      } else if (actor && eventType === "moved" && previousChannel &&
          (previousChannel.parentID !== msg.channel.parentID || previousChannel.order !== msg.channel.order)) {
        recordServerEvent(SERVER_EVENT.ChannelMoved, {
          templateKey: "channelMoved",
          parts: serverEventTemplateParts("channelMoved", { invoker: actor, channel: channelPart }),
          invoker: serverEventClient(invokerInfo),
          channel: msg.channel,
          metadata: { previousParentID: previousChannel.parentID, previousOrder: previousChannel.order },
        });
      } else if (actor && previousChannel && msg.detailChanged) {
        recordServerEvent(SERVER_EVENT.ChannelEdited, {
          templateKey: "channelEdited",
          parts: serverEventTemplateParts("channelEdited", { invoker: actor, channel: channelPart }),
          invoker: serverEventClient(invokerInfo),
          channel: msg.channel,
        });
      }
      const affectedMembers = state.clients.filter(client =>
        client.type === 0 && String(client.cid) === String(msg.channel.id));
      renderChannels();
      if (treeSelection.isDragging()) refreshWorkspaceMemberNodes(affectedMembers);
      renderWorkspaceItem();
      if (msg.detailChanged && String(msg.channel.id) === String(state.cid)) {
        invalidateTalkPowerPermission();
        syncTalkPowerPrompts();
      }
      if (msg.detailChanged && workspaceItem?.kind === "channel" && workspaceItem.id === msg.channel.id &&
          (workspaceDetail || workspaceDetailPending)) setWorkspaceItem(workspaceItem, true, true);
      break;
    }
    case "channelRemoved": {
      const removedChannel = msg.channel || serverEventChannel(msg.cid);
      const invokerInfo = serverEventInvoker(msg.invoker);
      const actor = serverEventPart("client", invokerInfo);
      if (removedChannel) {
        cacheRemovedChannel(msg.cid, removedChannel);
        if (actor) {
          const notificationSubtype = notificationSubtypeForChannelDelete({ invoker: invokerInfo });
          if (notificationSubtype !== null) {
            playNotification(
              NOTIFICATION_EVENT_TYPES.channelEvent,
              notificationSubtype,
            );
          }
          recordServerEvent(SERVER_EVENT.ChannelDeleted, {
            templateKey: "channelDeleted",
            parts: serverEventTemplateParts("channelDeleted", {
              invoker: actor,
              channel: serverEventPart("channel", removedChannel),
            }),
            invoker: serverEventClient(invokerInfo),
            channel: removedChannel,
          });
        }
      }
      state.channels = state.channels.filter(channel => channel.id !== msg.cid);
      syncVoiceEncodingProfile();
      reconcileWhisperActiveTargets();
      if (state.selectedCid === msg.cid) selectChannel(state.cid);
      if (workspaceItem?.kind === "channel" && workspaceItem.id === msg.cid) setWorkspaceItem({ kind: "channel", id: state.cid });
      foldedChannels.delete(msg.cid);
      treeSelection.remove("c:" + msg.cid);
      renderChannels();
      renderWorkspaceItem();
      break;
    }
    case "clientUpdated": {
      audioClientStateSync.observeInitialState?.(msg.client, state.clid, state.uid);
      const index = state.clients.findIndex(client => client.id === msg.client.id);
      const candidate = index >= 0 ? state.clients[index] : null;
      const previous = clientIdentityMatches(candidate, msg.client) ? candidate : null;
      let updated = msg.client;
      if (candidate && !previous) {
        discardReplacedClientIdentity(candidate, msg.client);
      }
      if (previous) {
        playClientUpdateNotification(previous, msg.client);
        if (msg.client.isSelf || msg.client.id === state.clid) {
          state.nickname = msg.client.nickname;
          el.nickname.value = state.nickname;
          saveLastConnection({ nickname: state.nickname });
          refreshDirectory();
        }
        if (previous.nickname && previous.nickname !== msg.client.nickname) {
          recordServerEvent(SERVER_EVENT.ClientRenamed, {
            templateKey: "renamed",
            parts: serverEventTemplateParts("renamed", {
              oldNickname: {
                ...serverEventPart("client", previous),
                preserveText: true,
              },
              newNickname: serverEventPart("client", msg.client),
            }),
            victim: serverEventClient(msg.client),
            invoker: serverEventClient(msg.client),
            renameOldUsername: previous.nickname,
            renameNewUsername: msg.client.nickname,
          });
        }
        updated = mergeClientFields(previous, msg.client);
        state.clients[index] = updated;
      } else if (index >= 0) {
        state.clients[index] = updated;
      } else {
        state.clients.push(updated);
      }
      if (candidate && !previous) reconcileWhisperActiveTargets();
      if (updated.id === state.clid) reconcileSelfAvatar(msg.client);
      const talkRequestBecameActive =
        !hasPendingTalkPowerRequest(previous?.talkRequest) &&
        hasPendingTalkPowerRequest(updated.talkRequest);
      voiceMenus?.sync();
      if (previous && previous.cid === updated.cid && previous.type === updated.type) {
        refreshWorkspaceMemberNodes([updated]);
      } else {
        renderClients();
        renderChannels();
      }
      syncPrioritySpeakerAudio();
      if (workspaceMemberMatchesItem(workspaceItem, updated) &&
          memberDetailsNeedRender(previous, updated)) {
        setWorkspaceItem(
          { kind: "member", id: updated.id, uid: updated.uid },
          talkRequestBecameActive,
          talkRequestBecameActive,
        );
      }
      if (msg.client.isSelf || msg.client.id === state.clid) {
        const statusChanged =
          previous?.inputMuted !== updated.inputMuted ||
          previous?.outputMuted !== updated.outputMuted ||
          previous?.inputHardware !== updated.inputHardware ||
          previous?.outputHardware !== updated.outputHardware;
        if (typeof updated.outputMuted === "boolean" && updated.outputMuted !== outputMuted) {
          outputMuted = updated.outputMuted;
          audio.setOutputVolume(outputMuted ? 0 : audioPreferences.outputVolume);
        }
        notifyClientAvatarState();
        syncTalkPowerPrompts();
        renderBottomToolbar();
        if (statusChanged) refreshMemberAudioDetails(updated);
      }
      break;
    }
    case "clientGroupChanged": {
      const index = state.clients.findIndex(client => client.id === msg.clientId);
      const candidate = index >= 0 ? state.clients[index] : null;
      const previous = clientIdentityMatches(candidate, msg.client) ? candidate : null;
      let updated = msg.client;
      if (candidate && !previous) {
        discardReplacedClientIdentity(candidate, msg.client);
      }
      if (previous) {
        updated = mergeClientFields(previous, msg.client);
        state.clients[index] = updated;
      } else if (index >= 0) {
        state.clients[index] = updated;
      } else {
        state.clients.push(updated);
      }
      if (candidate && !previous) reconcileWhisperActiveTargets();
      voiceMenus?.sync();
      if (msg.client?.isSelf || msg.clientId === state.clid) {
        invalidateTalkPowerPermission();
        syncTalkPowerPrompts();
        void workspaceActions.refreshServerCreation?.();
        playNotification(
          NOTIFICATION_EVENT_TYPES.clientUpdate,
          msg.kind === "channel"
            ? NOTIFICATION_EVENT_SUBTYPES.channelGroupChanged
            : msg.added
              ? NOTIFICATION_EVENT_SUBTYPES.serverGroupAssigned
              : NOTIFICATION_EVENT_SUBTYPES.serverGroupRevoked,
          {
            selfAway: msg.client?.away ?? previous?.away,
            selfOutputMuted: msg.client?.outputMuted ?? previous?.outputMuted,
          },
        );
      }
      const groupPart = serverEventGroupPart(msg.groupId, msg.kind, msg.client);
      if (groupPart) {
        const group = serverEventGroup({
          id: msg.groupId,
          name: groupPart.text,
          type: msg.kind,
        }, msg.kind);
        const invoker = serverEventPart("client", serverEventInvoker(msg.invoker)) ?? serverEventServerActor();
        const type = msg.kind === "channel"
          ? SERVER_EVENT.ChannelGroupAssigned
          : msg.added ? SERVER_EVENT.ServerGroupAdded : SERVER_EVENT.ServerGroupRemoved;
        const template = msg.kind === "channel"
          ? "channelGroupAssigned"
          : msg.added ? "serverGroupAdded" : "serverGroupRemoved";
        const groupSlot = msg.kind === "channel" ? "channelGroup" : "serverGroup";
        recordServerEvent(type, {
          templateKey: template,
          parts: serverEventTemplateParts(template, {
            victim: serverEventPart("client", msg.client),
            invoker,
            [groupSlot]: groupPart,
          }),
          victim: serverEventClient(msg.client),
          invoker: serverEventClient(msg.invoker),
          group,
        });
      }
      if (previous && previous.cid === updated.cid && previous.type === updated.type) {
        refreshWorkspaceMemberNodes([updated]);
      } else {
        renderClients();
        renderChannels();
      }
      syncPrioritySpeakerAudio();
      if (workspaceItem?.kind === "member" && workspaceItem.id === msg.clientId) {
        // Group choices and their allowed flags live in the item permissions, so a
        // membership change has to reload the details instead of only re-rendering.
        setWorkspaceItem({ kind: "member", id: workspaceItem.id, uid: workspaceItem.uid }, true, true);
      }
      break;
    }
    case "privilegeKeyPrompt":
      showPrivilegeKeyPromptOnce();
      break;
    case "privilegeKeyResult":
      settleWorkspaceRequest(msg);
      break;
    case "itemDetails":
    case "memberMessageResult":
    case "itemActionResult":
    case "clientPermissionsResult":
    case "clientPermissionEditResult":
    case "channelPermissionsResult":
    case "channelPermissionEditResult":
    case "serverSnapshotResult":
    case "setNicknameResult":
    case "serverIconsResult":
    case "prepareServerIconResult":
    case "serverIconManagementResult":
    case "serverBansResult":
    case "serverClientListResult":
    case "serverTempPasswordsResult":
    case "privilegeKeysResult":
    case "serverWelcomeResult":
    case "serverSettingsResult":
    case "setAwayResult":
    case "serverPermissionsResult":
    case "serverPermissionEditResult":
    case "serverPermissionGroupsResult":
    case "serverPermissionGroupActionResult":
    case "serverPermissionMembersResult":
    case "serverMenuCapabilitiesResult":
    case "assignServerIconResult":
    case "deleteServerIconResult":
    case "serverConnectionInfoResult":
    case "connectionInfoResult":
    case "readChannelFilesResult":
    case "prepareChannelDownloadResult":
    case "prepareChannelUploadResult":
    case "prepareClientAvatarUploadResult":
    case "deleteClientAvatarResult":
    case "setChannelTransferLimitsResult":
    case "createChannelFolderResult":
    case "moveChannelFileResult":
    case "deleteChannelFileResult":
    case "setWhisperTargetsResult":
    case "setWhisperReceiveModeResult":
    case "whisperGroupsResult":
    case "whisperListsResult":
    case "treeDropResult":
      settleWorkspaceRequest(msg);
      break;
    case "serverSnapshotProgress":
      workspaceRequests.get(msg.requestId)?.onProgress?.(msg.value);
      break;
    case "treeDropProgress":
      workspaceRequests.get(msg.requestId)?.onProgress?.(msg);
      break;
    case "whisperListsChanged":
      whisperSync.changed(msg.snapshot);
      break;
    case "channelDownloadTransfer":
      channelDownloads.get(msg.requestId)?.(msg);
      break;
    case "channelUploadTransfer":
      channelUploads.get(msg.requestId)?.(msg);
      break;
    case "serverInfo":
      state.serverInfo = msg.info;
      syncPrioritySpeakerAudio();
      // TS6 gates the channel toolbar on STREAM_P2P. Viewing and publishing
      // also require a stream transport, independent of local codec support.
      el.startStreamButton.hidden = !state.connected ||
        !msg.info?.capabilityExtensions?.split(/[,\s]+/).includes("STREAM_P2P");
      chatHistoryConnectionServerUid = msg.info?.uid || "";
      chatHistoryServerIdentityState.confirmServerUid(chatHistoryConnectionServerUid);
      if (msg.info?.uid) whisperServerUid = msg.info.uid;
      syncChatHistoryScope();
      if (state.connected && msg.whisperScope && msg.whisperScope !== whisperListScope) {
        whisperListScope = msg.whisperScope;
        void whisperSync.connect(whisperListScope, state.uid, msg.whisperListsSync === true);
      }
      if (state.connected && msg.info?.name) saveLastConnection({ serverName: msg.info.name });
      renderServerInfo();
      showWelcomeEvent();
      break;
    case "serverEdited": {
      const invoker = serverEventPart("client", serverEventInvoker(msg.invoker)) ?? serverEventServerActor();
      const notificationSubtype = notificationSubtypeForServerEdit({ invoker: msg.invoker });
      if (notificationSubtype !== null) {
        playNotification(NOTIFICATION_EVENT_TYPES.serverEdited, notificationSubtype);
      }
      recordServerEvent(SERVER_EVENT.ServerEdited, {
        templateKey: "serverEdited",
        parts: serverEventTemplateParts("serverEdited", { invoker }),
        invoker: serverEventClient(msg.invoker),
      });
      break;
    }
    case "clientEnter": {
      audioClientStateSync.observeInitialState?.(msg.client, state.clid, state.uid);
      const index = state.clients.findIndex((client) => client.id === msg.client.id);
      const previous = index >= 0 ? state.clients[index] : null;
      const identityReplaced = index >= 0 && !clientIdentityMatches(previous, msg.client);
      const entryKey = `${msg.client.id}:${msg.client.uid || ""}`;
      const newlyEntered = !state.seenClientEntries.has(entryKey);
      const selfEntry = msg.client.isSelf === true || msg.client.id === state.clid;
      state.seenClientEntries.add(entryKey);
      let updated = msg.client;
      if (index >= 0) {
        if (identityReplaced) discardReplacedClientIdentity(previous, msg.client);
        updated = mergeClientSnapshot(previous, msg.client);
        state.clients[index] = updated;
      } else {
        state.clients.push(updated);
      }
      if (identityReplaced) reconcileWhisperActiveTargets();
      if (
        workspaceItem?.kind === "member" &&
        workspaceDepartedMember?.uid &&
        msg.client.uid === workspaceDepartedMember.uid
      ) {
        workspaceItem = { ...workspaceItem, id: msg.client.id, uid: msg.client.uid };
        workspaceDepartedMember = null;
        renderWorkspaceItem();
      }
      if (newlyEntered && !selfEntry) {
        recordServerEvent(SERVER_EVENT.ClientConnected, {
          templateKey: "connected",
          parts: serverEventTemplateParts("connected", {
            invoker: serverEventPart("client", msg.client),
            channel: serverEventPart("channel", serverEventChannel(msg.client.cid)) ?? { text: msg.client.cid },
          }),
          victim: serverEventClient(msg.client),
          invoker: serverEventClient(msg.client),
          channel: serverEventChannel(msg.client.cid),
        });
      }
      if (index < 0 && !selfEntry && msg.client.type === 0 && msg.client.cid === state.cid) {
        addChatLine({ system: t("message.member_joined", { nickname: msg.client.nickname }), moderation: true, cid: state.cid });
        playNotification(
          NOTIFICATION_EVENT_TYPES.clientMove,
          NOTIFICATION_EVENT_SUBTYPES.connectedToCurrentChannel,
        );
      }
      if (selfEntry && state.connected) applyVoiceChannel(msg.client.cid);
      if (selfEntry) {
        reconcileSelfAvatar(msg.client);
        notifyClientAvatarState();
      }
      const stableIdentity = previous &&
        previous.cid === updated.cid &&
        previous.type === updated.type &&
        previous.uid === updated.uid;
      const treeUpdated = stableIdentity
        ? refreshWorkspaceMemberNodes([updated]) > 0
        : !previous && insertOrRefreshWorkspaceMemberTree(updated);
      renderClients();
      renderChannels({ rebuildTree: !treeUpdated });
      if (selfEntry) syncTalkPowerPrompts();
      break;
    }
    case "clientLeave": {
      const departed = msg.client || state.clients.find(client => client.id === msg.id);
      const retainedDepartedDetail = captureDepartedWorkspaceMember(departed);
      if (departed) {
        const victim = serverEventPart("client", departed);
        const responder = serverEventInvoker(
          globalThis.TeamSpeakServerEventModel?.selectEventInvoker?.(msg.invoker, departed) ??
          msg.invoker ?? departed,
        );
        const invoker = serverEventPart("client", responder) ?? serverEventServerActor();
        const reason = String(msg.reasonMsg || "");
        const channel = msg.channel || serverEventChannel(msg.targetID ?? departed.cid);
        const classification =
          globalThis.TeamSpeakServerEventModel?.classifyClientLeave?.({
            reasonID: msg.reasonID,
            reason,
          }) ?? {
            event: SERVER_EVENT.ClientDisconnected,
            template: reason ? "disconnectedReason" : "disconnected",
          };
        recordServerEvent(classification.event, {
          templateKey: classification.template,
          parts: serverEventTemplateParts(classification.template, {
            victim,
            invoker,
            channel: serverEventPart("channel", channel) ?? { text: msg.targetID ?? departed.cid },
            reason: { text: reason },
          }),
          victim: serverEventClient(departed),
          channel,
          invoker: serverEventClient(responder),
          metadata: {
            reasonID: msg.reasonID,
            reasonMsg: reason,
            targetID: msg.targetID,
            duration: msg.duration,
          },
        });
      }
      if (departed && !departed.isSelf && departed.type === 0 && departed.cid === state.cid) {
        addChatLine({ system: t("message.member_left", { nickname: departed.nickname }), moderation: true, cid: state.cid });
        const notificationSubtype = notificationSubtypeForClientLeave({
          departed,
          reasonID: msg.reasonID,
        });
        if (notificationSubtype !== null) {
          playNotification(NOTIFICATION_EVENT_TYPES.clientMove, notificationSubtype);
        }
      }
      state.clients = state.clients.filter((client) => client.id !== msg.id);
      reconcileWhisperActiveTargets();
      state.seenClientEntries.delete(`${msg.id}:${departed?.uid || ""}`);
      treeSelection.remove("m:" + msg.id);
      clearTalkingFor(msg.id);
      removeClientVoiceDecoders(msg.id);
      audio.removeStream(msg.id);
      const treeUpdated = removeWorkspaceMemberTreeRow(msg.id);
      if (treeUpdated && departed) reorderWorkspaceMemberTree(new Set([departed.cid]));
      renderClients();
      renderChannels({ rebuildTree: !treeUpdated });
      if (retainedDepartedDetail) renderWorkspaceItem();
      if (departed?.isSelf) resetTalkPowerPrompts();
      break;
    }
    case "clientMoved": {
      const index = state.clients.findIndex(entry => entry.id === msg.id);
      const cached = state.clients[index];
      // A delayed move must not relocate a new occupant of a reused client ID.
      if (cached?.uid && !clientIdentityMatches(cached, msg.client)) break;
      const previousChannel = msg.oldCid ?? cached?.cid;
      const client = msg.client ? mergeClientFields(cached, msg.client) : cached;
      const selfMoved = client?.isSelf || msg.id === state.clid;
      if (previousChannel !== msg.cid) clearTalkingFor(msg.id);
      const targetHasRecording = state.clients.some(entry =>
        entry.id !== msg.id &&
        String(entry.cid) === String(msg.cid) &&
        entry.isRecording === true);
      const invokerId = Number(msg.invokerID);
      const hasExplicitInvoker =
        (Number.isFinite(invokerId) && invokerId > 0) ||
        Boolean(msg.invokerName) ||
        Boolean(msg.invokerUID);
      const explicitInvoker = hasExplicitInvoker
        ? serverEventInvoker({
          id: msg.invokerID,
          nickname: msg.invokerName,
          uid: msg.invokerUID,
        })
        : null;
      const selfInitiatedMove =
        selfMoved &&
        explicitInvoker === null &&
        previousChannel != null &&
        previousChannel !== "" &&
        previousChannel !== "0" &&
        msg.cid != null &&
        msg.cid !== "" &&
        msg.cid !== "0" &&
        previousChannel !== msg.cid;
      const moveNotificationSubtype = client
        ? notificationSubtypeForClientMove({
          isSelf: selfMoved,
          reasonID: msg.reasonID,
          oldChannelId: previousChannel,
          newChannelId: msg.cid,
          targetHasRecording,
        })
        : null;
      const pendingMoveSourceCid =
        selfMoved &&
        pendingSelfMoveOrigin &&
        String(pendingSelfMoveOrigin.targetCid) === String(msg.cid)
          ? pendingSelfMoveOrigin.sourceCid
          : null;
      const notificationAlreadyHandled =
        selfMoved &&
        pendingMoveSourceCid !== null &&
        pendingSelfMoveOrigin?.notificationHandled === true;
      const currentChannelId = pendingMoveSourceCid ?? state.cid;
      const requested = pendingJoinCid === msg.cid;
      const moveStages = [];
      const markMoveStage = label => moveStages.push({ label, at: performance.now() });
      if (client) client.cid = msg.cid;
      if (msg.client) {
        if (index >= 0) state.clients[index] = client;
        else state.clients.push(client);
      }
      if (client && previousChannel !== msg.cid && workspaceMemberMatchesItem(workspaceItem, client)) {
        renderWorkspaceItem();
      }
      markMoveStage("membership");
      if (client && previousChannel !== msg.cid) {
        const event = memberMovedChatMessageKey({
          isSelf: client.isSelf === true || msg.id === state.clid,
          clientType: client.type,
          oldChannelId: previousChannel,
          newChannelId: msg.cid,
          currentChannelId,
        });
        if (event) {
          addChatLine({
            system: t(event, { nickname: client.nickname }),
            moderation: true,
            cid: currentChannelId,
          }, chatKeyForChannel(currentChannelId));
        }
      }
      markMoveStage("chat");
      if (selfMoved) {
        applyVoiceChannel(msg.cid);
      }
      markMoveStage("voice");
      const enteredPendingTempChannel =
        selfMoved &&
        state.pendingScrollToTempChannel !== "" &&
        state.pendingScrollToTempChannel === String(msg.cid);
      if (enteredPendingTempChannel) {
        state.pendingScrollToTempChannel = "";
      }
      if (client && previousChannel !== msg.cid) {
        const victim = serverEventPart("client", client);
        const oldChannel = msg.oldChannel || serverEventChannel(previousChannel);
        const newChannel = msg.channel || serverEventChannel(msg.cid);
        const invokerInfo = explicitInvoker ?? serverEventInvoker(client);
        const invoker = serverEventPart("client", invokerInfo);
        const reason = String(msg.reasonMsg || msg.reason || "");
        const classification = globalThis.TeamSpeakServerEventModel?.classifyClientMove?.({
          isOwnClient: client.isSelf === true || msg.id === state.clid,
          type: msg.reasonID,
          hasInvoker: explicitInvoker !== null,
          hasOldChannel: previousChannel != null && previousChannel !== "" && previousChannel !== "0",
          hasNewChannel: msg.cid != null && msg.cid !== "" && msg.cid !== "0",
          pendingScrollToTempChannel: enteredPendingTempChannel,
          reason,
        });
        if (classification) {
          recordServerEvent(classification.event, {
            templateKey: classification.template,
            parts: serverEventTemplateParts(classification.template, {
              victim,
              invoker: invoker ?? serverEventServerActor(),
              oldChannel: serverEventPart("channel", oldChannel) ?? { text: previousChannel || "" },
              channel: serverEventPart("channel", newChannel) ?? { text: msg.cid },
              reason: { text: reason },
            }),
            victim: serverEventClient(client),
            oldChannel,
            channel: newChannel,
            invoker: serverEventClient(invokerInfo),
            metadata: { reasonID: msg.reasonID, reasonMsg: reason },
          });
        }
      }
      markMoveStage("server-event");
      let notificationPlayed = false;
      if (
        !requested &&
        !notificationAlreadyHandled &&
        previousChannel !== msg.cid &&
        moveNotificationSubtype !== null
      ) {
        notificationPlayed = playNotification(
          NOTIFICATION_EVENT_TYPES.clientMove,
          moveNotificationSubtype,
        );
      }
      markMoveStage("notification");
      const treeUpdated = client
        ? moveWorkspaceMemberTreeRow(client, previousChannel)
        : false;
      renderClients();
      renderChannels({ rebuildTree: !treeUpdated });
      if (client && previousChannel !== msg.cid &&
          workspaceMemberMatchesItem(workspaceItem, client)) {
        renderWorkspaceItem();
      }
      markMoveStage("render");
      const shouldFocusSelf =
        enteredPendingTempChannel ||
        (
          selfMoved &&
          (
            Number(msg.reasonID) === 1 ||
            Number(msg.reasonID) === 4
          ) &&
          msg.cid != null &&
          String(msg.cid) !== "0"
        );
      if (shouldFocusSelf) {
        scheduleSelfFocusAfterTreeRender(msg.cid);
      }
      const followDetails = selfInitiatedMove && el.mainScreen.dataset.detailsOpen === "true";
      if (followDetails) {
        showChannelDetails(msg.cid);
      }
      markMoveStage("details");
      window.dispatchEvent(new CustomEvent("tsweb:client-move-diagnostic", {
        detail: {
          clientId: msg.id,
          previousChannel,
          channelId: msg.cid,
          chatChannelId: currentChannelId,
          chatKey: chatKeyForChannel(currentChannelId),
          notificationSubtype: moveNotificationSubtype,
          notificationPlayed,
          notificationSuppressedByJoined: notificationAlreadyHandled,
          followDetails,
          invokerID: msg.invokerID,
          reasonID: msg.reasonID,
          stages: moveStages,
        },
      }));
      if (pendingMoveSourceCid !== null) clearPendingSelfMoveOrigin();
      break;
    }
    case "clientTalking": {
      const target = talkStatusTarget(msg);
      if (!target) break;
      if (
        msg.status === 1 &&
        (target.isSelf === true || String(target.id) === String(state.clid)) &&
        selfNeedsTalkPower()
      ) {
        setTalking(target.id, false);
        break;
      }
      // TS3 consumes a sequence number for the end marker. The gateway sends
      // a talk status change for it, so the next press starts a new sequence.
      const wasWhispering = state.whispering.has(target.id);
      const modeChanged = wasWhispering !== (msg.isReceivedWhisper === true);
      if (state.talking.has(target.id) && (msg.status !== 1 || modeChanged)) {
        const [voice, whisper] = voiceDecoderStreamIds(target.id);
        voiceCodec.finishSpeech(wasWhispering ? whisper : voice);
      }
      state.talkStatusAuthoritative.add(target.id);
      setTalking(
        target.id,
        msg.status === 1,
        false,
        msg.status === 1 && msg.isReceivedWhisper === true,
      );
      break;
    }
    case "textMessage":
      if (msg.msg?.targetMode === 3) {
        recordServerEvent(SERVER_EVENT.ServerMessage, {
          templateKey: "serverMessage",
          parts: serverEventTemplateParts("serverMessage", {
            invoker: serverEventPart("client", serverEventInvoker({
              id: msg.msg.invokerID,
              nickname: msg.msg.invokerName,
              uid: msg.msg.invokerUID,
            })) ?? serverEventServerActor(),
            plainMessage: { text: msg.msg.message || "" },
          }),
          invoker: serverEventClient({
            id: msg.msg.invokerID,
            nickname: msg.msg.invokerName,
            uid: msg.msg.invokerUID,
          }),
          text: msg.msg.message || "",
          plainMessage: msg.msg.message || "",
          metadata: { channelId: state.cid },
        });
      }
      recordChatTextMessage(msg.msg);
      playTextMessageNotification(msg.msg);
      break;
    case "poked":
      addChatLine({ system: t("channel.chat.events.client.poke.received", { invoker: msg.invokerName, message: msg.message }) });
      showPokeNotification(msg);
      playPokeNotification();
      break;
    // Optional bridge events. The current TS3 SDK adapter does not emit these
    // frames, so playback remains silent until a real platform event supplies:
    // whisperError { code, error?, targetCount? }, streamEvent { event },
    // callEvent { event }. Local-recording cues are owned by the recording
    // workspace state transition, matching RecordingManager.applyRecordingState().
    case "whisperReceived":
      if (!voiceMenus?.receive(msg)) break;
      playNotification(
        NOTIFICATION_EVENT_TYPES.whisper,
        NOTIFICATION_EVENT_SUBTYPES.whisperReceived,
      );
      break;
    case "whisperError": {
      if (
        !state.connected ||
        !Number.isSafeInteger(msg.generation) ||
        msg.generation !== state.generation
      ) {
        break;
      }
      if (msg.code === "packetTooLarge" || msg.code === "packet-too-large") {
        clearWhisperRoute();
      }
      const subtype = notificationSubtypeForWhisperFailure({
        targetCount: Number.isFinite(msg.targetCount) ? msg.targetCount : 1,
        error: msg.error,
        code: msg.code,
      });
      if (subtype !== null) playNotification(NOTIFICATION_EVENT_TYPES.whisperError, subtype);
      if (typeof msg.error === "string" && msg.error) {
        showChannelSwitchStatus(msg.error, true);
      }
      break;
    }
    case "streamEvent":
      if (msg.event === "started") {
        playNotification(NOTIFICATION_EVENT_TYPES.stream, NOTIFICATION_EVENT_SUBTYPES.streamStarted);
      } else if (msg.event === "stopped") {
        playNotification(NOTIFICATION_EVENT_TYPES.stream, NOTIFICATION_EVENT_SUBTYPES.streamStopped);
      }
      break;
    case "callEvent":
      if (msg.event === "incoming") {
        playNotification(NOTIFICATION_EVENT_TYPES.call, NOTIFICATION_EVENT_SUBTYPES.callIncoming);
      } else if (msg.event === "outgoing") {
        playNotification(NOTIFICATION_EVENT_TYPES.call, NOTIFICATION_EVENT_SUBTYPES.callOutgoing);
      }
      break;
    case "localRecordingEvent":
      // Recording state transitions are the sole cue authority in recording-workspace.
      break;
    case "joined":
      if (!matchesChannelJoin(msg)) break;
      clearRemovedChannels();
      applyVoiceChannel(msg.cid);
      renderClients();
      renderChannels();
      break;
    default:
      break;
  }
}

function decodeIncomingVoicePacket(streamId, packet, sequence, playbackClid = streamId) {
  if (!state.connected) return;
  // A worker restart can take seconds. Never replay packets from that gap.
  if (voiceCodec.ready) voiceCodec.decode(streamId, packet, sequence, playbackClid);
  setTalking(playbackClid, true, true);
}

function removeClientVoiceDecoders(clientId) {
  for (const streamId of voiceDecoderStreamIds(clientId)) {
    voiceCodec.removeDecoder(streamId);
  }
}

function handleBinary(data) {
  const bytes = new Uint8Array(data);
  if (bytes[0] === 0x04 && bytes.length > 4) {
    const clid = (bytes[1] << 8) | bytes[2];
    decodeIncomingVoicePacket(clid, bytes.slice(4), undefined, clid);
  } else if (bytes[0] === 0x08 && bytes.length > 9) {
    const frame = decodeSpeakerVoiceFrame(bytes);
    if (!frame) return;
    const streamId = voiceDecodeStreamId(frame.clid, frame.stream);
    decodeIncomingVoicePacket(streamId, frame.opus, frame.sequence, frame.clid);
  } else if (bytes[0] === 0x09 && bytes.length === 9) {
    const frame = decodeSpeakerVoiceEndFrame(bytes);
    if (!frame || !state.connected) return;
    const streamId = voiceDecodeStreamId(frame.clid, frame.stream);
    voiceCodec.finishSpeech(streamId, frame.endSequence);
  }
}

function send(msg) {
  if (!isWebSocketOpen(state.ws)) return false;
  try {
    state.ws.send(JSON.stringify(msg));
    return true;
  } catch {
    return false;
  }
}

function sendOpusFrame(packet, revision, codec) {
  if (!captureOwned) return;
  if (!state.connected || pendingJoinCid !== null || !isWebSocketOpen(state.ws)) return;
  if (selfNeedsTalkPower()) return;
  if (revision !== micEncodingRevision || micMode === "muted" || ((whisperRoute || whisperHotkey) && !whisperReady)) return;
  if (codec !== 4 && codec !== 5) return;
  const route = whisperRoute >>> 0;
  const out = encodeMicVoiceFrame(packet, codec, route);
  state.ws.send(out);
  voiceTransmission.noteFrameSent({ revision, codec, route });
  // TS3 does not always echo a talk status event for the local speaker.
  if (state.clid) setTalking(state.clid, true, true, Boolean(whisperRoute));
}

function getWhisperReceiveMode() {
  return { receiveMode: whisperReceiveMode };
}

function persistWhisperReceiveMode(mode) {
  return writeWhisperReceiveMode(
    whisperReceiveModeStorage,
    mode,
    WHISPER_RECEIVE_STORAGE_KEY,
  );
}

async function setWhisperReceiveMode(value) {
  const mode = normalizeWhisperReceiveMode(
    value,
    WHISPER_RECEIVE_MODE.DenyAll,
  );
  const previousMode = whisperReceiveMode;
  const revision = ++whisperReceiveModeRevision;
  whisperReceiveMode = mode;
  const persisted = persistWhisperReceiveMode(mode);
  if (!persisted.persisted && persisted.error) {
    showChannelSwitchStatus(
      translationLanguage(language) === "zh"
        ? "密语接收模式仅应用于当前会话，浏览器未能保存该设置。"
        : "The whisper receive mode applies to this session, but the browser could not save it.",
      true,
    );
  }
  settings?.sync();
  if (!state.connected) return mode;

  const result = await workspaceRequest(
    "setWhisperReceiveMode",
    undefined,
    { mode },
  );
  if (result.error) {
    if (revision === whisperReceiveModeRevision) {
      whisperReceiveMode = previousMode;
      persistWhisperReceiveMode(previousMode);
      settings?.sync();
    }
    showChannelSwitchStatus(result.error, true);
    return previousMode;
  }
  return normalizeWhisperReceiveMode(result.mode, mode);
}

function selectedWhisperTargets() {
  const clientUids = [];
  const channelIds = [];
  for (const key of treeSelection.selectedKeys()) {
    const id = key.slice(2);
    if (key.startsWith("m:")) {
      const member = state.clients.find(item => item.id === Number(id) && item.type === 0);
      if (member?.uid && !member.isSelf && member.id !== state.clid) clientUids.push(member.uid);
    } else if (key.startsWith("c:") && state.clients.some(item =>
      item.type === 0 && item.cid === id && !item.isSelf && item.id !== state.clid)) {
      channelIds.push(id);
    }
  }
  return { clientUids, channelIds };
}

function refreshQuickWhisper() {
  if (whisperHotkey?.actionId !== "quickWhisper") return;
  const targets = selectedWhisperTargets();
  const signature = JSON.stringify(targets);
  if (signature === whisperHotkey.selection) return;
  const initial = !whisperHotkey.selection;
  whisperHotkey.selection = signature;
  if (whisperRoute) clearWhisperRoute();
  if (initial || targets.clientUids.length || targets.channelIds.length) {
    void beginWhisper(targets, whisperHotkey);
  }
}

function handleWhisperHotkey({ actionId, phase, combo, targetUuid }) {
  const key = actionId + ":" + combo;
  if (phase === "up") {
    if (!heldWhispers.delete(key) || whisperHotkey?.key !== key) return;
    const next = heldWhispers.values().next().value;
    if (!next) {
      endWhisper();
      return;
    }
    // Keep ordinary voice closed while the next private route is negotiated.
    whisperHotkey = next;
    clearWhisperRoute();
    activateWhisperHotkey(next);
    return;
  }
  if (!state.connected || !workspaceActive() || !captureOwned || pendingJoinCid !== null ||
      (whisperRoute && !whisperHotkey)) return;
  if (actionId === "whisperList" && !targetUuid) {
    if (!whisperHotkey) whisperUi.toggle(whisperAnchor);
    return;
  }
  if (phase !== "down" || heldWhispers.has(key)) return;
  if (selfNeedsTalkPower()) return;
  if (!audio.micAvailable) return;
  const hold = { key, actionId, targetUuid };
  heldWhispers.set(key, hold);
  if (whisperHotkey) return;
  // Keep ordinary voice gated even while a held key has no valid recipient.
  whisperHotkey = hold;
  applyMicMode();
  activateWhisperHotkey(hold);
}

function activateWhisperHotkey({ actionId, targetUuid }) {
  if (actionId === "quickWhisper") {
    refreshQuickWhisper();
    return;
  }
  if (actionId === "replyWhisperer") {
    const last = voiceMenus?.lastWhisperer();
    if (last) void beginWhisper({ clientUids: [last.uid], channelIds: [] }, whisperHotkey);
    return;
  }
  const targets = whisperUi.resolveHoldTargets(targetUuid);
  if (targets) void beginWhisper(targets, whisperHotkey);
  else playNotification(NOTIFICATION_EVENT_TYPES.whisperError, NOTIFICATION_EVENT_SUBTYPES.whisperInvalidList);
}

async function beginWhisper({ clientUids, channelIds, group, listId }, owner = null) {
  if (owner !== whisperHotkey) return false;
  if (!captureOwned || !voiceCodecSessionReady) return false;
  if (selfNeedsTalkPower()) return false;
  if (!state.connected || pendingJoinCid !== null || !audio.micAvailable || whisperRoute) return false;
  const targetCount = (clientUids?.length || 0) + (channelIds?.length || 0) + (group ? 1 : 0);
  const failureSubtype = notificationSubtypeForWhisperFailure({ targetCount });
  if (failureSubtype !== null) {
    playNotification(NOTIFICATION_EVENT_TYPES.whisperError, failureSubtype);
    return false;
  }
  const route = whisperRevision = whisperRevision % 0xffffffff + 1;
  endVoiceTransmission();
  whisperRoute = route;
  whisperReady = false;
  micEncodingRevision++;
  audio.resetMicCapture();
  applyMicMode();
  const reply = await workspaceRequest("setWhisperTargets", undefined, { route, clientUids, channelIds, group });
  if (whisperRoute !== route) return false;
  if (reply.error) {
    clearWhisperRoute();
    showChannelSwitchStatus(reply.error, true);
    const replySubtype = notificationSubtypeForWhisperFailure({
      targetCount,
      error: reply.error,
      code: reply.code,
    });
    if (replySubtype !== null) playNotification(NOTIFICATION_EVENT_TYPES.whisperError, replySubtype);
    return false;
  }
  whisperReady = true;
  whisperActiveState.list = whisperLists
    .getLists()
    .find(list => list.id === listId) || null;
  whisperActiveState.direct = listId ? null : { clientUids, channelIds };
  applyWhisperPreview();
  audio.resetMicCapture();
  applyMicMode();
  return true;
}

function endWhisper() {
  heldWhispers.clear();
  if (!whisperHotkey && !whisperRoute) return;
  if (pttReleaseTimer !== null) resetPtt();
  whisperHotkey = null;
  clearWhisperRoute();
}

function clearWhisperRoute() {
  const wasActive = Boolean(whisperRoute);
  endVoiceTransmission();
  whisperRoute = 0;
  whisperReady = false;
  whisperActiveState.list = null;
  whisperActiveState.direct = null;
  cancelActiveWhisperHold();
  applyWhisperPreview();
  micEncodingRevision++;
  audio.resetMicCapture();
  if (state.connected && wasActive) send({ type: "setWhisperTargets", requestId: ++workspaceMessageId, route: 0, clientUids: [], channelIds: [] });
  applyMicMode();
}

// ---- Audio -------------------------------------------------------------------

let audioInitPromise = null;
let microphoneReady = null;
const AUDIO_OUTPUT_INIT_TIMEOUT_MS = 8_000;
const AUDIO_INPUT_INIT_TIMEOUT_MS = 10_000;

function settleInitialization(promise, timeoutMs) {
  return new Promise(resolve => {
    let settled = false;
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      finish({ status: "timedOut", value: false });
    }, timeoutMs);
    Promise.resolve(promise).then(
      value => finish({ status: value === false ? "failed" : "ready", value }),
      error => finish({ status: "failed", value: false, error }),
    );
  });
}

function initAudio() {
  if (!audioInitPromise) audioInitPromise = initializeAudio();
  return audioInitPromise;
}

async function initializeAudio() {
  const sessionAudio = audio;
  const connectionGeneration = audioClientStateGeneration;
  const isCurrent = () => (
    state.connected &&
    audio === sessionAudio &&
    connectionGeneration === audioClientStateGeneration
  );
  const outputPromise = settleInitialization(
    sessionAudio.initOutput(),
    AUDIO_OUTPUT_INIT_TIMEOUT_MS,
  ).then(output => {
    if (!isCurrent()) return output;
    audioClientStateReady = true;
    // Give a fast microphone permission grant a chance to join the initial snapshot.
    setTimeout(() => {
      if (isCurrent()) syncAudioClientState();
    }, 150);
    return output;
  });
  const capturePromise = settleInitialization(
    sessionAudio.initCapture({ timeoutMs: AUDIO_INPUT_INIT_TIMEOUT_MS }),
    AUDIO_INPUT_INIT_TIMEOUT_MS + 1_000,
  );
  // Share the bounded prewarm, including when joining before it finishes.
  lastCodecRestart = -Infinity;
  const prewarm = voiceCodecReady;
  const startup = prewarm.then(ready => {
    if (ready || !isCurrent()) return ready;
    return startVoiceCodec();
  }).then(ready => {
    // Output can already be used while the microphone permission prompt is open.
    if (isCurrent() && voiceCodecReady === startup) {
      voiceCodecSessionReady = ready && voiceCodec.ready;
      if (audioClientStateReady) deferHardwareSync();
      renderMicMode();
    }
    return ready;
  });
  voiceCodecReady = startup;
  const [output, capture] = await Promise.all([
    outputPromise,
    capturePromise,
    voiceCodecReady,
  ]);
  if (!isCurrent()) return;

  // A failed or timed-out permission request must not start another unbounded
  // prompt during startup. Device changes and explicit selections can retry.
  await reconcileAudioDevices({ retryCapture: capture.status === "ready" });
  if (!isCurrent()) return;
  if (!voiceCodecSessionReady) {
    microphoneReady = false;
    audio.micEnabled = false;
    renderMicMode();
    addChatLine({ system: t("message.voice_unavailable") });
  } else if (!captureOwned) {
    microphoneReady = false;
    applyMicMode();
  } else if (audio.micAvailable) {
    microphoneReady = true;
    audio.setOnMicFrame((frame) => voiceCodec.encode(
      frame,
      micEncodingRevision,
      currentVoiceEncoderProfile(),
    ));
    applyMicMode();
  } else {
    microphoneReady = false;
    addChatLine({
      system: t("message.mic_unavailable", {
        message: capture.status === "timedOut" || audio.micError?.name === "TimeoutError"
          ? (translationLanguage(language) === "zh" ? "麦克风初始化超时。" : "Microphone initialization timed out.")
          : audio.micError?.message ?? t("message.permission_denied"),
      }),
    });
    applyMicMode();
  }
  if (output.status === "timedOut") {
    addChatLine({
      system: translationLanguage(language) === "zh"
        ? "音频输出初始化超时，可在声音设置中重新选择输出设备。"
        : "Audio output initialization timed out. Reselect the output device in audio settings.",
    });
  }
  refreshAudioReadiness();
}

function sessionAudioAvailability() {
  const availability = audio.getClientStateAvailability();
  return {
    inputHardware: captureOwned && voiceCodecSessionReady && availability.inputHardware,
    outputHardware: voiceCodecSessionReady && availability.outputHardware,
  };
}

function audioClientStateSnapshot() {
  const availability = sessionAudioAvailability();
  return {
    client_input_muted: micMode === "muted" || pushMuteHeld,
    client_output_muted: outputMuted,
    client_is_recording: state.recordingStatus?.isRecording === true,
    client_input_hardware: availability.inputHardware,
    client_output_hardware: availability.outputHardware,
  };
}

function detailsStatusOverrides(client) {
  const overrides = {
    isMuted: clientAudioPreferences(client).muted,
  };
  if (client?.isSelf || (client?.id !== undefined && String(client.id) === String(state.clid))) {
    const snapshot = audioClientStateSnapshot();
    overrides.inputMuted = snapshot.client_input_muted;
    overrides.outputMuted = snapshot.client_output_muted;
    overrides.inputHardware = snapshot.client_input_hardware;
    overrides.outputHardware = snapshot.client_output_hardware;
  }
  return overrides;
}

function refreshAudioReadiness() {
  if (!state.connected) {
    microphoneReady = null;
    renderMicMode();
    return;
  }
  const availability = audio.getClientStateAvailability();
  microphoneReady = Boolean(captureOwned && voiceCodecSessionReady && availability.inputHardware);
  if (microphoneReady) {
    audio.setOnMicFrame((frame) => voiceCodec.encode(
      frame,
      micEncodingRevision,
      currentVoiceEncoderProfile(),
    ));
  } else if (!captureOwned || !voiceCodecSessionReady) {
    endWhisper();
    cancelMicPress({ keepPushMute: captureOwned });
  }
  applyMicMode();
}
void applyAudioProcessing();

// ---- Voice controls ----------------------------------------------------------

const workspacePreferences = {
  clientsBeforeChannels: SETTINGS_DEFAULTS[SETTING_KEYS.clientsBeforeChannels],
  showUserBadges: SETTINGS_DEFAULTS[SETTING_KEYS.showUserBadges],
  showCountryFlags: SETTINGS_DEFAULTS[SETTING_KEYS.showCountryFlags],
  highlightContacts: SETTINGS_DEFAULTS[SETTING_KEYS.highlightContacts],
  showChannelBanners: SETTINGS_DEFAULTS[SETTING_KEYS.showChannelBanners],
  channelBackground: SETTINGS_DEFAULTS[SETTING_KEYS.channelBackground],
  showCommanderAsLamp: SETTINGS_DEFAULTS[SETTING_KEYS.showCommanderAsLamp],
  layout: "expanded", displaySize: "medium", treeStyle: "detailed", chatStyle: "detailed", pttKey: "Space",
  current_theme: "dark", default_theme_version: 1,
  sidebarIconViewMode: SIDEBAR_ICON_VIEW_MODE.LARGE_WHEN_COLLAPSED,
  ["application.language"]: language,
  ["windowLayout.scale"]: displaySizeToWindowScale("medium"),
  ["appearance.sidebar_icon_view_mode"]: SIDEBAR_ICON_VIEW_MODE.LARGE_WHEN_COLLAPSED,
  chatToolbarVisibility: SETTINGS_DEFAULTS[SETTING_KEYS.chatToolbarVisibility],
  chatRichText: SETTINGS_DEFAULTS[SETTING_KEYS.chatRichText],
  chatMermaidAutoload: SETTINGS_DEFAULTS[SETTING_KEYS.chatMermaidAutoload],
  chatContactAlphabetical: SETTINGS_DEFAULTS[SETTING_KEYS.chatContactAlphabetical],
  chatShowOfflineContacts: SETTINGS_DEFAULTS[SETTING_KEYS.chatShowOfflineContacts],
  chatGroupOfflineContacts: SETTINGS_DEFAULTS[SETTING_KEYS.chatGroupOfflineContacts],
  chatShowSystemMessages: true,
  chatAutoOpenIncoming: SETTINGS_DEFAULTS[SETTING_KEYS.chatAutoOpenIncoming],
  chatAutoAcceptDirect: SETTINGS_DEFAULTS[SETTING_KEYS.chatAutoAcceptDirect],
  chatUseHistory: SETTINGS_DEFAULTS[SETTING_KEYS.chatUseHistory],
  chatAutoDownloadImages: SETTINGS_DEFAULTS[SETTING_KEYS.chatAutoDownloadImages],
  chatUse24Hour: SETTINGS_DEFAULTS[SETTING_KEYS.chatUse24Hour],
  chatShowModeration: SETTINGS_DEFAULTS[SETTING_KEYS.chatShowModeration],
  notifyPoke: SETTINGS_DEFAULTS[SETTING_KEYS.notificationPokeSound],
  notifyChannelSwitch: SETTINGS_DEFAULTS[SETTING_KEYS.notificationChannelSwitchSound],
  notifyEventFeed: SETTINGS_DEFAULTS[SETTING_KEYS.notificationEventFeed],
  [SETTING_KEYS.osAutoStart]: SETTINGS_DEFAULTS[SETTING_KEYS.osAutoStart],
  [SETTING_KEYS.osFlashOnPoke]: SETTINGS_DEFAULTS[SETTING_KEYS.osFlashOnPoke],
  [SETTING_KEYS.osFlashOnMessage]: SETTINGS_DEFAULTS[SETTING_KEYS.osFlashOnMessage],
  [SETTING_KEYS.osMuteOnLock]: SETTINGS_DEFAULTS[SETTING_KEYS.osMuteOnLock],
  [SETTING_KEYS.videoOpenH264]: SETTINGS_DEFAULTS[SETTING_KEYS.videoOpenH264],
  [SETTING_KEYS.videoHardwareAcceleration]: SETTINGS_DEFAULTS[SETTING_KEYS.videoHardwareAcceleration],
  skipTransferHistoryConfirmation: false,
  skipBanDeleteConfirmation: false,
  skipTemporaryPasswordConfirmation: false,
  skipPrivilegeKeyDeleteConfirmation: false,
  privacyShareServer: false,
  privacyTyping: true,
  privacyAllowMalicious: false,
  privacyAnalyticsMode: "limited",
};

function connectionGraphHeightForDisplaySize(displaySize) {
  if (displaySize === "large") return 75;
  if (displaySize === "small") return 40;
  return 50;
}

const liveSettingNames = {
  [SETTING_KEYS.clientsBeforeChannels]: "clientsBeforeChannels",
  [SETTING_KEYS.showUserBadges]: "showUserBadges",
  [SETTING_KEYS.showCountryFlags]: "showCountryFlags",
  [SETTING_KEYS.highlightContacts]: "highlightContacts",
  [SETTING_KEYS.showChannelBanners]: "showChannelBanners",
  [SETTING_KEYS.channelBackground]: "channelBackground",
  [SETTING_KEYS.showCommanderAsLamp]: "showCommanderAsLamp",
  [SETTING_KEYS.chatToolbarVisibility]: "chatToolbarVisibility",
  [SETTING_KEYS.chatRichText]: "chatRichText",
  [SETTING_KEYS.chatMermaidAutoload]: "chatMermaidAutoload",
  [SETTING_KEYS.chatContactAlphabetical]: "chatContactAlphabetical",
  [SETTING_KEYS.chatShowOfflineContacts]: "chatShowOfflineContacts",
  [SETTING_KEYS.chatGroupOfflineContacts]: "chatGroupOfflineContacts",
  [SETTING_KEYS.chatAutoOpenIncoming]: "chatAutoOpenIncoming",
  [SETTING_KEYS.chatAutoAcceptDirect]: "chatAutoAcceptDirect",
  [SETTING_KEYS.chatUseHistory]: "chatUseHistory",
  [SETTING_KEYS.chatAutoDownloadImages]: "chatAutoDownloadImages",
  [SETTING_KEYS.chatUse24Hour]: "chatUse24Hour",
  [SETTING_KEYS.chatShowModeration]: "chatShowModeration",
  [SETTING_KEYS.notificationPokeSound]: "notifyPoke",
  [SETTING_KEYS.notificationChannelSwitchSound]: "notifyChannelSwitch",
  [SETTING_KEYS.notificationEventFeed]: "notifyEventFeed",
  privacyShareServer: "privacyShareServer",
  privacyTyping: "privacyTyping",
  privacyAllowMalicious: "privacyAllowMalicious",
  privacyAnalyticsMode: "privacyAnalyticsMode",
};
try {
  const saved = JSON.parse(localStorage.getItem(WORKSPACE_STORAGE_KEY));
  const savedAppearance = migrateAppearanceSettings(saved || {});
  const storedLanguage =
    saved?.["application.language"] ||
    saved?.language ||
    localStorage.getItem(LANGUAGE_STORAGE_KEY);
  language = normalizeLanguage(storedLanguage || savedAppearance.language);
  workspacePreferences.current_theme = savedAppearance.currentTheme;
  workspacePreferences.default_theme_version = savedAppearance.defaultThemeVersion;
  workspacePreferences.displaySize = savedAppearance.displaySize;
  workspacePreferences["windowLayout.scale"] = savedAppearance.windowScale;
  workspacePreferences.sidebarIconViewMode = savedAppearance.sidebarIconViewMode;
  workspacePreferences["appearance.sidebar_icon_view_mode"] = savedAppearance.sidebarIconViewMode;
  workspacePreferences["application.language"] = language;
  if (saved?.layout === "compact") workspacePreferences.layout = "compact";
  if (saved?.treeStyle === "compact") workspacePreferences.treeStyle = "compact";
  if (saved?.chatStyle === "compact") workspacePreferences.chatStyle = "compact";
  if (["inactive", "dynamic", "always_visible", "always-visible"].includes(saved?.chatToolbarVisibility)) {
    workspacePreferences.chatToolbarVisibility = normalizeToolbarVisibility(saved.chatToolbarVisibility);
  }
  for (const key of ["clientsBeforeChannels", "showUserBadges", "showCountryFlags", "highlightContacts", "showChannelBanners", "channelBackground", "showCommanderAsLamp", "chatRichText", "chatAutoOpenIncoming", "chatAutoAcceptDirect", "chatUseHistory", "chatAutoDownloadImages", "chatUse24Hour", "chatShowModeration", "notifyPoke", "notifyChannelSwitch", "notifyEventFeed", "skipTransferHistoryConfirmation", "skipBanDeleteConfirmation", "skipTemporaryPasswordConfirmation", "skipPrivilegeKeyDeleteConfirmation", "privacyShareServer", "privacyTyping", "privacyAllowMalicious", SETTING_KEYS.osAutoStart, SETTING_KEYS.osFlashOnPoke, SETTING_KEYS.osFlashOnMessage, SETTING_KEYS.osMuteOnLock, SETTING_KEYS.videoOpenH264, SETTING_KEYS.videoHardwareAcceleration]) {
    if (typeof saved?.[key] === "boolean") workspacePreferences[key] = saved[key];
  }
  if (["default", "minimize", "close", "both"].includes(saved?.[SETTING_KEYS.osHideWindow])) {
    workspacePreferences[SETTING_KEYS.osHideWindow] = saved[SETTING_KEYS.osHideWindow];
  }
  if (["limited", "extended"].includes(saved?.privacyAnalyticsMode)) workspacePreferences.privacyAnalyticsMode = saved.privacyAnalyticsMode;
  if (["inactive", "dynamic", "always_visible", "always-visible"].includes(saved?.chatToolbarVisibility)) {
    workspacePreferences.chatToolbarVisibility = normalizeToolbarVisibility(saved.chatToolbarVisibility);
  }
  if (["never", "simple", "only-simple"].includes(saved?.chatMermaidAutoload)) {
    workspacePreferences.chatMermaidAutoload = normalizeMermaidAutoload(saved.chatMermaidAutoload);
  }
  if (["Space", "KeyV", "KeyB"].includes(saved?.pttKey)) workspacePreferences.pttKey = saved.pttKey;
  for (const [key, value] of Object.entries(saved || {})) {
    if (key.startsWith("application.") ||
        key.startsWith("settings.notifications.") ||
        key.startsWith("settings.os.") ||
        key.startsWith("settings.video.")) {
      workspacePreferences[key] = value;
    }
  }
  workspacePreferences.clientsBeforeChannels = savedAppearance.clientsBeforeChannels;
  workspacePreferences.showUserBadges = savedAppearance.showUserBadges;
  workspacePreferences.showCountryFlags = savedAppearance.showCountryFlags;
  workspacePreferences.highlightContacts = savedAppearance.highlightContacts;
  workspacePreferences.showChannelBanners = savedAppearance.showChannelBanners;
  workspacePreferences.channelBackground = savedAppearance.channelBackground;
  workspacePreferences.showCommanderAsLamp = savedAppearance.showCommanderAsLamp;
  workspacePreferences.treeStyle = savedAppearance.treeStyle;
  workspacePreferences.chatStyle = savedAppearance.chatStyle;
  workspacePreferences.chatToolbarVisibility = savedAppearance.chatToolbarVisibility;
  workspacePreferences.chatMermaidAutoload = savedAppearance.chatMermaidAutoload;
  workspacePreferences.chatContactAlphabetical = savedAppearance.chatContactAlphabetical;
  workspacePreferences.chatShowOfflineContacts = savedAppearance.chatShowOfflineContacts;
  workspacePreferences.chatGroupOfflineContacts = savedAppearance.chatGroupOfflineContacts;
  workspacePreferences.chatShowSystemMessages = savedAppearance.chatShowSystemMessages;
  workspacePreferences.userStyleEnabled = savedAppearance.userStyleEnabled;
  workspacePreferences.userStyleId = savedAppearance.userStyleId;
  workspacePreferences.appearance = savedAppearance.appearance;
} catch {}

function applySidebarIconMode(value, persist = true) {
  const mode = normalizeSidebarIconViewMode(value);
  workspacePreferences.sidebarIconViewMode = mode;
  workspacePreferences["appearance.sidebar_icon_view_mode"] = mode;
  workspacePreferences.appearance = updateNativeAppearanceSettings(
    workspacePreferences.appearance,
    { sidebarIconViewMode: mode },
  );
  document.documentElement.dataset.sidebarIconMode = String(mode);
  document.getElementById("main-screen")?.setAttribute("data-sidebar-icon-mode", String(mode));
  if (persist) {
    try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch (_) {}
  }
}

function applyDisplaySizePreference(value, persist = true) {
  const displaySize = ["small", "medium", "large"].includes(value) ? value : "medium";
  workspacePreferences.displaySize = displaySize;
  workspacePreferences["windowLayout.scale"] = displaySizeToWindowScale(displaySize);
  document.documentElement.dataset.displaySize = displaySize;
  if (persist) {
    try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch (_) {}
  }
  fitColumnWidths();
}

function publishUserThemeState(status, detail = {}) {
  window.dispatchEvent(new CustomEvent("tsweb:user-theme-state", {
    detail: {
      status,
      styleId: String(workspacePreferences.userStyleId || ""),
      enabled: workspacePreferences.userStyleEnabled === true,
      ...detail,
    },
  }));
}

const userThemePreferenceRuntime = createUserThemePreferenceRuntime({
  readPreferences: () => workspacePreferences,
  persistPreferences() {
    try {
      localStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify(workspacePreferences),
      );
    } catch {}
  },
  publishState: publishUserThemeState,
});

function applyUserThemePreference() {
  return userThemePreferenceRuntime.apply();
}

function applyWorkspaceAppearanceSnapshot(saved) {
  const savedAppearance = migrateAppearanceSettings(saved || {});
  const storedLanguage =
    saved?.["application.language"] ||
    saved?.language ||
    localStorage.getItem(LANGUAGE_STORAGE_KEY);
  const nextLanguage = normalizeLanguage(storedLanguage || savedAppearance.language);
  workspacePreferences.current_theme = savedAppearance.currentTheme;
  workspacePreferences.currentTheme = savedAppearance.currentTheme;
  workspacePreferences.default_theme_version = savedAppearance.defaultThemeVersion;
  workspacePreferences.displaySize = savedAppearance.displaySize;
  workspacePreferences["windowLayout.scale"] = savedAppearance.windowScale;
  workspacePreferences.sidebarIconViewMode = savedAppearance.sidebarIconViewMode;
  workspacePreferences["appearance.sidebar_icon_view_mode"] = savedAppearance.sidebarIconViewMode;
  workspacePreferences["application.language"] = nextLanguage;
  workspacePreferences.clientsBeforeChannels = savedAppearance.clientsBeforeChannels;
  workspacePreferences.showUserBadges = savedAppearance.showUserBadges;
  workspacePreferences.showCountryFlags = savedAppearance.showCountryFlags;
  workspacePreferences.highlightContacts = savedAppearance.highlightContacts;
  workspacePreferences.showChannelBanners = savedAppearance.showChannelBanners;
  workspacePreferences.channelBackground = savedAppearance.channelBackground;
  workspacePreferences.showCommanderAsLamp = savedAppearance.showCommanderAsLamp;
  workspacePreferences.treeStyle = savedAppearance.treeStyle;
  workspacePreferences.chatStyle = savedAppearance.chatStyle;
  workspacePreferences.chatToolbarVisibility = savedAppearance.chatToolbarVisibility;
  workspacePreferences.chatMermaidAutoload = savedAppearance.chatMermaidAutoload;
  workspacePreferences.chatContactAlphabetical = savedAppearance.chatContactAlphabetical;
  workspacePreferences.chatShowOfflineContacts = savedAppearance.chatShowOfflineContacts;
  workspacePreferences.chatGroupOfflineContacts = savedAppearance.chatGroupOfflineContacts;
  workspacePreferences.chatShowSystemMessages = savedAppearance.chatShowSystemMessages;
  workspacePreferences.userStyleEnabled = savedAppearance.userStyleEnabled;
  workspacePreferences.userStyleId = savedAppearance.userStyleId;
  workspacePreferences.appearance = savedAppearance.appearance;

  applyTheme(savedAppearance.currentTheme, false);
  applyDisplaySizePreference(savedAppearance.displaySize, false);
  applySidebarIconMode(savedAppearance.sidebarIconViewMode, false);
  applyLanguage(nextLanguage, false);
  if (state.connected) renderChannels();
  updateChatPreferences();
  void applyUserThemePreference();
}

window.addEventListener("storage", event => {
  if (event.key !== WORKSPACE_STORAGE_KEY || !event.newValue) return;
  try {
    applyWorkspaceAppearanceSnapshot(JSON.parse(event.newValue));
  } catch (error) {
    console.warn("Unable to apply workspace preferences from another tab:", error);
  }
});

window.addEventListener("storage", event => {
  if (event.key !== IDENTITY_STORE_KEY && event.key !== "tsweb_identity") return;
  identityStore = readIdentityStore(identityStorage);
  const current = activeIdentity(identityStore);
  state.identity = current?.identity;
  state.identityUid = current?.uid || "";
  state.identityQuality = Number.isFinite(Number(current?.quality))
    ? Number(current.quality)
    : null;
  settings?.sync();
});

function setConfirmationSkipped(key, skipped) {
  workspacePreferences[key] = skipped;
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences));
  } catch {}
}
const setTransferHistoryConfirmationSkipped = skipped => setConfirmationSkipped("skipTransferHistoryConfirmation", skipped);

let lastAudibleMicMode = audioProcessingPreferences.pushToTalk ? "ptt" : "open";
let micMode = audioPreferences.micMode === "muted" ? "muted" : lastAudibleMicMode;
let pttHeld = false;
const pttSources = new Set();
let pttReleaseTimer = null;
let pushMuteHeld = false;
let outputMuted = false;
let toolbarMenus;

const NATIVE_TOOLTIP_DELAY_MS = 500;
let nativeTooltipTimer = null;
let nativeTooltipTarget = null;

function ensureNativeToolTooltip() {
  let tooltip = document.getElementById("native-tool-button-tooltip");
  if (tooltip) return tooltip;
  tooltip = document.createElement("div");
  tooltip.id = "native-tool-button-tooltip";
  tooltip.className = "ts-tooltip ts-center";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  document.body.append(tooltip);
  return tooltip;
}

function hideNativeToolTooltip() {
  if (nativeTooltipTimer !== null) clearTimeout(nativeTooltipTimer);
  nativeTooltipTimer = null;
  nativeTooltipTarget = null;
  const tooltip = document.getElementById("native-tool-button-tooltip");
  if (tooltip) tooltip.hidden = true;
}

function showNativeToolTooltip(button) {
  const text = button.dataset.tsvTooltip?.trim();
  if (!text || !button.isConnected) return;
  const tooltip = ensureNativeToolTooltip();
  const rect = button.getBoundingClientRect();
  const below = rect.top < 48;
  tooltip.textContent = text;
  tooltip.style.whiteSpace = "pre-line";
  tooltip.style.left = `${Math.max(8, Math.min(window.innerWidth - 8, rect.left + rect.width / 2))}px`;
  tooltip.style.top = `${below ? rect.bottom + 6 : rect.top - 6}px`;
  tooltip.style.transform = below ? "translate(-50%, 0)" : "translate(-50%, -100%)";
  tooltip.hidden = false;
}

function bindNativeToolTooltip(button, delay = NATIVE_TOOLTIP_DELAY_MS) {
  if (!button || button.dataset.nativeTooltipBound === "true") return;
  button.dataset.nativeTooltipBound = "true";
  const open = () => {
    hideNativeToolTooltip();
    if (!button.dataset.tsvTooltip) return;
    nativeTooltipTarget = button;
    nativeTooltipTimer = setTimeout(() => {
      nativeTooltipTimer = null;
      if (nativeTooltipTarget === button) showNativeToolTooltip(button);
    }, delay);
  };
  button.addEventListener("pointerenter", open);
  button.addEventListener("focus", open);
  button.addEventListener("pointerleave", hideNativeToolTooltip);
  button.addEventListener("blur", hideNativeToolTooltip);
  button.addEventListener("pointerdown", hideNativeToolTooltip);
}

function setNativeToolButtonState(button, {
  iconName,
  label,
  tooltip,
  active = false,
  hardwareMuted = false,
}) {
  const iconContainer = button?.querySelector(".tsv-tool-button-icon-container");
  if (!button || !iconContainer) return;
  iconContainer.innerHTML = nativeIcon(iconName, "tsv-icon tsv-icon-no-animation");
  button.classList.toggle("active", active === true);
  button.classList.toggle("hardware-muted", hardwareMuted === true);
  button.classList.remove("held");
  button.setAttribute("aria-pressed", active === true ? "true" : "false");
  button.setAttribute("aria-label", label);
  button.removeAttribute("title");
  button.dataset.tsvTooltip = tooltip;
  if (serverSessions?.multiple && [el.awayBtn, el.micBtn, el.outputBtn].includes(button)) {
    button.dataset.tsvTooltip = translationLanguage(language) === "zh"
      ? "单击：所有\nALT+单击：当前\nSHIFT+单击：除当前外"
      : "Click: all\nALT+Click: current\nSHIFT+Click: other except current";
  }
  bindNativeToolTooltip(button);
}

function setNativeToolExpanderState(button, { disabled = false, active = false } = {}) {
  const expander = button?.querySelector(".tsv-tool-button-context-menu-toggle");
  if (!expander) return;
  expander.classList.toggle("tsv-is-visually-disabled", disabled === true);
  expander.classList.toggle("active", active === true);
}

function clearPttReleaseTimer() {
  if (pttReleaseTimer !== null) clearTimeout(pttReleaseTimer);
  pttReleaseTimer = null;
}

function resetPtt() {
  clearPttReleaseTimer();
  pttSources.clear();
  pttHeld = false;
}

function pressPtt(source) {
  if (!captureOwned || !state.connected || !microphoneReady || micMode !== "ptt" || pendingJoinCid !== null) return;
  pttSources.add(source);
  clearPttReleaseTimer();
  if (pttHeld) return;
  pttHeld = true;
  applyMicMode();
}

function releasePtt(source) {
  if (!pttSources.delete(source) || pttSources.size) return;
  clearPttReleaseTimer();
  if (!pttHeld) return;
  const delay = micMode !== "ptt"
    ? 0
    : normalizeAudioProcessingValue("pttReleaseDelay", audioProcessingPreferences.pttReleaseDelay);
  if (delay > 0) {
    pttReleaseTimer = setTimeout(() => {
      pttReleaseTimer = null;
      pttHeld = false;
      applyMicMode();
    }, delay);
    return;
  }
  pttHeld = false;
  applyMicMode();
}

function renderBottomToolbar() {
  const availability = sessionAudioAvailability();
  const inputMuted = micMode === "muted" || pushMuteHeld;
  const self = currentSelfClient();
  const awayActive = self?.away === true;
  const inputHardwareMuted = !availability.inputHardware;
  const inputHint = captureOwned ? t("audio.unavailable_title")
    : translationLanguage(language) === "zh" ? "在此服务器启用麦克风" : "Activate microphone on this server";
  const createLabel = $("#create-channel-button span");
  if (createLabel) createLabel.textContent = t("channel.create");
  const outputHardwareMuted = !availability.outputHardware;

  setNativeToolButtonState(el.awayBtn, {
    iconName: "away",
    label: t("universal.away"),
    tooltip: awayActive
      ? (translationLanguage(language) === "zh" ? "在线" : "Online")
      : t("universal.away"),
    active: awayActive,
  });
  setNativeToolExpanderState(el.awayBtn, {
    disabled: !serverSessions?.connectedCount,
    active: el.awayBtn.getAttribute("aria-expanded") === "true",
  });

  const definitions = {
    open: [t("audio.mic_on"), t("audio.mic_on_title")],
    ptt: [pttHeld ? t("audio.talking") : t("audio.hold"), t("audio.ptt_title")],
    muted: [t("audio.muted"), t("audio.muted_title")],
  };
  const [label, title] = definitions[micMode];
  const pttBinding = getPrimaryBinding("ptt");
  const shortcut = pttBinding ? formatBindingDisplay(pttBinding.combo, language) : (translationLanguage(language) === "zh" ? "未设置" : "Unset");
  const micHint = micMode === "ptt" ? (translationLanguage(language) === "zh" ? "按住 " + shortcut + " 说话" : "Hold " + shortcut + " to talk") : title;
  setNativeToolButtonState(el.micBtn, {
    iconName: inputMuted || inputHardwareMuted ? "audio_input_muted" : "audio_input",
    label: label + " · " + (inputHardwareMuted ? inputHint : micHint),
    tooltip: inputHardwareMuted ? inputHint : micHint,
    active: inputMuted && !inputHardwareMuted,
    hardwareMuted: inputHardwareMuted,
  });
  el.micBtn.dataset.mode = micMode;
  el.micBtn.classList.toggle("muted", inputMuted);

  const outputLabel = outputMuted
    ? (translationLanguage(language) === "zh" ? "输出已静音" : "Output muted")
    : t("audio.out_short");
  const outputTitle = !availability.outputHardware
    ? (translationLanguage(language) === "zh" ? "输出设备不可用" : "Output device unavailable")
    : outputMuted
      ? (translationLanguage(language) === "zh" ? "输出已静音 · 点击恢复" : "Output muted · Click to restore")
      : t("audio.output_volume");
  setNativeToolButtonState(el.outputBtn, {
    iconName: outputMuted || outputHardwareMuted ? "audio_output_muted" : "audio_output",
    label: outputLabel,
    tooltip: outputTitle,
    active: outputMuted && !outputHardwareMuted,
    hardwareMuted: outputHardwareMuted,
  });
  setNativeToolExpanderState(el.outputBtn, {
    disabled: !serverSessions?.multiple,
    active: el.outputBtn.getAttribute("aria-expanded") === "true",
  });
}

function renderMicMode() {
  renderBottomToolbar();
}

function syncPrioritySpeakerAudio() {
  const prioritySpeakerIds = new Set();
  if (state.connected) {
    const talkingIds = new Set(Array.from(state.talking, id => String(id)));
    for (const client of state.clients) {
      if (
        client?.isPrioritySpeaker === true &&
        client.isSelf !== true &&
        String(client.id) !== String(state.clid) &&
        String(client.cid) === String(state.cid) &&
        talkingIds.has(String(client.id))
      ) {
        prioritySpeakerIds.add(client.id);
      }
    }
  }
  const attenuationDb = Number(state.serverInfo?.prioritySpeakerDimmModificator);
  audio.setPrioritySpeakerAttenuation(
    prioritySpeakerIds,
    Number.isFinite(attenuationDb) ? attenuationDb : 0,
  );
}

function applyMicMode() {
  const wasTransmitting = audio.micEnabled && (!audio.ptt || audio.pttHeld);
  const talkPowerBlocked = selfNeedsTalkPower();
  audio.ptt = !!whisperRoute || micMode === "ptt";
  audio.pttHeld = captureOwned && pendingJoinCid === null && (whisperRoute ? whisperReady : micMode === "ptt" && pttHeld);
  audio.micEnabled = captureOwned && voiceCodecSessionReady && pendingJoinCid === null && audio.micAvailable && micMode !== "muted" &&
    !pushMuteHeld && !talkPowerBlocked && ((!whisperRoute && !whisperHotkey) || whisperReady);
  const canTransmit = audio.micEnabled && (!audio.ptt || audio.pttHeld);
  if (wasTransmitting !== canTransmit) {
    if (wasTransmitting) endVoiceTransmission();
    micEncodingRevision++;
    audio.resetMicCapture();
    if (!canTransmit && talkingDeadlines.has(state.clid)) setTalking(state.clid, false);
  }
  if (talkPowerBlocked && state.clid) setTalking(state.clid, false);
  syncAudioClientState();
  renderMicMode();
  refreshMemberAudioDetails(currentSelfClient());
}

// A replacement stream can become live a few milliseconds after the old one
// ends. Keep local controls immediate and publish only the settled hardware.
function deferHardwareSync({ codecRestart = false } = {}) {
  if (hardwareSyncTimer !== null && !codecRestart) return;
  clearTimeout(hardwareSyncTimer);
  hardwareSyncTimer = setTimeout(() => {
    hardwareSyncTimer = null;
    syncAudioClientState();
  }, codecRestart ? 500 : 150);
}

function syncAudioClientState() {
  if (!state.connected) return false;
  publishSession();
  return audioClientStateSync.sync(audioClientStateSnapshot());
}

function setMicMode(mode, persist = true, syncSettings = true) {
  const previousMode = micMode;
  micMode = normalizeMicMode(mode);
  if (previousMode !== "muted") lastAudibleMicMode = previousMode;
  if (micMode === "muted") endWhisper();
  resetPtt();
  applyMicMode();
  if (persist) {
    audioPreferences.micMode = micMode;
    if (micMode !== "muted") audioProcessingPreferences.pushToTalk = micMode === "ptt";
    saveAudioPreferences();
    saveAudioProcessingPreferences();
    if (syncSettings) queueMicrotask(() => settings?.sync());
  }
}

function applyPushToTalk(enabled, persist = false) {
  audioProcessingPreferences.pushToTalk = enabled;
  const mode = enabled ? "ptt" : "open";
  if (micMode === "muted") lastAudibleMicMode = mode;
  else if (micMode !== mode) setMicMode(mode, persist, false);
}

function setOutputMuted(muted) {
  const changed = outputMuted !== Boolean(muted);
  outputMuted = Boolean(muted);
  audio.setOutputVolume(outputMuted ? 0 : audioPreferences.outputVolume);
  renderBottomToolbar();
  syncAudioClientState();
  if (changed) refreshMemberAudioDetails(currentSelfClient());
}

async function toggleAwayToolbar(expectedAway = currentSelfClient()?.away !== true, message) {
  if (!state.connected) return;
  const socket = state.ws;
  const result = message === undefined && currentSelfClient()?.away === !expectedAway
    ? await workspaceActions.toggleAway()
    : await workspaceRequest("setAway", undefined, { away: expectedAway, message }, 5000);
  if (socket !== state.ws) return;
  if (result?.error) {
    addChatLine({ system: result.error });
    if (!workspaceActive()) serverSessions.notifyError(el.serverName.textContent + " · " + result.error);
    return;
  }
  const self = currentSelfClient();
  if (self) {
    self.away = expectedAway;
    if (expectedAway && message !== undefined) self.awayMessage = message;
  }
  renderBottomToolbar();
}

async function applyAwayHotkeyMode(mode) {
  if (mode !== "setAway" && mode !== "setOnline") {
    await toggleAwayToolbar();
    return;
  }
  const self = currentSelfClient();
  if (!state.connected || !self) return;
  const away = mode === "setAway";
  if (self.away === away) {
    renderBottomToolbar();
    return;
  }
  const result = await workspaceRequest("setAway", undefined, { away }, 5000);
  if (result?.error) {
    addChatLine({ system: result.error });
    return;
  }
  const current = currentSelfClient();
  if (current) current.away = away;
  renderBottomToolbar();
}

function bindToolButtonKeyboard(button, activate) {
  button?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (!event.repeat) activate();
  });
}

let longPressTimer = null;
let longPressActive = false;
let suppressNextMicClick = false;

function cancelMicPress({ keepPushMute = false } = {}) {
  clearTimeout(longPressTimer);
  longPressTimer = null;
  suppressNextMicClick = longPressActive;
  longPressActive = false;
  resetPtt();
  if (!keepPushMute) pushMuteHeld = false;
}

function endMicPress() {
  clearTimeout(longPressTimer);
  longPressTimer = null;
  if (!longPressActive) return;
  longPressActive = false;
  suppressNextMicClick = true;
  releasePtt("pointer");
}

el.micBtn.addEventListener("pointerdown", (event) => {
  suppressNextMicClick = false;
  if (!captureOwned || !state.connected || !microphoneReady) return;
  if (pendingJoinCid !== null || micMode !== "ptt" || (event.button !== undefined && event.button !== 0)) return;
  longPressActive = false;
  el.micBtn.setPointerCapture?.(event.pointerId);
  longPressTimer = setTimeout(() => {
    longPressActive = true;
    pressPtt("pointer");
  }, 250);
});
el.micBtn.addEventListener("pointerup", endMicPress);
el.micBtn.addEventListener("pointercancel", endMicPress);
el.micBtn.addEventListener("lostpointercapture", endMicPress);
el.micBtn.addEventListener("contextmenu", (event) => {
  if (micMode === "ptt") event.preventDefault();
});
el.micBtn.addEventListener("click", (event) => {
  if (suppressNextMicClick) {
    suppressNextMicClick = false;
    event.preventDefault();
    return;
  }
  const target = serverSessions.audioTarget;
  const muted = target ? target.inputMuted || !target.inputHardware : micMode === "muted";
  serverSessions.toolbar("microphone", !muted, event);
});
bindToolButtonKeyboard(el.micBtn, () => el.micBtn.click());

function playbackMuted() {
  const target = serverSessions.audioTarget;
  return target ? target.outputMuted || !target.outputHardware : outputMuted;
}

el.outputBtn.addEventListener("click", event => {
  serverSessions.toolbar("output", !playbackMuted(), event);
});
bindToolButtonKeyboard(el.outputBtn, () => el.outputBtn.click());

el.awayBtn.addEventListener("click", event => {
  serverSessions.toolbar("away", !currentSelfClient()?.away, event, "");
});
bindToolButtonKeyboard(el.awayBtn, () => el.awayBtn.click());

window.addEventListener(HOTKEY_CHANGED_EVENT, () => {
  resetPtt();
  pushMuteHeld = false;
  applyMicMode();
});

window.addEventListener(HOTKEY_ACTION_EVENT, (event) => {
  const { actionId, mode, phase } = event.detail || {};
  if (audioPreview && (actionId === "ptt" || actionId === "pushMute")) {
    const { engine } = audioPreview;
    if (actionId === "ptt") engine.pttHeld = phase === "down";
    else engine.micEnabled = phase !== "down";
    engine.resetMicCapture();
    return;
  }
  if (["replyWhisperer", "quickWhisper", "whisperList"].includes(actionId)) {
    handleWhisperHotkey(event.detail);
    return;
  }
  if (!captureOwned && ["ptt", "pushMute", "mic"].includes(actionId)) {
    if (!workspaceActive()) return;
    serverSessions.routeHotkey(event.detail);
    return;
  }
  if (actionId === "ptt") {
    if (micMode !== "ptt" || pendingJoinCid !== null) return;
    if (phase === "down" && state.connected) pressPtt("keyboard");
    else if (phase === "up") releasePtt("keyboard");
    return;
  }
  if (actionId === "pushMute") {
    if (phase !== "down" && phase !== "up") return;
    const next = phase === "down";
    if (pushMuteHeld === next) return;
    pushMuteHeld = next;
    applyMicMode();
    return;
  }
  if (actionId === "mic") {
    if (phase !== "pressed") return;
    if (mode === "mute") setMicMode("muted", false);
    else if (mode === "unmute") setMicMode(lastAudibleMicMode, false);
    else setMicMode(micMode === "muted" ? lastAudibleMicMode : "muted", false);
    return;
  }
  if (actionId === "speaker") {
    if (phase !== "pressed") return;
    if (mode === "mute") setOutputMuted(true);
    else if (mode === "unmute") setOutputMuted(false);
    else setOutputMuted(!outputMuted);
    return;
  }
  if (phase !== "pressed") return;
  if (actionId === "away") {
    void applyAwayHotkeyMode(mode);
  } else if (actionId === "recordStart") {
    void workspaceActions.recordingHotkey("start");
  } else if (actionId === "recordStop") {
    void workspaceActions.recordingHotkey("stop");
  } else if (actionId === "recordTogglePause") {
    void workspaceActions.recordingHotkey("togglePause");
  } else if (actionId === "streamFocused") {
    addChatLine({ system: t("hotkey.desktop_only") });
  }
});

function releaseVoiceHotkeys() {
  if (!captureOwned && serverSessions && workspaceActive()) {
    serverSessions.routeHotkey({ actionId: "ptt", phase: "up" });
    serverSessions.routeHotkey({ actionId: "pushMute", phase: "up" });
  }
  endWhisper();
  cancelMicPress();
  if (state.connected) applyMicMode();
}
window.addEventListener("pagehide", releaseVoiceHotkeys);
window.addEventListener("blur", () => {
  chatSessions.setWindowFocused(false);
  releaseVoiceHotkeys();
});
window.addEventListener("focus", () => {
  syncChatSessionContext();
  chatSessions.setWindowFocused(workspaceActive());
  renderChatTabs();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) releaseVoiceHotkeys();
});

renderMicMode();

function isTyping(target) {
  return target instanceof Element && Boolean(target.closest("input, textarea, select, button, summary, [contenteditable]"));
}

// ---- UI rendering ------------------------------------------------------------

function showMain() {
  el.mainScreen.dataset.desktopDetail = "clients-panel";
  audioClientStateSync.reset();
  audioClientStateReady = false;
  workspaceItem = null;
  initialChannelSelectionPending = true;
  resetWorkspaceDetailState({ clearDepartedMember: true });
  renderWorkspaceItem();
  if (chatSessions.sessionCount === 0) el.chatLog.replaceChildren();
  syncChatSessionContext();
  const channelKey = chatKeyForChannel(state.cid);
  if (channelKey) {
    chatSessions.ensureSession(channelKey, { title: chatTitleForKey(channelKey) });
    chatSessions.switchChat(channelKey);
    materializeChatSession(channelKey);
  }
  renderChatTabs();
  renderActiveChatSession();
  updateJoinButton();
  $("#session-events").replaceChildren();
  const eventsMenu = $(".events-menu");
  eventsMenu.open = false;
  delete eventsMenu.dataset.unread;
  switchMobileTab("channels-panel");
  el.connectScreen.classList.add("hidden");
  el.mainScreen.classList.remove("hidden");
  fitColumnWidths();
  el.serverName.textContent = state.serverInfo?.name || lastConnection?.serverName || el.addr.value.trim() || t("server.fallback");
  refreshDirectory();
  requestRefresh();
  send({ type: "serverInfo" });
  selectInitialCurrentChannel();
}

function selectInitialCurrentChannel() {
  if (!initialChannelSelectionPending || !state.connected) return false;
  const cid = state.cid;
  if (!cid || cid === "0" || !state.channels.some(channel => channel.id === cid)) return false;
  initialChannelSelectionPending = false;
  state.selectedCid = cid;
  setWorkspaceItem({ kind: "channel", id: cid });
  renderActiveWorkspaceTitle();
  updateJoinButton();
  if (!isMobileLayout()) showDesktopDetail("chat-panel");
  return true;
}

function showConnectingWorkspace(addr) {
  if (!el.mainScreen.classList.contains("hidden")) return;
  el.serverName.textContent = lastConnection?.serverName || addr || "TeamSpeak";
  el.mainScreen.classList.remove("hidden");
  el.connectScreen.classList.add("hidden");
  refreshDirectory();
  renderChannels();
  renderClients();
  updateJoinButton();
}

function showConnectionEntry({ focusAddress = false } = {}) {
  el.mainScreen.classList.add("hidden");
  el.connectScreen.classList.remove("hidden");
  syncEntryConnectState();
  if (focusAddress) {
    requestAnimationFrame(() => el.addr.focus({ preventScroll: true }));
  }
}

const connectionOverlayNodes = [
  el.reconnectDialog,
  el.connectionFailedDialog,
  el.identityLevelDialog,
  el.serverPasswordDialog,
];

const layoutInertOwners = new Set();
const layoutInertOriginals = new Map();
let connectionBlockedVisible = false;

function syncLayoutInert() {
  const inert = layoutInertOwners.size > 0;
  for (const child of el.layout.children) {
    if (child.matches(".connection-overlay, .connection-blocked")) continue;
    if (inert) {
      if (!layoutInertOriginals.has(child)) {
        layoutInertOriginals.set(child, child.inert);
        child.inert = true;
      }
    } else if (layoutInertOriginals.has(child)) {
      child.inert = layoutInertOriginals.get(child);
      layoutInertOriginals.delete(child);
    }
  }
}

function setLayoutInertOwner(owner, inert) {
  if (inert) layoutInertOwners.add(owner);
  else layoutInertOwners.delete(owner);
  syncLayoutInert();
}

function setConnectionOverlayInert(inert) {
  setLayoutInertOwner("connection-overlay", inert);
}

function setConnectionBlockedInert(inert) {
  setLayoutInertOwner("connection-blocked", inert);
  if (!inert) {
    for (const child of [...layoutInertOriginals.keys()]) {
      if (!el.layout.contains(child)) layoutInertOriginals.delete(child);
    }
  }
}

function syncConnectionOverlayInert() {
  setConnectionOverlayInert(
    !el.serverPasswordDialog.hidden || !el.identityLevelDialog.hidden,
  );
}

function showConnectionOverlay(overlay) {
  if (connectionBlockedVisible) return;
  for (const node of connectionOverlayNodes) node.hidden = node !== overlay;
  overlay.hidden = false;
  syncConnectionOverlayInert();
}

function closeConnectionFailureDialogs() {
  el.connectionFailedDialog.hidden = true;
  el.identityLevelDialog.hidden = true;
  el.serverPasswordDialog.hidden = true;
  el.serverPasswordInput.value = "";
  syncConnectionOverlayInert();
  renderServerPasswordDisclosure(false);
}

function renderServerPasswordDisclosure(revealed) {
  el.serverPasswordInput.type = revealed ? "text" : "password";
  el.serverPasswordReveal.setAttribute("aria-pressed", String(revealed));
  const label = t(revealed ? "connection.hide_password" : "connection.show_password");
  el.serverPasswordReveal.setAttribute("aria-label", label);
  const icon = el.serverPasswordReveal.querySelector("use");
  icon?.setAttribute("href", `/ts-icons.svg#${revealed ? "visible" : "hidden"}`);
}

function identityLevelModel() {
  return globalThis.TeamSpeakIdentityLevelModel;
}

function connectionIdentityRecord() {
  if (!state.connectionIdentity) return activeIdentity(identityStore);
  return identityStore.identities.find(record => record.identity === state.connectionIdentity);
}

function currentIdentityQuality() {
  const quality = state.connectionIdentity && state.connectionIdentity !== state.identity
    ? connectionIdentityRecord()?.quality
    : state.identityQuality;
  return identityLevelModel()?.normalizeLevel(quality) ?? 0;
}

function identityTargetQuality() {
  const model = identityLevelModel();
  return model
    ? model.clampTarget(currentIdentityQuality(), state.identityTargetQuality)
    : state.identityTargetQuality;
}

function identityServerTitle() {
  return lastConnection?.serverName ||
    state.serverInfo?.name ||
    pendingConnectRequest?.addr ||
    el.addr.value.trim() ||
    t("server.fallback");
}

function renderIdentityLevel({ animate = false } = {}) {
  const model = identityLevelModel();
  if (!model || !el.identityLevelDialog) return;
  const current = currentIdentityQuality();
  const target = identityTargetQuality();
  const wasChanging = el.identityCurrentFrame?.classList.contains("is-changing");
  el.identityLevelTitle.textContent = identityServerTitle();
  el.identityCurrent.textContent = String(current);
  el.identityTarget.min = String(current);
  el.identityTarget.max = "100";
  if (document.activeElement !== el.identityTarget) {
    el.identityTarget.value = String(target);
  }
  el.identityImproveButton.querySelector(".tsv-button-content").textContent =
    t(state.identityImproving ? "connection.security_level_stop" : "connection.security_level_improve");
  el.identityImproveButton.disabled = state.identityStatusPending;
  el.identitySliderProgress.style.width = `${model.progressPercent(current, target)}%`;
  el.identitySliderProgress.classList.toggle("is-improving", state.identityImproving);
  const count = model.sliderSegments(current, target);
  el.identitySliderSegments.replaceChildren(...Array.from({ length: count }, (_, index) => {
    const segment = document.createElement("i");
    segment.style.left = `${count === 1 ? 0 : (index / (count - 1)) * 100}%`;
    return segment;
  }));
  if (animate && !wasChanging && el.identityCurrentFrame) {
    el.identityCurrentFrame.classList.remove("is-changing");
    requestAnimationFrame(() => el.identityCurrentFrame.classList.add("is-changing"));
  }
}

function requestIdentityStatus() {
  const requestId = ++identityStatusRequestSequence;
  activeIdentityStatusRequestId = requestId;
  state.identityStatusPending = true;
  renderIdentityLevel();
  if (!send({ type: "identityStatus", requestId })) {
    activeIdentityStatusRequestId = 0;
    state.identityStatusPending = false;
    showTsNotification({
      message: t("connection.security_level_failed"),
      tag: "identity-security-level",
      level: "error",
    });
    renderIdentityLevel();
  }
}

function improveIdentityLevel() {
  if (!state.identityStatusPending) {
    const model = identityLevelModel();
    if (!model) return;
    const target = model.improveTarget(currentIdentityQuality(), identityTargetQuality());
    state.identityTargetQuality = target;
    state.identityImproving = true;
    renderIdentityLevel();
    activeIdentityImproveRequestId = ++identityImproveRequestSequence;
    if (!send({
      type: "improveIdentity",
      requestId: activeIdentityImproveRequestId,
      targetLevel: target,
    })) {
      activeIdentityImproveRequestId = 0;
      state.identityImproving = false;
      showTsNotification({
        message: t("connection.security_level_failed"),
        tag: "identity-security-level",
        level: "error",
      });
      renderIdentityLevel();
    }
  }
}

function cancelIdentityImprovement() {
  if (!state.identityImproving) return;
  state.identityImproving = false;
  renderIdentityLevel();
  send({
    type: "cancelIdentityImprove",
    requestId: activeIdentityImproveRequestId,
  });
}

function toggleIdentityImprovement() {
  if (state.identityImproving) cancelIdentityImprovement();
  else improveIdentityLevel();
}

function reconnectAfterIdentityLevel() {
  if (state.connectionIdentity && state.connectionIdentity !== state.identity &&
      !pendingConnectRequest?.bookmarkId) return;
  if (identityAutoReconnectUsed) return;
  const model = identityLevelModel();
  if (!model?.shouldReconnect(currentIdentityQuality(), state.identityRequiredQuality)) return;
  identityAutoReconnectUsed = true;
  state.identityImproving = false;
  renderIdentityLevel();
  closeIdentityLevelPrompt();
  retryPendingConnection({ preserveChatHistoryServerIdentity: true });
}

function showIdentityLevelPrompt(message) {
  const model = identityLevelModel();
  const required = model?.requiredLevel(message.extraMessage) ?? null;
  state.identityRequiredQuality = required;
  state.identityImproving = false;
  state.identityStatusPending = true;
  state.identityTargetQuality = model?.targetLevel(currentIdentityQuality(), required) ??
    model?.DEFAULT_TARGET_LEVEL ??
    23;
  identityAutoReconnectUsed = false;
  finishConnecting();
  el.connectError.classList.add("hidden");
  el.connectError.classList.remove("connecting");
  renderIdentityLevel();
  showConnectionOverlay(el.identityLevelDialog);
  requestAnimationFrame(() => el.identityTarget.focus({ preventScroll: true }));
  requestIdentityStatus();
}

function closeIdentityLevelPrompt() {
  if (!el.identityLevelDialog || el.identityLevelDialog.hidden) return;
  el.identityLevelDialog.hidden = true;
  syncConnectionOverlayInert();
  if (!identityAutoReconnectUsed && !state.connected) {
    showConnectionEntry();
    serverSessions.leave();
  }
}

el.identityTarget.addEventListener("change", () => {
  state.identityTargetQuality = identityLevelModel()?.clampTarget(
    currentIdentityQuality(),
    el.identityTarget.value,
  ) ?? Number(el.identityTarget.value);
  renderIdentityLevel();
});
el.identityImproveButton.addEventListener("click", toggleIdentityImprovement);
el.identityLevelDialog.addEventListener("click", event => {
  if (event.target === el.identityLevelDialog) closeIdentityLevelPrompt();
});
el.identityLevelDialog.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  event.preventDefault();
  closeIdentityLevelPrompt();
});

function connectionDisplayAddress(value, fallback) {
  let address = String(value || fallback || "").trim();
  try {
    if (/^[a-z][a-z\d+.-]*:\/\//i.test(address)) address = new URL(address).host;
  } catch {}
  const bracketed = address.match(/^(\[[^\]]+\])(?::\d+)?$/);
  if (bracketed) return bracketed[1];
  const hostPort = address.match(/^(.+):(\d+)$/);
  return hostPort ? hostPort[1] : address;
}

function connectionFailureReason(message) {
  if (message.category === "timeout-transport" && /timed out|timeout/i.test(message.message || "")) {
    return t("message.connection_init_timeout");
  }
  if (message.category === "authentication-identity" && message.extraMessage) {
    return `${t("connection.identity_required")} ${message.extraMessage}`;
  }
  return message.message || t("connection.unknown_reason");
}

function showConnectionFailure(failure) {
  if (!connectionFailureShouldShowOverlay({ errorCode: failure.code })) return;
  finishConnecting();
  el.connectError.classList.add("hidden");
  el.connectError.classList.remove("connecting");
  el.connectionFailedTitle.textContent = `${t("connection.failed")}!`;
  el.connectionFailedAddressLabel.textContent = t("connection.address");
  el.connectionFailedAddress.textContent = connectionDisplayAddress(
    failure.address,
    pendingConnectRequest?.addr || el.addr.value.trim(),
  );
  el.connectionFailedReasonLabel.textContent = t("connection.reason");
  el.connectionFailedReason.textContent = connectionFailureReason(failure);
  el.connectionFailedRetry.textContent = t("connection.retry");
  const wasHidden = el.connectionFailedDialog.hidden;
  showConnectionOverlay(el.connectionFailedDialog);
  publishSession();
  if (wasHidden && document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function showServerPasswordPrompt() {
  finishConnecting();
  el.connectError.classList.add("hidden");
  el.connectError.classList.remove("connecting");
  if (el.serverPasswordDialog.hidden) el.serverPasswordInput.value = "";
  renderServerPasswordDisclosure(false);
  showConnectionOverlay(el.serverPasswordDialog);
  requestAnimationFrame(() => el.serverPasswordInput.focus({ preventScroll: true }));
}

function clearChannelConnectionCredentials() {
  if (pendingConnectRequest) {
    pendingConnectRequest.channel = "";
    pendingConnectRequest.channelpw = "";
  }
  connectionCredentials.channelPassword = "";
  if (reconnectContext) {
    reconnectContext.lastChannelId = "";
    reconnectContext.defaultChannel = "";
    reconnectContext.channelPassword = "";
  }
  el.channel.value = "";
  el.channelpw.value = "";
}

function clearServerPasswordPrompt() {
  if (!el.serverPasswordInput) return;
  el.serverPasswordInput.value = "";
  renderServerPasswordDisclosure(false);
}

function handleConnectFailed(message) {
  connectionTerminalFailure = true;
  clearServerPasswordPrompt();
  finishConnecting();
  const code = Number(message.code);
  if (message.ban || code === 3329) {
    stopReconnect();
    const ban = message.ban || { duration: -1, permanent: true, isAntiflood: false };
    el.connectError.classList.add("hidden");
    el.connectError.classList.remove("connecting");
    closeConnectionFailureDialogs();
    connectionBlocked.open({
      kind: "banned",
      language,
      server: lastConnection?.serverName ||
        state.serverInfo?.name ||
        el.serverName.textContent ||
        connectionDisplayAddress(message.address, pendingConnectRequest?.addr),
      reason: ban.reason || message.extraMessage || "",
      duration: ban.duration,
      permanent: ban.permanent === true,
      isAntiflood: ban.isAntiflood,
    });
    return;
  }
  if (code === 519) {
    if (reconnectController?.active) stopReconnect();
    showIdentityLevelPrompt(message);
    return;
  }
  if (code === 1028 || message.category === "server-password" || message.passwordRequired === true) {
    if (reconnectController?.active) stopReconnect();
    showServerPasswordPrompt();
    return;
  }
  if (code === 777 || code === 778) {
    clearChannelConnectionCredentials();
    if (reconnectController?.active) {
      reconnectContext.lastChannelId = "";
      reconnectContext.channelPassword = "";
      reconnectController.retry({
        message: "Channel full, reconnecting to default channel...",
        allowAbort: false,
      });
      showReconnectOverlay();
    } else {
      startReconnect(`Connection lost (${code})`, {
        message: "Channel full, reconnecting to default channel...",
        allowAbort: false,
        lastChannelId: "",
        channelPassword: "",
      });
    }
    return;
  }
  stopReconnect();
  if (code === 0) {
    onDisconnected();
    return;
  }
  showConnectionFailure(message);
}

function retryPendingConnection({
  preserveChatHistoryServerIdentity = false,
} = {}) {
  if (connectTimer) return;
  closeConnectionFailureDialogs();
  const request = pendingConnectRequest || {
    addr: el.addr.value.trim(),
    nickname: el.nickname.value.trim() || "Guest",
    password: el.password.value,
    channel: el.channel.value.trim(),
    channelpw: el.channelpw.value,
  };
  connectionTerminalFailure = false;
  startConnecting();
  connect(
    request.addr,
    request.nickname,
    request.password,
    request.channel,
    request.channelpw,
    {
      preserveChatHistoryServerIdentity,
      identity: state.connectionIdentity || request.identity,
      bookmarkId: request.bookmarkId,
    },
  );
}

function showConnectionQueue(position) {
  if (state.connected || !Number.isSafeInteger(position) || position < 0) return;
  if (connectTimer) restartConnectionTimeout();
  el.reconnectDialog.classList.add("is-queued");
  el.reconnectTitle.textContent = t(position ? "connection.waiting" : "message.connecting");
  el.reconnectReasonLabel.textContent = position ? t("connection.position") : "";
  el.reconnectReason.textContent = position ? String(position) : "";
  el.reconnectAbort.textContent = t("connection.abort");
  el.reconnectAbort.hidden = false;
  const wasHidden = el.reconnectDialog.hidden;
  showConnectionOverlay(el.reconnectDialog);
  if (wasHidden) el.reconnectAbort.focus({ preventScroll: true });
}

function showReconnectOverlay() {
  const reconnect = reconnectController?.state;
  if (!reconnect) return;
  el.reconnectDialog.classList.remove("is-queued");
  el.reconnectTitle.textContent = `${t("connection.lost")} ${t("connection.reconnecting")}`;
  el.reconnectReasonLabel.textContent = t("connection.reason");
  el.reconnectReason.textContent = reconnect.message || reconnect.reason || t("connection.unknown_reason");
  el.reconnectAbort.textContent = t("connection.abort");
  el.reconnectAbort.hidden = !reconnect.allowAbort;
  const wasHidden = el.reconnectDialog.hidden;
  showConnectionOverlay(el.reconnectDialog);
  if (wasHidden && reconnect.allowAbort) el.reconnectAbort.focus({ preventScroll: true });
}

function attemptReconnect() {
  const context = reconnectContext;
  if (!reconnectController?.active || !context) return;
  showReconnectOverlay();
  connect(
    context.address,
    context.nickname,
    context.password,
    // TS3 treats a bare number as a channel name. /<id> targets the channel by ID.
    context.lastChannelId ? `/${context.lastChannelId}` : context.defaultChannel,
    context.channelPassword,
    {
      resetServerEvents: false,
      rememberCredentials: false,
      identity: context.identity,
      bookmarkId: context.bookmarkId,
      preserveChatHistoryServerIdentity: true,
    },
  );
}

function startReconnect(reason = "", {
  message = "",
  allowAbort = true,
  lastChannelId,
  channelPassword,
} = {}) {
  if (!reconnectController || reconnectController.active) return;
  reconnectContext = {
    identity: state.connectionIdentity || pendingConnectRequest?.identity,
    bookmarkId: pendingConnectRequest?.bookmarkId,
    address: pendingConnectRequest?.addr || el.addr.value.trim(),
    nickname: pendingConnectRequest?.nickname || el.nickname.value.trim() || "Guest",
    password: connectionCredentials.serverPassword,
    lastChannelId: lastChannelId ?? (state.connected && state.cid !== "0" ? state.cid : ""),
    defaultChannel: lastChannelId == null ? pendingConnectRequest?.channel ?? el.channel.value.trim() : "",
    channelPassword: channelPassword ?? connectionCredentials.channelPassword,
  };
  if (!reconnectController.start({
    reason,
    message,
    allowAbort,
    lastChannelId: reconnectContext.lastChannelId,
    address: reconnectContext.address,
  })) return;
  onDisconnected({ preserveWorkspace: true, preserveSessionData: true });
  showReconnectOverlay();
}

function handleReconnectError(message, errorCode) {
  if (!reconnectController?.active) return;
  const code = Number(errorCode ?? msgErrorCode(message));
  if (shouldStopReconnectAfterParameterInvalid({
    errorCode: code,
    attempts: reconnectController.attempts,
  })) {
    const failure = reconnectController.state;
    stopReconnect();
    showConnectionFailure({
      message: message || failure?.message || t("connection.unknown_reason"),
      code,
      retryable: true,
      address: failure?.address || pendingConnectRequest?.addr || el.addr.value.trim(),
    });
    return;
  }
  if (/(?:channel is full|channel family.*full|max\s*(?:family\s*)?clients? reached|\(id=77[78]\))/i.test(message)) {
    clearChannelConnectionCredentials();
    reconnectController.retry({
      message: "Channel full, reconnecting to default channel...",
      allowAbort: false,
    });
  } else {
    reconnectController.retry({ message });
  }
  showReconnectOverlay();
}

function msgErrorCode(message) {
  return Number(String(message || "").match(/\((?:id=)?(\d+)\)/)?.[1]) || 0;
}

function stopReconnect() {
  reconnectController?.stop();
  reconnectContext = null;
  el.reconnectDialog.classList.remove("is-queued");
  el.reconnectDialog.hidden = true;
  syncConnectionOverlayInert();
}

function abortReconnect() {
  if (!reconnectController.active) {
    stopReconnect();
    onDisconnected();
    el.connectError.classList.remove("connecting");
    el.connectError.classList.add("hidden");
    return;
  }
  const failure = reconnectController?.state;
  const address = failure?.address || reconnectContext?.address ||
    pendingConnectRequest?.addr || el.addr.value.trim();
  const message = failure?.message || failure?.reason || t("connection.unknown_reason");
  stopReconnect();
  onDisconnected({ preserveWorkspace: true, preserveSessionData: true });
  showConnectionFailure({
    message,
    code: msgErrorCode(message) || 1793,
    retryable: true,
    address,
  });
}

function onDisconnected({ preserveWorkspace = false, preserveSessionData = false } = {}) {
  recentServerEvents?.close();
  voiceMenus?.disconnect();
  cancelTreeReveal();
  resetTreeBanner();
  const settingsHadFocus = settings?.containsFocus?.() === true;
  settings?.close({ restoreFocus: false });
  flushChatHistory();
  clearServerPasswordPrompt();
  connectionStatus?.disconnect();
  endWhisper();
  endVoiceTransmission();
  voiceTransmission.reset();
  whisperUi.close();
  micEncodingRevision++;
  voiceEncodingProfileKey = "";
  whisperScope = "";
  whisperListScope = "";
  whisperServerUid = "";
  whisperSync.disconnect();
  fileTransfers.disconnect();
  for (const handle of channelUploads.values()) handle({ status: "error", fileError: "unavailable" });
  transferLimitRevision++;
  transferRateSyncFailed = false;
  whisperAnchor.hidden = true;
  $("#entry-server-name").textContent = state.serverInfo?.name || lastConnection?.serverName || "TeamSpeak";
  const wasConnected = state.connected;
  toolbarMenus?.close();
  workspaceActions.close();
  for (const record of [...pendingNotifications, ...visibleNotifications]) {
    if (record.tag === "PokeMessage") dismissTsNotification(record);
  }
  chatSearch?.closeOverlay();
  chatSearch?.closeWorkspace();
  state.connected = false;
  el.startStreamButton.hidden = true;
  recentMenuDetail = null;
  serverIconPreviews?.dispose();
  serverIconPreviews = null;
  clearServerHeadingIcon();
  updateHeadingBanner("");
  syncLocalRecordingStatus(null);
  clearTreeRenameFocusTimer();
  treeRename = null;
  treeSelection.clear({ resetAnchor: true });
  treeSelection.endDrag();
  el.chatInput.value = "";
  finishConnecting();
  clearPendingSelfMoveOrigin();
  resetTalkPowerPrompts();
  finishClientAvatarConnection();
  state.connectionIdentity = "";
  activeIdentityStatusRequestId = 0;
  activeIdentityImproveRequestId = 0;
  state.identityStatusPending = false;
  state.identityImproving = false;
  audioClientStateSync.reset();
  audioClientStateReady = false;
  clearTimeout(hardwareSyncTimer);
  hardwareSyncTimer = null;
  audioClientStateGeneration += 1;
  voiceCodecSessionReady = false;
  workspaceItem = null;
  initialChannelSelectionPending = false;
  workspaceDetail = null;
  selfDescriptionEditor = null;
  workspaceDepartedMember = null;
  workspaceDetailRequest++;
  workspaceDetailPending = false;
  if (!preserveWorkspace) el.itemDetails.replaceChildren();
  let unconfirmedPassword = false;
  for (const [requestId, request] of workspaceRequests) {
    unconfirmedPassword ||= request.changesServerPassword;
    settleWorkspaceRequest({ requestId, error: t("message.bridge_closed"), ...request.uncertain });
  }
  const transport = state.ws;
  state.ws = null;
  transport?.close();
  audio.dispose();
  voicePacketLossPercent = null;
  audio = new AudioEngine({ onCaptureEnded, onMicGateChange });
  audio.setCaptureRoutingAllowed(captureOwned);
  audio.setMicVolume(audioPreferences.micVolume);
  audio.setOutputVolume(outputMuted ? 0 : audioPreferences.outputVolume);
  void applyAudioProcessing();
  audioInitPromise = null;
  microphoneReady = null;
  cancelMicPress({ keepPushMute: preserveSessionData });
  clearChannelRowClicks();
  state.welcomeEventShown = false;
  clearChannelJoin();
  if (!preserveSessionData) {
    clearChatHistoryScope();
    foldedChannels.clear();
    failedTreeChannelBannerSources.clear();
    state.selectedCid = null;
    state.serverInfo = null;
    chatSessions.disconnect();
    el.chatLog.replaceChildren();
    renderChatTabs();
    state.clients = [];
    state.channels = [];
  }
  chatHistoryConnectionServerUid = "";
  state.generation = 0;
  clearTalkingState();
  voiceCodec.resetDecoders();
  audio.resetPlayback();
  memberVolumePreview = undefined;
  if (!preserveWorkspace) {
    showConnectionEntry({ focusAddress: settingsHadFocus });
    serverSessions.leave();
  } else {
    refreshDirectory();
  }
  if (wasConnected) {
    el.connectError.classList.add("hidden");
    el.connectError.classList.remove("connecting");
  }
  if (unconfirmedPassword) showConnectError(t("message.password_save_unconfirmed"));
}

reconnectController = createReconnectController({ onAttempt: attemptReconnect });
el.reconnectAbort.addEventListener("click", abortReconnect);
el.connectionFailedRetry.addEventListener("click", retryPendingConnection);
el.serverPasswordReveal.addEventListener("click", () => {
  const reveal = el.serverPasswordInput.type === "password";
  renderServerPasswordDisclosure(reveal);
  el.serverPasswordInput.focus({ preventScroll: true });
});
el.serverPasswordInput.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  event.preventDefault();
  el.serverPasswordInput.blur();
});
el.serverPasswordForm.addEventListener("submit", event => {
  event.preventDefault();
  const password = el.serverPasswordInput.value;
  if (!password) return;
  const request = pendingConnectRequest || {
    addr: el.addr.value.trim(),
    nickname: el.nickname.value.trim() || "Guest",
    channel: el.channel.value.trim(),
    channelpw: "",
  };
  pendingConnectRequest = { ...request, password };
  connectionTerminalFailure = false;
  startConnecting();
  connect(request.addr, request.nickname, password, request.channel, request.channelpw, {
    identity: request.identity,
    bookmarkId: request.bookmarkId,
  });
});

function startConnecting() {
  finishConnecting();
  connectionTerminalFailure = false;
  el.connectBtn.disabled = true;
  el.connectBtn.textContent = t("connect.connecting_button");
  el.connectError.textContent = t("message.connecting");
  el.connectError.classList.add("connecting");
  el.connectError.classList.remove("hidden");
  restartConnectionTimeout();
}

function restartConnectionTimeout() {
  if (connectTimer) clearTimeout(connectTimer);
  connectTimer = setTimeout(() => {
    showConnectError(t("message.timeout"));
    state.ws?.close();
  }, CONNECT_TIMEOUT_MS);
}

function finishConnecting() {
  if (connectTimer) clearTimeout(connectTimer);
  connectTimer = null;
  el.connectBtn.textContent = t("connect.button");
  syncEntryConnectState();
}

let refreshTimer = null;
function requestRefresh() {
  if (!state.connected) return;
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    send({ type: "refresh" });
  }, 120);
}

function publishSession() {
  const snapshot = audioClientStateSnapshot();
  return serverSessions?.update({
    serverName: el.serverName.textContent,
    nickname: state.nickname,
    connected: state.connected,
    reconnecting: reconnectController?.active === true,
    failed: !el.connectionFailedDialog.hidden,
    recording: state.recordingStatus?.isRecording === true,
    recordingPaused: state.recordingStatus?.isPaused === true,
    inputMuted: snapshot.client_input_muted,
    outputMuted: snapshot.client_output_muted,
    inputHardware: snapshot.client_input_hardware,
    outputHardware: snapshot.client_output_hardware,
  });
}

function refreshDirectory() {
  const availability = sessionAudioAvailability();
  directory.update({
    sessions: publishSession(),
    channels: state.channels, clients: state.clients, serverName: el.serverName.textContent,
    nickname: state.nickname, cid: state.cid, language,
    address: el.addr.value.trim(), connected: state.connected,
    serverId: state.serverInfo?.uid || el.addr.value.trim(),
    identityId: connectionIdentityRecord()?.uuid || "",
    inputMuted: micMode === "muted" || pushMuteHeld,
    outputMuted,
    inputHardware: availability.inputHardware,
    outputHardware: availability.outputHardware,
  });
}

function clearServerHeadingIcon() {
  el.serverHeadingIcon?.classList.remove("has-icon");
  const image = el.serverHeadingIconImage;
  if (!image) return;
  image.hidden = true;
  image.removeAttribute("src");
  delete image.dataset.iconId;
  void upgradeNativeHeaderIcon({ enabled: runtimeConfig.nativeIcons });
}

let headingBannerSource = "";

function updateHeadingBanner(value) {
  const source = bannerImageUrl(value, { serverId: state.serverInfo?.uid });
  if (source === headingBannerSource) return;
  headingBannerSource = source;
  const setBackground = url => el.serverHeading.style.setProperty(
    "--server-banner", url ? `url(${JSON.stringify(url)})` : "none",
  );
  const fileImage = source.startsWith("ts3image:");
  setBackground(fileImage ? "" : source);
  if (!fileImage) return;
  const socket = state.ws;
  void resolveBannerFile(value, resolveServerImage).then(file => {
    if (socket !== state.ws || source !== headingBannerSource) {
      file?.cancel?.();
      return;
    }
    if (file?.url) setBackground(file.url);
    else headingBannerSource = "";
  }).catch(() => {
    if (socket === state.ws && source === headingBannerSource) headingBannerSource = "";
  });
}

function applyServerHeading() {
  if (!el.serverHeading) return;
  void upgradeServerHeadingIcons({ enabled: runtimeConfig.nativeIcons });
  upgradeSidebarStrip();
  updateHeadingBanner(state.serverInfo?.hostBannerGfxUrl);
  const iconId = Number(state.serverInfo?.iconId) >>> 0;
  const container = el.serverHeadingIcon;
  const image = el.serverHeadingIconImage;
  if (!container || !image) return;
  if (image.dataset.iconId !== String(iconId)) clearServerHeadingIcon();
  if (iconId < 1000) return;
  const previews = serverIconPreviews;
  if (!previews) return;
  void previews.get(iconId).then(url => {
    if (!url || previews !== serverIconPreviews || (Number(state.serverInfo?.iconId) >>> 0) !== iconId) return;
    image.dataset.iconId = String(iconId);
    image.src = url;
    image.hidden = false;
    container.classList.add("has-icon");
    void upgradeNativeHeaderIcon({ enabled: runtimeConfig.nativeIcons, iconId });
  }).catch(() => {});
}

function renderServerInfo() {
  if (!state.serverInfo) return;
  el.serverName.textContent = state.serverInfo.name || t("server.fallback");
  directory.serverBookmarks.rememberServerUid(currentServerBookmark());
  applyServerHeading();
  if (workspaceItem?.kind === "server") {
    workspaceItem = {
      kind: "server",
      id: state.serverInfo.uid || workspaceItem.id,
      uid: state.serverInfo.uid || "",
    };
  }
  workspaceActions.updateServer(state.serverInfo);
  renderWorkspaceItem();
  refreshDirectory();
}

function showWelcomeEvent() {
  const value = state.serverInfo?.welcomeMessage;
  if (!state.connected) return;
  if (!state.welcomeEventShown && typeof value === "string") {
    state.welcomeEventShown = true;
    if (value) {
      const notice = document.createElement("li");
      notice.className = "server-welcome-event";
      renderServerWelcome(notice, value, language, {
        imageResolver: resolveServerImage,
      });
      appendSessionEvent(notice);
    }
  }
  if (!state.serverLogReady) return;
  if (!state.welcomeServerLogRecorded && typeof value === "string" && value) {
    state.welcomeServerLogRecorded = true;
    recordServerEvent(SERVER_EVENT.ServerMessage, {
      templateKey: "serverMessage",
      parts: [{ text: value }],
      text: value,
      plainMessage: value,
      metadata: { channelId: state.cid, source: "welcomeMessage" },
    });
  }
  const mode = Number(state.serverInfo?.hostMessageMode);
  const hostMessage = state.serverInfo?.hostMessage;
  if ((mode === 1 || mode === 2) && typeof hostMessage === "string" && hostMessage) {
    const key = `${mode}:${hostMessage}`;
    if (!state.recordedHostMessages.has(key)) {
      state.recordedHostMessages.add(key);
      recordServerEvent(SERVER_EVENT.ServerMessage, {
        templateKey: "serverMessage",
        parts: [{ text: hostMessage }],
        text: hostMessage,
        plainMessage: hostMessage,
        metadata: { channelId: state.cid, source: "hostMessage", mode },
      });
    }
  }
}

const foldedChannels = new Set();
const failedTreeChannelBannerSources = new Set();
const CHANNEL_DOUBLE_CLICK_MS = 300;
let treeRename = null;
let treeRenameFocusTimer = null;

const channelExplicitClick = createExplicitClickController({
  delayMs: CHANNEL_DOUBLE_CLICK_MS,
  dispatch: ({ element, event, kind }) => {
    handleChannelClickIntent(event, kind, element.dataset.cid);
  },
});

const memberExplicitClick = createExplicitClickController({
  delayMs: CHANNEL_DOUBLE_CLICK_MS,
  dispatch: ({ element, kind }) => {
    if (kind !== EXPLICIT_CLICK_KIND.Double) return;
    const self = currentSelfClient();
    if (self?.id === Number(element.dataset.clientId) && element.dataset.clientUid === (self.uid ?? "") &&
        workspaceMemberMatchesItem(workspaceItem, self)) {
      beginSelfNicknameEdit(element, self);
    }
  },
});

function clearChannelRowClicks() {
  channelExplicitClick.clearAll();
  memberExplicitClick.clearAll();
}

function desktopRightSlotOpen() {
  return !isMobileLayout() && el.mainScreen.dataset.detailsOpen === "true";
}

function handleChannelClickIntent(event, kind, cid) {
  if (!cid) return;
  const channelExists = state.channels.some(channel => channel.id === cid);
  if (!channelExists) return;

  switch (kind) {
    case EXPLICIT_CLICK_KIND.Single:
      // selectChannel already painted the snapshot. Wait for double-click resolution
      // before requesting channelinfo and permissions from the voice server.
      if (desktopRightSlotOpen()) {
        closeActivitySlideover({ immediate: true });
        showDesktopDetail(cid === state.cid ? "chat-panel" : "clients-panel");
      }
      break;
    case EXPLICIT_CLICK_KIND.SingleExplicit:
      if (isMobileLayout() || !state.connected) return;
      if (!desktopRightSlotOpen()) {
        treeSelection.click(event, "c:" + cid);
        selectChannel(cid);
      }
      if (state.selectedCid === cid && workspaceItem?.kind === "channel" && workspaceItem.id === cid) {
        showChannelDetails(cid);
      }
      break;
    case EXPLICIT_CLICK_KIND.Double:
      joinChannel(cid, undefined, { x: event.clientX, y: event.clientY });
      break;
    default:
      break;
  }
}

function handleChannelRowClick(event, cid, joinable, lastPointerType) {
  if (treeSelection.ignoreClick()) return;
  // With the right slot closed, a single click clears the batch immediately.
  // Only an explicit single click moves the range origin and opens the detail.
  const row = event.currentTarget;
  const deferSelection = !isMobileLayout() && !desktopRightSlotOpen();
  if (deferSelection && joinable && event.detail > 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    treeSelection.clear();
    if (!channelExplicitClick.hasPending(row)) channelExplicitClick.clearAll();
    channelExplicitClick.click(row, event);
    return;
  }
  if (deferSelection) channelExplicitClick.clearAll();
  if (treeSelection.click(event, "c:" + cid)) {
    channelExplicitClick.clear(row);
    return;
  }
  const fromTouch = event.detail > 0 && (event.pointerType || lastPointerType) === "touch";

  selectChannel(cid);
  if (fromTouch) {
    if (isMobileLayout()) {
      switchMobileTab("clients-panel");
      return;
    }
  }
  if (!joinable || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.detail === 0) {
    channelExplicitClick.clear(event.currentTarget);
    if (!isMobileLayout()) showChannelDetails(cid);
    return;
  }
  channelExplicitClick.click(event.currentTarget, event);
}

function clearTreeRenameFocusTimer() {
  clearTimeout(treeRenameFocusTimer);
  treeRenameFocusTimer = null;
}

function focusWorkspaceDetailsInput() {
  const target = el.itemDetails.querySelector(
    "input:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex='-1'])",
  );
  if (target) {
    target.focus({ preventScroll: true });
    return;
  }
  const selected = el.channelTree.querySelector(
    `.channel-item[data-cid="${state.selectedCid}"], .tree-person[data-client-id="${state.clid}"]`,
  );
  selected?.focus({ preventScroll: true });
}

function scheduleTreeRenameFocus() {
  clearTreeRenameFocusTimer();
  treeRenameFocusTimer = setTimeout(() => {
    treeRenameFocusTimer = null;
    if (!treeRename) return;
    const input = treeRename.kind === "channel"
      ? el.channelTree.querySelector(`.channel-item[data-cid="${treeRename.id}"] .tree-inline-rename`)
      : el.channelTree.querySelector(`.tree-person[data-client-id="${treeRename.id}"] .tree-inline-rename`);
    input?.focus({ preventScroll: true });
  }, 50);
}

function focusDetailsAfterTreeRename() {
  clearTreeRenameFocusTimer();
  treeRenameFocusTimer = setTimeout(() => {
    treeRenameFocusTimer = null;
    focusWorkspaceDetailsInput();
  }, 50);
}

function cancelTreeRename() {
  if (!treeRename) return;
  treeRename = null;
  renderChannels();
  focusDetailsAfterTreeRename();
}

function beginTreeRename(kind) {
  if (!state.connected || treeRename || !workspaceItem || workspaceItem.kind !== kind) return false;
  const target = workspaceItem;
  if (kind === "channel") {
    const channel = state.channels.find(item => item.id === target.id);
    if (!channel || /^\[[lcr*]?spacer[^\]]*\]/i.test(channel.name)) return false;
    treeRename = { kind, id: channel.id, value: channel.name };
  } else if (kind === "member") {
    const member = state.clients.find(item =>
      item.type === 0 && item.id === target.id && (!target.uid || item.uid === target.uid));
    if (!member?.isSelf || member.id !== state.clid) return false;
    treeRename = { kind, id: member.id, value: member.nickname };
  } else {
    return false;
  }
  renderChannels();
  scheduleTreeRenameFocus();
  return true;
}

function createTreeRenameInput() {
  const rename = treeRename;
  if (!rename) return null;
  if (rename.editor) return rename.editor;
  const wrapper = document.createElement("div");
  wrapper.className = "ts-input-wrapper tree-inline-rename-wrapper";
  const input = document.createElement("input");
  input.className = "ts-text-input tree-inline-rename tree-person-rename";
  input.type = "text";
  input.maxLength = rename.kind === "channel" ? 40 : 30;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.value = rename.value;
  input.setAttribute("aria-label", rename.kind === "channel"
    ? translationLanguage(language) === "zh" ? "重命名频道" : "Rename channel"
    : translationLanguage(language) === "zh" ? "设置昵称" : "Set nickname");

  let settled = false;
  input.addEventListener("input", () => {
    if (treeRename?.kind === rename.kind && treeRename.id === rename.id) treeRename.value = input.value;
  });
  for (const eventName of ["click", "dblclick", "mousedown", "pointerdown"]) {
    input.addEventListener(eventName, event => event.stopPropagation());
  }
  input.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      if (event.repeat || settled) return;
      settled = true;
      commitTreeRename(input.value);
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (settled) return;
      settled = true;
      cancelTreeRename();
    }
  });
  input.addEventListener("blur", () => {
    if (settled) return;
    setTimeout(() => {
      if (settled || !input.isConnected || treeRename !== rename || document.activeElement === input) return;
      settled = true;
      cancelTreeRename();
    }, 0);
  });
  wrapper.append(input);
  rename.editor = wrapper;
  return wrapper;
}

async function commitTreeRename(value) {
  const rename = treeRename;
  if (!rename) return;
  treeRename = null;
  clearTreeRenameFocusTimer();
  renderChannels();
  focusDetailsAfterTreeRename();

  if (rename.kind === "channel") {
    const result = await workspaceRequest(
      "itemAction",
      { kind: "channel", id: rename.id },
      { action: "renameChannel", value },
    );
    if (result.error) {
      showServerErrorNotification(result.error, result.code);
      return;
    }
    showTsNotification({
      message: "Channel properties updated successfully.",
      level: "announcement",
      tag: "channel-rename-success",
    });
    return;
  }

  const result = await workspaceRequest("setNickname", undefined, { nickname: value });
  if (result.error) showServerErrorNotification(result.error, result.code);
}

function channelsByParent() {
  const channels = state.channels.filter((c) => c.id !== "0" && c.name !== "");
  const ids = new Set(channels.map((c) => c.id));
  const byParent = new Map();
  for (const ch of channels) {
    const parent = ch.parentID !== "0" && !ids.has(ch.parentID) ? "0" : ch.parentID;
    const list = byParent.get(parent) || [];
    list.push(ch);
    byParent.set(parent, list);
  }
  return byParent;
}

function channelSnapshotCanReuseTree(previousChannels, nextChannels) {
  if (!el.channelTree.querySelector("ul")) return false;
  return JSON.stringify(previousChannels) === JSON.stringify(nextChannels);
}

function failedTreeChannelBannerKey(item, source) {
  return `${item.dataset.cid}\u0000${source}`;
}

function setTreeChannelBannerFallback(item, bannerIndent) {
  resetTreeBanner(item);
  item.querySelector(".ts-server-tree-item-background-image")?.remove();
  item.querySelector(".tsv-item-highlight-extra")?.remove();
  if (workspacePreferences.channelBackground &&
      !item.querySelector(".ts-server-tree-item-background-no-image")) {
    const fallback = document.createElement("div");
    fallback.className = "ts-server-tree-item-background-no-image";
    fallback.setAttribute("aria-hidden", "true");
    fallback.style.marginLeft = bannerIndent;
    const node = item.querySelector(":scope > .ts-server-tree-item-node");
    if (node) node.after(fallback);
    else item.prepend(fallback);
  }
  if (!item.querySelector(".tsv-item-highlight")) {
    const highlight = document.createElement("div");
    highlight.className = "tsv-item-highlight translucent";
    highlight.setAttribute("aria-hidden", "true");
    highlight.style.marginLeft = bannerIndent;
    item.append(highlight);
  }
}

let activeTreeBanner = null;
let treeScrollIdleAt = 0;

function resetTreeBanner(item) {
  const hover = activeTreeBanner;
  if (!hover || (item && hover.item !== item)) return;
  activeTreeBanner = null;
  clearTimeout(hover.timer);
  hover.layer?.remove();
  if (hover.stillUrl) hover.clipped.src = hover.stillUrl;
}

function showAnimatedTreeChannelBanner(item, source) {
  resetTreeBanner();
  const clipped = item.querySelector("[data-static-banner]");
  if (!clipped) return;
  const hover = { item, clipped };
  activeTreeBanner = hover;
  const preload = () => {
    const idleIn = treeScrollIdleAt - performance.now();
    if (idleIn > 0) {
      hover.timer = setTimeout(preload, idleIn + 150);
      return;
    }
    if (!item.isConnected || activeTreeBanner !== hover) return;
    const url = browserChannelBannerUrl(source, { animated: true }) || clipped.getAttribute("src");
    if (!url) return;
    const image = new Image();
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    image.onload = () => {
      if (activeTreeBanner !== hover || !clipped.isConnected) return;
      const animatedLayer = document.createElement("div");
      animatedLayer.className = "ts-server-tree-item-background-image-full";
      animatedLayer.setAttribute("aria-hidden", "true");
      animatedLayer.append(image);
      hover.layer = animatedLayer;
      hover.stillUrl = clipped.src;
      clipped.src = url;
      clipped.parentElement.before(animatedLayer);
    };
    image.onerror = () => {
      if (activeTreeBanner === hover) resetTreeBanner(item);
    };
    image.src = url;
  };
  hover.timer = setTimeout(preload, Math.max(0, treeScrollIdleAt - performance.now()) + 150);
}

function hydrateTreeChannelBanner(item, source, bannerIndent) {
  if (!item || !source) return;
  const staticImage = item.querySelector("[data-static-banner]");
  const directStatic = browserChannelBannerUrl(source);
  const failureKey = failedTreeChannelBannerKey(item, source);
  const settleLoad = image => {
    if (!image) return;
    image.addEventListener("load", () => {
      failedTreeChannelBannerSources.delete(failureKey);
      for (const layer of item.querySelectorAll(
        ".ts-server-tree-item-background-image, .ts-server-tree-item-background-image-full",
      )) layer.classList.remove("loading");
    }, { once: true });
    image.addEventListener("error", () => {
      failedTreeChannelBannerSources.add(failureKey);
      item.classList.remove("ts-server-tree-item-has-banner");
      setTreeChannelBannerFallback(item, bannerIndent);
    }, { once: true });
  };
  settleLoad(staticImage);
  if (directStatic) {
    if (staticImage) staticImage.src = directStatic;
    return;
  }
  if (!source.toLowerCase().startsWith("ts3image:")) return;
  resolveServerImage({
    channelId: item.dataset.cid,
    parsed: parseTs3ImageSource(source),
    source,
  }).then(result => {
    if (!result?.url || !item.isConnected) return;
    if (staticImage) staticImage.src = result.url;
  }).catch(() => {
    staticImage?.dispatchEvent(new Event("error"));
  });
}

function updateRepeatSpacerText(item) {
  const text = item.querySelector(".ts-server-tree-channel-info.repeat > span");
  const source = item.dataset.repeatSpacerText;
  if (!text || !source || !el.channelTree.isConnected) return;
  const measuredWidth = text.getBoundingClientRect().width;
  const currentCount = Math.max(1, Math.trunc(Number(item.dataset.repeatSpacerCount) || 64));
  const count = repeatSpacerCount(el.channelTree.clientWidth, measuredWidth, currentCount);
  item.dataset.repeatSpacerCount = String(count);
  const value = source.repeat(count);
  if (text.textContent !== value) text.textContent = value;
}

function hydrateTreeMemberAvatar(container) {
  const image = container.querySelector(".tree-person-avatar-image");
  if (!image) return;
  image.addEventListener("error", () => image.remove(), { once: true });
}

function currentWorkspaceClient(person) {
  if (!person) return null;
  return state.clients.find(client =>
    client.id === person.id &&
    (client.uid == null || person.uid == null || client.uid === person.uid) &&
    Number(client.type) === Number(person.type)
  ) ?? person;
}

function createWorkspaceMemberItem(person, { compact = false, renaming = false } = {}) {
  const member = document.createElement("button");
  const treeKey = "m:" + person.id;
  const livePerson = () => currentWorkspaceClient(person);
  member.type = "button";
  member.className = "tree-person client ts-server-tree-item-leaf";
  member.dataset.clientId = person.id;
  member.dataset.clientUid = person.uid ?? "";
  const talking = state.talking.has(person.id);
  const whispering = state.whispering.has(person.id);
  const channel = state.channels.find(item => String(item.id) === String(person.cid));
  member.classList.toggle("talking", talking);
  member.classList.toggle("whispering", whispering);
  member.classList.toggle("self", person.isSelf === true);
  member.classList.toggle(
    "contact-highlight",
    workspacePreferences.highlightContacts && person.isContact === true,
  );
  member.classList.toggle(
    "channel-commander",
    workspacePreferences.showCommanderAsLamp && person.isChannelCommander === true,
  );
  const groupDisplay = memberGroupDisplay(
    person,
    state.serverGroupDetails,
    state.channelGroupDetails,
  );
  queueMemberGroupIcons(groupDisplay);
  member.innerHTML = treeMemberIcons(compact, person, {
    ...workspacePreferences,
    ...groupDisplay,
    localMuted: !person.isSelf && clientAudioPreferences(person).muted,
    talking,
    isWhispering: whispering,
    needsTalkPower: doesClientNeedTalkPower(person, channel),
    showServerBadges: workspacePreferences.showUserBadges,
    showClientCountryFlag: workspacePreferences.showCountryFlags,
    windowFocused: workspaceActive() && document.hasFocus(),
    renderStatusItems: true,
    renderExternalStatus: true,
  });
  localizeGeneratedTitles(member);
  hydrateTreeMemberAvatar(member);
  void upgradeMemberGroupIconRasters(member, { enabled: runtimeConfig.nativeIcons });
  const highlight = document.createElement("span");
  highlight.className = "tsv-item-highlight";
  highlight.setAttribute("aria-hidden", "true");
  member.append(highlight);
  if (renaming) {
    member.classList.add("tree-person-editing");
    member.dataset.renaming = "true";
    member.append(createTreeRenameInput());
  } else {
    const name = document.createElement("span");
    name.className = "tree-person-name";
    if (groupDisplay.groupNamesBefore.length) {
      const groups = document.createElement("span");
      groups.className = "ts-server-tree-item-groups tree-person-groups";
      for (const group of groupDisplay.groupNamesBefore) {
        const groupName = document.createElement("span");
        groupName.className = "before";
        groupName.textContent = group.name;
        groups.append(groupName);
      }
      name.append(groups);
    }
    const nickname = document.createElement("span");
    nickname.className = "tree-person-nickname";
    nickname.textContent = person.nickname;
    name.append(nickname);
    if (person.away && person.awayMessage) {
      const away = document.createElement("span");
      away.className = "ts-away-message-inner";
      away.textContent = person.awayMessage;
      name.append(away);
    }
    if (groupDisplay.groupNamesAfter.length) {
      const groups = document.createElement("span");
      groups.className = "ts-server-tree-item-groups tree-person-groups";
      for (const group of groupDisplay.groupNamesAfter) {
        const groupName = document.createElement("span");
        groupName.className = "after";
        groupName.textContent = group.name;
        groups.append(groupName);
      }
      name.append(groups);
    }
    member.append(name);
    void upgradeMemberAvatarRaster(member, {
      enabled: runtimeConfig.nativeIcons,
      name: person.nickname,
    });
    void upgradeMemberHighlightCaps(member, {
      enabled: runtimeConfig.nativeIcons,
      name: person.nickname,
    });
    const rightStatusIcons = member.querySelector(":scope > .tree-person-status-icons");
    if (rightStatusIcons) member.append(rightStatusIcons);
    appendRecordingBadge(member, person);
  }
  treeSelection.bind(member, treeKey);
  bindWorkspaceMenu(member, event => workspaceActions.member(event, livePerson()));
  const editing = () => treeRename?.kind === "member" && treeRename.id === person.id;
  member.addEventListener("keydown", event => {
    if (editing() || event.target !== member || (event.key !== "Enter" && event.key !== " ") ||
        (!event.ctrlKey && !event.metaKey && !event.shiftKey)) return;
    event.preventDefault();
    event.stopPropagation();
    memberExplicitClick.clear(member);
    channelExplicitClick.clearAll();
    treeSelection.click(event, treeKey);
  });
  member.onclick = event => {
    if (editing() || treeSelection.ignoreClick()) return;
    const current = livePerson();
    channelExplicitClick.clearAll();
    if (event.detail === 0) memberExplicitClick.clear(member);
    else if (memberExplicitClick.click(member, event) === EXPLICIT_CLICK_KIND.Double) return;
    if (!treeSelection.click(event, treeKey)) showMemberDetails(current);
  };
  // The desktop client opens chats on DOM dblclick, independently of its 300 ms rename timer.
  member.addEventListener("dblclick", event => {
    if (editing() || treeSelection.ignoreClick() || event.target.closest(".recording[role=button]")) return;
    const current = livePerson();
    if (!current.isSelf && current.type === 0 && state.clients.includes(current)) {
      workspaceActions.openPrivateChat(current);
    }
  });
  member.addEventListener("mouseup", event => {
    if (event.button !== 1 || editing()) return;
    event.preventDefault();
    event.stopPropagation();
    workspaceActions.openConnection(event, livePerson());
  });
  return member;
}

function refreshWorkspaceMemberNode(node, person, compact) {
  // A roster refresh must not detach the focused editor or interrupt composition.
  if (node.dataset.renaming === "true" && treeRename?.kind === "member" && treeRename.id === person.id) return;
  const replacement = createWorkspaceMemberItem(person, { compact });
  const interactionClasses = [
    "client-summary",
    "volume-expand-target",
    "tree-multi-selected",
    "tsv-active",
    "tsv-selected",
    "tree-person-editing",
  ].filter(className => node.classList.contains(className));
  node.className = replacement.className;
  for (const className of interactionClasses) node.classList.add(className);
  for (const attribute of replacement.attributes) {
    if (attribute.name !== "class") node.setAttribute(attribute.name, attribute.value);
  }
  const recordingFocused = node.querySelector(".recording[role=button]") === document.activeElement;
  node.replaceChildren(...replacement.childNodes);
  if (recordingFocused) (node.querySelector(".recording[role=button]") ?? node).focus({ preventScroll: true });
}

function reorderWorkspaceClientList() {
  const members = state.clients
    .filter(client => client.cid === state.selectedCid && Number(client.type) === 0)
    .sort(compareWorkspaceMembers);
  const wrappers = new Map(
    Array.from(el.clientList.children)
      .filter((node) => node.classList?.contains("client-item") && node.dataset.clientId)
      .map(node => [Number(node.dataset.clientId), node]),
  );
  if (!members.every(member => wrappers.has(member.id))) return false;
  el.clientList.querySelector(".client-empty-state")?.remove();
  for (const member of members) el.clientList.append(wrappers.get(member.id));
  return true;
}

function workspaceMembersByChannel(channelIds) {
  const clientsByChannel = new Map();
  for (const client of state.clients) {
    if (Number(client.type) !== 0 || (channelIds && !channelIds.has(client.cid))) continue;
    const occupants = clientsByChannel.get(client.cid) || [];
    occupants.push(client);
    clientsByChannel.set(client.cid, occupants);
  }
  for (const occupants of clientsByChannel.values()) {
    occupants.sort(compareWorkspaceMembers);
  }
  return clientsByChannel;
}

function reorderWorkspaceMemberTree(channelIds) {
  const desiredByChannel = workspaceMembersByChannel(channelIds);
  const channels = new Map(state.channels.map(channel => [channel.id, channel]));
  const items = channelIds
    ? Array.from(channelIds, id => el.channelTree.querySelector(`.channel-item[data-cid="${CSS.escape(id)}"]`))
    : el.channelTree.querySelectorAll(".channel-item[data-cid]");
  for (const item of items) {
    if (!item) continue;
    const channel = channels.get(item.dataset.cid);
    const desired = desiredByChannel.get(item.dataset.cid) || [];
    if (!desired.length && item.dataset.occupancy === "0") continue;
    const nested = item.closest("li")?.querySelector(":scope > ul");
    if (!channel || !nested) continue;
    syncTreeBranch(item, nested, channel, desired);
    if (!desired.length) continue;
    const rows = new Map();
    for (const row of nested.children) {
      const member = row.querySelector(":scope > .tree-person");
      if (member) rows.set(Number(member.dataset.clientId), row);
    }
    const orderedRows = desired.map(member => rows.get(member.id));
    if (orderedRows.some(row => !row)) continue;
    const before = workspacePreferences.clientsBeforeChannels;
    const offset = before ? 0 : nested.children.length - orderedRows.length;
    if (orderedRows.every((row, index) => row === nested.children[offset + index])) continue;
    const focus = nested.contains(document.activeElement) ? document.activeElement : null;
    if (before) nested.prepend(...orderedRows);
    else nested.append(...orderedRows);
    if (focus && focus !== document.activeElement) focus.focus({ preventScroll: true });
  }
}

function refreshWorkspaceMemberNodes(members = state.clients, previousChannelId) {
  let refreshed = 0;
  for (const person of members) {
    if (Number(person.type) !== 0) continue;
    const nodes = document.querySelectorAll(
      `#channel-tree [data-tree-key="m:${person.id}"], ` +
      `#client-list [data-tree-key="m:${person.id}"]`,
    );
    for (const node of nodes) {
      refreshWorkspaceMemberNode(
        node,
        person,
        node.closest("#channel-tree") !== null &&
          workspacePreferences.treeStyle === "compact",
      );
      const wrapper = node.closest("#client-list > .client-item");
      if (wrapper) {
        wrapper.dataset.clientId = String(person.id);
        wrapper.classList.toggle("self", person.isSelf === true);
        wrapper.classList.toggle("talking", state.talking.has(person.id));
        wrapper.classList.toggle("whispering", state.whispering.has(person.id));
      }
      refreshed += 1;
    }
  }
  reorderWorkspaceClientList();
  const affected = members === state.clients ? null : new Set(members.map(member => member.cid));
  if (previousChannelId != null) affected?.add(previousChannelId);
  reorderWorkspaceMemberTree(affected);
  treeSelection.paint();
  applyWhisperPreview();
  syncWorkspaceSelectionState();
  return refreshed;
}

function workspaceMemberTreeList(channelId) {
  const channel = el.channelTree.querySelector(`.channel-item[data-cid="${channelId}"]`);
  return channel?.closest("li")?.querySelector(":scope > ul") ?? null;
}

function workspaceMemberTreeLeaf(clientId) {
  const member = el.channelTree.querySelector(
    `[data-tree-key="m:${clientId}"]`,
  );
  return member?.closest("li") ?? null;
}

function createWorkspaceMemberTreeLeaf(person, compact) {
  const leaf = document.createElement("li");
  const member = createWorkspaceMemberItem(person, { compact });
  leaf.append(member);
  return leaf;
}

function insertOrRefreshWorkspaceMemberTree(person) {
  if (Number(person.type) !== 0) return true;
  const nested = workspaceMemberTreeList(person.cid);
  if (!nested) return false;
  let leaf = workspaceMemberTreeLeaf(person.id);
  if (!leaf) {
    leaf = createWorkspaceMemberTreeLeaf(
      person,
      workspacePreferences.treeStyle === "compact",
    );
    nested.append(leaf);
  }
  refreshWorkspaceMemberNodes([person]);
  return true;
}

function removeWorkspaceMemberTreeRow(clientId) {
  const leaf = workspaceMemberTreeLeaf(clientId);
  if (!leaf) return true;
  if (leaf.contains(document.activeElement)) {
    leaf.parentElement.closest("li")?.querySelector(":scope > .tree-row .channel-item")?.focus({ preventScroll: true });
  }
  leaf.remove();
  return true;
}

function moveWorkspaceMemberTreeRow(person, previousChannelId) {
  if (String(previousChannelId) === String(person.cid)) {
    refreshWorkspaceMemberNodes([person]);
    return true;
  }
  const target = workspaceMemberTreeList(person.cid);
  const leaf = workspaceMemberTreeLeaf(person.id);
  if (!target || !leaf) return false;
  target.append(leaf);
  refreshWorkspaceMemberNodes([person], previousChannelId);
  return true;
}

function reconcileWorkspaceMemberTreeSnapshot(previousClients, nextClients) {
  if (!el.channelTree.querySelector("ul")) return false;
  const previous = new Map(
    previousClients
      .filter(client => Number(client.type) === 0)
      .map(client => [String(client.id), client]),
  );
  const next = new Map(
    nextClients
      .filter(client => Number(client.type) === 0)
      .map(client => [String(client.id), client]),
  );

  for (const [id, client] of previous) {
    const update = next.get(id);
    if (update && String(update.uid || "") !== String(client.uid || "")) return false;
    if (!update && !removeWorkspaceMemberTreeRow(client.id)) return false;
  }

  for (const [id, client] of next) {
    const target = workspaceMemberTreeList(client.cid);
    if (!target) return false;
    const before = previous.get(id);
    if (before && String(before.uid || "") !== String(client.uid || "")) return false;
    const leaf = workspaceMemberTreeLeaf(client.id);
    if (!leaf) {
      target.append(createWorkspaceMemberTreeLeaf(
        client,
        workspacePreferences.treeStyle === "compact",
      ));
    } else if (before && String(before.cid) !== String(client.cid)) {
      target.append(leaf);
    }
  }

  refreshWorkspaceMemberNodes(nextClients);
  return true;
}

let treeScrollbarCapBound = null;
const treeSizeObserver = new ResizeObserver(syncTreeScrollbarCap);
let treeScrollbarCaps = null;
let treeScrollbarCapsPromise = null;
let treeScrollbarCapOverlay = null;

function ensureTreeScrollbarCapOverlay(caps) {
  if (treeScrollbarCapOverlay) return treeScrollbarCapOverlay;
  const create = (src) => {
    const image = document.createElement("img");
    image.alt = "";
    image.setAttribute("aria-hidden", "true");
    image.src = src;
    image.style.cssText = "position:fixed;z-index:13;display:none;pointer-events:none;" +
      `width:${caps.width}px;height:${caps.height}px;image-rendering:pixelated;`;
    document.body.append(image);
    return image;
  };
  const overlay = {
    top: create(caps.top),
    bottom: create(caps.bottom),
    ready: false,
  };
  // The browser snaps a fixed image's top to a whole CSS row; the transform is
  // applied after that snap and lands the bottom cap on the native device row.
  overlay.bottom.style.transform = "translateY(0.3333px)";
  treeScrollbarCapOverlay = overlay;
  Promise.all([overlay.top.decode(), overlay.bottom.decode()]).then(() => {
    overlay.ready = true;
    syncTreeScrollbarCap();
  }).catch(() => undefined);
  return overlay;
}

function loadTreeScrollbarCaps() {
  if (!runtimeConfig.nativeIcons || document.documentElement.dataset.theme !== "light") {
    return Promise.resolve(null);
  }
  if (treeScrollbarCapsPromise) return treeScrollbarCapsPromise;
  treeScrollbarCapsPromise = fetch("/api/native/scrollbar-caps", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }).then(response => {
    if (!response.ok) throw new Error(`native scrollbar HTTP ${response.status}`);
    return response.json();
  }).then(payload => {
    if (typeof payload?.top !== "string" || typeof payload?.bottom !== "string" ||
        !(payload.width > 0) || !(payload.height > 0)) {
      throw new Error("native scrollbar response is invalid");
    }
    treeScrollbarCaps = {
      width: payload.width,
      height: payload.height,
    };
    ensureTreeScrollbarCapOverlay(payload);
    syncTreeScrollbarCap();
    return treeScrollbarCaps;
  }).catch(() => {
    treeScrollbarCapsPromise = null;
    return null;
  });
  return treeScrollbarCapsPromise;
}

function syncTreeScrollbarCap() {
  const tree = el.channelTree;
  const resizer = document.querySelector('[data-column-resizer="channels"]');
  if (!tree || !resizer) return;
  const trackHeight = tree.clientHeight;
  const overflow = tree.scrollHeight - trackHeight;
  // The heading lives outside the tree. Overlay scrollbars use no layout width.
  const gutter = tree.offsetWidth - tree.clientWidth;
  el.channelsPanel.style.setProperty("--tree-scrollbar-width", gutter + "px");
  // The server card is a sibling of the scroll container, above its first row.
  const offset = Math.min(100, Math.max(0, tree.scrollTop));
  el.channelsPanel.style.setProperty("--tree-heading-offset", offset + "px");
  el.channelsPanel.classList.toggle("tree-scrolled", offset > 0);
  const overlay = treeScrollbarCapOverlay;
  if (trackHeight <= 0 || overflow <= 0) {
    resizer.style.setProperty("--ts-tree-thumb-height", "0px");
    if (overlay) {
      overlay.top.style.display = "none";
      overlay.bottom.style.display = "none";
    }
    return;
  }
  const ratio = Math.min(1, Math.max(0, tree.scrollTop / overflow));
  const thumbHeight = trackHeight * trackHeight / tree.scrollHeight;
  const thumbTop = ratio * (trackHeight - thumbHeight);
  const inset = 8 / 3;
  resizer.style.setProperty("--ts-tree-thumb-top", `${thumbTop + inset}px`);
  resizer.style.setProperty("--ts-tree-thumb-height", `${Math.max(0, thumbHeight - inset * 2)}px`);
  if (!overlay || !overlay.ready || !treeScrollbarCaps) return;
  const rect = tree.getBoundingClientRect();
  if (rect.width <= 0 || document.documentElement.dataset.theme !== "light") {
    overlay.top.style.display = "none";
    overlay.bottom.style.display = "none";
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const left = Math.floor((rect.left + tree.clientWidth) * dpr) / dpr;
  const top = Math.floor((rect.top + thumbTop) * dpr) / dpr;
  const bottom = Math.ceil((rect.top + thumbTop + thumbHeight) * dpr) / dpr -
    treeScrollbarCaps.height;
  for (const [image, y] of [[overlay.top, top], [overlay.bottom, bottom]]) {
    image.style.left = `${left}px`;
    image.style.top = `${y}px`;
    image.style.display = "block";
  }
}

function bindTreeScrollbarCap() {
  const tree = el.channelTree;
  if (!tree || treeScrollbarCapBound === tree) return;
  treeScrollbarCapBound = tree;
  el.serverHeading.addEventListener("focusin", () => {
    if (!isMobileLayout()) tree.scrollTop = 0;
  });
  el.serverHeading.addEventListener("wheel", event => {
    if (event.ctrlKey || !event.deltaY || isMobileLayout() || tree.scrollHeight <= tree.clientHeight) return;
    cancelTreeReveal();
    const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? tree.clientHeight : 1;
    event.preventDefault();
    tree.scrollTop += event.deltaY * scale;
  }, { passive: false });
  tree.addEventListener("scroll", () => {
    treeScrollIdleAt = performance.now() + 150;
    syncTreeScrollbarCap();
  }, { passive: true });
  void loadTreeScrollbarCaps();
}

function channelIconMarkup(capacity) {
  const channelIcons = capacity.iconLayers || [
    { id: capacity.primaryIcon, nativeName: capacity.primaryIcon },
  ];
  return '<span class="tree-channel-icon tsv-icon tsv-icon-stack tsv-server-tree-icon channel">' +
    '<span class="tsv-icon tsv-item-icon-stack">' +
    channelIcons.map((layer, index) =>
      nativeIcon(
        layer.id,
        [
          "tsv-icon",
          index === 0 ? "tree-channel-base" : "tree-channel-status",
          layer.nativeName === "channel-status-restricted" ? "tsv-icon-portrait" : "",
        ].filter(Boolean).join(" "),
        layer.nativeName,
      )
    ).join("") +
    '</span></span>';
}

const channelPreviewKeys = new WeakMap();

function renderChannelPreview(content, occupants, collapsed) {
  const previous = content.querySelector(".channel__user-preview");
  if (!collapsed && !previous) return;
  const visible = collapsed && occupants.length > 0 && content.querySelector(".channel-name");
  const members = visible ? occupants.slice(0, 5) : [];
  const key = visible && JSON.stringify([occupants.length, members.map(person =>
    [person.id, person.uid, person.nickname, treeMemberAvatarUrl(person)])]);
  if (previous && channelPreviewKeys.get(previous) === key) return;
  if (previous?.contains(nativeTooltipTarget)) hideNativeToolTooltip();
  previous?.remove();
  if (!visible) return;

  const preview = document.createElement("div");
  preview.className = "channel__user-preview tsv-mar-l";
  channelPreviewKeys.set(preview, key);
  for (const person of members) {
    const url = treeMemberAvatarUrl(person);
    const avatar = document.createElement("div");
    const fallback = channelPreviewFallback(person);
    avatar.className = "channel__user-preview__avatar";
    avatar.dataset.tsvTooltip = person.nickname;
    avatar.setAttribute("aria-label", person.nickname);
    avatar.dataset.initials = fallback.initials;
    avatar.classList.toggle("small", fallback.initials.length > 1);
    avatar.style.backgroundColor = fallback.background;
    avatar.style.color = fallback.inverted ? "var(--tsv-font-color-invert)" : "";
    if (url) {
      const image = document.createElement("img");
      image.alt = "";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => image.remove(), { once: true });
      image.src = url;
      avatar.append(image);
    }
    bindNativeToolTooltip(avatar);
    preview.append(avatar);
  }
  if (occupants.length > 5) {
    const count = document.createElement("div");
    count.className = "channel__user-preview__avatar tsv-font-subtitle small";
    count.dataset.initials = "+" + Math.min(99, occupants.length - 5);
    preview.append(count);
  }
  content.querySelector(".tsv-flex-grow").before(preview);
}

function syncTreeBranch(item, nested, channel, occupants) {
  const content = item.querySelector(".ts-server-tree-item-node-content");
  const spacer = item.classList.contains("channel-spacer");
  const hasChildren = nested.childElementCount > 0;
  const moderated = !spacer && channel.neededTalkPower > 0;
  const collapsed = foldedChannels.has(channel.id);
  if (nested.hidden !== collapsed) nested.hidden = collapsed;
  content.classList.toggle("ts-server-tree-item-node-with-childs", hasChildren);
  content.classList.toggle("ts-server-tree-item-key-without-chevron", !hasChildren && !spacer);
  renderChannelPreview(content, occupants, collapsed);

  // A move can change both the expander and the full-channel icon without a new channel snapshot.
  if (!spacer && item.dataset.occupancy !== String(occupants.length)) {
    item.dataset.occupancy = String(occupants.length);
    const capacity = globalThis.TeamSpeakChannelCapacity.describeChannelCapacity(channel, occupants.length);
    if (item.classList.contains("is-full") !== capacity.full) {
      item.classList.toggle("is-full", capacity.full);
      content.querySelector(".tree-channel-icon").outerHTML = channelIconMarkup(capacity);
      hydrateTreeChannelAvatar(item, channel);
    }
  }
  const current = content.querySelector(".tsv-item-accessory");
  if (current && Boolean(current.querySelector(".ts-expander")) === hasChildren &&
      Boolean(current.querySelector(".ts-server-tree-item-tag")) === moderated) return;
  if (current?.contains(nativeTooltipTarget)) hideNativeToolTooltip();
  current?.remove();
  if (!hasChildren && !moderated) return;
  const accessory = document.createElement("div");
  accessory.className = "tsv-item-accessory";
  if (moderated) {
    const tag = document.createElement("span");
    tag.className = "ts-server-tree-item-tag";
    tag.textContent = "M";
    tag.dataset.tsvTooltip = t("channel.flags.moderated");
    bindNativeToolTooltip(tag, 350);
    accessory.append(tag);
  }
  if (hasChildren) {
    const fold = document.createElement("div");
    fold.className = "ts-expander ts-collapse-control";
    fold.classList.toggle("collapsed", collapsed);
    fold.innerHTML =
      '<svg role="presentation" width="22" height="22" viewBox="0 0 22 22" '
      + 'name="item-expand" shape-rendering="geometricPrecision" '
      + 'class="tsv-icon ts-expander-chevron tsv-icon-item-expand" style="fill: none;">'
      + '<path d="M7.5 9L10.9059 12.8925C10.9557 12.9494 11.0443 12.9494 '
      + '11.0941 12.8925L14.5 9" stroke-width="1.75" stroke-linecap="round" '
      + 'class="tsv-icon-base-stroke"/></svg>';
    fold.addEventListener("click", event => {
      event.stopPropagation();
      cancelTreeReveal();
      const anchor = captureTreeAnchor();
      nested.hidden = !nested.hidden;
      if (nested.hidden) foldedChannels.add(channel.id);
      else foldedChannels.delete(channel.id);
      fold.classList.toggle("collapsed", nested.hidden);
      const members = nested.hidden
        ? workspaceMembersByChannel(new Set([channel.id])).get(channel.id) ?? []
        : [];
      renderChannelPreview(content, members, nested.hidden);
      restoreTreeAnchor(anchor);
      syncTreeScrollbarCap();
    });
    accessory.append(fold);
  } else {
    const spacing = document.createElement("span");
    spacing.className = "ts-tag-spacing";
    accessory.append(spacing);
  }
  content.append(accessory);
}

function captureTreeAnchor() {
  const tree = el.channelTree;
  const scrollTop = tree.scrollTop;
  if (!scrollTop || !tree.clientHeight) return { scrollTop };
  const bounds = tree.getBoundingClientRect();
  const x = bounds.left + tree.clientWidth / 2;
  // Sample below any pinned heading and skip the gaps between rows.
  for (let y = bounds.top + 1; y < bounds.bottom; y += 12) {
    const row = document.elementFromPoint(x, y)?.closest("[data-tree-key]");
    if (row && tree.contains(row)) {
      return { scrollTop, row: row.dataset, offset: row.getBoundingClientRect().top - bounds.top };
    }
  }
  return { scrollTop };
}

function findTreeRow(key) {
  if (!key?.treeKey) return null;
  const row = el.channelTree.querySelector(`[data-tree-key="${CSS.escape(key.treeKey)}"]`);
  return row?.dataset.clientUid === key.clientUid ? row : null;
}

function restoreTreeAnchor(anchor) {
  const tree = el.channelTree;
  const row = findTreeRow(anchor.row);
  if (!row?.getClientRects().length) {
    tree.scrollTop = anchor.scrollTop;
    return;
  }
  const offset = row.getBoundingClientRect().top - tree.getBoundingClientRect().top;
  tree.scrollTop += offset - anchor.offset;
}

function buildChannelTree() {
  cancelTreeReveal();
  const anchor = captureTreeAnchor();
  el.channelTree.dataset.background = String(workspacePreferences.channelBackground);
  const compact = workspacePreferences.treeStyle === "compact";
  el.channelTree.dataset.treeStyle = workspacePreferences.treeStyle;
  const byParent = channelsByParent();
  const capacityModel = globalThis.TeamSpeakChannelCapacity;
  if (!capacityModel) throw new Error("Channel capacity model is unavailable.");
  const clientsByChannel = workspaceMembersByChannel();

  const visited = new Set();
  const renderLevel = (parentID, treeIndent = 0) => {
    if (visited.has(parentID)) return null;
    visited.add(parentID);
    const list = orderedChannels(byParent.get(parentID) || []);
    if (list.length === 0) return null;
    const ul = document.createElement("ul");
    for (const ch of list) {
      if (ch.id === parentID) continue;
      const li = document.createElement("li");
      const item = document.createElement("div");
      item.dataset.cid = ch.id;
      item.className = "channel-item ts-server-tree-item-leaf channel";
      // Find in Tree and focus recovery must work without adding a tab stop for every channel.
      item.tabIndex = -1;
      item.style.paddingLeft = channelTreeIndent(treeIndent);
      updateChannelRow(item);
      const spacer = parseChannelSpacer(ch.name);
      const channelRenaming = !spacer && treeRename?.kind === "channel" && treeRename.id === ch.id;
      const occupants = clientsByChannel.get(ch.id) || [];
      const bannerSource = workspacePreferences.showChannelBanners
        ? String(ch.bannerGfxUrl ?? "").trim()
        : "";
      const directBannerUrl = browserChannelBannerUrl(bannerSource);
      const ts3Banner = bannerSource.toLowerCase().startsWith("ts3image:")
        ? parseTs3ImageSource(bannerSource)
        : null;
      const bannerFailureKey = `${ch.id}\u0000${bannerSource}`;
      const hasBanner =
        Boolean(directBannerUrl || ts3Banner) &&
        !failedTreeChannelBannerSources.has(bannerFailureKey);
      const displayClasses = spacer
        ? [...spacer.displayClasses]
        : ["ts-server-tree-item-text"];
      if (hasBanner) displayClasses.push("banner");
      const node = document.createElement("div");
      node.className = "ts-server-tree-item-node";
      const content = document.createElement("div");
      content.className = "ts-server-tree-item-node-content channel";
      if (spacer) {
        item.classList.add("channel-spacer", "spacer");
        if (spacer.isRepeat) item.dataset.repeatSpacerText = spacer.text;
        if (spacer.isNoText) {
          const spacerText = document.createElement("span");
          spacerText.className = displayClasses.join(" ");
          content.append(spacerText);
        } else {
          const spacerText = document.createElement("span");
          spacerText.className = [
            "ts-server-tree-channel-info",
            "tsv-tree-preserve-spaces",
            ...displayClasses,
          ].join(" ");
          const innerText = document.createElement("span");
          innerText.textContent = spacer.text.repeat(spacer.isRepeat ? 64 : 1);
          spacerText.append(innerText);
          content.append(spacerText);
        }
        node.append(content);
        item.append(node);
        item.title = ch.name;
      } else {
        const capacity = capacityModel.describeChannelCapacity(ch, occupants.length);
        item.classList.toggle("is-full", capacity.full);
        item.classList.toggle("has-password", ch.passwordProtected === true);
        item.dataset.occupancy = String(occupants.length);
        const icon = channelIconMarkup(capacity);
        content.innerHTML = channelRenaming
          ? icon
          : icon
            + `<span class="channel-name ts-server-tree-channel-info tsv-tree-preserve-spaces ${
              displayClasses.join(" ")
            }"><span>${escapeHtml(ch.name)}</span></span>`;
        node.append(content);
        item.append(node);
        hydrateTreeChannelAvatar(item, ch);
      }
      const flexGrow = document.createElement("div");
      flexGrow.className = "tsv-flex-grow";
      content.append(flexGrow);
      if (channelRenaming) {
        item.classList.add("is-editing");
        item.dataset.renaming = "true";
        content.append(createTreeRenameInput());
      }
      const staticBannerSrc = directBannerUrl
        ? ` src="${escapeHtml(directBannerUrl)}"`
        : "";
      item.classList.toggle("ts-server-tree-item-has-banner", hasBanner);
      item.dataset.bannerSource = bannerSource;
      const bannerIndent = channelTreeIndent(treeIndent);
      if (hasBanner) {
        const bannerMarkup =
          '<div class="ts-server-tree-item-background-image loading" aria-hidden="true"'
          + ` style="--margin-left:${bannerIndent}">`
          + `<img class="ts-server-tree-item-background-image__img"${staticBannerSrc}`
          + ' data-static-banner alt="" loading="lazy" referrerpolicy="no-referrer"'
          + ` style="--margin-left:${channelTreeInverseIndent(treeIndent)}">`
          + (spacer?.isNoText
            ? ""
            : `<div class="ts-server-tree-item-background-image-blur ${
              displayClasses.join(" ")
            }"></div>`)
          + '</div>';
        item.insertAdjacentHTML("beforeend", bannerMarkup);
      } else if (workspacePreferences.channelBackground) {
        item.insertAdjacentHTML("beforeend",
          `<div class="ts-server-tree-item-background-no-image" aria-hidden="true" style="margin-left:${bannerIndent}"></div>`,
        );
      }
      item.insertAdjacentHTML("beforeend",
        hasBanner
          ? `<div class="tsv-item-highlight-extra translucent" aria-hidden="true" style="margin-left:${bannerIndent}"></div>`
          : `<div class="tsv-item-highlight${bannerSource ? " translucent" : ""}" aria-hidden="true" style="margin-left:${bannerIndent}"></div>`,
      );
      if (hasBanner) {
        hydrateTreeChannelBanner(item, bannerSource, bannerIndent);
        item.addEventListener("mouseenter", () => {
          showAnimatedTreeChannelBanner(item, bannerSource);
        });
        item.addEventListener("mouseleave", () => {
          resetTreeBanner(item);
        });
      }
      let lastPointerType;
      item.addEventListener("pointerdown", event => { lastPointerType = event.pointerType; });
      item.addEventListener("keydown", event => {
        if (event.target !== item || event.repeat || event.altKey || channelRenaming ||
            (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        event.stopPropagation();
        handleChannelRowClick(event, ch.id, !spacer);
      });
      item.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        if (treeRename?.kind === "channel" && treeRename.id === ch.id) return;
        handleChannelRowClick(event, ch.id, !spacer, lastPointerType);
      });
      const row = document.createElement("div");
      row.className = "tree-row";
      const nested = document.createElement("ul");
      row.appendChild(item);
      const dragImageNode = item.querySelector(
        ":scope > .ts-server-tree-item-node > .ts-server-tree-item-node-content",
      ) || item;
      treeSelection.bind(item, "c:" + ch.id, row, dragImageNode);
      workspaceActions.bindFileTreeDrop(row, item, ch);
      bindWorkspaceMenu(item, event => workspaceActions.channel(event, ch));
      item.addEventListener("mousedown", event => {
        if (event.button !== 1 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
        event.preventDefault();
        if (runtimeConfig.channelFiles) workspaceActions.openChannelFiles(ch);
      });
      if (!spacer) {
        row.append(workspaceMenuButton("workspace-channel-actions", event => workspaceActions.channel(event, ch)));
      }
      li.appendChild(row);
      for (const person of occupants) {
        const memberRenaming = treeRename?.kind === "member" && treeRename.id === person.id && person.isSelf;
        const leaf = document.createElement("li");
        const member = createWorkspaceMemberItem(person, {
          compact,
          renaming: memberRenaming,
        });
        leaf.appendChild(member);
        nested.appendChild(leaf);
      }
      const children = renderLevel(ch.id, treeIndent + 1);
      if (children) {
        if (workspacePreferences.clientsBeforeChannels) nested.append(...children.children);
        else nested.prepend(...children.children);
      }
      syncTreeBranch(item, nested, ch, occupants);
      li.appendChild(nested);
      ul.appendChild(li);
    }
    return ul;
  };

  const focusedEditor = treeRename?.editor?.contains(document.activeElement) ? document.activeElement : null;
  const recordingFocused = document.activeElement?.matches(".recording[role=button]");
  const focusedNode = document.activeElement?.closest(".channel-item, .tree-person");
  const focusKey = el.channelTree.contains(focusedNode) ? focusedNode.dataset : null;
  const root = renderLevel("0");
  if (el.channelTree.contains(nativeTooltipTarget)) hideNativeToolTooltip();
  resetTreeBanner();
  el.channelTree.replaceChildren(...(root ? [root] : []));
  restoreTreeAnchor(anchor);
  if (el.channelTree.querySelector("[data-repeat-spacer-text]")) {
    requestAnimationFrame(() => {
      for (const item of el.channelTree.querySelectorAll("[data-repeat-spacer-text]")) {
        updateRepeatSpacerText(item);
      }
    });
  }
  if (treeRename?.editor && !treeRename.editor.isConnected) {
    clearTreeRenameFocusTimer();
    treeRename = null;
  }
  applyWhisperPreview();
  if (runtimeConfig.nativeText) hydrateNativeChannelTitles(el.channelTree);
  if (runtimeConfig.nativeIcons) {
    for (const row of el.channelTree.querySelectorAll(".tree-person:not(.self)")) {
      const name = row.querySelector(".tree-person-nickname")?.textContent?.trim();
      if (name) void upgradeMemberAvatarRaster(row, { enabled: true, name });
    }
  }
  bindTreeScrollbarCap();
  treeSizeObserver.disconnect();
  treeSizeObserver.observe(el.channelTree);
  if (root) treeSizeObserver.observe(root);
  syncTreeScrollbarCap();
  if (focusedEditor?.isConnected) {
    focusedEditor.focus({ preventScroll: true });
  } else if (focusKey) {
    const replacement = findTreeRow(focusKey);
    const badge = recordingFocused ? replacement?.querySelector(".recording[role=button]") : null;
    (badge ?? replacement)?.focus({ preventScroll: true });
  }
}

function syncLocalRecordingStatus(status) {
  const previous = state.recordingStatus;
  state.recordingStatus = status && typeof status === "object" ? status : null;
  const self = state.clients.find(client => client.type === 0 && (client.isSelf || client.id === state.clid));
  if (self) self.isRecording = state.recordingStatus?.isRecording === true;

  if (el.recordingStatusButton) {
    const recording = state.recordingStatus?.isRecording === true;
    const paused = state.recordingStatus?.isPaused === true;
    el.recordingStatusButton.hidden = !recording;
    el.recordingStatusButton.classList.toggle("is-paused", paused);
    el.recordingStatusButton.classList.toggle("tsv-icon-recording-paused", paused);
    el.recordingStatusButton.title = paused
      ? t("server.recording.status.paused")
      : t("server.recording.title");
    el.recordingStatusButton.setAttribute("aria-label", el.recordingStatusButton.title);
  }
  const pauseChanged = Boolean(previous?.isPaused) !== Boolean(state.recordingStatus?.isPaused);
  const recordingChanged =
    Boolean(previous?.isRecording) !== Boolean(state.recordingStatus?.isRecording);
  // Pausing changes the local controls while peers still see an active recording.
  if (recordingChanged || pauseChanged) publishSession();
  if (recordingChanged) {
    renderChannels();
    const row = el.clientList.querySelector(":scope > .client-item.self");
    if (row && self) refreshWorkspaceClientItem(row, self);
    syncAudioClientState();
  }
}

function appendRecordingBadge(member, person) {
  if (person.isRecording !== true) return;
  const groups = document.createElement("span");
  groups.className = "ts-server-tree-item-groups recording";
  groups.title = person.isSelf ? t("server.recording.title") : t("client.info.recording");
  if (person.isSelf) {
    groups.setAttribute("role", "button");
    groups.tabIndex = 0;
    groups.setAttribute("aria-label", groups.title);
    groups.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      workspaceActions.openLocalRecording();
    });
    groups.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      workspaceActions.openLocalRecording();
    });
  }
  const after = document.createElement("span");
  after.className = "after";
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.classList.add("ui-icon", "tsv-icon-status-recording");
  icon.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "/ts-icons.svg#status_recording");
  icon.append(use);
  const label = document.createElement("span");
  label.className = "ts-server-tree-recording-label";
  label.textContent = t("client.info.recording.short");
  after.append(icon, label);
  groups.append(after);
  member.append(groups);
}

function renderChannels({ rebuildTree = true } = {}) {
  voiceMenus?.sync();
  renderActiveWorkspaceTitle();
  const channelName = state.channels.find(channel => channel.id === state.cid)?.name || "";
  $("#voice-channel-name").textContent = channelName;
  chatSessions.setClients(state.clients);
  chatSessions.setCurrentChannel(state.cid);
  updateChatHeading();
  renderChatTabs();
  if (rebuildTree && !treeSelection.isDragging()) {
    buildChannelTree();
    treeSelection.paint();
  }
  applyWhisperPreview();
  refreshDirectory();
}

function workspaceMemberMatchesItem(item, member) {
  if (item?.kind !== "member" || !member) return false;
  if (String(item.id) !== String(member.id)) return false;
  return !item.uid || !member.uid || String(item.uid) === String(member.uid);
}

// The member details DOM is rebuilt whenever one of these fields changes. High-frequency
// fields such as talking are patched separately and must not invalidate tooltips or drafts.
const MEMBER_DETAIL_RENDER_FIELDS = Object.freeze([
  "nickname", "description", "avatar", "flagAvatar", "iconId", "badges", "signedBadges",
  "hasMyTeamSpeak", "myTeamSpeakId", "myTeamSpeakAvatar", "metaData", "userTag",
  "away", "awayMessage", "isPrioritySpeaker", "isChannelCommander",
  "inputMuted", "outputMuted", "outputOnlyMuted", "inputHardware", "outputHardware", "isMuted",
  "talkPower", "isTalker", "talkRequest", "talkRequestMsg", "needsTalkPower",
  "channelGroupId", "channelGroupInheritedChannelId", "serverGroups",
  "lastConnected", "created", "country", "location", "totalConnections",
  "version", "platform", "uid", "dbId",
  "monthBytesUploaded", "monthBytesDownloaded",
]);

function memberDetailsNeedRender(previous, next) {
  if (!previous || !next) return true;
  for (const field of MEMBER_DETAIL_RENDER_FIELDS) {
    const before = previous[field];
    const after = next[field];
    if (before === after) continue;
    const composite = before && typeof before === "object" ||
      after && typeof after === "object";
    if (!composite || JSON.stringify(before) !== JSON.stringify(after)) return true;
  }
  return false;
}

function workspaceMemberForItem(item) {
  if (item?.kind !== "member") return null;
  const live = state.clients.find(member => workspaceMemberMatchesItem(item, member));
  if (live) return live;
  return workspaceMemberMatchesItem(item, workspaceDepartedMember) ? workspaceDepartedMember : null;
}

function captureDepartedWorkspaceMember(departed) {
  if (!workspaceMemberMatchesItem(workspaceItem, departed)) return false;
  workspaceDepartedMember = {
    ...mergeClientFields(workspaceDetail?.client, departed),
    id: workspaceItem.id,
    uid: departed.uid || workspaceItem.uid,
    isDisconnected: true,
  };
  workspaceDetailRequest++;
  workspaceDetailPending = false;
  return true;
}

function discardReplacedClientIdentity(previous, next) {
  const clientId = next?.id ?? previous?.id;
  if (clientId == null) return;
  if (selfDescriptionEditor?.target.id === clientId) selfDescriptionEditor = null;
  clearTalkingFor(clientId);
  treeSelection.remove("m:" + clientId);
  removeClientVoiceDecoders(clientId);
  audio.removeStream(clientId);

  if (workspaceItem?.kind === "member" && String(workspaceItem.id) === String(clientId)) {
    workspaceItem = { kind: "member", id: clientId, uid: next?.uid || "" };
    workspaceDetail = null;
    workspaceDepartedMember = null;
    workspaceDetailRequest++;
    workspaceDetailPending = false;
  } else if (workspaceDepartedMember &&
      (String(workspaceDepartedMember.id) === String(clientId) ||
       (previous?.uid && workspaceDepartedMember.uid === previous.uid))) {
    workspaceDepartedMember = null;
  }
}

function workspaceTargetKeepsDepartedMember(target) {
  return workspaceDepartedMember &&
    workspaceMemberMatchesItem(target, workspaceDepartedMember);
}

function renderWorkspacePanelTitle(title, disconnected = false) {
  const label = document.createElement("span");
  label.className = "ts-workspace-title-text";
  label.textContent = title;
  el.selectedChannelTitle.replaceChildren(label);
  if (!disconnected) return;
  const status = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  status.setAttribute("class", "ui-icon ts-workspace-title-status");
  status.setAttribute("name", "connection-lost");
  status.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "/ts-icons.svg#connection_lost");
  status.append(use);
  el.selectedChannelTitle.append(status);
}

let workspaceHeaderEditButton = null;
let workspaceChannelEditorOpen = false;

function workspaceChannelEditAvailable(channel, permissions) {
  return Boolean(channel && permissions && permissions.actions?.includes("editChannel"));
}

function editWorkspaceChannel(cid, details) {
  const channel = state.channels.find(item => item.id === cid);
  if (!workspaceChannelEditAvailable(channel, details?.permissions)) return false;
  selectChannel(cid);
  workspaceDetailRequest++;
  workspaceDetailPending = false;
  workspaceDetail = details;
  renderWorkspaceItem();
  switchMobileTab("clients-panel");
  return detailsView?.startChannelEdit() ?? false;
}

function editableSelfMember() {
  const member = workspaceMemberForItem(workspaceItem);
  const detail = workspaceDetail?.client;
  if (!state.connected || !member?.isSelf || member.isDisconnected || member.id !== state.clid ||
      !member.uid || detail?.uid !== member.uid || detail.id !== member.id ||
      !workspaceDetail.permissions?.actions?.includes("editClientDescription")) return null;
  return member;
}

function startSelfDescriptionEdit() {
  const self = editableSelfMember();
  if (!self || selfDescriptionEditor) return;
  const socket = state.ws;
  const target = { kind: "member", id: self.id, uid: self.uid };
  const original = self.description ?? workspaceDetail.client.description ?? "";
  const selected = () => workspaceItem?.kind === "member" &&
    workspaceItem.id === target.id && workspaceItem.uid === target.uid;
  const editor = {
    target, socket, value: original, pending: false, error: "",
    cancel() {
      if (selfDescriptionEditor !== editor || editor.pending || !selected()) return;
      selfDescriptionEditor = null;
      renderWorkspaceItem();
      workspaceHeaderEditButton?.focus({ preventScroll: true });
    },
    async save() {
      if (selfDescriptionEditor !== editor || editor.pending || socket !== state.ws) return;
      const current = editableSelfMember();
      if (current?.uid !== target.uid || current.id !== target.id) return;
      if (editor.value === original) return editor.cancel();
      editor.pending = true;
      editor.error = "";
      renderWorkspaceItem();
      const result = await workspaceRequest("itemAction", target, {
        action: "editClientDescription", value: editor.value,
      });
      if (socket !== state.ws || selfDescriptionEditor !== editor) return;
      if (result.error) {
        editor.pending = false;
        editor.error = result.error;
        if (selected()) {
          const restoreFocus = document.activeElement === document.body ||
            activeDetailsEntry?.host.contains(document.activeElement);
          renderWorkspaceItem();
          if (restoreFocus) activeDetailsEntry?.host.querySelector("[data-member-description]")?.focus();
        }
        return;
      }
      // clientUpdated can precede the acknowledgement and contain server-normalized text.
      // The acknowledgement carries no description, so keep the live value until refresh.
      selfDescriptionEditor = null;
      if (!selected()) return;
      setWorkspaceItem(target, true, true);
      workspaceHeaderEditButton?.focus({ preventScroll: true });
    },
  };
  selfDescriptionEditor = editor;
  renderWorkspaceItem();
  activeDetailsEntry?.host.querySelector("[data-member-description]")?.focus();
}

function ensureWorkspaceHeaderEditButton() {
  if (workspaceHeaderEditButton?.isConnected) return workspaceHeaderEditButton;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "shell-button ts-workspace-edit-button";
  button.hidden = true;
  button.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="/ts-icons.svg#item_edit"></use></svg>';
  button.addEventListener("click", () => {
    const item = activeDetailItem();
    if (item?.kind === "channel") editWorkspaceChannel(item.id, workspaceDetail);
    if (item?.kind === "member") startSelfDescriptionEdit();
  });
  el.selectedChannelTitle.after(button);
  workspaceHeaderEditButton = button;
  return button;
}

function updateWorkspaceHeaderEdit(channel, permissions) {
  const button = ensureWorkspaceHeaderEditButton();
  const own = editableSelfMember();
  const available = own ? !selfDescriptionEditor :
    !workspaceChannelEditorOpen && workspaceChannelEditAvailable(channel, permissions);
  button.hidden = !available;
  const key = own ? "client.edit.tooltip" : "channel.edit.tooltip";
  const label = t(key);
  button.title = label;
  button.setAttribute("aria-label", label);
  button.dataset.i18nTitle = key;
  button.dataset.i18nAria = key;
}

el.itemDetails.addEventListener("tsdetailseditoropen", () => {
  workspaceChannelEditorOpen = true;
  if (workspaceHeaderEditButton) workspaceHeaderEditButton.hidden = true;
});
el.itemDetails.addEventListener("tsdetailseditorclose", () => {
  workspaceChannelEditorOpen = false;
  const channel = workspaceItem?.kind === "channel"
    ? state.channels.find(item => item.id === workspaceItem.id)
    : null;
  updateWorkspaceHeaderEdit(channel, workspaceDetail?.permissions);
});

function orderedChannels(channels) {
  const byPrevious = new Map();
  for (const channel of channels) {
    if (channel.order !== undefined && !byPrevious.has(channel.order)) byPrevious.set(channel.order, channel);
  }
  const seen = new Set();
  const ordered = [];
  for (let channel = byPrevious.get("0"); channel && !seen.has(channel.id); channel = byPrevious.get(channel.id)) {
    seen.add(channel.id);
    ordered.push(channel);
  }
  return ordered.concat(channels.filter(channel => !seen.has(channel.id)));
}

function allChannelsInTreeOrder() {
  const byParent = channelsByParent();
  const choices = [];
  const visited = new Set();
  function appendChildren(parent) {
    for (const channel of orderedChannels(byParent.get(parent) ?? [])) {
      if (visited.has(channel.id)) continue;
      visited.add(channel.id);
      choices.push(channel);
      appendChildren(channel.id);
    }
  }
  appendChildren("0");
  return choices;
}

function workspaceSelectionKeys() {
  const byParent = channelsByParent();
  const clientsByChannel = workspaceMembersByChannel();

  const keys = [];
  const visited = new Set();
  const appendChannel = channel => {
    if (visited.has(channel.id)) return;
    visited.add(channel.id);
    keys.push("c:" + channel.id);
    const members = clientsByChannel.get(channel.id) || [];
    if (workspacePreferences.clientsBeforeChannels) {
      keys.push(...members.map(member => "m:" + member.id));
    }
    for (const child of orderedChannels(byParent.get(channel.id) || [])) appendChannel(child);
    if (!workspacePreferences.clientsBeforeChannels) {
      keys.push(...members.map(member => "m:" + member.id));
    }
  };
  for (const channel of orderedChannels(byParent.get("0") || [])) appendChannel(channel);
  return keys;
}

function selectChannel(cid) {
  initialChannelSelectionPending = false;
  if (cid !== state.selectedCid && pendingJoinCid === null) showChannelSwitchStatus("");
  state.selectedCid = cid;
  setWorkspaceItem({ kind: "channel", id: cid });
  updateJoinButton();
  renderWorkspacePanelTitle(state.channels.find(channel => channel.id === cid)?.name || t("nav.clients"));
  renderClients();
}

function updateChannelRow(item) {
  const cid = item.dataset.cid;
  const active = workspaceItem?.kind === "channel" && workspaceItem.id === cid;
  item.classList.toggle("selected", cid === state.selectedCid);
  item.classList.toggle("tsv-selected", item.classList.contains("tree-multi-selected"));
  item.classList.toggle("is-current", cid === state.cid);
  item.classList.toggle("tsv-active", active);
  item.classList.toggle("is-joining", cid === pendingJoinCid);
  if (cid === state.cid) item.setAttribute("aria-current", "location");
  else item.removeAttribute("aria-current");
}

function syncWorkspaceSelectionState() {
  refreshQuickWhisper();
  const selectedMemberIds = new Set(treeSelection.memberIds().map(String));
  const activeKey = workspaceItem?.kind === "member"
    ? "m:" + workspaceItem.id
    : workspaceItem?.kind === "channel"
      ? "c:" + workspaceItem.id
      : "";
  const rows = [
    ...el.channelTree.querySelectorAll("[data-tree-key]"),
    ...el.clientList.querySelectorAll("[data-tree-key]"),
  ];
  for (const row of rows) {
    const key = row.dataset.treeKey || "";
    const selected = row.classList.contains("tree-multi-selected") ||
      (key.startsWith("m:") && selectedMemberIds.has(key.slice(2)));
    const currentChannel = key === "c:" + state.cid;
    row.classList.toggle("tsv-selected", selected);
    row.classList.toggle("tsv-active", key === activeKey);
    row.classList.toggle("is-current", currentChannel);
    if (currentChannel) row.setAttribute("aria-current", "location");
    else row.removeAttribute("aria-current");
    if (row.classList.contains("tree-person")) {
      const highlightActive = row.classList.contains("tsv-active") ||
        row.classList.contains("tsv-selected");
      if (!highlightActive) {
        row.querySelectorAll(":scope > .tree-member-highlight-cap")
          .forEach(image => image.remove());
        row.querySelectorAll(":scope > .tree-member-nick-patch")
          .forEach(image => image.remove());
        row.querySelectorAll(":scope > .tree-member-mute-patch")
          .forEach(image => image.remove());
        row.querySelectorAll(":scope > .tree-member-status-patch")
          .forEach(image => image.remove());
        row.classList.remove("has-native-highlight-caps");
      } else {
        const name = row.querySelector(".tree-person-nickname")?.textContent?.trim();
        if (name) {
          void upgradeMemberHighlightCaps(row, {
            enabled: runtimeConfig.nativeIcons,
            name,
          });
          void upgradeMemberNickPatch(row, {
            enabled: runtimeConfig.nativeIcons,
            name,
          });
          void upgradeMemberMutePatch(row, {
            enabled: runtimeConfig.nativeIcons,
            name,
          });
          void upgradeMemberStatusPatch(row, {
            enabled: runtimeConfig.nativeIcons,
            name,
          });
        }
      }
    }
  }
}

function showChannelSwitchStatus(message, error = false) {
  const status = $("#channel-switch-status");
  status.textContent = message;
  status.hidden = !message;
  status.toggleAttribute("data-error", error);
}

function clearChannelJoin() {
  const wasPending = pendingJoinCid !== null;
  clearTimeout(pendingJoinTimer);
  pendingJoinCid = null;
  pendingJoinPoint = null;
  pendingJoinPassword = "";
  if (wasPending && state.connected) applyMicMode();
  showChannelSwitchStatus("");
}

function clearPendingSelfMoveOrigin() {
  clearTimeout(pendingSelfMoveOriginTimer);
  pendingSelfMoveOriginTimer = null;
  pendingSelfMoveOrigin = null;
}

function schedulePendingSelfMoveOriginCleanup() {
  clearTimeout(pendingSelfMoveOriginTimer);
  pendingSelfMoveOriginTimer = setTimeout(() => {
    pendingSelfMoveOrigin = null;
    pendingSelfMoveOriginTimer = null;
  }, SELF_MOVE_ORIGIN_TIMEOUT_MS);
}

function completeActiveChannelInvite(cid) {
  if (!activeChannelInvite || String(cid) !== activeChannelInvite.channelId) return;
  activeChannelInvite = null;
  inviteJoinRequested = false;
  try {
    history.replaceState(history.state, "", clearChannelInviteFromUrl(location.href));
  } catch (_) {}
}

function matchesChannelJoin({ cid, requestId }) {
  return pendingJoinCid === cid && (requestId == null || requestId === joinRequestId);
}

function failChannelJoin(cid, reason, passwordRequired, code) {
  const point = pendingJoinPoint;
  if (String(pendingSelfMoveOrigin?.targetCid ?? "") === String(cid)) {
    clearPendingSelfMoveOrigin();
  }
  clearChannelJoin();
  queueMicrotask(() => serverSessions.channelsReady());
  updateJoinButton();
  const channel = state.channels.find(entry => entry.id === cid);
  const failure = classifyChannelJoinFailure({ code, reason, passwordRequired });
  const invalid = failure.kind === CHANNEL_JOIN_FAILURE.password;
  const failureCode = failure.code ?? code;
  const promptError = failureCode === undefined
    ? reason
    : t("channel.error_code", { code: failureCode });
  if (workspaceActions.passwordFailed(cid, promptError, invalid)) return;
  if (channel && invalid) {
    workspaceActions.promptChannelPassword(channel, point);
    return;
  }
  if (failure.kind === CHANNEL_JOIN_FAILURE.silent) {
    return;
  }
  if (failure.kind === CHANNEL_JOIN_FAILURE.capacity) {
    showTsNotification({
      title: t("channel.error_title"),
      text: t("channel.capacity_warning"),
      level: "warning",
      tag: "channel-join-capacity",
      groupKey: "channel-join-capacity",
    });
    return;
  }
  showTsNotification({
    title: t("channel.error_title"),
    text: reason || t("channel.error_code", {
      code: failure.code ?? code ?? "unknown",
    }),
    level: "error",
    tag: "channel-join-error",
    groupKey: `channel-join-error:${channel?.id || cid}`,
  });
}

function applyVoiceChannel(cid) {
  if (!state.connected || !cid || cid === "0") return;
  completeActiveChannelInvite(cid);
  const previous = state.cid;
  const wasRequested = pendingJoinCid === cid;
  // The bridge can acknowledge login with cid 0 before the initial self entry.
  // Keep that login's channel password until a real move supersedes it.
  const initialPassword = previous === "0" ? connectionCredentials.channelPassword : "";
  const joinedPassword = wasRequested ? pendingJoinPassword : initialPassword;
  if (
    wasRequested &&
    pendingSelfMoveOrigin &&
    String(pendingSelfMoveOrigin.targetCid) === String(cid)
  ) {
    pendingSelfMoveOrigin.notificationHandled = true;
    schedulePendingSelfMoveOriginCleanup();
  }
  workspaceActions.completeChannelJoin(cid);
  if (previous && previous !== "0" && previous !== cid) {
    // A server move can bypass the normal join request and its capture pause.
    if (!wasRequested) {
      endWhisper();
      endVoiceTransmission();
      endMicPress();
      resetPtt();
      micEncodingRevision++;
      audio.resetMicCapture();
      applyMicMode();
    }
    voiceCodec.resetDecoders();
    audio.resetPlayback({ keepSettings: true });
    clearTalkingState();
  }
  if (wasRequested || pendingJoinCid === null) clearChannelJoin();
  // Deliver a later invitation only after this move has updated the current channel.
  if (wasRequested) queueMicrotask(() => serverSessions.channelsReady());
  if (cid === previous) {
    updateJoinButton();
    return;
  }
  const previousKey = chatSessions.activeKey || chatKeyForChannel(previous);
  if (previousKey) chatSessions.setDraft(previousKey, el.chatInput.value);
  state.cid = cid;
  syncVoiceEncodingProfile();
  syncPrioritySpeakerAudio();
  connectionCredentials.channelPassword = joinedPassword;
  if (reconnectContext) {
    reconnectContext.lastChannelId = cid;
    reconnectContext.channelPassword = joinedPassword;
  }
  if (!state.selectedCid || state.selectedCid === "0" || state.selectedCid === previous) state.selectedCid = cid;
  if (initialChannelSelectionPending) selectInitialCurrentChannel();
  const self = state.clients.find(client => client.isSelf);
  if (self) self.cid = cid;
  invalidateTalkPowerPermission();
  syncTalkPowerPrompts({ channelChanged: true });
  chatSessions.setIdentity({ uid: state.uid, clid: state.clid });
  chatSessions.setClients(state.clients);
  chatSessions.setCurrentChannel(cid);
  const channelKey = chatKeyForChannel(cid);
  chatSessions.ensureSession(channelKey, { title: chatTitleForKey(channelKey) });
  chatSessions.switchChat(channelKey);
  materializeChatSession(channelKey);
  renderActiveChatSession();
  el.chatInput.value = chatSessions.getDraft(channelKey);
  el.chatInput.dispatchEvent(new Event("input", { bubbles: true }));
  refreshChatGroups();
  updateJoinButton();
  addChatLine({ system: t("message.joined"), moderation: true, cid }, channelKey);
  el.chatLog.scrollTop = el.chatLog.scrollHeight;
  if (wasRequested) {
    const notificationPlayed = playNotification(
      NOTIFICATION_EVENT_TYPES.clientMove,
      NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    );
    if (pendingSelfMoveOrigin && String(pendingSelfMoveOrigin.targetCid) === String(cid)) {
      pendingSelfMoveOrigin.notificationPlayed = notificationPlayed;
    }
  }
}

function updateJoinButton() {
  const available = state.connected
    && Boolean(state.selectedCid)
    && state.selectedCid !== state.cid
    && pendingJoinCid === null;
  el.joinBtn.disabled = !available;
  el.mainScreen.classList.toggle("join-available", available);
  $("#chat-send-btn").disabled = pendingJoinCid !== null;
  el.channelTree.querySelectorAll(".channel-item").forEach(updateChannelRow);
}

function isMobileLayout() {
  return window.matchMedia("(max-width: 768px)").matches;
}

function joinChannel(cid, password, point = null) {
  if (!state.connected || !cid || cid === state.cid || pendingJoinCid !== null || !state.channels.some(channel => channel.id === cid)) return false;
  const requestId = ++joinRequestId;
  if (!send({ type: "join", cid, password, requestId })) return false;
  clearTimeout(pendingSelfMoveOriginTimer);
  pendingSelfMoveOriginTimer = null;
  pendingSelfMoveOrigin = {
    sourceCid: state.cid,
    targetCid: cid,
    notificationHandled: false,
    notificationPlayed: false,
  };
  endWhisper();
  pendingJoinCid = cid;
  pendingJoinPoint = point;
  pendingJoinPassword = password || "";
  endMicPress();
  resetPtt();
  applyMicMode();
  pendingJoinTimer = setTimeout(() => {
    if (matchesChannelJoin({ cid, requestId })) failChannelJoin(cid, t("channel.join_timeout"));
  }, 12_000);
  return true;
}

function joinActiveChannelInvite() {
  if (!activeChannelInvite || !state.connected || inviteJoinRequested) return;
  const target = activeChannelInvite;
  if (!state.channels.some(channel => channel.id === target.channelId)) {
    activeChannelInvite = null;
    inviteJoinRequested = false;
    try {
      history.replaceState(history.state, "", clearChannelInviteFromUrl(location.href));
    } catch (_) {}
    showChannelSwitchStatus(
      translationLanguage(language) === "zh" ? "邀请中的频道已不存在。" : "The invited channel no longer exists.",
      true,
    );
    return;
  }
  if (state.cid === target.channelId) {
    completeActiveChannelInvite(target.channelId);
    return;
  }
  inviteJoinRequested = true;
  if (!joinChannel(target.channelId)) inviteJoinRequested = false;
}

function createClientVolumeControl(client, settings) {
  const volumeLabel = document.createElement("div");
  volumeLabel.className = "client-volume";

  const clientVolume = document.createElement("div");
  clientVolume.className = "ts-client-volume client-fader";
  const faderTaper = document.createElement("div");
  faderTaper.className = "audio-fader-taper client-fader";
  const slider = document.createElement("div");
  slider.className = "ts-slider ts-client-volume-slider";
  const track = document.createElement("span");
  track.className = "ts-slider-track";
  track.setAttribute("aria-hidden", "true");
  const fill = document.createElement("span");
  fill.className = "ts-slider-track-fill";
  track.append(fill);

  const zeroMark = document.createElement("span");
  zeroMark.className = "ts-slider-zero-mark";
  zeroMark.style.left = `${AUDIO_FADER_ZERO_UI}%`;
  zeroMark.textContent = "0";
  zeroMark.title = "0 dB";
  zeroMark.setAttribute("aria-hidden", "true");

  const input = document.createElement("input");
  input.type = "range";
  input.className = "ts-slider-input ts-client-volume-input";
  input.min = "0";
  input.max = "100";
  input.step = "0.01";
  input.setAttribute("aria-label", t("client.volume", { nickname: client.nickname }));

  const knob = document.createElement("span");
  knob.className = "ts-slider-knob";
  knob.setAttribute("aria-hidden", "true");
  knob.innerHTML =
    '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
      '<path class="ts-slider-knob-outer" d="M14.782 4.979c.163-.221.188-.515.064-.76a.73.73 0 0 0-.649-.399H1.803a.73.73 0 0 0-.649.399c-.124.245-.099.539.064.76l6.197 8.407A.718.718 0 0 0 8 13.682c.231 0 .448-.11.585-.296l6.197-8.407Z"/>' +
      '<path class="ts-slider-knob-inner" d="M12.371 6.205c.163-.22.187-.514.063-.759a.724.724 0 0 0-.649-.399H4.215c-.275 0-.526.154-.649.399-.124.245-.1.539.063.759l3.786 5.136A.718.718 0 0 0 8 11.637c.231 0 .448-.11.585-.296l3.786-5.136Z"/>' +
    '</svg>';

  const bubble = document.createElement("output");
  bubble.className = "ts-slider-knob-bubble";
  bubble.setAttribute("aria-live", "off");

  slider.append(track, zeroMark, input, knob, bubble);
  faderTaper.append(slider);
  clientVolume.append(faderTaper);
  volumeLabel.append(clientVolume);

  let interaction = createAudioFaderInteractionState({ db: settings.volumeDb });
  const updateView = (db) => {
    const volumeDb = snapDb(db);
    const position = dbToUi(volumeDb);
    const label = formatDb(volumeDb);
    const compactLabel = formatDbCompact(volumeDb);
    input.value = String(position);
    input.setAttribute("aria-valuetext", label);
    bubble.value = compactLabel;
    bubble.textContent = compactLabel;
    clientVolume.style.setProperty("--ts-client-volume-position", `${position}%`);
  };
  const applyActions = (actions) => {
    for (const action of actions) {
      if (action.type !== "live" && action.type !== "commit") continue;
      updateView(action.db);
      const changes = {
        volume: dbToGain(action.db),
        volumeDb: action.db,
      };
      if (action.type === "commit") commitMemberAudio(client, changes);
      else setMemberAudioLive(client, changes, input);
    }
  };

  input.addEventListener("pointerdown", event => {
    interaction = reduceAudioFaderEvent(interaction, {
      type: "pointerdown",
      altKey: event.altKey,
    }).state;
  });
  input.addEventListener("input", () => {
    const result = reduceAudioFaderEvent(interaction, {
      type: "input",
      position: Number(input.value),
    });
    interaction = result.state;
    applyActions(result.actions);
  });
  input.addEventListener("change", () => {
    const result = reduceAudioFaderEvent(interaction, {
      type: "change",
      position: Number(input.value),
    });
    interaction = result.state;
    applyActions(result.actions);
  });
  const refresh = () => {
    const db = clientAudioPreferences(client).volumeDb;
    interaction = createAudioFaderInteractionState({ db });
    updateView(db);
  };
  bindMemberAudioControl(input, client, refresh);
  for (const type of ["blur", "pointercancel"]) {
    input.addEventListener(type, () => {
      if (memberVolumePreview?.control === input) setMemberAudioLive(client, {});
      refresh();
    });
  }

  updateView(settings.volumeDb);
  return { input, volumeLabel };
}

function createWorkspaceClientItem(client) {
  const item = document.createElement("div");
  item.className = "client-item" + (client.isSelf ? " self" : "");
  item.dataset.clientId = String(client.id);
  item.dataset.clientUid = client.uid ?? "";
  if (state.talking.has(client.id)) item.classList.add("talking");
  if (state.whispering.has(client.id)) item.classList.add("whispering");
  const member = createWorkspaceMemberItem(client, {
    compact: workspacePreferences.treeStyle === "compact",
  });
  member.classList.add("client-summary", "volume-expand-target");
  item.append(member);

  if (!client.isSelf && client.type === 0) {
    const settings = clientAudioPreferences(client);
    const volumeToggle = document.createElement("button");
    volumeToggle.type = "button";
    volumeToggle.className = "client-volume-toggle";
    volumeToggle.innerHTML =
      '<svg class="ui-icon" aria-hidden="true"><use href="/ts-icons.svg#audio_output"></use></svg>';
    volumeToggle.setAttribute("aria-expanded", "false");
    volumeToggle.setAttribute("aria-label", t("client.volume", { nickname: client.nickname }));
    volumeToggle.title = t("client.volume", { nickname: client.nickname });

    const controls = document.createElement("div");
    controls.className = "client-audio-controls";
    const { volumeLabel } = createClientVolumeControl(client, settings);
    controls.append(volumeLabel);
    volumeToggle.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const expanded = item.classList.toggle("volume-open");
      volumeToggle.setAttribute("aria-expanded", String(expanded));
    });
    item.append(volumeToggle, controls);
    item.append(workspaceMenuButton(
      "workspace-member-actions",
      event => workspaceActions.member(event, currentWorkspaceClient(client)),
    ));
  }
  return item;
}

function refreshWorkspaceClientItem(wrapper, client) {
  const member = wrapper.querySelector(":scope > .tree-person");
  if (member) {
    refreshWorkspaceMemberNode(
      member,
      client,
      workspacePreferences.treeStyle === "compact",
    );
  }
  wrapper.classList.toggle("self", client.isSelf === true);
  wrapper.classList.toggle("talking", state.talking.has(client.id));
  wrapper.classList.toggle("whispering", state.whispering.has(client.id));
  wrapper.dataset.clientId = String(client.id);
  const volumeLabel = t("client.volume", { nickname: client.nickname });
  wrapper.querySelector(".client-volume-toggle")?.setAttribute("aria-label", volumeLabel);
  if (wrapper.querySelector(".client-volume-toggle")) {
    wrapper.querySelector(".client-volume-toggle").title = volumeLabel;
  }
  wrapper.querySelector(".ts-client-volume-input")?.setAttribute("aria-label", volumeLabel);
}

function renderClients() {
  syncPrioritySpeakerAudio();
  for (const client of state.clients) {
    if (client.isSelf || client.type !== 0) continue;
    const settings = playbackMemberAudio(client);
    audio.setStreamVolumeDb(client.id, settings.volumeDb);
    audio.setStreamMuted(client.id, settings.muted);
  }

  const inChannel = state.clients.filter((client) => client.cid === state.selectedCid);
  inChannel.sort(compareWorkspaceMembers);
  const wrappers = new Map(
    Array.from(el.clientList.querySelectorAll(":scope > .client-item"))
      .map(wrapper => [wrapper.dataset.clientId, wrapper]),
  );
  // Volume controls and menu listeners close over the original identity.
  const desiredUids = new Map(inChannel.map(client => [String(client.id), client.uid ?? ""]));
  for (const [clientId, wrapper] of wrappers) {
    if (desiredUids.get(clientId) === wrapper.dataset.clientUid) continue;
    wrapper.remove();
    wrappers.delete(clientId);
  }

  const empty = el.clientList.querySelector(":scope > .client-empty-state");
  if (inChannel.length === 0) {
    if (!empty) {
      const next = document.createElement("div");
      next.className = "client-empty-state";
      next.textContent = t("client.empty");
      el.clientList.append(next);
    }
    syncWorkspaceSelectionState();
    workspaceActions.updateRecordingContext();
    return;
  }
  empty?.remove();
  for (const client of inChannel) {
    const existing = wrappers.get(String(client.id));
    const wrapper = existing ?? createWorkspaceClientItem(client);
    if (existing) refreshWorkspaceClientItem(wrapper, client);
    el.clientList.append(wrapper);
  }
  treeSelection.paint();
  workspaceActions.updateRecordingContext();
}

function messageClock(date) {
  return date.toLocaleTimeString(normalizeLanguageTag(language), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: !workspacePreferences.chatUse24Hour,
  });
}

function chatSearchTimestamp(value) {
  const at = Number(value);
  if (!Number.isFinite(at)) return "";
  return new Date(at).toLocaleString(normalizeLanguageTag(language), {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: !workspacePreferences.chatUse24Hour,
  });
}

function playPokeNotification() {
  playNotification(
    NOTIFICATION_EVENT_TYPES.textMessage,
    NOTIFICATION_EVENT_SUBTYPES.poked,
  );
}

function playClientUpdateNotification(previous, next) {
  if (!previous || !next) return;
  for (const subtype of notificationClientUpdateSubtypes({ previous, next })) {
    playNotification(NOTIFICATION_EVENT_TYPES.clientUpdate, subtype, {
      selfAway: next.isSelf ? next.away : undefined,
      selfOutputMuted: next.isSelf ? next.outputMuted : undefined,
    });
  }
}

function playTextMessageNotification(message) {
  if (!message) return;
  const outgoing = message.invokerID === state.clid;
  let subType = NOTIFICATION_EVENT_SUBTYPES.fromChannel;
  if (message.targetMode === 1) {
    subType = outgoing ? NOTIFICATION_EVENT_SUBTYPES.toClient : NOTIFICATION_EVENT_SUBTYPES.fromClient;
  } else if (message.targetMode === 3) {
    subType = outgoing ? NOTIFICATION_EVENT_SUBTYPES.toServer : NOTIFICATION_EVENT_SUBTYPES.fromServer;
  } else if (outgoing) {
    subType = NOTIFICATION_EVENT_SUBTYPES.toChannel;
  }
  playNotification(NOTIFICATION_EVENT_TYPES.textMessage, subType);
}

function playNotification(defaultEventType, subType, context = {}) {
  if (!audioPreferences.outputVolume) return false;
  const self = state.clients.find(client => client.isSelf);
  return notificationSounds.play(defaultEventType, subType, {
    away: context.selfAway ?? self?.away === true,
    outputMuted: context.selfOutputMuted ?? outputMuted,
    voiceDeviceId: audioProcessingPreferences.playbackDevice,
    reconnecting: context.reconnecting ?? reconnectController?.active === true,
  });
}

function updateChatPreferences() {
  el.chatForm.dataset.toolbarVisibility = normalizeToolbarVisibility(
    workspacePreferences.chatToolbarVisibility,
  );
  el.chatForm.dataset.richText = workspacePreferences.chatRichText ? "enabled" : "disabled";
  el.chatForm.dataset.mermaidAutoload = normalizeMermaidAutoload(
    workspacePreferences.chatMermaidAutoload,
  );
  el.chatForm.dataset.autoDownloadImages = workspacePreferences.chatAutoDownloadImages ? "enabled" : "disabled";
  el.chatLog.dataset.chatStyle = workspacePreferences.chatStyle;
  el.chatLog.classList.toggle("hide-moderation", !workspacePreferences.chatShowModeration);
  const eventsMenu = $(".events-menu");
  eventsMenu.hidden = !workspacePreferences.notifyEventFeed;
  if (eventsMenu.hidden) delete eventsMenu.dataset.unread;
  el.chatLog.querySelectorAll("time[datetime]").forEach(time => {
    time.textContent = messageClock(new Date(time.dateTime));
  });
  chatSearch?.refresh();
  refreshChatGroups();
}

function isShownChatLine(line) {
  return !line.hidden && (workspacePreferences.chatShowModeration || !line.classList.contains("chat-moderation"));
}

function stampChatGroup(line, previous) {
  if (!line.dataset.sender) return;
  const now = Date.parse(line.querySelector("time").dateTime);
  const previousAt = Date.parse(previous?.querySelector("time")?.dateTime);
  line.classList.toggle("chat-continuation",
    previous?.dataset.conversation === line.dataset.conversation &&
    previous?.dataset.sender === line.dataset.sender && Math.abs(now - previousAt) < 30 * 60 * 1000);
}

function refreshChatGroups() {
  let previous = null;
  for (const line of el.chatLog.children) {
    if (!isShownChatLine(line)) continue;
    stampChatGroup(line, previous);
    previous = line;
  }
}

function appendSessionEvent(notice) {
  const events = $("#session-events");
  events.prepend(notice);
  if (events.children.length > 50) events.lastElementChild.remove();
}

const notificationItems = new Map();
const visibleNotifications = [];
const pendingNotifications = [];
const notificationOverlayHome = el.notificationsOverlay?.parentElement || null;
let notificationSequence = 0;
let notificationGesture = null;

function syncNotificationOverlayHost() {
  if (!el.notificationsOverlay || !notificationOverlayHome) return null;
  const activeModal = [...document.querySelectorAll("dialog[open]")]
    .filter(dialog => dialog.matches(":modal"))
    .at(-1) || null;
  const settingsActivity = document.querySelector("#settings-dialog:not([hidden])");
  const primaryActivity = el.channelTree?.closest(".channels-panel") || null;
  const host = activeModal || settingsActivity || notificationOverlayHome;
  const coordinateHost = settingsActivity || activeModal || primaryActivity || el.layout;
  if (el.notificationsOverlay.parentElement !== host) host.append(el.notificationsOverlay);
  return {
    host,
    coordinateHost,
    absolute: host !== notificationOverlayHome,
    belowTitlebar: !settingsActivity && !activeModal && coordinateHost === primaryActivity,
  };
}

function syncNotificationOverlayBounds() {
  if (!el.notificationsOverlay || el.notificationsOverlay.hidden) return;
  const context = syncNotificationOverlayHost();
  if (!context?.coordinateHost) return;
  const bounds = context.coordinateHost.getBoundingClientRect();
  const fixedWithinDialog = context.host instanceof HTMLDialogElement;
  const position = fixedWithinDialog || !context.absolute ? "fixed" : "absolute";
  const viewportAligned = position === "fixed";
  const titlebarHeight = context.belowTitlebar
    ? Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--tsv-header-height"),
    ) || 44
    : 0;
  el.notificationsOverlay.style.position = position;
  el.notificationsOverlay.style.left = `${viewportAligned ? bounds.left : 0}px`;
  el.notificationsOverlay.style.top =
    `${viewportAligned ? bounds.top + titlebarHeight : titlebarHeight}px`;
  el.notificationsOverlay.style.width = `${bounds.width}px`;
  el.notificationsOverlay.style.maxHeight =
    `${Math.max(0, bounds.height - titlebarHeight)}px`;
}

function clearNotificationTimer(record) {
  if (record?.timer) clearTimeout(record.timer);
  if (record) record.timer = null;
}

function scheduleNotificationTimer(record) {
  clearNotificationTimer(record);
  if (!record || record.displayDuration <= 0 || !record.wrapper?.isConnected) return;
  record.timer = setTimeout(
    () => dismissTsNotification(record),
    record.displayDuration * 1000,
  );
}

function notificationMatchesRecord(record, candidate) {
  if (!record || record.preventGrouping || candidate.preventGrouping) return false;
  if (candidate.groupKey || record.groupKey) {
    return record.groupKey === candidate.groupKey &&
      record.type === candidate.type &&
      record.title === candidate.title;
  }
  return record.type === candidate.type && record.title === candidate.title;
}

function findNotificationRecord(candidate) {
  return visibleNotifications.find(record => notificationMatchesRecord(record, candidate)) ||
    pendingNotifications.find(record => notificationMatchesRecord(record, candidate)) ||
    null;
}

function appendNotificationText(record, incoming) {
  if (incoming.text && !record.text.includes(incoming.text)) {
    record.text = [record.text, incoming.text].filter(Boolean).join(", ");
  }
  record.occurrences = Math.max(1, record.occurrences) + 1;
  if (record.wrapper?.isConnected) {
    renderNotificationRecord(record);
    scheduleNotificationTimer(record);
  }
}

function createNotificationTitleElement(record) {
  const titleElement = document.createElement("div");
  titleElement.className = "ts-notification-title";
  if (record.image) {
    titleElement.classList.add("has-icon");
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "ui-icon ts-notification-icon");
    icon.setAttribute("name", record.image);
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("focusable", "false");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `/ts-icons.svg#${record.image}`);
    icon.append(use);
    titleElement.append(icon);
  }
  titleElement.append(record.title);
  return titleElement;
}

function renderNotificationRecord(record) {
  const wrapper = record.wrapper;
  if (!wrapper?.isConnected) return;
  const occurrences = wrapper.querySelector(".ts-notification-occurrences");
  const occurrenceContainer = wrapper.querySelector(".ts-notification-occurrences-container");
  const previousCount = Number(occurrenceContainer?.dataset.count || "1");
  if (occurrences && occurrenceContainer) {
    occurrences.textContent = `${record.occurrences}x`;
    occurrenceContainer.dataset.count = String(record.occurrences);
    occurrenceContainer.classList.toggle("is-occurrence-hidden", record.occurrences <= 1);
    if (record.occurrences > 1) {
      occurrences.classList.remove("notification-occurrence-enter-active");
      void occurrences.offsetWidth;
      occurrences.classList.add("notification-occurrence-enter-active");
    }
    occurrenceContainer.classList.toggle(
      "notification-occurrence-changed",
      previousCount > 1 && previousCount !== record.occurrences,
    );
  }
  const detail = wrapper.querySelector(
    ".ts-notification-text, .ts-notification-subtitle",
  );
  if (detail) detail.textContent = record.customWidget ? record.subtitle : record.text;
}

function createNotificationRecord({
  titleText,
  textContent,
  subtitle,
  image,
  tag,
  type,
  groupKey,
  occurrences,
  sound,
  displayDuration,
  dismissable,
  hideDismiss,
  preventGrouping,
  removeOnSelect,
  onSelected,
  onDismissed,
  inputPlaceholder,
  maxInputLength,
  expanderLabel,
  expanded,
  showExpander,
  customWidget,
  sender,
  actions,
  inputSubmitAction,
}) {
  notificationSequence += 1;
  const notificationImage = String(image || "").trim();
  const widgetType = ["plain", "info", "announcement", "warning", "error", "poke"]
    .includes(customWidget)
    ? customWidget
    : "";
  return {
    id: notificationSequence,
    key: preventGrouping
      ? `${groupKey || `${type}:${titleText}`}:${notificationSequence}`
      : groupKey || `${type}:${titleText}`,
    type,
    title: titleText,
    text: textContent,
    subtitle: String(subtitle || textContent || ""),
    image: /^[a-z0-9_-]+$/i.test(notificationImage) ? notificationImage : "",
    tag: tag || "",
    groupKey: groupKey || "",
    occurrences: Math.max(1, Number(occurrences) || 1),
    sound: Boolean(sound),
    displayDuration: Number.isFinite(Number(displayDuration))
      ? Math.max(0, Number(displayDuration))
      : 5,
    dismissable: dismissable !== false,
    hideDismiss: Boolean(hideDismiss),
    preventGrouping: Boolean(preventGrouping),
    removeOnSelect: removeOnSelect !== false,
    onSelected: typeof onSelected === "function" ? onSelected : null,
    onDismissed: typeof onDismissed === "function" ? onDismissed : null,
    inputPlaceholder: String(inputPlaceholder || ""),
    maxInputLength: Number.isFinite(Number(maxInputLength))
      ? Math.max(1, Number(maxInputLength))
      : null,
    expanderLabel: String(expanderLabel || (widgetType ? t("universal.more") : "")),
    expanded: Boolean(expanded),
    showExpander: widgetType ? showExpander !== false : Boolean(showExpander),
    customWidget: widgetType,
    sender,
    inputValue: "",
    actions: Array.isArray(actions)
      ? actions.filter(action => action && typeof action.onSelected === "function")
      : [],
    inputSubmitAction: inputSubmitAction && typeof inputSubmitAction.onSelected === "function"
      ? inputSubmitAction
      : null,
    wrapper: null,
    timer: null,
    dismissed: false,
  };
}

function syncNotificationFooter() {
  if (!el.notificationsContainer) return;
  let footer = el.notificationsContainer.querySelector(".ts-notifications-overlay-footer");
  if (visibleNotifications.length < 2) {
    if (footer) footer.hidden = true;
    return;
  }
  if (!footer) {
    footer = document.createElement("div");
    footer.className = "notification-item ts-notifications-overlay-footer";
    footer.id = "ts-notifications-footer";

    const actions = document.createElement("div");
    actions.className = "ts-notificatoin-overlay-footer-actions tsv-effect-view";

    const pending = document.createElement("div");
    pending.className = "ts-notifications-overlay-footer-item ts-notifications-pending";
    pending.title = t("notification.pending.tooltip");
    pending.dataset.i18nTitle = "notification.pending.tooltip";
    const pendingBadge = document.createElement("div");
    pendingBadge.className = "tsv-badge-count";
    pending.append(pendingBadge);

    const dismissAll = document.createElement("button");
    dismissAll.type = "button";
    dismissAll.className =
      "ts-notifications-overlay-footer-item ts-notifications-overlay-action tsv-action";
    dismissAll.title = t("notification.dismiss_all");
    dismissAll.textContent = t("notification.dismiss_all");
    dismissAll.dataset.i18n = "notification.dismiss_all";
    dismissAll.dataset.i18nTitle = "notification.dismiss_all";
    dismissAll.addEventListener("click", dismissAllVisibleNotifications);

    actions.append(pending, dismissAll);
    footer.append(actions);
    el.notificationsContainer.append(footer);
  }
  footer.hidden = false;
  const pendingBadge = footer.querySelector(".tsv-badge-count");
  if (pendingBadge) {
    pendingBadge.textContent = `+ ${pendingNotifications.length}`;
    pendingBadge.parentElement.hidden = pendingNotifications.length === 0;
  }
}

function syncNotificationOverlayVisibility() {
  if (!el.notificationsOverlay) return;
  el.notificationsOverlay.hidden = visibleNotifications.length === 0;
  if (!el.notificationsOverlay.hidden) {
    syncNotificationOverlayHost();
    syncNotificationOverlayBounds();
  }
  syncNotificationFooter();
}

function fillVisibleNotificationSlots(playedSound = false) {
  while (visibleNotifications.length < 5 && pendingNotifications.length) {
    presentNotification(pendingNotifications.shift(), playedSound);
  }
}

function dismissTsNotification(target, { notifyDismissed = true } = {}) {
  const wrapper = target instanceof Element ? target : target?.wrapper;
  const record = target instanceof Element
    ? target.__notificationRecord
    : target;
  if (!record || record.dismissed) return;
  record.dismissed = true;
  clearNotificationTimer(record);
  if (notifyDismissed && typeof record.onDismissed === "function") record.onDismissed(record);

  const visibleIndex = visibleNotifications.indexOf(record);
  if (visibleIndex >= 0) visibleNotifications.splice(visibleIndex, 1);
  const pendingIndex = pendingNotifications.indexOf(record);
  if (pendingIndex >= 0) pendingNotifications.splice(pendingIndex, 1);
  if (notificationItems.get(record.key) === record) notificationItems.delete(record.key);

  if (wrapper?.isConnected) {
    wrapper.classList.add(
      "notification-appear-alt-leave",
      "notification-appear-alt-leave-active",
      "notification-appear-alt-leave-to",
    );
    requestAnimationFrame(() => {
      wrapper.remove();
      syncNotificationOverlayVisibility();
    });
  }
  fillVisibleNotificationSlots();
  syncNotificationOverlayVisibility();
}

function dismissAllVisibleNotifications() {
  const dismissable = visibleNotifications.filter(record => record.dismissable);
  for (const record of dismissable) dismissTsNotification(record);
  fillVisibleNotificationSlots();
  syncNotificationOverlayVisibility();
}

function resetTsNotifications() {
  for (const record of [...visibleNotifications, ...pendingNotifications]) {
    clearNotificationTimer(record);
    record.dismissed = true;
    record.wrapper?.remove();
    if (notificationItems.get(record.key) === record) notificationItems.delete(record.key);
  }
  visibleNotifications.length = 0;
  pendingNotifications.length = 0;
  syncNotificationOverlayVisibility();
}

function updateNotificationGesture(event) {
  if (!notificationGesture || event.pointerId !== notificationGesture.pointerId) return;
  const travel = Math.min(0, Math.max(event.clientY - notificationGesture.originY, -50));
  notificationGesture.travel = travel;
  const distance = Math.abs(travel) / 50;
  el.notificationsContainer.style.transform = `translate(0, ${travel}px)`;
  el.notificationsContainer.style.opacity = String(1 - 0.5 * distance);
  el.notificationsContainer.style.filter = `blur(${2 * distance}px)`;
}

function resetNotificationGesture() {
  notificationGesture = null;
  if (!el.notificationsContainer) return;
  el.notificationsContainer.style.removeProperty("transform");
  el.notificationsContainer.style.removeProperty("opacity");
  el.notificationsContainer.style.removeProperty("filter");
}

function prepareNotification(wrapper, record) {
  wrapper.__notificationRecord = record;
  wrapper.dataset.notificationKey = record.key;
  wrapper.dataset.notificationTag = record.tag;
  wrapper.dataset.notificationType = record.type;
}

function renderPokeNotification(record, widget, titleElement, expandedContent, widgetActions, toggleExpanded) {
  const sender = record.sender;
  const avatarUrl = clientAvatarUrlFor(sender);
  const avatar = document.createElement("div");
  avatar.className = "ts-poke-avatar";
  avatar.innerHTML = nativeIcon("client_detailed_placeholder");
  if (avatarUrl) {
    const image = new Image();
    image.alt = "";
    image.addEventListener("load", () => avatar.replaceChildren(image), { once: true });
    image.src = avatarUrl;
  }
  widget.append(avatar);
  const name = document.createElement("span");
  name.className = "ts-notification-poke-title-text";
  name.textContent = record.title;
  const time = document.createElement("span");
  time.className = "ts-timestamp";
  time.textContent = record.subtitle;
  titleElement.replaceChildren(name, time);
  const body = document.createElement("div");
  body.className = "ts-notification-poke-text";
  body.addEventListener("click", event => {
    if (!event.target.closest("a")) toggleExpanded(event);
  });
  if (sender) {
    const suffix = document.createElement("span");
    suffix.className = "ts-notification-poke-subtitle";
    suffix.textContent = t("channel.chat.events.client.poked_you") + (record.text ? ": " : "");
    body.append(suffix);
  }
  if (record.text) {
    const text = document.createElement("span");
    text.className = "ts-notification-poke-message message-body ts-chat-message-content ts-parsed-text-content";
    renderChatMarkdown(text, record.text, { language, autolink: true });
    body.append(text);
  }
  expandedContent.before(body);

  const close = document.createElement("button");
  close.type = "button";
  close.className = "ts-notification-close";
  close.setAttribute("aria-label", t("universal.dismiss"));
  close.innerHTML = nativeIcon("item_close");
  close.addEventListener("click", () => dismissTsNotification(record));
  widgetActions.append(close);
}

function presentNotification(record, playSound = false) {
  if (!record || record.dismissed || visibleNotifications.length >= 5) return false;
  notificationSequence += 1;
  const wrapper = document.createElement("div");
  wrapper.className = [
    "ts-notification-transition",
    "notification-appear-alt-enter",
    "notification-appear-alt-enter-active",
  ].join(" ");

  const notice = document.createElement("div");
  const noticeVariant = record.customWidget || record.type;
  notice.className = `ts-notification notification-item ts-notification-${noticeVariant}`;
  notice.dataset.notificationTag = record.tag;
  notice.dataset.notificationType = record.type;

  const occurrences = document.createElement("div");
  occurrences.className = "ts-notification-occurrences-container is-occurrence-hidden";
  occurrences.dataset.count = String(record.occurrences);
  const occurrence = document.createElement("span");
  occurrence.className = "ts-notification-occurrences";
  occurrence.textContent = `${record.occurrences}x`;
  occurrences.append(occurrence);

  const titleElement = createNotificationTitleElement(record);

  let input = null;
  const notificationActionContext = action => ({
    record,
    inputValue: input?.value || "",
    action,
    dismiss() {
      dismissTsNotification(record);
    },
    remove() {
      dismissTsNotification(record, { notifyDismissed: false });
    },
  });

  const runNotificationAction = action => {
    try {
      const result = action.onSelected(notificationActionContext(action));
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch {
      // TeamSpeak treats notification action failures as silent.
    }
  };

  const createCommandButton = action => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tsv-button tsv-button-plain ts-notification-command";
    if (action.destructive) button.classList.add("tsv-is-destructive", "is-destructive");
    const label = document.createElement("span");
    label.className = "tsv-button-content";
    label.textContent = action.title || "";
    button.append(label);
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      runNotificationAction(action);
    });
    return button;
  };

  if (record.customWidget) {
    notice.classList.add(`ts-notification-${record.customWidget}`);
    const isPoke = record.customWidget === "poke";
    const widget = document.createElement("div");
    widget.className = [
      "ts-notification-widget",
      `ts-notification-widget-${record.customWidget}`,
      record.expanded ? "ts-notification-widget-expanded" : "",
    ].filter(Boolean).join(" ");

    const content = document.createElement("div");
    content.className = "ts-notification-body";
    const expandedContent = document.createElement("div");
    expandedContent.className = "ts-notification-widget-content";
    let widgetExpander = null;

    const renderExpandedContent = () => {
      input = null;
      expandedContent.replaceChildren();
      widget.classList.toggle("ts-notification-widget-expanded", record.expanded);
      if (widgetExpander) {
        widgetExpander.classList.toggle("collapsed", !record.expanded);
        widgetExpander.setAttribute("aria-expanded", String(record.expanded));
        const currentLabel = widgetExpander.querySelector(".label");
        if (record.expanded) {
          currentLabel?.remove();
        } else if (record.expanderLabel && !currentLabel) {
          const label = document.createElement("span");
          label.className = "label";
          label.textContent = record.expanderLabel;
          widgetExpander.prepend(label);
        }
      }
      if (!record.expanded) return;

      if (record.subtitle && !isPoke) {
        const subtitle = document.createElement("div");
        subtitle.className = "ts-notification-subtitle tsv-flex-grow";
        subtitle.textContent = record.subtitle;
        expandedContent.append(subtitle);
      }

      if (record.inputPlaceholder !== "" || record.inputSubmitAction) {
        const inputBar = document.createElement("div");
        inputBar.className = "tsv-bar tsv-no-padding";
        const inputItem = document.createElement("div");
        inputItem.className = "tsv-bar-item tsv-no-padding tsv-flex-grow";
        input = document.createElement("input");
        input.className = "ts-input ts-notification-input";
        input.type = "text";
        input.placeholder = record.inputPlaceholder;
        input.value = record.inputValue;
        if (record.maxInputLength !== null) input.maxLength = record.maxInputLength;
        input.autocomplete = "off";
        input.addEventListener("input", () => {
          record.inputValue = input.value;
        });
        input.addEventListener("keydown", event => {
          if (event.key !== "Enter" || event.isComposing || !record.inputSubmitAction) return;
          event.preventDefault();
          event.stopPropagation();
          runNotificationAction(record.inputSubmitAction);
        });
        inputItem.append(input);

        if (record.inputSubmitAction) {
          const submit = document.createElement("button");
          submit.type = "button";
          submit.className =
            "ts-text-input-box-accept tsv-action ts-notification-input-submit";
          submit.setAttribute("aria-label", record.inputSubmitAction.title || "");
          submit.title = record.inputSubmitAction.title || "";
          const submitIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          submitIcon.setAttribute("class", "ui-icon tsv-icon");
          submitIcon.setAttribute("aria-hidden", "true");
          const submitUse = document.createElementNS("http://www.w3.org/2000/svg", "use");
          submitUse.setAttribute("href", isPoke ? "/ts-icons.svg#chat_send" : "/ts-icons.svg#navigation_forward");
          submitIcon.append(submitUse);
          submit.append(submitIcon);
          submit.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            runNotificationAction(record.inputSubmitAction);
          });
          inputItem.append(submit);
        }

        inputBar.append(inputItem);
        expandedContent.append(inputBar);
        setTimeout(() => input?.focus(), 10);
      }

      if (record.actions.length) {
        const actionBar = document.createElement("div");
        actionBar.className =
          "ts-notification-actions-h tsv-bar tsv-no-padding";
        for (const action of record.actions) {
          const actionItem = document.createElement("div");
          actionItem.className = "tsv-bar-item";
          actionItem.append(createCommandButton(action));
          actionBar.append(actionItem);
        }
        expandedContent.append(actionBar);
      }
    };

    const toggleExpanded = event => {
      if (!record.showExpander) return;
      event.stopPropagation();
      record.expanded = !record.expanded;
      renderExpandedContent();
    };
    titleElement.addEventListener("click", toggleExpanded);

    content.append(titleElement);
    content.append(expandedContent);

    const widgetActions = document.createElement("div");
    widgetActions.className = "ts-notification-actions";
    if (record.showExpander) {
      widgetExpander = document.createElement(isPoke ? "button" : "div");
      if (isPoke) {
        widgetExpander.type = "button";
        widgetExpander.setAttribute("aria-label", record.expanderLabel);
      }
      widgetExpander.className = record.expanded
        ? "ts-expander"
        : "ts-expander collapsed";
      if (!record.expanded && record.expanderLabel) {
        const label = document.createElement("span");
        label.className = "label";
        label.textContent = record.expanderLabel;
        widgetExpander.append(label);
      }
      const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      chevron.setAttribute("class", "ui-icon tsv-icon ts-expander-chevron");
      chevron.setAttribute("name", "item_expand");
      chevron.setAttribute("aria-hidden", "true");
      const chevronUse = document.createElementNS("http://www.w3.org/2000/svg", "use");
      chevronUse.setAttribute("href", "/ts-icons.svg#item_expand");
      chevron.append(chevronUse);
      widgetExpander.append(chevron);
      widgetExpander.addEventListener("click", toggleExpanded);
      widgetActions.append(widgetExpander);
    }

    if (isPoke) renderPokeNotification(record, widget, titleElement, expandedContent, widgetActions, toggleExpanded);
    widget.append(content, widgetActions);
    notice.append(widget);
    renderExpandedContent();
  } else {
    const content = document.createElement("div");
    content.className = "ts-notification-body";
    content.append(titleElement);

    if (record.text) {
      const detail = document.createElement("div");
      detail.className = "ts-notification-text";
      detail.textContent = record.text;
      content.append(detail);
    }

    const hasCommands = record.actions.length || record.inputSubmitAction ||
      record.inputPlaceholder !== "";
    if (hasCommands) {
      const commandArea = document.createElement("div");
      commandArea.className = "ts-notification-command-area";
      if (record.inputPlaceholder !== "" || record.inputSubmitAction) {
        input = document.createElement("input");
        input.className = "ts-notification-input";
        input.type = "text";
        input.placeholder = record.inputPlaceholder;
        if (record.maxInputLength !== null) input.maxLength = record.maxInputLength;
        input.autocomplete = "off";
        if (record.inputSubmitAction) {
          input.addEventListener("keydown", event => {
            if (event.key !== "Enter" || event.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            runNotificationAction(record.inputSubmitAction);
          });
        }
        commandArea.append(input);
      }

      if (record.actions.length) {
        const commandActions = document.createElement("div");
        commandActions.className = "ts-notification-command-actions";
        for (const action of record.actions) {
          commandActions.append(createCommandButton(action));
        }
        commandArea.append(commandActions);
      }

      if (record.expanderLabel) {
        const expander = document.createElement("details");
        expander.className = "ts-notification-expander";
        expander.open = record.expanded;
        const summary = document.createElement("summary");
        summary.className = "ts-notification-expander-summary";
        summary.textContent = record.expanderLabel;
        expander.append(summary, commandArea);
        content.append(expander);
      } else {
        content.append(commandArea);
      }
    }

    const actions = document.createElement("div");
    actions.className = "ts-notification-actions tsv-action-subtle";
    if (!record.hideDismiss) {
      const close = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      close.setAttribute("class", "ts-notification-close tsv-icon");
      close.setAttribute("viewBox", "0 0 16 16");
      close.setAttribute("fill", "currentColor");
      close.setAttribute("role", "presentation");
      close.setAttribute("focusable", "false");
      close.tabIndex = -1;
      for (const pathData of [
        "M11.086,10.571C11.227,10.429 11.227,10.199 11.086,10.057L5.943,4.914C5.801,4.773 5.571,4.773 5.429,4.914L4.914,5.429C4.773,5.571 4.773,5.801 4.914,5.943L10.057,11.086C10.199,11.227 10.429,11.227 10.571,11.086L11.086,10.571Z",
        "M10.571,4.914C10.429,4.773 10.199,4.773 10.057,4.914L4.914,10.057C4.773,10.199 4.773,10.429 4.914,10.571L5.429,11.086C5.571,11.227 5.801,11.227 5.943,11.086L11.086,5.943C11.227,5.801 11.227,5.571 11.086,5.429L10.571,4.914Z",
      ]) {
        const path = document.createElementNS(close.namespaceURI, "path");
        path.setAttribute("d", pathData);
        path.setAttribute("class", "tsv-icon-base-fill");
        close.append(path);
      }
      close.addEventListener("click", event => {
        event.stopPropagation();
        dismissTsNotification(record);
      });
      actions.append(close);
    }

    notice.append(occurrences, content, actions);
  }
  wrapper.append(notice);
  prepareNotification(wrapper, record);
  record.wrapper = wrapper;
  visibleNotifications.push(record);
  notificationItems.set(record.key, record);

  const footer = el.notificationsContainer.querySelector(".ts-notifications-overlay-footer");
  if (footer) {
    el.notificationsContainer.insertBefore(wrapper, footer);
  } else {
    el.notificationsContainer.append(wrapper);
  }

  notice.addEventListener("click", event => {
    if (event.target.closest(
      ".ts-notification-close, .ts-notification-expander, " +
      ".ts-notification-widget .ts-notification-title, .ts-notification-poke-text, " +
      ".ts-notification-widget .ts-notification-actions, " +
      "input, button, textarea, select",
    )) return;
    if (typeof record.onSelected === "function") record.onSelected(record);
    if (record.removeOnSelect && record.dismissable) dismissTsNotification(record);
  });

  syncNotificationOverlayVisibility();
  requestAnimationFrame(() => {
    wrapper.classList.remove(
      "notification-appear-alt-enter",
      "notification-appear-alt-enter-active",
    );
  });
  scheduleNotificationTimer(record);
  if (record.type === "error" || (playSound && record.sound)) {
    playNotification(NOTIFICATION_EVENT_TYPES.log, NOTIFICATION_EVENT_SUBTYPES.logError);
  }
  return true;
}

function dismissTsNotificationKey(key) {
  const record = notificationItems.get(key);
  if (!record) return false;
  dismissTsNotification(record);
  return true;
}

function showTsNotification({
  message,
  title,
  text,
  subtitle,
  image,
  tag,
  level = "info",
  type = level,
  groupKey,
  occurrences: initialOccurrences = 1,
  sound = false,
  displayDuration = 5,
  dismissable = true,
  hideDismiss = false,
  preventGrouping = false,
  removeOnSelect = true,
  onSelected = null,
  onDismissed = null,
  inputPlaceholder = "",
  maxInputLength = null,
  expanderLabel = "",
  expanded = false,
  showExpander = false,
  customWidget = "",
  sender,
  actions = [],
  inputSubmitAction = null,
}) {
  const titleText = title || message || "";
  const textContent = text || (title ? message || "" : "");
  if ((!titleText && !textContent) || !el.notificationsOverlay || !el.notificationsContainer) {
    return null;
  }

  const record = createNotificationRecord({
    titleText,
    textContent,
    subtitle,
    image,
    tag,
    type,
    groupKey,
    occurrences: initialOccurrences,
    sound,
    displayDuration,
    dismissable,
    hideDismiss,
    preventGrouping,
    removeOnSelect,
    onSelected,
    onDismissed,
    inputPlaceholder,
    maxInputLength,
    expanderLabel,
    expanded,
    showExpander,
    customWidget,
    sender,
    actions,
    inputSubmitAction,
  });
  const grouped = findNotificationRecord(record);
  if (grouped) {
    appendNotificationText(grouped, record);
    syncNotificationFooter();
    return grouped;
  }

  if (visibleNotifications.length < 5) {
    presentNotification(record, true);
  } else {
    pendingNotifications.push(record);
  }
  syncNotificationOverlayVisibility();
  return record;
}

function showPokeNotification(msg) {
  const sender = currentMember({ id: msg.invokerID, uid: msg.invokerUID });
  const transport = state.ws;
  const reply = {
    title: t("universal.reply"),
    async onSelected(context) {
      const message = context.inputValue.trim();
      if (!message || context.record.dismissed || state.ws !== transport) return;
      context.dismiss();
      const result = await sendToMember(sender, "chat", message);
      if (state.ws === transport && (result === false || result?.error)) {
        showTsNotification({ title: t("universal.error"), text: t("chat.error.sending"), type: "error" });
      }
    },
  };
  showTsNotification({
    title: sender?.nickname || msg.invokerName,
    text: msg.message,
    subtitle: new Date().toLocaleTimeString(normalizeLanguageTag(language), {
      hour: "2-digit", minute: "2-digit", hour12: !workspacePreferences.chatUse24Hour,
    }),
    customWidget: "poke",
    sender,
    showExpander: Boolean(sender),
    tag: "PokeMessage",
    preventGrouping: true,
    removeOnSelect: false,
    displayDuration: 0,
    expanderLabel: sender ? reply.title : "",
    inputPlaceholder: sender ? t("client.action.poke.placeholder") : "",
    inputSubmitAction: sender ? reply : null,
    maxInputLength: 8192,
  });
}

const talkPowerPromptState = {
  ignored: false,
  canRequestTalkPower: null,
  permissionKey: "",
  permissionRevision: 0,
  permissionRequest: 0,
  permissionLoadingKey: "",
  missingRecord: null,
  pendingRecord: null,
  lastTalkRequest: false,
  requestSuppressed: false,
  cancelSuppressed: false,
};

function currentTalkPowerSelf() {
  return state.clients.find(client =>
    client?.isSelf === true || String(client?.id) === String(state.clid)
  ) || null;
}

function currentTalkPowerChannel() {
  return state.channels.find(channel => String(channel?.id) === String(state.cid)) || null;
}

function selfNeedsTalkPower() {
  return state.connected === true && doesClientNeedTalkPower(
    currentTalkPowerSelf(),
    currentTalkPowerChannel(),
  );
}

function talkPowerTarget(self) {
  return {
    kind: "member",
    id: self.id,
    uid: self.uid,
  };
}

function removeTalkPowerRecord(kind, { notifyDismissed = false } = {}) {
  const property = kind === "pending" ? "pendingRecord" : "missingRecord";
  const record = talkPowerPromptState[property];
  if (record && !record.dismissed) {
    dismissTsNotification(record, { notifyDismissed });
  }
  if (talkPowerPromptState[property] === record) talkPowerPromptState[property] = null;
}

function resetTalkPowerPrompts() {
  removeTalkPowerRecord("missing");
  removeTalkPowerRecord("pending");
  Object.assign(talkPowerPromptState, {
    ignored: false,
    canRequestTalkPower: null,
    permissionKey: "",
    permissionRevision: 0,
    permissionRequest: talkPowerPromptState.permissionRequest + 1,
    permissionLoadingKey: "",
    lastTalkRequest: false,
    requestSuppressed: false,
    cancelSuppressed: false,
  });
}

function invalidateTalkPowerPermission() {
  voiceMenus?.invalidatePermissions();
  talkPowerPromptState.permissionRevision += 1;
  talkPowerPromptState.permissionKey = "";
  talkPowerPromptState.canRequestTalkPower = null;
  talkPowerPromptState.permissionLoadingKey = "";
}

function readTalkPowerPermission(self) {
  const key = [
    state.generation,
    self.id,
    self.uid || "",
    state.cid,
    talkPowerPromptState.permissionRevision,
  ].join(":");
  if (talkPowerPromptState.permissionKey === key ||
      talkPowerPromptState.permissionLoadingKey === key ||
      typeof workspaceActions?.readMemberPermissions !== "function") {
    return;
  }
  const request = ++talkPowerPromptState.permissionRequest;
  talkPowerPromptState.permissionLoadingKey = key;
  Promise.resolve(workspaceActions.readMemberPermissions(talkPowerTarget(self)))
    .then(result => {
      if (request !== talkPowerPromptState.permissionRequest) return;
      talkPowerPromptState.permissionLoadingKey = "";
      if (!state.connected || !result || result.error || !result.permissions?.actions) {
        talkPowerPromptState.canRequestTalkPower = null;
        return;
      }
      talkPowerPromptState.permissionKey = key;
      talkPowerPromptState.canRequestTalkPower =
        result.permissions.actions.includes("requestTalkPower");
      syncTalkPowerPrompts();
    }, () => {
      if (request === talkPowerPromptState.permissionRequest) {
        talkPowerPromptState.permissionLoadingKey = "";
        talkPowerPromptState.canRequestTalkPower = null;
      }
    });
}

async function requestTalkPowerFromPrompt(reason) {
  const self = currentTalkPowerSelf();
  const channel = currentTalkPowerChannel();
  if (!doesClientNeedTalkPower(self, channel) ||
      hasPendingTalkPowerRequest(self.talkRequest)) return;
  try {
    await workspaceActions.applyAction(
      talkPowerTarget(self),
      "requestTalkPower",
      normalizeTalkPowerReason(reason),
    );
  } catch {
    // TeamSpeak intentionally leaves request failures silent.
  }
}

async function cancelTalkPowerFromPrompt() {
  const self = currentTalkPowerSelf();
  if (!self || !hasPendingTalkPowerRequest(self.talkRequest)) return;
  try {
    await workspaceActions.applyAction(
      talkPowerTarget(self),
      "cancelTalkPower",
      "",
    );
  } catch {
    // TeamSpeak intentionally leaves cancellation failures silent.
  }
}

function showMissingTalkPowerPrompt() {
  if (talkPowerPromptState.missingRecord &&
      !talkPowerPromptState.missingRecord.dismissed) return;
  const requestAction = {
    title: t("universal.request"),
    onSelected(context) {
      talkPowerPromptState.requestSuppressed = true;
      talkPowerPromptState.missingRecord = null;
      void requestTalkPowerFromPrompt(context.inputValue);
      context.remove();
    },
  };
  const record = showTsNotification({
    title: t("client.talk_power.insufficient"),
    text: t("client.talk_power.insufficient.info"),
    subtitle: t("client.talk_power.insufficient.info"),
    image: "phonetic_available",
    tag: "needTalkPower",
    groupKey: "needTalkPower",
    type: "info",
    displayDuration: 0,
    preventGrouping: true,
    customWidget: "plain",
    showExpander: true,
    removeOnSelect: false,
    inputPlaceholder: t("client.action.message.placeholder"),
    maxInputLength: TALK_POWER_MESSAGE_MAX_LENGTH,
    expanderLabel: t("universal.details"),
    actions: [
      {
        title: t("universal.cancel"),
        destructive: true,
        onSelected(context) {
          context.dismiss();
        },
      },
      requestAction,
    ],
    inputSubmitAction: requestAction,
    onDismissed() {
      talkPowerPromptState.ignored = true;
      talkPowerPromptState.missingRecord = null;
    },
  });
  talkPowerPromptState.missingRecord = record;
}

function showPendingTalkPowerPrompt() {
  if (talkPowerPromptState.pendingRecord &&
      !talkPowerPromptState.pendingRecord.dismissed) return;
  const record = showTsNotification({
    title: t("client.talk_power.request.pending"),
    text: t("client.talk_power.request.pending.info"),
    subtitle: t("client.talk_power.request.pending.info"),
    image: "phonetic_available",
    tag: "requestedTalkPower",
    groupKey: "requestedTalkPower",
    type: "info",
    displayDuration: 0,
    preventGrouping: true,
    customWidget: "plain",
    showExpander: true,
    removeOnSelect: false,
    actions: [{
      title: t("universal.cancel"),
      destructive: true,
      onSelected(context) {
        talkPowerPromptState.cancelSuppressed = true;
        talkPowerPromptState.pendingRecord = null;
        void cancelTalkPowerFromPrompt();
        context.dismiss();
      },
    }],
  });
  talkPowerPromptState.pendingRecord = record;
}

function syncTalkPowerPrompts({ channelChanged = false } = {}) {
  if (typeof applyMicMode === "function") applyMicMode();
  if (channelChanged) {
    talkPowerPromptState.ignored = false;
    talkPowerPromptState.requestSuppressed = false;
    talkPowerPromptState.cancelSuppressed = false;
  }
  const self = currentTalkPowerSelf();
  const channel = currentTalkPowerChannel();
  if (!state.connected || !self) {
    removeTalkPowerRecord("missing");
    removeTalkPowerRecord("pending");
    return;
  }

  const hasTalkRequest = hasPendingTalkPowerRequest(self.talkRequest);
  if (hasTalkRequest) talkPowerPromptState.requestSuppressed = false;
  if (!hasTalkRequest && talkPowerPromptState.lastTalkRequest) {
    talkPowerPromptState.requestSuppressed = false;
    talkPowerPromptState.cancelSuppressed = false;
  }
  if (!hasTalkRequest) talkPowerPromptState.cancelSuppressed = false;
  talkPowerPromptState.lastTalkRequest = hasTalkRequest;

  let mode = resolveTalkPowerNotificationMode({
    connected: state.connected,
    self,
    channel,
    canRequestTalkPower: talkPowerPromptState.canRequestTalkPower,
    ignored: talkPowerPromptState.ignored || talkPowerPromptState.requestSuppressed,
  });
  if (talkPowerPromptState.cancelSuppressed &&
      mode === TALK_POWER_NOTIFICATION_MODE.PENDING) {
    mode = TALK_POWER_NOTIFICATION_MODE.NONE;
  }

  if (mode === TALK_POWER_NOTIFICATION_MODE.PERMISSION) {
    removeTalkPowerRecord("missing");
    removeTalkPowerRecord("pending");
    readTalkPowerPermission(self);
    return;
  }
  if (mode === TALK_POWER_NOTIFICATION_MODE.MISSING) {
    removeTalkPowerRecord("pending");
    showMissingTalkPowerPrompt();
    return;
  }
  if (mode === TALK_POWER_NOTIFICATION_MODE.PENDING) {
    removeTalkPowerRecord("missing");
    showPendingTalkPowerPrompt();
    return;
  }
  removeTalkPowerRecord("missing");
  removeTalkPowerRecord("pending");
}

el.notificationsContainer?.addEventListener("pointerdown", event => {
  if (
    event.button !== 0 ||
    event.target.closest(
      ".ts-notification-close, .ts-notification-expander, " +
      ".ts-notification-widget .ts-notification-title, .ts-notification-poke-text, " +
      ".ts-notification-widget .ts-notification-actions, " +
      "button, a, input, select, textarea, [role=button]",
    )
  ) return;
  notificationGesture = {
    pointerId: event.pointerId,
    originY: event.clientY,
    travel: 0,
  };
  el.notificationsContainer.setPointerCapture?.(event.pointerId);
});
el.notificationsContainer?.addEventListener("pointermove", updateNotificationGesture);
el.notificationsContainer?.addEventListener("pointerup", event => {
  if (!notificationGesture || event.pointerId !== notificationGesture.pointerId) return;
  const dismiss = notificationGesture.travel <= -25;
  resetNotificationGesture();
  if (dismiss) dismissAllVisibleNotifications();
});
el.notificationsContainer?.addEventListener("pointercancel", resetNotificationGesture);

Object.assign(globalThis.TeamSpeakNotifications ??= {}, {
  show: showTsNotification,
  showServerError: showServerErrorNotification,
  dismissKey: dismissTsNotificationKey,
  dismissAll: dismissAllVisibleNotifications,
  reset: resetTsNotifications,
  visible: visibleNotifications,
  pending: pendingNotifications,
});

function showServerErrorNotification(message, code, extraMessage, failedProperties) {
  let detail = String(message || "").trim()
    .replace(/^TeamSpeak server error:\s*/i, "");
  const numericCode = Number.isFinite(Number(code)) ? Number(code) : undefined;
  if (!detail && numericCode === 524) detail = t("error.server.client_is_flooding");
  if (!detail) {
    const value = numericCode !== undefined
      ? `0x${numericCode.toString(16).toUpperCase()}`
      : translationLanguage(language) === "zh" ? "未知错误" : "unknown error";
    detail = translationLanguage(language) === "zh"
      ? `服务器返回了 ${value}`
      : `Server returned ${value}`;
  }
  if (numericCode === 524) detail = t("error.server.client_is_flooding");
  const extra = String(extraMessage || "").trim();
  if (extra) {
    detail = `${detail} (${extra})`;
  }
  if (Array.isArray(failedProperties)) {
    const properties = [...new Set(failedProperties.map(property => String(property || "").trim()).filter(Boolean))];
    if (!properties.length) {
      showTsNotification({
        message: t("server.edit.error.generic", { msg: detail }),
        level: "error",
        tag: `server-edit-error:generic:${numericCode ?? "unknown"}`,
      });
      return;
    }
    for (const property of properties) {
      showTsNotification({
        message: t("server.edit.error.property", { property, msg: detail }),
        level: "error",
        tag: `server-edit-error:${property}:${numericCode ?? "unknown"}`,
      });
    }
    return;
  }
  showTsNotification({
    title: translationLanguage(language) === "zh" ? "发生了错误" : "An error occurred",
    text: detail,
    level: "error",
    groupKey: `server-error:${language}`,
    tag: `server-error:${numericCode ?? "unknown"}`,
  });
}

function showChannelEditPropertyNotification(error) {
  const reason = String(error?.message || "").trim() ||
    (translationLanguage(language) === "zh" ? "未知错误" : "unknown error");
  const property = String(error?.property || "").trim();
  const message = error?.field === "-1" || error?.field === "flush" || !property
    ? t("channel.edit_generic_failed", { reason })
    : t("channel.edit_property_failed", { property, reason });
  showTsNotification({
    message,
    level: "error",
    tag: `channel-edit-error:${property || error?.field || "unknown"}`,
    sound: true,
  });
}

function announceKeybindConflict(detail) {
  const { message, tag } = detail;
  if (!message) return;
  showTsNotification({ message, tag });
}

document.addEventListener(HOTKEY_CONFLICT_EVENT, event => {
  announceKeybindConflict(event.detail || {});
});

window.addEventListener("resize", syncNotificationOverlayBounds);
const settingsDialog = $("#settings-dialog");
if (settingsDialog) {
  new MutationObserver(syncNotificationOverlayBounds).observe(settingsDialog, {
    attributes: true,
    attributeFilter: ["hidden", "data-settings-surface"],
  });
}

function syncNotificationOverlayAfterDialogTransition() {
  queueMicrotask(() => {
    syncNotificationOverlayHost();
    syncNotificationOverlayBounds();
  });
  requestAnimationFrame(() => {
    syncNotificationOverlayHost();
    syncNotificationOverlayBounds();
  });
}

document.addEventListener("close", event => {
  if (!(event.target instanceof HTMLDialogElement)) return;
  syncNotificationOverlayAfterDialogTransition();
}, true);
document.addEventListener("toggle", event => {
  if (!(event.target instanceof HTMLDialogElement)) return;
  syncNotificationOverlayAfterDialogTransition();
}, true);

$(".events-menu")?.addEventListener("toggle", event => {
  if (event.currentTarget.open) delete event.currentTarget.dataset.unread;
});

function announceFileTransfer({ name, direction, channelId, size }) {
  if (!state.connected || !name || el.mainScreen.hasAttribute("data-channel-files-open")) return;
  const upload = direction === "up";
  const notice = document.createElement("li");
  notice.className = "session-transfer-notice";
  notice.dataset.transferDirection = direction;
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("class", "ui-icon");
  icon.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(icon.namespaceURI, "use");
  use.setAttribute("href", "/ts-icons.svg#" + (upload ? "upload_flat" : "download_flat"));
  icon.append(use);
  const content = document.createElement("div");
  const title = document.createElement("span");
  title.textContent = t(upload ? "filetransfer.finished_upload" : "filetransfer.finished_download", { file: name });
  content.append(title);
  if (Number.isSafeInteger(size) && size >= 0) {
    const index = Math.min(3, Math.floor(Math.log10(Math.max(size, 1)) / 3));
    const detail = document.createElement("small");
    detail.textContent = new Intl.NumberFormat(normalizeLanguageTag(language), {
      maximumFractionDigits: 1,
    }).format(size / 1000 ** index) +
      " " + ["B", "KB", "MB", "GB"][index];
    content.append(detail);
  }
  if (upload && state.channels.some(channel => channel.id === channelId)) {
    const open = document.createElement("button");
    open.type = "button";
    open.className = "channel-files-action";
    open.textContent = t("filetransfer.open_file_browser");
    open.onclick = () => {
      const channel = state.channels.find(item => item.id === channelId);
      if (channel && workspaceActions.openChannelFiles(channel)) $(".events-menu").open = false;
    };
    content.append(open);
  }
  notice.append(icon, content);
  appendSessionEvent(notice);
}

function chatKeyForChannel(cid = state.cid) {
  return cid ? `${CHAT_SESSION_KIND.CHANNEL}:${cid}` : "";
}

function chatTitleForKey(key) {
  const session = chatSessions.getSession(key);
  if (key === CHAT_SESSION_KIND.SERVER) return t("text.server");
  if (session?.kind === CHAT_SESSION_KIND.CHANNEL || String(key).startsWith(`${CHAT_SESSION_KIND.CHANNEL}:`)) {
    const cid = session?.channelId || String(key).slice(`${CHAT_SESSION_KIND.CHANNEL}:`.length);
    return state.channels.find(channel => channel.id === cid)?.name || session?.title || t("text.channel");
  }
  if (session?.kind === CHAT_SESSION_KIND.PRIVATE || String(key).startsWith(`${CHAT_SESSION_KIND.PRIVATE}:`)) {
    const peer = session?.peerUid
      ? state.clients.find(client => client.uid === session.peerUid)
      : state.clients.find(client => client.id === session?.peerClid);
    return peer?.nickname || session?.title || t("text.pm");
  }
  return t("nav.chat");
}

function chatDistanceToBottom() {
  return Math.max(0, el.chatLog.scrollHeight - el.chatLog.clientHeight - el.chatLog.scrollTop);
}

function chatPanelVisible() {
  return el.chatPanel.getClientRects().length > 0 && $("#activity-slideover").hidden;
}

function syncChatPanelVisibility() {
  chatSessions.setChatVisible(chatPanelVisible());
  updateCurrentChannelChatButton();
}

function updateCurrentChannelChatButton() {
  const key = chatKeyForChannel();
  const showing = Boolean(key && chatSessions.activeKey === key && chatPanelVisible());
  const button = el.channelChatButton;
  button.disabled = !key || !state.connected;
  button.setAttribute("aria-pressed", String(showing));
  button.title = t(showing ? "channel.current.chat.button.showing" : "channel.current.chat.button.show");
  button.setAttribute("aria-label", button.title);
  const badge = button.querySelector(".server-chat-unread");
  const unread = showing ? 0 : chatSessions.getSession(key)?.unread || 0;
  badge.hidden = !unread;
  badge.textContent = unread > 99 ? "99+" : unread ? String(unread) : "";
}

function syncChatSessionContext() {
  chatSessions.setIdentity({ uid: state.uid, clid: state.clid });
  chatSessions.setClients(state.clients);
  chatSessions.setCurrentChannel(state.cid);
  chatSessions.setWindowFocused(workspaceActive() && document.hasFocus());
  chatSessions.setChatVisible(chatPanelVisible());
  chatSessions.setDistanceToBottom(chatDistanceToBottom());
}

function activeChatChannel() {
  const key = chatSessions.activeKey;
  if (!key?.startsWith(`${CHAT_SESSION_KIND.CHANNEL}:`)) return null;
  const cid = chatSessions.getSession(key)?.channelId || key.slice(CHAT_SESSION_KIND.CHANNEL.length + 1);
  return state.channels.find(channel => channel.id === cid);
}

function updateChatHeading() {
  const key = chatSessions.activeKey;
  const fileChannelId = el.mainScreen.dataset.channelFilesOpen;
  const filesOpen = fileChannelId !== undefined;
  const channel = filesOpen
    ? state.channels.find(item => String(item.id) === fileChannelId)
    : activeChatChannel();
  const heading = $("#chat-heading");
  heading.removeAttribute("data-i18n");
  heading.textContent = channel?.name || (key ? chatTitleForKey(key) : t("nav.chat"));
  const icon = channel ? globalThis.TeamSpeakChannelCapacity.channelPrimaryIcon(channel) : "channel";
  $(".conversation-title > .ui-icon use").setAttribute("href", `/ts-icons.svg#${icon}`);
  $("#chat-search-trigger").hidden = filesOpen;
  $("#channel-chat-mode-toggle").setAttribute("aria-pressed", String(!filesOpen));
  const files = $("#channel-files-mode-toggle");
  files.hidden = !filesOpen && !(runtimeConfig.channelFiles && channel);
  files.setAttribute("aria-pressed", String(filesOpen));
}

$("#channel-files-mode-toggle").addEventListener("click", () => {
  if (el.mainScreen.hasAttribute("data-channel-files-open")) return;
  const channel = activeChatChannel();
  if (!channel) return;
  chatSearch?.closeOverlay();
  workspaceActions.openChannelFiles(channel);
});

function renderActiveChatSession() {
  const activeKey = chatSessions.activeKey;
  for (const line of el.chatLog.children) {
    line.hidden = Boolean(activeKey) && line.dataset.chatKey !== activeKey;
  }
  el.chatInput.value = activeKey ? chatSessions.getDraft(activeKey) : "";
  el.chatInput.placeholder = activeKey?.startsWith(`${CHAT_SESSION_KIND.PRIVATE}:`)
    ? (translationLanguage(language) === "zh" ? "发送私信…" : "Message client…")
    : activeKey === CHAT_SESSION_KIND.SERVER
      ? (translationLanguage(language) === "zh" ? "发送服务器消息…" : "Message server…")
      : t("chat.placeholder");
  updateChatHeading();
  refreshChatGroups();
}

function chatLineForDomMessage(chatKey, messageId) {
  const targetKey = chatDomMessageKey(chatKey, messageId);
  if (!targetKey) return null;
  for (const line of el.chatLog.querySelectorAll("[data-chat-message-id]")) {
    if (chatDomMessageKey(line.dataset.chatKey, line.dataset.chatMessageId) === targetKey) {
      return line;
    }
  }
  return null;
}

function materializeChatSession(key) {
  const session = chatSessions.getSession(key);
  if (!session || !state.connected) return;
  const rendered = new Set(
    [...el.chatLog.querySelectorAll("[data-chat-message-id]")]
      .map(line => chatDomMessageKey(line.dataset.chatKey, line.dataset.chatMessageId))
      .filter(Boolean),
  );
  for (const message of session.messages) {
    const messageId = String(message?.messageId || "");
    const domKey = chatDomMessageKey(session.key, messageId);
    if (!domKey || rendered.has(domKey)) continue;
    if (message.eventType === "system") {
      addChatLine({
        system: message.message,
        who: message.invokerName,
        at: message.at,
      }, session.key, messageId);
    } else {
      addChatLine({
        ...fromTextMessage(message),
        at: message.at,
      }, session.key, messageId);
    }
    rendered.add(domKey);
  }
}

function switchChatSession(key, { focusInput = false } = {}) {
  const previous = chatSessions.activeKey;
  if (previous) chatSessions.setDraft(previous, el.chatInput.value);
  syncChatSessionContext();
  chatSessions.switchChat(key);
  materializeChatSession(key);
  renderActiveChatSession();
  renderChatTabs();
  requestAnimationFrame(() => {
    el.chatLog.scrollTop = el.chatLog.scrollHeight;
    chatSessions.setDistanceToBottom(0);
    if (focusInput) el.chatInput.focus();
  });
}

function renderChatTabs() {
  if (!el.chatTabs || !state.connected) return;
  updateCurrentChannelChatButton();
  const sessions = chatSessions.listOpenSessions();
  if (!sessions.length) {
    el.chatTabs.replaceChildren();
    return;
  }
  const activeKey = chatSessions.activeKey;
  const fragment = document.createDocumentFragment();
  sessions.forEach((session, index) => {
    const wrap = document.createElement("div");
    wrap.className = "chat-tab-wrap";

    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "chat-tab";
    tab.id = `chat-tab-${index}`;
    tab.dataset.chatKey = session.key;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(session.key === activeKey));
    tab.setAttribute("aria-controls", "chat-log");
    tab.tabIndex = session.key === activeKey ? 0 : -1;

    const label = document.createElement("span");
    label.className = "chat-tab-label";
    label.textContent = chatTitleForKey(session.key);
    tab.append(label);
    if (session.unread > 0) {
      const unread = document.createElement("span");
      unread.className = "chat-tab-unread";
      unread.textContent = session.unread > 99 ? "99+" : String(session.unread);
      unread.setAttribute("aria-label", translationLanguage(language) === "zh"
        ? `${session.unread} 条未读消息`
        : `${session.unread} unread messages`);
      tab.append(unread);
    }
    tab.addEventListener("click", () => switchChatSession(session.key));
    tab.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const tabs = [...el.chatTabs.querySelectorAll(".chat-tab")];
      const offset = event.key === "ArrowRight" ? 1 : -1;
      const next = tabs[(tabs.indexOf(tab) + offset + tabs.length) % tabs.length];
      next?.focus();
      next?.click();
    });
    wrap.append(tab);

    if (session.kind === CHAT_SESSION_KIND.PRIVATE) {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "chat-tab-close";
      close.dataset.chatCloseKey = session.key;
      close.setAttribute("aria-label", translationLanguage(language) === "zh" ? "关闭私聊" : "Close private chat");
      close.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="/ts-icons.svg#item_close"></use></svg>';
      close.addEventListener("click", event => {
        event.stopPropagation();
        chatSessions.closePrivate(session.key);
        if (!chatSessions.activeKey) {
          const fallback = chatKeyForChannel(state.cid);
          if (fallback) chatSessions.switchChat(fallback);
        }
        renderActiveChatSession();
        renderChatTabs();
      });
      wrap.append(close);
    }

    if (session.key === activeKey) {
      el.chatLog.setAttribute("aria-labelledby", tab.id);
    }
    fragment.append(wrap);
  });
  el.chatTabs.replaceChildren(fragment);
}

function recordChatTextMessage(message) {
  syncChatSessionContext();
  const key = conversationKeyForMessage(message, {
    selfUid: state.uid,
    selfClid: state.clid,
    clients: state.clients,
    currentChannelId: state.cid,
  });
  const suppliedMessageId = String(message?.messageId ?? message?.eventId ?? message?.id ?? "");
  if (
    suppliedMessageId
    && chatSessions.getSession(key)?.messages.some(entry => entry.messageId === suppliedMessageId)
  ) {
    return false;
  }
  const session = chatSessions.appendMessage(message, { title: chatTitleForKey(key) });
  const messageId = suppliedMessageId || session.messages.at(-1)?.messageId || "";
  const rendered = addChatLine(fromTextMessage(message), key, messageId);
  renderChatTabs();
  return rendered;
}

function addChatLine(entry, explicitChatKey = chatSessions.activeKey, explicitMessageId = "") {
  const line = document.createElement("div");
  const chatKey = String(entry.chatKey || explicitChatKey || "");
  let eventMessageId = String(explicitMessageId || entry.messageId || "");
  if (entry.system && chatKey) {
    const alreadyStored = eventMessageId
      && chatSessions.getSession(chatKey)?.messages.some(message => message.messageId === eventMessageId);
    if (!alreadyStored) {
      const eventSession = chatSessions.appendEvent({
        key: chatKey,
        text: entry.system,
        at: Number.isFinite(Number(entry.at)) ? Number(entry.at) : Date.now(),
        sender: entry.who || "",
        eventId: eventMessageId,
      });
      eventMessageId ||= eventSession.messages.at(-1)?.messageId || "";
    }
  }
  if (eventMessageId && chatLineForDomMessage(chatKey, eventMessageId)) return false;
  if (entry.system) {
    line.className = entry.moderation ? "chat-line system chat-moderation" : "chat-line system";
    line.textContent = entry.system;
    const notice = document.createElement("li");
    notice.textContent = entry.system;
    appendSessionEvent(notice);
  } else {
    line.className = entry.who === state.nickname ? "chat-line self" : "chat-line";
    const now = Number.isFinite(Number(entry.at))
      ? new Date(Number(entry.at))
      : new Date();
    const clock = messageClock(now);
    line.innerHTML = '<img class="chat-avatar" src="/client-placeholder.svg" alt="">' +
      `<span class="who"><span class="chat-author">${escapeHtml(entry.who)}</span><time datetime="${now.toISOString()}">${escapeHtml(clock)}</time><span class="chat-context">${escapeHtml(entry.where || "")}</span></span>` +
      '<span class="message-body"></span>';
    renderMessageBody(line.querySelector(".message-body"), entry.text);
    line.dataset.conversation = entry.conversation || "";
    line.dataset.sender = String(entry.sender || entry.who);
    let previous = el.chatLog.lastElementChild;
    while (previous && !isShownChatLine(previous)) previous = previous.previousElementSibling;
    stampChatGroup(line, previous);
  }
  line.dataset.chatKey = chatKey;
  const messageId = eventMessageId;
  if (messageId) line.dataset.chatMessageId = messageId;
  if (entry.cid) {
    line.dataset.channelId = entry.cid;
  }
  line.hidden = Boolean(chatKey && chatKey !== chatSessions.activeKey);
  const atEnd = el.chatLog.scrollHeight - el.chatLog.clientHeight - el.chatLog.scrollTop < 32;
  el.chatLog.appendChild(line);
  if (!line.hidden && atEnd) el.chatLog.scrollTop = el.chatLog.scrollHeight;
  renderChatTabs();
  return true;
}

function renderMessageBody(body, text) {
  renderChatMarkdown(body, text, { language });
  const match = String(text ?? "").trim().match(/^(?:\[url\])?(https?:\/\/[^\s\[\]]+)(?:\[\/url\])?$/i);
  if (!match) return;
  let url;
  try { url = new URL(match[1]); } catch { return; }
  if (!/\.(?:png|jpe?g|gif|webp|avif)$/i.test(url.pathname)) return;
  const link = document.createElement("a");
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const image = new Image();
  image.alt = url.pathname.split("/").pop();
  image.loading = "lazy";
  image.referrerPolicy = "no-referrer";
  image.addEventListener("error", () => { link.textContent = match[1]; }, { once: true });
  link.append(image);
  body.replaceChildren(link);
  image.src = url.href;
}

function fromTextMessage(m) {
  const key = conversationKeyForMessage(m, {
    selfUid: state.uid,
    selfClid: state.clid,
    clients: state.clients,
    currentChannelId: state.cid,
  });
  const sender = m.invokerUID || m.invokerID;
  if (m.targetMode === 1) {
    return { who: `${m.invokerName} (${t("text.pm")})`, sender, conversation: key, chatKey: key, text: m.message };
  }
  if (m.targetMode === 3) {
    return { who: m.invokerName, sender, conversation: key, chatKey: key, where: `[${t("text.server")}]`, text: m.message };
  }
  const target = String(m.targetID ?? "");
  const cid = target && target !== "0" ? target : state.cid || "";
  const ch = state.channels.find(c => c.id === cid);
  return { who: m.invokerName, sender, conversation: key, chatKey: key, where: `[${ch ? ch.name : t("text.channel")}]`, text: m.message, cid };
}

function showChatSearchResult(result) {
  if (!state.connected || !result?.sessionKey) return;
  if (isMobileLayout()) switchMobileTab("chat-panel");
  syncChatSessionContext();
  switchChatSession(result.sessionKey);
  requestAnimationFrame(() => {
    const target = chatLineForDomMessage(result.sessionKey, result.messageId);
    if (!target) return;
    target.scrollIntoView({ block: "center", inline: "nearest" });
    target.classList.remove("chat-search-target");
    void target.offsetWidth;
    target.classList.add("chat-search-target");
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    const clearTarget = () => {
      target.classList.remove("chat-search-target");
      target.removeAttribute("tabindex");
    };
    target.addEventListener("animationend", clearTarget, { once: true });
    setTimeout(clearTarget, 1900);
  });
}

chatSearch = mountChatSearchWorkspace({
  root: document,
  trigger: $("#chat-search-trigger"),
  getSessions: () => chatSessions.listSessions(),
  sessionTitle: session => chatTitleForKey(session.key) || session.title,
  getCompact: () => workspacePreferences.chatStyle === "compact",
  activeChatKey: () => chatSessions.activeKey || chatKeyForChannel(state.cid),
  currentNickname: () => state.nickname,
  isChatAvailable: () => state.connected,
  formatTimestamp: chatSearchTimestamp,
  onShowResult: showChatSearchResult,
  t,
});

const talkingDeadlines = new Map();
let talkingSweepTimer = null;

function clearTalkingFor(clid) {
  const wasTalking = state.talking.delete(clid);
  const wasWhispering = state.whispering.delete(clid);
  if (clid === state.clid) settings?.setLocalTalking(false);
  talkingDeadlines.delete(clid);
  state.talkStatusAuthoritative.delete(clid);
  if (wasTalking || wasWhispering) {
    document.querySelectorAll(`[data-client-id="${clid}"]`).forEach(row => {
      row.classList.remove("talking");
      row.classList.remove("whispering");
    });
    document.querySelectorAll(`[data-client-id="${clid}"] .tree-person-icons`).forEach(icons => {
      icons.classList.remove("talking");
      icons.classList.remove("whispering");
    });
    if (workspaceItem?.kind === "member" && String(workspaceItem.id) === String(clid)) {
      detailsView?.setMemberTalking(clid, false, false);
    }
  }
  if (wasTalking) syncPrioritySpeakerAudio();
}

function clearTalkingState() {
  settings?.setLocalTalking(false);
  const talkingIds = new Set([...state.talking, ...state.whispering]);
  for (const clid of talkingIds) {
    document.querySelectorAll(`[data-client-id="${clid}"]`).forEach(row => {
      row.classList.remove("talking");
      row.classList.remove("whispering");
    });
    document.querySelectorAll(`[data-client-id="${clid}"] .tree-person-icons`).forEach(icons => {
      icons.classList.remove("talking");
      icons.classList.remove("whispering");
    });
    if (workspaceItem?.kind === "member" && String(workspaceItem.id) === String(clid)) {
      detailsView?.setMemberTalking(clid, false, false);
    }
  }
  state.talking.clear();
  state.whispering.clear();
  talkingDeadlines.clear();
  state.talkStatusAuthoritative.clear();
  if (talkingSweepTimer) clearTimeout(talkingSweepTimer);
  talkingSweepTimer = null;
  syncPrioritySpeakerAudio();
}

function talkStatusTarget(msg, currentState = state) {
  if (!currentState.connected) return null;
  if (!Number.isSafeInteger(msg.generation) || msg.generation <= 0) return null;
  if (msg.generation !== currentState.generation) return null;
  if (msg.status !== 0 && msg.status !== 1 && msg.status !== 2) return null;
  if (msg.talking !== (msg.status === 1)) return null;
  if (
    !Number.isSafeInteger(msg.clid) ||
    msg.clid <= 0 ||
    msg.clid > 65_535 ||
    typeof msg.uid !== "string" ||
    !msg.uid
  ) {
    return null;
  }
  if (
    msg.isReceivedWhisper !== undefined &&
    typeof msg.isReceivedWhisper !== "boolean"
  ) {
    return null;
  }
  return currentState.clients.find(
    client => client.id === msg.clid && client.uid === msg.uid,
  ) ?? null;
}

function scheduleTalkingSweep() {
  if (talkingSweepTimer || talkingDeadlines.size === 0) return;
  talkingSweepTimer = setTimeout(() => {
    talkingSweepTimer = null;
    const now = performance.now();
    for (const [clid, deadline] of talkingDeadlines) {
      if (deadline > now) continue;
      talkingDeadlines.delete(clid);
      setTalking(clid, false);
    }
    scheduleTalkingSweep();
  }, 150);
}

function setTalking(clid, talking, fromVoice = false, whispering = false) {
  const nextTalking = talking === true;
  const nextWhispering = nextTalking && whispering === true;
  if (fromVoice && nextTalking && state.talkStatusAuthoritative.has(clid)) return;
  const isLocalClient = state.clid != null && String(clid) === String(state.clid);
  if (nextTalking && isLocalClient && selfNeedsTalkPower()) return;
  const wasTalking = state.talking.has(clid);
  const wasWhispering = state.whispering.has(clid);
  if (shouldNotifyTalkingWhileMuted({ clid, talking: nextTalking, wasTalking })) {
    playNotification(
      NOTIFICATION_EVENT_TYPES.talkStatus,
      NOTIFICATION_EVENT_SUBTYPES.talkingWhileMuted,
    );
  }
  if (nextTalking) {
    state.talking.add(clid);
  } else {
    state.talking.delete(clid);
  }
  if (nextWhispering) {
    state.whispering.add(clid);
  } else {
    state.whispering.delete(clid);
  }
  const talkingChanged = wasTalking !== nextTalking;
  const whisperingChanged = wasWhispering !== nextWhispering;
  if (talkingChanged || whisperingChanged) {
    if (clid === state.clid && talkingChanged) settings?.setLocalTalking(nextTalking);
    document.querySelectorAll(`[data-client-id="${clid}"]`).forEach(row => {
      row.classList.toggle("talking", nextTalking);
      row.classList.toggle("whispering", nextWhispering);
    });
    document.querySelectorAll(`[data-client-id="${clid}"] .tree-person-icons`).forEach(icons => {
      icons.classList.toggle("talking", nextTalking);
      icons.classList.toggle("whispering", nextWhispering);
    });
    if (workspaceItem?.kind === "member" && String(workspaceItem.id) === String(clid)) {
      detailsView?.setMemberTalking(clid, nextTalking, nextWhispering);
    }
    if (talkingChanged) syncPrioritySpeakerAudio();
  }
  if (fromVoice && nextTalking) {
    talkingDeadlines.set(clid, performance.now() + (clid === state.clid ? 150 : 600));
    scheduleTalkingSweep();
  } else {
    talkingDeadlines.delete(clid);
  }
}

function nativeIcon(name, extraClass = "", nativeName = name) {
  return `<svg class="ui-icon ${extraClass}" name="${nativeName}" aria-hidden="true"><use href="/ts-icons.svg#${name}"></use></svg>`;
}

function hydrateTreeChannelAvatar(item, channel) {
  const stack = item.querySelector(".tree-channel-icon > .tsv-item-icon-stack");
  const channelId = String(channel.id);
  if (!stack) return;

  const applyAvatar = (value, { requireConnected = true } = {}) => {
    const source = safeMediaUrl(value);
    if (!source || item.dataset.cid !== channelId) return;
    if (requireConnected && !item.isConnected) return;
    if (stack.querySelector(".tree-channel-avatar")) return;

    const sources = channelAvatarSources(source);
    const avatar = document.createElement("span");
    avatar.className = "tsv-magnify tsv-scale tsv-avatar tree-channel-avatar";
    avatar.classList.toggle("animated-avatar", Boolean(sources.animated));
    avatar.dataset.iconId = String(channel.iconId ?? "");
    avatar.setAttribute("aria-hidden", "true");

    const createImage = (src, frameClass) => {
      const image = document.createElement("img");
      image.className = [
        "tsv-icon",
        "tsv-icon-no-animation",
        "tsv-avatar",
        frameClass,
        "tree-channel-avatar-image",
      ].join(" ");
      image.alt = "";
      image.decoding = "async";
      image.draggable = false;
      image.referrerPolicy = "no-referrer";
      image.src = src;
      image.addEventListener("load", () => {
        avatar.hidden = false;
        stack.classList.add("has-channel-avatar");
      }, { once: true });
      image.addEventListener("error", () => avatar.remove(), { once: true });
      return image;
    };

    avatar.append(createImage(sources.paused, "single-frame"));
    if (sources.animated) {
      avatar.append(createImage(sources.animated, "all-frames"));
    }
    stack.append(avatar);
    if (!avatar.isConnected) return;
    if (!sources.animated) {
      avatar.hidden = false;
      stack.classList.add("has-channel-avatar");
    }
  };

  const directUrl = safeMediaUrl(channel.iconUrl ?? channel.icon_url);
  if (directUrl) {
    applyAvatar(directUrl, { requireConnected: false });
    return;
  }

  const iconId = Number(channel.iconId);
  if (!Number.isInteger(iconId) || iconId < 1000) return;
  const previews = serverIconPreviews;
  if (!previews) return;
  void previews.get(iconId).then(url => {
    if (previews === serverIconPreviews) applyAvatar(url);
  }).catch(() => {});
}

function countryFlag(value) {
  const code = String(value ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return [...code].map(letter => String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65)).join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- Mobile tab switching ----------------------------------------------------

function setDetailsOpen(open) {
  el.mainScreen.dataset.detailsOpen = String(open);
  syncDetailActivityState();
}

new ResizeObserver(syncChatPanelVisibility).observe(el.chatPanel);

function syncDetailActivityState() {
  const panel = el.detailsPanel;
  if (!panel) return;
  const root = $("#activity-slideover");
  const showDetailContent = Boolean(
    activeDetailsEntry?.host?.parentElement === el.itemDetails &&
    activeDetailsEntry.host.isConnected
  );
  const showMainContent = el.mainScreen.dataset.detailsOpen !== "false" || !showDetailContent;
  const slideoverOpen = root?.hidden === false;
  syncChatPanelVisibility();
  panel.classList.toggle("tsv-activity-secondary", showDetailContent && showMainContent);
  panel.classList.toggle("tsv-activity-primary", showDetailContent && !showMainContent);
  panel.classList.toggle("tsv-activity-overlaid", slideoverOpen);
  el.mainScreen
    .querySelector(".channels-panel")
    ?.classList.toggle(
      "tsv-activity-overlaid",
      slideoverOpen && root?.classList.contains("is-dragging"),
    );
}

function showDesktopDetail(panelId) {
  if (el.mainScreen.hasAttribute("data-recording-open")) workspaceActions.closeLocalRecording(false);
  if (el.mainScreen.hasAttribute("data-server-information-open")) workspaceActions.closeServerInformation(false);
  if (el.mainScreen.hasAttribute("data-server-permissions-open")) workspaceActions.closeServerPermissions(false);
  el.mainScreen.dataset.desktopDetail = panelId;
  setDetailsOpen(true);
}

function showChannelDetails(cid) {
  closeActivitySlideover({ immediate: true });
  setWorkspaceItem({ kind: "channel", id: cid }, cid !== state.cid);
  showDesktopDetail(cid === state.cid ? "chat-panel" : "clients-panel");
}

function showMemberDetails(member) {
  closeActivitySlideover({ immediate: true });
  // Selecting the channel first would discard this member's pending or loaded detail.
  if (state.selectedCid !== member.cid || !workspaceMemberMatchesItem(workspaceItem, member)) {
    selectChannel(member.cid);
  }
  setWorkspaceItem({ kind: "member", id: member.id, uid: member.uid }, true);
  switchMobileTab("clients-panel");
}

function beginSelfNicknameEdit(_member, person) {
  if (!person.isSelf || person.id !== state.clid) return false;
  return beginTreeRename("member");
}

window.addEventListener("keyup", event => {
  if (event.altKey || event.shiftKey || event.ctrlKey || event.metaKey || event.key !== "F2") return;
  if (!workspaceItem || !["channel", "member"].includes(workspaceItem.kind)) return;
  if (!beginTreeRename(workspaceItem.kind)) return;
  event.preventDefault();
  event.stopPropagation();
});

el.channelChatButton.addEventListener("click", () => {
  if (!state.connected || !state.cid) return;
  clearChannelRowClicks();
  selectChannel(state.cid);
  switchMobileTab("chat-panel");
  switchChatSession(chatKeyForChannel(), { focusInput: true });
});

function hideWorkspaceDetails() {
  clearChannelRowClicks();
  closeActivitySlideover({ immediate: true });
  if (el.mainScreen.hasAttribute("data-server-information-open")) workspaceActions.closeServerInformation(false);
  if (el.mainScreen.hasAttribute("data-server-permissions-open")) workspaceActions.closeServerPermissions(false);
  setDetailsOpen(false);
}

function switchMobileTab(panelId) {
  el.layout.dispatchEvent(new Event("tsweb-close-resource"));
  const settingsHadFocus = settings?.containsFocus?.() === true;
  settings?.close({ restoreFocus: false });
  closeActivitySlideover({ immediate: true });
  if (el.mainScreen.hasAttribute("data-recording-open")) workspaceActions.closeLocalRecording(false);
  if (el.mainScreen.hasAttribute("data-server-information-open")) workspaceActions.closeServerInformation();
  if (el.mainScreen.hasAttribute("data-server-permissions-open")) workspaceActions.closeServerPermissions();
  if (el.mainScreen.hasAttribute("data-permissions-open")) workspaceActions.closePermissions();
  if (el.mainScreen.hasAttribute("data-server-icons-open")) workspaceActions.closeServerIcons();
  if (el.mainScreen.hasAttribute("data-server-bans-open")) workspaceActions.closeServerBans();
  if (el.mainScreen.hasAttribute("data-server-temp-passwords-open")) workspaceActions.closeTemporaryPasswords();
  if (el.mainScreen.hasAttribute("data-channel-files-open")) workspaceActions.closeChannelFiles();
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.classList.contains(panelId)));
  document.querySelectorAll(".mobile-tab").forEach((t) => t.classList.toggle("active", t.dataset.panel === panelId));
  el.mainScreen.dataset.mobilePanel = panelId;
  syncChatPanelVisibility();
  if (!isMobileLayout() && panelId !== "channels-panel") showDesktopDetail(panelId);
  if (panelId === "clients-panel") {
    if (workspaceItem) setWorkspaceItem(workspaceItem, true);
    else renderWorkspaceItem();
  }
  document.querySelectorAll("[data-view]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === panelId)));
  if (settingsHadFocus) {
    requestAnimationFrame(() => {
      const target = Array.from(document.querySelectorAll([
        `.mobile-tab[data-panel="${panelId}"]`,
        `[data-workspace-view="${panelId}"]`,
        `[data-view="${panelId}"]`,
      ].join(",")))
        .find(node => node.getClientRects().length > 0);
      target?.focus({ preventScroll: true });
    });
  }
  if (panelId === "chat-panel") requestAnimationFrame(() => {
    el.chatLog.scrollTop = el.chatLog.scrollHeight;
    chatSessions.setDistanceToBottom(0);
    renderChatTabs();
  });
}

document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => switchMobileTab(button.dataset.view)));
document.querySelectorAll("[data-workspace-view]").forEach(button => {
  button.addEventListener("click", () => switchMobileTab(button.dataset.workspaceView));
});
window.matchMedia("(max-width: 768px)").addEventListener("change", () => {if(state.connected) renderClients();});
document.querySelectorAll(".mobile-tab").forEach((tab) => {
  tab.addEventListener("click", () => switchMobileTab(tab.dataset.panel));
});

// ---- Events ------------------------------------------------------------------

$("#entry-server-name").textContent = lastConnection?.serverName || "TeamSpeak";
el.form.addEventListener("submit", (e) => {
  e.preventDefault();
  clearTimeout(connectionFormSaveTimer);
  startConnecting();
  connect(
    el.addr.value.trim(),
    el.nickname.value.trim() || "Guest",
    el.password.value,
    el.channel.value.trim(),
    el.channelpw.value,
  );
});

const fullscreenButton = $("#fullscreen-btn");
fullscreenButton.hidden = !document.fullscreenEnabled;
fullscreenButton.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    addChatLine({ system: error.message });
  }
});
const windowMinimizeButton = $("#window-minimize-btn");
windowMinimizeButton.addEventListener("click", () => {
  window.dispatchEvent(new CustomEvent("tsweb-window-minimize"));
});
const windowCloseButton = $("#window-close-btn");
windowCloseButton.addEventListener("click", () => {
  window.dispatchEvent(new CustomEvent("tsweb-window-close"));
  window.close();
  el.disconnectBtn.click();
});
document.addEventListener("fullscreenchange", () => {
  fullscreenButton.setAttribute("aria-pressed", String(Boolean(document.fullscreenElement)));
});

el.disconnectBtn.addEventListener("click", () => {
  connectionIntent++;
  stopReconnect();
  send({ type: "disconnect" });
  onDisconnected();
});

el.joinBtn.addEventListener("click", () => {
  joinChannel(state.selectedCid);
});

el.chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = el.chatInput.value.trim();
  if (!text || pendingJoinCid !== null || !state.connected) return;
  syncChatSessionContext();
  let target;
  try {
    target = chatSessions.sendTarget();
  } catch (error) {
    showChannelSwitchStatus(error.message, true);
    return;
  }
  if (!send({
    type: "chat",
    targetMode: target.targetMode,
    target: target.target,
    message: text,
  })) return;
  el.chatInput.value = "";
  chatSessions.setDraft(target.sessionKey, "");
  el.chatInput.dispatchEvent(new Event("input", { bubbles: true }));
});

el.chatInput.addEventListener("input", () => {
  const activeKey = chatSessions.activeKey;
  if (activeKey) chatSessions.setDraft(activeKey, el.chatInput.value);
});

el.chatLog.addEventListener("scroll", () => {
  chatSessions.setDistanceToBottom(chatDistanceToBottom());
  renderChatTabs();
}, { passive: true });

function showConnectError(msg) {
  connectionTerminalFailure = true;
  finishConnecting();
  const message = typeof msg === "string" ? msg : msg.message;
  showConnectionFailure({
    message,
    address: typeof msg === "object" && msg.address ? msg.address : pendingConnectRequest?.addr,
    retryable: true,
  });
}

// VU meter polling
setInterval(() => {
  el.micMeter.style.width = `${Math.round(audio.micLevel * 100)}%`;
  el.micMeter.classList.toggle("hot", audio.micLevel > 0.85);
  el.outMeter.style.width = `${Math.round(audio.outLevel * 100)}%`;
  el.outMeter.classList.toggle("hot", audio.outLevel > 0.85);
}, 90);

function bindWorkspaceMenu(node, open) {
  node.addEventListener("contextmenu", open);
  node.addEventListener("keydown", event => {
    if (event.target !== node) return;
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) open(event);
  });
}

function workspaceMenuButton(className, open) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "shell-button " + className;
  button.textContent = "⋯";
  button.setAttribute("aria-label", workspaceActions.label("more"));
  button.setAttribute("aria-haspopup", "menu");
  button.addEventListener("click", open);
  return button;
}

function currentMember(client) {
  return state.clients.find(person => Number(person.id) === Number(client.id) &&
    person.uid === client.uid && !person.isSelf && person.type === 0);
}

function sendToMember(client, type, message) {
  const member = currentMember(client);
  if (!state.connected || !member) return false;
  const target = type === "poke" ? { clid: member.id } : { targetMode: 1, target: String(member.id) };
  if (!state.memberMessageResults) return send({ type, ...target, message });
  return workspaceRequest(type, undefined, { ...target, uid: member.uid, message });
}

function permissionGroupCapabilities(capabilities, scope) {
  const source = capabilities && typeof capabilities === "object" ? capabilities : {};
  return {
    ...source,
    listMembers: source.members === true,
    removeMembers: source.removeMembers === true,
    listServerGroupMembers: source.members === true,
    removeGroupMembers: source.removeMembers === true,
    setDefaultServerGroup: scope === "serverGroup" && source.setDefault === true,
    setDefaultChannelGroup: scope === "channelGroup" && source.setDefault === true,
    setDefaultChannelAdminGroup: scope === "channelGroup" && source.setDefaultChannelAdmin === true,
  };
}

function workspaceRequest(type, target, args = {}, timeoutMs = 14000, onProgress) {
  const requestId = ++workspaceMessageId;
  const memberId = target?.kind === "member" ? Number(target.id) : Number.NaN;
  if (Number.isSafeInteger(memberId) && memberId > 0) {
    target = { ...target, id: memberId };
  }
  const changesServerPassword = type === "serverSettings" && args.action === "save" && Boolean(args.passwordChange);
  const uncertain = {
    ...(type === "itemAction" && ["editChannel", "banMember"].includes(args.action)
      ? { outcomeUnknown: true }
      : {}),
    ...(type === "serverBans" && !["capabilities", "list"].includes(args.operation?.action) ? { outcomeUnknown: true } : {}),
    ...(type === "serverTempPasswords" && ["create", "delete"].includes(args.operation?.action) ? { failure: "outcomeUnknown" } : {}),
    ...(type === "privilegeKeys" && ["create", "delete"].includes(args.operation?.action) ? { failure: "outcomeUnknown" } : {}),
    ...(type === "privilegeKey" ? { failure: "timeout" } : {}),
    ...(["serverWelcome", "serverSettings"].includes(type) && args.action === "save" ? { outcomeUnknown: true } : {}),
    ...(type === "serverPermissionGroupAction" ? { failure: "outcomeUnknown" } : {}),
  };
  return new Promise(resolve => {
    const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0
      ? setTimeout(() => settleWorkspaceRequest({
        requestId,
        error: t("message.server_request_timeout"),
        ...uncertain,
      }), timeoutMs)
      : null;
    workspaceRequests.set(requestId, {
      resolve,
      timeout,
      uncertain,
      changesServerPassword,
      onProgress: typeof onProgress === "function" ? onProgress : undefined,
    });
    if (!send({ type, target, requestId, ...args })) {
      settleWorkspaceRequest({ requestId, error: t("message.bridge_closed"), ...uncertain });
    }
  });
}

function requestServerIcon(iconId) {
  return runtimeConfig.serverIcons
    ? workspaceRequest("prepareServerIcon", undefined, { iconId })
    : Promise.resolve(null);
}

function requestServerPermissionGroups(scope) {
  return runtimeConfig.serverPermissions
    ? workspaceRequest("serverPermissionGroups", undefined, { scope }).then(result => ({
      ...result,
      capabilities: permissionGroupCapabilities(result?.capabilities, scope),
    }))
    : Promise.resolve({ groups: [], error: "Server permissions are unavailable." });
}

function nextServerSnapshotOperationId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
}

async function resolveServerImage({ channelId, parsed, source } = {}) {
  if (!runtimeConfig.channelFilesSameOrigin || !state.connected) return null;
  const details = parsed || parseTs3ImageSource(source);
  if (!details?.path) return null;
  const targetChannelId = String(channelId || state.cid || "");
  if (!/^[1-9]\d{0,19}$/.test(targetChannelId)) return null;
  const result = await workspaceRequest(
    "prepareChannelDownload",
    { kind: "channel", id: targetChannelId },
    { path: details.path },
  );
  if (!result?.url || !/^\/api\/channel-file\/[\w-]{32}$/.test(result.url)) return null;
  const origin = new URL(bridgeWebSocketUrl());
  origin.protocol = origin.protocol === "wss:" ? "https:" : "http:";
  return {
    url: new URL(result.url, origin).href,
    cancel: result.cancellable === true
      ? () => send({ type: "cancelChannelDownload", requestId: result.requestId })
      : null,
  };
}

function resolveChannelBannerUrl(channel, { animated = false } = {}) {
  const source = String(channel?.bannerGfxUrl ?? "").trim();
  if (!source.toLowerCase().startsWith("ts3image:")) return null;
  return resolveServerImage({
    channelId: channel?.id,
    parsed: parseTs3ImageSource(source),
    source,
  }).then(result => {
    if (!result?.url) return null;
    return { ...result, animated };
  });
}

function settleWorkspaceRequest(msg) {
  const pending = workspaceRequests.get(msg.requestId);
  if (!pending) return;
  workspaceRequests.delete(msg.requestId);
  clearTimeout(pending.timeout);
  pending.resolve(msg);
}

let settings;

const clientAvatarStateListeners = new Set();
let clientAvatarPreviewUrl = "";
let clientAvatarPreviewMd5 = "";
let clientAvatarKnownMaxBytes = 0;
let clientAvatarConnectionRevision = 0;

function clientAvatarIdentityKey() {
  return [
    clientAvatarConnectionRevision,
    state.generation,
    state.uid || state.identityUid || "",
    state.clid || "",
    state.connectionIdentity || "",
  ].join(":");
}

function currentSelfClient() {
  return state.clients.find(client =>
    Number(client.type) === 0 &&
    (client.isSelf === true || client.id === state.clid)
  ) || null;
}

function clientAvatarUrlFor(client) {
  for (const value of [
    client?.avatarUrl,
    client?.avatar_url,
    client?.clientAvatar?.url,
    client?.avatarSet?.url,
  ]) {
    const url = safeMediaUrl(value);
    if (url) return url;
  }
  return "";
}

function clientAvatarSnapshot() {
  const self = currentSelfClient();
  const avatarUrl = clientAvatarPreviewUrl || clientAvatarUrlFor(self);
  const flagAvatar = String(
    self?.flagAvatar ??
    self?.flag_avatar ??
    clientAvatarPreviewMd5 ??
    "",
  ).trim();
  return {
    connected: state.connected,
    identityKey: clientAvatarIdentityKey(),
    nickname: String(self?.nickname || state.nickname || ""),
    avatarUrl,
    hasAvatar: Boolean(avatarUrl || flagAvatar),
    maxBytes: clientAvatarKnownMaxBytes,
  };
}

function notifyClientAvatarState() {
  for (const listener of [...clientAvatarStateListeners]) {
    try {
      listener(clientAvatarSnapshot());
    } catch (error) {
      console.warn("Unable to update the TeamSpeak avatar settings:", error);
    }
  }
}

function subscribeClientAvatarState(listener) {
  if (typeof listener !== "function") return () => {};
  clientAvatarStateListeners.add(listener);
  return () => clientAvatarStateListeners.delete(listener);
}

function revokeClientAvatarPreview() {
  if (!clientAvatarPreviewUrl) return;
  try {
    URL.revokeObjectURL(clientAvatarPreviewUrl);
  } catch {}
  clientAvatarPreviewUrl = "";
  clientAvatarPreviewMd5 = "";
}

function clearClientAvatarFieldsFromSelf() {
  const self = currentSelfClient();
  if (!self) return;
  delete self.avatarUrl;
  delete self.avatar_url;
  delete self.flagAvatar;
  delete self.flag_avatar;
  if (self.clientAvatar && typeof self.clientAvatar === "object") {
    delete self.clientAvatar.url;
  }
  if (self.avatarSet && typeof self.avatarSet === "object") {
    delete self.avatarSet.url;
  }
}

function reconcileSelfAvatar(update) {
  if (!clientAvatarPreviewUrl || !update) return;
  const flag = update.flagAvatar ?? update.flag_avatar;
  const url = clientAvatarUrlFor(update);
  const replaced = typeof flag === "string" && flag !== clientAvatarPreviewMd5;
  if (replaced || (url && url !== clientAvatarPreviewUrl)) {
    const self = currentSelfClient();
    if (self?.avatarUrl === clientAvatarPreviewUrl) delete self.avatarUrl;
    if (self?.avatar_url === clientAvatarPreviewUrl) delete self.avatar_url;
    revokeClientAvatarPreview();
    return;
  }
  applyClientAvatarPreviewToSelf();
}

function applyClientAvatarPreviewToSelf() {
  if (!clientAvatarPreviewUrl) return;
  const self = currentSelfClient();
  if (!self) return;
  self.avatarUrl = clientAvatarPreviewUrl;
  self.avatar_url = clientAvatarPreviewUrl;
  if (clientAvatarPreviewMd5) self.flagAvatar = clientAvatarPreviewMd5;
}

function beginClientAvatarConnection() {
  clientAvatarConnectionRevision += 1;
  clientAvatarKnownMaxBytes = 0;
  revokeClientAvatarPreview();
  clearClientAvatarFieldsFromSelf();
  notifyClientAvatarState();
}

function finishClientAvatarConnection() {
  beginClientAvatarConnection();
}

async function prepareClientAvatarUpload({
  size,
  contentType,
  identityKey,
} = {}) {
  const expectedIdentity = clientAvatarIdentityKey();
  if (!state.connected || identityKey !== expectedIdentity) {
    return { fileError: "unavailable" };
  }
  const result = await workspaceRequest(
    "prepareClientAvatarUpload",
    undefined,
    { size, contentType },
    30_000,
  );
  if (!state.connected || identityKey !== clientAvatarIdentityKey()) {
    return { fileError: "unavailable" };
  }
  const maxBytes = Number(result?.maxBytes);
  if (Number.isSafeInteger(maxBytes) && maxBytes > 0) {
    clientAvatarKnownMaxBytes = maxBytes;
    notifyClientAvatarState();
  }
  if (result?.error && !result.fileError) return { ...result, fileError: "unavailable" };
  return result || { fileError: "unavailable" };
}

async function deleteClientAvatar({ identityKey } = {}) {
  const expectedIdentity = clientAvatarIdentityKey();
  if (!state.connected || identityKey !== expectedIdentity) {
    return { fileError: "unavailable" };
  }
  const result = await workspaceRequest(
    "deleteClientAvatar",
    undefined,
    {},
    18_000,
  );
  if (!state.connected || identityKey !== clientAvatarIdentityKey()) {
    return { fileError: "unavailable" };
  }
  if (result?.error && !result.fileError) return { ...result, fileError: "unavailable" };
  return result || { fileError: "unavailable" };
}

function refreshSelfAvatarPresentation() {
  const self = currentSelfClient();
  if (self) {
    refreshWorkspaceMemberNodes([self]);
    renderClients();
    if (workspaceItem?.kind === "member" && workspaceItem.id === self.id) {
      renderWorkspaceItem();
    }
  }
  refreshDirectory();
}

function commitClientAvatar(payload) {
  if (!state.connected || payload?.identityKey !== clientAvatarIdentityKey()) {
    throw new Error("The TeamSpeak avatar session changed before the upload completed");
  }
  const avatarUrl = safeMediaUrl(payload?.avatarUrl);
  if (!avatarUrl) throw new Error("The TeamSpeak avatar preview is unavailable");
  if (clientAvatarPreviewUrl && clientAvatarPreviewUrl !== avatarUrl) {
    try {
      URL.revokeObjectURL(clientAvatarPreviewUrl);
    } catch {}
  }
  clientAvatarPreviewUrl = avatarUrl;
  clientAvatarPreviewMd5 = String(payload?.md5 || "");
  applyClientAvatarPreviewToSelf();
  refreshSelfAvatarPresentation();
  notifyClientAvatarState();
  requestRefresh();
}

function clearClientAvatar() {
  revokeClientAvatarPreview();
  clearClientAvatarFieldsFromSelf();
  refreshSelfAvatarPresentation();
  notifyClientAvatarState();
  requestRefresh();
}

async function syncChannelTransferLimits() {
  if (!state.connected || !runtimeConfig.channelTransferLimits) return;
  const issued = ++transferLimitRevision;
  const limits = transferRatesInBytes(transferPreferences);
  const response = await workspaceRequest("setChannelTransferLimits", undefined, limits);
  if (issued !== transferLimitRevision) return;
  transferRateSyncFailed = Boolean(response.error) ||
    response.uploadBps !== limits.uploadBps || response.downloadBps !== limits.downloadBps;
  settings?.sync();
}

function canChooseDownloadLocation() {
  return canChooseDownloadDirectory() || (runtimeConfig.channelFilesSameOrigin && window.isSecureContext &&
    typeof window.showSaveFilePicker === "function");
}

function canChooseDownloadDirectory() {
  return runtimeConfig.channelFilesSameOrigin && window.isSecureContext &&
    typeof window.showDirectoryPicker === "function";
}

function pickDownloadDirectory(startIn) {
  return window.showDirectoryPicker({ id: "teamspeak-channel-files", mode: "readwrite",
    ...(startIn ? { startIn } : {}),
  });
}

async function changeDownloadDirectory() {
  if (!canChooseDownloadDirectory()) return;
  const directory = await pickDownloadDirectory(downloadDirectory || lastDownloadDirectory);
  const { writeDownloadDirectory } = await import("./download-directory-preference.js");
  await writeDownloadDirectory(directory);
  downloadDirectory = directory;
  lastDownloadDirectory = directory;
}

let detailsView;
let detailsLanguage;
let detailsServerId;
let detailsContentCache;
let detailsModeRegistry;
let activeDetailsEntry;
let activeDetailsPresentation;
let activeSlideoverEntry;
let activeSlideoverPresentation;
let activeSlideoverItem;
let slideoverCloseTimer;
let slideoverTransitionToken = 0;
let activeSlideoverDrag;
let slideoverEdgesHideTimer;
let slideoverEdgesRevealFrame;

function slideoverGeometryForCurrentWindow(dragPosition = 0, dragging = false) {
  const sidebarVisible = !isMobileLayout();
  const sidebarWidth =
    el.mainScreen.dataset.directory === "compact"
      ? ACTIVITY_SLIDEOVER_LAYOUT.compactSidebarWidth
      : ACTIVITY_SLIDEOVER_LAYOUT.sidebarWidth;
  return activitySlideoverGeometry({
    viewportWidth: window.innerWidth,
    sidebarWidth,
    sidebarVisible,
    mainWidth: ACTIVITY_SLIDEOVER_LAYOUT.mainWidth,
    dragPosition,
    dragging,
  });
}

function applyActivitySlideoverGeometry(geometry) {
  const root = $("#activity-slideover");
  if (!root) return;
  root.style.width = `${geometry.currentWidth}px`;
  root.style.right = `${geometry.right}px`;
  root.style.transition = geometry.transition;
  root.dataset.slideoverDragPosition = String(geometry.dragPosition);
  const handle = root.querySelector("[data-activity-slideover-resize-handle]");
  if (handle) {
    handle.setAttribute(
      "aria-valuemin",
      String(ACTIVITY_SLIDEOVER_LAYOUT.minimumWidth),
    );
    handle.setAttribute("aria-valuemax", String(Math.round(geometry.expandedLimit)));
    handle.setAttribute("aria-valuenow", String(Math.round(geometry.currentWidth)));
    handle.setAttribute("aria-valuetext", `${Math.round(geometry.currentWidth)}px`);
  }
}

function updateActivitySlideoverEdges(geometry) {
  const edges = $("#activity-slideover-edges");
  if (!edges) return;
  edges
    .querySelector('[data-activity-slideover-edge="expand"]')
    ?.classList.toggle("highlighted", geometry.condensed === -1);
  edges
    .querySelector('[data-activity-slideover-edge="close"]')
    ?.classList.toggle("highlighted", geometry.condensed === 1);
}

function showActivitySlideoverEdges() {
  const edges = $("#activity-slideover-edges");
  if (!edges) return;
  clearTimeout(slideoverEdgesHideTimer);
  slideoverEdgesHideTimer = undefined;
  if (slideoverEdgesRevealFrame !== undefined) {
    cancelAnimationFrame(slideoverEdgesRevealFrame);
  }
  edges.hidden = false;
  edges.setAttribute("aria-hidden", "false");
  slideoverEdgesRevealFrame = requestAnimationFrame(() => {
    slideoverEdgesRevealFrame = undefined;
    edges.classList.add("is-visible");
  });
}

function hideActivitySlideoverEdges({ immediate = false } = {}) {
  const edges = $("#activity-slideover-edges");
  if (!edges) return;
  clearTimeout(slideoverEdgesHideTimer);
  slideoverEdgesHideTimer = undefined;
  if (slideoverEdgesRevealFrame !== undefined) {
    cancelAnimationFrame(slideoverEdgesRevealFrame);
    slideoverEdgesRevealFrame = undefined;
  }
  edges.classList.remove("is-visible");
  updateActivitySlideoverEdges(slideoverGeometryForCurrentWindow());
  if (immediate) {
    edges.hidden = true;
    edges.setAttribute("aria-hidden", "true");
    return;
  }
  slideoverEdgesHideTimer = setTimeout(() => {
    edges.hidden = true;
    edges.setAttribute("aria-hidden", "true");
    slideoverEdgesHideTimer = undefined;
  }, 220);
}

function removeActivitySlideoverDragListeners() {
  document.removeEventListener("pointermove", onActivitySlideoverPointerMove, true);
  document.removeEventListener("pointerup", onActivitySlideoverPointerEnd, true);
  document.removeEventListener("pointercancel", onActivitySlideoverPointerCancel, true);
}

function clearActivitySlideoverDrag({ immediateEdges = false } = {}) {
  removeActivitySlideoverDragListeners();
  const handle = activeSlideoverDrag?.handle;
  const pointerId = activeSlideoverDrag?.pointerId;
  activeSlideoverDrag = undefined;
  if (pointerId !== undefined && handle?.hasPointerCapture?.(pointerId)) {
    try {
      handle.releasePointerCapture(pointerId);
    } catch {
      // The handle may already be detached when the slideover closes.
    }
  }
  handle?.classList.remove("tsv-active");
  $("#activity-slideover")?.classList.remove("is-dragging");
  hideActivitySlideoverEdges({ immediate: immediateEdges });
  syncDetailActivityState();
}

function beginActivitySlideoverDrag(event) {
  const root = $("#activity-slideover");
  if (
    !root ||
    root.hidden ||
    activeSlideoverDrag ||
    event.button !== 0 ||
    event.isPrimary === false
  ) {
    return;
  }
  event.preventDefault();
  activeSlideoverDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    handle: event.currentTarget,
  };
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // Document-level listeners still preserve the native drag fallback.
  }
  event.currentTarget.classList.add("tsv-active");
  root.classList.add("is-dragging");
  document.addEventListener("pointermove", onActivitySlideoverPointerMove, true);
  document.addEventListener("pointerup", onActivitySlideoverPointerEnd, true);
  document.addEventListener("pointercancel", onActivitySlideoverPointerCancel, true);
  showActivitySlideoverEdges();
  const geometry = slideoverGeometryForCurrentWindow(0, true);
  applyActivitySlideoverGeometry(geometry);
  updateActivitySlideoverEdges(geometry);
  syncDetailActivityState();
}

function onActivitySlideoverPointerMove(event) {
  if (!activeSlideoverDrag || event.pointerId !== activeSlideoverDrag.pointerId) return;
  event.preventDefault();
  const geometry = slideoverGeometryForCurrentWindow(
    event.clientX - activeSlideoverDrag.startX,
    true,
  );
  applyActivitySlideoverGeometry(geometry);
  updateActivitySlideoverEdges(geometry);
}

function onActivitySlideoverPointerEnd(event) {
  if (!activeSlideoverDrag || event.pointerId !== activeSlideoverDrag.pointerId) return;
  const geometry = slideoverGeometryForCurrentWindow(
    event.clientX - activeSlideoverDrag.startX,
    false,
  );
  clearActivitySlideoverDrag();
  if (geometry.condensed === 1) {
    applyActivitySlideoverGeometry(geometry);
    closeActivitySlideover();
    return;
  }
  if (geometry.condensed === -1) {
    expandActivitySlideover();
    return;
  }
  requestAnimationFrame(() => {
    if ($("#activity-slideover")?.hidden === false) {
      applyActivitySlideoverGeometry(slideoverGeometryForCurrentWindow(0, false));
    }
  });
}

function onActivitySlideoverPointerCancel(event) {
  if (!activeSlideoverDrag || event.pointerId !== activeSlideoverDrag.pointerId) return;
  clearActivitySlideoverDrag();
  requestAnimationFrame(() => {
    if ($("#activity-slideover")?.hidden === false) {
      applyActivitySlideoverGeometry(slideoverGeometryForCurrentWindow(0, false));
    }
  });
}

function createActivitySlideoverResizeHandle() {
  const handle = document.createElement("div");
  handle.className =
    "tsv-resize-handle tsv-resize-handle-left ts-activity-slideover-resize-handle";
  handle.dataset.activitySlideoverResizeHandle = "";
  handle.setAttribute("role", "separator");
  handle.setAttribute("aria-orientation", "vertical");
  handle.setAttribute("aria-label", t("layout.resize_chat"));
  handle.tabIndex = 0;
  handle.innerHTML = [
    '<div class="tsv-resize-handle-grabber" aria-hidden="true">',
    '<span class="tsv-resize-handle-grabber-back">',
    '<svg viewBox="0 0 22 22"><use href="/ts-icons.svg#chevron"></use></svg>',
    "</span>",
    '<span class="tsv-resize-handle-grabber-forward">',
    '<svg viewBox="0 0 22 22"><use href="/ts-icons.svg#chevron"></use></svg>',
    "</span>",
    "</div>",
  ].join("");
  handle.addEventListener("pointerdown", beginActivitySlideoverDrag);
  handle.addEventListener("keydown", event => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      closeActivitySlideover();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      expandActivitySlideover();
    }
  });
  return handle;
}

function populateActivitySlideoverContent(host) {
  const root = $("#activity-slideover");
  if (!root) return;
  root.replaceChildren(host, createActivitySlideoverResizeHandle());
  applyActivitySlideoverGeometry(slideoverGeometryForCurrentWindow(0, false));
}

function expandActivitySlideover() {
  if (!activeSlideoverItem) return false;
  closeActivitySlideover({ immediate: true });
  openLegacyServerInformationWorkspace();
  send({ type: "serverInfo", refresh: true });
  return true;
}

function defaultDetailItem() {
  if (!state.connected) return null;
  return {
    kind: "server",
    id: state.serverInfo?.uid || "connected-server",
    uid: state.serverInfo?.uid || "",
  };
}

function activeDetailItem() {
  return workspaceItem ?? defaultDetailItem();
}

function detailContentIdentifier(item, slot = "detail") {
  let identifier = "";
  if (item?.kind === "channel") identifier = `channel:${item.id}`;
  else if (item?.kind === "member") identifier = `member:${item.uid || `clid:${item.id}`}`;
  else if (item?.kind === "server") identifier = `server:${item.uid || item.id || "connected-server"}`;
  if (!identifier || slot === "detail") return identifier;
  return `${slot}:${identifier}`;
}

function detailContentForItem(item, slot = "detail") {
  const modeKey = item?.kind === "server" ? "info" : "details";
  return {
    identifier: detailContentIdentifier(item, slot),
    defaultModeKey: modeKey,
    item,
    kind: item?.kind,
  };
}

function detailContentModes(item) {
  if (item?.kind === "server") {
    return [
      { key: "info", keepAlive: false, listed: true },
      { key: "ServerLog", keepAlive: false, listed: true },
    ];
  }
  return [{ key: "details", keepAlive: true, listed: true }];
}

function moveServerInformationHome() {
  const panel = $("#server-information-workspace");
  const home = $("#server-information-workspace-home");
  if (!panel || !home) return;
  if (panel.previousElementSibling !== home) home.after(panel);
  if (panel.childElementCount > 0) workspaceActions.closeServerInformation(false);
  panel.hidden = true;
  el.mainScreen.removeAttribute("data-server-information-open");
}

function clearDetailsContentCache() {
  if (activeSlideoverEntry) finishActivitySlideoverClose();
  if (activeDetailsEntry && activeDetailsEntry.retained !== true) {
    destroyDetailsEntry(activeDetailsEntry);
  }
  detailsContentCache?.clear();
  detailsContentCache = undefined;
  detailsModeRegistry = undefined;
  activeDetailsEntry = undefined;
  activeDetailsPresentation = undefined;
  detailsView = undefined;
  syncDetailActivityState();
}

function destroyDetailsEntry(entry) {
  if (!entry) return;
  const root = entry.host.firstElementChild;
  root?.dispatchEvent(new Event("tsdetailsdispose"));
  if (entry.kind === "server") moveServerInformationHome();
  entry.host.replaceChildren();
  entry.host.remove();
  if (activeDetailsEntry === entry) {
    activeDetailsEntry = undefined;
    activeDetailsPresentation = undefined;
    detailsView = undefined;
  }
}

function createDetailsRuntime(currentServerId = state.serverInfo?.uid || "") {
  detailsModeRegistry = new ContentModeRegistry();
  detailsContentCache = new EvictableKeepAlive({
    max: 8,
    destroy: destroyDetailsEntry,
  });
  detailsLanguage = language;
  detailsServerId = currentServerId;
}

function ensureDetailsRuntime() {
  const currentServerId = state.serverInfo?.uid || "";
  if (!detailsContentCache || detailsServerId !== currentServerId) {
    clearDetailsContentCache();
    createDetailsRuntime(currentServerId);
  }
  return detailsContentCache;
}

function createDetailsViewForHost(host) {
  return createTsDetails(host, {
    language,
    isMuted: client => clientAudioPreferences(client).muted,
    localStatus: detailsStatusOverrides,
    translateKey: t,
    serverId: state.serverInfo?.uid || "",
    resolveChannelName(channelId) {
      return state.channels.find(channel => String(channel.id) === String(channelId))?.name || "";
    },
    resolveIconUrl(iconId) {
      return serverIconPreviews?.get(Number(iconId));
    },
    resolveBannerUrl(channel, options) {
      return resolveChannelBannerUrl(channel, options);
    },
    onChooseChannelIcon({ anchor, current }) {
      return workspaceActions.chooseChannelIcon(anchor, current);
    },
    onGroups: (event, member, options) => workspaceActions.groups(event, member, options),
    onRemoveGroup: (event, member, permissions, group) =>
      workspaceActions.removeMemberGroup(event, member, permissions, group),
    onFindMember: findMemberInTree,
    async onGrantTalkPower(_event, member, permissions) {
      if (
        !member ||
        permissions?.member?.canGrantTalkPower !== true ||
        !permissions.actions?.includes("grantTalkPower")
      ) {
        throw new Error("Grant Talk Power is no longer available");
      }
      const result = await workspaceActions.applyAction(
        { kind: "member", id: member.id, uid: member.uid },
        "grantTalkPower",
      );
      if (result?.error) throw new Error(result.error);
      return result;
    },
    async onEdit({ target, field, value }) {
      const action = { name: "renameChannel", topic: "editChannelTopic", description: "editChannelDescription" }[field];
      if (target.kind !== "channel" || !action) return { error: workspaceActions.label("unavailable") };
      const result = await workspaceRequest("itemAction", target, { action, value });
      if (result.error) return { error: result.error };
      if (workspaceItem?.kind === target.kind && workspaceItem.id === target.id) setWorkspaceItem(target, true, true);
      return { value };
    },
    async onChannelEdit({ target, channelEdit }) {
      const result = await workspaceRequest(
        "itemAction",
        target,
        { action: "editChannel", channelEdit },
        18000,
      );
      const channelEditResult = result.channelEditResult;
      const propertyErrors = Array.isArray(channelEditResult?.propertyErrors)
        ? channelEditResult.propertyErrors
        : [];
      if (propertyErrors.length) {
        for (const error of propertyErrors) showChannelEditPropertyNotification(error);
        if (Array.isArray(channelEditResult.appliedFields) && channelEditResult.appliedFields.length &&
            workspaceItem?.kind === target.kind && workspaceItem.id === target.id) {
          setWorkspaceItem(target, true, true);
        }
        return {
          value: false,
          reported: true,
          outcomeUnknown: channelEditResult.outcomeUnknown === true,
          channelEditResult,
        };
      }
      if (result.error) {
        showServerErrorNotification(
          result.outcomeUnknown ? t("channel.join_timeout") : result.error,
          result.code,
        );
        return {
          error: result.outcomeUnknown ? t("channel.join_timeout") : result.error,
          outcomeUnknown: result.outcomeUnknown === true,
          code: result.code,
          reported: true,
          channelEditResult,
        };
      }
      if (Array.isArray(channelEditResult?.appliedFields) && channelEditResult.appliedFields.length &&
          workspaceItem?.kind === target.kind && workspaceItem.id === target.id) {
        setWorkspaceItem(target, true, true);
      }
      if (channelEditResult?.appliedFields?.some(field => field !== "iconId")) {
        showTsNotification({
          message: "Channel properties updated successfully.",
          level: "announcement",
          tag: "channel-edit-success",
        });
      }
      return { value: true, channelEditResult };
    },
  });
}

function prepareDetailPresentation(item, slot = "detail") {
  ensureDetailsRuntime();
  const content = detailContentForItem(item, slot);
  detailsModeRegistry.registerContent(content, detailContentModes(item));
  const mode = detailsModeRegistry.resolveMode(content);
  const presentation = {
    content,
    identifier: content.identifier,
    mode,
    renderKey: renderedViewKey(content.identifier, mode),
  };
  const createEntry = () => {
    const host = document.createElement("div");
    host.className = "ts-details-content-view";
    host.hidden = true;
    host.dataset.contentKey = presentation.renderKey;
    host.dataset.contentIdentifier = presentation.identifier;
    host.dataset.detailKind = item.kind;
    host.dataset.detailSlot = slot;
    const view = item.kind === "server" ? null : createDetailsViewForHost(host);
    return {
      host,
      identifier: presentation.identifier,
      key: presentation.renderKey,
      kind: item.kind,
      language,
      view,
      viewState: null,
      retained: mode.keepAlive === true,
    };
  };
  const sameActiveRender =
    activeDetailsEntry &&
    activeDetailsPresentation?.identifier === presentation.identifier &&
    activeDetailsPresentation?.renderKey === presentation.renderKey;
  let entry;
  if (sameActiveRender) {
    entry = activeDetailsEntry;
  } else {
    if (activeDetailsEntry && activeDetailsPresentation?.mode?.keepAlive !== true) {
      destroyDetailsEntry(activeDetailsEntry);
    }
    if (mode.keepAlive) {
      ({ entry } = detailsContentCache.acquire(presentation.renderKey, createEntry));
    } else {
      entry = createEntry();
    }
  }
  if (entry.language !== language) {
    if (entry.retained) {
      ({ entry } = detailsContentCache.replace(presentation.renderKey, createEntry));
    } else {
      destroyDetailsEntry(entry);
      entry = createEntry();
    }
  }
  return { ...presentation, entry };
}

function captureActiveDetailsView() {
  if (!activeDetailsEntry) return;
  activeDetailsEntry.viewState = captureDetailViewState(activeDetailsEntry.host);
}

function activateDetailEntry(entry) {
  if (activeDetailsEntry && activeDetailsEntry !== entry) captureActiveDetailsView();
  for (const child of el.itemDetails.children) {
    if (child.classList?.contains("ts-details-content-view")) {
      child.hidden = child !== entry.host;
      child.setAttribute("aria-hidden", child === entry.host ? "false" : "true");
    }
  }
  if (entry.host.parentElement !== el.itemDetails) el.itemDetails.append(entry.host);
  entry.host.hidden = false;
  entry.host.setAttribute("aria-hidden", "false");
  restoreDetailViewState(entry.host, entry.viewState);
  activeDetailsEntry = entry;
  detailsView = entry.view;
  el.itemDetails.dataset.detailKind = entry.kind;
  syncDetailActivityState();
}

function hideAllDetailEntries() {
  captureActiveDetailsView();
  for (const child of el.itemDetails.children) {
    if (child.classList?.contains("ts-details-content-view")) {
      child.hidden = true;
      child.setAttribute("aria-hidden", "true");
    }
  }
  activeDetailsEntry = undefined;
  activeDetailsPresentation = undefined;
  detailsView = undefined;
  delete el.itemDetails.dataset.detailKind;
  syncDetailActivityState();
}

function refreshDetailLanguage() {
  detailsLanguage = language;
  if (
    !activeDetailsEntry ||
    activeDetailsEntry.language === language ||
    !detailsContentCache
  ) {
    return;
  }
  captureActiveDetailsView();
  const staleEntry = activeDetailsEntry;
  activeDetailsEntry = undefined;
  activeDetailsPresentation = undefined;
  detailsView = undefined;
  if (staleEntry.retained !== true) destroyDetailsEntry(staleEntry);
  renderWorkspaceItem();
}

function resetWorkspaceDetailState({ clearDepartedMember = false } = {}) {
  workspaceDetail = null;
  workspaceDetailRequest++;
  workspaceDetailPending = false;
  if (clearDepartedMember) workspaceDepartedMember = null;
}

function renderActiveWorkspaceTitle() {
  const active = activeDetailItem();
  const member = workspaceMemberForItem(active);
  const channel = active?.kind === "channel"
    ? state.channels.find(item => String(item.id) === String(active.id))
    : null;
  renderWorkspacePanelTitle(
    active?.kind === "server"
      ? state.serverInfo?.name || el.serverName.textContent || t("server.fallback")
      : member?.nickname || channel?.name || t("nav.clients"),
    member?.isDisconnected === true,
  );
  if (active?.kind === "server") {
    const icon = document.createElement("span");
    icon.className = "ts-workspace-server-icon";
    icon.innerHTML = nativeIcon("server");
    const image = el.serverHeadingIconImage;
    if (image && !image.hidden && image.src) {
      const preview = document.createElement("img");
      preview.alt = "";
      preview.src = image.src;
      icon.append(preview);
    }
    el.selectedChannelTitle.prepend(icon);
  }
}

function syncDetailContentModes(modeKey = "") {
  const host = $("#detail-content-modes");
  if (!host) return;
  const selected = activeDetailItem();
  const serverModes = selected?.kind === "server"
    ? detailsModeRegistry?.listedModesFor(detailContentForItem(selected)) ?? []
    : [];
  host.hidden = serverModes.length < 2;
  if (host.hidden) return;
  const labels = language === "zh_Hans"
    ? { info: "信息", ServerLog: "最近的服务器事件" }
    : { info: "Info", ServerLog: "Recent Server Events" };
  for (const button of host.querySelectorAll("[data-detail-mode]")) {
    const key = button.dataset.detailMode;
    const available = serverModes.some(mode => mode.key === key);
    const active = available && key === modeKey;
    button.hidden = !available;
    button.disabled = !available;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    button.title = labels[key] || key;
    button.setAttribute("aria-label", button.title);
  }
}

function selectDetailContentMode(modeKey) {
  const selected = activeDetailItem();
  if (selected?.kind !== "server" || !detailsModeRegistry) return false;
  const mode = detailsModeRegistry.selectMode(detailContentForItem(selected), modeKey);
  if (!mode) return false;
  renderWorkspaceItem();
  return true;
}

function restoreServerInformationWorkspaceHome() {
  const serverEntry = detailsContentCache?.entries().find(([, entry]) => entry.kind === "server");
  if (serverEntry) detailsContentCache.evict(serverEntry[0]);
  else moveServerInformationHome();
}

function resetWorkspaceItemDetails() {
  clearDetailsContentCache();
  el.itemDetails.replaceChildren();
  delete el.itemDetails.dataset.detailKind;
  updateWorkspaceHeaderEdit(null);
  syncDetailActivityState();
}

function renderServerInfoInSharedDetail() {
  const panel = $("#server-information-workspace");
  const selected = activeDetailItem();
  if (!panel || !selected) return false;
  const presentation = prepareDetailPresentation(selected);
  const { entry } = presentation;
  if (!mountServerInfoPresentation(presentation)) {
    if (entry.retained !== true) destroyDetailsEntry(entry);
    return false;
  }
  panel.hidden = false;
  activateDetailEntry(entry);
  activeDetailsPresentation = presentation;
  el.mainScreen.removeAttribute("data-server-information-open");
  syncDetailContentModes(presentation.mode.key);
  renderActiveWorkspaceTitle();
  updateWorkspaceHeaderEdit(null);
  return true;
}

function mountServerInfoPresentation(presentation) {
  const { entry } = presentation;
  const controller = workspaceActions.showServer(
    state.serverInfo,
    el.serverName.textContent,
    { sharedDetail: true },
  );
  if (!controller || !controller.body) return null;
  if (entry.host.dataset.detailSlot === "slideover") {
    const bodyRoot = controller.body.element;
    if (!bodyRoot) return null;
    if (
      presentation.mode.key !== "ServerLog" &&
      controller.controls &&
      controller.controls.parentElement !== bodyRoot
    ) {
      bodyRoot.append(controller.controls);
    }
    controller.setMode(presentation.mode.key, { updateUrl: false, focus: false });
    entry.host.replaceChildren(
      createSlideoverContentHeader(presentation),
      bodyRoot,
    );
    return controller;
  }
  const detailRoot = presentation.mode.key === "ServerLog"
    ? controller.body.eventsView
    : controller.body.element;
  if (!detailRoot) return null;
  if (
    presentation.mode.key !== "ServerLog" &&
    controller.controls &&
    controller.controls.parentElement !== controller.body.element
  ) {
    controller.body.element.append(controller.controls);
  }
  controller.setMode(presentation.mode.key, { updateUrl: false, focus: false });
  entry.host.replaceChildren(detailRoot);
  return controller;
}

function createSlideoverContentHeader(presentation) {
  const header = document.createElement("header");
  header.className = "tsv-header panel-heading ts-activity-slideover-header";
  const bar = document.createElement("div");
  bar.className = "tsv-bar tsv-content-header-bar";
  const title = document.createElement("h2");
  title.className = "ts-workspace-title-text-host";
  title.textContent = state.serverInfo?.name || el.serverName.textContent || "TeamSpeak";
  const modes = document.createElement("div");
  modes.className = "tsv-bar-item tsv-flex-fixed detail-content-modes";
  modes.setAttribute("role", "tablist");
  const labels = language === "zh_Hans"
    ? { info: "信息", ServerLog: "最近的服务器事件" }
    : { info: "Info", ServerLog: "Recent Server Events" };
  for (const [key, iconId] of [["info", "mode_info"], ["ServerLog", "mode_events"]]) {
    const button = document.createElement("button");
    button.className = "shell-button detail-content-mode";
    button.type = "button";
    button.dataset.slideoverDetailMode = key;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(key === presentation.mode.key));
    button.setAttribute("aria-label", labels[key]);
    button.title = labels[key];
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.classList.add("ui-icon");
    icon.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `/ts-icons.svg#${iconId}`);
    icon.append(use);
    button.append(icon);
    modes.append(button);
  }
  const close = document.createElement("button");
  close.className = "shell-button workspace-view-toggle ts-activity-slideover-close";
  close.type = "button";
  close.dataset.activitySlideoverClose = "";
  close.setAttribute("aria-label", t("universal.close"));
  close.title = t("universal.close");
  const closeIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  closeIcon.classList.add("ui-icon");
  closeIcon.setAttribute("aria-hidden", "true");
  const closeUse = document.createElementNS("http://www.w3.org/2000/svg", "use");
  closeUse.setAttribute("href", "/ts-icons.svg#window_close");
  closeIcon.append(closeUse);
  close.append(closeIcon);
  bar.append(title, modes, close);
  header.append(bar);
  return header;
}

function selectSlideoverContentMode(modeKey) {
  const item = activeSlideoverItem;
  if (!item || !detailsModeRegistry) return false;
  const content = detailContentForItem(item, "slideover");
  const mode = detailsModeRegistry.selectMode(content, modeKey);
  if (!mode) return false;
  const previousEntry = activeSlideoverEntry;
  activeSlideoverEntry = undefined;
  activeSlideoverPresentation = undefined;
  if (previousEntry) destroyDetailsEntry(previousEntry);
  const presentation = prepareDetailPresentation(item, "slideover");
  if (!mountServerInfoPresentation(presentation)) {
    if (presentation.entry.retained !== true) destroyDetailsEntry(presentation.entry);
    finishActivitySlideoverClose();
    return false;
  }
  activeSlideoverEntry = presentation.entry;
  activeSlideoverPresentation = presentation;
  presentation.entry.host.hidden = false;
  presentation.entry.host.setAttribute("aria-hidden", "false");
  populateActivitySlideoverContent(presentation.entry.host);
  return true;
}

function openActivitySlideover(item) {
  const root = $("#activity-slideover");
  if (!root || item?.kind !== "server" || slideoverCloseTimer) return false;
  slideoverTransitionToken++;
  const presentation = prepareDetailPresentation(item, "slideover");
  if (!mountServerInfoPresentation(presentation)) {
    if (presentation.entry.retained !== true) destroyDetailsEntry(presentation.entry);
    return false;
  }
  if (activeSlideoverEntry && activeSlideoverEntry !== presentation.entry) {
    destroyDetailsEntry(activeSlideoverEntry);
  }
  activeSlideoverEntry = presentation.entry;
  activeSlideoverPresentation = presentation;
  activeSlideoverItem = item;
  presentation.entry.host.hidden = false;
  presentation.entry.host.setAttribute("aria-hidden", "false");
  populateActivitySlideoverContent(presentation.entry.host);
  root.hidden = false;
  root.setAttribute("aria-hidden", "false");
  root.classList.remove("is-leaving");
  root.classList.add("is-entering");
  syncDetailActivityState();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (activeSlideoverEntry === presentation.entry) root.classList.remove("is-entering");
    });
  });
  return true;
}

function finishActivitySlideoverClose() {
  const root = $("#activity-slideover");
  if (!root) return;
  clearActivitySlideoverDrag({ immediateEdges: true });
  slideoverTransitionToken++;
  clearTimeout(slideoverCloseTimer);
  slideoverCloseTimer = undefined;
  const entry = activeSlideoverEntry;
  activeSlideoverEntry = undefined;
  activeSlideoverPresentation = undefined;
  activeSlideoverItem = undefined;
  root.hidden = true;
  root.setAttribute("aria-hidden", "true");
  root.replaceChildren();
  root.classList.remove("is-entering", "is-leaving");
  delete root.dataset.slideoverDragPosition;
  root.style.removeProperty("width");
  root.style.removeProperty("right");
  root.style.removeProperty("transition");
  if (entry?.retained !== true) destroyDetailsEntry(entry);
  syncDetailActivityState();
}

function closeActivitySlideover({ immediate = false } = {}) {
  const root = $("#activity-slideover");
  if (!root || root.hidden) return false;
  clearTimeout(slideoverCloseTimer);
  const token = ++slideoverTransitionToken;
  if (immediate) {
    finishActivitySlideoverClose();
    return true;
  }
  root.classList.remove("is-entering");
  root.classList.add("is-leaving");
  const finish = event => {
    if (token !== slideoverTransitionToken || event?.target !== root) return;
    root.removeEventListener("transitionend", finish);
    finishActivitySlideoverClose();
  };
  root.addEventListener("transitionend", finish);
  slideoverCloseTimer = setTimeout(() => {
    if (token === slideoverTransitionToken) finishActivitySlideoverClose();
  }, 220);
  return true;
}

function renderWorkspaceItem() {
  const selected = activeDetailItem();
  if (!selected) {
    syncDetailContentModes();
    resetWorkspaceItemDetails();
    return false;
  }
  if (selected.kind === "server") {
    return renderServerInfoInSharedDetail();
  }
  if (selected.kind === "channel") {
    syncDetailContentModes();
    const channel = state.channels.find(item => item.id === selected.id);
    if (channel) {
      const presentation = prepareDetailPresentation(selected);
      activateDetailEntry(presentation.entry);
      activeDetailsPresentation = presentation;
      const mergedChannel = {
        ...workspaceDetail?.channel,
        ...channel,
        codecEncryptionMode: state.serverInfo?.codecEncryptionMode,
        conversation: state.clients.filter(client => client.cid === channel.id && client.type === 0),
        subchannelCount: state.channels.filter(child => child.parentID === channel.id).length,
      };
      presentation.entry.view.renderChannel(mergedChannel, workspaceDetail?.permissions);
      updateWorkspaceHeaderEdit(mergedChannel, workspaceDetail?.permissions);
    } else {
      hideAllDetailEntries();
      updateWorkspaceHeaderEdit(null);
    }
    return Boolean(channel);
  }
  syncDetailContentModes();
  const member = workspaceMemberForItem(selected);
  // TS6 stores own_client_editing_state on the connection. Keep a draft when
  // viewing another item, but only expose it after the self permissions arrive.
  const self = editableSelfMember();
  if (selfDescriptionEditor) {
    const { socket, target } = selfDescriptionEditor;
    const stale = socket !== state.ws || target.id !== state.clid;
    const revoked = member?.id === target.id && (target.uid !== member.uid ||
      member.isDisconnected || (workspaceDetail?.permissions && !self));
    if (stale || revoked) selfDescriptionEditor = null;
  }
  updateWorkspaceHeaderEdit(null);
  const extra = workspaceDetail?.client?.uid === member?.uid ? workspaceDetail?.client : undefined;
  if (member) {
    const presentation = prepareDetailPresentation(selected);
    activateDetailEntry(presentation.entry);
    activeDetailsPresentation = presentation;
    renderWorkspacePanelTitle(member.nickname, member.isDisconnected === true);
    const merged = mergeClientFields(extra, member);
    merged.serverGroupDetails = (merged.serverGroups ?? []).map(id =>
      state.serverGroupDetails.get(String(id)) ?? String(id));
    merged.channelGroupDetails = merged.channelGroupId
      ? [state.channelGroupDetails.get(String(merged.channelGroupId)) ?? String(merged.channelGroupId)]
      : [];
    queueMemberGroupIcons(merged);
    merged.talking = state.talking.has(member.id);
    merged.isWhispering = state.whispering.has(member.id);
    const channel = state.channels.find(item => String(item.id) === String(member.cid));
    merged.needsTalkPower = doesClientNeedTalkPower(merged, channel);
    // Member details mirror the original panel: default groups are hidden and the
    // own client's transfer usage is compared against the server quotas.
    merged.defaultServerGroup = state.serverInfo?.defaultServerGroup;
    merged.defaultChannelGroup = state.serverInfo?.defaultChannelGroup;
    merged.serverUploadQuotaMiB = state.serverInfo?.uploadQuotaMiB;
    merged.serverDownloadQuotaMiB = state.serverInfo?.downloadQuotaMiB;
    presentation.entry.view.renderMember(merged, workspaceDetail?.permissions, self ? selfDescriptionEditor : null);
    return true;
  }
  hideAllDetailEntries();
  return false;
}

function liveDetailTarget(target) {
  if (target.kind === "channel") return state.channels.find(channel => channel.id === target.id);
  if (target.kind === "member") return state.clients.find(member =>
    member.id === Number(target.id) && member.uid === target.uid);
}

async function readMenuPermissions(target, { talkPowerOnly = false } = {}) {
  if (talkPowerOnly) {
    return workspaceRequest("itemDetails", target, { includePermissions: true, talkPowerOnly });
  }
  const ticket = ++menuDetailRequest;
  const socket = state.ws;
  const cid = state.cid;
  recentMenuDetail = null;
  const result = await workspaceRequest("itemDetails", target, { includePermissions: true });
  const item = liveDetailTarget(target);
  if (ticket === menuDetailRequest && item && socket === state.ws && cid === state.cid &&
      !result.error && result.permissions && result.detailAvailable) {
    recentMenuDetail = { item, socket, cid, result, receivedAt: performance.now() };
  }
  return result;
}

function setWorkspaceItem(target, loadDetails = false, refresh = false) {
  if (!target?.id) return;
  initialChannelSelectionPending = false;
  if (workspaceDepartedMember && !workspaceTargetKeepsDepartedMember(target)) {
    workspaceDepartedMember = null;
  }
  if (workspaceItem?.kind !== target.kind || workspaceItem.id !== target.id || workspaceItem.uid !== target.uid) {
    workspaceItem = target;
    resetWorkspaceDetailState();
  }
  if (target.kind === "server") {
    renderWorkspaceItem();
    syncWorkspaceSelectionState();
    return true;
  }
  renderWorkspaceItem();
  syncWorkspaceSelectionState();
  if (!loadDetails || (!refresh && (workspaceDetail || workspaceDetailPending))) return;
  // Only a newly opened detail view can consume the menu's snapshot. Mutations
  // and explicit refreshes always query the server again.
  menuDetailRequest++;
  const snapshot = recentMenuDetail;
  recentMenuDetail = null;
  if (!refresh && snapshot && snapshot.socket === state.ws && snapshot.cid === state.cid &&
      performance.now() - snapshot.receivedAt < 2000 && snapshot.item === liveDetailTarget(target)) {
    workspaceDetail = snapshot.result;
    renderWorkspaceItem();
    return;
  }
  workspaceDetailPending = true;
  const ticket = ++workspaceDetailRequest;
  void workspaceRequest("itemDetails", target, { includePermissions: true }).then(result => {
    if (ticket !== workspaceDetailRequest) return;
    workspaceDetailPending = false;
    if (result.error) return;
    workspaceDetail = result;
    // A fresh clientinfo response can include a changed or explicitly cleared description.
    if (result.detailAvailable && typeof result.client?.description === "string") {
      const live = liveDetailTarget(target);
      if (live?.uid === result.client.uid) live.description = result.client.description;
    }
    renderWorkspaceItem();
  });
}

const connectionBlocked = setupConnectionBlocked({
  host: el.layout,
  onVisibilityChange: (open, { reconnected = false } = {}) => {
    connectionBlockedVisible = open;
    setConnectionBlockedInert(open);
    if (!open && !reconnected) {
      showConnectionEntry();
      serverSessions.leave();
    }
  },
  onReconnect: () => retryPendingConnection({ preserveChatHistoryServerIdentity: true }),
});
const treeSelection = setupTreeSelection(el.channelTree, {
  member: id => state.clients.find(client => client.id === id && client.type === 0),
  channel: id => state.channels.find(channel => channel.id === id),
  selectionRoots: () => [el.clientList],
  selectionKeys: workspaceSelectionKeys,
  hasActiveMemberDetail: () => workspaceItem?.kind === "member",
  start() { clearChannelRowClicks(); workspaceActions.closeMenu(); },
  finish() { if (state.connected) renderChannels(); },
  drop: dropTreeItems,
  createChannelDrop: dropCreatedChannel,
});
const paintTreeSelection = treeSelection.paint;
const clickTreeSelection = treeSelection.click;
const clearTreeSelection = treeSelection.clear;
treeSelection.paint = () => {
  paintTreeSelection();
  syncWorkspaceSelectionState();
};
treeSelection.click = (event, key) => {
  const handled = clickTreeSelection(event, key);
  syncWorkspaceSelectionState();
  return handled;
};
treeSelection.clear = options => {
  clearTreeSelection(options);
  syncWorkspaceSelectionState();
};

async function dropTreeItems(destination, placement, { members, channels }) {
  const movingMembers = members.filter(member => member.cid !== destination);
  if (!movingMembers.length && !channels.length) return;
  if (movingMembers.length && !channels.length) {
    for (const member of movingMembers) {
      if (!state.connected) return;
      const result = await workspaceRequest("treeDrop", undefined, {
        destination,
        placement,
        channels: [],
        members: [{ id: member.id, uid: member.uid }],
      });
      if (result.error && state.connected) {
        showServerErrorNotification(result.error, result.code);
      }
    }
    return;
  }
  const reportItemError = progress => {
    if (progress?.error && state.connected) {
      showServerErrorNotification(progress.error, progress.code);
    }
  };
  const result = await workspaceRequest("treeDrop", undefined, {
    destination, placement, channels,
    members: movingMembers.map(({ id, uid }) => ({ id, uid })),
  }, 14000, reportItemError);
  if (result.error && state.connected) {
    const partial = result.moved ? (translationLanguage(language) === "zh" ? "已移动 " + result.moved + " 项。 " : result.moved + " moved. ") : "";
    showServerErrorNotification(partial + result.error, result.code);
  }
}

async function dropCreatedChannel(destination, placement, payload) {
  if (!state.connected) return;
  const channel = destination === "0"
    ? null
    : state.channels.find(entry => entry.id === String(destination));
  const request = createChannelDropAction(channel, placement, payload);
  if (!request) {
    showChannelSwitchStatus(translationLanguage(language) === "zh"
      ? "创建位置已经失效，请重新打开频道菜单。"
      : "The channel creation position is no longer available.", true);
    return;
  }
  const target = channel
    ? { kind: "channel", id: String(channel.id) }
    : { kind: "server", id: "0" };
  const result = await workspaceRequest("itemAction", target, request, 18000);
  if (result.error && state.connected) {
    if (!channel && placement === "bottom") {
      console.warn("[channel-create] root Bottom drop failed:", result.error);
    }
    if (channel || placement !== "bottom") {
      showChannelSwitchStatus(result.error, true);
    }
    return;
  }
}

function centeredTreeScrollTop({
  scrollTop,
  rowTop,
  rowHeight,
  containerTop,
  containerHeight,
  scrollHeight,
}) {
  const centered = scrollTop +
    rowTop -
    containerTop -
    Math.max(0, (containerHeight - rowHeight) / 2);
  return Math.min(
    Math.max(0, centered),
    Math.max(0, scrollHeight - containerHeight),
  );
}

let treeRevealScrollFrame = null;

function cancelTreeReveal() {
  state.pendingSelfFocusRevision++;
  if (treeRevealScrollFrame !== null) {
    cancelAnimationFrame(treeRevealScrollFrame);
    treeRevealScrollFrame = null;
  }
}

for (const event of ["wheel", "pointerdown", "keydown"]) {
  el.channelTree.addEventListener(event, cancelTreeReveal, { passive: true, capture: true });
}

function scrollTreeRowIntoCenter(row, duration = SELF_FOCUS_DURATION_MS) {
  const container = el.channelTree;
  const rowBounds = row.getBoundingClientRect();
  const containerBounds = container.getBoundingClientRect();
  const target = centeredTreeScrollTop({
    scrollTop: container.scrollTop,
    rowTop: rowBounds.top,
    rowHeight: rowBounds.height,
    containerTop: containerBounds.top,
    containerHeight: container.clientHeight,
    scrollHeight: container.scrollHeight,
  });
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion || duration <= 0) {
    container.scrollTop = target;
    return;
  }
  const startTop = container.scrollTop;
  const startedAt = performance.now();
  const step = now => {
    const progress = Math.max(0, Math.min(1, (now - startedAt) / duration));
    const eased = 1 - Math.pow(1 - progress, 3);
    container.scrollTop = startTop + (target - startTop) * eased;
    if (progress < 1) {
      treeRevealScrollFrame = requestAnimationFrame(step);
    } else {
      treeRevealScrollFrame = null;
    }
  };
  treeRevealScrollFrame = requestAnimationFrame(step);
}

function scheduleSelfFocusAfterTreeRender(channelId) {
  const revision = ++state.pendingSelfFocusRevision;
  requestAnimationFrame(() => {
    if (revision !== state.pendingSelfFocusRevision) return;
    const self = state.clients.find(client =>
      client.type === 0 &&
      (client.id === state.clid || client.isSelf === true)
    );
    if (!self || String(self.cid) !== String(channelId) || String(state.cid) !== String(channelId)) {
      return;
    }
    const row = el.channelTree.querySelector(`.tree-person[data-client-id="${self.id}"]`);
    revealTreeRow(row, {
      block: "center",
      duration: SELF_FOCUS_DURATION_MS,
    });
  });
}

function revealTreeRow(row, { block = "nearest", duration = 0 } = {}) {
  if (!row || !el.channelTree.contains(row)) return;
  cancelTreeReveal();
  for (let list = row.closest("ul"); list && el.channelTree.contains(list); list = list.parentElement.closest("ul")) {
    if (list.hidden) {
      list.parentElement
        .querySelector(":scope > .tree-row .tsv-item-accessory .ts-expander")
        ?.click();
    }
  }
  if (isMobileLayout()) switchMobileTab("channels-panel");
  if (block === "center") {
    scrollTreeRowIntoCenter(row, duration);
  } else {
    const bounds = el.channelTree.getBoundingClientRect();
    const target = row.getBoundingClientRect();
    const top = bounds.top + (parseFloat(getComputedStyle(el.channelTree).paddingTop) || 0);
    if (target.top < top) el.channelTree.scrollTop += target.top - top;
    else if (target.bottom > bounds.bottom) el.channelTree.scrollTop += target.bottom - bounds.bottom;
  }
  row.focus({ preventScroll: true });
}

function findMemberInTree(client) {
  if (!state.clients.some(entry => entry.id === client.id && entry.uid === client.uid && entry.type === 0)) return;
  const row = el.channelTree.querySelector(`.tree-person[data-client-id="${client.id}"]`);
  revealTreeRow(row);
}

function findChannelInTree(channel) {
  if (!state.channels.some(entry => entry.id === channel.id)) return;
  const row = Array.from(el.channelTree.querySelectorAll(".channel-item"))
    .find(entry => entry.dataset.cid === String(channel.id));
  revealTreeRow(row);
}

const whisperAnchor = $("#whisper-lists-btn");
const whisperSyncStorage = createWhisperSyncStorage();
const whisperLists = new WhisperListStore({ storage: whisperSyncStorage.storage });
const whisperSync = createWhisperSync({
  store: whisperLists,
  storage: whisperSyncStorage,
  request: (type, args) => workspaceRequest(type, undefined, args),
  onError: reason => showChannelSwitchStatus(translationLanguage(language) === "zh"
    ? reason === "conflict" ? "另一处修改了同一个密语列表，已保留同步版本。" : "密语列表暂时无法同步，已保存在当前浏览器。"
    : reason === "conflict" ? "This whisper list changed elsewhere. The synced version is shown." : "Whisper list sync is unavailable. This browser kept your changes.", true),
});
const whisperUi = createWhisperListsUi({
  store: whisperLists,
  beginWhisper,
  endWhisper: () => {
    if (!whisperHotkey) endWhisper();
  },
  resolveWhisperTargets: list => {
    return resolveWhisperWireTargets({
      list,
      serverUid: whisperServerIdentity(),
      currentChannelId: state.cid,
      channels: state.channels,
      clients: state.clients,
      selfClientId: state.clid,
    });
  },
  serverUid: () => whisperServerIdentity(),
  serverName: () => state.serverInfo?.name || el.serverName.textContent || "",
  getServers: () => whisperServerIdentity()
    ? [{
        id: whisperServerIdentity(),
        name: state.serverInfo?.name || el.serverName.textContent || "TeamSpeak",
      }]
    : [],
  readGroups: async () => (await workspaceRequest("whisperGroups")).groups,
  language: () => language,
  isFullscreen: () => Boolean(document.fullscreenElement),
  previewEnabled: () => whisperPreviewState.enabled,
  onPreview: detail => window.dispatchEvent(new CustomEvent("tsweb:whisper-preview", {
    detail,
  })),
  resolveChannel: id => {
    const channel = state.channels.find(item => item.id === String(id));
    if (!channel || !whisperServerIdentity()) return null;
    const path = resolveWhisperChannelPath(state.channels, channel.id);
    if (!path) return null;
    return {
      channelId: channel.id,
      name: channel.name,
      path,
      serverUid: whisperServerIdentity(),
    };
  },
  resolveClient: id => {
    const client = state.clients.find(item => Number(item.type) === 0 &&
      (String(item.id) === String(id) || item.uid === id));
    if (!client || !whisperServerIdentity()) return null;
    return {
      uid: client.uid,
      name: client.nickname,
      serverUid: whisperServerIdentity(),
    };
  },
  onError: message => showChannelSwitchStatus(message, true),
});
cancelActiveWhisperHold = () => whisperUi.cancelHold();
document.body.append(whisperUi.element);
whisperAnchor.addEventListener("click", () => whisperUi.toggle(whisperAnchor));

function addWhisperTarget(id, target) {
  const serverUid = whisperServerIdentity();
  if (!state.connected || !serverUid) return;
  let selection;
  if (target.kind === "member") {
    selection = { clients: [{ uid: target.id, name: target.name, serverUid }] };
  } else {
    const path = resolveWhisperChannelPath(state.channels, target.id);
    if (!path) {
      showChannelSwitchStatus(
        translationLanguage(language) === "zh"
          ? "包含斜杠的频道名称无法加入密语列表。"
          : "Channels with slashes in their path cannot be added to a whisper list.",
        true,
      );
      return;
    }
    selection = {
      channels: [{
        channelId: target.id,
        name: target.name,
        path,
        serverUid,
      }],
    };
  }
  try {
    const list = id ? whisperLists.addSelection(id, selection) : whisperLists.create(translationLanguage(language) === "zh" ? "新建密语列表" : "New Whisperlist", selection);
    whisperUi.openList(whisperAnchor, list.id);
  } catch (error) {
    showChannelSwitchStatus(error.message, true);
  }
}

let workspaceActions;
workspaceActions = setupWorkspaceActions({
  language: () => language,
  translateKey: t,
  openLocalRecording(channel) {
    return workspaceActions.openLocalRecording(channel);
  },
  connectionGraphHeight: () => connectionGraphHeightForDisplaySize(workspacePreferences.displaySize),
  fileTransfers,
  member: id => state.clients.find(client => client.id === id && client.type === 0),
  memberByIdentity: (id, uid) => state.clients.find(client =>
    client.type === 0 &&
    String(client.id) === String(id) &&
    client.uid === uid
  ),
  eventMemberByIdentity: (id, uid) =>
    resolveEventMemberIdentity(state.clients, id, uid),
  permissionTargetChannels: () => allChannelsInTreeOrder().map(channel => ({
    targetKind: "channel",
    id: channel.id,
    name: channel.name,
  })),
  permissionTargetClients: () => state.clients
    .filter(client => client.type === 0)
    .map(client => ({
      targetKind: "client",
      id: client.id,
      uid: client.uid,
      name: client.nickname,
    })),
  isCurrentChannel: cid => state.cid === cid,
  channelEmpty: cid => !state.channels.some(channel => channel.parentID === cid) && !state.clients.some(client => client.cid === cid),
  channelName: cid => state.channels.find(channel => channel.id === cid)?.name || "",
  channelPermissionHints: cid => state.channels.find(channel => channel.id === cid)?.permissionHints,
  findMember: findMemberInTree,
  findChannel: findChannelInTree,
  selectedMembers: () => treeSelection.memberIds().map(id => state.clients.find(member => member.id === id)).filter(Boolean),
  clearTreeSelection: () => treeSelection.clear(),
  treeDragEnd: () => treeSelection.endDrag(),
  moveSelected(members) { return dropTreeItems(state.cid, "inside", { members, channels: [] }); },
  join: joinChannel,
  showChannel(cid) { selectChannel(cid); switchMobileTab("clients-panel"); },
  editChannel: editWorkspaceChannel,
  ownAvatarActions(client) {
    const self = currentSelfClient();
    if (!settings || !state.connected || !self || self.id !== client.id || self.uid !== client.uid) return null;
    const identity = clientAvatarIdentityKey();
    const report = key => message => {
      if (identity !== clientAvatarIdentityKey()) return;
      showTsNotification({ message: t(key, { msg: message }), tag: "avatar", type: "error" });
    };
    return {
      hasAvatar: clientAvatarSnapshot().hasAvatar,
      choose() {
        if (identity !== clientAvatarIdentityKey()) return;
        settings.chooseServerAvatar(report("client.avatar.set.error"));
      },
      remove() {
        if (identity !== clientAvatarIdentityKey()) return;
        void settings.deleteServerAvatar(report("client.avatar.delete.error"));
      },
    };
  },
  refreshDetails(target) {
    if (workspaceItem?.kind === target.kind && workspaceItem.id === target.id) setWorkspaceItem(target, true, true);
  },
  showMember: showMemberDetails,
  currentSelfClient,
  setAway(away, message) {
    return workspaceRequest(
      "setAway",
      undefined,
      {
        away,
        ...(typeof message === "string" ? { message } : {}),
      },
      5000,
    );
  },
  readConnectionInfo(target) { return workspaceRequest("connectionInfo", target); },
  canBrowseFiles: () => runtimeConfig.channelFiles,
  updateChatHeading,
  canUploadFiles: () => runtimeConfig.channelUploads,
  skipTransferHistoryConfirmation: () => workspacePreferences.skipTransferHistoryConfirmation,
  suppressTransferHistoryConfirmation: () => setTransferHistoryConfirmationSkipped(true),
  canResumeChannelUploads: () => runtimeConfig.channelUploadResume,
  discardPausedChannelUpload(uploadId) { send({ type: "discardPausedChannelUpload", uploadId }); },
  canResumeChannelDownloads: () => runtimeConfig.channelDownloadResume,
  readChannelFiles(target, path, password) { return workspaceRequest("readChannelFiles", target, { path, password }); },
  resolveServerImage,
  createChannelFolder(target, path, password) { return workspaceRequest("createChannelFolder", target, { path, password }); },
  canMutateChannelFiles: () => runtimeConfig.channelFileMutations,
  moveChannelFile(target, path, destinationPath, password, destinationChannelId, destinationPassword) {
    return workspaceRequest("moveChannelFile", target, { path, destinationPath, password, destinationChannelId, destinationPassword });
  },
  canBatchDeleteChannelFiles: () => runtimeConfig.channelFileBatchDelete,
  deleteChannelFile(target, path, password, additionalPaths) {
    return workspaceRequest("deleteChannelFile", target, { path, password, additionalPaths });
  },
  channelFileLinkTarget: () => ({
    address: runtimeConfig.channelFileLinkAddress ||
      (runtimeConfig.serverAddressLocked ? "" : lastConnection?.address || el.addr.value.trim()),
    uid: state.serverInfo?.uid || (runtimeConfig.channelFileLinkAddress ? runtimeConfig.channelFileLinkUid : ""),
  }),
  canDownloadDirectories: canChooseDownloadDirectory,
  async chooseChannelDownloadDestination({ filename, hasDirectory, multiple }) {
    const ask = transferPreferences.transferAskLocation;
    const location = await chooseChannelDownloadLocation({
      filename,
      hasDirectory,
      multiple,
      ask,
      preferredDirectory: !ask ? downloadDirectory : undefined,
      lastDirectory: lastDownloadDirectory || downloadDirectory,
      windowObject: window,
      sameOrigin: runtimeConfig.channelFilesSameOrigin,
      secureContext: window.isSecureContext,
    });
    if (location.directory && (ask || hasDirectory)) {
      lastDownloadDirectory = location.directory;
    }
    return location;
  },
  async downloadChannelFile(target, path, password, job, destination, resumable) {
    const { signal, onProgress, setCancellable } = job;
    if (signal.aborted) return { fileError: "cancelled" };
    const result = await workspaceRequest("prepareChannelDownload", target, { path, password, ...resumable?.request() });
    const cancelRequest = () => {
      if (result.cancellable === true) send({ type: "cancelChannelDownload", requestId: result.requestId });
    };
    if (signal.aborted) {
      cancelRequest();
      return { fileError: "cancelled" };
    }
    if (!result.url) return { fileError: result.fileError || "unavailable", fileErrorCode: result.fileErrorCode };
    if (!/^\/api\/channel-file\/[\w-]{32}$/.test(result.url)) return { fileError: "unavailable" };
    const origin = new URL(bridgeWebSocketUrl());
    origin.protocol = origin.protocol === "wss:" ? "https:" : "http:";
    const url = new URL(result.url, origin);
    if (destination) {
      const saved = resumable
        ? await resumable.receive(url, result, job)
        : await saveChannelDownload(url, destination, { signal, onProgress });
      if (saved.fileError || saved.paused) cancelRequest();
      return saved;
    }
    const trigger = () => {
      const link = document.createElement("a");
      link.href = url.href;
      link.download = path.slice(path.lastIndexOf("/") + 1);
      link.rel = "noreferrer";
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
    };
    if (result.tracking !== true) {
      trigger();
      return { untracked: true };
    }
    setCancellable(result.cancellable === true);
    return new Promise(resolve => {
      const finish = value => {
        clearTimeout(timeout);
        channelDownloads.delete(result.requestId);
        signal.removeEventListener("abort", cancel);
        resolve(value);
      };
      const cancel = () => {
        cancelRequest();
        finish({ fileError: "cancelled" });
      };
      const timeout = setTimeout(() => finish({ fileError: "unavailable" }), 25_000);
      channelDownloads.set(result.requestId, event => {
        clearTimeout(timeout);
        onProgress(event.loaded, event.size);
        if (event.status === "done") finish({ ok: true });
        if (event.status === "error") finish({ fileError: event.fileError || "unavailable" });
        if (event.status === "cancelled") finish({ fileError: "cancelled" });
      });
      signal.addEventListener("abort", cancel, { once: true });
      if (signal.aborted) cancel();
      else trigger();
    });
  },
  async uploadChannelFile(target, path, password, file, job = {}, resumable) {
    const { signal } = job;
    if (signal?.aborted) return { fileError: "cancelled" };
    const options = resumable?.request();
    const ticket = await workspaceRequest("prepareChannelUpload", target, { path, password, size: file.size, ...options });
    if (signal?.aborted) return { fileError: "cancelled" };
    if (!ticket.url) return { fileError: ticket.fileError || "unavailable" };
    if (!/^\/api\/channel-upload\/[\w-]{32}$/.test(ticket.url)) return { fileError: "unavailable" };
    if (options?.uploadId && ticket.uploadId !== options.uploadId) return { fileError: "invalid" };
    if (ticket.uploadId) resumable?.remember(ticket.uploadId);
    return sendChannelUpload({
      ticket, file, path, job, transfers: channelUploads,
      sendPause: requestId => send({ type: "pauseChannelUpload", requestId }),
    });
  },
  readClientPermissions(target, scope, channelId) { return workspaceRequest("clientPermissions", target, { scope, channelId }); },
  writeClientPermission(target, scope, edit, channelId) { return workspaceRequest("clientPermissionEdit", target, { scope, edit, channelId }); },
  readChannelPermissions(target, channelId, force = false) {
    return workspaceRequest("channelPermissions", target, { channelId: String(channelId), force });
  },
  writeChannelPermission(target, channelId, edit) {
    return workspaceRequest("channelPermissionEdit", target, { channelId: String(channelId), edit });
  },
  createChannel(channel, options = {}) {
    const target = options.mode === "root"
      ? { kind: "server", id: "0" }
      : { kind: "channel", id: String(channel.id) };
    return workspaceRequest("itemAction", target, createChannelItemAction(channel, options), 18000);
  },
  canOpenServerPermissions: () => runtimeConfig.serverPermissions,
  onPermissionGroupsChanged(listener) {
    if (typeof listener !== "function") return () => {};
    permissionGroupChangeListeners.add(listener);
    return () => permissionGroupChangeListeners.delete(listener);
  },
  watchPermissionGroups(active) {
    if (!runtimeConfig.serverPermissions) return false;
    if (active) {
      permissionGroupWatchSubscribers += 1;
      return permissionGroupWatchSubscribers === 1
        ? send({ type: "watchPermissionGroups", active: true })
        : true;
    }
    if (permissionGroupWatchSubscribers === 0) return true;
    permissionGroupWatchSubscribers -= 1;
    return permissionGroupWatchSubscribers === 0
      ? send({ type: "watchPermissionGroups", active: false })
      : true;
  },
  readServerPermissionGroups: requestServerPermissionGroups,
  async readServerPermissionGroupOverview() {
    if (!runtimeConfig.serverPermissions) {
      return { error: "Server permissions are unavailable." };
    }
    const [serverResult, channelResult] = await Promise.allSettled([
      requestServerPermissionGroups("serverGroup"),
      requestServerPermissionGroups("channelGroup"),
    ]);
    const fallbackError = error => ({
      error: error instanceof Error && error.message
        ? error.message
        : "Server groups are unavailable.",
    });
    const server = serverResult.status === "fulfilled"
      ? serverResult.value
      : fallbackError(serverResult.reason);
    const channel = channelResult.status === "fulfilled"
      ? channelResult.value
      : fallbackError(channelResult.reason);
    return {
      server,
      channel,
      ...(server.error || channel.error ? { error: server.error || channel.error } : {}),
    };
  },
  createServerPermissionGroup(scope, name) {
    return runtimeConfig.serverPermissions
      ? workspaceRequest("serverPermissionGroupAction", undefined, { scope, action: "create", name })
      : Promise.resolve({ error: "Server permissions are unavailable." });
  },
  renameServerPermissionGroup(scope, groupId, name) {
    return runtimeConfig.serverPermissions
      ? workspaceRequest("serverPermissionGroupAction", undefined, { scope, action: "rename", groupId: String(groupId), name })
      : Promise.resolve({ error: "Server permissions are unavailable." });
  },
  deleteServerPermissionGroup(scope, groupId) {
    return runtimeConfig.serverPermissions
      ? workspaceRequest("serverPermissionGroupAction", undefined, { scope, action: "delete", groupId: String(groupId) })
      : Promise.resolve({ error: "Server permissions are unavailable." });
  },
  setServerPermissionDefaultGroup(scope, groupId, field) {
    if (!runtimeConfig.serverPermissions) return Promise.resolve({ error: "Server permissions are unavailable." });
    const resolvedField = scope === "serverGroup" ? "server" : field;
    return workspaceRequest("serverPermissionGroupAction", undefined, {
      scope,
      action: "setDefault",
      groupId: String(groupId),
      field: resolvedField,
    });
  },
  readServerPermissionGroupMembers(scope, groupId) {
    return runtimeConfig.serverPermissions
      ? workspaceRequest("serverPermissionMembers", undefined, { scope, groupId: String(groupId) })
        .then(result => ({
          ...result,
          capabilities: permissionGroupCapabilities(result?.capabilities, scope),
        }))
      : Promise.resolve({ members: [], error: "Server permissions are unavailable." });
  },
  removeServerPermissionGroupMember(scope, groupId, databaseId) {
    return runtimeConfig.serverPermissions
      ? workspaceRequest("serverPermissionGroupAction", undefined, {
        scope,
        action: "removeMember",
        groupId: String(groupId),
        databaseId: String(databaseId),
      })
      : Promise.resolve({ error: "Server permissions are unavailable." });
  },
  readServerPermissions(scope, groupId) {
    return runtimeConfig.serverPermissions
      ? workspaceRequest("serverPermissions", undefined, { scope, groupId })
      : Promise.resolve({ error: "Server permissions are unavailable." });
  },
  writeServerPermission(scope, groupId, edit) {
    return runtimeConfig.serverPermissions
      ? workspaceRequest("serverPermissionEdit", undefined, { scope, groupId, edit })
      : Promise.resolve({ error: "Server permissions are unavailable." });
  },
  readServerIcons() {
    return runtimeConfig.serverIcons ? workspaceRequest("serverIcons") : Promise.resolve(null);
  },
  prepareServerIcon(iconId) {
    return requestServerIcon(iconId);
  },
  prepareServerIconUpload(iconId, size) {
    return runtimeConfig.serverIcons
      ? workspaceRequest("prepareServerIconUpload", undefined, { iconId, size })
      : Promise.resolve(null);
  },
  canOpenServerIcons: () => runtimeConfig.serverIcons,
  canOpenServerSnapshot: () => runtimeConfig.serverSnapshots,
  loadServerSnapshot: () => runtimeConfig.serverSnapshots
    ? workspaceRequest("serverSnapshot/capabilities", undefined, {}, 10000)
      .then(result => result.error ? result : result.value)
    : Promise.resolve({ error: "Server snapshots are unavailable." }),
  async createServerSnapshot(options, onProgress) {
    if (!runtimeConfig.serverSnapshots) {
      return { error: "Server snapshots are unavailable." };
    }
    const operationId = nextServerSnapshotOperationId();
    serverSnapshotOperationId = operationId;
    try {
      const result = await workspaceRequest(
        "serverSnapshot/create",
        undefined,
        { operationId, options },
        0,
        onProgress,
      );
      return result.error ? result : {
        ...result.value,
        operationId: result.value?.operationId ?? operationId,
        success: !result.value?.errors?.length,
      };
    } finally {
      if (serverSnapshotOperationId === operationId) serverSnapshotOperationId = "";
    }
  },
  async deployServerSnapshot(documentValue, options = {}, onProgress) {
    if (!runtimeConfig.serverSnapshots) {
      return { error: "Server snapshots are unavailable." };
    }
    const operationId = nextServerSnapshotOperationId();
    serverSnapshotOperationId = operationId;
    try {
      const result = await workspaceRequest("serverSnapshot/apply", undefined, {
        operationId,
        document: documentValue,
        variables: options.variables,
        conflictResolution: options.conflictResolution,
        selection: options.selection,
        includeReferencedIcons: options.includeReferencedIcons,
        assignServerGroupMembers: options.assignServerGroupMembers,
      }, 0, onProgress);
      return result.error ? result : result.value;
    } finally {
      if (serverSnapshotOperationId === operationId) serverSnapshotOperationId = "";
    }
  },
  cancelServerSnapshot() {
    if (!runtimeConfig.serverSnapshots) {
      return Promise.resolve({ error: "Server snapshots are unavailable." });
    }
    if (!serverSnapshotOperationId) {
      return Promise.resolve({ error: "No server snapshot operation is active." });
    }
    return workspaceRequest("serverSnapshot/cancel", undefined, {
      operationId: serverSnapshotOperationId,
    }, 0).then(result => result.error ? result : result.value);
  },
  async revertServerSnapshot(operationId, onProgress) {
    if (!runtimeConfig.serverSnapshots) {
      return Promise.resolve({ error: "Server snapshots are unavailable." });
    }
    serverSnapshotOperationId = operationId;
    try {
      const result = await workspaceRequest(
        "serverSnapshot/revert",
        undefined,
        { operationId },
        0,
        onProgress,
      );
      return result.error ? result : result.value;
    } finally {
      if (serverSnapshotOperationId === operationId) serverSnapshotOperationId = "";
    }
  },
  canOpenServerBans: () => runtimeConfig.serverBans,
  canOpenServerClientList: () => runtimeConfig.serverClientList,
  canOpenServerWelcome: () => runtimeConfig.serverWelcome,
  canOpenServerSettings: () => runtimeConfig.serverSettings,
  notify(message, tag, options = {}) {
    showTsNotification({
      message,
      tag,
      level: options?.level,
    });
  },
  notifyError(message, tag, serverName) {
    if (tag === "recording" && !workspaceActive()) {
      serverSessions.notifyError(serverName ? serverName + " · " + message : message);
      return;
    }
    showTsNotification({ message, tag, level: "error" });
  },
  disconnectServer() {
    settings?.close({ restoreFocus: false });
    el.disconnectBtn.click();
  },
  currentClientId: () => state.clid,
  currentClientUid: () => state.uid,
  serverEvents: () => state.serverEvents,
  serverEventsClient(target) {
    return resolveEventMemberIdentity(
      state.clients,
      target?.id ?? target?.targetId,
      target?.uid,
    );
  },
  serverEventChannel(target) {
    return serverEventChannel(target?.targetId);
  },
  serverEventServerGroup(target) {
    const value = String(target?.targetId ?? "");
    return value ? {
      id: value,
      name: state.serverGroupNames.get(value) || target?.text || `#${value}`,
    } : null;
  },
  openEventMemberMenu(event, _record, target) {
    const client = resolveEventMemberIdentity(
      state.clients,
      target?.id ?? target?.targetId,
      target?.uid,
    );
    return client
      ? workspaceActions.eventMember(event, client) === true
      : false;
  },
  openEventChannelMenu(event, record, target) {
    const channel = serverEventChannel(target?.id) ??
      target?.snapshot ??
      [record?.oldChannel, record?.channel].find(entry => entry?.id === String(target?.id));
    if (!channel || String(channel.id) !== String(target?.id)) return false;
    workspaceActions.channel(event, {
      ...channel,
      isRemoved: !serverEventChannel(target?.id),
    }, { findInTree: true });
    return true;
  },
  openEventServerGroupMenu(event, record, target) {
    const victim = state.clients.find(entry => entry.id === Number(target?.clientId) &&
      entry.uid === target?.clientUid && entry.type === 0) ??
      (() => {
        const clientSnapshot = [record?.victim, record?.invoker].find(entry =>
          entry?.type === "CLIENT" && entry.id === Number(target?.clientId) &&
          (!target?.clientUid || entry.uid === target?.clientUid));
        return clientSnapshot ? {
          ...clientSnapshot,
          type: 0,
          isSelf: clientSnapshot.id === state.clid,
        } : null;
      })();
    if (!victim || !target?.targetId) return false;
    if (state.clients.some(entry => entry.id === victim.id && entry.uid === victim.uid && entry.type === 0)) {
      void workspaceActions.eventServerGroup(event, victim, target.targetId, record);
    } else {
      workspaceActions.eventServerGroupSnapshot(event, victim, target.targetId, record);
    }
    return true;
  },
  use24HourTime: () => workspacePreferences.chatUse24Hour,
  serverAddressLabel: () => lastConnection?.address || el.addr.value.trim(),
  channelInviteUrl(channel) {
    return buildChannelInviteUrl(location.href, {
      channelId: channel?.id,
      channelName: channel?.name,
      serverAddress: runtimeConfig.serverAddressLocked
        ? ""
        : lastConnection?.address || el.addr.value.trim(),
    });
  },
  readServerWelcomeCapability: () => workspaceRequest("serverWelcome", undefined, { action: "capabilities" }),
  readCurrentServerWelcome: () => workspaceRequest("serverWelcome", undefined, { action: "read" }),
  saveServerWelcome: (value, expected) => workspaceRequest("serverWelcome", undefined, { action: "save", value, expected }, 18000),
  readServerSettings: () => workspaceRequest("serverSettings", undefined, { action: "read" }, 20000),
  async saveServerSettings(changes, expected, passwordChange) {
    const address = el.addr.value.trim();
    const result = await workspaceRequest("serverSettings", undefined, { action: "save", changes, expected, passwordChange }, 30000);
    if (passwordChange && result.fields && !result.error && el.addr.value.trim() === address && lastConnection?.address === address) {
      el.password.value = "";
      saveLastConnection({ serverPassword: "" });
    }
    return result;
  },
  notifyServerError: (message, code, extraMessage, failedProperties) =>
    showServerErrorNotification(message, code, extraMessage, failedProperties),
  announceWelcomeSaved() {
    const notice = document.createElement("li");
    notice.textContent = "Server properties updated successfully.";
    appendSessionEvent(notice);
  },
  canOpenTemporaryPasswords: () => runtimeConfig.serverTempPasswords,
  canOpenPrivilegeKeys: () => runtimeConfig.privilegeKeys,
  serverMenuCapabilities: () => workspaceRequest("serverMenuCapabilities", undefined, {}),
  serverBans: operation => workspaceRequest("serverBans", undefined, { operation }, 25000),
  serverClientList: operation => workspaceRequest("serverClientList", undefined, { operation }, 22000),
  deleteServerClient: operation => workspaceRequest("serverClientList", undefined, { operation }, 22000),
  temporaryPasswords: operation => workspaceRequest("serverTempPasswords", undefined, { operation }, 22000),
  privilegeKeys: operation => workspaceRequest("privilegeKeys", undefined, { operation }, 22000),
  usePrivilegeKey: key => workspaceRequest("privilegeKey", undefined, { key }, 10000),
  privilegeKeyChannels: allChannelsInTreeOrder,
  temporaryPasswordChannels: allChannelsInTreeOrder,
  skipTemporaryPasswordConfirmation: () => workspacePreferences.skipTemporaryPasswordConfirmation,
  setTemporaryPasswordConfirmationSkipped: skipped => setConfirmationSkipped("skipTemporaryPasswordConfirmation", skipped),
  skipBanDeleteConfirmation: () => workspacePreferences.skipBanDeleteConfirmation,
  setBanDeleteConfirmationSkipped: skipped => setConfirmationSkipped("skipBanDeleteConfirmation", skipped),
  skipPrivilegeKeyDeleteConfirmation: () => workspacePreferences.skipPrivilegeKeyDeleteConfirmation,
  setPrivilegeKeyDeleteConfirmationSkipped: skipped => setConfirmationSkipped("skipPrivilegeKeyDeleteConfirmation", skipped),
  serverIconManagement(groups = false) {
    return workspaceRequest("serverIconManagement", undefined, groups ? { groups: true } : {});
  },
  assignServerIcon(target, iconId) { return workspaceRequest("assignServerIcon", target, { iconId }); },
  deleteServerIcon(iconId) { return workspaceRequest("deleteServerIcon", undefined, { iconId }); },
  serverIconId: () => Number(state.serverInfo?.iconId) >>> 0,
  serverIconTargets(kind) {
    if (kind === "channel") {
      return allChannelsInTreeOrder().map(channel => ({
        target: { kind, id: channel.id }, name: channel.name, iconId: Number(channel.iconId) >>> 0,
      }));
    }
    return state.clients.filter(member => member.type === 0)
      .map(member => ({
        target: { kind: "member", id: member.id, uid: member.uid }, name: member.nickname,
        iconId: Number(member.iconId) >>> 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
  readPermissions: readMenuPermissions,
  applyAction(target, action, value, duration) { return workspaceRequest("itemAction", target, { action, value, duration }); },
  refreshWorkspace() { refreshDirectory(); },
  canWhisper: () => Boolean(whisperServerIdentity()),
  whisperLists: () => whisperLists.getLists(),
  addWhisperTarget,
  recordingContext() {
    return {
      connected: state.connected,
      serverName: state.serverInfo?.name || el.serverName.textContent,
      currentChannelId: state.cid,
      selfId: state.clid,
      selfUid: state.uid,
      clients: state.clients
        .filter(client => client.type === 0)
        .map(client => ({
          id: client.id,
          uid: client.uid,
          nickname: client.nickname,
          cid: client.cid,
          isSelf: client.id === state.clid || client.isSelf === true,
          avatarUrl: client.avatarUrl || client.avatar_url || "",
          imageClasses: client.imageClasses || "",
        })),
    };
  },
  recordingStatusChanged: syncLocalRecordingStatus,
  recordingAudio: () => audio,
  recordingSampleRate: () => audio.ctx?.sampleRate || 48000,
  async chooseRecordingDirectory() {
    if (typeof window.showDirectoryPicker !== "function") {
      const error = new Error("The File System Access API is unavailable.");
      error.name = "NotSupportedError";
      throw error;
    }
    return window.showDirectoryPicker({
      id: "teamspeak-local-recording",
      mode: "readwrite",
      startIn: "documents",
    });
  },
  readRecordingDirectory,
  writeRecordingDirectory,
  playRecordingCue(subtype) {
    const key = notificationSubtypeForRecordingCue(subtype);
    if (key !== undefined) {
      playNotification(NOTIFICATION_EVENT_TYPES.localRecording, key);
    }
  },
  memberAudio: clientAudioPreferences,
  setMemberAudio(client, changes) {
    return commitMemberAudio(client, changes);
  },
  setMemberAudioLive,
  commitMemberAudio,
  isMuted: client => clientAudioPreferences(client).muted,
  async toggleMute(client) {
    if (!currentMember(client)) return false;
    await Promise.resolve();
    const preference = clientAudioPreferences(client);
    return commitMemberAudio(client, { muted: !preference.muted }) !== undefined;
  },
  openPrivateChat(client) {
    if (!currentMember(client)) return false;
    syncChatSessionContext();
    const key = `private:${client.uid || `clid:${client.id}`}`;
    chatSessions.ensureSession(key, {
      title: client.nickname,
      peerUid: client.uid,
      peerClid: client.id,
    });
    switchChatSession(key, { focusInput: true });
    switchMobileTab("chat-panel");
    return true;
  },
  tell: (client, message) => sendToMember(client, "chat", message),
  poke: (client, message) => sendToMember(client, "poke", message),
});
setMytsTokenRemoteVerifier(async input => {
  const response = await fetch("/api/myts/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token: input?.token ?? "",
      tag: input?.tag ?? "",
      myTeamSpeakId: input?.myTeamSpeakId ?? "",
    }),
  });
  if (!response.ok) {
    return { verified: null, error: `HTTP ${response.status}` };
  }
  return response.json();
});
globalThis.tswebVerifyMytsToken = (tokenOrInput, options = {}) =>
  verifyMytsToken(
    typeof tokenOrInput === "string" ? tokenOrInput : tokenOrInput?.token,
    typeof tokenOrInput === "string" ? options : tokenOrInput,
  );
function observeChannelFooter() {
  const create = $("#create-channel-button");
  const label = create.querySelector("span");
  const footer = create.closest(".channel-footer");
  const actions = footer.querySelector(".channel-footer-views");
  const stream = $("#start-stream-button");
  const observer = new ResizeObserver(() => {
    if (!footer.clientWidth || create.hidden) return;
    const style = getComputedStyle(footer);
    const available = footer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    // Keep the full label measurable even while only the icon is visible.
    const fullWidth = Math.max(104, 22 + 20 + parseFloat(getComputedStyle(create).columnGap) + label.offsetWidth);
    create.classList.toggle("is-compact", fullWidth + stream.offsetWidth + actions.offsetWidth > available);
  });
  for (const element of [footer, label, stream, actions]) observer.observe(element);
}
observeChannelFooter();
el.recordingStatusButton?.addEventListener("click", () => {
  workspaceActions.openRecordingMenu(el.recordingStatusButton);
});
el.recordingStatusButton?.addEventListener("contextmenu", event => {
  event.preventDefault();
  event.stopPropagation();
  workspaceActions.openRecordingMenu(el.recordingStatusButton);
});
connectionStatus = setupConnectionStatus({
  button: document.getElementById("connection-status-button"),
  menu: document.getElementById("connection-status-menu"),
  content: document.getElementById("connection-status-content"),
  async readSample() {
    const result = await workspaceRequest("serverConnectionInfo");
    if (!result.info) throw new Error(result.error || "Connection information unavailable");
    return withFileTransferRates(result.info, fileTransfers.snapshot("app"));
  },
  onSample(report) {
    const speechLoss = Number(report?.stats?.packetLossOutSpeech);
    voicePacketLossPercent = Number.isFinite(speechLoss) && speechLoss >= 0
      ? speechLoss * 100
      : null;
    syncVoiceResilience();
  },
  language: () => language,
  isConnected: () => state.connected,
  showIdleTimeAsHistory: () => localStorage.getItem("tsweb_show_idle_time_history") !== "false",
  graphHeight: () => connectionGraphHeightForDisplaySize(workspacePreferences.displaySize),
});
function selectDefaultDetailItem() {
  initialChannelSelectionPending = false;
  const target = defaultDetailItem();
  if (!target) {
    workspaceItem = null;
    resetWorkspaceDetailState({ clearDepartedMember: true });
    renderWorkspaceItem();
    return false;
  }
  if (workspaceItem?.kind !== "server" ||
      workspaceItem.id !== target.id ||
      workspaceItem.uid !== target.uid) {
    workspaceItem = target;
    resetWorkspaceDetailState({ clearDepartedMember: true });
  }
  return renderWorkspaceItem();
}

function openLegacyServerInformationWorkspace() {
  closeActivitySlideover({ immediate: true });
  workspaceActions.closeServerInformation(false);
  const panel = $("#server-information-workspace");
  const home = $("#server-information-workspace-home");
  if (panel && home && panel.previousElementSibling !== home) home.after(panel);
  el.itemDetails.replaceChildren();
  delete el.itemDetails.dataset.detailKind;
  workspaceActions.showServer(state.serverInfo, el.serverName.textContent);
}

function showServerInfo() {
  const target = defaultDetailItem();
  const slideoverRoot = $("#activity-slideover");
  if (
    !isMobileLayout() &&
    state.connected &&
    target &&
    workspaceItem &&
    workspaceItem.kind !== "server" &&
    el.mainScreen.dataset.detailsOpen !== "false" &&
    (slideoverRoot?.hidden === false || openActivitySlideover(target))
  ) {
    send({ type: "serverInfo", refresh: true });
    return;
  }
  closeActivitySlideover({ immediate: true });
  showDesktopDetail("clients-panel");
  if (!selectDefaultDetailItem()) openLegacyServerInformationWorkspace();
  send({ type: "serverInfo", refresh: true });
}

function showServerEvents() {
  if (!state.connected) return false;
  closeActivitySlideover({ immediate: true });
  showDesktopDetail("clients-panel");
  if (!selectDefaultDetailItem()) {
    openLegacyServerInformationWorkspace();
    return false;
  }
  const opened = selectDetailContentMode("ServerLog");
  send({ type: "serverInfo", refresh: true });
  return opened;
}

$("#show-server-info").addEventListener("click", showServerInfo);
voiceMenus = setupVoiceMenus({
  state,
  actions: workspaceActions,
  target: talkPowerTarget,
  avatar: clientAvatarUrlFor,
  icon: nativeIcon,
  language: () => language,
  use24Hour: () => workspacePreferences.chatUse24Hour !== false,
  t,
});
recentServerEvents = setupRecentServerEvents({
  button: el.footerEventsButton,
  layout: el.layout,
  records: () => state.serverEvents,
  openFullLog: showServerEvents,
  language: () => language,
  use24Hour: () => workspacePreferences.chatUse24Hour !== false,
  t,
});
$("#activity-slideover").addEventListener("click", event => {
  const mode = event.target.closest?.("[data-slideover-detail-mode]");
  if (mode && !mode.disabled) {
    selectSlideoverContentMode(mode.dataset.slideoverDetailMode);
    event.stopPropagation();
    return;
  }
  if (event.target.closest?.("[data-activity-slideover-close]")) {
    closeActivitySlideover();
    event.stopPropagation();
    return;
  }
  event.stopPropagation();
});
window.addEventListener("resize", () => {
  const root = $("#activity-slideover");
  if (!root || root.hidden) return;
  applyActivitySlideoverGeometry(slideoverGeometryForCurrentWindow(0, false));
});
el.mainScreen.addEventListener("click", event => {
  const root = $("#activity-slideover");
  if (
    root?.hidden !== false ||
    root.contains(event.target) ||
    event.target.closest?.("#show-server-info")
  ) {
    return;
  }
  closeActivitySlideover();
});
document.addEventListener("keydown", event => {
  const root = $("#activity-slideover");
  if (
    event.key !== "Escape" ||
    event.defaultPrevented ||
    root?.hidden !== false ||
    event.target.closest?.("dialog, .ts-context-menu, .tsv-modal-overlay")
  ) {
    return;
  }
  event.preventDefault();
  closeActivitySlideover();
});
$("#detail-content-modes")?.addEventListener("click", event => {
  const button = event.target.closest("[data-detail-mode]");
  if (!button || button.disabled) return;
  selectDetailContentMode(button.dataset.detailMode);
});
el.serverName.closest(".server-heading").addEventListener("contextmenu", event => {
  workspaceActions.serverMenu(
    event,
    el.serverName.textContent,
    state.connected ? showServerInfo : null,
    state.connected && !isMobileLayout() && el.mainScreen.dataset.detailsOpen === "true"
      ? hideWorkspaceDetails : null,
  );
});
el.serverName.closest(".server-heading").addEventListener("click", event => {
  if (state.connected && !event.target.closest("button")) showServerInfo();
});

function directoryRequest(address, bookmark, restoring = false, foreground = true) {
  const value = String(address || "").trim();
  if (!value) return null;
  const key = serverConnectionAddressKey(value);
  if (runtimeConfig.serverAddressLocked && key !== serverConnectionAddressKey(el.addr.value)) {
    if (!restoring) {
      const message = translationLanguage(language) === "zh"
        ? "此网页仅允许连接指定的服务器。"
        : "This web client can only connect to its configured server.";
      showTsNotification({ message, level: "error", tag: "server-locked" });
    }
    return null;
  }
  const savedBookmark = bookmark?.type === "server" && bookmark.id ? bookmark : null;
  const record = savedBookmark?.identityId
    ? identityStore.identities.find(item => item.uuid === savedBookmark.identityId)
    : savedBookmark && identityStore.identities.find(item => item.isDefault);
  if (savedBookmark?.identityId && !record) {
    const message = translationLanguage(language) === "zh"
      ? "书签中的身份已不可用，请编辑书签并重新选择身份。"
      : "The bookmarked identity is unavailable. Edit the bookmark to select an identity.";
    if (restoring) {
      el.connectError.textContent = message;
      el.connectError.classList.remove("hidden", "connecting");
    } else {
      showTsNotification({ message, level: "error", tag: "bookmark-identity" });
    }
    return null;
  }
  const saved = lastConnection && serverConnectionAddressKey(lastConnection.address) === key
    ? lastConnection : null;
  return {
    key, address: value, restoring, foreground,
    nickname: bookmark?.nickname || record?.nickname || saved?.nickname || state.nickname || el.nickname.value.trim(),
    channel: savedBookmark ? savedBookmark.defaultChannel || "" : saved?.defaultChannel || "",
    identity: record?.identity || state.identity,
    identityId: record?.uuid || activeIdentity(identityStore)?.uuid,
    explicitIdentity: Boolean(savedBookmark?.identityId),
    bookmarkId: savedBookmark?.id,
    muted: restoring && savedBookmark?.connectMuted,
  };
}

function connectDirectoryRequest(request) {
  el.addr.value = request.address;
  el.nickname.value = request.nickname;
  el.channel.value = request.channel;
  el.password.value = "";
  el.channelpw.value = "";
  if (!el.nickname.value.trim()) {
    showConnectionEntry();
    return;
  }
  stopReconnect();
  if (request.muted) setMicMode("muted", false);
  setOutputMuted(serverSessions.defaultOutputMuted);
  startConnecting();
  connect(request.address, el.nickname.value.trim(), request.serverPassword || "", el.channel.value.trim(),
    request.channelPassword || "", { identity: request.identity, bookmarkId: request.bookmarkId });
}

function openDirectoryServer(address, bookmark, link) {
  const request = directoryRequest(address, bookmark);
  if (!request) return false;
  const intent = ++connectionIntent;
  el.layout.dispatchEvent(new Event("tsweb-close-resource"));
  settings?.close({ restoreFocus: false });
  chatSearch?.closeWorkspace();
  function open(credentials = {}) {
    if (intent !== connectionIntent) return;
    if (link) {
      request.nickname = link.nickname || request.nickname;
      request.serverPassword = link.serverPassword || "";
      if (link.channelId || link.channel) {
        request.invite = {
          channelId: link.channelId,
          channel: link.channel,
          password: link.channelPassword || "",
        };
      }
      // A CID is resolved after the channel tree arrives. Never pass its password to the default channel.
      if (link.channelId) {
        request.channel = "";
        request.channelPassword = "";
      } else {
        request.channel = link.channel || (request.bookmarkId ? request.channel : "");
        request.channelPassword = link.channelPassword || (!link.channel && credentials.channelPassword) || "";
      }
    } else {
      Object.assign(request, credentials);
    }
    serverSessions.open({ ...request, foreground: workspaceActive() });
  }
  if (request.bookmarkId) {
    void serverSessions.bookmarkCredentials.readBookmarkCredentials(bookmark).then(open);
  } else {
    open();
  }
  return true;
}

async function restoreBookmarkedServer() {
  if (hostedSession || window !== window.top || activeChannelInvite || connectionIntent ||
      el.connectScreen.dataset.entryStage !== "guest") return;
  const saved = readOpenBookmarks(readBookmarkTree());
  const requests = await Promise.all(saved.map(async ({ bookmark, active }) => {
    const request = directoryRequest(bookmark.address, bookmark, true, active);
    return request && { ...request, ...await serverSessions.bookmarkCredentials.readBookmarkCredentials(bookmark) };
  }));
  if (connectionIntent) return;
  for (const request of requests) {
    if (request) serverSessions.open(request);
  }
}

function setCaptureTarget(owned) {
  if (captureOwned === owned) return;
  if (!owned) {
    setAudioPreviewActive(false);
    endVoiceTransmission();
  }
  captureOwned = owned;
  micEncodingRevision++;
  audioDeviceReconcileGeneration++;
  audio.setCaptureRoutingAllowed(owned);
  if (!owned) {
    cancelMicPress();
    endWhisper();
  }
  refreshAudioReadiness();
  if (owned && state.connected && audioInitPromise) {
    const current = audio;
    void current.initCapture({ timeoutMs: AUDIO_INPUT_INIT_TIMEOUT_MS }).then(() => {
      if (current === audio && captureOwned && state.connected) refreshAudioReadiness();
    });
  }
}

function focusServerWorkspace(active) {
  if (!active) {
    voiceMenus?.close();
    recentServerEvents?.close();
    connectionStatus?.close();
  }
  if (!hostedSession) {
    document.body.classList.toggle("server-background", !active);
    document.getElementById("app").inert = !active;
  }
  chatSessions.setWindowFocused(active && document.hasFocus());
  if (!active) {
    serverSessions.routeHotkey({ actionId: "ptt", phase: "up" });
    serverSessions.routeHotkey({ actionId: "pushMute", phase: "up" });
    return;
  }
  if (state.connected) {
    saveLastConnection({ address: el.addr.value, nickname: state.nickname, serverName: el.serverName.textContent });
  }
  fitColumnWidths();
  renderChatTabs();
  void audio.ensureOutputRunning();
}

function currentServerBookmark() {
  if (!state.connected) return null;
  return {
    bookmarkId: serverSessions.bookmarkId,
    name: el.serverName.textContent,
    address: el.addr.value.trim(),
    nickname: state.nickname,
    identityId: connectionIdentityRecord()?.uuid,
    serverUid: state.serverInfo?.uid,
  };
}

function serverRowMenu({ bookmarkId, activate, enableCapture, saveBookmark }) {
  const address = el.addr.value.trim();
  const identityId = connectionIdentityRecord()?.uuid;
  const name = el.serverName.textContent;
  const bookmarks = directory.serverBookmarks;
  const related = bookmarks.findServer({ bookmarkId, address, identityId });
  const socket = state.ws;
  const onTarget = action => () => {
    if (socket !== state.ws || !state.connected) return;
    activate();
    action();
  };
  const actions = [];
  if (!captureOwned) actions.push(["enableMicrophone", enableCapture]);
  actions.push(
    [currentSelfClient()?.away ? "changeAvailable" : "changeAway", () => toggleAwayToolbar()],
    [micMode === "muted" ? "unmuteMicrophone" : "muteMicrophone", () => {
      setMicMode(micMode === "muted" ? lastAudibleMicMode : "muted", false);
    }],
    [outputMuted ? "unmuteSpeakers" : "muteSpeakers", () => setOutputMuted(!outputMuted)],
    ["showDetails", onTarget(showServerInfo)],
  );
  if (related) {
    actions.push(["editBookmark", onTarget(() => bookmarks.editServer(related.id))]);
  } else {
    actions.push(["addBookmark", () => {
      if (socket !== state.ws || !state.connected) return;
      const saved = bookmarks.addSessionBookmark(currentServerBookmark());
      if (!saved) return;
      saveBookmark(saved.id);
    }]);
  }
  return {
    actions,
    async management() {
      const items = await workspaceActions.serverManagementItems(name);
      return items.map(([key, action]) => [key, onTarget(action)]);
    },
  };
}

serverSessions = attachServerDocument({
  connect: connectDirectoryRequest,
  joinInvite({ channelId, channel, password }) {
    if (!state.connected || !state.serverLogReady || pendingJoinCid !== null) return false;
    const path = channel?.replace(/^\//, "");
    const target = channelId
      ? state.channels.find(item => item.id === channelId)
      : state.channels.find(item => item.name === path.split("/").at(-1) &&
          resolveWhisperChannelPath(state.channels, item.id) === path);
    if (!target) {
      showChannelSwitchStatus(translationLanguage(language) === "zh"
        ? "邀请中的频道已不存在。" : "The invited channel no longer exists.", true);
    } else if (target.id !== state.cid) {
      return joinChannel(target.id, password);
    }
    return true;
  },
  associateBookmark(bookmarkId) {
    if (pendingConnectRequest) pendingConnectRequest.bookmarkId = bookmarkId;
    if (reconnectContext) reconnectContext.bookmarkId = bookmarkId;
  },
  menu: serverRowMenu,
  disconnect: () => el.disconnectBtn.click(),
  pendingRecordingSave: workspaceActions.pendingRecordingSave,
  openRecording: () => workspaceActions.openLocalRecording(),
  preferences: readAudioProcessingPreferences,
  capture: setCaptureTarget,
  focus: focusServerWorkspace,
  refresh() {
    refreshDirectory();
    renderBottomToolbar();
  },
  pushToTalk: applyPushToTalk,
  toolbar(control, value, persist, message) {
    if (control === "output") setOutputMuted(value);
    if (control === "away" && (Boolean(currentSelfClient()?.away) !== value ||
        (value && message !== undefined && currentSelfClient()?.awayMessage !== message))) {
      void toggleAwayToolbar(value, message);
    }
    if (control === "microphone" && (persist || (micMode === "muted") !== value)) {
      setMicMode(value ? "muted" : lastAudibleMicMode, persist);
    }
  },
  input(activating) {
    if (micMode === "muted") setMicMode(lastAudibleMicMode, false);
    else if (!activating) setMicMode("muted", false);
  },
  output: () => setOutputMuted(!outputMuted),
  resumeOutput: () => audio.ensureOutputRunning(),
  hotkey: detail => window.dispatchEvent(new CustomEvent(HOTKEY_ACTION_EVENT, { detail })),
  failed(message = t("connection.failed")) {
    showTsNotification({ message, level: "error", tag: "server-workspace" });
  },
});

toolbarMenus = setupToolbarMenus({
  awayButton: el.awayBtn,
  outputButton: el.outputBtn,
  sessions: serverSessions,
  isAway: () => currentSelfClient()?.away === true,
  isMuted: playbackMuted,
  t,
  icon: nativeIcon,
});

const directory = setupDirectory({
  bookmarkCredentials: serverSessions.bookmarkCredentials,
  currentServer: currentServerBookmark,
  setBookmark: id => serverSessions.setBookmark(id),
  notify: (message, failed, subtitle) => showTsNotification({
    message, subtitle, tag: "server-bookmark", level: failed ? "error" : "info",
  }),
  navigate: switchMobileTab,
  selectChannel,
  joinChannel,
  openSettingsPage(next) {
    settings?.open(next);
  },
  chatSearch,
  allowDiscovery: () => !runtimeConfig.serverAddressLocked,
  connectServer: openDirectoryServer,
  activateSession: id => serverSessions.activate(id),
  closeSession: id => serverSessions.close(id),
  openSessionRecording: id => serverSessions.openRecording(id),
  toggleSessionInput: id => serverSessions.input(id),
  toggleSessionOutput: id => serverSessions.output(id),
  sessionMenu(event, session) {
    const menu = serverSessions.menu(session.id);
    if (menu) workspaceActions.openServerMenu(event, session.serverName, menu.actions, menu.management);
  },
  getIdentities: publicIdentityState,
  disconnectServer() {
    settings?.close({ restoreFocus: false });
    el.disconnectBtn.click();
  },
  findMember(clientId) {
    const client = state.clients.find(entry => entry.id === clientId && entry.type === 0);
    if (client) findMemberInTree(client);
  },
});
window.addEventListener("storage", event => {
  const mode = receiveModeFromStorageEvent(
    event,
    WHISPER_RECEIVE_STORAGE_KEY,
  );
  if (mode === null) return;
  whisperReceiveMode = normalizeWhisperReceiveMode(
    mode,
    WHISPER_RECEIVE_MODE.DenyAll,
  );
  whisperReceiveModeRevision++;
  settings?.sync();
  if (state.connected) {
    void workspaceRequest("setWhisperReceiveMode", undefined, {
      mode: whisperReceiveMode,
    }).then(result => {
      if (result.error) showChannelSwitchStatus(result.error, true);
    });
  }
});
el.mainScreen.dataset.directory = workspacePreferences.layout;
applyDisplaySizePreference(workspacePreferences.displaySize, false);
applySidebarIconMode(workspacePreferences.sidebarIconViewMode, false);
if (workspacePreferences.userStyleEnabled && workspacePreferences.userStyleId) {
  void applyUserThemePreference();
} else {
  disableUserTheme();
}
window.TSWEB_CLIENT_AVATAR_BRIDGE = {
  getState: clientAvatarSnapshot,
  subscribe: subscribeClientAvatarState,
  prepareUpload: prepareClientAvatarUpload,
  deleteAvatar: deleteClientAvatar,
  committed: commitClientAvatar,
  cleared: clearClientAvatar,
};
settings = setupSettings({
  setAudioPreviewActive,
  getNotificationSinkId: () => audioProcessingPreferences.playbackDevice,
  resetConfirmations: () => {
    setTransferHistoryConfirmationSkipped(false);
    setConfirmationSkipped("skipBanDeleteConfirmation", false);
    setConfirmationSkipped("skipTemporaryPasswordConfirmation", false);
    setConfirmationSkipped("skipPrivilegeKeyDeleteConfirmation", false);
  },
  chooseTransferDirectory: changeDownloadDirectory,
  getIdentity: () => ({
    ...publicIdentityState(),
    connected: state.connected,
    nickname: state.nickname,
    address: el.addr.value,
    serverUid: whisperServerIdentity(),
    serverName: state.serverInfo?.name || el.serverName.textContent || "",
    uid: state.identityUid || state.uid,
    quality: state.identityQuality,
    requiredQuality: state.identityRequiredQuality,
    targetQuality: identityTargetQuality(),
    improving: state.identityImproving,
    statusPending: state.identityStatusPending,
  }),
  refreshIdentityStatus: requestIdentityStatus,
  setIdentityTarget: targetLevel => {
    state.identityTargetQuality = identityLevelModel()?.clampTarget(
      currentIdentityQuality(),
      targetLevel,
    ) ?? Number(targetLevel);
    renderIdentityLevel();
  },
  improveIdentity: targetLevel => {
    state.identityTargetQuality = identityLevelModel()?.clampTarget(
      currentIdentityQuality(),
      targetLevel,
    ) ?? Number(targetLevel);
    improveIdentityLevel();
  },
  cancelIdentityImprove: cancelIdentityImprovement,
  selectIdentity: applyIdentitySelection,
  addIdentity: createIdentityRecord,
  renameIdentity: renameIdentityRecord,
  setIdentityNickname: updateIdentityRecordNickname,
  makeIdentityDefault: makeIdentityRecordDefault,
  deleteIdentity: deleteIdentityRecord,
  importIdentity: importIdentityRecords,
  isWhisperAvailable: () => Boolean(whisperServerIdentity()),
  readWhisperLists: () => whisperLists.getLists(),
  getWhisperReceiveMode,
  setWhisperReceiveMode,
  whisperUi,
  whisperListStore: whisperLists,
  commitWhisperListsMutation: (change, rollback) => whisperSync.transaction(change, rollback),
  onUserThemeRegistryRefreshed: registry =>
    userThemePreferenceRuntime.reconcileRegistry(registry),
  read: () => ({
    ...workspacePreferences,
    language,
    theme: themeMode === "auto"
      ? (systemTheme.matches ? "dark" : "light")
      : themeMode,
    displaySize: workspacePreferences.displaySize,
    sidebarIconViewMode: workspacePreferences.sidebarIconViewMode,
    userStyleEnabled: workspacePreferences.userStyleEnabled,
    userStyleId: workspacePreferences.userStyleId,
    micMode,
    ...transferPreferences,
    transferPreferencesSaveFailed,
    transferLocationSupported: canChooseDownloadLocation(),
    transferDirectorySupported: canChooseDownloadDirectory(),
    transferDirectoryName: downloadDirectory?.name,
    transferLocationLabel: downloadDirectory?.name ||
      (translationLanguage(language) === "zh" ? "浏览器默认下载位置" : "Browser default download location"),
    transferSpeedSupported: runtimeConfig.channelTransferLimits,
    transferRateSyncError: transferRateSyncFailed
      ? (translationLanguage(language) === "zh" ? "网桥未确认文件传输限速。" : "The bridge did not confirm the transfer limits.") : "",
    micVolume: el.micVolume.value, outputVolume: el.outputVolume.value,
    ...Object.fromEntries(Object.entries(liveSettingNames).map(([key, name]) => [key, workspacePreferences[name]])),
  }),
  write(name, value) {
    const preference = updateTransferPreference(transferPreferences, name, value);
    if (preference !== undefined) {
      if (preference === transferPreferences[name]) return;
      transferPreferences = { ...transferPreferences, [name]: preference };
      try {
        localStorage.setItem(TRANSFER_STORAGE_KEY, JSON.stringify(transferPreferences));
        transferPreferencesSaveFailed = false;
      } catch {
        transferPreferencesSaveFailed = true;
      }
      if (name === "transferConcurrentUploads" || name === "transferConcurrentDownloads") fileTransfers.refreshParallel();
      if (name === "transferUploadRate" || name === "transferDownloadRate") void syncChannelTransferLimits();
      return;
    }
    const liveName = liveSettingNames[name];
    if (liveName) {
      const normalized = typeof workspacePreferences[liveName] === "boolean" ? value === true || value === "true" : value;
      workspacePreferences[liveName] = normalized;
      workspacePreferences.appearance = updateNativeAppearanceSettings(
        workspacePreferences.appearance,
        { [name]: normalized },
      );
      try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch {}
      if (["clientsBeforeChannels", "showUserBadges", "showCountryFlags", "highlightContacts", "showChannelBanners", "channelBackground", "showCommanderAsLamp"].includes(liveName)) renderChannels();
      else updateChatPreferences();
      return;
    }
    if (name.startsWith("application.") ||
        name.startsWith("appearance.") ||
        name.startsWith("settings.notifications.") ||
        name.startsWith("settings.os.") ||
        name.startsWith("settings.video.")) {
      if (name === SETTING_KEYS.osMinimizeToTray ||
          name === SETTING_KEYS.osIgnoreExitRequest) {
        delete workspacePreferences[SETTING_KEYS.osHideWindow];
      }
      workspacePreferences[name] = value;
      try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch {}
      return;
    }
    switch (name) {
      case "language": applyLanguage(value); break;
      case "theme": applyTheme(value); break;
      case "micMode": setMicMode(value); break;
      case "micVolume":
      case "outputVolume":
        el[name].value = value;
        el[name].dispatchEvent(new Event("input"));
        saveAudioPreferences();
        break;
      case "displaySize":
        applyDisplaySizePreference(value);
        break;
      case "sidebarIconViewMode":
        applySidebarIconMode(value);
        break;
      case "userStyleEnabled":
        workspacePreferences.userStyleEnabled = value === true || value === "true";
        workspacePreferences.appearance = updateNativeAppearanceSettings(
          workspacePreferences.appearance,
          {
            user_style: workspacePreferences.userStyleEnabled
              ? workspacePreferences.userStyleId
              : null,
          },
        );
        try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch {}
        return applyUserThemePreference();
      case "userStyleId":
        workspacePreferences.userStyleId = String(value || "");
        workspacePreferences.appearance = updateNativeAppearanceSettings(
          workspacePreferences.appearance,
          { user_style: workspacePreferences.userStyleEnabled
            ? workspacePreferences.userStyleId
            : null },
        );
        try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch {}
        return applyUserThemePreference();
      case "treeStyle":
        if (!["compact", "detailed"].includes(value)) return;
        workspacePreferences.treeStyle = value;
        workspacePreferences.appearance = updateNativeAppearanceSettings(
          workspacePreferences.appearance,
          { treeStyle: value },
        );
        try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch {}
        renderChannels();
        break;
      case "chatStyle":
        if (!["compact", "detailed"].includes(value)) return;
        workspacePreferences.chatStyle = value;
        workspacePreferences.appearance = updateNativeAppearanceSettings(
          workspacePreferences.appearance,
          { chatStyle: value },
        );
        try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch {}
        updateChatPreferences();
        break;
      case "layout":
      case "pttKey":
        workspacePreferences[name] = value;
        try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspacePreferences)); } catch {}
        el.mainScreen.dataset.directory = workspacePreferences.layout;
        resetPtt();
        applyMicMode();
        fitColumnWidths();
        break;
    }
  },
});

applyLanguage(language, false);
updateChatPreferences();
mountChatTools(el.chatForm, {
  language,
  getClients: () => state.clients,
  getCurrentChannelId: () => state.cid,
  getSelfClientId: () => state.clid,
});
settings.sync();
if (canChooseDownloadDirectory()) {
  void import("./download-directory-preference.js")
    .then(({ readDownloadDirectory }) => readDownloadDirectory())
    .then(directory => {
      downloadDirectory ??= directory;
      settings.sync();
    }).catch(() => {});
}

window.addEventListener("pointerdown", () => serverSessions.resumeOutputs(), true);
window.addEventListener("keydown", () => serverSessions.resumeOutputs(), true);
window.addEventListener("storage", event => {
  if (event.key === LANGUAGE_STORAGE_KEY && event.newValue && language !== normalizeLanguage(event.newValue)) {
    applyLanguage(event.newValue, false);
  }
  if (event.key === AUDIO_STORAGE_KEY) {
    const saved = readAudioPreferences();
    const previous = { clients: audioPreferences.clients };
    Object.assign(audioPreferences, saved);
    audio.setMicVolume(saved.micVolume);
    audio.setOutputVolume(outputMuted ? 0 : saved.outputVolume);
    renderMasterVolumeControls();
    if (state.connected) {
      for (const client of state.clients) {
        if (client.isSelf || client.type !== 0) continue;
        const current = clientAudioPreferences(client, previous);
        const next = clientAudioPreferences(client);
        if (current.muted === next.muted && current.volumeDb === next.volumeDb) continue;
        applyMemberAudio(client, next);
        refreshMemberAudioControls(client, current, next);
      }
    }
    settings?.sync();
  }
  if (event.key === audioProcessingStorageKey) {
    const previousPtt = audioProcessingPreferences.pushToTalk;
    const previousInput = audioProcessingPreferences.captureDevice;
    audioProcessingPreferences = readAudioProcessingPreferences();
    if (previousInput !== audioProcessingPreferences.captureDevice) stopPreviousInput();
    if (previousPtt !== audioProcessingPreferences.pushToTalk) applyPushToTalk(audioProcessingPreferences.pushToTalk);
    void applyAudioProcessing();
    settings?.sync();
  }
});

if (document.readyState === "complete") restoreBookmarkedServer();
else window.addEventListener("load", restoreBookmarkedServer, { once: true });
