import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, extname } from "node:path";
import { chromium } from "file:///E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core/index.mjs";

const baseUrl = process.argv[2] || "http://127.0.0.1:2027";
const requestedScreenshotPath = process.argv[3] ||
  "artifacts/settings-recovery-20261214/audio-1024x625-dpr1.5.png";
const screenshotPath = extname(requestedScreenshotPath)
  ? requestedScreenshotPath
  : `${requestedScreenshotPath}.png`;

function siblingPath(filePath, suffix, extension = extname(filePath) || ".png") {
  const currentExtension = extname(filePath);
  const stem = currentExtension
    ? filePath.slice(0, -currentExtension.length)
    : filePath;
  return `${stem}${suffix}${extension}`;
}

function viewportScreenshotPath(filePath, width, height, theme) {
  const extension = extname(filePath) || ".png";
  let stem = extension ? filePath.slice(0, -extension.length) : filePath;
  if (stem.endsWith("-1024x625-dpr1.5")) {
    stem = stem.slice(0, -"-1024x625-dpr1.5".length);
  }
  return `${stem}-${width}x${height}-${theme}${extension}`;
}

const topScreenshotPath = siblingPath(screenshotPath, "-top");
const topLightScreenshotPath = siblingPath(screenshotPath, "-top-light");
const failureScreenshotPath = siblingPath(screenshotPath, "-failure");
const reportPath = siblingPath(screenshotPath, "-report", ".json");
const failureReportPath = siblingPath(screenshotPath, "-failure", ".json");
const PTT_DELAY_VIEWPORTS = [
  { width: 320, height: 740 },
  { width: 360, height: 740 },
  { width: 421, height: 740 },
];
const narrowScreenshotPaths = Object.fromEntries(
  PTT_DELAY_VIEWPORTS.map(({ width, height }) => [
    width,
    viewportScreenshotPath(screenshotPath, width, height, "light"),
  ]),
);

await mkdir(dirname(screenshotPath), { recursive: true });

let browser = null;
let page = null;
let pageErrors = [];
let currentPhase = "launch";
let selectorMetrics = null;
let pttDelayResults = [];

try {
  browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1024, height: 625 },
    deviceScaleFactor: 1.5,
  });
  page = await context.newPage();
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.addInitScript(() => {
    window.__audioDeviceCalls = {
      gum: 0,
      sink: 0,
      constraints: [],
      constraintsApplied: [],
      hotkeyEvents: 0,
    };
    window.addEventListener("tsweb:hotkey-changed", () => {
      window.__audioDeviceCalls.hotkeyEvents += 1;
    });
    const devices = [
      {
        deviceId: "default",
        groupId: "default",
        kind: "audioinput",
        label: "Default microphone",
      },
      {
        deviceId: "mic-test",
        groupId: "capture-group",
        kind: "audioinput",
        label: "Parity microphone",
      },
      {
        deviceId: "default",
        groupId: "default",
        kind: "audiooutput",
        label: "Default speakers",
      },
      {
        deviceId: "speaker-test",
        groupId: "playback-group",
        kind: "audiooutput",
        label: "Parity speakers",
      },
    ];
    let echoCancellation = true;
    const track = {
      kind: "audio",
      enabled: true,
      readyState: "live",
      stop() {
        this.readyState = "ended";
      },
      async applyConstraints(constraints) {
        window.__audioDeviceCalls.constraintsApplied.push({ ...constraints });
        if (typeof constraints.echoCancellation === "boolean") {
          echoCancellation = window.__echoCancellationSupported === true
            ? constraints.echoCancellation
            : false;
        }
      },
      getSettings() {
        return {
          deviceId: "mic-test",
          channelCount: 1,
          echoCancellation,
        };
      },
    };
    const stream = {
      getTracks: () => [track],
      getAudioTracks: () => [track],
      getVideoTracks: () => [],
    };
    const deviceListeners = new Set();
    const mediaDevices = {
      enumerateDevices: async () => devices,
      getUserMedia: async constraints => {
        window.__audioDeviceCalls.gum += 1;
        window.__audioDeviceCalls.constraints.push(constraints);
        return stream;
      },
      addEventListener(type, listener) {
        if (type === "devicechange") deviceListeners.add(listener);
      },
      removeEventListener(type, listener) {
        if (type === "devicechange") deviceListeners.delete(listener);
      },
    };
    window.__replaceAudioDevices = nextDevices => {
      devices.splice(0, devices.length, ...nextDevices);
      for (const listener of deviceListeners) listener();
    };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: mediaDevices,
    });

    window.__echoCancellationSupported = true;
    window.__setEchoCancellationSupport = supported => {
      window.__echoCancellationSupported = Boolean(supported);
    };
    window.__audioTestCommands = [];
    window.addEventListener("tsweb:audio-test-command", event => {
      event.stopImmediatePropagation();
      const { requestId, command } = event.detail || {};
      window.__audioTestCommands.push({
        command,
        pcmLength: event.detail?.pcm?.length || 0,
        loop: event.detail?.loop,
      });
      let result = true;
      if (command === "stopCapture") {
        result = new Float32Array(4800).fill(0.125);
      } else if (command === "getProcessingStatus") {
        result = {
          echoCancellation,
          echoCancellationSupported: window.__echoCancellationSupported,
          error: null,
        };
      }
      queueMicrotask(() => {
        window.dispatchEvent(new CustomEvent("tsweb:audio-test-result", {
          detail: { requestId, command, result, error: null },
        }));
      });
    }, true);
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#f-addr[readonly]", { state: "attached" });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("tsweb_language", "zh_Hans");
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#connect-screen [data-open-settings]");
  await page.locator("#connect-screen [data-open-settings]").click();

  const dialog = page.locator("#settings-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator('[data-setting-tab="audio"]').click();
  const audioPage = dialog.locator('[data-setting-page="audio"]');
  await audioPage.waitFor({ state: "visible" });

  const capture = audioPage.locator(
    '[data-audio-device-select="input"] [data-audio-device-trigger]',
  );
  const playback = audioPage.locator(
    '[data-audio-device-select="output"] [data-audio-device-trigger]',
  );
  await capture.waitFor({ state: "visible" });
  currentPhase = "audio-device-selector-height";
  selectorMetrics = await audioPage.evaluate(node => {
    const measure = role => {
      const root = node.querySelector(`[data-audio-device-select="${role}"]`);
      const trigger = root?.querySelector("[data-audio-device-trigger]");
      const arrow = trigger?.querySelector(".multiselect__select");
      const height = element => {
        const value = element?.getBoundingClientRect().height;
        return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
      };
      return {
        rootHeight: height(root),
        triggerHeight: height(trigger),
        arrowHeight: height(arrow),
      };
    };
    return {
      input: measure("input"),
      output: measure("output"),
    };
  });
  for (const role of ["input", "output"]) {
    assert.deepEqual(selectorMetrics[role], {
      rootHeight: 33,
      triggerHeight: 33,
      arrowHeight: 33,
    });
  }
  await page.screenshot({ path: topScreenshotPath });
  const topMetrics = await audioPage.evaluate(node => {
    const root = node.getBoundingClientRect();
    const scrollArea = node.querySelector(".settings-content")?.getBoundingClientRect();
    const cards = [...node.querySelectorAll(".ts-widget-wrapper")].map(card => {
      const rect = card.getBoundingClientRect();
      return {
        text: card.querySelector(".ts-widget-section-header")?.textContent?.trim() || "",
        rect: [rect.x, rect.y, rect.width, rect.height],
      };
    });
    return {
      root: [root.x, root.y, root.width, root.height],
      scrollArea: scrollArea
        ? [scrollArea.x, scrollArea.y, scrollArea.width, scrollArea.height]
        : null,
      cards,
      background: getComputedStyle(node).backgroundColor,
    };
  });
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "light";
  });
  await page.screenshot({ path: topLightScreenshotPath });
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await capture.click();
  assert.equal(
    await audioPage.locator(
      '[data-audio-device-select="input"] [data-audio-device-option="mic-test"]',
    ).count(),
    1,
  );
  await audioPage.locator(
    '[data-audio-device-select="input"] [data-audio-device-option="mic-test"]',
  ).click();
  await page.waitForFunction(() =>
    document.querySelector(".settings-audio-broadcast-card")
      ?.classList.contains("tsquickflash-enter-active") === true &&
    document.querySelector(".settings-audio-processing")
      ?.classList.contains("tsquickflash-enter-active") === true
  );
  assert.equal(
    await audioPage.locator(".settings-audio-device-card").first()
      .evaluate(node => node.classList.contains("tsquickflash-enter-active")),
    false,
  );
  await playback.click();
  await audioPage.locator(
    '[data-audio-device-select="output"] [data-audio-device-option="speaker-test"]',
  ).click();
  await page.waitForFunction(() =>
    document.querySelector(".settings-audio-volume-card")
      ?.classList.contains("tsquickflash-enter-active") === true
  );

  const pushToTalk = audioPage.locator(
    '[name="settings.audio.push_to_talk"]',
  );
  const pushToTalkToggle = audioPage.locator(
    '[data-ts-toggle-wrapper]:has(input[name="settings.audio.push_to_talk"]) .ts-toggle',
  );
  await pushToTalkToggle.click();
  assert.equal(await pushToTalk.isChecked(), true);
  const hotkeyAccess = audioPage.locator("[data-audio-hotkey-access]");
  assert.equal(await hotkeyAccess.isVisible(), false);

  await page.evaluate(() => {
    window.tswebCapabilities = { missingHotkeyAccess: true };
  });
  await pushToTalkToggle.click();
  await pushToTalkToggle.click();
  assert.equal(await hotkeyAccess.isVisible(), true);
  assert.deepEqual(
    await hotkeyAccess.evaluate(node => ({
      classes: [...node.classList],
      childClasses: [...node.children].map(child => child.className),
      iconHref: node.querySelector("[data-audio-visit-keybindings] use")
        ?.getAttribute("href") || "",
      buttonTag: node.querySelector("[data-audio-visit-keybindings]")?.tagName || "",
    })),
    {
      classes: [
        "ts-card-setting-container",
        "tsv-bar",
        "tsv-no-padding",
        "ts-card-subtitle",
        "settings-audio-hotkey-access",
      ],
      childClasses: [
        "tsv-bar-item tsv-is-destructive tsv-no-padding",
        "tsv-bar-item tsv-no-padding",
      ],
      iconHref: "/ts-icons.svg#keybindings",
      buttonTag: "BUTTON",
    },
  );
  await hotkeyAccess.locator("[data-audio-visit-keybindings]").click();
  assert.equal(
    await dialog.locator('[data-setting-page="shortcuts"]').isVisible(),
    true,
  );
  await dialog.locator('[data-setting-tab="audio"]').click();
  await audioPage.waitFor({ state: "visible" });

  await page.evaluate(() => {
    window.tswebCapabilities = { missingHotkeyAccess: false };
  });
  await pushToTalkToggle.click();
  await pushToTalkToggle.click();
  assert.equal(await hotkeyAccess.isVisible(), false);

  const editor = audioPage.locator("[data-ptt-hotkey-editor]");
  if (await editor.count() === 0) {
    console.error("PTT editor was not rendered", {
      pushToTalk: await pushToTalk.isChecked(),
      root: await audioPage.locator("[data-audio-ptt-editor-root]").evaluate(node => ({
        hidden: node.hidden,
        childCount: node.childElementCount,
        childTag: node.firstElementChild?.tagName || "",
        childClasses: node.firstElementChild?.className || "",
        childDataset: { ...(node.firstElementChild?.dataset || {}) },
        html: node.innerHTML.slice(0, 240),
      })),
      stored: await page.evaluate(() =>
        localStorage.getItem("tsweb_audio_processing_preferences")),
      pageErrors,
    });
  }
  await editor.waitFor({ state: "visible", timeout: 5000 });
  const row = editor.locator("[data-ptt-row]");
  const recordingIndicator = row.locator("[data-ptt-recording-status]");
  const hotkeyTitle = "设置 按键通话 (PTT) 热键";
  assert.equal(await editor.getByText(hotkeyTitle, { exact: true }).count(), 1);
  assert.equal(await row.locator(".ts-keybinds-hotkeys-entry-name").innerText(), hotkeyTitle);
  assert.equal(await recordingIndicator.isVisible(), false);
  await row.click();
  assert.equal(await recordingIndicator.isVisible(), true);
  await row.screenshot({ path: siblingPath(screenshotPath, "-recording") });
  assert.equal(await row.locator("[data-ptt-display]").innerText(), "请按组合键");
  assert.equal(await editor.locator("[data-ptt-confirm]").isVisible(), true);
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyV");
  await page.keyboard.up("Control");
  assert.match(await row.locator("[data-ptt-display]").textContent(), /Ctrl \+ V/);

  const denoiseToggle = audioPage.locator(
    '[data-ts-toggle-wrapper]:has(input[name="settings.audio.processing.denoise"]) .ts-toggle',
  );
  const denoise = audioPage.locator('[name="settings.audio.processing.denoise"]');
  const denoiseLevel = audioPage.locator(
    '[name="settings.audio.processing.denoise.level"]',
  );
  assert.equal(await denoise.isChecked(), false);
  assert.equal(await denoiseLevel.isDisabled(), true);
  await denoiseToggle.click();
  assert.equal(await denoise.isChecked(), true);
  assert.equal(await denoiseLevel.isDisabled(), false);
  assert.equal(await recordingIndicator.isVisible(), false);
  assert.equal(await editor.locator("[data-ptt-confirm]").isVisible(), false);
  assert.match(await row.locator("[data-ptt-display]").textContent(), /Ctrl \+ V/);
  assert.equal(
    await page.evaluate(() => window.__audioDeviceCalls.hotkeyEvents),
    1,
  );

  await audioPage.locator("[data-ptt-hotkey-editor]").waitFor({ state: "visible" });

  const vadMode = audioPage.locator('[name="settings.audio.vad.mode"]');
  await vadMode.selectOption("volume_gate");
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("tsweb:audio-level", {
      detail: { level: 0.1, db: -20 },
    }));
  });
  const vadMeter = audioPage.locator("[data-audio-vad-meter]");
  assert.equal(await vadMeter.evaluate(node => node.style.width), "30%");

  if (!await denoise.isChecked()) {
    await audioPage.locator(
      '[data-ts-toggle-wrapper]:has(input[name="settings.audio.processing.denoise"]) .ts-toggle',
    ).click();
  }
  assert.equal(await denoise.isChecked(), true);
  for (const [value, expected] of [
    ["0", "低"],
    ["1", "适中"],
    ["2", "高"],
    ["3", "非常高"],
  ]) {
    await denoiseLevel.fill(value);
    await denoiseLevel.dispatchEvent("input");
    await denoiseLevel.dispatchEvent("change");
    assert.equal(
      await denoiseLevel
        .locator("xpath=following-sibling::span//output")
        .textContent(),
      expected,
    );
  }

  const record = audioPage.locator("[data-audio-test-record]");
  const play = audioPage.locator("[data-audio-test-play]");
  const echoCancellationInput = audioPage.locator(
    '[name="settings.audio.processing.echo_reduction"]',
  );
  const echoCancellationToggle = audioPage.locator(
    '[data-ts-toggle-wrapper]:has(input[name="settings.audio.processing.echo_reduction"]) .ts-toggle',
  );
  const initialProcessingStatusReads = await page.evaluate(() =>
    window.__audioTestCommands.filter(
      command => command.command === "getProcessingStatus",
    ).length
  );
  await echoCancellationToggle.click();
  await page.waitForFunction(() =>
    document.querySelector(
      '[name="settings.audio.processing.echo_reduction"]',
    )?.checked === true
  );
  await page.waitForTimeout(100);
  assert.equal(
    await page.evaluate(() =>
      window.__audioTestCommands.filter(
        command => command.command === "getProcessingStatus",
      ).length
    ),
    initialProcessingStatusReads,
    "syncing a setting must not issue a stale processing-status read",
  );
  await record.click();
  assert.equal(await record.textContent(), "完成");
  assert.equal(
    await audioPage.locator("[data-audio-test-current]").textContent(),
    "00:00",
  );
  assert.equal(
    await audioPage.locator("[data-audio-test-progress]").inputValue(),
    "0",
  );
  assert.equal(
    await audioPage.locator("[data-audio-test-progress]")
      .evaluate(node => node.classList.contains("is-recording")),
    true,
  );
  assert.equal(await echoCancellationInput.isChecked(), true);
  assert.equal(await play.isDisabled(), false);
  await page.waitForTimeout(180);
  await record.click();
  await page.waitForFunction(() =>
    document.querySelector("[data-audio-test-play]")?.disabled === false,
  );
  await play.click();
  assert.equal(await play.textContent(), "停止");
  const audioTestCommands = await page.evaluate(() => window.__audioTestCommands);
  assert.equal(
    audioTestCommands.some(command =>
      command.command === "startPlayback" &&
      command.pcmLength === 4800 &&
      command.loop === true
    ),
    true,
  );
  await play.click();
  assert.equal(await play.textContent(), "聆听");

  await page.evaluate(() => {
    window.__setEchoCancellationSupport(false);
    window.dispatchEvent(new CustomEvent("tsweb:audio-processing-status", {
      detail: {
        requested: { echoCancellation: true },
        echoCancellation: false,
        echoCancellationSupported: false,
        error: null,
      },
    }));
  });
  await page.waitForFunction(() =>
    document.querySelector(
      '[name="settings.audio.processing.echo_reduction"]',
    )?.checked === false
  );
  assert.equal(
    await audioPage.locator("[data-audio-echo-cancellation-warning]").isVisible(),
    true,
  );

  const allDevices = await page.evaluate(() => [
    {
      deviceId: "default",
      groupId: "default",
      kind: "audioinput",
      label: "Default microphone",
    },
    {
      deviceId: "mic-test",
      groupId: "capture-group",
      kind: "audioinput",
      label: "Parity microphone",
    },
    {
      deviceId: "default",
      groupId: "default",
      kind: "audiooutput",
      label: "Default speakers",
    },
    {
      deviceId: "speaker-test",
      groupId: "playback-group",
      kind: "audiooutput",
      label: "Parity speakers",
    },
  ]);
  await page.evaluate(devices => {
    window.__replaceAudioDevices(devices.filter(device => device.kind !== "audioinput"));
  }, allDevices);
  await page.waitForFunction(() =>
    document.querySelector('[data-audio-flow-region="input"]')?.hidden === true
  );
  assert.equal(
    await audioPage.locator("[data-audio-flow-item]").evaluateAll(nodes =>
      nodes.filter(node => node.hidden).map(node => node.dataset.audioFlowItem)
    ).then(scopes => scopes.includes("input") && scopes.includes("both")),
    true,
  );
  assert.equal(
    await audioPage.locator('[data-audio-device-select="input"]').isVisible(),
    true,
  );
  await page.evaluate(devices => {
    window.__replaceAudioDevices(devices);
  }, allDevices);
  await page.waitForFunction(() =>
    document.querySelector('[data-audio-flow-region="input"]')?.hidden === false
  );

  const stored = await page.evaluate(() => JSON.parse(
    localStorage.getItem("tsweb_audio_processing_preferences"),
  ));
  const captureProfile = stored.profiles.input.find(profile =>
    profile.deviceId === "mic-test",
  );
  const playbackProfile = stored.profiles.output.find(profile =>
    profile.deviceId === "speaker-test",
  );
  assert.equal(stored.active.input.deviceId, "mic-test");
  assert.equal(stored.active.output.deviceId, "speaker-test");
  assert.equal(captureProfile.settings.ptt.active, true);
  assert.equal(typeof captureProfile.settings.ptt.releaseDelay.ms, "number");
  assert.equal(captureProfile.settings.denoiserLevel, 3);
  assert.equal(playbackProfile.settings.automaticGainControl, true);

  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.locator("#connect-screen [data-open-settings]").click();
  await dialog.locator('[data-setting-tab="audio"]').click();
  await audioPage.locator("[data-ptt-hotkey-editor]").waitFor({ state: "visible" });
  assert.match(
    await audioPage.locator("[data-ptt-display]").textContent(),
    /Ctrl \+ V/,
  );

  await page.screenshot({ path: screenshotPath });

  const pttDelayChoice = audioPage.locator(".settings-audio-delay-choice");
  await pttDelayChoice.waitFor({ state: "visible" });
  const pttDelaySegments = pttDelayChoice.locator(".settings-segment");
  const pttDelayInputs = pttDelayChoice.locator('input[type="radio"]');
  assert.equal(await pttDelaySegments.count(), 4);
  assert.equal(await pttDelayInputs.count(), 4);
  const initialPttDelay = await pttDelayChoice.locator("input:checked").inputValue();

  for (const { width, height } of PTT_DELAY_VIEWPORTS) {
    currentPhase = `ptt-delay-${width}x${height}`;
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
    });
    await pttDelayChoice.scrollIntoViewIfNeeded();
    const metrics = await pttDelayChoice.evaluate(root => {
      const rootRect = root.getBoundingClientRect();
      const segments = [...root.querySelectorAll(".settings-segment")].map(
        (segment, index) => {
          const rect = segment.getBoundingClientRect();
          const style = getComputedStyle(segment);
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;
          const hit = document.elementFromPoint(centerX, centerY);
          return {
            index,
            left: Math.round(rect.left * 100) / 100,
            right: Math.round(rect.right * 100) / 100,
            top: Math.round(rect.top * 100) / 100,
            bottom: Math.round(rect.bottom * 100) / 100,
            width: Math.round(rect.width * 100) / 100,
            height: Math.round(rect.height * 100) / 100,
            visible: style.display !== "none" &&
              style.visibility !== "hidden" &&
              Number(style.opacity) > 0 &&
              rect.width > 0 &&
              rect.height > 0 &&
              rect.left >= -0.5 &&
              rect.right <= window.innerWidth + 0.5 &&
              rect.top >= -0.5 &&
              rect.bottom <= window.innerHeight + 0.5,
            hitInside: Boolean(hit && (hit === segment || segment.contains(hit))),
            hitTag: hit?.tagName || "",
            hitClass: String(hit?.className || "").slice(0, 120),
          };
        },
      );
      return {
        root: {
          left: Math.round(rootRect.left * 100) / 100,
          right: Math.round(rootRect.right * 100) / 100,
          top: Math.round(rootRect.top * 100) / 100,
          bottom: Math.round(rootRect.bottom * 100) / 100,
          width: Math.round(rootRect.width * 100) / 100,
          height: Math.round(rootRect.height * 100) / 100,
        },
        segments,
      };
    });
    const result = {
      width,
      height,
      initialPttDelay,
      metrics,
      clickedValues: [],
      screenshotPath: narrowScreenshotPaths[width],
    };
    pttDelayResults.push(result);

    assert.equal(metrics.segments.length, 4);
    for (const segment of metrics.segments) {
      assert.equal(segment.visible, true, JSON.stringify({ width, segment }));
      assert.equal(segment.hitInside, true, JSON.stringify({ width, segment }));
    }
    for (let index = 1; index < metrics.segments.length; index += 1) {
      assert.ok(
        metrics.segments[index - 1].right <= metrics.segments[index].left + 0.5,
        JSON.stringify({ width, previous: metrics.segments[index - 1],
          current: metrics.segments[index] }),
      );
    }

    for (let index = 0; index < 4; index += 1) {
      const box = await pttDelaySegments.nth(index).boundingBox();
      assert.ok(box && box.width > 0 && box.height > 0);
      await page.mouse.click(
        box.x + box.width / 2,
        box.y + box.height / 2,
      );
      assert.equal(await pttDelayInputs.nth(index).isChecked(), true);
      result.clickedValues.push(await pttDelayInputs.nth(index).inputValue());
    }

    const restoreIndex = await pttDelayInputs.evaluateAll(
      (inputs, value) => inputs.findIndex(input => input.value === value),
      initialPttDelay,
    );
    assert.ok(restoreIndex >= 0);
    const restoreBox = await pttDelaySegments.nth(restoreIndex).boundingBox();
    assert.ok(restoreBox && restoreBox.width > 0 && restoreBox.height > 0);
    await page.mouse.click(
      restoreBox.x + restoreBox.width / 2,
      restoreBox.y + restoreBox.height / 2,
    );
    assert.equal(await pttDelayInputs.nth(restoreIndex).isChecked(), true);
    assert.equal(
      await pttDelayInputs.evaluateAll(inputs =>
        inputs.filter(input => input.checked).length),
      1,
    );
    const titleOverflow = await row.locator(".ts-keybinds-hotkeys-entry-name")
      .evaluate(node => node.scrollWidth - node.clientWidth);
    assert.ok(titleOverflow <= 1, JSON.stringify({ width, titleOverflow }));
    await page.screenshot({ path: narrowScreenshotPaths[width] });
  }

  currentPhase = "ptt-editor-360x740";
  await page.setViewportSize({ width: 360, height: 740 });
  await audioPage.locator("[data-ptt-row]").click();
  const narrowMetrics = await audioPage.evaluate(node => ({
    pageOverflow: node.scrollWidth - node.clientWidth,
    editorOverflow: node.querySelector("[data-ptt-hotkey-editor]").scrollWidth -
      node.querySelector("[data-ptt-hotkey-editor]").clientWidth,
    background: getComputedStyle(node).backgroundColor,
    overflowing: Array.from(node.querySelectorAll("*")).flatMap(element => {
      const bounds = element.getBoundingClientRect();
      if (bounds.right <= window.innerWidth + 1 &&
          element.scrollWidth <= element.clientWidth + 1) {
        return [];
      }
      return [{
        tag: element.tagName,
        className: String(element.className || "").slice(0, 120),
        right: Math.round(bounds.right * 100) / 100,
        width: Math.round(bounds.width * 100) / 100,
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }];
    }).slice(0, 20),
  }));
  console.log("narrowMetrics", JSON.stringify(narrowMetrics, null, 2));
  assert.ok(narrowMetrics.pageOverflow <= 1);
  assert.ok(narrowMetrics.editorOverflow <= 1);
  assert.equal(await audioPage.locator("[data-ptt-cancel]").isVisible(), true);

  const pttEditorScreenshotPath = siblingPath(
    narrowScreenshotPaths[360],
    "-ptt-editor",
  );
  await page.screenshot({ path: pttEditorScreenshotPath });
  assert.deepEqual(pageErrors, []);

  const restoredPttDelay = await pttDelayChoice.locator("input:checked").inputValue();
  assert.equal(restoredPttDelay, initialPttDelay);
  const summary = {
    ok: true,
    baseUrl,
    viewport: await page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: window.devicePixelRatio,
    })),
    screenshotPath,
    topScreenshotPath,
    topLightScreenshotPath,
    narrowScreenshotPaths,
    pttEditorScreenshotPath,
    topMetrics,
    selectorMetrics,
    pttDelay: {
      initialValue: initialPttDelay,
      restoredValue: restoredPttDelay,
      results: pttDelayResults,
    },
    vadMeterWidth: await vadMeter.evaluate(node => node.style.width),
    denoiseLevel: await denoiseLevel.inputValue(),
    theme: await page.evaluate(() => document.documentElement.dataset.theme),
    narrowMetrics,
    ptt: {
      visible: await audioPage.locator("[data-ptt-hotkey-editor]").isVisible(),
      display: await audioPage.locator("[data-ptt-display]").textContent(),
    },
    stored: {
      inputDevice: stored.active.input.deviceId,
      outputDevice: stored.active.output.deviceId,
      ptt: captureProfile.settings.ptt,
      denoiseLevel: captureProfile.settings.denoiserLevel,
    },
    pageErrors,
  };
  await writeFile(reportPath, `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify({ ...summary, reportPath }, null, 2));
} catch (error) {
  const failure = {
    ok: false,
    phase: currentPhase,
    baseUrl,
    screenshotPath,
    failureScreenshotPath,
    selectorMetrics,
    pttDelayResults,
    pageErrors,
    error: error instanceof Error ? {
      name: error.name,
      message: error.message,
      stack: error.stack || "",
    } : {
      name: "Error",
      message: String(error),
      stack: "",
    },
  };
  if (page) {
    try {
      await page.screenshot({ path: failureScreenshotPath });
    } catch (screenshotError) {
      failure.failureScreenshotError = screenshotError instanceof Error
        ? screenshotError.message
        : String(screenshotError);
    }
  }
  try {
    await writeFile(failureReportPath, `${JSON.stringify(failure, null, 2)}\n`);
  } catch (reportError) {
    failure.failureReportError = reportError instanceof Error
      ? reportError.message
      : String(reportError);
  }
  console.error(JSON.stringify({ ...failure, failureReportPath }, null, 2));
  throw error;
} finally {
  await browser?.close();
}
