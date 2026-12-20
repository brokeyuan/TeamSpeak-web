import assert from "node:assert/strict";
import test from "node:test";
import { CommandTimeoutError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import type { ChannelEntry } from "./protocol.js";
import { attachVoiceRows } from "./voice-rows.js";
import { operateTemporaryPasswords, TemporaryPasswordError } from "./temporary-passwords.js";

const channel: ChannelEntry = {
  id: "7", parentID: "0", name: "Protected Fixture", passwordProtected: true,
};
const openChannel: ChannelEntry = { ...channel, passwordProtected: false };
const fake = (options: { denied?: boolean; noOverview?: boolean; wrongPassword?: boolean; duplicate?: boolean; noReply?: boolean } = {}) => {
  const commands: string[] = [];
  let feed: (name: string, row: Record<string, string>) => void;
  const client = {
    async execCommandWithResponse(command: string) {
      if (command.startsWith("permget ")) {
        if (options.denied || options.noOverview) throw new ServerError("2568", "denied");
        return [
          { permsid: "b_virtualserver_modify_temporary_passwords", permvalue: "1" },
          { permsid: "b_virtualserver_modify_temporary_passwords_own", permvalue: "0" },
        ];
      }
      commands.push(command);
      if (options.denied) throw new ServerError("2568", "denied");
      feed("notifyservertemppasswordlist", {
        nickname: "Fixture Admin", uid: "fixture-owner", desc: "Fixture", pw_clear: "secret",
        start: "1796300000", end: "1796303600", tcid: "7",
      });
      return [];
    },
    async execCommand(command: string) {
      commands.push(command);
      if (options.wrongPassword) throw new ServerError("781", "wrong password");
      if (options.duplicate) throw new ServerError("1282", "duplicate");
      if (options.noReply) throw new CommandTimeoutError(command);
    },
  } as unknown as Client;
  feed = attachVoiceRows(client);
  return { client, commands };
};

test("reads native temporary-password fields and permissions", async () => {
  const { client, commands } = fake();
  const result = await operateTemporaryPasswords(client, { action: "list" }, "fixture-owner", channel, value => value, () => true);
  assert.equal(result.rows?.[0]?.password, "secret");
  assert.equal(result.rows?.[0]?.own, true);
  assert.deepEqual(commands, ["servertemppasswordlist"]);
});

test("validates a protected channel before adding a temporary password", async () => {
  const { client, commands } = fake();
  await assert.rejects(
    operateTemporaryPasswords(client, {
      action: "create", password: "new-secret", description: "Fixture", channelId: "7", channelPassword: "", duration: 3600,
    }, "", channel, value => value, () => true),
    error => error instanceof TemporaryPasswordError && error.failure === "channelPasswordRequired",
  );
  assert.deepEqual(commands, []);
  const accepted = await operateTemporaryPasswords(client, {
    action: "create", password: "new-secret", description: "Fixture", channelId: "7", channelPassword: "channel-secret", duration: 3600,
  }, "", channel, value => value, () => true);
  assert.deepEqual(accepted, {});
  assert.deepEqual(commands, [
    "verifychannelpassword cid=7 password=channel-secret",
    "servertemppasswordadd pw=new-secret desc=Fixture duration=3600 tcid=7 tcpw=channel-secret",
  ]);
});

test("maps duplicate and wrong channel passwords without exposing command values", async () => {
  const duplicate = fake({ duplicate: true });
  await assert.rejects(operateTemporaryPasswords(duplicate.client, {
    action: "create", password: "secret", description: "", channelId: "7", channelPassword: "channel-secret", duration: 3600,
  }, "", channel, value => value, () => true),
    error => error instanceof TemporaryPasswordError && error.failure === "duplicate");
  const wrong = fake({ wrongPassword: true });
  await assert.rejects(operateTemporaryPasswords(wrong.client, {
    action: "create", password: "secret", description: "", channelId: "7", channelPassword: "channel-secret", duration: 3600,
  }, "", channel, value => value, () => true),
    error => error instanceof TemporaryPasswordError && error.failure === "wrongChannelPassword");
  assert.equal((await operateTemporaryPasswords(fake({ denied: true }).client, { action: "capabilities" }, "", openChannel, value => value, () => true)).capabilities?.list, false);
});

test("only exposes a read-only list when the voice client cannot inspect effective permissions", async () => {
  const { client, commands } = fake({ noOverview: true });
  const result = await operateTemporaryPasswords(client, { action: "list" }, "", channel, value => value, () => true);
  assert.deepEqual(result.capabilities, { list: true, create: false, deleteAny: false, deleteOwn: false });
  assert.equal(result.rows?.length, 1);
  await assert.rejects(operateTemporaryPasswords(client, { action: "delete", password: "secret" }, "", channel, value => value, () => true));
  assert.deepEqual(commands, ["servertemppasswordlist"]);
});

test("redacts temporary passwords from lost command acknowledgements", async () => {
  const { client } = fake({ noReply: true });
  await assert.rejects(
    operateTemporaryPasswords(client, { action: "delete", password: "secret" }, "", channel, value => value, () => true),
    error => error instanceof TemporaryPasswordError && error.failure === "outcomeUnknown" && error.message === "outcomeUnknown",
  );
});
