import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import {
  captureOriginalScreenshot,
  expandOriginalTalkPowerNotification,
  evaluateProbeEvidence,
  findOriginalTalkPowerNotification,
  inspectPngScreenshot,
  normalizeExpectedEvidenceSource,
  normalizeExpectedExpansion,
  normalizeExpectedTalkPowerTag,
  openOriginalNotificationCenter,
  validateAnimationFrames,
  writeProbeEvidence,
} from "./talk-power-ts6-visual-gate.mjs";

const EXPECTED_COPY = {
  needTalkPower: {
    title: ["Insufficient Talk Power"],
    subtitle: ["You have joined a moderated voice channel."],
    expanderLabel: ["Details"],
  },
  requestedTalkPower: {
    title: ["Request is pending…"],
    subtitle: ["Your Talk Power request has been added to the queue."],
    expanderLabel: ["More"],
  },
  inputPlaceholder: ["Optional Message"],
  action: {
    cancel: ["Cancel"],
    request: ["Request"],
  },
};

function notificationWidget(tag, {
  expanded = false,
  titleText = null,
} = {}) {
  const isNeedTalkPower = tag === "needTalkPower";
  return {
    tag,
    titleMatchesExpected: true,
    withinNotificationCenter: true,
    withinNotificationsOverlay: true,
    notificationSurface: "notification",
    titleText: titleText ?? (isNeedTalkPower
      ? "Insufficient Talk Power"
      : "Request is pending…"),
    item: { classList: ["notification-item"] },
    notification: {
      classList: ["ts-notification", "ts-notification-plain"],
    },
    widget: {
      classList: [
        "ts-notification-widget",
        "ts-notification-widget-plain",
        ...(expanded ? ["ts-notification-widget-expanded"] : []),
      ],
    },
    title: {
      text: isNeedTalkPower
        ? "Insufficient Talk Power"
        : "Request is pending…",
    },
    icon: { classList: ["ts-notification-icon"] },
    subtitle: expanded ? {
      text: isNeedTalkPower
        ? "You have joined a moderated voice channel."
        : "Your Talk Power request has been added to the queue.",
    } : null,
    input: isNeedTalkPower && expanded
      ? {
        present: true,
        maxLength: 50,
        placeholder: "Optional Message",
        text: "",
      }
      : null,
    expander: {
      collapsed: !expanded,
      label: expanded ? null : {
        text: isNeedTalkPower ? "Details" : "More",
      },
      chevron: { classList: ["ts-expander-chevron"] },
    },
    actionsHost: expanded ? { classList: ["ts-notification-actions-h"] } : null,
    actions: expanded
      ? isNeedTalkPower
        ? [
          { destructive: true, text: "Cancel" },
          { destructive: false, text: "Request" },
        ]
        : [{ destructive: true, text: "Cancel" }]
      : [],
  };
}

function notificationCenter() {
  return {
    center: { classList: ["ts-notifications-center"] },
    overlay: { classList: ["ts-notifications-overlay"] },
    container: { classList: ["ts-notifications-container"] },
  };
}

function completeEvidence({
  expectedTalkPowerTag = "needTalkPower",
  expectedEvidenceSource = "notification",
  expectedNotificationExpansion = "collapsed",
  notifications = null,
  notificationOverrides = {},
  stateOverrides = {},
  overrides = {},
} = {}) {
  const widget = {
    ...notificationWidget(expectedTalkPowerTag, {
      expanded: expectedNotificationExpansion === "expanded",
    }),
    ...notificationOverrides,
  };
  return {
    expectedTalkPowerTag,
    expectedEvidenceSource,
    expectedNotificationExpansion,
    expectedCopy: EXPECTED_COPY,
    state: {
      expectedTalkPowerTag,
      talkPowerStatusRows: [],
      talkPowerButtons: [],
      talkPowerNotifications: notifications ?? [widget],
      notificationCenter: notificationCenter(),
      ...stateOverrides,
    },
    screenshotRequested: true,
    screenshotCaptured: true,
    screenshotMethod: "cdp",
    failureReasons: [],
    passed: false,
    ...overrides,
  };
}

test("expected Talk Power states and probe options are strictly normalized", () => {
  assert.equal(
    normalizeExpectedTalkPowerTag("needTalkPower"),
    "needTalkPower",
  );
  assert.equal(
    normalizeExpectedTalkPowerTag("requestedTalkPower"),
    "requestedTalkPower",
  );
  assert.equal(normalizeExpectedTalkPowerTag("pending"), null);
  assert.equal(
    normalizeExpectedEvidenceSource("notification"),
    "notification",
  );
  assert.equal(normalizeExpectedEvidenceSource("toast"), "toast");
  assert.equal(
    normalizeExpectedEvidenceSource("notification-toast"),
    "toast",
  );
  assert.equal(normalizeExpectedEvidenceSource("accessory"), "accessory");
  assert.equal(normalizeExpectedEvidenceSource("member"), null);
  assert.equal(normalizeExpectedExpansion("collapsed"), "collapsed");
  assert.equal(normalizeExpectedExpansion("expanded"), "expanded");
  assert.equal(normalizeExpectedExpansion("open"), null);
});

test("notification-center opener clicks the original notification action and waits", async () => {
  const calls = [];
  const center = {
    count: async () => 0,
    first() {
      return this;
    },
    waitFor: async options => calls.push(["center.waitFor", options]),
  };
  const notificationButton = {
    count: async () => 1,
    click: async () => calls.push(["notificationButton.click"]),
  };
  const page = {
    locator(selector) {
      calls.push(["locator", selector]);
      if (selector === ".ts-notifications-center") return center;
      if (selector === "svg[name='notifications']") return { selector };
      return {
        filter({ has }) {
          calls.push(["filter", has.selector]);
          return { first: () => notificationButton };
        },
      };
    },
  };

  const result = await openOriginalNotificationCenter(page);

  assert.equal(result, "opened");
  assert.deepEqual(calls, [
    ["locator", ".ts-notifications-center"],
    ["locator", "div.tsv-bar-item.tsv-action"],
    ["locator", "svg[name='notifications']"],
    ["filter", "svg[name='notifications']"],
    ["notificationButton.click"],
    ["locator", ".ts-notifications-center"],
    ["center.waitFor", { state: "visible" }],
  ]);
});

test("notification-center opener reuses an already visible center", async () => {
  const calls = [];
  const center = {
    count: async () => 1,
    first() {
      return this;
    },
    waitFor: async options => calls.push(["center.waitFor", options]),
  };
  const page = {
    locator(selector) {
      calls.push(["locator", selector]);
      return center;
    },
  };

  const result = await openOriginalNotificationCenter(page);

  assert.equal(result, "already-open");
  assert.deepEqual(calls, [
    ["locator", ".ts-notifications-center"],
    ["center.waitFor", { state: "visible" }],
  ]);
});

test("Talk Power notification lookup honors explicit toast sources", async () => {
  const calls = [];
  const page = {
    evaluate: async (callback, argumentsValue) => {
      calls.push({ callback, argumentsValue });
      return {
        expectedTag: argumentsValue.tag,
        expectedSource: argumentsValue.source,
        matchingCount: 1,
        selected: {
          widgetIndex: 3,
          surface: "toast",
          titleMatchesExpected: true,
          expanded: false,
        },
      };
    },
  };

  const result = await findOriginalTalkPowerNotification(page, {
    expectedTag: "needTalkPower",
    expectedCopy: EXPECTED_COPY,
    expectedSource: "notification-toast",
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].argumentsValue, {
    tag: "needTalkPower",
    titleValues: ["Insufficient Talk Power"],
    source: "toast",
  });
  assert.equal(result.expectedSource, "toast");
  assert.equal(result.selected.widgetIndex, 3);
});

test("notification expansion delegates one indexed CDP click and keeps frames", async () => {
  const calls = [];
  const frames = [
    { phase: "before-click", widget: { rect: { y: 44, height: 26 } } },
    { phase: "sampled", widget: { rect: { y: 44, height: 218 } } },
  ];
  const page = {
    evaluate: async (callback, argumentsValue) => {
      calls.push({ callback, argumentsValue });
      return {
        clicked: true,
        expanded: true,
        failureReason: null,
        frames,
      };
    },
  };

  const result = await expandOriginalTalkPowerNotification(page, {
    widgetIndex: 4,
    sampleAnimation: true,
    sampleDurationMs: 500,
    frameIntervalMs: 10,
    timeoutMs: 1000,
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].argumentsValue, {
    requestedWidgetIndex: 4,
    shouldSampleAnimation: true,
    requestedSampleDurationMs: 500,
    requestedFrameIntervalMs: 10,
    requestedTimeoutMs: 1000,
  });
  assert.equal(result.expanded, true);
  assert.equal(result.frames.length, 2);
});

test("animation validation requires geometry and style fields for each surface", () => {
  const rect = { width: 100, height: 20 };
  const style = { display: "flex" };
  const collapsedFrame = {
    expanded: false,
    widget: {
      rect,
      style,
    },
    expander: {
      rect,
      style,
    },
    chevron: {
      present: true,
      rect,
      style,
    },
    subtitle: { present: false },
    input: { present: false },
    actionsHost: { present: false },
    center: {},
    overlay: {
      rect,
      style,
    },
  };
  const expandedFrame = {
    ...collapsedFrame,
    expanded: true,
    subtitle: {
      present: true,
      rect,
      style,
    },
    input: {
      present: true,
      rect,
      style,
    },
    actionsHost: {
      present: true,
      rect,
      style,
      actions: [{
        present: true,
        rect,
        style,
      }, {
        present: true,
        rect,
        style,
      }],
    },
  };

  assert.deepEqual(
    validateAnimationFrames([collapsedFrame, expandedFrame], {
      requireInput: true,
    }),
    { valid: true, reason: null },
  );

  const missingActions = {
    ...expandedFrame,
    actionsHost: null,
  };
  assert.deepEqual(
    validateAnimationFrames([collapsedFrame, missingActions]),
    {
      valid: false,
      reason: "Talk Power notification animation frame 1 was incomplete",
    },
  );

  const missingInputStyle = {
    ...expandedFrame,
    input: {
      ...expandedFrame.input,
      style: null,
    },
  };
  assert.deepEqual(
    validateAnimationFrames([collapsedFrame, missingInputStyle], {
      requireInput: true,
    }),
    {
      valid: false,
      reason:
        "Talk Power notification animation did not include a measured input",
    },
  );

  const missingActionGeometry = {
    ...expandedFrame,
    actionsHost: {
      ...expandedFrame.actionsHost,
      actions: [{
        present: true,
        rect: null,
        style,
      }],
    },
  };
  assert.deepEqual(
    validateAnimationFrames([collapsedFrame, missingActionGeometry]),
    {
      valid: false,
      reason:
        "Talk Power expanded animation frame 0 was incomplete",
    },
  );
});

test("screenshot capture uses the renderer-compatible default mode first", async () => {
  const calls = [];
  const cdp = {
    send: async (method, params) => {
      calls.push([method, params]);
      return { data: "cG5n" };
    },
  };

  const result = await captureOriginalScreenshot(cdp, 1000);

  assert.equal(result.data, "cG5n");
  assert.equal(result.method, "renderer-default");
  assert.deepEqual(calls, [
    [
      "Page.captureScreenshot",
      { format: "png", optimizeForSpeed: true },
    ],
  ]);
  assert.deepEqual(result.attempts, [{
    name: "renderer-default",
    succeeded: true,
    error: null,
  }]);
});

test("screenshot capture falls back to the surface viewport mode", async () => {
  const calls = [];
  const cdp = {
    send: async (method, params) => {
      calls.push([method, params]);
      if (calls.length === 1) throw new Error("renderer rejected defaults");
      return { data: "ZmFsbGJhY2s=" };
    },
  };

  const result = await captureOriginalScreenshot(cdp, 1000);

  assert.equal(result.method, "surface-viewport");
  assert.equal(result.data, "ZmFsbGJhY2s=");
  assert.deepEqual(result.attempts, [
    {
      name: "renderer-default",
      succeeded: false,
      error: "renderer rejected defaults",
    },
    {
      name: "surface-viewport",
      succeeded: true,
      error: null,
    },
  ]);
});

test("visual gate accepts a collapsed needTalkPower notification", () => {
  const evidence = completeEvidence();

  const result = evaluateProbeEvidence(evidence);

  assert.equal(result.passed, true);
  assert.equal(result.resolvedEvidenceSource, "notification");
  assert.equal(result.expectedTalkPowerTag, "needTalkPower");
  assert.equal(result.talkPowerNotificationCount, 1);
  assert.deepEqual(evidence.failureReasons, []);
});

test("visual gate accepts a collapsed requestedTalkPower notification without an accessory", () => {
  const evidence = completeEvidence({
    expectedTalkPowerTag: "requestedTalkPower",
  });

  const result = evaluateProbeEvidence(evidence);

  assert.equal(result.passed, true);
  assert.equal(result.resolvedEvidenceSource, "notification");
  assert.equal(result.talkPowerStatusCount, 0);
  assert.equal(result.talkPowerButtonCount, 0);
  assert.equal(result.talkPowerNotificationCount, 1);
  assert.deepEqual(evidence.failureReasons, []);
});

test("expanded needTalkPower requires subtitle, 50-character input and ordered actions", () => {
  const complete = completeEvidence({
    expectedNotificationExpansion: "expanded",
  });
  assert.equal(evaluateProbeEvidence(complete).passed, true);

  const incomplete = completeEvidence({
    expectedNotificationExpansion: "expanded",
    notificationOverrides: {
      subtitle: null,
      input: { present: true, maxLength: 51, text: "" },
      actions: [
        { destructive: false, text: "Request" },
        { destructive: true, text: "Cancel" },
      ],
    },
  });
  evaluateProbeEvidence(incomplete);

  assert.equal(incomplete.passed, false);
  assert.ok(
    incomplete.failureReasons.includes(
      "Expanded Talk Power notification subtitle did not match the original locale",
    ),
  );
  assert.ok(
    incomplete.failureReasons.includes(
      "Expanded Talk Power request input did not use 50 characters",
    ),
  );
  assert.ok(
    incomplete.failureReasons.includes(
      "Expanded Talk Power request action order was incorrect",
    ),
  );
});

test("expanded requestedTalkPower requires one destructive Cancel action", () => {
  const complete = completeEvidence({
    expectedTalkPowerTag: "requestedTalkPower",
    expectedNotificationExpansion: "expanded",
  });
  assert.equal(evaluateProbeEvidence(complete).passed, true);

  const incomplete = completeEvidence({
    expectedTalkPowerTag: "requestedTalkPower",
    expectedNotificationExpansion: "expanded",
    notificationOverrides: {
      actions: [{ destructive: false, text: "Cancel" }],
    },
  });
  evaluateProbeEvidence(incomplete);

  assert.equal(incomplete.passed, false);
  assert.ok(
    incomplete.failureReasons.includes(
      "Expanded pending Talk Power Cancel action was not destructive",
    ),
  );
});

test("collapsed Talk Power notifications reject hidden body content", () => {
  const evidence = completeEvidence({
    notificationOverrides: {
      subtitle: { text: "Unexpected subtitle" },
      input: { present: true, maxLength: 50, text: "" },
      actionsHost: { classList: ["ts-notification-actions-h"] },
      actions: [{ destructive: true, text: "Cancel" }],
    },
  });

  evaluateProbeEvidence(evidence);

  assert.equal(evidence.passed, false);
  assert.ok(
    evidence.failureReasons.includes(
      "Collapsed Talk Power notification unexpectedly contained a subtitle",
    ),
  );
  assert.ok(
    evidence.failureReasons.includes(
      "Collapsed Talk Power notification unexpectedly contained an input",
    ),
  );
  assert.ok(
    evidence.failureReasons.includes(
      "Collapsed Talk Power notification unexpectedly contained actions",
    ),
  );
});

test("Talk Power widgets require the original center, icon and plain classes", () => {
  const evidence = completeEvidence({
    notificationOverrides: {
      withinNotificationCenter: false,
      icon: null,
      notification: { classList: ["ts-notification"] },
      widget: {
        classList: ["ts-notification-widget", "ts-notification-widget-info"],
      },
    },
  });

  evaluateProbeEvidence(evidence);

  assert.equal(evidence.passed, false);
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification was outside the original notification center",
    ),
  );
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification was not the original plain notification type",
    ),
  );
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification widget was not the original plain widget",
    ),
  );
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification icon was missing",
    ),
  );
});

test("toast evidence accepts an overlay notification outside the center", () => {
  const evidence = completeEvidence({
    expectedEvidenceSource: "toast",
    notificationOverrides: {
      withinNotificationCenter: false,
      withinNotificationsOverlay: true,
      notificationSurface: "toast",
    },
  });

  const result = evaluateProbeEvidence(evidence);

  assert.equal(result.passed, true);
  assert.equal(result.resolvedEvidenceSource, "toast");
  assert.deepEqual(evidence.failureReasons, []);
});

test("toast evidence still requires the original notifications overlay", () => {
  const evidence = completeEvidence({
    expectedEvidenceSource: "toast",
    notificationOverrides: {
      withinNotificationCenter: false,
      withinNotificationsOverlay: false,
      notificationSurface: "unknown",
    },
  });

  evaluateProbeEvidence(evidence);

  assert.equal(evidence.passed, false);
  assert.ok(
    evidence.failureReasons.includes("No matching Talk Power toast was present"),
  );
});

test("Talk Power Expander labels must match the original locale", () => {
  const evidence = completeEvidence({
    notificationOverrides: {
      expander: {
        collapsed: true,
        label: { text: "More" },
        chevron: { classList: ["ts-expander-chevron"] },
      },
    },
  });

  evaluateProbeEvidence(evidence);

  assert.equal(evidence.passed, false);
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification expander label did not match the original locale",
    ),
  );
});

test("requestedTalkPower can use the member accessory evidence source", () => {
  const evidence = completeEvidence({
    expectedTalkPowerTag: "requestedTalkPower",
    expectedEvidenceSource: "accessory",
    notifications: [],
    stateOverrides: {
      talkPowerStatusRows: [{
        text: "Requested Talk Power",
        iconName: "phonetic-available",
      }],
      talkPowerButtons: [{ tagName: "DIV" }],
    },
  });

  const result = evaluateProbeEvidence(evidence);

  assert.equal(result.passed, true);
  assert.equal(result.resolvedEvidenceSource, "accessory");
  assert.equal(result.talkPowerStatusCount, 1);
  assert.equal(result.talkPowerButtonCount, 1);
});

test("visual gate rejects expected-state and expansion mismatches", () => {
  const wrongState = completeEvidence({
    expectedTalkPowerTag: "requestedTalkPower",
    notificationOverrides: { tag: "needTalkPower" },
  });
  evaluateProbeEvidence(wrongState);
  assert.equal(wrongState.passed, false);
  assert.ok(
    wrongState.failureReasons.includes(
      "Talk Power notification title did not match --expect",
    ),
  );

  const wrongExpansion = completeEvidence({
    expectedNotificationExpansion: "expanded",
    notificationOverrides: {
      widget: { classList: ["ts-notification-widget"] },
      expander: {
        collapsed: true,
        chevron: { classList: ["ts-expander-chevron"] },
      },
    },
  });
  evaluateProbeEvidence(wrongExpansion);
  assert.equal(wrongExpansion.passed, false);
  assert.ok(
    wrongExpansion.failureReasons.includes(
      "Talk Power notification was expected to be expanded",
    ),
  );
});

test("visual gate rejects missing Expander and missing screenshot evidence", () => {
  const evidence = completeEvidence({
    notificationOverrides: { expander: null },
    overrides: { screenshotCaptured: false },
  });

  evaluateProbeEvidence(evidence);

  assert.equal(evidence.passed, false);
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification expander was missing",
    ),
  );
  assert.ok(
    evidence.failureReasons.includes(
      "Original-client screenshot capture failed",
    ),
  );
});

test("visual gate rejects failed expansion and insufficient animation frames", () => {
  const evidence = completeEvidence({
    overrides: {
      expandNotificationRequested: true,
      expandNotificationSucceeded: false,
      animationSampleRequested: true,
      animationFrames: [{ phase: "before-click" }],
    },
  });

  evaluateProbeEvidence(evidence);

  assert.equal(evidence.passed, false);
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification expansion request failed",
    ),
  );
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification animation sampling did not capture enough frames",
    ),
  );
});

test("visual gate rejects an already-expanded widget as animation evidence", () => {
  const evidence = completeEvidence({
    expectedNotificationExpansion: "expanded",
    overrides: {
      expandNotificationRequested: true,
      expandNotificationSucceeded: false,
      notificationExpansionResult: {
        clicked: false,
        expanded: true,
        failureReason: null,
        frames: [],
      },
      animationSampleRequested: true,
      animationFrames: [
        { phase: "before-click", expanded: true },
        { phase: "already-expanded", expanded: true },
      ],
    },
  });

  evaluateProbeEvidence(evidence);

  assert.equal(evidence.passed, false);
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification expansion did not click a collapsed widget",
    ),
  );
  assert.ok(
    evidence.failureReasons.includes(
      "Talk Power notification animation did not transition from collapsed to expanded",
    ),
  );
});

test("native screenshot fallback must contain a PNG signature", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ts-talk-power-png-"));
  const validPath = join(directory, "native.png");
  const invalidPath = join(directory, "native.bin");

  try {
    await writeFile(
      validPath,
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    await writeFile(invalidPath, "not a png");

    assert.deepEqual(
      await inspectPngScreenshot(validPath),
      { valid: true, bytes: 8 },
    );
    assert.deepEqual(
      await inspectPngScreenshot(invalidPath),
      { valid: false, error: "Screenshot was not a PNG file" },
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("probe exceptions are persisted as failed evidence", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ts-talk-power-gate-"));
  const evidencePath = join(directory, "probe.json");
  const evidence = completeEvidence({
    overrides: {
      state: null,
      screenshotCaptured: false,
      probeError: {
        message: "CDP connection failed",
        stack: "Error: CDP connection failed",
      },
    },
  });

  try {
    await writeProbeEvidence(evidencePath, evidence);
    const written = JSON.parse(await readFile(evidencePath, "utf8"));

    assert.equal(written.passed, false);
    assert.equal(written.probeError.message, "CDP connection failed");
    assert.ok(
      written.failureReasons.includes(
        "Original-client DOM probe did not complete",
      ),
    );
    assert.ok(
      written.failureReasons.includes(
        "Original-client screenshot capture failed",
      ),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
