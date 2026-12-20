import {
  PERMISSION_GROUP_KIND,
  PERMISSION_ROW_ACTIVATION,
  filterPermissionGroupMembers,
  normalizePermissionGroupDefaultIds,
  permissionGroupActionAvailability,
  permissionGroupBadges,
  permissionGroupDefaultFlags,
  permissionGroupDefaultIdsFromGroups,
  permissionCapabilityEnabled,
  permissionGroupMemberButtonLabel,
  permissionRowActivation,
  permissionRowMenu,
  permissionRowValueKind,
  permissionGroupSections,
  permissionCopyLanguage,
  sortPermissionGroups,
} from "./permission-group-model.js";
import {
  filterServerPermissionRows,
  groupServerPermissionRows,
  normalizeServerPermissionInput,
  readPermissionViewPreferences,
  serverPermissionCategoryLabel,
  writePermissionViewPreferences,
} from "./server-permissions-workspace.js";
import { createServerIconPreviews, showServerIcon, validIconId } from "./server-icon-previews.js";
import { loadPermissionLabels, localizedPermissionDescription } from "./permission-labels.js";

let permissionGroupsOverviewQuery = "";

const COPY = {
  en: {
    title: "Permission Groups",
    close: "Close",
    back: "Back",
    serverGroups: "Server Groups",
    channelGroups: "Channel Groups",
    serverGroup: "Server group",
    channelGroup: "Channel group",
    channelPermissions: "Channel permissions",
    searchGroups: "Search",
    customPermissions: "Custom Permissions",
    channels: "Channels",
    clients: "Clients",
    dropTargetInfo: "Drop a client or channel here to edit its permissions",
    dropChannelClientTargetInfo: "Drop a client here to edit their permissions within the channel they are currently in",
    dropTargetUnavailable: "This TeamSpeak item is no longer visible",
    dropTargetOtherServer: "This TeamSpeak item belongs to a different server connection",
    dropTargetFailed: "Could not open permissions for the dropped item",
    search: "Search permissions",
    searchMembers: "Search",
    options: "Permission options",
    assignedOnly: "Show only granted",
    descriptions: "Show descriptions",
    valueTypes: "Show value types",
    expandAll: "Expand all",
    collapseAll: "Collapse all",
    refresh: "Refresh",
    loadClientList: "Load Client List",
    filtered: "Filtered: {count}",
    hidden: "Hidden: {count}",
    loadingGroups: "Loading groups…",
    loadingPermissions: "Loading permissions…",
    noGroups: "No groups are available",
    noMatches: "No matching permissions",
    noResults: "No results",
    nobody: "Nobody",
    readonly: "You can view this group, but the server does not allow you to edit its permissions.",
    denied: "You do not have permission to view this group's permission entries.",
    add: "Add",
    addPermission: "Add Permission",
    cancel: "Cancel",
    remove: "Remove",
    removePermission: "Remove Permission",
    copyName: "Copy Permission Name",
    addNegateFlag: "Add Negate Flag",
    removeNegateFlag: "Remove Negate Flag",
    addSkipFlag: "Add Skip Flag",
    removeSkipFlag: "Remove Skip Flag",
    copyFailed: "Could not copy the permission name",
    serverIcons: "Server Icons",
    valueOverview: "Value overview",
    value: "Value",
    negated: "Negated",
    skip: "Skip",
    negateTooltip: "Cap permission to this value on server groups",
    skipTooltip: "Ignores channel and channel group permissions",
    saved: "Permission updated",
    updateFailed: "Permission update failed",
    guest: "Guest",
    serverGuest: "Server Guests",
    channelGuest: "Channel Guests",
    channelAdmin: "Channel Admins",
    newGroup: "New Group",
    rename: "Rename",
    delete: "Delete",
    setServerGuest: "Server Guests",
    setChannelGuest: "Channel Guests",
    setChannelAdmin: "Channel Admins",
    members: "Members",
    loadingMembers: "Loading members…",
    warning: "Warning",
    deleteGroup: "Are you sure you want to delete the group",
    confirmDelete: "I'm sure",
    confirm: "Confirm",
    removeMemberWarning: "Are you sure you want to remove {client} from group {group}?",
    createFailed: "Could not create the group",
    renameFailed: "Could not rename the group",
    deleteFailed: "Could not delete the group",
    defaultFailed: "Could not set the default group",
    groupsFailed: "Could not load permission groups",
    groupsDenied: "You do not have permission to view groups",
    membersFailed: "Could not load group members",
    memberRemoveFailed: "Could not remove the member from the group",
    unknownRoot: "Other",
    types: { boolean: "bool", integer: "num", power: "pow", icon: "icon" },
  },
  zh: {
    title: "权限组",
    close: "关闭",
    back: "返回",
    serverGroups: "服务器组",
    channelGroups: "频道组",
    serverGroup: "服务器组",
    channelGroup: "频道组",
    channelPermissions: "频道权限",
    searchGroups: "搜索",
    customPermissions: "自定义权限",
    channels: "频道",
    clients: "客户端",
    dropTargetInfo: "将客户端或频道拖放到此处以编辑其权限",
    dropChannelClientTargetInfo: "将客户端拖放到此处以编辑其在当前所在频道内的权限",
    dropTargetUnavailable: "此 TeamSpeak 项目已不可见",
    dropTargetOtherServer: "此 TeamSpeak 项目属于其他服务器连接",
    dropTargetFailed: "无法打开拖放项目的权限",
    search: "搜索权限",
    searchMembers: "搜索",
    options: "权限选项",
    assignedOnly: "仅显示已授予的权限",
    descriptions: "显示描述",
    valueTypes: "显示值类型",
    expandAll: "全部展开",
    collapseAll: "全部折叠",
    refresh: "刷新",
    loadClientList: "加载客户端列表",
    filtered: "筛选：{count}",
    hidden: "隐藏：{count}",
    loadingGroups: "正在读取组…",
    loadingPermissions: "正在读取权限…",
    noGroups: "没有可用的组",
    noMatches: "没有符合条件的权限",
    noResults: "无结果",
    nobody: "暂无成员",
    readonly: "你可以查看该组，但服务器不允许你编辑其权限。",
    denied: "你没有权限查看该组的权限条目。",
    add: "添加",
    addPermission: "添加权限",
    cancel: "取消",
    remove: "移除",
    removePermission: "移除权限",
    copyName: "复制权限名称",
    addNegateFlag: "添加否定标志",
    removeNegateFlag: "移除否定标志",
    addSkipFlag: "添加跳过标志",
    removeSkipFlag: "移除跳过标志",
    copyFailed: "无法复制权限名称",
    serverIcons: "服务器图标",
    valueOverview: "值概览",
    value: "值",
    negated: "否定",
    skip: "跳过",
    negateTooltip: "将服务器组的权限上限设为此值",
    skipTooltip: "忽略频道和频道组权限",
    saved: "权限已更新",
    updateFailed: "权限更新失败",
    guest: "访客",
    serverGuest: "服务器访客",
    channelGuest: "频道访客",
    channelAdmin: "频道管理员",
    newGroup: "新组",
    rename: "重命名",
    delete: "删除",
    setServerGuest: "服务器访客",
    setChannelGuest: "频道访客",
    setChannelAdmin: "频道管理员",
    members: "成员",
    loadingMembers: "正在读取成员…",
    warning: "警告",
    deleteGroup: "您确定要删除该组吗",
    confirmDelete: "我确定",
    confirm: "确认",
    removeMemberWarning: "您确定要将 {client} 从组 {group} 中移除吗？",
    createFailed: "无法创建组",
    renameFailed: "无法重命名组",
    deleteFailed: "无法删除组",
    defaultFailed: "无法设置默认组",
    groupsFailed: "无法读取权限组",
    groupsDenied: "权限不足，无法显示组",
    membersFailed: "无法读取组成员",
    memberRemoveFailed: "无法将该成员从组中移除",
    unknownRoot: "其他",
    types: { boolean: "布尔", integer: "整数", power: "权限值", icon: "图标" },
  },
};

const GROUP_COPY = {
  serverGroups: COPY.en.serverGroups,
  channelGroups: COPY.en.channelGroups,
  guest: COPY.en.guest,
  serverGuest: COPY.en.serverGuest,
  channelGuest: COPY.en.channelGuest,
  channelAdmin: COPY.en.channelAdmin,
  newGroup: COPY.en.newGroup,
  members: COPY.en.members,
};

const SERVER_COPY = {
  serverGroups: COPY.zh.serverGroups,
  channelGroups: COPY.zh.channelGroups,
  guest: COPY.zh.guest,
  serverGuest: COPY.zh.serverGuest,
  channelGuest: COPY.zh.channelGuest,
  channelAdmin: COPY.zh.channelAdmin,
  newGroup: COPY.zh.newGroup,
  members: COPY.zh.members,
};

function node(tag, className = "", text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

function icon(name, className = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "/ts-icons.svg#" + name);
  svg.append(use);
  return svg;
}

function simpleCell({
  input = null,
  iconNode,
  text = "",
  badge = "",
  badgeClass = "",
  actionable = true,
  rowClass = "",
  accessory = null,
}) {
  const row = node(
    "li",
    ("tsv-item tsv-item-active-secondary " +
      (input ? "tsv-item-has-input " : "") +
      rowClass).trim(),
  );
  const cell = node(
    "div",
    input ? "tsv-item-container tsv-editor" : actionable
      ? "tsv-item-container tsv-action"
      : "tsv-item-container",
  );
  const cellContent = node("div", "tsv-item-content");
  cellContent.append(iconNode);
  if (input) {
    cellContent.append(input);
  } else if (text) {
    const textSlot = node("div", "tsv-item-text tsv-flex-grow");
    textSlot.append(node("div", "tsv-text-truncate", text));
    if (badge) {
      textSlot.append(node("span", ("tsv-item-badge-count " + badgeClass).trim(), badge));
    }
    cellContent.append(textSlot);
  }
  cell.append(cellContent);
  row.append(cell);
  if (accessory) row.append(accessory);
  if (actionable) row.append(node("div", "tsv-item-highlight"));
  return { row, cell, cellContent };
}

function iconButton(label, iconName, action, className = "") {
  const button = node("button", "server-permissions-icon-button " + className);
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.append(icon(iconName));
  button.addEventListener("click", action);
  return button;
}

function textButton(label, action, className = "") {
  const button = node("button", "server-permissions-button " + className, label);
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

let activeMenuClose = null;

function closeMenus() {
  const close = activeMenuClose;
  activeMenuClose = null;
  close?.();
  document.querySelectorAll(".server-permissions-popup-menu").forEach(menu => menu.remove());
}

function openMenu(point, actions, { minWidth = 0 } = {}) {
  closeMenus();
  const menu = node(
    "div",
    "tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding server-permissions-popup-menu",
  );
  menu.setAttribute("role", "menu");
  menu.style.left = Math.max(8, point?.x ?? 8) + "px";
  menu.style.top = Math.max(8, point?.y ?? 8) + "px";
  if (minWidth > 0) menu.style.minWidth = minWidth + "px";
  for (const action of actions) {
    if (!action) continue;
    const { row } = simpleCell({
      iconNode: action.iconNode ?? icon(action.icon ?? "empty"),
      text: action.label,
      actionable: action.disabled !== true,
      rowClass: action.destructive ? "destructive" : "",
    });
    row.setAttribute("role", "menuitem");
    row.setAttribute("aria-disabled", String(action.disabled === true));
    row.addEventListener("click", () => {
      if (action.disabled === true) return;
      closeMenus();
      void action.action?.();
    });
    menu.append(row);
  }
  document.body.append(menu);
  const bounds = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(point?.x ?? 8, innerWidth - bounds.width - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(point?.y ?? 8, innerHeight - bounds.height - 8)) + "px";
  let cancelled = false;
  let attached = false;
  const onResize = () => closeMenus();
  const dismiss = event => {
    if (event.type === "keyup") {
      if (event.key !== "Escape" && event.keyCode !== 27) return;
      event.preventDefault();
    } else if (event.type === "click") {
      if (menu.contains(event.target)) return;
      event.preventDefault();
    } else {
      return;
    }
    closeMenus();
  };
  activeMenuClose = () => {
    cancelled = true;
    if (attached) {
      document.removeEventListener("click", dismiss, true);
      document.removeEventListener("keyup", dismiss);
      window.removeEventListener("resize", onResize);
    }
    menu.remove();
  };
  queueMicrotask(() => {
    if (cancelled || !menu.isConnected) return;
    attached = true;
    document.addEventListener("click", dismiss, true);
    document.addEventListener("keyup", dismiss);
    window.addEventListener("resize", onResize);
  });
  return menu;
}

function openConfirmation(point, {
  title,
  subtitle,
  cancelLabel,
  confirmLabel,
  checkboxLabel,
  requiresCheckbox = false,
}) {
  closeMenus();
  return new Promise(resolve => {
    const panel = node(
      "div",
      "permission-group-confirmation tsv-user-input-dialog tsv-list tsv-list-compact tsv-no-padding",
    );
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", subtitle);

    const cancelList = node("ul");
    const close = node("li", "tsv-item permission-group-confirmation-cancel");
    close.setAttribute("role", "button");
    close.tabIndex = 0;
    const closeContent = node("div", "tsv-item-content");
    const closeText = node("div", "tsv-item-text");
    closeText.append(icon("item_close"), node("span", "", cancelLabel));
    closeContent.append(closeText);
    close.append(closeContent, node("div", "tsv-item-highlight"));
    const cancel = () => finish(false);
    close.addEventListener("click", cancel);
    close.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        cancel();
      }
    });
    cancelList.append(close);

    const titleElement = node("div", "tsv-user-input-dialog-title", title);
    const subtitleElement = node("div", "tsv-user-input-dialog-subtitle");
    const message = node("pre", "", subtitle);
    subtitleElement.append(message);
    const option = node("div", "tsv-user-input-dialog-option permission-group-confirmation-option");
    const checkLabel = node("label", "tsv-user-input-dialog-option-label", checkboxLabel ?? "");
    checkLabel.htmlFor = "permission-group-confirmation-checkbox";
    const checked = document.createElement("input");
    checked.id = "permission-group-confirmation-checkbox";
    checked.type = "checkbox";
    option.append(checkLabel, checked);
    const actions = node("div", "tsv-user-input-dialog-action permission-group-confirmation-actions");
    const confirm = textButton(confirmLabel, () => {
      if (requiresCheckbox && !checked.checked) {
        checked.focus();
        return;
      }
      finish(true);
    }, "tsv-button tsv-button-filled-warning permission-group-confirmation-confirm");

    if (requiresCheckbox) {
      panel.append(cancelList, titleElement, subtitleElement, option);
      checked.addEventListener("change", () => {
        confirm.disabled = !checked.checked;
      });
      confirm.disabled = true;
    } else {
      panel.append(cancelList, titleElement, subtitleElement);
    }
    actions.append(confirm);
    panel.append(actions);
    document.body.append(panel);

    const bounds = panel.getBoundingClientRect();
    panel.style.left = Math.max(8, Math.min(point?.x ?? 8, innerWidth - bounds.width - 8)) + "px";
    panel.style.top = Math.max(8, Math.min(point?.y ?? 8, innerHeight - bounds.height - 8)) + "px";

    let settled = false;
    let attached = false;
    function finish(confirmed) {
      if (settled) return;
      settled = true;
      if (activeMenuClose === closeCallback) activeMenuClose = null;
      if (attached) {
        document.removeEventListener("click", dismiss, true);
        document.removeEventListener("keyup", dismiss);
        window.removeEventListener("resize", onResize);
      }
      panel.remove();
      resolve(confirmed);
    }
    const closeCallback = () => finish(false);
    const onResize = () => finish(false);
    function dismiss(event) {
      if (event.type === "keyup") {
        if (event.key !== "Escape" && event.keyCode !== 27) return;
        event.preventDefault();
      } else if (event.type === "click") {
        if (panel.contains(event.target)) return;
        event.preventDefault();
      } else {
        return;
      }
      finish(false);
    }

    activeMenuClose = closeCallback;
    queueMicrotask(() => {
      if (settled || !panel.isConnected) return;
      attached = true;
      document.addEventListener("click", dismiss, true);
      document.addEventListener("keyup", dismiss);
      window.addEventListener("resize", onResize);
    });
  });
}

function message(error, fallback) {
  if (typeof error === "string" && error) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error?.message === "string" && error.message) return error.message;
  return fallback;
}

function permissionDeniedError(error) {
  const detail = message(error, "");
  return /\bid=2568\b/.test(detail) ||
    /insufficient (?:client )?permissions/i.test(detail);
}

export const PERMISSION_DROP_REGION = Object.freeze({
  primary: "primary",
  additional: "additional",
});

const PERMISSION_DRAG_TYPE_PREFIX = "x-ts-dnd-type/";

function dataTransferTypes(dataTransfer) {
  const types = dataTransfer?.types;
  if (!types) return [];
  try {
    return Array.from(types, value => String(value).toLowerCase());
  } catch {
    return [];
  }
}

function readDataTransfer(dataTransfer, type) {
  try {
    const value = dataTransfer?.getData?.(type);
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

function firstDragIdentifier(value) {
  if (typeof value !== "string") return "";
  const identifier = value.split(",").map(part => part.trim()).find(part =>
    part && part !== "NaN" && part !== "undefined" && part !== "null"
  );
  return identifier ?? "";
}

function identifierFromDragType(types, prefix) {
  const type = types.find(value => value.startsWith(prefix));
  return type ? type.slice(prefix.length) : "";
}

function dragKind(dataTransfer, types) {
  const declared = readDataTransfer(dataTransfer, "x-ts-dnd-type-id").toLowerCase();
  if (declared === "client" || declared === "channel") return declared;
  if (declared === "member") return "client";
  if (types.includes(PERMISSION_DRAG_TYPE_PREFIX + "client")) return "client";
  if (types.includes(PERMISSION_DRAG_TYPE_PREFIX + "member")) return "client";
  if (types.includes(PERMISSION_DRAG_TYPE_PREFIX + "channel")) return "channel";
  return "";
}

function dragTextFallback(dataTransfer) {
  const text = readDataTransfer(dataTransfer, "text/plain");
  if (!text) return {};
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

/**
 * Reads the same drag-and-drop MIME contract used by the TeamSpeak 6 tree.
 * Values are generally unreadable during dragenter, so this also falls back
 * to the type-name identifiers present in DataTransfer.types at that phase.
 */
export function readPermissionDragPayload(dataTransfer) {
  const types = dataTransferTypes(dataTransfer);
  const fallback = dragTextFallback(dataTransfer);
  const fallbackKind = typeof fallback.type === "string"
    ? fallback.type.trim().toLowerCase()
    : "";
  const declaredKind = dragKind(dataTransfer, types) ||
    (fallbackKind === "client" || fallbackKind === "member"
      ? "client"
      : fallbackKind === "channel" ? "channel" : "");
  if (!declaredKind) return null;

  const identifier = declaredKind === "client"
    ? firstDragIdentifier(readDataTransfer(dataTransfer, "x-ts-client-id")) ||
      firstDragIdentifier(fallback.client_id) ||
      firstDragIdentifier(identifierFromDragType(types, "x-ts-client/"))
    : firstDragIdentifier(readDataTransfer(dataTransfer, "x-ts-channel-id")) ||
      firstDragIdentifier(fallback.channel_id) ||
      firstDragIdentifier(identifierFromDragType(types, "x-ts-channel/"));
  if (!identifier) return null;

  const handlerId = firstDragIdentifier(
    readDataTransfer(dataTransfer, "x-ts-schandler-id"),
  ) ||
    firstDragIdentifier(fallback.sc_handler_id ?? fallback.schandler_id) ||
    firstDragIdentifier(identifierFromDragType(types, "x-ts-schandler/"));

  return {
    kind: declaredKind,
    id: identifier,
    handlerId: handlerId || null,
  };
}

function sameTargetIdentifier(left, right) {
  return String(left) === String(right);
}

function normalizeExpectedHandlerId(value) {
  if (value === null || value === undefined || value === "") return null;
  return firstDragIdentifier(String(value));
}

/**
 * Resolves an already-read drag payload to a live target from the current
 * server catalog. The browser protects DataTransfer contents until drop, so
 * the workspace caches this shape during the trusted dragstart event.
 */
export function resolvePermissionDragPayload(payload, {
  serverHandlerId = "0",
  clients = [],
  channels = [],
} = {}) {
  if (!payload) return null;
  const expectedHandlerId = normalizeExpectedHandlerId(serverHandlerId);
  if (payload.handlerId === null || expectedHandlerId === null ||
      payload.handlerId !== expectedHandlerId) {
    return null;
  }
  const candidates = payload.kind === "client" ? clients : channels;
  if (!Array.isArray(candidates)) return null;
  const target = candidates.find(candidate =>
    candidate &&
    (candidate.targetKind === undefined || candidate.targetKind === payload.kind) &&
    candidate.id !== null &&
    candidate.id !== undefined &&
    sameTargetIdentifier(candidate.id, payload.id)
  );
  if (!target) return null;
  return {
    ...payload,
    target,
  };
}

/**
 * Resolves a native TS6 drag payload to a live target from the current
 * server catalog. This rejects stale IDs, NaN values and drags from another
 * server connection.
 */
export function resolvePermissionDragTarget(dataTransfer, context) {
  return resolvePermissionDragPayload(readPermissionDragPayload(dataTransfer), context);
}

function emptyPermissionDropState() {
  return {
    target: null,
    region: PERMISSION_DROP_REGION.primary,
  };
}

export function permissionDropStateOnEnter(target) {
  if (!target) return emptyPermissionDropState();
  return {
    target,
    region: PERMISSION_DROP_REGION.primary,
  };
}

export function permissionDropStateOnMove(state, clientY, primaryBottom) {
  if (!state?.target) return emptyPermissionDropState();
  const useAdditional =
    state.target.kind === "client" &&
    Number.isFinite(clientY) &&
    Number.isFinite(primaryBottom) &&
    clientY > primaryBottom;
  const region = useAdditional
    ? PERMISSION_DROP_REGION.additional
    : PERMISSION_DROP_REGION.primary;
  return state.region === region ? state : { ...state, region };
}

export function permissionDropStateOnLeave() {
  return emptyPermissionDropState();
}

export function permissionDropAction(state) {
  if (!state?.target) return null;
  if (state.target.kind === "channel") {
    return {
      kind: "channel",
      target: state.target.target,
    };
  }
  return {
    kind: state.region === PERMISSION_DROP_REGION.additional
      ? "channelClient"
      : "client",
    target: state.target.target,
  };
}

export function permissionRowIsEditable(report, row) {
  return report?.canList === true && row !== null && row !== undefined;
}

export function normalizeFixedTarget(target) {
  if (target === null || target === undefined) return null;
  if (typeof target !== "object") throw new TypeError("A fixed permission target must be an object");
  if (target.scope !== "channel" && target.scope !== PERMISSION_GROUP_KIND.channel) {
    throw new TypeError("The fixed permission target must use the channel scope");
  }
  if (target.channelId === null || target.channelId === undefined ||
      String(target.channelId).trim() === "") {
    throw new TypeError("A fixed channel permission target requires a channelId");
  }
  return Object.freeze({
    scope: "channel",
    channelId: target.channelId,
    name: String(target.name ?? "").trim(),
  });
}

export function unwrapGroups(result, deniedMessage = "") {
  if (Array.isArray(result)) {
    const defaultGroupIds = permissionGroupDefaultIdsFromGroups(result);
    return {
      groups: result,
      capabilities: {},
      error: null,
      ...(defaultGroupIds.available ? { defaultGroupIds } : {}),
    };
  }
  const listDenied = result?.capabilities?.list === false ||
    permissionDeniedError(result?.error);
  const groups = Array.isArray(result?.groups) ? result.groups : [];
  const resultDefaultGroupIds = normalizePermissionGroupDefaultIds(result?.defaultGroupIds);
  const defaultGroupIds = resultDefaultGroupIds.available
    ? resultDefaultGroupIds
    : permissionGroupDefaultIdsFromGroups(groups);
  return {
    groups,
    capabilities: {
      ...(result?.capabilities && typeof result.capabilities === "object"
        ? result.capabilities
        : {}),
      ...(listDenied ? { list: false } : {}),
    },
    error: result?.error ?? (listDenied ? deniedMessage : null),
    ...(defaultGroupIds.available ? { defaultGroupIds } : {}),
  };
}

function preferredDefaultGroupIds(...values) {
  for (const value of values) {
    const normalized = Array.isArray(value)
      ? permissionGroupDefaultIdsFromGroups(value)
      : normalizePermissionGroupDefaultIds(value);
    if (normalized.available) return normalized;
  }
  return normalizePermissionGroupDefaultIds(undefined);
}

function unwrapReport(result) {
  if (result?.rows && result?.scope && result?.groupId) return { report: result, error: null };
  return { report: result?.report ?? null, error: result?.error ?? null };
}

export function unwrapFixedReport(result) {
  const direct = result && Array.isArray(result.rows) && result.scope ? result : null;
  const report = result?.report ?? direct;
  return {
    report: report ?? null,
    error: result?.error ?? report?.error ?? null,
  };
}

function normalizeFixedReport(value, target) {
  return {
    ...value,
    scope: value.scope || target.scope,
    channelId: value.channelId ?? target.channelId,
  };
}

function unwrapMembers(result) {
  if (Array.isArray(result)) return { members: result, capabilities: {}, error: null };
  return {
    members: Array.isArray(result?.members) ? result.members : [],
    capabilities: result?.capabilities && typeof result.capabilities === "object"
      ? result.capabilities
      : {},
    error: result?.error ?? null,
  };
}

export function normalizeGroupDirectoryCapabilities(value) {
  if (!value || typeof value !== "object") return {};
  const result = { ...value };
  delete result.removeMembers;
  return result;
}

export function reconcileGroupCatalogs(previous, server, channel) {
  const keepKnownGroups = (previousGroups, result) => {
    const known = Array.isArray(previousGroups) ? previousGroups : [];
    if (result?.capabilities?.list !== false && !result?.error) {
      return Array.isArray(result?.groups) ? result.groups : [];
    }
    if (known.length > 0) return known;
    return Array.isArray(result?.groups) ? result.groups : [];
  };
  return {
    server: keepKnownGroups(previous?.server, server),
    channel: keepKnownGroups(previous?.channel, channel),
  };
}

export function createGroupMemberCapabilityState(scope, groupId, capabilities) {
  if (groupId === null || groupId === undefined || String(groupId).trim() === "") return null;
  return {
    scope: scope === PERMISSION_GROUP_KIND.channel ? PERMISSION_GROUP_KIND.channel
      : PERMISSION_GROUP_KIND.server,
    groupId: String(groupId),
    capabilities: capabilities && typeof capabilities === "object" ? { ...capabilities } : {},
  };
}

export function groupMemberCapabilityEnabled(state, scope, groupId, capability) {
  if (!state || state.scope !== scope || state.groupId !== String(groupId)) return false;
  return state.capabilities[capability] === true;
}

const PERMISSION_GROUPS_STYLESHEET = new URL(
  "../css/permission-groups-workspace.css",
  import.meta.url,
).href;

function ensurePermissionGroupsWorkspaceStyles() {
  if (typeof document === "undefined" || !document.head) return;
  const existing = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .some(link => link.href === PERMISSION_GROUPS_STYLESHEET);
  if (existing) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = PERMISSION_GROUPS_STYLESHEET;
  link.dataset.ts6PermissionGroupsWorkspace = "";
  document.head.append(link);
}

export function createPermissionGroupsWorkspace({
  container,
  api,
  language = "en",
  fixedTarget: rawFixedTarget = null,
  back = null,
  close = () => {},
}) {
  if (!(container instanceof Element)) throw new TypeError("A valid permission workspace container is required");
  const fixedTarget = normalizeFixedTarget(rawFixedTarget);
  if (!api) throw new TypeError("Permission workspace API is incomplete");
  if (fixedTarget && (typeof api.readFixedPermissions !== "function" ||
      typeof api.writeFixedPermission !== "function")) {
    throw new TypeError("Fixed permission workspace API is incomplete");
  }
  if (!fixedTarget && (typeof api.readGroups !== "function" ||
      typeof api.readPermissions !== "function" || typeof api.writePermission !== "function")) {
    throw new TypeError("Permission workspace API is incomplete");
  }

  const copyLanguage = permissionCopyLanguage(language);
  const copy = COPY[copyLanguage] ?? COPY.en;
  const groupCopy = copyLanguage === "zh" ? SERVER_COPY : GROUP_COPY;
  let permissionLabels = null;
  void loadPermissionLabels().then(labels => {
    permissionLabels = labels;
    if (report && view === "details") renderView();
  });
  const root = node(
    "section",
    "tsv-view tsv-server-perms server-permissions-workspace permission-groups-workspace ts-permission-details",
  );
  root.setAttribute("aria-label", copy.title);

  const header = node("header", "server-permissions-header");
  const backButton = iconButton(copy.back, "navigation_back", () => navigateBack(), "server-permissions-back");
  const groupNavigationButton = iconButton(copy.serverGroups, "item_menu", event => {
    showGroupNavigation(event.currentTarget);
  }, "server-permissions-group-navigation");
  groupNavigationButton.hidden = true;
  const heading = node("div", "server-permissions-heading");
  const headingTitle = node("h2", "", copy.title);
  headingTitle.id = "server-permissions-workspace-title";
  const headingSubtitle = node("p", "", "");
  heading.append(headingTitle, headingSubtitle);
  const closeButton = iconButton(copy.close, "item_close", () => close(), "server-permissions-close");
  header.append(backButton, groupNavigationButton, heading, closeButton);

  const tools = node("div", "server-permissions-tools");
  const search = document.createElement("input");
  search.type = "search";
  search.className = "ts-input has-addon-left permission-groups-native-search-input";
  search.placeholder = copy.searchGroups;
  search.setAttribute("aria-label", copy.searchGroups);
  const options = node("details", "server-permissions-options");
  const optionsButton = node("summary", "server-permissions-icon-button");
  optionsButton.setAttribute("aria-label", copy.options);
  optionsButton.title = copy.options;
  optionsButton.append(icon("item_menu"));
  const optionsPanel = node("div", "server-permissions-options-panel");
  optionsPanel.setAttribute("role", "menu");
  const viewPreferences = readPermissionViewPreferences();
  const assignedOnly = document.createElement("input");
  assignedOnly.type = "checkbox";
  assignedOnly.checked = viewPreferences.assignedOnly;
  const showDescriptions = document.createElement("input");
  showDescriptions.type = "checkbox";
  showDescriptions.checked = viewPreferences.descriptions;
  const showValueTypes = document.createElement("input");
  showValueTypes.type = "checkbox";
  showValueTypes.checked = viewPreferences.valueTypes;

  function checkOption(input, text) {
    input.className = "server-permissions-option-input";
    const label = node("label", "server-permissions-option");
    const indicator = icon(
      input.checked ? "checkbox_checked" : "checkbox_unchecked",
      "server-permissions-option-icon",
    );
    label.setAttribute("role", "menuitemcheckbox");
    label.append(input, indicator, node("span", "server-permissions-option-label", text));
    const update = () => {
      indicator
        .querySelector("use")
        ?.setAttribute(
          "href",
          "/ts-icons.svg#" + (input.checked ? "checkbox_checked" : "checkbox_unchecked"),
        );
      label.setAttribute("aria-checked", String(input.checked));
    };
    input.addEventListener("change", () => {
      update();
      options.open = false;
    });
    update();
    return label;
  }

  function actionOption(label, iconName, action) {
    const button = node("button", "server-permissions-button");
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.append(
      icon(iconName, "server-permissions-option-icon"),
      node("span", "server-permissions-option-label", label),
    );
    button.addEventListener("click", () => {
      options.open = false;
      action();
    });
    return button;
  }

  optionsPanel.append(
    checkOption(assignedOnly, copy.assignedOnly),
    checkOption(showDescriptions, copy.descriptions),
    checkOption(showValueTypes, copy.valueTypes),
    actionOption(copy.collapseAll, "item_collapse", () => setAllCategoriesOpen(false)),
    actionOption(copy.expandAll, "item_expand", () => setAllCategoriesOpen(true)),
    actionOption(
      copy.refresh,
      "refresh",
      () => void (fixedTarget ? loadFixedDetails(true) : loadDetails(true)),
    ),
  );
  if (!fixedTarget) {
    optionsPanel.append(actionOption(copy.loadClientList, "refresh", () => void loadMembers(true)));
  }
  options.append(optionsButton, optionsPanel);
  tools.append(search, options);

  const status = node("p", "server-permissions-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const content = node("div", "server-permissions-content");
  const dropzone = node(
    "div",
    "tsv-modal-overlay tsv-dropzone-container permission-groups-dropzone hidden",
  );
  dropzone.dataset.permissionControl = "dropzone";
  dropzone.setAttribute("aria-hidden", "true");
  const dropzoneInner = node("div", "tsv-modal-overlay-inner");
  const primaryDropRegion = node(
    "div",
    "tsv-dropzone-region permission-groups-dropzone-primary",
  );
  primaryDropRegion.setAttribute("role", "region");
  primaryDropRegion.setAttribute("aria-label", copy.dropTargetInfo);
  const primaryTitle = node("div", "tsv-dropzone-region-title");
  primaryTitle.hidden = true;
  const primaryText = node("p", "", copy.dropTargetInfo);
  primaryDropRegion.append(primaryTitle, primaryText);
  const additionalDropRegion = node(
    "div",
    "tsv-dropzone-region additional permission-groups-dropzone-additional passive",
  );
  additionalDropRegion.setAttribute("role", "region");
  additionalDropRegion.setAttribute(
    "aria-label",
    copy.dropChannelClientTargetInfo,
  );
  additionalDropRegion.hidden = true;
  additionalDropRegion.append(node("p", "", copy.dropChannelClientTargetInfo));
  dropzoneInner.append(primaryDropRegion, additionalDropRegion);
  dropzone.append(dropzoneInner);
  root.append(header, tools, status, content, dropzone);
  const tooltip = node("div", "server-permissions-tooltip");
  tooltip.id = "permission-groups-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  root.append(tooltip);
  container.replaceChildren(root);
  ensurePermissionGroupsWorkspaceStyles();

  let tooltipTimer = 0;
  let tooltipAnchor = null;

  function hideTooltip() {
    window.clearTimeout(tooltipTimer);
    tooltipTimer = 0;
    if (tooltipAnchor) tooltipAnchor.removeAttribute("aria-describedby");
    tooltipAnchor = null;
    tooltip.hidden = true;
  }

  function showTooltip(anchor, text) {
    if (!root.isConnected || !anchor.isConnected) return;
    tooltip.textContent = text;
    tooltip.hidden = false;
    const anchorRect = anchor.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(
      window.innerWidth - tooltipRect.width - 8,
      anchorRect.left + (anchorRect.width - tooltipRect.width) / 2,
    ));
    const top = Math.max(8, anchorRect.top - tooltipRect.height - 7);
    tooltip.style.left = left + "px";
    tooltip.style.top = top + "px";
    anchor.setAttribute("aria-describedby", tooltip.id);
    tooltipAnchor = anchor;
  }

  function attachTooltip(anchor, text) {
    const schedule = () => {
      window.clearTimeout(tooltipTimer);
      tooltipTimer = window.setTimeout(() => showTooltip(anchor, text), 350);
    };
    anchor.addEventListener("pointerenter", schedule);
    anchor.addEventListener("focus", schedule);
    anchor.addEventListener("pointerleave", hideTooltip);
    anchor.addEventListener("blur", hideTooltip);
    anchor.addEventListener("pointerdown", hideTooltip);
  }

  const iconPreviews = createServerIconPreviews(api.prepareServerIcon);
  const updateOptionsButton = () => {
    optionsButton.classList.toggle("is-active", assignedOnly.checked);
  };
  updateOptionsButton();

  let view = fixedTarget ? "details" : "overview";
  let scope = fixedTarget?.scope ?? PERMISSION_GROUP_KIND.server;
  let groupId = null;
  let groups = {
    server: [],
    channel: [],
  };
  let defaultGroupIds = normalizePermissionGroupDefaultIds(undefined);
  let capabilities = {
    server: {},
    channel: {},
  };
  let memberCapabilities = null;
  let members = [];
  let membersLoaded = false;
  let membersLoading = false;
  let memberRequestGeneration = 0;
  let report = null;
  let detailListPermission;
  let editor = null;
  let overviewQuery = permissionGroupsOverviewQuery;
  let detailsQuery = "";
  let membersQuery = "";
  let draftId = null;
  let requestGeneration = 0;
  let busy = false;
  let groupErrors = { server: null, channel: null };
  let catalogRefresh = null;
  let pendingCatalogRefresh = false;
  let pendingDetailsPermissionReload = false;
  let nativeScrollCleanup = null;
  const collapsedCategories = new Set();
  const categoryControls = new Set();
  const permissionWriteGenerations = new Map();
  let dropState = permissionDropStateOnLeave();
  let dropPending = false;
  let dropLeaveFrame = 0;
  let dragStartPayload = null;

  function currentServerHandlerId() {
    if (typeof api.serverHandlerId === "function") return api.serverHandlerId();
    return api.serverHandlerId ?? "0";
  }

  function permissionTargetList(method) {
    if (typeof api[method] !== "function") return [];
    try {
      const value = api[method]();
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  function currentDropTarget(dataTransfer) {
    const context = {
      serverHandlerId: currentServerHandlerId(),
      clients: permissionTargetList("clients"),
      channels: permissionTargetList("channels"),
    };
    return resolvePermissionDragTarget(dataTransfer, context) ||
      resolvePermissionDragPayload(dragStartPayload, context);
  }

  function renderDropzone() {
    const active = Boolean(dropState.target);
    const additionalActive =
      active &&
      dropState.target.kind === "client" &&
      dropState.region === PERMISSION_DROP_REGION.additional;
    dropzone.classList.toggle("hidden", !active);
    dropzone.setAttribute("aria-hidden", String(!active));
    additionalDropRegion.hidden =
      !active || dropState.target.kind !== "client";
    primaryDropRegion.classList.toggle(
      "passive",
      additionalActive,
    );
    additionalDropRegion.classList.toggle(
      "passive",
      !additionalActive,
    );
    primaryTitle.hidden = !active;
    primaryText.hidden = active;
    if (!active) {
      primaryTitle.replaceChildren();
      dropzone.removeAttribute("data-drop-kind");
      dropzone.removeAttribute("data-drop-region");
      return;
    }
    const target = dropState.target.target;
    const kind = dropState.target.kind;
    primaryTitle.replaceChildren(
      icon(kind === "client" ? "contacts" : "channel_default", "tsv-icon-large"),
      node("span", "", target.name || String(target.id)),
    );
    dropzone.dataset.dropKind = kind;
    dropzone.dataset.dropRegion = dropState.region;
  }

  function cancelScheduledDragLeave() {
    if (!dropLeaveFrame) return;
    cancelAnimationFrame(dropLeaveFrame);
    dropLeaveFrame = 0;
  }

  function clearDropzone() {
    cancelScheduledDragLeave();
    dropState = permissionDropStateOnLeave();
    renderDropzone();
  }

  function handlePermissionDragEnter(event) {
    if (dropPending) return;
    const target = currentDropTarget(event.dataTransfer);
    if (!target) {
      clearDropzone();
      return;
    }
    cancelScheduledDragLeave();
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    const nextState = permissionDropStateOnEnter(target);
    if (dropState.target?.id === nextState.target.id &&
        dropState.target?.kind === nextState.target.kind) {
      return;
    }
    dropState = nextState;
    renderDropzone();
  }

  function handlePermissionDragOver(event) {
    if (dropPending) return;
    const target = currentDropTarget(event.dataTransfer);
    if (!target) {
      clearDropzone();
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    if (!dropState.target ||
        dropState.target.id !== target.id ||
        dropState.target.kind !== target.kind) {
      dropState = permissionDropStateOnEnter(target);
    }
    dropState = permissionDropStateOnMove(
      dropState,
      event.clientY,
      primaryDropRegion.getBoundingClientRect().bottom,
    );
    renderDropzone();
  }

  function handlePermissionDragLeave(event) {
    if (dropPending) return;
    if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) {
      return;
    }
    cancelScheduledDragLeave();
    dropLeaveFrame = requestAnimationFrame(() => {
      dropLeaveFrame = 0;
      const hovered = typeof document.elementFromPoint === "function"
        ? document.elementFromPoint(event.clientX, event.clientY)
        : null;
      if (hovered && root.contains(hovered)) return;
      clearDropzone();
    });
  }

  function permissionDropCallback(action) {
    if (action.kind === "channel") {
      return typeof api.openChannelPermissions === "function"
        ? api.openChannelPermissions
        : null;
    }
    if (action.kind === "channelClient") {
      return typeof api.openChannelClientPermissions === "function"
        ? api.openChannelClientPermissions
        : null;
    }
    return typeof api.openClientPermissions === "function"
      ? api.openClientPermissions
      : null;
  }

  async function openDroppedPermissions(action) {
    const callback = permissionDropCallback(action);
    if (!callback) {
      reportMutationError(
        new Error(copy.dropTargetFailed),
        copy.dropTargetFailed,
      );
      return;
    }
    dropPending = true;
    dragStartPayload = null;
    clearDropzone();
    try {
      const result = await callback(action.target);
      if (result === false || result?.error) {
        throw new Error(result?.error || copy.dropTargetFailed);
      }
      setStatus("");
    } catch (error) {
      reportMutationError(error, copy.dropTargetFailed);
    } finally {
      dropPending = false;
    }
  }

  function handlePermissionDrop(event) {
    if (dropPending) return;
    event.preventDefault();
    event.stopPropagation();
    const payload = readPermissionDragPayload(event.dataTransfer) || dragStartPayload;
    const target = currentDropTarget(event.dataTransfer);
    if (!target) {
      dragStartPayload = null;
      clearDropzone();
      if (!payload) return;
      const expectedHandlerId = normalizeExpectedHandlerId(currentServerHandlerId());
      const reason = payload.handlerId !== null &&
        expectedHandlerId !== null &&
        payload.handlerId !== expectedHandlerId
        ? copy.dropTargetOtherServer
        : copy.dropTargetUnavailable;
      reportMutationError(new Error(reason), reason);
      return;
    }
    const entered = permissionDropStateOnEnter(target);
    const actionState = permissionDropStateOnMove(
      entered,
      event.clientY,
      primaryDropRegion.getBoundingClientRect().bottom,
    );
    void openDroppedPermissions(permissionDropAction(actionState));
  }

  function cacheDragStart(event) {
    dragStartPayload = readPermissionDragPayload(event.dataTransfer);
  }

  function finishDrag() {
    dragStartPayload = null;
    clearDropzone();
  }

  function rowIsEditable(row) {
    return permissionRowIsEditable(report, row);
  }

  function searchValueForView() {
    if (view === "overview") return overviewQuery;
    if (view === "members") return membersQuery;
    return detailsQuery;
  }

  function rememberSearchValue() {
    if (view === "overview") {
      overviewQuery = search.value;
      permissionGroupsOverviewQuery = search.value;
    } else if (view === "members") {
      membersQuery = search.value;
    } else {
      detailsQuery = search.value;
    }
  }

  function keyForScope(value) {
    return value === PERMISSION_GROUP_KIND.channel ? "channel" : "server";
  }

  function currentGroups() {
    return groups[keyForScope(scope)];
  }

  function currentCapabilities() {
    return capabilities[keyForScope(scope)];
  }

  function currentGroupMemberCapabilities() {
    if (!memberCapabilities ||
        memberCapabilities.scope !== scope ||
        memberCapabilities.groupId !== String(groupId)) {
      return {};
    }
    return memberCapabilities.capabilities;
  }

  function clearCurrentMemberCapabilities() {
    memberRequestGeneration += 1;
    memberCapabilities = null;
    membersLoading = false;
  }

  function currentGroup() {
    return currentGroups().find(group => String(group.id) === String(groupId)) ?? null;
  }

  function navigationGroups() {
    if (view === "overview") return [];
    let candidates = sortPermissionGroups(currentGroups());
    if (scope === PERMISSION_GROUP_KIND.server) {
      candidates = candidates.filter(group =>
        !permissionGroupDefaultFlags(group, scope, defaultGroupIds).serverGuest
      );
    }
    const active = candidates.find(group => String(group.id) === String(groupId));
    if (active) {
      candidates = [active, ...candidates.filter(group => String(group.id) !== String(groupId))];
    }
    return candidates.slice(0, 12);
  }

  function showGroupNavigation(anchor) {
    if (!currentGroup()) return;
    const candidates = navigationGroups();
    const menuScope = scope;
    const bounds = anchor.getBoundingClientRect();
    openMenu({ x: bounds.left, y: bounds.bottom + 4 }, candidates.map(group => ({
      label: group.name,
      iconNode: renderGroupIcon(group),
      action: () => {
        if (String(group.id) !== String(groupId) || scope !== menuScope) {
          void openGroup(menuScope, group.id);
        }
      },
    })), { minWidth: bounds.width });
  }

  function setBusy(next) {
    busy = next;
    root.setAttribute("aria-busy", String(next));
    root.classList.toggle("is-busy", next);
    if (!next && pendingDetailsPermissionReload) {
      pendingDetailsPermissionReload = false;
      if (view === "details" && report) void loadDetails(true);
    }
    if (!next && pendingCatalogRefresh) {
      pendingCatalogRefresh = false;
      void refreshGroupCatalogs();
    }
  }

  function setStatus(text, kind = "") {
    status.textContent = text;
    status.dataset.kind = kind;
  }

  function reportMutationError(error, fallback) {
    const text = message(error, fallback);
    setStatus("");
    if (typeof api.notifyError === "function") {
      api.notifyError(text, "permission-groups");
    } else {
      setStatus(text, "error");
    }
    return text;
  }

  function renderNavigation() {
    root.dataset.view = view;
    root.dataset.scope = scope;
    const nativeOverview = view === "overview";
    header.hidden = nativeOverview;
    tools.hidden = nativeOverview;
    if (!nativeOverview && search.parentElement !== tools) {
      tools.insertBefore(search, options);
    }
    backButton.hidden = fixedTarget ? false : view === "overview";
    const permissionsUnavailable =
      view === "details" && report?.canList === false;
    search.hidden = permissionsUnavailable;
    options.hidden = view !== "details" || permissionsUnavailable;
    const group = currentGroup();
    if (fixedTarget) {
      headingTitle.textContent = fixedTarget.name || String(fixedTarget.channelId);
      headingSubtitle.textContent = copy.channelPermissions;
    } else if (view === "overview") {
      headingTitle.textContent = copy.title;
      headingSubtitle.textContent = "";
    } else if (view === "members") {
      headingTitle.textContent = group?.name ?? copy.members;
      headingSubtitle.textContent = copy.members;
    } else {
      headingTitle.textContent = group?.name ?? copy.title;
      headingSubtitle.textContent = scope === PERMISSION_GROUP_KIND.server ? copy.serverGroup : copy.channelGroup;
    }
    const placeholder = fixedTarget
      ? copy.search
      : view === "overview"
        ? copy.searchGroups
        : view === "members" ? copy.searchMembers : copy.search;
    search.placeholder = placeholder;
    search.setAttribute("aria-label", placeholder);
    groupNavigationButton.hidden = fixedTarget || !group;
    if (!groupNavigationButton.hidden) {
      groupNavigationButton.title = copy.serverGroups;
      groupNavigationButton.setAttribute("aria-label", copy.serverGroups);
    }
    search.value = searchValueForView();
  }

  function replaceContent(...children) {
    nativeScrollCleanup?.();
    nativeScrollCleanup = null;
    content.replaceChildren(...children);
  }

  function renderView() {
    renderNavigation();
    replaceContent();
    options.open = false;
    if (view === "overview") renderOverview();
    else if (view === "members") renderMembers();
    else renderDetails();
  }

  function renderGroupIcon(group) {
    const box = node("div", "icon-container permission-group-icon");
    const fallback = icon("empty", "tsv-icon-primary client-group-icon");
    box.append(fallback);
    const source = typeof group?.icon_url === "string"
      ? group.icon_url
      : typeof group?.iconUrl === "string" ? group.iconUrl : "";
    if (source) {
      box.replaceChildren();
      const image = document.createElement("img");
      image.alt = "";
      image.src = source;
      image.className = "tsv-icon client-group-icon";
      image.addEventListener("error", () => {
        if (!box.isConnected || !box.contains(image)) return;
        box.replaceChildren(icon("empty", "tsv-icon-primary client-group-icon"));
      }, { once: true });
      box.append(image);
      return box;
    }
    const iconId = Number(group?.iconId);
    if (validIconId(iconId)) {
      queueMicrotask(() => void showServerIcon(box, iconPreviews.get, iconId));
    }
    return box;
  }

  function badgesFor(group, kind) {
    return permissionGroupBadges(group, kind, groupCopy, defaultGroupIds);
  }

  function canUse(method, capability) {
    return permissionCapabilityEnabled(api[method], capability);
  }

  function groupRow(group, kind) {
    const badges = badgesFor(group, kind);
    const { row } = simpleCell({
      iconNode: renderGroupIcon(group),
      text: group.name,
      badge: badges[0] ?? "",
      badgeClass: "permission-group-badge",
      rowClass: "permission-group-row",
    });
    row.dataset.groupId = String(group.id);
    row.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      void openGroup(kind, group.id);
    });
    const openContext = event => {
      event.preventDefault();
      event.stopPropagation();
      showGroupMenu(event, group, kind);
    };
    row.addEventListener("contextmenu", openContext);
    return row;
  }

  function editorRow(kind, existing = null, { newGroup = false } = {}) {
    const inputBox = node("div", "ts-text-input-box");
    const inputBoxInner = node(
      "div",
      "ts-text-input-box-inner hideDisclosure hideDelete hideReveal",
    );
    const inputWrapper = node("div", "ts-input-wrapper");
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 524288;
    input.value = existing?.name ?? "";
    input.placeholder = existing?.name ?? copy.newGroup;
    input.setAttribute("aria-label", existing ? copy.rename : copy.newGroup);
    input.className = "ts-input permission-group-editor-input";
    inputWrapper.append(input);
    const accept = node("div", "ts-text-input-box-accept tsv-action");
    accept.append(icon("navigation_forward"));
    const reveal = node("div", "ts-text-input-box-reveal tsv-action");
    reveal.append(icon("visible"));
    const remove = node("div", "ts-text-input-box-delete tsv-action");
    remove.append(icon("item_close"));
    inputBoxInner.append(inputWrapper, accept, reveal, remove);
    inputBox.append(inputBoxInner);
    const editorIcon = newGroup
      ? (() => {
          const box = node("div", "icon-container");
          box.append(icon("add", "tsv-icon-primary"));
          return box;
        })()
      : renderGroupIcon(existing);
    const { row } = simpleCell({
      input: inputBox,
      iconNode: editorIcon,
      rowClass:
        "permission-group-row permission-group-editor" +
        (newGroup ? " tsv-item-action permission-group-add" : ""),
    });
    if (existing?.id !== undefined) row.dataset.groupId = String(existing.id);
    const editorSnapshot = editor;
    let cancelTimer = 0;
    const finish = commit => {
      if (busy) return;
      window.clearTimeout(cancelTimer);
      cancelTimer = 0;
      const name = input.value;
      if (!commit || (newGroup && name.length === 0)) {
        editor = null;
        renderView();
        return;
      }
      void saveGroupName(kind, existing?.id ?? null, name);
    };
    input.addEventListener("keyup", event => {
      if (event.isComposing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        finish(true);
      }
    });
    input.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        finish(false);
      }
    });
    accept.addEventListener("pointerdown", event => event.preventDefault());
    accept.addEventListener("click", event => {
      event.stopPropagation();
      finish(true);
    });
    remove.addEventListener("pointerdown", event => event.preventDefault());
    remove.addEventListener("click", event => {
      event.stopPropagation();
      input.value = "";
      input.focus({ preventScroll: true });
    });
    input.addEventListener("blur", () => {
      window.clearTimeout(cancelTimer);
      cancelTimer = window.setTimeout(() => {
        if (
          row.isConnected &&
          editor === editorSnapshot &&
          editor?.kind === kind &&
          editor.id === (existing?.id ?? null)
        ) {
          finish(false);
        }
      }, 100);
    });
    input.addEventListener("pointerdown", () => {
      window.clearTimeout(cancelTimer);
      cancelTimer = 0;
    });
    input.addEventListener("input", () => {
      window.clearTimeout(cancelTimer);
      cancelTimer = 0;
    });
    input.addEventListener("contextmenu", event => event.stopPropagation());
    queueMicrotask(() => {
      input.focus({ preventScroll: true });
    });
    return row;
  }

  function createNativeList() {
    const list = node("div", "ts-list-root permission-group-list");
    const scroller = node(
      "div",
      "vue-recycle-scroller ts-list-scroller ready page-mode direction-vertical",
    );
    const itemWrapper = node("div", "vue-recycle-scroller__item-wrapper");
    const slot = node("div", "vue-recycle-scroller__slot");
    scroller.append(itemWrapper, slot);
    list.append(scroller);
    return { list, scroller, itemWrapper, slot };
  }

  function permissionGroupCellSize() {
    const displaySize = document.documentElement.dataset.displaySize;
    if (displaySize === "small") return 26;
    if (displaySize === "large") return 30;
    return 28;
  }

  function appendNativeListItem(itemWrapper, row, index) {
    const view = node("div", "vue-recycle-scroller__item-view");
    view.style.transform = "translateY(" + index * permissionGroupCellSize() + "px)";
    view.append(row);
    itemWrapper.append(view);
  }

  function permissionTargetSelector(title, items, select) {
    const selector = node("div", "ts-item-selector");
    const button = node("div", "tsv-button tsv-button-outlined");
    const content = node(
      "div",
      "tsv-button-content tsv-flex tsv-flex-snd-center",
      title,
    );
    button.append(content);
    selector.append(button);

    function open(event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      closeMenus(false);
      const popup = node(
        "div",
        "tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding tsv-suggestions-menu",
      );
      popup.setAttribute("role", "menu");
      const filterBox = node("div", "ts-text-input-box s");
      const filterInner = node(
        "div",
        "ts-text-input-box-inner hideDisclosure hideDelete hideReveal",
      );
      const filterWrapper = node("div", "ts-input-wrapper");
      const filter = document.createElement("input");
      filter.type = "search";
      filter.className = "ts-input";
      filter.placeholder = copy.search;
      filter.setAttribute("aria-label", copy.search);
      filterWrapper.append(filter);
      filterInner.append(filterWrapper);
      filterBox.append(filterInner);
      const results = node("ul", "tsv-scroll-area");
      popup.append(filterBox, results);
      document.body.append(popup);

      const bounds = button.getBoundingClientRect();
      popup.style.left = (event?.clientX ?? bounds.left) + "px";
      popup.style.top = (event?.clientY ?? bounds.top - 4) + "px";
      let highlighted = null;
      let close = () => {};
      let focusTimer = 0;

      const render = () => {
        const query = filter.value.trim().toLowerCase();
        const visible = items()
          .filter(item => item?.name)
          .filter(item => !query || item.name.toLowerCase().includes(query));
        results.replaceChildren();
        highlighted = visible[0] ?? null;
        for (const item of visible) {
          const row = node(
            "li",
            "tsv-item tsv-item-active-secondary" +
              (item === highlighted ? " tsv-selected" : ""),
          );
          const cell = node("div", "tsv-item-container tsv-action");
          const cellContent = node("div", "tsv-item-content");
          const iconBox = node("div", "icon-container");
          iconBox.append(icon(selectorIconName(item), "tsv-icon-primary"));
          const text = node("div", "tsv-item-text tsv-flex-grow");
          text.append(node("div", "tsv-text-truncate", item.name));
          cellContent.append(iconBox, text);
          cell.append(cellContent);
          row.append(
            cell,
            node("div", "tsv-item-accessory"),
            node("div", "tsv-item-highlight"),
          );
          row.addEventListener("click", () => {
            close();
            select(item);
          });
          results.append(row);
        }
        if (!visible.length) {
          const row = node("li", "tsv-item tsv-item-active-secondary");
          const cell = node("div", "tsv-item-container");
          const cellContent = node("div", "tsv-item-content");
          const iconBox = node("div", "icon-container");
          iconBox.append(icon("empty", "tsv-icon-primary"));
          const text = node("div", "tsv-item-text tsv-flex-grow");
          text.append(node("div", "tsv-text-truncate", copy.noResults));
          cellContent.append(iconBox, text);
          cell.append(cellContent);
          row.append(
            cell,
            node("div", "tsv-item-accessory"),
            node("div", "tsv-item-highlight"),
          );
          results.append(row);
        }
      };

      const onPointerDown = pointerEvent => {
        if (!popup.contains(pointerEvent.target)) close(false);
      };
      const onKeyDown = keyEvent => {
        if (keyEvent.key === "Escape") {
          keyEvent.preventDefault();
          close(true);
          button.focus({ preventScroll: true });
        } else if (keyEvent.key === "Enter" && highlighted) {
          keyEvent.preventDefault();
          close(true);
          select(highlighted);
        }
      };
      const onResize = () => close(true);
      close = restoreFocus => {
        if (activeMenuClose === close) activeMenuClose = null;
        window.clearTimeout(focusTimer);
        document.removeEventListener("pointerdown", onPointerDown, true);
        window.removeEventListener("resize", onResize);
        popup.removeEventListener("keydown", onKeyDown);
        popup.remove();
        if (restoreFocus) button.focus({ preventScroll: true });
      };
      activeMenuClose = close;
      filter.addEventListener("input", render);
      popup.addEventListener("keydown", onKeyDown);
      document.addEventListener("pointerdown", onPointerDown, true);
      window.addEventListener("resize", onResize);
      render();
      const popupBounds = popup.getBoundingClientRect();
      popup.style.left = Math.max(8, Math.min(
        Number.parseFloat(popup.style.left) || bounds.left,
        innerWidth - popupBounds.width - 8,
      )) + "px";
      popup.style.top = Math.max(8, Math.min(
        Number.parseFloat(popup.style.top) || bounds.top,
        innerHeight - popupBounds.height - 8,
      )) + "px";
      focusTimer = window.setTimeout(() => {
        if (filter.isConnected) filter.focus({ preventScroll: true });
      }, 100);
    }

    button.addEventListener("click", open);
    button.addEventListener("contextmenu", open);
    return selector;
  }

  function selectorIconName(item) {
    return item?.targetKind === "client" ? "contacts" : "channel_default";
  }

  function renderCustomPermissions() {
    const section = node(
      "div",
      "ts-widget-wrapper permission-custom-section",
    );
    const header = node("div", "ts-widget-section-header");
    header.append(node("div", "title", copy.customPermissions));
    const row = node("div", "ts-option-row ts-option-default-channel");
    row.append(
      permissionTargetSelector(
        copy.channels,
        () => typeof api.channels === "function" ? api.channels() : [],
        channel => {
          if (typeof api.openChannelPermissions === "function") {
            api.openChannelPermissions(channel);
          }
        },
      ),
      permissionTargetSelector(
        copy.clients,
        () => typeof api.clients === "function" ? api.clients() : [],
        client => {
          if (typeof api.openClientPermissions === "function") {
            api.openClientPermissions(client);
          }
        },
      ),
    );
    section.append(header, row);
    return section;
  }

  function renderGroupSection(kind, title, sourceGroups, caps, error) {
    const section = node("div", "ts-widget-wrapper permission-group-section");
    section.dataset.kind = kind;
    const header = node("div", "ts-widget-section-header");
    header.append(node("div", "title permission-group-section-title", title));
    const card = node("div", "ts-widget ts-card permission-group-card");
    const nativeList = createNativeList();
    const filtered = permissionGroupSections({
      serverGroups: kind === PERMISSION_GROUP_KIND.server ? sourceGroups : [],
      channelGroups: kind === PERMISSION_GROUP_KIND.channel ? sourceGroups : [],
      serverCapabilities: kind === PERMISSION_GROUP_KIND.server ? caps : {},
      channelCapabilities: kind === PERMISSION_GROUP_KIND.channel ? caps : {},
      query: search.value,
      copy: groupCopy,
    }).find(candidate => candidate.kind === kind);
    const visibleGroups = filtered?.groups ?? [];
    visibleGroups.forEach((group, index) => {
      if (editor?.kind === kind && String(editor.id) === String(group.id)) {
        appendNativeListItem(nativeList.itemWrapper, editorRow(kind, group), index);
      } else {
        appendNativeListItem(nativeList.itemWrapper, groupRow(group, kind), index);
      }
    });
    nativeList.itemWrapper.style.minHeight =
      visibleGroups.length * permissionGroupCellSize() + "px";
    const creatingNewGroup = editor?.kind === kind && editor.id === null;
    if (error) {
      card.replaceChildren(node("div", "ts-permission-group-info error", error));
    }
    if (!error && sourceGroups.length > 0 && visibleGroups.length === 0) {
      const emptyIcon = node("div", "icon-container");
      emptyIcon.append(icon("empty", "tsv-icon-primary"));
      const noResults = simpleCell({
        iconNode: emptyIcon,
        text: copy.noResults,
        actionable: false,
        rowClass: "permission-group-row permission-group-no-results",
      }).row;
      nativeList.slot.append(noResults);
    }
    if (!error && canUse("createGroup", caps.create)) {
      if (creatingNewGroup) {
        nativeList.slot.append(editorRow(kind, null, { newGroup: true }));
      } else {
        const addIcon = node("div", "icon-container");
        addIcon.append(icon("add", "tsv-icon-primary"));
        const add = simpleCell({
          iconNode: addIcon,
          text: copy.newGroup,
          rowClass: "tsv-item-action permission-group-row permission-group-add",
        }).row;
        add.tabIndex = 0;
        add.setAttribute("role", "button");
        add.addEventListener("click", () => {
          editor = { kind, id: null };
          renderView();
        });
        add.addEventListener("keydown", event => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
        });
        add.addEventListener("keyup", event => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          editor = { kind, id: null };
          renderView();
        });
        nativeList.slot.append(add);
      }
    }
    if (!error) card.append(nativeList.list);
    section.append(header, card);
    return section;
  }

  function renderOverview() {
    const stickyBar = node(
      "div",
      "ts-sticky-bar ts-bar-background tsv-header-safe-area permission-groups-native-sticky-bar",
    );
    const navigation = node(
      "nav",
      "tsv-navigation-bar tsv-bar tsv-no-padding tsv-readability permission-groups-native-navigation",
    );
    navigation.setAttribute("aria-label", copy.title);
    const titleItem = node("div", "tsv-bar-item tsv-no-padding");
    const titleList = node("ul", "");
    const titleRow = node("li", "tsv-item tsv-item-active-secondary");
    const titleContainer = node("div", "tsv-item-container");
    const titleContent = node("div", "tsv-item-content");
    titleContent.append(
      icon(
        "mode_server_permissions",
        "tsv-icon tsv-icon-primary tsv-icon-mode-server-permissions",
      ),
    );
    const titleText = node("div", "tsv-item-text tsv-flex-grow");
    titleText.append(node("div", "tsv-text-truncate", copy.title));
    titleContent.append(titleText);
    titleContainer.append(titleContent);
    titleRow.append(titleContainer);
    titleList.append(titleRow);
    titleItem.append(titleList);
    const titleSpacer = node("div", "tsv-flex-grow");
    const searchItem = node("div", "tsv-bar-item tsv-no-padding permission-groups-native-search");
    searchItem.dataset.permissionControl = "search";
    const inputBox = node("div", "ts-text-input-box");
    const inputBoxInner = node(
      "div",
      "ts-text-input-box-inner hideDisclosure hideDelete hideReveal",
    );
    const inputWrapper = node("div", "ts-input-wrapper");
    const addon = node("div", "ts-input-addon addon-left");
    addon.append(icon("search"));
    inputWrapper.append(addon, search);
    inputBoxInner.append(inputWrapper);
    inputBox.append(inputBoxInner);
    searchItem.append(inputBox);
    const filterItem = node(
      "div",
      "tsv-bar-item tsv-action-subtle permission-groups-native-filter",
    );
    filterItem.append(node("div", "tsv-icon"));
    filterItem.setAttribute("aria-hidden", "true");
    navigation.append(titleItem, titleSpacer, searchItem, filterItem);
    stickyBar.append(navigation);

    const body = node(
      "div",
      "tsv-view tsv-body tsv-clearance tsv-scroll-area-v permission-groups-native-body",
    );
    const widgetContainer = node("div", "tsv-readability ts-widget-container permission-groups-widgets");
    const serverSection = renderGroupSection(
      PERMISSION_GROUP_KIND.server,
      copy.serverGroups,
      groups.server,
      capabilities.server,
      groupErrors.server,
    );
    const channelSection = renderGroupSection(
      PERMISSION_GROUP_KIND.channel,
      copy.channelGroups,
      groups.channel,
      capabilities.channel,
      groupErrors.channel,
    );
    widgetContainer.append(
      serverSection,
      channelSection,
      renderCustomPermissions(),
    );
    body.append(widgetContainer);
    content.append(stickyBar, body);
    const updateSticky = () => {
      stickyBar.classList.toggle("ts-scrolled-to-top", body.scrollTop <= 6);
    };
    body.addEventListener("scroll", updateSticky, { passive: true });
    nativeScrollCleanup = () => {
      body.removeEventListener("scroll", updateSticky);
    };
    updateSticky();
  }

  function showGroupMenu(event, group, kind) {
    const caps = capabilities[keyForScope(kind)];
    const point = { x: event.clientX, y: event.clientY };
    const available = permissionGroupActionAvailability(
      group,
      kind,
      {
        connected: true,
        rename: typeof api.renameGroup === "function",
        delete: typeof api.deleteGroup === "function",
        setDefaultServerGroup: kind === PERMISSION_GROUP_KIND.server &&
          canUse("setDefaultGroup", caps.setDefaultServerGroup),
        setDefaultChannelGroup: kind === PERMISSION_GROUP_KIND.channel &&
          canUse("setDefaultGroup", caps.setDefaultChannelGroup),
        setDefaultChannelAdminGroup: kind === PERMISSION_GROUP_KIND.channel &&
          canUse("setDefaultGroup", caps.setDefaultChannelAdminGroup),
        listServerGroupMembers: canUse("readGroupMembers", caps.listMembers),
      },
      defaultGroupIds,
    );
    const actions = [];
    if (kind === PERMISSION_GROUP_KIND.server && available.setServerGuest) {
      actions.push({
        label: copy.setServerGuest,
        icon: "channel_select_default",
        action: () => setDefault(kind, group.id, "server"),
      });
    }
    if (kind === PERMISSION_GROUP_KIND.channel && available.setChannelGuest) {
      actions.push({
        label: copy.setChannelGuest,
        icon: "channel_select_default",
        action: () => setDefault(kind, group.id, "channel"),
      });
    }
    if (kind === PERMISSION_GROUP_KIND.channel && available.setChannelAdmin) {
      actions.push({
        label: copy.setChannelAdmin,
        icon: "channel_select_default",
        action: () => setDefault(kind, group.id, "channelAdmin"),
      });
    }
    if (available.rename) {
      actions.push({
        label: copy.rename,
        icon: "item_edit",
        action: () => {
          editor = { kind, id: group.id };
          renderView();
        },
      });
    }
    if (available.delete) {
      actions.push({
        label: copy.delete,
        icon: "item_close",
        destructive: true,
        action: () => confirmGroupDelete(group, kind, point),
      });
    }
    if (actions.length) openMenu(point, actions);
  }

  async function saveGroupName(kind, id, name) {
    if (busy) return;
    editor = null;
    setBusy(true);
    renderView();
    setStatus("");
    try {
      const result = id === null
        ? await api.createGroup(kind, name)
        : await api.renameGroup(kind, id, name);
      if (result?.error) throw new Error(result.error);
      if (!applyActionGroups(kind, result)) await loadOverview();
    } catch (error) {
      if (id === null) reportMutationError(error, copy.createFailed);
      renderView();
    } finally {
      setBusy(false);
    }
  }

  async function setDefault(kind, id, field) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      const result = await api.setDefaultGroup(kind, id, field);
      if (result?.error) throw new Error(result.error);
      if (!applyActionGroups(kind, result)) await loadOverview();
    } catch (error) {
      reportMutationError(error, copy.defaultFailed);
    } finally {
      setBusy(false);
    }
  }

  async function confirmGroupDelete(group, kind, point) {
    if (busy) return;
    const confirmed = await openConfirmation(point, {
      title: copy.warning,
      subtitle: copy.deleteGroup + " " + group.name + "?",
      cancelLabel: copy.cancel,
      confirmLabel: copy.confirm,
      checkboxLabel: copy.confirmDelete,
      requiresCheckbox: true,
    });
    if (confirmed) await deleteGroup(group, kind);
  }

  async function deleteGroup(group, kind) {
    setBusy(true);
    setStatus("");
    try {
      const result = await api.deleteGroup(kind, group.id);
      if (result?.error) throw new Error(result.error);
      if (!applyActionGroups(kind, result)) await loadOverview();
    } catch (error) {
      reportMutationError(error, copy.deleteFailed);
    } finally {
      setBusy(false);
    }
  }

  function applyActionGroups(kind, result) {
    if (!Array.isArray(result?.groups)) return false;
    const key = keyForScope(kind);
    groups[key] = result.groups;
    const nextDefaults = preferredDefaultGroupIds(
      result.defaultGroupIds,
      permissionGroupDefaultIdsFromGroups(result.groups),
    );
    if (nextDefaults.available) defaultGroupIds = nextDefaults;
    groupErrors[key] = "";
    setStatus("");
    renderView();
    return true;
  }

  async function readGroupCatalogs() {
    if (typeof api.readGroupOverview === "function") {
      const result = await api.readGroupOverview();
      const serverResult = result?.server ?? result?.serverGroups;
      const channelResult = result?.channel ?? result?.channelGroups;
      const server = unwrapGroups(
        serverResult ?? { error: result?.error ?? copy.groupsFailed },
        copy.groupsDenied,
      );
      const channel = unwrapGroups(
        channelResult ?? { error: result?.error ?? copy.groupsFailed },
        copy.groupsDenied,
      );
      return {
        server,
        channel,
        defaultGroupIds: preferredDefaultGroupIds(
          result?.defaultGroupIds,
          server.defaultGroupIds,
          channel.defaultGroupIds,
        ),
      };
    }
    const [serverResult, channelResult] = await Promise.allSettled([
      api.readGroups(PERMISSION_GROUP_KIND.server),
      api.readGroups(PERMISSION_GROUP_KIND.channel),
    ]);
    const server = serverResult.status === "fulfilled"
        ? unwrapGroups(serverResult.value, copy.groupsDenied)
        : {
            groups: [],
            capabilities: {},
            error: message(serverResult.reason, copy.groupsFailed),
            defaultGroupIds: normalizePermissionGroupDefaultIds(undefined),
          };
    const channel = channelResult.status === "fulfilled"
        ? unwrapGroups(channelResult.value, copy.groupsDenied)
        : {
            groups: [],
            capabilities: {},
            error: message(channelResult.reason, copy.groupsFailed),
            defaultGroupIds: normalizePermissionGroupDefaultIds(undefined),
          };
    return {
      server,
      channel,
      defaultGroupIds: preferredDefaultGroupIds(
        server.defaultGroupIds,
        channel.defaultGroupIds,
      ),
    };
  }

  function applyGroupCatalogs(server, channel, snapshotDefaultGroupIds) {
    const previousDefaultGroupIds = defaultGroupIds;
    groups = reconcileGroupCatalogs(groups, server, channel);
    defaultGroupIds = preferredDefaultGroupIds(
      snapshotDefaultGroupIds,
      server.defaultGroupIds,
      channel.defaultGroupIds,
      previousDefaultGroupIds,
      server.groups,
      channel.groups,
      groups.server,
      groups.channel,
    );
    capabilities = {
      server: normalizeGroupDirectoryCapabilities(server.capabilities),
      channel: normalizeGroupDirectoryCapabilities(channel.capabilities),
    };
    groupErrors = { server: server.error, channel: channel.error };
  }

  function applyCatalogSnapshot(snapshot) {
    if (!Array.isArray(snapshot?.server) || !Array.isArray(snapshot?.channel)) {
      return false;
    }
    const canListServer = snapshot.groupListPermissions?.serverGroup;
    const canListChannel = snapshot.groupListPermissions?.channelGroup;
    capabilities = {
      server: normalizeGroupDirectoryCapabilities({
        ...capabilities.server,
        ...(typeof canListServer === "boolean" ? { list: canListServer } : {}),
      }),
      channel: normalizeGroupDirectoryCapabilities({
        ...capabilities.channel,
        ...(typeof canListChannel === "boolean" ? { list: canListChannel } : {}),
      }),
    };
    groupErrors = {
      server: canListServer === false
        ? groupErrors.server ?? copy.groupsDenied
        : canListServer === true
          ? null
          : groupErrors.server,
      channel: canListChannel === false
        ? groupErrors.channel ?? copy.groupsDenied
        : canListChannel === true
          ? null
          : groupErrors.channel,
    };
    groups = reconcileGroupCatalogs(groups, {
      groups: snapshot.server,
      capabilities: capabilities.server,
      error: groupErrors.server,
    }, {
      groups: snapshot.channel,
      capabilities: capabilities.channel,
      error: groupErrors.channel,
    });
    defaultGroupIds = preferredDefaultGroupIds(
      snapshot.defaultGroupIds,
      snapshot.server,
      snapshot.channel,
    );
    renderNavigation();
    if (view === "overview") {
      replaceContent();
      renderOverview();
    }
    return true;
  }

  async function loadOverview() {
    const generation = ++requestGeneration;
    view = "overview";
    scope = PERMISSION_GROUP_KIND.server;
    groupId = null;
    report = null;
    clearCurrentMemberCapabilities();
    members = [];
    membersLoaded = false;
    setStatus(copy.loadingGroups);
    renderView();
    try {
      const { server, channel, defaultGroupIds: snapshotDefaultGroupIds } = await readGroupCatalogs();
      if (generation !== requestGeneration) return;
      applyGroupCatalogs(server, channel, snapshotDefaultGroupIds);
      setStatus(
        groupErrors.server && groupErrors.channel
          ? groupErrors.server
          : "",
        groupErrors.server && groupErrors.channel ? "error" : "",
      );
      renderView();
    } catch (error) {
      if (generation !== requestGeneration) return;
      groupErrors = {
        server: message(error, copy.groupsFailed),
        channel: message(error, copy.groupsFailed),
      };
      setStatus(message(error, copy.groupsFailed), "error");
      renderView();
    }
  }

  function refreshGroupCatalogs() {
    if (fixedTarget) return Promise.resolve();
    if (busy) {
      pendingCatalogRefresh = true;
      return Promise.resolve();
    }
    if (document.visibilityState === "hidden") {
      pendingCatalogRefresh = true;
      return Promise.resolve();
    }
    if (catalogRefresh) {
      return catalogRefresh ?? Promise.resolve();
    }
    const generation = requestGeneration;
    catalogRefresh = (async () => {
      try {
        const { server, channel, defaultGroupIds: snapshotDefaultGroupIds } = await readGroupCatalogs();
        if (generation !== requestGeneration) return;
        applyGroupCatalogs(server, channel, snapshotDefaultGroupIds);
        if (view !== "overview" && !currentGroup()) {
          showOverview();
          return;
        }
        const overviewBody = view === "overview"
          ? content.querySelector(".permission-groups-native-body")
          : null;
        const scrollTop = overviewBody?.scrollTop ?? content.scrollTop;
        if (view === "members" && !canLoadMembers()) {
          view = "details";
          detailsQuery = "";
        }
        renderNavigation();
        if (view === "overview") {
          replaceContent();
          renderOverview();
          const refreshedBody = content.querySelector(".permission-groups-native-body");
          if (refreshedBody) refreshedBody.scrollTop = scrollTop;
        } else if (view === "details" && report) {
          renderDetails();
        }
        if (view !== "overview") content.scrollTop = scrollTop;
      } catch {
        // A transient catalog refresh must not replace the currently loaded
        // group details with an error state.
      }
    })().finally(() => {
      catalogRefresh = null;
      if (pendingCatalogRefresh) {
        pendingCatalogRefresh = false;
        void refreshGroupCatalogs();
      }
    });
    return catalogRefresh;
  }

  async function loadFixedDetails(force = false, success = "") {
    if (!fixedTarget) return;
    const generation = ++requestGeneration;
    report = null;
    draftId = null;
    setStatus(copy.loadingPermissions);
    renderNavigation();
    replaceContent(node("div", "server-permissions-loading"));
    try {
      const result = unwrapFixedReport(await api.readFixedPermissions(fixedTarget, force));
      if (generation !== requestGeneration) return;
      if (result.error || !result.report) throw new Error(result.error || copy.denied);
      report = normalizeFixedReport(result.report, fixedTarget);
      if (!Array.isArray(report.rows)) throw new Error(copy.denied);
      detailListPermission = report.canList;
      if (report.canList === false) setStatus(copy.denied, "error");
      else setStatus(success);
      renderView();
    } catch (error) {
      if (generation !== requestGeneration) return;
      report = null;
      if (permissionDeniedError(error)) detailListPermission = false;
      setStatus(
        permissionDeniedError(error) ? copy.denied : message(error, copy.denied),
        "error",
      );
      renderView();
    }
  }

  async function openGroup(kind, id) {
    scope = kind;
    groupId = id;
    view = "details";
    report = null;
    detailListPermission = undefined;
    clearCurrentMemberCapabilities();
    members = [];
    membersLoaded = false;
    detailsQuery = "";
    editor = null;
    draftId = null;
    collapsedCategories.clear();
    renderView();
    await loadDetails(false);
    void loadMembers(false);
  }

  async function loadDetails(force = false, success = "") {
    if (!groupId) return;
    const generation = ++requestGeneration;
    const requestedScope = scope;
    const requestedGroup = groupId;
    report = null;
    draftId = null;
    setStatus(copy.loadingPermissions);
    replaceContent(node("div", "server-permissions-loading"));
    try {
      const result = unwrapReport(await api.readPermissions(requestedScope, requestedGroup, force));
      if (generation !== requestGeneration ||
          requestedScope !== scope || String(requestedGroup) !== String(groupId)) return;
      if (result.error || !result.report) throw new Error(result.error || copy.denied);
      report = result.report;
      detailListPermission = report.canList;
      if (!report.canList) setStatus(copy.denied, "error");
      else setStatus(success);
      renderView();
    } catch (error) {
      if (generation !== requestGeneration) return;
      if (permissionDeniedError(error)) detailListPermission = false;
      setStatus(
        permissionDeniedError(error) ? copy.denied : message(error, copy.denied),
        "error",
      );
      renderView();
    }
  }

  function canLoadMembers() {
    const group = currentGroup();
    return scope === PERMISSION_GROUP_KIND.server &&
      group !== null &&
      !permissionGroupDefaultFlags(group, scope, defaultGroupIds).serverGuest &&
      canUse("readGroupMembers", currentCapabilities().listMembers);
  }

  async function loadMembers(force = false) {
    if (!canLoadMembers() || (membersLoading && !force) || (membersLoaded && !force)) return;
    const generation = requestGeneration;
    const memberGeneration = ++memberRequestGeneration;
    const requestedScope = scope;
    const requestedGroup = groupId;
    if (force) memberCapabilities = null;
    membersLoading = true;
    if (view === "details") renderView();
    try {
      const result = unwrapMembers(await api.readGroupMembers(requestedScope, requestedGroup));
      if (generation !== requestGeneration ||
          memberGeneration !== memberRequestGeneration ||
          requestedScope !== scope ||
          requestedGroup !== groupId) return;
      if (result.error) throw new Error(result.error);
      members = result.members;
      membersLoaded = true;
      memberCapabilities = createGroupMemberCapabilityState(
        requestedScope,
        requestedGroup,
        result.capabilities,
      );
      if (view === "details" || view === "members") renderView();
    } catch (error) {
      if (generation !== requestGeneration || memberGeneration !== memberRequestGeneration) return;
      setStatus(message(error, copy.membersFailed), "error");
      if (view === "details") renderView();
    } finally {
      if (memberGeneration === memberRequestGeneration) {
        membersLoading = false;
        if (view === "details" || view === "members") renderView();
      }
    }
  }

  function navigateBack() {
    if (fixedTarget) {
      closeMenus();
      hideTooltip();
      const returnToCaller = typeof back === "function" ? back : close;
      returnToCaller();
      return;
    }
    if (view === "members") {
      view = "details";
      renderView();
    } else if (view === "details") {
      void showOverview();
    }
  }

  function showOverview() {
    view = "overview";
    scope = PERMISSION_GROUP_KIND.server;
    groupId = null;
    report = null;
    editor = null;
    setStatus("");
    renderView();
  }

  function setAllCategoriesOpen(open) {
    for (const control of categoryControls) {
      control.setOpen?.(open);
    }
    options.open = false;
  }

  function expander(open, className = "", withLabel = false) {
    const control = node("div", ("ts-expander " + className).trim());
    control.classList.toggle("collapsed", !open);
    if (withLabel) control.append(node("span", "label"));
    control.append(icon("item_expand", "ts-expander-chevron"));
    return control;
  }

  function updateExpander(control, open) {
    control.classList.toggle("collapsed", !open);
  }

  function bindCategoryToggle(control, key, isOpen, setOpen) {
    control.setAttribute("role", "button");
    control.setAttribute("aria-expanded", String(isOpen()));
    control.tabIndex = 0;
    const toggle = () => setOpen(!isOpen());
    control.addEventListener("click", toggle);
    control.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      toggle();
    });
    control.dataset.categoryKey = key;
  }

  function categoryRoot(label, key, {
    forceOpen = false,
    visibleCount = 0,
    hiddenCount = 0,
    totalCount = 0,
    showStats = false,
  } = {}) {
    const openInitially = forceOpen || !collapsedCategories.has(key);
    const wrapper = node("div", "ts-widget-wrapper");
    wrapper.dataset.categoryKey = key;
    const header = node("div", "ts-widget-section-header");
    const title = node("div", "title server-permissions-category-title");
    title.append(node("span", "", label));
    const stats = node("div", "server-permissions-category-stats");
    const filtered = node(
      "span",
      "",
      copy.filtered.replace("{count}", String(visibleCount)),
    );
    const hidden = node(
      "span",
      "",
      copy.hidden.replace("{count}", String(hiddenCount)),
    );
    stats.append(filtered, hidden);
    const updateStats = () => {
      wrapper.dataset.filteredCount = String(visibleCount);
      wrapper.dataset.hiddenCount = String(hiddenCount);
      stats.hidden = wrapper.open && visibleCount <= 0;
      filtered.hidden = !showStats || visibleCount <= 0;
      hidden.hidden = !showStats || wrapper.open;
    };
    const headerExpander = expander(
      openInitially,
      "ts-permissions-group-header-expander",
      showStats,
    );
    if (showStats) {
      headerExpander.querySelector(".label")?.append(stats);
    }
    header.append(title, headerExpander);
    const card = node(
      "div",
      "ts-permissions-inspector ts-widget ts-card ts-permissions-root-group indentation-0",
    );
    const entries = node("div", "ts-permission-entries");
    card.append(entries);
    wrapper.append(header);
    wrapper.entries = entries;
    wrapper.indentation = 0;
    wrapper.totalCount = totalCount;

    const setOpen = open => {
      wrapper.open = open;
      if (open) {
        if (!card.isConnected) wrapper.append(card);
      } else {
        card.remove();
      }
      header.setAttribute("aria-expanded", String(open));
      headerExpander.setAttribute("aria-expanded", String(open));
      updateExpander(headerExpander, open);
      if (open) collapsedCategories.delete(key);
      else collapsedCategories.add(key);
      updateStats();
    };
    wrapper.setOpen = setOpen;
    categoryControls.add(wrapper);
    bindCategoryToggle(header, key, () => wrapper.open, setOpen);
    setOpen(openInitially);
    if (!showStats) stats.hidden = true;
    return wrapper;
  }

  function childInspector(label, key, indentation, forceOpen = false) {
    const openInitially = forceOpen || !collapsedCategories.has(key);
    const inspector = node(
      "div",
      "ts-permissions-inspector ts-child-permissions indentation-" + indentation,
    );
    inspector.dataset.categoryKey = key;
    const header = node("div", "ts-permissions-group-header");
    const title = node(
      "div",
      "tsv-flex-grow ts-permission-group-header-title",
      label,
    );
    const headerExpander = expander(openInitially);
    header.append(
      icon("container", "server-permissions-group-icon"),
      title,
      headerExpander,
    );
    const entries = node("div", "ts-permission-entries");
    inspector.append(header);
    inspector.entries = entries;
    inspector.indentation = indentation;
    const setOpen = open => {
      inspector.open = open;
      if (open) {
        if (!entries.isConnected) inspector.append(entries);
      } else {
        entries.remove();
      }
      header.setAttribute("aria-expanded", String(open));
      headerExpander.setAttribute("aria-expanded", String(open));
      updateExpander(headerExpander, open);
      if (open) collapsedCategories.delete(key);
      else collapsedCategories.add(key);
    };
    inspector.setOpen = setOpen;
    categoryControls.add(inspector);
    bindCategoryToggle(header, key, () => inspector.open, setOpen);
    setOpen(openInitially);
    return inspector;
  }

  function rowMenu(row, event) {
    const anchor = event.currentTarget;
    const point = event.type === "contextmenu" && (event.clientX || event.clientY)
      ? { x: event.clientX, y: event.clientY }
      : null;
    const menuRow = draftId === row.id && row.value == null
      ? { ...row, value: 1, negated: false, skip: false }
      : row;
    const actions = permissionRowMenu(menuRow, {
      scope: report?.scope,
      copy,
    }).map(action => ({
      ...action,
      action: () => void performRowAction(row, action.kind, anchor, point),
    }));
    if (typeof api.openRowMenu === "function") api.openRowMenu(event, actions, row);
    else openMenu({ x: event.clientX, y: event.clientY }, actions);
  }

  async function performRowAction(row, kind, anchor, point = null) {
    if (kind === "copy") {
      try {
        await navigator.clipboard.writeText(row.id);
      } catch {}
      return;
    }
    if (!rowIsEditable(row)) return;
    if (kind === "add") {
      addAndEditPermission(row, anchor, point);
    } else if (kind === "remove") {
      if (draftId === row.id && row.value == null) {
        draftId = null;
        renderDetails();
        return;
      }
      void savePermission(row, { id: row.id, value: null });
    } else if (kind === "negate") {
      void savePermission(row, {
        id: row.id,
        value: row.value,
        negated: !row.negated,
        skip: row.skip,
      });
    } else if (kind === "skip") {
      void savePermission(row, {
        id: row.id,
        value: row.value,
        negated: row.negated,
        skip: !row.skip,
      });
    }
  }

  function addAndEditPermission(row, anchor, point = null) {
    if (!rowIsEditable(row)) return;
    const activation = permissionRowActivation(row);
    if (activation === PERMISSION_ROW_ACTIVATION.none) return;
    if (activation === PERMISSION_ROW_ACTIVATION.add) {
      void savePermission(row, { id: row.id, value: 1, negated: false, skip: false });
    } else if (activation === PERMISSION_ROW_ACTIVATION.selectIcon) {
      selectPermissionIcon(row, anchor, point);
    } else {
      startDraft(row);
    }
  }

  function selectPermissionIcon(row, anchor, point = null) {
    if (!rowIsEditable(row)) return;
    if (typeof api.chooseIcon !== "function") {
      setStatus(copy.serverIcons, "error");
      return;
    }
    const trigger = anchor instanceof Element
      ? anchor
      : content.querySelector('[data-permission-id="' + CSS.escape(row.id) + '"]');
    if (!trigger) return;
    void api.chooseIcon(
      trigger,
      row.value === null || row.value === undefined ? null : row.value >>> 0,
      id => {
        void savePermission(row, {
          id: row.id,
          value: id | 0,
          negated: row.negated,
          skip: row.skip,
        });
      },
      point,
    );
  }

  function startDraft(row) {
    if (!rowIsEditable(row)) return;
    draftId = row.id;
    renderDetails();
    const focusInput = () => {
      const input = content.querySelector(
        '[data-permission-id="' + CSS.escape(row.id) + '"] .server-permissions-value-input',
      );
      if (!input) return;
      input.focus({ preventScroll: true });
      input.select();
    };
    focusInput();
    queueMicrotask(focusInput);
    requestAnimationFrame(focusInput);
  }

  function applyLocalPermissionEdit(row, edit) {
    if (edit.value === null || edit.value === undefined) {
      row.value = null;
      delete row.negated;
      delete row.skip;
      return;
    }
    row.value = edit.value;
    row.negated = Boolean(edit.negated);
    row.skip = Boolean(edit.skip);
  }

  function refreshPermissionRow(row) {
    const scrollTop = content.scrollTop;
    if (assignedOnly.checked && (row.value === null || row.value === undefined)) {
      renderDetails();
      content.scrollTop = scrollTop;
      return;
    }
    const current = content.querySelector(
      '[data-permission-id="' + CSS.escape(row.id) + '"]',
    );
    if (!current) {
      renderDetails();
      content.scrollTop = scrollTop;
      return;
    }
    current.replaceWith(renderPermissionRow(row));
    content.scrollTop = scrollTop;
  }

  async function savePermission(row, edit) {
    if (!report || !rowIsEditable(row)) return false;
    const activeReport = report;
    const activeGroup = activeReport.groupId;
    const activeScope = activeReport.scope;
    const writeGeneration = (permissionWriteGenerations.get(edit.id) ?? 0) + 1;
    permissionWriteGenerations.set(edit.id, writeGeneration);
    setStatus("");
    const applyReportedValue = result => {
      const reported = result?.report?.rows?.find(candidate => candidate.id === edit.id);
      if (!reported) return false;
      applyLocalPermissionEdit(row, {
        id: reported.id,
        value: reported.value,
        negated: reported.negated,
        skip: reported.skip,
      });
      return true;
    };
    try {
      const result = fixedTarget
        ? await api.writeFixedPermission(fixedTarget, edit)
        : await api.writePermission(activeScope, activeGroup, edit);
      if (
        report !== activeReport ||
        writeGeneration !== permissionWriteGenerations.get(edit.id)
      ) return false;
      if (result?.error) {
        draftId = null;
        applyReportedValue(result);
        reportMutationError(new Error(result.error), copy.updateFailed);
        refreshPermissionRow(row);
        return false;
      }
      draftId = null;
      if (!applyReportedValue(result)) applyLocalPermissionEdit(row, edit);
      refreshPermissionRow(row);
      setStatus(copy.saved);
      return true;
    } catch (error) {
      if (
        report !== activeReport ||
        writeGeneration !== permissionWriteGenerations.get(edit.id)
      ) return false;
      draftId = null;
      reportMutationError(error, copy.updateFailed);
      refreshPermissionRow(row);
      return false;
    }
  }

  function permissionDescription(row) {
    return localizedPermissionDescription(
      permissionLabels,
      language,
      row.id,
      row.description ?? "",
    );
  }

  function valueEditor(row, assigned) {
    const valueKind = permissionRowValueKind(row);
    const value = node(
      "div",
      "ts-permission-value tsv-flex-center" + (valueKind === "integer" ? " integer" : ""),
    );
    if (valueKind === "boolean" && assigned) {
      const checked = row.value !== 0;
      const toggle = iconButton(
        permissionDescription(row),
        checked ? "checkbox_checked" : "checkbox_unchecked",
        () => void savePermission(row, {
          id: row.id,
          value: checked ? 0 : 1,
          negated: row.negated,
          skip: row.skip,
        }),
        "server-permissions-toggle",
      );
      toggle.setAttribute("role", "checkbox");
      toggle.setAttribute("aria-checked", String(checked));
      value.append(toggle);
      return value;
    }
    if (valueKind === "icon") {
      const select = iconButton(copy.serverIcons, "server_icons", () => {
        selectPermissionIcon(row, select);
      }, "server-permissions-icon-value");
      if (assigned && validIconId(row.value >>> 0)) {
        void showServerIcon(select, iconPreviews.get, row.value >>> 0);
      }
      value.append(select);
      return value;
    }
    const input = document.createElement("input");
    input.className = "server-permissions-value-input";
    input.type = "text";
    input.inputMode = "numeric";
    input.value = String(assigned ? row.value : 1);
    input.setAttribute("aria-label", copy.value + " " + (permissionDescription(row) || row.name));
    const original = input.value;
    const draft = !assigned;
    let cancelled = false;
    input.addEventListener("focus", () => input.select());
    input.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      } else if (event.key === "Escape") {
        event.preventDefault();
        cancelled = true;
        input.value = original;
        input.blur();
      }
    });
    input.addEventListener("blur", () => {
      if (cancelled) {
        cancelled = false;
        if (draft) {
          draftId = null;
          renderDetails();
        } else {
          input.value = original;
        }
        return;
      }
      if (!draft && input.value === original) return;
      const normalized = normalizeServerPermissionInput(row, input.value, original);
      if (normalized.error) {
        input.value = original;
        setStatus(normalized.error, "error");
        return;
      }
      void savePermission(row, {
        id: row.id,
        value: normalized.value,
        negated: row.negated,
        skip: row.skip,
      });
    });
    value.append(input);
    return value;
  }

  function flagsEditor(row, assigned) {
    if (report?.scope !== PERMISSION_GROUP_KIND.server || !assigned) return null;
    if (!row.negated && !row.skip) return null;
    const flags = node("div", "server-permissions-flags");
    for (const [active, label, tooltip, iconName, className] of [
      [row.negated, copy.negated, copy.negateTooltip, "permission_negate", "negated"],
      [row.skip, copy.skip, copy.skipTooltip, "permission_skip", "skipped"],
    ]) {
      if (!active) continue;
      const flag = node("span", "server-permissions-flag " + className);
      flag.setAttribute("aria-label", tooltip);
      flag.tabIndex = 0;
      flag.append(icon(iconName), node("span", "", label));
      attachTooltip(flag, tooltip);
      flags.append(flag);
    }
    return flags;
  }

  function renderPermissionRow(row) {
    const assigned = row.value !== null && row.value !== undefined;
    const draft = draftId === row.id && !assigned;
    const presentedAssigned = assigned || draft;
    const valueKind = permissionRowValueKind(row);
    const item = node(
      "div",
      "ts-permission-entry tsv-item tsv-no-padding" +
        (presentedAssigned ? " ts-permission-granted" : ""),
    );
    item.dataset.permissionId = row.id;
    item.dataset.assigned = String(presentedAssigned);
    if (row.negated || row.skip) item.dataset.flagged = "true";
    item.append(node("div", "tsv-item-highlight"));
    if (showValueTypes.checked) {
      const nativeValueKind = copy.types[valueKind] ?? "num";
      const properties = node("div", "ts-permission-properties");
      properties.append(node(
        "span",
        "ts-permission-type server-permissions-type server-permissions-native-type " +
          nativeValueKind,
        nativeValueKind,
      ));
      item.append(properties);
    }
    const info = node(
      "div",
      "ts-permission-info tsv-flex-grow tsv-text-truncate server-permissions-info",
    );
    const description = permissionDescription(row);
    const displayName = showDescriptions.checked && description ? description : row.name;
    info.textContent = displayName;
    item.append(info);
    const flags = flagsEditor(row, assigned);
    if (flags) item.append(flags);
    if (presentedAssigned) item.append(valueEditor(row, assigned));
    const actions = node(
      "div",
      "ts-permission-actions tsv-reveal-on-hover",
    );
    const action = iconButton(
      presentedAssigned ? copy.removePermission : copy.addPermission,
      presentedAssigned ? "delete" : valueKind === "icon" ? "server_icons" : "add",
      event => {
        event.stopPropagation();
        if (draft) {
          draftId = null;
          renderDetails();
        } else if (assigned) {
          void savePermission(row, { id: row.id, value: null });
        } else {
          addAndEditPermission(
            row,
            event.currentTarget,
            event.clientX || event.clientY
              ? { x: event.clientX, y: event.clientY }
              : null,
          );
        }
      },
      presentedAssigned ? "tsv-action tsv-is-destructive" : "tsv-action",
    );
    action.dataset.permissionAction = presentedAssigned ? "remove" : "add";
    actions.append(action);
    item.append(actions);
    const open = event => {
      event.preventDefault();
      event.stopPropagation();
      rowMenu(row, event);
    };
    item.addEventListener("contextmenu", open);
    item.addEventListener("dblclick", event => {
      if (event.target.closest("button, input, label")) return;
      event.preventDefault();
      addAndEditPermission(
        row,
        event.currentTarget,
        event.clientX || event.clientY
          ? { x: event.clientX, y: event.clientY }
          : null,
      );
    });
    return item;
  }

  function renderPermissionTree() {
    categoryControls.clear();
    const filterActive = Boolean(search.value.trim()) || assignedOnly.checked;
    const visible = filterServerPermissionRows(report.rows, {
      query: search.value,
      assignedOnly: assignedOnly.checked,
    });
    if (!visible.length) {
      const notice = node("div", "ts-permissions-info");
      notice.append(node("span", "", copy.noMatches));
      content.append(notice);
      return;
    }
    const allRoots = groupServerPermissionRows(report.rows, report.categories);
    const countRows = root => root.direct.length
      + root.sections.reduce((total, section) => total + section.rows.length, 0);
    for (const root of groupServerPermissionRows(visible, report.categories)) {
      const filteredCount = countRows(root);
      const totalCount = allRoots.find(candidate => candidate.key === root.key);
      const hiddenCount = totalCount ? countRows(totalCount) - filteredCount : 0;
      const rootCategory = categoryRoot(
        serverPermissionCategoryLabel("root", root.root, language),
        "root:" + root.key,
        {
          forceOpen: filterActive,
          visibleCount: filteredCount,
          hiddenCount: filterActive ? hiddenCount : 0,
          totalCount: totalCount ? countRows(totalCount) : filteredCount,
          showStats: true,
        },
      );
      for (const row of root.direct) rootCategory.entries.append(renderPermissionRow(row));
      for (const section of root.sections) {
        const sectionCategory = childInspector(
          serverPermissionCategoryLabel("section", section.section, language),
          section.key,
          rootCategory.indentation,
          filterActive,
        );
        for (const row of section.rows) sectionCategory.entries.append(renderPermissionRow(row));
        rootCategory.entries.append(sectionCategory);
      }
      content.append(rootCategory);
    }
  }

  function renderDetails() {
    replaceContent();
    if (!report) {
      content.append(node("div", "server-permissions-loading"));
      return;
    }
    if (report.canList === false) {
      const notice = node("div", "ts-permissions-info server-permissions-notice error");
      notice.append(icon("warning"), node("span", "", copy.denied));
      content.append(notice);
      return;
    }
    if (canLoadMembers()) {
      const membersButton = node("button", "server-permissions-members-button");
      membersButton.type = "button";
      membersButton.append(icon("contacts"));
      membersButton.append(node("span", "", permissionGroupMemberButtonLabel(members.length, groupCopy)));
      membersButton.disabled = membersLoading;
      membersButton.addEventListener("click", () => {
        view = "members";
        membersQuery = "";
        renderView();
      });
      content.append(membersButton);
    }
    renderPermissionTree();
  }

  function showMemberMenu(event, member) {
    if (!canUse("removeGroupMember", currentGroupMemberCapabilities().removeMembers) || busy) return;
    const point = { x: event.clientX, y: event.clientY };
    openMenu(point, [{
      label: copy.remove,
      icon: "delete",
      destructive: true,
      action: () => confirmMemberRemoval(member, point),
    }]);
  }

  function renderMembers() {
    if (!membersLoaded) {
      content.append(node("p", "server-permissions-empty", membersLoading ? copy.loadingMembers : copy.nobody));
      return;
    }
    const visible = filterPermissionGroupMembers(members, search.value);
    if (!visible.length) {
      content.append(node("p", "server-permissions-empty", members.length ? copy.noResults : copy.nobody));
      return;
    }
    const list = node("ul", "permission-group-member-list");
    for (const member of visible) {
      const item = node("li", "permission-group-member");
      item.tabIndex = 0;
      item.dataset.databaseId = String(member.databaseId);
      item.append(icon("contacts"), node("span", "", member.nickname));
      const open = event => {
        event.preventDefault();
        event.stopPropagation();
        showMemberMenu(event, member);
      };
      item.addEventListener("contextmenu", open);
      item.addEventListener("keydown", event => {
        if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) open(event);
      });
      list.append(item);
    }
    content.append(list);
  }

  async function confirmMemberRemoval(member, point) {
    const confirmed = await openConfirmation(point, {
      title: copy.warning,
      subtitle: copy.removeMemberWarning
        .replace("{client}", member.nickname)
        .replace("{group}", currentGroup()?.name ?? ""),
      cancelLabel: copy.cancel,
      confirmLabel: copy.confirm,
    });
    if (confirmed) await removeMember(member);
  }

  async function removeMember(member) {
    setBusy(true);
    try {
      const result = await api.removeGroupMember(scope, groupId, member.databaseId);
      if (result?.error) throw new Error(result.error);
      members = members.filter(item => String(item.databaseId) !== String(member.databaseId));
      setStatus("");
      renderView();
    } catch (error) {
      reportMutationError(error, copy.memberRemoveFailed);
    } finally {
      setBusy(false);
    }
  }

  search.addEventListener("input", () => {
    rememberSearchValue();
    if (view === "overview" || view === "members") renderView();
    else renderDetails();
  });
  search.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !search.value) return;
    event.preventDefault();
    event.stopPropagation();
    search.value = "";
    rememberSearchValue();
    if (view === "overview" || view === "members") renderView();
    else renderDetails();
  });
  for (const input of [assignedOnly, showDescriptions, showValueTypes]) {
    input.addEventListener("change", () => {
      updateOptionsButton();
      writePermissionViewPreferences({
        assignedOnly: assignedOnly.checked,
        descriptions: showDescriptions.checked,
        valueTypes: showValueTypes.checked,
      });
      if (view === "details") renderDetails();
    });
  }
  root.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    navigateBack();
  });
  document.addEventListener("dragstart", cacheDragStart, true);
  document.addEventListener("dragend", finishDrag, true);
  root.addEventListener("dragenter", handlePermissionDragEnter);
  root.addEventListener("dragover", handlePermissionDragOver);
  root.addEventListener("dragleave", handlePermissionDragLeave);
  root.addEventListener("drop", handlePermissionDrop);
  const flushPendingCatalogRefresh = () => {
    if (document.visibilityState !== "visible" || !pendingCatalogRefresh) return;
    pendingCatalogRefresh = false;
    void refreshGroupCatalogs();
  };
  document.addEventListener("visibilitychange", flushPendingCatalogRefresh);
  const unsubscribeGroupsChanged = typeof api.onGroupsChanged === "function"
    ? api.onGroupsChanged(event => {
        const listPermissions = event?.catalogs?.listPermissions;
        const listPermission = scope === PERMISSION_GROUP_KIND.server
          ? listPermissions?.serverGroup
          : listPermissions?.channelGroup;
        if (
          event?.source === "listPermissions" &&
          typeof listPermission === "boolean"
        ) {
          if (view === "details" && detailListPermission !== listPermission) {
            detailListPermission = listPermission;
            if (busy) pendingDetailsPermissionReload = true;
            else void loadDetails(true);
          }
          return;
        }
        if (!busy && document.visibilityState === "visible" && applyCatalogSnapshot(event?.catalogs)) {
          return;
        }
        pendingCatalogRefresh = true;
        void refreshGroupCatalogs();
      })
    : undefined;
  let destroyed = false;
  let watchesPermissionGroups = false;
  const beginGroupWatch = () => {
    if (
      destroyed ||
      fixedTarget ||
      watchesPermissionGroups ||
      typeof api.watchPermissionGroups !== "function"
    ) return;
    watchesPermissionGroups = api.watchPermissionGroups(true) !== false;
  };
  if (fixedTarget) {
    void loadFixedDetails();
  } else {
    void loadOverview().finally(beginGroupWatch);
  }

  return {
    root,
    load: fixedTarget ? () => loadFixedDetails() : loadOverview,
    reload: () => fixedTarget
      ? loadFixedDetails(true)
      : view === "details" ? loadDetails(true) : loadOverview(),
    destroy() {
      destroyed = true;
      requestGeneration += 1;
      nativeScrollCleanup?.();
      nativeScrollCleanup = null;
      cancelScheduledDragLeave();
      document.removeEventListener("dragstart", cacheDragStart, true);
      document.removeEventListener("dragend", finishDrag, true);
      root.removeEventListener("dragenter", handlePermissionDragEnter);
      root.removeEventListener("dragover", handlePermissionDragOver);
      root.removeEventListener("dragleave", handlePermissionDragLeave);
      root.removeEventListener("drop", handlePermissionDrop);
      if (watchesPermissionGroups) api.watchPermissionGroups(false);
      document.removeEventListener("visibilitychange", flushPendingCatalogRefresh);
      unsubscribeGroupsChanged?.();
      closeMenus();
      iconPreviews.dispose();
      root.remove();
    },
    setScope(kind) {
      if (fixedTarget) return Promise.resolve();
      if (kind === PERMISSION_GROUP_KIND.server || kind === PERMISSION_GROUP_KIND.channel) {
        const group = groups[keyForScope(kind)][0];
        if (group) return openGroup(kind, group.id);
      }
      return Promise.resolve();
    },
    getState() {
      return {
        view,
        scope,
        groupId,
        groups,
        defaultGroupIds,
        capabilities,
        report,
        members,
        membersLoaded,
        busy,
        fixedTarget,
      };
    },
  };
}
