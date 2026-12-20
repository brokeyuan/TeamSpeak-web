import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  CHAT_HISTORY_MAX_BYTES,
  CHAT_HISTORY_MAX_MESSAGES,
  CHAT_HISTORY_MAX_SESSIONS,
  buildChatHistorySnapshot,
  chatHistoryScope,
  chatHistoryStorageKey,
  planChatHistoryMigration,
  readChatHistory,
  removeChatHistory,
  removeMigratedChatHistory,
  writeChatHistory,
} from "../public/js/chat-history.js";
import {
  CHAT_SESSION_KIND,
  ChatSessionStore,
} from "../public/js/chat-sessions.js";
import {
  createChatHistoryServerIdentityState,
} from "../public/js/chat-history-scope-state.js";

const A = { uid: "uid-a", clid: 1, nickname: "Alice" };
const B = { uid: "uid-b", clid: 2, nickname: "Bob" };

class MemoryStorage {
  #items = new Map();

  getItem(key) {
    return this.#items.has(key) ? this.#items.get(key) : null;
  }

  setItem(key, value) {
    this.#items.set(key, String(value));
  }

  removeItem(key) {
    this.#items.delete(key);
  }
}

function historyMessage(key, index, overrides = {}) {
  return {
    messageId: `tsweb-chat-message-${index}`,
    key,
    own: false,
    at: index,
    invokerID: "2",
    invokerUID: B.uid,
    invokerName: B.nickname,
    message: `message ${index}`,
    ...overrides,
  };
}

function historySession(key, overrides = {}) {
  const kind = key === CHAT_SESSION_KIND.SERVER
    ? CHAT_SESSION_KIND.SERVER
    : key.startsWith(`${CHAT_SESSION_KIND.CHANNEL}:`)
      ? CHAT_SESSION_KIND.CHANNEL
      : CHAT_SESSION_KIND.PRIVATE;
  const messages = overrides.messages ?? [historyMessage(key, 1)];
  return {
    key,
    kind,
    title: key,
    channelId: kind === CHAT_SESSION_KIND.CHANNEL ? key.split(":")[1] : "",
    peerUid: kind === CHAT_SESSION_KIND.PRIVATE ? key.split(":")[1] : "",
    peerClid: "",
    messages,
    draft: "",
    unread: 0,
    opened: true,
    lastRead: null,
    lastActivityAt: messages.at(-1)?.at ?? 1,
    ...overrides,
  };
}

function createStore(options = {}) {
  return new ChatSessionStore({
    selfUid: A.uid,
    selfClid: A.clid,
    clients: [A, B],
    currentChannelId: "10",
    now: () => 1_000,
    ...options,
  });
}

function snapshotByteLength(snapshot) {
  return new TextEncoder().encode(JSON.stringify(snapshot)).byteLength;
}

test("History storage keys isolate different servers and local identities", () => {
  const storage = new MemoryStorage();
  const first = chatHistoryScope({ serverUid: "server-a", selfUid: "identity-a" });
  const second = chatHistoryScope({ serverUid: "server-b", selfUid: "identity-b" });

  assert.ok(first);
  assert.ok(second);
  assert.notEqual(chatHistoryStorageKey(first), chatHistoryStorageKey(second));
  assert.equal(writeChatHistory(storage, first, [
    historySession("channel:10", {
      messages: [historyMessage("channel:10", 1, { message: "first server" })],
    }),
  ]), true);
  assert.equal(writeChatHistory(storage, second, [
    historySession("channel:20", {
      messages: [historyMessage("channel:20", 2, { message: "second server" })],
    }),
  ]), true);

  assert.deepEqual(
    readChatHistory(storage, first).flatMap(session => session.messages.map(message => message.message)),
    ["first server"],
  );
  assert.deepEqual(
    readChatHistory(storage, second).flatMap(session => session.messages.map(message => message.message)),
    ["second server"],
  );
  assert.deepEqual(readChatHistory(storage, chatHistoryScope({
    serverUid: "server-a",
    selfUid: "identity-b",
  })), []);
});

test("Connection identity resets on manual connect and survives automatic reconnect", () => {
  const identityState = createChatHistoryServerIdentityState();

  assert.equal(identityState.beginConnection(), false);
  assert.equal(identityState.endpointHistoryTrusted("endpoint"), true);

  identityState.confirmServerUid("server-uid");
  assert.equal(identityState.hasConfirmedServerUid, true);
  assert.equal(identityState.endpointHistoryTrusted("endpoint"), false);

  assert.equal(identityState.beginConnection({ preserve: true }), true);
  assert.equal(identityState.endpointHistoryTrusted("endpoint"), false);

  assert.equal(identityState.beginConnection(), false);
  assert.equal(identityState.endpointHistoryTrusted("endpoint"), true);
});

test("Manual server switches restore only the selected endpoint history", () => {
  const storage = new MemoryStorage();
  const identityState = createChatHistoryServerIdentityState();
  const endpointA = chatHistoryScope({ serverUid: "endpoint-a", selfUid: A.uid });
  const endpointB = chatHistoryScope({ serverUid: "endpoint-b", selfUid: A.uid });

  identityState.beginConnection();
  assert.equal(identityState.endpointHistoryTrusted("endpoint"), true);
  assert.equal(writeChatHistory(storage, endpointA, [
    historySession("channel:10", {
      messages: [historyMessage("channel:10", 1, { message: "endpoint A" })],
    }),
  ]), true);

  identityState.beginConnection();
  assert.equal(identityState.endpointHistoryTrusted("endpoint"), true);
  assert.deepEqual(readChatHistory(storage, endpointB), []);
  assert.equal(writeChatHistory(storage, endpointB, [
    historySession("channel:20", {
      messages: [historyMessage("channel:20", 2, { message: "endpoint B" })],
    }),
  ]), true);

  assert.deepEqual(
    readChatHistory(storage, endpointA).flatMap(session => (
      session.messages.map(message => message.message)
    )),
    ["endpoint A"],
  );
  assert.deepEqual(
    readChatHistory(storage, endpointB).flatMap(session => (
      session.messages.map(message => message.message)
    )),
    ["endpoint B"],
  );
});

test("Migrating an endpoint history key preserves the UID key and removes only the legacy key", () => {
  const storage = new MemoryStorage();
  const endpoint = chatHistoryScope({ serverUid: "endpoint-hash", selfUid: A.uid });
  const server = chatHistoryScope({ serverUid: "server-uid", selfUid: A.uid });
  const session = historySession("channel:10", {
    messages: [historyMessage("channel:10", 1, { message: "migrated" })],
  });

  assert.equal(writeChatHistory(storage, endpoint, [session]), true);
  assert.equal(writeChatHistory(storage, server, [session]), true);
  assert.equal(removeChatHistory(storage, endpoint), true);

  assert.deepEqual(readChatHistory(storage, endpoint), []);
  assert.deepEqual(
    readChatHistory(storage, server).flatMap(item => item.messages.map(message => message.message)),
    ["migrated"],
  );
});

test("Legacy migration never treats the active scope as a removable source", () => {
  const storage = new MemoryStorage();
  const active = chatHistoryScope({ serverUid: "endpoint-current", selfUid: A.uid });
  const legacy = chatHistoryScope({ serverUid: "endpoint-legacy", selfUid: A.uid });
  const activeSession = historySession("channel:10", {
    messages: [historyMessage("channel:10", 1, { message: "active copy" })],
  });
  const legacySession = historySession("channel:10", {
    messages: [historyMessage("channel:10", 2, { message: "legacy copy" })],
  });
  assert.equal(writeChatHistory(storage, active, [activeSession]), true);
  assert.equal(writeChatHistory(storage, legacy, [legacySession]), true);

  const migration = planChatHistoryMigration(
    storage,
    active,
    [legacy.serverUid, active.serverUid, legacy.serverUid],
  );
  assert.deepEqual(migration.migratedServerScopes, ["endpoint-legacy"]);
  assert.deepEqual(
    migration.sessions.flatMap(session => session.messages.map(message => message.message)),
    ["legacy copy"],
  );

  assert.deepEqual(
    removeMigratedChatHistory(storage, active, [
      legacy.serverUid,
      active.serverUid,
    ]),
    { removed: ["endpoint-legacy"], remaining: [] },
  );
  assert.equal(readChatHistory(storage, active).length, 1);
  assert.equal(readChatHistory(storage, legacy).length, 0);
});

test("Failed legacy cleanup retains only the scopes that still need removal", () => {
  const active = chatHistoryScope({ serverUid: "server-uid", selfUid: A.uid });
  const removable = chatHistoryScope({ serverUid: "legacy-a", selfUid: A.uid });
  const retained = chatHistoryScope({ serverUid: "legacy-b", selfUid: A.uid });
  const storage = new MemoryStorage();
  const removeItem = storage.removeItem.bind(storage);
  storage.removeItem = (key) => {
    if (key === chatHistoryStorageKey(retained)) throw new Error("storage busy");
    return removeItem(key);
  };
  assert.equal(writeChatHistory(storage, removable, [historySession("channel:10")]), true);
  assert.equal(writeChatHistory(storage, retained, [historySession("channel:10")]), true);

  assert.deepEqual(
    removeMigratedChatHistory(storage, active, [
      removable.serverUid,
      retained.serverUid,
    ]),
    { removed: ["legacy-a"], remaining: ["legacy-b"] },
  );
  assert.equal(readChatHistory(storage, removable).length, 0);
  assert.equal(readChatHistory(storage, retained).length, 1);
});

test("Connected applies the new identity scope before showing the main workspace", async () => {
  const main = await readFile(new URL("../public/js/main.js", import.meta.url), "utf8");
  const connected = main.slice(
    main.indexOf('case "connected":'),
    main.indexOf('case "connectFailed":'),
  );
  assert.ok(connected.length > 0);
  assert.match(
    connected,
    /state\.uid = msg\.uid;\s*syncChatSessionContext\(\);\s*syncChatHistoryScope\(\);[\s\S]*?showMain\(\);/,
  );
  assert.match(
    main.slice(main.indexOf("function connect("), main.indexOf("function handleJson(")),
    /preserveChatHistoryServerIdentity = false[\s\S]*?chatHistoryServerIdentityState\.beginConnection\(\{\s*preserve: preserveChatHistoryServerIdentity,\s*\}\)/,
  );
  assert.match(
    main.slice(main.indexOf("function connect("), main.indexOf("function handleJson(")),
    /const connectingToDifferentServer[\s\S]*?prepareChatHistoryForDifferentServer\(\);/,
  );
  assert.match(
    main.slice(main.indexOf("function attemptReconnect()"), main.indexOf("function startReconnect(")),
    /preserveChatHistoryServerIdentity: true/,
  );
  assert.match(
    main.slice(main.indexOf("function reconnectAfterIdentityLevel()"), main.indexOf("function showIdentityLevelPrompt(")),
    /retryPendingConnection\(\{ preserveChatHistoryServerIdentity: true \}\)/,
  );
  assert.match(
    connected,
    /chatHistoryLegacyScopes = \[[\s\S]*?msg\.whisperScopeLegacy,[\s\S]*?chatHistoryServerIdentityState\.hasConfirmedServerUid \? "" : msg\.whisperScope,/,
  );

  const scopeHelpers = main.slice(
    main.indexOf("function currentChatHistoryScope()"),
    main.indexOf("function flushChatHistory()"),
  );
  assert.match(
    scopeHelpers,
    /serverUid: chatHistoryConnectionServerUid \|\| whisperScope/,
  );
  assert.doesNotMatch(scopeHelpers, /state\.serverInfo\?\.uid/);

  const serverInfo = main.slice(
    main.indexOf('case "serverInfo":'),
    main.indexOf('case "serverEdited":'),
  );
  assert.match(
    serverInfo,
    /chatHistoryConnectionServerUid = msg\.info\?\.uid \|\| "";\s*chatHistoryServerIdentityState\.confirmServerUid\(chatHistoryConnectionServerUid\);\s*if \(msg\.info\?\.uid\) whisperServerUid = msg\.info\.uid;\s*syncChatHistoryScope\(\);/,
  );
  assert.match(
    main.slice(main.indexOf("function mergeLegacyChatHistoryScopes()"), main.indexOf("function syncChatHistoryScope()")),
    /if \(!flushChatHistory\(\)\) \{\s*chatHistoryLegacyScopes = migration\.migratedServerScopes;\s*return true;\s*\}[\s\S]*?removeMigratedChatHistory\(/,
  );
  assert.match(
    main.slice(main.indexOf("function applyVoiceChannel("), main.indexOf("function updateJoinButton(")),
    /const channelKey = chatKeyForChannel\(cid\);\s*chatSessions\.ensureSession\(channelKey[\s\S]*?chatSessions\.switchChat\(channelKey\);\s*materializeChatSession\(channelKey\);\s*renderActiveChatSession\(\);/,
  );
});

test("Corrupt JSON and incompatible schemas fail closed", () => {
  const storage = new MemoryStorage();
  const scope = chatHistoryScope({ serverUid: "server", selfUid: A.uid });
  const key = chatHistoryStorageKey(scope);

  storage.setItem(key, "{not-json");
  assert.deepEqual(readChatHistory(storage, scope), []);

  storage.setItem(key, JSON.stringify({ schemaVersion: 999, sessions: [] }));
  assert.deepEqual(readChatHistory(storage, scope), []);

  storage.setItem(key, JSON.stringify({ schemaVersion: 1, sessions: {} }));
  assert.deepEqual(readChatHistory(storage, scope), []);

  storage.setItem(key, JSON.stringify({
    schemaVersion: 1,
    sessions: [
      null,
      { key: "unsupported:1", messages: [] },
      historySession("channel:10"),
    ],
  }));
  assert.deepEqual(readChatHistory(storage, scope).map(session => session.key), ["channel:10"]);
});

test("Storage read and write exceptions are contained", () => {
  const scope = chatHistoryScope({ serverUid: "server", selfUid: A.uid });
  const unreadableStorage = {
    getItem() {
      throw new Error("read denied");
    },
    setItem() {
      throw new Error("write denied");
    },
  };
  const unwritableStorage = {
    getItem() {
      return null;
    },
    setItem() {
      throw new Error("quota exceeded");
    },
  };

  assert.deepEqual(readChatHistory(unreadableStorage, scope), []);
  assert.equal(writeChatHistory(unwritableStorage, scope, [
    historySession("channel:10"),
  ]), false);
});

test("Snapshots retain only the newest 2,000 messages across sessions", () => {
  const key = "channel:10";
  const messages = Array.from(
    { length: CHAT_HISTORY_MAX_MESSAGES + 5 },
    (_, index) => historyMessage(key, index + 1),
  );
  const snapshot = buildChatHistorySnapshot([
    historySession(key, {
      messages,
      lastActivityAt: messages.at(-1).at,
    }),
  ]);
  const retained = snapshot.sessions.flatMap(session => session.messages);

  assert.equal(retained.length, CHAT_HISTORY_MAX_MESSAGES);
  assert.equal(retained[0].messageId, "tsweb-chat-message-6");
  assert.equal(
    retained.at(-1).messageId,
    `tsweb-chat-message-${CHAT_HISTORY_MAX_MESSAGES + 5}`,
  );
});

test("Snapshots retain only the newest 50 sessions", () => {
  const sessions = Array.from(
    { length: CHAT_HISTORY_MAX_SESSIONS + 5 },
    (_, index) => historySession(`channel:${index + 1}`, {
      messages: [historyMessage(`channel:${index + 1}`, index + 1)],
      lastActivityAt: index + 1,
    }),
  );
  const snapshot = buildChatHistorySnapshot(sessions);

  assert.equal(snapshot.sessions.length, CHAT_HISTORY_MAX_SESSIONS);
  assert.equal(snapshot.sessions[0].key, "channel:55");
  assert.equal(snapshot.sessions.at(-1).key, "channel:6");
});

test("Snapshots trim the oldest messages until serialized history is under 2 MB", () => {
  const key = "channel:10";
  const longText = "x".repeat(5_000);
  const messages = Array.from(
    { length: 700 },
    (_, index) => historyMessage(key, index + 1, {
      at: index + 1,
      message: `${index + 1}:${longText}`,
    }),
  );
  const snapshot = buildChatHistorySnapshot([
    historySession(key, {
      messages,
      lastActivityAt: messages.at(-1).at,
    }),
  ]);
  const retained = snapshot.sessions.flatMap(session => session.messages);

  assert.ok(snapshotByteLength(snapshot) <= CHAT_HISTORY_MAX_BYTES);
  assert.ok(retained.length > 0);
  assert.ok(retained.length < messages.length);
  assert.equal(retained.at(-1).messageId, "tsweb-chat-message-700");
});

test("Snapshots truncate a single oversized draft to the configured byte limit", () => {
  const key = "channel:10";
  const draft = "d".repeat(20_000);
  const snapshot = buildChatHistorySnapshot([
    historySession(key, {
      messages: [],
      draft,
    }),
  ], {
    maxBytes: 2_048,
  });

  assert.ok(snapshotByteLength(snapshot) <= 2_048);
  assert.equal(snapshot.sessions.length, 1);
  assert.equal(snapshot.sessions[0].messages.length, 0);
  assert.ok(snapshot.sessions[0].draft.length > 0);
  assert.ok(snapshot.sessions[0].draft.length < draft.length);
  assert.ok(draft.startsWith(snapshot.sessions[0].draft));
});

test("Draft byte trimming preserves CJK and emoji code points", () => {
  const drafts = [
    "汉".repeat(200),
    "😀".repeat(100),
    "a汉😀".repeat(80),
  ];

  for (const draft of drafts) {
    const maxBytes = snapshotByteLength(buildChatHistorySnapshot([], {
      maxBytes: CHAT_HISTORY_MAX_BYTES,
      now: 1,
    })) + 240;
    const snapshot = buildChatHistorySnapshot([
      historySession("channel:10", {
        messages: [],
        draft,
      }),
    ], {
      maxBytes,
      now: 1,
    });
    const retainedDraft = snapshot.sessions[0].draft;

    assert.ok(snapshotByteLength(snapshot) <= maxBytes);
    assert.ok(draft.startsWith(retainedDraft));
    assert.ok(retainedDraft.length < draft.length);
    assert.equal(retainedDraft.isWellFormed(), true);
  }
});

test("Snapshots reject a byte limit below the empty snapshot overhead", () => {
  const emptySnapshot = buildChatHistorySnapshot([], {
    maxBytes: CHAT_HISTORY_MAX_BYTES,
    now: 1,
  });
  const minimumBytes = snapshotByteLength(emptySnapshot);

  assert.throws(
    () => buildChatHistorySnapshot([], {
      maxBytes: minimumBytes - 1,
      now: 1,
    }),
    RangeError,
  );
  assert.equal(snapshotByteLength(buildChatHistorySnapshot([], {
    maxBytes: minimumBytes,
    now: 1,
  })), minimumBytes);
});

test("Saved history restores messages, unread state and drafts", () => {
  const storage = new MemoryStorage();
  const scope = chatHistoryScope({ serverUid: "server", selfUid: A.uid });
  const key = "private:uid-b";
  const messages = [
    historyMessage(key, 4, { message: "first" }),
    historyMessage(key, 6, { message: "second" }),
  ];

  assert.equal(writeChatHistory(storage, scope, [
    historySession(key, {
      messages,
      draft: "restored draft",
      unread: 3,
      lastRead: 4,
      lastActivityAt: 6,
    }),
  ]), true);

  const restored = createStore();
  assert.equal(restored.mergeHistorySessions(readChatHistory(storage, scope)), 1);
  const session = restored.getSession(key);
  assert.deepEqual(session.messages.map(message => message.message), ["first", "second"]);
  assert.equal(session.unread, 3);
  assert.equal(session.draft, "restored draft");
  assert.equal(session.opened, true);
});

test("Replayed history deduplicates message IDs and advances the generated sequence", () => {
  const store = createStore();
  const key = "channel:10";
  store.appendEvent({
    key,
    text: "current copy wins",
    at: 7,
    eventId: "tsweb-chat-message-7",
  });
  store.mergeHistorySessions([
    historySession(key, {
      messages: [
        historyMessage(key, 5),
        historyMessage(key, 7, { message: "stale history copy" }),
      ],
      lastActivityAt: 7,
    }),
  ]);

  assert.equal(store.getSession(key).messages.length, 2);
  assert.deepEqual(store.getSession(key).messages.map(message => message.messageId), [
    "tsweb-chat-message-5",
    "tsweb-chat-message-7",
  ]);
  assert.equal(store.getSession(key).messages[1].message, "current copy wins");

  store.appendEvent({ key, text: "next generated event", at: 8 });
  assert.equal(
    store.getSession(key).messages.at(-1).messageId,
    "tsweb-chat-event-8",
  );
});

test("Closed private history remains closed after merging into a fresh store", () => {
  const store = createStore();
  const key = "private:uid-b";
  store.mergeHistorySessions([
    historySession(key, {
      messages: [historyMessage(key, 1)],
      opened: false,
      unread: 2,
      draft: "closed draft",
      lastActivityAt: 1,
    }),
  ]);

  const session = store.getSession(key);
  assert.equal(session.opened, false);
  assert.equal(session.visible, false);
  assert.equal(session.unread, 2);
  assert.equal(session.draft, "closed draft");
});
