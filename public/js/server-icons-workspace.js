import { createServerIconPreviews, showServerIcon, uploadServerIcon, validIconId } from "./server-icon-previews.js";

const labels = {
  en: {
    title: "Server Icons", back: "Back", upload: "Upload icons", refresh: "Refresh", menu: "View Mode",
    empty: "No server icons found", loading: "Loading icons", failed: "Server icons are unavailable.",
    uploaded: "Icon uploaded successfully", set: "Icon set", canceled: "Cancel", confirm: "Confirm",
    uploadError: "Failed to upload icon: {reason}", setError: "Failed to set icon: {msg}", manage: "Manage",
    small: "Small Icons", normal: "Normal Icons", large: "Large Icons", extra: "Extra Large Icons",
    clear: "Remove icon", delete: "Delete", deleteAll: "Remove all", warning: "Warning",
    singleWarning: "Are you sure you want to remove this icon? This cannot be undone.",
    allWarning: "Are you sure you want to remove all icons? This cannot be undone.",
    serverGroup: "Use for server group", channelGroup: "Use for channel group",
    channel: "Use for channel", member: "Use as client icon", server: "Use as server icon",
    targetHeadings: { serverGroup: "Server Groups", channelGroup: "Channel Groups", channel: "Channels", member: "Clients" },
  },
  zh: {
    title: "服务器图标", back: "返回", upload: "上传图标", refresh: "刷新", menu: "查看模式",
    empty: "未找到服务器图标", loading: "正在加载图标", failed: "无法读取服务器图标。",
    uploaded: "图标上传成功", set: "图标已设置", canceled: "取消", confirm: "确认",
    uploadError: "图标上传失败：{reason}", setError: "无法设置图标：{msg}", manage: "管理",
    small: "小图标", normal: "中图标", large: "大图标", extra: "特大图标",
    clear: "移除图标", delete: "删除", deleteAll: "移除全部", warning: "警告",
    singleWarning: "您确定要移除此图标吗？此操作无法撤消。", allWarning: "确定要移除所有图标吗？此操作无法撤销。",
    serverGroup: "用于服务器组", channelGroup: "用于频道组",
    channel: "用于频道", member: "用作客户端图标", server: "用作服务器图标",
    targetHeadings: { serverGroup: "服务器组", channelGroup: "频道组", channel: "频道", member: "客户端" },
  },
};
const targetIcons = { serverGroup: "bookmarks", channelGroup: "channel", channel: "channel", member: "client_voiceless" };

export function createServerIconsWorkspace({ panel, api, close, menuIcon, openMenu, closeMenu }) {
  const text = labels[api.language()] ?? labels.en;
  const previews = createServerIconPreviews(api.prepareServerIcon);
  const active = () => !previews.signal.aborted;
  const sizes = ["small", "normal", "large", "extra"];
  let icons = [];
  let groupList;
  let busy = false;
  let refreshAfter = 0;
  let refreshTimer;
  let view = "large";
  let currentIcon = api.serverIconId();

  function button(label, action, glyph) {
    const item = document.createElement("button");
    item.type = "button";
    item.textContent = label;
    item.addEventListener("click", action);
    if (glyph) item.prepend(menuIcon(glyph));
    return item;
  }

  const header = document.createElement("header");
  const back = button(text.back, () => close(), "navigation_back");
  const title = document.createElement("h2");
  title.id = "server-icons-workspace-title";
  title.tabIndex = -1;
  title.append(menuIcon("server_icons"), text.title);
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.multiple = true;
  fileInput.accept = "image/png,image/jpeg,image/svg+xml";
  fileInput.hidden = true;
  const clear = button(text.clear, () => { void mutate(() => assign({ kind: "server" }, 0)); }, "delete");
  const upload = button(text.upload, () => fileInput.click(), "upload");
  const refresh = button(text.refresh, () => { void load(); }, "refresh");
  const settings = button(text.menu, event => viewMenu(settings, point(event)), "item_menu");
  settings.addEventListener("contextmenu", event => {
    event.preventDefault();
    if (!settings.disabled) viewMenu(settings, point(event));
  });
  for (const control of [back, upload, refresh, settings]) {
    control.title = control.textContent;
    control.setAttribute("aria-label", control.textContent);
    control.lastChild.remove();
  }
  header.append(back, title, clear, upload, refresh, settings, fileInput);
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const grid = document.createElement("div");
  grid.className = "server-icon-grid";
  grid.dataset.size = view;
  panel.replaceChildren(header, status, grid);

  function syncControls() {
    clear.hidden = !currentIcon;
    clear.disabled = upload.disabled = settings.disabled = busy;
    refresh.disabled = busy || Date.now() < refreshAfter;
    grid.inert = busy;
  }

  function point(event) {
    return event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : null;
  }

  function menuContent() {
    const section = document.createElement("div");
    section.className = "workspace-menu-section";
    return section;
  }

  function menuItem(menu, label, action, glyph) {
    const item = button(label, action, glyph);
    item.setAttribute("role", "menuitem");
    menu.append(item);
    return item;
  }

  function submenuItem(menu, kind, action) {
    const item = menuItem(menu, text[kind], action, targetIcons[kind]);
    const arrow = menuIcon("navigation_forward");
    arrow.classList.add("workspace-menu-accessory");
    item.setAttribute("aria-haspopup", "menu");
    item.append(arrow);
  }

  function menuHeading(menu, label) {
    const heading = document.createElement("div");
    heading.className = "workspace-menu-section-title";
    heading.textContent = label;
    menu.append(heading);
  }

  function viewMenu(anchor, location) {
    const menu = menuContent();
    menuHeading(menu, text.menu);
    for (const size of sizes) {
      const item = menuItem(menu, text[size], () => {
        view = size;
        grid.dataset.size = size;
        closeMenu(true);
      }, "item_menu");
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(size === view));
    }
    menuHeading(menu, text.manage);
    const removeAll = menuItem(menu, text.deleteAll, () => {
      confirmDelete(anchor, location, [...icons], true);
    }, "item_close");
    removeAll.classList.add("is-destructive");
    removeAll.disabled = !icons.length;
    openMenu(anchor, location, text.menu, menu);
  }

  function iconMenu(anchor, location, id) {
    if (busy) return;
    const menu = menuContent();
    const channels = api.serverIconTargets("channel");
    const members = api.serverIconTargets("member");
    function choices(kind, items) {
      const submenu = menuContent();
      menuItem(submenu, text.back, () => iconMenu(anchor, location, id), "navigation_back");
      menuHeading(submenu, text.targetHeadings[kind]);
      for (const { target, name, iconId } of items) {
        const choice = menuItem(submenu, name, () => runAssignment(target, id));
        const picture = document.createElement("span");
        picture.className = "server-icon-menu-target";
        picture.append(menuIcon(targetIcons[kind]));
        choice.prepend(picture);
        if (validIconId(iconId)) void showServerIcon(picture, previews.get, iconId);
      }
      openMenu(anchor, location, text[kind], submenu);
    }
    for (const kind of ["serverGroup", "channelGroup"]) {
      const items = groupList?.[kind === "serverGroup" ? "server" : "channel"] ?? [];
      if (items.length) submenuItem(menu, kind, () => {
        choices(kind, items.map(({ id, name, iconId }) => ({ target: { kind, id }, name, iconId })));
      });
    }
    if (channels.length) submenuItem(menu, "channel", () => choices("channel", channels));
    if (members.length) submenuItem(menu, "member", () => choices("member", members));
    menuItem(menu, text.server, () => runAssignment({ kind: "server" }, id), "server_global");
    menuItem(menu, text.delete, () => confirmDelete(anchor, location, [id], false), "item_close").classList.add("is-destructive");
    openMenu(anchor, location, text.title, menu);
  }

  function runAssignment(target, id) {
    closeMenu(true);
    void mutate(() => assign(target, id));
  }

  async function assign(target, id) {
    const result = await api.assignServerIcon(target, id);
    if (result.error) throw new Error(text.setError.replace("{msg}", () => result.error));
    if (target.kind === "server") {
      currentIcon = id;
      if (id === 0 && document.activeElement === clear) title.focus({ preventScroll: true });
    }
    return target.kind === "member" ? text.set : "";
  }

  function confirmDelete(anchor, location, ids, all) {
    if (!ids.length || busy) return;
    const menu = menuContent();
    menu.classList.add("server-icon-confirm");
    menuItem(menu, text.canceled, () => closeMenu(true), "item_close");
    const prompt = document.createElement("p");
    prompt.textContent = all ? text.allWarning : text.singleWarning;
    menu.append(prompt);
    menuItem(menu, text.confirm, () => {
      closeMenu(true);
      void mutate(async () => {
        try {
          for (const id of ids) {
            if (!active()) break;
            const result = await api.deleteServerIcon(id);
            if (result.error) throw new Error(result.error);
          }
        } finally {
          if (active()) await readIcons();
        }
        return icons.length ? "" : text.empty;
      });
    }).classList.add("is-destructive");
    openMenu(anchor, location, text.warning, menu);
  }

  async function readIcons() {
    const result = await api.readServerIcons();
    if (!active()) return;
    if (!Array.isArray(result?.icons)) throw new Error(result?.error || text.failed);
    icons = [...new Set(result.icons.filter(validIconId))];
    const items = icons.map(id => {
      const item = button("", event => iconMenu(item, point(event), id), "server_icons");
      item.setAttribute("aria-label", text.title + " " + id);
      item.title = String(id);
      item.addEventListener("contextmenu", event => {
        event.preventDefault();
        iconMenu(item, point(event), id);
      });
      return item;
    });
    grid.replaceChildren(...items);
    for (const [index, item] of items.entries()) void showServerIcon(item, previews.get, icons[index]);
  }

  async function mutate(operation) {
    if (busy || !active()) return;
    busy = true;
    status.textContent = text.loading;
    syncControls();
    try {
      const message = await operation();
      if (active()) status.textContent = message || "";
    } catch (error) {
      if (active()) status.textContent = error.message;
    } finally {
      busy = false;
      if (active()) syncControls();
    }
  }

  async function load() {
    await mutate(async () => {
      await readIcons();
      if (!active()) return "";
      refreshAfter = Date.now() + 10_000;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(syncControls, 10_000);
      return icons.length ? "" : text.empty;
    });
  }

  fileInput.addEventListener("change", () => {
    const files = Array.from(fileInput.files);
    fileInput.value = "";
    if (!files.length) return;
    void mutate(async () => {
      try {
        for (const file of files) await uploadServerIcon(file, api.prepareServerIconUpload, previews.signal);
      } catch (error) {
        throw new Error(text.uploadError.replace("{reason}", () => error.message));
      } finally {
        if (active()) await readIcons();
      }
      return text.uploaded;
    });
  });

  return {
    start() {
      title.focus({ preventScroll: true });
      void load();
      void api.serverIconManagement(true).then(result => {
        if (active()) groupList = result.groups;
      });
    },
    updateServerIcon(iconId) {
      currentIcon = iconId;
      syncControls();
    },
    dispose() {
      clearTimeout(refreshTimer);
      previews.dispose();
    },
  };
}
