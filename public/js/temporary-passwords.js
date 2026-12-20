import { createServerIconPreviews, showServerIcon, validIconId } from "./server-icon-previews.js";

const labels = {
  en: {
    title: "Temporary Passwords", newPassword: "New Temporary Password", password: "Password",
    channel: "Channel", channelPassword: "Channel Password", description: "Description", duration: "Duration",
    units: ["Minutes", "Hours", "Days", "Weeks", "Months", "Years"], create: "Create", refresh: "Refresh", back: "Back",
    empty: "No temporary passwords on this server", denied: "You don't have permissions to view temporary passwords",
    createdBy: "Created by", validSince: "Valid since", validUntil: "Valid until", unknownChannel: "Unknown Channel",
    copied: "Temporary password copied to clipboard", copy: "Copy Temporary Password", copyFailed: "Couldn't copy the password",
    created: "Temporary password added successfully", removed: "Temporary password deleted successfully",
    delete: "Delete Temporary Password", cancel: "Cancel", confirm: "Confirm", skip: "Do not ask again",
    deletePrompt: "Are you sure you want to delete this temporary password?",
    loading: "Loading temporary passwords", invalid: "Check the password, channel and duration",
    channelPasswordRequired: "Selected channel is password protected, please specify the channel password to create a temporary password for this channel",
    wrongChannelPassword: "Channel password is wrong",
    duplicate: "The password {pw} already exists. Please choose another.",
    loadFailed: "Failed to get temporary passwords", createFailed: "Failed to create temporary password",
    deleteFailed: "Failed to delete temporary password",
    outcomeUnknown: "TeamSpeak did not confirm the change. Return to the list and refresh to check its status.",
  },
  zh: {
    title: "临时密码", newPassword: "新建临时密码", password: "密码",
    channel: "频道", channelPassword: "频道密码", description: "描述", duration: "持续时间",
    units: ["分钟", "小时", "天", "周", "月", "年"], create: "创建", refresh: "刷新", back: "返回",
    empty: "此服务器上没有临时密码", denied: "您无权查看临时密码",
    createdBy: "创建者", validSince: "有效期自", validUntil: "有效期至", unknownChannel: "未知频道",
    copied: "临时密码已复制到剪贴板", copy: "复制临时密码", copyFailed: "无法复制密码",
    created: "临时密码添加成功", removed: "临时密码删除成功",
    delete: "删除临时密码", cancel: "取消", confirm: "确认", skip: "不再询问",
    deletePrompt: "您确定要删除此临时密码吗？",
    loading: "正在加载临时密码", invalid: "请检查密码、频道和持续时间",
    channelPasswordRequired: "所选频道受密码保护，请指定频道密码以为此频道创建临时密码",
    wrongChannelPassword: "频道密码错误",
    duplicate: "密码 {pw} 已存在。请选择其他密码。",
    loadFailed: "无法获取临时密码", createFailed: "无法创建临时密码", deleteFailed: "无法删除临时密码",
    outcomeUnknown: "TeamSpeak 未确认这项变更。请返回列表并刷新以核对结果。",
  },
};
const units = [60, 3600, 86400, 604800, 2592000, 31536000];
const maximum = 31_536_000;
const blankPermissions = { list: false, create: false, deleteAny: false, deleteOwn: false };

export function createTemporaryPasswords({ panel, api, menuIcon, close, openMenu, closeMenu }) {
  const text = labels[api.language()] ?? labels.en;
  const dates = new Intl.DateTimeFormat(api.language() === "zh" ? "zh-CN" : "en", { dateStyle: "short", timeStyle: "short" });
  const create = (tag, className, content) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (content !== undefined) el.textContent = content;
    return el;
  };
  const status = create("div", "server-bans-status");
  status.setAttribute("role", "status");
  const previews = createServerIconPreviews(api.prepareServerIcon);
  const expanded = new Set();
  let rows = [];
  let permissions = blankPermissions;
  let busy = false;
  let disposed = false;
  let editor;
  let confirmation;
  let refreshRequired = false;
  let refreshButton;

  function button(name, action, glyph, compact = false, danger = false) {
    const control = create("button", danger ? "is-destructive" : "", compact ? undefined : name);
    control.type = "button";
    if (glyph) control.prepend(menuIcon(glyph));
    if (compact) {
      control.title = name;
      control.setAttribute("aria-label", name);
    }
    if (action) control.addEventListener("click", action);
    return control;
  }

  function header(title, back, ...buttons) {
    const bar = create("header");
    const heading = create("h2", "", title);
    heading.id = "server-temp-passwords-title";
    heading.tabIndex = -1;
    heading.prepend(menuIcon("lock_opened"));
    bar.append(button(text.back, back, "navigation_back", true), heading, ...buttons);
    return bar;
  }

  async function fetchList(message = "") {
    const result = await api.temporaryPasswords({ action: "list" });
    if (disposed) return;
    if (!Array.isArray(result.rows)) {
      rows = [];
      status.textContent = result.failure === "denied" ? text.denied : text.loadFailed;
      if (result.failure === "denied") permissions = blankPermissions;
      renderList();
      return;
    }
    rows = result.rows;
    permissions = result.capabilities ?? permissions;
    for (const password of expanded) if (!rows.some(row => row.password === password)) expanded.delete(password);
    refreshRequired = false;
    status.textContent = message;
    renderList();
  }

  async function load() {
    if (busy || disposed) return;
    busy = true;
    if (refreshButton) refreshButton.disabled = true;
    status.textContent = text.loading;
    try { await fetchList(); }
    finally {
      busy = false;
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  async function mutate(op, passwordField, channelField) {
    if (busy || disposed || refreshRequired) return;
    busy = true;
    const submit = panel.querySelector("[data-temp-password-submit]");
    if (submit) submit.disabled = true;
    status.textContent = "";
    try {
      const result = await api.temporaryPasswords(op);
      if (disposed) return;
      const failure = result.failure ?? (result.error ? "unavailable" : undefined);
      if (failure) {
        if (failure === "outcomeUnknown") {
          refreshRequired = true;
          if (!editor) renderList();
        }
        const general = op.action === "create" ? text.createFailed : text.deleteFailed;
        status.textContent = failure === "duplicate" ? text.duplicate.replace("{pw}", () => op.password)
          : text[failure] || general + (result.code ? " (" + result.code + ")" : "");
        if (failure === "duplicate") passwordField?.setAttribute("aria-invalid", "true");
        if (failure === "wrongChannelPassword" || failure === "channelPasswordRequired") channelField?.setAttribute("aria-invalid", "true");
        return;
      }
      editor = undefined;
      renderList(true);
      await fetchList(op.action === "create" ? text.created : text.removed);
    } finally {
      busy = false;
      if (submit?.isConnected) editor?.sync();
    }
  }

  function confirmDelete(entry, trigger) {
    if (busy || disposed || refreshRequired || confirmation) return;
    const execute = () => void mutate({ action: "delete", password: entry.password });
    if (api.skipTemporaryPasswordConfirmation()) return execute();
    const dialog = create("dialog", "server-management-confirm");
    const question = create("p", "", text.deletePrompt);
    question.id = "temp-password-confirm-question";
    dialog.setAttribute("aria-labelledby", question.id);
    const remember = create("label");
    const check = create("input");
    check.type = "checkbox";
    remember.append(check, text.skip);
    const choices = create("footer");
    choices.append(button(text.cancel, () => dialog.close()), button(text.confirm, () => {
      if (check.checked) api.setTemporaryPasswordConfirmationSkipped(true);
      dialog.close();
      execute();
    }, "item_close", false, true));
    dialog.append(question, remember, choices);
    confirmation = dialog;
    panel.append(dialog);
    dialog.addEventListener("close", () => {
      confirmation = undefined;
      dialog.remove();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal();
  }

  function copyPassword(entry) {
    void (async () => {
      try {
        await navigator.clipboard.writeText(entry.password);
        if (!disposed) status.textContent = text.copied;
      } catch {
        if (!disposed) status.textContent = text.copyFailed;
      }
    })();
  }

  function channelIcon(channel, fallback) {
    const picture = create("span", "temp-password-icon");
    picture.append(menuIcon(fallback));
    const id = Number(channel?.iconId) >>> 0;
    if (validIconId(id)) {
      // Start the fetch after the caller has attached the picture to its row or menu.
      queueMicrotask(() => void showServerIcon(picture, previews.get, id));
    }
    return picture;
  }

  function row(entry, channels) {
    const line = create("article", "temp-password-row");
    const channel = channels.get(entry.channelId);
    function disclose() {
      const show = expanded.has(entry.password);
      select.setAttribute("aria-expanded", String(show));
      line.querySelector("dl")?.remove();
      if (!show) return;
      const details = create("dl");
      for (const [name, value] of [
        [text.description, entry.description], [text.createdBy, entry.creator],
        [text.validSince, dates.format(entry.start * 1000)], [text.validUntil, dates.format(entry.end * 1000)],
      ]) {
        if (value.trim()) details.append(create("dt", "", name), create("dd", "", value));
      }
      line.append(details);
    }
    const select = button(entry.password, () => {
      if (expanded.has(entry.password)) expanded.delete(entry.password);
      else expanded.add(entry.password);
      disclose();
    });
    select.className = "temp-password-select";
    select.prepend(channelIcon(channel, "lock"));
    select.append(create("span", "temp-password-channel", channel?.name ?? text.unknownChannel));
    const disclosure = menuIcon("item_expand");
    disclosure.classList.add("temp-password-disclosure");
    select.append(disclosure);
    line.append(select, button(text.copy, () => copyPassword(entry), "item_copy", true));
    if (permissions.deleteAny || (permissions.deleteOwn && entry.own)) {
      const remove = button(text.delete, () => confirmDelete(entry, remove), "item_close", true, true);
      remove.disabled = refreshRequired;
      line.append(remove);
    }
    disclose();
    return line;
  }

  function renderList(focus = false) {
    const add = button(text.create, openEditor, "add");
    add.hidden = !permissions.create;
    add.disabled = refreshRequired;
    refreshButton = button(text.refresh, () => void load(), "refresh", true);
    refreshButton.hidden = !permissions.list && !refreshRequired;
    const bar = header(text.title, close, add, refreshButton);
    const container = create("div", "temp-password-list");
    const channels = new Map(api.temporaryPasswordChannels().map(item => [item.id, item]));
    container.append(...rows.map(entry => row(entry, channels)));
    if (!rows.length && status.textContent !== text.loading) {
      const empty = create("p", "server-ban-empty", permissions.list ? text.empty : text.denied);
      empty.prepend(menuIcon("empty"));
      container.append(empty);
    }
    panel.replaceChildren(bar, status, container);
    if (focus) bar.querySelector("h2").focus({ preventScroll: true });
  }

  function openEditor() {
    if (busy || refreshRequired) return;
    const channels = api.temporaryPasswordChannels();
    let selected = channels.find(channel => channel.isDefault) ?? channels[0];
    const form = create("form", "temp-password-editor");
    const cancel = () => {
      if (busy) return;
      closeMenu();
      editor = undefined;
      status.textContent = refreshRequired ? text.outcomeUnknown : "";
      renderList(true);
      if (!refreshRequired) void load();
    };
    const bar = header(text.newPassword, cancel);
    function field(name, input) {
      const label = create("label", "temp-password-field");
      label.append(create("span", "", name), input);
      form.append(label);
    }
    const password = create("input");
    password.maxLength = 100;
    password.placeholder = text.newPassword;
    password.spellcheck = false;
    password.autocomplete = "off";
    field(text.password, password);
    const channel = button(text.channel, () => {
      const menu = create("div", "workspace-menu-section");
      for (const item of api.temporaryPasswordChannels()) {
        const option = button(item.name, () => {
          selected = item;
          displayChannel();
          channelPassword.setAttribute("aria-invalid", String(Boolean(item.passwordProtected)));
          if (!refreshRequired) status.textContent = "";
          closeMenu(true);
          sync();
        });
        option.prepend(channelIcon(item, "channel"));
        option.setAttribute("role", "menuitemradio");
        option.setAttribute("aria-checked", String(item.id === selected?.id));
        menu.append(option);
      }
      const box = channel.getBoundingClientRect();
      openMenu(channel, { x: box.left, y: box.top }, text.channel, menu);
    });
    channel.className = "temp-password-channel-choice";
    channel.setAttribute("aria-haspopup", "menu");
    channel.setAttribute("aria-label", text.channel);
    function displayChannel() {
      channel.replaceChildren(channelIcon(selected, "channel"), create("span", "", selected?.name ?? text.unknownChannel),
        menuIcon("navigation_forward"));
    }
    displayChannel();
    field(text.channel, channel);
    const channelPassword = create("input");
    channelPassword.maxLength = 100;
    channelPassword.placeholder = text.channelPassword;
    channelPassword.spellcheck = false;
    channelPassword.autocomplete = "off";
    if (selected?.passwordProtected) channelPassword.setAttribute("aria-invalid", "true");
    field(text.channelPassword, channelPassword);
    const description = create("input");
    description.maxLength = 100;
    description.placeholder = text.description;
    field(text.description, description);

    const duration = create("div", "temp-password-duration");
    const count = create("input");
    count.type = "number";
    count.min = 1;
    count.value = 1;
    const unit = create("select");
    unit.setAttribute("aria-label", text.duration);
    for (const [index, seconds] of units.entries()) {
      const option = create("option", "", text.units[index]);
      option.value = seconds;
      unit.append(option);
    }
    unit.value = maximum;
    duration.append(count, unit);
    field(text.duration, duration);
    count.setAttribute("aria-label", text.duration);
    const actions = create("footer");
    const submit = button(text.create, undefined, "add");
    submit.type = "submit";
    submit.dataset.tempPasswordSubmit = "";
    actions.append(button(text.cancel, cancel, "item_close", false, true), submit);
    form.append(actions);

    function sync() {
      count.max = Math.floor(maximum / Number(unit.value));
      submit.disabled = busy || refreshRequired || !password.value || !selected || !(Number(count.value) > 0);
    }
    for (const control of [password, channelPassword]) control.addEventListener("input", () => {
      control.removeAttribute("aria-invalid");
      if (!refreshRequired) status.textContent = "";
      sync();
    });
    unit.addEventListener("change", () => {
      sync();
      if (Number(count.value) > Number(count.max)) count.value = count.max;
    });
    count.addEventListener("input", sync);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (selected.passwordProtected && !channelPassword.value) {
        channelPassword.setAttribute("aria-invalid", "true");
        channelPassword.focus();
        status.textContent = text.channelPasswordRequired;
        return;
      }
      void mutate({
        action: "create", password: password.value, description: description.value, channelId: selected.id,
        channelPassword: channelPassword.value, duration: Number(count.value) * Number(unit.value),
      }, password, channelPassword);
    });
    status.textContent = "";
    panel.replaceChildren(bar, status, form);
    sync();
    password.focus({ preventScroll: true });
    editor = { form, cancel, sync };
  }

  return {
    start() {
      permissions = { ...blankPermissions, list: true };
      status.textContent = text.loading;
      renderList(true);
      void load();
    },
    back() {
      if (editor) editor.cancel();
      else close();
    },
    dispose() {
      disposed = true;
      confirmation?.close();
      rows = [];
      expanded.clear();
      editor?.form.reset();
      previews.dispose();
    },
  };
}
