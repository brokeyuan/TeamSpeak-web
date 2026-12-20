import assert from "node:assert/strict";
import test from "node:test";

import {
  clientIdentityMatches,
  mergeClientFields,
  mergeClientSnapshot,
  resolveEventMemberIdentity,
} from "../public/js/client-field-merge.js";

const previous = {
  id: "42",
  uid: "stable-client-uid",
  nickname: "QA",
  cid: "1",
};

test("partial client updates preserve a known UID", () => {
  assert.deepEqual(
    mergeClientFields(previous, { id: "42", uid: "", nickname: "QA moved", cid: "2" }),
    {
      id: "42",
      uid: "stable-client-uid",
      nickname: "QA moved",
      cid: "2",
    },
  );
  assert.equal(mergeClientFields(previous, { id: "42", uid: null }).uid, "stable-client-uid");
});

test("client identity matching accepts missing UIDs and rejects replacements", () => {
  assert.equal(clientIdentityMatches(previous, { id: "42" }), true);
  assert.equal(clientIdentityMatches(previous, { id: "42", uid: "" }), true);
  assert.equal(
    clientIdentityMatches(previous, { id: "42", uid: "stable-client-uid" }),
    true,
  );
  assert.equal(clientIdentityMatches(previous, { id: "42", uid: "new-client-uid" }), false);
  assert.equal(clientIdentityMatches(null, previous), false);
});

test("full snapshots merge by client id while replacing a different UID", () => {
  assert.deepEqual(
    mergeClientSnapshot(previous, { id: "42", nickname: "Snapshot", cid: "3" }),
    {
      id: "42",
      uid: "stable-client-uid",
      nickname: "Snapshot",
      cid: "3",
    },
  );
  assert.deepEqual(
    mergeClientSnapshot(previous, {
      id: "42",
      uid: "replacement-uid",
      nickname: "Replacement",
      cid: "4",
    }),
    {
      id: "42",
      uid: "replacement-uid",
      nickname: "Replacement",
      cid: "4",
    },
  );
});

test("event member identity prefers an exact CLID and UID pair", () => {
  const clients = [
    { type: 0, id: "42", uid: "stable-client-uid", nickname: "Exact" },
    { type: 0, id: "77", uid: "stable-client-uid", nickname: "Duplicate UID" },
  ];
  assert.equal(
    resolveEventMemberIdentity(clients, "42", "stable-client-uid")?.nickname,
    "Exact",
  );
});

test("event member identity falls back to a unique current UID", () => {
  const clients = [
    { type: 0, id: "77", uid: "stable-client-uid", nickname: "Reconnected" },
    { type: 1, id: "78", uid: "query-client-uid", nickname: "Query" },
  ];
  assert.equal(
    resolveEventMemberIdentity(clients, "42", "stable-client-uid")?.id,
    "77",
  );
  assert.equal(
    resolveEventMemberIdentity(clients, undefined, "stable-client-uid")?.id,
    "77",
  );
});

test("event member identity does not guess when a UID has multiple clients", () => {
  const clients = [
    { type: 0, id: "77", uid: "stable-client-uid" },
    { type: 0, id: "78", uid: "stable-client-uid" },
  ];
  assert.equal(resolveEventMemberIdentity(clients, "42", "stable-client-uid"), null);
});

test("event member identity rejects a reused CLID with a different UID", () => {
  const clients = [
    { type: 0, id: "42", uid: "replacement-client-uid" },
    { type: 0, id: "77", uid: "stable-client-uid" },
  ];
  assert.equal(
    resolveEventMemberIdentity(clients, "42", "stable-client-uid")?.id,
    "77",
  );
  assert.equal(resolveEventMemberIdentity(clients, "42"), clients[0]);
  assert.equal(resolveEventMemberIdentity(clients, "999"), null);
});
