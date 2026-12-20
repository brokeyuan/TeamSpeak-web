import assert from "node:assert/strict";
import test from "node:test";
import { getUidFromPublicKey, ServerError, type Client } from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import type { ChannelEntry, ServerInfo } from "./protocol.js";
import { mayEditWelcome, writeWelcome } from "./server-welcome.js";
import { attachWelcomeCapture, parseServerProperties, toServerInfo } from "./welcome.js";

function editFixture(allow = true) {
  const commands: string[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      assert.equal(command, "permget permsid=b_virtualserver_modify_welcomemessage");
      if (!allow) throw new ServerError("2568", "insufficient client permissions");
      return [{ permsid: "b_virtualserver_modify_welcomemessage", permvalue: "1" }];
    },
    async execCommand(command: string) { commands.push(command); },
  } as unknown as Client;
  return { client, commands };
}

test("guest server identity comes from this connection's public key and survives partial refreshes", () => {
  function connect(handshake: string, extra = "") {
    const client = { handler: {} } as unknown as Client;
    const uids: string[] = [];
    attachWelcomeCapture(client, {
      onChannels() {}, onClientEnter() {}, onClientMoved() {},
      onServerInfo(info) { uids.push(info.uid); },
    });
    for (const line of [handshake, `initserver virtualserver_name=Test${extra}`]) {
      client.handler.onPacket?.({
        id: 0, clientID: 7, generationID: 0, receivedAt: 0, typeFlagged: 2, data: Buffer.from(line),
      } as Packet);
    }
    return uids;
  }
  const uid = getUidFromPublicKey("abc/def=");
  assert.deepEqual(connect("initivexpand2 omega=abc\\/def="), [uid]);
  assert.deepEqual(connect("clientinitiv omega=abc\\/def="), [uid]);
  assert.deepEqual(connect("initivexpand2 omega=abc", " virtualserver_unique_identifier=explicit"), ["explicit"]);
  assert.deepEqual(connect("clientinit client_unique_identifier=client"), [""]);
  assert.equal(toServerInfo({ virtualserver_name: "Updated" }, uid).uid, uid);
});

test("retains welcome text from initserver and partial server updates", () => {
  const events: (Partial<ServerInfo> | string)[] = [];
  const client = { handler: {} } as unknown as Client;
  attachWelcomeCapture(client, {
    onChannels() {}, onClientEnter() {}, onClientMoved() {},
    onServerInfo(info) { events.push({ welcomeMessage: info.welcomeMessage }); },
    onServerUpdated(info) { events.push(info); },
    onServerEdited() { events.push("refresh"); },
  });
  const receive = (line: string) => client.handler.onPacket?.({
    id: 0, clientID: 7, generationID: 0, receivedAt: 0, typeFlagged: 2, data: Buffer.from(line),
  } as Packet);
  receive("initserver virtualserver_name=Fixture virtualserver_welcomemessage=First\\sline\\nSecond");
  receive("notifyserverupdated virtualserver_welcomemessage= virtualserver_icon_id=42");
  receive("notifyserveredited invokername=Fixture");
  assert.deepEqual(events, [
    { welcomeMessage: "First line\nSecond" }, { welcomeMessage: "", iconId: "42" }, "refresh",
  ]);
});

test("captures authoritative channel permission hint events", () => {
  const updates: Array<Partial<ChannelEntry> & { id: string }> = [];
  const client = { handler: {} } as unknown as Client;
  attachWelcomeCapture(client, {
    onChannels() {},
    onClientEnter() {},
    onClientMoved() {},
    onServerInfo() {},
    onChannelUpdate(update) {
      updates.push(update);
    },
  });
  const receive = (line: string) => client.handler.onPacket?.({
    id: 0,
    clientID: 7,
    generationID: 0,
    receivedAt: 0,
    typeFlagged: 2,
    data: Buffer.from(line),
  } as Packet);

  receive("notifychannelpermhints cid=2 channel_permission_hints=0");
  receive("notifychannelpermhints cid=2 channel_permission_hints=-1");
  receive("notifychannelpermhints cid=2 channel_permission_hints=not-a-number");
  receive("notifychannelpermhints cid=0 channel_permission_hints=1");
  receive(
    "notifychannelpermhints cid=2 cid=3 channel_permission_hints=1",
  );
  receive(
    "notifychannelpermhints cid=2 channel_permission_hints=0 channel_permission_hints=1",
  );

  assert.deepEqual(updates, [
    { id: "2", permissionHints: "0" },
    { id: "2", permissionHints: "-1" },
  ]);
});

test("retains unsigned TS3 transfer counters and omits invalid or unavailable properties", () => {
  assert.deepEqual(parseServerProperties({
    virtualserver_id: "42",
    virtualserver_clientsonline: "14",
    virtualserver_queryclientsonline: "2",
    virtualserver_created: "1796264462",
    virtualserver_month_bytes_downloaded: "0",
    virtualserver_version: false,
    virtualserver_capability_extensions: "MATRIXCHAT,HTTPFT",
    virtualserver_flag_password: "1",
    virtualserver_password: "synthetic-secret",
    virtualserver_default_server_group: "8",
    virtualserver_default_channel_group: "0008",
    virtualserver_default_channel_admin_group: "5",
    virtualserver_hostbutton_gfx_url: "https://example.invalid/button.png",
    virtualserver_hostbutton_url: "https://example.invalid/",
    virtualserver_hostbutton_tooltip: "Visit",
    virtualserver_hostmessage: "Maintenance",
    virtualserver_hostmessage_mode: "2",
    virtualserver_hostbanner_url: "https://example.invalid/banner",
    virtualserver_hostbanner_gfx_url: "https://example.invalid/banner.png",
    virtualserver_hostbanner_gfx_interval: "90",
    virtualserver_hostbanner_mode: "1",
    virtualserver_max_download_total_bandwidth: "2048",
    virtualserver_max_upload_total_bandwidth: "18446744073709551615",
    virtualserver_download_quota: "134217728",
    virtualserver_upload_quota: "18446744073709551615",
    virtualserver_needed_identity_security_level: "9",
    virtualserver_codec_encryption_mode: "2",
    virtualserver_min_clients_in_channel_before_forced_silence: "17",
    virtualserver_log_client: "1",
    virtualserver_log_query: "0",
    virtualserver_log_channel: "1",
    virtualserver_log_permissions: "0",
    virtualserver_log_server: "1",
    virtualserver_log_filetransfer: "0",
    virtualserver_antiflood_points_tick_reduce: "7",
    virtualserver_antiflood_points_needed_command_block: "170",
    virtualserver_antiflood_points_needed_ip_block: "280",
    virtualserver_priority_speaker_dimm_modificator: "-18.0000",
    virtualserver_channel_temp_delete_delay_default: "31",
  }), {
    serverId: "42", clientsOnline: 14, queryClientsOnline: 2, created: 1796264462,
    capabilityExtensions: "MATRIXCHAT,HTTPFT",
    uploadQuota: "18446744073709551615", downloadQuota: "134217728", monthlyDownloaded: "0", passwordRequired: true,
    defaultServerGroup: "8", defaultChannelAdminGroup: "5",
    hostButtonGfxUrl: "https://example.invalid/button.png", hostButtonUrl: "https://example.invalid/",
    hostButtonTooltip: "Visit", hostMessage: "Maintenance", hostMessageMode: 2,
    hostBannerUrl: "https://example.invalid/banner", hostBannerGfxUrl: "https://example.invalid/banner.png",
    hostBannerGfxInterval: 90, hostBannerMode: 1,
    legacyDownloadBandwidth: 2, legacyUploadBandwidth: -1,
    downloadQuotaMiB: 128, uploadQuotaMiB: -1,
    neededIdentitySecurityLevel: 9, codecEncryptionMode: 2,
    minClientsInChannelBeforeForcedSilence: 17,
    logClient: true, logQuery: false, logChannel: true, logPermissions: false,
    logServer: true, logFiletransfer: false,
    antiFloodPointsTickReduce: 7, antiFloodPointsNeededCommandBlock: 170, antiFloodPointsNeededIpBlock: 280,
    prioritySpeakerDimmModificator: -18, channelTempDeleteDelayDefault: 31,
  });
});

test("does not use the phonetic name when the formal server name is missing", () => {
  const info = toServerInfo({ virtualserver_name_phonetic: "Spoken name" });
  assert.equal(info.name, "");
  assert.equal(info.namePhonetic, "Spoken name");
});

test("accepts the native limit, escapes multiline writes, and allows an explicit empty value", async () => {
  const { client, commands } = editFixture();
  assert.equal(await mayEditWelcome(client), true);
  assert.deepEqual(await writeWelcome(client, "[b]Fixture[/b]\nHello TS", "old", () => "old", () => true), { value: "[b]Fixture[/b]\nHello TS" });
  await writeWelcome(client, "", "old", () => "old", () => true);
  assert.deepEqual(commands, [
    "serveredit virtualserver_welcomemessage=[b]Fixture[\\/b]\\nHello\\sTS",
    "serveredit virtualserver_welcomemessage=",
  ]);
  assert.deepEqual(await writeWelcome(client, "a".repeat(1025), "", () => "", () => true), { error: "invalid" });
  assert.equal(commands.length, 2);
});

test("rejects permission, stale-input and connection changes before the server edit", async () => {
  const denied = editFixture(false);
  assert.deepEqual(await writeWelcome(denied.client, "new", "old", () => "old", () => true), { error: "denied" });
  const { client, commands } = editFixture();
  assert.deepEqual(await writeWelcome(client, "new", "old", () => "remote", () => true), { error: "changed" });
  assert.deepEqual(await writeWelcome(client, "new", "old", async () => undefined, () => true), { error: "unavailable" });
  assert.deepEqual(await writeWelcome(client, "new", "old", () => "old", () => false), { error: "unavailable" });
  assert.deepEqual(denied.commands, []);
  assert.deepEqual(commands, []);
});
