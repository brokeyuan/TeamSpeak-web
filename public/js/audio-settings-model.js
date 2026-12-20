export const AUDIO_SETTINGS_SCHEMA = "tsweb.audio-settings";
export const AUDIO_SETTINGS_SCHEMA_VERSION = 1;
export const AUDIO_SETTINGS_STORAGE_KEY = "tsweb_audio_processing_preferences";
export const DEFAULT_AUDIO_MODE = "default";

export const AUDIO_FLOW = Object.freeze({
  input: "input",
  output: "output",
});

export const AUDIO_SETTING_KEYS = Object.freeze({
  captureDevice: "settings.audio.capture_device",
  playbackDevice: "settings.audio.playback_device",
  pushToTalk: "settings.audio.push_to_talk",
  pttReleaseDelay: "settings.audio.push_to_talk.release_delay",
  vadEnabled: "settings.audio.vad",
  vadMode: "settings.audio.vad.mode",
  vadLevel: "settings.audio.vad.level",
  automaticMicEnable: "settings.audio.microphone.auto_enable",
  reactivatePreviousTarget: "settings.audio.microphone.reactivate_previous_target",
  automaticGainControl: "settings.audio.processing.gain",
  denoise: "settings.audio.processing.denoise",
  denoiserLevel: "settings.audio.processing.denoise.level",
  typingSuppression: "settings.audio.processing.typing",
  echoCancellation: "settings.audio.processing.echo_reduction",
  echoReductionLevel: "settings.audio.processing.echo_reduction.level",
  comfortNoise: "settings.audio.processing.comfort_noise",
  comfortNoiseLevel: "settings.audio.processing.comfort_noise.level",
  opusFecSend: "settings.dev.loss_resilience.opus_fec_send",
  opusFecRecovery: "settings.dev.loss_resilience.opus_fec_recovery",
  opusDeepPlc: "settings.dev.loss_resilience.opus_deep_plc",
  adaptiveJitterDepth: "settings.dev.loss_resilience.adaptive_jitter_depth",
});

export const AUDIO_SETTING_DEFAULTS = Object.freeze({
  [AUDIO_SETTING_KEYS.captureDevice]: "",
  [AUDIO_SETTING_KEYS.playbackDevice]: "",
  [AUDIO_SETTING_KEYS.pushToTalk]: false,
  [AUDIO_SETTING_KEYS.pttReleaseDelay]: 300,
  [AUDIO_SETTING_KEYS.vadEnabled]: true,
  [AUDIO_SETTING_KEYS.vadMode]: "automatic",
  [AUDIO_SETTING_KEYS.vadLevel]: -30,
  [AUDIO_SETTING_KEYS.automaticMicEnable]: false,
  [AUDIO_SETTING_KEYS.reactivatePreviousTarget]: true,
  [AUDIO_SETTING_KEYS.automaticGainControl]: true,
  [AUDIO_SETTING_KEYS.denoise]: false,
  [AUDIO_SETTING_KEYS.denoiserLevel]: 1,
  [AUDIO_SETTING_KEYS.typingSuppression]: false,
  [AUDIO_SETTING_KEYS.echoCancellation]: false,
  [AUDIO_SETTING_KEYS.echoReductionLevel]: 0,
  [AUDIO_SETTING_KEYS.comfortNoise]: false,
  [AUDIO_SETTING_KEYS.comfortNoiseLevel]: -60,
  [AUDIO_SETTING_KEYS.opusFecSend]: true,
  [AUDIO_SETTING_KEYS.opusFecRecovery]: true,
  [AUDIO_SETTING_KEYS.opusDeepPlc]: true,
  [AUDIO_SETTING_KEYS.adaptiveJitterDepth]: true,
});

const INPUT_DEFAULTS = Object.freeze({
  ptt: Object.freeze({
    active: false,
    releaseDelay: Object.freeze({
      active: false,
      ms: 300,
    }),
  }),
  vadEnabled: true,
  vadMode: "automatic",
  vadLevel: -30,
  automaticMicEnable: false,
  reactivatePreviousTarget: true,
  automaticGainControl: true,
  denoise: false,
  denoiserLevel: 1,
  typingSuppression: false,
  opusFecSend: true,
  opusFecRecovery: true,
  opusDeepPlc: true,
  adaptiveJitterDepth: true,
});

const STORED_INPUT_DEFAULTS = Object.freeze({
  ...INPUT_DEFAULTS,
  denoise: true,
});

const OUTPUT_DEFAULTS = Object.freeze({
  automaticGainControl: true,
  echoCancellation: false,
  echoReductionLevel: 0,
  comfortNoise: false,
  comfortNoiseLevel: -60,
});

const FLOW_FIELDS = Object.freeze({
  [AUDIO_FLOW.input]: Object.freeze(Object.keys(INPUT_DEFAULTS)),
  [AUDIO_FLOW.output]: Object.freeze(Object.keys(OUTPUT_DEFAULTS)),
});

const FIELD_RULES = Object.freeze({
  ptt: Object.freeze({ type: "ptt" }),
  vadEnabled: Object.freeze({ type: "boolean" }),
  vadMode: Object.freeze({ type: "enum", values: Object.freeze(["automatic", "volume_gate", "hybrid"]) }),
  vadLevel: Object.freeze({ type: "number", min: -50, max: 50, integer: true }),
  automaticMicEnable: Object.freeze({ type: "boolean" }),
  reactivatePreviousTarget: Object.freeze({ type: "boolean" }),
  automaticGainControl: Object.freeze({ type: "boolean" }),
  denoise: Object.freeze({ type: "boolean" }),
  denoiserLevel: Object.freeze({ type: "number", min: 0, max: 3, integer: true }),
  typingSuppression: Object.freeze({ type: "boolean" }),
  echoCancellation: Object.freeze({ type: "boolean" }),
  echoReductionLevel: Object.freeze({ type: "number", min: -40, max: 0, integer: true }),
  comfortNoise: Object.freeze({ type: "boolean" }),
  comfortNoiseLevel: Object.freeze({ type: "number", min: -97, max: -23, integer: true }),
  opusFecSend: Object.freeze({ type: "boolean" }),
  opusFecRecovery: Object.freeze({ type: "boolean" }),
  opusDeepPlc: Object.freeze({ type: "boolean" }),
  adaptiveJitterDepth: Object.freeze({ type: "boolean" }),
});

const FIELD_SETTING_KEYS = Object.freeze({
  vadEnabled: AUDIO_SETTING_KEYS.vadEnabled,
  vadMode: AUDIO_SETTING_KEYS.vadMode,
  vadLevel: AUDIO_SETTING_KEYS.vadLevel,
  automaticMicEnable: AUDIO_SETTING_KEYS.automaticMicEnable,
  reactivatePreviousTarget: AUDIO_SETTING_KEYS.reactivatePreviousTarget,
  automaticGainControl: AUDIO_SETTING_KEYS.automaticGainControl,
  denoise: AUDIO_SETTING_KEYS.denoise,
  denoiserLevel: AUDIO_SETTING_KEYS.denoiserLevel,
  typingSuppression: AUDIO_SETTING_KEYS.typingSuppression,
  echoCancellation: AUDIO_SETTING_KEYS.echoCancellation,
  echoReductionLevel: AUDIO_SETTING_KEYS.echoReductionLevel,
  comfortNoise: AUDIO_SETTING_KEYS.comfortNoise,
  comfortNoiseLevel: AUDIO_SETTING_KEYS.comfortNoiseLevel,
  opusFecSend: AUDIO_SETTING_KEYS.opusFecSend,
  opusFecRecovery: AUDIO_SETTING_KEYS.opusFecRecovery,
  opusDeepPlc: AUDIO_SETTING_KEYS.opusDeepPlc,
  adaptiveJitterDepth: AUDIO_SETTING_KEYS.adaptiveJitterDepth,
});

const SETTING_KEY_TARGETS = Object.freeze({
  [AUDIO_SETTING_KEYS.captureDevice]: Object.freeze({ flow: AUDIO_FLOW.input, device: true }),
  [AUDIO_SETTING_KEYS.playbackDevice]: Object.freeze({ flow: AUDIO_FLOW.output, device: true }),
  [AUDIO_SETTING_KEYS.pushToTalk]: Object.freeze({
    flow: AUDIO_FLOW.input,
    ptt: "active",
  }),
  [AUDIO_SETTING_KEYS.pttReleaseDelay]: Object.freeze({
    flow: AUDIO_FLOW.input,
    ptt: "releaseDelay",
  }),
  [AUDIO_SETTING_KEYS.vadEnabled]: Object.freeze({ flow: AUDIO_FLOW.input, field: "vadEnabled" }),
  [AUDIO_SETTING_KEYS.vadMode]: Object.freeze({ flow: AUDIO_FLOW.input, field: "vadMode" }),
  [AUDIO_SETTING_KEYS.vadLevel]: Object.freeze({ flow: AUDIO_FLOW.input, field: "vadLevel" }),
  [AUDIO_SETTING_KEYS.automaticMicEnable]: Object.freeze({
    flow: AUDIO_FLOW.input,
    field: "automaticMicEnable",
  }),
  [AUDIO_SETTING_KEYS.reactivatePreviousTarget]: Object.freeze({
    flow: AUDIO_FLOW.input,
    field: "reactivatePreviousTarget",
  }),
  [AUDIO_SETTING_KEYS.automaticGainControl]: Object.freeze({
    flow: AUDIO_FLOW.output,
    field: "automaticGainControl",
  }),
  [AUDIO_SETTING_KEYS.denoise]: Object.freeze({ flow: AUDIO_FLOW.input, field: "denoise" }),
  [AUDIO_SETTING_KEYS.denoiserLevel]: Object.freeze({ flow: AUDIO_FLOW.input, field: "denoiserLevel" }),
  [AUDIO_SETTING_KEYS.typingSuppression]: Object.freeze({
    flow: AUDIO_FLOW.input,
    field: "typingSuppression",
  }),
  [AUDIO_SETTING_KEYS.echoCancellation]: Object.freeze({
    flow: AUDIO_FLOW.output,
    field: "echoCancellation",
  }),
  [AUDIO_SETTING_KEYS.echoReductionLevel]: Object.freeze({
    flow: AUDIO_FLOW.output,
    field: "echoReductionLevel",
  }),
  [AUDIO_SETTING_KEYS.comfortNoise]: Object.freeze({
    flow: AUDIO_FLOW.output,
    field: "comfortNoise",
  }),
  [AUDIO_SETTING_KEYS.comfortNoiseLevel]: Object.freeze({
    flow: AUDIO_FLOW.output,
    field: "comfortNoiseLevel",
  }),
  [AUDIO_SETTING_KEYS.opusFecSend]: Object.freeze({
    flow: AUDIO_FLOW.input,
    field: "opusFecSend",
  }),
  [AUDIO_SETTING_KEYS.opusFecRecovery]: Object.freeze({
    flow: AUDIO_FLOW.input,
    field: "opusFecRecovery",
  }),
  [AUDIO_SETTING_KEYS.opusDeepPlc]: Object.freeze({
    flow: AUDIO_FLOW.input,
    field: "opusDeepPlc",
  }),
  [AUDIO_SETTING_KEYS.adaptiveJitterDepth]: Object.freeze({
    flow: AUDIO_FLOW.input,
    field: "adaptiveJitterDepth",
  }),
});

const LEGACY_ALIASES = Object.freeze({
  vadLevelDb: "vadLevel",
  noiseSuppression: "denoise",
  agc: "automaticGainControl",
  aec: "echoCancellation",
  echoReduction: "echoCancellation",
  comfortLevel: "comfortNoiseLevel",
});

const INVALID = Symbol("invalid audio setting");

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function own(source, key) {
  return isPlainObject(source) && Object.prototype.hasOwnProperty.call(source, key);
}

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
}

function normalizeDeviceId(value) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string" && typeof value !== "number") return "";
  const normalized = String(value).trim();
  return ["null", "undefined", "browser_default"].includes(normalized) ? "" : normalized;
}

function normalizeMode(value) {
  if (typeof value !== "string") return DEFAULT_AUDIO_MODE;
  const normalized = value.trim();
  return normalized || DEFAULT_AUDIO_MODE;
}

function normalizeBoolean(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  if (value === 1) return true;
  if (value === 0) return false;
  return INVALID;
}

function normalizeNumber(value, rule) {
  if (value === null || value === undefined || value === "" || Array.isArray(value)) return INVALID;
  if (typeof value !== "number" && typeof value !== "string") return INVALID;
  const number = Number(value);
  if (!Number.isFinite(number)) return INVALID;
  if (rule.integer && !Number.isInteger(number)) return INVALID;
  if (number < rule.min || number > rule.max) return INVALID;
  return number;
}

function normalizePttReleaseDelay(value, fallback) {
  const current = isPlainObject(fallback) ? fallback : {};
  const fallbackMs = Number.isInteger(current.ms) ? current.ms : 300;
  if (typeof value === "number" || typeof value === "string") {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 5000 || !Number.isInteger(number)) {
      return INVALID;
    }
    return {
      active: number !== 0,
      ms: number === 0 ? fallbackMs : number,
    };
  }
  if (!isPlainObject(value)) return INVALID;
  const active = normalizeBoolean(value.active);
  const ms = normalizeNumber(value.ms, { min: 0, max: 5000, integer: true });
  if (active === INVALID || ms === INVALID || ms === 0) return INVALID;
  return { active, ms };
}

function normalizePtt(value, fallback) {
  const current = isPlainObject(fallback) ? fallback : {};
  const source = isPlainObject(value) ? value : {};
  const active = normalizeBoolean(source.active);
  const releaseDelay = normalizePttReleaseDelay(
    source.releaseDelay,
    current.releaseDelay,
  );
  if (active === INVALID || releaseDelay === INVALID) return INVALID;
  return {
    active,
    releaseDelay,
  };
}

function normalizeField(field, value) {
  const rule = FIELD_RULES[field];
  if (!rule) return INVALID;
  if (rule.type === "boolean") return normalizeBoolean(value);
  if (rule.type === "number") return normalizeNumber(value, rule);
  if (rule.type === "ptt") return normalizePtt(value);
  if (rule.type === "enum") {
    return typeof value === "string" && rule.values.includes(value) ? value : INVALID;
  }
  return INVALID;
}

function assertFlow(flow) {
  if (flow !== AUDIO_FLOW.input && flow !== AUDIO_FLOW.output) {
    throw new TypeError(`Unknown audio flow: ${String(flow)}`);
  }
  return flow;
}

function profileKey(deviceId, mode) {
  return JSON.stringify([normalizeDeviceId(deviceId), normalizeMode(mode)]);
}

export function createDefaultAudioProfile(flow) {
  const normalizedFlow = assertFlow(flow);
  return {
    ...(normalizedFlow === AUDIO_FLOW.input ? INPUT_DEFAULTS : OUTPUT_DEFAULTS),
  };
}

function createStoredAudioProfile(flow) {
  const normalizedFlow = assertFlow(flow);
  return {
    ...(normalizedFlow === AUDIO_FLOW.input ? STORED_INPUT_DEFAULTS : OUTPUT_DEFAULTS),
  };
}

function normalizeAudioProfile(flow, source) {
  const normalizedFlow = assertFlow(flow);
  const defaults = isPlainObject(source)
    ? createStoredAudioProfile(normalizedFlow)
    : createDefaultAudioProfile(normalizedFlow);
  if (!isPlainObject(source)) return defaults;
  const profile = { ...defaults };
  for (const field of FLOW_FIELDS[normalizedFlow]) {
    if (!own(source, field)) continue;
    const normalized = field === "ptt"
      ? normalizePtt(source[field], defaults.ptt)
      : normalizeField(field, source[field]);
    if (normalized !== INVALID) profile[field] = normalized;
  }
  return profile;
}

function profileToRecord(flow, deviceId, mode, settings) {
  return {
    deviceId: normalizeDeviceId(deviceId),
    mode: normalizeMode(mode),
    settings: normalizeAudioProfile(flow, settings),
  };
}

function normalizeProfileRecords(flow, records, requiredTarget, activeDeviceId) {
  const normalizedFlow = assertFlow(flow);
  const byKey = new Map();
  const source = Array.isArray(records) ? records : [];
  // Older clients stored two spellings for the default device. Prefer the
  // selected spelling when both profiles exist, regardless of record order.
  const preferredId = activeDeviceId === "browser_default" ? "browser_default" : "";
  const preferred = new Set();
  for (const record of source) {
    if (!isPlainObject(record)) continue;
    const deviceId = normalizeDeviceId(record.deviceId);
    const mode = normalizeMode(record.mode);
    const key = profileKey(deviceId, mode);
    if (deviceId === "") {
      if (record.deviceId === preferredId) preferred.add(key);
      else if (preferred.has(key)) continue;
    }
    byKey.set(key, profileToRecord(
      normalizedFlow,
      deviceId,
      mode,
      isPlainObject(record.settings) ? record.settings : record.values,
    ));
  }
  const requiredKey = profileKey(requiredTarget.deviceId, requiredTarget.mode);
  if (!byKey.has(requiredKey)) {
    byKey.set(requiredKey, profileToRecord(
      normalizedFlow,
      requiredTarget.deviceId,
      requiredTarget.mode,
      undefined,
    ));
  }
  return [...byKey.values()];
}

function activeTarget(value, fallback) {
  const source = isPlainObject(value) ? value : {};
  return {
    deviceId: own(source, "deviceId")
      ? normalizeDeviceId(source.deviceId)
      : normalizeDeviceId(fallback?.deviceId),
    mode: own(source, "mode")
      ? normalizeMode(source.mode)
      : normalizeMode(fallback?.mode),
  };
}

function stateOptions(options) {
  const source = isPlainObject(options) ? options : {};
  return {
    mode: normalizeMode(source.mode),
    inputDeviceId: normalizeDeviceId(source.inputDeviceId),
    outputDeviceId: normalizeDeviceId(source.outputDeviceId),
    inputMode: normalizeMode(source.inputMode ?? source.mode),
    outputMode: normalizeMode(source.outputMode ?? source.mode),
  };
}

function createStateFromProfiles(inputProfile, outputProfile, options = {}) {
  const resolved = stateOptions(options);
  return {
    schema: AUDIO_SETTINGS_SCHEMA,
    version: AUDIO_SETTINGS_SCHEMA_VERSION,
    active: {
      input: { deviceId: resolved.inputDeviceId, mode: resolved.inputMode },
      output: { deviceId: resolved.outputDeviceId, mode: resolved.outputMode },
    },
    profiles: {
      input: [profileToRecord(
        AUDIO_FLOW.input,
        resolved.inputDeviceId,
        resolved.inputMode,
        inputProfile,
      )],
      output: [profileToRecord(
        AUDIO_FLOW.output,
        resolved.outputDeviceId,
        resolved.outputMode,
        outputProfile,
      )],
    },
  };
}

export function createAudioSettingsState(options = {}) {
  return createStateFromProfiles(
    createDefaultAudioProfile(AUDIO_FLOW.input),
    createDefaultAudioProfile(AUDIO_FLOW.output),
    options,
  );
}

function legacyValue(source, field) {
  if (own(source, field)) return source[field];
  const settingKey = FIELD_SETTING_KEYS[field];
  if (settingKey && own(source, settingKey)) return source[settingKey];
  for (const [alias, target] of Object.entries(LEGACY_ALIASES)) {
    if (target === field && own(source, alias)) return source[alias];
  }
  return undefined;
}

function profileFromLegacy(flow, source) {
  const hasStoredSource = isPlainObject(source) && Object.keys(source).length > 0;
  const defaults = hasStoredSource
    ? createStoredAudioProfile(flow)
    : createDefaultAudioProfile(flow);
  if (!isPlainObject(source)) return defaults;
  const profile = { ...defaults };
  for (const field of FLOW_FIELDS[flow]) {
    if (field === "ptt") {
      const ptt = isPlainObject(source.ptt)
        ? {
          active: source.ptt.active,
          releaseDelay: source.ptt.releaseDelay,
        }
        : {
          active: legacyValue(source, "pushToTalk"),
          releaseDelay: legacyValue(source, "pttReleaseDelay"),
        };
      const normalizedPtt = normalizePtt(ptt, defaults.ptt);
      if (normalizedPtt !== INVALID) profile.ptt = normalizedPtt;
      continue;
    }
    const value = legacyValue(source, field);
    if (value === undefined) continue;
    const normalized = normalizeField(field, value);
    if (normalized !== INVALID) profile[field] = normalized;
  }
  return profile;
}

function parseStorageObject(value) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function migrateLegacyAudioSettings(value, options = {}) {
  const legacy = parseStorageObject(value);
  const source = isPlainObject(legacy) ? legacy : {};
  const resolved = stateOptions(options);
  const inputSource = isPlainObject(source.input) ? { ...source, ...source.input } : source;
  const outputSource = isPlainObject(source.output) ? { ...source, ...source.output } : source;
  const inputDeviceId = resolved.inputDeviceId ||
    normalizeDeviceId(source.captureDevice ?? source[AUDIO_SETTING_KEYS.captureDevice]);
  const outputDeviceId = resolved.outputDeviceId ||
    normalizeDeviceId(source.playbackDevice ?? source[AUDIO_SETTING_KEYS.playbackDevice]);
  return createStateFromProfiles(
    profileFromLegacy(AUDIO_FLOW.input, inputSource),
    profileFromLegacy(AUDIO_FLOW.output, outputSource),
    {
      inputDeviceId,
      outputDeviceId,
      inputMode: resolved.inputMode,
      outputMode: resolved.outputMode,
      mode: resolved.mode,
    },
  );
}

export function normalizeAudioSettingsState(value, options = {}) {
  const source = isPlainObject(value) ? value : {};
  const resolved = stateOptions(options);
  const inputFallback = {
    deviceId: resolved.inputDeviceId ||
      normalizeDeviceId(source.active?.input?.deviceId) ||
      normalizeDeviceId(source.captureDevice),
    mode: resolved.inputMode || normalizeMode(source.active?.input?.mode),
  };
  const outputFallback = {
    deviceId: resolved.outputDeviceId ||
      normalizeDeviceId(source.active?.output?.deviceId) ||
      normalizeDeviceId(source.playbackDevice),
    mode: resolved.outputMode || normalizeMode(source.active?.output?.mode),
  };
  return {
    schema: AUDIO_SETTINGS_SCHEMA,
    version: AUDIO_SETTINGS_SCHEMA_VERSION,
    active: {
      input: activeTarget(source.active?.input, inputFallback),
      output: activeTarget(source.active?.output, outputFallback),
    },
    profiles: {
      input: normalizeProfileRecords(AUDIO_FLOW.input, source.profiles?.input, inputFallback, source.active?.input?.deviceId),
      output: normalizeProfileRecords(AUDIO_FLOW.output, source.profiles?.output, outputFallback, source.active?.output?.deviceId),
    },
  };
}

function isAudioSettingsState(value) {
  return isPlainObject(value) &&
    (value.schema === AUDIO_SETTINGS_SCHEMA || (
      isPlainObject(value.active) &&
      isPlainObject(value.profiles) &&
      (Array.isArray(value.profiles.input) || Array.isArray(value.profiles.output))
    ));
}

function targetForFlow(flow, currentTarget, target) {
  const source = isPlainObject(target) ? target : {};
  return {
    deviceId: own(source, "deviceId")
      ? normalizeDeviceId(source.deviceId)
      : currentTarget.deviceId,
    mode: own(source, "mode") ? normalizeMode(source.mode) : currentTarget.mode,
  };
}

function populateProfileMaps(state) {
  const maps = {
    [AUDIO_FLOW.input]: new Map(),
    [AUDIO_FLOW.output]: new Map(),
  };
  for (const flow of [AUDIO_FLOW.input, AUDIO_FLOW.output]) {
    for (const record of state.profiles[flow]) {
      maps[flow].set(
        profileKey(record.deviceId, record.mode),
        normalizeAudioProfile(flow, record.settings),
      );
    }
  }
  return maps;
}

export class AudioSettingsModel {
  #profiles;
  #active;
  #current;

  constructor(value = null, options = {}) {
    const state = isAudioSettingsState(value)
      ? normalizeAudioSettingsState(value, options)
      : migrateLegacyAudioSettings(value, options);
    this.#profiles = populateProfileMaps(state);
    this.#active = clone(state.active);
    this.#current = {
      [AUDIO_FLOW.input]: this.#loadCurrent(AUDIO_FLOW.input),
      [AUDIO_FLOW.output]: this.#loadCurrent(AUDIO_FLOW.output),
    };
  }

  static fromStorage(raw, options = {}) {
    return new AudioSettingsModel(parseStorageObject(raw), options);
  }

  #loadCurrent(flow) {
    const target = this.#active[flow];
    const key = profileKey(target.deviceId, target.mode);
    const profile = this.#profiles[flow].get(key) ?? createDefaultAudioProfile(flow);
    this.#profiles[flow].set(key, clone(profile));
    return clone(profile);
  }

  #persistCurrent(flow) {
    const target = this.#active[flow];
    this.#profiles[flow].set(
      profileKey(target.deviceId, target.mode),
      clone(this.#current[flow]),
    );
  }

  activeTarget(flow) {
    return clone(this.#active[assertFlow(flow)]);
  }

  profile(flow, target) {
    const normalizedFlow = assertFlow(flow);
    if (!target) return clone(this.#current[normalizedFlow]);
    const resolvedTarget = targetForFlow(
      normalizedFlow,
      this.#active[normalizedFlow],
      target,
    );
    return clone(
      this.#profiles[normalizedFlow].get(
        profileKey(resolvedTarget.deviceId, resolvedTarget.mode),
      ) ?? createDefaultAudioProfile(normalizedFlow),
    );
  }

  patchProfile(flow, values, target) {
    const normalizedFlow = assertFlow(flow);
    if (!isPlainObject(values)) return this;
    const resolvedTarget = targetForFlow(
      normalizedFlow,
      this.#active[normalizedFlow],
      target,
    );
    const key = profileKey(resolvedTarget.deviceId, resolvedTarget.mode);
    const base = this.#profiles[normalizedFlow].get(key) ??
      createDefaultAudioProfile(normalizedFlow);
    const next = normalizeAudioProfile(normalizedFlow, { ...base, ...values });
    this.#profiles[normalizedFlow].set(key, clone(next));
    if (
      resolvedTarget.deviceId === this.#active[normalizedFlow].deviceId &&
      resolvedTarget.mode === this.#active[normalizedFlow].mode
    ) {
      this.#current[normalizedFlow] = clone(next);
    }
    return this;
  }

  switchDevice(flow, deviceId, mode) {
    if (flow === AUDIO_FLOW.input) {
      const key = profileKey(deviceId, mode ?? this.#active.input.mode);
      if (!this.#profiles.input.has(key) && this.#current.input.ptt.active) {
        const profile = createDefaultAudioProfile(flow);
        this.#profiles.input.set(key, { ...profile, ptt: clone(this.#current.input.ptt) });
      }
    }
    return this.#switchTarget(flow, { deviceId, mode });
  }

  switchMode(flow, mode) {
    return this.#switchTarget(flow, { mode });
  }

  #switchTarget(flow, patch) {
    const normalizedFlow = assertFlow(flow);
    this.#persistCurrent(normalizedFlow);
    const next = targetForFlow(
      normalizedFlow,
      this.#active[normalizedFlow],
      patch,
    );
    this.#active[normalizedFlow] = next;
    this.#current[normalizedFlow] = this.#loadCurrent(normalizedFlow);
    return this;
  }

  getSettingValue(settingKey, target) {
    const descriptor = SETTING_KEY_TARGETS[settingKey];
    if (!descriptor) return undefined;
    const flow = descriptor.flow;
    if (descriptor.device) {
      return targetForFlow(flow, this.#active[flow], target).deviceId;
    }
    const profile = this.profile(flow, target);
    if (descriptor.ptt === "active") return profile.ptt.active;
    if (descriptor.ptt === "releaseDelay") {
      return profile.ptt.releaseDelay.active ? profile.ptt.releaseDelay.ms : 0;
    }
    return profile[descriptor.field];
  }

  setSettingValue(settingKey, value, target) {
    const descriptor = SETTING_KEY_TARGETS[settingKey];
    if (!descriptor) return false;
    if (descriptor.device) {
      const resolvedTarget = targetForFlow(
        descriptor.flow,
        this.#active[descriptor.flow],
        target,
      );
      this.switchDevice(descriptor.flow, normalizeDeviceId(value), resolvedTarget.mode);
      return true;
    }
    if (descriptor.ptt) {
      const current = this.profile(descriptor.flow, target).ptt;
      let nextPtt;
      if (descriptor.ptt === "active") {
        const active = normalizeBoolean(value);
        if (active === INVALID) return false;
        nextPtt = {
          ...current,
          active,
        };
      } else {
        const releaseDelay = normalizePttReleaseDelay(value, current.releaseDelay);
        if (releaseDelay === INVALID) return false;
        nextPtt = {
          ...current,
          releaseDelay,
        };
      }
      this.patchProfile(descriptor.flow, { ptt: nextPtt }, target);
      return true;
    }
    const normalized = normalizeField(descriptor.field, value);
    if (normalized === INVALID) return false;
    this.patchProfile(
      descriptor.flow,
      { [descriptor.field]: normalized },
      target,
    );
    return true;
  }

  toSettingValues(flowOrTarget) {
    const onlyFlow = typeof flowOrTarget === "string" ? assertFlow(flowOrTarget) : null;
    const target = isPlainObject(flowOrTarget) ? flowOrTarget : undefined;
    const flows = onlyFlow ? [onlyFlow] : [AUDIO_FLOW.input, AUDIO_FLOW.output];
    const values = {};
    if (!onlyFlow) {
      values[AUDIO_SETTING_KEYS.captureDevice] = this.#active[AUDIO_FLOW.input].deviceId;
      values[AUDIO_SETTING_KEYS.playbackDevice] = this.#active[AUDIO_FLOW.output].deviceId;
    }
    for (const flow of flows) {
      const profile = this.profile(flow, target);
      for (const field of FLOW_FIELDS[flow]) {
        if (field === "ptt") {
          values[AUDIO_SETTING_KEYS.pushToTalk] = profile.ptt.active;
          values[AUDIO_SETTING_KEYS.pttReleaseDelay] =
            profile.ptt.releaseDelay.active ? profile.ptt.releaseDelay.ms : 0;
          continue;
        }
        const settingKey = FIELD_SETTING_KEYS[field];
        if (!settingKey) continue;
        values[settingKey] = profile[field];
      }
    }
    return values;
  }

  snapshot() {
    for (const flow of [AUDIO_FLOW.input, AUDIO_FLOW.output]) {
      this.#persistCurrent(flow);
    }
    return {
      schema: AUDIO_SETTINGS_SCHEMA,
      version: AUDIO_SETTINGS_SCHEMA_VERSION,
      active: clone(this.#active),
      profiles: {
        input: [...this.#profiles[AUDIO_FLOW.input].entries()]
          .map(([key, settings]) => {
            const [deviceId, mode] = JSON.parse(key);
            return {
              deviceId,
              mode,
              settings: clone(settings),
            };
          }),
        output: [...this.#profiles[AUDIO_FLOW.output].entries()]
          .map(([key, settings]) => {
            const [deviceId, mode] = JSON.parse(key);
            return {
              deviceId,
              mode,
              settings: clone(settings),
            };
          }),
      },
    };
  }
}

export default AudioSettingsModel;
