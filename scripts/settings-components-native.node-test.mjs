import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  settingsRangeControlMarkup,
  settingsSelectControlMarkup,
  settingsViewSizeCategory,
} from "../public/js/settings.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [settingsSource, settingsCss] = await Promise.all([
  readFile(path.join(repoRoot, "public/js/settings.js"), "utf8"),
  readFile(path.join(repoRoot, "public/css/settings.css"), "utf8"),
]);
const joinedSettingsSource = settingsSource.replace(/' \+\r?\n\s*'/g, "");

function cssRule(source, selector) {
  const escapedSelector = selector
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const selectorMatch = new RegExp(escapedSelector).exec(source);
  assert.ok(selectorMatch, `Expected CSS selector ${selector}`);
  const start = selectorMatch.index;
  const open = source.indexOf("{", start);
  assert.ok(open > start, `Expected opening brace after ${selector}`);
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] !== "}") continue;
    depth -= 1;
    if (depth === 0) return source.slice(open + 1, index);
  }
  assert.fail(`Unclosed CSS rule ${selector}`);
}

test("keybind recording confirmation keeps the sampled native theme colors", () => {
  const darkSettings = cssRule(
    settingsCss,
    ':root[data-theme="dark"] :is(#settings-dialog, [data-settings-category-sidebar-host]) {',
  );
  const lightSettings = cssRule(
    settingsCss,
    ':root[data-theme="light"] :is(#settings-dialog, [data-settings-category-sidebar-host]) {',
  );

  assert.match(darkSettings, /--ts6-keybind-success:\s*#13f78d;/);
  assert.match(lightSettings, /--ts6-keybind-success:\s*#17663a;/);
});

test("TS6 range markup keeps a usable native range input and the native visual tree", () => {
  const markup = settingsRangeControlMarkup({
    name: "testLevel",
    min: -40,
    max: 0,
    step: 1,
    unit: "dB",
    segmentCount: 4,
    vadMeter: true,
  });

  assert.match(markup, /<input class="settings-range-input" type="range" name="testLevel"/);
  assert.match(markup, /min="-40" max="0" step="1"/);
  assert.match(markup, /class="settings-range settings-native-range"/);
  assert.match(markup, /data-range-segments="4"/);
  assert.match(markup, /class="ts-slider"/);
  assert.match(markup, /ts-slider-track overlay ts-slider-track-fill/);
  assert.match(markup, /class="ts-slider-knob"/);
  assert.match(markup, /class="ts-slider-knob-svg"/);
  assert.match(markup, /class="ts-slider-knob-outer"/);
  assert.match(markup, /class="ts-slider-knob-inner"/);
  assert.match(markup, /class="ts-slider-knob-bubble"/);
  assert.match(markup, /class="ts-vad-bar-overlay"/);
  assert.equal((markup.match(/ts-slider-segment-placeholder/g) || []).length, 4);
  assert.equal((markup.match(/ts-slider-segment-value/g) || []).length, 4);
});

test("settings activity uses the native strict horizontal view-size boundaries", () => {
  assert.equal(
    settingsViewSizeCategory(0),
    "tsv-view-size-category-h-compressed",
  );
  assert.equal(
    settingsViewSizeCategory(440),
    "tsv-view-size-category-h-compressed",
  );
  assert.equal(
    settingsViewSizeCategory(441),
    "tsv-view-size-category-h-minimal",
  );
  assert.equal(
    settingsViewSizeCategory(800),
    "tsv-view-size-category-h-minimal",
  );
  assert.equal(
    settingsViewSizeCategory(801),
    "tsv-view-size-category-h-small",
  );
  assert.equal(
    settingsViewSizeCategory(1000),
    "tsv-view-size-category-h-small",
  );
  assert.equal(
    settingsViewSizeCategory(1001),
    "tsv-view-size-category-h-regular",
  );
  assert.equal(
    settingsViewSizeCategory(1200),
    "tsv-view-size-category-h-regular",
  );
  assert.equal(
    settingsViewSizeCategory(1201),
    "tsv-view-size-category-h-large",
  );
  assert.equal(
    settingsViewSizeCategory(1400),
    "tsv-view-size-category-h-large",
  );
  assert.equal(
    settingsViewSizeCategory(1401),
    "tsv-view-size-category-h-xlarge",
  );
  assert.equal(
    settingsViewSizeCategory(1800),
    "tsv-view-size-category-h-xlarge",
  );
  assert.equal(
    settingsViewSizeCategory(1801),
    "tsv-view-size-category-h-xxlarge",
  );
  assert.equal(
    settingsViewSizeCategory(Number.NaN),
    "tsv-view-size-category-h-compressed",
  );
});

test("tapered fader keeps its value bubble outside the replaced TS6 track", () => {
  const markup = settingsRangeControlMarkup({
    name: "notificationVolume",
    min: -97,
    max: 0,
    step: 0.5,
    unit: "dB",
    taperedFader: true,
  });

  assert.match(markup, /data-range-taper="db"/);
  assert.match(markup, /data-tapered-fader/);
  assert.match(
    markup,
    /<\/span><output aria-live="off"><\/output><span class="settings-notification-fader-visual"/,
  );
});

test("native select renders through the TS6 multiselect container", () => {
  const markup = settingsSelectControlMarkup("vadMode", ["automatic", "push-to-talk"]);

  assert.match(
    markup,
    /class="settings-select-wrap multiselect ts-select settings-multiselect settings-native-control-multiselect"/,
  );
  assert.match(markup, /class="multiselect__tags"/);
  assert.match(markup, /class="multiselect__single"/);
  assert.match(markup, /<select name="vadMode" class="settings-select multiselect__input">/);
  assert.match(markup, /<option value="automatic"><\/option>/);
  assert.match(markup, /<option value="push-to-talk"><\/option>/);
  assert.match(markup, /class="multiselect__select"/);
});

test("Appearance, Audio and OS dropdowns share the native multiselect contract", () => {
  assert.ok(
    (settingsSource.match(/settings-multiselect/g) || []).length >= 5,
    "Expected every custom Settings dropdown trigger and menu to use the shared class",
  );
  assert.match(
    joinedSettingsSource,
    /settings-multiselect-menu settings-native-select-menu settings-appearance-select-menu/,
  );
  assert.match(
    joinedSettingsSource,
    /multiselect__content-wrapper settings-multiselect-menu" data-audio-device-menu/,
  );
  assert.match(
    joinedSettingsSource,
    /settings-multiselect-menu settings-native-select-menu" data-native-select-menu/,
  );
});

test("shared button geometry, variants, disabled state and focus match TS6", () => {
  const base = cssRule(settingsCss, "#settings-dialog .tsv-button {");
  assert.match(base, /display:\s*inline-flex;/);
  assert.match(base, /min-height:\s*var\(--tsv-control-element-height, 26px\);/);
  assert.match(base, /cursor:\s*pointer;/);

  const small = cssRule(settingsCss, "#settings-dialog .tsv-button.tsv-button-small {");
  assert.match(small, /height:\s*max-content;/);
  assert.match(small, /var\(--tsv-padding-v-small, 4px\)/);
  assert.match(small, /var\(--tsv-font-size-content, 15px\)/);

  const large = cssRule(settingsCss, "#settings-dialog .tsv-button.tsv-button-large {");
  assert.match(large, /height:\s*calc\(var\(--tsv-control-element-height, 26px\) \* 1\.5\);/);
  assert.match(large, /font-size:\s*var\(--tsv-font-size-large, 18px\);/);

  const filled = cssRule(settingsCss, "#settings-dialog .tsv-button.tsv-button-filled {");
  assert.match(filled, /padding:\s*0 var\(--tsv-padding-h, 20px\);/);
  assert.match(filled, /background:\s*var\(--tsv-button-bg\);/);
  assert.match(filled, /border-radius:\s*var\(--tsv-border-radius, 4px\);/);

  const outlined = cssRule(settingsCss, "#settings-dialog .tsv-button.tsv-button-outlined {");
  assert.match(outlined, /border:\s*1px solid var\(--tsv-tint2\);/);
  assert.match(outlined, /border-radius:\s*var\(--tsv-border-radius-large, 8px\);/);

  assert.match(
    settingsCss,
    /#settings-dialog \.tsv-button:is\(\.disabled, \[aria-disabled="true"\]\),\s*#settings-dialog \.tsv-button:disabled\s*\{[^}]*opacity:\s*\.4;/s,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \.tsv-button:focus-visible\s*\{[^}]*outline:\s*1px solid var\(--ts6-settings-tint\);/s,
  );
  const gray = cssRule(settingsCss, "#settings-dialog .tsv-button.tsv-button-gray {");
  assert.match(gray, /padding:\s*0 var\(--tsv-padding-h-small, 10px\);/);
  assert.match(gray, /border-radius:\s*20px;/);
  assert.match(
    settingsCss,
    /#settings-dialog \.tsv-button\.tsv-button-reversed\s*\{[^}]*flex-direction:\s*row-reverse;/s,
  );
});

test("shared checkbox matches the final TS6 geometry and checkmark treatment", () => {
  const checkbox = cssRule(settingsCss, "#settings-dialog .ts-checkbox {");
  assert.match(checkbox, /--ts-checkbox-size:\s*22px;/);

  const checkmark = cssRule(
    settingsCss,
    "#settings-dialog .ts-checkbox .ts-checkbox-inner .ts-checkbox-checkmark {",
  );
  assert.match(checkmark, /--tsv-icon-base:\s*var\(--tsv-tint2\);/);
  assert.match(checkmark, /width:\s*160%;/);
  assert.match(checkmark, /height:\s*160%;/);
  assert.match(checkmark, /margin-top:\s*-30%;/);
  assert.match(checkmark, /margin-left:\s*-30%;/);

  const path = cssRule(
    settingsCss,
    "#settings-dialog .ts-checkbox .ts-checkbox-inner .ts-checkbox-checkmark .ts-checkbox-checkmark-path {",
  );
  assert.match(path, /stroke-width:\s*3\.12px;/);
  assert.match(joinedSettingsSource, /stroke-width:3\.12px;/);
});

test("shared multiselect uses the final TS6 border, fill, geometry and menu rules", () => {
  const baseMatch = settingsCss.match(
    /#settings-dialog :is\(\.settings-multiselect, \.settings-select-wrap\.multiselect\)\s*\{([\s\S]*?)\n\}/,
  );
  assert.ok(baseMatch, "Expected shared multiselect rule");
  assert.match(baseMatch[1], /height:\s*fit-content;/);
  assert.match(baseMatch[1], /padding:\s*2px 10px;/);
  assert.match(baseMatch[1], /background-color:\s*var\(--ts6-settings-control-bg\);/);
  assert.match(baseMatch[1], /border:\s*unset;/);
  assert.match(baseMatch[1], /border-radius:\s*var\(--ts6-settings-control-border-radius\);/);

  const menu = cssRule(settingsCss, "#settings-dialog .settings-multiselect-menu {");
  assert.match(menu, /width:\s*max-content;/);
  assert.match(menu, /min-width:\s*100%;/);
  assert.match(menu, /margin:\s*0 0 0 -10px;/);
  assert.match(menu, /border:\s*unset;/);

  const option = cssRule(
    settingsCss,
    "#settings-dialog .settings-multiselect-menu .multiselect__option {",
  );
  assert.match(option, /min-height:\s*26px;/);
  assert.match(option, /padding:\s*4px 10px;/);
  assert.match(
    settingsCss,
    /\.multiselect__option:is\(:hover, :focus-visible, \.multiselect__option--highlight\):not\(\.multiselect__option--selected\)\s*\{[^}]*background:\s*var\(--ts-select-option-highlight-bg\);/s,
  );
  assert.match(
    settingsCss,
    /\.multiselect__option--selected\s*\{[^}]*background:\s*var\(--ts-select-option-selected-bg\);[^}]*font-weight:\s*700;/s,
  );
  assert.match(
    settingsCss,
    /\.multiselect__option--selected:is\(:hover, :focus-visible, \.multiselect__option--highlight\)\s*\{[^}]*background:\s*var\(--ts-select-option-selected-highlight-bg\);/s,
  );
});

test("native range uses the TS6 mask, knob clamp and drag-only bubble", () => {
  const input = cssRule(
    settingsCss,
    "#settings-dialog .settings-native-range:not([data-range-taper]) > .settings-range-input {",
  );
  assert.match(input, /position:\s*absolute;/);
  assert.match(input, /opacity:\s*0;/);
  assert.match(input, /cursor:\s*pointer;/);

  const track = cssRule(settingsCss, "#settings-dialog .settings-native-range .ts-slider-track {");
  assert.match(track, /height:\s*10px;/);
  assert.match(track, /top:\s*50%;/);
  assert.match(track, /transform:\s*translateY\(-50%\);/);

  const valueTrack = cssRule(
    settingsCss,
    "#settings-dialog .settings-native-range .ts-slider-track-value {",
  );
  assert.match(valueTrack, /-webkit-mask-image:\s*-webkit-linear-gradient\(/);
  assert.match(valueTrack, /mask-image:\s*linear-gradient\(/);

  assert.match(
    settingsCss,
    /#settings-dialog \.settings-native-range\.is-dragging \.ts-slider-knob-bubble\s*\{[^}]*opacity:\s*1;/s,
  );
  const bubble = cssRule(
    settingsCss,
    "#settings-dialog .settings-native-range .ts-slider-knob-bubble {",
  );
  assert.match(bubble, /width:\s*auto;/);
  assert.match(bubble, /min-width:\s*50px;/);
  assert.match(bubble, /height:\s*22px;/);
  assert.match(bubble, /margin:\s*0;/);
  assert.match(bubble, /overflow:\s*visible;/);
  assert.match(bubble, /clip:\s*auto;/);
  assert.match(
    bubble,
    /padding:\s*0 var\(--tsv-padding-h-minimal, 5px\);/,
  );
  assert.match(bubble, /transform:\s*translate\(-50%, -100%\);/);
  assert.match(
    settingsCss,
    /\.settings-native-range \.ts-slider-knob\s*\{[^}]*left:\s*max\(\s*min\(var\(--settings-range-position, 0%\), calc\(100% - 3px\)\),\s*3px\s*\);/s,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \.settings-native-range\[data-range-taper\] > \.ts-slider\s*\{[^}]*display:\s*none;/s,
  );
});

test("ordinary TS6 cards retain the final native card contract", () => {
  const card = cssRule(settingsCss, ".ts-card {");
  assert.match(card, /padding:\s*var\(--tsv-padding-v, 8px\) var\(--tsv-padding-h, 20px\);/);
  assert.match(card, /background:\s*var\(--tsv-shaded-bg, var\(--ts6-settings-card-bg\)\);/);
  assert.match(card, /border:\s*var\(--tsv-separation-border, 1px solid var\(--ts6-settings-line\)\);/);
  assert.match(card, /border-radius:\s*var\(--tsv-border-radius, 4px\);/);
});
