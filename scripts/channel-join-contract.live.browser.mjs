import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const artifactDirectory = join(repoRoot, "artifacts");
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2027/";
const resultPath = process.env.TSWEB_CONTRACT_RESULT_FILE ||
  join(artifactDirectory, "ts6-channel-join-contract-2027.json");
const passwordScreenshotPath = join(
  artifactDirectory,
  "ts6-channel-join-contract-password-2027.png",
);
const focusScreenshotPath = join(
  artifactDirectory,
  "ts6-channel-join-contract-self-focus-2027.png",
);

const parsedBaseUrl = new URL(baseUrl);
assert(
  ["127.0.0.1", "localhost"].includes(parsedBaseUrl.hostname),
  "This live fixture only accepts a loopback TeamSpeak bridge",
);

const productSources = [
  "public/js/main.js",
  "public/js/channel-join-result.js",
  "public/js/notification-sounds.js",
  "public/js/workspace-actions.js",
];

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function waitForFrame(frames, start, predicate) {
  for (let attempt = 0; attempt < 240; attempt++) {
    const frame = frames.slice(start).find(predicate);
    if (frame) return frame;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error("Expected TeamSpeak bridge frame was not received");
}

async function waitForJoinCapture(page, previousCount) {
  await page.waitForFunction(
    count => window.__tswebBlockedJoinFrames.length > count,
    previousCount,
  );
  return page.evaluate(() => {
    const capture = window.__tswebBlockedJoinFrames.at(-1);
    return {
      count: window.__tswebBlockedJoinFrames.length,
      message: capture.message,
      raw: capture.raw,
    };
  });
}

async function triggerDoubleClickJoin(page, target) {
  const count = await page.evaluate(() => window.__tswebBlockedJoinFrames.length);
  await target.click();
  await page.waitForTimeout(80);
  await target.click();
  return waitForJoinCapture(page, count);
}

async function injectFrame(page, frame) {
  await page.evaluate(value => window.__tswebInjectFrame(value), frame);
}

async function audioSourcesAfter(page, start) {
  return page.evaluate(index =>
    window.__tswebAudioDiagnostics.slice(index).map(item => item.src),
  start);
}

async function audioCount(page) {
  return page.evaluate(() => window.__tswebAudioDiagnostics.length);
}

async function installSocketControls(page) {
  await page.evaluate(() => {
    const socket = window.__tswebLastSocket;
    if (!socket) throw new Error("The main TeamSpeak WebSocket was not captured");

    socket.__tswebOriginalSend ||= socket.send.bind(socket);
    socket.__tswebBlockJoinFrames = true;
    socket.send = function controlledSend(data) {
      if (this.__tswebBlockJoinFrames && typeof data === "string") {
        let message;
        try {
          message = JSON.parse(data);
        } catch {
          message = null;
        }
        if (message?.type === "join") {
          window.__tswebBlockedJoinFrames.push({ message, raw: data });
          return;
        }
      }
      return this.__tswebOriginalSend(data);
    };

    window.__tswebBlockedJoinFrames ||= [];
    window.__tswebInjectFrame = frame => {
      socket.onmessage({ data: JSON.stringify(frame) });
    };
  });
}

async function releaseCapturedJoin(page, raw) {
  await page.evaluate(value => {
    const socket = window.__tswebLastSocket;
    socket.__tswebBlockJoinFrames = false;
    socket.__tswebOriginalSend(value);
  }, raw);
}

async function assertNoVisibleJoiningStatus(page) {
  const state = await page.evaluate(() => {
    const status = document.querySelector("#channel-switch-status");
    return {
      bodyText: document.body.innerText,
      statusHidden: status?.hidden !== false,
      statusText: status?.textContent?.trim() || "",
    };
  });
  assert.equal(state.statusHidden, true, "The synthetic Joining status must remain hidden");
  assert.equal(state.statusText, "", "The channel switch status must not display Joining");
  assert.doesNotMatch(
    state.bodyText,
    /(?:^|\n)\s*Joining(?:…|\.\.\.|$)/im,
    "A normal channel join must not display a visible Joining label",
  );
}

async function currentChannelId(page) {
  return page.locator("#channel-tree .channel-item.is-current").first()
    .getAttribute("data-cid");
}

async function notificationSnapshot(page) {
  return page.evaluate(() => ({
    total: document.querySelectorAll(".notification-item").length,
    capacity: document.querySelectorAll(
      '.notification-item[data-notification-tag="channel-join-capacity"]',
    ).length,
    error: document.querySelectorAll(
      '.notification-item[data-notification-tag="channel-join-error"]',
    ).length,
    legacyCapacityBanner: document.querySelectorAll("#channel-capacity-warning").length,
    warnings: document.querySelectorAll(".ts-notification-warning").length,
    errors: document.querySelectorAll(".ts-notification-error").length,
  }));
}

async function injectJoinFailure(page, cid, code, reason) {
  await injectFrame(page, {
    type: "joinFailed",
    cid,
    code,
    message: reason,
    passwordRequired: false,
  });
}

async function main() {
  await mkdir(artifactDirectory, { recursive: true });

  const servedSourceHashes = {};
  for (const relativePath of productSources) {
    const disk = await readFile(join(repoRoot, relativePath), "utf8");
    const webPath = relativePath.replace(/^public\//, "");
    const served = await fetch(new URL(webPath, baseUrl)).then(response => response.text());
    assert.equal(
      sha256(served),
      sha256(disk),
      `2027 is not serving the verified ${relativePath}`,
    );
    servedSourceHashes[webPath] = sha256(disk);
  }

  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const pageErrors = [];
  const consoleErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    const receivedFrames = [];
    const sentFrames = [];
    page.on("websocket", socket => {
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload !== "string") return;
        const frame = JSON.parse(payload);
        Object.defineProperty(frame, "__receivedAt", {
          value: Date.now(),
          enumerable: false,
        });
        receivedFrames.push(frame);
      });
      socket.on("framesent", ({ payload }) => {
        if (typeof payload !== "string") return;
        try {
          sentFrames.push(JSON.parse(payload));
        } catch {}
      });
    });

    await page.addInitScript(() => {
      localStorage.setItem("tsweb_language", "en");
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Read-only channel join QA", "NotAllowedError");
      };

      window.__tswebAudioDiagnostics = [];
      const NativeAudio = window.Audio;
      function DiagnosticAudio(...args) {
        const audio = new NativeAudio(...args);
        window.__tswebAudioDiagnostics.push({
          src: audio.src,
          constructedAt: performance.now(),
        });
        return audio;
      }
      DiagnosticAudio.prototype = NativeAudio.prototype;
      Object.setPrototypeOf(DiagnosticAudio, NativeAudio);
      window.Audio = DiagnosticAudio;

      const NativeWebSocket = window.WebSocket;
      function TrackedWebSocket(...args) {
        const socket = new NativeWebSocket(...args);
        window.__tswebLastSocket = socket;
        return socket;
      }
      TrackedWebSocket.prototype = NativeWebSocket.prototype;
      Object.setPrototypeOf(TrackedWebSocket, NativeWebSocket);
      window.WebSocket = TrackedWebSocket;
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
    if (await page.locator("#entry-create-account").isVisible().catch(() => false)) {
      await page.locator("#entry-create-account").click();
    }
    await page.locator("#entry-continue-guest").click();
    await page.locator("#entry-stage-theme").waitFor({ state: "visible" });
    await page.locator("#entry-theme-continue").click();
    await page.locator("#entry-stage-finish").waitFor({ state: "visible" });
    await page.locator("#entry-finish-setup").click();
    await page.locator("#f-nickname").fill("Channel Join Contract QA");
    await page.locator("#connect-btn").click();

    const connected = await waitForFrame(
      receivedFrames,
      0,
      frame => frame.type === "connected",
    );
    await page.locator("#channel-tree .channel-item.is-current").first().waitFor();
    await installSocketControls(page);

    const initialCid = await currentChannelId(page);
    const target = page.locator(
      "#channel-tree .channel-item:not(.is-current,.channel-spacer,.has-password,.is-full):visible",
    ).first();
    await target.waitFor();
    const targetCid = await target.getAttribute("data-cid");
    assert.ok(targetCid && targetCid !== initialCid);

    const audioBeforeRealJoin = await audioCount(page);
    const realJoinCapture = await triggerDoubleClickJoin(page, target);
    assert.equal(realJoinCapture.message.type, "join");
    assert.equal(realJoinCapture.message.cid, targetCid);
    assert.equal(
      await currentChannelId(page),
      initialCid,
      "The current channel must not change before the server confirms the join",
    );
    await assertNoVisibleJoiningStatus(page);

    const realMoveStart = receivedFrames.length;
    await releaseCapturedJoin(page, realJoinCapture.raw);
    await page.locator(
      `#channel-tree .channel-item.is-current[data-cid="${targetCid}"]`,
    ).waitFor();
    const realJoined = await waitForFrame(
      receivedFrames,
      realMoveStart,
      frame => frame.type === "joined" && String(frame.cid) === String(targetCid),
    );
    await assertNoVisibleJoiningStatus(page);
    const realJoinAudio = await audioSourcesAfter(page, audioBeforeRealJoin);
    assert.equal(
      realJoinAudio.filter(src => /\/sound\/channel_switched\.wav$/.test(src)).length,
      1,
      "A confirmed real channel switch must play channel_switched.wav once",
    );
    await installSocketControls(page);

    const failureCid = await page.evaluate(excludedCid => {
      const candidate = Array.from(
        document.querySelectorAll("#channel-tree .channel-item[data-cid]"),
      ).find(item =>
        item.dataset.cid !== excludedCid &&
        !item.classList.contains("channel-spacer") &&
        item.getClientRects().length > 0);
      return candidate?.dataset.cid || "";
    }, targetCid);
    assert.ok(failureCid, "A second visible channel is required for failure QA");
    const syntheticTarget = page.locator(
      `#channel-tree .channel-item[data-cid="${failureCid}"]`,
    );
    const sourceCid = await currentChannelId(page);
    const firstPasswordJoin = await triggerDoubleClickJoin(page, syntheticTarget);
    assert.equal(firstPasswordJoin.message.cid, failureCid);
    assert.equal(await currentChannelId(page), sourceCid);
    await assertNoVisibleJoiningStatus(page);
    let notices = await notificationSnapshot(page);
    const noticeCountBeforePassword = notices.total;

    await injectJoinFailure(page, failureCid, 781, "channel password required (id=781)");
    const passwordPanel = page.locator(".workspace-channel-password");
    await passwordPanel.waitFor({ state: "visible" });
    assert.equal(await passwordPanel.evaluate(dialog => dialog.open), true);
    assert.equal(await page.locator(".workspace-channel-password .password-error").isHidden(), true);
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.matches(".workspace-channel-password input")),
      true,
      "The first 781 response must focus the password input",
    );
    assert.equal(await currentChannelId(page), sourceCid);
    notices = await notificationSnapshot(page);
    assert.equal(notices.total, noticeCountBeforePassword);

    await page.locator(".workspace-channel-password input").fill("incorrect-password");
    const passwordSubmitCount =
      await page.evaluate(() => window.__tswebBlockedJoinFrames.length);
    await page.locator(".workspace-channel-password .password-join").click();
    await waitForJoinCapture(page, passwordSubmitCount);
    await injectJoinFailure(page, failureCid, 781, "channel password required (id=781)");
    await page.locator(".workspace-channel-password .password-error").waitFor({
      state: "visible",
    });
    assert.equal(await passwordPanel.evaluate(dialog => dialog.open), true);
    assert.equal(
      await page.locator(".workspace-channel-password .password-error").textContent(),
      "Invalid password",
    );
    assert.equal(
      await page.locator(".workspace-channel-password input").inputValue(),
      "",
    );
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.matches(".workspace-channel-password input")),
      true,
      "A repeated 781 must keep the password panel open and refocus its input",
    );
    assert.equal(await currentChannelId(page), sourceCid);
    await page.screenshot({ path: passwordScreenshotPath });
    await page.locator(".workspace-channel-password .password-cancel").click();

    const capacityJoin777 = await triggerDoubleClickJoin(page, syntheticTarget);
    assert.equal(capacityJoin777.message.cid, failureCid);
    await injectJoinFailure(page, failureCid, 777, "channel is full (id=777)");
    await page.locator(
      '.notification-item[data-notification-tag="channel-join-capacity"]',
    ).waitFor({ state: "visible" });
    notices = await notificationSnapshot(page);
    assert.equal(notices.capacity, 1);
    assert.ok(notices.warnings >= 1);
    assert.equal(notices.legacyCapacityBanner, 0);
    assert.equal(await currentChannelId(page), sourceCid);

    const capacityJoin778 = await triggerDoubleClickJoin(page, syntheticTarget);
    assert.equal(capacityJoin778.message.cid, failureCid);
    await injectJoinFailure(page, failureCid, 778, "max family clients reached (id=778)");
    await page.waitForFunction(() =>
      document.querySelector(
        '.notification-item[data-notification-tag="channel-join-capacity"] ' +
        ".ts-notification-occurrences",
      )?.dataset.count === "2");
    notices = await notificationSnapshot(page);
    assert.equal(notices.capacity, 1);
    assert.equal(notices.legacyCapacityBanner, 0);

    const silentJoin = await triggerDoubleClickJoin(page, syntheticTarget);
    assert.equal(silentJoin.message.cid, failureCid);
    notices = await notificationSnapshot(page);
    const noticesBeforeSilent = notices;
    await injectJoinFailure(
      page,
      failureCid,
      2568,
      "insufficient permissions to join channel (id=2568)",
    );
    await page.waitForTimeout(200);
    notices = await notificationSnapshot(page);
    assert.deepEqual(notices, noticesBeforeSilent, "2568 must be completely silent");
    assert.equal(await passwordPanel.isVisible(), false);
    await assertNoVisibleJoiningStatus(page);
    assert.equal(await currentChannelId(page), sourceCid);

    const unknownJoin = await triggerDoubleClickJoin(page, syntheticTarget);
    assert.equal(unknownJoin.message.cid, failureCid);
    await injectJoinFailure(page, failureCid, 9999, "unexpected join failure");
    await page.locator(
      '.notification-item[data-notification-tag="channel-join-error"]',
    ).waitFor({ state: "visible" });
    notices = await notificationSnapshot(page);
    assert.equal(notices.error, 1);
    assert.ok(notices.errors >= 1);
    assert.equal(notices.legacyCapacityBanner, 0);

    const qaChannels = [
      {
        id: "9900",
        name: "QA Parent",
        parentID: "0",
        order: "0",
        isDefault: false,
        passwordProtected: false,
        maxClientsUnlimited: true,
        maxFamilyClientsUnlimited: true,
      },
      {
        id: "9901",
        name: "QA Child",
        parentID: "9900",
        order: "0",
        isDefault: false,
        passwordProtected: false,
        maxClientsUnlimited: true,
        maxFamilyClientsUnlimited: true,
      },
      {
        id: "9902",
        name: "QA Deep Target",
        parentID: "9901",
        order: "0",
        isDefault: false,
        passwordProtected: false,
        maxClientsUnlimited: true,
        maxFamilyClientsUnlimited: true,
      },
      {
        id: "9903",
        name: "QA Kick Target",
        parentID: "0",
        order: "9900",
        isDefault: false,
        passwordProtected: false,
        maxClientsUnlimited: true,
        maxFamilyClientsUnlimited: true,
      },
      {
        id: "9904",
        name: "QA Neutral Target",
        parentID: "0",
        order: "9903",
        isDefault: false,
        passwordProtected: false,
        maxClientsUnlimited: true,
        maxFamilyClientsUnlimited: true,
      },
    ];
    await injectFrame(page, { type: "channels", channels: qaChannels });
    await page.locator('#channel-tree .channel-item[data-cid="9902"]').waitFor({
      state: "attached",
    });
    const deepTarget = {
      cid: "9902",
      parentCid: "9901",
    };
    const kickTarget = {
      cid: "9903",
    };
    const neutralTarget = {
      cid: "9904",
    };

    const collapsed = await page.evaluate(parentCid => {
      const parent = document.querySelector(
        `.channel-item[data-cid="${parentCid}"]`,
      );
      const parentRow = parent?.closest("li")?.querySelector(
        ":scope > .tree-row > .channel-item",
      );
      const expander = parentRow?.querySelector(".ts-expander");
      const nested = parentRow?.closest("li")?.querySelector(
        ":scope > ul",
      );
      if (!expander || !nested) return false;
      expander.click();
      return nested.hidden;
    }, deepTarget.parentCid);
    assert.equal(collapsed, true, "The deep target parent must be collapsed");
    await page.locator("#chat-input").focus();

    const self = {
      id: connected.clid,
      cid: sourceCid,
      type: 0,
      nickname: connected.nickname,
      uid: connected.uid,
      isSelf: true,
    };
    const currentBeforeMoved = sourceCid;
    const movedAudioStart = await audioCount(page);
    await injectFrame(page, {
      type: "clientMoved",
      id: connected.clid,
      client: self,
      oldCid: currentBeforeMoved,
      cid: deepTarget.cid,
      reasonID: 1,
      invokerID: 0,
    });
    await page.locator(
      `#channel-tree .channel-item.is-current[data-cid="${deepTarget.cid}"]`,
    ).waitFor();
    await page.waitForTimeout(320);
    const movedAudio = await audioSourcesAfter(page, movedAudioStart);
    assert.equal(
      movedAudio.filter(src => /\/sound\/you_were_moved\.wav$/.test(src)).length,
      1,
      "A reasonID 1 self move must play you_were_moved.wav once",
    );
    assert.equal(
      await page.evaluate(clientId =>
        document.activeElement?.matches(
          `.tree-person[data-client-id="${clientId}"]`,
        ), connected.clid),
      true,
      "A reasonID 1 self move must focus the self client row",
    );
    assert.equal(
      await page.locator(
        `#channel-tree .channel-item[data-cid="${deepTarget.cid}"]`,
      ).isVisible(),
      true,
      "Self focus must expand the collapsed channel ancestors",
    );
    await page.screenshot({ path: focusScreenshotPath });

    const kickedFromCid = await currentChannelId(page);
    const kickedAudioStart = await audioCount(page);
    await injectFrame(page, {
      type: "clientMoved",
      id: connected.clid,
      client: { ...self, cid: kickedFromCid },
      oldCid: kickedFromCid,
      cid: kickTarget.cid,
      reasonID: 4,
      invokerID: 1,
    });
    await page.locator(
      `#channel-tree .channel-item.is-current[data-cid="${kickTarget.cid}"]`,
    ).waitFor();
    await page.waitForTimeout(320);
    const kickedAudio = await audioSourcesAfter(page, kickedAudioStart);
    assert.equal(
      kickedAudio.filter(src => /\/sound\/you_kicked_channel\.wav$/.test(src)).length,
      1,
      "A reasonID 4 self move must play you_kicked_channel.wav once",
    );
    assert.equal(
      await page.evaluate(clientId =>
        document.activeElement?.matches(
          `.tree-person[data-client-id="${clientId}"]`,
        ), connected.clid),
      true,
      "A reasonID 4 self move must focus the self client row",
    );

    await page.locator("#chat-input").focus();
    const neutralFromCid = await currentChannelId(page);
    await injectFrame(page, {
      type: "clientMoved",
      id: connected.clid,
      client: { ...self, cid: neutralFromCid },
      oldCid: neutralFromCid,
      cid: neutralTarget.cid,
      reasonID: 0,
      invokerID: 0,
    });
    await page.locator(
      `#channel-tree .channel-item.is-current[data-cid="${neutralTarget.cid}"]`,
    ).waitFor();
    await page.waitForTimeout(320);
    assert.equal(
      await page.evaluate(clientId =>
        document.activeElement?.matches(
          `.tree-person[data-client-id="${clientId}"]`,
        ), connected.clid),
      false,
      "A reasonID 0 self move must not focus the self client row",
    );

    await page.locator("#disconnect-btn").evaluate(button => button.click());
    await page.locator("#connect-btn").waitFor();
    assert.deepEqual(pageErrors, []);

    const report = {
      baseUrl,
      realTS3: true,
      controlledServerEvents: true,
      serverEventInjection: {
        joinFramesBlocked: true,
        nonJoinFramesForwarded: true,
        reason: "The production TS3 server does not expose deterministic 781/777/778/2568 and forced-move fixtures.",
      },
      servedSourceHashes,
      connected: {
        clid: connected.clid,
        cid: connected.cid,
        nickname: connected.nickname,
      },
      realJoin: {
        fromCid: initialCid,
        toCid: targetCid,
        noVisibleJoining: true,
        currentUnchangedUntilConfirmation: true,
        joinedFrameCid: realJoined.cid,
        channelSwitchSoundCount: 1,
      },
      password781: {
        firstFailureOpenedPanel: true,
        retryKeptPanelOpen: true,
        invalidPasswordMessage: "Invalid password",
        inputClearedAndRefocused: true,
      },
      capacity: {
        warningFor777: true,
        warningFor778: true,
        coalescedOccurrences: 2,
        legacyBannerCount: 0,
      },
      silent2568: {
        noNotification: true,
        noPasswordPanel: true,
        noInlineStatus: true,
      },
      unknownError: {
        errorNotification: true,
        code: 9999,
      },
      selfMoveSounds: {
        switchedChannel: 1,
        youWereMoved: 1,
        youKickedChannel: 1,
      },
      selfFocus: {
        reasonID1Focused: true,
        reasonID1ExpandedCollapsedAncestor: true,
        reasonID4Focused: true,
        reasonID0Focused: false,
        deepTargetCid: deepTarget.cid,
        deepTargetParentCid: deepTarget.parentCid,
        kickTargetCid: kickTarget.cid,
        neutralTargetCid: neutralTarget.cid,
      },
      screenshots: {
        password: passwordScreenshotPath,
        selfFocus: focusScreenshotPath,
      },
      sentJoinFrames: sentFrames.filter(frame => frame.type === "join").length,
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
