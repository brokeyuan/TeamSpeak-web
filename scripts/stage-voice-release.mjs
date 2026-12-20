import { createHash } from "node:crypto";
import { cp, lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const version = process.argv[2];
if (!/^[a-z0-9][a-z0-9.-]{0,60}$/i.test(version ?? "")) {
  throw new Error("Expected release name, e.g. voice-20261214.1");
}
const out = resolve(root, "artifacts", "releases", version);
const json = async file => JSON.parse(await readFile(join(root, file), "utf8"));
const lock = await json("package-lock.json");
const files = {};
const hash = async path => createHash("sha256").update(await readFile(path)).digest("hex");
await mkdir(dirname(out), { recursive: true });
await mkdir(out);

async function stage(path) {
  await cp(join(root, path), join(out, path), {
    recursive: true,
    errorOnExist: true,
    force: false,
    filter: async source => {
      const name = relative(root, source).replaceAll("\\", "/");
      if (name.startsWith("dist/") && /\.(test\.js|map)$/.test(name)) return false;
      const stat = await lstat(source);
      if (stat.isSymbolicLink()) throw new Error(`Unexpected link in release: ${name}`);
      if (stat.isFile()) files[name] = await hash(source);
      return true;
    },
  });
}

for (const path of ["package.json", "package-lock.json", "dist/src", "public"]) await stage(path);
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path || entry.dev || path.indexOf("/node_modules/") !== -1) continue;
  if (!/^node_modules\/(?:@[\w.-]+\/)?[\w.-]+$/.test(path) || entry.link) {
    throw new Error(`Unexpected production dependency: ${path}`);
  }
  if ((await json(`${path}/package.json`)).version !== entry.version) {
    throw new Error(`Dependency version differs from package lock: ${path}`);
  }
  await stage(path);
}
for (const name of [
  "dist/src/index.js",
  "public/index.html",
  "public/js/pink-noise.js",
  "public/vendor/libopus-wasm/generated/libopus.generated.mjs",
  "public/vendor/libopus-wasm/index.js",
  "public/vendor/libopus-wasm/COPYING",
  "public/vendor/libopus-wasm/BUILD-INFO.json",
  "public/vendor/echogarden-speex-resampler-wasm/speex-resampler-nonsimd.js",
  "public/vendor/echogarden-speex-resampler-wasm/speex-resampler-nonsimd.wasm",
  "public/vendor/echogarden-speex-resampler-wasm/COPYING",
  "public/js/speex-preprocessor.js",
  "public/vendor/sapphi-red-speex-preprocess-wasm/speex-preprocess.js",
  "public/vendor/sapphi-red-speex-preprocess-wasm/speex.wasm",
  "public/vendor/sapphi-red-speex-preprocess-wasm/COPYING",
  "public/js/webrtc-aec.js",
  "public/js/aec-worklet.js",
  "public/js/webrtc-vad.js",
  "public/vendor/ai-ecoverse-wasm-webrtc-audio-processing/index.js",
  "public/vendor/ai-ecoverse-wasm-webrtc-audio-processing/dist/webrtc-audio-processing.wasm",
  "public/vendor/ai-ecoverse-wasm-webrtc-audio-processing/LICENSE",
  "public/vendor/ai-ecoverse-wasm-webrtc-audio-processing/THIRD-PARTY-NOTICES.md",
]) {
  if (!files[name]) throw new Error(`Required release file missing: ${name}`);
}
for (const [name, digest] of Object.entries(files)) {
  if (await hash(join(out, name)) !== digest) throw new Error(`Release copy mismatch: ${name}`);
}
const manifest = { version, node: process.version, files };
await writeFile(join(out, "release.json"), JSON.stringify(manifest, null, 2), { flag: "wx" });
console.log(out, Object.keys(files).length, "files verified");
