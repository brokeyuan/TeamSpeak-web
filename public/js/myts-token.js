/**
 * TeamSpeak identifier token ("myts_token") envelope support.
 *
 * The token observed in native client_meta_data is a protobuf envelope:
 *   1: 64-byte Ed25519 signature
 *   2: opaque certificate payload
 *   3: issued-at timestamp (seconds)
 *   4: nested tag message (1: chat alias, 2: myTeamSpeak tag)
 * The signature is over bytes from offset 68 to the end of the envelope.
 *
 * The native desktop client performs the final verification inside its
 * tschat/myTeamSpeak session, where the trust key lives. This module verifies
 * the identical envelope locally when a trust key is supplied, and otherwise
 * reports "unverified" rather than claiming a forged tag is valid.
 */

const ED25519_Q = (1n << 255n) - 19n;
const ED25519_L = (1n << 252n) + 27742317777372353535851937790883648493n;
const ED25519_D = (-121665n * modPow(121666n, ED25519_Q - 2n, ED25519_Q)) % ED25519_Q;
const ED25519_I = modPow(2n, (ED25519_Q - 1n) / 4n, ED25519_Q);
const ED25519_B_Y = mod(4n * modPow(5n, ED25519_Q - 2n, ED25519_Q));
const ED25519_B = [recoverX(ED25519_B_Y, 0), ED25519_B_Y];
const IDENTITY_BYTES = new TextEncoder().encode("SigEd25519 no Ed25519 collisions");

let mytsRemoteVerifier = null;

/**
 * Register an official verification service adapter. The callback receives
 * { token, tag, myTeamSpeakId } and returns { verified: boolean }.
 */
export function setMytsTokenRemoteVerifier(verifier) {
  mytsRemoteVerifier = typeof verifier === "function" ? verifier : null;
}

function mod(value) {
  const next = value % ED25519_Q;
  return next < 0n ? next + ED25519_Q : next;
}

function modPow(base, exponent, modulus) {
  let result = 1n;
  let factor = mod(base);
  let power = exponent;
  while (power > 0n) {
    if (power & 1n) result = result * factor % modulus;
    factor = factor * factor % modulus;
    power >>= 1n;
  }
  return result;
}

function recoverX(y, sign) {
  if (y >= ED25519_Q) return null;
  const x2 = mod((y * y - 1n) * modPow(mod(ED25519_D * y * y + 1n), ED25519_Q - 2n, ED25519_Q));
  if (x2 === 0n) return sign ? null : 0n;
  let x = modPow(x2, (ED25519_Q + 3n) / 8n, ED25519_Q);
  if (mod(x * x - x2) !== 0n) x = mod(x * ED25519_I);
  if (mod(x * x - x2) !== 0n) return null;
  if (Number(x & 1n) !== sign) x = ED25519_Q - x;
  return x;
}

function pointAdd(left, right) {
  const [x1, y1] = left;
  const [x2, y2] = right;
  const denominator = mod(ED25519_D * x1 * x2 * y1 * y2);
  return [
    mod((x1 * y2 + x2 * y1) * modPow(mod(1n + denominator), ED25519_Q - 2n, ED25519_Q)),
    mod((y1 * y2 + x1 * x2) * modPow(mod(1n - denominator), ED25519_Q - 2n, ED25519_Q)),
  ];
}

function pointMultiply(scalar, point) {
  let result = [0n, 1n];
  let current = point;
  let remaining = scalar;
  while (remaining > 0n) {
    if (remaining & 1n) result = pointAdd(result, current);
    current = pointAdd(current, current);
    remaining >>= 1n;
  }
  return result;
}

function pointsEqual(left, right) {
  return left[0] === right[0] && left[1] === right[1];
}

function decodePoint(bytes) {
  if (bytes.length !== 32) return null;
  const y = littleEndianInteger(bytes.subarray(0, 31), bytes[31] & 0x7f);
  const sign = (bytes[31] >> 7) & 1;
  const x = recoverX(y, sign);
  return x === null ? null : [x, y];
}

function littleEndianInteger(bytes, extraTopByte = 0) {
  let value = 0n;
  for (let index = bytes.length - 1; index >= 0; index -= 1) {
    value = (value << 8n) | BigInt(bytes[index]);
  }
  if (extraTopByte) value |= BigInt(extraTopByte) << BigInt(bytes.length * 8);
  return value;
}

async function sha512Bytes(...parts) {
  if (!globalThis.crypto?.subtle) return new Uint8Array();
  const length = parts.reduce((total, part) => total + part.length, 0);
  const input = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    input.set(part, offset);
    offset += part.length;
  }
  return new Uint8Array(await globalThis.crypto.subtle.digest("SHA-512", input));
}

/**
 * RFC 8032 Ed25519 verification. `prehash=true` implements Ed25519ph with an
 * empty context, which is the variant used by some TeamSpeak token paths.
 */
export async function verifyEd25519(publicKey, signature, message, { prehash = false } = {}) {
  const key = publicKey instanceof Uint8Array ? publicKey : new Uint8Array(publicKey);
  const sig = signature instanceof Uint8Array ? signature : new Uint8Array(signature);
  const body = message instanceof Uint8Array ? message : new Uint8Array(message);
  if (key.length !== 32 || sig.length !== 64) return false;
  const publicPoint = decodePoint(key);
  const rPoint = decodePoint(sig.subarray(0, 32));
  if (!publicPoint || !rPoint) return false;
  const s = littleEndianInteger(sig.subarray(32));
  if (s >= ED25519_L) return false;
  const domain = prehash
    ? concatBytes(IDENTITY_BYTES, new Uint8Array([1, 0]))
    : new Uint8Array();
  const signed = prehash
    ? await sha512Bytes(body)
    : body;
  const challengeBytes = await sha512Bytes(domain, sig.subarray(0, 32), key, signed);
  if (!challengeBytes.length) return false;
  const challenge = littleEndianInteger(challengeBytes) % ED25519_L;
  const left = pointMultiply(s, ED25519_B);
  const right = pointAdd(rPoint, pointMultiply(challenge, publicPoint));
  return pointsEqual(left, right);
}

function concatBytes(...parts) {
  const length = parts.reduce((total, part) => total + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function readVarint(bytes, offset) {
  let value = 0;
  let shift = 0;
  let cursor = offset;
  while (cursor < bytes.length) {
    const byte = bytes[cursor];
    cursor += 1;
    value += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) return { value, offset: cursor };
    shift += 7;
    if (shift > 49) break;
  }
  throw new Error("invalid varint");
}

function parseFields(bytes) {
  const fields = [];
  let offset = 0;
  while (offset < bytes.length) {
    const key = readVarint(bytes, offset);
    offset = key.offset;
    const field = Math.floor(key.value / 8);
    const wire = key.value % 8;
    if (wire === 0) {
      const value = readVarint(bytes, offset);
      offset = value.offset;
      fields.push({ field, wire, value: value.value });
    } else if (wire === 2) {
      const length = readVarint(bytes, offset);
      offset = length.offset;
      const end = offset + length.value;
      if (end > bytes.length) throw new Error("truncated field");
      fields.push({ field, wire, bytes: bytes.subarray(offset, end) });
      offset = end;
    } else if (wire === 5) {
      fields.push({ field, wire, bytes: bytes.subarray(offset, offset + 4) });
      offset += 4;
    } else if (wire === 1) {
      fields.push({ field, wire, bytes: bytes.subarray(offset, offset + 8) });
      offset += 8;
    } else {
      throw new Error("unsupported wire type");
    }
  }
  return fields;
}

function text(bytes) {
  return bytes ? new TextDecoder().decode(bytes).replace(/\0+$/, "") : "";
}

function base64Bytes(value) {
  const normalized = String(value ?? "").trim()
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
}

function fieldBytes(fields, number) {
  return fields.find(entry => entry.field === number && entry.wire === 2)?.bytes ?? null;
}

function fieldNumber(fields, number) {
  return fields.find(entry => entry.field === number && entry.wire === 0)?.value ?? 0;
}

/**
 * Parse the native myts_token envelope and its nested identifier tags.
 */
export function parseMytsToken(value) {
  const token = String(value ?? "").trim();
  if (!token) return null;
  let bytes;
  try {
    bytes = base64Bytes(token);
  } catch {
    return null;
  }
  let fields;
  try {
    fields = parseFields(bytes);
  } catch {
    return null;
  }
  const signature = fieldBytes(fields, 1);
  const certificate = fieldBytes(fields, 2);
  const issuedAt = fieldNumber(fields, 3);
  const tagBytes = fieldBytes(fields, 4);
  if (!signature || !certificate || signature.length !== 64) return null;
  let chatAlias = "";
  let tag = "";
  if (tagBytes) {
    try {
      const tagFields = parseFields(tagBytes);
      const identifiers = tagFields
        .filter(field => field.field === 1 && field.wire === 2)
        .map(field => text(field.bytes));
      chatAlias = identifiers[0] ?? "";
      tag = identifiers[1] ?? text(fieldBytes(tagFields, 2));
    } catch {
      // Keep the envelope usable even when the optional tag block is opaque.
    }
  }
  const payloadOffset = 68;
  if (bytes.length <= payloadOffset) return null;
  return {
    signature,
    certificate,
    issuedAt,
    chatAlias,
    tag,
    payload: bytes.subarray(payloadOffset),
    bytes,
  };
}

function publicKeyBytes(value) {
  let bytes = value instanceof Uint8Array ? value : new Uint8Array();
  if (!(value instanceof Uint8Array)) {
    const textValue = String(value ?? "").trim();
    if (!textValue) return new Uint8Array();
    if (/^(?:01)?[0-9a-f]{64}$/i.test(textValue)) {
      bytes = Uint8Array.from(textValue.match(/../g), pair => Number.parseInt(pair, 16));
    } else {
      try {
        bytes = base64Bytes(textValue);
      } catch {
        return new Uint8Array();
      }
    }
  }
  // client_myteamspeak_id is a 33-byte value: 0x01 key-type prefix + the
  // 32-byte Ed25519 public key.
  return bytes.length === 33 && bytes[0] === 1 ? bytes.subarray(1) : bytes;
}

/**
 * Verify the envelope signature and bind it to the advertised tag.
 * Returns "verified", "unverified" (no trust key configured) or "invalid".
 */
export async function verifyMytsToken(value, {
  publicKey = "",
  myTeamSpeakId = "",
  tag = "",
  now = Math.floor(Date.now() / 1000),
  maxAgeSeconds = 90 * 24 * 60 * 60,
} = {}) {
  const parsed = parseMytsToken(value);
  if (!parsed) return { status: "invalid", reason: "malformed-envelope" };
  const expectedTag = String(tag || parsed.tag || "").trim().toLowerCase();
  const actualTag = parsed.tag.trim().toLowerCase();
  const tagMatches = !expectedTag || expectedTag === actualTag;
  const fresh = !parsed.issuedAt || !maxAgeSeconds ||
    Math.abs(now - parsed.issuedAt) <= maxAgeSeconds;
  const result = {
    status: "invalid",
    reason: "",
    parsed,
    tagMatches,
    fresh,
    myTeamSpeakId: String(myTeamSpeakId || ""),
  };
  if (!tagMatches) return { ...result, reason: "tag-mismatch" };
  if (!fresh) return { ...result, reason: "stale-token" };
  if (mytsRemoteVerifier) {
    try {
      const remote = await mytsRemoteVerifier({
        token: String(value ?? "").trim(),
        tag: parsed.tag || String(tag || "").trim(),
        myTeamSpeakId: String(myTeamSpeakId || ""),
      });
      if (remote?.verified === true) {
        return {
          ...result,
          status: "verified",
          reason: "",
          source: "remote",
          tag: parsed.tag,
          chatAlias: parsed.chatAlias,
        };
      }
      if (remote?.verified === false) {
        return { ...result, status: "invalid", reason: "remote-rejected" };
      }
    } catch {
      // Fall through to the local verifier.
    }
  }
  const key = publicKeyBytes(publicKey);
  if (key.length !== 32) {
    return {
      ...result,
      status: "unverified",
      reason: "trust-key-unavailable",
      tag: parsed.tag,
      chatAlias: parsed.chatAlias,
    };
  }
  const pure = await verifyEd25519(key, parsed.signature, parsed.payload);
  if (pure) {
    return {
      ...result,
      status: "verified",
      reason: "",
      tag: parsed.tag,
      chatAlias: parsed.chatAlias,
    };
  }
  const prehash = await verifyEd25519(key, parsed.signature, parsed.payload, { prehash: true });
  return prehash
    ? {
      ...result,
      status: "verified",
      reason: "",
      tag: parsed.tag,
      chatAlias: parsed.chatAlias,
    }
    : { ...result, reason: "signature-mismatch" };
}
