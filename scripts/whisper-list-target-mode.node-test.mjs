import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  normalizeGroupCatalog,
  resolveWhisperListSelectionId,
  WHISPER_GROUP_RANGE_VALUES,
  whisperGroupTargetFailure,
  WhisperListStore,
} from "../public/js/whisper-lists.js";

const source = await readFile(new URL("../public/js/whisper-lists.js", import.meta.url), "utf8");

function memoryStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

test("switching to list targets keeps the saved group target", () => {
  const store = new WhisperListStore({ storage: memoryStorage() });
  const list = store.create("Production", {
    group: {
      kind: "group",
      groupType: "serverGroup",
      range: "allChannels",
      groupId: "7",
      name: "Admins",
      serverUid: "server-a",
    },
  });

  store.addSelection(list.id, {
    clients: [{ uid: "client-uid", name: "Alice", serverUid: "server-a" }],
  });

  const updated = store.getList(list.id);
  assert.equal(updated.targetMode, "list");
  assert.deepEqual(
    updated.targets.map(target => target.kind).sort(),
    ["client", "group"],
  );
  assert.equal(
    updated.targets.find(target => target.kind === "group").groupId,
    "7",
  );
});

test("switching back to group mode restores the saved group", () => {
  const storage = memoryStorage();
  const store = new WhisperListStore({ storage });
  const list = store.create("Production", {
    group: {
      kind: "group",
      groupType: "channelGroup",
      range: "channelFamily",
      groupId: "9",
      name: "Voice",
      serverUid: "server-a",
    },
  });

  store.addSelection(list.id, {
    channels: [{
      channelId: "12",
      name: "Lobby",
      path: "Lobby",
      serverUid: "server-a",
    }],
  });
  store.setTargetMode(list.id, "group");

  const reloaded = new WhisperListStore({ storage }).getList(list.id);
  assert.equal(reloaded.targetMode, "group");
  assert.deepEqual(
    reloaded.targets.find(target => target.kind === "group"),
    {
      id: reloaded.targets.find(target => target.kind === "group").id,
      kind: "group",
      groupType: "channelGroup",
      range: "channelFamily",
      groupId: "9",
      name: "Voice",
      serverUid: "server-a",
      serverName: "",
    },
  );
  assert.equal(
    reloaded.targets.find(target => target.kind === "channel").channelId,
    "12",
  );
});

test("list mode and hidden group target survive a storage reload", () => {
  const storage = memoryStorage();
  const store = new WhisperListStore({ storage });
  const list = store.create("Mixed", {
    group: {
      kind: "group",
      groupType: "allClients",
      range: "currentChannel",
      groupId: "0",
      name: "All clients",
      serverUid: "server-a",
    },
  });
  store.addSelection(list.id, {
    clients: [{ uid: "client-uid", name: "Alice", serverUid: "server-a" }],
  });

  const reloaded = new WhisperListStore({ storage }).getList(list.id);
  assert.equal(reloaded.targetMode, "list");
  assert.ok(reloaded.targets.some(target => target.kind === "group"));
  assert.ok(reloaded.targets.some(target => target.kind === "client"));
});

test("group menus exclude native template and query group types", () => {
  const catalog = normalizeGroupCatalog({
    server: [
      { id: "1", name: "Template", type: 0 },
      { id: "2", name: "Members", type: 1 },
      { id: "3", name: "Query", type: 2 },
      { id: "4", name: "Operators", type: 3 },
      { id: "2", name: "Duplicate", type: 1 },
    ],
    channel: [
      { id: "5", name: "Template channel", type: 0 },
      { id: "6", name: "Voice", type: 1 },
      { id: "7", name: "Query channel", type: 2 },
    ],
  });

  assert.deepEqual(
    catalog.server.map(group => [group.id, group.type]),
    [["2", 1], ["4", 3]],
  );
  assert.deepEqual(
    catalog.channel.map(group => [group.id, group.type]),
    [["6", 1]],
  );
});

test("new whisper lists get the next native duplicate name suffix", () => {
  const store = new WhisperListStore({ storage: memoryStorage() });
  const first = store.create("New Whisperlist");
  const second = store.create("New Whisperlist");
  const third = store.create("New Whisperlist");
  const fourth = store.create("新建密语列表");
  const fifth = store.create("新建密语列表");

  assert.equal(first.name, "New Whisperlist");
  assert.equal(second.name, "New Whisperlist (1)");
  assert.equal(third.name, "New Whisperlist (2)");
  assert.equal(fourth.name, "新建密语列表");
  assert.equal(fifth.name, "新建密语列表 (1)");
});

test("a list with no saved group switches to the native Server Group default", () => {
  const start = source.indexOf("  #setEmbeddedListType(list, mode) {");
  const end = source.indexOf("  #openGroupChoice(", start);
  assert.ok(start >= 0 && end > start);
  const method = source.slice(start, end);

  assert.match(method, /\.\.\.DEFAULT_GROUP/);
  assert.match(method, /name: this\.#text\("None"\)/);
  assert.doesNotMatch(method, /groupType: "allClients"/);
});

test("group target ranges follow the native settings gold fixture", () => {
  // Native anchor: main.pretty.js whisperListGroupTargetDetails insertion order.
  assert.deepEqual(WHISPER_GROUP_RANGE_VALUES, [
    "allChannels",
    "currentChannel",
    "subChannels",
    "parentChannel",
    "allParentChannels",
    "channelFamily",
    "parentChannelFamily",
  ]);
});

test("removing the selected list selects the first name-sorted replacement", () => {
  const lists = [
    { id: "zulu", name: "Zulu" },
    { id: "alpha", name: "Alpha" },
    { id: "mike", name: "Mike" },
  ];

  assert.equal(
    resolveWhisperListSelectionId(lists, "still-present", { selectFirst: true }),
    "alpha",
  );
  assert.equal(
    resolveWhisperListSelectionId(lists, "mike", { selectFirst: true }),
    "mike",
  );
  assert.equal(
    resolveWhisperListSelectionId([], "removed", { selectFirst: true }),
    null,
  );
});

test("group whisper preflight distinguishes server and group failures", () => {
  const serverGroup = {
    kind: "group",
    groupType: "serverGroup",
    groupId: "0",
    serverUid: "",
  };
  assert.equal(whisperGroupTargetFailure(serverGroup, ""), "serverUnavailable");
  assert.equal(
    whisperGroupTargetFailure({ ...serverGroup, serverUid: "server-b" }, "server-a"),
    "serverMismatch",
  );
  assert.equal(
    whisperGroupTargetFailure({ ...serverGroup, serverUid: "server-a" }, "server-a"),
    "groupMissing",
  );
  assert.equal(
    whisperGroupTargetFailure({
      ...serverGroup,
      serverUid: "server-a",
      groupId: "9",
    }, "server-a"),
    "",
  );
  assert.equal(whisperGroupTargetFailure({
    kind: "group",
    groupType: "allClients",
    groupId: "",
    serverUid: "",
  }, ""), "");
});
