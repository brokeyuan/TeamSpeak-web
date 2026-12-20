import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("../../cs2hub/node_modules/playwright-core");

const baseUrl = process.env.TS6_WEB_BASE_URL || "http://127.0.0.1:2027/";
const executablePath =
  process.env.TS6_BROWSER_EXECUTABLE ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.addInitScript(() => {
  globalThis.__notificationAudioPlayback = [];
  const originalPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function play() {
    globalThis.__notificationAudioPlayback.push(this.src);
    return Promise.resolve();
  };
  globalThis.__restoreNotificationAudioPlay = () => {
    HTMLMediaElement.prototype.play = originalPlay;
  };
});

async function visibleNotifications() {
  return page.locator(
    "#ts-notifications-overlay .ts-notification-transition > .ts-notification",
  ).count();
}

async function waitForVisibleCount(expected) {
  await page.waitForFunction(count => (
    document.querySelectorAll(
      "#ts-notifications-overlay .ts-notification-transition > .ts-notification",
    ).length === count
  ), expected);
}

async function moveOverlayToTestHost() {
  await page.evaluate(() => {
    const overlay = document.querySelector("#ts-notifications-overlay");
    document.body.append(overlay);
    overlay.hidden = false;
    Object.assign(overlay.style, {
      position: "fixed",
      left: "200px",
      top: "80px",
      right: "auto",
      bottom: "auto",
      width: "640px",
      maxHeight: "600px",
    });
  });
}

async function resetNotifications() {
  await page.evaluate(() => globalThis.TeamSpeakNotifications.reset());
  await waitForVisibleCount(0);
}

async function errorSoundPlaybackCount() {
  return page.evaluate(() => globalThis.__notificationAudioPlayback
    .filter(value => new URL(value).pathname === "/sound/error.wav").length);
}

try {
  await page.goto(`${baseUrl}?tsweb-notification-contract=${Date.now()}`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => Boolean(globalThis.TeamSpeakNotifications));

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "default-level-contract",
      displayDuration: 0,
    });
  });
  assert.match(
    await page.locator(".ts-notification", { hasText: "default-level-contract" }).getAttribute("class"),
    /ts-notification-info/,
  );
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.showServerError(
      "client is flooding",
      524,
      "",
      ["antiFloodPointsTickReduce"],
    );
  });
  const serverSettingsError = page.locator(
    ".ts-notification",
    { hasText: "antiFloodPointsTickReduce" },
  );
  assert.equal(await serverSettingsError.count(), 1);
  assert.match(
    await serverSettingsError.textContent(),
    /Failed to set property antiFloodPointsTickReduce: client is flooding|设置 antiFloodPointsTickReduce 属性失败：客户端正在泛洪/,
  );
  assert.equal(await serverSettingsError.locator(".ts-notification-text").count(), 0);
  await resetNotifications();
  await page.waitForTimeout(1100);

  const soundBeforeVisibleError = await errorSoundPlaybackCount();
  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "visible-error-contract",
      type: "error",
      displayDuration: 0,
    });
  });
  await page.waitForFunction(() => (
    document.querySelectorAll(".ts-notification").length === 1
  ));
  await page.waitForTimeout(250);
  assert.equal(await errorSoundPlaybackCount() - soundBeforeVisibleError, 1);

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "visible-error-contract",
      type: "error",
      displayDuration: 0,
    });
  });
  assert.equal(
    await page.locator(".ts-notification", { hasText: "visible-error-contract" })
      .locator(".ts-notification-occurrences").textContent(),
    "2x",
  );
  await page.waitForTimeout(250);
  assert.equal(await errorSoundPlaybackCount() - soundBeforeVisibleError, 1);
  await resetNotifications();
  await page.waitForTimeout(1100);

  await page.evaluate(() => {
    for (let index = 0; index < 5; index += 1) {
      globalThis.TeamSpeakNotifications.show({
        title: `queue-blocker-${index}`,
        displayDuration: 0,
      });
    }
    globalThis.TeamSpeakNotifications.show({
      title: "pending-error-contract",
      type: "error",
      displayDuration: 0,
    });
  });
  await waitForVisibleCount(5);
  assert.equal(
    await page.evaluate(() => globalThis.TeamSpeakNotifications.pending.length),
    1,
  );
  const soundBeforePendingPresentation = await errorSoundPlaybackCount();
  await page.waitForTimeout(250);
  assert.equal(await errorSoundPlaybackCount(), soundBeforePendingPresentation);
  await page.evaluate(() => {
    document.querySelector(".ts-notification-close").dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
  });
  await page.waitForFunction(() => (
    [...document.querySelectorAll(".ts-notification")]
      .some(element => element.textContent.includes("pending-error-contract"))
  ));
  await page.waitForTimeout(250);
  assert.equal(await errorSoundPlaybackCount() - soundBeforePendingPresentation, 1);
  await resetNotifications();

  await page.evaluate(() => {
    for (let index = 0; index < 6; index += 1) {
      globalThis.TeamSpeakNotifications.show({
        title: `capacity-${index}`,
        text: `details-${index}`,
        type: "warning",
        displayDuration: 0,
      });
    }
  });
  await waitForVisibleCount(5);
  assert.equal(
    await page.evaluate(() => globalThis.TeamSpeakNotifications.pending.length),
    1,
  );
  assert.equal(
    await page.locator(
      ".ts-notifications-overlay-footer .ts-notifications-pending .tsv-badge-count",
    ).textContent(),
    "+ 1",
  );
  assert.equal(
    await page.locator(".ts-notifications-overlay-footer").getAttribute("hidden"),
    null,
  );

  await page.evaluate(() => {
    document.querySelector(".ts-notification-close").dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
  });
  await waitForVisibleCount(5);
  assert.equal(
    await page.evaluate(() => globalThis.TeamSpeakNotifications.pending.length),
    0,
  );
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "grouped-title",
      text: "first",
      type: "info",
      displayDuration: 0,
    });
    globalThis.TeamSpeakNotifications.show({
      title: "grouped-title",
      text: "second",
      type: "info",
      displayDuration: 0,
    });
  });
  const grouped = page.locator(".ts-notification", { hasText: "grouped-title" });
  assert.equal(await grouped.count(), 1);
  assert.equal(await grouped.locator(".ts-notification-occurrences").textContent(), "2x");
  assert.match(await grouped.locator(".ts-notification-text").textContent(), /first, second/);
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "ungrouped-title",
      text: "one",
      preventGrouping: true,
      displayDuration: 0,
    });
    globalThis.TeamSpeakNotifications.show({
      title: "ungrouped-title",
      text: "two",
      preventGrouping: true,
      displayDuration: 0,
    });
  });
  assert.equal(
    await page.locator(".ts-notification", { hasText: "ungrouped-title" }).count(),
    2,
  );
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "persistent-title",
      displayDuration: 0,
    });
  });
  await page.waitForTimeout(150);
  assert.equal(
    await page.locator(".ts-notification", { hasText: "persistent-title" }).count(),
    1,
  );
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "reset-title",
      displayDuration: 0.2,
    });
  });
  await page.waitForTimeout(120);
  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "reset-title",
      displayDuration: 0.2,
    });
  });
  await page.waitForTimeout(120);
  assert.equal(
    await page.locator(".ts-notification", { hasText: "reset-title" }).count(),
    1,
  );
  await page.waitForFunction(() => (
    ![...document.querySelectorAll(".ts-notification")]
      .some(element => element.textContent.includes("reset-title"))
  ));
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.notificationSelected = 0;
    globalThis.TeamSpeakNotifications.show({
      title: "select-title",
      displayDuration: 0,
      onSelected() {
        globalThis.notificationSelected += 1;
      },
    });
  });
  await page.evaluate(() => {
    [...document.querySelectorAll(".ts-notification")]
      .find(element => element.textContent.includes("select-title"))
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await page.waitForFunction(() => globalThis.notificationSelected === 1);
  await page.waitForFunction(() => !(
    [...document.querySelectorAll(".ts-notification")]
      .some(element => element.textContent.includes("select-title"))
  ));
  assert.equal(
    await page.locator(".ts-notification", { hasText: "select-title" }).count(),
    0,
  );
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "hidden-dismiss-title",
      hideDismiss: true,
      displayDuration: 0,
    });
  });
  assert.equal(
    await page.locator(".ts-notification", { hasText: "hidden-dismiss-title" })
      .locator(".ts-notification-close").count(),
    0,
  );
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.__talkPowerDismissed = 0;
    globalThis.__talkPowerRequests = [];
    const requestAction = {
      title: "Request",
      onSelected(context) {
        globalThis.__talkPowerRequests.push(context.inputValue);
        context.remove();
      },
    };
    globalThis.TeamSpeakNotifications.show({
      title: "Insufficient Talk Power",
      text: "You have joined a moderated voice channel.",
      inputPlaceholder: "Optional Message",
      maxInputLength: 50,
      expanderLabel: "Details",
      actions: [
        {
          title: "Cancel",
          destructive: true,
          onSelected(context) {
            context.dismiss();
          },
        },
        requestAction,
      ],
      inputSubmitAction: requestAction,
      displayDuration: 0,
      preventGrouping: true,
      removeOnSelect: false,
      onDismissed() {
        globalThis.__talkPowerDismissed += 1;
      },
    });
  });
  const talkPowerPrompt = page.locator(
    ".ts-notification",
    { hasText: "Insufficient Talk Power" },
  );
  assert.equal(await talkPowerPrompt.count(), 1);
  assert.match(
    await talkPowerPrompt.locator(".ts-notification-text").textContent(),
    /moderated voice channel/,
  );
  const talkPowerInput = talkPowerPrompt.locator(".ts-notification-input");
  assert.equal(await talkPowerInput.getAttribute("placeholder"), "Optional Message");
  assert.equal(await talkPowerInput.getAttribute("maxlength"), "50");
  await talkPowerPrompt.locator("summary", { hasText: "Details" }).dispatchEvent("click");
  assert.equal(await talkPowerPrompt.locator("details").getAttribute("open"), "");
  assert.equal(await talkPowerPrompt.count(), 1);
  assert.match(
    await talkPowerPrompt.locator(".ts-notification-command", { hasText: "Cancel" })
      .getAttribute("class"),
    /is-destructive/,
  );
  await talkPowerPrompt.locator(".ts-notification-command", { hasText: "Cancel" })
    .dispatchEvent("click");
  await page.waitForFunction(() => !(
    [...document.querySelectorAll(".ts-notification")]
      .some(element => element.textContent.includes("Insufficient Talk Power"))
  ));
  assert.equal(await page.evaluate(() => globalThis.__talkPowerDismissed), 1);
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.__talkPowerDismissed = 0;
    globalThis.__talkPowerRequests = [];
    const requestAction = {
      title: "Request",
      onSelected(context) {
        globalThis.__talkPowerRequests.push(context.inputValue);
        context.remove();
      },
    };
    globalThis.TeamSpeakNotifications.show({
      title: "request-removes-without-ignore",
      text: "request body",
      inputPlaceholder: "Optional Message",
      maxInputLength: 50,
      expanderLabel: "Details",
      actions: [requestAction],
      inputSubmitAction: requestAction,
      displayDuration: 0,
      removeOnSelect: false,
      onDismissed() {
        globalThis.__talkPowerDismissed += 1;
      },
    });
  });
  const requestWithoutIgnore = page.locator(
    ".ts-notification",
    { hasText: "request-removes-without-ignore" },
  );
  await requestWithoutIgnore.locator("summary").dispatchEvent("click");
  await requestWithoutIgnore.locator(".ts-notification-input").evaluate(input => {
    input.value = "  Please allow voice  ";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await requestWithoutIgnore.locator(".ts-notification-command", { hasText: "Request" })
    .dispatchEvent("click");
  await page.waitForFunction(() => !(
    [...document.querySelectorAll(".ts-notification")]
      .some(element => element.textContent.includes("request-removes-without-ignore"))
  ));
  assert.deepEqual(
    await page.evaluate(() => globalThis.__talkPowerRequests),
    ["  Please allow voice  "],
  );
  assert.equal(await page.evaluate(() => globalThis.__talkPowerDismissed), 0);
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "pending-talk-power-contract",
      text: "pending body",
      actions: [{
        title: "Cancel",
        destructive: true,
        onSelected(context) {
          context.dismiss();
        },
      }],
      displayDuration: 0,
    });
  });
  const pendingTalkPower = page.locator(
    ".ts-notification",
    { hasText: "pending-talk-power-contract" },
  );
  assert.match(
    await pendingTalkPower.locator(".ts-notification-command", { hasText: "Cancel" })
      .getAttribute("class"),
    /is-destructive/,
  );
  await pendingTalkPower.locator(".ts-notification-command", { hasText: "Cancel" })
    .dispatchEvent("click");
  await page.waitForFunction(() => !(
    [...document.querySelectorAll(".ts-notification")]
      .some(element => element.textContent.includes("pending-talk-power-contract"))
  ));
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "dismiss-one",
      displayDuration: 0,
    });
    globalThis.TeamSpeakNotifications.show({
      title: "dismiss-two",
      displayDuration: 0,
    });
    globalThis.TeamSpeakNotifications.show({
      title: "protected-notification",
      dismissable: false,
      displayDuration: 0,
    });
    globalThis.TeamSpeakNotifications.dismissAll();
  });
  await page.waitForFunction(() => (
    document.querySelectorAll(".ts-notification").length === 1 &&
    document.querySelector(".ts-notification")?.textContent.includes("protected-notification")
  ));
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "swipe-a",
      displayDuration: 0,
    });
    globalThis.TeamSpeakNotifications.show({
      title: "swipe-b",
      displayDuration: 0,
    });
  });
  await moveOverlayToTestHost();
  let box = await page.locator(".ts-notification").last().boundingBox();
  assert.ok(box);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 24);
  await page.mouse.up();
  assert.equal(
    await page.locator(".ts-notification", { hasText: "swipe-a" }).count(),
    1,
  );

  box = await page.locator(".ts-notification").last().boundingBox();
  assert.ok(box);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 25);
  await page.mouse.up();
  await page.waitForFunction(() => !(
    [...document.querySelectorAll(".ts-notification")]
      .some(element => element.textContent.includes("swipe-a"))
  ));
  await resetNotifications();

  await page.evaluate(() => {
    globalThis.TeamSpeakNotifications.show({
      title: "announcement-contract",
      type: "announcement",
      displayDuration: 0,
    });
    globalThis.TeamSpeakNotifications.show({
      title: "info-contract",
      type: "info",
      displayDuration: 0,
    });
  });
  const semanticStyles = await page.evaluate(() => {
    const read = title => {
      const item = [...document.querySelectorAll(".ts-notification")]
        .find(element => element.textContent.includes(title));
      const before = getComputedStyle(item, "::before");
      return {
        className: item.className,
        borderColor: getComputedStyle(item).borderLeftColor,
        background: before.backgroundColor,
        opacity: before.opacity,
      };
    };
    return {
      announcement: read("announcement-contract"),
      info: read("info-contract"),
    };
  });
  assert.match(semanticStyles.announcement.className, /ts-notification-announcement/);
  assert.equal(semanticStyles.announcement.opacity, "0.2");
  assert.match(semanticStyles.info.className, /ts-notification-info/);

  console.log(JSON.stringify({
    ok: true,
    baseUrl,
    checks: [
      "default notification level is info",
      "server setting 524 uses the native property failure title",
      "visible error plays once",
      "grouped error does not replay",
      "pending error plays once when presented",
      "five visible plus pending",
      "pending refill",
      "default grouping",
      "prevent grouping",
      "persistent duration",
      "duplicate timer reset",
      "whole-row selection",
      "hidden dismiss",
      "talk power details, input and destructive cancel",
      "talk power request removes without dismissed callback",
      "pending talk power cancel is visible and destructive",
      "dismiss all respects non-dismissable",
      "swipe threshold",
      "announcement and info styles",
    ],
  }, null, 2));
} finally {
  await browser.close();
}
