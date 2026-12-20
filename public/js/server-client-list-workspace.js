import { createPageSizePicker } from "./server-page-size-picker.js";
import { createClientListNumberInput } from "./client-list-number-input.js";
import { renderParsedText } from "./markdown-help.js";
import {
  CLIENT_LIST_PAGE_SIZES,
  DEFAULT_CLIENT_LIST_PAGE_SIZE,
  clientListCopyText,
  clientListHasHomebase,
  clientListOffsetAfterLimitChange,
  clientListPageLabel,
} from "./server-client-list-state.js";

const copy = {
  en: {
    title: "Client List",
    back: "Back",
    nickname: "Nickname",
    uid: "UID",
    search: "Search",
    refresh: "Refresh",
    empty: "No results",
    loading: "Loading clients",
    descriptionEmpty: "No client description",
    firstConnected: "First Connection",
    lastConnected: "Last connection",
    homebase: "Homebase since",
    totalConnections: "Total Connections",
    ip: "IP",
    first: "First page",
    previous: "Previous page",
    next: "Next page",
    last: "Last page",
    perPage: "Entries per page",
    page: "Showing entries {start} to {end} of {total}",
    denied: "You do not have permission to view the client list.",
    unavailable: "Failed to request clients from the server: {msg}",
    delete: "Delete Client",
    deleteTitle: "Remove from database",
    deleteWarning: "Are you sure you want to remove {user} from the database? This cannot be undone.",
    deleteSuccess: "{user} has been removed from the server database.",
    deleteError: "Failed to remove {user} from the server database: {msg}",
    ban: "Ban",
    banTitle: "Ban from Server",
    banReason: "Reason",
    banDuration: "Duration",
    banPermanent: "Permanent",
    banSeconds: "Seconds",
    banMinutes: "Minutes",
    banHours: "Hours",
    banDays: "Days",
    banWeeks: "Weeks",
    banMonths: "Months",
    banYears: "Years",
    banDetail: "Ban the user from this TeamSpeak Server for the duration you specify.",
    banSuccess: "{user} has been banned",
    banError: "Failed to ban {user}: {msg}",
    removeServerAvatar: "Remove Server Avatar",
    removeServerAvatarTitle: "Remove Server Avatar",
    removeServerAvatarWarning: "Are you sure you want to remove {user}'s avatar? This cannot be undone.",
    removeServerAvatarUnsupported: "TeamSpeak 3 does not expose server avatar deletion through its client protocol.",
    chooseClientIcon: "Choose Client Icon",
    clientPermissions: "Client Permissions",
    cancel: "Cancel",
    confirm: "Confirm",
    copySection: "Copy Information",
    copyAll: "Copy Client Information",
    copyUid: "Copy UID",
    copyIp: "Copy last IP",
    copied: "Copied to clipboard",
    copyFailed: "Could not copy to clipboard",
    refreshCooldown: "Refresh is available again in {seconds} seconds",
    homebaseRemoveUnsupported: "TeamSpeak 3 does not expose Homebase removal through its client protocol.",
  },
  zh: {
    title: "客户端列表",
    back: "返回",
    nickname: "昵称",
    uid: "UID",
    search: "搜索",
    refresh: "刷新",
    empty: "无结果",
    loading: "正在加载客户端",
    descriptionEmpty: "没有客户端描述",
    firstConnected: "首次连接",
    lastConnected: "上次连接",
    homebase: "Homebase 自",
    totalConnections: "总连接数",
    ip: "IP",
    first: "第一页",
    previous: "上一页",
    next: "下一页",
    last: "最后一页",
    perPage: "每页条数",
    page: "显示 {start} 到 {end} 共 {total} 个条目",
    denied: "您没有查看客户端列表的权限。",
    unavailable: "无法向服务器请求客户端：{msg}",
    delete: "从数据库中移除",
    deleteTitle: "从数据库中移除",
    deleteWarning: "您确定要从数据库中移除 {user} 吗？此操作无法撤消。",
    deleteSuccess: "{user} 已从服务器数据库中移除。",
    deleteError: "无法从服务器数据库中移除 {user}：{msg}",
    ban: "封禁",
    banTitle: "从服务器封禁",
    banReason: "原因",
    banDuration: "持续时间",
    banPermanent: "永久",
    banSeconds: "秒",
    banMinutes: "分钟",
    banHours: "小时",
    banDays: "天",
    banWeeks: "周",
    banMonths: "月",
    banYears: "年",
    banDetail: "按指定时长从该 TeamSpeak 服务器封禁此用户。",
    banSuccess: "{user} 已被封禁",
    banError: "无法封禁 {user}：{msg}",
    removeServerAvatar: "移除服务器头像",
    removeServerAvatarTitle: "移除服务器头像",
    removeServerAvatarWarning: "要移除 {user} 的服务器头像吗？此操作无法撤消！",
    removeServerAvatarUnsupported: "TeamSpeak 3 客户端协议不提供服务器头像删除接口。",
    chooseClientIcon: "选择客户端图标",
    clientPermissions: "客户端权限",
    cancel: "取消",
    confirm: "确认",
    copySection: "复制信息",
    copyAll: "复制客户端信息",
    copyUid: "复制 UID",
    copyIp: "复制上次 IP",
    copied: "已复制到剪贴板",
    copyFailed: "无法复制到剪贴板",
    refreshCooldown: "刷新将在 {seconds} 秒后可用",
    homebaseRemoveUnsupported: "TeamSpeak 3 客户端协议不提供 Homebase 删除接口。",
  },
};

const localeFor = language => language === "zh" ? "zh-CN" : "en";

function plainText(value) {
  const source = String(value ?? "");
  if (!source.includes("&") && !source.includes("<")) return source;
  const template = document.createElement("template");
  template.innerHTML = source;
  return template.content.textContent ?? "";
}

function format(template, values) {
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : match);
}

export function createServerClientListWorkspace({
  panel, api, menuIcon, close, openMenu, openPermissions, chooseClientIcon,
}) {
  const language = api.language();
  const text = copy[language] ?? copy.en;
  const locale = localeFor(language);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });
  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const iconButton = (label, glyph, action, className = "") => {
    const node = element("button", `${className} tsv-action`.trim());
    node.type = "button";
    node.title = label;
    node.setAttribute("aria-label", label);
    node.append(menuIcon(glyph));
    node.addEventListener("click", action);
    return node;
  };

  let capabilities = {
    list: false,
    search: false,
    details: false,
    deleteDatabase: false,
    banCreate: false,
    maxBanDuration: 0,
    manageIcons: false,
    clientPermissions: false,
    homebaseList: false,
    homebaseManage: false,
  };
  let rows = [];
  let total = 0;
  let offset = 0;
  let limit = DEFAULT_CLIENT_LIST_PAGE_SIZE;
  let query = "";
  let searchBy = "nickname";
  let searchRows;
  let loading = false;
  let disposed = false;
  let requestRevision = 0;
  let refreshReadyAt = 0;
  let syncingPagination = false;
  let pendingPageSizeOffset;
  let emptyMessage = text.empty;
  let refreshTimer;
  let confirmation;
  let banDialog;
  const expanded = new Set();

  const root = element("div", "tsv-view tsv-client-list");
  const sticky = element(
    "div",
    "ts-sticky-bar ts-bar-background tsv-header-safe-area ts-scrolled-to-top",
  );
  const navigation = element(
    "div",
    "tsv-navigation-bar tsv-readability tsv-bar tsv-no-padding",
  );

  const titleItem = element("div", "tsv-bar-item tsv-no-padding client-list-title-item");
  const titleCell = element("li", "tsv-item");
  const titleContainer = element("div", "tsv-item-container");
  const titleContent = element("div", "tsv-item-content");
  const titleIconContainer = element("div", "icon-container");
  const titleIcon = menuIcon("groups");
  titleIcon.classList.add("tsv-icon-primary");
  titleIconContainer.append(titleIcon);
  const title = element("div", "tsv-item-text tsv-flex-grow");
  const titleText = element("div", "tsv-text-truncate", text.title);
  title.append(titleText);
  titleContent.append(titleIconContainer, title);
  const titleHighlight = element("div", "tsv-item-highlight");
  titleContainer.append(titleContent, titleHighlight);
  titleCell.append(titleContainer);
  titleItem.append(titleCell);

  const navigationActions = element(
    "div",
    "tsv-flex tsv-flex-wrap tsv-nav-actions client-list-nav-actions",
  );

  const searchByItem = element("div", "tsv-bar-item client-list-search-by-item");
  const searchByControl = element(
    "div",
    "ts-segmented-control tsv-segmented-control client-list-search-by",
  );
  searchByControl.dataset.preset = "dropdown";
  searchByControl.setAttribute("role", "group");
  searchByControl.setAttribute(
    "aria-label",
    language === "zh" ? "搜索范围" : "Search by",
  );
  const searchByCurrent = element(
    "div",
    "tsv-segmented-button tsv-action active tsv-segmented-control-current client-list-search-by-current",
  );
  searchByCurrent.tabIndex = 0;
  searchByCurrent.setAttribute("role", "button");
  searchByCurrent.setAttribute("aria-haspopup", "menu");
  const searchByCurrentText = element("span", "client-list-search-by-current-text", text.nickname);
  searchByCurrent.append(searchByCurrentText);
  const searchByReveal = element(
    "div",
    "tsv-segmented-button tsv-action tsv-segment-control-reveal client-list-search-by-reveal",
  );
  searchByReveal.tabIndex = 0;
  searchByReveal.setAttribute("role", "button");
  searchByReveal.setAttribute("aria-label", language === "zh" ? "选择搜索范围" : "Choose search scope");
  searchByReveal.setAttribute("aria-haspopup", "menu");
  searchByReveal.append(menuIcon("item_expand"));
  const searchByOptions = [
    ["nickname", text.nickname],
    ["uid", text.uid],
  ];
  searchByControl.append(searchByCurrent, searchByReveal);
  searchByItem.append(searchByControl);

  const searchItem = element("div", "tsv-bar-item client-list-search-item");
  const searchBox = element("div", "ts-text-input-box client-list-search");
  const searchBoxInner = element("div", "ts-text-input-box-inner");
  const searchWrapper = element("div", "ts-input-wrapper");
  const searchAddon = element("div", "ts-input-addon addon-left");
  searchAddon.append(menuIcon("search"));
  const searchInput = element("input", "ts-input has-addon-left");
  searchInput.type = "search";
  searchInput.placeholder = text.search;
  searchInput.autocomplete = "off";
  searchInput.spellcheck = false;
  searchInput.setAttribute("aria-label", text.search);
  searchWrapper.append(searchAddon, searchInput);
  searchBoxInner.append(searchWrapper);
  searchBox.append(searchBoxInner);
  searchItem.append(searchBox);

  const refresh = element(
    "div",
    "tsv-bar-item tsv-action tinted tsv-action-subtle client-list-refresh",
  );
  refresh.tabIndex = 0;
  refresh.setAttribute("role", "button");
  refresh.setAttribute("aria-label", text.refresh);
  refresh.title = text.refresh;
  refresh.append(menuIcon("refresh"));
  refresh.addEventListener("click", () => void refreshList());
  refresh.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    void refreshList();
  });

  navigationActions.append(searchByItem, searchItem, refresh);
  navigation.append(titleItem, element("div", "tsv-flex-grow"), navigationActions);
  sticky.append(navigation);

  const body = element("div", "tsv-view tsv-body tsv-clearance tsv-scroll-area client-list-body");
  const readability = element("div", "tsv-readability");
  const list = element("div", "clientlist-entries");
  readability.append(list);
  body.append(readability);

  const status = element("div", "client-list-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.hidden = true;

  const footer = element("div", "tsv-footer transparent client-list-footer");
  const footerBar = element("div", "tsv-bar");
  const rangeLabel = element("div", "tsv-bar-item tsv-font-subtitle tsv-truncate");
  const pager = element(
    "div",
    "tsv-bar-item client-list-pagination ts-pagination-container",
  );
  const pageNavigation = element(
    "div",
    "client-list-page-navigation",
  );
  const pagePicker = element("div", "client-list-page-size");
  const pageNumberInput = createClientListNumberInput({
    minimum: 1,
    maximum: 1,
    value: 1,
    createIcon: menuIcon,
    onValueChanged(page) {
      if (syncingPagination) return;
      if (!page || page === Math.floor(offset / limit) + 1) return;
      void navigateToPage(page);
    },
  });
  pageNumberInput.input.classList.add("client-list-page-input");
  pageNumberInput.input.setAttribute(
    "aria-label",
    language === "zh" ? "当前页" : "Current page",
  );
  pageNavigation.append(pageNumberInput.element);
  pager.append(pageNavigation, pagePicker);
  footerBar.append(rangeLabel, pager);
  footer.append(footerBar);
  root.append(sticky, body, status, footer);

  const pageSizePicker = createPageSizePicker({
    host: pagePicker,
    value: limit,
    options: CLIENT_LIST_PAGE_SIZES,
    label: text.perPage,
    async onChange(nextLimit, previousLimit) {
      const nextOffset = clientListOffsetAfterLimitChange(offset, previousLimit, nextLimit, total);
      limit = nextLimit;
      if (loading) {
        pendingPageSizeOffset = nextOffset;
        updateFooter();
        return;
      }
      await load(nextOffset);
    },
  });

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function notify(message, tag = "client-list") {
    if (!message) return;
    showStatus(message);
    api.notify?.(message, tag);
  }

  function openSearchByMenu(event) {
    const actions = searchByOptions
      .filter(([value]) => value !== searchBy)
      .map(([value]) => [value, () => selectSearchBy(value)]);
    openMenu(event, "", "client-list-search", actions);
  }

  function updateSearchBySelection() {
    const selected = searchByOptions.find(([value]) => value === searchBy) ?? searchByOptions[0];
    searchByCurrentText.textContent = selected[1];
    searchByCurrent.setAttribute("aria-label", selected[1]);
  }

  function selectSearchBy(value) {
    searchBy = value === "uid" ? "uid" : "nickname";
    searchRows = undefined;
    updateSearchBySelection();
    searchByCurrent.focus({ preventScroll: true });
  }

  function setLoading(next) {
    loading = next;
    root.setAttribute("aria-busy", String(next));
    updateFooter();
  }

  function updateFooter() {
    const values = clientListPageLabel(offset, limit, total);
    rangeLabel.textContent = format(text.page, values);
    const page = Math.floor(offset / limit) + 1;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    pageNavigation.hidden = totalPages <= 1;
    syncingPagination = true;
    pageNumberInput.setBounds({
      minimum: 1,
      maximum: totalPages,
      value: Math.min(page, totalPages),
    });
    syncingPagination = false;
    pageNavigation.inert = loading;
    pageNavigation.setAttribute("aria-busy", String(loading));
    pageNumberInput.element.classList.toggle("tsv-is-disabled", loading);
    footer.classList.toggle("tsv-is-disabled", total <= 0);
  }

  async function navigateToPage(page) {
    if (loading) return;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const targetPage = Math.max(1, Math.min(totalPages, Math.floor(page) || 1));
    await load((targetPage - 1) * limit);
  }

  function requestMenu(event, client) {
    if (!openMenu) return;
    const actions = [];
    if (capabilities.banCreate && client.canBan === true) {
      actions.push(["ban", () => openBanDialog(client, event.currentTarget)]);
    }
    actions.push(["delete", () => confirmDeleteClient(client, event.currentTarget)]);
    actions.push(["removeServerAvatar", () => confirmRemoveServerAvatar(client, event.currentTarget)]);
    if (clientListHasHomebase(client) && capabilities.homebaseManage) {
      actions.push(["removeFromHomebase", () => {
        if (typeof api.removeClientFromHomebase === "function") {
          void api.removeClientFromHomebase(clientTarget(client)).then(result => {
            if (result?.error) notify(result.error);
            else notify(language === "zh" ? "已从 Homebase 移除。" : "Removed from Homebase.");
          }).catch(error => {
            notify(error instanceof Error ? error.message : String(error));
          });
          return;
        }
        notify(text.homebaseRemoveUnsupported);
      }]);
    }
    if (capabilities.manageIcons && chooseClientIcon) {
      actions.push(["chooseClientIcon", () => {
        showStatus("");
        void chooseClientIcon(
          event.currentTarget,
          clientTarget(client),
          Number(client.iconId) >>> 0,
        ).then(result => {
          if (result?.error) notify(result.error);
        }).catch(error => {
          notify(error instanceof Error ? error.message : String(error));
        });
      }]);
    }
    if (capabilities.clientPermissions && openPermissions) {
      actions.push(["clientPermissions", () => openPermissions(
        clientTarget(client),
        clientDisplayName(client),
      )]);
    }
    const copyRows = [
      ["copyAll", () => void copyClient(client, "all")],
      ["copyUid", () => void copyClient(client, "uid")],
      ["copyIp", () => void copyClient(client, "ip")],
    ];
    openMenu(event, "", "client-list", actions, [[
      "copySection", copyRows,
    ]], true);
  }

  function clientTarget(client) {
    return {
      kind: "clientDatabase",
      databaseId: String(client.id),
      ...(plainText(client.uid) ? { uid: plainText(client.uid) } : {}),
      nickname: clientDisplayName(client),
    };
  }

  function clientDisplayName(client) {
    return plainText(client.lastNickname) || text.nickname;
  }

  async function copyText(value) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const input = element("textarea", "client-list-clipboard");
        input.value = value;
        document.body.append(input);
        input.select();
        if (!document.execCommand("copy")) throw new Error("copy failed");
        input.remove();
      }
      showStatus(text.copied);
    } catch {
      notify(text.copyFailed);
    }
  }

  function copyClient(client, kind) {
    if (kind === "uid") return copyText(plainText(client.uid));
    if (kind === "ip") return copyText(plainText(client.ip));
    return copyText(clientListCopyText({
      ...client,
      lastNickname: plainText(client.lastNickname),
      uid: plainText(client.uid),
      ip: plainText(client.ip),
    }, {
      nickname: text.nickname,
      uid: text.uid,
      ip: text.ip,
      firstConnected: text.firstConnected,
      lastConnected: text.lastConnected,
      homebase: text.homebase,
      totalConnections: text.totalConnections,
      formatDate: value => date.format(new Date(Number(value) * 1000)),
    }));
  }

  function openBanDialog(client, trigger) {
    if (loading || confirmation?.open || banDialog?.open || typeof api.serverBans !== "function") return;
    const dialog = element("dialog", "client-list-confirm client-list-ban");
    const form = element("form");
    const user = clientDisplayName(client);
    const heading = element("h2", "", format(language === "zh" ? "封禁 {user}" : "Ban {user}", { user }));
    heading.id = "client-list-ban-title";
    const information = element("p", "client-list-ban-information", text.banDetail);
    const durationLabel = element("label", "", text.banDuration);
    const durationFields = element("span", "client-list-ban-duration-fields");
    const durationAmount = element("input");
    durationAmount.name = "duration-amount";
    durationAmount.type = "text";
    durationAmount.inputMode = "numeric";
    durationAmount.autocomplete = "off";
    durationAmount.value = "1";
    durationAmount.placeholder = language === "zh" ? "时长" : "Length";
    const durationUnit = element("select");
    durationUnit.name = "duration-unit";
    const choices = [
      [1, text.banSeconds],
      [60, text.banMinutes],
      [3600, text.banHours],
      [86400, text.banDays],
      [604800, text.banWeeks],
      [2592000, text.banMonths],
      [31536000, text.banYears],
      [0, text.banPermanent],
    ];
    for (const [seconds, label] of choices) {
      const option = element("option", "", label);
      option.value = String(seconds);
      durationUnit.append(option);
    }
    durationUnit.value = "60";
    durationFields.append(durationAmount, durationUnit);
    durationLabel.append(durationFields);
    const reasonLabel = element("label", "", text.banReason);
    const reason = element("input");
    reason.name = "reason";
    reason.autocomplete = "off";
    reason.maxLength = 80;
    reason.placeholder = text.banReason;
    reasonLabel.append(reason);
    const error = element("p", "client-list-ban-error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const actions = element("footer");
    const cancel = element("button", "client-list-confirm-cancel", text.cancel);
    cancel.type = "button";
    cancel.addEventListener("click", () => dialog.close("cancel"));
    const accept = element("button", "client-list-confirm-accept", text.confirm);
    accept.type = "submit";
    actions.append(cancel, accept);
    form.append(heading, information, durationLabel, reasonLabel, error, actions);
    dialog.append(form);
    dialog.setAttribute("aria-labelledby", heading.id);
    banDialog = dialog;
    root.append(dialog);
    dialog.addEventListener("close", () => {
      banDialog = undefined;
      dialog.remove();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    const updateAccept = () => {
      const amount = Number(durationAmount.value);
      const permanent = durationUnit.value === "0";
      accept.disabled = !permanent && (!durationAmount.value.trim() || !Number.isFinite(amount) || amount <= 0);
    };
    durationAmount.addEventListener("input", updateAccept);
    durationUnit.addEventListener("change", updateAccept);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (accept.disabled) return;
      accept.disabled = true;
      cancel.disabled = true;
      error.hidden = true;
      const amount = Number(durationAmount.value);
      const multiplier = Number(durationUnit.value);
      const duration = multiplier === 0 ? 0 : amount * multiplier;
      if (!Number.isSafeInteger(duration) || duration < 0) {
        accept.disabled = false;
        cancel.disabled = false;
        error.textContent = format(text.banError, {
          user,
          msg: language === "zh" ? "无效的封禁时长" : "Invalid ban duration",
        });
        error.hidden = false;
        return;
      }
      void api.serverBans({
        action: "create",
        fields: {
          name: clientDisplayName(client),
          ip: plainText(client.ip),
          myTsId: "",
          uid: plainText(client.uid),
          reason: reason.value,
          duration,
        },
      }).then(result => {
        if (!dialog.open || !dialog.isConnected) return;
        if (result?.error) {
          accept.disabled = false;
          cancel.disabled = false;
          error.textContent = format(text.banError, { user, msg: result.error });
          error.hidden = false;
          return;
        }
        dialog.close("confirm");
        notify(format(text.banSuccess, { user }));
        searchRows = undefined;
        void load(offset, { preserveQuery: Boolean(query) });
      });
    });
    dialog.showModal();
    updateAccept();
    durationAmount.focus();
    durationAmount.select();
  }

  function confirmRemoveServerAvatar(client, trigger) {
    if (loading || confirmation || typeof api.serverBans !== "function") return;
    const dialog = element("dialog", "client-list-confirm client-list-avatar-confirm");
    const form = element("form");
    form.method = "dialog";
    const user = clientDisplayName(client);
    const heading = element("h2", "", text.removeServerAvatarTitle);
    heading.id = "client-list-avatar-title";
    const warning = element("p", "", format(text.removeServerAvatarWarning, { user }));
    warning.id = "client-list-avatar-warning";
    const actions = element("footer");
    const cancel = element("button", "client-list-confirm-cancel", text.cancel);
    cancel.type = "button";
    cancel.addEventListener("click", () => dialog.close("cancel"));
    const accept = element("button", "client-list-confirm-accept client-list-confirm-destructive", text.confirm);
    accept.type = "submit";
    accept.value = "confirm";
    actions.append(cancel, accept);
    form.append(heading, warning, actions);
    dialog.append(form);
    dialog.setAttribute("aria-labelledby", heading.id);
    dialog.setAttribute("aria-describedby", warning.id);
    confirmation = dialog;
    root.append(dialog);
    dialog.addEventListener("close", () => {
      confirmation = undefined;
      dialog.remove();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      if (dialog.returnValue === "confirm") notify(text.removeServerAvatarUnsupported);
    }, { once: true });
    dialog.showModal();
    accept.focus();
  }

  function confirmDeleteClient(client, trigger) {
    if (loading || confirmation || typeof api.deleteServerClient !== "function") return;
    const dialog = element("dialog", "client-list-confirm");
    const form = element("form");
    form.method = "dialog";
    const user = plainText(client.lastNickname) || text.nickname;
    const heading = element("h2", "", text.deleteTitle);
    heading.id = "client-list-confirm-title";
    const warning = element("p", "", format(text.deleteWarning, { user }));
    warning.id = "client-list-confirm-warning";
    const actions = element("footer");
    const cancel = element("button", "client-list-confirm-cancel", text.cancel);
    cancel.type = "button";
    cancel.addEventListener("click", () => dialog.close("cancel"));
    const accept = element("button", "client-list-confirm-accept", text.confirm);
    accept.type = "submit";
    accept.value = "confirm";
    actions.append(cancel, accept);
    form.append(heading, warning, actions);
    dialog.append(form);
    dialog.setAttribute("aria-labelledby", heading.id);
    dialog.setAttribute("aria-describedby", warning.id);
    confirmation = dialog;
    root.append(dialog);
    dialog.addEventListener("close", () => {
      confirmation = undefined;
      dialog.remove();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      if (dialog.returnValue === "confirm") void deleteClient(client);
    }, { once: true });
    dialog.showModal();
    accept.focus();
  }

  async function deleteClient(client) {
    if (loading || typeof api.deleteServerClient !== "function") return;
    setLoading(true);
    showStatus(text.loading);
    try {
      const result = await api.deleteServerClient({ id: client.id });
      if (disposed) return;
      if (result?.error) {
        notify(format(text.deleteError, {
          user: plainText(client.lastNickname) || text.nickname,
          msg: result.error,
        }));
        return;
      }
      notify(format(text.deleteSuccess, {
        user: plainText(client.lastNickname) || text.nickname,
      }));
      const previousOffset = rows.length === 1 && offset > 0 ? offset - limit : offset;
      searchRows = undefined;
      await load(previousOffset);
    } finally {
      if (!disposed) setLoading(false);
    }
  }

  function extraRows(client) {
    const values = [
      ...(client.created ? [[text.firstConnected, date.format(new Date(client.created * 1000))]] : []),
      [text.lastConnected, date.format(new Date(client.lastConnected * 1000))],
      [text.totalConnections, String(client.totalConnections)],
      ...(client.homebaseSince
        ? [[text.homebase, date.format(new Date(client.homebaseSince * 1000))]]
        : []),
      [text.uid, plainText(client.uid)],
    ];
    if (client.ip) values.push([text.ip, plainText(client.ip)]);
    return values;
  }

  function renderRows(refocus = false) {
    const focusedId = refocus && document.activeElement?.dataset?.clientId;
    list.replaceChildren();
    list.classList.toggle("hasNav", total > 0);
    if (!rows.length) {
      const empty = element("li", "tsv-item no-bans tsv-is-disabled");
      const container = element("div", "tsv-item-container");
      const content = element("div", "tsv-item-content");
      const iconContainer = element("div", "icon-container");
      const icon = menuIcon("empty");
      icon.classList.add("tsv-icon-primary");
      iconContainer.append(icon);
      const emptyText = element("div", "tsv-item-text tsv-flex-grow");
      emptyText.append(element("div", "tsv-text-truncate", emptyMessage));
      content.append(iconContainer, emptyText);
      container.append(content);
      empty.append(container);
      list.append(empty);
    } else {
      for (const client of rows) {
        const row = element(
          "li",
          "tsv-item tsv-item-active-secondary client-list-entry",
        );
        row.dataset.clientId = client.id;
        row.classList.toggle("active", clientListHasHomebase(client));
        row.setAttribute("aria-expanded", String(expanded.has(client.id)));
        row.tabIndex = 0;
        const container = element(
          "div",
          "tsv-item-container tsv-action tsv-item-multiline client-list-entry-container",
        );
        const primary = element("div", "tsv-item-content tsv-item-content-primary");
        const avatar = element("div", "icon-container");
        const avatarIcon = menuIcon("contacts");
        avatarIcon.classList.add("tsv-icon-primary");
        avatar.append(avatarIcon);
        const summary = element("div", "tsv-item-text tsv-flex-grow");
        summary.append(
          element(
            "div",
            "tsv-text-truncate client-list-entry-name",
            plainText(client.lastNickname) || text.nickname,
          ),
        );
        primary.append(avatar, summary);
        const additional = element("div", "tsv-item-content");
        const additionalText = element(
          "div",
          "tsv-item-text-additional tsv-text-truncate client-list-entry-description",
        );
        const description = element("span", "parsed-text-render");
        renderParsedText(
          description,
          plainText(client.description) || text.descriptionEmpty,
          {
            language,
            links: true,
            autolink: true,
            linkTarget: "_blank",
            offlinePreview: false,
            preserveEmptyParagraphs: false,
          },
        );
        additionalText.append(description);
        additional.append(additionalText);
        container.append(primary, additional);
        const details = [];
        for (const [label, value] of extraRows(client)) {
          const detail = element(
            "div",
            "tsv-item-content tsv-item-text-additional tsv-text-truncate client-list-entry-detail",
          );
          detail.hidden = !expanded.has(client.id);
          detail.append(element("span", "", label + ":\u00a0"));
          const parsed = element("span", "parsed-text-render");
          renderParsedText(parsed, plainText(value), {
            language,
            links: true,
            autolink: true,
            linkTarget: "_blank",
            offlinePreview: false,
            preserveEmptyParagraphs: false,
          });
          detail.append(parsed);
          details.push(detail);
          container.append(detail);
        }
        const accessory = element("div", "tsv-item-accessory client-list-entry-accessory");
        if (expanded.has(client.id)) accessory.classList.add("expanded");
        if (capabilities.deleteDatabase && typeof api.deleteServerClient === "function") {
          const remove = iconButton(text.delete, "delete", event => {
            event.stopPropagation();
            confirmDeleteClient(client, event.currentTarget);
          }, "client-list-entry-delete");
          accessory.append(remove);
        }
        const disclosure = element(
          "button",
          "tsv-button tsv-action-subtle tsv-item-subtle chevron-extra-expand client-list-entry-disclosure",
        );
        disclosure.type = "button";
        disclosure.title = language === "zh" ? "显示详情" : "Show details";
        disclosure.setAttribute(
          "aria-label",
          language === "zh" ? "显示详情" : "Show details",
        );
        disclosure.setAttribute("aria-expanded", String(expanded.has(client.id)));
        disclosure.append(menuIcon("item_expand"));
        const toggleExpanded = () => {
          const nextExpanded = !expanded.has(client.id);
          if (nextExpanded) expanded.add(client.id);
          else expanded.delete(client.id);
          row.setAttribute("aria-expanded", String(nextExpanded));
          accessory.classList.toggle("expanded", nextExpanded);
          disclosure.setAttribute("aria-expanded", String(nextExpanded));
          for (const detail of details) detail.hidden = !nextExpanded;
        };
        disclosure.addEventListener("click", event => {
          event.preventDefault();
          event.stopPropagation();
          toggleExpanded();
        });
        accessory.prepend(disclosure);
        const highlight = element("div", "tsv-item-highlight");
        row.append(container, accessory, highlight);
        row.addEventListener("contextmenu", event => requestMenu(event, client));
        row.addEventListener("click", event => {
          if (event.target.closest("a, button")) return;
          toggleExpanded();
        });
        row.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            toggleExpanded();
          } else if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
            requestMenu(event, client);
          }
        });
        list.append(row);
      }
    }
    updateFooter();
    if (focusedId) {
      list.querySelector(`[data-client-id="${CSS.escape(String(focusedId))}"]`)?.focus({ preventScroll: true });
    }
  }

  async function load(nextOffset = offset, { preserveQuery = Boolean(query) } = {}) {
    if (disposed) return;
    const revision = ++requestRevision;
    const normalizedOffset = Math.max(0, Number(nextOffset) || 0);
    setLoading(true);
    showStatus(text.loading);
    try {
      let result;
      if (preserveQuery && query) {
        if (!searchRows) {
          result = await api.serverClientList({ action: "search", query, by: searchBy });
          if (!result.error && Array.isArray(result.rows)) searchRows = result.rows;
        } else {
          result = { rows: searchRows, total: searchRows.length };
        }
      } else {
        query = "";
        searchRows = undefined;
        result = await api.serverClientList({ action: "list", offset: normalizedOffset, limit });
      }
      if (disposed || revision !== requestRevision) return;
      capabilities = result.capabilities ?? capabilities;
      if (result.error || !Array.isArray(result.rows)) {
        rows = [];
        total = 0;
        emptyMessage = result.failure === "denied" ? text.denied : text.empty;
        renderRows();
        if (result.failure === "denied") showStatus(text.denied);
        else notify(format(text.unavailable, { msg: result.error || "" }));
        return;
      }
      emptyMessage = text.empty;
      if (!preserveQuery && result.rows.length === 0 && normalizedOffset > 0 && result.total > 0) {
        const lastOffset = Math.floor((result.total - 1) / limit) * limit;
        if (lastOffset < normalizedOffset) return load(lastOffset, { preserveQuery: false });
      }
      if (preserveQuery && query) {
        rows = searchRows ?? result.rows;
        total = 0;
        offset = 0;
      } else {
        rows = result.rows;
        total = Number(result.total) || 0;
        offset = normalizedOffset;
      }
      for (const id of expanded) if (!rows.some(row => row.id === id)) expanded.delete(id);
      showStatus("");
      renderRows(true);
    } catch (error) {
      if (disposed || revision !== requestRevision) return;
      rows = [];
      total = 0;
      renderRows();
      notify(format(text.unavailable, {
        msg: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      if (!disposed && revision === requestRevision) {
        setLoading(false);
        if (pendingPageSizeOffset !== undefined) {
          const nextOffset = pendingPageSizeOffset;
          pendingPageSizeOffset = undefined;
          queueMicrotask(() => {
            if (!disposed) void load(nextOffset);
          });
        }
      }
    }
  }

  async function search() {
    if (loading) return;
    query = searchInput.value;
    searchRows = undefined;
    if (!query) return load(offset, { preserveQuery: false });
    await load(0, { preserveQuery: true });
  }

  async function refreshList() {
    if (loading) return;
    const now = Date.now();
    if (now < refreshReadyAt) {
      showStatus(format(text.refreshCooldown, { seconds: Math.ceil((refreshReadyAt - now) / 1000) }));
      return;
    }
    refreshReadyAt = now + 5000;
    refresh.classList.add("disabled");
    if (query) searchRows = undefined;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refresh.classList.remove("disabled");
    }, 5000);
    await load(query ? 0 : offset, { preserveQuery: Boolean(query) });
  }

  searchByCurrent.addEventListener("click", openSearchByMenu);
  searchByReveal.addEventListener("click", openSearchByMenu);
  for (const control of [searchByCurrent, searchByReveal]) {
    control.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openSearchByMenu(event);
    });
  }
  searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      void search();
      searchInput.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      searchInput.value = "";
      query = "";
      searchRows = undefined;
      void load(offset, { preserveQuery: false });
    }
  });
  body.addEventListener("scroll", () => {
    sticky.classList.toggle("ts-scrolled-to-top", body.scrollTop <= 6);
  }, { passive: true });

  updateSearchBySelection();
  panel.replaceChildren(root);
  renderRows();
  void (async () => {
    await load(0, { preserveQuery: false });
    titleText.focus({ preventScroll: true });
  })().catch(error => {
    if (!disposed) {
      setLoading(false);
      notify(format(text.unavailable, { msg: error instanceof Error ? error.message : String(error) }));
    }
  });

  return {
    start() {
      titleText.focus({ preventScroll: true });
    },
    back() {
      close();
    },
    dispose() {
      disposed = true;
      requestRevision++;
      clearTimeout(refreshTimer);
      if (confirmation?.open) confirmation.close("cancel");
      if (banDialog?.open) banDialog.close("cancel");
      pageNumberInput.destroy();
      pageSizePicker.destroy();
      panel.replaceChildren();
    },
  };
}
