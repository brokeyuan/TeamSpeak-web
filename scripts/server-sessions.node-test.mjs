import test from "node:test";
import assert from "node:assert/strict";
import { createServerWorkspace } from "../public/js/server-sessions.js";

function workspace(preferences = {}, acceptInvite = () => true) {
  const events = [];
  const pending = new Map();
  const documents = new Map();
  const writes = [];
  function hooks(id) {
    return {
      preferences: () => ({ reactivatePreviousTarget: true, ...preferences }),
      connect(request) {
        events.push([id, "connect"]);
        const api = documents.get(id);
        api.connected(request.bookmarkId, request.identityId);
        api.update({ connected: true });
      },
      joinInvite(invite) {
        if (!acceptInvite(invite)) return false;
        events.push([id, "invite", invite.channelId]);
        return true;
      },
      disconnect: () => documents.get(id).leave(),
      associateBookmark: bookmarkId => events.push([id, "bookmark", bookmarkId]),
      focus: value => events.push([id, "focus", value]),
      capture: value => events.push([id, "capture", value]),
      hotkey: detail => events.push([id, "hotkey", detail.actionId]),
      input: activate => events.push([id, "input", activate]),
      toolbar: (action, value) => events.push([id, action, value]),
      pushToTalk: value => events.push([id, "ptt", value]),
      output: () => events.push([id, "output"]),
      openRecording: () => events.push([id, "recording"]),
      failed: () => events.push([id, "failed"]),
      refresh() {},
    };
  }
  function mount(id, register, fail) {
    pending.set(id, { register, fail });
    return { show() {}, remove() { pending.delete(id); } };
  }
  const root = createServerWorkspace(hooks("primary"), mount, rows => writes.push(rows));
  documents.set("primary", root);
  function open(identityId, options = {}) {
    root.open({ address: "localhost", key: "localhost:9987", identityId,
      bookmarkId: identityId, explicitIdentity: true, foreground: true, ...options });
  }
  async function ready(id, overrides = {}) {
    const api = pending.get(id).register({ ...hooks(id), ...overrides });
    documents.set(id, api);
    await Promise.resolve();
    return api;
  }
  open("A");
  return { root, events, pending, writes, open, ready };
}

test("same endpoint can have distinct identities, switching reuses the socket and keeps capture", async () => {
  const { root, open, ready, events, writes } = workspace();
  open("B");
  const second = await ready("1");
  assert.equal(second.active, true);
  second.routeHotkey({ actionId: "ptt" });
  assert.deepEqual(events.at(-1), ["primary", "hotkey", "ptt"]);
  open("A");
  assert.equal(root.active, true);
  assert.equal(events.filter(([, event]) => event === "connect").length, 2);
  assert.deepEqual(writes.at(-1).map(item => [item.bookmarkId, item.active]), [["A", true], ["B", false]]);
  assert.deepEqual(events.filter(([, event]) => event === "capture"), [["primary", "capture", true]]);
});

test("header bookmark changes update only the originating session and its restore record", async () => {
  const { root, open, ready, events, writes } = workspace();
  open("B");
  const second = await ready("1");
  root.setBookmark("saved");
  assert.equal(root.bookmarkId, "saved");
  assert.equal(second.bookmarkId, "B");
  root.setBookmark("");
  root.setBookmark("");
  assert.deepEqual(writes.at(-1).map(row => row.bookmarkId), ["", "B"]);
  root.leave();
  root.setBookmark("stale");
  assert.deepEqual(events.filter(([, type]) => type === "bookmark"), [
    ["primary", "bookmark", "saved"], ["primary", "bookmark", ""],
  ]);
});

test("a paused recording opens its own server and ignores stale buttons after stop or close", async () => {
  const { root, open, ready, events } = workspace();
  open("B");
  const second = await ready("1");
  root.update({ connected: true, recording: true, recordingPaused: true });
  second.openRecording("primary");
  assert.equal(root.active, true);
  assert.deepEqual(events.at(-1), ["primary", "recording"]);
  root.update({ connected: true, recording: false });
  second.activate("1");
  second.openRecording("primary");
  assert.equal(second.active, true);
  root.leave();
  second.openRecording("primary");
  assert.equal(events.filter(([, event]) => event === "recording").length, 1);
});

test("channel links reach only their target session once, including a pending document", async () => {
  const { root, open, ready, events, writes } = workspace();
  open("B", { invite: { channelId: "21", password: "temporary" } });
  open("B", { invite: { channelId: "22", password: "temporary" } });
  root.channelsReady();
  const second = await ready("1");
  second.channelsReady();
  second.channelsReady();
  open("A", { invite: { channelId: "31" } });
  assert.deepEqual(events.filter(([, type]) => type === "invite"), [
    ["1", "invite", "22"], ["primary", "invite", "31"],
  ]);
  assert.equal(events.filter(([, type]) => type === "connect").length, 2);
  assert.equal(JSON.stringify(writes).includes("temporary"), false);
});

test("a busy connection delivers only the latest pending invitation once it is ready", () => {
  let busy = true;
  const { root, events, open } = workspace({}, () => !busy);
  open("A", { invite: { channelId: "1" } });
  open("A", { invite: { channelId: "2" } });
  root.channelsReady();
  assert.equal(events.some(([, type]) => type === "invite"), false);
  busy = false;
  root.channelsReady();
  root.channelsReady();
  assert.deepEqual(events.filter(([, type]) => type === "invite"), [["primary", "invite", "2"]]);
});

test("out of order loads and closing a pending server respect the last selection", async () => {
  const { root, open, ready, pending } = workspace();
  open("B");
  open("C");
  const third = await ready("2");
  await ready("1");
  assert.equal(third.active, true);
  open("D");
  assert.deepEqual(third.update({ connected: true }).filter(row => row.selected).map(row => row.id), ["3"]);
  root.close("3");
  assert.deepEqual(third.update({ connected: true }).filter(row => row.selected).map(row => row.id), ["2"]);
  assert.equal(pending.has("3"), false);
  assert.equal(third.active, true);
  open("E");
  root.activate("primary");
  await ready("4");
  assert.equal(root.active, true);
});

test("manual capture transfer stops the old route first and skips departed previous owners", async () => {
  const { root, open, ready, events } = workspace();
  open("B");
  await ready("1");
  open("C");
  const third = await ready("2");
  third.input("1");
  third.input();
  third.output("primary");
  assert.deepEqual(events.at(-1), ["primary", "output"]);
  root.close("1");
  root.close("2");
  assert.equal(root.active, true);
  assert.deepEqual(events.filter(([, event]) => event === "capture"), [
    ["primary", "capture", true], ["primary", "capture", false],
    ["1", "capture", true], ["1", "capture", false],
    ["2", "capture", true], ["2", "capture", false], ["primary", "capture", true],
  ]);
});

test("auto activation and previous target restoration are independent settings", async () => {
  const preferences = { automaticMicEnable: true, reactivatePreviousTarget: false };
  const { root, open, ready, events } = workspace(preferences);
  open("B");
  await ready("1");
  preferences.automaticMicEnable = false;
  root.close("1");
  root.routeHotkey({ actionId: "ptt" });
  assert.deepEqual(events.filter(([, event]) => event === "capture").slice(-2), [
    ["1", "capture", true], ["1", "capture", false],
  ]);
  assert.equal(events.some(([, event]) => event === "hotkey"), false);
});

test("audio modifiers follow the capture target while presence follows the selected server", async () => {
  const { open, ready, events } = workspace();
  open("B");
  const second = await ready("1");
  events.length = 0;
  second.toolbar("output", true, {});
  second.toolbar("output", false, { shiftKey: true });
  second.toolbar("away", true, { altKey: true });
  second.pushToTalk(true);
  assert.deepEqual(events, [
    ["primary", "output", true], ["1", "output", true],
    ["1", "output", false], ["1", "away", true], ["primary", "ptt", true],
  ]);
});

test("bookmarks prefer the actual default identity and update the reconnect request on reuse", async () => {
  const { root, open, ready, events, writes } = workspace();
  open("B");
  const second = await ready("1");
  root.activate("primary");
  open("B", { explicitIdentity: false, bookmarkId: "replacement" });
  assert.equal(second.active, true);
  assert.ok(events.some(([id, type, name]) => id === "1" && type === "bookmark" && name === "replacement"));
  assert.deepEqual(writes.at(-1).map(item => item.bookmarkId), ["A", "replacement"]);
  open("C", { explicitIdentity: false });
  await ready("2");
  assert.equal(root.connectedCount, 3);
});

test("a history request with a different known identity never activates an unrelated connection", async () => {
  const { root, open, ready } = workspace();
  open("B", { explicitIdentity: false, bookmarkId: undefined });
  const second = await ready("1");
  assert.equal(second.active, true);
  assert.equal(root.connectedCount, 2);
});

test("global defaults survive local overrides and pending documents do not enable the output menu", async () => {
  const { root, open, ready, events } = workspace();
  open("B");
  assert.equal(root.multiple, false);
  const second = await ready("1");
  assert.equal(root.multiple, true);
  second.toolbar("output", true);
  second.toolbar("output", false, { altKey: true });
  assert.deepEqual(events.at(-1), ["primary", "output", false]);
  assert.equal(second.defaultOutputMuted, true);
  second.toolbar("away", true, {}, "Lunch");
  second.toolbar("away", false, { altKey: true });
  assert.equal(second.defaultAway, true);
  assert.equal(second.defaultAwayMessage, "Lunch");
  second.toolbar("microphone", false, { shiftKey: true });
  second.routeHotkey({ actionId: "ptt" });
  assert.deepEqual(events.at(-1), ["primary", "hotkey", "ptt"]);
  second.toolbar("microphone", false, { altKey: true });
  second.routeHotkey({ actionId: "ptt" });
  assert.deepEqual(events.at(-1), ["1", "hotkey", "ptt"]);
});

test("a failed document and closing the primary leave surviving sessions functional", async () => {
  const { root, open, ready, pending, writes } = workspace();
  open("B");
  const second = await ready("1");
  open("C");
  pending.get("2").fail();
  second.close("primary");
  assert.equal(second.active, true);
  assert.deepEqual(writes.at(-1).map(item => item.bookmarkId), ["B"]);
  open("D");
  assert.equal(root.active, true);
  root.close("primary");
  second.close("1");
  assert.deepEqual(writes.at(-1), []);
  assert.equal(root.active, true);
});

test("disconnect releases the server immediately but retains the document while its WAV files close", async () => {
  const { root, open, ready, pending } = workspace();
  let finish;
  const saved = new Promise(resolve => { finish = resolve; });
  open("B");
  await ready("1", { pendingRecordingSave: () => saved });
  root.close("1");
  assert.equal(root.active, true);
  assert.equal(root.connectedCount, 1);
  assert.equal(pending.has("1"), true);
  open("B");
  const replacement = await ready("2");
  finish();
  await saved;
  assert.equal(pending.has("1"), false);
  assert.equal(pending.has("2"), true);
  assert.equal(replacement.active, true);
});
