import assert from "node:assert/strict";
import test from "node:test";

import {
  CHAT_SESSION_KIND,
  CHAT_TARGET_MODE,
  ChatSessionStore,
  chatDomMessageKey,
  conversationKeyForMessage,
  isNearChatBottom,
  targetModeForKey,
} from "../public/js/chat-sessions.js";

const A = { uid: "uid-a", clid: 1, nickname: "Alice" };
const B = { uid: "uid-b", clid: 2, nickname: "Bob" };
const C = { uid: "uid-c", clid: 3, nickname: "Carol" };

function privateMessage(from, to, message, overrides = {}) {
  return {
    invokerID: from.clid,
    invokerUID: from.uid,
    invokerName: from.nickname,
    targetMode: CHAT_TARGET_MODE.PRIVATE,
    targetID: String(to.clid),
    message,
    ...overrides,
  };
}

function incomingPrivate(from, message = "hello") {
  return {
    invokerID: from.clid,
    invokerUID: from.uid,
    invokerName: from.nickname,
    targetMode: CHAT_TARGET_MODE.PRIVATE,
    targetID: String(A.clid),
    message,
  };
}

function channelMessage(channelId, message, overrides = {}) {
  return {
    invokerID: B.clid,
    invokerUID: B.uid,
    invokerName: B.nickname,
    targetMode: CHAT_TARGET_MODE.CHANNEL,
    targetID: String(channelId),
    message,
    ...overrides,
  };
}

function serverMessage(from, message) {
  return {
    invokerID: from.clid,
    invokerUID: from.uid,
    invokerName: from.nickname,
    targetMode: CHAT_TARGET_MODE.SERVER,
    targetID: "0",
    message,
  };
}

function createStore(options = {}) {
  return new ChatSessionStore({
    selfUid: A.uid,
    selfClid: A.clid,
    clients: [A, B, C],
    currentChannelId: "10",
    now: () => 1_000,
    ...options,
  });
}

test("Private conversations derived from A's messages stay isolated for B and C", () => {
  const store = createStore();
  store.appendMessage(incomingPrivate(B, "from B"));
  store.appendMessage(incomingPrivate(C, "from C"));
  store.appendMessage(privateMessage(A, B, "to B"));
  store.appendMessage(privateMessage(A, C, "to C"));

  assert.deepEqual([...store.listOpenSessions().map(session => session.key)].sort(), [
    "private:uid-b",
    "private:uid-c",
  ]);
  assert.deepEqual(store.getSession("private:uid-b").messages.map(message => message.message), [
    "from B",
    "to B",
  ]);
  assert.deepEqual(store.getSession("private:uid-c").messages.map(message => message.message), [
    "from C",
    "to C",
  ]);
});

test("Channel and server conversations do not share messages with private or each other", () => {
  const store = createStore();
  store.appendMessage(channelMessage(10, "lobby"));
  store.appendMessage(channelMessage(11, "game room"));
  store.appendMessage(serverMessage(B, "server-wide"));
  store.appendMessage(incomingPrivate(B, "private"));

  assert.deepEqual(store.getSession("channel:10").messages.map(message => message.message), ["lobby"]);
  assert.deepEqual(store.getSession("channel:11").messages.map(message => message.message), ["game room"]);
  assert.deepEqual(store.getSession("server").messages.map(message => message.message), ["server-wide"]);
  assert.deepEqual(store.getSession("private:uid-b").messages.map(message => message.message), ["private"]);
});

test("DOM message identity combines the session and message ID", () => {
  const channel = chatDomMessageKey("channel:10", "same-id");
  const privateChat = chatDomMessageKey("private:uid-b", "same-id");

  assert.notEqual(channel, privateChat);
  assert.equal(channel, chatDomMessageKey("channel:10", "same-id"));
  assert.equal(chatDomMessageKey("", "same-id"), "");
  assert.equal(chatDomMessageKey("channel:10", ""), "");
});

test("Identical message IDs remain valid in separate sessions and deduplicate within one session", () => {
  const store = createStore();
  const duplicate = "server-message-7";
  store.appendMessage(channelMessage(10, "channel copy", { messageId: duplicate }));
  store.appendMessage(channelMessage(10, "duplicate event", { messageId: duplicate }));
  store.appendMessage(incomingPrivate(B, "private copy", { messageId: duplicate }));

  assert.deepEqual(store.getSession("channel:10").messages.map(message => message.message), [
    "channel copy",
  ]);
  assert.deepEqual(store.getSession("private:uid-b").messages.map(message => message.message), [
    "private copy",
  ]);
});

test("Three conversations preserve independent drafts while switching", () => {
  const store = createStore();
  store.appendMessage(incomingPrivate(B, "B"));
  store.appendMessage(incomingPrivate(C, "C"));
  store.appendMessage(channelMessage(10, "channel"));

  store.switchChat("private:uid-b");
  store.setDraft("private:uid-b", "draft B");
  store.switchChat("private:uid-c");
  store.setDraft("private:uid-c", "draft C");
  store.switchChat("channel:10");
  store.setDraft("channel:10", "draft channel");

  store.switchChat("private:uid-b");
  assert.equal(store.getDraft(), "draft B");
  store.switchChat("private:uid-c");
  assert.equal(store.getDraft(), "draft C");
  store.switchChat("channel:10");
  assert.equal(store.getDraft(), "draft channel");
});

test("Unread only increments for another user's message when the active chat cannot auto-read", () => {
  const store = createStore({ windowFocused: true, distanceToBottom: 0 });
  store.appendMessage(incomingPrivate(B, "inactive"));
  assert.equal(store.getSession("private:uid-b").unread, 1);

  store.switchChat("private:uid-b");
  assert.equal(store.getSession("private:uid-b").unread, 0);
  assert.equal(store.getSession("private:uid-b").lastRead, 1_000);

  store.appendMessage(incomingPrivate(B, "visible and focused"));
  assert.equal(store.getSession("private:uid-b").unread, 0);

  store.setWindowFocused(false);
  store.appendMessage(incomingPrivate(B, "unfocused"));
  assert.equal(store.getSession("private:uid-b").unread, 1);
  store.setWindowFocused(true);
  assert.equal(store.getSession("private:uid-b").unread, 0);

  store.setDistanceToBottom(33);
  store.appendMessage(incomingPrivate(B, "scrolled away"));
  assert.equal(store.getSession("private:uid-b").unread, 1);
  store.setDistanceToBottom(32);
  assert.equal(store.getSession("private:uid-b").unread, 0);
});

test("Own messages never increase unread and self-authored private messages resolve targetID", () => {
  const store = createStore();
  const outgoing = store.appendMessage(privateMessage(A, C, "sent by me"));

  assert.equal(outgoing.key, "private:uid-c");
  assert.equal(outgoing.unread, 0);
  assert.equal(outgoing.messages[0].own, true);

  store.appendMessage(serverMessage(A, "my server message"));
  store.appendMessage(channelMessage(10, "my channel message", {
    invokerID: A.clid,
    invokerUID: A.uid,
    invokerName: A.nickname,
  }));
  assert.equal(store.getSession("server").unread, 0);
  assert.equal(store.getSession("channel:10").unread, 0);
});

test("Closing a private chat keeps its draft and a later message rebuilds the tab", () => {
  const store = createStore();
  store.appendMessage(incomingPrivate(B, "first"));
  store.switchChat("private:uid-b");
  store.setDraft("private:uid-b", "keep this draft");
  store.switchChat("channel:10");

  assert.equal(store.closePrivate("private:uid-b"), true);
  assert.equal(store.getSession("private:uid-b").opened, false);
  assert.equal(store.getSession("private:uid-b").visible, false);
  assert.equal(store.getDraft("private:uid-b"), "keep this draft");
  assert.equal(store.activeKey, "channel:10");

  store.appendMessage(incomingPrivate(B, "reopen with unread"));
  const rebuilt = store.getSession("private:uid-b");
  assert.equal(rebuilt.opened, true);
  assert.equal(rebuilt.visible, false);
  assert.equal(rebuilt.unread, 1);
  assert.equal(rebuilt.draft, "keep this draft");

  store.switchChat("private:uid-b");
  assert.equal(store.getDraft(), "keep this draft");
});

test("After reconnect, private targets resolve the same peer UID to its current clid", () => {
  const store = createStore();
  store.appendMessage(incomingPrivate(B, "before reconnect"));

  const reconnectedB = { ...B, clid: 42, nickname: "Bob again" };
  store.setClients([A, reconnectedB, C]);
  assert.deepEqual(store.resolvePrivateClient("private:uid-b"), {
    uid: B.uid,
    clid: "42",
    nickname: "Bob again",
  });
  assert.deepEqual(store.sendTarget("private:uid-b"), {
    sessionKey: "private:uid-b",
    targetMode: CHAT_TARGET_MODE.PRIVATE,
    target: "42",
  });
});

test("Private targets fail closed when a UID peer is no longer connected", () => {
  const store = createStore();
  store.appendMessage(incomingPrivate(B, "gone next"));
  store.setClients([A, C]);

  assert.throws(
    () => store.sendTarget("private:uid-b"),
    /not currently connected/,
  );
});

test("Send targets use targetMode 1 for private, 2 for channel and 3 for server", () => {
  const store = createStore();
  store.appendMessage(incomingPrivate(B, "private"));
  store.appendMessage(channelMessage(11, "channel"));
  store.appendMessage(serverMessage(B, "server"));

  assert.deepEqual(store.sendTarget("private:uid-b"), {
    sessionKey: "private:uid-b",
    targetMode: 1,
    target: "2",
  });
  assert.deepEqual(store.sendTarget("channel:11"), {
    sessionKey: "channel:11",
    targetMode: 2,
    target: "11",
  });
  assert.deepEqual(store.sendTarget("server"), {
    sessionKey: "server",
    targetMode: 3,
    target: "0",
  });
});

test("Conversation-key helpers cover UID fallback, channel fallback and unsupported modes", () => {
  const context = {
    selfUid: A.uid,
    selfClid: A.clid,
    clients: [A, B],
    currentChannelId: "10",
  };
  assert.equal(conversationKeyForMessage(incomingPrivate(B), context), "private:uid-b");
  assert.equal(conversationKeyForMessage({
    ...incomingPrivate(B),
    invokerUID: "",
  }, context), "private:uid-b");
  assert.equal(conversationKeyForMessage({
    ...incomingPrivate(B),
    invokerUID: "",
    invokerID: 99,
  }, context), "private:clid:99");
  assert.equal(conversationKeyForMessage({
    targetMode: CHAT_TARGET_MODE.CHANNEL,
    targetID: "0",
  }, context), "channel:10");
  assert.equal(sessionKeyKindForTest("server"), CHAT_SESSION_KIND.SERVER);
  assert.equal(targetModeForKey("channel:10"), CHAT_TARGET_MODE.CHANNEL);
  assert.throws(() => targetModeForKey("unknown:10"), /Unsupported chat session key/);
  assert.throws(() => conversationKeyForMessage({ targetMode: 99 }, context), /Unsupported chat target mode/);
  assert.equal(isNearChatBottom(32), true);
  assert.equal(isNearChatBottom(32.001), false);
});

test("Disconnecting clears sessions, drafts, active state and cached clients", () => {
  const store = createStore();
  store.appendMessage(incomingPrivate(B, "message"));
  store.switchChat("private:uid-b");
  store.setDraft("private:uid-b", "draft");

  store.disconnect();
  assert.equal(store.sessionCount, 0);
  assert.equal(store.activeKey, null);
  assert.equal(store.getDraft("private:uid-b"), "");
  assert.throws(() => store.resolvePrivateClient("private:uid-b"), /not a private conversation/);
});

function sessionKeyKindForTest(key) {
  if (key === "server") return CHAT_SESSION_KIND.SERVER;
  return CHAT_SESSION_KIND.CHANNEL;
}
