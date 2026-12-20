import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const artifactDirectory = join(repoRoot, "artifacts");
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2027/";
const nickname = `TS6 Tree Width QA ${Date.now()}`;

async function readLayout(page) {
  return page.evaluate(() => {
    const layout = document.querySelector("#main-screen > .layout");
    const channels = layout?.querySelector(":scope > .channels-panel");
    const detail = layout?.querySelector(":scope > #channel-details");
    if (!layout || !channels || !detail) return null;
    const rect = element => {
      const value = element.getBoundingClientRect();
      return {
        x: value.x,
        y: value.y,
        width: value.width,
        height: value.height,
      };
    };
    return {
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio,
      },
      gridTemplateColumns: getComputedStyle(layout).gridTemplateColumns,
      channelsWidth: getComputedStyle(layout).getPropertyValue("--channels-width").trim(),
      layout: rect(layout),
      tree: rect(channels),
      detail: rect(detail),
    };
  });
}

async function main() {
  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    locale: "zh-CN",
  });
  await context.addInitScript(() => {
    localStorage.setItem("tsweb_first_launch_complete_v1", "1");
    localStorage.setItem("tsweb_terms_version", "8");
    localStorage.setItem("tsweb_theme", "light");
    localStorage.setItem("tsweb_language", "zh_Hans");
  });

  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.locator("#f-nickname").waitFor({ state: "visible" });
    await page.locator("#f-nickname").fill(nickname);
    await page.locator("#connect-btn").click();
    await page.locator("#channel-tree .channel-item.is-current").first().waitFor();

    const desktop = await readLayout(page);
    assert.ok(desktop, "desktop layout is missing");
    assert.ok(
      Math.abs(desktop.tree.width - 500) <= 1,
      `expected a native 500px default tree, got ${desktop.tree.width}px`,
    );
    assert.ok(
      Math.abs(desktop.detail.width - 510) <= 1,
      `expected a 510px detail pane, got ${desktop.detail.width}px`,
    );
    const desktopScreenshot = join(
      artifactDirectory,
      "ts6-tree-default-width-desktop-2027.png",
    );
    await page.screenshot({ path: desktopScreenshot, animations: "disabled" });

    await page.setViewportSize({ width: 854, height: 521 });
    await page.waitForFunction(() => {
      const tree = document.querySelector("#main-screen > .layout > .channels-panel");
      return tree && Math.abs(tree.getBoundingClientRect().width - 289) <= 1;
    });
    const constrained = await readLayout(page);
    assert.ok(constrained, "constrained layout is missing");
    assert.ok(
      Math.abs(constrained.tree.width - 289) <= 1,
      `expected the native 289px constrained tree, got ${constrained.tree.width}px`,
    );
    const constrainedScreenshot = join(
      artifactDirectory,
      "ts6-tree-default-width-constrained-2027.png",
    );
    await page.screenshot({
      path: constrainedScreenshot,
      animations: "disabled",
    });

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);

    const resultPath = join(
      artifactDirectory,
      "ts6-tree-default-width-2027.json",
    );
    await writeFile(resultPath, `${JSON.stringify({
      baseUrl,
      nickname,
      desktop: {
        viewport: desktop.viewport,
        gridTemplateColumns: desktop.gridTemplateColumns,
        channelsWidth: desktop.channelsWidth,
        tree: desktop.tree,
        detail: desktop.detail,
        screenshot: desktopScreenshot,
      },
      constrained: {
        viewport: constrained.viewport,
        gridTemplateColumns: constrained.gridTemplateColumns,
        channelsWidth: constrained.channelsWidth,
        tree: constrained.tree,
        detail: constrained.detail,
        screenshot: constrainedScreenshot,
      },
      pageErrors,
      consoleErrors,
      passed: true,
    }, null, 2)}\n`);
    console.log(JSON.stringify({
      resultPath,
      desktop: {
        gridTemplateColumns: desktop.gridTemplateColumns,
        tree: desktop.tree,
        detail: desktop.detail,
      },
      constrained: {
        gridTemplateColumns: constrained.gridTemplateColumns,
        tree: constrained.tree,
        detail: constrained.detail,
      },
      passed: true,
    }, null, 2));
  } finally {
    await page.locator("#disconnect-btn")
      .evaluate(button => button.click())
      .catch(() => {});
    await page.locator("#connect-btn").waitFor().catch(() => {});
    await context.close();
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
