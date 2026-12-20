import assert from "node:assert/strict";
import test from "node:test";

import {
  activeIdentity,
  IDENTITY_STORE_KEY,
  identityRecordUuid,
  LEGACY_IDENTITY_STORAGE_KEY,
  parseIdentityStore,
  readIdentityStore,
  removeIdentity,
  selectIdentity,
  setDefaultIdentity,
  sortIdentitiesForPicker,
  updateIdentity,
  upsertIdentity,
  writeIdentityStore,
} from "../public/js/identity-store.js";

function memoryStorage(values = {}) {
  const data = new Map(Object.entries(values));
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
    data,
  };
}

test("migrates the legacy private identity without exposing it as metadata", () => {
  const storage = memoryStorage({ [LEGACY_IDENTITY_STORAGE_KEY]: "legacy-secret" });
  const store = readIdentityStore(storage);
  assert.equal(store.identities.length, 1);
  assert.equal(store.identities[0].identity, "legacy-secret");
  assert.equal(store.identities[0].uuid, identityRecordUuid("legacy-secret"));
  assert.equal(activeIdentity(store)?.identity, "legacy-secret");
});

test("adds, updates, selects, defaults and removes identities deterministically", () => {
  let store = parseIdentityStore("");
  store = upsertIdentity(store, {
    identity: "first-secret",
    name: "Alpha",
    quality: 8,
  }, { select: true });
  store = upsertIdentity(store, {
    identity: "second-secret",
    name: "Beta",
    isDefault: false,
  }, { select: true });
  assert.equal(store.identities.length, 2);
  const alpha = store.identities.find(record => record.name === "Alpha");
  const beta = activeIdentity(store);
  assert.equal(beta?.name, "Beta");
  store = setDefaultIdentity(store, alpha.uuid);
  assert.equal(store.identities.find(record => record.uuid === alpha.uuid)?.isDefault, true);
  store = updateIdentity(store, beta.uuid, {
    nickname: "Bee",
    phoneticNickname: "bee",
    quality: 12,
  });
  assert.equal(activeIdentity(store)?.quality, 12);
  store = selectIdentity(store, alpha.uuid);
  assert.equal(activeIdentity(store)?.name, "Alpha");
  store = removeIdentity(store, alpha.uuid);
  assert.equal(store.identities.length, 1);
  assert.equal(activeIdentity(store)?.name, "Beta");
  assert.equal(activeIdentity(store)?.isDefault, true);
});

test("keeps the last identity and sanitizes malformed persisted records", () => {
  const store = parseIdentityStore(JSON.stringify({
    version: 99,
    activeUuid: "missing",
    identities: [
      null,
      { identity: "  one  ", name: "\u0000Name\u001f", quality: 300 },
      { identity: "" },
    ],
  }));
  assert.equal(store.identities.length, 1);
  assert.equal(store.identities[0].identity, "one");
  assert.equal(store.identities[0].name, "Name");
  assert.equal(store.identities[0].quality, 0);
  assert.equal(removeIdentity(store, store.identities[0].uuid).identities.length, 1);
});

test("writes an active compatibility identity and sorts the active row first", () => {
  const storage = memoryStorage();
  let store = parseIdentityStore("");
  store = upsertIdentity(store, { identity: "zeta-secret", name: "Zeta" }, { select: true });
  store = upsertIdentity(store, { identity: "alpha-secret", name: "Alpha" }, { select: true });
  store = selectIdentity(store, store.identities[1].uuid);
  store = writeIdentityStore(storage, store);
  assert.equal(storage.getItem(LEGACY_IDENTITY_STORAGE_KEY), "alpha-secret");
  assert.ok(storage.getItem(IDENTITY_STORE_KEY));
  assert.deepEqual(
    sortIdentitiesForPicker(store).map(record => record.name),
    ["Alpha", "Zeta"],
  );
});

test("keeps an explicit non-first default across serialization", () => {
  let store = parseIdentityStore("");
  store = upsertIdentity(store, { identity: "alpha-secret", name: "Alpha" });
  store = upsertIdentity(store, { identity: "beta-secret", name: "Beta" });
  const beta = store.identities.find(record => record.name === "Beta");
  store = setDefaultIdentity(store, beta.uuid);
  const reparsed = parseIdentityStore(JSON.stringify(store));
  assert.equal(
    reparsed.identities.find(record => record.isDefault)?.name,
    "Beta",
  );
});

test("matches identity updates by private identity without changing selection", () => {
  let store = parseIdentityStore("");
  store = upsertIdentity(store, {
    uuid: "wrong-uuid",
    identity: "alpha-secret",
    name: "Alpha",
  }, { select: true });
  store = upsertIdentity(store, {
    uuid: "unrelated-uuid",
    identity: "beta-secret",
    name: "Beta",
  }, { select: true });
  const activeBefore = activeIdentity(store)?.uuid;
  store = upsertIdentity(store, {
    uuid: "still-wrong",
    identity: "alpha-secret",
    uid: "alpha-uid",
    quality: 23,
  });
  assert.equal(store.identities.length, 2);
  assert.equal(activeIdentity(store)?.uuid, activeBefore);
  assert.equal(
    store.identities.find(record => record.identity === "alpha-secret")?.uid,
    "alpha-uid",
  );
});
