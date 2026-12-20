import assert from "node:assert/strict";
import test from "node:test";

const BOOKMARK_CREDENTIALS_MODULE = new URL(
  "../public/js/bookmark-credentials.js",
  import.meta.url,
);
let moduleSequence = 0;

function freshModule(label) {
  const url = new URL(BOOKMARK_CREDENTIALS_MODULE);
  moduleSequence += 1;
  url.searchParams.set("test", `${label}-${moduleSequence}`);
  return import(url.href);
}

function setIndexedDatabase(value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    writable: true,
    value,
  });
  return () => {
    if (descriptor) Object.defineProperty(globalThis, "indexedDB", descriptor);
    else delete globalThis.indexedDB;
  };
}

class FakeRequest {
  result = undefined;
  error = undefined;
  onsuccess = undefined;
  onerror = undefined;
}

class FakeTransaction {
  constructor(database, storeName, mode) {
    this.database = database;
    this.storeName = storeName;
    this.mode = mode;
    this.requests = [];
    this.error = undefined;
    this.oncomplete = undefined;
    this.onabort = undefined;
    this.onerror = undefined;
    this.database.factory.enqueue(this);
  }

  objectStore(name) {
    if (name !== this.storeName || !this.database.stores.has(name)) {
      throw new Error("Missing fake object store.");
    }
    return {
      add: (value, key) => this.request("add", key, value),
      delete: (key) => this.request("delete", key),
      get: (key) => this.request("get", key),
      put: (value, key) => this.request("put", key, value),
    };
  }

  request(kind, key, value) {
    const request = new FakeRequest();
    this.requests.push({ kind, key, value, request });
    return request;
  }

  abort(error) {
    this.error = error;
    this.onabort?.();
  }
}

class FakeObjectStoreNames {
  constructor(stores) {
    this.stores = stores;
  }

  contains(name) {
    return this.stores.has(name);
  }
}

class FakeDatabase {
  constructor(factory) {
    this.factory = factory;
    this.stores = new Map();
    this.version = 0;
    this.objectStoreNames = new FakeObjectStoreNames(this.stores);
  }

  createObjectStore(name) {
    if (!this.stores.has(name)) this.stores.set(name, new Map());
  }

  transaction(name, mode) {
    return new FakeTransaction(this, name, mode);
  }

  close() {}
}

class FakeIndexedDatabase {
  constructor() {
    this.database = null;
    this.requestQueue = Promise.resolve();
  }

  open(_name, version) {
    const request = new FakeRequest();
    queueMicrotask(() => {
      const previousVersion = this.database?.version || 0;
      if (!this.database) this.database = new FakeDatabase(this);
      const database = this.database;
      request.result = database;
      if (version > previousVersion) {
        database.version = version;
        request.onupgradeneeded?.({
          oldVersion: previousVersion,
          newVersion: version,
        });
      }
      request.onsuccess?.();
    });
    return request;
  }

  enqueue(transaction) {
    this.requestQueue = this.requestQueue
      .then(() => this.execute(transaction))
      .catch(() => undefined);
  }

  async execute(transaction) {
    const store = transaction.database.stores.get(transaction.storeName);
    if (!store) {
      transaction.abort(new Error("Missing fake object store."));
      return;
    }

    let failure;
    for (const { kind, key, value, request } of transaction.requests) {
      try {
        if (kind === "get") {
          request.result = store.get(key);
        } else if (kind === "add") {
          if (store.has(key)) {
            const error = new Error("Fake key already exists.");
            error.name = "ConstraintError";
            throw error;
          }
          store.set(key, value);
          request.result = key;
        } else if (kind === "put") {
          store.set(key, value);
          request.result = key;
        } else if (kind === "delete") {
          store.delete(key);
          request.result = undefined;
        } else {
          throw new Error("Unsupported fake request.");
        }
        request.onsuccess?.();
      } catch (error) {
        failure = error;
        request.error = error;
        const event = {
          defaultPrevented: false,
          preventDefault() {
            this.defaultPrevented = true;
          },
        };
        request.onerror?.(event);
        transaction.onerror?.(event);
        if (!event.defaultPrevented) break;
        failure = undefined;
      }
    }

    if (failure) transaction.abort(failure);
    else transaction.oncomplete?.();
  }
}

function bookmark(overrides = {}) {
  return {
    id: "bookmark-one",
    type: "server",
    name: "Example",
    address: "Example.COM:9987",
    defaultChannel: "Lobby",
    ...overrides,
  };
}

test("uses a non-persistent memory fallback and preserves write order", async () => {
  const restoreIndexedDb = setIndexedDatabase(undefined);
  try {
    const credentials = await freshModule("memory");
    const entry = bookmark();
    const otherEntry = bookmark({ id: "bookmark-two" });

    const firstSave = credentials.saveBookmarkCredentials(entry, {
      serverPassword: "old-server",
      channelPassword: "old-channel",
    });
    const secondSave = credentials.saveBookmarkCredentials(entry, {
      serverPassword: " secret with spaces ",
      channelPassword: "new-channel",
    });
    assert.deepEqual(await firstSave, { persistent: false });
    assert.deepEqual(await secondSave, { persistent: false });

    assert.deepEqual(await credentials.readBookmarkCredentials(entry), {
      serverPassword: " secret with spaces ",
      channelPassword: "new-channel",
      persistent: false,
    });
    assert.deepEqual(await credentials.readBookmarkCredentials(bookmark({
      address: "example.com:9988",
    })), {
      serverPassword: "",
      channelPassword: "",
      persistent: false,
    });
    assert.deepEqual(await credentials.readBookmarkCredentials(bookmark({
      defaultChannel: "Other",
    })), {
      serverPassword: " secret with spaces ",
      channelPassword: "",
      persistent: false,
    });
    assert.deepEqual(await credentials.readBookmarkCredentials(otherEntry), {
      serverPassword: "",
      channelPassword: "",
      persistent: false,
    });

    await credentials.removeBookmarkCredentials(entry.id);
    assert.deepEqual(await credentials.readBookmarkCredentials(entry), {
      serverPassword: "",
      channelPassword: "",
      persistent: false,
    });
  } finally {
    restoreIndexedDb();
  }
});

test("shares one non-exportable key and binds persistent records", async () => {
  const indexedDb = new FakeIndexedDatabase();
  const restoreIndexedDb = setIndexedDatabase(indexedDb);

  try {
    const firstTab = await freshModule("indexeddb-first");
    const secondTab = await freshModule("indexeddb-second");
    const firstEntry = bookmark({
      id: "persistent-one",
      address: "one.example:9987",
      defaultChannel: "Alpha",
    });
    const secondEntry = bookmark({
      id: "persistent-two",
      address: "two.example:9987",
      defaultChannel: "Beta",
    });

    const [firstSaved, secondSaved] = await Promise.all([
      firstTab.saveBookmarkCredentials(firstEntry, {
        serverPassword: "first-server-secret",
        channelPassword: "first-channel-secret",
      }),
      secondTab.saveBookmarkCredentials(secondEntry, {
        serverPassword: "second-server-secret",
        channelPassword: "second-channel-secret",
      }),
    ]);
    assert.deepEqual(firstSaved, { persistent: true });
    assert.deepEqual(secondSaved, { persistent: true });

    const keyStore = indexedDb.database.stores.get("keys");
    const recordStore = indexedDb.database.stores.get("credentials");
    assert.equal(keyStore.size, 1);
    const storedKey = [...keyStore.values()][0];
    assert.equal(storedKey.extractable, false);

    assert.deepEqual(await secondTab.readBookmarkCredentials(firstEntry), {
      serverPassword: "first-server-secret",
      channelPassword: "first-channel-secret",
      persistent: true,
    });
    assert.deepEqual(await firstTab.readBookmarkCredentials(secondEntry), {
      serverPassword: "second-server-secret",
      channelPassword: "second-channel-secret",
      persistent: true,
    });

    assert.deepEqual(await firstTab.readBookmarkCredentials(bookmark({
      id: firstEntry.id,
      address: "changed.example:9987",
      defaultChannel: firstEntry.defaultChannel,
    })), {
      serverPassword: "",
      channelPassword: "",
      persistent: false,
    });
    assert.deepEqual(await firstTab.readBookmarkCredentials(bookmark({
      id: firstEntry.id,
      address: firstEntry.address,
      defaultChannel: "Changed Channel",
    })), {
      serverPassword: "first-server-secret",
      channelPassword: "",
      persistent: true,
    });

    const duplicate = { ...firstEntry, id: "copy" };
    const copying = firstTab.copyBookmarkCredentials(firstEntry, duplicate);
    const reading = firstTab.readBookmarkCredentials(duplicate);
    await copying;
    assert.deepEqual(await reading, await secondTab.readBookmarkCredentials(firstEntry));
    assert.notDeepEqual(recordStore.get(duplicate.id).serverPassword, recordStore.get(firstEntry.id).serverPassword);
    await firstTab.copyBookmarkCredentials(firstEntry, { ...duplicate, id: "redirected", address: "other.example" });
    assert.equal(recordStore.has("redirected"), false);
    await firstTab.removeBookmarkCredentials(duplicate.id);

    const serializedRecords = JSON.stringify([...recordStore.values()]);
    assert.equal(serializedRecords.includes("first-server-secret"), false);
    assert.equal(serializedRecords.includes("first-channel-secret"), false);
    assert.equal(serializedRecords.includes("second-server-secret"), false);
    assert.equal(serializedRecords.includes("second-channel-secret"), false);

    const damaged = recordStore.get(firstEntry.id);
    damaged.serverPassword.ciphertext[0] ^= 0xff;
    assert.deepEqual(await secondTab.readBookmarkCredentials(firstEntry), {
      serverPassword: "",
      channelPassword: "first-channel-secret",
      persistent: true,
    });

    await firstTab.removeBookmarkCredentials(firstEntry.id);
    assert.equal(recordStore.has(firstEntry.id), false);
    assert.deepEqual(await secondTab.readBookmarkCredentials(firstEntry), {
      serverPassword: "",
      channelPassword: "",
      persistent: false,
    });
  } finally {
    restoreIndexedDb();
  }
});
