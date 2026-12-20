import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Keep the full `npm test` suite as the local audit entrypoint. These files
// require private machine inputs or a local TS6/CDP session, so they stay
// outside the public CI gate.
const EXCLUDED_TESTS = new Map([
  [
    "scripts/talk-power-ts6-visual-gate.node-test.mjs",
    "imports local Playwright and TeamSpeak 6 CDP visual-gate tooling",
  ],
  [
    "scripts/ts6-parity-progress-document.node-test.mjs",
    "reads the private teamspeak-client.msi",
  ],
  [
    "scripts/ts6-parity-status.node-test.mjs",
    "spawns the parity inventory generator, which requires private teamspeak-client.msi",
  ],
  [
    "scripts/ts6-parity-write-hash.node-test.mjs",
    "spawns the parity inventory generator, which requires private teamspeak-client.msi",
  ],
  [
    "scripts/ts6-source-resolver.node-test.mjs",
    "exercises extraction from private teamspeak-client.msi",
  ],
]);

function runChecked(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: process.env,
    stdio: "inherit",
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status === null) {
    throw new Error(`${command} terminated by signal ${result.signal ?? "unknown"}`);
  }
  if (result.status !== 0) process.exit(result.status);
}

function runBuild() {
  if (process.env.npm_execpath && existsSync(process.env.npm_execpath)) {
    runChecked(process.execPath, [process.env.npm_execpath, "run", "build"]);
    return;
  }
  if (process.platform === "win32") {
    runChecked(
      process.env.ComSpec ?? "cmd.exe",
      ["/d", "/s", "/c", "npm.cmd run build"],
    );
    return;
  }
  runChecked("npm", ["run", "build"]);
}

function discoverTests(directory, suffix) {
  const absoluteDirectory = join(root, directory);
  if (!existsSync(absoluteDirectory)) {
    throw new Error(`Test directory not found after build: ${directory}`);
  }
  return readdirSync(absoluteDirectory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith(suffix))
    .map(entry => `${directory}/${entry.name}`)
    .sort();
}

runBuild();

const discoveredTests = [
  ...discoverTests("dist/src", ".test.js"),
  ...discoverTests("scripts", ".node-test.mjs"),
  ...discoverTests("scripts/lib", ".node-test.mjs"),
];
const publicTests = discoveredTests.filter(testFile => !EXCLUDED_TESTS.has(testFile));
const excludedPresent = [...EXCLUDED_TESTS].filter(([testFile]) =>
  discoveredTests.includes(testFile));

if (excludedPresent.length > 0) {
  console.log(`Excluded from public CI suite (${excludedPresent.length} files):`);
  for (const [testFile, reason] of excludedPresent) {
    console.log(`  - ${testFile}: ${reason}`);
  }
}
if (publicTests.length === 0) {
  throw new Error("No public test files were discovered.");
}

console.log(`Running ${publicTests.length} public test files.`);
runChecked(process.execPath, ["--test", ...publicTests]);
