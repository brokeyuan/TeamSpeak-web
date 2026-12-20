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
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2044/";
const serverAddress = process.env.TSWEB_LIVE_SERVER || "127.0.0.1:19985";
const artifactDirectory = join(repoRoot, "artifacts");
const resultPath = join(artifactDirectory, "ts6-event-member-join-gate-live-2044.json");
const deniedScreenshotPath = join(
  artifactDirectory,
  "ts6-event-member-join-gate-denied-2044.png",
);
const allowedScreenshotPath = join(
  artifactDirectory,
  "ts6-event-member-join-gate-allowed-2044.png",
);
const failureScreenshotPath = join(
  artifactDirectory,
  "ts6-event-member-join-gate-failure-2044.png",
);
const testChannelId = "1351";
const testGroupId = 9;
const requiredChannelJoinPower = 200;
const grantedChannelJoinPower = 150;
const serverGroupPermissionIds = [
  "b_channel_join_permanent",
  "b_client_ignore_antiflood",
  "b_client_info_view",
  "b_virtualserver_client_list",
  "i_channel_join_power",
];
const runId = randomBytes(4).toString("hex");
const observerNickname = `Join Gate Observer ${runId}`;
const targetNickname = `Join Gate Target ${runId}`;

const evidence = {
  startedAt: new Date().toISOString(),
  baseUrl,
  serverAddress,
  isolatedPort: 19985,
  testChannelId,
  requiredChannelJoinPower,
  grantedChannelJoinPower,
  source: {},
  fixture: {},
  permission: {
    original: null,
    temporary: null,
    restored: null,
  },
  clients: {},
  reconnect: {},
  serverInformation: {},
  websocket: {},
  cleanup: {},
  pageErrors: {
    observer: [],
    target: [],
  },
  consoleErrors: {
    observer: [],
    target: [],
  },
  passed: false,
};

let browser;
let observerContext;
let targetContext;
let observerPage;
let targetPage;
let observerClient;
let targetClient;
let temporaryPermissionApplied = false;
let temporaryServerGroupPermissionsApplied = false;
let observerToken;
let targetToken;
let fixtureQuery;
let allowedReceiveStart = null;
let deniedSentStart = null;
let deniedReceiveStart = null;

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

async function sourceEvidence() {
  const sourcePaths = [
    "public/js/main.js",
    "public/js/workspace-actions.js",
    "server/src/session.ts",
    "server/src/workspace.ts",
    "server/src/protocol.ts",
  ];
  const sources = {};
  for (const sourcePath of sourcePaths) {
    sources[sourcePath] = sha256(await readFile(join(repoRoot, sourcePath)));
  }

  const servedPaths = ["public/js/main.js", "public/js/workspace-actions.js"];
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

async function fixtureEvidence() {
  const queryToolPath = join(fixtureRoot, "query-isolated.cjs");
  const authPath = join(fixtureRoot, "query-auth.json");
  const serverInfo = await query("identify isolated join-gate fixture", "serverinfo");
  assert.match(serverInfo, /\bvirtualserver_port=19985\b/);
  assert.match(serverInfo, /\bvirtualserver_platform=Linux\b/);
  assert.match(serverInfo, /\bvirtualserver_ask_for_privilegekey=1\b/);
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
      askForPrivilegeKey: true,
      version: serverInfo.match(/\bvirtualserver_version=([^ ]+)/)?.[1] ?? "",
    },
  };
}

async function readNeededJoinPower() {
  const output = await query(
    "read test-channel needed join power",
    `channelpermlist cid=${testChannelId} -permsid`,
  );
  const row = parseRows(output).find(entry =>
    entry.permsid === "i_channel_needed_join_power" ||
    entry.permname === "i_channel_needed_join_power"
  );
  return row ? {
    present: true,
    permvalue: Number(row.permvalue),
    permnegated: Number(row.permnegated ?? 0),
    permskip: Number(row.permskip ?? 0),
  } : {
    present: false,
  };
}

async function readServerGroupPermissions(permissionIds) {
  const output = await query(
    "read parity member group join permissions",
    `servergrouppermlist sgid=${testGroupId} -permsid`,
  );
  const rows = parseRows(output);
  return Object.fromEntries(permissionIds.map(permissionId => {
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

async function restoreServerGroupPermissions() {
  const original = evidence.fixture.serverGroupPermissions?.original;
  if (!original) {
    return { attempted: false, restored: true };
  }
  if (!temporaryServerGroupPermissionsApplied) {
    const current = await readServerGroupPermissions(serverGroupPermissionIds);
    assert.deepEqual(current, original);
    return {
      attempted: false,
      restored: true,
      verified: true,
      current,
    };
  }

  for (const permissionId of serverGroupPermissionIds) {
    const value = original[permissionId];
    if (value.present) {
      await query(
        `restore parity member group permission ${permissionId}`,
        `servergroupaddperm sgid=${testGroupId} permsid=${permissionId} ` +
          `permvalue=${value.permvalue} permnegated=${value.permnegated} ` +
          `permskip=${value.permskip}`,
      );
    } else {
      await query(
        `remove temporary parity member group permission ${permissionId}`,
        `servergroupdelperm sgid=${testGroupId} permsid=${permissionId}`,
      );
    }
  }

  const restored = await readServerGroupPermissions(serverGroupPermissionIds);
  assert.deepEqual(restored, original);
  temporaryServerGroupPermissionsApplied = false;
  evidence.fixture.serverGroupPermissions.restored = restored;
  return { attempted: true, restored: true };
}

async function setServerGroupJoinBaseline() {
  assert.deepEqual(
    evidence.fixture.serverGroupPermissions.original,
    await readServerGroupPermissions(serverGroupPermissionIds),
  );
  temporaryServerGroupPermissionsApplied = true;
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
    b_virtualserver_client_list: {
      present: true,
      permvalue: 1,
      permnegated: 0,
      permskip: 0,
    },
    i_channel_join_power: {
      present: true,
      permvalue: grantedChannelJoinPower,
      permnegated: 0,
      permskip: 0,
    },
  };
  for (const [permissionId, value] of Object.entries(temporary)) {
    await query(
      `set temporary parity member group permission ${permissionId}`,
      `servergroupaddperm sgid=${testGroupId} permsid=${permissionId} ` +
        `permvalue=${value.permvalue} permnegated=${value.permnegated} ` +
        `permskip=${value.permskip}`,
    );
  }
  const readback = await readServerGroupPermissions(serverGroupPermissionIds);
  assert.deepEqual(readback, temporary);
  evidence.fixture.serverGroupPermissions.temporary = readback;
  return readback;
}

async function setNeededJoinPower() {
  await query(
    `temporarily require join power ${requiredChannelJoinPower}`,
    `channeladdperm cid=${testChannelId} permsid=i_channel_needed_join_power ` +
      `permvalue=${requiredChannelJoinPower} permnegated=0 permskip=0`,
  );
  temporaryPermissionApplied = true;
  const readback = await readNeededJoinPower();
  assert.deepEqual(readback, {
    present: true,
    permvalue: requiredChannelJoinPower,
    permnegated: 0,
    permskip: 0,
  });
  return readback;
}

async function restoreNeededJoinPower() {
  if (!evidence.permission.original) {
    return { attempted: false, restored: true };
  }
  if (!temporaryPermissionApplied) {
    const current = await readNeededJoinPower();
    assert.deepEqual(current, evidence.permission.original);
    return {
      attempted: false,
      restored: true,
      verified: true,
      current,
    };
  }
  const original = evidence.permission.original;
  if (original.present) {
    await query(
      "restore original needed join power",
      `channeladdperm cid=${testChannelId} permsid=i_channel_needed_join_power ` +
        `permvalue=${original.permvalue} permnegated=${original.permnegated} ` +
        `permskip=${original.permskip}`,
    );
  } else {
    await query(
      "remove temporary needed join power",
      `channeldelperm cid=${testChannelId} permsid=i_channel_needed_join_power`,
    );
  }
  const restored = await readNeededJoinPower();
  assert.deepEqual(restored, original);
  temporaryPermissionApplied = false;
  evidence.permission.restored = restored;
  return { attempted: true, restored: true };
}

async function createPrivilegeKey(label) {
  const output = await query(
    `create ${label} privilege key`,
    `tokenadd tokentype=0 tokenid1=${testGroupId} tokenid2=0 ` +
      `tokendescription=tsweb-join-gate-${runId}-${label}`,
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

async function clientInfoByClid(clid) {
  if (!Number.isInteger(Number(clid)) || Number(clid) <= 0) return null;
  try {
    const output = await query(`read client ${clid}`, `clientinfo clid=${Number(clid)}`);
    const row = parseRows(output)[0];
    return row ? {
      clid: Number(row.clid),
      databaseId: Number(row.client_database_id),
      nickname: row.client_nickname,
      uid: row.client_unique_identifier,
      channelId: row.cid,
    } : null;
  } catch (error) {
    if (error.code === 512 || error.code === 1281) return null;
    throw error;
  }
}

async function removeClientServerGroup(databaseId) {
  if (!Number.isInteger(databaseId) || databaseId <= 0) {
    return { attempted: false, removed: true };
  }
  try {
    await query(
      `remove temporary server group from client ${databaseId}`,
      `servergroupdelclient sgid=${testGroupId} cldbid=${databaseId}`,
    );
    return { attempted: true, removed: true, databaseId };
  } catch (error) {
    if (error.code === 1281 || error.code === 2563) {
      return { attempted: true, removed: true, databaseId };
    }
    throw error;
  }
}

async function cleanupLiveClient(client, label) {
  if (!client) return { attempted: false, disconnected: true, deleted: true };
  const live = await clientInfoByClid(client.clid).catch(() => null);
  const kickClid = Number.isInteger(Number(client.clid))
    ? Number(client.clid)
    : live?.clid;
  const kickAttempts = [];
  if (live && kickClid) {
    assert.equal(
      live.databaseId,
      client.databaseId,
      `${label} cleanup kick must target the expected database row`,
    );
    for (const [index, command] of [
      `clientkick clid=${kickClid} reasonid=5`,
      `clientkick clid=${kickClid} reasonid=5 reasonmsg=tsweb_join_gate_cleanup`,
    ].entries()) {
      try {
        await query(`kick ${label} test client attempt ${index + 1}`, command);
        kickAttempts.push({ attempt: index + 1, command, ok: true });
        break;
      } catch (error) {
        kickAttempts.push({
          attempt: index + 1,
          command,
          ok: false,
          code: error.code,
          message: error.message,
        });
        if (error.code === 512 || error.code === 1281) break;
        await delay(250);
      }
    }
  }
  await waitFor(
    async () => (await clientInfoByClid(client.clid).catch(() => null)) === null,
    `${label} test client disconnect`,
    8_000,
  ).catch(() => {});
  return {
    attempted: true,
    clid: client.clid,
    kickClid,
    databaseId: client.databaseId,
    nickname: client.nickname ?? "",
    liveBeforeKick: live,
    kickAttempts,
    disconnected: (await clientInfoByClid(client.clid).catch(() => null)) === null,
  };
}

async function waitClientDisconnected(client, label, timeout = 8_000) {
  if (!client) return { attempted: false, disconnected: true };
  const disconnected = await waitFor(
    async () => (await clientInfoByClid(client.clid).catch(() => null)) === null,
    `${label} test client disconnect`,
    timeout,
  ).then(() => true).catch(() => false);
  return {
    attempted: true,
    clid: client.clid,
    disconnected,
  };
}

async function deleteClientDatabaseRow(databaseId, label) {
  if (!Number.isInteger(databaseId) || databaseId <= 0) {
    return { attempted: false, deleted: true };
  }
  try {
    await query(
      `delete exact ${label} client database row`,
      `clientdbdelete cldbid=${databaseId}`,
    );
    return { attempted: true, deleted: true, databaseId };
  } catch (error) {
    if (error.code === 512 || error.code === 1281) {
      return { attempted: true, deleted: true, databaseId };
    }
    throw error;
  }
}

function frameSummary(frame) {
  return {
    type: frame?.type,
    requestId: frame?.requestId,
    code: frame?.code,
    message: frame?.message,
    passwordRequired: frame?.passwordRequired,
    id: frame?.id,
    clid: frame?.clid,
    cid: frame?.cid,
    oldCid: frame?.oldCid,
    reasonID: frame?.reasonID,
    invokerID: frame?.invokerID,
    channelId: frame?.channel?.id,
    clientId: frame?.client?.id,
    clientNickname: frame?.client?.nickname,
    permissionHints: frame?.channel?.permissionHints,
  };
}

function itemDetailsSummary(frame) {
  return {
    type: frame?.type,
    requestId: frame?.requestId,
    target: frame?.target,
    detailAvailable: frame?.detailAvailable,
    clientId: frame?.client?.id,
    clientUid: frame?.client?.uid,
    actions: frame?.permissions?.actions,
    canJoinChannel: frame?.permissions?.member?.canJoinChannel,
  };
}

async function createTrackedPage(label, nickname, options = {}) {
  const context = options.context ?? await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    permissions: ["microphone"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const receivedFrames = options.receivedFrames ?? [];
  const sentFrames = options.sentFrames ?? [];
  page.on("pageerror", error => evidence.pageErrors[label].push(error.message));
  page.on("console", message => {
    if (message.type() === "error") evidence.consoleErrors[label].push(message.text());
  });
  page.on("websocket", socket => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        receivedFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio and non-JSON frames are outside this contract.
      }
    });
    socket.on("framesent", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        sentFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio and non-JSON frames are outside this contract.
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
    const expectedLockedAddress = serverAddress.replace(/:\d+$/, "");
    assert.equal(
      (await address.inputValue()).trim(),
      expectedLockedAddress,
      "Locked server address must match the isolated fixture",
    );
  }
  await page.locator("#f-nickname").fill(nickname);
  const connectedStartIndex = receivedFrames.length;
  await page.locator("#connect-btn").click();
  const connected = await waitFor(
    async () => receivedFrames
      .slice(connectedStartIndex)
      .find(frame => frame.type === "connected"),
    `${label} connected frame`,
  );
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();
  return { context, page, nickname, receivedFrames, sentFrames, connected };
}

async function reconnectObserverAfterPermissionRestore() {
  const previousClient = observerClient;
  await observerPage.locator("#disconnect-btn").evaluate(button => button.click());
  await observerPage.locator("#f-nickname").waitFor({ state: "visible" });
  const previousDisconnect = await waitClientDisconnected(
    previousClient,
    "observer-before-reconnect",
  );
  assert.equal(previousDisconnect.disconnected, true);
  await observerPage.close();

  const observer = await createTrackedPage("observer", observerNickname, {
    context: observerContext,
    receivedFrames: previousClient.receivedFrames,
    sentFrames: previousClient.sentFrames,
  });
  observerPage = observer.page;
  observerClient = {
    clid: Number(observer.connected.clid),
    uid: observer.connected.uid,
    receivedFrames: observer.receivedFrames,
    sentFrames: observer.sentFrames,
  };
  observerClient.database = await clientInfoByClid(observerClient.clid);
  observerClient.databaseId = observerClient.database?.databaseId;
  assert.equal(observerClient.uid, previousClient.uid);
  assert.equal(observerClient.databaseId, previousClient.databaseId);
  assert.equal(
    tsQueryUnescape(observerClient.database?.nickname),
    observerNickname,
  );

  evidence.reconnect = {
    previousClid: previousClient.clid,
    previousDisconnected: previousDisconnect.disconnected,
    reconnectedClid: observerClient.clid,
    reconnectedDatabaseId: observerClient.databaseId,
    sameUid: observerClient.uid === previousClient.uid,
    sameDatabaseId: observerClient.databaseId === previousClient.databaseId,
    privilegeKeyPrompted: await observerPage
      .locator("#privilege-key-dialog")
      .isVisible()
      .catch(() => false),
  };
  return evidence.reconnect;
}

async function createFreshMemberEventAfterReconnect(targetClient) {
  await delay(2_000);
  const eventStart = observerClient.receivedFrames.length;
  await query(
    "move target into observer channel before fresh member event",
    `clientmove clid=${targetClient.clid} cid=1`,
  );
  await waitFor(
    async () => (await clientInfoByClid(targetClient.clid))?.channelId === "1",
    "target moved into observer channel",
  );
  const enterFrame = await waitFor(
    async () => observerClient.receivedFrames.slice(eventStart).find(candidate => {
      const clientId = Number(
        candidate.id ?? candidate.clientId ?? candidate.client?.id,
      );
      const channelId = String(
        candidate.cid ?? candidate.client?.cid ?? candidate.channel?.id ?? "",
      );
      return (
        (candidate.type === "clientMoved" || candidate.type === "clientEnter") &&
        clientId === targetClient.clid &&
        channelId === "1"
      );
    }),
    "observer fresh target enter/move into its channel",
  );
  await query(
    "move target back into restricted test channel",
    `clientmove clid=${targetClient.clid} cid=${testChannelId}`,
  );
  await waitFor(
    async () => (await clientInfoByClid(targetClient.clid))?.channelId === testChannelId,
    "target moved back into restricted test channel",
  );
  evidence.reconnect.freshMemberEvent = frameSummary(enterFrame);
  return enterFrame;
}

async function redeemPrivilegeKey(page, token, label) {
  const dialog = page.locator("#privilege-key-dialog");
  try {
    await dialog.waitFor({ state: "visible", timeout: 5_000 });
  } catch {
    evidence.clients[label] ??= {};
    evidence.clients[label].privilegeKeyPrompted = false;
    evidence.clients[label].privilegeKeyApplied = false;
    return false;
  }
  await dialog.locator("#privilege-key-input").fill(token);
  await dialog.locator("#privilege-key-apply").click();
  await dialog.waitFor({ state: "hidden" });
  evidence.clients[label] ??= {};
  evidence.clients[label].privilegeKeyPrompted = true;
  const result = page.locator(
    '.notification-item[data-notification-tag="privilege-key-applied"]',
  );
  evidence.clients[label].privilegeKeyApplied =
    await result.count().then(count => count > 0).catch(() => false);
  return true;
}

async function openServerEvents(page) {
  await page.locator("#server-name").click({ button: "right" });
  const serverMenu = page.locator(".workspace-action-menu:not([hidden])");
  await serverMenu.waitFor({ state: "visible" });
  const infoAction = serverMenu.locator('[data-action="info"]');
  await infoAction.waitFor({ state: "visible" });
  await infoAction.click();
  const panel = page.locator("#server-information-workspace");
  await panel.waitFor({ state: "visible" });
  await page.locator("#server-information-events-mode").click();
  await page.locator("#server-information-events-panel").waitFor({ state: "visible" });
  return panel;
}

async function eventMemberMention(page, nickname) {
  return waitFor(async () => {
    const mentions = page
      .locator(".ts-server-logs-client")
      .filter({ hasText: nickname });
    const count = await mentions.count();
    return count > 0 ? mentions.nth(count - 1) : null;
  }, `client event mention for ${nickname}`);
}

async function openEventMemberMenu(page, nickname) {
  const mention = await eventMemberMention(page, nickname);
  await mention.click({ button: "right" });
  const menu = page.locator(".workspace-action-menu:not([hidden])");
  await menu.waitFor({ state: "visible" });
  return menu;
}

async function menuSnapshot(menu) {
  const actions = await menu.locator("[data-action]").evaluateAll(nodes =>
    nodes.map(node => node.dataset.action));
  return {
    actions,
    text: (await menu.textContent()).replace(/\s+/g, " ").trim(),
  };
}

async function notificationSnapshot(page) {
  return page.evaluate(() => ({
    total: document.querySelectorAll(".notification-item").length,
    capacity: document.querySelectorAll(
      '.notification-item[data-notification-tag="channel-join-capacity"]',
    ).length,
    error: document.querySelectorAll(
      '.notification-item[data-notification-tag="channel-join-error"]',
    ).length,
    warnings: document.querySelectorAll(".ts-notification-warning").length,
    errors: document.querySelectorAll(".ts-notification-error").length,
  }));
}

async function currentChannelId(page) {
  return page.locator("#channel-tree .channel-item.is-current").first()
    .getAttribute("data-cid");
}

async function assertNoVisibleJoiningStatus(page) {
  const joiningStatus = await page.evaluate(() => {
    const status = document.querySelector("#channel-switch-status");
    return {
      bodyText: document.body.innerText,
      hidden: status?.hidden !== false,
      text: status?.textContent?.trim() || "",
    };
  });
  assert.equal(joiningStatus.hidden, true, "The joining status must stay hidden");
  assert.equal(joiningStatus.text, "", "The joining status must remain empty");
  assert.doesNotMatch(
    joiningStatus.bodyText,
    /(?:^|\n)\s*Joining(?:…|\.\.\.|$)/im,
    "A denied join must not leave a visible Joining label",
  );
}

async function closeOpenMenu(page) {
  const menu = page.locator(".workspace-action-menu:not([hidden])");
  if (await menu.count()) {
    await page.locator("body").dispatchEvent("pointerdown", {
      bubbles: true,
      pointerType: "mouse",
      button: 0,
    });
    if (await menu.isVisible().catch(() => false)) {
      await page.keyboard.press("Escape");
    }
    await menu.waitFor({ state: "hidden", timeout: 5_000 });
  }
}

async function waitForChannelPermissionUpdate(page, startIndex) {
  return waitFor(async () => {
    const frame = page.receivedFrames.slice(startIndex).find(candidate =>
      candidate.type === "channelUpdated" &&
      String(candidate.channel?.id) === testChannelId &&
      candidate.channel?.permissionHints !== undefined
    );
    return frame ? frameSummary(frame) : null;
  }, "channel permission-hints update", 8_000).catch(() => null);
}

async function waitForMemberItemDetails(page, startIndex, clientId) {
  return waitFor(async () => {
    const frame = page.receivedFrames.slice(startIndex).find(candidate =>
      candidate.type === "itemDetails" &&
      candidate.target?.kind === "member" &&
      Number(candidate.target?.id) === Number(clientId) &&
      candidate.permissions?.member &&
      typeof candidate.permissions.member.canJoinChannel === "boolean"
    );
    return frame ? itemDetailsSummary(frame) : null;
  }, "member itemDetails join capability", 8_000);
}

async function cleanup() {
  evidence.cleanup.observerLiveClient = await cleanupLiveClient(
    observerClient,
    "observer",
  ).catch(error => ({ attempted: true, error: error.message }));
  evidence.cleanup.targetLiveClient = await cleanupLiveClient(
    targetClient,
    "target",
  ).catch(error => ({ attempted: true, error: error.message }));

  await observerPage?.locator("#disconnect-btn").evaluate(button => button.click())
    .catch(() => {});
  await targetPage?.locator("#disconnect-btn").evaluate(button => button.click())
    .catch(() => {});

  evidence.cleanup.observerGroup = await removeClientServerGroup(
    observerClient?.databaseId,
  ).catch(error => ({ attempted: true, error: error.message }));
  evidence.cleanup.targetGroup = await removeClientServerGroup(
    targetClient?.databaseId,
  ).catch(error => ({ attempted: true, error: error.message }));

  await observerContext?.close().catch(() => {});
  await targetContext?.close().catch(() => {});

  evidence.cleanup.observerDisconnect = await waitClientDisconnected(
    observerClient,
    "observer",
    30_000,
  );
  evidence.cleanup.targetDisconnect = await waitClientDisconnected(
    targetClient,
    "target",
    30_000,
  );

  evidence.cleanup.observerDatabase = await deleteClientDatabaseRow(
    observerClient?.databaseId,
    "observer",
  ).catch(error => ({ attempted: true, error: error.message }));
  evidence.cleanup.targetDatabase = await deleteClientDatabaseRow(
    targetClient?.databaseId,
    "target",
  ).catch(error => ({ attempted: true, error: error.message }));
  evidence.cleanup.observerToken = await deletePrivilegeKey(
    "observer",
    observerToken,
  ).catch(error => ({ attempted: true, error: error.message }));
  evidence.cleanup.targetToken = await deletePrivilegeKey(
    "target",
    targetToken,
  ).catch(error => ({ attempted: true, error: error.message }));
  evidence.cleanup.channelPermission = await restoreNeededJoinPower().catch(error => ({
    attempted: true,
    restored: false,
    error: error.message,
  }));
  evidence.cleanup.serverGroupPermissions = await restoreServerGroupPermissions()
    .catch(error => ({
      attempted: true,
      restored: false,
      error: error.message,
    }));
  await browser?.close().catch(() => {});
}

await mkdir(artifactDirectory, { recursive: true });

try {
  evidence.source = await sourceEvidence();
  evidence.fixture = await fixtureEvidence();
  evidence.permission.original = await readNeededJoinPower();
  evidence.fixture.serverGroupPermissions = {
    original: await readServerGroupPermissions(serverGroupPermissionIds),
  };
  await setServerGroupJoinBaseline();
  evidence.permission.temporary = await setNeededJoinPower();

  observerToken = await createPrivilegeKey("observer");
  targetToken = await createPrivilegeKey("target");
  assert.notEqual(observerToken, targetToken);

  browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });

  const observer = await createTrackedPage("observer", observerNickname);
  observerContext = observer.context;
  observerPage = observer.page;
  observerClient = {
    clid: Number(observer.connected.clid),
    uid: observer.connected.uid,
    receivedFrames: observer.receivedFrames,
    sentFrames: observer.sentFrames,
  };
  observerClient.database = await clientInfoByClid(observerClient.clid);
  observerClient.databaseId = observerClient.database?.databaseId;
  assert.equal(
    tsQueryUnescape(observerClient.database?.nickname),
    observerNickname,
    "Observer query lookup must resolve the exact isolated client",
  );
  await redeemPrivilegeKey(observerPage, observerToken, "observer");

  const target = await createTrackedPage("target", targetNickname);
  targetContext = target.context;
  targetPage = target.page;
  targetClient = {
    clid: Number(target.connected.clid),
    uid: target.connected.uid,
    receivedFrames: target.receivedFrames,
    sentFrames: target.sentFrames,
  };
  targetClient.database = await clientInfoByClid(targetClient.clid);
  targetClient.databaseId = targetClient.database?.databaseId;
  assert.equal(
    tsQueryUnescape(targetClient.database?.nickname),
    targetNickname,
    "Target query lookup must resolve the exact isolated client",
  );
  await redeemPrivilegeKey(targetPage, targetToken, "target");

  evidence.clients = {
    observer: {
      clid: observerClient.clid,
      cldbid: observerClient.databaseId,
      nickname: observerNickname,
      uid: observerClient.uid,
      privilegeKeyPrompted: evidence.clients.observer?.privilegeKeyPrompted === true,
      privilegeKeyApplied: evidence.clients.observer?.privilegeKeyApplied === true,
    },
    target: {
      clid: targetClient.clid,
      cldbid: targetClient.databaseId,
      nickname: targetNickname,
      uid: targetClient.uid,
      privilegeKeyPrompted: evidence.clients.target?.privilegeKeyPrompted === true,
      privilegeKeyApplied: evidence.clients.target?.privilegeKeyApplied === true,
    },
  };

  const moveFrameStart = observer.receivedFrames.length;
  await query(
    "move target into restricted test channel",
    `clientmove clid=${targetClient.clid} cid=${testChannelId}`,
  );
  await waitFor(
    async () => (await clientInfoByClid(targetClient.clid))?.channelId === testChannelId,
    "target channel move",
  );
  const movedFrame = await waitFor(
    async () => observer.receivedFrames.slice(moveFrameStart).find(frame =>
      frame.type === "clientMoved" &&
      Number(frame.id) === targetClient.clid &&
      String(frame.cid) === testChannelId
    ),
    "observer clientMoved frame",
  );
  const targetEventStart = observer.receivedFrames.length;
  const permissionUpdateFrame = await waitForChannelPermissionUpdate(
    observer,
    targetEventStart,
  );
  evidence.websocket = {
    observer: {
      permissionDeniedUpdate: permissionUpdateFrame,
    },
    target: {},
  };

  const panel = await openServerEvents(observerPage);
  const deniedDetailsStart = observer.receivedFrames.length;
  const deniedMenu = await openEventMemberMenu(observerPage, targetNickname);
  await deniedMenu.locator('[data-action="findMember"]').waitFor({ state: "visible" });
  await delay(300);
  const deniedItemDetails = await waitForMemberItemDetails(
    observer,
    deniedDetailsStart,
    targetClient.clid,
  );
  evidence.serverInformation.denied = await menuSnapshot(deniedMenu);
  assert.equal(
    deniedItemDetails.canJoinChannel,
    true,
    "Missing or -1 permission hints must preserve the original permissive Join state",
  );
  assert.equal(
    evidence.serverInformation.denied.actions.includes("joinMember"),
    true,
    "Join must stay visible until the server publishes hints that explicitly clear it",
  );
  assert.equal(evidence.serverInformation.denied.actions.includes("findMember"), true);
  await observerPage.screenshot({ path: deniedScreenshotPath, animations: "disabled" });

  const deniedChannelBefore = await currentChannelId(observerPage);
  assert.notEqual(deniedChannelBefore, testChannelId);
  const deniedNotificationsBefore = await notificationSnapshot(observerPage);
  const deniedPageErrorCount = evidence.pageErrors.observer.length;
  const deniedConsoleErrorCount = evidence.consoleErrors.observer.length;
  deniedSentStart = observer.sentFrames.length;
  deniedReceiveStart = observer.receivedFrames.length;
  await deniedMenu.locator('[data-action="joinMember"]').click();
  const deniedJoinRequest = await waitFor(
    async () => observer.sentFrames.slice(deniedSentStart)
      .find(frame => frame.type === "join" && String(frame.cid) === testChannelId),
    "member Join request frame",
  );
  const deniedJoinFailure = await waitFor(
    async () => observer.receivedFrames.slice(deniedReceiveStart)
      .find(frame =>
        (frame.type === "joinFailed" || frame.type === "error") &&
        (
          Number(frame.code) === 2568 ||
          /\((?:id=)?2568\)/.test(String(frame.message ?? ""))
        )
      ),
    "TS3 2568 Join failure",
  );
  await delay(300);
  const deniedNotificationsAfter = await notificationSnapshot(observerPage);
  assert.deepEqual(
    deniedNotificationsAfter,
    deniedNotificationsBefore,
    "TS3 2568 must be completely silent",
  );
  assert.equal(
    await currentChannelId(observerPage),
    deniedChannelBefore,
    "A denied member Join must not change the observer channel",
  );
  assert.equal(
    (await clientInfoByClid(observerClient.clid))?.channelId,
    deniedChannelBefore,
    "TS3 must keep the observer in the source channel after 2568",
  );
  assert.equal(
    evidence.pageErrors.observer.length,
    deniedPageErrorCount,
    "A denied member Join must not create a page error",
  );
  assert.equal(
    evidence.consoleErrors.observer.length,
    deniedConsoleErrorCount,
    "A denied member Join must not create a console error",
  );
  await assertNoVisibleJoiningStatus(observerPage);
  evidence.serverInformation.deniedJoin = {
    request: frameSummary(deniedJoinRequest),
    failure: frameSummary(deniedJoinFailure),
    channelBefore: deniedChannelBefore,
    channelAfter: await currentChannelId(observerPage),
    notificationsBefore: deniedNotificationsBefore,
    notificationsAfter: deniedNotificationsAfter,
  };

  const restoreFrameStart = observer.receivedFrames.length;
  evidence.permission.restoration = await restoreNeededJoinPower();
  const restoredPermissionUpdateFrame = await waitForChannelPermissionUpdate(
    observer,
    restoreFrameStart,
  );
  evidence.websocket.observer.permissionRestoredUpdate =
    restoredPermissionUpdateFrame;

  await reconnectObserverAfterPermissionRestore();
  await createFreshMemberEventAfterReconnect(targetClient);
  await openServerEvents(observerPage);
  const allowedDetailsStart = observer.receivedFrames.length;
  const allowedMenu = await openEventMemberMenu(observerPage, targetNickname);
  await allowedMenu.locator('[data-action="findMember"]').waitFor({ state: "visible" });
  await delay(300);
  const allowedItemDetails = await waitForMemberItemDetails(
    observer,
    allowedDetailsStart,
    targetClient.clid,
  );
  evidence.serverInformation.allowed = await menuSnapshot(allowedMenu);
  assert.equal(allowedItemDetails.canJoinChannel, true);
  assert.equal(
    evidence.serverInformation.allowed.actions.includes("joinMember"),
    true,
    "Join must return after the original channel permission is restored",
  );
  assert.equal(evidence.serverInformation.allowed.actions.includes("findMember"), true);
  await observerPage.screenshot({ path: allowedScreenshotPath, animations: "disabled" });
  const allowedSentStart = observer.sentFrames.length;
  allowedReceiveStart = observer.receivedFrames.length;
  await allowedMenu.locator('[data-action="joinMember"]').click();
  const allowedJoinRequest = await waitFor(
    async () => observer.sentFrames.slice(allowedSentStart)
      .find(frame => frame.type === "join" && String(frame.cid) === testChannelId),
    "allowed member Join request frame",
  );
  const allowedMoveFrame = await waitFor(
    async () => observer.receivedFrames.slice(allowedReceiveStart)
      .find(frame =>
        frame.type === "clientMoved" &&
        Number(frame.id) === observerClient.clid &&
        String(frame.cid) === testChannelId
      ),
    "observer moved into target member channel",
  );
  await waitFor(
    async () => (await clientInfoByClid(observerClient.clid))?.channelId === testChannelId,
    "observer target-channel membership",
  );
  assert.equal(await currentChannelId(observerPage), testChannelId);
  evidence.serverInformation.allowedJoin = {
    request: frameSummary(allowedJoinRequest),
    moved: frameSummary(allowedMoveFrame),
    channelAfter: await currentChannelId(observerPage),
  };
  await closeOpenMenu(observerPage);

  evidence.websocket = {
    observer: {
      receivedFrames: observer.receivedFrames.length,
      sentFrames: observer.sentFrames.length,
      connected: frameSummary(observer.connected),
      clientMoved: frameSummary(movedFrame),
      permissionDeniedUpdate: permissionUpdateFrame,
      permissionRestoredUpdate: restoredPermissionUpdateFrame,
      deniedItemDetails,
      allowedItemDetails,
      deniedJoin: frameSummary(deniedJoinFailure),
      allowedJoinMove: frameSummary(allowedMoveFrame),
    },
    target: {
      receivedFrames: target.receivedFrames.length,
      sentFrames: target.sentFrames.length,
      connected: frameSummary(target.connected),
    },
  };
  evidence.checks = {
    servedSourceMatchesDisk: true,
    observerTokenApplied: evidence.clients.observer.privilegeKeyApplied,
    targetTokenApplied: evidence.clients.target.privilegeKeyApplied,
    targetMovedToRestrictedChannel: true,
    joinVisibleWithPermissivePermissionHints: true,
    joinAttemptDeniedSilentlyByTs3ForNeededJoinPower: true,
    findVisibleWhenJoinPowerDenied: true,
    observerReconnectedWithFreshTs3PermissionCache: true,
    joinVisibleAfterPermissionRestore: true,
    joinClickMovedObserverAfterPermissionRestore: true,
    findVisibleAfterPermissionRestore: true,
    channelPermissionRestored: true,
  };
  assert.deepEqual(evidence.pageErrors.observer, []);
  assert.deepEqual(evidence.pageErrors.target, []);
  assert.deepEqual(evidence.consoleErrors.observer, []);
  assert.deepEqual(evidence.consoleErrors.target, []);
  evidence.passed = true;
} catch (error) {
  evidence.failure = {
    message: error.message,
    stack: error.stack,
  };
  evidence.websocket = {
    observer: {
      ...evidence.websocket?.observer,
      receivedFrames: observerClient?.receivedFrames?.length ?? 0,
      sentFrames: observerClient?.sentFrames?.length ?? 0,
      framesSinceAllowedJoin: allowedReceiveStart === null
        ? []
        : (observerClient?.receivedFrames ?? [])
          .slice(allowedReceiveStart)
          .slice(-40)
          .map(frameSummary),
      sentFramesSinceAllowedJoin: allowedReceiveStart === null
        ? []
        : (observerClient?.sentFrames ?? [])
          .slice(-10)
          .map(frameSummary),
      sentFramesSinceDeniedJoin: deniedSentStart === null
        ? []
        : (observerClient?.sentFrames ?? [])
          .slice(deniedSentStart)
          .slice(-20)
          .map(frameSummary),
      receivedFramesSinceDeniedJoin: deniedReceiveStart === null
        ? []
        : (observerClient?.receivedFrames ?? [])
          .slice(deniedReceiveStart)
          .slice(-40)
          .map(frameSummary),
      channelAndMemberFrames: (observerClient?.receivedFrames ?? [])
        .filter(frame => ["channels", "channelUpdated", "clientEnter", "clientMoved", "clientLeave"]
          .includes(frame.type))
        .slice(-40)
        .map(frame => ({
          ...frameSummary(frame),
          channelCount: Array.isArray(frame.channels) ? frame.channels.length : undefined,
        })),
    },
    target: {
      ...evidence.websocket?.target,
      receivedFrames: targetClient?.receivedFrames?.length ?? 0,
      sentFrames: targetClient?.sentFrames?.length ?? 0,
      channelAndMemberFrames: (targetClient?.receivedFrames ?? [])
        .filter(frame => ["channels", "channelUpdated", "clientEnter", "clientMoved", "clientLeave"]
          .includes(frame.type))
        .slice(-40)
        .map(frameSummary),
    },
  };
  await observerPage?.screenshot({
    path: failureScreenshotPath,
    animations: "disabled",
  }).catch(() => {});
  throw error;
} finally {
  await cleanup();
  fixtureQuery?.close();
  evidence.finishedAt = new Date().toISOString();
  await writeFile(resultPath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify({
    resultPath,
    deniedScreenshotPath,
    allowedScreenshotPath,
    failureScreenshotPath,
    passed: evidence.passed,
    permission: evidence.permission,
    clients: evidence.clients,
    serverInformation: evidence.serverInformation,
    websocket: evidence.websocket,
    checks: evidence.checks,
    cleanup: evidence.cleanup,
    pageErrors: evidence.pageErrors,
    consoleErrors: evidence.consoleErrors,
    failure: evidence.failure,
  }, null, 2));
}
