import assert from "node:assert/strict";
import test from "node:test";
import {
  CHANNEL_JOIN_FAILURE,
  classifyChannelJoinFailure,
} from "../public/js/channel-join-result.js";

test("classifies the native channel join failure codes", () => {
  assert.deepEqual(
    classifyChannelJoinFailure({ code: 781, reason: "password required" }),
    { kind: CHANNEL_JOIN_FAILURE.password, code: 781 },
  );
  assert.deepEqual(
    classifyChannelJoinFailure({ code: 777, reason: "full" }),
    { kind: CHANNEL_JOIN_FAILURE.capacity, code: 777 },
  );
  assert.deepEqual(
    classifyChannelJoinFailure({ code: 778, reason: "family full" }),
    { kind: CHANNEL_JOIN_FAILURE.capacity, code: 778 },
  );
  assert.deepEqual(
    classifyChannelJoinFailure({ code: 2568, reason: "insufficient permissions" }),
    { kind: CHANNEL_JOIN_FAILURE.silent, code: 2568 },
  );
  assert.deepEqual(
    classifyChannelJoinFailure({ code: 1541, reason: "invalid channel" }),
    { kind: CHANNEL_JOIN_FAILURE.error, code: 1541 },
  );
});

test("uses legacy text only when an older bridge omits the numeric code", () => {
  assert.equal(
    classifyChannelJoinFailure({ reason: "invalid channel password" }).kind,
    CHANNEL_JOIN_FAILURE.password,
  );
  assert.equal(
    classifyChannelJoinFailure({ reason: "channel is full (id=778)" }).kind,
    CHANNEL_JOIN_FAILURE.capacity,
  );
  assert.equal(
    classifyChannelJoinFailure({ reason: "insufficient permissions (2568)" }).kind,
    CHANNEL_JOIN_FAILURE.silent,
  );
  assert.equal(
    classifyChannelJoinFailure({ reason: "unknown failure" }).kind,
    CHANNEL_JOIN_FAILURE.error,
  );
});

test("does not let a password hint override an explicit non-password error", () => {
  assert.deepEqual(
    classifyChannelJoinFailure({
      code: 1541,
      passwordRequired: true,
      reason: "invalid channel",
    }),
    { kind: CHANNEL_JOIN_FAILURE.error, code: 1541 },
  );
});
