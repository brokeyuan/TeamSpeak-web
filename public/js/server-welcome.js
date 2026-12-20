import { renderParsedText } from "./markdown-help.js";
import { isTs3ImageSource, parseTs3ImageSource } from "./markdown-image-source.js";

const INLINE_TAGS = Object.freeze({ b: "strong", i: "em", u: "u", s: "s", strike: "s", code: "code" });
const BLOCK_TAGS = new Set([
  ...Object.keys(INLINE_TAGS),
  "color",
  "size",
  "url",
  "align",
  "center",
  "left",
  "right",
  "quote",
  "hr",
  "img",
  "list",
]);
const TOKEN = /\[(\/?)(\*|[a-z][a-z0-9]*)(?:=([^\]\r\n]+))?\]/gi;
const IMAGE_WIDTH_LIMIT = 4096;
const IMAGE_HEIGHT_LIMIT = 4096;

function addText(stack, value) {
  if (!value) return;
  stack.at(-1).children.push(value);
}

function closeItem(stack, position) {
  if (stack.at(-1)?.name !== "*") return;
  stack.pop().end = position;
}

export function parseServerWelcomeBBCode(text) {
  const source = String(text ?? "");
  const root = { children: [] };
  const stack = [root];
  let cursor = 0;
  for (const match of source.matchAll(TOKEN)) {
    const [, close, rawName, arg] = match;
    const name = rawName.toLowerCase();
    if (name !== "*" && !BLOCK_TAGS.has(name)) continue;
    if (name === "*" && close) continue;
    if (name === "*" && !stack.some(item => item.name === "list")) continue;
    if (close && stack.at(-1)?.name !== name && !(name === "list" && stack.at(-1)?.name === "*")) continue;
    if (match.index > cursor) addText(stack, source.slice(cursor, match.index));
    cursor = match.index + match[0].length;
    if (!close && name === "*") {
      closeItem(stack, match.index);
      const item = { name, arg, children: [], start: match.index };
      stack.at(-1).children.push(item);
      stack.push(item);
      continue;
    }
    if (close) {
      if (name === "list") closeItem(stack, match.index);
      if (stack.at(-1)?.name !== name) continue;
      stack.pop().end = cursor;
      continue;
    }
    const item = { name, arg, children: [], start: match.index };
    stack.at(-1).children.push(item);
    if (name === "hr") item.end = cursor;
    else stack.push(item);
  }
  if (cursor < source.length) addText(stack, source.slice(cursor));
  return root.children;
}

export function safeServerWelcomeUrl(value, { image = false } = {}) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (image && isTs3ImageSource(raw)) return raw;
  try {
    const candidate = /^[\w-]+(?:\.[\w-]+)+(?:[/:?#]|$)/i.test(raw) && !image
      ? "https://" + raw
      : raw;
    const url = new URL(candidate);
    if (image) return ["http:", "https:"].includes(url.protocol) ? url.href : null;
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function imageDimension(value, kind) {
  if (value === undefined || value === null || value === "") return null;
  const match = String(value).trim().match(/^(\d+(?:\.\d+)?)(px|%)?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = (match[2] ?? "px").toLowerCase();
  const limit = kind === "width" ? IMAGE_WIDTH_LIMIT : IMAGE_HEIGHT_LIMIT;
  if (!Number.isFinite(amount) || amount <= 0 || unit === "px" && amount > limit || unit === "%" && amount > 100) {
    return null;
  }
  return `${amount}${unit}`;
}

function imageArgumentAttributes(value) {
  const result = {};
  const attributes = String(value ?? "").matchAll(/(?:^|\s)(width|height|alt)\s*=\s*(".*?"|'.*?'|[^\s]+)/gi);
  for (const [, rawName, rawValue] of attributes) {
    const name = rawName.toLowerCase();
    const unquoted = /^["'].*["']$/.test(rawValue) ? rawValue.slice(1, -1) : rawValue;
    result[name] = unquoted;
  }
  return result;
}

export function parseServerWelcomeImageTag(arg) {
  const source = String(arg ?? "").trim();
  let width = null;
  let height = null;
  const dimensions = source.match(/^(\d+(?:\.\d+)?%?)x(\d+(?:\.\d+)?%?)$/i);
  if (dimensions) {
    width = imageDimension(dimensions[1], "width");
    height = imageDimension(dimensions[2], "height");
  }
  const attributes = imageArgumentAttributes(source);
  width = firstDimension(width, attributes.width, "width");
  height = firstDimension(height, attributes.height, "height");
  const alt = String(attributes.alt ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 160);
  return { alt, height, width };
}

function firstDimension(current, candidate, kind) {
  return current ?? imageDimension(candidate, kind);
}

function makeElement(documentRef, tag, className = "") {
  const element = documentRef.createElement(tag);
  if (className) element.className = className;
  return element;
}

function textNode(documentRef, value) {
  return documentRef.createTextNode(String(value));
}

function setImageState(wrapper, state, detail = "") {
  wrapper.dataset.imageState = state;
  if (state === "loading") wrapper.setAttribute("aria-busy", "true");
  else wrapper.removeAttribute?.("aria-busy");
  if (detail) wrapper.dataset.imageError = detail;
  else delete wrapper.dataset.imageError;
}

function appendImageFailure(documentRef, wrapper, source) {
  setImageState(wrapper, "error", "unavailable");
  const replacement = makeElement(documentRef, "span", "server-welcome-image-error");
  replacement.textContent = source;
  wrapper.replaceChildren(replacement);
}

function createImage(documentRef, source, tag) {
  const image = makeElement(documentRef, "img", "ts-chat-markdown-image server-welcome-image");
  image.alt = tag.alt || "Server image";
  image.draggable = false;
  image.setAttribute("decoding", "async");
  image.setAttribute("loading", "lazy");
  image.setAttribute("referrerpolicy", "no-referrer");
  if (tag.width) {
    if (image.style) image.style.width = tag.width;
    else image.setAttribute("width", tag.width);
  }
  if (tag.height) {
    if (image.style) image.style.height = tag.height;
    else image.setAttribute("height", tag.height);
  }
  return image;
}

function appendImage(documentRef, parent, source, tag, options) {
  const safeSource = safeServerWelcomeUrl(source, { image: true });
  if (!safeSource) {
    parent.append(textNode(documentRef, `[img]${source}[/img]`));
    return;
  }
  const wrapper = makeElement(documentRef, "div", "md-offline-image-preview server-welcome-image-preview");
  wrapper.draggable = false;
  const image = createImage(documentRef, safeSource, tag);
  wrapper.append(image);
  parent.append(wrapper);

  let disposed = false;
  let cancelResolution = null;
  wrapper.serverWelcomeImageDispose = () => {
    if (disposed) return;
    disposed = true;
    cancelResolution?.();
  };
  image.addEventListener?.("load", () => setImageState(wrapper, "ready"));
  image.addEventListener?.("error", () => {
    if (!disposed) appendImageFailure(documentRef, wrapper, source);
  });

  if (!isTs3ImageSource(safeSource)) {
    setImageState(wrapper, "loading");
    image.setAttribute("src", safeSource);
    return;
  }
  const resolver = options.imageResolver;
  if (typeof resolver !== "function") {
    appendImageFailure(documentRef, wrapper, source);
    return;
  }
  const parsed = parseTs3ImageSource(safeSource);
  setImageState(wrapper, "loading");
  let resolution;
  try {
    resolution = resolver({
      channelId: options.channelId,
      image,
      parsed,
      source: safeSource,
      wrapper,
    });
  } catch {
    appendImageFailure(documentRef, wrapper, source);
    return;
  }
  Promise.resolve(resolution).then(result => {
    if (disposed) {
      result?.cancel?.();
      return;
    }
    cancelResolution = typeof result?.cancel === "function" ? result.cancel : null;
    const resolved = typeof result === "string" ? result : result?.url || result?.src || "";
    const safeResolved = safeServerWelcomeUrl(resolved, { image: true });
    if (!safeResolved || isTs3ImageSource(safeResolved)) {
      appendImageFailure(documentRef, wrapper, source);
      return;
    }
    image.setAttribute("src", safeResolved);
  }).catch(() => {
    if (!disposed) appendImageFailure(documentRef, wrapper, source);
  });
}

function rawChildrenText(item) {
  return item.children.every(part => typeof part === "string")
    ? item.children.join("")
    : null;
}

function appendWelcomeText(documentRef, parent, value, options, links) {
  if (!value) return;
  const segment = makeElement(documentRef, "span", "server-welcome-text-segment");
  renderParsedText(segment, value, {
    ...options,
    language: options.language,
    links,
    offlinePreview: false,
    preserveEmptyParagraphs: false,
  });
  parent.append(segment);
}

function appendItems(documentRef, parent, items, value, options, depth = 0, literal = false, links = true) {
  for (const item of items) {
    if (typeof item === "string") {
      if (literal) parent.append(textNode(documentRef, item));
      else appendWelcomeText(documentRef, parent, item, options, links);
      continue;
    }
    if (item.end === undefined || depth >= 20) {
      parent.append(textNode(documentRef, value.slice(item.start, item.end)));
      continue;
    }
    const { name, arg, children } = item;
    if (name === "img") {
      const source = rawChildrenText(item);
      if (source === null || !source.trim()) parent.append(textNode(documentRef, value.slice(item.start, item.end)));
      else appendImage(documentRef, parent, source.trim(), parseServerWelcomeImageTag(arg), options);
      continue;
    }
    if (name === "list") {
      const ordered = String(arg ?? "").trim() === "1";
      const list = makeElement(documentRef, ordered ? "ol" : "ul", "server-welcome-list");
      const entries = children.filter(child => typeof child !== "string" && child.name === "*" && child.end !== undefined);
      for (const entry of entries) {
        const listItem = makeElement(documentRef, "li", "server-welcome-list-item");
        appendItems(documentRef, listItem, entry.children, value, options, depth + 1, false, links);
        list.append(listItem);
      }
      const loose = children.filter(child => typeof child === "string" && child.trim());
      for (const entry of loose) {
        const listItem = makeElement(documentRef, "li", "server-welcome-list-item is-loose");
        appendItems(documentRef, listItem, [entry], value, options, depth + 1, false, links);
        list.append(listItem);
      }
      parent.append(list);
      continue;
    }
    if (name === "*") {
      appendItems(documentRef, parent, children, value, options, depth + 1, literal, links);
      continue;
    }
    const alignment = name === "align" ? String(arg ?? "").toLowerCase() : name;
    const align = ["left", "center", "right", "justify"].includes(alignment);
    const url = links && name === "url"
      ? safeServerWelcomeUrl(arg ?? (children.every(part => typeof part === "string") ? children.join("") : ""))
      : null;
    const element = makeElement(
      documentRef,
      url ? "a" : INLINE_TAGS[name] ?? (name === "hr" ? "hr" : name === "quote" ? "blockquote" : align ? "div" : "span"),
    );
    if (align) element.style.textAlign = alignment;
    if (name === "color" && /^(?:#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]{3,20})$/i.test(arg ?? "")) {
      element.style.color = arg;
    }
    if (name === "size" && /^[1-9]\d?$/.test(arg ?? "")) element.style.fontSize = Math.min(Number(arg), 64) + "px";
    if (url) {
      element.href = url;
      element.target = "_blank";
      element.rel = "noopener noreferrer";
    }
    if (name === "code") {
      const contentStart = value.indexOf("]", item.start) + 1;
      const contentEnd = item.end - "[/code]".length;
      element.textContent = value.slice(contentStart, Math.max(contentStart, contentEnd));
    } else {
      appendItems(
        documentRef,
        element,
        children,
        value,
        options,
        depth + 1,
        name === "url" && !arg,
        links && name !== "url",
      );
    }
    parent.append(element);
  }
}

function disposeImages(root) {
  const pending = [...(root.children ?? [])];
  while (pending.length) {
    const node = pending.pop();
    node?.serverWelcomeImageDispose?.();
    if (node?.children?.length) pending.push(...node.children);
  }
}

export function renderServerWelcome(target, text, language, options = {}) {
  if (!target?.ownerDocument) throw new TypeError("renderServerWelcome target must be an Element");
  const value = String(text ?? "");
  const parts = parseServerWelcomeBBCode(value);
  if (parts.every(part => typeof part === "string")) {
    disposeImages(target);
    renderParsedText(target, value, {
      ...options,
      language,
      links: true,
      offlinePreview: false,
      preserveEmptyParagraphs: false,
    });
    return;
  }
  const documentRef = target.ownerDocument;
  const fragment = documentRef.createDocumentFragment();
  appendItems(documentRef, fragment, parts, value, { ...options, language }, 0, false, true);
  disposeImages(target);
  target.replaceChildren(fragment);
}

export const SERVER_WELCOME_TAGS = Object.freeze([...BLOCK_TAGS, "*"]);
