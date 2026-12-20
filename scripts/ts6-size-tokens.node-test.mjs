import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const teamspeakCss = await readFile(
  new URL("../public/css/teamspeak.css", import.meta.url),
  "utf8",
);

function selectorBlock(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(teamspeakCss);
  assert.ok(match, `Expected ${selector}`);
  return match[1];
}

function variable(source, name) {
  const match = new RegExp(`--${name}\\s*:\\s*([^;]+);`).exec(source);
  assert.ok(match, `Expected --${name}`);
  return match[1].trim();
}

const expected = [
  {
    selector: ":root",
    values: {
      "tsv-row-height-xlarge": "52px",
      "tsv-row-height-large": "44px",
      "tsv-row-height": "24px",
      "tsv-row-height-small": "20px",
      "tsv-row-height-minimal": "16px",
      "tsv-icon-size-xxlarge": "110px",
      "tsv-icon-size-xlarge": "55px",
      "tsv-icon-size-large": "33px",
      "tsv-icon-size": "22px",
      "tsv-icon-size-small": "16px",
      "tsv-padding-h-large": "40px",
      "tsv-padding-h": "20px",
      "tsv-padding-h-small": "10px",
      "tsv-padding-h-minimal": "5px",
      "tsv-bar-height": "36px",
      "tsv-bar-element-height": "26px",
      "tsv-control-element-height": "22px",
      "tsv-border-width": "1.5px",
      "tsv-border-radius-xxxlarge": "20px",
      "tsv-border-radius-xxlarge": "15px",
      "tsv-border-radius-xlarge": "10px",
      "tsv-border-radius-large": "8px",
      "tsv-border-radius": "4px",
      "tsv-border-radius-small": "2px",
      "tsv-readability-width": "640px",
    },
  },
  {
    selector: ':root[data-display-size="small"]',
    values: {
      "tsv-row-height-xlarge": "48px",
      "tsv-row-height-large": "40px",
      "tsv-row-height": "22px",
      "tsv-row-height-small": "18px",
      "tsv-icon-size-xxlarge": "100px",
      "tsv-icon-size-xlarge": "50px",
      "tsv-icon-size-large": "30px",
      "tsv-icon-size": "20px",
      "tsv-icon-size-small": "14px",
      "tsv-padding-h-large": "32px",
      "tsv-padding-h": "16px",
      "tsv-padding-h-small": "8px",
      "tsv-padding-h-minimal": "4px",
      "tsv-bar-height": "34px",
      "tsv-bar-element-height": "24px",
      "tsv-control-element-height": "20px",
      "tsv-border-width": "1px",
      "tsv-border-radius-large": "10px",
      "tsv-border-radius": "4px",
      "tsv-border-radius-small": "2px",
      "tsv-readability-width": "640px",
    },
  },
  {
    selector: ':root[data-display-size="large"]',
    values: {
      "tsv-row-height-xlarge": "56px",
      "tsv-row-height-large": "48px",
      "tsv-row-height": "26px",
      "tsv-row-height-small": "22px",
      "tsv-row-height-minimal": "18px",
      "tsv-icon-size-xxlarge": "120px",
      "tsv-icon-size-xlarge": "60px",
      "tsv-icon-size-large": "36px",
      "tsv-icon-size": "24px",
      "tsv-icon-size-small": "18px",
      "tsv-padding-h-large": "48px",
      "tsv-padding-h": "24px",
      "tsv-padding-h-small": "12px",
      "tsv-padding-h-minimal": "6px",
      "tsv-bar-height": "38px",
      "tsv-bar-element-height": "28px",
      "tsv-control-element-height": "24px",
      "tsv-border-width": "2px",
      "tsv-border-radius-large": "10px",
      "tsv-border-radius": "5px",
      "tsv-border-radius-small": "2px",
      "tsv-readability-width": "640px",
    },
  },
];

for (const pack of expected) {
  test(`${pack.selector} keeps the TS6 display-size tokens`, () => {
    const block = selectorBlock(pack.selector);
    for (const [name, value] of Object.entries(pack.values)) {
      assert.equal(variable(block, name), value, `--${name}`);
    }
  });
}
