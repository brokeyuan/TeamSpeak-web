export const DEFAULT_DETAIL_KEEP_ALIVE_MAX = 8;

function assertKey(key) {
  if (typeof key !== "string" || key.length === 0) {
    throw new TypeError("A non-empty content key is required.");
  }
}

function normalizeMode(mode) {
  if (!mode || typeof mode.key !== "string" || mode.key.length === 0) {
    throw new TypeError("A content mode requires a non-empty key.");
  }
  return {
    ...mode,
    listed: mode.listed !== false,
    keepAlive: mode.keepAlive === true,
  };
}

export function renderedViewKey(identifier, mode) {
  if (typeof identifier !== "string" || identifier.length === 0) {
    throw new TypeError("A non-empty content identifier is required.");
  }
  if (!mode || typeof mode.key !== "string" || mode.key.length === 0) {
    throw new TypeError("A content mode with a key is required.");
  }
  return mode.renderKey || `${identifier}:${mode.key}`;
}

export function shouldEvictPreviousRender(previous, next) {
  return Boolean(
    previous?.mode?.keepAlive === true &&
    previous?.identifier &&
    previous?.renderKey &&
    previous.identifier === next?.identifier &&
    previous.renderKey !== next?.renderKey,
  );
}

export class EvictableKeepAlive {
  constructor({
    max = DEFAULT_DETAIL_KEEP_ALIVE_MAX,
    create = value => value,
    destroy = () => {},
  } = {}) {
    if (!Number.isSafeInteger(max) || max < 1) {
      throw new TypeError("Keep-alive max must be a positive integer.");
    }
    if (typeof create !== "function" || typeof destroy !== "function") {
      throw new TypeError("Keep-alive create and destroy must be functions.");
    }
    this.max = max;
    this.create = create;
    this.destroy = destroy;
    this.cache = new Map();
    this.keys = [];
  }

  has(key) {
    return this.cache.has(key);
  }

  get(key) {
    const value = this.cache.get(key);
    if (value === undefined) return undefined;
    // Vue 2 KeepAlive removes a cache hit from `keys` and pushes it to the end.
    this.touch(key);
    return value;
  }

  touch(key) {
    const index = this.keys.indexOf(key);
    if (index === -1) return false;
    this.keys.splice(index, 1);
    this.keys.push(key);
    return true;
  }

  acquire(key, factory = this.create) {
    assertKey(key);
    if (typeof factory !== "function") {
      throw new TypeError("Keep-alive acquire requires a factory function.");
    }
    if (this.cache.has(key)) {
      // This mirrors KeepAlive.render: `remove(keys, key); keys.push(key)`.
      this.touch(key);
      return {
        entry: this.cache.get(key),
        evicted: [],
        reused: true,
      };
    }

    const entry = factory(key);
    this.cache.set(key, entry);
    this.keys.push(key);
    const evicted = [];
    while (this.keys.length > this.max) {
      const oldestKey = this.keys.shift();
      const oldestEntry = this.cache.get(oldestKey);
      this.cache.delete(oldestKey);
      this.destroy(oldestEntry, oldestKey);
      evicted.push({ key: oldestKey, entry: oldestEntry });
    }
    return { entry, evicted, reused: false };
  }

  replace(key, factory) {
    assertKey(key);
    if (typeof factory !== "function") {
      throw new TypeError("Keep-alive replace requires a factory function.");
    }
    const oldEntry = this.cache.get(key);
    if (oldEntry !== undefined) {
      this.destroy(oldEntry, key);
      this.cache.delete(key);
      this.keys = this.keys.filter(candidate => candidate !== key);
    }
    return this.acquire(key, factory);
  }

  evict(key) {
    const entry = this.cache.get(key);
    if (entry === undefined) return false;
    this.cache.delete(key);
    this.keys = this.keys.filter(candidate => candidate !== key);
    this.destroy(entry, key);
    return true;
  }

  clear() {
    for (const key of [...this.keys]) this.evict(key);
  }

  entries() {
    return this.keys.map(key => [key, this.cache.get(key)]);
  }
}

export class ContentModeRegistry {
  constructor() {
    this.records = new Map();
  }

  registerContent(content, modes) {
    if (!content || typeof content.identifier !== "string" || content.identifier.length === 0) {
      throw new TypeError("Content mode registration requires a content identifier.");
    }
    const registeredModes = Array.isArray(modes) ? modes.map(normalizeMode) : [];
    if (registeredModes.length === 0) {
      throw new TypeError("At least one content mode must be registered.");
    }
    const previous = this.records.get(content.identifier);
    const modesByKey = new Map(registeredModes.map(mode => [mode.key, mode]));
    const defaultKey = content.defaultModeKey ?? registeredModes[0].key;
    if (!modesByKey.has(defaultKey)) {
      throw new TypeError("The default content mode must be registered.");
    }
    const record = {
      content,
      defaultKey,
      lastListedContentModeKey: modesByKey.has(previous?.lastListedContentModeKey)
        ? previous.lastListedContentModeKey
        : null,
      lastContentModeKey: modesByKey.has(previous?.lastContentModeKey)
        ? previous.lastContentModeKey
        : null,
      modes: registeredModes,
      modesByKey,
    };
    this.records.set(content.identifier, record);
    return record;
  }

  recordFor(contentOrIdentifier) {
    const identifier = typeof contentOrIdentifier === "string"
      ? contentOrIdentifier
      : contentOrIdentifier?.identifier;
    return this.records.get(identifier);
  }

  modesFor(content) {
    return [...(this.recordFor(content)?.modes ?? [])];
  }

  listedModesFor(content) {
    return this.modesFor(content).filter(mode => mode.listed);
  }

  defaultModeFor(content) {
    const record = this.recordFor(content);
    return record ? record.modesByKey.get(record.defaultKey) ?? null : null;
  }

  resolveMode(content, requestedKey = null) {
    const record = this.recordFor(content);
    if (!record) return null;
    const mode = record.modesByKey.get(requestedKey) ??
      record.modesByKey.get(record.lastContentModeKey) ??
      record.modesByKey.get(record.defaultKey);
    if (!mode) return null;
    record.lastContentModeKey = mode.key;
    if (mode.listed) record.lastListedContentModeKey = mode.key;
    return mode;
  }

  selectMode(content, key) {
    const record = this.recordFor(content);
    if (!record) return null;
    const mode = record.modesByKey.get(key);
    if (!mode) return null;
    record.lastContentModeKey = mode.key;
    if (mode.listed) record.lastListedContentModeKey = mode.key;
    return mode;
  }

  restoreListedMode(content) {
    const record = this.recordFor(content);
    if (!record) return null;
    return this.resolveMode(
      content,
      record.lastListedContentModeKey ?? record.defaultKey,
    );
  }
}

function activeDetailScrollContainer(host) {
  const selector =
    "[data-detail-scroll], .ts-details__scroll, .ts-details__editor-scroll, " +
    ".tsv-scroll-area-v, .tsv-scroll-area, .server-information-content, " +
    ".server-information-events-scroll";
  const candidates = [
    host,
    ...(host?.querySelectorAll?.(selector) ?? []),
  ].filter(node => isVisibleDetailScrollCandidate(node, host));
  const isScrolled = scroll =>
    Number(scroll.scrollTop) > 0 || Number(scroll.scrollLeft) > 0;
  return candidates.find(isScrolled) ??
    candidates.find(scroll => isActuallyScrollable(scroll, host)) ??
    candidates.find(scroll => scroll.matches?.("[data-detail-scroll]")) ??
    candidates[0] ??
    null;
}

function detailComputedStyle(node, host) {
  const documentNode = node?.ownerDocument ?? host?.ownerDocument;
  const getComputedStyle = documentNode?.defaultView?.getComputedStyle;
  if (typeof getComputedStyle !== "function") return null;
  try {
    return getComputedStyle.call(documentNode.defaultView, node);
  } catch {
    return null;
  }
}

function isVisibleDetailScrollCandidate(node, host) {
  if (!node) return false;
  if (node.hidden === true || node.hasAttribute?.("hidden")) return false;
  if (node.getAttribute?.("aria-hidden") === "true") return false;
  if (!(Number(node.clientWidth) > 0 && Number(node.clientHeight) > 0)) return false;
  const style = detailComputedStyle(node, host);
  return style?.visibility !== "hidden" && style?.display !== "none";
}

function isActuallyScrollable(node, host) {
  const scrollHeight = Number(node.scrollHeight);
  const clientHeight = Number(node.clientHeight);
  const scrollWidth = Number(node.scrollWidth);
  const clientWidth = Number(node.clientWidth);
  const style = detailComputedStyle(node, host);
  const scrollableOverflow = value => value === "auto" || value === "scroll";
  const hasOverflowMetadata = Boolean(style?.overflowX || style?.overflowY);
  return (
    scrollHeight > clientHeight &&
    (!hasOverflowMetadata || scrollableOverflow(style.overflowY))
  ) || (
    scrollWidth > clientWidth &&
    (!hasOverflowMetadata || scrollableOverflow(style.overflowX))
  );
}

export function captureDetailViewState(host) {
  const scroll = activeDetailScrollContainer(host);
  const documentNode = host?.ownerDocument;
  const activeElement = documentNode?.activeElement;
  const ownsFocus = Boolean(activeElement && host?.contains?.(activeElement));
  return {
    activeElement: ownsFocus ? activeElement : null,
    scrollLeft: Number.isFinite(scroll?.scrollLeft) ? scroll.scrollLeft : 0,
    scrollTop: Number.isFinite(scroll?.scrollTop) ? scroll.scrollTop : 0,
    selectionEnd: ownsFocus && Number.isInteger(activeElement?.selectionEnd)
      ? activeElement.selectionEnd
      : null,
    selectionStart: ownsFocus && Number.isInteger(activeElement?.selectionStart)
      ? activeElement.selectionStart
      : null,
  };
}

export function restoreDetailViewState(host, state) {
  if (!host || !state) return false;
  const scroll = activeDetailScrollContainer(host);
  if (scroll) {
    scroll.scrollLeft = state.scrollLeft ?? 0;
    scroll.scrollTop = state.scrollTop ?? 0;
  }
  const activeElement = state.activeElement;
  if (!activeElement || !host.contains?.(activeElement)) return false;
  activeElement.focus?.({ preventScroll: true });
  if (
    state.selectionStart !== null &&
    state.selectionEnd !== null &&
    typeof activeElement.setSelectionRange === "function"
  ) {
    activeElement.setSelectionRange(state.selectionStart, state.selectionEnd);
  }
  return true;
}
