import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  PERMISSION_GROUP_KIND,
  permissionRowValueKind,
} from "../public/js/permission-group-model.js";
import {
  createGroupMemberCapabilityState,
  groupMemberCapabilityEnabled,
  normalizeFixedTarget,
  normalizeGroupDirectoryCapabilities,
  permissionRowIsEditable,
  reconcileGroupCatalogs,
  unwrapFixedReport,
  unwrapGroups,
} from "../public/js/permission-groups-workspace.js";
import {
  filterServerPermissionRows,
  groupServerPermissionRows,
  normalizePermissionViewPreferences,
  normalizeServerPermissionInput,
  readPermissionViewPreferences,
  serverPermissionCategoryLabel,
  summarizeServerPermissionRows,
  writePermissionViewPreferences,
} from "../public/js/server-permissions-workspace.js";

const categories = [
  { key: "category:0", order: 0, root: "global", section: null },
  { key: "category:1", order: 1, root: "global", section: "information" },
  { key: "category:2", order: 2, root: "virtualServer", section: null },
  { key: "category:3", order: 3, root: "virtualServer", section: "settings" },
];

test("server permission workspace uses the MSI Chinese negate label", async () => {
  const source = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  assert.match(source, /\bnegated:\s*"否定"/);
  assert.doesNotMatch(source, /\bnegated:\s*"取反"/);
});

test("permission group access errors distinguish denied lists from empty groups", () => {
  assert.deepEqual(
    unwrapGroups({
      groups: [],
      capabilities: { list: false },
      error: null,
    }, "权限不足，无法显示组"),
    {
      groups: [],
      capabilities: { list: false },
      error: "权限不足，无法显示组",
    },
  );
  assert.deepEqual(
    unwrapGroups({
      groups: [],
      capabilities: { list: false },
      error: "transport failed",
    }, "权限不足，无法显示组"),
    {
      groups: [],
      capabilities: { list: false },
      error: "transport failed",
    },
  );
  assert.deepEqual(
    unwrapGroups({
      groups: [],
      capabilities: { list: true },
    }, "权限不足，无法显示组"),
    {
      groups: [],
      capabilities: { list: true },
      error: null,
    },
  );
  assert.deepEqual(
    unwrapGroups({
      groups: [{
        id: "6",
        name: "Guest",
        defaultGroupIds: {
          available: true,
          defaultServerGroup: "6",
          defaultChannelGroup: "8",
          defaultChannelAdminGroup: "9",
        },
      }],
    }),
    {
      groups: [{
        id: "6",
        name: "Guest",
        defaultGroupIds: {
          available: true,
          defaultServerGroup: "6",
          defaultChannelGroup: "8",
          defaultChannelAdminGroup: "9",
        },
      }],
      capabilities: {},
      error: null,
      defaultGroupIds: {
        available: true,
        defaultServerGroup: "6",
        defaultChannelGroup: "8",
        defaultChannelAdminGroup: "9",
      },
    },
  );
});

test("denied group directories retain known groups until access recovers", () => {
  const known = {
    server: [{ id: "6", name: "Guest" }],
    channel: [{ id: "8", name: "Channel Guest" }],
  };
  const deniedServer = reconcileGroupCatalogs(
    known,
    { groups: [], capabilities: { list: false } },
    { groups: [{ id: "9", name: "Refreshed channel group" }], capabilities: { list: true } },
  );
  assert.deepEqual(deniedServer, {
    server: known.server,
    channel: [{ id: "9", name: "Refreshed channel group" }],
  });

  const deniedChannel = reconcileGroupCatalogs(
    deniedServer,
    { groups: [{ id: "7", name: "Refreshed server group" }], capabilities: { list: true } },
    { groups: [], capabilities: { list: false } },
  );
  assert.deepEqual(deniedChannel, {
    server: [{ id: "7", name: "Refreshed server group" }],
    channel: [{ id: "9", name: "Refreshed channel group" }],
  });

  assert.deepEqual(
    reconcileGroupCatalogs(
      deniedChannel,
      { groups: [{ id: "6", name: "Restored server group" }], capabilities: { list: true } },
      { groups: [{ id: "8", name: "Restored channel group" }], capabilities: { list: true } },
    ),
    {
      server: [{ id: "6", name: "Restored server group" }],
      channel: [{ id: "8", name: "Restored channel group" }],
    },
  );
});

test("error-only permission denials retain known groups", () => {
  const denied = unwrapGroups({
    groups: [],
    error: "TeamSpeak server error: insufficient client permissions (id=2568)",
  }, "Permissions denied");
  assert.deepEqual(denied, {
    groups: [],
    capabilities: { list: false },
    error: "TeamSpeak server error: insufficient client permissions (id=2568)",
  });
  assert.deepEqual(
    reconcileGroupCatalogs(
      {
        server: [{ id: "6", name: "Known server group" }],
        channel: [{ id: "8", name: "Known channel group" }],
      },
      denied,
      {
        groups: [{ id: "9", name: "Fresh channel group" }],
        capabilities: { list: true },
        error: null,
      },
    ),
    {
      server: [{ id: "6", name: "Known server group" }],
      channel: [{ id: "9", name: "Fresh channel group" }],
    },
  );
});

function row(id, value, description = id, category = categories[0]) {
  return {
    id,
    name: id,
    description,
    value,
    valueKind: id.startsWith("b_") ? "boolean" : "integer",
    category,
  };
}

function classLiteralFor(source, variableName) {
  const pattern = new RegExp(
    `const\\s+${variableName}\\s*=\\s*node\\(\\s*["'][^"']+["']\\s*,\\s*["']([^"']+)["']`,
    "s",
  );
  const match = source.match(pattern);
  assert.ok(match, `Expected a static class literal for ${variableName}`);
  return match[1];
}

function assertClassTokens(value, expected, label) {
  const actual = new Set(value.split(/\s+/).filter(Boolean));
  for (const className of expected) {
    assert.ok(actual.has(className), `${label} is missing class ${className}`);
  }
}

function callBodyFor(source, callee) {
  const marker = `${callee}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `Expected a call to ${callee}`);
  const end = source.indexOf(");", start + marker.length);
  assert.ok(end >= 0, `Expected ${callee} to have a terminating semicolon`);
  return source.slice(start + marker.length, end);
}

function assertExactClass(source, variableName, expected, label) {
  assert.equal(classLiteralFor(source, variableName), expected, label);
}

function functionSourceFor(source, functionName) {
  const signaturePattern = new RegExp(`\\n[ \\t]*(?:async\\s+)?function ${functionName}\\(`);
  const signature = signaturePattern.exec(source);
  assert.ok(signature, `Expected the ${functionName} function`);
  const remainder = source.slice(signature.index + signature[0].length);
  const signatureIndent = signature[0].match(/^\n([ \t]*)/)[1].length;
  const nextFunctionPattern = /\n([ \t]*)(?:async\s+)?function /g;
  let nextFunction = null;
  for (let match = nextFunctionPattern.exec(remainder); match; match = nextFunctionPattern.exec(remainder)) {
    if (match[1].length <= signatureIndent) {
      nextFunction = match;
      break;
    }
  }
  assert.ok(nextFunction, `Expected ${functionName} to end before the next sibling function`);
  return source.slice(
    signature.index,
    signature.index + signature[0].length + nextFunction.index,
  );
}

function assertSourceOrder(source, fragments, label) {
  let previous = -1;
  for (const fragment of fragments) {
    const next = source.indexOf(fragment, previous + 1);
    assert.ok(next > previous, `${label} must contain ${fragment} after the previous native child`);
    previous = next;
  }
}

test("permission group directory uses the native simple-cell component contract", async () => {
  const [script, stylesheet] = await Promise.all([
    readFile(new URL("../public/js/permission-groups-workspace.js", import.meta.url), "utf8"),
    readFile(new URL("../public/css/server-permissions-workspace.css", import.meta.url), "utf8"),
  ]);
  const simpleCellSource = functionSourceFor(script, "simpleCell");
  const groupRow = functionSourceFor(script, "groupRow");
  const editorRow = functionSourceFor(script, "editorRow");
  const createNativeList = functionSourceFor(script, "createNativeList");
  const appendNativeListItem = functionSourceFor(script, "appendNativeListItem");
  const permissionTargetSelector = functionSourceFor(script, "permissionTargetSelector");
  const renderCustomPermissions = functionSourceFor(script, "renderCustomPermissions");
  const renderGroupSection = functionSourceFor(script, "renderGroupSection");
  const renderOverview = functionSourceFor(script, "renderOverview");
  const renderGroupIcon = functionSourceFor(script, "renderGroupIcon");
  const saveGroupName = functionSourceFor(script, "saveGroupName");

  assert.match(simpleCellSource, /"tsv-item tsv-item-active-secondary "/);
  assert.match(simpleCellSource, /input \? "tsv-item-container tsv-editor"/);
  assert.match(simpleCellSource, /actionable\s*\? "tsv-item-container tsv-action"/);
  assert.match(simpleCellSource, /node\("div", "tsv-item-content"\)/);
  assert.match(simpleCellSource, /node\("div", "tsv-item-text tsv-flex-grow"\)/);
  assert.match(simpleCellSource, /if \(actionable\) row\.append\(node\("div", "tsv-item-highlight"\)\);/);
  assert.doesNotMatch(simpleCellSource, /tsv-item-accessory/);
  assert.match(groupRow, /iconNode: renderGroupIcon\(group\)/);
  assert.match(groupRow, /rowClass: "permission-group-row"/);
  assert.match(
    groupRow,
    /row\.addEventListener\("click", event => \{[\s\S]*?void openGroup\(kind, group\.id\);[\s\S]*?\}\);/,
  );
  assert.match(groupRow, /row\.addEventListener\("contextmenu", openContext\);/);
  assert.match(renderGroupIcon, /image\.className = "tsv-icon client-group-icon";/);
  assert.match(renderGroupIcon, /icon\("empty", "tsv-icon-primary client-group-icon"\)/);
  assert.match(
    renderGroupIcon,
    /image\.addEventListener\("error", \(\) => \{[\s\S]*?box\.replaceChildren\(icon\("empty", "tsv-icon-primary client-group-icon"\)\);[\s\S]*?\}, \{ once: true \}\);/,
  );
  assert.match(renderGroupIcon, /const iconId = Number\(group\?\.iconId\);/);
  assert.match(
    renderGroupIcon,
    /queueMicrotask\(\(\) => void showServerIcon\(box, iconPreviews\.get, iconId\)\);/,
  );

  assertExactClass(
    renderGroupSection,
    "section",
    "ts-widget-wrapper permission-group-section",
    "native widget wrapper",
  );
  assertExactClass(
    renderGroupSection,
    "header",
    "ts-widget-section-header",
    "native widget section header",
  );
  assertExactClass(renderGroupSection, "card", "ts-widget ts-card permission-group-card", "native widget card");
  assert.match(renderGroupSection, /const nativeList = createNativeList\(\);/);
  assertExactClass(
    createNativeList,
    "list",
    "ts-list-root permission-group-list",
    "native list root",
  );
  assertExactClass(
    createNativeList,
    "scroller",
    "vue-recycle-scroller ts-list-scroller ready page-mode direction-vertical",
    "native recycle scroller",
  );
  assertExactClass(
    createNativeList,
    "itemWrapper",
    "vue-recycle-scroller__item-wrapper",
    "native item wrapper",
  );
  assertExactClass(
    createNativeList,
    "slot",
    "vue-recycle-scroller__slot",
    "native after slot",
  );
  assert.match(createNativeList, /scroller\.append\(itemWrapper, slot\);/);
  assert.match(createNativeList, /list\.append\(scroller\);/);
  assertExactClass(
    appendNativeListItem,
    "view",
    "vue-recycle-scroller__item-view",
    "native item view",
  );
  assert.match(appendNativeListItem, /index \* permissionGroupCellSize\(\)/);
  assert.match(appendNativeListItem, /itemWrapper\.append\(view\);/);
  assert.match(
    renderGroupSection,
    /nativeList\.itemWrapper\.style\.minHeight =\s*visibleGroups\.length \* permissionGroupCellSize\(\) \+ "px";/,
  );
  assert.match(renderGroupSection, /nativeList\.slot\.append\(add\);/);
  assert.match(renderGroupSection, /section\.append\(header, card\);/);
  assert.match(
    renderGroupSection,
    /sourceGroups\.length > 0 && visibleGroups\.length === 0[\s\S]*?text: copy\.noResults/,
  );
  assert.match(
    renderGroupSection,
    /creatingNewGroup[\s\S]*?editorRow\(kind, null, \{ newGroup: true \}\)/,
  );
  assert.doesNotMatch(renderGroupSection, /tsv-item-accessory/);

  assertExactClass(
    renderCustomPermissions,
    "section",
    "ts-widget-wrapper permission-custom-section",
    "native custom permissions wrapper",
  );
  assertExactClass(
    renderCustomPermissions,
    "row",
    "ts-option-row ts-option-default-channel",
    "native custom permissions option row",
  );
  assert.match(
    renderCustomPermissions,
    /permissionTargetSelector\(\s*copy\.channels,/,
  );
  assert.match(
    renderCustomPermissions,
    /permissionTargetSelector\(\s*copy\.clients,/,
  );
  assertExactClass(
    permissionTargetSelector,
    "selector",
    "ts-item-selector",
    "native item selector",
  );
  assertExactClass(
    permissionTargetSelector,
    "button",
    "tsv-button tsv-button-outlined",
    "native outlined selector button",
  );
  assertExactClass(
    permissionTargetSelector,
    "content",
    "tsv-button-content tsv-flex tsv-flex-snd-center",
    "native selector button content",
  );
  assert.match(permissionTargetSelector, /filter\.placeholder = copy\.search;/);
  assert.match(
    permissionTargetSelector,
    /const query = filter\.value\.trim\(\)\.toLowerCase\(\);/,
  );
  assert.match(
    permissionTargetSelector,
    /focusTimer = window\.setTimeout\(\(\) => \{[\s\S]*?filter\.focus\(\{ preventScroll: true \}\);[\s\S]*?\}, 100\);/,
  );

  assert.equal(
    /input\.maxLength = (\d+);/.exec(editorRow)?.[1],
    "524288",
    "native group editor input maximum length",
  );
  assertExactClass(
    editorRow,
    "inputBox",
    "ts-text-input-box",
    "native editor text input box",
  );
  assertExactClass(
    editorRow,
    "inputBoxInner",
    "ts-text-input-box-inner hideDisclosure hideDelete hideReveal",
    "native editor text input internals",
  );
  assert.match(editorRow, /input\.addEventListener\("keyup", event =>[\s\S]*?event\.key === "Enter"[\s\S]*?finish\(true\);/);
  assert.match(editorRow, /input\.addEventListener\("keydown", event =>[\s\S]*?event\.key === "Escape"[\s\S]*?finish\(false\);/);
  assert.match(
    editorRow,
    /input\.placeholder = existing\?\.name \?\? copy\.newGroup;/,
    "renaming uses the native current display name as its placeholder",
  );
  assert.doesNotMatch(
    editorRow,
    /input\.select\(\)/,
    "the native rename editor focuses without selecting the existing name",
  );
  assert.doesNotMatch(editorRow, /input\.value\.trim\(\)/);
  assert.match(
    editorRow,
    /if \(!commit \|\| \(newGroup && name\.length === 0\)\)/,
  );
  assert.match(editorRow, /accept\.append\(icon\("navigation_forward"\)\);/);
  assert.match(editorRow, /reveal\.append\(icon\("visible"\)\);/);
  assert.match(editorRow, /remove\.append\(icon\("item_close"\)\);/);
  assert.match(
    editorRow,
    /input\.addEventListener\("blur", \(\) => \{[\s\S]*?window\.setTimeout\(\(\) => \{[\s\S]*?finish\(false\);[\s\S]*?\}, 100\);[\s\S]*?\}\);/,
  );
  assert.match(
    editorRow,
    /const editorSnapshot = editor;[\s\S]*?row\.isConnected[\s\S]*?editor === editorSnapshot[\s\S]*?finish\(false\);/,
    "stale blur timers cannot cancel a newer or detached group editor",
  );
  assert.match(
    saveGroupName,
    /editor = null;\s*setBusy\(true\);\s*renderView\(\);\s*setStatus\(""\);/,
    "native group mutation closes and repaints the editor before awaiting the request",
  );
  assert.match(
    saveGroupName,
    /catch \(error\) \{\s*if \(id === null\) reportMutationError\(error, copy\.createFailed\);\s*renderView\(\);/,
    "native rename failures remain silent while creation failures notify",
  );
  assert.match(
    editorRow,
    /input\.addEventListener\("pointerdown", \(\) => \{[\s\S]*?window\.clearTimeout\(cancelTimer\);[\s\S]*?\}\);/,
  );

  assert.match(
    renderOverview,
    /node\(\s*"div",\s*"ts-sticky-bar ts-bar-background tsv-header-safe-area permission-groups-native-sticky-bar",?\s*\)/s,
  );
  assert.match(
    renderOverview,
    /node\(\s*"nav",\s*"tsv-navigation-bar tsv-bar tsv-no-padding tsv-readability permission-groups-native-navigation",?\s*\)/s,
  );
  assert.match(
    renderOverview,
    /node\(\s*"li",\s*"tsv-item tsv-item-active-secondary",?\s*\)/s,
  );
  assert.match(
    renderOverview,
    /"mode_server_permissions",\s*"tsv-icon tsv-icon-primary tsv-icon-mode-server-permissions"/,
  );
  assert.match(
    renderOverview,
    /navigation\.append\(titleItem, titleSpacer, searchItem, filterItem\);/,
  );
  assert.match(
    renderOverview,
    /node\(\s*"div",\s*"tsv-view tsv-body tsv-clearance tsv-scroll-area-v permission-groups-native-body",?\s*\)/s,
  );
  assert.match(
    renderOverview,
    /node\("div", "tsv-readability ts-widget-container permission-groups-widgets"\)/,
  );
  assert.match(
    renderOverview,
    /widgetContainer\.append\(\s*serverSection,\s*channelSection,\s*renderCustomPermissions\(\),\s*\);/,
  );
  assert.match(renderOverview, /inputWrapper\.append\(addon, search\);/);
  assert.match(renderOverview, /searchItem\.append\(inputBox\);/);
  assert.match(
    renderOverview,
    /body\.append\(widgetContainer\);\s*content\.append\(stickyBar, body\);\s*const updateSticky[\s\S]*?body\.scrollTop <= 6/,
  );

  assert.match(
    stylesheet,
    /\.permission-groups-workspace\[data-view="overview"\] \.permission-group-row\.tsv-item\s*\{[^}]*height:\s*var\(--permission-group-cell-size,\s*28px\);[^}]*padding:\s*0 var\(--tsv-padding-h,\s*20px\);/s,
  );
  assert.match(
    stylesheet,
    /\.permission-group-row > \.tsv-item-container\s*\{[^}]*width:\s*100%;[^}]*margin:\s*0;/s,
  );
  assert.match(
    stylesheet,
    /\.icon-container\.permission-group-icon\s*\{[^}]*width:\s*var\(--tsv-icon-size,\s*22px\);[^}]*height:\s*var\(--tsv-icon-size,\s*22px\);[^}]*flex:\s*0 0 var\(--tsv-icon-size,\s*22px\);/s,
  );
  assert.match(
    stylesheet,
    /\.permission-group-row \.tsv-item-text\s*\{[^}]*margin:\s*0 0 0 var\(--tsv-padding-h-small,\s*10px\);/s,
  );
  assert.match(
    stylesheet,
    /\.vue-recycle-scroller__item-view\s*\{[^}]*position:\s*absolute;[^}]*height:\s*var\(--permission-group-cell-size,\s*28px\);/s,
  );
  assert.match(
    stylesheet,
    /\.permission-group-row > \.tsv-item-highlight\s*\{[^}]*display:\s*none;/s,
  );
  assert.match(
    stylesheet,
    /\.permission-custom-section \.ts-option-row\s*\{[^}]*height:\s*26px;[^}]*margin:\s*0 0 3px;/s,
  );
  assert.match(
    stylesheet,
    /\.permission-group-badge\.tsv-item-badge-count\s*\{[^}]*border-radius:\s*10px;[^}]*background:\s*var\(--tsv-tint,[^}]*color:\s*var\(--tsv-contrast-bg,[^}]*font-weight:\s*bolder;/s,
  );
  assert.match(
    stylesheet,
    /\.ts-widget-section-header \.title::before,[\s\S]*?\.ts-widget-section-header \.title::after\s*\{[^}]*position:\s*absolute;[^}]*content:\s*"";/s,
  );
});

test("permission group navigation and search state follow the native page lifecycle", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  const navigationGroups = functionSourceFor(script, "navigationGroups");
  const rememberSearchValue = functionSourceFor(script, "rememberSearchValue");
  const renderNavigation = functionSourceFor(script, "renderNavigation");

  assert.match(script, /let permissionGroupsOverviewQuery = "";/);
  assert.match(
    rememberSearchValue,
    /overviewQuery = search\.value;\s*permissionGroupsOverviewQuery = search\.value;/,
  );
  assert.match(
    renderNavigation,
    /groupNavigationButton\.hidden = fixedTarget \|\| !group;/,
  );
  assert.match(renderNavigation, /search\.value = searchValueForView\(\);/);
  assert.match(
    navigationGroups,
    /let candidates = sortPermissionGroups\(currentGroups\(\)\);/,
  );
  assert.match(
    navigationGroups,
    /scope === PERMISSION_GROUP_KIND\.server/,
    "server group details and member navigation remove the default server guest group",
  );
  assert.match(
    navigationGroups,
    /!permissionGroupDefaultFlags\(group, scope, defaultGroupIds\)\.serverGuest/,
  );
  assert.match(
    navigationGroups,
    /candidates = \[active, \.\.\.candidates\.filter\(group => String\(group\.id\) !== String\(groupId\)\)\];/,
  );
  assert.match(navigationGroups, /return candidates\.slice\(0, 12\);/);
  assert.match(
    script,
    /function showGroupNavigation\(anchor\) \{\s*if \(!currentGroup\(\)\) return;\s*const candidates = navigationGroups\(\);/,
  );
  assert.match(
    script,
    /openMenu\(\{ x: bounds\.left, y: bounds\.bottom \+ 4 \}, candidates\.map\([\s\S]*?\), \{ minWidth: bounds\.width \}\);/,
  );
  assert.doesNotMatch(
    functionSourceFor(script, "showGroupNavigation"),
    /if \(!candidates\.length\) return;/,
    "the native navigation button still opens its menu lifecycle when buttons are empty",
  );
});

test("permission group menus follow the native context menu lifecycle", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  const openMenu = functionSourceFor(script, "openMenu");
  const confirmationStart = script.indexOf("function openConfirmation(");
  const confirmationEnd = script.indexOf("function message(", confirmationStart);
  assert.ok(confirmationStart >= 0 && confirmationEnd > confirmationStart);
  const confirmation = script.slice(confirmationStart, confirmationEnd);
  const permissionTargetSelector = functionSourceFor(script, "permissionTargetSelector");

  assert.match(
    openMenu,
    /"tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding server-permissions-popup-menu"/,
  );
  assert.match(openMenu, /function openMenu\(point, actions, \{ minWidth = 0 \} = \{\}\)/);
  assert.match(openMenu, /if \(minWidth > 0\) menu\.style\.minWidth = minWidth \+ "px";/);
  assert.match(openMenu, /document\.addEventListener\("click", dismiss, true\);/);
  assert.doesNotMatch(openMenu, /document\.addEventListener\("keydown"/);
  assert.match(openMenu, /document\.addEventListener\("keyup", dismiss\);/);
  assert.match(openMenu, /window\.addEventListener\("resize", onResize\);/);
  assert.match(openMenu, /document\.removeEventListener\("click", dismiss, true\);/);
  assert.doesNotMatch(openMenu, /document\.removeEventListener\("keydown"/);
  assert.match(openMenu, /document\.removeEventListener\("keyup", dismiss\);/);
  assert.match(openMenu, /window\.removeEventListener\("resize", onResize\);/);
  assert.doesNotMatch(openMenu, /event\.stopPropagation\(\)/);
  assert.doesNotMatch(openMenu, /previousFocus|restoreFocus|focus\(\{ preventScroll/);
  assert.match(confirmation, /document\.addEventListener\("click", dismiss, true\);/);
  assert.match(confirmation, /document\.addEventListener\("keyup", dismiss\);/);
  assert.match(confirmation, /window\.addEventListener\("resize", onResize\);/);
  assert.match(confirmation, /document\.removeEventListener\("click", dismiss, true\);/);
  assert.match(confirmation, /document\.removeEventListener\("keyup", dismiss\);/);
  assert.match(confirmation, /window\.removeEventListener\("resize", onResize\);/);
  assert.doesNotMatch(confirmation, /document\.addEventListener\("keydown"/);
  assert.doesNotMatch(confirmation, /event\.stopPropagation\(\)/);
  assert.equal(
    [...confirmation.matchAll(/document\.addEventListener\("click", dismiss, true\);/g)].length,
    1,
    "the confirmation installs one global click listener",
  );
  assert.equal(
    [...confirmation.matchAll(/document\.addEventListener\("keyup", dismiss\);/g)].length,
    1,
    "the confirmation installs one global Escape listener",
  );
  assert.ok(openMenu.indexOf("activeMenuClose = () => {") < openMenu.indexOf("queueMicrotask("));
  assert.ok(confirmation.indexOf("activeMenuClose = closeCallback;") < confirmation.indexOf("queueMicrotask("));
  assert.match(permissionTargetSelector, /const onResize = \(\) => close\(true\);[\s\S]*?window\.addEventListener\("resize", onResize\);/);
  assert.match(permissionTargetSelector, /window\.removeEventListener\("resize", onResize\);/);
  assert.match(
    permissionTargetSelector,
    /if \(activeMenuClose === close\) activeMenuClose = null;/,
  );
  assert.match(permissionTargetSelector, /if \(restoreFocus\) button\.focus\(\{ preventScroll: true \}\);/);
});

test("stale menu microtasks cannot reattach global listeners after close", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  const openMenu = functionSourceFor(script, "openMenu");

  assert.match(openMenu, /let cancelled = false;\s*let attached = false;/);
  assert.match(openMenu, /activeMenuClose = \(\) => \{\s*cancelled = true;/);
  assert.match(
    openMenu,
    /queueMicrotask\(\(\) => \{\s*if \(cancelled \|\| !menu\.isConnected\) return;\s*attached = true;/,
  );
});

test("permission search follows the native technical-name contract", () => {
  const rows = [
    row("b_channel_join_ignore_password", 1, "Ignore channel password"),
    row("i_channel_join_power", undefined, "Join Power"),
    row("i_client_talk_power", 25, "Talk power"),
  ];
  assert.deepEqual(
    filterServerPermissionRows(rows, { query: "POWER", assignedOnly: false })
      .map(item => item.id),
    ["i_channel_join_power", "i_client_talk_power"],
  );
  assert.deepEqual(
    filterServerPermissionRows(rows, { query: "Ignore channel password" }),
    [rows[0]],
  );
  assert.deepEqual(
    filterServerPermissionRows(rows, { query: " password" }),
    [rows[0]],
  );
  assert.deepEqual(
    filterServerPermissionRows(rows, { query: "password " }),
    [],
  );
  assert.deepEqual(
    filterServerPermissionRows(rows, { query: "b_channel_join_ignore_password" })
      .map(item => item.id),
    ["b_channel_join_ignore_password"],
  );
  assert.deepEqual(
    filterServerPermissionRows(rows, { query: "", assignedOnly: true })
      .map(item => item.id),
    ["b_channel_join_ignore_password", "i_client_talk_power"],
  );
  assert.deepEqual(
    filterServerPermissionRows(rows, { query: "channel", assignedOnly: true })
      .map(item => item.id),
    ["b_channel_join_ignore_password"],
  );
});

test("filter statistics count removed rows and expose matching rows when collapsed", () => {
  const rows = [
    row("i_client_talk_power", 25, "Talk power", categories[3]),
    row("b_channel_join_ignore_password", 1, "Ignore password", categories[1]),
    row("i_channel_join_power", null, "Join power", categories[2]),
    row("i_icon_id", null, "Icon", categories[0]),
  ];
  const visible = filterServerPermissionRows(rows, { query: "power" });
  const summary = summarizeServerPermissionRows(rows, visible, categories);

  assert.deepEqual(summary, [
    { key: "global", totalCount: 2, matchingCount: 0, filteredCount: 2 },
    { key: "virtualServer", totalCount: 2, matchingCount: 2, filteredCount: 0 },
  ]);
});

test("permission rows retain native root and section order", () => {
  const rows = [
    row("i_client_talk_power", 25, "Talk power", categories[3]),
    row("b_channel_join_ignore_password", 1, "Ignore password", categories[1]),
    row("i_channel_join_power", null, "Join power", categories[2]),
    row("i_icon_id", null, "Icon", categories[0]),
  ];
  const grouped = groupServerPermissionRows(rows, categories);

  assert.deepEqual(grouped.map(group => group.root), ["global", "virtualServer"]);
  assert.deepEqual(grouped[0].direct.map(item => item.id), ["i_icon_id"]);
  assert.deepEqual(grouped[0].sections.map(section => [
    section.section,
    section.rows.map(item => item.id),
  ]), [
    ["information", ["b_channel_join_ignore_password"]],
  ]);
  assert.deepEqual(grouped[1].sections.map(section => [
    section.section,
    section.rows.map(item => item.id),
  ]), [
    ["settings", ["i_client_talk_power"]],
  ]);
});

test("unknown categories remain visible in a final uncategorized root", () => {
  const unknown = {
    key: "uncategorized:26",
    order: 26,
    root: "uncategorized",
    section: null,
  };
  const grouped = groupServerPermissionRows([
    row("i_future_permission", 7, "Future", unknown),
    row("i_channel_join_power", 1, "Join", categories[2]),
  ], categories);

  assert.deepEqual(grouped.map(group => group.root), ["virtualServer", "uncategorized"]);
});

test("permission value normalization follows native parseInt and clamping", () => {
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", null), "42"),
    { value: 42, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("b_channel_join_ignore_password", null), "1"),
    { value: 1, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("b_channel_join_ignore_password", null), "2"),
    { value: 2, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", null), "1000000000"),
    { value: 999_999_999, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", null), "-1000000000"),
    { value: -999_999_999, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", null), "1.5"),
    { value: 1, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", null), "0x10"),
    { value: 16, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", null), "-0x10"),
    { value: -16, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", 17), "not a number", 17),
    { value: 17, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", null), "not a number", 1),
    { value: 1, error: null },
  );
  assert.deepEqual(
    normalizeServerPermissionInput(row("i_channel_join_power", 23), "not a number"),
    { value: 23, error: null },
  );
});

test("permission view options retain native defaults and localStorage values", () => {
  assert.deepEqual(normalizePermissionViewPreferences(null), {
    assignedOnly: false,
    descriptions: true,
    valueTypes: true,
  });
  const values = new Map([
    ["filter_unassigned_permissions", "true"],
    ["show_permission_descriptions", "false"],
    ["show_permission_types", "false"],
  ]);
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(readPermissionViewPreferences(storage), {
    assignedOnly: true,
    descriptions: false,
    valueTypes: false,
  });
  writePermissionViewPreferences({
    assignedOnly: false,
    descriptions: true,
    valueTypes: false,
  }, storage);
  assert.equal(values.get("filter_unassigned_permissions"), "false");
  assert.equal(values.get("show_permission_descriptions"), "true");
  assert.equal(values.get("show_permission_types"), "false");
});

test("category labels follow the TS6 language", () => {
  assert.equal(serverPermissionCategoryLabel("root", "virtualServer", "en"), "Virtual Server");
  assert.equal(serverPermissionCategoryLabel("section", "administration", "zh"), "管理");
  assert.equal(serverPermissionCategoryLabel("root", "custom", "en"), "custom");
});

test("permission rows use the native PermissionItem direct-child contract", async () => {
  const [script, workspaceCss, themeCss] = await Promise.all([
    readFile(new URL("../public/js/client-permissions.js", import.meta.url), "utf8"),
    readFile(new URL("../public/css/server-permissions-workspace.css", import.meta.url), "utf8"),
    readFile(new URL("../public/css/teamspeak.css", import.meta.url), "utf8"),
  ]);

  const renderRow = functionSourceFor(script, "renderRow");
  assert.doesNotMatch(script, /lastElementChild\.title\s*=\s*row\.id/);
  assert.doesNotMatch(script, /item\.tabIndex\s*=\s*0/);
  assert.doesNotMatch(script, /event\.key === "ContextMenu"/);
  assert.match(
    renderRow,
    /const item = node\(\s*"div",\s*"ts-permission-entry tsv-item tsv-no-padding"\s*\+\s*\(assigned \? " ts-permission-granted" : ""\),?\s*\)/s,
  );
  assertExactClass(
    renderRow,
    "actions",
    "ts-permission-actions tsv-reveal-on-hover",
    "permission actions",
  );
  assertSourceOrder(
    renderRow,
    [
      'item.append(node("div", "tsv-item-highlight"))',
      "item.append(properties)",
      "item.append(info)",
      "item.append(flags)",
      "item.append(valueEditor(row, assigned))",
      "item.append(actions)",
    ],
    "PermissionItem",
  );
  assert.match(
    renderRow,
    /const properties = node\(\s*"div",\s*"ts-permission-properties"\s*,?\s*\);\s*properties\.append\(node\([\s\S]*?"ts-permission-type[^"']*"/s,
  );
  assert.doesNotMatch(renderRow, /properties\.append\([^)]*(?:info|flags|valueEditor)/s);
  assert.match(
    renderRow,
    /assigned\s*\?\s*copy\.removePermission\s*:\s*copy\.addPermission/,
  );
  assert.match(
    renderRow,
    /assigned\s*\?\s*"delete"\s*:\s*valueKind === "icon"\s*\?\s*"server_icons"\s*:\s*"add"/,
  );
  assert.doesNotMatch(renderRow, /\b(?:row|children|content|cell)-wrapper\b/);
  assert.match(
    workspaceCss,
    /\.ts-permission-entry\s*\{[\s\S]*?min-height:\s*26px/s,
  );
  assert.match(
    workspaceCss,
    /:is\(#permissions-workspace, #server-permissions-workspace\) > \.ts-permission-details \.ts-permission-entry\s*\{[^}]*align-items:\s*normal/s,
  );
  assert.match(
    workspaceCss,
    /:is\(#permissions-workspace, #server-permissions-workspace\) > \.ts-permission-details \.ts-permission-type\s*\{[^}]*width:\s*auto;[^}]*min-width:\s*0;[^}]*flex:\s*0 1 auto;/s,
  );
  assert.match(
    workspaceCss,
    /:is\(#permissions-workspace, #server-permissions-workspace\) > \.ts-permission-details \.ts-permission-type,[\s\S]*?font-weight:\s*450;[\s\S]*?line-height:\s*18px;/s,
  );
  assert.match(
    workspaceCss,
    /:is\(#permissions-workspace, #server-permissions-workspace\) > \.ts-permission-details \.server-permissions-info\s*\{[^}]*flex-direction:\s*row;[^}]*justify-content:\s*flex-start;[\s\S]*?overflow:\s*hidden;[\s\S]*?text-overflow:\s*ellipsis;[\s\S]*?white-space:\s*nowrap;/s,
  );
  assert.match(workspaceCss, /\.server-permissions-flag\.negated\s*\{\s*color:\s*var\(--tsv-away-color/s);
  assert.match(workspaceCss, /\.server-permissions-flag\.skipped\s*\{\s*color:\s*var\(--tsv-online-color/s);
  assert.match(themeCss, /:root\[data-theme="dark"\][\s\S]*?--tsv-online-color:\s*#13f78d/);
  assert.match(themeCss, /:root\[data-theme="light"\][\s\S]*?--tsv-online-color:\s*#01c00b/);
});

test("client permissions keep native text, menu, search, and error behavior", async () => {
  const [script, workspaceScript] = await Promise.all([
    readFile(new URL("../public/js/client-permissions.js", import.meta.url), "utf8"),
    readFile(new URL("../public/js/workspace-actions.js", import.meta.url), "utf8"),
  ]);

  const renderRow = functionSourceFor(script, "renderRow");
  assert.match(
    renderRow,
    /info\.textContent = showDescriptions\.checked && description \? description : row\.name;/,
  );
  assert.doesNotMatch(renderRow, /server-permissions-name/);

  const showOptionsMenu = functionSourceFor(script, "showOptionsMenu");
  assert.match(showOptionsMenu, /const rect = optionsButton\.getBoundingClientRect\(\);/);
  assert.match(showOptionsMenu, /\{ x: rect\.right, y: rect\.bottom \}/);
  assert.doesNotMatch(showOptionsMenu, /\bpoint\b/);
  assert.match(
    script,
    /optionsButton\.addEventListener\("contextmenu",[\s\S]*?showOptionsMenu\(\);/,
  );

  assert.match(
    script,
    /search\.addEventListener\("input", \(\) => \{\s*renderRows\(\{ resetExpansion: false \}\);/s,
  );
  assert.match(
    script,
    /search\.value = "";\s*renderRows\(\{ resetExpansion: false \}\);/s,
  );

  const contentLoadFailure = functionSourceFor(script, "contentLoadFailure");
  assert.match(contentLoadFailure, /const detail = errorMessage\(error, copy\.loadFailed\);/);
  assert.match(contentLoadFailure, /contentNotice\(copy\.loadFailed, "error"\);/);

  assert.match(
    workspaceScript,
    /\.server-permissions-navigation-title > svg[\s\S]*?showServerIcon\(targetIconElement, previews\.get, targetIconId\)/s,
  );
  assert.match(workspaceScript, /targetIcon:\s*"contacts"/);
  assert.doesNotMatch(workspaceScript, /targetIcon:\s*scope === "client" \? "contacts" : "channel"/);
});

test("PermissionDetails exposes the native NavigationBar direct children", async () => {
  const [script, workspaceCss] = await Promise.all([
    readFile(new URL("../public/js/client-permissions.js", import.meta.url), "utf8"),
    readFile(new URL("../public/css/server-permissions-workspace.css", import.meta.url), "utf8"),
  ]);

  assertExactClass(
    script,
    "panel",
    "tsv-view ts-permission-details",
    "permission workspace",
  );
  assertExactClass(
    script,
    "stickyBar",
    "ts-sticky-bar ts-bar-background tsv-header-safe-area ts-scrolled-to-top",
    "sticky navigation host",
  );
  assertExactClass(
    script,
    "navigationBar",
    "tsv-navigation-bar tsv-bar tsv-no-padding tsv-readability",
    "native NavigationBar",
  );
  assertExactClass(script, "backButton", "tsv-bar-item tsv-action", "back action");
  assertExactClass(
    script,
    "navigationTitle",
    "tsv-bar-item tsv-no-padding",
    "navigation item slot",
  );
  assertExactClass(
    script,
    "navigationLoading",
    "tsv-bar-item",
    "navigation loading slot",
  );
  assertExactClass(script, "searchItem", "tsv-bar-item tsv-no-padding", "search slot");
  assertExactClass(
    script,
    "optionsButton",
    "tsv-bar-item tsv-action-subtle",
    "filter menu action",
  );

  assert.match(script, /stickyBar\.append\(navigationBar\);/);
  assert.match(
    script,
    /navigationBar\.append\(\s*backButton,\s*navigationTitle,\s*navigationFlexGrow,?\s*\)/s,
  );
  assert.doesNotMatch(script, /\bserver-permissions-tools\b/);
  assert.doesNotMatch(script, /\bserver-permissions-navigation-start\b/);
  const visibility = functionSourceFor(script, "setPermissionNavigationVisible");
  assertSourceOrder(
    visibility,
    [
      "navigationBar.append(searchItem)",
      "navigationBar.append(optionsButton)",
      "searchItem.remove()",
      "optionsButton.remove()",
    ],
    "NavigationBar default slot visibility",
  );
  const loading = functionSourceFor(script, "setLoading");
  assert.match(loading, /if \(value\) navigationFlexGrow\.before\(navigationLoading\);/);
  assert.match(loading, /else navigationLoading\.remove\(\);/);
  assert.match(script, /searchInputWrapper\.append\(\s*searchAddon,\s*search\s*\)/s);
  assert.match(script, /search\.className = "ts-input has-addon-left"/);
  assert.match(
    workspaceCss,
    /:is\(#permissions-workspace, #server-permissions-workspace\) > \.ts-permission-details \.tsv-navigation-bar\s*\{[^}]*flex-wrap:\s*wrap/s,
  );
  assert.doesNotMatch(
    workspaceCss,
    /:is\(#permissions-workspace, #server-permissions-workspace\) > \.ts-permission-details \.server-permissions-content\s*\{[^}]*scrollbar-width:/s,
  );
  assert.match(
    workspaceCss,
    /\[data-permission-control="search"\] \.ts-input\s*\{[^}]*padding:\s*0 5px;[^}]*border:\s*1\.5px solid transparent;[^}]*background:\s*var\(--tsv-shaded-bg/s,
  );
  assert.match(
    workspaceCss,
    /\.ts-permissions-root-group \.ts-child-permissions\.indentation-0 > \.ts-permission-entries > \.ts-permission-entry\s*\{[^}]*padding-left:\s*var\(--tsv-padding-h,\s*20px\)/s,
  );
  assert.match(
    workspaceCss,
    /\.server-permissions-target-name\s*\{[^}]*font-weight:\s*450;[^}]*line-height:\s*normal;/s,
  );
});

test("permission details preserve recursive Inspector mount and indentation", async () => {
  const [script, workspaceCss] = await Promise.all([
    readFile(new URL("../public/js/client-permissions.js", import.meta.url), "utf8"),
    readFile(new URL("../public/css/server-permissions-workspace.css", import.meta.url), "utf8"),
  ]);

  const categoryRoot = functionSourceFor(script, "categoryRoot");
  const childInspector = functionSourceFor(script, "childInspector");
  assert.match(
    categoryRoot,
    /["']ts-permissions-inspector ts-widget ts-card ts-permissions-root-group indentation-0["']/,
  );
  assert.match(
    childInspector,
    /["']ts-permissions-inspector ts-child-permissions indentation-["']\s*\+\s*indentation/,
  );
  assert.doesNotMatch(script, /server-permissions-category level-root/);
  assert.doesNotMatch(script, /server-permissions-category level-section/);
  assert.match(script, /\bts-child-permissions\b/);
  assertClassTokens(
    classLiteralFor(script, "panel"),
    ["tsv-view", "ts-permission-details"],
    "PermissionDetails root",
  );
  assert.match(categoryRoot, /node\(\s*"div",\s*"ts-widget-wrapper",?\s*\)/s);
  assert.match(categoryRoot, /node\(\s*"div",\s*"ts-widget-section-header",?\s*\)/s);
  assert.match(childInspector, /node\(\s*"div",\s*"ts-permissions-group-header"\s*,?\s*\)/s);
  assert.match(categoryRoot, /node\(\s*"div",\s*"ts-permission-entries",?\s*\)/s);
  assert.match(childInspector, /node\(\s*"div",\s*"ts-permission-entries",?\s*\)/s);
  assert.match(
    categoryRoot,
    /if \(open\) \{\s*if \(!card\.isConnected\) wrapper\.append\(card\);\s*\} else \{\s*card\.remove\(\);\s*\}/s,
  );
  assert.match(
    childInspector,
    /if \(open\) \{\s*if \(!entries\.isConnected\) inspector\.append\(entries\);\s*\} else \{\s*entries\.remove\(\);\s*\}/s,
  );
  assert.match(
    script,
    /rootCategory\.entries\.append\(sectionCategory\);[\s\S]*?contentInner\.append\(rootCategory\);/s,
  );
  assert.match(
    script,
    /section\.key,\s*rootCategory\.indentation,\s*resetExpansion,/s,
  );
  assert.match(childInspector, /inspector\.indentation = indentation;/);
  assert.doesNotMatch(categoryRoot, /card\.append\(\s*header/);
  assert.doesNotMatch(childInspector, /entries\.append\(\s*header/);
});

test("permission category TSExpander keeps one statistics div inside span.label", async () => {
  const script = await readFile(
    new URL("../public/js/client-permissions.js", import.meta.url),
    "utf8",
  );
  const expander = functionSourceFor(script, "expander");
  const categoryRoot = functionSourceFor(script, "categoryRoot");

  assertSourceOrder(
    expander,
    [
      'if (withLabel) control.append(node("span", "label"));',
      'control.append(icon("item_expand", "ts-expander-chevron"))',
    ],
    "TSExpander",
  );
  assert.equal(
    (categoryRoot.match(/node\(\s*"div",\s*"server-permissions-category-stats"/g) ?? []).length,
    1,
    "category header must create exactly one statistics div",
  );
  assert.match(
    categoryRoot,
    /headerExpander\.querySelector\("\.label"\)\?\.append\(stats\);/,
  );
  assert.doesNotMatch(categoryRoot, /header\.append\([^)]*stats/);
  assert.match(categoryRoot, /stats\.append\(filtered, hidden\);/);
});

test("permission type labels and values retain their native DOM classes", async () => {
  const [script, workspaceCss, icons] = await Promise.all([
    readFile(new URL("../public/js/client-permissions.js", import.meta.url), "utf8"),
    readFile(new URL("../public/css/server-permissions-workspace.css", import.meta.url), "utf8"),
    readFile(new URL("../public/ts-icons.svg", import.meta.url), "utf8"),
  ]);

  const kinds = new Map([
    ["b_channel_join_ignore_password", "boolean"],
    ["i_channel_join_power", "power"],
    ["i_channel_maxusers", "integer"],
    ["i_icon_id", "icon"],
    ["s_client_note", "none"],
  ]);
  for (const [permissionId, expectedKind] of kinds) {
    assert.equal(
      permissionRowValueKind({ id: permissionId }),
      expectedKind,
      permissionId,
    );
  }

  assert.match(script, /["']ts-permission-type["']|ts-permission-type/);
  assert.match(script, /["']ts-permission-properties["']|ts-permission-properties/);
  assert.match(
    script,
    /["']ts-permission-value tsv-flex-center["']|ts-permission-value[^;\n]*tsv-flex-center/,
  );
  assert.match(script, /["']integer["']/);
  assert.match(
    script,
    /["']ts-permissions-info["'][^;\n]*(?:kind\s*===\s*["']error["']|error)/s,
  );

  assert.match(icons, /<symbol\s+id="container"/);
  assert.match(workspaceCss, /\.ts-permissions-inspector\.indentation-\d+\s*\{/);
  assert.match(workspaceCss, /\.ts-permission-value\.integer\s*\{[^}]*max-width:\s*60px/s);
  assert.match(workspaceCss, /\.ts-permissions-info\.error\s*\{/);
  for (const kind of ["bool", "num", "pow", "icon"]) {
    assert.match(workspaceCss, new RegExp(`\\.ts-permission-type\\.${kind}\\s*\\{`));
  }
});

test("fixed channel permission targets accept object and direct report contracts", () => {
  assert.deepEqual(
    normalizeFixedTarget({ scope: "channel", channelId: 42, name: "  Parity Hall  " }),
    { scope: "channel", channelId: 42, name: "Parity Hall" },
  );
  assert.deepEqual(
    normalizeFixedTarget({ scope: "channelGroup", channelId: "43", name: "Parity Talk" }),
    { scope: "channel", channelId: "43", name: "Parity Talk" },
  );
  assert.throws(
    () => normalizeFixedTarget({ scope: "serverGroup", groupId: 7 }),
    /channel scope/,
  );
  assert.throws(
    () => normalizeFixedTarget({ scope: "channel", channelId: " " }),
    /requires a channelId/,
  );

  const nestedReport = {
    rows: [{ id: "b_channel_join_ignore_password", value: 1 }],
    scope: "channel",
    channelId: 42,
    canList: true,
    editable: true,
  };
  assert.deepEqual(unwrapFixedReport({ report: nestedReport }), {
    report: nestedReport,
    error: null,
  });
  assert.deepEqual(unwrapFixedReport(nestedReport), {
    report: nestedReport,
    error: null,
  });
  assert.deepEqual(unwrapFixedReport({ error: "TS3 rejected permission read" }), {
    report: null,
    error: "TS3 rejected permission read",
  });
});

test("permission workspaces require list access and ignore row editability", () => {
  assert.equal(permissionRowIsEditable(
    { canList: true, editable: false },
    { editable: false },
  ), true);
  assert.equal(permissionRowIsEditable(
    { canList: false, editable: true },
    { editable: true },
  ), false);
  assert.equal(permissionRowIsEditable(
    { canList: true },
    {},
  ), true);
  assert.equal(permissionRowIsEditable(
    { canList: true },
    null,
  ), false);
  assert.equal(permissionRowIsEditable(null, { value: 1 }), false);
});

test("permission workspace follows native list-access and mutation-error contracts", async () => {
  const [script, workspaceCss] = await Promise.all([
    readFile(new URL("../public/js/permission-groups-workspace.js", import.meta.url), "utf8"),
    readFile(new URL("../public/css/workspace-actions.css", import.meta.url), "utf8"),
  ]);
  const rowIsEditable = functionSourceFor(script, "rowIsEditable");
  const rowMenu = functionSourceFor(script, "rowMenu");
  const performRowAction = functionSourceFor(script, "performRowAction");
  const addAndEditPermission = functionSourceFor(script, "addAndEditPermission");
  const startDraft = functionSourceFor(script, "startDraft");
  const savePermission = functionSourceFor(script, "savePermission");
  const valueEditor = functionSourceFor(script, "valueEditor");
  const renderPermissionRow = functionSourceFor(script, "renderPermissionRow");
  const renderNavigation = functionSourceFor(script, "renderNavigation");
  const renderDetails = functionSourceFor(script, "renderDetails");
  const reportMutationError = functionSourceFor(script, "reportMutationError");

  assert.match(
    rowIsEditable,
    /return permissionRowIsEditable\(report, row\);/,
  );
  assert.match(rowMenu, /draftId === row\.id && row\.value == null/);
  assert.match(rowMenu, /\.\.\.row, value: 1, negated: false, skip: false/);
  assert.match(rowMenu, /performRowAction\(row, action\.kind, anchor, point\)/);
  assert.match(
    performRowAction,
    /if \(kind === "copy"\)[\s\S]*?catch \{\}[\s\S]*?if \(!rowIsEditable\(row\)\) return;/,
  );
  assert.match(addAndEditPermission, /if \(!rowIsEditable\(row\)\) return;/);
  assert.match(startDraft, /if \(!rowIsEditable\(row\)\) return;/);
  assert.match(savePermission, /if \(!report \|\| !rowIsEditable\(row\)\) return false;/);
  assert.doesNotMatch(savePermission, /setBusy\(true\)/);
  assert.match(savePermission, /applyLocalPermissionEdit\(row, edit\)/);
  assert.match(savePermission, /refreshPermissionRow\(row\)/);
  assert.doesNotMatch(savePermission, /loadDetails\(/);
  assert.doesNotMatch(savePermission, /loadFixedDetails\(/);
  assert.doesNotMatch(valueEditor, /\.disabled = !editable/);
  assert.doesNotMatch(valueEditor, /\.readOnly = !editable/);
  assert.doesNotMatch(renderPermissionRow, /dataset\.editable/);
  assert.doesNotMatch(renderPermissionRow, /aria-readonly/);
  assert.match(
    renderPermissionRow,
    /const actions = node\(\s*"div",\s*"ts-permission-actions tsv-reveal-on-hover",?\s*\);/s,
  );
  assert.doesNotMatch(renderPermissionRow, /action\.disabled = !editable;/);
  assert.doesNotMatch(renderPermissionRow, /if \(!editable\) return;/);
  assert.match(
    renderPermissionRow,
    /presentedAssigned\s*\?\s*copy\.removePermission\s*:\s*copy\.addPermission/,
  );
  assert.match(renderPermissionRow, /presentedAssigned \? " ts-permission-granted"/);
  assert.match(renderPermissionRow, /item\.dataset\.assigned = String\(presentedAssigned\)/);
  assert.match(
    renderNavigation,
    /view === "details" && report\?\.canList === false/,
  );
  assert.match(renderNavigation, /search\.hidden = permissionsUnavailable/);
  assert.match(renderNavigation, /options\.hidden = view !== "details" \|\| permissionsUnavailable/);
  assert.match(renderDetails, /if \(report\.canList === false\)/);
  assert.match(renderDetails, /ts-permissions-info server-permissions-notice error/);
  assert.match(reportMutationError, /api\.notifyError\(text, "permission-groups"\)/);
  assert.match(
    savePermission,
    /catch \(error\) \{[\s\S]*?draftId = null;[\s\S]*?reportMutationError\(error, copy\.updateFailed\);[\s\S]*?refreshPermissionRow\(row\);/,
  );
  assert.match(
    script,
    /search\.addEventListener\("keydown", event => \{[\s\S]*?event\.key !== "Escape" \|\| !search\.value[\s\S]*?search\.value = "";/,
  );
  assert.doesNotMatch(
    workspaceCss,
    /\.permission-groups-workspace \.ts-permission-entry\[data-editable="false"\]/,
  );
});

test("permission groups reuse the native PermissionDetails structure", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  const categoryRoot = functionSourceFor(script, "categoryRoot");
  const childInspector = functionSourceFor(script, "childInspector");
  const renderPermissionRow = functionSourceFor(script, "renderPermissionRow");
  const renderPermissionTree = functionSourceFor(script, "renderPermissionTree");

  assert.match(
    script,
    /["']tsv-view tsv-server-perms server-permissions-workspace permission-groups-workspace ts-permission-details["']/,
  );
  assert.match(categoryRoot, /node\(\s*"div",\s*"ts-widget-wrapper",?\s*\)/s);
  assert.match(categoryRoot, /node\(\s*"div",\s*"ts-widget-section-header",?\s*\)/s);
  assert.match(
    categoryRoot,
    /["']ts-permissions-inspector ts-widget ts-card ts-permissions-root-group indentation-0["']/,
  );
  assert.match(
    childInspector,
    /["']ts-permissions-inspector ts-child-permissions indentation-["']\s*\+\s*indentation/,
  );
  assert.match(
    renderPermissionRow,
    /["']ts-permission-entry tsv-item tsv-no-padding["']/,
  );
  assert.match(renderPermissionRow, /["']div",\s*"tsv-item-highlight["']/);
  assert.match(renderPermissionRow, /["']div",\s*"ts-permission-properties["']/);
  assert.match(renderPermissionRow, /["']div",\s*"ts-permission-actions tsv-reveal-on-hover["']/);
  assert.doesNotMatch(renderPermissionRow, /item\.tabIndex\s*=\s*0/);
  assert.doesNotMatch(renderPermissionRow, /event\.key === "ContextMenu"/);
  assert.doesNotMatch(script, /server-permissions-category level-root/);
  assert.doesNotMatch(script, /server-permissions-category level-section/);
  assert.match(renderPermissionTree, /const rootCategory = categoryRoot\(/);
  assert.match(renderPermissionTree, /content\.append\(rootCategory\);/);
});

test("permission group catalog refreshes replace the overview once and restore its scroll position", async () => {
  const [script, stylesheet] = await Promise.all([
    readFile(
      new URL("../public/js/permission-groups-workspace.js", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../public/css/server-permissions-workspace.css", import.meta.url),
      "utf8",
    ),
  ]);
  const refresh = functionSourceFor(script, "refreshGroupCatalogs");

  assert.match(
    refresh,
    /const scrollTop = overviewBody\?\.scrollTop \?\? content\.scrollTop;/,
  );
  assert.match(
    refresh,
    /if \(view === "overview"\) \{\s*replaceContent\(\);\s*renderOverview\(\);\s*const refreshedBody = content\.querySelector\("\.permission-groups-native-body"\);\s*if \(refreshedBody\) refreshedBody\.scrollTop = scrollTop;/s,
  );
  assert.match(
    stylesheet,
    /\.permission-groups-workspace\[data-view="overview"\]\s+\.permission-groups-widgets > \.ts-widget-wrapper\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*1;/s,
  );
});

test("catalog refreshes cannot overwrite the current group's exact member capability", () => {
  const exact = createGroupMemberCapabilityState(
    PERMISSION_GROUP_KIND.server,
    "12",
    { removeMembers: true },
  );

  for (const catalogValue of [false, true]) {
    const catalog = normalizeGroupDirectoryCapabilities({
      listMembers: true,
      removeMembers: catalogValue,
    });
    assert.equal(Object.hasOwn(catalog, "removeMembers"), false);
    assert.equal(catalog.listMembers, true);
    assert.equal(
      groupMemberCapabilityEnabled(
        exact,
        PERMISSION_GROUP_KIND.server,
        "12",
        "removeMembers",
      ),
      true,
      `catalog removeMembers=${catalogValue} must not replace the exact result`,
    );
  }

  assert.equal(
    groupMemberCapabilityEnabled(
      createGroupMemberCapabilityState(
        PERMISSION_GROUP_KIND.server,
        "12",
        { removeMembers: false },
      ),
      PERMISSION_GROUP_KIND.server,
      "12",
      "removeMembers",
    ),
    false,
  );
  assert.equal(
    groupMemberCapabilityEnabled(
      exact,
      PERMISSION_GROUP_KIND.server,
      "13",
      "removeMembers",
    ),
    false,
  );
});

test("member menus use exact capabilities without focus-triggered member reloads", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  const applyCatalogs = functionSourceFor(script, "applyGroupCatalogs");
  const memberMenu = functionSourceFor(script, "showMemberMenu");

  assert.match(
    applyCatalogs,
    /server: normalizeGroupDirectoryCapabilities\(server\.capabilities\)/,
  );
  assert.match(
    applyCatalogs,
    /channel: normalizeGroupDirectoryCapabilities\(channel\.capabilities\)/,
  );
  assert.doesNotMatch(script, /refreshMemberPageCapabilities/);
  assert.doesNotMatch(script, /window\.addEventListener\("focus"/);
  assert.match(
    script,
    /flushPendingCatalogRefresh = \(\) => \{[\s\S]*?pendingCatalogRefresh = false;[\s\S]*?void refreshGroupCatalogs\(\);/,
  );
  const flushRefresh = script.match(
    /const flushPendingCatalogRefresh = \(\) => \{[\s\S]*?\n  \};/,
  )?.[0];
  assert.ok(flushRefresh, "Expected the deferred catalog refresh");
  assert.doesNotMatch(flushRefresh, /loadMembers\(/);
  assert.match(
    memberMenu,
    /currentGroupMemberCapabilities\(\)\.removeMembers/,
  );
  assert.doesNotMatch(
    memberMenu,
    /currentCapabilities\(\)\.removeMembers/,
  );
});

test("group directory watching follows workspace lifetime and excludes fixed channel permissions", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );

  assert.match(
    script,
    /const beginGroupWatch = \(\) => \{[\s\S]*?fixedTarget \|\|[\s\S]*?watchesPermissionGroups \|\|[\s\S]*?api\.watchPermissionGroups\(true\) !== false;/,
  );
  assert.match(
    script,
    /void loadOverview\(\)\.finally\(beginGroupWatch\);/,
  );
  assert.match(
    script,
    /destroy\(\) \{[\s\S]*?if \(watchesPermissionGroups\) api\.watchPermissionGroups\(false\);/,
  );
  assert.match(
    script,
    /api\.onGroupsChanged\(event => \{[\s\S]*?pendingCatalogRefresh = true;[\s\S]*?void refreshGroupCatalogs\(\);/,
  );
  assert.match(script, /event\?\.source === "listPermissions"/);
  assert.match(
    script,
    /if \(!busy && document\.visibilityState === "visible" && applyCatalogSnapshot\(event\?\.catalogs\)\)/,
  );
  assert.match(
    script,
    /catalogRefresh = null;\s*if \(pendingCatalogRefresh\) \{\s*pendingCatalogRefresh = false;\s*void refreshGroupCatalogs\(\);/,
  );
});

test("catalogue snapshots preserve known groups when directory access is denied", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  const applySnapshot = functionSourceFor(script, "applyCatalogSnapshot");

  assert.match(applySnapshot, /snapshot\.groupListPermissions\?\.serverGroup/);
  assert.match(applySnapshot, /snapshot\.groupListPermissions\?\.channelGroup/);
  assert.match(
    applySnapshot,
    /typeof canListServer === "boolean" \? \{ list: canListServer \} : \{\}/,
  );
  assert.match(
    applySnapshot,
    /typeof canListChannel === "boolean" \? \{ list: canListChannel \} : \{\}/,
  );
  assert.match(
    applySnapshot,
    /groups = reconcileGroupCatalogs\(groups, \{[\s\S]*?capabilities: capabilities\.server[\s\S]*?capabilities: capabilities\.channel/,
  );
});

test("list-permission changes reload only the affected open group details", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  const setBusy = functionSourceFor(script, "setBusy");

  assert.match(script, /event\?\.source === "listPermissions"/);
  assert.match(script, /detailListPermission !== listPermission/);
  assert.match(script, /detailListPermission = listPermission/);
  assert.match(
    script,
    /view === "details" && detailListPermission !== listPermission[\s\S]*?void loadDetails\(true\)/,
  );
  assert.match(
    setBusy,
    /pendingDetailsPermissionReload[\s\S]*?void loadDetails\(true\)/,
  );
});

test("denied group details use the native permission message", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  const denied = functionSourceFor(script, "permissionDeniedError");
  const details = functionSourceFor(script, "loadDetails");
  const fixed = functionSourceFor(script, "loadFixedDetails");

  assert.ok(denied.includes("/\\bid=2568\\b/"));
  assert.ok(denied.includes("/insufficient (?:client )?permissions/i"));
  assert.match(
    details,
    /permissionDeniedError\(error\) \? copy\.denied : message\(error, copy\.denied\)/,
  );
  assert.match(
    fixed,
    /permissionDeniedError\(error\) \? copy\.denied : message\(error, copy\.denied\)/,
  );
  assert.match(details, /permissionDeniedError\(error\)\) detailListPermission = false/);
  assert.match(fixed, /permissionDeniedError\(error\)\) detailListPermission = false/);
});

test("group management entry follows list capability instead of array population", async () => {
  const script = await readFile(
    new URL("../public/js/workspace-actions.js", import.meta.url),
    "utf8",
  );

  assert.match(
    script,
    /results\.some\(result => result\?\.capabilities\?\.list === true\)/,
  );
  assert.doesNotMatch(
    script,
    /results\.some\(result => Array\.isArray\(result\?\.groups\) && result\.groups\.length > 0\)/,
  );
});

test("server permission rows use the shared native context menu model", async () => {
  const script = await readFile(
    new URL("../public/js/server-permissions-workspace.js", import.meta.url),
    "utf8",
  );
  const rowMenu = functionSourceFor(script, "rowMenu");
  const performRowAction = functionSourceFor(script, "performRowAction");

  assert.match(rowMenu, /const actions = permissionRowMenu\(row, \{ scope, copy, editable \}\)/);
  assert.match(rowMenu, /action: \(\) => void performRowAction\(row, action\.kind, anchor\)/);
  assert.match(rowMenu, /const editable = report\.editable === true && row\.editable !== false && !busy;/);
  assert.match(performRowAction, /if \(kind === "copy"\)/);
  assert.match(performRowAction, /permissionRowMenuEdit\(row, kind\)/);
  assert.match(performRowAction, /if \(edit\) void saveEdit\(row, edit\);/);
  assert.match(performRowAction, /else if \(row\.valueKind === "icon"\) \{\s*selectPermissionIcon\(row, anchor\);/s);
  assert.match(script, /function selectPermissionIcon\(row, anchor = null\)/);
  assert.match(script, /void api\.chooseIcon\(/);
  assert.match(
    performRowAction,
    /if \(row\.valueKind === "boolean"\)[\s\S]*?saveEdit\(row, \{ id: row\.id, value: 1, negated: false, skip: false \}\)/,
  );
  assert.match(script, /removeNegateFlag: "移除否定标志"/);
  assert.match(script, /addSkipFlag: "Add Skip Flag"/);
  assert.match(script, /function copyFor\(language\) \{\s*return COPY\[permissionCopyLanguage\(language\)\] \?\? COPY\.en;\s*\}/s);
});

test("permission workspace copy resolves normalized language tags", async () => {
  const script = await readFile(
    new URL("../public/js/permission-groups-workspace.js", import.meta.url),
    "utf8",
  );
  assert.match(script, /const copyLanguage = permissionCopyLanguage\(language\);/);
  assert.match(script, /const copy = COPY\[copyLanguage\] \?\? COPY\.en;/);
  assert.match(script, /const groupCopy = copyLanguage === "zh" \? SERVER_COPY : GROUP_COPY;/);
});
