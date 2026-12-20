import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const artifactDirectory = join(repoRoot, "artifacts");
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2027/";
const resultPath = process.env.TSWEB_RESULT_FILE ||
  join(artifactDirectory, "ts6-settings-entry-activity-2027.json");
const screenshotPath = join(
  artifactDirectory,
  "ts6-settings-entry-activity-light-1280x800-2027.png",
);
const parsedBaseUrl = new URL(baseUrl);
assert(
  ["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname),
  "This live fixture only accepts a loopback TeamSpeak bridge",
);

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function main() {
  await mkdir(artifactDirectory, { recursive: true });
  const files = {
    index: join(repoRoot, "public/index.html"),
    settings: join(repoRoot, "public/js/settings.js"),
    styles: join(repoRoot, "public/css/settings.css"),
  };
  const [diskIndex, diskSettings, diskStyles] = await Promise.all([
    readFile(files.index, "utf8"),
    readFile(files.settings, "utf8"),
    readFile(files.styles, "utf8"),
  ]);
  const [servedIndex, servedSettings, servedStyles] = await Promise.all([
    fetch(baseUrl).then(response => response.text()),
    fetch(new URL("js/settings.js", baseUrl)).then(response => response.text()),
    fetch(new URL("css/settings.css", baseUrl)).then(response => response.text()),
  ]);
  assert.equal(sha256(servedIndex), sha256(diskIndex));
  assert.equal(sha256(servedSettings), sha256(diskSettings));
  assert.equal(sha256(servedStyles), sha256(diskStyles));

  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const pageErrors = [];
  const consoleErrors = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    await page.addInitScript(() => {
      localStorage.setItem("tsweb_language", "en");
      localStorage.setItem(
        "tsweb_workspace_preferences",
        JSON.stringify({ current_theme: "light" }),
      );
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Settings entry layout QA", "NotAllowedError");
      };
    });

    await page.goto(baseUrl);
    const trigger = page.locator("#connect-screen [data-open-settings]");
    await trigger.waitFor({ state: "visible" });
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    assert.equal(await trigger.getAttribute("aria-pressed"), "false");

    await trigger.click();
    const activity = page.locator("#settings-dialog");
    await activity.waitFor({ state: "visible" });
    await page.locator("#settings-title").waitFor({ state: "visible" });

    assert.equal(await page.locator("#app").getAttribute("data-settings-open"), "");
    assert.equal(await page.locator("#app").getAttribute("data-settings-surface"), "connect");
    assert.equal(await activity.getAttribute("data-settings-surface"), "connect");
    assert.equal(await page.locator("#entry-stage-splash").isVisible(), false);
    assert.equal(await page.locator(".entry-main").evaluate(node => node.inert), true);
    assert.equal(await page.locator(".entry-main").getAttribute("aria-hidden"), "true");
    assert.equal(await trigger.isVisible(), true);
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    assert.equal(await trigger.getAttribute("aria-pressed"), "true");
    assert.equal(await trigger.evaluate(node => node.classList.contains("active")), true);
    assert.equal(
      await trigger.evaluate(node => {
        const bounds = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2,
        ));
      }),
      true,
      "The first-launch Settings entry must remain the topmost click target",
    );
    for (const button of await page.locator("#main-screen [data-open-settings]").all()) {
      assert.equal(await button.getAttribute("aria-expanded"), "false");
      assert.equal(await button.getAttribute("aria-pressed"), "false");
      assert.equal(await button.evaluate(node => node.classList.contains("active")), false);
    }

    await trigger.click();
    await activity.waitFor({ state: "hidden" });
    assert.equal(
      await trigger.evaluate(node => document.activeElement === node),
      true,
      "The desktop first-launch Settings entry must close the activity directly",
    );
    await trigger.click();
    await activity.waitFor({ state: "visible" });
    await page.locator("#settings-title").waitFor({ state: "visible" });

    const desktop = await activity.evaluate(node => {
      const shell = node.querySelector(".settings-shell").getBoundingClientRect();
      const categories = node.querySelector(".settings-sidebar").getBoundingClientRect();
      const host = node.getBoundingClientRect();
      return {
        host: [host.x, host.y, host.width, host.height],
        shell: [shell.x, shell.y, shell.width, shell.height],
        categories: [categories.x, categories.y, categories.width, categories.height],
        theme: document.documentElement.dataset.theme,
      };
    });
    assert.deepEqual(desktop.host, [0, 0, 1280, 800]);
    assert.deepEqual(desktop.shell, [0, 0, 1280, 800]);
    assert.deepEqual(desktop.categories, [0, 0, 256, 800]);
    assert.equal(desktop.theme, "light");
    await page.screenshot({ path: screenshotPath });

    await page.setViewportSize({ width: 854, height: 521 });
    await page.waitForTimeout(50);
    assert.equal(
      await trigger.locator("use").getAttribute("href"),
      "/ts-icons.svg#item_close",
    );
    const narrow = await activity.evaluate(node => {
      const host = node.getBoundingClientRect();
      const categories = node.querySelector(".settings-sidebar").getBoundingClientRect();
      return {
        host: [host.x, host.y, host.width, host.height],
        categories: [categories.x, categories.y, categories.width, categories.height],
      };
    });
    assert.deepEqual(narrow.host, [0, 0, 854, 521]);
    assert.deepEqual(narrow.categories, [0, 0, 270, 521]);

    await activity.locator(".settings-close").click();
    await activity.waitFor({ state: "hidden" });
    assert.equal(await page.locator("#app").getAttribute("data-settings-open"), null);
    assert.equal(await page.locator("#app").getAttribute("data-settings-surface"), null);
    assert.equal(await activity.getAttribute("data-settings-surface"), null);
    assert.equal(await page.locator(".entry-main").evaluate(node => node.inert), false);
    assert.equal(await page.locator(".entry-main").getAttribute("aria-hidden"), null);
    assert.equal(await page.locator("#entry-stage-splash").isVisible(), true);
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    assert.equal(await trigger.getAttribute("aria-pressed"), "false");
    assert.equal(await trigger.evaluate(node => node.classList.contains("active")), false);
    assert.equal(await trigger.locator("use").getAttribute("href"), "/ts-icons.svg#settings");
    assert.equal(
      await trigger.evaluate(node => document.activeElement === node),
      true,
      "Closing Settings from the first-launch surface must restore its trigger",
    );

    await page.setViewportSize({ width: 720, height: 800 });
    await page.waitForTimeout(50);
    await trigger.click();
    await activity.waitFor({ state: "visible" });
    const closeButton = activity.locator(".settings-close");
    await closeButton.waitFor({ state: "visible" });
    const compact720 = await activity.evaluate(node => {
      const categories = node.querySelector(".settings-sidebar").getBoundingClientRect();
      const nav = node.querySelector(".settings-nav").getBoundingClientRect();
      const firstItem = node.querySelector(".settings-nav-item:not([disabled])");
      const icon = firstItem?.querySelector(".settings-nav-icon");
      const label = firstItem?.querySelector(".settings-nav-label");
      return {
        categoriesWidth: categories.width,
        navWidth: nav.width,
        rowHeight: firstItem?.getBoundingClientRect().height || 0,
        rowIconWidth: icon?.getBoundingClientRect().width || 0,
        labelVisible: Boolean(
          label &&
          getComputedStyle(label).display !== "none" &&
          label.getClientRects().length
        ),
      };
    });
    assert.deepEqual(compact720, {
      categoriesWidth: 205,
      navWidth: 197,
      rowHeight: 28,
      rowIconWidth: 22,
      labelVisible: true,
    });
    assert.equal(await trigger.isVisible(), false);
    assert.equal(
      await closeButton.evaluate(node => {
        const bounds = node.getBoundingClientRect();
        const hit = document.elementFromPoint(
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2,
        );
        return node.contains(hit);
      }),
      true,
      "The compact first-launch Settings close control must be the topmost target",
    );
    const compactThemeBeforeClose = await page.evaluate(
      () => document.documentElement.dataset.theme,
    );
    await closeButton.click();
    await activity.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => document.activeElement?.matches(
        "#connect-screen [data-open-settings]",
      ) === true,
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.dataset.theme),
      compactThemeBeforeClose,
    );
    assert.equal(await trigger.isVisible(), true);
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);

    const report = {
      realEntrySurface: true,
      baseUrl,
      activitySurface: "connect",
      desktop,
      narrow,
      compact720: {
        ...compact720,
        closeControlTopmost: true,
        closesActivity: true,
        themeUnchanged: true,
        focusRestored: true,
      },
      theme: "light",
      closesToPreviousActivity: true,
      focusRestored: true,
      sourceHashes: {
        index: sha256(diskIndex),
        settings: sha256(diskSettings),
        styles: sha256(diskStyles),
      },
      screenshotPath,
      pageErrors,
      consoleErrors,
    };
    const temporaryResultPath = `${resultPath}.tmp`;
    await writeFile(temporaryResultPath, `${JSON.stringify(report, null, 2)}\n`);
    await rename(temporaryResultPath, resultPath);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
