import assert from "node:assert/strict";
import test from "node:test";

import {
  TREE_AUTO_SCROLL,
  clampTreeScrollTop,
  treeAutoScrollDirection,
} from "../public/js/tree-auto-scroll.js";

const base = {
  top: 100,
  height: 500,
  headerHeight: 0,
  scrollTop: 100,
  scrollHeight: 1000,
};

test("tree auto scroll uses the native ten percent edge size", () => {
  assert.equal(treeAutoScrollDirection({ ...base, clientY: 149 }), -1);
  assert.equal(treeAutoScrollDirection({ ...base, clientY: 150 }), 0);
  assert.equal(treeAutoScrollDirection({ ...base, clientY: 551 }), 1);
  assert.equal(treeAutoScrollDirection({ ...base, clientY: 550 }), 0);
});

test("tree auto scroll subtracts the transparent header only from the top edge size", () => {
  assert.equal(treeAutoScrollDirection({
    ...base,
    clientY: 239,
    headerHeight: 100,
  }), -1);
  assert.equal(treeAutoScrollDirection({
    ...base,
    clientY: 240,
    headerHeight: 100,
  }), 0);
});

test("tree auto scroll is disabled without overflow", () => {
  assert.equal(treeAutoScrollDirection({
    ...base,
    clientY: 100,
    scrollHeight: 500,
  }), 0);
});

test("tree auto scroll stops at both scroll bounds", () => {
  assert.equal(treeAutoScrollDirection({
    ...base,
    clientY: 110,
    scrollTop: 0,
  }), 0);
  assert.equal(treeAutoScrollDirection({
    ...base,
    clientY: 590,
    scrollTop: 500,
  }), 0);
});

test("tree auto scroll advances linearly by ten pixels over two hundred milliseconds", () => {
  const halfway = TREE_AUTO_SCROLL.stepPixels * 0.5;
  assert.equal(TREE_AUTO_SCROLL.stepDurationMs, 200);
  assert.equal(halfway, 5);
});

test("tree scroll top is clamped to the current scroll range", () => {
  assert.equal(clampTreeScrollTop(-10, 1000, 500), 0);
  assert.equal(clampTreeScrollTop(250, 1000, 500), 250);
  assert.equal(clampTreeScrollTop(1000, 1000, 500), 500);
});
