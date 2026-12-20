const EMOJI_PATTERN = /(?:^|\s):((?![a-z0-9-_]{2,}:)[a-z0-9-_]{2,})$/i;
const USER_PATTERN = /(?:^|\s)@([^\s@]*)$/;
const SLASH_PATTERN = /(?:^|\s)\/([^\s/]*)$/;

function clampCursor(value, cursor) {
  const numeric = Number.isFinite(cursor) ? Math.trunc(cursor) : value.length;
  return Math.max(0, Math.min(value.length, numeric));
}

export function detectChatAutocomplete(value, cursor, selectionStart = cursor, selectionEnd = cursor) {
  const text = String(value ?? "");
  const position = clampCursor(text, cursor);
  if (position !== clampCursor(text, selectionStart) || position !== clampCursor(text, selectionEnd)) {
    return null;
  }

  const lineStart = text.lastIndexOf("\n", Math.max(0, position - 1)) + 1;
  const textBehindCursor = text.slice(lineStart, position);
  const candidates = [
    ["emoji", EMOJI_PATTERN],
    ["user", USER_PATTERN],
    ["slash", SLASH_PATTERN],
  ];

  for (const [type, pattern] of candidates) {
    const match = textBehindCursor.match(pattern);
    if (!match) continue;
    const query = match[1] ?? "";
    return {
      type,
      query,
      from: position - query.length - 1,
      to: position,
    };
  }
  return null;
}

export function hexcodeToUnicode(hexcode) {
  return String(hexcode)
    .split("-")
    .map((part) => Number.parseInt(part, 16))
    .filter(Number.isFinite)
    .map((codePoint) => String.fromCodePoint(codePoint))
    .join("");
}

function emojiSearchTerms(shortcodes) {
  const terms = [];
  const add = (values, split = true, transform = value => value) => {
    for (const raw of Array.isArray(values) ? values : [values]) {
      if (!raw) continue;
      const transformed = transform(raw);
      const candidates = split ? transformed.split(/[-|_|\s]+/) : [transformed];
      for (const candidate of candidates) {
        const normalized = String(candidate || "").toLowerCase();
        if (normalized && !terms.includes(normalized)) terms.push(normalized);
      }
    }
  };
  add(shortcodes);
  add(shortcodes, false, shortcode => `:${shortcode}:`);
  return terms;
}

export function prepareNativeEmojiCatalog(payload) {
  const entries = [];
  const add = (emoji, skinName = "") => {
    if (!emoji?.hexcode || !Array.isArray(emoji.shortcodes) || !emoji.shortcodes.length) return;
    entries.push({
      ...emoji,
      skinName,
      unicode: hexcodeToUnicode(emoji.hexcode),
      search: emojiSearchTerms(emoji.shortcodes),
    });
    for (const [name, skin] of Object.entries(emoji.skins || {})) add(skin, name);
  };
  for (const emoji of payload?.emojis || []) add(emoji);
  return entries;
}

export async function fetchNativeEmojiCatalog(
  url = "/images/metadata/emoji_data.json.gz",
  fetchImpl = globalThis.fetch,
) {
  if (typeof fetchImpl !== "function") throw new TypeError("fetch is unavailable");
  if (typeof DecompressionStream !== "function") {
    throw new Error("gzip decompression is unavailable");
  }
  const response = await fetchImpl(url, { credentials: "same-origin" });
  if (!response.ok || !response.body) {
    throw new Error(`Unable to load the native emoji catalog (${response.status})`);
  }
  const decompressed = response.body.pipeThrough(new DecompressionStream("gzip"));
  const payload = await new Response(decompressed).json();
  return prepareNativeEmojiCatalog(payload);
}

function compareByShortcode(left, right) {
  return String(left.shortcodes?.[0] || "").localeCompare(String(right.shortcodes?.[0] || ""));
}

export function searchNativeEmojis(emojis, query, maxResults = 10) {
  const tokens = String(query || "")
    .toLowerCase()
    .split(/[\s,|_]+/)
    .filter(Boolean)
    .slice(0, 2);
  let candidates = [...emojis];
  if (tokens.length) {
    const sets = tokens.map((token) => {
      let current = candidates;
      for (let length = 1; length <= token.length; length += 1) {
        const prefix = token.slice(0, length);
        current = current
          .map((emoji) => {
            const score = emoji.search.reduce((best, term) => {
              if (term === prefix) return 0;
              const index = term.indexOf(prefix);
              return index < 0 ? best : (best < 0 || index + 1 < best ? index + 1 : best);
            }, -1);
            return score < 0 ? null : { emoji, score };
          })
          .filter(Boolean)
          .sort((left, right) => left.score === right.score
            ? compareByShortcode(left.emoji, right.emoji)
            : left.score - right.score)
          .map(({ emoji }) => emoji);
      }
      return current;
    });
    const allowed = sets.length > 1
      ? new Set(sets[1].filter(emoji => sets[0].includes(emoji)))
      : new Set(sets[0] || []);
    candidates = candidates.filter(emoji => allowed.has(emoji));
  }
  return candidates.slice(0, Math.max(0, maxResults));
}

export function createEveryoneAutocompleteItem(copy = {}) {
  return {
    id: "_",
    alias: "everyone",
    displayName: "everyone",
    originalName: "everyone",
    detailText: copy.everyoneDetail || "",
    type: "everyone",
  };
}

export function findUserAutocompleteItems(clients, query, options = {}) {
  const normalizedQuery = String(query || "").toLowerCase();
  const currentChannelId = String(options.currentChannelId ?? "");
  const selfIds = new Set([
    options.selfClientId,
    options.selfId,
  ].filter(value => value != null).map(String));
  const everyone = createEveryoneAutocompleteItem(options.copy);
  const items = everyone.alias.includes(normalizedQuery) ? [everyone] : [];

  for (const client of clients || []) {
    if (!client || client.id == null || selfIds.has(String(client.id))) continue;
    if (client.isSelf === true) continue;
    if (currentChannelId && String(client.cid ?? "") !== currentChannelId) continue;
    const displayName = String(client.nickname || client.name || client.alias || client.id);
    const originalName = String(client.originalName || client.nickname || displayName);
    const compactName = displayName.replaceAll(" ", "").toLowerCase();
    const compactOriginal = originalName.replaceAll(" ", "").toLowerCase();
    if (!compactName.includes(normalizedQuery) && !compactOriginal.includes(normalizedQuery)) continue;
    items.push({
      id: String(client.id),
      alias: displayName,
      displayName,
      originalName,
      detailText: client.alias && client.alias !== displayName ? `@${client.alias}` : "",
      avatar: client.avatar || "",
      data: client,
      type: "client",
    });
  }
  return items;
}

function normalizedSearch(value) {
  return String(value || "").trim().toLowerCase();
}

function scoreSlashCommand(query, command) {
  const id = command.id.toLowerCase();
  const label = command.label.toLowerCase();
  const description = command.description.toLowerCase();
  const keywords = (command.keywords || []).map(keyword => keyword.toLowerCase());
  if (id === query) return 1000;
  if (id.startsWith(query)) return 900;
  if (label.startsWith(query)) return 800;
  if (keywords.some(keyword => keyword.startsWith(query))) return 700;
  if (description.startsWith(query)) return 600;
  return [id, label, description, ...keywords]
    .map(value => value.trim().toLowerCase())
    .filter(Boolean)
    .join(" ")
    .includes(query) ? 500 : -1;
}

export function searchSlashCommands(commands, query, language = "en", maxResults = 10) {
  const normalizedQuery = normalizedSearch(query);
  const localized = (commands || []).map(command => ({
    ...command,
    label: command.label?.all || command.label?.[language] || command.label?.en || command.label || command.id,
    description: command.description?.all
      || command.description?.[language]
      || command.description?.en
      || command.description
      || "",
  }));
  const scored = normalizedQuery
    ? localized
      .map(command => ({ command, score: scoreSlashCommand(normalizedQuery, command) }))
      .filter(entry => entry.score >= 0)
      .sort((left, right) => right.score !== left.score
        ? right.score - left.score
        : left.command.id.localeCompare(right.command.id))
      .map(({ command }) => command)
    : localized.sort((left, right) => left.id.localeCompare(right.id));
  return scored.slice(0, Math.max(1, maxResults));
}

export function nextChatAutocompleteIndex(index, count, direction) {
  if (!count) return 0;
  if (direction > 0) return (index + 1) % count;
  if (direction < 0) return (index - 1 + count) % count;
  return Math.max(0, Math.min(count - 1, index));
}

export function autocompleteInsertion(type, item, insertion = null) {
  if (type === "emoji") {
    const shortcode = item?.shortcodes?.[0] ? `:${item.shortcodes[0]}:` : "";
    return { text: `${shortcode} `, caretOffset: shortcode.length + 1 };
  }
  if (type === "user") {
    const displayName = item?.displayName || item?.alias || item?.originalName || item?.id || "";
    const text = `<@${item?.id}|${encodeURIComponent(displayName)}> `;
    return { text, caretOffset: text.length };
  }
  if (type === "slash") {
    const text = insertion?.text ?? item?.insertion?.text ?? "";
    const caretOffset = Number.isInteger(insertion?.caretOffset)
      ? insertion.caretOffset
      : Number.isInteger(item?.insertion?.caretOffset)
        ? item.insertion.caretOffset
        : text.length;
    return { text, caretOffset };
  }
  return { text: "", caretOffset: 0 };
}

export function applyAutocompleteInsertion(value, range, insertion) {
  const text = String(value ?? "");
  const from = clampCursor(text, range?.from);
  const to = Math.max(from, clampCursor(text, range?.to));
  const replacement = String(insertion?.text || "");
  return {
    value: text.slice(0, from) + replacement + text.slice(to),
    selectionStart: from + Math.max(0, Math.min(replacement.length, insertion?.caretOffset ?? replacement.length)),
    selectionEnd: from + Math.max(0, Math.min(replacement.length, insertion?.caretOffset ?? replacement.length)),
  };
}
