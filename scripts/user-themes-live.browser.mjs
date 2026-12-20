import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "file:///E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core/index.mjs";

const baseUrl = process.argv[2] || "http://127.0.0.1:2027";
const artifactsDirectory = fileURLToPath(new URL("../artifacts/", import.meta.url));
const settingsPath = fileURLToPath(new URL("../public/js/settings.js", import.meta.url));
await mkdir(artifactsDirectory, { recursive: true });

const diskSettingsSha256 = createHash("sha256")
  .update(await readFile(settingsPath))
  .digest("hex")
  .toUpperCase();

let registry = {
  schemaVersion: 1,
  extensions: [{
    identifier: "r704",
    name: "R70.4 regression",
    themes: [{
      name: "Paper",
      source: "/themes/r704-paper.css",
    }],
  }],
};
let registryRequests = 0;
let stylesheetRequests = 0;
const network = [];
const consoleErrors = [];
const pageErrors = [];

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

await page.route("**/themes/registry.json", async route => {
  registryRequests += 1;
  network.push({ type: "registry", number: registryRequests });
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(registry),
  });
});
await page.route("**/themes/r704-paper.css", async route => {
  stylesheetRequests += 1;
  network.push({ type: "stylesheet", number: stylesheetRequests });
  await route.fulfill({
    status: 200,
    contentType: "text/css",
    body: "html { --r704-theme-proof: active; }",
  });
});
page.on("console", message => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", error => pageErrors.push(error.message));

async function waitFor(predicate, message, timeout = 4_000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error(message);
}

async function savedPreferences() {
  return page.evaluate(() => JSON.parse(
    localStorage.getItem("tsweb_workspace_preferences") || "{}",
  ));
}

async function closeSettings(dialog) {
  const closeButton = dialog.locator(".settings-close");
  if (await closeButton.isVisible()) {
    await closeButton.click();
  } else {
    await page.locator("#connect-screen [data-open-settings]").click();
  }
  await dialog.waitFor({ state: "hidden" });
}

async function reopenSettings() {
  await page.locator("#connect-screen [data-open-settings]").click();
  const dialog = page.locator("#settings-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator('[data-setting-page="appearance"]').waitFor({ state: "visible" });
  return dialog;
}

const report = {
  baseUrl,
  startedAt: new Date().toISOString(),
  registryRequests,
  stylesheetRequests,
  checks: {},
  network,
  consoleErrors,
  pageErrors,
};

try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#connect-screen [data-open-settings]");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("tsweb_language", "en");
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#connect-screen [data-open-settings]");
  const servedSettingsSha256 = await page.evaluate(async () => {
    const response = await fetch("/js/settings.js", { cache: "no-store" });
    const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
    return Array.from(new Uint8Array(digest), byte =>
      byte.toString(16).padStart(2, "0")
    ).join("").toUpperCase();
  });
  assert.equal(
    servedSettingsSha256,
    diskSettingsSha256,
    "The 2027 page is not serving the verified Settings source",
  );
  report.evidence = {
    diskSettingsSha256,
    servedSettingsSha256,
  };
  await page.evaluate(() => {
    window.__r704ClockNow = Date.now();
    Date.now = () => window.__r704ClockNow;
  });

  await page.locator("#connect-screen [data-open-settings]").click();
  const dialog = page.locator("#settings-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator('[data-setting-tab="appearance"]').click();
  await dialog.locator('[data-setting-page="appearance"]').waitFor({ state: "visible" });

  const toggle = dialog.locator('input[name="userStyleEnabled"]');
  const toggleWrapper = dialog.locator(".settings-user-theme-toggle");
  const toggleLabel = toggleWrapper.locator(
    ':scope > label[for="settings-toggle-userStyleEnabled"]',
  );
  const nativeToggle = toggleWrapper.locator(
    ':scope > .ts-toggle > .ts-toggle-inner > input[name="userStyleEnabled"]',
  );
  const picker = dialog.locator("[data-user-style-picker]");
  const themeCard = picker.locator('[data-user-theme-id="r704//Paper"]');
  assert.equal(await toggleWrapper.evaluate(element => element.tagName), "DIV");
  assert.equal(await toggleLabel.count(), 1);
  assert.equal(await nativeToggle.count(), 1);
  assert.equal(await toggleWrapper.locator(".settings-switch").count(), 0);
  assert.equal(await toggle.isChecked(), false);
  assert.equal(await picker.isHidden(), true);

  await toggleWrapper.locator(":scope > .ts-toggle").click();
  await waitFor(() => toggle.isChecked(), "The user theme toggle did not enable");
  await themeCard.waitFor({ state: "visible" });
  assert.ok(registryRequests > 0, "Entering Appearance did not load the registry");
  assert.equal(await picker.isHidden(), false);
  assert.ok(
    await themeCard.isVisible(),
    "The first enable path did not render the registry theme",
  );
  report.checks.firstEnableLoadedRegistry = {
    registryRequests,
    themeVisible: true,
    nativeToggleStructure: true,
  };

  await dialog.screenshot({
    path: join(artifactsDirectory, "ts6-r70.4-live-first-enable-20261210.png"),
  });

  await themeCard.click();
  await page.locator("#userStyle").waitFor({ state: "attached" });
  assert.equal(stylesheetRequests, 1);
  await waitFor(async () => {
    const preferences = await savedPreferences();
    return preferences.userStyleEnabled === true &&
      preferences.userStyleId === "r704//Paper";
  }, "Selecting the theme did not persist its enabled state");
  report.checks.themeSelection = {
    stylesheetRequests,
    preferences: await savedPreferences(),
  };

  registry = { schemaVersion: 1, extensions: [] };
  const beforeForcedRefresh = registryRequests;
  await picker.locator("[data-theme-refresh]").click();
  await waitFor(
    () => registryRequests > beforeForcedRefresh,
    "Reload themes did not force a registry request",
  );
  await waitFor(
    async () => {
      const preferences = await savedPreferences();
      return !(await toggle.isChecked()) &&
        preferences.userStyleEnabled === false &&
        preferences.userStyleId === "" &&
        preferences.appearance?.user_style === null;
    },
    "A removed theme did not synchronize the control and persisted state",
  );
  await page.waitForFunction(() => !document.getElementById("userStyle"));
  assert.equal(await picker.isHidden(), true);
  report.checks.forcedRefreshRemoval = {
    registryRequests,
    toggleChecked: await toggle.isChecked(),
    pickerHidden: await picker.isHidden(),
    preferences: await savedPreferences(),
  };

  await dialog.screenshot({
    path: join(artifactsDirectory, "ts6-r70.4-live-removed-theme-20261210.png"),
  });
  await writeFile(
    join(artifactsDirectory, "ts6-r70.4-live-removed-theme-20261210.html"),
    await dialog.evaluate(element => element.outerHTML),
    "utf8",
  );

  await page.evaluate(() => {
    // Move past the empty cache created by the forced refresh.
    window.__r704ClockNow += 300_000;
  });
  registry = {
    schemaVersion: 1,
    extensions: [{
      identifier: "r704",
      name: "R70.4 regression",
      themes: [{
        name: "Paper",
        source: "/themes/r704-paper.css",
      }],
    }],
  };
  const beforeReenable = registryRequests;
  await toggleWrapper.locator(":scope > .ts-toggle").click();
  await waitFor(
    () => registryRequests > beforeReenable,
    "The first-enable path did not check the expired registry cache",
  );
  await themeCard.waitFor({ state: "visible" });
  assert.equal(await toggle.isChecked(), true);
  report.checks.firstEnableAfterExpiry = {
    registryRequests,
    themeVisible: await themeCard.isVisible(),
  };

  await closeSettings(dialog);
  const beforeCachedReopen = registryRequests;
  const reopened = await reopenSettings();
  await new Promise(resolve => setTimeout(resolve, 250));
  assert.equal(registryRequests, beforeCachedReopen);
  report.checks.cachedReopen = {
    registryRequests,
    requestsAdded: registryRequests - beforeCachedReopen,
  };

  await closeSettings(reopened);
  await page.evaluate(() => {
    window.__r704ClockNow += 299_999;
  });
  const beforeBoundaryReopen = registryRequests;
  const boundaryReopened = await reopenSettings();
  await new Promise(resolve => setTimeout(resolve, 250));
  assert.equal(registryRequests, beforeBoundaryReopen);
  report.checks.cacheBoundaryHit = {
    registryRequests,
    ageMs: 299_999,
    requestsAdded: registryRequests - beforeBoundaryReopen,
  };

  await closeSettings(boundaryReopened);
  await page.evaluate(() => {
    window.__r704ClockNow += 1;
  });
  const beforeExpiredReopen = registryRequests;
  await reopenSettings();
  await waitFor(
    () => registryRequests > beforeExpiredReopen,
    "Reopening Appearance at exactly five minutes did not refresh the registry",
  );
  report.checks.expiredReopen = {
    registryRequests,
    ageMs: 300_000,
    requestsAdded: registryRequests - beforeExpiredReopen,
  };

  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  report.checks.errors = { consoleErrors, pageErrors };
  report.result = "pass";
  report.finishedAt = new Date().toISOString();
} catch (error) {
  report.result = "fail";
  report.finishedAt = new Date().toISOString();
  report.error = error instanceof Error ? error.stack : String(error);
  throw error;
} finally {
  report.registryRequests = registryRequests;
  report.stylesheetRequests = stylesheetRequests;
  await writeFile(
    join(artifactsDirectory, "ts6-r70.4-live-browser-20261210.json"),
    JSON.stringify(report, null, 2),
    "utf8",
  );
  await context.close();
  await browser.close();
}

console.log(JSON.stringify({
  result: report.result,
  registryRequests: report.registryRequests,
  stylesheetRequests: report.stylesheetRequests,
  checks: report.checks,
}, null, 2));
