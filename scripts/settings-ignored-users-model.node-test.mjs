import assert from "node:assert/strict";
import test from "node:test";

import {
  IGNORED_USERS_ACTION_STATUS,
  IGNORED_USERS_STATUS,
  IGNORED_USERS_TRANSLATION_KEYS,
  aggregateIgnoredUsers,
  createIgnoredUsersModel,
  parseMatrixIdHost,
} from "../public/js/settings-ignored-users.js";

const TRANSLATIONS = Object.freeze({
  "contactlist.name.fallback": "Unknown contact",
  "universal.default.chat_server": "TeamSpeak Chat",
});

function translate(key) {
  return TRANSLATIONS[key];
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createConnection(userId, ignoredUsers) {
  const connection = {
    userId,
    reads: 0,
    removals: [],
    ignoredUsers,
    async getIgnoredUsers() {
      connection.reads += 1;
      return connection.ignoredUsers;
    },
    async removeIgnoredUser(matrixId) {
      connection.removals.push(matrixId);
      connection.ignoredUsers = connection.ignoredUsers.filter(
        user => user.id !== matrixId,
      );
    },
  };
  return connection;
}

test("translation keys and Matrix-ID host parsing match the TS6 settings contract", () => {
  assert.equal(
    IGNORED_USERS_TRANSLATION_KEYS.fallbackDisplayName,
    "contactlist.name.fallback",
  );
  assert.equal(
    IGNORED_USERS_TRANSLATION_KEYS.defaultChatServer,
    "universal.default.chat_server",
  );
  assert.equal(parseMatrixIdHost("@alice:chat.example"), "chat.example");
  assert.equal(parseMatrixIdHost("@alice:chat.example:8448"), "8448");
  assert.equal(parseMatrixIdHost("alice"), "");
});

test("multiple live connections preserve duplicate Matrix IDs and return order", () => {
  const first = createConnection("first@example", [
    { id: "@zoe:first.example", displayname: "Zoe" },
    { id: "@alice:first.example", displayname: "" },
  ]);
  const second = createConnection("second@example", [
    { id: "@alice:first.example", displayname: "Alice duplicate" },
    { id: "@bob:second.example", displayname: "Bob" },
  ]);

  const users = aggregateIgnoredUsers([
    { connection: first, connectionId: "first@example", entries: first.ignoredUsers },
    { connection: second, connectionId: "second@example", entries: second.ignoredUsers },
  ], {
    defaultHosts: ["first.example"],
    translate,
  });

  assert.deepEqual(
    users.map(({ displayName }) => displayName),
    ["Zoe", "Unknown contact", "Alice duplicate", "Bob"],
  );
  assert.equal(
    users.filter(({ matrixId }) => matrixId === "@alice:first.example").length,
    2,
  );
  assert.deepEqual(
    users
      .filter(({ matrixId }) => matrixId === "@alice:first.example")
      .map(({ connection }) => connection),
    [first, second],
  );
  assert.deepEqual(
    users.map(({ id }) => id),
    [
      "first@example@zoe:first.example",
      "first@example@alice:first.example",
      "second@example@alice:first.example",
      "second@example@bob:second.example",
    ],
  );

  const reversed = aggregateIgnoredUsers([
    { connection: second, connectionId: "second@example", entries: second.ignoredUsers },
    { connection: first, connectionId: "first@example", entries: first.ignoredUsers },
  ], {
    defaultHosts: ["first.example"],
    translate,
  });
  assert.deepEqual(
    reversed.map(({ id }) => id),
    [
      "second@example@alice:first.example",
      "second@example@bob:second.example",
      "first@example@zoe:first.example",
      "first@example@alice:first.example",
    ],
  );
});

test("full URL defaultHost uses substring matching for server subtitles", () => {
  const connection = createConnection("user@example", [
    { id: "@default:chat.example", displayname: "" },
    { id: "@matrix:matrix.example", displayname: "Matrix user" },
  ]);
  const model = createIgnoredUsersModel({
    async getConnections() {
      return [connection];
    },
    defaultHost: "https://chat.example/teamspeak/settings/chat",
  }, { translate });

  return model.refresh().then(state => {
    assert.equal(state.status, IGNORED_USERS_STATUS.ready);
    assert.deepEqual(
      state.users.map(({ displayName, host, isDefaultServer, subtitle }) => ({
        displayName,
        host,
        isDefaultServer,
        subtitle,
      })),
      [
        {
          displayName: "Unknown contact",
          host: "chat.example",
          isDefaultServer: true,
          subtitle: "TeamSpeak Chat",
        },
        {
          displayName: "Matrix user",
          host: "matrix.example",
          isDefaultServer: false,
          subtitle: "matrix.example",
        },
      ],
    );
  });
});

test("refresh concatenates connection results in completion order", async () => {
  const first = createConnection("first@example", []);
  const second = createConnection("second@example", []);
  const firstRead = deferred();
  const secondRead = deferred();
  let startedReads = 0;
  let markBothStarted;
  const bothStarted = new Promise(resolve => {
    markBothStarted = resolve;
  });

  first.getIgnoredUsers = () => {
    startedReads += 1;
    if (startedReads === 2) markBothStarted();
    return firstRead.promise;
  };
  second.getIgnoredUsers = () => {
    startedReads += 1;
    if (startedReads === 2) markBothStarted();
    return secondRead.promise;
  };

  const model = createIgnoredUsersModel({
    async getConnections() {
      return [first, second];
    },
    defaultHost: "",
  }, { translate });

  const refresh = model.refresh();
  await bothStarted;

  secondRead.resolve([
    { id: "@bob:second.example", displayname: "Bob" },
    { id: "@alice:second.example", displayname: "Alice" },
  ]);
  await new Promise(resolve => setImmediate(resolve));
  firstRead.resolve([
    { id: "@zoe:first.example", displayname: "Zoe" },
  ]);

  const state = await refresh;
  assert.deepEqual(
    state.users.map(({ displayName }) => displayName),
    ["Bob", "Alice", "Zoe"],
  );
});

test("remove calls only the connection that owns the duplicate row", async () => {
  const first = createConnection("first@example", [
    { id: "@alice:first.example", displayname: "Alice" },
  ]);
  const second = createConnection("second@example", [
    { id: "@alice:first.example", displayname: "Alice duplicate" },
  ]);
  const model = createIgnoredUsersModel({
    async getConnections() {
      return [first, second];
    },
    async getDefaultHosts() {
      return [];
    },
  }, { translate });

  await model.refresh();
  const [firstAlice, secondAlice] = model.snapshot().users;
  const result = await model.removeIgnoredUser(secondAlice.id);

  assert.equal(result.ok, true);
  assert.equal(result.status, IGNORED_USERS_ACTION_STATUS.removed);
  assert.deepEqual(first.removals, []);
  assert.deepEqual(second.removals, ["@alice:first.example"]);
  assert.equal(first.reads, 2);
  assert.equal(second.reads, 2);
  assert.deepEqual(
    result.users.map(({ id, matrixId, connection }) => ({
      id,
      matrixId,
      connection,
    })),
    [{
      id: firstAlice.id,
      matrixId: firstAlice.matrixId,
      connection: first,
    }],
  );
});

test("delete failure preserves the current rows and does not reread connections", async () => {
  const connection = createConnection("user@example", [
    { id: "@alice:chat.example", displayname: "Alice" },
  ]);
  connection.removeIgnoredUser = async matrixId => {
    connection.removals.push(matrixId);
    throw new Error("remove failed");
  };
  const model = createIgnoredUsersModel({
    async getConnections() {
      return [connection];
    },
    async getDefaultHosts() {
      return ["chat.example"];
    },
  }, { translate });

  const loaded = await model.refresh();
  const result = await model.removeIgnoredUser(loaded.users[0].id);

  assert.equal(result.ok, false);
  assert.equal(result.status, IGNORED_USERS_ACTION_STATUS.deleteFailed);
  assert.match(result.error.message, /remove failed/);
  assert.deepEqual(result.users, loaded.users);
  assert.equal(connection.reads, 1);
  assert.deepEqual(connection.removals, ["@alice:chat.example"]);
  assert.deepEqual(model.snapshot(), loaded);
});

test("a partial reread replaces successful connections and preserves failed ones", async () => {
  const first = createConnection("first@example", [
    { id: "@alice:first.example", displayname: "Alice" },
  ]);
  const second = createConnection("second@example", [
    { id: "@bob:second.example", displayname: "Bob" },
  ]);
  const model = createIgnoredUsersModel({
    async getConnections() {
      return [first, second];
    },
    async getDefaultHosts() {
      return ["second.example"];
    },
  }, { translate });

  const initial = await model.refresh();
  assert.equal(initial.status, IGNORED_USERS_STATUS.ready);

  first.ignoredUsers = [
    { id: "@carol:first.example", displayname: "Carol" },
  ];
  second.getIgnoredUsers = async () => {
    throw new Error("connection unavailable");
  };
  const partial = await model.refresh();

  assert.equal(partial.status, IGNORED_USERS_STATUS.partial);
  assert.deepEqual(
    partial.users.map(({ displayName }) => displayName),
    ["Carol", "Bob"],
  );
  assert.equal(partial.errors.length, 1);
  assert.equal(partial.errors[0].connectionId, "second@example");
  assert.equal(partial.errors[0].operation, "getIgnoredUsers");
});

test("a successful reread replaces previous rows instead of merging them", async () => {
  const connection = createConnection("user@example", [
    { id: "@alice:chat.example", displayname: "Alice" },
  ]);
  const model = createIgnoredUsersModel({
    async getConnections() {
      return [connection];
    },
    async getDefaultHosts() {
      return ["chat.example"];
    },
  }, { translate });

  await model.refresh();
  connection.ignoredUsers = [
    { id: "@bob:chat.example", displayname: "Bob" },
  ];
  const refreshed = await model.refresh();

  assert.deepEqual(
    refreshed.users.map(({ displayName }) => displayName),
    ["Bob"],
  );
});

test("a missing adapter has a stable idle and empty ready state", async () => {
  const model = createIgnoredUsersModel();

  assert.deepEqual(model.snapshot(), {
    status: IGNORED_USERS_STATUS.idle,
    users: [],
    errors: [],
  });
  assert.deepEqual(await model.refresh(), {
    status: IGNORED_USERS_STATUS.ready,
    users: [],
    errors: [],
  });
  assert.deepEqual(await model.refresh(), {
    status: IGNORED_USERS_STATUS.ready,
    users: [],
    errors: [],
  });
});
