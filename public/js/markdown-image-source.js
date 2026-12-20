const TS3_IMAGE_PREFIX = "ts3image:";

export function isTs3ImageSource(value) {
  return String(value ?? "").trim().toLowerCase().startsWith(TS3_IMAGE_PREFIX);
}

export function parseTs3ImageSource(value) {
  const source = String(value ?? "").trim();
  if (!isTs3ImageSource(source)) return null;
  const prefixLength = TS3_IMAGE_PREFIX.length;
  let pathStart = prefixLength;
  if (source.startsWith("//", pathStart)) pathStart += 2;
  const queryStart = source.indexOf("?", pathStart);
  const pathEnd = queryStart < 0 ? source.length : queryStart;
  const rawPath = source.slice(pathStart, pathEnd);
  if (!rawPath) return null;
  let path = rawPath;
  try {
    path = decodeURIComponent(rawPath);
  } catch {}
  return {
    path: path.startsWith("/") ? path : `/${path}`,
    query: queryStart < 0 ? "" : source.slice(queryStart + 1),
    source,
  };
}

export function nativeTs3ImageRequestUrl(value, channelId) {
  const parsed = parseTs3ImageSource(value);
  if (!parsed || channelId == null || String(channelId) === "") return "";
  const separator = parsed.source.includes("?") ? "&" : "?";
  return `${parsed.source}${separator}server=${encodeURIComponent(channelId)}`
    + `&filename=${parsed.path.slice(1)}`;
}
