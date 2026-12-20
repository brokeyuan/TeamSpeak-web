import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

import {
  ACTIVITY_SLIDEOVER_LAYOUT,
  activitySlideoverGeometry,
} from "../public/js/activity-slideover.js";

const root = new URL("../", import.meta.url);
const [mainSource, styles, html] = await Promise.all([
  readFile(new URL("public/js/main.js", root), "utf8"),
  readFile(new URL("public/css/ts-details.css", root), "utf8"),
  readFile(new URL("public/index.html", root), "utf8"),
]);

test("matches the native 1280x800 slideover geometry", () => {
  const geometry = activitySlideoverGeometry({
    viewportWidth: 1280,
    sidebarWidth: 270,
    mainWidth: 500,
  });
  assert.equal(geometry.baseWidth, 480);
  assert.equal(geometry.currentWidth, 480);
  assert.equal(geometry.expandedLimit, 1010);
  assert.equal(geometry.right, 0);
  assert.equal(geometry.transition, "all 0.2s");
  assert.equal(ACTIVITY_SLIDEOVER_LAYOUT.minimumWidth, 260);
});

test("uses the native close and expand thresholds", () => {
  const almostClosed = activitySlideoverGeometry({
    viewportWidth: 1280,
    dragPosition: 366,
  });
  assert.equal(almostClosed.condensed, 1);

  const stillOpen = activitySlideoverGeometry({
    viewportWidth: 1280,
    dragPosition: 365,
  });
  assert.equal(stillOpen.condensed, 0);

  const nearlyExpanded = activitySlideoverGeometry({
    viewportWidth: 1280,
    dragPosition: -422,
  });
  assert.equal(nearlyExpanded.currentWidth, 902);
  assert.equal(nearlyExpanded.condensed, -1);

  const beforeExpanded = activitySlideoverGeometry({
    viewportWidth: 1280,
    dragPosition: -421,
  });
  assert.equal(beforeExpanded.currentWidth, 901);
  assert.equal(beforeExpanded.condensed, 0);
});

test("constrains the slideover at smaller desktop sizes", () => {
  const medium = activitySlideoverGeometry({
    viewportWidth: 854,
    sidebarWidth: 270,
  });
  assert.equal(medium.baseWidth, 260);
  assert.equal(medium.expandedLimit, 584);

  const narrow = activitySlideoverGeometry({
    viewportWidth: 521,
    sidebarWidth: 62,
  });
  assert.equal(narrow.baseWidth, 260);
  assert.equal(narrow.currentWidth, 260);
  assert.equal(narrow.expandedLimit, 459);
});

test("uses the main slot as the expand limit when the sidebar is hidden", () => {
  const mobile = activitySlideoverGeometry({
    viewportWidth: 521,
    sidebarVisible: false,
  });
  assert.equal(mobile.baseWidth, 260);
  assert.equal(mobile.currentWidth, 260);
  assert.equal(mobile.expandedLimit, 500);

  const mobileExpanded = activitySlideoverGeometry({
    viewportWidth: 521,
    sidebarVisible: false,
    dragPosition: -240,
  });
  assert.equal(mobileExpanded.currentWidth, 500);
  assert.equal(mobileExpanded.condensed, -1);
});

test("dragging disables the transition and rightward movement offsets the root", () => {
  const dragging = activitySlideoverGeometry({
    viewportWidth: 1280,
    dragPosition: 80,
    dragging: true,
  });
  assert.equal(dragging.transition, "all 0s");
  assert.equal(dragging.right, -80);
  assert.equal(ACTIVITY_SLIDEOVER_LAYOUT.closeThreshold, 114);
  assert.equal(ACTIVITY_SLIDEOVER_LAYOUT.expandThreshold, 108);
});

test("cancels a queued edge reveal when hide follows show in the same turn", () => {
  const start = mainSource.indexOf("function updateActivitySlideoverEdges");
  const end = mainSource.indexOf("function removeActivitySlideoverDragListeners");
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const source = [
    "let slideoverEdgesHideTimer;",
    "let slideoverEdgesRevealFrame;",
    mainSource.slice(start, end),
  ].join("\n");

  const frameCallbacks = new Map();
  let nextFrame = 1;
  const classes = new Set();
  const edge = { classList: { toggle() {} } };
  const edges = {
    hidden: true,
    classList: {
      add: value => classes.add(value),
      remove: value => classes.delete(value),
    },
    setAttribute(name, value) {
      this[name] = value;
    },
    querySelector() {
      return edge;
    },
  };
  const context = {
    $: () => edges,
    cancelAnimationFrame(id) {
      frameCallbacks.delete(id);
    },
    clearTimeout() {},
    requestAnimationFrame(callback) {
      const id = nextFrame++;
      frameCallbacks.set(id, callback);
      return id;
    },
    setTimeout: () => 1,
    slideoverGeometryForCurrentWindow: () => ({ condensed: 0 }),
  };
  runInNewContext(
    `${source}\nthis.show = showActivitySlideoverEdges; this.hide = hideActivitySlideoverEdges;`,
    context,
  );

  context.show();
  context.hide({ immediate: true });
  for (const callback of frameCallbacks.values()) callback();

  assert.equal(classes.has("is-visible"), false);
  assert.equal(edges.hidden, true);
  assert.equal(edges["aria-hidden"], "true");
});

test("the browser implementation exposes the native resize and edge affordances", () => {
  assert.match(mainSource, /function beginActivitySlideoverDrag\(event\)/);
  assert.match(mainSource, /pointermove/);
  assert.match(mainSource, /pointerup/);
  assert.match(mainSource, /function expandActivitySlideover\(\)/);
  assert.match(mainSource, /openLegacyServerInformationWorkspace\(\)/);
  assert.match(html, /data-activity-slideover-edge="expand"/);
  assert.match(html, /data-activity-slideover-edge="close"/);
  assert.match(mainSource, /"universal\.expand": "Expand"/);
  assert.match(mainSource, /"universal\.expand": "展开"/);
  assert.match(styles, /left: -5\.5px;/);
  assert.match(styles, /width: 2px;/);
  assert.match(styles, /height: 60px;/);
  assert.match(styles, /width: 100px;/);
  assert.match(styles, /backdrop-filter: blur\(4px\);/);
  assert.match(styles, /#activity-slideover\s*\{[\s\S]*?min-width:\s*260px;/);
  assert.match(styles, /#activity-slideover\s*\{[\s\S]*?transition:\s*all \.2s;/);
  assert.match(
    styles,
    /\.ts-activity-slideover-edges-container\s*\{[\s\S]*?top:\s*var\(--ts6-titlebar-height, 44px\);[\s\S]*?height:\s*calc\(100% - var\(--ts6-titlebar-height, 44px\)\);/,
  );
  assert.match(mainSource, /aria-valuemin/);
  assert.match(mainSource, /aria-valuetext/);
  assert.match(mainSource, /setPointerCapture/);
});
