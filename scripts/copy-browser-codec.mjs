import { copyFileSync, cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const libopusSource = join(here, "..", "vendor", "libopus-wasm");
const target = join(here, "..", "public", "vendor", "libopus-wasm");
const speexEntry = fileURLToPath(
  import.meta.resolve("@echogarden/speex-resampler-wasm"),
);
const speexDist = dirname(speexEntry);
const speexTarget = join(
  here,
  "..",
  "public",
  "vendor",
  "echogarden-speex-resampler-wasm",
);
const speexPreprocessEntry = fileURLToPath(
  import.meta.resolve("@sapphi-red/speex-preprocess-wasm"),
);
const speexPreprocessDist = dirname(speexPreprocessEntry);
const speexPreprocessTarget = join(
  here,
  "..",
  "public",
  "vendor",
  "sapphi-red-speex-preprocess-wasm",
);
const aecEntry = fileURLToPath(
  import.meta.resolve("@ai-ecoverse/wasm-webrtc-audio-processing"),
);
const aecDist = dirname(aecEntry);
const aecTarget = join(
  here,
  "..",
  "public",
  "vendor",
  "ai-ecoverse-wasm-webrtc-audio-processing",
);

mkdirSync(join(target, "generated"), { recursive: true });
copyFileSync(join(libopusSource, "index.js"), join(target, "index.js"));
copyFileSync(
  join(libopusSource, "generated", "libopus.generated.mjs"),
  join(target, "generated", "libopus.generated.mjs"),
);
copyFileSync(join(libopusSource, "LICENSE"), join(target, "LICENSE"));
copyFileSync(
  join(libopusSource, "THIRD_PARTY_NOTICES.md"),
  join(target, "THIRD_PARTY_NOTICES.md"),
);
copyFileSync(join(libopusSource, "COPYING"), join(target, "COPYING"));
copyFileSync(join(libopusSource, "BUILD-INFO.json"), join(target, "BUILD-INFO.json"));
mkdirSync(speexTarget, { recursive: true });
copyFileSync(speexEntry, join(speexTarget, "speex-resampler-nonsimd.js"));
copyFileSync(
  join(speexDist, "speex-resampler-nonsimd.wasm"),
  join(speexTarget, "speex-resampler-nonsimd.wasm"),
);
copyFileSync(join(speexDist, "..", "COPYING"), join(speexTarget, "COPYING"));
mkdirSync(speexPreprocessTarget, { recursive: true });
copyFileSync(
  speexPreprocessEntry,
  join(speexPreprocessTarget, "speex-preprocess.js"),
);
copyFileSync(
  join(speexPreprocessDist, "speex.wasm"),
  join(speexPreprocessTarget, "speex.wasm"),
);
copyFileSync(
  join(here, "licenses", "sapphi-red-speex-preprocess-COPYING.txt"),
  join(speexPreprocessTarget, "COPYING"),
);
mkdirSync(join(aecTarget, "dist"), { recursive: true });
copyFileSync(aecEntry, join(aecTarget, "index.js"));
copyFileSync(
  join(aecDist, "dist", "webrtc-audio-processing.wasm"),
  join(aecTarget, "dist", "webrtc-audio-processing.wasm"),
);
copyFileSync(join(aecDist, "LICENSE"), join(aecTarget, "LICENSE"));
copyFileSync(
  join(aecDist, "THIRD-PARTY-NOTICES.md"),
  join(aecTarget, "THIRD-PARTY-NOTICES.md"),
);
writeFileSync(
  join(here, "..", "public", "vendor", "android-runtime.js"),
  "// Populated by scripts/build-mobile-runtime.mjs for standalone Android builds.\n",
);

const browserVendor = join(here, "..", "public", "vendor");
const katexDist = dirname(fileURLToPath(import.meta.resolve("katex")));
const katexTarget = join(browserVendor, "katex");
mkdirSync(katexTarget, { recursive: true });
for (const file of ["katex.min.js", "katex.min.css"]) {
  copyFileSync(join(katexDist, file), join(katexTarget, file));
}
cpSync(join(katexDist, "fonts"), join(katexTarget, "fonts"), { recursive: true });
const peleDist = dirname(fileURLToPath(import.meta.resolve("pele")));
copyFileSync(join(peleDist, "pele.global.js"), join(browserVendor, "pele.global.js"));

console.log("Prepared browser audio and message rendering assets.");
