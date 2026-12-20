import assert from "node:assert/strict";
import test from "node:test";

import {
  readWhisperDropTargets,
  WHISPER_DROP_CHANNEL_IDS,
  WHISPER_DROP_CLIENT_IDS,
} from "../public/js/whisper-drop-targets.js";

function dataTransfer({ channelIds = "", clientIds = "" } = {}) {
  return {
    getData(type) {
      if (type === WHISPER_DROP_CHANNEL_IDS) return channelIds;
      if (type === WHISPER_DROP_CLIENT_IDS) return clientIds;
      return "";
    },
  };
}

function idFactory() {
  let next = 0;
  return () => `target-${++next}`;
}

test("whisper drops process channels first, then clients, with native target shapes", () => {
  const channels = new Map([
    ["8", { id: "8", name: "Alpha", displayName: "Alpha display", path: "Lobby/Alpha" }],
    ["9", { id: "9", name: "Beta", path: "Lobby/Beta" }],
  ]);
  const clients = new Map([
    [12, { id: 12, uid: "client-twelve", nickname: "Twelve" }],
    [13, { id: 13, uid: "client-thirteen", nickname: "Thirteen" }],
  ]);

  const result = readWhisperDropTargets(
    dataTransfer({
      channelIds: "8,9,8,NaN,404",
      clientIds: "12,13,13,NaN,404",
    }),
    {
      resolveChannel: id => channels.get(id),
      resolveClient: id => clients.get(id),
      serverUid: "server-uid",
      idFactory: idFactory(),
    },
  );

  assert.deepEqual(result, {
    targets: [
      {
        id: "target-1",
        kind: "channel",
        channelId: "8",
        name: "Alpha display",
        path: "Lobby/Alpha",
        serverUid: "server-uid",
      },
      {
        id: "target-2",
        kind: "channel",
        channelId: "9",
        name: "Beta",
        path: "Lobby/Beta",
        serverUid: "server-uid",
      },
      {
        id: "target-3",
        kind: "client",
        uid: "client-twelve",
        name: "Twelve",
        serverUid: "server-uid",
      },
      {
        id: "target-4",
        kind: "client",
        uid: "client-thirteen",
        name: "Thirteen",
        serverUid: "server-uid",
      },
    ],
    channelPathErrors: [],
  });
});

test("channel paths and client UIDs are deduplicated against the list", () => {
  const channels = new Map([
    ["8", { id: "8", name: "Old Alpha", path: "Lobby/Alpha" }],
    ["9", { id: "9", name: "New Alpha", path: "Lobby/Alpha" }],
    ["10", { id: "10", name: "Beta", path: "Lobby/Beta" }],
  ]);
  const clients = new Map([
    [12, { id: 12, uid: "shared-uid", nickname: "Old name" }],
    [13, { id: 13, uid: "shared-uid", nickname: "New name" }],
  ]);

  const result = readWhisperDropTargets(
    dataTransfer({ channelIds: "8,9,10", clientIds: "12,13" }),
    {
      resolveChannel: id => channels.get(id),
      resolveClient: id => clients.get(id),
      existingTargets: [
        { kind: "channel", path: "Lobby/Alpha" },
        { kind: "client", uid: "shared-uid" },
      ],
      idFactory: idFactory(),
    },
  );

  assert.deepEqual(result.targets, [
    {
      id: "target-1",
      kind: "channel",
      channelId: "10",
      name: "Beta",
      path: "Lobby/Beta",
      serverUid: "",
    },
  ]);
});

test("a channel path containing a slash is reported without dropping valid siblings", () => {
  const channels = new Map([
    ["8", { id: "8", displayName: "项目/处理室", path: "Projects/项目/处理室" }],
    ["9", { id: "9", name: "Lobby", path: "Lobby" }],
    ["10", { id: "10", name: "Missing path" }],
  ]);
  const clients = new Map([
    [20, { id: 20, uid: "client-twenty", nickname: "Twenty" }],
  ]);

  const result = readWhisperDropTargets(
    dataTransfer({ channelIds: "8,9,10", clientIds: "20" }),
    {
      resolveChannel: id => channels.get(id),
      resolveClient: id => clients.get(id),
      idFactory: idFactory(),
    },
  );

  assert.deepEqual(result.channelPathErrors, [
    {
      channelId: "8",
      displayName: "项目/处理室",
    },
  ]);
  assert.deepEqual(result.targets.map(target => [target.kind, target.name]), [
    ["channel", "Lobby"],
    ["channel", "Missing path"],
    ["client", "Twenty"],
  ]);
});

test("direct channelIds/clientIds properties and parseInt client IDs are supported", () => {
  const result = readWhisperDropTargets(
    { channelIds: "7", clientIds: "12-extra,12,NaN" },
    {
      resolveChannel: id => (id === "7" ? { id: 7, name: "Root", path: "" } : null),
      resolveClient: id => (id === 12 ? { id, uid: "client-twelve" } : null),
      idFactory: idFactory(),
    },
  );

  assert.deepEqual(result.targets, [
    {
      id: "target-1",
      kind: "channel",
      channelId: "7",
      name: "Root",
      path: "",
      serverUid: "",
    },
    {
      id: "target-2",
      kind: "client",
      uid: "client-twelve",
      name: "client-twelve",
      serverUid: "",
    },
  ]);
});
