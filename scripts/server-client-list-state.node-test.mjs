import assert from "node:assert/strict";
import test from "node:test";
import {
  clientListCopyText,
  clientListHasHomebase,
  clientListOffsetAfterLimitChange,
  clientListPageLabel,
} from "../public/js/server-client-list-state.js";

test("recreates the original page-size offset calculation", () => {
  assert.equal(clientListOffsetAfterLimitChange(75, 25, 50, 200), 50);
  assert.equal(clientListOffsetAfterLimitChange(175, 25, 100, 200), 0);
  assert.equal(clientListOffsetAfterLimitChange(100, 100, 50, 200), 100);
  assert.equal(clientListOffsetAfterLimitChange(0, 50, 100, 50), 0);
  assert.equal(clientListOffsetAfterLimitChange(50, 50, 100, 200), 0);
});

test("formats the native pagination range", () => {
  assert.deepEqual(clientListPageLabel(25, 25, 52), { start: 26, end: 50, total: 52 });
  assert.deepEqual(clientListPageLabel(50, 25, 52), { start: 51, end: 52, total: 52 });
  assert.deepEqual(clientListPageLabel(0, 25, 0), { start: 0, end: 0, total: 0 });
});

test("uses the authoritative Homebase membership without inferring it from a timestamp", () => {
  assert.equal(clientListHasHomebase({ homebaseMember: true }), true);
  assert.equal(clientListHasHomebase({ homebaseMember: false, homebaseSince: 4 }), false);
  assert.equal(clientListHasHomebase({ isHomebase: true }), false);
  assert.equal(clientListHasHomebase(undefined), false);
});

test("copies the native client information section", () => {
  const result = clientListCopyText({
    lastNickname: "Fixture",
    uid: "fixture-uid",
    ip: "fixture-address",
    created: 1,
    lastConnected: 2,
    totalConnections: 3,
    homebaseSince: 4,
  }, {
    nickname: "Nickname",
    uid: "UID",
    ip: "IP",
    firstConnected: "First Connection",
    lastConnected: "Last connection",
    homebase: "Homebase since",
    totalConnections: "Total Connections",
    formatDate: value => `date:${value}`,
  });
  assert.equal(result, [
    "Nickname: Fixture",
    "UID: fixture-uid",
    "IP: fixture-address",
    "First Connection: date:1",
    "Last connection: date:2",
    "Homebase since: date:4",
    "Total Connections: 3",
  ].join("\n"));
});
