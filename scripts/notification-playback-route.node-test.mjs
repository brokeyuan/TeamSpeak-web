import assert from "node:assert/strict";
import test from "node:test";
import { notificationPlaybackRoute } from "../public/js/settings.js";

test("disabled notification audio does not select an output", () => {
  assert.deepEqual(notificationPlaybackRoute("none", "speaker-voice"), {
    play: false,
    sinkId: null,
  });
});

test("voice routing follows the current playback device", () => {
  assert.deepEqual(notificationPlaybackRoute("voice", "speaker-voice"), {
    play: true,
    sinkId: "speaker-voice",
  });
  assert.deepEqual(notificationPlaybackRoute("voice", "browser_default"), {
    play: true,
    sinkId: "",
  });
  assert.deepEqual(notificationPlaybackRoute("playback_device", "default_device"), {
    play: true,
    sinkId: "",
  });
});

test("default device explicitly routes to the browser default output", () => {
  assert.deepEqual(notificationPlaybackRoute("", "speaker-voice"), {
    play: true,
    sinkId: "",
  });
  assert.deepEqual(notificationPlaybackRoute("default_device", "speaker-voice"), {
    play: true,
    sinkId: "",
  });
  assert.deepEqual(notificationPlaybackRoute("browser_default", "speaker-voice"), {
    play: true,
    sinkId: "",
  });
});

test("a physical output keeps its exact notification routing ID", () => {
  assert.deepEqual(notificationPlaybackRoute("speaker-notifications", "speaker-voice"), {
    play: true,
    sinkId: "speaker-notifications",
  });
});
