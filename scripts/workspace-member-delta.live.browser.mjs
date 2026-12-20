import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const artifactDirectory = join(repoRoot, "artifacts");
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2027/";
const serverAddress = process.env.TSWEB_LIVE_SERVER || "127.0.0.1:19985";
const resultPath = process.env.TSWEB_RESULT_FILE ||
  join(artifactDirectory, "ts6-workspace-member-delta-2027.json");
const screenshotPath = process.env.TSWEB_SCREENSHOT_FILE ||
  join(artifactDirectory, `${basename(resultPath, ".json")}.png`);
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

async function enterGuestApp(page) {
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
  const continueGuest = page.locator("#entry-continue-guest");
  if (await continueGuest.isVisible().catch(() => false)) {
    await continueGuest.click();
    await page.locator("#entry-stage-theme").waitFor({ state: "visible" });
    await page.locator("#entry-theme-continue").click();
    await page.locator("#entry-stage-finish").waitFor({ state: "visible" });
    await page.locator("#entry-finish-setup").click();
  }
  await page.locator("#f-nickname").waitFor({ state: "visible" });
}

async function connectClient(page, nickname, frames) {
  const start = frames.length;
  await enterGuestApp(page);
  await page.locator("#f-nickname").fill(nickname);
  const addressInput = page.locator("#f-addr");
  if (await addressInput.isEditable()) await addressInput.fill(serverAddress);
  await page.locator("#connect-btn").click();
  const connected = await waitForFrame(
    frames,
    start,
    frame => frame.type === "connected",
  );
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();
  const privilegeKeyCancel = page.locator("#privilege-key-cancel");
  if (await privilegeKeyCancel.isVisible().catch(() => false)) {
    await privilegeKeyCancel.click();
  }
  return connected;
}

async function moveByMouse(page, targetCid) {
  const target = page.locator(
    `#channel-tree .channel-item[data-cid="${targetCid}"]`,
  ).first();
  await target.waitFor();
  await target.click();
  await page.waitForTimeout(80);
  await target.click();
}

function observePage(page, label, pageErrors, consoleErrors) {
  const frames = [];
  page.on("pageerror", error => pageErrors.push(`${label}: ${error.message}`));
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(`${label}: ${message.text()}`);
  });
  page.on("websocket", socket => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") return;
      frames.push(JSON.parse(payload));
    });
  });
  return frames;
}

async function main() {
  await mkdir(artifactDirectory, { recursive: true });
  const [diskMain, servedMain] = await Promise.all([
    readFile(join(repoRoot, "public/js/main.js"), "utf8"),
    fetch(new URL("js/main.js", baseUrl)).then(response => response.text()),
  ]);
  assert.equal(sha256(servedMain), sha256(diskMain), "2027 is not serving the verified main.js");

  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const pageErrors = [];
  const consoleErrors = [];

  try {
    const contexts = await Promise.all([
      browser.newContext({ viewport: { width: 1280, height: 800 } }),
      browser.newContext({ viewport: { width: 1280, height: 800 } }),
      browser.newContext({ viewport: { width: 1280, height: 800 } }),
    ]);
    for (const context of contexts) {
      await context.addInitScript(() => {
        localStorage.setItem("tsweb_language", "en");
        navigator.mediaDevices.getUserMedia = async () => {
          throw new DOMException("Read-only member-delta QA", "NotAllowedError");
        };
      });
    }

    const [anchorPage, newcomerPage, destinationPage] = await Promise.all(
      contexts.map(context => context.newPage()),
    );
    for (const page of [anchorPage, newcomerPage, destinationPage]) {
      page.setDefaultTimeout(15_000);
    }
    const anchorFrames = observePage(anchorPage, "anchor", pageErrors, consoleErrors);
    const newcomerFrames = observePage(newcomerPage, "newcomer", pageErrors, consoleErrors);
    const destinationFrames = observePage(destinationPage, "destination", pageErrors, consoleErrors);

    const anchor = await connectClient(anchorPage, "Delta Anchor QA", anchorFrames);
    const anchorKey = `m:${anchor.clid}`;
    await anchorPage.locator(`#channel-tree [data-tree-key="${anchorKey}"]`).waitFor();
    await anchorPage.evaluate(key => {
      const node = document.querySelector(`#channel-tree [data-tree-key="${key}"]`);
      node.dataset.memberDeltaProbe = "anchor";
      window.__memberDeltaProbe = node;
    }, anchorKey);

    const newcomer = await connectClient(
      newcomerPage,
      "Delta Newcomer QA",
      newcomerFrames,
    );
    const newcomerKey = `m:${newcomer.clid}`;
    const newcomerRow = anchorPage.locator(
      `#channel-tree [data-tree-key="${newcomerKey}"]`,
    );
    await newcomerRow.waitFor();
    await newcomerRow.click();
    await anchorPage.locator("#workspace-item-details .ts-details--member").waitFor();
    await anchorPage.waitForFunction(expected => {
      return document.querySelector("#selected-channel-title")
        ?.textContent
        ?.includes(expected);
    }, "Delta Newcomer QA");
    await anchorPage.locator("#workspace-item-details .ts-details__member-groups").waitFor();
    const detailScrollBefore = await anchorPage.evaluate(() => {
      const scroll = document.querySelector(
        "#workspace-item-details .ts-details__scroll",
      );
      if (!scroll) return null;
      scroll.scrollTop = Math.min(41, scroll.scrollHeight - scroll.clientHeight);
      return {
        scrollTop: scroll.scrollTop,
        maxScrollTop: scroll.scrollHeight - scroll.clientHeight,
      };
    });
    const anchorProbe = await anchorPage.locator(
      `#channel-tree [data-tree-key="${anchorKey}"]`,
    ).getAttribute("data-member-delta-probe");
    if (anchorProbe !== "anchor") {
      throw new Error(
        "clientEnter must preserve the existing member node identity: " +
        JSON.stringify({
          anchorProbe,
          frames: anchorFrames.map(frame => ({
            type: frame.type,
            id: frame.id ?? frame.client?.id,
            cid: frame.cid ?? frame.client?.cid,
          })),
        }),
      );
    }

    const destination = await connectClient(
      destinationPage,
      "Delta Destination QA",
      destinationFrames,
    );
    const destinationKey = `m:${destination.clid}`;
    await anchorPage.locator(`#channel-tree [data-tree-key="${destinationKey}"]`).waitFor();

    const targetCid = await destinationPage.locator(
      "#channel-tree .channel-item:not(.is-current,.channel-spacer):visible",
    ).first().getAttribute("data-cid");
    assert.ok(targetCid, "The live server must expose a destination channel");
    const destinationMoveStart = anchorFrames.length;
    await moveByMouse(destinationPage, targetCid);
    await waitForFrame(
      anchorFrames,
      destinationMoveStart,
      frame => frame.type === "clientMoved" &&
        frame.id === destination.clid &&
        String(frame.cid) === String(targetCid),
    );
    await anchorPage.waitForFunction(({ targetCid, destinationKey }) => {
      const channel = document.querySelector(
        `#channel-tree .channel-item[data-cid="${targetCid}"]`,
      );
      const nested = channel?.closest("li")?.querySelector(":scope > ul");
      return Boolean(nested?.querySelector(`[data-tree-key="${destinationKey}"]`));
    }, { targetCid, destinationKey });

    await anchorPage.evaluate(({ anchorKey, destinationKey }) => {
      const anchorNode = document.querySelector(`#channel-tree [data-tree-key="${anchorKey}"]`);
      const destinationNode = document.querySelector(
        `#channel-tree [data-tree-key="${destinationKey}"]`,
      );
      anchorNode.dataset.memberDeltaProbe = "anchor-before-move";
      destinationNode.dataset.memberDeltaProbe = "destination-before-move";
    }, { anchorKey, destinationKey });

    const newcomerMoveStart = anchorFrames.length;
    await moveByMouse(newcomerPage, targetCid);
    const moved = await waitForFrame(
      anchorFrames,
      newcomerMoveStart,
      frame => frame.type === "clientMoved" &&
        frame.id === newcomer.clid &&
        String(frame.cid) === String(targetCid),
    );
    assert.equal(
      await anchorPage.locator(`#channel-tree [data-tree-key="${anchorKey}"]`)
        .getAttribute("data-member-delta-probe"),
      "anchor-before-move",
      "clientMoved must preserve an unrelated member node",
    );
    assert.equal(
      await anchorPage.locator(`#channel-tree [data-tree-key="${destinationKey}"]`)
        .getAttribute("data-member-delta-probe"),
      "destination-before-move",
      "clientMoved must preserve the destination occupant node",
    );
    assert.equal(
      await anchorPage.evaluate(({ targetCid, newcomerKey }) => {
        const channel = document.querySelector(
          `#channel-tree .channel-item[data-cid="${targetCid}"]`,
        );
        const nested = channel?.closest("li")?.querySelector(":scope > ul");
        return Boolean(nested?.querySelector(`[data-tree-key="${newcomerKey}"]`));
      }, { targetCid, newcomerKey }),
      true,
      "clientMoved must place the moved member under the destination channel",
    );
    const detailAfterMove = await anchorPage.evaluate(() => {
      const root = document.querySelector("#workspace-item-details .ts-details--member");
      const scroll = root?.querySelector(".ts-details__scroll");
      return {
        title: document.querySelector("#selected-channel-title")?.textContent?.trim() || "",
        kind: root?.getAttribute("data-kind") || "",
        scrollTop: scroll?.scrollTop ?? null,
      };
    });
    assert.equal(detailAfterMove.kind, "member");
    assert.match(detailAfterMove.title, /Delta Newcomer QA/);
    assert.equal(detailAfterMove.scrollTop, detailScrollBefore?.scrollTop ?? 0);

    const leaveStart = anchorFrames.length;
    await newcomerPage.locator("#disconnect-btn").evaluate(button => button.click());
    await waitForFrame(
      anchorFrames,
      leaveStart,
      frame => frame.type === "clientLeave" && frame.id === newcomer.clid,
    );
    await anchorPage.locator(`#channel-tree [data-tree-key="${newcomerKey}"]`).waitFor({
      state: "detached",
    });
    const connectionLost = anchorPage.locator(
      '#selected-channel-title .ts-workspace-title-status[name="connection-lost"]',
    );
    await connectionLost.waitFor();
    assert.match(
      await anchorPage.locator("#selected-channel-title").textContent(),
      /Delta Newcomer QA/,
    );
    assert.equal(
      await anchorPage.locator(`#channel-tree [data-tree-key="${anchorKey}"]`)
        .getAttribute("data-member-delta-probe"),
      "anchor-before-move",
      "clientLeave must preserve an unrelated member node",
    );
    assert.equal(
      await anchorPage.locator(`#channel-tree [data-tree-key="${destinationKey}"]`)
        .getAttribute("data-member-delta-probe"),
      "destination-before-move",
      "clientLeave must preserve another member in the same channel",
    );

    const reconnectPage = await contexts[1].newPage();
    reconnectPage.setDefaultTimeout(15_000);
    const reconnectFrames = observePage(
      reconnectPage,
      "newcomer-reconnect",
      pageErrors,
      consoleErrors,
    );
    const reconnected = await connectClient(
      reconnectPage,
      "Delta Newcomer QA",
      reconnectFrames,
    );
    const reconnectedKey = `m:${reconnected.clid}`;
    await anchorPage.locator(
      `#channel-tree [data-tree-key="${reconnectedKey}"]`,
    ).waitFor();
    await connectionLost.waitFor({ state: "detached" });
    const detailAfterReconnect = await anchorPage.evaluate(() => ({
      title: document.querySelector("#selected-channel-title")?.textContent?.trim() || "",
      connectionLost: Boolean(document.querySelector(
        '#selected-channel-title .ts-workspace-title-status[name="connection-lost"]',
      )),
    }));
    assert.match(detailAfterReconnect.title, /Delta Newcomer QA/);
    assert.equal(detailAfterReconnect.connectionLost, false);

    await anchorPage.screenshot({ path: screenshotPath });
    await Promise.all([
      anchorPage.locator("#disconnect-btn").evaluate(button => button.click()).catch(() => {}),
      destinationPage.locator("#disconnect-btn").evaluate(button => button.click()).catch(() => {}),
      reconnectPage.locator("#disconnect-btn").evaluate(button => button.click()).catch(() => {}),
    ]);

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    const report = {
      realTS3: true,
      baseUrl,
      serverAddress,
      sourceHash: sha256(diskMain),
      anchorClientId: anchor.clid,
      newcomerClientId: newcomer.clid,
      reconnectedClientId: reconnected.clid,
      destinationClientId: destination.clid,
      destinationCid: targetCid,
      enterPreservedExistingNode: true,
      movePreservedUnrelatedAndDestinationNodes: true,
      leavePreservedUnrelatedAndDestinationNodes: true,
      departedDetailShowedConnectionLost: true,
      reconnectedDetailClearedConnectionLost: true,
      movedFrame: {
        id: moved.id,
        cid: moved.cid,
        reasonID: moved.reasonID,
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
