import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { appendChatMarkdown } from "../public/js/chat-tools.js";

const [source, css, shellCss, indexHtml] = await Promise.all([
  readFile(new URL("../public/js/chat-tools.js", import.meta.url), "utf8"),
  readFile(new URL("../public/css/chat-tools.css", import.meta.url), "utf8"),
  readFile(new URL("../public/css/client-shell.css", import.meta.url), "utf8"),
  readFile(new URL("../public/index.html", import.meta.url), "utf8"),
]);

class FakeNode {
  constructor(ownerDocument, tagName, text = "") {
    this.ownerDocument = ownerDocument;
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.className = "";
    this.dataset = {};
    this.attributes = new Map();
    this._text = text;
  }

  get textContent() {
    return this._text + this.children.map(child => child.textContent).join("");
  }

  set textContent(value) {
    this._text = String(value);
    this.children = [];
  }

  append(...nodes) {
    this.children.push(...nodes);
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
}

class FakeDocument {
  constructor() {
    this.documentElement = { dataset: { language: "en" } };
  }

  createElement(tagName) {
    return new FakeNode(this, tagName);
  }

  createTextNode(text) {
    return new FakeNode(this, "#text", text);
  }
}

function flattenNodes(root) {
  const result = [];
  const visit = (node) => {
    result.push(node);
    for (const child of node.children) visit(child);
  };
  visit(root);
  return result;
}

test("chat toolbar keeps the native primary action order and menu mappings", () => {
  const primaryStart = source.indexOf("const primaryActions = [");
  const primaryEnd = source.indexOf("const controls = new Map();", primaryStart);
  assert.ok(primaryStart >= 0 && primaryEnd > primaryStart);
  const primaryBlock = source.slice(primaryStart, primaryEnd);
  assert.deepEqual(
    Array.from(primaryBlock.matchAll(/\{ id: "([^"]+)"/g), match => match[1]),
    ["bold", "italic", "strike", "underline", "link", "quote", "inlineCode", "list", "spoiler", "heading"],
  );
  assert.match(primaryBlock, /id: "list", commandId: "ul",[^\n]*menu: "list", chevron: true/);
  assert.match(primaryBlock, /id: "spoiler", commandId: "spoiler",[^\n]*menu: "spoiler", chevron: true/);
  assert.match(primaryBlock, /id: "heading", commandId: "setext",[^\n]*menu: "heading", chevron: true/);

  assert.match(source, /const LIST_ACTIONS[\s\S]*commandId: "ul"[\s\S]*commandId: "ol"[\s\S]*commandId: "task"/);
  assert.match(source, /const TEXT_EFFECT_ACTIONS[\s\S]*commandId: "spoiler"[\s\S]*commandId: "highlight"[\s\S]*commandId: "sup"[\s\S]*commandId: "sub"/);
  assert.match(source, /const HEADING_ACTIONS[\s\S]*commandId: "h1"[\s\S]*commandId: "h6"/);
  assert.match(source, /id: "more",[\s\S]*showLabel: true,[\s\S]*chevron: true/);
  assert.match(source, /more: "Others"/);
});

test("chat toolbar loads native TS6 icon SVGs and keeps emoji in the compose row", () => {
  assert.match(source, /const loadToolbarIcons = \(\) => \{\s*void loadNativeSlashCommands\(\)\.then/);
  assert.match(source, /commandSvgIcon\(documentRef, byId\.get\(commandId\)\?\.icon\?\.markup\)/);
  assert.match(source, /loadToolbarIcons\(\);\s*return controller;/);

  const composeStart = source.indexOf("form.insertBefore(toolbar, input);");
  const composeEnd = source.indexOf("const loadToolbarIcons", composeStart);
  assert.ok(composeStart >= 0 && composeEnd > composeStart);
  const mountBlock = source.slice(composeStart, composeEnd);
  assert.match(
    mountBlock,
    /compose\.append\(autocomplete\);\s*compose\.append\(input\);\s*compose\.append\(emojiTrigger\);\s*if \(submitButton\) compose\.append\(submitButton\);/,
  );
  assert.match(
    mountBlock,
    /form\.append\(emojiPanel, listPanel, spoilerPanel, headingPanel, morePanel, linkPanel\)/,
  );
  assert.match(source, /emojiTrigger\.dataset\.chatToolAction = "emoji"/);
  assert.match(source, /if \(submitButton\) compose\.append\(submitButton\)/);
  assert.doesNotMatch(source, /prefixCurrentLine|emojiControl|moreTitle|moreItems/);
});

test("chat toolbar popovers share form-level click, keyboard, outside and cleanup handling", () => {
  assert.match(source, /form\.addEventListener\("click", onFormToolbarClick\)/);
  assert.match(source, /form\.addEventListener\("keydown", onPopoverKeydown\)/);
  assert.match(source, /form\.removeEventListener\("click", onFormToolbarClick\)/);
  assert.match(source, /form\.removeEventListener\("keydown", onPopoverKeydown\)/);
  assert.match(source, /!toolbar\.contains\(event\.target\)[\s\S]{0,120}!openBinding\.panel\.contains\(event\.target\)/);
  assert.match(source, /for \(const menu of menuPanels\.values\(\)\)/);
  assert.match(source, /item\.label\.textContent = labels\[actionId\]/);
});

test("chat formatting actions support native lists, text effects, headings and blocks", () => {
  assert.match(
    source,
    /if \(clicked\.closest\("\.ts-chat-tools-popover"\)\) \{[\s\S]*\} else if \(!toolbar\.contains\(clicked\)\) \{[\s\S]*\} else if \(popoverTriggerActions\.has\(actionId\)\) \{[\s\S]*return;/,
  );
  assert.match(source, /highlight: \["==", "=="\],\s*superscript: \["\^", "\^"\],\s*subscript: \["~", "~"\]/);
  assert.match(source, /actionId === "orderedList"[\s\S]*"1\. "/);
  assert.match(source, /actionId === "taskList"[\s\S]*"- \[ \] "/);
  assert.match(source, /actionId\?\.startsWith\("heading"\)[\s\S]*"#"\.repeat\(level\)/);
  assert.match(source, /actionId === "table"[\s\S]*\| Column 1 \| Column 2 \|/);
  assert.match(source, /actionId === "horizontalRule"[\s\S]*insertStandaloneBlock\(input, selection, "---"\)/);
});

test("chat toolbar CSS matches the native two-row dark and light reference geometry", () => {
  assert.match(css, /\.chat-form\.chat-tools-mounted \{[\s\S]*padding: 10px;/);
  assert.match(css, /--ts-chat-tools-surface: #222a3c;/);
  assert.match(css, /--ts-chat-tools-compose-bg: #2b3346;/);
  assert.match(css, /--ts-chat-tools-border: #697a97;/);
  assert.match(css, /--ts-chat-tools-separator: #1d1f20;/);
  assert.match(css, /height: 31px;\s*min-height: 31px;/);
  assert.match(css, /min-height: 36px;/);
  assert.match(css, /grid-template-columns: minmax\(0, 1fr\) 30px 32px;/);
  assert.match(
    css,
    /:root\[data-theme="light"\] \.chat-form\.chat-tools-mounted \{[\s\S]*--ts-chat-tools-surface: #ebebeb;[\s\S]*--ts-chat-tools-compose-bg: #f5f5f5;[\s\S]*--ts-chat-tools-border: #a4bae0;[\s\S]*--ts-chat-tools-separator: #bdbdbd;/,
  );
  assert.match(css, /\.ts-chat-tools-native-icon \.tsv-icon-base-fill[\s\S]*fill: currentColor;/);
  assert.match(css, /\.ts-chat-tools-native-icon \.tsv-icon-subtitle-fill\s*\{\s*fill: var\(--tsv-font-subtitle-color\);/);
  assert.match(css, /@media \(max-width: 520px\)[\s\S]*\.ts-chat-tools-more-button/);
  assert.match(css, /@media \(max-width: 360px\)[\s\S]*\.ts-chat-tools-more-label[\s\S]*display: none;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);

  assert.doesNotMatch(shellCss, /#chat-form \.ts-chat-input-edit-toolbar \{[^}]*background: var\(--panel\)/);
  assert.doesNotMatch(shellCss, /#chat-form \.ts-chat-tools-compose \{[^}]*background: var\(--input\)/);
});

test("existing search and send controls remain intact in index.html", () => {
  assert.match(indexHtml, /<form id="chat-form" class="chat-form" novalidate>/);
  assert.match(indexHtml, /id="chat-input"[^>]*rows="1"/);
  assert.match(indexHtml, /<button id="chat-send-btn" type="submit" class="shell-button"/);
  assert.match(indexHtml, /id="chat-search-overlay"/);
  assert.match(indexHtml, /id="chat-search-workspace"/);
});

test("chat markdown renders the native inline text effects added by toolbar menus", () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  appendChatMarkdown(
    target,
    ["**bold**", "*italic*", "~~strike~~", "++under++", "`code`", "||spoiler||", "==highlight==", "^up^", "~down~"].join(" "),
    { language: "en" },
  );
  const nodes = flattenNodes(target);
  const byTag = tagName => nodes.find(node => node.tagName === tagName);

  assert.equal(byTag("STRONG")?.textContent, "bold");
  assert.equal(byTag("EM")?.textContent, "italic");
  assert.equal(byTag("S")?.textContent, "strike");
  assert.equal(byTag("U")?.textContent, "under");
  assert.equal(byTag("CODE")?.textContent, "code");
  assert.equal(nodes.find(node => node.className === "ts-chat-markdown-spoiler")?.textContent, "spoiler");
  assert.equal(nodes.find(node => node.className === "ts-chat-markdown-highlight")?.textContent, "highlight");
  assert.equal(byTag("SUP")?.textContent, "up");
  assert.equal(byTag("SUB")?.textContent, "down");
});
