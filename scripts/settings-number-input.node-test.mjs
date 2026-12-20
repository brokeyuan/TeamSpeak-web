import assert from "node:assert/strict";
import test from "node:test";

import {
  notificationContextAction,
  parseNotificationStoredJson,
  transferNumberAllowsDraft,
  transferNumberDraftWidth,
} from "../public/js/settings.js";

test("notification context actions match the native parent and advanced states", () => {
  assert.equal(notificationContextAction({
    hasAdvanced: false,
    isAdvanced: false,
    isSubevent: false,
  }), null);

  assert.deepEqual(notificationContextAction({
    hasAdvanced: true,
    isAdvanced: false,
    isSubevent: false,
  }), {
    disabled: false,
    icon: "notificationExpand",
    labelKey: "universal.show.advanced",
    showAdvanced: true,
  });

  assert.deepEqual(notificationContextAction({
    hasAdvanced: true,
    isAdvanced: true,
    isSubevent: false,
  }), {
    disabled: true,
    icon: "empty",
    labelKey: "universal.no_actions",
    showAdvanced: false,
  });

  assert.deepEqual(notificationContextAction({
    hasAdvanced: true,
    isAdvanced: true,
    isSubevent: true,
  }), {
    disabled: true,
    icon: "empty",
    labelKey: "universal.no_actions",
    showAdvanced: false,
  });
});

test("notification blobs repair the native double-encoded JSON shape", () => {
  const native = { "0": 0, "1": 1 };
  assert.deepEqual(
    parseNotificationStoredJson(JSON.stringify(JSON.stringify(native)), {}),
    native,
  );
  assert.deepEqual(
    parseNotificationStoredJson(JSON.stringify(JSON.stringify("still-a-string")), {}),
    {},
  );
});

function input({ integer = false, minimum = "1", disableValue = "0" } = {}) {
  return {
    min: minimum,
    dataset: {
      integer: String(integer),
      disableValue: String(disableValue),
    },
  };
}

test("TSInputNumber accepts only the native decimal draft grammar", () => {
  const control = input();
  for (const draft of ["", "1", "1.", "1,", ".5", ",5", "1.25", "1,25"]) {
    assert.equal(transferNumberAllowsDraft(control, draft), true, draft);
  }
  for (const draft of ["a", "1a", "1.2.3", "1,2,3", "+1", "-1", " 1", "1 "]) {
    assert.equal(transferNumberAllowsDraft(control, draft), false, draft);
  }
});

test("TSInputNumber applies integer and negative grammars from component props", () => {
  const integer = input({ integer: true });
  assert.equal(transferNumberAllowsDraft(integer, "123"), true);
  assert.equal(transferNumberAllowsDraft(integer, "1.5"), false);

  const negative = input({ minimum: "-10" });
  assert.equal(transferNumberAllowsDraft(negative, "-1"), true);
  assert.equal(transferNumberAllowsDraft(negative, "-.5"), true);
  assert.equal(transferNumberAllowsDraft(negative, "+1"), false);
});

test("TSInputNumber width uses the native two-character prefix formula", () => {
  assert.equal(transferNumberDraftWidth(""), "2ch");
  assert.equal(transferNumberDraftWidth("1"), "3ch");
  assert.equal(transferNumberDraftWidth("12.5"), "6ch");
});
