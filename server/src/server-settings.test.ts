import assert from "node:assert/strict";
import test from "node:test";
import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { acquireServerSettingsMutation, readEditableServerSettings, writeServerSettings } from "./server-settings.js";

function fixture(
  permissions: string[],
  failure?: Error,
  lists: Record<string, Record<string, string>[]> = {},
  responseFailure?: Error,
) {
  const writes: string[] = [];
  const reads: string[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      reads.push(command);
      if (responseFailure) throw responseFailure;
      if (Object.hasOwn(lists, command)) return lists[command];
      assert.match(command, /^permget /);
      return permissions.map(permission => ({ permsid: "b_virtualserver_modify_" + permission, permvalue: "1" }));
    },
    async execCommand(command: string) {
      writes.push(command);
      if (failure) throw failure;
    },
  } as unknown as Client;
  return { client, writes, reads };
}

test("allows only one in-flight mutation per resolved TeamSpeak endpoint", () => {
  const first = acquireServerSettingsMutation("127.0.0.1:19985");
  assert(first);
  const unrelated = acquireServerSettingsMutation("127.0.0.1:9987");
  assert(unrelated);
  try {
    assert.equal(acquireServerSettingsMutation("127.0.0.1:19985"), undefined);
  } finally {
    first();
    unrelated();
  }
  const next = acquireServerSettingsMutation("127.0.0.1:19985");
  assert(next);
  next();
});

test("returns only editable fields that the real server has supplied", async () => {
  const { client } = fixture(["name", "reserved_slots", "weblist"]);
  assert.deepEqual(await readEditableServerSettings(client,
    { name: "Fixture", reservedSlots: 0, webListEnabled: false, welcomeMessage: "Read only" }),
  { fields: { name: "Fixture", reservedSlots: 0, webListEnabled: false } });
});

test("writes changed fields with one escaped TS3 serveredit", async () => {
  const { client, writes } = fixture(["name", "maxclients", "welcomemessage", "weblist"]);
  const expected = { name: "Before", maxClients: 10, webListEnabled: true, welcomeMessage: "" };
  const changes = { name: "Name | Test", maxClients: 10, webListEnabled: false, welcomeMessage: "Hi\nFixture" };
  assert.deepEqual(await writeServerSettings(client, changes, expected, async () => expected, () => true),
    { fields: { name: changes.name, webListEnabled: false, welcomeMessage: changes.welcomeMessage } });
  assert.equal(writes[0], String.raw`serveredit virtualserver_name=Name\s\p\sTest virtualserver_weblist_enabled=0 virtualserver_welcomemessage=Hi\nFixture`);
  assert.equal(writes.length, 1);
});

test("reads and writes the MSI advanced server setting fields", async () => {
  const fields = {
    hostButtonGfxUrl: "https://example.invalid/button.png", hostButtonUrl: "https://example.invalid/",
    hostButtonTooltip: "Host", hostMessage: "Notice", hostMessageMode: 1,
    legacyDownloadBandwidth: 40, legacyUploadBandwidth: 30, downloadQuotaMiB: 128, uploadQuotaMiB: 256,
    minClientsInChannelBeforeForcedSilence: 4, neededIdentitySecurityLevel: 21, codecEncryptionMode: 2,
    logClient: true, logQuery: false, logChannel: true, logPermissions: false, logServer: true, logFiletransfer: false,
    antiFloodPointsTickReduce: 5, antiFloodPointsNeededCommandBlock: 150, antiFloodPointsNeededIpBlock: 250,
    prioritySpeakerDimmModificator: -18, channelTempDeleteDelayDefault: 31,
    hostBannerUrl: "https://example.invalid/banner", hostBannerGfxUrl: "https://example.invalid/banner.png",
    hostBannerGfxInterval: 60, hostBannerMode: 2,
  };
  const permissions = ["hostbutton", "hostmessage", "ft_settings", "ft_quotas", "channel_forced_silence",
    "needed_identity_security_level", "codec_encryption_mode", "log_settings", "antiflood",
    "priority_speaker_dimm_modificator", "channel_temp_delete_delay_default", "hostbanner"];
  const { client, writes } = fixture(permissions);
  assert.deepEqual(await readEditableServerSettings(client, fields), { fields });
  const changes = { ...fields, legacyDownloadBandwidth: 41, legacyUploadBandwidth: 31,
    downloadQuotaMiB: 129, uploadQuotaMiB: 257, hostBannerMode: 1 };
  assert.deepEqual(await writeServerSettings(client, changes, fields, async () => fields, () => true),
    { fields: { legacyDownloadBandwidth: 41, legacyUploadBandwidth: 31,
      downloadQuotaMiB: 129, uploadQuotaMiB: 257, hostBannerMode: 1 } });
  assert.equal(writes.length, 1);
  assert.match(writes[0], /virtualserver_max_download_total_bandwidth=41984/);
  assert.match(writes[0], /virtualserver_upload_quota=269484032/);
  assert.match(writes[0], /virtualserver_hostbanner_mode=1/);
});

test("rejects unknown, inaccessible, stale and disconnected changes before sending serveredit", async () => {
  const { client, writes } = fixture(["name"]);
  const current = async () => ({ name: "Existing", maxClients: 10 });
  assert.deepEqual(await writeServerSettings(client, { password: "unhandled" }, { password: "" }, current, () => true), { error: "invalid" });
  assert.deepEqual(await writeServerSettings(client, { maxClients: 11 }, { maxClients: 10 }, current, () => true), { error: "denied" });
  assert.deepEqual(await writeServerSettings(client, { name: "New" }, { name: "Stale" }, current, () => true), { error: "changed" });
  assert.deepEqual(await writeServerSettings(client, { name: "New" }, { name: "Existing" }, current, () => false), { error: "unavailable" });
  assert.deepEqual(writes, []);
});

test("preserves the distinction between a TS3 rejection and unknown delivery", async () => {
  const changes = { name: "New" };
  const expected = { name: "Existing" };
  const denied = fixture(["name"], new ServerError("2568", "insufficient client permissions"));
  const timeout = fixture(["name"], new Error("Timed out"));
  assert.deepEqual(await writeServerSettings(denied.client, changes, expected, async () => expected, () => true),
    { error: "denied", code: 2568, message: "insufficient client permissions", failedProperties: ["name"] });
  assert.deepEqual(await writeServerSettings(timeout.client, changes, expected, async () => expected, () => true),
    { error: "unavailable", outcomeUnknown: true });
});

test("preserves a real anti-flood server rejection during permission probes and serveredit", async () => {
  const changes = { name: "New" };
  const expected = { name: "Existing" };
  const flooding = new ServerError("524", "client is flooding");
  const expectedFailure = { error: "unavailable", code: 524, message: "client is flooding" };
  const probe = fixture(["name"], undefined, {}, flooding);
  const edit = fixture(["name"], flooding);

  assert.deepEqual(await readEditableServerSettings(probe.client, expected), expectedFailure);
  assert.deepEqual(await writeServerSettings(probe.client, changes, expected, async () => expected, () => true),
    expectedFailure);
  assert.deepEqual(probe.writes, []);
  assert.deepEqual(await writeServerSettings(edit.client, changes, expected, async () => expected, () => true),
    { ...expectedFailure, failedProperties: ["name"] });
  assert.equal(edit.writes.length, 1);
});

test("preserves anti-flood failures while reading current values and default groups", async () => {
  const flooding = new ServerError("524", "client is flooding");
  const expectedFailure = { error: "unavailable", code: 524, message: "client is flooding" };
  const { client } = fixture(["name"]);
  assert.deepEqual(await writeServerSettings(
    client,
    { name: "New" },
    { name: "Existing" },
    async () => {
      throw flooding;
    },
    () => true,
  ), expectedFailure);

  const groupClient = {
    async execCommandWithResponse(command: string) {
      if (command.startsWith("permget ")) {
        return [{ permsid: "b_virtualserver_modify_default_servergroup", permvalue: "1" }];
      }
      if (command === "servergrouplist") throw flooding;
      assert.fail(`unexpected command: ${command}`);
    },
    async execCommand() {
      assert.fail("serveredit must not run after a default-group query failure");
    },
  } as unknown as Client;
  assert.deepEqual(await writeServerSettings(
    groupClient,
    { defaultServerGroup: "9" },
    { defaultServerGroup: "8" },
    async () => ({ defaultServerGroup: "8" }),
    () => true,
  ), expectedFailure);
});

test("returns only password presence to a permitted editor", async () => {
  const { client } = fixture(["password"]);
  assert.deepEqual(await readEditableServerSettings(client, { passwordRequired: true, passwordRevision: 4 }),
    { fields: {}, password: { required: true, revision: 4 } });
  assert.deepEqual(await readEditableServerSettings(client, { passwordRevision: 4 }), { fields: {} });
});

test("adds, replaces and clears a password without returning it in the saved fields", async () => {
  const { client, writes } = fixture(["password", "name"]);
  const snapshot = (passwordRequired: boolean) => async () => ({ passwordRequired, passwordRevision: 4, name: "Before" });
  assert.deepEqual(await writeServerSettings(client, { name: "After" }, { name: "Before" }, snapshot(false), () => true,
    { value: "Fixture | Word", expectedRequired: false, revision: 4 }), { fields: { name: "After" } });
  assert.deepEqual(await writeServerSettings(client, {}, {}, snapshot(true), () => true,
    { value: "Replacement", expectedRequired: true, revision: 4 }), { fields: {} });
  assert.deepEqual(await writeServerSettings(client, {}, {}, snapshot(true), () => true,
    { value: "", expectedRequired: true, revision: 4 }), { fields: {} });
  assert.deepEqual(writes, [
    String.raw`serveredit virtualserver_name=After virtualserver_password=Fixture\s\p\sWord`,
    "serveredit virtualserver_password=Replacement",
    "serveredit virtualserver_password=",
  ]);
});

test("rejects password editing without permission or after an unseen server edit", async () => {
  const denied = fixture(["name"]);
  const permitted = fixture(["password"]);
  const current = async () => ({ passwordRequired: true, passwordRevision: 5 });
  const change = { value: "Replacement", expectedRequired: true, revision: 4 };
  assert.deepEqual(await writeServerSettings(denied.client, {}, {}, current, () => true, change), { error: "denied" });
  assert.deepEqual(await writeServerSettings(permitted.client, {}, {}, current, () => true, change), { error: "changed" });
  assert.deepEqual(denied.writes, []);
  assert.deepEqual(permitted.writes, []);
});

const defaultGroupLists = {
  servergrouplist: [
    { sgid: "9", type: "1", name: "Temporary", sortid: "10", savedb: "0" },
    { sgid: "2", type: "2", name: "Query role", sortid: "0", savedb: "1" },
    { sgid: "8", type: "1", name: "Guest", sortid: "10", savedb: "0" },
    { sgid: "6", type: "1", name: "First", sortid: "3", savedb: "1" },
  ],
  channelgrouplist: [
    { cgid: "9", type: "1", name: "Channel test", sortid: "4", savedb: "1" },
    { cgid: "5", type: "1", name: "Channel admin", sortid: "1", savedb: "1" },
    { cgid: "1", type: "0", name: "Template", sortid: "0", savedb: "0" },
    { cgid: "8", type: "1", name: "Channel guest", sortid: "8", savedb: "0" },
  ],
};

test("returns editable default scopes in the native group-list order", async () => {
  const { client, reads } = fixture(["default_servergroup", "default_channeladmingroup"], undefined, defaultGroupLists);
  assert.deepEqual(await readEditableServerSettings(client,
    { defaultServerGroup: "8", defaultChannelGroup: "8", defaultChannelAdminGroup: "5" }), {
    fields: { defaultServerGroup: "8", defaultChannelAdminGroup: "5" },
    defaultGroups: {
      server: [
        { id: "9", name: "Temporary", permanent: false },
        { id: "8", name: "Guest", permanent: false },
        { id: "6", name: "First", permanent: true },
      ],
      channel: [
        { id: "9", name: "Channel test", permanent: true },
        { id: "5", name: "Channel admin", permanent: true },
        { id: "8", name: "Channel guest", permanent: false },
      ],
    },
  });
  assert.equal(reads.filter(command => command === "channelgrouplist").length, 1);
});

test("uses each group's own catalogue and rejects changed, lost or unassignable default groups", async () => {
  const permissions = ["default_servergroup", "default_channelgroup", "default_channeladmingroup"];
  const { client, writes, reads } = fixture(permissions, undefined, defaultGroupLists);
  const expected = { defaultServerGroup: "8", defaultChannelGroup: "8", defaultChannelAdminGroup: "5" };
  const active = () => true;
  const current = async () => expected;
  assert.deepEqual(await writeServerSettings(client, { defaultServerGroup: "2" }, expected, current, active), { error: "changed" });
  assert.deepEqual(await writeServerSettings(client, { defaultChannelAdminGroup: "6" }, expected, current, active), { error: "changed" });
  assert.deepEqual(await writeServerSettings(client, { defaultServerGroup: "18446744073709551616" }, expected, current, active), { error: "invalid" });
  assert.deepEqual(await writeServerSettings(client, { defaultServerGroup: "9" }, expected,
    async () => ({ defaultServerGroup: "6" }), active), { error: "changed" });
  assert.deepEqual(writes, []);
  reads.length = 0;
  const changes = { defaultServerGroup: "9", defaultChannelGroup: "5", defaultChannelAdminGroup: "9" };
  assert.deepEqual(await writeServerSettings(client, changes, expected, current, active), { fields: changes });
  assert.deepEqual(writes, [
    "serveredit virtualserver_default_server_group=9 virtualserver_default_channel_group=5 virtualserver_default_channel_admin_group=9",
  ]);
  assert.deepEqual(reads.filter(command => command.endsWith("grouplist")).sort(), ["channelgrouplist", "servergrouplist"]);
});
