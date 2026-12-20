export const ACTIVITY_SLIDEOVER_LAYOUT = Object.freeze({
  sidebarWidth: 270,
  compactSidebarWidth: 62,
  mainWidth: 500,
  minimumBaseWidth: 290,
  minimumWidth: 260,
  gutter: 30,
  closeThreshold: 114,
  expandThreshold: 108,
});

function dimension(value, fallback) {
  return Number.isFinite(value) ? Math.max(0, value) : fallback;
}

export function activitySlideoverGeometry({
  viewportWidth,
  sidebarWidth = ACTIVITY_SLIDEOVER_LAYOUT.sidebarWidth,
  sidebarVisible = true,
  mainWidth = ACTIVITY_SLIDEOVER_LAYOUT.mainWidth,
  dragPosition = 0,
  dragging = false,
} = {}) {
  const viewport = dimension(viewportWidth, 0);
  const sidebar = sidebarVisible
    ? dimension(sidebarWidth, ACTIVITY_SLIDEOVER_LAYOUT.sidebarWidth)
    : 0;
  const main = dimension(mainWidth, ACTIVITY_SLIDEOVER_LAYOUT.mainWidth);
  const drag = Number.isFinite(dragPosition) ? dragPosition : 0;

  let baseWidth = viewport - main - sidebar;
  if (baseWidth < ACTIVITY_SLIDEOVER_LAYOUT.minimumBaseWidth) {
    baseWidth = ACTIVITY_SLIDEOVER_LAYOUT.minimumBaseWidth;
  }
  baseWidth -= ACTIVITY_SLIDEOVER_LAYOUT.gutter;

  const expandedLimit = Math.max(
    0,
    sidebarVisible ? viewport - sidebar : main,
  );
  let currentWidth = baseWidth;
  let right = 0;

  if (drag < 0) {
    currentWidth = Math.min(baseWidth - drag, expandedLimit);
  } else if (drag > 0) {
    right = -drag;
  }

  let condensed = 0;
  if (
    drag > 0 &&
    baseWidth - drag <= ACTIVITY_SLIDEOVER_LAYOUT.closeThreshold
  ) {
    condensed = 1;
  } else if (
    drag < 0 &&
    expandedLimit - currentWidth <= ACTIVITY_SLIDEOVER_LAYOUT.expandThreshold
  ) {
    condensed = -1;
  }

  return {
    baseWidth,
    currentWidth,
    dragPosition: drag,
    expandedLimit,
    right,
    condensed,
    transition: dragging ? "all 0s" : "all 0.2s",
  };
}
