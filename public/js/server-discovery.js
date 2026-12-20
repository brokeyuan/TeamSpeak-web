import { validBookmarkAddress } from "./directory-server-bookmarks.js";

const labels = {
  en: {
    title: "Discover servers", search: "Search", create: "Create community", close: "Close",
    previous: "Previous", next: "Next", loading: "Searching…", empty: "No servers found",
    failed: "Could not load servers.", retry: "Retry", connect: "Connect", joined: "Connected",
    locked: "This gateway only allows connections to its configured server.",
    saveError: "Could not save bookmark.", add: "Add bookmark", saved: "Bookmarked",
    description: "No description", allowed: "Channel creation allowed", denied: "Channel creation unavailable",
  },
  zh: {
    title: "发现服务器", search: "搜索", create: "创建社区", close: "关闭",
    previous: "上一页", next: "下一页", loading: "正在搜索…", empty: "未找到服务器",
    failed: "加载服务器失败。", retry: "重试", connect: "连接", joined: "已连接",
    locked: "此网关只允许连接指定的服务器。",
    saveError: "保存书签失败。", add: "添加书签", saved: "已添加书签",
    description: "暂无描述", allowed: "允许创建频道", denied: "无法创建频道",
  },
};

function image(src, className) {
  const node = document.createElement("img");
  node.className = className;
  node.alt = "";
  node.referrerPolicy = "no-referrer";
  node.loading = "lazy";
  node.addEventListener("error", () => node.remove());
  node.src = src;
  return node;
}

export function openServerDiscovery({ layout, state, connect, icon, bookmarks, addressKey, create }) {
  const copy = labels[state.language] || labels.en;
  const panel = document.createElement("section");
  panel.className = "ts-discovery-container";
  panel.setAttribute("aria-label", copy.title);
  panel.innerHTML = '<header><button type="button" class="discovery-back"></button>'
    + '<input type="search" maxlength="100" autocomplete="off" spellcheck="false">'
    + '<button type="button" class="discovery-create"></button></header>'
    + '<div class="discovery-status" role="status"></div>'
    + '<div class="ts-discovery-wrapper"><div class="ts-discovery-cards"></div></div>'
    + '<footer><button type="button"></button><button type="button"></button></footer>';
  const back = panel.querySelector(".discovery-back");
  const input = panel.querySelector("input");
  const community = panel.querySelector(".discovery-create");
  const status = panel.querySelector(".discovery-status");
  const cards = panel.querySelector(".ts-discovery-cards");
  const [previous, next] = panel.querySelectorAll("footer button");
  let timer;
  let pending;
  let lastRequest = -Infinity;
  let start = 0;
  let count = 0;

  function close() {
    clearTimeout(timer);
    pending?.abort();
    panel.remove();
    document.removeEventListener("keydown", onKey);
    layout.removeEventListener("tsweb-close-resource", close);
  }

  function onKey(event) {
    if (event.key !== "Escape" || event.isComposing) return;
    if (event.target === input && input.value) return;
    close();
  }

  function card(entry) {
    const node = document.createElement("article");
    node.className = "ts-discovery-card";
    node.innerHTML = '<button type="button" class="discovery-open"><span class="discovery-cover"></span>'
      + '<strong></strong><span class="discovery-members"></span><span class="discovery-description"></span></button>'
      + '<div class="discovery-tools"><button type="button"></button></div>';
    const current = state.connected && (entry.id === state.serverId || addressKey(entry.address) === addressKey(state.address));
    node.classList.toggle("already-joined", current);
    const open = node.querySelector(".discovery-open");
    open.title = (current ? copy.joined : copy.connect) + " · " + entry.address;
    open.disabled = !validBookmarkAddress(entry.address);
    open.addEventListener("click", () => {
      if (connect({ address: entry.address }) === false) status.textContent = copy.locked;
      else close();
    });
    const cover = node.querySelector(".discovery-cover");
    if (entry.background) cover.append(image(entry.background, "discovery-background"));
    cover.append(icon("server"));
    if (entry.iconUrl) cover.append(image(entry.iconUrl, "discovery-icon"));
    node.querySelector("strong").textContent = entry.name;
    node.querySelector(".discovery-members").append(icon("contacts"), String(entry.members));
    node.querySelector(".discovery-description").textContent = entry.topic || copy.description;
    const save = node.querySelector(".discovery-tools button");
    save.append(icon("bookmark"));
    function updateSaved() {
      save.disabled = bookmarks.contains(entry);
      save.title = save.disabled ? copy.saved : copy.add;
      save.setAttribute("aria-label", save.title);
    }
    updateSaved();
    save.addEventListener("click", () => {
      status.textContent = bookmarks.saveServer(entry) ? "" : copy.saveError;
      updateSaved();
    });
    const channel = icon("channel");
    channel.title = entry.canCreateChannel ? copy.allowed : copy.denied;
    channel.classList.toggle("active", entry.canCreateChannel);
    save.after(channel);
    return node;
  }

  async function load(offset) {
    lastRequest = performance.now();
    const controller = new AbortController();
    pending = controller;
    try {
      const query = new URLSearchParams({ q: input.value.trim(), start: String(offset) });
      const response = await fetch("/api/discovery?" + query, { signal: controller.signal });
      if (!response.ok) throw new Error(String(response.status));
      const result = await response.json();
      if (controller.signal.aborted) return;
      start = result.start;
      count = result.entries.length;
      cards.replaceChildren(...result.entries.map(card));
      status.textContent = count ? "" : copy.empty;
      previous.disabled = start <= 0;
      next.disabled = count === 0 || start + count >= result.total;
    } catch {
      if (controller.signal.aborted) return;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = copy.retry;
      retry.onclick = () => search(offset);
      status.replaceChildren(copy.failed, retry);
    }
  }

  function search(offset) {
    clearTimeout(timer);
    pending?.abort();
    previous.disabled = next.disabled = true;
    cards.replaceChildren();
    cards.parentElement.scrollTop = 0;
    status.textContent = copy.loading;
    // TS6 coalesces changes during its one-second CentralSearch cooldown.
    const wait = 1000 - (performance.now() - lastRequest);
    if (wait > 0) timer = setTimeout(() => load(offset), wait + 10);
    else void load(offset);
  }

  back.append(icon("back"));
  back.title = copy.close;
  back.setAttribute("aria-label", copy.close);
  back.onclick = close;
  community.append(icon("add"), copy.create);
  community.onclick = create;
  input.placeholder = copy.search;
  input.setAttribute("aria-label", copy.title);
  input.oninput = () => search(0);
  previous.textContent = "‹ " + copy.previous;
  previous.onclick = () => search(Math.max(0, start - 30));
  next.textContent = copy.next + " ›";
  next.onclick = () => search(start + count);
  document.addEventListener("keydown", onKey);
  layout.addEventListener("tsweb-close-resource", close);
  layout.append(panel);
  input.focus();
  search(0);
}
