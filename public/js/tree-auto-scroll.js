export const TREE_AUTO_SCROLL = Object.freeze({
  edgeRatio: 0.1,
  stepPixels: 10,
  stepDurationMs: 200,
});

export function treeAutoScrollDirection({
  clientY,
  top,
  height,
  headerHeight = 0,
  scrollTop,
  scrollHeight,
}) {
  const maxScrollTop = Math.max(0, scrollHeight - height);
  if (height <= 0 || maxScrollTop <= 0) return 0;

  const visibleHeaderHeight = Math.max(0, Math.min(headerHeight, height));
  const edgeSize = (height - visibleHeaderHeight) * TREE_AUTO_SCROLL.edgeRatio;
  const topEdge = top + visibleHeaderHeight + edgeSize;
  const bottomEdge = top + height - edgeSize;

  if (clientY < topEdge && scrollTop > 0) return -1;
  if (clientY > bottomEdge && scrollTop < maxScrollTop) return 1;
  return 0;
}

export function clampTreeScrollTop(value, scrollHeight, height) {
  const maxScrollTop = Math.max(0, scrollHeight - height);
  return Math.max(0, Math.min(value, maxScrollTop));
}
