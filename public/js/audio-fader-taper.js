export const AUDIO_FADER_MIN_DB = -200;
export const AUDIO_FADER_MAX_DB = 10;
export const AUDIO_FADER_ZERO_UI = 76;

const EMPTY_ACTIONS = Object.freeze([]);

// Controls live in different panels and can outlive a connection's numeric client ID.
export function bindMemberAudioControl(element, client, refresh) {
  element.dataset.memberAudioId = String(client.id);
  element.dataset.memberAudioUid = client.uid ?? "";
  element.addEventListener("memberaudiosync", refresh);
}

export function syncMemberAudioControls(client) {
  for (const element of document.querySelectorAll(`[data-member-audio-id="${Number(client.id)}"]`)) {
    if (element.dataset.memberAudioUid === (client.uid ?? "")) {
      element.dispatchEvent(new Event("memberaudiosync"));
    }
  }
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function normalizeDb(value) {
  return clamp(
    finiteNumber(value, AUDIO_FADER_MIN_DB),
    AUDIO_FADER_MIN_DB,
    AUDIO_FADER_MAX_DB,
  );
}

function normalizeUiPosition(value) {
  return clamp(finiteNumber(value, 0), 0, 100);
}

export function snapDb(value) {
  const snapped = Math.round(normalizeDb(value) * 2) / 2;
  return Object.is(snapped, -0) ? 0 : snapped;
}

export function uiToDb(value) {
  const offset = 100 - normalizeUiPosition(value);
  let db;
  if (offset <= 0) db = AUDIO_FADER_MAX_DB;
  else if (offset < 48) db = 10 - (5 / 12) * offset;
  else if (offset < 84) db = -10 - (10 / 12) * (offset - 48);
  else if (offset < 96) db = -40 - (20 / 12) * (offset - 84);
  else if (offset < 100) db = -60 - 35 * (offset - 96);
  else db = AUDIO_FADER_MIN_DB;
  return Math.round(db * 2) / 2;
}

export function dbToUi(value) {
  const db = normalizeDb(value);
  let offset;
  if (db >= AUDIO_FADER_MAX_DB) offset = 0;
  else if (db > -10) offset = -2.4 * (db - 10);
  else if (db > -40) offset = 48 - 1.2 * (db + 10);
  else if (db > -60) offset = 84 - 0.6 * (db + 40);
  else if (db > AUDIO_FADER_MIN_DB) offset = 96 - (db + 60) / 35;
  else offset = 100;
  return clamp(100 - offset, 0, 100);
}

export function dbToGain(value) {
  return 10 ** (clamp(
    finiteNumber(value, AUDIO_FADER_MIN_DB),
    AUDIO_FADER_MIN_DB,
    AUDIO_FADER_MAX_DB,
  ) / 20);
}

export function gainToDb(value) {
  const gain = finiteNumber(value, 0);
  if (gain <= 0) return AUDIO_FADER_MIN_DB;
  return snapDb(20 * Math.log10(gain));
}

export function formatDb(value) {
  const db = snapDb(value);
  const label = Number.isInteger(db) ? String(db) : db.toFixed(1);
  return `${db > 0 ? "+" : ""}${label} dB`;
}

export function formatDbCompact(value) {
  return formatDb(value).replace(" dB", "dB");
}

export function createAudioFaderInteractionState({ db = 0 } = {}) {
  return Object.freeze({
    currentDb: snapDb(db),
    altKey: false,
  });
}

function normalizedInteractionState(state) {
  return {
    currentDb: snapDb(state?.currentDb),
    altKey: state?.altKey === true,
  };
}

export function reduceAudioFaderEvent(state, event = {}) {
  const current = normalizedInteractionState(state);
  switch (event.type) {
    case "pointerdown":
      return {
        state: { ...current, altKey: event.altKey === true },
        actions: EMPTY_ACTIONS,
      };
    case "input": {
      if (current.altKey) return { state: current, actions: EMPTY_ACTIONS };
      const db = uiToDb(event.position);
      return {
        state: { ...current, currentDb: db },
        actions: [{ type: "live", db }],
      };
    }
    case "change": {
      const db = current.altKey ? 0 : uiToDb(event.position);
      if (current.altKey && current.currentDb === 0) {
        return {
          state: { ...current, altKey: false },
          actions: EMPTY_ACTIONS,
        };
      }
      return {
        state: { currentDb: db, altKey: false },
        actions: db === current.currentDb
          ? [{ type: "commit", db }]
          : [{ type: "live", db }, { type: "commit", db }],
      };
    }
    case "cancel":
      return {
        state: { ...current, altKey: false },
        actions: EMPTY_ACTIONS,
      };
    default:
      return { state: current, actions: EMPTY_ACTIONS };
  }
}
