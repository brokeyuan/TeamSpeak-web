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
  join(artifactDirectory, "ts6-workspace-cross-pane-selection-2027.json");
const screenshotPath = join(
  artifactDirectory,
  "ts6-workspace-cross-pane-selection-2027.png",
);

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

async function selectedKeys(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(
      "#channel-tree .tree-multi-selected[data-tree-key], " +
      "#client-list .tree-multi-selected[data-tree-key]",
    )]
      .map(node => node.dataset.treeKey)
      .filter((key, index, keys) => key && keys.indexOf(key) === index)
  );
}

async function main() {
  await mkdir(artifactDirectory, { recursive: true });
  const [diskMain, diskSelection, servedMain, servedSelection] = await Promise.all([
    readFile(join(repoRoot, "public/js/main.js"), "utf8"),
    readFile(join(repoRoot, "public/js/tree-selection.js"), "utf8"),
    fetch(new URL("js/main.js", baseUrl)).then(response => response.text()),
    fetch(new URL("js/tree-selection.js", baseUrl)).then(response => response.text()),
  ]);
  assert.equal(sha256(servedMain), sha256(diskMain), "2027 is not serving the verified main.js");
  assert.equal(
    sha256(servedSelection),
    sha256(diskSelection),
    "2027 is not serving the verified tree-selection.js",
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
        frames.push(JSON.parse(payload));
      });
    });

    await page.addInitScript(() => {
      localStorage.setItem("tsweb_language", "en");
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Read-only selection QA", "NotAllowedError");
      };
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

    await page.locator("#f-nickname").fill("Cross Pane Selection QA");
    await page.locator("#connect-btn").click();
    const connected = await waitForFrame(frames, 0, frame => frame.type === "connected");
    await page.locator("#channel-tree .channel-item.is-current").first().waitFor();

    const channelRow = page.locator(
      '#channel-tree .channel-item.is-current[data-tree-key^="c:"]:visible',
    ).first();
    await channelRow.waitFor();
    const channelKey = await channelRow.getAttribute("data-tree-key");
    const treeMember = page.locator(
      '#channel-tree [data-tree-key^="m:"]:visible',
    ).first();
    await treeMember.waitFor();
    const memberKey = await treeMember.getAttribute("data-tree-key");
    assert.ok(channelKey && memberKey, "The live tree must expose channel and member keys");

    await treeMember.click();
    await treeMember.click({ modifiers: ["Shift"] });
    const forwardKeys = await selectedKeys(page);
    assert.deepEqual(forwardKeys, [memberKey], "Shift must select only the logical member target");
    assert.equal(
      forwardKeys.some(key => key.startsWith("c:")),
      false,
      "Shift must never add a channel to the multi-selection",
    );

    const allMemberCopies = page.locator(`[data-tree-key="${memberKey}"]`);
    const renderedMemberCopies = await allMemberCopies.count();
    assert.ok(renderedMemberCopies >= 1, "The selected member must exist in the tree");
    assert.equal(
      await allMemberCopies.evaluateAll(nodes =>
        nodes.every(node => node.classList.contains("tree-multi-selected"))),
      true,
      "Every rendered copy of the selected member must share the highlight",
    );

    await page.locator(`#channel-tree [data-tree-key="${channelKey}"]:visible`).click({
      modifiers: ["Control"],
    });
    await page.locator(`#channel-tree [data-tree-key="${channelKey}"]:visible`).click({
      modifiers: ["Shift"],
    });
    const reverseKeys = await selectedKeys(page);
    assert.deepEqual(
      reverseKeys,
      forwardKeys,
      "Ctrl-click and Shift-click on channels must leave the member selection unchanged",
    );

    await treeMember.click({ button: "right" });
    assert.deepEqual(
      await selectedKeys(page),
      reverseKeys,
      "Opening the row context menu must not change the selection or range anchor",
    );
    await page.keyboard.press("Escape");

    await treeMember.click({
      modifiers: ["Control"],
    });
    assert.equal(
      (await selectedKeys(page)).includes(memberKey),
      false,
      "Ctrl-click must remove the selected member",
    );

    await page.screenshot({ path: screenshotPath });
    await page.locator("#disconnect-btn").evaluate(button => button.click());
    await page.locator("#connect-btn").waitFor();

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    const report = {
      realTS3: true,
      baseUrl,
      clientId: connected.clid,
      channelKey,
      memberKey,
      sourceHashes: {
        main: sha256(diskMain),
        treeSelection: sha256(diskSelection),
      },
      forwardKeys,
      reverseKeys,
      channelSelectionBlocked: true,
      contextMenuPreservedSelection: true,
      renderedMemberCopies,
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
