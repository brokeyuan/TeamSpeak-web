const HEADING_PATCH_ENDPOINT = "/api/native/heading-icons-patch";
let headingPatchPromise = null;

function decodeHeadingPatch(payload) {
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native heading icons response is invalid");
  }
  return payload;
}

function ensureHeadingPatch() {
  headingPatchPromise ??= fetch(HEADING_PATCH_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }).then(response => {
    if (!response.ok) throw new Error(`native heading icons HTTP ${response.status}`);
    return response.json();
  }).then(decodeHeadingPatch);
  return headingPatchPromise;
}

/**
 * The two heading tool icons inherit per-slot CEF colours, but their edges are
 * still rasterised differently by Chrome. An opaque native accessory frame
 * keeps the native strokes and the banner blend underneath them.
 */
export async function upgradeServerHeadingIcons({ enabled = false } = {}) {
  if (!enabled) return;
  const container = document.querySelector(".server-heading-accessory");
  if (!container) return;
  let patch;
  try {
    patch = await ensureHeadingPatch();
  } catch {
    return;
  }
  if (!container.isConnected) return;
  container.querySelectorAll(":scope > .server-heading-icons-patch").forEach(image => image.remove());
  const image = document.createElement("img");
  image.className = "server-heading-icons-patch";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.src = patch.image;
  image.style.cssText = "position:absolute;pointer-events:none;z-index:4;image-rendering:pixelated;" +
    `left:-1px;top:-1px;width:${patch.width}px;height:${patch.height}px;`;
  container.append(image);
}
