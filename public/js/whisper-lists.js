import { MAX_USER_WHISPER_LISTS, MAX_WHISPER_LISTS, isWhisperConflictListId } from "./whisper-sync.js";
import { readWhisperDropTargets } from "./whisper-drop-targets.js";
import {
  buildServerTargetEntries,
  createWhisperGroupMemory,
  groupFromWhisperMemory,
  rememberWhisperGroup,
} from "./whisper-selection-memory.js";
import { safeMediaUrl } from "./ts-details.js";

const STORAGE_KEY = "tsweb_whisper_lists_v1";
const STORE_VERSION = 1;
const DEFAULT_HOLD_KEY = Object.freeze({ code: "KeyY", shift: true });
const MAX_TARGETS_PER_LIST = 32;
const LIVE_PREVIEW_WARNING = Object.freeze({
  en: "Note: Live preview won't work, since the selected server is not the one in view.",
  zh: "注意：实时预览将不起作用，因为所选服务器不是查看中的服务器。",
});
const GROUP_TYPES = new Set(["serverGroup", "channelGroup", "channelCommander", "allClients"]);
const GROUP_RANGES = new Set([
  "allChannels",
  "currentChannel",
  "parentChannel",
  "allParentChannels",
  "channelFamily",
  "parentChannelFamily",
  "subChannels",
]);
const GROUP_ID_TYPES = new Set(["serverGroup", "channelGroup"]);
const DEFAULT_GROUP = Object.freeze({ groupType: "serverGroup", range: "allChannels", groupId: "0" });
const GROUP_TYPE_OPTIONS = Object.freeze([
  ["allClients", "All clients"],
  ["channelCommander", "Channel commander"],
  ["serverGroup", "Server group"],
  ["channelGroup", "Channel group"],
]);
export const WHISPER_GROUP_RANGE_VALUES = Object.freeze([
  "allChannels",
  "currentChannel",
  "subChannels",
  "parentChannel",
  "allParentChannels",
  "channelFamily",
  "parentChannelFamily",
]);
const RANGE_LABELS = Object.freeze({
  allChannels: "All channels",
  currentChannel: "Current channel",
  subChannels: "Subchannels",
  parentChannel: "Parent",
  allParentChannels: "All parent channels",
  channelFamily: "Current family",
  parentChannelFamily: "Full family",
});
const RANGE_OPTIONS = Object.freeze(
  WHISPER_GROUP_RANGE_VALUES.map(value => [value, RANGE_LABELS[value]]),
);

// These constants are only for translating persisted strings to the TS6 wire enums.
export const TS6_WHISPER_LIST_TYPE = Object.freeze({ list: 1, predefinedGroup: 2 });
export const TS6_WHISPER_GROUP_TYPE = Object.freeze({
  serverGroup: 0,
  channelGroup: 1,
  channelCommander: 2,
  allClients: 3,
});
export const TS6_WHISPER_GROUP_RANGE = Object.freeze({
  allChannels: 0,
  currentChannel: 1,
  parentChannel: 2,
  allParentChannels: 3,
  channelFamily: 4,
  parentChannelFamily: 5,
  subChannels: 6,
});
export const TS6_WHISPER_ENTRY_KIND = Object.freeze({ client: 1, channel: 2 });
const zh = {
  Back: "返回", "New Whisperlist": "新建密语列表", "All whisper lists": "所有密语列表",
  Name: "名称", "Hold to whisper": "按住说密语", "Whispering…": "正在说密语…",
  "release to stop": "松开停止", "Delete whisper list": "删除密语列表",
  Targets: "目标", "Clients and channels": "客户端和频道", Group: "组",
  "List type": "列表类型",
  "Target a group of clients/channels or a specific group.": "针对一组客户端/频道或特定的一组客户端。",
  "Select a whisper list to edit.": "选择要编辑的密语列表。",
  "Drag clients and channels from the server into this panel.": "将客户端从服务器拖放到此面板中。",
  "Empty list": "空列表",
  Remove: "移除",
  "Group type": "组类型", "Server group": "服务器组", "Channel group": "频道组",
  "Channel commander": "频道指挥官", "All clients": "所有客户端", Range: "目标频道",
  "All channels": "所有频道", "Current channel": "当前频道", "Parent channel": "父频道",
  "All parent channels": "所有父频道", "Channel family": "当前系列",
  "Parent channel family": "完整系列", Subchannels: "子频道",
  Parent: "父项",
  "Select the target group type.": "选择目标组类型。",
  "Target server": "目标服务器",
  "Select the server whose groups should be used.": "选择应从哪个服务器获取组。",
  "Note: Live preview won't work, since the selected server is not the one in view.": "注意：实时预览将不起作用，因为所选服务器不是查看中的服务器。",
  "No server selected": "未选择服务器",
  "Target channel group": "目标频道组",
  "Target server group": "目标服务器组",
  "Select the target channel group.": "选择目标频道组",
  "Select the target server group.": "选择目标服务器组",
  None: "无",
  "Loading groups…": "正在加载组…",
  "Group catalog unavailable.": "无法读取组目录。",
  "Target channels": "目标频道",
  "Select the target channel scope.": "选择目标频道。",
  "No selectable groups": "没有可选择的组",
  "Group ID": "组 ID", "Apply target": "应用目标", "No targets": "没有目标",
  "Select clients or channels in the server tree, then add them to this list.": "在服务器树中选择客户端或频道,然后将其添加到该列表。",
  "Group ID is required": "需要组 ID",
  "Group catalog unavailable. Enter the numeric group ID.": "无法读取组目录,请输入数字组 ID。",
  "Group target saved": "组目标已保存",
  "Select an option": "选择一个选项",
  "Connect to TeamSpeak before whispering": "请先连接 TeamSpeak 再说密语",
  "This whisper group belongs to another server": "该密语组属于另一台服务器",
  "Select a server or channel group before whispering": "请先选择服务器组或频道组再说密语",
};

function randomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `whisper-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function cleanText(value, fallback = "") {
  return typeof value === "string" ? value.trim().slice(0, 256) || fallback : fallback;
}

function cleanId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 512 ? value : "";
}

function clone(value) {
  return structuredClone(value);
}

function targetKey(target) {
  if (target.kind === "client") return `client:${target.serverUid ?? ""}:${target.uid}`;
  if (target.kind === "channel") return `channel:${target.serverUid ?? ""}:${target.path || target.channelId}`;
  return `group:${target.serverUid ?? ""}:${target.groupType}:${target.groupId}:${target.range}`;
}

function compareWhisperListNames(left, right) {
  const leftName = String(left?.name || "");
  const rightName = String(right?.name || "");
  return leftName < rightName ? -1 : leftName > rightName ? 1 : 0;
}

export function resolveWhisperListSelectionId(lists, currentId, { selectFirst = false } = {}) {
  if (currentId && lists.some(list => list.id === currentId)) return currentId;
  if (!selectFirst) return null;
  return [...lists].sort(compareWhisperListNames)[0]?.id ?? null;
}

export function whisperGroupTargetFailure(target, currentServerUid) {
  if (!target || !GROUP_ID_TYPES.has(target.groupType)) return "";
  if (!cleanId(currentServerUid)) return "serverUnavailable";
  if (!cleanId(target.serverUid) || target.serverUid !== currentServerUid) return "serverMismatch";
  if (!cleanId(target.groupId) || target.groupId === "0") return "groupMissing";
  return "";
}

function listTargetMode(list) {
  if (list?.targetMode === "group" || list?.targetMode === "list") return list.targetMode;
  return list?.targets?.some(target => target.kind === "group") ? "group" : "list";
}

function normalizeGroupTarget(raw, idFactory) {
  if (!raw || typeof raw !== "object") return null;
  const groupType = cleanText(raw.groupType, "");
  const range = cleanText(raw.range, "");
  const serverUid = cleanId(raw.serverUid);
  if (!GROUP_TYPES.has(groupType) || !GROUP_RANGES.has(range) || !serverUid) return null;
  const groupId = GROUP_ID_TYPES.has(groupType) ? (cleanId(raw.groupId) || "0") : "";
  if (GROUP_ID_TYPES.has(groupType) && !/^(?:0|[1-9]\d{0,19})$/.test(groupId)) return null;
  return {
    id: cleanId(raw.id) || idFactory(),
    kind: "group",
    groupType,
    range,
    groupId,
    name: cleanText(raw.name, groupId === "0" ? "None" : groupType),
    serverUid,
    serverName: cleanText(raw.serverName, ""),
  };
}

function normalizeTarget(raw, idFactory) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.kind === "client") {
    const uid = cleanId(raw.uid);
    if (!uid) return null;
    return {
      id: cleanId(raw.id) || idFactory(),
      kind: "client",
      uid,
      name: cleanText(raw.name, uid),
      serverUid: cleanId(raw.serverUid),
    };
  }
  if (raw.kind === "channel") {
    const channelId = cleanId(raw.channelId);
    if (!/^[1-9]\d{0,19}$/.test(channelId)) return null;
    return {
      id: cleanId(raw.id) || idFactory(),
      kind: "channel",
      channelId,
      name: cleanText(raw.name, channelId),
      path: cleanText(raw.path, ""),
      serverUid: cleanId(raw.serverUid),
    };
  }
  if (raw.kind === "group") return normalizeGroupTarget(raw, idFactory);
  return null;
}

function normalizeList(raw, idFactory, now) {
  if (!raw || typeof raw !== "object") return null;
  const targets = [];
  const seen = new Set();
  let hasGroup = false;
  if (Array.isArray(raw.targets)) {
    for (const value of raw.targets) {
      const target = normalizeTarget(value, idFactory);
      if (!target || seen.has(targetKey(target))) continue;
      if (target.kind === "group") {
        if (hasGroup) continue;
        hasGroup = true;
      }
      seen.add(targetKey(target));
      targets.push(target);
      if (targets.length >= MAX_TARGETS_PER_LIST) break;
    }
  }
  const targetMode = raw.targetMode === "group" || raw.targetMode === "list"
    ? raw.targetMode
    : hasGroup ? "group" : "list";
  return {
    id: cleanId(raw.id) || idFactory(),
    name: cleanText(raw.name, "New Whisperlist"),
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
    ...(raw.targetMode === "group" || raw.targetMode === "list"
      ? { targetMode }
      : {}),
    targets,
  };
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class WhisperListStore {
  #storage;
  #storageKey;
  #idFactory;
  #now;
  #lists;
  #listeners = new Set();

  constructor({ storage = defaultStorage(), storageKey = STORAGE_KEY, idFactory = randomId, now = () => Date.now() } = {}) {
    this.#storage = storage;
    this.#storageKey = storageKey;
    this.#idFactory = idFactory;
    this.#now = now;
    this.#lists = this.#load();
  }

  getLists() {
    return this.#lists.map(clone);
  }

  getList(id) {
    const list = this.#lists.find(item => item.id === id);
    return list ? clone(list) : null;
  }

  replaceLists(lists) {
    const now = this.#now();
    const ids = new Set();
    const normalized = [];
    for (const value of lists) {
      const list = normalizeList(value, this.#idFactory, now);
      if (!list || ids.has(list.id)) continue;
      ids.add(list.id);
      normalized.push(list);
      if (normalized.length >= MAX_WHISPER_LISTS) break;
    }
    this.#commit(normalized);
  }

  nextWhisperListName(baseName) {
    const base = cleanText(baseName, "New Whisperlist");
    const names = new Set(this.#lists.map(list => list.name));
    let name = base;
    let suffix = 1;
    while (names.has(name)) {
      name = `${base} (${suffix})`;
      suffix += 1;
    }
    return name;
  }

  create(name, selection = null) {
    if (this.#lists.filter(list => !isWhisperConflictListId(list.id)).length >= MAX_USER_WHISPER_LISTS) {
      throw new Error(`At most ${MAX_USER_WHISPER_LISTS} user whisper lists are supported`);
    }
    if (this.#lists.length >= MAX_WHISPER_LISTS) {
      throw new Error(`At most ${MAX_WHISPER_LISTS} synchronized whisper lists are supported`);
    }
    const now = this.#now();
    const list = {
      id: this.#idFactory(),
      name: this.nextWhisperListName(name),
      createdAt: now,
      updatedAt: now,
      targetMode: selection?.group ? "group" : "list",
      targets: [],
    };
    if (selection) this.#applySelection(list, selection);
    this.#commit([...this.#lists, list]);
    return clone(list);
  }

  rename(id, name) {
    const next = cleanText(name);
    if (!next) throw new Error("A whisper list needs a name");
    return this.#update(id, list => ({ ...list, name: next, updatedAt: this.#now() }));
  }

  remove(id) {
    const next = this.#lists.filter(list => list.id !== id);
    if (next.length === this.#lists.length) return false;
    this.#commit(next);
    return true;
  }

  addSelection(id, selection) {
    return this.#update(id, list => {
      const copy = { ...list, targets: list.targets.map(clone) };
      this.#applySelection(copy, selection);
      return { ...copy, updatedAt: this.#now() };
    });
  }

  removeTarget(listId, targetId) {
    return this.#update(listId, list => ({
      ...list,
      updatedAt: this.#now(),
      targets: list.targets.filter(target => target.id !== targetId),
    }));
  }

  setTargetMode(id, targetMode) {
    if (targetMode !== "list" && targetMode !== "group") {
      throw new Error("Invalid whisper list type");
    }
    return this.#update(id, list => ({
      ...list,
      targetMode,
      updatedAt: this.#now(),
    }));
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    listener(this.getLists());
    return () => this.#listeners.delete(listener);
  }

  #load() {
    if (!this.#storage) return [];
    let raw;
    try {
      raw = JSON.parse(this.#storage.getItem(this.#storageKey) || "null");
    } catch {
      return [];
    }
    if (!raw || raw.version !== STORE_VERSION || !Array.isArray(raw.lists)) return [];
    const lists = [];
    const listIds = new Set();
    for (const value of raw.lists) {
      const list = normalizeList(value, this.#idFactory, this.#now());
      if (!list || listIds.has(list.id)) continue;
      listIds.add(list.id);
      lists.push(list);
      if (lists.length >= MAX_WHISPER_LISTS) break;
    }
    return lists;
  }

  #commit(next) {
    if (this.#storage) {
      this.#storage.setItem(this.#storageKey, JSON.stringify({ version: STORE_VERSION, lists: next }));
    }
    this.#lists = next;
    const snapshot = this.getLists();
    for (const listener of this.#listeners) listener(snapshot);
  }

  #update(id, transform) {
    const index = this.#lists.findIndex(list => list.id === id);
    if (index < 0) throw new Error("Whisper list not found");
    const updated = transform(clone(this.#lists[index]));
    const next = this.#lists.slice();
    next[index] = updated;
    this.#commit(next);
    return clone(updated);
  }

  #applySelection(list, selection) {
    if (selection?.group) {
      const group = normalizeGroupTarget({ ...selection.group, kind: "group" }, this.#idFactory);
      if (group) {
        list.targets = [
          ...list.targets.filter(target => target.kind !== "group"),
          group,
        ];
        list.targetMode = "group";
      }
      return;
    }
    const incoming = [];
    for (const source of selection?.targets ?? []) {
      incoming.push(normalizeTarget(source, this.#idFactory));
    }
    for (const source of selection?.clients ?? []) {
      incoming.push(normalizeTarget({ ...source, kind: "client" }, this.#idFactory));
    }
    for (const source of selection?.channels ?? []) {
      incoming.push(normalizeTarget({ ...source, kind: "channel" }, this.#idFactory));
    }
    if (incoming.some(Boolean)) list.targetMode = "list";
    const present = new Map(list.targets.map(target => [targetKey(target), target]));
    for (const target of incoming) {
      if (!target) continue;
      const key = targetKey(target);
      const existing = present.get(key);
      if (existing) {
        existing.name = target.name;
        if (target.kind === "channel" && existing.kind === "channel") {
          existing.channelId = target.channelId;
          existing.serverUid = target.serverUid || existing.serverUid;
        }
        continue;
      }
      if (list.targets.length >= MAX_TARGETS_PER_LIST) continue;
      present.set(key, target);
      list.targets.push(target);
    }
  }
}

function icon(symbol) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("tsv-icon", "whisper-list-icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `/ts-icons.svg#${symbol}`);
  svg.append(use);
  return svg;
}

function isChineseLanguage(language) {
  return String(language || "").toLowerCase().startsWith("zh");
}

function isTypingTarget(target) {
  if (!(target instanceof Element)) return false;
  return target.matches("input, textarea, select, [contenteditable='true'], [role='textbox']");
}

function safeSelection(value) {
  return {
    clients: Array.isArray(value?.clients) ? value.clients : [],
    channels: Array.isArray(value?.channels) ? value.channels : [],
  };
}

function normalizeGroupCatalogEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = cleanId(raw.id);
  if (!/^[1-9]\d{0,19}$/.test(id)) return null;
  const type = Number(raw.type);
  const iconId = Number(raw.iconId);
  const sortId = typeof raw.sortId === "string" && /^\d{1,20}$/.test(raw.sortId)
    ? raw.sortId
    : "";
  return {
    id,
    name: cleanText(raw.name, id),
    ...(Number.isInteger(type) ? { type } : {}),
    ...(Number.isInteger(iconId) && iconId >= -0x8000_0000 && iconId <= 0xffff_ffff
      ? { iconId }
      : {}),
    ...(sortId ? { sortId } : {}),
    ...(typeof raw.iconUrl === "string" && raw.iconUrl
      ? { iconUrl: raw.iconUrl }
      : {}),
  };
}

export function normalizeGroupCatalog(value) {
  const normalize = entries => {
    const seen = new Set();
    const result = [];
    for (const value of Array.isArray(entries) ? entries : []) {
      const entry = normalizeGroupCatalogEntry(value);
      if (
        !entry ||
        entry.type === 0 ||
        entry.type === 2 ||
        seen.has(entry.id)
      ) continue;
      seen.add(entry.id);
      result.push(entry);
    }
    return result;
  };
  return {
    server: normalize(value?.server),
    channel: normalize(value?.channel),
  };
}

function beginWhisperGroup(target) {
  const group = {
    kind: target.groupType,
    range: target.range,
  };
  if (target.groupId) group.targetId = target.groupId;
  return group;
}

function optionLabel(options, value) {
  return options.find(([candidate]) => candidate === value)?.[1] ?? value;
}

export class WhisperListsUi {
  #store;
  #options;
  #selection = { clients: [], channels: [] };
  #lists = [];
  #selectedId = null;
  #mode = "menu";
  #anchor = null;
  #embedded = false;
  #pointerId = null;
  #holdToken = 0;
  #holdRequested = false;
  #active = false;
  #holdButton = null;
  #targetMode = "list";
  #groupDraft = { ...DEFAULT_GROUP };
  #groupCatalog = { server: [], channel: [] };
  #groupCatalogToken = 0;
  #groupCatalogLoading = false;
  #groupCatalogFailed = false;
  #lastSelectedGroups = null;
  #originalServerAndGroup = null;
  #originalGroupType = "";
  #choiceMenu = null;
  #choiceAnchor = null;
  #choiceReturnFocus = null;
  #editorStatus = "";
  #unsubscribe;
  #keyDown = event => this.#onKeyDown(event);
  #keyUp = event => this.#onKeyUp(event);
  #windowDown = event => {
    if (this.#choiceMenu && !this.#choiceMenu.hidden) {
      if (this.#choiceMenu.contains(event.target)) return;
      if (this.#choiceAnchor instanceof Node && this.#choiceAnchor.contains(event.target)) return;
      this.#closeChoiceMenu(true);
    }
    if (this.element.hidden || this.#embedded) return;
    if (event.target instanceof Node && this.element.contains(event.target)) return;
    if (this.#anchor instanceof Node && this.#anchor.contains(event.target)) return;
    this.close();
  };
  #windowBlur = () => this.#releaseHold();
  #windowChange = event => {
    if (this.#choiceMenu?.contains(event.target)) return;
    this.#closeChoiceMenu(false);
    // Tree refreshes can emit a scroll event while a whisper hold is active.
    // Keep the hold anchored until pointerup instead of canceling transmission.
    if (this.#holdRequested || this.#active) return;
    if (!this.element.hidden && !this.#embedded) this.close();
  };

  element;
  menu;

  constructor(options = {}) {
    this.#store = options.store instanceof WhisperListStore
      ? options.store
      : new WhisperListStore({ storage: options.storage, storageKey: options.storageKey });
    this.#options = {
      getSelection: () => this.#selection,
      beginWhisper: async () => false,
      endWhisper: () => {},
      onBack: null,
      onError: null,
      readGroups: null,
      resolveWhisperTargets: null,
      previewEnabled: null,
      onPreview: null,
      holdKey: DEFAULT_HOLD_KEY,
      ...options,
    };
    this.element = document.createElement("div");
    this.element.className = "ts-whisper-lists-popover";
    this.element.hidden = true;
    this.element.setAttribute("data-whisper-lists", "");
    this.menu = document.createElement("div");
    this.menu.className = "ts-whisper-menu";
    this.menu.setAttribute("role", "menu");
    this.menu.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.close();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const items = [...this.menu.querySelectorAll('[role="menuitem"]')];
        const current = items.indexOf(document.activeElement);
        if (current < 0) return;
        event.preventDefault();
        items[(current + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
      }
    });
    this.element.append(this.menu);
    this.#unsubscribe = this.#store.subscribe(lists => {
      this.#lists = lists;
      const selectFirst = this.#embedded || this.#mode === "editor";
      this.#selectedId = resolveWhisperListSelectionId(this.#lists, this.#selectedId, {
        selectFirst,
      });
      const selected = this.#lists.find(list => list.id === this.#selectedId);
      if (selected && selectFirst) this.#loadGroupDraft(selected);
      this.#render();
    });
    window.addEventListener("pointerdown", this.#windowDown, true);
    window.addEventListener("keydown", this.#keyDown);
    window.addEventListener("keyup", this.#keyUp);
    window.addEventListener("blur", this.#windowBlur);
    window.addEventListener("resize", this.#windowChange);
    window.addEventListener("scroll", this.#windowChange, true);
  }

  open(anchor, selection = undefined) {
    if (selection !== undefined) this.setSelection(selection);
    const source = this.#options.getSelection();
    this.#selection = safeSelection(source);
    this.#anchor = anchor ?? null;
    this.#mode = "menu";
    this.element.hidden = false;
    this.#render();
    this.#position();
    this.menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }

  openList(anchor, id) {
    this.open(anchor, { clients: [], channels: [] });
    this.#showEditor(id);
  }

  close() {
    const restore = this.element.contains(document.activeElement) ? this.#anchor : null;
    this.#releaseHold();
    this.element.hidden = true;
    this.#anchor = null;
    this.#emitPreview();
    if (restore instanceof HTMLElement && restore.isConnected) restore.focus({ preventScroll: true });
  }

  toggle(anchor, selection = undefined) {
    if (this.element.hidden) this.open(anchor, selection);
    else this.close();
  }

  cancelHold() {
    if (!this.#holdRequested && !this.#active && this.#pointerId === null) return;
    this.#holdToken += 1;
    this.#pointerId = null;
    this.#holdRequested = false;
    this.#active = false;
    this.#updateHoldButton();
  }

  setSelection(selection) {
    this.#selection = safeSelection(selection);
    if (!this.element.hidden) this.#render();
  }

  mountEmbedded(container, id = null) {
    if (!(container instanceof Element)) return;
    this.#embedded = true;
    this.#anchor = null;
    this.element.hidden = false;
    this.element.classList.add("is-embedded");
    if (this.element.parentElement !== container) container.replaceChildren(this.element);
    this.#selectedId = resolveWhisperListSelectionId(this.#lists, id, { selectFirst: true });
    const selected = this.#lists.find(list => list.id === this.#selectedId) || null;
    this.#mode = "editor";
    if (selected) this.#loadGroupDraft(selected);
    this.#render();
  }

  selectEmbeddedList(id) {
    if (!this.#embedded || !this.#lists.some(list => list.id === id)) return;
    this.#selectedId = id;
    this.#mode = "editor";
    const list = this.#lists.find(item => item.id === id);
    if (list) this.#loadGroupDraft(list);
    this.#render();
  }

  unmountEmbedded() {
    if (!this.#embedded) return;
    this.#releaseHold();
    this.#closeChoiceMenu(false);
    this.#embedded = false;
    this.element.classList.remove("is-embedded");
    this.menu.classList.add("ts-whisper-menu");
    this.element.hidden = true;
    document.body.append(this.element);
  }

  getLists() {
    return this.#store.getLists();
  }

  destroy() {
    this.close();
    this.#closeChoiceMenu(false);
    this.#unsubscribe?.();
    window.removeEventListener("pointerdown", this.#windowDown, true);
    window.removeEventListener("keydown", this.#keyDown);
    window.removeEventListener("keyup", this.#keyUp);
    window.removeEventListener("blur", this.#windowBlur);
    window.removeEventListener("resize", this.#windowChange);
    window.removeEventListener("scroll", this.#windowChange, true);
    this.element.remove();
  }

  #render() {
    this.menu.replaceChildren();
    if (this.#embedded) {
      this.#renderEmbeddedEditor();
      return;
    }
    this.menu.classList.add("ts-whisper-menu");
    this.element.classList.toggle("is-editor", this.#mode === "editor");
    if (this.#mode === "menu") this.#renderMenu();
    else this.#renderEditor();
    this.#emitPreview();
  }

  #emitPreview() {
    if (this.#embedded || typeof this.#options.onPreview !== "function") return;
    const list = this.#lists.find(item => item.id === this.#selectedId) || null;
    this.#options.onPreview({
      enabled: this.#options.previewEnabled?.() !== false,
      visible: !this.element.hidden && this.#mode === "editor" && Boolean(list),
      listId: list?.id || null,
      lists: this.#lists,
    });
  }

  #renderMenu() {
    this.menu.classList.remove("ts-whisper-editor");
    this.menu.append(this.#menuButton("navigation_back", "Back", () => {
      if (typeof this.#options.onBack === "function") this.#options.onBack();
      else this.close();
    }));
    this.menu.append(this.#menuButton("add", "New Whisperlist", () => {
      try {
        const list = this.#store.create(this.#text("New Whisperlist"), this.#selection);
        this.#showEditor(list.id);
      } catch (error) {
        this.#report(error);
      }
    }, "constructive"));
    const lists = [...this.#lists].sort(compareWhisperListNames);
    for (const list of lists) {
      this.menu.append(this.#menuButton("whispers", list.name, () => {
        try {
          const hasSelection = this.#selection.clients.length + this.#selection.channels.length > 0;
          if (hasSelection) this.#store.addSelection(list.id, this.#selection);
          this.#showEditor(list.id);
        } catch (error) {
          this.#report(error);
        }
      }, list.id === this.#selectedId ? "selected" : "", false));
    }
    this.#position();
  }

  #loadGroupDraft(list) {
    const group = list?.targets.find(target => target.kind === "group") || null;
    this.#targetMode = listTargetMode(list);
    this.#groupDraft = group
      ? {
          groupType: group.groupType,
          range: group.range,
          groupId: group.groupId,
          name: group.name,
          serverUid: group.serverUid,
          serverName: group.serverName,
        }
      : { ...DEFAULT_GROUP };
    if (group) {
      this.#originalServerAndGroup = {
        serverUid: group.serverUid,
        serverName: group.serverName,
        groupType: group.groupType,
        groupId: group.groupId,
        name: group.name,
      };
      this.#originalGroupType = group.groupType;
      this.#lastSelectedGroups = GROUP_ID_TYPES.has(group.groupType)
        ? rememberWhisperGroup(group)
        : createWhisperGroupMemory(group.serverUid);
    } else {
      this.#originalServerAndGroup = null;
      this.#originalGroupType = "";
      this.#lastSelectedGroups = null;
    }
  }

  #renderEmbeddedEditor() {
    this.menu.classList.add("ts-whisper-editor", "is-embedded-editor");
    this.menu.classList.remove("ts-whisper-menu");
    this.menu.removeAttribute("role");
    const list = this.#lists.find(item => item.id === this.#selectedId);
    if (!list) {
      const empty = document.createElement("p");
      empty.className = "ts-card-subtitle";
      empty.textContent = this.#text("Select a whisper list to edit.");
      this.menu.append(empty);
      return;
    }

    const container = document.createElement("div");
    container.className = "ts-card-setting-container";
    container.append(this.#embeddedTypeRow(list));
    if (listTargetMode(list) === "group") {
      container.append(...this.#embeddedGroupRows(list));
    } else {
      container.append(this.#embeddedListTargets(list));
    }
    this.menu.append(container);
  }

  #embeddedTypeRow(list) {
    const groupMode = listTargetMode(list) === "group";
    const row = document.createElement("div");
    row.className = "tsv-mar-b";
    const flex = document.createElement("div");
    flex.className = "tsv-flex-row tsv-flex-wrap tsv-flex-shrink v-center";
    const copy = document.createElement("div");
    copy.className = "tsv-flex-column-center tsv-pad-r tsv-flex-basis-120-grow";
    const label = document.createElement("label");
    label.textContent = this.#text("List type");
    const info = document.createElement("span");
    info.className = "ts-card-subtitle";
    info.textContent = this.#text("Target a group of clients/channels or a specific group.");
    copy.append(label, info);

    const currentMode = groupMode ? "group" : "list";
    const control = this.#segmentedControl({
      id: "whisperReceiveMode",
      className: "settings-whisper-type-control",
      value: currentMode,
      segments: [
        { id: "list", name: "Clients and channels", symbol: "modeServerCompact" },
        { id: "group", name: "Group", symbol: "modeServerPermissions" },
      ],
      onChange: value => {
        if (value === currentMode) return;
        try {
          this.#setEmbeddedListType(list, value);
        } catch (error) {
          this.#report(error);
        }
      },
    });
    flex.append(copy, control);
    row.append(flex);
    return row;
  }

  #embeddedListTargets(list) {
    const targets = list.targets.filter(target => target.kind === "client" || target.kind === "channel");
    const wrapper = document.createElement("div");
    wrapper.className = "settings-whisper-dropzone";
    const hint = document.createElement("p");
    hint.className = "ts-card-subtitle muted ts-italic";
    hint.textContent = this.#text("Drag clients and channels from the server into this panel.");
    const entries = document.createElement("ul");
    entries.className = "tsv-flex-grow tsv-no-padding tsv-pad-v tsv-whisper-entry-list";
    if (!targets.length) {
      entries.append(this.#contentItemCell("", this.#text("Empty list"), "empty", { muted: true }));
    } else {
      for (const target of targets) {
        const cell = this.#contentItemCell(
          target.kind === "channel" ? "channel" : "contacts",
          target.name,
          target.id,
        );
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "tsv-button tsv-button-plain tsv-action-subtle is-destructive tsv-button-has-image";
        remove.append(icon("remove"));
        remove.setAttribute("aria-label", `${this.#text("Remove")} ${target.name}`);
        remove.addEventListener("click", () => {
          this.#releaseHold();
          this.#store.removeTarget(list.id, target.id);
        });
        cell.querySelector(".tsv-item-accessory")?.append(remove);
        entries.append(cell);
      }
    }
    wrapper.append(hint, entries);

    let dragDepth = 0;
    const validDrag = event => {
      const types = Array.from(event.dataTransfer?.types || []);
      return types.includes("x-ts-client-id") || types.includes("x-ts-channel-id");
    };
    wrapper.addEventListener("dragenter", event => {
      if (!validDrag(event)) return;
      event.preventDefault();
      dragDepth += 1;
      wrapper.classList.add("dropzone");
    });
    wrapper.addEventListener("dragover", event => {
      if (!validDrag(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    });
    wrapper.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) wrapper.classList.remove("dropzone");
    });
    wrapper.addEventListener("drop", event => {
      event.preventDefault();
      dragDepth = 0;
      wrapper.classList.remove("dropzone");
      if (!validDrag(event)) return;
      try {
        this.#addDropTargets(list.id, event.dataTransfer);
      } catch (error) {
        this.#report(error);
      }
    });
    return wrapper;
  }

  #embeddedGroupRows(list) {
    const rows = [];
    const group = list.targets.find(target => target.kind === "group") || {
      ...DEFAULT_GROUP,
      serverUid: this.#options.serverUid?.() || "",
      name: "",
    };
    const saveGroup = patch => {
      try {
        const groupType = patch.groupType ?? group.groupType;
        const serverUid = cleanId(patch.serverUid ?? group.serverUid ?? this.#options.serverUid?.());
        if (!serverUid) throw new Error(this.#text("Connect to TeamSpeak to select a whisper group"));
        const groupId = GROUP_ID_TYPES.has(groupType) ? (patch.groupId ?? group.groupId ?? "0") : "";
        const currentServerUid = cleanId(this.#options.serverUid?.());
        const serverName = patch.serverName ??
          group.serverName ??
          (serverUid === currentServerUid ? this.#options.serverName?.() : "") ??
          "";
        const next = {
          kind: "group",
          groupType,
          range: patch.range ?? group.range ?? DEFAULT_GROUP.range,
          groupId,
          name: patch.name ?? group.name ?? optionLabel(GROUP_TYPE_OPTIONS, groupType),
          serverUid,
          serverName,
        };
        this.#store.addSelection(list.id, { group: next });
        this.#groupDraft = {
          groupType,
          range: next.range,
          groupId,
          name: next.name,
          serverUid,
          serverName,
        };
        if (GROUP_ID_TYPES.has(groupType)) {
          this.#lastSelectedGroups = rememberWhisperGroup(
            next,
            this.#lastSelectedGroups,
          );
        }
        this.#render();
      } catch (error) {
        this.#report(error);
      }
    };

    rows.push(this.#embeddedChoiceRow(
      "Group type",
      "Select the target group type.",
      GROUP_TYPE_OPTIONS,
      group.groupType,
      value => {
        const targetServerUid = group.serverUid || this.#options.serverUid?.();
        const targetMemory = this.#lastSelectedGroups?.serverUid === targetServerUid
          ? { ...this.#lastSelectedGroups }
          : createWhisperGroupMemory(targetServerUid);
        const remembered = groupFromWhisperMemory({
          memory: targetMemory,
          original: this.#originalServerAndGroup,
          serverUid: targetServerUid,
          groupType: value,
        });
        this.#lastSelectedGroups = rememberWhisperGroup({
          serverUid: targetServerUid,
          groupType: value,
          groupId: remembered.groupId,
          name: remembered.name,
        }, targetMemory);
        saveGroup({
          groupType: value,
          groupId: remembered.groupId,
          name: remembered.name || this.#text("None"),
          range: "allChannels",
          serverUid: targetServerUid,
          serverName: group.serverName || this.#options.serverName?.(),
        });
        if (GROUP_ID_TYPES.has(value)) void this.#readGroups(list.id);
      },
    ));

    if (GROUP_ID_TYPES.has(group.groupType)) {
      const serverEntries = this.#serverTargetEntries(group);
      const selectedServer = serverEntries.find(entry => entry.id === group.serverUid) || serverEntries[0];
      const targetServerRow = this.#embeddedCellRow(
        "Target server",
        "Select the server whose groups should be used.",
        "server",
        selectedServer?.name || this.#text("No server selected"),
        cell => this.#openChoiceMenu(
          cell,
          serverEntries,
          group.serverUid,
          entry => this.#selectTargetServer(list, group, entry),
        ),
      );
      const currentServerUid = cleanId(this.#options.serverUid?.());
      if (
        currentServerUid &&
        selectedServer?.id !== currentServerUid &&
        !this.#options.isFullscreen?.()
      ) {
        targetServerRow.append(this.#livePreviewTargetWarning());
      }
      rows.push(targetServerRow);

      const entries = this.#groupCatalog[group.groupType === "serverGroup" ? "server" : "channel"];
      const selectedEntry = entries.find(entry => entry.id === group.groupId);
      const selectedName = selectedEntry?.name || this.#text("None");
      const selectedIcon = selectedEntry?.iconUrl ? safeMediaUrl(selectedEntry.iconUrl) : "";
      rows.push(this.#embeddedCellRow(
        group.groupType === "channelGroup" ? "Target channel group" : "Target server group",
        group.groupType === "channelGroup"
          ? "Select the target channel group."
          : "Select the target server group.",
        selectedEntry?.iconId ? "modeServerPermissions" : group.groupId !== "0" ? "modeServerPermissions" : "empty",
        selectedName,
        cell => this.#openGroupChoice(list, entries, group, saveGroup, cell),
        { imageUrl: selectedIcon },
      ));
      if (this.#groupCatalogLoading) {
        rows.push(this.#embeddedStatus(this.#text("Loading groups…")));
      } else if (this.#groupCatalogFailed) {
        rows.push(this.#embeddedStatus(this.#text("Group catalog unavailable.")));
      }
    }

    rows.push(this.#embeddedChoiceRow(
      "Target channels",
      "Select the target channel scope.",
      RANGE_OPTIONS,
      group.range,
      value => saveGroup({ range: value }),
    ));
    return rows;
  }

  #embeddedChoiceRow(label, infoText, options, value, onChange) {
    const row = document.createElement("div");
    row.className = "tsv-mar-b";
    const flex = document.createElement("div");
    flex.className = "tsv-flex-row tsv-flex-wrap tsv-flex-shrink v-center";
    const copy = document.createElement("div");
    copy.className = "tsv-flex-column-center tsv-pad-r tsv-flex-basis-120-grow";
    const caption = document.createElement("label");
    caption.textContent = this.#text(label);
    const info = document.createElement("span");
    info.className = "ts-card-subtitle";
    info.textContent = this.#text(infoText);
    copy.append(caption, info);
    const symbolFor = optionValue => {
      if (label !== "Group type") return "groups";
      if (optionValue === "serverGroup") return "bookmarks";
      if (optionValue === "channelGroup") return "channel";
      if (optionValue === "channelCommander") return "channelCommander";
      return "groups";
    };
    const control = this.#segmentedControl({
      value,
      segments: options.map(([optionValue, optionName]) => ({
        id: optionValue,
        name: optionName,
        symbol: symbolFor(optionValue),
        className: optionValue === "channelCommander" ? "channel-commander" : "",
      })),
      onChange,
    });
    flex.append(copy, control);
    row.append(flex);
    return row;
  }

  #segmentedControl({ id = "", className = "", segments, value, onChange }) {
    const control = document.createElement("div");
    control.className = `tsv-segmented-control tsv-mar-v settings-segmented settings-whisper-native-segments ${className}`.trim();
    if (id) control.id = id;
    const normalized = segments.map(segment => ({
      ...segment,
      name: this.#text(segment.name),
    }));
    const selectedIndex = Math.max(
      0,
      normalized.findIndex(segment => segment.id === value),
    );
    const selected = normalized[selectedIndex];
    const active = document.createElement("div");
    active.className = "tsv-segmented-button tsv-action settings-segment active";
    if (selected.className) active.classList.add(selected.className);
    if (selected.symbol) active.append(icon(selected.symbol));
    active.append(Object.assign(document.createElement("span"), {
      className: "tsv-title-with-image",
      textContent: selected.name,
    }));
    active.title = selected.name;

    const reveal = document.createElement("div");
    reveal.className = "tsv-segmented-button tsv-action settings-segment tsv-segment-control-reveal";
    reveal.append(icon("chevron"));
    const open = () => {
      const ordered = selectedIndex > 0
        ? [
            normalized[selectedIndex],
            ...normalized.slice(0, selectedIndex),
            ...normalized.slice(selectedIndex + 1),
          ]
        : normalized;
      this.#openChoiceMenu(
        reveal,
        ordered.map(segment => ({
          ...segment,
          active: segment.id === selected.id,
        })),
        selected.id,
        entry => {
          if (entry.id === selected.id) return;
          onChange(entry.id);
        },
      );
    };
    active.addEventListener("click", open);
    reveal.addEventListener("click", open);
    control.append(active, reveal);
    return control;
  }

  #serverTargetEntries(group) {
    const supplied = this.#options.getServers?.() ?? this.#options.servers?.() ?? [];
    const servers = Array.isArray(supplied) ? [...supplied] : [];
    if (!servers.length) {
      const currentUid = cleanId(this.#options.serverUid?.());
      if (currentUid) {
        servers.push({
          id: currentUid,
          name: cleanText(this.#options.serverName?.(), this.#text("No server selected")),
        });
      }
    }
    return buildServerTargetEntries({
      servers,
      targetServerUid: group.serverUid,
      original: this.#originalServerAndGroup,
    });
  }

  #selectTargetServer(list, group, entry) {
    if (entry?.kind === "offlineOriginal") {
      this.#selectOriginalServer(list, group);
      return;
    }
    const serverUid = cleanId(entry?.id);
    if (!serverUid) return;
    const serverName = cleanText(entry?.name, serverUid);
    if (serverUid === group.serverUid && serverName === group.serverName) return;
    const original = this.#originalServerAndGroup;
    const restoreOriginal = original?.serverUid === serverUid &&
      original?.groupType === group.groupType;
    const groupId = restoreOriginal ? original.groupId : "0";
    const name = restoreOriginal ? original.name : this.#text("None");

    this.#lastSelectedGroups = createWhisperGroupMemory(serverUid);
    if (group.groupType === "serverGroup") {
      this.#lastSelectedGroups.serverGroupId = groupId;
      this.#lastSelectedGroups.serverGroupName = groupId === "0" ? "" : name;
    } else {
      this.#lastSelectedGroups.channelGroupId = groupId;
      this.#lastSelectedGroups.channelGroupName = groupId === "0" ? "" : name;
    }

    try {
      this.#store.addSelection(list.id, {
        group: {
          kind: "group",
          groupType: group.groupType,
          range: group.range,
          groupId,
          name,
          serverUid,
          serverName,
        },
      });
      this.#groupDraft = {
        groupType: group.groupType,
        range: group.range,
        groupId,
        name,
        serverUid,
        serverName,
      };
      if (serverUid === cleanId(this.#options.serverUid?.())) {
        void this.#readGroups(list.id);
      } else {
        this.#groupCatalogToken++;
        this.#groupCatalog = { server: [], channel: [] };
        this.#groupCatalogLoading = false;
        this.#groupCatalogFailed = false;
      }
      this.#render();
    } catch (error) {
      this.#report(error);
    }
  }

  #selectOriginalServer(list, currentGroup) {
    const original = this.#originalServerAndGroup;
    if (!original?.serverUid) return;
    try {
      const next = {
        kind: "group",
        groupType: currentGroup.groupType,
        range: currentGroup.range,
        groupId: original.groupId,
        name: original.name,
        serverUid: original.serverUid,
        serverName: original.serverName,
      };
      this.#store.addSelection(list.id, { group: next });
      this.#groupDraft = { ...next };
      this.#render();
    } catch (error) {
      this.#report(error);
    }
  }

  #embeddedCellRow(label, infoText, symbol, value, onClick = null, { imageUrl = "" } = {}) {
    const row = document.createElement("div");
    row.className = "tsv-mar-b";
    const flex = document.createElement("div");
    flex.className = "tsv-flex-row tsv-flex-wrap tsv-flex-shrink v-center";
    const copy = document.createElement("div");
    copy.className = "tsv-flex-column-center tsv-pad-r tsv-flex-basis-120-grow";
    const caption = document.createElement("label");
    caption.textContent = this.#text(label);
    const info = document.createElement("span");
    info.className = "ts-card-subtitle";
    info.textContent = this.#text(infoText);
    copy.append(caption, info);
    const cell = this.#contentItemCell(symbol, value, `group-${label}`, {
      interactive: Boolean(onClick),
      imageUrl,
    });
    if (onClick) {
      cell.querySelector(".tsv-item-container")?.addEventListener(
        "click",
        () => onClick(cell),
      );
    }
    const entries = document.createElement("ul");
    entries.className = "tsv-list tsv-flex-grow tsv-no-padding";
    entries.append(cell);
    flex.append(copy, entries);
    row.append(flex);
    return row;
  }

  #embeddedStatus(text) {
    const status = document.createElement("p");
    status.className = "ts-card-subtitle settings-whisper-editor-status";
    status.textContent = text;
    return status;
  }

  #livePreviewTargetWarning() {
    const warning = document.createElement("p");
    warning.className = "ts-card-subtitle ts-italic muted settings-whisper-target-server-warning";
    const message = document.createElement("strong");
    message.textContent = isChineseLanguage(this.#options.language?.())
      ? LIVE_PREVIEW_WARNING.zh
      : LIVE_PREVIEW_WARNING.en;
    warning.append(message);
    return warning;
  }

  #contentItemCell(symbol, name, key, { muted = false, interactive = false, imageUrl = "" } = {}) {
    const cell = document.createElement("li");
    cell.className = "tsv-item ts-identity-item tsv-item-badge-right";
    if (interactive) {
      cell.classList.add("tsv-selected");
    }
    if (muted) cell.classList.add("muted");
    cell.dataset.itemKey = key;
    const container = document.createElement("div");
    container.className = "tsv-item-container";
    if (interactive) container.classList.add("tsv-action", "tsv-action-primary");
    const content = document.createElement("div");
    content.className = "tsv-item-content";
    const mediaUrl = safeMediaUrl(imageUrl);
    if (mediaUrl) {
      const image = document.createElement("img");
      image.className = "tsv-icon whisper-list-icon";
      image.src = mediaUrl;
      image.alt = "";
      image.setAttribute("role", "presentation");
      image.loading = "lazy";
      content.append(image);
    } else {
      content.append(icon(symbol));
    }
    const text = document.createElement("div");
    text.className = "tsv-item-text tsv-flex-grow";
    const truncate = document.createElement("span");
    truncate.className = "tsv-text-truncate";
    truncate.textContent = name;
    text.append(truncate);
    content.append(text);
    container.append(content);
    const accessory = document.createElement("div");
    accessory.className = "tsv-item-accessory";
    cell.append(container, accessory);
    if (interactive) {
      const highlight = document.createElement("div");
      highlight.className = "tsv-item-highlight";
      cell.append(highlight);
    }
    return cell;
  }

  #setEmbeddedListType(list, mode) {
    if (mode === "list") {
      this.#store.setTargetMode(list.id, "list");
      this.#targetMode = "list";
      this.#render();
      return;
    }
    const existingGroup = list.targets.find(target => target.kind === "group");
    if (existingGroup) {
      this.#store.setTargetMode(list.id, "group");
      this.#groupDraft = {
        groupType: existingGroup.groupType,
        range: existingGroup.range,
        groupId: existingGroup.groupId,
        name: existingGroup.name,
        serverUid: existingGroup.serverUid,
        serverName: existingGroup.serverName,
      };
      this.#targetMode = "group";
      this.#render();
      void this.#readGroups(list.id);
      return;
    }
    const serverUid = cleanId(this.#options.serverUid?.() || "");
    if (!serverUid) throw new Error(this.#text("Connect to TeamSpeak to select a whisper group"));
    const next = {
      ...DEFAULT_GROUP,
      name: this.#text("None"),
      serverUid,
    };
    this.#store.addSelection(list.id, { group: next });
    this.#groupDraft = {
      groupType: next.groupType,
      range: next.range,
      groupId: "",
      name: next.name,
    };
    this.#targetMode = "group";
    this.#render();
    void this.#readGroups(list.id);
  }

  #openGroupChoice(list, entries, group, saveGroup, anchor) {
    if (!entries.length) {
      this.#report(new Error(this.#text("No selectable groups")));
      return;
    }
    const selectedId = group.groupId || "";
    const ordered = [...entries];
    const selectedIndex = ordered.findIndex(entry => entry.id === selectedId);
    if (selectedIndex > 0) ordered.unshift(...ordered.splice(selectedIndex, 1));
    this.#openChoiceMenu(
      anchor,
      ordered.map(entry => ({ ...entry, active: entry.id === selectedId })),
      selectedId,
      entry => saveGroup({ groupId: entry.id, name: entry.name }),
    );
  }

  #openChoiceMenu(anchor, entries, selectedId, onSelect) {
    if (!(anchor instanceof Element) || !entries.length) return;
    this.#closeChoiceMenu(false);

    const menu = document.createElement("div");
    menu.className = "ts-context-menu settings-whisper-choice-menu";
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", this.#text("Select an option"));

    const list = document.createElement("div");
    list.className = "tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding";
    const buttons = [];
    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tsv-item tsv-action tsv-action-primary";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(entry.id === selectedId || entry.active === true));
      button.classList.toggle(
        "whisper-tool-active",
        entry.id === selectedId || entry.active === true,
      );
      if (entry.iconUrl) {
        const image = document.createElement("img");
        image.className = "whisper-list-icon";
        image.src = safeMediaUrl(entry.iconUrl) || "";
        image.alt = "";
        if (image.src) button.append(image);
        else button.append(icon(entry.iconId ? "modeServerPermissions" : entry.symbol || "empty"));
      } else {
        button.append(icon(entry.iconId ? "modeServerPermissions" : entry.symbol || "empty"));
      }
      const text = document.createElement("span");
      text.className = "tsv-text-truncate";
      text.textContent = entry.name;
      button.append(text);
      button.addEventListener("click", () => {
        this.#closeChoiceMenu(false);
        onSelect(entry);
      });
      list.append(button);
      buttons.push(button);
    }
    menu.append(list);

    menu.addEventListener("keydown", event => {
      const current = buttons.indexOf(document.activeElement);
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.#closeChoiceMenu(true);
        return;
      }
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        buttons[event.key === "Home" ? 0 : buttons.length - 1]?.focus();
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const direction = event.key === "ArrowDown" ? 1 : -1;
        buttons[(current + direction + buttons.length) % buttons.length]?.focus();
        return;
      }
      if ((event.key === "Enter" || event.key === " ") && current >= 0) {
        event.preventDefault();
        buttons[current].click();
      }
    });

    this.#choiceMenu = menu;
    this.#choiceAnchor = anchor;
    this.#choiceReturnFocus = anchor;
    document.body.append(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.minWidth = `${Math.max(0, rect.width)}px`;
    menu.style.visibility = "hidden";
    const width = menu.offsetWidth || rect.width;
    const height = menu.offsetHeight || 0;
    const left = Math.max(4, Math.min(window.innerWidth - width - 4, rect.left));
    const below = rect.bottom + 2;
    const top = below + height <= window.innerHeight - 4
      ? below
      : Math.max(4, rect.top - height - 2);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.style.visibility = "";
    const selected = buttons.find(button => button.getAttribute("aria-selected") === "true");
    (selected || buttons[0])?.focus({ preventScroll: true });
  }

  #closeChoiceMenu(restoreFocus) {
    const menu = this.#choiceMenu;
    const target = this.#choiceReturnFocus;
    this.#choiceMenu = null;
    this.#choiceAnchor = null;
    this.#choiceReturnFocus = null;
    menu?.remove();
    if (restoreFocus && target instanceof HTMLElement && target.isConnected) {
      target.focus({ preventScroll: true });
    }
  }

  #addDropTargets(listId, dataTransfer) {
    const list = this.#lists.find(item => item.id === listId);
    const result = readWhisperDropTargets(dataTransfer, {
      resolveChannel: id => this.#options.resolveChannel?.(id) ?? null,
      resolveClient: id => this.#options.resolveClient?.(id) ?? null,
      existingTargets: list?.targets ?? [],
      serverUid: this.#options.serverUid?.() || "",
    });
    if (result.targets.length) {
      this.#store.addSelection(listId, { targets: result.targets });
    }
    if (result.channelPathErrors.length) {
      const names = result.channelPathErrors
        .map(error => error.displayName)
        .filter(Boolean)
        .join(", ");
      this.#report(new Error(
        isChineseLanguage(this.#options.language?.())
          ? `无法添加频道“${names}”，因为频道路径包含非法字符 ('/')。`
          : `Cannot add channel “${names}” because its channel path contains the illegal character ('/').`,
      ));
    }
  }

  #renderEditor() {
    this.menu.classList.add("ts-whisper-editor");
    const list = this.#lists.find(item => item.id === this.#selectedId);
    if (!list) {
      this.#mode = "menu";
      this.#renderMenu();
      return;
    }

    if (!this.#embedded) {
      const back = this.#menuButton("navigation_back", "All whisper lists", () => {
        this.#mode = "menu";
        this.#render();
      });
      this.menu.append(back);
    }

    const nameRow = document.createElement("label");
    nameRow.className = "ts-whisper-editor-name";
    const nameLabel = document.createElement("span");
    nameLabel.textContent = this.#text("Name");
    const input = document.createElement("input");
    input.type = "text";
    input.value = list.name;
    input.maxLength = 256;
    input.addEventListener("change", () => {
      try {
        this.#store.rename(list.id, input.value);
      } catch (error) {
        input.value = list.name;
        this.#report(error);
      }
    });
    nameRow.append(nameLabel, input);
    this.menu.append(nameRow);

    const targetTabs = document.createElement("div");
    targetTabs.className = "ts-whisper-target-tabs";
    targetTabs.setAttribute("role", "tablist");
    targetTabs.setAttribute("aria-label", this.#text("Targets"));
    for (const [mode, label] of [["list", "Clients and channels"], ["group", "Group"]]) {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "ts-whisper-target-tab";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(this.#targetMode === mode));
      tab.classList.toggle("is-selected", this.#targetMode === mode);
      tab.textContent = this.#text(label);
      tab.addEventListener("click", () => {
        try {
          this.#store.setTargetMode(list.id, mode);
        } catch (error) {
          this.#report(error);
          return;
        }
        this.#targetMode = mode;
        this.#groupCatalogToken++;
        this.#groupCatalogLoading = false;
        this.#editorStatus = "";
        this.#render();
        if (mode === "group") void this.#readGroups(list.id);
      });
      targetTabs.append(tab);
    }
    this.menu.append(targetTabs);

    if (this.#targetMode === "group") this.#renderGroupEditor(list);
    else this.#renderListTargets(list);

    const hold = document.createElement("button");
    hold.type = "button";
    hold.className = "ts-whisper-hold";
    hold.textContent = this.#text(this.#active ? "Whispering…" : "Hold to whisper");
    hold.title = `${this.#holdKeyLabel()} · ${this.#text("release to stop")}`;
    hold.setAttribute("aria-pressed", String(this.#active));
    hold.addEventListener("pointerdown", event => this.#beginPointerHold(event));
    hold.addEventListener("pointerup", event => this.#endPointerHold(event));
    hold.addEventListener("pointercancel", event => this.#endPointerHold(event));
    hold.addEventListener("lostpointercapture", () => this.#releaseHold());
    hold.addEventListener("keydown", event => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      event.preventDefault();
      if (!event.repeat) void this.#beginHold();
    });
    hold.addEventListener("keyup", event => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      event.preventDefault();
      this.#releaseHold();
    });
    this.#holdButton = hold;
    this.menu.append(hold);

    const hint = document.createElement("p");
    hint.className = "ts-whisper-editor-hint";
    hint.textContent = (isChineseLanguage(this.#options.language?.()) ? "按住 " : "Hold ") + this.#holdKeyLabel();
    this.menu.append(hint);

    if (!this.#embedded) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "ts-whisper-delete";
      remove.textContent = this.#text("Delete whisper list");
      remove.addEventListener("click", () => {
        this.#releaseHold();
        if (this.#store.remove(list.id)) {
          this.#selectedId = null;
          this.#mode = "menu";
        }
      });
      this.menu.append(remove);
    }
    this.#position();
  }

  #renderListTargets(list) {
    const targets = list.targets.filter(target => target.kind === "client" || target.kind === "channel");
    const summary = document.createElement("p");
    summary.className = "ts-whisper-editor-summary";
    if (targets.length) {
      const clientCount = targets.filter(target => target.kind === "client").length;
      const channelCount = targets.length - clientCount;
      summary.textContent = isChineseLanguage(this.#options.language?.())
        ? `${clientCount} 位成员 · ${channelCount} 个频道`
        : `${clientCount} client${clientCount === 1 ? "" : "s"} · ${channelCount} channel${channelCount === 1 ? "" : "s"}`;
    } else {
      summary.textContent = this.#text("No targets");
    }
    this.menu.append(summary);

    const recipients = document.createElement("ul");
    recipients.className = "ts-whisper-recipients";
    for (const target of targets) {
      const member = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = target.name;
      const removeTarget = document.createElement("button");
      removeTarget.type = "button";
      removeTarget.append(icon("item_close"));
      removeTarget.setAttribute(
        "aria-label",
        isChineseLanguage(this.#options.language?.())
          ? "移除 " + target.name
          : "Remove " + target.name,
      );
      removeTarget.addEventListener("click", () => {
        this.#releaseHold();
        this.#store.removeTarget(list.id, target.id);
      });
      member.append(name, removeTarget);
      recipients.append(member);
    }
    if (recipients.childElementCount) this.menu.append(recipients);

    const hint = document.createElement("p");
    hint.className = "ts-whisper-editor-hint";
    hint.textContent = this.#text("Select clients or channels in the server tree, then add them to this list.");
    this.menu.append(hint);
  }

  #renderGroupEditor(list) {
    const groupTypeRow = this.#editorSelect("Group type", this.#groupDraft.groupType, GROUP_TYPE_OPTIONS);
    groupTypeRow.querySelector("select").addEventListener("change", event => {
      const groupType = event.currentTarget.value;
      if (!GROUP_TYPES.has(groupType)) return;
      this.#groupCatalogToken++;
      this.#groupCatalogLoading = false;
      this.#groupDraft = {
        ...this.#groupDraft,
        groupType,
        groupId: "",
        name: "",
      };
      this.#editorStatus = "";
      this.#render();
      if (GROUP_ID_TYPES.has(groupType)) void this.#readGroups(list.id);
    });
    this.menu.append(groupTypeRow);

    if (GROUP_ID_TYPES.has(this.#groupDraft.groupType)) {
      const entries = this.#groupCatalog[this.#groupDraft.groupType === "serverGroup" ? "server" : "channel"];
      const groupRow = document.createElement("label");
      groupRow.className = "ts-whisper-editor-field";
      const groupLabel = document.createElement("span");
      groupLabel.textContent = this.#text("Group");
      groupRow.append(groupLabel);
      if (entries.length) {
        const select = document.createElement("select");
        const blank = document.createElement("option");
        blank.value = "";
        blank.textContent = this.#text("Group ID");
        select.append(blank);
        for (const entry of entries) {
          const option = document.createElement("option");
          option.value = entry.id;
          option.textContent = entry.name;
          option.selected = entry.id === this.#groupDraft.groupId;
          select.append(option);
        }
        if (this.#groupDraft.groupId && !entries.some(entry => entry.id === this.#groupDraft.groupId)) {
          const option = document.createElement("option");
          option.value = this.#groupDraft.groupId;
          option.textContent = `${this.#text("Group ID")} ${this.#groupDraft.groupId}`;
          option.selected = true;
          select.append(option);
        }
        select.addEventListener("change", event => {
          const groupId = event.currentTarget.value;
          const entry = entries.find(item => item.id === groupId);
          this.#groupDraft.groupId = groupId;
          this.#groupDraft.name = entry?.name ?? "";
          this.#editorStatus = "";
          this.#render();
        });
        groupRow.append(select);
      }
      const idInput = document.createElement("input");
      idInput.type = "text";
      idInput.inputMode = "numeric";
      idInput.pattern = "(?:0|[1-9][0-9]*)";
      idInput.maxLength = 20;
      idInput.value = this.#groupDraft.groupId;
      idInput.placeholder = this.#text("Group ID");
      idInput.addEventListener("input", () => {
        this.#groupDraft.groupId = idInput.value.replace(/\D/g, "");
        this.#groupDraft.name = entries.find(entry => entry.id === this.#groupDraft.groupId)?.name ?? "";
        this.#editorStatus = "";
      });
      groupRow.append(idInput);
      this.menu.append(groupRow);

      if (this.#groupCatalogLoading) {
        const loading = document.createElement("p");
        loading.className = "ts-whisper-editor-status";
        loading.textContent = "...";
        this.menu.append(loading);
      } else if (this.#groupCatalogFailed || !entries.length) {
        const warning = document.createElement("p");
        warning.className = "ts-whisper-editor-status";
        warning.textContent = this.#text("Group catalog unavailable. Enter the numeric group ID.");
        this.menu.append(warning);
      }
    }

    const rangeRow = this.#editorSelect("Range", this.#groupDraft.range, RANGE_OPTIONS);
    rangeRow.querySelector("select").addEventListener("change", event => {
      const range = event.currentTarget.value;
      if (GROUP_RANGES.has(range)) this.#groupDraft.range = range;
    });
    this.menu.append(rangeRow);

    const apply = document.createElement("button");
    apply.type = "button";
    apply.className = "ts-whisper-apply";
    apply.textContent = this.#text("Apply target");
    apply.addEventListener("click", () => {
      const groupType = this.#groupDraft.groupType;
      const groupId = GROUP_ID_TYPES.has(groupType) ? this.#groupDraft.groupId : "";
      if (GROUP_ID_TYPES.has(groupType) && !/^(?:0|[1-9]\d{0,19})$/.test(groupId)) {
        this.#report(new Error(this.#text("Group ID is required")));
        return;
      }
      const serverUid = cleanId(this.#options.serverUid?.());
      if (!serverUid) {
        this.#report(new Error("Connect to TeamSpeak to select a whisper group"));
        return;
      }
      try {
        this.#editorStatus = this.#text("Group target saved");
        this.#store.addSelection(list.id, {
          group: {
            groupType,
            range: this.#groupDraft.range,
            groupId,
            name: this.#groupDraft.name || optionLabel(GROUP_TYPE_OPTIONS, groupType),
            serverUid,
          },
        });
      } catch (error) {
        this.#editorStatus = "";
        this.#report(error);
      }
    });
    this.menu.append(apply);

    const saved = list.targets.find(target => target.kind === "group");
    if (saved) {
      const summary = document.createElement("p");
      summary.className = "ts-whisper-editor-summary";
      summary.textContent = `${saved.name} · ${this.#text("Range")}: ${this.#text(optionLabel(RANGE_OPTIONS, saved.range))}`;
      this.menu.append(summary);
    }
    if (this.#editorStatus) {
      const status = document.createElement("p");
      status.className = "ts-whisper-editor-status is-success";
      status.textContent = this.#editorStatus;
      this.menu.append(status);
    }
  }

  #editorSelect(label, value, options) {
    const row = document.createElement("label");
    row.className = "ts-whisper-editor-field";
    const caption = document.createElement("span");
    caption.textContent = this.#text(label);
    const select = document.createElement("select");
    for (const [optionValue, optionName] of options) {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = this.#text(optionName);
      option.selected = optionValue === value;
      select.append(option);
    }
    row.append(caption, select);
    return row;
  }

  async #readGroups(listId) {
    const readGroups = this.#options.readGroups;
    if (typeof readGroups !== "function") {
      this.#groupCatalog = { server: [], channel: [] };
      this.#groupCatalogLoading = false;
      this.#groupCatalogFailed = true;
      return;
    }
    const token = ++this.#groupCatalogToken;
    this.#groupCatalogLoading = true;
    this.#groupCatalogFailed = false;
    if (this.#mode === "editor" && this.#selectedId === listId && this.#targetMode === "group") this.#render();
    try {
      const catalog = await readGroups();
      if (token !== this.#groupCatalogToken) return;
      this.#groupCatalog = normalizeGroupCatalog(catalog);
      this.#groupCatalogFailed = false;
    } catch {
      if (token !== this.#groupCatalogToken) return;
      this.#groupCatalog = { server: [], channel: [] };
      this.#groupCatalogFailed = true;
    } finally {
      if (token !== this.#groupCatalogToken) return;
      this.#groupCatalogLoading = false;
      if (this.#mode === "editor" && this.#selectedId === listId && !this.#holdRequested) this.#render();
    }
  }

  #text(label) {
    return isChineseLanguage(this.#options.language?.()) ? (zh[label] ?? label) : label;
  }

  #menuButton(symbol, label, onClick, state = "", translate = true) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ts-whisper-menu-item";
    if (state) button.classList.add(`is-${state}`);
    button.setAttribute("role", "menuitem");
    button.append(icon(symbol));
    const text = document.createElement("span");
    text.textContent = translate ? this.#text(label) : label;
    button.append(text);
    button.addEventListener("click", onClick);
    return button;
  }

  #showEditor(id) {
    this.#selectedId = id;
    this.#mode = "editor";
    const list = this.#lists.find(item => item.id === id);
    const group = list?.targets.find(target => target.kind === "group");
    this.#loadGroupDraft(list);
    this.#editorStatus = "";
    this.#render();
    if (group && listTargetMode(list) === "group") void this.#readGroups(id);
  }

  #beginPointerHold(event) {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    this.#pointerId = event.pointerId;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    void this.#beginHold();
  }

  #endPointerHold(event) {
    if (this.#pointerId !== null && event.pointerId !== this.#pointerId) return;
    this.#pointerId = null;
    this.#releaseHold();
  }

  resolveHoldTargets(listId) {
    const list = this.#lists.find(item => item.id === listId);
    if (!list) {
      this.#report(new Error("Add a client, channel, or group to this whisper list"));
      return;
    }
    const serverUid = this.#options.serverUid?.();
    const group = listTargetMode(list) === "group"
      ? list.targets.find(target => target.kind === "group")
      : null;
    const groupFailure = whisperGroupTargetFailure(group, serverUid);
    if (groupFailure) {
      const message = groupFailure === "serverUnavailable"
        ? "Connect to TeamSpeak before whispering"
        : groupFailure === "serverMismatch"
          ? "This whisper group belongs to another server"
          : "Select a server or channel group before whispering";
      this.#report(new Error(this.#text(message)));
      return;
    }
    const resolved = !group && typeof this.#options.resolveWhisperTargets === "function"
      ? this.#options.resolveWhisperTargets(list)
      : null;
    const current = group || resolved
      ? []
      : list.targets.filter(target =>
        target.kind !== "group" && target.serverUid === serverUid
      );
    const targets = {
      listId: list.id,
      clientUids: resolved?.clientUids ??
        current.filter(target => target.kind === "client").map(target => target.uid),
      channelIds: resolved?.channelIds ??
        current.filter(target => target.kind === "channel").map(target => target.channelId),
    };
    if (group) targets.group = beginWhisperGroup(group);
    if (!group && targets.clientUids.length + targets.channelIds.length === 0) {
      this.#report(new Error("This whisper list has no matching recipients"));
      return;
    }
    return targets;
  }

  async #beginHold() {
    if (this.#holdRequested) return;
    const targets = this.resolveHoldTargets(this.#selectedId);
    if (!targets) return;
    const token = ++this.#holdToken;
    this.#holdRequested = true;
    let enabled = false;
    try {
      enabled = await this.#options.beginWhisper(targets);
    } catch (error) {
      this.#report(error);
    }
    if (token !== this.#holdToken || !this.#holdRequested) {
      return;
    }
    if (!enabled) {
      this.#holdRequested = false;
      this.#report(new Error("The whisper receiver list is unavailable"));
      return;
    }
    this.#active = true;
    this.#updateHoldButton();
  }

  #releaseHold() {
    if (!this.#holdRequested && !this.#active) return;
    this.#holdToken++;
    this.#holdRequested = false;
    this.#options.endWhisper();
    this.#active = false;
    this.#updateHoldButton();
  }

  #onKeyDown(event) {
    if (this.element.hidden || this.#mode !== "editor" || event.repeat || event.defaultPrevented) return;
    if (isTypingTarget(event.target) || document.querySelector("dialog[open]")) return;
    if (!this.#matchesHoldKey(event) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    void this.#beginHold();
  }

  #onKeyUp(event) {
    const key = this.#options.holdKey || DEFAULT_HOLD_KEY;
    if (event.code !== key.code && !(key.shift && event.key === "Shift")) return;
    if (this.#holdRequested || this.#active) event.preventDefault();
    this.#releaseHold();
  }

  #matchesHoldKey(event) {
    const key = this.#options.holdKey || DEFAULT_HOLD_KEY;
    return event.code === key.code && event.shiftKey === Boolean(key.shift);
  }

  #holdKeyLabel() {
    const key = this.#options.holdKey || DEFAULT_HOLD_KEY;
    const code = key.code.startsWith("Key") ? key.code.slice(3) : key.code;
    return `${key.shift ? "Shift+" : ""}${code}`;
  }

  #updateHoldButton() {
    if (!this.#holdButton?.isConnected) return;
    this.#holdButton.textContent = this.#text(this.#active ? "Whispering…" : "Hold to whisper");
    this.#holdButton.setAttribute("aria-pressed", String(this.#active));
  }

  #report(error) {
    const message = error instanceof Error ? error.message : String(error);
    if (typeof this.#options.onError === "function") this.#options.onError(message);
  }

  #position() {
    if (this.element.hidden || this.#embedded || !(this.#anchor instanceof Element)) return;
    const rect = this.#anchor.getBoundingClientRect();
    this.element.style.visibility = "hidden";
    const width = this.element.offsetWidth || 170;
    const height = this.element.offsetHeight || 90;
    const left = Math.max(4, Math.min(window.innerWidth - width - 4, rect.right + 6));
    const top = Math.max(4, Math.min(window.innerHeight - height - 4, rect.top));
    this.element.style.left = `${left}px`;
    this.element.style.top = `${top}px`;
    this.element.style.visibility = "";
  }
}

export function createWhisperListsUi(options = {}) {
  return new WhisperListsUi(options);
}
