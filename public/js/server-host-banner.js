import { parseTs3ImageSource } from "./markdown-image-source.js";

const BANNER_REFRESH_MIN_SECONDS = 60;
function bannerProtocol(value) {
  try {
    return new URL(value).protocol;
  } catch {
    return "";
  }
}

export function bannerCacheKey(value) {
  return bannerProtocol(value) === "ts3image:" ? `ts-banner-cb:${value}` : null;
}

export async function resolveBannerFile(value, imageResolver) {
  if (!bannerCacheKey(value) || !imageResolver) return null;
  const source = value.replace(/[\t\r\n]/g, "").trim().split("#", 1)[0];
  const parsed = parseTs3ImageSource(source);
  if (!parsed) return null;
  const channelId = new URLSearchParams(parsed.query).get("cid");
  return imageResolver({ source, parsed, channelId });
}

export const BANNER_LOAD_STATE = Object.freeze({
  start: "start",
  finish: "finish",
  error: "error",
});

export function normalizedBannerInterval(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return 0;
  if (seconds === 0) return 0;
  return seconds < BANNER_REFRESH_MIN_SECONDS ? BANNER_REFRESH_MIN_SECONDS : seconds;
}

export function bannerInlineStyle(mode) {
  if (Number(mode) === 2) return { width: "100%" };
  if (Number(mode) === 1) return { width: "100%", maxHeight: "300px" };
  return {};
}

export function bannerImageUrl(value, { serverId = "", cacheBuster = 0 } = {}) {
  if (typeof value !== "string" || !value) return "";
  const protocol = bannerProtocol(value);
  if (protocol === "https:") return new URL(value).href;
  if (protocol !== "ts3image:") return "";

  // Preserve the original filename's case and escaping, even in the authority.
  const raw = value.replace(/[\t\r\n]/g, "").trim();
  let resource = raw.slice(raw.indexOf(":") + 1).replace(/^[/\\]+/, "").split("#", 1)[0];
  const query = resource.indexOf("?");
  let filename = query < 0 ? resource.split(/[&/]/, 1)[0] : resource.slice(0, query);
  if (query >= 0) {
    const fields = resource.slice(query + 1).split("&");
    const explicit = fields.find(field => field.startsWith("filename=") && field.length > 9);
    if (explicit) filename = explicit.slice(9);
    const keep = fields.filter(field => !/^(server|filename|_c)=/.test(field));
    resource = resource.slice(0, query + 1) + keep.join("&");
  }
  return `ts3image://${resource}` +
    `&server=${encodeURIComponent(String(serverId))}` +
    `&filename=${filename}` +
    `&_c=${encodeURIComponent(String(cacheBuster))}`;
}

export function bannerCacheDecision({
  previousTimestamp,
  intervalSeconds,
  now = Date.now(),
} = {}) {
  const timestamp = Number(previousTimestamp);
  const interval = normalizedBannerInterval(intervalSeconds);
  if (Number.isFinite(timestamp) && timestamp > 0 && interval > 0 &&
      timestamp <= now - interval * 1000) {
    return { cacheBuster: now, persist: true };
  }
  if (Number.isFinite(timestamp) && timestamp > 0) {
    return { cacheBuster: timestamp, persist: false };
  }
  return { cacheBuster: 0, persist: false };
}

export function externalBannerUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const candidate = value.includes("://") ? value.trim() : `https://${value.trim()}`;
  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export function nextBannerLoadState(current, event) {
  if (event === "url-change") return BANNER_LOAD_STATE.start;
  if (event === "load") return BANNER_LOAD_STATE.finish;
  if (event === "error" && current !== BANNER_LOAD_STATE.finish) return BANNER_LOAD_STATE.error;
  return current;
}

export function hasHostBanner({ value, loadState }) {
  return loadState !== BANNER_LOAD_STATE.error && typeof value === "string" && value !== "";
}
