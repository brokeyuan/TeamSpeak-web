import assert from "node:assert/strict";
import test from "node:test";

import {
  booleanField,
  normalizeClientInfo,
  parseRows,
  tsQueryUnescape,
} from "./ts-query-values.mjs";

// Captured from the isolated fixture: the bridged session reported the plain "/"
// form while ServerQuery reported the escaped form for the same client.
const ISOLATED_UID_WIRE = "5SQHVk3PLT9G3s+5dL\\/VClqPrMo=";
const ISOLATED_UID_DECODED = "5SQHVk3PLT9G3s+5dL/VClqPrMo=";

test("decodes every TeamSpeak escape with a single left-to-right pass", () => {
  assert.equal(tsQueryUnescape("Raw\\sEscape\\sProbe"), "Raw Escape Probe");
  assert.equal(tsQueryUnescape("a\\/b"), "a/b");
  assert.equal(tsQueryUnescape("a\\pb"), "a|b");
  assert.equal(tsQueryUnescape("line\\nbreak\\ttab"), "line\nbreak\ttab");
  // An escaped backslash before an "s" must not turn into a space.
  assert.equal(tsQueryUnescape("literal\\\\slash"), "literal\\slash");
  assert.equal(tsQueryUnescape("tail\\\\s"), "tail\\s");
  assert.equal(tsQueryUnescape("unknown\\qescape"), "unknownqescape");
  assert.equal(tsQueryUnescape("trailing\\"), "trailing\\");
});

test("decodes missing values without throwing", () => {
  assert.equal(tsQueryUnescape(undefined), "");
  assert.equal(tsQueryUnescape(null), "");
  assert.equal(tsQueryUnescape(""), "");
});

test("splits ServerQuery rows without splitting escaped separators", () => {
  assert.deepEqual(parseRows(""), []);
  assert.deepEqual(parseRows(undefined), []);
  assert.deepEqual(
    parseRows("clid=7 cid=1 client_nickname=Member\\sState|clid=8 cid=2 note=a\\pb"),
    [
      { clid: "7", cid: "1", client_nickname: "Member\\sState" },
      { clid: "8", cid: "2", note: "a\\pb" },
    ],
  );
});

test("accepts only the two boolean spellings the server emits", () => {
  assert.equal(booleanField({ client_away: "1" }, "client_away"), true);
  assert.equal(booleanField({ client_away: "true" }, "client_away"), true);
  assert.equal(booleanField({ client_away: "0" }, "client_away"), false);
  assert.equal(booleanField({}, "client_away"), false);
  assert.equal(booleanField(undefined, "client_away"), false);
});

test("normalises a clientinfo row and returns null without a row", () => {
  assert.equal(normalizeClientInfo(null), null);
  assert.deepEqual(
    normalizeClientInfo(parseRows(
      "clid=5090 cid=1 client_database_id=2624 client_nickname=Member\\sState\\sSubject" +
      " client_unique_identifier=" + ISOLATED_UID_WIRE +
      " client_away=1 client_away_message=gone\\sfor\\sa\\/walk client_input_muted=0" +
      " client_output_muted=true client_is_channel_commander=0",
    )[0]),
    {
      clid: 5090,
      cid: "1",
      databaseId: 2624,
      nickname: "Member State Subject",
      uid: ISOLATED_UID_DECODED,
      away: true,
      awayMessage: "gone for a/walk",
      inputMuted: false,
      outputMuted: true,
      inputHardware: false,
      outputHardware: false,
      isPrioritySpeaker: false,
      isChannelCommander: false,
    },
  );
});

test("returns a ServerQuery uid in the same form the bridged session reports", () => {
  // Regression: the escaped "\/" used to be forwarded verbatim as itemAction
  // target.uid, so the server answered "This TeamSpeak item is no longer
  // visible" for roughly every third identity.
  for (const wire of [
    "11xOUrxL73imG27B+fNwVUxjV3k=",
    "0gtIfNLi5ApbwS3vbju9Rp48FBI=",
    "LOZa7XizDsRXzrxpGKw7VW6eXMQ=",
    ISOLATED_UID_WIRE,
  ]) {
    const info = normalizeClientInfo(parseRows(`clid=1 client_unique_identifier=${wire}`)[0]);
    assert.equal(info.uid, tsQueryUnescape(wire));
    assert.equal(/[\\]/.test(info.uid), false);
  }
  assert.equal(
    normalizeClientInfo(parseRows(`clid=1 client_unique_identifier=${ISOLATED_UID_WIRE}`)[0]).uid,
    ISOLATED_UID_DECODED,
  );
  assert.equal(normalizeClientInfo({ clid: "1" }).uid, "");
});

test("falls back to the supplied clid and cid when the row omits them", () => {
  assert.deepEqual(normalizeClientInfo({}, { clid: "42", cid: "9" }), {
    clid: 42,
    cid: "9",
    databaseId: 0,
    nickname: "",
    uid: "",
    away: false,
    awayMessage: "",
    inputMuted: false,
    outputMuted: false,
    inputHardware: false,
    outputHardware: false,
    isPrioritySpeaker: false,
    isChannelCommander: false,
  });
});
