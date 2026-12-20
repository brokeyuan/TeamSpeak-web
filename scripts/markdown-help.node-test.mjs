import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import {
  createMarkdownMermaid,
  MARKDOWN_HELP_SYNTAX_IDS,
  MarkdownMermaidScheduler,
  markdownHelpCopy,
  markdownHelpSyntax,
  markdownMermaidComplexity,
  normalizeIgnoredUsers,
  renderMarkdownHelpMarkdown,
  renderMarkdownHelpPage,
  renderParsedText,
} from "../public/js/markdown-help.js";

const EXPECTED_SYNTAX_IDS = [
  "heading",
  "setext_heading",
  "emphasis_italic",
  "strong_bold",
  "strikethrough",
  "underline",
  "highlight",
  "superscript",
  "subscript",
  "inline_code",
  "inline_math",
  "link",
  "reference_link",
  "link_reference_definition",
  "sized_image_pipe",
  "sized_image_equals",
  "autolink",
  "plain_url",
  "blockquote",
  "callout",
  "unordered_list",
  "ordered_list",
  "task_list_item",
  "fenced_code_block",
  "indented_code_block",
  "fenced_math_block",
  "mermaid_diagram",
  "table",
  "thematic_break",
  "details_summary",
  "align",
  "footnote_reference",
  "footnote_definition",
  "spoiler",
  "escape_sequence",
  "html_entity",
  "emoji",
];

class FakeElement {
  constructor(ownerDocument, tagName, namespaceURI = "http://www.w3.org/1999/xhtml") {
    this.ownerDocument = ownerDocument;
    this.tagName = tagName.toUpperCase();
    this.namespaceURI = namespaceURI;
    this.children = [];
    this.dataset = {};
    this.attributes = new Map();
    this.className = "";
    this._textContent = "";
    this.innerHTML = "";
    this.listeners = new Map();
  }

  get textContent() {
    return this._textContent + this.children
      .map(child => child.textContent ?? child.nodeValue ?? "")
      .join("");
  }

  set textContent(value) {
    this._textContent = String(value);
  }

  append(...children) {
    for (const child of children) child.parentNode = this;
    this.children.push(...children);
  }

  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter(child => child !== this);
    this.parentNode = null;
  }

  replaceChildren(...children) {
    for (const child of children) child.parentNode = this;
    this.children = [...children];
    this._textContent = "";
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === "class") this.className = String(value);
  }

  hasAttribute(name) {
    return this.attributes.has(name);
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  toggleAttribute(name) {
    if (this.attributes.has(name)) {
      this.attributes.delete(name);
      return false;
    }
    this.attributes.set(name, "");
    return true;
  }

  closest(selector) {
    if (selector === ".md-spoiler" && this.className.split(/\s+/).includes("md-spoiler")) return this;
    return this.parentNode?.closest?.(selector) ?? null;
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  dispatchEvent(event) {
    for (const listener of this.listeners.get(event.type) ?? []) listener(event);
  }

  contains(candidate) {
    return candidate === this || this.children.some(child => child.contains?.(candidate) ?? false);
  }
}

class FakeText {
  constructor(textContent) {
    this.children = [];
    this.nodeValue = textContent;
    this.textContent = textContent;
  }
}

class FakeDocument {
  constructor() {
    this.documentElement = {
      dataset: {
        language: "zh",
      },
    };
  }

  createElement(tagName) {
    return new FakeElement(this, tagName);
  }

  createElementNS(namespaceURI, tagName) {
    return new FakeElement(this, tagName, namespaceURI);
  }

  createTextNode(textContent) {
    return new FakeText(String(textContent));
  }
}

function descendants(node) {
  return node.children
    .filter(child => child instanceof FakeElement)
    .flatMap(child => [
      child,
      ...descendants(child),
    ]);
}

async function settleEvents() {
  for (let index = 0; index < 16; index += 1) await Promise.resolve();
}

function findDescendant(node, className) {
  return descendants(node).find(candidate =>
    candidate.className.split(/\s+/).includes(className));
}

test("Markdown help keeps the original TS6 syntax order", () => {
  assert.deepEqual(MARKDOWN_HELP_SYNTAX_IDS, EXPECTED_SYNTAX_IDS);
  assert.equal(MARKDOWN_HELP_SYNTAX_IDS.length, 37);
  assert.equal(MARKDOWN_HELP_SYNTAX_IDS.includes("image"), false);
});

test("Markdown help includes complete English and Simplified Chinese copy", () => {
  for (const language of ["en", "zh"]) {
    const pack = markdownHelpCopy(language);
    assert.equal(pack.entries.length, 37);
    assert.deepEqual(pack.entries.map(entry => entry.id), EXPECTED_SYNTAX_IDS);
    assert.ok(pack.title);
    assert.ok(pack.introTitle);
    assert.ok(pack.introBody);
    assert.ok(pack.syntaxTitle);
    assert.ok(pack.syntaxLabel);
    assert.ok(pack.exampleLabel);
    for (const entry of pack.entries) {
      assert.ok(entry.name, `${language}:${entry.id}:name`);
      assert.ok(entry.syntax, `${language}:${entry.id}:syntax`);
      assert.ok(entry.example, `${language}:${entry.id}:example`);
    }
  }

  assert.equal(markdownHelpCopy("zh").title, "Markdown 帮助");
  assert.equal(markdownHelpCopy("zh").introTitle, "聊天 Markdown 方言");
  assert.equal(markdownHelpCopy("zh").syntaxTitle, "支持的语法参考");
  assert.equal(markdownHelpCopy("en").entries.find(entry => entry.id === "inline_math").notes, "Rendered with KaTeX.");
});

test("Markdown syntax copy uses the selected language", () => {
  assert.match(markdownHelpSyntax("en", "emoji"), /:thumbsup:/);
  assert.match(markdownHelpSyntax("zh", "heading"), /^#/);
  assert.equal(markdownHelpSyntax("en", "missing"), "");
});

test("Markdown help page starts directly at the original ModeInfo workspace", () => {
  const documentRef = new FakeDocument();
  const root = documentRef.createElement("section");
  let renderedExamples = 0;
  const page = renderMarkdownHelpPage(root, "zh", (target, text) => {
    target.textContent = text;
    renderedExamples += 1;
  });
  const nodes = descendants(page);

  assert.equal(root.children.length, 1);
  assert.equal(nodes.filter(node => node.className === "ts-chat-markdown-help-card").length, 37);
  assert.equal(nodes.filter(node => Object.hasOwn(node.dataset, "markdownCopyId")).length, 37);
  assert.equal(nodes.some(node => node.className === "settings-mode-page-header"), false);
  assert.equal(nodes.some(node => node.className === "settings-mode-page-back"), false);
  assert.equal(page.attributes.get("aria-label"), "Markdown 帮助");
  assert.equal(
    nodes.filter(node => node.className === "title" && node.textContent === "聊天 Markdown 方言").length,
    1,
  );
  assert.equal(
    nodes.filter(node => node.className === "title" && node.textContent === "支持的语法参考").length,
    1,
  );
  assert.equal(renderedExamples, 38);
});

test("Markdown help renders headings, paragraphs, nested lists, quotes, code and tables", () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  renderMarkdownHelpMarkdown(target, [
    "# Main Title",
    "Paragraph with **bold**, *italic* and [docs](https://teamspeak.com).",
    "- First item",
    "  - Nested item",
    "- [x] Finished task",
    "> Quoted **text**.",
    "```javascript",
    "const x = 42;",
    "```",
    "| Name | Role |",
    "| :--- | ---: |",
    "| Alice | Admin |",
    "---",
  ].join("\n"), { language: "en", links: true });

  const nodes = descendants(target);
  assert.equal(nodes.find(node => node.tagName === "H1")?.children[0]?.textContent, "Main Title");
  assert.equal(nodes.filter(node => node.tagName === "P").length, 5);
  assert.equal(
    nodes.filter(node => node.tagName === "LI" && node.children.some(child => child.tagName === "P")).length,
    3,
  );
  assert.equal(
    nodes
      .filter(node => node.tagName === "LI")
      .flatMap(node => node.children.filter(child => child.tagName === "P"))
      .every(node => node.parentNode?.tagName === "LI"),
    true,
  );
  assert.equal(nodes.some(node => node.tagName === "STRONG"), true);
  assert.equal(nodes.some(node => node.tagName === "EM"), true);
  assert.equal(nodes.some(node => node.tagName === "A" && node.attributes.get("href") === "https://teamspeak.com"), true);
  assert.equal(nodes.filter(node => node.tagName === "UL").length, 2);
  assert.equal(nodes.filter(node => node.tagName === "LI").length, 3);
  assert.equal(
    nodes.find(node => node.className === "ts-checkbox inline")?.attributes.get("data-checked"),
    "true",
  );
  assert.equal(nodes.some(node => node.tagName === "BLOCKQUOTE"), true);
  assert.equal(
    nodes.find(node => node.tagName === "PRE")?.children[0]?.className,
    "language-javascript cm-highlighted",
  );
  assert.equal(nodes.some(node => node.tagName === "TABLE"), true);
  assert.equal(nodes.find(node => node.tagName === "TD")?.attributes.has("data-align"), false);
  assert.equal(nodes.filter(node => node.tagName === "TD")[1]?.attributes.has("data-align"), false);
  assert.equal(nodes.some(node => node.tagName === "TH" || node.tagName === "THEAD" || node.tagName === "TBODY"), false);
  assert.equal(nodes.some(node => node.tagName === "HR"), true);
});

test("Markdown help preserves zero, one, two and three blank paragraphs between blocks", () => {
  const documentRef = new FakeDocument();
  for (const blankCount of [0, 1, 2, 3]) {
    const target = documentRef.createElement("div");
    renderMarkdownHelpMarkdown(target, [
      "First paragraph.",
      ...Array.from({ length: blankCount }, () => ""),
      "Second paragraph.",
    ].join("\n"), { language: "en", links: true });

    const emptyParagraphs = descendants(target).filter(
      node => node.className === "ts-chat-markdown-paragraph ts-chat-markdown-empty-paragraph",
    );
    assert.equal(emptyParagraphs.length, blankCount);
    assert.equal(emptyParagraphs.every(paragraph => paragraph.children[0]?.tagName === "BR"), true);
  }
});

test("Markdown renderer can suppress empty paragraphs for regular chat content", () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  renderMarkdownHelpMarkdown(target, [
    "First paragraph.",
    "",
    "",
    "Second paragraph.",
  ].join("\n"), {
    language: "en",
    links: true,
    preserveEmptyParagraphs: false,
  });

  assert.equal(
    descendants(target).some(
      node => node.className === "ts-chat-markdown-paragraph ts-chat-markdown-empty-paragraph",
    ),
    false,
  );
});

test("Markdown help styles list paragraphs as the original inline 19.239583px rows", () => {
  const stylesheet = fs.readFileSync(
    new URL("../public/css/markdown-help.css", import.meta.url),
    "utf8",
  );

  assert.match(
    stylesheet,
    /\.ts-chat-markdown-help \.ts-card-setting-container li > p \{\s*display: inline;/,
  );
  assert.match(
    stylesheet,
    /\.settings-markdown-help-intro li > p \{\s*line-height: 19\.239583px;/,
  );
});

test("Mermaid complexity uses the native threshold and cache defaults", () => {
  const scheduler = new MarkdownMermaidScheduler({
    render: () => ({ svg: "<svg></svg>" }),
  });
  const simple = Array.from({ length: 1999 }, () => "node").join("\n");
  const complex = `${simple}\nnode`;

  assert.equal(markdownMermaidComplexity(simple), 1999);
  assert.equal(markdownMermaidComplexity(complex), 2000);
  assert.equal(scheduler.shouldAutoQueue("only-simple", simple), true);
  assert.equal(scheduler.shouldAutoQueue("only-simple", complex), false);
  assert.equal(scheduler.shouldAutoQueue("never", simple), false);
  assert.equal(scheduler.maxCacheEntries, 50);
  assert.equal(scheduler.minInterRenderDelayMs, 16);
});

test("Mermaid scheduler runs one render at a time and prioritizes high-priority jobs", async () => {
  const pending = [];
  const order = [];
  const scheduler = new MarkdownMermaidScheduler({
    minInterRenderDelayMs: 0,
    render(source) {
      order.push(source);
      let resolve;
      let reject;
      const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
      });
      pending.push({ promise, reject, resolve, source });
      return promise;
    },
    schedule: callback => queueMicrotask(callback),
  });

  const normal = scheduler.queueRender("normal");
  const high = scheduler.queueRender("high", { priority: "high" });
  await settleEvents();
  assert.deepEqual(order, ["high"]);

  pending[0].resolve({ complexity: 1, svg: "<svg></svg>" });
  await high.result;
  await settleEvents();
  assert.deepEqual(order, ["high", "normal"]);

  pending[1].resolve({ complexity: 1, svg: "<svg></svg>" });
  await normal.result;
});

test("Mermaid scheduler enforces the inter-render delay and caps its LRU cache", async () => {
  let clock = 1_000;
  let renderCount = 0;
  const delayed = [];
  const scheduler = new MarkdownMermaidScheduler({
    maxCacheEntries: 2,
    minInterRenderDelayMs: 16,
    now: () => clock,
    render: async () => {
      renderCount += 1;
      return { complexity: renderCount, svg: `<svg data-render="${renderCount}"></svg>` };
    },
    schedule: callback => queueMicrotask(callback),
    scheduleDelay: (callback, delay) => delayed.push({ callback, delay }),
  });

  await scheduler.queueRender("first").result;
  clock = 1_005;
  const second = scheduler.queueRender("second");
  await settleEvents();
  assert.equal(delayed[0]?.delay, 11);
  clock = 1_016;
  delayed.shift().callback();
  await second.result;

  clock = 1_100;
  await scheduler.queueRender("third").result;
  assert.equal(scheduler.cache.size, 2);
  clock = 1_200;
  await scheduler.queueRender("first").result;
  assert.equal(renderCount, 4);
});

test("Mermaid scheduler loads each native font environment once before rendering", async () => {
  const loaded = [];
  const order = [];
  const scheduler = new MarkdownMermaidScheduler({
    loadEnvironment: async environment => {
      loaded.push(environment.fontFamily);
      order.push(`font:${environment.fontFamily}`);
      await Promise.resolve();
    },
    minInterRenderDelayMs: 0,
    render: async (_source, environment) => {
      order.push(`render:${environment.fontFamily}`);
      return { complexity: 1, svg: "<svg></svg>" };
    },
    schedule: callback => queueMicrotask(callback),
  });

  await scheduler.queueRender("first", {
    environment: { fontFamily: "Native Sans", fontFamilyMono: "Native Mono", fontSize: 14 },
  }).result;
  await scheduler.queueRender("second", {
    environment: { fontFamily: "Native Sans", fontFamilyMono: "Native Mono", fontSize: 14 },
  }).result;
  await scheduler.queueRender("third", {
    environment: { fontFamily: "Native Serif", fontFamilyMono: "Native Mono", fontSize: 14 },
  }).result;

  assert.deepEqual(loaded, ["Native Sans", "Native Serif"]);
  assert.deepEqual(order, [
    "font:Native Sans",
    "render:Native Sans",
    "render:Native Sans",
    "font:Native Serif",
    "render:Native Serif",
  ]);
});

test("Mermaid placeholder waits for manual approval and renders after activation", async () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  let renderCount = 0;
  const scheduler = new MarkdownMermaidScheduler({
    minInterRenderDelayMs: 0,
    render: async () => {
      renderCount += 1;
      return { complexity: 1, svg: '<svg viewBox="0 0 10 10"></svg>' };
    },
    schedule: callback => queueMicrotask(callback),
  });
  const block = createMarkdownMermaid(
    target,
    "flowchart TD\nA --> B",
    { autoloadMode: "never", mermaidScheduler: scheduler },
  );

  assert.equal(block.dataset.mermaidState, "wait_for_user");
  assert.equal(block.dataset.mermaidManualReason, "auto_disabled");
  assert.equal(findDescendant(block, "md-mermaid-load-action")?.textContent, "加载图表");

  findDescendant(block, "md-mermaid-load-action").dispatchEvent({
    preventDefault() {},
    stopPropagation() {},
    type: "click",
  });
  await settleEvents();
  assert.equal(block.dataset.mermaidState, "success");
  assert.equal(block.className.includes("md-mermaid-has-rendered"), true);
  assert.equal(renderCount, 1);
});

test("Mermaid automatic rendering moves through queue, rendering and success states", async () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  let finishRender;
  const scheduler = new MarkdownMermaidScheduler({
    minInterRenderDelayMs: 0,
    render: () => new Promise(resolve => {
      finishRender = resolve;
    }),
    schedule: callback => queueMicrotask(callback),
  });
  const block = createMarkdownMermaid(
    target,
    "flowchart TD\nA --> B",
    { autoloadMode: "only-simple", mermaidScheduler: scheduler },
  );

  assert.equal(block.dataset.mermaidState, "wait_for_rendering");
  assert.equal(
    findDescendant(block, "md-mermaid-placeholder-title")?.textContent,
    "正在等待渲染队列...",
  );
  await settleEvents();
  assert.equal(block.dataset.mermaidState, "rendering");
  assert.equal(
    findDescendant(block, "md-mermaid-placeholder-title")?.textContent,
    "正在渲染图表...",
  );

  finishRender({ complexity: 1, svg: '<svg viewBox="0 0 10 10"></svg>' });
  await settleEvents();
  assert.equal(block.dataset.mermaidState, "success");
});

test("Mermaid failure exposes retry and a retry forces a fresh render", async () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  let renderCount = 0;
  const scheduler = new MarkdownMermaidScheduler({
    minInterRenderDelayMs: 0,
    render: async () => {
      renderCount += 1;
      if (renderCount === 1) throw new Error("bad diagram");
      return { complexity: 1, svg: '<svg viewBox="0 0 10 10"></svg>' };
    },
    schedule: callback => queueMicrotask(callback),
  });
  const block = createMarkdownMermaid(
    target,
    "flowchart TD\nA --> B",
    { autoloadMode: "only-simple", mermaidScheduler: scheduler },
  );

  await settleEvents();
  assert.equal(block.dataset.mermaidState, "failure");
  assert.equal(block.attributes.get("data-mermaid-error"), "bad diagram");
  assert.equal(findDescendant(block, "md-mermaid-load-action")?.textContent, "重试");
  const firstToken = block.dataset.mermaidRequestToken;

  findDescendant(block, "md-mermaid-load-action").dispatchEvent({
    preventDefault() {},
    stopPropagation() {},
    type: "click",
  });
  await settleEvents();
  assert.equal(block.dataset.mermaidState, "success");
  assert.notEqual(block.dataset.mermaidRequestToken, firstToken);
  assert.equal(renderCount, 2);
});

test("Markdown help resolves reference links and collected footnotes", () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  renderMarkdownHelpMarkdown(target, [
    "Read [release notes][notes] or [notes], then verify[^1].",
    "[notes]: https://teamspeak.com/releases \"Release notes\"",
    "[^1]: See the original document.",
  ].join("\n"), { language: "en", links: true });

  const nodes = descendants(target);
  const links = nodes.filter(node => node.tagName === "A");
  assert.equal(links.filter(node => node.attributes.get("href") === "https://teamspeak.com/releases").length, 2);
  assert.equal(links.find(node => node.children[0]?.textContent === "release notes")?.attributes.get("data-title"), "Release notes");
  const references = nodes.filter(node => node.tagName === "SUP");
  assert.equal(references.length, 1);
  assert.equal(references[0].children[0]?.textContent, "1");
  const footnotes = nodes.find(node => node.className === "md-footnotes");
  assert.equal(footnotes?.children.length, 1);
  assert.equal(footnotes?.children[0]?.tagName, "OL");
  assert.equal(footnotes?.children[0]?.children.length, 1);
});

test("Markdown help rejects unsafe URLs and keeps raw HTML inert", () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  renderMarkdownHelpMarkdown(target, [
    "[unsafe](javascript:alert(1))",
    "![unsafe](data:image/svg+xml,alert(1))",
    "<script>alert(1)</script>",
  ].join("\n"), { language: "en", links: true });

  const nodes = descendants(target);
  assert.equal(nodes.some(node => node.tagName === "A" && /^javascript:/i.test(node.attributes.get("href") || "")), false);
  assert.equal(nodes.some(node => node.tagName === "IMG"), false);
  assert.equal(nodes.some(node => node.tagName === "SCRIPT"), false);
});

test("parsed text rewrites unsupported link schemes and preserves safe email syntax", () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  renderParsedText(target, "[unsafe](javascript:alert(1))", {
    language: "en",
    links: true,
    offlinePreview: false,
  });

  const link = descendants(target).find(node => node.tagName === "A");
  assert.equal(link?.attributes.get("href"), "https:alert(1)");
  assert.equal(target.className.includes("ts-parsed-text-host"), true);
  assert.equal(
    descendants(target)[0]?.className,
    "ts-chat-message-content ts-parsed-text-content offline-preview md-dark",
  );
});

test("parsed text emits native mentions and marks self and everyone targets", () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  renderParsedText(target, "Hi <@42|Alice>, <@ts-user-7|Bob>, <@_|everyone>.", {
    language: "en",
    links: true,
    offlinePreview: false,
    selfClientId: 42,
    selfUserId: "ts-user-7",
  });

  const mentions = descendants(target).filter(node =>
    node.className.split(/\s+/).includes("md-mention"));
  assert.deepEqual(mentions.map(mention => ({
    className: mention.className,
    id: mention.attributes.get("data-userid"),
    type: mention.attributes.get("data-type"),
    text: mention.textContent,
  })), [
    { className: "md-mention md-mention-self", id: "42", type: "numeric", text: "@Alice" },
    { className: "md-mention md-mention-self", id: "ts-user-7", type: "userId", text: "@Bob" },
    { className: "md-mention md-mention-everyone", id: "_", type: "userId", text: "@everyone" },
  ]);
});

test("Markdown help applies safe image dimensions and extended inline syntax", () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  renderMarkdownHelpMarkdown(target, [
    "The ==highlight== has H~2~O, 2^10^, ||spoiler|| and :thumbsup:.",
    "![Logo](https://teamspeak.com/logo.svg | width=300 height=50)",
    "![Avatar](https://teamspeak.com/avatar.png =80x80)",
  ].join("\n"), { language: "en", links: true });

  const nodes = descendants(target);
  assert.equal(nodes.some(node => node.tagName === "MARK" && node.className === "md-highlight"), true);
  assert.equal(nodes.some(node => node.tagName === "SUB"), true);
  assert.equal(nodes.some(node => node.tagName === "SUP" && node.className !== "ts-chat-markdown-footnote-reference"), true);
  const spoiler = nodes.find(node => node.className === "md-spoiler");
  assert.ok(spoiler);
  assert.equal(spoiler.attributes.has("visible"), false);
  let prevented = false;
  let propagationStopped = false;
  target.dispatchEvent({
    type: "click",
    target: spoiler,
    preventDefault() { prevented = true; },
    stopPropagation() { propagationStopped = true; },
  });
  assert.equal(spoiler.attributes.has("visible"), true);
  assert.equal(prevented, true);
  assert.equal(propagationStopped, true);
  assert.equal(
    nodes.find(node => node.className === "ts-chat-message-content-emoji ts-parsed-text-content-emoji")
      ?.attributes.get("viewBox"),
    "0 0 36 36",
  );
  assert.equal(
    nodes
      .filter(node => ["SVG", "PATH"].includes(node.tagName))
      .every(node => node.namespaceURI === "http://www.w3.org/2000/svg"),
    true,
  );
  assert.equal(nodes.some(node => node.tagName === "IMG"), false);
  assert.equal(
    nodes.filter(node => node.tagName === "P").map(node => node.textContent).join("\n"),
    [
      "The highlight has H2O, 210, spoiler and .",
      "![Logo](https://teamspeak.com/logo.svg | width=300 height=50)",
      "![Avatar](https://teamspeak.com/avatar.png =80x80)",
    ].join("\n"),
  );
});

test("Markdown help resolves native ts3image previews through the channel-file bridge", async () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  let resolutionArgs = null;
  let finishResolution;
  const resolution = new Promise(resolve => {
    finishResolution = resolve;
  });
  renderMarkdownHelpMarkdown(
    target,
    "![Screenshot](ts3image://files.example/channel/image.png \"Captured\" =320x180)",
    {
      imageResolver(args) {
        resolutionArgs = args;
        return resolution;
      },
      language: "zh",
      links: true,
      offlinePreview: false,
    },
  );

  const wrapper = descendants(target).find(node =>
    node.className.split(/\s+/).includes("md-offline-image-preview"));
  const image = descendants(wrapper).find(node => node.tagName === "IMG");
  const controls = descendants(wrapper).filter(node =>
    node.className.split(/\s+/).includes("md-mermaid-controls__btn"));
  assert.ok(wrapper);
  assert.ok(image);
  assert.equal(wrapper.draggable, false);
  assert.equal(wrapper.attributes.get("data-image-state"), "loading");
  assert.equal(image.draggable, false);
  assert.equal(image.attributes.get("title"), "Captured");
  assert.equal(image.attributes.get("style"), "width:320px;height:180px");
  assert.equal(controls.length, 4);
  assert.equal(resolutionArgs.channelId, undefined);
  assert.equal(resolutionArgs.parsed.path, "/files.example/channel/image.png");

  finishResolution({ url: "/api/channel-file/0123456789abcdef0123456789abcdef" });
  await settleEvents();
  assert.equal(
    image.attributes.get("src"),
    "/api/channel-file/0123456789abcdef0123456789abcdef",
  );
  assert.equal(wrapper.attributes.get("data-image-state"), "loading");

  image.dispatchEvent({ type: "load" });
  assert.equal(wrapper.attributes.get("data-image-state"), "ready");
  assert.equal(wrapper.attributes.has("aria-busy"), false);
});

test("Markdown help keeps ordinary images textual and cancels a stale ts3image resolution", async () => {
  const documentRef = new FakeDocument();
  const target = documentRef.createElement("div");
  renderMarkdownHelpMarkdown(target, "![Remote](https://example.com/image.png)", {
    language: "en",
    links: true,
    offlinePreview: false,
  });
  assert.equal(descendants(target).some(node => node.tagName === "IMG"), false);
  assert.equal(descendants(target).find(node => node.tagName === "P")?.textContent,
    "![Remote](https://example.com/image.png)");

  let finishResolution;
  let cancelled = false;
  const resolution = new Promise(resolve => {
    finishResolution = resolve;
  });
  renderMarkdownHelpMarkdown(target, "![Screenshot](ts3image://files.example/image.png)", {
    imageResolver: () => resolution,
    language: "en",
    links: true,
    offlinePreview: false,
  });
  const firstImage = descendants(target).find(node => node.tagName === "IMG");

  renderMarkdownHelpMarkdown(target, "Replacement", {
    language: "en",
    links: true,
    offlinePreview: false,
  });
  finishResolution({
    cancel() {
      cancelled = true;
    },
    url: "/api/channel-file/fedcba9876543210fedcba9876543210",
  });
  await settleEvents();

  assert.equal(cancelled, true);
  assert.equal(firstImage.attributes.has("src"), false);
  assert.equal(descendants(target).some(node => node.tagName === "IMG"), false);
});

test("ignored-user storage normalization preserves old and matrix-shaped records", () => {
  const users = normalizeIgnoredUsers([
    null,
    { id: "local-id", name: "Alice", server: "voice.example" },
    { matrixId: "@bob:chat.example", displayname: "Bob" },
    { userId: "user-42", nickname: "Carol" },
    { displayName: "Dana" },
  ], { fallbackName: "<Unknown>" });

  assert.deepEqual(users.map(user => ({
    displayName: user.displayName,
    server: user.server,
    sourceIndex: user.sourceIndex,
  })), [
    { displayName: "Alice", server: "voice.example", sourceIndex: 1 },
    { displayName: "Bob", server: "chat.example", sourceIndex: 2 },
    { displayName: "Carol", server: "", sourceIndex: 3 },
    { displayName: "Dana", server: "", sourceIndex: 4 },
  ]);
  assert.equal(users[0].matrixId, "local-id");
  assert.equal(users[3].matrixId, "");
});

test("ignored-user storage normalization rejects non-arrays and caps entries", () => {
  assert.deepEqual(normalizeIgnoredUsers({ name: "Alice" }), []);
  const capped = normalizeIgnoredUsers(
    Array.from({ length: 140 }, (_, index) => ({ name: `User ${index}` })),
  );
  assert.equal(capped.length, 128);
});
