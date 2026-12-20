import assert from "node:assert/strict";
import test from "node:test";
import type { Client } from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import {
  NeededPermissionState,
  attachNeededPermissions,
  cachedPermissionValues,
  type PermissionCatalogSnapshot,
} from "./needed-permissions.js";

function packet(text: string, typeFlagged = 2): Packet {
  return {
    id: 0,
    clientID: 7,
    generationID: 0,
    receivedAt: 0,
    typeFlagged,
    data: Buffer.from(text),
  };
}

function clientFixture(originalOnPacket?: (packet: Packet) => void) {
  const issued: string[] = [];
  let fake: Client;
  const feed = (text: string, typeFlagged = 2) => {
    fake.handler.onPacket?.(packet(text, typeFlagged));
  };
  fake = {
    handler: {
      onPacket: originalOnPacket ?? null,
    },
    status: 2,
    clientID: () => 7,
    async execCommandWithResponse(command: string) {
      issued.push(command);
      return [];
    },
    async sendCommandNoWait(command: string) {
      issued.push(command);
    },
  } as unknown as Client;
  return { fake, feed, issued };
}

const staticCatalog: PermissionCatalogSnapshot = {
  permissions: [
    {
      id: 10,
      name: "b_client_private_textmessage",
      description: "Send private text messages",
    },
    { id: 20, name: "i_client_talk_power", description: "Talk power" },
    {
      id: 98,
      name: "i_channel_create_modify_with_codec_maxquality",
      description: "Maximum codec quality",
    },
    {
      id: 178,
      name: "i_client_needed_ban_power",
      description: "Needed ban power",
    },
  ],
  groupEndIds: [100],
};

test("catalogues numeric permission IDs from notifypermissionlist", () => {
  const state = new NeededPermissionState();

  state.observe("notifypermissionlist", {
    permid: "10,20,30",
    permname: "b_client_private_textmessage,i_client_talk_power,b_channel_join_ignore_password",
  });

  assert.deepEqual(state.counts(), { catalog: 3, needed: 0 });
  assert.equal(state.ready, false);
});

test("reads effective values from notifyclientneededpermissions by numeric ID", () => {
  const state = new NeededPermissionState();
  state.observe("notifypermissionlist", {
    permid: "10,20",
    permname: "b_client_private_textmessage,i_client_talk_power",
  });
  state.observe("notifyclientneededpermissions", {
    permid: "10,20",
    permvalue: "1,75",
  });

  assert.equal(state.ready, true);
  assert.deepEqual(state.counts(), { catalog: 2, needed: 2 });
  assert.deepEqual(
    [...state.snapshot(["i_client_talk_power", "b_client_private_textmessage"])!.byName],
    [
      ["i_client_talk_power", 75],
      ["b_client_private_textmessage", 1],
    ],
  );
});

test("uses the last value when the same needed permission is notified again", () => {
  const state = new NeededPermissionState();
  state.observe("notifypermissionlist", {
    permid: "20",
    permname: "i_client_talk_power",
  });
  state.observe("notifyclientneededpermissions", {
    permid: "20",
    permvalue: "25",
  });
  state.observe("notifyclientneededpermissions", {
    permid: "20",
    permvalue: "50",
  });

  assert.equal(state.snapshot(["i_client_talk_power"])!.byName.get("i_client_talk_power"), 50);
});

test("replaces the complete needed-permission snapshot on each valid event", () => {
  const state = new NeededPermissionState();
  state.observe("notifypermissionlist", {
    permid: "10,20",
    permname: "b_client_private_textmessage,i_client_talk_power",
  });
  state.observe("notifyclientneededpermissions", {
    permid: "10,20",
    permvalue: "1,75",
  });

  state.observe("notifyclientneededpermissions", {
    permid: "10",
    permvalue: "0",
  });

  const snapshot = state.snapshot([
    "b_client_private_textmessage",
    "i_client_talk_power",
  ])!;
  assert.deepEqual([...snapshot.byName], [["b_client_private_textmessage", 0]]);
});

test("stays not ready when either the catalogue or an effective value is missing", () => {
  const missingCatalogValues = new NeededPermissionState();
  missingCatalogValues.observe("notifyclientneededpermissions", {
    permid: "20",
    permvalue: "50",
  });
  assert.equal(missingCatalogValues.ready, false);
  assert.equal(missingCatalogValues.snapshot(["i_client_talk_power"]), undefined);

  const missingNeededValues = new NeededPermissionState();
  missingNeededValues.observe("notifypermissionlist", {
    permid: "20",
    permname: "i_client_talk_power",
  });
  assert.equal(missingNeededValues.ready, false);
  assert.equal(missingNeededValues.snapshot(["i_client_talk_power"]), undefined);
});

test("queries requested permissions by name while retaining the numeric catalogue", () => {
  const state = new NeededPermissionState();
  state.observe("notifypermissionlist", {
    permid: "10,20,30",
    permname: "b_client_private_textmessage,i_client_talk_power,i_channel_join_power",
  });
  state.observe("notifyclientneededpermissions", {
    permid: "10,20,30",
    permvalue: "1,25,0",
  });

  const snapshot = state.snapshot(["i_channel_join_power", "b_missing_permission"]);
  assert.deepEqual([...snapshot!.byName], [["i_channel_join_power", 0]]);
  assert.deepEqual([...snapshot!.byId], [
    ["10", "b_client_private_textmessage"],
    ["20", "i_client_talk_power"],
    ["30", "i_channel_join_power"],
  ]);
});

test("a new client does not inherit another client's cached permissions", async () => {
  const first = clientFixture();
  attachNeededPermissions(first.fake);
  first.feed("notifypermissionlist permid=20 permname=i_client_talk_power");
  first.feed("notifyclientneededpermissions permid=20 permvalue=50");
  assert.equal(
    (await cachedPermissionValues(first.fake, ["i_client_talk_power"], 250))!
      .byName.get("i_client_talk_power"),
    50,
  );

  const second = clientFixture();
  attachNeededPermissions(second.fake);
  assert.equal(await cachedPermissionValues(second.fake, ["i_client_talk_power"], 20), undefined);
});

test("the packet observer forwards every packet to the original SDK handler", async () => {
  const seenByOriginal: Packet[] = [];
  const seenByObserver: Array<[string, Record<string, string>]> = [];
  const { fake, feed } = clientFixture((incoming) => {
    seenByOriginal.push(incoming);
  });
  const connection = attachNeededPermissions(fake, (name, row) => {
    seenByObserver.push([name, row]);
  });

  const incoming = packet("notifypermissionlist permid=20 permname=i_client_talk_power");
  fake.handler.onPacket?.(incoming);
  fake.handler.onPacket?.(
    packet("notifyclientneededpermissions permid=20 permvalue=75"),
  );

  assert.equal(seenByOriginal.length, 2);
  assert.equal(seenByOriginal[0], incoming);
  assert.deepEqual(seenByObserver.map(([name]) => name), [
    "notifypermissionlist",
    "notifyclientneededpermissions",
  ]);
  await new Promise(resolve => setTimeout(resolve, 125));
  assert.equal(connection.state.ready, true);
});

test("repeated attachment keeps one observer and one cache", () => {
  const seen: string[] = [];
  const { fake, feed } = clientFixture();
  const first = attachNeededPermissions(fake, name => seen.push(name));
  const second = attachNeededPermissions(fake, name => seen.push(`duplicate:${name}`));

  assert.equal(first, second);
  feed("notifypermissionlist permid=20 permname=i_client_talk_power");
  assert.deepEqual(seen, ["notifypermissionlist"]);
});

test("incrementally combines a burst of needed-permission packets", async () => {
  const { fake, feed } = clientFixture();
  attachNeededPermissions(fake);
  feed(
    "notifypermissionlist permid=10,20 " +
      "permname=b_client_private_textmessage,i_client_talk_power",
  );
  feed("notifyclientneededpermissions permid=10 permvalue=1");
  feed("notifyclientneededpermissions permid=20 permvalue=75");

  const snapshot = await cachedPermissionValues(
    fake,
    ["b_client_private_textmessage", "i_client_talk_power"],
    250,
  );
  assert.deepEqual([...snapshot!.byName], [
    ["b_client_private_textmessage", 1],
    ["i_client_talk_power", 75],
  ]);
});

test("keeps 212 and 215 across 16+106 permission fragments and overlapping refreshes", async () => {
  const { fake, feed } = clientFixture();
  const connection = attachNeededPermissions(fake);
  const permissionIds = Array.from({ length: 122 }, (_, index) => 200 + index);
  const permissionName = (id: number) => `b_test_permission_${id}`;
  const catalog = permissionIds
    .map(id => `permid=${id} permname=${permissionName(id)}`)
    .join("|");
  feed(`notifypermissionlist ${catalog}`);

  const neededRow = (id: number) =>
    `permid=${id} permvalue=${id === 215 ? -1 : id === 212 ? 1 : id - 200}`;
  feed(`notifyclientneededpermissions ${permissionIds.slice(0, 16).map(neededRow).join("|")}`);

  connection.refresh();
  connection.refresh();
  connection.refresh();

  feed(`notifyclientneededpermissions ${permissionIds.slice(16).map(neededRow).join("|")}`);
  await new Promise(resolve => setTimeout(resolve, 125));

  assert.deepEqual(connection.state.counts(), {
    catalog: 122,
    needed: 122,
  });
  const snapshot = connection.snapshot([
    permissionName(212),
    permissionName(215),
  ])!;
  assert.deepEqual([...snapshot.byName], [
    [permissionName(212), 1],
    [permissionName(215), -1],
  ]);
});

test("a refresh requested during an in-flight refresh queues exactly one tail refresh", async () => {
  const { fake, issued } = clientFixture();
  const releases: Array<() => void> = [];
  fake.sendCommandNoWait = async (command: string) => {
    issued.push(command);
    await new Promise<void>(resolve => releases.push(resolve));
  };
  const connection = attachNeededPermissions(fake, undefined, async () => staticCatalog);

  connection.refresh();
  connection.refresh();
  connection.refresh();
  assert.equal(issued.length, 1);

  releases.shift()?.();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(issued.length, 2);

  releases.shift()?.();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(issued.length, 2);
});

test("refresh keeps the last valid map while the next fragments are queued", async () => {
  const { fake, feed } = clientFixture();
  const connection = attachNeededPermissions(fake, undefined, async () => staticCatalog);
  feed("notifypermissionlist permid=20 permname=i_client_talk_power");
  feed("notifyclientneededpermissions permid=20 permvalue=25");
  await new Promise(resolve => setTimeout(resolve, 125));
  assert.equal(
    connection.snapshot(["i_client_talk_power"])?.byName.get("i_client_talk_power"),
    25,
  );

  // The queued replacement remains visible only after its quiet window. Until
  // then, the last atomically committed map remains usable.
  feed("notifyclientneededpermissions permid=20 permvalue=0");
  connection.refresh();
  assert.equal(connection.state.ready, true);
  assert.equal(
    connection.snapshot(["i_client_talk_power"])?.byName.get("i_client_talk_power"),
    25,
  );

  await new Promise(resolve => setTimeout(resolve, 125));
  assert.equal(
    connection.snapshot(["i_client_talk_power"])?.byName.get("i_client_talk_power"),
    0,
  );

  feed("notifyclientneededpermissions permid=20 permvalue=50");
  await new Promise(resolve => setTimeout(resolve, 125));
  assert.equal(
    connection.snapshot(["i_client_talk_power"])?.byName.get("i_client_talk_power"),
    50,
  );
});

test("refresh without a later fragment keeps the last valid map available", async () => {
  const { fake, feed } = clientFixture();
  const connection = attachNeededPermissions(fake, undefined, async () => staticCatalog);
  feed("notifypermissionlist permid=20 permname=i_client_talk_power");
  feed("notifyclientneededpermissions permid=20 permvalue=25");
  await new Promise(resolve => setTimeout(resolve, 125));

  connection.refresh();
  assert.equal(await connection.waitForReady(25), true);
  assert.equal(
    connection.snapshot(["i_client_talk_power"])?.byName.get("i_client_talk_power"),
    25,
  );
});

test("a malformed needed-permission packet does not erase the last valid snapshot", () => {
  const state = new NeededPermissionState();
  state.observe("notifypermissionlist", {
    permid: "10,20",
    permname: "b_client_private_textmessage,i_client_talk_power",
  });
  state.observe("notifyclientneededpermissions", {
    permid: "10,20",
    permvalue: "1,75",
  });

  state.observe("notifyclientneededpermissions", {
    permid: "10,20",
    permvalue: "1",
  });

  assert.equal(state.ready, true);
  assert.deepEqual([...state.snapshot(["i_client_talk_power"])!.byName], [
    ["i_client_talk_power", 75],
  ]);

  state.observeIncrementalBatch("notifyclientneededpermissions", [
    { permid: "20", permvalue: "50" },
    { permid: "10" },
  ]);
  assert.deepEqual([...state.snapshot(["i_client_talk_power"])!.byName], [
    ["i_client_talk_power", 75],
  ]);
});

test("a header-only needed-permission packet does not hide moderation actions", () => {
  const state = new NeededPermissionState();
  state.observe("notifypermissionlist", {
    permid: "10,20",
    permname: "b_client_private_textmessage,i_client_talk_power",
  });
  state.observe("notifyclientneededpermissions", {
    permid: "10,20",
    permvalue: "1,75",
  });

  state.observe("notifyclientneededpermissions", {});

  assert.equal(state.ready, true);
  assert.deepEqual(
    [...state.snapshot([
      "b_client_private_textmessage",
      "i_client_talk_power",
    ])!.byName],
    [
      ["b_client_private_textmessage", 1],
      ["i_client_talk_power", 75],
    ],
  );
});

test("initialize sends the native cache trigger and waits for both notification maps", async () => {
  const { fake, feed, issued } = clientFixture();
  fake.execCommandWithResponse = async (command: string) => {
    issued.push(command);
    if (command === "permissionlist") {
      feed(
        "notifypermissionlist permid=10,20 " +
          "permname=b_client_private_textmessage,i_client_talk_power",
      );
    }
    return [];
  };
  fake.sendCommandNoWait = async (command: string) => {
    issued.push(command);
    if (command === "clientupdate client_badges=overwolf=0:badges= return_code=1") {
      feed("notifyclientneededpermissions permid=10,20 permvalue=1,50");
    }
  };
  const connection = attachNeededPermissions(fake, undefined, async () => staticCatalog);

  assert.equal(await connection.initialize(), true);
  assert.deepEqual(issued, [
    "clientupdate client_badges=overwolf=0:badges= return_code=1",
  ]);
  assert.equal(
    (await cachedPermissionValues(fake, ["i_client_talk_power"]))!
      .byName.get("i_client_talk_power"),
    50,
  );
});

test("loads the bundled TS3 catalogue before numeric permission values arrive", async () => {
  const { fake, feed, issued } = clientFixture();
  fake.sendCommandNoWait = async (command: string) => {
    issued.push(command);
    feed("notifyclientneededpermissions permid=98,178 permvalue=10,75");
  };
  const connection = attachNeededPermissions(fake, undefined, async () => staticCatalog);

  assert.equal(await connection.initialize(), true);
  assert.deepEqual(issued, [
    "clientupdate client_badges=overwolf=0:badges= return_code=1",
  ]);
  assert.deepEqual(connection.state.counts(), { catalog: 4, needed: 2 });
  assert.deepEqual(
    [...connection.snapshot([
      "i_channel_create_modify_with_codec_maxquality",
      "i_client_needed_ban_power",
    ])!.byName],
    [
      ["i_channel_create_modify_with_codec_maxquality", 10],
      ["i_client_needed_ban_power", 75],
    ],
  );
  assert.equal(connection.catalog()!.groupEndIds[0], 100);
});

test("runtime permission catalogue entries override bundled names by numeric ID", async () => {
  const { fake, feed } = clientFixture();
  fake.sendCommandNoWait = async () => {
    feed("notifypermissionlist permid=20 permname=i_client_talk_power");
    feed("notifyclientneededpermissions permid=20 permvalue=50");
  };
  const connection = attachNeededPermissions(fake, undefined, async () => staticCatalog);

  assert.equal(await connection.initialize(), true);
  assert.equal(
    connection.snapshot(["i_client_talk_power"])!.byName.get("i_client_talk_power"),
    50,
  );
});

test("a rejected explicit catalogue command does not hide the bundled map", async () => {
  const { fake, feed, issued } = clientFixture();
  fake.execCommandWithResponse = async (command: string) => {
    issued.push(command);
    throw new Error("permissionlist denied");
  };
  fake.sendCommandNoWait = async (command: string) => {
    issued.push(command);
    feed("notifyclientneededpermissions permid=178 permvalue=75");
  };
  const connection = attachNeededPermissions(
    fake,
    undefined,
    async () => ({ ...staticCatalog, permissions: [] }),
  );

  assert.equal(await connection.initialize(), false);
  assert.equal(connection.snapshot(["i_client_needed_ban_power"]), undefined);
});

test("cachedPermissionValues waits for late notifications and fails closed", async () => {
  const waiting = clientFixture();
  attachNeededPermissions(waiting.fake);
  const pending = cachedPermissionValues(waiting.fake, ["i_client_talk_power"], 200);
  setTimeout(() => {
    waiting.feed("notifypermissionlist permid=20 permname=i_client_talk_power");
    waiting.feed("notifyclientneededpermissions permid=20 permvalue=50");
  }, 25);

  const snapshot = await pending;
  assert.equal(snapshot?.byName.get("i_client_talk_power"), 50);

  const incomplete = clientFixture();
  attachNeededPermissions(incomplete.fake);
  incomplete.feed("notifypermissionlist permid=20 permname=i_client_talk_power");
  assert.equal(await cachedPermissionValues(incomplete.fake, ["i_client_talk_power"], 25), undefined);

  const unattached = clientFixture();
  assert.equal(await cachedPermissionValues(unattached.fake, ["i_client_talk_power"]), undefined);
});
