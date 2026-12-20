// Pure helpers for the live member-state matrix gate (kept import-safe for node tests).
export const WAIVED_BLOCKER_CODES = new Set(["priority-speaker-no-writable-entry"]);

export function blockingBlockersFor(blockers = []) {
  return blockers.filter(blocker => !WAIVED_BLOCKER_CODES.has(blocker.code));
}

export function memberStateParityFailures(transitions = []) {
  return transitions.filter(transition => transition.writableEntry).filter(transition => {
    const rows = transition.diff?.statusRows ?? {};
    const webKinds = Array.isArray(rows.webKinds) ? rows.webKinds : [];
    const originalKinds = Array.isArray(rows.originalKinds) ? rows.originalKinds : [];
    const sameKinds = webKinds.length === originalKinds.length &&
      webKinds.every((kind, index) => String(kind) === String(originalKinds[index]));
    return transition.original?.captured !== true ||
      transition.diff?.available !== true ||
      rows.expectedKindsPresentInOriginal !== true ||
      rows.webCount !== rows.originalCount ||
      !sameKinds;
  });
}
