const CHANNEL_PARAM = "ts6_channel";
const CHANNEL_NAME_PARAM = "ts6_channel_name";
const SERVER_PARAM = "ts6_server";

function cleanText(value, limit) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

export function normalizeInviteChannelId(value) {
  const channelId = typeof value === "string" || typeof value === "number"
    ? String(value).trim()
    : "";
  return /^[1-9]\d{0,19}$/.test(channelId) ? channelId : "";
}

export function buildChannelInviteUrl(baseUrl, { channelId, channelName = "", serverAddress = "" } = {}) {
  const normalizedId = normalizeInviteChannelId(channelId);
  if (!normalizedId) throw new TypeError("A valid channel id is required.");
  const url = new URL(baseUrl);
  url.searchParams.delete(CHANNEL_PARAM);
  url.searchParams.delete(CHANNEL_NAME_PARAM);
  url.searchParams.delete(SERVER_PARAM);
  url.searchParams.set(CHANNEL_PARAM, normalizedId);
  const normalizedName = cleanText(channelName, 256);
  if (normalizedName) url.searchParams.set(CHANNEL_NAME_PARAM, normalizedName);
  const normalizedServer = cleanText(serverAddress, 512);
  if (normalizedServer) url.searchParams.set(SERVER_PARAM, normalizedServer);
  url.hash = "";
  return url.href;
}

export function readChannelInvite(search) {
  const params = new URLSearchParams(search);
  const channelId = normalizeInviteChannelId(params.get(CHANNEL_PARAM));
  if (!channelId) return null;
  return {
    channelId,
    channelName: cleanText(params.get(CHANNEL_NAME_PARAM), 256),
    serverAddress: cleanText(params.get(SERVER_PARAM), 512),
  };
}

export function clearChannelInviteFromUrl(urlValue) {
  const url = new URL(urlValue);
  url.searchParams.delete(CHANNEL_PARAM);
  url.searchParams.delete(CHANNEL_NAME_PARAM);
  url.searchParams.delete(SERVER_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}
