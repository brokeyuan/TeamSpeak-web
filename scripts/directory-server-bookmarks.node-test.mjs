import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const moduleSource = await readFile(
  new URL("../public/js/directory-server-bookmarks.js", import.meta.url),
  "utf8",
);
const moduleUrl = `data:text/javascript;base64,${
  Buffer.from(moduleSource).toString("base64")
}`;
const {
  SERVER_BOOKMARK_STORAGE_KEY,
  changeBookmarkTree,
  normalizeServerBookmarks,
  readBookmarkTree,
  readServerBookmarks,
  validBookmarkAddress,
} = await import(moduleUrl);

class MemoryStorage {
  constructor(initialValue = null) {
    this.values = new Map();
    this.writes = 0;
    if (initialValue !== null) {
      this.values.set(SERVER_BOOKMARK_STORAGE_KEY, initialValue);
    }
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.writes += 1;
    this.values.set(key, String(value));
  }
}

function storedTree(storage) {
  return JSON.parse(storage.getItem(SERVER_BOOKMARK_STORAGE_KEY));
}

function nodeById(tree, id) {
  return tree.find((entry) => entry.id === id);
}

test("bookmarks retain learned server UIDs through moves and copies until the endpoint changes", () => {
  const storage = new MemoryStorage();
  const change = action => changeBookmarkTree(action, storage);
  change({ kind: "add", entry: { type: "folder", id: "group", name: "Group" } });
  change({ kind: "add", entry: {
    type: "server", id: "voice", name: "Voice", address: "host.test", serverUid: "server/one=",
  } });
  change({ kind: "duplicate", id: "voice", entry: { id: "copy" } });
  change({ kind: "move", id: "copy", parentId: "group" });
  change({ kind: "edit", id: "copy", entry: { name: "Renamed", address: "HOST.test" } });
  assert.equal(nodeById(readBookmarkTree(storage), "copy").serverUid, "server/one=");
  change({ kind: "edit", id: "copy", entry: { address: "other.test" } });
  assert.equal(nodeById(readBookmarkTree(storage), "copy").serverUid, undefined);
  change({ kind: "edit", id: "copy", entry: { serverUid: "server/two=" } });
  assert.equal(nodeById(readBookmarkTree(storage), "copy").serverUid, "server/two=");
  assert.equal(nodeById(readBookmarkTree(storage), "voice").serverUid, "server/one=");
});

test("validBookmarkAddress accepts hosts and IPv6 with valid ports", () => {
  const valid = [
    "voice.example.com:9987",
    "voice.example.com",
    "localhost:9987",
    "localhost",
    "House Music Radio",
    "Rip's Doghouse",
    "★ Club ★",
    "1337",
    "127.0.0.1:9987",
    "127.0.0.1",
    "2001:db8::1",
    "[2001:db8::1]",
    "[2001:db8::1]:9987",
    "::1",
  ];
  const invalid = [
    "",
    "voice.example.com:",
    "voice.example.com:0",
    "voice.example.com:65536",
    "voice.example.com:not-a-port",
    "256.0.0.1:9987",
    "https://voice.example.com:9987",
    "user:password@voice.example.com:9987",
    "voice.example.com:9987/path",
    "[]:9987",
    "[not-ipv6]:9987",
    "2001:db8:::1",
  ];

  for (const address of valid) {
    assert.equal(validBookmarkAddress(address), true, address);
  }
  for (const address of invalid) {
    assert.equal(validBookmarkAddress(address), false, address);
  }
});

test("legacy v1 rows migrate with stable IDs and remain deduplicated", () => {
  const storage = new MemoryStorage(JSON.stringify([
    {
      address: "voice.example.com:9987",
      name: "Voice",
      identityId: "identity-voice",
      autoConnect: true,
      connectMuted: false,
    },
    { address: "VOICE.EXAMPLE.COM:9987", name: "Duplicate" },
    { address: "voice-no-port.example.com", name: "Default Port" },
    { address: "[2001:db8::1]:9987", name: "IPv6" },
  ]));

  const first = readBookmarkTree(storage);
  const second = readBookmarkTree(storage);

  assert.equal(storage.writes, 0);
  assert.equal(first.length, 3);
  assert.deepEqual(
    first.map((entry) => [entry.id, entry.type, entry.parentId, entry.name]),
    second.map((entry) => [entry.id, entry.type, entry.parentId, entry.name]),
  );
  assert.deepEqual(
    first.map(({ address, name }) => ({ address, name })),
    [
      { address: "voice.example.com:9987", name: "Voice" },
      { address: "voice-no-port.example.com", name: "Default Port" },
      { address: "[2001:db8::1]:9987", name: "IPv6" },
    ],
  );
  assert.deepEqual(first[0], {
    id: first[0].id,
    type: "server",
    parentId: "",
    name: "Voice",
    address: "voice.example.com:9987",
    identityId: "identity-voice",
    autoConnect: true,
    connectMuted: false,
  });
  assert.equal(Object.hasOwn(first[1], "identityId"), false);
  assert.equal(Object.hasOwn(first[1], "autoConnect"), false);
  assert.equal(Object.hasOwn(first[1], "connectMuted"), false);
  assert.deepEqual(readServerBookmarks(storage), [
    { address: "voice.example.com:9987", name: "Voice" },
    { address: "voice-no-port.example.com", name: "Default Port" },
    { address: "[2001:db8::1]:9987", name: "IPv6" },
  ]);

  const updated = changeBookmarkTree({
    kind: "add",
    entry: { id: "legacy-folder", type: "folder", name: "Imported" },
  }, storage);
  assert.equal(storage.writes, 1);
  assert.deepEqual(
    updated.filter((entry) => entry.type === "server").map((entry) => entry.id),
    first.map((entry) => entry.id),
  );
  assert.deepEqual(storedTree(storage), updated);
});

test("legacy normalize helper keeps address deduplication compatibility", () => {
  assert.deepEqual(
    normalizeServerBookmarks([
      { address: "EXAMPLE.com:9987", name: "First" },
      { address: "example.com:9987", name: "Second" },
      { address: "", name: "Invalid" },
    ]),
    [{ address: "EXAMPLE.com:9987", name: "First" }],
  );
});

test("add and edit preserve tree fields and explicit duplicate addresses", () => {
  const storage = new MemoryStorage();
  let tree = changeBookmarkTree({
    kind: "add",
    entry: {
      id: "folder-a",
      type: "folder",
      name: "Group A",
      parentId: "",
    },
  }, storage);
  tree = changeBookmarkTree({
    kind: "add",
    entry: {
      id: "server-a",
      type: "server",
      name: "Voice A",
      address: "voice.example.com:9987",
      parentId: "folder-a",
      nickname: "Main",
      defaultChannel: "Lobby",
      identityId: "identity-a",
      autoConnect: true,
      connectMuted: true,
    },
  }, storage);
  tree = changeBookmarkTree({
    kind: "add",
    entry: {
      id: "server-b",
      type: "server",
      name: "Voice B",
      address: "voice.example.com:9987",
      parentId: "",
      autoConnect: true,
      connectMuted: false,
    },
  }, storage);

  assert.deepEqual(nodeById(tree, "server-a"), {
    id: "server-a",
    type: "server",
    parentId: "folder-a",
    name: "Voice A",
    address: "voice.example.com:9987",
    identityId: "identity-a",
    autoConnect: true,
    connectMuted: true,
    nickname: "Main",
    defaultChannel: "Lobby",
  });
  assert.equal(storage.writes, 3);

  tree = changeBookmarkTree({
    kind: "edit",
    id: "server-a",
    entry: { name: "Renamed A", nickname: "" },
  }, storage);
  assert.deepEqual(nodeById(tree, "server-a"), {
    id: "server-a",
    type: "server",
    parentId: "folder-a",
    name: "Renamed A",
    address: "voice.example.com:9987",
    identityId: "identity-a",
    autoConnect: true,
    connectMuted: true,
    defaultChannel: "Lobby",
  });
  assert.deepEqual(nodeById(tree, "server-b"), {
    id: "server-b",
    type: "server",
    parentId: "",
    name: "Voice B",
    address: "voice.example.com:9987",
    autoConnect: true,
    connectMuted: false,
  });
  assert.equal(
    tree.filter((entry) => entry.autoConnect === true).length,
    2,
  );
});

test("nickname limit matches the 30-character Session connect limit", () => {
  const storage = new MemoryStorage();
  const nickname = "n".repeat(300);
  const tree = changeBookmarkTree({
    kind: "add",
    entry: {
      id: "server",
      type: "server",
      name: "Voice",
      address: "voice.example.com",
      nickname,
    },
  }, storage);

  assert.equal(nodeById(tree, "server").nickname, "n".repeat(30));
});

test("partial edit leaves unspecified fields untouched", () => {
  const storage = new MemoryStorage(JSON.stringify([
    {
      id: "server",
      type: "server",
      parentId: "",
      name: "Server",
      address: "voice.example.com",
      nickname: "Alias",
      defaultChannel: "Lobby",
      identityId: "identity-1",
      autoConnect: true,
      connectMuted: false,
    },
  ]));

  const tree = changeBookmarkTree({
    kind: "edit",
    id: "server",
    entry: { name: "Renamed" },
  }, storage);
  assert.deepEqual(tree, [{
    id: "server",
    type: "server",
    parentId: "",
    name: "Renamed",
    address: "voice.example.com",
    identityId: "identity-1",
    autoConnect: true,
    connectMuted: false,
    nickname: "Alias",
    defaultChannel: "Lobby",
  }]);
});

test("sensitive fields are filtered from reads and writes", () => {
  const forbidden = {
    password: "sentinel-password",
    passwordHash: "sentinel-password-hash",
    privateKey: "sentinel-private-key",
    identityPrivateKey: "sentinel-identity-private-key",
    token: "sentinel-token",
  };
  const storage = new MemoryStorage(JSON.stringify([{
    id: "stored",
    type: "server",
    parentId: "",
    name: "Stored",
    address: "stored.example.com:9987",
    identityId: "identity-stored",
    autoConnect: true,
    connectMuted: false,
    ...forbidden,
  }]));

  let tree = readBookmarkTree(storage);
  assert.deepEqual(nodeById(tree, "stored"), {
    id: "stored",
    type: "server",
    parentId: "",
    name: "Stored",
    address: "stored.example.com:9987",
    identityId: "identity-stored",
    autoConnect: true,
    connectMuted: false,
  });

  tree = changeBookmarkTree({
    kind: "edit",
    id: "stored",
    entry: { name: "Renamed Stored", ...forbidden },
  }, storage);
  tree = changeBookmarkTree({
    kind: "add",
    entry: {
      id: "added",
      type: "server",
      name: "Added",
      address: "added.example.com",
      identityId: "identity-added",
      autoConnect: true,
      connectMuted: true,
      ...forbidden,
    },
  }, storage);

  for (const entry of tree) {
    for (const key of Object.keys(forbidden)) {
      assert.equal(Object.hasOwn(entry, key), false, `${entry.id}:${key}`);
    }
  }
  const serialized = storage.getItem(SERVER_BOOKMARK_STORAGE_KEY);
  for (const [key, value] of Object.entries(forbidden)) {
    assert.equal(serialized.includes(key), false, key);
    assert.equal(serialized.includes(value), false, key);
  }
  assert.equal(nodeById(tree, "stored").identityId, "identity-stored");
  assert.equal(nodeById(tree, "added").identityId, "identity-added");
});

test("remove deletes descendants recursively", () => {
  const storage = new MemoryStorage();
  changeBookmarkTree({
    kind: "add",
    entry: { id: "root", type: "folder", name: "Root" },
  }, storage);
  changeBookmarkTree({
    kind: "add",
    entry: {
      id: "nested",
      type: "folder",
      name: "Nested",
      parentId: "root",
    },
  }, storage);
  changeBookmarkTree({
    kind: "add",
    entry: {
      id: "child",
      type: "server",
      name: "Child",
      address: "localhost:9987",
      parentId: "nested",
    },
  }, storage);

  const tree = changeBookmarkTree({ kind: "remove", id: "root" }, storage);
  assert.deepEqual(tree, []);
  assert.throws(
    () => changeBookmarkTree({ kind: "remove", id: "child" }, storage),
    { message: "missing" },
  );
});

test("duplicate inserts after its sibling and copies folders recursively", () => {
  const storage = new MemoryStorage();
  changeBookmarkTree({
    kind: "add",
    entry: { id: "folder", type: "folder", name: "Folder" },
  }, storage);
  changeBookmarkTree({
    kind: "add",
    entry: {
      id: "first",
      type: "server",
      name: "First",
      address: "first.example.com:9987",
      parentId: "folder",
      identityId: "identity-first",
      autoConnect: true,
      connectMuted: true,
    },
  }, storage);
  changeBookmarkTree({
    kind: "add",
    entry: {
      id: "second",
      type: "server",
      name: "Second",
      address: "second.example.com:9987",
      parentId: "folder",
    },
  }, storage);

  let tree = changeBookmarkTree({
    kind: "duplicate",
    id: "first",
    entry: { id: "first-copy" },
  }, storage);
  const siblingChildren = tree.filter((entry) => entry.parentId === "folder");
  assert.deepEqual(
    siblingChildren.map((entry) => entry.id),
    ["first", "first-copy", "second"],
  );
  assert.equal(nodeById(tree, "first-copy").name, "First Copy");
  assert.equal(
    nodeById(tree, "first-copy").address,
    "first.example.com:9987",
  );
  assert.equal(nodeById(tree, "first-copy").identityId, "identity-first");
  assert.equal(nodeById(tree, "first-copy").autoConnect, true);
  assert.equal(nodeById(tree, "first-copy").connectMuted, true);

  tree = changeBookmarkTree({
    kind: "duplicate",
    id: "folder",
    entry: { id: "folder-copy" },
  }, storage);
  assert.deepEqual(
    tree.filter((entry) => entry.parentId === "").map((entry) => entry.id),
    ["folder", "folder-copy"],
  );
  assert.equal(nodeById(tree, "folder-copy").name, "Folder Copy");
  assert.equal(
    tree.filter((entry) => entry.parentId === "folder-copy").length,
    3,
  );
});

test("move honors beforeId and appends when the concurrent target is stale", () => {
  const storage = new MemoryStorage();
  changeBookmarkTree({
    kind: "add",
    entry: { id: "a", type: "folder", name: "A" },
  }, storage);
  changeBookmarkTree({
    kind: "add",
    entry: { id: "b", type: "folder", name: "B" },
  }, storage);
  changeBookmarkTree({
    kind: "add",
    entry: {
      id: "inside",
      type: "folder",
      name: "Inside",
      parentId: "a",
    },
  }, storage);
  changeBookmarkTree({
    kind: "add",
    entry: {
      id: "server",
      type: "server",
      name: "Server",
      address: "localhost:9987",
      identityId: "identity-server",
      autoConnect: true,
      connectMuted: false,
    },
  }, storage);
  changeBookmarkTree({
    kind: "add",
    entry: {
      id: "target",
      type: "server",
      name: "Target",
      address: "target.example.com:9987",
      parentId: "b",
    },
  }, storage);

  let tree = changeBookmarkTree({
    kind: "move",
    id: "server",
    parentId: "b",
    beforeId: "target",
  }, storage);
  assert.deepEqual(
    tree.filter((entry) => entry.parentId === "b").map((entry) => entry.id),
    ["server", "target"],
  );
  assert.equal(nodeById(tree, "server").identityId, "identity-server");
  assert.equal(nodeById(tree, "server").autoConnect, true);
  assert.equal(nodeById(tree, "server").connectMuted, false);

  tree = changeBookmarkTree({
    kind: "move",
    id: "server",
    parentId: "b",
    beforeId: "removed-during-edit",
  }, storage);
  assert.deepEqual(
    tree.filter((entry) => entry.parentId === "b").map((entry) => entry.id),
    ["target", "server"],
  );

  assert.throws(
    () => changeBookmarkTree({
      kind: "move",
      id: "a",
      parentId: "inside",
    }, storage),
    { message: "invalid-move" },
  );
  assert.throws(
    () => changeBookmarkTree({
      kind: "move",
      id: "server",
      parentId: "target",
    }, storage),
    { message: "invalid-move" },
  );
  assert.throws(
    () => changeBookmarkTree({
      kind: "edit",
      id: "a",
      entry: {
        type: "server",
        address: "localhost:9987",
      },
    }, storage),
    { message: "invalid-move" },
  );
});

test("action errors use the required codes", () => {
  const storage = new MemoryStorage();
  assert.throws(
    () => changeBookmarkTree({
      kind: "add",
      entry: { type: "server", name: "Bad", address: "" },
    }, storage),
    { message: "invalid-address" },
  );
  assert.throws(
    () => changeBookmarkTree({
      kind: "add",
      entry: { type: "folder", name: "" },
    }, storage),
    { message: "invalid-name" },
  );
  assert.throws(
    () => changeBookmarkTree({
      kind: "edit",
      id: "absent",
      entry: { name: "Missing" },
    }, storage),
    { message: "missing" },
  );
  assert.throws(
    () => changeBookmarkTree({
      kind: "add",
      entry: {
        type: "folder",
        name: "Orphan",
        parentId: "absent",
      },
    }, storage),
    { message: "missing" },
  );
  assert.equal(storage.writes, 0);
});

test("storage failures and malformed trees throw storage", () => {
  assert.throws(() => readBookmarkTree({}), { message: "storage" });

  const malformed = new MemoryStorage("{not-json");
  assert.throws(() => readBookmarkTree(malformed), { message: "storage" });

  const cyclic = new MemoryStorage(JSON.stringify([
    { id: "a", type: "folder", parentId: "b", name: "A" },
    { id: "b", type: "folder", parentId: "a", name: "B" },
  ]));
  assert.throws(() => readBookmarkTree(cyclic), { message: "storage" });

  const missingParent = new MemoryStorage(JSON.stringify([
    { id: "a", type: "folder", parentId: "gone", name: "A" },
  ]));
  assert.throws(
    () => readBookmarkTree(missingParent),
    { message: "storage" },
  );

  const invalidServerName = new MemoryStorage(JSON.stringify([
    {
      id: "a",
      type: "server",
      parentId: "",
      name: "",
      address: "localhost:9987",
    },
  ]));
  assert.throws(
    () => readBookmarkTree(invalidServerName),
    { message: "storage" },
  );

  const invalidServerAddress = new MemoryStorage(JSON.stringify([
    {
      id: "a",
      type: "server",
      parentId: "",
      name: "Server",
      address: "https://localhost:9987",
    },
  ]));
  assert.throws(
    () => readBookmarkTree(invalidServerAddress),
    { message: "storage" },
  );

  const failingStorage = new MemoryStorage();
  failingStorage.setItem = () => {
    throw new Error("disk unavailable");
  };
  assert.throws(
    () => changeBookmarkTree({
      kind: "add",
      entry: { type: "folder", name: "Folder" },
    }, failingStorage),
    { message: "storage" },
  );
});
