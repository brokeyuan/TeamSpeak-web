import assert from "node:assert/strict";
import test from "node:test";
import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import { attachWelcomeCapture } from "./welcome.js";
import { attachNeededPermissions } from "./needed-permissions.js";
import {
  readChannelPermissions,
  readGroupPermissionGroups,
  readGroupPermissionCatalogs,
  readGroupPermissions,
  writeChannelPermission,
  writeGroupPermission,
} from "./server-permissions.js";

type Row = Record<string, string>;

function fixture(respond: (
  command: string,
  feed: (packet: string) => void,
) => Promise<Row[] | void>) {
  const issued: string[] = [];
  let fake: Client;
  const feed = (text: string) => fake.handler.onPacket?.({
    id: 0,
    clientID: 7,
    generationID: 0,
    receivedAt: Date.now(),
    typeFlagged: 2,
    data: Buffer.from(text),
  } as Packet);
  fake = {
    handler: {},
    async execCommandWithResponse(command: string) {
      issued.push(command);
      return await respond(command, feed) ?? [];
    },
    async execCommand(command: string) {
      issued.push(command);
    },
  } as unknown as Client;
  attachWelcomeCapture(fake, {
    onChannels() {},
    onServerInfo() {},
    onClientEnter() {},
    onClientMoved() {},
  });
  return { fake, issued };
}

function feedCatalog(feed: (packet: string) => void): void {
  for (const row of [
    "notifypermissionlist group_id_end=25",
    "notifypermissionlist permid=10 permname=b_channel_join_ignore_password permdesc=Ignore channel passwords",
    "notifypermissionlist permid=20 permname=i_channel_join_power permdesc=Join power",
    "notifypermissionlist group_id_end=45",
    "notifypermissionlist permid=30 permname=i_group_needed_modify_power permdesc=Group needed modify power",
    "notifypermissionlist permid=40 permname=i_group_modify_power permdesc=Group modify power",
  ]) feed(row);
}

function feedServerAssignments(feed: (packet: string) => void): void {
  for (const row of [
    "notifyservergrouppermlist sgid=6 permsid=b_channel_join_ignore_password permvalue=1 permnegated=0 permskip=1",
    "notifyservergrouppermlist sgid=6 permsid=i_channel_join_power permvalue=30 permnegated=1 permskip=0",
    "notifyservergrouppermlist sgid=6 permsid=i_group_needed_modify_power permvalue=50 permnegated=0 permskip=0",
    "notifyservergrouppermlist sgid=6 permsid=i_group_modify_power permvalue=25 permnegated=0 permskip=0",
    "notifyservergrouppermlist sgid=6 permsid=i_future_permission permvalue=7 permnegated=0 permskip=0",
  ]) feed(row);
}

function capabilityRows(overrides: Row[] = []): Row[] {
  const values = new Map([
    ["b_virtualserver_servergroup_permission_list", "1"],
    ["b_permission_modify_power_ignore", "0"],
    ["i_group_modify_power", "75"],
    ["i_permission_modify_power", "75"],
    ["i_needed_modify_power_channel_join_ignore_password", "25"],
    ["i_needed_modify_power_channel_join_power", "50"],
    ["i_needed_modify_power_group_needed_modify_power", "75"],
    ["i_needed_modify_power_group_modify_power", "80"],
    ["i_needed_modify_power_future_permission", "10"],
  ]);
  for (const row of overrides) {
    if (row.permsid && row.permvalue !== undefined) values.set(row.permsid, row.permvalue);
  }
  return [...values].map(([permsid, permvalue]) => ({ permsid, permvalue }));
}

function feedChannelAssignments(feed: (packet: string) => void): void {
  for (const row of [
    "notifychannelpermlist cid=12 permsid=b_channel_join_ignore_password permvalue=1 permnegated=1 permskip=1",
    "notifychannelpermlist cid=12 permsid=i_channel_needed_modify_power permvalue=25",
    "notifychannelpermlist cid=12 permsid=i_channel_needed_permission_modify_power permvalue=30",
    "notifychannelpermlist cid=12 permsid=i_future_permission permvalue=7",
  ]) feed(row);
}

function channelCapabilityRows(overrides: Row[] = []): Row[] {
  const values = new Map([
    ["b_virtualserver_channel_permission_list", "1"],
    ["b_permission_modify_power_ignore", "0"],
    ["i_group_modify_power", "75"],
    ["i_permission_modify_power", "75"],
    ["i_channel_modify_power", "40"],
    ["i_channel_permission_modify_power", "60"],
    ["i_needed_modify_power_channel_join_ignore_password", "25"],
    ["i_needed_modify_power_channel_join_power", "50"],
    ["i_needed_modify_power_group_needed_modify_power", "75"],
    ["i_needed_modify_power_group_modify_power", "80"],
    ["i_needed_modify_power_future_permission", "10"],
  ]);
  for (const row of overrides) {
    if (row.permsid && row.permvalue !== undefined) values.set(row.permsid, row.permvalue);
  }
  return [...values].map(([permsid, permvalue]) => ({ permsid, permvalue }));
}

test("server group permissions follow catalog order, categories, values and flags", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "servergrouppermlist sgid=6 -permsid") {
      feedServerAssignments(feed);
      return;
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) return capabilityRows();
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readGroupPermissions(fake, "serverGroup", "6");

  assert.equal(report.scope, "serverGroup");
  assert.equal(report.groupId, "6");
  assert.equal(report.canList, true);
  assert.equal(report.editable, true);
  assert.equal(report.supportsFlags, true);
  assert.equal(report.groupModifyPower, 75);
  assert.equal(report.neededGroupModifyPower, 50);
  assert.equal(report.permissionModifyPower, 75);
  assert.deepEqual(report.rows.map(row => [
    row.id,
    row.numericId,
    row.category.key,
    row.value,
    row.negated,
    row.skip,
    row.editable,
  ]), [
    ["b_channel_join_ignore_password", 10, "category:0", 1, false, true, true],
    ["i_channel_join_power", 20, "category:0", 30, true, false, true],
    ["i_group_needed_modify_power", 30, "category:1", 50, false, false, true],
    ["i_group_modify_power", 40, "category:1", 25, false, false, false],
    ["i_future_permission", undefined, "uncategorized:26", 7, false, false, false],
  ]);
  assert.deepEqual(report.categories.map(category => [
    category.key,
    category.root,
    category.section,
  ]), [
    ["category:0", "global", null],
    ["category:1", "global", "information"],
    ["uncategorized:26", "uncategorized", null],
  ]);
  const capabilityRead = issued.find(command => command.startsWith("permget "));
  assert.ok(capabilityRead?.startsWith(
    "permget permsid=b_virtualserver_servergroup_permission_list" +
    "|permsid=b_permission_modify_power_ignore" +
    "|permsid=i_group_modify_power" +
    "|permsid=i_permission_modify_power",
  ), issued.join("\n"));
});

test("permission reports refresh control values even when only part is cached", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "servergrouppermlist sgid=6 -permsid") {
      feedServerAssignments(feed);
      return;
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) {
      return capabilityRows([{
        permsid: "b_permission_modify_power_ignore",
        permvalue: "1",
      }]);
    }
    throw new Error(`Unexpected command: ${command}`);
  });
  attachNeededPermissions(fake);
  for (const packet of [
    "notifypermissionlist permid=100 permname=b_virtualserver_servergroup_permission_list permdesc=List server group permissions",
    "notifypermissionlist permid=101 permname=b_permission_modify_power_ignore permdesc=Ignore permission modify power",
    "notifypermissionlist permid=102 permname=i_group_modify_power permdesc=Group modify power",
    "notifypermissionlist permid=103 permname=i_permission_modify_power permdesc=Permission modify power",
    "notifypermissionlist permid=110 permname=i_needed_modify_power_channel_join_ignore_password permdesc=Needed modify power",
    "notifypermissionlist permid=111 permname=i_needed_modify_power_channel_join_power permdesc=Needed modify power",
    "notifypermissionlist permid=112 permname=i_needed_modify_power_group_needed_modify_power permdesc=Needed modify power",
    "notifypermissionlist permid=113 permname=i_needed_modify_power_group_modify_power permdesc=Needed modify power",
    "notifyclientneededpermissions permid=100,102,103,110,111,112,113 permvalue=1,75,75,25,50,75,80",
  ]) {
    fake.handler.onPacket?.({
      id: 0,
      clientID: 7,
      generationID: 0,
      receivedAt: Date.now(),
      typeFlagged: 2,
      data: Buffer.from(packet),
    } as Packet);
  }

  const report = await readGroupPermissions(fake, "serverGroup", "6");

  assert.equal(report.editable, true);
  assert.ok(
    issued.some(command =>
      command.startsWith(
        "permget permsid=b_virtualserver_servergroup_permission_list" +
        "|permsid=b_permission_modify_power_ignore" +
        "|permsid=i_group_modify_power" +
        "|permsid=i_permission_modify_power",
      )),
    issued.join("\n"),
  );
});

test("permission reports refresh stale cached control values from the server", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "channelgrouppermlist cgid=9 -permsid") {
      for (const row of [
        "notifychannelgrouppermlist cgid=9 permsid=b_channel_join_ignore_password permvalue=1 permnegated=0 permskip=1",
        "notifychannelgrouppermlist cgid=9 permsid=i_channel_join_power permvalue=30 permnegated=1 permskip=0",
        "notifychannelgrouppermlist cgid=9 permsid=i_group_needed_modify_power permvalue=50",
        "notifychannelgrouppermlist cgid=9 permsid=i_group_modify_power permvalue=25",
      ]) feed(row);
      return;
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) {
      return capabilityRows([{
        permsid: "b_virtualserver_channelgroup_permission_list",
        permvalue: "1",
      }]);
    }
    throw new Error(`Unexpected command: ${command}`);
  });
  attachNeededPermissions(fake);
  for (const packet of [
    "notifypermissionlist permid=100 permname=b_virtualserver_channelgroup_permission_list permdesc=List channel group permissions",
    "notifypermissionlist permid=101 permname=b_permission_modify_power_ignore permdesc=Ignore permission modify power",
    "notifypermissionlist permid=102 permname=i_group_modify_power permdesc=Group modify power",
    "notifypermissionlist permid=103 permname=i_permission_modify_power permdesc=Permission modify power",
    "notifyclientneededpermissions permid=100,101,102,103 permvalue=0,0,75,75",
  ]) {
    fake.handler.onPacket?.({
      id: 0,
      clientID: 7,
      generationID: 0,
      receivedAt: Date.now(),
      typeFlagged: 2,
      data: Buffer.from(packet),
    } as Packet);
  }

  const report = await readGroupPermissions(fake, "channelGroup", "9");

  assert.equal(report.canList, true);
  assert.ok(
    issued.some(command =>
      command.startsWith("permget permsid=b_virtualserver_channelgroup_permission_list")),
    issued.join("\n"),
  );
});

test("denied combined control probes still re-read a stale cached list value", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "channelgrouppermlist cgid=9 -permsid") {
      feed("notifychannelgrouppermlist cgid=9 permsid=i_group_needed_modify_power permvalue=100");
      return;
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) {
      if (command.includes("|")) {
        throw new ServerError("2568", "one requested permission is unavailable");
      }
      if (command === "permget permsid=b_virtualserver_channelgroup_permission_list") {
        return [{
          permsid: "b_virtualserver_channelgroup_permission_list",
          permvalue: "1",
        }];
      }
      return capabilityRows([
        { permsid: "i_group_modify_power", permvalue: "100" },
        { permsid: "i_permission_modify_power", permvalue: "100" },
      ]);
    }
    throw new Error(`Unexpected command: ${command}`);
  });
  attachNeededPermissions(fake);
  for (const packet of [
    "notifypermissionlist permid=100 permname=b_virtualserver_channelgroup_permission_list permdesc=List channel group permissions",
    "notifypermissionlist permid=101 permname=b_permission_modify_power_ignore permdesc=Ignore permission modify power",
    "notifypermissionlist permid=102 permname=i_group_modify_power permdesc=Group modify power",
    "notifypermissionlist permid=103 permname=i_permission_modify_power permdesc=Permission modify power",
    "notifyclientneededpermissions permid=100,101,102,103 permvalue=0,0,100,100",
  ]) {
    fake.handler.onPacket?.({
      id: 0,
      clientID: 7,
      generationID: 0,
      receivedAt: Date.now(),
      typeFlagged: 2,
      data: Buffer.from(packet),
    } as Packet);
  }

  const report = await readGroupPermissions(fake, "channelGroup", "9");

  assert.equal(report.canList, true);
  assert.ok(
    issued.includes("permget permsid=b_virtualserver_channelgroup_permission_list"),
    issued.join("\n"),
  );
});

test("assigned rows retry a denied grant probe without querying the full catalogue", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "channelgrouppermlist cgid=9 -permsid") {
      feed("notifychannelgrouppermlist cgid=9 permsid=i_group_needed_modify_power permvalue=100");
      feed("notifychannelgrouppermlist cgid=9 permsid=i_client_talk_power permvalue=23");
      return;
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      feed("notifypermissionlist permid=218 permname=i_client_talk_power permdesc=Client talk power");
      return;
    }
    if (command.startsWith("permget ")) {
      if (command.includes("i_needed_modify_power_client_talk_power") && command.includes("|")) {
        throw new ServerError("2568", "one requested permission is unavailable");
      }
      if (command === "permget permsid=i_needed_modify_power_client_talk_power") {
        return [{ permsid: "i_needed_modify_power_client_talk_power", permvalue: "100" }];
      }
      return capabilityRows([
        { permsid: "b_virtualserver_channelgroup_permission_list", permvalue: "1" },
        { permsid: "i_group_modify_power", permvalue: "100" },
        { permsid: "i_permission_modify_power", permvalue: "100" },
      ]);
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readGroupPermissions(fake, "channelGroup", "9");
  const target = report.rows.find(row => row.id === "i_client_talk_power");

  assert.equal(report.canList, true);
  assert.equal(target?.editable, true);
  assert.ok(
    issued.includes("permget permsid=i_needed_modify_power_client_talk_power"),
    issued.join("\n"),
  );
  assert.equal(
    issued.filter(command => command === "permget permsid=i_needed_modify_power_client_talk_power").length,
    1,
  );
});

test("permission reports fall back to explicit queries before the needed cache is ready", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "servergrouppermlist sgid=6 -permsid") {
      feedServerAssignments(feed);
      return;
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) return capabilityRows();
    throw new Error(`Unexpected command: ${command}`);
  });
  attachNeededPermissions(fake);

  const report = await readGroupPermissions(fake, "serverGroup", "6");

  assert.equal(report.editable, true);
  assert.ok(
    issued.some(command =>
      command.startsWith("permget permsid=") &&
      command.includes("i_needed_modify_power_channel_join_ignore_password")),
    issued.join("\n"),
  );
});

test("permission reports stay read-only when the scope list permission is absent", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "channelgrouppermlist cgid=9 -permsid") {
      feed("notifychannelgrouppermlist cgid=9 permsid=b_channel_join_ignore_password permvalue=1");
      return;
    }
    if (command === "permissionlist") {
      feed("notifypermissionlist group_id_end=25");
      feed("notifypermissionlist permid=10 permname=b_channel_join_ignore_password permdesc=Ignore password");
      return;
    }
    if (command.startsWith("permget ")) {
      return capabilityRows([{
        permsid: "b_virtualserver_channelgroup_permission_list",
        permvalue: "0",
      }]);
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readGroupPermissions(fake, "channelGroup", "9");

  assert.equal(report.canList, false);
  assert.equal(report.editable, false);
  assert.equal(report.supportsFlags, false);
  assert.deepEqual(report.rows.map(row => [row.id, row.value, row.editable]), [
    ["b_channel_join_ignore_password", 1, false],
  ]);
});

test("permission reports treat explicit 2568 control probes as unavailable permissions", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "servergrouppermlist sgid=6 -permsid") {
      throw new ServerError("1281", "the group has no assigned permissions");
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) {
      throw new ServerError("2568", "permission is unavailable");
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readGroupPermissions(fake, "serverGroup", "6");

  assert.equal(report.canList, false);
  assert.equal(report.editable, false);
  assert.equal(report.rows.length, 4);
  assert.ok(report.rows.every(row => row.editable === false));
});

test("permission reports do not disguise transport failures as read-only access", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "servergrouppermlist sgid=6 -permsid") {
      throw new ServerError("1281", "the group has no assigned permissions");
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) {
      throw new Error("TeamSpeak response timed out");
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  await assert.rejects(
    readGroupPermissions(fake, "serverGroup", "6"),
    /response timed out/,
  );
});

test("permission reports reject malformed control responses", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "servergrouppermlist sgid=6 -permsid") {
      throw new ServerError("1281", "the group has no assigned permissions");
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) return [];
    throw new Error(`Unexpected command: ${command}`);
  });

  await assert.rejects(
    readGroupPermissions(fake, "serverGroup", "6"),
    /did not return permission values/,
  );
});

test("channel permission reports expose channel powers and native flag support", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "channelpermlist cid=12 -permsid") {
      feedChannelAssignments(feed);
      return;
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) return channelCapabilityRows();
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readChannelPermissions(fake, "12");

  assert.deepEqual(report.target, { channelId: "12" });
  assert.equal(report.canList, true);
  assert.equal(report.editable, true);
  assert.equal(report.supportsFlags, false);
  assert.equal(report.canModifyChannel, true);
  assert.equal(report.channelModifyPower, 40);
  assert.equal(report.neededChannelModifyPower, 25);
  assert.equal(report.channelPermissionModifyPower, 60);
  assert.equal(report.neededChannelPermissionModifyPower, 30);
  assert.equal(report.permissionModifyPower, 75);
  assert.deepEqual(report.rows.map(row => [
    row.id,
    row.value,
    row.negated,
    row.skip,
    row.editable,
  ]), [
    ["b_channel_join_ignore_password", 1, false, false, true],
    ["i_channel_join_power", null, false, false, true],
    ["i_group_needed_modify_power", null, false, false, true],
    ["i_group_modify_power", null, false, false, false],
    ["i_channel_needed_modify_power", 25, false, false, false],
    ["i_channel_needed_permission_modify_power", 30, false, false, false],
    ["i_future_permission", 7, false, false, false],
  ]);
  const capabilityRead = issued.find(command => command.startsWith("permget "));
  assert.ok(capabilityRead?.startsWith(
    "permget permsid=b_virtualserver_channel_permission_list" +
    "|permsid=b_permission_modify_power_ignore" +
    "|permsid=i_group_modify_power" +
    "|permsid=i_permission_modify_power" +
    "|permsid=i_channel_modify_power" +
    "|permsid=i_channel_permission_modify_power",
  ), issued.join("\n"));
});

test("channel permission reports stay read-only without list or permission powers", async () => {
  for (const overrides of [
    [{ permsid: "b_virtualserver_channel_permission_list", permvalue: "0" }],
    [{ permsid: "i_channel_permission_modify_power", permvalue: "29" }],
    [{ permsid: "i_permission_modify_power", permvalue: "0" }],
  ]) {
    const { fake } = fixture(async (command, feed) => {
      if (command === "channelpermlist cid=12 -permsid") {
        feedChannelAssignments(feed);
        return;
      }
      if (command === "permissionlist") {
        feedCatalog(feed);
        return;
      }
      if (command.startsWith("permget ")) return channelCapabilityRows(overrides);
      throw new Error(`Unexpected command: ${command}`);
    });

    const report = await readChannelPermissions(fake, "12");

    assert.equal(report.editable, false);
    assert.equal(report.canModifyChannel, true);
    assert.ok(report.rows.every(row => !row.editable));
  }
});

test("channel permission reports keep channel modification independent", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "channelpermlist cid=12 -permsid") {
      feedChannelAssignments(feed);
      return;
    }
    if (command === "permissionlist") {
      feedCatalog(feed);
      return;
    }
    if (command.startsWith("permget ")) {
      return channelCapabilityRows([{
        permsid: "i_channel_modify_power",
        permvalue: "24",
      }]);
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readChannelPermissions(fake, "12");

  assert.equal(report.canModifyChannel, false);
  assert.equal(report.editable, true);
});

test("empty channel permission assignments remain a readable catalogue", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "channelpermlist cid=12 -permsid") {
      throw new ServerError("1281", "database empty result set");
    }
    if (command === "permissionlist") {
      feed("notifypermissionlist group_id_end=25");
      feed("notifypermissionlist permid=10 permname=i_channel_join_power permdesc=Join power");
      return;
    }
    if (command.startsWith("permget ")) return channelCapabilityRows();
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readChannelPermissions(fake, "12");

  assert.deepEqual(report.rows.map(row => [row.id, row.value]), [
    ["i_channel_join_power", null],
  ]);
  assert.equal(report.neededChannelModifyPower, 0);
  assert.equal(report.neededChannelPermissionModifyPower, 0);
});

test("empty or denied group assignments remain a readable catalogue", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "servergrouppermlist sgid=7 -permsid") {
      throw new ServerError("1281", "database empty result set");
    }
    if (command === "permissionlist") {
      feed("notifypermissionlist group_id_end=25");
      feed("notifypermissionlist permid=10 permname=i_channel_join_power permdesc=Join power");
      return;
    }
    if (command.startsWith("permget ")) return capabilityRows();
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readGroupPermissions(fake, "serverGroup", "7");

  assert.deepEqual(report.rows.map(row => [row.id, row.value]), [
    ["i_channel_join_power", null],
  ]);
});

test("group lists use native sort order and expose default group flags", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "servergrouplist") {
      feed("notifyservergrouplist sgid=20 type=1 name=Later sortid=20 iconid=4294967295");
      feed("notifyservergrouplist sgid=7 type=1 name=First sortid=10");
      feed("notifyservergrouplist sgid=6 type=1 name=Guest sortid=10");
      feed("notifyservergrouplist sgid=99 type=0 name=Query sortid=1");
      return;
    }
    if (command === "serverinfo") {
      return [{
        virtualserver_default_server_group: "6",
        virtualserver_default_channel_admin_group: "9",
      }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const groups = await readGroupPermissionGroups(fake, "serverGroup");

  assert.deepEqual(groups.map(group => [
    group.id,
    group.name,
    group.iconId,
    group.isDefault,
  ]), [
    ["6", "Guest", undefined, true],
    ["7", "First", undefined, undefined],
    ["20", "Later", 4294967295, undefined],
  ]);
  assert.deepEqual(groups[0]?.defaultGroupIds, {
    available: true,
    defaultServerGroup: "6",
    defaultChannelGroup: null,
    defaultChannelAdminGroup: "9",
  });
});

test("channel group lists expose both guest and administrator defaults", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "channelgrouplist") {
      feed("notifychannelgrouplist cgid=8 type=1 name=Guest sortid=10");
      feed("notifychannelgrouplist cgid=9 type=1 name=Admin sortid=20");
      return;
    }
    if (command === "serverinfo") {
      return [{
        virtualserver_default_channel_group: "8",
        virtualserver_default_channel_admin_group: "9",
      }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const groups = await readGroupPermissionGroups(fake, "channelGroup");

  assert.deepEqual(groups.map(group => [
    group.id,
    group.isDefault,
    group.isChannelAdminDefault,
  ]), [
    ["8", true, undefined],
    ["9", undefined, true],
  ]);
  assert.deepEqual(groups[0]?.defaultGroupIds, {
    available: true,
    defaultServerGroup: null,
    defaultChannelGroup: "8",
    defaultChannelAdminGroup: "9",
  });
});

test("reads both group catalogs with one shared server-info request", async () => {
  let serverInfoRequests = 0;
  const { fake } = fixture(async (command, feed) => {
    if (command === "servergrouplist") {
      feed("notifyservergrouplist sgid=6 type=1 name=Guest sortid=10");
      return;
    }
    if (command === "channelgrouplist") {
      feed("notifychannelgrouplist cgid=8 type=1 name=ChannelGuest sortid=10");
      feed("notifychannelgrouplist cgid=9 type=1 name=ChannelAdmin sortid=20");
      return;
    }
    if (command === "serverinfo") {
      serverInfoRequests += 1;
      return [{
        virtualserver_default_server_group: "6",
        virtualserver_default_channel_group: "8",
        virtualserver_default_channel_admin_group: "9",
      }];
    }
    if (command.startsWith("permget ")) {
      return [
        {
          permsid: "b_virtualserver_servergroup_list",
          permvalue: "1",
        },
        {
          permsid: "b_virtualserver_channelgroup_list",
          permvalue: "1",
        },
        {
          permsid: "b_virtualserver_servergroup_permission_list",
          permvalue: "1",
        },
        {
          permsid: "b_virtualserver_channelgroup_permission_list",
          permvalue: "0",
        },
      ];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const catalogs = await readGroupPermissionCatalogs(fake);

  assert.equal(serverInfoRequests, 1);
  assert.deepEqual(catalogs.server.map(group => [group.id, group.isDefault]), [
    ["6", true],
  ]);
  assert.deepEqual(catalogs.channel.map(group => [
    group.id,
    group.isDefault,
    group.isChannelAdminDefault,
  ]), [
    ["8", true, undefined],
    ["9", undefined, true],
  ]);
  assert.deepEqual(catalogs.defaultGroupIds, {
    available: true,
    defaultServerGroup: "6",
    defaultChannelGroup: "8",
    defaultChannelAdminGroup: "9",
  });
  assert.deepEqual(catalogs.server[0]?.defaultGroupIds, catalogs.defaultGroupIds);
  assert.deepEqual(catalogs.channel[0]?.defaultGroupIds, catalogs.defaultGroupIds);
  assert.deepEqual(catalogs.listPermissions, {
    serverGroup: true,
    channelGroup: false,
  });
  assert.deepEqual(catalogs.groupListPermissions, {
    serverGroup: true,
    channelGroup: true,
  });
});

test("catalogue watch rejects an unknown default-group snapshot", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command.startsWith("permget ")) {
      return [
        { permsid: "b_virtualserver_servergroup_list", permvalue: "1" },
        { permsid: "b_virtualserver_channelgroup_list", permvalue: "1" },
        { permsid: "b_virtualserver_servergroup_permission_list", permvalue: "1" },
        { permsid: "b_virtualserver_channelgroup_permission_list", permvalue: "1" },
      ];
    }
    if (command === "servergrouplist") {
      feed("notifyservergrouplist sgid=6 type=1 name=Guest sortid=10");
      return;
    }
    if (command === "channelgrouplist") {
      feed("notifychannelgrouplist cgid=8 type=1 name=ChannelGuest sortid=10");
      return;
    }
    if (command === "serverinfo") {
      throw new Error("Client is flooding");
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  await assert.rejects(
    readGroupPermissionCatalogs(fake),
    /Client is flooding/,
  );
});

test("catalogue watch rejects malformed list-permission responses", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "servergrouplist") {
      feed("notifyservergrouplist sgid=6 type=1 name=Guest sortid=10");
      return;
    }
    if (command === "channelgrouplist") {
      feed("notifychannelgrouplist cgid=8 type=1 name=ChannelGuest sortid=10");
      return;
    }
    if (command === "serverinfo") return [];
    if (command.startsWith("permget ")) return [];
    throw new Error(`Unexpected command: ${command}`);
  });

  await assert.rejects(
    readGroupPermissionCatalogs(fake),
    /did not return permission values/,
  );
});

test("catalogue watch remains usable when only defaults are denied", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "servergrouplist") {
      feed("notifyservergrouplist sgid=6 type=1 name=Guest sortid=10");
      return;
    }
    if (command === "channelgrouplist") {
      feed("notifychannelgrouplist cgid=8 type=1 name=ChannelGuest sortid=10");
      return;
    }
    if (command === "serverinfo") {
      throw new ServerError("2568", "insufficient permissions");
    }
    if (command.startsWith("permget ")) {
      return [
        {
          permsid: "b_virtualserver_servergroup_list",
          permvalue: "1",
        },
        {
          permsid: "b_virtualserver_channelgroup_list",
          permvalue: "1",
        },
        {
          permsid: "b_virtualserver_servergroup_permission_list",
          permvalue: "1",
        },
        {
          permsid: "b_virtualserver_channelgroup_permission_list",
          permvalue: "1",
        },
      ];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const catalogs = await readGroupPermissionCatalogs(fake);

  assert.equal(catalogs.defaultsAvailable, false);
  assert.equal(catalogs.defaultGroupIds, undefined);
  assert.equal(catalogs.server[0]?.defaultGroupIds, undefined);
  assert.equal(catalogs.channel[0]?.defaultGroupIds, undefined);
  assert.deepEqual(catalogs.server.map(group => group.id), ["6"]);
  assert.deepEqual(catalogs.channel.map(group => group.id), ["8"]);
});

test("denied group directories retain the previous catalogue", async () => {
  const previous = {
    server: [{ id: "6", name: "Known server group", sortId: "10" }],
    channel: [{ id: "8", name: "Old channel group", sortId: "10" }],
    defaultsAvailable: true,
    defaultGroupIds: {
      available: true as const,
      defaultServerGroup: "6",
      defaultChannelGroup: "8",
      defaultChannelAdminGroup: null,
    },
  };
  const { fake, issued } = fixture(async (command, feed) => {
    if (command.startsWith("permget ")) {
      return [
        { permsid: "b_virtualserver_servergroup_list", permvalue: "0" },
        { permsid: "b_virtualserver_channelgroup_list", permvalue: "1" },
        { permsid: "b_virtualserver_servergroup_permission_list", permvalue: "1" },
        { permsid: "b_virtualserver_channelgroup_permission_list", permvalue: "1" },
      ];
    }
    if (command === "channelgrouplist") {
      feed("notifychannelgrouplist cgid=9 type=1 name=Refreshed channel group sortid=20");
      return;
    }
    if (command === "serverinfo") {
      return [{
        virtualserver_default_server_group: "6",
        virtualserver_default_channel_group: "9",
        virtualserver_default_channel_admin_group: "9",
      }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const catalogs = await readGroupPermissionCatalogs(fake, previous);

  assert.equal(issued.includes("servergrouplist"), false);
  assert.deepEqual(catalogs.server, previous.server);
  assert.deepEqual(catalogs.channel.map(group => group.id), ["9"]);
  assert.deepEqual(catalogs.groupListPermissions, {
    serverGroup: false,
    channelGroup: true,
  });
});

test("empty channel group list is treated as a denied directory", async () => {
  const previous = {
    server: [{ id: "6", name: "Known server group", sortId: "10" }],
    channel: [{ id: "8", name: "Known channel group", sortId: "10" }],
    defaultsAvailable: true,
    defaultGroupIds: {
      available: true as const,
      defaultServerGroup: "6",
      defaultChannelGroup: "8",
      defaultChannelAdminGroup: null,
    },
  };
  const { fake } = fixture(async (command, feed) => {
    if (command.startsWith("permget ")) {
      return [
        { permsid: "b_virtualserver_servergroup_list", permvalue: "1" },
        { permsid: "b_virtualserver_channelgroup_list", permvalue: "1" },
        { permsid: "b_virtualserver_servergroup_permission_list", permvalue: "1" },
        { permsid: "b_virtualserver_channelgroup_permission_list", permvalue: "1" },
      ];
    }
    if (command === "servergrouplist") {
      feed("notifyservergrouplist sgid=7 type=1 name=Fresh server group sortid=20");
      return;
    }
    if (command === "channelgrouplist") {
      return;
    }
    if (command === "serverinfo") {
      return [{
        virtualserver_default_server_group: "7",
        virtualserver_default_channel_group: "8",
        virtualserver_default_channel_admin_group: "9",
      }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const catalogs = await readGroupPermissionCatalogs(fake, previous);

  assert.deepEqual(catalogs.server.map(group => group.id), ["7"]);
  assert.deepEqual(catalogs.channel, previous.channel);
  assert.deepEqual(catalogs.groupListPermissions, {
    serverGroup: true,
    channelGroup: false,
  });
});

test("empty server group list is treated as a denied directory", async () => {
  const previous = {
    server: [{ id: "6", name: "Known server group", sortId: "10" }],
    channel: [{ id: "8", name: "Known channel group", sortId: "10" }],
    defaultsAvailable: true,
    defaultGroupIds: {
      available: true as const,
      defaultServerGroup: "6",
      defaultChannelGroup: "8",
      defaultChannelAdminGroup: null,
    },
  };
  const { fake } = fixture(async (command, feed) => {
    if (command.startsWith("permget ")) {
      return [
        { permsid: "b_virtualserver_servergroup_list", permvalue: "1" },
        { permsid: "b_virtualserver_channelgroup_list", permvalue: "1" },
        { permsid: "b_virtualserver_servergroup_permission_list", permvalue: "1" },
        { permsid: "b_virtualserver_channelgroup_permission_list", permvalue: "1" },
      ];
    }
    if (command === "servergrouplist") {
      feed("notifyservergrouplist");
      return;
    }
    if (command === "channelgrouplist") {
      feed("notifychannelgrouplist cgid=9 type=1 name=Fresh channel group sortid=20");
      return;
    }
    if (command === "serverinfo") {
      return [{
        virtualserver_default_server_group: "6",
        virtualserver_default_channel_group: "9",
        virtualserver_default_channel_admin_group: "9",
      }];
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const catalogs = await readGroupPermissionCatalogs(fake, previous);

  assert.deepEqual(catalogs.server, previous.server);
  assert.deepEqual(catalogs.channel.map(group => group.id), ["9"]);
  assert.deepEqual(catalogs.groupListPermissions, {
    serverGroup: false,
    channelGroup: true,
  });
});

test("permission writes use exact server and channel group commands", async () => {
  const { fake, issued } = fixture(async () => {});

  await writeGroupPermission(fake, "serverGroup", "6", {
    id: "i_channel_join_power",
    value: 30,
    negated: true,
    skip: true,
  });
  await writeGroupPermission(fake, "serverGroup", "6", {
    id: "i_channel_join_power",
    value: null,
  });
  await writeGroupPermission(fake, "channelGroup", "9", {
    id: "b_channel_join_ignore_password",
    value: 1,
    negated: false,
    skip: false,
  });
  await writeGroupPermission(fake, "channelGroup", "9", {
    id: "b_channel_join_ignore_password",
    value: null,
  });

  assert.deepEqual(issued, [
    "servergroupaddperm sgid=6 permsid=i_channel_join_power permvalue=30 permnegated=1 permskip=1",
    "servergroupdelperm sgid=6 permsid=i_channel_join_power",
    "channelgroupaddperm cgid=9 permsid=b_channel_join_ignore_password permvalue=1",
    "channelgroupdelperm cgid=9 permsid=b_channel_join_ignore_password",
  ]);
});

test("channel permission writes use exact commands without group flags", async () => {
  const { fake, issued } = fixture(async () => {});

  await writeChannelPermission(fake, "12", {
    id: "i_channel_join_power",
    value: 30,
    negated: false,
    skip: false,
  });
  await writeChannelPermission(fake, "12", {
    id: "i_channel_join_power",
    value: null,
  });

  assert.deepEqual(issued, [
    "channeladdperm cid=12 permsid=i_channel_join_power permvalue=30",
    "channeldelperm cid=12 permsid=i_channel_join_power",
  ]);
});

test("invalid permission edits fail before a command is issued", async () => {
  const { fake, issued } = fixture(async () => {});

  await assert.rejects(
    writeGroupPermission(fake, "serverGroup", "not-a-group", {
      id: "i_channel_join_power",
      value: 1,
    }),
    /Invalid TeamSpeak group ID/,
  );
  await assert.rejects(
    writeGroupPermission(fake, "serverGroup", "18446744073709551616", {
      id: "i_channel_join_power",
      value: 1,
    }),
    /Invalid TeamSpeak group ID/,
  );
  await assert.rejects(
    writeGroupPermission(fake, "serverGroup", "6", {
      id: "not a permission",
      value: 1,
    }),
    /Invalid TeamSpeak permission/,
  );
  await assert.rejects(
    writeGroupPermission(fake, "serverGroup", "6", {
      id: "b_channel_join_ignore_password",
      value: 2,
    }),
    /must be 0 or 1/,
  );
  await assert.rejects(
    writeGroupPermission(fake, "serverGroup", "6", {
      id: "i_channel_join_power",
      value: 2_147_483_648,
    }),
    /Invalid TeamSpeak permission value/,
  );
  await assert.rejects(
    writeGroupPermission(fake, "channelGroup", "9", {
      id: "i_channel_join_power",
      value: 1,
      skip: true,
    }),
    /do not support negated or skip flags/,
  );
  await assert.rejects(
    writeChannelPermission(fake, "not-a-channel", {
      id: "i_channel_join_power",
      value: 1,
    }),
    /Invalid TeamSpeak channel ID/,
  );
  await assert.rejects(
    writeChannelPermission(fake, "12", {
      id: "i_channel_join_power",
      value: 1,
      negated: true,
    }),
    /Channel permissions do not support negated or skip flags/,
  );
  await assert.rejects(
    writeChannelPermission(fake, "12", {
      id: "i_channel_join_power",
      value: 1,
      skip: true,
    }),
    /Channel permissions do not support negated or skip flags/,
  );
  assert.deepEqual(issued, []);
});
