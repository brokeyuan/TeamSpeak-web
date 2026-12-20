import {
  BANNER_LOAD_STATE,
  bannerCacheDecision,
  bannerCacheKey,
  bannerImageUrl,
  bannerInlineStyle,
  externalBannerUrl,
  hasHostBanner,
  nextBannerLoadState,
  normalizedBannerInterval,
  resolveBannerFile,
} from "./server-host-banner.js";

const bannerKeys = [
  "hostBannerUrl",
  "hostBannerGfxUrl",
  "hostBannerGfxInterval",
  "hostBannerMode",
];

const copy = {
  en: {
    information: "Set an individual server banner to customize the look and feel of your TeamSpeak Server.",
    imageUrl: "Image URL",
    imagePlaceholder: "Your Server Banner Image URL",
    openUrl: "Click URL",
    openPlaceholder: "Your Server Banner Action URL",
    refreshInterval: "Refresh every",
    second: "Second",
    seconds: "Seconds",
    adjustment: "Choose from a set of possible banner adjustments below:",
    disabled: "Do not adjust",
    stretch: "Stretch",
    keepRatio: "Keep aspect ratio",
    edit: "Edit Banner",
    accept: "Finish Banner Editing",
    openLink: "Open Banner URL",
    invalidInterval: "Use 0 to disable automatic refresh, or enter at least 60 seconds.",
  },
  zh: {
    information: "设置单独的服务器横幅以定制 TeamSpeak 服务器的观感。",
    imageUrl: "图像 URL",
    imagePlaceholder: "您的服务器横幅图像 URL",
    openUrl: "点击 URL",
    openPlaceholder: "您的服务器横幅操作 URL",
    refreshInterval: "刷新间隔",
    seconds: "秒",
    adjustment: "从下面一组可能的横幅调整中进行选择：",
    disabled: "不调整",
    stretch: "拉伸",
    keepRatio: "保持长宽比",
    edit: "编辑服务器横幅",
    accept: "完成服务器横幅编辑",
    openLink: "打开服务器横幅链接",
    invalidInterval: "请使用 0 关闭自动刷新，或输入至少 60 秒。",
  },
};

const modes = [
  { value: 0, label: "disabled", icon: "item_decline" },
  { value: 1, label: "stretch", icon: "window_collapse_left" },
  { value: 2, label: "keepRatio", icon: "window_collapse" },
];

export const HOST_BANNER_ROOT_CLASSES = Object.freeze([
  "ts-card",
  "ts-widget",
  "full",
  "no-padding",
  "tsv-server-host-banner",
]);

export function hostBannerBodyClass(hasImage) {
  return hasImage ? "tsv-server-host-banner-container" : "";
}

function make(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function bannerValue(value) {
  return Object.hasOwn(value ?? {}, "hostBannerGfxUrl") ||
    Object.hasOwn(value ?? {}, "hostBannerUrl") ||
    Object.hasOwn(value ?? {}, "hostBannerGfxInterval") ||
    Object.hasOwn(value ?? {}, "hostBannerMode");
}

function fieldValue(value, key, fallback) {
  return Object.hasOwn(value ?? {}, key) ? value[key] : fallback;
}

export function createServerHostBanner({
  host,
  language,
  menuIcon,
  serverId = () => "",
  imageResolver,
  onChange = () => {},
}) {
  const text = copy[language] ?? copy.en;
  let active = true;
  let committed = {};
  let values = {};
  let editing = false;
  let editable = false;
  let overlayOpen = false;
  let pending = false;
  let loadState = BANNER_LOAD_STATE.start;
  let cacheBuster = 0;
  let refreshTimer = 0;
  let renderVersion = 0;
  let cancelFile = null;

  host.classList.remove("server-information-banner");
  host.classList.add(...HOST_BANNER_ROOT_CLASSES);
  let body = make("div", hostBannerBodyClass(false));
  const overlay = make("div", "tsv-server-info-banner-edit-overlay");
  overlay.hidden = true;

  const overlayCard = make("div", "ts-card ts-sidebar-card full");
  overlayCard.append(make("div", "ts-information-row", text.information));

  const imageLabel = make("label", "ts-option-label", `${text.imageUrl}:`);
  const imageInput = make("input", "ts-input");
  imageLabel.htmlFor = "host-banner-gfx-url";
  imageInput.id = "host-banner-gfx-url";
  const imageRow = make("div", "ts-option-row");
  imageRow.append(imageLabel, imageInput);
  imageInput.type = "url";
  imageInput.maxLength = 512;
  imageInput.placeholder = text.imagePlaceholder;

  const openLabel = make("label", "ts-option-label", `${text.openUrl}:`);
  const openInput = make("input", "ts-input");
  openLabel.htmlFor = "host-banner-url";
  openInput.id = "host-banner-url";
  const openRow = make("div", "ts-option-row");
  openRow.append(openLabel, openInput);
  openInput.type = "url";
  openInput.maxLength = 512;
  openInput.placeholder = text.openPlaceholder;

  const intervalLabel = make("label", "ts-option-label", `${text.refreshInterval}:`);
  const intervalField = make("div", "server-information-banner-number");
  const intervalInput = make("input", "ts-input");
  intervalInput.id = "host-banner-refresh-interval";
  intervalLabel.htmlFor = intervalInput.id;
  const intervalUnit = make("span", "", text.seconds);
  intervalInput.type = "number";
  intervalInput.min = "0";
  intervalInput.step = "1";
  intervalField.append(intervalInput, intervalUnit);
  const intervalRow = make("div", "ts-option-row");
  intervalRow.append(intervalLabel, intervalField);

  overlayCard.append(imageRow, openRow, intervalRow);
  const adjustment = make("div", "ts-information-row", text.adjustment);
  overlayCard.append(adjustment);
  const segmented = make("div", "tsv-segmented-control tsv-server-info-banner-segmented");
  segmented.setAttribute("role", "group");
  segmented.setAttribute("aria-label", text.adjustment);
  const selectedModeButton = make("button", "tsv-segmented-button tsv-action active");
  selectedModeButton.type = "button";
  selectedModeButton.setAttribute("aria-haspopup", "menu");
  selectedModeButton.setAttribute("aria-expanded", "false");
  const selectedModeIcon = make("span", "tsv-server-info-banner-segment-icon");
  const selectedModeLabel = make("span", "tsv-server-info-banner-segment-label");
  selectedModeButton.append(selectedModeIcon, selectedModeLabel);
  const revealModeButton = make("button", "tsv-segmented-button tsv-action tsv-segment-control-reveal");
  revealModeButton.type = "button";
  revealModeButton.setAttribute("aria-label", text.adjustment);
  revealModeButton.setAttribute("aria-haspopup", "menu");
  revealModeButton.setAttribute("aria-expanded", "false");
  revealModeButton.append(menuIcon("item_expand"));
  segmented.append(selectedModeButton, revealModeButton);

  const modeMenu = make("div", "ts-context-menu tsv-server-info-banner-segment-menu");
  modeMenu.hidden = true;
  modeMenu.setAttribute("role", "menu");
  modeMenu.setAttribute("aria-label", text.adjustment);
  const modeButtons = new Map();
  for (const mode of modes) {
    const control = make("button", "tsv-server-info-banner-segment-menu-item");
    control.type = "button";
    control.setAttribute("role", "menuitemradio");
    control.dataset.mode = String(mode.value);
    control.title = text[mode.label];
    control.setAttribute("aria-label", text[mode.label]);
    control.setAttribute("aria-checked", "false");
    control.append(menuIcon(mode.icon));
    const label = make("span", "", text[mode.label]);
    control.append(label);
    modeMenu.append(control);
    modeButtons.set(mode.value, control);
    control.addEventListener("click", () => {
      if (pending) return;
      values.hostBannerMode = mode.value;
      renderMode();
      renderBanner();
      onChange();
      closeModeMenu(true);
    });
  }
  const segmentedRow = make("div", "tsv-bar ts-option-row");
  segmentedRow.append(segmented);
  overlayCard.append(segmentedRow);
  overlay.append(overlayCard);
  document.body.append(modeMenu);

  const editButton = make("button", "tsv-action-subtle tsv-server-info-banner-edit-button");
  editButton.type = "button";
  editButton.append(menuIcon("item_edit"));
  editButton.addEventListener("click", () => {
    if (!active || pending || !canEdit()) return;
    setOverlayOpen(!overlayOpen);
  });

  const validation = make("p", "server-information-banner-validation");
  validation.setAttribute("role", "status");
  validation.hidden = true;
  overlayCard.append(validation);

  host.append(body, overlay, editButton);

  function canEdit() {
    return editable && (bannerValue(committed) || bannerValue(values));
  }

  function displayValues() {
    return editing ? values : committed;
  }

  function applyBannerModeStyle(image, mode) {
    image.style.width = "";
    image.style.maxHeight = "";
    Object.assign(image.style, bannerInlineStyle(mode));
  }

  function renderBanner() {
    const current = displayValues();
    const sourceValue = String(current.hostBannerGfxUrl ?? "");
    const source = bannerImageUrl(sourceValue, {
      serverId: serverId(),
      cacheBuster,
    });
    const title = String(current.hostBannerUrl ?? "");
    const link = externalBannerUrl(title);
    const showImage = hasHostBanner({ value: source, loadState });
    const existingImage = body.querySelector(":scope > img");
    if (showImage && existingImage?.dataset.source === source) {
      applyBannerModeStyle(existingImage, current.hostBannerMode);
      updateBannerLink(link);
      return;
    }
    const version = ++renderVersion;
    cancelFile?.();
    cancelFile = null;
    const nextBody = make("div", hostBannerBodyClass(showImage));
    let image;

    if (showImage) {
      image = make("img");
      image.alt = "";
      image.dataset.source = source;
      applyBannerModeStyle(image, current.hostBannerMode);
      image.addEventListener("load", () => {
        if (!active || version !== renderVersion) return;
        loadState = nextBannerLoadState(loadState, "load");
        image.dataset.loadState = loadState;
        cancelFile = null;
      });
      function onFailure() {
        if (!active || version !== renderVersion) return;
        const next = nextBannerLoadState(loadState, "error");
        if (next === loadState) return;
        loadState = next;
        renderBanner();
      }
      image.addEventListener("error", onFailure);
      if (source.startsWith("ts3image:")) {
        void resolveBannerFile(sourceValue, imageResolver).then(file => {
          if (!active || version !== renderVersion) {
            file?.cancel?.();
            return;
          }
          if (!file?.url) return onFailure();
          cancelFile = file.cancel;
          image.src = file.url;
        }).catch(onFailure);
      } else {
        image.src = source;
      }
    }

    if (showImage && link) {
      const openLink = make("a", "tsv-action-subtle tsv-server-info-host-banner-button");
      openLink.href = link;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.title = text.openLink;
      openLink.setAttribute("aria-label", text.openLink);
      openLink.append(menuIcon("server_link_disclosure"));
      nextBody.append(openLink);
    }

    if (showImage) {
      image.dataset.loadState = loadState;
      nextBody.append(image);
    } else {
      const fallback = make("div", "tsv-server-info-default-banner");
      if (!editing) fallback.append(menuIcon("teamspeak_logo"));
      const logo = fallback.querySelector("svg");
      if (logo) logo.classList.add("tsv-server-info-default-banner-icon");
      nextBody.append(fallback);
    }

    body.replaceWith(nextBody);
    body = nextBody;
  }

  function updateBannerLink(link) {
    let openLink = body.querySelector(".tsv-server-info-host-banner-button");
    if (!link) {
      openLink?.remove();
      return;
    }
    if (!openLink) {
      openLink = make("a", "tsv-action-subtle tsv-server-info-host-banner-button");
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.title = text.openLink;
      openLink.setAttribute("aria-label", text.openLink);
      openLink.append(menuIcon("server_link_disclosure"));
      body.prepend(openLink);
    }
    openLink.href = link;
  }

  function renderMode() {
    const selectedMode = modes.find((mode) => Number(values.hostBannerMode ?? 0) === mode.value) ?? modes[0];
    selectedModeIcon.replaceChildren(menuIcon(selectedMode.icon));
    selectedModeLabel.textContent = text[selectedMode.label];
    selectedModeButton.title = text[selectedMode.label];
    selectedModeButton.setAttribute("aria-label", text[selectedMode.label]);

    for (const [value, control] of modeButtons) {
      const selected = Number(values.hostBannerMode ?? 0) === value;
      control.classList.toggle("is-selected", selected);
      control.hidden = selected;
      control.setAttribute("aria-checked", String(selected));
    }
  }

  function visibleModeMenuItems() {
    return [...modeMenu.querySelectorAll(".tsv-server-info-banner-segment-menu-item")]
      .filter((item) => !item.hidden && !item.disabled);
  }

  function positionModeMenu() {
    if (modeMenu.hidden) return;
    modeMenu.style.left = "0px";
    modeMenu.style.top = "0px";
    const anchor = selectedModeButton.getBoundingClientRect();
    const menu = modeMenu.getBoundingClientRect();
    const margin = 8;
    const left = Math.max(margin, Math.min(
      window.innerWidth - menu.width - margin,
      anchor.right - menu.width,
    ));
    const below = anchor.bottom + 2;
    const top = below + menu.height <= window.innerHeight - margin
      ? below
      : Math.max(margin, anchor.top - menu.height - 2);
    modeMenu.style.left = `${Math.round(left)}px`;
    modeMenu.style.top = `${Math.round(top)}px`;
  }

  function openModeMenu({ focus = false } = {}) {
    if (pending || !overlayOpen || !canEdit()) return;
    modeMenu.hidden = false;
    selectedModeButton.setAttribute("aria-expanded", "true");
    revealModeButton.setAttribute("aria-expanded", "true");
    positionModeMenu();
    if (focus) visibleModeMenuItems()[0]?.focus({ preventScroll: true });
  }

  function closeModeMenu(restoreFocus = false) {
    if (modeMenu.hidden) return;
    modeMenu.hidden = true;
    selectedModeButton.setAttribute("aria-expanded", "false");
    revealModeButton.setAttribute("aria-expanded", "false");
    if (restoreFocus) selectedModeButton.focus({ preventScroll: true });
  }

  function toggleModeMenu() {
    if (modeMenu.hidden) openModeMenu({ focus: true });
    else closeModeMenu(true);
  }

  selectedModeButton.addEventListener("click", toggleModeMenu);
  revealModeButton.addEventListener("click", toggleModeMenu);
  for (const trigger of [selectedModeButton, revealModeButton]) {
    trigger.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const items = visibleModeMenuItems();
      openModeMenu();
      const target = event.key === "ArrowDown" ? items[0] : items.at(-1);
      target?.focus({ preventScroll: true });
    });
  }
  modeMenu.addEventListener("keydown", (event) => {
    const items = visibleModeMenuItems();
    if (!items.length) return;
    const index = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next = index === -1
        ? (direction === 1 ? 0 : items.length - 1)
        : (index + direction + items.length) % items.length;
      items[next].focus({ preventScroll: true });
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1].focus({ preventScroll: true });
    }
  });

  function handleDocumentPointerDown(event) {
    if (modeMenu.hidden) return;
    if (event.target instanceof Node &&
        (segmented.contains(event.target) || modeMenu.contains(event.target))) return;
    closeModeMenu();
  }

  function handleDocumentKeyDown(event) {
    if (event.key !== "Escape" || modeMenu.hidden) return;
    event.preventDefault();
    closeModeMenu(true);
  }

  const closeOpenModeMenu = () => closeModeMenu();
  document.addEventListener("pointerdown", handleDocumentPointerDown);
  document.addEventListener("keydown", handleDocumentKeyDown);
  window.addEventListener("resize", closeOpenModeMenu);
  window.addEventListener("scroll", closeOpenModeMenu, true);

  function updateOverlayInputs() {
    imageInput.value = String(values.hostBannerGfxUrl ?? "");
    openInput.value = String(values.hostBannerUrl ?? "");
    intervalInput.value = String(values.hostBannerGfxInterval ?? 0);
    updateIntervalUnit();
    renderMode();
  }

  function updateIntervalUnit() {
    if (language !== "en") {
      intervalUnit.textContent = text.seconds;
      return;
    }
    intervalUnit.textContent = Number(intervalInput.value) === 1 ? text.second : text.seconds;
  }

  function setOverlayOpen(next) {
    overlayOpen = Boolean(next && editing && canEdit());
    overlay.hidden = !overlayOpen;
    if (!overlayOpen) closeModeMenu();
    host.classList.toggle("padding-bottom", overlayOpen);
    editButton.replaceChildren(menuIcon(overlayOpen ? "item_accept" : "item_edit"));
    const label = overlayOpen ? text.accept : text.edit;
    editButton.title = label;
    editButton.setAttribute("aria-label", label);
  }

  function notifyInputChange() {
    if (pending) return;
    onChange();
  }

  function setControlsPending(next) {
    pending = Boolean(next);
    if (pending) closeModeMenu();
    for (const control of [
      imageInput,
      openInput,
      intervalInput,
      selectedModeButton,
      revealModeButton,
      ...modeButtons.values(),
    ]) {
      control.disabled = pending;
    }
  }

  function stopRefresh() {
    if (refreshTimer) window.clearInterval(refreshTimer);
    refreshTimer = 0;
  }

  function restartRefresh() {
    stopRefresh();
    const current = displayValues();
    const source = String(current.hostBannerGfxUrl ?? "");
    const key = bannerCacheKey(source);
    if (!key) {
      cacheBuster = 0;
      return;
    }
    let previousTimestamp;
    try {
      previousTimestamp = Number(localStorage.getItem(key));
    } catch {}
    const decision = bannerCacheDecision({
      previousTimestamp,
      intervalSeconds: current.hostBannerGfxInterval,
    });
    cacheBuster = decision.cacheBuster;
    if (decision.persist) {
      try { localStorage.setItem(key, String(cacheBuster)); } catch {}
    }
    const interval = normalizedBannerInterval(current.hostBannerGfxInterval);
    if (interval <= 0) return;
    refreshTimer = window.setInterval(() => {
      if (!active) return;
      const currentKey = bannerCacheKey(displayValues().hostBannerGfxUrl);
      if (!currentKey) return;
      cacheBuster = Date.now();
      try { localStorage.setItem(currentKey, String(cacheBuster)); } catch {}
      loadState = nextBannerLoadState(loadState, "url-change");
      renderBanner();
    }, interval * 1000);
  }

  function commit(next) {
    committed = {};
    values = {};
    for (const key of bannerKeys) {
      if (!Object.hasOwn(next ?? {}, key)) continue;
      committed[key] = next[key];
      values[key] = next[key];
    }
    loadState = BANNER_LOAD_STATE.start;
    updateOverlayInputs();
    restartRefresh();
    renderBanner();
  }

  function endEditing(next) {
    editing = false;
    editable = false;
    overlayOpen = false;
    overlay.hidden = true;
    closeModeMenu();
    editButton.hidden = true;
    validation.hidden = true;
    committed = {};
    values = {};
    for (const key of bannerKeys) {
      if (!Object.hasOwn(next ?? {}, key)) continue;
      committed[key] = next[key];
      values[key] = next[key];
    }
    loadState = BANNER_LOAD_STATE.start;
    updateOverlayInputs();
    restartRefresh();
    renderBanner();
  }

  imageInput.addEventListener("input", () => {
    if (pending) return;
    values.hostBannerGfxUrl = imageInput.value;
    loadState = nextBannerLoadState(loadState, "url-change");
    validation.hidden = true;
    restartRefresh();
    renderBanner();
    notifyInputChange();
  });
  openInput.addEventListener("input", () => {
    if (pending) return;
    values.hostBannerUrl = openInput.value;
    renderBanner();
    notifyInputChange();
  });
  intervalInput.addEventListener("input", () => {
    if (pending) return;
    const raw = intervalInput.value.trim();
    const interval = raw === "" ? 0 : Number(raw);
    values.hostBannerGfxInterval = Number.isFinite(interval) ? interval : raw;
    const invalid = !Number.isFinite(interval) || (interval > 0 && interval < 60);
    intervalInput.setCustomValidity(invalid ? text.invalidInterval : "");
    validation.textContent = invalid ? text.invalidInterval : "";
    validation.hidden = !invalid;
    updateIntervalUnit();
    restartRefresh();
    renderBanner();
    notifyInputChange();
  });

  return {
    element: host,
    beginEditing(next, { editable: canModify = false } = {}) {
      editing = true;
      editable = Boolean(canModify);
      commit(next);
      overlayOpen = false;
      overlay.hidden = true;
      editButton.hidden = !canEdit();
      setOverlayOpen(false);
    },
    endEditing,
    update(next) {
      if (editing) {
        editButton.hidden = !canEdit();
        renderBanner();
        return;
      }
      endEditing(next);
    },
    setPending: setControlsPending,
    read() {
      const changes = {};
      const expected = {};
      const rawInterval = intervalInput.value.trim();
      const interval = rawInterval === "" ? 0 : Number(rawInterval);
      let valid = Number.isFinite(interval) && (interval === 0 || interval >= 60);
      intervalInput.setCustomValidity(valid ? "" : text.invalidInterval);
      validation.textContent = valid ? "" : text.invalidInterval;
      validation.hidden = valid;
      for (const key of bannerKeys) {
        if (!Object.hasOwn(committed, key)) continue;
        const value = key === "hostBannerMode"
          ? Number(values.hostBannerMode)
          : key === "hostBannerGfxInterval"
            ? interval
            : String(values[key] ?? "");
        const baseline = key === "hostBannerMode" || key === "hostBannerGfxInterval"
          ? Number(committed[key])
          : String(committed[key] ?? "");
        if (value !== baseline) {
          changes[key] = value;
          expected[key] = baseline;
        }
      }
      if (!editing || !editable) return { changes: {}, expected: {}, valid: true };
      return { changes, expected, valid };
    },
    focus() {
      if (overlayOpen) imageInput.focus({ preventScroll: true });
      else editButton.focus({ preventScroll: true });
    },
    dispose() {
      active = false;
      cancelFile?.();
      cancelFile = null;
      stopRefresh();
      closeModeMenu();
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
      window.removeEventListener("resize", closeOpenModeMenu);
      window.removeEventListener("scroll", closeOpenModeMenu, true);
      modeMenu.remove();
    },
  };
}
