import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { Client, clientMove, generateIdentity } = require("@honeybbq/teamspeak-client");
const withQuery = require("E:/Workspace/.cache/ts6-parity-vm-20261203/query-isolated.cjs");

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const fixtureRoot = "E:/Workspace/.cache/ts6-parity-vm-20261203";
const serverAddress = "127.0.0.1:19985";
const channelId = "1351";
const observerGroupId = 9;
const runId = Math.random().toString(16).slice(2, 10);
const nickname = `ChannelHintProbe-${runId}`;
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

function parseRows(output) {
  return output.split("|").filter(Boolean).map(row => {
    const fields = {};
    for (const item of row.split(" ").filter(Boolean)) {
      const separator = item.indexOf("=");
      if (separator > 0) fields[item.slice(0, separator)] = item.slice(separator + 1);
    }
    return fields;
  });
}

function packetObservations(packet) {
  const packetType = packet.typeFlagged & 0x0f;
  if (packetType !== 2 && packetType !== 3) return [];
  const text = Buffer.from(packet.data).toString("utf8");
  const observations = [];
  for (const line of text.replaceAll("\0", "\n").split(/\r\n|\r|\n/)) {
    const commands = line.split("|");
    const baseName = commands[0]?.trimStart().split(/\s/, 1)[0] ?? "";
    for (const command of commands) {
      const trimmed = command.trimStart();
      if (!trimmed) continue;
      const rawName = trimmed.split(/\s/, 1)[0];
      const name = rawName.includes("=") && baseName ? baseName : rawName;
      observations.push({
        name,
        sample: trimmed.slice(0, 1200),
      });
    }
  }
  return observations;
}

const evidence = {
  startedAt: new Date().toISOString(),
  repoRoot,
  fixtureRoot,
  serverAddress,
  channelId,
  original: null,
  temporary: null,
  restored: null,
  token: null,
  client: null,
  packets: [],
  permissionCommands: [],
  moves: {},
  error: null,
};

let query;
let client;
let querySession;
let temporaryApplied = false;

try {
  const session = await withQuery.open(fixtureRoot);
  querySession = session;
  query = session.send;
  assert.match(session.fixture, /\bvirtualserver_port=19985\b/);

  const permissionRows = parseRows(await query(
    "read channel permission hints fixture",
    `channelpermlist cid=${channelId} -permsid`,
  ));
  const originalRow = permissionRows.find(row =>
    row.permsid === "i_channel_needed_join_power" ||
    row.permname === "i_channel_needed_join_power"
  );
  evidence.original = originalRow ? {
    present: true,
    permvalue: Number(originalRow.permvalue),
    permnegated: Number(originalRow.permnegated ?? 0),
    permskip: Number(originalRow.permskip ?? 0),
  } : { present: false };

  const tokenOutput = await query(
    "create channel hint probe privilege key",
    `tokenadd tokentype=0 tokenid1=${observerGroupId} tokenid2=0 ` +
      `tokendescription=tsweb-channel-hint-probe-${runId}`,
  );
  const token = tokenOutput.match(/(?:^| )token=([^ ]+)/)?.[1];
  assert.match(token ?? "", /^[A-Za-z0-9+/=_-]{20,40}$/);
  evidence.token = token;

  client = new Client(
    generateIdentity(8),
    serverAddress,
    nickname,
    { logger: { debug() {}, info() {}, warn() {}, error() {} } },
  );
  await client.connect();
  const originalOnPacket = client.handler.onPacket;
  client.handler.onPacket = packet => {
    evidence.packets.push(...packetObservations(packet));
    originalOnPacket?.(packet);
  };
  await client.waitConnected();
  for (const command of ["channellist -permissionhints", `channelpermlist cid=${channelId} -permsid`]) {
    try {
      evidence[command] = await client.execCommandWithResponse(command, 5_000);
    } catch (error) {
      evidence[command] = {
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
  await client.execCommand(`privilegekeyuse token=${token}`, 5_000);
  await delay(500);

  const clientInfo = parseRows(await query(
    "read channel hint probe client",
    `clientinfo clid=${client.clientID()}`,
  ))[0];
  evidence.client = clientInfo ? {
    clid: client.clientID(),
    databaseId: Number(clientInfo.client_database_id),
    nickname: clientInfo.client_nickname,
    serverGroups: clientInfo.client_servergroups,
  } : { clid: client.clientID() };
  if (evidence.client.databaseId) {
    await query(
      "grant temporary channel subscriptions to probe",
      `clientaddperm cldbid=${evidence.client.databaseId} ` +
        "permsid=i_client_max_channel_subscriptions permvalue=100 permnegated=0 permskip=0",
    );
    evidence.temporaryClientPermissionApplied = true;
    await query(
      "grant temporary Join power to probe",
      `clientaddperm cldbid=${evidence.client.databaseId} ` +
        "permsid=i_channel_join_power permvalue=150 permnegated=0 permskip=0",
    );
    await query(
      "grant temporary permanent-channel Join permission to probe",
      `clientaddperm cldbid=${evidence.client.databaseId} ` +
        "permsid=b_channel_join_permanent permvalue=1 permnegated=0 permskip=0",
    );
    evidence.temporaryJoinPowerApplied = true;
  }
  await delay(500);
  await client.execCommand("channelsubscribeall", 5_000).catch(error => {
    evidence.channelSubscribeError = error instanceof Error ? error.message : String(error);
  });

  const mark = () => evidence.packets.length;
  const deniedStart = mark();
  await query(
    "temporarily require elevated join power",
    `channeladdperm cid=${channelId} permsid=i_channel_needed_join_power ` +
      "permvalue=100 permnegated=0 permskip=0",
  );
  temporaryApplied = true;
  await delay(1500);
  evidence.temporary = {
    packets: evidence.packets.slice(deniedStart).filter(packet =>
      /permission|perm|hint/i.test(packet.name)
    ),
  };
  try {
    await clientMove(client, client.clientID(), BigInt(channelId), "");
    evidence.moves.denied = { moved: true };
  } catch (error) {
    evidence.moves.denied = {
      moved: false,
      code: Number(error?.id),
      message: error instanceof Error ? error.message : String(error),
    };
  }

  const allowedStart = mark();
  if (evidence.original.present) {
    await query(
      "restore original join power",
      `channeladdperm cid=${channelId} permsid=i_channel_needed_join_power ` +
        `permvalue=${evidence.original.permvalue} ` +
        `permnegated=${evidence.original.permnegated} ` +
        `permskip=${evidence.original.permskip}`,
    );
  } else {
    await query(
      "remove temporary join power",
      `channeldelperm cid=${channelId} permsid=i_channel_needed_join_power`,
    );
  }
  temporaryApplied = false;
  await delay(1500);
  evidence.restored = {
    packets: evidence.packets.slice(allowedStart).filter(packet =>
      /permission|perm|hint/i.test(packet.name)
    ),
  };
  try {
    await clientMove(client, client.clientID(), BigInt(channelId), "");
    evidence.moves.allowedWithoutRefresh = { moved: true };
  } catch (error) {
    evidence.moves.allowedWithoutRefresh = {
      moved: false,
      code: Number(error?.id),
      message: error instanceof Error ? error.message : String(error),
    };
  }
  try {
    evidence.moves.refreshResponse = await client.execCommandWithResponse(
      "channellist -permissionhints",
      5_000,
    );
    await clientMove(client, client.clientID(), BigInt(channelId), "");
    evidence.moves.allowedAfterRefresh = { moved: true };
  } catch (error) {
    evidence.moves.allowedAfterRefresh = {
      moved: false,
      code: Number(error?.id),
      message: error instanceof Error ? error.message : String(error),
    };
  }

  const observedNames = new Map();
  for (const packet of evidence.packets) {
    observedNames.set(packet.name, (observedNames.get(packet.name) ?? 0) + 1);
  }
  evidence.packetCounts = [...observedNames.entries()].sort();
} catch (error) {
  evidence.error = error instanceof Error ? error.stack : String(error);
  throw error;
} finally {
  if (temporaryApplied) {
    try {
      if (evidence.original?.present) {
        await query(
          "cleanup restore original join power",
          `channeladdperm cid=${channelId} permsid=i_channel_needed_join_power ` +
            `permvalue=${evidence.original.permvalue} ` +
            `permnegated=${evidence.original.permnegated} ` +
            `permskip=${evidence.original.permskip}`,
        );
      } else {
        await query(
          "cleanup remove temporary join power",
          `channeldelperm cid=${channelId} permsid=i_channel_needed_join_power`,
        );
      }
    } catch (error) {
      evidence.cleanupRestoreError = error instanceof Error ? error.message : String(error);
    }
  }

  if (client) await client.disconnect().catch(() => {});
  if (evidence.client?.databaseId) {
    await delay(1_000);
    if (evidence.temporaryClientPermissionApplied) {
      await query(
        "cleanup channel hint probe client permission",
        `clientdelperm cldbid=${evidence.client.databaseId} ` +
          "permsid=i_client_max_channel_subscriptions",
      ).catch(() => {});
    }
    if (evidence.temporaryJoinPowerApplied) {
      await query(
        "cleanup channel hint probe Join power",
        `clientdelperm cldbid=${evidence.client.databaseId} ` +
          "permsid=i_channel_join_power",
      ).catch(() => {});
      await query(
        "cleanup channel hint probe permanent-channel Join permission",
        `clientdelperm cldbid=${evidence.client.databaseId} ` +
          "permsid=b_channel_join_permanent",
      ).catch(() => {});
    }
    await query(
      "cleanup channel hint probe group",
      `servergroupdelclient sgid=${observerGroupId} cldbid=${evidence.client.databaseId}`,
    ).catch(() => {});
    await query(
      "cleanup channel hint probe identity",
      `clientdbdelete cldbid=${evidence.client.databaseId}`,
    ).catch(() => {});
  }
  if (evidence.token) {
    await query(
      "cleanup channel hint probe token",
      `tokendelete token=${evidence.token}`,
    ).catch(() => {});
  }
  querySession?.close();
  console.log(JSON.stringify(evidence, null, 2));
}
