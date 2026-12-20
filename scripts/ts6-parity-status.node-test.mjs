import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  canonicalComponentId,
  canonicalNativeApiId,
  finalizeParityRows,
  parseVisualVerificationEvidence,
  summarizeParityRows,
  verificationRefsAreReadable,
} from "./lib/ts6-parity-status.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readable = (reference) => reference.startsWith("readable/");

function strictVisualReference(overrides = {}) {
  const values = {
    passed: "true",
    threshold: "99.5%",
    theme: "dark",
    viewport: "1280x800",
    dpr: "1",
    differentPixels: "0",
    totalPixels: "1024000",
    screenshotSha256: "a".repeat(64),
    ...overrides,
  };
  const parameters = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) {
      parameters.set(name, value);
    }
  }
  return `readable/visual-evidence.json?${parameters}`;
}

const visualEvidence = `visual_verified:${strictVisualReference()}`;

function componentRow({
  name,
  sourceType = "component_definition",
  platformScope = "browser_replaceable",
  verificationRef = "implementation_reference:readable/component.js:1",
}) {
  return {
    "原版名称": name,
    "记录类型": sourceType === "component_registration" ? "组件注册名" : "组件定义",
    状态: "部分对应",
    canonical_component_id: canonicalComponentId(name),
    source_record_type: sourceType,
    platform_scope: platformScope,
    evidence_tier: "unresolved",
    verification_ref: verificationRef,
  };
}

function nativeRow({
  name = "requestServerConnectionInfo",
  platformScope = "browser_replaceable",
  verificationRef,
  status = "部分对应",
} = {}) {
  return {
    "原版 tsclient_internal 成员": name,
    "网桥和网页对应状态": status,
    canonical_component_id: canonicalNativeApiId(name),
    source_record_type: "native_api_member",
    platform_scope: platformScope,
    evidence_tier: "unresolved",
    verification_ref: verificationRef,
  };
}

function sha256File(file) {
  return createHash("sha256")
    .update(fs.readFileSync(file))
    .digest("hex")
    .toUpperCase();
}

test("legacy visual verification parsing remains available outside the production gate", () => {
  assert.deepEqual(parseVisualVerificationEvidence("readable/visual.json?threshold=99.5%25&passed=true"), {
    reference: "readable/visual.json",
    threshold: 0.995,
    passed: true,
  });
  assert.equal(
    parseVisualVerificationEvidence("readable/visual.json?threshold=0.995&passed=false"),
    null,
  );
  assert.equal(parseVisualVerificationEvidence("readable/visual.json"), null);
  assert.equal(
    verificationRefsAreReadable(
      "visual_verified:readable/visual.json?threshold=0.995&passed=true",
      readable,
      { requireVisualThreshold: true },
    ),
    false,
  );
  assert.equal(
    verificationRefsAreReadable(
      "visual_verified:readable/visual.json",
      readable,
      { requireVisualThreshold: true },
    ),
    false,
  );
});

test("strict visual verification requires complete, internally consistent evidence", () => {
  const parsed = parseVisualVerificationEvidence(
    strictVisualReference(),
    { requireStructured: true },
  );
  assert.deepEqual(parsed, {
    reference: "readable/visual-evidence.json",
    threshold: 0.995,
    passed: true,
    theme: "dark",
    viewport: {
      width: 1280,
      height: 800,
      dpr: 1,
    },
    diff: {
      differentPixels: 0,
      totalPixels: 1_024_000,
      matchRatio: 1,
    },
    screenshotSha256: "a".repeat(64),
  });
  assert.equal(
    verificationRefsAreReadable(
      `visual_verified:${strictVisualReference()}`,
      readable,
      { requireVisualThreshold: true },
    ),
    true,
  );
});

test("strict visual verification rejects weak thresholds, ordinary pages and missing metadata", () => {
  const strict = (reference) =>
    parseVisualVerificationEvidence(reference, { requireStructured: true });
  const reject = [
    strictVisualReference({ passed: "false" }),
    strictVisualReference({ threshold: "0" }),
    strictVisualReference({ threshold: "0%" }),
    strictVisualReference({ threshold: "98%" }),
    strictVisualReference({ theme: undefined }),
    strictVisualReference({ theme: "auto" }),
    strictVisualReference({ viewport: undefined }),
    strictVisualReference({ viewport: "1280by800" }),
    strictVisualReference({ dpr: undefined }),
    strictVisualReference({ differentPixels: undefined }),
    strictVisualReference({ totalPixels: undefined }),
    strictVisualReference({ screenshotSha256: undefined }),
    strictVisualReference({ screenshotSha256: "not-a-hash" }),
    strictVisualReference({ totalPixels: "1023999" }),
    strictVisualReference({ differentPixels: "6000", threshold: "99.5%" }),
    `readable/index.html?${new URLSearchParams({
      passed: "true",
      threshold: "99.5%",
      theme: "dark",
      viewport: "1280x800",
      dpr: "1",
      differentPixels: "0",
      totalPixels: "1024000",
      screenshotSha256: "a".repeat(64),
    })}`,
  ];
  for (const reference of reject) {
    assert.equal(strict(reference), null, reference);
  }
});

test("native API rows use source type and scope instead of unconditional exclusion", () => {
  const refs =
    "behavior_verified:readable/behaviour.mjs:1; " +
    "ui_verified:readable/ui.json; " +
    visualEvidence;
  const result = finalizeParityRows(
    [
      nativeRow({ name: "joinVoice", verificationRef: refs }),
      nativeRow({
        name: "desktopCapture",
        platformScope: "desktop_only",
        verificationRef: refs,
      }),
      nativeRow({
        name: "getIdentity",
        platformScope: "infrastructure",
        verificationRef: refs,
      }),
    ],
    {
      isReadable: readable,
      kind: "native_api",
      evaluateNativeApi: true,
      requireVisualThreshold: true,
    },
  );
  assert.deepEqual(
    result.map((row) => row.evidence_tier),
    ["strict", "strict", "excluded_infrastructure"],
  );
});

test("summary reports canonical total, evaluable denominator and strict ratio", () => {
  const rows = finalizeParityRows(
    [
      componentRow({
        name: "ts-eligible",
        verificationRef: "implementation_reference:readable/eligible.js:1",
      }),
      componentRow({
        name: "ts-infrastructure",
        platformScope: "infrastructure",
        verificationRef: "implementation_reference:readable/infrastructure.js:1",
      }),
    ],
    {
      isReadable: readable,
      kind: "component",
      requireVisualThreshold: true,
    },
  );
  const summary = summarizeParityRows(rows, { kind: "component" });
  assert.equal(summary.canonicalIds, 2);
  assert.equal(summary.canonicalEvaluableIds, 1);
  assert.equal(summary.canonicalExcludedIds, 1);
  assert.equal(summary.strictCanonicalIds, 0);
  assert.equal(summary.strictCoveragePercent, 0);
});

test("generator JSON records input CSV hashes and recomputable canonical denominators", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/generate-ts6-parity-inventory.mjs"],
    {
      cwd: root,
      encoding: "utf8",
      timeout: 240_000,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    },
  );
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, String(result.stderr || result.stdout).trim());
  const report = JSON.parse(result.stdout);
  const componentsFile = report.components;
  const nativeApiFile = report.nativeApi;

  assert.equal(report.inputCsvSha256.components, sha256File(componentsFile));
  assert.equal(report.inputCsvSha256.nativeApi, sha256File(nativeApiFile));
  assert.equal(report.canonicalParity.components.canonicalIds, 413);
  assert.equal(report.canonicalParity.components.canonicalEvaluableIds, 331);
  assert.equal(report.canonicalParity.components.canonicalExcludedIds, 82);
  assert.equal(report.canonicalParity.nativeApi.canonicalIds, 338);
  assert.equal(report.canonicalParity.nativeApi.canonicalEvaluableIds, 308);
  assert.equal(report.canonicalParity.nativeApi.canonicalExcludedIds, 30);
});
