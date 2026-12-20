import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  AUDIO_SETTING_DEFAULTS,
  AUDIO_SETTING_KEYS,
} from "../public/js/audio-settings-model.js";
import {
  SETTING_KEYS,
  SETTINGS_DEFAULTS,
} from "../public/js/settings.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [settingsSource, mainSource, nativeEnglishLocale] = await Promise.all([
  readFile(path.join(repoRoot, "public/js/settings.js"), "utf8"),
  readFile(path.join(repoRoot, "public/js/main.js"), "utf8"),
  readFile(path.join(repoRoot, "public/locales/en.json"), "utf8").then(JSON.parse),
]);

const RESILIENCE_SETTINGS = [
  {
    name: "opusFecSend",
    key: "settings.dev.loss_resilience.opus_fec_send",
    infoKey: "settings.dev.loss_resilience.opus_fec_send.info",
  },
  {
    name: "opusFecRecovery",
    key: "settings.dev.loss_resilience.opus_fec_recovery",
    infoKey: "settings.dev.loss_resilience.opus_fec_recovery.info",
  },
  {
    name: "opusDeepPlc",
    key: "settings.dev.loss_resilience.opus_deep_plc",
    infoKey: "settings.dev.loss_resilience.opus_deep_plc.info",
  },
  {
    name: "adaptiveJitterDepth",
    key: "settings.dev.loss_resilience.adaptive_jitter_depth",
    infoKey: "settings.dev.loss_resilience.adaptive_jitter_depth.info",
  },
];

function sourceBlock(startMarker, endMarker) {
  const start = settingsSource.indexOf(startMarker);
  assert.ok(start >= 0, `missing start marker: ${startMarker}`);
  const end = settingsSource.indexOf(endMarker, start);
  assert.ok(end > start, `missing end marker: ${endMarker}`);
  return settingsSource.slice(start, end);
}

test("loss resilience settings use the native TS6 locale keys and default on", () => {
  for (const { name, key, infoKey } of RESILIENCE_SETTINGS) {
    assert.equal(SETTING_KEYS[name], key);
    assert.equal(AUDIO_SETTING_KEYS[name], key);
    assert.equal(SETTINGS_DEFAULTS[key], true);
    assert.equal(AUDIO_SETTING_DEFAULTS[key], true);
    assert.equal(typeof nativeEnglishLocale[infoKey], "string");
  }
  assert.equal(
    nativeEnglishLocale["settings.dev.loss_resilience.title"],
    "Voice loss resilience (diagnostics)",
  );
  assert.equal(typeof nativeEnglishLocale["settings.dev.loss_resilience.info"], "string");
});

test("loss resilience keys are persisted and normalized like other audio switches", () => {
  const persisted = sourceBlock(
    "const PERSISTED_AUDIO_SETTING_KEYS = new Set([",
    "]);",
  );
  const normalized = sourceBlock(
    "function normalizedPreferences() {",
    "function managedValues(",
  );

  for (const { name } of RESILIENCE_SETTINGS) {
    assert.match(persisted, new RegExp(`SETTING_KEYS\\.${name},`));
    assert.match(
      normalized,
      new RegExp(
        `\\[SETTING_KEYS\\.${name}\\]: normalizeBoolean\\(\\s*` +
          `merged\\[SETTING_KEYS\\.${name}\\], SETTINGS_DEFAULTS\\[SETTING_KEYS\\.${name}\\]\\)`,
      ),
    );
  }
});

test("audio settings expose all four native resilience switches including Deep PLC", () => {
  const section = sourceBlock(
    "function audioLossResilienceSection() {",
    "function audioFlowItem(",
  );

  assert.match(section, /data-audio-loss-resilience/);
  assert.match(section, /data-copy="lossResilience"/);
  assert.match(section, /data-copy="lossResilienceInfo"/);
  for (const { name } of RESILIENCE_SETTINGS) {
    assert.match(
      section,
      new RegExp(`toggleSetting\\(SETTING_KEYS\\.${name}, "${name}",`),
    );
    assert.match(
      section,
      new RegExp(`"${name}Info", "${name}Info"\\)`),
    );
    assert.ok(settingsSource.includes(`[SETTING_KEYS.${name}]: true,`));
  }
  assert.match(settingsSource, /audioLossResilienceSection\(\) \+/);
  assert.match(section, /toggleSetting\(SETTING_KEYS\.opusDeepPlc, "opusDeepPlc",/);
  assert.ok(settingsSource.includes("Opus 深度 PLC（接收）"));
  assert.ok(settingsSource.includes("Opus deep PLC (receive)"));
});

test("loss resilience labels prefer native locale copy with built-in bilingual fallback", () => {
  const labels = sourceBlock(
    "function labelsForLanguage(language) {",
    "async function ensureNativeLocale(",
  );
  const copy = sourceBlock("const copy = {", "const LANGUAGE_TITLES");

  assert.match(
    labels,
    /lossResilienceInfo: original\["settings\.dev\.loss_resilience\.info"\] \|\| builtIn\.lossResilienceInfo,/,
  );
  for (const { name, key, infoKey } of RESILIENCE_SETTINGS) {
    assert.match(
      labels,
      new RegExp(`${name}: original\\["${key}"\\] \\|\\| builtIn\\.${name},`),
    );
    assert.match(
      labels,
      new RegExp(`${name}Info: original\\["${infoKey}"\\] \\|\\| builtIn\\.${name}Info,`),
    );
  }
  assert.ok(copy.includes("丢包韧性（诊断）"));
  assert.ok(copy.includes("Voice loss resilience (diagnostics)"));
  assert.ok(copy.includes("Opus 带内 FEC（发送）"));
  assert.ok(copy.includes("Opus in-band FEC (send)"));
  assert.ok(copy.includes("Opus FEC 恢复（接收）"));
  assert.ok(copy.includes("Opus FEC recovery (receive)"));
  assert.ok(copy.includes("Opus 深度 PLC（接收）"));
  assert.ok(copy.includes("Opus deep PLC (receive)"));
  assert.ok(copy.includes("自适应抖动缓冲深度（接收）"));
  assert.ok(copy.includes("Adaptive jitter buffer depth (receive)"));
});

test("connection-status loss samples update FEC only after the active target is validated", () => {
  const start = mainSource.indexOf("connectionStatus = setupConnectionStatus({");
  const end = mainSource.indexOf("function selectDefaultDetailItem()", start);
  assert.ok(start >= 0 && end > start, "missing connection status wiring");
  const wiring = mainSource.slice(start, end);
  const readStart = wiring.indexOf("async readSample()");
  const onSampleStart = wiring.indexOf("onSample(report)", readStart);
  assert.ok(readStart >= 0 && onSampleStart > readStart, "missing readSample/onSample wiring");
  const readSample = wiring.slice(readStart, onSampleStart);
  const onSample = wiring.slice(onSampleStart, wiring.indexOf("language:", onSampleStart));

  assert.doesNotMatch(readSample, /voicePacketLossPercent|syncVoiceResilience/);
  assert.match(onSample, /packetLossOutSpeech/);
  assert.match(onSample, /voicePacketLossPercent\s*=/);
  assert.match(onSample, /syncVoiceResilience\(\)/);
});
