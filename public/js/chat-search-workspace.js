import {
  CHAT_SEARCH_PAGE_SIZE,
  chatSearchState,
  createChatSearchDebouncer,
  isNearChatSearchBottom,
  parseChatSearchQuery,
  searchChatSessions,
  wrappedChatSearchIndex,
} from "./chat-search-model.js";

const SHARE_ICON = '<svg class="ui-icon" aria-hidden="true"><use href="/ts-icons.svg#share"></use></svg>';

function element(root, selector) {
  const found = root.querySelector(selector);
  if (!found) throw new Error(`Missing chat search element: ${selector}`);
  return found;
}

function pluralizedCopy(copy, count) {
  const variants = String(copy).split("|").map(part => part.trim());
  if (variants.length === 1) return variants[0].replaceAll("{count}", String(count));
  if (count === 0) return variants[0].replaceAll("{count}", "0");
  if (count === 1) return (variants[1] || variants.at(-1)).replaceAll("{count}", "1");
  return (variants[2] || variants.at(-1)).replaceAll("{count}", String(count));
}

function setButtonImage(button, iconId, label) {
  button.replaceChildren();
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.classList.add("ui-icon");
  icon.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `/ts-icons.svg#${iconId}`);
  icon.append(use);
  if (label) button.append(icon, document.createTextNode(label));
  else button.append(icon);
}

function normalizedHighlightSource(source) {
  let normalized = "";
  const offsets = [];
  for (let index = 0; index < source.length;) {
    const codePoint = source.codePointAt(index);
    const character = String.fromCodePoint(codePoint);
    const normalizedCharacter = character.normalize("NFKC").toLocaleLowerCase();
    for (const unit of Array.from(normalizedCharacter)) {
      normalized += unit;
      offsets.push({ start: index, end: index + character.length });
    }
    index += character.length;
  }
  return { normalized, offsets };
}

function appendHighlightedText(target, text, terms) {
  const source = String(text ?? "");
  const visibleTerms = [...new Set(terms.filter(Boolean))]
    .sort((left, right) => right.length - left.length);
  if (!visibleTerms.length) {
    target.textContent = source;
    return;
  }

  const { normalized, offsets } = normalizedHighlightSource(source);
  let offset = 0;
  while (offset < source.length) {
    let matchIndex = -1;
    let matchTerm = "";
    for (const term of visibleTerms) {
      const normalizedOffset = offsets.findIndex(item => item.start >= offset);
      const index = normalized.indexOf(term, normalizedOffset < 0 ? normalized.length : normalizedOffset);
      if (index === -1) continue;
      if (matchIndex === -1 || index < matchIndex || (index === matchIndex && term.length > matchTerm.length)) {
        matchIndex = index;
        matchTerm = term;
      }
    }
    if (matchIndex === -1) {
      target.append(document.createTextNode(source.slice(offset)));
      break;
    }
    const sourceStart = offsets[matchIndex]?.start ?? source.length;
    const sourceEnd = offsets[matchIndex + matchTerm.length - 1]?.end ?? source.length;
    if (sourceStart > offset) target.append(document.createTextNode(source.slice(offset, sourceStart)));
    const mark = document.createElement("mark");
    mark.textContent = source.slice(sourceStart, sourceEnd);
    target.append(mark);
    offset = sourceEnd;
  }
}

export function mountChatSearchWorkspace(options) {
  const root = options.root;
  const trigger = options.trigger;
  const workspace = element(root, "#chat-search-workspace");
  const workspaceInput = element(root, "#chat-search-workspace-input");
  const workspaceBack = element(root, "#chat-search-workspace-back");
  const workspaceResults = element(root, "#chat-search-workspace-results");
  const workspaceState = element(root, "#chat-search-workspace-state");
  const workspaceCount = element(root, "#chat-search-workspace-count");
  const overlay = element(root, "#chat-search-overlay");
  const overlayInput = element(root, "#chat-search-overlay-input");
  const overlayClose = element(root, "#chat-search-overlay-close");
  const overlayExpand = element(root, "#chat-search-overlay-expand");
  const overlayPrevious = element(root, "#chat-search-overlay-previous");
  const overlayNext = element(root, "#chat-search-overlay-next");
  const overlayShow = element(root, "#chat-search-overlay-show");
  const overlayContent = element(root, "#chat-search-overlay-content");
  const overlayEmpty = element(root, "#chat-search-overlay-empty");
  const overlayPosition = element(root, "#chat-search-overlay-position");
  const overlaySender = element(root, "#chat-search-overlay-sender");
  const overlayTime = element(root, "#chat-search-overlay-time");
  const overlayMessage = element(root, "#chat-search-overlay-message");
  const chatPanel = overlay.closest(".chat-panel");
  const workspaceList = workspaceResults.closest(".tsv-virtual-list");

  let workspaceQuery = "";
  let workspaceLoading = false;
  let workspaceAllResultsData = [];
  let workspaceVisibleCount = 0;
  let workspaceFillFrame = 0;
  let workspaceRevision = 0;
  let overlayQuery = "";
  let overlayLoading = false;
  let overlayResults = [];
  let overlayScopeKey = "";
  let overlayIndex = 0;
  let overlayRevision = 0;

  setButtonImage(overlayClose, "item_close");
  setButtonImage(overlayExpand, "expand");
  setButtonImage(workspaceBack, "navigation_back");
  setButtonImage(overlayPrevious, "navigation_back");
  setButtonImage(overlayNext, "navigation_forward");
  overlayShow.insertAdjacentHTML("afterbegin", SHARE_ICON);

  function applyActionCopy() {
    const copy = [
      [workspaceBack, "universal.back"],
      [overlayExpand, "universal.search"],
      [overlayClose, "universal.close"],
      [overlayPrevious, "universal.previous"],
      [overlayNext, "universal.next"],
    ];
    for (const [button, key] of copy) {
      const label = options.t(key);
      button.title = label;
      button.setAttribute("aria-label", label);
    }
  }

  function updatePlaceholders() {
    const name = String(options.currentNickname?.() ?? "").trim() || "Name";
    const placeholder = options.t("chat.search.placeholder", { name });
    overlayInput.placeholder = placeholder;
    workspaceInput.placeholder = placeholder;
  }

  function applyCompactClass() {
    const compact = options.getCompact() === true;
    workspace.classList.toggle("is-compact", compact);
    workspace.classList.toggle("is-detailed", !compact);
    overlay.classList.toggle("is-compact", compact);
    overlay.classList.toggle("is-detailed", !compact);
  }

  function sessionsForScope(scopeKey = "") {
    const sessions = options.getSessions();
    if (!scopeKey) return sessions;
    return sessions.filter(session => session.key === scopeKey);
  }

  function createResultRow(result) {
    const row = document.createElement("article");
    row.className = "chat-search-result";
    row.dataset.chatSearchResult = result.id;
    row.tabIndex = 0;
    row.setAttribute("role", "button");
    row.setAttribute("aria-label", options.t("universal.show.in_chat"));

    const avatar = document.createElement("img");
    avatar.className = "chat-search-avatar";
    avatar.src = "/client-placeholder.svg";
    avatar.alt = "";

    const content = document.createElement("div");
    content.className = "chat-search-result-content";
    const heading = document.createElement("div");
    heading.className = "chat-search-result-heading";
    const sender = document.createElement("span");
    sender.className = "chat-search-result-sender";
    sender.textContent = result.sender || result.sessionTitle;
    const time = document.createElement("time");
    time.className = "chat-search-result-time";
    time.dateTime = result.at === null ? "" : new Date(result.at).toISOString();
    time.textContent = options.formatTimestamp(result.at);
    const room = document.createElement("span");
    room.className = "chat-search-result-room";
    room.textContent = result.sessionTitle;
    heading.append(sender, time, room);

    const message = document.createElement("span");
    message.className = "chat-search-result-message";
    const parsed = parseChatSearchQuery(workspaceQuery);
    appendHighlightedText(message, result.text, parsed.terms);
    content.append(heading, message);

    const action = document.createElement("button");
    action.type = "button";
    action.className = "chat-search-result-action";
    action.title = options.t("universal.show.in_chat");
    action.setAttribute("aria-label", options.t("universal.show.in_chat"));
    setButtonImage(action, "share");
    action.addEventListener("click", event => {
      event.stopPropagation();
      closeWorkspace();
      options.onShowResult(result);
    });

    const activate = () => {
      closeWorkspace();
      options.onShowResult(result);
    };
    row.addEventListener("click", activate);
    row.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activate();
    });
    row.append(avatar, content, action);
    return row;
  }

  function renderWorkspace() {
    applyCompactClass();
    const state = chatSearchState({
      query: workspaceQuery,
      loading: workspaceLoading,
      resultCount: workspaceAllResultsData.length,
    });
    workspace.dataset.state = state;
    workspaceCount.textContent = state === "results"
      ? pluralizedCopy(options.t("chat.search.provider.results"), workspaceAllResultsData.length)
      : "";
    workspaceState.textContent = state === "in_progress"
      ? options.t("chat.search.in_progress")
      : state === "term_required"
        ? options.t("chat.search.error.term_required")
        : state === "no_results"
          ? options.t("chat.search.provider.results").split("|")[0].trim()
          : "";
    const fragment = document.createDocumentFragment();
    const visibleResults = workspaceAllResultsData.slice(0, workspaceVisibleCount);
    for (const result of visibleResults) fragment.append(createResultRow(result));
    workspaceResults.replaceChildren(fragment);
    workspaceList?.classList.toggle("has-results", workspaceAllResultsData.length > 0);
    workspaceList?.toggleAttribute("data-has-more", workspaceVisibleCount < workspaceAllResultsData.length);
  }

  function loadNextWorkspacePage() {
    if (workspaceVisibleCount >= workspaceAllResultsData.length) return false;
    workspaceVisibleCount = Math.min(
      workspaceAllResultsData.length,
      workspaceVisibleCount + CHAT_SEARCH_PAGE_SIZE,
    );
    renderWorkspace();
    return true;
  }

  function fillWorkspaceViewport(remainingPasses = 100) {
    window.cancelAnimationFrame(workspaceFillFrame);
    workspaceFillFrame = window.requestAnimationFrame(() => {
      workspaceFillFrame = 0;
      if (workspace.hidden || !workspaceList || remainingPasses <= 0) return;
      if (workspaceList.scrollHeight > workspaceList.clientHeight) return;
      if (!loadNextWorkspacePage()) return;
      fillWorkspaceViewport(remainingPasses - 1);
    });
  }

  function executeWorkspaceSearch(revision = workspaceRevision) {
    if (revision !== workspaceRevision) return;
    workspaceAllResultsData = searchChatSessions(sessionsForScope(), workspaceQuery, {
      sessionTitle: options.sessionTitle,
    });
    if (revision !== workspaceRevision) return;
    workspaceVisibleCount = Math.min(CHAT_SEARCH_PAGE_SIZE, workspaceAllResultsData.length);
    workspaceLoading = false;
    renderWorkspace();
    workspaceList?.scrollTo?.({ top: 0 });
    fillWorkspaceViewport();
  }

  const workspaceDebouncer = createChatSearchDebouncer(request => {
    executeWorkspaceSearch(request.revision);
  });

  function scheduleWorkspaceSearch() {
    const revision = ++workspaceRevision;
    workspaceQuery = workspaceInput.value;
    workspaceLoading = Boolean(workspaceQuery.trim());
    renderWorkspace();
    workspaceDebouncer.schedule({ revision });
  }

  function renderOverlay() {
    applyCompactClass();
    const hasQuery = Boolean(overlayQuery.trim());
    const current = overlayResults[overlayIndex] ?? null;
    const resultCount = overlayResults.length;
    const hasResults = hasQuery && resultCount > 0 && current;
    overlayContent.hidden = !hasResults;
    overlayEmpty.hidden = !hasQuery || hasResults || overlayLoading;
    overlayEmpty.textContent = hasQuery && !overlayLoading
      ? options.t("chat.search.empty")
      : "";
    overlay.dataset.state = overlayLoading
      ? "in_progress"
      : !hasQuery
        ? "term_required"
        : hasResults
          ? "results"
          : "no_results";
    overlayPosition.textContent = hasResults ? `${overlayIndex + 1} / ${resultCount}` : "";
    overlayPrevious.disabled = !hasResults || resultCount < 2;
    overlayNext.disabled = !hasResults || resultCount < 2;
    overlayShow.disabled = !hasResults;
    if (!hasResults) {
      overlaySender.textContent = "";
      overlayTime.textContent = "";
      overlayTime.removeAttribute("datetime");
      overlayMessage.replaceChildren();
      return;
    }
    const parsed = parseChatSearchQuery(overlayQuery);
    overlaySender.textContent = current.sender || options.sessionTitle({ key: current.sessionKey, title: current.sessionTitle });
    overlayTime.textContent = options.formatTimestamp(current.at);
    overlayTime.dateTime = current.at === null ? "" : new Date(current.at).toISOString();
    appendHighlightedText(overlayMessage, current.text, parsed.terms);
  }

  function executeOverlaySearch(revision = overlayRevision) {
    if (revision !== overlayRevision) return;
    overlayQuery = overlayInput.value;
    overlayResults = searchChatSessions(sessionsForScope(overlayScopeKey), overlayQuery, {
      sessionTitle: options.sessionTitle,
    });
    if (revision !== overlayRevision) return;
    overlayIndex = 0;
    overlayLoading = false;
    renderOverlay();
  }

  const overlayDebouncer = createChatSearchDebouncer(request => {
    executeOverlaySearch(request.revision);
  });

  function scheduleOverlaySearch() {
    const revision = ++overlayRevision;
    overlayQuery = overlayInput.value;
    overlayLoading = Boolean(overlayQuery.trim());
    renderOverlay();
    overlayDebouncer.schedule({ revision });
  }

  function openWorkspace(initialQuery = "", { focus = true } = {}) {
    closeOverlay();
    updatePlaceholders();
    workspaceQuery = String(initialQuery ?? "");
    workspaceInput.value = workspaceQuery;
    workspace.hidden = false;
    root.querySelector("#main-screen")?.setAttribute("data-chat-search-open", "");
    workspaceDebouncer.cancel();
    workspaceRevision += 1;
    workspaceLoading = Boolean(workspaceQuery.trim());
    renderWorkspace();
    if (workspaceQuery.trim()) executeWorkspaceSearch(workspaceRevision);
    if (focus) requestAnimationFrame(() => workspaceInput.focus({ preventScroll: true }));
  }

  function closeWorkspace() {
    workspaceDebouncer.cancel();
    workspaceRevision += 1;
    window.cancelAnimationFrame(workspaceFillFrame);
    workspaceFillFrame = 0;
    workspace.hidden = true;
    workspaceLoading = false;
    root.querySelector("#main-screen")?.removeAttribute("data-chat-search-open");
  }

  function openOverlay(scopeKey, initialQuery = "", { focus = true } = {}) {
    closeWorkspace();
    updatePlaceholders();
    overlayScopeKey = String(scopeKey ?? "");
    overlayQuery = String(initialQuery ?? "");
    overlayInput.value = overlayQuery;
    overlay.hidden = false;
    chatPanel?.classList.add("chat-search-overlay-open");
    overlayDebouncer.cancel();
    overlayRevision += 1;
    overlayLoading = Boolean(overlayQuery.trim());
    overlayResults = [];
    overlayIndex = 0;
    renderOverlay();
    if (overlayQuery.trim()) executeOverlaySearch(overlayRevision);
    if (focus) requestAnimationFrame(() => overlayInput.focus({ preventScroll: true }));
  }

  function closeOverlay() {
    overlayDebouncer.cancel();
    overlayRevision += 1;
    overlay.hidden = true;
    chatPanel?.classList.remove("chat-search-overlay-open");
    overlayLoading = false;
    overlayResults = [];
    overlayIndex = 0;
    overlayQuery = "";
    overlayInput.value = "";
  }

  function showCurrentOverlayResult() {
    const current = overlayResults[overlayIndex];
    if (!current) return;
    closeOverlay();
    options.onShowResult(current);
  }

  trigger.addEventListener("click", () => {
    openOverlay(options.activeChatKey(), "");
  });
  workspaceInput.addEventListener("input", scheduleWorkspaceSearch);
  workspace.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closeWorkspace();
    trigger.focus();
  });
  workspaceBack.addEventListener("click", () => {
    closeWorkspace();
    trigger.focus();
  });
  overlayInput.addEventListener("input", scheduleOverlaySearch);
  overlay.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closeOverlay();
    trigger.focus();
  });
  overlayClose.addEventListener("click", () => {
    closeOverlay();
    trigger.focus();
  });
  overlayExpand.addEventListener("click", () => {
    const query = overlayInput.value;
    openWorkspace(query);
  });
  overlayPrevious.addEventListener("click", () => {
    overlayIndex = wrappedChatSearchIndex(overlayIndex, overlayResults.length, -1);
    renderOverlay();
  });
  overlayNext.addEventListener("click", () => {
    overlayIndex = wrappedChatSearchIndex(overlayIndex, overlayResults.length, 1);
    renderOverlay();
  });
  overlayShow.addEventListener("click", showCurrentOverlayResult);
  workspaceList?.addEventListener("scroll", () => {
    if (!isNearChatSearchBottom({
      scrollTop: workspaceList.scrollTop,
      clientHeight: workspaceList.clientHeight,
      totalHeight: workspaceList.scrollHeight,
    })) return;
    loadNextWorkspacePage();
  }, { passive: true });

  window.addEventListener("keydown", event => {
    const isSearchShortcut = event.key === "F3"
      || ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === "f");
    if (!isSearchShortcut || event.defaultPrevented || event.isComposing || !options.isChatAvailable()) return;
    if (workspace.hidden && overlay.hidden && !chatPanel?.contains(event.target) &&
        root.querySelector(".server-directory")?.getClientRects().length) return;
    event.preventDefault();
    if (!workspace.hidden) {
      workspaceInput.focus({ preventScroll: true });
      return;
    }
    if (!overlay.hidden) {
      overlayInput.focus({ preventScroll: true });
      return;
    }
    openOverlay(options.activeChatKey(), "");
  });

  applyActionCopy();
  updatePlaceholders();

  return {
    count(query) {
      return searchChatSessions(sessionsForScope(), query, { sessionTitle: options.sessionTitle }).length;
    },
    openWorkspace,
    closeWorkspace,
    openOverlay,
    closeOverlay,
    refresh() {
      applyActionCopy();
      updatePlaceholders();
      if (!workspace.hidden && workspaceQuery.trim()) {
        workspaceRevision += 1;
        executeWorkspaceSearch(workspaceRevision);
      }
      if (!overlay.hidden && overlayQuery.trim()) {
        overlayRevision += 1;
        executeOverlaySearch(overlayRevision);
      }
      applyCompactClass();
    },
    get workspaceOpen() {
      return !workspace.hidden;
    },
    get overlayOpen() {
      return !overlay.hidden;
    },
  };
}
