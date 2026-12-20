import {
  PERMISSION_ROW_ACTIVATION,
  permissionCopyLanguage,
  permissionRowActivation,
  permissionRowMenu,
  permissionRowMenuEdit,
  permissionRowValueKind,
} from "./permission-group-model.js";
import {
  filterServerPermissionRows,
  groupServerPermissionRows,
  normalizeServerPermissionInput,
  readPermissionViewPreferences,
  summarizeServerPermissionRows,
  writePermissionViewPreferences,
} from "./server-permissions-workspace.js";

const COPY = {
  en: {
    back: "Back",
    search: "Search",
    options: "Permission options",
    assignedOnly: "Show only granted",
    descriptions: "Show descriptions",
    valueTypes: "Show value types",
    collapseAll: "Collapse all",
    expandAll: "Expand all",
    refresh: "Refresh",
    loadClientList: "Load Client List",
    filtered: "Filtered: {count}",
    hidden: "Hidden: {count}",
    negateTooltip: "Cap permission to this value on server groups",
    skipTooltip: "Ignores channel and channel group permissions",
    loading: "Loading permissions…",
    empty: "No entries were found to match your filter",
    saved: "Permission updated",
    add: "Add",
    cancel: "Cancel",
    remove: "Remove",
    addPermission: "Add Permission",
    removePermission: "Remove Permission",
    addNegateFlag: "Add Negate Flag",
    removeNegateFlag: "Remove Negate Flag",
    addSkipFlag: "Add Skip Flag",
    removeSkipFlag: "Remove Skip Flag",
    copyName: "Copy Permission Name",
    copyFailed: "Could not copy the permission name",
    value: "Value",
    custom: "Custom Permissions",
    failure: "Permission update failed",
    unconfirmed: "Permission update could not be confirmed",
    negate: "Negate",
    skip: "Skip",
    listDenied:
      "You do not have permission to list these permission entries.",
    readOnly:
      "You can view these permissions, but the server does not allow you to edit them.",
    loadFailed: "Unable to load permissions",
    incompatible: "Please update your server, editing permissions is disabled for this server version",
    types: {
      boolean: "bool",
      integer: "num",
      power: "pow",
      icon: "icon",
      none: "none",
    },
  },
  zh: {
    back: "返回",
    search: "搜索",
    options: "权限选项",
    assignedOnly: "仅显示已授予的权限",
    descriptions: "显示描述",
    valueTypes: "显示值类型",
    collapseAll: "全部折叠",
    expandAll: "全部展开",
    refresh: "刷新",
    loadClientList: "Load Client List",
    filtered: "筛选：{count}",
    hidden: "隐藏：{count}",
    negateTooltip: "将服务器组的权限上限设为此值",
    skipTooltip: "忽略频道和频道组权限",
    loading: "正在读取权限…",
    empty: "未找到符合您筛选条件的条目",
    saved: "权限已更新",
    add: "添加",
    cancel: "取消",
    remove: "移除",
    addPermission: "添加权限",
    removePermission: "移除权限",
    addNegateFlag: "添加否定标志",
    removeNegateFlag: "移除否定标志",
    addSkipFlag: "添加跳过标志",
    removeSkipFlag: "移除跳过标志",
    copyName: "复制权限名称",
    copyFailed: "无法复制权限名称",
    value: "值",
    custom: "自定义权限",
    failure: "权限更新失败",
    unconfirmed: "无法确认权限是否已更新",
    negate: "否定",
    skip: "跳过",
    listDenied: "您没有权限列出这些权限条目。",
    readOnly: "您可以查看这些权限，但服务器不允许您编辑它们。",
    loadFailed: "无法加载权限",
    incompatible: "请更新您的服务器，该服务器版本已禁用权限编辑",
    types: {
      boolean: "bool",
      integer: "num",
      power: "pow",
      icon: "icon",
      none: "none",
    },
  },
};

export function clientPermissionCopy(language) {
  return COPY[permissionCopyLanguage(language)] ?? COPY.en;
}

const CATEGORY_LABELS = {
  Global: "全局",
  "Virtual Server": "虚拟服务器",
  Channel: "频道",
  Group: "组",
  Client: "客户端",
  "File Transfer": "文件传输",
  Information: "信息",
  "Virtual Server Management": "虚拟服务器管理",
  Administration: "管理",
  Settings: "设置",
  Create: "创建",
  Modify: "修改",
  Delete: "删除",
  Access: "访问",
  Basic: "基本",
};

const EMPTY_LABELS = Object.freeze({
  en: {},
  zh: {},
  groups: [],
});

let permissionLabels;

function node(tag, className = "", text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function icon(name, className = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  if (className) svg.className.baseVal = className;
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "/ts-icons.svg#" + name);
  svg.append(use);
  return svg;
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

function loadPermissionLabels() {
  permissionLabels ??= fetch("/permission-labels.json").then(response => {
    if (!response.ok) throw new Error("Permission labels are unavailable");
    return response.json();
  }).catch(() => EMPTY_LABELS);
  return permissionLabels;
}

function categoryLabel(language, value) {
  if (!value) return "";
  return language === "zh" ? CATEGORY_LABELS[value] ?? value : value;
}

function categoryMetadata(labels) {
  const byPermission = new Map();
  const categories = [];
  let order = 0;
  for (const [rootIndex, root] of (labels.groups ?? []).entries()) {
    for (const [sectionIndex, section] of (root.sections ?? []).entries()) {
      const category = {
        key: rootIndex + ":" + sectionIndex,
        order: order++,
        root: root.label,
        section: section.label || null,
      };
      categories.push(category);
      for (const permissionId of section.permissions ?? []) {
        if (!byPermission.has(permissionId)) byPermission.set(permissionId, category);
      }
    }
  }
  return { byPermission, categories };
}

function decorateReport(report, labels, language) {
  const metadata = categoryMetadata(labels);
  return {
    ...report,
    categories: metadata.categories,
    rows: (report.rows ?? []).map(row => ({
      ...row,
      description: labels[language]?.[row.id] ?? labels.en?.[row.id] ?? row.description ?? "",
      category: row.category ?? metadata.byPermission.get(row.id) ?? {
        key: "uncategorized:unknown",
        order: Number.MAX_SAFE_INTEGER,
        root: "Other",
        section: null,
      },
    })),
  };
}

export function permissionErrorMessage(error, fallback) {
  if (typeof error === "string" && error) return error;
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object" && typeof error.message === "string" && error.message) {
    return error.message;
  }
  return fallback;
}

function errorMessage(error, fallback) {
  return permissionErrorMessage(error, fallback);
}

export { permissionRowMenuEdit };

export function permissionRowSnapshot(row) {
  if (!row || typeof row !== "object") return null;
  return {
    id: row.id,
    value: row.value,
    negated: Boolean(row.negated),
    skip: Boolean(row.skip),
  };
}

function restorePermissionRow(row, snapshot) {
  if (!row || !snapshot || row.id !== snapshot.id) return false;
  row.value = snapshot.value;
  row.negated = snapshot.negated;
  row.skip = snapshot.skip;
  return true;
}

/**
 * Edits that are not drafts do not mutate their row before TS3 acknowledges the
 * write. A draft is the only operation that needs the captured row restored.
 */
export function rollbackPermissionEdit(row, edit, draftSnapshot = null) {
  if (!row || !edit || draftSnapshot?.id !== row.id) return false;
  return restorePermissionRow(row, draftSnapshot);
}

export function permissionRowNeedsCollectionRefresh(
  row,
  { assignedOnly = false } = {},
) {
  if (!assignedOnly || !row) return false;
  return row.value === null || row.value === undefined;
}

export function createClientPermissions({
  client,
  scope,
  channelId,
  language,
  targetTitle,
  targetIcon,
  onBack,
  read,
  write,
  openRowMenu,
  openOptionsMenu,
  chooseIcon,
  showIcon,
  notify,
}) {
  const copy = clientPermissionCopy(language);
  const panel = node(
    "div",
    "tsv-view ts-permission-details",
  );
  panel.dataset.scope = scope;
  const lifecycle = new AbortController();
  const removalObserver = new MutationObserver(() => {
    if (panel.isConnected) return;
    lifecycle.abort();
    removalObserver.disconnect();
  });
  removalObserver.observe(document.body, { childList: true, subtree: true });

  const stickyBar = node(
    "div",
    "ts-sticky-bar ts-bar-background tsv-header-safe-area ts-scrolled-to-top",
  );
  const navigationBar = node(
    "div",
    "tsv-navigation-bar tsv-bar tsv-no-padding tsv-readability",
  );
  navigationBar.setAttribute("role", "navigation");
  navigationBar.setAttribute(
    "aria-label",
    clientPermissionCopy(language).back ?? "Back",
  );
  const backButton = node(
    "div",
    "tsv-bar-item tsv-action",
  );
  backButton.dataset.permissionControl = "back";
  backButton.setAttribute("role", "button");
  backButton.tabIndex = 0;
  backButton.title = clientPermissionCopy(language).back ?? "Back";
  backButton.setAttribute("aria-label", backButton.title);
  backButton.append(icon("navigation_back"));
  const goBack = () => {
    if (typeof onBack === "function") onBack();
  };
  backButton.addEventListener("click", goBack);
  backButton.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    goBack();
  });
  backButton.hidden = typeof onBack !== "function";

  const navigationTitle = node("div", "tsv-bar-item tsv-no-padding");
  const targetCell = node(
    "li",
    "tsv-item workspace-permission-target server-permissions-navigation-title",
  );
  const targetIconElement = icon(targetIcon || (scope === "client" ? "contacts" : "channel"));
  const targetName = node("span", "server-permissions-target-name", targetTitle || client.nickname);
  targetCell.append(targetIconElement, targetName);
  navigationTitle.append(targetCell);

  const navigationLoading = node(
    "div",
    "tsv-bar-item",
  );
  navigationLoading.dataset.permissionControl = "loading";
  navigationLoading.append(icon("loading", "tsv-icon-loading-instant"));
  navigationLoading.hidden = true;

  const navigationFlexGrow = node("div", "tsv-flex-grow");
  const searchItem = node(
    "div",
    "tsv-bar-item tsv-no-padding",
  );
  searchItem.dataset.permissionControl = "search";
  const searchInputBox = node("div", "ts-text-input-box");
  const searchInputBoxInner = node(
    "div",
    "ts-text-input-box-inner hideDisclosure hideDelete hideReveal",
  );
  const searchInputWrapper = node("div", "ts-input-wrapper");
  searchInputWrapper.setAttribute("side", "l");
  const searchAddon = node("div", "ts-input-addon addon-left");
  searchAddon.append(icon("search", "tsv-icon-base-subtitle"));
  const search = document.createElement("input");
  search.className = "ts-input has-addon-left";
  search.type = "text";
  search.spellcheck = false;
  search.placeholder = copy.search;
  search.setAttribute("aria-label", copy.search);
  searchInputWrapper.append(searchAddon, search);
  const searchAccept = node("div", "ts-text-input-box-accept tsv-action");
  searchAccept.append(icon("navigation_forward"));
  const searchReveal = node("div", "ts-text-input-box-reveal tsv-action");
  searchReveal.append(icon("hidden"));
  const searchDelete = node("div", "ts-text-input-box-delete tsv-action");
  searchDelete.append(icon("delete"));
  searchInputBoxInner.append(
    searchInputWrapper,
    searchAccept,
    searchReveal,
    searchDelete,
  );
  searchInputBox.append(searchInputBoxInner);
  searchItem.append(searchInputBox);

  const optionsButton = node(
    "div",
    "tsv-bar-item tsv-action-subtle",
  );
  optionsButton.dataset.permissionControl = "options";
  optionsButton.setAttribute("role", "button");
  optionsButton.tabIndex = 0;
  optionsButton.setAttribute("aria-label", copy.options);
  optionsButton.title = copy.options;
  optionsButton.append(icon("item_menu"));

  const preferences = readPermissionViewPreferences();
  const assignedOnly = document.createElement("input");
  assignedOnly.type = "checkbox";
  assignedOnly.checked = preferences.assignedOnly;
  const showDescriptions = document.createElement("input");
  showDescriptions.type = "checkbox";
  showDescriptions.checked = preferences.descriptions;
  const showValueTypes = document.createElement("input");
  showValueTypes.type = "checkbox";
  showValueTypes.checked = preferences.valueTypes;

  function checkOption(input, labelText, kind) {
    return {
      kind,
      label: labelText,
      icon: input.checked ? "checkbox_checked" : "checkbox_unchecked",
      checked: input.checked,
      role: "menuitemcheckbox",
      stay: true,
      action: () => {
        input.checked = !input.checked;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        showOptionsMenu();
      },
    };
  }

  function actionOption(kind, labelText, iconName, action) {
    return {
      kind,
      label: labelText,
      icon: iconName,
      role: "menuitem",
      action,
    };
  }

  function showOptionsMenu() {
    if (!report || typeof openOptionsMenu !== "function") return;
    const rect = optionsButton.getBoundingClientRect();
    openOptionsMenu(
      optionsButton,
      { x: rect.right, y: rect.bottom },
      [
        checkOption(assignedOnly, copy.assignedOnly, "assignedOnly"),
        checkOption(showDescriptions, copy.descriptions, "descriptions"),
        checkOption(showValueTypes, copy.valueTypes, "valueTypes"),
        actionOption(
          "collapseAll",
          copy.collapseAll,
          "item_collapse",
          () => setAllCategoriesOpen(false),
        ),
        actionOption(
          "expandAll",
          copy.expandAll,
          "item_expand",
          () => setAllCategoriesOpen(true),
        ),
        actionOption("refresh", copy.refresh, "refresh", () => void load()),
        actionOption("loadClientList", copy.loadClientList, "refresh", () => {}),
      ],
    );
  }
  optionsButton.addEventListener("click", () => showOptionsMenu());
  optionsButton.addEventListener("contextmenu", event => {
    event.preventDefault();
    event.stopPropagation();
    showOptionsMenu();
  });
  optionsButton.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    showOptionsMenu();
  });
  optionsButton.classList.toggle("active", assignedOnly.checked);

  const status = node("p", "server-permissions-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const content = node(
    "div",
    "tsv-view tsv-body tsv-clearance tsv-scroll-area server-permissions-content",
  );
  const contentInner = node("div", "tsv-readability ts-widget-container");
  content.append(contentInner);
  navigationBar.append(
    backButton,
    navigationTitle,
    navigationFlexGrow,
  );
  stickyBar.append(navigationBar);
  panel.append(stickyBar, status, content);

  const collapsedCategories = new Set();
  const rowWriteGenerations = new Map();
  const lastCommittedEdits = new Map();
  let report = null;
  let labels = EMPTY_LABELS;
  let loading = false;
  let draftId = null;
  let draftSnapshot = null;
  let suppressDraftBlurId = null;
  let requestGeneration = 0;
  let resetExpansionOnRender = false;
  const categoryControls = new Set();
  const categoryResizeObserver = new ResizeObserver(entries => {
    const width = entries[0]?.contentRect?.width ?? panel.clientWidth;
    panel.classList.toggle("tsv-view-size-category-h-compressed", width < 440);
    panel.classList.toggle(
      "tsv-view-size-category-h-minimal",
      width >= 440 && width < 800,
    );
    panel.classList.toggle(
      "tsv-view-size-category-h-small",
      width >= 800 && width < 1000,
    );
    panel.classList.toggle("tsv-view-size-category-h-regular", width >= 1000);
  });
  categoryResizeObserver.observe(panel);
  lifecycle.signal.addEventListener(
    "abort",
    () => categoryResizeObserver.disconnect(),
    { once: true },
  );

  function setStatus(text, kind = "") {
    status.textContent = text;
    if (kind) status.dataset.kind = kind;
    else delete status.dataset.kind;
  }

  function syncFilterState() {
    const disabled = !report;
    optionsButton.classList.toggle("disabled", disabled);
    optionsButton.setAttribute("aria-disabled", String(disabled));
    optionsButton.tabIndex = disabled ? -1 : 0;
    optionsButton.querySelector("use")?.setAttribute(
      "href",
      "/ts-icons.svg#" + (loading ? "loading" : "item_menu"),
    );
  }

  function setPermissionNavigationVisible(visible) {
    if (visible) {
      if (!searchItem.isConnected) navigationBar.append(searchItem);
      if (!optionsButton.isConnected) navigationBar.append(optionsButton);
      return;
    }
    searchItem.remove();
    optionsButton.remove();
  }

  function setLoading(value) {
    loading = value;
    panel.classList.toggle("is-loading", value);
    if (value) navigationFlexGrow.before(navigationLoading);
    else navigationLoading.remove();
    syncFilterState();
  }

  function showOperationError(error, fallback) {
    const message = permissionErrorMessage(error, fallback);
    if (typeof notify === "function") {
      try {
        notify(message, "client-permissions", { level: "error" });
        setStatus("");
        return;
      } catch {
        // Match the native notification-center path, with inline feedback only
        // when the application notification sink itself is unavailable.
      }
    }
    setStatus(message, "error");
  }

  function setAllCategoriesOpen(open) {
    for (const category of categoryControls) {
      category.setOpen?.(open);
    }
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
    const wrapper = node(
      "div",
      "ts-widget-wrapper",
    );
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
      if (wrapper.isConnected) discardDraftIfDestroyed();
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
    const header = node(
      "div",
      "ts-permissions-group-header",
    );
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
      if (inspector.isConnected) discardDraftIfDestroyed();
    };
    inspector.setOpen = setOpen;
    categoryControls.add(inspector);
    bindCategoryToggle(header, key, () => inspector.open, setOpen);
    setOpen(openInitially);
    return inspector;
  }

  function rowMenu(row, event) {
    if (!report) return;
    const anchor = event.currentTarget;
    const point = event.type === "contextmenu" && (event.clientX || event.clientY)
      ? { x: event.clientX, y: event.clientY }
      : null;
    const editable =
      report.canListPermissions === true && report.editable === true;
    const actions = permissionRowMenu(row, { scope, copy, editable })
      .map(action => ({
        ...action,
        action: () => void performRowAction(row, action.kind, anchor, point),
      }));
    openRowMenu(event, actions);
  }

  function startDraft(row) {
    if (!rowIsEditable(row)) return;
    lastCommittedEdits.delete(row.id);
    if (draftId && draftId !== row.id) {
      const previous = report?.rows.find(candidate => candidate.id === draftId);
      if (previous) cancelDraft(previous, { render: false });
    }
    if (draftId === row.id) return;
    draftSnapshot = permissionRowSnapshot(row);
    row.value = 1;
    row.negated = false;
    row.skip = false;
    draftId = row.id;
    renderRows({ resetExpansion: false });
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

  function clearDraftState({ restore = true } = {}) {
    const restored = restore
      ? rollbackPermissionEdit(
          report?.rows.find(candidate => candidate.id === draftId),
          { id: draftId },
          draftSnapshot,
        )
      : false;
    draftId = null;
    draftSnapshot = null;
    return restored;
  }

  function discardDraftIfDestroyed() {
    if (!draftId) return false;
    const rendered = content.querySelector(
      '[data-permission-id="' + CSS.escape(draftId) + '"]',
    );
    if (rendered) return false;
    clearDraftState();
    return true;
  }

  function cancelDraft(row, { render = true } = {}) {
    if (draftId !== row?.id) return;
    clearDraftState();
    if (!render || !panel.isConnected) return;
    refreshRenderedRow(row);
  }

  function selectPermissionIcon(row, anchor, point, current = row.value) {
    if (!rowIsEditable(row) || typeof chooseIcon !== "function") return;
    const trigger = anchor instanceof Element && anchor.isConnected
      ? anchor
      : content.querySelector(
          '[data-permission-id="' + CSS.escape(row.id) + '"]',
        ) ?? content;
    chooseIcon(
      trigger,
      current === null || current === undefined ? null : current >>> 0,
      id => {
        void save({
          id: row.id,
          value: id | 0,
          negated: row.negated,
          skip: row.skip,
        });
      },
      point,
      () => {
        if (draftId === row.id) cancelDraft(row);
      },
    );
  }

  function addPermission(row, anchor, point) {
    if (!rowIsEditable(row)) return;
    const activation = permissionRowActivation(row);
    if (activation === PERMISSION_ROW_ACTIVATION.add) {
      void save({ id: row.id, value: 1 });
    } else if (activation === PERMISSION_ROW_ACTIVATION.selectIcon) {
      if (typeof chooseIcon !== "function") return;
      const current = row.value ?? null;
      selectPermissionIcon(row, anchor, point, current);
    } else if (activation === PERMISSION_ROW_ACTIVATION.edit) {
      startDraft(row);
    }
  }

  function removePermission(row) {
    if (!rowIsEditable(row)) return;
    if (draftId === row.id) {
      cancelDraft(row);
      return;
    }
    void save({ id: row.id, value: null });
  }

  async function performRowAction(row, kind, anchor, point) {
    if (kind === "copy") {
      try {
        await navigator.clipboard.writeText(row.id);
      } catch {}
      return;
    }
    if (!rowIsEditable(row)) return;
    if (kind === "add") addPermission(row, anchor, point);
    else if (kind === "remove") removePermission(row);
    else {
      const edit = permissionRowMenuEdit(row, kind);
      if (edit) void save(edit);
    }
  }

  function captureViewState() {
    const active = document.activeElement;
    const row = active instanceof Element
      ? active.closest("[data-permission-id]")
      : null;
    return {
      scrollTop: content.scrollTop,
      permissionId: row?.getAttribute("data-permission-id") ?? null,
      focus: active instanceof HTMLInputElement
        ? "input"
        : active?.getAttribute?.("data-permission-action")
          ? "action"
          : null,
    };
  }

  function restoreViewState(view) {
    content.scrollTop = view.scrollTop;
    if (!view.permissionId) return;
    const active = document.activeElement;
    const focusHasMoved =
      active instanceof HTMLElement &&
      active !== document.body &&
      active !== document.documentElement &&
      active.isConnected;
    if (focusHasMoved) return;
    const row = content.querySelector(
      '[data-permission-id="' + CSS.escape(view.permissionId) + '"]',
    );
    if (!row) return;
    const target = view.focus === "input"
      ? row.querySelector(".server-permissions-value-input")
      : row.querySelector("[data-permission-action]");
    target?.focus({ preventScroll: true });
  }

  function rowIsEditable(row) {
    return report?.canListPermissions === true &&
      report?.editable === true &&
      row !== null &&
      row !== undefined;
  }

  function replaceRenderedRow(row) {
    const current = content.querySelector(
      '[data-permission-id="' + CSS.escape(row.id) + '"]',
    );
    if (!current) return false;
    current.replaceWith(renderRow(row));
    return true;
  }

  function refreshRenderedRow(row, view = null) {
    const currentView = {
      ...(view ?? captureViewState()),
      scrollTop: content.scrollTop,
    };
    if (
      permissionRowNeedsCollectionRefresh(row, {
        assignedOnly: assignedOnly.checked,
      })
      || !replaceRenderedRow(row)
    ) {
      renderRows({ resetExpansion: false });
    }
    restoreViewState(currentView);
  }

  function applyLocalEdit(row, edit) {
    if (edit.value === null) {
      row.value = null;
      delete row.negated;
      delete row.skip;
      return;
    }
    row.value = edit.value;
    row.negated = Boolean(edit.negated);
    row.skip = Boolean(edit.skip);
  }

  function permissionEditFingerprint(edit) {
    return [
      edit.id,
      edit.value,
      edit.negated === true ? 1 : 0,
      edit.skip === true ? 1 : 0,
    ].join("\u0000");
  }

  async function save(edit) {
    if (!report || !rowIsEditable(report.rows.find(candidate => candidate.id === edit.id))) {
      return false;
    }
    const fingerprint = permissionEditFingerprint(edit);
    if (lastCommittedEdits.get(edit.id) === fingerprint) return false;
    const row = report.rows.find(candidate => candidate.id === edit.id);
    if (!row) return false;
    const activeReport = report;
    const writeGeneration = (rowWriteGenerations.get(edit.id) ?? 0) + 1;
    rowWriteGenerations.set(edit.id, writeGeneration);
    const view = captureViewState();
    setStatus("");
    try {
      const result = await write(client, scope, edit, activeReport.channelId);
      if (!panel.isConnected || writeGeneration !== rowWriteGenerations.get(edit.id)) {
        return false;
      }
      if (result?.error) {
        const reported = result.report?.rows?.find(candidate => candidate.id === edit.id);
        const reportMatches = result.report === undefined ||
          (scope === "channelClient"
            ? result.report.channelId === activeReport.channelId
            : true);
        if (draftId === edit.id) {
          if (reported && reportMatches) {
            applyLocalEdit(row, {
              id: reported.id,
              value: reported.value,
              negated: reported.negated,
              skip: reported.skip,
            });
            lastCommittedEdits.delete(edit.id);
          } else {
            rollbackPermissionEdit(row, edit, draftSnapshot);
          }
          clearDraftState({ restore: false });
        }
        showOperationError(
          result.error,
          result.failure === "outcomeUnknown" && !reported
            ? copy.unconfirmed
            : copy.failure,
        );
        refreshRenderedRow(row, view);
        return false;
      }
      if (draftId === edit.id) clearDraftState({ restore: false });
      applyLocalEdit(row, edit);
      lastCommittedEdits.set(edit.id, fingerprint);
      refreshRenderedRow(row, view);
      return true;
    } catch (error) {
      if (panel.isConnected && writeGeneration === rowWriteGenerations.get(edit.id)) {
        if (draftId === edit.id) {
          rollbackPermissionEdit(row, edit, draftSnapshot);
          clearDraftState({ restore: false });
        }
        showOperationError(error, copy.failure);
        refreshRenderedRow(row, view);
      }
      return false;
    }
  }

  function valueEditor(row, assigned) {
    const editable =
      report?.canListPermissions === true && report?.editable === true;
    const valueKind = permissionRowValueKind(row);
    const value = node(
      "div",
      "ts-permission-value tsv-flex-center" + (valueKind === "integer" ? " integer" : ""),
    );
    if (valueKind === "boolean" && assigned) {
      const checked = row.value !== 0;
      const toggle = iconButton(
        row.name,
        checked ? "checkbox_checked" : "checkbox_unchecked",
        () => void save({
          id: row.id,
          value: checked ? 0 : 1,
          negated: row.negated,
          skip: row.skip,
        }),
        "tsv-action",
      );
      toggle.setAttribute("role", "checkbox");
      toggle.setAttribute("aria-checked", String(checked));
      toggle.disabled = !editable;
      value.append(toggle);
      return value;
    }
    if (valueKind === "icon") {
      const select = iconButton(copy.types.icon, "server_icons", () => {
        selectPermissionIcon(row, select);
      }, "tsv-action tsv-icon-loading-instant");
      select.disabled = !editable;
      if (assigned) void showIcon(select, row.value >>> 0);
      value.append(select);
      return value;
    }
    const input = document.createElement("input");
    input.className = "server-permissions-value-input";
    input.type = "text";
    input.inputMode = "numeric";
    input.value = String(assigned ? row.value : 1);
    input.setAttribute("aria-label", copy.value + " " + row.name);
    input.readOnly = !editable;
    input.setAttribute("aria-readonly", String(!editable));
    const original = input.value;
    const draft = draftId === row.id;
    let cancelled = false;
    let submitted = false;
    input.addEventListener("focus", () => input.select());
    input.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancelled = true;
        input.value = original;
        input.blur();
      }
    });
    input.addEventListener("blur", () => {
      if (submitted || !input.isConnected) return;
      if (draft && suppressDraftBlurId === row.id) {
        suppressDraftBlurId = null;
        return;
      }
      if (cancelled) {
        cancelled = false;
        if (draft) cancelDraft(row);
        return;
      }
      if (!draft && input.value === original) return;
      const normalized = normalizeServerPermissionInput(row, input.value, original);
      submitted = true;
      void save({
        id: row.id,
        value: normalized.value,
        negated: row.negated,
        skip: row.skip,
      });
    });
    value.append(input);
    return value;
  }

  const tooltip = node("div", "server-permissions-tooltip");
  tooltip.id = "client-permissions-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  panel.append(tooltip);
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
    if (!panel.isConnected || !anchor.isConnected) return;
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
    const show = () => {
      window.clearTimeout(tooltipTimer);
      tooltipTimer = window.setTimeout(() => showTooltip(anchor, text), 350);
    };
    anchor.addEventListener("pointerenter", show, { signal: lifecycle.signal });
    anchor.addEventListener("focus", show, { signal: lifecycle.signal });
    anchor.addEventListener("pointerleave", hideTooltip, { signal: lifecycle.signal });
    anchor.addEventListener("blur", hideTooltip, { signal: lifecycle.signal });
    anchor.addEventListener("pointerdown", hideTooltip, { signal: lifecycle.signal });
  }

  function assignedFlags(row, assigned) {
    if (!assigned) return null;
    const flags = node(
      "div",
      "tsv-flex-center ts-permission-flags server-permissions-flags",
    );
    for (const [key, label, tooltipText, iconName, className] of [
      ["negated", copy.negate, copy.negateTooltip, "permission_negate", "negated"],
      ["skip", copy.skip, copy.skipTooltip, "permission_skip", "skipped"],
    ]) {
      if (!row[key]) continue;
      const flag = node(
        "div",
        "ts-permission-flag tsv-text-truncate server-permissions-flag " + className,
      );
      flag.setAttribute("aria-label", tooltipText);
      flag.append(icon(iconName), node("span", "", label));
      attachTooltip(flag, tooltipText);
      flags.append(flag);
    }
    return flags;
  }

  function renderRow(row) {
    const assigned = row.value !== null && row.value !== undefined;
    const editable =
      report?.canListPermissions === true && report?.editable === true;
    const valueKind = permissionRowValueKind(row);
    const item = node(
      "div",
      "ts-permission-entry tsv-item tsv-no-padding" +
        (assigned ? " ts-permission-granted" : ""),
    );
    item.dataset.permissionId = row.id;
    item.dataset.assigned = String(assigned);
    item.dataset.flagged = String(Boolean(row.negated || row.skip));
    item.setAttribute("aria-readonly", String(!editable));
    item.append(node("div", "tsv-item-highlight"));

    if (showValueTypes.checked) {
      const nativeValueKind = copy.types[valueKind] ?? "num";
      const properties = node("div", "ts-permission-properties");
      properties.append(node(
        "span",
        "ts-permission-type server-permissions-type server-permissions-native-type " + nativeValueKind,
        nativeValueKind,
      ));
      item.append(properties);
    }

    const description = labels[language]?.[row.id] ?? labels.en?.[row.id] ?? row.description;
    const info = node(
      "div",
      "ts-permission-info tsv-flex-grow tsv-text-truncate server-permissions-info",
    );
    info.textContent = showDescriptions.checked && description ? description : row.name;
    item.append(info);

    const flags = assignedFlags(row, assigned);
    if (flags) item.append(flags);

    if (assigned || draftId === row.id) {
      item.append(valueEditor(row, assigned));
    }

    if (editable) {
      const actions = node(
        "div",
        "ts-permission-actions tsv-reveal-on-hover",
      );
      const action = iconButton(
        assigned ? copy.removePermission : copy.addPermission,
        assigned ? "delete" : valueKind === "icon" ? "server_icons" : "add",
        event => {
          event.stopPropagation();
          if (assigned) removePermission(row);
          else addPermission(row, event.currentTarget);
        },
        assigned ? "tsv-action tsv-is-destructive" : "tsv-action",
      );
      action.dataset.permissionAction = assigned ? "remove" : "add";
      actions.append(action);
      item.append(actions);
    }

    const open = event => {
      event.preventDefault();
      event.stopPropagation();
      rowMenu(row, event);
    };
    item.addEventListener("contextmenu", open);
    item.addEventListener("pointerdown", event => {
      if (event.button === 2 && draftId === row.id) {
        suppressDraftBlurId = row.id;
      }
    }, { capture: true });
    item.addEventListener("dblclick", event => {
      if (event.target.closest("button, input, label")) return;
      event.preventDefault();
      addPermission(
        row,
        event.currentTarget,
        event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : null,
      );
    });
    return item;
  }

  function contentNotice(message, kind = "") {
    const notice = node("div", "ts-permissions-info" + (kind === "error" ? " error" : ""));
    notice.classList.add("server-permissions-notice");
    if (kind === "error") notice.append(icon("warning"));
    notice.append(node("span", "", message));
    contentInner.replaceChildren(notice);
  }

  function contentLoader() {
    const loader = node("div", "ts-widget full server-permissions-loading");
    loader.append(icon("loading", "tsv-icon-xlarge"));
    loader.setAttribute("role", "status");
    loader.setAttribute("aria-label", copy.loading);
    contentInner.replaceChildren(loader);
  }

  function contentLoadFailure(error) {
    const detail = errorMessage(error, copy.loadFailed);
    if (typeof notify === "function") notify(detail);
    contentNotice(copy.loadFailed, "error");
  }

  function renderRows({ resetExpansion = false } = {}) {
    if (!report) return;
    if (report.serverVersionIncompatible) {
      setPermissionNavigationVisible(report.canListPermissions !== false);
      categoryControls.clear();
      contentNotice(copy.incompatible, "error");
      return;
    }
    if (report.canListPermissions === false) {
      setPermissionNavigationVisible(false);
      categoryControls.clear();
      contentNotice(copy.listDenied, "error");
      return;
    }
    setPermissionNavigationVisible(true);
    if (status.dataset.kind !== "error") {
      setStatus(report.editable === true ? "" : copy.readOnly);
    }
    syncFilterState();
    contentInner.replaceChildren();
    categoryControls.clear();
    const filterActive = search.value.length > 0 || assignedOnly.checked;
    const visible = filterServerPermissionRows(report.rows, {
      query: search.value,
      assignedOnly: assignedOnly.checked,
    });
    const statistics = summarizeServerPermissionRows(
      report.rows,
      visible,
      report.categories,
    );
    if (!visible.length) {
      if (filterActive) contentNotice(copy.empty);
      discardDraftIfDestroyed();
      return;
    }

    if (resetExpansion) {
      collapsedCategories.clear();
      resetExpansionOnRender = false;
    }

    for (const root of groupServerPermissionRows(visible, report.categories)) {
      const rootStatistics = statistics.find(candidate => candidate.key === root.key) ?? {
        filteredCount: 0,
        matchingCount: root.direct.length +
          root.sections.reduce((total, section) => total + section.rows.length, 0),
      };
      const totalCount = rootStatistics.totalCount ?? (
        rootStatistics.filteredCount + rootStatistics.matchingCount
      );
      const rootCategory = categoryRoot(
        categoryLabel(language, root.root) || copy.custom,
        "root:" + root.key,
        {
          forceOpen: resetExpansion,
          visibleCount: rootStatistics.matchingCount,
          hiddenCount: rootStatistics.filteredCount,
          totalCount,
          showStats: true,
        },
      );
      for (const row of root.direct) rootCategory.entries.append(renderRow(row));
      for (const section of root.sections) {
        const sectionCategory = childInspector(
          categoryLabel(language, section.section) || copy.custom,
          section.key,
          rootCategory.indentation,
          resetExpansion,
        );
        for (const row of section.rows) sectionCategory.entries.append(renderRow(row));
        rootCategory.entries.append(sectionCategory);
      }
      contentInner.append(rootCategory);
    }
    discardDraftIfDestroyed();
  }

  async function load() {
    const generation = ++requestGeneration;
    let result;
    let localized;
    setStatus("");
    setLoading(true);
    contentLoader();
    try {
      [result, localized] = await Promise.all([
        read(client, scope, channelId),
        loadPermissionLabels(),
      ]);
    } catch (error) {
      if (generation === requestGeneration && panel.isConnected) {
        contentLoadFailure(error);
      }
      return false;
    } finally {
      if (generation === requestGeneration && panel.isConnected) setLoading(false);
    }
    if (generation !== requestGeneration || !panel.isConnected) return false;
    if (result?.error || !result?.report) {
      contentLoadFailure(result?.error || copy.loadFailed);
      return false;
    }
    labels = localized ?? EMPTY_LABELS;
    report = decorateReport(result.report, labels, language);
    lastCommittedEdits.clear();
    clearDraftState({ restore: false });
    setStatus("");
    syncFilterState();
    renderRows({ resetExpansion: resetExpansionOnRender });
    return true;
  }

  search.addEventListener("input", () => {
    renderRows({ resetExpansion: false });
  });
  search.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    search.value = "";
    renderRows({ resetExpansion: false });
  });
  for (const input of [assignedOnly, showDescriptions, showValueTypes]) {
    input.addEventListener("change", () => {
      writePermissionViewPreferences({
        assignedOnly: assignedOnly.checked,
        descriptions: showDescriptions.checked,
        valueTypes: showValueTypes.checked,
      });
      optionsButton.classList.toggle("active", assignedOnly.checked);
      const resetExpansion = input === assignedOnly;
      resetExpansionOnRender = resetExpansion;
      renderRows({ resetExpansion });
    });
  }
  content.addEventListener("scroll", () => {
    stickyBar.classList.toggle("ts-scrolled-to-top", content.scrollTop <= 6);
  }, { passive: true });
  content.scrollTop = 0;
  stickyBar.classList.add("ts-scrolled-to-top");

  return { panel, load };
}
