import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  TS6_DEFAULT_MSI,
  TS6_MAIN_JS_SHA256,
  TS6_MSI_SHA256,
  resolveTs6Source,
} from "./lib/ts6-source-resolver.mjs";

const WINDOWS_INSTALLER_PRODUCT_ROOTS = [
  "HKLM:\\SOFTWARE\\Classes\\Installer\\Products",
  "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Installer\\UserData\\S-1-5-18\\Products",
  "HKCU:\\SOFTWARE\\Classes\\Installer\\Products",
  "HKCU:\\SOFTWARE\\Microsoft\\Installer\\Products",
];

function inspectWindowsInstallerState(msiPath) {
  const systemRoot = process.env.SystemRoot ?? process.env.windir;
  assert.ok(systemRoot, "SystemRoot or windir must be set");
  const powershell = path.join(
    systemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  assert.ok(fs.existsSync(powershell), `Windows PowerShell does not exist: ${powershell}`);

  const productRoots = WINDOWS_INSTALLER_PRODUCT_ROOTS
    .map(root => `'${root.replaceAll("'", "''")}'`)
    .join(",");
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "$msiPath = $env:TS6_MSI_STATE_PATH",
    "$installer = New-Object -ComObject WindowsInstaller.Installer",
    "$summary = $installer.SummaryInformation($msiPath, 0)",
    "$productCode = $summary.Property(9)",
    "$roots = @(" + productRoots + ")",
    "$productKeys = foreach ($root in $roots) {",
    "  if (Test-Path -LiteralPath $root) {",
    "    Get-ChildItem -LiteralPath $root -ErrorAction Stop | ForEach-Object { $_.Name }",
    "  }",
    "}",
    "[pscustomobject]@{",
    "  ProductCode = $productCode",
    "  ProductState = $installer.ProductState($productCode)",
    "  ProductKeys = @($productKeys | Sort-Object -Unique)",
    "} | ConvertTo-Json -Compress -Depth 4",
  ].join("\n");
  const result = spawnSync(
    powershell,
    [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      script,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        TS6_MSI_STATE_PATH: msiPath,
      },
      timeout: 30_000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    },
  );
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(
    result.status,
    0,
    `Windows Installer state inspection failed: ${String(result.stderr || result.stdout).trim()}`,
  );
  return JSON.parse(String(result.stdout).trim());
}

test(
  "extracts the verified TeamSpeak MSI twice without Windows Installer state",
  { skip: process.platform !== "win32" },
  () => {
    const baselineState = inspectWindowsInstallerState(TS6_DEFAULT_MSI);
    assert.equal(baselineState.ProductState, -1);

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const beforeState = inspectWindowsInstallerState(TS6_DEFAULT_MSI);
      const source = resolveTs6Source({ kind: "main-js" });
      const mainJsPath = source.mainJsPath;
      try {
        assert.equal(source.msiSha256, TS6_MSI_SHA256);
        assert.equal(source.mainJsSha256, TS6_MAIN_JS_SHA256);
        assert.equal(source.extracted, true);
        assert.ok(fs.existsSync(mainJsPath), `extracted main.js must exist on attempt ${attempt}`);
      } finally {
        source.cleanup();
      }
      assert.equal(
        fs.existsSync(mainJsPath),
        false,
        `cleanup must remove the extracted main.js on attempt ${attempt}`,
      );
      assert.deepEqual(
        inspectWindowsInstallerState(TS6_DEFAULT_MSI),
        beforeState,
        `Installer state changed during extraction attempt ${attempt}`,
      );
      assert.deepEqual(
        inspectWindowsInstallerState(TS6_DEFAULT_MSI),
        baselineState,
        `Installer state differs from the test baseline after attempt ${attempt}`,
      );
    }
  },
);
