import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { WhisperListSync } from "./whisper-sync.js";

test("synchronizes a confirmed voice identity, rejects stale writes and persists updates", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-sync-"));
  try {
    const broker = new WhisperListSync(directory);
    const received: number[] = [];
    const peer = broker.connect("fixture", "identity", snapshot => received.push(snapshot.revision));
    const owner = broker.connect("fixture", "identity", () => {});
    const otherIdentity = broker.connect("fixture", "unrelated", () => {});
    const otherServer = broker.connect("other", "identity", () => {});
    const record = {
      id: "list", name: "Friends", createdAt: 1, updatedAt: 2,
      targets: [{ id: "target", kind: "channel", serverUid: "fixture", channelId: "2", name: "Lobby" }],
    };
    assert.deepEqual(await owner.read(), { revision: 0, lists: [] });
    const [put, stale] = await Promise.all([owner.write(0, [record]), peer.write(0, [])]);
    assert.equal(put.conflict, false);
    assert.equal(stale.conflict, true);
    assert.deepEqual(await peer.read(), { revision: 1, lists: [record] });
    assert.deepEqual(received, [1]);
    assert.deepEqual(await otherIdentity.read(), { revision: 0, lists: [] });
    assert.deepEqual(await otherServer.read(), { revision: 0, lists: [] });
    await assert.rejects(otherServer.write(0, [record]), /another server/);
    peer.close();
    await owner.write(1, []);
    assert.deepEqual(received, [1]);
    const reopened = new WhisperListSync(directory).connect("fixture", "identity", () => {});
    assert.deepEqual(await reopened.read(), { revision: 2, lists: [] });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("publishes a queued commit to the replacement listener set after reconnect", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-handoff-"));
  try {
    const broker = new WhisperListSync(directory);
    const oldReceived: number[] = [];
    const oldConnection = broker.connect("fixture", "identity", snapshot => oldReceived.push(snapshot.revision));
    const record = {
      id: "queued", name: "Queued", createdAt: 1, updatedAt: 2,
      targets: [{ id: "target", kind: "channel", serverUid: "fixture", channelId: "2", name: "Lobby" }],
    };

    // The write yields at its first queued-commit boundary. Close the old peer
    // and register its replacement before awaiting the commit.
    const pending = oldConnection.write(0, [record]);
    oldConnection.close();
    const received: number[] = [];
    const replacement = broker.connect("fixture", "identity", snapshot => received.push(snapshot.revision));

    assert.deepEqual(await pending, {
      snapshot: { revision: 1, lists: [record] },
      conflict: false,
    });
    assert.deepEqual(oldReceived, []);
    assert.deepEqual(received, [1]);
    assert.deepEqual(await replacement.read(), { revision: 1, lists: [record] });
    assert.deepEqual(await replacement.write(1, []), {
      snapshot: { revision: 2, lists: [] },
      conflict: false,
    });
    assert.deepEqual(received, [1, 2]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("enforces storage bounds and keeps deletion revisions authoritative", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-quota-"));
  try {
    const broker = new WhisperListSync(directory);
    const owner = broker.connect("fixture", "identity", () => {});
    const record = {
      id: "list", name: "Friends", createdAt: 1, updatedAt: 2,
      targets: [{ id: "target", kind: "client", serverUid: "fixture", uid: "friend", name: "Friend" }],
    };
    const tooManyLists = Array.from({ length: 129 }, (_, index) => ({ ...record, id: `list-${index}` }));
    const oversized = Array.from({ length: 64 }, (_, listIndex) => ({
      ...record,
      id: `list-${listIndex}`,
      targets: Array.from({ length: 32 }, (_, targetIndex) => ({
        ...record.targets[0], id: `target-${targetIndex}`, uid: `${targetIndex}-`.padEnd(512, "x"), name: "x".repeat(512),
      })),
    }));
    await assert.rejects(owner.write(0, tooManyLists), /Invalid synchronized whisper lists/);
    await assert.rejects(owner.write(0, oversized), /storage quota|Invalid synchronized whisper lists/);

    assert.deepEqual(await owner.write(0, [record]), { snapshot: { revision: 1, lists: [record] }, conflict: false });
    assert.deepEqual(await owner.write(1, []), { snapshot: { revision: 2, lists: [] }, conflict: false });
    const stale = await owner.write(1, [record]);
    assert.equal(stale.conflict, true);
    assert.equal(stale.snapshot.revision, 2);
    assert.deepEqual(stale.snapshot.lists, []);

    const files = await readdir(directory);
    assert.equal(files.filter(name => name.endsWith(".json")).length, 1);
    assert.equal(files.filter(name => name.endsWith(".tmp")).length, 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("enforces one concurrent directory quota across identities and scopes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-directory-quota-"));
  try {
    const broker = new WhisperListSync(directory, { maxFiles: 2, maxDirectoryBytes: 1024 * 1024 });
    const clients = [
      broker.connect("scope-a", "identity-a", () => {}),
      broker.connect("scope-b", "identity-b", () => {}),
      broker.connect("scope-c", "identity-c", () => {}),
    ];
    const results = await Promise.allSettled(clients.map((client, index) => client.write(0, [{
      id: `list-${index}`,
      name: `Identity ${index}`,
      createdAt: 1,
      updatedAt: 1,
      targets: [{ id: "target", kind: "client", serverUid: `scope-${String.fromCharCode(97 + index)}`, uid: "member", name: "Member" }],
    }])));

    assert.equal(results.filter(result => result.status === "fulfilled").length, 2);
    const rejected = results.filter(result => result.status === "rejected");
    assert.equal(rejected.length, 1);
    assert.match(String((rejected[0] as PromiseRejectedResult).reason), /directory quota exceeded/);
    assert.equal((await readdir(directory)).filter(name => name.endsWith(".json")).length, 2);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("migrates address-scoped whisper lists to the authoritative server identity", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-scope-migration-"));
  try {
    const broker = new WhisperListSync(directory);
    const addressScope = "a".repeat(64);
    const serverUid = "server-uid";
    const identity = "identity";
    const record = {
      id: "list", name: "Friends", createdAt: 1, updatedAt: 2,
      targets: [{ id: "target", kind: "channel", serverUid: addressScope, channelId: "2", name: "Lobby" }],
    };
    const addressConnection = broker.connect(addressScope, identity, () => {});
    assert.deepEqual(await addressConnection.write(0, [record]), {
      snapshot: { revision: 1, lists: [record] },
      conflict: false,
    });
    addressConnection.close();

    await broker.migrate(addressScope, serverUid, identity);

    const migrated = broker.connect(serverUid, identity, () => {});
    assert.deepEqual(await migrated.read(), {
      revision: 1,
      lists: [{
        ...record,
        targets: [{ ...record.targets[0], serverUid }],
      }],
    });
    assert.deepEqual(await broker.connect(addressScope, identity, () => {}).read(), {
      revision: 0,
      lists: [],
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("does not overwrite authoritative whisper data during scope migration", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-scope-existing-"));
  try {
    const broker = new WhisperListSync(directory);
    const addressScope = "b".repeat(64);
    const serverUid = "server-uid";
    const identity = "identity";
    const addressRecord = {
      id: "address", name: "Address copy", createdAt: 1, updatedAt: 2,
      targets: [{ id: "target", kind: "client", serverUid: addressScope, uid: "friend", name: "Friend" }],
    };
    const authoritativeRecord = {
      id: "authoritative", name: "Authoritative", createdAt: 2, updatedAt: 3,
      targets: [{ id: "target", kind: "client", serverUid, uid: "friend", name: "Friend" }],
    };
    const addressConnection = broker.connect(addressScope, identity, () => {});
    const authoritative = broker.connect(serverUid, identity, () => {});
    await addressConnection.write(0, [addressRecord]);
    await authoritative.write(0, [authoritativeRecord]);
    addressConnection.close();
    authoritative.close();

    await broker.migrate(addressScope, serverUid, identity);

    const reopened = broker.connect(serverUid, identity, () => {});
    assert.deepEqual(await reopened.read(), {
      revision: 1,
      lists: [authoritativeRecord],
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("enforces the directory byte quota across distinct files", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tsweb-whisper-byte-quota-"));
  try {
    const record = {
      id: "list", name: "Friends", createdAt: 1, updatedAt: 2,
      targets: [{ id: "target", kind: "client", serverUid: "scope", uid: "friend", name: "Friend" }],
    };
    const oneFile = Buffer.byteLength(JSON.stringify({ revision: 1, lists: [record] }));
    const broker = new WhisperListSync(directory, { maxFiles: 10, maxDirectoryBytes: oneFile * 2 });
    const clients = [
      broker.connect("scope", "identity-a", () => {}),
      broker.connect("scope", "identity-b", () => {}),
      broker.connect("scope", "identity-c", () => {}),
    ];
    const results = await Promise.allSettled(clients.map(client => client.write(0, [record])));

    assert.equal(results.filter(result => result.status === "fulfilled").length, 2);
    const rejected = results.find(result => result.status === "rejected") as PromiseRejectedResult | undefined;
    assert.match(String(rejected?.reason), /directory quota exceeded/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
