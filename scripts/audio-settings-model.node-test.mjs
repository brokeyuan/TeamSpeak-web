import assert from "node:assert/strict";
import test from "node:test";
import {
  AUDIO_FLOW,
  AUDIO_SETTING_KEYS,
  AUDIO_SETTINGS_SCHEMA,
  AudioSettingsModel,
  createAudioSettingsState,
  createDefaultAudioProfile,
  migrateLegacyAudioSettings,
  normalizeAudioSettingsState,
} from "../public/js/audio-settings-model.js";

test("MSI audio defaults are represented for both DSP flows", () => {
  assert.deepEqual(createDefaultAudioProfile(AUDIO_FLOW.input), {
    ptt: {
      active: false,
      releaseDelay: {
        active: false,
        ms: 300,
      },
    },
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
  assert.deepEqual(createDefaultAudioProfile(AUDIO_FLOW.output), {
    automaticGainControl: true,
    echoCancellation: false,
    echoReductionLevel: 0,
    comfortNoise: false,
    comfortNoiseLevel: -60,
  });
});

test("setting-key API is compatible with the repository SETTING_KEYS strings", () => {
  assert.equal(AUDIO_SETTING_KEYS.captureDevice, "settings.audio.capture_device");
  assert.equal(AUDIO_SETTING_KEYS.vadMode, "settings.audio.vad.mode");
  assert.equal(
    AUDIO_SETTING_KEYS.denoiserLevel,
    "settings.audio.processing.denoise.level",
  );
  assert.equal(
    AUDIO_SETTING_KEYS.comfortNoiseLevel,
    "settings.audio.processing.comfort_noise.level",
  );
  assert.equal(
    AUDIO_SETTING_KEYS.automaticMicEnable,
    "settings.audio.microphone.auto_enable",
  );
  assert.equal(
    AUDIO_SETTING_KEYS.opusFecSend,
    "settings.dev.loss_resilience.opus_fec_send",
  );
  assert.equal(
    AUDIO_SETTING_KEYS.opusFecRecovery,
    "settings.dev.loss_resilience.opus_fec_recovery",
  );
  assert.equal(
    AUDIO_SETTING_KEYS.opusDeepPlc,
    "settings.dev.loss_resilience.opus_deep_plc",
  );
  assert.equal(
    AUDIO_SETTING_KEYS.adaptiveJitterDepth,
    "settings.dev.loss_resilience.adaptive_jitter_depth",
  );

  const model = new AudioSettingsModel();
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoise), false);
  assert.equal(model.setSettingValue(AUDIO_SETTING_KEYS.denoise, true), true);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoise), true);
  assert.equal(
    model.setSettingValue(AUDIO_SETTING_KEYS.denoiserLevel, 3),
    true,
  );
  assert.equal(
    model.getSettingValue(AUDIO_SETTING_KEYS.denoiserLevel),
    3,
  );
});

test("the two stored default device IDs converge on the active profile", () => {
  for (const id of ["", "browser_default"]) {
    const state = new AudioSettingsModel().snapshot();
    state.active.input.deviceId = id;
    const record = state.profiles.input[0];
    record.deviceId = id;
    record.settings.ptt.active = true;
    const other = structuredClone(record);
    other.deviceId = id ? "" : "browser_default";
    other.settings.ptt.active = false;
    state.profiles.input.push(other);
    const restored = new AudioSettingsModel(state);
    assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.captureDevice), "");
    assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.pushToTalk), true);
    assert.equal(restored.snapshot().profiles.input.length, 1);
  }
});

test("new input inherits PTT while a saved device restores its own broadcast mode", () => {
  const model = new AudioSettingsModel();
  model.setSettingValue(AUDIO_SETTING_KEYS.pushToTalk, true);
  model.switchDevice(AUDIO_FLOW.input, "usb");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.pushToTalk), true);
  model.setSettingValue(AUDIO_SETTING_KEYS.pushToTalk, false);
  model.switchDevice(AUDIO_FLOW.input, "browser_default");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.pushToTalk), true);
  model.switchDevice(AUDIO_FLOW.input, "usb");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.pushToTalk), false);
});

test("input devices keep isolated profiles until switched back", () => {
  const model = new AudioSettingsModel(null, { inputDeviceId: "microphone-a" });
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoise), false);
  model.setSettingValue(AUDIO_SETTING_KEYS.denoise, true);
  model.setSettingValue(AUDIO_SETTING_KEYS.denoiserLevel, 3);

  model.switchDevice(AUDIO_FLOW.input, "microphone-b");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoise), false);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoiserLevel), 1);
  model.setSettingValue(AUDIO_SETTING_KEYS.denoiserLevel, 2);

  model.switchDevice(AUDIO_FLOW.input, "microphone-a");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoise), true);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoiserLevel), 3);

  const snapshot = model.snapshot();
  assert.equal(snapshot.profiles.input.length, 2);
  assert.equal(snapshot.active.input.deviceId, "microphone-a");
});

test("output devices keep independent playback DSP settings", () => {
  const model = new AudioSettingsModel(null, { outputDeviceId: "headset" });
  model.setSettingValue(AUDIO_SETTING_KEYS.comfortNoise, true);
  model.setSettingValue(AUDIO_SETTING_KEYS.comfortNoiseLevel, -45);

  model.switchDevice(AUDIO_FLOW.output, "speakers");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.comfortNoise), false);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.comfortNoiseLevel), -60);
  model.setSettingValue(AUDIO_SETTING_KEYS.echoCancellation, true);

  model.switchDevice(AUDIO_FLOW.output, "headset");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.comfortNoise), true);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.comfortNoiseLevel), -45);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.echoCancellation), false);
});

test("device profiles are further isolated by native mode", () => {
  const model = new AudioSettingsModel(null, {
    inputDeviceId: "microphone-a",
    inputMode: "default",
  });
  model.setSettingValue(AUDIO_SETTING_KEYS.denoise, true);
  model.setSettingValue(AUDIO_SETTING_KEYS.typingSuppression, true);

  model.switchMode(AUDIO_FLOW.input, "music");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoise), false);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.typingSuppression), false);

  model.switchMode(AUDIO_FLOW.input, "default");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoise), true);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.typingSuppression), true);

  const snapshot = model.snapshot();
  assert.equal(snapshot.profiles.input.length, 2);
  assert.deepEqual(
    snapshot.profiles.input.map(profile => profile.mode).sort(),
    ["default", "music"],
  );
});

test("legacy flat localStorage data migrates into the active device profiles", () => {
  const migrated = migrateLegacyAudioSettings({
    captureDevice: "legacy-mic",
    playbackDevice: "legacy-speakers",
    vadLevelDb: -24,
    noiseSuppression: false,
    denoiserLevel: "2",
    automaticGainControl: "false",
    echoCancellation: 1,
    comfortNoiseLevel: -48,
  });

  assert.equal(migrated.schema, AUDIO_SETTINGS_SCHEMA);
  assert.equal(migrated.active.input.deviceId, "legacy-mic");
  assert.equal(migrated.active.output.deviceId, "legacy-speakers");
  assert.deepEqual(migrated.profiles.input[0].settings, {
    ptt: {
      active: false,
      releaseDelay: {
        active: false,
        ms: 300,
      },
    },
    vadEnabled: true,
    vadMode: "automatic",
    vadLevel: -24,
    automaticMicEnable: false,
    reactivatePreviousTarget: true,
    automaticGainControl: false,
    denoise: false,
    denoiserLevel: 2,
    typingSuppression: false,
    opusFecSend: true,
    opusFecRecovery: true,
    opusDeepPlc: true,
    adaptiveJitterDepth: true,
  });
  assert.deepEqual(migrated.profiles.output[0].settings, {
    automaticGainControl: false,
    echoCancellation: true,
    echoReductionLevel: 0,
    comfortNoise: false,
    comfortNoiseLevel: -48,
  });
});

test("existing stored profiles keep the native missing-field denoise default", () => {
  const fresh = new AudioSettingsModel();
  assert.equal(fresh.getSettingValue(AUDIO_SETTING_KEYS.denoise), false);

  const legacy = new AudioSettingsModel({
    captureDevice: "legacy-mic",
    denoiserLevel: 2,
  });
  assert.equal(legacy.getSettingValue(AUDIO_SETTING_KEYS.denoise), true);
  assert.equal(legacy.getSettingValue(AUDIO_SETTING_KEYS.denoiserLevel), 2);

  const stored = new AudioSettingsModel({
    schema: AUDIO_SETTINGS_SCHEMA,
    active: {
      input: { deviceId: "stored-mic", mode: "default" },
      output: { deviceId: "", mode: "default" },
    },
    profiles: {
      input: [{
        deviceId: "stored-mic",
        mode: "default",
        settings: {
          automaticGainControl: true,
          denoiserLevel: 1,
        },
      }],
      output: [],
    },
  });
  assert.equal(stored.getSettingValue(AUDIO_SETTING_KEYS.denoise), true);

  const explicitOff = new AudioSettingsModel({
    schema: AUDIO_SETTINGS_SCHEMA,
    active: {
      input: { deviceId: "stored-mic", mode: "default" },
      output: { deviceId: "", mode: "default" },
    },
    profiles: {
      input: [{
        deviceId: "stored-mic",
        mode: "default",
        settings: { denoise: false },
      }],
      output: [],
    },
  });
  assert.equal(explicitOff.getSettingValue(AUDIO_SETTING_KEYS.denoise), false);

  const absent = new AudioSettingsModel({
    schema: AUDIO_SETTINGS_SCHEMA,
    active: {
      input: { deviceId: "new-mic", mode: "default" },
      output: { deviceId: "", mode: "default" },
    },
    profiles: { input: [], output: [] },
  });
  assert.equal(absent.getSettingValue(AUDIO_SETTING_KEYS.denoise), false);
});

test("PTT active state and release delay retain the native nested structure", () => {
  const model = new AudioSettingsModel();
  assert.deepEqual(model.profile(AUDIO_FLOW.input).ptt, {
    active: false,
    releaseDelay: {
      active: false,
      ms: 300,
    },
  });

  assert.equal(
    model.setSettingValue(AUDIO_SETTING_KEYS.pushToTalk, true),
    true,
  );
  assert.equal(
    model.setSettingValue(AUDIO_SETTING_KEYS.pttReleaseDelay, 500),
    true,
  );
  assert.deepEqual(model.profile(AUDIO_FLOW.input).ptt, {
    active: true,
    releaseDelay: {
      active: true,
      ms: 500,
    },
  });
  assert.equal(
    model.getSettingValue(AUDIO_SETTING_KEYS.pttReleaseDelay),
    500,
  );

  assert.equal(
    model.setSettingValue(AUDIO_SETTING_KEYS.pttReleaseDelay, 0),
    true,
  );
  assert.deepEqual(model.profile(AUDIO_FLOW.input).ptt.releaseDelay, {
    active: false,
    ms: 500,
  });
  assert.equal(
    model.getSettingValue(AUDIO_SETTING_KEYS.pttReleaseDelay),
    0,
  );
});

test("microphone activation preferences belong to the input device profile", () => {
  const model = new AudioSettingsModel(null, { inputDeviceId: "microphone-a" });
  model.setSettingValue(AUDIO_SETTING_KEYS.automaticMicEnable, true);
  model.setSettingValue(AUDIO_SETTING_KEYS.reactivatePreviousTarget, false);

  model.switchDevice(AUDIO_FLOW.input, "microphone-b");
  assert.equal(
    model.getSettingValue(AUDIO_SETTING_KEYS.automaticMicEnable),
    false,
  );
  assert.equal(
    model.getSettingValue(AUDIO_SETTING_KEYS.reactivatePreviousTarget),
    true,
  );

  model.switchDevice(AUDIO_FLOW.input, "microphone-a");
  assert.equal(
    model.getSettingValue(AUDIO_SETTING_KEYS.automaticMicEnable),
    true,
  );
  assert.equal(
    model.getSettingValue(AUDIO_SETTING_KEYS.reactivatePreviousTarget),
    false,
  );
});

test("the UI AGC setting is bound to output DSP while hidden input AGC stays internal", () => {
  const model = new AudioSettingsModel();
  assert.equal(
    model.setSettingValue(AUDIO_SETTING_KEYS.automaticGainControl, false),
    true,
  );
  assert.equal(model.profile(AUDIO_FLOW.output).automaticGainControl, false);
  assert.equal(model.profile(AUDIO_FLOW.input).automaticGainControl, true);
  assert.equal(
    model.getSettingValue(AUDIO_SETTING_KEYS.automaticGainControl),
    false,
  );
  assert.equal(
    model.toSettingValues()[AUDIO_SETTING_KEYS.automaticGainControl],
    false,
  );
});

test("legacy full SETTING_KEYS and nested flow records also migrate", () => {
  const model = AudioSettingsModel.fromStorage(JSON.stringify({
    input: {
      [AUDIO_SETTING_KEYS.vadMode]: "hybrid",
      [AUDIO_SETTING_KEYS.vadLevel]: -22,
    },
    output: {
      [AUDIO_SETTING_KEYS.echoCancellation]: true,
      [AUDIO_SETTING_KEYS.echoReductionLevel]: -12,
    },
  }), {
    inputDeviceId: "mic",
    outputDeviceId: "headset",
  });

  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.vadMode), "hybrid");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.vadLevel), -22);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.echoCancellation), true);
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.echoReductionLevel), -12);
});

test("malformed data falls back safely without throwing", () => {
  const model = AudioSettingsModel.fromStorage("{broken json", {
    inputDeviceId: "fallback-mic",
    outputDeviceId: "fallback-output",
  });
  assert.equal(model.activeTarget(AUDIO_FLOW.input).deviceId, "fallback-mic");
  assert.equal(model.getSettingValue(AUDIO_SETTING_KEYS.denoise), false);

  const normalized = normalizeAudioSettingsState({
    schema: AUDIO_SETTINGS_SCHEMA,
    active: {
      input: { deviceId: null, mode: "  " },
      output: { deviceId: 42, mode: "voice" },
    },
    profiles: {
      input: [
        null,
        "bad",
        {
          deviceId: "",
          mode: "default",
          settings: {
            denoise: "not-a-boolean",
            denoiserLevel: 99,
            vadMode: "unsupported",
            unexpected: true,
          },
        },
      ],
      output: [{
        deviceId: "42",
        mode: "voice",
        settings: {
          comfortNoise: "true",
          comfortNoiseLevel: "too-loud",
          echoReductionLevel: -10,
        },
      }],
    },
  });
  const restored = new AudioSettingsModel(normalized);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.denoise), true);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.denoiserLevel), 1);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.vadMode), "automatic");
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.comfortNoise), true);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.comfortNoiseLevel), -60);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.echoReductionLevel), -10);
});

test("state creation and snapshot round-trip preserve profiles", () => {
  const initial = createAudioSettingsState({
    inputDeviceId: "roundtrip-mic",
    outputDeviceId: "roundtrip-output",
    mode: "voice",
  });
  const model = new AudioSettingsModel(initial);
  model.setSettingValue(AUDIO_SETTING_KEYS.typingSuppression, true);
  model.switchDevice(AUDIO_FLOW.output, "secondary-output", "music");

  const restored = new AudioSettingsModel(model.snapshot());
  assert.equal(
    restored.profile(AUDIO_FLOW.input, {
      deviceId: "roundtrip-mic",
      mode: "voice",
    }).typingSuppression,
    true,
  );
  assert.deepEqual(restored.activeTarget(AUDIO_FLOW.output), {
    deviceId: "secondary-output",
    mode: "music",
  });
});

test("loss resilience preferences default on and persist per input profile", () => {
  const resilienceKeys = [
    AUDIO_SETTING_KEYS.opusFecSend,
    AUDIO_SETTING_KEYS.opusFecRecovery,
    AUDIO_SETTING_KEYS.opusDeepPlc,
    AUDIO_SETTING_KEYS.adaptiveJitterDepth,
  ];
  const model = new AudioSettingsModel(null, { inputDeviceId: "microphone-a" });

  for (const key of resilienceKeys) {
    assert.equal(model.getSettingValue(key), true);
    assert.equal(
      model.setSettingValue(key, false),
      true,
    );
    assert.equal(model.getSettingValue(key), false);
  }
  assert.equal(model.profile(AUDIO_FLOW.input).opusFecSend, false);
  assert.equal(model.profile(AUDIO_FLOW.input).opusFecRecovery, false);
  assert.equal(model.profile(AUDIO_FLOW.input).opusDeepPlc, false);
  assert.equal(model.profile(AUDIO_FLOW.input).adaptiveJitterDepth, false);
  assert.equal(Object.hasOwn(model.profile(AUDIO_FLOW.output), "opusFecSend"), false);

  const restored = new AudioSettingsModel(model.snapshot(), {
    inputDeviceId: "microphone-a",
  });
  for (const key of resilienceKeys) {
    assert.equal(restored.getSettingValue(key), false);
  }

  restored.switchDevice(AUDIO_FLOW.input, "microphone-b");
  for (const key of resilienceKeys) {
    assert.equal(restored.getSettingValue(key), true);
  }
  restored.switchDevice(AUDIO_FLOW.input, "microphone-a");
  for (const key of resilienceKeys) {
    assert.equal(restored.getSettingValue(key), false);
  }
});

test("legacy and malformed loss resilience values normalize to native defaults", () => {
  const migrated = migrateLegacyAudioSettings({
    captureDevice: "legacy-mic",
    [AUDIO_SETTING_KEYS.opusFecSend]: "false",
    [AUDIO_SETTING_KEYS.opusFecRecovery]: 0,
    [AUDIO_SETTING_KEYS.opusDeepPlc]: "false",
    [AUDIO_SETTING_KEYS.adaptiveJitterDepth]: "false",
  });
  assert.equal(migrated.profiles.input[0].settings.opusFecSend, false);
  assert.equal(migrated.profiles.input[0].settings.opusFecRecovery, false);
  assert.equal(migrated.profiles.input[0].settings.opusDeepPlc, false);
  assert.equal(migrated.profiles.input[0].settings.adaptiveJitterDepth, false);

  const defaults = migrateLegacyAudioSettings({
    captureDevice: "older-mic",
    denoise: false,
  });
  assert.equal(defaults.profiles.input[0].settings.opusFecSend, true);
  assert.equal(defaults.profiles.input[0].settings.opusFecRecovery, true);
  assert.equal(defaults.profiles.input[0].settings.opusDeepPlc, true);
  assert.equal(defaults.profiles.input[0].settings.adaptiveJitterDepth, true);

  const normalized = normalizeAudioSettingsState({
    profiles: {
      input: [{
        deviceId: "malformed-mic",
        mode: "default",
        settings: {
          opusFecSend: "invalid",
          opusFecRecovery: "false",
          opusDeepPlc: 0,
          adaptiveJitterDepth: 0,
        },
      }],
    },
  }, {
    inputDeviceId: "malformed-mic",
  });
  const restored = new AudioSettingsModel(normalized);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.opusFecSend), true);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.opusFecRecovery), false);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.opusDeepPlc), false);
  assert.equal(restored.getSettingValue(AUDIO_SETTING_KEYS.adaptiveJitterDepth), false);
});
