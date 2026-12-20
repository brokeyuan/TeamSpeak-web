import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const projectUrl = new URL("../public/js/", import.meta.url);
const directorySource = await readFile(
  new URL("directory-server-bookmarks.js", projectUrl),
  "utf8",
);
const directoryModuleUrl = `data:text/javascript;base64,${
  Buffer.from(directorySource).toString("base64")
}`;

const restoreSource = await readFile(
  new URL("restore-bookmarks.js", projectUrl),
  "utf8",
);
const linkedRestoreSource = restoreSource.replace(
  '"./directory-server-bookmarks.js"',
  JSON.stringify(directoryModuleUrl),
);
const restoreModuleUrl = `data:text/javascript;base64,${
  Buffer.from(linkedRestoreSource).toString("base64")
}`;
const { readOpenBookmarks, saveOpenBookmarks } = await import(
  restoreModuleUrl
);

const STORAGE_KEY = "tsweb_restore_bookmark_v1";

class MemoryStorage {
  constructor(value = null) {
    this.value = value;
    this.getCalls = 0;
    this.setCalls = 0;
    this.removeCalls = 0;
  }

  getItem(key) {
    this.getCalls += 1;
    return key === STORAGE_KEY ? this.value : null;
  }

  setItem(key, value) {
    this.setCalls += 1;
    if (key === STORAGE_KEY) this.value = String(value);
  }

  removeItem(key) {
    this.removeCalls += 1;
    if (key === STORAGE_KEY) this.value = null;
  }
}

function server(id, address, autoConnect = true) {
  return {
    id,
    type: "server",
    parentId: "",
    name: id,
    address,
    autoConnect,
  };
}

const alpha = server("alpha", "alpha.example.com:9987");
const beta = server("beta", "beta.example.com:9987");
const gamma = server("gamma", "gamma.example.com:9987");

const bookmarks = [
  alpha,
  beta,
  gamma,
  server("no-auto", "no-auto.example.com:9987", false),
  server("bad-address", "https://invalid.example.com:9987"),
  {
    id: "folder",
    type: "folder",
    parentId: "",
    name: "Folder",
  },
];

test("legacy single bookmark restores with active defaulting to last", () => {
  const storage = new MemoryStorage(JSON.stringify({
    bookmarkId: "alpha",
    address: "alpha.example.com:9987",
    password: "must-not-be-read",
  }));

  const result = readOpenBookmarks(bookmarks, storage);
  assert.deepEqual(result, [{ bookmark: alpha, active: true }]);
});

test("single active save keeps the legacy shape and filters fields", () => {
  const storage = new MemoryStorage();
  saveOpenBookmarks([{
    bookmarkId: "alpha",
    address: " alpha.example.com:9987 ",
    active: true,
    password: "ignored",
    privateKey: "ignored",
  }], storage);

  assert.equal(storage.setCalls, 1);
  assert.deepEqual(JSON.parse(storage.value), {
    bookmarkId: "alpha",
    address: "alpha.example.com:9987",
  });
});

test("multiple bookmarks use an ordered versioned whitelist", () => {
  const storage = new MemoryStorage();
  saveOpenBookmarks([
    {
      bookmarkId: "alpha",
      address: "alpha.example.com:9987",
      active: false,
      password: "ignored",
    },
    {
      bookmarkId: "beta",
      address: "beta.example.com:9987",
      active: true,
      privateKey: "ignored",
    },
    {
      bookmarkId: "alpha",
      address: "alpha.example.com:9987",
      active: true,
      token: "ignored",
    },
    {
      bookmarkId: "",
      address: "invalid.example.com:9987",
      active: true,
    },
    {
      bookmarkId: "bad",
      address: "https://invalid.example.com:9987",
      active: true,
    },
    {
      bookmarkId: "gamma",
      address: "gamma.example.com:9987",
      active: false,
    },
  ], storage);

  assert.deepEqual(JSON.parse(storage.value), {
    version: 2,
    bookmarks: [
      {
        bookmarkId: "alpha",
        address: "alpha.example.com:9987",
        active: true,
      },
      {
        bookmarkId: "beta",
        address: "beta.example.com:9987",
        active: true,
      },
      {
        bookmarkId: "gamma",
        address: "gamma.example.com:9987",
        active: false,
      },
    ],
  });
  assert.deepEqual(
    readOpenBookmarks(bookmarks, storage).map(({ bookmark, active }) => [
      bookmark.id,
      active,
    ]),
    [["alpha", true], ["beta", true], ["gamma", false]],
  );
});

test("missing active marks the last matching bookmark active", () => {
  const storage = new MemoryStorage(JSON.stringify({
    version: 2,
    bookmarks: [
      { bookmarkId: "alpha", address: "alpha.example.com:9987" },
      { bookmarkId: "missing", address: "missing.example.com:9987" },
      { bookmarkId: "beta", address: "beta.example.com:9987" },
    ],
  }));

  assert.deepEqual(
    readOpenBookmarks(bookmarks, storage).map(({ bookmark, active }) => [
      bookmark.id,
      active,
    ]),
    [["alpha", false], ["beta", true]],
  );

  const saved = new MemoryStorage();
  saveOpenBookmarks([
    { bookmarkId: "alpha", address: "alpha.example.com:9987" },
    { bookmarkId: "beta", address: "beta.example.com:9987" },
  ], saved);
  assert.deepEqual(
    JSON.parse(saved.value).bookmarks.map(({ active }) => active),
    [false, true],
  );

  const single = new MemoryStorage();
  saveOpenBookmarks([{
    bookmarkId: "alpha",
    address: "alpha.example.com:9987",
  }], single);
  assert.deepEqual(JSON.parse(single.value), {
    bookmarkId: "alpha",
    address: "alpha.example.com:9987",
  });
});

test("single inactive bookmark remains inactive", () => {
  const storage = new MemoryStorage();
  saveOpenBookmarks([{
    bookmarkId: "alpha",
    address: "alpha.example.com:9987",
    active: false,
  }], storage);

  assert.equal(JSON.parse(storage.value).version, 2);
  assert.deepEqual(
    readOpenBookmarks(bookmarks, storage).map(({ active }) => active),
    [false],
  );
});

test("read enforces server type, exact address, auto-connect and address validity", () => {
  const storage = new MemoryStorage(JSON.stringify({
    version: 2,
    bookmarks: [
      {
        bookmarkId: "alpha",
        address: "ALPHA.EXAMPLE.COM:9987",
        active: true,
      },
      {
        bookmarkId: "no-auto",
        address: "no-auto.example.com:9987",
        active: true,
      },
      {
        bookmarkId: "bad-address",
        address: "https://invalid.example.com:9987",
        active: true,
      },
      {
        bookmarkId: "folder",
        address: "folder.example.com:9987",
        active: true,
      },
      {
        bookmarkId: "beta",
        address: " beta.example.com:9987 ",
        active: true,
      },
      {
        bookmarkId: "gamma",
        address: "gamma.example.com:9987",
        active: true,
      },
    ],
  }));

  assert.deepEqual(
    readOpenBookmarks(bookmarks, storage).map(({ bookmark }) => bookmark.id),
    ["gamma"],
  );
});

test("empty or wholly invalid saves clear the stored bookmark", () => {
  const storage = new MemoryStorage("previous");
  saveOpenBookmarks([], storage);
  assert.equal(storage.removeCalls, 1);
  assert.equal(storage.value, null);

  storage.value = "previous";
  saveOpenBookmarks([
    { bookmarkId: "", address: "alpha.example.com:9987", active: true },
    { bookmarkId: "alpha", address: "", active: true },
  ], storage);
  assert.equal(storage.removeCalls, 2);
  assert.equal(storage.value, null);
});

test("storage access and malformed values are tolerated", () => {
  assert.deepEqual(readOpenBookmarks(bookmarks, {}), []);
  assert.deepEqual(readOpenBookmarks(bookmarks, {
    getItem() {
      throw new Error("blocked");
    },
  }), []);

  const malformed = new MemoryStorage("{broken-json");
  assert.deepEqual(readOpenBookmarks(bookmarks, malformed), []);

  saveOpenBookmarks([{
    bookmarkId: "alpha",
    address: "alpha.example.com:9987",
    active: true,
  }], {
    setItem() {
      throw new Error("quota");
    },
  });
  saveOpenBookmarks([], {
    removeItem() {
      throw new Error("blocked");
    },
  });
});

test("bookmark and storage capacities are bounded", () => {
  const storage = new MemoryStorage();
  const sessions = Array.from({ length: 100 }, (_, index) => ({
    bookmarkId: `server-${index}`,
    address: `server-${index}.example.com:9987`,
    active: index === 99,
  }));
  saveOpenBookmarks(sessions, storage);

  const payload = JSON.parse(storage.value);
  assert.equal(payload.version, 2);
  assert.equal(payload.bookmarks.length, 32);
  assert.equal(storage.value.length <= 64 * 1024, true);

  const oversized = new MemoryStorage("x".repeat((64 * 1024) + 1));
  assert.deepEqual(readOpenBookmarks(bookmarks, oversized), []);
});
