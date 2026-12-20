import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeSharedServerAddress,
  readSharedServerLink,
} from "../public/js/shared-server-link.js";

test("shared server links accept host, port, and TeamSpeak scheme forms", () => {
  assert.equal(normalizeSharedServerAddress("voice.example.org"), "voice.example.org");
  assert.equal(normalizeSharedServerAddress("voice.example.org:19985"), "voice.example.org:19985");
  assert.equal(normalizeSharedServerAddress("ts3server://voice.example.org:9987"), "voice.example.org:9987");
  assert.equal(normalizeSharedServerAddress("[2001:db8::1]:9987"), "[2001:db8::1]:9987");
});

test("shared server links auto-connect by default and allow an explicit opt-out", () => {
  assert.deepEqual(readSharedServerLink("?server=voice.example.org:9987"), {
    address: "voice.example.org:9987",
    autoconnect: true,
  });
  assert.deepEqual(readSharedServerLink("?server=voice.example.org&autoconnect=0"), {
    address: "voice.example.org",
    autoconnect: false,
  });
});

test("shared server links reject paths, control text, and invalid ports", () => {
  assert.equal(normalizeSharedServerAddress("voice.example.org/path"), "");
  assert.equal(normalizeSharedServerAddress("voice.example.org:0"), "");
  assert.equal(normalizeSharedServerAddress("voice.example.org:65536"), "");
  assert.equal(normalizeSharedServerAddress("voice.example.org\n9987"), "");
  assert.deepEqual(readSharedServerLink("?server=not-a-valid%2Ftarget"), {
    address: "",
    autoconnect: false,
  });
});
