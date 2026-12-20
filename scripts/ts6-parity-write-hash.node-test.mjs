import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const generator = path.join(root, "scripts", "generate-ts6-parity-inventory.mjs");
const sourceComponents = path.join(root, "docs", "specs", "browser-voice", "ts6-web-components.csv");
const sourceNativeApi = path.join(root, "docs", "specs", "browser-voice", "ts6-web-native-api.csv");

function sha256File(file) {
  return createHash("sha256")
    .update(fs.readFileSync(file))
    .digest("hex")
    .toUpperCase();
}

function runWrite(components, nativeApi) {
  const result = spawnSync(
    process.execPath,
    [
      generator,
      "--write",
      "--components",
      components,
      "--native-api",
      nativeApi,
    ],
    {
      cwd: root,
      encoding: "utf8",
      timeout: 180_000,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    },
  );
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, String(result.stderr || result.stdout).trim());
  return {
    report: JSON.parse(result.stdout),
    componentsBytes: fs.readFileSync(components),
    nativeApiBytes: fs.readFileSync(nativeApi),
  };
}

test("--write hashes persisted CSV bytes and produces stable repeated output", (context) => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ts6-parity-write-"));
  context.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));

  const components = path.join(temporaryRoot, "components.csv");
  const nativeApi = path.join(temporaryRoot, "native-api.csv");
  fs.writeFileSync(
    components,
    fs.readFileSync(sourceComponents, "utf8").replace(/^\uFEFF/, ""),
    "utf8",
  );
  fs.writeFileSync(
    nativeApi,
    fs.readFileSync(sourceNativeApi, "utf8").replace(/^\uFEFF/, ""),
    "utf8",
  );
  const preWriteComponentsSha256 = sha256File(components);
  const preWriteNativeApiSha256 = sha256File(nativeApi);

  const first = runWrite(components, nativeApi);
  assert.equal(first.report.written, true);
  assert.equal(first.report.components, components);
  assert.equal(first.report.nativeApi, nativeApi);
  assert.equal(first.report.inputCsvSha256.components, sha256File(components));
  assert.equal(first.report.inputCsvSha256.nativeApi, sha256File(nativeApi));
  assert.notEqual(first.report.inputCsvSha256.components, preWriteComponentsSha256);
  assert.notEqual(first.report.inputCsvSha256.nativeApi, preWriteNativeApiSha256);

  const second = runWrite(components, nativeApi);
  assert.equal(second.report.written, true);
  assert.equal(second.report.inputCsvSha256.components, sha256File(components));
  assert.equal(second.report.inputCsvSha256.nativeApi, sha256File(nativeApi));
  assert.equal(second.report.inputCsvSha256.components, first.report.inputCsvSha256.components);
  assert.equal(second.report.inputCsvSha256.nativeApi, first.report.inputCsvSha256.nativeApi);
  assert.deepEqual(second.componentsBytes, first.componentsBytes);
  assert.deepEqual(second.nativeApiBytes, first.nativeApiBytes);
});
