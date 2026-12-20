import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  mkdir,
  readFile,
  rename,
  writeFile,
} from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const artifactDirectory = join(repoRoot, "artifacts");
const defaultBaseUrl = "http://127.0.0.1:2027/";
const defaultAgentBrowser =
  "C:/Users/Administrator/AppData/Roaming/npm/node_modules/agent-browser/bin/agent-browser-win32-x64.exe";
const viewport = Object.freeze({ width: 1280, height: 800 });
const themes = ["dark", "light"];
const pages = ["appearance", "audio", "notifications"];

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
    "This live contract only accepts a loopback TeamSpeak bridge",
  );
  if (!parsed.pathname.endsWith("/")) parsed.pathname += "/";
  parsed.search = "";
  parsed.hash = "";
  return parsed.href;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function withoutUtf8Bom(value) {
  return value.replace(/^\uFEFF/, "");
}

function safeFilePart(value) {
  return String(value)
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "");
}

function sleep(milliseconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

const baseUrl = normalizedBaseUrl(
  argumentValue("url") || positionalUrl() || process.env.TSWEB_BASE_URL,
);
const portLabel = new URL(baseUrl).port || "default";
const resultPath = argumentValue("result") ||
  process.env.TSWEB_RESULT_FILE ||
  join(
    artifactDirectory,
    `ts6-settings-component-runtime-${portLabel}.json`,
  );
const agentBrowser = process.env.AGENT_BROWSER_BIN ||
  (existsSync(defaultAgentBrowser)
    ? defaultAgentBrowser
    : "C:/Users/Administrator/AppData/Roaming/npm/agent-browser.cmd");
const sessionName =
  process.env.AGENT_BROWSER_SESSION ||
  `settings-component-contract-${portLabel}`;

function runAgentBrowser(args, {
  allowFailure = false,
  input = null,
} = {}) {
  const result = spawnSync(
    agentBrowser,
    ["--session", sessionName, "--json", ...args],
    {
      cwd: repoRoot,
      encoding: "utf8",
      input,
      maxBuffer: 16 * 1024 * 1024,
      timeout: 60_000,
      windowsHide: true,
    },
  );
  if (result.error) throw result.error;
  const output = `${result.stdout || ""}${result.stderr || ""}`.trim();
  let payload;
  try {
    payload = JSON.parse(output);
  } catch {
    if (allowFailure) return { success: false, error: output };
    throw new Error(
      `agent-browser returned non-JSON output (exit ${result.status}): ${output}`,
    );
  }
  if (!payload.success) {
    if (allowFailure) return payload;
    throw new Error(payload.error || `agent-browser ${args[0]} failed`);
  }
  return payload.data;
}

function cli(...args) {
  return runAgentBrowser(args);
}

function evaluateFunction(fn, argument = null) {
  const source = `(${fn.toString()})(${JSON.stringify(argument)})`;
  return cli("eval", "-b", Buffer.from(source, "utf8").toString("base64")).result;
}

function waitFunction(expression) {
  cli("wait", "--fn", expression);
}

async function waitForBoolean(fn, argument = null, timeoutMilliseconds = 10_000) {
  const deadline = Date.now() + timeoutMilliseconds;
  while (Date.now() < deadline) {
    if (await evaluateFunction(fn, argument)) return true;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return false;
}

async function waitForFrames() {
  await evaluateFunction(async () => {
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return true;
  });
}

async function hasVisible(selector) {
  return evaluateFunction(selectorValue => {
    const node = document.querySelector(selectorValue);
    if (!node) return false;
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    return style.display !== "none" &&
      style.visibility !== "hidden" &&
      rect.width > 0 &&
      rect.height > 0;
  }, selector);
}

async function clickWhenVisible(selector) {
  const deadline = Date.now() + 10_000;
  let visible = false;
  while (Date.now() < deadline) {
    visible = await hasVisible(selector);
    if (visible) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert(
    visible,
    `Expected visible element ${selector}`,
  );
  cli("click", selector);
}

async function openSettings() {
  const clicked = await evaluateFunction(() => {
    const triggers = [...document.querySelectorAll("[data-open-settings]")];
    const trigger = triggers.find(node => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return style.display !== "none" &&
        style.visibility !== "hidden" &&
        rect.width > 0 &&
        rect.height > 0;
    });
    trigger?.click();
    return Boolean(trigger);
  });
  assert(clicked, "No visible Settings trigger was found");
  cli("wait", "#settings-dialog");
  assert.equal(
    await evaluateFunction(() =>
      document.querySelector("#app")?.dataset.settingsSurface),
    "connected",
  );
}

async function enterConnectedClient() {
  cli("open", baseUrl);
  cli("wait", "--load", "domcontentloaded");

  if (await hasVisible("#entry-get-started")) {
    cli("click", "#entry-get-started");
    cli("wait", "#entry-terms-actions:not([hidden])");
    evaluateFunction(() => {
      const scroller = document.querySelector("#entry-terms-scroll");
      scroller.scrollTop = scroller.scrollHeight;
      scroller.dispatchEvent(new Event("scroll"));
      return true;
    });
    cli("click", "#entry-terms-accept");
    cli("wait", "#entry-stage-account");
  }

  if (await hasVisible("#entry-create-account")) {
    cli("click", "#entry-create-account");
    cli("wait", "#entry-continue-guest");
  }

  if (await hasVisible("#entry-continue-guest")) {
    cli("click", "#entry-continue-guest");
    cli("wait", "#entry-stage-theme");
    cli("click", "#entry-theme-continue");
    cli("wait", "#entry-stage-finish");
    await clickWhenVisible("#entry-finish-setup");
    cli("wait", "#f-nickname");
    cli("fill", "#f-nickname", "Settings Component Contract QA");
    cli("click", "#connect-btn");
  }

  cli("wait", "#channel-tree .channel-item.is-current");
  await openSettings();
}

async function activatePage(pageId) {
  await evaluateFunction(id => {
    document.querySelector(`[data-setting-tab="${id}"]`)?.click();
    return true;
  }, pageId);
  await waitForFrames();
  await waitForBoolean(id => {
    const page = [...document.querySelectorAll("[data-setting-page]")]
      .find(node => node.dataset.settingPage === id);
    if (!page) return false;
    const style = getComputedStyle(page);
    return !page.hidden && style.display !== "none";
  }, pageId);
}

async function activateTheme(theme) {
  await activatePage("appearance");
  cli("click", `[data-theme-choice="${theme}"]`);
  waitFunction(`document.documentElement.dataset.theme === "${theme}"`);
  await waitForFrames();
}

function takeScreenshot(path) {
  cli("screenshot", path);
  return path;
}

function takeElementScreenshot(selector, path) {
  cli("screenshot", selector, path);
  return path;
}

function screenshotPath(theme, name) {
  return join(
    artifactDirectory,
    `ts6-settings-components-${safeFilePart(theme)}-${safeFilePart(name)}-` +
      `${viewport.width}x${viewport.height}-${safeFilePart(portLabel)}.png`,
  );
}

function inspectPage(theme, pageId) {
  return evaluateFunction(({ selectedTheme, selectedPage }) => {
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
    const rect = node => {
      const box = node.getBoundingClientRect();
      return {
        x: Number(box.x.toFixed(3)),
        y: Number(box.y.toFixed(3)),
        width: Number(box.width.toFixed(3)),
        height: Number(box.height.toFixed(3)),
      };
    };
    const style = node => {
      const computed = getComputedStyle(node);
      return {
        rect: rect(node),
        display: computed.display,
        position: computed.position,
        backgroundColor: computed.backgroundColor,
        color: computed.color,
        borderColor: computed.borderColor,
        borderRadius: computed.borderRadius,
        borderStyle: computed.borderStyle,
        borderWidth: computed.borderWidth,
        boxShadow: computed.boxShadow,
        margin: computed.margin,
        minHeight: computed.minHeight,
        opacity: computed.opacity,
        overflow: computed.overflow,
        padding: computed.padding,
        transition: computed.transition,
      };
    };
    const page = [...document.querySelectorAll("[data-setting-page]")]
      .find(node => node.dataset.settingPage === selectedPage);
    const dialog = document.querySelector("#settings-dialog");
    const dialogStyle = getComputedStyle(dialog);
    const variables = {};
    for (const name of [
      "--ts6-settings-bg",
      "--ts6-settings-card-bg",
      "--ts6-settings-control-bg",
      "--ts6-settings-header-bg",
      "--ts6-settings-text",
      "--tsv-padding-v",
      "--tsv-padding-h",
      "--tsv-border-radius",
    ]) {
      variables[name] = dialogStyle.getPropertyValue(name).trim();
    }
    const cards = [...page.querySelectorAll(".ts-card")]
      .filter(visible)
      .slice(0, 4)
      .map(style);
    const widgets = [...page.querySelectorAll(".ts-widget-wrapper")]
      .filter(visible)
      .slice(0, 4)
      .map(style);
    const multiselects = [...page.querySelectorAll(".settings-multiselect")]
      .filter(visible)
      .map(node => ({
        ...style(node),
        role: node.getAttribute("role"),
        expanded: node.getAttribute("aria-expanded"),
        text: node.textContent.replace(/\s+/g, " ").trim().slice(0, 180),
      }));
    const sliders = [...page.querySelectorAll(".settings-range")]
      .filter(visible)
      .map(node => {
        const input = node.querySelector('input[type="range"]');
        return {
          ...style(node),
          disabled: input?.disabled ?? null,
          inputName: input?.name || "",
          values: {
            min: input?.min || "",
            max: input?.max || "",
            step: input?.step || "",
            value: input?.value || "",
          },
          knobCount: node.querySelectorAll(".ts-slider-track-knob").length,
        };
      });
    return {
      theme: document.documentElement.dataset.theme,
      requestedTheme: selectedTheme,
      requestedPage: selectedPage,
      visiblePages: [...document.querySelectorAll("[data-setting-page]")]
        .filter(visible)
        .map(node => node.dataset.settingPage),
      pageFound: Boolean(page),
      overflow: {
        documentClientWidth: document.documentElement.clientWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        dialogClientWidth: dialog.clientWidth,
        dialogScrollWidth: dialog.scrollWidth,
      },
      variables,
      cards,
      widgets,
      widgetGap: widgets.length > 1
        ? Number((widgets[1].rect.y - widgets[0].rect.y).toFixed(3))
        : null,
      multiselects,
      sliders,
    };
  }, { selectedTheme: theme, selectedPage: pageId });
}

function addStyleIssues(theme, pageId, snapshot, issues) {
  if (snapshot.theme !== theme) {
    issues.push(`${theme}/${pageId}: document theme is ${snapshot.theme}`);
  }
  if (!snapshot.pageFound ||
      snapshot.visiblePages.length !== 1 ||
      snapshot.visiblePages[0] !== pageId) {
    issues.push(
      `${theme}/${pageId}: visible pages are ${JSON.stringify(snapshot.visiblePages)}`,
    );
  }
  if (snapshot.overflow.documentScrollWidth >
      snapshot.overflow.documentClientWidth + 1 ||
      snapshot.overflow.dialogScrollWidth >
      snapshot.overflow.dialogClientWidth + 1) {
    issues.push(
      `${theme}/${pageId}: horizontal overflow ${JSON.stringify(snapshot.overflow)}`,
    );
  }
  if (snapshot.cards.length === 0) {
    issues.push(`${theme}/${pageId}: no visible card`);
  }
  for (const [index, card] of snapshot.cards.entries()) {
    if (card.rect.width <= 0 || card.rect.height <= 0) {
      issues.push(`${theme}/${pageId}: card ${index} has an empty rect`);
    }
  }
  if (snapshot.widgets.length === 0) {
    issues.push(`${theme}/${pageId}: no visible widget wrapper`);
  }
  for (const [index, widget] of snapshot.widgets.entries()) {
    if (widget.rect.width <= 0 || widget.rect.height <= 0) {
      issues.push(`${theme}/${pageId}: widget ${index} has an empty rect`);
    }
  }
}

function captureMenuState(optionSelector, selectedClassName) {
  return evaluateFunction(({
    optionSelector: selector,
    selectedClassName: selectedClass,
  }) => {
    const menu = document.querySelector(selector)?.closest(
      ".settings-multiselect-menu",
    );
    const dialog = document.querySelector("#settings-dialog");
    const dialogStyle = getComputedStyle(dialog);
    const visible = node => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return style.display !== "none" &&
        style.visibility !== "hidden" &&
        rect.width > 0 &&
        rect.height > 0;
    };
    const colorValue = (node, property) => {
      const value = getComputedStyle(node).getPropertyValue(property).trim();
      const probe = document.createElement("i");
      probe.style.color = value;
      dialog.appendChild(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    };
    const optionStyle = node => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return {
        text: node.textContent.replace(/\s+/g, " ").trim().slice(0, 160),
        className: node.className,
        selected: node.getAttribute("aria-selected") === "true" ||
          node.classList.contains(selectedClass),
        hovered: node.matches(":hover"),
        highlighted: node.classList.contains("multiselect__option--highlight"),
        rect: {
          x: Number(rect.x.toFixed(3)),
          y: Number(rect.y.toFixed(3)),
          width: Number(rect.width.toFixed(3)),
          height: Number(rect.height.toFixed(3)),
        },
        backgroundColor: style.backgroundColor,
        color: style.color,
        fontWeight: style.fontWeight,
        minHeight: style.minHeight,
      };
    };
    return {
      menu: menu
        ? {
            hidden: menu.hidden,
            visible: visible(menu),
            backgroundColor: getComputedStyle(menu).backgroundColor,
            borderRadius: getComputedStyle(menu).borderRadius,
            rect: (() => {
              const rect = menu.getBoundingClientRect();
              return {
                x: Number(rect.x.toFixed(3)),
                y: Number(rect.y.toFixed(3)),
                width: Number(rect.width.toFixed(3)),
                height: Number(rect.height.toFixed(3)),
              };
            })(),
          }
        : null,
      selected: [...menu.querySelectorAll(selector)]
        .filter(node => node.getAttribute("aria-selected") === "true" ||
          node.classList.contains(selectedClass))
        .map(optionStyle),
      selectedVisible: [...menu.querySelectorAll(selector)]
        .filter(node => node.getAttribute("aria-selected") === "true" ||
          node.classList.contains(selectedClass))
        .filter(visible)
        .map(optionStyle),
      options: [...menu.querySelectorAll(selector)]
        .slice(0, 12)
        .map(optionStyle),
      variables: {
        highlightBackground: colorValue(
          dialog,
          "--ts-select-option-highlight-bg",
        ),
        highlightColor: colorValue(
          dialog,
          "--ts-select-option-highlight-color",
        ),
        selectedBackground: colorValue(
          dialog,
          "--ts-select-option-selected-bg",
        ),
        selectedColor: colorValue(
          dialog,
          "--ts-select-option-selected-color",
        ),
      },
    };
  }, { optionSelector, selectedClassName });
}

async function exerciseMultiselect({
  theme,
  pageId,
  triggerSelector,
  menuSelector,
  optionSelector,
  selectedClassName = "multiselect__option--selected",
  fullStateMatrix = true,
  screenshot,
  issues,
}) {
  await activatePage(pageId);
  evaluateFunction(selector => {
    document.querySelector(selector)?.click();
    return true;
  }, triggerSelector);
  waitFunction(`!document.querySelector(${JSON.stringify(menuSelector)}).hidden`);
  await waitForFrames();
  cli("mouse", "move", "1", "1");
  sleep(80);

  const initial = captureMenuState(optionSelector, selectedClassName);
  const visibleOptions = initial.options.filter(option =>
    option.rect.width > 0 && option.rect.height > 0);
  const unselected = visibleOptions.find(option => !option.selected);
  let hovered = null;
  if (fullStateMatrix && unselected) {
    const box = cli("get", "box", unselectedSelector(
      optionSelector,
      selectedClassName,
    ));
    cli(
      "mouse",
      "move",
      String(box.x + box.width / 2),
      String(box.y + box.height / 2),
    );
    sleep(80);
    hovered = captureMenuState(optionSelector, selectedClassName);
  }
  cli("mouse", "move", "1", "1");
  sleep(80);

  const stateProbe = evaluateFunction(({ selector, selectedClass }) => {
    const menu = document.querySelector(selector)?.closest(
      ".settings-multiselect-menu",
    );
    const options = [...menu.querySelectorAll(selector)];
    const visible = node => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return style.display !== "none" &&
        style.visibility !== "hidden" &&
        rect.width > 0 &&
        rect.height > 0;
    };
    const target = options.find(node =>
      visible(node) &&
      !node.classList.contains(selectedClass) &&
      !node.classList.contains("multiselect__option--selected"));
    if (!target) return { selected: null, highlighted: null };
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const capture = () => {
      const style = getComputedStyle(target);
      return {
        text: target.textContent.replace(/\s+/g, " ").trim().slice(0, 160),
        backgroundColor: style.backgroundColor,
        color: style.color,
        fontWeight: style.fontWeight,
        outline: style.outline,
      };
    };
    const baseline = capture();
    target.classList.add("multiselect__option--selected");
    const selected = capture();
    target.classList.remove("multiselect__option--selected");
    target.classList.add("multiselect__option--highlight");
    const highlighted = capture();
    target.classList.remove("multiselect__option--highlight");
    return { baseline, selected, highlighted };
  }, { selector: optionSelector, selectedClass: selectedClassName });

  const path = takeScreenshot(screenshot);
  if (initial.menu?.visible !== true) {
    issues.push(`${theme}/${pageId}: multiselect menu is not visible`);
  }
  if (initial.selected.length === 0) {
    issues.push(`${theme}/${pageId}: multiselect has no selected state`);
  }
  if (fullStateMatrix && !stateProbe.selected) {
    issues.push(`${theme}/${pageId}: no visible option for selected state probe`);
  } else if (fullStateMatrix &&
      stateProbe.selected.backgroundColor ===
        stateProbe.baseline.backgroundColor &&
      stateProbe.selected.color === stateProbe.baseline.color &&
      stateProbe.selected.fontWeight === stateProbe.baseline.fontWeight) {
    issues.push(`${theme}/${pageId}: selected state has no computed effect`);
  }
  const hoveredOption = hovered?.options.find(option => option.hovered);
  if (fullStateMatrix && !hoveredOption) {
    issues.push(`${theme}/${pageId}: multiselect hover state was not observed`);
  } else if (fullStateMatrix &&
      hoveredOption.backgroundColor ===
        stateProbe.baseline.backgroundColor &&
      hoveredOption.color === stateProbe.baseline.color) {
    issues.push(`${theme}/${pageId}: multiselect hover has no computed effect`);
  }
  if (fullStateMatrix && !stateProbe.highlighted) {
    issues.push(`${theme}/${pageId}: no unselected option for highlight state`);
  } else if (fullStateMatrix &&
      stateProbe.highlighted.backgroundColor ===
        stateProbe.baseline.backgroundColor &&
      stateProbe.highlighted.color === stateProbe.baseline.color) {
    issues.push(`${theme}/${pageId}: highlight state has no computed effect`);
  }

  evaluateFunction(selector => {
    document.querySelector(selector)?.click();
    return true;
  }, triggerSelector);
  await waitForFrames();
  return {
    initial,
    hovered,
    stateProbe,
    screenshot: path,
  };
}

function unselectedSelector(optionSelector, selectedClassName) {
  return `${optionSelector}:not(.${selectedClassName}):not(.multiselect__option--selected)`;
}

async function exerciseButtonAndCheckboxFixtures(theme, issues) {
  await activatePage("appearance");
  const fixture = evaluateFunction(({ selectedTheme }) => {
    document.querySelector("[data-ts6-runtime-component-fixture]")?.remove();
    const dialog = document.querySelector("#settings-dialog");
    const host = document.createElement("section");
    host.dataset.ts6RuntimeComponentFixture = "";
    host.dataset.theme = selectedTheme;
    host.style.cssText = [
      "position:fixed",
      "right:24px",
      "bottom:24px",
      "z-index:20",
      "display:block",
      "padding:14px",
      "background:var(--ts6-settings-card-bg)",
      "border:1px solid var(--ts6-settings-line)",
      "border-radius:8px",
      "box-shadow:0 8px 28px rgb(0 0 0 / 32%)",
    ].join(";");
    host.innerHTML = `
      <button type="button" class="tsv-button" data-fixture-focus-start>Start</button>
      <button type="button" class="tsv-button tsv-button-filled" data-fixture-filled>
        <span class="tsv-button-content">Filled</span>
      </button>
      <button type="button" class="tsv-button tsv-button-outlined" data-fixture-outlined>Outlined</button>
      <button type="button" class="tsv-button tsv-button-gray" data-fixture-gray>Gray</button>
      <button type="button" class="tsv-button tsv-button-filled disabled" data-fixture-disabled disabled>Disabled</button>
      <div class="ts-checkbox" data-fixture-checkbox>
        <label for="runtime-checkbox">Checkbox</label>
        <div class="ts-checkbox-inner">
          <input id="runtime-checkbox" class="ts-checkbox-native-control" type="checkbox">
          <div class="ts-checkbox-background">
            <svg class="ts-checkbox-checkmark" viewBox="0 0 16 16" aria-hidden="true">
              <path class="ts-checkbox-checkmark-path" d="M4.989,6.839L8.075,10.182L13.193,3.376" fill="none"></path>
            </svg>
          </div>
        </div>
      </div>
    `;
    dialog.appendChild(host);
    return true;
  }, { selectedTheme: theme });
  assert(fixture, "Unable to add runtime component fixture");
  await waitForFrames();
  const uncheckedScreenshot = takeScreenshot(
    screenshotPath(theme, "fixtures-unchecked"),
  );

  const unchecked = evaluateFunction(() => {
    const style = selector => {
      const node = document.querySelector(selector);
      const computed = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return {
        rect: {
          x: Number(rect.x.toFixed(3)),
          y: Number(rect.y.toFixed(3)),
          width: Number(rect.width.toFixed(3)),
          height: Number(rect.height.toFixed(3)),
        },
        backgroundColor: computed.backgroundColor,
        backgroundImage: computed.backgroundImage,
        borderColor: computed.borderColor,
        borderRadius: computed.borderRadius,
        borderStyle: computed.borderStyle,
        borderWidth: computed.borderWidth,
        cursor: computed.cursor,
        display: computed.display,
        minHeight: computed.minHeight,
        opacity: computed.opacity,
        outlineColor: computed.outlineColor,
        outlineOffset: computed.outlineOffset,
        outlineStyle: computed.outlineStyle,
        outlineWidth: computed.outlineWidth,
        padding: computed.padding,
        transition: computed.transition,
      };
    };
    const path = document.querySelector(
      "[data-fixture-checkbox] .ts-checkbox-checkmark-path",
    );
    return {
      base: style("[data-fixture-filled]"),
      filled: style("[data-fixture-filled]"),
      outlined: style("[data-fixture-outlined]"),
      gray: style("[data-fixture-gray]"),
      disabled: style("[data-fixture-disabled]"),
      checkbox: style("[data-fixture-checkbox] .ts-checkbox-inner"),
      checkboxBackground: style(
        "[data-fixture-checkbox] .ts-checkbox-background",
      ),
      checked: document.querySelector("#runtime-checkbox").checked,
      strokeDashoffset: getComputedStyle(path).strokeDashoffset,
    };
  });

  cli("check", "#runtime-checkbox");
  sleep(220);
  const checked = evaluateFunction(() => {
    const path = document.querySelector(
      "[data-fixture-checkbox] .ts-checkbox-checkmark-path",
    );
    return {
      checked: document.querySelector("#runtime-checkbox").checked,
      strokeDashoffset: getComputedStyle(path).strokeDashoffset,
    };
  });

  cli("focus", "[data-fixture-focus-start]");
  cli("press", "Tab");
  await waitForFrames();
  const focus = evaluateFunction(() => {
    const button = document.querySelector("[data-fixture-filled]");
    const style = getComputedStyle(button);
    return {
      active: document.activeElement === button,
      focusVisible: button.matches(":focus-visible"),
      outlineColor: style.outlineColor,
      outlineOffset: style.outlineOffset,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    };
  });

  const checkedScreenshot = takeScreenshot(screenshotPath(theme, "fixtures"));
  if (unchecked.base.display !== "inline-flex") {
    issues.push(`${theme}/fixtures: button display is ${unchecked.base.display}`);
  }
  if (unchecked.base.minHeight !== "22px") {
    issues.push(`${theme}/fixtures: button min-height is ${unchecked.base.minHeight}`);
  }
  if (unchecked.filled.backgroundColor === "rgba(0, 0, 0, 0)" &&
      unchecked.filled.backgroundImage === "none") {
    issues.push(`${theme}/fixtures: filled button background is empty`);
  }
  if (unchecked.outlined.borderStyle !== "solid" ||
      unchecked.outlined.borderWidth !== "1px") {
    issues.push(`${theme}/fixtures: outlined button border mismatch`);
  }
  if (unchecked.gray.borderRadius !== "20px") {
    issues.push(`${theme}/fixtures: gray button radius is ${unchecked.gray.borderRadius}`);
  }
  if (unchecked.disabled.opacity !== "0.4") {
    issues.push(`${theme}/fixtures: disabled button opacity is ${unchecked.disabled.opacity}`);
  }
  if (unchecked.checkbox.rect.width !== 22 ||
      unchecked.checkbox.rect.height !== 22) {
    issues.push(`${theme}/fixtures: checkbox geometry is not 22x22`);
  }
  if (unchecked.checked !== false || checked.checked !== true) {
    issues.push(`${theme}/fixtures: checkbox checked state did not toggle`);
  }
  if (Number.parseFloat(unchecked.strokeDashoffset) <= 0 ||
      Number.parseFloat(checked.strokeDashoffset) !== 0) {
    issues.push(
      `${theme}/fixtures: checkmark transition ${unchecked.strokeDashoffset} -> ${checked.strokeDashoffset}`,
    );
  }
  if (!focus.active || !focus.focusVisible || focus.outlineWidth !== "1px") {
    issues.push(`${theme}/fixtures: button focus-visible contract failed`);
  }

  return {
    unchecked,
    checked,
    focus,
    screenshots: {
      checked: checkedScreenshot,
      unchecked: uncheckedScreenshot,
    },
  };
}

function inspectRange(selector) {
  return evaluateFunction(rangeSelector => {
    const input = document.querySelector(rangeSelector);
    const range = input.closest(".settings-range");
    const bubble = range.querySelector(".ts-slider-knob-bubble");
    const computed = bubble ? getComputedStyle(bubble) : null;
    const rect = bubble?.getBoundingClientRect();
    return {
      value: input.value,
      disabled: input.disabled,
      rangeClassName: range.className,
      dragging: range.classList.contains("is-dragging"),
      knobCount: range.querySelectorAll(".ts-slider-track-knob").length,
      rangeRect: (() => {
        const box = range.getBoundingClientRect();
        return {
          x: Number(box.x.toFixed(3)),
          y: Number(box.y.toFixed(3)),
          width: Number(box.width.toFixed(3)),
          height: Number(box.height.toFixed(3)),
        };
      })(),
      bubble: bubble && rect
        ? {
            rect: {
              x: Number(rect.x.toFixed(3)),
              y: Number(rect.y.toFixed(3)),
              width: Number(rect.width.toFixed(3)),
              height: Number(rect.height.toFixed(3)),
            },
            backgroundColor: computed.backgroundColor,
            clip: computed.clip,
            height: computed.height,
            margin: computed.margin,
            minWidth: computed.minWidth,
            opacity: computed.opacity,
            overflow: computed.overflow,
            padding: computed.padding,
            transform: computed.transform,
            transformOrigin: computed.transformOrigin,
            visibility: computed.visibility,
            width: computed.width,
          }
        : null,
    };
  }, selector);
}

async function exerciseSlider(theme, issues) {
  await activatePage("audio");
  const selector = 'input[name="outputVolume"]';
  const bubbleSelector =
    '[data-setting-page="audio"] .settings-audio-volume-row ' +
    ".ts-slider-knob-bubble";
  const before = inspectRange(selector);
  const box = cli("get", "box", selector);
  const y = box.y + box.height / 2;
  cli("mouse", "move", String(box.x + 6), String(y));
  cli("mouse", "down", "left");
  cli(
    "mouse",
    "move",
    String(box.x + box.width * 0.68),
    String(y),
    "--duration",
    "180",
    "--steps",
    "12",
  );
  sleep(120);
  const held = inspectRange(selector);
  const fullScreenshot = takeScreenshot(screenshotPath(theme, "audio-slider-held"));
  const heldElementScreenshot = takeElementScreenshot(
    bubbleSelector,
    screenshotPath(theme, "slider-bubble-held"),
  );
  cli("mouse", "up", "left");
  sleep(180);
  const released = inspectRange(selector);
  const hiddenElementScreenshot = takeElementScreenshot(
    bubbleSelector,
    screenshotPath(theme, "slider-bubble-released"),
  );
  const heldBytes = await readFile(heldElementScreenshot);
  const hiddenBytes = await readFile(hiddenElementScreenshot);

  evaluateFunction(({ inputSelector, originalValue }) => {
    const input = document.querySelector(inputSelector);
    input.value = originalValue;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }, { inputSelector: selector, originalValue: before.value });

  const bubble = held.bubble;
  if (!held.dragging || !bubble) {
    issues.push(`${theme}/audio: real pointer drag did not expose the bubble`);
  } else {
    if (bubble.opacity !== "1" ||
        bubble.overflow !== "visible" ||
        bubble.clip !== "auto" ||
        bubble.visibility !== "visible") {
      issues.push(
        `${theme}/audio: bubble computed visibility is ${JSON.stringify(bubble)}`,
      );
    }
    if (bubble.rect.width < 50 || bubble.rect.height !== 22) {
      issues.push(`${theme}/audio: bubble rect is not at least 50x22`);
    }
    if (bubble.margin !== "0px") {
      issues.push(`${theme}/audio: bubble margin is ${bubble.margin}`);
    }
    const matrix = bubble.transform.match(
      /^matrix\(1, 0, 0, 1, (-?[\d.]+), (-?[\d.]+)\)$/,
    );
    if (!matrix ||
        Math.abs(Number(matrix[1]) + bubble.rect.width / 2) > 0.5 ||
        Math.abs(Number(matrix[2]) + 22) > 0.5) {
      issues.push(`${theme}/audio: bubble transform is ${bubble.transform}`);
    }
  }
  if (released.dragging || released.bubble?.opacity !== "0") {
    issues.push(`${theme}/audio: bubble did not fade out after pointer release`);
  }
  if (sha256(heldBytes) === sha256(hiddenBytes)) {
    issues.push(`${theme}/audio: held and released bubble pixels are identical`);
  }

  const disabledSelector =
    'input[name="settings.audio.processing.comfort_noise.level"]';
  const toggleSelector =
    'input[name="settings.audio.processing.comfort_noise"]';
  const disabled = inspectRange(disabledSelector);
  if (!disabled.disabled ||
      disabled.knobCount !== 0 ||
      !disabled.rangeClassName.includes("is-disabled")) {
    issues.push(`${theme}/audio: disabled slider contract failed`);
  }
  cli("check", toggleSelector);
  await waitForFrames();
  const enabled = inspectRange(disabledSelector);
  if (enabled.disabled ||
      enabled.knobCount !== 1 ||
      enabled.rangeClassName.includes("is-disabled")) {
    issues.push(`${theme}/audio: enabled slider contract failed`);
  }
  const enabledScreenshot = takeScreenshot(
    screenshotPath(theme, "audio-comfort-noise-enabled"),
  );
  cli("uncheck", toggleSelector);
  await waitForFrames();
  const restored = inspectRange(disabledSelector);
  if (!restored.disabled || restored.knobCount !== 0) {
    issues.push(`${theme}/audio: disabled slider did not restore`);
  }

  return {
    before,
    held,
    released,
    disabled,
    enabled,
    restored,
    screenshots: {
      full: fullScreenshot,
      heldBubble: heldElementScreenshot,
      releasedBubble: hiddenElementScreenshot,
      comfortNoiseEnabled: enabledScreenshot,
      heldHash: sha256(heldBytes),
      releasedHash: sha256(hiddenBytes),
    },
  };
}

async function exerciseNotificationFader(theme, issues) {
  await activatePage("notifications");
  const selector = 'input[name="settings.notifications.volume"]';
  cli("focus", selector);
  sleep(180);
  const state = evaluateFunction(inputSelector => {
    const input = document.querySelector(inputSelector);
    const range = input.closest(".settings-range");
    const output = range.querySelector(":scope > output");
    const style = getComputedStyle(output);
    const rect = output.getBoundingClientRect();
    return {
      focused: document.activeElement === input,
      focusWithin: range.matches(":focus-within"),
      output: {
        opacity: style.opacity,
        overflow: style.overflow,
        visibility: style.visibility,
        width: style.width,
        height: style.height,
        rect: {
          x: Number(rect.x.toFixed(3)),
          y: Number(rect.y.toFixed(3)),
          width: Number(rect.width.toFixed(3)),
          height: Number(rect.height.toFixed(3)),
        },
      },
    };
  }, selector);
  const screenshot = takeScreenshot(
    screenshotPath(theme, "notifications-fader-focus"),
  );
  if (!state.focused || !state.focusWithin) {
    issues.push(`${theme}/notifications: tapered fader did not receive focus`);
  }
  if (state.output.opacity !== "1" ||
      state.output.visibility !== "visible" ||
      state.output.rect.width <= 0 ||
      state.output.rect.height !== 22) {
    issues.push(
      `${theme}/notifications: focused fader output is not visible ${JSON.stringify(state.output)}`,
    );
  }
  return { state, screenshot };
}

async function inspectTheme(theme) {
  const issues = [];
  await activateTheme(theme);
  const pageReports = {};
  const screenshots = {};

  const appearanceSnapshot = inspectPage(theme, "appearance");
  screenshots.appearance = takeScreenshot(
    screenshotPath(theme, "appearance"),
  );
  addStyleIssues(theme, "appearance", appearanceSnapshot, issues);
  pageReports.appearance = appearanceSnapshot;

  await activatePage("audio");
  const audioSnapshot = inspectPage(theme, "audio");
  screenshots.audio = takeScreenshot(screenshotPath(theme, "audio"));
  addStyleIssues(theme, "audio", audioSnapshot, issues);
  pageReports.audio = audioSnapshot;

  await activatePage("notifications");
  const notificationsSnapshot = inspectPage(theme, "notifications");
  screenshots.notifications = takeScreenshot(
    screenshotPath(theme, "notifications"),
  );
  addStyleIssues(theme, "notifications", notificationsSnapshot, issues);
  pageReports.notifications = notificationsSnapshot;

  const multiselects = {};
  multiselects.appearance = await exerciseMultiselect({
    theme,
    pageId: "appearance",
    triggerSelector:
      '[data-setting-page="appearance"] [data-appearance-select="language"] ' +
      "[data-appearance-select-trigger]",
    menuSelector:
      '[data-setting-page="appearance"] [data-appearance-select="language"] ' +
      "[data-appearance-select-menu]",
    optionSelector:
      '[data-setting-page="appearance"] [data-appearance-select="language"] ' +
      ".multiselect__option",
    selectedClassName: "is-selected",
    screenshot: screenshotPath(theme, "appearance-multiselect"),
    issues,
  });
  multiselects.audio = await exerciseMultiselect({
    theme,
    pageId: "audio",
    triggerSelector:
      '[data-setting-page="audio"] .settings-audio-device-select ' +
      "[data-audio-device-trigger]",
    menuSelector:
      '[data-setting-page="audio"] .settings-audio-device-select ' +
      "[data-audio-device-menu]",
    optionSelector:
      '[data-setting-page="audio"] .settings-audio-device-select ' +
      ".multiselect__option",
    fullStateMatrix: false,
    screenshot: screenshotPath(theme, "audio-multiselect"),
    issues,
  });
  multiselects.notifications = await exerciseMultiselect({
    theme,
    pageId: "notifications",
    triggerSelector:
      '[data-setting-page="notifications"] .settings-notification-sound-device ' +
      "[data-audio-device-trigger]",
    menuSelector:
      '[data-setting-page="notifications"] .settings-notification-sound-device ' +
      "[data-audio-device-menu]",
    optionSelector:
      '[data-setting-page="notifications"] .settings-notification-sound-device ' +
      ".multiselect__option",
    screenshot: screenshotPath(theme, "notifications-multiselect"),
    issues,
  });

  const slider = await exerciseSlider(theme, issues);
  const notificationFader = await exerciseNotificationFader(theme, issues);
  const fixtures = await exerciseButtonAndCheckboxFixtures(theme, issues);

  return {
    theme,
    pages: pageReports,
    screenshots,
    multiselects,
    slider,
    notificationFader,
    fixtures,
    issues,
  };
}

async function main() {
  await mkdir(artifactDirectory, { recursive: true });
  runAgentBrowser(["close"], { allowFailure: true });

  const files = {
    index: join(repoRoot, "public/index.html"),
    settings: join(repoRoot, "public/js/settings.js"),
    styles: join(repoRoot, "public/css/settings.css"),
    teamSpeakStyles: join(repoRoot, "public/css/teamspeak.css"),
  };
  const [
    diskIndex,
    diskSettings,
    diskStyles,
    diskTeamSpeakStyles,
  ] = await Promise.all([
    readFile(files.index, "utf8"),
    readFile(files.settings, "utf8"),
    readFile(files.styles, "utf8"),
    readFile(files.teamSpeakStyles, "utf8"),
  ]);
  const [
    servedIndex,
    servedSettings,
    servedStyles,
    servedTeamSpeakStyles,
  ] = await Promise.all([
    fetch(baseUrl).then(response => response.text()),
    fetch(new URL("js/settings.js", baseUrl)).then(response => response.text()),
    fetch(new URL("css/settings.css", baseUrl)).then(response => response.text()),
    fetch(new URL("css/teamspeak.css", baseUrl)).then(response => response.text()),
  ]);
  assert.equal(
    sha256(withoutUtf8Bom(servedIndex)),
    sha256(withoutUtf8Bom(diskIndex)),
  );
  assert.equal(
    sha256(withoutUtf8Bom(servedSettings)),
    sha256(withoutUtf8Bom(diskSettings)),
  );
  assert.equal(
    sha256(withoutUtf8Bom(servedStyles)),
    sha256(withoutUtf8Bom(diskStyles)),
  );
  assert.equal(
    sha256(withoutUtf8Bom(servedTeamSpeakStyles)),
    sha256(withoutUtf8Bom(diskTeamSpeakStyles)),
  );

  cli("set", "viewport", String(viewport.width), String(viewport.height), "1");
  await enterConnectedClient();
  evaluateFunction(() => {
    document.querySelector("[data-ts6-runtime-component-fixture]")?.remove();
    return true;
  });

  const contextReports = {};
  try {
    for (const theme of themes) {
      contextReports[theme] = await inspectTheme(theme);
    }
  } finally {
    evaluateFunction(() => {
      document.querySelector("[data-ts6-runtime-component-fixture]")?.remove();
      return true;
    });
  }

  const issues = Object.values(contextReports).flatMap(report => report.issues);
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl,
    agentBrowser,
    sessionName,
    viewport,
    deviceScaleFactor: 1,
    realTS3: true,
    pages,
    themes,
    sourceHashes: {
      index: sha256(diskIndex),
      settings: sha256(diskSettings),
      settingsStyles: sha256(diskStyles),
      teamSpeakStyles: sha256(diskTeamSpeakStyles),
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
    themes: Object.fromEntries(themes.map(theme => [
      theme,
      {
        pages: Object.fromEntries(
          Object.entries(contextReports[theme].pages).map(
            ([pageId, pageReport]) => [
              pageId,
              {
                theme: pageReport.theme,
                cards: pageReport.cards.length,
                widgets: pageReport.widgets.length,
                multiselects: pageReport.multiselects.length,
                sliders: pageReport.sliders.length,
              },
            ],
          ),
        ),
        screenshots: contextReports[theme].screenshots,
        issues: contextReports[theme].issues,
      },
    ])),
    issues,
  }, null, 2));
  assert.deepEqual(issues, []);
}

main()
  .catch(error => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    runAgentBrowser(["close"], { allowFailure: true });
  });
