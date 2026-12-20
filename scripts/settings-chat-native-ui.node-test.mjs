import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [settingsSource, settingsCss] = await Promise.all([
  readFile(path.join(repoRoot, "public/js/settings.js"), "utf8"),
  readFile(path.join(repoRoot, "public/css/settings.css"), "utf8"),
]);

function joinAdjacentTemplateStrings(source) {
  return source.replace(/' \+\r?\n\s*'/g, "");
}

test("Chat renders the Markdown Help page as a standard settings child page", () => {
  assert.match(
    settingsSource,
    /class="tsv-view settings-page settings-mode-page settings-markdown-help-page"/,
  );
  assert.match(
    settingsSource,
    /class="settings-about-subpage-navigation settings-markdown-help-navigation"/,
  );
  assert.match(settingsSource, /data-close-markdown-help/);
  assert.match(settingsSource, /data-setting-label="trustedHostsBack"/);
  assert.match(settingsSource, /icon\("navigationBack"\)/);
  assert.match(settingsSource, /icon\("info", "settings-markdown-help-title-icon"\)/);
  assert.match(settingsSource, /data-markdown-help-content/);
});

test("Markdown Help renders inside its content slot and returns focus to the Chat trigger", () => {
  assert.match(
    settingsSource,
    /const markdownHelpContent = markdownHelpPage\.querySelector\("\[data-markdown-help-content\]"\);/,
  );
  assert.match(settingsSource, /renderMarkdownHelpPage\(markdownHelpContent, language\);/);
  assert.match(settingsSource, /selectPage\("chats"\);/);
  assert.match(
    settingsSource,
    /markdownHelpTrigger\?\.focus\(\{ preventScroll: true \}\)/,
  );
  assert.match(
    settingsSource,
    /dialog\.querySelector\("\[data-close-markdown-help\]"\)\?\.focus\(\)/,
  );
});

test("offline contact grouping is conditionally rendered instead of hidden", () => {
  const chatContactsStart = settingsSource.indexOf('widget("chatContacts"');
  const chatTextEditingStart = settingsSource.indexOf('widget("chatTextEditing"');
  const chatContactsMarkup = settingsSource.slice(
    chatContactsStart,
    chatTextEditingStart,
  );

  assert.ok(chatContactsStart >= 0);
  assert.ok(chatTextEditingStart > chatContactsStart);
  assert.match(chatContactsMarkup, /data-chat-offline-contacts-slot/);
  assert.doesNotMatch(
    chatContactsMarkup,
    /toggleSetting\(SETTING_KEYS\.chatGroupOfflineContacts/,
  );
  assert.match(
    settingsSource,
    /if \(prefs\[SETTING_KEYS\.chatShowOfflineContacts\] !== true\) \{\s*slot\.replaceChildren\(\);/,
  );
  assert.match(
    settingsSource,
    /slot\.innerHTML = toggleSetting\(\s*SETTING_KEYS\.chatGroupOfflineContacts,/,
  );
  assert.match(
    settingsSource,
    /groupOffline\.checked = prefs\[SETTING_KEYS\.chatGroupOfflineContacts\] === true;/,
  );
});

test("toggle markup follows the native ts-toggle wrapper and inner structure", () => {
  assert.match(
    settingsSource,
    /class="ts-toggle-wrapper ts-flex row settings-toggle-row settings-setting-toggle"/,
  );
  assert.match(settingsSource, /class="tsv-flex-column settings-row-copy"/);
  assert.match(
    settingsSource,
    /class="tsv-flex tsv-flex-wrap tsv-flex-snd-center settings-toggle-control"/,
  );
  assert.match(settingsSource, /class="ts-toggle visible"/);
  assert.match(settingsSource, /class="ts-toggle-inner visible" data-ts-toggle-inner/);
  assert.match(settingsSource, /type="checkbox" name="' \+ name \+ '"/);
  assert.match(settingsSource, /data-ts-toggle-wrapper/);
});

test("Appearance and Whisper switches use direct native toggle structure", () => {
  const appearanceMarker = "settings-user-theme-toggle";
  const appearanceMarkerStart = settingsSource.indexOf(appearanceMarker);
  const appearanceStart = settingsSource.lastIndexOf(
    '\'<div class="ts-toggle-wrapper',
    appearanceMarkerStart,
  );
  const appearancePickerStart = settingsSource.indexOf(
    "userStylePickerMarkup()",
    appearanceStart,
  );
  const whisperMarker = "settings-whisper-preview-toggle";
  const whisperMarkerStart = settingsSource.indexOf(whisperMarker);
  const whisperStart = settingsSource.lastIndexOf(
    '\'<div class="ts-toggle-wrapper',
    whisperMarkerStart,
  );
  const whisperEnd = settingsSource.indexOf(
    "data-whisper-live-preview checked",
    whisperStart,
  );
  const appearanceMarkup = joinAdjacentTemplateStrings(
    settingsSource.slice(appearanceStart, appearancePickerStart),
  );
  const whisperMarkup = joinAdjacentTemplateStrings(
    settingsSource.slice(whisperStart, whisperEnd + 1),
  );

  assert.ok(appearanceStart >= 0);
  assert.ok(appearancePickerStart > appearanceStart);
  assert.ok(whisperStart >= 0);
  assert.ok(whisperEnd > whisperStart);
  assert.match(
    appearanceMarkup,
    /class="ts-toggle-wrapper[\s\S]*?settings-user-theme-toggle"[\s\S]*?data-ts-toggle-wrapper/,
  );
  assert.match(
    appearanceMarkup,
    /<label[^>]*for="settings-toggle-userStyleEnabled"[\s\S]*?<\/label>\s*<div class="ts-toggle visible">\s*<div class="ts-toggle-inner visible"[^>]*>\s*<input id="settings-toggle-userStyleEnabled"/,
  );
  assert.doesNotMatch(appearanceMarkup, /settings-switch|settings-toggle-control/);
  assert.match(
    whisperMarkup,
    /class="ts-toggle-wrapper[\s\S]*?settings-whisper-preview-toggle"[\s\S]*?data-ts-toggle-wrapper/,
  );
  assert.match(
    whisperMarkup,
    /<label[^>]*for="settings-toggle-whisper-live-preview"[\s\S]*?<\/label>\s*<div class="ts-toggle checked visible">\s*<div class="ts-toggle-inner checked visible"[^>]*>\s*<input id="settings-toggle-whisper-live-preview"/,
  );
  assert.doesNotMatch(whisperMarkup, /settings-switch|settings-toggle-control/);
});

test("Notification groups use the native toggle wrapper without a legacy switch layer", () => {
  const notificationStart = settingsSource.indexOf(
    "const groupToggle",
    settingsSource.indexOf("function notificationGroupMarkup"),
  );
  const notificationEnd = settingsSource.indexOf(
    "return widget(group.label",
    notificationStart,
  );
  const notificationMarkup = joinAdjacentTemplateStrings(
    settingsSource.slice(notificationStart, notificationEnd),
  );

  assert.ok(notificationStart >= 0);
  assert.ok(notificationEnd > notificationStart);
  assert.match(
    notificationMarkup,
    /<div class="ts-toggle-wrapper settings-notification-group-toggle" data-ts-toggle-wrapper>/,
  );
  assert.match(
    notificationMarkup,
    /<label class="settings-visually-hidden"[^>]*for="settings-notification-group-/,
  );
  assert.match(
    notificationMarkup,
    /<div class="ts-toggle visible">\s*<div class="ts-toggle-inner visible"[^>]*>\s*<input id="settings-notification-group-/,
  );
  assert.doesNotMatch(notificationMarkup, /settings-switch/);
});

test("OS warning confirmation uses native checkbox structure with a clickable input", () => {
  const warningStart = settingsSource.indexOf(
    'class="ts-checkbox ts-flex row no-wrap settings-os-warning-confirm"',
  );
  const warningEnd = settingsSource.indexOf(
    "data-native-select-warning-accept",
    warningStart,
  );
  const warningMarkup = settingsSource.slice(warningStart, warningEnd);

  assert.ok(warningStart >= 0);
  assert.ok(warningEnd > warningStart);
  assert.match(warningMarkup, /<label class="ts-checkbox-label"[^>]*for="settings-os-warning-confirm"/);
  assert.match(warningMarkup, /<div class="ts-checkbox-inner">/);
  assert.match(
    warningMarkup,
    /<input id="settings-os-warning-confirm" class="ts-checkbox-native-control" type="checkbox"[\s\S]*?data-native-select-warning-confirm>/,
  );
  assert.match(warningMarkup, /<div class="ts-checkbox-background">/);
  assert.match(
    settingsCss,
    /\.ts-checkbox-native-control\s*\{[\s\S]*?width:\s*100%;[\s\S]*?height:\s*100%;[\s\S]*?cursor:\s*pointer;/,
  );
});

test("Settings navigation source parity tokens and responsive geometry are locked", () => {
  assert.match(settingsSource, /video:\s*"stream_playing"/);
  assert.match(
    settingsCss,
    /\.settings-shell\s*\{[\s\S]*?grid-template-columns:\s*256px minmax\(0, 1fr\);/,
  );
  assert.match(
    settingsCss,
    /@media \(min-width:\s*901px\) and \(max-width:\s*1100px\)\s*\{[\s\S]*?\.settings-shell\s*\{[\s\S]*?grid-template-columns:\s*240\.234375px minmax\(0, 1fr\);/,
  );
  assert.match(
    settingsCss,
    /@media \(width:\s*900px\)\s*\{[\s\S]*?\.settings-shell\s*\{[\s\S]*?grid-template-columns:\s*270px minmax\(0, 1fr\);/,
  );
  assert.match(
    settingsCss,
    /@media \(min-width:\s*721px\) and \(max-width:\s*899px\)\s*\{[\s\S]*?\.settings-shell\s*\{[\s\S]*?grid-template-columns:\s*270px minmax\(0, 1fr\);[\s\S]*?\.settings-nav\s*\{[\s\S]*?width:\s*262px;[\s\S]*?\.settings-nav-list-item\s*\{[\s\S]*?min-height:\s*28px;[\s\S]*?\.settings-nav-item > \.settings-icon\.settings-nav-icon\s*\{[\s\S]*?width:\s*22px;/,
  );
  assert.match(
    settingsCss,
    /@media \(min-width:\s*601px\) and \(max-width:\s*720px\)\s*\{[\s\S]*?\.settings-shell\s*\{[\s\S]*?grid-template-columns:\s*205px minmax\(0, 1fr\);[\s\S]*?\.settings-nav\s*\{[\s\S]*?width:\s*197px;[\s\S]*?\.settings-nav-list-item\s*\{[\s\S]*?min-height:\s*28px;[\s\S]*?\.settings-nav-item > \.settings-icon\.settings-nav-icon\s*\{[\s\S]*?width:\s*22px;/,
  );
  assert.match(
    settingsCss,
    /@media \(max-width:\s*600px\)\s*\{[\s\S]*?\.settings-shell\s*\{[\s\S]*?grid-template-columns:\s*62px minmax\(0, 1fr\);[\s\S]*?\.settings-nav\s*\{[\s\S]*?width:\s*54px;[\s\S]*?\.settings-nav-heading,\s*#settings-dialog \.settings-nav-label\s*\{[\s\S]*?display:\s*none;[\s\S]*?\.settings-nav-item > \.settings-icon\.settings-nav-icon\s*\{[\s\S]*?width:\s*33px;/,
  );
  assert.match(
    settingsCss,
    /\[data-setting-tab="privacy"\] > \.settings-icon\.settings-nav-icon\s*\{[\s\S]*?transform:\s*scale\(1\.15\);[\s\S]*?transform-origin:\s*center;/,
  );
  assert.match(
    settingsCss,
    /:root\[data-theme="light"\][\s\S]*?--ts6-settings-highlight:\s*#d3d5de;/,
  );
});

test("segmented choices follow the native tsv-segmented-control action structure", () => {
  assert.match(
    settingsSource,
    /class="tsv-segmented-control settings-segmented ' \+ extraClass/,
  );
  assert.match(
    settingsSource,
    /class="tsv-segmented-button tsv-action settings-segment"/,
  );
  assert.match(settingsSource, /data-segmented-setting="' \+ name \+ '"/);
  assert.match(settingsSource, /data-segmented-value="' \+ value \+ '"/);
  const nativeSegmentedStart = settingsSource.indexOf(
    "function nativeSegmentedChoice",
  );
  const settingRowStart = settingsSource.indexOf("function settingRow", nativeSegmentedStart);
  const nativeSegmentedSource = settingsSource.slice(
    nativeSegmentedStart,
    settingRowStart,
  );
  assert.doesNotMatch(
    nativeSegmentedSource,
    /role="radio"/,
  );
  assert.doesNotMatch(
    nativeSegmentedSource,
    /type="radio"/,
  );
});

test("native component CSS keeps the source dimensions and transition contract", () => {
  assert.match(settingsCss, /--ts-toggle-pill-size:\s*16px/);
  assert.match(settingsCss, /--ts-toggle-width:\s*20px/);
  assert.match(settingsCss, /--ts-toggle-height:\s*4px/);
  assert.match(
    settingsCss,
    /width:\s*calc\(var\(--ts-toggle-width\) \+ var\(--ts-toggle-pill-size\) \+ 4px\)/,
  );
  assert.match(
    settingsCss,
    /height:\s*calc\(var\(--ts-toggle-pill-size\) \+ 4px\)/,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \.ts-toggle-wrapper \.ts-toggle \{[\s\S]*?background:\s*unset;[\s\S]*?border:\s*1px solid var\(--tsv-font-subtitle-color\);/,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \.ts-toggle-wrapper \.ts-toggle\.checked \{\s*border:\s*1px solid var\(--presence-online\);/,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \.ts-toggle-wrapper \.ts-toggle-inner \{[\s\S]*?background-color:\s*unset;/,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \.ts-toggle-wrapper \.ts-toggle-inner:after \{[\s\S]*?background:\s*var\(--tsv-font-subtitle-color\);/,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \.ts-toggle-wrapper \.ts-toggle-inner\.checked:after \{\s*background:\s*var\(--presence-online\);/,
  );
  assert.match(settingsCss, /--ts-checkbox-bg-color:\s*#0c0d0f/);
  assert.match(settingsCss, /--ts-checkbox-bg-color:\s*#bccbeb/);
  assert.match(
    settingsCss,
    /#settings-dialog \.ts-checkbox \{[\s\S]*?--ts-checkbox-size:\s*22px;/,
  );
  assert.match(
    settingsCss,
    /\.ts-checkbox-checkmark-path \{[\s\S]*?stroke-dasharray:\s*29\.78334;[\s\S]*?stroke-dashoffset:\s*29\.78334;/,
  );
  assert.match(settingsCss, /height:\s*var\(--tsv-bar-element-height, 26px\)/);
  assert.match(settingsCss, /padding:\s*0 var\(--tsv-padding-v-small, 4px\)/);
  assert.match(settingsCss, /padding:\s*0 var\(--tsv-padding-h-minimal, 5px\)/);
  assert.match(
    settingsCss,
    /transform \.12s ease-in-out,\s*width \.1s ease-in-out,\s*left \.1s ease-in-out,\s*background-color \.1s ease-in-out/,
  );
});

test("Appearance theme cards preserve the native active geometry", () => {
  assert.match(settingsCss, /:root\s*\{\s*--theme-choice-height:\s*77\.2px;\s*\}/);
  assert.match(
    settingsCss,
    /\.ts-appearance-settings \.tsv-settings-theme-picker-item\s*\{[\s\S]*?height:\s*var\(--theme-choice-height, 77\.2px\);/,
  );
  assert.match(
    settingsCss,
    /\.ts-appearance-settings \.tsv-settings-theme-picker-item\.active\s*\{[\s\S]*?border:\s*1\.6px solid var\(--tsv-tint2, var\(--ts6-settings-tint\)\);[\s\S]*?box-shadow:\s*none;[\s\S]*?transform:\s*none;/,
  );
  assert.match(
    settingsCss,
    /\.ts-appearance-settings \.tsv-settings-theme-picker-item:not\(\.disabled\):hover\s*\{[\s\S]*?transform:\s*scale\(1\.025\);/,
  );
});

test("Appearance maps the native settings body and widget geometry", () => {
  assert.match(
    settingsCss,
    /#settings-dialog \.settings-content:has\(> \[data-setting-page="appearance"\]:not\(\[hidden\]\)\)\s*\{\s*padding:\s*0;/,
  );
  assert.match(
    settingsCss,
    /\.settings-page\[data-setting-page="appearance"\]\s*\{[\s\S]*?padding:\s*20px 20px 0 10px;/,
  );
  assert.match(
    settingsCss,
    /\.settings-page\[data-setting-page="appearance"\] \.settings-widget-heading\s*\{[\s\S]*?box-sizing:\s*border-box;[\s\S]*?width:\s*100%;[\s\S]*?height:\s*35px;[\s\S]*?min-height:\s*35px;[\s\S]*?margin:\s*4px 0;[\s\S]*?padding:\s*0;/,
  );
  assert.match(
    settingsCss,
    /\.settings-page\[data-setting-page="appearance"\] > \.settings-widget\s*\{[\s\S]*?min-height:\s*0;[\s\S]*?flex:\s*0 0 auto;/,
  );
  assert.match(
    settingsCss,
    /\.ts-appearance-settings \[data-theme-choice="light"\]\.active\s*\{[\s\S]*?border:\s*1\.6px solid #22658f;[\s\S]*?box-shadow:\s*none;/,
  );
});

test("Chat uses a native page-level scroll body and card setting tree", () => {
  assert.match(
    settingsSource,
    /class="ts-appearance-settings tsv-view ts-chat-settings settings-page"[\s\S]*?class="tsv-body tsv-view tsv-scroll-area tsv-clearance settings-chat-body"/,
  );
  assert.match(
    settingsSource,
    /class="tsv-readability ts-widget-container settings-chat-readability"/,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \.tsv-settings:has\(> \[data-setting-page="chats"\]:not\(\[hidden\]\)\)[\s\S]*?padding:\s*0;[\s\S]*?overflow:\s*hidden;/,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \[data-setting-page="chats"\] \.settings-chat-body[\s\S]*?overflow-y:\s*auto;[\s\S]*?padding:\s*8px 10px 8px 20px;/,
  );
  assert.match(
    settingsCss,
    /#settings-dialog \[data-setting-page="chats"\] \.ts-card-setting-container[\s\S]*?margin:\s*0 0 calc\(var\(--tsv-padding-v-large(?:,\s*\d+px)?\) \+ var\(--tsv-padding-v(?:,\s*\d+px)?\)\);/,
  );
});
