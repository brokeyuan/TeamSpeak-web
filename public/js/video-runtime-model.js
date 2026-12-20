export const VIDEO_CODEC_ORDER = Object.freeze(["av1", "h264", "vp9", "vp8"]);

export const VIDEO_CODEC_DIRECTIONS = Object.freeze(["encoders", "decoders"]);

export const OPENH264_LOAD_STATES = Object.freeze({
  unloaded: "unloaded",
  loading: "loading",
  loaded: "loaded",
  failed: "failed",
});

export const VIDEO_CAPABILITY_STATES = Object.freeze({
  idle: "idle",
  loading: "loading",
  ready: "ready",
  failed: "failed",
});

export const VIDEO_CODEC_CONFIGS = Object.freeze({
  av1: Object.freeze({
    codec: "av01.0.08M.08",
    decoderCodec: "av01.0.08M.08",
  }),
  h264: Object.freeze({
    codec: "avc1.42E01E",
    decoderCodec: "avc1.42E01E",
  }),
  vp9: Object.freeze({
    codec: "vp09.00.10.08",
    decoderCodec: "vp09.00.10.08",
  }),
  vp8: Object.freeze({
    codec: "vp8",
    decoderCodec: "vp8",
  }),
});

const MIME_CODEC_PREFIXES = Object.freeze([
  ["av01", "av1"],
  ["av1", "av1"],
  ["avc1", "h264"],
  ["avc3", "h264"],
  ["h264", "h264"],
  ["vp09", "vp9"],
  ["vp9", "vp9"],
  ["vp08", "vp8"],
  ["vp8", "vp8"],
]);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function cloneJsonValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function isCodecDirection(value) {
  return VIDEO_CODEC_DIRECTIONS.includes(value);
}

function isCodec(value) {
  return VIDEO_CODEC_ORDER.includes(value);
}

function isOptionValue(value) {
  return typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value));
}

function hasNativeFFmpegShape(value) {
  return isPlainObject(value) &&
    (Object.hasOwn(value, "encoders") ||
      Object.hasOwn(value, "decoders") ||
      Object.hasOwn(value, "supportHw"));
}

function normalizeCoderOptions(value) {
  const normalized = {};
  if (!isPlainObject(value)) return normalized;
  for (const [optionName, optionValue] of Object.entries(value)) {
    if (optionName && isOptionValue(optionValue)) {
      normalized[optionName] = optionValue;
    }
  }
  return normalized;
}

function normalizeNativeDirection(value) {
  const normalized = {};
  if (!isPlainObject(value)) return normalized;

  for (const codec of VIDEO_CODEC_ORDER) {
    const codecData = value[codec];
    if (!isPlainObject(codecData)) continue;

    const normalizedCodec = {};
    if (typeof codecData.preferred === "string" && codecData.preferred) {
      normalizedCodec.preferred = codecData.preferred;
    }

    if (isPlainObject(codecData.coders)) {
      const coders = {};
      for (const [coderName, optionData] of Object.entries(codecData.coders)) {
        if (!coderName) continue;
        const options = normalizeCoderOptions(optionData);
        if (Object.keys(options).length > 0) coders[coderName] = options;
      }
      if (Object.keys(coders).length > 0) normalizedCodec.coders = coders;
    }

    if (Object.keys(normalizedCodec).length > 0) {
      normalized[codec] = normalizedCodec;
    }
  }
  return normalized;
}

function removeEmptyDirection(data, direction) {
  if (isPlainObject(data[direction]) && Object.keys(data[direction]).length === 0) {
    delete data[direction];
  }
}

function removeEmptyCodec(data, direction, codec) {
  const directionData = data[direction];
  if (isPlainObject(directionData?.[codec]) &&
      Object.keys(directionData[codec]).length === 0) {
    delete directionData[codec];
  }
  removeEmptyDirection(data, direction);
}

function removeEmptyCoder(data, direction, codec, coderName) {
  const codecData = data[direction]?.[codec];
  if (!isPlainObject(codecData?.coders)) return;
  if (isPlainObject(codecData.coders[coderName]) &&
      Object.keys(codecData.coders[coderName]).length === 0) {
    delete codecData.coders[coderName];
  }
  if (Object.keys(codecData.coders).length === 0) {
    delete codecData.coders;
  }
  removeEmptyCodec(data, direction, codec);
}

export function migrateLegacyVideoOverrides(value) {
  const migrated = {};
  if (!isPlainObject(value)) return migrated;

  for (const direction of VIDEO_CODEC_DIRECTIONS) {
    const preferred = value.preferred?.[direction];
    if (isPlainObject(preferred)) {
      for (const codec of VIDEO_CODEC_ORDER) {
        if (typeof preferred[codec] !== "string" || !preferred[codec]) continue;
        migrated[direction] ||= {};
        migrated[direction][codec] ||= {};
        migrated[direction][codec].preferred = preferred[codec];
      }
    }

    const optionGroups = value.options?.[direction];
    if (!isPlainObject(optionGroups)) continue;
    for (const codec of VIDEO_CODEC_ORDER) {
      const codecOptions = optionGroups[codec];
      if (!isPlainObject(codecOptions)) continue;
      for (const [coderName, optionData] of Object.entries(codecOptions)) {
        if (!coderName) continue;
        const options = normalizeCoderOptions(optionData);
        if (Object.keys(options).length === 0) continue;
        migrated[direction] ||= {};
        migrated[direction][codec] ||= {};
        migrated[direction][codec].coders ||= {};
        migrated[direction][codec].coders[coderName] = options;
      }
    }
  }

  if (typeof value.supportHw === "boolean") {
    migrated.supportHw = value.supportHw;
  }
  return migrated;
}

export function normalizeFFmpegUserData(value) {
  if (!isPlainObject(value)) return {};
  if (!hasNativeFFmpegShape(value)) {
    return migrateLegacyVideoOverrides(value);
  }

  const normalized = {};
  for (const direction of VIDEO_CODEC_DIRECTIONS) {
    const directionData = normalizeNativeDirection(value[direction]);
    if (Object.keys(directionData).length > 0) {
      normalized[direction] = directionData;
    }
  }
  if (typeof value.supportHw === "boolean") {
    normalized.supportHw = value.supportHw;
  }
  return normalized;
}

export class FFmpegUserDataModel {
  #data;

  constructor(value = null) {
    this.#data = normalizeFFmpegUserData(value);
  }

  snapshot() {
    return cloneJsonValue(this.#data);
  }

  toJSON() {
    return this.snapshot();
  }

  replace(value = null) {
    this.#data = normalizeFFmpegUserData(value);
    return this.snapshot();
  }

  getPreferredCoder(direction, codec) {
    if (!isCodecDirection(direction) || !isCodec(codec)) return "";
    return this.#data[direction]?.[codec]?.preferred || "";
  }

  setPreferredCoder(direction, codec, coderName) {
    if (!isCodecDirection(direction) || !isCodec(codec)) return false;
    if (coderName !== null &&
        (typeof coderName !== "string" || coderName.length === 0)) {
      return false;
    }

    const current = this.#data[direction]?.[codec]?.preferred || "";
    if (coderName === null) {
      if (!current) return false;
      delete this.#data[direction][codec].preferred;
      removeEmptyCodec(this.#data, direction, codec);
      return true;
    }
    if (current === coderName) return false;

    this.#data[direction] ||= {};
    this.#data[direction][codec] ||= {};
    this.#data[direction][codec].preferred = coderName;
    return true;
  }

  getCoderOption(direction, codec, coderName, optionName, fallback = undefined) {
    if (!isCodecDirection(direction) || !isCodec(codec)) return fallback;
    const value = this.#data[direction]?.[codec]?.coders?.[coderName]?.[optionName];
    return value === undefined ? fallback : value;
  }

  setCoderOption(direction, codec, coderName, optionName, value) {
    if (!isCodecDirection(direction) ||
        !isCodec(codec) ||
        typeof coderName !== "string" ||
        !coderName ||
        typeof optionName !== "string" ||
        !optionName) {
      return false;
    }

    const current = this.getCoderOption(direction, codec, coderName, optionName);
    if (value === null || value === undefined) {
      if (current === undefined) return false;
      delete this.#data[direction][codec].coders[coderName][optionName];
      removeEmptyCoder(this.#data, direction, codec, coderName);
      return true;
    }
    if (!isOptionValue(value)) return false;
    if (current === value) return false;

    this.#data[direction] ||= {};
    this.#data[direction][codec] ||= {};
    this.#data[direction][codec].coders ||= {};
    this.#data[direction][codec].coders[coderName] ||= {};
    this.#data[direction][codec].coders[coderName][optionName] = value;
    return true;
  }

  resetCoderOptions(direction, codec, coderName) {
    if (!isCodecDirection(direction) ||
        !isCodec(codec) ||
        !this.#data[direction]?.[codec]?.coders?.[coderName]) {
      return false;
    }
    delete this.#data[direction][codec].coders[coderName];
    if (Object.keys(this.#data[direction][codec].coders).length === 0) {
      delete this.#data[direction][codec].coders;
    }
    removeEmptyCodec(this.#data, direction, codec);
    return true;
  }

  resetAllOptions() {
    let changed = false;
    for (const direction of VIDEO_CODEC_DIRECTIONS) {
      const directionData = this.#data[direction];
      if (!isPlainObject(directionData)) continue;
      for (const codec of VIDEO_CODEC_ORDER) {
        if (!directionData[codec]?.coders) continue;
        delete directionData[codec].coders;
        changed = true;
        removeEmptyCodec(this.#data, direction, codec);
      }
    }
    return changed;
  }

  clear() {
    if (Object.keys(this.#data).length === 0) return false;
    this.#data = {};
    return true;
  }

  get supportHw() {
    return this.#data.supportHw ?? true;
  }

  setSupportHw(value) {
    if (typeof value !== "boolean") return false;
    if (this.#data.supportHw === value) return false;
    this.#data.supportHw = value;
    return true;
  }
}

export function codecFromMimeType(mimeType) {
  const normalized = String(mimeType || "")
    .trim()
    .toLowerCase()
    .replace(/^video\//, "");
  return MIME_CODEC_PREFIXES.find(([prefix]) => normalized.startsWith(prefix))?.[1] || "";
}

function emptyCodecSupport() {
  return Object.fromEntries(VIDEO_CODEC_ORDER.map(codec => [codec, false]));
}

function codecsFromRtpCapabilities(capabilities) {
  const supported = emptyCodecSupport();
  if (!isPlainObject(capabilities) || !Array.isArray(capabilities.codecs)) {
    throw new TypeError("RTP video capabilities do not contain a codec list");
  }
  for (const item of capabilities.codecs) {
    const codec = codecFromMimeType(item?.mimeType);
    if (codec) supported[codec] = true;
  }
  return supported;
}

function mergeCodecSupport(target, source) {
  for (const codec of VIDEO_CODEC_ORDER) {
    if (source[codec]) target[codec] = true;
  }
}

function webCodecsConfig(direction, codec) {
  const codecConfig = VIDEO_CODEC_CONFIGS[codec];
  if (direction === "encoders") {
    return {
      codec: codecConfig.codec,
      width: 1280,
      height: 720,
      bitrate: 2_500_000,
      framerate: 30,
    };
  }
  return {
    codec: codecConfig.decoderCodec,
    codedWidth: 1280,
    codedHeight: 720,
  };
}

async function inspectWebCodecs(scope, direction) {
  const Constructor = direction === "encoders" ? scope.VideoEncoder : scope.VideoDecoder;
  if ((typeof Constructor !== "function" && !isPlainObject(Constructor)) ||
      typeof Constructor?.isConfigSupported !== "function") {
    return null;
  }

  const supported = emptyCodecSupport();
  const sourceErrors = [];
  const source = direction === "encoders" ? "VideoEncoder" : "VideoDecoder";
  let successfulProbeCount = 0;
  for (const codec of VIDEO_CODEC_ORDER) {
    try {
      const result = await Constructor.isConfigSupported(webCodecsConfig(direction, codec));
      successfulProbeCount += 1;
      if (result?.supported === true) supported[codec] = true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      sourceErrors.push({
        source,
        message: `${codec}: ${message}`,
      });
    }
  }
  return {
    supported,
    sourceErrors,
    inspected: successfulProbeCount > 0,
  };
}

export async function detectVideoRuntimeCapabilities(
  scope = globalThis,
  { inspectWebCodecs: includeWebCodecs = true } = {},
) {
  const capabilities = {
    status: VIDEO_CAPABILITY_STATES.loading,
    error: "",
    sourceErrors: [],
    encoders: emptyCodecSupport(),
    decoders: emptyCodecSupport(),
    rtpEncoders: emptyCodecSupport(),
    rtpDecoders: emptyCodecSupport(),
    webCodecsEncoders: emptyCodecSupport(),
    webCodecsDecoders: emptyCodecSupport(),
  };

  let inspectedSource = false;
  const inspectRtp = direction => {
    const Constructor = direction === "encoders" ? scope.RTCRtpSender : scope.RTCRtpReceiver;
    if (typeof Constructor?.getCapabilities !== "function") return null;
    const codecs = codecsFromRtpCapabilities(Constructor.getCapabilities("video"));
    inspectedSource = true;
    return codecs;
  };

  try {
    const encoders = inspectRtp("encoders");
    if (encoders) {
      capabilities.rtpEncoders = encoders;
      mergeCodecSupport(capabilities.encoders, encoders);
    }
  } catch (error) {
    capabilities.sourceErrors.push({
      source: "RTCRtpSender",
      message: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    const decoders = inspectRtp("decoders");
    if (decoders) {
      capabilities.rtpDecoders = decoders;
      mergeCodecSupport(capabilities.decoders, decoders);
    }
  } catch (error) {
    capabilities.sourceErrors.push({
      source: "RTCRtpReceiver",
      message: error instanceof Error ? error.message : String(error),
    });
  }

  if (includeWebCodecs) {
    for (const direction of VIDEO_CODEC_DIRECTIONS) {
      try {
        const webCodecs = await inspectWebCodecs(scope, direction);
        if (webCodecs) {
          inspectedSource ||= webCodecs.inspected;
          const key = direction === "encoders"
            ? "webCodecsEncoders"
            : "webCodecsDecoders";
          capabilities[key] = webCodecs.supported;
          capabilities.sourceErrors.push(...webCodecs.sourceErrors);
          mergeCodecSupport(capabilities[direction], webCodecs.supported);
        }
      } catch (error) {
        capabilities.sourceErrors.push({
          source: direction === "encoders" ? "VideoEncoder" : "VideoDecoder",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  if (!inspectedSource) {
    capabilities.status = VIDEO_CAPABILITY_STATES.failed;
    capabilities.error = "No browser video capability API is available";
    return capabilities;
  }

  capabilities.status = VIDEO_CAPABILITY_STATES.ready;
  return capabilities;
}

function isHardwareCoder(coderName) {
  return /(?:nvenc|nvcuvid|cuvid|qsv|vaapi|amf|videotoolbox)$/i.test(coderName);
}

function normalizeCapabilityRecord(value) {
  if (!isPlainObject(value)) {
    return {
      status: VIDEO_CAPABILITY_STATES.idle,
      error: "",
      sourceErrors: [],
      encoders: emptyCodecSupport(),
      decoders: emptyCodecSupport(),
      rtpEncoders: emptyCodecSupport(),
      rtpDecoders: emptyCodecSupport(),
      webCodecsEncoders: emptyCodecSupport(),
      webCodecsDecoders: emptyCodecSupport(),
    };
  }
  const normalized = {
    status: Object.values(VIDEO_CAPABILITY_STATES).includes(value.status)
      ? value.status
      : VIDEO_CAPABILITY_STATES.idle,
    error: String(value.error || ""),
    sourceErrors: Array.isArray(value.sourceErrors)
      ? value.sourceErrors.map(item => ({
        source: String(item?.source || ""),
        message: String(item?.message || ""),
      }))
      : [],
    encoders: emptyCodecSupport(),
    decoders: emptyCodecSupport(),
    rtpEncoders: emptyCodecSupport(),
    rtpDecoders: emptyCodecSupport(),
    webCodecsEncoders: emptyCodecSupport(),
    webCodecsDecoders: emptyCodecSupport(),
  };
  for (const direction of VIDEO_CODEC_DIRECTIONS) {
    for (const codec of VIDEO_CODEC_ORDER) {
      normalized[direction][codec] = value[direction]?.[codec] === true;
    }
  }
  for (const key of [
    "rtpEncoders",
    "rtpDecoders",
    "webCodecsEncoders",
    "webCodecsDecoders",
  ]) {
    for (const codec of VIDEO_CODEC_ORDER) {
      normalized[key][codec] = value[key]?.[codec] === true;
    }
  }
  return normalized;
}

export function isVideoCodecCatalog(catalog) {
  for (const direction of VIDEO_CODEC_DIRECTIONS) {
    const entries = catalog?.[direction];
    if (!isPlainObject(entries) || !VIDEO_CODEC_ORDER.some(codec => Object.hasOwn(entries, codec))) {
      return false;
    }
    for (const codec of VIDEO_CODEC_ORDER) {
      if (!Object.hasOwn(entries, codec)) continue;
      const coders = entries[codec]?.coders;
      if (!isPlainObject(coders) || !Object.keys(coders).length) return false;
      for (const coder of Object.values(coders)) {
        if (!isPlainObject(coder)) return false;
        if (coder.defaultOptions == null) continue;
        if (!isPlainObject(coder.defaultOptions) || !Object.values(coder.defaultOptions).every(isPlainObject)) {
          return false;
        }
      }
    }
  }
  return true;
}

function normalizeCodecCatalog(catalog) {
  const normalized = { encoders: {}, decoders: {} };
  if (!isPlainObject(catalog)) return normalized;
  for (const direction of VIDEO_CODEC_DIRECTIONS) {
    for (const codec of VIDEO_CODEC_ORDER) {
      const codecData = catalog[direction]?.[codec];
      if (!isPlainObject(codecData?.coders)) continue;
      normalized[direction][codec] = {
        ...cloneJsonValue(codecData),
        coders: cloneJsonValue(codecData.coders),
      };
    }
  }
  return normalized;
}

export function filterCodecCatalogByCapabilities(
  catalog,
  capabilities,
  { supportHw = true } = {},
) {
  const normalizedCatalog = normalizeCodecCatalog(catalog);
  const normalizedCapabilities = normalizeCapabilityRecord(capabilities);
  const filtered = { encoders: {}, decoders: {} };

  if (normalizedCapabilities.status !== VIDEO_CAPABILITY_STATES.ready) {
    return filtered;
  }

  for (const direction of VIDEO_CODEC_DIRECTIONS) {
    for (const codec of VIDEO_CODEC_ORDER) {
      if (!normalizedCapabilities[direction][codec]) continue;
      const codecData = normalizedCatalog[direction][codec];
      if (!codecData) continue;

      const hardwareSupported = normalizedCapabilities[
        direction === "encoders" ? "webCodecsEncoders" : "webCodecsDecoders"
      ][codec];
      const coders = {};
      for (const [coderName, coderData] of Object.entries(codecData.coders)) {
        if (isHardwareCoder(coderName) && (!supportHw || !hardwareSupported)) {
          continue;
        }
        coders[coderName] = cloneJsonValue(coderData);
      }
      if (Object.keys(coders).length === 0) continue;

      const preferred = String(codecData.preferred || "");
      filtered[direction][codec] = {
        ...cloneJsonValue(codecData),
        preferred: Object.hasOwn(coders, preferred)
          ? preferred
          : Object.keys(coders)[0],
        coders,
      };
    }
  }
  return filtered;
}

export class OpenH264Runtime {
  #platform;
  #enabled;
  #state;
  #error;

  constructor({
    platform = "other",
    enabled = true,
    state = OPENH264_LOAD_STATES.unloaded,
    error = "",
  } = {}) {
    this.#platform = String(platform || "other").toLowerCase();
    this.#enabled = Boolean(enabled);
    this.#state = Object.values(OPENH264_LOAD_STATES).includes(state)
      ? state
      : OPENH264_LOAD_STATES.unloaded;
    this.#error = String(error || "");
  }

  get visible() {
    return this.#platform !== "macos";
  }

  setEnabled(value) {
    if (typeof value !== "boolean") return false;
    if (this.#enabled === value) return false;
    this.#enabled = value;
    return true;
  }

  setLoadState(state, error = "") {
    if (!Object.values(OPENH264_LOAD_STATES).includes(state)) return false;
    const nextError = String(error || "");
    if (this.#state === state && this.#error === nextError) return false;
    this.#state = state;
    this.#error = nextError;
    return true;
  }

  snapshot() {
    return {
      visible: this.visible,
      enabled: this.#enabled,
      state: this.#state,
      error: this.#error,
      loading: this.#state === OPENH264_LOAD_STATES.loading,
      loaded: this.#state === OPENH264_LOAD_STATES.loaded,
      failed: this.#state === OPENH264_LOAD_STATES.failed,
      showStatus: this.visible &&
        (this.#state === OPENH264_LOAD_STATES.loading ||
          this.#state === OPENH264_LOAD_STATES.failed),
    };
  }
}

export class VideoSettingsNavigation {
  #items = [];

  pushAdvanced({ direction, codec, coderName }) {
    if (!isCodecDirection(direction) || !isCodec(codec) ||
        typeof coderName !== "string" || !coderName) {
      return false;
    }
    this.#items.push({
      view: "advanced-codec-settings",
      direction,
      codec,
      coderName,
    });
    return true;
  }

  pop() {
    return this.#items.pop() || null;
  }

  reset() {
    const changed = this.#items.length > 0;
    this.#items = [];
    return changed;
  }

  current() {
    const item = this.#items.at(-1);
    return item ? { ...item } : null;
  }

  snapshot() {
    return {
      depth: this.#items.length,
      canGoBack: this.#items.length > 0,
      current: this.current(),
    };
  }
}

export class VideoRuntimeModel {
  #capabilities;

  constructor({
    userData = null,
    openH264 = {},
    capabilities = null,
  } = {}) {
    this.ffmpeg = new FFmpegUserDataModel(userData);
    this.openH264 = new OpenH264Runtime(openH264);
    this.navigation = new VideoSettingsNavigation();
    this.#capabilities = normalizeCapabilityRecord(capabilities);
  }

  get capabilities() {
    return cloneJsonValue(this.#capabilities);
  }

  setCapabilities(value) {
    this.#capabilities = normalizeCapabilityRecord(value);
    return this.capabilities;
  }

  async loadCapabilities(scope = globalThis, options = {}) {
    this.#capabilities = {
      ...normalizeCapabilityRecord(null),
      status: VIDEO_CAPABILITY_STATES.loading,
    };
    try {
      const capabilities = await detectVideoRuntimeCapabilities(scope, options);
      this.#capabilities = normalizeCapabilityRecord(capabilities);
    } catch (error) {
      this.#capabilities = {
        ...normalizeCapabilityRecord(null),
        status: VIDEO_CAPABILITY_STATES.failed,
        error: error instanceof Error ? error.message : String(error),
      };
    }
    return this.capabilities;
  }

  filteredCatalog(catalog) {
    return filterCodecCatalogByCapabilities(
      catalog,
      this.#capabilities,
      { supportHw: this.ffmpeg.supportHw },
    );
  }

  snapshot() {
    return {
      ffmpeg: this.ffmpeg.snapshot(),
      openH264: this.openH264.snapshot(),
      capabilities: this.capabilities,
      navigation: this.navigation.snapshot(),
    };
  }
}
