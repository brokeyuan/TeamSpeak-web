import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { chromium } from "file:///E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core/index.mjs";

const baseUrl = process.argv[2] || "http://127.0.0.1:2027";
const evidencePath = resolve(
  process.argv[3] || "artifacts/ts6-web-video-settings-20261214.json",
);

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});

function installVideoCapabilities() {
  const codecs = ["AV1", "H264", "VP9", "VP8"].map(codec => ({ mimeType: "video/" + codec }));
  if (sessionStorage.getItem("noCapabilities")) {
    for (const api of ["RTCRtpSender", "RTCRtpReceiver", "VideoEncoder", "VideoDecoder"]) {
      Object.defineProperty(window, api, { configurable: true, value: undefined });
    }
    return;
  }
  for (const api of ["RTCRtpSender", "RTCRtpReceiver"]) {
    Object.defineProperty(window, api, {
      configurable: true,
      value: { getCapabilities: () => ({ codecs }) },
    });
  }
  for (const api of ["VideoEncoder", "VideoDecoder"]) {
    Object.defineProperty(window, api, {
      configurable: true,
      value: {
        async isConfigSupported({ codec }) {
          if (api === "VideoEncoder" && codec.startsWith("av01")) {
            throw new Error("AV1 unavailable");
          }
          if (api === "VideoEncoder" && codec.startsWith("avc1") &&
              sessionStorage.getItem("delayH264") && !window.probeRestored) {
            window.probeStarted = true;
            await new Promise(resolve => { window.releaseProbe = resolve; });
            window.probeFinished = true;
            return { supported: false };
          }
          return { supported: true };
        },
      },
    });
  }
  window.addEventListener("tsweb:video-runtime-changed", event => {
    window.__tsVideoState = event.detail;
  });
  localStorage.setItem("tsweb_language", "zh_Hans");
}

async function openVideoSettings(page) {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator("#connect-screen [data-open-settings]").click();
  const dialog = page.locator("#settings-dialog");
  await dialog.locator('[data-setting-tab="video"]').click();
  const videoPage = dialog.locator('[data-setting-page="video"]');
  await videoPage.waitFor({ state: "visible" });
  return videoPage;
}

function storedEncoder(page) {
  return page.evaluate(() => JSON.parse(
    localStorage.getItem("tsweb_video_codec_overrides_v1"),
  ).encoders?.h264);
}

function optionSnapshot(videoPage) {
  return videoPage.locator("[data-video-codec]").evaluateAll(nodes =>
    nodes.map(node => ({
      codec: node.dataset.videoCodec,
      rows: [...node.querySelectorAll(".ts-video-codec-row")].map(row => ({
        direction: row.querySelector(".ts-video-codec-label span")?.textContent?.trim() || "",
        options: [...row.querySelectorAll("[data-video-coder-option]")].map(option =>
          option.textContent.trim(),
        ),
      })),
    })),
  );
}

try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });
  await context.addInitScript(installVideoCapabilities);

  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.setDefaultTimeout(6000);
  const videoPage = await openVideoSettings(page);
  const expander = videoPage.locator("[data-video-expander]");
  const h264 = videoPage.locator('[data-video-combobox][data-codec="h264"][data-direction="encoders"]');
  const trigger = h264.locator("[data-video-combobox-trigger]");
  const gear = videoPage.locator('[data-video-open-advanced][data-direction="encoders"][data-codec="h264"]');
  const openH264 = videoPage.locator('[data-video-toggle="openh264"]');
  const hardware = videoPage.locator('[data-video-toggle="hardware"]');
  await h264.waitFor({ state: "attached" });
  const initial = await page.evaluate(() => window.__tsVideoState);
  assert.equal(initial.capabilities.status, "ready");
  assert.equal(initial.capabilities.webCodecsEncoders.av1, false);
  assert.equal(initial.capabilities.rtpEncoders.av1, true);
  assert.equal(initial.capabilities.webCodecsEncoders.h264, true);
  assert.equal(initial.openH264.loaded, true);
  assert.equal(await openH264.isChecked(), true);
  assert.equal(await hardware.isChecked(), true);
  assert.equal(await expander.getAttribute("aria-expanded"), "false");
  await expander.click();
  const withHardware = await optionSnapshot(videoPage);
  assert.deepEqual(withHardware.map(item => item.codec), ["av1", "h264", "vp9", "vp8"]);
  assert.equal(withHardware[0].rows[0].options.length, 1);
  assert.equal(withHardware[1].rows[0].options.length, 3);
  const hardwareSwitch = videoPage.locator('[data-video-toggle-row="hardware"] .ts-toggle');
  await hardwareSwitch.click();
  assert.equal(await hardware.isChecked(), false);
  const withoutHardware = await optionSnapshot(videoPage);
  assert.ok(withoutHardware.every(codec => codec.rows.every(row => row.options.length === 1)));
  assert.equal(await trigger.isDisabled(), true);
  await hardwareSwitch.click();
  assert.deepEqual(await optionSnapshot(videoPage), withHardware);
  await videoPage.locator('[data-video-toggle-row="openh264"] .ts-toggle').click();
  assert.equal(await openH264.isChecked(), false);
  assert.equal(await page.evaluate(() => window.__tsVideoState.openH264.enabled), false);

  await trigger.click();
  await h264.locator('[data-coder="h264_qsv"]').click();
  assert.equal(await gear.getAttribute("data-coder"), "h264_qsv");
  await trigger.press("Home");
  await page.keyboard.press("Enter");
  assert.equal(await gear.getAttribute("data-coder"), "h264_nvenc");
  await gear.click();
  const advanced = videoPage.locator('[data-video-view="advanced"]');
  const boolSwitch = advanced.locator('[data-video-option="a53cc"] .ts-toggle');
  const resetBool = advanced.locator('[data-video-reset-option="a53cc"]');
  const resetAll = advanced.locator("[data-video-reset-all]");
  const number = advanced.locator('[data-video-option="aq-strength"] [data-video-number-input]');
  const menu = advanced.locator('[data-video-option="2pass"] [data-video-option-combobox-trigger]');
  await advanced.waitFor({ state: "visible" });
  const advancedOptions = await advanced.locator("[data-video-option]").count();
  assert.equal(advancedOptions, 36);
  await boolSwitch.click();
  assert.equal(await resetBool.isVisible(), true);
  assert.equal((await storedEncoder(page)).coders.h264_nvenc.a53cc, true);
  await number.fill("10");
  await number.press("Enter");
  assert.equal((await storedEncoder(page)).coders.h264_nvenc["aq-strength"], 10);
  await number.fill("9");
  await number.press("Enter");
  assert.equal(await resetAll.isEnabled(), true);
  await resetBool.click();
  assert.equal(await resetAll.isDisabled(), true);
  assert.equal(await resetBool.isVisible(), false);
  await menu.click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  assert.equal((await storedEncoder(page)).coders.h264_nvenc["2pass"], 0);
  await menu.click();
  await page.keyboard.press("Escape");
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  assert.equal(await advanced.isVisible(), true);
  await page.keyboard.press("Escape");
  assert.equal(await gear.evaluate(node => node === document.activeElement), true);
  const persisted = await storedEncoder(page);
  await openVideoSettings(page);
  await h264.waitFor({ state: "attached" });
  assert.deepEqual(await storedEncoder(page), persisted);
  assert.equal(await openH264.isChecked(), false);
  await expander.click();
  await gear.click();
  assert.match(await menu.innerText(), /Disabled/);
  await resetAll.click();
  assert.deepEqual(await storedEncoder(page), { preferred: "h264_nvenc" });
  assert.equal(await resetAll.isDisabled(), true);
  await page.keyboard.press("Escape");
  assert.equal(await gear.evaluate(node => node === document.activeElement), true);

  let requests = 0;
  await page.route("**/video-coders.json", route => {
    requests += 1;
    if (requests === 1) return route.fulfill({ status: 503 });
    if (requests === 2) return route.fulfill({ json: { encoders: [], decoders: {} } });
    return route.continue();
  });
  await openVideoSettings(page);
  const failure = videoPage.locator(".ts-video-load-error");
  await failure.waitFor({ state: "visible" });
  const failureMessage = await videoPage.locator("[data-video-open-h264-status]").innerText();
  assert.match(failureMessage, /未能加载/);
  await expander.click();
  await failure.waitFor({ state: "visible" });
  assert.equal(requests, 2);
  await expander.click();
  await expander.click();
  await trigger.waitFor({ state: "visible" });
  assert.equal(requests, 3);
  assert.equal(await failure.count(), 0);
  assert.equal(await videoPage.locator("[data-video-open-h264-status]").isVisible(), false);
  // Delay the first encoder probe past page restoration. Only the restored
  // page's encoder capabilities should survive the next hardware toggle.
  await page.evaluate(() => sessionStorage.setItem("delayH264", "1"));
  await openVideoSettings(page);
  await page.waitForFunction(() => window.probeStarted);
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    window.probeRestored = true;
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await h264.waitFor({ state: "attached" });
  assert.equal(requests, 5);
  await page.evaluate(() => window.releaseProbe());
  await page.waitForFunction(() => window.probeFinished);
  await expander.click();
  await hardwareSwitch.click();
  await hardwareSwitch.click();
  const restored = await optionSnapshot(videoPage);
  assert.deepEqual(restored, withHardware);

  await page.evaluate(() => {
    sessionStorage.removeItem("delayH264");
    sessionStorage.setItem("noCapabilities", "1");
  });
  await openVideoSettings(page);
  await failure.waitFor({ state: "visible" });
  await page.evaluate(() => {
    sessionStorage.removeItem("noCapabilities");
  });
  await page.evaluate(installVideoCapabilities);
  await expander.click();
  await trigger.waitFor({ state: "visible" });
  const recovered = await optionSnapshot(videoPage);
  assert.deepEqual(recovered, withHardware);
  assert.equal(requests, 7);
  assert.deepEqual(pageErrors, []);
  const evidence = {
    baseUrl,
    viewport: page.viewportSize(),
    initial,
    withoutHardware,
    withHardware,
    advancedOptions,
    persisted,
    failureMessage,
    requests,
    restored,
    recovered,
    pageErrors,
  };

  await mkdir(dirname(evidencePath), { recursive: true });
  await writeFile(evidencePath, JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify(evidence, null, 2));
} finally {
  await browser.close();
}
