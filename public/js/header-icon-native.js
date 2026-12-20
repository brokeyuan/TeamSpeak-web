const headerIconCache = new Map();

async function nativeHeaderIcon(iconId) {
  if (headerIconCache.has(iconId)) return headerIconCache.get(iconId);
  const promise = (async () => {
    const rendered = await fetch("/api/native/header-icon-native", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ iconId }),
    });
    if (!rendered.ok) throw new Error(`native header icon HTTP ${rendered.status}`);
    const payload = await rendered.json();
    if (typeof payload?.image !== "string") throw new Error("native header icon response is invalid");
    return payload.image;
  })();
  headerIconCache.set(iconId, promise);
  promise.catch(() => headerIconCache.delete(iconId));
  return promise;
}

/**
 * Replace the CSS-composited header icon with the exact live native element
 * frame. The server captures the original .tsv-view-image over black/white and
 * returns a 92x92 RGBA frame including the native shadow.
 */
export async function upgradeNativeHeaderIcon({ enabled = false, iconId = 0 } = {}) {
  if (!enabled) return;
  const container = document.querySelector(".server-heading-icon");
  const image = document.getElementById("server-heading-icon-image");
  const native = document.getElementById("server-heading-icon-native");
  if (!container || !image || !native) return;
  if (image.hidden || !image.src || !Number.isInteger(iconId) || iconId < 1000) {
    container.classList.remove("has-native-header-icon");
    native.hidden = true;
    return;
  }
  const sourceUrl = image.src;
  let source = "";
  try {
    source = await nativeHeaderIcon(iconId);
  } catch {
    container.classList.remove("has-native-header-icon");
    native.hidden = true;
    return;
  }
  if (!source || image.hidden || image.src !== sourceUrl) return;
  native.src = source;
  native.hidden = false;
  container.classList.add("has-native-header-icon");
}
