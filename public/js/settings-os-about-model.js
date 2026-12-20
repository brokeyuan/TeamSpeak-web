export const HIDE_WINDOW_FLAGS = Object.freeze({
  minimizeToTray: 1,
  ignoreExitRequest: 2,
});

export const HIDE_WINDOW_MODES = Object.freeze([
  "default",
  "minimize",
  "this-is-crazy",
  "you-did-what",
]);

export const HIDE_WINDOW_CONFIRMATION_MODES = Object.freeze([
  "this-is-crazy",
  "you-did-what",
]);

export const HIDE_WINDOW_WIDTH_FALLBACK = 130;
export const ABOUT_UPDATE_MIN_DURATION_MS = 1500;

export const ABOUT_RUNTIME = Object.freeze({
  clientVersion: "6.0.0-beta5.1",
  buildNumber: "1793887494",
  buildDate: "2026/11/5 22:04:54",
  chromiumVersion: "151.0.7922.76",
});

export const ABOUT_LATEST_CHANGELOG = Object.freeze({
  version: "6.0.0-beta5.1 - Foundation III",
  date: "2026/11/5",
  info: "This hotfix addresses a few issues reported by users since the Foundation III release, including Wayland minimizing, several macOS streaming problems, distorted playback and other small issues. Additionally, X11 hotkeys now work on Wayland via XWayland, and mermaid diagrams render faster with pele.run.",
  newFeatures: Object.freeze([
    "X11 hotkeys can now be used on Wayland when running via XWayland. The hotkey backend can be chosen per hotkey.",
  ]),
  fixes: Object.freeze([
    "Fixed not being able to minimize the app on some Wayland systems",
    "Fixed a gray screen when streaming the TeamSpeak window on macOS",
    "Fixed macOS crash when streaming a camera",
    "Fixed macOS showing the screensharing indicator when dismissing the screenshare system dialog",
    "Fixed distorted playback on some SteelSeries devices",
    "Fixed notification output device not honoring the selected general playback device",
    "Fixed Windows switching to hands-free mode when our playback stream was tagged as GameChat",
    "Fixed not being able to record TeamSpeak audio in third-party apps in some cases",
    "Fixed ts3file attachments in chat being stuck *In Progress* indefinitely in some cases",
    "Fixed not being able to pin streams in popout windows",
    "Fixed copying single-line content from chat also including the surrounding markup",
    "Fixed the talking indicator not being visible in fullscreen streams",
    "Fixed various minor issues in the PulseAudio backend",
  ]),
  changes: Object.freeze([
    "Replaced mermaid.js with pele.run for rendering mermaid diagrams, which is faster and has a smaller footprint",
    "Added *Local Recording* to the client context menu as well",
  ]),
});

export const ABOUT_SOCIAL_LINKS = Object.freeze([
  Object.freeze({ id: "twitter", icon: "brands-twitter", url: "https://x.com/teamspeak" }),
  Object.freeze({ id: "facebook", icon: "brands-facebook", url: "https://www.facebook.com/teamspeak/" }),
  Object.freeze({ id: "instagram", icon: "brands-instagram", url: "https://www.instagram.com/teamspeak" }),
  Object.freeze({ id: "twitch", icon: "brands-twitch", url: "https://www.twitch.tv/teamspeak_tv" }),
  Object.freeze({ id: "youtube", icon: "brands-youtube", url: "https://www.youtube.com/teamspeak" }),
]);

export function normalizeHideWindowMode(mode) {
  if (mode === "close") return "this-is-crazy";
  if (mode === "both") return "you-did-what";
  return HIDE_WINDOW_MODES.includes(mode) ? mode : "default";
}

export function hideWindowModeFromPreferenceValue(value) {
  const normalized = Number.isFinite(Number(value))
    ? Math.trunc(Number(value)) & 3
    : 0;
  return HIDE_WINDOW_MODES[normalized];
}

export function hideWindowPreferenceValueFromMode(mode) {
  return HIDE_WINDOW_MODES.indexOf(normalizeHideWindowMode(mode));
}

export function hideWindowPreferencesFromMode(mode) {
  const value = hideWindowPreferenceValueFromMode(mode);
  return Object.freeze({
    value,
    minimizeToTray: Boolean(value & HIDE_WINDOW_FLAGS.minimizeToTray),
    ignoreExitRequest: Boolean(value & HIDE_WINDOW_FLAGS.ignoreExitRequest),
  });
}

export function hideWindowPreferencesFromValue({
  minimizeToTray = false,
  ignoreExitRequest = false,
} = {}) {
  const value =
    (minimizeToTray === true ? HIDE_WINDOW_FLAGS.minimizeToTray : 0) |
    (ignoreExitRequest === true ? HIDE_WINDOW_FLAGS.ignoreExitRequest : 0);
  return Object.freeze({
    value,
    minimizeToTray: Boolean(value & HIDE_WINDOW_FLAGS.minimizeToTray),
    ignoreExitRequest: Boolean(value & HIDE_WINDOW_FLAGS.ignoreExitRequest),
    mode: HIDE_WINDOW_MODES[value],
  });
}

export function hideWindowModeRequiresConfirmation(mode) {
  return HIDE_WINDOW_CONFIRMATION_MODES.includes(normalizeHideWindowMode(mode));
}

export function hideWindowMinimumWidth(
  measuredTextWidths,
  chromeWidth = 0,
  fallback = HIDE_WINDOW_WIDTH_FALLBACK,
) {
  try {
    const widths = Array.from(measuredTextWidths, value => {
      const width = Number(value);
      if (!Number.isFinite(width)) throw new TypeError("Invalid measured text width");
      return Math.round(width);
    });
    const chrome = Number(chromeWidth);
    if (!widths.length || !Number.isFinite(chrome) || chrome < 0) {
      throw new TypeError("Invalid combobox measurements");
    }
    return Math.max(0, Math.max(...widths) + Math.round(chrome));
  } catch {
    return fallback;
  }
}

export function updateCheckRemainingDelay(
  startedAt,
  finishedAt = Date.now(),
  minimumDuration = ABOUT_UPDATE_MIN_DURATION_MS,
) {
  const elapsed = Math.max(0, Number(finishedAt) - Number(startedAt));
  return Number.isFinite(elapsed)
    ? Math.max(0, Number(minimumDuration) - elapsed)
    : minimumDuration;
}

function nativeVersionFields(clientVersion) {
  const fields = typeof clientVersion === "string" && clientVersion.includes(" ")
    ? clientVersion.split(" ")
    : [];
  return {
    clientVersionString: fields[0] || "",
    buildTimestamp: (fields[2] || "").replace(/^\[|\]$/g, ""),
  };
}

export function formatNativeAboutRuntime({
  clientVersion = "",
  chromeVersion = "",
  locale = "default",
  now = new Date(),
} = {}) {
  const fields = nativeVersionFields(clientVersion);
  const timestamp = Number.parseInt(fields.buildTimestamp, 10);
  const buildDate = Number.isFinite(timestamp)
    ? new Date(timestamp * 1000)
    : new Date(now);
  return Object.freeze({
    clientVersion: fields.clientVersionString,
    buildNumber: fields.buildTimestamp,
    buildDate: Number.isNaN(buildDate.getTime()) ? "" : buildDate.toLocaleString(locale),
    chromiumVersion: String(chromeVersion || ""),
  });
}

export function formatWebAboutRuntime({
  webVersion = "0.0.2",
  buildNumber = "development",
  buildDate = "",
  browserName = "Browser",
  browserVersion = "",
} = {}) {
  const browser = [browserName, browserVersion].filter(Boolean).join(" ");
  return Object.freeze({
    clientVersion: String(webVersion || ""),
    buildNumber: String(buildNumber || "development"),
    buildDate: String(buildDate || ""),
    chromiumVersion: browser,
  });
}
