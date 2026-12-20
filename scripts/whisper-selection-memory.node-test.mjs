import assert from "node:assert/strict";
import test from "node:test";

import {
  buildServerTargetEntries,
  createWhisperGroupMemory,
  groupFromWhisperMemory,
  rememberWhisperGroup,
} from "../public/js/whisper-selection-memory.js";

test("server targets keep native name ordering, current-first ordering, and UUID dedupe", () => {
  const entries = buildServerTargetEntries({
    targetServerUid: "target",
    servers: [
      { uid: "beta", name: "beta" },
      { uid: "target", name: "Zulu" },
      { uid: "alpha", name: "Alpha" },
      { uid: "target", name: "Duplicate" },
    ],
  });

  assert.deepEqual(entries.map(entry => entry.id), ["target", "Alpha", "beta"].map(
    value => value === "Alpha" ? "alpha" : value,
  ));
  assert.equal(entries[0].active, true);
});

test("offline original server moves before or after online targets", () => {
  const original = {
    serverUid: "original",
    serverName: "Original",
  };
  const servers = [
    { uid: "current", name: "Current" },
    { uid: "other", name: "Other" },
  ];

  const withoutTarget = buildServerTargetEntries({
    servers,
    targetServerUid: "original",
    original,
  });
  assert.deepEqual(
    withoutTarget.map(entry => [entry.id, entry.kind ?? "online", entry.active]),
    [
      ["original", "offlineOriginal", true],
      ["current", "online", false],
      ["other", "online", false],
    ],
  );

  const withTarget = buildServerTargetEntries({
    servers,
    targetServerUid: "current",
    original,
  });
  assert.deepEqual(
    withTarget.map(entry => entry.id),
    ["current", "other", "original"],
  );
});

test("server group and channel group selections retain both memory slots", () => {
  let memory = createWhisperGroupMemory("server-a");
  memory = rememberWhisperGroup({
    serverUid: "server-a",
    groupType: "serverGroup",
    groupId: "7",
    name: "Admins",
  }, memory);
  memory = rememberWhisperGroup({
    serverUid: "server-a",
    groupType: "channelGroup",
    groupId: "9",
    name: "Voice",
  }, memory);

  assert.deepEqual(
    groupFromWhisperMemory({
      memory,
      serverUid: "server-a",
      groupType: "serverGroup",
    }),
    { groupId: "7", name: "Admins" },
  );
  assert.deepEqual(
    groupFromWhisperMemory({
      memory,
      serverUid: "server-a",
      groupType: "channelGroup",
    }),
    { groupId: "9", name: "Voice" },
  );
});

test("changing servers clears the shared group memory", () => {
  const memory = rememberWhisperGroup({
    serverUid: "server-a",
    groupType: "serverGroup",
    groupId: "7",
    name: "Admins",
  });

  assert.deepEqual(
    groupFromWhisperMemory({
      memory,
      serverUid: "server-b",
      groupType: "serverGroup",
    }),
    { groupId: "0", name: "" },
  );
});

test("returning to the original server and type restores the original group", () => {
  const original = {
    serverUid: "server-a",
    serverName: "Current",
    groupType: "channelGroup",
    groupId: "12",
    name: "Original group",
  };

  assert.deepEqual(
    groupFromWhisperMemory({
      memory: createWhisperGroupMemory("server-b"),
      original,
      serverUid: "server-a",
      groupType: "channelGroup",
    }),
    { groupId: "12", name: "Original group" },
  );
  assert.deepEqual(
    groupFromWhisperMemory({
      memory: createWhisperGroupMemory("server-b"),
      original,
      serverUid: "server-a",
      groupType: "serverGroup",
    }),
    { groupId: "0", name: "" },
  );
});
