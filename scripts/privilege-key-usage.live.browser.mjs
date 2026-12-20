import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");
const withQuery = require("E:/Workspace/.cache/ts6-parity-vm-20261203/query-isolated.cjs");

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const fixtureRoot = "E:/Workspace/.cache/ts6-parity-vm-20261203";
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2045/";
const artifactDirectory = join(repoRoot, "artifacts");
const resultPath = join(artifactDirectory, "ts6-privilege-key-live-2045.json");
const screenshotPath = join(artifactDirectory, "ts6-privilege-key-live-2045.png");
const failureScreenshotPath = join(artifactDirectory, "ts6-privilege-key-live-2045-failure.png");
const serverInformationScreenshotPath = join(
  artifactDirectory,
  "ts6-server-information-privilege-key-live-2045.png",
);
const stdoutPath = process.env.TSWEB_RUNTIME_STDOUT ||
  join(artifactDirectory, "ts6-privilege-key-2045.stdout.log");
const stderrPath = process.env.TSWEB_RUNTIME_STDERR ||
  join(artifactDirectory, "ts6-privilege-key-2045.stderr.log");
const testGroupId = 9;
const diagnosticFrames = [];
const nickname = `Privilege Key QA ${randomBytes(3).toString("hex")}`;
const invalidKey = `TSWEBINVALID${randomBytes(10).toString("hex").toUpperCase()}`.slice(0, 40);

const evidence = {
  baseUrl,
  serverPort: 19985,
  testGroupId,
  source: {},
  checks: {},
  firstJoinPrompt: {},
  invalidBeforeValid: {},
  validToken: {},
  menu: {},
  serverErrorCode: {},
  duplicateToken: {},
  timeoutRetry: {},
  serverInformation: {},
  privacy: {},
  cleanup: {},
  pageErrors: [],
  consoleErrors: [],
  passed: false,
};

let browser;
let context;
let page;
let clientDatabaseId;
let firstJoinToken;
let duplicateToken;
let testGroupTokenUseAdded = false;

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function sourceEvidence() {
  const sourcePaths = [
    "public/js/main.js",
    "public/js/workspace-actions.js",
    "server/src/server-menu-capabilities.ts",
    "server/src/privilege-keys.ts",
    "server/src/session.ts",
    "server/src/protocol.ts",
  ];
  const sources = {};
  for (const sourcePath of sourcePaths) {
    sources[sourcePath] = sha256(await readFile(join(repoRoot, sourcePath)));
  }

  const fixturePath = join(fixtureRoot, "query-isolated.cjs");
  const fixtureSha256 = sha256(await readFile(fixturePath));
  const served = {};
  for (const sourcePath of ["public/js/main.js", "public/js/workspace-actions.js"]) {
    const response = await fetch(new URL(sourcePath.replace(/^public\//, ""), baseUrl));
    assert.equal(response.ok, true, `Expected ${sourcePath} to be served`);
    const servedSha256 = sha256(await response.text());
    assert.equal(servedSha256, sources[sourcePath], `${sourcePath} served bytes differ from disk`);
    served[sourcePath] = {
      status: response.status,
      sha256: servedSha256,
      matchesDisk: true,
    };
  }

  return {
    algorithm: "sha256",
    sources,
    fixture: {
      path: fixturePath,
      sha256: fixtureSha256,
    },
    served,
  };
}

function parseRows(output) {
  if (!output) return [];
  return output.split("|").filter(Boolean).map(row => {
    const fields = {};
    for (const item of row.split(" ").filter(Boolean)) {
      const separator = item.indexOf("=");
      if (separator < 0) continue;
      fields[item.slice(0, separator)] = item.slice(separator + 1);
    }
    return fields;
  });
}

async function waitFor(test, label, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await test();
    if (value) return value;
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function query(label, command) {
  return withQuery(fixtureRoot, send => send(label, command));
}

async function createPrivilegeKey(label) {
  const output = await query(
    `create ${label} privilege key`,
    `tokenadd tokentype=0 tokenid1=${testGroupId} tokenid2=0 ` +
      `tokendescription=tsweb-${label}-${randomBytes(5).toString("hex")}`,
  );
  const token = output.match(/(?:^| )token=([^ ]+)/)?.[1];
  assert.match(token ?? "", /^[A-Za-z0-9+/=_-]{20,40}$/);
  return token;
}

async function deletePrivilegeKey(label, token) {
  if (!token) return { attempted: false, deleted: true };
  try {
    await query(`delete ${label} privilege key`, `tokendelete token=${token}`);
    return { attempted: true, deleted: true };
  } catch (error) {
    if (error.code === 3 || error.code === 1281) {
      return { attempted: true, deleted: true };
    }
    throw error;
  }
}

async function groupMembership() {
  const output = await query(
    "read privilege-key test group membership",
    `servergroupclientlist sgid=${testGroupId}`,
  ).catch(error => {
    if (error.code === 1281) return "";
    throw error;
  });
  return parseRows(output).map(row => row.cldbid ?? row.client_database_id).filter(Boolean);
}

async function serverGroupsForClient(databaseId) {
  const output = await query(
    "read privilege-key QA client server groups",
    `servergroupsbyclientid cldbid=${databaseId}`,
  );
  return parseRows(output).map(row => row.sgid).filter(Boolean);
}

async function testGroupPermissionNames() {
  const output = await query(
    "read privilege-key QA test group permissions",
    `servergrouppermlist sgid=${testGroupId} -permsid`,
  );
  return parseRows(output).map(row => row.permsid).filter(Boolean);
}

async function prepareTestGroupTokenUse() {
  const permissions = await testGroupPermissionNames();
  if (permissions.includes("b_virtualserver_token_use")) {
    return { alreadyPresent: true, added: false };
  }
  await query(
    "grant token-use permission to privilege-key QA test group",
    `servergroupaddperm sgid=${testGroupId} permsid=b_virtualserver_token_use ` +
      "permvalue=1 permnegated=0 permskip=0",
  );
  testGroupTokenUseAdded = true;
  assert((await testGroupPermissionNames()).includes("b_virtualserver_token_use"));
  return { alreadyPresent: false, added: true };
}

async function removeTestGroupTokenUseForServerError() {
  if (!testGroupTokenUseAdded) {
    return { attempted: false, removed: false };
  }
  await query(
    "temporarily remove token-use permission before retrying a privilege key",
    `servergroupdelperm sgid=${testGroupId} permsid=b_virtualserver_token_use`,
  );
  assert.equal(
    (await testGroupPermissionNames()).includes("b_virtualserver_token_use"),
    false,
  );
  return { attempted: true, removed: true };
}

async function restoreTestGroupTokenUseForDuplicate() {
  if (!testGroupTokenUseAdded) {
    return { attempted: false, restored: false };
  }
  await query(
    "restore token-use permission for duplicate privilege-key verification",
    `servergroupaddperm sgid=${testGroupId} permsid=b_virtualserver_token_use ` +
      "permvalue=1 permnegated=0 permskip=0",
  );
  assert((await testGroupPermissionNames()).includes("b_virtualserver_token_use"));
  return { attempted: true, restored: true };
}

async function restoreTestGroupTokenUse() {
  if (!testGroupTokenUseAdded) return { attempted: false, restored: true };
  try {
    await query(
      "remove temporary token-use permission from privilege-key QA test group",
      `servergroupdelperm sgid=${testGroupId} permsid=b_virtualserver_token_use`,
    );
    testGroupTokenUseAdded = false;
    return {
      attempted: true,
      restored: !(await testGroupPermissionNames()).includes("b_virtualserver_token_use"),
    };
  } catch (error) {
    if (error.code === 1281) {
      testGroupTokenUseAdded = false;
      return { attempted: true, restored: true };
    }
    throw error;
  }
}

async function removeTestMembership() {
  if (!clientDatabaseId) return { attempted: false, removed: true };
  try {
    await query(
      "remove privilege-key QA client from test group",
      `servergroupdelclient sgid=${testGroupId} cldbid=${clientDatabaseId}`,
    );
    return { attempted: true, removed: true };
  } catch (error) {
    if (error.code === 1281 || error.code === 2563) {
      return { attempted: true, removed: true };
    }
    throw error;
  }
}

async function waitForFrame(frames, start, predicate, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const frame = frames.slice(start).find(predicate);
    if (frame) return frame;
    await delay(50);
  }
  throw new Error("Expected TeamSpeak bridge frame was not received");
}

async function openServerMenu({ waitForPrivilegeKey = false } = {}) {
  await page.locator("#server-name").click({ button: "right" });
  const menu = page.locator(".workspace-action-menu:not([hidden])");
  await menu.waitFor({ state: "visible" });
  if (waitForPrivilegeKey) {
    try {
      await menu.locator('[data-action="usePrivilegeKey"]').waitFor({
        state: "visible",
        timeout: 20_000,
      });
    } catch (error) {
      evidence.menu.visibleActions = await menu.locator("[data-action]").evaluateAll(nodes =>
        nodes.map(node => node.dataset.action)).catch(() => []);
      evidence.menu.text = await menu.textContent().catch(() => "");
      throw error;
    }
  }
  return menu;
}

async function openServerInformation() {
  const menu = await openServerMenu();
  const item = menu.locator('[data-action="info"]');
  await item.waitFor({ state: "visible" });
  await item.click();
  const panel = page.locator("#server-information-workspace");
  await panel.waitFor({ state: "visible" });
  return panel;
}

async function closeServerInformation(panel) {
  await panel.locator("#server-information-workspace-title").focus();
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
}

async function serverInformationManagementSnapshot(panel) {
  const card = panel.locator(".server-management-card");
  const visible = await card.isVisible().catch(() => false);
  const actions = visible ? await card.locator("button").allTextContents() : [];
  return {
    cardVisible: visible,
    actions: actions.map(action => action.trim()).filter(Boolean),
  };
}

async function openPrivilegeKeyFromMenu() {
  const menu = await openServerMenu({ waitForPrivilegeKey: true });
  const item = menu.locator('[data-action="usePrivilegeKey"]');
  await item.waitFor({ state: "visible" });
  await item.click();
  const dialog = page.locator("#privilege-key-dialog");
  await dialog.waitFor({ state: "visible" });
  return dialog;
}

async function submitPrivilegeKey(dialog, key) {
  await dialog.locator("#privilege-key-input").fill(key);
  await dialog.locator("#privilege-key-apply").click();
}

async function dialogSnapshot() {
  return page.locator("#privilege-key-dialog").evaluate(dialog => ({
    hidden: dialog.hidden,
    title: dialog.querySelector("#privilege-key-title")?.textContent?.trim() || "",
    info: dialog.querySelector("#privilege-key-info")?.textContent?.trim() || "",
    error: dialog.querySelector("#privilege-key-error")?.textContent?.trim() || "",
    errorHidden: dialog.querySelector("#privilege-key-error")?.hidden !== false,
    inputValue: dialog.querySelector("#privilege-key-input")?.value || "",
  }));
}

async function storageSnapshot() {
  return page.evaluate(() => {
    const read = storage => Object.fromEntries(
      Array.from({ length: storage.length }, (_, index) => {
        const key = storage.key(index);
        return [key, storage.getItem(key)];
      }),
    );
    return {
      localStorage: read(localStorage),
      sessionStorage: read(sessionStorage),
    };
  });
}

async function installTimeoutTransportProbe() {
  await page.evaluate(() => {
    const socket = window.__tswebLastSocket;
    if (!socket) throw new Error("The TeamSpeak WebSocket was not captured");
    socket.__tswebOriginalSend ||= socket.send.bind(socket);
    socket.__tswebDropPrivilegeKey = true;
    socket.send = function controlledSend(data) {
      if (this.__tswebDropPrivilegeKey && typeof data === "string") {
        let message;
        try {
          message = JSON.parse(data);
        } catch {
          message = null;
        }
        if (message?.type === "privilegeKey") {
          window.__tswebDroppedPrivilegeKeyRequests =
            (window.__tswebDroppedPrivilegeKeyRequests || 0) + 1;
          return;
        }
      }
      return this.__tswebOriginalSend(data);
    };
  });
}

async function releaseTimeoutTransportProbe() {
  await page.evaluate(() => {
    const socket = window.__tswebLastSocket;
    if (!socket) return;
    socket.__tswebDropPrivilegeKey = false;
    if (socket.__tswebOriginalSend) socket.send = socket.__tswebOriginalSend;
  });
}

async function cleanup() {
  evidence.cleanup.groupMembership = await removeTestMembership().catch(error => ({
    removed: false,
    error: error.message,
  }));
  evidence.cleanup.testGroupTokenUse = await restoreTestGroupTokenUse().catch(error => ({
    restored: false,
    error: error.message,
  }));
  evidence.cleanup.firstJoinToken = await deletePrivilegeKey(
    "first-join",
    firstJoinToken,
  ).catch(error => ({ deleted: false, error: error.message }));
  evidence.cleanup.duplicateToken = await deletePrivilegeKey(
    "duplicate",
    duplicateToken,
  ).catch(error => ({ deleted: false, error: error.message }));
}

await mkdir(artifactDirectory, { recursive: true });

try {
  evidence.source = await sourceEvidence();
  const fixture = await query("identify isolated privilege-key fixture", "serverinfo");
  assert.match(fixture, /\bvirtualserver_port=19985\b/);
  assert.match(fixture, /\bvirtualserver_ask_for_privilegekey=1\b/);
  evidence.checks.isolatedFixture = true;
  evidence.checks.askForPrivilegeKey = true;
  evidence.checks.testGroupTokenUse = await prepareTestGroupTokenUse();

  firstJoinToken = await createPrivilegeKey("first-join");
  duplicateToken = await createPrivilegeKey("duplicate");
  assert.equal(sha256(firstJoinToken) === sha256(duplicateToken), false);
  evidence.checks.tokensCreated = 2;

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
  page.setDefaultTimeout(20_000);
  page.on("pageerror", error => evidence.pageErrors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") evidence.consoleErrors.push(message.text());
  });

  const receivedFrames = [];
  const sentFrames = [];
  page.on("websocket", socket => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        const frame = JSON.parse(payload);
        receivedFrames.push(frame);
        diagnosticFrames.push(frame);
      } catch {
        // Binary audio and non-JSON control frames are outside this contract.
      }
    });
    socket.on("framesent", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        sentFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio and non-JSON control frames are outside this contract.
      }
    });
  });

  await page.addInitScript(() => {
    localStorage.setItem("tsweb_language", "en");
    localStorage.setItem("tsweb_theme", "dark");
    localStorage.setItem("tsweb_first_launch_complete_v1", "1");
    localStorage.setItem("tsweb_terms_version", "8");
    localStorage.setItem("tsweb_audio_preferences", JSON.stringify({ micMode: "ptt" }));

    const NativeWebSocket = window.WebSocket;
    function TrackedWebSocket(...args) {
      const socket = new NativeWebSocket(...args);
      window.__tswebLastSocket = socket;
      return socket;
    }
    TrackedWebSocket.prototype = NativeWebSocket.prototype;
    Object.setPrototypeOf(TrackedWebSocket, NativeWebSocket);
    window.WebSocket = TrackedWebSocket;
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator("#f-nickname").waitFor({ state: "visible" });
  await page.locator("#f-nickname").fill(nickname);
  await page.locator("#connect-btn").click();

  const connected = await waitForFrame(
    receivedFrames,
    0,
    frame => frame.type === "connected",
  );
  evidence.checks.connected = true;
  evidence.checks.serverPort = connected?.port ?? 19985;
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();

  const clientInfo = await query(
    "identify privilege-key QA browser client",
    `clientinfo clid=${Number(connected.clid)}`,
  );
  clientDatabaseId = clientInfo.match(/\bclient_database_id=(\d+)\b/)?.[1];
  assert.match(clientDatabaseId ?? "", /^\d+$/);

  const firstPrompt = page.locator("#privilege-key-dialog");
  await firstPrompt.waitFor({ state: "visible" });
  evidence.firstJoinPrompt = await dialogSnapshot();
  assert.equal(evidence.firstJoinPrompt.title, "Enter a privilege key");
  await page.screenshot({ path: screenshotPath, animations: "disabled" });

  await submitPrivilegeKey(firstPrompt, `token=${invalidKey}`);
  await page.waitForFunction(() => {
    const error = document.getElementById("privilege-key-error");
    return error && !error.hidden && error.textContent.trim().length > 0;
  });
  evidence.invalidBeforeValid = await dialogSnapshot();
  assert.equal(evidence.invalidBeforeValid.hidden, false);
  assert.equal(evidence.invalidBeforeValid.inputValue, "");
  assert.match(evidence.invalidBeforeValid.error, /valid privilege key/i);

  const invalidRequest = sentFrames.find(frame =>
    frame.type === "privilegeKey" && frame.key === invalidKey);
  assert(invalidRequest, "The frontend must strip token= before sending");

  const validRequestStart = sentFrames.length;
  const validResultStart = receivedFrames.length;
  await submitPrivilegeKey(firstPrompt, firstJoinToken);
  await firstPrompt.waitFor({ state: "hidden" });
  const validRequest = await waitForFrame(
    sentFrames,
    validRequestStart,
    frame => frame.type === "privilegeKey",
  );
  assert.equal(validRequest.key, firstJoinToken);
  const validResult = await waitForFrame(
    receivedFrames,
    validResultStart,
    frame => frame.type === "privilegeKeyResult",
  );
  assert.equal(validResult.success, true);
  evidence.validToken = {
    success: validResult.success,
    requestHadTokenPrefix: invalidRequest.key.startsWith("token="),
    dialogInputCleared: (await dialogSnapshot()).inputValue === "",
  };

  await waitFor(
    async () => (await groupMembership()).includes(clientDatabaseId),
    "server group membership after successful privilege-key use",
  );
  evidence.validToken.membershipGranted = true;
  evidence.validToken.serverGroupsAfterGrant = await serverGroupsForClient(clientDatabaseId);
  evidence.validToken.tokenUseAfterGrant = (await testGroupPermissionNames())
    .includes("b_virtualserver_token_use");
  evidence.validToken.successNotification = await page.locator(
    '.notification-item[data-notification-tag="privilege-key-applied"]',
  ).count()
    .then(count => count > 0)
    .catch(() => false);

  const initialServerInformation = await openServerInformation();
  await waitFor(async () => {
    const snapshot = await serverInformationManagementSnapshot(initialServerInformation);
    return snapshot.actions.includes("Use Privilege Key");
  }, "Use Privilege Key in Server Information for a client with token_use");
  evidence.serverInformation.allowed = await serverInformationManagementSnapshot(
    initialServerInformation,
  );
  assert.equal(evidence.serverInformation.allowed.actions.includes("Privilege Keys"), false);
  await closeServerInformation(initialServerInformation);

  const menu = await openServerMenu({ waitForPrivilegeKey: true });
  evidence.menu.actions = await menu.locator("[data-action]").evaluateAll(nodes =>
    nodes.map(node => node.dataset.action));
  assert(evidence.menu.actions.includes("usePrivilegeKey"));
  const useIndex = evidence.menu.actions.indexOf("usePrivilegeKey");
  const managementIndex = evidence.menu.actions.findIndex(action =>
    ["serverPermissions", "showBanList", "showPrivilegeKeys", "showTemporaryPasswords",
      "serverIcons", "showClientList", "serverSnapshots"].includes(action));
  assert(managementIndex < 0 || useIndex < managementIndex);
  const recoveryWaitMs = Number(process.env.TSWEB_PRIVILEGE_KEY_RECOVERY_WAIT_MS || 20_000);
  assert(Number.isSafeInteger(recoveryWaitMs) && recoveryWaitMs >= 0);
  evidence.menu.antiFloodRecoveryWaitMs = recoveryWaitMs;
  await delay(recoveryWaitMs);
  await menu.locator('[data-action="usePrivilegeKey"]').click();

  const privilegeKeyDialog = page.locator("#privilege-key-dialog");
  await privilegeKeyDialog.waitFor({ state: "visible" });

  evidence.menu.serverErrorRevocation = await removeTestGroupTokenUseForServerError();
  const serverErrorResultStart = receivedFrames.length;
  await submitPrivilegeKey(privilegeKeyDialog, duplicateToken);
  await privilegeKeyDialog.locator("#privilege-key-error").waitFor({
    state: "visible",
    timeout: 14_000,
  });
  const serverErrorResult = await waitForFrame(
    receivedFrames,
    serverErrorResultStart,
    frame => frame.type === "privilegeKeyResult",
  );
  assert.equal(serverErrorResult.success, false);
  assert.equal(serverErrorResult.error, "serverError");
  assert.equal(serverErrorResult.code, 2568);
  evidence.serverErrorCode = {
    success: serverErrorResult.success,
    error: serverErrorResult.error,
    code: serverErrorResult.code,
    dialogHidden: await privilegeKeyDialog.isHidden(),
    message: await privilegeKeyDialog.locator("#privilege-key-error").textContent(),
  };
  assert.equal(evidence.serverErrorCode.dialogHidden, false);
  assert.match(evidence.serverErrorCode.message ?? "", /internal error occurred: 2568/i);

  evidence.menu.serverErrorPermissionRestore = await restoreTestGroupTokenUseForDuplicate();
  await delay(recoveryWaitMs);
  const duplicateResultStart = receivedFrames.length;
  await submitPrivilegeKey(privilegeKeyDialog, duplicateToken);
  await privilegeKeyDialog.waitFor({ state: "hidden" });
  const duplicateDialogHidden = await privilegeKeyDialog.isHidden();
  const duplicateResult = await waitForFrame(
    receivedFrames,
    duplicateResultStart,
    frame => frame.type === "privilegeKeyResult",
  );
  assert.equal(duplicateResult.success, true);
  assert.equal(duplicateResult.outcome, "duplicate");
  assert((await groupMembership()).includes(clientDatabaseId));
  evidence.duplicateToken = {
    success: duplicateResult.success,
    outcome: duplicateResult.outcome,
    code: duplicateResult.code,
    dialogHidden: duplicateDialogHidden,
    membershipPreserved: true,
    successNotification: await page.locator(
      '.notification-item[data-notification-tag="privilege-key-applied"]',
    ).count().then(count => count > 0).catch(() => false),
  };
  assert.equal(evidence.duplicateToken.code, 2561);
  assert.equal(evidence.duplicateToken.dialogHidden, true);
  assert.equal(evidence.duplicateToken.successNotification, false);

  evidence.serverInformation.revocation = await removeTestGroupTokenUseForServerError();
  await delay(500);
  const revokedServerInformation = await openServerInformation();
  await waitFor(async () => {
    const snapshot = await serverInformationManagementSnapshot(revokedServerInformation);
    return !snapshot.actions.includes("Use Privilege Key");
  }, "Use Privilege Key to disappear after token_use revocation");
  evidence.serverInformation.revoked = await serverInformationManagementSnapshot(
    revokedServerInformation,
  );
  await closeServerInformation(revokedServerInformation);

  evidence.serverInformation.restoration = await restoreTestGroupTokenUseForDuplicate();
  await delay(500);
  const restoredServerInformation = await openServerInformation();
  await waitFor(async () => {
    const snapshot = await serverInformationManagementSnapshot(restoredServerInformation);
    return snapshot.actions.includes("Use Privilege Key");
  }, "Use Privilege Key to return after token_use restoration");
  evidence.serverInformation.restored = await serverInformationManagementSnapshot(
    restoredServerInformation,
  );
  await page.screenshot({ path: serverInformationScreenshotPath, animations: "disabled" });
  await closeServerInformation(restoredServerInformation);

  const timeoutDialog = await openPrivilegeKeyFromMenu();
  await installTimeoutTransportProbe();
  await submitPrivilegeKey(timeoutDialog, firstJoinToken);
  await timeoutDialog.locator("#privilege-key-error").waitFor({
    state: "visible",
    timeout: 14_000,
  });
  evidence.timeoutRetry = await dialogSnapshot();
  assert.match(evidence.timeoutRetry.error, /did not confirm/i);
  assert.equal(evidence.timeoutRetry.inputValue, "");
  await releaseTimeoutTransportProbe();
  await timeoutDialog.locator("#privilege-key-cancel").click();
  await timeoutDialog.waitFor({ state: "hidden" });

  const storage = await storageSnapshot();
  const localStorageValues = Object.values(storage.localStorage).join("\n");
  const sessionStorageValues = Object.values(storage.sessionStorage).join("\n");
  const receivedPayloads = receivedFrames.map(frame => JSON.stringify(frame)).join("\n");
  const runtimeLogs = [
    await readFile(stdoutPath, "utf8").catch(() => ""),
    await readFile(stderrPath, "utf8").catch(() => ""),
  ].join("\n");
  const pageErrors = evidence.pageErrors.join("\n");
  const consoleErrors = evidence.consoleErrors.join("\n");

  for (const secret of [invalidKey, firstJoinToken, duplicateToken]) {
    assert.equal(localStorageValues.includes(secret), false);
    assert.equal(sessionStorageValues.includes(secret), false);
    assert.equal(receivedPayloads.includes(secret), false);
    assert.equal(runtimeLogs.includes(secret), false);
    assert.equal(pageErrors.includes(secret), false);
    assert.equal(consoleErrors.includes(secret), false);
  }
  evidence.privacy = {
    checkedSensitiveValues: 3,
    localStorage: "clean",
    sessionStorage: "clean",
    receivedWebSocketFrames: "clean",
    runtimeLogs: "clean",
    browserErrors: {
      pageErrors: "clean",
      consoleErrors: "clean",
    },
  };
  evidence.checks.noUncaughtPageErrors = evidence.pageErrors.length === 0;
  evidence.checks.noConsoleErrors = evidence.consoleErrors.length === 0;
  evidence.passed = true;
} catch (error) {
  evidence.failure = {
    message: error.message,
    stack: error.stack,
  };
  evidence.webSocketControlResults = diagnosticFrames.filter(frame =>
    typeof frame?.type === "string" && /(?:Result|Prompt|Connected|Error)$/i.test(frame.type));
  await page?.screenshot({ path: failureScreenshotPath, animations: "disabled" }).catch(() => {});
  throw error;
} finally {
  await releaseTimeoutTransportProbe().catch(() => {});
  await cleanup();
  await context?.close().catch(() => {});
  await browser?.close().catch(() => {});
  await writeFile(resultPath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify({
    resultPath,
    screenshotPath,
    failureScreenshotPath,
    serverInformationScreenshotPath,
    passed: evidence.passed,
    checks: evidence.checks,
    firstJoinPrompt: evidence.firstJoinPrompt,
    invalidBeforeValid: evidence.invalidBeforeValid,
    validToken: evidence.validToken,
    menu: evidence.menu,
    serverErrorCode: evidence.serverErrorCode,
    duplicateToken: evidence.duplicateToken,
    timeoutRetry: evidence.timeoutRetry,
    serverInformation: evidence.serverInformation,
    privacy: evidence.privacy,
    cleanup: evidence.cleanup,
    pageErrors: evidence.pageErrors,
    consoleErrors: evidence.consoleErrors,
    failure: evidence.failure,
  }, null, 2));
}
