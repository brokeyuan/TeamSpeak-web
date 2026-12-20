const HIGHLIGHT_ENDPOINT = "/api/native/highlight-caps";
const highlightPromises = new Map();

function decodeHighlightCaps(payload) {
  if (typeof payload?.top !== "string" || typeof payload?.bottom !== "string" ||
      typeof payload?.topLeft !== "string" ||
      typeof payload?.left !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native highlight response is invalid");
  }
  return payload;
}

function ensureHighlightCaps(name) {
  let promise = highlightPromises.get(name);
  if (!promise) {
    promise = fetch(HIGHLIGHT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).then(response => {
      if (!response.ok) throw new Error(`native highlight HTTP ${response.status}`);
      return response.json();
    }).then(decodeHighlightCaps);
    highlightPromises.set(name, promise);
  }
  return promise;
}

function createCap(src, left, top, width, height, zIndex = 2) {
  const image = document.createElement("img");
  image.className = "tree-member-highlight-cap";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.src = src;
  image.style.cssText = "position:absolute;pointer-events:none;" +
    `left:${left}px;top:${top}px;width:${width}px;height:${height}px;z-index:${zIndex};` +
    "image-rendering:pixelated;";
  return image;
}

export async function upgradeMemberHighlightCaps(row, { enabled, name } = {}) {
  if (!enabled || !row || !name) return;
  if (!row.matches(".tsv-active, .tsv-selected")) return;
  const highlight = row.querySelector(":scope > .tsv-item-highlight");
  if (!highlight) return;
  let caps;
  try {
    caps = await ensureHighlightCaps(name);
  } catch {
    return;
  }
  if (!row.isConnected || !highlight.isConnected) return;
  row.querySelectorAll(":scope > .tree-member-highlight-cap").forEach(image => image.remove());
  const rowRect = row.getBoundingClientRect();
  const highlightRect = highlight.getBoundingClientRect();
  const left = highlightRect.left - rowRect.left;
  const top = highlightRect.top - rowRect.top;
  const leftCap = createCap(caps.left, left, top, caps.leftWidth, caps.leftHeight, 3);
  // The captured left cap starts on the same device row as the top strip; its
  // top row duplicates the native border one row high. Nudge only this cap down
  // half a device row so the row-0 curve disappears without moving the strip.
  leftCap.style.transform = "translateY(0.3333px)";
  row.append(
    createCap(caps.top, left, top + caps.topOffset, caps.width, caps.height),
    createCap(caps.bottom, left, top + caps.bottomOffset, caps.width, caps.height),
    createCap(
      caps.topLeft,
      left,
      top + caps.topOffset,
      caps.topLeftWidth,
      caps.topLeftHeight,
      3,
    ),
    leftCap,
  );
  row.classList.add("has-native-highlight-caps");
}
