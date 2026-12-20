import {
  BOOKMARK_STORAGE_KEY,
  readBookmarkStore,
  writeBookmarkStore,
} from "./identity-bookmarks.js";
import { setupServerBookmarks } from "./directory-bookmark-list.js";
import { openChatSetup } from "./chat-setup.js";
import { openServerDiscovery } from "./server-discovery.js";
import { readContacts } from "./directory-contacts.js";
import { upgradeServerIconRasters } from "./directory-server-icon-raster.js";
import { upgradeSidebarFooterPatch } from "./sidebar-footer-patch.js";
import { upgradeSidebarHeadingPatch } from "./sidebar-heading-patch.js";
import { upgradeSidebarLabelPatches } from "./sidebar-labels-patch.js";
import { upgradeSidebarNativeRasters } from "./sidebar-native-rasters.js";
import {
  bookmarkForLink, createPublicDirectorySearch, matchingServerBookmarks,
  parseDirectorySearch, quickConnectAddress,
} from "./directory-search.js";
import { matchingSettingsApplications } from "./settings.js";

const TREE_WIDTH_STORAGE_KEY = "tsweb_server_tree_width";
const TREE_WIDTH_MIGRATION_KEY = "tsweb_server_tree_width_native_500_v3";
const SERVER_HISTORY_STORAGE_KEY = "tsweb_server_directory_history_v1";
const ACTIVITIES_HEIGHT_STORAGE_KEY = "tsweb_activities_section_height";
const MAX_SERVER_HISTORY = 8;
const NATIVE_TREE_WIDTH = 500;
const DEFAULT_ACTIVITIES_HEIGHT = 170.8125;
const MIN_ACTIVITIES_HEIGHT = 58;
const ACTIVITIES_AUTO_SNAP = 8;
const RESOURCE_STACKS = Object.freeze({
  bookmarks: Object.freeze({
    defaultSection: "bookmarks",
    sections: Object.freeze(["bookmarks"]),
  }),
  chat: Object.freeze({
    defaultSection: "contacts",
    sections: Object.freeze(["contacts", "history"]),
  }),
  rooms: Object.freeze({
    defaultSection: "group-chats",
    sections: Object.freeze(["group-chats"]),
  }),
});

const COPY = {
  en: {
    search: "Search / Connect", clearSearch: "Clear search",
    servers: "Servers", server: "Server", onlineMembers: "Online members",
    bookmarks: "Bookmarks", contacts: "Contacts", history: "History",
    groupChats: "Group Chats", resources: "Sidebar resources",
    applications: "Application", channels: "Channels", quickConnect: "Quick Connect", serverLink: "TeamSpeak Link",
    publicDirectory: "Public Directory", localSearch: "Local Search", noResults: "No results", viewResult: "View result",
    resultsFound: "{count} results found", invalidLink: "Invalid or unsupported TeamSpeak link",
    noBookmarks: "No bookmarks",
    saveChannel: "Save {name}", removeChannel: "Remove {name} from bookmarks",
    saveCurrent: "Bookmark current channel", removeCurrent: "Remove current channel from bookmarks",
    you: "You", open: "Open server directory", close: "Close server directory",
    serverFallback: "Voice server", notJoined: "Not in a channel",
    online: "online", channelCount: "{count} channels", settings: "Settings",
    locateMember: "Find {name} in the channel tree",
    createCommunity: "Create TeamSpeak Community",
    autoResize: "Automatic resizing",
    connectServer: "Connect to {name}", closeServer: "Close {name}",
    activateServer: "Switch to {name}",
    resume: "Resume", recording: "Local Recording", paused: "Paused",
    loading: "Loading", reconnecting: "Reconnecting", failed: "Connection lost",
    muteMicrophone: "Mute microphone", unmuteMicrophone: "Unmute microphone",
    muteSpeakers: "Mute speakers", unmuteSpeakers: "Unmute speakers",
    noServers: "No recent servers",
    expandResource: "Expand {name}", collapseResource: "Collapse {name}",
    setupChat: "Setup Chat", setupChatInfo: "Setup your account to start chatting. Create groups, keep in contact with your friends and get the all new chat experience in TeamSpeak 6",
    offlineContacts: "Offline contacts",
    historyUnavailable: "No chat history",
    historyUnavailableDetail: "Chat history appears here after a chat connection is available.",
  },
  zh: {
    search: "搜索/连接", clearSearch: "清除搜索",
    servers: "服务器", server: "服务器", onlineMembers: "在线成员",
    bookmarks: "书签", contacts: "联系人", history: "历史记录",
    groupChats: "群聊", resources: "侧栏资源",
    applications: "应用程序", channels: "频道", quickConnect: "快速连接", serverLink: "TeamSpeak 链接",
    publicDirectory: "公共目录", localSearch: "本地搜索", noResults: "无结果", viewResult: "查看结果",
    resultsFound: "找到 {count} 个结果", invalidLink: "无效或暂不支持的 TeamSpeak 链接",
    noBookmarks: "暂无书签",
    saveChannel: "收藏 {name}", removeChannel: "从书签中移除 {name}",
    saveCurrent: "收藏当前频道", removeCurrent: "从书签中移除当前频道",
    you: "你", open: "打开服务器侧栏", close: "关闭服务器侧栏",
    serverFallback: "语音服务器", notJoined: "尚未加入频道",
    online: "在线", channelCount: "{count} 个频道", settings: "设置",
    locateMember: "在频道树中定位 {name}",
    createCommunity: "创建 TeamSpeak 社区",
    autoResize: "自动调整大小",
    connectServer: "连接到 {name}", closeServer: "关闭 {name}",
    activateServer: "切换到 {name}",
    resume: "恢复", recording: "本地录音", paused: "已暂停",
    loading: "正在加载", reconnecting: "正在重新连接", failed: "连接已断开",
    muteMicrophone: "麦克风静音", unmuteMicrophone: "取消麦克风静音",
    muteSpeakers: "扬声器静音", unmuteSpeakers: "取消扬声器静音",
    noServers: "暂无最近服务器",
    expandResource: "展开{name}", collapseResource: "折叠{name}",
    setupChat: "设置聊天", setupChatInfo: "设置您的账户以开始聊天。在 TeamSpeak 6 中创建群组，与您的朋友保持联系，并获得全新的聊天体验",
    offlineContacts: "离线联系人",
    historyUnavailable: "暂无聊天记录",
    historyUnavailableDetail: "聊天连接可用后，聊天记录会显示在这里。",
  },
};

const CHAT_SETUP_PROMPT = '<div class="ts-matrix-prompt">'
  + '<button type="button" data-resource-label="setupChat"></button>'
  + '<p data-resource-label="setupChatInfo"></p></div>';

const ICONS = {
  search: '<svg aria-hidden="true"><use href="/ts-icons.svg#search"></use></svg>',
  close: '<svg viewBox="0 0 22 22" aria-hidden="true" style="fill:none"><path d="m6 6 10 10M16 6 6 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  bookmark: '<svg aria-hidden="true"><use href="/ts-icons.svg#bookmark"></use></svg>',
  bookmarks: '<svg aria-hidden="true"><use href="/ts-icons.svg#bookmarks"></use></svg>',
  folder: '<svg aria-hidden="true"><use href="/ts-icons.svg#folder"></use></svg>',
  folderAction: '<svg aria-hidden="true"><use href="/ts-icons.svg#folder_action"></use></svg>',
  tick: '<svg aria-hidden="true"><use href="/ts-icons.svg#checkbox_tick"></use></svg>',
  discovery: '<svg aria-hidden="true" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.7"><path d="M7 5.3 9.8 4a3 3 0 0 1 2.4 0L15 5.3a3 3 0 0 1 1.6 2.6v3.2a3 3 0 0 1-1.6 2.6L12.2 15a3 3 0 0 1-2.4 0L7 13.7a3 3 0 0 1-1.6-2.6V7.9A3 3 0 0 1 7 5.3Zm8 8.5 4 4"/></svg>',
  back: '<svg aria-hidden="true"><use href="/ts-icons.svg#navigation_back"></use></svg>',
  edit: '<svg aria-hidden="true"><use href="/ts-icons.svg#item_edit"></use></svg>',
  visible: '<svg aria-hidden="true"><use href="/ts-icons.svg#visible_native"></use></svg>',
  itemClose: '<svg aria-hidden="true"><use href="/ts-icons.svg#item_close"></use></svg>',
  resume: '<svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M6.76 8.286a.364.364 0 0 0 0-.58L3.52 5.256a.364.364 0 0 0-.582.29v4.913a.364.364 0 0 0 .584.29Z"/><rect x="8.051" y="4.808" width="1.455" height="6.377" rx=".364"/><rect x="10.96" y="4.808" width="1.455" height="6.377" rx=".364"/></svg>',
  recording: '<svg aria-hidden="true"><use href="/ts-icons.svg#status_recording"></use></svg>',
  failed: '<svg aria-hidden="true"><use href="/ts-icons.svg#connection_lost"></use></svg>',
  loading: '<svg aria-hidden="true" viewBox="0 0 22 22"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="32 12"/></svg>',
  duplicate: '<svg aria-hidden="true"><use href="/ts-icons.svg#item_copy"></use></svg>',
  delete: '<svg aria-hidden="true"><use href="/ts-icons.svg#delete"></use></svg>',
  server: '<svg aria-hidden="true"><use href="/ts-icons.svg#server"></use></svg>',
  connect: '<svg aria-hidden="true"><use href="/ts-icons.svg#server_connect"></use></svg>',
  channel: '<svg aria-hidden="true"><use href="/ts-icons.svg#channel"></use></svg>',
  contacts: '<svg aria-hidden="true"><use href="/ts-icons.svg#contacts"></use></svg>',
  audio_input: '<svg aria-hidden="true"><use href="/ts-icons.svg#audio_input"></use></svg>',
  audio_input_muted: '<svg aria-hidden="true"><use href="/ts-icons.svg#audio_input_muted"></use></svg>',
  audio_output: '<svg aria-hidden="true"><use href="/ts-icons.svg#audio_output"></use></svg>',
  audio_output_muted: '<svg aria-hidden="true"><use href="/ts-icons.svg#audio_output_muted"></use></svg>',
  history: '<svg aria-hidden="true"><use href="/ts-icons.svg#settings_chat"></use></svg>',
  groupChats: '<svg aria-hidden="true"><use href="/ts-icons.svg#groups"></use></svg>',
  add: '<svg aria-hidden="true"><use href="/ts-icons.svg#add"></use></svg>',
  expander: '<svg class="ts-expander-chevron" aria-hidden="true"><use href="/ts-icons.svg#item_expand"></use></svg>',
  client: '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none"><circle cx="12" cy="12" r="10" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.5"/><path d="M8.2 14.1a4.3 4.3 0 0 1 7.6 0" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><circle cx="12" cy="9.2" r="2.05" fill="currentColor"/></svg>',
  settings: '<svg aria-hidden="true"><use href="/ts-icons.svg#settings"></use></svg>',
  account: '<svg aria-hidden="true"><use href="/ts-icons.svg#account"></use></svg>',
  identity: '<svg aria-hidden="true"><use href="/ts-icons.svg#identity"></use></svg>',
  privacy: '<svg aria-hidden="true"><use href="/ts-icons.svg#privacy"></use></svg>',
  appearance: '<svg aria-hidden="true"><use href="/ts-icons.svg#appearance"></use></svg>',
  audio: '<svg aria-hidden="true"><use href="/ts-icons.svg#settings_audio"></use></svg>',
  video: '<svg aria-hidden="true"><use href="/ts-icons.svg#video"></use></svg>',
  shortcuts: '<svg aria-hidden="true"><use href="/ts-icons.svg#keybindings"></use></svg>',
  chats: '<svg aria-hidden="true"><use href="/ts-icons.svg#settings_chat"></use></svg>',
  whispers: '<svg aria-hidden="true"><use href="/ts-icons.svg#whispers"></use></svg>',
  notifications: '<svg aria-hidden="true"><use href="/ts-icons.svg#settings_notifications"></use></svg>',
  files: '<svg aria-hidden="true"><use href="/ts-icons.svg#files"></use></svg>',
  os: '<svg aria-hidden="true"><use href="/ts-icons.svg#behavior"></use></svg>',
  remote: '<svg aria-hidden="true"><use href="/ts-icons.svg#settings_addons"></use></svg>',
  info: '<svg aria-hidden="true"><use href="/ts-icons.svg#mode_info"></use></svg>',
};

function localize(text, variables = {}) {
  let result = text;
  for (const [name, value] of Object.entries(variables)) {
    result = result.replaceAll("{" + name + "}", String(value));
  }
  return result;
}

function normalizeText(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeId(value) {
  return value === undefined || value === null ? "" : String(value);
}

function normalizeDirectoryLanguage(value) {
  const normalized = normalizeText(value).toLocaleLowerCase();
  return normalized === "zh"
    || normalized.startsWith("zh_")
    || normalized.startsWith("zh-")
    ? "zh"
    : "en";
}

function serverAddressKey(address) {
  const value = normalizeText(address);
  if (!value) return "";
  try {
    const url = new URL(value.includes("://") ? value : `ts3server://${value}`);
    const host = url.hostname.toLocaleLowerCase();
    const port = url.port || url.searchParams.get("port") || "9987";
    return `${host}:${port}`;
  } catch (_) {
    return value.toLocaleLowerCase();
  }
}

function displayServerAddress(address) {
  const value = normalizeText(address);
  if (!value) return "";
  try {
    const url = new URL(value.includes("://") ? value : `ts3server://${value}`);
    return url.hostname || value;
  } catch (_) {
    return value;
  }
}

function normalizeServerHistory(entries) {
  if (!Array.isArray(entries)) return [];
  const seen = new Set();
  const normalized = [];
  for (const entry of entries) {
    const address = normalizeText(entry?.address).slice(0, 512);
    const key = serverAddressKey(address);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    normalized.push({
      address,
      name: normalizeText(entry?.name).slice(0, 256),
      bookmarkId: normalizeText(entry?.bookmarkId).slice(0, 256),
      identityId: normalizeText(entry?.identityId).slice(0, 256),
      lastConnectedAt: normalizeText(entry?.lastConnectedAt).slice(0, 40),
    });
    if (normalized.length === MAX_SERVER_HISTORY) break;
  }
  return normalized;
}

function readServerHistory() {
  try {
    return normalizeServerHistory(
      JSON.parse(localStorage.getItem(SERVER_HISTORY_STORAGE_KEY) || "[]"),
    );
  } catch (_) {
    return [];
  }
}

function writeServerHistory(entries) {
  try {
    localStorage.setItem(
      SERVER_HISTORY_STORAGE_KEY,
      JSON.stringify(normalizeServerHistory(entries)),
    );
  } catch (_) {
    // The directory remains usable when persistent storage is unavailable.
  }
}

function readActivitiesHeight() {
  try {
    const stored = Number(localStorage.getItem(ACTIVITIES_HEIGHT_STORAGE_KEY));
    if (!Number.isFinite(stored) || stored <= 0) return 0;
    return Math.max(MIN_ACTIVITIES_HEIGHT, stored);
  } catch (_) {
    return 0;
  }
}

function writeActivitiesHeight(height) {
  try {
    if (height > 0) {
      localStorage.setItem(ACTIVITIES_HEIGHT_STORAGE_KEY, String(height));
    } else {
      localStorage.removeItem(ACTIVITIES_HEIGHT_STORAGE_KEY);
    }
  } catch (_) {
    // Keep resizing available for the current session when storage is blocked.
  }
}

function safeCall(callback, value) {
  if (typeof callback !== "function") return;
  try {
    callback(value);
  } catch (error) {
    console.error("Server directory callback failed:", error);
  }
}

function icon(name) {
  const wrapper = document.createElement("span");
  wrapper.className = "directory-icon";
  wrapper.innerHTML = ICONS[name] || "";
  return wrapper;
}

function clientAvatarUrl(client) {
  const rawValue = client?.myTeamSpeakAvatar ?? client?.properties?.myteamspeakAvatar;
  const raw = typeof rawValue === "string" ? rawValue.trim() : "";
  const match = raw.match(/https?:\/\/[^,\s"']+/i);
  if (match) return match[0];
  for (const value of [client?.avatarUrl, client?.avatar_url, client?.clientAvatar?.url]) {
    if (typeof value === "string" && (/^https?:\/\//i.test(value) || /^\/(?!\/)/.test(value))) {
      return value;
    }
  }
  return "";
}

function normalizeChannels(channels) {
  if (!Array.isArray(channels)) return [];
  const seen = new Set();
  const normalized = [];
  channels.forEach((channel, index) => {
    const id = normalizeId(channel?.id ?? channel?.cid ?? channel?.channelId ?? index);
    const name = normalizeText(channel?.name ?? channel?.channelName);
    if (!id || id === "0" || !name || seen.has(id)) return;
    seen.add(id);
    normalized.push({
      id,
      name,
      parentID: normalizeId(channel?.parentID ?? channel?.parentId ?? "0") || "0",
    });
  });
  return normalized;
}

function normalizeClients(clients) {
  if (!Array.isArray(clients)) return [];
  const seen = new Set();
  const normalized = [];
  clients.forEach((client, index) => {
    const type = Number(client?.type ?? 0);
    const nickname = normalizeText(client?.nickname ?? client?.name);
    const cid = normalizeId(client?.cid ?? client?.channelId);
    const id = normalizeId(client?.id ?? client?.clid ?? index);
    if (type === 1 || !nickname || !cid || seen.has(id)) return;
    seen.add(id);
    normalized.push({
      id,
      cid,
      nickname,
      isSelf: Boolean(client?.isSelf),
      myTeamSpeakAvatar: normalizeText(client?.myTeamSpeakAvatar),
      avatarUrl: normalizeText(client?.avatarUrl),
      avatar_url: normalizeText(client?.avatar_url),
      clientAvatar: client?.clientAvatar && typeof client.clientAvatar === "object"
        ? { url: normalizeText(client.clientAvatar.url) }
        : undefined,
      inputMuted: Boolean(client?.inputMuted),
      outputMuted: Boolean(client?.outputMuted),
      inputHardware: client?.inputHardware !== false,
      outputHardware: client?.outputHardware !== false,
      properties: client?.properties && typeof client.properties === "object"
        ? client.properties
        : undefined,
    });
  });
  return normalized;
}

function normalizeSessions(sessions) {
  if (!Array.isArray(sessions)) return [];
  const byId = new Map();
  sessions.forEach((session) => {
    const id = normalizeId(session?.id);
    const address = normalizeText(session?.address).slice(0, 512);
    if (!id || !address) return;
    byId.set(id, {
      id,
      address,
      serverName: normalizeText(session?.serverName).slice(0, 256)
        || displayServerAddress(address),
      connected: Boolean(session?.connected),
      bookmarkId: session.bookmarkId,
      identityId: session.identityId,
      recording: Boolean(session.recording),
      recordingPaused: Boolean(session.recordingPaused),
      reconnecting: Boolean(session.reconnecting),
      failed: Boolean(session.failed),
      active: Boolean(session?.active),
      selected: Boolean(session?.selected ?? session?.active),
      inputMuted: Boolean(session?.inputMuted),
      outputMuted: Boolean(session?.outputMuted),
      inputHardware: session?.inputHardware !== false,
      outputHardware: session?.outputHardware !== false,
      nickname: normalizeText(session?.nickname).slice(0, 256),
    });
  });
  return [...byId.values()];
}

function sortedChannels(channels) {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  return [...channels].sort((left, right) => collator.compare(left.name, right.name));
}

export function setupDirectory({
  navigate,
  selectChannel: selectChannelAction,
  findMember,
  connectServer,
  getIdentities,
  disconnectServer,
  activateSession,
  closeSession,
  openSessionRecording,
  toggleSessionInput,
  toggleSessionOutput,
  sessionMenu,
  currentServer,
  setBookmark,
  notify,
  bookmarkCredentials,
  openSettingsPage,
  chatSearch,
  allowDiscovery = () => false,
} = {}) {
  let host = document.querySelector("#directory");
  const rail = host?.closest(".server-rail") || document.querySelector(".server-rail");
  if (!host) {
    if (!rail) return { update() {} };
    host = document.createElement("div");
    host.id = "directory";
    rail.prepend(host);
  }

  const duplicateNavButtons = rail ? [...rail.querySelectorAll("[data-view]")] : [];
  const railSettings = rail?.querySelector("[data-open-settings]") || null;
  const layout = document.querySelector("#main-screen > .layout");

  // Seed the preference once. The main layout owns the clamped width and separator.
  try {
    if (localStorage.getItem(TREE_WIDTH_MIGRATION_KEY) !== "1") {
      const savedWidth = localStorage.getItem(TREE_WIDTH_STORAGE_KEY);
      localStorage.setItem(TREE_WIDTH_MIGRATION_KEY, "1");
      if (savedWidth === null) {
        localStorage.setItem(TREE_WIDTH_STORAGE_KEY, String(NATIVE_TREE_WIDTH));
      }
    }
  } catch (_) {
    // Layout remains usable when persistent storage is unavailable.
  }

  host.classList.add("server-directory");
  host.dataset.open = "false";
  host.innerHTML = [
    '<button class="directory-compact-button" type="button" aria-controls="directory-panel" aria-expanded="false">',
    '<span class="directory-compact-mark" aria-hidden="true"></span>',
    '<span class="directory-compact-badge" aria-hidden="true"></span>',
    "</button>",
    '<section class="directory-panel" id="directory-panel" aria-label="Server directory">',
    '<div class="directory-search">' + ICONS.search,
    '<input class="directory-search-input" type="search" aria-controls="directory-results" autocomplete="off" spellcheck="false" />',
    '<button class="directory-search-clear" type="button">' + ICONS.close + "</button>",
    '<button class="directory-close" type="button" aria-controls="directory-panel">' + ICONS.close + "</button></div>",
    '<div class="directory-scroll">',
    '<div class="directory-settings-activities tsv-resources-group" data-resource-stack="servers">',
    '<section class="directory-section directory-servers">',
    '<div class="directory-section-heading"><span class="directory-section-title"></span>',
    '<span class="directory-count directory-server-count"></span></div>',
    '<ul class="directory-server-list tsv-item-group" role="list"></ul></section>',
    '<div class="directory-create-community-row">',
    '<button class="directory-create-community" type="button"></button></div>',
    "</div>",
    '<div class="directory-settings-resize-area" role="separator" tabindex="0" aria-orientation="horizontal"><span></span><span class="directory-settings-resize-info"></span></div>',
    '<div class="directory-resource-stacks tsv-resources">',
    '<section class="directory-resource-group tsv-resources-group" data-resource-stack="bookmarks">',
    '<div class="directory-resource-tabbar tsv-bar tsv-tabs tsv-tabs-slim" role="tablist" aria-labelledby="directory-tab-bookmarks">',
    '<button class="directory-resource-tab tsv-tab-item tsv-bar-item tsv-action" type="button" role="tab" id="directory-tab-bookmarks" aria-controls="directory-panel-bookmarks" data-resource-section="bookmarks" aria-selected="true">',
    '<span class="directory-resource-tab-content tsv-flex tsv-flex-center tsv-action">',
    '<span class="directory-resource-tab-icon tsv-magnify">' + ICONS.bookmarks + "</span>",
    "</span>",
    '<span class="directory-resource-tab-title-wrap tsv-flex tsv-flex-center tsv-text-truncate">',
    '<span class="directory-resource-title-container tsv-bar-item-title-container tsv-text-truncate">',
    '<span class="directory-resource-tab-title tsv-bar-item-title" data-resource-label="bookmarks"></span>',
    "</span></span>",
    '<span class="directory-resource-badge tsv-tab-item-badge tsv-badge-count" data-resource-count="bookmarks" hidden></span></button>',
    '<span class="directory-bookmark-tools">',
    '<button type="button" class="directory-bookmark-tool" data-bookmark-tool="discover">' + ICONS.discovery + "</button>",
    '<button type="button" class="directory-bookmark-tool" data-bookmark-tool="folder">' + ICONS.folderAction + "</button>",
    '<button type="button" class="directory-bookmark-tool" data-bookmark-tool="server">' + ICONS.add + "</button></span>",
    '<button class="directory-resource-expander tsv-bar-item tsv-flex-grow tsv-no-padding tsv-extended-expander-click-area" type="button" data-resource-expander="bookmarks" aria-expanded="true" aria-controls="directory-panel-bookmarks">',
    '<span class="tsv-flex-grow"></span><span class="directory-resource-expander-ts tsv-tab-item ts-expander">' + ICONS.expander + "</span></button>",
    "</div>",
    '<div class="directory-resource-stack-body" data-resource-body="bookmarks">',
    '<section class="directory-section directory-bookmarks-section" data-resource-panel="bookmarks" id="directory-panel-bookmarks" role="tabpanel" aria-labelledby="directory-tab-bookmarks">',
    '<div class="directory-section-heading"><span class="directory-section-title directory-bookmarks-title"></span>',
    '<span class="directory-count directory-bookmarks-count"></span></div>',
    '<div class="directory-bookmark-list"><div class="directory-server-bookmarks"></div><div class="directory-channel-bookmarks"></div></div>',
    '<div class="directory-empty directory-bookmarks-empty" hidden></div></section></div></section>',
    '<section class="directory-resource-group tsv-resources-group" data-resource-stack="chat">',
    '<div class="directory-resource-tabbar tsv-bar tsv-tabs tsv-tabs-slim" role="tablist" aria-label="Contacts and History">',
    '<button class="directory-resource-tab tsv-tab-item tsv-bar-item tsv-tab-item-active" type="button" role="tab" id="directory-tab-contacts" aria-controls="directory-panel-contacts" data-resource-section="contacts" data-resource-accessible-label="contacts" aria-selected="true">',
    '<span class="directory-resource-tab-content tsv-flex tsv-flex-center active">',
    '<span class="directory-resource-tab-icon tsv-magnify">' + ICONS.contacts + "</span>",
    '<span class="directory-resource-tab-title-wrap tsv-flex tsv-flex-center tsv-text-truncate">',
    '<span class="directory-resource-title-container tsv-bar-item-title-container tsv-text-truncate">',
    '<span class="directory-resource-tab-title tsv-bar-item-title" data-resource-label="contacts"></span>',
    "</span></span></span>",
    '<span class="directory-resource-badge tsv-tab-item-badge tsv-badge-count" data-resource-count="contacts" hidden></span></button>',
    '<button class="directory-resource-tab tsv-tab-item tsv-bar-item tsv-action" type="button" role="tab" id="directory-tab-history" aria-controls="directory-panel-history" data-resource-section="history" data-resource-accessible-label="history" aria-selected="false" hidden>',
    '<span class="directory-resource-tab-content tsv-flex tsv-flex-center">',
    '<span class="directory-resource-tab-icon tsv-magnify">' + ICONS.history + "</span></span>",
    '<span class="directory-resource-badge tsv-tab-item-badge tsv-badge-count" data-resource-count="history" hidden></span></button>',
    '<button class="directory-resource-expander tsv-bar-item tsv-flex-grow tsv-no-padding tsv-extended-expander-click-area" type="button" data-resource-expander="chat" aria-expanded="true" aria-controls="directory-panel-contacts">',
    '<span class="tsv-flex-grow"></span><span class="directory-resource-expander-ts tsv-tab-item ts-expander">' + ICONS.expander + "</span></button>",
    "</div>",
    '<div class="directory-resource-stack-body" data-resource-body="chat">',
    '<section class="directory-contacts-section" data-resource-panel="contacts" id="directory-panel-contacts" role="tabpanel" aria-labelledby="directory-tab-contacts">',
    CHAT_SETUP_PROMPT,
    '<div class="directory-contact-list">',
    '<div class="directory-offline-contacts">',
    '<button class="directory-offline-toggle ts-expander collapsed" type="button" aria-expanded="false">',
    '<span class="directory-offline-label" data-resource-label="offlineContacts"></span>',
    '<span class="directory-offline-count"></span>',
    '<span class="directory-offline-chevron">' + ICONS.expander + "</span></button>",
    '<div class="directory-offline-list" hidden></div></div></div></section>',
    '<section class="directory-resource-empty-section" data-resource-panel="history" id="directory-panel-history" role="tabpanel" aria-labelledby="directory-tab-history" hidden>',
    '<div class="directory-resource-empty-state" data-resource-empty="history">',
    '<span class="directory-resource-empty-icon">' + ICONS.history + "</span>",
    '<strong data-resource-empty-title="history"></strong><span data-resource-empty-detail="history"></span></div></section></div></section>',
    '<section class="directory-resource-group tsv-resources-group" data-resource-stack="rooms">',
    '<div class="directory-resource-tabbar tsv-bar tsv-tabs tsv-tabs-slim" role="tablist" aria-labelledby="directory-tab-group-chats">',
    '<button class="directory-resource-tab tsv-tab-item tsv-bar-item tsv-action" type="button" role="tab" id="directory-tab-group-chats" aria-controls="directory-panel-group-chats" data-resource-section="group-chats" aria-selected="true">',
    '<span class="directory-resource-tab-content tsv-flex tsv-flex-center tsv-action">',
    '<span class="directory-resource-tab-icon tsv-magnify">' + ICONS.groupChats + "</span>",
    "</span>",
    '<span class="directory-resource-tab-title-wrap tsv-flex tsv-flex-center tsv-text-truncate">',
    '<span class="directory-resource-title-container tsv-bar-item-title-container tsv-text-truncate">',
    '<span class="directory-resource-tab-title tsv-bar-item-title" data-resource-label="groupChats"></span>',
    "</span></span>",
    '<span class="directory-resource-badge tsv-tab-item-badge tsv-badge-count" data-resource-count="group-chats" hidden></span></button>',
    '<button class="directory-resource-expander tsv-bar-item tsv-flex-grow tsv-no-padding tsv-extended-expander-click-area" type="button" data-resource-expander="rooms" aria-expanded="true" aria-controls="directory-panel-group-chats">',
    '<span class="tsv-flex-grow"></span><span class="directory-resource-expander-ts tsv-tab-item ts-expander">' + ICONS.expander + "</span></button>",
    "</div>",
    '<div class="directory-resource-stack-body" data-resource-body="rooms">',
    '<section class="directory-resource-empty-section" data-resource-panel="group-chats" id="directory-panel-group-chats" role="tabpanel" aria-labelledby="directory-tab-group-chats">',
    CHAT_SETUP_PROMPT,
    "</section></div></section>",
    "</div></div>",
    '<section class="directory-results-section" id="directory-results" hidden>',
    '<div class="directory-result-list"></div>',
    '<div class="directory-empty directory-results-empty" role="status" hidden></div></section>',
    '<footer class="directory-footer">',
    '<button type="button" class="directory-setup-chat">',
    '<svg aria-hidden="true"><use href="/ts-icons.svg#get_started"></use></svg>',
    '<span data-resource-label="setupChat"></span></button>',
    "</footer></section>",
  ].join("");

  for (const button of duplicateNavButtons) button.remove();

  const nodes = {
    compactButton: host.querySelector(".directory-compact-button"),
    panel: host.querySelector(".directory-panel"),
    closeButton: host.querySelector(".directory-close"),
    search: host.querySelector(".directory-search-input"),
    searchClear: host.querySelector(".directory-search-clear"),
    serversTitle: host.querySelector(".directory-servers .directory-section-title"),
    serverCount: host.querySelector(".directory-server-count"),
    serverList: host.querySelector(".directory-server-list"),
    activities: host.querySelector(".directory-settings-activities"),
    resizer: host.querySelector(".directory-settings-resize-area"),
    resizeInfo: host.querySelector(".directory-settings-resize-info"),
    createCommunity: host.querySelector(".directory-create-community"),
    bookmarksTitle: host.querySelector(".directory-bookmarks-title"),
    bookmarksCount: host.querySelector(".directory-bookmarks-count"),
    bookmarkList: host.querySelector(".directory-channel-bookmarks"),
    bookmarksEmpty: host.querySelector(".directory-bookmarks-empty"),
    contactList: host.querySelector(".directory-contact-list"),
    offlineToggle: host.querySelector(".directory-offline-toggle"),
    offlineCount: host.querySelector(".directory-offline-count"),
    offlineList: host.querySelector(".directory-offline-list"),
    resourceStacks: host.querySelector(".directory-resource-stacks"),
    resourceGroups: [...host.querySelectorAll(".directory-resource-group")],
    resourceTabs: [...host.querySelectorAll(".directory-resource-tab")],
    resourceTabContents: [...host.querySelectorAll(".directory-resource-tab-content")],
    resourceBodies: [...host.querySelectorAll("[data-resource-body]")],
    resourcePanels: [...host.querySelectorAll("[data-resource-panel]")],
    resourceExpanders: [...host.querySelectorAll("[data-resource-expander]")],
    resourceAccessibleLabels: [...host.querySelectorAll("[data-resource-accessible-label]")],
    resourceLabels: [...host.querySelectorAll("[data-resource-label]")],
    resourceEmptyTitles: [...host.querySelectorAll("[data-resource-empty-title]")],
    resourceEmptyDetails: [...host.querySelectorAll("[data-resource-empty-detail]")],
    resultsSection: host.querySelector(".directory-results-section"),
    scroll: host.querySelector(".directory-scroll"),
    resultList: host.querySelector(".directory-result-list"),
    resultsEmpty: host.querySelector(".directory-results-empty"),
    footer: host.querySelector(".directory-footer"),
  };

  let settingsButton = railSettings;
  if (!settingsButton) {
    settingsButton = document.createElement("button");
    settingsButton.type = "button";
    settingsButton.dataset.openSettings = "";
  }
  settingsButton.classList.add("directory-settings-button");
  settingsButton.innerHTML = ICONS.settings + '<span data-settings-button-text></span>';
  nodes.footer.appendChild(settingsButton);

  const state = {
    channels: [], clients: [], serverName: "",
    address: "", connected: false, serverHistory: readServerHistory(),
    cid: "", language: "en", serverId: "", identityId: "",
    inputMuted: false, outputMuted: false, inputHardware: true, outputHardware: true,
    sessions: [],
  };
  const activeResourceSections = new Map(
    Object.entries(RESOURCE_STACKS).map(([stackId, stack]) => [
      stackId,
      stack.defaultSection,
    ]),
  );
  const expandedResourceStacks = new Set(
    Object.keys(RESOURCE_STACKS),
  );
  let bookmarkStore = readBookmarkStore();
  let query = "";
  let selectedServerKey = "";
  let selectedSessionId = "";

  function copy() {
    return COPY[state.language] || COPY.en;
  }

  function resourceSectionTitle(sectionId) {
    const text = copy();
    if (sectionId === "bookmarks") return text.bookmarks;
    if (sectionId === "contacts") return text.contacts;
    if (sectionId === "history") return text.history;
    if (sectionId === "group-chats") return text.groupChats;
    return "";
  }

  function bookmarkServerKey() {
    return normalizeText(state.serverId) || normalizeText(state.serverName) || "default";
  }

  function bookmarks() {
    const key = bookmarkServerKey();
    if (!Array.isArray(bookmarkStore[key])) bookmarkStore[key] = [];
    return bookmarkStore[key];
  }

  function migrateChannelBookmarks() {
    const { address, serverId } = state;
    if (!state.connected || !address || !serverId || address === serverId ||
        !Array.isArray(bookmarkStore[address]) || !bookmarkStore[address].length) return;
    // Earlier gateways sent only the endpoint. Merge once when this connection
    // supplies its server UID, keeping edits made through other aliases.
    bookmarkStore = readBookmarkStore();
    const previous = bookmarkStore[address];
    if (!Array.isArray(previous) || !previous.length) return;
    const current = bookmarks();
    const ids = new Set(current.map(item => item.id));
    current.push(...previous.filter(item => !ids.has(item.id)));
    delete bookmarkStore[address];
    writeBookmarkStore(bookmarkStore);
  }

  function isBookmarked(cid) {
    return bookmarks().some((entry) => entry.id === cid);
  }

  function setChannelBookmark(channel, saved) {
    bookmarkStore = readBookmarkStore();
    const entries = bookmarks();
    const index = entries.findIndex((entry) => entry.id === channel.id);
    if (index >= 0 && !saved) entries.splice(index, 1);
    if (index < 0 && saved) {
      const identityId = normalizeId(state.identityId);
      entries.push({
        id: channel.id,
        name: channel.name,
        ...(identityId ? { identityId } : {}),
      });
    }
    writeBookmarkStore(bookmarkStore);
    render();
  }

  function channelMap() {
    return new Map(state.channels.map((channel) => [channel.id, channel]));
  }

  function clientsFor(cid) {
    return state.clients.filter((client) => client.cid === cid);
  }

  function matches(value) {
    return value.toLocaleLowerCase().includes(query);
  }

  function activateResourceSection(stackId, sectionId) {
    const stack = RESOURCE_STACKS[stackId];
    if (!stack?.sections.includes(sectionId)) return;
    activeResourceSections.set(stackId, sectionId);
    expandedResourceStacks.add(stackId);
    syncResourceStacks();
  }

  function syncResourceStacks() {
    for (const group of nodes.resourceGroups) {
      const stackId = group.dataset.resourceStack;
      const stack = RESOURCE_STACKS[stackId];
      if (!stack) continue;
      const activeSection = activeResourceSections.get(stackId);
      const expanded = expandedResourceStacks.has(stackId);
      group.classList.toggle("is-collapsed", !expanded);
      const body = group.querySelector(`[data-resource-body="${stackId}"]`);
      if (body) body.hidden = !expanded;
      const tabs = group.querySelectorAll(".directory-resource-tab:not([hidden])");
      for (const tab of tabs) {
        const selected = tab.dataset.resourceSection === activeSection;
        const activeSurface = selected && tabs.length > 1 && expanded;
        tab.classList.toggle("tsv-tab-item-active", activeSurface);
        tab.classList.toggle("active", selected);
        tab.querySelector(".directory-resource-tab-content")
          ?.classList.toggle("active", activeSurface);
        tab.setAttribute("aria-selected", String(selected));
        tab.setAttribute("aria-expanded", String(selected && expanded));
        tab.tabIndex = selected ? 0 : -1;
      }
      for (const panel of group.querySelectorAll("[data-resource-panel]")) {
        panel.hidden = panel.dataset.resourcePanel !== activeSection;
      }
      const expander = group.querySelector("[data-resource-expander]");
      if (expander) {
        expander.setAttribute("aria-expanded", String(expanded));
        expander.classList.toggle("is-expanded", expanded);
        expander.querySelector(".ts-expander")
          ?.classList.toggle("collapsed", !expanded);
        const activeTitle = resourceSectionTitle(activeSection);
        const action = localize(
          expanded ? copy().collapseResource : copy().expandResource,
          { name: activeTitle },
        );
        expander.title = action;
        expander.setAttribute("aria-label", action);
      }
    }
  }

  function toggleResourceStack(stackId) {
    if (!RESOURCE_STACKS[stackId]) return;
    if (expandedResourceStacks.has(stackId)) expandedResourceStacks.delete(stackId);
    else expandedResourceStacks.add(stackId);
    syncResourceStacks();
  }

  function selectChannel(cid) {
    if (!cid || !channelMap().has(cid)) return;
    safeCall(selectChannelAction, cid);
    safeCall(navigate, "clients-panel");
    closeCompactPanel();
  }

  function locateMember(client) {
    if (!state.clients.some(entry => entry.id === client.id)) return;
    selectChannel(client.cid);
    safeCall(findMember, client.id);
  }
  function closeCompactPanel() {
    host.dataset.open = "false";
    nodes.compactButton.setAttribute("aria-expanded", "false");
  }

  function addMember(container, client) {
    const channel = channelMap().get(client.cid);
    const member = document.createElement("button");
    member.type = "button";
    member.className = "directory-member";
    member.dataset.clientId = client.id;
    member.dataset.resultKey = "member-" + client.id;
    member.setAttribute("aria-label", localize(copy().locateMember, {
      name: client.nickname + (channel ? ", " + channel.name : ""),
    }));
    member.title = member.getAttribute("aria-label");
    member.addEventListener("click", () => locateMember(client));
    const avatarWrap = document.createElement("span");
    avatarWrap.className = "directory-member-avatar";
    const avatarUrl = clientAvatarUrl(client);
    if (avatarUrl) {
      const image = document.createElement("img");
      image.src = avatarUrl;
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => avatarWrap.replaceChildren(icon("client")), { once: true });
      avatarWrap.append(image);
    } else {
      avatarWrap.append(icon("client"));
    }
    member.append(avatarWrap);
    const copyNode = document.createElement("span");
    copyNode.className = "directory-member-copy";
    const name = document.createElement("strong");
    name.className = "directory-member-name";
    name.textContent = client.nickname;
    const channelName = document.createElement("span");
    channelName.className = "directory-member-channel";
    channelName.textContent = channel?.name || "";
    copyNode.append(name, channelName);
    member.appendChild(copyNode);
    const status = document.createElement("span");
    status.className = "directory-member-status";
    status.setAttribute("aria-hidden", "true");
    const inputMuted = client.inputMuted === true || client.properties?.inputMuted === true || client.inputHardware === false;
    const outputMuted = client.outputMuted === true || client.properties?.outputMuted === true || client.outputHardware === false;
    const microphone = icon(inputMuted ? "audio_input_muted" : "audio_input");
    microphone.classList.add("directory-member-audio");
    if (inputMuted) microphone.classList.add("is-muted");
    const speaker = icon(outputMuted ? "audio_output_muted" : "audio_output");
    speaker.classList.add("directory-member-audio");
    if (outputMuted) speaker.classList.add("is-muted");
    status.append(microphone, speaker);
    member.appendChild(status);
    if (client.isSelf) {
      const selfLabel = document.createElement("span");
      selfLabel.className = "directory-self-label";
      selfLabel.textContent = copy().you;
      member.appendChild(selfLabel);
    }
    container.appendChild(member);
  }

  function addResult(container, channel) {
    const item = document.createElement("article");
    item.className = "directory-result-item";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "directory-result-open";
    open.dataset.resultKey = "channel-" + channel.id;
    open.title = channel.name;
    open.setAttribute("aria-label", channel.name);
    open.addEventListener("click", () => selectChannel(channel.id));
    open.append(icon("channel"));
    const name = document.createElement("span");
    name.className = "directory-result-name";
    name.textContent = channel.name;
    const count = document.createElement("span");
    count.className = "directory-result-count";
    count.textContent = String(clientsFor(channel.id).length);
    open.append(name, count);

    const bookmark = document.createElement("button");
    bookmark.type = "button";
    bookmark.className = "directory-result-bookmark";
    const saved = isBookmarked(channel.id);
    bookmark.classList.toggle("is-saved", saved);
    bookmark.setAttribute("aria-pressed", String(saved));
    bookmark.title = localize(saved ? copy().removeChannel : copy().saveChannel, { name: channel.name });
    bookmark.setAttribute("aria-label", bookmark.title);
    bookmark.append(icon("bookmark"));
    bookmark.addEventListener("click", () => setChannelBookmark(channel, !saved));
    item.append(open, bookmark);
    container.appendChild(item);
  }

  function addBookmark(entry, channel) {
    const item = document.createElement("article");
    item.className = "directory-bookmark-item";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "directory-bookmark-open";
    open.title = channel.name;
    open.setAttribute("aria-label", channel.name);
    open.addEventListener("click", () => selectChannel(channel.id));
    open.append(icon("channel"));
    const name = document.createElement("span");
    name.className = "directory-bookmark-name";
    name.textContent = channel.name;
    const count = document.createElement("span");
    count.className = "directory-bookmark-count";
    count.textContent = String(clientsFor(channel.id).length);
    open.append(name, count);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "directory-bookmark-remove is-saved";
    remove.title = localize(copy().removeChannel, { name: channel.name });
    remove.setAttribute("aria-label", remove.title);
    remove.append(icon("bookmark"));
    remove.addEventListener("click", () => setChannelBookmark(entry, false));
    item.append(open, remove);
    nodes.bookmarkList.appendChild(item);
  }

  function openBookmarkedServer(entry, link) {
    if (connectServer?.(entry.address, entry, link) === false) return false;
    selectedServerKey = serverAddressKey(entry.address);
    if (!state.sessions.length) safeCall(navigate, "clients-panel");
    closeCompactPanel();
    renderServers();
    return true;
  }

  const serverBookmarks = setupServerBookmarks({
    list: host.querySelector(".directory-server-bookmarks"),
    tools: host.querySelectorAll("[data-bookmark-tool]"),
    header: host.querySelector('[data-resource-stack="bookmarks"] .directory-resource-tabbar'),
    serverButton: document.getElementById("server-bookmark"),
    currentServer,
    setBookmark,
    notify,
    setupChat: () => host.querySelector(".directory-setup-chat").click(),
    currentChannelAction() {
      const channel = channelMap().get(state.cid);
      if (!channel) return null;
      const saved = isBookmarked(channel.id);
      return {
        label: saved ? copy().removeCurrent : copy().saveCurrent,
        run: () => setChannelBookmark(channel, !saved),
      };
    },
    bookmarkCredentials,
    icon,
    getIdentities,
    refresh() {
      renderBookmarks();
      renderServers();
      if (search.term) renderResults();
    },
    reveal() {
      activateResourceSection("bookmarks", "bookmarks");
      clearSearch();
    },
    addressKey: serverAddressKey,
    connect: openBookmarkedServer,
    discover: showDiscovery,
  });

  function showDiscovery() {
    safeCall(navigate, "clients-panel");
    closeCompactPanel();
    openServerDiscovery({
      layout, state, connect: openBookmarkedServer, icon, bookmarks: serverBookmarks,
      addressKey: serverAddressKey, create: () => nodes.createCommunity.click(),
    });
  }

  function renderLabels() {
    const text = copy();
    host.dataset.language = state.language;
    nodes.panel.setAttribute("aria-label", text.servers);
    nodes.compactButton.setAttribute("aria-label", text.open);
    nodes.compactButton.title = text.open;
    nodes.closeButton.setAttribute("aria-label", text.close);
    nodes.closeButton.title = text.close;
    nodes.search.placeholder = text.search;
    nodes.search.setAttribute("aria-label", text.search);
    nodes.searchClear.setAttribute("aria-label", text.clearSearch);
    nodes.searchClear.title = text.clearSearch;
    nodes.createCommunity.textContent = text.createCommunity;
    nodes.resizer.setAttribute("aria-label", text.autoResize);
    nodes.resizer.title = text.autoResize;
    nodes.resizeInfo.textContent = text.autoResize;
    nodes.serversTitle.textContent = text.servers;
    nodes.bookmarksTitle.textContent = text.bookmarks;
    for (const label of nodes.resourceLabels) {
      const key = label.dataset.resourceLabel;
      label.textContent = text[key] || "";
    }
    for (const tab of nodes.resourceAccessibleLabels) {
      const title = resourceSectionTitle(tab.dataset.resourceAccessibleLabel);
      tab.title = title;
      tab.setAttribute("aria-label", title);
    }
    const unavailable = {
      history: [text.historyUnavailable, text.historyUnavailableDetail],
    };
    for (const title of nodes.resourceEmptyTitles) {
      const [heading] = unavailable[title.dataset.resourceEmptyTitle] || [];
      title.textContent = heading || "";
    }
    for (const detail of nodes.resourceEmptyDetails) {
      const [, description] = unavailable[detail.dataset.resourceEmptyDetail] || [];
      detail.textContent = description || "";
    }
    settingsButton.title = text.settings;
    settingsButton.setAttribute("aria-label", text.settings);
    const settingsText = settingsButton.querySelector("[data-settings-button-text]");
    if (settingsText) settingsText.textContent = text.settings;
  }

  function persistCurrentServer() {
    const activeSession = state.sessions.find(
      session => session.active && session.connected,
    );
    if (state.sessions.length && !activeSession) return;
    const address = activeSession?.address || state.address;
    const connected = activeSession?.connected ?? state.connected;
    const serverName = activeSession?.serverName || state.serverName;
    if (!connected || !address) return;
    const key = serverAddressKey(address);
    if (!key) return;
    const existing = state.serverHistory.find(
      item => serverAddressKey(item.address) === key,
    );
    const entry = {
      address,
      name: normalizeText(serverName),
      bookmarkId: activeSession?.bookmarkId || "",
      identityId: activeSession?.identityId || state.identityId,
      lastConnectedAt: existing?.lastConnectedAt || new Date().toISOString(),
    };
    const withoutCurrent = state.serverHistory.filter(
      item => serverAddressKey(item.address) !== key,
    );
    const next = [...withoutCurrent, entry].slice(-MAX_SERVER_HISTORY);
    if (JSON.stringify(next) === JSON.stringify(state.serverHistory)) return;
    state.serverHistory = next;
    writeServerHistory(next);
  }

  function renderedServers(filter = false) {
    const entries = normalizeServerHistory(state.serverHistory);
    const sessionKeys = new Set(
      state.sessions.map(session => serverAddressKey(session.address)),
    );
    const history = entries.filter(entry => (
      !sessionKeys.has(serverAddressKey(entry.address))
    ));
    if (state.sessions.length > 0) {
      return {
        sessions: state.sessions.filter(session => !filter
          || matches(session.serverName)
          || matches(session.nickname)
          || matches(displayServerAddress(session.address))),
        history: history.filter(entry => !filter
          || matches(entry.name)
          || matches(displayServerAddress(entry.address))),
      };
    }

    let legacyHistory = history;
    if (state.address && state.connected) {
      const key = serverAddressKey(state.address);
      const currentEntry = {
        address: state.address,
        name: normalizeText(state.serverName),
        lastConnectedAt: new Date().toISOString(),
        connected: state.connected,
      };
      legacyHistory = [
        ...history.filter(entry => serverAddressKey(entry.address) !== key),
        currentEntry,
      ];
    }
    return {
      sessions: [],
      history: legacyHistory.filter(entry => !filter
        || matches(entry.name)
        || matches(displayServerAddress(entry.address))),
    };
  }

  function removeServer(entry) {
    const key = serverAddressKey(entry.address);
    if (!key) return;
    const next = readServerHistory().filter(
      item => serverAddressKey(item.address) !== key,
    );
    if (selectedServerKey === key) selectedServerKey = "";
    state.serverHistory = next;
    writeServerHistory(next);
    render();
  }

  window.addEventListener("storage", event => {
    if (event.key === BOOKMARK_STORAGE_KEY || event.key === null) {
      bookmarkStore = readBookmarkStore();
      renderBookmarks();
      renderResults();
    }
    if (event.key !== SERVER_HISTORY_STORAGE_KEY && event.key !== null) return;
    state.serverHistory = readServerHistory();
    renderServers();
  });

  function serverButton(className, label, glyph, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.append(icon(glyph));
    button.addEventListener("click", event => {
      event.stopPropagation();
      onClick();
    });
    return button;
  }

  function addServer(entry) {
    const text = copy();
    const address = normalizeText(entry.address);
    const key = serverAddressKey(address);
    const candidate = entry.bookmarkId && serverBookmarks.findServer(entry);
    const bookmark = candidate?.id === entry.bookmarkId ? candidate : null;
    const name = bookmark?.name || normalizeText(entry.name)
      || displayServerAddress(address)
      || text.serverFallback;
    const current = state.connected
      && serverAddressKey(address) === serverAddressKey(state.address);
    const selected = selectedServerKey === key;
    const item = document.createElement("li");
    item.className = "directory-server-item tsv-item";
    item.classList.toggle("is-current", current);
    item.classList.toggle("is-suspended", !current);
    item.classList.toggle("tsv-selected", selected);
    item.classList.toggle("tsv-item-active-secondary", current || selected);
    item.setAttribute("aria-selected", String(current || selected));
    item.dataset.serverKey = key;

    const open = document.createElement("button");
    open.type = "button";
    open.className = "directory-server-open tsv-item-container tsv-action";
    const serverIcon = icon("server");
    serverIcon.classList.add("icon-container");
    open.appendChild(serverIcon);
    const copyNode = document.createElement("span");
    copyNode.className = "directory-server-copy tsv-item-content";
    const textNode = document.createElement("span");
    textNode.className = "tsv-item-text tsv-flex-grow";
    const nameNode = document.createElement("strong");
    nameNode.className = "directory-server-name tsv-text-truncate";
    nameNode.textContent = name;
    textNode.append(nameNode);
    copyNode.appendChild(textNode);
    open.appendChild(copyNode);
    open.title = current
      ? name
      : localize(text.connectServer, { name });
    open.setAttribute("aria-label", open.title);
    const resume = () => {
      if (bookmark) return openBookmarkedServer(bookmark);
      if (connectServer?.(address) !== false) closeCompactPanel();
    };
    open.addEventListener("click", () => {
      if (current) layout?.dispatchEvent(new Event("tsweb-close-resource"));
      else resume();
    });

    const actions = document.createElement("span");
    actions.className = "directory-server-actions tsv-item-accessory";
    if (!current) {
      actions.append(serverButton("directory-server-connect", `${text.resume} · ${name}`, "resume", resume));
    }
    actions.append(serverButton(
      current ? "directory-server-close" : "directory-server-close directory-server-remove",
      localize(text.closeServer, { name }), "itemClose",
      () => current ? safeCall(disconnectServer) : removeServer(entry),
    ));
    const highlight = document.createElement("span");
    highlight.className = "tsv-item-highlight";
    highlight.setAttribute("aria-hidden", "true");
    item.append(open, actions, highlight);
    nodes.serverList.appendChild(item);
  }

  function addSessionServer(session, multiple) {
    const text = copy();
    const current = session.active;
    const online = session.connected;
    const name = serverBookmarks.findServer(session)?.name || session.serverName;
    const selected = selectedSessionId === session.id;
    const item = document.createElement("li");
    item.className = "directory-server-item tsv-item";
    item.classList.toggle("is-current", current);
    item.classList.toggle("is-connected", online && !current);
    item.classList.toggle("tsv-selected", selected);
    item.classList.toggle("tsv-item-active-secondary", current || selected);
    item.setAttribute("aria-selected", String(selected));
    if (current) item.setAttribute("aria-current", "true");
    item.dataset.sessionId = session.id;
    item.addEventListener("contextmenu", event => sessionMenu?.(event, session));
    item.dataset.serverKey = serverAddressKey(session.address);

    const open = document.createElement("button");
    open.type = "button";
    open.className = "directory-server-open tsv-item-container tsv-action";
    const serverIcon = icon("server");
    serverIcon.classList.add("icon-container");
    open.appendChild(serverIcon);
    const copyNode = document.createElement("span");
    copyNode.className = "directory-server-copy tsv-item-content";
    const textNode = document.createElement("span");
    textNode.className = "tsv-item-text tsv-flex-grow";
    const nameNode = document.createElement("strong");
    nameNode.className = "directory-server-name tsv-text-truncate";
    nameNode.textContent = name;
    textNode.append(nameNode);
    copyNode.appendChild(textNode);
    open.appendChild(copyNode);
    const title = localize(text.activateServer, { name });
    open.title = session.nickname ? title + " · " + session.nickname : title;
    open.setAttribute("aria-label", open.title);
    open.addEventListener("click", () => {
      selectedServerKey = "";
      if (session.active) safeCall(navigate, "clients-panel");
      safeCall(activateSession, session.id);
    });

    const actions = document.createElement("span");
    actions.className = "directory-server-actions tsv-item-accessory";
    const status = document.createElement("span");
    status.className = "directory-server-status";
    if (!online) {
      const phase = session.reconnecting ? "reconnecting" : session.failed ? "failed" : "loading";
      status.title = text[phase];
      status.setAttribute("role", "status");
      status.setAttribute("aria-label", text[phase]);
      status.classList.add(`is-${phase}`);
      status.append(icon(phase === "failed" ? "failed" : "loading"));
    } else {
      if (session.recording) {
        const label = session.recordingPaused ? text.paused : text.recording;
        const recording = serverButton("directory-server-recording", `${label} · ${name}`, "recording",
          () => safeCall(openSessionRecording, session.id));
        recording.classList.toggle("is-paused", session.recordingPaused);
        status.append(recording);
      }
      if (multiple) appendSessionAudio(status, session);
    }
    if (status.childElementCount) actions.append(status);
    actions.append(serverButton("directory-server-close", localize(text.closeServer, { name }),
      "itemClose", () => safeCall(closeSession, session.id)));
    const highlight = document.createElement("span");
    highlight.className = "tsv-item-highlight";
    highlight.setAttribute("aria-hidden", "true");
    item.append(open, actions, highlight);
    nodes.serverList.appendChild(item);
  }

  function appendSessionAudio(status, session) {
    const text = copy();
    const inputMuted = session.inputMuted || !session.inputHardware;
    const outputMuted = session.outputMuted || !session.outputHardware;
    const microphone = document.createElement("button");
    microphone.type = "button";
    microphone.className = "directory-server-audio directory-server-audio-button";
    if (inputMuted) microphone.classList.add("is-muted");
    microphone.title = localize(
      inputMuted ? text.unmuteMicrophone : text.muteMicrophone,
    );
    microphone.setAttribute("aria-label", microphone.title);
    microphone.setAttribute("aria-pressed", String(inputMuted));
    microphone.append(icon(inputMuted ? "audio_input_muted" : "audio_input"));
    microphone.addEventListener("click", (event) => {
      event.stopPropagation();
      safeCall(toggleSessionInput, session.id);
    });
    const speaker = document.createElement("button");
    speaker.type = "button";
    speaker.className = "directory-server-audio directory-server-audio-button";
    if (outputMuted) speaker.classList.add("is-muted");
    speaker.title = localize(
      outputMuted ? text.unmuteSpeakers : text.muteSpeakers,
    );
    speaker.setAttribute("aria-label", speaker.title);
    speaker.setAttribute("aria-pressed", String(outputMuted));
    speaker.append(icon(outputMuted ? "audio_output_muted" : "audio_output"));
    speaker.addEventListener("click", (event) => {
      event.stopPropagation();
      safeCall(toggleSessionOutput, session.id);
    });
    status.append(microphone, speaker);
  }

  function renderServers() {
    const text = copy();
    nodes.serverList.replaceChildren();
    const rendered = renderedServers();
    const multiple = rendered.sessions.filter(session => session.connected).length > 1;
    for (const session of rendered.sessions) addSessionServer(session, multiple);
    for (const entry of rendered.history) addServer(entry);
    const count = rendered.sessions.length + rendered.history.length;
    if (count === 0) {
      const empty = document.createElement("li");
      empty.className = "directory-server-empty tsv-item";
      empty.textContent = text.noServers;
      nodes.serverList.appendChild(empty);
    }
    nodes.serverCount.textContent = String(count);
  }

  function renderBookmarks() {
    const text = copy();
    const channels = channelMap();
    const entries = bookmarks()
      .map((entry) => ({ entry, channel: channels.get(entry.id) || entry }))
      .filter(({ channel }) => channel?.name);
    nodes.bookmarkList.replaceChildren();
    const servers = serverBookmarks.render(state.language, "");
    if (!servers.hideChannels) {
      for (const { entry, channel } of entries) addBookmark(entry, channel);
    }
    const count = (servers.hideChannels ? 0 : entries.length) + servers.count;
    nodes.bookmarksCount.textContent = String(count);
    nodes.bookmarksEmpty.hidden = count > 0 || servers.hideChannels || servers.editing;
    nodes.bookmarksEmpty.textContent = text.noBookmarks;
  }

  let search = parseDirectorySearch("");
  let publicEntries = [];
  let selection = "";
  const discover = createPublicDirectorySearch(entries => {
    publicEntries = entries;
    renderResults();
  });

  function resultButtons() {
    return [...nodes.resultList.querySelectorAll(".directory-result-open, .directory-member")];
  }

  function highlightResult(button, scroll = false) {
    const previous = nodes.resultList.querySelector(".highlighted");
    previous?.classList.remove("highlighted");
    nodes.search.removeAttribute("aria-activedescendant");
    selection = button?.dataset.resultKey || "";
    if (!button) return;
    button.classList.add("highlighted");
    nodes.search.setAttribute("aria-activedescendant", button.id);
    if (scroll) button.scrollIntoView({ block: "nearest" });
  }

  function resultHeading(title) {
    const heading = document.createElement("div");
    heading.className = "directory-result-group-title";
    heading.textContent = title;
    nodes.resultList.append(heading);
  }

  function resultAction(key, title, symbol, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "directory-result-open";
    button.dataset.resultKey = key;
    button.title = title;
    const label = document.createElement("span");
    label.className = "directory-result-name";
    label.textContent = title;
    button.append(icon(symbol), label);
    button.addEventListener("click", action);
    nodes.resultList.append(button);
    return button;
  }

  function renderResults() {
    const { term, link, invalid } = search;
    const visible = Boolean(term || invalid);
    nodes.searchClear.hidden = !visible;
    nodes.resultsSection.hidden = !visible;
    nodes.scroll.hidden = visible;
    host.dataset.searching = String(visible);
    nodes.resultList.replaceChildren();
    const text = copy();
    nodes.resultsEmpty.hidden = !invalid;
    nodes.resultsEmpty.textContent = invalid ? text.invalidLink : "";
    if (!term) {
      highlightResult(null);
      discover("");
      return;
    }

    const direct = link?.address || quickConnectAddress(term);
    if (direct) {
      resultHeading(link ? text.serverLink : text.quickConnect);
      resultAction("connect", direct, "connect", () => {
        const bookmark = link && bookmarkForLink(direct, serverAddressKey);
        openBookmarkedServer(bookmark || { address: direct }, link);
      });
    }
    if (link) discover("");
    else renderLocalResults(term, text);
    const buttons = resultButtons();
    buttons.forEach((button, index) => {
      button.id = "directory-result-" + index;
    });
    highlightResult(buttons.find(button => button.dataset.resultKey === selection) || buttons[0]);
  }

  function renderLocalResults(term, text) {
    const servers = renderedServers(true);
    const saved = matchingServerBookmarks(term);
    const applications = matchingSettingsApplications(term, state.language);
    const members = state.clients.filter(client => matches(client.nickname));
    const memberChannels = new Set(members.map(client => client.cid));
    const channels = sortedChannels(state.channels).filter(channel => (
      matches(channel.name) || memberChannels.has(channel.id)
    ));
    if (servers.sessions.length || servers.history.length) {
      resultHeading(text.servers);
      for (const session of servers.sessions) {
        resultAction("session-" + session.id, session.serverName, "server", () => {
          safeCall(navigate, "clients-panel");
          safeCall(activateSession, session.id);
          closeCompactPanel();
        });
      }
      for (const entry of servers.history) {
        resultAction("server-" + entry.address, entry.name || entry.address, "server", () => openBookmarkedServer(entry));
      }
    }
    if (saved.length) {
      resultHeading(text.bookmarks);
      for (const entry of saved) {
        resultAction("bookmark-" + entry.id, entry.name || entry.address, "bookmark", () => openBookmarkedServer(entry));
      }
    }
    if (applications.length) {
      resultHeading(text.applications);
      for (const application of applications) {
        const button = resultAction("app-" + application.id, application.title, application.icon, () => {
          safeCall(openSettingsPage, { page: application.page, trigger: nodes.search });
          closeCompactPanel();
        });
        button.classList.add("directory-application-open");
        button.dataset.settingsPage = application.page;
        button.dataset.settingsApplication = application.id;
      }
    }
    if (members.length) resultHeading(text.onlineMembers);
    for (const client of members) addMember(nodes.resultList, client);
    if (channels.length) resultHeading(text.channels);
    for (const channel of channels) addResult(nodes.resultList, channel);

    const count = chatSearch?.count(term) || 0;
    const localMatch = count > 0 || nodes.resultList.childElementCount > 0;
    discover(localMatch || !allowDiscovery() ? "" : term);
    resultHeading(text.localSearch);
    const label = count > 1 ? localize(text.resultsFound, { count }) : count ? text.viewResult : text.noResults;
    resultAction("chat", label, "search", () => {
      safeCall(navigate, "chat-panel");
      closeCompactPanel();
      chatSearch?.openWorkspace(term);
    });
    if (!localMatch && publicEntries.length) {
      resultHeading(text.publicDirectory);
      for (const entry of publicEntries) {
        resultAction("public-" + entry.address, entry.name || entry.address, "connect", () => {
          openBookmarkedServer({ address: entry.address });
        });
      }
    }
  }

  function addOfflineContact(contact) {
    const row = document.createElement("div");
    row.className = "directory-contact-item";
    row.dataset.contactId = contact.id;
    const avatar = document.createElement("span");
    avatar.className = "directory-contact-avatar";
    if (contact.avatarUrl) {
      const image = document.createElement("img");
      image.src = contact.avatarUrl;
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      avatar.append(image);
    } else {
      avatar.append(icon("client"));
    }
    const name = document.createElement("span");
    name.className = "directory-contact-name";
    name.textContent = contact.name;
    row.append(avatar, name);
    nodes.offlineList.appendChild(row);
  }

  function renderContacts() {
    const contacts = readContacts();
    const offline = contacts.filter(contact => contact.status !== "online");
    if (nodes.offlineCount) nodes.offlineCount.textContent = `(${offline.length})`;
    if (nodes.offlineList) {
      nodes.offlineList.replaceChildren();
      for (const contact of offline) addOfflineContact(contact);
    }
    nodes.contactList.hidden = offline.length === 0;
  }

  function render() {
    renderLabels();
    renderServers();
    renderBookmarks();
    renderContacts();
    renderResults();
    syncResourceStacks();
    void upgradeServerIconRasters({
      enabled: document.documentElement.hasAttribute("data-native-sidebar"),
    });
    void upgradeSidebarHeadingPatch({
      enabled: document.documentElement.hasAttribute("data-native-sidebar"),
    });
    void upgradeSidebarFooterPatch({
      enabled: document.documentElement.hasAttribute("data-native-sidebar"),
    });
    void upgradeSidebarLabelPatches({
      enabled: document.documentElement.hasAttribute("data-native-sidebar"),
    });
    upgradeSidebarNativeRasters({
      enabled: document.documentElement.hasAttribute("data-native-sidebar"),
    });
  }

  function update(next = {}) {
    state.channels = normalizeChannels(next.channels);
    state.clients = normalizeClients(next.clients);
    state.serverName = normalizeText(next.serverName, state.serverName);
    state.cid = normalizeId(next.cid ?? state.cid);
    state.serverId = normalizeId(next.serverId ?? state.serverId);
    state.address = normalizeText(next.address, state.address);
    state.connected = next.connected === undefined
      ? state.connected
      : Boolean(next.connected);
    migrateChannelBookmarks();
    state.identityId = normalizeId(next.identityId ?? state.identityId);
    state.inputMuted = next.inputMuted === undefined ? state.inputMuted : Boolean(next.inputMuted);
    state.outputMuted = next.outputMuted === undefined ? state.outputMuted : Boolean(next.outputMuted);
    state.inputHardware = next.inputHardware === undefined ? state.inputHardware : Boolean(next.inputHardware);
    state.outputHardware = next.outputHardware === undefined ? state.outputHardware : Boolean(next.outputHardware);
    state.sessions = normalizeSessions(next.sessions);
    state.serverHistory = readServerHistory();
    state.language = normalizeDirectoryLanguage(next.language);
    if (state.sessions.length === 0) {
      selectedSessionId = "";
      if (!selectedServerKey && state.connected) {
        selectedServerKey = serverAddressKey(state.address);
      }
    } else {
      selectedSessionId = state.sessions.find(session => session.selected)?.id || "";
    }
    persistCurrentServer();
    render();
  }

  function setCompactOpen(open) {
    host.dataset.open = String(Boolean(open));
    nodes.compactButton.setAttribute("aria-expanded", String(Boolean(open)));
    if (open) requestAnimationFrame(() => nodes.search.focus());
  }

  nodes.offlineToggle?.addEventListener("click", () => {
    const expanded = nodes.offlineList.hidden;
    nodes.offlineList.hidden = !expanded;
    nodes.offlineToggle.classList.toggle("collapsed", !expanded);
    nodes.offlineToggle.setAttribute("aria-expanded", String(expanded));
  });

  settingsButton.addEventListener("click", () => {
    layout?.dispatchEvent(new Event("tsweb-close-resource"));
  });
  for (const trigger of host.querySelectorAll('button[data-resource-label="setupChat"], .directory-setup-chat')) {
    trigger.addEventListener("click", () => {
      safeCall(navigate, "clients-panel");
      closeCompactPanel();
      openChatSetup({
        layout, language: state.language, icon, connect: openBookmarkedServer,
        discover: showDiscovery,
        openAccount: () => safeCall(openSettingsPage, { page: "account", trigger }),
      });
    });
  }

  nodes.compactButton.addEventListener("click", () => setCompactOpen(host.dataset.open !== "true"));
  nodes.closeButton.addEventListener("click", () => setCompactOpen(false));
  for (const tab of nodes.resourceTabs) {
    tab.addEventListener("click", () => {
      const stackId = tab.closest("[data-resource-stack]")?.dataset.resourceStack;
      if (stackId && tab.parentElement.querySelectorAll(".directory-resource-tab:not([hidden])").length === 1) {
        toggleResourceStack(stackId);
      } else {
        activateResourceSection(stackId, tab.dataset.resourceSection);
      }
    });
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const group = tab.closest("[data-resource-stack]");
      const tabs = [...group.querySelectorAll(".directory-resource-tab")].filter(tab => tab.getClientRects().length);
      const currentIndex = tabs.indexOf(tab);
      let nextIndex = currentIndex;
      if (event.key === "ArrowLeft") nextIndex = Math.max(0, currentIndex - 1);
      else if (event.key === "ArrowRight") nextIndex = Math.min(tabs.length - 1, currentIndex + 1);
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      const next = tabs[nextIndex];
      if (!next) return;
      event.preventDefault();
      activateResourceSection(group.dataset.resourceStack, next.dataset.resourceSection);
      next.focus();
    });
  }
  for (const expander of nodes.resourceExpanders) {
    expander.addEventListener("click", () => {
      toggleResourceStack(expander.dataset.resourceExpander);
    });
    expander.parentElement.addEventListener("click", event => {
      if (event.target === expander.parentElement) expander.click();
    });
  }
  function changeSearch(value) {
    clearTimeout(blurTimer);
    const previous = search;
    search = parseDirectorySearch(value, state.address);
    if (search.link && value.includes("?")) nodes.search.value = search.term;
    if (search.invalid && /[?@]/.test(value)) nodes.search.value = "";
    query = search.term.toLocaleLowerCase();
    if (search.term !== previous.term || search.link) publicEntries = [];
    selection = "";
    nodes.resultsSection.scrollTop = 0;
    renderResults();
  }

  function clearSearch() {
    nodes.search.value = "";
    changeSearch("");
  }

  let blurTimer;
  nodes.search.addEventListener("focus", () => clearTimeout(blurTimer));
  nodes.search.addEventListener("input", event => {
    if (!event.isComposing) changeSearch(nodes.search.value);
  });
  nodes.search.addEventListener("compositionend", () => changeSearch(nodes.search.value));
  nodes.search.addEventListener("keydown", event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      clearSearch();
      nodes.search.blur();
      return;
    }
    if (!["Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    const buttons = resultButtons();
    if (!buttons.length) return;
    event.preventDefault();
    event.stopPropagation();
    const index = buttons.findIndex(button => button.dataset.resultKey === selection);
    if (event.key === "Enter") {
      buttons[index]?.click();
      return;
    }
    const step = event.key === "ArrowDown" ? 1 : -1;
    highlightResult(buttons[(index + step + buttons.length) % buttons.length], true);
  });
  nodes.searchClear.addEventListener("click", () => {
    clearSearch();
    nodes.search.focus();
  });
  nodes.resultList.addEventListener("mousedown", event => {
    if (event.button === 0) event.preventDefault();
  });
  nodes.resultList.addEventListener("click", event => {
    if (!event.target.closest(".directory-result-open, .directory-member")) return;
    clearSearch();
    nodes.search.blur();
  });
  function leaveSearch() {
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      if (nodes.search.closest(".directory-search").contains(document.activeElement) ||
          nodes.resultsSection.contains(document.activeElement)) return;
      if (search.term || search.invalid) clearSearch();
    }, 100);
  }
  nodes.search.closest(".directory-search").addEventListener("focusout", leaveSearch);
  nodes.resultsSection.addEventListener("focusout", leaveSearch);
  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
    if (event.key !== "F3" && !((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f")) return;
    if (!host.getClientRects().length || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    if (!nodes.search.getClientRects().length) setCompactOpen(true);
    else nodes.search.select();
  });
  host.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || host.dataset.open !== "true") return;
    setCompactOpen(false);
    nodes.compactButton.focus();
  });

  nodes.createCommunity.addEventListener("click", () => {
    window.open("https://www.myteamspeak.com/communities", "_blank", "noopener,noreferrer");
  });

  const settingsDialog = document.querySelector("#settings-dialog");
  const settingsActivityVisible = () => Boolean(settingsDialog) && !settingsDialog.hidden;
  const savedActivitiesHeight = readActivitiesHeight();
  let autoActivitiesHeight = savedActivitiesHeight === 0;
  let activitiesHeight = savedActivitiesHeight || DEFAULT_ACTIVITIES_HEIGHT;
  let activitiesResize = null;

  function activitiesMaximumHeight() {
    const scrollRect = nodes.activities.getBoundingClientRect();
    const footerTop = nodes.footer.getBoundingClientRect().top;
    return Math.max(
      MIN_ACTIVITIES_HEIGHT,
      footerTop - scrollRect.top - 24,
    );
  }

  function syncSettingsSidebarPosition() {
    if (!settingsActivityVisible()) return;
    const rect = nodes.resizer.getBoundingClientRect();
    document.documentElement.style.setProperty(
      "--tsweb-settings-sidebar-top",
      `${rect.top + 3.52}px`,
    );
  }

  function applyActivitiesHeight(
    nextHeight,
    { persist = false, keepAuto = false } = {},
  ) {
    const maximum = activitiesMaximumHeight();
    const requested = Number.isFinite(nextHeight)
      ? nextHeight
      : activitiesHeight;
    autoActivitiesHeight = keepAuto
      || Math.abs(maximum - requested) <= ACTIVITIES_AUTO_SNAP;
    activitiesHeight = autoActivitiesHeight && !keepAuto
      ? maximum
      : Math.min(maximum, Math.max(MIN_ACTIVITIES_HEIGHT, requested));
    nodes.activities.style.height = `${activitiesHeight}px`;
    nodes.resizer.setAttribute("aria-valuemin", String(MIN_ACTIVITIES_HEIGHT));
    nodes.resizer.setAttribute("aria-valuemax", String(maximum));
    nodes.resizer.setAttribute("aria-valuenow", String(activitiesHeight));
    nodes.resizer.classList.toggle("tsv-resize-auto", autoActivitiesHeight);
    if (persist) writeActivitiesHeight(autoActivitiesHeight ? 0 : activitiesHeight);
    requestAnimationFrame(syncSettingsSidebarPosition);
  }

  function finishActivitiesResize(pointerId) {
    if (!activitiesResize || activitiesResize.pointerId !== pointerId) return;
    activitiesResize = null;
    host.dataset.resizingActivities = "false";
    writeActivitiesHeight(autoActivitiesHeight ? 0 : activitiesHeight);
  }

  nodes.resizer.addEventListener("pointerdown", (event) => {
    if (!settingsActivityVisible() || event.button !== 0) return;
    event.preventDefault();
    activitiesResize = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: nodes.activities.getBoundingClientRect().height,
    };
    nodes.resizer.setPointerCapture(event.pointerId);
    host.dataset.resizingActivities = "true";
  });
  nodes.resizer.addEventListener("pointermove", (event) => {
    if (!activitiesResize || activitiesResize.pointerId !== event.pointerId) return;
    applyActivitiesHeight(
      activitiesResize.startHeight + event.clientY - activitiesResize.startY,
    );
  });
  nodes.resizer.addEventListener("pointerup", (event) => {
    finishActivitiesResize(event.pointerId);
  });
  nodes.resizer.addEventListener("pointercancel", (event) => {
    finishActivitiesResize(event.pointerId);
  });
  nodes.resizer.addEventListener("keydown", (event) => {
    if (!settingsActivityVisible()) return;
    let target = activitiesHeight;
    if (event.key === "ArrowUp") target -= 8;
    else if (event.key === "ArrowDown") target += 8;
    else if (event.key === "Home") target = MIN_ACTIVITIES_HEIGHT;
    else if (event.key === "End") target = activitiesMaximumHeight();
    else return;
    event.preventDefault();
    applyActivitiesHeight(target, { persist: true });
  });

  function syncSettingsMode() {
    host.dataset.settingsOpen = String(settingsActivityVisible());
    render();
    if (settingsActivityVisible()) {
      layout?.dispatchEvent(new Event("tsweb-close-resource"));
      requestAnimationFrame(() => applyActivitiesHeight(
        activitiesHeight,
        { keepAuto: autoActivitiesHeight },
      ));
    }
  }
  if (settingsDialog) {
    new MutationObserver(syncSettingsMode).observe(settingsDialog, {
      attributes: true,
      attributeFilter: ["hidden", "data-settings-surface"],
    });
    syncSettingsMode();
  }
  window.addEventListener("resize", () => {
    if (settingsActivityVisible()) {
      applyActivitiesHeight(
        activitiesHeight,
        { keepAuto: autoActivitiesHeight },
      );
    }
  });
  syncSettingsMode();

  render();
  return { update, serverBookmarks };
}
