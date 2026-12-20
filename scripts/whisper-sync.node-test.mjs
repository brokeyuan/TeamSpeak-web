import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { WhisperListSync } from "../dist/src/whisper-sync.js";
import { WhisperListStore } from "../public/js/whisper-lists.js";
import {
  createWhisperSync,
  createWhisperSyncStorage,
  isWhisperConflictListId,
  mergeWhisperLists,
} from "../public/js/whisper-sync.js";
import {
  createWhisperGroupMemory,
  groupFromWhisperMemory,
  rememberWhisperGroup,
} from "../public/js/whisper-selection-memory.js";

const SCOPE = "server";
const IDENTITY = "identity";

function list(id, name, targets = [], updatedAt = 1) {
  return { id, name, createdAt: 1, updatedAt, targets };
}

function clientTarget(id, name = id) {
  return { id, kind: "client", uid: id, name, serverUid: SCOPE };
}

function memoryBacking() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    values,
  };
}

async function waitFor(condition, message) {
  for (let attempt = 0; attempt < 500; attempt++) {
    if (await condition()) return;
    await delay(10);
  }
  assert.fail(typeof message === "function" ? message() : message);
}

async function seed(broker, lists) {
  const connection = broker.connect(SCOPE, IDENTITY, () => {});
  try {
    await connection.write(0, lists);
  } finally {
    connection.close();
  }
}

function blockedWrites() {
  let first = true;
  let releaseWrite;
  let markBlocked;
  const blocked = new Promise(resolve => { markBlocked = resolve; });
  return {
    blocked,
    async gate(type) {
      if (type !== "writeWhisperLists" || !first) return;
      first = false;
      markBlocked();
      await new Promise(resolve => { releaseWrite = resolve; });
    },
    release() { releaseWrite?.(); },
  };
}

function requestActivity() {
  let active = 0;
  let changes = 0;
  const errors = [];
  return {
    errors,
    async run(work) {
      active++;
      changes++;
      try {
        return await work();
      } catch (error) {
        errors.push(error);
        throw error;
      } finally {
        active--;
        changes++;
      }
    },
    async settled(message) {
      let stableChange = -1;
      for (let attempt = 0; attempt < 500; attempt++) {
        if (active) {
          stableChange = -1;
        } else if (stableChange === changes) {
          return;
        } else {
          stableChange = changes;
        }
        await delay(10);
      }
      assert.fail(message);
    },
  };
}

function requestErrorCodes(...activities) {
  return activities.flatMap(activity => activity.errors)
    .map(error => error?.code ?? error?.message ?? String(error));
}

async function createClient(broker, options = {}) {
  const backing = options.backing ?? memoryBacking();
  const syncStorage = createWhisperSyncStorage(backing);
  const store = new WhisperListStore({ storage: syncStorage.storage });
  const activity = requestActivity();
  const errors = [];
  let connection;
  let sync;
  connection = broker.connect(SCOPE, IDENTITY, snapshot => sync?.changed(snapshot));
  sync = createWhisperSync({
    store,
    storage: syncStorage,
    storageBacking: backing,
    request: async (type, args) => {
      return activity.run(async () => {
        await options.gate?.(type, args);
        return type === "readWhisperLists"
          ? { snapshot: await connection.read() }
          : connection.write(args.revision, args.lists);
      });
    },
    onError: reason => errors.push(reason),
  });
  await sync.connect(SCOPE, IDENTITY, true);
  return {
    activity,
    backing,
    connection,
    errors,
    store,
    sync,
    async close() { connection.close(); await sync.disconnect(); },
  };
}

function createFakeWhisperTransport() {
  let revision = 0;
  let lists = [];
  const events = [];
  const listeners = new Map();
  const readAttempts = new Map();
  const snapshot = () => ({ revision, lists: structuredClone(lists) });

  return {
    events,
    getSnapshot: snapshot,
    async connect(id, { failFirstRead = false, alwaysFailRead = false } = {}) {
      const backing = memoryBacking();
      const syncStorage = createWhisperSyncStorage(backing);
      const store = new WhisperListStore({ storage: syncStorage.storage });
      const errors = [];
      let sync;
      const onChange = next => sync?.changed(next);
      listeners.set(id, onChange);
      const request = async (type, args) => {
        if (type === "readWhisperLists") {
          events.push(`read:${id}`);
          const attempt = (readAttempts.get(id) ?? 0) + 1;
          readAttempts.set(id, attempt);
          if (alwaysFailRead || (failFirstRead && attempt === 1)) {
            return { error: "unavailable" };
          }
          return { snapshot: snapshot() };
        }
        if (type !== "writeWhisperLists") throw new Error(`Unexpected request: ${type}`);
        events.push(`write:${id}`);
        if (args.revision !== revision) {
          return { snapshot: snapshot(), conflict: true };
        }
        revision += 1;
        lists = structuredClone(args.lists);
        const next = snapshot();
        for (const [listenerId, listener] of listeners) {
          if (listenerId !== id) listener(next);
        }
        return { snapshot: next, conflict: false };
      };
      sync = createWhisperSync({
        store,
        storage: syncStorage,
        storageBacking: backing,
        request,
        onError: reason => errors.push(reason),
      });
      await sync.connect(SCOPE, id, true);
      return {
        errors,
        store,
        sync,
        async close() {
          listeners.delete(id);
          await sync.disconnect();
        },
      };
    },
  };
}

test("container configuration keeps whisper data on a writable named volume", async () => {
  const dockerfile = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
  const compose = await readFile(new URL("../compose.yaml", import.meta.url), "utf8");
  assert.match(dockerfile, /TSWEB_WHISPER_SYNC_DIR=\/app\/data\/whisper-lists/);
  assert.match(dockerfile, /install -d -o node -g node \/app\/data\/whisper-lists/);
  assert.match(dockerfile, /VOLUME \["\/app\/data"\]/);
  assert.match(dockerfile, /USER node/);
  assert.match(compose, /- teamspeak-web-data:\/app\/data/);
  assert.match(compose, /^volumes:\s*\r?\n\s+teamspeak-web-data:/m);
});

test("retries the initial whisper read after a local edit and uploads after recovery", async () => {
  const transport = createFakeWhisperTransport();
  let first;
  let second;
  try {
    first = await transport.connect("first", { failFirstRead: true });
    second = await transport.connect("second");
    first.store.create("Recovered list");

    await waitFor(async () => {
      const firstList = first.store.getLists().find(list => list.name === "Recovered list");
      const secondList = second.store.getLists().find(list => list.name === "Recovered list");
      return firstList?.id && firstList.id === secondList?.id;
    }, () => `clients did not converge: ${JSON.stringify(transport.events)}`);

    const firstRead = transport.events.indexOf("read:first");
    const retryRead = transport.events.indexOf("read:first", firstRead + 1);
    const upload = transport.events.indexOf("write:first");
    assert.ok(firstRead >= 0);
    assert.ok(retryRead > firstRead);
    assert.ok(upload > retryRead);
    assert.equal(transport.getSnapshot().lists.length, 1);
    assert.deepEqual(
      first.store.getLists().map(list => list.name),
      second.store.getLists().map(list => list.name),
    );
  } finally {
    await first?.close();
    await second?.close();
  }
});

test("a synchronization transaction fails and rolls back when read recovery fails", async () => {
  const transport = createFakeWhisperTransport();
  const client = await transport.connect("offline", { alwaysFailRead: true });
  let created = null;
  try {
    const committed = await client.sync.transaction(
      () => { created = client.store.create("Pending local list"); },
      () => { if (created) client.store.remove(created.id); },
    );

    assert.equal(committed, false);
    assert.equal(client.store.getList(created.id), null);
    assert.equal(transport.events.filter(event => event === "read:offline").length, 2);
    assert.equal(transport.events.includes("write:offline"), false);
    assert.equal(transport.getSnapshot().lists.length, 0);
  } finally {
    await client.close();
  }
});

test("creates recoverable copies for same-name and same-target conflicts", () => {
  const base = list("shared", "Team", [clientTarget("alice", "Alice")]);
  const local = list("shared", "Alpha", [clientTarget("alice", "Alice Alpha")], 3);
  const remote = list("shared", "Beta", [clientTarget("alice", "Alice Beta")], 2);

  const result = mergeWhisperLists([base], [local], [remote]);
  assert.equal(result.conflict, true);
  assert.equal(result.overflow, false);
  assert.equal(result.lists.length, 2);
  const canonical = result.lists.find(item => item.id === "shared");
  const recovery = result.lists.find(item => isWhisperConflictListId(item.id));
  assert.equal(canonical.name, "Beta");
  assert.equal(canonical.targets[0].name, "Alice Beta");
  assert.equal(recovery.name, "Alpha (conflict)");
  assert.equal(recovery.targets[0].name, "Alice Alpha");
});

test("recovers an edited local list when the original ID was deleted", () => {
  const base = list("deleted", "Old", [clientTarget("alice", "Alice")]);
  const local = list("deleted", "Edited", [clientTarget("alice", "Alice Edited")], 3);

  const result = mergeWhisperLists([base], [local], []);
  assert.equal(result.lists.some(item => item.id === "deleted"), false);
  assert.equal(result.lists.length, 1);
  assert.ok(isWhisperConflictListId(result.lists[0].id));
  assert.equal(result.lists[0].name, "Edited (conflict)");
  assert.equal(result.lists[0].targets[0].name, "Alice Edited");
});

test("keeps a concurrent target edit when the other client removes that target", () => {
  const base = list("shared", "Team", [clientTarget("alice", "Alice")]);
  const local = list("shared", "Team", [], 3);
  const remote = list("shared", "Team", [clientTarget("alice", "Alice Edited")], 2);

  const result = mergeWhisperLists([base], [local], [remote]);
  assert.equal(result.lists.length, 2);
  const canonical = result.lists.find(item => item.id === "shared");
  const recovery = result.lists.find(item => isWhisperConflictListId(item.id));
  assert.equal(canonical.targets[0].name, "Alice Edited");
  assert.deepEqual(recovery.targets, []);
});

test("merges a list rename with concurrent group metadata changes", () => {
  const group = {
    id: "group-target",
    kind: "group",
    groupType: "serverGroup",
    range: "allChannels",
    groupId: "9",
    name: "Members",
    serverUid: SCOPE,
    serverName: "Old server name",
  };
  const base = { ...list("shared", "Team", [group]), targetMode: "group" };
  const local = { ...base, name: "Renamed Team", updatedAt: 3 };
  const remote = {
    ...base,
    updatedAt: 2,
    targets: [{
      ...group,
      range: "channelFamily",
      name: "Operators",
      serverName: "TS6 Parity VM",
    }],
  };

  const result = mergeWhisperLists([base], [local], [remote]);
  assert.equal(result.conflict, true);
  assert.equal(result.lists.length, 1);
  assert.deepEqual(result.recoveryIds, []);
  assert.equal(result.lists[0].name, "Renamed Team");
  assert.deepEqual(result.lists[0].targets, [{
    ...group,
    range: "channelFamily",
    name: "Operators",
    serverName: "TS6 Parity VM",
  }]);
});

test("blocks lossless application when conflict copies exceed the list limit", () => {
  const base = Array.from({ length: 64 }, (_, index) => list(`list-${index}`, `List ${index}`));
  const local = base.map((item, index) => ({ ...item, name: `Local ${index}`, updatedAt: 2 }));
  const bounded = mergeWhisperLists(base, local, [], { maxLists: 63 });
  assert.equal(bounded.overflow, true);

  const reserved = mergeWhisperLists(base, local, []);
  assert.equal(reserved.overflow, false);
  assert.equal(reserved.lists.length, 64);
  assert.equal(reserved.recoveryIds.length, 64);
});

test("reserves conflict-copy capacity beyond the 64 user-list limit", () => {
  const store = new WhisperListStore({ storage: null });
  store.replaceLists(Array.from({ length: 63 }, (_, index) => list(`user-${index}`, `List ${index}`)).concat(
    list("conflict-12345678", "Old (conflict)"),
  ));
  assert.equal(store.getLists().length, 64);
  store.create("Another list");
  assert.equal(store.getLists().length, 65);

  const full = new WhisperListStore({ storage: null });
  full.replaceLists(Array.from({ length: 64 }, (_, index) => list(`user-${index}`, `List ${index}`)));
  assert.throws(() => full.create("Over flow"), /64 user whisper lists/);
});

test("restores a deleted list when the synchronized remove is rejected", async () => {
  const backing = memoryBacking();
  const syncStorage = createWhisperSyncStorage(backing);
  const store = new WhisperListStore({ storage: syncStorage.storage });
  let revision = 0;
  let rejectWrites = false;
  const sync = createWhisperSync({
    store,
    storage: syncStorage,
    storageBacking: backing,
    request: async (type, args) => {
      if (type === "readWhisperLists") {
        return { snapshot: { revision, lists: store.getLists() } };
      }
      if (rejectWrites) return { error: "unavailable" };
      revision += 1;
      return { snapshot: { revision, lists: args.lists }, conflict: false };
    },
    onError: () => {},
  });
  await sync.connect(SCOPE, IDENTITY, true);
  const created = store.create("Delete me");
  await sync.transaction(() => {}, () => {});
  assert.ok(store.getList(created.id));

  rejectWrites = true;
  const original = store.getList(created.id);
  const committed = await sync.transaction(
    () => store.remove(created.id),
    () => store.replaceLists([original]),
  );

  assert.equal(committed, false);
  assert.deepEqual(store.getList(created.id), original);
});

test("waits for a synchronized delete before reporting success", async () => {
  const backing = memoryBacking();
  const syncStorage = createWhisperSyncStorage(backing);
  const store = new WhisperListStore({ storage: syncStorage.storage });
  let revision = 0;
  const writes = [];
  const sync = createWhisperSync({
    store,
    storage: syncStorage,
    storageBacking: backing,
    request: async (type, args) => {
      if (type === "readWhisperLists") {
        return { snapshot: { revision, lists: store.getLists() } };
      }
      writes.push(args.lists.map(list => list.id));
      revision += 1;
      return { snapshot: { revision, lists: args.lists }, conflict: false };
    },
    onError: () => {},
  });
  await sync.connect(SCOPE, IDENTITY, true);
  const created = store.create("Delete me");
  await sync.transaction(() => {}, () => {});
  const committed = await sync.transaction(
    () => store.remove(created.id),
    () => assert.fail("successful delete must not roll back"),
  );

  assert.equal(committed, true);
  assert.equal(store.getList(created.id), null);
  assert.deepEqual(writes.at(-1), []);
});

test("real sync sequence preserves both divergent edits as copies", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-real-conflict-"));
  const broker = new WhisperListSync(directory);
  const base = list("shared", "Team", [clientTarget("alice", "Alice")]);
  let first;
  let gate;
  let second;
  try {
    await seed(broker, [base]);
    gate = blockedWrites();
    first = await createClient(broker, { gate: gate.gate });
    second = await createClient(broker);
    first.store.rename("shared", "Alpha");
    first.store.addSelection("shared", { clients: [{ uid: "alice", name: "Alice Alpha", serverUid: SCOPE }] });
    await gate.blocked;
    second.store.rename("shared", "Beta");
    second.store.addSelection("shared", { clients: [{ uid: "alice", name: "Alice Beta", serverUid: SCOPE }] });
    await waitFor(async () => {
      const snapshot = await second.connection.read();
      return snapshot.lists.length === 1 &&
        snapshot.lists[0].name === "Beta" &&
        snapshot.lists[0].targets.some(item => item.name === "Alice Beta");
    }, () => {
      return "server did not accept the complete second edit: " +
        JSON.stringify(requestErrorCodes(first.activity, second.activity));
    });
    await second.activity.settled("second client did not finish its writes");
    gate.release();

    await Promise.all([
      first.activity.settled("first client did not finish conflict recovery"),
      second.activity.settled("second client did not finish conflict recovery"),
    ]);
    const snapshot = await first.connection.read();
    assert.deepEqual(requestErrorCodes(first.activity, second.activity), []);
    assert.deepEqual(snapshot.lists.map(item => item.name).sort(), ["Alpha (conflict)", "Beta"]);
    assert.deepEqual(snapshot.lists.flatMap(item => item.targets.map(target => target.name)).sort(), ["Alice Alpha", "Alice Beta"]);
    assert.deepEqual(first.errors.filter(reason => reason === "conflict"), ["conflict"]);
  } finally {
    gate?.release();
    await first?.close();
    await second?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("real sync persists server-name metadata on group targets", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-group-metadata-"));
  const broker = new WhisperListSync(directory);
  const connection = broker.connect(SCOPE, IDENTITY, () => {});
  const groupTarget = {
    id: "group-target",
    kind: "group",
    groupType: "serverGroup",
    groupId: "9",
    range: "currentChannel",
    name: "Parity Members",
    serverUid: SCOPE,
    serverName: "TS6 Parity VM",
  };
  try {
    const result = await connection.write(0, [
      { ...list("group-list", "Parity Group", [groupTarget]), targetMode: "group" },
    ]);
    assert.equal(result.conflict, false);
    assert.deepEqual(result.snapshot.lists[0].targets[0], groupTarget);
  } finally {
    connection.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("real sync merges a list rename with group metadata changes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-group-merge-"));
  const broker = new WhisperListSync(directory);
  const group = {
    id: "group-target",
    kind: "group",
    groupType: "serverGroup",
    groupId: "9",
    range: "allChannels",
    name: "Members",
    serverUid: SCOPE,
    serverName: "Old server name",
  };
  let first;
  let second;
  let gate;
  let blockFirstWrite = false;
  try {
    await seed(broker, [list("shared", "Team", [group])]);
    gate = blockedWrites();
    first = await createClient(broker, {
      gate: async (...args) => {
        if (blockFirstWrite) await gate.gate(...args);
      },
    });
    second = await createClient(broker);
    blockFirstWrite = true;
    first.store.rename("shared", "Renamed Team");
    await gate.blocked;
    second.store.addSelection("shared", {
      group: {
        ...group,
        range: "channelFamily",
        name: "Operators",
        serverName: "TS6 Parity VM",
      },
    });
    await second.activity.settled("second client did not finish its group edit");
    gate.release();

    await Promise.all([
      first.activity.settled("first client did not finish merging the group edit"),
      second.activity.settled("second client did not receive the merged group edit"),
    ]);
    const converged = client => {
      const item = client.store.getList("shared");
      const target = item?.targets.find(candidate => candidate.kind === "group");
      return item?.name === "Renamed Team" &&
        target?.range === "channelFamily" &&
        target?.name === "Operators" &&
        target?.serverName === "TS6 Parity VM";
    };
    await waitFor(
      () => converged(first) && converged(second),
      "clients did not converge on the merged group list",
    );
    const snapshot = await first.connection.read();
    assert.deepEqual(requestErrorCodes(first.activity, second.activity), []);
    assert.equal(snapshot.lists.length, 1);
    assert.equal(isWhisperConflictListId(snapshot.lists[0].id), false);
  } finally {
    gate?.release();
    await first?.close();
    await second?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("real sync sequence recovers an edit when another client deletes the list", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-real-delete-"));
  const broker = new WhisperListSync(directory);
  const base = list("shared", "Team", [clientTarget("alice", "Alice")]);
  let editing;
  let gate;
  let deleting;
  try {
    await seed(broker, [base]);
    gate = blockedWrites();
    editing = await createClient(broker, { gate: gate.gate });
    deleting = await createClient(broker);
    editing.store.rename("shared", "Alpha");
    editing.store.addSelection("shared", { clients: [{ uid: "alice", name: "Alice Alpha", serverUid: SCOPE }] });
    await gate.blocked;
    deleting.store.remove("shared");
    await waitFor(async () => {
      const snapshot = await deleting.connection.read();
      return snapshot.lists.length === 0;
    }, "server did not accept deletion");
    await deleting.activity.settled("deleting client did not finish its write");
    gate.release();

    await Promise.all([
      editing.activity.settled("editing client did not finish recovery"),
      deleting.activity.settled("deleting client did not finish recovery"),
    ]);
    const snapshot = await editing.connection.read();
    assert.deepEqual(requestErrorCodes(editing.activity, deleting.activity), []);
    assert.equal(snapshot.lists.length, 1, "edited content was not recovered");
    assert.equal(snapshot.lists.some(item => item.id === "shared"), false);
    assert.ok(isWhisperConflictListId(snapshot.lists[0].id));
    assert.equal(snapshot.lists[0].name, "Alpha (conflict)");
    assert.equal(snapshot.lists[0].targets[0].name, "Alice Alpha");
  } finally {
    gate?.release();
    await editing?.close();
    await deleting?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("whisper target memory keeps one shared server and group record", () => {
  const memory = rememberWhisperGroup({
    serverUid: "server-a",
    groupType: "serverGroup",
    groupId: "9",
    name: "Parity Members",
  });
  assert.deepEqual(memory, {
    serverUid: "server-a",
    serverGroupId: "9",
    serverGroupName: "Parity Members",
    channelGroupId: "0",
    channelGroupName: "",
  });
  assert.deepEqual(groupFromWhisperMemory({
    memory,
    serverUid: "server-a",
    groupType: "channelGroup",
  }), { groupId: "0", name: "" });
});

test("whisper target memory restores the original group only on its server", () => {
  const original = {
    serverUid: "server-a",
    groupType: "channelGroup",
    groupId: "7",
    name: "Original Channel Group",
  };
  assert.deepEqual(groupFromWhisperMemory({
    memory: createWhisperGroupMemory("server-b"),
    original,
    serverUid: "server-a",
    groupType: "channelGroup",
  }), { groupId: "7", name: "Original Channel Group" });
  assert.deepEqual(groupFromWhisperMemory({
    memory: createWhisperGroupMemory("server-b"),
    original,
    serverUid: "server-b",
    groupType: "channelGroup",
  }), { groupId: "0", name: "" });
});
