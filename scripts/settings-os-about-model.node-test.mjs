import assert from "node:assert/strict";
import test from "node:test";

import {
  ABOUT_LATEST_CHANGELOG,
  ABOUT_RUNTIME,
  ABOUT_SOCIAL_LINKS,
  ABOUT_UPDATE_MIN_DURATION_MS,
  formatNativeAboutRuntime,
  formatWebAboutRuntime,
  hideWindowMinimumWidth,
  hideWindowModeFromPreferenceValue,
  hideWindowModeRequiresConfirmation,
  hideWindowPreferenceValueFromMode,
  hideWindowPreferencesFromMode,
  hideWindowPreferencesFromValue,
  updateCheckRemainingDelay,
} from "../public/js/settings-os-about-model.js";

test("About uses the version and build metadata embedded in the bundled MSI", () => {
  assert.deepEqual(ABOUT_RUNTIME, {
    clientVersion: "6.0.0-beta5.1",
    buildNumber: "1793887494",
    buildDate: "2026/11/5 22:04:54",
    chromiumVersion: "151.0.7922.76",
  });
  assert.equal(ABOUT_LATEST_CHANGELOG.version, "6.0.0-beta5.1 - Foundation III");
  assert.equal(ABOUT_LATEST_CHANGELOG.date, "2026/11/5");
  assert.match(ABOUT_LATEST_CHANGELOG.info, /Wayland minimizing/);
  assert.equal(ABOUT_LATEST_CHANGELOG.fixes.length, 13);
  assert.equal(ABOUT_LATEST_CHANGELOG.changes.length, 2);
});

test("hide-window preferences preserve the two native bit flags", () => {
  const cases = [
    ["default", 0, false, false],
    ["minimize", 1, true, false],
    ["this-is-crazy", 2, false, true],
    ["you-did-what", 3, true, true],
  ];

  for (const [mode, value, minimizeToTray, ignoreExitRequest] of cases) {
    assert.equal(hideWindowPreferenceValueFromMode(mode), value);
    assert.deepEqual(
      hideWindowPreferencesFromMode(mode),
      { value, minimizeToTray, ignoreExitRequest },
    );
    assert.equal(hideWindowModeFromPreferenceValue(value), mode);
  }
});

test("hide-window conversion accepts boolean preferences and invalid modes", () => {
  assert.deepEqual(
    hideWindowPreferencesFromValue({ minimizeToTray: true, ignoreExitRequest: true }),
    { value: 3, minimizeToTray: true, ignoreExitRequest: true, mode: "you-did-what" },
  );
  assert.equal(hideWindowModeFromPreferenceValue(99), "you-did-what");
  assert.equal(hideWindowPreferenceValueFromMode("unsupported"), 0);
  assert.equal(hideWindowPreferenceValueFromMode("close"), 2);
  assert.equal(hideWindowPreferenceValueFromMode("both"), 3);
});

test("only close modes require the native warning confirmation", () => {
  assert.equal(hideWindowModeRequiresConfirmation("default"), false);
  assert.equal(hideWindowModeRequiresConfirmation("minimize"), false);
  assert.equal(hideWindowModeRequiresConfirmation("this-is-crazy"), true);
  assert.equal(hideWindowModeRequiresConfirmation("you-did-what"), true);
  assert.equal(hideWindowModeRequiresConfirmation("close"), true);
  assert.equal(hideWindowModeRequiresConfirmation("both"), true);
});

test("hide-window width mirrors the native rounded-text and 130px fallback", () => {
  assert.equal(hideWindowMinimumWidth([78.2, 91.8, 49.1], 22.4), 114);
  assert.equal(hideWindowMinimumWidth([], 22), 130);
  assert.equal(hideWindowMinimumWidth([75, Number.NaN], 22), 130);
  assert.equal(hideWindowMinimumWidth([75, 81], -1), 130);
});

test("native About runtime parses all three version fields without inventing values", () => {
  const result = formatNativeAboutRuntime({
    clientVersion: "6.1.0 61.0.0 [1735776000]",
    chromeVersion: "130.0.6723.58",
    locale: "en-US",
    now: new Date("2025-01-01T00:00:00Z"),
  });
  assert.equal(result.clientVersion, "6.1.0");
  assert.equal(result.buildNumber, "1735776000");
  assert.equal(result.buildDate, new Date(1735776000 * 1000).toLocaleString("en-US"));
  assert.equal(result.chromiumVersion, "130.0.6723.58");
});

test("web About runtime identifies web values and never claims a native build", () => {
  const result = formatWebAboutRuntime({
    webVersion: "0.0.2",
    buildNumber: "web-123",
    buildDate: "2026-12-07",
    browserName: "Chrome",
    browserVersion: "130",
  });
  assert.deepEqual(result, {
    clientVersion: "0.0.2",
    buildNumber: "web-123",
    buildDate: "2026-12-07",
    chromiumVersion: "Chrome 130",
  });
});

test("About social grid uses the five original TeamSpeak destinations", () => {
  assert.deepEqual(
    ABOUT_SOCIAL_LINKS.map(({ id, url }) => [id, url]),
    [
      ["twitter", "https://x.com/teamspeak"],
      ["facebook", "https://www.facebook.com/teamspeak/"],
      ["instagram", "https://www.instagram.com/teamspeak"],
      ["twitch", "https://www.twitch.tv/teamspeak_tv"],
      ["youtube", "https://www.youtube.com/teamspeak"],
    ],
  );
});

test("update checks remain visible for at least 1500ms", () => {
  assert.equal(ABOUT_UPDATE_MIN_DURATION_MS, 1500);
  assert.equal(updateCheckRemainingDelay(1000, 1100), 1400);
  assert.equal(updateCheckRemainingDelay(1000, 2500), 0);
  assert.equal(updateCheckRemainingDelay("invalid", 2500), 1500);
});
