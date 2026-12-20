import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  buildMemberMultiSelectionPlan,
  channelAllowsPermissionHint,
  createNativeMenuRow,
  freezeMemberTargets,
  freezeMenuAttachment,
  MEMBER_PERMISSION_HINT,
  memberAllowsPermissionHint,
} from "../public/js/workspace-actions.js";
import { memberAvatarUrl } from "../public/js/ts-details.js";

const source = await readFile(new URL("../public/js/workspace-actions.js", import.meta.url), "utf8");
const mainSource = await readFile(new URL("../public/js/main.js", import.meta.url), "utf8");
const actionsCss = await readFile(
  new URL("../public/css/workspace-actions.css", import.meta.url),
  "utf8",
);
const memberMenuIcons = {
  localRecording: "mode_recording",
};

function sourceBlock(start, end, input = source) {
  const from = input.indexOf(start);
  const to = input.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  assert.notEqual(to, -1, `missing source marker: ${end}`);
  return input.slice(from, to).trim().replace(/,$/, "");
}

const memberBlock = sourceBlock(
  "  async function memberContextMenu(event, client, { eventContext = false } = {}) {",
  "\n  return {",
);
const applyManagementBlock = sourceBlock(
  "  function applyManagementResult(menuState, target, item, result) {",
  "  function extendManagementMenu(target, item) {",
);
const extendManagementBlock = sourceBlock(
  "  function extendManagementMenu(target, item) {",
  "  menu.addEventListener(\"keydown\"",
);
const channelBlock = sourceBlock(
  "  async function channelContextMenu(event, channel, display = {}) {",
  "\n  return {",
);
const groupToggleBlock = sourceBlock(
  "      control.addEventListener(\"click\", async () => {",
  "      choiceControls.push({ option, control });",
);
const singleServerGroupBlock = sourceBlock(
  "  function singleServerGroupMenu(target, client, options, groupId) {",
  "  function snapshotGroupsMenu(target, client, kind, options = []) {",
);
const keydownBlock = sourceBlock(
  "  menu.addEventListener(\"keydown\"",
  "  document.addEventListener(\"pointerdown\"",
);
const volumeMenuBlock = sourceBlock(
  "  function volumeMenu(client) {",
  "  function connectionMenu(client) {",
);
const volumeCssBlock = sourceBlock(
  '.workspace-action-menu[data-view="volume"] {',
  ':root[data-theme="light"] .workspace-menu-accessory',
  actionsCss,
);
const whisperMenuBlock = sourceBlock(
  "  function whisperMenu(target) {",
  "  function groupMenu(target, kind, options, focusId, message) {",
);
const whisperTypeConfirmationBlock = sourceBlock(
  "  function openWhisperTypeConfirmation(target, list, point) {",
  "  function openChannelDeleteConfirmation(target, item, onDeleteClose, point) {",
);
const clientMenuTitleMediaBlock = sourceBlock(
  "function clientMenuTitleMedia(client, fallbackSymbol = \"client_placeholder\") {",
  "\nfunction menuTitleMediaNode",
);
const awayHelpersBlock = sourceBlock(
  "  function currentAwayClient() {",
  "\n  return {",
);
const serverManagementBlock = sourceBlock(
  "  async function serverManagementItems(title) {",
  "  async function serverToolCapabilities() {",
);
const serverMenuBlock = sourceBlock(
  "    serverMenu(event, title, showInfo, hideDetails) {",
  "\n    updateServer(info) {",
);
const clientMenuTitleMedia = new Function(
  "memberAvatarUrl",
  `${clientMenuTitleMediaBlock}\nreturn clientMenuTitleMedia;`,
)(memberAvatarUrl);
const menuIcons = new Function(
  `${sourceBlock("const menuIcons = {", "};")}\n};\nreturn menuIcons;`,
)();

function sectionActionKeys(sections) {
  return sections.flatMap(([, rows]) => rows.map(row =>
    Array.isArray(row) ? row[0] : row?.kind
  ));
}

function createMemberMethod({
  freezeMenuAttachmentImpl = freezeMenuAttachment,
  freezeMemberTargetsImpl = freezeMemberTargets,
  openMemberMultiSelectionMenuImpl = () => false,
  localRecordingStatus = null,
} = {}) {
  const create = new Function(
    "api",
    "openMenu",
    "applyManagementResult",
    "closeMenu",
    "memberMenuRequest",
    "activeMenu",
    "menu",
    "menuVersion",
    "displayMenu",
    "connectionMenu",
    "fieldDialog",
    "copy",
    "volumeMenu",
    "whisperMenu",
    "channelAllowsPermissionHint",
    "memberAllowsPermissionHint",
    "MEMBER_PERMISSION_HINT",
    "freezeMenuAttachment",
    "freezeMemberTargets",
    "openMemberMultiSelectionMenu",
    "clientMenuTitleMedia",
    "menuIcons",
    "localRecordingStatus",
    `${memberBlock}\nreturn memberContextMenu;`,
  );
  return (...args) => create(
    ...args,
    freezeMenuAttachmentImpl,
    freezeMemberTargetsImpl,
    openMemberMultiSelectionMenuImpl,
    (client, fallbackSymbol = "client_placeholder") => {
      const src = memberAvatarUrl(client);
      return src ? { src, fallbackSymbol } : { symbol: fallbackSymbol };
    },
    memberMenuIcons,
    localRecordingStatus,
  );
}

function createApplyManagementMethod() {
  return new Function(
    "api",
    "copy",
    "canManageGroups",
    "groupMenu",
    "openPermissionsWorkspace",
    "managementDialog",
    "moderationActions",
    "openMovePasswordPopup = () => {}",
    "menuPoint = null",
    "notificationCenterActions = new Set([\"requestTalkPower\", \"cancelTalkPower\"])",
    `${applyManagementBlock}\nreturn applyManagementResult;`,
  );
}

function createMemberController(client, api, closeMenu = () => {}) {
  const state = {
    activeMenu: {},
    opens: 0,
    opened: null,
  };
  const applyManagementResult = createApplyManagementMethod()(
    api,
    key => key,
    () => false,
    () => {},
    () => {},
    () => {},
    new Set(["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"]),
    () => {},
    null,
  );
  const member = createMemberMethod()(
    api,
    openMenu,
    applyManagementResult,
    closeMenu,
    0,
    state.activeMenu,
    { hidden: false },
    1,
    () => {
      state.displays = (state.displays || 0) + 1;
    },
    () => {},
    () => {},
    key => key,
    () => {},
    () => {},
    channelAllowsPermissionHint,
    memberAllowsPermissionHint,
    MEMBER_PERMISSION_HINT,
  );
  return { member, state };

  function openMenu(_event, title, _kind, actions, sections, _allowEmpty, status, titleMedia) {
    state.opens++;
    state.opened = { title, actions, sections, status, titleMedia };
    Object.assign(state.activeMenu, state.opened);
  }
}

async function openMemberMenu(
  overrides = {},
  apiOverrides = {},
  managementOverrides = {},
  memberOptions = {},
  menuContext = {},
) {
  let opened;
  let applied;
  let opens = 0;
  const groupCalls = [];
  const permissionCalls = [];
  const activeMenu = {};
  const client = {
    type: 0,
    id: "42",
    uid: "member-uid",
    cid: "7",
    nickname: "Member",
    isSelf: false,
    permissionHints: "255",
    ...overrides,
  };
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: cid => cid === client.cid,
    isMuted: () => false,
    canWhisper: () => true,
    readPermissions: async () => ({
      client,
      permissions: {
        actions: [],
        groups: { server: [], channel: [] },
        clientPermissionScopes: [],
      },
    }),
    ...apiOverrides,
  };
  const applyManagementResult = createApplyManagementMethod()(
    api,
    key => key,
    managementOverrides.canManageGroups ?? (() => false),
    (...args) => groupCalls.push(args),
    (...args) => permissionCalls.push(args),
    () => {},
    new Set(["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"]),
    () => {},
    null,
  );
  const member = createMemberMethod(memberOptions)(
    api,
    openMenu,
    (state, target, item, result) => {
      applied = { target, item };
      return applyManagementResult(state, target, item, result);
    },
    () => {},
    0,
    activeMenu,
    { hidden: false },
    1,
    () => {},
    () => {},
    () => {},
    key => key,
    () => {},
    () => {},
    channelAllowsPermissionHint,
    memberAllowsPermissionHint,
    MEMBER_PERMISSION_HINT,
  );
  await member({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget: {},
    target: {},
    preventDefault() {},
    stopPropagation() {},
  }, client, menuContext);
  if (menuContext.eventContext) {
    await new Promise(resolve => setImmediate(resolve));
    opened = { ...activeMenu };
  }

  return {
    opened,
    applied,
    opens,
    client,
    api,
    activeMenu,
    groupCalls,
    permissionCalls,
  };

  function openMenu(_event, title, _kind, actions, sections, _allowEmpty, status, titleMedia) {
    opens++;
    opened = { title, actions, sections, status, titleMedia };
    Object.assign(activeMenu, opened);
  }
}

function createExtendManagementMethod() {
  return new Function(
    "menu",
    "menuVersion",
    "api",
    "activeMenu",
    "copy",
    "canManageGroups",
    "groupMenu",
    "openPermissionsWorkspace",
    "managementDialog",
    "moderationActions",
    "displayMenu",
    "fieldDialog = () => {}",
    "openMovePasswordPopup = () => {}",
    "menuPoint = null",
    "notificationCenterActions = new Set([\"requestTalkPower\", \"cancelTalkPower\"])",
    `${applyManagementBlock}\n${extendManagementBlock}\nreturn extendManagementMenu;`,
  );
}

function createAwayMethod(api) {
  const documentRef = {
    createElement() {
      return {};
    },
  };
  return new Function(
    "api",
    "copy",
    "document",
    "openDialog",
    `${awayHelpersBlock}\nreturn { toggleAway };`,
  )(api, key => key, documentRef, () => {});
}

function createServerMenuMethod({ self, api = {}, fieldDialog = () => {} }) {
  const calls = [];
  const activeMenu = {};
  const serverMenu = new Function(
    "api",
    "copy",
    "fieldDialog",
    "openMenu",
    "activeMenu",
    "toggleAway",
    "showAwayFailure",
    "canOpenServerSnapshot",
    "serverToolCapabilities",
    "displayMenu",
    "openPrivilegeKeyDialog",
    "openServerPermissions",
    "openServerBans",
    "openPrivilegeKeys",
    "openTemporaryPasswords",
    "openServerIcons",
    "openServerClientList",
    "openServerSnapshot",
    `${awayHelpersBlock}\n${serverManagementBlock}\nreturn {${serverMenuBlock}\n};`,
  )(
    {
      currentSelfClient: () => self,
      canOpenServerPermissions: () => false,
      canOpenServerIcons: () => false,
      canOpenServerBans: () => false,
      canOpenServerClientList: () => false,
      canOpenTemporaryPasswords: () => false,
      canOpenPrivilegeKeys: () => false,
      ...api,
    },
    key => key,
    fieldDialog,
    (_event, title, kind, actions) => {
      calls.push({ title, kind, actions });
      Object.assign(activeMenu, { title, kind, actions });
    },
    activeMenu,
    async () => ({ type: "setAwayResult", requestId: 1 }),
    () => {},
    () => false,
    async () => ({}),
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
  );
  return { serverMenu: serverMenu.serverMenu, calls, activeMenu };
}

test("member menu keeps native primaries and omits web Action navigation", async () => {
  const { opened, client, applied } = await openMemberMenu();

  assert.deepEqual(opened.actions.map(([key]) => key), ["poke", "changeVolume", "connectionInfo"]);
  assert.deepEqual(opened.sections.map(([name]) => name), ["whispering"]);
  assert.equal(
    opened.sections.some(([name]) => name === "actions"),
    false,
  );
  assert.equal(
    sectionActionKeys(opened.sections).some(key =>
      key === "joinMember" || key === "findMember"
    ),
    false,
  );
  assert.deepEqual(applied, {
    target: { kind: "member", id: client.id, uid: client.uid },
    item: client,
  });
});

test("online event member appends native Action navigation without talk power rows", async () => {
  let joinedChannel;
  let foundClient;
  const selection = [
    { type: 0, id: "1", uid: "uid-1", cid: "7", nickname: "One", isSelf: false },
  ];
  const result = await openMemberMenu(
    { cid: "9", avatarUrl: "https://example.com/avatar.png" },
    {
      selectedMembers: () => selection,
      isCurrentChannel: cid => cid === "7",
      channelPermissionHints: () => "-1",
      join: cid => {
        joinedChannel = cid;
      },
      findMember: client => {
        foundClient = client;
      },
      readPermissions: async () => ({
        permissions: {
          actions: ["requestTalkPower"],
          groups: { server: [], channel: [] },
          clientPermissionScopes: [],
          member: { canJoinChannel: true },
        },
      }),
    },
    {},
    {},
    { eventContext: true },
  );

  assert.deepEqual(result.opened.sections.map(([name]) => name), [
    "whispering",
    "actions",
  ]);
  const actions = result.opened.sections.at(-1)[1];
  assert.deepEqual(actions.map(([key]) => key), ["joinMember", "findMember"]);

  actions[0][1]();
  actions[1][1]();
  assert.equal(joinedChannel, "9");
  assert.equal(foundClient, result.client);
  assert.deepEqual(result.opened.titleMedia, {
    src: "https://example.com/avatar.png",
    fallbackSymbol: "client_placeholder",
  });
});

test("event member menu opens before the permission read completes", async () => {
  let resolvePermissions;
  const client = {
    type: 0,
    id: "42",
    uid: "member-uid",
    cid: "9",
    nickname: "Member",
    isSelf: false,
    permissionHints: "255",
  };
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: () => false,
    channelPermissionHints: () => "-1",
    readPermissions: () => new Promise(resolve => {
      resolvePermissions = resolve;
    }),
    join: () => {},
    findMember: () => {},
  };
  const controller = createMemberController(client, api);

  const pending = controller.member({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget: {},
    target: {},
    preventDefault() {},
    stopPropagation() {},
  }, client, { eventContext: true });

  assert.equal(controller.state.opens, 1);
  assert.deepEqual(controller.state.opened.sections.map(([name]) => name), [
    "whispering",
    "actions",
  ]);
  assert.deepEqual(
    sectionActionKeys(controller.state.opened.sections),
    ["addToWhisperlist", "joinMember", "findMember"],
  );

  resolvePermissions({
    client,
    permissions: {
      actions: ["kickFromChannel"],
      groups: { server: [], channel: [] },
      clientPermissionScopes: [],
    },
  });
  await pending;
  await Promise.resolve();

  assert.equal(controller.state.opens, 1);
  assert.deepEqual(controller.state.activeMenu.sections.map(([name]) => name), [
    "whispering",
    "moderation",
    "actions",
  ]);
  assert.deepEqual(
    sectionActionKeys(controller.state.activeMenu.sections),
    ["addToWhisperlist", "kickFromChannel", "joinMember", "findMember"],
  );
  assert.equal(controller.state.displays, 1);
});

test("event member menu rebinds a stale CLID to the unique current UID", async () => {
  let resolvePermissions;
  let joinedChannel;
  let foundClient;
  const liveClient = {
    type: 0,
    id: "77",
    uid: "member-uid",
    cid: "9",
    nickname: "Reconnected member",
    isSelf: false,
    permissionHints: "255",
  };
  const permissionTargets = [];
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: () => false,
    channelPermissionHints: () => "-1",
    eventMemberByIdentity: (_id, uid) =>
      uid === liveClient.uid ? liveClient : undefined,
    readPermissions: target => {
      permissionTargets.push(target);
      return new Promise(resolve => {
        resolvePermissions = resolve;
      });
    },
    join: cid => {
      joinedChannel = cid;
    },
    findMember: client => {
      foundClient = client;
    },
  };
  const staleClient = {
    ...liveClient,
    id: "42",
    nickname: "Historical nickname",
  };
  const controller = createMemberController(staleClient, api);
  const pending = controller.member({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget: {},
    target: {},
    preventDefault() {},
    stopPropagation() {},
  }, staleClient, { eventContext: true });

  assert.equal(controller.state.opens, 1);
  assert.equal(controller.state.opened.title, "Reconnected member");
  assert.deepEqual(permissionTargets, [{
    kind: "member",
    id: "77",
    uid: "member-uid",
  }]);

  resolvePermissions({
    client: liveClient,
    permissions: {
      actions: [],
      groups: { server: [], channel: [] },
      clientPermissionScopes: [],
    },
  });
  await pending;

  assert.equal(controller.state.activeMenu.title, "Reconnected member");
  assert.deepEqual(
    sectionActionKeys(controller.state.activeMenu.sections),
    ["addToWhisperlist", "joinMember", "findMember"],
  );
  const actions = controller.state.activeMenu.sections.find(([name]) => name === "actions")[1];
  actions[0][1]();
  actions[1][1]();
  assert.equal(joinedChannel, "9");
  assert.equal(foundClient, liveClient);
});

test("event member permission request starts after openMenu updates its version", () => {
  const eventBranch = sourceBlock(
    "    if (eventContext) {\n      if (!resolveCurrentClient()) return false;",
    "\n    closeMenu();\n    request = ++memberMenuRequest;",
    memberBlock,
  );
  const openIndex = eventBranch.indexOf("openMenu(");
  const requestIndex = eventBranch.indexOf("request = ++memberMenuRequest");
  const readIndex = eventBranch.indexOf("readResult()");
  assert.ok(openIndex >= 0);
  assert.ok(requestIndex > openIndex);
  assert.ok(readIndex > requestIndex);
});

test("event permission retry resolves the current UID before reading permissions", () => {
  const reloadBlock = sourceBlock(
    "    const reload = () => {",
    "\n    if (eventContext) {",
    memberBlock,
  );
  assert.ok(
    reloadBlock.indexOf("if (!resolveCurrentClient())") <
      reloadBlock.indexOf("readResult()"),
  );
});

test("event Action section fails closed when Join is denied", async () => {
  let foundClient;
  const result = await openMemberMenu(
    { cid: "9" },
    {
      readPermissions: async () => ({
        permissions: {
          actions: [],
          groups: { server: [], channel: [] },
          member: { canJoinChannel: false },
        },
      }),
      join: () => {
        throw new Error("denied Join must remain hidden");
      },
      findMember: client => {
        foundClient = client;
      },
    },
    {},
    {},
    { eventContext: true },
  );

  const actions = result.opened.sections.find(([name]) => name === "actions")[1];
  assert.deepEqual(actions.map(([key]) => key), ["findMember"]);
  actions[0][1]();
  assert.equal(foundClient, result.client);
});

test("event Action section fails closed when Join capability is missing", async () => {
  const result = await openMemberMenu(
    { cid: "9" },
    {
      readPermissions: async () => ({
        permissions: {
          actions: [],
          groups: { server: [], channel: [] },
          member: { canJoinChannel: true },
        },
      }),
      join: () => {
        throw new Error("missing Join capability must remain hidden");
      },
      findMember: () => {},
    },
    {},
    {},
    { eventContext: true },
  );

  const actions = result.opened.sections.find(([name]) => name === "actions")[1];
  assert.deepEqual(actions.map(([key]) => key), ["findMember"]);
});

test("event Action section keeps channel Join when member permissions fail", async () => {
  let joinedClient;
  const result = await openMemberMenu(
    { cid: "9" },
    {
      readPermissions: async () => {
        throw new Error("permission read failed");
      },
      channelPermissionHints: () => "-1",
      isCurrentChannel: () => false,
      join: cid => {
        joinedClient = cid;
      },
      findMember: () => {},
    },
    {},
    {},
    { eventContext: true },
  );

  const actions = result.opened.sections.find(([name]) => name === "actions")[1];
  assert.deepEqual(actions.map(([key]) => key), ["joinMember", "findMember"]);
  assert.equal(result.opened.status.message, "permission read failed");
  actions[0][1]();
  assert.equal(joinedClient, "9");
});

test("event Action section hides channel Join when its permission hint is explicitly cleared", async () => {
  const result = await openMemberMenu(
    { cid: "9" },
    {
      readPermissions: async () => {
        throw new Error("permission read failed");
      },
      channelPermissionHints: () => "0",
      isCurrentChannel: () => false,
      join: () => {
        throw new Error("cleared channel Join must remain hidden");
      },
      findMember: () => {},
    },
    {},
    {},
    { eventContext: true },
  );

  const actions = result.opened.sections.find(([name]) => name === "actions")[1];
  assert.deepEqual(actions.map(([key]) => key), ["findMember"]);
});

test("member multi-selection menu handles unexpected render rejection", () => {
  const multiSelectionBlock = sourceBlock(
    "  function openMemberMultiSelectionMenu(event, client, selection) {",
    "\n  async function memberContextMenu(",
    source,
  );
  assert.match(
    multiSelectionBlock,
    /\.catch\(error => \{\s+console\.error\("Failed to render the member multi-selection menu", error\);\s+if \(request === multiSelectionRequest\) closeMenu\(\);\s+\}\);/,
  );
});

test("self event member keeps Join outside its current channel", async () => {
  let joinedClient;
  let foundClient;
  const result = await openMemberMenu(
    { cid: "9", isSelf: true },
    {
      readPermissions: async () => ({
        permissions: {
          actions: [],
          groups: { server: [], channel: [] },
          member: { canJoinChannel: true },
        },
      }),
      isCurrentChannel: () => false,
      channelPermissionHints: () => "-1",
      join: client => {
        joinedClient = client;
      },
      findMember: client => {
        foundClient = client;
      },
    },
    {},
    {},
    { eventContext: true },
  );

  const actions = result.opened.sections.find(([name]) => name === "actions")[1];
  assert.deepEqual(actions.map(([key]) => key), ["joinMember", "findMember"]);
  actions[0][1]();
  assert.equal(joinedClient, "9");
  actions[1][1]();
  assert.equal(foundClient, result.client);
});

test("event Action section omits Join in the current channel but keeps Find", async () => {
  let foundClient;
  const result = await openMemberMenu(
    { cid: "7" },
    {
      readPermissions: async () => ({
        permissions: {
          actions: [],
          groups: { server: [], channel: [] },
          member: { canJoinChannel: true },
        },
      }),
      isCurrentChannel: cid => cid === "7",
      join: () => {
        throw new Error("current-channel Join must remain hidden");
      },
      findMember: client => {
        foundClient = client;
      },
    },
    {},
    {},
    { eventContext: true },
  );

  const actions = result.opened.sections.find(([name]) => name === "actions")[1];
  assert.deepEqual(actions.map(([key]) => key), ["findMember"]);
  actions[0][1]();
  assert.equal(foundClient, result.client);
});

test("event-log members use the event context while channel-tree members do not", () => {
  const eventBody = sourceBlock(
    "  openEventMemberMenu(event, _record, target) {",
    "\n  openEventChannelMenu(event, record, target) {",
    mainSource,
  );
  assert.match(eventBody, /workspaceActions\.eventMember\(event, client\) === true/);
  assert.match(
    mainSource,
    /bindWorkspaceMenu\(member, event => workspaceActions\.member\(event, livePerson\(\)\)\)/,
  );
  assert.match(
    source,
    /const liveClient = typeof api\.eventMemberByIdentity === "function"\s+\? api\.eventMemberByIdentity\(client\.id, client\.uid\)/,
  );
  assert.match(
    source,
    /void memberContextMenu\(event, liveClient, \{ eventContext: true \}\)\.catch\(error => \{/,
  );
});

test("multi-selection menu opens when the right-clicked member is outside the selection", async () => {
  const selection = [
    {
      type: 0,
      id: "1",
      uid: "uid-1",
      cid: "7",
      nickname: "Member 1",
      isSelf: false,
      permissionHints: "255",
    },
    {
      type: 0,
      id: "2",
      uid: "uid-2",
      cid: "7",
      nickname: "Member 2",
      isSelf: false,
      permissionHints: "255",
    },
  ];
  let invocation;
  const result = await openMemberMenu(
    { id: "3", uid: "uid-3", nickname: "Unselected Member" },
    { selectedMembers: () => selection },
    {},
    {
      openMemberMultiSelectionMenuImpl(event, client, selected) {
        invocation = { event, client, selected };
        return true;
      },
    },
  );

  assert.equal(result.opens, 0);
  assert.equal(invocation.client.id, "3");
  assert.deepEqual(invocation.selected.map(member => member.id), ["1", "2"]);
  assert.deepEqual(invocation.event.attachment, { x: 20, y: 30 });
});

test("event-log member right-click reuses the native multi-selection menu", async () => {
  const selection = [
    {
      type: 0,
      id: "1",
      uid: "uid-1",
      cid: "7",
      nickname: "Member 1",
      isSelf: false,
      permissionHints: "255",
    },
    {
      type: 0,
      id: "2",
      uid: "uid-2",
      cid: "7",
      nickname: "Member 2",
      isSelf: false,
      permissionHints: "255",
    },
  ];
  let invocation;
  const result = await openMemberMenu(
    { id: "3", uid: "uid-3", nickname: "Event Member" },
    { selectedMembers: () => selection },
    {},
    {
      openMemberMultiSelectionMenuImpl(event, client, selected) {
        invocation = { event, client, selected };
        return true;
      },
    },
    { eventContext: true },
  );

  assert.equal(result.opens, 0);
  assert.equal(invocation.client.id, "3");
  assert.deepEqual(invocation.selected.map(member => member.id), ["1", "2"]);
});

test("multi-selection moderation follows an event target outside the selection", () => {
  const targets = [
    { type: 0, id: "1", uid: "uid-1", cid: "8", nickname: "Member 1" },
    { type: 0, id: "2", uid: "uid-2", cid: "8", nickname: "Member 2" },
  ];
  const representativeTarget = {
    type: 0,
    id: "3",
    uid: "uid-3",
    cid: "8",
    nickname: "Event Member",
  };
  const allowed = buildMemberMultiSelectionPlan({
    targets,
    permissions: [
      { permissions: { actions: [] } },
      { permissions: { actions: [] } },
    ],
    ownChannelId: "7",
    representativeTargetId: representativeTarget.id,
    representativeTarget,
    representativePermissions: {
      permissions: {
        actions: ["moveMemberHere", "kickFromServer", "banMember"],
      },
    },
  });
  assert.deepEqual(
    allowed.sections
      .find(section => section.kind === "moderation")
      .actions.map(action => action.kind),
    [
      "moveSelected",
      "kickSelectedFromChannel",
      "kickSelectedFromServer",
      "banSelected",
    ],
  );

  const denied = buildMemberMultiSelectionPlan({
    targets,
    permissions: [
      { permissions: { actions: ["moveMemberHere", "kickFromServer", "banMember"] } },
      { permissions: { actions: ["moveMemberHere", "kickFromServer", "banMember"] } },
    ],
    ownChannelId: "7",
    representativeTargetId: representativeTarget.id,
    representativeTarget,
    representativePermissions: { permissions: { actions: [] } },
  });
  const deniedActions = denied.sections
    .find(section => section.kind === "moderation")
    .actions.map(action => action.kind);
  assert.deepEqual(deniedActions, ["kickSelectedFromChannel"]);
  assert.equal(
    deniedActions.some(action => [
      "moveSelected",
      "kickSelectedFromServer",
      "banSelected",
    ].includes(action)),
    false,
  );
});

test("self member menu exposes Local Recording without client actions", async () => {
  let recordingOpens = 0;
  const { opened } = await openMemberMenu(
    { isSelf: true },
    { openLocalRecording: () => { recordingOpens += 1; } },
  );

  assert.deepEqual(opened.actions.map(([key]) => key), ["connectionInfo"]);
  assert.deepEqual(opened.sections.map(([name]) => name), ["tools"]);
  const recording = opened.sections[0][1][0];
  assert.equal(recording.kind, "localRecording");
  assert.equal(recording.label, "localRecording");
  assert.equal(recording.icon, "mode_recording");
  assert.equal(recording.recordingStatus, null);
  recording.action();
  assert.equal(recordingOpens, 1);
  assert.equal(
    sectionActionKeys(opened.sections).some(key =>
      key === "joinMember" || key === "findMember"
    ),
    false,
  );
});

test("Local Recording menu item preserves active and paused status", async () => {
  const active = await openMemberMenu(
    { isSelf: true },
    { openLocalRecording: () => {} },
    {},
    { localRecordingStatus: { isRecording: true, isPaused: false } },
  );
  assert.deepEqual(active.opened.sections[0][1][0].recordingStatus, {
    isRecording: true,
    isPaused: false,
  });

  const paused = await openMemberMenu(
    { isSelf: true },
    { openLocalRecording: () => {} },
    {},
    { localRecordingStatus: { isRecording: true, isPaused: true } },
  );
  assert.deepEqual(paused.opened.sections[0][1][0].recordingStatus, {
    isRecording: true,
    isPaused: true,
  });
  assert.match(source, /recordingStatus\?\.isRecording === true/);
  assert.match(source, /classList\.add\("no-pulse", "tsv-icon-recording-paused"\)/);
  assert.match(source, /menuIcon\("status_recording"\)/);
  assert.match(source, /label\.textContent = copy\("recordingActive"\)/);
});

test("non-self member menu does not expose Local Recording", async () => {
  let recordingOpens = 0;
  const { opened } = await openMemberMenu(
    { isSelf: false },
    { openLocalRecording: () => { recordingOpens += 1; } },
  );

  assert.deepEqual(opened.sections.map(([name]) => name), ["whispering"]);
  assert.equal(sectionActionKeys(opened.sections).includes("localRecording"), false);
  assert.equal(recordingOpens, 0);
});

test("member menu gates native primaries without adding web navigation", async () => {
  const denied = await openMemberMenu(
    { permissionHints: "0" },
    { channelPermissionHints: () => "0" },
  );
  assert.deepEqual(
    denied.opened.actions.map(([key]) => key),
    ["changeVolume", "connectionInfo"],
  );
  assert.equal(
    denied.opened.sections.some(([name]) => name === "whispering"),
    true,
  );
  assert.equal(
    sectionActionKeys(denied.opened.sections).some(key =>
      key === "joinMember" || key === "findMember"
    ),
    false,
  );

  const pokeOnly = await openMemberMenu({
    permissionHints: String(MEMBER_PERMISSION_HINT.canBePoked),
  });
  assert.deepEqual(
    pokeOnly.opened.actions.map(([key]) => key),
    ["poke", "changeVolume", "connectionInfo"],
  );
  assert.equal(
    pokeOnly.opened.sections.some(([name]) => name === "whispering"),
    true,
  );
  assert.equal(
    pokeOnly.opened.sections.some(([name]) => name === "actions"),
    false,
  );
});

test("permission hint getters distinguish initialized and cleared values", () => {
  assert.equal(memberAllowsPermissionHint({}, MEMBER_PERMISSION_HINT.canBePoked), false);
  assert.equal(memberAllowsPermissionHint({ permissionHints: "" }, MEMBER_PERMISSION_HINT.canBePoked), false);
  assert.equal(memberAllowsPermissionHint({ permissionHints: "invalid" }, MEMBER_PERMISSION_HINT.canBePoked), false);
  assert.equal(memberAllowsPermissionHint({ permissionHints: "-1" }, MEMBER_PERMISSION_HINT.canBePoked), true);
  assert.equal(
    memberAllowsPermissionHint(
      { permissionHints: String(Number.MAX_SAFE_INTEGER) },
      MEMBER_PERMISSION_HINT.canBePoked,
    ),
    true,
  );
  assert.equal(channelAllowsPermissionHint({}, 1), true);
  assert.equal(channelAllowsPermissionHint({ permissionHints: "" }, 1), true);
  assert.equal(channelAllowsPermissionHint({ permissionHints: "invalid" }, 1), true);
  assert.equal(channelAllowsPermissionHint({ permissionHints: "0" }, 1), false);
});

test("an explicit permission-hint clear narrows an already-open member target immediately", async () => {
  const client = {
    type: 0,
    id: "42",
    uid: "member-uid",
    cid: "7",
    nickname: "Member",
    isSelf: false,
    permissionHints: String(Number.MAX_SAFE_INTEGER),
  };
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: () => true,
    channelPermissionHints: () => "-1",
    readPermissions: async () => ({
      client,
      permissions: {
        actions: client.permissionHints === "0"
          ? []
          : ["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"],
        groups: { server: [], channel: [] },
        clientPermissionScopes: [],
      },
    }),
  };
  const controller = createMemberController(client, api);
  const event = () => ({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget: {},
    target: {},
    preventDefault() {},
    stopPropagation() {},
  });

  await controller.member(event(), client);
  assert.deepEqual(
    controller.state.activeMenu.actions.map(([key]) => key),
    ["poke", "changeVolume", "connectionInfo"],
  );
  assert.deepEqual(
    controller.state.activeMenu.sections
      .find(([name]) => name === "moderation")[1]
      .map(([key]) => key),
    ["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"],
  );

  client.permissionHints = "0";
  await controller.member(event(), client);
  assert.deepEqual(
    controller.state.activeMenu.actions.map(([key]) => key),
    ["changeVolume", "connectionInfo"],
  );
  assert.equal(
    controller.state.activeMenu.sections.some(([name]) => name === "moderation"),
    false,
  );
});

test("adding a tree target to a group whisper list uses the native type warning", () => {
  assert.match(
    whisperMenuBlock,
    /if \(option\.targetMode === "group"\) \{\s+openWhisperTypeConfirmation\(target, option, point\);\s+return;/,
  );
  assert.match(
    whisperTypeConfirmationBlock,
    /copy\("whisperTypeWarning"\)/,
  );
  assert.match(
    whisperTypeConfirmationBlock,
    /hideWhisperTypeConfirmation\(\);\s+if \(selectedTarget && selectedList\) api\.addWhisperTarget\(selectedList\.id, selectedTarget\);/,
  );
  assert.match(
    source,
    /data-action="cancelWhisperType"/,
  );
  assert.match(
    source,
    /data-action="confirmWhisperType"/,
  );
});

test("channel menu follows native source order after permissions resolve", async () => {
  let opened;
  let activeMenu;
  const channel = { id: "7", name: "Hall", isRemoved: false };
  let resolvedActions = ["editChannel"];
  let resolvedCanModify = false;
  const api = {
    canWhisper: () => true,
    isCurrentChannel: () => false,
    join: () => {},
    showChannel: () => {},
    findChannel: () => {},
    createInvite: () => {},
    channelEmpty: () => false,
    readPermissions: async () => ({
      channel,
      permissions: {
        actions: resolvedActions,
        channel: {
          canBrowseFiles: true,
          canModify: resolvedCanModify,
          canDelete: true,
          canOpenPermissions: true,
          canCreateChild: true,
          canInsertBelow: true,
        },
      },
    }),
  };
  let openedSections;
  const method = new Function(
    "api",
    "openMenu",
    "freezeMenuAttachment",
    "managementDialog",
    "whisperMenu",
    "openChannelFiles",
    "openChannelPermissions",
    "openCreateChannelMenu",
    "closeMenu",
    "activeMenu",
    "menu",
    "displayMenu",
    "copy",
    "channelMenuRequest",
    `${channelBlock}\nreturn channelContextMenu;`,
  )(
    api,
    (_event, _title, _kind, actions, sections) => {
      opened = actions;
      openedSections = sections;
      activeMenu = { actions, sections, status: null };
    },
    freezeMenuAttachment,
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    { querySelector: () => null },
    () => {},
    key => key,
    0,
  );

  await method({ type: "contextmenu", clientX: 10, clientY: 10, currentTarget: {} }, channel);
  assert.deepEqual(opened.map(([key]) => key), [
    "joinShort",
    "showDetails",
    "browseFiles",
    "createInvite",
    "edit",
    "deleteChannelAction",
  ]);
  assert.deepEqual(openedSections.map(([name]) => name), [
    "whispering",
    "management",
    "tools",
  ]);
  assert.deepEqual(
    openedSections.find(([name]) => name === "management")[1].map(([key]) => key),
    ["channelPermissions", "createSubchannel", "insertChannelBelow"],
  );

  // Normalized server actions are authoritative. A stale capability flag must
  // not reopen an Edit row after the server withheld editChannel.
  resolvedActions = [];
  resolvedCanModify = true;
  await method({ type: "contextmenu", clientX: 10, clientY: 10, currentTarget: {} }, channel);
  assert.deepEqual(opened.map(([key]) => key), [
    "joinShort",
    "showDetails",
    "browseFiles",
    "createInvite",
    "deleteChannelAction",
  ]);
});

test("group operation failures restore state without an extra inline error", () => {
  assert.match(groupToggleBlock, /restoreChoices\(previousChoices\)/);
  assert.match(groupToggleBlock, /control\.disabled = !option\.allowed/);
  assert.doesNotMatch(
    groupToggleBlock,
    /errorMessage\.(?:textContent\s*=|hidden\s*=\s*false)/,
  );
});

test("manage server groups opens the permission workspace from the single-group menu", () => {
  assert.match(singleServerGroupBlock, /openServerPermissions\(\)/);
  assert.match(
    singleServerGroupBlock,
    /try\s*\{[\s\S]*await api\.applyAction\(target, "unassignServerGroup", currentGroup\.id\)[\s\S]*\} catch \{[\s\S]*setSingleChecked\(true\)/,
  );
  assert.doesNotMatch(
    singleServerGroupBlock,
    /groupMenu\(target,\s*"server"/,
  );
});

test("channel tools expose the native active recording accessory and paused state", () => {
  assert.match(channelBlock, /workspace-menu-recording-status/);
  assert.match(channelBlock, /menuIcon\("status_recording"\)/);
  assert.match(
    channelBlock,
    /classList\.add\("no-pulse",\s*"tsv-icon-recording-paused"\)/,
  );
  assert.match(channelBlock, /label\.textContent = copy\("recordingActive"\)/);

  const menuIconRule = actionsCss.match(
    /\.workspace-menu-section svg,\s*\.workspace-menu-title svg\s*\{([^}]*)\}/s,
  );
  assert.ok(menuIconRule, "missing native menu icon size rule");
  assert.match(menuIconRule[1], /inline-size:\s*22px/);
  assert.match(menuIconRule[1], /block-size:\s*22px/);
  assert.doesNotMatch(
    actionsCss,
    /\.workspace-menu-recording-status svg\s*\{[^}]*?(?:inline|block)-size:\s*14px/s,
  );
});

test("channel menu exposes Find in Tree only in server-backed references", async () => {
  const channel = { id: "7", name: "Hall", isRemoved: false };
  const api = {
    canWhisper: () => false,
    isCurrentChannel: () => true,
    showChannel: () => {},
    findChannel: () => {},
    channelEmpty: () => false,
    readPermissions: async () => ({
      channel,
      permissions: { actions: [], channel: {} },
    }),
  };
  let opened;
  const method = new Function(
    "api",
    "openMenu",
    "freezeMenuAttachment",
    "managementDialog",
    "whisperMenu",
    "openChannelFiles",
    "openChannelPermissions",
    "openCreateChannelMenu",
    "closeMenu",
    "activeMenu",
    "menu",
    "displayMenu",
    "copy",
    "channelMenuRequest",
    `${channelBlock}\nreturn channelContextMenu;`,
  )(
    api,
    (_event, _title, _kind, actions) => {
      opened = actions;
    },
    freezeMenuAttachment,
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    {},
    { querySelector: () => null },
    () => {},
    key => key,
    0,
  );
  const event = {
    type: "contextmenu",
    clientX: 10,
    clientY: 10,
    currentTarget: {},
    preventDefault() {},
    stopPropagation() {},
  };

  await method(event, channel, { findInTree: true });
  assert.deepEqual(opened.map(([key]) => key), [
    "findChannel",
    "showDetails",
    "createInvite",
  ]);

  await method(event, channel);
  assert.deepEqual(opened.map(([key]) => key), [
    "showDetails",
    "createInvite",
  ]);
});

test("removed channel menu has only the disabled native unavailable row", async () => {
  let opened;
  const channel = { id: "7", name: "Hall", isRemoved: true };
  const method = new Function(
    "api",
    "openMenu",
    "freezeMenuAttachment",
    "menu",
    "copy",
    "channelMenuRequest",
    `${channelBlock}\nreturn channelContextMenu;`,
  )(
    {},
    (_event, _title, _kind, actions, sections, allowEmpty) => {
      opened = { actions, sections, allowEmpty };
    },
    freezeMenuAttachment,
    { querySelector: () => ({ disabled: false }) },
    key => key,
    0,
  );

  await method({ type: "contextmenu", currentTarget: {}, preventDefault() {}, stopPropagation() {} }, channel);
  assert.deepEqual(opened.actions.map(([key]) => key), ["unavailable"]);
  assert.deepEqual(opened.sections, []);
  assert.equal(opened.allowEmpty, true);
});

test("channel menu resolves permissions before exposing a partial menu", async () => {
  let opened = 0;
  let release;
  const permission = new Promise(resolve => { release = resolve; });
  const method = new Function(
    "api",
    "openMenu",
    "freezeMenuAttachment",
    "managementDialog",
    "whisperMenu",
    "openChannelFiles",
    "openChannelPermissions",
    "openCreateChannelMenu",
    "closeMenu",
    "activeMenu",
    "menu",
    "displayMenu",
    "copy",
    "channelMenuRequest",
    `${channelBlock}\nreturn channelContextMenu;`,
  )(
    {
      readPermissions: () => permission,
      canWhisper: () => false,
      isCurrentChannel: () => true,
      join: () => {},
      showChannel: () => {},
      findChannel: () => {},
      channelEmpty: () => false,
    },
    () => { opened += 1; },
    freezeMenuAttachment,
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    { querySelector: () => null },
    () => {},
    key => key,
    0,
  );
  const pending = method({
    type: "contextmenu",
    currentTarget: {},
    preventDefault() {},
    stopPropagation() {},
  }, { id: "7", name: "Hall", isRemoved: false });
  await Promise.resolve();
  assert.equal(opened, 0);
  release({
    channel: { id: "7", name: "Hall" },
    permissions: { actions: [], channel: {} },
  });
  await pending;
  assert.equal(opened, 1);
});

test("permission and moderation groups are complete without an Action section", async () => {
  const { opened, applied, opens, client } = await openMemberMenu(
    {},
    {
      readPermissions: async () => ({
        client: {},
        permissions: {
          actions: ["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember", "requestTalkPower"],
          groups: { server: [], channel: [] },
          clientPermissionScopes: ["client"],
        },
      }),
    },
  );

  assert.equal(opens, 1);
  assert.deepEqual(applied, {
    target: { kind: "member", id: client.id, uid: client.uid },
    item: client,
  });
  assert.deepEqual(opened.sections.map(([name]) => name), [
    "permissions",
    "whispering",
    "moderation",
  ]);
  const actionKeys = sectionActionKeys(opened.sections);
  assert.equal(actionKeys.includes("requestTalkPower"), false);
  assert.equal(actionKeys.includes("cancelTalkPower"), false);
  assert.equal(
    opened.sections.some(([name]) => name === "actions"),
    false,
  );
  assert.equal(
    sectionActionKeys(opened.sections).includes("findMember"),
    false,
  );
  assert.equal(opened.status, null);
});

test("administrator member menu preserves groups and permission workspaces", async () => {
  const {
    opened,
    client,
    groupCalls,
    permissionCalls,
  } = await openMemberMenu(
    {},
    {
      readPermissions: async () => ({
        client: {},
        permissions: {
          actions: [
            "moveMemberHere",
            "kickFromChannel",
            "kickFromServer",
            "banMember",
            "requestTalkPower",
            "cancelTalkPower",
          ],
          groups: {
            server: [{ id: "6", name: "Server Admin", allowed: true, isDefault: false }],
            channel: [{ id: "8", name: "Channel Admin", allowed: true, isDefault: false }],
          },
          clientPermissionScopes: ["client", "channelClient"],
        },
      }),
    },
    { canManageGroups: (_kind, options) => options.some(option => option.allowed) },
  );

  assert.deepEqual(opened.actions.map(([key]) => key), [
    "poke",
    "changeVolume",
    "connectionInfo",
  ]);
  assert.deepEqual(opened.sections.map(([name]) => name), [
    "permissions",
    "whispering",
    "moderation",
  ]);
  assert.equal(
    opened.sections.some(([name]) => name === "actions"),
    false,
  );

  const permissions = opened.sections.find(([name]) => name === "permissions")[1];
  assert.deepEqual(permissions.map(([key]) => key), [
    "serverGroups",
    "channelGroups",
    "clientPermissions",
    "channelClientPermissions",
  ]);
  const controls = new Map(permissions.map(([key, action]) => [key, action]));
  controls.get("serverGroups")();
  controls.get("channelGroups")();
  controls.get("clientPermissions")();
  controls.get("channelClientPermissions")();

  const target = { kind: "member", id: client.id, uid: client.uid };
  assert.deepEqual(groupCalls, [
    [target, "server", [
      { id: "6", name: "Server Admin", allowed: true, isDefault: false },
    ]],
    [target, "channel", [
      { id: "8", name: "Channel Admin", allowed: true, isDefault: false },
    ]],
  ]);
  assert.deepEqual(permissionCalls, [
    [target, {}, "client"],
    [target, {}, "channelClient"],
  ]);
  assert.equal(sectionActionKeys(opened.sections).includes("requestTalkPower"), false);
  assert.equal(sectionActionKeys(opened.sections).includes("cancelTalkPower"), false);
});

test("member menu waits for permissions and ignores a slower previous target", async () => {
  const pending = new Map();
  const clients = [
    {
      type: 0,
      id: "41",
      uid: "first-uid",
      cid: "7",
      nickname: "First member",
      isSelf: false,
      permissionHints: "255",
    },
    {
      type: 0,
      id: "42",
      uid: "second-uid",
      cid: "7",
      nickname: "Second member",
      isSelf: false,
      permissionHints: "255",
    },
  ];
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: () => true,
    channelPermissionHints: () => "-1",
    readPermissions: target => new Promise(resolve => {
      pending.set(target.id, resolve);
    }),
  };
  const controller = createMemberController(clients[1], api);
  const event = () => ({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget: {},
    target: {},
    preventDefault() {},
    stopPropagation() {},
  });

  const first = controller.member(event(), clients[0]);
  await Promise.resolve();
  const second = controller.member(event(), clients[1]);
  await Promise.resolve();
  assert.equal(controller.state.opens, 0);

  pending.get("41")({
    client: clients[0],
    permissions: {
      actions: [],
      groups: { server: [], channel: [] },
      clientPermissionScopes: [],
    },
  });
  assert.equal(controller.state.opens, 0);

  pending.get("42")({
    client: clients[1],
    permissions: {
      actions: [],
      groups: { server: [], channel: [] },
      clientPermissionScopes: [],
    },
  });
  await second;
  assert.equal(controller.state.opens, 1);
  assert.equal(controller.state.opened.title, "Second member");

  await first;
  assert.equal(controller.state.opens, 1);
  assert.equal(controller.state.opened.title, "Second member");
});

test("member menu reopens after its rendered row is replaced while the member stays online", async () => {
  let resolvePermissions;
  const client = {
    type: 0,
    id: "42",
    uid: "member-uid",
    cid: "7",
    nickname: "Member",
    isSelf: false,
    permissionHints: "255",
  };
  const refreshed = { ...client, nickname: "Refreshed member" };
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: () => true,
    channelPermissionHints: () => "-1",
    memberByIdentity: (id, uid) =>
      String(id) === client.id && uid === client.uid ? refreshed : undefined,
    readPermissions: () => new Promise(resolve => {
      resolvePermissions = resolve;
    }),
  };
  const controller = createMemberController(client, api);
  const currentTarget = { isConnected: true };
  const pending = controller.member({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget,
    target: {},
    preventDefault() {},
    stopPropagation() {},
  }, client);

  currentTarget.isConnected = false;
  resolvePermissions({
    client: refreshed,
    permissions: {
      actions: [],
      groups: { server: [], channel: [] },
      clientPermissionScopes: [],
    },
  });
  await pending;

  assert.equal(controller.state.opens, 1);
  assert.equal(controller.state.opened.title, "Refreshed member");
});

test("member menu does not reopen after the member goes offline", async () => {
  let resolvePermissions;
  const client = {
    type: 0,
    id: "42",
    uid: "member-uid",
    cid: "7",
    nickname: "Member",
    isSelf: false,
    permissionHints: "255",
  };
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: () => true,
    channelPermissionHints: () => "-1",
    memberByIdentity: () => undefined,
    readPermissions: () => new Promise(resolve => {
      resolvePermissions = resolve;
    }),
  };
  const controller = createMemberController(client, api);
  const currentTarget = { isConnected: true };
  const pending = controller.member({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget,
    target: {},
    preventDefault() {},
    stopPropagation() {},
  }, client);

  currentTarget.isConnected = false;
  resolvePermissions({
    client,
    permissions: {
      actions: [],
      groups: { server: [], channel: [] },
      clientPermissionScopes: [],
    },
  });
  await pending;

  assert.equal(controller.state.opens, 0);
});

test("member permission failure appears once and retry replaces it atomically", async () => {
  const client = {
    type: 0,
    id: "42",
    uid: "member-uid",
    cid: "7",
    nickname: "Member",
    isSelf: false,
    permissionHints: "255",
  };
  let reads = 0;
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: () => true,
    channelPermissionHints: () => "-1",
    readPermissions: async () => {
      reads += 1;
      if (reads === 1) return { error: "bridge unavailable" };
      return {
        client,
        permissions: {
          actions: ["requestTalkPower"],
          groups: { server: [], channel: [] },
          clientPermissionScopes: [],
        },
      };
    },
  };
  const controller = createMemberController(client, api);

  await controller.member({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget: {},
    target: {},
    preventDefault() {},
    stopPropagation() {},
  }, client);

  assert.equal(controller.state.opens, 1);
  assert.equal(controller.state.opened.status.message, "bridge unavailable");
  assert.equal(typeof controller.state.opened.status.retry, "function");
  assert.equal(
    sectionActionKeys(controller.state.opened.sections).includes("requestTalkPower"),
    false,
  );

  controller.state.opened.status.retry();
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(reads, 2);
  assert.equal(controller.state.opens, 1);
  assert.equal(controller.state.displays, 1);
  assert.equal(controller.state.activeMenu.status, null);
  assert.equal(
    sectionActionKeys(controller.state.activeMenu.sections).includes("requestTalkPower"),
    false,
  );
  assert.equal(
    sectionActionKeys(controller.state.activeMenu.sections).includes("cancelTalkPower"),
    false,
  );
  assert.equal(
    controller.state.activeMenu.sections.some(([name]) => name === "management"),
    false,
  );
});

test("member permission retry does not reset an already-open submenu", async () => {
  const client = {
    type: 0,
    id: "42",
    uid: "member-uid",
    cid: "7",
    nickname: "Member",
    isSelf: false,
    permissionHints: "255",
  };
  let reads = 0;
  const api = {
    selectedMembers: () => [],
    isCurrentChannel: () => true,
    channelPermissionHints: () => "-1",
    readPermissions: async () => {
      reads += 1;
      if (reads === 1) return { error: "bridge unavailable" };
      return {
        client,
        permissions: {
          actions: ["requestTalkPower"],
          groups: { server: [], channel: [] },
          clientPermissionScopes: [],
        },
      };
    },
  };
  const controller = createMemberController(client, api);

  await controller.member({
    type: "contextmenu",
    clientX: 20,
    clientY: 30,
    currentTarget: {},
    target: {},
    preventDefault() {},
    stopPropagation() {},
  }, client);

  controller.state.activeMenu.subview = { kind: "server-groups" };
  controller.state.opened.status.retry();
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(reads, 2);
  assert.equal(controller.state.displays || 0, 0);
  assert.equal(controller.state.activeMenu.status, null);
  assert.equal(
    sectionActionKeys(controller.state.activeMenu.sections).includes("requestTalkPower"),
    false,
  );
  assert.equal(
    sectionActionKeys(controller.state.activeMenu.sections).includes("cancelTalkPower"),
    false,
  );
});

test("self member menu adds the native Channel Commander primary action", async () => {
  const menu = { hidden: false };
  const activeMenu = {
    subview: false,
    status: null,
    actions: [["connectionInfo", () => {}, true]],
    sections: [["actions", [["details", () => {}], ["findMember", () => {}]]]],
  };
  let applied;
  let displayed = 0;
  const api = {
    readPermissions: async () => ({
      client: {
        id: 42,
        uid: "member-uid",
        nickname: "Member",
        isSelf: true,
        isChannelCommander: false,
      },
      permissions: {
        actions: ["toggleChannelCommander"],
        clientPermissionScopes: [],
      },
    }),
    applyAction: async (...args) => {
      applied = args;
      return { error: undefined };
    },
    notifyError: () => {},
  };
  const extendManagementMenu = createExtendManagementMethod()(
    menu,
    1,
    api,
    activeMenu,
    key => key,
    () => false,
    () => {},
    () => {},
    () => {},
    new Set(["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"]),
    () => { displayed += 1; },
  );

  extendManagementMenu({ kind: "member", id: 42, uid: "member-uid" }, {});
  await new Promise(resolve => setImmediate(resolve));

  const commander = activeMenu.actions[0];
  assert.equal(commander.kind, "channelCommander");
  assert.equal(commander.label, "channelCommander");
  assert.equal(commander.icon, "channel_commander");
  assert.equal(commander.className, "channel-commander");
  assert.equal(commander.destructive, false);

  commander.action();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(applied, [
    { kind: "member", id: 42, uid: "member-uid" },
    "toggleChannelCommander",
    "1",
  ]);
  assert.equal(activeMenu.actions[1][0], "connectionInfo");
  assert.equal(displayed, 1);
});

test("permission request failures remain visible and expose a retry action", async () => {
  const menu = { hidden: false };
  const activeMenu = {
    subview: false,
    status: null,
    actions: [],
    sections: [["actions", [["findMember", () => {}]]]],
    groups: undefined,
  };
  let displayed = 0;
  let reads = 0;
  const api = {
    readPermissions: async () => {
      reads += 1;
      if (reads === 1) throw new Error("bridge unavailable");
      return {
        channel: { id: 42 },
        permissions: {
          actions: ["moveMemberHere"],
          groups: { server: [], channel: [] },
          clientPermissionScopes: [],
        },
      };
    },
  };
  const extendManagementMenu = createExtendManagementMethod()(
    menu,
    1,
    api,
    activeMenu,
    key => key,
    () => false,
    () => {},
    () => {},
    () => {},
    new Set(["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"]),
    () => { displayed += 1; },
  );

  extendManagementMenu({ kind: "member", id: 42, uid: "member-uid" }, {});
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(activeMenu.status.message, "bridge unavailable");
  assert.equal(typeof activeMenu.status.retry, "function");
  assert.equal(displayed, 1);

  activeMenu.status.retry();
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(reads, 2);
  assert.equal(activeMenu.status, null);
  assert.deepEqual(activeMenu.sections.map(([name]) => name), [
    "moderation",
    "actions",
  ]);
});

test("single-member moveMemberHere opens the native compact password popover", async () => {
  const menu = { hidden: false };
  const activeMenu = {
    subview: false,
    status: null,
    actions: [],
    sections: [["actions", [["findMember", () => {}]]]],
  };
  const client = {
    type: 0,
    id: "42",
    uid: "member-uid",
    nickname: "Member",
    isSelf: false,
  };
  const target = { kind: "member", id: client.id, uid: client.uid };
  let movePasswordCall;
  let managementDialogCalls = 0;
  let applied;
  const api = {
    readPermissions: async () => ({
      client,
      permissions: {
        actions: ["moveMemberHere"],
        moveMemberHerePasswordRequired: true,
      },
    }),
    applyAction: async (...args) => {
      applied = args;
      return { code: 0 };
    },
  };
  const extendManagementMenu = createExtendManagementMethod()(
    menu,
    1,
    api,
    activeMenu,
    key => key,
    () => false,
    () => {},
    () => {},
    () => {
      managementDialogCalls += 1;
    },
    new Set(["moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"]),
    () => {},
    () => {},
    options => {
      movePasswordCall = options;
    },
  );

  extendManagementMenu(target, client);
  await new Promise(resolve => setImmediate(resolve));

  const moderation = activeMenu.sections.find(([name]) => name === "moderation")[1];
  const move = moderation.find(([action]) => action === "moveMemberHere");
  assert.equal(typeof move?.[1], "function");
  assert.equal(movePasswordCall, undefined);

  move[1]();

  assert.equal(managementDialogCalls, 0);
  assert.equal(movePasswordCall.title, "moveToSelfUser");
  assert.equal(movePasswordCall.subtitle, "moveToSelfPasswordProtected");
  assert.equal(movePasswordCall.actionTitle, "moveUser");
  assert.equal(movePasswordCall.placeholder, "channelPassword");
  assert.equal(movePasswordCall.point, null);

  await movePasswordCall.operation("channel-secret");
  assert.deepEqual(applied, [target, "moveMemberHere", "channel-secret"]);
});

test("submenu keyboard contract enters with Right and returns with Left", () => {
  function handlerFor({ subview, activeElement, items = [], back = null }) {
    let handler;
    const menu = {
      addEventListener(type, callback) {
        if (type === "keydown") handler = callback;
      },
      querySelector(selector) {
        return selector.startsWith('[data-action="back"]') ? back : null;
      },
      querySelectorAll() {
        return items;
      },
    };
    const document = { activeElement };
    new Function(
      "menu",
      "document",
      "HTMLInputElement",
      "closeMenu",
      "activeMenu",
      "submenuActions",
      `${keydownBlock}`,
    )(
      menu,
      document,
      class HTMLInputElement {},
      () => {},
      { subview },
      new Set(["serverGroups"]),
    );
    return handler;
  }

  let entered = 0;
  const parent = {
    dataset: { action: "serverGroups" },
    click: () => { entered += 1; },
  };
  const rightHandler = handlerFor({ subview: false, activeElement: parent });
  rightHandler({ key: "ArrowRight", target: {}, preventDefault() {} });
  assert.equal(entered, 1);

  let returned = 0;
  const back = { click: () => { returned += 1; } };
  const leftHandler = handlerFor({
    subview: true,
    activeElement: { dataset: { action: "group" } },
    back,
  });
  leftHandler({ key: "ArrowLeft", target: {}, preventDefault() {} });
  assert.equal(returned, 1);
});

test("native menu rows preserve TS6 DOM roles and close timing", () => {
  class FakeClassList {
    constructor() {
      this.values = new Set();
    }

    add(...names) {
      for (const name of names) this.values.add(name);
    }

    contains(name) {
      return this.values.has(name);
    }
  }

  class FakeElement {
    constructor(tagName) {
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.dataset = {};
      this.classList = new FakeClassList();
      this.listeners = new Map();
      this.attributes = new Map();
      this.textContent = "";
      this.className = "";
    }

    append(...nodes) {
      this.children.push(...nodes);
    }

    setAttribute(name, value) {
      this.attributes.set(name, String(value));
    }

    addEventListener(type, listener) {
      this.listeners.set(type, listener);
    }

    click() {
      this.listeners.get("click")?.({});
    }
  }

  const documentRef = {
    createElement(tagName) {
      return new FakeElement(tagName);
    },
  };
  const calls = [];
  const icon = new FakeElement("svg");
  const accessory = new FakeElement("div");
  const row = createNativeMenuRow(documentRef, {
    key: "muteVolume",
    label: "Mute",
    icon,
    accessory,
    action() {
      calls.push("action");
    },
  }, () => {
    calls.push("close");
  });

  assert.equal(row.element.tagName, "LI");
  assert.equal(row.element.dataset.action, "muteVolume");
  assert.equal(row.element.attributes.get("role"), "menuitem");
  assert.equal(row.element.tabIndex, -1);
  for (const className of [
    "tsv-item",
    "tsv-item-active-secondary",
    "tsv-selectable",
  ]) {
    assert.equal(row.element.className.split(" ").includes(className), true);
  }
  assert.equal(icon.classList.contains("tsv-icon"), true);
  assert.equal(icon.classList.contains("tsv-icon-primary"), true);
  assert.equal(row.container.className, "tsv-item-container tsv-action");
  assert.equal(row.content.className, "tsv-item-content");
  assert.equal(row.accessory.className, "tsv-item-accessory");
  assert.equal(row.highlight.className, "tsv-item-highlight");
  assert.equal(row.content.children[0].className, "icon-container");
  assert.equal(row.content.children[1].className, "tsv-item-text tsv-flex-grow");
  assert.equal(row.content.children[1].children[0].textContent, "Mute");
  assert.equal(row.accessory.children[0], accessory);
  assert.deepEqual(row.element.children, [
    row.container,
    row.accessory,
    row.highlight,
  ]);

  row.element.click();
  assert.deepEqual(calls, ["close", "action"]);

  calls.length = 0;
  const reset = createNativeMenuRow(documentRef, {
    key: "resetVolume",
    label: "Reset",
    stay: true,
    action() {
      calls.push("action");
    },
  }, () => {
    calls.push("close");
  });
  reset.element.click();
  assert.deepEqual(calls, ["action"]);
});

test("volume member menu uses native rows, geometry, and visibility contracts", () => {
  assert.match(
    volumeMenuBlock,
    /const back = nativeMenuRow\(\{[\s\S]*?stay: true,[\s\S]*?displayMenu\(\);/,
  );
  assert.match(
    volumeMenuBlock,
    /const holder = nativeMenuRow\(\{[\s\S]*?accessoryOnly: true,[\s\S]*?interactive: false,/,
  );
  assert.match(volumeMenuBlock, /const nextMuteRow = nativeMenuRow\(\{/);
  assert.match(volumeMenuBlock, /await api\.toggleMute\(client\)/);
  assert.match(
    volumeMenuBlock,
    /const reset = nativeMenuRow\(\{[\s\S]*?stay: true,[\s\S]*?commitMemberAudio/,
  );
  assert.match(
    volumeMenuBlock,
    /workspace-volume-list tsv-tool-menu tsv-list tsv-list-compact tsv-no-padding/,
  );
  assert.match(volumeMenuBlock, /workspace-menu-section ts-tool-section/);
  assert.match(
    volumeMenuBlock,
    /Math\.round\(\(\(event\.clientX - bounds\.left - 3\) \/ available\) \* 100\)/,
  );
  assert.match(volumeMenuBlock, /Math\.max\(1, bounds\.width - 6\)/);
  assert.match(
    volumeMenuBlock,
    /slider\.dispatchEvent\(new PointerEvent\("pointerdown", \{\s*bubbles: false,/,
  );

  assert.match(volumeCssBlock, /inline-size:\s*170px/);
  assert.match(volumeCssBlock, /block-size:\s*157px/);
  assert.match(volumeCssBlock, /block-size:\s*123px/);
  assert.match(
    volumeCssBlock,
    /\.workspace-menu-volume\s*\{[\s\S]*?block-size:\s*44px;/,
  );
  assert.match(
    volumeCssBlock,
    /\.tsv-item-accessory\s*\{[\s\S]*?block-size:\s*36px;/,
  );
  assert.match(volumeCssBlock, /inline-size:\s*132px;[\s\S]*?block-size:\s*36px;/);
  assert.match(
    volumeCssBlock,
    /\.tsv-item:is\(:hover, :focus-visible\)\s+\.tsv-item-highlight\s*\{\s*display:\s*block;/,
  );
  assert.match(
    volumeCssBlock,
    /\.tsv-item-highlight\s*\{[\s\S]*?inset:\s*4px 5px;/,
  );
  assert.match(
    volumeCssBlock,
    /:root\[data-theme="light"\] \.workspace-action-menu\[data-view="volume"\]\s*\{[\s\S]*?--volume-menu-item-width:\s*170px;[\s\S]*?inline-size:\s*171\.6px;[\s\S]*?border:\s*\.8px solid rgb\(230 238 243\);/,
  );

  const volumeDisplayRule = volumeCssBlock.indexOf(
    '.workspace-action-menu[data-view="volume"] {',
  );
  const hiddenRule = volumeCssBlock.indexOf(
    '.workspace-action-menu[data-view="volume"][hidden] {',
  );
  assert.ok(volumeDisplayRule >= 0);
  assert.ok(hiddenRule > volumeDisplayRule);
  assert.match(
    volumeCssBlock.slice(hiddenRule),
    /^\.workspace-action-menu\[data-view="volume"\]\[hidden\] \{\s*display:\s*none;/,
  );
});

test("member menu keyboard activation supports native li rows", () => {
  assert.match(
    keydownBlock,
    /document\.activeElement\?\.tagName === "LI"/,
  );
  assert.match(keydownBlock, /event\.key === "Enter" \|\| event\.key === " "/);
  assert.match(keydownBlock, /document\.activeElement\.click\(\)/);
  assert.match(
    keydownBlock,
    /li\[role\^=menuitem\]:not\(:disabled\), button\[role\^=menuitem\]:not\(:disabled\)/,
  );
});

test("workspace recording icons resolve their native fill and stroke classes", () => {
  assert.match(source, /localRecording: "mode_recording"/);
  assert.match(source, /menuIcon\("status_recording"\)/);
  assert.match(
    source,
    /name === "mode_info" \|\| name === "settings_addons" \|\| name === "status_recording"/,
  );
  assert.match(
    source,
    /icon\.setAttribute\("style", "fill:none;"\)/,
  );
  for (const className of [
    "tsv-icon-base-fill",
    "tsv-icon-base-contrast-fill",
    "tsv-icon-error-stroke",
    "tsv-icon-error-fill",
  ]) {
    assert.match(
      actionsCss,
      new RegExp(
        `\\.workspace-action-menu \\.${className}\\s*\\{\\s*(?:fill|stroke):\\s*var\\(--tsv-icon-`,
      ),
    );
  }
  assert.match(
    actionsCss,
    /\.workspace-action-menu \{[\s\S]*?--tsv-icon-base:\s*currentColor;[\s\S]*?--tsv-icon-base-contrast:\s*var\(--tsv-bg, #222a3c\);[\s\S]*?--tsv-icon-error:\s*var\(--tsv-recording-color, #f82929\);/,
  );
  assert.match(
    actionsCss,
    /\.workspace-menu-recording-status\.tsv-icon-recording-paused \.tsv-icon-status-recording \{[\s\S]*?--tsv-icon-error:\s*var\(--tsv-away-color, #ff8b04\);[\s\S]*?color:\s*var\(--tsv-away-color, #ff8b04\);/,
  );
});

test("every menu icon mapping resolves to a bundled TS6 symbol", async () => {
  const sprite = await readFile(new URL("../public/ts-icons.svg", import.meta.url), "utf8");
  const block = sourceBlock("const menuIcons = {", "};");
  const inlineBlock = sourceBlock("const nativeMenuIconMarkup = {", "};");
  const symbols = new Set(Array.from(sprite.matchAll(/<symbol id="([^"]+)"/g), match => match[1]));
  const inlineSymbols = new Set(Array.from(
    inlineBlock.matchAll(/^  ([A-Za-z][A-Za-z0-9_]+): `$/gm),
    match => match[1],
  ));
  const mappings = new Map(Array.from(
    block.matchAll(/([A-Za-z][A-Za-z0-9]*): "([A-Za-z0-9_]+)"/g),
    match => [match[1], match[2]],
  ));
  const missing = Array.from(mappings.values())
    .filter(icon => !symbols.has(icon) && !inlineSymbols.has(icon))
    .sort();

  assert.deepEqual(missing, []);
  assert.equal(mappings.get("deselect"), "item_close");
  assert.equal(mappings.get("moveMemberHere"), "drag_indicator");
  assert.equal(mappings.get("moveSelected"), "drag_indicator");
  assert.equal(mappings.get("removeServerAvatar"), "delete");
  assert.equal(mappings.get("setServerAvatar"), "contact_normal");
  assert.equal(mappings.get("joinMember"), "navigation_forward");
  assert.equal(mappings.get("findMember"), "channel_select_default");
  assert.match(
    source,
    /const nativeMenuIconViewBoxes = Object\.freeze\(\{[\s\S]*?client_detailed_placeholder:\s*"0 0 33 33"[\s\S]*?\}\);/,
  );
  assert.match(
    source,
    /icon\.setAttribute\("viewBox", nativeMenuIconViewBoxes\[name\] \?\? "0 0 22 22"\)/,
  );
  assert.match(inlineBlock, /contact_normal:/);
  assert.equal(mappings.get("serverGroups"), "contacts");
  assert.equal(mappings.get("channelGroups"), "groups");
  assert.match(source, /holder\.className = "workspace-menu-group-icon"/);
  assert.match(source, /showServerIcon\(holder, menuIconPreviews\.get, iconId\)/);
  const css = await readFile(new URL("../public/css/workspace-actions.css", import.meta.url), "utf8");
  assert.match(css, /z-index:\s*1000000/);
  assert.match(css, /max-width:\s*min\(260px, calc\(100vw - 20px\)\)/);
  assert.match(css, /max-height:\s*50vh/);
  assert.match(css, /border-radius:\s*8px/);
  assert.match(css, /border:\s*\.8px solid rgb\(230 238 243\)/);
  assert.match(css, /font:\s*450 14px var\(--font\)/);
  assert.match(css, /margin-block-start:\s*4px/);
  assert.match(css, /block-size:\s*15px;\s*min-block-size:\s*15px;\s*margin:\s*0 10px 4px/);
  assert.match(
    css,
    /\.workspace-action-menu > \.workspace-menu-section ~ \.workspace-menu-section/,
  );
  assert.match(css, /border-block-start:\s*1px solid var\(--context-separator\)/);
  assert.match(css, /inline-size:\s*22px;\s*block-size:\s*22px/);
  assert.match(css, /max-inline-size:\s*22px/);
  assert.doesNotMatch(source, /holder\.append\(menuIcon\("groups"\)\)/);
  assert.doesNotMatch(source, /setAttribute\("aria-haspopup", "menu"\)/);
  assert.doesNotMatch(source, /setAttribute\("aria-expanded", "false"\)/);
  assert.match(source, /result = await api\.applyAction/);
  assert.match(source, /refreshed = await api\.readPermissions/);
});

test("member menu titles use avatar media with native symbol fallbacks", () => {
  assert.deepEqual(
    clientMenuTitleMedia({ avatarUrl: "https://example.com/member.png" }),
    {
      src: "https://example.com/member.png",
      fallbackSymbol: "client_placeholder",
    },
  );
  assert.deepEqual(
    clientMenuTitleMedia({ avatarUrl: "javascript:alert(1)" }),
    { symbol: "client_placeholder" },
  );
  assert.deepEqual(
    clientMenuTitleMedia({}, "settings_account"),
    { symbol: "settings_account" },
  );
  assert.match(singleServerGroupBlock, /clientMenuTitleMedia\(client, "settings_account"\)/);
  assert.match(source, /menuTitleMediaNode\(titleMedia, glyph\)/);
  assert.match(
    source,
    /image\.addEventListener\("error", \(\) => \{\s*image\.replaceWith\(menuIcon\(symbol\)\);\s*\}, \{ once: true \}\)/s,
  );
  assert.doesNotMatch(
    singleServerGroupBlock,
    /titleRow\.append\(menuIcon\("client_placeholder"\), name\)/,
  );
});

test("away toggle reads the authoritative self state and never mutates it optimistically", async () => {
  const self = { away: true };
  const calls = [];
  const { toggleAway } = createAwayMethod({
    currentSelfClient: () => self,
    setAway: async (away, message) => {
      calls.push({ away, message });
      return { type: "setAwayResult", requestId: 7 };
    },
  });

  assert.deepEqual(await toggleAway(), {
    type: "setAwayResult",
    requestId: 7,
  });
  assert.equal(self.away, true);
  assert.deepEqual(calls, [{ away: false, message: undefined }]);

  self.away = false;
  await toggleAway();
  assert.equal(self.away, false);
  assert.deepEqual(calls, [
    { away: false, message: undefined },
    { away: true, message: undefined },
  ]);
});

test("server menu follows authoritative away changes and exposes the 80-character away message dialog", async () => {
  const self = {
    away: false,
    awayMessage: "Existing message",
  };
  const fieldDialogCalls = [];
  const setAwayCalls = [];
  const { serverMenu, calls } = createServerMenuMethod({
    self,
    fieldDialog: (...args) => {
      fieldDialogCalls.push(args);
    },
    api: {
      setAway: async (away, message) => {
        setAwayCalls.push({ away, message });
        return { type: "setAwayResult", requestId: 8 };
      },
      disconnectServer: () => {},
    },
  });

  serverMenu({}, "Server", () => {});
  assert.equal(calls.at(-1).actions[1][0], "away");
  const hideDetails = () => {};
  serverMenu({}, "Server", () => {}, hideDetails);
  assert.deepEqual(calls.at(-1).actions[1], ["hideDetails", hideDetails]);

  self.away = true;
  serverMenu({}, "Server", () => {});
  assert.equal(calls.at(-1).actions[1][0], "available");
  const awayMessageAction = calls.at(-1).actions.find(([key]) => key === "setAwayMessage");
  assert.ok(awayMessageAction);
  awayMessageAction[1]();

  assert.equal(fieldDialogCalls[0][0], "setAwayMessage");
  assert.equal(fieldDialogCalls[0][1], "awayMessage");
  assert.equal(fieldDialogCalls[0][2], "text");
  assert.equal(fieldDialogCalls[0][3], 80);
  assert.equal(fieldDialogCalls[0][4], "apply");
  assert.equal(typeof fieldDialogCalls[0][5], "function");
  assert.deepEqual(fieldDialogCalls[0][6], {
    allowEmpty: true,
    description: "awayMessageDescription",
    value: "Existing message",
  });
  await fieldDialogCalls[0][5]("Updated message");
  assert.deepEqual(setAwayCalls, [{
    away: true,
    message: "Updated message",
  }]);
});

test("away hotkey dispatches its native modes through the shared authoritative action", () => {
  assert.match(mainSource, /if \(actionId === "away"\)\s*\{\s*void applyAwayHotkeyMode\(mode\);/);
  assert.match(mainSource, /if \(mode !== "setAway" && mode !== "setOnline"\)\s*\{[\s\S]*?await toggleAwayToolbar\(\);/);
  assert.match(mainSource, /async function toggleAwayToolbar\(expectedAway[\s\S]*?workspaceActions\.toggleAway\(\)/);
  assert.doesNotMatch(mainSource, /away_unavailable/);
});
