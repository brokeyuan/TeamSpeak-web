import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { voiceDecoderStreamIds } from "../public/js/voice-wire.js";

const mainSource = await readFile(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);

function extractFunction(name) {
  const start = mainSource.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} must remain available in main.js`);

  let parentheses = 0;
  let bodyStart = -1;
  for (let index = start; index < mainSource.length; index += 1) {
    const character = mainSource[index];
    if (character === "(") parentheses += 1;
    if (character === ")") parentheses -= 1;
    if (parentheses === 0 && character === "{") {
      bodyStart = index;
      break;
    }
  }
  assert.notEqual(bodyStart, -1, `${name} must have a function body`);

  let braces = 0;
  for (let index = bodyStart; index < mainSource.length; index += 1) {
    const character = mainSource[index];
    if (character === "{") braces += 1;
    if (character === "}") braces -= 1;
    if (braces === 0) return mainSource.slice(start, index + 1);
  }
  assert.fail(`${name} function body must be balanced`);
}

function extractCase(name) {
  const start = mainSource.indexOf(`    case "${name}": {`);
  assert.notEqual(start, -1, `${name} handler must exist`);
  const nextCase = mainSource.indexOf("\n    case ", start + 1);
  return mainSource.slice(start, nextCase === -1 ? undefined : nextCase);
}

function evaluateFunctions(names, imports = {}) {
  const context = { ...imports };
  vm.runInNewContext(
    `${names.map(extractFunction).join("\n")}
${names.map(name => `globalThis.${name} = ${name};`).join("\n")}`,
    context,
    { filename: "main.js:client-tree-parity" },
  );
  return context;
}

const comparatorContext = evaluateFunctions([
  "memberTalkPower",
  "memberIsTalker",
  "compareWorkspaceMembers",
]);
const compareWorkspaceMembers = comparatorContext.compareWorkspaceMembers;

test("member comparator follows talk power, talker state, and nickname order", () => {
  const members = [
    { nickname: "Low power", talkPower: 5, isTalker: true },
    { nickname: "Zulu", talkPower: 20 },
    { nickname: "Alpha", talkPower: 20 },
    { nickname: "Talker", talkPower: 20, isTalker: true },
  ];

  members.sort(compareWorkspaceMembers);

  assert.deepEqual(
    members.map(member => member.nickname),
    ["Talker", "Alpha", "Zulu", "Low power"],
  );
});

test("member comparator uses raw properties and never prioritizes self", () => {
  const properties = {
    title: "properties",
    talkPower: 9,
    isTalker: true,
    nickname: "Properties",
  };
  const self = {
    title: "self",
    talkPower: 9,
    isTalker: false,
    nickname: "Zulu",
    isSelf: true,
  };
  const other = {
    title: "other",
    talkPower: 9,
    isTalker: false,
    nickname: "Alpha",
  };

  const directMembers = [self, other].sort(compareWorkspaceMembers);
  assert.deepEqual(directMembers.map(member => member.title), ["other", "self"]);

  const propertyMembers = [self, properties].sort(compareWorkspaceMembers);
  assert.deepEqual(
    propertyMembers.map(member => member.title),
    ["properties", "self"],
  );
});

test("incremental member order follows talk power on either side of child channels", () => {
  const row = id => ({ querySelector: () => id ? { dataset: { clientId: String(id) } } : null });
  const low = row(1);
  const high = row(2);
  const child = row(null);
  const nested = {
    children: [low, high, child],
    contains: () => false,
    prepend(...members) { this.children = [...members, child]; },
    append(...members) { this.children = [child, ...members]; },
  };
  const item = { dataset: { cid: "7" }, closest: () => ({ querySelector: () => nested }) };
  const workspacePreferences = { clientsBeforeChannels: true };
  const state = {
    channels: [{ id: "7" }],
    clients: [
      { type: 0, id: 1, cid: "7", talkPower: 1 },
      { type: 0, id: 2, cid: "7", talkPower: 2 },
      { type: 1, id: 3, cid: "7", talkPower: 3 },
      { type: 0, id: 4, cid: "8", talkPower: 4 },
    ],
  };
  const updates = [];
  const context = evaluateFunctions(["workspaceMembersByChannel", "reorderWorkspaceMemberTree"], {
    state, workspacePreferences, compareWorkspaceMembers,
    el: { channelTree: { querySelector: () => item } },
    CSS: { escape: String },
    document: { activeElement: null },
    syncTreeBranch: (_item, _nested, _channel, members) => updates.push(Array.from(members, m => m.id)),
  });
  const affected = new Set(["7"]);
  assert.equal(context.workspaceMembersByChannel(affected).has("8"), false);
  context.reorderWorkspaceMemberTree(affected);
  assert.deepEqual(nested.children, [high, low, child]);
  workspacePreferences.clientsBeforeChannels = false;
  context.reorderWorkspaceMemberTree(affected);
  assert.deepEqual(nested.children, [child, high, low]);
  state.clients[0].talkPower = 5;
  context.reorderWorkspaceMemberTree(affected);
  assert.deepEqual(nested.children, [child, low, high]);
  state.clients = [];
  context.reorderWorkspaceMemberTree(affected);
  assert.deepEqual(updates, [[2, 1], [2, 1], [1, 2], []]);
});

test("manual input cancels both the pending self reveal and the active centering animation", () => {
  const frames = new Map();
  let id = 0;
  const rect = { top: 0, height: 200 };
  const tree = {
    scrollTop: 0, scrollHeight: 2000, clientHeight: 200,
    getBoundingClientRect: () => rect,
  };
  const state = { pendingSelfFocusRevision: 0 };
  const context = evaluateFunctions([
    "scheduleSelfFocusAfterTreeRender", "centeredTreeScrollTop", "scrollTreeRowIntoCenter", "cancelTreeReveal",
  ], {
    state, el: { channelTree: tree }, treeRevealScrollFrame: null,
    requestAnimationFrame(callback) { frames.set(++id, callback); return id; },
    cancelAnimationFrame(frame) { frames.delete(frame); },
    performance: { now: () => 0 },
    window: { matchMedia: () => ({ matches: false }) },
  });
  const step = time => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback(time));
  };
  context.scheduleSelfFocusAfterTreeRender("7");
  context.cancelTreeReveal();
  step(0);
  const row = { getBoundingClientRect: () => ({ top: 890, height: 20 }) };
  context.scrollTreeRowIntoCenter(row, 200);
  step(100);
  assert.equal(tree.scrollTop, 700);
  context.cancelTreeReveal();
  tree.scrollTop = 250;
  step(200);
  assert.equal(tree.scrollTop, 250);
  assert.equal(frames.size, 0);
});

test("both member surfaces use the shared comparator", () => {
  assert.match(
    mainSource,
    /for \(const occupants of clientsByChannel\.values\(\)\) \{\s+occupants\.sort\(compareWorkspaceMembers\);/,
  );
  assert.match(
    mainSource,
    /const inChannel = state\.clients\.filter\(\(client\) => client\.cid === state\.selectedCid\);\s+inChannel\.sort\(compareWorkspaceMembers\);/,
  );
  assert.doesNotMatch(mainSource, /b\.isSelf - a\.isSelf/);
});

test("member enter, leave, and move patch the tree with a fallback only when structure is missing", () => {
  const operations = {
    clientEnter: "insertOrRefreshWorkspaceMemberTree(updated)",
    clientLeave: "removeWorkspaceMemberTreeRow(msg.id)",
    clientMoved: "moveWorkspaceMemberTreeRow(client, previousChannel)",
  };
  for (const [eventName, operation] of Object.entries(operations)) {
    const start = mainSource.indexOf(`    case "${eventName}": {`);
    assert.notEqual(start, -1, `${eventName} handler must exist`);
    const nextCase = mainSource.indexOf("\n    case ", start + 1);
    const block = mainSource.slice(start, nextCase === -1 ? undefined : nextCase);
    assert.match(block, /renderClients\(\);/, `${eventName} must rerender the fixed list`);
    assert.ok(block.includes(operation), `${eventName} must patch its affected member node`);
    assert.match(
      block,
      /renderChannels\(\{ rebuildTree: !treeUpdated \}\);/,
      `${eventName} must keep the tree when the node delta succeeds`,
    );
  }
});

test("member field and group updates refresh stable nodes instead of rebuilding the tree", () => {
  for (const eventName of ["clientUpdated", "clientGroupChanged"]) {
    const block = extractCase(eventName);
    assert.match(block, /refreshWorkspaceMemberNodes\(\[updated\]\);/, `${eventName} must patch the member node`);
    assert.match(
      block,
      /if \(previous && previous\.cid === updated\.cid && previous\.type === updated\.type\) \{[\s\S]+?refreshWorkspaceMemberNodes\(\[updated\]\);[\s\S]+?\} else \{[\s\S]+?renderClients\(\);[\s\S]+?renderChannels\(\);/,
      `${eventName} must only use a full fallback when the member identity or channel changes`,
    );
  }
  assert.match(
    mainSource,
    /function refreshWorkspaceMemberNode\(node, person, compact\) \{[\s\S]+?node\.replaceChildren\(\.\.\.replacement\.childNodes\);[\s\S]+?\}/,
  );
  assert.match(
    mainSource,
    /function refreshWorkspaceMemberNodes\(members = state\.clients, previousChannelId\) \{[\s\S]+?reorderWorkspaceClientList\(\);[\s\S]+?reorderWorkspaceMemberTree\(affected\);[\s\S]+?treeSelection\.paint\(\);/,
  );
});

test("replaced client identities clear selection, media state, and member details", () => {
  const calls = [];
  const context = evaluateFunctions([
    "discardReplacedClientIdentity",
    "removeClientVoiceDecoders",
  ], {
    clearTalkingFor: id => calls.push(["talking", id]),
    treeSelection: { remove: key => calls.push(["selection", key]) },
    voiceDecoderStreamIds,
    voiceCodec: { removeDecoder: id => calls.push(["decoder", id]) },
    audio: { removeStream: id => calls.push(["stream", id]) },
    workspaceItem: { kind: "member", id: 42, uid: "old-client-uid" },
    workspaceDetail: { client: { id: 42, uid: "old-client-uid" } },
    selfDescriptionEditor: { target: { id: 42, uid: "old-client-uid" }, value: "private draft" },
    workspaceDepartedMember: null,
    workspaceDetailRequest: 7,
    workspaceDetailPending: true,
  });

  context.discardReplacedClientIdentity(
    { id: 42, uid: "old-client-uid" },
    { id: 42, uid: "new-client-uid" },
  );

  assert.deepEqual(calls, [
    ["talking", 42],
    ["selection", "m:42"],
    ["decoder", 42],
    ["decoder", 65578],
    ["stream", 42],
  ]);
  assert.equal(context.workspaceItem.kind, "member");
  assert.equal(context.workspaceItem.id, 42);
  assert.equal(context.workspaceItem.uid, "new-client-uid");
  assert.equal(context.workspaceDetail, null);
  assert.equal(context.selfDescriptionEditor, null);
  assert.equal(context.workspaceDepartedMember, null);
  assert.equal(context.workspaceDetailRequest, 8);
  assert.equal(context.workspaceDetailPending, false);
});

test("client update events replace same-CLID identities without merging stale fields", () => {
  const clientUpdated = extractCase("clientUpdated");
  assert.match(
    clientUpdated,
    /const previous = clientIdentityMatches\(candidate, msg\.client\) \? candidate : null;[\s\S]+?if \(candidate && !previous\) \{[\s\S]+?discardReplacedClientIdentity\(candidate, msg\.client\);[\s\S]+?\}[\s\S]+?if \(previous\) \{[\s\S]+?mergeClientFields\(previous, msg\.client\)[\s\S]+?\} else if \(index >= 0\) \{[\s\S]+?state\.clients\[index\] = updated;[\s\S]+?\} else \{[\s\S]+?state\.clients\.push\(updated\);[\s\S]+?\}/,
  );

  const clientGroupChanged = extractCase("clientGroupChanged");
  assert.match(
    clientGroupChanged,
    /const previous = clientIdentityMatches\(candidate, msg\.client\) \? candidate : null;[\s\S]+?if \(candidate && !previous\) \{[\s\S]+?discardReplacedClientIdentity\(candidate, msg\.client\);[\s\S]+?\}[\s\S]+?if \(previous\) \{[\s\S]+?mergeClientFields\(previous, msg\.client\)/,
  );
});

test("fixed list retains controls for a stable UID and replaces them when the same CLID is reused", () => {
  const removed = [];
  const refreshed = [];
  const appended = [];
  const wrappers = ["one", "two", "gone"].map((uid, index) => ({
    dataset: { clientId: String(index + 1), clientUid: uid },
    remove: () => removed.push(uid),
  }));
  const { renderClients } = evaluateFunctions(["renderClients"], {
    state: {
      selectedCid: "10",
      clients: [
        { cid: "10", id: 1, uid: "one", type: 0 },
        { cid: "10", id: 2, uid: "replacement", type: 0 },
      ],
    },
    el: { clientList: {
      querySelectorAll: () => wrappers,
      querySelector: () => null,
      append: wrapper => appended.push(wrapper.dataset.clientUid),
    } },
    audio: { setStreamVolumeDb() {}, setStreamMuted() {} },
    syncPrioritySpeakerAudio() {},
    playbackMemberAudio: () => ({ volumeDb: 0, muted: false }),
    compareWorkspaceMembers: (a, b) => a.id - b.id,
    createWorkspaceClientItem: client => ({ dataset: { clientUid: client.uid } }),
    refreshWorkspaceClientItem: wrapper => refreshed.push(wrapper.dataset.clientUid),
    treeSelection: { paint() {} },
    workspaceActions: { updateRecordingContext() {} },
  });
  renderClients();
  assert.deepEqual(removed, ["two", "gone"]);
  assert.deepEqual(refreshed, ["one"]);
  assert.deepEqual(appended, ["one", "replacement"]);
});

test("member snapshots leave the active nickname input attached", () => {
  const { refreshWorkspaceMemberNode } = evaluateFunctions(["refreshWorkspaceMemberNode"], {
    treeRename: { kind: "member", id: 42 },
    createWorkspaceMemberItem() { assert.fail("must preserve the active editor"); },
  });
  refreshWorkspaceMemberNode({ dataset: { renaming: "true" } }, { id: 42 }, false);
});

test("member pane refresh does not rebuild the independent details view", () => {
  const renderClients = extractFunction("renderClients");
  assert.doesNotMatch(renderClients, /renderWorkspaceItem\(\)/);
  assert.match(
    mainSource,
    /function setWorkspaceItem\([\s\S]+?renderWorkspaceItem\(\);/,
    "details must refresh at the selection boundary",
  );
});

test("member rename uses the row timer while private chat follows DOM dblclick", () => {
  assert.match(mainSource, /const CHANNEL_DOUBLE_CLICK_MS = 300;/);
  assert.match(mainSource, /memberExplicitClick = createExplicitClickController\(\{\s+delayMs: CHANNEL_DOUBLE_CLICK_MS,/);
  assert.match(mainSource, /workspaceMemberMatchesItem\(workspaceItem, self\)[\s\S]+?beginSelfNicknameEdit\(element, self\)/);
  const member = extractFunction("createWorkspaceMemberItem");
  assert.match(member, /memberExplicitClick\.click\(member, event\) === EXPLICIT_CLICK_KIND\.Double\) return;/);
  assert.match(member, /member\.addEventListener\("dblclick"[\s\S]+?!current\.isSelf[\s\S]+?workspaceActions\.openPrivateChat\(current\)/);
});

test("member and channel middle-click follow native mouse phases", () => {
  assert.match(
    mainSource,
    /member\.addEventListener\("mouseup", event => \{[\s\S]+?event\.button !== 1[\s\S]+?workspaceActions\.openConnection\(event, livePerson\(\)\);/,
  );
  assert.match(
    mainSource,
    /item\.addEventListener\("mousedown", event => \{[\s\S]+?event\.button !== 1[\s\S]+?workspaceActions\.openChannelFiles\(ch\);/,
  );
});

test("reused member rows resolve the latest client object at interaction time", () => {
  assert.match(
    mainSource,
    /const livePerson = \(\) => currentWorkspaceClient\(person\);/,
  );
  assert.match(
    mainSource,
    /bindWorkspaceMenu\(member, event => workspaceActions\.member\(event, livePerson\(\)\)\);/,
  );
  assert.doesNotMatch(
    mainSource,
    /bindWorkspaceMenu\(member, event => workspaceActions\.member\(event, person\)\);/,
  );
});

const ttlContext = evaluateFunctions(["removedChannelIsExpired"], {
  REMOVED_CHANNEL_CACHE_TTL_MS: 5000,
});
const removedChannelIsExpired = ttlContext.removedChannelIsExpired;

test("removed channel cache expires at five seconds", () => {
  const entry = { removedAt: 10_000 };
  assert.equal(removedChannelIsExpired(entry, 14_999), false);
  assert.equal(removedChannelIsExpired(entry, 15_000), true);
  assert.equal(removedChannelIsExpired({}, 15_000), true);
});

test("removed channel cache stores timestamped records and schedules cleanup", () => {
  assert.match(
    mainSource,
    /state\.removedChannels\.set\(String\(channelId\), \{\s+channel: \{ \.\.\.channel, isRemoved: true \},\s+removedAt,\s+\}\);/,
  );
  assert.match(
    mainSource,
    /scheduleRemovedChannelCleanup\(removedAt\);/,
  );
  assert.match(
    mainSource,
    /return state\.channels\.find\(channel => channel\.id === id\) \?\?\s+cachedRemovedChannel\(id\) \?\?\s+null;/,
  );
  assert.match(
    mainSource,
    /case "joined":\s+if \(!matchesChannelJoin\(msg\)\) break;\s+clearRemovedChannels\(\);/,
  );
});

const scrollContext = evaluateFunctions(["centeredTreeScrollTop"]);
const centeredTreeScrollTop = scrollContext.centeredTreeScrollTop;

test("temporary channel scroll target centers and clamps to the tree", () => {
  const centered = centeredTreeScrollTop({
    scrollTop: 200,
    rowTop: 800,
    rowHeight: 24,
    containerTop: 100,
    containerHeight: 500,
    scrollHeight: 1200,
  });
  assert.equal(centered, 662);
  assert.equal(centeredTreeScrollTop({
    scrollTop: 200,
    rowTop: 120,
    rowHeight: 24,
    containerTop: 100,
    containerHeight: 500,
    scrollHeight: 1200,
  }), 0);
  assert.equal(centeredTreeScrollTop({
    scrollTop: 600,
    rowTop: 1800,
    rowHeight: 24,
    containerTop: 100,
    containerHeight: 500,
    scrollHeight: 1200,
  }), 700);
});

test("temporary channel and forced self moves reveal after render with center focus", () => {
  assert.match(
    mainSource,
    /const shouldFocusSelf =\s+enteredPendingTempChannel \|\|[\s\S]{0,220}Number\(msg\.reasonID\) === 1[\s\S]{0,140}Number\(msg\.reasonID\) === 4[\s\S]{0,180}if \(shouldFocusSelf\) \{\s+scheduleSelfFocusAfterTreeRender\(msg\.cid\);\s+\}/,
  );
  assert.match(mainSource, /requestAnimationFrame\(\(\) => \{/);
  assert.match(
    mainSource,
    /const reduceMotion = window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches;/,
  );
  assert.match(
    mainSource,
    /block: "center",\s+duration: SELF_FOCUS_DURATION_MS,/,
  );
  assert.match(mainSource, /row\.focus\(\{ preventScroll: true \}\);/);
});
