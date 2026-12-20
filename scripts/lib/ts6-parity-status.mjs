import { createHash } from "node:crypto";

const COMPONENT_SOURCE_RECORD_TYPES = Object.freeze({
  "组件定义": "component_definition",
  "组件注册名": "component_registration",
  "组件级全局注册": "global_component_registration",
  "动态 components 配置": "dynamic_components_config",
  "聊天事件动态别名": "chat_event_alias",
  "运行时组件选择": "runtime_component_selection",
  "非组件 name 值": "transition_name",
  "真实调用": "render_call",
  "待复核真实调用": "unresolved_render_call",
});

const VERIFICATION_LABELS = new Set([
  "behavior_verified",
  "ui_verified",
  "visual_verified",
  "implementation_reference",
]);

const STRICT_VERIFICATION_LABELS = Object.freeze([
  "behavior_verified",
  "ui_verified",
  "visual_verified",
]);

const BROAD_MAPPED_STATUSES = new Set([
  "已有对应",
  "已有核心对应",
  "部分对应",
  "部分接入",
  "结构替代",
]);

const MISSING_STATUSES = new Set([
  "缺失",
  "待复核",
]);

const STRICT_COMPONENT_SOURCE_TYPES = new Set([
  "component_definition",
  "component_registration",
]);

const STRICT_NATIVE_SOURCE_TYPES = new Set([
  "native_api_member",
]);

const STRICT_VISUAL_MINIMUM_MATCH_RATIO = 0.99;
const STRICT_VISUAL_THEMES = new Set([
  "dark",
  "light",
]);
const STRICT_VISUAL_PARAMETERS = new Set([
  "passed",
  "threshold",
  "theme",
  "viewport",
  "dpr",
  "differentPixels",
  "totalPixels",
  "screenshotSha256",
]);

const EXCLUDED_STRICT_SOURCE_TYPES = Object.freeze({
  global_component_registration: "infrastructure",
  dynamic_components_config: "dynamic_alias",
  chat_event_alias: "dynamic_alias",
  runtime_component_selection: "dynamic_alias",
  transition_name: "transition_name",
  render_call: "render_call",
  unresolved_render_call: "render_call",
});

const TARGET_ADAPTATIONS = Object.freeze({
  browser_replaceable:
    "使用浏览器原生能力实现，并保持原版 TS6 可见布局、状态、动效和反馈一致。",
  desktop_only:
    "仅在浏览器有等价能力时通过 Web Audio、WebRTC 或服务端网桥实现；否则明确标为不适用。",
  account_service:
    "由网页账户服务或现有后端承载账户语义，并保持原版可见交互；不得把桌面私有服务当作浏览器依赖。",
  infrastructure:
    "不复刻源码内部依赖和框架基础设施，只核对用户可见结果及必要协议行为。",
  unknown:
    "先补平台范围分类，再进入严格功能门禁。",
});

function requiredText(value, label) {
  const text = String(value ?? "").trim();
  if (!text) {
    throw new Error(`${label} must be a non-empty string`);
  }
  return text;
}

function countValues(values) {
  const counts = new Map();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return Object.fromEntries([...counts].sort(([left], [right]) => left.localeCompare(right)));
}

function statusDistributionLabel(value) {
  return String(value ?? "").trim() || "待分类";
}

export function normalizedComponentName(name) {
  const text = requiredText(name, "Component name");
  const normalized = text.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
  if (!normalized) {
    const digest = createHash("sha256").update(text).digest("hex").slice(0, 12);
    return `symbol-${digest}`;
  }
  return normalized;
}

export function canonicalComponentId(name) {
  return `component:${normalizedComponentName(name)}`;
}

export function canonicalNativeApiId(name) {
  return `native:${requiredText(name, "Native API member")}`;
}

export function componentSourceRecordType(recordType) {
  return COMPONENT_SOURCE_RECORD_TYPES[String(recordType ?? "").trim()] ?? "unknown_component_record";
}

export function inferComponentPlatformScope({
  name,
  sourceRecordType,
  status = "",
} = {}) {
  const normalizedName = String(name ?? "");
  const normalizedStatus = String(status ?? "");
  if (
    normalizedStatus.includes("内部基础设施") ||
    sourceRecordType === "global_component_registration"
  ) {
    return "infrastructure";
  }
  if (
    sourceRecordType === "transition_name" ||
    sourceRecordType === "dynamic_components_config" ||
    sourceRecordType === "chat_event_alias" ||
    sourceRecordType === "runtime_component_selection" ||
    sourceRecordType === "unknown_component_record"
  ) {
    return "unknown";
  }
  if (/(?:screenshare|screen-share|capture|overlay|hotkey|updater|tray|windowcontrols)/i.test(normalizedName)) {
    return "desktop_only";
  }
  if (/(?:account|myteamspeak|subscription|login|billing)/i.test(normalizedName)) {
    return "account_service";
  }
  if (sourceRecordType === "render_call" || sourceRecordType === "unresolved_render_call") {
    return "unknown";
  }
  return "browser_replaceable";
}

export function inferNativePlatformScope({ name, group = "" } = {}) {
  const normalizedName = String(name ?? "");
  const normalizedGroup = String(group ?? "");
  if (/^本地配置$|^原版资源$|^原生服务控制$|^原生运行时与辅助能力$/.test(normalizedGroup)) {
    return "infrastructure";
  }
  if (/^桌面与系统$|^系统快捷键$/.test(normalizedGroup)) {
    return "desktop_only";
  }
  if (/^账户与社交$|^Matrix\/Homebase 会话$/.test(normalizedGroup)) {
    return "account_service";
  }
  if (/(?:screen|stream|overlay|capture|window|tray|hotkey|update)/i.test(normalizedName)) {
    return "desktop_only";
  }
  if (normalizedGroup) {
    return "browser_replaceable";
  }
  return "unknown";
}

export function targetAdaptationForScope(platformScope) {
  return TARGET_ADAPTATIONS[platformScope] ?? TARGET_ADAPTATIONS.unknown;
}

export function remainingGap(status, description) {
  const gap = String(description ?? "").trim();
  if (gap) {
    return gap;
  }
  return `状态为 ${String(status ?? "").trim() || "待分类"}，尚无剩余缺口说明。`;
}

export function verificationRefFromEvidence(evidence) {
  const references = String(evidence ?? "")
    .split(/;\s*/)
    .map((reference) => reference.trim())
    .filter(Boolean);
  const normalized = references.map((reference) =>
    /^(?:behavior_verified|ui_verified|visual_verified|implementation_reference):/.test(reference)
      ? reference
      : `implementation_reference:${reference}`,
  );
  return [...new Set(normalized)].join("; ");
}

export function parseVerificationRef(value) {
  return String(value ?? "")
    .split(/;\s*/)
    .map((reference) => reference.trim())
    .filter(Boolean)
    .map((reference) => {
      const match = /^([a-z_]+):(.+)$/.exec(reference);
      if (!match || !VERIFICATION_LABELS.has(match[1]) || !match[2].trim()) {
        return null;
      }
      return {
        label: match[1],
        reference: match[2].trim(),
      };
    });
}

function parseVisualVerificationReference(value) {
  const reference = requiredText(value, "Visual verification reference");
  const queryIndex = reference.lastIndexOf("?");
  if (queryIndex <= 0 || queryIndex === reference.length - 1) {
    return null;
  }
  return {
    evidenceReference: reference.slice(0, queryIndex).trim(),
    parameters: new URLSearchParams(reference.slice(queryIndex + 1)),
  };
}

function parseVisualThreshold(value) {
  const thresholdText = String(value ?? "").trim();
  const thresholdMatch = /^(\d+(?:\.\d+)?)(%)?$/.exec(thresholdText);
  if (!thresholdMatch) {
    return null;
  }
  const rawThreshold = Number.parseFloat(thresholdMatch[1]);
  const threshold = thresholdMatch[2] ? rawThreshold / 100 : rawThreshold;
  return Number.isFinite(threshold) && threshold > 0 && threshold <= 1
    ? threshold
    : null;
}

function singleVisualParameter(parameters, name) {
  const values = parameters.getAll(name);
  return values.length === 1 ? values[0].trim() : null;
}

function strictVisualVerificationEvidence(evidenceReference, parameters) {
  for (const name of parameters.keys()) {
    if (!STRICT_VISUAL_PARAMETERS.has(name)) {
      return null;
    }
  }
  if (!/\.json$/i.test(evidenceReference) || /(?:^|\/)index\.html$/i.test(evidenceReference)) {
    return null;
  }

  const passedText = singleVisualParameter(parameters, "passed")?.toLowerCase();
  const threshold = parseVisualThreshold(singleVisualParameter(parameters, "threshold"));
  const theme = singleVisualParameter(parameters, "theme")?.toLowerCase();
  const viewportText = singleVisualParameter(parameters, "viewport");
  const dprText = singleVisualParameter(parameters, "dpr");
  const differentPixelsText = singleVisualParameter(parameters, "differentPixels");
  const totalPixelsText = singleVisualParameter(parameters, "totalPixels");
  const screenshotSha256 = singleVisualParameter(parameters, "screenshotSha256");
  const viewportMatch = /^(\d+)x(\d+)$/.exec(viewportText ?? "");
  const dpr = /^\d+(?:\.\d+)?$/.test(dprText ?? "")
    ? Number.parseFloat(dprText)
    : Number.NaN;
  const differentPixels = /^\d+$/.test(differentPixelsText ?? "")
    ? Number.parseInt(differentPixelsText, 10)
    : Number.NaN;
  const totalPixels = /^\d+$/.test(totalPixelsText ?? "")
    ? Number.parseInt(totalPixelsText, 10)
    : Number.NaN;
  const width = viewportMatch ? Number.parseInt(viewportMatch[1], 10) : Number.NaN;
  const height = viewportMatch ? Number.parseInt(viewportMatch[2], 10) : Number.NaN;
  const expectedPixels = Math.round(width * dpr) * Math.round(height * dpr);
  const measuredMatchRatio = differentPixels >= 0 && totalPixels > 0
    ? 1 - (differentPixels / totalPixels)
    : Number.NaN;

  if (
    passedText !== "true" ||
    threshold === null ||
    threshold < STRICT_VISUAL_MINIMUM_MATCH_RATIO ||
    !STRICT_VISUAL_THEMES.has(theme ?? "") ||
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 320 ||
    height < 200 ||
    width > 10_000 ||
    height > 10_000 ||
    !Number.isFinite(dpr) ||
    dpr < 0.5 ||
    dpr > 4 ||
    !Number.isSafeInteger(differentPixels) ||
    !Number.isSafeInteger(totalPixels) ||
    totalPixels !== expectedPixels ||
    differentPixels > totalPixels ||
    measuredMatchRatio < threshold ||
    !/^[a-f0-9]{64}$/i.test(screenshotSha256 ?? "")
  ) {
    return null;
  }

  return {
    reference: evidenceReference,
    threshold,
    passed: true,
    theme,
    viewport: {
      width,
      height,
      dpr,
    },
    diff: {
      differentPixels,
      totalPixels,
      matchRatio: measuredMatchRatio,
    },
    screenshotSha256: screenshotSha256.toLowerCase(),
  };
}

export function parseVisualVerificationEvidence(
  value,
  { requireStructured = false } = {},
) {
  const parsedReference = parseVisualVerificationReference(value);
  if (parsedReference === null) {
    return null;
  }
  const { evidenceReference, parameters } = parsedReference;
  if (requireStructured) {
    return strictVisualVerificationEvidence(evidenceReference, parameters);
  }

  const thresholdText = String(parameters.get("threshold") ?? "").trim();
  const passedText = String(parameters.get("passed") ?? "").trim().toLowerCase();
  const threshold = parseVisualThreshold(thresholdText);
  if (!evidenceReference || threshold === null || passedText !== "true") {
    return null;
  }
  return {
    reference: evidenceReference,
    threshold,
    passed: true,
  };
}

function verificationEntryIsReadable(entry, isReadable, { requireVisualThreshold = false } = {}) {
  if (entry.label !== "visual_verified" || !requireVisualThreshold) {
    return isReadable(entry.reference);
  }
  const visualEvidence = parseVisualVerificationEvidence(
    entry.reference,
    { requireStructured: true },
  );
  return visualEvidence !== null && isReadable(visualEvidence.reference);
}

export function verificationRefsAreReadable(
  value,
  isReadable,
  { requireVisualThreshold = false } = {},
) {
  if (typeof isReadable !== "function") {
    throw new TypeError("isReadable callback is required");
  }
  const references = parseVerificationRef(value);
  return (
    references.length > 0 &&
    references.every(
      (entry) =>
        entry !== null &&
        verificationEntryIsReadable(entry, isReadable, { requireVisualThreshold }),
    )
  );
}

function verifiedLabels(value, isReadable, options) {
  if (typeof isReadable !== "function") {
    throw new TypeError("isReadable callback is required");
  }
  const labels = new Set();
  for (const entry of parseVerificationRef(value)) {
    if (entry === null || !verificationEntryIsReadable(entry, isReadable, options)) {
      return new Set();
    }
    labels.add(entry.label);
  }
  return labels;
}

export function strictExclusionReason(
  row,
  kind,
  { evaluateNativeApi = false } = {},
) {
  if (kind === "native_api") {
    if (!evaluateNativeApi) {
      return "native_api";
    }
    if (row.platform_scope === "infrastructure") {
      return "infrastructure";
    }
    if (!STRICT_NATIVE_SOURCE_TYPES.has(row.source_record_type)) {
      return "unsupported_record_type";
    }
    return null;
  }
  if (row.platform_scope === "infrastructure") {
    return "infrastructure";
  }
  const sourceReason = EXCLUDED_STRICT_SOURCE_TYPES[row.source_record_type];
  if (sourceReason) {
    return sourceReason;
  }
  if (!STRICT_COMPONENT_SOURCE_TYPES.has(row.source_record_type)) {
    return "unsupported_record_type";
  }
  return null;
}

function statusForRow(row, kind) {
  return kind === "native_api"
    ? row["网桥和网页对应状态"]
    : row["状态"];
}

export function buildComponentParityFields(row) {
  const sourceRecordType = componentSourceRecordType(row["记录类型"]);
  const platformScope = inferComponentPlatformScope({
    name: row["原版名称"],
    sourceRecordType,
    status: row["状态"],
  });
  return {
    canonical_component_id: canonicalComponentId(row["原版名称"]),
    source_record_type: sourceRecordType,
    platform_scope: platformScope,
    evidence_tier: "unresolved",
    verification_ref: verificationRefFromEvidence(row["网页代码入口或缺口证据"]),
    remaining_gap: remainingGap(row["状态"], row["说明"]),
    target_adaptation: targetAdaptationForScope(platformScope),
  };
}

export function buildNativeParityFields(row) {
  const platformScope = inferNativePlatformScope({
    name: row["原版 tsclient_internal 成员"],
    group: row["组"],
  });
  return {
    canonical_component_id: canonicalNativeApiId(row["原版 tsclient_internal 成员"]),
    source_record_type: "native_api_member",
    platform_scope: platformScope,
    evidence_tier: "unresolved",
    verification_ref: verificationRefFromEvidence(row["对应代码或缺口证据"]),
    remaining_gap: remainingGap(row["网桥和网页对应状态"], row["说明"]),
    target_adaptation: targetAdaptationForScope(platformScope),
  };
}

function strictCanonicalIds(rows, kind, isReadable, options) {
  const evidenceByCanonicalId = new Map();
  for (const row of rows) {
    if (strictExclusionReason(row, kind, options) !== null) {
      continue;
    }
    const labels = verifiedLabels(row.verification_ref, isReadable, options);
    if (labels.size === 0) {
      continue;
    }
    const current = evidenceByCanonicalId.get(row.canonical_component_id) ?? {
      labels: new Set(),
      hasNonMissingStatus: false,
    };
    for (const label of labels) {
      current.labels.add(label);
    }
    current.hasNonMissingStatus ||= !MISSING_STATUSES.has(
      String(statusForRow(row, kind) ?? "").trim(),
    );
    evidenceByCanonicalId.set(row.canonical_component_id, current);
  }
  return new Set(
    [...evidenceByCanonicalId]
      .filter(([, evidence]) =>
        evidence.hasNonMissingStatus &&
        STRICT_VERIFICATION_LABELS.every((label) => evidence.labels.has(label)),
      )
      .map(([canonicalId]) => canonicalId),
  );
}

function evidenceTierForRow(row, kind, strictIds, isReadable, options) {
  const exclusionReason = strictExclusionReason(row, kind, options);
  if (exclusionReason !== null) {
    return `excluded_${exclusionReason}`;
  }
  if (strictIds.has(row.canonical_component_id)) {
    return "strict";
  }
  const references = parseVerificationRef(row.verification_ref);
  if (references.length === 0) {
    return "unverified";
  }
  if (
    references.some(
      (entry) =>
        entry === null ||
        !verificationEntryIsReadable(entry, isReadable, options),
    )
  ) {
    return "unresolved_evidence";
  }
  const status = String(statusForRow(row, kind) ?? "").trim();
  if (MISSING_STATUSES.has(status)) {
    return "source_only";
  }
  if (
    references.some((entry) =>
      STRICT_VERIFICATION_LABELS.includes(entry.label),
    )
  ) {
    return "partial_evidence";
  }
  return "reference_only";
}

export function finalizeParityRows(
  rows,
  {
    isReadable,
    kind,
    evaluateNativeApi = false,
    requireVisualThreshold = false,
  } = {},
) {
  if (typeof isReadable !== "function") {
    throw new TypeError("isReadable callback is required");
  }
  if (kind !== "component" && kind !== "native_api") {
    throw new Error(`Unsupported parity row kind: ${kind}`);
  }
  const normalizedRows = rows.map((row) => ({
    ...row,
    evidence_tier: "unresolved",
  }));
  const options = { evaluateNativeApi, requireVisualThreshold };
  const strictIds = strictCanonicalIds(normalizedRows, kind, isReadable, options);
  return normalizedRows.map((row) => ({
    ...row,
    evidence_tier: evidenceTierForRow(row, kind, strictIds, isReadable, options),
  }));
}

export function summarizeParityRows(rows, { kind } = {}) {
  if (kind !== "component" && kind !== "native_api") {
    throw new Error(`Unsupported parity row kind: ${kind}`);
  }
  const statuses = rows.map((row) => statusDistributionLabel(statusForRow(row, kind)));
  const strictRows = rows.filter((row) => row.evidence_tier === "strict");
  const excludedRows = rows.filter((row) => String(row.evidence_tier).startsWith("excluded_"));
  const canonicalIds = new Set(rows.map((row) => row.canonical_component_id));
  const evaluableCanonicalIds = new Set(
    rows
      .filter((row) => !String(row.evidence_tier).startsWith("excluded_"))
      .map((row) => row.canonical_component_id),
  );
  const strictCanonicalIds = new Set(
    strictRows.map((row) => row.canonical_component_id),
  );
  return {
    sourceRows: rows.length,
    canonicalIds: canonicalIds.size,
    canonicalEvaluableIds: evaluableCanonicalIds.size,
    canonicalExcludedIds: canonicalIds.size - evaluableCanonicalIds.size,
    broadMappedRows: statuses.filter((status) => BROAD_MAPPED_STATUSES.has(status)).length,
    strictRows: strictRows.length,
    strictCanonicalIds: strictCanonicalIds.size,
    strictCoveragePercent: evaluableCanonicalIds.size === 0
      ? 0
      : Number(((strictCanonicalIds.size / evaluableCanonicalIds.size) * 100).toFixed(2)),
    statusDistribution: countValues(statuses),
    sourceRecordTypeDistribution: countValues(rows.map((row) => row.source_record_type)),
    platformScopeDistribution: countValues(rows.map((row) => row.platform_scope)),
    evidenceTierDistribution: countValues(rows.map((row) => row.evidence_tier)),
    excludedStrictRows: countValues(
      excludedRows.map((row) => row.evidence_tier.replace(/^excluded_/, "")),
    ),
  };
}
