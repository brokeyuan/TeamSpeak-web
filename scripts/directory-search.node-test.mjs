import assert from "node:assert/strict";
import test from "node:test";
import {
  bookmarkForLink, matchingServerBookmarks, parseDirectorySearch,
  publicSearchTerm, quickConnectAddress,
} from "../public/js/directory-search.js";

test("sidebar distinguishes direct endpoints from unresolved nicknames and invalid ports", () => {
  for (const address of ["localhost", "127.0.0.1:19985", "voice.example.org", "[::1]:9987", "::1"]) {
    assert.equal(quickConnectAddress(address), address);
    assert.equal(publicSearchTerm(address), false);
  }
  for (const term of ["Audio", "My Room", "voice.example:0", "voice.example:65536", "!room:example.org"]) {
    assert.equal(quickConnectAddress(term), "");
  }
});

test("sidebar keeps link fields separate from search text and rejects unsupported actions", () => {
  const { term, link } = parseDirectorySearch("ts3server://voice.example?port=19985&password=demo%26pass");
  assert.equal(term, "voice.example:19985");
  assert.equal(link.serverPassword, "demo&pass");
  assert.deepEqual(parseDirectorySearch("teamspeak://voice.example?token=secret"), {
    invalid: true, term: "", link: null,
  });
});

test("web invitations require one unambiguous channel and a valid same-origin destination", t => {
  const origin = "https://web.example";
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { configurable: true, value: { origin } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "location", previous);
    else delete globalThis.location;
  });
  const invite = origin + "/?ts6_channel=34";
  assert.deepEqual(parseDirectorySearch(invite, "current.example").link,
    { address: "current.example", channelId: "34" });
  assert.equal(parseDirectorySearch(invite + "&ts6_server=host.example%3A9987").term, "host.example:9987");
  for (const value of [invite + "&ts6_channel=21", invite + "&ts6_server=a&ts6_server=b",
    invite + "&ts6_server=", invite + "&ts6_server=host%0A", invite + "&ts6_server=" + "a".repeat(513),
    invite.replace("web.example", "other.example"), invite + "#test"]) {
    assert.equal(parseDirectorySearch(value, "current.example").invalid, true);
  }
});

test("only plain discovery keywords reach quick lookup", () => {
  for (const term of ["北京服", "Night Crew", "teamspeak"]) assert.equal(publicSearchTerm(term), true);
  for (const term of ["xy", "x y", "12345", "a".repeat(129), "ts3server://example.com", "user@host",
    "token=abc", "https://invite.teamspeak.com/abc", "voice．example", "my-lan", "#room"]) {
    assert.equal(publicSearchTerm(term), false);
  }
});

test("nested bookmark search ranks exact names and link lookup observes the endpoint port", () => {
  const storage = { getItem: () => JSON.stringify([
    { type: "folder", id: "folder", name: "Crew" },
    { type: "server", id: "other", name: "Crew Two", address: "host.example:9988" },
    { type: "server", id: "first", parentId: "folder", name: "Crew", address: "host.example", identityId: "a" },
  ]) };
  assert.deepEqual(matchingServerBookmarks("crew", storage).map(item => item.id), ["first", "other"]);
  assert.equal(matchingServerBookmarks("H", storage).length, 0);
  assert.equal(matchingServerBookmarks("9988", storage)[0].id, "other");
  const key = value => value.toLowerCase().replace(/:9987$/, "");
  assert.equal(bookmarkForLink("HOST.example:9987", key, storage).identityId, "a");
  assert.equal(bookmarkForLink("host.example:9989", key, storage), null);
  assert.deepEqual(matchingServerBookmarks("crew", { getItem: () => "{" }), []);
});
