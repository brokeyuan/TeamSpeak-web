const { mkdirSync, readFileSync, renameSync, writeFileSync } = require("node:fs");
const { dirname, join, resolve } = require("node:path");
const { randomBytes } = require("node:crypto");

const withQuery = require(
  "E:/Workspace/.cache/ts6-parity-vm-20261203/query-isolated.cjs",
);

const fixtureRoot = "E:/Workspace/.cache/ts6-parity-vm-20261203";
const repoRoot = resolve(__dirname, "..");
const defaultStatePath = join(
  repoRoot,
  "artifacts",
  "ts6-talk-power-original-scenario-state.json",
);
const temporaryGroupId = 9;
const originalGroupId = 6;
const requiredTalkPower = 25;
const grantedTalkPower = 10;
const temporaryGroupPermissions = [
  ["b_channel_join_permanent", 1],
  ["b_client_ignore_antiflood", 1],
  ["b_client_info_view", 1],
  ["b_client_request_talker", 1],
  ["b_virtualserver_client_list", 1],
  ["i_client_talk_power", grantedTalkPower],
];

function parseArguments(argv) {
  const result = {
    mode: "inspect-current",
    clid: 4890,
    statePath: defaultStatePath,
  };
  for (const argument of argv) {
    if (argument.startsWith("--mode=")) {
      result.mode = argument.slice("--mode=".length);
    } else if (argument.startsWith("--clid=")) {
      result.clid = Number(argument.slice("--clid=".length));
    } else if (argument.startsWith("--state=")) {
      result.statePath = resolve(argument.slice("--state=".length));
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  if (!["inspect-current", "prepare", "restore"].includes(result.mode)) {
    throw new Error(`Unsupported mode: ${result.mode}`);
  }
  if (!Number.isInteger(result.clid) || result.clid <= 0) {
    throw new Error(`Invalid client id: ${result.clid}`);
  }
  return result;
}

function writeJsonAtomic(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const temporaryPath = `${path}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  renameSync(temporaryPath, path);
}

function parseRows(output) {
  if (!output) return [];
  return output
    .split("|")
    .filter(Boolean)
    .map(row => {
      const fields = {};
      for (const item of row.split(" ").filter(Boolean)) {
        const separator = item.indexOf("=");
        if (separator >= 0) {
          fields[item.slice(0, separator)] = item.slice(separator + 1);
        }
      }
      return fields;
    });
}

function parseSingleRow(output) {
  const rows = parseRows(output);
  if (rows.length !== 1) {
    throw new Error(`Expected one row, received ${rows.length}`);
  }
  return rows[0];
}

function parseIdOutput(output, field) {
  const value = parseSingleRow(output)[field];
  const id = Number(value);
  if (!Number.isInteger(id) || id < 0) {
    throw new Error(`Invalid ${field}: ${value}`);
  }
  return id;
}

function permissionRow(output, permissionId) {
  return (
    parseRows(output).find(
      row =>
        row.permsid === permissionId || row.permname === permissionId,
    ) ?? null
  );
}

function permissionValues(row) {
  if (!row) return null;
  return {
    permvalue: Number(row.permvalue),
    permnegated: Number(row.permnegated),
    permskip: Number(row.permskip),
  };
}

function findFieldRow(output, field, value) {
  return parseRows(output).find(row => String(row[field]) === String(value));
}

async function snapshot(send, clid) {
  const clientList = await send(
    "scenario client list",
    "clientlist -uid -groups",
  );
  const client = findFieldRow(clientList, "clid", clid);
  if (!client) {
    throw new Error(`Original client ${clid} is not connected`);
  }
  const cldbid = Number(client.client_database_id);
  if (!Number.isInteger(cldbid) || cldbid <= 0) {
    throw new Error(`Original client ${clid} has no database id`);
  }

  const channelList = await send("scenario channel list", "channellist -flags");
  const groupRows = await send(
    "scenario client groups",
    `servergroupsbyclientid cldbid=${cldbid}`,
  );
  const groupPermissionList = await send(
    "scenario temporary group permissions",
    `servergrouppermlist sgid=${temporaryGroupId} -permsid`,
  );
  const defaultChannel = parseRows(channelList).find(
    row => row.channel_flag_default === "1",
  );
  if (!defaultChannel) {
    throw new Error("The isolated server has no default channel");
  }

  const temporaryGroupPermissionSnapshot = Object.fromEntries(
    temporaryGroupPermissions.map(([permissionId]) => {
      const row = permissionRow(groupPermissionList, permissionId);
      return [permissionId, permissionValues(row)];
    }),
  );

  return {
    clid,
    cldbid,
    clientUniqueIdentifier: client.client_unique_identifier,
    clientNickname: client.client_nickname,
    channelId: Number(client.cid),
    defaultChannelId: Number(defaultChannel.cid),
    serverGroupIds: parseRows(groupRows)
      .map(row => Number(row.sgid))
      .filter(Number.isInteger),
    temporaryGroupPermissions: temporaryGroupPermissionSnapshot,
  };
}

async function readClient(send, cldbid) {
  const clientList = await send(
    "scenario read target client",
    "clientlist -uid -groups",
  );
  return (
    parseRows(clientList).find(
      row => Number(row.client_database_id) === cldbid,
    ) ?? null
  );
}

async function readTemporaryGroupPermissions(send) {
  const permissionList = await send(
    "scenario read temporary group permissions",
    `servergrouppermlist sgid=${temporaryGroupId} -permsid`,
  );
  return Object.fromEntries(
    temporaryGroupPermissions.map(([permissionId]) => [
      permissionId,
      permissionValues(permissionRow(permissionList, permissionId)),
    ]),
  );
}

async function readServerGroupIds(send, cldbid) {
  const output = await send(
    "scenario read target groups",
    `servergroupsbyclientid cldbid=${cldbid}`,
  );
  return parseRows(output)
    .map(row => Number(row.sgid))
    .filter(Number.isInteger);
}

async function inspectCurrent(send, clid) {
  return snapshot(send, clid);
}

async function restoreTemporaryPermission(send, permissionId, original) {
  if (original) {
    await send(
      `restore permission ${permissionId}`,
      `servergroupaddperm sgid=${temporaryGroupId} ` +
        `permsid=${permissionId} permvalue=${original.permvalue} ` +
        `permnegated=${original.permnegated} permskip=${original.permskip}`,
    );
    return;
  }

  try {
    await send(
      `remove temporary permission ${permissionId}`,
      `servergroupdelperm sgid=${temporaryGroupId} permsid=${permissionId}`,
    );
  } catch (error) {
    if (error.code !== 2561) throw error;
  }
}

async function restoreState(send, statePath, state, reason) {
  const cleanup = {
    startedAt: new Date().toISOString(),
    reason,
    clientMoved: false,
    originalGroupRestored: false,
    temporaryGroupRemoved: false,
    permissionsRestored: false,
    channelDeleted: false,
    errors: [],
  };

  const recordError = (step, error) => {
    cleanup.errors.push({
      step,
      message: error instanceof Error ? error.message : String(error),
      code: error?.code ?? null,
    });
  };

  try {
    const currentClient = await readClient(send, state.original.cldbid);
    if (currentClient) {
      if (!state.original.serverGroupIds.includes(originalGroupId)) {
        throw new Error(
          `Original snapshot did not include server group ${originalGroupId}`,
        );
      }
      await send(
        "restore original server group",
        `servergroupaddclient sgid=${originalGroupId} cldbid=${state.original.cldbid}`,
      );
      cleanup.originalGroupRestored = true;
    } else {
      cleanup.originalGroupRestored = true;
    }
  } catch (error) {
    recordError("original-group", error);
  }

  try {
    const currentServerGroups = await readServerGroupIds(
      send,
      state.original.cldbid,
    );
    if (
      currentServerGroups.includes(temporaryGroupId) &&
      !state.original.serverGroupIds.includes(temporaryGroupId)
    ) {
      await send(
        "remove temporary server group",
        `servergroupdelclient sgid=${temporaryGroupId} cldbid=${state.original.cldbid}`,
      );
    }
    cleanup.temporaryGroupRemoved = true;
  } catch (error) {
    recordError("temporary-group", error);
  }

  try {
    for (const [permissionId] of temporaryGroupPermissions) {
      await restoreTemporaryPermission(
        send,
        permissionId,
        state.original.temporaryGroupPermissions[permissionId],
      );
    }
    cleanup.permissionsRestored = true;
  } catch (error) {
    recordError("permissions", error);
  }

  try {
    const currentClient = await readClient(send, state.original.cldbid);
    if (
      currentClient &&
      Number(currentClient.cid) !== state.original.channelId
    ) {
      await send(
        "restore original channel",
        `clientmove clid=${currentClient.clid} cid=${state.original.channelId}`,
      );
    }
    cleanup.clientMoved = true;
  } catch (error) {
    recordError("client-move", error);
  }

  try {
    if (state.temporaryChannelId) {
      await send(
        "delete temporary scenario channel",
        `channeldelete cid=${state.temporaryChannelId} force=1`,
      );
    }
    cleanup.channelDeleted = true;
  } catch (error) {
    if (error.code === 768 || error.code === 770) {
      cleanup.channelDeleted = true;
    } else {
      recordError("channel-delete", error);
    }
  }

  const currentClient = await readClient(send, state.original.cldbid);
  const serverGroupIds = await readServerGroupIds(
    send,
    state.original.cldbid,
  );
  const temporaryPermissions = await readTemporaryGroupPermissions(send);
  const channelList = await send("scenario final channel list", "channellist");
  const temporaryChannelExists = state.temporaryChannelId
    ? Boolean(
        findFieldRow(channelList, "cid", state.temporaryChannelId),
      )
    : false;
  const permissionsMatch = temporaryGroupPermissions.every(
    ([permissionId]) => {
      const expected =
        state.original.temporaryGroupPermissions[permissionId];
      const actual = temporaryPermissions[permissionId];
      if (!expected) return actual === null;
      return (
        actual !== null &&
        actual.permvalue === expected.permvalue &&
        actual.permnegated === expected.permnegated &&
        actual.permskip === expected.permskip
      );
    },
  );

  const verification = {
    clientOnline: Boolean(currentClient),
    clientChannelId: currentClient ? Number(currentClient.cid) : null,
    clientAtOriginalChannel:
      !currentClient ||
      Number(currentClient.cid) === state.original.channelId,
    serverGroupIds,
    originalServerGroupRestored: state.original.serverGroupIds.every(id =>
      serverGroupIds.includes(id),
    ),
    temporaryServerGroupRemoved:
      state.original.serverGroupIds.includes(temporaryGroupId) ||
      !serverGroupIds.includes(temporaryGroupId),
    temporaryPermissions,
    permissionsMatch,
    temporaryChannelExists,
  };

  cleanup.verified =
    cleanup.errors.length === 0 &&
    verification.clientAtOriginalChannel &&
    verification.originalServerGroupRestored &&
    verification.temporaryServerGroupRemoved &&
    verification.permissionsMatch &&
    !verification.temporaryChannelExists;
  cleanup.completedAt = new Date().toISOString();

  writeJsonAtomic(statePath, {
    ...state,
    phase: cleanup.verified ? "restored" : "restore_failed",
    cleanup,
  });
  return cleanup;
}

async function prepare(send, clid, statePath) {
  let existingState = null;
  try {
    existingState = JSON.parse(readFileSync(statePath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (existingState && existingState.phase !== "restored") {
    throw new Error(
      `Scenario state already exists in phase ${existingState.phase}; ` +
        "run --mode=restore before preparing another scene",
    );
  }

  const original = await inspectCurrent(send, clid);
  if (!original.serverGroupIds.includes(originalGroupId)) {
    throw new Error(
      `Original client must start in server group ${originalGroupId}`,
    );
  }
  if (original.serverGroupIds.includes(temporaryGroupId)) {
    throw new Error(
      `Original client unexpectedly starts in server group ${temporaryGroupId}`,
    );
  }

  const runId = randomBytes(4).toString("hex");
  const state = {
    version: 1,
    phase: "preparing",
    startedAt: new Date().toISOString(),
    fixture: {
      voicePort: 19985,
      serverQueryPort: 39986,
    },
    original,
    temporary: {
      runId,
      channelName: `TS6 Talk Power ${runId}`,
      channelId: null,
      requiredTalkPower,
      grantedTalkPower,
      serverGroupId: temporaryGroupId,
      serverGroupPermissions: temporaryGroupPermissions,
    },
    temporaryChannelId: null,
    checks: {},
    rollback: null,
  };
  writeJsonAtomic(statePath, state);

  try {
    const channelId = parseIdOutput(
      await send(
        "create scenario channel",
        `channelcreate channel_name=${state.temporary.channelName.replaceAll(
          " ",
          "\\s",
        )} channel_flag_permanent=1`,
      ),
      "cid",
    );
    state.temporary.channelId = channelId;
    state.temporaryChannelId = channelId;
    writeJsonAtomic(statePath, state);

    await send(
      "set scenario channel Talk Power",
      `channeladdperm cid=${channelId} ` +
        `permsid=i_client_needed_talk_power permvalue=${requiredTalkPower} ` +
        "permnegated=0 permskip=0",
    );

    for (const [permissionId, permvalue] of temporaryGroupPermissions) {
      await send(
        `set temporary group permission ${permissionId}`,
        `servergroupaddperm sgid=${temporaryGroupId} ` +
          `permsid=${permissionId} permvalue=${permvalue} ` +
          "permnegated=0 permskip=0",
      );
    }

    await send(
      "add temporary server group",
      `servergroupaddclient sgid=${temporaryGroupId} cldbid=${original.cldbid}`,
    );
    await send(
      "remove original admin group",
      `servergroupdelclient sgid=${originalGroupId} cldbid=${original.cldbid}`,
    );
    await send(
      "move original client to scenario channel",
      `clientmove clid=${original.clid} cid=${channelId}`,
    );

    const currentClient = await readClient(send, original.cldbid);
    const serverGroupIds = await readServerGroupIds(send, original.cldbid);
    const channelList = await send(
      "scenario verify channel",
      "channellist -flags",
    );
    const scenarioChannel = findFieldRow(channelList, "cid", channelId);
    state.checks = {
      clientOnline: Boolean(currentClient),
      clientChannelId: currentClient ? Number(currentClient.cid) : null,
      clientInScenarioChannel:
        Boolean(currentClient) && Number(currentClient.cid) === channelId,
      serverGroupIds,
      temporaryGroupAssigned: serverGroupIds.includes(temporaryGroupId),
      originalGroupRemoved: !serverGroupIds.includes(originalGroupId),
      scenarioChannelExists: Boolean(scenarioChannel),
    };
    state.passed = Object.values(state.checks).every(Boolean);
    state.phase = state.passed ? "prepared" : "prepare_failed";
    state.preparedAt = new Date().toISOString();
    writeJsonAtomic(statePath, state);
    if (!state.passed) {
      throw new Error("Scenario verification failed");
    }
    return state;
  } catch (error) {
    state.prepareError =
      error instanceof Error ? error.message : String(error);
    state.phase = "prepare_failed";
    writeJsonAtomic(statePath, state);
    state.rollback = await restoreState(
      send,
      statePath,
      state,
      "prepare-failed",
    );
    throw error;
  }
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  await withQuery(fixtureRoot, async send => {
    if (options.mode === "inspect-current") {
      process.stdout.write(
        `${JSON.stringify(await inspectCurrent(send, options.clid), null, 2)}\n`,
      );
      return;
    }

    if (options.mode === "prepare") {
      const state = await prepare(send, options.clid, options.statePath);
      process.stdout.write(
        `${JSON.stringify(
          {
            passed: state.passed,
            phase: state.phase,
            statePath: options.statePath,
            original: state.original,
            temporary: state.temporary,
            checks: state.checks,
          },
          null,
          2,
        )}\n`,
      );
      return;
    }

    const state = JSON.parse(readFileSync(options.statePath, "utf8"));
    const cleanup = await restoreState(
      send,
      options.statePath,
      state,
      "explicit-restore",
    );
    process.stdout.write(`${JSON.stringify(cleanup, null, 2)}\n`);
    if (!cleanup.verified) process.exitCode = 1;
  });
}

main().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
