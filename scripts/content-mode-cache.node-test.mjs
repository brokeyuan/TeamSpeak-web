import assert from "node:assert/strict";
import test from "node:test";
import {
  ContentModeRegistry,
  EvictableKeepAlive,
  captureDetailViewState,
  renderedViewKey,
  restoreDetailViewState,
  shouldEvictPreviousRender,
} from "../public/js/content-mode-cache.js";

test("matches Vue 2 KeepAlive by moving a cache hit to the end before eviction", () => {
  const destroyed = [];
  const cache = new EvictableKeepAlive({
    max: 8,
    create: key => ({ key }),
    destroy: (entry, key) => destroyed.push([key, entry.key]),
  });

  for (const key of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
    cache.acquire(key);
  }
  assert.deepEqual(cache.keys, ["a", "b", "c", "d", "e", "f", "g", "h"]);

  const hit = cache.acquire("b");
  assert.equal(hit.reused, true);
  assert.deepEqual(cache.keys, ["a", "c", "d", "e", "f", "g", "h", "b"]);

  const ninth = cache.acquire("i");
  assert.deepEqual(ninth.evicted.map(({ key }) => key), ["a"]);
  assert.deepEqual(cache.keys, ["c", "d", "e", "f", "g", "h", "b", "i"]);
  assert.deepEqual(destroyed, [["a", "a"]]);
});

test("replaces and explicitly evicts retained views", () => {
  const destroyed = [];
  let revision = 0;
  const cache = new EvictableKeepAlive({
    max: 8,
    create: key => ({ key, revision: ++revision }),
    destroy: (entry, key) => destroyed.push([key, entry.revision]),
  });

  cache.acquire("channel:42:details");
  const replacement = cache.replace("channel:42:details", key => ({
    key,
    revision: ++revision,
  }));
  assert.equal(replacement.entry.revision, 2);
  assert.equal(cache.evict("missing"), false);
  assert.equal(cache.evict("channel:42:details"), true);
  assert.deepEqual(destroyed, [
    ["channel:42:details", 1],
    ["channel:42:details", 2],
  ]);
});

test("preserves last listed mode and restores it after a non-listed mode", () => {
  const registry = new ContentModeRegistry();
  const content = { identifier: "member:uid-1", defaultModeKey: "details" };
  registry.registerContent(content, [
    { key: "details", listed: true, keepAlive: true },
    { key: "permissions", listed: false, keepAlive: true },
  ]);

  assert.equal(registry.resolveMode(content).key, "details");
  assert.equal(registry.resolveMode(content, "permissions").key, "permissions");
  assert.equal(registry.restoreListedMode(content).key, "details");
  const record = registry.recordFor(content);
  assert.equal(record.lastContentModeKey, "details");
  assert.equal(record.lastListedContentModeKey, "details");
});

test("keeps identity-specific last modes when registrations refresh", () => {
  const registry = new ContentModeRegistry();
  const content = { identifier: "channel:42", defaultModeKey: "details" };
  const modes = [
    { key: "details", listed: true },
    { key: "files", listed: true },
  ];
  registry.registerContent(content, modes);
  registry.resolveMode(content, "files");
  registry.registerContent({ ...content, title: "Updated" }, modes);

  assert.equal(registry.recordFor(content).lastContentModeKey, "files");
  assert.equal(registry.resolveMode(content).key, "files");
  assert.equal(renderedViewKey(content.identifier, registry.resolveMode(content)), "channel:42:files");
});

test("selects a registered detail mode without accepting an unknown key", () => {
  const registry = new ContentModeRegistry();
  const content = { identifier: "server:uid-1", defaultModeKey: "info" };
  registry.registerContent(content, [
    { key: "info", listed: true },
    { key: "ServerLog", listed: true },
  ]);

  assert.equal(registry.selectMode(content, "ServerLog").key, "ServerLog");
  assert.equal(registry.resolveMode(content).key, "ServerLog");
  assert.equal(registry.selectMode(content, "unknown"), null);
  assert.equal(registry.resolveMode(content).key, "ServerLog");
});

test("only explicitly retained modes participate in keep-alive", () => {
  const registry = new ContentModeRegistry();
  const content = { identifier: "server:uid-1", defaultModeKey: "info" };
  registry.registerContent(content, [
    { key: "info", listed: true },
    { key: "ServerLog", listed: true },
    { key: "permissions", listed: false, keepAlive: true },
  ]);

  assert.equal(registry.resolveMode(content).keepAlive, false);
  assert.equal(registry.selectMode(content, "ServerLog").keepAlive, false);
  assert.equal(registry.selectMode(content, "permissions").keepAlive, true);
});

test("evicts an earlier mode render only when it was retained", () => {
  assert.equal(shouldEvictPreviousRender(
    {
      identifier: "channel:42",
      mode: { keepAlive: true },
      renderKey: "channel:42:details",
    },
    { identifier: "channel:42", renderKey: "channel:42:files" },
  ), true);
  assert.equal(shouldEvictPreviousRender(
    {
      identifier: "server:42",
      mode: { keepAlive: false },
      renderKey: "server:42:info",
    },
    { identifier: "server:42", renderKey: "server:42:ServerLog" },
  ), false);
  assert.equal(shouldEvictPreviousRender(
    {
      identifier: "channel:42",
      mode: { keepAlive: true },
      renderKey: "channel:42:details",
    },
    { identifier: "channel:43", renderKey: "channel:43:details" },
  ), false);
  assert.equal(shouldEvictPreviousRender(
    {
      identifier: "channel:42",
      mode: { keepAlive: true },
      renderKey: "channel:42:details",
    },
    { identifier: "channel:42", renderKey: "channel:42:details" },
  ), false);
});

test("restores retained scroll, focus and text selection", () => {
  const scroll = {
    clientHeight: 300,
    clientWidth: 400,
    scrollHeight: 900,
    scrollLeft: 18,
    scrollTop: 246,
    scrollWidth: 400,
  };
  const input = {
    selectionEnd: 7,
    selectionStart: 3,
    focused: false,
    focus({ preventScroll }) {
      this.focused = preventScroll === true;
    },
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
  };
  const host = {
    ownerDocument: { activeElement: input },
    contains(node) {
      return node === input;
    },
    querySelectorAll() {
      return [scroll];
    },
  };

  const state = captureDetailViewState(host);
  assert.deepEqual(state, {
    activeElement: input,
    scrollLeft: 18,
    scrollTop: 246,
    selectionEnd: 7,
    selectionStart: 3,
  });

  scroll.scrollLeft = 0;
  scroll.scrollTop = 0;
  input.selectionStart = 0;
  input.selectionEnd = 0;
  assert.equal(restoreDetailViewState(host, state), true);
  assert.equal(scroll.scrollLeft, 18);
  assert.equal(scroll.scrollTop, 246);
  assert.equal(input.focused, true);
  assert.equal(input.selectionStart, 3);
  assert.equal(input.selectionEnd, 7);
});

test("captures the first active detail scroller outside client and channel details", () => {
  const inactive = {
    clientHeight: 500,
    clientWidth: 400,
    scrollHeight: 500,
    scrollLeft: 0,
    scrollTop: 0,
    scrollWidth: 400,
  };
  const serverInfo = {
    clientHeight: 300,
    clientWidth: 400,
    scrollHeight: 940,
    scrollLeft: 6,
    scrollTop: 213,
    scrollWidth: 400,
  };
  const host = {
    ownerDocument: { activeElement: null },
    contains() {
      return false;
    },
    querySelectorAll() {
      return [inactive, serverInfo];
    },
  };

  const state = captureDetailViewState(host);
  assert.equal(state.scrollLeft, 6);
  assert.equal(state.scrollTop, 213);

  serverInfo.scrollLeft = 0;
  serverInfo.scrollTop = 0;
  assert.equal(restoreDetailViewState(host, state), false);
  assert.equal(serverInfo.scrollLeft, 6);
  assert.equal(serverInfo.scrollTop, 213);
});

test("ignores hidden detail scrollers before selecting visible server information", () => {
  const styleByNode = new Map();
  const hidden = {
    clientHeight: 300,
    clientWidth: 400,
    hidden: true,
    scrollHeight: 900,
    scrollLeft: 0,
    scrollTop: 41,
    scrollWidth: 400,
  };
  const ariaHidden = {
    clientHeight: 300,
    clientWidth: 400,
    getAttribute(name) {
      return name === "aria-hidden" ? "true" : null;
    },
    scrollHeight: 900,
    scrollLeft: 0,
    scrollTop: 42,
    scrollWidth: 400,
  };
  const zeroSized = {
    clientHeight: 0,
    clientWidth: 0,
    scrollHeight: 900,
    scrollLeft: 0,
    scrollTop: 43,
    scrollWidth: 400,
  };
  const visibilityHidden = {
    clientHeight: 300,
    clientWidth: 400,
    scrollHeight: 900,
    scrollLeft: 0,
    scrollTop: 44,
    scrollWidth: 400,
  };
  const serverInfo = {
    clientHeight: 300,
    clientWidth: 400,
    scrollHeight: 940,
    scrollLeft: 6,
    scrollTop: 213,
    scrollWidth: 400,
  };
  styleByNode.set(hidden, { display: "block", visibility: "visible" });
  styleByNode.set(ariaHidden, { display: "block", visibility: "visible" });
  styleByNode.set(zeroSized, { display: "block", visibility: "visible" });
  styleByNode.set(visibilityHidden, { display: "block", visibility: "hidden" });
  styleByNode.set(serverInfo, {
    display: "block",
    overflowX: "hidden",
    overflowY: "auto",
    visibility: "visible",
  });
  const host = {
    ownerDocument: {
      activeElement: null,
      defaultView: {
        getComputedStyle(node) {
          return styleByNode.get(node) ?? {
            display: "block",
            overflowX: "hidden",
            overflowY: "visible",
            visibility: "visible",
          };
        },
      },
    },
    contains() {
      return false;
    },
    querySelectorAll() {
      return [hidden, ariaHidden, zeroSized, visibilityHidden, serverInfo];
    },
  };

  const state = captureDetailViewState(host);
  assert.equal(state.scrollLeft, 6);
  assert.equal(state.scrollTop, 213);

  serverInfo.scrollLeft = 0;
  serverInfo.scrollTop = 0;
  assert.equal(restoreDetailViewState(host, state), false);
  assert.equal(serverInfo.scrollLeft, 6);
  assert.equal(serverInfo.scrollTop, 213);
});
