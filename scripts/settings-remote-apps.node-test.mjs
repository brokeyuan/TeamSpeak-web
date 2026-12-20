import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  REMOTE_APPS_DEFAULTS,
  REMOTE_APPS_DOCUMENTATION_URL,
  REMOTE_APPS_PORT,
  REMOTE_APPS_SETTINGS_STORAGE_KEY,
  normalizeRemoteAppsSettings,
  readRemoteAppsSettings,
  remoteAppsPortIsValid,
  writeRemoteAppsSettings,
} from "../public/js/settings.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const settingsSource = await readFile(
  path.join(repoRoot, "public/js/settings.js"),
  "utf8",
);
const settingsCss = await readFile(
  path.join(repoRoot, "public/css/settings.css"),
  "utf8",
);

function memoryStorage(initial = "") {
  const values = new Map();
  if (initial) values.set(REMOTE_APPS_SETTINGS_STORAGE_KEY, initial);
  return {
    values,
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

test("Remote Apps port uses the native inclusive 1025..65535 boundary", () => {
  assert.deepEqual(REMOTE_APPS_PORT, {
    minimum: 1025,
    maximum: 65535,
    default: 5899,
  });
  assert.equal(remoteAppsPortIsValid(1024), false);
  assert.equal(remoteAppsPortIsValid(1025), true);
  assert.equal(remoteAppsPortIsValid(5899), true);
  assert.equal(remoteAppsPortIsValid(65535), true);
  assert.equal(remoteAppsPortIsValid(65536), false);
  assert.equal(remoteAppsPortIsValid("1025"), true);
  assert.equal(remoteAppsPortIsValid(" 65535 "), true);
  for (const value of ["", " ", "1024", "65536", "1025.5", "12x5", null, undefined]) {
    assert.equal(remoteAppsPortIsValid(value), false, String(value));
  }
});

test("Remote Apps normalization preserves native defaults and known fields", () => {
  assert.deepEqual(normalizeRemoteAppsSettings({}), {
    enabled: true,
    port: 5899,
    allowLanAccess: false,
    apps: [],
    authRequests: [],
    failedToStart: false,
  });
  assert.deepEqual(REMOTE_APPS_DEFAULTS, {
    enabled: true,
    port: 5899,
    allowLanAccess: false,
    apps: [],
    authRequests: [],
    failedToStart: false,
  });

  const normalized = normalizeRemoteAppsSettings({
    enabled: false,
    port: "1025",
    allowLanAccess: true,
    failedToStart: true,
    apps: {
      nested: {
        app: {
          identifier: "com.example.overlay",
          name: "Overlay",
          description: "Team information",
          image: "/icons/overlay.svg",
          allowed: false,
        },
      },
    },
    authRequests: [{
      id: "com.example.remote",
      displayName: "Remote",
      detailText: "Requests access",
    }],
  });

  assert.equal(normalized.enabled, false);
  assert.equal(normalized.port, 1025);
  assert.equal(normalized.allowLanAccess, true);
  assert.equal(normalized.failedToStart, true);
  assert.deepEqual(normalized.apps, [{
    identifier: "com.example.overlay",
    name: "Overlay",
    description: "Team information",
    image: "/icons/overlay.svg",
    allowed: false,
  }]);
  assert.deepEqual(normalized.authRequests, [{
    identifier: "com.example.remote",
    name: "Remote",
    description: "Requests access",
    image: "",
    allowed: true,
  }]);
});

test("Remote Apps storage round-trips and falls back safely", () => {
  const storage = memoryStorage();
  const expected = normalizeRemoteAppsSettings({
    enabled: false,
    port: 65535,
    allowLanAccess: true,
    apps: [{
      identifier: "com.example.voice",
      name: "Voice",
      description: "Voice integration",
      allowed: true,
    }],
  });
  assert.equal(writeRemoteAppsSettings(expected, storage), true);
  assert.deepEqual(readRemoteAppsSettings(storage), expected);

  const corrupt = memoryStorage("{not-json");
  assert.deepEqual(
    readRemoteAppsSettings(corrupt),
    normalizeRemoteAppsSettings(REMOTE_APPS_DEFAULTS),
  );

  const unavailable = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("quota");
    },
  };
  assert.deepEqual(
    readRemoteAppsSettings(unavailable),
    normalizeRemoteAppsSettings(REMOTE_APPS_DEFAULTS),
  );
  assert.equal(writeRemoteAppsSettings(expected, unavailable), false);
  assert.equal(writeRemoteAppsSettings(expected, null), false);
});

test("Remote Apps navigation is enabled and opens the native page structure", () => {
  assert.match(
    settingsSource,
    /id: "remote-apps", group: "extensions", label: "remoteAppsTab", icon: "remote"/,
  );
  assert.match(settingsSource, /remoteAppsPageMarkup\(\),/);
  assert.match(
    settingsSource,
    /data-setting-page="remote-apps" hidden/,
  );
  assert.match(settingsSource, /widget\("remoteAppsGlobal"/);
  assert.match(settingsSource, /widget\("remoteAppsPermissions"/);
  assert.match(settingsSource, /widget\("remoteAppsInstalled"/);
  assert.match(settingsSource, /remote: "settings_addons"/);
});

test("Remote Apps controls retain the native values and disabled LAN state", () => {
  assert.match(
    settingsSource,
    /type="number" inputmode="numeric" min="1025" max="65535" step="1"/,
  );
  assert.match(settingsSource, /data-remote-apps-enabled/);
  assert.match(settingsSource, /data-remote-apps-port/);
  assert.match(
    settingsSource,
    /type="checkbox" disabled\s+' \+\s*'data-remote-apps-allow-lan/,
  );
  assert.match(settingsSource, /data-copy="remoteAppsComingSoon"/);
  assert.doesNotMatch(
    settingsSource,
    /<input[^>]+(?:data-remote-apps-enabled|data-remote-apps-port|data-remote-apps-allow-lan)[^>]+name=/,
  );
});

test("Remote Apps copy and dynamic rows use the original TeamSpeak strings", () => {
  for (const copy of [
    "全局",
    "已启用",
    "端口",
    "允许局域网访问",
    "即将推出",
    "权限请求",
    "没有待处理的权限请求",
    "应用程序",
    "没有已注册的应用程序",
    "显示文档",
    "远程应用程序启动失败。",
    "Global",
    "Enabled",
    "Port",
    "Allow LAN Access",
    "Coming Soon",
    "Permission Requests",
    "No permission request pending",
    "Apps",
    "No apps registered",
    "Show Documentation",
    "Remote applications failed to start.",
  ]) {
    assert.ok(settingsSource.includes(copy), copy);
  }
  assert.match(settingsSource, /name\.textContent = item\.name \|\| labels\.remoteAppsUnknownApp;/);
  assert.match(settingsSource, /description\.textContent = item\.description \|\| "";/);
  assert.match(settingsSource, /list\.replaceChildren\(\.\.\.rows\);/);
  assert.match(settingsSource, /empty\.hidden = rows\.length > 0;/);
});

test("Remote Apps state synchronizes UI, storage events and documentation navigation", () => {
  assert.equal(
    REMOTE_APPS_DOCUMENTATION_URL,
    "https://community.teamspeak.com/t/teamspeak-remote-apps/23250",
  );
  assert.match(settingsSource, /syncRemoteAppsSettings\(labels\);/);
  assert.match(settingsSource, /window\.addEventListener\("storage", handleRemoteAppsStorage\);/);
  assert.match(settingsSource, /window\.removeEventListener\("storage", handleRemoteAppsStorage\);/);
  assert.match(settingsSource, /if \(event\.key !== REMOTE_APPS_SETTINGS_STORAGE_KEY && event\.key !== null\) return;/);
  assert.match(settingsSource, /data-remote-apps-permission-action/);
  assert.match(settingsSource, /data-remote-apps-app-toggle/);
  assert.match(settingsSource, /data-remote-apps-remove/);
  assert.match(settingsSource, /window\.open\(\s*REMOTE_APPS_DOCUMENTATION_URL,/);
  assert.match(settingsSource, /"noopener,noreferrer"/);
});

test("Remote Apps follows the dark, light and narrow settings layouts", () => {
  assert.match(
    settingsCss,
    /#settings-dialog \[data-setting-page="remote-apps"\] \.settings-remote-apps-card\s*\{[^}]*background:\s*var\(--ts6-settings-surface\);/s,
  );
  assert.match(
    settingsCss,
    /:root\[data-theme="light"\] #settings-dialog \[data-setting-page="remote-apps"\] \.settings-remote-apps-card\s*\{[^}]*background:\s*#ebebeb;/s,
  );
  assert.match(
    settingsCss,
    /@media \(max-width: 720px\)\s*\{\s*#settings-dialog \[data-setting-page="remote-apps"\] > \.tsv-body/s,
  );
  assert.match(
    settingsCss,
    /@media \(max-width: 420px\)\s*\{[\s\S]*?\[data-setting-page="remote-apps"\] \.settings-remote-apps-row\s*\{[^}]*flex-wrap:\s*wrap;/s,
  );
});
