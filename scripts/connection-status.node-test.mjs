import assert from "node:assert/strict";
import test from "node:test";

import {
  CONNECTION_QUALITY,
  CONNECTION_STATUS_POLL_MS,
  ConnectionStatusPoller,
  qualityForPacketLoss,
  qualityForPing,
} from "../public/js/connection-status.js";

const flushPromises = () => new Promise(resolve => setImmediate(resolve));

function schedulerHarness() {
  let nextId = 0;
  const jobs = [];
  return {
    jobs,
    setTimer(callback, delay) {
      const job = { id: ++nextId, callback, delay, cleared: false };
      jobs.push(job);
      return job.id;
    },
    clearTimer(id) {
      const job = jobs.find(entry => entry.id === id);
      if (job) job.cleared = true;
    },
    async run(job) {
      assert.equal(job.cleared, false);
      job.executed = true;
      job.callback();
      await flushPromises();
    },
    activeJobs() {
      return jobs.filter(job => !job.cleared && !job.executed);
    },
  };
}

test("uses the native ping quality thresholds", () => {
  assert.equal(qualityForPing(undefined), CONNECTION_QUALITY.unavailable);
  assert.equal(qualityForPing(99), CONNECTION_QUALITY.great);
  assert.equal(qualityForPing(100), CONNECTION_QUALITY.good);
  assert.equal(qualityForPing(149), CONNECTION_QUALITY.good);
  assert.equal(qualityForPing(150), CONNECTION_QUALITY.bad);
  assert.equal(qualityForPing(199), CONNECTION_QUALITY.bad);
  assert.equal(qualityForPing(200), CONNECTION_QUALITY.terrible);
});

test("uses the native packet-loss quality thresholds", () => {
  assert.equal(qualityForPacketLoss(undefined), CONNECTION_QUALITY.unavailable);
  assert.equal(qualityForPacketLoss(0.05), CONNECTION_QUALITY.great);
  assert.equal(qualityForPacketLoss(0.0501), CONNECTION_QUALITY.good);
  assert.equal(qualityForPacketLoss(0.1), CONNECTION_QUALITY.good);
  assert.equal(qualityForPacketLoss(0.1001), CONNECTION_QUALITY.bad);
  assert.equal(qualityForPacketLoss(0.3), CONNECTION_QUALITY.bad);
  assert.equal(qualityForPacketLoss(0.3001), CONNECTION_QUALITY.terrible);
});

test("samples immediately, runs at the native low cadence, and switches to detailed cadence", async () => {
  const scheduler = schedulerHarness();
  const samples = [];
  const poller = new ConnectionStatusPoller({
    readSample: async () => ({ stats: { pingMs: "20" } }),
    onSample: sample => samples.push(sample),
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer,
  });

  poller.connect({ id: "1", uid: "uid" });
  const immediate = scheduler.jobs.find(job => job.delay === 0);
  assert.ok(immediate);
  await scheduler.run(immediate);
  assert.equal(samples.length, 1);
  assert.equal(CONNECTION_STATUS_POLL_MS.background, 2_000);
  assert.equal(scheduler.activeJobs()[0].delay, 2_000);

  poller.setDetailed(true);
  const detailedImmediate = scheduler.activeJobs().find(job => job.delay === 0);
  await scheduler.run(detailedImmediate);
  assert.equal(samples.length, 2);
  assert.equal(scheduler.activeJobs()[0].delay, 1_000);

  poller.setDetailed(false);
  const backgroundImmediate = scheduler.activeJobs().find(job => job.delay === 0);
  await scheduler.run(backgroundImmediate);
  assert.equal(samples.length, 3);
  assert.equal(scheduler.activeJobs()[0].delay, 2_000);
});

test("aligns the next sample to the native interval instead of adding read latency", async () => {
  const scheduler = schedulerHarness();
  let clock = 0;
  const poller = new ConnectionStatusPoller({
    readSample: async () => {
      clock += 250;
      return { stats: { pingMs: "20" } };
    },
    now: () => clock,
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer,
  });

  poller.connect({ id: "1", uid: "uid" });
  await scheduler.run(scheduler.jobs.find(job => job.delay === 0));
  assert.equal(scheduler.activeJobs()[0].delay, 1_750);

  poller.setDetailed(true);
  await scheduler.run(scheduler.activeJobs().find(job => job.delay === 0));
  assert.equal(scheduler.activeJobs()[0].delay, 750);
});

test("never overlaps reads and stops all scheduled work after disconnect", async () => {
  const scheduler = schedulerHarness();
  let resolveRead;
  let reads = 0;
  const poller = new ConnectionStatusPoller({
    now: () => 0,
    readSample: () => {
      reads += 1;
      return new Promise(resolve => { resolveRead = resolve; });
    },
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer,
  });

  poller.connect({ id: "1", uid: "uid" });
  const first = scheduler.jobs.find(job => job.delay === 0);
  await scheduler.run(first);
  assert.equal(reads, 1);
  poller.refreshNow();
  poller.setDetailed(true);
  assert.equal(scheduler.activeJobs().length, 0);
  resolveRead({ stats: { pingMs: "20" } });
  await flushPromises();
  assert.equal(reads, 1);
  assert.equal(scheduler.activeJobs()[0].delay, 1_000);

  poller.disconnect();
  assert.equal(scheduler.activeJobs().length, 0);
  await flushPromises();
  assert.equal(reads, 1);
});

test("same id and uid reconnect invalidates an older in-flight response", async () => {
  const scheduler = schedulerHarness();
  const requests = [];
  const samples = [];
  const poller = new ConnectionStatusPoller({
    readSample: target => new Promise(resolve => {
      requests.push({ target, resolve });
    }),
    onSample: (sample, sampleAt) => samples.push({ sample, sampleAt }),
    now: () => samples.length + 10,
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer,
  });
  const target = { id: "42", uid: "same-user" };

  poller.connect(target);
  await scheduler.run(scheduler.activeJobs().find(job => job.delay === 0));
  poller.connect({ ...target });
  const newestJob = scheduler.activeJobs().find(job => job.delay === 0);
  await scheduler.run(newestJob);

  assert.equal(requests.length, 2);
  requests[1].resolve({ stats: { pingMs: 20 } });
  await flushPromises();
  requests[0].resolve({ stats: { pingMs: 400 } });
  await flushPromises();

  assert.deepEqual(samples, [{
    sample: { stats: { pingMs: 20 } },
    sampleAt: 10,
  }]);
  poller.disconnect();
});
