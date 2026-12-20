import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const sourcePath = resolve(
  process.argv[2] ||
    "E:/Workspace/.cache/ts6-msi-extract-20261205/TeamSpeak/html/client_ui/main.analysis.js",
);
const outputPath = resolve(
  process.argv[3] ||
    "public/changelog-native.json",
);

function extractEntriesArray(source) {
  const marker = "this.entries = [";
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) throw new Error("Unable to locate the native changelog");

  const start = markerIndex + marker.length - 1;
  let depth = 0;
  let quote = "";
  let escaped = false;
  let templateExpressionDepth = 0;

  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (quote === "`" && character === "$" && source[index + 1] === "{") {
        templateExpressionDepth += 1;
        index += 1;
      } else if (quote === "`" && character === "}" && templateExpressionDepth > 0) {
        templateExpressionDepth -= 1;
      } else if (character === quote && templateExpressionDepth === 0) {
        quote = "";
      }
      continue;
    }

    if (character === "'" || character === '"' || character === "`") {
      quote = character;
      continue;
    }
    if (character === "[") depth += 1;
    if (character === "]") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error("Unable to find the end of the native changelog");
}

const source = await readFile(sourcePath, "utf8");
const arraySource = extractEntriesArray(source);
const eventTypes = Object.freeze({
  NEW_FEATURES: 0,
  FIXES: 1,
  IMPROVEMENTS: 2,
  CHANGES: 3,
  REMOVED: 4,
  KNOWN_ISSUES: 5,
  PLAIN_TEXT: 6,
  STREAMING: 7,
});
const styleNames = Object.fromEntries(
  Object.entries(eventTypes).map(([name, value]) => [value, name]),
);
const entries = Function("nt", "tt", `"use strict"; return ${arraySource};`)(
  styleNames,
  eventTypes,
);

if (!Array.isArray(entries) || entries.length < 90) {
  throw new Error(`Unexpected changelog entry count: ${entries?.length}`);
}

const payload = {
  source: "teamspeak-client.msi main.analysis.js native changelog",
  extractedFrom: sourcePath.replaceAll("\\", "/"),
  entries,
};
await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(`Wrote ${entries.length} native changelog entries to ${outputPath}`);
