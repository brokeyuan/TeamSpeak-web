import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { setupTreeSelection } from "../public/js/tree-selection.js";

const css = await readFile(new URL("../public/css/workspace-actions.css", import.meta.url), "utf8");

class FakeClassList {
  #values = new Set();

  add(...names) {
    for (const name of names) this.#values.add(name);
  }

  remove(...names) {
    for (const name of names) this.#values.delete(name);
  }

  toggle(name, force) {
    const active = force ?? !this.#values.has(name);
    if (active) this.#values.add(name);
    else this.#values.delete(name);
    return active;
  }

  contains(name) {
    return this.#values.has(name);
  }
}

class FakeElement {
  constructor({ text = "", top = 0, height = 40, visible = true } = {}) {
    this.classList = new FakeClassList();
    this.dataset = {};
    this.attributes = new Map();
    this.children = [];
    this.listeners = new Map();
    this.textContent = text;
    this.rect = { top, left: 0, width: 100, height };
    this.visible = visible;
    this.draggable = false;
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  append(...children) {
    this.children.push(...children);
  }

  contains(node) {
    return node === this || this.children.some(child => child.contains(node));
  }

  getBoundingClientRect() {
    return {
      top: this.rect.top,
      left: this.rect.left,
      width: this.rect.width,
      height: this.rect.height,
    };
  }

  getClientRects() {
    return this.visible ? [this.rect] : [];
  }

  querySelectorAll(selector) {
    if (selector !== "[data-tree-key]") return [];
    return this.children.filter(child => child.dataset.treeKey);
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  fire(type, properties = {}) {
    const event = {
      currentTarget: this,
      target: this,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
      ...properties,
    };
    for (const listener of this.listeners.get(type) ?? []) listener(event);
    return event;
  }
}

function createHarness({ memberDetail = true } = {}) {
  const root = new FakeElement();
  const rightRoot = new FakeElement();
  const drops = [];
  let starts = 0;
  let finishes = 0;
  let dropBehavior = null;
  let channelCreateBehavior = null;
  const channelCreates = [];
  const channels = new Map([
    ["1", { id: "1", parentID: "0", order: "0" }],
    ["2", { id: "2", parentID: "0", order: "1" }],
    ["3", { id: "3", parentID: "0", order: "2" }],
    ["4", { id: "4", parentID: "0", order: "3" }],
  ]);
  const members = new Map([
    [1, { id: 1, cid: "1", uid: "member-one" }],
    [2, { id: 2, cid: "1", uid: "member-two" }],
    [3, { id: 3, cid: "3", uid: "member-three" }],
    [4, { id: 4, cid: "3", uid: "member-four" }],
  ]);
  const selection = setupTreeSelection(root, {
    member: id => members.get(id),
    channel: id => channels.get(id),
    selectionRoots: () => [rightRoot],
    hasActiveMemberDetail: () => memberDetail,
    selectionKeys: () => [
      "c:1", "m:1", "m:2",
      "c:2",
      "c:3", "m:3", "m:4",
      "c:4",
    ],
    start: () => { starts += 1; },
    finish: () => { finishes += 1; },
    drop: (destination, placement, payload) => {
      drops.push({ destination, placement, payload });
      return dropBehavior?.({ destination, placement, payload });
    },
    createChannelDrop: (destination, placement, payload) => {
      channelCreates.push({ destination, placement, payload });
      return channelCreateBehavior?.({ destination, placement, payload });
    },
  });
  const rows = new Map();
  const instances = new Map();

  function add(key, options = {}) {
    const { container = "tree", ...elementOptions } = options;
    const item = new FakeElement(elementOptions);
    const dropZone = options.dropZone === false ? undefined : new FakeElement();
    dropZone?.append(item);
    selection.bind(item, key, dropZone);
    (container === "clients" ? rightRoot : root).append(item);
    const row = { item, dropZone, container };
    if (!rows.has(key)) rows.set(key, row);
    const keyInstances = instances.get(key) ?? [];
    keyInstances.push(row);
    instances.set(key, keyInstances);
    return row;
  }

  add("c:1");
  add("c:2");
  add("c:3");
  add("c:4");
  add("m:1", { dropZone: false });
  add("m:2", { dropZone: false });
  add("m:3", { dropZone: false, container: "clients" });
  add("m:4", { dropZone: false, container: "clients" });

  return {
    root,
    rightRoot,
    selection,
    channels,
    members,
    rows,
    instances,
    add,
    drops,
    channelCreates,
    starts: () => starts,
    finishes: () => finishes,
    setDropBehavior: behavior => { dropBehavior = behavior; },
    setChannelCreateBehavior: behavior => { channelCreateBehavior = behavior; },
  };
}

function transfer() {
  return {
    data: new Map(),
    dragImages: [],
    dropEffect: "none",
    effectAllowed: "none",
    get types() { return [...this.data.keys()]; },
    setData(type, value) { this.data.set(type, String(value)); },
    getData(type) { return this.data.get(type) ?? ""; },
    setDragImage(node, x, y) { this.dragImages.push({ node, x, y }); },
  };
}

function click(selection, key, modifiers = {}) {
  return selection.click({ ctrlKey: false, metaKey: false, shiftKey: false, ...modifiers }, key);
}

function selectedRows(harness, key) {
  return (harness.instances.get(key) ?? [])
    .map(row => row.item)
    .filter(row => row.classList.contains("tree-multi-selected"));
}

function selectedKeys(harness) {
  return [...new Set(
    [...harness.root.children, ...harness.rightRoot.children]
      .filter(row => row.classList.contains("tree-multi-selected"))
      .map(row => row.dataset.treeKey),
  )];
}

function drag(rows, selection, sourceKey, targetKey = null, y = null, options = {}) {
  const dataTransfer = options.dataTransfer ?? transfer();
  rows.get(sourceKey).item.fire("dragstart", { dataTransfer });
  if (!targetKey) return dataTransfer;
  const target = rows.get(targetKey);
  target.item.rect.top = options.top ?? 0;
  target.item.rect.height = options.height ?? 40;
  return target.dropZone.fire("dragover", {
    target: options.target ?? target.item,
    clientY: y ?? target.item.rect.top + target.item.rect.height / 2,
    dataTransfer,
  });
}

function channelCreateTransfer(name = "QA channel") {
  const dataTransfer = transfer();
  dataTransfer.setData("x-ts-dnd-type/channel-create", "channel-create");
  dataTransfer.setData("x-ts-channel-name", name);
  return dataTransfer;
}

test("shift range contains only members in logical tree order", () => {
  const harness = createHarness();

  assert.equal(click(harness.selection, "m:1"), false);
  assert.equal(click(harness.selection, "m:3", { shiftKey: true }), true);

  assert.deepEqual(selectedKeys(harness), ["m:1", "m:2", "m:3"]);
  assert.deepEqual(harness.selection.memberIds(), [1, 2, 3]);
});

test("reverse shift range works from the client list back to the channel tree", () => {
  const harness = createHarness();

  click(harness.selection, "m:3");
  click(harness.selection, "m:1", { shiftKey: true });

  assert.deepEqual(selectedKeys(harness), ["m:1", "m:2", "m:3"]);
});

test("shift range keeps hidden rows in the logical order", () => {
  const harness = createHarness();
  harness.rows.get("m:1").item.visible = false;

  click(harness.selection, "m:1");
  click(harness.selection, "m:3", { shiftKey: true });

  assert.deepEqual(selectedKeys(harness), ["m:1", "m:2", "m:3"]);
  assert.deepEqual(harness.selection.memberIds(), [1, 2, 3]);
  assert.equal(selectedRows(harness, "m:1").length, 1);
});

test("duplicate member keys occupy one logical position and paint every copy", () => {
  const harness = createHarness();
  harness.add("m:3", { dropZone: false });

  click(harness.selection, "m:1");
  click(harness.selection, "m:4", { shiftKey: true });

  assert.deepEqual(selectedKeys(harness), ["m:1", "m:2", "m:3", "m:4"]);
  assert.equal(selectedRows(harness, "m:3").length, 2);
  assert.deepEqual(harness.selection.memberIds(), [1, 2, 3, 4]);
});

test("deselect keeps the last range origin across both panes until disconnect", () => {
  const harness = createHarness();
  const { selection } = harness;
  click(selection, "m:1");
  click(selection, "m:3", { shiftKey: true });
  selection.clear();
  assert.deepEqual(selectedKeys(harness), []);
  click(selection, "m:4", { shiftKey: true });
  assert.deepEqual(selection.memberIds(), [3, 4]);

  selection.clear({ resetAnchor: true });
  click(selection, "m:2", { shiftKey: true });
  assert.deepEqual(selection.memberIds(), [1, 2]);
});

test("first shift starts at the beginning and reverse range keeps its endpoint last", () => {
  const { selection } = createHarness();
  click(selection, "m:3", { shiftKey: true });
  assert.deepEqual(selection.memberIds(), [1, 2, 3]);
  click(selection, "m:2", { shiftKey: true });
  assert.deepEqual(selection.memberIds(), [1, 2]);
  click(selection, "m:4");
  click(selection, "m:1", { shiftKey: true });
  assert.deepEqual(selection.memberIds(), [2, 3, 4, 1]);
});

const additive = /mac/i.test(globalThis.navigator?.platform ?? "") ? { metaKey: true } : { ctrlKey: true };

test("additive selection carries the open detail into both panes and the drag payload", () => {
  const harness = createHarness();
  const { selection, rows } = harness;
  harness.add("m:3", { dropZone: false });
  click(selection, "m:3");
  click(selection, "m:1", additive);
  assert.deepEqual(selection.memberIds(), [3, 1]);
  assert.equal(selectedRows(harness, "m:3").length, 2);
  const data = drag(rows, selection, "m:1");
  assert.equal(data.getData("x-ts-client-id"), "3,1");
});

test("additive click toggles the active member and ignores the other platform's modifier", () => {
  const { selection } = createHarness();
  click(selection, "m:1");
  click(selection, "m:1", additive);
  assert.deepEqual(selection.memberIds(), []);
  click(selection, "m:1");
  click(selection, "m:3", additive);
  assert.deepEqual(selection.memberIds(), [1, 3]);
  click(selection, "m:4", additive.metaKey ? { ctrlKey: true } : { metaKey: true });
  assert.deepEqual(selection.memberIds(), [1, 3]);
  click(selection, "m:3", additive);
  assert.deepEqual(selection.memberIds(), [1]);
  click(selection, "m:4", { shiftKey: true });
  assert.deepEqual(selection.memberIds(), [1, 2, 3, 4]);
});

test("an origin without an active client detail is excluded from additive selection", () => {
  const { selection } = createHarness({ memberDetail: false });
  click(selection, "m:1");
  click(selection, "m:3", additive);
  assert.deepEqual(selection.memberIds(), [3]);
});

test("channel and member range origins follow the native type filter", () => {
  const harness = createHarness();

  click(harness.selection, "c:1");
  assert.equal(click(harness.selection, "m:2", { shiftKey: true }), true);
  assert.deepEqual(selectedKeys(harness), []);
  assert.deepEqual(harness.selection.memberIds(), []);

  click(harness.selection, "m:1");
  assert.equal(click(harness.selection, "c:2", { ctrlKey: true }), true);
  assert.equal(click(harness.selection, "c:3", { shiftKey: true }), true);
  assert.deepEqual(selectedKeys(harness), ["m:1", "m:2"]);
  assert.equal(selectedKeys(harness).some(key => key.startsWith("c:")), false);
});

test("shift advances the batch origin and ctrl-shift uses the same range toggle", () => {
  const harness = createHarness();

  click(harness.selection, "m:1");
  click(harness.selection, "m:3", { shiftKey: true });
  assert.deepEqual(selectedKeys(harness), ["m:1", "m:2", "m:3"]);

  click(harness.selection, "m:2", { shiftKey: true });
  assert.deepEqual(selectedKeys(harness), ["m:1", "m:2"]);

  click(harness.selection, "m:3", { shiftKey: true, ctrlKey: true });
  assert.deepEqual(selectedKeys(harness), ["m:1", "m:2", "m:3"]);
});

test("channel drag stays on its primary channel while member drag uses only members", async () => {
  const harness = createHarness();
  click(harness.selection, "c:1", { ctrlKey: true });
  click(harness.selection, "m:1", additive);

  let dataTransfer = transfer();
  drag(harness.rows, harness.selection, "c:1", "c:2", 20, { dataTransfer });
  harness.rows.get("c:2").dropZone.fire("drop", { clientY: 20, dataTransfer });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.drops.at(-1).payload, { members: [], channels: ["1"] });

  dataTransfer = transfer();
  drag(harness.rows, harness.selection, "m:1", "c:3", 2, { dataTransfer });
  assert.equal(harness.rows.get("c:3").item.dataset.treeDrop, "inside");
  harness.rows.get("c:3").dropZone.fire("drop", { clientY: 2, dataTransfer });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.drops.at(-1).payload, { members: [harness.members.get(1)], channels: [] });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.selection.memberIds(), []);
});

test("channel drag data exposes the native TeamSpeak selection types and content-node drag image", () => {
  const harness = createHarness();
  click(harness.selection, "c:1", { ctrlKey: true });
  click(harness.selection, "c:2", { ctrlKey: true });
  click(harness.selection, "m:1", additive);
  const dataTransfer = transfer();
  const source = harness.rows.get("c:1").item;
  source.rect = { top: 10, left: 20, width: 120, height: 40 };
  source.fire("dragstart", { dataTransfer, clientX: 5, clientY: 2 });

  assert.deepEqual(JSON.parse(dataTransfer.data.get("text/plain")), {
    type: "channel",
    sc_handler_id: 0,
    channel_id: "1",
  });
  assert.equal(dataTransfer.data.get("x-ts-dnd-type/channel"), "channel");
  assert.equal(dataTransfer.data.get("x-ts-dnd-type-id"), "channel");
  assert.equal(dataTransfer.data.get("x-ts-client-id"), "");
  assert.equal(dataTransfer.data.get("x-ts-channel-id"), "1");
  assert.equal(dataTransfer.data.get("x-ts-channel/1"), "1");
  assert.equal(dataTransfer.data.has("x-ts-channel/2"), false);
  assert.equal(dataTransfer.data.get("x-ts-schandler/0"), "0");
  assert.equal(dataTransfer.data.get("x-ts-schandler-id"), "0");
  assert.deepEqual(dataTransfer.dragImages.map(image => [image.node, image.x, image.y]), [[source, -15, -8]]);
});

test("client drag data uses the native client type and includes its current channel", () => {
  const harness = createHarness();
  const dataTransfer = transfer();
  const source = harness.rows.get("m:1").item;
  source.fire("dragstart", { dataTransfer });

  assert.deepEqual(JSON.parse(dataTransfer.data.get("text/plain")), {
    type: "client",
    sc_handler_id: 0,
    client_id: "1",
    channel_id: "1",
  });
  assert.equal(dataTransfer.data.get("x-ts-dnd-type/client"), "client");
  assert.equal(dataTransfer.data.get("x-ts-dnd-type-id"), "client");
  assert.equal(dataTransfer.data.get("x-ts-client/1"), "1");
  assert.equal(dataTransfer.data.get("x-ts-client-id"), "1");
  assert.equal(dataTransfer.data.get("x-ts-channel-id"), "");
  assert.equal(dataTransfer.data.get("x-ts-channel/1"), "1");
  assert.equal(dataTransfer.data.get("x-ts-schandler/0"), "0");
  assert.equal(dataTransfer.dragImages.length, 0);
});

test("a row being renamed cannot start a tree drag", () => {
  const harness = createHarness();
  const source = harness.rows.get("m:1").item;
  source.classList.add("tree-person-editing");
  const dataTransfer = transfer();
  const event = source.fire("dragstart", { dataTransfer });

  assert.equal(event.defaultPrevented, true);
  assert.equal(event.propagationStopped, true);
  assert.equal(dataTransfer.effectAllowed, "none");
  assert.equal(dataTransfer.data.size, 0);
  assert.equal(harness.starts(), 0);
  assert.equal(harness.selection.isDragging(), false);
});

test("member selection stays active until the per-item drop operation finishes", async () => {
  const harness = createHarness();
  let finishDrop;
  harness.setDropBehavior(() => new Promise(resolve => { finishDrop = resolve; }));
  click(harness.selection, "m:1", additive);
  const dataTransfer = transfer();
  drag(harness.rows, harness.selection, "m:1", "c:3", 20, { dataTransfer });

  harness.rows.get("c:3").dropZone.fire("drop", { clientY: 20, dataTransfer });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.selection.memberIds(), [1]);
  assert.equal(harness.selection.isDragging(), true);
  assert.equal(harness.root.classList.contains("tree-dragging"), false);
  assert.equal(harness.finishes(), 0);

  finishDrop();
  await new Promise(resolve => setTimeout(resolve, 0));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.selection.memberIds(), []);
  assert.equal(harness.selection.isDragging(), false);
  assert.equal(harness.finishes(), 1);
  assert.equal(harness.selection.ignoreClick(), false);
});

test("channel-create drag is protected through the asynchronous drop and finishes once", async () => {
  const harness = createHarness();
  let finishCreate;
  harness.setChannelCreateBehavior(() => new Promise(resolve => { finishCreate = resolve; }));
  const dataTransfer = channelCreateTransfer();

  const over = harness.root.fire("dragover", { clientY: 20, dataTransfer });
  assert.equal(over.defaultPrevented, true);
  assert.equal(harness.selection.isDragging(), true);

  const drop = harness.root.fire("drop", { clientY: 20, dataTransfer });
  assert.equal(drop.defaultPrevented, true);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.channelCreates, [{
    destination: "0",
    placement: "bottom",
    payload: {
      name: "QA channel",
      isPassword: false,
      password: "",
      permanent: false,
      semiPermanent: false,
    },
  }]);
  assert.equal(harness.selection.isDragging(), true);
  assert.equal(harness.finishes(), 0);

  finishCreate();
  await new Promise(resolve => setTimeout(resolve, 0));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(harness.selection.isDragging(), false);
  assert.equal(harness.finishes(), 1);
  assert.equal(harness.selection.ignoreClick(), false);
});

test("a channel source remains in the drag payload when its tree row is hidden", async () => {
  const harness = createHarness();
  harness.rows.get("c:1").item.visible = false;
  const dataTransfer = transfer();
  drag(harness.rows, harness.selection, "c:1", "c:4", 20, { dataTransfer });
  harness.rows.get("c:4").dropZone.fire("drop", { clientY: 20, dataTransfer });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.drops.at(-1).payload, { members: [], channels: ["1"] });
});

test("channel placement uses before, inside, and after hit zones", () => {
  for (const [y, placement] of [[4, "before"], [20, "inside"], [36, "after"]]) {
    const harness = createHarness();
    click(harness.selection, "c:1", { ctrlKey: true });
    const event = drag(harness.rows, harness.selection, "c:1", "c:4", y);
    assert.equal(event.defaultPrevented, true);
    assert.equal(harness.rows.get("c:4").item.dataset.treeDrop, placement);
  }
});

test("channel placement uses the content-node center and strict quarter-height boundaries", () => {
  for (const [y, placement] of [[9, "before"], [10, "before"], [11, "inside"], [29, "inside"], [30, "after"], [31, "after"]]) {
    const harness = createHarness();
    click(harness.selection, "c:1", { ctrlKey: true });
    harness.rows.get("c:4").dropZone.rect = { top: -100, left: 0, width: 400, height: 300 };
    const event = drag(harness.rows, harness.selection, "c:1", "c:4", y, {
      target: harness.rows.get("c:4").item,
      top: 0,
      height: 40,
    });
    assert.equal(event.defaultPrevented, true);
    assert.equal(harness.rows.get("c:4").item.dataset.treeDrop, placement);
    assert.equal(event.dataTransfer.dropEffect, "none");
  }
});

test("a nested dragstart target cannot start a tree drag", () => {
  const harness = createHarness();
  const source = harness.rows.get("c:1").item;
  const transfer = new Map();
  const dataTransfer = {
    types: [],
    setData(type, value) {
      transfer.set(type, String(value));
    },
    setDragImage() {
      assert.fail("nested targets must not set a drag image");
    },
  };
  const event = source.fire("dragstart", {
    dataTransfer,
    target: new FakeElement(),
  });
  assert.equal(event.defaultPrevented, false);
  assert.equal(transfer.size, 0);
  assert.equal(harness.selection.isDragging(), false);
});

test("the row shell always resolves to after while only the content node uses three zones", () => {
  const harness = createHarness();
  click(harness.selection, "c:1", { ctrlKey: true });
  const event = drag(harness.rows, harness.selection, "c:1", "c:4", 4, {
    target: new FakeElement(),
  });
  assert.equal(event.defaultPrevented, true);
  assert.equal(harness.rows.get("c:4").item.dataset.treeDrop, "after");
});

test("channel controls inside the row shell use the content-node center geometry", () => {
  const harness = createHarness();
  click(harness.selection, "c:1", { ctrlKey: true });
  const fold = new FakeElement();
  harness.rows.get("c:4").dropZone.append(fold);
  const event = drag(harness.rows, harness.selection, "c:1", "c:4", 20, {
    target: fold,
  });
  assert.equal(event.defaultPrevented, true);
  assert.equal(harness.rows.get("c:4").item.dataset.treeDrop, "inside");
});

test("only the primary channel controls target validity and no-op ordering", () => {
  const harness = createHarness();

  let event = drag(harness.rows, harness.selection, "c:1", "c:2", 4);
  assert.equal(event.defaultPrevented, false);
  assert.equal(harness.rows.get("c:2").item.dataset.treeDrop, undefined);

  event = drag(harness.rows, harness.selection, "c:1", "c:2", 20);
  assert.equal(event.defaultPrevented, true);
  assert.equal(harness.rows.get("c:2").item.dataset.treeDrop, "inside");
  harness.selection.endDrag();

  harness.channels.get("4").parentID = "1";
  event = drag(harness.rows, harness.selection, "c:1", "c:4", 20);
  assert.equal(event.defaultPrevented, false);
  assert.equal(harness.rows.get("c:4").item.dataset.treeDrop, undefined);
});

test("drag cleanup is immediate and suppresses the synthetic click", async () => {
  const harness = createHarness();
  click(harness.selection, "c:1", { ctrlKey: true });
  const dataTransfer = transfer();
  drag(harness.rows, harness.selection, "c:1", "c:3", 20, { dataTransfer });
  assert.equal(harness.root.classList.contains("tree-dragging"), true);
  assert.equal(harness.rows.get("c:3").item.dataset.treeDrop, "inside");

  harness.rows.get("c:3").dropZone.fire("drop", { clientY: 20, dataTransfer });
  assert.equal(harness.root.classList.contains("tree-dragging"), false);
  assert.equal(harness.rows.get("c:3").item.dataset.treeDrop, undefined);
  assert.equal(harness.selection.ignoreClick(), true);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(harness.selection.ignoreClick(), false);
  assert.equal(harness.starts(), 1);
  assert.equal(harness.finishes(), 1);
});

test("ending a channel-create drag clears the tree-wide drop affordance", () => {
  const harness = createHarness();
  harness.root.classList.add("tree-create-drop");
  harness.selection.endDrag();
  assert.equal(harness.root.classList.contains("tree-create-drop"), false);
});

test("drag styling matches the native instantaneous drop marker", () => {
  assert.match(css, /#channel-tree\.tree-dragging \.channel-item,[\s\S]*?#channel-tree\.tree-dragging \.tree-person \{ transform: none; transition: none; \}/);
  assert.match(css, /#channel-tree \.tree-person\.ts-dnd-drag-into::after \{[\s\S]*?border: 1px solid rgb\(41 194 255 \/ 50%\);[\s\S]*?border-radius: 2px;[\s\S]*?background: rgb\(60 34 204 \/ 10%\);/);
  assert.match(css, /#channel-tree \[data-file-tree-drop\]::after/);
  assert.match(css, /#channel-tree \.channel-item\.ts-dnd-treeitem-border-top::before/);
  assert.match(css, /#channel-tree \.tree-person\.ts-dnd-treeitem-border-top::before/);
  const markerRules = css.match(/#channel-tree \.channel-item\.ts-dnd-[^}]+\}/g)?.join("\n") ?? "";
  assert.doesNotMatch(markerRules, /(?:animation|transition)\s*:/);
});
