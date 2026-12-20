const localized = {
  en: {
    title: "Server Settings", advanced: "Show Advanced", basic: "Hide Advanced",
    general: "General", name: "Name", nameHint: "Your Server Name", phonetic: "Phonetic Name",
    password: "Password", passwordHint: "Your Server Password",
    passwordHelp: "Set a server password to keep random users from connecting.",
    phoneticHint: "Your Server Phonetic Name",
    phoneticHelp: "Set a phonetic name to be read out by text to speech synthesis engines.",
    directory: "Add Server to Public Directory",
    directoryHelp: "Allow other users to easily find your TeamSpeak Server by adding it to the official server list.",
    limits: "User Limits", maximum: "Maximum Users", reserved: "Reserved Slots",
    reservedHelp: "Define a range of reserved slots which can only be filled by privileged users.",
    defaultGroups: "Default Groups", serverGuest: "Server Guests", channelGuest: "Channel Guests",
    channelAdmin: "Channel Admins",
    defaultGroupsHelp: "Set the default groups assigned to users when joining the server or creating channels.",
    hosting: "Hosting",
    hostButtonImage: "Button Image URL",
    hostButtonImageHint: "Your Server Host Button Image URL",
    hostButtonUrl: "Button Click URL",
    hostButtonUrlHint: "Your Server Host Button Click URL",
    hostButtonTooltip: "Button Label",
    hostButtonTooltipHint: "The label of the button.",
    hostButtonHelp: "Set a host button to refer to the provider of this TeamSpeak Server or to your own website.",
    hostBanner: "Host Banner",
    hostBannerUrl: "Click URL",
    hostBannerUrlHint: "Your Server Banner Action URL",
    hostBannerGfxUrl: "Image URL",
    hostBannerGfxUrlHint: "Your Server Banner Image URL",
    hostBannerGfxInterval: "Refresh every",
    hostBannerGfxIntervalHelp: "Set to 0 to disable automatic refresh. Otherwise, enter at least 60 seconds.",
    hostBannerGfxIntervalInvalid: "Use 0 to disable automatic refresh, or enter at least 60 seconds.",
    hostBannerMode: "Banner Adjustment",
    hostBannerModeDisabled: "Do not adjust",
    hostBannerModeStretch: "Stretch",
    hostBannerModeKeepRatio: "Keep aspect ratio",
    hostBannerAdjustHelp: "Choose from a set of possible banner adjustments below:",
    hostBannerHelp: "Set an individual server banner to customize the look and feel of your TeamSpeak Server.",
    hostMessage: "Host Message",
    hostMessageHint: "Your Server Host Message",
    hostMessageHelp: "Set a host message to announce maintenance or instruct users about other important events. Choose from a set of message types below:",
    hostMessageDisabled: "Disable Message",
    hostMessageLog: "Log Message",
    hostMessagePopup: "Show Message",
    hostMessageDisconnect: "Force Disconnect",
    bandwidth: "Bandwidth",
    legacyDownloadBandwidth: "Download Speed Limit",
    legacyUploadBandwidth: "Upload Speed Limit",
    legacyBandwidthHelp: "Limit the maximum transfer speed for up and downloads on your TeamSpeak Server.",
    unlimitedHelp: "Use -1 for unlimited.",
    downloadQuota: "Download Quota",
    uploadQuota: "Upload Quota",
    quotaHelp: "Limit the amount of data users can store, up and download on your TeamSpeak Server.",
    legacyBandwidthUnit: "KB/s",
    quotaUnit: "MiB",
    security: "Security", identityLevel: "Minimum Identity Security Level",
    identityHelp: "The required security level determines how long users will have to improve the quality of their identity before it will be considered valid to connect to this server.",
    encryption: "Encrypt Voice Data", encryptionHelp: "Enable or disable strong encryption of voice chat globally or on a per channel level:",
    encryptionDisabled: "Globally Disable Voice Chat Encryption", encryptionEnabled: "Globally Enable Voice Chat Encryption",
    encryptionPerChannel: "Configure Encryption per Channel",
    logging: "Logging", logClient: "Log User Events", logChannel: "Log Channel Events", logServer: "Log Server Events",
    logFiletransfer: "Log File Transfer Events", logPermissions: "Log Permission Events", logQuery: "Log ServerQuery Events",
    flood: "Flood Protection",
    floodInfo: "Flood protection works by assigning points to every action a user can do on your server. Some actions have more points than others, and once a threshold for points is reached, the user is blocked temporarily from doing anything. Flood points are reduced for each user per tick (500 milliseconds), allowing actions to be taken again if the user is temporarily blocked.",
    floodTick: "Points Reduced per Tick", floodTickHelp: "Set the amount of points reduced per tick.",
    floodCommand: "Points needed to Block Command", floodCommandHelp: "Set the amount of points a user needs to accumulate before their actions get temporarily blocked.",
    floodIp: "Points needed to Block IP Address", floodIpHelp: "Set the amount of points a user needs to accumulate before their IP address gets temporarily blocked.",
    floodProtection: "Flood Protection",
    floodProtectionInfo: "Flood protection works by assigning points to every action a user can do on your server. Some actions have more points than others, and once a threshold for points is reached, the user is blocked temporarily from doing anything. Flood points are reduced for each user per tick (500 milliseconds), allowing actions to be taken again if the user is temporarily blocked.",
    floodPointsReduced: "Points Reduced per Tick",
    floodPointsReducedHelp: "Set the amount of points reduced per tick.",
    floodBlockCommand: "Points needed to Block Command",
    floodBlockCommandHelp: "Set the amount of points a user needs to accumulate before their actions get temporarily blocked.",
    floodBlockIp: "Points needed to Block IP Address",
    floodBlockIpHelp: "Set the amount of points a user needs to accumulate before their IP address gets temporarily blocked.",
    misc: "Miscellaneous", speakerDimm: "Priority Speaker Volume Modifier", speakerDimmUnit: "Db",
    speakerDimmHelp: "Lower the volume of other users while a Priority Speaker is talking.",
    tempDeleteDelay: "Delete Delay for Empty Channels", seconds: "Seconds",
    tempDeleteHelp: "Specify a global preset for the time in seconds until an empty temporary channel is kept before deleting it.",
    unavailable: "Unavailable",
  },
  zh: {
    title: "服务器设置", advanced: "显示高级", basic: "隐藏高级",
    general: "常规", name: "名称", nameHint: "您的服务器名称", phonetic: "拼音名称",
    password: "密码", passwordHint: "您的服务器密码",
    passwordHelp: "设置服务器密码，以防止随机用户连接。",
    phoneticHint: "您的服务器拼音名称", phoneticHelp: "设置将由文本到语音合成引擎读出的拼音名称。",
    directory: "将服务器添加到公共目录",
    directoryHelp: "将服务器添加到官方服务器列表中，以便其他用户可以轻松找到您的 TeamSpeak 服务器。",
    limits: "用户数限制", maximum: "最大用户数", reserved: "预留空位",
    reservedHelp: "定义一系列只能由特权用户填充的预留空位。",
    defaultGroups: "默认组", serverGuest: "服务器访客", channelGuest: "频道访客",
    channelAdmin: "频道管理员",
    defaultGroupsHelp: "设置加入服务器或创建频道时分配给用户的默认组。",
    hosting: "托管",
    hostButtonImage: "按钮图像 URL",
    hostButtonImageHint: "您的服务器主机按钮图像 URL",
    hostButtonUrl: "按钮点击 URL",
    hostButtonUrlHint: "您的服务器主机按钮点击 URL",
    hostButtonTooltip: "按钮标签",
    hostButtonTooltipHint: "按钮的标签。",
    hostButtonHelp: "设置主机按钮以指向此 TeamSpeak 服务器的提供商或您自己的网站。",
    hostBanner: "服务器横幅",
    hostBannerUrl: "点击 URL",
    hostBannerUrlHint: "您的服务器横幅操作 URL",
    hostBannerGfxUrl: "图像 URL",
    hostBannerGfxUrlHint: "您的服务器横幅图像 URL",
    hostBannerGfxInterval: "刷新间隔",
    hostBannerGfxIntervalHelp: "设为 0 可关闭自动刷新，否则至少输入 60 秒。",
    hostBannerGfxIntervalInvalid: "请使用 0 关闭自动刷新，或输入至少 60 秒。",
    hostBannerMode: "横幅调整",
    hostBannerModeDisabled: "不调整",
    hostBannerModeStretch: "拉伸",
    hostBannerModeKeepRatio: "保持长宽比",
    hostBannerAdjustHelp: "从下面一组可能的横幅调整中进行选择：",
    hostBannerHelp: "设置单独的服务器横幅以定制 TeamSpeak 服务器的观感。",
    hostMessage: "主机消息",
    hostMessageHint: "您的服务器主机消息",
    hostMessageHelp: "设置主机消息以宣布维护或通知用户其他重要事件。 从下面一组消息类型中进行选择：",
    hostMessageDisabled: "禁用消息",
    hostMessageLog: "记录消息",
    hostMessagePopup: "显示消息",
    hostMessageDisconnect: "强制断开连接",
    bandwidth: "带宽",
    legacyDownloadBandwidth: "下载速度限制",
    legacyUploadBandwidth: "上传速度限制",
    legacyBandwidthHelp: "限制 TeamSpeak 服务器上传和下载的最大传输速度。",
    unlimitedHelp: "使用 -1 表示无限。",
    downloadQuota: "下载配额",
    uploadQuota: "上传配额",
    quotaHelp: "限制用户可以在 TeamSpeak 服务器上存储、上传和下载的数据量。",
    legacyBandwidthUnit: "KB/s",
    quotaUnit: "MiB",
    security: "安全", identityLevel: "最低身份安全级别",
    identityHelp: "所需的安全级别决定了用户在被认为有效连接到该服务器之前，必须花多长时间提高其身份质量。",
    encryption: "加密语音数据", encryptionHelp: "全局或在每个频道启用或禁用语音聊天的强加密：",
    encryptionDisabled: "全局禁用语音聊天加密", encryptionEnabled: "全局启用语音聊天加密",
    encryptionPerChannel: "每个频道配置加密",
    logging: "日志记录", logClient: "记录用户事件", logChannel: "记录频道事件", logServer: "记录服务器事件",
    logFiletransfer: "记录文件传输事件", logPermissions: "记录权限事件", logQuery: "记录 ServerQuery 事件",
    flood: "防洪",
    floodInfo: "防洪的工作原理是为用户在服务器上可以执行的每项操作分配点数。某些操作的点数比其他操作多，一旦达到点数阈值，就会暂时阻止用户进行任何操作。每个用户的洪水点数在每个时钟周期（500 毫秒）都会减少，这样被暂时阻止的用户也可以再次进行操作。",
    floodTick: "每个时钟周期减少的点数", floodTickHelp: "设置每个时钟周期减少的点数。",
    floodCommand: "阻止命令所需的点数", floodCommandHelp: "设置用户在其操作被暂时阻止前需要积累的点数。",
    floodIp: "阻止 IP 地址所需的点数", floodIpHelp: "设置用户在其 IP 地址被暂时阻止前需要积累的点数。",
    floodProtection: "防洪",
    floodProtectionInfo: "防洪的工作原理是为用户在服务器上可以执行的每项操作分配点数。某些操作的点数比其他操作多，一旦达到点数阈值，就会暂时阻止用户进行任何操作。每个用户的洪水点数在每个时钟周期（500 毫秒）都会减少，这样被暂时阻止的用户也可以再次进行操作。",
    floodPointsReduced: "每个时钟周期减少的点数",
    floodPointsReducedHelp: "设置每个时钟周期减少的点数。",
    floodBlockCommand: "阻止命令所需的点数",
    floodBlockCommandHelp: "设置用户在其操作被暂时阻止前需要积累的点数。",
    floodBlockIp: "阻止 IP 地址所需的点数",
    floodBlockIpHelp: "设置用户在其 IP 地址被暂时阻止前需要积累的点数。",
    misc: "其他", speakerDimm: "优先发言人音量调节", speakerDimmUnit: "Db",
    speakerDimmHelp: "当优先发言人发言时，降低其他用户的音量。",
    tempDeleteDelay: "空频道的删除延迟", seconds: "秒",
    tempDeleteHelp: "指定一个全局预设时间（以秒为单位），表示空的临时频道在被删除前保留的时间。",
    unavailable: "不可用",
  },
};
const passwordMask = "********";
const defaultGroupFields = [
  { key: "defaultServerGroup", label: "serverGuest", catalog: "server" },
  { key: "defaultChannelGroup", label: "channelGuest", catalog: "channel" },
  { key: "defaultChannelAdminGroup", label: "channelAdmin", catalog: "channel" },
];
const hostMessageModes = [
  { value: 0, label: "hostMessageDisabled" },
  { value: 1, label: "hostMessageLog" },
  { value: 2, label: "hostMessagePopup" },
  { value: 3, label: "hostMessageDisconnect" },
];
const hostBannerModes = [
  { value: 0, label: "hostBannerModeDisabled" },
  { value: 1, label: "hostBannerModeStretch" },
  { value: 2, label: "hostBannerModeKeepRatio" },
];
const floodProtectionFields = [
  { key: "antiFloodPointsTickReduce", label: "floodPointsReduced", help: "floodPointsReducedHelp" },
  { key: "antiFloodPointsNeededCommandBlock", label: "floodBlockCommand", help: "floodBlockCommandHelp" },
  { key: "antiFloodPointsNeededIpBlock", label: "floodBlockIp", help: "floodBlockIpHelp" },
];

function groupId(value) {
  return value === undefined || value === null ? "" : String(value);
}

function normalizeDefaultGroups(defaultGroups) {
  const normalize = entries => Array.isArray(entries) ? entries.flatMap(entry => {
    const id = groupId(entry?.id);
    if (!id || typeof entry.name !== "string") return [];
    return [{ id, name: entry.name, permanent: entry.permanent === true }];
  }) : [];
  return {
    server: normalize(defaultGroups?.server),
    channel: normalize(defaultGroups?.channel),
  };
}

export function createServerSettingsForm({ language, make, button, menuIcon, onChange }) {
  const copy = localized[language] ?? localized.en;
  const section = make("section", "server-settings-form");
  section.hidden = true;
  const header = make("div", "server-settings-header");
  const title = make("h3", "", copy.title);
  title.id = "server-settings-heading";
  section.setAttribute("aria-labelledby", title.id);
  const toggle = button(copy.advanced, () => {
    advanced = !advanced;
    syncAdvanced();
  });
  header.append(title, toggle);
  const cards = make("div", "server-settings-cards");
  section.append(header, cards);
  let advanced = false;
  let baseline = {};
  let passwordState;
  let defaultGroups = normalizeDefaultGroups();
  const inputs = new Map();
  const groupSelects = new Map();
  const modeGroups = new Map();

  function syncAdvanced() {
    section.dataset.advanced = String(advanced);
    const label = advanced ? copy.basic : copy.advanced;
    toggle.replaceChildren(menuIcon("item_expand"), document.createTextNode(label));
    toggle.title = label;
    toggle.setAttribute("aria-expanded", String(advanced));
  }

  function group(label, classes = "") {
    const card = make("section", classes ? "server-settings-card " + classes : "server-settings-card");
    card.append(make("h4", "", label));
    return card;
  }

  function field(card, key, label, type, {
    onlyAdvanced, placeholder, help, maxLength, minimum = 0, maximum = 2147483647, unit,
  } = {}) {
    if (key === "password" ? !passwordState : !Object.hasOwn(baseline, key)) return;
    const wrapper = make("div", onlyAdvanced ? "server-setting-advanced" : "");
    const row = make("div", "server-setting-row");
    const input = make("input");
    input.id = "server-setting-" + key;
    input.type = type;
    input.name = key;
    input.autocomplete = type === "password" ? "new-password" : "off";
    if (placeholder) input.placeholder = placeholder;
    if (type === "text") input.maxLength = maxLength ?? (key === "name" || key === "namePhonetic" ? 64 : 512);
    if (key === "name" || type === "number") input.required = true;
    if (type === "number") {
      input.min = String(minimum);
      input.max = String(maximum);
      input.step = "1";
    }
    if (type === "checkbox") input.checked = baseline[key];
    else if (type === "password") input.value = passwordState.required ? passwordMask : "";
    else input.value = baseline[key];
    input.addEventListener("input", () => {
      if (type === "password" && input.value.startsWith(passwordMask)) {
        input.value = passwordState.required ? passwordMask : "";
      }
      onChange();
    });
    inputs.set(key, input);
    const caption = make("label", "", label + ":");
    caption.htmlFor = input.id;
    row.append(caption, input);
    const describedBy = [];
    if (unit) {
      const unitLabel = make("span", "server-setting-unit", unit);
      unitLabel.id = input.id + "-unit";
      describedBy.push(unitLabel.id);
      row.append(unitLabel);
    }
    wrapper.append(row);
    if (help) {
      const description = make("p", "server-setting-help", help);
      description.id = input.id + "-help";
      describedBy.push(description.id);
      wrapper.append(description);
    }
    if (describedBy.length) input.setAttribute("aria-describedby", describedBy.join(" "));
    card.append(wrapper);
  }

  function hostMessageModeField(card, label) {
    if (!Object.hasOwn(baseline, "hostMessageMode")) return;
    const wrapper = make("div", "server-host-message-mode-field");
    const fieldset = make("fieldset", "server-host-message-modes");
    fieldset.append(make("legend", "server-setting-visually-hidden", label));
    const options = make("div", "server-host-message-mode-options");
    const radios = [];
    for (const mode of hostMessageModes) {
      const id = "server-setting-host-message-mode-" + mode.value;
      const radio = make("input");
      radio.type = "radio";
      radio.id = id;
      radio.name = "hostMessageMode";
      radio.value = String(mode.value);
      radio.addEventListener("change", () => {
        if (radio.checked) onChange();
      });
      const option = make("label", "server-host-message-mode");
      option.htmlFor = id;
      option.append(radio, make("span", "", copy[mode.label]));
      options.append(option);
      radios.push(radio);
    }
    fieldset.append(options);
    wrapper.append(fieldset);
    card.append(wrapper);
    const control = {
      key: "hostMessageMode",
      get value() {
        const selected = radios.find(radio => radio.checked);
        return selected ? Number(selected.value) : baseline.hostMessageMode;
      },
      set(next) {
        const selected = radios.find(radio => Number(radio.value) === Number(next));
        for (const radio of radios) radio.checked = radio === selected;
      },
      setPending(pending) {
        for (const radio of radios) radio.disabled = pending;
      },
    };
    modeGroups.set(control.key, control);
    control.set(baseline.hostMessageMode);
  }

  function hostBannerModeField(card, label) {
    if (!Object.hasOwn(baseline, "hostBannerMode")) return;
    const wrapper = make("div", "server-host-message-mode-field");
    const fieldset = make("fieldset", "server-host-message-modes");
    fieldset.append(make("legend", "server-setting-visually-hidden", label));
    const options = make("div", "server-host-message-mode-options");
    const radios = [];
    for (const mode of hostBannerModes) {
      const id = "server-setting-host-banner-mode-" + mode.value;
      const radio = make("input");
      radio.type = "radio";
      radio.id = id;
      radio.name = "hostBannerMode";
      radio.value = String(mode.value);
      radio.addEventListener("change", () => {
        if (radio.checked) onChange();
      });
      const option = make("label", "server-host-message-mode");
      option.htmlFor = id;
      option.append(radio, make("span", "", copy[mode.label]));
      options.append(option);
      radios.push(radio);
    }
    fieldset.append(options);
    wrapper.append(fieldset);
    card.append(wrapper);
    const control = {
      key: "hostBannerMode",
      get value() {
        const selected = radios.find(radio => radio.checked);
        return selected ? Number(selected.value) : baseline.hostBannerMode;
      },
      set(next) {
        const selected = radios.find(radio => Number(radio.value) === Number(next));
        for (const radio of radios) radio.checked = radio === selected;
      },
      setPending(pending) {
        for (const radio of radios) radio.disabled = pending;
      },
    };
    modeGroups.set(control.key, control);
    control.set(baseline.hostBannerMode);
  }

  function encryptionModeField(card, label) {
    if (!Object.hasOwn(baseline, "codecEncryptionMode")) return;
    const wrapper = make("div", "server-host-message-mode-field");
    const fieldset = make("fieldset", "server-host-message-modes");
    fieldset.append(make("legend", "server-setting-visually-hidden", label));
    const options = make("div", "server-host-message-mode-options");
    const modes = [
      { value: 1, label: "encryptionDisabled" },
      { value: 2, label: "encryptionEnabled" },
      { value: 0, label: "encryptionPerChannel" },
    ];
    const radios = [];
    for (const mode of modes) {
      const id = "server-setting-codec-encryption-" + mode.value;
      const radio = make("input");
      radio.type = "radio";
      radio.id = id;
      radio.name = "codecEncryptionMode";
      radio.value = String(mode.value);
      radio.addEventListener("change", () => { if (radio.checked) onChange(); });
      const option = make("label", "server-host-message-mode");
      option.htmlFor = id;
      option.append(radio, make("span", "", copy[mode.label]));
      options.append(option);
      radios.push(radio);
    }
    fieldset.append(options);
    wrapper.append(fieldset);
    card.append(wrapper);
    const control = {
      key: "codecEncryptionMode",
      get value() { return Number(radios.find(radio => radio.checked)?.value ?? baseline.codecEncryptionMode); },
      set(next) { const selected = radios.find(radio => Number(radio.value) === Number(next)); for (const radio of radios) radio.checked = radio === selected; },
      setPending(pending) { for (const radio of radios) radio.disabled = pending; },
    };
    modeGroups.set(control.key, control);
    control.set(baseline.codecEncryptionMode);
  }

  function defaultGroupField(grid, key, label, groups, helpId) {
    const wrapper = make("div", "server-default-group-column");
    const row = make("div", "server-setting-row server-default-group-label");
    const caption = make("label", "", label + ":");
    const id = "server-setting-" + key.replace(/[A-Z]/g, value => "-" + value.toLowerCase());
    caption.id = id + "-label";
    caption.htmlFor = id;
    row.append(caption);

    const select = make("div", "server-default-group-select");
    const trigger = make("button", "server-default-group-trigger");
    trigger.type = "button";
    trigger.id = id;
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", id + "-options");
    trigger.setAttribute("aria-describedby", helpId);
    const valueText = make("span", "server-default-group-value");
    valueText.id = id + "-value";
    trigger.setAttribute("aria-labelledby", caption.id + " " + valueText.id);
    trigger.append(valueText);

    const list = make("div", "server-default-group-options");
    list.id = id + "-options";
    list.setAttribute("role", "listbox");
    list.hidden = true;
    const entries = groups.map((entry, index) => {
      const option = make("button", "server-default-group-option", entry.name + (entry.permanent ? "" : " [temp]"));
      option.type = "button";
      option.id = id + "-option-" + index;
      option.tabIndex = -1;
      option.setAttribute("role", "option");
      option.addEventListener("pointerdown", event => event.preventDefault());
      option.addEventListener("pointerenter", () => {
        if (open && active !== index) {
          active = index;
          render();
        }
      });
      option.addEventListener("click", () => choose(entry.id));
      list.append(option);
      return { entry, option };
    });
    const byId = new Map(entries.map(item => [item.entry.id, item]));
    let value = "";
    let active = -1;
    let open = false;
    let disabled = false;

    function render() {
      valueText.textContent = byId.get(value)?.option.textContent ?? copy.unavailable;
      trigger.classList.toggle("is-unavailable", !byId.has(value));
      for (const [index, item] of entries.entries()) {
        const selected = item.entry.id === value;
        item.option.classList.toggle("is-selected", selected);
        item.option.classList.toggle("is-active", open && index === active);
        item.option.setAttribute("aria-selected", String(selected));
      }
      if (open && active >= 0 && entries[active]) trigger.setAttribute("aria-activedescendant", entries[active].option.id);
      else trigger.removeAttribute("aria-activedescendant");
    }

    function setActive(index) {
      if (!entries.length) return;
      active = Math.min(entries.length - 1, Math.max(0, index));
      render();
      entries[active].option.scrollIntoView?.({ block: "nearest" });
    }

    function close() {
      if (!open) return;
      open = false;
      list.hidden = true;
      select.dataset.open = "false";
      trigger.setAttribute("aria-expanded", "false");
      render();
    }

    function show() {
      if (open || disabled || !entries.length) return;
      open = true;
      list.hidden = false;
      select.dataset.open = "true";
      trigger.setAttribute("aria-expanded", "true");
      const bounds = trigger.getBoundingClientRect();
      const viewport = section.closest(".server-information-content")?.getBoundingClientRect();
      const above = bounds.top - Math.max(0, viewport?.top ?? 0);
      const below = Math.min(innerHeight, viewport?.bottom ?? innerHeight) - bounds.bottom;
      const menuHeight = Math.min(list.scrollHeight, 240);
      const opensAbove = below < menuHeight && above > below;
      select.dataset.above = String(opensAbove);
      list.style.maxHeight = Math.max(0, Math.min(menuHeight, opensAbove ? above : below)) + "px";
      setActive(active >= 0 ? active : 0);
    }

    function choose(next) {
      if (disabled || !byId.has(next)) return;
      value = next;
      close();
      active = 0;
      render();
      onChange();
      trigger.focus({ preventScroll: true });
    }

    function move(delta) {
      if (!open) return show();
      setActive((active < 0 ? delta > 0 ? -1 : 0 : active) + delta);
    }

    trigger.addEventListener("pointerdown", event => event.preventDefault());
    trigger.addEventListener("focus", show);
    trigger.addEventListener("click", () => {
      if (open) close();
      else {
        show();
        trigger.focus({ preventScroll: true });
      }
    });
    trigger.addEventListener("keydown", event => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if (event.key === "Tab" && open) {
        close();
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        move(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (event.key === "Home" && open) {
        event.preventDefault();
        setActive(0);
        return;
      }
      if (event.key === "End" && open) {
        event.preventDefault();
        setActive(entries.length - 1);
        return;
      }
      if ((event.key === "Enter" || event.key === " ") && open) {
        event.preventDefault();
        const next = entries[active]?.entry.id;
        if (next !== undefined) choose(next);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        show();
      }
    });
    select.addEventListener("focusout", event => {
      if (!select.contains(event.relatedTarget)) close();
    });

    select.append(trigger, list);
    wrapper.append(row, select);
    grid.append(wrapper);
    const control = {
      key,
      element: trigger,
      get value() { return value; },
      has: candidate => byId.has(groupId(candidate)),
      set(next) {
        const candidate = groupId(next);
        value = byId.has(candidate) ? candidate : "";
        close();
        render();
      },
      setPending(pending) {
        disabled = pending;
        trigger.disabled = pending;
        if (pending) close();
      },
      focus: () => trigger.focus({ preventScroll: true }),
    };
    groupSelects.set(key, control);
    control.set(baseline[key]);
    return control;
  }

  function read() {
    const changes = {};
    const expected = {};
    let valid = true;
    for (const [key, input] of inputs) {
      if (key === "password") continue;
      const value = input.type === "checkbox" ? input.checked : input.type === "number" ? input.valueAsNumber : input.value;
      if (key === "hostBannerGfxInterval") {
        input.setCustomValidity(value > 0 && value < 60 ? copy.hostBannerGfxIntervalInvalid : "");
      }
      if (!input.validity.valid || (key === "name" && !input.value.trim())) valid = false;
      const expectedValue = input.type === "number" ? Number(baseline[key]) : baseline[key];
      if (value !== expectedValue) {
        changes[key] = value;
        expected[key] = expectedValue;
      }
    }
    for (const [key, select] of groupSelects) {
      const value = groupId(select.value);
      if (value && value !== groupId(baseline[key])) {
        changes[key] = value;
        expected[key] = groupId(baseline[key]);
      }
    }
    for (const [key, control] of modeGroups) {
      if (control.value !== baseline[key]) {
        changes[key] = control.value;
        expected[key] = baseline[key];
      }
    }
    const password = inputs.get("password")?.value;
    const passwordChanged = password !== undefined && password !== (passwordState.required ? passwordMask : "");
    if (passwordChanged && /[\u0000-\u001f\u007f]/.test(password)) valid = false;
    return {
      changes, expected, valid,
      passwordChange: passwordChanged ? {
        value: password, expectedRequired: passwordState.required, revision: passwordState.revision,
      } : undefined,
    };
  }

  return {
    section,
    read,
    focus() {
      const input = [...inputs.values()].find(item => item.getClientRects().length);
      if (input) input.focus({ preventScroll: true });
      else [...groupSelects.values()].find(select => select.element.getClientRects().length)?.focus();
    },
    setPending(pending) {
      toggle.disabled = pending;
      for (const input of inputs.values()) input.disabled = pending;
      for (const select of groupSelects.values()) select.setPending(pending);
      for (const group of modeGroups.values()) group.setPending(pending);
    },
    forgetPassword() {
      const input = inputs.get("password");
      if (input) input.value = passwordState.required ? passwordMask : "";
    },
    setDefaultGroups(groups) {
      defaultGroups = normalizeDefaultGroups(groups);
    },
    start(values, password, keepEdits = false, groups = undefined) {
      const local = keepEdits ? read() : undefined;
      if (groups !== undefined) defaultGroups = normalizeDefaultGroups(groups);
      baseline = values;
      passwordState = password;
      inputs.clear();
      groupSelects.clear();
      modeGroups.clear();
      cards.replaceChildren();
      const general = group(copy.general, "server-settings-general");
      field(general, "name", copy.name, "text", { placeholder: copy.nameHint });
      field(general, "namePhonetic", copy.phonetic, "text",
        { onlyAdvanced: true, placeholder: copy.phoneticHint, help: copy.phoneticHelp });
      field(general, "password", copy.password, "password", { placeholder: copy.passwordHint, help: copy.passwordHelp });
      field(general, "webListEnabled", copy.directory, "checkbox", { onlyAdvanced: true, help: copy.directoryHelp });
      const limits = group(copy.limits);
      field(limits, "maxClients", copy.maximum, "number");
      field(limits, "reservedSlots", copy.reserved, "number", { help: copy.reservedHelp });
      const defaults = group(copy.defaultGroups, "server-setting-advanced server-settings-default-groups");
      const defaultGrid = make("div", "server-default-groups-grid");
      const help = make("p", "server-setting-help", copy.defaultGroupsHelp);
      help.id = "server-setting-default-groups-help";
      let discardedGroupDraft = false;
      for (const item of defaultGroupFields) {
        const draft = local?.changes[item.key];
        if (draft !== undefined && (!Object.hasOwn(baseline, item.key) ||
            !defaultGroups[item.catalog].some(option => option.id === draft))) discardedGroupDraft = true;
        if (!Object.hasOwn(baseline, item.key) || !defaultGroups[item.catalog].length) continue;
        const control = defaultGroupField(defaultGrid, item.key, copy[item.label], defaultGroups[item.catalog], help.id);
        if (draft !== undefined && control.has(draft)) control.set(draft);
      }
      if (defaultGrid.childElementCount) defaults.append(defaultGrid, help);
      const hasHostButton = ["hostButtonGfxUrl", "hostButtonUrl", "hostButtonTooltip"]
        .some(key => Object.hasOwn(baseline, key));
      const hasHostMessage = ["hostMessage", "hostMessageMode"]
        .some(key => Object.hasOwn(baseline, key));
      const hosting = group(copy.hosting, "server-setting-advanced server-settings-hosting");
      if (hasHostButton) {
        const hostButton = make("div", "server-hosting-section");
        field(hostButton, "hostButtonGfxUrl", copy.hostButtonImage, "text", {
          placeholder: copy.hostButtonImageHint,
          maxLength: 512,
        });
        field(hostButton, "hostButtonUrl", copy.hostButtonUrl, "text", {
          placeholder: copy.hostButtonUrlHint,
          maxLength: 512,
        });
        field(hostButton, "hostButtonTooltip", copy.hostButtonTooltip, "text", {
          placeholder: copy.hostButtonTooltipHint,
          maxLength: 50,
        });
        hostButton.append(make("p", "server-setting-help", copy.hostButtonHelp));
        hosting.append(hostButton);
      }
      if (hasHostMessage) {
        if (hasHostButton) hosting.append(make("hr", "server-hosting-divider"));
        const hostMessage = make("div", "server-hosting-section");
        field(hostMessage, "hostMessage", copy.hostMessage, "text", {
          placeholder: copy.hostMessageHint,
          maxLength: 200,
        });
        hostMessageModeField(hostMessage, copy.hostMessage);
        hostMessage.append(make("p", "server-setting-help", copy.hostMessageHelp));
        hosting.append(hostMessage);
      }
      const hasBandwidth = [
        "legacyDownloadBandwidth", "legacyUploadBandwidth", "downloadQuotaMiB", "uploadQuotaMiB",
      ].some(key => Object.hasOwn(baseline, key));
      let bandwidth;
      if (hasBandwidth) {
        bandwidth = group(copy.bandwidth, "server-setting-advanced server-settings-bandwidth");
        field(bandwidth, "legacyDownloadBandwidth", copy.legacyDownloadBandwidth, "number", {
          minimum: -1, unit: copy.legacyBandwidthUnit,
        });
        field(bandwidth, "legacyUploadBandwidth", copy.legacyUploadBandwidth, "number", {
          minimum: -1, unit: copy.legacyBandwidthUnit,
        });
        if (Object.hasOwn(baseline, "legacyDownloadBandwidth") || Object.hasOwn(baseline, "legacyUploadBandwidth")) {
          bandwidth.append(make("p", "server-setting-help", copy.legacyBandwidthHelp + " " + copy.unlimitedHelp));
        }
        field(bandwidth, "downloadQuotaMiB", copy.downloadQuota, "number", {
          minimum: -1, unit: copy.quotaUnit,
        });
        field(bandwidth, "uploadQuotaMiB", copy.uploadQuota, "number", {
          minimum: -1, unit: copy.quotaUnit,
        });
        if (Object.hasOwn(baseline, "downloadQuotaMiB") || Object.hasOwn(baseline, "uploadQuotaMiB")) {
          bandwidth.append(make("p", "server-setting-help", copy.quotaHelp + " " + copy.unlimitedHelp));
        }
      }
      let security;
      if (Object.hasOwn(baseline, "neededIdentitySecurityLevel") || Object.hasOwn(baseline, "codecEncryptionMode")) {
        security = group(copy.security, "server-setting-advanced server-settings-security");
        field(security, "neededIdentitySecurityLevel", copy.identityLevel, "number", {
          minimum: 8, maximum: 255, help: copy.identityHelp,
        });
        if (Object.hasOwn(baseline, "codecEncryptionMode")) {
          const encryptionLabel = make("div", "server-setting-row", copy.encryption + ":");
          security.append(encryptionLabel);
          encryptionModeField(security, copy.encryption);
          security.append(make("p", "server-setting-help", copy.encryptionHelp));
        }
      }
      let floodProtection;
      if (floodProtectionFields.some(({ key }) => Object.hasOwn(baseline, key))) {
        floodProtection = group(copy.floodProtection, "server-setting-advanced server-settings-flood-protection");
        floodProtection.append(
          make("p", "server-setting-help", copy.floodProtectionInfo),
          make("hr", "server-settings-divider"),
        );
        for (const item of floodProtectionFields) {
          field(floodProtection, item.key, copy[item.label], "number", {
            minimum: 1,
            help: copy[item.help],
          });
        }
      }
      let miscellaneous;
      if (Object.hasOwn(baseline, "prioritySpeakerDimmModificator") ||
          Object.hasOwn(baseline, "channelTempDeleteDelayDefault")) {
        miscellaneous = group(copy.misc, "server-setting-advanced server-settings-misc");
        field(miscellaneous, "prioritySpeakerDimmModificator", copy.speakerDimm, "number", {
          minimum: -100, unit: copy.speakerDimmUnit, help: copy.speakerDimmHelp,
        });
        field(miscellaneous, "channelTempDeleteDelayDefault", copy.tempDeleteDelay, "number", {
          minimum: 0, unit: copy.seconds, help: copy.tempDeleteHelp,
        });
      }
      const logKeys = ["logClient", "logChannel", "logServer", "logFiletransfer", "logPermissions", "logQuery"];
      let logging;
      if (logKeys.some(key => Object.hasOwn(baseline, key))) {
        logging = group(copy.logging, "server-setting-advanced server-settings-logging");
        for (const key of logKeys) {
          const labels = {
            logClient: copy.logClient, logChannel: copy.logChannel, logServer: copy.logServer,
            logFiletransfer: copy.logFiletransfer, logPermissions: copy.logPermissions, logQuery: copy.logQuery,
          };
          field(logging, key, labels[key], "checkbox");
        }
      }
      for (const card of [general, limits, defaults, hosting, bandwidth, security, floodProtection, miscellaneous, logging].filter(Boolean)) {
        if (card.childElementCount > 1) cards.append(card);
      }
      for (const [key, value] of Object.entries(local?.changes ?? {})) {
        const input = inputs.get(key);
        if (!input) continue;
        if (input.type === "checkbox") input.checked = value;
        else input.value = Number.isNaN(value) ? "" : value;
      }
      for (const [key, control] of modeGroups) {
        const value = local?.changes[key];
        if (value !== undefined) control.set(value);
      }
      if (local?.passwordChange && inputs.has("password")) inputs.get("password").value = local.passwordChange.value;
      syncAdvanced();
      return discardedGroupDraft;
    },
  };
}
