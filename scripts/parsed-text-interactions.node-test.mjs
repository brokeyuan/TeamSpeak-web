import assert from "node:assert/strict";
import test from "node:test";

import {
  constrainImageTransform,
  createImageTransformState,
  imageTransformPercent,
  mountParsedTextInteractions,
  panImageTransform,
  resetImageTransform,
  zoomImageTransform,
} from "../public/js/parsed-text-interactions.js";

class FakeElement {
  constructor(ownerDocument, tagName, className = "") {
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.children = [];
    this.className = className;
    this.attributes = new Map();
    this.dataset = {};
    this.listeners = new Map();
    this.textContent = "";
    this.hidden = false;
    this.style = {};
    this.viewBox = "";
    this.clientWidth = 400;
    this.clientHeight = 300;
    this.offsetWidth = 400;
    this.offsetHeight = 300;
    this.src = "";
    this.classList = {
      add: (...names) => {
        const values = new Set(this.className.split(/\s+/).filter(Boolean));
        for (const name of names) values.add(name);
        this.className = [...values].join(" ");
      },
      contains: name => this.className.split(/\s+/).includes(name),
      remove: (...names) => {
        const removing = new Set(names);
        this.className = this.className
          .split(/\s+/)
          .filter(value => value && !removing.has(value))
          .join(" ");
      },
    };
  }

  append(...children) {
    for (const child of children) {
      child.parentNode = this;
      this.children.push(child);
    }
  }

  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter(child => child !== this);
    this.parentNode = null;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === "class") this.className = String(value);
    if (name === "viewBox") this.viewBox = String(value);
    if (name === "data-code") this.dataset.code = String(value);
    if (name === "data-mermaid-action") this.dataset.mermaidAction = String(value);
    if (name === "hidden") this.hidden = true;
  }

  getAttribute(name) {
    if (name === "viewBox") return this.viewBox || null;
    if (name === "data-code") return this.dataset.code ?? null;
    if (name === "data-mermaid-action") return this.dataset.mermaidAction ?? null;
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === "hidden") this.hidden = false;
    if (name === "viewBox") this.viewBox = "";
  }

  hasAttribute(name) {
    return this.attributes.has(name);
  }

  toggleAttribute(name) {
    if (this.hasAttribute(name)) {
      this.removeAttribute(name);
      return false;
    }
    this.setAttribute(name, "");
    return true;
  }

  contains(candidate) {
    return candidate === this
      || this.children.some(child => child instanceof FakeElement && child.contains(candidate));
  }

  matches(selector) {
    if (selector.includes(",")) {
      return selector.split(",").some(value => this.matches(value.trim()));
    }
    if (selector.startsWith(".") && !selector.includes("[")) {
      return this.className.split(/\s+/).includes(selector.slice(1));
    }
    if (selector === ".md-spoiler") return this.className.split(/\s+/).includes("md-spoiler");
    if (selector === ".md-codeblock-copy-button") {
      return this.className.split(/\s+/).includes("md-codeblock-copy-button");
    }
    if (selector === ".md-codeblock-with-copy") {
      return this.className.split(/\s+/).includes("md-codeblock-with-copy");
    }
    if (selector === ".ts-parsed-link") return this.className.split(/\s+/).includes("ts-parsed-link");
    if (selector === ".md-mention") return this.className.split(/\s+/).includes("md-mention");
    if (selector === ".md-offline-mermaid-preview") {
      return this.className.split(/\s+/).includes("md-offline-mermaid-preview");
    }
    if (selector === ".md-offline-image-preview") {
      return this.className.split(/\s+/).includes("md-offline-image-preview");
    }
    if (selector === ".md-mermaid-controls") {
      return this.className.split(/\s+/).includes("md-mermaid-controls");
    }
    if (selector === ".md-mermaid-controls__btn[data-mermaid-action]") {
      return this.className.split(/\s+/).includes("md-mermaid-controls__btn")
        && Boolean(this.getAttribute("data-mermaid-action"));
    }
    return false;
  }

  closest(selector) {
    for (let node = this; node instanceof FakeElement; node = node.parentNode) {
      if (node.matches(selector)) return node;
    }
    return null;
  }

  querySelector(selector) {
    for (const child of this.children) {
      if (!(child instanceof FakeElement)) continue;
      if (child.matches(selector)) return child;
      if (selector === "svg" && child.tagName === "svg") return child;
      if (selector === "img" && child.tagName === "img") return child;
      if (selector === "code" && child.tagName === "code") return child;
      if (selector === "pre code" && child.tagName === "pre") {
        const code = child.querySelector("code");
        if (code) return code;
      }
      if (selector === "code[data-code]" && child.tagName === "code" && child.getAttribute("data-code")) {
        return child;
      }
      if (selector === ".md-mermaid-controls__level"
          && child.className.split(/\s+/).includes("md-mermaid-controls__level")) {
        return child;
      }
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter(item => item !== listener));
  }

  dispatchEvent(event) {
    event.target ??= this;
    for (const listener of this.listeners.get(event.type) ?? []) listener(event);
  }

  getBoundingClientRect() {
    return { bottom: 300, height: 300, left: 0, right: 400, top: 0, width: 400 };
  }

  focus() {
    this.focused = true;
  }
}

class FakeDocument {
  constructor() {
    this.documentElement = {
      dataset: { language: "en" },
      lang: "en",
    };
    this.body = this.createElement("body");
    this.defaultView = new FakeElement(this, "window");
    this.listeners = new Map();
  }

  createElement(tagName) {
    const element = new FakeElement(this, tagName);
    element.tagName = tagName;
    return element;
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter(item => item !== listener));
  }

  dispatchEvent(event) {
    for (const listener of this.listeners.get(event.type) ?? []) listener(event);
  }

  querySelector(selector) {
    return this.body.querySelector(selector);
  }
}

function event(type, target, extra = {}) {
  const result = {
    type,
    target,
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
    ...extra,
  };
  return result;
}

function fakeTimer() {
  let nextId = 1;
  const callbacks = new Map();
  return {
    callbacks,
    clearTimeout(id) {
      callbacks.delete(id);
    },
    run(id) {
      const callback = callbacks.get(id);
      callbacks.delete(id);
      callback?.();
    },
    setTimeout(callback, delay) {
      const id = nextId++;
      callbacks.set(id, callback);
      callbacks.get(id).delay = delay;
      return id;
    },
  };
}

function makeCodeBlock(documentRef, source, encoded = null) {
  const root = documentRef.createElement("div");
  root.tagName = "div";
  const wrapper = documentRef.createElement("div");
  wrapper.className = "md-codeblock-with-copy";
  const pre = documentRef.createElement("pre");
  pre.tagName = "pre";
  const code = documentRef.createElement("code");
  code.tagName = "code";
  code.textContent = source;
  if (encoded != null) code.setAttribute("data-code", encoded);
  const button = documentRef.createElement("div");
  button.className = "md-codeblock-copy-button";
  pre.append(code);
  wrapper.append(pre, button);
  root.append(wrapper);
  return { button, code, root, wrapper };
}

function base64Utf8(value) {
  return Buffer.from(value, "utf8").toString("base64");
}

function makeMermaid(documentRef) {
  const root = documentRef.createElement("div");
  const container = documentRef.createElement("div");
  container.className = "md-offline-mermaid-preview";
  const svg = documentRef.createElement("svg");
  svg.tagName = "svg";
  svg.setAttribute("viewBox", "0 0 300 150");
  const controls = documentRef.createElement("div");
  controls.className = "md-mermaid-controls";
  const level = documentRef.createElement("span");
  level.className = "md-mermaid-controls__level";
  level.textContent = "100%";
  const buttons = {};
  for (const action of ["zoom-in", "zoom-out", "reset", "fullscreen"]) {
    const button = documentRef.createElement("button");
    button.className = "md-mermaid-controls__btn";
    button.setAttribute("data-mermaid-action", action);
    buttons[action] = button;
    controls.append(button);
  }
  controls.append(level);
  container.append(svg, controls);
  root.append(container);
  return { buttons, container, level, root, svg };
}

function makeImage(documentRef, { controls = true } = {}) {
  const root = documentRef.createElement("div");
  const container = documentRef.createElement("div");
  container.className = "md-offline-image-preview";
  const image = documentRef.createElement("img");
  image.tagName = "img";
  image.setAttribute("src", "/api/channel-file/example");
  image.setAttribute("alt", "preview");
  image.setAttribute("title", "Preview title");
  image.src = "/api/channel-file/example";
  const buttons = {};
  const level = documentRef.createElement("span");
  level.className = "md-mermaid-controls__level";
  level.textContent = "100%";
  if (controls) {
    const controlHost = documentRef.createElement("div");
    controlHost.className = "md-mermaid-controls";
    for (const action of ["zoom-in", "zoom-out", "reset", "fullscreen"]) {
      const button = documentRef.createElement("button");
      button.className = "md-mermaid-controls__btn";
      button.setAttribute("data-mermaid-action", action);
      buttons[action] = button;
      controlHost.append(button);
    }
    controlHost.append(level);
    container.append(image, controlHost);
  } else {
    container.append(image);
  }
  root.append(container);
  return { buttons, container, image, level, root };
}

test("spoilers and mentions work through one delegated mount", () => {
  const documentRef = new FakeDocument();
  const root = documentRef.createElement("div");
  const spoiler = documentRef.createElement("span");
  spoiler.className = "md-spoiler";
  const mention = documentRef.createElement("span");
  mention.className = "md-mention";
  mention.setAttribute("data-userid", "42");
  mention.setAttribute("data-type", "numeric");
  root.append(spoiler, mention);

  const mentions = [];
  const dispose = mountParsedTextInteractions(root, {
    document: documentRef,
    onMention: context => mentions.push(context),
  });
  const spoilerEvent = event("click", spoiler);
  root.dispatchEvent(spoilerEvent);
  assert.equal(spoiler.hasAttribute("visible"), true);
  assert.equal(spoilerEvent.defaultPrevented, true);

  const mentionEvent = event("click", mention);
  root.dispatchEvent(mentionEvent);
  assert.equal(mentions.length, 1);
  assert.equal(mentions[0].userId, "42");
  assert.equal(mentions[0].type, "numeric");
  assert.equal(mentionEvent.propagationStopped, true);
  dispose();
});

test("code copy decodes UTF-8, falls back to textContent and reports clipboard failure", async () => {
  const documentRef = new FakeDocument();
  const root = documentRef.createElement("div");
  const encoded = makeCodeBlock(documentRef, "fallback", base64Utf8("中文代码 😀"));
  const fallback = makeCodeBlock(documentRef, "fallback text", "not valid base64!");
  root.append(encoded.root, fallback.root);
  const written = [];
  const timer = fakeTimer();
  let failNext = false;
  mountParsedTextInteractions(root, {
    document: documentRef,
    labels: { copied: "已复制", copyFailed: "复制失败" },
    setTimeout: timer.setTimeout,
    clearTimeout: timer.clearTimeout,
    writeClipboard: async value => {
      if (failNext) throw new Error("clipboard unavailable");
      written.push(value);
    },
  });

  root.dispatchEvent(event("click", encoded.button));
  await new Promise(resolve => setImmediate(resolve));
  root.dispatchEvent(event("click", fallback.button));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(written, ["中文代码 😀", "fallback text"]);
  assert.equal(encoded.button.children[0].textContent, "已复制");

  failNext = true;
  root.dispatchEvent(event("click", encoded.button));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(encoded.button.children.at(-1).textContent, "复制失败");
  assert.equal(encoded.button.getAttribute("data-copy-state"), "failed");
});

test("code copy exposes the rendered pre element as text/html", async () => {
  const documentRef = new FakeDocument();
  const root = documentRef.createElement("div");
  const fixture = makeCodeBlock(documentRef, "const answer = 42;", base64Utf8("const answer = 42;"));
  Object.defineProperty(fixture.wrapper.children[0], "outerHTML", {
    configurable: true,
    value: '<pre><code class="language-js">const answer = 42;</code></pre>',
  });
  root.append(fixture.root);
  const copied = [];
  const dispose = mountParsedTextInteractions(root, {
    document: documentRef,
    writeClipboard: async (text, payload) => copied.push({ payload, text }),
  });

  root.dispatchEvent(event("click", fixture.button));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(copied, [{
    payload: {
      html: '<pre><code class="language-js">const answer = 42;</code></pre>',
      text: "const answer = 42;",
    },
    text: "const answer = 42;",
  }]);
  dispose();
});

test("link tooltips show after 400ms and hide after 100ms", () => {
  const documentRef = new FakeDocument();
  const root = documentRef.createElement("div");
  const link = documentRef.createElement("a");
  link.className = "ts-parsed-link";
  link.setAttribute("href", "https://teamspeak.com/docs");
  link.setAttribute("data-title", "TeamSpeak documentation");
  root.append(link);
  const timer = fakeTimer();
  const dispose = mountParsedTextInteractions(root, {
    document: documentRef,
    setTimeout: timer.setTimeout,
    clearTimeout: timer.clearTimeout,
  });

  root.dispatchEvent(event("mouseover", link));
  const showId = [...timer.callbacks.keys()][0];
  assert.equal(timer.callbacks.get(showId).delay, 400);
  timer.run(showId);
  const tooltip = documentRef.body.children.find(child => child.className === "md-link-tooltip");
  assert.ok(tooltip);
  assert.equal(tooltip.getAttribute("data-visible"), "true");
  assert.equal(
    tooltip.textContent,
    "Links to: https://teamspeak.com/docs\nTeamSpeak documentation",
  );

  root.dispatchEvent(event("mouseout", link));
  const hideId = [...timer.callbacks.keys()].find(id => timer.callbacks.get(id).delay === 100);
  assert.ok(hideId);
  timer.run(hideId);
  assert.equal(tooltip.getAttribute("data-visible"), "false");
  dispose();
  assert.equal(documentRef.body.children.some(child => child.className === "md-link-tooltip"), false);
});

test("Mermaid controls update the native viewBox model and invoke fullscreen", () => {
  const documentRef = new FakeDocument();
  const fixture = makeMermaid(documentRef);
  const actions = [];
  const fullscreen = [];
  const dispose = mountParsedTextInteractions(fixture.root, {
    document: documentRef,
    onMermaidAction: action => actions.push(action),
    onMermaidFullscreen: context => fullscreen.push(context),
  });

  fixture.root.dispatchEvent(event("click", fixture.buttons["zoom-in"]));
  assert.equal(fixture.svg.getAttribute("viewBox"), "15 7.5 270 135");
  assert.equal(fixture.level.textContent, "111%");
  fixture.root.dispatchEvent(event("click", fixture.buttons.reset));
  assert.equal(fixture.svg.getAttribute("viewBox"), "0 0 300 150");
  assert.equal(fixture.level.textContent, "100%");
  fixture.root.dispatchEvent(event("click", fixture.buttons.fullscreen));
  assert.equal(fullscreen.length, 1);
  assert.equal(fullscreen[0].container, fixture.container);
  assert.deepEqual(actions.map(action => action.action), ["zoom-in", "reset", "fullscreen"]);
  dispose();
});

test("image transform follows the native scale, anchor and overscan clamps", () => {
  const state = createImageTransformState();
  const metrics = { containerH: 300, containerW: 400, contentH: 300, contentW: 400 };

  assert.equal(imageTransformPercent(state), 100);
  assert.equal(zoomImageTransform(state, 1.1, metrics), true);
  assert.equal(state.scale.toFixed(4), "1.1000");
  assert.equal(imageTransformPercent(state), 110);
  assert.equal(state.tx.toFixed(2), "0.00");
  assert.equal(state.ty.toFixed(2), "0.00");

  panImageTransform(state, 1000, -1000, metrics);
  constrainImageTransform(state, metrics);
  assert.equal(state.tx.toFixed(2), "52.00");
  assert.equal(state.ty.toFixed(2), "-39.00");

  resetImageTransform(state);
  assert.deepEqual(state, createImageTransformState());
});

test("image zoom keeps the pointer anchor and respects the native limits", () => {
  const state = createImageTransformState();
  const metrics = { containerH: 300, containerW: 400, contentH: 600, contentW: 800 };
  zoomImageTransform(state, 2, metrics, 0.25, 0.75);
  assert.equal(state.scale, 2);
  assert.equal(state.tx, 100);
  assert.equal(state.ty, -75);

  state.scale = 10;
  assert.equal(zoomImageTransform(state, 2, metrics), false);
  state.scale = 0.1;
  assert.equal(zoomImageTransform(state, 0.5, metrics), false);
});

test("image controls pan, reset and open a lightbox", () => {
  const documentRef = new FakeDocument();
  const fixture = makeImage(documentRef);
  const actions = [];
  const fullscreen = [];
  const dispose = mountParsedTextInteractions(fixture.root, {
    document: documentRef,
    onImageAction: action => actions.push(action),
    onImageFullscreen: context => fullscreen.push(context),
  });

  fixture.root.dispatchEvent(event("mousedown", fixture.image, {
    button: 0,
    clientX: 100,
    clientY: 100,
  }));
  assert.equal(fixture.container.className.includes("is-panning"), true);
  documentRef.defaultView.dispatchEvent(event("mousemove", documentRef.defaultView, {
    clientX: 120,
    clientY: 115,
  }));
  documentRef.defaultView.dispatchEvent(event("mouseup", documentRef.defaultView));
  assert.equal(fixture.image.style.transform, "translate(20px, 15px) scale(1)");
  assert.equal(fixture.container.className.includes("is-panning"), false);

  fixture.root.dispatchEvent(event("click", fixture.buttons["zoom-in"]));
  fixture.root.dispatchEvent(event("click", fixture.buttons.reset));
  fixture.root.dispatchEvent(event("click", fixture.buttons.fullscreen));
  assert.equal(
    actions.filter(action => action.action !== "fullscreen").at(-1).action,
    "reset",
  );
  assert.equal(fullscreen.length, 1);
  assert.equal(fullscreen[0].src, "/api/channel-file/example");
  dispose();
});

test("modifier wheel zoom uses the pointer position inside the image", () => {
  const documentRef = new FakeDocument();
  const fixture = makeImage(documentRef, { controls: false });
  const actions = [];
  const dispose = mountParsedTextInteractions(fixture.root, {
    document: documentRef,
    onImageAction: action => actions.push(action),
  });

  fixture.root.dispatchEvent(event("wheel", fixture.image, {
    clientX: 100,
    clientY: 75,
    ctrlKey: true,
    deltaY: -1,
  }));
  assert.equal(actions.length, 1);
  assert.equal(actions[0].percent, 110);
  assert.equal(
    fixture.image.style.transform,
    "translate(10.000000000000014px, 7.5px) scale(1.1)",
  );

  fixture.root.dispatchEvent(event("wheel", fixture.image, {
    clientX: 100,
    clientY: 75,
    deltaY: -1,
  }));
  assert.equal(actions.length, 1);
  dispose();
});

test("mount is idempotent and dispose is safe to call repeatedly", () => {
  const documentRef = new FakeDocument();
  const root = documentRef.createElement("div");
  const spy = { value: 0 };
  root.addEventListener = function addOnce(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    if (this.listeners.get(type).includes(listener)) spy.value += 100;
    this.listeners.get(type).push(listener);
  };
  const first = mountParsedTextInteractions(root, { document: documentRef });
  const second = mountParsedTextInteractions(root, { document: documentRef });
  assert.equal(first, second);
  assert.equal(spy.value, 0);
  first();
  first();
  const third = mountParsedTextInteractions(root, { document: documentRef });
  assert.notEqual(third, first);
  third();
});
