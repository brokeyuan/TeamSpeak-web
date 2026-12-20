import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  clientPermissionCopy,
  permissionErrorMessage,
  permissionRowMenuEdit,
  permissionRowNeedsCollectionRefresh,
  permissionRowSnapshot,
  rollbackPermissionEdit,
} from "../public/js/client-permissions.js";

const sourceUrl = new URL("../public/js/client-permissions.js", import.meta.url);
const permissionGroupsSourceUrl = new URL(
  "../public/js/permission-groups-workspace.js",
  import.meta.url,
);
const stylesheetUrl = new URL(
  "../public/css/server-permissions-workspace.css",
  import.meta.url,
);
const workspaceActionsStylesheetUrl = new URL(
  "../public/css/workspace-actions.css",
  import.meta.url,
);

function deepFreeze(value) {
  for (const item of Object.values(value)) {
    if (item && typeof item === "object") deepFreeze(item);
  }
  return Object.freeze(value);
}

function grantedRow(overrides = {}) {
  return {
    id: "i_channel_needed_join_power",
    value: 37,
    negated: false,
    skip: false,
    ...overrides,
  };
}

test("permission row menu negate and skip preserve the value and toggle one flag", () => {
  const row = deepFreeze(grantedRow({ skip: true }));

  assert.deepEqual(permissionRowMenuEdit(row, "negate"), {
    id: row.id,
    value: 37,
    negated: true,
    skip: true,
  });
  assert.deepEqual(permissionRowMenuEdit(row, "skip"), {
    id: row.id,
    value: 37,
    negated: false,
    skip: false,
  });
  assert.deepEqual(row, grantedRow({ skip: true }));
});

test("permission row menu ignores ungranted and unrelated actions", () => {
  const ungranted = deepFreeze(grantedRow({ value: null }));
  const granted = deepFreeze(grantedRow({ value: 0 }));

  assert.equal(permissionRowMenuEdit(ungranted, "negate"), null);
  assert.equal(permissionRowMenuEdit(ungranted, "skip"), null);
  assert.equal(permissionRowMenuEdit(granted, "add"), null);
  assert.equal(permissionRowMenuEdit(granted, "remove"), null);
  assert.equal(permissionRowMenuEdit(null, "negate"), null);
});

test("Chinese negate and skip menu labels match the repository MSI locale", () => {
  const zh = clientPermissionCopy("zh");
  assert.equal(zh.addNegateFlag, "添加否定标志");
  assert.equal(zh.removeNegateFlag, "移除否定标志");
  assert.equal(zh.addSkipFlag, "添加跳过标志");
  assert.equal(zh.removeSkipFlag, "移除跳过标志");
  assert.equal(zh.negateTooltip, "将服务器组的权限上限设为此值");
  assert.equal(zh.skipTooltip, "忽略频道和频道组权限");
});

test("the shared rollback restores only a draft and preserves acknowledged rows", () => {
  const directRow = grantedRow();
  const directBefore = structuredClone(directRow);
  for (const edit of [
    { id: directRow.id, value: 1 },
    { id: directRow.id, value: null },
    { id: directRow.id, value: 37, negated: true, skip: true },
    { id: directRow.id, value: 42 },
  ]) {
    assert.equal(rollbackPermissionEdit(directRow, edit), false);
    assert.deepEqual(directRow, directBefore);
  }

  for (const edit of [
    { id: directRow.id, value: 1 },
    { id: directRow.id, value: null },
    { id: directRow.id, value: 37, negated: true, skip: false },
    { id: directRow.id, value: 37, negated: false, skip: true },
    { id: directRow.id, value: 99 },
  ]) {
    const draftRow = grantedRow();
    const snapshot = permissionRowSnapshot(draftRow);
    draftRow.value = 1;
    draftRow.negated = true;
    draftRow.skip = true;

    assert.equal(rollbackPermissionEdit(draftRow, edit, snapshot), true);
    assert.deepEqual(draftRow, directBefore);
  }
});

test("collection refresh is required only when assigned filtering destroys a row", () => {
  assert.equal(
    permissionRowNeedsCollectionRefresh(grantedRow({ value: null }), {
      assignedOnly: true,
    }),
    true,
  );
  assert.equal(
    permissionRowNeedsCollectionRefresh(grantedRow({ value: null }), {
      assignedOnly: false,
    }),
    false,
  );
  assert.equal(
    permissionRowNeedsCollectionRefresh(grantedRow(), { assignedOnly: true }),
    false,
  );
});

test("write failures expose the exact TS3 message shape", () => {
  assert.equal(
    permissionErrorMessage({ message: "insufficient client permissions" }, "fallback"),
    "insufficient client permissions",
  );
  assert.equal(
    permissionErrorMessage(new Error("permission denied"), "fallback"),
    "permission denied",
  );
  assert.equal(permissionErrorMessage(null, "fallback"), "fallback");
});

test("save keeps rows interactive, rejects stale replies, and writes back in place", async () => {
  const source = await readFile(sourceUrl, "utf8");
  const saveStart = source.indexOf("async function save(edit)");
  const saveEnd = source.indexOf("\n\n  function valueEditor(", saveStart);
  assert.ok(saveStart >= 0 && saveEnd > saveStart);
  const save = source.slice(saveStart, saveEnd);

  assert.doesNotMatch(source, /content\.inert/);
  assert.doesNotMatch(source, /\.is-busy/);
  assert.doesNotMatch(source, /pendingRows/);
  assert.doesNotMatch(save, /pendingRows\.has/);
  assert.match(save, /rowWriteGenerations\.set\(edit\.id, writeGeneration\)/);
  assert.match(save, /writeGeneration !== rowWriteGenerations\.get\(edit\.id\)/);
  assert.match(save, /rollbackPermissionEdit\(row, edit, draftSnapshot\)/);
  assert.match(save, /applyLocalEdit\(row, edit\)/);
  assert.match(save, /refreshRenderedRow\(row, view\)/);
  assert.doesNotMatch(save, /await load\(\)/);
  assert.match(
    source,
    /function showOperationError[\s\S]*?notify\(message, "client-permissions", \{ level: "error" \}\);[\s\S]*?setStatus\(""\);[\s\S]*?setStatus\(message, "error"\)/,
  );
  assert.match(
    source,
    /if \(kind === "copy"\) \{[\s\S]*?catch \{\}[\s\S]*?return;/,
  );
  assert.match(
    source,
    /const editable\s*=\s*report\.canListPermissions === true\s*&&\s*report\.editable === true;[\s\S]*?permissionRowMenu\(row, \{ scope, copy, editable \}\)\s*\.map\(/,
  );
});

test("concurrent row writes preserve the user's current focus and scroll", async () => {
  const source = await readFile(sourceUrl, "utf8");
  const restoreStart = source.indexOf("function restoreViewState(view)");
  const restoreEnd = source.indexOf("\n\n  function rowIsEditable", restoreStart);
  const refreshStart = source.indexOf("function refreshRenderedRow(row, view = null)");
  const refreshEnd = source.indexOf("\n\n  function applyLocalEdit", refreshStart);
  assert.ok(restoreStart >= 0 && restoreEnd > restoreStart);
  assert.ok(refreshStart >= 0 && refreshEnd > refreshStart);

  const restore = source.slice(restoreStart, restoreEnd);
  const refresh = source.slice(refreshStart, refreshEnd);
  assert.match(restore, /const active = document\.activeElement;/);
  assert.match(restore, /if \(focusHasMoved\) return;/);
  assert.match(refresh, /scrollTop: content\.scrollTop/);
  assert.match(refresh, /renderRows\(\{ resetExpansion: false \}\);/);
  assert.match(refresh, /restoreViewState\(currentView\);/);
});

test("draft cleanup runs when search, collapse, or a full row render destroys its row", async () => {
  const source = await readFile(sourceUrl, "utf8");
  assert.match(source, /function discardDraftIfDestroyed\(\)/);
  assert.match(
    source,
    /if \(wrapper\.isConnected\) discardDraftIfDestroyed\(\);/,
  );
  assert.match(
    source,
    /if \(inspector\.isConnected\) discardDraftIfDestroyed\(\);/,
  );
  assert.match(
    source,
    /if \(!visible\.length\) \{[\s\S]*?discardDraftIfDestroyed\(\);[\s\S]*?return;/,
  );
  assert.match(
    source,
    /contentInner\.append\(rootCategory\);[\s\S]*?discardDraftIfDestroyed\(\);/,
  );
});

test("final permission geometry matches the source-level 24/20/12 contract", async () => {
  const css = await readFile(stylesheetUrl, "utf8");
  assert.match(css, /--spw-permission-row-height:\s*24px/);
  assert.match(
    css,
    /\.ts-permissions-root-group\s*\{[\s\S]*?padding:\s*0 var\(--spw-permission-edge-padding, 12px\)/,
  );
  assert.match(
    css,
    /\.ts-permission-entry\s*\{[\s\S]*?min-height:\s*var\(--spw-permission-row-height, 24px\)/,
  );
  assert.match(
    css,
    /:is\(\.tsv-view-size-category-h-compressed, \.tsv-window-no-sidebar\)[\s\S]*?--spw-permission-row-height:\s*20px/,
  );
  assert.match(
    css,
    /:is\(\.tsv-view-size-category-h-compressed, \.tsv-window-no-sidebar\)[\s\S]*?--tsv-control-element-height:\s*20px/,
  );
  assert.doesNotMatch(
    css,
    /\.server-permissions-workspace\.is-busy \.server-permissions-content\s*\{[\s\S]*?pointer-events:\s*none/,
  );
});

test("permission row context menu uses the MSI geometry and theme colors", async () => {
  const css = await readFile(workspaceActionsStylesheetUrl, "utf8");
  assert.match(
    css,
    /\.workspace-action-menu\[data-view="permission-row"\]\s*\{[\s\S]*?box-sizing:\s*content-box;[\s\S]*?inline-size:\s*170px;[\s\S]*?min-inline-size:\s*170px;[\s\S]*?border:\s*\.666667px solid transparent;/,
  );
  assert.match(
    css,
    /\.workspace-action-menu\[data-view="permission-row"\]::before\s*\{[\s\S]*?background:\s*linear-gradient\([\s\S]*?opacity:\s*\.8;/,
  );
  assert.match(
    css,
    /:root\[data-theme="light"\] \.workspace-action-menu\[data-view="permission-row"\]\s*\{[\s\S]*?--context-danger:\s*rgb\(230 25 25\);[\s\S]*?border-color:\s*rgb\(230 238 243\);/,
  );
  assert.match(
    css,
    /\.workspace-action-menu\[data-view="permission-row"\]\s+\.workspace-menu-section > button\s*\{[\s\S]*?block-size:\s*30px;[\s\S]*?min-block-size:\s*30px;[\s\S]*?padding:\s*4px 5px;[\s\S]*?gap:\s*10px;[\s\S]*?font:\s*450 15px \/ 19px var\(--font\);[\s\S]*?white-space:\s*nowrap;/,
  );
  assert.match(
    css,
    /\.workspace-action-menu\[data-view="permission-row"\]\s+\.workspace-menu-section svg\s*\{[\s\S]*?inline-size:\s*22px;[\s\S]*?block-size:\s*22px;/,
  );
});

test("permission group writes use latest-wins generations per permission row", async () => {
  const source = await readFile(permissionGroupsSourceUrl, "utf8");
  assert.match(source, /const permissionWriteGenerations = new Map\(\);/);
  assert.match(
    source,
    /const writeGeneration = \(permissionWriteGenerations\.get\(edit\.id\) \?\? 0\) \+ 1;[\s\S]*?permissionWriteGenerations\.set\(edit\.id, writeGeneration\);[\s\S]*?setStatus\(""\);/,
  );
  assert.match(
    source,
    /if \([\s\S]*?report !== activeReport \|\|[\s\S]*?writeGeneration !== permissionWriteGenerations\.get\(edit\.id\)[\s\S]*?\) return false;[\s\S]*?if \(result\?\.error\) throw new Error\(result\.error\);/,
  );
  assert.match(
    source,
    /catch \(error\) \{[\s\S]*?if \([\s\S]*?report !== activeReport \|\|[\s\S]*?writeGeneration !== permissionWriteGenerations\.get\(edit\.id\)[\s\S]*?\) return false;/,
  );
});
