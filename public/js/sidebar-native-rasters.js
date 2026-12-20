const LEGACY_RASTER_SELECTOR = ".sidebar-native-raster";

/**
 * Remove the former fixed native screenshots from the document.
 *
 * These images were positioned in viewport coordinates, so scrolling,
 * resizing, language changes and live mute or identity changes could leave
 * them detached from the controls they covered. The native-mode repairs now
 * use DOM-backed text and state, making these opaque rasters obsolete.
 */
export function clearSidebarNativeRasters(root = globalThis.document) {
  if (!root || typeof root.querySelectorAll !== "function") return 0;
  let removed = 0;
  for (const image of root.querySelectorAll(LEGACY_RASTER_SELECTOR)) {
    image.remove();
    removed += 1;
  }
  return removed;
}

/**
 * Keep the historical export callable until directory.js drops its old call.
 * Cleanup runs in every mode, including ordinary browser and dark themes.
 */
export function upgradeSidebarNativeRasters({ enabled = false } = {}) {
  const removed = clearSidebarNativeRasters();
  return {
    applied: false,
    enabled: Boolean(enabled),
    removed,
    source: "dom",
  };
}
