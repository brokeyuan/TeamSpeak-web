const awayPreferenceKey = "tsweb_away_message_v1";

function awayPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(awayPreferenceKey));
    return {
      message: typeof saved?.message === "string" ? saved.message.slice(0, 80) : "",
      global: saved?.global !== false,
    };
  } catch {
    return { message: "", global: true };
  }
}

export function setupToolbarMenus({ awayButton, outputButton, sessions, isAway, isMuted, t, icon }) {
  const selector = ".tsv-tool-button-context-menu-toggle";
  let panel;
  let source;
  let saveEditor;

  function close(restoreFocus = false) {
    if (!panel) return;
    saveEditor?.();
    saveEditor = null;
    panel.remove();
    source.querySelector(selector).classList.remove("active");
    source.setAttribute("aria-expanded", "false");
    if (restoreFocus) source.focus({ preventScroll: true });
    panel = source = null;
  }

  function position() {
    const rect = source.getBoundingClientRect();
    const left = Math.min(rect.left, innerWidth - panel.offsetWidth - 4);
    panel.style.left = Math.max(4, left) + "px";
    const top = rect.bottom + panel.offsetHeight <= innerHeight ? rect.bottom : rect.top - panel.offsetHeight;
    panel.style.top = Math.max(0, top) + "px";
  }

  function button(name, label, handler, symbol) {
    const item = document.createElement("button");
    item.type = "button";
    item.dataset.action = name;
    if (symbol) item.innerHTML = icon(symbol);
    item.append(label);
    item.addEventListener("click", handler);
    return item;
  }

  function editMessage() {
    const values = awayPreferences();
    const away = isAway();
    const form = document.createElement("form");
    form.className = "ts-away-message-menu";
    form.addEventListener("submit", event => {
      event.preventDefault();
      sessions.toolbar("away", true, { altKey: !values.global }, input.value);
      close(true);
    });
    const back = button("back", t("universal.back"), () => open(awayButton), "navigation_back");
    const hint = document.createElement("p");
    hint.textContent = t("away.toggle.menu.away_message_description");
    const input = document.createElement("input");
    input.type = "search";
    input.maxLength = 80;
    input.value = values.message;
    input.placeholder = t("away.toggle.menu.away_message");
    input.setAttribute("aria-label", input.placeholder);
    form.append(back, hint, input);
    if (sessions.multiple) {
      const scope = button("scope", "", () => {
        values.global = !values.global;
        update();
      });
      scope.setAttribute("role", "switch");
      function update() {
        scope.setAttribute("aria-checked", String(values.global));
        scope.textContent = t("away.toggle.menu.set_on") + " " +
          t(values.global ? "away.toggle.menu.set_on.all_servers" : "away.toggle.menu.set_on.current_server");
      }
      update();
      form.append(scope);
    }
    const actions = document.createElement("div");
    const apply = button("apply", away ? t("universal.updates").split("|")[0].trim() : t("universal.away"), () => form.requestSubmit());
    const cancel = button(away ? "available" : "cancel", t(away ? "universal.available" : "universal.cancel"), () => {
      if (away) sessions.toolbar("away", false, { altKey: !values.global });
      else saveEditor = null;
      close(true);
    });
    actions.append(apply, cancel);
    form.append(actions);
    saveEditor = () => {
      values.message = input.value;
      try { localStorage.setItem(awayPreferenceKey, JSON.stringify(values)); } catch {}
    };
    panel.replaceChildren(form);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", input.placeholder);
    position();
    input.focus({ preventScroll: true });
  }

  function open(anchor) {
    close();
    source = anchor;
    const presence = source === awayButton;
    const group = document.createElement("div");
    group.className = "workspace-menu-section";
    const heading = document.createElement("div");
    heading.className = "workspace-menu-section-title";
    heading.textContent = t(presence ? "away.toggle.menu.first_menu_title" : "settings.audio.speakers_headphones");
    group.append(heading);
    function row(name, key, symbol, active, action) {
      const item = button(name, t(key), () => {
        close(true);
        action();
      }, symbol);
      item.setAttribute("role", "menuitem");
      item.classList.toggle("active", active);
      group.append(item);
    }
    if (presence) {
      const global = sessions.defaultAway;
      const current = isAway();
      const message = awayPreferences().message;
      if (sessions.multiple) {
        row("all", global ? "away.toggle.menu.button.available_on_all_servers" : "away.toggle.menu.button.away_on_all_servers",
          "away", global, () => sessions.toolbar("away", !global, {}, message));
      }
      row("current", current ? "away.toggle.menu.button.available_on_current_server" : "away.toggle.menu.button.away_on_current_server",
        "away", current, () => sessions.toolbar("away", !current, { altKey: !current || sessions.multiple }, message));
      const edit = button("message", t("away.toggle.menu.button.set_away_message"), editMessage, "item_edit");
      edit.setAttribute("role", "menuitem");
      edit.insertAdjacentHTML("beforeend", icon("navigation_forward"));
      group.append(edit);
    } else {
      const global = sessions.defaultOutputMuted;
      const current = isMuted();
      row("all", global ? "toolbar.unmute.all" : "toolbar.mute.all", global ? "audio_output_muted" : "audio_output",
        global, () => sessions.toolbar("output", !global));
      row("current", current ? "toolbar.unmute.current" : "toolbar.mute.current", current ? "audio_output_muted" : "audio_output",
        current, () => sessions.toolbar("output", !current, { altKey: true }));
    }
    panel = document.createElement("div");
    panel.className = "workspace-action-menu session-toolbar-menu";
    panel.setAttribute("role", "menu");
    panel.setAttribute("aria-label", heading.textContent);
    panel.append(group);
    document.body.append(panel);
    source.querySelector(selector).classList.add("active");
    source.setAttribute("aria-expanded", "true");
    position();
    group.querySelector("button").focus({ preventScroll: true });
    panel.addEventListener("keydown", event => {
      if (event.key === "Escape") close(true);
      else if (!saveEditor && ["ArrowUp", "ArrowDown"].includes(event.key)) {
        const rows = [...group.querySelectorAll("button")];
        const offset = event.key === "ArrowDown" ? 1 : -1;
        rows[(rows.indexOf(document.activeElement) + rows.length + offset) % rows.length].focus();
      } else return;
      event.preventDefault();
      event.stopPropagation();
    });
  }

  for (const anchor of [awayButton, outputButton]) {
    anchor.setAttribute("aria-haspopup", "menu");
    anchor.setAttribute("aria-expanded", "false");
    const toggle = event => {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (source === anchor) close(true);
      else if (!anchor.querySelector(selector).classList.contains("tsv-is-visually-disabled")) open(anchor);
    };
    anchor.querySelector(selector).addEventListener("click", toggle);
    anchor.addEventListener("keydown", event => {
      if (event.key === "ArrowDown") toggle(event);
    });
  }
  document.addEventListener("pointerdown", event => {
    if (panel && !panel.contains(event.target) && !source.querySelector(selector).contains(event.target)) close();
  }, true);
  document.addEventListener("focusin", event => {
    if (panel && !panel.contains(event.target) && !source.contains(event.target)) close();
  });
  window.addEventListener("resize", () => close());
  window.addEventListener("blur", () => close());
  return { close };
}
