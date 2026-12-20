import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const [detailsSource, detailsCss, mainSource, actionsSource] = await Promise.all([
  readFile(new URL("public/js/ts-details.js", root), "utf8"),
  readFile(new URL("public/css/ts-details.css", root), "utf8"),
  readFile(new URL("public/js/main.js", root), "utf8"),
  readFile(new URL("public/js/workspace-actions.js", root), "utf8"),
]);

test("member group rows carry the native remove accessory", () => {
  assert.match(
    detailsSource,
    /const canUnassignServer = permissions\?\.actions\?\.includes\("unassignServerGroup"\) === true;/,
  );
  assert.match(
    detailsSource,
    /const canSetChannel = choices\?\.canResetChannelGroup === true \|\|\s*permissions\?\.actions\?\.includes\("setChannelGroup"\) === true;/s,
  );
  assert.match(detailsSource, /removable: canSetChannel,/);
  assert.match(detailsSource, /defaultChannelGroupId: choices\?\.defaultChannelGroupId \?\? data\.defaultChannelGroup,/);
  assert.match(
    detailsSource,
    /const removable = canUnassignServer &&\s*Boolean\(choice && choice\.selected === true && choice\.allowed === true\);/s,
  );
  assert.match(detailsSource, /function memberGroupList\(items, bindTooltip, onRemove\)/);
  assert.match(detailsSource, /if \(item\.removable && typeof onRemove === "function"\)/);
  assert.match(
    detailsSource,
    /"tsv-button tsv-action-subtle-destructive tsv-button-plain tsv-button-has-image"/,
  );
  assert.match(detailsSource, /createIcon\("item_decline", "tsv-icon", "decline"\)/);
  assert.match(detailsSource, /button\.addEventListener\("click", requestRemove\);/);
  assert.match(detailsSource, /button\.addEventListener\("contextmenu", requestRemove\);/);
  assert.match(detailsSource, /event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*onRemove\(event, item\);/s);
  assert.match(
    detailsSource,
    /const removeGroup = typeof onRemoveGroup === "function"\s*\? \(event, item\) => onRemoveGroup\(event, data, permissions, item\)\s*: null;/s,
  );
  assert.match(
    detailsSource,
    /groups\.append\(memberGroupList\(channelItems, bindTooltip, removeGroup\)\)/,
  );
  assert.match(
    detailsSource,
    /groups\.append\(memberGroupList\(serverItems, bindTooltip, removeGroup\)\)/,
  );
  assert.match(detailsSource, /if \(onRemoveGroup !== undefined && typeof onRemoveGroup !== "function"\)/);
});

test("remove accessory styling matches the error tint", () => {
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.tsv-action-subtle-destructive \{ color: var\(--tsv-error-light-color\); cursor: default; \}/,
  );
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.tsv-item-accessory \{ align-items: center; display: flex; position: relative; z-index: 1; \}/,
  );
});

test("remove confirmation reuses the native warning wording and group actions", () => {
  assert.match(actionsSource, /removeGroupWarning: "Are you sure you want to remove \{client\} from group \{group\}\?",/);
  assert.match(actionsSource, /removeGroupWarning: "您确定要将 \{client\} 从组 \{group\} 中移除吗？",/);
  assert.match(actionsSource, /remove: "Remove",/);
  assert.match(actionsSource, /remove: "移除",/);
  assert.match(
    actionsSource,
    /workspace-group-remove-confirmation[\s\S]*?data-action="confirmMemberGroupRemove"/,
  );
  assert.match(actionsSource, /function removeMemberGroup\(event, client, permissions, group\)/);
  assert.match(
    actionsSource,
    /const value = isChannel\s*\? group\.defaultChannelGroupId\s*: group\.entry\?\.id \?\? group\.id;/s,
  );
  assert.match(actionsSource, /const action = isChannel \? "setChannelGroup" : "unassignServerGroup";/);
  assert.match(actionsSource, /groupRemoveConfirmLabel\.textContent = copy\("confirm"\);/);
  assert.match(actionsSource, /void api\.applyAction\(target, action, value\)\.then\(result => \{/);
  assert.match(actionsSource, /removeMemberGroup\(event, client, permissions, group\) \{\s*return removeMemberGroup\(event, client, permissions, group\);\s*\},/s);
});

test("member details refresh permissions after live group changes", () => {
  assert.match(
    mainSource,
    /onRemoveGroup: \(event, member, permissions, group\) =>\s*workspaceActions\.removeMemberGroup\(event, member, permissions, group\),/s,
  );
  assert.match(
    mainSource,
    /if \(workspaceItem\?\.kind === "member" && workspaceItem\.id === msg\.clientId\) \{[\s\S]*?setWorkspaceItem\(\{ kind: "member", id: workspaceItem\.id, uid: workspaceItem\.uid \}, true, true\);[\s\S]*?\}/,
  );
});
