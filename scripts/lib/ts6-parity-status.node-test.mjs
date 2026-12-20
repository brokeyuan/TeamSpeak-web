import assert from "node:assert/strict";
import test from "node:test";

import {
  buildComponentParityFields,
  buildNativeParityFields,
  canonicalComponentId,
  canonicalNativeApiId,
  componentSourceRecordType,
  finalizeParityRows,
  inferComponentPlatformScope,
  inferNativePlatformScope,
  parseVerificationRef,
  summarizeParityRows,
  targetAdaptationForScope,
  verificationRefFromEvidence,
  verificationRefsAreReadable,
} from "./ts6-parity-status.mjs";

const readable = (reference) => reference.startsWith("readable/");

function componentRow({
  name = "ts-example",
  canonicalId = canonicalComponentId(name),
  sourceType = "component_definition",
  platformScope = "browser_replaceable",
  status = "部分对应",
  verificationRef = "implementation_reference:readable/example.js:1",
} = {}) {
  return {
    "原版名称": name,
    "记录类型": "组件定义",
    "状态": status,
    canonical_component_id: canonicalId,
    source_record_type: sourceType,
    platform_scope: platformScope,
    evidence_tier: "unresolved",
    verification_ref: verificationRef,
  };
}

test("component IDs remain stable across punctuation and case aliases", () => {
  assert.equal(
    canonicalComponentId("TSRecordingRuler"),
    canonicalComponentId("ts-recording-ruler"),
  );
  assert.equal(canonicalComponentId("ts-client-volume"), "component:tsclientvolume");
  assert.match(canonicalComponentId("[]"), /^component:symbol-[a-f0-9]{12}$/);
  assert.equal(canonicalNativeApiId("requestServerConnectionInfo"), "native:requestServerConnectionInfo");
});

test("source record types use machine-readable stable names", () => {
  assert.equal(componentSourceRecordType("组件定义"), "component_definition");
  assert.equal(componentSourceRecordType("组件注册名"), "component_registration");
  assert.equal(componentSourceRecordType("非组件 name 值"), "transition_name");
  assert.equal(componentSourceRecordType("真实调用"), "render_call");
  assert.equal(componentSourceRecordType("unknown"), "unknown_component_record");
});

test("definition, registration and render-call records share one canonical component ID", () => {
  const base = {
    "原版名称": "TSRecordingRuler",
    状态: "部分对应",
    说明: "部分实现。",
    网页代码入口或缺口证据: "public/js/recording-workspace.js:305",
  };
  const records = ["组件定义", "组件注册名", "真实调用"].map((recordType) =>
    buildComponentParityFields({
      ...base,
      记录类型: recordType,
    }),
  );
  assert.deepEqual(
    records.map((record) => record.canonical_component_id),
    Array(3).fill("component:tsrecordingruler"),
  );
  assert.deepEqual(
    records.map((record) => record.source_record_type),
    ["component_definition", "component_registration", "render_call"],
  );
});

test("platform scope classification is deterministic and conservative", () => {
  assert.equal(
    inferComponentPlatformScope({
      name: "AnchoredVirtualList",
      sourceRecordType: "component_registration",
      status: "内部基础设施",
    }),
    "infrastructure",
  );
  assert.equal(
    inferComponentPlatformScope({
      name: "ts-screenshare-stream",
      sourceRecordType: "component_definition",
    }),
    "desktop_only",
  );
  assert.equal(
    inferComponentPlatformScope({
      name: "account-settings",
      sourceRecordType: "component_definition",
    }),
    "account_service",
  );
  assert.equal(
    inferNativePlatformScope({ name: "getIdentity", group: "原生运行时与辅助能力" }),
    "infrastructure",
  );
  assert.match(targetAdaptationForScope("browser_replaceable"), /浏览器原生能力/);
});

test("verification refs preserve explicit labels and mark plain code evidence", () => {
  assert.equal(
    verificationRefFromEvidence(
      "behavior_verified:tests/behaviour.mjs:1; public/js/example.js:2; ui_verified:artifacts/ui.json",
    ),
    "behavior_verified:tests/behaviour.mjs:1; implementation_reference:public/js/example.js:2; ui_verified:artifacts/ui.json",
  );
  assert.deepEqual(parseVerificationRef("behavior_verified:test.mjs:1")[0], {
    label: "behavior_verified",
    reference: "test.mjs:1",
  });
  assert.equal(
    verificationRefsAreReadable(
      "behavior_verified:readable/behaviour.mjs:1; ui_verified:readable/ui.json",
      readable,
    ),
    true,
  );
  assert.equal(
    verificationRefsAreReadable(
      "behavior_verified:missing/behaviour.mjs:1",
      readable,
    ),
    false,
  );
});

test("strict evidence may be aggregated only across the same canonical component", () => {
  const canonicalId = canonicalComponentId("ts-example");
  const rows = [
    componentRow({
      canonicalId,
      sourceType: "component_definition",
      verificationRef: "behavior_verified:readable/behaviour.mjs:1",
    }),
    componentRow({
      name: "TSExample",
      canonicalId,
      sourceType: "component_registration",
      verificationRef:
        "ui_verified:readable/ui.json; visual_verified:readable/visual.json",
    }),
  ];
  const result = finalizeParityRows(rows, { isReadable: readable, kind: "component" });
  assert.deepEqual(result.map((row) => row.evidence_tier), ["strict", "strict"]);
});

test("strict evidence does not cross canonical component boundaries", () => {
  const rows = [
    componentRow({
      canonicalId: canonicalComponentId("ts-first"),
      verificationRef: "behavior_verified:readable/behaviour.mjs:1",
    }),
    componentRow({
      canonicalId: canonicalComponentId("ts-second"),
      sourceType: "component_registration",
      verificationRef:
        "ui_verified:readable/ui.json; visual_verified:readable/visual.json",
    }),
  ];
  const result = finalizeParityRows(rows, { isReadable: readable, kind: "component" });
  assert.ok(result.every((row) => row.evidence_tier === "partial_evidence"));
});

test("missing or unreadable evidence never becomes strict", () => {
  const canonicalId = canonicalComponentId("ts-example");
  const rows = [
    componentRow({
      canonicalId,
      verificationRef: "behavior_verified:readable/behaviour.mjs:1",
    }),
    componentRow({
      canonicalId,
      sourceType: "component_registration",
      verificationRef: "ui_verified:readable/ui.json",
    }),
    componentRow({
      canonicalId,
      sourceType: "component_registration",
      verificationRef: "visual_verified:missing/visual.json",
    }),
  ];
  const result = finalizeParityRows(rows, { isReadable: readable, kind: "component" });
  assert.ok(result.every((row) => row.evidence_tier !== "strict"));
  assert.equal(result[2].evidence_tier, "unresolved_evidence");
});

test("infrastructure, transition names, dynamic aliases and calls are excluded from strict", () => {
  const rows = [
    componentRow({
      canonicalId: canonicalComponentId("infra"),
      platformScope: "infrastructure",
      verificationRef:
        "behavior_verified:readable/behaviour.mjs:1; ui_verified:readable/ui.json; visual_verified:readable/visual.json",
    }),
    componentRow({
      canonicalId: canonicalComponentId("transition"),
      sourceType: "transition_name",
      verificationRef:
        "behavior_verified:readable/behaviour.mjs:1; ui_verified:readable/ui.json; visual_verified:readable/visual.json",
    }),
    componentRow({
      canonicalId: canonicalComponentId("dynamic"),
      sourceType: "chat_event_alias",
      verificationRef:
        "behavior_verified:readable/behaviour.mjs:1; ui_verified:readable/ui.json; visual_verified:readable/visual.json",
    }),
    componentRow({
      canonicalId: canonicalComponentId("call"),
      sourceType: "render_call",
      verificationRef:
        "behavior_verified:readable/behaviour.mjs:1; ui_verified:readable/ui.json; visual_verified:readable/visual.json",
    }),
  ];
  const result = finalizeParityRows(rows, { isReadable: readable, kind: "component" });
  assert.deepEqual(result.map((row) => row.evidence_tier), [
    "excluded_infrastructure",
    "excluded_transition_name",
    "excluded_dynamic_alias",
    "excluded_render_call",
  ]);
});

test("native API rows remain outside the component strict set", () => {
  const result = finalizeParityRows(
    [{
      "原版 tsclient_internal 成员": "audioTest",
      "网桥和网页对应状态": "部分对应",
      canonical_component_id: canonicalNativeApiId("audioTest"),
      source_record_type: "native_api_member",
      platform_scope: "browser_replaceable",
      evidence_tier: "unresolved",
      verification_ref:
        "behavior_verified:readable/behaviour.mjs:1; ui_verified:readable/ui.json; visual_verified:readable/visual.json",
    }],
    { isReadable: readable, kind: "native_api" },
  );
  assert.equal(result[0].evidence_tier, "excluded_native_api");
});

test("row builders retain compatibility fields while adding audit fields", () => {
  const componentFields = buildComponentParityFields({
    "记录类型": "组件定义",
    "原版名称": "ts-video-settings",
    状态: "部分对应",
    说明: "设置页已实现，通话能力仍待验证。",
    网页代码入口或缺口证据: "public/js/video-settings.js:146",
  });
  assert.equal(componentFields.canonical_component_id, "component:tsvideosettings");
  assert.equal(componentFields.source_record_type, "component_definition");
  assert.equal(componentFields.platform_scope, "browser_replaceable");
  assert.match(componentFields.verification_ref, /^implementation_reference:/);
  assert.match(componentFields.remaining_gap, /通话能力/);

  const nativeFields = buildNativeParityFields({
    "原版 tsclient_internal 成员": "audioTest",
    组: "录音与音频测试",
    "网桥和网页对应状态": "部分对应",
    说明: "网页已有麦克风测试，原版流程仍有差异。",
    "对应代码或缺口证据": "public/js/settings.js:2843",
  });
  assert.equal(nativeFields.canonical_component_id, "native:audioTest");
  assert.equal(nativeFields.platform_scope, "browser_replaceable");
});

test("summary keeps source-row denominator separate from strict coverage", () => {
  const rows = finalizeParityRows(
    [
      componentRow(),
      componentRow({
        canonicalId: canonicalComponentId("ts-call"),
        sourceType: "render_call",
        platformScope: "unknown",
        status: "缺失",
        verificationRef: "implementation_reference:readable/call.js:1",
      }),
    ],
    { isReadable: readable, kind: "component" },
  );
  const summary = summarizeParityRows(rows, { kind: "component" });
  assert.equal(summary.sourceRows, 2);
  assert.equal(summary.canonicalIds, 2);
  assert.equal(summary.broadMappedRows, 1);
  assert.equal(summary.strictRows, 0);
  assert.equal(summary.excludedStrictRows.render_call, 1);
});
