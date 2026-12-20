import assert from "node:assert/strict";
import test from "node:test";
import {
  WAIVED_BLOCKER_CODES,
  blockingBlockersFor,
  memberStateParityFailures,
} from "./member-state-parity.mjs";

const parity = (kinds, extra = {}) => ({
  writableEntry: "setAway",
  original: { captured: true },
  diff: {
    available: true,
    statusRows: {
      webKinds: [...kinds],
      originalKinds: [...kinds],
      expectedKindsPresentInOriginal: true,
      webCount: kinds.length,
      originalCount: kinds.length,
    },
  },
  ...extra,
});

test("matching writable transitions pass the parity gate", () => {
  assert.deepEqual(memberStateParityFailures([
    parity(["away"]),
    parity([]),
    parity(["inputMuted"]),
  ]), []);
});

test("non-writable transitions are ignored by the parity gate", () => {
  assert.deepEqual(memberStateParityFailures([
    { writableEntry: null, original: { captured: false }, diff: { available: false } },
    { stateId: "priority-speaker-blocked", blocker: { code: "priority-speaker-no-writable-entry" } },
  ]), []);
});

test("original capture, availability, expected kinds, counts and kinds must match", () => {
  const cases = [
    parity(["away"], { original: { captured: false } }),
    parity(["away"], { diff: { available: false, statusRows: { webKinds: ["away"], originalKinds: [], expectedKindsPresentInOriginal: true, webCount: 1, originalCount: 0 } } }),
    parity(["away"], { diff: { available: true, statusRows: { webKinds: ["away"], originalKinds: ["away"], expectedKindsPresentInOriginal: false, webCount: 1, originalCount: 1 } } }),
    parity(["away"], { diff: { available: true, statusRows: { webKinds: ["away"], originalKinds: ["away"], expectedKindsPresentInOriginal: true, webCount: 1, originalCount: 0 } } }),
    parity([], { diff: { available: true, statusRows: { webKinds: [], originalKinds: ["away"], expectedKindsPresentInOriginal: true, webCount: 0, originalCount: 1 } } }),
    parity(["away"], { diff: { available: true, statusRows: { webKinds: ["away"], originalKinds: ["inputMuted"], expectedKindsPresentInOriginal: true, webCount: 1, originalCount: 1 } } }),
  ];
  assert.equal(memberStateParityFailures(cases).length, cases.length);
  assert.deepEqual(
    memberStateParityFailures([parity(["away"]), ...cases]).map(item => item.stateId ?? "unnamed").slice(0, 1),
    ["unnamed"],
  );
});

test("priority speaker stays recorded but is not a blocking blocker", () => {
  assert.ok(WAIVED_BLOCKER_CODES.has("priority-speaker-no-writable-entry"));
  assert.deepEqual(blockingBlockersFor([
    { code: "priority-speaker-no-writable-entry" },
    { code: "member-state-parity-missing" },
  ]), [{ code: "member-state-parity-missing" }]);
  assert.deepEqual(blockingBlockersFor([]), []);
});
