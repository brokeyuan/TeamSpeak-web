import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);
const withQuery = require(
  "E:/Workspace/.cache/ts6-parity-vm-20261203/query-isolated.cjs",
);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const fixtureRoot = "E:/Workspace/.cache/ts6-parity-vm-20261203";
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2044/";
const serverAddress = process.env.TSWEB_LIVE_SERVER || "127.0.0.1:19985";
const artifactDirectory = join(repoRoot, "artifacts");
const resultPath = join(
  artifactDirectory,
  "ts6-talk-power-live-2044.json",
);
const screenshots = {
  missingCollapsed: join(
    artifactDirectory,
    "ts6-talk-power-missing-collapsed-2044.png",
  ),
  missingExpanded: join(
    artifactDirectory,
    "ts6-talk-power-missing-expanded-2044.png",
  ),
  pendingCollapsed: join(
    artifactDirectory,
    "ts6-talk-power-pending-collapsed-2044.png",
  ),
  pendingExpanded: join(
    artifactDirectory,
    "ts6-talk-power-pending-expanded-2044.png",
  ),
  adminGrant: join(artifactDirectory, "ts6-talk-power-admin-grant-2044.png"),
  revoked: join(artifactDirectory, "ts6-talk-power-revoked-2044.png"),
};
const visualPauseEnabled =
  process.env.TSWEB_TALK_POWER_VISUAL_PAUSE === "1";
const visualPausePath = join(
  artifactDirectory,
  "ts6-talk-power-visual-pause.json",
);
const visualResumePath = join(
  artifactDirectory,
  "ts6-talk-power-visual-resume.json",
);
const visualPauseTimeoutMs = 10 * 60_000;

const runId = randomBytes(4).toString("hex");
const nickname = `Talk Power ${runId}`;
const adminNickname = `Talk Power Admin ${runId}`;
const testChannelName = `Talk Power ${runId}`;
const testGroupId = 9;
const adminGroupId = 6;
const grantedTalkPower = 10;
const requiredTalkPower = 25;
// The notification input itself enforces maxlength=50. Keep the browser-entered
// value exactly at that boundary so the leading and trailing spaces survive and
// the tested trim path is reachable by a real user.
const requestReason = "r".repeat(46);
const requestInputValue = `  ${requestReason}  `;
const defaultChannelId = "1";
const permissionIds = [
  "b_channel_join_permanent",
  "b_client_ignore_antiflood",
  "b_client_info_view",
  "b_client_request_talker",
  "b_virtualserver_client_list",
  "i_client_talk_power",
];

const evidence = {
  startedAt: new Date().toISOString(),
  baseUrl,
  serverAddress,
  runId,
  runtime: {},
  source: {},
  fixture: {},
  channel: {},
  permissions: {
    group: {
      original: null,
      temporary: null,
      restored: null,
    },
    channel: {
      original: null,
      temporary: null,
      restored: null,
    },
  },
  client: {},
  admin: {},
  notifications: {},
  websocket: {},
  cleanup: {},
  pageErrors: [],
  consoleErrors: [],
  checks: {},
  passed: false,
};

let browser;
let context;
let page;
let client;
let adminContext;
let adminPage;
let adminClient;
let channelId;
let privilegeKey;
let adminPrivilegeKey;
let fixtureQuery;
let trackedReceivedFrames = [];
let trackedSentFrames = [];
let adminReceivedFrames = [];
let adminSentFrames = [];
let groupPermissionsApplied = false;
let channelPermissionApplied = false;

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function tsQueryUnescape(value) {
  return String(value ?? "")
    .replace(/\\s/g, " ")
    .replace(/\\p/g, "|")
    .replace(/\\\//g, "/")
    .replace(/\\\\/g, "\\");
}

function tsQueryEscape(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/ /g, "\\s")
    .replace(/\//g, "\\/")
    .replace(/\|/g, "\\p");
}

function parseRows(output) {
  if (!output) return [];
  return output.split("|").filter(Boolean).map(row => {
    const fields = {};
    for (const item of row.split(" ").filter(Boolean)) {
      const separator = item.indexOf("=");
      if (separator >= 0) fields[item.slice(0, separator)] = item.slice(separator + 1);
    }
    return fields;
  });
}

async function waitFor(test, label, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await test();
    if (value) return value;
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function query(label, command) {
  fixtureQuery ??= await withQuery.open(fixtureRoot);
  return fixtureQuery.send(label, command);
}

function resetFixtureQuery() {
  fixtureQuery?.close();
  fixtureQuery = undefined;
}

async function pauseForOriginalVisualCapture(stage) {
  if (!visualPauseEnabled) return null;
  const target = await clientInfoByClid(client.clid);
  const pausedAt = new Date().toISOString();
  const pauseEvidence = {
    stage,
    pausedAt,
    runId,
    nickname,
    target,
    channelId: Number(channelId),
    resumePath: visualResumePath,
  };
  await rm(visualResumePath, { force: true });
  await writeFile(visualPausePath, `${JSON.stringify(pauseEvidence, null, 2)}\n`);
  evidence.visualCapture ??= [];
  evidence.visualCapture.push({ stage, pausedAt, target });

  const deadline = Date.now() + visualPauseTimeoutMs;
  while (Date.now() < deadline) {
    try {
      const release = JSON.parse(await readFile(visualResumePath, "utf8"));
      evidence.visualCapture.at(-1).release = release;
      // The isolated ServerQuery helper has a short response timeout and does
      // not keep an idle connection warm. Opening a fresh query session after
      // a human-paced visual pause prevents stale responses from corrupting
      // every subsequent cleanup command.
      resetFixtureQuery();
      return release;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await delay(250);
  }
  resetFixtureQuery();
  throw new Error(`Timed out waiting for original visual capture at ${stage}`);
}

async function sourceEvidence() {
  const sourcePaths = [
    "public/css/ts-details.css",
    "public/js/main.js",
    "public/js/talk-power-notification-model.js",
    "public/js/ts-details.js",
    "public/js/workspace-actions.js",
    "server/src/protocol.ts",
    "server/src/session.ts",
    "server/src/workspace.ts",
  ];
  const sources = {};
  for (const sourcePath of sourcePaths) {
    sources[sourcePath] = sha256(await readFile(join(repoRoot, sourcePath)));
  }

  const servedPaths = [
    "public/css/ts-details.css",
    "public/js/main.js",
    "public/js/talk-power-notification-model.js",
    "public/js/ts-details.js",
    "public/js/workspace-actions.js",
  ];
  const served = {};
  for (const sourcePath of servedPaths) {
    const response = await fetch(new URL(sourcePath.replace(/^public\//, ""), baseUrl));
    assert.equal(response.ok, true, `Expected ${sourcePath} to be served`);
    const servedSha256 = sha256(await response.text());
    assert.equal(
      servedSha256,
      sources[sourcePath],
      `${sourcePath} served bytes differ from disk`,
    );
    served[sourcePath] = {
      status: response.status,
      sha256: servedSha256,
      matchesDisk: true,
    };
  }
  return { algorithm: "sha256", sources, served };
}

async function runtimeConfigEvidence() {
  const response = await fetch(new URL("api/config", baseUrl));
  assert.equal(response.ok, true, "Expected the web runtime config to be available");
  const config = await response.json();
  assert.equal(
    config.serverAddressLocked,
    false,
    "Talk Power live actions require an unlocked candidate server address",
  );
  return config;
}

async function fixtureEvidence() {
  const serverInfo = await query("identify isolated Talk Power fixture", "serverinfo");
  assert.match(serverInfo, /\bvirtualserver_port=19985\b/);
  assert.match(serverInfo, /\bvirtualserver_platform=Linux\b/);
  const queryToolPath = join(fixtureRoot, "query-isolated.cjs");
  const authPath = join(fixtureRoot, "query-auth.json");
  return {
    queryTool: {
      path: queryToolPath,
      sha256: sha256(await readFile(queryToolPath)),
    },
    auth: {
      path: authPath,
      sha256: sha256(await readFile(authPath)),
    },
    serverInfo: {
      port: 19985,
      platform: "Linux",
      version: serverInfo.match(/\bvirtualserver_version=([^ ]+)/)?.[1] ?? "",
    },
  };
}

async function readGroupPermissions(ids = permissionIds) {
  const output = await query(
    "read Talk Power test-group permissions",
    `servergrouppermlist sgid=${testGroupId} -permsid`,
  );
  const rows = parseRows(output);
  return Object.fromEntries(ids.map(permissionId => {
    const row = rows.find(entry =>
      entry.permsid === permissionId || entry.permname === permissionId
    );
    return [permissionId, row ? {
      present: true,
      permvalue: Number(row.permvalue),
      permnegated: Number(row.permnegated ?? 0),
      permskip: Number(row.permskip ?? 0),
    } : {
      present: false,
    }];
  }));
}

async function writeGroupPermission(permissionId, value) {
  await query(
    `write Talk Power group permission ${permissionId}`,
    `servergroupaddperm sgid=${testGroupId} permsid=${permissionId} ` +
      `permvalue=${value.permvalue} permnegated=${value.permnegated} ` +
      `permskip=${value.permskip}`,
  );
}

async function setTemporaryGroupPermissions() {
  evidence.permissions.group.original = await readGroupPermissions();
  groupPermissionsApplied = true;
  const temporary = {
    b_channel_join_permanent: {
      present: true,
      permvalue: 1,
      permnegated: 0,
      permskip: 0,
    },
    b_client_ignore_antiflood: {
      present: true,
      permvalue: 1,
      permnegated: 0,
      permskip: 0,
    },
    b_client_info_view: {
      present: true,
      permvalue: 1,
      permnegated: 0,
      permskip: 0,
    },
    b_client_request_talker: {
      present: true,
      permvalue: 1,
      permnegated: 0,
      permskip: 0,
    },
    b_virtualserver_client_list: {
      present: true,
      permvalue: 1,
      permnegated: 0,
      permskip: 0,
    },
    i_client_talk_power: {
      present: true,
      permvalue: grantedTalkPower,
      permnegated: 0,
      permskip: 0,
    },
  };
  for (const [permissionId, value] of Object.entries(temporary)) {
    await writeGroupPermission(permissionId, value);
  }
  const readback = await readGroupPermissions();
  assert.deepEqual(readback, temporary);
  evidence.permissions.group.temporary = readback;
  return readback;
}

async function restoreGroupPermissions() {
  const original = evidence.permissions.group.original;
  if (!original) return { attempted: false, restored: true };
  for (const permissionId of permissionIds) {
    const value = original[permissionId];
    if (value.present) {
      await writeGroupPermission(permissionId, value);
    } else {
      await query(
        `remove temporary Talk Power group permission ${permissionId}`,
        `servergroupdelperm sgid=${testGroupId} permsid=${permissionId}`,
      );
    }
  }
  const restored = await readGroupPermissions();
  assert.deepEqual(restored, original);
  groupPermissionsApplied = false;
  evidence.permissions.group.restored = restored;
  return { attempted: true, restored: true };
}

async function revokeTalkPowerRequestPermission() {
  await query(
    "revoke b_client_request_talker",
    `servergroupdelperm sgid=${testGroupId} permsid=b_client_request_talker`,
  );
  const current = await readGroupPermissions(["b_client_request_talker"]);
  assert.deepEqual(current.b_client_request_talker, { present: false });
  return current;
}

async function restoreTalkPowerRequestPermission() {
  const temporary = evidence.permissions.group.temporary.b_client_request_talker;
  if (temporary.present) {
    await writeGroupPermission("b_client_request_talker", temporary);
  } else {
    await query(
      "remove restored b_client_request_talker",
      `servergroupdelperm sgid=${testGroupId} permsid=b_client_request_talker`,
    );
  }
  return readGroupPermissions(["b_client_request_talker"]);
}

async function createTestChannel() {
  const output = await query(
    "create Talk Power test channel",
    `channelcreate channel_name=${tsQueryEscape(testChannelName)} ` +
      "channel_flag_permanent=1",
  );
  channelId = output.match(/(?:^| )cid=(\d+)/)?.[1];
  assert.match(channelId ?? "", /^\d+$/);
  evidence.channel.id = Number(channelId);
  evidence.channel.name = testChannelName;
  return channelId;
}

async function readChannelNeededTalkPower() {
  const output = await query(
    "read Talk Power channel permission",
    `channelpermlist cid=${channelId} -permsid`,
  );
  const row = parseRows(output).find(entry =>
    entry.permsid === "i_client_needed_talk_power" ||
    entry.permname === "i_client_needed_talk_power"
  );
  if (row &&
      Number(row.permvalue) === 0 &&
      Number(row.permnegated ?? 0) === 0 &&
      Number(row.permskip ?? 0) === 0) {
    return { present: false };
  }
  return row ? {
    present: true,
    permvalue: Number(row.permvalue),
    permnegated: Number(row.permnegated ?? 0),
    permskip: Number(row.permskip ?? 0),
  } : {
    present: false,
  };
}

async function setChannelNeededTalkPower() {
  evidence.permissions.channel.original = await readChannelNeededTalkPower();
  channelPermissionApplied = true;
  await query(
    "set channel needed talk power",
    `channeladdperm cid=${channelId} permsid=i_client_needed_talk_power ` +
      `permvalue=${requiredTalkPower} permnegated=0 permskip=0`,
  );
  const readback = await readChannelNeededTalkPower();
  assert.deepEqual(readback, {
    present: true,
    permvalue: requiredTalkPower,
    permnegated: 0,
    permskip: 0,
  });
  evidence.permissions.channel.temporary = readback;
  return readback;
}

async function restoreChannelNeededTalkPower() {
  if (!evidence.permissions.channel.original || !channelPermissionApplied) {
    return { attempted: false, restored: true };
  }
  const original = evidence.permissions.channel.original;
  if (original.present) {
    await query(
      "restore channel needed talk power",
      `channeladdperm cid=${channelId} permsid=i_client_needed_talk_power ` +
        `permvalue=${original.permvalue} permnegated=${original.permnegated} ` +
        `permskip=${original.permskip}`,
    );
  } else {
    await query(
      "remove channel needed talk power",
      `channeldelperm cid=${channelId} permsid=i_client_needed_talk_power`,
    );
  }
  const restored = await readChannelNeededTalkPower();
  assert.deepEqual(restored, original);
  channelPermissionApplied = false;
  evidence.permissions.channel.restored = restored;
  return { attempted: true, restored: true };
}

async function createPrivilegeKey() {
  const output = await query(
    "create Talk Power privilege key",
    `tokenadd tokentype=0 tokenid1=${testGroupId} tokenid2=0 ` +
      `tokendescription=tsweb-talk-power-${runId}`,
  );
  privilegeKey = output.match(/(?:^| )token=([^ ]+)/)?.[1];
  assert.match(privilegeKey ?? "", /^[A-Za-z0-9+/=_-]{20,40}$/);
  return privilegeKey;
}

async function createAdminPrivilegeKey() {
  const output = await query(
    "create Talk Power administrator privilege key",
    `tokenadd tokentype=0 tokenid1=${adminGroupId} tokenid2=0 ` +
      `tokendescription=tsweb-talk-power-admin-${runId}`,
  );
  adminPrivilegeKey = output.match(/(?:^| )token=([^ ]+)/)?.[1];
  assert.match(adminPrivilegeKey ?? "", /^[A-Za-z0-9+/=_-]{20,40}$/);
  return adminPrivilegeKey;
}

async function privilegeKeyIsListed(token) {
  const output = await query("verify Talk Power privilege key cleanup", "tokenlist");
  return output
    .split("|")
    .some(row => row.match(/(?:^| )token=([^ ]+)/)?.[1] === token);
}

async function deletePrivilegeKeyRecord(label, token) {
  if (!token) return { attempted: false, deleted: true };
  try {
    await query(label, `tokendelete token=${token}`);
  } catch (error) {
    if (error.code !== 3 && error.code !== 1281) throw error;
  }
  return {
    attempted: true,
    deleted: !(await privilegeKeyIsListed(token)),
  };
}

async function deletePrivilegeKey() {
  return deletePrivilegeKeyRecord(
    "delete Talk Power privilege key",
    privilegeKey,
  );
}

async function deleteAdminPrivilegeKey() {
  return deletePrivilegeKeyRecord(
    "delete Talk Power administrator privilege key",
    adminPrivilegeKey,
  );
}

async function clientInfoByClid(clid) {
  if (!Number.isInteger(Number(clid)) || Number(clid) <= 0) return null;
  try {
    const row = parseRows(
      await query(`read Talk Power client ${clid}`, `clientinfo clid=${Number(clid)}`),
    )[0];
    return row ? {
      clid: Number(row.clid ?? clid),
      databaseId: Number(row.client_database_id),
      nickname: tsQueryUnescape(row.client_nickname),
      uid: row.client_unique_identifier,
      channelId: row.cid,
      talkPower: Number(row.client_talk_power ?? 0),
      isTalker: Number(row.client_is_talker ?? 0) === 1,
      talkRequest: Number(row.client_talk_request ?? 0),
      talkRequestMessage: tsQueryUnescape(row.client_talk_request_msg ?? ""),
      serverGroups: String(row.client_servergroups ?? "")
        .split(",")
        .filter(Boolean)
        .map(Number),
    } : null;
  } catch (error) {
    if (error.code === 512 || error.code === 1281) return null;
    throw error;
  }
}

async function waitClientChannel(targetChannelId) {
  return waitFor(
    async () => {
      const info = await clientInfoByClid(client?.clid);
      return info?.channelId === String(targetChannelId) ? info : null;
    },
    `client in channel ${targetChannelId}`,
  );
}

async function moveClient(targetChannelId) {
  await query(
    `move Talk Power client to channel ${targetChannelId}`,
    `clientmove clid=${client.clid} cid=${targetChannelId}`,
  );
  return waitClientChannel(targetChannelId);
}

function frameSummary(frame) {
  return {
    type: frame?.type,
    requestId: frame?.requestId,
    action: frame?.action,
    code: frame?.code,
    message: frame?.message,
    target: frame?.target,
    valueLength: typeof frame?.value === "string" ? frame.value.length : undefined,
    value: ["requestTalkPower", "cancelTalkPower"].includes(frame?.action)
      ? frame.value
      : undefined,
  };
}

async function trackedPage() {
  context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    permissions: ["microphone"],
  });
  page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", error => evidence.pageErrors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") evidence.consoleErrors.push(message.text());
  });
  page.on("websocket", socket => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        trackedReceivedFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio frames are outside this contract.
      }
    });
    socket.on("framesent", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        trackedSentFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio frames are outside this contract.
      }
    });
  });

  await page.addInitScript(() => {
    localStorage.setItem("tsweb_language", "en");
    localStorage.setItem("tsweb_theme", "dark");
    localStorage.setItem("tsweb_first_launch_complete_v1", "1");
    localStorage.setItem("tsweb_terms_version", "8");
  });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator("#f-nickname").waitFor({ state: "visible" });
  const address = page.locator("#f-addr");
  if (await address.isEditable()) {
    await address.fill(serverAddress);
  } else {
    assert.equal(
      (await address.inputValue()).trim(),
      serverAddress.replace(/:\d+$/, ""),
      "Locked bridge address must match the isolated fixture",
    );
  }
  await page.locator("#f-nickname").fill(nickname);
  const connectedStart = trackedReceivedFrames.length;
  await page.locator("#connect-btn").click();
  const connected = await waitFor(
    async () => trackedReceivedFrames.slice(connectedStart)
      .find(frame => frame.type === "connected"),
    "Talk Power client connection",
  );
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();
  client = {
    clid: Number(connected.clid),
    uid: connected.uid,
  };
  return connected;
}

async function trackedAdminPage() {
  adminContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    permissions: ["microphone"],
  });
  adminPage = await adminContext.newPage();
  adminPage.setDefaultTimeout(30_000);
  adminPage.on("pageerror", error => evidence.pageErrors.push(`admin: ${error.message}`));
  adminPage.on("console", message => {
    if (message.type() === "error") {
      evidence.consoleErrors.push(`admin: ${message.text()}`);
    }
  });
  adminPage.on("websocket", socket => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        adminReceivedFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio frames are outside this contract.
      }
    });
    socket.on("framesent", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        adminSentFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio frames are outside this contract.
      }
    });
  });

  await adminPage.addInitScript(() => {
    localStorage.setItem("tsweb_language", "en");
    localStorage.setItem("tsweb_theme", "dark");
    localStorage.setItem("tsweb_first_launch_complete_v1", "1");
    localStorage.setItem("tsweb_terms_version", "8");
  });
  await adminPage.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await adminPage.locator("#f-nickname").waitFor({ state: "visible" });
  const address = adminPage.locator("#f-addr");
  if (await address.isEditable()) {
    await address.fill(serverAddress);
  } else {
    assert.equal(
      (await address.inputValue()).trim(),
      serverAddress.replace(/:\d+$/, ""),
      "Locked bridge address must match the isolated fixture",
    );
  }
  await adminPage.locator("#f-nickname").fill(adminNickname);
  const connectedStart = adminReceivedFrames.length;
  await adminPage.locator("#connect-btn").click();
  const connected = await waitFor(
    async () => adminReceivedFrames.slice(connectedStart)
      .find(frame => frame.type === "connected"),
    "Talk Power administrator connection",
  );
  await adminPage.locator("#channel-tree .channel-item.is-current").first().waitFor();
  adminClient = {
    clid: Number(connected.clid),
    uid: connected.uid,
  };
  return connected;
}

async function redeemAdminPrivilegeKey() {
  const dialog = adminPage.locator("#privilege-key-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator("#privilege-key-input").fill(adminPrivilegeKey);
  await dialog.locator("#privilege-key-apply").click();
  await dialog.waitFor({ state: "hidden" });
  return waitFor(
    async () => {
      const info = await clientInfoByClid(adminClient.clid);
      return info?.serverGroups.includes(adminGroupId) ? info : null;
    },
    "temporary Talk Power administrator server group assignment",
  );
}

async function redeemPrivilegeKey() {
  const dialog = page.locator("#privilege-key-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator("#privilege-key-input").fill(privilegeKey);
  await dialog.locator("#privilege-key-apply").click();
  await dialog.waitFor({ state: "hidden" });
  await waitFor(
    async () => {
      const info = await clientInfoByClid(client.clid);
      return info?.serverGroups.includes(testGroupId) ? info : null;
    },
    "temporary Talk Power server group assignment",
  );
}

async function reconnectClient() {
  await page.locator("#disconnect-btn").evaluate(button => button.click());
  await page.locator("#f-nickname").waitFor({ state: "visible" });
  await waitFor(
    async () => (await clientInfoByClid(client.clid)) === null,
    "Talk Power client disconnect",
  );
  await page.locator("#f-nickname").fill(nickname);
  const connectedStart = trackedReceivedFrames.length;
  await page.locator("#connect-btn").click();
  const connected = await waitFor(
    async () => trackedReceivedFrames.slice(connectedStart)
      .find(frame => frame.type === "connected"),
    "Talk Power client reconnect",
  );
  client = {
    ...client,
    clid: Number(connected.clid),
    uid: connected.uid,
  };
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();
  return connected;
}

function missingPrompt() {
  return page.locator(
    '.notification-item[data-notification-tag="needTalkPower"]',
  );
}

function pendingPrompt() {
  return page.locator(
    '.notification-item[data-notification-tag="requestedTalkPower"]',
  );
}

async function waitMissingPrompt() {
  await missingPrompt().waitFor({ state: "visible" });
  return missingPrompt();
}

async function snapPrompt(prompt) {
  return prompt.evaluate(element => ({
    tag: element.dataset.notificationTag,
    title: element.querySelector(".ts-notification-title")?.textContent?.trim() ?? "",
    text: element.querySelector(
      ".ts-notification-subtitle, .ts-notification-text",
    )?.textContent?.trim() ?? "",
    input: element.querySelector(".ts-notification-input")
      ? {
          placeholder: element.querySelector(".ts-notification-input").getAttribute("placeholder"),
          maxLength: element.querySelector(".ts-notification-input").getAttribute("maxlength"),
        }
      : null,
    expander: (
      element.querySelector(".ts-notification-widget .ts-expander .label") ??
      element.querySelector(".ts-notification-expander-summary")
    )?.textContent?.trim() ?? "",
    plain: element.classList.contains("ts-notification-plain"),
    widget: Boolean(element.querySelector(".ts-notification-widget")),
    widgetExpanded: Boolean(
      element.querySelector(".ts-notification-widget-expanded"),
    ),
    close: Boolean(element.querySelector(".ts-notification-close")),
    actions: [...element.querySelectorAll(".ts-notification-command")].map(button => ({
      text: button.textContent.trim(),
      destructive: button.classList.contains("is-destructive"),
    })),
  }));
}

async function openPromptCommands(prompt) {
  const widgetExpander = prompt.locator(
    ".ts-notification-widget .ts-expander.collapsed",
  );
  if (await widgetExpander.count()) {
    await widgetExpander.click();
    await prompt.locator(".ts-notification-widget-expanded").waitFor({
      state: "visible",
    });
  }
  const details = prompt.locator("details.ts-notification-expander");
  if (await details.count() && !await details.getAttribute("open")) {
    await details.locator("summary").click();
  }
  await prompt.locator(".ts-notification-command").first().waitFor({ state: "visible" });
}

async function clickPromptCommand(prompt, label) {
  await prompt.locator(
    ".ts-notification-command",
    { hasText: label },
  ).click();
}

function sentActionFrames(startIndex, action, frames = trackedSentFrames) {
  return frames.slice(startIndex).filter(frame =>
    frame.type === "itemAction" && frame.action === action
  );
}

function receivedActionResultFrames(
  startIndex,
  action,
  sentFrames = trackedSentFrames,
  receivedFrames = trackedReceivedFrames,
) {
  return receivedFrames.slice(startIndex).filter(frame =>
    frame.type === "itemActionResult" &&
    (frame.action === action || frame.requestId === sentFrames
      .slice(startIndex)
      .find(request => request.type === "itemAction" && request.action === action)?.requestId)
  );
}

async function cancelMissingPrompt() {
  const prompt = await waitMissingPrompt();
  await openPromptCommands(prompt);
  await clickPromptCommand(prompt, "Cancel");
  await prompt.waitFor({ state: "detached" });
  await delay(1_000);
  assert.equal(await missingPrompt().count(), 0);
  const info = await clientInfoByClid(client.clid);
  assert.equal(info.talkRequest, 0);
}

async function testChannelSwitchClearsIgnore() {
  await moveClient(defaultChannelId);
  await delay(300);
  assert.equal(await missingPrompt().count(), 0);
  await moveClient(channelId);
  await waitMissingPrompt();
}

async function requestTalkPower() {
  const prompt = await waitMissingPrompt();
  await openPromptCommands(prompt);
  const input = prompt.locator(".ts-notification-input");
  await input.fill(requestInputValue);
  assert.equal(await input.inputValue(), requestInputValue);
  assert.equal(Array.from(requestInputValue).length, 50);
  const sentStart = trackedSentFrames.length;
  const receivedStart = trackedReceivedFrames.length;
  await clickPromptCommand(prompt, "Request");
  await prompt.waitFor({ state: "detached" });
  evidence.websocket.request = {
    sent: sentActionFrames(sentStart, "requestTalkPower").map(frameSummary),
    result: receivedActionResultFrames(receivedStart, "requestTalkPower")
      .map(frameSummary),
  };
  const info = await waitFor(
    async () => {
      const current = await clientInfoByClid(client.clid);
      return current?.talkRequest > 0 ? current : null;
    },
    "server-side pending Talk Power request",
  );
  const pending = await waitFor(
    async () => await pendingPrompt().isVisible().catch(() => false)
      ? pendingPrompt()
      : null,
    "pending Talk Power notification",
  );
  assert.equal(info.talkRequestMessage, requestReason);
  assert.equal(info.talkRequestMessage.trim(), info.talkRequestMessage);
  assert.equal(Array.from(info.talkRequestMessage).length, 46);
  assert.equal(
    evidence.websocket.request.sent[0]?.value,
    info.talkRequestMessage,
  );
  evidence.notifications.pending = await snapPrompt(pending);
  assert.equal(evidence.notifications.pending.title, "Request is pending…");
  assert.equal(evidence.notifications.pending.text, "");
  assert.equal(evidence.notifications.pending.input, null);
  assert.equal(evidence.notifications.pending.expander, "more");
  assert.equal(evidence.notifications.pending.plain, true);
  assert.equal(evidence.notifications.pending.widget, true);
  assert.equal(evidence.notifications.pending.widgetExpanded, false);
  assert.equal(evidence.notifications.pending.close, false);
  assert.deepEqual(evidence.notifications.pending.actions, []);
  await page.screenshot({
    path: screenshots.pendingCollapsed,
    animations: "disabled",
  });

  await openPromptCommands(pending);
  evidence.notifications.pendingExpanded = await snapPrompt(pending);
  assert.equal(
    evidence.notifications.pendingExpanded.text,
    "Your Talk Power request has been added to the channel moderation queue and is waiting to be reviewed.",
  );
  assert.equal(evidence.notifications.pendingExpanded.input, null);
  assert.equal(evidence.notifications.pendingExpanded.widgetExpanded, true);
  assert.equal(evidence.notifications.pendingExpanded.close, false);
  assert.deepEqual(
    evidence.notifications.pendingExpanded.actions,
    [{ text: "Cancel", destructive: true }],
  );
  await page.screenshot({
    path: screenshots.pendingExpanded,
    animations: "disabled",
  });
  evidence.client.pending = info;
}

async function cancelPendingTalkPower() {
  const pending = pendingPrompt();
  const sentStart = trackedSentFrames.length;
  const receivedStart = trackedReceivedFrames.length;
  await openPromptCommands(pending);
  await clickPromptCommand(pending, "Cancel");
  await pending.waitFor({ state: "detached" });
  const info = await waitFor(
    async () => {
      const current = await clientInfoByClid(client.clid);
      return current?.talkRequest === 0 ? current : null;
    },
    "server-side Talk Power cancellation",
  );
  evidence.client.cancelled = info;
  evidence.notifications.afterCancel = {
    missing: await missingPrompt().isVisible().catch(() => false),
    pending: await pendingPrompt().isVisible().catch(() => false),
  };
  evidence.websocket.cancel = {
    sent: sentActionFrames(sentStart, "cancelTalkPower").map(frameSummary),
    result: receivedActionResultFrames(receivedStart, "cancelTalkPower")
      .map(frameSummary),
  };
}

async function grantPendingTalkPowerFromAdmin() {
  const row = adminPage.locator(
    `.tree-person[data-client-id="${client.clid}"]`,
  ).first();
  await row.waitFor({ state: "visible" });
  await row.click();
  const button = adminPage.locator(
    ".ts-client-info-status .ts-talk-power-request-button",
  );
  await button.waitFor({ state: "visible" });

  const status = await adminPage.locator(".ts-client-info-status").evaluate(element => ({
    text: element.textContent.replace(/\s+/g, " ").trim(),
    button: (() => {
      const target = element.querySelector(".ts-talk-power-request-button");
      if (!target) return null;
      const rect = target.getBoundingClientRect();
      const icon = target.querySelector(
        ":scope > .tsv-icon.tsv-icon-stack > .tsv-icon.tsv-item-icon-stack > svg",
      );
      return {
        tagName: target.tagName,
        className: target.className,
        title: target.getAttribute("aria-label") || target.getAttribute("title") || "",
        role: target.getAttribute("role"),
        tabIndex: target.getAttribute("tabindex"),
        hasIconStack: Boolean(icon),
        iconHref: icon?.querySelector("use")?.getAttribute("href") ?? null,
        width: rect.width,
        height: rect.height,
      };
    })(),
  }));
  assert.match(status.text, /Requested Talk Power/i);
  assert.equal(status.button?.tagName, "DIV");
  assert.match(status.button?.className ?? "", /ts-talk-power-request-button/);
  assert.match(status.button?.className ?? "", /tsv-button/);
  assert.match(status.button?.className ?? "", /tsv-button-plain/);
  assert.match(status.button?.className ?? "", /tsv-button-has-image/);
  assert.equal(status.button?.role, null);
  assert.equal(status.button?.tabIndex, null);
  assert.equal(status.button?.hasIconStack, true);
  assert.match(status.button?.iconHref ?? "", /#item_accept$/);

  await button.hover();
  const firstHoverStartedAt = Date.now();
  await adminPage.waitForTimeout(250);
  const earlyTooltipHidden = await adminPage.locator(
    '.ts-details__tooltip-popper[aria-hidden="false"]',
  ).count() === 0;
  await adminPage.mouse.move(0, 0);
  await adminPage.waitForTimeout(450);
  const cancelledTooltipHidden = await adminPage.locator(
    '.ts-details__tooltip-popper[aria-hidden="false"]',
  ).count() === 0;
  assert.equal(earlyTooltipHidden, true);
  assert.equal(cancelledTooltipHidden, true);

  await button.hover();
  const secondHoverStartedAt = Date.now();
  await adminPage.waitForFunction(() => {
    const popper = [...document.querySelectorAll(".ts-details__tooltip-popper")]
      .find(candidate => candidate.getAttribute("aria-hidden") === "false");
    return Boolean(popper);
  }, undefined, { timeout: 1_000 });
  const tooltipShownAfterMs = Date.now() - secondHoverStartedAt;
  assert.ok(
    tooltipShownAfterMs >= 300 && tooltipShownAfterMs <= 800,
    `Expected the native 350ms Tooltip delay, observed ${tooltipShownAfterMs}ms`,
  );
  const tooltip = await adminPage.locator(
    '.ts-details__tooltip-popper[aria-hidden="false"]',
  ).last().evaluate(element => {
    const target = document.querySelector(".ts-talk-power-request-button");
    const targetRect = target?.getBoundingClientRect();
    const tooltipRect = element.getBoundingClientRect();
    const side = element.dataset.popperPlacement || element.dataset.side || "";
    return {
      text: element.textContent.replace(/\s+/g, " ").trim(),
      side,
      targetRect: targetRect
        ? {
            left: targetRect.left,
            right: targetRect.right,
            top: targetRect.top,
            bottom: targetRect.bottom,
            width: targetRect.width,
            height: targetRect.height,
          }
        : null,
      tooltipRect: {
        left: tooltipRect.left,
        right: tooltipRect.right,
        top: tooltipRect.top,
        bottom: tooltipRect.bottom,
        width: tooltipRect.width,
        height: tooltipRect.height,
      },
      arrowCenter: element.style.getPropertyValue("--tooltip-arrow-center"),
      ariaDescribedBy: target?.getAttribute("aria-describedby") ?? null,
      tooltipId: element.id,
      targetTagName: target?.tagName ?? null,
    };
  });
  assert.equal(tooltip.text, status.button.title);
  assert.equal(tooltip.ariaDescribedBy, tooltip.tooltipId);
  assert.equal(tooltip.targetTagName, "DIV");
  assert.match(tooltip.side, /^(top|bottom)$/);
  if (tooltip.targetRect) {
    const gap = tooltip.side === "top"
      ? tooltip.targetRect.top - tooltip.tooltipRect.bottom
      : tooltip.tooltipRect.top - tooltip.targetRect.bottom;
    assert.ok(
      gap >= 4.5 && gap <= 5.5,
      `Expected the native 5px Tooltip distance, observed ${gap}px`,
    );
    const targetCenter =
      tooltip.targetRect.left + tooltip.targetRect.width / 2;
    const expectedArrowCenter = targetCenter - tooltip.tooltipRect.left;
    assert.ok(
      Math.abs(Number.parseFloat(tooltip.arrowCenter) - expectedArrowCenter) <= 1,
      "Expected the Tooltip arrow to point at the target center after edge shifting",
    );
  }
  evidence.admin.tooltip = {
    earlyHiddenAt250Ms: earlyTooltipHidden,
    cancelledWhenPointerLeftBeforeDelay: cancelledTooltipHidden,
    firstHoverStartedAt,
    shownAfterMs: tooltipShownAfterMs,
    ...tooltip,
  };
  await adminPage.mouse.move(0, 0);

  const sentStart = adminSentFrames.length;
  const receivedStart = adminReceivedFrames.length;
  await button.click();
  const granted = await waitFor(
    async () => {
      const info = await clientInfoByClid(client.clid);
      return info?.isTalker === true && info.talkRequest === 0 ? info : null;
    },
    "server-side Talk Power grant",
  );
  await pendingPrompt().waitFor({ state: "detached" });
  await waitFor(
    async () => (await button.count()) === 0,
    "administrator status card grant button removal",
  );

  evidence.admin.client = adminClient;
  evidence.admin.assigned = await clientInfoByClid(adminClient.clid);
  evidence.admin.target = granted;
  evidence.admin.status = status;
  evidence.admin.websocket = {
    sent: sentActionFrames(
      sentStart,
      "grantTalkPower",
      adminSentFrames,
    ).map(frameSummary),
    result: receivedActionResultFrames(
      receivedStart,
      "grantTalkPower",
      adminSentFrames,
      adminReceivedFrames,
    ).map(frameSummary),
  };
  assert.ok(evidence.admin.websocket.sent.length >= 1);
  await adminPage.screenshot({
    path: screenshots.adminGrant,
    animations: "disabled",
  });
  await adminContext?.close();
  adminContext = null;
  adminPage = null;
  return granted;
}

async function verifyRevokedPermission() {
  evidence.permissions.group.revokedRequest = await revokeTalkPowerRequestPermission();
  const promptsBeforeReconnect = {
    missing: await missingPrompt().isVisible().catch(() => false),
    pending: await pendingPrompt().isVisible().catch(() => false),
  };
  await reconnectClient();
  await moveClient(channelId);
  await delay(1_000);
  evidence.notifications.revoked = {
    promptsBeforeReconnect,
    missing: await missingPrompt().isVisible().catch(() => false),
    pending: await pendingPrompt().isVisible().catch(() => false),
  };
  assert.equal(evidence.notifications.revoked.missing, false);
  await page.screenshot({ path: screenshots.revoked, animations: "disabled" });
  evidence.permissions.group.restoredRequest = await restoreTalkPowerRequestPermission();
}

async function verifyRestoredPermission() {
  await reconnectClient();
  await moveClient(channelId);
  await waitMissingPrompt();
  evidence.notifications.restored = await snapPrompt(missingPrompt());
}

async function verifySilentFailure() {
  const prompt = await waitMissingPrompt();
  await openPromptCommands(prompt);
  const sentStart = trackedSentFrames.length;
  const receivedStart = trackedReceivedFrames.length;
  const errorsBefore = await page.locator(
    ".notification-item.ts-notification-error",
  ).count();

  await revokeTalkPowerRequestPermission();
  await page.evaluate(() => {
    const promptElement = document.querySelector(
      '.notification-item[data-notification-tag="needTalkPower"]',
    );
    const request = [...(promptElement?.querySelectorAll(".ts-notification-command") ?? [])]
      .find(button => button.textContent.trim() === "Request");
    request?.click();
  });
  await waitFor(
    async () => sentActionFrames(sentStart, "requestTalkPower").length === 1,
    "request submitted while cached permission is stale",
  );
  await delay(750);
  const info = await clientInfoByClid(client.clid);
  const errorsAfter = await page.locator(
    ".notification-item.ts-notification-error",
  ).count();
  evidence.notifications.failure = {
    missingVisible: await missingPrompt().isVisible().catch(() => false),
    pendingVisible: await pendingPrompt().isVisible().catch(() => false),
    errorNotificationsBefore: errorsBefore,
    errorNotificationsAfter: errorsAfter,
    serverTalkRequest: info.talkRequest,
  };
  evidence.websocket.failure = {
    sent: sentActionFrames(sentStart, "requestTalkPower").map(frameSummary),
    result: receivedActionResultFrames(receivedStart, "requestTalkPower")
      .map(frameSummary),
  };
  assert.equal(errorsAfter, errorsBefore);
  assert.equal(info.talkRequest, 0);
  evidence.permissions.group.failurePermission = await readGroupPermissions([
    "b_client_request_talker",
  ]);
}

async function cleanup() {
  // Do not reuse a query connection that may have been idle throughout one or
  // more visual-capture pauses.
  resetFixtureQuery();
  await adminPage?.locator("#disconnect-btn").evaluate(button => button.click())
    .catch(() => {});
  await adminContext?.close().catch(() => {});
  await page?.locator("#disconnect-btn").evaluate(button => button.click())
    .catch(() => {});
  await context?.close().catch(() => {});
  await browser?.close().catch(() => {});

  const liveAdmin = await clientInfoByClid(adminClient?.clid).catch(() => null);
  if (liveAdmin) {
    await query(
      "kick Talk Power administrator",
      `clientkick clid=${adminClient.clid} reasonid=5 reasonmsg=tsweb_talk_power_admin_cleanup`,
    ).catch(error => {
      evidence.cleanup.adminKickError = error.message;
    });
  }
  evidence.cleanup.adminDisconnected = await waitFor(
    async () => (await clientInfoByClid(adminClient?.clid).catch(() => null)) === null,
    "Talk Power administrator cleanup",
    30_000,
  ).then(() => true).catch(() => false);

  const live = await clientInfoByClid(client?.clid).catch(() => null);
  if (live) {
    await query(
      "kick Talk Power test client",
      `clientkick clid=${client.clid} reasonid=5 reasonmsg=tsweb_talk_power_cleanup`,
    ).catch(error => {
      evidence.cleanup.kickError = error.message;
    });
  }
  evidence.cleanup.disconnected = await waitFor(
    async () => (await clientInfoByClid(client?.clid).catch(() => null)) === null,
    "Talk Power client cleanup",
    30_000,
  ).then(() => true).catch(() => false);

  evidence.cleanup.privilegeKey = await deletePrivilegeKey()
    .catch(error => ({ attempted: true, deleted: false, error: error.message }));
  evidence.cleanup.adminPrivilegeKey = await deleteAdminPrivilegeKey()
    .catch(error => ({ attempted: true, deleted: false, error: error.message }));
  evidence.cleanup.channelPermission = await restoreChannelNeededTalkPower()
    .catch(error => ({ attempted: true, restored: false, error: error.message }));
  evidence.cleanup.groupPermissions = await restoreGroupPermissions()
    .catch(error => ({ attempted: true, restored: false, error: error.message }));

  if (channelId) {
    try {
      await query(
        "delete Talk Power test channel",
        `channeldelete cid=${channelId} force=1`,
      );
      evidence.cleanup.channelDeleted = true;
    } catch (error) {
      evidence.cleanup.channelDeleted = error.code === 768 || error.code === 770;
      evidence.cleanup.channelDeleteError = error.message;
    }
  }
  const databaseId = client?.databaseId ?? live?.databaseId;
  if (databaseId) {
    try {
      await query(
        "delete Talk Power client database row",
        `clientdbdelete cldbid=${databaseId}`,
      );
      evidence.cleanup.databaseDeleted = true;
    } catch (error) {
      evidence.cleanup.databaseDeleted = error.code === 512 || error.code === 1281;
      evidence.cleanup.databaseDeleteError = error.message;
    }
  }
  const adminDatabaseId = adminClient?.databaseId ??
    evidence.admin.assigned?.databaseId ??
    liveAdmin?.databaseId;
  if (adminDatabaseId) {
    try {
      await query(
        "delete Talk Power administrator database row",
        `clientdbdelete cldbid=${adminDatabaseId}`,
      );
      evidence.cleanup.adminDatabaseDeleted = true;
    } catch (error) {
      evidence.cleanup.adminDatabaseDeleted =
        error.code === 512 || error.code === 1281;
      evidence.cleanup.adminDatabaseDeleteError = error.message;
    }
  }
}

function cleanupFailureReasons() {
  const failures = [];
  const cleanupState = evidence.cleanup;
  const expect = (condition, message) => {
    if (!condition) failures.push(message);
  };

  expect(cleanupState.adminDisconnected === true, "administrator stayed connected");
  expect(cleanupState.disconnected === true, "test client stayed connected");
  expect(cleanupState.privilegeKey?.deleted === true, "test privilege key remained");
  expect(
    cleanupState.adminPrivilegeKey?.deleted === true,
    "administrator privilege key remained",
  );
  expect(
    cleanupState.channelPermission?.restored === true,
    "channel permission was not restored",
  );
  expect(
    cleanupState.groupPermissions?.restored === true,
    "server-group permissions were not restored",
  );
  if (evidence.channel.id) {
    expect(cleanupState.channelDeleted === true, "test channel remained");
  }
  if (evidence.client.assigned?.databaseId) {
    expect(cleanupState.databaseDeleted === true, "test database row remained");
  }
  if (evidence.admin.assigned?.databaseId) {
    expect(
      cleanupState.adminDatabaseDeleted === true,
      "administrator database row remained",
    );
  }
  return failures;
}

await mkdir(artifactDirectory, { recursive: true });

try {
  evidence.runtime.config = await runtimeConfigEvidence();
  evidence.source = await sourceEvidence();
  evidence.fixture = await fixtureEvidence();
  await setTemporaryGroupPermissions();
  await createTestChannel();
  evidence.permissions.channel.temporary = await setChannelNeededTalkPower();
  await createPrivilegeKey();
  await createAdminPrivilegeKey();

  browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  const connected = await trackedPage();
  evidence.client.connected = {
    clid: client.clid,
    uid: client.uid,
  };
  await redeemPrivilegeKey();
  const assigned = await clientInfoByClid(client.clid);
  assert.equal(assigned.serverGroups.includes(testGroupId), true);
  assert.equal(assigned.talkPower, grantedTalkPower);
  client.databaseId = assigned.databaseId;
  evidence.client.assigned = assigned;

  await moveClient(channelId);
  const missing = await waitMissingPrompt();
  evidence.notifications.missing = await snapPrompt(missing);
  assert.equal(evidence.notifications.missing.title, "Insufficient Talk Power");
  assert.equal(evidence.notifications.missing.text, "");
  assert.equal(evidence.notifications.missing.input, null);
  assert.equal(evidence.notifications.missing.expander, "Details");
  assert.equal(evidence.notifications.missing.plain, true);
  assert.equal(evidence.notifications.missing.widget, true);
  assert.equal(evidence.notifications.missing.widgetExpanded, false);
  assert.equal(evidence.notifications.missing.close, false);
  assert.deepEqual(evidence.notifications.missing.actions, []);
  await page.screenshot({
    path: screenshots.missingCollapsed,
    animations: "disabled",
  });

  await openPromptCommands(missing);
  evidence.notifications.missingExpanded = await snapPrompt(missing);
  assert.match(
    evidence.notifications.missingExpanded.text,
    /moderated voice channel/i,
  );
  assert.deepEqual(evidence.notifications.missingExpanded.input, {
    placeholder: "Optional Message",
    maxLength: "50",
  });
  assert.equal(evidence.notifications.missingExpanded.widgetExpanded, true);
  assert.equal(evidence.notifications.missingExpanded.close, false);
  assert.deepEqual(
    evidence.notifications.missingExpanded.actions,
    [
      { text: "Cancel", destructive: true },
      { text: "Request", destructive: false },
    ],
  );
  await page.screenshot({
    path: screenshots.missingExpanded,
    animations: "disabled",
  });

  await cancelMissingPrompt();
  await testChannelSwitchClearsIgnore();
  await requestTalkPower();
  await cancelPendingTalkPower();
  await requestTalkPower();
  await pauseForOriginalVisualCapture("after-pending-request");
  await trackedAdminPage();
  evidence.admin.assigned = await redeemAdminPrivilegeKey();
  adminClient.databaseId = evidence.admin.assigned.databaseId;
  await grantPendingTalkPowerFromAdmin();
  await pauseForOriginalVisualCapture("after-admin-grant");
  await verifyRevokedPermission();
  await verifyRestoredPermission();
  await verifySilentFailure();

  assert.ok(evidence.websocket.request.sent.length >= 1);
  assert.ok(evidence.websocket.cancel.sent.length >= 1);
  assert.equal(evidence.websocket.request.sent[0].value, requestReason);
  assert.equal(
    evidence.websocket.request.sent[0].value.trim(),
    evidence.websocket.request.sent[0].value,
  );
  assert.equal(
    Array.from(evidence.websocket.request.sent[0].value).length,
    Array.from(requestReason).length,
  );
  assert.equal(evidence.websocket.cancel.sent[0].value, "");
  assert.deepEqual(evidence.pageErrors, []);
  assert.deepEqual(evidence.consoleErrors, []);
  evidence.checks = {
    servedSourceMatchesDisk: true,
    grantedTalkPowerIsBelowChannelRequirement:
      grantedTalkPower < requiredTalkPower,
    missingPromptVisible: true,
    missingPromptExplainsModeratedChannel: true,
    optionalMessageIsLimitedTo50Characters: true,
    missingPromptHasDestructiveCancelAndRequest: true,
    cancelKeepsServerRequestCleared: true,
    cancelSuppressesPromptUntilChannelChange: true,
    channelChangeClearsIgnore: true,
    requestSendsTrimmedReason: true,
    requestSetsServerPendingState: true,
    pendingPromptHasOnlyDestructiveCancel: true,
    pendingCancelSendsAnEmptyReason: true,
    pendingCancelClearsServerState: true,
    administratorPendingStatusCardShowsGrantButton: true,
    administratorGrantButtonUsesNativeAcceptIcon:
      /#item_accept$/.test(evidence.admin.status.button.iconHref ?? ""),
    administratorGrantTooltipWaitsNative350Ms: true,
    administratorGrantTooltipCancelsEarlyPointerLeave: true,
    administratorGrantTooltipUsesNativePositioning: true,
    administratorGrantUsesRealWebSocketAction:
      evidence.admin.websocket.sent.length >= 1,
    administratorGrantSetsTargetTalker: evidence.admin.target.isTalker === true,
    administratorGrantClearsPendingRequest:
      evidence.admin.target.talkRequest === 0,
    administratorGrantButtonDisappearsAfterSuccess: true,
    revokedPermissionRemovesPromptAfterReconnect: true,
    restoredPermissionReturnsPrompt: true,
    requestFailureStaysSilent: true,
    pageAndConsoleErrorsEmpty: true,
  };
  evidence.passed = true;
} catch (error) {
  evidence.failure = {
    message: error.message,
    stack: error.stack,
  };
  await page?.screenshot({
    path: join(artifactDirectory, "ts6-talk-power-live-2044-failure.png"),
    animations: "disabled",
  }).catch(() => {});
  throw error;
} finally {
  await cleanup();
  const cleanupFailures = cleanupFailureReasons();
  if (cleanupFailures.length > 0) {
    evidence.cleanupFailures = cleanupFailures;
    evidence.passed = false;
  }
  await rm(visualPausePath, { force: true });
  await rm(visualResumePath, { force: true });
  fixtureQuery?.close();
  evidence.finishedAt = new Date().toISOString();
  await writeFile(resultPath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify({
    resultPath,
    screenshots,
    passed: evidence.passed,
    channel: evidence.channel,
    permissions: evidence.permissions,
    client: evidence.client,
    notifications: evidence.notifications,
    websocket: evidence.websocket,
    cleanup: evidence.cleanup,
    pageErrors: evidence.pageErrors,
    consoleErrors: evidence.consoleErrors,
    failure: evidence.failure,
  }, null, 2));
}
