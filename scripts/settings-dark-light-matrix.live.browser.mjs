import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const artifactDirectory = join(repoRoot, "artifacts");
const defaultBaseUrl = "http://127.0.0.1:2027/";
const themes = ["dark", "light"];
const viewport = Object.freeze({ width: 1280, height: 800 });
const deviceScaleFactor = 1;
const expectedPageCount = 14;
const chromePath = "C:/Program Files/Google/Chrome/Application/chrome.exe";

function argumentValue(name) {
  const prefix = `--${name}=`;
  const inline = process.argv.find(argument => argument.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : "";
}

function positionalUrl() {
  const optionsWithValues = new Set(["--url", "--result"]);
  for (let index = 2; index < process.argv.length; index += 1) {
    const argument = process.argv[index];
    if (optionsWithValues.has(argument)) {
      index += 1;
      continue;
    }
    if (argument.startsWith("--")) continue;
    return argument;
  }
  return "";
}

function normalizedBaseUrl(value) {
  const parsed = new URL(value || defaultBaseUrl);
  assert(
    ["127.0.0.1", "localhost"].includes(parsed.hostname),
    "This live matrix only accepts a loopback TeamSpeak bridge",
  );
  if (!parsed.pathname.endsWith("/")) parsed.pathname += "/";
  parsed.search = "";
  parsed.hash = "";
  return parsed.href;
}

const baseUrl = normalizedBaseUrl(
  argumentValue("url") || positionalUrl() || process.env.TSWEB_BASE_URL,
);
const portLabel = new URL(baseUrl).port || "default";
const resultPath = argumentValue("result") ||
  process.env.TSWEB_RESULT_FILE ||
  join(
    artifactDirectory,
    `ts6-settings-dark-light-matrix-${portLabel}.json`,
  );

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function safeFilePart(value) {
  return String(value).replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "");
}

async function waitForFrame(frames, predicate) {
  // The bridge allows 20 seconds for cold TeamSpeak initialization. Keep the
  // matrix above that server-side limit so a slow first identity cannot be
  // mistaken for a layout regression.
  for (let attempt = 0; attempt < 600; attempt += 1) {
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
  await page.locator("#f-nickname").fill("Settings Matrix QA");
  await page.locator("#connect-btn").click();

  await waitForFrame(frames, frame => frame.type === "connected");
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();
}

async function openConnectedSettings(page) {
  const trigger = page
    .locator("#main-screen [data-open-settings]:visible")
    .last();
  await trigger.waitFor({ state: "visible" });
  await trigger.click();

  const activity = page.locator("#settings-dialog");
  await activity.waitFor({ state: "visible" });
  await page.locator("#settings-title").waitFor({ state: "visible" });
  assert.equal(
    await page.locator("#app").getAttribute("data-settings-surface"),
    "connected",
  );
  return activity;
}

async function visibleSettingTabs(activity) {
  await activity.locator("[data-setting-tab]:visible").first().waitFor();
  return activity.locator("[data-setting-tab]:visible").evaluateAll(nodes =>
    nodes.map(node => ({
      id: node.dataset.settingTab,
      label: node.textContent.replace(/\s+/g, " ").trim(),
      ariaCurrent: node.getAttribute("aria-current"),
      tabIndex: node.tabIndex,
    })),
  );
}

async function inspectCurrentPage(page, pageId, screenshotPath) {
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() =>
      requestAnimationFrame(resolve)));
  });

  const snapshot = await page.evaluate(({ expectedPageId, componentSelectors }) => {
    const visible = node => {
      if (!(node instanceof Element)) return false;
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number.parseFloat(style.opacity || "1") > 0 &&
        rect.width > 0 &&
        rect.height > 0;
    };

    const rectSnapshot = node => {
      const rect = node.getBoundingClientRect();
      return {
        x: Number(rect.x.toFixed(3)),
        y: Number(rect.y.toFixed(3)),
        width: Number(rect.width.toFixed(3)),
        height: Number(rect.height.toFixed(3)),
      };
    };

    const styleSnapshot = node => {
      if (!node) return null;
      const style = getComputedStyle(node);
      return {
        tagName: node.tagName.toLowerCase(),
        className: typeof node.className === "string" ? node.className : "",
        text: node.textContent.replace(/\s+/g, " ").trim().slice(0, 180),
        rect: rectSnapshot(node),
        backgroundColor: style.backgroundColor,
        color: style.color,
        borderColor: style.borderColor,
        borderWidth: style.borderWidth,
        borderRadius: style.borderRadius,
        boxShadow: style.boxShadow,
        display: style.display,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        margin: style.margin,
        minHeight: style.minHeight,
        opacity: style.opacity,
        padding: style.padding,
      };
    };

    const samples = selector => [...document.querySelectorAll(selector)]
      .filter(visible)
      .slice(0, 4)
      .map(node => ({
        ...styleSnapshot(node),
        disabled: "disabled" in node ? node.disabled : node.hasAttribute("disabled"),
        role: node.getAttribute("role"),
        ariaChecked: node.getAttribute("aria-checked"),
        ariaDisabled: node.getAttribute("aria-disabled"),
        checked: "checked" in node ? node.checked : null,
      }));

    const dialog = document.querySelector("#settings-dialog");
    const shell = dialog?.querySelector(".settings-shell");
    const sidebar = dialog?.querySelector(".settings-sidebar");
    const header = dialog?.querySelector(".settings-sidebar-head");
    const body = dialog?.querySelector(".settings-content");
    const pageNodes = [...document.querySelectorAll("[data-setting-page]")]
      .filter(visible);
    const currentPage = pageNodes.find(node =>
      node.dataset.settingPage === expectedPageId);
    const selectedTabs = [...dialog.querySelectorAll("[data-setting-tab]")]
      .filter(node => node.getAttribute("aria-current") === "page");
    const dialogStyle = dialog ? getComputedStyle(dialog) : null;
    const documentElement = document.documentElement;

    return {
      visiblePageIds: pageNodes.map(node => node.dataset.settingPage),
      currentPageFound: Boolean(currentPage),
      selectedTabIds: selectedTabs.map(node => node.dataset.settingTab),
      selectedTabTabIndex: selectedTabs.map(node => node.tabIndex),
      theme: documentElement.dataset.theme,
      settingsRoot: {
        viewSizeClass: [...dialog.classList].find(className =>
          className.startsWith("tsv-view-size-category-h-")) || null,
        categorySidebarOwner: sidebar?.parentElement?.hasAttribute(
          "data-settings-category-sidebar-host",
        )
          ? "rail"
          : sidebar?.closest("#settings-dialog")
            ? "activity"
            : "detached",
        cssVariables: {
          background: dialogStyle?.getPropertyValue("--ts6-settings-bg").trim(),
          card: dialogStyle?.getPropertyValue("--ts6-settings-card-bg").trim(),
          header: dialogStyle?.getPropertyValue("--ts6-settings-header-bg").trim(),
          text: dialogStyle?.getPropertyValue("--ts6-settings-text").trim(),
          title: dialogStyle?.getPropertyValue("--ts6-settings-title").trim(),
        },
      },
      overflow: {
        document: {
          clientWidth: documentElement.clientWidth,
          scrollWidth: documentElement.scrollWidth,
          horizontal: documentElement.scrollWidth > documentElement.clientWidth + 1,
        },
        dialog: dialog
          ? {
              clientWidth: dialog.clientWidth,
              scrollWidth: dialog.scrollWidth,
              horizontal: dialog.scrollWidth > dialog.clientWidth + 1,
            }
          : null,
        body: body
          ? {
              clientWidth: body.clientWidth,
              scrollWidth: body.scrollWidth,
              horizontal: body.scrollWidth > body.clientWidth + 1,
            }
          : null,
      },
      colors: {
        settings: styleSnapshot(dialog),
        shell: styleSnapshot(shell),
        headerContainer: styleSnapshot(sidebar),
        header: styleSnapshot(header),
        body: styleSnapshot(body),
        card: styleSnapshot(currentPage?.querySelector(".ts-card") || null),
      },
      components: Object.fromEntries(Object.entries(componentSelectors)
        .map(([name, selector]) => [name, samples(selector)])),
    };
  }, {
    expectedPageId: pageId,
    componentSelectors: {
      tsvButton: ".tsv-button",
      multiselect: ":is(.settings-multiselect, .settings-select-wrap.multiselect)",
      checkbox: ".ts-checkbox",
      slider: ".ts-slider",
      tsCard: ".ts-card",
    },
  });

  await page.screenshot({ path: screenshotPath });
  return snapshot;
}

function pageIssues(theme, pageReport) {
  const issues = [];
  if (pageReport.snapshot.theme !== theme) {
    issues.push(
      `${theme}/${pageReport.id}: document theme is ${pageReport.snapshot.theme}`,
    );
  }
  if (
    pageReport.snapshot.visiblePageIds.length !== 1 ||
    pageReport.snapshot.visiblePageIds[0] !== pageReport.id
  ) {
    issues.push(
      `${theme}/${pageReport.id}: visible pages are ${JSON.stringify(
        pageReport.snapshot.visiblePageIds,
      )}`,
    );
  }
  if (
    pageReport.snapshot.selectedTabIds.length !== 1 ||
    pageReport.snapshot.selectedTabIds[0] !== pageReport.id
  ) {
    issues.push(
      `${theme}/${pageReport.id}: selected tabs are ${JSON.stringify(
        pageReport.snapshot.selectedTabIds,
      )}`,
    );
  }
  if (pageReport.snapshot.selectedTabTabIndex.some(tabIndex => tabIndex !== 0)) {
    issues.push(`${theme}/${pageReport.id}: selected tab is not keyboard-current`);
  }
  if (!pageReport.snapshot.settingsRoot.viewSizeClass) {
    issues.push(`${theme}/${pageReport.id}: settings root has no view-size class`);
  }
  if (
    Object.values(pageReport.snapshot.overflow).some(
      entry => entry?.horizontal === true,
    )
  ) {
    issues.push(
      `${theme}/${pageReport.id}: horizontal overflow ${JSON.stringify(
        pageReport.snapshot.overflow,
      )}`,
    );
  }
  return issues;
}

async function inspectTheme(browser, theme) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const frames = [];

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("websocket", socket => {
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload !== "string") return;
        try {
          frames.push(JSON.parse(payload));
        } catch {
          // Non-JSON websocket frames are outside the TeamSpeak event protocol.
        }
      });
    });
    await page.addInitScript(({ selectedTheme }) => {
      localStorage.setItem("tsweb_language", "en");
      localStorage.setItem(
        "tsweb_workspace_preferences",
        JSON.stringify({ current_theme: selectedTheme }),
      );
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Settings matrix QA", "NotAllowedError");
      };
    }, { selectedTheme: theme });

    await enterConnectedClient(page, frames);
    const activity = await openConnectedSettings(page);
    const tabs = await visibleSettingTabs(activity);

    const pages = [];
    const issues = [];
    if (tabs.length !== expectedPageCount) {
      issues.push(
        `${theme}: expected ${expectedPageCount} visible settings pages, found ${tabs.length}`,
      );
    }

    for (const tab of tabs) {
      await activity.locator(
        `[data-setting-tab="${tab.id}"]`,
      ).click();
      const screenshotPath = join(
        dirname(resultPath),
        `ts6-settings-matrix-${safeFilePart(theme)}-${safeFilePart(tab.id)}-` +
          `${viewport.width}x${viewport.height}-${safeFilePart(portLabel)}.png`,
      );
      const snapshot = await inspectCurrentPage(page, tab.id, screenshotPath);
      const pageReport = {
        id: tab.id,
        label: tab.label,
        screenshotPath,
        snapshot,
      };
      pages.push(pageReport);
      issues.push(...pageIssues(theme, pageReport));
    }

    const rootSnapshot = pages[0]?.snapshot.settingsRoot || null;
    for (const pageReport of pages) {
      if (
        JSON.stringify(pageReport.snapshot.settingsRoot) !==
        JSON.stringify(rootSnapshot)
      ) {
        issues.push(`${theme}/${pageReport.id}: settings root snapshot changed`);
      }
    }

    if (pageErrors.length) issues.push(`${theme}: page errors`);
    if (consoleErrors.length) issues.push(`${theme}: console errors`);

    return {
      theme,
      tabs,
      expectedPageCount,
      actualPageCount: tabs.length,
      pages,
      pageErrors,
      consoleErrors,
      issues,
    };
  } finally {
    await context.close();
  }
}

async function main() {
  await mkdir(dirname(resultPath), { recursive: true });

  const files = {
    index: join(repoRoot, "public/index.html"),
    main: join(repoRoot, "public/js/main.js"),
    settings: join(repoRoot, "public/js/settings.js"),
    styles: join(repoRoot, "public/css/settings.css"),
  };
  const [diskIndex, diskMain, diskSettings, diskStyles] = await Promise.all([
    readFile(files.index, "utf8"),
    readFile(files.main, "utf8"),
    readFile(files.settings, "utf8"),
    readFile(files.styles, "utf8"),
  ]);
  const [servedIndex, servedMain, servedSettings, servedStyles] =
    await Promise.all([
      fetch(baseUrl).then(response => response.text()),
      fetch(new URL("js/main.js", baseUrl)).then(response => response.text()),
      fetch(new URL("js/settings.js", baseUrl)).then(response => response.text()),
      fetch(new URL("css/settings.css", baseUrl)).then(response => response.text()),
    ]);
  assert.equal(sha256(servedIndex), sha256(diskIndex));
  assert.equal(sha256(servedMain), sha256(diskMain));
  assert.equal(sha256(servedSettings), sha256(diskSettings));
  assert.equal(sha256(servedStyles), sha256(diskStyles));

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
  });

  try {
    const contextReports = {};
    for (const theme of themes) {
      contextReports[theme] = await inspectTheme(browser, theme);
    }

    const issues = Object.values(contextReports).flatMap(report => report.issues);
    const report = {
      generatedAt: new Date().toISOString(),
      baseUrl,
      viewport,
      deviceScaleFactor,
      realTS3: true,
      themes,
      sourceHashes: {
        index: sha256(diskIndex),
        main: sha256(diskMain),
        settings: sha256(diskSettings),
        styles: sha256(diskStyles),
      },
      contexts: contextReports,
      issues,
      passed: issues.length === 0,
    };

    const temporaryResultPath = `${resultPath}.tmp`;
    await writeFile(temporaryResultPath, `${JSON.stringify(report, null, 2)}\n`);
    await rename(temporaryResultPath, resultPath);
    console.log(JSON.stringify({
      passed: report.passed,
      resultPath,
      themes: Object.fromEntries(themes.map(theme => {
        const contextReport = contextReports[theme];
        return [theme, {
          pages: contextReport.pages.map(pageReport => pageReport.id),
          screenshots: contextReport.pages.map(
            pageReport => pageReport.screenshotPath,
          ),
          pageErrors: contextReport.pageErrors,
          consoleErrors: contextReport.consoleErrors,
          issues: contextReport.issues,
        }];
      })),
    }, null, 2));

    assert.deepEqual(issues, []);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
