import assert from "node:assert/strict";
import test from "node:test";

import { OpusSequenceReorderBuffer } from "../public/js/opus-reorder-buffer.js";
import { BrowserOpusCodec } from "../public/js/opus.js";

function createClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimeoutFn(callback, delay) {
      const id = nextId++;
      timers.set(id, { at: now + delay, callback });
      return id;
    },
    clearTimeoutFn(id) {
      timers.delete(id);
    },
    advance(ms) {
      now += ms;
      while (true) {
        let due = null;
        for (const [id, timer] of timers) {
          if (timer.at > now) continue;
          if (
            due === null ||
            timer.at < due.timer.at ||
            (timer.at === due.timer.at && id < due.id)
          ) {
            due = { id, timer };
          }
        }
        if (due === null) break;
        timers.delete(due.id);
        due.timer.callback();
      }
    },
    get pending() {
      return timers.size;
    },
  };
}

function createBuffer(clock, overrides = {}) {
  const delivered = [];
  const buffer = new OpusSequenceReorderBuffer({
    onReady: items => delivered.push(items.map(item => item.sequence)),
    setTimeoutFn: clock.setTimeoutFn,
    clearTimeoutFn: clock.clearTimeoutFn,
    ...overrides,
  });
  return { buffer, delivered };
}

function item(sequence) {
  return { sequence };
}

test("reorder buffer passes in-order packets immediately across uint32 wrap", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  for (const sequence of [0xfffffffe, 0xffffffff, 0, 1]) {
    buffer.push(1, sequence, item(sequence));
  }
  assert.deepEqual(delivered, [
    [0xfffffffe],
    [0xffffffff],
    [0],
    [1],
  ]);
  assert.equal(clock.pending, 0);
});

test("reorder buffer holds a future packet until the missing frame arrives", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  buffer.push(1, 1, item(1));
  buffer.push(1, 3, item(3));
  assert.deepEqual(delivered, [[1]]);
  assert.equal(clock.pending, 1);
  buffer.push(1, 2, item(2));
  buffer.push(1, 4, item(4));
  assert.deepEqual(delivered, [[1], [2, 3], [4]]);
  assert.equal(clock.pending, 0);
  clock.advance(100);
  assert.deepEqual(delivered, [[1], [2, 3], [4]]);
});

test("reorder buffer releases a missing gap once at the deadline and drops late frames", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  buffer.push(1, 1, item(1));
  buffer.push(1, 3, item(3));
  clock.advance(39);
  assert.deepEqual(delivered, [[1]]);
  clock.advance(1);
  assert.deepEqual(delivered, [[1], [3]]);
  buffer.push(1, 2, item(2));
  buffer.push(1, 3, item(3));
  buffer.push(1, 4, item(4));
  assert.deepEqual(delivered, [[1], [3], [4]]);
  clock.advance(100);
  assert.deepEqual(delivered, [[1], [3], [4]]);
});

test("reorder buffer sorts multiple buffered frames on timeout", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  buffer.push(1, 1, item(1));
  buffer.push(1, 4, item(4));
  buffer.push(1, 6, item(6));
  buffer.push(1, 5, item(5));
  clock.advance(40);
  assert.deepEqual(delivered, [[1], [4, 5, 6]]);
});

test("reorder buffer bounds pending packets and far gaps without dropping frames", () => {
  const clock = createClock();
  const bounded = createBuffer(clock, { maxPendingPackets: 2, maxGap: 4 });
  bounded.buffer.push(1, 1, item(1));
  bounded.buffer.push(1, 3, item(3));
  bounded.buffer.push(1, 4, item(4));
  bounded.buffer.push(1, 3, item(3));
  assert.equal(clock.pending, 1);
  bounded.buffer.push(1, 5, item(5));
  assert.deepEqual(bounded.delivered, [[1], [3, 4, 5]]);
  assert.equal(clock.pending, 0);

  bounded.buffer.push(1, 7, item(7));
  bounded.buffer.push(1, 8, item(8));
  assert.equal(clock.pending, 1);
  bounded.buffer.push(1, 20, item(20));
  assert.deepEqual(bounded.delivered, [[1], [3, 4, 5], [7, 8, 20]]);
  assert.equal(clock.pending, 0);

  bounded.buffer.push(2, 1, item(1));
  bounded.buffer.push(2, 5, item(5));
  bounded.buffer.push(2, 6, item(6));
  bounded.buffer.push(2, 4, item(4));
  assert.deepEqual(bounded.delivered.at(-1), [4, 5, 6]);
  assert.equal(clock.pending, 0);
});

test("reorder buffer remove and clear cancel pending delivery and reset streams", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  buffer.push(1, 1, item(1));
  buffer.push(1, 3, item(3));
  buffer.push(2, 10, item(10));
  buffer.push(2, 12, item(12));
  assert.equal(clock.pending, 2);
  buffer.remove(1);
  clock.advance(40);
  assert.deepEqual(delivered, [[1], [10], [12]]);
  assert.equal(clock.pending, 0);

  buffer.push(1, 1, item(1));
  assert.deepEqual(delivered.at(-1), [1]);
  buffer.clear();
  assert.equal(clock.pending, 0);
  clock.advance(100);
  assert.equal(delivered.length, 4);
});

test("reorder buffer flushes pending ordered frames before an unsequenced packet", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  buffer.push(1, 1, item(1));
  buffer.push(1, 3, item(3));
  buffer.push(1, null, { sequence: null });
  assert.deepEqual(delivered, [[1], [3, null]]);
  assert.equal(clock.pending, 0);
});

test("reorder buffer preserves an explicit speech-end boundary and drops late frames", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  buffer.push(1, 99, item(99));
  buffer.finish(1, 100);
  assert.deepEqual(delivered, [[99]]);
  assert.equal(clock.pending, 0);

  buffer.push(1, 99, item(99));
  buffer.push(1, 100, item(100));
  assert.deepEqual(delivered, [[99]]);
  assert.equal(clock.pending, 0);

  buffer.push(1, 101, item(101));
  assert.deepEqual(delivered, [[99], [101]]);
  clock.advance(100);
  assert.deepEqual(delivered, [[99], [101]]);

  buffer.finish(2, 0xffffffff);
  buffer.push(2, 0xffffffff, item(0xffffffff));
  assert.deepEqual(delivered, [[99], [101]]);
  buffer.push(2, 0, item(0));
  assert.deepEqual(delivered, [[99], [101], [0]]);
  assert.equal(clock.pending, 0);
});

test("derived talking stops preserve exact ends while legacy stops reset an active stream", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  buffer.push(1, 32, item(32));
  buffer.finish(1, 33);
  buffer.finish(1);
  buffer.finish(1, 37);
  buffer.finish(1);
  buffer.push(1, 36, item(36));
  buffer.push(1, 38, item(38));
  assert.deepEqual(delivered, [[32], [38]]);
  buffer.finish(1);
  buffer.push(1, 1, item(1));
  assert.deepEqual(delivered, [[32], [38], [1]]);
  assert.equal(clock.pending, 0);
});

test("reorder buffer never rewinds its sequence boundary for a stale speech end", () => {
  const clock = createClock();
  const { buffer, delivered } = createBuffer(clock);
  buffer.push(1, 110, item(110));
  buffer.finish(1, 100);
  buffer.push(1, 101, item(101));
  assert.deepEqual(delivered, [[110]]);
  assert.equal(clock.pending, 0);
  buffer.push(1, 111, item(111));
  assert.deepEqual(delivered, [[110], [111]]);
});

test("BrowserOpusCodec retries startup and discards stale events and queued frames on failure", async t => {
  const workers = [];
  const original = globalThis.Worker;
  globalThis.Worker = class {
    posted = [];
    constructor() { workers.push(this); }
    postMessage(message) { this.posted.push(message); }
    emit(data) { this.onmessage({ data }); }
    terminate() { this.stopped = true; }
  };
  const failures = [];
  const errors = [];
  const codec = new BrowserOpusCodec({
    onFatal: error => failures.push(error.message),
    onError: error => errors.push(error.message),
  });
  t.after(() => {
    codec.close();
    if (original === undefined) delete globalThis.Worker;
    else globalThis.Worker = original;
  });
  codec.setResilience({ fecRecovery: false });
  const failed = assert.rejects(codec.init(), /startup failed/);
  workers[0].emit({ type: "error", message: "startup failed" });
  await failed;
  assert.equal(workers[0].stopped, true);
  const pending = Promise.all([codec.init(), codec.init()]);
  assert.equal(workers.length, 2);
  const active = workers[1];
  active.emit({ type: "ready" });
  await pending;
  active.emit({ type: "error", message: "bad packet" });
  assert.deepEqual(errors, ["bad packet"]);
  assert.equal(codec.ready, true);
  const packet = Uint8Array.of(0xf8, 0xff, 0xfe);
  codec.decode(7, packet.slice(), 10);
  codec.decode(7, packet.slice(), 12);
  const token = codec._decoderTokens.get(7);
  active.onerror({ message: "worker crash" });
  assert.equal(active.stopped, true);
  assert.equal(codec.ready, false);
  const restarted = codec.init();
  active.emit({ type: "ready" });
  active.onmessageerror();
  assert.equal(codec.ready, false);
  const replacement = workers[2];
  replacement.emit({ type: "ready" });
  await restarted;
  assert.equal(replacement.posted.at(-1).resilience.fecRecovery, false);
  codec.decode(7, packet.slice(), 1);
  await Promise.resolve();
  assert.notEqual(codec._decoderTokens.get(7), token);
  assert.deepEqual(replacement.posted.flatMap(message => message.items ?? []).map(item => item.sequence), [1]);
  replacement.emit({ type: "fatal", message: "encoder failed" });
  assert.deepEqual(failures, ["worker crash", "encoder failed"]);
  const closing = assert.rejects(codec.init(), /closed/);
  codec.close();
  await closing;
  assert.equal(workers[3].stopped, true);
});

test("BrowserOpusCodec reorders before dispatching to the decoder worker", async () => {
  const clock = createClock();
  const originalWorker = globalThis.Worker;
  let worker;
  globalThis.Worker = class {
    constructor() {
      this.posted = [];
      worker = this;
    }
    postMessage(message, transfer) {
      this.posted.push({ message, transfer });
    }
    terminate() {}
  };
  const codec = new BrowserOpusCodec({
    onDecoded() {},
    reorderOptions: {
      setTimeoutFn: clock.setTimeoutFn,
      clearTimeoutFn: clock.clearTimeoutFn,
    },
  });

  try {
    const initPromise = codec.init();
    worker.onmessage({ data: { type: "ready" } });
    await initPromise;
    const packet = Uint8Array.of(0xf8, 0xff, 0x01);
    const batches = () =>
      worker.posted
        .filter(entry => entry.message.type === "decode-batch")
        .flatMap(entry => entry.message.items.map(item => item.sequence));

    codec.decode(7, packet.slice(), 1);
    await Promise.resolve();
    assert.deepEqual(batches(), [1]);

    codec.decode(7, packet.slice(), 3);
    await Promise.resolve();
    assert.deepEqual(batches(), [1]);

    codec.decode(7, packet.slice(), 2);
    await Promise.resolve();
    assert.deepEqual(batches(), [1, 2, 3]);

    codec.decode(7, packet.slice(), 5);
    await Promise.resolve();
    assert.deepEqual(batches(), [1, 2, 3]);
    clock.advance(40);
    await Promise.resolve();
    assert.deepEqual(batches(), [1, 2, 3, 5]);

    const firstToken = codec._decoderTokens.get(8);
    codec.decode(8, packet.slice(), 1);
    codec.decode(8, packet.slice(), 3);
    await Promise.resolve();
    codec.removeDecoder(8);
    codec.decode(8, packet.slice(), 1);
    await Promise.resolve();
    const replacementToken = codec._decoderTokens.get(8);
    assert.notEqual(replacementToken, firstToken);
    assert.deepEqual(batches(), [1, 2, 3, 5, 1, 1]);
    clock.advance(100);
    await Promise.resolve();
    assert.deepEqual(batches(), [1, 2, 3, 5, 1, 1]);

    codec.decode(7, packet.slice(), 7);
    const token = codec._decoderTokens.get(7);
    codec.finishSpeech(7);
    assert.deepEqual(worker.posted.at(-1).message, { type: "finish", streamId: 7 });
    assert.equal(worker.posted.at(-2).message.items[0].sequence, 7);
    assert.equal(codec._decoderTokens.get(7), token);
    // The TS3 end marker occupied sequence 8. The next press starts at 9.
    codec.decode(7, packet.slice(), 9);
    await Promise.resolve();
    assert.deepEqual(batches().slice(-2), [7, 9]);
    assert.equal(clock.pending, 0);
    codec.finishSpeech(7, 10);
    assert.deepEqual(worker.posted.at(-1).message, {
      type: "finish",
      streamId: 7,
      endSequence: 10,
    });
    assert.equal(codec._decoderTokens.get(7), token);
    codec.decode(7, packet.slice(), 9);
    await Promise.resolve();
    assert.deepEqual(batches(), [1, 2, 3, 5, 1, 1, 7, 9]);
    assert.equal(clock.pending, 0);
    codec.decode(7, packet.slice(), 11);
    await Promise.resolve();
    assert.deepEqual(batches(), [1, 2, 3, 5, 1, 1, 7, 9, 11]);
  } finally {
    codec.close();
    if (originalWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = originalWorker;
  }
});
