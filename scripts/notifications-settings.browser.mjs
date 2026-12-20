import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "file:///E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core/index.mjs";

const baseUrl = process.argv[2] || "http://127.0.0.1:18994";
const artifactsDir = process.argv[3] || fileURLToPath(new URL("../artifacts/", import.meta.url));
await mkdir(artifactsDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});

function closeTo(actual, expected, tolerance = 0.75) {
  return Math.abs(actual - expected) <= tolerance;
}

function assertRect(actual, expected, label) {
  for (const key of ["x", "y", "width", "height"]) {
    assert.ok(
      closeTo(actual[key], expected[key]),
      `${label}.${key}: expected ${expected[key]}, got ${actual[key]}`,
    );
  }
}

async function createPage({
  os = "",
  theme = "light",
  doubleEncodedNotifications = false,
  viewport = { width: 1024, height: 640 },
} = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1.5,
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.addInitScript(({ platform }) => {
    if (platform) window.os = platform;
    window.__notificationAudioEvents = [];
    class MockAudio {
      constructor(src = "") {
        this.src = src;
        this.volume = 1;
        this.preload = "";
        this.sinkId = null;
        window.__notificationAudioEvents.push({ type: "create", src });
      }

      setSinkId(value) {
        this.sinkId = value;
        window.__notificationAudioEvents.push({ type: "sink", value });
        return Promise.resolve();
      }

      play() {
        window.__notificationAudioEvents.push({
          type: "play",
          src: this.src,
          sinkId: this.sinkId,
          volume: this.volume,
        });
        return Promise.resolve();
      }
    }
    window.Audio = MockAudio;

    const devices = [
      {
        deviceId: "default",
        groupId: "default",
        kind: "audiooutput",
        label: "Default speakers",
      },
      {
        deviceId: "speaker-notifications",
        groupId: "output",
        kind: "audiooutput",
        label: "Notification speakers",
      },
      {
        deviceId: "speaker-voice",
        groupId: "output",
        kind: "audiooutput",
        label: "Voice speakers",
      },
    ];
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        enumerateDevices: async () => devices,
        addEventListener() {},
        removeEventListener() {},
      },
    });
  }, { platform: os });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#connect-screen [data-open-settings]");
  await page.evaluate(({ savedTheme, repairNotifications }) => {
    localStorage.clear();
    localStorage.setItem("tsweb_theme", savedTheme);
    localStorage.setItem("tsweb_language", "zh_Hans");
    if (repairNotifications) {
      const sound = [{
        eventCategory: 2,
        globalEnabledState: false,
        groupItems: [],
      }];
      const message = { "0": 0 };
      localStorage.setItem("soundNotifications", JSON.stringify(JSON.stringify(sound)));
      localStorage.setItem("messageNotifications", JSON.stringify(JSON.stringify(message)));
    }
  }, { savedTheme: theme, repairNotifications: doubleEncodedNotifications });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#connect-screen [data-open-settings]");
  await page.locator("#connect-screen [data-open-settings]").click();
  const dialog = page.locator("#settings-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator('[data-setting-tab="notifications"]').click();
  const settings = dialog.locator('[data-setting-page="notifications"]');
  await settings.waitFor({ state: "visible" });
  await settings.locator(".settings-notification-sound-card").waitFor({ state: "visible" });
  return { context, page, dialog, settings, pageErrors };
}

async function readMetrics(settings) {
  return settings.evaluate(node => {
    const metric = selector => {
      const element = node.querySelector(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        color: style.color,
        background: style.backgroundColor,
        backdropFilter: style.backdropFilter,
        border: style.border,
        borderRadius: style.borderRadius,
        boxShadow: style.boxShadow,
        minWidth: style.minWidth,
        padding: style.padding,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        transition: style.transition,
      };
    };
    return {
      theme: document.documentElement.dataset.theme,
      soundCard: metric(".settings-notification-sound-card"),
      deviceSelector: metric('[data-audio-device-select="notification"] .multiselect'),
      firstGroupCard: metric(".settings-notification-group"),
      firstRow: metric(".settings-notification-event"),
      firstContentItem: metric(".settings-notification-event .tsv-notifications-content-item"),
      firstLabel: metric(".settings-notification-event [data-notification-label]"),
      firstSegment: metric(".settings-notification-event .settings-segmented-notification"),
      firstListen: metric(".settings-notification-event [data-notification-listen]"),
      systemRows: node.querySelectorAll(".settings-system-notification-row").length,
    };
  });
}

async function selectNotificationDevice(page, settings, deviceId) {
  const selector = settings.locator('[data-audio-device-select="notification"]');
  const trigger = selector.locator("[data-audio-device-trigger]");
  await trigger.click();
  const option = selector.locator(`[data-audio-device-option="${deviceId}"]`);
  await option.waitFor({ state: "visible" });
  await option.click();
  assert.equal(
    await selector.locator('input[name="settings.notifications.device"]').inputValue(),
    deviceId === "" ? "browser_default" : deviceId,
  );
  await page.waitForTimeout(25);
}

async function clickFirstListen(settings) {
  await settings.locator(".settings-notification-event [data-notification-listen]").first().click();
  await new Promise(resolve => setTimeout(resolve, 25));
}

try {
  const light = await createPage();
  try {
    const lightMetrics = await readMetrics(light.settings);
    assert.equal(lightMetrics.theme, "light");
    assertRect(lightMetrics.soundCard, {
      x: 280.234,
      y: 71,
      width: 703.766,
      height: 185,
    }, "soundCard");
    assertRect(lightMetrics.deviceSelector, {
      x: 280.234,
      y: 97,
      width: 703.766,
      height: 33,
    }, "deviceSelector");
    assert.equal(lightMetrics.deviceSelector.borderRadius, "10px");
    assert.equal(lightMetrics.deviceSelector.fontSize, "14px");
    assert.equal(lightMetrics.deviceSelector.fontWeight, "450");
    assert.equal(lightMetrics.deviceSelector.lineHeight, "18px");
    assertRect(lightMetrics.firstGroupCard, {
      x: 280.234,
      y: 646,
      width: 703.766,
      height: 174,
    }, "firstGroupCard");
    assertRect(lightMetrics.firstRow, {
      x: 280.234,
      y: 646,
      width: 703.766,
      height: 58,
    }, "firstRow");
    assert.equal(lightMetrics.firstContentItem.fontSize, "14px");
    assert.equal(lightMetrics.firstContentItem.lineHeight, "18px");
    assertRect(lightMetrics.firstSegment, {
      x: 884,
      y: 662,
      width: 90,
      height: 26,
    }, "firstSegment");
    assertRect(lightMetrics.firstListen, {
      x: 300.234,
      y: 674,
      width: 57.203,
      height: 22,
    }, "firstListen");
    assert.equal(lightMetrics.systemRows, 4);

    const firstEvent = light.settings.locator(
      '[data-notification-event="connections.connected"]',
    );
    const firstEventLabel = firstEvent.locator(
      ":scope > .tsv-notifications-content-item [data-notification-label]",
    );
    const contextMenu = light.settings.locator("[data-notification-context-menu]");
    const contextAction = contextMenu.locator("[data-notification-context-action]");

    assert.equal(await firstEventLabel.innerText(), "您已连接到服务器");
    await firstEventLabel.click({ button: "right" });
    await contextMenu.waitFor({ state: "visible" });
    const contextMenuInner = contextMenu.locator(".tsv-tool-menu");
    const contextMenuMetrics = await contextMenu.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const inner = element.querySelector(".tsv-tool-menu");
      const action = element.querySelector("[data-notification-context-action]");
      const actionInner = action?.querySelector(".tsv-item-content");
      const metric = node => {
        const box = node?.getBoundingClientRect();
        const computed = node ? getComputedStyle(node) : null;
        return box && computed
          ? {
              width: box.width,
              height: box.height,
              padding: computed.padding,
              borderRadius: computed.borderRadius,
            }
          : null;
      };
      return {
        width: rect.width,
        height: rect.height,
        position: style.position,
        minWidth: style.minWidth,
        background: style.backgroundColor,
        surface: getComputedStyle(element, "::before").background,
        backdropFilter: style.backdropFilter,
        border: style.border,
        borderRadius: style.borderRadius,
        boxShadow: style.boxShadow,
        transition: style.transition,
        inner: metric(inner),
        action: metric(action),
        actionInner: metric(actionInner),
        childTag: element.firstElementChild?.tagName,
      };
    });
    assert.ok(Math.abs(contextMenuMetrics.width - 171.333333) < 0.02);
    assert.ok(Math.abs(contextMenuMetrics.height - 31.333333) < 0.02);
    assert.equal(contextMenuMetrics.minWidth, "0px");
    assert.equal(contextMenuMetrics.position, "absolute");
    assert.equal(contextMenuMetrics.backdropFilter, "blur(4px)");
    assert.match(
      contextMenuMetrics.surface,
      /linear-gradient\(rgb\(201, 217, 229\), rgb\(201, 217, 229\)\)/,
    );
    assert.match(contextMenuMetrics.border, /1px solid rgb\(230, 238, 243\)/);
    assert.equal(contextMenuMetrics.borderRadius, "8px");
    assert.equal(contextMenuMetrics.boxShadow, "rgba(0, 0, 0, 0.2) 1px 1px 2px 0px");
    assert.equal(contextMenuMetrics.transition, "none");
    assert.equal(contextMenuMetrics.childTag, "DIV");
    assert.equal(contextMenuMetrics.inner.width, 170);
    assert.equal(contextMenuMetrics.inner.height, 30);
    assert.equal(contextMenuMetrics.inner.padding, "0px");
    assert.equal(contextMenuMetrics.inner.borderRadius, "4px");
    assert.equal(contextMenuMetrics.action.width, 170);
    assert.equal(contextMenuMetrics.action.height, 30);
    assert.equal(contextMenuMetrics.action.padding, "4px 5px");
    assert.equal(contextMenuMetrics.actionInner.width, 160);
    assert.equal(contextMenuMetrics.actionInner.height, 22);
    assert.equal(await contextAction.getAttribute("aria-disabled"), "false");
    assert.match(await contextAction.innerText(), /显示高级/);
    assert.equal(await contextAction.locator(".settings-icon svg").count(), 1);
    assert.equal(await contextMenuInner.count(), 1);
    await light.page.keyboard.press("Escape");
    await contextMenu.waitFor({ state: "hidden" });
    await light.page.waitForFunction(
      element => document.activeElement === element,
      await firstEvent.elementHandle(),
    );

    await firstEventLabel.click({ button: "right" });
    await contextMenu.waitFor({ state: "visible" });
    await contextAction.click();
    assert.equal(
      await firstEvent.getAttribute("class").then(value => value.includes("is-advanced")),
      true,
    );
    assert.equal(await firstEvent.locator("[data-notification-advanced]").isVisible(), true);

    await firstEventLabel.click({ button: "right" });
    await contextMenu.waitFor({ state: "visible" });
    assert.equal(await contextAction.getAttribute("aria-disabled"), "true");
    assert.match(await contextAction.innerText(), /无操作/);
    await light.page.keyboard.press("Escape");
    await contextMenu.waitFor({ state: "hidden" });
    await light.page.waitForFunction(
      element => document.activeElement === element,
      await firstEvent.elementHandle(),
    );

    const firstSubevent = firstEvent.locator("[data-notification-subevent]").first();
    await firstSubevent.locator("[data-notification-label]").click({ button: "right" });
    await contextMenu.waitFor({ state: "visible" });
    assert.equal(await contextAction.getAttribute("aria-disabled"), "true");
    assert.match(await contextAction.innerText(), /无操作/);
    await light.page.keyboard.press("Escape");
    await contextMenu.waitFor({ state: "hidden" });
    await light.page.waitForFunction(
      element => document.activeElement === element,
      await firstSubevent.elementHandle(),
    );
    await firstEvent.locator("[data-notification-hide-advanced]").click();
    const hideDialog = light.settings.locator("[data-notification-hide-dialog]");
    await hideDialog.waitFor({ state: "visible" });
    const hideDialogMetrics = await hideDialog.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const inner = element.querySelector(".tsv-user-input-dialog");
      const cancel = element.querySelector("[data-notification-hide-cancel]");
      const cancelRow = element.querySelector(".settings-notification-hide-cancel-row");
      const title = element.querySelector(".tsv-user-input-dialog-title");
      const subtitle = element.querySelector(".tsv-user-input-dialog-subtitle");
      const action = element.querySelector(".tsv-user-input-dialog-action");
      const confirm = element.querySelector("[data-notification-hide-confirm]");
      const metric = node => {
        const box = node?.getBoundingClientRect();
        const computed = node ? getComputedStyle(node) : null;
        return box && computed
          ? {
              className: node.className,
              width: box.width,
              height: box.height,
              padding: computed.padding,
              borderRadius: computed.borderRadius,
              backgroundImage: computed.backgroundImage,
              color: computed.color,
              fontSize: computed.fontSize,
              lineHeight: computed.lineHeight,
            }
          : null;
      };
      return {
        width: rect.width,
        height: rect.height,
        position: style.position,
        background: style.backgroundColor,
        surface: getComputedStyle(element, "::before").background,
        backdropFilter: style.backdropFilter,
        border: style.border,
        borderRadius: style.borderRadius,
        boxShadow: style.boxShadow,
        transition: style.transition,
        inner: metric(inner),
        cancelRow: metric(cancelRow),
        cancel: metric(cancel),
        title: metric(title),
        subtitle: metric(subtitle),
        action: metric(action),
        confirm: metric(confirm),
      };
    });
    assert.ok(Math.abs(hideDialogMetrics.width - 201.333333) < 0.02);
    assert.ok(Math.abs(hideDialogMetrics.height - 150) < 0.02);
    assert.equal(hideDialogMetrics.position, "absolute");
    assert.equal(hideDialogMetrics.backdropFilter, "blur(4px)");
    assert.match(
      hideDialogMetrics.surface,
      /linear-gradient\(rgb\(201, 217, 229\), rgb\(201, 217, 229\)\)/,
    );
    assert.match(hideDialogMetrics.border, /1px solid rgb\(230, 238, 243\)/);
    assert.equal(hideDialogMetrics.borderRadius, "8px");
    assert.equal(hideDialogMetrics.boxShadow, "rgba(0, 0, 0, 0.2) 1px 1px 2px 0px");
    assert.equal(hideDialogMetrics.transition, "none");
    assert.equal(hideDialogMetrics.inner.width, 200);
    assert.ok(Math.abs(hideDialogMetrics.inner.height - 148.666667) < 0.02);
    assert.equal(hideDialogMetrics.inner.padding, "2px 0px 0px");
    assert.equal(hideDialogMetrics.inner.borderRadius, "4px");
    assert.equal(hideDialogMetrics.cancelRow.width, 200);
    assert.equal(hideDialogMetrics.cancelRow.height, 30);
    assert.equal(hideDialogMetrics.cancel.width, 190);
    assert.equal(hideDialogMetrics.cancel.height, 22);
    assert.equal(hideDialogMetrics.title.width, 200);
    assert.equal(hideDialogMetrics.title.height, 36);
    assert.equal(hideDialogMetrics.title.padding, "8px 15px");
    assert.equal(hideDialogMetrics.subtitle.width, 200);
    assert.ok(Math.abs(hideDialogMetrics.subtitle.height - 46.666667) < 0.02);
    assert.equal(hideDialogMetrics.subtitle.padding, "0px 15px 8px");
    assert.equal(hideDialogMetrics.subtitle.color, "rgb(68, 93, 119)");
    assert.equal(hideDialogMetrics.action.width, 200);
    assert.equal(hideDialogMetrics.action.height, 34);
    assert.equal(hideDialogMetrics.action.padding, "0px 10px 8px");
    assert.equal(hideDialogMetrics.confirm.width, 180);
    assert.equal(hideDialogMetrics.confirm.height, 26);
    assert.equal(hideDialogMetrics.confirm.padding, "0px 20px");
    assert.equal(hideDialogMetrics.confirm.color, "rgb(26, 26, 26)");
    assert.equal(hideDialogMetrics.confirm.fontSize, "15px");
    assert.match(hideDialogMetrics.confirm.backgroundImage, /linear-gradient/);
    assert.match(hideDialogMetrics.confirm.backgroundImage, /rgba\(223, 15, 15, 0\.5\) 1%/);
    await light.settings.locator("[data-notification-hide-confirm]").click();

    await selectNotificationDevice(light.page, light.settings, "speaker-notifications");
    assert.equal(
      await light.settings.locator('[data-audio-device-current]').innerText(),
      "Notification speakers",
    );
    await clickFirstListen(light.settings);
    const physicalEvents = await light.page.evaluate(() => window.__notificationAudioEvents);
    assert.ok(physicalEvents.some(event =>
      event.type === "sink" && event.value === "speaker-notifications"));
    assert.ok(physicalEvents.some(event =>
      event.type === "play" && event.sinkId === "speaker-notifications"));

    await selectNotificationDevice(light.page, light.settings, "");
    await light.page.evaluate(() => { window.__notificationAudioEvents.length = 0; });
    await clickFirstListen(light.settings);
    const defaultEvents = await light.page.evaluate(() => window.__notificationAudioEvents);
    assert.ok(defaultEvents.some(event =>
      event.type === "sink" && event.value === ""));
    assert.ok(defaultEvents.some(event =>
      event.type === "play" && event.sinkId === ""));

    await selectNotificationDevice(light.page, light.settings, "none");
    await light.page.evaluate(() => { window.__notificationAudioEvents.length = 0; });
    await clickFirstListen(light.settings);
    assert.deepEqual(
      await light.page.evaluate(() => window.__notificationAudioEvents),
      [],
    );

    await selectNotificationDevice(light.page, light.settings, "speaker-notifications");
    const persistedValue = await light.page.evaluate(() => {
      const preferences = JSON.parse(localStorage.getItem("tsweb_workspace_preferences") || "{}");
      return preferences["settings.notifications.device"];
    });
    assert.equal(persistedValue, "speaker-notifications");

    await light.page.screenshot({
      path: join(artifactsDir, "ts6-notification-settings-web-1024x640-light.png"),
    });
    await writeFile(
      join(artifactsDir, "ts6-notification-settings-web-metrics-light.json"),
      JSON.stringify(lightMetrics, null, 2),
    );
    assert.deepEqual(light.pageErrors, []);
  } finally {
    await light.context.close();
  }

  const nativeViewport = await createPage({
    viewport: { width: 854, height: 521 },
  });
  try {
    const firstEvent = nativeViewport.settings.locator(
      '[data-notification-event="connections.connected"]',
    );
    const firstEventLabel = firstEvent.locator(
      ":scope > .tsv-notifications-content-item [data-notification-label]",
    );
    await firstEventLabel.scrollIntoViewIfNeeded();
    const firstEventBox = await firstEvent.boundingBox();
    assert.ok(firstEventBox, "native viewport notification row has no bounds");
    await nativeViewport.page.mouse.click(
      firstEventBox.x + firstEventBox.width - 28,
      firstEventBox.y + firstEventBox.height / 2,
      { button: "right" },
    );

    const contextMenu = nativeViewport.settings.locator(
      "[data-notification-context-menu]",
    );
    await contextMenu.waitFor({ state: "visible" });
    const menuMetrics = await contextMenu.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const inner = element.querySelector(".tsv-tool-menu")?.getBoundingClientRect();
      const action = element.querySelector(
        "[data-notification-context-action]",
      )?.getBoundingClientRect();
      return {
        viewport: {
          width: innerWidth,
          height: innerHeight,
          devicePixelRatio,
        },
        rect: {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          right: rect.right,
          bottom: rect.bottom,
        },
        inner: inner && {
          x: inner.x,
          y: inner.y,
          width: inner.width,
          height: inner.height,
          right: inner.right,
          bottom: inner.bottom,
        },
        action: action && {
          x: action.x,
          y: action.y,
          width: action.width,
          height: action.height,
          right: action.right,
          bottom: action.bottom,
        },
        position: getComputedStyle(element).position,
        surface: getComputedStyle(element, "::before").background,
      };
    });
    assert.equal(menuMetrics.viewport.width, 854);
    assert.equal(menuMetrics.viewport.height, 521);
    assert.equal(menuMetrics.viewport.devicePixelRatio, 1.5);
    assert.equal(menuMetrics.position, "absolute");
    assert.ok(Math.abs(menuMetrics.rect.width - 171.333333) < 0.02);
    assert.ok(Math.abs(menuMetrics.rect.height - 31.333333) < 0.02);
    assert.equal(menuMetrics.inner.width, 170);
    assert.equal(menuMetrics.inner.height, 30);
    assert.equal(menuMetrics.action.width, 170);
    assert.equal(menuMetrics.action.height, 30);
    assert.ok(menuMetrics.rect.x >= 8);
    assert.ok(menuMetrics.rect.y >= 8);
    assert.ok(menuMetrics.rect.right <= menuMetrics.viewport.width - 8);
    assert.ok(menuMetrics.rect.bottom <= menuMetrics.viewport.height - 8);
    await nativeViewport.page.screenshot({
      path: join(artifactsDir, "ts6-notification-menu-web-854x521-light.png"),
    });
    await writeFile(
      join(artifactsDir, "ts6-notification-menu-web-854x521-light.json"),
      JSON.stringify(menuMetrics, null, 2),
    );

    await contextMenu.locator("[data-notification-context-action]").click();
    const hideAdvanced = firstEvent.locator("[data-notification-hide-advanced]");
    await hideAdvanced.click();
    const hideDialog = nativeViewport.settings.locator(
      "[data-notification-hide-dialog]",
    );
    await hideDialog.waitFor({ state: "visible" });
    const dialogMetrics = await hideDialog.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const dialog = element.querySelector(".tsv-user-input-dialog")
        ?.getBoundingClientRect();
      return {
        viewport: {
          width: innerWidth,
          height: innerHeight,
          devicePixelRatio,
        },
        portal: {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          right: rect.right,
          bottom: rect.bottom,
        },
        dialog: dialog && {
          x: dialog.x,
          y: dialog.y,
          width: dialog.width,
          height: dialog.height,
          right: dialog.right,
          bottom: dialog.bottom,
        },
        position: getComputedStyle(element).position,
        activeElement: {
          tag: document.activeElement?.tagName,
          className:
            typeof document.activeElement?.className === "string"
              ? document.activeElement.className
              : "",
        },
      };
    });
    assert.equal(dialogMetrics.position, "absolute");
    assert.ok(Math.abs(dialogMetrics.portal.width - 201.333333) < 0.02);
    assert.ok(Math.abs(dialogMetrics.portal.height - 150) < 0.02);
    assert.ok(Math.abs(dialogMetrics.dialog.width - 200) < 0.02);
    assert.ok(Math.abs(dialogMetrics.dialog.height - 148.666667) < 0.02);
    assert.ok(dialogMetrics.portal.x >= 8);
    assert.ok(dialogMetrics.portal.y >= 8);
    assert.ok(dialogMetrics.portal.right <= dialogMetrics.viewport.width - 8);
    assert.ok(dialogMetrics.portal.bottom <= dialogMetrics.viewport.height - 8);
    await nativeViewport.page.screenshot({
      path: join(
        artifactsDir,
        "ts6-notification-hide-advanced-dialog-web-854x521-light.png",
      ),
    });
    await writeFile(
      join(
        artifactsDir,
        "ts6-notification-hide-advanced-dialog-web-854x521-light.json",
      ),
      JSON.stringify(dialogMetrics, null, 2),
    );
    assert.deepEqual(nativeViewport.pageErrors, []);
  } finally {
    await nativeViewport.context.close();
  }

  const dark = await createPage({ theme: "dark" });
  try {
    const darkMetrics = await readMetrics(dark.settings);
    assert.equal(darkMetrics.theme, "dark");
    assertRect(darkMetrics.soundCard, {
      x: 280.234,
      y: 71,
      width: 703.766,
      height: 185,
    }, "dark.soundCard");
    assert.equal(darkMetrics.deviceSelector.fontSize, "14px");
    assert.equal(darkMetrics.deviceSelector.fontWeight, "450");
    assert.equal(darkMetrics.deviceSelector.lineHeight, "18px");
    await dark.page.screenshot({
      path: join(artifactsDir, "ts6-notification-settings-web-1024x640-dark.png"),
    });
    await writeFile(
      join(artifactsDir, "ts6-notification-settings-web-metrics-dark.json"),
      JSON.stringify(darkMetrics, null, 2),
    );
    assert.deepEqual(dark.pageErrors, []);
  } finally {
    await dark.context.close();
  }

  const mac = await createPage({ os: "mac", theme: "light" });
  try {
    const macMetrics = await readMetrics(mac.settings);
    assert.equal(macMetrics.systemRows, 0);
    assert.deepEqual(mac.pageErrors, []);
  } finally {
    await mac.context.close();
  }

  const repaired = await createPage({ doubleEncodedNotifications: true });
  try {
    const notificationGroup = repaired.settings.locator(
      '[data-notification-group="connections"]',
    );
    const groupToggle = notificationGroup.locator("xpath=..").locator(
      ".settings-notification-group-toggle",
    );
    assert.equal(await groupToggle.evaluate(element => element.tagName), "DIV");
    assert.equal(
      await groupToggle.locator(
        ':scope > label[for="settings-notification-group-connections"]',
      ).count(),
      1,
    );
    assert.equal(
      await groupToggle.locator(
        ':scope > .ts-toggle > .ts-toggle-inner > ' +
          'input[name="settings.notifications.group.connections"]',
      ).count(),
      1,
    );
    assert.equal(await groupToggle.locator(".settings-switch").count(), 0);
    assert.equal(
      await notificationGroup.locator(
        "[data-notification-group-disabled]",
      ).isVisible(),
      true,
    );
    assert.equal(
      await notificationGroup.locator(
        ".settings-notification-events",
      ).count(),
      0,
    );
    assert.equal(
      await repaired.settings.locator(
        'input[name="settings.notifications.message.global_private"]:checked',
      ).inputValue(),
      "0",
    );
    await groupToggle.locator(":scope > .ts-toggle").click();
    assert.equal(
      await notificationGroup.locator(
        ".settings-notification-events",
      ).count(),
      1,
    );
    assert.deepEqual(repaired.pageErrors, []);
  } finally {
    await repaired.context.close();
  }

  console.log(JSON.stringify({
    ok: true,
    baseUrl,
    viewport: [1024, 640, 1.5],
    checked: [
      "native notification/sound-card geometry",
      "native selector and row typography",
      "854x521 DPR1.5 notification menu and confirmation positioning",
      "physical/default/none notification playback routing",
      "preference persistence",
      "light and dark themes",
      "macOS omits system-notification settings",
      "native notification context and hide-advanced menus",
      "notification group DOM lifecycle",
      "zh_Hans event labels",
      "double-encoded native notification blobs",
    ],
  }, null, 2));
} finally {
  await browser.close();
}
