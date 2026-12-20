import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MSI_RELATIVE_MAIN_JS = "html/client_ui/main.js";
const WINDOWS_EXTRACTOR = path.join(REPO_ROOT, "scripts", "windows", "extract-ts6-msi.ps1");

export const TS6_MSI_SHA256 =
  "e6756ac30872dc0091266fe7b3b8baf563333fc082d46d7b0add67248cec0fc1";
export const TS6_MAIN_JS_SHA256 =
  "352683c3eb1d674c6b0fe098ec8ba132b696739a33424080c9266b751de41537";
export const TS6_DEFAULT_MSI = path.join(REPO_ROOT, "teamspeak-client.msi");

export function resolveTs6Source({
  source,
  msi = TS6_DEFAULT_MSI,
  kind,
}) {
  if (kind !== "main-js" && kind !== "client-ui") {
    throw new Error(`Unsupported TS6 source kind: ${kind}`);
  }

  const msiPath = path.resolve(msi);
  assertFile(msiPath, "Source MSI");
  const msiSha256 = sha256File(msiPath);
  if (msiSha256 !== TS6_MSI_SHA256) {
    throw new Error(
      `MSI SHA-256 mismatch: expected ${TS6_MSI_SHA256}, received ${msiSha256}`,
    );
  }

  if (source !== undefined && source !== null) {
    const sourcePath = path.resolve(source);
    if (kind === "main-js") {
      const mainJsPath = assertVerifiedMainJs(sourcePath);
      return resolvedSource({
        kind,
        msiPath,
        msiSha256,
        mainJsPath,
        extracted: false,
      });
    }

    assertDirectory(sourcePath, "Extracted html/client_ui directory");
    const mainJsPath = assertVerifiedMainJs(path.join(sourcePath, "main.js"));
    return resolvedSource({
      kind,
      msiPath,
      msiSha256,
      mainJsPath,
      sourceRoot: sourcePath,
      extracted: false,
    });
  }

  const extractionRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ts6-msi-extract-"));
  try {
    extractMsi(msiPath, extractionRoot);
    const mainJsPath = findMainJs(extractionRoot);
    assertVerifiedMainJs(mainJsPath);
    return resolvedSource({
      kind,
      msiPath,
      msiSha256,
      mainJsPath,
      extractionRoot,
      extracted: true,
    });
  } catch (error) {
    removeExtractionRoot(extractionRoot);
    throw error;
  }
}

function resolvedSource({
  kind,
  msiPath,
  msiSha256,
  mainJsPath,
  extractionRoot = null,
  extracted,
}) {
  const clientUiRoot = path.dirname(mainJsPath);
  let cleaned = false;
  return {
    kind,
    msiPath,
    msiSha256,
    mainJsPath,
    mainJsSha256: TS6_MAIN_JS_SHA256,
    clientUiRoot,
    sourcePath: kind === "main-js" ? mainJsPath : clientUiRoot,
    extracted,
    cleanup() {
      if (cleaned || !extracted) return;
      cleaned = true;
      removeExtractionRoot(extractionRoot);
    },
  };
}

function extractMsi(msiPath, extractionRoot) {
  if (process.platform !== "win32") {
    throw new Error(
      "Automatic TS6 MSI extraction requires Windows. Pass --source explicitly on other platforms.",
    );
  }

  const systemRoot = process.env.SystemRoot ?? process.env.windir;
  if (!systemRoot) {
    throw new Error("Automatic TS6 MSI extraction requires SystemRoot or windir");
  }

  const powershell = path.join(
    systemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  assertFile(powershell, "Windows PowerShell executable");
  assertFile(WINDOWS_EXTRACTOR, "TS6 MSI extractor");
  const result = spawnSync(
    powershell,
    [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      WINDOWS_EXTRACTOR,
      "-MsiPath",
      msiPath,
      "-DestinationRoot",
      extractionRoot,
    ],
    {
      encoding: "utf8",
      timeout: 5 * 60_000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    },
  );

  if (result.error) {
    throw new Error(`Failed to start windows-msi extraction: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `windows-msi extraction failed with exit code ${result.status ?? "unknown"}: ` +
        readProcessOutput(result),
    );
  }
}

function findMainJs(extractionRoot) {
  const expectedSuffix = MSI_RELATIVE_MAIN_JS.split("/");
  const candidates = [];

  function walk(directory) {
    const entries = fs.readdirSync(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(absolutePath);
        continue;
      }
      if (!entry.isFile() || entry.name !== expectedSuffix.at(-1)) continue;
      const relativeParts = path.relative(extractionRoot, absolutePath).split(path.sep);
      if (
        relativeParts.length >= expectedSuffix.length &&
        expectedSuffix.every(
          (part, index) =>
            relativeParts[relativeParts.length - expectedSuffix.length + index].toLowerCase() ===
            part.toLowerCase(),
        )
      ) {
        candidates.push(absolutePath);
      }
    }
  }

  walk(extractionRoot);
  if (candidates.length === 0) {
    throw new Error(
      `Windows Installer extraction did not contain ${MSI_RELATIVE_MAIN_JS}`,
    );
  }
  if (candidates.length > 1) {
    throw new Error(
      `Windows Installer extraction contained multiple ${MSI_RELATIVE_MAIN_JS} files: ` +
        candidates.join(", "),
    );
  }
  return candidates[0];
}

function assertVerifiedMainJs(mainJsPath) {
  assertFile(mainJsPath, "TS6 main.js");
  const mainJsSha256 = sha256File(mainJsPath);
  if (mainJsSha256 !== TS6_MAIN_JS_SHA256) {
    throw new Error(
      `main.js SHA-256 mismatch: expected ${TS6_MAIN_JS_SHA256}, received ${mainJsSha256}`,
    );
  }
  return mainJsPath;
}

function assertFile(file, label) {
  let stats;
  try {
    stats = fs.statSync(file);
  } catch {
    throw new Error(`${label} does not exist: ${file}`);
  }
  if (!stats.isFile()) throw new Error(`${label} is not a file: ${file}`);
}

function assertDirectory(directory, label) {
  let stats;
  try {
    stats = fs.statSync(directory);
  } catch {
    throw new Error(`${label} does not exist: ${directory}`);
  }
  if (!stats.isDirectory()) throw new Error(`${label} is not a directory: ${directory}`);
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function readProcessOutput(result) {
  const stderr = String(result.stderr ?? "").trim();
  const stdout = String(result.stdout ?? "").trim();
  return [...stderr.split(/\r?\n/), ...stdout.split(/\r?\n/)]
    .filter(Boolean)
    .slice(-20)
    .join("\n");
}

function removeExtractionRoot(extractionRoot) {
  const temporaryRoot = path.resolve(os.tmpdir());
  const resolvedRoot = path.resolve(extractionRoot);
  if (path.dirname(resolvedRoot) !== temporaryRoot) {
    throw new Error(`Refusing to remove unexpected extraction directory: ${resolvedRoot}`);
  }
  fs.rmSync(resolvedRoot, {
    recursive: true,
    force: true,
    maxRetries: 3,
    retryDelay: 100,
  });
}
