import assert from "node:assert/strict";
import test from "node:test";
import {
  parseTalkStatusPacket,
  TALK_STATUS,
  type TalkStatusEvent,
} from "./talk-status.js";

function packet(text: string): Uint8Array {
  return Buffer.from(text);
}

test("parses all TS3 talk states and optional received-whisper state", () => {
  assert.deepEqual(parseTalkStatusPacket(packet(
    "notifytalkstatuschange clid=7 status=1 isreceivedwhisper=0",
  )), [{
    clid: 7,
    status: TALK_STATUS.TALKING,
    talking: true,
    isReceivedWhisper: false,
  }]);

  assert.deepEqual(parseTalkStatusPacket(packet(
    "notifytalkstatuschange clid=8 status=0",
  )), [{
    clid: 8,
    status: TALK_STATUS.NOT_TALKING,
    talking: false,
  }]);

  assert.deepEqual(parseTalkStatusPacket(packet(
    "notifytalkstatuschange clid=9 status=2 isreceivedwhisper=1",
  )), [{
    clid: 9,
    status: TALK_STATUS.TALKING_WHILE_DISABLED,
    talking: false,
    isReceivedWhisper: true,
  }]);
});

test("parses bounded multi-command packets and preserves their order", () => {
  const events = parseTalkStatusPacket(packet([
    "notifytalkstatuschange clid=11 status=1",
    "notifyclientmoved clid=11 cid=2",
    "notifytalkstatuschange clid=12 status=0|notifytalkstatuschange clid=13 status=1",
  ].join("\0")));

  assert.deepEqual(events.map((event: TalkStatusEvent) => event.clid), [11, 12, 13]);
  assert.deepEqual(events.map((event: TalkStatusEvent) => event.status), [1, 0, 1]);
});

test("accepts CRLF and CR line endings", () => {
  assert.deepEqual(parseTalkStatusPacket(packet(
    "notifytalkstatuschange clid=20 status=1\r\nnotifytalkstatuschange clid=21 status=0\r",
  )).map(event => event.clid), [20, 21]);
});

test("rejects malformed, incomplete, duplicate, and out-of-range fields", () => {
  const invalid = [
    "notifytalkstatuschange clid=7",
    "notifytalkstatuschange status=1",
    "notifytalkstatuschange clid=7 status=3",
    "notifytalkstatuschange clid=-1 status=1",
    "notifytalkstatuschange clid=65536 status=1",
    "notifytalkstatuschange clid=7 clid=8 status=1",
    "notifytalkstatuschange clid=7 status=1 status=0",
    "notifytalkstatuschange clid=7 status=1 isreceivedwhisper=2",
    "notifytalkstatuschange clid=7 status=1 isreceivedwhisper=0 isreceivedwhisper=1",
    "notifytalkstatuschange clid=7 status=1 trailing",
  ];

  for (const command of invalid) {
    assert.deepEqual(parseTalkStatusPacket(packet(command)), [], command);
  }
});

test("ignores unrelated packets and oversize input", () => {
  assert.deepEqual(parseTalkStatusPacket(packet("notifyclientmoved clid=7 cid=2")), []);
  assert.deepEqual(parseTalkStatusPacket(new Uint8Array(64 * 1024 + 1)), []);
});
