import { normalizeInviteChannelId } from "./channel-invite.js";
import { validBookmarkAddress } from "./directory-server-bookmarks.js";

const connectionSchemes = new Set([
  "ts3server",
  "tsserver",
  "teamspeak",
]);

const connectionParameters = new Set([
  "port",
  "nickname",
  "password",
  "channel",
  "cid",
  "channelpassword",
]);

function normalizePort(value) {
  if (!/^[1-9][0-9]{0,4}$/.test(value)) return null;
  const port = Number(value);
  return port <= 65535 ? String(port) : null;
}

function connectionAddress(url, queryPort) {
  const authorityPort = url.port;
  if (queryPort !== undefined && authorityPort) return null;

  const port = queryPort === undefined
    ? authorityPort
    : normalizePort(queryPort);
  if (port === null) return null;

  const address = port
    ? `${url.hostname}:${port}`
    : url.hostname;
  return validBookmarkAddress(address) ? address : null;
}

export function parseDirectoryConnectionLink(value) {
  if (typeof value !== "string" || !value || value !== value.trim()) return null;
  if (/[\u0000-\u001f\u007f#]/.test(value)) return null;

  const separator = value.indexOf("://");
  if (separator <= 0) return null;
  const scheme = value.slice(0, separator).toLowerCase();
  if (!connectionSchemes.has(scheme)) return null;

  const authorityStart = separator + 3;
  const authorityRemainder = value.slice(authorityStart);
  const authorityEnd = authorityRemainder.search(/[/?#]/);
  const rawAuthority = authorityEnd < 0
    ? authorityRemainder
    : authorityRemainder.slice(0, authorityEnd);
  if (!rawAuthority || rawAuthority.endsWith(":") || rawAuthority.includes("@")) return null;
  const path = authorityRemainder.split("?", 1)[0].slice(rawAuthority.length);
  if (path && path !== "/") return null;

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    url.protocol !== `${scheme}:`
    || !url.hostname
    || url.username
    || url.password
  ) {
    return null;
  }

  const parameters = new Map();
  for (const [key, parameterValue] of url.searchParams) {
    if (!connectionParameters.has(key) || parameters.has(key)) return null;
    if (/[\u0000-\u001f\u007f]/.test(parameterValue)) return null;
    parameters.set(key, parameterValue);
  }

  const address = connectionAddress(url, parameters.get("port"));
  if (!address) return null;
  const channelId = normalizeInviteChannelId(parameters.get("cid"));
  if (parameters.has("cid") && !channelId) return null;

  return {
    address,
    ...(channelId && { channelId }),
    nickname: parameters.get("nickname") ?? "",
    channel: parameters.get("channel") ?? "",
    serverPassword: parameters.get("password") ?? "",
    channelPassword: parameters.get("channelpassword") ?? "",
  };
}
