import assert from "node:assert/strict";
import test from "node:test";

class FakeClassList {
  constructor(owner) {
    this.owner = owner;
    this.values = new Set();
  }

  add(...names) {
    for (const name of names) this.values.add(name);
  }

  remove(...names) {
    for (const name of names) this.values.delete(name);
  }

  contains(name) {
    return this.values.has(name);
  }
}

class FakeStyle {
  constructor() {
    this.color = "";
    this.position = "";
    this.overflow = "";
    this.cssText = "";
  }
}

class FakeElement {
  constructor(document, tagName) {
    this.ownerDocument = document;
    this.tagName = tagName.toUpperCase();
    this.parentNode = null;
    this.children = [];
    this.dataset = {};
    this.attributes = new Map();
    this.style = new FakeStyle();
    this.classList = new FakeClassList(this);
    this.computedColor = "rgb(32, 84, 120)";
    this.textNode = "";
  }

  get isConnected() {
    let node = this;
    while (node) {
      if (node === this.ownerDocument) return true;
      node = node.parentNode;
    }
    return false;
  }

  get className() {
    return [...this.classList.values].join(" ");
  }

  set className(value) {
    this.classList.values = new Set(String(value).split(/\s+/).filter(Boolean));
  }

  get textContent() {
    return this.textNode + this.children.map(child => child.textContent).join("");
  }

  set textContent(value) {
    this.textNode = String(value);
    for (const child of this.children) child.parentNode = null;
    this.children = [];
  }

  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === "string") {
        this.textNode += node;
        continue;
      }
      node.parentNode?.removeChild(node);
      node.parentNode = this;
      this.children.push(node);
    }
  }

  appendChild(node) {
    this.append(node);
    return node;
  }

  removeChild(node) {
    const index = this.children.indexOf(node);
    if (index >= 0) this.children.splice(index, 1);
    node.parentNode = null;
  }

  remove() {
    this.parentNode?.removeChild(this);
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name) {
    return this.attributes.has(name);
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  querySelectorAll(selector) {
    return selector.split(",").flatMap(part => {
      const query = part.trim();
      if (query.startsWith(":scope > ")) {
        const className = query.slice(":scope > .".length);
        return this.children.filter(child => child.classList.contains(className));
      }
      const simpleClasses = query.split(".").map(part => part.trim()).filter(Boolean);
      if (simpleClasses.length === 1) {
        return this.descendants().filter(node => (
          node.classList.contains(simpleClasses[0])
        ));
      }
      if (simpleClasses.length === 2) {
        return this.descendants().filter(node => (
          node.classList.contains(simpleClasses[1]) &&
          ancestors(node, this).some(parent => (
            parent.classList.contains(simpleClasses[0])
          ))
        ));
      }
      return [];
    });
  }

  descendants() {
    return this.children.flatMap(child => [child, ...child.descendants()]);
  }
}

class FakeDocument extends FakeElement {
  constructor() {
    super(null, "#document");
    this.ownerDocument = this;
    this.documentElement = this.createElement("html");
    this.body = this.createElement("body");
    this.documentElement.append(this.body);
    this.append(this.documentElement);
    this.fonts = { ready: Promise.resolve() };
    this.defaultView = {
      getComputedStyle(node) {
        return { color: node.computedColor || "" };
      },
      requestAnimationFrame(callback) {
        setTimeout(callback, 0);
      },
    };
  }

  createElement(tagName) {
    return new FakeElement(this, tagName);
  }
}

function ancestors(node, boundary) {
  const result = [];
  let parent = node.parentNode;
  while (parent && parent !== boundary) {
    result.push(parent);
    parent = parent.parentNode;
  }
  return result;
}

function element(document, tagName, className, text = "") {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

function frame(text) {
  return {
    image: `data:image/png;base64,${Buffer.from(text).toString("base64")}`,
    width: Math.max(20, text.length * 8),
    height: 19,
  };
}

function response(payload) {
  return {
    ok: true,
    status: 200,
    async json() {
      return payload;
    },
  };
}

async function waitFor(predicate) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 1));
  }
  throw new Error("timed out waiting for test state");
}

const document = new FakeDocument();
globalThis.document = document;
globalThis.window = document.defaultView;
globalThis.MutationObserver = class {
  observe() {}
  disconnect() {}
};

const [rasters, footer, labels, heading] = await Promise.all([
  import("../public/js/sidebar-native-rasters.js"),
  import("../public/js/sidebar-footer-patch.js"),
  import("../public/js/sidebar-labels-patch.js"),
  import("../public/js/sidebar-heading-patch.js"),
]);

test("fixed native and footer rasters are purged in every mode", async () => {
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("stateful patches must not fetch a fixed screenshot");
  };

  const createOverlay = element(document, "img", "sidebar-native-raster sidebar-native-raster-create");
  const audioOverlay = element(document, "img", "sidebar-native-raster sidebar-native-raster-audio");
  const footerOverlay = element(document, "img", "sidebar-footer-patch");
  const avatarOverlay = element(document, "img", "sidebar-footer-avatar");
  const dotOverlay = element(document, "span", "sidebar-footer-avatar-dot");
  document.body.append(
    createOverlay,
    audioOverlay,
    footerOverlay,
    avatarOverlay,
    dotOverlay,
  );

  const rasterResult = rasters.upgradeSidebarNativeRasters({ enabled: true });
  const footerResult = await footer.upgradeSidebarFooterPatch({ enabled: true });

  assert.equal(rasterResult.removed, 2);
  assert.equal(footerResult.removed, 3);
  assert.equal(fetchCalls, 0);
  assert.equal(document.querySelectorAll(".sidebar-native-raster").length, 0);
  assert.equal(document.querySelectorAll(".sidebar-footer-patch").length, 0);
  assert.equal(document.querySelectorAll(".sidebar-footer-avatar").length, 0);
  assert.equal(document.querySelectorAll(".sidebar-footer-avatar-dot").length, 0);
});

test("labels use current DOM text and color and move with their containers", async () => {
  labels.clearSidebarLabelPatches(document);
  document.body.children = [];
  document.body.textNode = "";

  const add = element(document, "span", "directory-add-contact-label", "Add Contact");
  add.computedColor = "rgb(34, 101, 143)";
  const offline = element(document, "span", "directory-offline-label", "Offline Contacts");
  offline.computedColor = "rgb(68, 93, 119)";
  document.body.append(add, offline);

  const requests = [];
  globalThis.fetch = async (_url, options) => {
    const payload = JSON.parse(options.body);
    requests.push(payload);
    return response(frame(payload.text));
  };

  const result = await labels.upgradeSidebarLabelPatches({ enabled: true });

  assert.equal(result.applied, 2);
  assert.deepEqual(requests.map(item => item.text), ["Add Contact", "Offline Contacts"]);
  assert.deepEqual(requests.map(item => item.color), [
    "rgb(34, 101, 143)",
    "rgb(68, 93, 119)",
  ]);
  assert.equal(add.querySelector(":scope > .sidebar-label-patch").parentNode, add);
  assert.equal(offline.querySelector(":scope > .sidebar-label-patch").parentNode, offline);
  assert.match(add.style.cssText + add.style.position, /relative/);
  assert.equal(document.body.querySelectorAll(".sidebar-label-patch").length, 2);
});

test("label rerenders replace stale language text", async () => {
  labels.clearSidebarLabelPatches(document);
  const add = document.querySelector(".directory-add-contact-label");
  add.textContent = "\u6dfb\u52a0\u8054\u7cfb\u4eba";

  const requests = [];
  globalThis.fetch = async (_url, options) => {
    const payload = JSON.parse(options.body);
    requests.push(payload);
    return response(frame(payload.text));
  };

  await labels.upgradeSidebarLabelPatches({ enabled: true });
  assert.ok(requests.some(item => item.text === "\u6dfb\u52a0\u8054\u7cfb\u4eba"));
  assert.equal(
    add.querySelector(":scope > .sidebar-label-patch").dataset.text,
    "\u6dfb\u52a0\u8054\u7cfb\u4eba",
  );
});

test("a late label response cannot replace a newer patch", async () => {
  labels.clearSidebarLabelPatches(document);
  const add = document.querySelector(".directory-add-contact-label");
  const offline = document.querySelector(".directory-offline-label");
  offline.remove();
  add.textContent = "Race Old";

  let releaseOld;
  const oldResponse = new Promise(resolve => {
    releaseOld = resolve;
  });
  const requests = [];
  globalThis.fetch = async (_url, options) => {
    const payload = JSON.parse(options.body);
    requests.push(payload.text);
    if (payload.text === "Race Old") return oldResponse;
    return response(frame(payload.text));
  };

  const oldRun = labels.upgradeSidebarLabelPatches({ enabled: true });
  await waitFor(() => requests.includes("Race Old"));
  add.textContent = "Race New";
  await labels.upgradeSidebarLabelPatches({ enabled: true });
  assert.equal(
    add.querySelector(":scope > .sidebar-label-patch").dataset.text,
    "Race New",
  );

  releaseOld(response(frame("Race Old")));
  await oldRun;
  assert.equal(
    add.querySelector(":scope > .sidebar-label-patch").dataset.text,
    "Race New",
  );
});

test("failed label renders restore real text and retry without a poisoned cache", async () => {
  labels.clearSidebarLabelPatches(document);
  const add = document.querySelector(".directory-add-contact-label");
  add.textContent = "Retry Label";

  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) throw new Error("temporary native text failure");
    return response(frame("Retry Label"));
  };

  await labels.upgradeSidebarLabelPatches({ enabled: true });
  assert.equal(add.querySelector(":scope > .sidebar-label-patch"), null);
  assert.equal(add.style.color, "");

  await labels.upgradeSidebarLabelPatches({ enabled: true });
  assert.equal(calls, 2);
  assert.ok(add.querySelector(":scope > .sidebar-label-patch"));

  await labels.upgradeSidebarLabelPatches({ enabled: false });
  assert.equal(add.querySelector(":scope > .sidebar-label-patch"), null);
  assert.equal(add.style.color, "");
  assert.equal(calls, 2);

  await labels.upgradeSidebarLabelPatches({ enabled: true });
  assert.ok(add.querySelector(":scope > .sidebar-label-patch"));
  document.documentElement.dataset.theme = "dark";
  await labels.upgradeSidebarLabelPatches({ enabled: true });
  assert.equal(add.querySelector(":scope > .sidebar-label-patch"), null);
  assert.equal(add.style.color, "");
});

test("server heading frames follow current DOM text and count", async () => {
  document.documentElement.dataset.theme = "light";
  heading.clearSidebarHeadingPatches(document);
  const servers = element(document, "section", "directory-servers");
  const headingRow = element(document, "div", "directory-section-heading");
  const title = element(document, "span", "directory-section-title", "Servers");
  const count = element(document, "span", "directory-count", "7");
  headingRow.append(title, count);
  servers.append(headingRow);
  document.body.append(servers);
  assert.equal(document.querySelector(".directory-servers .directory-section-heading"), headingRow);
  assert.equal(
    headingRow.querySelector(".directory-section-title").textContent,
    "Servers",
  );

  const requests = [];
  globalThis.fetch = async (_url, options) => {
    const payload = JSON.parse(options.body);
    requests.push(payload.text);
    return response(frame(payload.text));
  };

  const result = await heading.upgradeSidebarHeadingPatch({ enabled: true });
  assert.equal(result.applied, 2);
  assert.deepEqual(requests, ["Servers", "7"]);
  assert.equal(title.querySelector(":scope > .sidebar-heading-patch").parentNode, title);
  assert.equal(count.querySelector(":scope > .sidebar-heading-patch").parentNode, count);
  assert.equal(document.body.querySelectorAll(".sidebar-heading-patch").length, 2);
});
