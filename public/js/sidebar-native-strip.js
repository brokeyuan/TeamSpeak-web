// Older desktop sessions may have left a fixed scrollbar above the live sidebar.
export function upgradeSidebarStrip() {
  document.querySelectorAll(".sidebar-native-strip").forEach(strip => strip.remove());
}
