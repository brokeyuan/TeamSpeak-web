import { normalizeLanguageTag } from "./appearance-settings-model.js";
import { hasPendingTalkPowerRequest, pendingTalkPowerTimestamp } from "./talk-power-notification-model.js";

export function recordWhisper(history, state, message, timestamp = Date.now()) {
  if (!state.connected || !Number.isSafeInteger(message.generation) || message.generation <= 0 ||
      message.generation !== state.generation || !Number.isSafeInteger(message.clid) ||
      message.clid <= 0 || message.clid > 65535 || message.clid === state.clid ||
      typeof message.uid !== "string" || !message.uid) return false;
  const client = state.clients.find(item => item.id === message.clid && item.uid === message.uid);
  if (!client || client.isSelf) return false;
  for (let index = history.length - 1; index >= 0; index--) {
    const previous = history[index].client;
    if (previous.id === client.id || previous.uid === client.uid) history.splice(index, 1);
  }
  history.unshift({ client, timestamp, disconnected: false });
  return true;
}

export function talkRequests(state) {
  if (!state.connected || !state.cid) return [];
  return state.clients.filter(client =>
    String(client.cid) === String(state.cid) &&
    hasPendingTalkPowerRequest(client.talkRequest)
  ).sort((a, b) => Number(b.talkRequest) - Number(a.talkRequest));
}

function whisperTime(timestamp, locale, use24Hour, t) {
  const date = new Date(timestamp);
  const today = new Date();
  const day = value => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
  const daysAgo = (day(today) - day(date)) / 86400000;
  if (daysAgo >= 7) return date.toLocaleDateString(locale);
  const weekday = date.toLocaleDateString(locale, { weekday: "short" });
  if (daysAgo >= 2) return weekday;
  const time = date.toLocaleTimeString(locale, {
    hourCycle: use24Hour ? "h23" : "h12", hour: use24Hour ? "2-digit" : "numeric", minute: "2-digit",
  });
  return daysAgo === 1 ? t("time.format.last_day", { timeFormat: time }).replace("ddd", weekday) : time;
}

function requestAge(request, locale) {
  const timestamp = pendingTalkPowerTimestamp(request);
  if (!timestamp) return "";
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - timestamp));
  if (seconds < 45) {
    if (locale.startsWith("zh")) return "几秒前";
    if (locale.startsWith("en")) return "a few seconds ago";
  }
  const relative = new Intl.RelativeTimeFormat(locale);
  if (seconds < 45) return relative.format(-seconds, "second");
  if (seconds < 2700) return relative.format(-Math.max(1, Math.round(seconds / 60)), "minute");
  if (seconds < 79200) return relative.format(-Math.max(1, Math.round(seconds / 3600)), "hour");
  return relative.format(-Math.max(1, Math.round(seconds / 86400)), "day");
}

function footerMenu(id, render) {
  const menu = document.getElementById(id);
  const button = document.getElementById(`${id}-button`);
  const footer = button.closest(".channel-footer");
  const list = menu.querySelector("ul");
  const native = typeof menu.showPopover === "function";
  const isOpen = () => button.getAttribute("aria-expanded") === "true";
  let rightOffset = 0;
  let topOffset = 0;
  function position() {
    const bar = footer.getBoundingClientRect();
    // The last decision hides the trigger while the empty queue stays open.
    if (!button.hidden) {
      const anchor = button.getBoundingClientRect();
      rightOffset = bar.right - anchor.right;
      topOffset = anchor.top - bar.top;
    }
    const width = Math.min(innerWidth - 12, Math.max(240, footer.clientWidth - 60));
    const right = innerWidth - bar.right + rightOffset;
    const top = bar.top + topOffset;
    menu.style.maxWidth = `${width}px`;
    menu.style.right = `${Math.max(6, Math.min(innerWidth - width - 6, right))}px`;
    menu.style.bottom = `${innerHeight - top}px`;
    menu.style.maxHeight = `${Math.min(300, top - 6)}px`;
  }
  const observer = new ResizeObserver(position);
  const refresh = () => {
    if (!isOpen()) return;
    render(list);
    position();
  };
  function toggle(open) {
    button.setAttribute("aria-expanded", String(open));
    if (!native) menu.classList.toggle("is-open", open);
    if (open) {
      observer.observe(footer);
      observer.observe(button.parentElement);
      window.addEventListener("resize", position);
      refresh();
    } else {
      observer.disconnect();
      window.removeEventListener("resize", position);
      list.replaceChildren();
    }
  }
  function close() {
    if (native) menu.hidePopover();
    else {
      menu.hidden = true;
      toggle(false);
    }
  }
  if (native) {
    menu.hidden = false;
    button.setAttribute("popovertarget", id);
    menu.addEventListener("beforetoggle", event => toggle(event.newState === "open"));
  } else {
    button.addEventListener("click", () => {
      menu.hidden = !menu.hidden;
      toggle(!menu.hidden);
    });
    document.addEventListener("pointerdown", event => {
      if (isOpen() && !menu.contains(event.target) && !button.contains(event.target)) close();
    });
    document.addEventListener("keydown", event => {
      if (isOpen() && event.key === "Escape") close();
    });
  }
  return { button, menu, close, refresh };
}

export function setupVoiceMenus({ state, actions, target, avatar, icon, language, use24Hour, t }) {
  const history = [];
  const permissions = new Map();
  const pending = new Set();
  const whispers = footerMenu("whisper-history", renderWhispers);
  const clearWhisperHistory = document.getElementById("clear-whisper-history");
  const queue = footerMenu("moderation-queue", renderRequests);
  const error = queue.menu.querySelector('[role="alert"]');
  const locale = () => normalizeLanguageTag(language());
  let requests = [];
  let lastRows = "";

  function memberRow(client, detail) {
    const row = document.createElement("li");
    const image = document.createElement("span");
    image.className = "voice-menu-avatar";
    image.innerHTML = icon("chat_contact");
    const url = avatar(client);
    if (url) {
      const photo = document.createElement("img");
      photo.alt = "";
      photo.src = url;
      photo.onerror = () => photo.remove();
      image.append(photo);
    }
    const text = document.createElement("div");
    const name = document.createElement("span");
    name.textContent = client.nickname;
    const time = document.createElement("small");
    time.textContent = detail;
    text.append(name, time);
    row.append(image, text);
    return row;
  }

  function renderWhispers(list) {
    list.replaceChildren(...history.map(({ client, timestamp, disconnected }) => {
      const row = memberRow(client, whisperTime(timestamp, locale(), use24Hour(), t));
      if (disconnected) {
        row.classList.add("muted");
        row.querySelector("div span").append(` (${t("universal.disconnected")})`);
      }
      return row;
    }));
    clearWhisperHistory.hidden = history.length === 0;
  }
  function clearHistory() {
    whispers.close();
    history.length = 0;
    whispers.button.hidden = true;
    clearWhisperHistory.hidden = true;
  }
  clearWhisperHistory.addEventListener("click", clearHistory);

  function requestKey(client) {
    return JSON.stringify([state.generation, client.cid, client.id, client.uid, client.talkRequest]);
  }
  async function decide(client, key, action, row) {
    if (pending.has(key) || !permissions.get(key)?.actions.includes(action) ||
        !talkRequests(state).some(item => requestKey(item) === key)) return;
    pending.add(key);
    error.hidden = true;
    for (const button of row.querySelectorAll("button")) button.disabled = true;
    try {
      const result = await actions.applyAction(target(client), action, String(client.talkRequest));
      if (result?.error) throw new Error(result.error);
    } catch (failure) {
      if (permissions.has(key)) {
        error.textContent = failure.message;
        error.hidden = false;
      }
    } finally {
      pending.delete(key);
      queue.refresh();
    }
  }
  function renderRequests(list) {
    const rows = requests.map(client => {
      const key = requestKey(client);
      const row = memberRow(client, requestAge(client.talkRequest, locale()));
      const message = document.createElement("p");
      message.textContent = client.talkRequestMsg || "-";
      row.querySelector("div").append(message);
      for (const [action, label, image] of [
        ["grantTalkPower", "universal.accept", "item_accept"],
        ["rejectTalkPower", "universal.reject", "item_decline"],
      ]) {
        const button = document.createElement("button");
        button.className = `shell-button ${action}`;
        button.type = "button";
        button.title = t(label);
        button.setAttribute("aria-label", button.title);
        button.disabled = pending.has(key) || !permissions.get(key)?.actions.includes(action);
        button.innerHTML = icon(image);
        button.addEventListener("click", () => decide(client, key, action, row));
        row.append(button);
      }
      return row;
    });
    list.replaceChildren(...rows);
  }
  function updateQueue() {
    const visible = requests.some(client => permissions.get(requestKey(client))?.actions.includes("grantTalkPower"));
    if (!visible && requests.length && requests.every(client => permissions.get(requestKey(client))?.ready)) {
      queue.close();
    }
    queue.button.hidden = !visible;
    queue.refresh();
  }
  async function checkPermission(client, key) {
    const loading = { ready: false, actions: [] };
    permissions.set(key, loading);
    let allowed = [];
    try {
      const result = await actions.readMemberPermissions(target(client));
      if (result?.permissions?.member?.canGrantTalkPower && !result.error) {
        allowed = result.permissions.actions ?? [];
      }
    } catch {
      // Permission reads can be cancelled when switching servers.
    }
    if (permissions.get(key) !== loading) return;
    permissions.set(key, { ready: true, actions: allowed });
    updateQueue();
  }
  function sync() {
    if (!state.connected) return;
    if (history.length) {
      const clients = new Map(state.clients.map(client => [client.id, client]));
      for (const entry of history) {
        if (entry.disconnected) continue;
        const current = clients.get(entry.client.id);
        if (current?.uid === entry.client.uid) entry.client = current;
        else entry.disconnected = true;
      }
      whispers.refresh();
    }
    requests = talkRequests(state);
    const keys = new Set(requests.map(requestKey));
    for (const key of permissions.keys()) {
      if (!keys.has(key)) permissions.delete(key);
    }
    const rows = JSON.stringify(requests.map(client =>
      [requestKey(client), client.nickname, client.talkRequestMsg, avatar(client)]));
    if (rows === lastRows) return;
    lastRows = rows;
    error.hidden = true;
    for (const client of requests) {
      const key = requestKey(client);
      if (!permissions.has(key)) void checkPermission(client, key);
    }
    updateQueue();
  }
  function close() {
    whispers.close();
    queue.close();
  }
  return {
    receive(message) {
      if (!recordWhisper(history, state, message)) return false;
      whispers.button.hidden = false;
      whispers.refresh();
      return true;
    },
    lastWhisperer() {
      if (!state.connected) return;
      for (const { client, disconnected } of history) {
        if (disconnected) continue;
        const current = state.clients.find(item =>
          item.id === client.id && item.uid === client.uid);
        if (current) return current;
      }
    },
    sync,
    invalidatePermissions() {
      lastRows = "";
      permissions.clear();
      sync();
    },
    refresh() {
      whispers.refresh();
      queue.refresh();
    },
    close,
    disconnect() {
      close();
      clearHistory();
      permissions.clear();
      pending.clear();
      lastRows = "";
      requests = [];
      error.hidden = true;
      queue.button.hidden = true;
    },
  };
}
