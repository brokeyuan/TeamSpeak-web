const COPY = Object.freeze({
  en: {
    attachments: "Attachments",
    avatars: "Avatars",
    created: "Created",
    createdTooltip: "Created",
    download: "Download",
    icons: "Server Icons",
    license: "License",
    loading: "Loading data",
    monthly: "Monthly Quota",
    more: "More Information",
    quota: "File Transfer Info",
    spaceUsed: "Space Used",
    unavailable: "File transfer information unavailable",
    unknown: "Unknown",
    upload: "Upload",
    users: "Users",
    channels: "Channels",
    uptime: "Uptime",
  },
  zh: {
    attachments: "附件",
    avatars: "头像",
    created: "已创建",
    createdTooltip: "创建时间",
    download: "下载",
    icons: "服务器图标",
    license: "许可证",
    loading: "正在加载数据",
    monthly: "每月配额",
    more: "更多信息",
    quota: "文件传输信息",
    spaceUsed: "已用空间",
    unavailable: "无法获取文件传输信息",
    unknown: "未知",
    upload: "上传",
    users: "用户",
    channels: "频道",
    uptime: "运行时间",
  },
});

const MAX_WIRE_BYTES = 0xffff_ffff_ffff_ffffn;
const NATIVE_MAX_QUOTA_BYTES = 0xffff_ffffn * 1024n ** 2n;
const SECONDS_PER_DAY = 86_400;
const MOMENT_SECONDS_PER_YEAR = 31_556_952;
const BINARY_UNITS = Object.freeze(["Bytes", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"]);
const LICENSE_NAMES = Object.freeze({
  3: "LAN License",
  4: "Non-Profit License",
  5: "Host Provider License",
  6: "Activation License",
  8: "Gamer License",
  9: "Sponsorship License",
  10: "Commercial License",
  11: "Educational License",
  12: "Event License",
});
const HOST_BUTTON_GLOBE_PATHS = Object.freeze([
  "M11 20.5C16.2467 20.5 20.5 16.2467 20.5 11C20.5 5.75329 16.2467 1.5 11 1.5C5.75329 1.5 1.5 5.75329 1.5 11C1.5 16.2467 5.75329 20.5 11 20.5Z",
  "M1.5 11.5H20.5",
  "M11 1.5C13.1886 4.10144 14.4324 7.47743 14.5 11C14.4324 14.5226 13.1886 17.8986 11 20.5C8.81138 17.8986 7.56759 14.5226 7.5 11C7.56759 7.47743 8.81138 4.10144 11 1.5Z",
]);

function normalizedLanguage(language) {
  return String(language ?? "").toLowerCase().startsWith("zh") ? "zh" : "en";
}

function localeTag(language) {
  return language === "zh" ? "zh-CN" : "en";
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function firstDefined(...values) {
  return values.find(value => value !== undefined && value !== null);
}

function wireInteger(value) {
  if (typeof value === "bigint") return value >= 0n && value <= MAX_WIRE_BYTES ? value : null;
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;
  }
  if (typeof value !== "string" || !/^\d{1,20}$/.test(value)) return null;
  const parsed = BigInt(value);
  return parsed <= MAX_WIRE_BYTES ? parsed : null;
}

function wireIntegerText(value) {
  const parsed = wireInteger(value);
  return parsed === null ? null : parsed.toString();
}

export function formatServerBytes(value) {
  const parsed = wireInteger(value);
  if (parsed === null) return "";
  let unit = 0;
  let divisor = 1n;
  while (unit < BINARY_UNITS.length - 1 && parsed >= divisor * 1024n) {
    unit += 1;
    divisor *= 1024n;
  }
  const hundredths = (parsed * 100n + divisor / 2n) / divisor;
  return (Number(hundredths) / 100).toLocaleString("en", {
    maximumFractionDigits: 2,
    useGrouping: false,
  }) + " " + BINARY_UNITS[unit];
}

export function serverTransferUse(usedRaw, limitRaw) {
  const used = wireInteger(usedRaw);
  const parsedLimit = wireInteger(limitRaw);
  if (used === null) return null;
  const cap = parsedLimit !== null && parsedLimit > NATIVE_MAX_QUOTA_BYTES
    ? NATIVE_MAX_QUOTA_BYTES
    : parsedLimit;
  return {
    label: formatServerBytes(used) + (cap === null ? "" : " / " + formatServerBytes(cap)),
    ratio: cap === null
      ? null
      : cap === 0n
        ? 0
        : used >= cap
          ? 1
          : Number(used) / Number(cap),
  };
}

export function normalizeTransferQuota(raw) {
  if (!isPlainObject(raw)) return null;
  const quota = {
    stored: wireIntegerText(firstDefined(raw.stored, raw.storageUsed, raw.used, raw.value)),
    storageQuota: wireIntegerText(firstDefined(raw.storageQuota, raw.storageLimit, raw.limit)),
    uploaded: wireIntegerText(firstDefined(raw.uploaded, raw.uploadUsed, raw.trafficUploaded)),
    uploadQuota: wireIntegerText(firstDefined(raw.uploadQuota, raw.uploadLimit, raw.trafficUploadLimit)),
    downloaded: wireIntegerText(firstDefined(raw.downloaded, raw.downloadUsed, raw.trafficDownloaded)),
    downloadQuota: wireIntegerText(firstDefined(raw.downloadQuota, raw.downloadLimit, raw.trafficDownloadLimit)),
  };
  return Object.values(quota).some(value => value !== null) ? quota : null;
}

export function resolveServerQuotas(info) {
  if (!isPlainObject(info)) {
    return { attachments: null, available: false, avatars: null, files: null, icons: null };
  }
  const nested = isPlainObject(info.quotas) ? info.quotas : {};
  const files = normalizeTransferQuota(firstDefined(
    info.fileQuota,
    info.transferQuota,
    nested.files,
    nested.file,
    {
      stored: firstDefined(info.storageUsed, info.usedStorage),
      storageQuota: firstDefined(info.storageQuota, info.storageLimit),
      uploaded: firstDefined(info.monthlyUploaded, info.uploaded),
      uploadQuota: info.uploadQuota,
      downloaded: firstDefined(info.monthlyDownloaded, info.downloaded),
      downloadQuota: info.downloadQuota,
    },
  ));
  const avatars = normalizeTransferQuota(firstDefined(
    info.avatarQuota,
    info.avatarsQuota,
    nested.avatars,
    nested.avatar,
  ));
  const icons = normalizeTransferQuota(firstDefined(
    info.iconQuota,
    info.iconsQuota,
    nested.icons,
    nested.icon,
  ));
  const attachments = normalizeTransferQuota(firstDefined(
    info.attachmentQuota,
    info.chatQuota,
    nested.attachments,
    nested.attachment,
  ));
  return {
    attachments,
    available: Boolean(files || avatars || icons || attachments),
    avatars,
    files,
    icons,
  };
}

function parsePort(value, fallback = null) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65_535 ? parsed : fallback;
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseServerConnection(input, explicitPort, explicitLabel) {
  let address = "";
  let port = explicitPort;
  let serverLabel = explicitLabel;
  if (isPlainObject(input)) {
    address = String(firstDefined(input.address, input.host, input.hostname, "")).trim();
    port = firstDefined(input.port, input.voicePort, explicitPort);
    serverLabel = firstDefined(input.serverLabel, input.label, input.name, explicitLabel);
  } else {
    address = String(input ?? "").trim();
  }
  address = safeDecode(address);
  if (/^ts3server:\/\//i.test(address)) {
    try {
      const parsed = new URL(address);
      address = parsed.hostname;
      port = firstDefined(
        parsed.port || undefined,
        parsed.searchParams.get("port") || undefined,
        port,
      );
      serverLabel = firstDefined(serverLabel || undefined, parsed.searchParams.get("name") || undefined);
    } catch {}
  }

  let host = address;
  let embeddedPort = null;
  const bracket = address.match(/^\[([^\]]+)](?::(\d+))?$/);
  if (bracket) {
    host = bracket[1];
    embeddedPort = parsePort(bracket[2], null);
  } else {
    const singleIpv4OrHost = address.match(/^([^:/\s]+):(\d+)$/);
    if (singleIpv4OrHost) {
      host = singleIpv4OrHost[1];
      embeddedPort = parsePort(singleIpv4OrHost[2], null);
    }
  }
  port = embeddedPort ?? parsePort(port, 9987);
  host = host.replace(/^\[|\]$/g, "").trim();
  const formattedHost = host.includes(":") ? `[${host}]` : host;
  const displayAddress = host && port !== null && port !== 9987
    ? `${formattedHost}:${port}`
    : formattedHost;
  const label = String(serverLabel ?? "").replace(/[\r\n\u0000-\u001f\u007f]+/g, " ").trim();
  return {
    address: host,
    displayAddress,
    port,
    serverLabel: label,
  };
}

export function serverAddressLabel(input, port, serverLabel) {
  const connection = parseServerConnection(input, port, serverLabel);
  if (!connection.displayAddress) return "";
  return connection.serverLabel
    ? `${connection.serverLabel} (${connection.displayAddress})`
    : connection.displayAddress;
}

function pluralUnit(count, singular, plural = singular + "s") {
  return `${count} ${count === 1 ? singular : plural}`;
}

function humanizedUnit(rawSeconds, language) {
  const seconds = Math.max(0, Math.floor(Number(rawSeconds) || 0));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(seconds / 3600);
  const days = Math.floor(seconds / SECONDS_PER_DAY);
  const months = Math.floor(days * 4800 / 146097);
  const years = Math.floor(days * 400 / 146097);
  let count;
  let unit;
  if (seconds < 45) {
    count = seconds;
    unit = "second";
  } else if (minutes <= 1) {
    count = 1;
    unit = "minute";
  } else if (minutes < 45) {
    count = minutes;
    unit = "minute";
  } else if (hours <= 1) {
    count = 1;
    unit = "hour";
  } else if (hours < 22) {
    count = hours;
    unit = "hour";
  } else if (days <= 1) {
    count = 1;
    unit = "day";
  } else if (days < 26) {
    count = days;
    unit = "day";
  } else if (months <= 1) {
    count = 1;
    unit = "month";
  } else if (months < 11) {
    count = months;
    unit = "month";
  } else if (years <= 1) {
    count = 1;
    unit = "year";
  } else {
    count = years;
    unit = "year";
  }
  if (language === "zh") {
    const names = { second: "几秒", minute: "分钟", hour: "小时", day: "天", month: "个月", year: "年" };
    return { count, text: unit === "second" ? names.second : `${count} ${names[unit]}`, unit };
  }
  if (unit === "second") return { count, text: "a few seconds", unit };
  if (count === 1) {
    const article = unit === "hour" ? "an " : "a ";
    return { count, text: article + unit, unit };
  }
  return { count, text: pluralUnit(count, unit), unit };
}

export function momentHumanizeSeconds(rawSeconds, language = "en") {
  return humanizedUnit(rawSeconds, normalizedLanguage(language)).text;
}

export function momentRelativeSeconds(rawSeconds, language = "en") {
  const normalized = normalizedLanguage(language);
  const seconds = Number(rawSeconds) || 0;
  const past = seconds <= 0;
  const amount = humanizedUnit(Math.abs(seconds), normalized).text;
  if (normalized === "zh") return amount + (past ? "前" : "内");
  return past ? amount + " ago" : "in " + amount;
}

function exactDurationPart(count, unit, language) {
  if (language === "zh") {
    const labels = { year: "年", day: "天", hour: "小时", minute: "分钟", second: "秒" };
    return `${count} ${labels[unit]}`;
  }
  return pluralUnit(count, unit);
}

export function formatExactDuration(rawSeconds, language = "en") {
  const normalized = normalizedLanguage(language);
  let remainder = Math.max(0, Math.floor(Number(rawSeconds) || 0));
  const years = Math.floor(remainder / MOMENT_SECONDS_PER_YEAR);
  remainder %= MOMENT_SECONDS_PER_YEAR;
  const days = Math.floor(remainder / SECONDS_PER_DAY);
  remainder %= SECONDS_PER_DAY;
  const hours = Math.floor(remainder / 3600);
  remainder %= 3600;
  const minutes = Math.floor(remainder / 60);
  const seconds = remainder % 60;
  const parts = [];
  if (years) parts.push(exactDurationPart(years, "year", normalized));
  if (days) parts.push(exactDurationPart(days, "day", normalized));
  if (hours) parts.push(exactDurationPart(hours, "hour", normalized));
  if (minutes) parts.push(exactDurationPart(minutes, "minute", normalized));
  parts.push(exactDurationPart(seconds, "second", normalized));
  return parts.join(" ");
}

export function relativeCreationLabel(createdSeconds, nowSeconds, language = "en") {
  const created = Number(createdSeconds);
  if (!Number.isFinite(created) || created <= 0) {
    return COPY[normalizedLanguage(language)].unknown;
  }
  const now = Number.isFinite(Number(nowSeconds)) ? Number(nowSeconds) : Date.now() / 1000;
  return momentRelativeSeconds(created - now, language);
}

export function formatCreationTime(createdSeconds, language = "en") {
  const created = Number(createdSeconds);
  if (!Number.isFinite(created) || created <= 0) return null;
  return new Date(created * 1000).toLocaleString(localeTag(normalizedLanguage(language)));
}

function factsElement(tag, classes, value) {
  const element = document.createElement(tag);
  if (classes) element.className = classes;
  if (value !== undefined) element.textContent = value;
  return element;
}

function hostButtonGlobeIcon() {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("role", "presentation");
  icon.setAttribute("width", "22");
  icon.setAttribute("height", "22");
  icon.setAttribute("viewBox", "0 0 22 22");
  icon.setAttribute("name", "globe");
  icon.setAttribute("shape-rendering", "geometricPrecision");
  icon.setAttribute("class", "tsv-icon");
  icon.setAttribute("style", "fill:none;");
  for (const pathData of HOST_BUTTON_GLOBE_PATHS) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", pathData);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.75");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("class", "tsv-icon-base-stroke");
    icon.append(path);
  }
  return icon;
}

function iconBox(menuIcon, name) {
  const box = factsElement("span", "server-quota-icon");
  box.append(menuIcon(name));
  return box;
}

function meter(usage, label) {
  const bar = factsElement("div", "server-quota-bar");
  bar.setAttribute("role", "meter");
  bar.setAttribute("aria-label", label);
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", "1");
  bar.setAttribute("aria-valuenow", String(usage.ratio));
  bar.setAttribute("aria-valuetext", usage.label);
  const fill = factsElement("div", "server-quota-fill");
  fill.style.width = 100 * usage.ratio + "%";
  bar.append(fill);
  return bar;
}

function quotaLine(menuIcon, icon, label, usage) {
  const line = factsElement("div", "server-transfer-quota-line");
  line.append(
    iconBox(menuIcon, icon),
    factsElement("p", "server-transfer-quota-label", label + ":"),
    factsElement("p", "server-transfer-quota-value", usage.label),
  );
  return line;
}

function quotaInfoCard(menuIcon, quota, {
  icon,
  kind,
  label,
  noTraffic = false,
  showBars = false,
}) {
  const card = factsElement(
    "div",
    "ts-card ts-widget ts-transfer-quota-outer server-transfer-quota-outer",
  );
  card.dataset.quotaKind = kind;
  const info = factsElement(
    "div",
    "server-transfer-quota-info" + (noTraffic ? " compact" : ""),
  );
  const stored = serverTransferUse(quota.stored, quota.storageQuota);
  if (stored) {
    info.append(quotaLine(menuIcon, icon, label, stored));
    if (showBars) info.append(meter(stored, label));
  }
  if (!noTraffic) {
    const upload = serverTransferUse(quota.uploaded, quota.uploadQuota);
    const download = serverTransferUse(quota.downloaded, quota.downloadQuota);
    if (upload || download) info.append(factsElement("div", "server-quota-period", COPY.en.monthly));
    if (upload) {
      info.append(quotaLine(menuIcon, "upload", COPY.en.upload, upload), meter(upload, COPY.en.upload));
    }
    if (download) {
      info.append(quotaLine(menuIcon, "download", COPY.en.download, download), meter(download, COPY.en.download));
    }
  }
  card.append(info);
  return { card, info };
}

function updateCopyLabels(container, text) {
  const monthly = container.querySelector?.(".server-quota-period");
  if (monthly) monthly.textContent = text.monthly;
  for (const line of container.querySelectorAll?.(".server-transfer-quota-line") ?? []) {
    const label = line.querySelector?.(".server-transfer-quota-label")?.textContent?.replace(/:$/, "");
    if (label === COPY.en.upload) line.querySelector(".server-transfer-quota-label").textContent = text.upload + ":";
    else if (label === COPY.en.download) line.querySelector(".server-transfer-quota-label").textContent = text.download + ":";
  }
  for (const row of container.querySelectorAll?.(":scope > .server-transfer-quota-outer") ?? []) {
    const value = row.querySelector?.(".server-transfer-quota-label");
    if (row.dataset.quotaKind === "avatars") value.textContent = text.avatars + ":";
    else if (row.dataset.quotaKind === "icons") value.textContent = text.icons + ":";
    else if (row.dataset.quotaKind === "attachments") value.textContent = text.attachments + ":";
    else if (row.dataset.quotaKind === "files") value.textContent = text.spaceUsed + ":";
  }
}

function connectionInput(connectionAddress, info) {
  let connected;
  try {
    connected = connectionAddress?.();
  } catch {}
  const structured = firstDefined(info?.connectInfo, info?.connection, info?.serverConnection);
  if (isPlainObject(connected)) return connected;
  if (isPlainObject(structured)) {
    return {
      ...structured,
      address: firstDefined(structured.address, structured.host, connected),
      port: firstDefined(structured.port, info?.voicePort),
      serverLabel: firstDefined(structured.serverLabel, info?.serverLabel),
    };
  }
  return {
    address: firstDefined(connected, info?.serverAddress, info?.address, ""),
    port: firstDefined(info?.voicePort, info?.port),
    serverLabel: firstDefined(info?.serverLabel, info?.connectionLabel),
  };
}

export function createServerFacts({ language, menuIcon, connectionAddress }) {
  const currentLanguage = normalizedLanguage(language);
  const text = COPY[currentLanguage];
  const locale = localeTag(currentLanguage);
  const quota = factsElement(
    "details",
    "ts-card ts-widget ts-transfer-quota-outer server-transfer-quota",
  );
  quota.dataset.quotaKind = "files";
  const expand = factsElement("summary", "", text.quota);
  expand.append(menuIcon("item_expand"));
  const quotaBody = factsElement("div", "server-quota-body");
  quota.append(expand, quotaBody);
  const facts = factsElement(
    "div",
    "ts-accordion-item tsv-width-fill tsv-server-info-grid no-big-card server-facts-grid",
  );
  const footer = factsElement("div", "tsv-server-info-footer server-facts-footer");
  let quotaInput;
  let factsInput;

  function createStructuredQuota(quotas) {
    const fragment = document.createDocumentFragment();
    if (quotas.files) {
      const { card, info } = quotaInfoCard(menuIcon, quotas.files, {
        icon: "mode_files",
        kind: "files",
        label: text.spaceUsed,
        noTraffic: false,
        showBars: true,
      });
      info.querySelector(".server-quota-period")?.replaceChildren(document.createTextNode(text.monthly));
      fragment.append(card);
    }
    const extras = [
      { icon: "contacts_native", kind: "avatars", label: text.avatars, quota: quotas.avatars, showBars: false },
      { icon: "server_icons", kind: "icons", label: text.icons, quota: quotas.icons, showBars: false },
      {
        icon: "generic_file_attachment",
        kind: "attachments",
        label: text.attachments,
        quota: quotas.attachments,
        showBars: true,
      },
    ];
    for (const extra of extras) {
      if (!extra.quota) continue;
      const { card, info } = quotaInfoCard(menuIcon, extra.quota, {
        ...extra,
        noTraffic: true,
      });
      const label = info.querySelector(".server-transfer-quota-label");
      if (label) label.textContent = extra.label + ":";
      fragment.append(card);
    }
    return fragment;
  }

  function legacyQuotaBody(files) {
    const fragment = document.createDocumentFragment();
    const stored = serverTransferUse(files?.stored, files?.storageQuota);
    const upload = serverTransferUse(files?.uploaded, files?.uploadQuota);
    const download = serverTransferUse(files?.downloaded, files?.downloadQuota);
    if (stored) {
      if (files === undefined || files?.stored !== undefined) {
        fragment.append(quotaLine(menuIcon, "mode_files", text.spaceUsed, stored), meter(stored, text.spaceUsed));
      }
    }
    if (upload || download) fragment.append(factsElement("div", "server-quota-period", text.monthly));
    if (upload) fragment.append(quotaLine(menuIcon, "upload", text.upload, upload), meter(upload, text.upload));
    if (download) fragment.append(quotaLine(menuIcon, "download", text.download, download), meter(download, text.download));
    return fragment;
  }

  function twoRows(icon, labelA, valueA, labelB, valueB, tooltip) {
    const card = factsElement(
      "section",
      "tsv-server-info-grid-item ts-card ts-widget server-facts-card",
    );
    const stack = factsElement("div", "server-facts-stack");
    function row(label, value, className) {
      const line = factsElement("div", className);
      line.append(
        factsElement("span", "server-fact-label", label + ": "),
        factsElement("span", "server-fact-value", value),
      );
      return line;
    }
    stack.append(row(labelA, valueA, "server-fact-primary"), row(labelB, valueB, "server-fact-secondary"));
    const glyph = menuIcon(icon);
    const glyphBox = factsElement("span", "server-fact-icon");
    glyphBox.append(glyph);
    if (tooltip) {
      const indicator = factsElement("span", "server-fact-icon server-fact-info");
      indicator.tabIndex = 0;
      indicator.setAttribute("aria-label", labelA);
      indicator.setAttribute("aria-describedby", "server-fact-uptime-tooltip");
      indicator.append(glyph);
      const tip = factsElement("div", "server-fact-tooltip", tooltip);
      tip.id = "server-fact-uptime-tooltip";
      tip.setAttribute("role", "tooltip");
      card.append(indicator, stack, tip);
    } else {
      card.append(glyphBox, stack);
    }
    return card;
  }

  function update(info) {
    facts.hidden = footer.hidden = !info;
    if (!info) {
      quota.hidden = true;
      return;
    }
    const quotas = resolveServerQuotas(info);
    const hasLegacyTraffic = info.monthlyUploaded !== undefined || info.monthlyDownloaded !== undefined;
    quota.hidden = !(info.voicePort || info.propertiesAvailable !== undefined || quotas.available || hasLegacyTraffic);
    const quotaKey = JSON.stringify([quotas, info.propertiesAvailable, info.monthlyUploaded, info.monthlyDownloaded]);
    if (quotaKey !== quotaInput) {
      quotaInput = quotaKey;
      quotaBody.replaceChildren();
      if (quotas.available) quotaBody.append(createStructuredQuota(quotas));
      else if (hasLegacyTraffic) quotaBody.append(legacyQuotaBody(quotas.files));
      else {
        quotaBody.append(factsElement(
          "p",
          "server-quota-waiting",
          info.propertiesAvailable === undefined ? text.loading : text.unavailable,
        ));
      }
    }
    updateCopyLabels(quotaBody, text);

    const online = Math.max(0, Number(info.clientsOnline || 0) - Number(info.queryClientsOnline ?? 0));
    const haveStats = !info.voicePort || info.queryClientsOnline !== undefined || Number(info.clientsOnline) >= 0;
    const ageLabel = relativeCreationLabel(info.created, Date.now() / 1000, currentLanguage);
    const factsKey = JSON.stringify([
      haveStats,
      online,
      info.maxClients,
      info.channelsOnline,
      info.uptime,
      info.created,
      ageLabel,
      info.hostButtonUrl,
      info.hostButtonTooltip,
    ]);
    if (factsKey !== factsInput) {
      factsInput = factsKey;
      const usage = twoRows(
        "server_info_users",
        text.users,
        (haveStats ? online : "—") + " / " + info.maxClients,
        text.channels,
        haveStats ? info.channelsOnline : "—",
      );
      const uptime = formatExactDuration(info.uptime, currentLanguage);
      const createdTime = formatCreationTime(info.created, currentLanguage);
      const delimiter = currentLanguage === "zh" ? "：" : ": ";
      const tip = haveStats
        ? text.uptime + delimiter + formatExactDuration(info.uptime, currentLanguage) + "\n"
          + text.createdTooltip + delimiter + (createdTime ?? text.unknown)
        : undefined;
      const duration = twoRows(
        "mode_info",
        text.uptime,
        haveStats ? momentHumanizeSeconds(info.uptime, currentLanguage) : "—",
        text.created,
        ageLabel,
        tip,
      );
      duration.dataset.exactDuration = uptime;
      facts.replaceChildren(usage, duration);
      const hostUrl = safeHostButtonUrl(info.hostButtonUrl);
      if (hostUrl) {
        const card = factsElement(
          "a",
          "tsv-server-info-grid-item ts-card ts-widget server-facts-card server-facts-link",
        );
        card.href = hostUrl;
        card.target = "_blank";
        card.rel = "noopener noreferrer";
        const lines = factsElement("div", "server-facts-stack");
        lines.append(
          factsElement("div", "server-fact-primary", info.hostButtonTooltip || text.more),
          factsElement("div", "server-fact-secondary", info.hostButtonUrl),
        );
        const glyphBox = factsElement("span", "server-fact-icon");
        glyphBox.append(hostButtonGlobeIcon());
        card.append(glyphBox, lines);
        facts.append(card);
      }
    }
    const connection = parseServerConnection(connectionInput(connectionAddress, info));
    const address = serverAddressLabel(connection);
    const version = [info.version?.split(" [")[0], info.platform].filter(Boolean).join(" • ");
    footer.replaceChildren();
    for (const value of [address, version, LICENSE_NAMES[info.licenseType]].filter(Boolean)) {
      footer.append(factsElement("p", "", value));
    }
  }

  return { quota, facts, footer, update };
}

export function safeHostButtonUrl(value) {
  try {
    const url = new URL(String(value));
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
