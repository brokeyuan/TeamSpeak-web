import { readChannelInvite } from "./channel-invite.js";
import { parseDirectoryConnectionLink } from "./directory-connection-link.js";
import { readBookmarkTree, validBookmarkAddress } from "./directory-server-bookmarks.js";

function webChannelInvite(term, currentAddress) {
  let url;
  try {
    url = new URL(term);
  } catch {
    return null;
  }
  if (url.origin !== globalThis.location?.origin || url.username || url.password || url.hash) return null;
  const params = url.searchParams;
  if (params.getAll("ts6_channel").length !== 1 || params.getAll("ts6_server").length > 1) return null;
  const server = params.get("ts6_server");
  if (server !== null && (!server.trim() || server.length > 512 || /[\x00-\x1f\x7f]/.test(server))) return null;
  const invite = readChannelInvite(url.search);
  if (!invite) return null;
  const address = invite.serverAddress || currentAddress;
  return validBookmarkAddress(address) ? { address, channelId: invite.channelId } : null;
}

export function parseDirectorySearch(input, currentAddress) {
  const term = input.trim();
  const webInvite = /^https?:/i.test(term) && term.includes("ts6_channel=");
  if (webInvite || /^(?:ts3server|tsserver|teamspeak):/i.test(term)) {
    const link = webInvite ? webChannelInvite(term, currentAddress) : parseDirectoryConnectionLink(term);
    // Only the endpoint may become visible in results or be used for matching.
    return { term: link?.address || "", link, invalid: !link };
  }
  return { term, link: null, invalid: false };
}

export function quickConnectAddress(term) {
  if (term.length < 3 || !validBookmarkAddress(term)) return "";
  // Single-label directory nicknames need a resolution result before connecting.
  return /[.:]/.test(term) || /^localhost$/i.test(term) ? term : "";
}

function serverBookmarks(storage) {
  try {
    return readBookmarkTree(storage).filter(entry => entry.type === "server");
  } catch {
    return [];
  }
}

export function bookmarkForLink(address, addressKey, storage) {
  const key = addressKey(address);
  if (!key) return null;
  return serverBookmarks(storage).find(entry => addressKey(entry.address) === key) || null;
}

export function matchingServerBookmarks(term, storage) {
  if (term.length < 2) return [];
  const key = term.toLocaleLowerCase();
  return serverBookmarks(storage).filter(entry =>
    [entry.name, entry.address].some(value => value?.toLocaleLowerCase().includes(key)))
    .sort((left, right) => Number(right.name.toLocaleLowerCase() === key) -
      Number(left.name.toLocaleLowerCase() === key));
}

export function publicSearchTerm(term) {
  const normalized = term.normalize("NFKC").trim().replace(/ +/g, " ").toLowerCase();
  if (normalized.length > 128 || !/\p{L}/u.test(normalized)) return false;
  if (/^(?:localhost|ts3server|tsserver)$/.test(normalized)) return false;
  return Array.from(normalized.replace(/ /g, "")).length >= 3 &&
    /^[\p{L}\p{M}\p{N}]+(?: [\p{L}\p{M}\p{N}]+)*$/u.test(normalized);
}

export function createPublicDirectorySearch(onResults) {
  let timer;
  let pending;
  let current = "";
  return term => {
    if (term === current) return;
    current = term;
    clearTimeout(timer);
    pending?.abort();
    if (!publicSearchTerm(term)) return;
    const controller = new AbortController();
    pending = controller;
    timer = setTimeout(async () => {
      const { signal } = controller;
      const params = new URLSearchParams({ quick: "1", q: term });
      let entries;
      try {
        const response = await fetch("/api/discovery?" + params, { signal });
        if (!response.ok) return;
        ({ entries } = await response.json());
      } catch {
        // Local search remains available if discovery is offline or cancelled.
        return;
      }
      if (signal.aborted || !Array.isArray(entries)) return;
      onResults(entries.filter(entry => typeof entry?.name === "string" &&
        validBookmarkAddress(entry.address)).slice(0, 3));
    }, 300);
  };
}
