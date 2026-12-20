const LABEL_ENDPOINT = "/api/native/text";
const FRAME_OFFSET_Y = -0.6667;
const PATCH_CLASS = "sidebar-label-patch";
const HOST_CLASS = "has-sidebar-label-patch";
const LABEL_SPECS = [
  [".directory-add-contact-label"],
  [".directory-offline-label"],
];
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
    throw new Error("native sidebar label frame is invalid");
  }
  return payload;
}

function ensureFrame(text, color, weight = 450) {
  const key = JSON.stringify([text, color, weight]);
  let promise = framePromises.get(key);
  if (!promise) {
    promise = fetch(LABEL_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, domText: true, color, weight }),
    }).then(response => {
      if (!response.ok) throw new Error(`native sidebar label frame HTTP ${response.status}`);
      return response.json();
    }).then(decodeFrame).catch(error => {
      framePromises.delete(key);
      throw error;
    });
    framePromises.set(key, promise);
  }
  return promise;
}

function findPatch(label) {
  return label.querySelector(`:scope > .${PATCH_CLASS}`);
}

function restoreLabel(label) {
  findPatch(label)?.remove();
  label.classList.remove(HOST_CLASS);
  const snapshot = styleSnapshots.get(label);
  if (snapshot) {
    label.style.color = snapshot.color;
    label.style.position = snapshot.position;
    label.style.overflow = snapshot.overflow;
    styleSnapshots.delete(label);
  }
}

export function clearSidebarLabelPatches(root = globalThis.document) {
  renderGeneration += 1;
  if (!root || typeof root.querySelectorAll !== "function") return 0;
  let removed = 0;
  for (const image of root.querySelectorAll(`.${PATCH_CLASS}`)) {
    image.remove();
    removed += 1;
  }
  for (const label of root.querySelectorAll(`.${HOST_CLASS}`)) restoreLabel(label);
  return removed;
}

function resolvedLabelColor(label) {
  const snapshot = styleSnapshots.get(label);
  if (snapshot?.computedColor) return snapshot.computedColor;
  const view = label.ownerDocument?.defaultView;
  const color = view?.getComputedStyle?.(label)?.color || "";
  if (!color || color === "rgba(0, 0, 0, 0)" || color === "transparent") return "";
  return color;
}

function prepareLabel(label, text, color) {
  const existing = findPatch(label);
  if (existing?.dataset.text === text && existing?.dataset.color === color) return false;
  if (existing) restoreLabel(label);
  if (!styleSnapshots.has(label)) {
    styleSnapshots.set(label, {
      color: label.style.color,
      position: label.style.position,
      overflow: label.style.overflow,
      computedColor: color,
    });
  }
  return true;
}

function applyFrame(label, frame, text, color, offsetY = FRAME_OFFSET_Y) {
  if (!label.isConnected) return false;
  findPatch(label)?.remove();
  label.classList.add(HOST_CLASS);
  label.style.position = "relative";
  label.style.overflow = "visible";
  label.style.color = "transparent";
  const image = label.ownerDocument.createElement("img");
  image.className = PATCH_CLASS;
  image.dataset.text = text;
  image.dataset.color = color;
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.decoding = "sync";
  image.src = frame.image;
  image.style.cssText = "position:absolute;pointer-events:none;z-index:2;image-rendering:pixelated;" +
    `left:0;top:${offsetY}px;width:${frame.width}px;height:${frame.height}px;`;
  label.append(image);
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
      clearSidebarLabelPatches(doc);
      return;
    }
    clearSidebarLabelPatches(doc);
    void upgradeSidebarLabelPatches({ enabled: true });
  });
  observer.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["data-native-sidebar", "data-theme"],
  });
  observedDocument = doc;
}

/**
 * Render Contacts labels from their current localized DOM text and resolved
 * colour. The frame is anchored inside its label, so scrolling and layout
 * changes move the glyph with the real control.
 */
export async function upgradeSidebarLabelPatches({ enabled = false } = {}) {
  observeLifecycle();
  const doc = globalThis.document;
  const rootTheme = doc?.documentElement;
  if (!enabled || !rootTheme || rootTheme.dataset.theme === "dark") {
    const removed = clearSidebarLabelPatches(doc);
    return { applied: 0, cancelled: false, enabled: Boolean(enabled), removed };
  }

  const run = ++renderGeneration;
  const targets = LABEL_SPECS.map(([selector]) => {
    const label = doc.querySelector(selector);
    if (!label?.isConnected) return null;
    const text = normalizeText(label.textContent);
    const color = resolvedLabelColor(label);
    if (!text || !color) return null;
    return { label, text, color };
  }).filter(Boolean);

  for (const target of targets) {
    prepareLabel(target.label, target.text, target.color);
  }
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
      if (run === renderGeneration) restoreLabel(target.label);
      return;
    }
    if (run !== renderGeneration) return;
    if (!target.label.isConnected ||
        normalizeText(target.label.textContent) !== target.text) {
      restoreLabel(target.label);
      return;
    }
    if (applyFrame(target.label, frame, target.text, target.color)) applied += 1;
  }));
  return {
    applied: run === renderGeneration ? applied : 0,
    cancelled: run !== renderGeneration,
    enabled: true,
    removed: 0,
  };
}
