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
  join(artifactDirectory, "ts6-settings-activity-2027.json");
const screenshotPath = join(
  artifactDirectory,
  "ts6-settings-activity-light-854x521-2027.png",
);
const parsedBaseUrl = new URL(baseUrl);
assert(
  ["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname),
  "This live fixture only accepts a loopback TeamSpeak bridge",
);

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function waitForFrame(frames, predicate) {
  for (let attempt = 0; attempt < 240; attempt++) {
    const frame = frames.find(predicate);
    if (frame) return frame;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error("Expected live TeamSpeak bridge frame was not received");
}

async function enterConnectedClient(page, frames) {
  await page.goto(baseUrl);
  const getStarted = page.locator("#entry-get-started");
  if (await getStarted.isVisible().catch(() => false)) {
    await getStarted.click();
    await page.locator("#entry-terms-actions:not([hidden])").waitFor();
    await page.evaluate(() => {
      const scroller = document.querySelector("#entry-terms-scroll");
      scroller.scrollTop = scroller.scrollHeight;
      scroller.dispatchEvent(new Event("scroll"));
    });
    await page.locator("#entry-terms-accept").click();
    await page.locator("#entry-stage-account").waitFor({ state: "visible" });
  }
  const createAccount = page.locator("#entry-create-account");
  if (await createAccount.isVisible().catch(() => false)) await createAccount.click();
  await page.locator("#entry-continue-guest").click();
  await page.locator("#entry-stage-theme").waitFor({ state: "visible" });
  await page.locator("#entry-theme-continue").click();
  await page.locator("#entry-stage-finish").waitFor({ state: "visible" });
  await page.locator("#entry-finish-setup").click();
  await page.locator("#f-nickname").fill("Settings Activity QA");
  await page.locator("#connect-btn").click();
  await waitForFrame(frames, frame => frame.type === "connected");
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();
}

async function main() {
  await mkdir(artifactDirectory, { recursive: true });
  const files = {
    index: join(repoRoot, "public/index.html"),
    main: join(repoRoot, "public/js/main.js"),
    settings: join(repoRoot, "public/js/settings.js"),
    styles: join(repoRoot, "public/css/settings.css"),
  };
  const [diskIndex, diskMain, diskSettings, diskStyles] = await Promise.all([
    readFile(files.index, "utf8"),
    readFile(files.main, "utf8"),
    readFile(files.settings, "utf8"),
    readFile(files.styles, "utf8"),
  ]);
  const [servedIndex, servedMain, servedSettings, servedStyles] = await Promise.all([
    fetch(baseUrl).then(response => response.text()),
    fetch(new URL("js/main.js", baseUrl)).then(response => response.text()),
    fetch(new URL("js/settings.js", baseUrl)).then(response => response.text()),
    fetch(new URL("css/settings.css", baseUrl)).then(response => response.text()),
  ]);
  assert.equal(sha256(servedIndex), sha256(diskIndex));
  assert.equal(sha256(servedMain), sha256(diskMain));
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
        throw new DOMException("Settings layout QA", "NotAllowedError");
      };
    });
    const frames = [];
    page.on("websocket", socket => {
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload === "string") frames.push(JSON.parse(payload));
      });
    });

    await enterConnectedClient(page, frames);
    const activity = page.locator("#settings-dialog");
    const trigger = page.locator("#main-screen [data-open-settings]").last();
    assert.equal(await activity.getAttribute("role"), "region");
    assert.equal(await activity.isHidden(), true);
    assert.equal(await page.locator("#main-screen > .layout").isVisible(), true);

    await page.locator("#main-screen [data-open-settings]:visible").last().click();
    await activity.waitFor({ state: "visible" });
    await page.locator("#settings-title").waitFor({ state: "visible" });
    assert.equal(
      await page.locator("#app").getAttribute("data-settings-open"),
      "",
    );
    assert.equal(
      await page.locator("#app").getAttribute("data-settings-surface"),
      "connected",
    );
    assert.equal(
      await page.locator("#main-screen").getAttribute("data-settings-open"),
      "",
    );
    assert.equal(await activity.getAttribute("data-settings-surface"), "connected");
    assert.equal(await page.locator("#directory").getAttribute("data-settings-open"), "true");
    assert.equal(await page.locator("#main-screen > .layout").isHidden(), true);
    assert.equal(await activity.evaluate(node => node.tagName), "SECTION");
    assert.equal(await trigger.isVisible(), true);
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    assert.equal(await trigger.getAttribute("aria-pressed"), "true");
    assert.equal(await trigger.evaluate(node => node.classList.contains("active")), true);
    for (const button of await page.locator("#connect-screen [data-open-settings]").all()) {
      assert.equal(await button.getAttribute("aria-expanded"), "false");
      assert.equal(await button.getAttribute("aria-pressed"), "false");
      assert.equal(await button.evaluate(node => node.classList.contains("active")), false);
    }

    const desktop = await activity.evaluate(node => {
      const shell = node.querySelector(".settings-shell").getBoundingClientRect();
      const categories = node.querySelector(".settings-sidebar").getBoundingClientRect();
      const privacyIcon = node.querySelector(
        '[data-setting-tab="privacy"] > .settings-nav-icon',
      );
      const videoIcon = node.querySelector(
        '[data-setting-tab="video"] > .settings-nav-icon use',
      );
      return {
        host: [node.getBoundingClientRect().x, node.getBoundingClientRect().y,
          node.getBoundingClientRect().width, node.getBoundingClientRect().height],
        shell: [shell.x, shell.y, shell.width, shell.height],
        categories: [categories.x, categories.y, categories.width, categories.height],
        privacyTransform: privacyIcon ? getComputedStyle(privacyIcon).transform : "",
        videoIcon: videoIcon?.getAttribute("href") || "",
        theme: document.documentElement.dataset.theme,
      };
    });
    assert.deepEqual(desktop.host, [270, 44, 1010, 756]);
    assert.deepEqual(desktop.categories.slice(0, 1), [270]);
    assert.equal(desktop.categories[2], 256);
    assert.equal(desktop.privacyTransform, "matrix(1.15, 0, 0, 1.15, 0, 0)");
    assert.equal(desktop.videoIcon, "/ts-icons.svg#stream_playing");
    assert.equal(desktop.theme, "light");

    await activity.locator('[data-setting-tab="os"]').click();
    const osPage = activity.locator('[data-setting-page="os"]');
    await osPage.waitFor({ state: "visible" });
    const osHideWindow = osPage.locator('[data-native-select="os-hide-window"]');
    await osHideWindow.locator("[data-native-select-trigger]").click();
    await osHideWindow.locator(
      '[data-native-select-option="this-is-crazy"]',
    ).click();
    const osWarning = osHideWindow.locator("[data-native-select-warning]");
    const osWarningConfirm = osWarning.locator(
      "[data-native-select-warning-confirm]",
    );
    const osWarningAccept = osWarning.locator(
      "[data-native-select-warning-accept]",
    );
    await osWarning.waitFor({ state: "visible" });
    assert.equal(
      await osWarningConfirm.evaluate(node => node.tagName),
      "INPUT",
    );
    assert.equal(
      await osWarningConfirm.evaluate(node => node.classList.contains(
        "ts-checkbox-native-control",
      )),
      true,
    );
    assert.equal(await osWarningAccept.isDisabled(), true);
    await osWarningConfirm.click();
    assert.equal(await osWarningConfirm.isChecked(), true);
    assert.equal(
      await osWarning.locator(".ts-checkbox-background").evaluate(node =>
        node.classList.contains("checked")
      ),
      true,
    );
    assert.equal(await osWarningAccept.isEnabled(), true);
    await osWarningAccept.click();
    await osWarning.waitFor({ state: "hidden" });
    assert.equal(
      await osHideWindow.locator(
        'input[type="hidden"][name="settings.os.windows.hide_in_taskbar.mode"]',
      ).inputValue(),
      "this-is-crazy",
    );

    const boundaries = {};
    for (const width of [899, 900, 901]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(50);
      boundaries[width] = await activity.evaluate(node => {
        const host = node.getBoundingClientRect();
        const categorySidebar = document.querySelector(".settings-sidebar");
        const categories = categorySidebar.getBoundingClientRect();
        const nav = document.querySelector(".settings-nav").getBoundingClientRect();
        const firstItem = document.querySelector(
          '.settings-nav-item:not([disabled])',
        );
        const icon = firstItem?.querySelector(".settings-nav-icon");
        const label = firstItem?.querySelector(".settings-nav-label");
        const close = document.querySelector(".settings-close");
        return {
          host: [host.x, host.y, host.width, host.height],
          categories: [categories.x, categories.y, categories.width, categories.height],
          navWidth: nav.width,
          rowHeight: firstItem?.getBoundingClientRect().height || 0,
          rowIconWidth: icon?.getBoundingClientRect().width || 0,
          labelDisplay: label ? getComputedStyle(label).display : "",
          closeVisible: Boolean(close && close.getClientRects().length),
          categoryOwner: categorySidebar.parentElement.hasAttribute(
            "data-settings-category-sidebar-host",
          ) ? "rail" : "activity",
        };
      });
    }
    assert.deepEqual(boundaries[899].host, [0, 44, 899, 756]);
    assert.deepEqual(boundaries[899].categories, [0, 44, 270, 756]);
    assert.equal(boundaries[899].navWidth, 262);
    assert.equal(boundaries[899].rowHeight, 28);
    assert.equal(boundaries[899].rowIconWidth, 22);
    assert.notEqual(boundaries[899].labelDisplay, "none");
    assert.equal(boundaries[899].closeVisible, true);
    assert.equal(boundaries[899].categoryOwner, "rail");
    assert.deepEqual(boundaries[900].host, [270, 44, 630, 756]);
    assert.deepEqual(boundaries[900].categories, [270, 44, 270, 756]);
    assert.equal(boundaries[900].closeVisible, false);
    assert.equal(boundaries[900].categoryOwner, "activity");
    assert.deepEqual(boundaries[901].host, [270, 44, 631, 756]);
    assert.deepEqual(boundaries[901].categories, [270, 44, 240.234375, 756]);
    assert.equal(boundaries[901].closeVisible, false);
    assert.equal(boundaries[901].categoryOwner, "activity");

    await page.setViewportSize({ width: 854, height: 521 });
    await page.waitForTimeout(100);
    const narrow = await activity.evaluate(node => {
      const categorySidebar = document.querySelector(".settings-sidebar");
      const categories = categorySidebar.getBoundingClientRect();
      const main = node.querySelector(".settings-main").getBoundingClientRect();
      return {
        host: [node.getBoundingClientRect().x, node.getBoundingClientRect().y,
          node.getBoundingClientRect().width, node.getBoundingClientRect().height],
        categories: [categories.x, categories.y, categories.width, categories.height],
        main: [main.x, main.y, main.width, main.height],
        categoryOwner: categorySidebar.parentElement.hasAttribute(
          "data-settings-category-sidebar-host",
        ) ? "rail" : "activity",
      };
    });
    assert.deepEqual(narrow.host, [0, 44, 854, 477]);
    assert.equal(narrow.categories[0], 0);
    assert.equal(narrow.categories[2], 270);
    assert.equal(narrow.main[0], 270);
    assert.equal(narrow.categoryOwner, "rail");
    await page.screenshot({ path: screenshotPath });

    await page.setViewportSize({ width: 720, height: 800 });
    await page.waitForTimeout(100);
    const compact720 = await activity.evaluate(node => {
      const categories = node.querySelector(".settings-sidebar").getBoundingClientRect();
      const nav = node.querySelector(".settings-nav").getBoundingClientRect();
      const firstItem = node.querySelector(".settings-nav-item:not([disabled])");
      const icon = firstItem?.querySelector(".settings-nav-icon");
      return {
        categoriesWidth: categories.width,
        navWidth: nav.width,
        rowHeight: firstItem?.getBoundingClientRect().height || 0,
        rowIconWidth: icon?.getBoundingClientRect().width || 0,
        labelDisplay: getComputedStyle(
          firstItem.querySelector(".settings-nav-label"),
        ).display,
      };
    });
    assert.equal(compact720.categoriesWidth, 205);
    assert.equal(compact720.navWidth, 197);
    assert.equal(compact720.rowHeight, 28);
    assert.equal(compact720.rowIconWidth, 22);
    assert.notEqual(compact720.labelDisplay, "none");

    await page.setViewportSize({ width: 600, height: 800 });
    await page.waitForTimeout(100);
    const compact600 = await activity.evaluate(node => {
      const categories = node.querySelector(".settings-sidebar").getBoundingClientRect();
      const nav = node.querySelector(".settings-nav").getBoundingClientRect();
      const firstItem = node.querySelector(".settings-nav-item:not([disabled])");
      const icon = firstItem?.querySelector(".settings-nav-icon");
      const label = firstItem?.querySelector(".settings-nav-label");
      return {
        categoriesWidth: categories.width,
        navWidth: nav.width,
        rowIconWidth: icon?.getBoundingClientRect().width || 0,
        labelDisplay: label ? getComputedStyle(label).display : "",
      };
    });
    assert.deepEqual(compact600, {
      categoriesWidth: 62,
      navWidth: 54,
      rowIconWidth: 33,
      labelDisplay: "none",
    });

    await activity.locator(".settings-close").click();
    await activity.waitFor({ state: "hidden" });
    assert.equal(
      await page.locator("#app").getAttribute("data-settings-open"),
      null,
    );
    assert.equal(await page.locator("#app").getAttribute("data-settings-surface"), null);
    assert.equal(
      await page.locator("#main-screen").getAttribute("data-settings-open"),
      null,
    );
    assert.equal(await activity.getAttribute("data-settings-surface"), null);
    assert.equal(await page.locator("#directory").getAttribute("data-settings-open"), "false");
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    assert.equal(await trigger.getAttribute("aria-pressed"), "false");
    assert.equal(await trigger.evaluate(node => node.classList.contains("active")), false);
    assert.equal(await page.locator("#main-screen > .layout").isVisible(), true);
    await page.waitForTimeout(50);
    const restoredTrigger = page.locator(
      "#main-screen [data-open-settings]:visible",
    ).last();
    assert.equal(
      await restoredTrigger.evaluate(node => document.activeElement === node),
      true,
      "Closing Settings must restore focus to its trigger",
    );

    await page.setViewportSize({ width: 390, height: 800 });
    const activityDestinations = [];
    for (const panelId of ["channels-panel", "clients-panel", "chat-panel"]) {
      await page.locator("#main-screen [data-open-settings]:visible").last().click();
      await activity.waitFor({ state: "visible" });
      await activity.locator("[data-setting-tab]:visible").first().focus();
      await page.locator(`.mobile-tab[data-panel="${panelId}"]`).evaluate(node => {
        node.click();
      });
      await activity.waitFor({ state: "hidden" });
      await page.waitForFunction(
        nextPanel => document.activeElement?.dataset?.panel === nextPanel,
        panelId,
      );
      activityDestinations.push({
        panelId,
        focused: true,
        active: await page.locator(`.mobile-tab[data-panel="${panelId}"]`)
          .evaluate(node => node.classList.contains("active")),
      });
    }

    await page.locator("#main-screen [data-open-settings]:visible").last().click();
    await activity.waitFor({ state: "visible" });
    await activity.locator("[data-setting-tab]:visible").first().focus();
    await page.locator("#disconnect-btn").evaluate(node => node.click());
    await activity.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.id === "f-addr");
    assert.equal(
      await page.locator("#app").getAttribute("data-settings-open"),
      null,
    );
    assert.deepEqual(pageErrors, []);

    const report = {
      realTS3: true,
      baseUrl,
      activityModel: "region",
      desktop,
      narrow,
      boundaries,
      compact720,
      compact600,
      osWarningCheckboxInteractive: true,
      activityDestinations,
      disconnectFocusDestination: "f-addr",
      theme: "light",
      closesToPreviousActivity: true,
      focusRestored: true,
      sourceHashes: {
        index: sha256(diskIndex),
        main: sha256(diskMain),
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
