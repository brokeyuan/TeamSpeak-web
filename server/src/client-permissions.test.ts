import assert from "node:assert/strict";
import test from "node:test";
import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import { attachWelcomeCapture } from "./welcome.js";
import type { ClientEntry } from "./protocol.js";
import {
  readClientPermissions,
  rememberServerVersion,
  writeClientPermission,
} from "./client-permissions.js";

function member(overrides: Partial<ClientEntry> = {}): ClientEntry {
  return {
    id: 7,
    nickname: "Permission Target",
    cid: "2",
    uid: "target-uid",
    dbId: "42",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
    ...overrides,
  };
}

function fixture(respond: (
  command: string,
  feed: (packet: string) => void,
) => Promise<Record<string, string>[] | void>, {
  canList = true,
  listPermissionError,
  serverVersion = "3.13.9",
}: {
  canList?: boolean;
  listPermissionError?: Error;
  serverVersion?: string;
} = {}) {
  const issued: string[] = [];
  let fake: Client;
  const feed = (text: string) => fake.handler.onPacket?.({
    id: 0, clientID: 7, generationID: 0, receivedAt: Date.now(), typeFlagged: 2, data: Buffer.from(text),
  } as Packet);
  fake = {
    handler: {},
    async execCommandWithResponse(command: string) {
      issued.push(command);
      const isPermissionList = /^(?:clientpermlist|channelclientpermlist)\b/.test(command);
      if (isPermissionList) {
        if (listPermissionError) throw listPermissionError;
        if (!canList) throw new ServerError("2568", "insufficient client permissions");
      }
      if (command === "serverinfo") return [{ virtualserver_version: serverVersion }];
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

test("client permissions merge assigned values into the TS3 catalog", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "clientpermlist cldbid=42 -permsid") {
      feed("notifyclientpermlist cldbid=42 permsid=b_client_private_textmessage permvalue=0 permnegated=1 permskip=0");
      feed("notifyclientpermlist cldbid=42 permsid=i_client_talk_power permvalue=25");
      return;
    }
    if (command === "permissionlist") {
      feed("notifypermissionlist group_id_end=12|permname=i_client_talk_power permdesc=Talk power|permname=b_client_private_textmessage permdesc=Private text");
      return;
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readClientPermissions(fake, member(), "client");

  assert.equal(issued.length, 3, issued.join("\n"));
  assert.deepEqual(new Set(issued), new Set([
    "clientpermlist cldbid=42 -permsid",
    "permissionlist",
    "serverinfo",
  ]));
  assert.deepEqual(report.catalog.map(row => row.id), ["i_client_talk_power", "b_client_private_textmessage"]);
  assert.deepEqual(report.granted.map(row => [row.id, row.value, row.negated, row.skip]), [
    ["b_client_private_textmessage", 0, true, false],
    ["i_client_talk_power", 25, undefined, undefined],
  ]);
  assert.deepEqual(report.rows.map(row => [row.id, row.value]), [
    ["i_client_talk_power", 25],
    ["b_client_private_textmessage", 0],
  ]);
  assert.equal(report.editable, true);
  assert.equal(report.canListPermissions, true);
  assert.equal(report.serverVersion, "3.13.9");
  assert.equal(report.serverVersionIncompatible, false);
  assert.equal(report.channelId, undefined);
});

test("client permissions fall back to the bundled native catalogue when permissionlist is denied", async () => {
  const { fake } = fixture(async (command, feed) => {
    if (command === "clientpermlist cldbid=42 -permsid") {
      feed("notifyclientpermlist cldbid=42 permsid=i_client_poke_power permvalue=23");
      return;
    }
    if (command === "permissionlist") {
      throw new ServerError("2568", "insufficient client permissions");
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readClientPermissions(fake, member(), "client");
  const poke = report.rows.find(row => row.id === "i_client_poke_power");

  assert.equal(report.canListPermissions, true);
  assert.equal(report.editable, true);
  assert.equal(report.catalog.length, 248);
  assert.equal(
    report.catalog.find(row => row.id === "i_client_poke_power")?.name,
    "Client Poke Power",
  );
  assert.deepEqual(poke, {
    id: "i_client_poke_power",
    name: "i_client_poke_power",
    value: 23,
  });
});

test("client permissions use the server version captured by the voice welcome", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "clientpermlist cldbid=42 -permsid") {
      feed("notifyclientpermlist cldbid=42 permsid=i_client_poke_power permvalue=23");
      return;
    }
    if (command === "permissionlist") {
      throw new ServerError("2568", "insufficient client permissions");
    }
    if (command === "serverinfo") {
      throw new ServerError("2568", "insufficient client permissions");
    }
    throw new Error(`Unexpected command: ${command}`);
  });
  rememberServerVersion(fake, "3.13.9 [Build: 1700000000]");

  const report = await readClientPermissions(fake, member(), "client");

  assert.equal(report.serverVersion, "3.13.9");
  assert.equal(issued.includes("serverinfo"), false);
  assert.equal(report.rows.find(row => row.id === "i_client_poke_power")?.value, 23);
});

test("client permissions accept an offline database target without a client-side power check", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "clientpermlist cldbid=42 -permsid") {
      feed("notifyclientpermlist cldbid=42 permsid=i_client_talk_power permvalue=25");
      return;
    }
    if (command === "permissionlist") {
      feed("notifypermissionlist permname=i_client_talk_power permdesc=Talk power");
      return;
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readClientPermissions(
    fake,
    { kind: "clientDatabase", databaseId: "42", uid: "target-uid" },
    "client",
    "9",
  );

  assert.equal(report.editable, true);
  assert.equal(report.channelId, undefined);
  assert.deepEqual(report.rows.map(row => [row.id, row.value]), [["i_client_talk_power", 25]]);
  assert.deepEqual(issued, [
    "serverinfo",
    "clientpermlist cldbid=42 -permsid",
    "permissionlist",
  ]);
});

test("channel client permissions are bound to the member's current channel", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "channelclientpermlist cid=2 cldbid=42 -permsid") {
      feed("notifychannelclientpermlist cid=2 cldbid=42 permsid=b_channel_join_ignore_password permvalue=1 permnegated=0 permskip=1");
      return;
    }
    if (command === "permissionlist") {
      feed("notifypermissionlist permname=b_channel_join_ignore_password permdesc=Ignore channel password");
      return;
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readClientPermissions(fake, member(), "channelClient");

  assert.equal(report.channelId, "2");
  assert.equal(report.editable, true);
  assert.deepEqual(report.rows, [{
    id: "b_channel_join_ignore_password",
    name: "b_channel_join_ignore_password",
    value: 1,
    negated: false,
    skip: true,
  }]);
  assert.deepEqual(new Set(issued), new Set([
    "channelclientpermlist cid=2 cldbid=42 -permsid",
    "permissionlist",
    "serverinfo",
  ]));
});

test("the permission workspace stays closed without the matching list capability", async () => {
  const { fake, issued } = fixture(async command => {
    throw new Error(`Unexpected command: ${command}`);
  }, { canList: false });

  const report = await readClientPermissions(fake, member(), "channelClient");

  assert.deepEqual(issued, [
    "serverinfo",
    "channelclientpermlist cid=2 cldbid=42 -permsid",
  ]);
  assert.deepEqual(report, {
    channelId: "2",
    canListPermissions: false,
    serverVersion: "3.13.9",
    serverVersionIncompatible: false,
    editable: false,
    granted: [],
    catalog: [],
    rows: [],
  });
});

test("the version error wins over a missing permission-list capability", async () => {
  const { fake, issued } = fixture(async command => {
    throw new Error(`Unexpected command: ${command}`);
  }, {
    canList: false,
    serverVersion: "3.12.0 [Build: 1690195101]",
  });

  const report = await readClientPermissions(fake, member(), "client");

  assert.deepEqual(issued, [
    "serverinfo",
    "clientpermlist cldbid=42 -permsid",
  ]);
  assert.equal(report.canListPermissions, false);
  assert.equal(report.serverVersion, "3.12.0");
  assert.equal(report.serverVersionIncompatible, true);
  assert.equal(report.editable, false);
  assert.deepEqual(report.rows, []);
});

test("permission list query errors are not reported as a missing capability", async () => {
  const failure = new Error("permission read timed out");
  const { fake, issued } = fixture(async command => {
    throw new Error(`Unexpected command: ${command}`);
  }, { listPermissionError: failure });

  await assert.rejects(
    readClientPermissions(fake, member(), "client"),
    error => error === failure,
  );
  assert.deepEqual(issued, [
    "serverinfo",
    "clientpermlist cldbid=42 -permsid",
  ]);
});

test("permission reports normalize server versions and reject TS3 3.12.0", async () => {
  const cases = [
    { raw: "3.12.0 [Build: 1690195101]", version: "3.12.0", incompatible: true },
    { raw: "3.13.9 [Build: 1700000000]", version: "3.13.9", incompatible: false },
  ];

  for (const entry of cases) {
    const { fake } = fixture(async (command, feed) => {
      if (command === "clientpermlist cldbid=42 -permsid") {
        feed("notifyclientpermlist cldbid=42 permsid=i_client_talk_power permvalue=25");
        return;
      }
      if (command === "permissionlist") {
        feed("notifypermissionlist permname=i_client_talk_power permdesc=Talk power");
        return;
      }
      throw new Error(`Unexpected command: ${command}`);
    }, { serverVersion: entry.raw });

    const report = await readClientPermissions(fake, member(), "client");
    assert.equal(report.serverVersion, entry.version, entry.raw);
    assert.equal(report.serverVersionIncompatible, entry.incompatible, entry.raw);
    assert.equal(report.editable, !entry.incompatible, entry.raw);
  }
});

test("ordinary permission reads never preflight modify power", async () => {
  const { fake, issued } = fixture(async (command, feed) => {
    if (command === "clientpermlist cldbid=42 -permsid") {
      feed("notifyclientpermlist cldbid=42 permsid=i_client_talk_power permvalue=25");
      return;
    }
    if (command === "permissionlist") {
      feed("notifypermissionlist permname=i_client_talk_power permdesc=Talk power");
      return;
    }
    throw new Error(`Unexpected command: ${command}`);
  });

  const report = await readClientPermissions(fake, member(), "client");

  assert.equal(report.editable, true);
  assert.deepEqual(issued, [
    "serverinfo",
    "clientpermlist cldbid=42 -permsid",
    "permissionlist",
  ]);
  assert.deepEqual(report.rows.map(row => [row.id, row.value]), [["i_client_talk_power", 25]]);
});

test("permission writes use the current voice client with numeric permission IDs", async () => {
  const { fake, issued } = fixture(async () => {});
  const target = member();

  await writeClientPermission(fake, target, "client", {
    id: "i_client_talk_power", value: 25, skip: true,
  });
  await writeClientPermission(fake, target, "client", {
    id: "i_client_talk_power", value: null,
  });
  await writeClientPermission(fake, target, "channelClient", {
    id: "b_channel_join_ignore_password", value: 1, negated: false,
  });
  await writeClientPermission(fake, target, "channelClient", {
    id: "b_channel_join_ignore_password", value: null,
  });

  assert.deepEqual(issued, [
    "clientaddperm cldbid=42 permid=221 permvalue=25 permnegated=0 permskip=1",
    "clientdelperm cldbid=42 permid=221",
    "channelclientaddperm cid=2 cldbid=42 permid=137 permvalue=1 permnegated=0 permskip=0",
    "channelclientdelperm cid=2 cldbid=42 permid=137",
  ]);
});

test("invalid permission edits fail before reaching the voice server", async () => {
  const { fake, issued } = fixture(async () => {});
  const target = member();

  await assert.rejects(
    writeClientPermission(fake, target, "client", { id: "not a permission", value: 1 }),
    /Invalid TeamSpeak permission/,
  );
  await assert.rejects(
    writeClientPermission(fake, target, "client", { id: "b_channel_join_ignore_password", value: 2 }),
    /must be 0 or 1/,
  );
  await assert.rejects(
    writeClientPermission(fake, member({ dbId: undefined }), "client", { id: "i_client_talk_power", value: 1 }),
    /database ID is unavailable/,
  );
  assert.deepEqual(issued, []);
});
