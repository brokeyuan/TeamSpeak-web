export const HOTKEY_ACTION_EVENT = "tsweb:hotkey-action";
export const HOTKEY_CHANGED_EVENT = "tsweb:hotkey-changed";
export const HOTKEY_CONFLICT_EVENT = "tsweb:hotkey-conflict";
export const KEYBIND_STORAGE_KEY = "tsweb_keybind_profiles_v1";

const LEGACY_WORKSPACE_STORAGE_KEY = "tsweb_workspace_preferences";
const MAX_PROFILES = 20;
const MAX_BINDINGS_PER_ACTION = 6;
const MODIFIER_CODES = new Set([
  "AltLeft",
  "AltRight",
  "ControlLeft",
  "ControlRight",
  "MetaLeft",
  "MetaRight",
  "ShiftLeft",
  "ShiftRight",
]);

export const HOTKEY_ACTIONS = Object.freeze([
  Object.freeze({ id: "ptt", behavior: "hold", labelKey: "pushToTalk" }),
  Object.freeze({ id: "pushMute", behavior: "hold", labelKey: "pushToMute" }),
  Object.freeze({ id: "mic", modes: Object.freeze(["toggle", "mute", "unmute"]), labelKey: "microphone" }),
  Object.freeze({ id: "speaker", modes: Object.freeze(["toggle", "mute", "unmute"]), labelKey: "speaker" }),
  Object.freeze({ id: "away", modes: Object.freeze(["toggle", "setOnline", "setAway"]), labelKey: "away" }),
  Object.freeze({ id: "replyWhisperer", behavior: "hold", labelKey: "replyWhisperer" }),
  Object.freeze({ id: "quickWhisper", behavior: "hold", labelKey: "quickWhisper" }),
  Object.freeze({ id: "whisperList", behavior: "hold", labelKey: "whisperList" }),
  Object.freeze({ id: "streamFocused", behavior: "pressed", labelKey: "streamFocused" }),
  Object.freeze({ id: "recordStart", behavior: "pressed", labelKey: "recordStart" }),
  Object.freeze({ id: "recordStop", behavior: "pressed", labelKey: "recordStop" }),
  Object.freeze({ id: "recordTogglePause", behavior: "pressed", labelKey: "recordTogglePause" }),
]);

const ACTION_BY_ID = new Map(HOTKEY_ACTIONS.map(action => [action.id, action]));

const COPY = Object.freeze({
  zh: Object.freeze({
    exactMatch: "触发热键时需要准确的按键匹配",
    exactMatchOff: "即使按下其他键也会触发热键。",
    exactMatchOn: "只有在不按其他键的情况下，准确按下组合键，才会触发热键。",
    profile: "配置文件",
    active: "活动",
    activate: "激活",
    profileInfo: "您可以创建多个按键绑定配置文件并在它们之间切换。",
    bindings: "绑定",
    pushToTalk: "按键通话 (PTT)",
    pushToMute: "按键静音",
    microphone: "麦克风",
    speaker: "扬声器",
    away: "离开",
    replyWhisperer: "回复上个密语者",
    quickWhisper: "对选定对象快速密语",
    whisperList: "密语列表",
    streamFocused: "对当前处于焦点的应用程序进行直播",
    recordStart: "开始录音",
    recordStop: "停止录音",
    recordTogglePause: "暂停 / 继续录音",
    toggle: "切换",
    mute: "静音",
    unmute: "取消静音",
    setOnline: "设为在线",
    setAway: "离开",
    choose: "选择",
    pressCombination: "按组合键",
    recording: "录音",
    accept: "完成",
    clear: "清除热键",
    addBinding: "添加另一个热键",
    removeBinding: "移除热键",
    addProfile: "添加热键配置文件",
    chooseProfile: "选择热键配置文件",
    renameProfile: "重命名热键配置文件",
    deleteProfile: "删除热键配置文件",
    newProfile: "新配置文件名称",
    noProfile: "没有配置文件",
    conflict: "此组合键已分配给“{action}”。",
    conflictWithoutAction: "此组合键已分配给其他快捷键。",
    maxBindings: "注意：已达到最大热键数。",
    profileNameRequired: "请输入配置文件名称。",
    profileLimit: "已达到配置文件数量上限。",
    deleteProfileConfirm: "确定要删除配置文件“{name}”吗？",
    alreadyBound: "已绑定：{binding}",
  }),
  en: Object.freeze({
    exactMatch: "Require exact key match when triggering hotkeys",
    exactMatchOff: "Hotkeys will trigger even when other keys are pressed.",
    exactMatchOn: "Hotkeys will only trigger when exactly the combination is pressed without additional keys.",
    profile: "Profile",
    active: "Active",
    activate: "Activate",
    profileInfo: "You can create multiple key binding profiles and switch between them.",
    bindings: "Bindings",
    pushToTalk: "Push to Talk (PTT)",
    pushToMute: "Push to Mute",
    microphone: "Microphone",
    speaker: "Speaker",
    away: "Away",
    replyWhisperer: "Reply last whisperer",
    quickWhisper: "Quick whisper to selected",
    whisperList: "Whisper to List",
    streamFocused: "Stream current focused application",
    recordStart: "Start Recording",
    recordStop: "Stop Recording",
    recordTogglePause: "Pause / Resume Recording",
    toggle: "Toggle",
    mute: "Mute",
    unmute: "Unmute",
    setOnline: "Set Online",
    setAway: "Away",
    choose: "Choose",
    pressCombination: "Press key combination",
    recording: "recording",
    accept: "Complete",
    clear: "Clear hotkey",
    addBinding: "Add another hotkey",
    removeBinding: "Remove hotkey",
    addProfile: "Add hotkey profile",
    chooseProfile: "Choose hotkey profile",
    renameProfile: "Rename hotkey profile",
    deleteProfile: "Delete hotkey profile",
    newProfile: "New Profile Name",
    noProfile: "No Profile",
    conflict: "This combination is already assigned to “{action}”.",
    conflictWithoutAction: "This key combination is already assigned to another shortcut.",
    maxBindings: "Note: Maximum amount of hotkeys reached.",
    profileNameRequired: "Enter a profile name.",
    profileLimit: "The maximum number of profiles has been reached.",
    deleteProfileConfirm: "Delete the profile “{name}”?",
    alreadyBound: "Bound: {binding}",
  }),
});

function normalizeLanguage(language) {
  return String(language || "").toLowerCase().startsWith("zh") ? "zh" : "en";
}

function localized(language, key) {
  return (COPY[normalizeLanguage(language)] || COPY.en)[key] || COPY.en[key] || key;
}

function interpolate(text, values) {
  return String(text).replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));
}

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return "profile-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
}

export function normalizeCombo(value) {
  if (typeof value !== "string") return "";
  const parts = value.split("+").map(part => part.trim()).filter(Boolean);
  const modifiers = new Set();
  let key = "";
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === "ctrl" || lower === "control") modifiers.add("Control");
    else if (lower === "alt") modifiers.add("Alt");
    else if (lower === "shift") modifiers.add("Shift");
    else if (lower === "meta" || lower === "win") modifiers.add("Meta");
    else key = part;
  }
  if (!key) return "";
  return [
    modifiers.has("Control") ? "Control" : "",
    modifiers.has("Alt") ? "Alt" : "",
    modifiers.has("Shift") ? "Shift" : "",
    modifiers.has("Meta") ? "Meta" : "",
    key,
  ].filter(Boolean).join("+");
}

export function comboParts(combo) {
  const parts = normalizeCombo(combo).split("+").filter(Boolean);
  const key = parts.filter(part => !["Control", "Alt", "Shift", "Meta"].includes(part)).at(-1) || "";
  return {
    key,
    control: parts.includes("Control"),
    alt: parts.includes("Alt"),
    shift: parts.includes("Shift"),
    meta: parts.includes("Meta"),
  };
}

export function comboFromEvent(event) {
  if (!event?.code || MODIFIER_CODES.has(event.code)) return "";
  return [
    event.ctrlKey ? "Control" : "",
    event.altKey ? "Alt" : "",
    event.shiftKey ? "Shift" : "",
    event.metaKey ? "Meta" : "",
    event.code,
  ].filter(Boolean).join("+");
}

export function isIgnoredRecordingKey(key) {
  return key === "Enter" || key === "Backspace" || key === "Delete";
}

function formatKeyName(code, language) {
  const zh = normalizeLanguage(language) === "zh";
  if (code === "Space") return zh ? "空格" : "Space";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return (zh ? "小键盘 " : "Num ") + code.slice(6);
  const keys = {
    ArrowUp: zh ? "上方向键" : "Up",
    ArrowDown: zh ? "下方向键" : "Down",
    ArrowLeft: zh ? "左方向键" : "Left",
    ArrowRight: zh ? "右方向键" : "Right",
    Escape: "Esc",
    Enter: "Enter",
    Tab: "Tab",
    Backspace: "Backspace",
    Delete: "Delete",
    Insert: "Insert",
    Home: "Home",
    End: "End",
    PageUp: "Page Up",
    PageDown: "Page Down",
    Minus: "-",
    Equal: "=",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    BracketLeft: "[",
    BracketRight: "]",
    Backquote: "`",
  };
  return keys[code] || code;
}

export function formatBindingDisplay(combo, language = "zh") {
  const parts = comboParts(combo);
  if (!parts.key) return "";
  const modifierNames = normalizeLanguage(language) === "zh"
    ? { Control: "Ctrl", Alt: "Alt", Shift: "Shift", Meta: "Win" }
    : { Control: "Ctrl", Alt: "Alt", Shift: "Shift", Meta: "Meta" };
  return [
    parts.control ? modifierNames.Control : "",
    parts.alt ? modifierNames.Alt : "",
    parts.shift ? modifierNames.Shift : "",
    parts.meta ? modifierNames.Meta : "",
    formatKeyName(parts.key, language),
  ].filter(Boolean).join(" + ");
}

export function bindingMatches(combo, event, requireExactMatch = false) {
  const expected = comboParts(combo);
  if (!expected.key || expected.key !== event.code) return false;
  const checks = [
    ["control", "ctrlKey"],
    ["alt", "altKey"],
    ["shift", "shiftKey"],
    ["meta", "metaKey"],
  ];
  if (requireExactMatch) {
    return checks.every(([part, property]) => expected[part] === Boolean(event[property]));
  }
  return checks.every(([part, property]) => !expected[part] || Boolean(event[property]));
}

export function normalizeKeybindState(input, legacyPttKey = "") {
  const normalizedProfiles = [];
  const seenIds = new Set();
  const inputProfiles = Array.isArray(input?.profiles) ? input.profiles.slice(0, MAX_PROFILES) : [];
  for (const [index, item] of inputProfiles.entries()) {
    if (!item || typeof item !== "object") continue;
    let id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : createId();
    if (seenIds.has(id)) id = createId();
    seenIds.add(id);
    const name = typeof item.name === "string" && item.name.trim()
      ? item.name.trim().slice(0, 80)
      : index === 0 ? "Default" : "Profile " + (index + 1);
    const bindings = {};
    for (const action of HOTKEY_ACTIONS) {
      const rows = Array.isArray(item.bindings?.[action.id]) ? item.bindings[action.id] : [];
      bindings[action.id] = rows.flatMap(row => {
        const combo = normalizeCombo(typeof row === "string" ? row : row?.combo ?? row?.keys);
        if (!combo) return [];
        const legacyMode = action.modes && item.modes?.[action.id];
        const mode = action.modes
          ? action.modes.includes(row?.mode)
            ? row.mode
            : action.modes.includes(legacyMode)
              ? legacyMode
              : action.modes[0]
          : "";
        return [{
          combo,
          mode,
          ...(typeof row?.targetUuid === "string" && row.targetUuid ? { targetUuid: row.targetUuid } : {}),
        }];
      }).slice(0, MAX_BINDINGS_PER_ACTION);
    }
    const defaultModes = {};
    for (const action of HOTKEY_ACTIONS) {
      if (!action.modes) continue;
      const candidate = item.modes?.[action.id];
      defaultModes[action.id] = action.modes.includes(candidate) ? candidate : action.modes[0];
    }
    normalizedProfiles.push({
      id,
      name,
      isDefault: item.isDefault === true,
      bindings,
      defaultModes,
    });
  }
  const hadValidProfile = normalizedProfiles.length > 0;
  if (!normalizedProfiles.length) {
    normalizedProfiles.push({
      id: "default",
      name: "Default",
      isDefault: true,
      bindings: Object.fromEntries(HOTKEY_ACTIONS.map(action => [action.id, []])),
      defaultModes: Object.fromEntries(HOTKEY_ACTIONS.filter(action => action.modes).map(action => [action.id, action.modes[0]])),
    });
  }
  const defaultProfile = normalizedProfiles.find(profile => profile.isDefault) || normalizedProfiles[0];
  for (const profile of normalizedProfiles) profile.isDefault = profile === defaultProfile;
  const activeProfileId = defaultProfile.id;
  let selectedProfileId = typeof input?.selectedProfileId === "string" ? input.selectedProfileId : "";
  if (!normalizedProfiles.some(profile => profile.id === selectedProfileId)) {
    selectedProfileId = activeProfileId;
  }
  if (legacyPttKey && !hadValidProfile) {
    const combo = normalizeCombo(legacyPttKey);
    if (combo) defaultProfile.bindings.ptt = [{ combo, mode: "" }];
  }
  return {
    version: 2,
    requireExactMatch: input?.requireExactMatch === true,
    activeProfileId,
    selectedProfileId,
    profiles: normalizedProfiles,
  };
}

function legacyPttKey() {
  try {
    const raw = JSON.parse(localStorage.getItem(LEGACY_WORKSPACE_STORAGE_KEY) || "null");
    return Object.hasOwn(raw || {}, "pttKey") ? raw.pttKey : "";
  } catch {
    return "";
  }
}

export function readKeybindState() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEYBIND_STORAGE_KEY) || "null");
    return normalizeKeybindState(raw, raw ? "" : legacyPttKey());
  } catch {
    return normalizeKeybindState(null, legacyPttKey());
  }
}

export function writeKeybindState(state) {
  const normalized = normalizeKeybindState(state);
  try {
    localStorage.setItem(KEYBIND_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  return normalized;
}

export function activeKeybindProfile(state = readKeybindState()) {
  const normalized = normalizeKeybindState(state);
  return normalized.profiles.find(profile => profile.id === normalized.activeProfileId) || normalized.profiles[0];
}

export function selectedKeybindProfile(state = readKeybindState()) {
  const normalized = normalizeKeybindState(state);
  return normalized.profiles.find(profile => profile.id === normalized.selectedProfileId) || activeKeybindProfile(normalized);
}

export function getPrimaryBinding(actionId, state = readKeybindState()) {
  return activeKeybindProfile(state).bindings?.[actionId]?.[0] || null;
}

export function findBindingConflict(state, actionId, combo, ignoreIndex = -1) {
  const profile = selectedKeybindProfile(state);
  const comparable = normalizeCombo(combo);
  if (!comparable) return null;
  for (const action of HOTKEY_ACTIONS) {
    const rows = profile.bindings[action.id] || [];
    for (const [index, binding] of rows.entries()) {
      if (action.id === actionId && index === ignoreIndex) continue;
      if (normalizeCombo(binding.combo) === comparable) return { actionId: action.id, index };
    }
  }
  return null;
}

function svg(paths, viewBox = "0 0 22 22", extra = "") {
  return '<svg viewBox="' + viewBox + '" aria-hidden="true" ' + extra + '>' + paths + "</svg>";
}

const ICONS = Object.freeze({
  serverCompact: svg(
    '<path d="M18 6.8c0-.442-.358-.8-.8-.8H9.8a.8.8 0 0 0-.8.8v.4c0 .442.358.8.8.8h7.4c.442 0 .8-.358.8-.8v-.4Z"/><circle cx="6" cy="7" r="1.5"/>' +
    '<path d="M18 10.8c0-.442-.358-.8-.8-.8H9.8a.8.8 0 0 0-.8.8v.4c0 .442.358.8.8.8h7.4c.442 0 .8-.358.8-.8v-.4Z"/><circle cx="6" cy="11" r="1.5"/>' +
    '<path d="M18 14.8c0-.442-.358-.8-.8-.8H9.8a.8.8 0 0 0-.8.8v.4c0 .442.358.8.8.8h7.4c.442 0 .8-.358.8-.8v-.4Z"/><circle cx="6" cy="15" r="1.5"/>'
  ),
  add: svg(
    '<path d="M8 12c.401 0 .727-.326.727-.727V4.727A.727.727 0 1 0 7.273 4.727v6.546c0 .401.326.727.727.727Z"/>' +
    '<path d="M12 8a.727.727 0 0 0-.727-.727H4.727a.727.727 0 0 0 0 1.454h6.546A.727.727 0 0 0 12 8Z"/>',
    "0 0 16 16"
  ),
  removeHotkey: svg(
    '<path d="M12 8a.727.727 0 0 0-.727-.727H4.727a.727.727 0 0 0 0 1.454h6.546A.727.727 0 0 0 12 8Z"/>',
    "0 0 16 16"
  ),
  edit: svg(
    '<path d="M10.282 5.621H5.539a1.355 1.355 0 0 0-1.355 1.355v9.486a1.355 1.355 0 0 0 1.355 1.355h9.486a1.355 1.355 0 0 0 1.355-1.355v-4.743" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="m16.556 7.483-2.014-2.014-6.262 6.261-.221 2.283 2.235-.269 6.262-6.261Z"/><path d="M18.449 5.592c.339-.339.393-.834.12-1.107l-1.027-1.028c-.272-.273-.769-.219-1.107.12l-1.265 1.265 2.014 2.014 1.265-1.264Z"/>'
  ),
  expand: svg('<path d="M7.5 9l3.406 3.893a.119.119 0 0 0 .188 0L14.5 9" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>'),
  recording: svg(
    '<rect class="ts-keybind-status-recording-base" x="4.5" y="4.5" width="13" height="13" rx="6.5"/>' +
    '<rect class="ts-keybind-status-recording-ring" x="4.5" y="4.5" width="13" height="13" rx="6.5"/>' +
    '<circle class="ts-keybind-status-recording-dot" cx="11" cy="11" r="4"/>',
    "0 0 22 22",
    'class="ts-keybind-status-recording"'
  ),
  accept: svg(
    '<path d="M6.77 11.571a.364.364 0 0 0 0-.514L3.627 7.914a.364.364 0 0 0-.514 0l-.514.515a.364.364 0 0 0 0 .514l3.142 3.143a.364.364 0 0 0 .515 0l.514-.515Z"/>' +
    '<path d="M12.887 3.914a.364.364 0 0 0-.514 0L5.23 11.057a.364.364 0 0 0 0 .514l.514.515a.364.364 0 0 0 .515 0l7.142-7.143a.364.364 0 0 0 0-.514l-.514-.515Z"/>',
    "0 0 16 16",
    'class="ts-keybind-accept-icon"'
  ),
  decline: svg(
    '<path d="M7.043 6.04a.775.775 0 1 0-1.096 1.097l9.055 9.055a.775.775 0 1 0 1.097-1.097L7.043 6.04Z" stroke="currentColor" stroke-width=".5"/>' +
    '<path d="M16.099 7.137a.775.775 0 1 0-1.097-1.097L5.947 15.095a.775.775 0 1 0 1.096 1.097L16.1 7.137Z" stroke="currentColor" stroke-width=".5"/>',
    "0 0 23 23",
    'class="ts-keybind-decline-icon"'
  ),
});

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function actionLabel(action, labels) {
  return labels[action.labelKey] || action.id;
}

function modeLabel(mode, labels) {
  return labels[mode] || mode;
}

function renderExactMatch(state, labels) {
  return '<section class="ts-keybinds-widget ts-keybinds-exact-widget">' +
    '<div class="ts-card ts-keybinds-card ts-keybinds-exact-card">' +
      '<label class="ts-keybinds-toggle-row">' +
        "<span>" + escapeHtml(labels.exactMatch) + "</span>" +
        '<p class="ts-keybinds-subtitle">' + escapeHtml(state.requireExactMatch ? labels.exactMatchOn : labels.exactMatchOff) + "</p>" +
        '<input type="checkbox" data-kb-exact ' + (state.requireExactMatch ? "checked " : "") + 'aria-label="' + escapeHtml(labels.exactMatch) + '">' +
        '<span class="ts-keybinds-switch" aria-hidden="true"><i></i></span>' +
      "</label>" +
    "</div>" +
  "</section>";
}

function renderProfileOption(state, profile, labels) {
  const selected = profile.id === state.selectedProfileId;
  return '<li class="ts-keybinds-profile-option ' + (selected ? "is-selected " : "") + '" role="option" aria-selected="' + String(selected) + '">' +
    '<button type="button" class="ts-keybinds-profile-option-button" data-kb-profile-select="' + escapeHtml(profile.id) + '">' +
      '<span class="ts-keybinds-profile-icon">' + ICONS.serverCompact + "</span>" +
      '<span class="ts-keybinds-profile-name">' + escapeHtml(profile.name) + "</span>" +
      (profile.isDefault ? '<span class="ts-keybinds-profile-badge">' + escapeHtml(labels.active) + "</span>" : "") +
    "</button>" +
  "</li>";
}

function renderProfileRow(state, profile, labels, profileMenuOpen) {
  const active = profile.id === state.activeProfileId;
  const canSelect = state.profiles.length > 1;
  return '<li class="ts-keybinds-profile-cell is-active" data-kb-profile-id="' + escapeHtml(profile.id) + '">' +
    '<button type="button" class="ts-keybinds-profile-select" data-kb-profile-menu-open aria-label="' + escapeHtml(labels.chooseProfile) + '">' +
      '<span class="ts-keybinds-profile-icon">' + ICONS.serverCompact + "</span>" +
      '<span class="ts-keybinds-profile-name">' + escapeHtml(profile.name) + "</span>" +
      (active ? '<span class="ts-keybinds-profile-badge">' + escapeHtml(labels.active) + "</span>" : "") +
    "</button>" +
    '<span class="ts-keybinds-profile-actions ' + (canSelect ? "has-profile-menu" : "") + '">' +
      '<button type="button" class="ts-keybinds-icon-button ts-keybinds-profile-edit" data-kb-profile-rename="' + escapeHtml(profile.id) + '" aria-label="' + escapeHtml(labels.renameProfile) + '">' + ICONS.edit + "</button>" +
      (canSelect
        ? '<button type="button" class="ts-keybinds-icon-button ts-keybinds-profile-toggle" data-kb-profile-toggle aria-haspopup="listbox" aria-expanded="' + String(Boolean(profileMenuOpen)) + '" aria-label="' + escapeHtml(labels.chooseProfile) + '">' + ICONS.expand + "</button>"
        : "") +
    "</span>" +
  "</li>";
}

function renderEditingProfileRow(profile, labels) {
  return '<li class="ts-keybinds-profile-cell is-editing" data-kb-profile-edit-kind="' + (profile ? "rename" : "add") + '">' +
    '<span class="ts-keybinds-profile-icon">' + ICONS.serverCompact + "</span>" +
    '<input type="text" class="ts-keybinds-profile-input" data-kb-profile-input value="' + escapeHtml(profile?.name || "") + '" placeholder="' + escapeHtml(labels.newProfile) + '" maxlength="80">' +
    '<button type="button" class="ts-keybinds-icon-button is-success" data-kb-profile-save aria-label="' + escapeHtml(labels.accept) + '">' + ICONS.accept + "</button>" +
    '<button type="button" class="ts-keybinds-icon-button is-danger" data-kb-profile-cancel aria-label="' + escapeHtml(labels.clear) + '">' + ICONS.decline + "</button>" +
  "</li>";
}

function renderProfiles(state, profile, editingProfileId, labels, profileMenuOpen) {
  const editingProfile = state.profiles.find(item => item.id === editingProfileId) || null;
  const orderedProfiles = [
    profile,
    ...state.profiles.filter(item => item.id !== profile.id),
  ];
  return '<section class="ts-keybinds-widget ts-keybinds-profile-widget">' +
    '<div class="ts-keybinds-widget-header"><div class="title">' + escapeHtml(labels.profile) + "</div></div>" +
    '<div class="ts-card ts-keybinds-card ts-keybinds-profile-card">' +
      '<div class="ts-keybinds-profile-bar">' +
        '<ul class="ts-keybinds-profile-list">' +
          (editingProfileId && !editingProfile
            ? renderEditingProfileRow(null, labels)
            : profile.id === editingProfileId
              ? renderEditingProfileRow(profile, labels)
              : renderProfileRow(state, profile, labels, profileMenuOpen)) +
        "</ul>" +
        (!profile.isDefault && state.profiles.length > 1
          ? '<span class="ts-keybinds-profile-bar-action is-activate">' +
              '<button type="button" class="ts-keybinds-profile-activate" data-kb-profile-activate="' + escapeHtml(profile.id) + '">' + escapeHtml(labels.activate) + "</button>" +
            "</span>"
          : "") +
        (!profile.isDefault
          ? '<span class="ts-keybinds-profile-bar-action">' +
              '<button type="button" class="ts-keybinds-icon-button ts-keybinds-profile-delete" data-kb-profile-delete="' + escapeHtml(profile.id) + '" aria-label="' + escapeHtml(labels.deleteProfile) + '">' + ICONS.removeHotkey + "</button>" +
            "</span>"
          : "") +
        '<span class="ts-keybinds-profile-bar-action is-add">' +
          '<button type="button" class="ts-keybinds-icon-button ts-keybinds-profile-add" data-kb-profile-add aria-label="' + escapeHtml(labels.addProfile) + '">' + ICONS.add + "</button>" +
        "</span>" +
      "</div>" +
      (state.profiles.length > 1 && profileMenuOpen
        ? '<ul class="ts-keybinds-profile-menu" role="listbox" aria-label="' + escapeHtml(labels.chooseProfile) + '">' +
            orderedProfiles.map(item => renderProfileOption(state, item, labels)).join("") +
          "</ul>"
        : "") +
      '<p class="ts-keybinds-subtitle ts-keybinds-profile-info">' + escapeHtml(labels.profileInfo) + "</p>" +
    "</div>" +
  "</section>";
}

function renderModeControl(action, mode, index, openModeKey, labels) {
  if (!action.modes) return "";
  const selected = action.modes.includes(mode) ? mode : action.modes[0];
  const modeKey = action.id + ":" + index;
  return '<div class="ts-keybinds-mode-wrap">' +
    '<button type="button" class="ts-keybinds-mode" data-kb-mode-button="' + action.id + '" data-kb-index="' + index + '" aria-haspopup="listbox" aria-expanded="' + String(openModeKey === modeKey) + '">' +
      "<span>" + escapeHtml(modeLabel(selected, labels)) + "</span><i aria-hidden=\"true\"></i>" +
    "</button>" +
    '<div class="ts-keybinds-mode-menu" role="listbox" data-kb-mode-menu="' + modeKey + '" ' + (openModeKey === modeKey ? "" : "hidden") + ">" +
      action.modes.map(option => '<button type="button" role="option" aria-selected="' + String(option === selected) + '" data-kb-mode="' + option + '" data-kb-mode-action="' + action.id + '" data-kb-index="' + index + '">' + escapeHtml(modeLabel(option, labels)) + "</button>").join("") +
    "</div>" +
  "</div>";
}

function renderBindingDetails(binding, language, labels, message, conflict) {
  if (conflict) return '<div class="ts-keybinds-entry-details is-error" role="status">' + escapeHtml(message || labels.conflict) + "</div>";
  if (!binding) {
    return '<div class="ts-keybinds-entry-details is-unset"><button type="button" class="ts-keybinds-choose">' + escapeHtml(labels.choose) + "</button></div>";
  }
  return '<div class="ts-keybinds-entry-details is-bound" title="' + escapeHtml(labels.alreadyBound.replace("{binding}", formatBindingDisplay(binding.combo, language))) + '">' +
    '<span class="ts-keybinds-key">' + escapeHtml(formatBindingDisplay(binding.combo, language)) + "</span>" +
  "</div>";
}

function renderRecordingDetails(record, language, labels) {
  return '<div class="ts-keybinds-entry-details is-recording">' +
    '<span class="' + (record.combo ? "has-combination" : "") + '">' + escapeHtml(record.combo ? formatBindingDisplay(record.combo, language) : labels.pressCombination) + "</span>" +
  "</div>" +
  '<div class="ts-keybinds-entry-status" role="img" aria-label="' + escapeHtml(labels.recording) + '">' + ICONS.recording + "</div>" +
  '<div class="ts-keybinds-entry-actions is-recording">' +
    '<button type="button" class="ts-keybinds-icon-button is-success" data-kb-accept="' + record.actionId + '" data-kb-index="' + record.index + '" aria-label="' + escapeHtml(labels.accept) + '">' + ICONS.accept + "</button>" +
    '<button type="button" class="ts-keybinds-icon-button is-danger" data-kb-clear="' + record.actionId + '" data-kb-index="' + record.index + '" aria-label="' + escapeHtml(labels.clear) + '">' + ICONS.decline + "</button>" +
  "</div>";
}

function renderBoundActions(action, index, canAdd, labels) {
  return '<div class="ts-keybinds-entry-actions is-bound">' +
    (index === 0 && canAdd
      ? '<button type="button" class="ts-keybinds-icon-button ts-keybinds-add-binding" data-kb-add-binding="' + action.id + '" aria-label="' + escapeHtml(labels.addBinding) + '">' + ICONS.add + "</button>"
      : '<span class="ts-keybinds-action-slot" aria-hidden="true"></span>') +
    '<button type="button" class="ts-keybinds-icon-button ts-keybinds-remove-binding" data-kb-remove-binding="' + action.id + '" data-kb-index="' + index + '" aria-label="' + escapeHtml(labels.removeBinding) + '">' + ICONS.removeHotkey + "</button>" +
  "</div>";
}

function renderBindingRow(action, profile, index, binding, bindingCount, language, labels, recording, openModeKey, conflictByKey) {
  const activeRecording = recording?.actionId === action.id && recording?.index === index;
  const conflictKey = action.id + ":" + index;
  const conflict = conflictByKey.get(conflictKey);
  const mode = binding?.mode || profile.defaultModes?.[action.id] || action.modes?.[0] || "";
  return '<div class="ts-keybinds-entry ' + (action.modes ? "has-mode " : "") + (activeRecording ? "is-recording " : "") + '" tabindex="-1" data-kb-action="' + action.id + '" data-kb-index="' + index + '">' +
    '<div class="ts-keybinds-entry-descriptor">' +
      '<span class="ts-keybinds-entry-name">' + escapeHtml(actionLabel(action, labels)) + "</span>" +
      renderModeControl(action, mode, index, openModeKey, labels) +
    "</div>" +
    '<div class="ts-keybinds-entry-value">' +
      (activeRecording
        ? renderRecordingDetails(recording, language, labels)
        : renderBindingDetails(binding, language, labels, conflict?.message, Boolean(conflict))) +
    "</div>" +
    (!activeRecording && binding ? renderBoundActions(action, index, bindingCount < MAX_BINDINGS_PER_ACTION, labels) : "") +
    '<span class="ts-keybinds-entry-highlight" aria-hidden="true"></span>' +
  "</div>";
}

function renderBindings(state, profile, language, labels, recording, openModeKey, conflictByKey) {
  const rows = [];
  for (const action of HOTKEY_ACTIONS) {
    const bindings = profile.bindings[action.id] || [];
    const newRecordingIndex = recording?.actionId === action.id
      ? Math.max(0, Number(recording.index) || 0)
      : -1;
    const rowCount = Math.max(bindings.length, newRecordingIndex + 1);
    if (!rowCount) {
      rows.push(renderBindingRow(action, profile, 0, null, 0, language, labels, recording, openModeKey, conflictByKey));
      continue;
    }
    for (let index = 0; index < rowCount; index += 1) {
      rows.push(renderBindingRow(
        action,
        profile,
        index,
        bindings[index] || null,
        bindings.length,
        language,
        labels,
        recording,
        openModeKey,
        conflictByKey,
      ));
    }
  }
  return '<section class="ts-keybinds-widget ts-keybinds-bindings-widget">' +
    '<div class="ts-keybinds-widget-header"><div class="title">' + escapeHtml(labels.bindings) + "</div></div>" +
    '<div class="ts-card ts-keybinds-card ts-keybinds-bindings-card"><div class="ts-keybinds-list">' + rows.join("") + "</div></div>" +
  "</section>";
}

function renderPage(root, state, language, options) {
  const labels = COPY[normalizeLanguage(language)];
  const profile = selectedKeybindProfile(state);
  root.innerHTML = '<div class="ts-keybinds-body"><div class="ts-keybinds-readability">' +
    renderExactMatch(state, labels) +
    renderProfiles(state, profile, options.editingProfileId, labels, options.profileMenuOpen) +
    renderBindings(state, profile, language, labels, options.recording, options.openModeKey, options.conflicts) +
  "</div></div>";
}

export function keybindSettingsMarkup() {
  return '<div class="ts-keybinds-body"><div class="ts-keybinds-readability"></div></div>';
}

export function setupKeybindSettings({ root, getLanguage = () => "zh", onChange } = {}) {
  if (!root) throw new Error("Key binding settings root is required");
  let state = readKeybindState();
  let recording = null;
  let openModeKey = "";
  let editingProfileId = "";
  let profileMenuOpen = false;
  let conflicts = new Map();
  const activeHolds = new Map();

  function language() {
    return normalizeLanguage(getLanguage());
  }

  function labels() {
    return COPY[language()];
  }

  function render() {
    renderPage(root, state, language(), {
      recording,
      openModeKey,
      editingProfileId,
      profileMenuOpen,
      conflicts,
    });
    const profileRow = root.querySelector(".ts-keybinds-profile-cell");
    const profileCard = root.querySelector(".ts-keybinds-profile-card");
    if (profileRow && profileCard) {
      profileCard.style.setProperty("--kb-profile-row-width", profileRow.getBoundingClientRect().width + "px");
    }
    if (editingProfileId) queueMicrotask(() => root.querySelector("[data-kb-profile-input]")?.focus());
    if (recording) queueMicrotask(() => root.querySelector(".ts-keybinds-entry.is-recording")?.focus?.({ preventScroll: true }));
  }

  function persist(nextState, detail = {}) {
    const normalized = normalizeKeybindState(nextState);
    releaseHeldActions();
    state = writeKeybindState(normalized);
    render();
    onChange?.(state);
    window.dispatchEvent(new CustomEvent(HOTKEY_CHANGED_EVENT, {
      detail: { state, ...detail },
    }));
  }

  function activeProfile() {
    return activeKeybindProfile(state);
  }

  function selectedProfile() {
    return selectedKeybindProfile(state);
  }

  function setConflict(conflictKey, message) {
    conflicts = new Map(conflicts);
    conflicts.set(conflictKey, { message });
    render();
    setTimeout(() => {
      if (!conflicts.has(conflictKey)) return;
      conflicts = new Map(conflicts);
      conflicts.delete(conflictKey);
      render();
    }, 3200);
  }

  function stopRecording({ cancel = false, commit = false } = {}) {
    if (!recording) return;
    if (commit && recording.combo) {
      completeRecording();
      return;
    }
    recording = null;
    render();
  }

  function startRecording(actionId, index = 0) {
    const profile = selectedProfile();
    const action = ACTION_BY_ID.get(actionId);
    if (!action) return;
    const bindings = profile.bindings[actionId] || [];
    const normalizedIndex = Math.max(0, Number(index));
    if (normalizedIndex >= bindings.length && bindings.length >= MAX_BINDINGS_PER_ACTION) {
      setConflict(actionId + ":0", labels().maxBindings);
      return;
    }
    const existing = bindings[normalizedIndex] || null;
    recording = {
      actionId,
      index: Math.min(normalizedIndex, bindings.length),
      combo: "",
      previousCombo: existing?.combo || "",
      targetUuid: existing?.targetUuid || "",
      mode: existing?.mode || profile.defaultModes?.[actionId] || action.modes?.[0] || "",
    };
    openModeKey = "";
    profileMenuOpen = false;
    render();
    root.querySelector(".ts-keybinds-entry.is-recording")?.focus({
      preventScroll: true,
    });
  }

  function recordCombo(combo) {
    if (!recording) return;
    recording = { ...recording, combo };
    render();
  }

  function completeRecording() {
    if (!recording) return;
    const current = recording;
    if (!current.combo) return;
    const conflict = findBindingConflict(state, current.actionId, current.combo, current.index);
    const next = structuredClone(state);
    const profile = next.profiles.find(item => item.id === next.selectedProfileId) || next.profiles[0];
    const action = ACTION_BY_ID.get(current.actionId);
    const bindings = profile.bindings[action.id] || [];
    const mode = action.modes
      ? action.modes.includes(current.mode)
        ? current.mode
        : profile.defaultModes?.[action.id] || action.modes[0]
      : "";
    if (bindings[current.index]) {
      bindings[current.index] = {
        ...bindings[current.index],
        combo: current.combo,
        mode,
        ...(current.targetUuid ? { targetUuid: current.targetUuid } : {}),
      };
    } else {
      bindings[current.index] = {
        combo: current.combo,
        mode,
        ...(current.targetUuid ? { targetUuid: current.targetUuid } : {}),
      };
    }
    profile.bindings[action.id] = bindings;
    recording = null;
    persist(next, { actionId: current.actionId, combo: current.combo });
    if (conflict) {
      const conflictingAction = ACTION_BY_ID.get(conflict.actionId);
      const message = conflictingAction
        ? interpolate(labels().conflict, {
          action: actionLabel(conflictingAction, labels()),
        })
        : labels().conflictWithoutAction;
      document.dispatchEvent(new CustomEvent(HOTKEY_CONFLICT_EVENT, {
        detail: {
          actionId: current.actionId,
          combo: current.combo,
          index: current.index,
          conflictingActionId: conflict.actionId,
          message,
          tag: `hotkey-conflict:${conflict.actionId}:${current.combo}`,
        },
      }));
    }
  }

  function removeBinding(actionId, index) {
    const next = structuredClone(state);
    const profile = next.profiles.find(item => item.id === next.selectedProfileId) || next.profiles[0];
    profile.bindings[actionId]?.splice(index, 1);
    persist(next, { actionId, removed: true });
  }

  function setBindingTarget(actionId, combo, targetUuid = "", index = 0) {
    const action = ACTION_BY_ID.get(actionId);
    const normalizedCombo = normalizeCombo(combo);
    if (!action || !normalizedCombo) return false;
    const next = structuredClone(state);
    const profile = next.profiles.find(item => item.id === next.selectedProfileId) ||
      next.profiles[0];
    const bindings = profile.bindings[actionId] || [];
    const normalizedTarget = typeof targetUuid === "string" ? targetUuid : "";
    let bindingIndex = normalizedTarget
      ? bindings.findIndex(binding => binding.targetUuid === normalizedTarget)
      : -1;
    if (bindingIndex < 0) bindingIndex = normalizedTarget ? bindings.length : Math.max(0, Number(index) || 0);
    if (bindingIndex >= MAX_BINDINGS_PER_ACTION) return false;
    if (normalizedTarget && bindings.some((item, i) => i !== bindingIndex && item.combo === normalizedCombo)) return false;
    bindings[bindingIndex] = {
      ...(bindings[bindingIndex] || {}),
      combo: normalizedCombo,
      mode: action.modes?.includes(bindings[bindingIndex]?.mode)
        ? bindings[bindingIndex].mode
        : action.modes?.[0] || "",
      ...(normalizedTarget ? { targetUuid: normalizedTarget } : {}),
    };
    profile.bindings[actionId] = bindings.slice(0, MAX_BINDINGS_PER_ACTION);
    recording = null;
    persist(next, { actionId, combo: normalizedCombo, targetUuid: normalizedTarget });
    return true;
  }

  function removeBindingsForTarget(actionId, targetUuid) {
    if (!ACTION_BY_ID.has(actionId) || typeof targetUuid !== "string" || !targetUuid) {
      return 0;
    }
    const next = structuredClone(state);
    let removed = 0;
    for (const profile of next.profiles) {
      const bindings = profile.bindings[actionId] || [];
      const retained = bindings.filter(binding => binding.targetUuid !== targetUuid);
      removed += bindings.length - retained.length;
      profile.bindings[actionId] = retained;
    }
    if (!removed) return 0;
    recording = null;
    persist(next, { actionId, targetUuid, removed: true });
    return removed;
  }

  function setMode(actionId, index, mode) {
    const action = ACTION_BY_ID.get(actionId);
    if (!action?.modes?.includes(mode)) return;
    const next = structuredClone(state);
    const profile = next.profiles.find(item => item.id === next.selectedProfileId) || next.profiles[0];
    const binding = profile.bindings[actionId]?.[index];
    if (binding) binding.mode = mode;
    else profile.defaultModes[actionId] = mode;
    openModeKey = "";
    persist(next, { actionId, index, mode });
  }

  function selectProfile(profileId) {
    if (!state.profiles.some(profile => profile.id === profileId)) return;
    const next = structuredClone(state);
    next.selectedProfileId = profileId;
    profileMenuOpen = false;
    stopRecording({ cancel: true });
    persist(next, { selectedProfileId: profileId });
  }

  function activateProfile(profileId) {
    const next = structuredClone(state);
    const profile = next.profiles.find(item => item.id === profileId);
    if (!profile) return;
    next.profiles.forEach(item => { item.isDefault = item.id === profileId; });
    next.activeProfileId = profileId;
    next.selectedProfileId = profileId;
    persist(next, { profileId, activated: true });
  }

  function beginProfileEdit(profileId = "") {
    editingProfileId = profileId || "__new__";
    profileMenuOpen = false;
    stopRecording({ cancel: true });
    render();
  }

  function saveProfileEdit({ fromBlur = false } = {}) {
    if (!editingProfileId) return;
    const input = root.querySelector("[data-kb-profile-input]");
    const name = input?.value.trim() || "";
    const editingExisting = state.profiles.some(profile => profile.id === editingProfileId);
    if (fromBlur && !editingExisting) {
      editingProfileId = "";
      render();
      return;
    }
    if (!name) {
      if (fromBlur) {
        editingProfileId = "";
        render();
        return;
      }
      input?.setCustomValidity(labels().profileNameRequired);
      input?.reportValidity();
      return;
    }
    const next = structuredClone(state);
    const existing = next.profiles.find(profile => profile.id === editingProfileId);
    if (existing) {
      existing.name = name;
    } else {
      if (next.profiles.length >= MAX_PROFILES) {
        setConflict("profile", labels().profileLimit);
        return;
      }
      const profile = {
        id: createId(),
        name,
        isDefault: false,
        bindings: Object.fromEntries(HOTKEY_ACTIONS.map(action => [action.id, []])),
        defaultModes: Object.fromEntries(HOTKEY_ACTIONS.filter(action => action.modes).map(action => [action.id, action.modes[0]])),
      };
      next.profiles.push(profile);
      next.selectedProfileId = profile.id;
    }
    editingProfileId = "";
    persist(next);
  }

  function deleteProfile(profileId) {
    const profile = state.profiles.find(item => item.id === profileId);
    if (!profile || profile.isDefault) return;
    const next = structuredClone(state);
    next.profiles = next.profiles.filter(item => item.id !== profileId);
    if (next.selectedProfileId === profileId) {
      next.selectedProfileId = (next.profiles.find(item => item.isDefault) || next.profiles[0]).id;
    }
    if (next.activeProfileId === profileId) next.activeProfileId = next.profiles[0].id;
    persist(next, { deletedProfileId: profileId });
  }

  root.addEventListener("change", event => {
    if (!event.target.matches("[data-kb-exact]")) return;
    const next = structuredClone(state);
    next.requireExactMatch = event.target.checked;
    persist(next, { requireExactMatch: next.requireExactMatch });
  });

  root.addEventListener("input", event => {
    if (event.target.matches("[data-kb-profile-input]")) event.target.setCustomValidity("");
  });

  root.addEventListener("focusout", event => {
    if (recording && event.target.closest(".ts-keybinds-entry.is-recording")) {
      const nextRow = event.relatedTarget?.closest?.(".ts-keybinds-entry.is-recording");
      if (!nextRow) {
        setTimeout(() => {
          const currentRow = root.querySelector(".ts-keybinds-entry.is-recording");
          if (recording && currentRow && !currentRow.contains(document.activeElement)) {
            stopRecording({ commit: true });
          }
        }, 0);
      }
    }
    if (!event.target.matches("[data-kb-profile-input]") || !editingProfileId) return;
    const editingRow = event.target.closest(".ts-keybinds-profile-cell.is-editing");
    if (editingRow?.contains(event.relatedTarget)) return;
    const editKind = editingRow?.dataset.kbProfileEditKind || "add";
    setTimeout(() => {
      if (!editingProfileId || root.querySelector("[data-kb-profile-input]") !== event.target) return;
      saveProfileEdit({ fromBlur: true, editKind });
    }, 0);
  });

  root.addEventListener("keydown", event => {
    if (event.target.matches("[data-kb-profile-input]")) {
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        saveProfileEdit();
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        editingProfileId = "";
        render();
      }
      return;
    }
    if (!recording) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      stopRecording({ cancel: true });
      return;
    }
    if (event.key === "Tab") {
      stopRecording({ commit: true });
      return;
    }
    if (isIgnoredRecordingKey(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const combo = comboFromEvent(event);
    if (combo) recordCombo(combo);
  });

  root.addEventListener("click", event => {
    const clickedRecording = recording && event.target.closest(".ts-keybinds-entry.is-recording");
    if (recording && !clickedRecording) stopRecording({ commit: true });
    const modeButton = event.target.closest("[data-kb-mode-button]");
    if (modeButton) {
      stopRecording({ commit: true });
      const modeKey = modeButton.dataset.kbModeButton + ":" + modeButton.dataset.kbIndex;
      openModeKey = openModeKey === modeKey ? "" : modeKey;
      render();
      return;
    }
    const modeOption = event.target.closest("[data-kb-mode]");
    if (modeOption) {
      setMode(modeOption.dataset.kbModeAction, Number(modeOption.dataset.kbIndex), modeOption.dataset.kbMode);
      return;
    }
    const addProfile = event.target.closest("[data-kb-profile-add]");
    if (addProfile) {
      beginProfileEdit();
      return;
    }
    const select = event.target.closest("[data-kb-profile-select]");
    if (select) {
      selectProfile(select.dataset.kbProfileSelect);
      return;
    }
    const profileMenuOpenButton = event.target.closest("[data-kb-profile-menu-open]");
    if (profileMenuOpenButton) {
      profileMenuOpen = !profileMenuOpen;
      openModeKey = "";
      render();
      return;
    }
    const profileToggle = event.target.closest("[data-kb-profile-toggle]");
    if (profileToggle) {
      profileMenuOpen = !profileMenuOpen;
      render();
      return;
    }
    const activate = event.target.closest("[data-kb-profile-activate]");
    if (activate) {
      activateProfile(activate.dataset.kbProfileActivate);
      return;
    }
    const rename = event.target.closest("[data-kb-profile-rename]");
    if (rename) {
      beginProfileEdit(rename.dataset.kbProfileRename);
      return;
    }
    const removeProfile = event.target.closest("[data-kb-profile-delete]");
    if (removeProfile) {
      deleteProfile(removeProfile.dataset.kbProfileDelete);
      return;
    }
    if (event.target.closest("[data-kb-profile-save]")) {
      saveProfileEdit();
      return;
    }
    if (event.target.closest("[data-kb-profile-cancel]")) {
      editingProfileId = "";
      render();
      return;
    }
    const accept = event.target.closest("[data-kb-accept]");
    if (accept) {
      completeRecording();
      return;
    }
    const clear = event.target.closest("[data-kb-clear]");
    if (clear) {
      stopRecording({ cancel: true });
      return;
    }
    const addBinding = event.target.closest("[data-kb-add-binding]");
    if (addBinding) {
      const bindings = selectedProfile().bindings[addBinding.dataset.kbAddBinding] || [];
      startRecording(addBinding.dataset.kbAddBinding, bindings.length);
      return;
    }
    const removeBindingButton = event.target.closest("[data-kb-remove-binding]");
    if (removeBindingButton) {
      removeBinding(removeBindingButton.dataset.kbRemoveBinding, Number(removeBindingButton.dataset.kbIndex));
      return;
    }
    const chooseBinding = event.target.closest(".ts-keybinds-choose");
    if (chooseBinding) {
      const row = chooseBinding.closest(".ts-keybinds-entry");
      if (row) startRecording(row.dataset.kbAction, Number(row.dataset.kbIndex));
      return;
    }
    const row = event.target.closest(".ts-keybinds-entry");
    if (row && !recording) {
      const actionId = row.dataset.kbAction;
      const index = Number(row.dataset.kbIndex);
      if (!event.target.closest("button")) {
        startRecording(actionId, index);
      }
    }
  });

  document.addEventListener("pointerdown", event => {
    if (!root.contains(event.target)) {
      if (recording) stopRecording({ commit: true });
      if (profileMenuOpen || openModeKey) {
        profileMenuOpen = false;
        openModeKey = "";
        render();
      }
      return;
    }
    if (openModeKey && !event.target.closest(".ts-keybinds-mode-wrap")) {
      openModeKey = "";
      render();
    }
  });

  window.addEventListener("storage", event => {
    if (event.key === KEYBIND_STORAGE_KEY) sync();
  });

  window.addEventListener("keydown", event => {
    if (recording || event.repeat || document.querySelector("dialog[open]")) return;
    if (isEditableTarget(event.target) && !event.target.closest("button.tree-person, button.channel-item")) return;
    const profile = activeProfile();
    const languageValue = language();
    let handled = false;
    for (const action of HOTKEY_ACTIONS) {
      for (const binding of profile.bindings[action.id] || []) {
        if (!bindingMatches(binding.combo, event, state.requireExactMatch)) continue;
        if (action.behavior === "hold") {
          const key = action.id + ":" + (binding.targetUuid || "");
          const hold = activeHolds.get(key);
          if (hold) {
            hold.combos.add(binding.combo);
          } else {
            activeHolds.set(key, { action, binding, combos: new Set([binding.combo]) });
            dispatchAction(action.id, binding.mode || "", "down", binding.combo, languageValue, binding.targetUuid);
          }
        } else {
          dispatchAction(action.id, binding.mode || "", "pressed", binding.combo, languageValue);
        }
        handled = true;
      }
    }
    if (handled) event.preventDefault();
  }, true);

  window.addEventListener("keyup", event => {
    releaseHeldActions(event);
  }, true);

  window.addEventListener("blur", () => {
    if (recording) stopRecording({ commit: true });
    releaseHeldActions();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releaseHeldActions();
  });

  function dispatchAction(action, mode, phase, combo, languageValue, targetUuid) {
    window.dispatchEvent(new CustomEvent(HOTKEY_ACTION_EVENT, {
      detail: {
        action,
        actionId: action,
        mode,
        phase,
        combo,
        targetUuid,
        display: formatBindingDisplay(combo, languageValue),
      },
    }));
  }

  function releaseHeldActions(event) {
    if (!activeHolds.size) return;
    const languageValue = language();
    for (const [key, { action, binding, combos }] of activeHolds) {
      for (const combo of combos) {
        if (event) {
          const parts = comboParts(combo);
          if (parts.key !== event.code && (!parts.control || event.ctrlKey) &&
              (!parts.alt || event.altKey) && (!parts.shift || event.shiftKey) &&
              (!parts.meta || event.metaKey)) continue;
        }
        combos.delete(combo);
      }
      if (combos.size) continue;
      // Match the original down event even if another binding was released last.
      activeHolds.delete(key);
      dispatchAction(action.id, binding.mode || "", "up", binding.combo, languageValue, binding.targetUuid);
    }
  }

  function sync() {
    const next = readKeybindState();
    // Server updates also refresh settings. A refresh must not simulate keyup.
    if (activeHolds.size && (
      state.activeProfileId !== next.activeProfileId ||
      state.requireExactMatch !== next.requireExactMatch ||
      JSON.stringify(activeProfile().bindings) !== JSON.stringify(activeKeybindProfile(next).bindings)
    )) {
      releaseHeldActions();
    }
    state = next;
    render();
  }

  render();
  return {
    sync,
    finishRecording: () => stopRecording({ commit: true }),
    stopRecording: () => stopRecording({ cancel: true }),
    releaseHeldActions,
    getState: () => structuredClone(state),
    removeBindingsForTarget,
    setBindingTarget,
  };
}

function isEditableTarget(target) {
  return target instanceof Element && Boolean(target.closest(
    "input, textarea, select, button, summary, [contenteditable='true'], [role='textbox'], [role='combobox']"
  ));
}
