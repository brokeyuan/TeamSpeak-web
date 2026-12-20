export const RECONNECT_DELAY_MS = 2000;
export const RECONNECT_ERROR_CODES = Object.freeze([
  1026, // ServerIsShuttingDown
  1793, // ConnectionLost
]);
export const NON_FAILURE_OVERLAY_ERROR_CODES = Object.freeze([
  0, // Ok
  1028, // ServerInvalidPassword
  519, // ClientCouldNotValidateIdentity
]);

function numericErrorCode(value) {
  if (value === null || value === undefined || value === "") return null;
  const code = Number(value);
  return Number.isFinite(code) ? code : null;
}

export function shouldReconnectAfterDisconnect({
  errorCode,
} = {}) {
  return RECONNECT_ERROR_CODES.includes(Number(errorCode));
}

export function connectionFailureShouldShowOverlay({
  errorCode,
  reconnecting = false,
} = {}) {
  if (reconnecting) return true;
  const code = numericErrorCode(errorCode);
  return code === null || !NON_FAILURE_OVERLAY_ERROR_CODES.includes(code);
}

export function shouldStopReconnectAfterParameterInvalid({
  errorCode,
  attempts,
} = {}) {
  return Number(errorCode) === 1538 && Number(attempts) > 1;
}

export function createReconnectController({
  onAttempt,
  delayMs = RECONNECT_DELAY_MS,
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout,
}) {
  let timer = null;
  let active = false;
  let attempts = 0;
  let state = null;

  function schedule() {
    if (!active || timer !== null) return;
    timer = setTimer(() => {
      timer = null;
      if (!active || !state) return;
      attempts += 1;
      onAttempt({ ...state, attempts });
    }, delayMs);
  }

  return {
    start({ reason = "", message = "", allowAbort = true, lastChannelId = "0", address = "" } = {}) {
      if (active) return false;
      active = true;
      attempts = 0;
      state = { reason, message, allowAbort, lastChannelId, address };
      schedule();
      return true;
    },
    retry({ message, allowAbort } = {}) {
      if (!active || !state) return false;
      if (message !== undefined) state.message = message;
      if (allowAbort !== undefined) state.allowAbort = allowAbort;
      schedule();
      return true;
    },
    stop() {
      if (timer !== null) clearTimer(timer);
      timer = null;
      active = false;
      attempts = 0;
      state = null;
    },
    get active() {
      return active;
    },
    get attempts() {
      return attempts;
    },
    get state() {
      return state ? { ...state } : null;
    },
  };
}
