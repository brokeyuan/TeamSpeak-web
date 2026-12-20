import assert from "node:assert/strict";
import test from "node:test";
import { parseDirectoryConnectionLink } from "../public/js/directory-connection-link.js";

function parsed(address, extra = {}) {
  return {
    address,
    nickname: "",
    channel: "",
    serverPassword: "",
    channelPassword: "",
    ...extra,
  };
}

test("accepts all supported connection schemes", () => {
  for (const scheme of ["ts3server", "tsserver", "teamspeak"]) {
    assert.deepEqual(
      parseDirectoryConnectionLink(`${scheme}://voice.example.com`),
      parsed("voice.example.com"),
    );
  }
});

test("accepts hostname, IPv4, IPv6, authority-port, and query-port forms", () => {
  assert.deepEqual(
    parseDirectoryConnectionLink("ts3server://voice.example.com:9987"),
    parsed("voice.example.com:9987"),
  );
  assert.deepEqual(
    parseDirectoryConnectionLink("tsserver://voice.example.com?port=9988"),
    parsed("voice.example.com:9988"),
  );
  assert.deepEqual(
    parseDirectoryConnectionLink("teamspeak://127.0.0.1:9989"),
    parsed("127.0.0.1:9989"),
  );
  assert.deepEqual(
    parseDirectoryConnectionLink("ts3server://[2001:db8::1]"),
    parsed("[2001:db8::1]"),
  );
  assert.deepEqual(
    parseDirectoryConnectionLink("tsserver://[2001:db8::1]:9990"),
    parsed("[2001:db8::1]:9990"),
  );
  assert.deepEqual(
    parseDirectoryConnectionLink("teamspeak://[2001:db8::1]?port=9991"),
    parsed("[2001:db8::1]:9991"),
  );
  assert.deepEqual(
    parseDirectoryConnectionLink("ts3server://voice.example.com/"),
    parsed("voice.example.com"),
  );
});

test("decodes allowed fields and keeps credentials out of the address", () => {
  const result = parseDirectoryConnectionLink(
    "ts3server://voice.example.com?port=9992"
      + "&nickname=Alice%20A"
      + "&password=server%26pass"
      + "&channel=Lobby%20One"
      + "&channelpassword=channel%3Dpass",
  );

  assert.deepEqual(result, {
    address: "voice.example.com:9992",
    nickname: "Alice A",
    channel: "Lobby One",
    serverPassword: "server&pass",
    channelPassword: "channel=pass",
  });
  assert.equal(result.address.includes("pass"), false);
});

test("returns null for ordinary text and unsupported schemes or operations", () => {
  const rejected = [
    "",
    "not a connection link",
    "voice.example.com:9987",
    "ts3://voice.example.com:9987",
    "https://voice.example.com:9987",
    "ts3server:voice.example.com",
    " ts3server://voice.example.com:9987",
    "ts3server://voice.example.com:9987 ",
    "ts3server://voice.example.com:9987/connect",
    "ts3server://voice.example.com:9987/connect/..",
    "ts3server://@voice.example.com",
    "ts3server://voice.example.com?nickname=Test%0AName",
    "ts3server://voice.example.com:9987#connect",
    "ts3server://voice.example.com:9987?nickname=Alice#fragment",
  ];

  for (const value of rejected) {
    assert.equal(parseDirectoryConnectionLink(value), null, value);
  }
});

test("rejects unknown, permission-changing, and malformed parameters", () => {
  const base = "ts3server://voice.example.com:9987";
  const rejectedParameters = [
    "token=secret",
    "key=secret",
    "identity=secret",
    "command=connect",
    "privilegekey=secret",
    "serverpassword=secret",
    "channelPassword=secret",
    "cid=0",
    "cid=not-a-channel",
    "cid=123&cid=456",
    "%74oken=secret",
    "nickname=Alice&nickname=Bob",
    "nick%6Eame=Alice&nickname=Bob",
  ];

  for (const query of rejectedParameters) {
    assert.equal(
      parseDirectoryConnectionLink(`${base}?${query}`),
      null,
      query,
    );
  }
});

test("keeps a channel ID precise above the safe integer range", () => {
  assert.deepEqual(parseDirectoryConnectionLink("teamspeak://host?cid=9007199254740995"),
    parsed("host", { channelId: "9007199254740995" }));
});

test("rejects authority credentials", () => {
  assert.equal(
    parseDirectoryConnectionLink(
      "ts3server://alice:secret@voice.example.com:9987",
    ),
    null,
  );
  assert.equal(
    parseDirectoryConnectionLink(
      "teamspeak://secret@voice.example.com:9987?password=server",
    ),
    null,
  );
});

test("rejects invalid, ambiguous, and nonnumeric ports", () => {
  const rejected = [
    "ts3server://voice.example.com?port=",
    "ts3server://voice.example.com?port=0",
    "ts3server://voice.example.com?port=65536",
    "ts3server://voice.example.com?port=999.9",
    "ts3server://voice.example.com?port=abc",
    "ts3server://voice.example.com?port=+9987",
    "ts3server://voice.example.com:9987?port=9987",
    "ts3server://voice.example.com:0",
    "ts3server://voice.example.com:65536",
    "ts3server://voice.example.com:abc",
    "ts3server://voice.example.com:",
  ];

  for (const value of rejected) {
    assert.equal(parseDirectoryConnectionLink(value), null, value);
  }
});

test("rejects addresses that fail bookmark-address validation", () => {
  const rejected = [
    "ts3server://bad_host:9987",
    "ts3server://-bad.example.com:9987",
    "ts3server://bad-.example.com:9987",
    "ts3server://voice.example.com:9987?port=9988",
  ];

  for (const value of rejected) {
    assert.equal(parseDirectoryConnectionLink(value), null, value);
  }
});
