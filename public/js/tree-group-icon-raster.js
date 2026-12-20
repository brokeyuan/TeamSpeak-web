const iconCache = new Map();

function backgroundUrl(icon) {
  const value = icon.style.backgroundImage ||
    getComputedStyle(icon).backgroundImage ||
    "";
  const match = /^url\((["']?)(.*)\1\)$/.exec(value);
  return match ? match[2] : "";
}

function blobDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("icon read failed"));
    reader.readAsDataURL(blob);
  });
}

async function nativeIconRaster(url) {
  if (iconCache.has(url)) return iconCache.get(url);
  const promise = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`icon fetch HTTP ${response.status}`);
    const dataUrl = await blobDataUrl(await response.blob());
    const rendered = await fetch("/api/native/icon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: dataUrl, size: 17 }),
    });
    if (!rendered.ok) throw new Error(`native icon HTTP ${rendered.status}`);
    const payload = await rendered.json();
    if (typeof payload?.image !== "string") throw new Error("native icon response is invalid");
    return payload.image;
  })();
  iconCache.set(url, promise);
  return promise;
}

/**
 * Native CEF downsamples large group icons at device resolution; CSS background
 * scaling samples them differently. Ask the optional native bridge for a 26px
 * device frame of the 17px icon and display it with nearest-neighbour sampling.
 */
export async function upgradeMemberGroupIconRasters(root = document, { enabled = false } = {}) {
  if (!enabled || !root?.querySelectorAll) return;
  const icons = root.querySelectorAll(
    '.tree-person-status-icons .ts-server-tree-group-icon[data-tree-icon-key="serverGroups"]',
  );
  for (const icon of icons) {
    if (icon.dataset.groupRaster) continue;
    const url = backgroundUrl(icon);
    if (!url) continue;
    icon.dataset.groupRaster = "pending";
    let source = "";
    try {
      source = await nativeIconRaster(url);
    } catch {
      icon.dataset.groupRaster = "failed";
      continue;
    }
    if (!source) continue;
    const raster = document.createElement("img");
    raster.className = "tree-group-icon-raster";
    raster.src = source;
    raster.alt = "";
    raster.setAttribute("aria-hidden", "true");
    raster.decoding = "sync";
    icon.style.backgroundImage = "none";
    icon.append(raster);
    icon.dataset.groupRaster = "true";
  }
}
