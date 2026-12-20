const FRAME_ENDPOINT = "/api/native/text";
const DIRECT_FRAME_ENDPOINT = "/api/native/title-direct";

const framePromises = new Map();
const directFramePromises = new Map();

function parseRgb(value) {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(value || "");
  if (!match) return null;
  return [match[1], match[2], match[3]].map(part => Math.max(0, Math.min(255, Math.round(Number(part)))));
}

/**
 * Canvas frames carry coverage in alpha; the live text colour is applied here.
 */
export function colorizeNativeTextFrame(pixels, color) {
  const [red, green, blue] = color;
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = red;
    pixels[index + 1] = green;
    pixels[index + 2] = blue;
  }
  return pixels;
}

/**
 * Native DOM captures are black text on white. White is the inverse of the CEF
 * glyph coverage, so it becomes alpha and the glyph is tinted with the live
 * text colour.
 */
export function luminanceNativeTextFrame(pixels, color) {
  const [red, green, blue] = color;
  for (let index = 0; index < pixels.length; index += 4) {
    const coverage = 255 - pixels[index];
    pixels[index] = red;
    pixels[index + 1] = green;
    pixels[index + 2] = blue;
    pixels[index + 3] = coverage;
  }
  return pixels;
}

/**
 * Plain Latin titles use Chrome's subpixel raster and match the native tree
 * better than the greyscale CEF frames. Selected/current titles keep the frame
 * because their colour/background state differs.
 */
export function shouldUseNativeTitle(text, selected) {
  return selected || !/^[\x20-\x7e]+$/.test(text);
}

/**
 * Direct captures freeze the live row background. In dark mode the same
 * capture path inverts white glyphs into an opaque white slab, so selected
 * titles must use the tinted alpha frame instead.
 */
export function shouldUseDirectNativeTitle({ selected = false, theme = "", color = "" } = {}) {
  if (theme === "dark") return true;
  return Boolean(selected) || color !== "rgb(26, 26, 26)";
}

async function loadImage(src) {
  const image = new Image();
  image.decoding = "sync";
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error("native text image failed to load"));
    image.src = src;
  });
  return image;
}

async function decodeFrame(text, color) {
  const response = await fetch(FRAME_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, domText: true, color }),
  });
  if (!response.ok) throw new Error(`native text HTTP ${response.status}`);
  const payload = await response.json();
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native text response is invalid");
  }
  const dpr = payload.deviceScaleFactor || 1;
  if (payload.blend === "multiply" || payload.blend === "alpha") {
    const image = await loadImage(payload.image);
    return {
      multiply: payload.blend === "multiply",
      alpha: payload.blend === "alpha",
      src: payload.image,
      width: image.naturalWidth / dpr,
      height: image.naturalHeight / dpr,
      layoutWidth: payload.width,
      layoutHeight: payload.height,
      offsetY: Number(payload.offsetY) || 0,
    };
  }
  const image = await loadImage(payload.image);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("native text canvas is unavailable");
  context.drawImage(image, 0, 0);
  const data = context.getImageData(0, 0, canvas.width, canvas.height);
  if (payload.alphaSource === "luminance") {
    luminanceNativeTextFrame(data.data, color);
  } else {
    colorizeNativeTextFrame(data.data, color);
  }
  context.putImageData(data, 0, 0);
  const dom = payload.alphaSource === "luminance";
  return {
    dom,
    src: canvas.toDataURL("image/png"),
    width: dom ? canvas.width / dpr : payload.width,
    height: dom ? canvas.height / dpr : payload.height,
    offsetY: Number(payload.offsetY) || 0,
  };
}

function ensureFrame(text, color) {
  const key = `${text}|${color}`;
  let promise = framePromises.get(key);
  if (!promise) {
    promise = decodeFrame(text, color);
    framePromises.set(key, promise);
  }
  return promise;
}

async function decodeDirectFrame(text, color) {
  const response = await fetch(DIRECT_FRAME_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, color }),
  });
  if (!response.ok) throw new Error(`native title HTTP ${response.status}`);
  const payload = await response.json();
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native title response is invalid");
  }
  return {
    src: payload.image,
    width: payload.width,
    height: payload.height,
    offsetY: Number(payload.offsetY) || 0,
  };
}

export function nativeTitleFrameCacheKey(text, color, theme) {
  return `${text}|${color}|${theme}`;
}

function ensureDirectFrame(text, color, theme) {
  const key = nativeTitleFrameCacheKey(text, color, theme);
  let promise = directFramePromises.get(key);
  if (!promise) {
    promise = decodeDirectFrame(text, color);
    directFramePromises.set(key, promise);
  }
  return promise;
}

function applyFrame(span, frame) {
  const source = span.querySelector(":scope > span");
  if (!source) return false;
  if (span.querySelector(":scope > .native-title-frame")) return false;
  const image = document.createElement("img");
  image.className = frame.multiply
    ? "native-title-frame native-title-frame-multiply"
    : frame.alpha
      ? "native-title-frame native-title-frame-alpha"
      : frame.dom
        ? "native-title-frame native-title-frame-dom"
        : "native-title-frame";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.decoding = "sync";
  image.src = frame.src;
  if (frame.multiply || frame.alpha) {
    image.style.width = `${frame.width}px`;
    image.style.height = `${frame.height}px`;
  } else if (frame.dom) {
    image.style.top = `${frame.offsetY}px`;
  }
  source.classList.add("native-title-source");
  span.style.setProperty("--native-title-width", `${frame.layoutWidth ?? frame.width}px`);
  span.style.setProperty("--native-title-height", `${frame.layoutHeight ?? frame.height}px`);
  span.classList.add("has-native-title");
  span.append(image);
  span.dataset.nativeTitle = "true";
  return true;
}

function applyDirectFrame(span, frame) {
  const source = span.querySelector(":scope > span");
  if (!source) return false;
  if (span.querySelector(":scope > .native-title-frame")) return false;
  const rect = span.getBoundingClientRect();
  const image = document.createElement("img");
  image.className = "native-title-frame native-title-frame-direct";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.decoding = "sync";
  image.src = frame.src;
  image.style.width = `${frame.width}px`;
  image.style.height = `${frame.height}px`;
  image.style.top = `${frame.offsetY - 2}px`;
  source.classList.add("native-title-source");
  span.style.setProperty("--native-title-width", `${rect.width}px`);
  span.style.setProperty("--native-title-height", `${rect.height}px`);
  span.classList.add("has-native-title");
  span.append(image);
  span.dataset.nativeTitle = "true";
  return true;
}

async function applyNativeTitle(span, text) {
  if (span.dataset.nativeTitle === "true" ||
      span.dataset.nativeTitle === "unavailable" ||
      span.closest(".is-editing")) return;
  await new Promise(resolve => requestAnimationFrame(resolve));
  const color = getComputedStyle(span).color;
  const theme = document.documentElement.dataset.theme || "";
  const selected = Boolean(span.closest(".selected, .is-current")) ||
    color !== "rgb(26, 26, 26)";
  if (!shouldUseNativeTitle(text, selected)) {
    span.dataset.nativeTitle = "unavailable";
    return;
  }
  if (shouldUseDirectNativeTitle({ selected, theme, color })) {
    let direct = null;
    try {
      direct = await ensureDirectFrame(text, color, theme);
    } catch {
      direct = null;
    }
    if (!span.isConnected) return;
    if (!span.textContent || span.textContent !== text) return;
    if (direct && applyDirectFrame(span, direct)) {
      span.dataset.nativeTitleColor = color;
      span.dataset.nativeTitleTheme = theme;
      return;
    }
  }
  let frame;
  try {
    frame = await ensureFrame(text, color);
  } catch {
    span.dataset.nativeTitle = "unavailable";
    return;
  }
  if (!span.isConnected) return;
  if (!span.textContent || span.textContent !== text) return;
  if (applyFrame(span, frame)) {
    span.dataset.nativeTitleColor = color;
    span.dataset.nativeTitleTheme = theme;
    if (/^[\x20-\x7e]+$/.test(text)) {
      span.querySelector(":scope > .native-title-frame")
        ?.classList.add("native-title-frame-latin");
    }
  }
}

let titleObserver = null;
let titleRefreshScheduled = false;
let titleObserverRoot = null;
let themeObserver = null;

function refreshSelectedTitles() {
  titleRefreshScheduled = false;
  const root = titleObserverRoot;
  if (!root) return;
  const theme = document.documentElement.dataset.theme || "";
  for (const span of root.querySelectorAll(".channel-name[data-native-title]")) {
    const source = span.querySelector(":scope > span");
    const text = source?.textContent ?? "";
    if (!text.trim()) continue;
    const color = getComputedStyle(span).color;
    const selected = Boolean(span.closest(".selected, .is-current")) ||
      color !== "rgb(26, 26, 26)";
    if (!shouldUseNativeTitle(text, selected)) {
      if (span.dataset.nativeTitle === "true") {
        span.querySelector(":scope > .native-title-frame")?.remove();
        span.querySelector(":scope > .native-title-source")
          ?.classList.remove("native-title-source");
        span.classList.remove("has-native-title");
      }
      span.dataset.nativeTitle = "unavailable";
      continue;
    }
    if (span.dataset.nativeTitle === "pending") continue;
    if (span.dataset.nativeTitle === "true" &&
        span.dataset.nativeTitleColor === color &&
        span.dataset.nativeTitleTheme === theme) continue;
    span.querySelector(":scope > .native-title-frame")?.remove();
    span.querySelector(":scope > .native-title-source")
      ?.classList.remove("native-title-source");
    span.classList.remove("has-native-title");
    delete span.dataset.nativeTitle;
    delete span.dataset.nativeTitleTheme;
    void applyNativeTitle(span, text);
  }
}

function scheduleTitleRefresh() {
  if (titleRefreshScheduled) return;
  titleRefreshScheduled = true;
  requestAnimationFrame(refreshSelectedTitles);
}

function ensureTitleObserver(root) {
  if (titleObserver || !root?.nodeType) return;
  titleObserverRoot = root;
  titleObserver = new MutationObserver(scheduleTitleRefresh);
  titleObserver.observe(root, {
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style"],
  });
  if (!themeObserver && typeof MutationObserver !== "undefined") {
    themeObserver = new MutationObserver(() => {
      directFramePromises.clear();
      scheduleTitleRefresh();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
  }
}

/**
 * Replace visible channel-name text with a native CEF DOM glyph frame. The DOM
 * text stays for layout, accessibility and renaming; the frame is the exact CEF
 * coverage tinted with the live colour. Plain Latin titles stay as DOM text
 * until their selected colour state appears.
 */
export function hydrateNativeChannelTitles(root = document) {
  if (!root?.querySelectorAll) return 0;
  ensureTitleObserver(root);
  let count = 0;
  for (const span of root.querySelectorAll(".channel-name")) {
    if (span.dataset.nativeTitle || span.closest(".is-editing")) continue;
    const source = span.querySelector(":scope > span");
    const text = source?.textContent ?? "";
    if (!text.trim()) continue;
    span.dataset.nativeTitle = "pending";
    void applyNativeTitle(span, text);
    count += 1;
  }
  return count;
}

export function resetNativeTitleCacheForTests() {
  framePromises.clear();
  directFramePromises.clear();
}
