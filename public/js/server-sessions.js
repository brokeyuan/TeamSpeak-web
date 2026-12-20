import * as bookmarkCredentials from "./bookmark-credentials.js";
import { saveOpenBookmarks } from "./restore-bookmarks.js";

// Each additional server owns its DOM, transport, codecs and chat state. Only
// the top document manages the ordered list and the single capture target.
const registration = Symbol.for("tsweb.attachServerDocument");

export function isServerDocument() {
  return Boolean(window.frameElement?.[registration]);
}

export function attachServerDocument(hooks) {
  const frame = window.frameElement;
  if (frame?.[registration]) return frame[registration](window, hooks);
  return createServerWorkspace(hooks, mountDocument);
}

function mountDocument(id, register, fail) {
  const frame = document.createElement("iframe");
  frame.className = "server-workspace";
  frame.title = "TeamSpeak";
  frame.hidden = true;
  frame.allow = "microphone 'self'; autoplay 'self'; fullscreen 'self'";
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("workspace", id);
  frame.src = url.href;
  const timeout = setTimeout(fail, 20000);
  frame[registration] = (source, hooks) => {
    if (frame.contentWindow !== source || source.location.href !== url.href) return null;
    delete frame[registration];
    clearTimeout(timeout);
    return register(hooks);
  };
  document.body.append(frame);
  return {
    show(active) {
      frame.hidden = !active;
      if (active) frame.contentWindow?.focus();
    },
    remove() {
      clearTimeout(timeout);
      delete frame[registration];
      frame.remove();
    },
  };
}

export function createServerWorkspace(rootHooks, mount, save = saveOpenBookmarks) {
  const root = { id: "primary", hooks: rootHooks };
  const sessions = new Map();
  let nextId = 1;
  let active = root;
  let requestedFocus = root.id;
  let capture = null;
  let previousTargets = [];
  let refreshPending = false;
  const defaults = { output: false, away: false, awayMessage: "" };

  function associateBookmark(session, bookmarkId) {
    if (session.savedId === bookmarkId) return;
    session.savedId = bookmarkId;
    session.hooks.associateBookmark(bookmarkId);
    remember();
    refresh();
  }

  function refresh() {
    if (refreshPending) return;
    refreshPending = true;
    queueMicrotask(() => {
      refreshPending = false;
      for (const session of sessions.values()) session.hooks?.refresh();
    });
  }

  function remember() {
    save(Array.from(sessions.values(), session => ({
      bookmarkId: session.savedId,
      address: session.address,
      active: session === active,
    })));
  }

  function selectCapture(target) {
    if (target === capture) return;
    const old = capture;
    capture = null;
    old?.hooks?.capture(false);
    if (old && sessions.has(old.id)) previousTargets.push(old);
    previousTargets = previousTargets.filter(item => item !== target);
    capture = target;
    target?.hooks?.capture(true);
    refresh();
  }

  function activate(id) {
    const next = sessions.get(id);
    if (!next) return;
    requestedFocus = id;
    if (!next.hooks) {
      refresh();
      return;
    }
    if (active !== next) {
      const old = active;
      active = next;
      old.hooks.focus(false);
      old.frame?.show(false);
      next.frame?.show(true);
      next.hooks.focus(true);
      remember();
      refresh();
    }
    if (next.summary.connected && next.hooks.preferences().automaticMicEnable) selectCapture(next);
  }

  function remove(session) {
    if (!sessions.delete(session.id)) return;
    session.invite = null;
    if (requestedFocus === session.id) requestedFocus = active.id;
    previousTargets = previousTargets.filter(item => item !== session);
    if (capture === session) {
      const previous = rootHooks.preferences().reactivatePreviousTarget
        ? previousTargets.findLast(item => item.summary.connected) : null;
      selectCapture(previous || null);
    }
    if (active === session) {
      const fallback = Array.from(sessions.values()).findLast(item => item.hooks);
      if (fallback) activate(fallback.id);
      else if (session !== root) {
        active = root;
        root.hooks.focus(true);
      }
    }
    if (session.frame) {
      const saving = session.hooks?.pendingRecordingSave?.();
      if (saving) {
        // Removing the iframe aborts outstanding File System Access writes.
        session.frame.show(false);
        const release = () => session.frame.remove();
        void saving.then(release, release);
      } else {
        session.frame.remove();
      }
    }
    if (!sessions.size) root.hooks.capture(true);
    remember();
    refresh();
  }

  function start(session, request) {
    if (sessions.has(session.id)) return;
    session.invite = request.invite?.channelId ? request.invite : null;
    session.address = request.address;
    session.key = request.key;
    session.identityId = request.identityId;
    session.savedId = request.restoring ? request.bookmarkId : "";
    session.summary = { connected: false, nickname: request.nickname, serverName: request.address };
    sessions.set(session.id, session);
    if (sessions.size === 1) selectCapture(session);
    refresh();
  }

  function open(request) {
    const sameAddress = Array.from(sessions.values()).filter(item => item.key === request.key);
    const match = sameAddress.find(item => item.identityId === request.identityId);
    const existing = match || (!request.identityId && !request.explicitIdentity && !request.restoring && sameAddress[0]);
    if (existing) {
      if (request.bookmarkId && existing.summary.connected) {
        associateBookmark(existing, request.bookmarkId);
      }
      if (request.foreground) activate(existing.id);
      if (request.invite) {
        existing.invite = request.invite;
        deliverInvite(existing);
      }
      return;
    }
    if (!sessions.has(root.id)) {
      start(root, request);
      root.hooks.connect(request);
      if (request.foreground) activate(root.id);
      return;
    }
    const session = { id: String(nextId++) };
    start(session, request);
    if (request.foreground) requestedFocus = session.id;
    session.frame = mount(session.id, hooks => {
      session.hooks = hooks;
      const scope = bind(session);
      // Let the new document install its scope before starting the transport.
      queueMicrotask(() => {
        if (!sessions.has(session.id)) return;
        hooks.connect(request);
        if (requestedFocus === session.id || !sessions.has(active.id)) activate(session.id);
        refresh();
      });
      return scope;
    }, () => {
      remove(session);
      active.hooks.failed();
    });
  }

  function deliverInvite(session) {
    if (!session.invite || !session.hooks) return;
    const invite = session.invite;
    session.invite = null;
    if (!session.hooks.joinInvite(invite) && sessions.get(session.id) === session) {
      session.invite ??= invite;
    }
  }

  function bind(session) {
    return {
      // Use one serialized credential store, including its in-memory fallback.
      bookmarkCredentials,
      open,
      activate,
      openRecording(id) {
        const target = sessions.get(id);
        if (!target?.summary.connected || !target.summary.recording) return;
        activate(id);
        target.hooks.openRecording();
      },
      notifyError(message) { active.hooks.failed(message); },
      get active() { return session === active; },
      get bookmarkId() { return session.savedId || ""; },
      setBookmark(id) {
        if (sessions.has(session.id) && session.summary.connected) associateBookmark(session, id);
      },
      get connectedCount() {
        return Array.from(sessions.values()).filter(item => item.summary.connected).length;
      },
      get multiple() { return this.connectedCount > 1; },
      get defaultOutputMuted() { return defaults.output; },
      get defaultAway() { return defaults.away; },
      get defaultAwayMessage() { return defaults.awayMessage; },
      get audioTarget() { return capture?.summary; },
      toolbar(control, value, { altKey, shiftKey } = {}, message) {
        const global = !altKey && !shiftKey;
        if (global && control === "output") defaults.output = value;
        if (global && control === "away") {
          defaults.away = value;
          if (message !== undefined) defaults.awayMessage = message;
        }
        // TS6 scopes audio to the active audio target, presence to the selected server.
        const current = control === "away" ? session : capture;
        for (const target of sessions.values()) {
          if (!target.summary.connected) continue;
          if (altKey && target !== current) continue;
          if (!altKey && shiftKey && target === current) continue;
          target.hooks.toolbar(control, value, global && target === session, message);
        }
        if (control === "microphone" && !value && altKey && session.summary?.connected) selectCapture(session);
      },
      pushToTalk(enabled) {
        for (const target of sessions.values()) {
          if (target !== session) target.hooks?.pushToTalk(enabled);
        }
      },
      start(request) { start(session, request); },
      channelsReady() { deliverInvite(session); },
      connected(bookmarkId, identityId) {
        session.savedId = bookmarkId;
        session.identityId = identityId || session.identityId;
        if (session === active && session.hooks.preferences().automaticMicEnable) selectCapture(session);
        remember();
      },
      leave() { remove(session); },
      close(id) {
        const target = sessions.get(id);
        if (!target) return;
        if (target.hooks) target.hooks.disconnect();
        else remove(target);
      },
      input(id = session.id) {
        const target = sessions.get(id);
        if (!target?.summary.connected) return;
        const activating = target !== capture;
        selectCapture(target);
        target.hooks.input(activating);
      },
      output(id) { sessions.get(id)?.hooks?.output(); },
      menu(id) {
        const target = sessions.get(id);
        if (!target) return null;
        const disconnect = ["disconnect", () => this.close(id)];
        if (!target.summary.connected) return { actions: [disconnect] };
        // Each action belongs to the clicked connection, including permission queries.
        const menu = target.hooks.menu({
          bookmarkId: target.savedId,
          activate: () => activate(id),
          enableCapture() {
            if (sessions.get(id)?.summary.connected) selectCapture(target);
          },
          saveBookmark(bookmarkId) {
            associateBookmark(target, bookmarkId);
          },
        });
        menu.actions.push(disconnect);
        return menu;
      },
      resumeOutputs() {
        for (const item of sessions.values()) item.hooks?.resumeOutput();
      },
      routeHotkey(detail) { capture?.hooks?.hotkey(detail); },
      update(summary) {
        if (sessions.has(session.id) && Object.keys(summary).some(key => session.summary[key] !== summary[key])) {
          session.summary = summary;
          refresh();
        }
        return Array.from(sessions.values(), item => ({
          ...item.summary, id: item.id, address: item.address, active: item === active,
          bookmarkId: item.savedId, identityId: item.identityId,
          selected: item.id === requestedFocus,
        }));
      },
    };
  }
  return bind(root);
}
