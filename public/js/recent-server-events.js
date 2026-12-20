import { normalizeLanguageTag } from "./appearance-settings-model.js";
import { renderServerWelcome } from "./server-welcome.js";

const extendedKey = "server_log_always_open_large";
const maxEvents = 500;

function readExtended() {
  try {
    const value = localStorage.getItem(extendedKey);
    return value !== null && value !== "false" && value !== "0";
  } catch {
    return false;
  }
}

export function setupRecentServerEvents({ button, layout, records, openFullLog, language, use24Hour, t }) {
  const model = globalThis.TeamSpeakServerEventModel;
  const menu = document.getElementById("recent-server-events");
  if (typeof menu.showPopover !== "function") {
    menu.hidden = true;
    button.addEventListener("click", openFullLog);
    const refresh = () => {
      button.title = t("server.footer_buttons.server.log.extended");
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-controls", "server-information-events-panel");
      button.removeAttribute("aria-haspopup");
      button.removeAttribute("aria-expanded");
    };
    refresh();
    return { close() {}, refresh };
  }
  const expand = document.getElementById("expand-server-events");
  const scroll = menu.querySelector(".ts-server-events-list");
  const list = scroll.querySelector("ul");
  let extended = readExtended();
  let formatter;

  function updateButton() {
    const label = t(extended ? "server.footer_buttons.server.log.extended" : "server.footer_buttons.server.log.recent");
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-controls", extended ? "server-information-events-panel" : menu.id);
    if (extended) {
      menu.hidePopover();
      button.removeAttribute("popovertarget");
      button.removeAttribute("aria-haspopup");
      button.removeAttribute("aria-expanded");
    } else {
      button.setAttribute("popovertarget", menu.id);
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-expanded", String(menu.matches(":popover-open")));
    }
  }

  function position() {
    const anchor = button.getBoundingClientRect();
    const left = layout.getBoundingClientRect().left + 10;
    menu.style.left = `${left}px`;
    menu.style.width = `${Math.max(0, anchor.right - left)}px`;
    menu.style.bottom = `${innerHeight - anchor.top}px`;
  }

  function append(record) {
    const date = new Date(record.creationTime);
    if (!Number.isFinite(date.getTime())) return;
    const row = document.createElement("li");
    row.className = `ts-event-${model.eventRowColor(record.type)}`;
    const line = document.createElement("div");
    line.className = "text";
    if (record.type === model.EVENT_TYPE.ServerMessage) {
      renderServerWelcome(line, record.title || record.plainMessage, language());
    } else {
      line.textContent = record.title;
    }
    const time = document.createElement("time");
    time.className = "time";
    time.dateTime = date.toISOString();
    time.textContent = formatter.format(date);
    row.append(line, time);
    list.append(row);
    if (list.childElementCount > maxEvents) list.firstElementChild.remove();
  }

  function render() {
    formatter = new Intl.DateTimeFormat(normalizeLanguageTag(language()), {
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: use24Hour() ? "h23" : "h12",
    });
    list.replaceChildren();
    records().filter(model.isRecentServerEvent).slice(-maxEvents).forEach(append);
    scroll.scrollTop = scroll.scrollHeight;
  }

  const observer = new ResizeObserver(position);
  menu.addEventListener("beforetoggle", event => {
    const opening = event.newState === "open";
    if (!extended) button.setAttribute("aria-expanded", String(opening));
    if (opening) {
      position();
      observer.observe(layout);
      observer.observe(button.closest(".channel-footer"));
    } else {
      observer.disconnect();
      list.replaceChildren();
    }
  });
  menu.addEventListener("toggle", () => {
    if (!menu.matches(":popover-open")) return;
    render();
    expand.focus({ preventScroll: true });
  });
  button.addEventListener("click", () => {
    if (extended) openFullLog();
  });
  expand.addEventListener("click", () => {
    menu.hidePopover();
    openFullLog();
  });
  window.addEventListener("tsweb-server-event", ({ detail }) => {
    if (!menu.matches(":popover-open") || !formatter || !model.isRecentServerEvent(detail)) return;
    append(detail);
    scroll.scrollTop = scroll.scrollHeight;
  });
  window.addEventListener("tsweb-server-log-extended", event => {
    extended = event.detail;
    updateButton();
  });
  window.addEventListener("storage", event => {
    if (event.key !== extendedKey && event.key !== null) return;
    extended = readExtended();
    updateButton();
  });
  updateButton();
  return {
    close: () => menu.hidePopover(),
    refresh() {
      updateButton();
      if (menu.matches(":popover-open")) render();
    },
  };
}
