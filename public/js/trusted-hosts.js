export const TRUSTED_HOSTS_STORAGE_KEY = "tsweb_trusted_hosts";
export const TRUSTED_HOSTS_FORMAT_VERSION = 1;

export const NATIVE_TRUSTED_HOSTS = Object.freeze([
  "teamspeak.com",
  "tmspk.gg",
  "tmspk.net",
  "myteamspeak.com",
  "youtube.com",
  "youtu.be",
  "sales.teamspeakusa.com",
]);

export const NATIVE_TRUSTED_URL_PREFIXES = Object.freeze([
  "https://twitch.tv/teamspeak_tv",
  "https://www.twitch.tv/teamspeak_tv",
  "https://twitter.com/teamspeak",
  "https://x.com/teamspeak",
  "tsui://",
  "mailto:",
]);

function storageOrDefault(storage) {
  return storage ?? globalThis.localStorage;
}

export function normalizeTrustedHost(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";

  const withProtocol = text.startsWith("//")
    ? `https:${text}`
    : /^[a-z][a-z\d+.-]*:\/\//i.test(text)
      ? text
      : `https://${text}`;

  let url;
  try {
    url = new URL(withProtocol);
  } catch (_) {
    return "";
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  return url.hostname.toLowerCase().replace(/\.$/, "");
}

function hostValuesFromUnknown(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") return [value];
  if (typeof value !== "object") return [];

  if (Array.isArray(value.hosts)) return value.hosts;
  if (Array.isArray(value.trustedExternalHosts)) return value.trustedExternalHosts;
  if (typeof value.hostname === "string") return [value.hostname];
  if (typeof value.host === "string") return [value.host];
  return [];
}

export function normalizeTrustedHosts(values) {
  const source = hostValuesFromUnknown(values);
  const normalized = [];
  const seen = new Set();

  for (const value of source) {
    const candidate = value && typeof value === "object"
      ? value.hostname ?? value.host ?? value.id
      : value;
    const hostname = normalizeTrustedHost(candidate);
    if (!hostname || seen.has(hostname)) continue;
    seen.add(hostname);
    normalized.push(hostname);
  }

  return normalized;
}

function parseLegacyHostList(value) {
  return normalizeTrustedHosts(
    String(value ?? "")
      .split(/[\r\n,]+/)
      .map(entry => entry.trim())
      .filter(Boolean),
  );
}

export function parseTrustedHostsStorage(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return [];

  try {
    const parsed = JSON.parse(text);
    if (typeof parsed === "string") return parseLegacyHostList(parsed);
    return normalizeTrustedHosts(hostValuesFromUnknown(parsed));
  } catch (_) {
    if (text.startsWith("{") || text.startsWith("[")) return [];
    return parseLegacyHostList(text);
  }
}

export function readTrustedHosts(storage = storageOrDefault()) {
  if (!storage?.getItem) return [];
  try {
    return parseTrustedHostsStorage(storage.getItem(TRUSTED_HOSTS_STORAGE_KEY));
  } catch (_) {
    return [];
  }
}

export function writeTrustedHosts(hosts, storage = storageOrDefault()) {
  const normalized = normalizeTrustedHosts(hosts);
  if (!storage?.setItem) return normalized;
  try {
    storage.setItem(TRUSTED_HOSTS_STORAGE_KEY, JSON.stringify({
      version: TRUSTED_HOSTS_FORMAT_VERSION,
      hosts: normalized,
    }));
  } catch (_) {}
  return normalized;
}

export function addTrustedHost(value, storage = storageOrDefault()) {
  const hostname = normalizeTrustedHost(value);
  const current = readTrustedHosts(storage);
  if (!hostname || current.includes(hostname)) return current;
  return writeTrustedHosts([...current, hostname], storage);
}

export function removeTrustedHost(value, storage = storageOrDefault()) {
  const hostname = normalizeTrustedHost(value);
  if (!hostname) return readTrustedHosts(storage);
  return writeTrustedHosts(
    readTrustedHosts(storage).filter(host => host !== hostname),
    storage,
  );
}

export function clearTrustedHosts(storage = storageOrDefault()) {
  return writeTrustedHosts([], storage);
}

function isNativeTrustedHost(hostname) {
  return NATIVE_TRUSTED_HOSTS.some(domain =>
    hostname === domain || hostname.endsWith(`.${domain}`),
  );
}

export function isTrustedHost(hostname, trustedHosts = [], {
  includeNativeHosts = false,
} = {}) {
  const normalized = normalizeTrustedHost(hostname);
  if (!normalized) return false;
  if (includeNativeHosts && isNativeTrustedHost(normalized)) return true;

  const normalizedTrustedHosts = normalizeTrustedHosts(trustedHosts);
  if (normalizedTrustedHosts.includes(normalized)) return true;
  const withoutWww = normalized.startsWith("www.") ? normalized.slice(4) : normalized;
  return normalizedTrustedHosts.includes(
    normalized.startsWith("www.") ? withoutWww : `www.${withoutWww}`,
  );
}

export function isTrustedExternalUrl(url, {
  trustedHosts = [],
  includeNativeHosts = true,
} = {}) {
  const text = String(url ?? "").trim();
  const lowercaseUrl = text.toLowerCase();
  if (NATIVE_TRUSTED_URL_PREFIXES.some(prefix => lowercaseUrl.startsWith(prefix))) {
    return true;
  }

  const hostname = normalizeTrustedHost(text);
  if (!hostname) return false;
  return isTrustedHost(hostname, trustedHosts, { includeNativeHosts });
}
