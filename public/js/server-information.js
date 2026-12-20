import { renderServerWelcome } from "./server-welcome.js";
import { createServerFacts } from "./server-facts.js";
import { createServerHostBanner } from "./server-host-banner-view.js";
import { createServerSettingsForm } from "./server-settings.js";
import { createPageSizePicker } from "./server-page-size-picker.js";

const copy = {
  en: {
    back: "Back", edit: "Edit Server Settings", editor: "Welcome Message", editWelcome: "Edit Welcome Message", empty: "No Welcome Message",
    info: "Info", events: "Recent Server Events", eventsTitle: "Server Events", noEvents: "No events",
    noEventsSubtitle: "Nothing happened so far.",
    searchEvents: "Search", eventSettings: "Event settings", alwaysExtended: "Always Extended",
    showQueries: "Show Query Clients", autoScroll: "Automatically scroll", visibleEvents: "Visible Events",
    pagination: "Showing entries {start} to {end} of {total}", page: "Page", pageSize: "Entries per page",
    firstPage: "First page", previousPage: "Previous page", nextPage: "Next page", lastPage: "Last page",
    filterClientConnected: "Client connected", filterClientDisconnected: "Client disconnected",
    filterClientKicked: "Client kicked", filterClientBanned: "Client banned", filterClientMoved: "Client moved",
    filterClientRenamed: "Client renamed", filterChannelCreated: "Channel created", filterChannelDeleted: "Channel deleted",
    filterChannelEdited: "Channel edited", filterChannelMoved: "Channel moved",
    filterServerGroupAdded: "Server group added", filterServerGroupRemoved: "Server group removed",
    filterChannelGroupAssigned: "Channel group assigned", filterServerEdited: "Server edited",
    filterServerMessage: "Chat Messages",
    apply: "Save Options", cancel: "Cancel", saving: "Applying changes",
    invalid: "The welcome message is too long or contains an invalid character.",
    denied: "You don't have permission to modify the welcome message.",
    changed: "The server welcome message has changed. Reload it before saving.",
    unavailable: "Failed to save the welcome message.",
    busy: "The welcome message is already being saved.",
    unknown: "TeamSpeak did not confirm the change. Check the server message before trying again.",
    reload: "Reload Server Message", reloadFailed: "The current server message could not be confirmed.",
    reloaded: "The server message is up to date. Your draft is still open.",
    settingsDenied: "You don't have permission to modify these server settings.",
    settingsChanged: "The server settings have changed. Reload them before saving.",
    settingsUnavailable: "Failed to save the server settings.",
    settingsReload: "Reload Server Settings",
    settingsUnknown: "TeamSpeak did not confirm the change. Reload the server settings before trying again.",
    settingsLoadFailed: "The server settings could not be loaded.",
    settingsBusy: "Another server settings change is being saved.",
    groupDraftUnavailable: "A selected group is no longer available. Your other edits are still in the draft.",
    warning: "Warning", confirm: "Confirm", noResults: "No results",
  },
  zh: {
    back: "返回", edit: "编辑服务器设置", editor: "欢迎信息", editWelcome: "编辑欢迎信息", empty: "无欢迎信息",
    info: "信息", events: "最近的服务器事件", eventsTitle: "服务器事件", noEvents: "无事件",
    noEventsSubtitle: "目前为止无事发生。",
    searchEvents: "搜索", eventSettings: "事件设置", alwaysExtended: "始终扩展",
    showQueries: "显示查询客户端", autoScroll: "自动滚动", visibleEvents: "可见事件",
    pagination: "显示 {start} 到 {end} 共 {total} 个条目", page: "页", pageSize: "每页条目数",
    firstPage: "第一页", previousPage: "上一页", nextPage: "下一页", lastPage: "最后一页",
    filterClientConnected: "客户端已连接", filterClientDisconnected: "客户端已断开连接",
    filterClientKicked: "客户端已踢出", filterClientBanned: "客户端已封禁", filterClientMoved: "客户端已移动",
    filterClientRenamed: "客户端已更名", filterChannelCreated: "频道已创建", filterChannelDeleted: "频道已删除",
    filterChannelEdited: "频道已编辑", filterChannelMoved: "频道已移动",
    filterServerGroupAdded: "服务器组已添加", filterServerGroupRemoved: "服务器组已移除",
    filterChannelGroupAssigned: "频道组已分配", filterServerEdited: "服务器已编辑",
    filterServerMessage: "聊天消息",
    apply: "保存选项", cancel: "取消", saving: "正在应用更改",
    invalid: "欢迎信息过长或包含无效字符。",
    denied: "您无权修改欢迎信息。",
    changed: "服务器欢迎信息已变更。保存前请重新读取。",
    unavailable: "无法保存欢迎信息。",
    busy: "欢迎信息正在保存。",
    unknown: "TeamSpeak 未确认这项更改。请核对当前欢迎信息后再重试。",
    reload: "重新读取服务器消息", reloadFailed: "无法确认当前服务器消息。",
    reloaded: "已读取当前服务器消息，草稿仍保留。",
    settingsDenied: "您无权修改这些服务器设置。",
    settingsChanged: "服务器设置已变更。保存前请重新读取。",
    settingsUnavailable: "无法保存服务器设置。",
    settingsReload: "重新读取服务器设置",
    settingsUnknown: "TeamSpeak 未确认这项更改。请重新读取服务器设置后再试。",
    settingsLoadFailed: "无法读取服务器设置。",
    settingsBusy: "正在保存另一项服务器设置更改。",
    groupDraftUnavailable: "所选的一个组已不可用，其余更改仍保留在草稿中。",
    warning: "警告", confirm: "确认", noResults: "无结果",
  },
};

const hostBannerKeys = [
  "hostBannerUrl",
  "hostBannerGfxUrl",
  "hostBannerGfxInterval",
  "hostBannerMode",
];

function hasHostBannerPermission(source) {
  // The server capability endpoint only returns fields allowed by the
  // corresponding b_virtualserver_modify_hostbanner permission.
  return Boolean(source && hostBannerKeys.some(key => Object.hasOwn(source, key)));
}

function setBodyLayoutStyles(node, styles) {
  if (!node?.style) return;
  Object.assign(node.style, styles);
}

/**
 * Builds the TS6 server-info body without owning the surrounding view header.
 *
 * Shared-detail and legacy full-screen presentation can mount this structure
 * independently. Content switching remains the caller/controller's concern.
 */
export function createServerInformationBody({
  make,
  infoView,
  eventsView,
} = {}) {
  if (typeof make !== "function") {
    throw new TypeError("createServerInformationBody requires an element factory");
  }

  const element = make("div", "tsv-view tsv-server-info tsv-item-view tsv-view-transparent");
  const scrollArea = make("div", "tsv-view tsv-scroll-area-v tsv-clearance");
  const readability = make("div", "tsv-readability ts-widget-container");
  if (infoView) readability.append(infoView);
  scrollArea.append(readability);
  element.append(scrollArea);
  if (eventsView) element.append(eventsView);
  setBodyLayoutStyles(element, {
    display: "flex",
    minWidth: "0",
    minHeight: "0",
    flexDirection: "column",
  });
  setBodyLayoutStyles(scrollArea, {
    display: "flex",
    minWidth: "0",
    minHeight: "0",
    flex: "1 1 auto",
    flexDirection: "column",
  });
  setBodyLayoutStyles(readability, {
    minWidth: "0",
    width: "100%",
  });
  setBodyLayoutStyles(eventsView, {
    minWidth: "0",
    minHeight: "0",
    flex: "1 1 auto",
  });

  return Object.freeze({
    element,
    scrollArea,
    readability,
    infoView: infoView ?? null,
    eventsView: eventsView ?? null,
    ownsHeader: false,
    ownsContentSwitching: false,
  });
}

export function createServerInformation({ panel, api, menuIcon, close, management }) {
  const currentLanguage = api.language();
  const language = currentLanguage === "zh_Hans" ? "zh" : currentLanguage;
  const text = copy[language] ?? copy.en;
  let active = true;
  let editable = false;
  let fields;
  let passwordState;
  let passwordConfirmation;
  const settingsAdvertised = api.canOpenServerSettings?.() === true;
  let settingsSupported = false;
  let loadingCapabilities = false;
  let capabilitiesFailed = false;
  let editing = false;
  let editingText = false;
  let pending = false;
  let needsReview = false;
  let info;
  let fallback;
  let expected = "";
  let draft = "";
  let blurTimer;
  let activeView = "info";
  const eventModel = globalThis.TeamSpeakServerEventModel;
  const eventStorageKeys = {
    filters: "server_log_filter",
    showQueries: "server_log_show_queries",
    extended: "server_log_always_open_large",
    pageSize: "recent_server_max_events",
  };
  const eventFilterLabels = [
    "filterClientConnected", "filterClientDisconnected", "filterClientKicked", "filterClientBanned",
    "filterClientMoved", "filterClientRenamed", "filterChannelCreated", "filterChannelDeleted",
    "filterChannelEdited", "filterChannelMoved", "filterServerGroupAdded", "filterServerGroupRemoved",
    "filterChannelGroupAssigned", "filterServerEdited", "filterServerMessage",
  ];
  const eventFilterColor = value => eventModel?.eventFilterColor?.(value) ?? "cyan";
  const eventRowColor = value => eventModel?.eventRowColor?.(value) ?? "cyan";
  const readStoredEventBoolean = (key, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value !== "0" && value !== "false";
    } catch {
      return fallback;
    }
  };
  const writeStoredEventValue = (key, value) => {
    try { localStorage.setItem(key, value); } catch {}
  };
  const defaultEventFilters = () => new Set(
    eventModel?.DEFAULT_FILTER_TYPES ?? Array.from({ length: 15 }, (_, index) => index + 1),
  );
  let eventFilters = defaultEventFilters();
  try {
    const stored = JSON.parse(localStorage.getItem(eventStorageKeys.filters) || "null");
    eventFilters = eventModel?.filterTypesFromStored?.(stored) ?? eventFilters;
  } catch {}
  let showQueryClients = readStoredEventBoolean(eventStorageKeys.showQueries, true);
  let alwaysExtendedEvents = readStoredEventBoolean(eventStorageKeys.extended, false);
  let autoScrollEvents = true;
  let eventPageSize = 50;
  try {
    eventPageSize = Number(
      localStorage.getItem(eventStorageKeys.pageSize) ??
      localStorage.getItem("server_log_page_size"),
    );
  } catch {}
  if (!eventModel?.PAGE_SIZES?.includes(eventPageSize)) eventPageSize = eventModel?.DEFAULT_PAGE_SIZE ?? 50;
  const persistEventFilters = () => {
    const filterNames = eventFilterLabels.map(label => text[label]);
    const value = eventModel?.serializeServerLogFilter?.(eventFilters, {
      showQueryClients,
      filterNames,
    }) ?? [...eventFilters].sort((left, right) => left - right);
    writeStoredEventValue(eventStorageKeys.filters, JSON.stringify(value));
  };
  let eventPageIndex = 0;
  let eventPageInputDraft = "1";
  let eventPageInputFocusValue = 1;
  let eventPageInputDirty = false;
  let eventPageInputFocused = false;
  let eventPageClampTimer = 0;
  let eventPageHold = null;
  let eventSearchQuery = "";
  let eventSettingsOpen = false;
  let eventSettingsPanelStack = [];
  const eventPageClampNoticeDuration = 1200;
  const eventPageHoldInitialDelay = 500;
  const eventPageHoldStartInterval = 200;
  const eventPageHoldEndInterval = 40;
  const eventPageHoldEndSteps = 30;

  const make = (tag, className, title) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (title !== undefined) node.textContent = title;
    return node;
  };

  function button(label, action, glyph, iconOnly = false) {
    const node = make("button", "", iconOnly ? undefined : label);
    node.type = "button";
    node.title = label;
    if (iconOnly) node.setAttribute("aria-label", label);
    if (glyph) node.prepend(menuIcon(glyph));
    node.addEventListener("click", action);
    return node;
  }

  function stopEventPageHold() {
    if (eventPageHold?.timer) window.clearTimeout(eventPageHold.timer);
    eventPageHold = null;
  }

  function endEventPageHold() {
    stopEventPageHold();
  }

  function eventPageControlIsDisabled(control) {
    return control.classList.contains("disabled");
  }

  function startEventPageHold(control, direction) {
    if (eventPageControlIsDisabled(control)) return;
    stopEventPageHold();
    const hold = {
      control,
      direction,
      steps: 0,
      timer: 0,
    };
    eventPageHold = hold;
    const repeat = () => {
      if (eventPageHold !== hold || eventPageControlIsDisabled(control)) {
        stopEventPageHold();
        return;
      }
      setEventPage(eventPageIndex + direction);
      const progress = Math.min(1, hold.steps / eventPageHoldEndSteps);
      const eased = Math.sin((progress * Math.PI) / 2);
      const nextInterval = eventPageHoldStartInterval -
        eased * (eventPageHoldStartInterval - eventPageHoldEndInterval);
      hold.steps += 1;
      hold.timer = window.setTimeout(repeat, nextInterval);
    };
    hold.timer = window.setTimeout(repeat, eventPageHoldInitialDelay);
  }

  function installEventPageHold(control, direction) {
    control.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      startEventPageHold(control, direction);
    });
    control.addEventListener("pointerup", endEventPageHold);
    control.addEventListener("pointerleave", endEventPageHold);
    control.addEventListener("pointercancel", endEventPageHold);
    control.addEventListener("mouseup", endEventPageHold);
    control.addEventListener("mouseleave", endEventPageHold);
  }

  function parsedEventPageDraft() {
    if (!/^\d+$/.test(eventPageInputDraft)) return null;
    const value = Number(eventPageInputDraft);
    return Number.isFinite(value) ? value : null;
  }

  function eventPageMaximum() {
    const maximum = Number(eventPageInput.getAttribute("aria-valuemax"));
    return Number.isInteger(maximum) && maximum >= 1 ? maximum : 1;
  }

  function eventPageCommitted() {
    const committed = Number(eventPageInput.getAttribute("aria-valuenow"));
    return Number.isInteger(committed) && committed >= 1 ? committed : eventPageIndex + 1;
  }

  function updateEventPageInputState(pageNumber, maximum) {
    const parsed = parsedEventPageDraft();
    eventPageInput.style.width = `${eventPageInputDraft.length + 2}ch`;
    eventPageInput.title = `1 \u2013 ${maximum}`;
    eventPageInput.setAttribute("aria-valuemin", "1");
    eventPageInput.setAttribute("aria-valuemax", String(maximum));
    eventPageInput.setAttribute("aria-valuenow", String(pageNumber));
    if (eventPageInputDirty && parsed !== null && (parsed < 1 || parsed > maximum)) {
      eventPageInput.setAttribute("aria-invalid", "true");
    } else {
      eventPageInput.removeAttribute("aria-invalid");
    }
  }

  function flashEventPageClamp() {
    window.clearTimeout(eventPageClampTimer);
    eventPageInput.classList.remove("tsv-clamped");
    void eventPageInput.offsetWidth;
    eventPageInput.classList.add("tsv-clamped");
    eventPageClampTimer = window.setTimeout(() => {
      eventPageInput.classList.remove("tsv-clamped");
    }, eventPageClampNoticeDuration);
  }

  function commitEventPageInput({ flashClamped = true } = {}) {
    const committed = eventPageCommitted();
    const maximum = eventPageMaximum();
    if (!eventPageInputDirty) {
      eventPageInputDraft = String(committed);
      eventPageInput.value = eventPageInputDraft;
      updateEventPageInputState(committed, maximum);
      return;
    }
    const parsed = parsedEventPageDraft();
    let target = parsed ?? committed;
    const clamped = Math.min(maximum, Math.max(1, target));
    if (flashClamped && parsed !== null && clamped !== target) flashEventPageClamp();
    target = clamped;
    eventPageInputDirty = false;
    eventPageInputDraft = String(target);
    eventPageInputFocusValue = target;
    eventPageInput.value = eventPageInputDraft;
    setEventPage(target - 1);
  }

  function stepEventPageInput(direction) {
    const maximum = eventPageMaximum();
    const current = parsedEventPageDraft() ?? eventPageCommitted();
    const target = Math.min(maximum, Math.max(1, current + direction));
    eventPageInputDirty = false;
    eventPageInputDraft = String(target);
    eventPageInputFocusValue = target;
    eventPageInput.value = eventPageInputDraft;
    setEventPage(target - 1);
  }

  const heading = make("h2");
  heading.id = "server-information-workspace-title";
  heading.tabIndex = -1;
  heading.className = "server-information-title-item";
  const title = make("span", "server-information-title-text");
  const titleIcon = make("span", "server-information-title-icon");
  titleIcon.append(menuIcon("server"));
  const titleFlow = make("span", "server-information-title-flow");
  titleFlow.append(title);
  heading.append(titleIcon, titleFlow);
  const edit = button(text.edit, () => {
    if (activeView !== "info") setView("info");
    editing = true;
    needsReview = false;
    editingText = false;
    draft = expected = fields?.welcomeMessage ?? info?.welcomeMessage ?? "";
    settings.start(fields ?? {}, passwordState);
    const bannerSettings = fields ?? info ?? {};
    hostBanner.beginEditing(bannerSettings, {
      editable: hasHostBannerPermission(fields),
    });
    status.textContent = "";
    sync();
    const pencil = region.querySelector("button");
    if (pencil) pencil.focus({ preventScroll: true });
    else settings.focus();
  }, "item_edit", true);
  const header = make("header", "server-information-header");
  const windowBar = make("div", "server-information-window-bar");
  const windowLeading = make("div", "server-information-window-leading");
  const windowFlex = make("div", "server-information-window-flex");
  const windowControls = make("div", "server-information-window-controls");
  const backButton = button(text.back, back, "navigation_back", true);
  const capabilitiesRetry = button(text.settingsReload, () => void loadCapabilities(), "refresh", true);
  windowLeading.append(backButton, capabilitiesRetry, edit);
  const globalWindowButtons = ["window-minimize-btn", "fullscreen-btn", "window-close-btn"]
    .map(id => document.getElementById(id))
    .filter(Boolean);
  for (const source of globalWindowButtons) {
    const control = source.cloneNode(true);
    control.removeAttribute("id");
    control.tabIndex = -1;
    control.addEventListener("click", event => {
      event.preventDefault();
      source.click();
    });
    windowControls.append(control);
  }
  windowBar.append(windowLeading, windowFlex, windowControls);
  const contentHeader = make("div", "server-information-content-header");
  const viewModes = make("div", "server-information-view-modes");
  viewModes.setAttribute("role", "tablist");
  const informationMode = button(text.info, () => setView("info"), "mode_info", true);
  informationMode.id = "server-information-info-mode";
  informationMode.setAttribute("aria-label", text.info);
  informationMode.setAttribute("role", "tab");
  informationMode.setAttribute("aria-controls", "server-information-info-panel");
  informationMode.setAttribute("aria-selected", "true");
  informationMode.tabIndex = 0;
  informationMode.classList.add("is-active");
  const eventsMode = button(text.events, () => setView("events"), "mode_events", true);
  eventsMode.id = "server-information-events-mode";
  eventsMode.setAttribute("aria-label", text.events);
  eventsMode.setAttribute("role", "tab");
  eventsMode.setAttribute("aria-controls", "server-information-events-panel");
  eventsMode.setAttribute("aria-selected", "false");
  eventsMode.tabIndex = -1;
  const headerSpacer = make("span", "server-information-header-spacer");
  viewModes.append(informationMode, eventsMode);
  contentHeader.append(heading, headerSpacer, viewModes);
  const horizontalSeparator = make("div", "server-information-horizontal-separator");
  header.append(windowBar, contentHeader, horizontalSeparator);
  const layout = make("div", "server-information-content");
  layout.id = "server-information-info-panel";
  layout.setAttribute("role", "tabpanel");
  layout.setAttribute("aria-labelledby", "server-information-info-mode");
  const eventsView = make(
    "section",
    "tsv-view tsv-server-log tsv-item-view tsv-view-transparent server-information-events",
  );
  eventsView.hidden = true;
  eventsView.id = "server-information-events-panel";
  eventsView.setAttribute("role", "tabpanel");
  eventsView.setAttribute("aria-labelledby", "server-information-events-mode");
  const eventsTitle = make(
    "div",
    "ts-sticky-bar ts-bar-background tsv-header-safe-area server-information-events-title",
  );
  const eventsNavigation = make("div", "tsv-navigation-bar tsv-bar tsv-no-padding");
  const eventsHeadingItem = make(
    "div",
    "tsv-bar-item tsv-no-padding server-information-events-heading-item",
  );
  const eventsHeading = make(
    "li",
    "tsv-item tsv-item-active-secondary server-information-events-heading",
  );
  eventsHeading.append(menuIcon("mode_events"), make("strong", "", text.eventsTitle));
  eventsHeadingItem.append(eventsHeading);
  const eventsFlexGrow = make("div", "tsv-flex-grow");
  const eventSearchItem = make("div", "tsv-bar-item tsv-no-padding");
  const eventSearchBox = make("div", "ts-text-input-box server-information-events-search-box");
  const eventSearchInner = make("div", "ts-text-input-box-inner hideDisclosure hideDelete hideReveal");
  const eventSearchWrapper = make("div", "ts-input-wrapper");
  const eventSearch = make("input", "ts-input server-information-events-search");
  eventSearch.type = "text";
  eventSearch.placeholder = text.searchEvents;
  eventSearch.setAttribute("aria-label", text.searchEvents);
  eventSearch.title = language === "zh"
    ? "搜索事件历史记录：文本、UID、myTSID、MatrixID"
    : "Search Event History for: Text, UID, myTSID, MatrixID";
  eventSearch.autocomplete = "off";
  eventSearchWrapper.append(eventSearch);
  eventSearchInner.append(eventSearchWrapper);
  eventSearchBox.append(eventSearchInner);
  eventSearchItem.append(eventSearchBox);
  const eventSettingsButton = make(
    "button",
    "tsv-bar-item tsv-action-subtle server-information-events-settings",
  );
  eventSettingsButton.type = "button";
  eventSettingsButton.title = text.eventSettings;
  eventSettingsButton.setAttribute("aria-label", text.eventSettings);
  eventSettingsButton.setAttribute("aria-haspopup", "menu");
  eventSettingsButton.setAttribute("aria-expanded", "false");
  eventSettingsButton.setAttribute("aria-controls", "server-information-events-settings-menu");
  eventSettingsButton.append(menuIcon("item_menu"));
  const toggleEventSettings = event => {
    event.stopPropagation();
    setEventSettingsOpen(!eventSettingsOpen);
  };
  eventSettingsButton.addEventListener("click", toggleEventSettings);
  eventsNavigation.append(eventsHeadingItem, eventsFlexGrow, eventSearchItem, eventSettingsButton);
  eventsTitle.append(eventsNavigation);

  const eventSettingsMenuRoot = make(
    "div",
    "ts-context-menu server-information-events-settings-root",
  );
  const eventSettingsMenu = make(
    "ul",
    "tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding server-information-events-settings-menu",
  );
  eventSettingsMenu.id = "server-information-events-settings-menu";
  eventSettingsMenu.setAttribute("role", "menu");
  eventSettingsMenu.setAttribute("aria-label", text.eventSettings);
  eventSettingsMenuRoot.append(eventSettingsMenu);
  eventSettingsMenuRoot.hidden = true;
  function setEventSettingsOpen(open, { focus = false, panel = "settings" } = {}) {
    eventSettingsOpen = Boolean(open);
    eventSettingsPanelStack = eventSettingsOpen
      ? panel === "filter" ? ["settings", "filter"] : ["settings"]
      : [];
    eventSettingsMenuRoot.hidden =
      !eventSettingsOpen || eventSettingsPanelStack.at(-1) !== "settings";
    eventFilterPanelRoot.hidden =
      !eventSettingsOpen || eventSettingsPanelStack.at(-1) !== "filter";
    eventSettingsButton.classList.toggle("is-open", eventSettingsOpen);
    eventSettingsButton.setAttribute("aria-expanded", String(eventSettingsOpen));
    visibleEventsItem.querySelector(".server-information-events-settings-main")?.setAttribute(
      "aria-expanded",
      String(eventSettingsPanelStack.at(-1) === "filter"),
    );
    if (eventSettingsOpen) {
      const activePanel = eventSettingsPanelStack.at(-1) === "filter" ? eventFilterPanel : eventSettingsMenu;
      activePanel.querySelector(".tsv-item-container")?.focus({ preventScroll: true });
    } else if (focus) {
      eventSettingsButton.focus({ preventScroll: true });
    }
  }
  eventSettingsButton.addEventListener("contextmenu", event => {
    event.preventDefault();
    event.stopPropagation();
    setEventSettingsOpen(true);
  });
  const eventFilterPanelRoot = make(
    "div",
    "ts-context-menu server-information-events-filter-root",
  );
  const eventFilterPanel = make(
    "ul",
    "tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding server-information-events-filter-menu",
  );
  eventFilterPanel.id = "server-information-events-filter-menu";
  eventFilterPanel.setAttribute("role", "menu");
  eventFilterPanel.setAttribute("aria-label", text.visibleEvents);
  eventFilterPanelRoot.append(eventFilterPanel);
  eventFilterPanelRoot.hidden = true;

  const eventSettingItem = (labelText, checked, onToggle, options = {}) => {
    const item = make(
      "li",
      "tsv-item tsv-item-active-secondary tsv-selectable tsv-quick-info-group server-information-events-settings-item",
    );
    const primary = make("div", "tsv-item-container tsv-action server-information-events-settings-main");
    item.setAttribute("role", "none");
    primary.tabIndex = -1;
    primary.setAttribute("role", options.accessory === "check" ? "menuitemcheckbox" : "menuitem");
    if (options.accessory === "check") {
      primary.setAttribute("aria-checked", String(Boolean(checked)));
    }
    if (options.accessory === "chevron") {
      primary.setAttribute("aria-haspopup", "menu");
      primary.setAttribute("aria-expanded", "false");
    }
    const content = make("div", "tsv-item-content");
    const iconContainer = make("div", "icon-container");
    const leading = menuIcon(options.icon || "settings_debug");
    leading.classList.add("server-information-events-settings-leading", "tsv-icon");
    if (options.colorClass) leading.classList.add(options.colorClass);
    iconContainer.append(leading);
    const text = make("div", "tsv-item-text tsv-flex-grow");
    const truncated = make("div", "tsv-text-truncate server-information-events-settings-label", labelText);
    text.append(truncated);
    content.append(iconContainer, text);
    primary.append(content);
    item.append(primary);
    const paintAccessory = current => {
      item.querySelector(".server-information-events-settings-accessory")?.remove();
      const accessoryGroup = item.querySelector(".tsv-item-accessory");
      if (options.accessory === "check") {
        primary.setAttribute("aria-checked", String(Boolean(current)));
        const accessory = make("span", "server-information-events-settings-accessory");
        accessory.dataset.accessory = "check";
        accessory.tabIndex = -1;
        accessory.setAttribute("aria-hidden", "true");
        accessory.append(menuIcon(current ? "checkbox_checked" : "checkbox_unchecked"));
        accessory.addEventListener("click", event => {
          event.stopPropagation();
          if (options.onAccessory) options.onAccessory(item);
          else onToggle(item);
        });
        accessoryGroup.append(accessory);
      } else if (options.accessory === "chevron") {
        const accessory = make("span", "server-information-events-settings-accessory");
        accessory.dataset.accessory = "chevron";
        accessory.tabIndex = -1;
        accessory.setAttribute("aria-hidden", "true");
        accessory.append(menuIcon("navigation_forward"));
        accessory.addEventListener("click", event => {
          event.stopPropagation();
          if (options.onAccessory) options.onAccessory(item);
          else onToggle(item);
        });
        accessoryGroup.append(accessory);
      }
    };
    const accessoryGroup = make("div", "tsv-item-accessory");
    primary.append(accessoryGroup);
    paintAccessory(checked);
    primary.addEventListener("click", event => {
      event.stopPropagation();
      onToggle(item);
    });
    primary.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      onToggle(item);
    });
    item.updateEventSetting = (nextChecked) => {
      paintAccessory(nextChecked);
    };
    return item;
  };
  const toggleExtended = () => {
    alwaysExtendedEvents = !alwaysExtendedEvents;
    extendedItem.updateEventSetting(alwaysExtendedEvents);
    filterExtendedItem.updateEventSetting(alwaysExtendedEvents);
    writeStoredEventValue(eventStorageKeys.extended, String(alwaysExtendedEvents));
    window.dispatchEvent(new CustomEvent("tsweb-server-log-extended", { detail: alwaysExtendedEvents }));
    persistEventFilters();
  };
  const toggleQueries = () => {
    showQueryClients = !showQueryClients;
    queriesItem.updateEventSetting(showQueryClients);
    filterQueriesItem.updateEventSetting(showQueryClients);
    writeStoredEventValue(eventStorageKeys.showQueries, String(showQueryClients));
    persistEventFilters();
    eventPageIndex = 0;
    renderEvents();
  };
  const extendedItem = eventSettingItem(text.alwaysExtended, alwaysExtendedEvents, toggleExtended, {
    icon: "window_maximize", accessory: "check",
  });
  const queriesItem = eventSettingItem(text.showQueries, showQueryClients, toggleQueries, {
    icon: "settings_debug", accessory: "check",
  });
  const autoScrollItem = eventSettingItem(text.autoScroll, autoScrollEvents, item => {
    autoScrollEvents = !autoScrollEvents;
    item.updateEventSetting(autoScrollEvents);
  }, {
    icon: "mode_server_compact",
    accessory: "check",
    onAccessory: toggleQueries,
  });
  const visibleEventsItem = eventSettingItem(text.visibleEvents, false, () => {
    setEventSettingsOpen(true, { panel: "filter" });
  }, { icon: "visible", accessory: "chevron" });
  const backEventsItem = eventSettingItem(text.back, false, () => {
    setEventSettingsOpen(true, { panel: "settings" });
    visibleEventsItem.querySelector(".server-information-events-settings-main")?.focus({ preventScroll: true });
  }, { icon: "navigation_back" });
  eventFilterPanel.append(backEventsItem);
  const filterExtendedItem = eventSettingItem(text.alwaysExtended, alwaysExtendedEvents, toggleExtended, {
    icon: "delay_high", accessory: "check",
    colorClass: `ts-server-log-buttons-${eventFilterColor(-1)}`,
  });
  const filterQueriesItem = eventSettingItem(text.showQueries, showQueryClients, toggleQueries, {
    icon: "delay_high", accessory: "check",
    colorClass: `ts-server-log-buttons-${eventFilterColor(-1)}`,
  });
  eventFilterPanel.append(filterExtendedItem, filterQueriesItem);
  for (let type = 1; type <= 15; type += 1) {
    const item = eventSettingItem(text[eventFilterLabels[type - 1]], eventFilters.has(type), current => {
      if (eventFilters.has(type)) eventFilters.delete(type);
      else eventFilters.add(type);
      const checked = eventFilters.has(type);
      current.updateEventSetting(checked);
      persistEventFilters();
      eventPageIndex = 0;
      renderEvents();
      }, {
        icon: "delay_high",
        accessory: "check",
        colorClass: `ts-server-log-buttons-${eventFilterColor(type)}`,
      });
    eventFilterPanel.append(item);
  }
  eventSettingsMenu.append(extendedItem, queriesItem, autoScrollItem, visibleEventsItem);
  const eventsScroll = make(
    "div",
    "tsv-view tsv-body tsv-clearance tsv-scroll-area server-information-events-scroll",
  );
  eventsScroll.tabIndex = 0;
  const eventsReadability = make("div", "tsv-readability");
  const eventsListContainer = make("div", "serverlog-entries ts-server-logs-list hasNav");
  eventsListContainer.setAttribute("aria-live", "polite");
  eventsListContainer.setAttribute("aria-relevant", "additions");
  eventsReadability.append(eventsListContainer);
  eventsScroll.append(eventsReadability);
  const eventFooter = make("div", "tsv-footer transparent server-information-events-footer");
  const eventFooterBar = make("div", "tsv-bar");
  const eventPaginationText = make(
    "div",
    "tsv-bar-item tsv-font-subtitle tsv-truncate server-information-events-pagination-text",
  );
  const eventPagination = make(
    "div",
    "tsv-bar-item ts-pagination-container server-information-events-pagination",
  );
  const eventNumberPicker = make("div", "tsv-number-picker");
  const eventFirst = button(text.firstPage, () => setEventPage(0), "navigation_first", true);
  const eventPrevious = button(text.previousPage, () => setEventPage(eventPageIndex - 1),
    "navigation_back", true);
  const eventPageField = make("div", "tsv-number-picker-field");
  const eventPageInput = make("input", "server-information-events-page-input");
  eventPageInput.type = "text";
  eventPageInput.inputMode = "numeric";
  eventPageInput.setAttribute("role", "spinbutton");
  eventPageInput.setAttribute("autocomplete", "off");
  eventPageInput.setAttribute("spellcheck", "false");
  eventPageInput.setAttribute("aria-valuemin", "1");
  eventPageInput.value = "1";
  eventPageInput.setAttribute("aria-label", text.page);
  eventPageField.append(eventPageInput);
  const eventNext = button(text.nextPage, () => setEventPage(eventPageIndex + 1),
    "navigation_forward", true);
  const eventLast = button(text.lastPage, () => setEventPage(Number.MAX_SAFE_INTEGER), "navigation_last", true);
  for (const control of [eventFirst, eventPrevious, eventNext, eventLast]) {
    control.classList.add("tsv-item-accessory", "tsv-number-picker-button", "background");
  }
  eventFirst.classList.add("is-first");
  eventPrevious.classList.add("is-previous");
  eventLast.classList.add("is-last");
  const eventPageSizeControl = make("div", "server-information-events-page-size-host");
  const pageSizeOptions = eventModel?.PAGE_SIZES ?? [10, 25, 50, 100, 250, 500, 1000];
  const eventPageSizePicker = createPageSizePicker({
    host: eventPageSizeControl,
    value: eventPageSize,
    options: pageSizeOptions,
    label: text.pageSize,
    onChange(nextSize) {
      if (!pageSizeOptions.includes(nextSize)) return;
      eventPageSize = nextSize;
      writeStoredEventValue(eventStorageKeys.pageSize, String(eventPageSize));
      eventPageIndex = 0;
      renderEvents();
    },
  });
  eventNumberPicker.append(eventFirst, eventPrevious, eventPageField, eventNext, eventLast);
  eventPageSizeControl.append(eventPageSizePicker.element);
  eventPagination.append(eventNumberPicker, eventPageSizeControl);
  eventFooterBar.append(eventPaginationText, eventPagination);
  eventFooter.append(eventFooterBar);
  eventsView.append(eventsTitle, eventsScroll, eventSettingsMenuRoot, eventFilterPanelRoot);
  const banner = make("div", "server-information-banner");
  const hostBanner = createServerHostBanner({
    host: banner,
    imageResolver: api.resolveServerImage,
    language,
    menuIcon,
    serverId: () => String(info?.serverId ?? ""),
    onChange() {
      if (!needsReview) status.textContent = "";
      updateSave();
    },
  });
  const card = make("div", "ts-card ts-widget ts-widget-break server-welcome-card");
  const region = make("div", "server-welcome-region");
  card.append(region);
  const status = make("p", "server-welcome-status");
  status.setAttribute("role", "status");
  const controls = make("footer");
  const cancel = button(text.cancel, () => {
    clearTimeout(blurTimer);
    settings.forgetPassword();
    editing = false;
    editingText = false;
    needsReview = false;
    hostBanner.endEditing(info ?? {});
    status.textContent = "";
    sync();
    edit.focus({ preventScroll: true });
  }, settingsAdvertised ? undefined : "item_close");
  const save = button(text.apply, () => void apply(), settingsAdvertised ? undefined : "item_accept");
  const reload = button(settingsAdvertised ? text.settingsReload : text.reload, () => void reloadWelcome(), "refresh");
  controls.classList.toggle("server-settings-actions", settingsAdvertised);
  controls.append(cancel, reload, save);
  const { quota, facts, footer, update: updateFacts } = createServerFacts({ language, menuIcon, connectionAddress: api.serverAddressLabel });
  const properties = make("div", "server-information-properties");
  const managementCard = management();
  properties.append(quota);
  if (managementCard) properties.append(managementCard);
  properties.append(facts);
  const settings = createServerSettingsForm({
    language, make, button, menuIcon, onChange() {
      if (!needsReview) status.textContent = "";
      updateSave();
    },
  });
  layout.append(banner, card, status, properties, settings.section, footer);
  const body = createServerInformationBody({ make, infoView: layout, eventsView });
  panel.replaceChildren(header, body.element, controls);

  function setView(next, { updateUrl = true, focus = true } = {}) {
    if (next !== "info" && editing) return;
    activeView = next === "events" ? "events" : "info";
    const showingEvents = activeView === "events";
    layout.hidden = showingEvents;
    body.scrollArea.hidden = showingEvents;
    body.scrollArea.style.display = showingEvents ? "none" : "flex";
    eventsView.hidden = !showingEvents;
    informationMode.classList.toggle("is-active", !showingEvents);
    eventsMode.classList.toggle("is-active", showingEvents);
    informationMode.setAttribute("aria-selected", String(!showingEvents));
    eventsMode.setAttribute("aria-selected", String(showingEvents));
    informationMode.tabIndex = showingEvents ? -1 : 0;
    eventsMode.tabIndex = showingEvents ? 0 : -1;
    setEventSettingsOpen(false);
    if (updateUrl) {
      const url = new URL(location.href);
      if (showingEvents) url.searchParams.set("mode", ",ServerLog");
      else url.searchParams.delete("mode");
      const currentMode = new URLSearchParams(location.search).get("mode");
      if (currentMode !== url.searchParams.get("mode")) history.pushState({ serverInformationMode: activeView }, "", url);
    }
    if (showingEvents) {
      renderEvents();
      if (focus) eventsMode.focus({ preventScroll: true });
    } else if (focus) {
      informationMode.focus({ preventScroll: true });
    }
  }

  function setEventPage(index) {
    eventPageIndex = Number.isInteger(index) && index >= 0 ? index : 0;
    renderEvents();
  }

  function openEventMention(part, event, record, canOpenMenu = true) {
    const hasTargetId = part?.targetId !== undefined &&
      part?.targetId !== null &&
      part?.targetId !== "";
    if (!hasTargetId && !(part?.kind === "client" && part?.uid)) return;
    if (event?.type === "contextmenu") event.preventDefault();
    if (part.kind === "serverGroup" && !canOpenMenu) return;
    if (part.kind === "client") api.openEventMemberMenu?.(event, record, {
      ...part,
      id: hasTargetId ? Number(part.targetId) : undefined,
    });
    else if (part.kind === "channel") api.openEventChannelMenu?.(event, record, {
      ...part,
      id: String(part.targetId),
    });
    else if (part.kind === "serverGroup") {
      api.openEventServerGroupMenu?.(event, record, {
        ...part,
        targetId: String(part.targetId),
      });
    }
  }

  function renderEventPart(part, row, record) {
    const targetId = part?.targetId;
    const hasTargetId = targetId !== undefined && targetId !== null && targetId !== "";
    const currentClient = part?.kind === "client" ? api.serverEventsClient?.(part) : null;
    const currentChannel = part?.kind === "channel" ? api.serverEventChannel?.(part) : null;
    const currentGroup = part?.kind === "serverGroup" ? api.serverEventServerGroup?.(part) : null;
    const snapshotLabel = part?.kind === "client" ? part.snapshot?.nickname
      : part?.kind === "channel" ? part.snapshot?.name
        : part?.kind === "serverGroup" ? part.snapshot?.name : "";
    const label = part?.preserveText
      ? part?.text
      : snapshotLabel || currentClient?.nickname || currentChannel?.name || currentGroup?.name || part?.text;
    const canOpen = ((part?.kind === "client" && (hasTargetId || part.uid)) ||
      (part?.kind !== "client" && hasTargetId)) &&
      ((part.kind === "client" && api.openEventMemberMenu) ||
        (part.kind === "channel" && api.openEventChannelMenu) ||
        (part.kind === "serverGroup" && api.openEventServerGroupMenu));
    if (!canOpen) {
      return make("span", part.kind === "client" ? "ts-server-logs-client"
        : part.kind === "channel" ? "ts-server-logs-channel"
          : part.kind === "serverGroup" ? "ts-server-logs-servergroup"
            : part.kind === "channelGroup" ? "ts-server-logs-channelgroup" : "", label);
    }
    const className = part.kind === "serverGroup" ? "ts-server-logs-servergroup" : `ts-server-logs-${part.kind}`;
    const mention = make("span", className, label);
    mention.tabIndex = 0;
    mention.setAttribute("role", "button");
    mention.setAttribute("aria-haspopup", "menu");
    let lastMouseX = 0;
    let lastMouseY = 0;
    let canOpenMenu = false;
    mention.addEventListener("mousedown", event => {
      lastMouseX = event.clientX;
      lastMouseY = event.clientY;
    });
    mention.addEventListener("mouseup", event => {
      canOpenMenu = Math.abs(lastMouseX - event.clientX) < 6 &&
        Math.abs(lastMouseY - event.clientY) < 6;
      lastMouseX = 0;
      lastMouseY = 0;
    });
    mention.addEventListener("click", event => {
      openEventMention(part, event, record, canOpenMenu);
    });
    mention.addEventListener("contextmenu", event => {
      openEventMention(part, event, record, canOpenMenu);
    });
    mention.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openEventMention(part, event, record, true);
    });
    return mention;
  }

  function makeRenderedMentionsKeyboardAccessible(root) {
    for (const mention of root.querySelectorAll(
      ".md-mention:not(.md-mention-self):not(.md-mention-everyone)",
    )) {
      mention.tabIndex = 0;
      mention.setAttribute("role", "button");
      mention.setAttribute("aria-haspopup", "menu");
      mention.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        mention.click();
      });
    }
  }

  function renderEvents({ autoScroll = false } = {}) {
    const records = api.serverEvents?.() ?? [];
    const page = eventModel.selectServerLogPage(records, {
      pageIndex: eventPageIndex,
      pageSize: eventPageSize,
      search: eventSearchQuery,
      filterTypes: eventFilters,
      showQueries: showQueryClients,
    });
    eventPageIndex = page.currentIndex;
    const eventsList = make("ul", "server-information-events-list");
    if (!page.events.length) {
      const empty = make("div", "ts-no-events");
      empty.textContent = text.noResults;
      eventsListContainer.replaceChildren(
        empty,
      );
    } else {
      for (const record of page.events) {
        const row = make("li", `ts-event-${eventRowColor(record.type)}`);
        const line = make(
          "div",
          record.type === eventModel.EVENT_TYPE.ServerMessage ? "text" : "text ts-server-logs-text",
        );
        if (record.type === eventModel.EVENT_TYPE.ServerMessage) {
          const usesMessageBody = record.metadata?.source === "welcomeMessage" ||
            record.metadata?.source === "hostMessage";
          const messagePart = !usesMessageBody && record.parts?.length
            ? record.parts[record.parts.length - 1]
            : null;
          const message = usesMessageBody
            ? record.plainMessage || record.title || ""
            : messagePart?.text || record.plainMessage || "";
          const messageBody = make("span", "ts-server-logs-message");
          renderServerWelcome(messageBody, message, language, {
            channelId: record.metadata?.channelId,
            imageResolver: api.resolveServerImage,
            selfClientId: api.currentClientId?.(),
            selfUserId: api.currentClientUid?.(),
            onMention: ({ event, type, userId }) => {
              if (userId === "_" || String(api.currentClientId?.() ?? "") === userId ||
                  String(api.currentClientUid?.() ?? "") === userId) return;
              api.openEventMemberMenu?.(event, record, {
                id: type === "numeric" && /^\d+$/.test(userId) ? Number(userId) : undefined,
                uid: type === "userId" ? userId : "",
                nickname: userId,
              });
            },
          });
          makeRenderedMentionsKeyboardAccessible(messageBody);
          line.append(messageBody);
        } else {
          const parts = record.parts ?? (record.title ? [{ text: record.title }] : []);
          for (const part of parts) {
            if (!part?.text) continue;
            line.append(renderEventPart(part, row, record));
          }
        }
        const time = make("time", "time");
        const timestamp = Number.isFinite(record.creationTime) ? new Date(record.creationTime)
          : Number.isFinite(record.time) ? new Date(record.time) : new Date();
        time.dateTime = timestamp.toISOString();
        time.textContent = new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-GB", {
          hour: "2-digit", minute: "2-digit", second: "2-digit",
          hourCycle: api.use24HourTime?.() === false ? "h12" : "h23",
        }).format(timestamp);
        row.append(line, time);
        eventsList.append(row);
      }
      eventsListContainer.replaceChildren(eventsList);
    }
    if (page.totalItems === 0) {
      eventFooter.remove();
    } else if (eventFooter.parentNode !== eventsView) {
      eventsView.insertBefore(eventFooter, eventSettingsMenuRoot);
    }
    eventPaginationText.textContent = text.pagination
      .replace("{start}", String(page.firstItemNumber))
      .replace("{end}", String(page.lastItemNumber))
      .replace("{total}", String(page.totalItems));
    const maximum = Math.max(1, page.totalPages);
    const currentPageNumber = page.currentIndex + 1;
    if (!eventPageInputFocused || !eventPageInputDirty) {
      eventPageInputDirty = false;
      eventPageInputDraft = String(currentPageNumber);
      eventPageInput.value = eventPageInputDraft;
    }
    updateEventPageInputState(currentPageNumber, maximum);
    eventFirst.classList.toggle("disabled", !page.hasPreviousPage);
    eventPrevious.classList.toggle("disabled", !page.hasPreviousPage);
    eventNext.classList.toggle("disabled", !page.hasNextPage);
    eventLast.classList.toggle("disabled", !page.hasNextPage);
    eventFirst.disabled = !page.hasPreviousPage;
    eventPrevious.disabled = !page.hasPreviousPage;
    eventNext.disabled = !page.hasNextPage;
    eventLast.disabled = !page.hasNextPage;
    if (page.totalPages > 1) {
      if (eventNumberPicker.parentNode !== eventPagination) {
        eventPagination.prepend(eventNumberPicker);
      }
      eventNumberPicker.hidden = false;
    } else {
      eventNumberPicker.hidden = true;
    }
    eventPageSizePicker.setValue(eventPageSize);
    if (autoScroll && autoScrollEvents) {
      requestAnimationFrame(() => {
        if (active && activeView === "events") eventsScroll.scrollTop = eventsScroll.scrollHeight;
      });
    }
    eventsScroll.classList.toggle("ts-scrolled-to-top",
      eventsScroll.scrollTop <= (eventModel?.SCROLL_TOP_THRESHOLD ?? 6));
  }

  function onServerEvent() {
    if (active && activeView === "events") renderEvents({ autoScroll: true });
  }
  window.addEventListener("tsweb-server-event", onServerEvent);
  eventSearch.addEventListener("input", () => {
    eventSearchQuery = eventSearch.value;
    eventPageIndex = 0;
    renderEvents();
  });
  eventSearch.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      eventSearch.blur();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      eventSearch.value = "";
      eventSearchQuery = "";
      eventPageIndex = 0;
      renderEvents();
    }
  });
  eventsScroll.addEventListener("scroll", () => {
    eventsScroll.classList.toggle("ts-scrolled-to-top",
      eventsScroll.scrollTop <= (eventModel?.SCROLL_TOP_THRESHOLD ?? 6));
  });
  eventPageInput.addEventListener("input", () => {
    const nextDraft = eventPageInput.value;
    if (!/^\d*$/.test(nextDraft)) {
      eventPageInput.value = eventPageInputDraft;
      return;
    }
    eventPageInputDraft = nextDraft;
    eventPageInputDirty = true;
    updateEventPageInputState(eventPageCommitted(), eventPageMaximum());
  });
  eventPageInput.addEventListener("focus", () => {
    eventPageInputFocused = true;
    eventPageInputFocusValue = eventPageCommitted();
  });
  eventPageInput.addEventListener("blur", () => {
    eventPageInputFocused = false;
    commitEventPageInput();
  });
  eventPageInput.addEventListener("change", () => commitEventPageInput());
  eventPageInput.addEventListener("keydown", event => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      stepEventPageInput(event.key === "ArrowUp" ? 1 : -1);
      return;
    }
    if (event.key !== "Escape") return;
    event.preventDefault();
    eventPageInputDirty = false;
    eventPageInputDraft = String(eventPageInputFocusValue);
    eventPageInput.value = eventPageInputDraft;
    updateEventPageInputState(eventPageInputFocusValue, eventPageMaximum());
    eventPageInput.blur();
  });
  eventPageInput.addEventListener("keyup", event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    commitEventPageInput();
  });
  installEventPageHold(eventPrevious, -1);
  installEventPageHold(eventNext, 1);
  const onWindowEventPagePointerEnd = () => endEventPageHold();
  window.addEventListener("pointerup", onWindowEventPagePointerEnd, true);
  window.addEventListener("pointercancel", onWindowEventPagePointerEnd, true);
  const handleEventMenuKeydown = (event, panel) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const buttons = [...panel.querySelectorAll(".server-information-events-settings-main")];
      const current = buttons.indexOf(document.activeElement);
      let next = current;
      if (event.key === "Home") next = 0;
      else if (event.key === "End") next = buttons.length - 1;
      else if (event.key === "ArrowDown") next = (Math.max(current, -1) + 1) % buttons.length;
      else next = current <= 0 ? buttons.length - 1 : current - 1;
      buttons[next]?.focus({ preventScroll: true });
      return;
    }
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (eventSettingsPanelStack.at(-1) === "filter") {
      setEventSettingsOpen(true, { panel: "settings" });
      visibleEventsItem.querySelector(".server-information-events-settings-main")?.focus({ preventScroll: true });
    } else {
      setEventSettingsOpen(false, { focus: true });
    }
  };
  eventSettingsMenuRoot.addEventListener("click", event => event.stopPropagation());
  eventSettingsMenu.addEventListener("keydown", event => handleEventMenuKeydown(event, eventSettingsMenu));
  eventFilterPanelRoot.addEventListener("click", event => event.stopPropagation());
  eventFilterPanel.addEventListener("click", event => event.stopPropagation());
  eventFilterPanel.addEventListener("keydown", event => handleEventMenuKeydown(event, eventFilterPanel));
  const closeEventSettings = event => {
    if (!eventSettingsOpen || eventSettingsMenuRoot.contains(event.target) ||
        eventFilterPanelRoot.contains(event.target) || eventSettingsButton.contains(event.target)) return;
    setEventSettingsOpen(false);
  };
  document.addEventListener("click", closeEventSettings);
  const onServerLogNavigation = ({ state } = {}) => {
    if (!active) return;
    if (state?.serverInformationMode === "events") setView("events", { updateUrl: false, focus: false });
    else if (state?.serverInformationMode === "info") setView("info", { updateUrl: false, focus: false });
  };
  window.addEventListener("popstate", onServerLogNavigation);

  const canEditWelcome = () => settingsSupported ? typeof fields?.welcomeMessage === "string" : editable;

  function pendingChanges() {
    const result = settings.read();
    const bannerChanges = hostBanner.read();
    Object.assign(result.changes, bannerChanges.changes);
    Object.assign(result.expected, bannerChanges.expected);
    result.valid = result.valid && bannerChanges.valid;
    if (canEditWelcome() && draft !== expected) {
      result.changes.welcomeMessage = draft;
      result.expected.welcomeMessage = expected;
    }
    return result;
  }

  function updateSave() {
    const { changes, valid, passwordChange } = pendingChanges();
    save.disabled = pending || needsReview || !editable || !valid || (!passwordChange && !Object.keys(changes).length);
  }

  function sync(focus = false) {
    card.hidden = info?.welcomeMessage === undefined && !canEditWelcome();
    edit.hidden = loadingCapabilities || !editable || editing || (!settingsSupported && typeof info?.welcomeMessage !== "string");
    capabilitiesRetry.hidden = editing || !capabilitiesFailed;
    capabilitiesRetry.disabled = loadingCapabilities;
    eventsMode.disabled = editing;
    controls.hidden = !editing;
    properties.hidden = editing;
    settings.section.hidden = !editing || !settingsSupported;
    banner.classList.toggle("is-editing", editing);
    hostBanner.setPending(pending);
    card.dataset.editing = String(editing && canEditWelcome());
    region.dataset.editingText = String(editingText);
    updateSave();
    cancel.disabled = pending;
    reload.hidden = !needsReview;
    reload.disabled = pending;
    region.replaceChildren();
    if (!editingText) {
      const rendered = make("div", "server-welcome-value");
      const message = editing && canEditWelcome() ? draft : info?.welcomeMessage;
      if (message) {
        renderServerWelcome(rendered, message, language, {
          imageResolver: api.resolveServerImage,
        });
      }
      else {
        rendered.textContent = text.empty;
        rendered.classList.add("is-placeholder");
      }
      region.append(rendered);
      if (editing && canEditWelcome()) {
        const openEditor = () => {
          if (pending) return;
          clearTimeout(blurTimer);
          editingText = true;
          sync(true);
        };
        rendered.addEventListener("click", event => {
          if (!event.target.closest("a")) openEditor();
        });
        const pencil = button(text.editWelcome, openEditor, "item_edit", true);
        pencil.className = "server-welcome-edit";
        region.append(pencil);
      }
      return;
    }
    const input = make("textarea");
    input.maxLength = 1024;
    input.value = draft;
    input.placeholder = text.empty;
    input.setAttribute("aria-label", text.editor);
    input.readOnly = pending;
    const resize = () => {
      input.style.height = "auto";
      input.style.height = input.scrollHeight + "px";
    };
    input.addEventListener("input", () => {
      draft = input.value;
      if (!needsReview) status.textContent = "";
      updateSave();
      resize();
    });
    input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || !event.ctrlKey) return;
      event.preventDefault();
      void apply();
    });
    input.addEventListener("blur", () => {
      blurTimer = setTimeout(() => {
        if (!active || !editing || pending || input !== region.querySelector("textarea")) return;
        editingText = false;
        sync();
      }, 100);
    });
    region.append(input);
    updateSave();
    cancel.disabled = pending;
    resize();
    if (focus) input.focus({ preventScroll: true });
  }

  function confirmPasswordChange(change) {
    if (passwordConfirmation) return;
    const question = change.expectedRequired
      ? (change.value ? "Are you sure you want to change the password?" : "Are you sure you want to remove the password?")
      : "Are you sure you want to add a password?";
    const dialog = make("dialog", "server-password-confirm");
    const heading = make("h3", "", text.warning);
    const subtitle = make("p", "", question);
    heading.id = "server-password-warning";
    subtitle.id = "server-password-question";
    dialog.setAttribute("aria-labelledby", heading.id);
    dialog.setAttribute("aria-describedby", subtitle.id);
    const dismiss = button(text.cancel, () => dialog.close(), "item_close");
    dismiss.className = "server-password-confirm-cancel";
    dismiss.autofocus = true;
    const choices = make("div", "server-password-confirm-actions");
    choices.append(button(text.confirm, () => dialog.close("confirm")));
    dialog.append(dismiss, heading, subtitle, choices);
    function position() {
      const anchor = save.getBoundingClientRect();
      const box = dialog.getBoundingClientRect();
      dialog.style.left = Math.max(10, Math.min(anchor.right - box.width, innerWidth - box.width - 10)) + "px";
      dialog.style.top = Math.max(10, Math.min(anchor.bottom, innerHeight - box.height - 10)) + "px";
    }
    dialog.addEventListener("keydown", event => {
      if (event.key === "Escape") event.stopPropagation();
    });
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const { top, right, bottom, left } = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    });
    dialog.addEventListener("close", () => {
      window.removeEventListener("resize", position);
      passwordConfirmation = undefined;
      dialog.remove();
      if (!active) return;
      save.focus({ preventScroll: true });
      if (dialog.returnValue === "confirm") void apply(true);
    }, { once: true });
    passwordConfirmation = dialog;
    panel.append(dialog);
    dialog.showModal();
    position();
    window.addEventListener("resize", position);
  }

  async function apply(passwordConfirmed = false) {
    if (!editing || save.disabled || passwordConfirmation) return;
    const changeSet = pendingChanges();
    if (changeSet.passwordChange && !passwordConfirmed) {
      confirmPasswordChange(changeSet.passwordChange);
      return;
    }
    pending = true;
    backButton.disabled = true;
    clearTimeout(blurTimer);
    status.textContent = text.saving;
    const input = region.querySelector("textarea");
    if (input) input.readOnly = true;
    cancel.disabled = save.disabled = true;
    settings.setPending(true);
    hostBanner.setPending(true);
    try {
      const result = settingsSupported ? await api.saveServerSettings(changeSet.changes, changeSet.expected, changeSet.passwordChange)
        : await api.saveServerWelcome(draft, expected);
      if (!active) return;
      if (result.error) {
        const serverMessage = typeof result.message === "string" ? result.message.trim() : "";
        if (Number.isFinite(result.code) && typeof api.notifyServerError === "function") {
          api.notifyServerError(
            serverMessage || result.error,
            result.code,
            result.extraMessage,
            result.failedProperties,
          );
        }
        if (result.error === "denied" && !settingsSupported) editable = false;
        settings.forgetPassword();
        settings.start(fields ?? {}, passwordState);
        draft = expected = fields?.welcomeMessage ?? info?.welcomeMessage ?? "";
        editing = false;
        editingText = false;
        needsReview = false;
        hostBanner.endEditing(settingsSupported ? fields ?? {} : info ?? {});
        status.textContent = "";
        sync();
        edit.focus({ preventScroll: true });
        return;
      }
      if (!settingsSupported && (!info || info.welcomeMessage === expected || info.welcomeMessage === undefined)) {
        info = { ...info, welcomeMessage: result.value ?? draft };
      }
      if (settingsSupported) {
        fields = { ...fields, ...result.fields };
        if (result.defaultGroups !== undefined) settings.setDefaultGroups(result.defaultGroups);
      }
      settings.forgetPassword();
      api.announceWelcomeSaved();
      editing = false;
      editingText = false;
      hostBanner.endEditing(settingsSupported ? fields ?? {} : info ?? {});
      status.textContent = "";
      sync();
      edit.focus({ preventScroll: true });
      if (changeSet.passwordChange) void loadCapabilities();
    } finally {
      pending = false;
      settings.setPending(false);
      hostBanner.setPending(false);
      backButton.disabled = false;
      if (active && editing) {
        if (input) input.readOnly = false;
        cancel.disabled = false;
        updateSave();
        reload.hidden = !needsReview;
      }
    }
  }

  async function reloadWelcome() {
    if (!editing || pending || !needsReview) return;
    pending = true;
    backButton.disabled = true;
    cancel.disabled = reload.disabled = true;
    settings.setPending(true);
    hostBanner.setPending(true);
    try {
      const result = settingsSupported ? await api.readServerSettings() : await api.readCurrentServerWelcome();
      if (!active) return;
      if (settingsSupported) {
        if (!result.fields) {
          status.textContent = text.settingsUnavailable;
          return;
        }
        fields = result.fields;
        passwordState = result.password;
        const discardedGroupDraft = settings.start(fields, passwordState, true, result.defaultGroups ?? {});
        hostBanner.beginEditing(fields, {
          editable: hasHostBannerPermission(fields),
        });
        if (!canEditWelcome()) editingText = false;
        else {
          if (draft === expected) draft = fields.welcomeMessage;
          expected = fields.welcomeMessage;
        }
        editable = Boolean(passwordState || Object.keys(fields).length);
        needsReview = false;
        status.textContent = discardedGroupDraft ? text.groupDraftUnavailable : "";
        return;
      }
      if (typeof result.value !== "string") {
        status.textContent = text.reloadFailed;
        return;
      }
      info = { ...info, welcomeMessage: result.value };
      expected = result.value;
      needsReview = false;
      status.textContent = text.reloaded;
    } finally {
      pending = false;
      settings.setPending(false);
      hostBanner.setPending(false);
      backButton.disabled = false;
      if (active) sync(editingText);
    }
  }

  function update(value) {
    info = value;
    hostBanner.update(value ?? {});
    title.textContent = info?.name || fallback;
    if (!editing) {
      if (fields && value) {
        for (const key of Object.keys(fields)) {
          if (value[key] !== undefined) fields[key] = value[key];
        }
      }
      sync();
    }
    updateFacts(value);
  }

  function back() {
    if (pending) return;
    if (passwordConfirmation) return;
    if (editingText) {
      clearTimeout(blurTimer);
      editingText = false;
      sync();
      region.querySelector("button")?.focus({ preventScroll: true });
    } else if (editing) cancel.click();
    else close();
  }

  async function loadCapabilities() {
    if (loadingCapabilities || editing) return;
    if (!settingsAdvertised && !api.canOpenServerWelcome()) return;
    loadingCapabilities = true;
    sync();
    capabilitiesFailed = false;
    try {
      if (settingsAdvertised) {
        const result = await api.readServerSettings();
        if (!active) return;
        settingsSupported = Boolean(result.fields);
        capabilitiesFailed = !settingsSupported;
        if (settingsSupported) {
          fields = result.fields;
          passwordState = result.password;
          settings.setDefaultGroups(result.defaultGroups);
          editable = Boolean(passwordState || Object.keys(fields).length);
          return;
        }
        fields = undefined;
        passwordState = undefined;
      }
      if (!api.canOpenServerWelcome()) return;
      const result = await api.readServerWelcomeCapability();
      if (!active) return;
      editable = result.editable === true;
      capabilitiesFailed ||= Boolean(result.error);
      if (editable && typeof info?.welcomeMessage !== "string") {
        const { value } = await api.readCurrentServerWelcome();
        if (!active) return;
        if (typeof info?.welcomeMessage === "string") return;
        if (typeof value === "string") info = { ...info, welcomeMessage: value };
        else capabilitiesFailed = true;
      }
    } finally {
      loadingCapabilities = false;
      if (active) {
        status.textContent = capabilitiesFailed ? text.settingsLoadFailed : "";
        sync();
      }
    }
  }

  return {
    body,
    controls,
    start(value, name) {
      fallback = name;
      update(value);
      const wantsServerLog = new URLSearchParams(location.search).get("mode")?.split(",").includes("ServerLog");
      if (wantsServerLog) setView("events", { updateUrl: false, focus: false });
      else heading.focus({ preventScroll: true });
      void loadCapabilities();
    },
    update,
    mode() {
      return activeView === "events" ? "ServerLog" : "info";
    },
    setMode(mode, options = {}) {
      setView(mode === "ServerLog" || mode === "events" ? "events" : "info", options);
      return activeView === "events" ? "ServerLog" : "info";
    },
    back,
    dispose() {
      active = false;
      passwordConfirmation?.close();
      settings.forgetPassword();
      hostBanner.dispose();
      clearTimeout(blurTimer);
      clearTimeout(eventPageClampTimer);
      stopEventPageHold();
      eventPageSizePicker.destroy();
      window.removeEventListener("tsweb-server-event", onServerEvent);
      window.removeEventListener("popstate", onServerLogNavigation);
      window.removeEventListener("pointerup", onWindowEventPagePointerEnd, true);
      window.removeEventListener("pointercancel", onWindowEventPagePointerEnd, true);
      document.removeEventListener("click", closeEventSettings);
    },
  };
}
