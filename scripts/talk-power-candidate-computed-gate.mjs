import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const artifactDirectory = join(repoRoot, "artifacts");
const runId = randomBytes(4).toString("hex");

function commandValue(name, fallback = null) {
  const prefix = `--${name}=`;
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
    ?? fallback;
}

const baseUrl = commandValue("base-url", "http://127.0.0.1:2044/");
const serverAddress = commandValue("server-address", "127.0.0.1:19985");
const theme = commandValue("theme", "light");
const nickname = commandValue("nickname", `Computed ${runId}`);
const requestedOutput = commandValue(
  "output",
  join(
    artifactDirectory,
    `ts6-talk-power-candidate-computed-${theme}-${runId}.json`,
  ),
);
const outputPath = requestedOutput.startsWith(".") ||
    requestedOutput.includes(":") ||
    requestedOutput.startsWith("\\") ||
    requestedOutput.startsWith("/")
  ? requestedOutput
  : join(repoRoot, requestedOutput);
const screenshotPath = join(
  dirname(outputPath),
  `${basename(outputPath, ".json")}.png`,
);
const tag = `computedTalkPower${runId}`;

await mkdir(dirname(outputPath), { recursive: true });

const evidence = {
  startedAt: new Date().toISOString(),
  kind: "talk-power-candidate-computed-gate",
  baseUrl,
  serverAddress,
  theme,
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
  tag,
  collapsed: null,
  expanded: null,
  pageErrors: [],
  consoleErrors: [],
  passed: false,
};

let browser;
let context;
let page;

try {
  browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  context = await browser.newContext({
    viewport: evidence.viewport,
    deviceScaleFactor: evidence.viewport.deviceScaleFactor,
    permissions: ["microphone"],
  });
  page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", error => evidence.pageErrors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") evidence.consoleErrors.push(message.text());
  });
  await page.addInitScript(selectedTheme => {
    localStorage.setItem("tsweb_language", "zh_Hans");
    localStorage.setItem("tsweb_theme", selectedTheme);
    localStorage.setItem("tsweb_first_launch_complete_v1", "1");
    localStorage.setItem("tsweb_terms_version", "8");
  }, theme);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  const nicknameInput = page.locator("#f-nickname");
  try {
    await nicknameInput.waitFor({ state: "visible", timeout: 10_000 });
    const addressInput = page.locator("#f-addr");
    if (await addressInput.isEditable()) {
      await addressInput.fill(serverAddress);
    }
    await nicknameInput.fill(nickname);
    await page.locator("#connect-btn").click();
    await page.locator("#channel-tree .channel-item.is-current").first()
      .waitFor({ state: "visible", timeout: 30_000 });
  } catch {
    // The gate can still render notifications when the candidate is already connected.
  }
  await page.waitForFunction(
    () => typeof globalThis.TeamSpeakNotifications?.show === "function",
  );

  await page.evaluate(requestTag => {
    globalThis.TeamSpeakNotifications.show({
      title: "发言权限不足",
      text: "你加入了一个需要发言权限的频道。",
      subtitle: "你加入了一个需要发言权限的频道。",
      image: "phonetic_available",
      tag: requestTag,
      groupKey: requestTag,
      type: "info",
      displayDuration: 0,
      preventGrouping: true,
      customWidget: "plain",
      showExpander: true,
      removeOnSelect: false,
      inputPlaceholder: "可选消息",
      maxInputLength: 50,
      expanderLabel: "详情",
      actions: [
        {
          title: "取消",
          destructive: true,
          onSelected() {},
        },
        {
          title: "申请",
          onSelected() {},
        },
      ],
      inputSubmitAction: {
        title: "申请",
        onSelected() {},
      },
    });
  }, tag);
  await page.waitForTimeout(360);

  const capture = async () => page.evaluate(requestedTag => {
    const root = document.querySelector(
      `.ts-notification[data-notification-tag="${CSS.escape(requestedTag)}"]`,
    );
    if (!root) throw new Error("Injected Talk Power notification was not found");
    const overlay = root.closest(".ts-notifications-overlay");
    const overlayHost = overlay?.parentElement;
    const widget = root.querySelector(".ts-notification-widget");
    const body = root.querySelector(".ts-notification-body");
    const title = root.querySelector(".ts-notification-title");
    const subtitle = root.querySelector(".ts-notification-subtitle");
    const input = root.querySelector(".ts-notification-input");
    const submit = root.querySelector(".ts-text-input-box-accept");
    const expander = root.querySelector(".ts-expander");
    const chevron = root.querySelector(".ts-expander-chevron");
    const actionsHost = root.querySelector(".ts-notification-actions-h");
    const actions = actionsHost
      ? [...actionsHost.querySelectorAll(".ts-notification-command")]
      : [];

    const rect = element => {
      if (!element) return null;
      const value = element.getBoundingClientRect();
      return {
        x: value.x,
        y: value.y,
        width: value.width,
        height: value.height,
        right: value.right,
        bottom: value.bottom,
      };
    };
    const style = element => {
      if (!element) return null;
      const computed = getComputedStyle(element);
      const properties = [
        "align-items",
        "background",
        "background-color",
        "border",
        "border-color",
        "border-radius",
        "border-style",
        "border-width",
        "box-shadow",
        "box-sizing",
        "color",
        "display",
        "flex",
        "flex-direction",
        "flex-grow",
        "flex-wrap",
        "font-size",
        "font-weight",
        "gap",
        "height",
        "justify-content",
        "line-height",
        "margin",
        "opacity",
        "outline",
        "overflow",
        "padding",
        "position",
        "transform",
        "transition-duration",
        "transition-property",
        "transition-timing-function",
        "width",
      ];
      return Object.fromEntries(properties.map(property => [
        property,
        computed.getPropertyValue(property),
      ]));
    };
    const pseudo = (element, name) => {
      if (!element) return null;
      const computed = getComputedStyle(element, name);
      return {
        background: computed.background,
        borderRadius: computed.borderRadius,
        boxShadow: computed.boxShadow,
        content: computed.content,
        display: computed.display,
        inset: computed.inset,
        opacity: computed.opacity,
        position: computed.position,
      };
    };
    const summary = element => ({
      present: Boolean(element),
      className: typeof element?.className === "string"
        ? element.className
        : "",
      text: element?.textContent?.replace(/\s+/g, " ").trim() ?? "",
      rect: rect(element),
      style: style(element),
    });
    const host = element => {
      if (!element) return null;
      return {
        tagName: element.tagName,
        id: element.id,
        className: typeof element.className === "string"
          ? element.className
          : "",
        hidden: element.hidden,
        display: getComputedStyle(element).display,
        rect: rect(element),
      };
    };

    return {
      expanded: widget.classList.contains("ts-notification-widget-expanded"),
      focusedElement: document.activeElement?.className ?? "",
      root: summary(root),
      rootBefore: pseudo(root, "::before"),
      rootAfter: pseudo(root, "::after"),
      overlay: summary(overlay),
      widget: summary(widget),
      body: summary(body),
      title: summary(title),
      icon: summary(root.querySelector(".ts-notification-icon")),
      subtitle: summary(subtitle),
      input: summary(input),
      submit: summary(submit),
      expander: summary(expander),
      chevron: summary(chevron),
      actionsHost: summary(actionsHost),
      actions: actions.map(summary),
      hostGeometry: {
        overlayParent: host(overlayHost),
        parent: host(overlayHost?.parentElement),
        detailsPanel: host(document.querySelector("#channel-details")),
        chatPanel: host(document.querySelector("#channel-conversation")),
        layout: host(document.querySelector(".layout")),
        layoutChildren: [...(document.querySelector(".layout")?.children ?? [])].map(host),
        serverRail: host(document.querySelector(".server-rail")),
        settings: host(document.querySelector("#settings-dialog")),
        openDialogs: [...document.querySelectorAll("dialog[open]")].map(host),
      },
      viewport: {
        innerWidth,
        innerHeight,
        devicePixelRatio,
      },
      theme: document.documentElement.dataset.themeMode,
      language: document.documentElement.lang,
    };
  }, tag);

  evidence.collapsed = await capture();
  await page.screenshot({
    path: screenshotPath,
    fullPage: false,
    animations: "disabled",
  });

  await page.locator(
    `.ts-notification[data-notification-tag="${tag}"] .ts-expander`,
  ).click();
  await page.waitForTimeout(260);
  evidence.expanded = await capture();
  await page.screenshot({
    path: screenshotPath.replace(/\.png$/, "-expanded.png"),
    fullPage: false,
    animations: "disabled",
  });
  evidence.passed = true;
} catch (error) {
  evidence.failureReason = error.stack || error.message;
  throw error;
} finally {
  evidence.finishedAt = new Date().toISOString();
  await writeFile(outputPath, `${JSON.stringify(evidence, null, 2)}\n`);
  await context?.close();
  await browser?.close();
}

console.log(outputPath);
