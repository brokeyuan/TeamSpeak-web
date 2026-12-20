import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  freezeMenuAttachment,
  shouldReopenChannelMenuAfterDialog,
} from "../public/js/workspace-actions.js";

const source = await readFile(new URL("../public/js/workspace-actions.js", import.meta.url), "utf8");

function sourceBlock(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  assert.notEqual(to, -1, `missing source marker: ${end}`);
  return source.slice(from, to).trim();
}

const managementDialogBlock = sourceBlock(
  "  function managementDialog(target, item, action, { onDeleteClose, point } = {}) {",
  "  function volumeMenu(client) {",
);
const channelBlock = sourceBlock(
  "  async function channelContextMenu(event, channel, display = {}) {",
  "  function batchLabel(key, values = {}) {",
);
const openMenuBlock = sourceBlock(
  "  function openMenu(",
  "  function hideDeleteConfirmation() {",
);
const deleteConfirmationBlock = sourceBlock(
  "  function openChannelDeleteConfirmation(target, item, onDeleteClose, point) {",
  "  function disableMenuActions(keys) {",
);

function element(tagName = "div") {
  return {
    tagName,
    children: [],
    hidden: false,
    isConnected: true,
    value: "",
    disabled: false,
    append(...children) {
      this.children.push(...children);
    },
    setAttribute() {},
    focus() {},
  };
}

function createManagementDialogHarness({ result, refreshWorkspace, applyError = null }) {
  const events = [];
  const closeListeners = [];
  let operation;
  let refreshRelease;
  let deleteRequest;
  const dialog = {
    open: false,
    addEventListener(type, listener) {
      if (type === "close") closeListeners.push(listener);
    },
    close() {
      events.push("close");
      this.open = false;
      for (const listener of closeListeners.splice(0)) listener();
    },
  };
  const submitButton = { disabled: false };
  const api = {
    applyAction: () => applyError ? Promise.reject(applyError) : Promise.resolve(result),
    refreshWorkspace: () => {
      events.push("refresh");
      if (!refreshWorkspace) return undefined;
      return new Promise(resolve => {
        refreshRelease = resolve;
      });
    },
  };
  const managementDialog = new Function(
    "api",
    "copy",
    "actionFields",
    "document",
    "mode",
    "openDialog",
    "dialog",
    "footer",
    "shouldReopenChannelMenuAfterDialog",
    "openChannelDeleteConfirmation",
    `${managementDialogBlock}\nreturn managementDialog;`,
  )(
    api,
    key => key === "deletePrompt" ? "Delete {name}?" : key,
    {},
    { createElement: element },
    null,
    (_title, _content, submittedOperation, submitKey) => {
      operation = submittedOperation;
      dialog.open = true;
      events.push(`open:${submitKey}`);
    },
    dialog,
    { querySelector: () => submitButton },
    shouldReopenChannelMenuAfterDialog,
    (target, item, onClose, point) => {
      deleteRequest = { target, item, onClose, point };
    },
  );

  return {
    api,
    dialog,
    events,
    managementDialog,
    submit() {
      return operation();
    },
    deleteRequest() {
      return deleteRequest;
    },
    releaseRefresh() {
      refreshRelease();
    },
  };
}

async function flushTasks() {
  await new Promise(resolve => setImmediate(resolve));
}

test("menu attachment freezes context-menu coordinates before async work", () => {
  const event = {
    type: "contextmenu",
    clientX: 311,
    clientY: 277,
    currentTarget: {
      getBoundingClientRect() {
        throw new Error("pointer coordinates must not read layout");
      },
    },
  };

  const attachment = freezeMenuAttachment(event);
  event.clientX = 901;
  event.clientY = 902;

  assert.deepEqual(attachment, { x: 311, y: 277 });
  assert.equal(Object.isFrozen(attachment), true);
});

test("openMenu positions from the frozen attachment instead of trigger geometry", () => {
  const menu = {
    hidden: true,
    setAttribute() {},
  };
  const openMenuHarness = new Function(
    "freezeMenuAttachment",
    "closeMenu",
    "hideMemberInputPopup",
    "menu",
    "displayMenu",
    `let trigger = null;
let activeMenu = null;
let menuPoint;
${openMenuBlock}
return {
  openMenu,
  getPoint: () => menuPoint,
};`,
  )(
    freezeMenuAttachment,
    () => {},
    () => {},
    menu,
    () => {},
  );
  const event = {
    type: "contextmenu",
    clientX: 901,
    clientY: 902,
    attachment: { x: 311, y: 277 },
    currentTarget: {
      getBoundingClientRect() {
        throw new Error("frozen attachment must not be replaced by layout");
      },
    },
    preventDefault() {},
    stopPropagation() {},
  };

  openMenuHarness.openMenu(event, "Member", "member", [["poke", () => {}]]);

  assert.deepEqual(openMenuHarness.getPoint(), { x: 311, y: 277 });
});

test("delete dialog reopens only after cancellation or failure", () => {
  assert.equal(shouldReopenChannelMenuAfterDialog("deleteChannel", "cancel"), true);
  assert.equal(shouldReopenChannelMenuAfterDialog("deleteChannel", "failure"), true);
  assert.equal(shouldReopenChannelMenuAfterDialog("deleteChannel", "success"), false);
  assert.equal(shouldReopenChannelMenuAfterDialog("kickFromServer", "failure"), false);
});

test("channel deletion routes to the native warning menu without opening a modal dialog", () => {
  const harness = createManagementDialogHarness({ result: { error: "" } });
  const closeEvents = [];
  harness.managementDialog(
    { kind: "channel", id: "7" },
    { id: "7", name: "Hall" },
    "deleteChannel",
    { onDeleteClose: event => closeEvents.push(event) },
  );

  const request = harness.deleteRequest();

  assert.deepEqual(harness.events, []);
  assert.deepEqual(request.target, { kind: "channel", id: "7" });
  assert.deepEqual(request.item, { id: "7", name: "Hall" });
  request.onClose({ outcome: "cancel", message: "" });
  assert.deepEqual(closeEvents, [{ outcome: "cancel", message: "" }]);
});

test("delete failure still routes through the warning menu callback", () => {
  const harness = createManagementDialogHarness({ result: { error: "Channel is not empty" } });
  const closeEvents = [];
  harness.managementDialog(
    { kind: "channel", id: "7" },
    { id: "7", name: "Hall" },
    "deleteChannel",
    { onDeleteClose: event => closeEvents.push(event) },
  );

  harness.deleteRequest().onClose({
    outcome: "failure",
    message: "Channel is not empty",
  });
  assert.deepEqual(closeEvents, [{
    outcome: "failure",
    message: "Channel is not empty",
  }]);
});

test("delete confirmation resets its pending guard before every open", () => {
  const reset = deleteConfirmationBlock.indexOf("deleteConfirmationPending = false;");
  const point = deleteConfirmationBlock.indexOf("deleteConfirmationPoint =");

  assert.ok(reset >= 0);
  assert.ok(point > reset);
});

test("delete warning uses the native cancel, warning title, preformatted prompt, and warning action", () => {
  assert.match(source, /tsv-user-input-dialog tsv-list tsv-list-compact tsv-no-padding/);
  assert.match(source, /tsv-item-container tsv-action tsv-action-primary/);
  assert.match(source, /class="tsv-item-accessory"/);
  assert.match(source, /class="tsv-item-highlight"/);
  assert.match(source, /data-action="cancelDeleteChannel"/);
  assert.match(source, /<div class="tsv-user-input-dialog-title"/);
  assert.match(source, /<div class="tsv-user-input-dialog-subtitle"[^>]*><pre><\/pre><\/div>/);
  assert.match(source, /class="tsv-button tsv-button-filled-warning"/);
  assert.match(source, /class="tsv-button-content tsv-flex tsv-flex-snd-center"/);
  assert.match(source, /copy\("warning"\)/);
  assert.match(source, /copy\("deletePrompt"\)\.replace\("\{name\}"/);
});

test("channel delete callback replays the same trigger, coordinates, and display", async () => {
  const channel = { id: "7", name: "Hall", isRemoved: false };
  const trigger = element("button");
  const openedMenus = [];
  const activeMenu = { status: null, permissions: null };
  let managementRequest;
  let displayed = 0;
  const api = {
    canWhisper: () => false,
    isCurrentChannel: () => true,
    showChannel: () => {},
    findChannel: () => {},
    channelEmpty: () => false,
    readPermissions: async () => ({
      channel,
      permissions: { actions: [], channel: { canDelete: true } },
    }),
    refreshWorkspace() {},
  };
  const channelContextMenu = new Function(
    "api",
    "openMenu",
    "freezeMenuAttachment",
    "managementDialog",
    "whisperMenu",
    "openChannelFiles",
    "openChannelPermissions",
    "openCreateChannelMenu",
    "closeMenu",
    "activeMenu",
    "menu",
    "displayMenu",
    "copy",
    "channelMenuRequest",
    `${channelBlock}\nreturn channelContextMenu;`,
  )(
    api,
    (event, title, kind, actions, sections) => {
      openedMenus.push({ event, title, kind, actions, sections });
      Object.assign(activeMenu, { title, kind, actions, sections, status: null, permissions: null });
    },
    freezeMenuAttachment,
    (_target, _item, _action, options) => {
      managementRequest = options;
    },
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    activeMenu,
    { querySelector: () => null },
    () => {
      displayed += 1;
    },
    key => key,
    0,
  );
  const event = {
    type: "contextmenu",
    clientX: 311,
    clientY: 277,
    currentTarget: trigger,
    preventDefault() {},
    stopPropagation() {},
  };

  const pending = channelContextMenu(event, channel, { findInTree: true });
  event.clientX = 901;
  event.clientY = 902;
  await pending;
  const deleteAction = openedMenus[0].actions
    .find(([key]) => key === "deleteChannelAction")[1];
  deleteAction({ type: "click", clientX: 340, clientY: 326 });
  assert.deepEqual(
    managementRequest.point,
    { x: 311, y: 277 },
    "native TS6 anchors deletion to the original channel-menu event",
  );
  const logged = [];
  const originalConsoleError = console.error;
  console.error = (...args) => logged.push(args.join(" "));
  managementRequest.onDeleteClose({
    outcome: "failure",
    message: "Channel is not empty",
    code: 512,
  });
  await flushTasks();
  console.error = originalConsoleError;

  assert.equal(openedMenus.length, 2);
  assert.equal(openedMenus[1].event.type, openedMenus[0].event.type);
  assert.equal(openedMenus[1].event.currentTarget, trigger);
  assert.equal(openedMenus[1].event.clientX, 311);
  assert.equal(openedMenus[1].event.clientY, 277);
  assert.deepEqual(openedMenus[1].event.attachment, { x: 311, y: 277 });
  assert.ok(openedMenus[1].actions.some(([key]) => key === "findChannel"));
  assert.equal(activeMenu.status, null);
  assert.deepEqual(logged, ["Couldn't delete channel: Channel is not empty 512"]);

  managementRequest.onDeleteClose({ outcome: "cancel", message: "" });
  await flushTasks();

  assert.equal(openedMenus.length, 3);
  assert.equal(openedMenus[2].event.type, openedMenus[0].event.type);
  assert.equal(openedMenus[2].event.currentTarget, trigger);
  assert.equal(openedMenus[2].event.clientX, 311);
  assert.equal(openedMenus[2].event.clientY, 277);
  assert.deepEqual(openedMenus[2].event.attachment, { x: 311, y: 277 });
  assert.ok(openedMenus[2].actions.some(([key]) => key === "findChannel"));
  assert.equal(activeMenu.status, null);
  assert.equal(displayed, 0);
});

test("removed channel keeps the delete failure visible in the reopened menu", async () => {
  const channel = { id: "7", name: "Hall", isRemoved: true };
  const trigger = element("button");
  const openedMenus = [];
  const activeMenu = { status: null, permissions: null };
  let displayed = 0;
  const channelContextMenu = new Function(
    "api",
    "openMenu",
    "freezeMenuAttachment",
    "managementDialog",
    "whisperMenu",
    "openChannelFiles",
    "openChannelPermissions",
    "openCreateChannelMenu",
    "closeMenu",
    "activeMenu",
    "menu",
    "displayMenu",
    "copy",
    "channelMenuRequest",
    `${channelBlock}\nreturn channelContextMenu;`,
  )(
    {},
    (event, title, kind, actions, sections) => {
      openedMenus.push({ event, title, kind, actions, sections });
      Object.assign(activeMenu, { title, kind, actions, sections, status: null, permissions: null });
    },
    freezeMenuAttachment,
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    activeMenu,
    {
      querySelector() {
        return { disabled: false };
      },
    },
    () => {
      displayed += 1;
    },
    key => key,
    0,
  );
  const event = {
    type: "contextmenu",
    clientX: 311,
    clientY: 277,
    currentTarget: trigger,
    preventDefault() {},
    stopPropagation() {},
  };

  await channelContextMenu(event, channel, { channelMenuStatus: "Channel no longer exists" });

  assert.equal(openedMenus.length, 1);
  assert.equal(openedMenus[0].actions[0][0], "unavailable");
  assert.deepEqual(activeMenu.status, { message: "Channel no longer exists" });
  assert.equal(displayed, 1);
});
