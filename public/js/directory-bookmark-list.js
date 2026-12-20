import * as localCredentials from "./bookmark-credentials.js";
import { changeBookmarkTree, readBookmarkTree, SERVER_BOOKMARK_STORAGE_KEY, validBookmarkAddress } from "./directory-server-bookmarks.js";

const labels = {
  en: {
    addServer: "Add Bookmark",
    savedServer: "Bookmarked as {name}",
    saved: "Bookmark saved",
    removed: "Bookmark removed",
    multiple: "Multiple bookmarks matching this server",
    multipleHint: "Please remove them manually in the Bookmarks section",
    homebase: "Set up chat",
    discover: "Community Discovery",
    folder: "New Folder",
    server: "New Bookmark",
    address: "Address",
    name: "Bookmark name",
    nickname: "Nickname",
    defaultChannel: "Default Channel",
    editTitle: "Edit Bookmark",
    autoConnect: "Connect on Startup",
    connectMuted: "Connect on Startup Muted",
    autoConnectInfo: "Automatically connect, when this connection is restored from a previous session",
    connectMutedInfo: "When auto-connecting, ensures the microphone is muted",
    serverPassword: "Password",
    channelPassword: "Channel Password",
    removeEntry: "Remove",
    duplicate: "Duplicate",
    confirm: "Are you sure you want to permanently delete the {name} bookmark?",
    recursive: "The Folder {name} is not empty. Are you sure you want to permanently delete the folder {name} and all of its content?",
    identityId: "Identity",
    defaultIdentity: "Use Default Identity",
    unavailable: "Unavailable identity",
    folderName: "Folder name",
    reveal: "Show password",
    conceal: "Hide password",
    temporary: "Passwords are available for this page session only.", cancel: "Cancel",
    edit: "Edit", rename: "Rename", remove: "Delete",
    locked: "This gateway only allows connections to its configured server.",
    "invalid-address": "Enter a valid server address and port.", "invalid-name": "Enter a name.",
    "invalid-move": "You can't move a folder into itself.", missing: "This item no longer exists.",
    storage: "Unable to save bookmarks in this browser.",
  },
  zh: {
    addServer: "添加书签",
    savedServer: "已保存书签为“{name}”",
    saved: "书签已保存",
    removed: "书签已删除",
    multiple: "多个书签与该服务器匹配",
    multipleHint: "请手动在“书签”部分中删除它们",
    homebase: "设置聊天",
    discover: "社区发现",
    folder: "新建文件夹",
    server: "新建书签",
    address: "地址",
    name: "书签名称",
    nickname: "昵称",
    defaultChannel: "默认频道",
    editTitle: "编辑书签",
    autoConnect: "启动时连接",
    connectMuted: "启动时以静音状态连接",
    autoConnectInfo: "从之前的会话恢复此连接时自动连接",
    connectMutedInfo: "自动连接时，确保麦克风处于静音状态",
    serverPassword: "密码",
    channelPassword: "频道密码",
    removeEntry: "移除",
    duplicate: "复制",
    confirm: "您确定要永久删除书签“{name}”吗？",
    recursive: "文件夹 {name} 不为空。您确定要永久删除文件夹 {name} 及其全部内容吗？",
    identityId: "身份",
    defaultIdentity: "使用默认身份",
    unavailable: "身份不可用",
    folderName: "文件夹名称",
    reveal: "显示密码",
    conceal: "隐藏密码",
    temporary: "密码仅在当前页面内有效。", cancel: "取消",
    edit: "编辑", rename: "重命名", remove: "删除",
    locked: "此网关只允许连接指定的服务器。",
    "invalid-address": "请检查服务器地址和端口。", "invalid-name": "请输入名称。",
    "invalid-move": "无法将文件夹移入自身。", missing: "此项目已被删除。",
    storage: "浏览器无法保存书签。",
  },
};

function button(text, action) {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = text;
  node.addEventListener("click", action);
  return node;
}

function inputField(key, title, value) {
  const input = document.createElement("input");
  input.name = key;
  input.value = value || "";
  input.autocomplete = "off";
  input.placeholder = title;
  input.setAttribute("aria-label", title);
  input.maxLength = { address: 512, nickname: 30 }[key] || 256;
  input.spellcheck = false;
  return input;
}

export function setupServerBookmarks({
  list, tools, header, currentChannelAction, icon, refresh, reveal, connect, discover, addressKey, getIdentities,
  serverButton, currentServer, setBookmark, notify, setupChat,
  bookmarkCredentials = localCredentials,
}) {
  const {
    copyBookmarkCredentials, readBookmarkCredentials, removeBookmarkCredentials, saveBookmarkCredentials,
  } = bookmarkCredentials;
  const notice = document.createElement("div");
  notice.className = "directory-bookmark-error";
  notice.setAttribute("role", "alert");
  list.before(notice);
  let entries = [];
  let folderId = "";
  let search = "";
  let copy = labels.en;
  let menu;
  let editor;
  let dragId;
  let hoverTimer;
  let dropRow;
  let dirty = true;
  let visible = [];

  function error(key) {
    notice.textContent = copy[key] || copy.storage;
  }

  function load() {
    try {
      entries = readBookmarkTree();
      return true;
    } catch {
      error("storage");
      return false;
    }
  }

  function closeMenu() {
    menu?.remove();
    menu = null;
    serverButton?.removeAttribute("aria-expanded");
  }

  function redraw() {
    dirty = true;
    refresh();
  }

  function dismissEditor() {
    editor = null;
    notice.textContent = "";
    redraw();
  }

  function change(action, { keepEditor = false } = {}) {
    try {
      const previous = entries;
      entries = changeBookmarkTree(action);
      if (action.kind === "duplicate") {
        const index = entries.findIndex(item => item.id === action.id);
        const source = entries[index];
        if (source?.type === "server") {
          void copyBookmarkCredentials(source, entries[index + 1]).then(result => {
            if (result?.persistent === false) error("temporary");
          });
        }
      }
      if (action.kind === "remove") {
        const kept = new Set(entries.map(item => item.id));
        for (const item of previous) {
          if (item.type === "server" && !kept.has(item.id)) {
            void removeBookmarkCredentials(item.id).catch(() => error("storage"));
          }
        }
      }
    } catch (reason) {
      error(reason.message);
      return false;
    }
    if (action.kind === "remove") reconcileConnection();
    if (keepEditor && editor && (!editor.id || entries.some(item => item.id === editor.id))) {
      if (serverButton) updateServerButton();
    } else {
      dismissEditor();
    }
    return true;
  }

  function enter(id) {
    folderId = id;
    editor = null;
    notice.textContent = "";
    closeMenu();
    reveal();
    redraw();
    list.firstElementChild?.scrollIntoView({ block: "nearest" });
  }

  function inlineEditor(type, entry) {
    const form = document.createElement("form");
    form.className = "directory-bookmark-inline";
    const title = entry ? copy.rename : type === "folder" ? copy.folderName : copy.address;
    const input = inputField(entry ? "name" : type === "folder" ? "folderName" : "address", title, entry?.name);
    form.append(icon(type), input);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) return dismissEditor();
      if (entry) return change({ kind: "edit", id: entry.id, entry: { name } });
      const value = { name, type, parentId: folderId };
      if (type === "server") value.address = name;
      change({ kind: "add", entry: value });
    });
    input.addEventListener("blur", () => {
      if (editor?.form === form) dismissEditor();
    });
    return form;
  }

  function editForm(entry) {
    const form = document.createElement("form");
    form.className = "directory-bookmark-editor";
    const back = button(copy.editTitle, dismissEditor);
    back.prepend(icon("back"));
    form.append(back);
    function addCard() {
      const card = document.createElement("div");
      card.className = "directory-bookmark-card";
      form.append(card);
      return card;
    }

    let card = addCard();
    let saved = entry;
    const warning = document.createElement("small");
    warning.setAttribute("role", "status");

    function addField(key, field = inputField(key, copy[key], saved[key])) {
      field.name = key;
      const label = document.createElement("label");
      if (field.type === "checkbox") {
        label.className = "directory-bookmark-toggle";
        label.append(copy[key], field);
      } else if (key === "name") {
        label.className = "directory-bookmark-title";
        label.append(icon("server"), field);
      } else {
        label.append(copy[key], field);
      }
      card.append(label);
      field.addEventListener("change", () => commitField(field));
      return field;
    }

    function passwordField(key) {
      const input = addField(key);
      input.type = "password";
      input.dataset.secret = "true";
      const row = document.createElement("div");
      row.className = "directory-bookmark-password";
      const label = input.parentElement;
      label.replaceWith(row);
      const reveal = button("", () => {
        const visible = input.type === "password";
        input.type = visible ? "text" : "password";
        reveal.setAttribute("aria-label", visible ? copy.conceal : copy.reveal);
        reveal.setAttribute("aria-pressed", String(visible));
        input.focus();
      });
      reveal.setAttribute("aria-label", copy.reveal);
      reveal.setAttribute("aria-pressed", "false");
      reveal.append(icon("visible"));
      row.append(label, reveal);
      input.autocomplete = "new-password";
      input.disabled = true;
      return input;
    }

    function toggle(key) {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = entry[key] === true;
      addField(key, input);
      const description = document.createElement("p");
      description.textContent = copy[key + "Info"] + ".";
      card.append(description);
      return input;
    }

    addField("name").required = true;
    addField("address").required = true;
    const serverPassword = passwordField("serverPassword");
    card = addCard();
    const identities = getIdentities().identities;
    const identity = addField("identityId", document.createElement("select"));
    const fallback = identities.find(item => item.isDefault);
    identity.add(new Option([copy.defaultIdentity, fallback?.name].filter(Boolean).join(" · "), ""));
    for (const item of identities) {
      identity.add(new Option(item.name || item.nickname || item.uid || item.uuid, item.uuid));
    }
    if (entry.identityId && !identities.some(item => item.uuid === entry.identityId)) {
      identity.add(new Option(copy.unavailable, entry.identityId));
    }
    identity.value = entry.identityId || "";
    addField("nickname");
    card = addCard();
    const autoConnect = toggle("autoConnect");
    const connectMuted = toggle("connectMuted");
    card = addCard();
    const channel = addField("defaultChannel");
    const channelPassword = passwordField("channelPassword");

    function updateVisibility() {
      channelPassword.closest(".directory-bookmark-password").hidden = !channel.value.trim();
      connectMuted.parentElement.hidden = !autoConnect.checked;
    }
    channel.addEventListener("input", updateVisibility);
    updateVisibility();

    function showPersistence(result) {
      const hasPassword = serverPassword.value || channelPassword.value;
      warning.textContent = hasPassword && !result.persistent ? copy.temporary : "";
    }

    async function loadPasswords() {
      try {
        const credentials = await readBookmarkCredentials(entry);
        if (entry.address === saved.address) {
          serverPassword.value = credentials.serverPassword;
          if (entry.defaultChannel === saved.defaultChannel) channelPassword.value = credentials.channelPassword;
        }
        showPersistence(credentials);
      } catch {
        warning.textContent = copy.storage;
      }
      serverPassword.disabled = channelPassword.disabled = false;
    }

    function storePasswords() {
      void saveBookmarkCredentials(saved, {
        serverPassword: serverPassword.value,
        channelPassword: channelPassword.value,
      }).then(showPersistence, () => { warning.textContent = copy.storage; });
    }

    function commitField(field) {
      if (editor?.form !== form) return;
      if (field.dataset.secret) {
        storePasswords();
        return;
      }
      const key = field.name;
      const value = field.type === "checkbox" ? field.checked : field.value.trim();
      const previous = saved;
      try {
        entries = changeBookmarkTree({ kind: "edit", id: entry.id, entry: { [key]: value } });
        saved = entries.find(item => item.id === entry.id);
        if (field.type !== "checkbox") field.value = saved[key] || "";
        notice.textContent = "";
      } catch (reason) {
        if (field.type === "checkbox") field.checked = saved[key] === true;
        else field.value = saved[key] || "";
        updateVisibility();
        error(reason.message);
        return;
      }
      if (saved.address !== previous.address) {
        reconcileConnection();
        serverPassword.value = channelPassword.value = "";
        void removeBookmarkCredentials(saved.id).catch(() => error("storage"));
      } else if (saved.defaultChannel !== previous.defaultChannel) {
        channelPassword.value = "";
        if (!serverPassword.disabled) storePasswords();
      }
      updateVisibility();
      if (["name", "address", "identityId"].includes(key)) refresh();
    }

    const actions = document.createElement("footer");
    const duplicate = button(copy.duplicate, () => change({ kind: "duplicate", id: entry.id }));
    const remove = button(copy.removeEntry, () => {
      const rect = remove.getBoundingClientRect();
      popup(remove, rect.left, rect.bottom, saved, true);
    });
    duplicate.prepend(icon("duplicate"));
    remove.prepend(icon("itemClose"));
    remove.className = "is-destructive";
    actions.append(duplicate, remove);
    form.append(warning, actions);
    form.addEventListener("submit", event => event.preventDefault());
    form.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing || event.target.tagName !== "INPUT") return;
      event.preventDefault();
      event.target.blur();
      back.focus({ preventScroll: true });
    });
    void loadPasswords();
    return form;
  }

  function startEditor(type, entry, detailed = false) {
    if (!entry) {
      reveal();
      search = "";
    }
    notice.textContent = "";
    const form = detailed ? editForm(entry) : inlineEditor(type, entry);
    editor = { form, id: entry?.id, detailed };
    form.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.stopPropagation();
      dismissEditor();
    });
    redraw();
    const input = form.querySelector("input");
    input.focus();
    input.select();
  }

  function showMenu(source, x, y, confirm, populate) {
    closeMenu();
    menu = document.createElement("div");
    menu.className = "workspace-action-menu directory-bookmark-menu";
    menu.setAttribute("role", "menu");
    menu.classList.toggle("is-confirmation", confirm);
    const group = document.createElement("div");
    group.className = "workspace-menu-section workspace-menu-section-titleless";
    function add(key, symbol, action, label = copy[key]) {
      const item = button(label, () => {
        closeMenu();
        action();
      });
      item.dataset.action = key;
      item.setAttribute("role", "menuitem");
      if (symbol) item.prepend(icon(symbol).firstElementChild);
      if (key === "remove") item.classList.add("is-destructive");
      group.append(item);
    }
    populate(add, group);
    menu.append(group);
    document.body.append(menu);
    menu.style.left = Math.max(0, Math.min(x, innerWidth - menu.offsetWidth)) + "px";
    menu.style.top = Math.max(0, Math.min(y, innerHeight - menu.offsetHeight)) + "px";
    const items = [...group.querySelectorAll("button")];
    menu.addEventListener("keydown", event => {
      const index = items.indexOf(document.activeElement);
      if (event.key === "Escape" || event.key === "Tab") {
        closeMenu();
        source.focus();
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        items[(index + step + items.length) % items.length].focus();
      } else return;
      event.preventDefault();
      event.stopPropagation();
    });
    items[0].focus({ preventScroll: true });
  }

  function popup(source, x, y, entry, confirm = false) {
    const folder = entry.type === "folder";
    showMenu(source, x, y, confirm, (add, group) => {
      if (confirm) {
        const prompt = document.createElement("div");
        prompt.className = "directory-bookmark-prompt";
        prompt.textContent = (folder ? copy.recursive : copy.confirm).replaceAll("{name}", () => entry.name);
        group.append(prompt);
        add("cancel", "back", () => source.focus());
      } else {
        if (!folder) {
          add("edit", "edit", () => startEditor(entry.type, entry, true));
          add("duplicate", "duplicate", () => change({ kind: "duplicate", id: entry.id }));
        }
        add("rename", "edit", () => startEditor(entry.type, entry));
      }
      add("remove", "itemClose", () => {
        if (!confirm && (!folder || entries.some(item => item.parentId === entry.id))) {
          popup(source, x, y, entry, true);
        } else {
          change({ kind: "remove", id: entry.id });
        }
      });
    });
  }

  function clearDrop() {
    clearTimeout(hoverTimer);
    if (dropRow) delete dropRow.dataset.drop;
    dropRow = null;
  }

  function dragTarget(row, item, back) {
    row.addEventListener("dragover", event => {
      if (!dragId || item.id === dragId || search) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const rect = row.getBoundingClientRect();
      const offset = (event.clientY - rect.top) / rect.height;
      const into = back || (item.type === "folder" && offset > 0.25 && offset < 0.75);
      const edge = into ? "into" : offset < 0.5 ? "before" : "after";
      if (dropRow === row && row.dataset.drop === edge) return;
      clearDrop();
      dropRow = row;
      row.dataset.drop = edge;
      if (into && (back || entries.some(child => child.parentId === item.id))) {
        hoverTimer = setTimeout(() => {
          clearDrop();
          enter(back ? item.parentId : item.id);
        }, 1500);
      }
    });
    row.addEventListener("dragleave", event => {
      if (row === dropRow && !row.contains(event.relatedTarget)) clearDrop();
    });
    row.addEventListener("drop", event => {
      if (dropRow !== row || !dragId) return;
      event.preventDefault();
      event.stopPropagation();
      const edge = row.dataset.drop;
      const id = dragId;
      dragId = null;
      clearDrop();
      if (edge === "into") {
        change({ kind: "move", id, parentId: back ? item.parentId : item.id });
        return;
      }
      const next = visible[visible.indexOf(item) + 1];
      const beforeId = edge === "before" ? item.id : next?.id;
      if (beforeId !== id) change({ kind: "move", id, parentId: folderId, beforeId });
    });
  }

  function rowFor(item, back = false) {
    const row = document.createElement("article");
    row.className = "directory-bookmark-item directory-server-bookmark";
    row.dataset.bookmarkId = item.id;
    row.dataset.type = back ? "back" : item.type;
    const open = button("", () => {
      if (back) return enter(item.parentId);
      if (item.type === "folder") return enter(item.id);
      notice.textContent = "";
      if (!validBookmarkAddress(item.address)) return error("invalid-address");
      if (connect(item) === false) error("locked");
    });
    open.className = "directory-bookmark-open";
    open.title = item.address || item.name;
    const name = document.createElement("span");
    name.className = "directory-bookmark-name";
    name.textContent = item.name;
    open.append(icon(back ? "back" : item.type), name);
    row.append(open);
    dragTarget(row, item, back);
    if (back) return row;
    row.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      const rect = row.getBoundingClientRect();
      popup(open, event.clientX || rect.left, event.clientY || rect.top, item);
    });
    row.draggable = !search;
    row.addEventListener("dragstart", event => {
      closeMenu();
      dragId = item.id;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("application/x-tsweb-bookmark", item.id);
    });
    row.addEventListener("dragend", () => {
      dragId = null;
      clearDrop();
    });
    return row;
  }

  function render(language, query) {
    const text = labels[language] || labels.en;
    if (dirty || copy !== text || search !== query) {
      if (query !== search) editor = null;
      search = query;
      copy = text;
      dirty = false;
      for (const tool of tools) {
        tool.title = copy[tool.dataset.bookmarkTool];
        tool.setAttribute("aria-label", tool.title);
      }
      const folder = entries.find(item => item.id === folderId && item.type === "folder");
      if (!folder) folderId = "";
      visible = entries.filter(item => search
        ? [item.name, item.address].some(value => value?.toLocaleLowerCase().includes(search))
        : item.parentId === folderId);
      const rows = [];
      if (editor?.detailed) {
        rows.push(editor.form);
      } else {
        if (folder && !search) rows.push(rowFor(folder, true));
        if (editor && !editor.id) rows.push(editor.form);
        for (const item of visible) rows.push(editor?.id === item.id ? editor.form : rowFor(item));
      }
      list.replaceChildren(...rows);
    }
    if (serverButton) updateServerButton();
    return {
      count: visible.length,
      hasEntries: entries.length > 0,
      hideChannels: Boolean(editor?.detailed || (folderId && !search)),
      editing: Boolean(editor),
    };
  }

  header?.addEventListener("contextmenu", event => {
    event.preventDefault();
    event.stopPropagation();
    const source = event.target.closest("button") || header.querySelector("button");
    const rect = source.getBoundingClientRect();
    showMenu(source, event.clientX || rect.left, event.clientY || rect.bottom, false, add => {
      add("discover", "discovery", discover);
      add("folder", "folderAction", () => startEditor("folder"));
      add("server", "add", () => startEditor("server"));
      const channel = currentChannelAction();
      if (channel) add("channel", "bookmark", channel.run, channel.label);
    });
  });
  for (const tool of tools) {
    tool.addEventListener("click", () => {
      const type = tool.dataset.bookmarkTool;
      if (type === "discover") discover();
      else startEditor(type);
    });
  }
  document.addEventListener("pointerdown", event => {
    if (menu && !menu.contains(event.target)) closeMenu();
  }, true);
  window.addEventListener("resize", closeMenu);
  window.addEventListener("blur", closeMenu);
  window.addEventListener("storage", event => {
    if (event.key !== SERVER_BOOKMARK_STORAGE_KEY && event.key !== null) return;
    closeMenu();
    if (!load()) return;
    reconcileConnection();
    if (serverButton) updateServerButton();
    // Keep the current input mounted until commit. The store merges with the latest tree.
    if (editor) {
      const target = editor.id || folderId;
      if (!target || entries.some(item => item.id === target)) return;
      editor = null;
      error("missing");
    }
    redraw();
  });
  load();
  function contains({ address, name }) {
    return entries.some(item => item.type === "server" && item.name === name &&
      addressKey(item.address) === addressKey(address));
  }

  function findServer({ bookmarkId, address, identityId } = {}) {
    if (typeof address !== "string" || !address.trim()) return null;
    const key = addressKey(address);
    if (!key) return null;
    const requestedId = typeof bookmarkId === "string" ? bookmarkId : "";
    const requestedIdentity = typeof identityId === "string"
      ? identityId.trim()
      : "";
    const candidates = entries.filter(item => (
      item.type === "server" && addressKey(item.address) === key
    ));

    const defaultId = getIdentities().identities.find(item => item.isDefault)?.uuid;
    const matchesIdentity = item => !requestedIdentity || (item.identityId || defaultId) === requestedIdentity;
    const exact = candidates.find(item => item.id === requestedId && matchesIdentity(item));
    if (exact) return exact;
    if (requestedIdentity) {
      const bound = candidates.find(item => item.identityId === requestedIdentity);
      if (bound) return bound;
    }
    return candidates.find(item => !item.identityId && matchesIdentity(item)) || null;
  }

  function editServer(id) {
    const entry = entries.find(item => item.id === id && item.type === "server");
    if (!entry) {
      error("missing");
      return false;
    }
    enter(entry.parentId);
    startEditor("server", entry, true);
    return true;
  }

  function addSessionBookmark({ name, address, nickname, identityId, serverUid } = {}) {
    const serverName = typeof name === "string" ? name.trim() : "";
    const serverAddress = typeof address === "string" ? address.trim() : "";
    const requestedIdentity = typeof identityId === "string"
      ? identityId.trim()
      : "";
    if (!serverName || !serverAddress) {
      error("invalid-name");
      return null;
    }

    const existing = findServer({
      address: serverAddress,
      identityId: requestedIdentity,
    });
    if (existing && (!serverUid || !existing.serverUid || existing.serverUid === serverUid)) return existing;

    const previousIds = new Set(entries.map(item => item.id));
    const entry = {
      type: "server",
      parentId: "",
      name: serverName,
      address: serverAddress,
    };
    const serverNickname = typeof nickname === "string" ? nickname.trim() : "";
    if (serverNickname) entry.nickname = serverNickname;
    if (requestedIdentity) entry.identityId = requestedIdentity;
    if (serverUid) entry.serverUid = serverUid;
    if (!change({ kind: "add", entry }, { keepEditor: true })) return null;

    return entries.find(item => (
      item.type === "server"
      && !previousIds.has(item.id)
      && addressKey(item.address) === addressKey(serverAddress)
    )) || null;
  }

  function saveServer({ name, address }) {
    if (contains({ name, address })) return true;
    return change({ kind: "add", entry: { name, address, type: "server", parentId: "" } });
  }

  function matchingServers(server) {
    const key = addressKey(server.address);
    const matches = entries.filter(item => {
      if (item.type !== "server") return false;
      if (item.serverUid && server.serverUid) return item.serverUid === server.serverUid;
      return addressKey(item.address) === key;
    });
    const bound = matches.find(item => item.id === server.bookmarkId);
    return { matches, selected: bound || matches[0] };
  }

  function reconcileConnection() {
    const server = currentServer?.();
    if (server?.bookmarkId && !entries.some(item => item.type === "server" &&
        item.id === server.bookmarkId && addressKey(item.address) === addressKey(server.address))) {
      setBookmark("");
    }
  }

  function updateServerButton() {
    const server = currentServer();
    const selected = server && matchingServers(server).selected;
    serverButton.disabled = !server;
    serverButton.setAttribute("aria-pressed", String(Boolean(selected)));
    if (selected) serverButton.setAttribute("aria-haspopup", "menu");
    else serverButton.removeAttribute("aria-haspopup");
    serverButton.title = selected ? copy.savedServer.replace("{name}", () => selected.name) : copy.addServer;
    serverButton.setAttribute("aria-label", serverButton.title);
  }

  // Only learn a UID from the connection opened by this bookmark. A server
  // reached through an alias can then be recognized without switching identities.
  function rememberServerUid(server) {
    if (!server?.serverUid || !server.bookmarkId) return;
    const item = entries.find(entry => entry.id === server.bookmarkId && entry.type === "server");
    if (!item || item.serverUid || addressKey(item.address) !== addressKey(server.address)) return;
    try {
      const latest = readBookmarkTree().find(entry => entry.id === item.id);
      if (!latest || latest.address !== item.address || latest.serverUid !== item.serverUid) return;
      entries = changeBookmarkTree({ kind: "edit", id: item.id, entry: { serverUid: server.serverUid } });
    } catch {
      error("storage");
    }
  }

  serverButton?.addEventListener("click", () => {
    const server = currentServer();
    if (!server) return;
    if (!load()) return notify(copy.storage, true);
    const { selected } = matchingServers(server);
    if (!selected) {
      const saved = addSessionBookmark(server);
      if (saved) setBookmark(saved.id);
      notify(saved ? copy.saved : copy.storage, !saved);
      return;
    }
    const rect = serverButton.getBoundingClientRect();
    showMenu(serverButton, rect.left, rect.bottom, false, add => {
      add("saved", "bookmark", () => {
        const active = currentServer();
        if (!active || server.address !== active.address || server.serverUid !== active.serverUid) return;
        if (!load()) return notify(copy.storage, true);
        const latest = matchingServers(active).matches;
        if (latest.length > 1) return notify(copy.multiple, false, copy.multipleHint);
        if (latest[0]?.id !== selected.id) return updateServerButton();
        if (!change({ kind: "remove", id: selected.id }, { keepEditor: true })) return notify(copy.storage, true);
        notify(copy.removed);
      });
      add("homebase", "account", setupChat);
    });
    serverButton.setAttribute("aria-expanded", "true");
    menu.style.left = Math.max(0, rect.right - menu.offsetWidth) + "px";
    menu.querySelector('[data-action="saved"]').append(icon("tick"));
  });

  return {
    render, contains, saveServer,
    findServer, editServer, addSessionBookmark, rememberServerUid,
  };
}
