import assert from "node:assert/strict";
import test from "node:test";

import { escapeBelongsToPageSizePicker } from "../public/js/workspace-actions.js";

function event(key, classes) {
  const target = {
    closest(selector) {
      assert.equal(selector, ".ts-select-small.multiselect--active");
      return classes.includes("ts-select-small") &&
        classes.includes("multiselect--active")
        ? { className: classes.join(" ") }
        : null;
    },
  };
  return { key, target };
}

test("Escape belongs to an open page-size picker in this keydown phase", () => {
  assert.equal(
    escapeBelongsToPageSizePicker(event("Escape", [
      "multiselect",
      "ts-select-small",
      "multiselect--active",
    ])),
    true,
  );
  assert.equal(
    escapeBelongsToPageSizePicker(event("Esc", [
      "multiselect",
      "ts-select-small",
      "multiselect--active",
    ])),
    true,
  );
});

test("other keys and closed or unrelated controls reach the workspace handler", () => {
  assert.equal(
    escapeBelongsToPageSizePicker(event("Enter", [
      "multiselect",
      "ts-select-small",
      "multiselect--active",
    ])),
    false,
  );
  assert.equal(
    escapeBelongsToPageSizePicker(event("Escape", [
      "multiselect",
      "ts-select-small",
    ])),
    false,
  );
  assert.equal(
    escapeBelongsToPageSizePicker(event("Escape", ["multiselect"])),
    false,
  );
});
