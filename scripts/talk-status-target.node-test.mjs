import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const mainSource = await readFile(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);
const functionSource = mainSource.match(
  /function talkStatusTarget\(msg, currentState = state\) \{[\s\S]*?\n\}/,
)?.[0];

assert.ok(functionSource, "talkStatusTarget must remain available in main.js");

const context = {};
vm.runInNewContext(
  `${functionSource}\nglobalThis.talkStatusTarget = talkStatusTarget;`,
  context,
  { filename: "main.js:talkStatusTarget" },
);

const talkStatusTarget = context.talkStatusTarget;
const currentState = {
  connected: true,
  generation: 4,
  clients: [
    { id: 7, uid: "target-uid", nickname: "Talker" },
    { id: 8, uid: "other-uid", nickname: "Other" },
  ],
};
const valid = {
  clid: 7,
  uid: "target-uid",
  status: 1,
  talking: true,
  generation: 4,
};

test("resolves only the member whose client ID and UID both match", () => {
  assert.equal(talkStatusTarget(valid, currentState)?.nickname, "Talker");
  assert.equal(talkStatusTarget({ ...valid, uid: "other-uid" }, currentState), null);
  assert.equal(talkStatusTarget({ ...valid, clid: 8 }, currentState), null);
});

test("rejects stale generations and disconnected state", () => {
  assert.equal(talkStatusTarget({ ...valid, generation: 3 }, currentState), null);
  assert.equal(talkStatusTarget(valid, { ...currentState, connected: false }), null);
  assert.equal(talkStatusTarget({ ...valid, generation: 0 }, currentState), null);
});

test("accepts only bounded, internally consistent talk status fields", () => {
  for (const status of [0, 1, 2]) {
    assert.equal(
      talkStatusTarget({ ...valid, status, talking: status === 1 }, currentState)?.id,
      7,
    );
  }
  assert.equal(talkStatusTarget({ ...valid, status: 3 }, currentState), null);
  assert.equal(talkStatusTarget({ ...valid, talking: false }, currentState), null);
  assert.equal(talkStatusTarget({ ...valid, clid: 0 }, currentState), null);
  assert.equal(talkStatusTarget({ ...valid, clid: 65_536 }, currentState), null);
  assert.equal(talkStatusTarget({ ...valid, uid: "" }, currentState), null);
  assert.equal(
    talkStatusTarget({ ...valid, isReceivedWhisper: "false" }, currentState),
    null,
  );
  assert.equal(
    talkStatusTarget({ ...valid, isReceivedWhisper: true }, currentState)?.id,
    7,
  );
  assert.equal(
    talkStatusTarget({ ...valid, isReceivedWhisper: false }, currentState)?.id,
    7,
  );
});
