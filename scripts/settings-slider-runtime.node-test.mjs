import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  setSettingsRangeInputDisabled,
  settingsRangeControlMarkup,
  settingsRangeKnobMarkup,
} from "../public/js/settings.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const settingsSource = await readFile(
  path.join(repoRoot, "public/js/settings.js"),
  "utf8",
);

class FakeClassList {
  constructor() {
    this.values = new Set();
  }

  contains(name) {
    return this.values.has(name);
  }

  toggle(name, force) {
    if (force) this.values.add(name);
    else this.values.delete(name);
  }
}

function makeRangeHarness() {
  const classList = new FakeClassList();
  const knob = {
    removed: false,
    remove() {
      this.removed = true;
    },
  };
  const slider = {
    knob,
    insertedMarkup: "",
    querySelector(selector) {
      return selector === ".ts-slider-track-knob" ? this.knob : null;
    },
    insertAdjacentHTML(position, markup) {
      assert.equal(position, "beforeend");
      this.insertedMarkup += markup;
      this.knob = knob;
    },
  };
  const range = {
    classList,
    dataset: {},
    querySelector(selector) {
      return selector === ".ts-slider" ? slider : null;
    },
  };
  const input = {
    disabled: false,
    attributes: new Map(),
    parentElement: range,
    closest(selector) {
      return selector === ".settings-range" ? range : null;
    },
    setAttribute(name, value) {
      this.attributes.set(name, value);
    },
    removeAttribute(name) {
      this.attributes.delete(name);
    },
  };
  return { classList, input, knob, range, slider };
}

test("disabled range markup omits the TS6 knob while keeping a native disabled input", () => {
  const markup = settingsRangeControlMarkup({
    name: "denoiserLevel",
    min: 0,
    max: 3,
    step: 1,
    unit: "",
    segmentCount: 4,
    disabled: true,
  });

  assert.match(markup, /settings-range settings-native-range is-disabled/);
  assert.match(markup, /<input[^>]+disabled aria-disabled="true">/);
  assert.doesNotMatch(markup, /ts-slider-track-knob/);
  assert.doesNotMatch(markup, /ts-slider-knob-svg/);
  assert.equal((markup.match(/ts-slider-segment-value/g) || []).length, 4);
});

test("runtime disabled state removes and restores the native slider knob", () => {
  const { classList, input, knob, slider } = makeRangeHarness();

  assert.equal(setSettingsRangeInputDisabled(input, true), true);
  assert.equal(input.disabled, true);
  assert.equal(input.attributes.get("aria-disabled"), "true");
  assert.equal(classList.contains("is-disabled"), true);
  assert.equal(knob.removed, true);

  slider.knob = null;
  assert.equal(setSettingsRangeInputDisabled(input, false), false);
  assert.equal(input.disabled, false);
  assert.equal(input.attributes.has("aria-disabled"), false);
  assert.equal(classList.contains("is-disabled"), false);
  assert.equal(slider.insertedMarkup, settingsRangeKnobMarkup());
});

test("denoise and comfort-noise toggles are wired to their associated sliders", () => {
  assert.match(
    settingsSource,
    /setSettingsRangeInputDisabled\(input, disabled\);\s*if \(!disabled\) updateRangeOutput\(input\);/s,
  );
  assert.match(
    settingsSource,
    /setDisabled\(denoiseLevel, !denoise\?\.checked\);/,
  );
  assert.match(
    settingsSource,
    /setDisabled\(comfortNoiseLevel, !comfortNoise\?\.checked\);/,
  );
});
