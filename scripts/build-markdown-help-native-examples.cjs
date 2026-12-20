const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const repoRoot = path.resolve(__dirname, "..");
const capturePath = path.join(repoRoot, "artifacts", "ts6-markdown-native-examples.json");
const modulePath = path.join(repoRoot, "public", "markdown-help-native-examples.js");
const markdownModulePath = path.join(repoRoot, "public", "js", "markdown-help.js");

function assertTrustedNativeMarkup(html, title) {
  const unsafe = [
    /<\s*(?:script|iframe|object|embed|form)\b/i,
    /\bon[a-z]+\s*=/i,
    /(?:href|src)\s*=\s*["']\s*javascript:/i,
  ];
  if (unsafe.some(pattern => pattern.test(html))) {
    throw new Error(`Native Markdown example contains unsafe markup: ${title}`);
  }
}

(async () => {
  const { MARKDOWN_HELP_SYNTAX_IDS } = await import(pathToFileURL(markdownModulePath).href);
  const capture = JSON.parse(await fs.readFile(capturePath, "utf8"));
  if (capture.examples.length !== MARKDOWN_HELP_SYNTAX_IDS.length) {
    throw new Error(
      `Expected ${MARKDOWN_HELP_SYNTAX_IDS.length} examples, found ${capture.examples.length}`,
    );
  }

  const examples = Object.fromEntries(
    MARKDOWN_HELP_SYNTAX_IDS.map((syntaxId, index) => {
      const example = capture.examples[index];
      assertTrustedNativeMarkup(example.html, example.title);
      return [syntaxId, example.html];
    }),
  );

  const source = [
    "// Generated from the locally installed TeamSpeak 6 client UI.",
    "// Source: artifacts/ts6-markdown-native-examples.json",
    "export const NATIVE_MARKDOWN_HELP_EXAMPLES = Object.freeze({",
    "  zh: Object.freeze(" + JSON.stringify(examples, null, 2) + "),",
    "});",
    "",
    "export function nativeMarkdownHelpExample(language, syntaxId) {",
    "  const normalizedLanguage = String(language || \"\").toLowerCase().startsWith(\"zh\") ? \"zh\" : \"en\";",
    "  return NATIVE_MARKDOWN_HELP_EXAMPLES[normalizedLanguage]?.[syntaxId] || \"\";",
    "}",
    "",
  ].join("\n");

  await fs.writeFile(modulePath, source);
  console.log(JSON.stringify({
    modulePath,
    count: Object.keys(examples).length,
    bytes: Buffer.byteLength(source),
  }, null, 2));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
