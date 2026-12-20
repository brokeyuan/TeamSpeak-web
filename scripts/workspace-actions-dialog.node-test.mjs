import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { runFieldDialogOperation } from "../public/js/workspace-actions.js";

const source = await readFile(new URL("../public/js/workspace-actions.js", import.meta.url), "utf8");

test("field dialog waits for an operation rejection and returns its message", async () => {
  const outcome = await runFieldDialogOperation(async () => {
    throw new Error("request timed out");
  }, "unavailable");

  assert.deepEqual(outcome, { ok: false, message: "request timed out" });
});

test("field dialog treats an error result and nonzero result code as failures", async () => {
  assert.deepEqual(
    await runFieldDialogOperation(async () => ({ error: "permission denied" }), "unavailable"),
    { ok: false, message: "permission denied" },
  );
  assert.deepEqual(
    await runFieldDialogOperation(async () => ({ code: 1033, message: "target unavailable" }), "unavailable"),
    { ok: false, message: "target unavailable" },
  );
});

test("field dialog closes only after a successful operation", async () => {
  assert.deepEqual(
    await runFieldDialogOperation(async () => ({ code: 0, keepUserInput: false }), "unavailable"),
    { ok: true, message: "" },
  );
  assert.deepEqual(
    await runFieldDialogOperation(async () => true, "unavailable"),
    { ok: true, message: "" },
  );
});

test("native move-password popover closes before submitting and does not show server errors", () => {
  const start = source.indexOf('  const memberInputPopup = document.createElement("div");');
  const end = source.indexOf('  const whisperTypePopup = document.createElement("div");', start);
  assert.ok(start >= 0 && end > start);
  const popup = source.slice(start, end);
  assert.match(popup, /workspace-member-input-field/);
  assert.doesNotMatch(popup, /<label/);
  assert.match(popup, /data-action="cancelMemberInput"/);
  assert.match(source, /openMemberInputPopup\(\{ \.\.\.options, password: true, maxLength: 128 \}\)/);
  assert.match(source, /memberInputField\.type = password \? "password" : "text"/);
  assert.match(source, /memberInputField\.required = password/);
  assert.match(source, /memberInputConfirm\.disabled = memberInputField\.required && memberInputField\.value\.length === 0/);
  assert.match(source, /if \(!current\.waitForResult\) \{\s+hideMemberInputPopup\(\);\s+const result = await runFieldDialogOperation\(\(\) => current\.operation\(value\)/);
  assert.match(source, /if \(!result\.ok && !current\.password\)/);
});

test("privilege-key failures preserve timeout classification and native server errors", () => {
  assert.match(
    source,
    /setPrivilegeKeyError\(\s*result\?\.failure \|\| result\?\.error \|\| "unavailable",\s*result\?\.code,\s*\)/,
  );
  assert.match(
    source,
    /failure === "serverError" && Number\.isSafeInteger\(code\)[\s\S]*?replace\("\{code\}", String\(code\)\)/,
  );
});
