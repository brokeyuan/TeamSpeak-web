import {
  applyAutocompleteInsertion,
  autocompleteInsertion,
  detectChatAutocomplete,
  fetchNativeEmojiCatalog,
  findUserAutocompleteItems,
  nextChatAutocompleteIndex,
  searchNativeEmojis,
  searchSlashCommands,
} from "./chat-autocomplete.js";

const TOOLBAR_VISIBILITY = Object.freeze({
  INACTIVE: "inactive",
  DYNAMIC: "dynamic",
  ALWAYS_VISIBLE: "always-visible",
});

const mountedForms = new WeakMap();
let panelSequence = 0;
let autocompleteSequence = 0;
let nativeSlashCommandsPromise = null;
let nativeEmojiCatalogPromise = null;
let nativeEmojiCatalog = null;
let nativeEmojiByShortcode = new Map();

function loadNativeSlashCommands() {
  nativeSlashCommandsPromise ??= fetch("/chat-native-autocomplete.json", {
    credentials: "same-origin",
  }).then((response) => {
    if (!response.ok) throw new Error(`Unable to load TeamSpeak slash commands (${response.status})`);
    return response.json();
  }).then(payload => {
    if (!Array.isArray(payload?.commands)) {
      throw new TypeError("TeamSpeak slash-command data is invalid");
    }
    return payload.commands;
  });
  return nativeSlashCommandsPromise;
}

function loadNativeEmojiCatalog() {
  nativeEmojiCatalogPromise ??= fetchNativeEmojiCatalog().then((catalog) => {
    nativeEmojiCatalog = catalog;
    nativeEmojiByShortcode = new Map();
    for (const emoji of catalog) {
      for (const shortcode of emoji.shortcodes || []) {
        if (!nativeEmojiByShortcode.has(shortcode)) {
          nativeEmojiByShortcode.set(shortcode, emoji);
        }
      }
    }
    return catalog;
  }).catch(error => {
    nativeEmojiCatalogPromise = null;
    throw error;
  });
  return nativeEmojiCatalogPromise;
}

const COPY = {
  en: {
    toolbar: "Message formatting",
    bold: "Bold",
    italic: "Italic",
    strike: "Strikethrough",
    underline: "Underline",
    inlineCode: "Inline code",
    link: "Insert link",
    emoji: "Choose emoji",
    more: "Others",
    moreMenu: "More formatting options",
    emojiMenu: "Choose an emoji",
    quote: "Quote",
    codeBlock: "Code block",
    list: "List",
    listMenu: "Lists",
    bulletList: "Bullet list",
    orderedList: "Ordered list",
    taskList: "Task list",
    spoiler: "Spoiler",
    spoilerMenu: "Text effects",
    highlight: "Highlight",
    superscript: "Superscript",
    subscript: "Subscript",
    heading: "Heading",
    headingMenu: "Headings",
    heading1: "Heading 1",
    heading2: "Heading 2",
    heading3: "Heading 3",
    heading4: "Heading 4",
    heading5: "Heading 5",
    heading6: "Heading 6",
    table: "Table",
    horizontalRule: "Horizontal rule",
    linkTitle: "Insert link",
    linkLabel: "Link text",
    linkUrl: "Web address",
    linkLabelPlaceholder: "Readable label",
    applyLink: "Insert",
    cancel: "Cancel",
    invalidLink: "Enter a web or mail address.",
    textPlaceholder: "text",
    messagePlaceholder: "message",
    actionDone: "Formatting inserted",
    linkInserted: "Link inserted",
    emojiInserted: "Emoji inserted",
    autocomplete: "Message suggestions",
    emojiMatching: "Emoji matching",
    everyoneDetail: "Mention everyone in the group | Mention everyone in this channel",
    loading: "Loading",
    membersLoading: "Loading members, the lists may be incomplete…",
  },
  zh: {
    toolbar: "消息格式",
    bold: "粗体",
    italic: "斜体",
    strike: "删除线",
    underline: "下划线",
    inlineCode: "行内代码",
    link: "插入链接",
    emoji: "选择表情",
    more: "其他",
    moreMenu: "更多格式选项",
    emojiMenu: "选择表情",
    quote: "引用",
    codeBlock: "代码块",
    list: "列表",
    listMenu: "列表",
    bulletList: "项目列表",
    orderedList: "编号列表",
    taskList: "任务列表",
    spoiler: "隐藏内容",
    spoilerMenu: "文字效果",
    highlight: "高亮",
    superscript: "上标",
    subscript: "下标",
    heading: "标题",
    headingMenu: "标题",
    heading1: "一级标题",
    heading2: "二级标题",
    heading3: "三级标题",
    heading4: "四级标题",
    heading5: "五级标题",
    heading6: "六级标题",
    table: "表格",
    horizontalRule: "分隔线",
    linkTitle: "插入链接",
    linkLabel: "链接文字",
    linkUrl: "网址",
    linkLabelPlaceholder: "显示文字",
    applyLink: "插入",
    cancel: "取消",
    invalidLink: "请输入网页或邮件地址。",
    textPlaceholder: "文字",
    messagePlaceholder: "消息",
    actionDone: "已插入格式",
    linkInserted: "已插入链接",
    emojiInserted: "已插入表情",
    autocomplete: "消息建议",
    emojiMatching: "Emoji 匹配",
    everyoneDetail: "在组中提及所有人 | 在此频道提及所有人",
    loading: "正在加载",
    membersLoading: "成员加载中，列表可能不完整…",
  },
};

const EMOJI = [
  { value: "😀", label: "Grinning face" },
  { value: "😂", label: "Face with tears of joy" },
  { value: "😊", label: "Smiling face" },
  { value: "😉", label: "Winking face" },
  { value: "😍", label: "Heart eyes" },
  { value: "🤔", label: "Thinking face" },
  { value: "😅", label: "Relieved face" },
  { value: "😭", label: "Crying face" },
  { value: "😡", label: "Angry face" },
  { value: "👍", label: "Thumbs up" },
  { value: "👎", label: "Thumbs down" },
  { value: "👏", label: "Clapping hands" },
  { value: "🙌", label: "Raising hands" },
  { value: "💪", label: "Flexed biceps" },
  { value: "❤️", label: "Red heart" },
  { value: "✨", label: "Sparkles" },
  { value: "🔥", label: "Fire" },
  { value: "🎉", label: "Party popper" },
  { value: "✅", label: "Check mark" },
  { value: "❌", label: "Cross mark" },
  { value: "👀", label: "Eyes" },
  { value: "💬", label: "Speech balloon" },
  { value: "🎧", label: "Headphones" },
  { value: "🎮", label: "Video game controller" },
];

const LIST_ACTIONS = Object.freeze([
  { id: "bulletList", commandId: "ul" },
  { id: "orderedList", commandId: "ol" },
  { id: "taskList", commandId: "task" },
]);

const TEXT_EFFECT_ACTIONS = Object.freeze([
  { id: "spoiler", commandId: "spoiler" },
  { id: "highlight", commandId: "highlight" },
  { id: "superscript", commandId: "sup" },
  { id: "subscript", commandId: "sub" },
]);

const HEADING_ACTIONS = Object.freeze([
  { id: "heading1", commandId: "h1" },
  { id: "heading2", commandId: "h2" },
  { id: "heading3", commandId: "h3" },
  { id: "heading4", commandId: "h4" },
  { id: "heading5", commandId: "h5" },
  { id: "heading6", commandId: "h6" },
]);

const MORE_ACTIONS = Object.freeze([
  { id: "codeBlock", commandId: "codeblock" },
  { id: "table", commandId: "table" },
  { id: "horizontalRule", commandId: "hr" },
]);

function normalizeLanguage(value) {
  return String(value || "").toLowerCase().startsWith("zh") ? "zh" : "en";
}

function normalizeToolbarVisibility(value, fallback = TOOLBAR_VISIBILITY.DYNAMIC) {
  const normalized = String(value || "").trim().toLowerCase().replaceAll("_", "-");
  if (normalized === TOOLBAR_VISIBILITY.INACTIVE) return TOOLBAR_VISIBILITY.INACTIVE;
  if (normalized === TOOLBAR_VISIBILITY.DYNAMIC) return TOOLBAR_VISIBILITY.DYNAMIC;
  if (normalized === TOOLBAR_VISIBILITY.ALWAYS_VISIBLE) return TOOLBAR_VISIBILITY.ALWAYS_VISIBLE;
  return fallback;
}

function copyFor(language) {
  return COPY[normalizeLanguage(language)];
}

function element(documentRef, tagName, className, text) {
  const node = documentRef.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeVisuallyHidden(documentRef, text) {
  return element(documentRef, "span", "ts-chat-tools-visually-hidden", text);
}

function setButtonLabel(button, label) {
  button.setAttribute("aria-label", label);
  button.title = label;
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

function makeSvg(documentRef, className, attributes = {}) {
  const svg = documentRef.createElementNS(SVG_NAMESPACE, "svg");
  if (className) svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const [name, value] of Object.entries(attributes)) svg.setAttribute(name, value);
  return svg;
}

function makeSymbolIcon(documentRef, symbolId, className) {
  const svg = makeSvg(documentRef, className, { viewBox: "0 0 22 22" });
  const use = documentRef.createElementNS(SVG_NAMESPACE, "use");
  use.setAttribute("href", `/ts-icons.svg#${symbolId}`);
  svg.append(use);
  return svg;
}

function makeSmileIcon(documentRef) {
  const svg = makeSvg(documentRef, "ts-chat-tools-smile-icon", { viewBox: "0 0 22 22", fill: "none" });
  const circle = documentRef.createElementNS(SVG_NAMESPACE, "circle");
  circle.setAttribute("cx", "11");
  circle.setAttribute("cy", "11");
  circle.setAttribute("r", "8.75");
  circle.setAttribute("stroke", "currentColor");
  circle.setAttribute("stroke-width", "1.35");
  svg.append(circle);
  for (const cx of ["8.3", "13.7"]) {
    const eye = documentRef.createElementNS(SVG_NAMESPACE, "circle");
    eye.setAttribute("cx", cx);
    eye.setAttribute("cy", "9.15");
    eye.setAttribute("r", "1.05");
    eye.setAttribute("fill", "currentColor");
    svg.append(eye);
  }
  const smile = documentRef.createElementNS(SVG_NAMESPACE, "path");
  smile.setAttribute("d", "M7.15 12.55c1.02 1.65 2.32 2.48 3.85 2.48s2.83-.83 3.85-2.48");
  smile.setAttribute("fill", "none");
  smile.setAttribute("stroke", "currentColor");
  smile.setAttribute("stroke-width", "1.35");
  smile.setAttribute("stroke-linecap", "round");
  svg.append(smile);
  return svg;
}

function commandSvgIcon(documentRef, markup) {
  if (!markup) return null;
  const template = documentRef.createElement("template");
  template.innerHTML = markup;
  const icon = template.content.firstElementChild;
  if (!(icon instanceof SVGElement)) return null;
  icon.classList.add("ts-chat-tools-native-icon");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  return icon;
}

function makePrimaryButton(documentRef, action, labels) {
  const button = element(documentRef, "button", "ts-chat-input-edit-toolbar-button");
  button.type = "button";
  button.dataset.chatToolAction = action.id;
  button.dataset.chatToolPriority = "primary";
  button.tabIndex = 0;

  if (action.menu && !action.dialog) button.classList.add("ts-chat-tools-dropdown-button");
  if (action.showLabel) button.classList.add("ts-chat-tools-more-button");

  if (action.showLabel) {
    button.append(element(documentRef, "span", "ts-chat-tools-more-label", labels[action.id]));
  } else {
    const icon = element(documentRef, "span", "ts-chat-tools-button-icon", action.glyph || actionMark(action.id));
    icon.setAttribute("aria-hidden", "true");
    if (action.iconClass) icon.classList.add(action.iconClass);
    button.append(icon);
  }

  if (action.chevron) {
    const chevron = element(documentRef, "span", "ts-chat-tools-chevron");
    chevron.setAttribute("aria-hidden", "true");
    chevron.append(makeSymbolIcon(documentRef, "chevron_right_native", "ts-chat-tools-chevron-icon"));
    button.append(chevron);
  }

  if (action.shortcut) button.setAttribute("aria-keyshortcuts", action.shortcut.aria);
  if (action.menu) {
    button.setAttribute("aria-haspopup", action.dialog ? "dialog" : "menu");
    button.setAttribute("aria-expanded", "false");
  }
  return button;
}

function selectionFor(input, remembered) {
  const length = input.value.length;
  const startValue = input.selectionStart;
  const endValue = input.selectionEnd;
  const start = Number.isInteger(startValue) ? Math.min(startValue, length) : remembered.start;
  const end = Number.isInteger(endValue) ? Math.min(endValue, length) : remembered.end;
  return { start: Math.min(start, end), end: Math.max(start, end) };
}

function dispatchInput(input) {
  const InputEventCtor = input.ownerDocument.defaultView?.InputEvent;
  const event = InputEventCtor
    ? new InputEventCtor("input", { bubbles: true, inputType: "insertText" })
    : new Event("input", { bubbles: true });
  input.dispatchEvent(event);
}

function replaceRange(input, text, start, end, selectionStart, selectionEnd = selectionStart) {
  input.focus({ preventScroll: true });
  input.setRangeText(text, start, end, "end");
  input.setSelectionRange(selectionStart, selectionEnd);
  dispatchInput(input);
}

function insertWrapped(input, selection, open, close, placeholder) {
  const value = input.value;
  const start = selection.start;
  const end = selection.end;
  const selected = value.slice(start, end);

  if (selected && value.slice(Math.max(0, start - open.length), start) === open && value.slice(end, end + close.length) === close) {
    const contentStart = start - open.length;
    replaceRange(input, selected, contentStart, end + close.length, contentStart, contentStart + selected.length);
    return;
  }

  if (selected.startsWith(open) && selected.endsWith(close) && selected.length >= open.length + close.length) {
    const inner = selected.slice(open.length, selected.length - close.length);
    replaceRange(input, inner, start, end, start, start + inner.length);
    return;
  }

  const content = selected || placeholder;
  const inserted = open + content + close;
  replaceRange(input, inserted, start, end, start + open.length, start + open.length + content.length);
}

function applyLinePrefix(input, selection, prefix, familyPatterns = [prefix]) {
  const value = input.value;
  const lineStart = selection.start > 0
    ? value.lastIndexOf("\n", selection.start - 1) + 1
    : 0;
  const lineEnd = value.indexOf("\n", lineStart);
  const line = value.slice(lineStart, lineEnd < 0 ? value.length : lineEnd);
  let existing = "";
  for (const pattern of familyPatterns) {
    const match = line.match(pattern);
    if (match?.index === 0 && match[0].length > existing.length) existing = match[0];
  }
  if (existing === prefix) {
    replaceRange(
      input,
      "",
      lineStart,
      lineStart + prefix.length,
      Math.max(lineStart, selection.start - prefix.length),
      Math.max(lineStart, selection.end - prefix.length),
    );
    return;
  }
  const delta = prefix.length - existing.length;
  replaceRange(
    input,
    prefix,
    lineStart,
    lineStart + existing.length,
    Math.max(lineStart, selection.start + delta),
    Math.max(lineStart, selection.end + delta),
  );
}

const LIST_PREFIX_PATTERNS = Object.freeze([
  /^[-*+]\s(?:\[[ xX]\]\s)?/,
  /^\d+\.\s/,
]);
const HEADING_PREFIX_PATTERNS = Object.freeze([/^#{1,6}\s/]);
const QUOTE_PREFIX_PATTERNS = Object.freeze([/^>\s?/]);

function insertStandaloneBlock(input, selection, content) {
  const value = input.value;
  const before = value.slice(0, selection.start);
  const leading = before && !before.endsWith("\n") ? "\n" : "";
  const inserted = `${leading}${content}${content.endsWith("\n") ? "" : "\n"}`;
  const cursor = selection.start + inserted.length;
  replaceRange(input, inserted, selection.start, selection.end, cursor);
}

function insertCodeBlock(input, selection, placeholder) {
  const value = input.value;
  const selected = value.slice(selection.start, selection.end) || placeholder;
  const inserted = "```\n" + selected + "\n```";
  const contentStart = selection.start + 4;
  replaceRange(input, inserted, selection.start, selection.end, contentStart, contentStart + selected.length);
}

function isSafeLink(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:", "mailto:"].includes(url.protocol);
  } catch {
    return false;
  }
}

const INLINE_MARKS = [
  { marker: "**", tag: "strong" },
  { marker: "~~", tag: "s" },
  { marker: "++", tag: "u" },
  { marker: "||", tag: "span", className: "ts-chat-markdown-spoiler" },
  { marker: "==", tag: "mark", className: "ts-chat-markdown-highlight" },
  { marker: "^", tag: "sup" },
  { marker: "~", tag: "sub" },
  { marker: "`", tag: "code" },
  { marker: "*", tag: "em" },
];

function appendText(parent, text) {
  if (text) parent.append(parent.ownerDocument.createTextNode(text));
}

function nativeEmojiElement(documentRef, emoji) {
  const node = documentRef.createElement("span");
  node.className = "ts-chat-message-content-emoji ts-parsed-text-content-emoji";
  if (emoji.svgContent) {
    const image = documentRef.createElement("img");
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" role="img">${emoji.svgContent}</svg>`;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    image.alt = emoji.unicode || emoji.shortcodes?.[0] || "";
    image.draggable = false;
    node.append(image);
  } else {
    node.textContent = emoji.unicode || `:${emoji.shortcodes?.[0] || ""}:`;
  }
  return node;
}

function nativeMentionAt(text, index) {
  if (!text.startsWith("<@", index)) return null;
  const end = text.indexOf(">", index + 2);
  if (end < 0) return null;
  const payload = text.slice(index + 2, end);
  const separator = payload.indexOf("|");
  if (separator < 0) return null;
  const userId = payload.slice(0, separator);
  if (!userId) return null;
  const encodedName = payload.slice(separator + 1);
  let displayName = encodedName;
  try {
    displayName = decodeURIComponent(encodedName);
  } catch {
    displayName = encodedName;
  }
  return {
    length: end - index + 1,
    userId,
    displayName: displayName || userId,
  };
}

function nativeShortcodeAt(text, index) {
  const match = text.slice(index).match(/^:([a-z0-9_+-]{2,}):/i);
  if (!match) return null;
  const emoji = nativeEmojiByShortcode.get(match[1].toLowerCase());
  return emoji ? { length: match[0].length, emoji } : null;
}

function parseSafeMarkdown(parent, text, depth, options) {
  if (depth > 20) {
    appendText(parent, text);
    return;
  }

  let buffer = "";
  let index = 0;
  const flush = () => {
    appendText(parent, buffer);
    buffer = "";
  };

  while (index < text.length) {
    const mention = nativeMentionAt(text, index);
    if (mention) {
      flush();
      const node = parent.ownerDocument.createElement("span");
      node.className = "md-mention";
      node.dataset.userid = mention.userId;
      if (mention.userId === "_") node.classList.add("md-mention-everyone");
      node.textContent = `@${mention.displayName}`;
      parent.append(node);
      index += mention.length;
      continue;
    }

    const shortcode = nativeShortcodeAt(text, index);
    if (shortcode) {
      flush();
      parent.append(nativeEmojiElement(parent.ownerDocument, shortcode.emoji));
      index += shortcode.length;
      continue;
    }

    if (options.links && options.autolink && /^www\./i.test(text.slice(index))) {
      const match = text.slice(index).match(/^www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:[/?#][^\s<>]*)?/i);
      if (match) {
        let rawUrl = match[0];
        while (/[.,!?;:]$/.test(rawUrl)) rawUrl = rawUrl.slice(0, -1);
        const url = "https://" + rawUrl;
        if (isSafeLink(url)) {
          flush();
          const anchor = parent.ownerDocument.createElement("a");
          anchor.href = url;
          anchor.target = options.linkTarget;
          anchor.rel = "noopener noreferrer";
          anchor.className = "ts-parsed-link v-popper--has-tooltip";
          anchor.textContent = rawUrl;
          parent.append(anchor);
          index += rawUrl.length;
          continue;
        }
      }
    }

    if (options.links && text[index] === "[") {
      const labelEnd = text.indexOf("](", index + 1);
      const urlEnd = labelEnd >= 0 ? text.indexOf(")", labelEnd + 2) : -1;
      if (labelEnd > index + 1 && urlEnd > labelEnd + 2) {
        const label = text.slice(index + 1, labelEnd);
        const rawUrl = text.slice(labelEnd + 2, urlEnd).trim();
        if (isSafeLink(rawUrl)) {
          flush();
          const anchor = parent.ownerDocument.createElement("a");
          anchor.href = rawUrl;
          anchor.target = options.linkTarget;
          anchor.rel = "noopener noreferrer";
          parseSafeMarkdown(anchor, label, depth + 1, { ...options, links: false });
          parent.append(anchor);
          index = urlEnd + 1;
          continue;
        }
      }
    }

    const mark = INLINE_MARKS.find((candidate) => text.startsWith(candidate.marker, index));
    if (mark) {
      const contentStart = index + mark.marker.length;
      const close = text.indexOf(mark.marker, contentStart);
      if (close > contentStart) {
        flush();
        const node = parent.ownerDocument.createElement(mark.tag);
        if (mark.className) node.className = mark.className;
        if (mark.className === "ts-chat-markdown-spoiler") {
          node.setAttribute("aria-label", copyFor(options.language).spoiler);
        }
        const content = text.slice(contentStart, close);
        if (mark.tag === "code") node.textContent = content;
        else parseSafeMarkdown(node, content, depth + 1, options);
        parent.append(node);
        index = close + mark.marker.length;
        continue;
      }
    }

    buffer += text[index];
    index += 1;
  }
  flush();
}

export function appendChatMarkdown(target, value, options = {}) {
  parseSafeMarkdown(target, String(value ?? ""), 0, {
    language: normalizeLanguage(options.language || target.ownerDocument.documentElement.dataset.language),
    links: options.links !== false,
    autolink: options.autolink === true,
    linkTarget: options.linkTarget || "_blank",
  });
}

export function renderChatMarkdown(target, value, options = {}) {
  const node = typeof target === "string" ? document.querySelector(target) : target;
  if (!(node instanceof Element)) {
    throw new TypeError("renderChatMarkdown target must be an Element or selector");
  }
  const render = () => {
    const fragment = node.ownerDocument.createDocumentFragment();
    appendChatMarkdown(fragment, value, options);
    node.replaceChildren(fragment);
  };
  render();
  if (!nativeEmojiCatalog && /:[a-z0-9_+-]{2,}:/i.test(value)) {
    // A notification or history row may be reused while the catalog loads.
    const first = node.firstChild;
    void loadNativeEmojiCatalog().then(() => {
      if (first && node.firstChild === first) render();
    }, () => { /* Keep the original shortcodes until the next render. */ });
  }
  return node;
}

export function mountChatTools(form, options = {}) {
  if (!(form instanceof HTMLFormElement)) {
    throw new TypeError("mountChatTools requires a form element");
  }
  const existing = mountedForms.get(form);
  if (existing) return existing.controller;

  const documentRef = form.ownerDocument;
  const input = form.querySelector("#chat-input") || form.querySelector("input:not([type=hidden]), textarea");
  if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) {
    throw new TypeError("mountChatTools requires #chat-input inside the chat form");
  }

  const originalChildren = Array.from(form.childNodes);
  const originalClassName = form.className;
  const originalVisibility = form.getAttribute("data-toolbar-visibility");
  const submitButton = Array.from(form.children).find((child) => child.matches?.("button[type=submit], input[type=submit]"));
  let language = normalizeLanguage(options.language || documentRef.documentElement.dataset.language);
  let visibilityMode = normalizeToolbarVisibility(
    options.visibility || form.dataset.toolbarVisibility,
    TOOLBAR_VISIBILITY.DYNAMIC,
  );
  let rememberedSelection = { start: input.selectionStart || 0, end: input.selectionEnd || 0 };
  let openBinding = null;
  let destroyed = false;

  const copy = () => copyFor(language);
  const toolbar = element(documentRef, "div", "ts-chat-input-edit-toolbar");
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", copy().toolbar);

  const compose = element(documentRef, "div", "ts-chat-tools-compose");
  const liveRegion = makeVisuallyHidden(documentRef, "");
  liveRegion.setAttribute("aria-live", "polite");
  liveRegion.setAttribute("aria-atomic", "true");

  const primaryActions = [
    { id: "bold", commandId: "bold", glyph: "B", iconClass: "is-bold", shortcut: { keys: "b", aria: "Control+B Meta+B" } },
    { id: "italic", commandId: "italic", glyph: "I", iconClass: "is-italic", shortcut: { keys: "i", aria: "Control+I Meta+I" } },
    { id: "strike", commandId: "strike", glyph: "S", iconClass: "is-strike" },
    { id: "underline", commandId: "underline", glyph: "U", iconClass: "is-underline", shortcut: { keys: "u", aria: "Control+U Meta+U" } },
    { id: "link", commandId: "link", glyph: "↗", menu: "link", dialog: true, shortcut: { keys: "k", aria: "Control+K Meta+K" } },
    { id: "quote", commandId: "quote", glyph: "❯" },
    { id: "inlineCode", commandId: "code", glyph: "< >" },
    { id: "list", commandId: "ul", glyph: "≡", menu: "list", chevron: true },
    { id: "spoiler", commandId: "spoiler", glyph: "◌", menu: "spoiler", chevron: true },
    { id: "heading", commandId: "setext", glyph: "H", menu: "heading", chevron: true },
  ];

  const controls = new Map();
  const actionButtons = new Map();
  const toolbarIconSlots = [];
  const menuPanels = new Map();

  const addControl = (action) => {
    const wrapper = element(documentRef, "span", "ts-chat-tools-control");
    const button = makePrimaryButton(documentRef, action, copy());
    setButtonLabel(button, copy()[action.id]);
    wrapper.append(button);
    toolbar.append(wrapper);
    controls.set(action.id, { wrapper, button });
    actionButtons.set(action.id, button);
    if (action.commandId) {
      const host = button.querySelector(".ts-chat-tools-button-icon");
      if (host) toolbarIconSlots.push({ host, commandId: action.commandId });
    }
    return { wrapper, button };
  };

  for (const action of primaryActions) addControl(action);
  const moreControl = addControl({
    id: "more",
    menu: "more",
    dialog: false,
    showLabel: true,
    chevron: true,
  });

  const sequence = ++panelSequence;
  const autocomplete = element(documentRef, "div", "ts-chat-autocomplete closed");
  const autocompleteId = `ts-chat-autocomplete-${++autocompleteSequence}`;
  autocomplete.id = autocompleteId;
  autocomplete.tabIndex = 0;
  autocomplete.setAttribute("role", "listbox");
  autocomplete.setAttribute("aria-label", copy().autocomplete);
  autocomplete.setAttribute("aria-controls", input.id);
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", autocompleteId);
  let autocompleteState = null;
  let autocompleteRequestId = 0;
  let suppressAutocompleteRefreshUntil = 0;

  const emojiTrigger = element(documentRef, "button", "ts-chat-tools-compose-button ts-chat-tools-emoji-button");
  emojiTrigger.type = "button";
  emojiTrigger.dataset.chatToolAction = "emoji";
  emojiTrigger.setAttribute("aria-haspopup", "dialog");
  emojiTrigger.setAttribute("aria-expanded", "false");
  emojiTrigger.append(makeSmileIcon(documentRef));
  setButtonLabel(emojiTrigger, copy().emoji);

  const emojiPanel = element(documentRef, "div", "ts-chat-tools-popover ts-chat-tools-emoji-panel");
  emojiPanel.hidden = true;
  emojiPanel.setAttribute("role", "dialog");
  emojiPanel.setAttribute("aria-modal", "false");
  emojiPanel.id = `ts-chat-tools-emoji-${sequence}`;
  const emojiTitleId = `ts-chat-tools-emoji-title-${sequence}`;
  emojiPanel.setAttribute("aria-labelledby", emojiTitleId);
  const emojiTitle = element(documentRef, "p", "ts-chat-tools-menu-title", copy().emojiMenu);
  emojiTitle.id = emojiTitleId;
  const emojiGrid = element(documentRef, "div", "ts-chat-tools-emoji-grid");
  emojiGrid.setAttribute("role", "menu");
  const emojiButtons = [];
  for (const item of EMOJI) {
    const emojiButton = element(documentRef, "button", "ts-chat-tools-emoji", item.value);
    emojiButton.type = "button";
    emojiButton.setAttribute("role", "menuitem");
    emojiButton.setAttribute("aria-label", item.label);
    emojiButton.title = item.label;
    emojiButton.tabIndex = -1;
    emojiButton.dataset.emoji = item.value;
    emojiGrid.append(emojiButton);
    emojiButtons.push(emojiButton);
  }
  emojiPanel.append(emojiTitle, emojiGrid);
  emojiTrigger.setAttribute("aria-controls", emojiPanel.id);

  const createMenuPanel = (type, titleKey, actions) => {
    const panel = element(
      documentRef,
      "div",
      `ts-chat-tools-popover ts-chat-tools-menu ts-chat-tools-${type}-panel`,
    );
    panel.hidden = true;
    panel.setAttribute("role", "menu");
    panel.setAttribute("aria-label", copy()[titleKey]);
    panel.id = `ts-chat-tools-${type}-${sequence}`;
    const titleId = `ts-chat-tools-${type}-title-${sequence}`;
    panel.setAttribute("aria-labelledby", titleId);
    const title = element(documentRef, "p", "ts-chat-tools-menu-title", copy()[titleKey]);
    title.id = titleId;
    panel.append(title);
    const items = new Map();
    for (const action of actions) {
      const itemButton = element(documentRef, "button", "ts-chat-tools-menu-item");
      itemButton.type = "button";
      itemButton.setAttribute("role", "menuitem");
      itemButton.tabIndex = -1;
      itemButton.dataset.chatToolAction = action.id;
      const mark = element(documentRef, "span", "ts-chat-tools-menu-mark", actionMark(action.id));
      mark.setAttribute("aria-hidden", "true");
      if (action.commandId) toolbarIconSlots.push({ host: mark, commandId: action.commandId });
      const label = element(documentRef, "span", "ts-chat-tools-menu-label", copy()[action.id]);
      itemButton.append(mark, label);
      panel.append(itemButton);
      items.set(action.id, { button: itemButton, label });
    }
    menuPanels.set(type, { panel, title, titleKey, items });
    return panel;
  };

  const morePanel = createMenuPanel("more", "moreMenu", MORE_ACTIONS);
  const listPanel = createMenuPanel("list", "listMenu", LIST_ACTIONS);
  const spoilerPanel = createMenuPanel("spoiler", "spoilerMenu", TEXT_EFFECT_ACTIONS);
  const headingPanel = createMenuPanel("heading", "headingMenu", HEADING_ACTIONS);
  moreControl.button.setAttribute("aria-controls", morePanel.id);
  controls.get("list").button.setAttribute("aria-controls", listPanel.id);
  controls.get("spoiler").button.setAttribute("aria-controls", spoilerPanel.id);
  controls.get("heading").button.setAttribute("aria-controls", headingPanel.id);

  const linkControl = controls.get("link");
  const linkPanel = element(documentRef, "div", "ts-chat-tools-popover ts-chat-tools-link-panel");
  linkPanel.hidden = true;
  linkPanel.setAttribute("role", "dialog");
  linkPanel.setAttribute("aria-modal", "false");
  linkPanel.id = `ts-chat-tools-link-${sequence}`;
  const linkTitleId = `ts-chat-tools-link-title-${sequence}`;
  linkPanel.setAttribute("aria-labelledby", linkTitleId);
  const linkTitle = element(documentRef, "p", "ts-chat-tools-menu-title", copy().linkTitle);
  linkTitle.id = linkTitleId;
  const linkForm = element(documentRef, "div", "ts-chat-tools-link-form");
  const linkLabel = element(documentRef, "label", "ts-chat-tools-field");
  const linkLabelText = element(documentRef, "span", "ts-chat-tools-field-label", copy().linkLabel);
  const linkTextInput = element(documentRef, "input", "ts-chat-tools-field-input");
  linkTextInput.type = "text";
  linkTextInput.autocomplete = "off";
  linkTextInput.placeholder = copy().linkLabelPlaceholder;
  linkLabel.append(linkLabelText, linkTextInput);
  const linkUrlLabel = element(documentRef, "label", "ts-chat-tools-field");
  const linkUrlText = element(documentRef, "span", "ts-chat-tools-field-label", copy().linkUrl);
  const linkUrlInput = element(documentRef, "input", "ts-chat-tools-field-input");
  linkUrlInput.type = "url";
  linkUrlInput.inputMode = "url";
  linkUrlInput.autocomplete = "url";
  linkUrlInput.spellcheck = false;
  linkUrlInput.value = "https://";
  linkUrlLabel.append(linkUrlText, linkUrlInput);
  const linkError = element(documentRef, "p", "ts-chat-tools-error", copy().invalidLink);
  linkError.hidden = true;
  linkError.setAttribute("role", "alert");
  const linkActions = element(documentRef, "div", "ts-chat-tools-form-actions");
  const cancelLink = element(documentRef, "button", "ts-chat-tools-secondary", copy().cancel);
  cancelLink.type = "button";
  const applyLink = element(documentRef, "button", "ts-chat-tools-primary", copy().applyLink);
  applyLink.type = "button";
  linkActions.append(cancelLink, applyLink);
  linkForm.append(linkLabel, linkUrlLabel, linkError, linkActions);
  linkPanel.append(linkTitle, linkForm);
  linkControl.button.setAttribute("aria-controls", linkPanel.id);

  form.insertBefore(toolbar, input);
  form.insertBefore(compose, input);
  compose.append(autocomplete);
  compose.append(input);
  compose.append(emojiTrigger);
  if (submitButton) compose.append(submitButton);
  compose.append(liveRegion);
  form.append(emojiPanel, listPanel, spoilerPanel, headingPanel, morePanel, linkPanel);
  form.classList.add("chat-tools-mounted");
  form.dataset.chatToolsMounted = "true";

  const loadToolbarIcons = () => {
    void loadNativeSlashCommands().then((commands) => {
      if (destroyed) return;
      const byId = new Map(commands.map((command) => [command.id, command]));
      for (const { host, commandId } of toolbarIconSlots) {
        const icon = commandSvgIcon(documentRef, byId.get(commandId)?.icon?.markup);
        if (icon) host.replaceChildren(icon);
      }
    }).catch(() => {
      // Keep the compact glyph fallbacks if the native icon catalog is unavailable.
    });
  };

  const announce = (textValue) => {
    liveRegion.textContent = "";
    liveRegion.textContent = textValue;
  };

  const resizeInput = () => {
    if (!(input instanceof HTMLTextAreaElement)) return;
    input.style.height = "auto";
    const borders = Math.max(0, input.offsetHeight - input.clientHeight);
    const contentHeight = input.scrollHeight + borders;
    input.style.height = `${Math.min(contentHeight, 250)}px`;
    input.style.overflowY = contentHeight > 250 ? "auto" : "hidden";
  };

  const rememberSelection = () => {
    rememberedSelection = selectionFor(input, rememberedSelection);
  };

  const currentSelection = () => selectionFor(input, rememberedSelection);

  const autocompleteOptionId = (index) => `${autocompleteId}-option-${index}`;

  const emojiPreview = (emoji) => {
    const image = documentRef.createElement("img");
    image.className = "ts-chat-message-content-emoji";
    image.alt = emoji.unicode || "";
    image.draggable = false;
    if (emoji.svgContent) {
      const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" role="img">${emoji.svgContent}</svg>`;
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    } else {
      image.src = "/client-placeholder.svg";
    }
    return image;
  };

  const nativeSlashIcon = (command) => {
    if (!command.icon?.markup) return null;
    const template = documentRef.createElement("template");
    template.innerHTML = command.icon.markup;
    const icon = template.content.firstElementChild;
    if (!(icon instanceof SVGElement)) return null;
    icon.classList.add("tsv-icon", "ts-markdown-snippet-icon");
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("focusable", "false");
    return icon;
  };

  const makeAutocompleteItem = (type, item, index) => {
    const entry = element(
      documentRef,
      "li",
      type === "emoji"
        ? "tsv-item ts-emoji-autocomplete-item"
        : type === "user"
          ? "tsv-item ts-user-autocomplete-item"
          : "tsv-item ts-markdown-snippet-autocomplete-item",
    );
    entry.id = autocompleteOptionId(index);
    entry.dataset.autocompleteIndex = String(index);
    entry.dataset.autocompleteType = type;
    entry.setAttribute("role", "option");
    entry.setAttribute("aria-selected", index === 0 ? "true" : "false");
    if (type === "user" && index === 0 && item.id === "_") {
      entry.classList.add("section-end");
    }

    if (type === "emoji") {
      entry.append(emojiPreview(item));
      entry.append(documentRef.createTextNode(`:${item.shortcodes?.[0] || ""}:`));
      return entry;
    }

    const container = element(documentRef, "div", "tsv-item-container");
    const content = element(documentRef, "div", "tsv-item-content");
    if (type === "user") {
      const avatar = documentRef.createElement("img");
      avatar.className = "ts-user-autocomplete-avatar";
      avatar.src = item.avatar || "/client-placeholder.svg";
      avatar.alt = "";
      avatar.draggable = false;
      const text = element(documentRef, "div", "tsv-item-text tsv-flex-grow");
      text.append(element(
        documentRef,
        "div",
        "tsv-text-truncate",
        `@${item.displayName || item.alias || item.originalName || item.id}`,
      ));
      content.append(avatar, text);
      container.append(content);
      if (item.detailText) {
        const detail = element(documentRef, "div", "tsv-item-content");
        detail.append(element(
          documentRef,
          "div",
          "tsv-item-text-additional tsv-text-truncate",
          item.detailText,
        ));
        container.append(detail);
      }
    } else {
      const text = element(
        documentRef,
        "div",
        "tsv-item-text tsv-flex-grow ts-markdown-snippet-row",
      );
      text.append(element(documentRef, "span", "ts-markdown-snippet-command", `/${item.id}`));
      const icon = nativeSlashIcon(item);
      if (icon) text.append(icon);
      text.append(element(documentRef, "span", "ts-markdown-snippet-label", item.label));
      content.append(text);
      container.append(content);
      if (item.description) {
        const detail = element(documentRef, "div", "tsv-item-content");
        detail.append(element(
          documentRef,
          "div",
          "tsv-item-text-additional tsv-text-truncate ts-markdown-snippet-description",
          item.description,
        ));
        container.append(detail);
      }
    }
    entry.append(container);
    return entry;
  };

  const updateAutocompleteSelection = (index) => {
    if (!autocompleteState?.items.length) return;
    const next = Math.max(0, Math.min(autocompleteState.items.length - 1, index));
    autocompleteState.index = next;
    for (const option of autocomplete.querySelectorAll("[role=option]")) {
      const selected = Number(option.dataset.autocompleteIndex) === next;
      option.classList.toggle("selected", selected);
      option.setAttribute("aria-selected", String(selected));
    }
    input.setAttribute("aria-activedescendant", autocompleteOptionId(next));
    const selected = Array.from(autocomplete.querySelectorAll("[role=option]"))
      .find(option => Number(option.dataset.autocompleteIndex) === next);
    if (!selected) return;
    const top = selected.offsetTop;
    const bottom = top + selected.offsetHeight;
    if (top < autocomplete.scrollTop) autocomplete.scrollTop = top;
    else if (bottom > autocomplete.scrollTop + autocomplete.clientHeight) {
      autocomplete.scrollTop = bottom - autocomplete.clientHeight;
    }
  };

  const closeAutocomplete = () => {
    autocompleteRequestId += 1;
    autocompleteState = null;
    autocomplete.classList.add("closed");
    autocomplete.replaceChildren();
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };

  const renderAutocomplete = (next) => {
    autocompleteState = { ...next, index: 0 };
    const list = element(documentRef, "div", "tsv-list");
    if (next.type === "emoji") {
      const filter = element(documentRef, "div", "ts-autocomplete-filter");
      filter.append(documentRef.createTextNode(`${copy().emojiMatching}: `));
      filter.append(element(documentRef, "span", "", next.query));
      list.append(filter);
    }
    const options = element(documentRef, "ul", "ts-autocomplete-list");
    next.items.forEach((item, index) => {
      const option = makeAutocompleteItem(next.type, item, index);
      option.addEventListener("mouseover", () => updateAutocompleteSelection(index));
      option.addEventListener("mousedown", (event) => event.preventDefault());
      option.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        applyAutocomplete(index);
      });
      options.append(option);
    });
    list.append(options);
    autocomplete.replaceChildren(list);
    autocomplete.classList.remove("closed");
    input.setAttribute("aria-expanded", "true");
    updateAutocompleteSelection(0);
  };

  const applyAutocomplete = (index = autocompleteState?.index ?? 0) => {
    const current = autocompleteState;
    const item = current?.items[index];
    if (!current || !item) return false;
    const liveRange = detectChatAutocomplete(
      input.value,
      input.selectionStart,
      input.selectionStart,
      input.selectionEnd,
    );
    const range = liveRange?.type === current.type ? liveRange : current.range;
    const insertion = autocompleteInsertion(current.type, item);
    const result = applyAutocompleteInsertion(input.value, range, insertion);
    closeAutocomplete();
    input.value = result.value;
    input.setSelectionRange(result.selectionStart, result.selectionEnd);
    input.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: insertion.text,
    }));
    input.focus({ preventScroll: true });
    return true;
  };

  const refreshAutocomplete = async () => {
    if (destroyed || documentRef.activeElement !== input) {
      closeAutocomplete();
      return;
    }
    const range = detectChatAutocomplete(
      input.value,
      input.selectionStart,
      input.selectionStart,
      input.selectionEnd,
    );
    if (!range) {
      closeAutocomplete();
      return;
    }
    const requestId = ++autocompleteRequestId;
    try {
      let items;
      if (range.type === "emoji") {
        const catalog = await loadNativeEmojiCatalog();
        items = searchNativeEmojis(catalog, range.query, 10);
      } else if (range.type === "user") {
        const clients = typeof options.getClients === "function"
          ? options.getClients()
          : options.clients;
        items = findUserAutocompleteItems(clients, range.query, {
          currentChannelId: typeof options.getCurrentChannelId === "function"
            ? options.getCurrentChannelId()
            : options.currentChannelId,
          selfClientId: typeof options.getSelfClientId === "function"
            ? options.getSelfClientId()
            : options.selfClientId,
          copy: copy(),
        });
      } else {
        const commands = await loadNativeSlashCommands();
        items = searchSlashCommands(commands, range.query, language, 10);
      }
      if (requestId !== autocompleteRequestId || destroyed) return;
      const currentRange = detectChatAutocomplete(
        input.value,
        input.selectionStart,
        input.selectionStart,
        input.selectionEnd,
      );
      if (!currentRange
        || currentRange.type !== range.type
        || currentRange.from !== range.from
        || currentRange.to !== range.to) return;
      if (!items.length) {
        closeAutocomplete();
        return;
      }
      renderAutocomplete({ ...range, items });
    } catch {
      if (requestId === autocompleteRequestId) closeAutocomplete();
    }
  };

  const updateVisibility = () => {
    if (destroyed) return;
    visibilityMode = normalizeToolbarVisibility(form.dataset.toolbarVisibility, visibilityMode);
    const focusInside = documentRef.activeElement === input || toolbar.contains(documentRef.activeElement);
    const shouldShow = visibilityMode === TOOLBAR_VISIBILITY.ALWAYS_VISIBLE
      || (visibilityMode === TOOLBAR_VISIBILITY.DYNAMIC && (input.value.length > 0 || focusInside || Boolean(openBinding)));
    toolbar.hidden = !shouldShow;
    form.dataset.chatToolsVisible = String(shouldShow);
    if (!shouldShow) closePopover(false);
  };

  const updateRichTextMode = () => {
    const enabled = form.dataset.richText !== "disabled";
    toolbar.dataset.richText = enabled ? "enabled" : "disabled";
    for (const control of controls.values()) {
      control.button.disabled = !enabled;
      control.wrapper.classList.toggle("is-rich-text-disabled", !enabled);
    }
    moreControl.button.disabled = !enabled;
  };

  const closePopover = (restoreFocus = true) => {
    if (!openBinding) return;
    const binding = openBinding;
    openBinding = null;
    binding.panel.hidden = true;
    binding.trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus && !destroyed) binding.trigger.focus({ preventScroll: true });
    updateVisibility();
  };

  const focusableMenuItems = (panel) => Array.from(panel.querySelectorAll("[role=menuitem], button, input:not([disabled])"))
    .filter((node) => !node.hidden && !node.closest("[hidden]"));

  const moveMenuFocus = (event, panel, columns = 1) => {
    const items = focusableMenuItems(panel);
    const index = items.indexOf(documentRef.activeElement);
    if (!items.length || index < 0) return;
    let next = index;
    if (event.key === "ArrowDown") next += columns;
    else if (event.key === "ArrowUp") next -= columns;
    else if (event.key === "ArrowRight") next += 1;
    else if (event.key === "ArrowLeft") next -= 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    next = (next + items.length) % items.length;
    items[next].focus({ preventScroll: true });
  };

  const openPopover = (binding, firstTarget) => {
    if (openBinding && openBinding !== binding) closePopover(false);
    openBinding = binding;
    binding.panel.hidden = false;
    binding.trigger.setAttribute("aria-expanded", "true");
    updateVisibility();
    const target = firstTarget || focusableMenuItems(binding.panel)[0];
    target?.focus({ preventScroll: true });
  };

  for (const action of primaryActions) {
    const button = actionButtons.get(action.id);
    button.addEventListener("mousedown", (event) => event.preventDefault());
  }
  moreControl.button.addEventListener("mousedown", (event) => event.preventDefault());

  const applyAction = (actionId) => {
    rememberSelection();
    const selection = currentSelection();
    const markerActions = {
      bold: ["**", "**"],
      italic: ["*", "*"],
      strike: ["~~", "~~"],
      underline: ["++", "++"],
      inlineCode: ["`", "`"],
      spoiler: ["||", "||"],
      highlight: ["==", "=="],
      superscript: ["^", "^"],
      subscript: ["~", "~"],
    };
    if (markerActions[actionId]) {
      const [open, close] = markerActions[actionId];
      insertWrapped(input, selection, open, close, copy().textPlaceholder);
    } else if (actionId === "quote") {
      applyLinePrefix(input, selection, "> ", QUOTE_PREFIX_PATTERNS);
    } else if (actionId === "bulletList") {
      applyLinePrefix(input, selection, "- ", LIST_PREFIX_PATTERNS);
    } else if (actionId === "orderedList") {
      applyLinePrefix(input, selection, "1. ", LIST_PREFIX_PATTERNS);
    } else if (actionId === "taskList") {
      applyLinePrefix(input, selection, "- [ ] ", LIST_PREFIX_PATTERNS);
    } else if (actionId?.startsWith("heading")) {
      const level = Number(actionId.slice("heading".length));
      if (Number.isInteger(level) && level >= 1 && level <= 6) {
        applyLinePrefix(input, selection, `${"#".repeat(level)} `, HEADING_PREFIX_PATTERNS);
      }
    } else if (actionId === "codeBlock") {
      insertCodeBlock(input, selection, copy().messagePlaceholder);
    } else if (actionId === "table") {
      insertStandaloneBlock(
        input,
        selection,
        "| Column 1 | Column 2 |\n| --- | --- |\n|  |  |",
      );
    } else if (actionId === "horizontalRule") {
      insertStandaloneBlock(input, selection, "---");
    }
    rememberSelection();
    announce(copy().actionDone);
  };

  const popoverTriggerActions = new Set([
    "emoji",
    "link",
    "list",
    "spoiler",
    "heading",
    "more",
  ]);
  const onFormToolbarClick = (event) => {
    const clicked = event.target.closest("button[data-chat-tool-action]");
    if (!clicked || !form.contains(clicked)) return;
    const actionId = clicked.dataset.chatToolAction;
    if (clicked.closest(".ts-chat-tools-popover")) {
      if (!clicked.classList.contains("ts-chat-tools-menu-item")) return;
    } else if (!toolbar.contains(clicked)) {
      return;
    } else if (popoverTriggerActions.has(actionId)) {
      return;
    }
    event.preventDefault();
    applyAction(actionId);
    closePopover(false);
    input.focus({ preventScroll: true });
  };
  form.addEventListener("click", onFormToolbarClick);

  const emojiBinding = { trigger: emojiTrigger, panel: emojiPanel, type: "emoji" };
  const moreBinding = { trigger: moreControl.button, panel: morePanel, type: "more" };
  const linkBinding = { trigger: linkControl.button, panel: linkPanel, type: "link" };
  const menuBindings = [
    { trigger: controls.get("list").button, panel: listPanel, type: "list" },
    { trigger: controls.get("spoiler").button, panel: spoilerPanel, type: "spoiler" },
    { trigger: controls.get("heading").button, panel: headingPanel, type: "heading" },
  ];

  emojiTrigger.addEventListener("mousedown", (event) => event.preventDefault());
  emojiTrigger.addEventListener("click", () => {
    rememberSelection();
    if (openBinding === emojiBinding) closePopover();
    else openPopover(emojiBinding, emojiButtons[0]);
  });
  moreControl.button.addEventListener("click", () => {
    rememberSelection();
    if (openBinding === moreBinding) closePopover();
    else openPopover(moreBinding, focusableMenuItems(morePanel)[0]);
  });
  for (const binding of menuBindings) {
    binding.trigger.addEventListener("click", () => {
      rememberSelection();
      if (openBinding === binding) closePopover();
      else openPopover(binding, focusableMenuItems(binding.panel)[0]);
    });
  }

  linkControl.button.addEventListener("click", () => {
    rememberSelection();
    if (openBinding === linkBinding) {
      closePopover();
      return;
    }
    const selection = currentSelection();
    const selected = input.value.slice(selection.start, selection.end).trim();
    linkTextInput.value = selected;
    linkUrlInput.value = "https://";
    linkError.hidden = true;
    openPopover(linkBinding, selected ? linkUrlInput : linkTextInput);
  });

  emojiGrid.addEventListener("click", (event) => {
    const button = event.target.closest(".ts-chat-tools-emoji");
    if (!button) return;
    const selection = currentSelection();
    replaceRange(input, button.dataset.emoji, selection.start, selection.end, selection.start + button.dataset.emoji.length);
    rememberSelection();
    announce(copy().emojiInserted);
    closePopover(false);
    input.focus({ preventScroll: true });
  });
  emojiGrid.addEventListener("mousedown", (event) => {
    if (event.target.closest(".ts-chat-tools-emoji")) event.preventDefault();
  });

  const closeLink = (restoreFocus = true) => {
    if (openBinding === linkBinding) closePopover(restoreFocus);
  };

  const submitLink = () => {
    const selection = currentSelection();
    const label = linkTextInput.value.trim();
    const url = linkUrlInput.value.trim();
    if (!isSafeLink(url)) {
      linkError.hidden = false;
      linkUrlInput.focus({ preventScroll: true });
      return;
    }
    const finalLabel = label || url;
    const inserted = `[${finalLabel}](${url})`;
    replaceRange(input, inserted, selection.start, selection.end, selection.start + inserted.length);
    rememberSelection();
    announce(copy().linkInserted);
    closeLink(false);
    input.focus({ preventScroll: true });
  };

  applyLink.addEventListener("click", submitLink);
  cancelLink.addEventListener("click", () => closeLink());
  for (const field of [linkTextInput, linkUrlInput]) {
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submitLink();
      }
    });
  }

  const onPopoverKeydown = (event) => {
    if (!openBinding) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closePopover();
      return;
    }
    if (openBinding.type === "emoji") moveMenuFocus(event, emojiPanel, 6);
    else if (openBinding.type !== "link") moveMenuFocus(event, openBinding.panel, 1);
    else if (openBinding.type === "link" && event.key === "Tab") {
      const items = focusableMenuItems(linkPanel);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && documentRef.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && documentRef.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };
  form.addEventListener("keydown", onPopoverKeydown);

  const onToolbarArrow = (event) => {
    if (openBinding || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(toolbar.querySelectorAll(":scope > .ts-chat-tools-control > .ts-chat-input-edit-toolbar-button"));
    const index = buttons.indexOf(documentRef.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0
      : event.key === "End" ? buttons.length - 1
        : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus({ preventScroll: true });
    buttons[next].scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  toolbar.addEventListener("keydown", onToolbarArrow);

  const onInputShortcut = (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const action = primaryActions.find((item) => item.shortcut?.keys === event.key.toLowerCase());
    if (!action) return;
    event.preventDefault();
    if (action.id === "link") linkControl.button.click();
    else applyAction(action.id);
  };

  const onSubmitKeydown = (event) => {
    const enters = event.key === "Enter" || event.code === "NumpadEnter";
    if (!enters || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey
      || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    form.requestSubmit();
  };

  const onAutocompleteKeydown = (event) => {
    if (!autocompleteState || autocomplete.classList.contains("closed")) return;
    if (event.isComposing || event.keyCode === 229) return;
    const enters = event.key === "Enter" || event.key === "Tab" || event.code === "NumpadEnter";
    if (enters) {
      event.preventDefault();
      event.stopImmediatePropagation();
      applyAutocomplete();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeAutocomplete();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressAutocompleteRefreshUntil = performance.now() + 250;
      updateAutocompleteSelection(nextChatAutocompleteIndex(
        autocompleteState.index,
        autocompleteState.items.length,
        event.key === "ArrowDown" ? 1 : -1,
      ));
    }
  };

  const onInputChange = () => {
    resizeInput();
    rememberSelection();
    updateVisibility();
    void refreshAutocomplete();
  };
  const onInputFocus = () => {
    resizeInput();
    updateVisibility();
    void refreshAutocomplete();
  };
  const onInputBlur = () => setTimeout(() => {
    updateVisibility();
    if (documentRef.activeElement !== input && !autocomplete.contains(documentRef.activeElement)) {
      closeAutocomplete();
    }
  }, 0);
  const onSelectionChange = () => {
    if (documentRef.activeElement === input) {
      rememberSelection();
      if (performance.now() >= suppressAutocompleteRefreshUntil) void refreshAutocomplete();
    }
  };
  const onOutsidePointer = (event) => {
    if (openBinding
      && !toolbar.contains(event.target)
      && !openBinding.panel.contains(event.target)) {
      closePopover(false);
    }
    if (autocompleteState && !autocomplete.contains(event.target) && event.target !== input) {
      closeAutocomplete();
    }
  };
  const onGlobalKey = (event) => {
    if (event.key === "Escape" && openBinding) {
      event.preventDefault();
      closePopover();
    } else if (event.key === "Escape" && autocompleteState) {
      closeAutocomplete();
    }
  };
  const onFormReset = () => setTimeout(() => {
    closeAutocomplete();
    resizeInput();
    updateVisibility();
  }, 0);

  input.addEventListener("input", onInputChange);
  input.addEventListener("focus", onInputFocus);
  input.addEventListener("blur", onInputBlur);
  input.addEventListener("keydown", onAutocompleteKeydown);
  input.addEventListener("keydown", onInputShortcut);
  input.addEventListener("keydown", onSubmitKeydown);
  input.addEventListener("click", onSelectionChange);
  input.addEventListener("keyup", onSelectionChange);
  input.addEventListener("select", onSelectionChange);
  form.addEventListener("reset", onFormReset);
  documentRef.addEventListener("pointerdown", onOutsidePointer, true);
  documentRef.addEventListener("keydown", onGlobalKey);

  const languageObserver = new MutationObserver(() => {
    controller.setLanguage(documentRef.documentElement.dataset.language);
  });
  languageObserver.observe(documentRef.documentElement, { attributes: true, attributeFilter: ["data-language", "lang"] });

  const visibilityObserver = new MutationObserver(() => {
    visibilityMode = normalizeToolbarVisibility(form.dataset.toolbarVisibility, visibilityMode);
    updateRichTextMode();
    updateVisibility();
  });
  visibilityObserver.observe(form, { attributes: true, attributeFilter: ["data-toolbar-visibility", "data-rich-text"] });

  const controller = {
    get mode() {
      return visibilityMode;
    },
    get language() {
      return language;
    },
    get toolbar() {
      return toolbar;
    },
    setVisibility(value) {
      const next = normalizeToolbarVisibility(value, visibilityMode);
      form.dataset.toolbarVisibility = next;
      visibilityMode = next;
      updateVisibility();
      return visibilityMode;
    },
    setLanguage(value) {
      language = normalizeLanguage(value);
      const labels = copy();
      toolbar.setAttribute("aria-label", labels.toolbar);
      autocomplete.setAttribute("aria-label", labels.autocomplete);
      for (const action of primaryActions) setButtonLabel(actionButtons.get(action.id), labels[action.id]);
      setButtonLabel(moreControl.button, labels.more);
      setButtonLabel(emojiTrigger, labels.emoji);
      moreControl.button.querySelector(".ts-chat-tools-more-label").textContent = labels.more;
      emojiTitle.textContent = labels.emojiMenu;
      emojiPanel.setAttribute("aria-label", labels.emojiMenu);
      for (const menu of menuPanels.values()) {
        menu.title.textContent = labels[menu.titleKey];
        menu.panel.setAttribute("aria-label", labels[menu.titleKey]);
        for (const [actionId, item] of menu.items) {
          item.label.textContent = labels[actionId];
        }
      }
      linkTitle.textContent = labels.linkTitle;
      linkPanel.setAttribute("aria-label", labels.linkTitle);
      linkLabelText.textContent = labels.linkLabel;
      linkUrlText.textContent = labels.linkUrl;
      linkTextInput.placeholder = labels.linkLabelPlaceholder;
      linkError.textContent = labels.invalidLink;
      cancelLink.textContent = labels.cancel;
      applyLink.textContent = labels.applyLink;
      return language;
    },
    renderMarkdown(target, value, renderOptions = {}) {
      return renderChatMarkdown(target, value, { language, ...renderOptions });
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      closePopover(false);
      languageObserver.disconnect();
      visibilityObserver.disconnect();
      input.removeEventListener("input", onInputChange);
      input.removeEventListener("focus", onInputFocus);
      input.removeEventListener("blur", onInputBlur);
      input.removeEventListener("keydown", onAutocompleteKeydown);
      input.removeEventListener("keydown", onInputShortcut);
      input.removeEventListener("keydown", onSubmitKeydown);
      input.removeEventListener("click", onSelectionChange);
      input.removeEventListener("keyup", onSelectionChange);
      input.removeEventListener("select", onSelectionChange);
      form.removeEventListener("reset", onFormReset);
      form.removeEventListener("click", onFormToolbarClick);
      form.removeEventListener("keydown", onPopoverKeydown);
      documentRef.removeEventListener("pointerdown", onOutsidePointer, true);
      documentRef.removeEventListener("keydown", onGlobalKey);
      form.replaceChildren(...originalChildren);
      form.className = originalClassName;
      closeAutocomplete();
      input.removeAttribute("aria-autocomplete");
      input.removeAttribute("aria-controls");
      input.removeAttribute("aria-expanded");
      input.removeAttribute("aria-activedescendant");
      delete form.dataset.chatToolsMounted;
      delete form.dataset.chatToolsVisible;
      if (originalVisibility === null) delete form.dataset.toolbarVisibility;
      else form.setAttribute("data-toolbar-visibility", originalVisibility);
      mountedForms.delete(form);
    },
  };

  mountedForms.set(form, { controller });
  controller.setLanguage(language);
  updateRichTextMode();
  resizeInput();
  updateVisibility();
  loadToolbarIcons();
  return controller;
}

function actionMark(actionId) {
  return {
    bold: "B",
    italic: "I",
    strike: "S",
    underline: "U",
    link: "↗",
    inlineCode: "<>",
    quote: "❯",
    codeBlock: "{ }",
    bulletList: "•",
    orderedList: "1.",
    taskList: "☑",
    spoiler: "◌",
    highlight: "▤",
    superscript: "x²",
    subscript: "x₂",
    heading: "H",
    heading1: "H1",
    heading2: "H2",
    heading3: "H3",
    heading4: "H4",
    heading5: "H5",
    heading6: "H6",
    table: "▦",
    horizontalRule: "―",
  }[actionId] || "•";
}

export { TOOLBAR_VISIBILITY, normalizeToolbarVisibility };
