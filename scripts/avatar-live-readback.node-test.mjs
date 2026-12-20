import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyAvatarStoredFileLookupError,
  findAvatarStoredFileEntry,
} from "./avatar-live-readback.mjs";

test("avatar live readback accepts only an explicitly missing stored file", () => {
  assert.deepEqual(
    classifyAvatarStoredFileLookupError({ code: "2051", message: "file not found" }),
    { missing: true, error: null },
  );
});

test("avatar live readback treats a TS3 input/output failure as unavailable", () => {
  assert.deepEqual(
    classifyAvatarStoredFileLookupError({ code: "2052", message: "file input/output error" }),
    {
      missing: false,
      error: { code: "2052", message: "file input/output error" },
    },
  );
});

test("avatar live readback keeps unknown lookup failures visible", () => {
  assert.deepEqual(
    classifyAvatarStoredFileLookupError(new Error("connection reset")),
    {
      missing: false,
      error: { code: null, message: "connection reset" },
    },
  );
});

test("avatar live directory listing finds only the exact stored avatar", () => {
  const rows = [
    { name: "\\/avatar_bgpkiakogcplgakgkolebonleonnnmhmmefeefol", size: "68", type: "1" },
    { name: "icons", size: "0", type: "0" },
  ];
  assert.deepEqual(
    findAvatarStoredFileEntry(rows, "avatar_bgpkiakogcplgakgkolebonleonnnmhmmefeefol"),
    rows[0],
  );
  assert.equal(
    findAvatarStoredFileEntry(rows, "avatar_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"),
    null,
  );
});

test("avatar live directory listing distinguishes the icons directory from an avatar", () => {
  assert.equal(
    findAvatarStoredFileEntry([{ name: "icons", size: "0", type: "0" }], "avatar_aaaa"),
    null,
  );
});
