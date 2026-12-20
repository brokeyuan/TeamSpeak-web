export const CHAT_TARGET_MODE = Object.freeze({
  PRIVATE: 1,
  CHANNEL: 2,
  SERVER: 3,
});

export const CHAT_SESSION_KIND = Object.freeze({
  PRIVATE: "private",
  CHANNEL: "channel",
  SERVER: "server",
});

export const CHAT_READ_BOTTOM_THRESHOLD = 32;

export function chatDomMessageKey(chatKey, messageId) {
  const key = String(chatKey ?? "");
  const id = String(messageId ?? "");
  return key && id ? `${key}\u0000${id}` : "";
}

function normalizedId(value) {
  if (value === null || value === undefined || value === "") return "";
  return String(value);
}

function clientId(client) {
  return normalizedId(client?.clid ?? client?.id);
}

function clientUid(client) {
  return normalizedId(client?.uid ?? client?.clientUniqueIdentifier);
}

function findClient(clients, { id = "", uid = "" } = {}) {
  const wantedId = normalizedId(id);
  const wantedUid = normalizedId(uid);
  if (!wantedId && !wantedUid) return undefined;
  return (clients ?? []).find(client => {
    if (wantedUid && clientUid(client) === wantedUid) return true;
    return Boolean(wantedId && clientId(client) === wantedId);
  });
}

function isOwnMessage(message, { selfUid = "", selfClid = null } = {}) {
  const senderUid = normalizedId(message?.invokerUID);
  const senderClid = normalizedId(message?.invokerID);
  const ownUid = normalizedId(selfUid);
  const ownClid = normalizedId(selfClid);
  return Boolean((ownUid && senderUid === ownUid) || (ownClid && senderClid === ownClid));
}

function privatePeerForMessage(message, context = {}) {
  const clients = context.clients ?? [];
  const own = isOwnMessage(message, context);

  if (own) {
    const peerClid = normalizedId(message?.targetID);
    const client = findClient(clients, { id: peerClid });
    return {
      uid: clientUid(client),
      clid: peerClid,
      nickname: normalizedId(client?.nickname ?? client?.name),
    };
  }

  const senderClid = normalizedId(message?.invokerID);
  const client = findClient(clients, {
    id: senderClid,
    uid: message?.invokerUID,
  });
  return {
    uid: normalizedId(message?.invokerUID) || clientUid(client),
    clid: senderClid,
    nickname: normalizedId(message?.invokerName ?? client?.nickname ?? client?.name),
  };
}

export function isNearChatBottom(distanceToBottom) {
  const distance = Number(distanceToBottom);
  return Number.isFinite(distance) && distance <= CHAT_READ_BOTTOM_THRESHOLD;
}

export function targetModeForKey(key) {
  const value = String(key ?? "");
  if (value === CHAT_SESSION_KIND.SERVER) return CHAT_TARGET_MODE.SERVER;
  if (value.startsWith(`${CHAT_SESSION_KIND.CHANNEL}:`)) return CHAT_TARGET_MODE.CHANNEL;
  if (value.startsWith(`${CHAT_SESSION_KIND.PRIVATE}:`)) return CHAT_TARGET_MODE.PRIVATE;
  throw new Error(`Unsupported chat session key: ${value}`);
}

export function sessionKindForKey(key) {
  const value = String(key ?? "");
  if (value === CHAT_SESSION_KIND.SERVER) return CHAT_SESSION_KIND.SERVER;
  if (value.startsWith(`${CHAT_SESSION_KIND.CHANNEL}:`)) return CHAT_SESSION_KIND.CHANNEL;
  if (value.startsWith(`${CHAT_SESSION_KIND.PRIVATE}:`)) return CHAT_SESSION_KIND.PRIVATE;
  throw new Error(`Unsupported chat session key: ${value}`);
}

export function conversationKeyForMessage(message, context = {}) {
  const targetMode = Number(message?.targetMode);
  if (targetMode === CHAT_TARGET_MODE.SERVER) return CHAT_SESSION_KIND.SERVER;
  if (targetMode === CHAT_TARGET_MODE.CHANNEL) {
    const targetId = normalizedId(message?.targetID);
    const channelId = targetId && targetId !== "0"
      ? targetId
      : normalizedId(context.currentChannelId);
    if (!channelId) throw new Error("A channel chat message requires a channel ID");
    return `${CHAT_SESSION_KIND.CHANNEL}:${channelId}`;
  }
  if (targetMode === CHAT_TARGET_MODE.PRIVATE) {
    const peer = privatePeerForMessage(message, context);
    if (peer.uid) return `${CHAT_SESSION_KIND.PRIVATE}:${peer.uid}`;
    if (peer.clid) return `${CHAT_SESSION_KIND.PRIVATE}:clid:${peer.clid}`;
    throw new Error("A private chat message requires a peer UID or client ID");
  }
  throw new Error(`Unsupported chat target mode: ${String(message?.targetMode)}`);
}

function privateIdentityFromKey(key) {
  const prefix = `${CHAT_SESSION_KIND.PRIVATE}:`;
  if (!String(key).startsWith(prefix)) return { uid: "", clid: "" };
  const identity = String(key).slice(prefix.length);
  if (identity.startsWith("clid:")) return { uid: "", clid: identity.slice(5) };
  return { uid: identity, clid: "" };
}

function createSession(key, options = {}) {
  const kind = sessionKindForKey(key);
  const at = options.at ?? null;
  if (kind === CHAT_SESSION_KIND.SERVER) {
    return {
      key,
      kind,
      title: options.title || "Server",
      channelId: "",
      peerUid: "",
      peerClid: "",
      messages: [],
      draft: "",
      unread: 0,
      visible: false,
      opened: true,
      lastRead: at,
      lastActivityAt: at,
    };
  }
  if (kind === CHAT_SESSION_KIND.CHANNEL) {
    const channelId = String(key).slice(`${CHAT_SESSION_KIND.CHANNEL}:`.length);
    return {
      key,
      kind,
      title: options.title || `Channel ${channelId}`,
      channelId,
      peerUid: "",
      peerClid: "",
      messages: [],
      draft: "",
      unread: 0,
      visible: false,
      opened: true,
      lastRead: at,
      lastActivityAt: at,
    };
  }
  const identity = privateIdentityFromKey(key);
  return {
    key,
    kind,
    title: options.title || identity.uid || (identity.clid ? `Client ${identity.clid}` : "Private chat"),
    channelId: "",
    peerUid: normalizedId(options.peerUid ?? identity.uid),
    peerClid: normalizedId(options.peerClid ?? identity.clid),
    messages: [],
    draft: "",
    unread: 0,
    visible: false,
    opened: true,
    lastRead: at,
    lastActivityAt: at,
  };
}

function copySession(session) {
  return {
    ...session,
    messages: session.messages.map(message => ({ ...message })),
  };
}

function messageSequenceFromId(messageId) {
  const match = String(messageId ?? "").match(/^tsweb-chat-(?:message|event)-(\d+)$/);
  return match ? Number(match[1]) : 0;
}

function mergeSessionMessages(historyMessages, currentMessages) {
  const merged = new Map();
  for (const message of historyMessages ?? []) {
    const messageId = normalizedId(message?.messageId);
    if (!messageId) continue;
    merged.set(messageId, { ...message });
  }
  for (const message of currentMessages ?? []) {
    const messageId = normalizedId(message?.messageId);
    if (!messageId) continue;
    merged.set(messageId, { ...message });
  }
  return [...merged.values()].sort((left, right) => {
    const timeDifference = (Number(left.at) || 0) - (Number(right.at) || 0);
    if (timeDifference) return timeDifference;
    return String(left.messageId).localeCompare(String(right.messageId));
  });
}

export class ChatSessionStore {
  #sessions = new Map();
  #activationHistory = [];
  #listeners = new Set();
  #selfUid;
  #selfClid;
  #clients;
  #currentChannelId;
  #activeKey = null;
  #windowFocused;
  #chatVisible;
  #distanceToBottom;
  #clock;
  #messageSequence = 0;

  constructor(options = {}) {
    this.#selfUid = normalizedId(options.selfUid);
    this.#selfClid = normalizedId(options.selfClid);
    this.#clients = Array.isArray(options.clients) ? options.clients.slice() : [];
    this.#currentChannelId = normalizedId(options.currentChannelId);
    this.#windowFocused = options.windowFocused ?? true;
    this.#chatVisible = options.chatVisible ?? true;
    this.#distanceToBottom = Number.isFinite(Number(options.distanceToBottom))
      ? Number(options.distanceToBottom)
      : 0;
    this.#clock = typeof options.now === "function" ? options.now : Date.now;
  }

  get activeKey() {
    return this.#activeKey;
  }

  get activeSession() {
    return this.#activeKey ? this.#sessions.get(this.#activeKey) ?? null : null;
  }

  get sessionCount() {
    return this.#sessions.size;
  }

  subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("listener must be a function");
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  setIdentity({ uid = "", clid = null } = {}) {
    this.#selfUid = normalizedId(uid);
    this.#selfClid = normalizedId(clid);
    this.#emit();
  }

  setClients(clients = []) {
    this.#clients = Array.isArray(clients) ? clients.slice() : [];
    for (const session of this.#sessions.values()) {
      if (session.kind !== CHAT_SESSION_KIND.PRIVATE || !session.peerUid) continue;
      const current = findClient(this.#clients, { uid: session.peerUid });
      if (!current) continue;
      session.peerClid = clientId(current);
      if (!session.title || session.title === session.peerUid) {
        session.title = clientUid(current) || session.title;
      }
    }
    this.#emit();
  }

  setCurrentChannel(channelId) {
    this.#currentChannelId = normalizedId(channelId);
    this.#emit();
  }

  setWindowFocused(focused) {
    this.#windowFocused = Boolean(focused);
    this.#markActiveIfReadable();
    this.#emit();
  }

  setChatVisible(visible) {
    this.#chatVisible = Boolean(visible);
    this.#markActiveIfReadable();
    this.#emit();
  }

  setDistanceToBottom(distance) {
    const value = Number(distance);
    this.#distanceToBottom = Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
    this.#markActiveIfReadable();
    this.#emit();
  }

  getSession(key) {
    const session = this.#sessions.get(String(key));
    return session ? copySession(session) : null;
  }

  listOpenSessions() {
    return [...this.#sessions.values()]
      .filter(session => session.opened)
      .map(copySession);
  }

  listSessions() {
    return [...this.#sessions.values()].map(copySession);
  }

  ensureSession(key, options = {}) {
    const normalizedKey = String(key ?? "");
    let session = this.#sessions.get(normalizedKey);
    if (!session) {
      session = createSession(normalizedKey, {
        ...options,
        at: options.at ?? this.#clock(),
      });
      this.#sessions.set(normalizedKey, session);
      this.#emit();
    } else {
      let changed = false;
      if (options.title && session.title !== options.title) {
        session.title = options.title;
        changed = true;
      }
      if (options.peerUid && session.peerUid !== options.peerUid) {
        session.peerUid = normalizedId(options.peerUid);
        changed = true;
      }
      const nextPeerClid = normalizedId(options.peerClid);
      if (nextPeerClid && session.peerClid !== nextPeerClid) {
        session.peerClid = nextPeerClid;
        changed = true;
      }
      if (changed) this.#emit();
    }
    return copySession(session);
  }

  appendMessage(message, options = {}) {
    const context = {
      selfUid: this.#selfUid,
      selfClid: this.#selfClid,
      clients: this.#clients,
      currentChannelId: this.#currentChannelId,
    };
    const key = options.key
      ? String(options.key)
      : conversationKeyForMessage(message, context);
    const peer = Number(message?.targetMode) === CHAT_TARGET_MODE.PRIVATE
      ? privatePeerForMessage(message, context)
      : null;
    this.ensureSession(key, {
      title: options.title || peer?.nickname,
      peerUid: peer?.uid,
      peerClid: peer?.clid,
      at: options.at,
    });

    const session = this.#sessions.get(key);
    const at = options.at ?? this.#clock();
    const own = isOwnMessage(message, context);
    const suppliedMessageId = normalizedId(message?.messageId ?? message?.eventId ?? message?.id);
    if (suppliedMessageId && session.messages.some(entry => entry.messageId === suppliedMessageId)) {
      return copySession(session);
    }
    session.opened = true;
    session.lastActivityAt = at;
    session.messages.push({
      ...message,
      messageId: suppliedMessageId || `tsweb-chat-message-${++this.#messageSequence}`,
      key,
      own,
      at,
    });

    if (this.#canAutoRead(session)) {
      session.unread = 0;
      session.lastRead = at;
    } else if (!own) {
      session.unread += 1;
    }

    this.#emit();
    return copySession(session);
  }

  appendEvent({ key, text, at, sender = "", eventId = "" } = {}) {
    const normalizedKey = normalizedId(key);
    if (!normalizedKey) throw new Error("A chat event requires a session key");
    this.ensureSession(normalizedKey, { at });
    const session = this.#sessions.get(normalizedKey);
    const eventAt = Number.isFinite(Number(at)) ? Number(at) : this.#clock();
    const suppliedEventId = normalizedId(eventId);
    if (suppliedEventId && session.messages.some(entry => entry.messageId === suppliedEventId)) {
      return copySession(session);
    }
    session.messages.push({
      messageId: suppliedEventId || `tsweb-chat-event-${++this.#messageSequence}`,
      key: normalizedKey,
      own: false,
      at: eventAt,
      invokerName: String(sender ?? ""),
      message: String(text ?? ""),
      eventType: "system",
    });
    session.lastActivityAt = eventAt;
    this.#emit();
    return copySession(session);
  }

  mergeHistorySessions(sessions = []) {
    let mergedSessions = 0;
    for (const incoming of Array.isArray(sessions) ? sessions : []) {
      const key = String(incoming?.key ?? "");
      let kind;
      try {
        kind = sessionKindForKey(key);
      } catch {
        continue;
      }

      const current = this.#sessions.get(key);
      const base = current ?? createSession(key, {
        title: incoming.title,
        peerUid: incoming.peerUid,
        peerClid: incoming.peerClid,
        at: incoming.lastActivityAt,
      });
      const mergedMessages = mergeSessionMessages(incoming.messages, current?.messages);
      const lastActivityAt = Math.max(
        Number(base.lastActivityAt) || 0,
        Number(incoming.lastActivityAt) || 0,
        ...mergedMessages.map(message => Number(message.at) || 0),
      );
      const lastRead = Math.max(
        Number(base.lastRead) || 0,
        Number(incoming.lastRead) || 0,
      );

      const mergedSession = {
        ...base,
        kind,
        title: base.title && base.title !== key ? base.title : String(incoming.title || base.title),
        channelId: normalizedId(base.channelId || incoming.channelId),
        peerUid: normalizedId(base.peerUid || incoming.peerUid),
        peerClid: normalizedId(base.peerClid || incoming.peerClid),
        messages: mergedMessages,
        draft: base.draft || String(incoming.draft ?? ""),
        unread: Math.max(Number(base.unread) || 0, Number(incoming.unread) || 0),
        visible: false,
        opened: current
          ? base.opened || incoming.opened === true
          : incoming.opened !== false,
        lastRead: lastRead || null,
        lastActivityAt: lastActivityAt || null,
      };
      this.#sessions.set(key, mergedSession);
      for (const message of mergedMessages) {
        this.#messageSequence = Math.max(
          this.#messageSequence,
          messageSequenceFromId(message.messageId),
        );
      }
      mergedSessions += 1;
    }

    if (mergedSessions > 0) this.#emit();
    return mergedSessions;
  }

  setDraft(key, draft) {
    const sessionKey = key || this.#activeKey;
    if (!sessionKey) throw new Error("Cannot set a draft without an active chat session");
    this.ensureSession(sessionKey);
    this.#sessions.get(String(sessionKey)).draft = String(draft ?? "");
    this.#emit();
  }

  getDraft(key = this.#activeKey) {
    return key ? this.#sessions.get(String(key))?.draft ?? "" : "";
  }

  switchChat(key) {
    const normalizedKey = String(key ?? "");
    this.ensureSession(normalizedKey);
    const previous = this.activeSession;
    if (previous) previous.visible = false;

    const session = this.#sessions.get(normalizedKey);
    session.opened = true;
    session.visible = true;
    this.#activeKey = normalizedKey;
    this.#rememberActivation(normalizedKey);
    this.markRead(normalizedKey, { emit: false });
    this.#emit();
    return copySession(session);
  }

  markRead(key = this.#activeKey, options = {}) {
    if (!key) return false;
    const session = this.#sessions.get(String(key));
    if (!session) return false;
    session.unread = 0;
    session.lastRead = options.at ?? this.#clock();
    if (options.emit !== false) this.#emit();
    return true;
  }

  closePrivate(key) {
    const session = this.#sessions.get(String(key));
    if (!session || session.kind !== CHAT_SESSION_KIND.PRIVATE) return false;
    session.opened = false;
    session.visible = false;
    if (this.#activeKey === session.key) {
      this.#activeKey = null;
      this.#restorePreviousOpenSession();
    }
    this.#emit();
    return true;
  }

  reopenPrivate(key) {
    const session = this.#sessions.get(String(key));
    if (!session || session.kind !== CHAT_SESSION_KIND.PRIVATE) return false;
    session.opened = true;
    this.#emit();
    return true;
  }

  resolvePrivateClient(keyOrSession) {
    const session = typeof keyOrSession === "string"
      ? this.#sessions.get(keyOrSession)
      : keyOrSession;
    if (!session || session.kind !== CHAT_SESSION_KIND.PRIVATE) {
      throw new Error("The requested chat session is not a private conversation");
    }
    const client = session.peerUid
      ? findClient(this.#clients, { uid: session.peerUid })
      : findClient(this.#clients, { id: session.peerClid });
    if (!client) {
      const identifier = session.peerUid || session.peerClid;
      throw new Error(`Private chat peer is not currently connected: ${identifier}`);
    }
    session.peerUid = session.peerUid || clientUid(client);
    session.peerClid = clientId(client);
    return {
      uid: session.peerUid,
      clid: session.peerClid,
      nickname: normalizedId(client.nickname ?? client.name),
    };
  }

  sendTarget(key = this.#activeKey) {
    if (!key) throw new Error("Cannot resolve a chat target without an active session");
    const session = this.#sessions.get(String(key));
    if (!session) throw new Error(`Unknown chat session: ${String(key)}`);
    if (session.kind === CHAT_SESSION_KIND.SERVER) {
      return {
        sessionKey: session.key,
        targetMode: CHAT_TARGET_MODE.SERVER,
        target: "0",
      };
    }
    if (session.kind === CHAT_SESSION_KIND.CHANNEL) {
      const target = session.channelId || this.#currentChannelId;
      if (!target) throw new Error("The active channel chat has no channel ID");
      return {
        sessionKey: session.key,
        targetMode: CHAT_TARGET_MODE.CHANNEL,
        target,
      };
    }
    const peer = this.resolvePrivateClient(session);
    return {
      sessionKey: session.key,
      targetMode: CHAT_TARGET_MODE.PRIVATE,
      target: peer.clid,
    };
  }

  disconnect() {
    this.#sessions.clear();
    this.#activationHistory.length = 0;
    this.#clients = [];
    this.#currentChannelId = "";
    this.#activeKey = null;
    this.#emit();
  }

  clear() {
    this.disconnect();
  }

  #rememberActivation(key) {
    const last = this.#activationHistory.at(-1);
    if (last !== key) this.#activationHistory.push(key);
  }

  #restorePreviousOpenSession() {
    while (this.#activationHistory.length > 0) {
      const key = this.#activationHistory.pop();
      const session = this.#sessions.get(key);
      if (!session?.opened || session.key === this.#activeKey) continue;
      this.#activeKey = session.key;
      session.visible = true;
      return;
    }
  }

  #canAutoRead(session) {
    return Boolean(
      this.#chatVisible
      && this.#windowFocused
      && isNearChatBottom(this.#distanceToBottom)
      && this.#activeKey === session.key
      && session.visible
    );
  }

  #markActiveIfReadable() {
    const session = this.activeSession;
    if (!session || !this.#canAutoRead(session)) return;
    session.unread = 0;
    session.lastRead = this.#clock();
  }

  #emit() {
    for (const listener of this.#listeners) {
      listener(this);
    }
  }
}
