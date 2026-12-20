import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  TS6_DEFAULT_MSI,
  TS6_MAIN_JS_SHA256,
  TS6_MSI_SHA256,
  resolveTs6Source,
} from "./lib/ts6-source-resolver.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultOutputPath = join(repoRoot, "docs", "specs", "browser-voice", "ts6-web-assets.csv");

const expected = Object.freeze({
  msiSha256: TS6_MSI_SHA256,
  mainJsSha256: TS6_MAIN_JS_SHA256,
  mainJsSize: 8_363_942,
  mainCssSha256: "ae349aa2f33da6ae6e638c211e758e9a6cd1da2d07399701453a52ed7a2ac72d",
  mainCssSize: 732_431,
  clientUiFileCount: 849,
  assetCount: 834,
  clientUiTreeSha256: "83260949fbe209726609427c3484cd617f794cfc8ab22cd53d0f302848926e91",
  categoryCounts: Object.freeze({
    "图标": 403,
    "提示音": 61,
    "字体": 63,
    "其他图像": 307,
  }),
});

const headers = [
  "类型",
  "原版相对路径",
  "原版 SHA-256",
  "网页路径或符号",
  "对应证据",
  "网页静态引用",
  "说明",
];

const categoryOrder = new Map([
  ["图标", 0],
  ["提示音", 1],
  ["字体", 2],
  ["其他图像", 3],
]);

const fontExtensions = new Set([".ttf", ".woff", ".woff2"]);
const imageExtensions = new Set([".svg", ".png", ".gif", ".ico", ".tiff"]);
const textExtensions = new Set([".css", ".html", ".js", ".json", ".svg"]);

const { values: options } = parseArgs({
  options: {
    source: { type: "string" },
    msi: { type: "string", default: TS6_DEFAULT_MSI },
    output: { type: "string", default: defaultOutputPath },
    write: { type: "boolean", default: false },
    check: { type: "boolean", default: false },
    json: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (options.help) {
  console.log(`Usage: node scripts/rebuild-ts6-web-assets.mjs [options]

Verifies the TS6 MSI and client_ui hashes, then rebuilds or checks the asset CSV.

Options:
  --source <path>  Extracted html/client_ui directory (default: extract from --msi)
  --msi <path>     Source TeamSpeak MSI
  --output <path>  Output CSV path
  --write          Replace the output CSV
  --check          Compare generated rows with the output CSV (default)
  --json           Print the verification summary as JSON
`);
  process.exit(0);
}

if (options.write && options.check) {
  throw new Error("Choose either --write or --check, not both.");
}

const mode = options.write ? "write" : "check";
const outputPath = resolve(options.output);
const resolvedSource = resolveTs6Source({
  source: options.source,
  msi: options.msi,
  kind: "client-ui",
});
process.once("exit", () => resolvedSource.cleanup());
const sourceRoot = resolvedSource.clientUiRoot;
const msiPath = resolvedSource.msiPath;

const sourceFiles = await listFiles(sourceRoot);
const sourceEntries = [];
for (const absolutePath of sourceFiles) {
  const relativePath = toPosix(relative(sourceRoot, absolutePath));
  const bytes = await readFile(absolutePath);
  sourceEntries.push({
    absolutePath,
    relativePath,
    bytes,
    sha256: sha256(bytes),
    size: bytes.length,
  });
}

const msiSha256 = resolvedSource.msiSha256;

const frontendFiles = new Map(sourceEntries.map((entry) => [entry.relativePath, entry]));
assertFile(frontendFiles, "main.js", expected.mainJsSha256, expected.mainJsSize);
assertFile(frontendFiles, "main.css", expected.mainCssSha256, expected.mainCssSize);

assertEqual(sourceEntries.length, expected.clientUiFileCount, "client_ui file count");
const clientUiTreeSha256 = digestSourceTree(sourceEntries);
assertEqual(clientUiTreeSha256, expected.clientUiTreeSha256, "client_ui tree SHA-256");

const assets = sourceEntries
  .map((entry) => ({ ...entry, category: categorize(entry.relativePath) }))
  .filter((entry) => entry.category !== null)
  .sort(compareAssets);

assertEqual(assets.length, expected.assetCount, "static asset count");
const sourceCategoryCounts = countBy(assets, (entry) => entry.category);
for (const [category, expectedCount] of Object.entries(expected.categoryCounts)) {
  assertEqual(sourceCategoryCounts.get(category) ?? 0, expectedCount, `${category} count`);
}

const publicFiles = await listFiles(join(repoRoot, "public"));
const publicEntries = [];
for (const absolutePath of publicFiles) {
  const relativePath = toPosix(relative(repoRoot, absolutePath));
  if (isGeneratedPublicPath(relativePath)) continue;
  const bytes = await readFile(absolutePath);
  const extension = extname(absolutePath).toLowerCase();
  publicEntries.push({
    absolutePath,
    relativePath,
    bytes,
    basename: basename(absolutePath),
    extension,
    sha256: sha256(bytes),
    text: textExtensions.has(extension) ? bytes.toString("utf8") : null,
  });
}
publicEntries.sort((left, right) => compareCodeUnits(left.relativePath, right.relativePath));

const publicByHash = groupBy(publicEntries, (entry) => entry.sha256);
const publicByBasename = groupBy(publicEntries, (entry) => entry.basename.toLowerCase());
const textFiles = publicEntries.filter((entry) => entry.text !== null);
const spritePath = join(repoRoot, "public", "ts-icons.svg");
const spriteSymbols = existsSync(spritePath) ? parseSvgSymbols(await readFile(spritePath, "utf8")) : [];
const spriteById = new Map(spriteSymbols.map((symbol) => [symbol.id, symbol]));
const spriteByPathSignature = groupBy(
  spriteSymbols.filter((symbol) => symbol.pathSignature !== ""),
  (symbol) => symbol.pathSignature,
);

const rows = [];
for (const asset of assets) {
  const sourceRelativePath = `html/client_ui/${asset.relativePath}`;
  const match = findWebEvidence(asset, {
    publicByHash,
    publicByBasename,
    spriteById,
    spriteByPathSignature,
  });
  const staticReferences = match.locator
    ? findStaticReferences(match, textFiles)
    : [];

  rows.push({
    "类型": asset.category,
    "原版相对路径": sourceRelativePath,
    "原版 SHA-256": asset.sha256,
    "网页路径或符号": match.locator,
    "对应证据": match.evidence,
    "网页静态引用": staticReferences.join("; "),
    "说明": match.note,
  });
}

assertEqual(new Set(rows.map((row) => row["原版相对路径"])).size, expected.assetCount, "unique CSV source paths");

const csv = serializeCsv(headers, rows);
let changed = true;
if (mode === "write") {
  const existingCsv = existsSync(outputPath) ? await readFile(outputPath, "utf8") : null;
  changed = existingCsv !== csv;
  if (changed) await writeFile(outputPath, csv, "utf8");
} else {
  if (!existsSync(outputPath)) {
    throw new Error(`Expected CSV does not exist: ${outputPath}`);
  }
  const existingCsv = await readFile(outputPath, "utf8");
  changed = existingCsv !== csv;
  if (changed) {
    throw new Error("Generated asset CSV differs. Run this script with --write, then inspect the diff.");
  }
}

const evidenceCounts = countBy(rows, (row) => row["对应证据"]);
const categoryCounts = countBy(rows, (row) => row["类型"]);
const nonAssetPaths = sourceEntries
  .filter((entry) => categorize(entry.relativePath) === null)
  .map((entry) => `html/client_ui/${entry.relativePath}`)
  .sort(compareCodeUnits);
const summary = {
  mode,
  sourceRoot,
  outputPath,
  changed,
  msiSha256,
  mainJsSha256: expected.mainJsSha256,
  mainCssSha256: expected.mainCssSha256,
  clientUiFileCount: sourceEntries.length,
  clientUiTreeSha256,
  assetCount: rows.length,
  nonAssetCount: sourceEntries.length - rows.length,
  nonAssetPaths,
  mappedCount: rows.filter((row) => row["网页路径或符号"] !== "").length,
  staticallyReferencedCount: rows.filter((row) => row["网页静态引用"] !== "").length,
  categoryCounts: Object.fromEntries([...categoryCounts].sort()),
  evidenceCounts: Object.fromEntries([...evidenceCounts].sort()),
};

if (options.json) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(mode === "write" ? `Wrote ${outputPath}` : "Asset CSV matches the verified source tree.");
  console.log(
    `${summary.assetCount} assets of ${summary.clientUiFileCount} files; ` +
      `${summary.mappedCount} mapped and ${summary.staticallyReferencedCount} statically referenced.`,
  );
  console.log(`categories: ${formatCounts(summary.categoryCounts)}`);
  console.log(`evidence: ${formatCounts(summary.evidenceCounts)}`);
  console.log(`client_ui tree SHA-256: ${summary.clientUiTreeSha256}`);
}

function categorize(relativePath) {
  const normalized = toPosix(relativePath);
  const extension = extname(normalized).toLowerCase();
  if (normalized.startsWith("images/icons/")) return "图标";
  if (normalized.startsWith("sound/default/")) return "提示音";
  if (fontExtensions.has(extension)) return "字体";
  if (
    imageExtensions.has(extension) ||
    normalized === "images/metadata/emoji_data.json.gz"
  ) {
    return "其他图像";
  }
  return null;
}

function findWebEvidence(asset, indexes) {
  const exactMatches = indexes.publicByHash.get(asset.sha256) ?? [];
  if (exactMatches.length > 0) {
    const paths = exactMatches.map((entry) => entry.relativePath).sort();
    return {
      locator: paths.join("; "),
      paths,
      evidence: "SHA-256 相同",
      note: "文件字节完全相同。运行时可见性仍由入口和界面状态决定。",
    };
  }

  if (asset.relativePath.startsWith("images/icons/") && extname(asset.relativePath).toLowerCase() === ".svg") {
    const signature = extractSvgPathSignature(asset.bytes.toString("utf8"));
    const pathMatches = signature ? indexes.spriteByPathSignature.get(signature) ?? [] : [];
    if (pathMatches.length > 0) {
      const sourceName = basename(asset.relativePath, extname(asset.relativePath));
      const preferred = pathMatches.find((symbol) => symbol.id === sourceName) ?? pathMatches[0];
      return {
        locator: `public/ts-icons.svg#${preferred.id}`,
        spriteId: preferred.id,
        paths: ["public/ts-icons.svg"],
        evidence: "SVG path 指令相同",
        note: "SVG path 指令相同。颜色、变换和界面状态仍需按页面核对。",
      };
    }
  }

  if (asset.relativePath.startsWith("images/icons/")) {
    const sourceName = basename(asset.relativePath, extname(asset.relativePath));
    const symbol = indexes.spriteById.get(sourceName);
    if (symbol) {
      return {
        locator: `public/ts-icons.svg#${symbol.id}`,
        spriteId: symbol.id,
        paths: ["public/ts-icons.svg"],
        evidence: "同名或规范化同名符号",
        note: "符号名称相同,但路径或文件格式不同。不能据此证明渲染一致。",
      };
    }
  }

  const basenameMatches = indexes.publicByBasename.get(asset.relativePath.split("/").at(-1).toLowerCase()) ?? [];
  if (basenameMatches.length > 0) {
    const paths = basenameMatches.map((entry) => entry.relativePath).sort();
    return {
      locator: paths.join("; "),
      paths,
      evidence: "同名网页文件,SHA-256 不同",
      note: "文件名相同但字节不同。只能作为替换候选,需按界面核对。",
    };
  }

  if (asset.relativePath.startsWith("images/icons/")) {
    return {
      locator: "",
      paths: [],
      evidence: "未检出同名或同路径符号",
      note: "没有可复核的网页同名文件或 sprite 符号。",
    };
  }

  return {
    locator: "",
    paths: [],
    evidence: "未检出 SHA-256 相同资源",
    note: "当前 public 目录没有字节相同的对应资源。",
  };
}

function findStaticReferences(match, textFiles) {
  let matcher;
  if (match.spriteId) {
    matcher = new RegExp(`#${escapeRegex(match.spriteId)}(?![A-Za-z0-9_-])`);
  } else {
    const locators = new Set();
    for (const publicPath of match.paths) {
      const webPath = publicPath.replace(/^public\//, "");
      locators.add(webPath);
      locators.add(`/${webPath}`);
      locators.add(`./${webPath}`);
      locators.add(basename(webPath));
    }
    matcher = new RegExp([...locators].sort((a, b) => b.length - a.length).map(escapeRegex).join("|"));
  }

  const references = [];
  for (const entry of textFiles) {
    const lines = entry.text.split(/\r?\n/);
    const lineNumbers = [];
    for (const [index, line] of lines.entries()) {
      if (matcher.test(line)) lineNumbers.push(index + 1);
    }
    references.push(...lineNumbers.map((lineNumber) => `${entry.relativePath}:${lineNumber}`));
  }
  return references.sort(compareCodeUnits);
}

function parseSvgSymbols(source) {
  const symbols = [];
  const symbolPattern = /<symbol\b([^>]*)>([\s\S]*?)<\/symbol>/gi;
  for (const match of source.matchAll(symbolPattern)) {
    const idMatch = /\bid\s*=\s*(["'])(.*?)\1/i.exec(match[1]);
    if (!idMatch) continue;
    symbols.push({
      id: decodeXml(idMatch[2]),
      pathSignature: extractSvgPathSignature(match[2]),
    });
  }
  return symbols;
}

function extractSvgPathSignature(source) {
  const paths = [];
  const pathPattern = /<path\b[^>]*>/gi;
  for (const match of source.matchAll(pathPattern)) {
    const dataMatch = /\bd\s*=\s*(["'])([\s\S]*?)\1/i.exec(match[0]);
    if (!dataMatch) continue;
    const normalized = decodeXml(dataMatch[2]).trim().replace(/\s+/g, " ");
    if (normalized) paths.push(normalized);
  }
  return paths.sort().join("\n");
}

function decodeXml(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function assertFile(files, relativePath, expectedSha256, expectedSize) {
  const file = files.get(relativePath);
  if (!file) throw new Error(`Required frontend file is missing: ${relativePath}`);
  assertEqual(file.sha256, expectedSha256, `${relativePath} SHA-256`);
  assertEqual(file.size, expectedSize, `${relativePath} size`);
}

function assertEqual(actual, expectedValue, label) {
  if (actual !== expectedValue) {
    throw new Error(`${label} mismatch: expected ${expectedValue}, received ${actual}`);
  }
}

function digestSourceTree(entries) {
  const digest = createHash("sha256");
  for (const entry of [...entries].sort((a, b) => compareCodeUnits(a.relativePath, b.relativePath))) {
    digest.update(`${entry.relativePath}\0${entry.size}\0${entry.sha256}\n`);
  }
  return digest.digest("hex");
}

function compareCodeUnits(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function listFiles(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(path)));
    else if (entry.isFile()) files.push(path);
  }
  return files.sort(compareCodeUnits);
}

function toPosix(path) {
  return path.split("\\").join("/");
}

function isGeneratedPublicPath(relativePath) {
  return relativePath.startsWith("public/vendor/") || relativePath.startsWith("public/nodejs/");
}

function compareAssets(left, right) {
  const categoryDifference = categoryOrder.get(left.category) - categoryOrder.get(right.category);
  return categoryDifference || compareCodeUnits(left.relativePath, right.relativePath);
}

function groupBy(entries, keySelector) {
  const groups = new Map();
  for (const entry of entries) {
    const key = keySelector(entry);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return groups;
}

function countBy(entries, keySelector) {
  const counts = new Map();
  for (const entry of entries) {
    const key = keySelector(entry);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function formatCounts(counts) {
  return Object.entries(counts)
    .sort(([left], [right]) => left.localeCompare(right, "zh-CN"))
    .map(([name, count]) => `${name}=${count}`)
    .join(", ");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeCsv(columns, records) {
  const lines = [columns.map(escapeCsv).join(",")];
  for (const record of records) {
    lines.push(columns.map((column) => escapeCsv(record[column] ?? "")).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function escapeCsv(value) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
