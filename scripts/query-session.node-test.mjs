import assert from "node:assert/strict";
import test from "node:test";

import { createSerializedQuerySession } from "./query-session.mjs";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

test("serializes concurrent commands before they reach one query session", async () => {
  const first = deferred();
  const firstStarted = deferred();
  const commands = [];
  let opens = 0;
  const session = {
    send(label, command) {
      commands.push({ label, command });
      if (commands.length === 1) firstStarted.resolve();
      return commands.length === 1 ? first.promise : Promise.resolve("second");
    },
    close() {},
  };
  const query = createSerializedQuerySession(async () => {
    opens += 1;
    return session;
  });

  const firstResult = query.send("first", "clientinfo clid=5006");
  const secondResult = query.send("second", "serverinfo");
  await firstStarted.promise;

  assert.deepEqual(commands, [{
    label: "first",
    command: "clientinfo clid=5006",
  }]);

  first.resolve("first");
  assert.equal(await firstResult, "first");
  assert.equal(await secondResult, "second");
  assert.equal(opens, 1);
  assert.deepEqual(commands.map(item => item.label), ["first", "second"]);
});

test("closes a timed-out session and opens a clean one for the next command", async () => {
  const sessionA = {
    async send() {
      throw new Error("read member-state client 5006 timed out");
    },
    close() {
      this.closed = true;
    },
    closed: false,
  };
  const sessionB = {
    async send(label, command) {
      return `${label}:${command}`;
    },
    close() {},
  };
  const opened = [sessionA, sessionB];
  const query = createSerializedQuerySession(async () => opened.shift());

  await assert.rejects(
    query.send("read", "clientinfo clid=5006"),
    error => {
      assert.match(error.message, /timed out/);
      assert.deepEqual(error.querySessionReset, {
        closed: true,
        resetCount: 1,
      });
      return true;
    },
  );
  assert.equal(sessionA.closed, true);
  assert.equal(
    await query.send("clean", "serverinfo"),
    "clean:serverinfo",
  );
  assert.equal(query.resetCount, 1);
});

test("recovers after openSession itself fails", async () => {
  let opens = 0;
  const query = createSerializedQuerySession(async () => {
    opens += 1;
    if (opens === 1) throw new Error("login timed out");
    return {
      async send(label) {
        return label;
      },
      close() {},
    };
  });

  await assert.rejects(
    query.send("first", "serverinfo"),
    /login timed out/,
  );
  assert.equal(await query.send("second", "serverinfo"), "second");
  assert.equal(opens, 2);
  assert.equal(query.resetCount, 1);
});
