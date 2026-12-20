const copy = {
  en: {
    title: "Banned Users", create: "Create", createTitle: "Create Ban", edit: "Edit Ban", update: "Update",
    clear: "Clear List", delete: "Delete Ban", refresh: "Refresh", back: "Back", cancel: "Cancel", confirm: "Confirm",
    empty: "No bans on this server", loading: "Loading bans", never: "Never",
    name: "Name", ip: "IP Address", myTsId: "myTeamSpeak ID", uid: "Unique Identifier", reason: "Reason",
    regex: "Regular Expression", myTsIdHint: "myTS ID or 'empty' to require a myTeamSpeak account to connect",
    noReason: "No reason", author: "Author", created: "Created", expires: "Expires", enforced: "Enforced",
    duration: "Duration", units: ["Seconds", "Minutes", "Hours", "Days", "Weeks", "Months", "Years", "Permanent"],
    keep: "Base duration on original ban creation", expiry: "Expires at: {expiry}",
    previous: "Previous page", next: "Next page", perPage: "Entries per page", page: "Showing entries {start} to {end} of {total}",
    deletePrompt: "Are you sure you want to delete this ban?",
    clearPrompt: "This will remove ALL bans on this server and cannot be undone!\nAre you sure you want to remove all bans?",
    acknowledge: "I understand", skip: "Do not ask again",
    loadError: "Failed to request bans from server: {msg}",
    createError: "Failed to create ban: {msg}", editError: "Failed to edit ban: {msg}",
    deleteError: "Failed to delete ban: {msg}", clearError: "Failed to delete all bans on the server: {msg}.",
    invalidName: "Please enter a valid regular expression for the name to ban",
    invalidIp: "Please provide a valid IP address or regular expression",
    invalidUid: "Please provide a valid value for the Unique Identifier to ban",
    invalidMyTsId: "Either specify 'empty' or a valid myTeamSpeak ID",
    removedOriginal: "The original ban was removed. You can try creating the replacement again.",
    unknownOutcome: "TeamSpeak did not confirm the change. Return to the list and refresh to check its status before trying again.",
    expiredRetry: "The intended expiry has passed. Choose a new duration before creating the replacement.",
    retryExpiry: "Scheduled expiry: {expiry}. Choose a new duration to change it.",
  },
  zh: {
    title: "封禁的用户", create: "创建", createTitle: "创建封禁", edit: "编辑封禁", update: "更新",
    clear: "清除列表", delete: "删除封禁", refresh: "刷新", back: "返回", cancel: "取消", confirm: "确认",
    empty: "此服务器上没有封禁", loading: "正在加载封禁", never: "从不",
    name: "名称", ip: "IP 地址", myTsId: "myTeamSpeak ID", uid: "唯一标识符", reason: "原因",
    regex: "正则表达式", myTsIdHint: "myTS ID 或“empty”需要 myTeamSpeak 账户才能连接",
    noReason: "无原因", author: "创建者", created: "创建时间", expires: "到期", enforced: "执行次数",
    duration: "持续时间", units: ["秒", "分钟", "小时", "天", "周", "月", "年", "永久"],
    keep: "基于原始封禁创建的持续时间", expiry: "到期时间：{expiry}",
    previous: "上一页", next: "下一页", perPage: "每页条数", page: "第 {start}–{end} 项，共 {total} 项",
    deletePrompt: "您确定要删除此封禁吗？",
    clearPrompt: "这将移除此服务器上的所有封禁，并且无法撤消！\n您确定要移除所有封禁吗？",
    acknowledge: "我已知晓", skip: "不再询问",
    loadError: "无法向服务器请求封禁：{msg}",
    createError: "无法创建封禁：{msg}", editError: "无法编辑封禁：{msg}",
    deleteError: "无法删除封禁：{msg}", clearError: "无法删除该服务器上的所有封禁：{msg}。",
    invalidName: "请输入要封禁的用户名的有效正则表达式", invalidIp: "请提供有效的 IP 地址或正则表达式",
    invalidUid: "请提供要封禁的唯一标识符的有效值", invalidMyTsId: "请指定“empty”或有效的 myTeamSpeak ID",
    removedOriginal: "原封禁已移除，可以重试创建替代规则。",
    unknownOutcome: "TeamSpeak 未确认这项变更。请返回并刷新列表，核对结果后再操作。",
    expiredRetry: "原定到期时间已过。请重新选择持续时间，再创建替代规则。",
    retryExpiry: "原定到期时间：{expiry}。更改持续时间可重新设定。",
  },
};
const durations = [1, 60, 3600, 86400, 604800, 2592000, 31536000, 0];
const identityFields = ["name", "ip", "myTsId", "uid"];
const fields = [...identityFields, "reason"];
const pageSizes = [10, 25, 50, 100, 200];
const localeFor = language => language === "zh" ? "zh-CN" : "en";
const emptyCapabilities = { list: false, create: false, deleteAny: false, deleteOwn: false, maxDuration: 0 };

function plainText(text) {
  if (!text.includes("&") && !text.includes("<")) return text;
  const template = document.createElement("template");
  template.innerHTML = text;
  return template.content.textContent;
}

function isPattern(value) {
  try {
    new RegExp(value);
    return true;
  } catch {
    return false;
  }
}

function validation(values) {
  if (values.myTsId && values.myTsId !== "empty" && !/^[A-Za-z0-9\-/]{44}$/.test(values.myTsId)) return ["myTsId", "invalidMyTsId"];
  if (values.ip && (/[G-Zg-z]/.test(values.ip) || !isPattern(values.ip))) return ["ip", "invalidIp"];
  if (values.uid && values.uid.length !== 28) return ["uid", "invalidUid"];
  if (!isPattern(values.name)) return ["name", "invalidName"];
  return null;
}

export function createServerBansWorkspace({ panel, api, menuIcon, close }) {
  const locale = localeFor(api.language());
  const text = copy[api.language()] ?? copy.en;
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });
  const preciseDates = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" });
  const relative = new Intl.RelativeTimeFormat(locale);
  const status = document.createElement("div");
  status.className = "server-bans-status";
  status.setAttribute("role", "status");
  let capabilities = emptyCapabilities;
  let bans = [];
  let total = 0;
  let limit = 25;
  let offset = 0;
  const expanded = new Set();
  let editor;
  let confirmation;
  let disposed = false;
  let busy = false;
  let requiresRefresh = false;
  let cooldown = 0;
  let refreshTimer;
  let retryTimer;

  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };

  function button(label, run, icon, compact = false, destructive = false) {
    const node = element("button", destructive ? "is-destructive" : "", compact ? undefined : label);
    node.type = "button";
    if (compact) {
      node.title = label;
      node.setAttribute("aria-label", label);
    }
    if (icon) node.prepend(menuIcon(icon));
    if (run) node.addEventListener("click", run);
    return node;
  }

  function heading(title, glyph, run, ...actions) {
    const header = element("header");
    const name = element("h2", "", title);
    name.id = "server-bans-workspace-title";
    name.tabIndex = -1;
    name.prepend(menuIcon(glyph));
    header.append(button(text.back, run, "navigation_back", true), name, ...actions);
    return header;
  }

  function request(operation) {
    return api.serverBans(operation);
  }

  function message(key, error) {
    status.textContent = text[key].replace("{msg}", () => error);
  }

  async function load(nextOffset, refocus = false) {
    const result = await request({ action: "list", offset: nextOffset, limit });
    if (disposed) return;
    if (result.error || !Array.isArray(result.rows)) {
      message("loadError", result.error || text.empty);
      return;
    }
    if (!result.rows.length && nextOffset > 0) {
      const lastPage = Math.floor(Math.max(0, result.total - 1) / limit) * limit;
      if (lastPage < nextOffset) return load(lastPage, refocus);
    }
    capabilities = result.capabilities ?? emptyCapabilities;
    requiresRefresh = false;
    bans = result.rows;
    total = result.total;
    offset = nextOffset;
    for (const id of expanded) if (!bans.some(ban => ban.id === id)) expanded.delete(id);
    status.textContent = "";
    renderList(refocus);
  }

  async function go(nextOffset, refocus = false) {
    if (busy || disposed) return;
    busy = true;
    status.textContent = text.loading;
    try {
      await load(nextOffset, refocus);
    } finally {
      busy = false;
    }
  }

  function ask(anchor, all, confirmed) {
    if (busy || confirmation) return;
    if (!all && api.skipBanDeleteConfirmation()) {
      confirmed();
      return;
    }
    const dialog = element("dialog", "server-management-confirm");
    confirmation = dialog;
    const question = element("p", "", all ? text.clearPrompt : text.deletePrompt);
    question.id = "server-ban-confirm-question";
    dialog.setAttribute("aria-labelledby", question.id);
    const check = element("input");
    check.type = "checkbox";
    const label = element("label");
    label.append(check, all ? text.acknowledge : text.skip);
    const actions = element("footer");
    const approve = button(text.confirm, () => {
      if (!all && check.checked) api.setBanDeleteConfirmationSkipped(true);
      dialog.close();
      confirmed();
    }, "item_close", false, true);
    approve.disabled = all;
    check.addEventListener("change", () => { if (all) approve.disabled = !check.checked; });
    actions.append(button(text.cancel, () => dialog.close()), approve);
    dialog.append(question, label, actions);
    panel.append(dialog);
    dialog.addEventListener("close", () => {
      confirmation = undefined;
      dialog.remove();
      if (anchor.isConnected) anchor.focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal();
  }

  async function modify(operation, failure, nextOffset) {
    if (busy || disposed) return;
    busy = true;
    try {
      const result = await request(operation);
      if (disposed) return;
      if (result.error) {
        if (result.outcomeUnknown) {
          requiresRefresh = true;
          status.textContent = text.unknownOutcome;
          if (!editor) renderList(true);
          return;
        }
        message(failure, result.error);
        if (result.originalRemoved && editor) {
          editor.ban = undefined;
          editor.keep = false;
          editor.remainder = 0;
          editor.retryExpiry = result.retryExpiresAt;
          status.textContent += " " + text.removedOriginal;
          renderEditor(false);
        }
        return;
      }
      editor = undefined;
      renderList(true);
      await load(nextOffset, true);
    } finally {
      busy = false;
      if (editor) syncEditorSubmit();
    }
  }

  function expiry(ban) {
    if (!ban.duration) return text.never;
    const seconds = ban.created + ban.duration - Math.floor(Date.now() / 1000);
    const unit = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]]
      .find(([, step]) => Math.abs(seconds) >= step) ?? ["second", 1];
    return relative.format(Math.round(seconds / unit[1]), unit[0]);
  }

  function row(ban) {
    const line = element("article", "server-ban-row");
    const glyph = ban.ip ? "server_global" : ban.name ? "settings_debug" : ban.uid ? "identity" : "settings_account";
    const select = button(plainText(ban.ip || ban.name || ban.uid || ban.myTsId), () => {
      if (expanded.has(ban.id)) expanded.delete(ban.id);
      else expanded.add(ban.id);
      syncDisclosure();
    }, glyph);
    line.dataset.banId = ban.id;
    line.classList.toggle("own", ban.own);
    select.className = "server-ban-select";
    select.append(element("span", "server-ban-reason", ban.reason ? text.reason + ": " + plainText(ban.reason) : text.noReason));
    const arrow = menuIcon("navigation_forward");
    arrow.classList.add("server-ban-disclosure");
    select.append(arrow);
    line.append(select);
    const canDelete = capabilities.deleteAny || (capabilities.deleteOwn && ban.own);
    const canEdit = capabilities.create && (capabilities.maxDuration < 0 ||
      (ban.duration > 0 && ban.duration <= capabilities.maxDuration));
    if (canDelete && canEdit) line.append(button(text.edit, () => openEditor(ban), "item_edit", true));
    if (canDelete) {
      const remove = button(text.delete, () => ask(remove, false, () => {
        const previous = bans.length === 1 && offset > 0 ? offset - limit : offset;
        void modify({ action: "delete", id: ban.id }, "deleteError", previous);
      }), "item_close", true, true);
      line.append(remove);
    }
    if (requiresRefresh) {
      for (const control of line.querySelectorAll("button:not(.server-ban-select)")) control.disabled = true;
    }
    function syncDisclosure() {
      select.setAttribute("aria-expanded", String(expanded.has(ban.id)));
      line.querySelector("dl")?.remove();
      if (!expanded.has(ban.id)) return;
      const data = element("dl");
      for (const [key, value] of [
        ["ip", ban.ip], ["name", plainText(ban.name)], ["uid", ban.uid], ["myTsId", ban.myTsId],
        ["author", ban.author], ["created", dates.format(ban.created * 1000)], ["expires", expiry(ban)], ["enforced", ban.enforced],
      ]) {
        if (value !== "") data.append(element("dt", "", text[key]), element("dd", "", value));
      }
      line.append(data);
    }
    syncDisclosure();
    return line;
  }

  function renderList(refocus = false) {
    clearTimeout(retryTimer);
    const create = button(text.create, () => openEditor(), "add");
    create.hidden = !capabilities.create;
    create.disabled = requiresRefresh;
    const clear = button(text.clear, () => ask(clear, true, () => {
      void modify({ action: "clear", confirmed: true }, "clearError", 0);
    }), undefined, false, true);
    clear.hidden = !capabilities.deleteAny || !total;
    clear.disabled = requiresRefresh;
    const refresh = button(text.refresh, () => {
      if (busy || Date.now() < cooldown) return;
      cooldown = Date.now() + 3000;
      refresh.disabled = true;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        const control = panel.querySelector("[data-ban-refresh]");
        if (control) control.disabled = false;
      }, 3000);
      void go(0);
    }, "refresh", true);
    refresh.dataset.banRefresh = "";
    refresh.disabled = Date.now() < cooldown;
    const header = heading(text.title, "mode_server_bans", close, clear, create, refresh);
    const list = element("div", "server-ban-list");
    for (const ban of bans) list.append(row(ban));
    if (!bans.length) {
      const empty = element("p", "server-ban-empty", text.empty);
      empty.prepend(menuIcon("empty"));
      list.append(empty);
    }
    panel.replaceChildren(header, status, list);
    if (total) {
      const footer = element("footer", "server-ban-pagination");
      const range = text.page.replace("{start}", offset + 1).replace("{end}", Math.min(offset + limit, total)).replace("{total}", total);
      const perPage = element("select");
      perPage.setAttribute("aria-label", text.perPage);
      for (const size of pageSizes) {
        const option = element("option", "", size);
        option.value = size;
        perPage.append(option);
      }
      perPage.value = limit;
      perPage.addEventListener("change", () => {
        const previous = limit;
        if (busy) {
          perPage.value = previous;
          return;
        }
        limit = Number(perPage.value);
        let nextOffset = offset - offset % limit;
        if ((limit > previous && offset + previous >= total) || nextOffset >= total) nextOffset -= limit;
        void go(Math.max(0, nextOffset));
      });
      const previous = button(text.previous, () => void go(offset - limit), "navigation_back", true);
      const next = button(text.next, () => void go(offset + limit), "navigation_forward", true);
      previous.disabled = offset === 0;
      next.disabled = offset + limit >= total;
      footer.append(element("span", "", range), previous, next, perPage);
      panel.append(footer);
    }
    if (refocus) header.querySelector("h2").focus({ preventScroll: true });
  }

  function openEditor(ban) {
    if (busy) return;
    const duration = ban?.duration ?? capabilities.maxDuration;
    let unit = durations[0];
    if (duration <= 0) unit = 0;
    else for (const candidate of durations) if (candidate && candidate <= duration) unit = candidate;
    editor = {
      ban, values: Object.fromEntries(fields.map(field => [field, ban?.[field] ?? ""])),
      unit, count: unit ? Math.floor(duration / unit) : 1, keep: Boolean(ban),
      remainder: unit && ban ? ban.duration % unit : 0,
    };
    status.textContent = "";
    delete status.dataset.validation;
    renderEditor(true);
  }

  function syncEditorSubmit() {
    const submit = panel.querySelector("[data-ban-submit]");
    if (submit && editor) {
      const expired = editor.retryExpiry !== undefined && editor.retryExpiry * 1000 <= Date.now();
      submit.disabled = busy || requiresRefresh || expired || !identityFields.some(field => editor.values[field].length);
    }
  }

  function renderEditor(focus) {
    const draft = editor;
    const cancel = () => {
      if (busy) return;
      editor = undefined;
      status.textContent = requiresRefresh ? text.unknownOutcome : "";
      renderList(true);
    };
    const header = heading(draft.ban ? text.edit : text.createTitle, draft.ban ? "item_edit" : "mode_server_bans", cancel);
    const form = element("form", "server-ban-editor");
    const inputs = new Map();
    for (const field of fields) {
      const label = element("label", "", text[field]);
      const input = element("input");
      input.name = field;
      input.maxLength = 64;
      input.spellcheck = field === "name" || field === "reason";
      input.value = draft.values[field];
      input.placeholder = field === "name" || field === "ip" ? text.regex : field === "myTsId" ? text.myTsIdHint : text[field];
      input.addEventListener("input", () => {
        draft.values[field] = input.value;
        syncValidation();
        if (status.hasAttribute("data-validation")) {
          const invalid = validation(draft.values);
          status.textContent = invalid ? text[invalid[1]] : "";
          if (!invalid) delete status.dataset.validation;
        }
      });
      inputs.set(field, input);
      label.append(input);
      form.append(label);
    }
    const duration = element("div", "server-ban-duration");
    const controls = element("div", "server-ban-duration-controls");
    const unit = element("select");
    unit.setAttribute("aria-label", text.duration);
    for (const [i, seconds] of durations.entries()) {
      if (capabilities.maxDuration >= 0 && (!seconds || seconds > capabilities.maxDuration)) continue;
      const option = element("option", "", text.units[i]);
      option.value = seconds;
      unit.append(option);
    }
    unit.value = draft.unit;
    const count = element("input");
    count.type = "number";
    count.min = 1;
    count.setAttribute("aria-label", text.duration);
    count.value = draft.count;
    const overflow = element("span", "server-ban-overflow");
    controls.append(count, unit, overflow);
    const keep = element("label", "server-ban-keep");
    const keepCheck = element("input");
    keepCheck.type = "checkbox";
    keepCheck.checked = draft.keep;
    keep.append(keepCheck, text.keep);
    const expires = element("div", "server-ban-expiry");
    duration.append(element("div", "", text.duration), controls, keep, expires);
    form.append(duration);
    const actions = element("footer");
    const submit = button(draft.ban ? text.update : text.create, undefined, draft.ban ? "item_edit" : "add");
    submit.type = "submit";
    submit.dataset.banSubmit = "";
    actions.append(button(text.cancel, cancel, "item_close", false, true), submit);
    form.append(actions);
    panel.replaceChildren(header, status, form);

    function syncDuration() {
      clearTimeout(retryTimer);
      count.hidden = !draft.unit;
      keep.hidden = !draft.ban || !draft.unit;
      expires.hidden = !draft.unit;
      const maximum = capabilities.maxDuration < 0 ? 999999 : Math.floor(capabilities.maxDuration / (draft.unit || 1));
      count.max = maximum;
      const rem = draft.unit && draft.keep ? draft.remainder : 0;
      overflow.textContent = rem ? "+ " + [[86400, "d"], [3600, "h"], [60, "m"]]
        .map(([divisor, suffix], index, units) => Math.floor((index ? rem % units[index - 1][0] : rem) / divisor) + suffix)
        .filter(value => !value.startsWith("0")).join(" ") : "";
      const base = draft.keep && draft.ban ? draft.ban.created : Math.floor(Date.now() / 1000);
      const expiryTime = (draft.retryExpiry ?? base + draft.count * draft.unit + rem) * 1000;
      const renderable = Number.isFinite(expiryTime) && Math.abs(expiryTime) <= 8.64e15;
      if (draft.retryExpiry !== undefined) {
        const delay = expiryTime - Date.now();
        expires.textContent = delay > 0
          ? renderable ? text.retryExpiry.replace("{expiry}", preciseDates.format(expiryTime)) : ""
          : text.expiredRetry;
        if (delay > 0) retryTimer = setTimeout(syncDuration, Math.min(delay + 1, 0x7fff_ffff));
      } else {
        expires.textContent = renderable ? text.expiry.replace("{expiry}", dates.format(expiryTime)) : "";
      }
      syncEditorSubmit();
    }

    function syncValidation() {
      const invalid = validation(draft.values)?.[0];
      for (const [key, input] of inputs) input.setAttribute("aria-invalid", String(key === invalid));
      syncEditorSubmit();
    }

    unit.addEventListener("change", () => {
      draft.unit = Number(unit.value);
      draft.retryExpiry = undefined;
      syncDuration();
      if (draft.count > Number(count.max)) {
        draft.count = Number(count.max);
        count.value = draft.count;
        syncDuration();
      }
    });
    count.addEventListener("input", () => {
      draft.count = Number(count.value);
      draft.retryExpiry = undefined;
      syncDuration();
    });
    keepCheck.addEventListener("change", () => { draft.keep = keepCheck.checked; syncDuration(); });
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (submit.disabled || busy) return;
      const invalid = validation(draft.values);
      if (invalid) {
        status.textContent = text[invalid[1]];
        status.dataset.validation = "";
        inputs.get(invalid[0]).focus();
        return;
      }
      const seconds = draft.retryExpiry !== undefined ? draft.retryExpiry - Math.floor(Date.now() / 1000) : draft.count * draft.unit;
      if (draft.retryExpiry !== undefined && seconds <= 0) {
        status.textContent = text.expiredRetry;
        return;
      }
      const payload = { ...draft.values, duration: seconds };
      const op = draft.ban ? {
        action: "edit", id: draft.ban.id, offset, limit, fields: payload,
        ...(draft.keep && draft.unit ? { originalDurationRemainder: draft.remainder } : {}),
      } : { action: "create", fields: payload, ...(draft.retryExpiry !== undefined ? { expiresAt: draft.retryExpiry } : {}) };
      submit.disabled = true;
      status.textContent = "";
      delete status.dataset.validation;
      const last = Math.floor((draft.ban ? Math.max(0, total - 1) : total) / limit) * limit;
      void modify(op, draft.ban ? "editError" : "createError", last);
    });
    syncDuration();
    syncValidation();
    if (focus) header.querySelector("h2").focus({ preventScroll: true });
  }

  return {
    start() { renderList(true); void go(0); },
    back() {
      if (editor && !busy) {
        editor = undefined;
        status.textContent = requiresRefresh ? text.unknownOutcome : "";
        renderList(true);
      } else if (!editor) close();
    },
    dispose() {
      disposed = true;
      confirmation?.close();
      clearTimeout(refreshTimer);
      clearTimeout(retryTimer);
    },
  };
}
