export const RECORDING_STATE_CUES = Object.freeze({
  started: "recordingStarted",
  stopped: "recordingStopped",
  paused: "recordingPaused",
  resumed: "recordingResumed",
});

function normalizeState(state) {
  return {
    isRecording: state?.isRecording === true,
    isPaused: state?.isPaused === true,
  };
}

// Mirrors Session.stateCueFor() in the bundled TS6 client.
export function recordingStateCue(previous, next) {
  const before = normalizeState(previous);
  const after = normalizeState(next);
  if (after.isRecording && !before.isRecording) return RECORDING_STATE_CUES.started;
  if (!after.isRecording && before.isRecording) return RECORDING_STATE_CUES.stopped;
  if (
    after.isRecording &&
    before.isRecording &&
    after.isPaused !== before.isPaused
  ) {
    return after.isPaused
      ? RECORDING_STATE_CUES.paused
      : RECORDING_STATE_CUES.resumed;
  }
  return null;
}

export function createRecordingStateTracker(initialState) {
  let previous = normalizeState(initialState);
  let stateSynced = false;

  return {
    apply(nextState) {
      const next = normalizeState(nextState);
      const cue = recordingStateCue(previous, next);
      const playableCue = stateSynced ? cue : null;
      previous = next;
      stateSynced = true;
      return {
        cue: playableCue,
        suppressedCue: playableCue ? null : cue,
        stateSynced,
      };
    },
    sync(nextState) {
      previous = normalizeState(nextState);
      stateSynced = true;
    },
    get stateSynced() {
      return stateSynced;
    },
    get state() {
      return { ...previous };
    },
  };
}
