import type { IncomingMessage, ServerResponse } from "node:http";

const DISCOVERY_ENDPOINT = "https://discovery.teamspeak.com/query/";
const OVERLAY_ENDPOINT = "https://files.teamspeak-services.com/client/custom/servers.json";
const PAGE_SIZE = 30;
const HOMEBASE_PAGE_SIZE = 50;
const QUICK_PAGE_SIZE = 3;
const QUICK_QUERY_MIN_LENGTH = 3;
const MAX_START = 100_000;
const MAX_QUERY_LENGTH = 128;
const MAX_RESPONSE_BYTES = 512 * 1024;
const MAX_OVERLAY_BYTES = 256 * 1024;
const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_OVERLAY_TIMEOUT_MS = 4_000;
const DEFAULT_CACHE_TTL_MS = 10_000;
const DEFAULT_OVERLAY_CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 64;
const MAX_OVERLAY_ENTRIES = 512;
const MAX_ENTRIES = 100;
const MAX_CONCURRENT_UPSTREAMS = 4;
const MAX_ID_LENGTH = 256;
const MAX_NAME_LENGTH = 256;
const MAX_ADDRESS_LENGTH = 512;
const MAX_TOPIC_LENGTH = 4_096;
const MAX_IMAGE_URL_LENGTH = 2_048;

type Fetch = typeof globalThis.fetch;

export interface ServerDiscoveryEntry {
  id: string;
  name: string;
  address: string;
  members: number;
  topic: string;
  iconUrl: string;
  background: string;
  canCreateChannel: boolean;
}

export interface ServerDiscoveryResponse {
  start: number;
  total: number;
  entries: ServerDiscoveryEntry[];
}

export interface ServerDiscoveryOptions {
  fetch?: Fetch;
  timeoutMs?: number;
  overlayTimeoutMs?: number;
  maxResponseBytes?: number;
  cacheTtlMs?: number;
  overlayCacheTtlMs?: number;
  includePopularOverlay?: boolean;
}

interface PopularServerImages {
  iconUrl: string;
  background: string;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const resultCache = new Map<string, CacheEntry<ServerDiscoveryResponse>>();
let overlayCache: CacheEntry<Map<string, PopularServerImages>> | undefined;
let overlayInFlight: Promise<Map<string, PopularServerImages>> | undefined;
let activeUpstreamRequests = 0;

class InvalidDiscoveryInput extends Error {}
class DiscoveryTimeout extends Error {}
class DiscoveryUpstreamFailure extends Error {}
class DiscoveryBusy extends Error {}

function positiveInteger(value: number | undefined, fallback: number): number {
  return Number.isSafeInteger(value) && value! > 0 ? value! : fallback;
}

function text(value: unknown, maximum: number): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maximum);
}

function parseStart(value: string | null): number {
  if (value === null || value === "") return 0;
  if (!/^(?:0|[1-9]\d*)$/.test(value)) throw new InvalidDiscoveryInput();
  const start = Number(value);
  if (!Number.isSafeInteger(start) || start > MAX_START) throw new InvalidDiscoveryInput();
  return start;
}

function parseQuery(value: string | null): string {
  const query = text(value ?? "", MAX_QUERY_LENGTH + 1).toLowerCase();
  if (query.length > MAX_QUERY_LENGTH) throw new InvalidDiscoveryInput();
  return query;
}

function parseQuickQuery(value: string | null): string {
  if (value === null) throw new InvalidDiscoveryInput();
  const query = value
    .normalize("NFKC")
    .trim()
    .replace(/ +/g, " ")
    .toLowerCase();
  if (!query || query.length > MAX_QUERY_LENGTH) throw new InvalidDiscoveryInput();
  if (!/^[\p{L}\p{M}\p{N}]+(?: [\p{L}\p{M}\p{N}]+)*$/u.test(query)) {
    throw new InvalidDiscoveryInput();
  }
  if (Array.from(query.replace(/ /g, "")).length < QUICK_QUERY_MIN_LENGTH) {
    throw new InvalidDiscoveryInput();
  }
  return query;
}

function safeHttpsUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const candidate = value.trim();
  if (!candidate || candidate.length > MAX_IMAGE_URL_LENGTH) return "";
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    url.hash = "";
    return url.toString();
  } catch {
    return "";
  }
}

function discoveryImage(value: unknown, kind: "icon" | "background"): string {
  if (typeof value !== "string") return "";
  if (kind === "background" && /^\/images\/presets\/banner(?:[1-9]|[12]\d|3[0-2])\.png$/.test(value)) return value;
  if (kind === "icon") {
    const preset = /^room-icon-([1-9]|1\d|2[0-7])$/.exec(value);
    if (preset) {
      const index = Number(preset[1]);
      return "/images/icons/presets/" + index + (index <= 25 ? ".png" : ".svg");
    }
  }
  return safeHttpsUrl(value);
}

function safeServerAddress(value: unknown): string {
  const candidate = text(value, MAX_ADDRESS_LENGTH);
  if (/^(?=.*[\p{L}\p{N}])[\p{L}\p{M}\p{N}\p{So}_'’ -]{1,64}$/u.test(candidate)) return candidate;
  if (!candidate || /\s/.test(candidate)) return "";
  try {
    const url = new URL(`ts3server://${candidate}`);
    if (!url.hostname || url.username || url.password || url.search || url.hash ||
        (url.pathname && url.pathname !== "/")) {
      return "";
    }
    return url.host;
  } catch {
    return "";
  }
}

function nonNegativeInteger(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : undefined;
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: ServerDiscoveryResponse | { error: string },
): void {
  if (res.destroyed || res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Length", Buffer.byteLength(body));
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(body);
}

function cachedResult(key: string, ttlMs: number): ServerDiscoveryResponse | undefined {
  const entry = resultCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    resultCache.delete(key);
    return undefined;
  }
  resultCache.delete(key);
  resultCache.set(key, entry);
  return entry.value;
}

function cacheResult(key: string, value: ServerDiscoveryResponse, ttlMs: number): void {
  resultCache.delete(key);
  while (resultCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = resultCache.keys().next().value;
    if (typeof oldest !== "string") break;
    resultCache.delete(oldest);
  }
  resultCache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

async function readLimitedText(response: Response, maximum: number): Promise<string> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maximum) {
    throw new DiscoveryUpstreamFailure();
  }
  if (!response.body) {
    const body = await response.text();
    if (Buffer.byteLength(body) > maximum) throw new DiscoveryUpstreamFailure();
    return body;
  }

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maximum) {
      await reader.cancel().catch(() => undefined);
      throw new DiscoveryUpstreamFailure();
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, length).toString("utf8");
}

async function requestJson(
  url: string,
  fetcher: Fetch,
  timeoutMs: number,
  maximumBytes: number,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<unknown> {
  if (activeUpstreamRequests >= MAX_CONCURRENT_UPSTREAMS) {
    throw new DiscoveryBusy();
  }
  activeUpstreamRequests += 1;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  timer.unref?.();

  const abortForClient = (): void => controller.abort();
  req.once("aborted", abortForClient);
  const abortForResponse = (): void => {
    if (!res.writableEnded) controller.abort();
  };
  res.once("close", abortForResponse);

  try {
    const response = await fetcher(url, {
      method: "GET",
      headers: url === OVERLAY_ENDPOINT ? {} : { "Content-Type": "application/json" },
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) throw new DiscoveryUpstreamFailure();
    const body = await readLimitedText(response, maximumBytes);
    try {
      return JSON.parse(body);
    } catch {
      throw new DiscoveryUpstreamFailure();
    }
  } catch (error) {
    if (error instanceof DiscoveryBusy) throw error;
    if (timedOut) throw new DiscoveryTimeout();
    if (error instanceof DiscoveryUpstreamFailure) throw error;
    throw new DiscoveryUpstreamFailure();
  } finally {
    activeUpstreamRequests -= 1;
    clearTimeout(timer);
    req.off("aborted", abortForClient);
    res.off("close", abortForResponse);
  }
}

function buildDiscoveryUrl(query: string, start: number, rows = PAGE_SIZE): string {
  const term = query ? `+*${query}*` : "*:*";
  const encoded = encodeURIComponent(`${term} +type:2`);
  return `${DISCOVERY_ENDPOINT}?q=${encoded}&start=${start}&rows=${rows}&sort_by=members&sort_order=desc`;
}

function normalizeCentralResponse(
  value: unknown,
  requestedStart: number,
  overlays: Map<string, PopularServerImages>,
  homebaseOnly = false,
  maximumEntries = MAX_ENTRIES,
): ServerDiscoveryResponse {
  if (!value || typeof value !== "object") throw new DiscoveryUpstreamFailure();
  const source = value as Record<string, unknown>;
  if (!Array.isArray(source.entries)) throw new DiscoveryUpstreamFailure();
  const total = nonNegativeInteger(source.total);
  if (total === undefined) throw new DiscoveryUpstreamFailure();

  const entries: ServerDiscoveryEntry[] = [];
  for (const raw of source.entries.slice(0, maximumEntries)) {
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as Record<string, unknown>;
    if (entry.type !== "Server") continue;
    if (homebaseOnly && entry.canCreateHomebase !== true) continue;
    const id = text(entry.id, MAX_ID_LENGTH);
    const name = text(entry.name, MAX_NAME_LENGTH);
    const address = safeServerAddress(entry.address);
    if (!id || !name || !address) continue;
    const overlay = overlays.get(address);
    const imageUrl = overlay?.iconUrl || discoveryImage(entry.iconUrl, "icon");
    const background = overlay?.background || discoveryImage(entry.background, "background");
    entries.push({
      id,
      name,
      address,
      members: nonNegativeInteger(entry.members) ?? 0,
      topic: text(entry.topic, MAX_TOPIC_LENGTH),
      iconUrl: imageUrl,
      background,
      canCreateChannel: entry.canCreateChannel === true,
    });
  }

  return {
    start: nonNegativeInteger(source.start) ?? requestedStart,
    total: homebaseOnly ? entries.length : total,
    entries,
  };
}

async function fetchOverlay(
  fetcher: Fetch,
  req: IncomingMessage,
  res: ServerResponse,
  options: Required<Pick<ServerDiscoveryOptions,
    "overlayTimeoutMs" | "maxResponseBytes" | "overlayCacheTtlMs">>,
  useCache: boolean,
): Promise<Map<string, PopularServerImages>> {
  if (useCache && overlayCache && overlayCache.expiresAt > Date.now()) {
    return overlayCache.value;
  }
  if (useCache && overlayInFlight) return overlayInFlight;

  const load = async (): Promise<Map<string, PopularServerImages>> => {
    const value = await requestJson(
      OVERLAY_ENDPOINT,
      fetcher,
      options.overlayTimeoutMs,
      Math.min(MAX_OVERLAY_BYTES, options.maxResponseBytes),
      req,
      res,
    );
    if (!Array.isArray(value)) return new Map();
    const overlays = new Map<string, PopularServerImages>();
    for (const raw of value.slice(0, MAX_OVERLAY_ENTRIES)) {
      if (!raw || typeof raw !== "object") continue;
      const entry = raw as Record<string, unknown>;
      const address = safeServerAddress(entry.address);
      const iconUrl = discoveryImage(entry.iconUrl, "icon");
      const background = discoveryImage(entry.background, "background");
      if (address && (iconUrl || background)) overlays.set(address, { iconUrl, background });
    }
    return overlays;
  };

  const pending = load()
    .catch(() => new Map<string, PopularServerImages>())
    .then((overlays) => {
      if (useCache) {
        overlayCache = {
          expiresAt: Date.now() + options.overlayCacheTtlMs,
          value: overlays,
        };
      }
      return overlays;
    })
    .finally(() => {
      if (overlayInFlight === pending) overlayInFlight = undefined;
    });
  if (useCache) overlayInFlight = pending;
  return pending;
}

export async function serveServerDiscovery(
  req: IncomingMessage,
  res: ServerResponse,
  options: ServerDiscoveryOptions = {},
): Promise<void> {
  try {
    if (req.method !== "GET") {
      res.setHeader?.("Allow", "GET");
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    const rawUrl = req.url ?? "";
    if (!rawUrl || rawUrl.length > 2_048) throw new InvalidDiscoveryInput();
    const requestUrl = new URL(rawUrl, "https://ts-voice.invalid");
    if (requestUrl.pathname !== "/api/discovery") {
      sendJson(res, 404, { error: "Not found" });
      return;
    }
    for (const key of requestUrl.searchParams.keys()) {
      if (key !== "q" && key !== "start" && key !== "homebase" && key !== "quick") {
        throw new InvalidDiscoveryInput();
      }
    }
    if (requestUrl.searchParams.getAll("q").length > 1 ||
        requestUrl.searchParams.getAll("start").length > 1 ||
        requestUrl.searchParams.getAll("homebase").length > 1 ||
        requestUrl.searchParams.getAll("quick").length > 1) {
      throw new InvalidDiscoveryInput();
    }

    const quickMode = requestUrl.searchParams.has("quick");
    const homebaseMode = requestUrl.searchParams.has("homebase");
    if (quickMode) {
      if (requestUrl.searchParams.get("quick") !== "1" ||
          requestUrl.searchParams.getAll("q").length !== 1 ||
          requestUrl.searchParams.has("start") ||
          requestUrl.searchParams.has("homebase")) {
        throw new InvalidDiscoveryInput();
      }
    } else if (homebaseMode) {
      if (requestUrl.searchParams.get("homebase") !== "1" ||
          requestUrl.searchParams.has("q") ||
          requestUrl.searchParams.has("start")) {
        throw new InvalidDiscoveryInput();
      }
    }
    const query = quickMode
      ? parseQuickQuery(requestUrl.searchParams.get("q"))
      : homebaseMode ? "" : parseQuery(requestUrl.searchParams.get("q"));
    const start = quickMode || homebaseMode
      ? 0
      : parseStart(requestUrl.searchParams.get("start"));
    const useCache = options.fetch === undefined;
    const cacheKey = quickMode
      ? `quick:${query}`
      : homebaseMode ? "homebase:0" : `query:${start}:${query}`;
    const cached = useCache
      ? cachedResult(cacheKey, options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS)
      : undefined;
    if (cached) {
      sendJson(res, 200, cached);
      return;
    }

    const fetcher = options.fetch ?? globalThis.fetch;
    if (typeof fetcher !== "function") throw new DiscoveryUpstreamFailure();
    const maximumBytes = positiveInteger(options.maxResponseBytes, MAX_RESPONSE_BYTES);
    const overlays = quickMode || options.includePopularOverlay === false
      ? new Map<string, PopularServerImages>()
      : await fetchOverlay(fetcher, req, res, {
        overlayTimeoutMs: positiveInteger(options.overlayTimeoutMs, DEFAULT_OVERLAY_TIMEOUT_MS),
        maxResponseBytes: maximumBytes,
        overlayCacheTtlMs: positiveInteger(
          options.overlayCacheTtlMs,
          DEFAULT_OVERLAY_CACHE_TTL_MS,
        ),
      }, useCache);
    const response = await requestJson(
      homebaseMode
        ? buildDiscoveryUrl("", 0, HOMEBASE_PAGE_SIZE)
        : buildDiscoveryUrl(query, quickMode ? 0 : start, quickMode ? QUICK_PAGE_SIZE : PAGE_SIZE),
      fetcher,
      positiveInteger(options.timeoutMs, DEFAULT_TIMEOUT_MS),
      maximumBytes,
      req,
      res,
    );
    const result = normalizeCentralResponse(
      response,
      start,
      overlays,
      homebaseMode,
      quickMode ? QUICK_PAGE_SIZE : MAX_ENTRIES,
    );
    if (useCache) {
      cacheResult(cacheKey, result, positiveInteger(options.cacheTtlMs, DEFAULT_CACHE_TTL_MS));
    }
    sendJson(res, 200, result);
  } catch (error) {
    if (error instanceof InvalidDiscoveryInput) {
      sendJson(res, 400, { error: "Invalid discovery query" });
    } else if (error instanceof DiscoveryBusy) {
      res.setHeader?.("Retry-After", "1");
      sendJson(res, 429, { error: "Discovery service busy" });
    } else if (error instanceof DiscoveryTimeout) {
      sendJson(res, 504, { error: "Discovery service timed out" });
    } else {
      sendJson(res, 502, { error: "Discovery service unavailable" });
    }
  }
}
