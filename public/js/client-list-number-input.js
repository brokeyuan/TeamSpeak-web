export const CLIENT_LIST_NUMBER_INPUT_INITIAL_DELAY = 500;
export const CLIENT_LIST_NUMBER_INPUT_START_INTERVAL = 200;
export const CLIENT_LIST_NUMBER_INPUT_END_INTERVAL = 40;
export const CLIENT_LIST_NUMBER_INPUT_END_STEPS = 30;
export const CLIENT_LIST_NUMBER_INPUT_CLAMP_DURATION = 1200;

const MAXIMUM_SAFE_INTEGER = Number.MAX_SAFE_INTEGER;

function assertFiniteNumber(name, value) {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
}

function normalizeFunction(name, value) {
  if (typeof value !== "function") {
    throw new TypeError(`${name} must be a function.`);
  }
  return value;
}

function normalizeBounds(minimum, maximum) {
  assertFiniteNumber("minimum", minimum);
  assertFiniteNumber("maximum", maximum);
  if (minimum > maximum) {
    throw new RangeError("minimum must not be greater than maximum.");
  }
  return {
    minimum: Math.round(minimum),
    maximum: Math.round(maximum),
  };
}

function formatValue(value) {
  return value === null || value === undefined ? "" : String(value);
}

function easeOutSine(progress) {
  return Math.sin(progress * Math.PI / 2);
}

function defaultCreateIcon(documentRef, name) {
  const icon = documentRef.createElement("span");
  icon.className = `tsv-icon client-list-number-input-icon ${name}`;
  icon.setAttribute("data-icon", name);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

/**
 * Creates the bounded integer picker used by Client List pagination.
 *
 * Programmatic setValue calls behave like updating the original component's
 * value prop and do not emit callbacks. setBounds preserves the original
 * component's behavior by emitting once when a bound change clamps a value.
 */
export function createClientListNumberInput({
  documentRef = globalThis.document,
  minimum = 0,
  maximum = MAXIMUM_SAFE_INTEGER,
  value = minimum,
  onCommit = () => {},
  onValueChanged = () => {},
  createIcon = name => defaultCreateIcon(documentRef, name),
} = {}) {
  if (!documentRef?.createElement) {
    throw new TypeError("documentRef must provide createElement.");
  }
  normalizeFunction("onCommit", onCommit);
  normalizeFunction("onValueChanged", onValueChanged);
  normalizeFunction("createIcon", createIcon);

  let bounds = normalizeBounds(minimum, maximum);
  let committed = null;
  let announced = null;
  let focusValue = null;
  let draft = "";
  let dirty = false;
  let focused = false;
  let destroyed = false;
  let clampNoticeTimer = null;
  let clickAndHoldTimer = null;
  let clickAndHoldDirection = false;
  let clickAndHoldDelay = CLIENT_LIST_NUMBER_INPUT_START_INTERVAL;
  let clickAndHoldStep = 0;

  const timerHost = documentRef.defaultView ?? globalThis;
  if (typeof timerHost.setTimeout !== "function") {
    throw new TypeError("documentRef.defaultView must provide setTimeout.");
  }
  if (typeof timerHost.clearTimeout !== "function") {
    throw new TypeError("documentRef.defaultView must provide clearTimeout.");
  }

  const root = documentRef.createElement("div");
  const firstButton = createButton("navigation_first", "First page");
  const previousButton = createButton("navigation_back", "Previous page");
  const field = documentRef.createElement("div");
  const input = documentRef.createElement("input");
  const nextButton = createButton("navigation_forward", "Next page");
  const lastButton = createButton("navigation_last", "Last page");

  root.className = "tsv-number-picker client-list-number-input";
  field.className = "tsv-number-picker-field client-list-number-input-field";

  input.type = "text";
  input.className = "tsv-number-picker-input client-list-number-input-control";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.inputMode = "numeric";
  input.setAttribute("role", "spinbutton");
  input.setAttribute("autocomplete", "off");
  input.setAttribute("spellcheck", "false");

  field.append(input);
  root.append(firstButton, previousButton, field, nextButton, lastButton);

  const listeners = [];

  function readFiniteValue(candidate) {
    const numeric = Number(candidate);
    return Number.isFinite(numeric) ? numeric : null;
  }

  function clampToBounds(candidate) {
    return Math.min(bounds.maximum, Math.max(bounds.minimum, Math.round(candidate)));
  }

  function requiresNegativeDraft() {
    return bounds.minimum < 0;
  }

  function parsedDraft() {
    if (draft === "") return null;
    const pattern = requiresNegativeDraft() ? /^-?\d+$/ : /^\d+$/;
    return pattern.test(draft) ? Number(draft) : null;
  }

  function isLiveValid(candidate) {
    return candidate !== null && candidate >= bounds.minimum && candidate <= bounds.maximum;
  }

  function allowedDraft(candidate) {
    return (requiresNegativeDraft() ? /^-?\d*$/ : /^\d*$/).test(candidate);
  }

  function currentValue() {
    return parsedDraft() ?? committed ?? 0;
  }

  function hasMinimumBeenReached() {
    return currentValue() <= bounds.minimum;
  }

  function hasMaximumBeenReached() {
    return currentValue() >= bounds.maximum;
  }

  function isInvalid() {
    if (!dirty) return false;
    const parsed = parsedDraft();
    return parsed !== null && !isLiveValid(parsed);
  }

  function updateInputPresentation() {
    input.value = draft;
    input.style.width = `${("00" + draft).length}ch`;
    input.setAttribute("title", `${bounds.minimum} \u2013 ${bounds.maximum}`);
    input.setAttribute("aria-valuemin", String(bounds.minimum));
    if (bounds.maximum < MAXIMUM_SAFE_INTEGER) {
      input.setAttribute("aria-valuemax", String(bounds.maximum));
    } else {
      input.removeAttribute("aria-valuemax");
    }
    if (committed === null) {
      input.removeAttribute("aria-valuenow");
    } else {
      input.setAttribute("aria-valuenow", String(committed));
    }
    input.classList.toggle("tsv-invalid", isInvalid());
    if (isInvalid()) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");

    setButtonDisabled(firstButton, hasMinimumBeenReached());
    setButtonDisabled(previousButton, hasMinimumBeenReached());
    setButtonDisabled(nextButton, hasMaximumBeenReached());
    setButtonDisabled(lastButton, hasMaximumBeenReached());
  }

  function setButtonDisabled(button, disabled) {
    button.disabled = disabled;
    button.classList.toggle("disabled", disabled);
    button.setAttribute("aria-disabled", String(disabled));
  }

  function updateDraft(nextDraft) {
    draft = nextDraft;
    updateInputPresentation();
  }

  function apply(nextValue) {
    const normalized = nextValue === null ? null : clampToBounds(nextValue);
    draft = formatValue(normalized);
    dirty = false;
    focusValue = normalized;
    if (normalized !== committed) {
      committed = normalized;
      updateInputPresentation();
      onCommit(normalized);
    } else {
      updateInputPresentation();
    }
    if (normalized !== announced) {
      announced = normalized;
      onValueChanged(normalized);
    }
    return normalized;
  }

  function flashClampNotice() {
    if (clampNoticeTimer !== null) {
      timerHost.clearTimeout(clampNoticeTimer);
      clampNoticeTimer = null;
    }
    input.classList.add("tsv-clamped");
    clampNoticeTimer = timerHost.setTimeout(() => {
      clampNoticeTimer = null;
      input.classList.remove("tsv-clamped");
    }, CLIENT_LIST_NUMBER_INPUT_CLAMP_DURATION);
  }

  function commit() {
    if (!dirty) {
      draft = formatValue(committed);
      updateInputPresentation();
      return;
    }
    const parsed = parsedDraft();
    const requested = parsed ?? committed;
    if (requested === null) {
      draft = "";
      dirty = false;
      updateInputPresentation();
      return;
    }
    const normalized = clampToBounds(requested);
    if (parsed !== null && normalized !== parsed) flashClampNotice();
    apply(normalized);
  }

  function restoreFocusValue() {
    if (destroyed) return;
    dirty = false;
    if (focusValue !== null && committed !== focusValue) {
      committed = focusValue;
      onCommit(committed);
    }
    draft = formatValue(committed);
    updateInputPresentation();
    input.blur?.();
  }

  function adjustValue(direction) {
    if (destroyed) return null;
    if (direction && hasMaximumBeenReached()) return committed;
    if (!direction && hasMinimumBeenReached()) return committed;
    return apply(clampToBounds(currentValue() + (direction ? 1 : -1)));
  }

  function applyBoundary(direction) {
    if (destroyed) return committed;
    return apply(direction ? bounds.maximum : bounds.minimum);
  }

  function clearClickAndHold() {
    if (clickAndHoldTimer === null) return;
    timerHost.clearTimeout(clickAndHoldTimer);
    clickAndHoldTimer = null;
  }

  function startClickAndHold(direction) {
    if (destroyed || clickAndHoldTimer !== null) return;
    const button = direction ? nextButton : previousButton;
    if (button.disabled) return;
    clickAndHoldDirection = direction;
    clickAndHoldDelay = CLIENT_LIST_NUMBER_INPUT_START_INTERVAL;
    clickAndHoldStep = 0;

    const tick = () => {
      if (destroyed) return;
      adjustValue(clickAndHoldDirection);
      clickAndHoldTimer = timerHost.setTimeout(tick, clickAndHoldDelay);
      clickAndHoldStep += 1;
      const progress = Math.min(1, clickAndHoldStep / CLIENT_LIST_NUMBER_INPUT_END_STEPS);
      clickAndHoldDelay = CLIENT_LIST_NUMBER_INPUT_START_INTERVAL
        - easeOutSine(progress)
          * (CLIENT_LIST_NUMBER_INPUT_START_INTERVAL - CLIENT_LIST_NUMBER_INPUT_END_INTERVAL);
    };

    clickAndHoldTimer = timerHost.setTimeout(
      tick,
      CLIENT_LIST_NUMBER_INPUT_INITIAL_DELAY,
    );
  }

  function createButton(iconName, label) {
    const button = documentRef.createElement("button");
    button.type = "button";
    button.className = [
      "tsv-item-accessory",
      "tsv-number-picker-button",
      "background",
      "client-list-number-input-button",
    ].join(" ");
    button.setAttribute("aria-label", label);
    const icon = createIcon(iconName);
    if (typeof icon === "string") {
      const iconElement = documentRef.createElement("span");
      iconElement.className = `tsv-icon client-list-number-input-icon ${iconName}`;
      iconElement.setAttribute("data-icon", iconName);
      iconElement.setAttribute("aria-hidden", "true");
      iconElement.textContent = icon;
      button.append(iconElement);
    } else if (icon) {
      icon.setAttribute?.("aria-hidden", "true");
      button.append(icon);
    }
    return button;
  }

  function listen(target, type, listener) {
    target.addEventListener(type, listener);
    listeners.push([target, type, listener]);
  }

  listen(firstButton, "click", event => {
    event.stopPropagation();
    applyBoundary(false);
  });
  listen(previousButton, "click", event => {
    event.stopPropagation();
    adjustValue(false);
  });
  listen(previousButton, "mousedown", event => {
    event.stopPropagation();
    startClickAndHold(false);
  });
  listen(nextButton, "click", event => {
    event.stopPropagation();
    adjustValue(true);
  });
  listen(nextButton, "mousedown", event => {
    event.stopPropagation();
    startClickAndHold(true);
  });
  listen(lastButton, "click", event => {
    event.stopPropagation();
    applyBoundary(true);
  });

  for (const button of [previousButton, nextButton]) {
    listen(button, "mouseup", clearClickAndHold);
    listen(button, "mouseleave", clearClickAndHold);
  }

  listen(input, "input", event => {
    const candidate = String(event.target.value);
    if (!allowedDraft(candidate)) {
      event.target.value = draft;
      return;
    }
    draft = candidate;
    dirty = true;
    const parsed = parsedDraft();
    if (parsed !== null && isLiveValid(parsed) && parsed !== committed) {
      committed = parsed;
      updateInputPresentation();
      onCommit(parsed);
    } else {
      updateInputPresentation();
    }
  });
  listen(input, "focus", () => {
    focused = true;
    focusValue = committed;
  });
  listen(input, "blur", () => {
    focused = false;
    commit();
  });
  listen(input, "keydown", event => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      adjustValue(true);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      adjustValue(false);
      return;
    }
    if (event.key === "Escape" || event.key === "Esc") {
      event.preventDefault();
      restoreFocusValue();
    }
  });
  listen(input, "keyup", event => {
    if (event.key === "Enter") commit();
  });

  function setBounds({ minimum: nextMinimum = bounds.minimum, maximum: nextMaximum = bounds.maximum, value: requestedValue } = {}) {
    if (destroyed) return committed;
    bounds = normalizeBounds(nextMinimum, nextMaximum);
    const candidate = requestedValue === undefined ? committed : readFiniteValue(requestedValue);
    if (candidate === null) {
      draft = formatValue(committed);
      dirty = false;
      updateInputPresentation();
      return committed;
    }
    const normalized = clampToBounds(candidate);
    if (normalized !== committed) {
      committed = normalized;
      announced = normalized;
      focusValue = normalized;
      if (!(focused && dirty)) {
        draft = formatValue(normalized);
        dirty = false;
      }
      updateInputPresentation();
      onCommit(normalized);
      onValueChanged(normalized);
    } else {
      if (!(focused && dirty)) {
        draft = formatValue(committed);
        dirty = false;
      }
      updateInputPresentation();
    }
    return committed;
  }

  function setValue(nextValue) {
    if (destroyed) return committed;
    const candidate = readFiniteValue(nextValue);
    const normalized = candidate === null ? null : clampToBounds(candidate);
    if (normalized !== committed) {
      committed = normalized;
      announced = normalized;
      focusValue = normalized;
      if (!(focused && dirty)) {
        draft = formatValue(normalized);
        dirty = false;
      }
    }
    updateInputPresentation();
    return committed;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearClickAndHold();
    if (clampNoticeTimer !== null) {
      timerHost.clearTimeout(clampNoticeTimer);
      clampNoticeTimer = null;
    }
    for (const [target, type, listener] of listeners) {
      target.removeEventListener(type, listener);
    }
    listeners.length = 0;
    input.classList.remove("tsv-clamped", "tsv-invalid");
    root.remove?.();
  }

  const initial = readFiniteValue(value);
  committed = initial === null ? null : clampToBounds(initial);
  announced = committed;
  focusValue = committed;
  draft = formatValue(committed);
  updateInputPresentation();

  return {
    element: root,
    input,
    buttons: Object.freeze({
      first: firstButton,
      previous: previousButton,
      next: nextButton,
      last: lastButton,
    }),
    setBounds,
    setValue,
    destroy,
  };
}
