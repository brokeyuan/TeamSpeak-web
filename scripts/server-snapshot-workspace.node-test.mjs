import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import {
  compileServerSnapshotDeployment,
  inspectServerSnapshotOutcome,
  normalizeServerSnapshotCapabilities,
  normalizeServerSnapshotSelection,
  parseServerSnapshotDocument,
  serverSnapshotApplyStats,
  serverSnapshotCreateVariableValues,
  serverSnapshotFilename,
  serverSnapshotPreviewCatalogs,
  serverSnapshotSelectedIconBytes,
  serverSnapshotVariableValues,
} from "../public/js/workspace-actions.js";

const workspaceSource = fs.readFileSync(
  new URL("../public/js/workspace-actions.js", import.meta.url),
  "utf8",
);
const workspaceCss = fs.readFileSync(
  new URL("../public/css/workspace-actions.css", import.meta.url),
  "utf8",
);
const mainSource = fs.readFileSync(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);
const indexHtml = fs.readFileSync(
  new URL("../public/index.html", import.meta.url),
  "utf8",
);

function snapshotFixture(overrides = {}) {
  return {
    type: "teamspeak.server.snapshot",
    schemaVersion: "0.0.1",
    meta: {},
    vars: {},
    catalog: [{
      id: "default",
      description: "Server snapshot",
      server: {},
      channels: [],
      serverGroups: [],
      channelGroups: [],
      icons: [],
    }],
    ...overrides,
  };
}

test("snapshot capabilities default to false and accept nested capability objects", () => {
  assert.deepEqual(normalizeServerSnapshotCapabilities(null), {
    create: false,
    deploy: false,
    revert: false,
    maxIconBytes: 0,
    maxDocumentBytes: 0,
  });
  assert.deepEqual(normalizeServerSnapshotCapabilities({
    capabilities: {
      create: true,
      deploy: "yes",
      revert: false,
      maxIconBytes: 1048576,
      maxDocumentBytes: 67108864,
    },
  }), {
    create: true,
    deploy: false,
    revert: false,
    maxIconBytes: 1048576,
    maxDocumentBytes: 67108864,
  });
  assert.deepEqual(normalizeServerSnapshotCapabilities({
    create: true,
    deploy: true,
    revert: true,
    maxIconBytes: -1,
    maxDocumentBytes: 1048576,
  }), {
    create: true,
    deploy: true,
    revert: true,
    maxIconBytes: -1,
    maxDocumentBytes: 1048576,
  });
});

test("snapshot variables and selected icon limits preserve native data semantics", () => {
  assert.deepEqual(serverSnapshotCreateVariableValues([
    { name: " ServerName ", value: "Main server" },
    { name: "", value: "ignored" },
    { name: "Port", value: 9987 },
    { name: "ServerName", value: "Replacement" },
  ]), {
    ServerName: "Replacement",
    Port: "9987",
  });
  const documentValue = snapshotFixture({
    catalog: [{
      id: "icons",
      icons: [
        { id: "1", data: "AA==", mimeType: "image/png" },
        { id: "2", data: "QUJDRA==", mimeType: "image/png" },
      ],
    }],
  });
  assert.equal(serverSnapshotSelectedIconBytes(documentValue, {
    iconCatalogIds: ["icons"],
  }), 4);
});

test("snapshot filenames are sanitized and always end in .json", () => {
  assert.equal(serverSnapshotFilename("  EU / Main:*?  "), "EU _ Main___.json");
  assert.equal(serverSnapshotFilename("\u0000\u001f\u007f"), "snapshot.json");
  assert.equal(serverSnapshotFilename("", "fallback"), "fallback.json");
});

test("snapshot file parsing accepts native-shaped documents and rejects invalid files", () => {
  const valid = snapshotFixture();
  assert.deepEqual(parseServerSnapshotDocument(JSON.stringify(valid)), {
    document: valid,
    error: null,
  });
  assert.equal(parseServerSnapshotDocument(JSON.stringify({ type: "teamspeak.server.snapshot" })).error, "invalid");
  assert.deepEqual(parseServerSnapshotDocument("[]"), { document: null, error: "invalid" });
  assert.deepEqual(parseServerSnapshotDocument("not json"), { document: null, error: "invalid" });
  assert.deepEqual(parseServerSnapshotDocument(""), { document: null, error: "invalid" });
  assert.equal(parseServerSnapshotDocument(JSON.stringify(snapshotFixture({
    catalog: [{
      id: "default",
      channels: [{ name: "Too deep", permissions: [], channels: [{ name: "L2", permissions: [], channels: [] }] }],
    }],
  }))).error, null);
  assert.equal(parseServerSnapshotDocument(JSON.stringify(snapshotFixture({
    catalog: [{
      id: "default",
      channels: [{ name: "Bad", permissions: [{ id: "", value: 1 }], channels: [] }],
    }],
  }))).error, "invalid");
  assert.equal(parseServerSnapshotDocument(JSON.stringify(snapshotFixture({
    catalog: [{ id: "default", icons: [{ id: "1", data: "", mimeType: "text/plain" }] }],
  }))).error, "invalid");
});

test("only explicit bridge success is reported as success", () => {
  assert.equal(inspectServerSnapshotOutcome(null).success, false);
  assert.equal(inspectServerSnapshotOutcome({ capabilities: { create: true } }).success, false);
  assert.equal(inspectServerSnapshotOutcome({ ok: false, error: "denied" }).success, false);
  assert.equal(inspectServerSnapshotOutcome({
    success: true,
    errors: ["partial failure"],
  }).success, false);
});

test("snapshot operation outcomes expose documents, apply results and issues", () => {
  const created = inspectServerSnapshotOutcome({
    ok: true,
    createResult: {
      success: true,
      document: { type: "teamspeak.server.snapshot", catalog: [] },
    },
  });
  assert.equal(created.success, true);
  assert.equal(created.document.type, "teamspeak.server.snapshot");

  const applied = inspectServerSnapshotOutcome({
    ok: true,
    operationId: "apply-operation",
    applyResult: {
      success: true,
      previousState: { channelIds: [1] },
      warnings: ["renamed"],
    },
  });
  assert.equal(applied.success, true);
  assert.equal(applied.operationId, "apply-operation");
  assert.deepEqual(applied.applyResult, {
    success: true,
    previousState: { channelIds: [1] },
    warnings: ["renamed"],
  });
  assert.deepEqual(applied.warnings, ["renamed"]);
  assert.equal(applied.status, "success-with-warnings");

  const failed = inspectServerSnapshotOutcome({
    success: false,
    errors: [{ type: "validation", message: "bad snapshot" }],
  });
  assert.equal(failed.failed, true);
  assert.equal(failed.error, "bad snapshot");
  assert.equal(failed.errors.length, 1);
});

test("snapshot catalogs expose native deploy groups and default each selector", () => {
  const documentValue = snapshotFixture({
    catalog: [
      {
        id: "layout",
        description: "Primary layout",
        server: { name: "Main" },
        channels: [{ name: "Lobby", permissions: [], channels: [] }],
      },
      {
        id: "permissions",
        serverGroups: [{ name: "Admins", members: [{ uid: "one" }], permissions: [] }],
        channelGroups: [{ name: "Operators", permissions: [] }],
        icons: [{ id: "7", data: "AA==", mimeType: "image/png" }],
      },
      {
        id: "icons",
        icons: [{ id: "8", data: "AA==", mimeType: "image/png" }],
      },
    ],
  });
  const catalogs = serverSnapshotPreviewCatalogs(documentValue);
  assert.deepEqual(catalogs.serverLayout.map(entry => entry.id), ["layout"]);
  assert.deepEqual(catalogs.serverGroups.map(entry => entry.id), ["permissions"]);
  assert.deepEqual(catalogs.channelGroups.map(entry => entry.id), ["permissions"]);
  assert.deepEqual(catalogs.icons.map(entry => entry.id), ["permissions", "icons"]);
  assert.deepEqual(normalizeServerSnapshotSelection(documentValue), {
    serverCatalogId: "layout",
    serverGroupsCatalogId: "permissions",
    channelGroupsCatalogId: "permissions",
    iconCatalogIds: ["permissions"],
  });
  assert.deepEqual(normalizeServerSnapshotSelection(documentValue, {
    serverCatalogId: null,
    serverGroupsCatalogId: "permissions",
    channelGroupsCatalogId: null,
    iconCatalogIds: ["icons"],
  }), {
    serverCatalogId: null,
    serverGroupsCatalogId: "permissions",
    channelGroupsCatalogId: null,
    iconCatalogIds: ["icons"],
  });
});

test("snapshot deployment compiles selections, referenced icons and variables", () => {
  const documentValue = snapshotFixture({
    vars: { ServerName: "Old name", Port: 9987 },
    catalog: [
      {
        id: "layout",
        server: { name: "${ServerName}", iconId: 10 },
        channels: [{
          name: "Lobby",
          permissions: [{ id: "i_icon_id", value: 11 }],
          channels: [],
        }],
      },
      {
        id: "permissions",
        serverGroups: [{
          name: "Admins",
          members: [{ uid: "member-one" }],
          permissions: [{ id: "i_icon_id", value: 12 }],
        }],
        channelGroups: [{
          name: "Operators",
          permissions: [{ id: "i_icon_id", value: 13 }],
        }],
      },
      {
        id: "icons",
        icons: [
          { id: "10", data: "AA==", mimeType: "image/png" },
          { id: "11", data: "AA==", mimeType: "image/png" },
          { id: "12", data: "AA==", mimeType: "image/png" },
          { id: "13", data: "AA==", mimeType: "image/png" },
        ],
      },
    ],
  });
  const compiled = compileServerSnapshotDeployment(documentValue, {
    selection: {
      serverCatalogId: "layout",
      serverGroupsCatalogId: "permissions",
      channelGroupsCatalogId: "permissions",
      iconCatalogIds: ["icons"],
    },
    includeReferencedIcons: true,
    assignServerGroupMembers: false,
  });
  assert.equal(compiled.catalog.length, 1);
  assert.equal(compiled.catalog[0].id, "compiled");
  assert.equal(compiled.catalog[0].server.name, "${ServerName}");
  assert.equal(compiled.catalog[0].serverGroups[0].members, undefined);
  assert.deepEqual(
    compiled.catalog[0].icons.map(icon => icon.id),
    ["10", "11", "12", "13"],
  );
  assert.deepEqual(serverSnapshotVariableValues(documentValue), {
    ServerName: "Old name",
    Port: "9987",
  });
  assert.equal(compileServerSnapshotDeployment(snapshotFixture({
    catalog: [{ id: "empty", server: {}, channels: [], icons: [] }],
  }), {
    selection: {
      serverCatalogId: null,
      serverGroupsCatalogId: null,
      channelGroupsCatalogId: null,
      iconCatalogIds: [],
    },
  }), null);
});

test("snapshot apply summaries separate created and skipped counts", () => {
  assert.deepEqual(serverSnapshotApplyStats({
    channelIds: ["1", "2"],
    serverGroupIds: ["3"],
    channelGroupIds: [],
    iconIds: ["4"],
    serverGroupMembersAssigned: ["5", "6", "7"],
    channelsSkipped: ["8"],
    serverGroupsSkipped: ["9"],
    channelGroupsSkipped: [],
  }), [
    { property: "channelIds", labelKey: "snapshotChannelsCreated", count: 2, skipped: false },
    { property: "serverGroupIds", labelKey: "snapshotServerGroupsCreated", count: 1, skipped: false },
    { property: "iconIds", labelKey: "snapshotIconsCreated", count: 1, skipped: false },
    {
      property: "serverGroupMembersAssigned",
      labelKey: "snapshotMembersAssigned",
      count: 3,
      skipped: false,
    },
    { property: "channelsSkipped", labelKey: "snapshotChannelsSkipped", count: 1, skipped: true },
    { property: "serverGroupsSkipped", labelKey: "snapshotServerGroupsSkipped", count: 1, skipped: true },
  ]);
});

test("snapshot workspace is mounted and exposes the explicit frontend API boundary", () => {
  assert.match(indexHtml, /id="server-snapshot-workspace"/);
  for (const boundary of [
    "canOpenServerSnapshot",
    "loadServerSnapshot",
    "createServerSnapshot",
    "deployServerSnapshot",
    "cancelServerSnapshot",
    "revertServerSnapshot",
  ]) {
    assert.match(workspaceSource, new RegExp(`api\\.${boundary}`));
  }
  assert.match(workspaceSource, /settings_addons/);
  assert.match(workspaceSource, /!outcome\.success \|\| !outcome\.document/);
  assert.match(workspaceSource, /!outcome\.success \|\| outcome\.failed/);
  assert.match(workspaceSource, /outcome\.success && !outcome\.failed/);
  assert.match(
    workspaceSource,
    /if \(busyOperation \|\| !capabilities\.revert \|\| !lastApplyResult \|\|/,
  );
  assert.match(workspaceSource, /conflict\.value = "rename_existing"/);
  assert.match(workspaceSource, /updateProgress/);
  assert.match(workspaceSource, /selection: \{/);
  assert.match(workspaceSource, /includeReferencedIcons: referencedIconsInput\.checked/);
  assert.match(workspaceSource, /assignServerGroupMembers: assignMembersInput\.checked/);
  assert.match(mainSource, /serverSnapshot\/cancel/);
  assert.match(mainSource, /operationId: serverSnapshotOperationId/);
  assert.match(mainSource, /serverSnapshot\/revert",[\s\S]*?\{ operationId \}/);
  assert.match(
    workspaceSource,
    /vars: Object\.keys\(createVariables\)\.length > 0 \? createVariables : undefined/,
  );
  assert.doesNotMatch(
    mainSource.slice(mainSource.indexOf("async createServerSnapshot"), mainSource.indexOf("canOpenServerBans")),
    /120000/,
  );
  assert.match(mainSource, /selection: options\.selection/);
  assert.match(mainSource, /includeReferencedIcons: options\.includeReferencedIcons/);
  assert.match(mainSource, /assignServerGroupMembers: options\.assignServerGroupMembers/);
});

test("snapshot workspace preserves accessible states and back navigation", () => {
  assert.match(workspaceSource, /role", "alert"/);
  assert.match(workspaceSource, /aria-live", "polite"/);
  assert.match(workspaceSource, /root\.setAttribute\("aria-busy"/);
  assert.match(workspaceSource, /back\.addEventListener\("click"/);
  assert.match(workspaceSource, /event\.key === "Escape"/);
  assert.match(workspaceSource, /closeServerSnapshot\(\)/);
  assert.match(workspaceSource, /empty\.hidden = false/);
  assert.match(workspaceSource, /snapshotProtocolUnavailable/);
  assert.match(workspaceSource, /resultStatus\.dataset\.state = withWarnings/);
  assert.match(workspaceSource, /serverSnapshotApplyStats\(applyResult\)/);
  assert.match(workspaceSource, /resultErrorsList/);
  assert.match(workspaceSource, /resultWarningsList/);
  assert.match(workspaceSource, /snapshotCancelRequestFailed/);
  assert.match(workspaceSource, /operationEpoch/);
  assert.match(workspaceSource, /renderCreateVariables\(\)/);
  assert.match(workspaceSource, /cancelSnapshotMutation\(\)/);
  assert.match(workspaceSource, /snapshotIconTooLarge/);
  assert.match(workspaceSource, /outcome\.applyResult && outcome\.operationId/);
});

test("snapshot cancel never clears the operation without an explicit success result", () => {
  const cancelStart = workspaceSource.indexOf("async function cancelCreateSnapshot");
  const cancelEnd = workspaceSource.indexOf("async function loadSnapshotFile");
  assert.ok(cancelStart >= 0 && cancelEnd > cancelStart);
  const cancelSource = workspaceSource.slice(cancelStart, cancelEnd);
  assert.match(
    cancelSource,
    /if \(reply\?\.error\) \{[\s\S]*?return;[\s\S]*?if \(!outcome\.success \|\| outcome\.failed\) \{[\s\S]*?return;[\s\S]*?operationEpoch \+= 1;/,
  );
  assert.match(cancelSource, /snapshotCancelRequestFailed/);
  assert.match(cancelSource, /busyOperation !== "create"/);
});

test("snapshot CSS supplies focus and responsive layout contracts", () => {
  assert.match(workspaceCss, /#server-snapshot-workspace:not\(\[hidden\]\)/);
  assert.match(workspaceCss, /\.server-snapshot-header button:focus-visible/);
  assert.match(workspaceCss, /\.server-snapshot-dropzone:focus-visible/);
  assert.match(workspaceCss, /@media \(max-width: 520px\)/);
  assert.match(workspaceCss, /\.server-snapshot-result\[hidden\]/);
  assert.match(workspaceCss, /\.server-snapshot-progress-track > span\[data-active="true"\]/);
  assert.match(workspaceCss, /data-state="success-with-warnings"/);
  assert.match(workspaceCss, /\.server-snapshot-catalog-collection/);
  assert.match(workspaceCss, /\.server-snapshot-result-feedback/);
  assert.match(workspaceCss, /\.server-snapshot-create-action\.is-cancel/);
  assert.match(workspaceCss, /\.server-snapshot-progress-cancel/);
  assert.match(workspaceCss, /\.server-snapshot-create-variable/);
});
