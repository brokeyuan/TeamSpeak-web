(function exposeIdentityLevelModel(root, factory) {
  const model = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = model;
  }
  if (root) {
    root.TeamSpeakIdentityLevelModel = model;
  }
})(typeof globalThis === "object" ? globalThis : this, function createIdentityLevelModel() {
  "use strict";

  const DEFAULT_TARGET_LEVEL = 23;
  const SLIDER_MIN_LEVEL = 7;

  function normalizeLevel(value) {
    const level = Number(value);
    if (!Number.isFinite(level)) return null;
    return Math.min(100, Math.max(0, Math.trunc(level)));
  }

  function requiredLevel(extraMessage) {
    const value = String(extraMessage ?? "").trim();
    if (!value) return null;
    const direct = normalizeLevel(value);
    if (direct !== null && /^\d+$/.test(value)) return direct;
    const matches = [...value.matchAll(/\d+/g)];
    if (!matches.length) return null;
    return normalizeLevel(matches[matches.length - 1][0]);
  }

  function targetLevel(currentLevel, requestedLevel) {
    const current = normalizeLevel(currentLevel) ?? 0;
    const requested = normalizeLevel(requestedLevel);
    return Math.min(
      100,
      Math.max(
        current,
        requested && requested > 0 ? requested : 0,
        DEFAULT_TARGET_LEVEL,
      ),
    );
  }

  function clampTarget(currentLevel, target) {
    const current = normalizeLevel(currentLevel) ?? 0;
    const normalized = normalizeLevel(target);
    return Math.min(100, Math.max(current, normalized ?? current));
  }

  function improveTarget(currentLevel, target) {
    const current = normalizeLevel(currentLevel) ?? 0;
    const clamped = clampTarget(current, target);
    return clamped <= current ? Math.min(100, current + 1) : clamped;
  }

  function sliderSegments(currentLevel, target) {
    const current = normalizeLevel(currentLevel) ?? SLIDER_MIN_LEVEL;
    const targetValue = clampTarget(current, target);
    return Math.min(10, Math.max(1, Math.min(targetValue, current) - SLIDER_MIN_LEVEL));
  }

  function shouldReconnect(currentLevel, requestedLevel) {
    const current = normalizeLevel(currentLevel);
    const requested = normalizeLevel(requestedLevel);
    return current !== null && requested !== null && requested > 0 && current >= requested;
  }

  function progressPercent(currentLevel, target) {
    const current = normalizeLevel(currentLevel) ?? SLIDER_MIN_LEVEL;
    const targetValue = Math.max(SLIDER_MIN_LEVEL + 1, clampTarget(current, target));
    return Math.min(
      100,
      Math.max(0, ((current - SLIDER_MIN_LEVEL) / (targetValue - SLIDER_MIN_LEVEL)) * 100),
    );
  }

  return Object.freeze({
    DEFAULT_TARGET_LEVEL,
    SLIDER_MIN_LEVEL,
    clampTarget,
    improveTarget,
    normalizeLevel,
    progressPercent,
    requiredLevel,
    shouldReconnect,
    sliderSegments,
    targetLevel,
  });
});
