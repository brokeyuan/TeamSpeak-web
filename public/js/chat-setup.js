import { readBookmarkTree } from "./directory-server-bookmarks.js";

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action, className) {
  const node = element("button", text, className);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

export function openChatSetup({ layout, language, icon, connect, discover, openAccount }) {
  const chinese = language === "zh";
  const panel = element("section", "", "ts-homebase-setup");
  const header = element("header");
  const heading = element("h2", chinese ? "设置聊天" : "Setup Chat");
  const back = button("", () => {
    if (panel.dataset.step === "intro" || !copy) close();
    else intro();
  });
  back.title = chinese ? "返回" : "Back";
  back.setAttribute("aria-label", back.title);
  back.append(icon("back"));
  header.append(back, heading);
  const content = element("div", "", "ts-homebase-content");
  panel.append(header, content);
  layout.append(panel);
  const controller = new AbortController();
  let copy;
  let search;

  function close() {
    controller.abort();
    search?.abort();
    panel.remove();
  }

  layout.addEventListener("tsweb-close-resource", close, { signal: controller.signal });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.isComposing && panel.contains(event.target)) {
      event.stopPropagation();
      back.click();
    }
  }, { signal: controller.signal });

  function step(id, title) {
    search?.abort();
    panel.dataset.step = id;
    content.replaceChildren(element("h3", title));
    panel.scrollTop = 0;
    back.focus({ preventScroll: true });
  }

  function option(title, description, symbol, action) {
    const row = button("", action, "ts-homebase-option");
    const details = element("span");
    details.append(element("strong", title), element("span", description));
    row.append(icon(symbol), details, icon("expander"));
    return row;
  }

  function intro() {
    const t = key => copy["setup_chat.intro." + key];
    step("intro", t("title"));
    const features = element("div", "", "ts-homebase-features");
    features.append(element("strong", t("get_features")));
    for (const [key, tooltip] of [["contacts", "contacts"], ["group_chats", "group_chats"], ["chats", "chats"], ["file.plural", "files"]]) {
      const label = copy["universal." + key].split("|").at(-1).trim();
      const feature = element("span", "✓ " + label);
      feature.title = t("features.tooltips." + tooltip);
      features.append(feature);
    }
    const info = element("p", t("homebase.info").replace("{disclosure}", "ⓘ"));
    info.title = t("homebase.info.tooltip");
    const hosting = element("div", "", "ts-homebase-hosting");
    const own = element("article");
    const unavailable = element("button", t("homebase.self_host.not_available"));
    unavailable.disabled = true;
    own.append(element("strong", t("homebase.self_host.title")), element("p", t("homebase.self_host.subtitle")), unavailable);
    const central = element("article");
    central.append(element("strong", t("homebase.use_myts")), element("p", t("homebase.use_myts.limits")), button(t("use_myts"), myTeamSpeak));
    hosting.append(own, central);
    const choices = element("div", "", "ts-homebase-choices");
    choices.append(
      option(t("homebase.from_bookmarks"), t("homebase.from_bookmarks.info"), "bookmarks", () => bookmarks("")),
      option(t("homebase.from_public"), t("homebase.from_public.info"), "search", publicServers),
    );
    content.append(
      element("p", t("features").replace("{contacts}", copy["universal.contacts"].split("|").at(-1).trim())
        .replace("{groupChats}", copy["universal.group_chats"].split("|").at(-1).trim())),
      element("p", t("get_started")), info, features,
      element("h3", "» " + t("homebase.choose")),
      choices, hosting,
    );
  }

  function myTeamSpeak() {
    step("myts", copy["setup_chat.myts.title"]);
    content.append(
      element("p", copy["setup_chat.myts.host_on_myts"].replace("{myts}", copy["universal.myts"])),
      element("p", copy["setup_chat.myts.limits"]),
    );
    for (const key of ["persistent_storage", "large_files"]) {
      const limit = "setup_chat.myts.limits." + key;
      content.append(element("strong", copy[limit]), element("p", copy[limit + ".info"]));
    }
    content.append(
      element("p", chinese ? "此网页当前未连接 myTS 账户服务。" : "This web client is not connected to a myTS account service."),
      button(copy["settings.account.title"], () => { close(); openAccount(); }),
      button(copy["setup_chat.other_options"], intro),
    );
  }

  function server(item, status) {
    return option(item.name, item.address, "server", () => {
      if (connect(item) === false) {
        status.textContent = chinese ? "此网关只允许连接指定的服务器。" : "This gateway only allows connections to its configured server.";
      }
    });
  }

  function bookmarks(parentId) {
    step("bookmarks", copy["setup_chat.bookmarks.title"]);
    const status = element("p");
    status.setAttribute("role", "alert");
    content.append(element("p", copy["setup_chat.bookmarks.info"]), element("strong", copy["setup_chat.bookmarks.features.warning"]), status);
    let entries;
    try {
      entries = readBookmarkTree();
    } catch {
      status.textContent = chinese ? "读取书签失败。" : "Could not read bookmarks.";
      return;
    }
    const current = entries.find(item => item.id === parentId);
    if (current) content.append(option(current.name, copy["universal.back"], "back", () => bookmarks(current.parentId)));
    const children = entries.filter(item => item.parentId === parentId);
    for (const folder of children.filter(item => item.type === "folder")) {
      content.append(option(folder.name, "", "folder", () => bookmarks(folder.id)));
    }
    for (const item of children.filter(item => item.type === "server")) content.append(server(item, status));
    if (!children.length) content.append(element("p", copy["setup_chat.servers.empty"]));
    content.append(button(copy["setup_chat.other_options"], intro));
  }

  async function publicServers() {
    step("public", copy["setup_chat.public.title"]);
    const request = new AbortController();
    search = request;
    const status = element("p", "…");
    status.setAttribute("role", "status");
    const list = element("div");
    content.append(element("p", copy["setup_chat.public.info"]), status, list,
      element("p", copy["setup_chat.public.view_discovery"]), button(copy["discovery.server"], discover),
      button(copy["setup_chat.other_options"], intro));
    try {
      const response = await fetch("/api/discovery?homebase=1", { signal: request.signal });
      if (!response.ok) throw new Error(String(response.status));
      const { entries } = await response.json();
      if (request.signal.aborted) return;
      status.textContent = entries.length ? "" : copy["setup_chat.servers.empty"];
      for (const item of entries) list.append(server(item, status));
    } catch {
      if (request.signal.aborted) return;
      status.replaceChildren(chinese ? "加载服务器失败。" : "Could not load servers.", button(chinese ? "重试" : "Retry", publicServers));
    }
  }

  async function load() {
    content.textContent = "…";
    try {
      const response = await fetch(chinese ? "/locales/zh_Hans.json" : "/locales/en.json", { signal: controller.signal });
      if (!response.ok) throw new Error(String(response.status));
      copy = await response.json();
      if (!controller.signal.aborted) intro();
    } catch {
      if (!controller.signal.aborted) content.replaceChildren(button(chinese ? "重试" : "Retry", load));
    }
  }
  void load();
}
