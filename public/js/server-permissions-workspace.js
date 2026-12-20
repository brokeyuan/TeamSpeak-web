import {
  PERMISSION_GROUP_KIND,
  filterPermissionGroupMembers,
  permissionGroupActionAvailability,
  permissionGroupBadges,
  permissionGroupMemberButtonLabel,
  permissionGroupSections,
  permissionCopyLanguage,
  permissionRowMenu,
  permissionRowMenuEdit,
} from "./permission-group-model.js";
import {
  createServerIconPreviews,
  showServerIcon,
  validIconId,
} from "./server-icon-previews.js";

const COPY = {
  en: {
    title: "Permissions",
    close: "Close",
    back: "Back",
    serverGroups: "Server Groups",
    channelGroups: "Channel Groups",
    group: "Group",
    searchGroups: "Search groups",
    search: "Search permissions",
    searchMembers: "Search members",
    options: "Permission options",
    assignedOnly: "Show only granted",
    descriptions: "Show descriptions",
    valueTypes: "Show value types",
    expandAll: "Expand all",
    collapseAll: "Collapse all",
    refresh: "Refresh",
    loadingGroups: "Loading groups…",
    loadingPermissions: "Loading permissions…",
    noGroups: "No groups are available",
    noMatches: "No matching permissions",
    readonly: "You can view this group, but the server does not allow you to edit its permissions.",
    denied: "You do not have permission to view this group's permission entries.",
    add: "Add",
    cancel: "Cancel",
    remove: "Remove",
    addPermission: "Add Permission",
    removePermission: "Remove Permission",
    copyName: "Copy Permission Name",
    addNegateFlag: "Add Negate Flag",
    removeNegateFlag: "Remove Negate Flag",
    addSkipFlag: "Add Skip Flag",
    removeSkipFlag: "Remove Skip Flag",
    copyFailed: "Could not copy the permission name",
    serverIcons: "Server Icons",
    value: "Value",
    negated: "Negated",
    skip: "Skip",
    saved: "Permission updated",
    serverGroup: "Server group",
    channelGroup: "Channel group",
    guest: "Guest",
    channelAdmin: "Channel Admin",
    newGroup: "New Group",
    rename: "Rename",
    delete: "Delete",
    setServerGuest: "Set as Server Guest",
    setChannelGuest: "Set as Channel Guest",
    setChannelAdmin: "Set as Channel Admin",
    members: "Members",
    membersLoading: "Loading members…",
    nobody: "Nobody",
    noResults: "No results",
    deleteGroup: "Delete this group?",
    confirmDelete: "I understand this permanently deletes the group.",
    removeMember: "Remove",
    removeMemberWarning: "Remove this member from the group?",
    createFailed: "Could not create the group",
    renameFailed: "Could not rename the group",
    deleteFailed: "Could not delete the group",
    defaultFailed: "Could not set the default group",
    membersFailed: "Could not load group members",
    memberRemoveFailed: "Could not remove the member from the group",
    groupsFailed: "Could not load permission groups",
    confirmationRequired: "Select the confirmation checkbox to delete this group.",
    unknownRoot: "Other",
    types: {
      boolean: "bool",
      integer: "num",
      power: "pow",
      icon: "icon",
    },
  },
  zh: {
    title: "权限",
    close: "关闭",
    back: "返回",
    serverGroups: "服务器组",
    channelGroups: "频道组",
    group: "组",
    searchGroups: "搜索组",
    search: "搜索权限",
    searchMembers: "搜索成员",
    options: "权限选项",
    assignedOnly: "仅显示已授予的权限",
    descriptions: "显示描述",
    valueTypes: "显示值类型",
    expandAll: "全部展开",
    collapseAll: "全部折叠",
    refresh: "刷新",
    loadingGroups: "正在读取组…",
    loadingPermissions: "正在读取权限…",
    noGroups: "没有可用的组",
    noMatches: "没有符合条件的权限",
    readonly: "你可以查看该组，但服务器不允许你编辑其权限。",
    denied: "你没有权限查看该组的权限条目。",
    add: "添加",
    cancel: "取消",
    remove: "移除",
    addPermission: "添加权限",
    removePermission: "移除权限",
    copyName: "复制权限名称",
    addNegateFlag: "添加否定标志",
    removeNegateFlag: "移除否定标志",
    addSkipFlag: "添加跳过标志",
    removeSkipFlag: "移除跳过标志",
    copyFailed: "无法复制权限名称",
    serverIcons: "服务器图标",
    value: "值",
    negated: "取反",
    skip: "跳过",
    saved: "权限已更新",
    serverGroup: "服务器组",
    channelGroup: "频道组",
    guest: "访客",
    channelAdmin: "频道管理员",
    newGroup: "新组",
    rename: "重命名",
    delete: "删除",
    setServerGuest: "设为服务器访客组",
    setChannelGuest: "设为频道访客组",
    setChannelAdmin: "设为频道管理员组",
    members: "成员",
    membersLoading: "正在读取成员…",
    nobody: "暂无成员",
    noResults: "无结果",
    deleteGroup: "您确定要删除该组吗",
    confirmDelete: "我了解此操作会永久删除该组。",
    removeMember: "移除",
    removeMemberWarning: "您确定要将该成员从组中移除吗？",
    createFailed: "无法创建组",
    renameFailed: "无法重命名组",
    deleteFailed: "无法删除组",
    defaultFailed: "无法设置默认组",
    membersFailed: "无法读取组成员",
    memberRemoveFailed: "无法将该成员从组中移除",
    groupsFailed: "无法读取权限组",
    confirmationRequired: "请勾选确认后再删除该组。",
    unknownRoot: "其他",
    types: {
      boolean: "布尔",
      integer: "整数",
      power: "权限值",
      icon: "图标",
    },
  },
};

const ROOT_LABELS = {
  global: ["Global", "全局"],
  virtualServer: ["Virtual Server", "虚拟服务器"],
  channel: ["Channel", "频道"],
  group: ["Group", "组"],
  client: ["Client", "客户端"],
  fileTransfer: ["File Transfer", "文件传输"],
  uncategorized: ["Other", "其他"],
};

const SECTION_LABELS = {
  information: ["Information", "信息"],
  virtualServerManagement: ["Virtual Server Management", "虚拟服务器管理"],
  administration: ["Administration", "管理"],
  settings: ["Settings", "设置"],
  create: ["Create", "创建"],
  modify: ["Modify", "修改"],
  delete: ["Delete", "删除"],
  access: ["Access", "访问"],
  basic: ["Basic", "基本"],
};

function copyFor(language) {
  return COPY[permissionCopyLanguage(language)] ?? COPY.en;
}

export const PERMISSION_VIEW_STORAGE_KEYS = Object.freeze({
  assignedOnly: "filter_unassigned_permissions",
  descriptions: "show_permission_descriptions",
  valueTypes: "show_permission_types",
});

export function normalizePermissionViewPreferences(value) {
  return {
    assignedOnly: value?.assignedOnly === true,
    descriptions: value?.descriptions !== false,
    valueTypes: value?.valueTypes !== false,
  };
}

export function readPermissionViewPreferences(storage = globalThis.localStorage) {
  const readBoolean = (key, fallback) => {
    try {
      const value = storage?.getItem(key);
      return value === null || value === undefined ? fallback : value === "true";
    } catch {
      return fallback;
    }
  };
  return normalizePermissionViewPreferences({
    assignedOnly: readBoolean(PERMISSION_VIEW_STORAGE_KEYS.assignedOnly, false),
    descriptions: readBoolean(PERMISSION_VIEW_STORAGE_KEYS.descriptions, true),
    valueTypes: readBoolean(PERMISSION_VIEW_STORAGE_KEYS.valueTypes, true),
  });
}

export function writePermissionViewPreferences(
  preferences,
  storage = globalThis.localStorage,
) {
  const normalized = normalizePermissionViewPreferences(preferences);
  try {
    storage?.setItem(
      PERMISSION_VIEW_STORAGE_KEYS.assignedOnly,
      String(normalized.assignedOnly),
    );
    storage?.setItem(
      PERMISSION_VIEW_STORAGE_KEYS.descriptions,
      String(normalized.descriptions),
    );
    storage?.setItem(
      PERMISSION_VIEW_STORAGE_KEYS.valueTypes,
      String(normalized.valueTypes),
    );
  } catch {}
}

export function serverPermissionCategoryLabel(kind, value, language = "en") {
  const labels = kind === "root" ? ROOT_LABELS : SECTION_LABELS;
  const translation = labels[value];
  if (!translation) return value || copyFor(language).unknownRoot;
  return language === "zh" ? translation[1] : translation[0];
}

export function filterServerPermissionRows(
  rows,
  { query = "", assignedOnly = false } = {},
) {
  const source = String(query ?? "");
  const needle = source.length > 0 ? source.toLocaleLowerCase() : "";
  return rows.filter(row => {
    if (assignedOnly && (row.value === null || row.value === undefined)) return false;
    if (!needle) return true;
    const searchable = String(row.name ?? "") + ": " + String(row.description ?? "");
    return searchable.toLocaleLowerCase().includes(needle);
  });
}

export function summarizeServerPermissionRows(
  rows,
  visibleRows,
  categories = [],
) {
  const visibleIds = new Set(visibleRows.map(row => row.id));
  return groupServerPermissionRows(rows, categories).map(root => {
    const countRows = group => group.direct.length
      + group.sections.reduce((total, section) => total + section.rows.length, 0);
    const countVisibleRows = group => group.direct.filter(row => visibleIds.has(row.id)).length
      + group.sections.reduce(
        (total, section) => total + section.rows.filter(row => visibleIds.has(row.id)).length,
        0,
      );
    const totalCount = countRows(root);
    const matchingCount = countVisibleRows(root);
    return {
      key: root.key,
      totalCount,
      matchingCount,
      filteredCount: totalCount - matchingCount,
    };
  });
}

/**
 * Preserve the native permission root/section order while returning only
 * branches which contain visible rows.
 */
export function groupServerPermissionRows(rows, categories = []) {
  const categoriesByKey = new Map(categories.map(category => [category.key, category]));
  const roots = new Map();
  for (const row of rows) {
    const category = categoriesByKey.get(row.category?.key) ?? row.category ?? {
      key: "uncategorized:unknown",
      order: Number.MAX_SAFE_INTEGER,
      root: "uncategorized",
      section: null,
    };
    let root = roots.get(category.root);
    if (!root) {
      root = {
        key: category.root,
        root: category.root,
        order: category.order,
        direct: [],
        sections: new Map(),
      };
      roots.set(category.root, root);
    }
    root.order = Math.min(root.order, category.order);
    if (!category.section) {
      root.direct.push(row);
      continue;
    }
    let section = root.sections.get(category.section);
    if (!section) {
      section = {
        key: category.key,
        section: category.section,
        order: category.order,
        rows: [],
      };
      root.sections.set(category.section, section);
    }
    section.order = Math.min(section.order, category.order);
    section.rows.push(row);
  }
  return [...roots.values()]
    .sort((left, right) => left.order - right.order)
    .map(root => ({
      ...root,
      sections: [...root.sections.values()].sort((left, right) => left.order - right.order),
    }));
}

export function normalizeServerPermissionInput(
  row,
  rawValue,
  fallbackValue = row?.value ?? 0,
) {
  const text = String(rawValue ?? "").trim();
  let parsed = Number.parseInt(text);
  if (Number.isNaN(parsed)) parsed = Number.parseInt(String(fallbackValue));
  if (Number.isNaN(parsed)) parsed = 0;
  return {
    value: Math.max(-999_999_999, Math.min(999_999_999, parsed)),
    error: null,
  };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function iconButton(label, iconName, action, className = "") {
  const button = element("button", "server-permissions-icon-button " + className);
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "/ts-icons.svg#" + iconName);
  svg.append(use);
  button.append(svg);
  button.addEventListener("click", action);
  return button;
}

function textButton(label, action, className = "") {
  const button = element("button", "server-permissions-button " + className, label);
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

function errorMessage(error, fallback) {
  if (typeof error === "string" && error) return error;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function unwrapGroups(result) {
  if (Array.isArray(result)) return { groups: result, error: null };
  return {
    groups: Array.isArray(result?.groups) ? result.groups : [],
    error: result?.error ?? null,
  };
}

function unwrapReport(result) {
  if (result?.rows && result?.scope && result?.groupId) {
    return { report: result, error: null };
  }
  return {
    report: result?.report ?? null,
    error: result?.error ?? null,
  };
}

function closeFallbackMenu() {
  document.querySelectorAll(".server-permissions-popup-menu").forEach(menu => menu.remove());
}

function actionsMenu(anchor, actions) {
  closeFallbackMenu();
  const menu = element("div", "server-permissions-popup-menu");
  menu.setAttribute("role", "menu");
  const bounds = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, bounds.left) + "px";
  menu.style.top = Math.max(8, bounds.bottom) + "px";
  for (const action of actions) {
    if (!action) continue;
    const button = element("button", action.destructive ? "destructive" : "");
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.disabled = action.disabled === true;
    if (action.icon) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "/ts-icons.svg#" + action.icon);
      svg.setAttribute("aria-hidden", "true");
      svg.append(use);
      button.append(svg);
    }
    button.append(element("span", "", action.label));
    button.addEventListener("click", () => {
      closeFallbackMenu();
      void action.action?.();
    });
    menu.append(button);
  }
  document.body.append(menu);
  queueMicrotask(() => {
    const dismiss = event => {
      if (menu.contains(event.target)) return;
      menu.remove();
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", dismiss, true);
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", dismiss, true);
  });
  return menu;
}

/**
 * Standalone TS6 permission workspace. The API intentionally mirrors the
 * backend module so a caller can bridge it into either WebSocket responses or
 * an in-process voice client without this file owning transport concerns.
 */
export function createServerPermissionsWorkspace({
  container,
  api,
  language = "en",
  close = () => {},
}) {
  if (!(container instanceof Element)) {
    throw new TypeError("A valid permission workspace container is required");
  }
  if (!api || typeof api.readGroups !== "function" ||
      typeof api.readPermissions !== "function" || typeof api.writePermission !== "function") {
    throw new TypeError("Permission workspace API is incomplete");
  }

  const copy = copyFor(language);
  const root = element("section", "server-permissions-workspace");
  root.setAttribute("aria-label", copy.title);
  root.dataset.scope = "serverGroup";

  const header = element("header", "server-permissions-header");
  const heading = element("div", "server-permissions-heading");
  const headingTitle = element("h2", "", copy.title);
  headingTitle.id = "server-permissions-workspace-title";
  heading.append(headingTitle, element("p", "", copy.serverGroups));
  const closeButton = iconButton(copy.close, "item_close", () => close(), "server-permissions-close");
  header.append(heading, closeButton);

  const tabs = element("div", "server-permissions-scope-tabs");
  tabs.setAttribute("role", "tablist");
  const serverGroupsTab = textButton(copy.serverGroups, () => void chooseScope("serverGroup"));
  const channelGroupsTab = textButton(copy.channelGroups, () => void chooseScope("channelGroup"));
  serverGroupsTab.setAttribute("role", "tab");
  channelGroupsTab.setAttribute("role", "tab");
  tabs.append(serverGroupsTab, channelGroupsTab);

  const groupControls = element("label", "server-permissions-group-picker");
  groupControls.append(element("span", "", copy.group));
  const groupSelect = document.createElement("select");
  groupControls.append(groupSelect);

  const toolRow = element("div", "server-permissions-tools");
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = copy.search;
  search.setAttribute("aria-label", copy.search);
  const options = document.createElement("details");
  options.className = "server-permissions-options";
  const optionsButton = element("summary", "server-permissions-icon-button");
  optionsButton.setAttribute("aria-label", copy.options);
  optionsButton.title = copy.options;
  const optionsIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const optionsUse = document.createElementNS("http://www.w3.org/2000/svg", "use");
  optionsUse.setAttribute("href", "/ts-icons.svg#item_menu");
  optionsIcon.append(optionsUse);
  optionsButton.append(optionsIcon);
  const optionsPanel = element("div", "server-permissions-options-panel");
  const assignedOnly = document.createElement("input");
  assignedOnly.type = "checkbox";
  const showDescriptions = document.createElement("input");
  showDescriptions.type = "checkbox";
  showDescriptions.checked = true;
  const showValueTypes = document.createElement("input");
  showValueTypes.type = "checkbox";
  showValueTypes.checked = true;
  for (const [input, labelText] of [
    [assignedOnly, copy.assignedOnly],
    [showDescriptions, copy.descriptions],
    [showValueTypes, copy.valueTypes],
  ]) {
    const label = element("label");
    label.append(input, " ", labelText);
    optionsPanel.append(label);
  }
  const expandAll = textButton(copy.expandAll, () => setAllCategoriesOpen(true));
  const collapseAll = textButton(copy.collapseAll, () => setAllCategoriesOpen(false));
  const refresh = textButton(copy.refresh, () => void loadReport(true));
  optionsPanel.append(expandAll, collapseAll, refresh);
  options.append(optionsButton, optionsPanel);
  toolRow.append(search, options);

  const status = element("p", "server-permissions-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const content = element("div", "server-permissions-content");
  root.append(header, tabs, groupControls, toolRow, status, content);
  container.replaceChildren(root);

  let scope = "serverGroup";
  let groups = [];
  let report = null;
  let groupId = null;
  let requestGeneration = 0;
  let busy = false;
  let draftId = null;
  const collapsedCategories = new Set();

  function setStatus(message, kind = "") {
    status.textContent = message;
    status.dataset.kind = kind;
  }

  function setBusy(next) {
    busy = next;
    root.setAttribute("aria-busy", String(next));
    root.classList.toggle("is-busy", next);
  }

  function activeCopy() {
    return scope === "serverGroup" ? copy.serverGroup : copy.channelGroup;
  }

  function renderScope() {
    root.dataset.scope = scope;
    heading.lastElementChild.textContent = activeCopy();
    for (const [tab, tabScope] of [
      [serverGroupsTab, "serverGroup"],
      [channelGroupsTab, "channelGroup"],
    ]) {
      const selected = scope === tabScope;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      tab.classList.toggle("active", selected);
    }
  }

  function renderGroupOptions() {
    groupSelect.replaceChildren();
    if (!groups.length) {
      const option = document.createElement("option");
      option.textContent = copy.noGroups;
      option.value = "";
      groupSelect.append(option);
      groupSelect.disabled = true;
      return;
    }
    groupSelect.disabled = false;
    for (const group of groups) {
      const option = document.createElement("option");
      option.value = group.id;
      const badge = group.isDefault || group.isChannelAdminDefault
        ? " — " + (group.isChannelAdminDefault ? copy.channelAdmin : copy.guest)
        : "";
      option.textContent = group.name + badge;
      option.selected = group.id === groupId;
      groupSelect.append(option);
    }
  }

  function categoryDetails(label, level, key) {
    const details = element("details", "server-permissions-category level-" + level);
    details.open = !collapsedCategories.has(key);
    details.addEventListener("toggle", () => {
      if (details.open) collapsedCategories.delete(key);
      else collapsedCategories.add(key);
    });
    details.append(element("summary", "", label));
    return details;
  }

  function setAllCategoriesOpen(open) {
    for (const details of content.querySelectorAll(".server-permissions-category")) {
      details.open = open;
      const key = details.dataset.categoryKey;
      if (open) collapsedCategories.delete(key);
      else collapsedCategories.add(key);
    }
    options.open = false;
  }

  function rowMenu(row, event) {
    if (!report) return;
    const editable = report.editable === true && row.editable !== false && !busy;
    const anchor = event.currentTarget instanceof Element ? event.currentTarget : null;
    const actions = permissionRowMenu(row, { scope, copy, editable })
      .map(action => ({
        ...action,
        action: () => void performRowAction(row, action.kind, anchor),
      }));
    if (!actions.length) return;
    if (typeof api.openRowMenu === "function") {
      api.openRowMenu(event, actions, row);
    } else {
      actionsMenu(event.currentTarget, actions);
    }
  }

  async function performRowAction(row, kind, anchor = null) {
    if (kind === "copy") {
      try {
        await navigator.clipboard.writeText(row.id);
      } catch {
        setStatus(copy.copyFailed, "error");
      }
      return;
    }
    if (busy || !report?.editable || row.editable === false) return;
    if (kind === "add") {
      if (row.valueKind === "boolean") {
        void saveEdit(row, { id: row.id, value: 1, negated: false, skip: false });
      } else if (row.valueKind === "icon") {
        selectPermissionIcon(row, anchor);
      } else {
        startDraft(row);
      }
      return;
    }
    if (kind === "remove") {
      void saveEdit(row, { id: row.id, value: null });
      return;
    }
    // Negate/skip keep the current value and only flip the flag (native setter).
    const edit = permissionRowMenuEdit(row, kind);
    if (edit) void saveEdit(row, edit);
  }

  function selectPermissionIcon(row, anchor = null) {
    if (busy || row.editable === false || typeof api.chooseIcon !== "function") {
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
        void saveEdit(row, {
          id: row.id,
          value: id | 0,
          negated: row.negated,
          skip: row.skip,
        });
      },
    );
  }

  function startDraft(row) {
    if (busy || !row.editable) return;
    draftId = row.id;
    renderContent();
  }

  async function saveEdit(row, edit) {
    if (busy || !report) return;
    if (edit.value === null && typeof api.confirmRemove === "function") {
      const confirmed = await api.confirmRemove(row);
      if (confirmed === false) return;
    }
    const activeGroup = report.groupId;
    const activeScope = report.scope;
    setBusy(true);
    setStatus("");
    try {
      const result = await api.writePermission(activeScope, activeGroup, edit);
      if (result?.error) {
        setStatus(errorMessage(result.error, "Permission update failed"), "error");
        return;
      }
      draftId = null;
      await loadReport(false, copy.saved);
    } catch (error) {
      setStatus(errorMessage(error, "Permission update failed"), "error");
    } finally {
      setBusy(false);
    }
  }

  function valueEditor(row, assigned) {
    if (row.valueKind === "boolean" && assigned && row.editable) {
      const checked = row.value !== 0;
      const toggle = iconButton(
        row.description,
        checked ? "checkbox_checked" : "checkbox_unchecked",
        () => void saveEdit(row, {
          id: row.id,
          value: checked ? 0 : 1,
          negated: row.negated,
          skip: row.skip,
        }),
        "server-permissions-toggle",
      );
      toggle.setAttribute("role", "checkbox");
      toggle.setAttribute("aria-checked", String(checked));
      return toggle;
    }

    const input = document.createElement("input");
    input.className = "server-permissions-value-input";
    input.type = "text";
    input.inputMode = "numeric";
    input.value = String(assigned ? row.value : 1);
    input.setAttribute("aria-label", copy.value + ": " + (row.description || row.name));
    if (!row.editable) {
      input.disabled = true;
      return input;
    }
    const original = input.value;
    const isDraft = !assigned;
    input.addEventListener("focus", () => input.select());
    input.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      } else if (event.key === "Escape") {
        event.preventDefault();
        input.value = original;
        input.blur();
      }
    });
    input.addEventListener("blur", () => {
      if (busy || (!isDraft && input.value === original)) return;
      const normalized = normalizeServerPermissionInput(row, input.value, original);
      if (normalized.error) {
        input.value = original;
        setStatus(normalized.error, "error");
        return;
      }
      void saveEdit(row, {
        id: row.id,
        value: normalized.value,
        negated: row.negated,
        skip: row.skip,
      });
    });
    return input;
  }

  function flagsEditor(row, assigned) {
    if (scope !== "serverGroup" || !assigned || !row.editable) return null;
    const flags = element("div", "server-permissions-flags");
    for (const [key, label] of [
      ["negated", copy.negated],
      ["skip", copy.skip],
    ]) {
      const wrapper = element("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = row[key] === true;
      input.disabled = busy;
      input.addEventListener("change", () => void saveEdit(row, {
        id: row.id,
        value: row.value,
        negated: key === "negated" ? input.checked : row.negated,
        skip: key === "skip" ? input.checked : row.skip,
      }));
      wrapper.title = label;
      wrapper.append(input, element("span", "", label));
      flags.append(wrapper);
    }
    return flags;
  }

  function renderRow(row) {
    const assigned = row.value !== null;
    const rowElement = element("div", "server-permissions-row");
    rowElement.dataset.permissionId = row.id;
    rowElement.dataset.assigned = assigned ? "true" : "false";
    if (row.negated || row.skip) rowElement.dataset.flagged = "true";

    if (showValueTypes.checked) {
      const type = element(
        "span",
        "server-permissions-type " + row.valueKind,
        copy.types[row.valueKind] ?? "num",
      );
      rowElement.append(type);
    }

    const info = element("div", "server-permissions-info");
    const displayName = showDescriptions.checked && row.description
      ? row.description
      : row.name;
    info.append(element("span", "server-permissions-name", displayName));
    if (showDescriptions.checked && displayName !== row.name) {
      info.append(element("code", "server-permissions-id", row.id));
    }
    rowElement.append(info);

    const flags = flagsEditor(row, assigned);
    if (flags) rowElement.append(flags);

    if (assigned || draftId === row.id) {
      rowElement.append(valueEditor(row, assigned));
    }

    const actions = element("div", "server-permissions-row-actions");
    if (!assigned && row.editable && draftId === row.id && row.valueKind !== "boolean") {
      actions.append(
        textButton(copy.cancel, () => {
          draftId = null;
          renderContent();
        }, "quiet"),
      );
    } else if (!assigned && row.editable) {
      const icon = row.valueKind === "icon" ? "server_icons" : "add";
      actions.append(iconButton(copy.add, icon, () => {
        if (row.valueKind === "boolean") {
          void saveEdit(row, {
            id: row.id,
            value: 1,
            negated: false,
            skip: false,
          });
        } else if (row.valueKind === "icon") {
          selectPermissionIcon(row, rowElement);
        } else {
          startDraft(row);
        }
      }, "server-permissions-add"));
    } else if (assigned && row.editable) {
      actions.append(iconButton(copy.remove, "delete", () => {
        void saveEdit(row, { id: row.id, value: null });
      }, "destructive server-permissions-remove"));
    }
    if (actions.childElementCount) rowElement.append(actions);

    const openMenu = event => {
      event.preventDefault();
      event.stopPropagation();
      rowMenu(row, event);
    };
    rowElement.addEventListener("contextmenu", openMenu);
    rowElement.addEventListener("keydown", event => {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) openMenu(event);
    });
    rowElement.tabIndex = 0;
    return rowElement;
  }

  function renderContent() {
    content.replaceChildren();
    if (!report) return;
    const visible = filterServerPermissionRows(report.rows, {
      query: search.value,
      assignedOnly: assignedOnly.checked,
    });
    if (!visible.length) {
      content.append(element("p", "server-permissions-empty", copy.noMatches));
      return;
    }
    const groupsForView = groupServerPermissionRows(visible, report.categories);
    for (const rootGroup of groupsForView) {
      const rootDetails = categoryDetails(
        serverPermissionCategoryLabel("root", rootGroup.root, language),
        "root",
        "root:" + rootGroup.key,
      );
      rootDetails.dataset.categoryKey = "root:" + rootGroup.key;
      for (const row of rootGroup.direct) rootDetails.append(renderRow(row));
      for (const section of rootGroup.sections) {
        const sectionDetails = categoryDetails(
          serverPermissionCategoryLabel("section", section.section, language),
          "section",
          section.key,
        );
        sectionDetails.dataset.categoryKey = section.key;
        for (const row of section.rows) sectionDetails.append(renderRow(row));
        rootDetails.append(sectionDetails);
      }
      content.append(rootDetails);
    }
  }

  async function loadGroups() {
    const generation = ++requestGeneration;
    groupId = null;
    report = null;
    groups = [];
    renderScope();
    renderGroupOptions();
    content.replaceChildren();
    setStatus(copy.loadingGroups);
    try {
      const result = unwrapGroups(await api.readGroups(scope));
      if (generation !== requestGeneration) return;
      if (result.error) {
        setStatus(errorMessage(result.error, copy.noGroups), "error");
        return;
      }
      groups = result.groups;
      if (!groups.length) {
        setStatus(copy.noGroups, "error");
        return;
      }
      groupId = groups[0].id;
      renderGroupOptions();
      await loadReport(false);
    } catch (error) {
      if (generation === requestGeneration) {
        setStatus(errorMessage(error, copy.noGroups), "error");
      }
    }
  }

  async function loadReport(force = false, message = "") {
    if (!groupId) return;
    const generation = ++requestGeneration;
    const requestedScope = scope;
    const requestedGroup = groupId;
    report = null;
    draftId = null;
    content.replaceChildren();
    setStatus(copy.loadingPermissions);
    try {
      const result = unwrapReport(await api.readPermissions(
        requestedScope,
        requestedGroup,
        force,
      ));
      if (
        generation !== requestGeneration ||
        requestedScope !== scope ||
        requestedGroup !== groupId
      ) return;
      if (result.error || !result.report) {
        setStatus(errorMessage(result.error, copy.denied), "error");
        return;
      }
      report = result.report;
      draftId = null;
      renderContent();
      if (!report.canList) setStatus(copy.denied, "error");
      else if (!report.editable) setStatus(copy.readonly);
      else setStatus(message);
    } catch (error) {
      if (generation === requestGeneration) {
        setStatus(errorMessage(error, copy.denied), "error");
      }
    }
  }

  async function chooseScope(nextScope) {
    if (nextScope !== "serverGroup" && nextScope !== "channelGroup") return;
    if (scope === nextScope) return;
    scope = nextScope;
    collapsedCategories.clear();
    await loadGroups();
  }

  groupSelect.addEventListener("change", () => {
    if (!groupSelect.value) return;
    groupId = groupSelect.value;
    void loadReport(false);
  });
  search.addEventListener("input", () => {
    renderContent();
  });
  for (const input of [assignedOnly, showDescriptions, showValueTypes]) {
    input.addEventListener("change", () => renderContent());
  }
  tabs.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = scope === "serverGroup" ? "channelGroup" : "serverGroup";
    void chooseScope(next).then(() => {
      (next === "serverGroup" ? serverGroupsTab : channelGroupsTab).focus();
    });
  });
  for (const tab of [serverGroupsTab, channelGroupsTab]) {
    tab.addEventListener("keydown", event => {
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        void chooseScope(event.key === "Home" ? "serverGroup" : "channelGroup");
      }
    });
  }

  renderScope();
  void loadGroups();

  return {
    root,
    load: () => loadGroups(),
    reload: () => loadReport(true),
    destroy() {
      requestGeneration += 1;
      closeFallbackMenu();
      root.remove();
    },
    setScope: chooseScope,
    getState() {
      return {
        scope,
        groupId,
        groups,
        report,
        busy,
      };
    },
  };
}
