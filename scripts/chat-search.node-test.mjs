import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  CHAT_SEARCH_DEBOUNCE_MS,
  CHAT_SEARCH_NEAR_BOTTOM_PX,
  CHAT_SEARCH_PAGE_SIZE,
  chatSearchState,
  createChatSearchDebouncer,
  isNearChatSearchBottom,
  parseChatSearchQuery,
  scoreChatSearchResult,
  searchChatSessions,
  wrappedChatSearchIndex,
} from "../public/js/chat-search-model.js";
import { ChatSessionStore, CHAT_TARGET_MODE } from "../public/js/chat-sessions.js";

const SESSIONS = [
  {
    key: "channel:10",
    kind: "channel",
    title: "Lobby",
    messages: [
      { messageId: "one", invokerName: "Alice", message: "Cookie recipe", at: 1_000 },
      { messageId: "two", invokerName: "Bob", message: "No snack here", at: 2_000 },
    ],
  },
  {
    key: "private:uid-carol",
    kind: "private",
    title: "Carol",
    messages: [
      { messageId: "three", invokerName: "Carol", message: "COOKIE from Alice", at: 3_000 },
    ],
  },
];

test("Chat search matches message text case-insensitively across sessions", () => {
  const results = searchChatSessions(SESSIONS, "cookie");
  assert.deepEqual(results.map(result => result.messageId), ["three", "one"]);
  assert.deepEqual(results.map(result => result.sessionKey), ["private:uid-carol", "channel:10"]);
});

test("Sender filters can be combined with message terms", () => {
  const parsed = parseChatSearchQuery('sender:"Carol" cookie');
  assert.deepEqual(parsed.senders, ["carol"]);
  assert.deepEqual(parsed.terms, ["cookie"]);

  const results = searchChatSessions(SESSIONS, 'sender:carol "from alice"');
  assert.deepEqual(results.map(result => result.messageId), ["three"]);
  assert.deepEqual(searchChatSessions(SESSIONS, "sender:bob cookie"), []);
});

test("Empty queries return no results and do not invent messages", () => {
  assert.deepEqual(searchChatSessions(SESSIONS, ""), []);
  assert.deepEqual(searchChatSessions(SESSIONS, "   "), []);
  assert.deepEqual(searchChatSessions(SESSIONS, "sender:"), []);
});

test("Result ordering is score-first with newest timestamps as the tie breaker", () => {
  const first = searchChatSessions(SESSIONS, "o");
  const second = searchChatSessions(SESSIONS, "o");
  assert.deepEqual(first, second);
  assert.deepEqual(first.map(result => result.id), [
    "private:uid-carol:three",
    "channel:10:two",
    "channel:10:one",
  ]);
  assert.ok(first.every((result, index) => index === 0 || first[index - 1].score >= result.score));
  assert.ok(first[0].at >= first[1].at);
  assert.ok(first[1].at >= first[2].at);
});

test("Search scores exact and anchored matches above embedded substrings", () => {
  const sessions = [
    {
      key: "channel:10",
      kind: "channel",
      title: "Lobby",
      messages: [
        { messageId: "substring", invokerName: "A", message: "my needle", at: 3_000 },
        { messageId: "prefix", invokerName: "B", message: "needle at start", at: 2_000 },
        { messageId: "exact", invokerName: "C", message: "needle", at: 1_000 },
      ],
    },
  ];
  const results = searchChatSessions(sessions, "needle");

  assert.deepEqual(results.map(result => result.messageId), ["exact", "prefix", "substring"]);
  assert.ok(results[0].score > results[1].score);
  assert.ok(results[1].score > results[2].score);
  const parsed = parseChatSearchQuery("needle");
  assert.equal(scoreChatSearchResult(results[0], parsed), results[0].score);
});

test("Search states preserve original in-progress, term and empty-result branches", () => {
  assert.equal(chatSearchState({ query: "", loading: false, resultCount: 0 }), "term_required");
  assert.equal(chatSearchState({ query: "cookie", loading: true, resultCount: 0 }), "in_progress");
  assert.equal(chatSearchState({ query: "cookie", loading: false, resultCount: 0 }), "no_results");
  assert.equal(chatSearchState({ query: "cookie", loading: false, resultCount: 2 }), "results");
});

test("Overlay navigation wraps in both directions", () => {
  assert.equal(wrappedChatSearchIndex(0, 3, -1), 2);
  assert.equal(wrappedChatSearchIndex(2, 3, 1), 0);
  assert.equal(wrappedChatSearchIndex(1, 3, 1), 2);
  assert.equal(wrappedChatSearchIndex(99, 0, 1), 0);
});

test("Near-bottom pagination threshold matches the original 200 pixels", () => {
  assert.equal(CHAT_SEARCH_NEAR_BOTTOM_PX, 200);
  assert.equal(CHAT_SEARCH_PAGE_SIZE, 10);
  assert.equal(isNearChatSearchBottom({ scrollTop: 600, clientHeight: 200, totalHeight: 1000 }), true);
  assert.equal(isNearChatSearchBottom({ scrollTop: 599, clientHeight: 200, totalHeight: 1000 }), false);
});

test("Search debounce uses exactly 300 ms and flushes only the latest query", () => {
  assert.equal(CHAT_SEARCH_DEBOUNCE_MS, 300);
  const timers = [];
  const cleared = [];
  const received = [];
  const debouncer = createChatSearchDebouncer(value => received.push(value), {
    setTimeout(callback, delay) {
      timers.push({ callback, delay });
      return timers.length;
    },
    clearTimeout(timer) {
      cleared.push(timer);
    },
  });

  debouncer.schedule("c");
  debouncer.schedule("cookie");
  assert.equal(timers[0].delay, 300);
  assert.deepEqual(cleared, [1]);
  timers[1].callback();
  assert.deepEqual(received, ["cookie"]);
  assert.equal(debouncer.pending, false);
});

test("Overlay Escape is handled at the root and F3 follows the native shortcut", async () => {
  const workspace = await readFile(
    new URL("../public/js/chat-search-workspace.js", import.meta.url),
    "utf8",
  );
  assert.match(
    workspace,
    /overlay\.addEventListener\("keydown",[\s\S]*?event\.key !== "Escape"[\s\S]*?closeOverlay\(\)/,
  );
  assert.match(workspace, /event\.key === "F3"/);
  assert.match(workspace, /event\.ctrlKey \|\| event\.metaKey/);
  assert.match(workspace, /workspaceInput\.focus\(\{ preventScroll: true \}\)/);
  assert.match(workspace, /chat-search-overlay-open/);
  assert.match(workspace, /isNearChatSearchBottom\(\{/);
  assert.match(workspace, /workspaceVisibleCount \+ CHAT_SEARCH_PAGE_SIZE/);
});

test("ChatSessionStore assigns unique IDs and exposes closed private chats to local search", () => {
  const store = new ChatSessionStore({
    selfUid: "self",
    selfClid: 1,
    clients: [
      { uid: "self", clid: 1, nickname: "Self" },
      { uid: "uid-bob", clid: 2, nickname: "Bob" },
    ],
    currentChannelId: "10",
    now: () => 5_000,
  });
  const message = {
    invokerID: 2,
    invokerUID: "uid-bob",
    invokerName: "Bob",
    targetMode: CHAT_TARGET_MODE.PRIVATE,
    targetID: "1",
    message: "searchable after close",
  };
  const session = store.appendMessage(message, { title: "Bob" });
  const messageId = session.messages[0].messageId;
  assert.match(messageId, /^tsweb-chat-message-\d+$/);
  assert.equal(store.switchChat("private:uid-bob").messages[0].messageId, messageId);
  store.switchChat("channel:10");
  store.closePrivate("private:uid-bob");
  assert.deepEqual(store.listOpenSessions().map(item => item.key), ["channel:10"]);
  assert.deepEqual(store.listSessions().map(item => item.key).sort(), ["channel:10", "private:uid-bob"]);
  assert.deepEqual(searchChatSessions(store.listSessions(), "after close").map(result => result.messageId), [messageId]);
});

test("System chat events are indexed and can be located in their session", () => {
  const store = new ChatSessionStore({
    currentChannelId: "10",
    now: () => 7_000,
  });
  const session = store.appendEvent({
    key: "channel:10",
    text: "Bob joined the channel",
    at: 7_000,
  });
  const eventId = session.messages[0].messageId;
  assert.match(eventId, /^tsweb-chat-event-\d+$/);
  assert.equal(session.messages[0].eventType, "system");
  assert.deepEqual(
    searchChatSessions(store.listSessions(), "joined channel").map(result => result.messageId),
    [eventId],
  );
});
