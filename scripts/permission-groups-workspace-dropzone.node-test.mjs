import assert from "node:assert/strict";
import test from "node:test";

import {
  PERMISSION_DROP_REGION,
  permissionDropAction,
  permissionDropStateOnEnter,
  permissionDropStateOnLeave,
  permissionDropStateOnMove,
  readPermissionDragPayload,
  resolvePermissionDragPayload,
  resolvePermissionDragTarget,
} from "../public/js/permission-groups-workspace.js";

function transfer(types, values = {}) {
  return {
    types,
    getData(type) {
      return values[type] ?? "";
    },
  };
}

const clients = [
  { targetKind: "client", id: 7, name: "Alice", uid: "alice-uid" },
];
const channels = [
  { targetKind: "channel", id: 12, name: "Lobby" },
];

test("normal client drop resolves the live client target", () => {
  const dataTransfer = transfer(
    [
      "x-ts-dnd-type/client",
      "x-ts-client/7",
      "x-ts-schandler/0",
    ],
    {
      "x-ts-dnd-type-id": "client",
      "x-ts-client-id": "7",
      "x-ts-schandler-id": "0",
    },
  );
  const target = resolvePermissionDragTarget(dataTransfer, {
    serverHandlerId: "0",
    clients,
    channels,
  });

  assert.deepEqual(target, {
    kind: "client",
    id: "7",
    handlerId: "0",
    target: clients[0],
  });
  assert.deepEqual(
    permissionDropAction(permissionDropStateOnEnter(target)),
    { kind: "client", target: clients[0] },
  );
});

test("the web tree's member MIME alias resolves as a client target", () => {
  const dataTransfer = transfer(
    [
      "x-ts-dnd-type/member",
      "x-ts-client-id",
      "x-ts-schandler/0",
    ],
    {
      "x-ts-dnd-type-id": "member",
      "x-ts-client-id": "7",
      "x-ts-schandler-id": "0",
      "text/plain": JSON.stringify({
        type: "member",
        schandler_id: 0,
        client_id: 7,
      }),
    },
  );

  assert.deepEqual(readPermissionDragPayload(dataTransfer), {
    kind: "client",
    id: "7",
    handlerId: "0",
  });
  assert.deepEqual(
    resolvePermissionDragTarget(dataTransfer, {
      serverHandlerId: "0",
      clients,
      channels,
    })?.target,
    clients[0],
  );
});

test("a payload cached during dragstart resolves when getData is protected", () => {
  const startTransfer = transfer(
    ["x-ts-dnd-type/member", "x-ts-client-id", "x-ts-schandler/0"],
    {
      "x-ts-dnd-type-id": "member",
      "x-ts-client-id": "7",
      "x-ts-schandler-id": "0",
    },
  );
  const protectedTransfer = transfer(
    ["x-ts-dnd-type/member", "x-ts-client-id", "x-ts-schandler/0"],
  );
  const payload = readPermissionDragPayload(startTransfer);

  assert.equal(readPermissionDragPayload(protectedTransfer), null);
  assert.deepEqual(
    resolvePermissionDragPayload(payload, {
      serverHandlerId: "0",
      clients,
      channels,
    })?.target,
    clients[0],
  );
});

test("normal channel drop resolves the live channel target", () => {
  const dataTransfer = transfer(
    [
      "x-ts-dnd-type/channel",
      "x-ts-channel/12",
      "x-ts-schandler/0",
    ],
    {
      "x-ts-dnd-type-id": "channel",
      "x-ts-channel-id": "12",
      "x-ts-schandler-id": "0",
    },
  );
  const target = resolvePermissionDragTarget(dataTransfer, {
    serverHandlerId: "0",
    clients,
    channels,
  });

  assert.equal(target.target, channels[0]);
  assert.deepEqual(
    permissionDropAction(permissionDropStateOnEnter(target)),
    { kind: "channel", target: channels[0] },
  );
  assert.equal(
    permissionDropStateOnMove(
      permissionDropStateOnEnter(target),
      200,
      100,
    ).region,
    PERMISSION_DROP_REGION.primary,
  );
});

test("additional client region opens channel-client permissions", () => {
  const dataTransfer = transfer(
    ["x-ts-dnd-type/client", "x-ts-client/7", "x-ts-schandler/0"],
    {},
  );
  const target = resolvePermissionDragTarget(dataTransfer, {
    serverHandlerId: "0",
    clients,
    channels,
  });
  const entered = permissionDropStateOnEnter(target);
  const additional = permissionDropStateOnMove(entered, 101, 100);

  assert.equal(additional.region, PERMISSION_DROP_REGION.additional);
  assert.deepEqual(
    permissionDropAction(additional),
    { kind: "channelClient", target: clients[0] },
  );
  assert.equal(
    permissionDropStateOnMove(additional, 100, 100).region,
    PERMISSION_DROP_REGION.primary,
  );
});

test("invalid item kinds, stale IDs and forged server handlers are rejected", () => {
  const wrongHandler = transfer(
    ["x-ts-dnd-type/client", "x-ts-client/7", "x-ts-schandler/4"],
    {},
  );
  const staleClient = transfer(
    ["x-ts-dnd-type/client", "x-ts-client/99", "x-ts-schandler/0"],
    {},
  );
  const nanClient = transfer(["x-ts-dnd-type/client"], {
    "x-ts-client-id": "NaN",
  });
  const missingHandler = transfer(
    ["x-ts-dnd-type/client", "x-ts-client/7"],
    {},
  );
  const wrongCatalogKind = transfer(
    ["x-ts-dnd-type/channel", "x-ts-channel/7", "x-ts-schandler/0"],
    {},
  );

  assert.equal(resolvePermissionDragTarget(wrongHandler, {
    serverHandlerId: "0",
    clients,
    channels,
  }), null);
  assert.equal(resolvePermissionDragTarget(staleClient, {
    serverHandlerId: "0",
    clients,
    channels,
  }), null);
  assert.equal(resolvePermissionDragTarget(nanClient, {
    serverHandlerId: "0",
    clients,
    channels,
  }), null);
  assert.equal(resolvePermissionDragTarget(missingHandler, {
    serverHandlerId: "0",
    clients,
    channels,
  }), null);
  assert.equal(resolvePermissionDragTarget(wrongCatalogKind, {
    serverHandlerId: "0",
    clients,
    channels,
  }), null);
});

test("dragenter can use the hashed ID exposed in DataTransfer.types", () => {
  const dataTransfer = transfer(
    ["x-ts-dnd-type/client", "x-ts-client/7", "x-ts-schandler/0"],
    {},
  );
  assert.deepEqual(readPermissionDragPayload(dataTransfer), {
    kind: "client",
    id: "7",
    handlerId: "0",
  });
});

test("dragleave clears the target and primary region state", () => {
  const target = resolvePermissionDragTarget(
    transfer(
      ["x-ts-dnd-type/client", "x-ts-client/7", "x-ts-schandler/0"],
      {},
    ),
    {
      serverHandlerId: "0",
      clients,
      channels,
    },
  );
  const moved = permissionDropStateOnMove(
    permissionDropStateOnEnter(target),
    200,
    100,
  );

  assert.equal(moved.region, PERMISSION_DROP_REGION.additional);
  assert.deepEqual(permissionDropStateOnLeave(moved), {
    target: null,
    region: PERMISSION_DROP_REGION.primary,
  });
  assert.equal(permissionDropAction(permissionDropStateOnLeave(moved)), null);
});
