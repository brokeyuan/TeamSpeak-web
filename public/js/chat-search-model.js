export const CHAT_SEARCH_DEBOUNCE_MS = 300;
export const CHAT_SEARCH_NEAR_BOTTOM_PX = 200;
export const CHAT_SEARCH_PAGE_SIZE = 10;

function normalizedText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase();
}

function unquote(value) {
  const text = String(value ?? "").trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    return text.slice(1, -1);
  }
  return text;
}

export function tokenizeChatSearchQuery(query) {
  const matches = String(query ?? "").match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
  return matches.map(unquote).filter(Boolean);
}

export function parseChatSearchQuery(query) {
  const normalizedQuery = String(query ?? "").trim();
  const senders = [];
  const terms = [];
  for (const token of tokenizeChatSearchQuery(normalizedQuery)) {
    if (/^sender:/i.test(token)) {
      const sender = unquote(token.slice("sender:".length).trim());
      if (sender) senders.push(normalizedText(sender));
      continue;
    }
    terms.push(normalizedText(token));
  }
  return {
    query: normalizedQuery,
    senders,
    terms,
    termRequired: normalizedQuery.length === 0,
  };
}

export function chatSearchMessageId(sessionKey, message, index) {
  return String(
    message?.messageId
    ?? message?.eventId
    ?? message?.id
    ?? `${sessionKey}:${message?.at ?? "unknown"}:${index}`,
  );
}

function resultFromMessage(session, message, index, sessionTitle) {
  const messageId = chatSearchMessageId(session.key, message, index);
  const sender = String(message?.invokerName ?? message?.senderName ?? message?.sender ?? "");
  return {
    id: `${session.key}:${messageId}`,
    sessionKey: session.key,
    sessionKind: session.kind,
    sessionTitle: String(sessionTitle || session.title || session.key),
    messageId,
    sender,
    senderUid: String(message?.invokerUID ?? ""),
    senderClid: String(message?.invokerID ?? ""),
    text: String(message?.message ?? ""),
    at: Number.isFinite(Number(message?.at)) ? Number(message.at) : null,
    targetMode: Number(message?.targetMode),
  };
}

function termScore(text, term) {
  const index = text.indexOf(term);
  if (index < 0) return 0;
  const count = text.split(term).length - 1;
  const startsAtWord = index === 0 || /\s|[.,!?()[\]{}"']/.test(text[index - 1]);
  const endsAtWord = index + term.length >= text.length
    || /\s|[.,!?()[\]{}"']/.test(text[index + term.length]);
  return 10_000
    + Math.max(0, 5_000 - index * 50)
    + Math.min(2_000, count * 250)
    + (startsAtWord ? 500 : 0)
    + (endsAtWord ? 500 : 0);
}

export function scoreChatSearchResult(result, parsed) {
  const body = normalizedText(result?.text);
  const sender = normalizedText(result?.sender);
  const query = normalizedText(parsed?.query);
  let score = 0;

  if (query) {
    if (body === query) score += 100_000;
    else if (body.startsWith(query)) score += 60_000;
    else if (` ${body} `.includes(` ${query} `)) score += 50_000;
    else if (body.includes(query)) score += 40_000;
  }

  for (const term of parsed?.terms ?? []) {
    score += termScore(body, term);
  }
  for (const expectedSender of parsed?.senders ?? []) {
    if (sender === expectedSender) score += 5_000;
    else if (sender.includes(expectedSender)) score += 2_500;
  }
  return score;
}

function matchesParsedQuery(result, parsed) {
  const sender = normalizedText(result.sender);
  if (parsed.senders.length && !parsed.senders.every(expected => sender.includes(expected))) {
    return false;
  }
  const body = normalizedText(result.text);
  return parsed.terms.every(term => body.includes(term));
}

export function searchChatSessions(sessions, query, options = {}) {
  const parsed = parseChatSearchQuery(query);
  if (parsed.termRequired || (!parsed.senders.length && !parsed.terms.length)) return [];

  const limit = Number.isInteger(options.limit) && options.limit > 0
    ? options.limit
    : Number.POSITIVE_INFINITY;
  const resolveSessionTitle = typeof options.sessionTitle === "function"
    ? options.sessionTitle
    : session => session.title;
  const results = [];

  for (const session of sessions ?? []) {
    const sessionTitle = resolveSessionTitle(session);
    for (let index = 0; index < (session?.messages?.length ?? 0); index += 1) {
      const message = session.messages[index];
      const result = resultFromMessage(session, message, index, sessionTitle);
      if (matchesParsedQuery(result, parsed)) {
        result.score = scoreChatSearchResult(result, parsed);
        results.push(result);
      }
    }
  }

  results.sort((left, right) => {
    const scoreDifference = right.score - left.score;
    if (scoreDifference) return scoreDifference;
    const timeDifference = (right.at ?? 0) - (left.at ?? 0);
    if (timeDifference) return timeDifference;
    return left.id.localeCompare(right.id);
  });
  return results.slice(0, limit);
}

export function chatSearchState({ query = "", loading = false, resultCount = 0 } = {}) {
  if (loading) return "in_progress";
  if (!String(query).trim()) return "term_required";
  return resultCount > 0 ? "results" : "no_results";
}

export function wrappedChatSearchIndex(index, total, delta) {
  if (!Number.isInteger(total) || total <= 0) return 0;
  const current = Number.isInteger(index) ? index : 0;
  return ((current + delta) % total + total) % total;
}

export function isNearChatSearchBottom({
  scrollTop,
  clientHeight,
  totalHeight,
  threshold = CHAT_SEARCH_NEAR_BOTTOM_PX,
} = {}) {
  const top = Number(scrollTop);
  const viewport = Number(clientHeight);
  const total = Number(totalHeight);
  const distance = Number(threshold);
  if (![top, viewport, total, distance].every(Number.isFinite)) return false;
  return top + viewport >= total - distance;
}

export function createChatSearchDebouncer(callback, options = {}) {
  if (typeof callback !== "function") throw new TypeError("callback must be a function");
  const delay = Number.isFinite(Number(options.delay))
    ? Math.max(0, Number(options.delay))
    : CHAT_SEARCH_DEBOUNCE_MS;
  const setTimer = options.setTimeout ?? setTimeout;
  const clearTimer = options.clearTimeout ?? clearTimeout;
  let timer = null;
  let pendingValue;

  return {
    schedule(value) {
      pendingValue = value;
      if (timer !== null) clearTimer(timer);
      timer = setTimer(() => {
        timer = null;
        callback(pendingValue);
      }, delay);
    },
    flush() {
      if (timer === null) return;
      clearTimer(timer);
      timer = null;
      callback(pendingValue);
    },
    cancel() {
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
    get pending() {
      return timer !== null;
    },
  };
}
