import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const sprite = await readFile(
  new URL("../public/ts-icons.svg", import.meta.url),
  "utf8",
);
const directoryJs = await readFile(
  new URL("../public/js/directory.js", import.meta.url),
  "utf8",
);
const directoryCss = await readFile(
  new URL("../public/css/directory.css", import.meta.url),
  "utf8",
);
const teamspeakCss = await readFile(
  new URL("../public/css/teamspeak.css", import.meta.url),
  "utf8",
);

function symbolBlock(id) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = sprite.match(
    new RegExp(`<symbol\\s+id="${escaped}"[^>]*>([\\s\\S]*?)</symbol>`),
  );
  return match?.[0] ?? "";
}

function cssRule(source, selector) {
  const marker = `${selector} {`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `Missing CSS rule ${selector}`);
  const end = source.indexOf("}", start);
  assert.notEqual(end, -1, `Unclosed CSS rule ${selector}`);
  return source.slice(start, end + 1).replace(/\s+/g, " ");
}

function assertDeclarations(rule, declarations) {
  for (const declaration of declarations) {
    assert.ok(
      rule.includes(declaration),
      `Expected ${declaration} in ${rule}`,
    );
  }
}

test("TS6 sidebar resource icons are bundled with their native view boxes", () => {
  const expectedViewBoxes = new Map([
    ["home", "0 0 22 22"],
    ["chats", "0 0 22 22"],
    ["contact_add", "0 0 22 22"],
    ["chat_contact", "0 0 23 23"],
    ["chat_contact_add", "0 0 22 22"],
    ["join_group_chat", "0 0 2160 2160"],
  ]);
  for (const [id, viewBox] of expectedViewBoxes) {
    const block = symbolBlock(id);
    assert.notEqual(block, "", `Missing sidebar icon ${id}`);
    assert.match(
      block,
      new RegExp(`viewBox="${viewBox}"`),
      `${id} must preserve the TS6 source view box`,
    );
  }
});

test("TS6 sidebar resource icons inherit the current menu color", () => {
  for (const id of ["home", "chats", "contact_add", "chat_contact",
    "chat_contact_add", "join_group_chat"]) {
    assert.match(
      symbolBlock(id),
      /currentColor/,
      `${id} must inherit its current color`,
    );
  }
});

test("sidebar sprite symbol identifiers remain unique", () => {
  const ids = [...sprite.matchAll(/<symbol\s+id="([^"]+)"/g)]
    .map(match => match[1]);
  assert.equal(
    new Set(ids).size,
    ids.length,
    "Duplicate symbol identifiers break SVG use references",
  );
});

test("resource groups preserve TS6 single and dual section tab structure", () => {
  assert.equal(
    [...directoryJs.matchAll(/tsv-extended-expander-click-area/g)].length,
    3,
    "Each of the three resource stacks needs one full-width expander area",
  );
  assert.equal(
    [...directoryJs.matchAll(/tsv-bar-item-title-container/g)].length,
    3,
    "Bookmarks and the native Contacts tab expose a visible title",
  );
  assert.equal(
    [...directoryJs.matchAll(
      /directory-resource-expander-ts tsv-tab-item ts-expander/g,
    )].length,
    3,
    "Each expander must retain the TSExpander and tab-item classes",
  );
  assert.equal(
    [...directoryJs.matchAll(/data-resource-count="/g)].length,
    4,
    "Each resource section must retain the native conditional badge slot",
  );

  const singleStackFragment = directoryJs.slice(
    directoryJs.indexOf('data-resource-section="bookmarks"'),
    directoryJs.indexOf('data-resource-stack="chat"'),
  );
  assert.match(
    singleStackFragment,
    /<\/span>",\s*'<span class="directory-resource-tab-title-wrap tsv-flex tsv-flex-center tsv-text-truncate">/,
    "The single-section title must sit outside the icon content block",
  );

  const dualStackFragment = directoryJs.slice(
    directoryJs.indexOf('data-resource-stack="chat"'),
    directoryJs.indexOf('data-resource-stack="rooms"'),
  );
  assert.match(
    dualStackFragment,
    /directory-resource-tab-title[^>]*data-resource-label="contacts"/,
    "The native Contacts tab exposes its section title",
  );
  assert.doesNotMatch(
    dualStackFragment,
    /directory-resource-tab-title[^>]*data-resource-label="history"/,
    "The History tab keeps its icon-only native form",
  );
  assert.match(dualStackFragment, /data-resource-accessible-label="contacts"/);
  assert.match(dualStackFragment, /data-resource-accessible-label="history"/);
});

test("resource tab CSS matches the TS6 sidebar geometry", () => {
  assert.doesNotMatch(
    directoryCss,
    /\.directory-resource-group \+ \.directory-resource-group\s*\{/,
    "Native resource groups have no extra adjacent-group margin",
  );

  const tabbar = cssRule(directoryCss, ".directory-resource-tabbar");
  assertDeclarations(tabbar, [
    "display: flex",
    "margin: var(--tsv-padding-v) 0 0",
    "padding: 0 var(--tsv-padding-h-small)",
    "background: transparent !important",
  ]);

  const tabbarBackground = cssRule(
    directoryCss,
    ".directory-resource-tabbar::before",
  );
  assertDeclarations(tabbarBackground, [
    "inset: 0 var(--tsv-padding-h-small)",
    "background: var(--tsv-bg)",
  ]);

  const firstTab = cssRule(
    directoryCss,
    ".directory-resource-tabbar > .directory-resource-tab:first-of-type",
  );
  assertDeclarations(firstTab, ["margin-left: 4px"]);

  const tab = cssRule(directoryCss, ".directory-resource-tab");
  assertDeclarations(tab, [
    "display: flex",
    "width: auto",
    "flex: 0 0 auto",
    "padding: 0 var(--tsv-padding-h-minimal)",
  ]);

  const icon = cssRule(directoryCss, ".directory-resource-tab-icon");
  assertDeclarations(icon, [
    "width: var(--tsv-icon-size)",
    "height: var(--tsv-icon-size)",
    "flex: 0 0 var(--tsv-icon-size)",
  ]);

  const title = cssRule(directoryCss, ".directory-resource-tab-title");
  assertDeclarations(title, [
    "margin-right: var(--tsv-padding-h-minimal)",
    "margin-left: var(--tsv-padding-h-minimal)",
    "font-size: var(--tsv-font-size-small)",
  ]);

  const activeTab = cssRule(
    directoryCss,
    ".directory-resource-tab.tsv-tab-item-active::before",
  );
  assertDeclarations(activeTab, [
    "top: var(--tsv-padding-v-minimal)",
    "bottom: var(--tsv-padding-v-minimal)",
    "background: var(--tsv-bg)",
  ]);

  const activeContent = cssRule(
    directoryCss,
    ".directory-resource-tab-content.active",
  );
  assertDeclarations(activeContent, [
    "background: var(--tsv-tab-item-active, linear-gradient(to bottom, var(--tsv-contrast-bg), var(--tsv-shaded-bg)))",
  ]);

  const lightActiveContent = cssRule(
    directoryCss,
    ':root[data-theme="light"] .directory-resource-tab-content.active',
  );
  assertDeclarations(lightActiveContent, [
    "background: var(--tsv-tab-item-active, linear-gradient(to bottom, #e5ebf9, var(--tsv-shaded-bg)))",
  ]);
});

test("resource expander CSS preserves the full click area and native chevron", () => {
  const expander = cssRule(directoryCss, ".directory-resource-expander");
  assertDeclarations(expander, [
    "display: flex",
    "width: auto",
    "flex: 1 1 auto",
    "padding: 0",
    "background: transparent",
  ]);

  const expanderInner = cssRule(
    directoryCss,
    ".directory-resource-expander-ts.tsv-tab-item.ts-expander",
  );
  assertDeclarations(expanderInner, [
    "display: flex",
    "min-height: var(--tsv-icon-size-small)",
    "justify-content: space-between",
    "margin: var(--tsv-padding-v-small) var(--tsv-padding-h-small) var(--tsv-padding-v-small) var(--tsv-padding-h-minimal)",
    "padding: 0 var(--tsv-padding-h-minimal)",
    "position: relative",
  ]);

  const chevron = cssRule(
    directoryCss,
    ".directory-resource-expander .ts-expander-chevron",
  );
  assertDeclarations(chevron, [
    "position: absolute",
    "right: 0",
    "width: var(--tsv-icon-size)",
    "height: var(--tsv-icon-size)",
    "--tsv-icon-base: currentColor",
  ]);
});

test("server and member rows keep native status glyphs without address metadata", () => {
  assert.doesNotMatch(directoryJs, /addressNode\.className = "directory-server-meta/);
  assert.doesNotMatch(directoryJs, /textNode\.append\(nameNode, addressNode\)/);
  assert.match(directoryJs, /status\.className = "directory-server-status"/);
  assert.match(directoryJs, /inputMuted \? "audio_input_muted" : "audio_input"/);
  assert.match(directoryJs, /outputMuted \? "audio_output_muted" : "audio_output"/);
  assert.match(directoryJs, /clientAvatarUrl\(client\)/);
  assert.match(directoryJs, /className = "directory-member-avatar"/);
  assert.match(directoryJs, /className = "directory-member-status"/);

  assertDeclarations(cssRule(directoryCss, ".directory-server-name"), [
    "font-size: 15px",
    "font-weight: 450",
    "line-height: 20px",
  ]);
  assertDeclarations(cssRule(directoryCss, ".directory-server-item > .tsv-item-highlight"), [
    "inset: 2px 10px",
    "background: var(--tsv-deviant-bg)",
    "border-radius: 8px",
  ]);
  assertDeclarations(cssRule(directoryCss, ".directory-server-status"), [
    "height: 22px",
    "padding: 0 5px",
    "background: var(--tsv-bg)",
    "border-radius: 100px",
  ]);
  assertDeclarations(cssRule(directoryCss, ".directory-scroll"), [
    "padding: 0 0 8px 0",
    "scrollbar-width: auto",
    "scrollbar-color: auto",
  ]);
  assertDeclarations(
    cssRule(directoryCss, ".directory-scroll::-webkit-scrollbar-thumb"),
    [
      "background: var(--tsv-scrollbar-bg, #b3b3b3)",
      "border-radius: 8px",
    ],
  );
  assertDeclarations(cssRule(directoryCss, ".directory-member-avatar img"), [
    "width: 22px",
    "height: 22px",
    "border-radius: 50%",
    "object-fit: cover",
  ]);
  assertDeclarations(cssRule(directoryCss, ".directory-empty"), [
    "background: transparent",
  ]);
  assertDeclarations(cssRule(directoryCss, ".directory-resource-empty-state"), [
    "background: transparent",
  ]);
  assert.match(
    teamspeakCss,
    /\.server-directory \.directory-panel\s*\{\s*background:\s*linear-gradient\(to bottom, var\(--navbar\) 63px, var\(--sidebar\) 423px\)/,
  );
});

test("native sidebar server rows use close actions and remove history entries", () => {
  assert.match(directoryJs, /function removeServer\(entry\)/);
  assert.match(directoryJs, /writeServerHistory\(next\);\s*render\(\);/);
  const history = directoryJs.slice(directoryJs.indexOf("function addServer(entry)"), directoryJs.indexOf("function addSessionServer("));
  assert.doesNotMatch(history, /data-native-sidebar|dblclick|directory-server-audio/);
  assert.match(history, /serverButton\("directory-server-connect", .*"resume", resume\)/);
  assert.match(history, /current \? safeCall\(disconnectServer\) : removeServer\(entry\)/);
  assert.match(directoryJs, /if \(multiple\) appendSessionAudio\(status, session\)/);
  assert.match(directoryJs, /filter\(session => session.connected\)\.length > 1/);
});
