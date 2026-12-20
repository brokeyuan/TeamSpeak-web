import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeWhisperReceiveMode,
  shouldReceiveWhisper,
} from "./whisper-voice.js";

test("normalizes all four native WhisperReceiveSetting values", () => {
  for (const mode of [0, 1, 2, 3] as const) {
    assert.equal(normalizeWhisperReceiveMode(mode, 1), mode);
    assert.equal(normalizeWhisperReceiveMode(String(mode), 1), mode);
  }
});

test("uses the caller fallback only when the receive mode is missing", () => {
  assert.equal(normalizeWhisperReceiveMode(undefined, 0), 0);
  assert.equal(normalizeWhisperReceiveMode(null, 2), 2);
  assert.equal(normalizeWhisperReceiveMode("", 3), 3);
});

test("resets every unknown receive mode to DenyAll", () => {
  for (const value of [-1, 4, 2.5, "invalid", " ", false, {}, []]) {
    assert.equal(normalizeWhisperReceiveMode(value, 0), 1);
  }
});

test("applies the native contact complement for every receive mode", () => {
  const expectations = [
    { mode: 0 as const, contact: true, nonContact: true },
    { mode: 1 as const, contact: false, nonContact: false },
    { mode: 2 as const, contact: false, nonContact: true },
    { mode: 3 as const, contact: true, nonContact: false },
  ];

  for (const expectation of expectations) {
    assert.equal(
      shouldReceiveWhisper(expectation.mode, true),
      expectation.contact,
      `contact should match mode ${expectation.mode}`,
    );
    assert.equal(
      shouldReceiveWhisper(expectation.mode, false),
      expectation.nonContact,
      `non-contact should match mode ${expectation.mode}`,
    );
  }
});

test("treats an unspecified sender as a non-contact", () => {
  assert.equal(shouldReceiveWhisper(2), true);
  assert.equal(shouldReceiveWhisper(3), false);
});
