export const EXPLICIT_CLICK_KIND = Object.freeze({
  Single: "Single",
  SingleExplicit: "SingleExplicit",
  Double: "Double",
  Shift: "Shift",
  Meta: "Meta",
  Control: "Control",
  Middle: "Middle",
});

export function createExplicitClickController({
  dispatch,
  delayMs = 300,
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  if (typeof dispatch !== "function") {
    throw new TypeError("dispatch must be a function");
  }

  const timers = new Map();

  function clear(element) {
    const timer = timers.get(element);
    if (timer === undefined) return false;
    cancel(timer);
    timers.delete(element);
    return true;
  }

  function clearAll() {
    for (const timer of timers.values()) cancel(timer);
    timers.clear();
  }

  function emit(element, event, kind) {
    dispatch({ element, event, kind });
    return kind;
  }

  function click(element, event) {
    let modifier = null;
    if (event.shiftKey) modifier = EXPLICIT_CLICK_KIND.Shift;
    else if (event.metaKey) modifier = EXPLICIT_CLICK_KIND.Meta;
    else if (event.ctrlKey) modifier = EXPLICIT_CLICK_KIND.Control;

    if (modifier) {
      emit(element, event, modifier);
      clear(element);
      return modifier;
    }

    if (timers.has(element)) {
      clear(element);
      return emit(element, event, EXPLICIT_CLICK_KIND.Double);
    }

    const timer = schedule(() => {
      if (!timers.has(element)) return;
      timers.delete(element);
      emit(element, event, EXPLICIT_CLICK_KIND.SingleExplicit);
    }, delayMs);
    timers.set(element, timer);
    return emit(element, event, EXPLICIT_CLICK_KIND.Single);
  }

  function middle(element, event) {
    if (event.which !== 2) return null;
    return emit(element, event, EXPLICIT_CLICK_KIND.Middle);
  }

  return {
    click,
    middle,
    clear,
    clearAll,
    hasPending: element => timers.has(element),
  };
}
