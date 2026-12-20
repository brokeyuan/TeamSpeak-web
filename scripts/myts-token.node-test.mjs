import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { parseMytsToken, setMytsTokenRemoteVerifier, verifyMytsToken } from "../public/js/myts-token.js";

function varint(value) {
  const bytes = [];
  let remaining = value;
  do {
    let byte = remaining & 0x7f;
    remaining = Math.floor(remaining / 128);
    if (remaining > 0) byte |= 0x80;
    bytes.push(byte);
  } while (remaining > 0);
  return Buffer.from(bytes);
}

function field(number, bytes) {
  return Buffer.concat([varint(number * 8 + 2), varint(bytes.length), bytes]);
}

function buildToken({
  privateKey,
  tag = "Brokeyuan@myteamspeak.com",
  chatAlias = "Brokeyuan@chat-2.tmspk.net",
  issuedAt = 1796198346,
  certificate = Buffer.alloc(112, 0x2a),
} = {}) {
  const tagBlock = Buffer.concat([
    field(1, Buffer.from(chatAlias)),
    field(1, Buffer.from(tag)),
  ]);
  const payload = Buffer.concat([
    certificate,
    Buffer.concat([varint(3 * 8), varint(issuedAt)]),
    field(4, tagBlock),
  ]);
  const signature = crypto.sign(null, payload, privateKey);
  return {
    token: Buffer.concat([
      Buffer.from([0x0a, 0x40]),
      signature,
      Buffer.from([0x12]),
      varint(certificate.length),
      payload,
    ]).toString("base64"),
    payload,
    signature,
  };
}

test("parses the native myts_token envelope and nested identifier tags", () => {
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  const { token } = buildToken({ privateKey });
  const parsed = parseMytsToken(token);
  assert.ok(parsed);
  assert.equal(parsed.signature.length, 64);
  assert.equal(parsed.certificate.length, 112);
  assert.equal(parsed.issuedAt, 1796198346);
  assert.equal(parsed.chatAlias, "Brokeyuan@chat-2.tmspk.net");
  assert.equal(parsed.tag, "Brokeyuan@myteamspeak.com");
  assert.equal(parsed.payload.length, parsed.bytes.length - 68);
  assert.equal(parseMytsToken("not-a-token"), null);
});

test("verifies the envelope signature with Ed25519 and binds the tag", async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const rawPublicKey = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  const { token } = buildToken({ privateKey });
  const verified = await verifyMytsToken(token, {
    publicKey: rawPublicKey,
    myTeamSpeakId: "123456",
    tag: "Brokeyuan@myteamspeak.com",
    now: 1796198400,
  });
  assert.equal(verified.status, "verified");
  assert.equal(verified.reason, "");
  assert.equal(verified.tag, "Brokeyuan@myteamspeak.com");
  assert.equal(verified.chatAlias, "Brokeyuan@chat-2.tmspk.net");
});

test("does not claim a tag without a trust key", async () => {
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  const { token } = buildToken({ privateKey });
  const result = await verifyMytsToken(token, {
    tag: "Brokeyuan@myteamspeak.com",
    now: 1796198400,
  });
  assert.equal(result.status, "unverified");
  assert.equal(result.reason, "trust-key-unavailable");
  assert.equal(result.tagMatches, true);
});

test("rejects a signature from a different Ed25519 key", async () => {
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  const { publicKey: otherKey } = crypto.generateKeyPairSync("ed25519");
  const rawOtherKey = otherKey.export({ format: "der", type: "spki" }).subarray(-32);
  const { token } = buildToken({ privateKey });
  const result = await verifyMytsToken(token, {
    publicKey: rawOtherKey,
    tag: "Brokeyuan@myteamspeak.com",
    now: 1796198400,
  });
  assert.equal(result.status, "invalid");
  assert.equal(result.reason, "signature-mismatch");
});

test("rejects tag mismatch and stale envelopes before claiming verification", async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const rawPublicKey = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  const { token } = buildToken({ privateKey });
  const mismatch = await verifyMytsToken(token, {
    publicKey: rawPublicKey,
    tag: "SomebodyElse@myteamspeak.com",
    now: 1796198400,
  });
  assert.equal(mismatch.status, "invalid");
  assert.equal(mismatch.reason, "tag-mismatch");
  const stale = await verifyMytsToken(token, {
    publicKey: rawPublicKey,
    tag: "Brokeyuan@myteamspeak.com",
    now: 1796198346 + 91 * 24 * 60 * 60,
  });
  assert.equal(stale.status, "invalid");
  assert.equal(stale.reason, "stale-token");
});

test("uses an official verification service adapter when configured", async () => {
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  const { token } = buildToken({ privateKey });
  try {
    setMytsTokenRemoteVerifier(async () => ({ verified: true }));
    const verified = await verifyMytsToken(token, {
      tag: "Brokeyuan@myteamspeak.com",
      myTeamSpeakId: "Aa5wsd6fEdhji8VCO61hQQ+bGvpmMm6hcBDDUdzWNSmE",
      now: 1796198400,
    });
    assert.equal(verified.status, "verified");
    assert.equal(verified.source, "remote");

    setMytsTokenRemoteVerifier(async () => ({ verified: false }));
    const rejected = await verifyMytsToken(token, {
      tag: "Brokeyuan@myteamspeak.com",
      myTeamSpeakId: "Aa5wsd6fEdhji8VCO61hQQ+bGvpmMm6hcBDDUdzWNSmE",
      now: 1796198400,
    });
    assert.equal(rejected.status, "invalid");
    assert.equal(rejected.reason, "remote-rejected");
  } finally {
    setMytsTokenRemoteVerifier(null);
  }
});
