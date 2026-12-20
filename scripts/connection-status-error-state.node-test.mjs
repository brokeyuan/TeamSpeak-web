import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { setupConnectionStatus } from "../public/js/connection-status.js";

const flushPromises = () => new Promise(resolve => setImmediate(resolve));
const originalDocument = globalThis.document;
const originalWindow = globalThis.window;

afterEach(() => {
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
});

class FakeClassList {
  #classes;

  constructor(className = "") {
    this.#classes = new Set(className.split(/\s+/).filter(Boolean));
  }

  add(...names) {
    for (const name of names) this.#classes.add(name);
  }

  remove(...names) {
    for (const name of names) this.#classes.delete(name);
  }

  contains(name) {
    return this.#classes.has(name);
  }
}

class FakeElement {
  #className = "";

  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.hidden = false;
    this.disabled = false;
    this.textContent = "";
    this.attributes = new Map();
    this.listeners = new Map();
    this.classList = new FakeClassList();
    this.className = "";
  }

  set className(value) {
    this.#className = value;
    this.classList = new FakeClassList(value);
  }

  get className() {
    return this.#className || "";
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  addEventListener(type, listener) {
    const entries = this.listeners.get(type) || [];
    entries.push(listener);
    this.listeners.set(type, entries);
  }

  removeEventListener(type, listener) {
    const entries = this.listeners.get(type) || [];
    this.listeners.set(type, entries.filter(entry => entry !== listener));
  }

  dispatch(type, event = {}) {
    const nextEvent = {
      preventDefault() {},
      stopPropagation() {},
      key: "",
      target: this,
      ...event,
    };
    for (const listener of this.listeners.get(type) || []) listener(nextEvent);
    return nextEvent;
  }

  append(...nodes) {
    for (const node of nodes) {
      if (node.parentNode) {
        node.parentNode.children = node.parentNode.children.filter(child => child !== node);
      }
      node.parentNode = this;
      node.ownerDocument ||= this.ownerDocument;
      this.children.push(node);
    }
  }

  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this.append(...nodes);
  }

  contains(node) {
    return node === this || this.children.some(child => child.contains?.(node));
  }

  querySelector(selector) {
    return this.#find(selector);
  }

  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  getBoundingClientRect() {
    return {
      left: 0,
      top: 100,
      right: 272,
      bottom: 160,
      width: 272,
      height: 60,
    };
  }

  #find(selector) {
    for (const child of this.children) {
      if (selector.startsWith(".")) {
        if (child.classList.contains(selector.slice(1))) return child;
      } else if (selector === "[data-connection-status-retry]") {
        if (Object.hasOwn(child.dataset, "connectionStatusRetry")) return child;
      } else if (selector === "[role='status']" && child.getAttribute("role") === "status") {
        return child;
      } else if (selector === "[role='alert']" && child.getAttribute("role") === "alert") {
        return child;
      }
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
}

class FakeDocument extends FakeElement {
  activeElement = null;

  constructor() {
    super("#document", null);
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  createElementNS(_namespace, tagName) {
    return new FakeElement(tagName, this);
  }
}

function schedulerHarness() {
  let nextId = 0;
  const jobs = [];
  return {
    setTimer(callback, delay) {
      const job = { id: ++nextId, callback, delay, cleared: false, executed: false };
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
    next() {
      return jobs.find(job => !job.cleared && !job.executed);
    },
  };
}

function textOf(node) {
  return `${node.textContent || ""}${node.children.map(textOf).join("")}`;
}

function createHarness(readSample, {
  now = () => 1_000,
  intervals = { background: 2_000, detailed: 1_000 },
  language = "en",
  onSample,
} = {}) {
  const document = new FakeDocument();
  const window = { innerWidth: 1024, innerHeight: 768, addEventListener() {}, removeEventListener() {} };
  document.defaultView = window;
  globalThis.document = document;
  globalThis.window = window;

  const button = document.createElement("button");
  const menu = document.createElement("div");
  const content = document.createElement("div");
  const scheduler = schedulerHarness();
  const renders = [];
  const status = setupConnectionStatus({
    button,
    menu,
    content,
    readSample,
    onSample,
    language: () => language,
    isConnected: () => true,
    renderInfo(panel, report, _language, options) {
      renders.push({ report, options });
      const marker = document.createElement("div");
      marker.className = "test-success";
      marker.dataset.part = "test-success";
      marker.textContent = `Ping ${report.stats.pingMs}`;
      panel.replaceChildren(marker);
    },
    now,
    setTimer: scheduler.setTimer,
    clearTimer: scheduler.clearTimer,
    intervals,
  });

  status.connect({ id: "client", uid: "uid" });
  return { button, menu, content, renders, scheduler, status };
}

function openStatus(button, scheduler) {
  button.dispatch("click");
  return scheduler.next();
}

test("keeps the popup anchored through failed samples and a change of connection", async () => {
  let reads = 0;
  const { button, menu, content, scheduler, status } = createHarness(async () => {
    reads++;
    if (reads === 1) return { stats: { pingMs: 18, packetLossInTotal: 0 } };
    throw new Error("failed");
  }, { language: "zh_Hans" });
  menu.getBoundingClientRect = () => ({ width: 260, height: content.children.length * 32 });
  await scheduler.run(openStatus(button, scheduler));
  assert.equal(menu.style.top, "68px");
  await scheduler.run(scheduler.next());
  assert.match(textOf(content), /刷新失败.*重试/);
  assert.equal(menu.style.top, "36px");
  await scheduler.run(scheduler.next());
  assert.match(textOf(content), /已过期.*重试/);
  assert.equal(menu.style.top, "68px");
  status.setTarget({ id: "next", uid: "next" });
  assert.ok(button.classList.contains("bar1-quality0"));
  assert.equal(textOf(content), "正在读取连接信息…");
  await scheduler.run(scheduler.next());
  assert.match(textOf(content), /无法读取连接信息。重试/);
  status.dispose();
  button.dispatch("click");
  assert.equal(menu.hidden, true);
  assert.equal(scheduler.next(), undefined);
});

test("shows a retryable error after the initial read fails, then renders a successful retry", async () => {
  let reads = 0;
  const harness = createHarness(async () => {
    reads += 1;
    if (reads <= 2) throw new Error("read failed");
    return { stats: { pingMs: 24 } };
  });

  await harness.scheduler.run(harness.scheduler.next());
  const failedRead = openStatus(harness.button, harness.scheduler);
  await harness.scheduler.run(failedRead);

  const error = harness.content.querySelector(".connection-status-error");
  assert.ok(error, "initial failure must replace the loading state");
  assert.match(textOf(error), /Unable to read connection information/);
  const retry = error.querySelector("[data-connection-status-retry]");
  assert.ok(retry, "the error state must expose retry");

  retry.dispatch("click");
  assert.equal(harness.content.querySelector(".connection-status-error"), error);
  assert.equal(retry.getAttribute("aria-busy"), "true");
  await harness.scheduler.run(harness.scheduler.next());

  assert.equal(reads, 3);
  assert.equal(harness.content.children.length, 1);
  assert.ok(harness.content.querySelector(".test-success"));
  assert.equal(harness.content.querySelector(".connection-status-error"), null);
  assert.equal(harness.renders.length, 1);
});

test("opening at the background polling boundary does not report a healthy connection as stale", async () => {
  let time = 0;
  const { button, menu, content, scheduler, status } = createHarness(
    async () => ({ stats: { pingMs: 19 } }), { now: () => time },
  );
  await scheduler.run(scheduler.next());
  for (time of [2000, 2001]) {
    openStatus(button, scheduler);
    assert.equal(document.activeElement, menu);
    assert.equal(textOf(content), "Ping 19");
    document.dispatch("keydown", { key: "Escape" });
    assert.equal(document.activeElement, button);
  }
  status.dispose();
});

test("a slow successful response is still fresh when the next sample fails", async () => {
  let time = 0;
  const { button, content, scheduler, status } = createHarness(async () => {
    if (time) throw new Error("poll failed");
    time = 1600;
    return { stats: { pingMs: 30 } };
  }, { now: () => time });
  await scheduler.run(scheduler.next());
  time = 2500;
  await scheduler.run(openStatus(button, scheduler));
  assert.match(textOf(content), /Ping 30.*last successful sample/);
  status.dispose();
});

test("shows a retryable warning while a fresh graph survives one failed poll", async () => {
  let reads = 0;
  const harness = createHarness(async () => {
    reads += 1;
    if (reads === 1) return { stats: { pingMs: 18 } };
    throw new Error("poll failed");
  });

  await harness.scheduler.run(harness.scheduler.next());
  await harness.scheduler.run(openStatus(harness.button, harness.scheduler));

  assert.equal(reads, 2);
  assert.ok(harness.content.querySelector(".test-success"));
  assert.equal(harness.content.querySelector(".connection-status-error"), null);
  const warning = harness.content.querySelector(".connection-status-stale-warning");
  assert.ok(warning);
  assert.match(textOf(warning), /Unable to refresh connection information/);
  assert.ok(warning.querySelector("[data-connection-status-retry]"));
  assert.equal(harness.content.children.length, 2);
  harness.status.dispose();
});

test("expires the retained graph after two detailed poll failures and retries", async () => {
  const clock = { value: 1_000 };
  let reads = 0;
  let fail = true;
  const harness = createHarness(async () => {
    reads += 1;
    if (reads === 1) return { stats: { pingMs: 18 } };
    if (fail) throw new Error("poll failed");
    return { stats: { pingMs: 31 } };
  }, { now: () => clock.value });

  await harness.scheduler.run(harness.scheduler.next());
  const firstFailure = openStatus(harness.button, harness.scheduler);
  clock.value = 2_000;
  await harness.scheduler.run(firstFailure);
  assert.ok(harness.content.querySelector(".connection-status-stale-warning"));
  assert.ok(harness.content.querySelector(".test-success"));

  clock.value = 3_000;
  await harness.scheduler.run(harness.scheduler.next());
  const staleError = harness.content.querySelector(".connection-status-error");
  assert.ok(staleError);
  assert.equal(staleError.classList.contains("is-stale"), true);
  assert.equal(harness.content.querySelector(".test-success"), null);
  assert.match(textOf(staleError), /out of date/);
  const retry = staleError.querySelector("[data-connection-status-retry]");
  assert.ok(retry);

  fail = false;
  retry.dispatch("click");
  assert.equal(retry.getAttribute("aria-busy"), "true");
  clock.value = 4_000;
  await harness.scheduler.run(harness.scheduler.next());
  assert.equal(harness.content.querySelector(".connection-status-error"), null);
  assert.ok(harness.content.querySelector(".test-success"));
  assert.match(textOf(harness.content), /Ping 31/);
  harness.status.dispose();
});

test("uses injected now for menu opening and idle redraws", async () => {
  const clock = { value: 1_000 };
  const harness = createHarness(
    async () => ({ stats: { pingMs: 18 } }),
    { now: () => clock.value },
  );
  await harness.scheduler.run(harness.scheduler.next());

  clock.value = 1_500;
  harness.button.dispatch("click");
  assert.equal(harness.renders.at(-1).options.sampleAt, 1_500);

  clock.value = 1_750;
  harness.status.showIdleTimeChanged();
  assert.equal(harness.renders.at(-1).options.sampleAt, 1_750);
  harness.status.dispose();
});

test("clears a retained error when the menu is closed and reopened", async () => {
  const harness = createHarness(async () => {
    throw new Error("unavailable");
  });

  await harness.scheduler.run(harness.scheduler.next());
  await harness.scheduler.run(openStatus(harness.button, harness.scheduler));
  assert.ok(harness.content.querySelector(".connection-status-error"));

  harness.status.close();
  harness.button.dispatch("click");

  assert.equal(harness.content.querySelector(".connection-status-error"), null);
  assert.ok(harness.content.querySelector("[role='status']"));
  assert.equal(harness.content.children.length, 1);
  harness.status.dispose();
});

test("persistent failures keep the same focused error and retry controls", async () => {
  const harness = createHarness(async () => {
    throw new Error("still unavailable");
  });

  await harness.scheduler.run(harness.scheduler.next());
  await harness.scheduler.run(openStatus(harness.button, harness.scheduler));
  const firstError = harness.content.querySelector(".connection-status-error");
  const firstRetry = firstError.querySelector("[data-connection-status-retry]");
  firstRetry.focus();

  await harness.scheduler.run(harness.scheduler.next());
  assert.equal(harness.content.querySelector(".connection-status-error"), firstError);
  assert.equal(
    harness.content.querySelector("[data-connection-status-retry]"),
    firstRetry,
  );
  assert.equal(globalThis.document.activeElement, firstRetry);

  firstRetry.dispatch("click");
  assert.equal(firstRetry.getAttribute("aria-busy"), "true");
  await harness.scheduler.run(harness.scheduler.next());

  assert.equal(harness.content.querySelector(".connection-status-error"), firstError);
  assert.equal(
    harness.content.querySelector("[data-connection-status-retry]"),
    firstRetry,
  );
  assert.equal(firstRetry.getAttribute("aria-busy"), "false");
  assert.equal(globalThis.document.activeElement, firstRetry);
  harness.status.dispose();
});

test("only delivers validated samples after disconnect and same-target reconnect", async () => {
  const pending = [];
  const samples = [];
  const harness = createHarness(
    () => new Promise(resolve => pending.push(resolve)),
    { onSample: report => samples.push(report.stats.packetLossOutSpeech) },
  );

  await harness.scheduler.run(harness.scheduler.next());
  harness.status.disconnect();
  pending[0]({ stats: { pingMs: 30, packetLossOutSpeech: 0.25 } });
  await flushPromises();
  assert.deepEqual(samples, []);

  const target = { id: "same-client", uid: "same-uid" };
  harness.status.connect(target);
  await harness.scheduler.run(harness.scheduler.next());
  harness.status.connect({ ...target });
  await harness.scheduler.run(harness.scheduler.next());

  pending[2]({ stats: { pingMs: 12, packetLossOutSpeech: 0.02 } });
  await flushPromises();
  pending[1]({ stats: { pingMs: 300, packetLossOutSpeech: 0.4 } });
  await flushPromises();

  assert.deepEqual(samples, [0.02]);
  harness.status.dispose();
});
