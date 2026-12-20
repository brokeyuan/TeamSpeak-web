import assert from "node:assert/strict";
import test from "node:test";

import {
  CLIENT_LIST_NUMBER_INPUT_CLAMP_DURATION,
  CLIENT_LIST_NUMBER_INPUT_END_INTERVAL,
  CLIENT_LIST_NUMBER_INPUT_END_STEPS,
  CLIENT_LIST_NUMBER_INPUT_INITIAL_DELAY,
  CLIENT_LIST_NUMBER_INPUT_START_INTERVAL,
  createClientListNumberInput,
} from "../public/js/client-list-number-input.js";

class FakeClassList {
  constructor() {
    this.values = new Set();
  }

  add(...names) {
    for (const name of names) this.values.add(name);
  }

  remove(...names) {
    for (const name of names) this.values.delete(name);
  }

  toggle(name, force) {
    const enabled = force === undefined ? !this.values.has(name) : Boolean(force);
    if (enabled) this.values.add(name);
    else this.values.delete(name);
    return enabled;
  }

  contains(name) {
    return this.values.has(name);
  }
}

class FakeEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.target = options.target ?? null;
    this.key = options.key ?? "";
    this.defaultPrevented = false;
    this.propagationStopped = false;
  }

  preventDefault() {
    this.defaultPrevented = true;
  }

  stopPropagation() {
    this.propagationStopped = true;
  }
}

class FakeTimers {
  constructor() {
    this.nextId = 1;
    this.now = 0;
    this.pending = new Map();
    this.history = [];
  }

  setTimeout(callback, delay) {
    const id = this.nextId++;
    this.pending.set(id, { callback, delay, dueAt: this.now + delay });
    this.history.push(delay);
    return id;
  }

  clearTimeout(id) {
    this.pending.delete(id);
  }

  runNext() {
    const entry = this.pending.entries().next().value;
    assert.ok(entry, "expected a pending timer");
    const [id, timer] = entry;
    this.pending.delete(id);
    timer.callback();
    return timer.delay;
  }

  advance(milliseconds) {
    const targetTime = this.now + milliseconds;
    while (true) {
      const entry = [...this.pending.entries()]
        .filter(([, timer]) => timer.dueAt <= targetTime)
        .sort((left, right) => left[1].dueAt - right[1].dueAt)[0];
      if (!entry) {
        this.now = targetTime;
        return;
      }
      const [id, timer] = entry;
      this.pending.delete(id);
      this.now = timer.dueAt;
      timer.callback();
    }
  }
}

class FakeDocument {
  constructor() {
    this.defaultView = new FakeTimers();
    this.activeElement = null;
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.parentElement = null;
    this.listeners = new Map();
    this.attributes = new Map();
    this.classList = new FakeClassList();
    this.className = "";
    this.style = {};
    this.value = "";
    this.disabled = false;
  }

  set className(value) {
    this._className = String(value);
    this.classList = new FakeClassList();
    this.classList.add(...this._className.split(/\s+/).filter(Boolean));
  }

  get className() {
    return this._className;
  }

  append(...children) {
    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
  }

  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter(child => child !== this);
    this.parentElement = null;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    this.listeners.set(type, listeners.filter(candidate => candidate !== listener));
  }

  dispatch(type, options = {}) {
    const event = new FakeEvent(type, { target: this, ...options });
    for (const listener of this.listeners.get(type) ?? []) listener(event);
    return event;
  }

  focus() {
    if (this.ownerDocument.activeElement === this) return;
    this.ownerDocument.activeElement = this;
    this.dispatch("focus");
  }

  blur() {
    if (this.ownerDocument.activeElement !== this) return;
    this.ownerDocument.activeElement = null;
    this.dispatch("blur");
  }
}

function fixture(options = {}) {
  const document = new FakeDocument();
  const iconNames = [];
  const commits = [];
  const changes = [];
  const input = createClientListNumberInput({
    documentRef: document,
    minimum: 1,
    maximum: 20,
    value: 3,
    onCommit: value => commits.push(value),
    onValueChanged: value => changes.push(value),
    createIcon(name) {
      iconNames.push(name);
      const icon = document.createElement("span");
      icon.setAttribute("data-icon", name);
      return icon;
    },
    ...options,
  });
  return { document, input, commits, changes, iconNames };
}

test("renders the native spinbutton contract and four page buttons", () => {
  const { input, iconNames } = fixture();

  assert.equal(input.element.className, "tsv-number-picker client-list-number-input");
  assert.equal(input.input.getAttribute("role"), "spinbutton");
  assert.equal(input.input.type, "text");
  assert.equal(input.input.inputMode, "numeric");
  assert.equal(input.input.autocomplete, "off");
  assert.equal(input.input.spellcheck, false);
  assert.equal(input.input.value, "3");
  assert.equal(input.input.style.width, "3ch");
  assert.equal(input.input.getAttribute("aria-valuemin"), "1");
  assert.equal(input.input.getAttribute("aria-valuemax"), "20");
  assert.equal(input.input.getAttribute("aria-valuenow"), "3");
  assert.equal(input.input.getAttribute("title"), "1 \u2013 20");
  assert.deepEqual(iconNames, [
    "navigation_first",
    "navigation_back",
    "navigation_forward",
    "navigation_last",
  ]);
  assert.deepEqual(
    Object.values(input.buttons).map(button => button.getAttribute("aria-label")),
    ["First page", "Previous page", "Next page", "Last page"],
  );
});

test("commits valid input live, follows the native width formula and restores focus value on Escape", () => {
  const { document, input, commits } = fixture();

  input.input.focus();
  input.input.value = "12";
  input.input.dispatch("input");
  assert.deepEqual(commits, [12]);
  assert.equal(input.input.style.width, "4ch");
  assert.equal(input.input.getAttribute("aria-valuenow"), "12");

  input.input.value = "007";
  input.input.dispatch("input");
  assert.deepEqual(commits, [12, 7]);
  assert.equal(input.input.value, "007");
  assert.equal(input.input.style.width, "5ch");

  input.input.value = "";
  input.input.dispatch("input");
  assert.equal(input.input.style.width, "2ch");
  assert.deepEqual(commits, [12, 7]);

  input.input.dispatch("keydown", { key: "Escape" });
  assert.deepEqual(commits, [12, 7, 3]);
  assert.equal(input.input.value, "3");
  assert.equal(input.input.style.width, "3ch");
  assert.equal(document.activeElement, null);
});

test("blurring an out-of-range value clamps it and deduplicates the 1200ms notice", () => {
  const { document, input, commits, changes } = fixture({ value: 5 });

  input.input.focus();
  input.input.value = "30";
  input.input.dispatch("input");
  assert.equal(input.input.getAttribute("aria-invalid"), "true");
  assert.deepEqual(commits, []);

  input.input.dispatch("blur");
  assert.equal(input.input.value, "20");
  assert.equal(input.input.style.width, "4ch");
  assert.deepEqual(commits, [20]);
  assert.deepEqual(changes, [20]);
  assert.equal(input.input.classList.contains("tsv-clamped"), true);
  assert.equal(
    document.defaultView.history.at(-1),
    CLIENT_LIST_NUMBER_INPUT_CLAMP_DURATION,
  );

  document.defaultView.advance(CLIENT_LIST_NUMBER_INPUT_CLAMP_DURATION - 1);
  assert.equal(input.input.classList.contains("tsv-clamped"), true);
  document.defaultView.advance(1);
  assert.equal(input.input.classList.contains("tsv-clamped"), false);

  input.input.focus();
  input.input.value = "30";
  input.input.dispatch("input");
  input.input.dispatch("blur");
  assert.equal(input.element.classList.contains("tsv-clamped"), false);
  assert.equal(input.input.classList.contains("tsv-clamped"), true);
  assert.equal(
    [...input.input.classList.values].filter(name => name === "tsv-clamped").length,
    1,
  );
  assert.equal(document.defaultView.pending.size, 1);
});

test("Arrow keys and boundary buttons keep committed and announced values in sync", () => {
  const { input, commits, changes } = fixture({ value: 5 });

  input.input.focus();
  const up = input.input.dispatch("keydown", { key: "ArrowUp" });
  assert.equal(up.defaultPrevented, true);
  assert.equal(input.input.value, "6");
  assert.deepEqual(commits, [6]);
  assert.deepEqual(changes, [6]);

  input.input.dispatch("keydown", { key: "ArrowDown" });
  assert.equal(input.input.value, "5");
  assert.deepEqual(commits, [6, 5]);
  assert.deepEqual(changes, [6, 5]);

  input.buttons.first.dispatch("click");
  assert.equal(input.input.value, "1");
  assert.equal(input.buttons.first.disabled, true);
  assert.equal(input.buttons.previous.disabled, true);

  input.buttons.last.dispatch("click");
  assert.equal(input.input.value, "20");
  assert.equal(input.buttons.next.disabled, true);
  assert.equal(input.buttons.last.disabled, true);
});

test("setBounds clamps and emits once while setValue updates programmatically without callbacks", () => {
  const { input, commits, changes } = fixture({ value: 8 });

  input.setBounds({ minimum: 10, maximum: 15 });
  assert.equal(input.input.value, "10");
  assert.deepEqual(commits, [10]);
  assert.deepEqual(changes, [10]);
  assert.equal(input.input.getAttribute("aria-valuemin"), "10");
  assert.equal(input.input.getAttribute("aria-valuemax"), "15");

  input.setValue(14);
  assert.equal(input.input.value, "14");
  assert.deepEqual(commits, [10]);
  assert.deepEqual(changes, [10]);
});

test("click-and-hold starts at 500ms and eases from 200ms to 40ms over 30 steps", () => {
  const { document, input } = fixture({ minimum: 1, maximum: 100, value: 100 });

  input.buttons.previous.dispatch("mousedown");
  const firstDelay = document.defaultView.runNext();
  assert.equal(firstDelay, CLIENT_LIST_NUMBER_INPUT_INITIAL_DELAY);
  assert.equal(input.input.value, "99");
  assert.equal(document.defaultView.history.at(-1), CLIENT_LIST_NUMBER_INPUT_START_INTERVAL);

  const secondDelay = document.defaultView.runNext();
  assert.equal(input.input.value, "98");
  assert.equal(secondDelay, CLIENT_LIST_NUMBER_INPUT_START_INTERVAL);

  const thirdDelay = document.defaultView.runNext();
  assert.equal(input.input.value, "97");
  const expectedFourthDelay = CLIENT_LIST_NUMBER_INPUT_START_INTERVAL
    - Math.sin((1 / CLIENT_LIST_NUMBER_INPUT_END_STEPS) * Math.PI / 2)
      * (CLIENT_LIST_NUMBER_INPUT_START_INTERVAL - CLIENT_LIST_NUMBER_INPUT_END_INTERVAL);
  assert.ok(Math.abs(thirdDelay - expectedFourthDelay) < 1e-9);

  for (let index = 0; index < CLIENT_LIST_NUMBER_INPUT_END_STEPS - 2; index += 1) {
    document.defaultView.runNext();
  }
  assert.equal(document.defaultView.history.at(-1), CLIENT_LIST_NUMBER_INPUT_END_INTERVAL);
  assert.equal(input.input.value, "69");

  input.buttons.previous.dispatch("mouseup");
  assert.equal(document.defaultView.pending.size, 0);
});

test("destroy clears hold and clamp timers and removes listeners", () => {
  const { document, input } = fixture({ minimum: 1, maximum: 100, value: 50 });

  input.buttons.next.dispatch("mousedown");
  input.input.focus();
  input.input.value = "500";
  input.input.dispatch("input");
  input.input.dispatch("blur");
  assert.equal(document.defaultView.pending.size, 2);

  input.destroy();
  assert.equal(document.defaultView.pending.size, 0);
  assert.equal(input.element.parentElement, null);
  assert.equal(input.input.listeners.get("input").length, 0);
});
