import assert from "node:assert/strict";
import test from "node:test";

import {
  NATIVE_TRUSTED_HOSTS,
  NATIVE_TRUSTED_URL_PREFIXES,
  TRUSTED_HOSTS_FORMAT_VERSION,
  TRUSTED_HOSTS_STORAGE_KEY,
  addTrustedHost,
  clearTrustedHosts,
  isTrustedExternalUrl,
  isTrustedHost,
  normalizeTrustedHost,
  normalizeTrustedHosts,
  parseTrustedHostsStorage,
  readTrustedHosts,
  removeTrustedHost,
  writeTrustedHosts,
} from "../public/js/trusted-hosts.js";

function memoryStorage(initialValue = null) {
  const values = new Map();
  if (initialValue !== null) values.set(TRUSTED_HOSTS_STORAGE_KEY, initialValue);
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

test("normalizes hostnames and URLs to lower-case hostnames", () => {
  assert.equal(normalizeTrustedHost("Example.COM"), "example.com");
  assert.equal(normalizeTrustedHost("https://Sub.Example.COM/path?q=1"), "sub.example.com");
  assert.equal(normalizeTrustedHost("//Example.COM:443/path"), "example.com");
  assert.equal(normalizeTrustedHost("ftp://example.com/file"), "");
  assert.equal(normalizeTrustedHost(""), "");
});

test("normalizes arrays, objects and duplicate URL entries", () => {
  assert.deepEqual(normalizeTrustedHosts([
    "Example.com",
    "https://example.com/path",
    { hostname: "Sub.Example.com" },
    { id: "SUB.example.com" },
    "ftp://ignored.example",
  ]), ["example.com", "sub.example.com"]);
});

test("reads legacy raw and JSON string lists", () => {
  assert.deepEqual(parseTrustedHostsStorage("Example.com\nhttps://foo.example/path"), [
    "example.com",
    "foo.example",
  ]);
  assert.deepEqual(parseTrustedHostsStorage(JSON.stringify([
    "https://bar.example/",
    "BAR.example",
  ])), ["bar.example"]);
});

test("reads legacy object arrays and the versioned storage shape", () => {
  assert.deepEqual(parseTrustedHostsStorage(JSON.stringify({
    trustedExternalHosts: ["legacy.example"],
  })), ["legacy.example"]);

  assert.deepEqual(parseTrustedHostsStorage(JSON.stringify({
    version: TRUSTED_HOSTS_FORMAT_VERSION,
    hosts: ["current.example"],
  })), ["current.example"]);
});

test("writes the current versioned shape and ignores malformed storage", () => {
  const storage = memoryStorage("{not-json");
  assert.deepEqual(readTrustedHosts(storage), []);
  assert.deepEqual(writeTrustedHosts(["Example.com", "example.com"], storage), ["example.com"]);
  assert.deepEqual(JSON.parse(storage.getItem(TRUSTED_HOSTS_STORAGE_KEY)), {
    version: TRUSTED_HOSTS_FORMAT_VERSION,
    hosts: ["example.com"],
  });
  assert.deepEqual(readTrustedHosts(storage), ["example.com"]);
});

test("adds, removes and clears trusted hosts without reordering survivors", () => {
  const storage = memoryStorage();
  assert.deepEqual(addTrustedHost("https://First.Example/path", storage), ["first.example"]);
  assert.deepEqual(addTrustedHost("FIRST.EXAMPLE", storage), ["first.example"]);
  assert.deepEqual(addTrustedHost("second.example", storage), ["first.example", "second.example"]);
  assert.deepEqual(removeTrustedHost("FIRST.example", storage), ["second.example"]);
  assert.deepEqual(clearTrustedHosts(storage), []);
});

test("matches explicit hosts exactly and native domains including subdomains", () => {
  assert.equal(isTrustedHost("exact.example", ["exact.example"]), true);
  assert.equal(isTrustedHost("sub.exact.example", ["exact.example"]), false);
  assert.equal(isTrustedHost("www.exact.example", ["exact.example"]), true);
  assert.equal(isTrustedHost("exact.example", ["www.exact.example"]), true);
  assert.equal(isTrustedHost("teamspeak.com", [], { includeNativeHosts: true }), true);
  assert.equal(isTrustedHost("files.teamspeak.com", [], { includeNativeHosts: true }), true);
  assert.equal(isTrustedHost("notteamspeak.com", [], { includeNativeHosts: true }), false);
  assert.ok(NATIVE_TRUSTED_HOSTS.includes("teamspeak.com"));
});

test("evaluates external URLs with native and user-managed trust", () => {
  assert.equal(isTrustedExternalUrl("https://www.teamspeak.com/privacy", {
    trustedHosts: [],
  }), true);
  assert.equal(isTrustedExternalUrl("https://custom.example/path", {
    trustedHosts: ["custom.example"],
    includeNativeHosts: false,
  }), true);
  assert.equal(isTrustedExternalUrl("https://www.custom.example/path", {
    trustedHosts: ["custom.example"],
    includeNativeHosts: false,
  }), true);
  assert.equal(isTrustedExternalUrl("https://custom.example/path", {
    trustedHosts: [],
  }), false);
  assert.equal(isTrustedExternalUrl("https://www.twitch.tv/teamspeak_tv", {
    trustedHosts: [],
  }), true);
  assert.ok(NATIVE_TRUSTED_URL_PREFIXES.includes("mailto:"));
});
