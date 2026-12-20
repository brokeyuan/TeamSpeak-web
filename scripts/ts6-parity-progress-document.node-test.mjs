import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  TS6_MAIN_JS_SHA256,
  TS6_MSI_SHA256,
} from "./lib/ts6-source-resolver.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MATRIX_PATH = path.join(
  ROOT,
  "docs",
  "specs",
  "browser-voice",
  "parity-progress.json",
);
const COMPONENTS_CSV_PATH = path.join(
  ROOT,
  "docs",
  "specs",
  "browser-voice",
  "ts6-web-components.csv",
);
const NATIVE_API_CSV_PATH = path.join(
  ROOT,
  "docs",
  "specs",
  "browser-voice",
  "ts6-web-native-api.csv",
);
const MSI_PATH = path.join(ROOT, "teamspeak-client.msi");

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function readMatrix() {
  return JSON.parse(fs.readFileSync(MATRIX_PATH, "utf8"));
}

test("parity matrix records canonical eligible and excluded denominators", () => {
  const matrix = readMatrix();

  assert.deepEqual(
    {
      total: matrix.components.canonicalIds,
      eligible: matrix.components.canonicalEvaluableIds,
      excluded: matrix.components.canonicalExcludedIds,
    },
    { total: 413, eligible: 331, excluded: 82 },
  );
  assert.deepEqual(
    {
      total: matrix.nativeApi.canonicalIds,
      eligible: matrix.nativeApi.canonicalEvaluableIds,
      excluded: matrix.nativeApi.canonicalExcludedIds,
    },
    { total: 338, eligible: 308, excluded: 30 },
  );
  assert.equal(
    matrix.components.canonicalEvaluableIds + matrix.components.canonicalExcludedIds,
    matrix.components.canonicalIds,
  );
  assert.equal(
    matrix.nativeApi.canonicalEvaluableIds + matrix.nativeApi.canonicalExcludedIds,
    matrix.nativeApi.canonicalIds,
  );
});

test("parity matrix input hashes match the repository inputs", () => {
  const matrix = readMatrix();

  assert.equal(matrix.baseline.msiSha256, TS6_MSI_SHA256);
  assert.equal(sha256File(MSI_PATH), matrix.baseline.msiSha256);
  assert.equal(matrix.baseline.mainJsSha256, TS6_MAIN_JS_SHA256);
  assert.equal(
    matrix.inputCsvSha256.components,
    sha256File(COMPONENTS_CSV_PATH),
  );
  assert.equal(
    matrix.inputCsvSha256.nativeApi,
    sha256File(NATIVE_API_CSV_PATH),
  );
});

test("parity matrix records the first strict canonical component", () => {
  const matrix = readMatrix();

  assert.equal(matrix.strictEvidence.componentCanonicalIds.passed, 13);
  assert.equal(matrix.strictEvidence.componentCanonicalIds.total, 413);
  assert.equal(matrix.strictEvidence.nativeApiRows.passed, 0);
  assert.equal(matrix.strictEvidence.nativeApiRows.total, 338);
  assert.equal(matrix.components.strictEvidenceCanonicalIds, 13);
  assert.equal(matrix.nativeApi.strictEvidenceRows, 0);
  assert.equal(matrix.formalParityGates.passed, 0);
  assert.equal(matrix.formalParityGates.total, 6);
});

test("parity matrix records a valid generation time and reproduction contract", () => {
  const matrix = readMatrix();

  assert.equal(Number.isNaN(Date.parse(matrix.generatedAt)), false);
  assert.match(matrix.generatedAt, /T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
  assert.equal(
    matrix.reproduction.command,
    "node scripts/generate-ts6-parity-inventory.mjs",
  );
  assert.match(matrix.reproduction.canonicalFields, /canonicalParity\.components/);
  assert.match(matrix.reproduction.canonicalFields, /canonicalParity\.nativeApi/);
  assert.match(matrix.reproduction.hashFields, /inputCsvSha256/);
  assert.match(matrix.reproduction.hashFields, /hashes\.msiSha256/);
  assert.match(matrix.reproduction.hashFields, /hashes\.mainJsSha256/);
});
