import assert from "node:assert/strict";
import test from "node:test";
import type { Client } from "@honeybbq/teamspeak-client";
import type { Packet } from "@honeybbq/teamspeak-client/transport";
import {
  ConnectionInitError,
  attachConnectionInitErrorObserver,
  connectionInitBanInfo,
  parseConnectionInitError,
} from "./connection-init-error.js";

function commandPacket(text: string, typeFlagged = 2): Packet {
  return {
    id: 1,
    typeFlagged,
    data: Buffer.from(text, "utf8"),
  } as unknown as Packet;
}

test("parses a server error returned during connection initialization", () => {
  const error = parseConnectionInitError(
    commandPacket("error id=512 msg=invalid\\snickname\0"),
  );

  assert.ok(error instanceof ConnectionInitError);
  assert.equal(error.code, 512);
  assert.equal(error.serverMessage, "invalid nickname");
  assert.equal(error.extraMessage, undefined);
  assert.equal(error.category, "server-rejected");
  assert.equal(error.retryable, false);
  assert.equal(error.passwordRequired, false);
  assert.equal(error.serverRejected, true);
  assert.equal(
    error.message,
    "TeamSpeak connection initialization failed: invalid nickname (id=512)",
  );
});

test("preserves extra message and classifies identity failures by code", () => {
  const error = parseConnectionInitError(
    commandPacket(
      "error id=519 msg=invalid\\sclient\\sidentity extra_msg=identity\\slevel\\s8\\srequired\0",
    ),
  );

  assert.ok(error instanceof ConnectionInitError);
  assert.equal(error.code, 519);
  assert.equal(error.serverMessage, "invalid client identity");
  assert.equal(error.extraMessage, "identity level 8 required");
  assert.equal(error.category, "authentication-identity");
  assert.equal(error.retryable, false);
  assert.equal(error.passwordRequired, false);
  assert.equal(error.serverRejected, true);
});

test("classifies server password failures without relying on message text", () => {
  const error = parseConnectionInitError(
    commandPacket("error id=1028 msg=locale\\sdoes\\snot\\smatter\0"),
  );

  assert.ok(error instanceof ConnectionInitError);
  assert.equal(error.category, "server-password");
  assert.equal(error.retryable, true);
  assert.equal(error.passwordRequired, true);
  assert.equal(error.serverRejected, true);
});

test("classifies initialization, transport, capacity, and unknown TS3 errors", () => {
  const cases = [
    {
      code: 1797,
      category: "initialization",
      retryable: false,
    },
    {
      code: 1798,
      category: "timeout-transport",
      retryable: true,
    },
    {
      code: 777,
      category: "channel-capacity",
      retryable: true,
    },
    {
      code: 1027,
      category: "server-rejected",
      retryable: true,
    },
    {
      code: 1541,
      category: "server-rejected",
      retryable: false,
    },
    {
      code: 9999,
      category: "unknown",
      retryable: false,
    },
  ] as const;

  for (const expected of cases) {
    const error = parseConnectionInitError(
      commandPacket(`error id=${expected.code} msg=ignored\0`),
    );

    assert.ok(error instanceof ConnectionInitError);
    assert.equal(error.code, expected.code);
    assert.equal(error.category, expected.category);
    assert.equal(error.retryable, expected.retryable);
    assert.equal(error.passwordRequired, false);
    assert.equal(error.serverRejected, true);
  }
});

test("extracts the native connection ban duration, reason, and flood marker", () => {
  assert.deepEqual(
    connectionInitBanInfo(
      3329,
      "You are banned for 1a 2d 03:04:05. Reason: \"QA ban\"",
    ),
    {
      duration: 365 * 86400 + 2 * 86400 + 3 * 3600 + 4 * 60 + 5,
      permanent: false,
      isAntiflood: false,
      reason: "QA ban",
    },
  );
  assert.deepEqual(
    connectionInitBanInfo(
      3329,
      "You are banned temporarily. Reason: \"QA initial ban\"\nTry again in 00:00:00",
    ),
    {
      duration: 0,
      permanent: false,
      isAntiflood: false,
      reason: "QA initial ban",
    },
  );
  assert.deepEqual(
    connectionInitBanInfo(3329, "Connection blocked by flood prevention"),
    {
      duration: -1,
      permanent: true,
      isAntiflood: true,
      reason: "Connection blocked by flood prevention",
    },
  );
  assert.deepEqual(connectionInitBanInfo(3329, "No duration supplied"), {
    duration: -1,
    permanent: true,
    isAntiflood: false,
  });
  assert.equal(connectionInitBanInfo(1027, "server full"), undefined);
});

test("ignores successful acknowledgements and non-command packets", () => {
  assert.equal(parseConnectionInitError(commandPacket("error id=0 msg=ok\0")), null);
  assert.equal(parseConnectionInitError(commandPacket("notifycliententerview clid=1", 6)), null);
  assert.equal(parseConnectionInitError(commandPacket("initserver virtualserver_id=1")), null);
});

test("observes only the first initialization error and can be detached", () => {
  const errors: ConnectionInitError[] = [];
  const seenPackets: Packet[] = [];
  const handler = {
    onPacket(packet: Packet) {
      seenPackets.push(packet);
    },
  };
  const client = { handler } as unknown as Client;
  const detach = attachConnectionInitErrorObserver(client, error => errors.push(error));

  handler.onPacket(commandPacket("error id=512 msg=invalid\\snickname\0"));
  handler.onPacket(commandPacket("error id=513 msg=second\\serror\0"));
  detach();

  assert.equal(errors.length, 1);
  assert.equal(errors[0]?.code, 512);
  assert.equal(seenPackets.length, 2);
});
