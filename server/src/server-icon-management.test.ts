import assert from "node:assert/strict";
import test from "node:test";
import type { Client } from "@honeybbq/teamspeak-client";
import type { ClientEntry } from "./protocol.js";
import { assignServerIcon, canManageServerIcons, deleteServerIcon } from "./server-icon-management.js";

test("icon management only opens with the effective b_icon_manage value of one", async () => {
  let rows: Record<string, string>[] = [];
  const client = {
    async execCommandWithResponse(command: string) {
      assert.equal(command, "permget permsid=b_icon_manage");
      return rows;
    },
  } as unknown as Client;
  assert.equal(await canManageServerIcons(client), false);
  rows = [{ permsid: "b_icon_manage", permvalue: "0" }, { permsid: "b_icon_other", permvalue: "1" }];
  assert.equal(await canManageServerIcons(client), false);
  rows[0].permvalue = "1";
  assert.equal(await canManageServerIcons(client), true);
});

test("server icon assignments use unsigned server IDs and signed permission values", async () => {
  const issued: string[] = [];
  const client = { async execCommand(command: string) { issued.push(command); } } as unknown as Client;
  const member = { id: 7, uid: "member-uid", dbId: "42", type: 0 } as ClientEntry;
  const id = 0xffff_fffe;
  await assignServerIcon(client, id, { kind: "server" });
  await assignServerIcon(client, 0, { kind: "server" });
  await assignServerIcon(client, id, { kind: "serverGroup", id: "9" });
  await assignServerIcon(client, id, { kind: "channelGroup", id: "10" });
  await assignServerIcon(client, id, { kind: "channel", id: "2" });
  await assignServerIcon(client, id, { kind: "member", id: 7, uid: "member-uid" }, member);
  await deleteServerIcon(client, id);
  await assert.rejects(assignServerIcon(client, 0, { kind: "channel", id: "2" }), /Invalid TeamSpeak server icon/);
  await assert.rejects(assignServerIcon(client, id, { kind: "serverGroup", id: "9 permvalue=1" }), /Invalid TeamSpeak icon target/);
  await assert.rejects(assignServerIcon(client, id, { kind: "member", id: 7, uid: "different-uid" }, member), /no longer available/);
  await assert.rejects(deleteServerIcon(client, 100), /Invalid TeamSpeak server icon/);
  assert.deepEqual(issued, [
    "serveredit virtualserver_icon_id=4294967294",
    "serveredit virtualserver_icon_id=0",
    "servergroupaddperm sgid=9 permsid=i_icon_id permvalue=-2 permnegated=0 permskip=0",
    "channelgroupaddperm cgid=10 permsid=i_icon_id permvalue=-2",
    "channeladdperm cid=2 permsid=i_icon_id permvalue=-2",
    "clientaddperm cldbid=42 permid=145 permvalue=-2 permnegated=0 permskip=0",
    "ftdeletefile cid=0 cpw= name=\\/icon_4294967294",
  ]);
});

test("client database icon assignments use client permission commands and zero clears the icon", async () => {
  const issued: string[] = [];
  const client = { async execCommand(command: string) { issued.push(command); } } as unknown as Client;
  const id = 0xffff_fffe;
  const target = {
    kind: "clientDatabase" as const,
    databaseId: "42",
    uid: "DZhdQU58qyooEK4Fr8Ly738hEmc=",
    nickname: "Offline Fixture",
  };

  await assignServerIcon(client, id, target);
  await assignServerIcon(client, 0, target);

  assert.deepEqual(issued, [
    "clientaddperm cldbid=42 permid=145 permvalue=-2 permnegated=0 permskip=0",
    "clientdelperm cldbid=42 permid=145",
  ]);
});

test("client database icon targets reject invalid database IDs and identities before sending", async () => {
  const issued: string[] = [];
  const client = { async execCommand(command: string) { issued.push(command); } } as unknown as Client;
  const id = 0xffff_fffe;

  for (const databaseId of ["42 permvalue=1", "42\\injection", "42\"injection", "42'injection"]) {
    await assert.rejects(
      assignServerIcon(client, id, { kind: "clientDatabase", databaseId }),
      /Invalid TeamSpeak icon target/,
    );
  }
  for (const uid of [
    "invalid uid\nclientaddperm cldbid=7 permsid=i_icon_id permvalue=1",
    "invalid\tuid",
    "invalid uid",
    "invalid\"uid",
    "invalid'uid",
    "invalid\\uid",
  ]) {
    await assert.rejects(
      assignServerIcon(client, id, { kind: "clientDatabase", databaseId: "42", uid }),
      /Invalid TeamSpeak icon target/,
    );
  }
  assert.deepEqual(issued, []);
});
