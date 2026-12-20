import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(
  new URL("../public/js/identity-level-model.js", import.meta.url),
  "utf8",
);

function loadModel() {
  const context = {};
  vm.runInNewContext(source, context, { filename: "identity-level-model.js" });
  return context.TeamSpeakIdentityLevelModel;
}

const model = loadModel();

test("parses the native 519 requirements without accepting malformed values", () => {
  assert.equal(model.requiredLevel("23"), 23);
  assert.equal(model.requiredLevel("identity level 24 required"), 24);
  assert.equal(model.requiredLevel("required=25"), 25);
  assert.equal(model.requiredLevel("not a number"), null);
  assert.equal(model.requiredLevel(undefined), null);
});

test("uses the native default target and clamps it to the identity range", () => {
  assert.equal(model.targetLevel(8, 0), 23);
  assert.equal(model.targetLevel(8, 30), 30);
  assert.equal(model.targetLevel(31, 30), 31);
  assert.equal(model.targetLevel(8, 120), 100);
});

test("improving at the current level advances by one", () => {
  assert.equal(model.improveTarget(23, 23), 24);
  assert.equal(model.improveTarget(23, 26), 26);
  assert.equal(model.improveTarget(100, 100), 100);
});

test("slider segments reproduce the native clamp contract", () => {
  assert.equal(model.sliderSegments(7, 23), 1);
  assert.equal(model.sliderSegments(12, 23), 5);
  assert.equal(model.sliderSegments(30, 23), 10);
});

test("reconnect is limited to a finite, satisfied server requirement", () => {
  assert.equal(model.shouldReconnect(23, 23), true);
  assert.equal(model.shouldReconnect(22, 23), false);
  assert.equal(model.shouldReconnect(23, 0), false);
  assert.equal(model.shouldReconnect(23, Number.NaN), false);
});

test("progress rendering remains bounded", () => {
  assert.equal(model.progressPercent(7, 23), 0);
  assert.equal(model.progressPercent(23, 23), 100);
  assert.equal(model.progressPercent(100, 23), 100);
});
