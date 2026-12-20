import assert from "node:assert/strict";
import test from "node:test";

import {
  isWebSocketActive,
  isWebSocketOpen,
} from "../public/js/websocket-state.js";

test("detects an open WebSocket without relying on constructor constants", () => {
  assert.equal(isWebSocketOpen({ readyState: 1 }), true);
  assert.equal(isWebSocketOpen({ readyState: 0 }), false);
  assert.equal(isWebSocketOpen({ readyState: 2 }), false);
  assert.equal(isWebSocketOpen(null), false);
});

test("detects a socket that still needs to be closed", () => {
  assert.equal(isWebSocketActive({ readyState: 0 }), true);
  assert.equal(isWebSocketActive({ readyState: 1 }), true);
  assert.equal(isWebSocketActive({ readyState: 2 }), false);
  assert.equal(isWebSocketActive({ readyState: 3 }), false);
  assert.equal(isWebSocketActive(undefined), false);
});
