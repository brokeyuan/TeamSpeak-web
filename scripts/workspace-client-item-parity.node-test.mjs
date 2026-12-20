import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const mainSource = await readFile(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);
const cssSource = await readFile(
  new URL("../public/css/workspace-actions.css", import.meta.url),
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

const memberItemBlock = extractFunction("createWorkspaceMemberItem");
const clientItemBlock = extractFunction("createWorkspaceClientItem");
const renderClientsBlock = extractFunction("renderClients");
const buildChannelTreeBlock = extractFunction("buildChannelTree");

test("channel tree and fixed client pane both construct the shared ClientItem", () => {
  assert.match(
    buildChannelTreeBlock,
    /const member = createWorkspaceMemberItem\(person, \{\s+compact,\s+renaming: memberRenaming,\s+\}\);/,
  );
  assert.match(
    clientItemBlock,
    /const member = createWorkspaceMemberItem\(client, \{\s+compact: workspacePreferences\.treeStyle === "compact",\s+\}\);/,
  );
  assert.match(clientItemBlock, /member\.classList\.add\("client-summary", "volume-expand-target"\);/);
});

test("the shared ClientItem keeps details, selection, keyboard, menu and drag behavior", () => {
  assert.match(memberItemBlock, /const treeKey = "m:" \+ person\.id;/);
  assert.match(memberItemBlock, /treeSelection\.bind\(member, treeKey\);/);
  assert.match(
    memberItemBlock,
    /bindWorkspaceMenu\(member, event => workspaceActions\.member\(event, livePerson\(\)\)\);/,
  );
  assert.match(
    memberItemBlock,
    /member\.addEventListener\("keydown", event => \{[\s\S]+?treeSelection\.click\(event, treeKey\);/,
  );
  assert.match(
    memberItemBlock,
    /member\.onclick = event => \{[\s\S]+?const current = livePerson\(\);[\s\S]+?showMemberDetails\(current\);[\s\S]+?workspaceActions\.openPrivateChat\(current\);/,
  );
  assert.match(
    memberItemBlock,
    /member\.addEventListener\("mouseup", event => \{[\s\S]+?workspaceActions\.openConnection\(event, livePerson\(\)\);/,
  );
});

test("right-pane rows retain an independent volume disclosure", () => {
  assert.match(
    clientItemBlock,
    /volumeToggle\.className = "client-volume-toggle";[\s\S]+?volumeToggle\.addEventListener\("click", event => \{[\s\S]+?event\.stopPropagation\(\);[\s\S]+?item\.classList\.toggle\("volume-open"\)/,
  );
  assert.match(
    cssSource,
    /#client-list \.client-volume-toggle \{\s+display: none;/s,
  );
  assert.match(
    cssSource,
    /@media \(max-width: 768px\) \{[\s\S]+?#client-list \.client-volume-toggle \{\s+display: inline-grid;/,
  );
});

test("right-pane refresh reuses keyed wrappers and never clears the list wholesale", () => {
  assert.doesNotMatch(renderClientsBlock, /innerHTML\s*=\s*""/);
  assert.match(
    renderClientsBlock,
    /const wrappers = new Map\([\s\S]+?wrapper\.dataset\.clientId/,
  );
  assert.match(
    renderClientsBlock,
    /const existing = wrappers\.get\(String\(client\.id\)\);[\s\S]+?const wrapper = existing \?\? createWorkspaceClientItem\(client\);[\s\S]+?if \(existing\) refreshWorkspaceClientItem\(wrapper, client\);/,
  );
  assert.match(
    renderClientsBlock,
    /if \(desiredUids\.get\(clientId\) === wrapper\.dataset\.clientUid\) continue;\s+wrapper\.remove\(\);\s+wrappers\.delete\(clientId\);/,
  );
});

test("client rows expose distinct active and selected highlight layers", () => {
  assert.match(
    cssSource,
    /#client-list \.client-summary\.tsv-active > \.tsv-item-highlight \{[\s\S]+?background: color-mix\(in srgb, var\(--site-secondary\) 14%, transparent\);/,
  );
  assert.match(
    cssSource,
    /#client-list \.client-summary\.tsv-selected > \.tsv-item-highlight \{[\s\S]+?background: color-mix\(in srgb, var\(--site-secondary\) 27%, transparent\);/,
  );
});

test("the shared constructor remains self-contained in main.js", () => {
  const context = {
    document: {
      createElement() {
        throw new Error("DOM construction is not expected in this source-parity test");
      },
    },
  };
  vm.runInNewContext(
    `${memberItemBlock}\nglobalThis.createWorkspaceMemberItem = createWorkspaceMemberItem;`,
    context,
  );
  assert.equal(typeof context.createWorkspaceMemberItem, "function");
});
