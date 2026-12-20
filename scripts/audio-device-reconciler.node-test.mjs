import assert from "node:assert/strict";
import test from "node:test";
import { defaultInputIdentity, planAudioDeviceReconciliation } from "../public/js/audio-device-reconciler.js";

test("default input follows the system alias even if physical listing order stays fixed", () => {
  const physical = { kind: "audioinput", deviceId: "usb", groupId: "one" };
  const alias = { kind: "audioinput", deviceId: "default", groupId: "two" };
  assert.equal(defaultInputIdentity([physical, alias]), "two");
  assert.equal(defaultInputIdentity([physical]), "one");
  assert.equal(defaultInputIdentity([]), "");
});

const input = deviceId => ({ deviceId, kind: "audioinput", label: deviceId });
const output = deviceId => ({ deviceId, kind: "audiooutput", label: deviceId });

test("device reconciliation treats the default flow as available while any physical device exists", () => {
  const plan = planAudioDeviceReconciliation(
    [input("mic-a"), output("speaker-a")],
    { captureDevice: "", playbackDevice: "browser_default" },
  );

  assert.deepEqual(plan.capture, { deviceId: "", available: true });
  assert.deepEqual(plan.playback, { deviceId: "", available: true });
});

test("device reconciliation closes only the flow whose selected device disappeared", () => {
  const plan = planAudioDeviceReconciliation(
    [input("mic-a")],
    { captureDevice: "mic-a", playbackDevice: "speaker-b" },
  );

  assert.deepEqual(plan.capture, { deviceId: "mic-a", available: true });
  assert.deepEqual(plan.playback, { deviceId: "speaker-b", available: false });
});

test("device reconciliation restores a selected device when it reappears", () => {
  const plan = planAudioDeviceReconciliation(
    [input("mic-a"), output("speaker-b")],
    { captureDevice: "mic-a", playbackDevice: "speaker-b" },
  );

  assert.deepEqual(plan.capture, { deviceId: "mic-a", available: true });
  assert.deepEqual(plan.playback, { deviceId: "speaker-b", available: true });
});
