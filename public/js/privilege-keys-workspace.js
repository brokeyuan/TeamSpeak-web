import { createServerIconPreviews, showServerIcon, validIconId } from "./server-icon-previews.js";

const labels = {
  en: {
    title: "Privilege Keys",
    createTitle: "Create Privilege Key",
    type: "Type",
    serverGroupType: "Server Group",
    channelGroupType: "Channel Group",
    group: "Group",
    channel: "Channel",
    description: "Description",
    create: "Create",
    cancel: "Cancel",
    refresh: "Refresh",
    back: "Back",
    empty: "There are no privilege keys on this server",
    denied: "You don't have permission to view privilege keys",
    loading: "Loading privilege keys",
    copied: "Privilege key copied to the clipboard",
    copy: "Copy Privilege Key",
    copyFailed: "Couldn't copy the privilege key",
    created: "Privilege key created successfully",
    removed: "Privilege key deleted successfully",
    delete: "Delete Privilege Key",
    confirm: "Confirm",
    skip: "Do not ask again",
    deleteWarning: "Are you sure you want to delete this privilege key?",
    channelGroup: "Channel Group",
    createdLabel: "Created",
    unknownGroup: "Unknown Group",
    unknownChannel: "Unknown Channel",
    loadFailed: "Failed to get privilege keys",
    createFailed: "Failed to create privilege key",
    deleteFailed: "Failed to delete privilege key",
    invalid: "Check the group, channel and description",
    deniedOperation: "You don't have permission to change privilege keys",
    unavailable: "This TeamSpeak server did not make privilege keys available",
    outcomeUnknown: "TeamSpeak did not confirm the change. Refresh to check its status.",
    groupUnavailable: "No groups you can add members to are available",
  },
  zh: {
    title: "特权密钥",
    createTitle: "创建特权密钥",
    type: "类型",
    serverGroupType: "服务器组",
    channelGroupType: "频道组",
    group: "组",
    channel: "频道",
    description: "描述",
    create: "创建",
    cancel: "取消",
    refresh: "刷新",
    back: "返回",
    empty: "该服务器上没有特权密钥",
    denied: "您无权查看特权密钥",
    loading: "正在加载特权密钥",
    copied: "特权密钥已复制到剪贴板",
    copy: "复制特权密钥",
    copyFailed: "无法复制特权密钥",
    created: "特权密钥创建成功",
    removed: "特权密钥已成功删除",
    delete: "删除特权密钥",
    confirm: "确认",
    skip: "不再询问",
    deleteWarning: "您确定要删除此特权密钥吗？",
    channelGroup: "频道组",
    createdLabel: "创建时间",
    unknownGroup: "未知组",
    unknownChannel: "未知频道",
    loadFailed: "无法获取特权密钥",
    createFailed: "无法创建特权密钥",
    deleteFailed: "无法删除特权密钥",
    invalid: "请检查组、频道和描述",
    deniedOperation: "您无权更改特权密钥",
    unavailable: "此 TeamSpeak 服务器未提供特权密钥",
    outcomeUnknown: "TeamSpeak 未确认这项变更。请刷新以核对结果。",
    groupUnavailable: "没有您可以添加成员的可选组",
  },
};

const blankCapabilities = { list: false, create: false, delete: false };
const blankGroups = { available: false, server: [], channel: [] };

export function createPrivilegeKeysWorkspace({ panel, api, menuIcon, close, openMenu, closeMenu }) {
  const text = labels[api.language()] ?? labels.en;
  const dates = new Intl.DateTimeFormat(api.language() === "zh" ? "zh-CN" : "en", {
    dateStyle: "short",
    timeStyle: "short",
  });
  const previews = createServerIconPreviews(api.prepareServerIcon);
  const expanded = new Set();

  let capabilities = blankCapabilities;
  let groups = blankGroups;
  let rows = [];
  let busy = false;
  let disposed = false;
  let editor;
  let confirmation;
  let refreshRequired = false;
  let refreshButton;

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  const status = element("div", "server-bans-status privilege-key-status");
  status.setAttribute("role", "status");

  function button(name, action, glyph, compact = false, danger = false) {
    const control = element("button", danger ? "is-destructive" : "", compact ? undefined : name);
    control.type = "button";
    if (glyph) control.prepend(menuIcon(glyph));
    if (compact) {
      control.title = name;
      control.setAttribute("aria-label", name);
    }
    if (action) control.addEventListener("click", action);
    return control;
  }

  function header(title, back, ...actions) {
    const bar = element("header");
    const heading = element("h2", "", title);
    heading.id = "server-privilege-keys-title";
    heading.tabIndex = -1;
    heading.prepend(menuIcon("PrivilegeKey"));
    const backButton = button(text.back, back, "navigation_back", true);
    bar.append(backButton, heading, ...actions);
    return bar;
  }

  function failureText(failure, action) {
    if (failure === "invalid") return text.invalid;
    if (failure === "denied") return text.deniedOperation;
    if (failure === "outcomeUnknown") return text.outcomeUnknown;
    if (failure === "unavailable") return text.unavailable;
    return action === "create" ? text.createFailed : text.deleteFailed;
  }

  function iconForGroup(group) {
    const icon = element("span", "privilege-key-icon");
    const iconId = Number(group?.iconId) >>> 0;
    if (validIconId(iconId)) {
      queueMicrotask(() => void showServerIcon(icon, previews.get, iconId));
    } else {
      icon.append(menuIcon("PrivilegeKey"));
    }
    return icon;
  }

  function copyKey(entry) {
    void (async () => {
      try {
        await navigator.clipboard.writeText(entry.key);
        if (!disposed) status.textContent = text.copied;
      } catch {
        if (!disposed) status.textContent = text.copyFailed;
      }
    })();
  }

  function row(entry) {
    const line = element("article", "privilege-key-row");
    const select = element("button", "privilege-key-select");
    select.type = "button";
    select.title = text.copy;
    select.setAttribute("aria-label", `${text.copy}: ${entry.groupName}`);
    select.append(
      iconForGroup(entry),
      element("strong", "", entry.groupName),
      element("code", "privilege-key-value", entry.key),
    );
    if (entry.type === 1) select.append(element("span", "privilege-key-badge", text.channelGroup));
    select.addEventListener("click", () => copyKey(entry));

    const details = element("dl", "privilege-key-details");
    if (entry.description.trim()) {
      details.append(element("dt", "", text.description), element("dd", "", entry.description));
    }
    if (entry.type === 1) {
      details.append(element("dt", "", text.channel), element("dd", "", entry.channelName || text.unknownChannel));
    }
    details.append(
      element("dt", "", text.createdLabel),
      element("dd", "", dates.format(entry.created * 1000)),
    );

    line.append(select, details, button(text.copy, () => copyKey(entry), "item_copy", true));
    if (capabilities.delete) {
      const remove = button(text.delete, () => confirmDelete(entry, remove), "item_close", true, true);
      remove.disabled = refreshRequired;
      line.append(remove);
    }
    return line;
  }

  function renderList(focus = false) {
    const add = button(text.create, openEditor, "add");
    add.hidden = !capabilities.create;
    add.disabled = refreshRequired;
    refreshButton = button(text.refresh, () => void load(), "refresh", true);
    refreshButton.hidden = !capabilities.list && !refreshRequired;
    const bar = header(text.title, close, add, refreshButton);
    const container = element("div", "privilege-key-list");
    container.append(...rows.map(row));
    if (!rows.length && status.textContent !== text.loading) {
      const empty = element("p", "server-ban-empty", capabilities.list ? text.empty : text.denied);
      empty.prepend(menuIcon("empty"));
      container.append(empty);
    }
    panel.replaceChildren(bar, status, container);
    if (focus) bar.querySelector("h2").focus({ preventScroll: true });
  }

  async function fetchList(message = "") {
    const result = await api.privilegeKeys({ action: "list" });
    if (disposed) return;
    capabilities = result.capabilities ?? capabilities;
    groups = result.groups ?? groups;
    if (!Array.isArray(result.rows)) {
      rows = [];
      status.textContent = result.failure === "denied" ? text.denied : text.loadFailed;
      renderList();
      return;
    }
    rows = result.rows;
    for (const key of expanded) if (!rows.some(entry => entry.key === key)) expanded.delete(key);
    refreshRequired = false;
    status.textContent = message;
    renderList();
  }

  async function load() {
    if (busy || disposed) return;
    busy = true;
    if (refreshButton) refreshButton.disabled = true;
    status.textContent = text.loading;
    try {
      const capabilityResult = await api.privilegeKeys({ action: "capabilities" });
      if (disposed) return;
      if (capabilityResult.failure) {
        rows = [];
        status.textContent = text.unavailable;
        renderList();
        return;
      }
      capabilities = capabilityResult.capabilities ?? capabilities;
      groups = capabilityResult.groups ?? groups;
      if (capabilities.list) {
        await fetchList();
      } else {
        rows = [];
        status.textContent = "";
        renderList();
      }
    } finally {
      busy = false;
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  async function mutate(operation, firstInvalid, secondInvalid) {
    if (busy || disposed || refreshRequired) return;
    busy = true;
    const submit = panel.querySelector("[data-privilege-key-submit]");
    if (submit) submit.disabled = true;
    status.textContent = "";
    try {
      const result = await api.privilegeKeys(operation);
      if (disposed) return;
      const failure = result.failure ?? (result.error ? "unavailable" : undefined);
      if (failure) {
        if (failure === "outcomeUnknown") {
          refreshRequired = true;
          if (!editor) renderList();
        }
        if (failure === "invalid") {
          firstInvalid?.setAttribute("aria-invalid", "true");
          secondInvalid?.setAttribute("aria-invalid", "true");
        }
        status.textContent = failureText(failure, operation.action);
        return;
      }
      capabilities = result.capabilities ?? capabilities;
      groups = result.groups ?? groups;
      editor = undefined;
      status.textContent = operation.action === "create" ? text.created : text.removed;
      renderList(true);
      if (capabilities.list) await fetchList(status.textContent);
    } finally {
      busy = false;
      if (submit?.isConnected) editor?.sync();
    }
  }

  function confirmDelete(entry, trigger) {
    if (busy || disposed || refreshRequired || confirmation) return;
    const execute = () => void mutate({ action: "delete", key: entry.key });
    if (api.skipPrivilegeKeyDeleteConfirmation()) {
      execute();
      return;
    }
    const dialog = element("dialog", "server-management-confirm");
    const question = element("p", "", text.deleteWarning);
    question.id = "privilege-key-confirm-question";
    dialog.setAttribute("aria-labelledby", question.id);
    const remember = element("label");
    const check = element("input");
    check.type = "checkbox";
    remember.append(check, text.skip);
    const actions = element("footer");
    actions.append(
      button(text.cancel, () => dialog.close()),
      button(text.confirm, () => {
        if (check.checked) api.setPrivilegeKeyDeleteConfirmationSkipped(true);
        dialog.close();
        execute();
      }, "item_close", false, true),
    );
    dialog.append(question, remember, actions);
    confirmation = dialog;
    panel.append(dialog);
    dialog.addEventListener("close", () => {
      confirmation = undefined;
      dialog.remove();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal();
  }

  function eligibleGroups(type) {
    const choices = type === 0 ? groups.server : groups.channel;
    const power = groups.memberAddPower;
    if (power === undefined) return [];
    return choices
      .filter(group => group.type === 1 && group.neededMemberAddPower <= power)
      .sort((left, right) => Number(BigInt(left.id) - BigInt(right.id)));
  }

  function defaultGroup(type) {
    const choices = eligibleGroups(type);
    return choices.find(group => group.isDefault) ?? choices[0];
  }

  function openEditor() {
    if (busy || refreshRequired) return;
    closeMenu();
    const channels = api.privilegeKeyChannels();
    let selectedType = 0;
    let selectedGroup = defaultGroup(selectedType);
    let selectedChannel = channels.find(channel => channel.isDefault) ?? channels[0];
    const form = element("form", "privilege-key-editor");

    const cancel = () => {
      if (busy) return;
      closeMenu();
      editor = undefined;
      status.textContent = refreshRequired ? text.outcomeUnknown : "";
      renderList(true);
      if (!refreshRequired) void load();
    };
    const bar = header(text.createTitle, cancel);
    form.append(bar);

    const typeControl = element("div", "privilege-key-segmented");
    typeControl.setAttribute("role", "radiogroup");
    typeControl.setAttribute("aria-label", text.type);
    const typeButtons = [
      button(text.serverGroupType, () => selectType(0)),
      button(text.channelGroupType, () => selectType(1)),
    ];
    for (const control of typeButtons) {
      control.setAttribute("role", "radio");
      typeControl.append(control);
    }
    const typeField = element("div", "privilege-key-field privilege-key-type-row");
    typeField.append(element("span", "", text.type), typeControl);

    const groupChoice = button("", () => {
      const choices = eligibleGroups(selectedType);
      if (!choices.length) return;
      const menu = element("div", "workspace-menu-section");
      for (const group of choices) {
        const option = button(group.name, () => {
          selectedGroup = group;
          displayGroup();
          closeMenu(true);
          sync();
        }, "PrivilegeKey");
        option.setAttribute("role", "menuitemradio");
        option.setAttribute("aria-checked", String(group.id === selectedGroup?.id));
        menu.append(option);
      }
      const box = groupChoice.getBoundingClientRect();
      openMenu(groupChoice, { x: box.left, y: box.top }, text.group, menu);
    });
    groupChoice.className = "privilege-key-choice";
    groupChoice.setAttribute("aria-haspopup", "menu");
    const groupField = element("label", "privilege-key-field");
    groupField.append(element("span", "", text.group), groupChoice);

    const channelChoice = button("", () => {
      if (!channels.length) return;
      const menu = element("div", "workspace-menu-section");
      for (const channel of channels) {
        const option = button(channel.name, () => {
          selectedChannel = channel;
          displayChannel();
          closeMenu(true);
          sync();
        }, channel.passwordProtected ? "channel_locked" : channel.isDefault ? "channel_default" : "channel");
        option.setAttribute("role", "menuitemradio");
        option.setAttribute("aria-checked", String(channel.id === selectedChannel?.id));
        menu.append(option);
      }
      const box = channelChoice.getBoundingClientRect();
      openMenu(channelChoice, { x: box.left, y: box.top }, text.channel, menu);
    });
    channelChoice.className = "privilege-key-choice";
    channelChoice.setAttribute("aria-haspopup", "menu");
    const channelField = element("label", "privilege-key-field privilege-key-channel-field");
    channelField.append(element("span", "", text.channel), channelChoice);

    const description = element("input");
    description.maxLength = 100;
    description.placeholder = text.description;
    description.spellcheck = true;
    const descriptionField = element("label", "privilege-key-field");
    descriptionField.append(element("span", "", text.description), description);
    form.append(typeField, groupField, channelField, descriptionField);

    function displayGroup() {
      groupChoice.replaceChildren(
        iconForGroup(selectedGroup),
        element("span", "", selectedGroup?.name ?? text.unknownGroup),
        menuIcon("navigation_forward"),
      );
    }

    function displayChannel() {
      channelChoice.replaceChildren(
        menuIcon(selectedChannel?.passwordProtected ? "channel_locked" :
          selectedChannel?.isDefault ? "channel_default" : "channel"),
        element("span", "", selectedChannel?.name ?? text.unknownChannel),
        menuIcon("navigation_forward"),
      );
    }

    function selectType(type) {
      selectedType = type;
      selectedGroup = defaultGroup(type);
      if (type === 0) selectedChannel = channels.find(channel => channel.isDefault) ?? channels[0];
      for (const [index, control] of typeButtons.entries()) {
        const selected = index === type;
        control.setAttribute("aria-checked", String(selected));
        control.classList.toggle("is-selected", selected);
      }
      channelField.hidden = type === 0;
      displayGroup();
      if (type === 1) displayChannel();
      if (!refreshRequired) status.textContent = "";
      sync();
    }

    const actions = element("footer");
    const submit = button(text.create, undefined, "add");
    submit.type = "submit";
    submit.dataset.privilegeKeySubmit = "";
    actions.append(button(text.cancel, cancel, "item_close", false, true), submit);
    form.append(actions);

    function sync() {
      submit.disabled = busy || refreshRequired || !selectedGroup ||
        (selectedType === 1 && !selectedChannel) || !groups.available;
      groupChoice.disabled = !eligibleGroups(selectedType).length;
      channelChoice.disabled = selectedType !== 1 || !channels.length;
    }

    description.addEventListener("input", () => {
      description.removeAttribute("aria-invalid");
      if (!refreshRequired) status.textContent = "";
      sync();
    });
    displayGroup();
    displayChannel();
    selectType(0);
    if (!eligibleGroups(selectedType).length) status.textContent = text.groupUnavailable;
    panel.replaceChildren(status, form);
    groupChoice.focus({ preventScroll: true });
    editor = { form, cancel, sync };

    form.addEventListener("submit", event => {
      event.preventDefault();
      if (submit.disabled) return;
      void mutate({
        action: "create",
        type: selectedType,
        groupId: selectedGroup.id,
        ...(selectedType === 1 ? { channelId: selectedChannel.id } : {}),
        description: description.value,
      }, groupChoice, selectedType === 1 ? channelChoice : description);
    });
  }

  return {
    start() {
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
