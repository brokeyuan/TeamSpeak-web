const AUTOCONNECT_FALSE_VALUES = new Set(["0", "false", "no", "off"]);

/**
 * Read a TeamSpeak host from a shareable page URL.
 *
 * The gateway still performs the authoritative address and network checks.
 * This helper only removes URL schemes and rejects values that cannot be a
 * single host[:port] target, so a link cannot smuggle a path or control text
 * into the connection form.
 */
export function normalizeSharedServerAddress(value) {
  if (typeof value !== "string") return "";
  let address = value.trim();
  address = address.replace(/^(?:ts3server|teamspeak):\/\//i, "");
  if (!address || address.length > 255 || /[\u0000-\u0020\u007f]/.test(address)) return "";
  if (/[/?#]/.test(address)) return "";

  // Bracketed IPv6 and ordinary host[:port] forms are accepted here. The
  // gateway validates the port, resolves DNS, and rejects private networks.
  if (address.startsWith("[") && !/^\[[^\]]+\](?::\d+)?$/.test(address)) return "";
  if (!address.startsWith("[") && /:\d+$/.test(address)) {
    const port = Number(address.slice(address.lastIndexOf(":") + 1));
    if (!Number.isInteger(port) || port < 1 || port > 65535) return "";
  }
  return address;
}

export function readSharedServerLink(search) {
  const params = new URLSearchParams(search || "");
  const address = normalizeSharedServerAddress(params.get("server"));
  if (!address) return { address: "", autoconnect: false };
  const requested = params.get("autoconnect");
  return {
    address,
    autoconnect: requested === null || !AUTOCONNECT_FALSE_VALUES.has(requested.trim().toLowerCase()),
  };
}
