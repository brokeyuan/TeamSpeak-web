export const SERVER_PAGE_SIZE_OPTIONS = Object.freeze([10, 25, 50, 100, 250, 500]);
export const DEFAULT_SERVER_PAGE_SIZE = 25;

let nextPickerId = 0;

function normalizeOptions(options) {
  const normalized = [...options].map(Number);
  if (!normalized.length || normalized.some(value => !Number.isFinite(value) || value <= 0)) {
    throw new TypeError("Page size options must contain at least one positive number.");
  }
  return Object.freeze([...new Set(normalized)]);
}

function normalizeValue(value, options) {
  const numeric = Number(value);
  return options.includes(numeric) ? numeric : options[0];
}

/**
 * Recreates the non-searchable vue-multiselect instance used by TSPagination.
 * The source component activates on focus, moves a bounded pointer with Up/Down,
 * selects with Enter and tears down with Escape.
 */
export function createPageSizePicker({
  host,
  value = DEFAULT_SERVER_PAGE_SIZE,
  options = SERVER_PAGE_SIZE_OPTIONS,
  onChange = () => {},
  label = "Entries per page",
  maxHeight = 240,
  optionHeight = 40,
} = {}) {
  if (!host || typeof host.replaceChildren !== "function") {
    throw new TypeError("createPageSizePicker requires a host element.");
  }
  if (typeof onChange !== "function") {
    throw new TypeError("onChange must be a function.");
  }
  if (!Number.isFinite(maxHeight) || maxHeight <= 0) {
    throw new TypeError("maxHeight must be a positive number.");
  }
  if (!Number.isFinite(optionHeight) || optionHeight <= 0) {
    throw new TypeError("optionHeight must be a positive number.");
  }

  const documentRef = host.ownerDocument ?? globalThis.document;
  if (!documentRef?.createElement) {
    throw new TypeError("createPageSizePicker requires a DOM document.");
  }

  let availableOptions = normalizeOptions(options);
  let selectedValue = normalizeValue(value, availableOptions);
  let pointer = 0;
  let pointerDirty = false;
  let isOpen = false;
  let restoringFocus = false;
  let destroyed = false;
  let optionEntries = [];
  let optimizedHeight = maxHeight;

  const pickerId = String(++nextPickerId);
  const listboxId = `listbox-${pickerId}`;
  const root = documentRef.createElement("div");
  const caret = documentRef.createElement("div");
  const tags = documentRef.createElement("div");
  const tagsWrap = documentRef.createElement("div");
  const spinner = documentRef.createElement("div");
  const selectedLabel = documentRef.createElement("span");
  const contentWrapper = documentRef.createElement("div");
  const content = documentRef.createElement("ul");

  root.className = "multiselect ts-select-small";
  root.tabIndex = 0;
  root.setAttribute("role", "combobox");
  root.setAttribute("aria-owns", listboxId);

  caret.className = "multiselect__select";

  tags.className = "multiselect__tags";
  tagsWrap.className = "multiselect__tags-wrap";
  tagsWrap.style.display = "none";
  spinner.className = "multiselect__spinner";
  spinner.style.display = "none";
  selectedLabel.className = "multiselect__single";

  contentWrapper.className = "multiselect__content-wrapper";
  contentWrapper.tabIndex = -1;
  contentWrapper.style.display = "none";

  content.className = "multiselect__content";
  content.setAttribute("role", "listbox");
  content.setAttribute("id", listboxId);
  contentWrapper.append(content);
  tags.append(tagsWrap, spinner, selectedLabel);
  root.append(caret, tags, contentWrapper);

  function updateSelection() {
    selectedLabel.textContent = String(selectedValue);
    for (const entry of optionEntries) {
      const selected = entry.value === selectedValue;
      entry.option.classList.toggle("multiselect__option--selected", selected);
    }
  }

  function setPointer(nextPointer, { dirty = true, scroll = false } = {}) {
    if (!optionEntries.length) return;
    const previousPointer = pointer;
    pointer = Math.max(0, Math.min(optionEntries.length - 1, nextPointer));
    if (dirty) pointerDirty = true;
    for (const [index, entry] of optionEntries.entries()) {
      entry.option.classList.toggle("multiselect__option--highlight", index === pointer);
    }
    if (isOpen) {
      if (scroll) {
        const pointerPosition = pointer * optionHeight;
        const visibleElements = optimizedHeight / optionHeight;
        if (pointer > previousPointer) {
          const bottomBoundary = pointerPosition - (visibleElements - 1) * optionHeight;
          if ((contentWrapper.scrollTop ?? 0) <= bottomBoundary) {
            contentWrapper.scrollTop = bottomBoundary;
          }
        } else if (pointer < previousPointer) {
          if ((contentWrapper.scrollTop ?? 0) >= pointerPosition) {
            contentWrapper.scrollTop = pointerPosition;
          }
        }
      }
    }
  }

  function replaceOptions(nextOptions) {
    availableOptions = normalizeOptions(nextOptions);
    for (const entry of optionEntries) entry.element.remove?.();
    optionEntries = [];

    for (const optionValue of availableOptions) {
      const element = documentRef.createElement("li");
      const option = documentRef.createElement("span");
      const optionLabel = documentRef.createElement("span");
      const optionIndex = optionEntries.length;
      element.className = "multiselect__element";
      element.id = `${pickerId}-${optionIndex}`;
      element.setAttribute("role", "option");
      option.className = "multiselect__option";
      option.setAttribute("data-select", "");
      option.setAttribute("data-selected", "");
      option.setAttribute("data-deselect", "");
      optionLabel.textContent = String(optionValue);
      option.append(optionLabel);
      element.append(option);
      content.append(element);

      const entry = { value: optionValue, element, option };
      optionEntries.push(entry);
      option.addEventListener("mouseenter", () => setPointer(optionEntries.indexOf(entry)));
      option.addEventListener("mousedown", event => {
        event.preventDefault();
        event.stopPropagation();
      });
      option.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        selectValue(optionValue, "pointer");
      });
    }

    selectedValue = normalizeValue(selectedValue, availableOptions);
    updateSelection();
    setPointer(Math.min(pointer, optionEntries.length - 1));
  }

  function adjustPosition() {
    const view = documentRef.defaultView;
    if (!view || typeof root.getBoundingClientRect !== "function") return;
    const bounds = root.getBoundingClientRect();
    const below = view.innerHeight - bounds.bottom;
    const above = bounds.top;
    const openBelow = below > maxHeight || below > above;
    root.classList.toggle("multiselect--above", !openBelow);
    optimizedHeight = Math.min((openBelow ? below : above) - optionHeight, maxHeight);
    contentWrapper.style.maxHeight = `${optimizedHeight}px`;
  }

  function open({ focus = true } = {}) {
    if (destroyed || isOpen) return;
    adjustPosition();
    isOpen = true;
    root.classList.add("multiselect--active");
    contentWrapper.style.display = "block";
    pointerDirty = false;
    setPointer(pointer, { dirty: false });
    if (focus) root.focus?.({ preventScroll: true });
  }

  function close({ restoreFocus = true } = {}) {
    if (destroyed || !isOpen) return;
    isOpen = false;
    root.classList.remove("multiselect--active");
    contentWrapper.style.display = "none";
    pointerDirty = false;
    if (restoreFocus) {
      restoringFocus = true;
      root.focus?.({ preventScroll: true });
      restoringFocus = false;
    }
  }

  function selectValue(nextValue, source) {
    const previousValue = selectedValue;
    if (nextValue === selectedValue) {
      pointer = 0;
      setPointer(pointer, { dirty: false });
      close({ restoreFocus: true });
      return false;
    }

    selectedValue = nextValue;
    updateSelection();
    pointer = 0;
    setPointer(pointer, { dirty: false });
    try {
      onChange(selectedValue, previousValue, source);
    } finally {
      close({ restoreFocus: true });
    }
    return true;
  }

  function onTriggerMousedown(event) {
    event.preventDefault();
    event.stopPropagation();
    if (isOpen) close({ restoreFocus: true });
    else open();
  }

  function onRootFocus() {
    if (restoringFocus) return;
    open({ focus: false });
  }

  function onRootBlur(event) {
    if (!isOpen || root.contains?.(event.relatedTarget)) return;
    close({ restoreFocus: false });
  }

  function onKeyDown(event) {
    const key = event.key;
    if (key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) open({ focus: false });
      if (pointer < optionEntries.length - 1) {
        setPointer(pointer + 1, { scroll: true });
      } else {
        pointerDirty = true;
      }
      return;
    }
    if (key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) open({ focus: false });
      if (pointer > 0) {
        setPointer(pointer - 1, { scroll: true });
      } else {
        pointerDirty = true;
      }
      return;
    }
  }

  function onKeyPress(event) {
    const key = event.key;
    if (key === "Enter" || key === "Tab") {
      if (!isOpen) return;
      if (key === "Tab" && !pointerDirty) return;
      event.stopPropagation();
      if (optionEntries[pointer]) selectValue(optionEntries[pointer].value, "keyboard");
      return;
    }
  }

  function onKeyUp(event) {
    if (event.key === "Escape" && isOpen) close({ restoreFocus: true });
  }

  function onDocumentMousedown(event) {
    if (!isOpen) return;
    if (root.contains?.(event.target)) return;
    close({ restoreFocus: false });
  }

  caret.addEventListener("mousedown", onTriggerMousedown);
  selectedLabel.addEventListener("mousedown", onTriggerMousedown);
  contentWrapper.addEventListener("mousedown", event => event.preventDefault());
  root.addEventListener("focus", onRootFocus);
  root.addEventListener("blur", onRootBlur);
  root.addEventListener("keydown", onKeyDown);
  root.addEventListener("keypress", onKeyPress);
  root.addEventListener("keyup", onKeyUp);
  documentRef.addEventListener?.("mousedown", onDocumentMousedown, true);

  replaceOptions(availableOptions);
  host.replaceChildren(root);

  const controller = {
    element: root,
    menu: contentWrapper,
    listbox: content,
    get value() {
      return selectedValue;
    },
    get isOpen() {
      return isOpen;
    },
    open,
    close,
    focus() {
      root.focus?.({ preventScroll: true });
    },
    setValue(nextValue, { emit = false } = {}) {
      const normalized = normalizeValue(nextValue, availableOptions);
      if (!emit) {
        selectedValue = normalized;
        updateSelection();
        return;
      }
      selectValue(normalized, "api");
    },
    setOptions(nextOptions) {
      replaceOptions(nextOptions);
      if (isOpen) setPointer(pointer);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      documentRef.removeEventListener?.("mousedown", onDocumentMousedown, true);
      caret.removeEventListener("mousedown", onTriggerMousedown);
      selectedLabel.removeEventListener("mousedown", onTriggerMousedown);
      root.removeEventListener("focus", onRootFocus);
      root.removeEventListener("blur", onRootBlur);
      root.removeEventListener("keydown", onKeyDown);
      root.removeEventListener("keypress", onKeyPress);
      root.removeEventListener("keyup", onKeyUp);
      root.remove?.();
    },
  };

  return controller;
}
