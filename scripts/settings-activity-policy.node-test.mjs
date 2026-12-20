import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  SETTINGS_CATEGORY_SIDEBAR_BREAKPOINT,
  matchingSettingsApplications,
  settingsActivityAction,
  settingsApplicationSearchEntries,
  settingsCategoriesInSidebar,
  settingsOperatingSystemVisible,
  settingsPageAvailable,
  settingsSidebarCloseVisible,
} from "../public/js/settings.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const settingsSource = await readFile(
  path.join(repoRoot, "public/js/settings.js"),
  "utf8",
);
const mainSource = await readFile(
  path.join(repoRoot, "public/js/main.js"),
  "utf8",
);
const indexSource = await readFile(
  path.join(repoRoot, "public/index.html"),
  "utf8",
);
const stylesSource = await readFile(
  path.join(repoRoot, "public/css/settings.css"),
  "utf8",
);

function functionSource(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Expected ${name} to exist`);
  const nextFunction = source.indexOf("\nfunction ", start + 1);
  return source.slice(start, nextFunction > start ? nextFunction : undefined);
}

test("the settings entry closes an already open Settings Activity", () => {
  assert.equal(settingsActivityAction(false), "open");
  assert.equal(settingsActivityAction(true), "close");
  assert.match(
    settingsSource,
    /if \(settingsActivityAction\(!dialog\.hidden\) === "close"\) \{\s*closeSettingsActivity\(\);\s*return;/,
  );
  assert.match(settingsSource, /const settingsRoot = dialog\.closest\("#app"\);/);
  assert.match(settingsSource, /settingsRoot\?\.setAttribute\("data-settings-surface", surface\);/);
  assert.match(settingsSource, /mainScreen\?\.toggleAttribute\("data-settings-open", surface === "connected"\);/);
});

test("Settings is a native activity region rather than a dialog", () => {
  const mainScreenStart = indexSource.indexOf('<section id="main-screen"');
  const mainScreenEnd = indexSource.indexOf("\n    </section>", mainScreenStart);
  const settingsStart = indexSource.indexOf('<section\n      id="settings-dialog"');
  const appEnd = indexSource.indexOf("\n  </div>", settingsStart);
  assert.ok(mainScreenStart >= 0);
  assert.ok(mainScreenEnd > mainScreenStart);
  assert.ok(settingsStart > mainScreenEnd);
  assert.ok(appEnd > settingsStart);
  const settingsMarkup = indexSource.slice(settingsStart, appEnd);
  assert.match(settingsMarkup, /role="region"/);
  assert.match(settingsMarkup, /\shidden\s*>\s*<\/section>/);
  assert.doesNotMatch(indexSource, /<dialog id="settings-dialog"/);
  assert.equal(
    (indexSource.match(/data-open-settings[^>]*aria-controls="settings-dialog"/g) || []).length,
    3,
  );
});

test("directory activity resizing follows the shared Settings host", () => {
  const directorySource = readFile(
    path.join(repoRoot, "public/js/directory.js"),
    "utf8",
  );
  return directorySource.then(source => {
    assert.match(
      source,
      /const settingsActivityVisible = \(\) => Boolean\(settingsDialog\) && !settingsDialog\.hidden;/,
    );
    assert.match(source, /attributeFilter: \["hidden", "data-settings-surface"\]/);
    assert.doesNotMatch(source, /settingsDialog\?\.open/);
  });
});

test("forced settings closes leave focus on the destination activity", () => {
  assert.doesNotMatch(mainSource, /settings\?\.close\(\);/);
  assert.ok(
    (mainSource.match(/settings\?\.close\(\{ restoreFocus: false \}\);/g) || []).length >= 5,
  );
  assert.match(
    functionSource(mainSource, "onDisconnected"),
    /const settingsHadFocus = settings\?\.containsFocus\?\.\(\) === true;\s*settings\?\.close\(\{ restoreFocus: false \}\);/,
  );
  assert.match(
    functionSource(mainSource, "switchMobileTab"),
    /const settingsHadFocus = settings\?\.containsFocus\?\.\(\) === true;\s*settings\?\.close\(\{ restoreFocus: false \}\);/,
  );
  assert.match(
    functionSource(mainSource, "showConnectionEntry"),
    /requestAnimationFrame\(\(\) => el\.addr\.focus\(\{ preventScroll: true \}\)\);/,
  );
  assert.match(
    functionSource(mainSource, "switchMobileTab"),
    /target\?\.focus\(\{ preventScroll: true \}\);/,
  );
  assert.match(settingsSource, /containsFocus: \(\) => !dialog\.hidden && dialog\.contains\(document\.activeElement\)/);
  assert.match(
    settingsSource,
    /function handleSettingsEscape\(event\) \{\s*if \(event\.key !== "Escape" \|\| event\.defaultPrevented \|\| dialog\.hidden\) return;\s*event\.preventDefault\(\);\s*closeSettingsActivity\(\);/,
  );
});

test("switching a settings category does not close the Activity", () => {
  const navigationStart = settingsSource.indexOf(
    'dialog.querySelectorAll("[data-setting-tab]").forEach(button =>',
  );
  const navigationEnd = settingsSource.indexOf(
    "function updateSettingsNavigationScrollbar()",
    navigationStart,
  );
  assert.ok(navigationStart >= 0);
  assert.ok(navigationEnd > navigationStart);
  const navigationSource = settingsSource.slice(navigationStart, navigationEnd);
  assert.match(navigationSource, /selectPage\(button\.dataset\.settingTab\);/);
  assert.match(navigationSource, /selectPage\(buttons\[nextIndex\]\.dataset\.settingTab\);/);
  assert.doesNotMatch(navigationSource, /dialog\.close\(/);
});

test("the category close control follows the native 900px inSidebar rule", () => {
  assert.equal(SETTINGS_CATEGORY_SIDEBAR_BREAKPOINT, 900);
  assert.equal(settingsCategoriesInSidebar(1280), false);
  assert.equal(settingsCategoriesInSidebar(900), false);
  assert.equal(settingsCategoriesInSidebar(899), true);
  assert.equal(settingsCategoriesInSidebar(Number.NaN), false);
  assert.equal(settingsCategoriesInSidebar(1280, true), true);
  assert.equal(settingsCategoriesInSidebar(800, false), false);
  assert.equal(settingsSidebarCloseVisible(true), true);
  assert.equal(settingsSidebarCloseVisible(false), false);
  assert.match(settingsSource, /data-settings-sidebar-close/);
  assert.match(settingsSource, /settingsSidebarClose\.hidden = !closeVisible;/);
  assert.match(
    settingsSource,
    /settingsSidebarClose\.style\.display = closeVisible \? "flex" : "none";/,
  );
  assert.match(
    stylesSource,
    /@media \(max-width: 899px\) \{\s*#app > #settings-dialog \{/,
  );
  assert.doesNotMatch(
    stylesSource,
    /@media \(max-width: 900px\) \{\s*#app > #settings-dialog \{/,
  );
});

test("the OS settings mode is listed only on Windows", () => {
  for (const platform of ["win32", "Win64", "Windows", "Windows 11"]) {
    assert.equal(settingsOperatingSystemVisible(platform), true);
    assert.equal(settingsPageAvailable("os", platform), true);
  }
  for (const platform of ["MacIntel", "Linux x86_64", "iPhone", "Unknown"]) {
    assert.equal(settingsOperatingSystemVisible(platform), false);
    assert.equal(settingsPageAvailable("os", platform), false);
  }
  assert.equal(settingsPageAvailable("audio", "Linux x86_64"), true);
  assert.match(
    settingsSource,
    /section\.group === group\.id && settingsPageAvailable\(section\.id\)/,
  );
  assert.match(
    settingsSource,
    /const availablePage = settingsPageAvailable\(page\) \? page : "account";/,
  );
});

test("global search exposes Settings Applications after two characters", () => {
  const windowsEntries = settingsApplicationSearchEntries("en", "win32", "Win32");
  assert.equal(windowsEntries.length, 15);
  assert.equal(windowsEntries[0].title, "Settings");
  assert.equal(windowsEntries[0].page, "account");
  assert.deepEqual(
    windowsEntries.slice(1).map(entry => entry.id),
    [
      "account", "identity", "privacy", "appearance", "audio", "video",
      "shortcuts", "chats", "whispers", "notifications", "files", "os",
      "remote-apps", "about",
    ],
  );
  assert.equal(matchingSettingsApplications("s", "en", "win32", "Win32").length, 0);
  assert.deepEqual(
    matchingSettingsApplications("appear", "en", "win32", "Win32")
      .map(entry => entry.id),
    ["appearance"],
  );
  assert.deepEqual(
    matchingSettingsApplications("麦克风", "zh_Hans", "win32", "Win32")
      .map(entry => entry.id),
    ["audio"],
  );
  assert.deepEqual(
    matchingSettingsApplications("taskbar", "en", "win32", "Win32")
      .map(entry => entry.id),
    ["os"],
  );
  assert.equal(
    settingsApplicationSearchEntries("en", "MacIntel", "MacIntel")
      .some(entry => entry.id === "os"),
    false,
  );
});

test("directory Settings results open and select the matching page", () => {
  assert.match(
    settingsSource,
    /return \{\s*close: closeSettingsActivity,\s*containsFocus: .*?,\s*sync,\s*open: openSettings,/s,
  );
  assert.match(
    settingsSource,
    /function openSettings\(\{ page = currentPage, trigger = null \} = \{\}\)/,
  );
  assert.match(
    settingsSource,
    /selectedNavigation\.focus\(\{ preventScroll: true \}\)/,
  );
  assert.match(
    settingsSource,
    /const surface = settingsSurfaceForTrigger\(trigger\);/,
  );
  assert.match(
    settingsSource,
    /lastTrigger = trigger \|\| settingsTriggerForSurface\(surface\);/,
  );
  assert.match(
    settingsSource,
    /settingsEntrySurface\(button\) === surface/,
  );
});
