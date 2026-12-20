import assert from "node:assert/strict";
import test from "node:test";
import {
  BOOKMARK_STORAGE_KEY,
  bookmarksForIdentity,
  normalizeBookmarkStore,
  readBookmarkStore,
  writeBookmarkStore,
} from "../public/js/identity-bookmarks.js";

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
}

test("bookmark normalization keeps legacy entries and drops invalid rows", () => {
  const store = normalizeBookmarkStore({
    alpha: [
      { id: "1", name: "Lobby" },
      { id: 2, name: "  Project Room  ", identityId: "  identity-active  " },
      { id: "", name: "Invalid" },
      { id: "2", name: "Duplicate" },
    ],
    beta: [
      { id: "9", name: "Beta room", identityUuid: "identity-other" },
    ],
    invalid: "not-an-array",
  });
  assert.deepEqual(store, {
    alpha: [
      { id: "1", name: "Lobby" },
      { id: "2", name: "Project Room", identityId: "identity-active" },
    ],
    beta: [
      { id: "9", name: "Beta room", identityId: "identity-other" },
    ],
  });
});

test("storage read and write accept legacy bookmark JSON", () => {
  const storage = memoryStorage({
    [BOOKMARK_STORAGE_KEY]: JSON.stringify({
      server: [{ id: "3", name: "Legacy room" }],
    }),
  });
  assert.deepEqual(readBookmarkStore(storage), {
    server: [{ id: "3", name: "Legacy room" }],
  });
  assert.equal(writeBookmarkStore({
    server: [{
      id: "4",
      name: "Bound room",
      identityId: "identity-active",
    }],
  }, storage), true);
  assert.deepEqual(readBookmarkStore(storage), {
    server: [{
      id: "4",
      name: "Bound room",
      identityId: "identity-active",
    }],
  });
});

test("a regular identity only receives explicitly bound bookmarks", () => {
  const result = bookmarksForIdentity({
    alpha: [
      { id: "1", name: "Legacy" },
      { id: "2", name: "Mine", identityId: "identity-active" },
      { id: "3", name: "Other", identityId: "identity-other" },
    ],
  }, {
    uuid: "identity-active",
    isDefault: false,
  });
  assert.deepEqual(result.map(bookmark => ({
    id: bookmark.id,
    explicit: bookmark.explicit,
  })), [{ id: "2", explicit: true }]);
});

test("the default identity includes matching and unbound legacy bookmarks", () => {
  const result = bookmarksForIdentity({
    alpha: [
      { id: "1", name: "Legacy" },
      { id: "2", name: "Mine", identityId: "identity-default" },
      { id: "3", name: "Other", identityId: "identity-other" },
    ],
  }, {
    uuid: "identity-default",
    isDefault: true,
  });
  assert.deepEqual(result.map(bookmark => ({
    id: bookmark.id,
    explicit: bookmark.explicit,
  })), [
    { id: "1", explicit: false },
    { id: "2", explicit: true },
  ]);
});

test("bookmarks from different servers remain distinct while duplicates collapse", () => {
  const result = bookmarksForIdentity({
    alpha: [
      { id: "1", name: "Alpha lobby", identityId: "identity-active" },
      { id: "1", name: "Duplicate alpha", identityId: "identity-active" },
    ],
    beta: [
      { id: "1", name: "Beta lobby", identityId: "identity-active" },
    ],
  }, {
    uuid: "identity-active",
    isDefault: false,
  });
  assert.deepEqual(result.map(bookmark => bookmark.name), [
    "Alpha lobby",
    "Beta lobby",
  ]);
});
