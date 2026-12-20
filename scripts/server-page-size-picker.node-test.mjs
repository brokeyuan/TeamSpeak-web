import assert from "node:assert/strict";
import test from "node:test";

import {
  createPageSizePicker,
  DEFAULT_SERVER_PAGE_SIZE,
  SERVER_PAGE_SIZE_OPTIONS,
} from "../public/js/server-page-size-picker.js";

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
  contains(name) {
    return this.values.has(name);
  }
  toggle(name, force) {
    const enabled = force === undefined ? !this.values.has(name) : Boolean(force);
    if (enabled) this.values.add(name);
    else this.values.delete(name);
    return enabled;
  }
}

class FakeEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.key = options.key ?? "";
    this.target = options.target ?? null;
    this.relatedTarget = options.relatedTarget ?? null;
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

class FakeDocument {
  constructor() {
    this.activeElement = null;
    this.defaultView = { innerHeight: 900 };
    this.listeners = new Map();
  }
  createElement(tagName) {
    return new FakeElement(tagName, this);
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
    const event = new FakeEvent(type, options);
    for (const listener of this.listeners.get(type) ?? []) listener(event);
    return event;
  }
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.parentElement = null;
    this.classList = new FakeClassList();
    this.className = "";
    this.attributes = new Map();
    this.listeners = new Map();
    this.textContent = "";
    this.hidden = false;
    this.id = "";
    this.tabIndex = -1;
    this.scrollTop = 0;
    this.style = {};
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
  replaceChildren(...children) {
    this.children = [];
    this.append(...children);
  }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter(child => child !== this);
    this.parentElement = null;
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === "id") this.id = String(value);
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
    if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = null;
  }
  contains(candidate) {
    if (candidate === this) return true;
    return this.children.some(child => child.contains(candidate));
  }
  getBoundingClientRect() {
    return this.rect ?? { top: 500, bottom: 526 };
  }
}

function fixture(options = {}) {
  const document = new FakeDocument();
  const host = document.createElement("div");
  document.activeElement = document.createElement("body");
  const changes = [];
  const picker = createPageSizePicker({
    host,
    value: 25,
    onChange: (...args) => changes.push(args),
    ...options,
  });
  return { document, host, picker, changes };
}

test("renders the native single-label multiselect contract and default page sizes", () => {
  const { picker } = fixture();
  const root = picker.element;
  const listbox = picker.listbox;

  assert.equal(picker.value, 25);
  assert.equal(root.className, "multiselect ts-select-small");
  assert.equal(root.getAttribute("role"), "combobox");
  assert.equal(root.getAttribute("aria-owns"), listbox.id);
  assert.equal(root.getAttribute("aria-haspopup"), null);
  assert.equal(root.getAttribute("aria-expanded"), null);
  assert.equal(root.children[1].children[0].className, "multiselect__tags-wrap");
  assert.equal(root.children[1].children[0].style.display, "none");
  assert.equal(root.children[1].children[1].className, "multiselect__spinner");
  assert.equal(root.children[1].children[1].style.display, "none");
  assert.equal(root.children[1].children[2].className, "multiselect__single");
  assert.equal(root.children[1].children[2].textContent, "25");
  assert.equal(picker.menu.style.display, "none");
  assert.equal(listbox.children.length, 6);
  assert.equal(listbox.children[0].children[0].getAttribute("role"), null);
  assert.equal(listbox.children[0].getAttribute("role"), "option");
  assert.match(listbox.children[0].id, /^\d+-0$/);
  assert.deepEqual(
    listbox.children.map(element => element.children[0].children[0].textContent),
    SERVER_PAGE_SIZE_OPTIONS.map(String),
  );
  assert.equal(
    listbox.children[1].children[0].classList.contains("multiselect__option--selected"),
    true,
  );
  assert.equal(listbox.children[1].getAttribute("aria-selected"), null);
  assert.equal(DEFAULT_SERVER_PAGE_SIZE, 25);
});

test("focus opens the menu and Up/Down movement is bounded like vue-multiselect", () => {
  const { document, picker } = fixture();
  const root = picker.element;

  root.focus();
  assert.equal(picker.isOpen, true);
  assert.equal(picker.menu.style.display, "block");
  assert.equal(root.getAttribute("aria-activedescendant"), null);

  const down = root.dispatch("keydown", { key: "ArrowDown" });
  assert.equal(down.defaultPrevented, true);

  for (let index = 0; index < 10; index += 1) root.dispatch("keydown", { key: "ArrowDown" });
  assert.equal(picker.listbox.children[5].children[0].classList.contains("multiselect__option--highlight"), true);

  for (let index = 0; index < 10; index += 1) root.dispatch("keydown", { key: "ArrowUp" });
  assert.equal(picker.listbox.children[0].children[0].classList.contains("multiselect__option--highlight"), true);
  assert.equal(document.activeElement, root);
});

test("Enter selects the highlighted option, emits once and restores trigger focus", () => {
  const { document, picker, changes } = fixture();
  const root = picker.element;

  root.focus();
  for (let index = 0; index < 3; index += 1) root.dispatch("keydown", { key: "ArrowDown" });
  const enter = root.dispatch("keypress", { key: "Enter" });

  assert.equal(enter.defaultPrevented, false);
  assert.equal(enter.propagationStopped, true);
  assert.equal(picker.value, 100);
  assert.equal(root.children[1].children[2].textContent, "100");
  assert.deepEqual(changes, [[100, 25, "keyboard"]]);
  assert.equal(picker.isOpen, false);
  assert.equal(picker.menu.style.display, "none");
  assert.equal(document.activeElement, root);
});

test("Escape closes the menu and restores focus without changing the value", () => {
  const { document, picker, changes } = fixture();
  const root = picker.element;

  root.focus();
  root.dispatch("keydown", { key: "ArrowDown" });
  const escape = root.dispatch("keyup", { key: "Escape" });

  assert.equal(escape.defaultPrevented, false);
  assert.equal(escape.propagationStopped, false);
  assert.equal(picker.isOpen, false);
  assert.equal(picker.value, 25);
  assert.equal(document.activeElement, root);
  assert.deepEqual(changes, []);
});

test("pointer selection chooses an option and trigger presses toggle the menu", () => {
  const { picker, changes } = fixture();
  const root = picker.element;
  const caret = root.children[0];
  const selectedValue = root.children[1].children[2];

  caret.dispatch("mousedown");
  assert.equal(picker.isOpen, true);

  selectedValue.dispatch("mousedown");
  assert.equal(picker.isOpen, false);

  caret.dispatch("mousedown");
  picker.listbox.children[5].children[0].dispatch("click");
  assert.equal(picker.value, 500);
  assert.deepEqual(changes, [[500, 25, "pointer"]]);
  assert.equal(picker.isOpen, false);
});

test("clicking trigger whitespace keeps the focused picker open", () => {
  const { document, picker } = fixture();
  const root = picker.element;

  root.focus();
  document.activeElement.dispatch("mousedown");
  assert.equal(picker.isOpen, true);
});

test("clicking outside closes the menu without stealing focus from the outside target", () => {
  const { document, picker } = fixture();
  const root = picker.element;
  const outside = document.createElement("button");

  root.focus();
  document.activeElement = outside;
  document.dispatch("mousedown", { target: outside });

  assert.equal(picker.isOpen, false);
  assert.equal(document.activeElement, outside);
});

test("blur closes the menu when focus leaves the combobox", () => {
  const { document, picker } = fixture();
  const root = picker.element;
  const outside = document.createElement("button");

  root.focus();
  root.dispatch("blur", { relatedTarget: outside });

  assert.equal(picker.isOpen, false);
  assert.equal(picker.menu.style.display, "none");
});

test("selected option remains selected and choosing it closes without a change event", () => {
  const { picker, changes } = fixture();
  picker.open({ focus: false });
  picker.listbox.children[1].children[0].dispatch("click");

  assert.equal(picker.value, 25);
  assert.equal(picker.isOpen, false);
  assert.deepEqual(changes, []);
});

test("Tab selects only after keyboard or pointer movement", () => {
  const { picker, changes } = fixture();
  const root = picker.element;

  root.focus();
  const untouchedTab = root.dispatch("keypress", { key: "Tab" });
  assert.equal(picker.isOpen, true);
  assert.equal(untouchedTab.propagationStopped, false);

  root.dispatch("keydown", { key: "ArrowDown" });
  root.dispatch("keydown", { key: "ArrowDown" });
  const dirtyTab = root.dispatch("keypress", { key: "Tab" });
  assert.equal(dirtyTab.propagationStopped, true);
  assert.equal(picker.value, 50);
  assert.equal(picker.isOpen, false);
  assert.deepEqual(changes, [[50, 25, "keyboard"]]);
});

test("position, direction and maximum height follow vue-multiselect geometry", () => {
  const { document, picker } = fixture({ maxHeight: 300, optionHeight: 40 });
  const root = picker.element;

  root.rect = { top: 140, bottom: 166 };
  document.defaultView.innerHeight = 266;
  picker.open({ focus: false });
  assert.equal(root.classList.contains("multiselect--above"), true);
  assert.equal(picker.menu.style.maxHeight, "100px");

  picker.close({ restoreFocus: false });
  root.rect = { top: 40, bottom: 66 };
  document.defaultView.innerHeight = 800;
  picker.open({ focus: false });
  assert.equal(root.classList.contains("multiselect--above"), false);
  assert.equal(picker.menu.style.maxHeight, "300px");
});

test("keyboard movement scrolls by the native 40px option-height geometry", () => {
  const { document, picker } = fixture({
    options: [10, 20, 30, 40, 50],
    maxHeight: 80,
    optionHeight: 40,
  });
  const root = picker.element;
  root.rect = { top: 120, bottom: 146 };
  document.defaultView.innerHeight = 346;
  root.focus();

  root.dispatch("keydown", { key: "ArrowDown" });
  root.dispatch("keydown", { key: "ArrowDown" });
  assert.equal(picker.menu.scrollTop, 40);

  root.dispatch("keydown", { key: "ArrowUp" });
  assert.equal(picker.menu.scrollTop, 40);
});

test("destroy removes the root and document outside-click listener", () => {
  const { document, host, picker } = fixture();
  picker.focus();

  picker.destroy();
  assert.equal(host.children.length, 0);
  assert.equal(document.listeners.get("mousedown").length, 0);
});
