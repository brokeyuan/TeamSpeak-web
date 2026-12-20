import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);
const withQuery = require(
  "E:/Workspace/.cache/ts6-parity-vm-20261203/query-isolated.cjs",
);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const fixtureRoot = "E:/Workspace/.cache/ts6-parity-vm-20261203";
const artifactDirectory = join(repoRoot, "artifacts");
const runId = randomBytes(4).toString("hex");
const nickname = `TSWEB-Visual-${runId}`;

function commandValue(name, fallback = null) {
  const prefix = `--${name}=`;
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
    ?? fallback;
}

function parseRows(output) {
  if (!output) return [];
  return output.split("|").filter(Boolean).map(row => {
    const fields = {};
    for (const entry of row.split(" ").filter(Boolean)) {
      const separator = entry.indexOf("=");
      if (separator > 0) {
        fields[entry.slice(0, separator)] = entry.slice(separator + 1);
      }
    }
    return fields;
  });
}

function delay(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function waitFor(test, label, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await test();
    if (value) return value;
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function runQuery(label, command) {
  const session = await withQuery.open(fixtureRoot);
  try {
    return await session.send(label, command);
  } finally {
    session.close();
  }
}

async function observerDatabaseId() {
  const clients = parseRows(
    await runQuery("find web visual observer", `clientfind pattern=${nickname}`),
  );
  const clid = clients.find(row => row.clid)?.clid;
  if (!clid) return null;
  const info = parseRows(
    await runQuery("read web visual observer", `clientinfo clid=${clid}`),
  )[0];
  return info?.client_database_id ? Number(info.client_database_id) : null;
}

async function deleteObserverResources(token, databaseId) {
  const cleanup = {};
  if (token) {
    try {
      await runQuery("delete web visual privilege key", `tokendelete token=${token}`);
      cleanup.tokenDeleted = true;
    } catch (error) {
      // A one-time privilege key is normally consumed during redemption.
      cleanup.tokenDeleted = error.code === 3 || error.code === 1281;
      if (!cleanup.tokenDeleted) cleanup.tokenError = error.message;
    }
  }
  if (databaseId) {
    try {
      await runQuery(
        "delete web visual observer database row",
        `clientdbdelete cldbid=${databaseId}`,
      );
      cleanup.databaseDeleted = true;
    } catch (error) {
      cleanup.databaseDeleted = error.code === 512 || error.code === 1281;
      if (!cleanup.databaseDeleted) cleanup.databaseError = error.message;
    }
  }
  return cleanup;
}

async function selectTarget(page, clientId) {
  const row = page.locator(
    `#channel-tree .tree-person[data-client-id="${clientId}"], ` +
      `#client-list > .client-item[data-client-id="${clientId}"]`,
  ).first();
  await row.waitFor({ state: "attached" });
  await row.evaluate(element => element.click());
  await page.waitForTimeout(500);
}

async function captureState(page, clientId) {
  return page.evaluate(targetClientId => {
    const rect = element => {
      if (!element) return null;
      const value = element.getBoundingClientRect();
      return {
        left: value.left,
        top: value.top,
        right: value.right,
        bottom: value.bottom,
        width: value.width,
        height: value.height,
      };
    };
    const style = (element, properties) => {
      if (!element) return null;
      const computed = getComputedStyle(element);
      return Object.fromEntries(properties.map(property => [
        property,
        computed.getPropertyValue(property),
      ]));
    };
    const statusStyleProperties = [
      "background-color",
      "border-color",
      "border-radius",
      "border-width",
      "box-sizing",
      "color",
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "margin",
      "padding",
    ];
    const statusContainers = [
      ...document.querySelectorAll(".ts-client-info-status"),
    ];
    const statusContainer = statusContainers.find(element =>
      element.querySelector(".ts-talk-power-request-button")
    ) ?? null;
    const requestRows = statusContainer
      ? [...statusContainer.querySelectorAll(".tsv-item-multiline")]
        .filter(row =>
          row.getAttribute("data-status-id") === "talkPower" ||
          row.querySelector(
            "svg[name='phonetic-available'], svg[name='phonetic_available']",
          )
        )
      : [];
    const requestRow = requestRows[0] ?? null;
    const rowIcon = requestRow?.querySelector(
      "svg[name='phonetic-available'], svg[name='phonetic_available']",
    ) ?? null;
    const button = statusContainer?.querySelector(
      ".ts-talk-power-request-button",
    ) ?? null;
    const icon = button?.querySelector("svg") ?? null;
    const primaryText = requestRow?.querySelector(
      ".tsv-item-text > .tsv-flex-grow > .tsv-text-truncate",
    ) ?? requestRow?.querySelector(".tsv-item-text .tsv-flex-grow");
    const subtitle = requestRow?.querySelector(".tsv-item-text-additional") ?? null;
    const details = document.querySelector(".ts-details");
    const buttonStyle = style(button, [
      ...statusStyleProperties,
      "align-items",
      "display",
      "height",
      "justify-content",
      "width",
    ]);
    const rootStyle = getComputedStyle(document.documentElement);
    return {
      url: location.href,
      title: document.title,
      viewport: {
        innerWidth,
        innerHeight,
        devicePixelRatio,
      },
      html: {
        className: document.documentElement.className,
        dataset: { ...document.documentElement.dataset },
        lang: document.documentElement.lang,
      },
      localSettings: {
        language: localStorage.getItem("tsweb_language"),
        theme: localStorage.getItem("tsweb_theme"),
      },
      targetClientId,
      details: details ? {
        rect: rect(details),
        style: style(details, statusStyleProperties),
      } : null,
      statusCount: statusContainers.length,
      requestRowCount: requestRows.length,
      buttonCount: statusContainer?.querySelectorAll(
        ".ts-talk-power-request-button",
      ).length ?? 0,
      status: statusContainer ? {
        rect: rect(statusContainer),
        style: style(statusContainer, statusStyleProperties),
        text: statusContainer.textContent.replace(/\s+/g, " ").trim(),
      } : null,
      requestRow: requestRow ? {
        rect: rect(requestRow),
        text: requestRow.textContent.replace(/\s+/g, " ").trim(),
        html: requestRow.outerHTML,
        icon: rowIcon ? {
          name: rowIcon.getAttribute("name"),
          rect: rect(rowIcon),
          useHref: rowIcon.querySelector("use")?.getAttribute("href") ?? null,
        } : null,
        primaryText: primaryText
          ? {
              text: primaryText.textContent.trim(),
              rect: rect(primaryText),
              style: style(primaryText, statusStyleProperties),
            }
          : null,
        subtitle: subtitle
          ? {
              text: subtitle.textContent.trim(),
              rect: rect(subtitle),
              style: style(subtitle, statusStyleProperties),
            }
          : null,
      } : null,
      button: button ? {
        html: button.outerHTML,
        rect: rect(button),
        className: button.className,
        title: button.getAttribute("aria-label") || button.title || "",
        role: button.getAttribute("role"),
        tabIndex: button.getAttribute("tabindex"),
        style: buttonStyle,
        svg: icon ? {
          name: icon.getAttribute("name"),
          rect: rect(icon),
          useHref: icon.querySelector("use")?.getAttribute("href") ?? null,
          style: style(icon, statusStyleProperties),
        } : null,
      } : null,
      cssVariables: {
        accentColor: rootStyle.getPropertyValue("--tsv-accent-color").trim(),
        onlineColor: rootStyle.getPropertyValue("--tsv-online-color").trim(),
        fontFamily: rootStyle.getPropertyValue("--tsv-font-family").trim(),
        shadedBackground: rootStyle.getPropertyValue("--tsv-shaded-bg").trim(),
      },
      selected: [...document.querySelectorAll(
        ".tree-person.is-selected, .client-item.is-selected, [aria-selected='true']",
      )].slice(0, 10).map(element => ({
        className: element.className,
        clientId: element.getAttribute("data-client-id"),
        text: element.textContent.replace(/\s+/g, " ").trim(),
      })),
      statusHtml: statusContainer?.outerHTML ?? null,
    };
  }, Number(clientId));
}

const baseUrl = commandValue("base-url", "http://127.0.0.1:2044/");
const serverAddress = commandValue("server", "127.0.0.1:19985");
const clientId = Number(commandValue("client-id"));
const stage = commandValue("stage", "pending");
const language = commandValue("language", "zh_Hans");
const theme = commandValue("theme", "light");
const token = process.env.TSWEB_VISUAL_ADMIN_TOKEN || "";
assert.ok(Number.isInteger(clientId) && clientId > 0, "--client-id is required");

await mkdir(artifactDirectory, { recursive: true });
const outputBase = `ts6-talk-power-web-visual-gate-${stage}-${runId}`;
const resultPath = join(artifactDirectory, `${outputBase}.json`);
const screenshotPath = join(artifactDirectory, `${outputBase}.png`);
const detailsPath = join(artifactDirectory, `${outputBase}-details.png`);
const statusPath = join(artifactDirectory, `${outputBase}-status.png`);

const evidence = {
  startedAt: new Date().toISOString(),
  kind: "web-isolated-talk-power-visual-probe",
  stage,
  baseUrl,
  serverAddress,
  viewportRequested: { width: 1280, height: 800, deviceScaleFactor: 1 },
  state: null,
  screenshots: {},
  pageErrors: [],
  consoleErrors: [],
  failureReasons: [],
  passed: false,
};

let browser;
let context;
let page;
let observerDatabase;
try {
  browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    permissions: ["microphone"],
  });
  page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", error => evidence.pageErrors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") evidence.consoleErrors.push(message.text());
  });
  await page.addInitScript(({ selectedLanguage, selectedTheme }) => {
    localStorage.setItem("tsweb_language", selectedLanguage);
    localStorage.setItem("tsweb_theme", selectedTheme);
    localStorage.setItem("tsweb_first_launch_complete_v1", "1");
    localStorage.setItem("tsweb_terms_version", "8");
  }, { selectedLanguage: language, selectedTheme: theme });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator("#f-nickname").waitFor({ state: "visible" });
  const address = page.locator("#f-addr");
  if (await address.isEditable()) {
    await address.fill(serverAddress);
  } else {
    assert.equal(
      (await address.inputValue()).trim(),
      serverAddress.replace(/:\d+$/, ""),
    );
  }
  await page.locator("#f-nickname").fill(nickname);
  await page.locator("#connect-btn").click();
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();

  if (token) {
    const dialog = page.locator("#privilege-key-dialog");
    await dialog.waitFor({ state: "visible" });
    await dialog.locator("#privilege-key-input").fill(token);
    await dialog.locator("#privilege-key-apply").click();
    await dialog.waitFor({ state: "hidden" });
  }

  observerDatabase = await observerDatabaseId();
  await selectTarget(page, clientId);
  const status = page.locator(
    ".ts-client-info-status:has(.ts-talk-power-request-button)",
  );
  await status.waitFor({ state: "visible" });
  await page.locator(".ts-talk-power-request-button").waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts?.ready);

  evidence.state = await captureState(page, clientId);
  await page.screenshot({ path: screenshotPath, animations: "disabled" });
  evidence.screenshots.viewport = screenshotPath;
  await page.locator(".ts-details").screenshot({
    path: detailsPath,
    animations: "disabled",
  });
  evidence.screenshots.details = detailsPath;
  await status.screenshot({ path: statusPath, animations: "disabled" });
  evidence.screenshots.status = statusPath;

  if (evidence.state.requestRowCount === 0) {
    evidence.failureReasons.push("No Talk Power pending status row");
  }
  if (evidence.state.buttonCount !== 1) {
    evidence.failureReasons.push("Expected exactly one Talk Power accessory button");
  }
  if (evidence.state.viewport.innerWidth !== 1280 ||
      evidence.state.viewport.innerHeight !== 800) {
    evidence.failureReasons.push("Viewport is not 1280 by 800");
  }
  if (Math.abs(evidence.state.viewport.devicePixelRatio - 1) > 0.0001) {
    evidence.failureReasons.push("Device pixel ratio is not 1");
  }
  if (evidence.state.localSettings.language !== language) {
    evidence.failureReasons.push("Language did not match the requested value");
  }
  if (evidence.state.localSettings.theme !== theme) {
    evidence.failureReasons.push("Theme did not match the requested value");
  }
  if (evidence.pageErrors.length > 0 || evidence.consoleErrors.length > 0) {
    evidence.failureReasons.push("Page or console errors were present");
  }
} catch (error) {
  evidence.failure = {
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : null,
  };
  if (page) {
    await page.screenshot({
      path: join(artifactDirectory, `${outputBase}-failure.png`),
      animations: "disabled",
    }).catch(() => {});
  }
} finally {
  await page?.locator("#disconnect-btn").evaluate(button => button.click())
    .catch(() => {});
  await delay(500);
  await context?.close().catch(() => {});
  await browser?.close().catch(() => {});
  evidence.cleanup = await deleteObserverResources(token, observerDatabase);
  const cleanupComplete =
    evidence.cleanup.tokenDeleted !== false &&
    evidence.cleanup.databaseDeleted !== false;
  if (!cleanupComplete) {
    evidence.failureReasons.push("Observer cleanup did not complete");
  }
  evidence.finishedAt = new Date().toISOString();
  evidence.failureReasons = [...new Set(evidence.failureReasons)];
  evidence.passed = evidence.failureReasons.length === 0;
  await writeFile(resultPath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify({
    passed: evidence.passed,
    failureReasons: evidence.failureReasons,
    evidence: resultPath,
    screenshots: evidence.screenshots,
    state: evidence.state
      ? {
          viewport: evidence.state.viewport,
          statusCount: evidence.state.statusCount,
          requestRowCount: evidence.state.requestRowCount,
          buttonCount: evidence.state.buttonCount,
          button: evidence.state.button,
        }
      : null,
    cleanup: evidence.cleanup,
  }, null, 2));
}

process.exitCode = evidence.passed ? 0 : 2;
