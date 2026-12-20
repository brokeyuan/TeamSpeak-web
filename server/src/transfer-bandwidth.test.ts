import assert from "node:assert/strict";
import test from "node:test";
import {
  ChannelTransferBandwidth,
  MAX_CHANNEL_TRANSFER_BPS,
  MIN_CHANNEL_TRANSFER_BPS,
  isValidChannelTransferBps,
  type TransferClock,
} from "./transfer-bandwidth.js";

interface ManualTimer {
  at: number;
  id: number;
  callback(): void;
}

class ManualClock implements TransferClock {
  time = 0;
  #nextId = 1;
  #timers = new Map<number, ManualTimer>();

  get pending(): number {
    return this.#timers.size;
  }

  now(): number {
    return this.time;
  }

  setTimeout(callback: () => void, delayMs: number): NodeJS.Timeout {
    const id = this.#nextId++;
    this.#timers.set(id, { id, at: this.time + delayMs, callback });
    return { id, unref() {} } as unknown as NodeJS.Timeout;
  }

  clearTimeout(handle: NodeJS.Timeout): void {
    this.#timers.delete((handle as unknown as { id: number }).id);
  }

  advance(ms: number): void {
    const target = this.time + ms;
    while (true) {
      const next = [...this.#timers.values()]
        .filter(timer => timer.at <= target)
        .sort((left, right) => left.at - right.at || left.id - right.id)[0];
      if (!next) break;
      this.#timers.delete(next.id);
      this.time = next.at;
      next.callback();
    }
    this.time = target;
  }
}

async function turn(): Promise<void> {
  await Promise.resolve();
}

test("transfer limit validation accepts only unlimited or the documented range", () => {
  for (const value of [0, MIN_CHANNEL_TRANSFER_BPS, MAX_CHANNEL_TRANSFER_BPS]) {
    assert.equal(isValidChannelTransferBps(value), true);
  }
  for (const value of [1, MIN_CHANNEL_TRANSFER_BPS - 1, MAX_CHANNEL_TRANSFER_BPS + 1,
    1.5, NaN, Infinity, "1048576", null]) {
    assert.equal(isValidChannelTransferBps(value), false);
  }
});

test("unlimited transfers do not allocate a pacing timer", async () => {
  const clock = new ManualClock();
  const bandwidth = new ChannelTransferBandwidth({ uploadBps: 0, downloadBps: 0 }, clock);

  await bandwidth.wait("download", 8 * 1_048_576);

  assert.equal(bandwidth.isLimited("download"), false);
  assert.equal(clock.pending, 0);
});

test("concurrent chunks share a direction's cumulative allowance", async () => {
  const clock = new ManualClock();
  const bandwidth = new ChannelTransferBandwidth({
    uploadBps: 0,
    downloadBps: MIN_CHANNEL_TRANSFER_BPS,
  }, clock);
  const completed: number[] = [];
  const first = bandwidth.wait("download", 524_288).then(() => completed.push(1));
  const second = bandwidth.wait("download", 524_288).then(() => completed.push(2));

  clock.advance(499);
  await turn();
  assert.deepEqual(completed, []);
  clock.advance(1);
  await turn();
  assert.deepEqual(completed, [1]);
  clock.advance(499);
  await turn();
  assert.deepEqual(completed, [1]);
  clock.advance(1);
  await Promise.all([first, second]);
  assert.deepEqual(completed, [1, 2]);
});

test("upload and download allowances advance independently", async () => {
  const clock = new ManualClock();
  const bandwidth = new ChannelTransferBandwidth({
    uploadBps: MIN_CHANNEL_TRANSFER_BPS,
    downloadBps: MIN_CHANNEL_TRANSFER_BPS,
  }, clock);
  const completed: string[] = [];
  const upload = bandwidth.wait("upload", 524_288).then(() => completed.push("upload"));
  const download = bandwidth.wait("download", 524_288).then(() => completed.push("download"));

  clock.advance(500);
  await Promise.all([upload, download]);

  assert.deepEqual(completed, ["upload", "download"]);
});

test("a limit change affects the next chunks queued by active transfers", async () => {
  const clock = new ManualClock();
  const bandwidth = new ChannelTransferBandwidth({
    uploadBps: 0,
    downloadBps: MIN_CHANNEL_TRANSFER_BPS,
  }, clock);
  let firstDone = false;
  let secondDone = false;
  const first = bandwidth.wait("download", 1_048_576).then(() => { firstDone = true; });

  clock.advance(500);
  bandwidth.setLimits({ uploadBps: 0, downloadBps: MIN_CHANNEL_TRANSFER_BPS * 2 });
  await first;
  assert.equal(firstDone, true);
  const second = bandwidth.wait("download", 1_048_576).then(() => { secondDone = true; });

  clock.advance(499);
  await turn();
  assert.equal(secondDone, false);
  clock.advance(1);
  await second;
  assert.equal(secondDone, true);
});

test("aborting or cancelling a queued chunk wakes the next waiter without a gap", async () => {
  const clock = new ManualClock();
  const bandwidth = new ChannelTransferBandwidth({
    uploadBps: 0,
    downloadBps: MIN_CHANNEL_TRANSFER_BPS,
  }, clock);
  const controller = new AbortController();
  const cancelled = bandwidth.wait("download", 524_288, controller.signal);
  let completed = false;
  const next = bandwidth.wait("download", 524_288).then(() => { completed = true; });

  clock.advance(100);
  controller.abort(new Error("cancelled by client"));
  await assert.rejects(cancelled, /cancelled by client/);
  clock.advance(400);
  await next;
  assert.equal(completed, true);
  assert.equal(clock.pending, 0);
});

test("session disconnect rejects every queued chunk and clears the timer", async () => {
  const clock = new ManualClock();
  const bandwidth = new ChannelTransferBandwidth({
    uploadBps: MIN_CHANNEL_TRANSFER_BPS,
    downloadBps: MIN_CHANNEL_TRANSFER_BPS,
  }, clock);
  const upload = bandwidth.wait("upload", 1_048_576);
  const download = bandwidth.wait("download", 1_048_576);

  bandwidth.cancelPending();

  await assert.rejects(upload, /Channel transfer interrupted/);
  await assert.rejects(download, /Channel transfer interrupted/);
  assert.equal(clock.pending, 0);
});
