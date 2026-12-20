const LEGACY_FOOTER_SELECTOR = [
  ".sidebar-footer-patch",
  ".sidebar-footer-avatar-cover",
  ".sidebar-footer-avatar",
  ".sidebar-footer-avatar-dot",
].join(",");

/**
 * Delete the former viewport-fixed footer screenshot and its avatar pieces.
 * The footer's real profile name, avatar and status must remain authoritative.
 */
export function clearSidebarFooterPatches(root = globalThis.document) {
  if (!root || typeof root.querySelectorAll !== "function") return 0;
  let removed = 0;
  for (const image of root.querySelectorAll(LEGACY_FOOTER_SELECTOR)) {
    image.remove();
    removed += 1;
  }
  return removed;
}

/**
 * Preserve the exported entry point for directory.js while removing the
 * stale native footer image in native, ordinary-browser and dark modes.
 */
export async function upgradeSidebarFooterPatch({ enabled = false } = {}) {
  const removed = clearSidebarFooterPatches();
  return {
    applied: false,
    enabled: Boolean(enabled),
    removed,
    source: "dom",
  };
}
