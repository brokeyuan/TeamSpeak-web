const SIDEBAR_CONTACTS_PATCH_ENDPOINT = "/api/native/sidebar-contacts-patch";
let contactsPatchPromise = null;

function decodeContactsPatch(payload) {
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native sidebar contacts patch response is invalid");
  }
  return payload;
}

function ensureContactsPatch() {
  contactsPatchPromise ??= fetch(SIDEBAR_CONTACTS_PATCH_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }).then(response => {
    if (!response.ok) throw new Error(`native sidebar contacts patch HTTP ${response.status}`);
    return response.json();
  }).then(decodeContactsPatch);
  return contactsPatchPromise;
}

/**
 * Native Add contact and Offline contacts rows live below the sidebar scroll
 * fold. Scroll the native sidebar, capture the combined row block, then restore
 * the scroll position and overlay the block on the web contacts section.
 */
export async function upgradeSidebarContactsPatch({ enabled = false } = {}) {
  if (!enabled) return;
  const section = document.querySelector(".directory-contacts-section");
  const add = document.querySelector(".directory-add-contact");
  if (!section || !add) return;
  let patch;
  try {
    patch = await ensureContactsPatch();
  } catch {
    return;
  }
  if (!section.isConnected || !add.isConnected) return;
  document.querySelectorAll(".sidebar-contacts-patch").forEach(image => image.remove());
  const sectionRect = section.getBoundingClientRect();
  const addRect = add.getBoundingClientRect();
  const image = document.createElement("img");
  image.className = "sidebar-contacts-patch";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.src = patch.image;
  image.style.cssText = "position:fixed;pointer-events:none;z-index:19;image-rendering:pixelated;" +
    `left:${sectionRect.left}px;top:${addRect.top}px;width:${patch.width}px;height:${patch.height}px;`;
  document.body.append(image);
}
