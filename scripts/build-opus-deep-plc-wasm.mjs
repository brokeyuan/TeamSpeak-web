import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const opusVersion = "1.6.1";
const opusTarball = `opus-${opusVersion}.tar.gz`;
const opusUrl = `https://downloads.xiph.org/releases/opus/${opusTarball}`;
const opusSha256 = "6ffcb593207be92584df15b32466ed64bbec99109f007c82205f0194572411a1";
const cacheDir = path.join(repoRoot, ".cache");
const tarballPath = path.join(cacheDir, opusTarball);
const sourceDir = path.join(cacheDir, `opus-${opusVersion}`);
const buildDir = path.join(cacheDir, `opus-${opusVersion}-deep-plc-build`);
const wrapperPath = path.join(repoRoot, "native", "opus_wasm_wrapper.c");
const generatedDir = path.join(repoRoot, "vendor", "libopus-wasm", "generated");
const outputPath = path.join(generatedDir, "libopus.generated.mjs");
const buildInfoPath = path.join(repoRoot, "vendor", "libopus-wasm", "BUILD-INFO.json");
const localEmsdkEnv = path.join(cacheDir, "emsdk", "emsdk_env.bat");
const localMakeBin = path.join(cacheDir, "tooling", "make", "bin");
const localShellBins = [
  "C:\\PROGRA~1\\Git\\usr\\bin",
  path.join(process.env.ProgramFiles || "C:\\Program Files", "Git", "usr", "bin"),
];
const isWindows = process.platform === "win32";

const configureArgs = [
  "sh",
  toPosixPath(path.relative(buildDir, path.join(sourceDir, "configure"))),
  `--srcdir=${toPosixPath(path.relative(buildDir, sourceDir))}`,
  "--disable-doc",
  "--disable-extra-programs",
  "--disable-shared",
  "--enable-static",
  "--enable-deep-plc",
  "--host=wasm32-unknown-emscripten",
];

const exportedFunctions = [
  "_free",
  "_malloc",
  "_opus_decoder_create",
  "_opus_encoder_create",
  "_opus_decode",
  "_opus_decode_float",
  "_opus_decoder_destroy",
  "_opus_encoder_destroy",
  "_oc_reset_encoder",
  "_oc_reset_decoder",
  "_opus_encode",
  "_opus_encode_float",
  "_oc_decoder_ctl",
  "_oc_encoder_ctl",
  "_oc_encoder_ctl_get_bitrate",
  "_oc_encoder_ctl_get_in_dtx",
  "_oc_encoder_ctl_get_lookahead",
  "_opus_get_version_string",
  "_opus_packet_get_bandwidth",
  "_opus_packet_get_nb_channels",
  "_opus_packet_has_lbrr",
  "_opus_packet_get_samples_per_frame",
  "_oc_packet_validate_decode",
  "_opus_strerror",
];

const compileArgs = [
  "-O3",
  "-flto",
  "-I",
  path.join(buildDir, "include"),
  "-I",
  path.join(sourceDir, "include"),
  wrapperPath,
  path.join(buildDir, ".libs", "libopus.a"),
  "-o",
  outputPath,
  "-s",
  "ALLOW_MEMORY_GROWTH=1",
  "-s",
  "STACK_SIZE=1048576",
  "-s",
  "ASSERTIONS=0",
  "-s",
  "ENVIRONMENT=web,worker,node",
  "-s",
  "EXPORT_ES6=1",
  "-s",
  `EXPORTED_FUNCTIONS=${JSON.stringify(exportedFunctions)}`,
  "-s",
  'EXPORTED_RUNTIME_METHODS=["HEAP16","HEAP32","HEAPF32","HEAPU8","UTF8ToString"]',
  "-s",
  "MODULARIZE=1",
  "-s",
  "SINGLE_FILE=1",
];

await fs.mkdir(cacheDir, { recursive: true });
await fs.mkdir(generatedDir, { recursive: true });

if (!(await exists(tarballPath))) {
  await downloadFile(opusUrl, tarballPath);
}
await verifySha256(tarballPath, opusSha256);

if (!(await exists(path.join(sourceDir, "configure")))) {
  await run("tar", ["-xzf", tarballPath, "-C", cacheDir]);
}

assertWithinCache(buildDir);
await fs.rm(buildDir, { recursive: true, force: true });
await fs.mkdir(buildDir, { recursive: true });

await runEmscripten("emconfigure", configureArgs, buildDir);
await normalizeWindowsToolPaths(buildDir);
await runEmscripten(
  "emmake",
  ["make", "-j", String(Math.max(1, Math.min(8, Number(process.env.OPUS_WASM_BUILD_JOBS) || 4)))],
  buildDir,
);
await runEmscripten("emcc", compileArgs, repoRoot);

const generated = await fs.readFile(outputPath);
const generatedSha256 = sha256(generated);
const versionResult = await runEmscripten("emcc", ["--version"], repoRoot, true);
const buildInfo = {
  opusVersion,
  opusTarballUrl: opusUrl,
  opusTarballSha256: opusSha256,
  wrapper: "native/opus_wasm_wrapper.c",
  wrapperSha256: sha256(await fs.readFile(wrapperPath)),
  configureArgs,
  compileArgs: compileArgs.map(arg => arg === outputPath ? "<generated>" : arg),
  deepPlc: true,
  decoderComplexityCtl: 4010,
  emscriptenVersion: versionResult.stdout.trim().split(/\r?\n/)[0],
  generated: "vendor/libopus-wasm/generated/libopus.generated.mjs",
  generatedBytes: generated.byteLength,
  generatedSha256,
};
await fs.writeFile(buildInfoPath, `${JSON.stringify(buildInfo, null, 2)}\n`);

console.log(
  `built Deep PLC libopus ${opusVersion} WASM (${generated.byteLength} bytes, sha256 ${generatedSha256})`,
);

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function assertWithinCache(target) {
  const relative = path.relative(cacheDir, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Refusing to modify path outside project cache: ${target}`);
  }
}

async function downloadFile(url, destination) {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`failed to download ${url}: ${response.status} ${response.statusText}`);
  }
  const data = new Uint8Array(await response.arrayBuffer());
  await fs.writeFile(destination, data);
}

async function verifySha256(filePath, expected) {
  const actual = sha256(await fs.readFile(filePath));
  if (actual !== expected) {
    throw new Error(`sha256 mismatch for ${path.basename(filePath)}: ${actual}`);
  }
}

async function runEmscripten(command, args, cwd, capture = false) {
  if (isWindows && (await exists(localEmsdkEnv))) {
    const env = { ...process.env };
    const pathEntries = [];
    if (await exists(localMakeBin)) {
      pathEntries.push(localMakeBin);
    }
    for (const shellBin of localShellBins) {
      if (await exists(shellBin)) {
        pathEntries.push(shellBin);
        break;
      }
    }
    const existingPath = env.PATH || env.Path || "";
    delete env.Path;
    env.PATH = [...pathEntries, existingPath].filter(Boolean).join(path.delimiter);
    const commandLine = `call "${localEmsdkEnv}" >nul && ${quoteForCmd(command)} ${args.map(quoteForCmd).join(" ")}`;
    return await run(
      process.env.ComSpec || "cmd.exe",
      ["/d", "/s", "/c", commandLine],
      { cwd, capture, env, windowsVerbatimArguments: true },
    );
  }
  return await run(command, args, { cwd, capture });
}

function quoteForCmd(value) {
  const text = String(value);
  if (/^[a-zA-Z0-9_./:\\-]+$/.test(text)) return text;
  return `"${text.replaceAll('"', '\\"')}"`;
}

function toPosixPath(value) {
  return value.replaceAll("\\", "/");
}

async function normalizeWindowsToolPaths(buildDirectory) {
  if (!isWindows) return;
  const toolVariables = new Set([
    "AR",
    "CC",
    "CPP",
    "DLLTOOL",
    "DSYMUTIL",
    "LD",
    "LTCC",
    "MANIFEST_TOOL",
    "NM",
    "OBJDUMP",
    "OTOOL",
    "RANLIB",
    "STRIP",
  ]);
  const makefilePath = path.join(buildDirectory, "Makefile");
  const makefile = await fs.readFile(makefilePath, "utf8");
  const normalizedMakefile = makefile.split(/\r?\n/).map(line => {
    const match = line.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!match || !toolVariables.has(match[1])) return line;
    return `${match[1]} = ${match[2].replaceAll("\\", "/")}`;
  }).join("\n");
  await fs.writeFile(
    makefilePath,
    normalizedMakefile.endsWith("\n") ? normalizedMakefile : `${normalizedMakefile}\n`,
  );

  const libtoolPath = path.join(buildDirectory, "libtool");
  const libtool = await fs.readFile(libtoolPath, "utf8");
  const normalizedLibtool = libtool.split(/\r?\n/).map(line => {
    const match = line.match(/^([A-Z0-9_]+)=(".*")$/);
    if (!match || !toolVariables.has(match[1])) return line;
    const value = match[2].replaceAll("\\\\", "/").replaceAll("\\", "/");
    return `${match[1]}=${value}`;
  }).join("\n");
  await fs.writeFile(
    libtoolPath,
    normalizedLibtool.endsWith("\n") ? normalizedLibtool : `${normalizedLibtool}\n`,
  );
}

async function run(command, args, options = {}) {
  const {
    cwd = repoRoot,
    capture = false,
    env = process.env,
    windowsVerbatimArguments = false,
  } = options;
  return await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
      windowsVerbatimArguments,
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    if (capture) {
      child.stdout.on("data", chunk => { stdout += chunk; });
      child.stderr.on("data", chunk => { stderr += chunk; });
    }
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      reject(new Error(
        `${command} failed with ${signal ?? code}${stderr ? `: ${stderr.trim()}` : ""}`,
      ));
    });
  });
}
