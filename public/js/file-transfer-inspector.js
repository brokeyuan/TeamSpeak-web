const COPY = {
  en: {
    quick: "Quick Info", detailed: "Detailed Info", usage: "Network Usage", transfers: "Transfers",
    down: "Downstream", up: "Upstream", maximum: "Maximum", total: "Total",
    empty: "No active or past transfers.", clear: "Clear", server: "Server", channel: "Channel", app: "Application",
    pending: "Pending", running: "In progress", done: "Completed", error: "Failed", cancelled: "Aborted",
    pausing: "Pausing…", paused: "Paused", pause: "Pause", resume: "Resume", forceStart: "Force start",
    retry: "Retry", remove: "Remove from history", abort: "Abort", open: "Open", openFolder: "Open folder",
    confirm: "Are you sure you want to abort this transfer?",
    confirmClear: "Are you sure you want to remove all completed/aborted transfers from history?",
    skipWarning: "Skip Confirmation in the future",
    denied: "Insufficient permissions.", exists: "A file or folder with this name already exists.",
    password: "This channel requires a valid password.", missing: "The file is no longer available.",
    invalid: "Invalid file name.", unavailable: "File transfer is unavailable.",
  },
  zh: {
    quick: "快速信息", detailed: "详细信息", usage: "网络使用情况", transfers: "传输",
    down: "下游", up: "上游", maximum: "最大", total: "总计",
    empty: "没有活动或过去的传输。", clear: "清除", server: "服务器", channel: "频道", app: "应用程序",
    pending: "等待中", running: "正在传输", done: "已完成", error: "传输失败", cancelled: "已中止",
    pausing: "正在暂停…", paused: "已暂停", pause: "暂停", resume: "恢复", forceStart: "强制开始",
    retry: "重试", remove: "从历史记录中删除", abort: "中止", open: "打开", openFolder: "打开文件夹",
    confirm: "您确定要中止此传输吗？",
    confirmClear: "您确定要从历史记录中删除所有已完成/已中止的传输吗？",
    skipWarning: "以后跳过确认",
    denied: "权限不足。", exists: "同名文件或文件夹已存在。", password: "请输入正确的频道密码。",
    missing: "文件已不可用。", invalid: "文件名无效。", unavailable: "文件传输不可用。",
  },
};

const SCOPE_ICONS = { channel: "channel", server: "server", app: "mode_files" };
const SVG = "http://www.w3.org/2000/svg";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const node = document.createElementNS(SVG, "svg");
  const use = document.createElementNS(SVG, "use");
  node.setAttribute("aria-hidden", "true");
  node.setAttribute("class", "transfer-icon");
  use.setAttribute("href", "/ts-icons.svg#" + name);
  node.append(use);
  return node;
}

function button(label, run, className) {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", run);
  return node;
}

export function setupFileTransferInspector({
  store, channelId, language, panel, showWarning, closePopup, skipClearWarning, suppressClearWarning,
}) {
  const copy = COPY[language] ?? COPY.en;
  const format = new Intl.NumberFormat(language === "zh" ? "zh-CN" : "en", { maximumFractionDigits: 1 });
  let detailsOpen = false;
  let scope = "server";
  let activeMenu;
  let rowNodes = new Map();
  const root = element("div", "file-transfer-inspector");
  const header = button("", () => showDetails(!detailsOpen), "transfer-inspector-header");
  const label = element("span", "transfer-inspector-title", copy.quick);
  const summary = element("span", "transfer-inspector-summary");
  header.setAttribute("aria-expanded", "false");
  header.setAttribute("aria-controls", "file-transfer-details");
  header.append(icon("item_expand"), label, summary);
  const quickList = element("ul", "transfer-quick-list");
  const details = element("section", "transfer-inspector-details");
  details.id = "file-transfer-details";
  details.setAttribute("aria-label", copy.detailed);
  details.hidden = true;

  const usageHeader = element("div", "transfer-section-heading");
  const scopeWrap = element("div", "transfer-scope");
  const scopeOptions = element("div", "transfer-scope-menu");
  scopeOptions.hidden = true;
  const scopeToggle = button("", () => showScopes(scopeOptions.hidden), "transfer-scope-toggle");
  scopeToggle.setAttribute("aria-expanded", "false");
  scopeToggle.setAttribute("aria-controls", "file-transfer-scopes");
  scopeOptions.id = "file-transfer-scopes";
  for (const choice of ["channel", "server", "app"]) {
    const option = button("", () => {
      scope = choice;
      updateScope();
      showScopes(false);
      scopeToggle.focus();
      render();
    });
    option.dataset.scope = choice;
    option.append(icon(SCOPE_ICONS[choice]), document.createTextNode(copy[choice]));
    scopeOptions.append(option);
  }
  scopeWrap.append(scopeToggle, scopeOptions);
  usageHeader.append(element("h3", "", copy.usage), scopeWrap);

  const graphs = element("div", "transfer-graphs");
  const graph = {};
  for (const key of ["down", "up"]) {
    const item = element("div", "transfer-graph");
    const plot = element("div", "transfer-graph-plot");
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 59 100");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS(SVG, "polyline");
    line.setAttribute("vector-effect", "non-scaling-stroke");
    svg.append(line);
    plot.append(element("span", "", copy[key]), svg);
    const maximum = element("div");
    const total = element("div");
    item.append(plot, maximum, total);
    graphs.append(item);
    graph[key] = { line, maximum, total };
  }
  const history = element("div", "transfer-section-heading transfer-history-heading");
  const clear = button(copy.clear, event => {
    const selectedScope = scope;
    if (skipClearWarning?.()) {
      store.clear(selectedScope, channelId);
      return;
    }
    warn(event, copy.confirmClear, skip => {
      if (skip) suppressClearWarning?.();
      store.clear(selectedScope, channelId);
    }, copy.skipWarning);
  }, "transfer-clear");
  history.append(element("h3", "", copy.transfers), clear);
  const detailedList = element("ul", "transfer-detailed-list");
  const empty = element("p", "transfer-history-empty", copy.empty);
  details.append(usageHeader, graphs, history, detailedList, empty);
  root.append(header, quickList, details);

  function bytes(n) {
    const amount = Math.max(0, n || 0);
    const units = ["KB", "MB", "GB", "TB"];
    const unit = Math.min(units.length - 1, Math.max(0, Math.floor(Math.log10(amount || 1) / 3) - 1));
    return format.format(amount / 1000 ** (unit + 1)) + " " + units[unit];
  }

  function showScopes(open) {
    scopeOptions.hidden = !open;
    scopeToggle.setAttribute("aria-expanded", String(open));
    if (open) scopeOptions.querySelector('[aria-pressed="true"]')?.focus();
  }

  function updateScope() {
    scopeToggle.replaceChildren(icon(SCOPE_ICONS[scope]), document.createTextNode(copy[scope]), icon("item_expand"));
    for (const option of scopeOptions.children) {
      option.setAttribute("aria-pressed", String(option.dataset.scope === scope));
    }
  }

  function showDetails(open) {
    detailsOpen = open;
    details.hidden = !open;
    panel.toggleAttribute("data-transfer-details", open);
    const content = panel.querySelector(".channel-files-content");
    if (content) content.inert = open;
    header.setAttribute("aria-expanded", String(open));
    label.textContent = open ? copy.detailed : copy.quick;
    showScopes(false);
    closePopup(false);
    activeMenu?.remove();
    activeMenu = undefined;
    rowNodes = new Map();
    quickList.replaceChildren();
    detailedList.replaceChildren();
    render();
  }

  function closeMenu() {
    activeMenu?.remove();
    activeMenu = undefined;
  }

  function openMenu(entry, event) {
    event.preventDefault();
    closeMenu();
    store.select(entry.id);
    const menu = element("div", "transfer-context-menu");
    menu.setAttribute("role", "menu");
    const add = (label, run, glyph = "item_close", disabled = false) => {
      const item = button(label, () => {
        closeMenu();
        if (!disabled) run();
      }, "channel-files-action");
      item.setAttribute("role", "menuitem");
      item.disabled = disabled;
      item.append(icon(glyph));
      menu.append(item);
    };
    if (entry.status === "done" && entry.direction === "down") {
      add(copy.open, () => entry.openUrl && window.open(entry.openUrl, "_blank", "noopener"), "share", !entry.openUrl);
      add(copy.openFolder, () => entry.folderUrl && window.open(entry.folderUrl, "_blank", "noopener"), "folder_action", !entry.folderUrl);
    } else if (entry.status === "error") {
      add(copy.retry, () => store.retry(entry.id), entry.direction === "up" ? "upload_flat" : "download_flat");
    } else if (entry.status === "running" && entry.canPause) {
      add(copy.pause, () => store.pause(entry.id), "pause");
    } else if (entry.status === "paused") {
      add(copy.resume, () => store.resume(entry.id), "play");
    } else if (entry.status === "pending") {
      add(copy.forceStart, () => store.forceStart(entry.id), "play");
    }
    if (["done", "error", "cancelled"].includes(entry.status)) {
      add(copy.remove, () => store.remove(entry.id), "item_close");
    } else if (["running", "paused", "pending"].includes(entry.status)) {
      add(copy.abort, event => warn(event, copy.confirm, () => store.cancel(entry.id)), "item_close");
    }
    if (!menu.children.length) return;
    root.append(menu);
    const rootBox = root.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    menu.style.left = Math.max(0, Math.min(event.clientX - rootBox.left, rootBox.width - width)) + "px";
    menu.style.top = Math.max(0, Math.min(event.clientY - rootBox.top, rootBox.height - height)) + "px";
    activeMenu = menu;
    menu.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
  }

  function warn(event, message, confirm, skipLabel) {
    const trigger = event.currentTarget;
    const box = trigger.getBoundingClientRect();
    showWarning({
      message, trigger, confirm, skipLabel,
      x: event.detail ? event.clientX : box.left,
      y: event.detail ? event.clientY : box.bottom,
    });
  }

  function createRow(id) {
    const row = element("li", "transfer-history-row");
    let currentEntry;
    const name = element("strong");
    const info = element("span", "transfer-row-info");
    const file = element("div", "transfer-row-file");
    const actions = element("div", "transfer-row-actions");
    const meter = element("progress", "transfer-row-progress");
    meter.max = 100;
    const abort = button(copy.abort, event => warn(event, copy.confirm, () => store.cancel(id)), "channel-files-action");
    const retry = button(copy.retry, () => store.retry(id), "channel-files-action");
    const iconAction = (label, glyph, run) => {
      const action = button("", run, "channel-files-action");
      action.setAttribute("aria-label", label);
      action.title = label;
      action.append(icon(glyph));
      return action;
    };
    const pause = iconAction(copy.pause, "pause", () => store.pause(id));
    const resume = iconAction(copy.resume, "play", () => store.resume(id));
    const force = iconAction(copy.forceStart, "play", () => store.forceStart(id));
    const remove = button("", () => store.remove(id), "channel-files-action");
    remove.setAttribute("aria-label", copy.remove);
    remove.title = copy.remove;
    remove.append(icon("item_close"));
    actions.append(pause, resume, force, abort, retry, remove);
    file.append(name, info);
    row.append(file, actions, meter);
    row.addEventListener("click", () => currentEntry && store.select(currentEntry.id));
    row.addEventListener("contextmenu", event => currentEntry && openMenu(currentEntry, event));
    return { row, name, info, meter, pause, resume, force, abort, retry, remove,
      setEntry(entry) { currentEntry = entry; } };
  }

  function updateRows(entries, list) {
    const ids = new Set(entries.map(entry => entry.id));
    for (const [id, rendered] of rowNodes) {
      if (!ids.has(id)) {
        rendered.row.remove();
        rowNodes.delete(id);
      }
    }
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      let rendered = rowNodes.get(entry.id);
      if (!rendered) {
        rendered = createRow(entry.id);
        rowNodes.set(entry.id, rendered);
      }
      const { row, name, info, meter, pause, resume, force, abort, retry, remove } = rendered;
      rendered.setEntry(entry);
      row.dataset.status = entry.status;
      row.toggleAttribute("data-selected", entry.selected === true);
      name.textContent = entry.name;
      name.title = entry.name;
      const live = ["running", "pending", "pausing", "paused"].includes(entry.status);
      const state = entry.status === "error" ? copy[entry.error] || copy.error : copy[entry.status];
      info.textContent = (entry.direction === "up" ? "↑ " : "↓ ") + state +
        (entry.size === null ? "" : " · " + bytes(entry.loaded) + " / " + bytes(entry.size));
      meter.hidden = !live;
      meter.setAttribute("aria-label", entry.name + " · " + state);
      if (entry.size > 0) meter.value = Math.min(100, entry.loaded / entry.size * 100);
      else meter.removeAttribute("value");
      abort.hidden = !live || !entry.canCancel;
      pause.hidden = entry.status !== "running" || !entry.canPause;
      resume.hidden = entry.status !== "paused";
      resume.disabled = !entry.canForceStart;
      force.hidden = entry.status !== "pending" || !entry.canForceStart;
      retry.hidden = !entry.canRetry;
      remove.hidden = live;
      if (list.children[index] !== row) list.insertBefore(row, list.children[index] ?? null);
    }
  }

  function render() {
    const server = store.snapshot("server", channelId);
    const counts = ["running", "done", "error"].map(status => server.entries.filter(entry =>
      entry.status === status || (status === "error" && entry.status === "cancelled")).length);
    const summaryContent = [];
    for (const [index, glyph] of ["transfer", "item_accept", "warning"].entries()) {
      if (index === 0 || counts[index]) {
        const count = element("span", "transfer-count", String(counts[index]));
        if (index === 2) count.classList.add("transfer-count-error");
        count.setAttribute("aria-label", counts[index] + " " + copy[["running", "done", "error"][index]]);
        count.append(index === 2 ? document.createTextNode(" !") : icon(glyph));
        summaryContent.push(count);
      }
    }
    if (server.rates.up || server.rates.down) {
      const speed = element("span", "transfer-inspector-summary");
      speed.append(document.createTextNode("("));
      for (const key of DIRECTIONS) {
        if (server.rates[key]) speed.append(icon(key === "up" ? "upload_flat" : "download_flat"),
          document.createTextNode(bytes(server.rates[key]) + "/s"));
      }
      speed.append(document.createTextNode(")"));
      summaryContent.push(speed);
    }
    summary.replaceChildren(...summaryContent);
    const selected = scope === "server" ? server : store.snapshot(scope, channelId);
    if (!detailsOpen) {
      updateRows(selected.entries.slice(0, 4), quickList);
      quickList.hidden = selected.entries.length === 0;
      return;
    }
    quickList.hidden = true;
    updateRows(selected.entries, detailedList);
    empty.hidden = selected.entries.length !== 0;
    for (const key of ["down", "up"]) {
      const { maximum, total, line } = graph[key];
      maximum.textContent = copy.maximum + " " + bytes(selected.peaks[key]) + "/s";
      total.textContent = copy.total + " " + bytes(selected.totals[key]);
      const samples = selected.samples[key];
      const ceiling = Math.max(1, ...samples);
      line.setAttribute("points", samples.some(Boolean) ?
        samples.map((sample, i) => i + "," + (100 - 98 * sample / ceiling)).join(" ") : "");
    }
  }

  function onOutsideClick(event) {
    if (activeMenu && !activeMenu.contains(event.target)) closeMenu();
    if (!scopeWrap.contains(event.target)) showScopes(false);
  }
  root.addEventListener("keydown", event => {
    if (event.key === "Escape" && activeMenu) {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key !== "Escape" || !detailsOpen) return;
    event.stopPropagation();
    if (!scopeOptions.hidden) {
      showScopes(false);
      scopeToggle.focus();
    } else {
      showDetails(false);
      header.focus();
    }
  });
  document.addEventListener("click", onOutsideClick);
  const unsubscribe = store.subscribe(render);
  const sampler = setInterval(render, 1000);
  updateScope();
  render();
  return {
    element: root,
    destroy() {
      unsubscribe();
      clearInterval(sampler);
      document.removeEventListener("click", onOutsideClick);
      closeMenu();
      panel.removeAttribute("data-transfer-details");
    },
  };
}

const DIRECTIONS = ["down", "up"];
