import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  appendFile,
  mkdir,
  readFile,
  rename,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import { createSerializedQuerySession } from "./query-session.mjs";
import {
  blockingBlockersFor,
  memberStateParityFailures,
} from "./member-state-parity.mjs";
import {
  normalizeClientInfo,
  parseRows,
  tsQueryUnescape,
} from "./ts-query-values.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);
const withQuery = require(
  "E:/Workspace/.cache/ts6-parity-vm-20261203/query-isolated.cjs",
);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const fixtureRoot = "E:/Workspace/.cache/ts6-parity-vm-20261203";
const artifactDirectory = join(repoRoot, "artifacts");
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2044/";
const serverAddress = process.env.TSWEB_LIVE_SERVER || "127.0.0.1:19985";
const cdpUrl = process.env.TS6_CDP_URL || "http://127.0.0.1:39728";
const requireOriginalCdp = process.env.TSWEB_REQUIRE_ORIGINAL_CDP === "1";
const writePaceMs = Math.max(
  0,
  Number(process.env.TSWEB_MEMBER_STATE_WRITE_PACE_MS || 2_500),
);
const runId = randomBytes(4).toString("hex");
const outputStem =
  process.env.TSWEB_MEMBER_STATE_OUTPUT_STEM ||
  `ts6-member-state-live-${new URL(baseUrl).port || "custom"}-${runId}`;
const resultPath = join(artifactDirectory, `${outputStem}.json`);
const screenshotDirectory = join(artifactDirectory, `${outputStem}-screenshots`);
const progressPath = join(artifactDirectory, `${outputStem}.jsonl`);
const statusPath =
  process.env.TSWEB_MEMBER_STATE_STATUS_PATH ||
  join(artifactDirectory, `${outputStem}.status.json`);
const runnerPid = Number(process.env.TSWEB_MEMBER_STATE_RUNNER_PID || 0) || null;
const originalWindowHelperPath = join(
  repoRoot,
  "scripts",
  "original-window-state.ps1",
);
const runExecutable = promisify(execFile);
const requestedThemes = String(
  process.env.TSWEB_MEMBER_STATE_THEMES || "light,dark",
)
  .split(",")
  .map(value => value.trim())
  .filter(Boolean);
const themes = [...new Set(requestedThemes)];
const pageTimeoutMs = 20_000;
const navigationTimeoutMs = 15_000;
const queryTimeoutMs = 10_000;
const webScreenshotTimeoutMs = 30_000;
const originalScreenshotTimeoutMs = Math.max(
  5_000,
  Number(
    process.env.TSWEB_ORIGINAL_SCREENSHOT_TIMEOUT_MS || 30_000,
  ),
);
const cleanupTimeoutMs = 20_000;

const viewport = Object.freeze({
  width: 1280,
  height: 800,
  deviceScaleFactor: 1,
});
const subjectNickname = `Member State Subject ${runId}`;
const observerNickname = `Member State Observer ${runId}`;
// Both clients must render the same language before their text or pixels can be compared.
const fallbackWebLanguage = "en";
let webLanguage = fallbackWebLanguage;
const delay = milliseconds =>
  new Promise(resolve => setTimeout(resolve, milliseconds));

const progress = {
  startedAt: new Date().toISOString(),
  sequence: 0,
  theme: null,
  state: null,
};

// Steps running concurrently share one progress file and one temporary status path.
let progressWrite = Promise.resolve();

// Windows denies a rename while another process has the destination open.
async function replaceStatusFile(temporaryPath, targetPath) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(temporaryPath, targetPath);
      return;
    } catch (error) {
      if (
        error.code === "ENOENT" ||
        attempt >= 5 ||
        !["EPERM", "EBUSY", "EACCES"].includes(error.code)
      ) {
        throw error;
      }
      await delay(25 * attempt);
    }
  }
}

async function checkpoint(step, detail = {}, options = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    runId,
    outputStem,
    runnerPid,
    nodePid: process.pid,
    themes,
    theme: options.theme ?? progress.theme,
    state: options.state ?? progress.state,
    step,
    sequence: ++progress.sequence,
    ...detail,
  };
  const line = `${JSON.stringify(entry)}\n`;
  process.stdout.write(line);
  const write = progressWrite.then(async () => {
    await appendFile(progressPath, line);
    const temporaryStatusPath = `${statusPath}.tmp`;
    await writeFile(
      temporaryStatusPath,
      `${JSON.stringify({
        startedAt: progress.startedAt,
        updatedAt: entry.timestamp,
        runId,
        outputStem,
        runnerPid,
        nodePid: process.pid,
        themes,
        artifact: resultPath,
        screenshots: screenshotDirectory,
        progress: progressPath,
        status: statusPath,
        last: entry,
        finished: options.finished ?? false,
      }, null, 2)}\n`,
    );
    await replaceStatusFile(temporaryStatusPath, statusPath);
  });
  progressWrite = write.catch(() => {});
  try {
    await write;
  } catch (error) {
    process.stderr.write(
      `${JSON.stringify({
        timestamp: new Date().toISOString(),
        runId,
        nodePid: process.pid,
        step: "progress-write-failed",
        originalStep: step,
        error: error.message,
      })}\n`,
    );
  }
}

async function timedStep(step, action, timeoutMs, detail = {}) {
  const startedAt = Date.now();
  await checkpoint(`${step}:start`, { timeoutMs, ...detail });
  let timer;
  try {
    const result = await Promise.race([
      Promise.resolve().then(action),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${step} timed out after ${timeoutMs} ms`)),
          timeoutMs,
        );
      }),
    ]);
    await checkpoint(`${step}:complete`, {
      durationMs: Date.now() - startedAt,
      ...detail,
    });
    return result;
  } catch (error) {
    await checkpoint(`${step}:fail`, {
      durationMs: Date.now() - startedAt,
      error: error.message,
      ...detail,
    });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const memberStateCases = Object.freeze([
  Object.freeze({
    id: "away",
    queryField: "client_away",
    responseField: "away",
    expectedKinds: ["away"],
    writableEntry: "setAway",
  }),
  Object.freeze({
    id: "inputMute",
    queryField: "client_input_muted",
    responseField: "inputMuted",
    expectedKinds: ["inputMuted"],
    writableEntry: "audioState.client_input_muted",
  }),
  Object.freeze({
    id: "outputMute",
    queryField: "client_output_muted",
    responseField: "outputMuted",
    expectedKinds: ["outputMuted"],
    writableEntry: "audioState.client_output_muted",
  }),
  Object.freeze({
    id: "prioritySpeaker",
    queryField: "client_is_priority_speaker",
    responseField: "isPrioritySpeaker",
    expectedKinds: ["prioritySpeaker"],
    writableEntry: null,
    blockReason:
      "Neither the web protocol nor the original TS6 client UI exposes a writable Priority Speaker command. ServerQuery clientupdate cannot update another online client.",
  }),
  Object.freeze({
    id: "channelCommander",
    queryField: "client_is_channel_commander",
    responseField: "isChannelCommander",
    expectedKinds: ["channelCommander"],
    writableEntry: "itemAction.toggleChannelCommander",
  }),
]);

const baselinePatch = Object.freeze({
  client_away: "0",
  client_input_muted: "0",
  client_output_muted: "0",
  client_is_channel_commander: "0",
});

const evidence = {
  kind: "member-state-live-browser",
  startedAt: new Date().toISOString(),
  baseUrl,
  serverAddress,
  cdpUrl,
  runId,
  viewport,
  themes,
  requireOriginalCdp,
  runtimeConfig: null,
  source: {},
  fixture: {},
  actors: {
    observerNickname,
    subjectNickname,
  },
  originalCdp: {
    required: requireOriginalCdp,
    attempts: [],
    windowRestores: [],
  },
  language: {
    originalLocale: null,
    webLanguage,
    source: "fallback",
    error: null,
  },
  themesEvidence: {},
  errors: [],
  pageErrors: [],
  consoleErrors: [],
  cleanup: {},
  passed: false,
};

let fixtureQuery;
let webBrowser;
let antiFloodFixture;
let nextRequestId = 1_000;
let originalRestoreState = null;

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function getFixtureQuery() {
  fixtureQuery ??= createSerializedQuerySession(
    () => withQuery.open(fixtureRoot),
  );
  return fixtureQuery;
}

async function query(label, command) {
  return timedStep(
    `query:${label}`,
    () => getFixtureQuery().send(label, command),
    queryTimeoutMs,
    { label },
  );
}

function resetFixtureQuery() {
  return fixtureQuery?.reset() ?? { closed: false, resetCount: 0 };
}

async function waitFor(test, label, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const value = await test();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }
  const suffix = lastError ? `; last error: ${lastError.message}` : "";
  throw new Error(`Timed out waiting for ${label}${suffix}`);
}

async function waitForFrame(frames, start, predicate, timeout = 15_000) {
  return waitFor(
    () => frames.slice(start).find(predicate),
    "live TeamSpeak member-state frame",
    timeout,
  );
}

function bridgeMemberEntry(frames, clid) {
  for (let index = frames.length - 1; index >= 0; index -= 1) {
    const frame = frames[index];
    if (frame.type !== "clients") continue;
    return frame.clients.find(member => Number(member.id) === clid) ?? null;
  }
  return null;
}

async function readClientInfo(clid) {
  if (!Number.isInteger(Number(clid)) || Number(clid) <= 0) return null;
  try {
    const output = await query(
      `read member-state client ${clid}`,
      `clientinfo clid=${Number(clid)}`,
    );
    return normalizeClientInfo(parseRows(output)[0], { clid });
  } catch (error) {
    if (error.code === 512 || error.code === 1281) return null;
    throw error;
  }
}

async function findClientByNickname(nickname) {
  const output = await query(
    `find member-state client ${nickname}`,
    `clientfind pattern=${nickname.replaceAll(" ", "\\s")}`,
  );
  const rows = parseRows(output);
  const row = rows.find(candidate =>
    rowClientNickname(candidate) === nickname
  );
  if (!row?.clid) return null;
  return readClientInfo(Number(row.clid));
}

function rowClientNickname(row) {
  return tsQueryUnescape(row.client_nickname || "");
}

async function waitClientByNickname(nickname, timeout = 20_000) {
  return waitFor(
    () => findClientByNickname(nickname),
    `client ${nickname} on the isolated server`,
    timeout,
  );
}

async function waitClientPatch(clid, patch, label) {
  return waitFor(
    async () => {
      const info = await readClientInfo(clid);
      if (!info) return null;
      const matches = Object.entries(patch).every(([key, value]) => {
        const caseConfig = memberStateCases.find(item =>
          item.queryField === key
        );
        if (!caseConfig) {
          if (key === "client_away") return info.away === (value === "1");
          return false;
        }
        return info[caseConfig.responseField] === (value === "1");
      });
      return matches ? info : null;
    },
    `query readback ${JSON.stringify(patch)}`,
    12_000,
  );
}

function allocateRequestId() {
  nextRequestId += 1;
  return nextRequestId;
}

async function sendSubjectCommand(
  transport,
  command,
  replyPredicate,
  label,
) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const start = transport.frames.length;
    const sent = await timedStep(
      `web:socket:${label}:send`,
      () => transport.page.evaluate(payload => {
        const sockets = globalThis.__tswebSocketInstances || [];
        const socket = [...sockets].reverse().find(candidate =>
          candidate.readyState === WebSocket.OPEN
        );
        if (!socket) return false;
        socket.send(payload);
        return true;
      }, JSON.stringify(command)),
      pageTimeoutMs + 1_000,
      { label },
    );
    assert.equal(sent, true, `${label} requires an open web socket`);
    const reply = await waitForFrame(
      transport.frames,
      start,
      replyPredicate,
    );
    if (!reply.error && !reply.failure) return reply;
    if (reply.code === 524 && attempt < 3) {
      await delay(8_000);
      continue;
    }
    throw new Error(
      `${label} failed${reply.code === undefined ? "" : ` with code ${reply.code}`}: ` +
      (reply.error || reply.failure),
    );
  }
  throw new Error(`${label} exhausted its retry budget`);
}

async function sendAudioState(transport, patch) {
  const requestId = allocateRequestId();
  const reply = await sendSubjectCommand(
    transport,
    { type: "audioState", requestId, ...patch },
    frame =>
      frame.type === "audioStateResult" &&
      frame.requestId === requestId,
    `audioState ${JSON.stringify(patch)}`,
  );
  return { requestId, reply };
}

async function sendAwayState(transport, away, message) {
  const requestId = allocateRequestId();
  const reply = await sendSubjectCommand(
    transport,
    {
      type: "setAway",
      requestId,
      away,
      ...(away && message !== undefined ? { message } : {}),
    },
    frame =>
      frame.type === "setAwayResult" &&
      frame.requestId === requestId,
    `setAway ${away}`,
  );
  return { requestId, reply };
}

async function sendChannelCommander(transport, client, active) {
  const requestId = allocateRequestId();
  const target = {
    kind: "member",
    id: client.clid,
    ...(client.uid ? { uid: client.uid } : {}),
  };
  const reply = await sendSubjectCommand(
    transport,
    {
      type: "itemAction",
      target,
      requestId,
      action: "toggleChannelCommander",
      value: active ? "1" : "0",
    },
    frame =>
      frame.type === "itemActionResult" &&
      frame.requestId === requestId &&
      frame.action === "toggleChannelCommander",
    `channel commander ${active ? "on" : "off"}`,
  );
  return { requestId, target, reply };
}

async function writeMemberState(transport, client, stateCase, active) {
  if (writePaceMs > 0) await delay(writePaceMs);
  switch (stateCase.id) {
    case "away":
      return {
        transport: "web-socket:setAway",
        ...await sendAwayState(
          transport,
          active,
          active ? "Member state parity capture" : undefined,
        ),
      };
    case "inputMute":
      return {
        transport: "web-socket:audioState",
        ...await sendAudioState(transport, {
          client_input_muted: active,
        }),
      };
    case "outputMute":
      return {
        transport: "web-socket:audioState",
        ...await sendAudioState(transport, {
          client_output_muted: active,
        }),
      };
    case "channelCommander":
      return {
        transport: "web-socket:itemAction",
        ...await sendChannelCommander(transport, client, active),
      };
    default:
      throw new Error(
        `No writable transport is available for ${stateCase.id}`,
      );
  }
}

async function runtimeEvidence() {
  const [response, diskMain] = await Promise.all([
    timedStep(
      "runtime:api-config:request",
      () => fetch(new URL("api/config", baseUrl), {
        signal: AbortSignal.timeout(navigationTimeoutMs),
      }),
      navigationTimeoutMs + 1_000,
    ),
    readFile(join(repoRoot, "public/js/main.js")),
  ]);
  assert.equal(response.ok, true, "Candidate api/config must be available");
  const config = await response.json();
  assert.equal(
    config.serverAddressLocked,
    false,
    "Member-state live capture requires an unlocked candidate address",
  );
  const servedResponse = await timedStep(
    "runtime:served-main:request",
    () => fetch(new URL("js/main.js", baseUrl), {
      signal: AbortSignal.timeout(navigationTimeoutMs),
    }),
    navigationTimeoutMs + 1_000,
  );
  assert.equal(servedResponse.ok, true, "Candidate main.js must be available");
  const servedMain = Buffer.from(await servedResponse.arrayBuffer());
  assert.equal(
    sha256(servedMain),
    sha256(diskMain),
    "The candidate is not serving the checked-out main.js",
  );
  evidence.runtimeConfig = config;
  evidence.source = {
    mainJs: {
      bytes: diskMain.length,
      sha256: sha256(diskMain),
      servedMatchesDisk: true,
    },
  };
}

async function fixtureEvidence() {
  const serverInfo = await query("identify member-state fixture", "serverinfo");
  assert.match(serverInfo, /\bvirtualserver_port=19985\b/);
  assert.match(serverInfo, /\bvirtualserver_platform=Linux\b/);
  const queryToolPath = join(fixtureRoot, "query-isolated.cjs");
  const authPath = join(fixtureRoot, "query-auth.json");
  evidence.fixture = {
    queryTool: {
      path: queryToolPath,
      sha256: sha256(await readFile(queryToolPath)),
    },
    auth: {
      path: authPath,
      sha256: sha256(await readFile(authPath)),
    },
    server: {
      port: Number(
        serverInfo.match(/\bvirtualserver_port=(\d+)/)?.[1] || 0,
      ),
      platform:
        serverInfo.match(/\bvirtualserver_platform=([^ ]+)/)?.[1] || "",
      version:
        serverInfo.match(/\bvirtualserver_version=([^ ]+)/)?.[1] || "",
    },
  };
}

async function configureIsolatedAntiFlood() {
  const serverInfo = await query(
    "read isolated anti-flood settings",
    "serverinfo",
  );
  const original = {
    commandBlock:
      serverInfo.match(
        /\bvirtualserver_antiflood_points_needed_command_block=(\d+)/,
      )?.[1] || null,
    tickReduce:
      serverInfo.match(
        /\bvirtualserver_antiflood_points_tick_reduce=(\d+)/,
      )?.[1] || null,
  };
  assert.match(
    original.commandBlock || "",
    /^\d+$/,
    "The isolated server command anti-flood threshold is unavailable",
  );
  const temporaryCommandBlock = 5_000;
  const fixture = {
    original,
    temporary: {
      commandBlock: temporaryCommandBlock,
      tickReduce: original.tickReduce,
    },
    applied: false,
    restored: false,
  };
  evidence.fixture.antiFlood = fixture;
  await query(
    "raise isolated anti-flood threshold for paced capture",
    "serveredit virtualserver_antiflood_points_needed_command_block=" +
      temporaryCommandBlock,
  );
  fixture.applied = true;
  const readback = await query(
    "verify isolated anti-flood threshold",
    "serverinfo",
  );
  assert.match(
    readback,
    new RegExp(
      `\\bvirtualserver_antiflood_points_needed_command_block=${temporaryCommandBlock}\\b`,
    ),
    "The isolated server anti-flood override did not apply",
  );
  return fixture;
}

async function runQueryWithRetries(label, command, attempts = 3) {
  const results = [];
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const startedAt = new Date().toISOString();
    try {
      const output = await query(label, command);
      results.push({
        attempt,
        startedAt,
        finishedAt: new Date().toISOString(),
        ok: true,
        output,
      });
      return { ok: true, output, attempts: results };
    } catch (error) {
      results.push({
        attempt,
        startedAt,
        finishedAt: new Date().toISOString(),
        ok: false,
        error: error.message,
        code: error.code ?? null,
        querySessionReset: error.querySessionReset ?? null,
      });
      if (attempt < attempts) await delay(250 * attempt);
    }
  }
  return {
    ok: false,
    error: results.at(-1)?.error || `${label} failed`,
    attempts: results,
  };
}

async function restoreIsolatedAntiFlood(fixture) {
  if (!fixture?.applied || fixture.restored) return;
  assert.match(
    fixture.original.commandBlock || "",
    /^\d+$/,
    "Cannot restore the original isolated anti-flood threshold",
  );
  const edit = await runQueryWithRetries(
    "restore isolated anti-flood threshold",
    "serveredit virtualserver_antiflood_points_needed_command_block=" +
      fixture.original.commandBlock,
  );
  const readback = await runQueryWithRetries(
    "verify restored isolated anti-flood threshold",
    "serverinfo",
  );
  const restored =
    readback.ok &&
    new RegExp(
      `\\bvirtualserver_antiflood_points_needed_command_block=${fixture.original.commandBlock}\\b`,
    ).test(readback.output);
  fixture.restore = {
    edit,
    readback,
    verified: restored,
  };
  assert.equal(
    restored,
    true,
    "The original isolated anti-flood threshold was not restored",
  );
  fixture.restored = true;
}

async function installPermissionFixture(client) {
  const name = `F04State${runId}`;
  const fixture = {
    name,
    groupId: null,
    clientDatabaseId: client.databaseId,
    permission: "b_client_use_channel_commander",
    created: false,
    permissionAdded: false,
    memberAssigned: false,
    permissionReadback: null,
    cleanup: null,
  };
  evidence.fixture.permissionProbe = fixture;
  try {
    const created = await query(
      "create member-state permission group",
      `servergroupadd name=${name} type=1`,
    );
    fixture.groupId = parseRows(created)[0]?.sgid || null;
    assert.match(
      fixture.groupId || "",
      /^\d+$/,
      "Temporary server group ID was not returned",
    );
    fixture.created = true;
    await query(
      "grant channel commander permission",
      `servergroupaddperm sgid=${fixture.groupId} ` +
        "permsid=b_client_use_channel_commander permvalue=1 " +
        "permnegated=0 permskip=0",
    );
    fixture.permissionAdded = true;
    await query(
      "assign temporary permission group",
      `servergroupaddclient sgid=${fixture.groupId} ` +
        `cldbid=${client.databaseId}`,
    );
    fixture.memberAssigned = true;
    await delay(1_000);
    try {
      fixture.permissionReadback = parseRows(await query(
        "verify channel commander permission",
        `clientgetpermission cldbid=${client.databaseId} ` +
          "permsid=b_client_use_channel_commander",
      ))[0] || null;
    } catch (error) {
      if (Number(error.code) !== 256) throw error;
      fixture.permissionReadback = {
        supported: false,
        error: error.message,
        fallbackVerification:
          "The real toggleChannelCommander write result is authoritative",
      };
    }
    return fixture;
  } catch (error) {
    fixture.error = error.message;
    await removePermissionFixture(fixture).catch(() => {});
    throw error;
  }
}

async function removePermissionFixture(fixture) {
  if (!fixture?.groupId) {
    if (fixture) {
      fixture.cleanup = {
        attempted: false,
        memberRemoved: false,
        groupDeleted: false,
        verified: false,
        steps: [],
        errors: ["temporary permission group ID is unavailable"],
      };
    }
    return fixture?.cleanup ?? null;
  }
  const cleanup = {
    attempted: true,
    memberRemoved: false,
    groupDeleted: false,
    verified: false,
    steps: [],
    errors: [],
  };
  fixture.cleanup = cleanup;

  const removeMember = await runQueryWithRetries(
    "remove temporary member-state permission membership",
    `servergroupdelclient sgid=${fixture.groupId} ` +
      `cldbid=${fixture.clientDatabaseId}`,
  );
  cleanup.steps.push({ operation: "removeMember", ...removeMember });
  const verifyMember = await runQueryWithRetries(
    "verify temporary member-state permission removal",
    `servergroupclientlist sgid=${fixture.groupId}`,
  );
  cleanup.steps.push({ operation: "verifyMember", ...verifyMember });
  cleanup.memberRemoved =
    verifyMember.ok && verifyMember.output.trim() === "";
  if (!cleanup.memberRemoved) {
    cleanup.errors.push(
      `member: ${verifyMember.error || "membership remains present"}`,
    );
  }

  const deleteGroup = await runQueryWithRetries(
    "delete temporary member-state permission group",
    `servergroupdel sgid=${fixture.groupId} force=1`,
  );
  cleanup.steps.push({ operation: "deleteGroup", ...deleteGroup });
  const verifyGroup = await runQueryWithRetries(
    "verify temporary member-state permission group deletion",
    "servergrouplist",
  );
  cleanup.steps.push({ operation: "verifyGroup", ...verifyGroup });
  cleanup.groupDeleted =
    verifyGroup.ok &&
    !new RegExp(
      `(?:^|\\|)sgid=${fixture.groupId}(?:\\s|\\||$)`,
    ).test(verifyGroup.output);
  if (!cleanup.groupDeleted) {
    cleanup.errors.push(
      `group: ${verifyGroup.error || "temporary group remains present"}`,
    );
  }
  cleanup.verified = cleanup.memberRemoved && cleanup.groupDeleted;
  return cleanup;
}

async function enterGuestApp(page) {
  await timedStep(
    "web:navigate",
    () => page.goto(baseUrl, { timeout: navigationTimeoutMs }),
    navigationTimeoutMs + 1_000,
    { url: baseUrl },
  );
  const getStarted = page.locator("#entry-get-started");
  const getStartedVisible = await timedStep(
    "web:entry:get-started:visible",
    () => getStarted.isVisible({ timeout: pageTimeoutMs }).catch(() => false),
    pageTimeoutMs + 1_000,
  );
  if (getStartedVisible) {
    await timedStep(
      "web:entry:get-started:click",
      () => getStarted.click({ timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
    );
    await timedStep(
      "web:entry:terms:wait",
      () => page.locator("#entry-terms-actions:not([hidden])").waitFor({
        state: "visible",
        timeout: pageTimeoutMs,
      }),
      pageTimeoutMs + 1_000,
    );
    await timedStep(
      "web:entry:terms:scroll",
      () => page.evaluate(() => {
        const scroller = document.querySelector("#entry-terms-scroll");
        scroller.scrollTop = scroller.scrollHeight;
        scroller.dispatchEvent(new Event("scroll"));
      }),
      pageTimeoutMs + 1_000,
    );
    await timedStep(
      "web:entry:terms:accept",
      () => page.locator("#entry-terms-accept").click({
        timeout: pageTimeoutMs,
      }),
      pageTimeoutMs + 1_000,
    );
    await timedStep(
      "web:entry:account:wait",
      () => page.locator("#entry-stage-account").waitFor({
        state: "visible",
        timeout: pageTimeoutMs,
      }),
      pageTimeoutMs + 1_000,
    );
  }
  const createAccount = page.locator("#entry-create-account");
  const createAccountVisible = await timedStep(
    "web:entry:create-account:visible",
    () => createAccount.isVisible({ timeout: pageTimeoutMs }).catch(() => false),
    pageTimeoutMs + 1_000,
  );
  if (createAccountVisible) {
    await timedStep(
      "web:entry:create-account:click",
      () => createAccount.click({ timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
    );
  }
  const continueGuest = page.locator("#entry-continue-guest");
  const continueGuestVisible = await timedStep(
    "web:entry:continue-guest:visible",
    () => continueGuest.isVisible({ timeout: pageTimeoutMs }).catch(() => false),
    pageTimeoutMs + 1_000,
  );
  if (continueGuestVisible) {
    await timedStep(
      "web:entry:continue-guest:click",
      () => continueGuest.click({ timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
    );
    await timedStep(
      "web:entry:theme:wait",
      () => page.locator("#entry-stage-theme").waitFor({
        state: "visible",
        timeout: pageTimeoutMs,
      }),
      pageTimeoutMs + 1_000,
    );
    await timedStep(
      "web:entry:theme-continue:click",
      () => page.locator("#entry-theme-continue").click({
        timeout: pageTimeoutMs,
      }),
      pageTimeoutMs + 1_000,
    );
    await timedStep(
      "web:entry:finish:wait",
      () => page.locator("#entry-stage-finish").waitFor({
        state: "visible",
        timeout: pageTimeoutMs,
      }),
      pageTimeoutMs + 1_000,
    );
    await timedStep(
      "web:entry:finish-setup:click",
      () => page.locator("#entry-finish-setup").click({
        timeout: pageTimeoutMs,
      }),
      pageTimeoutMs + 1_000,
    );
  }
  await timedStep(
    "web:entry:nickname:wait",
    () => page.locator("#f-nickname").waitFor({
      state: "visible",
      timeout: pageTimeoutMs,
    }),
    pageTimeoutMs + 1_000,
  );
}

async function connectClient(page, nickname, frames) {
  const start = frames.length;
  await enterGuestApp(page);
  await timedStep(
    "web:connection:nickname:fill",
    () => page.locator("#f-nickname").fill(nickname, {
      timeout: pageTimeoutMs,
    }),
    pageTimeoutMs + 1_000,
  );
  const addressInput = page.locator("#f-addr");
  const addressEditable = await timedStep(
    "web:connection:address:editable",
    () => addressInput.isEditable({ timeout: pageTimeoutMs }),
    pageTimeoutMs + 1_000,
  );
  if (addressEditable) {
    await timedStep(
      "web:connection:address:fill",
      () => addressInput.fill(serverAddress, { timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
      { serverAddress },
    );
  }
  await timedStep(
    "web:connection:connect:click",
    () => page.locator("#connect-btn").click({ timeout: pageTimeoutMs }),
    pageTimeoutMs + 1_000,
  );
  const connected = await waitForFrame(
    frames,
    start,
    frame => frame.type === "connected",
  );
  await timedStep(
    "web:connection:channel-ready:wait",
    () => page.locator("#channel-tree .channel-item.is-current").first().waitFor({
      state: "visible",
      timeout: pageTimeoutMs,
    }),
    pageTimeoutMs + 1_000,
  );
  const privilegeKeyCancel = page.locator("#privilege-key-cancel");
  const privilegeKeyCancelVisible = await timedStep(
    "web:connection:privilege-key:visible",
    () => privilegeKeyCancel
      .isVisible({ timeout: pageTimeoutMs })
      .catch(() => false),
    pageTimeoutMs + 1_000,
  );
  if (privilegeKeyCancelVisible) {
    await timedStep(
      "web:connection:privilege-key:click",
      () => privilegeKeyCancel.click({ timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
    );
  }
  return connected;
}

function observePage(page, label, pageErrors, consoleErrors) {
  const frames = [];
  const sockets = [];
  const socketUrls = [];
  page.on("pageerror", error =>
    pageErrors.push(`${label}: ${error.message}`)
  );
  page.on("console", message => {
    if (message.type() === "error") {
      consoleErrors.push(`${label}: ${message.text()}`);
    }
  });
  page.on("websocket", socket => {
    sockets.push(socket);
    socketUrls.push(socket.url());
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        frames.push(JSON.parse(payload));
      } catch {
        // Voice packets and non-JSON bridge traffic are outside this contract.
      }
    });
  });
  return { page, frames, sockets, socketUrls };
}

async function selectWebMember(observer, clid, nickname) {
  const member = observer.locator(
    `#channel-tree .tree-person[data-client-id="${clid}"], ` +
      `#client-list > .client-item[data-client-id="${clid}"]`,
  ).first();
  await timedStep(
    "web:member:row:wait",
    () => member.waitFor({ state: "visible", timeout: pageTimeoutMs }),
    pageTimeoutMs + 1_000,
    { clid, nickname },
  );
  await timedStep(
    "web:member:row:click",
    () => member.click({ timeout: pageTimeoutMs }),
    pageTimeoutMs + 1_000,
    { clid, nickname },
  );
  await timedStep(
    "web:member:details:wait",
    () => observer
      .locator("#workspace-item-details .ts-details--member")
      .waitFor({ state: "visible", timeout: pageTimeoutMs }),
    pageTimeoutMs + 1_000,
  );
  await timedStep(
    "web:member:selected-title:wait",
    () => observer.waitForFunction(expected => {
      return document
        .querySelector("#selected-channel-title")
        ?.textContent
        ?.includes(expected);
    }, nickname, { timeout: pageTimeoutMs }),
    pageTimeoutMs + 1_000,
    { nickname },
  );
}

async function waitForWebMemberState(
  observer,
  expectedKinds,
  absentKinds,
  timeout = 12_000,
  step = "web:member-state:wait",
) {
  await timedStep(
    step,
    () => observer.waitForFunction(
      ({ expected, absent }) => {
        const present = new Set(
          [...document.querySelectorAll(
            "#workspace-item-details .ts-client-info-status [data-status-kind]",
          )].map(element => element.getAttribute("data-status-kind")),
        );
        return (
          expected.every(kind => present.has(kind)) &&
          absent.every(kind => !present.has(kind))
        );
      },
      { expected: expectedKinds, absent: absentKinds },
      { timeout },
    ),
    timeout + 1_000,
    { expectedKinds, absentKinds },
  );
}

async function captureWebState(page, stateId, theme) {
  await timedStep(
    `web:state:${theme}:${stateId}:settle`,
    () => page.waitForTimeout(250),
    pageTimeoutMs + 1_000,
    { stateId, theme },
  );
  const state = await timedStep(
    `web:state:${theme}:${stateId}:evaluate`,
    () => page.evaluate(() => {
    const rect = element => {
      if (!element) return null;
      const bounds = element.getBoundingClientRect();
      return {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      };
    };
    const style = element => {
      if (!element) return null;
      const computed = getComputedStyle(element);
      return Object.fromEntries([
        "backgroundColor",
        "borderColor",
        "borderRadius",
        "borderWidth",
        "boxShadow",
        "color",
        "columnGap",
        "display",
        "fontFamily",
        "fontSize",
        "fontWeight",
        "gap",
        "lineHeight",
        "margin",
        "opacity",
        "padding",
        "rowGap",
        "transform",
        "transition",
      ].map(name => [name, computed.getPropertyValue(name)]));
    };
    const card = document.querySelector(
      "#workspace-item-details .ts-client-info-status",
    );
    const rows = [...document.querySelectorAll(
      "#workspace-item-details .ts-client-info-status [data-status-kind]",
    )];
    const details = document.querySelector(
      "#workspace-item-details .ts-details--member",
    );
    return {
      theme: document.documentElement.dataset.themeMode || "",
      title: document
        .querySelector("#selected-channel-title")
        ?.textContent
        ?.trim() || "",
      viewport: {
        width: innerWidth,
        height: innerHeight,
        devicePixelRatio,
      },
      details: {
        rect: rect(details),
        style: style(details),
      },
      card: card ? {
        rect: rect(card),
        style: style(card),
        text: card.innerText.trim(),
      } : null,
      rows: rows.map(row => ({
        kind: row.getAttribute("data-status-kind"),
        key: row.getAttribute("data-status-key"),
        text: row.innerText.trim(),
        className: row.className,
        rect: rect(row),
        style: style(row),
        iconName:
          row.querySelector("svg[name]")?.getAttribute("name") ||
          row.querySelector("ts-icon")?.getAttribute("icon") ||
          row.querySelector("[data-icon]")?.getAttribute("data-icon") ||
          null,
        accessibleText:
          row.getAttribute("aria-label") || row.getAttribute("title") || null,
      })),
      activeAnimations: card
        ? card.getAnimations({ subtree: true }).map(animation => ({
            playState: animation.playState,
            currentTime: animation.currentTime,
            duration: animation.effect?.getTiming().duration ?? null,
          }))
        : [],
    };
    }),
    pageTimeoutMs + 1_000,
    { stateId, theme },
  );
  const viewportPath = join(
    screenshotDirectory,
    `web-${theme}-${stateId}.png`,
  );
  const detailsPath = join(
    screenshotDirectory,
    `web-${theme}-${stateId}-details.png`,
  );
  await timedStep(
    "web:screenshot:viewport",
    () => page.screenshot({
      path: viewportPath,
      animations: "disabled",
      timeout: webScreenshotTimeoutMs,
    }),
    webScreenshotTimeoutMs + 1_000,
    { stateId, theme, screenshotPath: viewportPath },
  );
  await timedStep(
    "web:screenshot:details",
    () => page
      .locator("#workspace-item-details .ts-details--member")
      .screenshot({
        path: detailsPath,
        animations: "disabled",
        timeout: webScreenshotTimeoutMs,
      }),
    webScreenshotTimeoutMs + 1_000,
    { stateId, theme, screenshotPath: detailsPath },
  );
  return {
    state,
    screenshots: {
      viewport: viewportPath,
      details: detailsPath,
    },
  };
}

async function originalUiState(page) {
  return timedStep(
    "original:ui-state:evaluate",
    () => page.evaluate(() => {
    const app = document.querySelector("main")?.__vue__;
    const normalizeTheme = value => {
      const normalized = String(value ?? "").trim().toLowerCase();
      return normalized || null;
    };
    const appTheme = normalizeTheme(app?.currentTheme);
    const bodyBackgroundColor =
      getComputedStyle(document.body).backgroundColor;
    const channels = bodyBackgroundColor
      .match(/[\d.]+/g)
      ?.slice(0, 3)
      .map(Number);
    let bodyTheme = null;
    if (channels?.length === 3) {
      const luminance =
        (0.2126 * channels[0] +
          0.7152 * channels[1] +
          0.0722 * channels[2]) /
        255;
      bodyTheme = luminance < 0.5 ? "dark" : "light";
    }
    return {
      appAvailable: Boolean(app),
      appTheme,
      bodyTheme,
      bodyBackgroundColor,
      route:
        typeof app?.$route?.fullPath === "string"
          ? app.$route.fullPath
          : null,
      theme: appTheme || bodyTheme,
      themeSource: appTheme
        ? "main.__vue__.currentTheme"
        : bodyTheme
          ? "body.backgroundColor"
          : "unknown",
    };
    }),
    pageTimeoutMs + 1_000,
  );
}

async function originalTheme(page) {
  return (await originalUiState(page)).theme || "unknown";
}

async function navigateOriginalRoute(page, route, description) {
  await timedStep(
    `original:navigate:${description}`,
    async () => {
      await page.evaluate(targetRoute => {
        const app = document.querySelector("main")?.__vue__;
        if (!app?.$router?.push) {
          throw new Error("Original TeamSpeak Vue router is unavailable");
        }
        return Promise.resolve(app.$router.push(targetRoute)).then(() => true);
      }, route);
      await page.waitForFunction(expectedRoute => {
        return document.querySelector("main")?.__vue__?.$route?.fullPath ===
          expectedRoute;
      }, route, { timeout: navigationTimeoutMs });
    },
    navigationTimeoutMs + 1_000,
    { description, route },
  );
  return {
    description,
    route,
    reached: true,
  };
}

async function findOriginalThemePickerItem(page, label) {
  const items = page.locator(".tsv-settings-theme-picker-item");
  const matches = await timedStep(
    `original:theme-picker:${label}:read`,
    () => items.evaluateAll((nodes, expectedLabel) => {
      const normalize = value =>
        String(value ?? "")
          .replace(/\s+/g, " ")
          .trim()
          .toLowerCase();
      const expected = normalize(expectedLabel);
      return nodes.flatMap((node, index) => {
        const innerText = node.innerText ?? "";
        const textContent = node.textContent ?? "";
        const accessibleText =
          node.getAttribute("aria-label") || node.getAttribute("title") || "";
        if (
          ![
            normalize(innerText),
            normalize(textContent),
            normalize(accessibleText),
          ].includes(expected)
        ) {
          return [];
        }
        return [{
          index,
          innerText,
          textContent,
          className: node.className,
          outerHTML: node.outerHTML,
        }];
      });
    }, label),
    pageTimeoutMs + 1_000,
    { label },
  );
  const match = matches[0];
  if (!match) {
    throw new Error(`Original TeamSpeak theme picker item "${label}" was not found`);
  }
  return {
    locator: items.nth(match.index),
    detail: match,
  };
}

async function switchOriginalTheme(page, targetTheme) {
  assert.match(targetTheme, /^(light|dark)$/);
  const before = await originalUiState(page);
  const result = {
    requestedTheme: targetTheme,
    source: "main.__vue__.currentTheme",
    before,
    routeNavigation: null,
    routeRestore: null,
    switched: false,
    after: null,
  };
  if (before.theme === targetTheme) {
    result.after = before;
    return result;
  }
  if (!before.route) {
    throw new Error("Original TeamSpeak route could not be captured for theme switching");
  }
  try {
    result.routeNavigation = await navigateOriginalRoute(
      page,
      "/settings?mode=SettingsAppearance",
      "settings appearance",
    );
    const label = targetTheme === "dark" ? "Dark" : "Light";
    const { locator: themeItem, detail: themeItemDetail } =
      await findOriginalThemePickerItem(page, label);
    await timedStep(
      `original:theme-picker:${label}:wait`,
      () => themeItem.waitFor({ state: "visible", timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
      { targetTheme },
    );
    result.itemText = themeItemDetail.innerText.trim();
    result.itemTextContent = themeItemDetail.textContent;
    result.itemClassName = themeItemDetail.className;
    result.itemOuterHTML = themeItemDetail.outerHTML;
    await timedStep(
      `original:theme-picker:${label}:click`,
      () => themeItem.click({ timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
      { targetTheme },
    );
    await timedStep(
      `original:theme:${targetTheme}:wait`,
      () => page.waitForFunction(expectedTheme => {
        return String(
          document.querySelector("main")?.__vue__?.currentTheme ?? "",
        ).trim().toLowerCase() === expectedTheme;
      }, targetTheme, { timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
      { targetTheme },
    );
    result.switched = true;
  } finally {
    const routeAfterSwitch = await originalUiState(page);
    result.routeRestore =
      routeAfterSwitch.route === before.route
        ? {
            description: "pre-switch route",
            route: before.route,
            reached: true,
            unchanged: true,
          }
        : await navigateOriginalRoute(
            page,
            before.route,
            "pre-switch route",
          );
    result.after = await originalUiState(page);
  }
  return result;
}

async function findOriginalMemberLocator(page, nickname, activeOnly = false) {
  const rows = page.locator(
    `.ts-server-tree-item-leaf.client${activeOnly ? ".tsv-active" : ""}`,
  );
  const count = await rows.count();
  for (let index = 0; index < count; index += 1) {
    const row = rows.nth(index);
    const text = await row
      .locator(".ts-client-nick")
      .first()
      .textContent()
      .catch(() => null);
    if (text?.trim() === nickname) return row;
  }
  return null;
}

async function restoreOriginalUiState() {
  if (!originalRestoreState) {
    return {
      attempted: false,
      reason: "original-client-not-attached",
      restored: false,
    };
  }
  const { page, startup } = originalRestoreState;
  const cleanup = {
    attempted: true,
    startup,
    themeSwitch: null,
    routeRestore: null,
    restored: false,
  };
  try {
    if (!page || page.isClosed()) {
      throw new Error("Original TeamSpeak page is no longer available");
    }
    cleanup.themeSwitch = await switchOriginalTheme(page, startup.theme);
    const beforeRoute = await originalUiState(page);
    if (beforeRoute.route !== startup.route) {
      cleanup.routeRestore = await navigateOriginalRoute(
        page,
        startup.route,
        "startup route",
      );
    }
    cleanup.after = await originalUiState(page);
    cleanup.restored =
      cleanup.after.theme === startup.theme &&
      cleanup.after.route === startup.route;
    if (!cleanup.restored) {
      throw new Error(
        `Original client cleanup mismatch: theme=${cleanup.after.theme}, route=${cleanup.after.route}`,
      );
    }
  } catch (error) {
    cleanup.error = error.message;
  }
  return cleanup;
}

function pngDimensions(buffer) {
  if (
    buffer.length < 24 ||
    buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
  ) {
    return null;
  }
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function withTimeout(promise, timeoutMs, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${label} returned nothing within ${timeoutMs} ms`)),
        timeoutMs,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

async function originalWindowMetrics(page) {
  return page.evaluate(() => ({
    outerWidth,
    outerHeight,
    screenX,
    screenY,
    innerWidth,
    innerHeight,
  }));
}

// A minimized Windows window keeps its inner size but reports a tiny outer box
// parked far off-screen. The device-metrics override only changes the inner size.
function originalWindowMinimized(metrics) {
  return Boolean(metrics) && (
    (metrics.outerWidth <= 64 && metrics.outerHeight <= 64) ||
    metrics.screenX <= -10_000 ||
    metrics.screenY <= -10_000
  );
}

async function ensureOriginalWindowRestored(original, reason) {
  const before = await originalWindowMetrics(original.page);
  if (!originalWindowMinimized(before)) {
    return { reason, minimized: false, before };
  }
  const record = { reason, minimized: true, before, restored: false };
  evidence.originalCdp.windowRestores.push(record);
  await checkpoint("original:window:restore:start", { reason, before });
  const { stdout } = await withTimeout(
    runExecutable(
      "powershell.exe",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        originalWindowHelperPath,
        "-CdpPort",
        String(Number(new URL(cdpUrl).port || 80)),
        "-Restore",
      ],
      { timeout: cleanupTimeoutMs, windowsHide: true },
    ),
    cleanupTimeoutMs + 1_000,
    "scripts/original-window-state.ps1",
  );
  record.restore = JSON.parse(
    stdout.trim().split(/\r?\n/).filter(Boolean).at(-1),
  );
  try {
    await waitFor(
      async () =>
        originalWindowMinimized(await originalWindowMetrics(original.page))
          ? null
          : true,
      "restored original window",
      10_000,
    );
  } catch (error) {
    record.error = error.message;
  }
  record.after = await originalWindowMetrics(original.page);
  record.restored = !originalWindowMinimized(record.after);
  await checkpoint(
    record.restored
      ? "original:window:restore:complete"
      : "original:window:restore:fail",
    { reason, restored: record.restored, windowState: record },
  );
  if (!record.restored) {
    throw new Error(
      "Original TeamSpeak window is minimized and SW_RESTORE did not recover it; " +
        "Page.captureScreenshot cannot complete while the window is minimized",
    );
  }
  return record;
}

async function captureOriginalFrame(original, stateId, theme) {
  const label = `${theme} ${stateId}`;
  const windowState = await ensureOriginalWindowRestored(original, label);
  const attempts = [];
  const captureScreenshot = async () => {
    const shot = await withTimeout(
      original.cdp.send("Page.captureScreenshot", { format: "png" }),
      originalScreenshotTimeoutMs,
      "Page.captureScreenshot",
    );
    return {
      png: Buffer.from(shot.data, "base64"),
      method: "captureScreenshot",
    };
  };
  const screencastFrame = async () => {
    let frameHandler;
    const firstFrame = new Promise(resolve => {
      frameHandler = frame => resolve(frame);
      original.cdp.on("Page.screencastFrame", frameHandler);
    });
    try {
      await original.cdp.send("Page.startScreencast", {
        format: "png",
        quality: 100,
        maxWidth: viewport.width,
        maxHeight: viewport.height,
        everyNthFrame: 1,
      });
      const frame = await withTimeout(
        firstFrame,
        originalScreenshotTimeoutMs,
        "Page.startScreencast",
      );
      await original.cdp
        .send("Page.screencastFrameAck", { sessionId: frame.sessionId })
        .catch(() => {});
      return {
        png: Buffer.from(frame.data, "base64"),
        method: "screencast",
        metadata: frame.metadata,
      };
    } finally {
      await original.cdp.send("Page.stopScreencast").catch(() => {});
      original.cdp.off("Page.screencastFrame", frameHandler);
    }
  };
  const attempt = async capture => {
    try {
      return await capture();
    } catch (error) {
      attempts.push(error.message);
      return null;
    }
  };
  // Page.captureScreenshot is the method every other parity script and the web
  // side use, so it remains the baseline and is tried first.
  let captured = await attempt(captureScreenshot);
  if (!captured) {
    // captureScreenshot never returns while the window is minimized; restore and retry once.
    await ensureOriginalWindowRestored(original, `retry ${label}`);
    captured = await attempt(captureScreenshot);
  }
  if (!captured) {
    // Screencast frames keep the geometry but rasterise glyph edges differently,
    // so they are a flagged fallback and never silently replace the baseline.
    captured = await attempt(screencastFrame);
  }
  if (!captured) {
    throw new Error(
      `Original ${label} could not be captured: ${attempts.join("; ")}`,
    );
  }
  const dimensions = pngDimensions(captured.png);
  const size = dimensions
    ? `${dimensions.width}x${dimensions.height}`
    : "not a PNG";
  assert.deepEqual(
    dimensions,
    { width: viewport.width, height: viewport.height },
    `Original ${label} ${captured.method} frame is ${size}, ` +
      `expected ${viewport.width}x${viewport.height}`,
  );
  return { ...captured, dimensions, attempts, windowState };
}

function countCaptureMethods(themeEvidence) {
  const counts = {};
  for (const captured of [
    themeEvidence.baseline,
    ...themeEvidence.transitions,
  ]) {
    const original = captured?.original;
    if (!original?.captured) continue;
    counts[original.captureMethod] = (counts[original.captureMethod] ?? 0) + 1;
  }
  return counts;
}

// The web clients are configured before the original is attached for capture, so the
// original locale is read once up front and drives the web language. Like the other
// original-client connections, this one is left for process exit to clean up.
async function readOriginalLocale() {
  let attached;
  try {
    attached = await chromium.connectOverCDP(cdpUrl, {
      timeout: navigationTimeoutMs,
    });
    const page = attached
      .contexts()
      .flatMap(context => context.pages())
      .find(candidate =>
        candidate.url().startsWith("tsui://default/index.html")
      );
    if (!page) throw new Error("TeamSpeak Client UI page was not found over CDP");
    const locale = await page.evaluate(() => {
      const app = document.querySelector("main")?.__vue__;
      return typeof app?.$i18n?.locale === "string" ? app.$i18n.locale : null;
    });
    if (!locale) throw new Error("Original TeamSpeak locale is unavailable");
    return { locale, error: null };
  } catch (error) {
    return { locale: null, error: error.message };
  }
}

async function attachOriginalCdp(theme, nickname) {
  const attempt = {
    theme,
    nickname,
    connected: false,
    pageFound: false,
    rowFound: false,
    selected: false,
    error: null,
  };
  evidence.originalCdp.attempts.push(attempt);
  let attached;
  try {
    attached = await timedStep(
      `original:cdp:${theme}:connect`,
      () => chromium.connectOverCDP(cdpUrl, {
        timeout: navigationTimeoutMs,
      }),
      navigationTimeoutMs + 1_000,
      { cdpUrl, theme },
    );
    attempt.connected = true;
    const page = attached
      .contexts()
      .flatMap(context => context.pages())
      .find(candidate =>
        candidate.url().startsWith("tsui://default/index.html")
      );
    if (!page) throw new Error("TeamSpeak Client UI page was not found over CDP");
    attempt.pageFound = true;
    const startup = await timedStep(
      `original:cdp:${theme}:startup-state`,
      () => originalUiState(page),
      pageTimeoutMs + 1_000,
    );
    attempt.originalTheme = startup.theme || "unknown";
    attempt.originalThemeSource = startup.themeSource;
    attempt.originalRoute = startup.route;
    if (!originalRestoreState) {
      originalRestoreState = { page, startup };
      evidence.originalCdp.startup = startup;
    }
    attempt.themeSwitch = await switchOriginalTheme(page, theme);
    const detectedTheme = await originalTheme(page);
    attempt.themeObserved = detectedTheme;
    assert.equal(
      detectedTheme,
      theme,
      "Original client theme did not change through its appearance UI",
    );
    const cdp = await timedStep(
      `original:cdp:${theme}:session`,
      () => page.context().newCDPSession(page),
      pageTimeoutMs + 1_000,
    );
    // Restoring here also keeps Playwright's actionability waits from slowing
    // down on the frames a minimized window produces.
    attempt.windowState = await timedStep(
      `original:cdp:${theme}:window`,
      () => ensureOriginalWindowRestored({ page }, `${theme}:attach`),
      cleanupTimeoutMs * 2 + 15_000,
    );
    await timedStep(
      `original:cdp:${theme}:metrics`,
      () => cdp.send("Emulation.setDeviceMetricsOverride", {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: viewport.deviceScaleFactor,
        mobile: false,
      }),
      pageTimeoutMs + 1_000,
      viewport,
    );
    await timedStep(
      `original:cdp:${theme}:metrics-settle`,
      () => page.waitForTimeout(250),
      pageTimeoutMs + 1_000,
      { theme },
    );
    await timedStep(
      `original:member:${nickname}:row-wait`,
      () => page.waitForFunction(expected => {
        return [...document.querySelectorAll(
          ".ts-server-tree-item-leaf.client",
        )].some(row =>
          row.querySelector(".ts-client-nick")?.textContent?.trim() === expected
        );
      }, nickname, { timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
      { nickname },
    );
    const row = await timedStep(
      `original:member:${nickname}:find`,
      () => findOriginalMemberLocator(page, nickname),
      pageTimeoutMs + 1_000,
      { nickname },
    );
    if (!row) {
      throw new Error(
        `Original client member row was not found for exact nickname ${nickname}`,
      );
    }
    attempt.rowFound = true;
    await timedStep(
      `original:member:${nickname}:scroll`,
      () => row.scrollIntoViewIfNeeded({
        timeout: pageTimeoutMs,
      }),
      pageTimeoutMs + 1_000,
      { nickname },
    );
    await timedStep(
      `original:member:${nickname}:click`,
      () => row.click({ button: "left", timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
      { nickname },
    );
    await timedStep(
      `original:member:${nickname}:details-wait`,
      () => page
        .locator(".tsv-client-info")
        .first()
        .waitFor({ state: "visible", timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
    );
    attempt.detailsVisible = true;
    await timedStep(
      `original:member:${nickname}:active-wait`,
      () => page.waitForFunction(expected => {
        return [...document.querySelectorAll(
          ".ts-server-tree-item-leaf.client.tsv-active",
        )].some(candidate =>
          candidate.querySelector(".ts-client-nick")?.textContent?.trim() ===
          expected
        );
      }, nickname, { timeout: pageTimeoutMs }),
      pageTimeoutMs + 1_000,
      { nickname },
    );
    attempt.activeRowVisible = true;
    attempt.selected = true;
    return { attached, page, cdp, reason: null };
  } catch (error) {
    attempt.error = error.message;
    return { attached: null, page: null, reason: `cdp-unavailable:${error.message}` };
  }
}

async function captureOriginalState(original, stateId, theme) {
  if (!original.page || !original.cdp) {
    return {
      captured: false,
      reason: original.reason || "original-client-unavailable",
    };
  }
  const page = original.page;
  await timedStep(
    `original:state:${theme}:${stateId}:settle`,
    () => page.waitForTimeout(250),
    pageTimeoutMs + 1_000,
    { stateId, theme },
  );
  const rawState = await timedStep(
    `original:state:${theme}:${stateId}:evaluate`,
    () => page.evaluate(() => {
    const rect = element => {
      if (!element) return null;
      const bounds = element.getBoundingClientRect();
      return {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      };
    };
    const style = element => {
      if (!element) return null;
      const computed = getComputedStyle(element);
      return Object.fromEntries([
        "backgroundColor",
        "borderColor",
        "borderRadius",
        "borderWidth",
        "boxShadow",
        "color",
        "columnGap",
        "display",
        "fontFamily",
        "fontSize",
        "fontWeight",
        "gap",
        "lineHeight",
        "margin",
        "opacity",
        "padding",
        "rowGap",
        "transform",
        "transition",
      ].map(name => [name, computed.getPropertyValue(name)]));
    };
    const card = document.querySelector(".ts-client-info-status");
    const rows = [...document.querySelectorAll(
      ".ts-client-info-status .tsv-item",
    )];
    return {
      viewport: {
        width: innerWidth,
        height: innerHeight,
        devicePixelRatio,
      },
      body: {
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        color: getComputedStyle(document.body).color,
      },
      card: card ? {
        rect: rect(card),
        style: style(card),
        text: card.innerText.trim(),
      } : null,
      rows: rows.map(row => {
        const icon =
          row.querySelector("svg[name]") ||
          row.querySelector("svg.tsv-icon") ||
          row.querySelector("ts-icon") ||
          row.querySelector("[data-icon]");
        return {
          text: row.innerText.trim(),
          className: String(row.className ?? ""),
          rect: rect(row),
          style: style(row),
          iconName:
            icon?.getAttribute("name") ||
            icon?.getAttribute("icon") ||
            icon?.getAttribute("data-icon") ||
            (typeof icon?.className === "string"
              ? icon.className
              : icon?.className?.baseVal) ||
            null,
          accessibleText:
            row.getAttribute("aria-label") || row.getAttribute("title") || null,
        };
      }),
      activeAnimations: card
        ? card.getAnimations({ subtree: true }).map(animation => ({
            playState: animation.playState,
            currentTime: animation.currentTime,
            duration: animation.effect?.getTiming().duration ?? null,
          }))
        : [],
    };
    }),
    pageTimeoutMs + 1_000,
    { stateId, theme },
  );
  const ui = await timedStep(
    `original:state:${theme}:${stateId}:ui`,
    () => originalUiState(page),
    pageTimeoutMs + 1_000,
    { stateId, theme },
  );
  const state = {
    ...rawState,
    theme: ui.theme,
    route: ui.route,
    rows: rawState.rows.map(row => ({
      ...row,
      statusKind: classifyOriginalStatusRow(row),
    })),
  };
  const screenshotPath = join(
    screenshotDirectory,
    `original-${theme}-${stateId}.png`,
  );
  const captured = await timedStep(
    `original:screenshot:${theme}:${stateId}`,
    () => captureOriginalFrame(original, stateId, theme),
    originalScreenshotTimeoutMs * 3 + cleanupTimeoutMs * 2 + 45_000,
    { stateId, theme, screenshotPath },
  );
  await writeFile(screenshotPath, captured.png);
  await checkpoint(`original:screenshot:${theme}:${stateId}:method`, {
    stateId,
    theme,
    captureMethod: captured.method,
    screenshotBytes: captured.png.length,
    screenshotDimensions: captured.dimensions,
    captureAttempts: captured.attempts,
  });
  return {
    captured: true,
    state,
    screenshotPath,
    screenshotBytes: captured.png.length,
    screenshotDimensions: captured.dimensions,
    captureMethod: captured.method,
    captureAttempts: captured.attempts,
    windowState: captured.windowState,
    ...(captured.metadata ? { screenshotMetadata: captured.metadata } : {}),
  };
}

function expectedStatusPresent(state, kinds) {
  const present = new Set((state?.rows || []).map(row => row.kind));
  return kinds.every(kind => present.has(kind));
}

const originalStatusMatchers = Object.freeze({
  away: ["away", "离开", "暂离"],
  inputMuted: [
    "microphone",
    "input",
    "muted",
    "麦克风已禁用",
    "麦克风已静音",
    "麦克风静音",
    "输入静音",
  ],
  outputMuted: [
    "speaker",
    "headphone",
    "output",
    "muted",
    "音频输出",
    "扬声器",
    "输出静音",
  ],
  prioritySpeaker: [
    "priority speaker",
    "优先发言者",
    "优先说话者",
  ],
  channelCommander: [
    "channel commander",
    "频道指挥官",
    "频道司令",
  ],
});

function classifyOriginalStatusRow(row) {
  const className = String(row.className || "").toLowerCase();
  const iconName = String(row.iconName || "").toLowerCase();
  const text = [
    row.text,
    row.accessibleText,
  ].filter(Boolean).join(" ").toLowerCase();
  const classTokens = new Set(className.split(/\s+/).filter(Boolean));
  if (classTokens.has("input-muted")) return "inputMuted";
  if (classTokens.has("output-muted")) return "outputMuted";
  if (/priority[-_ ]speaker/.test(iconName)) return "prioritySpeaker";
  if (/channel[-_ ]commander/.test(iconName)) return "channelCommander";
  if (/(^|[-_ ])away($|[-_ ])/.test(iconName)) return "away";
  if (/(microphone|input)([-_ ]muted|[-_ ]slash|muted)?/.test(iconName)) {
    return "inputMuted";
  }
  if (/(speaker|headphone|output)([-_ ]muted|[-_ ]slash|muted)?/.test(iconName)) {
    return "outputMuted";
  }
  const signature = `${iconName} ${text}`;
  for (const [kind, matchers] of Object.entries(originalStatusMatchers)) {
    if (matchers.some(matcher => signature.includes(matcher))) return kind;
  }
  return null;
}

function matchingOriginalStatusRows(originalRows, kinds) {
  const classifiedRows = originalRows.map(row => ({
    ...row,
    statusKind:
      row.statusKind ||
      classifyOriginalStatusRow(row),
  }));
  return Object.fromEntries(kinds.map(kind => [
    kind,
    classifiedRows.filter(row => row.statusKind === kind),
  ]));
}

function rectDelta(first, second) {
  if (!first || !second) return null;
  return Object.fromEntries(
    ["x", "y", "width", "height"].map(key => [
      key,
      Number((second[key] - first[key]).toFixed(3)),
    ]),
  );
}

function memberStateDiff(web, original, expectedKinds) {
  const webState = web?.state || {};
  const originalState = original?.state || null;
  if (!original?.captured || !originalState) {
    return {
      available: false,
      reason:
        original?.reason ||
        "Original TS6 state was not captured for this transition",
    };
  }
  const webRows = Array.isArray(webState.rows) ? webState.rows : [];
  const originalRows = Array.isArray(originalState.rows)
    ? originalState.rows
    : [];
  const originalMatches = matchingOriginalStatusRows(
    originalRows,
    expectedKinds,
  );
  return {
    available: true,
    viewports: {
      web: webState.viewport,
      original: originalState.viewport,
      equalDimensions:
        webState.viewport?.width === originalState.viewport?.width &&
        webState.viewport?.height === originalState.viewport?.height,
    },
    card: {
      rectDelta: rectDelta(webState.card?.rect, originalState.card?.rect),
      webStyle: webState.card?.style || null,
      originalStyle: originalState.card?.style || null,
    },
    statusRows: {
      webCount: webRows.length,
      originalCount: originalRows.length,
      webKinds: webRows.map(row => row.kind),
      webTexts: webRows.map(row => row.text),
      originalKinds: originalRows.map(row => row.statusKind || null),
      originalTexts: originalRows.map(row => row.text),
      originalExpectedMatches: Object.fromEntries(
        Object.entries(originalMatches).map(([kind, rows]) => [
          kind,
          rows.map(row => ({
            text: row.text,
            className: row.className,
            iconName: row.iconName,
          })),
        ]),
      ),
      expectedKindsPresentInOriginal: expectedKinds.every(
        kind => originalMatches[kind]?.length > 0,
      ),
    },
  };
}

async function captureMemberState({
  observer,
  observerFrames,
  subject,
  subjectTransport,
  original,
  stateCase,
  stateId,
  active,
  theme,
}) {
  const queryPatch = stateCase
    ? { [stateCase.queryField]: active ? "1" : "0" }
    : baselinePatch;
  const responseField = stateCase?.responseField;
  const expectedValue = active;
  const frameStart = observerFrames.length;
  progress.state = stateId;
  await checkpoint("member-state:start", {
    stateId,
    active,
    writableEntry: stateCase?.writableEntry ?? null,
    queryPatch,
  });
  const write = stateCase
    ? await writeMemberState(
        subjectTransport,
        subject,
        stateCase,
        active,
      )
    : null;
  await checkpoint("member-state:write-complete", {
    stateId,
    active,
    attempted: Boolean(stateCase),
  });
  const queryReadback = await waitClientPatch(
    subject.clid,
    queryPatch,
    `verify ${stateId} on the isolated fixture`,
  );
  await checkpoint("member-state:query-readback-complete", {
    stateId,
    queryReadback,
  });
  const updateFrame = stateCase
    ? await waitForFrame(
        observerFrames,
        frameStart,
        frame =>
          frame.type === "clientUpdated" &&
          Number(frame.client?.id) === subject.clid &&
          (responseField
            ? frame.client?.[responseField] === expectedValue
            : true),
      )
    : null;
  await checkpoint("member-state:update-frame-complete", {
    stateId,
    received: Boolean(updateFrame),
  });
  const expectedKinds = active ? stateCase?.expectedKinds || [] : [];
  const absentKinds = stateCase?.expectedKinds || [];
  await waitForWebMemberState(
    observer,
    expectedKinds,
    active ? [] : absentKinds,
    12_000,
    `web:member-state:${stateId}:wait`,
  );
  await checkpoint("member-state:web-render-complete", {
    stateId,
    expectedKinds,
    absentKinds,
  });
  const web = await captureWebState(observer, stateId, theme);
  assert.equal(
    expectedStatusPresent(web.state, expectedKinds),
    true,
    `Web member details did not expose expected statuses for ${stateId}`,
  );
  if (!active) {
    const present = new Set(web.state.rows.map(row => row.kind));
    assert.equal(
      absentKinds.some(kind => present.has(kind)),
      false,
      `Web member details retained ${absentKinds.join(", ")} after ${stateId}`,
    );
  }
  await checkpoint("member-state:web-capture-complete", {
    stateId,
    screenshots: web.screenshots,
  });
  const originalState = await captureOriginalState(original, stateId, theme);
  const diff = memberStateDiff(web, originalState, expectedKinds);
  const result = {
    stateId,
    active,
    writableEntry: stateCase?.writableEntry ?? null,
    write,
    queryPatch,
    queryReadback,
    updateFrame: updateFrame ? {
      type: updateFrame.type,
      clientId: updateFrame.client?.id,
      away: updateFrame.client?.away,
      inputMuted: updateFrame.client?.inputMuted,
      outputMuted: updateFrame.client?.outputMuted,
      isPrioritySpeaker: updateFrame.client?.isPrioritySpeaker,
      isChannelCommander: updateFrame.client?.isChannelCommander,
    } : null,
    expectedKinds,
    web,
    original: originalState,
    diff,
  };
  await checkpoint("member-state:complete", {
    stateId,
    active,
    captured: originalState.captured,
    diffAvailable: diff.available,
  });
  progress.state = null;
  return result;
}

async function captureBlockedPrioritySpeaker({
  observer,
  subject,
  original,
  theme,
}) {
  const stateId = "priority-speaker-blocked";
  progress.state = stateId;
  await checkpoint("blocker:start", { stateId });
  const stateCase = memberStateCases.find(item =>
    item.id === "prioritySpeaker"
  );
  const queryReadback = await readClientInfo(subject.clid);
  assert.ok(
    queryReadback,
    "Priority Speaker subject must remain visible to ServerQuery",
  );
  const expectedKinds = queryReadback.isPrioritySpeaker
    ? ["prioritySpeaker"]
    : [];
  await waitForWebMemberState(
    observer,
    expectedKinds,
    queryReadback.isPrioritySpeaker ? [] : ["prioritySpeaker"],
    12_000,
    `web:member-state:${stateId}:wait`,
  );
  await checkpoint("blocker:web-render-complete", {
    stateId,
    expectedKinds,
  });
  const web = await captureWebState(
    observer,
    stateId,
    theme,
  );
  const originalState = await captureOriginalState(
    original,
    stateId,
    theme,
  );
  const result = {
    stateId,
    active: queryReadback.isPrioritySpeaker,
    writableEntry: null,
    write: {
      attempted: false,
      serverQueryUsedForWrite: false,
      reason: stateCase.blockReason,
    },
    queryPatch: {
      client_is_priority_speaker:
        queryReadback.isPrioritySpeaker ? "1" : "0",
    },
    queryReadback,
    updateFrame: null,
    expectedKinds,
    blocker: {
      code: "priority-speaker-no-writable-entry",
      writableEntryAvailable: false,
      reason: stateCase.blockReason,
      observedState: {
        isPrioritySpeaker: queryReadback.isPrioritySpeaker,
      },
    },
    web,
    original: originalState,
    diff: memberStateDiff(web, originalState, expectedKinds),
  };
  await checkpoint("blocker:complete", {
    stateId,
    observedState: queryReadback.isPrioritySpeaker,
    captured: originalState.captured,
  });
  progress.state = null;
  return result;
}

async function resetWritableMemberState(subjectTransport, subject) {
  const commands = [];
  await checkpoint("subject-state:reset-start", {
    clientId: subject.clid,
  });
  for (const stateId of [
    "away",
    "inputMute",
    "outputMute",
    "channelCommander",
  ]) {
    const stateCase = memberStateCases.find(item =>
      item.id === stateId
    );
    commands.push({
      stateId,
      result: await writeMemberState(
        subjectTransport,
        subject,
        stateCase,
        false,
      ),
    });
    await checkpoint("subject-state:reset-step-complete", {
      clientId: subject.clid,
      stateId,
    });
  }
  const queryReadback = await waitClientPatch(
    subject.clid,
    baselinePatch,
    "reset writable member state before capture",
  );
  await checkpoint("subject-state:reset-readback-complete", {
    clientId: subject.clid,
    queryReadback,
  });
  return { commands, queryReadback };
}

async function disconnectPage(page, label) {
  if (!page || page.isClosed()) {
    return { label, attempted: false, disconnected: true };
  }
  try {
    await timedStep(
      `web:disconnect:${label}`,
      () => page
        .locator("#disconnect-btn")
        .evaluate(button => button.click()),
      cleanupTimeoutMs,
    );
    return { label, attempted: true, disconnected: true };
  } catch (error) {
    return {
      label,
      attempted: true,
      disconnected: false,
      error: error.message,
    };
  }
}

async function runTheme(theme) {
  progress.theme = theme;
  progress.state = null;
  const themeEvidence = {
    theme,
    startedAt: new Date().toISOString(),
    observerClient: null,
    subjectClient: null,
    permissionProbe: null,
    reset: null,
    baseline: null,
    transitions: [],
    blockers: [],
    originalCdp: null,
    webLanguage: null,
    captureMethods: {},
    cleanup: {},
    writableStatesPassed: false,
    passed: false,
    error: null,
  };
  evidence.themesEvidence[theme] = themeEvidence;
  await checkpoint("theme:start", { theme });
  let observerContext;
  let subjectContext;
  let observerPage;
  let subjectPage;
  let subjectTransport;
  let original;
  let permissionProbe;
  try {
    observerContext = await timedStep(
      `theme:${theme}:observer-context`,
      () => webBrowser.newContext({
        viewport: {
          width: viewport.width,
          height: viewport.height,
        },
        deviceScaleFactor: viewport.deviceScaleFactor,
        permissions: ["microphone"],
      }),
      pageTimeoutMs,
    );
    subjectContext = await timedStep(
      `theme:${theme}:subject-context`,
      () => webBrowser.newContext({
        viewport: {
          width: viewport.width,
          height: viewport.height,
        },
        deviceScaleFactor: viewport.deviceScaleFactor,
        permissions: ["microphone"],
      }),
      pageTimeoutMs,
    );
    for (const context of [observerContext, subjectContext]) {
      // addInitScript passes exactly one argument to the page.
      await context.addInitScript(({ theme: selectedTheme, language: selectedLanguage }) => {
        localStorage.setItem("tsweb_language", selectedLanguage);
        localStorage.setItem("tsweb_theme", selectedTheme);
        const NativeWebSocket = globalThis.WebSocket;
        globalThis.__tswebSocketInstances = [];
        globalThis.WebSocket = class MemberStateWebSocket extends NativeWebSocket {
          constructor(...args) {
            super(...args);
            globalThis.__tswebSocketInstances.push(this);
          }
        };
      }, { theme, language: webLanguage });
    }
    [observerPage, subjectPage] = await timedStep(
      `theme:${theme}:browser-pages`,
      () => Promise.all([
        observerContext.newPage(),
        subjectContext.newPage(),
      ]),
      pageTimeoutMs,
    );
    for (const page of [observerPage, subjectPage]) {
      page.setDefaultTimeout(pageTimeoutMs);
      page.setDefaultNavigationTimeout(navigationTimeoutMs);
    }
    const observerTransport = observePage(
      observerPage,
      `observer-${theme}`,
      evidence.pageErrors,
      evidence.consoleErrors,
    );
    subjectTransport = observePage(
      subjectPage,
      `subject-${theme}`,
      evidence.pageErrors,
      evidence.consoleErrors,
    );
    await checkpoint(`theme:${theme}:clients:connect-start`, {
      observerNickname,
      subjectNickname,
    });
    const [observerConnected, subjectConnected] = await timedStep(
      `theme:${theme}:clients:connect`,
      () => Promise.all([
        connectClient(
          observerPage,
          observerNickname,
          observerTransport.frames,
        ),
        connectClient(
          subjectPage,
          subjectNickname,
          subjectTransport.frames,
        ),
      ]),
      60_000,
    );
    const [observerClient, subjectClient] = await timedStep(
      `theme:${theme}:clients:query-wait`,
      () => Promise.all([
        waitClientByNickname(observerNickname),
        waitClientByNickname(subjectNickname),
      ]),
      30_000,
    );
    assert.equal(
      Number(observerConnected.clid),
      observerClient.clid,
      "Observer bridge clid differs from ServerQuery",
    );
    assert.equal(
      Number(subjectConnected.clid),
      subjectClient.clid,
      "Subject bridge clid differs from ServerQuery",
    );
    const [observerBridgeMember, subjectBridgeMember] = await timedStep(
      `theme:${theme}:clients:bridge-uid`,
      () => Promise.all([
        waitFor(
          () => bridgeMemberEntry(observerTransport.frames, observerClient.clid),
          "observer member in the bridge snapshot",
        ),
        waitFor(
          () => bridgeMemberEntry(subjectTransport.frames, subjectClient.clid),
          "subject member in the bridge snapshot",
        ),
      ]),
      30_000,
    );
    for (const [role, bridgeMember, client] of [
      ["Observer", observerBridgeMember, observerClient],
      ["Subject", subjectBridgeMember, subjectClient],
    ]) {
      assert.equal(
        bridgeMember?.uid,
        client.uid,
        `${role} bridge uid differs from ServerQuery, so member targets would not resolve`,
      );
    }
    themeEvidence.observerClient = observerClient;
    themeEvidence.subjectClient = subjectClient;
    await checkpoint(`theme:${theme}:clients:ready`, {
      observerClid: observerClient.clid,
      subjectClid: subjectClient.clid,
      subjectDatabaseId: subjectClient.databaseId,
      bridgeUidsMatchServerQuery: true,
      subjectUidHasSlash: subjectClient.uid.includes("/"),
    });

    permissionProbe = await installPermissionFixture(
      subjectClient,
    );
    themeEvidence.permissionProbe = permissionProbe;
    themeEvidence.reset = await resetWritableMemberState(
      subjectTransport,
      subjectClient,
    );
    await selectWebMember(
      observerPage,
      subjectClient.clid,
      subjectNickname,
    );
    const renderedTheme = await timedStep(
      `theme:${theme}:web-theme:read`,
      () => observerPage.evaluate(() =>
        document.documentElement.dataset.themeMode || ""
      ),
      pageTimeoutMs + 1_000,
      { theme },
    );
    assert.equal(renderedTheme, theme, "Web theme did not match requested theme");
    const renderedLanguage = await timedStep(
      `theme:${theme}:web-language:read`,
      () => observerPage.evaluate(() => ({
        code: document.documentElement.dataset.language || "",
        tag: document.documentElement.lang || "",
      })),
      pageTimeoutMs + 1_000,
      { theme },
    );
    themeEvidence.webLanguage = renderedLanguage;
    assert.equal(
      renderedLanguage.tag.toLowerCase(),
      webLanguage.toLowerCase(),
      "Web language did not match the original client locale",
    );
    await checkpoint(`theme:${theme}:web-ready`, {
      renderedTheme,
      webLanguage: renderedLanguage,
      subjectClid: subjectClient.clid,
    });

    original = await attachOriginalCdp(theme, subjectNickname);
    themeEvidence.originalCdp = evidence.originalCdp.attempts.at(-1);
    await checkpoint(`theme:${theme}:original-ready`, {
      attached: Boolean(original?.cdp),
      reason: original?.reason ?? null,
      originalCdp: themeEvidence.originalCdp,
    });
    themeEvidence.baseline = await captureMemberState({
      observer: observerPage,
      observerFrames: observerTransport.frames,
      subject: subjectClient,
      subjectTransport,
      original,
      stateCase: null,
      stateId: "baseline",
      active: false,
      theme,
    });

    for (const stateCase of memberStateCases) {
      await checkpoint(`theme:${theme}:state-case:start`, {
        stateCase: stateCase.id,
      });
      if (!stateCase.writableEntry) {
        const blocked = await captureBlockedPrioritySpeaker({
          observer: observerPage,
          subject: subjectClient,
          original,
          theme,
        });
        themeEvidence.transitions.push(blocked);
        themeEvidence.blockers.push(blocked.blocker);
        await checkpoint(`theme:${theme}:state-case:blocked`, {
          stateCase: stateCase.id,
        });
        continue;
      }
      themeEvidence.transitions.push(await captureMemberState({
        observer: observerPage,
        observerFrames: observerTransport.frames,
        subject: subjectClient,
        subjectTransport,
        original,
        stateCase,
        stateId: `${stateCase.id}-on`,
        active: true,
        theme,
      }));
      await checkpoint(`theme:${theme}:state-case:on-complete`, {
        stateCase: stateCase.id,
      });
      themeEvidence.transitions.push(await captureMemberState({
        observer: observerPage,
        observerFrames: observerTransport.frames,
        subject: subjectClient,
        subjectTransport,
        original,
        stateCase,
        stateId: `${stateCase.id}-off`,
        active: false,
        theme,
      }));
      await checkpoint(`theme:${theme}:state-case:off-complete`, {
        stateCase: stateCase.id,
      });
    }
    const writableTransitions = themeEvidence.transitions.filter(
      transition => transition.writableEntry,
    );
    // Every writable state must be captured on both clients and expose the same status
    // kinds. A run where the original misses a row (or comparison is unavailable) fails.
    const parityFailures = memberStateParityFailures(themeEvidence.transitions);
    themeEvidence.writableStatesPassed =
      writableTransitions.length > 0 && parityFailures.length === 0;
    if (parityFailures.length > 0 &&
        !themeEvidence.blockers.some(blocker => blocker.code === "member-state-parity-missing")) {
      themeEvidence.blockers.push({
        code: "member-state-parity-missing",
        reason: "Writable member states were not captured with matching status kinds on both clients",
        states: parityFailures.map(transition => transition.stateId),
      });
    }
    const blockingBlockers = blockingBlockersFor(themeEvidence.blockers);
    themeEvidence.blockingBlockers = blockingBlockers;
    themeEvidence.writableTransitionCount = writableTransitions.length;
    themeEvidence.parityFailureCount = parityFailures.length;
    themeEvidence.passed =
      themeEvidence.writableStatesPassed &&
      blockingBlockers.length === 0;
    await checkpoint(`theme:${theme}:complete`, {
      passed: themeEvidence.passed,
      transitions: themeEvidence.transitions.length,
      blockers: themeEvidence.blockers.length,
      blockingBlockers: blockingBlockers.length,
      parityFailures: parityFailures.length,
    });
  } catch (error) {
    themeEvidence.error = {
      message: error.message,
      stack: error.stack,
    };
    evidence.errors.push(`${theme}: ${error.message}`);
    await checkpoint(`theme:${theme}:fail`, {
      error: error.message,
      stack: error.stack,
    });
  } finally {
    await checkpoint(`theme:${theme}:cleanup:start`);
    if (themeEvidence.subjectClient?.clid && subjectTransport) {
      await timedStep(
        `theme:${theme}:cleanup:subject-state`,
        () => resetWritableMemberState(
          subjectTransport,
          themeEvidence.subjectClient,
        ),
        45_000,
      )
        .then(info => {
          themeEvidence.cleanup.subjectState = {
            restored: true,
            info,
          };
        })
        .catch(error => {
          themeEvidence.cleanup.subjectState = {
            restored: false,
            error: error.message,
          };
        });
    }
    if (permissionProbe) {
      await timedStep(
        `theme:${theme}:cleanup:permission-fixture`,
        () => removePermissionFixture(permissionProbe),
        60_000,
      )
        .catch(error => {
          permissionProbe.cleanup = {
            memberRemoved: false,
            groupDeleted: false,
            errors: [error.message],
          };
        });
    }
    themeEvidence.cleanup.observer = await disconnectPage(
      observerPage,
      "observer",
    );
    themeEvidence.cleanup.subject = await disconnectPage(
      subjectPage,
      "subject",
    );
    if (original?.cdp) {
      await timedStep(
        `theme:${theme}:cleanup:original-metrics`,
        () => original.cdp.send("Emulation.clearDeviceMetricsOverride"),
        cleanupTimeoutMs,
      ).catch(() => {});
    }
    await timedStep(
      `theme:${theme}:cleanup:browser-contexts`,
      () => Promise.all([
        observerContext?.close().catch(() => {}),
        subjectContext?.close().catch(() => {}),
      ]),
      cleanupTimeoutMs,
    ).catch(() => {});
    themeEvidence.captureMethods = countCaptureMethods(themeEvidence);
    await checkpoint(`theme:${theme}:cleanup:complete`, {
      cleanup: themeEvidence.cleanup,
      captureMethods: themeEvidence.captureMethods,
    });
    progress.theme = null;
    progress.state = null;
  }
}

async function writeEvidence() {
  await mkdir(artifactDirectory, { recursive: true });
  evidence.finishedAt = new Date().toISOString();
  const temporaryPath = `${resultPath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(evidence, null, 2)}\n`);
  await rename(temporaryPath, resultPath);
}

async function main() {
  await checkpoint("run:start", {
    baseUrl,
    serverAddress,
    cdpUrl,
    viewport,
    originalScreenshotTimeoutMs,
  });
  await mkdir(screenshotDirectory, { recursive: true });
  await checkpoint("run:runtime-evidence:start");
  await runtimeEvidence();
  await checkpoint("run:fixture-evidence:start");
  await fixtureEvidence();
  await checkpoint("run:anti-flood:start");
  antiFloodFixture = await configureIsolatedAntiFlood();
  await checkpoint("run:anti-flood:complete", {
    fixture: antiFloodFixture,
  });
  webBrowser = await timedStep(
    "run:web-browser:launch",
    () => chromium.launch({
      executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
      headless: true,
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
      timeout: 30_000,
    }),
    35_000,
  );
  const originalLanguage = await timedStep(
    "run:original-language",
    () => readOriginalLocale(),
    navigationTimeoutMs + 5_000,
  );
  webLanguage = originalLanguage.locale || fallbackWebLanguage;
  evidence.language = {
    originalLocale: originalLanguage.locale,
    webLanguage,
    source: originalLanguage.locale ? "main.__vue__.$i18n.locale" : "fallback",
    error: originalLanguage.error,
  };
  await checkpoint("run:language", { language: evidence.language });
  for (const theme of themes) {
    await runTheme(theme);
  }
  evidence.passed =
    themes.length > 0 &&
    themes.every(theme => evidence.themesEvidence[theme]?.passed === true) &&
    evidence.pageErrors.length === 0 &&
    evidence.consoleErrors.length === 0 &&
    (!requireOriginalCdp ||
      evidence.originalCdp.attempts.some(attempt =>
        attempt.connected && attempt.selected
      ));
}

main()
  .catch(async error => {
    evidence.errors.push(error.stack || error.message);
    evidence.passed = false;
    await checkpoint("run:fail", {
      error: error.message,
      stack: error.stack,
    });
  })
  .finally(async () => {
    await checkpoint("run:cleanup:start");
    await timedStep(
      "run:cleanup:web-browser",
      () => webBrowser?.close(),
      cleanupTimeoutMs,
    ).catch(() => {});
    evidence.cleanup.originalClient = await timedStep(
      "run:cleanup:original-client",
      () => restoreOriginalUiState(),
      60_000,
    ).catch(error => ({
      attempted: true,
      restored: false,
      error: error.message,
    }));
    if (
      evidence.cleanup.originalClient.attempted &&
      !evidence.cleanup.originalClient.restored
    ) {
      evidence.errors.push(
        `original client restore: ${
          evidence.cleanup.originalClient.error ||
          "restore did not complete"
        }`,
      );
      evidence.passed = false;
    }
    if (antiFloodFixture) {
      await timedStep(
        "run:cleanup:anti-flood",
        () => restoreIsolatedAntiFlood(antiFloodFixture),
        60_000,
      ).catch(error => {
        evidence.errors.push(
          `anti-flood restore: ${error.stack || error.message}`,
        );
        evidence.passed = false;
      });
    }
    evidence.cleanup.querySession = resetFixtureQuery();
    await checkpoint("run:cleanup:query-session", {
      querySession: evidence.cleanup.querySession,
    });
    await writeEvidence();
    await checkpoint(
      "run:complete",
      {
        passed: evidence.passed,
        artifact: resultPath,
        errors: evidence.errors,
        pageErrors: evidence.pageErrors,
        consoleErrors: evidence.consoleErrors,
        themes: Object.fromEntries(
          Object.entries(evidence.themesEvidence).map(([theme, value]) => [
            theme,
            {
              passed: value.passed,
              writableStatesPassed: value.writableStatesPassed,
              transitions: value.transitions.length,
              blockers: value.blockers.length,
              captureMethods: value.captureMethods,
              error: value.error?.message ?? null,
            },
          ]),
        ),
      },
      { finished: true },
    );
    console.log(JSON.stringify({
      passed: evidence.passed,
      evidence: resultPath,
      themes: Object.fromEntries(
        Object.entries(evidence.themesEvidence).map(([theme, value]) => [
          theme,
            {
              passed: value.passed,
              writableStatesPassed: value.writableStatesPassed,
              transitions: value.transitions.length,
              blockers: value.blockers,
              captureMethods: value.captureMethods,
              error: value.error?.message || null,
              originalCdp: value.originalCdp,
            },
          ]),
        ),
      windowRestores: evidence.originalCdp.windowRestores.map(record => ({
        reason: record.reason,
        restored: record.restored,
      })),
      language: evidence.language,
      pageErrors: evidence.pageErrors,
      consoleErrors: evidence.consoleErrors,
      errors: evidence.errors,
    }, null, 2));
    const exitCode = evidence.passed ? 0 : 1;
    process.exitCode = exitCode;
    await new Promise(resolve => {
      const timer = setTimeout(resolve, 1_000);
      process.stdout.write("", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    process.exit(exitCode);
  });
