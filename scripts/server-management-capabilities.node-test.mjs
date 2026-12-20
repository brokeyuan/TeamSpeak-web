import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { enabledServerManagementKeys } from "../public/js/workspace-actions.js";

const source = await readFile(
  new URL("../public/js/workspace-actions.js", import.meta.url),
  "utf8",
);

test("Use Privilege Key depends on token use rather than privilege-key management", () => {
  const entries = [
    { key: "usePrivilegeKey" },
    { key: "privilegeKeys" },
    { key: "serverBans" },
  ];

  assert.deepEqual(
    enabledServerManagementKeys(entries, {
      usePrivilegeKey: false,
      privilegeKeys: true,
      serverBans: true,
    }),
    ["privilegeKeys", "serverBans"],
  );
  assert.deepEqual(
    enabledServerManagementKeys(entries, {
      usePrivilegeKey: true,
      privilegeKeys: false,
      serverBans: false,
    }),
    ["usePrivilegeKey"],
  );
});

test("server information removes management actions unavailable to this client", () => {
  assert.match(
    source,
    /const enabled = new Set\(enabledServerManagementKeys\(entries, capabilities\)\);[\s\S]*?if \(!allowed\) entry\.remove\(\);/,
  );
});
