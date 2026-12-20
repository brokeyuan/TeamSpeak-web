import assert from "node:assert/strict";
import test from "node:test";
import { Client, generateIdentity } from "@honeybbq/teamspeak-client";
import { ConnectionQueue } from "./connection-queue.js";
import type { ServerMessage } from "./protocol.js";
import { Session } from "./session.js";

async function useInitialSlots(queue: ConnectionQueue) {
  for (let index = 0; index < 3; index++) {
    await queue.wait(new AbortController().signal, () => assert.fail("unexpected wait"));
  }
}

test("locked gateway paces bursts and moves listeners forward on cancellation", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const queue = new ConnectionQueue();
  await useInitialSlots(queue);
  const positions: number[][] = [[], [], []];
  const callers = positions.map(() => new AbortController());
  const waits = callers.map((caller, index) =>
    queue.wait(caller.signal, position => positions[index].push(position)));
  assert.deepEqual(positions, [[1], [2], [3]]);
  callers[1].abort();
  await waits[1];
  t.mock.timers.tick(10_499);
  assert.deepEqual(positions, [[1], [2], [3, 2]]);
  t.mock.timers.tick(1);
  await waits[0];
  assert.deepEqual(positions, [[1, 0], [2], [3, 2, 1]]);
  t.mock.timers.tick(10_500);
  await waits[2];
  assert.deepEqual(positions[2], [3, 2, 1, 0]);
  for (let i = 0; i < 3; i++) t.mock.timers.tick(10_500);
  await useInitialSlots(queue);
});

test("closing or replacing a queued session cancels its previous TS3 handshake", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const queue = new ConnectionQueue();
  await useInitialSlots(queue);
  const replies: ServerMessage[] = [];
  const session = new Session({
    sendJson: message => replies.push(message),
    sendBinary() {},
    close() {},
  }, "127.0.0.1:19985", queue);
  const connect = t.mock.method(Client.prototype, "connect", async () => {});
  const join = () => session.handleMessage({
    type: "connect", addr: "", nickname: "Waiting QA", identity: generateIdentity(0).toString(),
  });
  const first = join();
  await new Promise(resolve => setImmediate(resolve));
  const replacement = join();
  await first;
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(replies, [
    { type: "connectionQueue", position: 1 },
    { type: "connectionQueue", position: 1 },
  ]);
  session.close();
  await replacement;
  t.mock.timers.tick(10_500);
  assert.equal(connect.mock.callCount(), 0);
  assert.equal(replies.length, 2);
});
