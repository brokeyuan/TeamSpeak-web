import assert from "node:assert/strict";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const artifactDirectory = join(repoRoot, "artifacts");
const cdpUrl = process.env.TS6_CDP_URL || "http://127.0.0.1:39728";
const viewport = Object.freeze({ width: 1280, height: 800, deviceScaleFactor: 1 });
const expectedTalkPowerTags = new Set([
  "needTalkPower",
  "requestedTalkPower",
]);
const expectedEvidenceSources = new Set([
  "notification",
  "toast",
  "notification-toast",
  "accessory",
  "auto",
]);
const expectedExpansionStates = new Set([
  "collapsed",
  "expanded",
  "any",
]);
const defaultTs6UiRoot =
  "E:/Workspace/.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui";
const fallbackTalkPowerCopy = Object.freeze({
  localeStrings: {
    needTalkPower: {
      title: ["Insufficient Talk Power", "发言权限不足"],
      subtitle: [
        "You have joined a moderated voice channel.",
        "您加入了一个受限制的语音频道。请求发言权限后才能广播语音。",
      ],
    },
    requestedTalkPower: {
      title: ["Request is pending…", "请求等待处理中…"],
      subtitle: [
        "Your Talk Power request has been added to the moderation queue.",
        "您的发言权限请求已添加到频道审核队列中，正在等待审核。",
      ],
    },
    expanderLabel: {
      needTalkPower: ["Details", "详细信息"],
      requestedTalkPower: ["More", "更多"],
    },
    inputPlaceholder: ["Optional Message", "可选消息"],
    action: {
      cancel: ["Cancel", "取消"],
      request: ["Request", "请求"],
    },
  },
});
const probePath = join(
  artifactDirectory,
  "ts6-talk-power-visual-gate-probe-39728.json",
);
const probeScreenshotPath = join(
  artifactDirectory,
  "ts6-talk-power-visual-gate-probe-39728.png",
);
const originalScreenshotModes = Object.freeze([
  {
    name: "renderer-default",
    params: {
      format: "png",
      optimizeForSpeed: true,
    },
  },
  {
    name: "surface-viewport",
    params: {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
      optimizeForSpeed: true,
    },
  },
]);

export function normalizeExpectedTalkPowerTag(value) {
  const normalized = String(value ?? "").trim();
  return expectedTalkPowerTags.has(normalized) ? normalized : null;
}

export function normalizeExpectedEvidenceSource(value) {
  const normalized = String(value || "auto").trim();
  if (normalized === "notification-toast") return "toast";
  return expectedEvidenceSources.has(normalized) ? normalized : null;
}

export function normalizeExpectedExpansion(value) {
  const normalized = String(value || "any").trim();
  return expectedExpansionStates.has(normalized) ? normalized : null;
}

function createLocaleStringSets() {
  const {
    action,
    expanderLabel,
    inputPlaceholder,
    needTalkPower,
    requestedTalkPower,
  } = fallbackTalkPowerCopy.localeStrings;
  return {
    needTalkPower: {
      title: new Set(needTalkPower.title),
      subtitle: new Set(needTalkPower.subtitle),
      expanderLabel: new Set(expanderLabel.needTalkPower),
    },
    requestedTalkPower: {
      title: new Set(requestedTalkPower.title),
      subtitle: new Set(requestedTalkPower.subtitle),
      expanderLabel: new Set(expanderLabel.requestedTalkPower),
    },
    inputPlaceholder: new Set(inputPlaceholder),
    action: {
      cancel: new Set(action.cancel),
      request: new Set(action.request),
    },
  };
}

function addLocaleValue(target, key, value) {
  const normalized = String(value ?? "").trim();
  if (normalized) target[key].add(normalized);
}

function serializeLocaleStringSets(values) {
  return {
    needTalkPower: {
      title: [...values.needTalkPower.title],
      subtitle: [...values.needTalkPower.subtitle],
      expanderLabel: [...values.needTalkPower.expanderLabel],
    },
    requestedTalkPower: {
      title: [...values.requestedTalkPower.title],
      subtitle: [...values.requestedTalkPower.subtitle],
      expanderLabel: [...values.requestedTalkPower.expanderLabel],
    },
    inputPlaceholder: [...values.inputPlaceholder],
    action: {
      cancel: [...values.action.cancel],
      request: [...values.action.request],
    },
  };
}

async function loadExpectedTalkPowerCopy() {
  const values = createLocaleStringSets();
  const localeDirectory = join(
    process.env.TS6_UI_ROOT || defaultTs6UiRoot,
    "locales",
  );
  try {
    const localeFiles = (await readdir(localeDirectory))
      .filter(fileName => fileName.endsWith(".json"))
      .sort();
    for (const fileName of localeFiles) {
      const locale = JSON.parse(
        await readFile(join(localeDirectory, fileName), "utf8"),
      );
      addLocaleValue(
        values.needTalkPower,
        "title",
        locale["client.talk_power.insufficient"],
      );
      addLocaleValue(
        values.needTalkPower,
        "subtitle",
        locale["client.talk_power.insufficient.info"],
      );
      addLocaleValue(
        values.needTalkPower,
        "expanderLabel",
        locale["universal.details"],
      );
      addLocaleValue(
        values.requestedTalkPower,
        "title",
        locale["client.talk_power.request.pending"],
      );
      addLocaleValue(
        values.requestedTalkPower,
        "subtitle",
        locale["client.talk_power.request.pending.info"],
      );
      addLocaleValue(
        values.requestedTalkPower,
        "expanderLabel",
        locale["universal.more"],
      );
      addLocaleValue(
        values,
        "inputPlaceholder",
        locale["client.action.message.placeholder"],
      );
      addLocaleValue(values.action, "cancel", locale["universal.cancel"]);
      addLocaleValue(values.action, "request", locale["universal.request"]);
    }
  } catch {
    // The English and Simplified Chinese fallbacks remain usable without MSI data.
  }
  return serializeLocaleStringSets(values);
}

function elementSnapshot(element) {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return {
    tagName: element.tagName,
    className: typeof element.className === "string" ? element.className : "",
    text: element.textContent.replace(/\s+/g, " ").trim(),
    rect: {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    },
    style: {
      display: style.display,
      visibility: style.visibility,
      color: style.color,
      backgroundColor: style.backgroundColor,
      borderColor: style.borderColor,
      borderRadius: style.borderRadius,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      lineHeight: style.lineHeight,
      margin: style.margin,
      padding: style.padding,
    },
    attributes: Object.fromEntries(
      [...element.attributes].map(attribute => [attribute.name, attribute.value]),
    ),
  };
}

function normalizeUiText(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .replace(/\.\.\./g, "…")
    .trim();
}

function matchesExpectedText(value, expectedValues = []) {
  const normalizedValue = normalizeUiText(value);
  return Boolean(
    normalizedValue &&
    expectedValues.some(expectedValue =>
      normalizeUiText(expectedValue) === normalizedValue
    ),
  );
}

export function validateAnimationFrames(
  frames,
  { requireInput = false } = {},
) {
  if (!Array.isArray(frames)) {
    return {
      valid: false,
      reason: "Talk Power notification animation frames were not captured",
    };
  }
  if (frames.length < 2) {
    return {
      valid: false,
      reason:
        "Talk Power notification animation sampling did not capture enough frames",
    };
  }
  const hasGeometryAndStyle = section =>
    Boolean(
      section &&
      typeof section === "object" &&
      section.rect &&
      typeof section.rect === "object" &&
      section.style &&
      typeof section.style === "object",
    );
  const requiredFrameSections = [
    "widget",
    "expander",
    "chevron",
    "subtitle",
    "input",
    "actionsHost",
    "center",
    "overlay",
  ];
  const incompleteFrameIndex = frames.findIndex(frame =>
    !frame ||
    requiredFrameSections.some(section =>
      !frame[section] ||
      typeof frame[section] !== "object"
    ) ||
    !hasGeometryAndStyle(frame.widget) ||
    !hasGeometryAndStyle(frame.expander) ||
    !frame.chevron?.present ||
    !hasGeometryAndStyle(frame.chevron) ||
    !hasGeometryAndStyle(frame.overlay) ||
    (
      (frame.center?.rect || frame.center?.style) &&
      !hasGeometryAndStyle(frame.center)
    )
  );
  if (incompleteFrameIndex !== -1) {
    return {
      valid: false,
      reason:
        `Talk Power notification animation frame ${incompleteFrameIndex} was incomplete`,
    };
  }

  const expandedFrames = frames.filter(frame => frame.expanded === true);
  if (expandedFrames.length === 0) {
    return {
      valid: false,
      reason:
        "Talk Power notification animation never sampled the expanded state",
    };
  }
  const incompleteExpandedIndex = expandedFrames.findIndex(frame =>
    !frame.subtitle?.present ||
    !hasGeometryAndStyle(frame.subtitle) ||
    !frame.actionsHost?.present ||
    !hasGeometryAndStyle(frame.actionsHost) ||
    !Array.isArray(frame.actionsHost.actions) ||
    frame.actionsHost.actions.length === 0 ||
    frame.actionsHost.actions.some(action =>
      !action?.present ||
      !hasGeometryAndStyle(action)
    )
  );
  if (incompleteExpandedIndex !== -1) {
    return {
      valid: false,
      reason:
        `Talk Power expanded animation frame ${incompleteExpandedIndex} was incomplete`,
    };
  }
  if (
    requireInput &&
    !expandedFrames.some(frame =>
      frame.input?.present &&
      hasGeometryAndStyle(frame.input)
    )
  ) {
    return {
      valid: false,
      reason:
        "Talk Power notification animation did not include a measured input",
    };
  }
  return { valid: true, reason: null };
}

export function evaluateProbeEvidence(evidence) {
  const failureReasons = Array.isArray(evidence.failureReasons)
    ? [...evidence.failureReasons]
    : [];
  const expectedTalkPowerTag = normalizeExpectedTalkPowerTag(
    evidence.expectedTalkPowerTag ?? evidence.state?.expectedTalkPowerTag,
  );
  const expectedEvidenceSource = normalizeExpectedEvidenceSource(
    evidence.expectedEvidenceSource,
  );
  const expectedExpansion = normalizeExpectedExpansion(
    evidence.expectedNotificationExpansion,
  );
  const expectedCopy = evidence.expectedCopy ?? null;
  const expectedTagCopy = expectedTalkPowerTag
    ? expectedCopy?.[expectedTalkPowerTag] ?? null
    : null;
  const talkPowerNotifications = Array.isArray(
    evidence.state?.talkPowerNotifications,
  )
    ? evidence.state.talkPowerNotifications
    : [];
  const talkPowerNotificationCount = talkPowerNotifications.length;
  const notification = talkPowerNotifications[0] ?? null;
  const notificationCenter = evidence.state?.notificationCenter ?? null;

  if (!evidence.state) {
    failureReasons.push("Original-client DOM probe did not complete");
  }
  if (!evidence.screenshotRequested) {
    failureReasons.push("Original-client screenshot capture was skipped");
  } else if (!evidence.screenshotCaptured) {
    failureReasons.push("Original-client screenshot capture failed");
  }
  if (!expectedTalkPowerTag) {
    failureReasons.push(
      "Expected Talk Power notification state was not specified",
    );
  }
  if (!expectedEvidenceSource) {
    failureReasons.push(
      "Expected Talk Power evidence source was not recognized",
    );
  }
  if (!expectedExpansion) {
    failureReasons.push(
      "Expected Talk Power notification expansion was not recognized",
    );
  }
  if (!expectedTagCopy) {
    failureReasons.push(
      "Expected Talk Power localized copy was not loaded",
    );
  }

  const talkPowerStatusCount =
    evidence.state?.talkPowerStatusRows?.length ??
    evidence.state?.talkPowerTextMatches?.length ??
    0;
  const talkPowerButtonCount = evidence.state?.talkPowerButtons?.length ?? 0;
  const accessoryMatches =
    talkPowerStatusCount > 0 && talkPowerButtonCount > 0;
  const notificationCenterMatches = talkPowerNotifications.filter(
    candidate => candidate.withinNotificationCenter === true,
  );
  const notificationToastMatches = talkPowerNotifications.filter(
    candidate =>
      candidate.notificationSurface === "toast" ||
      (candidate.withinNotificationCenter !== true &&
        candidate.withinNotificationsOverlay === true),
  );
  const canUseRequestedAccessory =
    expectedEvidenceSource === "accessory" &&
    expectedTalkPowerTag === "requestedTalkPower" &&
    accessoryMatches;
  let resolvedSource = null;
  let resolvedWidget = null;

  if (
    expectedEvidenceSource === "notification" &&
    talkPowerNotificationCount > 0
  ) {
    resolvedSource = "notification";
    resolvedWidget = notificationCenterMatches[0] ?? talkPowerNotifications[0];
  } else if (
    expectedEvidenceSource === "toast" &&
    notificationToastMatches.length > 0
  ) {
    resolvedSource = "toast";
    resolvedWidget = notificationToastMatches[0];
  } else if (
    expectedEvidenceSource === "auto" &&
    notificationCenterMatches.length > 0
  ) {
    resolvedSource = "notification";
    resolvedWidget = notificationCenterMatches[0];
  } else if (
    expectedEvidenceSource === "auto" &&
    notificationToastMatches.length > 0
  ) {
    resolvedSource = "toast";
    resolvedWidget = notificationToastMatches[0];
  } else if (canUseRequestedAccessory) {
    resolvedSource = "accessory";
  }

  if (resolvedSource === "notification" || resolvedSource === "toast") {
    const matchedNotification = resolvedWidget ?? notification;
    if (resolvedSource === "notification" && !notificationCenter?.center) {
      failureReasons.push("No original notification center was present");
    }
    if (!notificationCenter?.overlay) {
      failureReasons.push("No original notifications overlay was present");
    }
    if (!notificationCenter?.container) {
      failureReasons.push("No original notifications container was present");
    }
    if (talkPowerNotificationCount !== 1) {
      failureReasons.push(
        `Expected exactly one ${expectedTalkPowerTag} notification, found ${talkPowerNotificationCount}`,
      );
    }
    if (
      resolvedSource === "notification" &&
      !matchedNotification.withinNotificationCenter
    ) {
      failureReasons.push(
        "Talk Power notification was outside the original notification center",
      );
    }
    if (
      resolvedSource === "toast" &&
      !matchedNotification.withinNotificationsOverlay
    ) {
      failureReasons.push(
        "Talk Power toast was outside the original notifications overlay",
      );
    }
    if (matchedNotification.tag !== expectedTalkPowerTag) {
      failureReasons.push("Talk Power notification title did not match --expect");
    }
    if (
      !matchedNotification.item?.classList?.includes("notification-item") ||
      !matchedNotification.notification?.classList?.includes(
        "ts-notification",
      )
    ) {
      failureReasons.push("Talk Power notification item was incomplete");
    }
    if (
      !matchedNotification.notification?.classList?.includes(
        "ts-notification-plain",
      )
    ) {
      failureReasons.push(
        "Talk Power notification was not the original plain notification type",
      );
    }
    if (
      !matchedNotification.widget?.classList?.includes(
        "ts-notification-widget",
      ) ||
      !matchedNotification.widget?.classList?.includes(
        "ts-notification-widget-plain",
      )
    ) {
      failureReasons.push(
        "Talk Power notification widget was not the original plain widget",
      );
    }
    if (!matchedNotification.title?.text) {
      failureReasons.push("Talk Power notification title was missing");
    } else if (
      expectedTagCopy &&
      !matchesExpectedText(
        matchedNotification.title.text,
        expectedTagCopy.title,
      )
    ) {
      failureReasons.push(
        "Talk Power notification title did not match the original locale",
      );
    }
    if (!matchedNotification.icon) {
      failureReasons.push("Talk Power notification icon was missing");
    }
    if (!matchedNotification.expander?.chevron) {
      failureReasons.push("Talk Power notification expander was missing");
    }
    if (
      expectedExpansion === "collapsed" &&
      expectedTagCopy &&
      !matchesExpectedText(
        matchedNotification.expander?.label?.text,
        expectedTagCopy.expanderLabel,
      )
    ) {
      failureReasons.push(
        "Talk Power notification expander label did not match the original locale",
      );
    }

    const expanded = matchedNotification.expander?.collapsed === false ||
      matchedNotification.widget?.classList?.includes(
        "ts-notification-widget-expanded",
      );
    if (expectedExpansion === "collapsed" && expanded) {
      failureReasons.push("Talk Power notification was expected to be collapsed");
    }
    if (expectedExpansion === "expanded" && !expanded) {
      failureReasons.push("Talk Power notification was expected to be expanded");
    }
    if (expectedExpansion === "collapsed") {
      if (matchedNotification.subtitle) {
        failureReasons.push(
          "Collapsed Talk Power notification unexpectedly contained a subtitle",
        );
      }
      if (matchedNotification.input) {
        failureReasons.push(
          "Collapsed Talk Power notification unexpectedly contained an input",
        );
      }
      if (
        matchedNotification.actionsHost ||
        matchedNotification.actions?.length > 0
      ) {
        failureReasons.push(
          "Collapsed Talk Power notification unexpectedly contained actions",
        );
      }
    }
    if (expectedExpansion === "expanded") {
      if (
        expectedTagCopy &&
        !matchesExpectedText(
          matchedNotification.subtitle?.text,
          expectedTagCopy.subtitle,
        )
      ) {
        failureReasons.push(
          "Expanded Talk Power notification subtitle did not match the original locale",
        );
      }
      if (!matchedNotification.actionsHost) {
        failureReasons.push(
          "Expanded Talk Power notification action area was missing",
        );
      }
      if (expectedTalkPowerTag === "needTalkPower") {
        if (!matchedNotification.input?.present) {
          failureReasons.push("Expanded Talk Power request input was missing");
        } else if (Number(matchedNotification.input.maxLength) !== 50) {
          failureReasons.push(
            "Expanded Talk Power request input did not use 50 characters",
          );
        }
        if (
          expectedCopy &&
          !matchesExpectedText(
            matchedNotification.input?.placeholder,
            expectedCopy.inputPlaceholder,
          )
        ) {
          failureReasons.push(
            "Expanded Talk Power request input placeholder did not match the original locale",
          );
        }
        if (matchedNotification.actions?.length !== 2) {
          failureReasons.push(
            "Expanded Talk Power request did not contain two actions",
          );
        } else if (
          !matchedNotification.actions[0].destructive ||
          matchedNotification.actions[1].destructive
        ) {
          failureReasons.push(
            "Expanded Talk Power request action order was incorrect",
          );
        }
        if (
          expectedCopy &&
          !matchesExpectedText(
            matchedNotification.actions?.[0]?.text,
            expectedCopy.action?.cancel,
          )
        ) {
          failureReasons.push(
            "Expanded Talk Power Cancel action text did not match the original locale",
          );
        }
        if (
          expectedCopy &&
          !matchesExpectedText(
            matchedNotification.actions?.[1]?.text,
            expectedCopy.action?.request,
          )
        ) {
          failureReasons.push(
            "Expanded Talk Power Request action text did not match the original locale",
          );
        }
      }
      if (expectedTalkPowerTag === "requestedTalkPower") {
        if (matchedNotification.input) {
          failureReasons.push(
            "Expanded pending Talk Power request unexpectedly contained an input",
          );
        }
        if (matchedNotification.actions?.length !== 1) {
          failureReasons.push(
            "Expanded pending Talk Power request did not contain one action",
          );
        } else if (!matchedNotification.actions[0].destructive) {
          failureReasons.push(
            "Expanded pending Talk Power Cancel action was not destructive",
          );
        }
        if (
          expectedCopy &&
          !matchesExpectedText(
            matchedNotification.actions?.[0]?.text,
            expectedCopy.action?.cancel,
          )
        ) {
          failureReasons.push(
            "Expanded pending Talk Power Cancel action text did not match the original locale",
          );
        }
      }
    }
  } else if (resolvedSource === "accessory") {
    if (!notificationCenter?.center) {
      failureReasons.push("No original notification center was present");
    }
    if (talkPowerStatusCount === 0) {
      failureReasons.push("No Talk Power status row was present");
    }
    if (talkPowerButtonCount === 0) {
      failureReasons.push("No Talk Power accessory button was present");
    }
  } else if (expectedTalkPowerTag && expectedEvidenceSource) {
    failureReasons.push(
      expectedEvidenceSource === "accessory"
        ? "No matching requested Talk Power member accessory was present"
        : expectedEvidenceSource === "toast"
          ? "No matching Talk Power toast was present"
          : `Expected exactly one ${expectedTalkPowerTag} notification, found ${talkPowerNotificationCount}`,
    );
  }

  if (
    evidence.expandNotificationRequested &&
    evidence.expandNotificationSucceeded !== true
  ) {
    failureReasons.push("Talk Power notification expansion request failed");
  }
  if (
    evidence.expandNotificationRequested &&
    evidence.notificationExpansionResult?.clicked !== true
  ) {
    failureReasons.push(
      "Talk Power notification expansion did not click a collapsed widget",
    );
  }
  if (evidence.animationSampleRequested) {
    const animationValidation = validateAnimationFrames(
      evidence.animationFrames,
      { requireInput: expectedTalkPowerTag === "needTalkPower" },
    );
    if (!animationValidation.valid) {
      failureReasons.push(animationValidation.reason);
    }
  }
  if (
    evidence.animationSampleRequested &&
    evidence.expandNotificationRequested &&
    Array.isArray(evidence.animationFrames) &&
    evidence.animationFrames.length >= 2 &&
    (
      evidence.animationFrames[0]?.phase !== "before-click" ||
      evidence.animationFrames[0]?.expanded !== false ||
      !evidence.animationFrames.some(frame => frame.expanded === true)
    )
  ) {
    failureReasons.push(
      "Talk Power notification animation did not transition from collapsed to expanded",
    );
  }
  if (
    evidence.animationSampleRequested &&
    evidence.expandNotificationRequested &&
    Array.isArray(evidence.animationFrames) &&
    evidence.animationFrames.length >= 2 &&
    !evidence.animationFrames.some(frame => frame.subtitle?.present === true)
  ) {
    failureReasons.push(
      "Talk Power notification animation did not sample the revealed subtitle",
    );
  }
  if (
    evidence.animationSampleRequested &&
    evidence.expandNotificationRequested &&
    Array.isArray(evidence.animationFrames) &&
    evidence.animationFrames.length >= 2 &&
    !evidence.animationFrames.some(frame => frame.actionsHost?.present === true)
  ) {
    failureReasons.push(
      "Talk Power notification animation did not sample the revealed actions",
    );
  }

  evidence.failureReasons = [...new Set(failureReasons)];
  evidence.resolvedEvidenceSource = resolvedSource;
  evidence.matchedNotificationExpanded = resolvedWidget
    ? resolvedWidget.expander?.collapsed === false ||
      resolvedWidget.widget?.classList?.includes(
        "ts-notification-widget-expanded",
      )
    : null;
  evidence.passed = evidence.failureReasons.length === 0;
  return {
    passed: evidence.passed,
    expectedTalkPowerTag,
    expectedEvidenceSource,
    expectedExpansion,
    resolvedEvidenceSource: resolvedSource,
    talkPowerNotificationCount,
    talkPowerStatusCount,
    talkPowerButtonCount,
  };
}

export async function inspectPngScreenshot(path) {
  try {
    const data = await readFile(path);
    const signature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    if (
      data.length < signature.length ||
      !data.subarray(0, signature.length).equals(signature)
    ) {
      return { valid: false, error: "Screenshot was not a PNG file" };
    }
    return { valid: true, bytes: data.length };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

async function applyNativeScreenshotFallback(evidence, fallbackPath) {
  if (!fallbackPath) return false;
  const sourcePath = isAbsolute(fallbackPath)
    ? fallbackPath
    : resolve(process.cwd(), fallbackPath);
  const inspection = await inspectPngScreenshot(sourcePath);
  if (!inspection.valid) {
    evidence.nativeScreenshotError = inspection.error;
    return false;
  }
  await copyFile(sourcePath, probeScreenshotPath);
  evidence.screenshot = probeScreenshotPath;
  evidence.screenshotCaptured = true;
  evidence.screenshotMethod = "native-window";
  evidence.nativeScreenshotSource = sourcePath;
  evidence.nativeScreenshotBytes = inspection.bytes;
  return true;
}

export async function writeProbeEvidence(path, evidence) {
  evaluateProbeEvidence(evidence);
  await writeFile(path, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  return evidence;
}

async function attachToOriginal() {
  const browser = await chromium.connectOverCDP(cdpUrl);
  const pages = browser.contexts().flatMap(context => context.pages());
  const page = pages.find(candidate =>
    candidate.url().startsWith("tsui://default/index.html")
  );
  assert.ok(page, "TeamSpeak Client UI page was not found over CDP");
  const context = page.context();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.deviceScaleFactor,
    mobile: false,
  });
  await page.waitForTimeout(250);
  return { browser, context, cdp, page };
}

export async function openOriginalNotificationCenter(page) {
  const center = page.locator(".ts-notifications-center");
  if (await center.count()) {
    await center.first().waitFor({ state: "visible" });
    return "already-open";
  }

  const notificationButton = page
    .locator("div.tsv-bar-item.tsv-action")
    .filter({ has: page.locator("svg[name='notifications']") })
    .first();
  if (!(await notificationButton.count())) {
    throw new Error("TeamSpeak notification button was not found");
  }

  await notificationButton.click();
  await page.locator(".ts-notifications-center").first().waitFor({
    state: "visible",
  });
  return "opened";
}

export async function findOriginalTalkPowerNotification(
  page,
  {
    expectedTag,
    expectedCopy,
    expectedSource = "auto",
  },
) {
  const normalizedSource = normalizeExpectedEvidenceSource(expectedSource);
  return page.evaluate(({ tag, titleValues, source }) => {
    const normalize = value => String(value ?? "")
      .replace(/\s+/g, " ")
      .replace(/\.\.\./g, "…")
      .trim();
    const expectedTitles = new Set(titleValues.map(normalize));
    const widgets = [...document.querySelectorAll(".ts-notification-widget")];
    const candidates = widgets.map((widget, widgetIndex) => {
      const notification = widget.matches(".ts-notification")
        ? widget
        : widget.closest(".ts-notification");
      const title = notification?.querySelector(".ts-notification-title") ??
        widget.querySelector(".ts-notification-title");
      const titleText = normalize(title?.textContent);
      const withinNotificationCenter = Boolean(
        notification?.closest(".ts-notifications-center"),
      );
      const withinNotificationsOverlay = Boolean(
        notification?.closest(".ts-notifications-overlay"),
      );
      return {
        widgetIndex,
        surface: withinNotificationCenter
          ? "notification"
          : withinNotificationsOverlay
            ? "toast"
            : "unknown",
        titleMatchesExpected: expectedTitles.has(titleText),
        titleText,
        expanded: widget.classList.contains(
          "ts-notification-widget-expanded",
        ),
      };
    });
    const matching = candidates.filter(candidate =>
      candidate.titleMatchesExpected
    );
    const centerMatches = matching.filter(
      candidate => candidate.surface === "notification",
    );
    const toastMatches = matching.filter(
      candidate => candidate.surface === "toast",
    );
    const selected = source === "notification"
      ? centerMatches[0] ?? null
      : source === "toast"
        ? toastMatches[0] ?? null
        : centerMatches[0] ?? toastMatches[0] ?? null;
    return {
      expectedTag: tag,
      expectedSource: source,
      widgetCount: widgets.length,
      matchingCount: matching.length,
      centerMatchCount: centerMatches.length,
      toastMatchCount: toastMatches.length,
      selected,
    };
  }, {
    tag: expectedTag,
    titleValues: expectedCopy?.[expectedTag]?.title ?? [],
    source: normalizedSource,
  });
}

export async function expandOriginalTalkPowerNotification(
  page,
  {
    widgetIndex,
    sampleAnimation = false,
    sampleDurationMs = 1000,
    frameIntervalMs = 16,
    timeoutMs = 2500,
  },
) {
  return page.evaluate(({
    requestedWidgetIndex,
    shouldSampleAnimation,
    requestedSampleDurationMs,
    requestedFrameIntervalMs,
    requestedTimeoutMs,
  }) => new Promise(resolve => {
    const widgets = [...document.querySelectorAll(".ts-notification-widget")];
    const widget = widgets[requestedWidgetIndex] ?? null;
    if (!widget) {
      resolve({
        clicked: false,
        expanded: false,
        failureReason: "Talk Power notification widget was not found",
        frames: [],
      });
      return;
    }

    const expander = widget.querySelector(".ts-expander");
    if (!expander) {
      resolve({
        clicked: false,
        expanded: false,
        failureReason: "Talk Power notification expander was not found",
        frames: [],
      });
      return;
    }

    const notification = widget.matches(".ts-notification")
      ? widget
      : widget.closest(".ts-notification");
    const center = document.querySelector(".ts-notifications-center");
    const overlay = notification?.closest(".ts-notifications-overlay") ??
      document.querySelector(".ts-notifications-overlay");
    const rectSummary = element => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        right: rect.right,
        bottom: rect.bottom,
      };
    };
    const styleSummary = element => {
      if (!element) return null;
      const style = getComputedStyle(element);
      return {
        display: style.display,
        opacity: style.opacity,
        height: style.height,
        transform: style.transform,
        transitionDelay: style.transitionDelay,
        transitionDuration: style.transitionDuration,
        transitionProperty: style.transitionProperty,
        transitionTimingFunction: style.transitionTimingFunction,
        visibility: style.visibility,
        width: style.width,
        backgroundColor: style.backgroundColor,
        borderColor: style.borderColor,
        borderRadius: style.borderRadius,
        borderStyle: style.borderStyle,
        borderWidth: style.borderWidth,
        boxShadow: style.boxShadow,
        color: style.color,
        flex: style.flex,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        gap: style.gap,
        justifyContent: style.justifyContent,
        lineHeight: style.lineHeight,
        margin: style.margin,
        outline: style.outline,
        overflow: style.overflow,
        padding: style.padding,
        position: style.position,
        transformOrigin: style.transformOrigin,
        willChange: style.willChange,
        zIndex: style.zIndex,
      };
    };
    const elementSummary = element => {
      if (!element) {
        return {
          present: false,
          className: "",
          rect: null,
          style: null,
          text: "",
        };
      }
      return {
        present: true,
        className: typeof element.className === "string"
          ? element.className
          : "",
        rect: rectSummary(element),
        style: styleSummary(element),
        text: element.textContent.replace(/\s+/g, " ").trim(),
        placeholder: element.getAttribute?.("placeholder") ?? null,
        maxLength: element.getAttribute?.("maxlength") ?? null,
        value: "value" in element ? element.value : null,
      };
    };
    const startedAt = performance.now();
    let clickedAt = null;
    const frames = [];
    const captureFrame = phase => {
      const now = performance.now();
      const subtitle = widget.querySelector(".ts-notification-subtitle");
      const input = widget.querySelector(
        "input, .ts-notification-input, .ts-input, .ts-input-text",
      );
      const actionsHost = widget.querySelector(".ts-notification-actions-h");
      const actions = actionsHost
        ? [...actionsHost.querySelectorAll("button, .tsv-button")]
        : [];
      const chevron = widget.querySelector(".ts-expander-chevron") ??
        expander.querySelector("svg");
      frames.push({
        phase,
        elapsedMs: Number(
          (now - startedAt).toFixed(3),
        ),
        expanded: widget.classList.contains(
          "ts-notification-widget-expanded",
        ),
        widgetClassList: [...widget.classList],
        widget: {
          rect: rectSummary(widget),
          style: styleSummary(widget),
        },
        expander: {
          rect: rectSummary(expander),
          style: styleSummary(expander),
          chevron: elementSummary(chevron),
        },
        chevron: elementSummary(chevron),
        subtitle: elementSummary(subtitle),
        input: elementSummary(input),
        actionsHost: {
          ...elementSummary(actionsHost),
          actions: actions.map(action => elementSummary(action)),
        },
        actionsCount: actions.length,
        center: {
          rect: rectSummary(center),
          style: styleSummary(center),
        },
        overlay: {
          rect: rectSummary(overlay),
          style: styleSummary(overlay),
        },
      });
    };

    captureFrame("before-click");
    if (widget.classList.contains("ts-notification-widget-expanded")) {
      captureFrame("already-expanded");
      resolve({
        clicked: false,
        expanded: true,
        failureReason: null,
        frames,
      });
      return;
    }

    let clickError = null;
    try {
      expander.click();
    } catch (error) {
      clickError = error.message;
    }
    clickedAt = performance.now();
    const deadline = clickedAt + requestedTimeoutMs;
    const samplingDeadline = clickedAt + requestedSampleDurationMs;
    let lastSampleAt = clickedAt;

    const tick = () => {
      const now = performance.now();
      const isExpanded = widget.classList.contains(
        "ts-notification-widget-expanded",
      );
      if (
        shouldSampleAnimation &&
        (now >= samplingDeadline ||
          now - lastSampleAt >= requestedFrameIntervalMs)
      ) {
        captureFrame("sampled");
        lastSampleAt = now;
      }

      const samplingComplete = !shouldSampleAnimation ||
        now >= samplingDeadline;
      if (isExpanded && samplingComplete) {
        if (!shouldSampleAnimation) captureFrame("after-click");
        if (frames.length === 1) captureFrame("expanded");
        resolve({
          clicked: true,
          expanded: true,
          clickError,
          failureReason: clickError,
          frames,
        });
        return;
      }
      if (now >= deadline) {
        captureFrame("timeout");
        resolve({
          clicked: true,
          expanded: isExpanded,
          clickError,
          failureReason: clickError ||
            "Talk Power notification did not enter the expanded state",
          frames,
        });
        return;
      }
      setTimeout(
        tick,
        Math.max(1, Math.min(16, requestedFrameIntervalMs)),
      );
    };
    setTimeout(tick, 0);
  }), {
    requestedWidgetIndex: widgetIndex,
    shouldSampleAnimation: sampleAnimation,
    requestedSampleDurationMs: Math.max(100, sampleDurationMs),
    requestedFrameIntervalMs: Math.max(1, frameIntervalMs),
    requestedTimeoutMs: Math.max(250, timeoutMs),
  });
}

export async function captureOriginalScreenshot(cdp, timeoutMs) {
  const attempts = [];
  for (const mode of originalScreenshotModes) {
    let timeoutHandle = null;
    try {
      const screenshot = await Promise.race([
        cdp.send("Page.captureScreenshot", mode.params),
        new Promise((_, reject) => {
          timeoutHandle = setTimeout(
            () => reject(new Error("CDP screenshot timed out")),
            timeoutMs,
          );
        }),
      ]);
      attempts.push({ name: mode.name, succeeded: true, error: null });
      return {
        data: screenshot.data,
        method: mode.name,
        attempts,
      };
    } catch (error) {
      attempts.push({
        name: mode.name,
        succeeded: false,
        error: error.message,
      });
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }
  const error = new Error("All CDP screenshot capture modes failed");
  error.attempts = attempts;
  throw error;
}

function commandValue(name) {
  const prefix = `--${name}=`;
  const argument = process.argv.find(value => value.startsWith(prefix));
  return argument?.slice(prefix.length) || null;
}

function hasCommandFlag(name) {
  return process.argv.includes(`--${name}`);
}

async function probeOriginal() {
  await mkdir(artifactDirectory, { recursive: true });
  await rm(probeScreenshotPath, { force: true });
  const expectedTalkPowerTag = normalizeExpectedTalkPowerTag(
    commandValue("expect"),
  );
  const expectedEvidenceSource = commandValue("source") || "auto";
  const shouldExpandNotification = hasCommandFlag("expand-notification");
  const shouldSampleAnimation = hasCommandFlag("sample-animation");
  const shouldTriggerExpansion =
    shouldExpandNotification || shouldSampleAnimation;
  const expectedNotificationExpansion =
    commandValue("expansion") ||
    (shouldTriggerExpansion ? "expanded" : "any");
  const shouldOpenNotificationCenter = hasCommandFlag(
    "open-notification-center",
  );
  const requestedAnimationDuration = Number(
    commandValue("animation-duration-ms") || "1000",
  );
  const requestedAnimationFrameInterval = Number(
    commandValue("animation-frame-interval-ms") || "16",
  );
  const requestedAnimationTimeout = Number(
    commandValue("animation-timeout-ms") || "2500",
  );
  const animationSampleDurationMs = Number.isFinite(
    requestedAnimationDuration,
  )
    ? Math.max(100, requestedAnimationDuration)
    : 1000;
  const animationFrameIntervalMs = Number.isFinite(
    requestedAnimationFrameInterval,
  )
    ? Math.max(1, requestedAnimationFrameInterval)
    : 16;
  const animationTimeoutMs = Number.isFinite(requestedAnimationTimeout)
    ? Math.max(250, requestedAnimationTimeout)
    : 2500;
  const nativeScreenshotPath = commandValue("native-screenshot");
  const requestedScreenshotTimeout = Number(
    commandValue("screenshot-timeout-ms") || "8000",
  );
  const screenshotTimeoutMs = Number.isFinite(requestedScreenshotTimeout)
    ? Math.max(250, requestedScreenshotTimeout)
    : 8000;
  const expectedCopy = await loadExpectedTalkPowerCopy();
  const evidence = {
    startedAt: new Date().toISOString(),
    kind: "read-only-original-probe",
    cdpUrl,
    requestedViewport: viewport,
    expectedTalkPowerTag,
    expectedEvidenceSource,
    expectedNotificationExpansion,
    openNotificationCenterRequested: shouldOpenNotificationCenter,
    notificationCenterOpenResult: null,
    expandNotificationRequested: shouldTriggerExpansion,
    animationSampleRequested: shouldSampleAnimation,
    animationSampleDurationMs,
    animationFrameIntervalMs,
    animationTimeoutMs,
    expansionTarget: null,
    animationFrames: null,
    expandNotificationSucceeded: null,
    expectedCopy,
    state: null,
    screenshot: null,
    screenshotMethod: null,
    screenshotTimeoutMs,
    screenshotRequested: !process.argv.includes("--no-screenshot"),
    screenshotCaptured: false,
    pageErrors: [],
    consoleErrors: [],
    failureReasons: [],
    passed: false,
  };
  let attached = null;
  try {
    process.stderr.write("Attaching to TeamSpeak CDP\n");
    attached = await attachToOriginal();
    const { cdp, page } = attached;
    const requestedClient = commandValue("select-client");
    if (process.argv.includes("--select-own") || requestedClient) {
      const clientName = requestedClient || "Brokeyuan";
      process.stderr.write(
        `Selecting client "${clientName}" in the original tree\n`,
      );
      const targetClient = page.locator(".ts-server-tree-client-info")
        .filter({ hasText: clientName })
        .first();
      await targetClient.waitFor({ state: "attached" });
      await targetClient.evaluate(element => element.click());
      await page.waitForTimeout(750);
    }
    if (shouldOpenNotificationCenter) {
      process.stderr.write("Opening original notification center\n");
      evidence.notificationCenterOpenResult =
        await openOriginalNotificationCenter(page);
      process.stderr.write(
        `Original notification center: ${evidence.notificationCenterOpenResult}\n`,
      );
    }
    if (shouldTriggerExpansion) {
      process.stderr.write(
        `Expanding original Talk Power notification${shouldSampleAnimation ? " with animation sampling" : ""}\n`,
      );
      evidence.expansionTarget = await findOriginalTalkPowerNotification(
        page,
        {
          expectedTag: expectedTalkPowerTag,
          expectedCopy,
          expectedSource: expectedEvidenceSource,
        },
      );
      if (!evidence.expansionTarget.selected) {
        evidence.expandNotificationSucceeded = false;
        evidence.notificationExpansionResult = {
          clicked: false,
          expanded: false,
          failureReason:
            "No matching Talk Power notification was available for expansion",
          frames: [],
        };
        evidence.animationFrames = [];
      } else {
        const expansionResult = await expandOriginalTalkPowerNotification(
          page,
          {
            widgetIndex: evidence.expansionTarget.selected.widgetIndex,
            sampleAnimation: shouldSampleAnimation,
            sampleDurationMs: animationSampleDurationMs,
            frameIntervalMs: animationFrameIntervalMs,
            timeoutMs: animationTimeoutMs,
          },
        );
        evidence.notificationExpansionResult = expansionResult;
        evidence.expandNotificationSucceeded =
          expansionResult.clicked === true &&
          expansionResult.expanded === true &&
          !expansionResult.failureReason;
        evidence.animationFrames = expansionResult.frames ?? [];
      }
      process.stderr.write(
        `Original Talk Power expansion: ${
          evidence.expandNotificationSucceeded ? "expanded" : "failed"
        }; frames=${evidence.animationFrames?.length ?? 0}\n`,
      );
    }
    process.stderr.write("Collecting read-only DOM state\n");
    const state = await page.evaluate(({ expectedTag, localeCopy }) => {
      const styleSummary = element => {
        if (!element) return null;
        const style = getComputedStyle(element);
        return {
          animationDelay: style.animationDelay,
          animationDirection: style.animationDirection,
          animationDuration: style.animationDuration,
          animationFillMode: style.animationFillMode,
          animationIterationCount: style.animationIterationCount,
          animationName: style.animationName,
          animationPlayState: style.animationPlayState,
          animationTimingFunction: style.animationTimingFunction,
          backgroundColor: style.backgroundColor,
          borderColor: style.borderColor,
          borderRadius: style.borderRadius,
          borderWidth: style.borderWidth,
          boxSizing: style.boxSizing,
          color: style.color,
          display: style.display,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          height: style.height,
          lineHeight: style.lineHeight,
          margin: style.margin,
          opacity: style.opacity,
          padding: style.padding,
          transitionDelay: style.transitionDelay,
          transitionDuration: style.transitionDuration,
          transitionProperty: style.transitionProperty,
          transitionTimingFunction: style.transitionTimingFunction,
          transform: style.transform,
          visibility: style.visibility,
          width: style.width,
        };
      };
      const rectSummary = element => {
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          right: rect.right,
          bottom: rect.bottom,
        };
      };
      const attributeSummary = element => Object.fromEntries(
        [...element.attributes].map(attribute => [
          attribute.name,
          attribute.value,
        ]),
      );
      const elementClassList = element => element
        ? [...element.classList]
        : [];
      const compactElement = element => {
        if (!element) return null;
        return {
          tagName: element.tagName,
          className: typeof element.className === "string"
            ? element.className
            : "",
          classList: elementClassList(element),
          attributes: attributeSummary(element),
          text: element.textContent.replace(/\s+/g, " ").trim(),
          rect: rectSummary(element),
          style: styleSummary(element),
        };
      };
      const normalizedTitle = element => element?.textContent
        ?.replace(/\s+/g, " ")
        .trim() ?? "";
      const normalizeComparisonText = value => String(value ?? "")
        .replace(/\s+/g, " ")
        .replace(/\.\.\./g, "…")
        .trim();
      const expectedTitleSet = new Set(
        (localeCopy[expectedTag]?.title ?? []).map(normalizeComparisonText),
      );
      const notificationWidgets = [
        ...document.querySelectorAll(".ts-notification-widget"),
      ].map(widget => {
        const notification = widget.matches(".ts-notification")
          ? widget
          : widget.closest(".ts-notification");
        const item = notification?.closest(".notification-item") ??
          notification ??
          widget;
        const title = notification?.querySelector(".ts-notification-title") ??
          widget.querySelector(".ts-notification-title");
        const titleText = normalizedTitle(title);
        const titleMatchesExpected = Boolean(
          expectedTag &&
          expectedTitleSet.has(normalizeComparisonText(titleText)),
        );
        const withinNotificationCenter = Boolean(
          notification?.closest(".ts-notifications-center"),
        );
        const withinNotificationsOverlay = Boolean(
          notification?.closest(".ts-notifications-overlay"),
        );
        const notificationSurface = withinNotificationCenter
          ? "notification"
          : withinNotificationsOverlay
            ? "toast"
            : "unknown";
        const icon = notification?.querySelector(
          ".ts-notification-icon, ts-icon",
        ) ?? widget.querySelector(".ts-notification-icon, ts-icon");
        const expander = notification?.querySelector(".ts-expander") ??
          widget.querySelector(".ts-expander");
        const chevron = expander?.querySelector(".ts-expander-chevron") ??
          expander?.querySelector("svg");
        const actionsHost = notification?.querySelector(
          ".ts-notification-actions-h",
        ) ?? null;
        const actionElements = actionsHost
          ? [...actionsHost.querySelectorAll("button, .tsv-button")].filter(
            (candidate, index, elements) => {
              const buttonRoot = candidate.closest(".tsv-button");
              return (!buttonRoot || buttonRoot === candidate) &&
                elements.indexOf(candidate) === index;
            },
          )
          : [];
        const actions = actionElements.map(action => ({
          ...compactElement(action),
          destructive: action.matches(
            ".tsv-is-destructive, .is-destructive, [data-destructive='true']",
          ) || Boolean(action.closest(
            ".tsv-is-destructive, .is-destructive, [data-destructive='true']",
          )),
        }));
        const input = notification?.querySelector(
          "input, .ts-notification-input, .ts-input, .ts-input-text",
        ) ?? widget.querySelector(
          "input, .ts-notification-input, .ts-input, .ts-input-text",
        );
        return {
          tag: titleMatchesExpected ? expectedTag : null,
          titleMatchesExpected,
          titleText,
          withinNotificationCenter,
          withinNotificationsOverlay,
          notificationSurface,
          item: compactElement(item),
          notification: compactElement(notification),
          widget: compactElement(widget),
          body: compactElement(
            notification?.querySelector(".ts-notification-body") ??
            widget.querySelector(".ts-notification-body"),
          ),
          title: compactElement(title),
          icon: icon ? {
            ...compactElement(icon),
            svg: compactElement(icon.querySelector("svg")),
          } : null,
          subtitle: compactElement(
            notification?.querySelector(".ts-notification-subtitle") ??
            widget.querySelector(".ts-notification-subtitle"),
          ),
          text: compactElement(
            notification?.querySelector(".ts-notification-text") ??
            widget.querySelector(".ts-notification-text"),
          ),
          input: input ? {
            ...compactElement(input),
            present: true,
            maxLength: Number.isFinite(input.maxLength)
              ? input.maxLength
              : null,
            placeholder: input.getAttribute("placeholder"),
            value: "value" in input ? input.value : null,
          } : null,
          expander: expander ? {
            ...compactElement(expander),
            collapsed: expander.classList.contains("collapsed"),
            label: compactElement(expander.querySelector(".label")),
            chevron: compactElement(chevron),
          } : null,
          actionsHost: compactElement(actionsHost),
          actions,
        };
      });
      const overlays = [...document.querySelectorAll(
        ".ts-notifications-overlay",
      )];
      const notificationCenter = document.querySelector(
        ".ts-notifications-center",
      );
      const overlay = overlays.find(candidate =>
        candidate.querySelector(".ts-notification-widget")
      ) ?? overlays[0] ?? null;
      const container = overlay?.querySelector(
        ".ts-notifications-container",
      ) ?? document.querySelector(".ts-notifications-container");
      const selected = [...document.querySelectorAll(
        ".tsv-item-selected, .tsv-item-active, [aria-selected='true']",
      )].slice(0, 12);
      const infoContainers = [...document.querySelectorAll(
        "[class*='client-info'], [class*='server-info'], .ts-simple-card",
      )].slice(0, 40);
      return {
        url: location.href,
        title: document.title,
        viewport: {
          innerWidth,
          innerHeight,
          devicePixelRatio,
          screenWidth: screen.width,
          screenHeight: screen.height,
        },
        html: {
          className: document.documentElement.className,
          dataset: { ...document.documentElement.dataset },
          lang: document.documentElement.lang,
        },
        bodyStyle: (() => {
          const style = getComputedStyle(document.body);
          return {
            className: document.body.className,
            backgroundColor: style.backgroundColor,
            color: style.color,
            fontFamily: style.fontFamily,
          };
        })(),
        themeTokens: (() => {
          const style = getComputedStyle(document.documentElement);
          return Object.fromEntries(
            [...style]
              .filter(name => name.startsWith("--tsv-"))
              .filter(name =>
                /background|foreground|border|accent/i.test(name)
              )
              .slice(0, 80)
              .map(name => [name, style.getPropertyValue(name).trim()]),
          );
        })(),
        bodyText: document.body.innerText.slice(0, 12_000),
        selected: selected.map(element => {
          const rect = element.getBoundingClientRect();
          return {
            tagName: element.tagName,
            className: element.className,
            text: element.textContent.replace(/\s+/g, " ").trim(),
            rect: {
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
            },
          };
        }),
        infoContainers: infoContainers.map(element => {
          const rect = element.getBoundingClientRect();
          return {
            tagName: element.tagName,
            className: element.className,
            text: element.textContent.replace(/\s+/g, " ").trim(),
            rect: {
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
            },
          };
        }),
        firstClientRowHtml: (() => {
          const info = document.querySelector(".ts-server-tree-client-info");
          let row = info;
          for (let index = 0; row && index < 6; index += 1) {
            if (row.matches?.(".ts-server-tree-client")) return row.outerHTML;
            row = row.parentElement;
          }
          return info?.parentElement?.outerHTML?.slice(0, 12_000) ?? null;
        })(),
        talkPowerStatusRows: [...document.querySelectorAll(
          ".ts-client-info-status .tsv-item-multiline",
        )].filter(element =>
          element.querySelector(
            "svg[name='phonetic-available'], use[href$='#phonetic_available'], use[href$='#phonetic-available']",
          )
        ).map(element => {
          const rect = element.getBoundingClientRect();
          return {
            tagName: element.tagName,
            className: element.className,
            html: element.outerHTML,
            text: element.textContent.replace(/\s+/g, " ").trim(),
            iconName: element.querySelector("svg[name]")?.getAttribute("name") ??
              null,
            rect,
            style: styleSummary(element),
            icon: (() => {
              const icon = element.querySelector("svg[name]");
              return icon ? {
                name: icon.getAttribute("name"),
                rect: rectSummary(icon),
                style: styleSummary(icon),
                useHref: icon.querySelector("use")?.getAttribute("href") ?? null,
              } : null;
            })(),
          };
        }),
        talkPowerStatusCards: [...document.querySelectorAll(
          ".ts-client-info-status",
        )].filter(element =>
          element.querySelector(".ts-talk-power-request-button")
        ).map(element => {
          const heading = element.querySelector(":scope > h5");
          const scrollArea = element.querySelector(
            ":scope > .tsv-scroll-area.ts-simple-card",
          );
          const row = element.querySelector(".tsv-item-multiline");
          return {
            html: element.outerHTML,
            rect: rectSummary(element),
            style: styleSummary(element),
            heading: heading ? {
              rect: rectSummary(heading),
              style: styleSummary(heading),
              text: heading.textContent.trim(),
            } : null,
            scrollArea: scrollArea ? {
              rect: rectSummary(scrollArea),
              style: styleSummary(scrollArea),
            } : null,
            row: row ? {
              rect: rectSummary(row),
              style: styleSummary(row),
            } : null,
          };
        }),
        talkPowerButtons: [...document.querySelectorAll(
          ".ts-talk-power-request-button, button[aria-label*='Talk Power' i], button[title*='Talk Power' i]",
        )].map(element => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return {
            tagName: element.tagName,
            className: element.className,
            html: element.outerHTML,
            ariaLabel: element.getAttribute("aria-label"),
            title: element.getAttribute("title"),
            text: element.textContent.replace(/\s+/g, " ").trim(),
            svgName: element.querySelector("svg[name]")?.getAttribute("name") ??
              null,
            useHref: element.querySelector("use")?.getAttribute("href") ?? null,
            rect: {
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
            },
            style: {
              color: style.color,
              backgroundColor: style.backgroundColor,
              borderColor: style.borderColor,
            },
          };
        }),
        expectedTalkPowerTag: expectedTag,
        notificationWidgetCount: notificationWidgets.length,
        notificationWidgets,
        talkPowerNotifications: notificationWidgets.filter(
          notification => notification.titleMatchesExpected,
        ),
        notificationCenter: {
          center: compactElement(notificationCenter),
          overlay: compactElement(overlay),
          container: compactElement(container),
          overlayCount: overlays.length,
          widgetNotificationCount: notificationWidgets.length,
          centerNotificationCount: notificationWidgets.filter(
            widget => widget.withinNotificationCenter,
          ).length,
          toastNotificationCount: notificationWidgets.filter(
            widget => widget.notificationSurface === "toast",
          ).length,
        },
        localTheme: localStorage.getItem("theme"),
        hasTsClientInternal: Boolean(window.tsclient_internal),
        hasVue: Boolean(window.Vue),
      };
    }, {
      expectedTag: expectedTalkPowerTag,
      localeCopy: expectedCopy,
    });
    evidence.state = state;
    process.stderr.write("Writing DOM evidence\n");
    await writeFile(probePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
    if (evidence.screenshotRequested) {
      process.stderr.write("Capturing original-client screenshot\n");
      try {
        const screenshot = await captureOriginalScreenshot(
          cdp,
          screenshotTimeoutMs,
        );
        await writeFile(
          probeScreenshotPath,
          Buffer.from(screenshot.data, "base64"),
        );
        evidence.screenshot = probeScreenshotPath;
        evidence.screenshotCaptured = true;
        evidence.screenshotMethod = `cdp:${screenshot.method}`;
        evidence.screenshotAttempts = screenshot.attempts;
        await writeFile(probePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
      } catch (error) {
        evidence.cdpScreenshotError = error.message;
        evidence.cdpScreenshotAttempts = error.attempts || [];
        await applyNativeScreenshotFallback(
          evidence,
          nativeScreenshotPath,
        );
        await writeFile(probePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
      }
    }
  } catch (error) {
    evidence.probeError = {
      message: error.message,
      stack: error.stack,
    };
  } finally {
    process.stderr.write("Disconnecting from TeamSpeak CDP\n");
    await attached?.browser.close().catch(() => {});
  }

  await writeProbeEvidence(probePath, evidence);
  const talkPowerNotificationCount =
    evidence.state?.talkPowerNotifications?.length ?? 0;
  console.log(JSON.stringify({
    passed: evidence.passed,
    failureReasons: evidence.failureReasons,
    evidence: probePath,
    screenshot: evidence.screenshot,
    screenshotMethod: evidence.screenshotMethod,
    url: evidence.state?.url ?? null,
    viewport: evidence.state?.viewport ?? null,
    html: evidence.state?.html ?? null,
    expectedTalkPowerTag,
    resolvedEvidenceSource: evidence.resolvedEvidenceSource,
    talkPowerNotificationCount,
    expandNotificationSucceeded: evidence.expandNotificationSucceeded,
    animationFrameCount: evidence.animationFrames?.length ?? 0,
  }, null, 2));
  return evidence.passed;
}

const isMainModule =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isMainModule && process.argv.includes("--probe")) {
  const passed = await probeOriginal();
  process.exitCode = passed ? 0 : 2;
} else if (isMainModule) {
  throw new Error("Only --probe is implemented in the read-only stage");
}
