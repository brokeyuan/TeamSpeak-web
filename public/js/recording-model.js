export const RECORDING_MODE = Object.freeze({
  Multitrack: 1,
  MasterMix: 2,
  Both: 3,
});

export const RECORDING_STATE = Object.freeze({
  Idle: "idle",
  Recording: "recording",
  Paused: "paused",
  Stopped: "stopped",
});

export const TRACK_KIND = Object.freeze({
  Client: "client",
  Capture: "capture",
  Master: "master",
});

export const TRACK_STATE = Object.freeze({
  Recorded: "Recorded",
  Gone: "Gone",
  Idle: "Idle",
});

export const RECORDING_BUCKET_MS = 100;
export const MAX_RECORDING_BUCKETS = 6000;

/**
 * Bounds the in-memory write backlog used by the browser recorder. A write
 * slot covers one pending audio chunk across all tracks; when no slot is
 * available the caller must drop the newest chunk and surface the count.
 */
export class RecordingWriteBudget {
  #limit;
  #pendingChunks = 0;
  #droppedChunks = 0;

  constructor(limit = 256) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError("Recording write budget must be a positive integer.");
    }
    this.#limit = limit;
  }

  get limit() {
    return this.#limit;
  }

  get pendingChunks() {
    return this.#pendingChunks;
  }

  get droppedChunks() {
    return this.#droppedChunks;
  }

  get hasCapacity() {
    return this.#pendingChunks < this.#limit;
  }

  tryReserve() {
    if (!this.hasCapacity) {
      this.recordDrop();
      return false;
    }
    this.#pendingChunks += 1;
    return true;
  }

  recordDrop() {
    this.#droppedChunks += 1;
  }

  release() {
    if (this.#pendingChunks > 0) {
      this.#pendingChunks -= 1;
    }
  }

  reset() {
    this.#pendingChunks = 0;
    this.#droppedChunks = 0;
  }
}

function rgbFromHex(value) {
  const normalized = String(value || "").replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return null;
  const numeric = Number.parseInt(normalized, 16);
  return [
    (numeric & 0xff0000) >> 16,
    (numeric & 0x00ff00) >> 8,
    numeric & 0x0000ff,
  ];
}

function hexFromRgb(red, green, blue) {
  const numeric = (red << 16) + (green << 8) + blue;
  return `#${(numeric & 0xffffff).toString(16).toUpperCase().padStart(6, "0")}`;
}

function hueSaturationLightness(value) {
  const rgb = rgbFromHex(value);
  if (!rgb) return [0, 0, 0];
  const red = rgb[0] / 255;
  const green = rgb[1] / 255;
  const blue = rgb[2] / 255;
  const minimum = Math.min(red, green, blue);
  const maximum = Math.max(red, green, blue);
  const lightness = Math.floor(maximum * 100);
  const delta = maximum - minimum;
  if (delta < 0.00001) return [0, 0, lightness];

  const saturation = delta / maximum;
  let hue = maximum === red
    ? (green - blue) / delta
    : maximum === green
      ? 2 + (blue - red) / delta
      : 4 + (red - green) / delta;
  hue *= 60;
  if (hue < 0) hue += 360;
  return [Math.floor(hue), Math.floor(saturation * 100), lightness];
}

function hslToHex(hue, saturationValue, lightnessValue) {
  const saturation = saturationValue > 1 ? saturationValue / 100 : saturationValue;
  const lightness = lightnessValue > 1 ? lightnessValue / 100 : lightnessValue;
  const normalizedHue = (hue >= 360 ? hue % 360 : hue) / 60;
  const sector = Math.floor(normalizedHue);
  const fraction = normalizedHue - sector;
  const primary = lightness * (1 - saturation);
  const secondary = lightness * (1 - saturation * fraction);
  const tertiary = lightness * (1 - saturation * (1 - fraction));
  let red;
  let green;
  let blue;

  switch (sector) {
    case 0:
      red = lightness;
      green = tertiary;
      blue = primary;
      break;
    case 1:
      red = secondary;
      green = lightness;
      blue = primary;
      break;
    case 2:
      red = primary;
      green = lightness;
      blue = tertiary;
      break;
    case 3:
      red = primary;
      green = secondary;
      blue = lightness;
      break;
    case 4:
      red = tertiary;
      green = primary;
      blue = lightness;
      break;
    default:
      red = lightness;
      green = primary;
      blue = secondary;
  }

  return hexFromRgb(
    Math.floor(red * 255),
    Math.floor(green * 255),
    Math.floor(blue * 255),
  );
}

function readableTrackColor(value, backgroundValue) {
  const colorRgb = rgbFromHex(value);
  let background = String(backgroundValue || "").trim();
  if (background.length === 4 && background.startsWith("#")) {
    background = `#${background[1]}${background[1]}${background[2]}${background[2]}${background[3]}${background[3]}`;
  }
  if (background.length !== 7 || !background.startsWith("#")) background = "#2b3346";
  const backgroundRgb = rgbFromHex(background);
  if (!colorRgb || !backgroundRgb) return value;

  const backgroundLuma =
    (299 * backgroundRgb[0] + 587 * backgroundRgb[1] + 114 * backgroundRgb[2]) / 1000;
  const colorLuma =
    (299 * colorRgb[0] + 587 * colorRgb[1] + 114 * colorRgb[2]) / 1000;
  const lumaDifference = Math.abs(backgroundLuma - colorLuma);
  const rgbDistance =
    Math.abs(backgroundRgb[0] - colorRgb[0]) +
    Math.abs(backgroundRgb[1] - colorRgb[1]) +
    Math.abs(backgroundRgb[2] - colorRgb[2]);
  if (lumaDifference >= 40 && rgbDistance >= 80) return value;

  const hsl = hueSaturationLightness(value);
  if (lumaDifference < 40) {
    hsl[1] = Math.min(100, hsl[1] * (hsl[1] > 50 ? 0.5 : 1.5));
    const lightnessFactor = 1 - hsl[2] / 100 + 1;
    hsl[2] = Math.min(100, hsl[2] * lightnessFactor);
  }
  if (rgbDistance < 80) hsl[0] += 60;
  return hslToHex(hsl[0], hsl[1], hsl[2]);
}

export function recordingTrackColor(name, background = "#2b3346") {
  let hash = 0;
  const value = String(name ?? "");
  for (let index = 0; index < value.length; index += 1) {
    hash = value.charCodeAt(index) + ((hash << 5) - hash);
  }
  let color = `#${(hash & 0xffffff).toString(16).toUpperCase().padStart(6, "0")}`;
  let previous = "";
  let iterations = 0;
  do {
    previous = color;
    color = readableTrackColor(color, background);
    iterations += 1;
  } while (iterations < 3 && color !== previous);
  return color;
}

export function nextRecordingTrackInstance(tracks, name) {
  let instance = 1;
  for (const track of tracks) {
    if (track.kind !== TRACK_KIND.Client || track.name !== name) continue;
    instance = Math.max(instance, (Number(track.instance) || 1) + 1);
  }
  return instance;
}

export function displayRecordingTrackName(track) {
  const instance = Math.max(1, Number(track.instance) || 1);
  return track.state === TRACK_STATE.Gone && instance > 1
    ? `${track.name} (${instance})`
    : track.name;
}

const TRACK_KIND_ORDER = new Map([
  [TRACK_KIND.Client, 0],
  [TRACK_KIND.Capture, 1],
  [TRACK_KIND.Master, 2],
]);

const NUMERIC_TRACK_STATE = new Map([
  [0, TRACK_STATE.Recorded],
  [1, TRACK_STATE.Gone],
  [2, TRACK_STATE.Idle],
]);

/**
 * TeamSpeak stores the preference numerically and only accepts the two
 * explicit single-output modes. Everything else represents the combined mode.
 */
export function normalizeRecordingMode(value) {
  const numericMode = Number(value);
  if (numericMode === RECORDING_MODE.Multitrack) {
    return RECORDING_MODE.Multitrack;
  }
  if (numericMode === RECORDING_MODE.MasterMix) {
    return RECORDING_MODE.MasterMix;
  }
  return RECORDING_MODE.Both;
}

export function normalizeTrackKind(kind) {
  const normalized = String(kind ?? "").toLowerCase();
  if (normalized === TRACK_KIND.Capture || normalized === TRACK_KIND.Master) {
    return normalized;
  }
  return TRACK_KIND.Client;
}

export function normalizeTrackState(state) {
  if (typeof state === "number" && NUMERIC_TRACK_STATE.has(state)) {
    return NUMERIC_TRACK_STATE.get(state);
  }

  const normalized = String(state ?? "").toLowerCase();
  if (normalized === TRACK_STATE.Recorded.toLowerCase()) {
    return TRACK_STATE.Recorded;
  }
  if (normalized === TRACK_STATE.Gone.toLowerCase()) {
    return TRACK_STATE.Gone;
  }
  return TRACK_STATE.Idle;
}

function toTimestamp(value, fallback) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : fallback;
}

function toLevel(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return 0;
  }
  return Math.min(1, Math.max(0, numericValue));
}

function isSelfTrack(track, options) {
  if (track.isSelf === true) {
    return true;
  }
  if (options.selfUid != null && track.uid != null) {
    return String(track.uid) === String(options.selfUid);
  }
  return (
    options.selfClientId != null &&
    track.clientId != null &&
    String(track.clientId) === String(options.selfClientId)
  );
}

function isCurrentChannelTrack(track, options) {
  if (track.inCurrentChannel === true) {
    return true;
  }
  return (
    options.currentChannelId != null &&
    track.channelId != null &&
    String(track.channelId) === String(options.currentChannelId)
  );
}

/**
 * Mirrors the native mixer ordering: self first, then clients in the current
 * channel, then remaining client tracks. The native enum order is client,
 * capture, master, and equal-priority rows keep their arrival order.
 */
export function orderRecordingTracks(tracks, options = {}) {
  return tracks
    .map((track, index) => ({
      track: {
        ...track,
        kind: normalizeTrackKind(track.kind),
        state: normalizeTrackState(track.state),
      },
      index,
      isSelf: isSelfTrack(track, options),
      inCurrentChannel: isCurrentChannelTrack(track, options),
    }))
    .sort((left, right) => {
      if (left.isSelf !== right.isSelf) {
        return left.isSelf ? -1 : 1;
      }
      if (left.inCurrentChannel !== right.inCurrentChannel) {
        return left.inCurrentChannel ? -1 : 1;
      }

      const kindDifference =
        TRACK_KIND_ORDER.get(left.track.kind) -
        TRACK_KIND_ORDER.get(right.track.kind);
      if (kindDifference !== 0) {
        return kindDifference;
      }

      return left.index - right.index;
    })
    .map(({ track }) => track);
}

/**
 * Sparse 100ms waveform storage. A bucket keeps the strongest peak and level
 * observed inside it and only the newest 6000 buckets are retained.
 */
export class RecordingWaveform {
  constructor() {
    this.tracks = new Map();
  }

  clear() {
    this.tracks.clear();
  }

  writeSample({
    trackId,
    kind = TRACK_KIND.Client,
    elapsedMs,
    bucket,
    peak,
    level = peak,
  }) {
    if (trackId == null || String(trackId).length === 0) {
      throw new TypeError("A recording waveform sample requires a trackId.");
    }

    const bucketNumber =
      bucket == null
        ? Math.floor(Math.max(0, Number(elapsedMs) || 0) / RECORDING_BUCKET_MS)
        : Math.floor(Number(bucket));
    if (!Number.isFinite(bucketNumber) || bucketNumber < 0) {
      throw new RangeError("A recording waveform bucket must be non-negative.");
    }

    const key = String(trackId);
    let track = this.tracks.get(key);
    if (!track) {
      track = {
        trackId: key,
        kind: normalizeTrackKind(kind),
        buckets: new Map(),
      };
      this.tracks.set(key, track);
    }

    const existing = track.buckets.get(bucketNumber);
    if (existing) {
      existing.peak = Math.max(existing.peak, toLevel(peak));
      existing.level = Math.max(existing.level, toLevel(level));
    } else {
      track.buckets.set(bucketNumber, {
        bucket: bucketNumber,
        peak: toLevel(peak),
        level: toLevel(level),
      });
    }

    while (track.buckets.size > MAX_RECORDING_BUCKETS) {
      const oldestBucket = Math.min(...track.buckets.keys());
      track.buckets.delete(oldestBucket);
    }

    return bucketNumber;
  }

  getBuckets(trackId) {
    const track = this.tracks.get(String(trackId));
    if (!track) {
      return [];
    }
    return [...track.buckets.values()]
      .sort((left, right) => left.bucket - right.bucket)
      .map((bucket) => ({ ...bucket }));
  }

  peakAt(trackId, bucket) {
    const track = this.tracks.get(String(trackId));
    return track?.buckets.get(Number(bucket))?.peak ?? 0;
  }

  levelAt(trackId, bucket) {
    const track = this.tracks.get(String(trackId));
    return track?.buckets.get(Number(bucket))?.level ?? 0;
  }
}

/**
 * Pure browser-side counterpart to the native recording manager. Times are
 * wall-clock milliseconds and can be supplied explicitly for deterministic
 * tests.
 */
export class RecordingSession {
  constructor({ clock = () => Date.now(), mode = RECORDING_MODE.Both } = {}) {
    this.clock = typeof clock === "function" ? clock : () => Date.now();
    this.mode = normalizeRecordingMode(mode);
    this.state = RECORDING_STATE.Idle;
    this.startedAtMs = null;
    this.activeSinceMs = null;
    this.pauseBeganAtMs = null;
    this.pausedTotalMs = 0;
    this.frozenElapsedMs = 0;
    this.outputDirectory = null;
    this.sessionNumber = 0;
    this.tracks = [];
    this.waveform = new RecordingWaveform();
  }

  get isRecording() {
    return (
      this.state === RECORDING_STATE.Recording ||
      this.state === RECORDING_STATE.Paused
    );
  }

  get isCapturing() {
    return this.state === RECORDING_STATE.Recording;
  }

  get isPaused() {
    return this.state === RECORDING_STATE.Paused;
  }

  sessionElapsedMs(now = this.clock()) {
    if (this.startedAtMs == null) {
      return 0;
    }
    if (this.state === RECORDING_STATE.Stopped) {
      return this.frozenElapsedMs;
    }
    if (this.state === RECORDING_STATE.Idle) {
      return 0;
    }

    const effectiveNow =
      this.state === RECORDING_STATE.Paused && this.pauseBeganAtMs != null
        ? this.pauseBeganAtMs
        : toTimestamp(now, this.clock());
    return Math.max(0, effectiveNow - this.startedAtMs - this.pausedTotalMs);
  }

  // Worklet messages can arrive after a pause or even straddle the resume boundary.
  sampleWindow(startFrame, count, sampleRate) {
    if (!this.isCapturing) return null;
    const firstAllowed = Math.round(this.activeSinceMs * sampleRate / 1000);
    const skip = Math.max(0, firstAllowed - startFrame);
    if (skip >= count) return null;
    const pausedOrigin = Math.round((this.startedAtMs + this.pausedTotalMs) * sampleRate / 1000);
    return { skip, position: startFrame + skip - pausedOrigin };
  }

  start({
    now = this.clock(),
    mode = this.mode,
    outputDirectory = null,
  } = {}) {
    const timestamp = toTimestamp(now, this.clock());
    this.mode = normalizeRecordingMode(mode);
    this.state = RECORDING_STATE.Recording;
    this.startedAtMs = timestamp;
    this.activeSinceMs = timestamp;
    this.pauseBeganAtMs = null;
    this.pausedTotalMs = 0;
    this.frozenElapsedMs = 0;
    this.outputDirectory = outputDirectory;
    this.sessionNumber += 1;
    this.tracks = [];
    this.waveform.clear();
    return true;
  }

  pause(now = this.clock()) {
    if (this.state !== RECORDING_STATE.Recording) {
      return false;
    }
    this.pauseBeganAtMs = toTimestamp(now, this.clock());
    this.state = RECORDING_STATE.Paused;
    return true;
  }

  resume(now = this.clock()) {
    if (this.state !== RECORDING_STATE.Paused) {
      return false;
    }
    const timestamp = toTimestamp(now, this.clock());
    this.pausedTotalMs += Math.max(
      0,
      timestamp - (this.pauseBeganAtMs ?? timestamp),
    );
    this.activeSinceMs = timestamp;
    this.pauseBeganAtMs = null;
    this.state = RECORDING_STATE.Recording;
    return true;
  }

  stop(now = this.clock()) {
    if (!this.isRecording) {
      return false;
    }
    this.frozenElapsedMs = this.sessionElapsedMs(now);
    this.state = RECORDING_STATE.Stopped;
    this.pauseBeganAtMs = null;
    return true;
  }

  setMode(mode) {
    if (this.isRecording) {
      return false;
    }
    this.mode = normalizeRecordingMode(mode);
    return true;
  }

  setTracks(tracks, options = {}) {
    this.tracks = orderRecordingTracks(tracks, options);
    return this.tracks;
  }

  addWaveformSample(sample) {
    if (!this.isCapturing) {
      return null;
    }
    return this.waveform.writeSample(sample);
  }
}

function clampPcm16(value) {
  const sample = Math.min(1, Math.max(-1, Number(value) || 0));
  return Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff);
}

function normalizePcmChannels(samples, requestedChannels) {
  const firstValue = samples?.[0];
  const containsChannelArrays =
    Array.isArray(samples) &&
    (Array.isArray(firstValue) || ArrayBuffer.isView(firstValue));

  if (containsChannelArrays) {
    const channels = samples.map((channel) => Float32Array.from(channel));
    if (channels.length === 0 || channels.some((channel) => channel.length === 0)) {
      throw new RangeError("PCM input must contain at least one frame.");
    }
    if (channels.some((channel) => channel.length !== channels[0].length)) {
      throw new RangeError("All PCM channels must have the same frame count.");
    }
    if (requestedChannels != null && channels.length !== requestedChannels) {
      throw new RangeError("Channel count does not match the supplied PCM input.");
    }
    return channels;
  }

  const samplesArray = Float32Array.from(samples);
  const channels = requestedChannels == null ? 1 : Number(requestedChannels);
  if (!Number.isInteger(channels) || channels < 1) {
    throw new RangeError("PCM channel count must be a positive integer.");
  }
  if (samplesArray.length === 0 || samplesArray.length % channels !== 0) {
    throw new RangeError("Interleaved PCM input must contain complete frames.");
  }

  if (channels === 1) {
    return [samplesArray];
  }

  const frameCount = samplesArray.length / channels;
  return Array.from({ length: channels }, (_, channelIndex) => {
    const channel = new Float32Array(frameCount);
    for (let frame = 0; frame < frameCount; frame += 1) {
      channel[frame] = samplesArray[frame * channels + channelIndex];
    }
    return channel;
  });
}

/**
 * Encode browser Float32 PCM as a little-endian 16-bit WAV file.
 * Flat input is mono unless `channels` is supplied, in which case it is
 * interpreted as interleaved audio. Nested arrays are treated as channels.
 */
export function encodeWavPcm16(
  samples,
  { sampleRate = 48000, channels: requestedChannels } = {},
) {
  const rate = Number(sampleRate);
  if (!Number.isInteger(rate) || rate <= 0) {
    throw new RangeError("WAV sampleRate must be a positive integer.");
  }

  const channels = normalizePcmChannels(samples, requestedChannels);
  const channelCount = channels.length;
  const frameCount = channels[0].length;
  const bytesPerSample = 2;
  const blockAlign = channelCount * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const output = new Uint8Array(44 + dataSize);
  const view = new DataView(output.buffer);

  const writeAscii = (offset, text) => {
    for (let index = 0; index < text.length; index += 1) {
      output[offset + index] = text.charCodeAt(index);
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      view.setInt16(offset, clampPcm16(channels[channel][frame]), true);
      offset += bytesPerSample;
    }
  }

  return output;
}

export function formatRecordingDuration(elapsedMs) {
  const totalSeconds = Math.max(0, Math.floor(Number(elapsedMs) / 1000) || 0);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
}
