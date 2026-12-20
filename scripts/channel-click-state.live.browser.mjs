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
  join(artifactDirectory, "ts6-channel-click-state-2027.json");
const screenshotPath = join(artifactDirectory, "ts6-channel-click-state-narrow-2027.png");

const parsedBaseUrl = new URL(baseUrl);
assert(
  ["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname),
  "This live fixture only accepts a loopback TeamSpeak bridge",
);

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function waitForFrame(frames, start, predicate) {
  for (let attempt = 0; attempt < 240; attempt++) {
    const frame = frames.slice(start).find(predicate);
    if (frame) return frame;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error("Expected live TeamSpeak bridge frame was not received");
}

async function main() {
  await mkdir(artifactDirectory, { recursive: true });
  const [diskMain, diskExplicitClick, servedMain, servedExplicitClick] = await Promise.all([
    readFile(join(repoRoot, "public/js/main.js"), "utf8"),
    readFile(join(repoRoot, "public/js/explicit-click.js"), "utf8"),
    fetch(new URL("js/main.js", baseUrl)).then(response => response.text()),
    fetch(new URL("js/explicit-click.js", baseUrl)).then(response => response.text()),
  ]);
  assert.equal(sha256(servedMain), sha256(diskMain), "2027 is not serving the verified main.js");
  assert.equal(
    sha256(servedExplicitClick),
    sha256(diskExplicitClick),
    "2027 is not serving the verified explicit-click.js",
  );

  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const pageErrors = [];
  const consoleErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    const frames = [];
    page.on("websocket", socket => {
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload !== "string") return;
        const frame = JSON.parse(payload);
        Object.defineProperty(frame, "__receivedAt", {
          value: Date.now(),
          enumerable: false,
        });
        frames.push(frame);
      });
    });

    await page.addInitScript(() => {
      localStorage.setItem("tsweb_language", "en");
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Read-only click-state QA", "NotAllowedError");
      };
      window.__tswebAudioDiagnostics = [];
      const NativeAudio = window.Audio;
      function DiagnosticAudio(...args) {
        const audio = new NativeAudio(...args);
        window.__tswebAudioDiagnostics.push({
          src: audio.src,
          startedAt: performance.now(),
        });
        return audio;
      }
      DiagnosticAudio.prototype = NativeAudio.prototype;
      Object.setPrototypeOf(DiagnosticAudio, NativeAudio);
      window.Audio = DiagnosticAudio;
    });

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
    await page.locator("#f-nickname").fill("Channel Click State QA");
    await page.locator("#connect-btn").click();
    const connected = await waitForFrame(frames, 0, frame => frame.type === "connected");
    await page.locator("#channel-tree .channel-item.is-current").first().waitFor();

    const currentCid = await page.locator("#channel-tree .channel-item.is-current").first()
      .getAttribute("data-cid");
    const target = page.locator(
      "#channel-tree .channel-item:not(.is-current,.channel-spacer):visible",
    ).first();
    await target.waitFor();
    const targetCid = await target.getAttribute("data-cid");
    assert.ok(targetCid);

    const hideDetails = async () => {
      await page.locator("#show-server-info").click({ button: "right" });
      await page.getByRole("menuitem", { name: /Hide details|隐藏详情/i }).click();
    };
    await hideDetails();
    assert.equal(await page.locator("#main-screen").getAttribute("data-details-open"), "false");
    await target.click();
    assert.equal(await page.locator("#main-screen").getAttribute("data-details-open"), "false");
    await page.waitForTimeout(220);
    assert.equal(
      await page.locator("#main-screen").getAttribute("data-details-open"),
      "false",
      "Single must not open details before the 300ms explicit boundary",
    );
    await target.waitFor();
    await page.waitForTimeout(130);
    assert.equal(
      await page.locator("#main-screen").getAttribute("data-details-open"),
      "true",
      "SingleExplicit must open details when the right slot is hidden",
    );

    await hideDetails();
    const frameStart = frames.length;
    const audioStart = await page.evaluate(() => window.__tswebAudioDiagnostics.length);
    await target.click();
    assert.equal(await page.locator("#main-screen").getAttribute("data-details-open"), "false");
    await page.waitForTimeout(80);
    await target.click();
    const moved = await waitForFrame(
      frames,
      frameStart,
      frame => frame.type === "clientMoved" &&
        frame.id === connected.clid &&
        frame.cid === targetCid,
    );
    await page.locator(
      `#channel-tree .channel-item.is-current[data-cid="${targetCid}"]`,
    ).waitFor();
    const audio = await page.evaluate(
      start => window.__tswebAudioDiagnostics.slice(start),
      audioStart,
    );
    assert.equal(
      audio.filter(item => /\/sound\/channel_switched\.wav$/.test(item.src)).length,
      1,
      "A requested channel switch must play channel_switched.wav exactly once",
    );

    await page.setViewportSize({ width: 760, height: 768 });
    await page.locator('.mobile-tab[data-panel="channels-panel"]').click();
    const narrowTarget = page.locator(
      "#channel-tree .channel-item:not(.is-current,.channel-spacer):visible",
    ).first();
    await narrowTarget.waitFor();
    const narrowCid = await narrowTarget.getAttribute("data-cid");
    await narrowTarget.click();
    await page.waitForTimeout(340);
    assert.equal(
      await page.locator("#main-screen").getAttribute("data-mobile-panel"),
      "channels-panel",
      "A desktop mouse click in a narrow window must remain on the channel tree",
    );
    assert.equal(
      await page.locator(`#channel-tree .channel-item[data-cid="${narrowCid}"]`)
        .getAttribute("data-cid"),
      narrowCid,
    );
    await page.screenshot({ path: screenshotPath });

    await page.locator("#disconnect-btn").evaluate(button => button.click());
    await page.locator("#connect-btn").waitFor();
    assert.deepEqual(pageErrors, []);

    const report = {
      realTS3: true,
      baseUrl,
      sourceHashes: {
        main: sha256(diskMain),
        explicitClick: sha256(diskExplicitClick),
      },
      currentCid,
      targetCid,
      singleExplicitOpenedAfter300ms: true,
      doubleClickJoinedOnce: true,
      movedFrame: {
        cid: moved.cid,
        id: moved.id,
        invokerID: moved.invokerID,
        reasonID: moved.reasonID,
      },
      switchSoundCount: audio.filter(
        item => /\/sound\/channel_switched\.wav$/.test(item.src),
      ).length,
      narrowMouseStayedOnChannelTree: true,
      narrowTargetCid: narrowCid,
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
