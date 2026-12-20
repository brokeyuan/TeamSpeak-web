import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  HOST_BANNER_ROOT_CLASSES,
  hostBannerBodyClass,
} from "../public/js/server-host-banner-view.js";
import {
  BANNER_LOAD_STATE,
  bannerCacheDecision,
  bannerCacheKey,
  bannerImageUrl,
  bannerInlineStyle,
  externalBannerUrl,
  hasHostBanner,
  nextBannerLoadState,
  normalizedBannerInterval,
} from "../public/js/server-host-banner.js";

class FakeClassList {
  constructor(node) {
    this.node = node;
  }

  add(...tokens) {
    const values = new Set(this.node.className.split(/\s+/).filter(Boolean));
    for (const token of tokens) values.add(token);
    this.node.className = [...values].join(" ");
  }

  remove(...tokens) {
    const values = new Set(this.node.className.split(/\s+/).filter(Boolean));
    for (const token of tokens) values.delete(token);
    this.node.className = [...values].join(" ");
  }

  toggle(token, force) {
    const selected = force ?? !this.contains(token);
    if (selected) this.add(token);
    else this.remove(token);
    return selected;
  }

  contains(token) {
    return this.node.className.split(/\s+/).includes(token);
  }
}

class FakeNode {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.className = "";
    this.classList = new FakeClassList(this);
    this.attributes = new Map();
    this.dataset = {};
    this.style = {};
    this.listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = "";
    this.value = "";
  }

  append(...nodes) {
    for (const node of nodes) {
      node.parentNode = this;
      this.children.push(node);
    }
  }

  prepend(...nodes) {
    for (const node of nodes) node.parentNode = this;
    this.children.unshift(...nodes);
  }

  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this.append(...nodes);
  }

  replaceWith(...nodes) {
    if (!this.parentNode) return;
    const siblings = this.parentNode.children;
    const index = siblings.indexOf(this);
    for (const node of nodes) node.parentNode = this.parentNode;
    siblings.splice(index, 1, ...nodes);
    this.parentNode = null;
  }

  remove() {
    if (!this.parentNode) return;
    const siblings = this.parentNode.children;
    const index = siblings.indexOf(this);
    if (index !== -1) siblings.splice(index, 1);
    this.parentNode = null;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  dispatchEvent(type) {
    for (const listener of this.listeners.get(type) ?? []) listener({ type, target: this });
  }

  focus() {}

  querySelectorAll(selector) {
    return descendants(this).filter((node) => matchesSelector(node, selector));
  }

  querySelector(selector) {
    if (selector === ":scope > img") {
      return this.children.find((node) => node.tagName === "IMG") ?? null;
    }
    return descendants(this).find((node) => matchesSelector(node, selector)) ?? null;
  }
}

function descendants(node) {
  const result = [];
  for (const child of node.children) {
    result.push(child, ...descendants(child));
  }
  return result;
}

function matchesSelector(node, selector) {
  if (/^[a-z][\w-]*$/i.test(selector)) return node.tagName === selector.toUpperCase();
  if (selector.startsWith(".")) return node.classList.contains(selector.slice(1));
  return false;
}

function installDomFixture() {
  const original = new Map();
  for (const key of ["document", "window", "localStorage", "Node"]) {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }

  const document = {
    body: new FakeNode("body"),
    createElement: (tagName) => new FakeNode(tagName),
    addEventListener() {},
    removeEventListener() {},
  };
  const storage = new Map();
  const window = {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener() {},
    removeEventListener() {},
    clearInterval() {},
    setInterval() {
      return 1;
    },
  };

  Object.defineProperties(globalThis, {
    document: { configurable: true, writable: true, value: document },
    window: { configurable: true, writable: true, value: window },
    localStorage: {
      configurable: true,
      writable: true,
      value: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, String(value)),
      },
    },
    Node: { configurable: true, writable: true, value: FakeNode },
  });

  return {
    document,
    FakeNode,
    restore() {
      for (const [key, descriptor] of original) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    },
  };
}

function bannerValue(overrides = {}) {
  return {
    hostBannerUrl: "",
    hostBannerGfxUrl: "https://example.com/banner.png",
    hostBannerGfxInterval: 0,
    hostBannerMode: 0,
    ...overrides,
  };
}

test("host banner uses the original client root classes", () => {
  assert.deepEqual(HOST_BANNER_ROOT_CLASSES, [
    "ts-card",
    "ts-widget",
    "full",
    "no-padding",
    "tsv-server-host-banner",
  ]);
});

test("host banner only applies the image container class when an image exists", () => {
  assert.equal(hostBannerBodyClass(false), "");
  assert.equal(hostBannerBodyClass(true), "tsv-server-host-banner-container");
});

test("host banner CSS preserves the native no-padding image contract", () => {
  const css = fs.readFileSync(new URL("../public/css/server-information.css", import.meta.url), "utf8");
  assert.match(css, /\.tsv-server-host-banner\s*\{[^}]*padding:\s*unset\s*!important/s);
  assert.match(css, /\.tsv-server-host-banner-container\s*>\s*img\s*\{[^}]*min-height:\s*80px/s);
  assert.match(css, /\.tsv-server-host-banner-container\s*\{[^}]*overflow:\s*visible/s);
  assert.match(
    css,
    /:is\(#server-information-workspace, \.ts-details-content-view\[data-detail-kind="server"\]\) \.tsv-server-info-host-banner-button\s*\{[^}]*top:\s*10px;[^}]*right:\s*10px;[^}]*height:\s*33px/s,
  );
  assert.match(
    css,
    /\.tsv-server-info-host-banner-button svg\s*\{[^}]*width:\s*44px;[^}]*height:\s*22px/s,
  );
});

test("the default server banner reserves a full row even without an image", () => {
  const css = fs.readFileSync(new URL("../public/css/server-information.css", import.meta.url), "utf8");
  assert.match(css, /\.server-information-content > \.ts-widget\.full\s*\{[^}]*flex-basis:\s*100%;[^}]*width:\s*100%/);
  assert.match(css, /\.tsv-server-info-default-banner\s*\{[^}]*min-height:\s*calc\(2 \* var\(--tsv-padding-v-large\) \+ var\(--tsv-icon-size-xlarge\)\)/);
  assert.match(css, /\.tsv-server-info-default-banner-icon\s*\{[^}]*display:\s*none/);
});

test("host banner editing controls preserve the original toolbar geometry", () => {
  const css = fs.readFileSync(new URL("../public/css/server-information.css", import.meta.url), "utf8");
  assert.match(
    css,
    /\.tsv-server-info-banner-edit-overlay \.tsv-segmented-control\s*\{[^}]*height:\s*26px;[^}]*border-radius:\s*4px/s,
  );
  assert.match(
    css,
    /\.tsv-bar\.ts-option-row\s*\{[^}]*min-height:\s*36px;[^}]*align-items:\s*flex-start;[^}]*padding:\s*0 10px/s,
  );
  assert.match(
    css,
    /\.tsv-server-info-banner-segment-label\s*\{[^}]*padding:\s*0 5px/s,
  );
  assert.match(
    css,
    /\.tsv-server-info-banner-segment-icon svg,[\s\S]*?\.tsv-server-info-banner-segment-menu-item svg\s*\{[^}]*width:\s*22px;[^}]*height:\s*22px/s,
  );
});

test("banner refresh intervals match the client's 60 second floor", () => {
  assert.equal(normalizedBannerInterval(0), 0);
  assert.equal(normalizedBannerInterval(-1), 60);
  assert.equal(normalizedBannerInterval(1), 60);
  assert.equal(normalizedBannerInterval(59), 60);
  assert.equal(normalizedBannerInterval(60), 60);
  assert.equal(normalizedBannerInterval(121), 121);
  assert.equal(normalizedBannerInterval("not-a-number"), 0);
});

test("banner scaling modes preserve the native inline styles", () => {
  assert.deepEqual(bannerInlineStyle(0), {});
  assert.deepEqual(bannerInlineStyle(1), { width: "100%", maxHeight: "300px" });
  assert.deepEqual(bannerInlineStyle(2), { width: "100%" });
});

test("ts3image URLs add the native server, filename and cache fields", () => {
  assert.equal(
    bannerImageUrl("ts3image://banner.png?size=full", { serverId: 9, cacheBuster: 1234 }),
    "ts3image://banner.png?size=full&server=9&filename=banner.png&_c=1234",
  );
  assert.equal(
    bannerImageUrl("TS3IMAGE:///file?cid=2&filename=My%20Banner.png&server=3#ignored", { serverId: 9, cacheBuster: 1234 }),
    "ts3image://file?cid=2&server=9&filename=My%20Banner.png&_c=1234",
  );
  assert.equal(
    bannerImageUrl("https://example.com/banner.png", { serverId: 9, cacheBuster: 1234 }),
    "https://example.com/banner.png",
  );
});

test("only secure web images and TS file images are eligible for server banners", () => {
  for (const value of ["ts3image/banner.png", "http://127.0.0.1/banner.svg", "data:image/png;base64,AA", "/banner", "tsweb_language"]) {
    assert.equal(bannerImageUrl(value), "");
    assert.equal(bannerCacheKey(value), null);
  }
  assert.equal(bannerCacheKey("https://example.com/banner.png"), null);
  assert.equal(bannerCacheKey("ts3image://Logo.png"), "ts-banner-cb:ts3image://Logo.png");
  assert.equal(bannerImageUrl("ts3image://Logo.png"), "ts3image://Logo.png&server=&filename=Logo.png&_c=0");
});

test("banner cache state uses a previous timestamp until it expires", () => {
  assert.deepEqual(bannerCacheDecision({ previousTimestamp: 900, intervalSeconds: 60, now: 1000_000 }), {
    cacheBuster: 1000_000,
    persist: true,
  });
  assert.deepEqual(bannerCacheDecision({ previousTimestamp: 999_000, intervalSeconds: 60, now: 1000_000 }), {
    cacheBuster: 999_000,
    persist: false,
  });
  assert.deepEqual(bannerCacheDecision({ intervalSeconds: 60, now: 1000_000 }), {
    cacheBuster: 0,
    persist: false,
  });
});

test("external banner URLs default to HTTPS and reject executable schemes", () => {
  assert.equal(externalBannerUrl("teamspeak.com"), "https://teamspeak.com/");
  assert.equal(externalBannerUrl("https://teamspeak.com/start"), "https://teamspeak.com/start");
  assert.equal(externalBannerUrl("javascript:alert(1)"), null);
});

test("banner load state matches native transition behavior", () => {
  assert.equal(nextBannerLoadState(BANNER_LOAD_STATE.finish, "url-change"), BANNER_LOAD_STATE.start);
  assert.equal(nextBannerLoadState(BANNER_LOAD_STATE.start, "load"), BANNER_LOAD_STATE.finish);
  assert.equal(nextBannerLoadState(BANNER_LOAD_STATE.start, "error"), BANNER_LOAD_STATE.error);
  assert.equal(nextBannerLoadState(BANNER_LOAD_STATE.finish, "error"), BANNER_LOAD_STATE.finish);
  assert.equal(hasHostBanner({ value: "https://example.com/banner.png", loadState: BANNER_LOAD_STATE.start }), true);
  assert.equal(hasHostBanner({ value: "https://example.com/banner.png", loadState: BANNER_LOAD_STATE.error }), false);
});

test("repeated renders of a pending banner preserve load and error handlers", async (t) => {
  const fixture = installDomFixture();
  t.after(fixture.restore);
  const { createServerHostBanner } = await import("../public/js/server-host-banner-view.js");
  const initial = bannerValue();

  const loadedHost = new fixture.FakeNode("div");
  const loadedView = createServerHostBanner({
    host: loadedHost,
    language: "en",
    menuIcon: () => new fixture.FakeNode("svg"),
  });
  loadedView.beginEditing(initial, { editable: true });
  const loadedImage = loadedHost.querySelector("img");
  loadedView.update(initial);
  loadedView.update(initial);
  loadedImage.dispatchEvent("load");
  assert.equal(loadedImage.dataset.loadState, BANNER_LOAD_STATE.finish);

  const erroredHost = new fixture.FakeNode("div");
  const erroredView = createServerHostBanner({
    host: erroredHost,
    language: "en",
    menuIcon: () => new fixture.FakeNode("svg"),
  });
  erroredView.beginEditing(initial, { editable: true });
  const erroredImage = erroredHost.querySelector("img");
  erroredView.update(initial);
  erroredView.update(initial);
  erroredImage.dispatchEvent("error");
  assert.equal(erroredHost.querySelector("img"), null);
  assert.ok(erroredHost.querySelector(".tsv-server-info-default-banner"));

  loadedView.dispose();
  erroredView.dispose();
});

test("file banners use scoped channel transfers and cancel stale downloads", async t => {
  const fixture = installDomFixture();
  t.after(fixture.restore);
  const { createServerHostBanner } = await import("../public/js/server-host-banner-view.js");
  const host = new fixture.FakeNode("div");
  const pending = [];
  const cancelled = [];
  const view = createServerHostBanner({
    host,
    language: "en",
    menuIcon: () => new fixture.FakeNode("svg"),
    imageResolver: request => new Promise(resolve => pending.push({ request, resolve })),
  });
  const first = bannerValue({ hostBannerGfxUrl: "ts3image://My%20Logo.png?cid=12#fragment" });
  view.update(first);
  view.update(first);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].request.channelId, "12");
  assert.equal(pending[0].request.parsed.path, "/My Logo.png");
  view.update(bannerValue({ hostBannerGfxUrl: "ts3image://Next.png" }));
  for (const [index, task] of pending.entries()) {
    task.resolve({ url: `/api/channel-file/${index}`, cancel: () => cancelled.push(index) });
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(cancelled, [0]);
  assert.equal(host.querySelector("img").src, "/api/channel-file/1");
  view.dispose();
  assert.deepEqual(cancelled, [0, 1]);
});

test("banner mode changes clear dimensions from the previous mode", async (t) => {
  const fixture = installDomFixture();
  t.after(fixture.restore);
  const { createServerHostBanner } = await import("../public/js/server-host-banner-view.js");
  const host = new fixture.FakeNode("div");
  const view = createServerHostBanner({
    host,
    language: "en",
    menuIcon: () => new fixture.FakeNode("svg"),
  });
  view.beginEditing(bannerValue({ hostBannerMode: 1 }), { editable: true });
  const image = host.querySelector("img");
  assert.deepEqual(image.style, { width: "100%", maxHeight: "300px" });

  const modeButton = (mode) => descendants(fixture.document.body)
    .find((node) => node.dataset.mode === String(mode));
  modeButton(2).dispatchEvent("click");
  assert.deepEqual(image.style, { width: "100%", maxHeight: "" });

  modeButton(0).dispatchEvent("click");
  assert.deepEqual(image.style, { width: "", maxHeight: "" });
  view.dispose();
});
