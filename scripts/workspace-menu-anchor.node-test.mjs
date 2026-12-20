import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { freezeMenuAttachment } from "../public/js/workspace-actions.js";

const source = await readFile(
  new URL("../public/js/workspace-actions.js", import.meta.url),
  "utf8",
);

function sourceBlock(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  assert.notEqual(to, -1, `missing source marker: ${end}`);
  return source.slice(from, to);
}

test("context-menu anchors freeze both pointer coordinates and attachment", () => {
  const attachment = {};
  const anchor = freezeMenuAttachment({
    type: "contextmenu",
    clientX: 24.5,
    clientY: 88,
    currentTarget: attachment,
  });

  assert.deepEqual(anchor, { x: 24.5, y: 88 });
  assert.equal(anchor.attachment, attachment);
  assert.equal(Object.isFrozen(anchor), true);
});

test("an already-frozen anchor is reused unchanged across asynchronous replay", () => {
  const attachment = {};
  const anchor = freezeMenuAttachment({
    type: "contextmenu",
    clientX: 10,
    clientY: 20,
    currentTarget: attachment,
  });
  const replayed = freezeMenuAttachment({
    type: "contextmenu",
    clientX: 999,
    clientY: 999,
    currentTarget: {},
    attachment: anchor,
  });

  assert.equal(replayed, anchor);
  assert.equal(replayed.attachment, attachment);
});

test("openMenu consumes the frozen attachment instead of a detached currentTarget", () => {
  const block = sourceBlock(
    "  function openMenu(",
    "  function hideDeleteConfirmation()",
  ).trim().replace(/,$/, "");

  assert.match(
    block,
    /const frozenAnchor = event\.attachment;\s+trigger = frozenAnchor\?\.attachment \?\? event\.currentTarget;/,
  );
  assert.match(
    block,
    /menuPoint = frozenAnchor &&\s+Number\.isFinite\(frozenAnchor\.x\) &&\s+Number\.isFinite\(frozenAnchor\.y\)\s+\? \{ x: frozenAnchor\.x, y: frozenAnchor\.y \}\s+: freezeMenuAttachment\(event\);/,
  );

  const attachment = {};
  const anchor = freezeMenuAttachment({
    type: "contextmenu",
    clientX: 12,
    clientY: 34,
    currentTarget: attachment,
  });
  const createOpenMenu = new Function(
    "closeMenu",
    "hideMemberInputPopup",
    "menu",
    "displayMenu",
    "freezeMenuAttachment",
    `let trigger = null;
    let activeMenu = null;
    let menuPoint = null;
    ${block}
    return {
      openMenu,
      state: () => ({ trigger, activeMenu, menuPoint }),
    };`,
  );
  const controller = createOpenMenu(
    () => {},
    () => {},
    {
      hidden: false,
      setAttribute() {},
    },
    () => {},
    freezeMenuAttachment,
  );
  controller.openMenu(
    {
      type: "contextmenu",
      currentTarget: null,
      attachment: anchor,
      preventDefault() {},
      stopPropagation() {},
    },
    "Member",
    "member",
    [["info", () => {}]],
  );

  assert.equal(controller.state().trigger, attachment);
  assert.deepEqual(controller.state().menuPoint, { x: 12, y: 34 });
});

test("channel and member menus freeze their attachment before permission awaits", () => {
  const channelBlock = sourceBlock(
    "  async function channelContextMenu(event, channel, display = {}) {",
    "  function batchLabel(",
  );
  const memberBlock = sourceBlock(
    "  async function memberContextMenu(event, client, { eventContext = false } = {}) {",
    "  function currentAwayClient() {",
  );

  assert.ok(
    channelBlock.indexOf("const attachment = freezeMenuAttachment(event);") <
      channelBlock.indexOf("await api.readPermissions"),
  );
  assert.match(
    channelBlock,
    /attachment,\s+preventDefault\(\) \{\},\s+stopPropagation\(\) \{\},/,
  );

  assert.ok(
    memberBlock.indexOf("attachment: freezeMenuAttachment(event)") <
      memberBlock.indexOf("await readResult()"),
  );
  assert.match(
    memberBlock,
    /currentTarget: event\.currentTarget,\s+target: event\.target,\s+attachment: freezeMenuAttachment\(event\),/,
  );
});

test("multi-selection menus freeze the originating event and use selection count only", () => {
  const block = sourceBlock(
    "  function openMemberMultiSelectionMenu(event, client, selection) {",
    "  return {",
  );
  const memberBlock = sourceBlock(
    "  async function memberContextMenu(event, client, { eventContext = false } = {}) {",
    "  function currentAwayClient() {",
  );

  assert.ok(
    block.indexOf("const attachment = freezeMenuAttachment(event);") <
      block.indexOf("Promise.allSettled("),
  );
  assert.match(block, /if \(targets\.length <= 1\) return false;/);
  assert.match(
    block,
    /const point = \{\s+type: "contextmenu",\s+clientX: event\.clientX,\s+clientY: event\.clientY,\s+currentTarget: event\.currentTarget,\s+target: event\.target,\s+attachment,/s,
  );
  assert.match(block, /const menuEvent = \{\s+\.\.\.point,/);
  assert.doesNotMatch(block, /targets\.some\(target => target\.id === String\(client\.id\)\)/);
  assert.match(memberBlock, /if \(selected\.length > 1\) \{/);
  assert.doesNotMatch(
    memberBlock,
    /selected\.some\(member => member\.id === String\(client\.id\)\)/,
  );
});
