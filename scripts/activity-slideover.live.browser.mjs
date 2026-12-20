import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const evidenceDirectory = join(
  repoRoot,
  "docs/specs/browser-voice/evidence",
);
const resultPath = join(
  evidenceDirectory,
  "activity-slideover-2027.json",
);
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2027/";
const chromePath = "C:/Program Files/Google/Chrome/Application/chrome.exe";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function waitForFrame(frames, predicate) {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const frame = frames.find(predicate);
    if (frame) return frame;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error("Expected live TeamSpeak bridge frame was not received");
}

async function enterConnectedClient(page, frames) {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });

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
  if (await createAccount.isVisible().catch(() => false)) {
    await createAccount.click();
  }
  await page.locator("#entry-continue-guest").click();
  await page.locator("#entry-stage-theme").waitFor({ state: "visible" });
  await page.locator("#entry-theme-continue").click();
  await page.locator("#entry-stage-finish").waitFor({ state: "visible" });
  await page.locator("#entry-finish-setup").click();
  await page.locator("#f-nickname").fill("Slideover Parity QA");
  await page.locator("#connect-btn").click();
  await waitForFrame(frames, frame => frame.type === "connected");
  const currentChannel = page.locator("#channel-tree .channel-item.is-current").first();
  await currentChannel.waitFor();
  await currentChannel.click();
  await page.waitForTimeout(180);
}

async function openSlideover(page) {
  await page.locator("#show-server-info").click();
  const root = page.locator("#activity-slideover");
  await root.waitFor({ state: "visible" });
  await page.waitForTimeout(260);
  return root;
}

async function dragHandle(page, deltaX, { release = true } = {}) {
  const handle = page.locator("[data-activity-slideover-resize-handle]");
  const box = await handle.boundingBox();
  assert.ok(box, "Expected the slideover resize handle");
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + deltaX, startY, { steps: 8 });
  await page.waitForTimeout(50);
  if (release) await page.mouse.up();
  return { startX, startY };
}

async function main() {
  await mkdir(evidenceDirectory, { recursive: true });
  const [diskMain, diskModule, diskCss, diskHtml] = await Promise.all([
    readFile(join(repoRoot, "public/js/main.js"), "utf8"),
    readFile(join(repoRoot, "public/js/activity-slideover.js"), "utf8"),
    readFile(join(repoRoot, "public/css/ts-details.css"), "utf8"),
    readFile(join(repoRoot, "public/index.html"), "utf8"),
  ]);
  const [servedMain, servedModule, servedCss, servedHtml] = await Promise.all([
    fetch(new URL("js/main.js", baseUrl)).then(response => response.text()),
    fetch(new URL("js/activity-slideover.js", baseUrl)).then(response => response.text()),
    fetch(new URL("css/ts-details.css", baseUrl)).then(response => response.text()),
    fetch(baseUrl).then(response => response.text()),
  ]);
  assert.equal(sha256(servedMain), sha256(diskMain), "2027 is not serving main.js");
  assert.equal(sha256(servedModule), sha256(diskModule), "2027 is not serving the slideover module");
  assert.equal(sha256(servedCss), sha256(diskCss), "2027 is not serving ts-details.css");
  assert.equal(sha256(servedHtml), sha256(diskHtml), "2027 is not serving index.html");

  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  const pageErrors = [];
  const consoleErrors = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    const frames = [];
    page.on("websocket", socket => {
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload !== "string") return;
        frames.push(JSON.parse(payload));
      });
    });
    await page.addInitScript(() => {
      localStorage.setItem("tsweb_language", "en");
    });

    await enterConnectedClient(page, frames);
    const root = await openSlideover(page);
    const openBox = await root.boundingBox();
    assert.ok(openBox);
    assert.equal(Math.round(openBox.width), 480);
    assert.equal(Math.round(openBox.height), 756);
    assert.equal(await root.evaluate(node => node.style.transition), "0.2s");
    assert.equal(
      await page.locator('[data-activity-slideover-edge="expand"] p').textContent(),
      "Expand",
    );
    assert.equal(
      await page.locator('[data-activity-slideover-edge="close"] p').textContent(),
      "Close",
    );
    assert.equal(
      await page.locator("[data-activity-slideover-resize-handle]")
        .getAttribute("aria-valuemin"),
      "260",
    );
    assert.equal(
      await page.locator("[data-activity-slideover-resize-handle]")
        .getAttribute("aria-valuemax"),
      "1010",
    );
    assert.equal(
      await page.locator("[data-activity-slideover-resize-handle]")
        .getAttribute("aria-valuenow"),
      "480",
    );
    assert.equal(
      await page.locator("#channel-details").evaluate(node =>
        node.classList.contains("tsv-activity-overlaid"),
      ),
      true,
    );

    const handleBox = await page.locator("[data-activity-slideover-resize-handle]")
      .boundingBox();
    const grabberBox = await page.locator(
      "[data-activity-slideover-resize-handle] .tsv-resize-handle-grabber",
    ).boundingBox();
    assert.ok(handleBox);
    assert.ok(grabberBox);
    assert.equal(Math.round(handleBox.width), 9);
    assert.equal(Math.round(grabberBox.width), 2);
    assert.equal(Math.round(grabberBox.height), 60);
    assert.deepEqual(
      await page.locator("#activity-slideover-edges").evaluate(node => {
        const style = getComputedStyle(node);
        return {
          top: style.top,
          height: style.height,
        };
      }),
      { top: "44px", height: "756px" },
    );

    await page.screenshot({
      path: join(evidenceDirectory, "activity-slideover-open-1280x800.png"),
    });

    await page.setViewportSize({ width: 854, height: 521 });
    await page.waitForTimeout(260);
    assert.equal(Math.round((await root.boundingBox()).width), 260);

    await page.setViewportSize({ width: 521, height: 521 });
    await page.waitForTimeout(260);
    assert.equal(Math.round((await root.boundingBox()).width), 260);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(260);
    assert.equal(Math.round((await root.boundingBox()).width), 480);

    await dragHandle(page, -80, { release: false });
    assert.deepEqual(
      await root.evaluate(node => ({
        property: getComputedStyle(node).transitionProperty,
        duration: getComputedStyle(node).transitionDuration,
      })),
      { property: "all", duration: "0s" },
    );
    assert.equal(
      await root.evaluate(node => node.classList.contains("is-dragging")),
      true,
    );
    const edgesDuringNormalDrag = await page.locator("#activity-slideover-edges")
      .evaluate(node => ({
        hidden: node.hidden,
        visibleClass: node.classList.contains("is-visible"),
        expandHighlighted: node.querySelector(
          '[data-activity-slideover-edge="expand"]',
        ).classList.contains("highlighted"),
      }));
    assert.deepEqual(edgesDuringNormalDrag, {
      hidden: false,
      visibleClass: true,
      expandHighlighted: false,
    });
    await page.mouse.up();
    await page.waitForTimeout(260);
    assert.equal(Math.round((await root.boundingBox()).width), 480);
    assert.equal(await root.evaluate(node => node.style.right), "0px");

    await dragHandle(page, 365, { release: false });
    assert.equal(
      await page.locator('[data-activity-slideover-edge="close"]')
        .evaluate(node => node.classList.contains("highlighted")),
      false,
    );
    await page.mouse.up();
    await page.waitForTimeout(260);
    assert.equal(Math.round((await root.boundingBox()).width), 480);

    await dragHandle(page, 366, { release: false });
    assert.equal(
      await page.locator('[data-activity-slideover-edge="close"]')
        .evaluate(node => node.classList.contains("highlighted")),
      true,
    );
    await page.screenshot({
      path: join(
        evidenceDirectory,
        "activity-slideover-drag-close-highlight-1280x800.png",
      ),
    });
    await page.mouse.up();
    assert.equal(await root.evaluate(node => node.style.transition), "0.2s");
    await root.waitFor({ state: "hidden" });
    assert.equal(
      await page.locator("#channel-details").evaluate(node =>
        node.classList.contains("tsv-activity-overlaid"),
      ),
      false,
    );

    await openSlideover(page);
    await dragHandle(page, -421, { release: false });
    assert.equal(
      await page.locator('[data-activity-slideover-edge="expand"]')
        .evaluate(node => node.classList.contains("highlighted")),
      false,
    );
    await page.mouse.up();
    await page.waitForTimeout(260);
    assert.equal(Math.round((await root.boundingBox()).width), 480);

    await dragHandle(page, -422, { release: false });
    assert.equal(
      await page.locator('[data-activity-slideover-edge="expand"]')
        .evaluate(node => node.classList.contains("highlighted")),
      true,
    );
    await page.screenshot({
      path: join(
        evidenceDirectory,
        "activity-slideover-drag-expand-highlight-1280x800.png",
      ),
    });
    await page.mouse.up();
    await root.waitFor({ state: "hidden" });
    await page.locator("#server-information-workspace:not([hidden])").waitFor();
    assert.equal(
      await page.locator("#main-screen").getAttribute("data-server-information-open"),
      "",
    );

    assert.deepEqual(pageErrors, []);
    const report = {
      realTS3: true,
      baseUrl,
      sourceHashes: {
        main: sha256(diskMain),
        module: sha256(diskModule),
        css: sha256(diskCss),
        html: sha256(diskHtml),
      },
      geometry: {
        width1280: 480,
        height1280: 756,
        width854: 260,
        width521: 260,
        resizeHandleWidth: 9,
        grabberWidth: 2,
        grabberHeight: 60,
      },
      drag: {
        transitionWhileDragging: "all 0s",
        edgesShown: true,
        closeHighlightAtDelta365: false,
        closeHighlightAtDelta366: true,
        closeTransitionOnRelease: "0.2s",
        expandHighlightAtDelta421: false,
        expandHighlightAtDelta422: true,
        expandedToServerInformation: true,
      },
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
