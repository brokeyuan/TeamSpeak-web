export const CHANNEL_JOIN_FAILURE = Object.freeze({
  password: "password",
  capacity: "capacity",
  silent: "silent",
  error: "error",
});

function embeddedCode(reason) {
  const match = /\((?:id=)?(\d+)\)\s*$/i.exec(String(reason ?? ""));
  return match ? Number(match[1]) : undefined;
}

export function classifyChannelJoinFailure({
  code,
  reason,
  passwordRequired = false,
} = {}) {
  const parsedCode = Number.isFinite(Number(code)) && Number(code) > 0
    ? Number(code)
    : embeddedCode(reason);
  const message = String(reason ?? "");

  if (parsedCode === 781) {
    return Object.freeze({ kind: CHANNEL_JOIN_FAILURE.password, code: parsedCode });
  }
  if (parsedCode === 777 || parsedCode === 778) {
    return Object.freeze({ kind: CHANNEL_JOIN_FAILURE.capacity, code: parsedCode });
  }
  if (parsedCode === 2568) {
    return Object.freeze({ kind: CHANNEL_JOIN_FAILURE.silent, code: parsedCode });
  }
  if (parsedCode !== undefined) {
    return Object.freeze({ kind: CHANNEL_JOIN_FAILURE.error, code: parsedCode });
  }
  if (
    passwordRequired === true ||
    /channel password|password (?:required|incorrect|invalid)/i.test(message)
  ) {
    return Object.freeze({ kind: CHANNEL_JOIN_FAILURE.password });
  }
  if (/channel is full|max\s*(?:family)?\s*clients? reached/i.test(message)) {
    return Object.freeze({ kind: CHANNEL_JOIN_FAILURE.capacity });
  }
  return Object.freeze({ kind: CHANNEL_JOIN_FAILURE.error });
}
