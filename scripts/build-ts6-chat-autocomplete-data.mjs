import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "..");
const defaultClientUi = path.resolve(
  repositoryRoot,
  "..",
  "..",
  "..",
  ".cache",
  "ts6-msi-extract-20261205",
  "TeamSpeak",
  "html",
  "client_ui",
);

const clientUi = path.resolve(process.argv[2] || defaultClientUi);
const sourcePath = path.join(clientUi, "main.analysis.js");
const iconDirectory = path.join(clientUi, "images", "icons");
const outputPath = path.join(repositoryRoot, "public", "chat-native-autocomplete.json");
const source = await readFile(sourcePath, "utf8");

function findClosingBracket(text, start) {
  let depth = 0;
  let quote = "";
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === quote) quote = "";
      continue;
    }
    if (character === "\"" || character === "'" || character === "`") {
      quote = character;
      continue;
    }
    if (character === "[") depth += 1;
    else if (character === "]") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  throw new Error("Could not find the end of the native slash-command catalog");
}

const catalogMarker = /ge\s*=\s*"\$\{cursor\}"\s*,\s*fe\s*=\s*\[/.exec(source);
if (!catalogMarker) {
  throw new Error("Could not find the native slash-command catalog");
}
const arrayStart = catalogMarker.index + catalogMarker[0].lastIndexOf("[");
const arrayEnd = findClosingBracket(source, arrayStart);
const arrayExpression = source.slice(arrayStart, arrayEnd + 1);

const iconProxy = new Proxy({}, {
  get(_target, property) {
    return `icon:${String(property)}`;
  },
});
const sandbox = {
  ge: "${cursor}",
  re: { NY: iconProxy },
  r(text) {
    return () => {
      const placeholder = "${cursor}";
      const caretOffset = text.indexOf(placeholder);
      return {
        text: text.replace(placeholder, ""),
        caretOffset: caretOffset < 0 ? text.length : caretOffset,
      };
    };
  },
};
const nativeCommands = vm.runInNewContext(`(${arrayExpression})`, sandbox, {
  filename: sourcePath,
});

function nativeIconResource(iconKey) {
  if (!iconKey?.startsWith("icon:")) return null;
  const enumName = iconKey.slice("icon:".length);
  const enumMatch = new RegExp(`e3\\.${enumName}\\s*=\\s*"([^"]+)"`).exec(source);
  if (!enumMatch) {
    throw new Error(`Could not resolve the native icon enum ${enumName}`);
  }
  const nativeName = enumMatch[1];
  const separator = nativeName.indexOf("-");
  const fileName = separator < 0
    ? `${nativeName}.svg`
    : `${nativeName.slice(0, separator)}_${nativeName.slice(separator + 1)}.svg`;
  return { fileName };
}

const nativeIconFiles = new Map();
for (const command of nativeCommands) {
  const resource = nativeIconResource(command.iconKey);
  if (resource) nativeIconFiles.set(resource.fileName, resource);
}
for (const resource of nativeIconFiles.values()) {
  resource.markup = (await readFile(path.join(iconDirectory, resource.fileName), "utf8"))
    .trim();
}

const locales = {};
for (const language of ["en", "zh_Hans"]) {
  locales[language] = JSON.parse(
    await readFile(path.join(clientUi, "locales", `${language}.json`), "utf8"),
  );
}

function localized(locale, key) {
  return locale[key] || key;
}

const commands = nativeCommands.map((command) => {
  const insertion = command.buildInsert();
  const icon = nativeIconResource(command.iconKey);
  return {
    id: command.id,
    kind: command.kind,
    keywords: command.keywords ?? [],
    iconKey: command.iconKey ?? null,
    icon: icon
      ? {
          file: icon.fileName,
          markup: nativeIconFiles.get(icon.fileName).markup,
        }
      : null,
    toolbar: command.toolbar ?? null,
    insertion,
    label: {
      en: localized(locales.en, command.labelKey),
      zh: localized(locales.zh_Hans, command.labelKey),
    },
    description: {
      en: localized(locales.en, command.descriptionKey),
      zh: localized(locales.zh_Hans, command.descriptionKey),
    },
  };
});

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(
  outputPath,
  `${JSON.stringify({
    source: "TeamSpeak 6 client_ui/main.analysis.js slash-command registry",
    commands,
  }, null, 2)}\n`,
  "utf8",
);

console.log(JSON.stringify({
  outputPath,
  commandCount: commands.length,
  iconCount: nativeIconFiles.size,
}));
