import assert from "node:assert/strict";
import test from "node:test";

import {
  pruneWhisperDirectTargets,
  resolveWhisperChannelPath,
  resolveWhisperPreviewTargets,
  resolveWhisperWireTargets,
} from "../public/js/whisper-preview.js";

const channels = [
  { id: "1", name: "Root", parentID: "0" },
  { id: "2", name: "Lobby", parentID: "1" },
  { id: "3", name: "Games", parentID: "2" },
  { id: "4", name: "Other", parentID: "1" },
  { id: "5", name: "Team", parentID: "4" },
];

const clients = [
  {
    id: "c1",
    type: 0,
    uid: "shared-uid",
    nickname: "Alice",
    cid: "2",
    serverGroups: ["7"],
    channelGroupId: "9",
    isChannelCommander: true,
  },
  {
    id: "c2",
    type: 0,
    uid: "shared-uid",
    nickname: "Alice",
    cid: "3",
    serverGroups: ["7"],
    channelGroupId: "9",
  },
  {
    id: "c3",
    type: 1,
    uid: "query",
    nickname: "ServerQuery",
    cid: "4",
  },
  {
    id: "c4",
    type: 0,
    uid: "bob-uid",
    nickname: "Bob",
    cid: "4",
    serverGroups: ["8"],
    channelGroupId: "10",
  },
  {
    id: "c5",
    type: 0,
    uid: "fallback-uid",
    nickname: "Fallback",
    cid: "5",
  },
];

function resolve(list, overrides = {}) {
  return resolveWhisperPreviewTargets({
    list,
    serverUid: "server-a",
    currentChannelId: "2",
    channels,
    clients,
    selfClientId: "c1",
    ...overrides,
  });
}

function listTargets(targets, targetMode = "list") {
  return { id: "list-a", targetMode, targets };
}

function groupTarget(groupType, range, extra = {}) {
  return {
    id: "group-target",
    kind: "group",
    groupType,
    range,
    serverUid: "server-a",
    ...extra,
  };
}

test("resolves a channel root-to-leaf path and guards cycles", () => {
  assert.equal(resolveWhisperChannelPath(channels, "3"), "Root/Lobby/Games");
  assert.equal(
    resolveWhisperChannelPath([
      { id: "1", name: "Root", parentID: "0" },
      { id: "2", name: "No/Slash", parentID: "1" },
    ], "2"),
    "",
  );
  assert.equal(
    resolveWhisperChannelPath([
      { id: "a", name: "A", parentID: "b" },
      { id: "b", name: "B", parentID: "a" },
    ], "a"),
    "",
  );
});

test("client targets match shared UIDs, sort deterministically, and exclude self", () => {
  const result = resolve(listTargets([{
    kind: "client",
    uid: "shared-uid",
    name: "Alice",
    serverUid: "server-a",
  }]));

  assert.deepEqual(result.clientIds, ["c2"]);
  assert.deepEqual(result.channelIds, []);
});

test("client targets require a UID and use the name only to order matching clients", () => {
  assert.deepEqual(resolve(listTargets([{
    kind: "client",
    uid: "missing-uid",
    name: "Fallback",
    serverUid: "server-a",
  }])).clientIds, []);

  assert.deepEqual(resolve(listTargets([{
    kind: "client",
    uid: "bob-uid",
    name: "Not Bob",
    serverUid: "server-a",
  }])).clientIds, ["c4"]);
});

test("channel targets require the full path and include their occupants", () => {
  const result = resolve(listTargets([{
    kind: "channel",
    channelId: "3",
    name: "Games",
    path: "Root/Lobby/Games",
    serverUid: "server-a",
  }]));

  assert.deepEqual(result.channelIds, ["3"]);
  assert.deepEqual(result.clientIds, ["c2"]);
});

test("wrong channel paths and server UIDs do not match", () => {
  assert.deepEqual(resolve(listTargets([{
    kind: "channel",
    channelId: "3",
    path: "Root/Other/Games",
    serverUid: "server-a",
  }])), { clientIds: [], channelIds: [] });

  assert.deepEqual(resolve(listTargets([{
    kind: "channel",
    channelId: "3",
    path: "Root/Lobby/Games",
    serverUid: "server-b",
  }])), { clientIds: [], channelIds: [] });

  assert.deepEqual(resolve(listTargets([{
    kind: "channel",
    channelId: "3",
    path: "Root/Lobby/Games",
    serverUid: "",
  }])), { clientIds: [], channelIds: [] });
});

test("channel targets without a native path do not match", () => {
  assert.deepEqual(resolve(listTargets([{
    kind: "channel",
    channelId: "4",
    name: "Other",
    serverUid: "server-a",
  }])), {
    clientIds: [],
    channelIds: [],
  });
});

test("channel targets remain visible when the only occupant is self", () => {
  const result = resolve(listTargets([{
    kind: "channel",
    channelId: "2",
    path: "Root/Lobby",
    serverUid: "server-a",
  }]));

  assert.deepEqual(result.channelIds, ["2"]);
  assert.deepEqual(result.clientIds, []);
});

test("server and channel group targets honor groups and their server UUID", () => {
  assert.deepEqual(resolve(listTargets([
    groupTarget("serverGroup", "allChannels", { groupId: "7" }),
  ], "group")), {
    clientIds: ["c2"],
    channelIds: ["2", "3"],
  });

  assert.deepEqual(resolve(listTargets([
    groupTarget("channelGroup", "currentChannel", { groupId: "9" }),
  ], "group")), {
    clientIds: [],
    channelIds: ["2"],
  });

  assert.deepEqual(resolve(listTargets([
    groupTarget("serverGroup", "allChannels", {
      groupId: "7",
      serverUid: "server-b",
    }),
  ], "group")), {
    clientIds: [],
    channelIds: [],
  });
});

test("client and commander groups expose only scoped channels with matches", () => {
  assert.deepEqual(resolve(listTargets([
    groupTarget("channelCommander", "parentChannel", { serverUid: "" }),
  ], "group")), {
    clientIds: [],
    channelIds: [],
  });

  assert.deepEqual(resolve(listTargets([
    groupTarget("allClients", "channelFamily", { serverUid: "" }),
  ], "group")), {
    clientIds: ["c2"],
    channelIds: ["2", "3"],
  });

  assert.deepEqual(resolve(listTargets([
    groupTarget("channelCommander", "allChannels", { serverUid: "" }),
  ], "group"), {
    clients: clients.map(client => ({
      ...client,
      properties: {
        channelGroupId: client.channelGroupId,
        isChannelCommander: client.id === "c4" ? 1 : client.isChannelCommander,
      },
    })),
  }), {
    clientIds: ["c4"],
    channelIds: ["2", "4"],
  });
});

test("group IDs keep the original strict value types", () => {
  assert.deepEqual(resolve(listTargets([
    groupTarget("serverGroup", "allChannels", {
      groupId: 7,
      serverUid: "server-a",
    }),
  ], "group")), {
    clientIds: [],
    channelIds: [],
  });

  assert.deepEqual(resolve(listTargets([
    groupTarget("channelGroup", "currentChannel", {
      groupId: 9,
      serverUid: "server-a",
    }),
  ], "group")), {
    clientIds: [],
    channelIds: [],
  });
});

test("parent ranges traverse a multi-level channel chain", () => {
  const nestedChannels = [
    { id: "r", name: "Root", parentID: "0" },
    { id: "a", name: "A", parentID: "r" },
    { id: "b", name: "B", parentID: "a" },
    { id: "c", name: "C", parentID: "b" },
    { id: "d", name: "D", parentID: "c" },
    { id: "e", name: "E", parentID: "b" },
    { id: "g", name: "G", parentID: "r" },
  ];
  const nestedClients = [
    { id: "self", type: 0, uid: "self", nickname: "Self", cid: "c" },
    { id: "alpha", type: 0, uid: "alpha", nickname: "Alpha", cid: "c" },
    { id: "beta", type: 0, uid: "beta", nickname: "Beta", cid: "d" },
    { id: "gamma", type: 0, uid: "gamma", nickname: "Gamma", cid: "e" },
    { id: "delta", type: 0, uid: "delta", nickname: "Delta", cid: "b" },
    { id: "epsilon", type: 0, uid: "epsilon", nickname: "Epsilon", cid: "a" },
    { id: "eta", type: 0, uid: "eta", nickname: "Eta", cid: "g" },
    { id: "zeta", type: 0, uid: "zeta", nickname: "Zeta", cid: "r" },
  ];
  const expected = new Map([
    ["currentChannel", { channels: ["c"], clients: ["alpha"] }],
    ["subChannels", { channels: ["d"], clients: ["beta"] }],
    ["parentChannel", { channels: ["b"], clients: ["delta"] }],
    ["allParentChannels", {
      channels: ["b", "a", "r"],
      clients: ["delta", "epsilon", "zeta"],
    }],
    ["channelFamily", {
      channels: ["c", "d"],
      clients: ["alpha", "beta"],
    }],
    ["parentChannelFamily", {
      channels: ["r", "a", "b", "c", "d", "e", "g"],
      clients: ["zeta", "epsilon", "delta", "alpha", "beta", "gamma", "eta"],
    }],
  ]);

  for (const [range, rangeExpected] of expected) {
    const result = resolve(listTargets([
      groupTarget("allClients", range),
    ], "group"), {
      currentChannelId: "c",
      channels: nestedChannels,
      clients: nestedClients,
      selfClientId: "self",
    });
    assert.deepEqual(result.channelIds, rangeExpected.channels, `${range} channels`);
    assert.deepEqual(result.clientIds, rangeExpected.clients, `${range} clients`);
    assert.ok(!result.clientIds.includes("self"), `${range} excludes self from highlights`);
  }
});

test("a channel path selects the first same-name sibling in tree order", () => {
  const duplicateChannels = [
    { id: "root", name: "Root", parentID: "0" },
    { id: "first", name: "Duplicate", parentID: "root" },
    { id: "second", name: "Duplicate", parentID: "root" },
  ];
  const duplicateClients = [
    { id: "first-client", uid: "first", nickname: "First", cid: "first" },
    { id: "second-client", uid: "second", nickname: "Second", cid: "second" },
  ];

  assert.deepEqual(resolve(listTargets([{
    kind: "channel",
    path: "Root/Duplicate",
    serverUid: "server-a",
  }]), {
    channels: duplicateChannels,
    clients: duplicateClients,
    currentChannelId: "root",
    selfClientId: "",
  }), {
    clientIds: ["first-client"],
    channelIds: ["first"],
  });
});

test("all channels follow recursive tree order", () => {
  assert.deepEqual(resolve(listTargets([
    groupTarget("allClients", "allChannels"),
  ], "group"), {
    channels: [
      { id: "root", name: "Root", parentID: "0" },
      { id: "left", name: "Left", parentID: "root" },
      { id: "leaf", name: "Leaf", parentID: "left" },
      { id: "right", name: "Right", parentID: "root" },
    ],
    clients: [
      { id: "leaf-client", type: 0, uid: "leaf", nickname: "Leaf Client", cid: "leaf" },
      { id: "right-client", type: 0, uid: "right", nickname: "Right Client", cid: "right" },
    ],
    currentChannelId: "leaf",
    selfClientId: "",
  }).channelIds, ["leaf", "right"]);
});

test("all group channel ranges follow the original scope semantics", () => {
  const expected = new Map([
    ["allChannels", ["2", "3", "4", "5"]],
    ["currentChannel", ["2"]],
    ["parentChannel", []],
    ["allParentChannels", []],
    ["channelFamily", ["2", "3"]],
    ["parentChannelFamily", ["2", "3", "4", "5"]],
    ["subChannels", ["3"]],
  ]);

  for (const [range, channelIds] of expected) {
    const result = resolve(listTargets([
      groupTarget("allClients", range, { serverUid: "" }),
    ], "group"));
    assert.deepEqual(result.channelIds, channelIds, range);
  }
});

test("multiple targets are deduplicated without client query rows", () => {
  const result = resolve(listTargets([
    { kind: "client", uid: "shared-uid", serverUid: "server-a" },
    {
      kind: "channel",
      channelId: "3",
      path: "Root/Lobby/Games",
      serverUid: "server-a",
    },
    {
      kind: "channel",
      channelId: "3",
      path: "Root/Lobby/Games",
      serverUid: "server-a",
    },
  ]));

  assert.deepEqual(result.clientIds, ["c2"]);
  assert.deepEqual(result.channelIds, ["3"]);
});

test("missing list, server, or server data produces no targets", () => {
  assert.deepEqual(resolve(null), { clientIds: [], channelIds: [] });
  assert.deepEqual(resolve(listTargets([]), { serverUid: "" }), {
    clientIds: [],
    channelIds: [],
  });
  assert.deepEqual(resolve(listTargets([
    { kind: "client", uid: "shared-uid", serverUid: "server-a" },
  ]), {
    channels: [],
    clients: [],
  }), {
    clientIds: [],
    channelIds: [],
  });
});

test("wire targets keep explicit recipients and channels without expanding channel occupants", () => {
  const result = resolveWhisperWireTargets({
    list: listTargets([
      { kind: "client", uid: "shared-uid", name: "Alice", serverUid: "server-a" },
      { kind: "client", uid: "shared-uid", name: "Alice", serverUid: "server-a" },
      {
        kind: "channel",
        channelId: "3",
        path: "Root/Lobby/Games",
        serverUid: "server-a",
      },
      {
        kind: "channel",
        channelId: "3",
        path: "Root/Lobby/Games",
        serverUid: "server-a",
      },
    ]),
    serverUid: "server-a",
    currentChannelId: "2",
    channels,
    clients,
    selfClientId: "c1",
  });

  assert.deepEqual(result, {
    clientUids: ["shared-uid"],
    channelIds: ["3"],
  });
  assert.deepEqual(resolve(listTargets([
    {
      kind: "channel",
      channelId: "3",
      path: "Root/Lobby/Games",
      serverUid: "server-a",
    },
  ])).clientIds, ["c2"]);
});

test("wire targets keep empty channels and reject other-server or invalid targets", () => {
  const channelsWithEmpty = [
    ...channels,
    { id: "6", name: "Empty", parentID: "1" },
  ];
  const result = resolveWhisperWireTargets({
    list: listTargets([
      {
        kind: "channel",
        channelId: "6",
        path: "Root/Empty",
        serverUid: "server-a",
      },
      {
        kind: "client",
        uid: "bob-uid",
        serverUid: "server-b",
      },
      {
        kind: "channel",
        channelId: "2",
        path: "Wrong/Path",
        serverUid: "server-a",
      },
    ]),
    serverUid: "server-a",
    currentChannelId: "2",
    channels: channelsWithEmpty,
    clients,
    selfClientId: "c1",
  });

  assert.deepEqual(result, {
    clientUids: [],
    channelIds: ["6"],
  });
  assert.deepEqual(resolveWhisperWireTargets({
    list: listTargets([
      groupTarget("allClients", "allChannels"),
    ], "group"),
    serverUid: "server-a",
    currentChannelId: "2",
    channels,
    clients,
    selfClientId: "c1",
  }), {
    clientUids: [],
    channelIds: [],
  });
});

test("direct whisper target pruning keeps active shared UIDs and existing channels", () => {
  const pruned = pruneWhisperDirectTargets({
    clientUids: ["shared-uid", "departed-uid", "shared-uid"],
    channelIds: ["2", "missing-channel", "2"],
  }, {
    clients: clients.filter(client =>
      client.id !== "c2" && client.id !== "c5",
    ),
    channels: channels.filter(channel => channel.id !== "5"),
  });

  assert.deepEqual(pruned, {
    clientUids: ["shared-uid"],
    channelIds: ["2"],
  });
  assert.deepEqual(pruneWhisperDirectTargets({
    clientUids: ["shared-uid"],
    channelIds: ["2"],
  }, {
    clients: [],
    channels: [],
  }), {
    clientUids: [],
    channelIds: [],
  });
});
