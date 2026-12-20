export const AUDIO_IMMEDIATE_STATE_FIELDS = Object.freeze([
  "client_input_muted",
  "client_output_muted",
  "client_is_recording",
]);

export const AUDIO_CLIENT_STATE_FIELDS = Object.freeze([
  ...AUDIO_IMMEDIATE_STATE_FIELDS,
  "client_input_hardware",
  "client_output_hardware",
]);

export function normalizeAudioClientState(value) {
  const source = value && typeof value === "object" ? value : {};
  return Object.freeze({
    client_input_muted: source.client_input_muted === true,
    client_output_muted: source.client_output_muted === true,
    client_is_recording: source.client_is_recording === true,
    client_input_hardware: source.client_input_hardware === true,
    client_output_hardware: source.client_output_hardware === true,
  });
}

export function audioClientStateChanges(previous, next, fields = AUDIO_CLIENT_STATE_FIELDS) {
  const state = normalizeAudioClientState(next);
  const changes = {};
  for (const field of fields) {
    if (!previous || state[field] !== previous[field]) changes[field] = state[field];
  }
  return Object.freeze(changes);
}

export function createAudioClientStateSynchronizer() {
  let previous = null;
  return Object.freeze({
    diff(next, fields = AUDIO_CLIENT_STATE_FIELDS) {
      const normalized = normalizeAudioClientState(next);
      const changes = audioClientStateChanges(previous, normalized, fields);
      previous = previous ? { ...previous } : {};
      for (const field of fields) previous[field] = normalized[field];
      Object.freeze(previous);
      return changes;
    },
    reset() {
      previous = null;
    },
  });
}
