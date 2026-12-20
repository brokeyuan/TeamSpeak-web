const TEXT_ENDPOINT = "/api/native/text";
const FRAME_OFFSET_Y = -0.6667;
const PATCH_CLASS = "sidebar-heading-patch";
const HOST_CLASS = "has-sidebar-heading-patch";
const framePromises = new Map();
const styleSnapshots = new WeakMap();
let renderGeneration = 0;
let observedDocument = null;

function normalizeText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function decodeFrame(payload) {
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native sidebar heading frame is invalid");
  }
  return payload;
}

function ensureFrame(text, color, weight = 450) {
  const key = JSON.stringify([text, color, weight]);
  let promise = framePromises.get(key);
  if (!promise) {
    promise = fetch(TEXT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, domText: true, color, weight }),
    }).then(response => {
      if (!response.ok) {
        throw new Error(`native sidebar heading frame HTTP ${response.status}`);
      }
      return response.json();
    }).then(decodeFrame).catch(error => {
      framePromises.delete(key);
      throw error;
    });
    framePromises.set(key, promise);
  }
  return promise;
}

function computedColor(node) {
  const snapshot = styleSnapshots.get(node);
  if (snapshot?.computedColor) return snapshot.computedColor;
  const view = node.ownerDocument?.defaultView;
  const color = view?.getComputedStyle?.(node)?.color || "";
  if (!color || color === "rgba(0, 0, 0, 0)" || color === "transparent") return "";
  return color;
}

function findPatch(node) {
  return node.querySelector(`:scope > .${PATCH_CLASS}`);
}

function restoreNode(node) {
  findPatch(node)?.remove();
  node.classList.remove(HOST_CLASS);
  const snapshot = styleSnapshots.get(node);
  if (snapshot) {
    node.style.color = snapshot.color;
    node.style.position = snapshot.position;
    node.style.overflow = snapshot.overflow;
    styleSnapshots.delete(node);
  }
}

export function clearSidebarHeadingPatches(root = globalThis.document) {
  renderGeneration += 1;
  if (!root || typeof root.querySelectorAll !== "function") return 0;
  let removed = 0;
  for (const image of root.querySelectorAll(`.${PATCH_CLASS}`)) {
    image.remove();
    removed += 1;
  }
  for (const node of root.querySelectorAll(`.${HOST_CLASS}`)) restoreNode(node);
  return removed;
}

function prepareNode(node, text, color) {
  const existing = findPatch(node);
  if (existing?.dataset.text === text && existing?.dataset.color === color) return false;
  if (existing) restoreNode(node);
  if (!styleSnapshots.has(node)) {
    styleSnapshots.set(node, {
      color: node.style.color,
      position: node.style.position,
      overflow: node.style.overflow,
      computedColor: color,
    });
  }
  return true;
}

function applyFrame(node, frame, text, color) {
  if (!node.isConnected) return false;
  findPatch(node)?.remove();
  node.classList.add(HOST_CLASS);
  node.style.position = "relative";
  node.style.overflow = "visible";
  node.style.color = "transparent";
  const image = node.ownerDocument.createElement("img");
  image.className = PATCH_CLASS;
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.dataset.text = text;
  image.dataset.color = color;
  image.decoding = "sync";
  image.src = frame.image;
  image.style.cssText = "position:absolute;pointer-events:none;z-index:2;image-rendering:pixelated;" +
    `left:0;top:${FRAME_OFFSET_Y}px;width:${frame.width}px;height:${frame.height}px;`;
  node.append(image);
  return true;
}

function nextPaint(view) {
  if (typeof view?.requestAnimationFrame !== "function") return Promise.resolve();
  return new Promise(resolve => {
    view.requestAnimationFrame(() => view.requestAnimationFrame(resolve));
  });
}

function observeLifecycle() {
  const doc = globalThis.document;
  if (!doc?.documentElement || observedDocument === doc ||
      typeof globalThis.MutationObserver !== "function") {
    return;
  }
  const observer = new MutationObserver(() => {
    const enabled = doc.documentElement.hasAttribute("data-native-sidebar");
    if (!enabled || doc.documentElement.dataset.theme === "dark") {
      clearSidebarHeadingPatches(doc);
      return;
    }
    clearSidebarHeadingPatches(doc);
    void upgradeSidebarHeadingPatch({ enabled: true });
  });
  observer.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["data-native-sidebar", "data-theme"],
  });
  observedDocument = doc;
}

/**
 * Render the server heading from its current DOM text and color. The images
 * are children of the heading spans, so scrolling and layout movement occur
 * with the real controls instead of a viewport-fixed screenshot.
 */
export async function upgradeSidebarHeadingPatch({ enabled = false } = {}) {
  observeLifecycle();
  const doc = globalThis.document;
  const rootTheme = doc?.documentElement;
  if (!enabled || !rootTheme || rootTheme.dataset.theme === "dark") {
    const removed = clearSidebarHeadingPatches(doc);
    return { applied: 0, cancelled: false, enabled: Boolean(enabled), removed };
  }

  const run = ++renderGeneration;
  const heading = doc.querySelector(".directory-servers .directory-section-heading");
  if (!heading?.isConnected) {
    return { applied: 0, cancelled: false, enabled: true, removed: 0 };
  }
  const targets = [
    heading.querySelector(".directory-section-title"),
    heading.querySelector(".directory-count"),
  ].filter((node, index, nodes) => (
    node?.isConnected && nodes.indexOf(node) === index
  )).map(node => ({
    node,
    text: normalizeText(node.textContent),
    color: computedColor(node),
  })).filter(target => target.text && target.color);

  for (const target of targets) prepareNode(target.node, target.text, target.color);
  await doc.fonts?.ready?.catch?.(() => undefined);
  await nextPaint(doc.defaultView);
  if (run !== renderGeneration) {
    return { applied: 0, cancelled: true, enabled: true, removed: 0 };
  }

  let applied = 0;
  await Promise.all(targets.map(async target => {
    let frame;
    try {
      frame = await ensureFrame(target.text, target.color, 450);
    } catch {
      if (run === renderGeneration) restoreNode(target.node);
      return;
    }
    if (run !== renderGeneration) return;
    if (!target.node.isConnected ||
        normalizeText(target.node.textContent) !== target.text) {
      restoreNode(target.node);
      return;
    }
    if (applyFrame(target.node, frame, target.text, target.color)) applied += 1;
  }));
  return {
    applied: run === renderGeneration ? applied : 0,
    cancelled: run !== renderGeneration,
    enabled: true,
    removed: 0,
  };
}
