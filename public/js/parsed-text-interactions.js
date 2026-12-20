const mountedRoots = new WeakMap();
let tooltipSequence = 0;

const TOOLTIP_SHOW_DELAY = 400;
const TOOLTIP_HIDE_DELAY = 100;
const COPY_FEEDBACK_DURATION = 1600;
const COPY_FAILURE_DURATION = 2600;
const IMAGE_PAN_OVERSCAN_RATIO = 0.08;
const IMAGE_PAN_OVERSCAN_MAX = 48;
const IMAGE_PAN_OVERSCAN_EDGE = 24;

function languageIsChinese(documentRef) {
  const language = String(
    documentRef?.documentElement?.dataset?.language
    ?? documentRef?.documentElement?.lang
    ?? "",
  ).toLowerCase();
  return language.startsWith("zh");
}

function defaultCopyLabels(documentRef) {
  return languageIsChinese(documentRef)
    ? {
      copied: "已复制",
      copyFailed: "复制失败",
    }
    : {
      copied: "Copied",
      copyFailed: "Copy failed",
    };
}

function timerFunctions(root, options) {
  const documentRef = options.document ?? root.ownerDocument ?? globalThis.document;
  const view = options.window ?? documentRef?.defaultView ?? globalThis.window;
  const setTimeoutFunction = options.setTimeout
    ?? view?.setTimeout?.bind(view)
    ?? globalThis.setTimeout;
  const clearTimeoutFunction = options.clearTimeout
    ?? view?.clearTimeout?.bind(view)
    ?? globalThis.clearTimeout;
  return {
    clearTimeout: clearTimeoutFunction,
    setTimeout: setTimeoutFunction,
  };
}

function closestTarget(event, selector) {
  return event?.target?.closest?.(selector) ?? null;
}

function cancelEvent(event) {
  event?.preventDefault?.();
  event?.stopPropagation?.();
}

function decodeBase64Utf8(value) {
  if (!value) return "";
  try {
    const binary = globalThis.atob(String(value));
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return "";
  }
}

function codeBlockPayload(button) {
  const wrapper = button.closest?.(".md-codeblock-with-copy") ?? button.parentNode;
  const code = wrapper?.querySelector?.("code[data-code]")
    ?? wrapper?.querySelector?.("pre code")
    ?? wrapper?.querySelector?.("code");
  const encoded = code?.getAttribute?.("data-code")
    ?? code?.dataset?.code
    ?? "";
  return {
    html: code?.parentElement?.outerHTML
      ?? code?.parentNode?.outerHTML
      ?? code?.closest?.("pre")?.outerHTML
      ?? wrapper?.querySelector?.("pre")?.outerHTML
      ?? "",
    text: decodeBase64Utf8(encoded) || code?.textContent || "",
  };
}

async function writeClipboardPayload(payload, options, documentRef) {
  const writer = options.writeClipboard
    ?? options.copyText
    ?? options.writeClipboardData;
  if (typeof writer === "function") {
    await writer(payload.text, payload);
    return;
  }

  const clipboard = options.clipboard
    ?? documentRef?.defaultView?.navigator?.clipboard
    ?? globalThis.navigator?.clipboard;
  const ClipboardItemConstructor = options.ClipboardItem
    ?? documentRef?.defaultView?.ClipboardItem
    ?? globalThis.ClipboardItem;
  if (clipboard?.write && typeof ClipboardItemConstructor === "function") {
    const item = new ClipboardItemConstructor({
      "text/html": new Blob([payload.html], { type: "text/html" }),
      "text/plain": new Blob([payload.text], { type: "text/plain" }),
    });
    await clipboard.write([item]);
    return;
  }
  if (typeof clipboard?.writeText === "function") {
    await clipboard.writeText(payload.text);
    return;
  }
  throw new Error("Clipboard writing is unavailable");
}

function setCopyFeedback(button, state, labels, timer, activeFeedback) {
  const previous = activeFeedback.get(button);
  if (previous) {
    timer.clearTimeout(previous.timer);
    previous.element.remove?.();
  }

  const documentRef = button.ownerDocument;
  const feedback = documentRef.createElement("span");
  feedback.className = "md-codeblock-copy-feedback";
  feedback.setAttribute("role", "status");
  feedback.setAttribute("aria-live", "polite");
  feedback.setAttribute("data-state", state);
  feedback.textContent = state === "copied" ? labels.copied : labels.copyFailed;
  button.setAttribute("data-copy-state", state);
  button.append(feedback);

  const timeoutId = timer.setTimeout(() => {
    feedback.remove?.();
    if (activeFeedback.get(button)?.element === feedback) {
      activeFeedback.delete(button);
      button.removeAttribute("data-copy-state");
    }
  }, state === "copied" ? COPY_FEEDBACK_DURATION : COPY_FAILURE_DURATION);
  activeFeedback.set(button, { element: feedback, timer: timeoutId });
}

function linkTooltipContent(link, documentRef, labels) {
  const tooltip = documentRef.createElement("div");
  tooltip.className = "md-link-tooltip";
  tooltip.id = `parsed-text-link-tooltip-${++tooltipSequence}`;
  tooltip.setAttribute("role", "tooltip");
  tooltip.setAttribute("hidden", "");
  tooltip.setAttribute("data-visible", "false");
  tooltip.setAttribute(
    "style",
    "position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;max-width:min(420px,calc(100vw - 16px));white-space:pre-wrap;",
  );
  return { link, labels, tooltip };
}

function linkAddress(link) {
  return link.getAttribute?.("href") || link.href || "";
}

function readSvgViewBox(svg) {
  const source = svg?.getAttribute?.("viewBox") ?? "";
  const values = source.trim().split(/[\s,]+/).map(Number);
  if (values.length === 4 && values.every(Number.isFinite) && values[2] > 0 && values[3] > 0) {
    return { height: values[3], width: values[2], x: values[0], y: values[1] };
  }
  const width = Number.parseFloat(svg?.getAttribute?.("width") ?? "") || 300;
  const height = Number.parseFloat(svg?.getAttribute?.("height") ?? "") || 150;
  return { height, width, x: 0, y: 0 };
}

function formatViewBox(viewBox) {
  return [viewBox.x, viewBox.y, viewBox.width, viewBox.height]
    .map(value => Number(value.toFixed(6)))
    .join(" ");
}

function zoomViewBox(viewBox, factor) {
  const centerX = viewBox.x + viewBox.width / 2;
  const centerY = viewBox.y + viewBox.height / 2;
  const width = viewBox.width * factor;
  const height = viewBox.height * factor;
  return {
    height,
    width,
    x: centerX - width / 2,
    y: centerY - height / 2,
  };
}

function mermaidState(container, states) {
  const existing = states.get(container);
  if (existing) return existing;
  const svg = container.querySelector?.("svg");
  const initial = readSvgViewBox(svg);
  const state = {
    initial,
    svg,
    viewBox: { ...initial },
  };
  states.set(container, state);
  return state;
}

function updateMermaidLevel(container, state) {
  const level = container.querySelector?.(".md-mermaid-controls__level");
  const percent = Math.max(1, Math.round((state.initial.width / state.viewBox.width) * 100));
  if (level) level.textContent = `${percent}%`;
  container.setAttribute?.("data-mermaid-zoom", String(percent));
}

function applyMermaidZoom(container, state, action) {
  if (!state.svg) return false;
  const factor = action === "zoom-in" ? 0.9 : 1.1;
  const next = zoomViewBox(state.viewBox, factor);
  const relativePercent = (state.initial.width / next.width) * 100;
  if (relativePercent < 25 || relativePercent > 400) return false;
  state.viewBox = next;
  state.svg.setAttribute("viewBox", formatViewBox(next));
  container.classList?.add("md-mermaid-zooming");
  updateMermaidLevel(container, state);
  container.classList?.remove("md-mermaid-zooming");
  return true;
}

function resetMermaidZoom(container, state) {
  if (!state.svg) return false;
  state.viewBox = { ...state.initial };
  state.svg.setAttribute("viewBox", formatViewBox(state.viewBox));
  updateMermaidLevel(container, state);
  return true;
}

export function createImageTransformState() {
  return {
    maxScale: 10,
    minScale: 0.1,
    scale: 1,
    tx: 0,
    ty: 0,
  };
}

export function imageTransformPercent(state) {
  return Math.max(10, Math.round(100 * state.scale));
}

export function constrainImageTransform(state, metrics) {
  const scaledWidth = metrics.contentW * state.scale;
  const scaledHeight = metrics.contentH * state.scale;
  const horizontalOverflow = Math.max(0, (scaledWidth - metrics.containerW) / 2);
  const verticalOverflow = Math.max(0, (scaledHeight - metrics.containerH) / 2);
  const horizontalOverscan = Math.min(
    metrics.containerW * IMAGE_PAN_OVERSCAN_RATIO,
    IMAGE_PAN_OVERSCAN_MAX,
  );
  const verticalOverscan = Math.min(
    metrics.containerH * IMAGE_PAN_OVERSCAN_RATIO,
    IMAGE_PAN_OVERSCAN_MAX,
  );
  const horizontalLimit = horizontalOverflow > 0
    ? horizontalOverscan
    : Math.min(horizontalOverscan, IMAGE_PAN_OVERSCAN_EDGE);
  const verticalLimit = verticalOverflow > 0
    ? verticalOverscan
    : Math.min(verticalOverscan, IMAGE_PAN_OVERSCAN_EDGE);
  state.tx = Math.max(
    -(horizontalOverflow + horizontalLimit),
    Math.min(horizontalOverflow + horizontalLimit, state.tx),
  );
  state.ty = Math.max(
    -(verticalOverflow + verticalLimit),
    Math.min(verticalOverflow + verticalLimit, state.ty),
  );
}

export function zoomImageTransform(
  state,
  factor,
  metrics,
  anchorX = 0.5,
  anchorY = 0.5,
) {
  const nextScale = Math.max(
    state.minScale,
    Math.min(state.maxScale, state.scale * factor),
  );
  if (nextScale === state.scale) return false;
  const centerX = metrics.containerW / 2;
  const centerY = metrics.containerH / 2;
  const pointerX = anchorX * metrics.containerW;
  const pointerY = anchorY * metrics.containerH;
  const contentX = (pointerX - centerX - state.tx) / state.scale;
  const contentY = (pointerY - centerY - state.ty) / state.scale;
  state.scale = nextScale;
  state.tx = pointerX - centerX - contentX * nextScale;
  state.ty = pointerY - centerY - contentY * nextScale;
  constrainImageTransform(state, metrics);
  return true;
}

export function panImageTransform(state, dx, dy, metrics) {
  state.tx += dx;
  state.ty += dy;
  constrainImageTransform(state, metrics);
  return true;
}

export function resetImageTransform(state) {
  state.scale = 1;
  state.tx = 0;
  state.ty = 0;
}

function invokeMaybe(promise) {
  if (promise && typeof promise.catch === "function") promise.catch(() => {});
}

export function mountParsedTextInteractions(root, options = {}) {
  if (!root || typeof root.addEventListener !== "function") {
    throw new TypeError("mountParsedTextInteractions root must be an EventTarget");
  }
  const previous = mountedRoots.get(root);
  if (previous) return previous.dispose;

  const documentRef = options.document ?? root.ownerDocument ?? globalThis.document;
  const labels = {
    ...defaultCopyLabels(documentRef),
    linkPrefix: languageIsChinese(documentRef) ? "链接到：" : "Links to: ",
    ...options.labels,
  };
  const timer = timerFunctions(root, options);
  const activeFeedback = new Map();
  const mermaidStates = new WeakMap();
  const imageStates = new WeakMap();
  const imageElements = new WeakMap();

  let activeLink = null;
  let hideTimer = null;
  let showTimer = null;
  let disposed = false;
  let tooltipParts = null;
  let panContainer = null;
  let panStartX = 0;
  let panStartY = 0;

  const ensureTooltip = () => {
    if (tooltipParts) return tooltipParts;
    tooltipParts = linkTooltipContent(root, documentRef, labels);
    (documentRef?.body ?? root).append(tooltipParts.tooltip);
    return tooltipParts;
  };

  const clearTooltipTimers = () => {
    if (showTimer != null) timer.clearTimeout(showTimer);
    if (hideTimer != null) timer.clearTimeout(hideTimer);
    showTimer = null;
    hideTimer = null;
  };

  const hideTooltipNow = () => {
    if (!tooltipParts) return;
    tooltipParts.tooltip.setAttribute("hidden", "");
    tooltipParts.tooltip.setAttribute("data-visible", "false");
    if (activeLink) activeLink.removeAttribute?.("aria-describedby");
    activeLink = null;
  };

  const showTooltip = link => {
    if (disposed || !root.contains?.(link)) return;
    const parts = ensureTooltip();
    activeLink = link;
    const title = link.getAttribute?.("data-title") ?? "";
    const address = linkAddress(link);
    parts.tooltip.textContent = `${parts.labels.linkPrefix}${address}${title ? `\n${title}` : ""}`;
    parts.tooltip.removeAttribute("hidden");
    parts.tooltip.setAttribute("data-visible", "true");
    link.setAttribute?.("aria-describedby", parts.tooltip.id);
    const rect = link.getBoundingClientRect?.();
    if (rect && parts.tooltip.style) {
      parts.tooltip.style.left = `${Math.max(8, rect.left)}px`;
      parts.tooltip.style.top = `${Math.max(8, rect.bottom + 6)}px`;
    }
  };

  const scheduleShowTooltip = link => {
    if (!link) return;
    if (hideTimer != null) {
      timer.clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (activeLink === link && tooltipParts?.tooltip.getAttribute("data-visible") === "true") return;
    if (showTimer != null) timer.clearTimeout(showTimer);
    showTimer = timer.setTimeout(() => {
      showTimer = null;
      showTooltip(link);
    }, options.tooltipShowDelay ?? TOOLTIP_SHOW_DELAY);
  };

  const scheduleHideTooltip = (link, relatedTarget) => {
    if (!link || link.contains?.(relatedTarget)) return;
    if (showTimer != null) {
      timer.clearTimeout(showTimer);
      showTimer = null;
    }
    if (activeLink !== link) return;
    if (hideTimer != null) timer.clearTimeout(hideTimer);
    hideTimer = timer.setTimeout(() => {
      hideTimer = null;
      hideTooltipNow();
    }, options.tooltipHideDelay ?? TOOLTIP_HIDE_DELAY);
  };

  const handleMention = (mention, event) => {
    const callback = options.onMention ?? options.mentionClick;
    if (typeof callback !== "function") return false;
    callback({
      event,
      mention,
      type: mention.getAttribute?.("data-type") ?? "",
      userId: mention.getAttribute?.("data-userid") ?? "",
    });
    cancelEvent(event);
    return true;
  };

  const imageMetrics = container => {
    const image = imageElements.get(container);
    return {
      containerH: container.clientHeight,
      containerW: container.clientWidth,
      contentH: image?.offsetHeight ?? 0,
      contentW: image?.offsetWidth ?? 0,
    };
  };

  const applyImageTransform = (
    container,
    state,
    image = imageElements.get(container),
  ) => {
    if (!image) return false;
    image.style.transform =
      `translate(${state.tx}px, ${state.ty}px) scale(${state.scale})`;
    const level = container.querySelector?.(".md-mermaid-controls__level");
    if (level) level.textContent = `${imageTransformPercent(state)}%`;
    container.setAttribute?.(
      "data-image-zoom",
      String(imageTransformPercent(state)),
    );
    return true;
  };

  const imageState = container => {
    const existing = imageStates.get(container);
    if (existing) return existing;
    const image = container.querySelector?.("img");
    if (!image) return null;
    const state = createImageTransformState();
    imageStates.set(container, state);
    imageElements.set(container, image);
    applyImageTransform(container, state, image);
    return state;
  };

  const openImageLightbox = (container, image, event) => {
    const context = {
      action: "fullscreen",
      alt: image.getAttribute?.("alt") ?? "",
      container,
      event,
      src: image.currentSrc || image.src || image.getAttribute?.("src") || "",
      title: image.getAttribute?.("title") ?? "",
    };
    options.onImageFullscreen?.(context);
    options.onImageAction?.(context);
    if (options.onImageFullscreen) return;

    documentRef?.querySelector?.(".md-image-lightbox")?.remove?.();
    const lightbox = documentRef.createElement("div");
    lightbox.className = "md-image-lightbox";
    lightbox.setAttribute("role", "dialog");
    lightbox.setAttribute("aria-modal", "true");
    lightbox.setAttribute(
      "aria-label",
      context.title || context.alt || "Image preview",
    );
    const preview = documentRef.createElement("img");
    preview.src = context.src;
    preview.alt = context.alt;
    if (context.title) preview.title = context.title;
    const close = documentRef.createElement("button");
    close.className = "md-image-lightbox__close";
    close.type = "button";
    close.setAttribute("aria-label", "Close preview");
    close.textContent = "×";
    lightbox.append(preview, close);
    (documentRef.body ?? root).append(lightbox);

    const closeLightbox = () => {
      documentRef.removeEventListener?.("keydown", onKeyDown, true);
      lightbox.remove?.();
    };
    const onKeyDown = eventRef => {
      if (eventRef.key === "Escape") closeLightbox();
    };
    const onClick = eventRef => {
      if (eventRef.target === lightbox || eventRef.target === close) {
        closeLightbox();
      }
    };
    lightbox.addEventListener("click", onClick);
    documentRef.addEventListener?.("keydown", onKeyDown, true);
    close.focus?.({ preventScroll: true });
  };

  const handleImageAction = (button, event) => {
    const container = button.closest?.(".md-offline-image-preview");
    const state = container ? imageState(container) : null;
    if (!container || !state) return false;
    const image = imageElements.get(container);
    const action = button.getAttribute?.("data-mermaid-action") ?? "";
    const metrics = imageMetrics(container);
    let changed = false;
    if (action === "zoom-in") {
      changed = zoomImageTransform(state, 1.1, metrics);
    } else if (action === "zoom-out") {
      changed = zoomImageTransform(state, 1 / 1.1, metrics);
    } else if (action === "reset") {
      resetImageTransform(state);
      changed = true;
    } else if (action === "fullscreen") {
      openImageLightbox(container, image, event);
      changed = true;
    }
    if (!changed) return false;
    if (action !== "fullscreen") {
      applyImageTransform(container, state, image);
      options.onImageAction?.({
        action,
        container,
        event,
        image,
        percent: imageTransformPercent(state),
        state: { ...state },
      });
    }
    cancelEvent(event);
    return true;
  };

  const handleMermaidAction = (button, event) => {
    const action = button.getAttribute?.("data-mermaid-action") ?? "";
    const container = button.closest?.(".md-offline-mermaid-preview");
    if (!container) return false;
    const state = mermaidState(container, mermaidStates);
    let changed = false;
    if (action === "zoom-in" || action === "zoom-out") {
      changed = applyMermaidZoom(container, state, action);
    } else if (action === "reset") {
      changed = resetMermaidZoom(container, state);
    } else if (action === "fullscreen") {
      const context = {
        action,
        container,
        event,
        source: container.getAttribute?.("data-mermaid-source") ?? "",
        svg: state.svg,
      };
      options.onMermaidFullscreen?.(context);
      options.onMermaidAction?.(context);
      if (!options.onMermaidFullscreen && typeof container.requestFullscreen === "function") {
        invokeMaybe(container.requestFullscreen());
      }
      changed = true;
    }
    if (!changed) return false;
    if (action !== "fullscreen") {
      options.onMermaidAction?.({
        action,
        container,
        event,
        percent: Number(container.getAttribute?.("data-mermaid-zoom") ?? "100"),
        svg: state.svg,
      });
    }
    cancelEvent(event);
    return true;
  };

  const handleCopy = async (button, event) => {
    cancelEvent(event);
    const payload = codeBlockPayload(button);
    try {
      await writeClipboardPayload(payload, options, documentRef);
      setCopyFeedback(button, "copied", labels, timer, activeFeedback);
      options.onCopyResult?.({ button, error: null, html: payload.html, ok: true, text: payload.text });
    } catch (error) {
      setCopyFeedback(button, "failed", labels, timer, activeFeedback);
      options.onCopyResult?.({ button, error, html: payload.html, ok: false, text: payload.text });
    }
  };

  const onClick = event => {
    const spoiler = closestTarget(event, ".md-spoiler");
    if (spoiler && root.contains?.(spoiler)) {
      spoiler.toggleAttribute("visible");
      cancelEvent(event);
      return;
    }
    const copyButton = closestTarget(event, ".md-codeblock-copy-button");
    if (copyButton && root.contains?.(copyButton)) {
      void handleCopy(copyButton, event);
      return;
    }
    const mermaidButton = closestTarget(event, ".md-mermaid-controls__btn[data-mermaid-action]");
    if (mermaidButton && root.contains?.(mermaidButton)) {
      if (mermaidButton.closest?.(".md-offline-image-preview")) {
        handleImageAction(mermaidButton, event);
        return;
      }
      handleMermaidAction(mermaidButton, event);
      return;
    }
    const mention = closestTarget(event, ".md-mention");
    if (mention && root.contains?.(mention)) {
      handleMention(mention, event);
    }
  };

  const onMouseOver = event => {
    const link = closestTarget(event, ".ts-parsed-link");
    if (!link || !root.contains?.(link)) return;
    scheduleShowTooltip(link);
  };

  const onMouseOut = event => {
    const link = closestTarget(event, ".ts-parsed-link");
    if (!link || !root.contains?.(link)) return;
    scheduleHideTooltip(link, event.relatedTarget);
  };

  const onFocusIn = event => {
    const link = closestTarget(event, ".ts-parsed-link");
    if (link && root.contains?.(link)) scheduleShowTooltip(link);
  };

  const onFocusOut = event => {
    const link = closestTarget(event, ".ts-parsed-link");
    if (link && root.contains?.(link)) scheduleHideTooltip(link, event.relatedTarget);
  };

  const interactiveContainer = event => {
    const target = event?.target;
    return target?.closest?.(
      ".md-offline-mermaid-preview, .md-offline-image-preview",
    ) ?? null;
  };

  const onDragStart = event => {
    const container = interactiveContainer(event);
    if (container) cancelEvent(event);
  };

  const onMouseDown = event => {
    if (event.button !== 0 || event.target?.closest?.(".md-mermaid-controls")) return;
    const container = interactiveContainer(event);
    if (!container) return;
    if (container.classList?.contains?.("md-offline-image-preview")) {
      imageState(container);
    }
    if (!imageStates.has(container) && !mermaidStates.has(container)) return;
    panContainer = container;
    panStartX = event.clientX;
    panStartY = event.clientY;
    container.classList?.add("is-panning");
    cancelEvent(event);
  };

  const onMouseMove = event => {
    if (!panContainer) return;
    const dx = event.clientX - panStartX;
    const dy = event.clientY - panStartY;
    panStartX = event.clientX;
    panStartY = event.clientY;
    const image = imageStates.get(panContainer);
    if (image && panImageTransform(image, dx, dy, imageMetrics(panContainer))) {
      applyImageTransform(panContainer, image);
    }
  };

  const onMouseUp = () => {
    if (!panContainer) return;
    panContainer.classList?.remove?.("is-panning");
    panContainer = null;
  };

  const onWheel = event => {
    if (!(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    const container = interactiveContainer(event);
    const image = container ? imageState(container) : null;
    if (!container || !image) return;
    cancelEvent(event);
    event.stopImmediatePropagation?.();
    const rect = container.getBoundingClientRect?.();
    if (!rect?.width || !rect?.height) return;
    const anchorX = (event.clientX - rect.left) / rect.width;
    const anchorY = (event.clientY - rect.top) / rect.height;
    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
    if (zoomImageTransform(image, factor, imageMetrics(container), anchorX, anchorY)) {
      applyImageTransform(container, image);
      options.onImageAction?.({
        action: event.deltaY < 0 ? "zoom-in" : "zoom-out",
        container,
        event,
        image: imageElements.get(container),
        percent: imageTransformPercent(image),
        state: { ...image },
      });
    }
  };

  root.addEventListener("click", onClick);
  root.addEventListener("mouseover", onMouseOver);
  root.addEventListener("mouseout", onMouseOut);
  root.addEventListener("focusin", onFocusIn);
  root.addEventListener("focusout", onFocusOut);
  root.addEventListener("mousedown", onMouseDown, true);
  root.addEventListener("dragstart", onDragStart, true);
  root.addEventListener("wheel", onWheel, { capture: true, passive: false });

  const windowRef = documentRef?.defaultView ?? options.window ?? globalThis.window;
  windowRef?.addEventListener?.("mousemove", onMouseMove);
  windowRef?.addEventListener?.("mouseup", onMouseUp);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearTooltipTimers();
    for (const feedback of activeFeedback.values()) {
      timer.clearTimeout(feedback.timer);
      feedback.element.remove?.();
    }
    activeFeedback.clear();
    hideTooltipNow();
    tooltipParts?.tooltip.remove?.();
    onMouseUp();
    root.removeEventListener("click", onClick);
    root.removeEventListener("mouseover", onMouseOver);
    root.removeEventListener("mouseout", onMouseOut);
    root.removeEventListener("focusin", onFocusIn);
    root.removeEventListener("focusout", onFocusOut);
    root.removeEventListener("mousedown", onMouseDown, true);
    root.removeEventListener("dragstart", onDragStart, true);
    root.removeEventListener("wheel", onWheel, true);
    windowRef?.removeEventListener?.("mousemove", onMouseMove);
    windowRef?.removeEventListener?.("mouseup", onMouseUp);
    documentRef?.querySelector?.(".md-image-lightbox")?.remove?.();
    mountedRoots.delete(root);
  };

  mountedRoots.set(root, { dispose });
  return dispose;
}
