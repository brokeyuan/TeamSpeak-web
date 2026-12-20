import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);

function extractFunction(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} must remain available in main.js`);

  let parentheses = 0;
  let bodyStart = -1;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (character === "(") parentheses += 1;
    if (character === ")") parentheses -= 1;
    if (parentheses === 0 && character === "{") {
      bodyStart = index;
      break;
    }
  }
  assert.notEqual(bodyStart, -1, `${name} must have a function body`);

  let braces = 0;
  for (let index = bodyStart; index < source.length; index += 1) {
    const character = source[index];
    if (character === "{") braces += 1;
    if (character === "}") braces -= 1;
    if (braces === 0) return source.slice(start, index + 1);
  }
  assert.fail(`${name} function body must be balanced`);
}

function row(key, classes = []) {
  const values = new Set(classes);
  return {
    dataset: {
      treeKey: key,
      ...(key.startsWith("c:") ? { cid: key.slice(2) } : {}),
    },
    attributes: new Map(),
    classList: {
      contains(name) {
        return values.has(name);
      },
      toggle(name, force) {
        if (force) values.add(name);
        else values.delete(name);
      },
    },
    setAttribute(name, value) {
      this.attributes.set(name, value);
    },
    removeAttribute(name) {
      this.attributes.delete(name);
    },
  };
}

function rowState(value) {
  return {
    selected: value.classList.contains("selected"),
    tsvSelected: value.classList.contains("tsv-selected"),
    tsvActive: value.classList.contains("tsv-active"),
    current: value.classList.contains("is-current"),
    ariaCurrent: value.attributes.get("aria-current") ?? null,
  };
}

const updateChannelRow = new Function(
  "workspaceItem",
  "state",
  "pendingJoinCid",
  `${extractFunction("updateChannelRow")}
  return updateChannelRow;`,
);

const syncWorkspaceSelectionState = new Function(
  "el",
  "treeSelection",
  "state",
  "workspaceItem",
  "refreshQuickWhisper",
  `${extractFunction("syncWorkspaceSelectionState")}
  return syncWorkspaceSelectionState;`,
);

function createInitialChannelSelector(cid = "7") {
  const events = [];
  const state = {
    connected: true,
    cid,
    selectedCid: cid,
    channels: [{ id: "7" }, { id: "9" }],
    clients: [],
  };
  let desktopDetail = "";
  const selector = new Function(
    "state",
    "isMobileLayout",
    "setWorkspaceItem",
    "renderActiveWorkspaceTitle",
    "updateJoinButton",
    "showDesktopDetail",
    `
    let initialChannelSelectionPending;
    ${extractFunction("showMain").match(/initialChannelSelectionPending = [^;]+;/)[0]}
    ${extractFunction("selectInitialCurrentChannel")}
    return {
      select: selectInitialCurrentChannel,
      pending: () => initialChannelSelectionPending,
    };
    `,
  )(
    state,
    () => false,
    target => {
      events.push(["item", target.kind, target.id]);
      return true;
    },
    () => events.push(["title"]),
    () => events.push(["join"]),
    panel => {
      desktopDetail = panel;
      events.push(["detail", panel]);
    },
  );
  return {
    state,
    events,
    select: selector.select,
    pending: selector.pending,
    desktopDetail: () => desktopDetail,
    clear: () => selector.select(),
  };
}

test("channel selection and current voice channel are independent states", () => {
  const channel = row("c:7");
  const update = updateChannelRow(
    { kind: "member", id: "42" },
    { cid: "7", selectedCid: "7" },
    null,
  );

  update(channel);

  assert.deepEqual(rowState(channel), {
    selected: true,
    tsvSelected: false,
    tsvActive: false,
    current: true,
    ariaCurrent: "location",
  });
});

test("details-active and tree-multi-selected are projected separately", () => {
  const channel = row("c:7", ["tree-multi-selected"]);
  const update = updateChannelRow(
    { kind: "channel", id: "7" },
    { cid: "9", selectedCid: "7" },
    null,
  );

  update(channel);

  assert.deepEqual(rowState(channel), {
    selected: true,
    tsvSelected: true,
    tsvActive: true,
    current: false,
    ariaCurrent: null,
  });
});

test("selection synchronization updates both the tree and fixed client pane", () => {
  const treeChannel = row("c:7", ["selected"]);
  const treeMember = row("m:42");
  const fixedMember = row("m:42");
  const fixedOther = row("m:43");
  let whisperRefreshes = 0;
  const sync = syncWorkspaceSelectionState(
    {
      channelTree: { querySelectorAll: () => [treeChannel, treeMember] },
      clientList: { querySelectorAll: () => [fixedMember, fixedOther] },
    },
    { memberIds: () => [42] },
    { cid: "7" },
    { kind: "member", id: "42" },
    () => whisperRefreshes++,
  );

  sync();

  assert.equal(whisperRefreshes, 1);
  assert.equal(treeChannel.classList.contains("is-current"), true);
  assert.equal(treeChannel.attributes.get("aria-current"), "location");
  assert.equal(treeMember.classList.contains("tsv-selected"), true);
  assert.equal(treeMember.classList.contains("tsv-active"), true);
  assert.equal(fixedMember.classList.contains("tsv-selected"), true);
  assert.equal(fixedMember.classList.contains("tsv-active"), true);
  assert.equal(fixedOther.classList.contains("tsv-selected"), false);
  assert.equal(fixedOther.classList.contains("tsv-active"), false);
  assert.equal(fixedMember.classList.contains("is-current"), false);
  assert.equal(fixedMember.attributes.has("aria-current"), false);
});

test("selection mutations synchronize every workspace surface", () => {
  assert.match(
    source,
    /treeSelection\.paint = \(\) => \{\s+paintTreeSelection\(\);\s+syncWorkspaceSelectionState\(\);\s+\};/,
  );
  assert.match(
    source,
    /treeSelection\.click = \(event, key\) => \{\s+const handled = clickTreeSelection\(event, key\);\s+syncWorkspaceSelectionState\(\);/,
  );
  assert.match(
    source,
    /treeSelection\.clear = options => \{\s+clearTreeSelection\(options\);\s+syncWorkspaceSelectionState\(\);\s+\};/,
  );
  assert.match(source, /treeSelection\.clear\(\{ resetAnchor: true \}\);\s+treeSelection\.endDrag\(\);/);
  assert.match(source, /hasActiveMemberDetail: \(\) => workspaceItem\?\.kind === "member"/);
});

test("initial connection selects the current channel once and opens desktop chat", () => {
  const harness = createInitialChannelSelector();

  assert.equal(harness.select(), true);
  assert.equal(harness.pending(), false);
  assert.equal(harness.state.selectedCid, "7");
  assert.equal(harness.desktopDetail(), "chat-panel");
  assert.deepEqual(harness.events, [
    ["item", "channel", "7"],
    ["title"],
    ["join"],
    ["detail", "chat-panel"],
  ]);

  harness.state.cid = "9";
  harness.state.selectedCid = "9";
  assert.equal(harness.select(), false);
  assert.equal(harness.state.selectedCid, "9");
});

test("initial channel selection waits for a valid channel snapshot", () => {
  const harness = createInitialChannelSelector();
  harness.state.cid = "99";
  harness.state.selectedCid = "7";

  assert.equal(harness.select(), false);
  assert.equal(harness.pending(), true);
  assert.equal(harness.state.selectedCid, "7");
  assert.deepEqual(harness.events, []);
});

test("placeholder channel at connect waits for both the self channel and the tree", () => {
  for (const first of ["channels", "cid"]) {
    const harness = createInitialChannelSelector("0");
    harness.state.channels = [];
    assert.equal(harness.select(), false);
    if (first === "channels") harness.state.channels = [{ id: "7" }];
    else harness.state.cid = "7";
    assert.equal(harness.select(), false);
    assert.equal(harness.pending(), true);
    harness.state.cid = "7";
    harness.state.channels = [{ id: "7" }];
    assert.equal(harness.select(), true);
    assert.equal(harness.state.selectedCid, "7");
    assert.equal(harness.desktopDetail(), "chat-panel");
    assert.equal(harness.select(), false);
  }
});

test("explicit selection and disconnect clear pending initial channel selection", () => {
  assert.match(extractFunction("showMain"), /selectInitialCurrentChannel\(\);/);
  assert.match(source, /function selectChannel\(cid\) \{\s+initialChannelSelectionPending = false;/);
  assert.match(source, /function setWorkspaceItem\(target, loadDetails = false, refresh = false\) \{\s+if \(!target\?\.id\) return;\s+initialChannelSelectionPending = false;/);
  assert.match(source, /function selectDefaultDetailItem\(\) \{\s+initialChannelSelectionPending = false;/);
  assert.match(
    source,
    /workspaceItem = null;\s+initialChannelSelectionPending = false;\s+workspaceDetail = null;/,
  );
  assert.match(
    source,
    /case "channels":[\s\S]*?state\.channels = msg\.channels;\s+selectInitialCurrentChannel\(\);/,
  );
  assert.match(
    source,
    /if \(initialChannelSelectionPending\) selectInitialCurrentChannel\(\);/,
  );
});
