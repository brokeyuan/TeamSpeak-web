const SPACER_PATTERN = /^\[([^\]]*)spacer[^\]]*\](.*)$/;

const SPACER_ALIGNMENT_CLASSES = Object.freeze({
  c: "centered",
  l: "left",
  r: "right",
  "*": "repeat",
});

const SPACER_LINE_CLASSES = Object.freeze({
  "": "none",
  "---": "dash-line",
  "...": "dot-line",
  "-.-": "dash-dot-line",
  "___": "solid-line",
  "-..": "dash-dot-dot-line",
});

const NO_TEXT_SPACERS = new Set(Object.keys(SPACER_LINE_CLASSES));

function previewInitials(nickname) {
  const words = nickname.split(/[\s_.,+=~-]/);
  if (words.length === 1) {
    const capitals = nickname.match(/[A-Z]/g);
    if (capitals?.length > 1) return capitals[0] + capitals.at(-1);
  }
  const last = words.length > 1 ? words.at(-1).charAt(0) : "";
  return (words[0].charAt(0) + last).toUpperCase();
}

// The client seeds its xmur3 / sfc32 color sequence with the UID and live client ID.
function previewColorSequence(key) {
  let seed = 1779033703 ^ key.length;
  for (let index = 0; index < key.length; index++) {
    seed = Math.imul(seed ^ key.charCodeAt(index), 3432918353);
    seed = (seed << 13) | (seed >>> 19);
  }
  seed = Math.imul(seed ^ (seed >>> 16), 2246822507);
  seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
  let counter = seed ^ (seed >>> 16);
  let a = 3178312775;
  let b = 2580924412;
  let c = 3695555999;
  return () => {
    const result = (a + b + ++counter) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + result) | 0;
    return result / 4294967296;
  };
}

export function channelPreviewFallback(member) {
  const random = previewColorSequence(String(member.uid ?? "") + member.id);
  const lightness = 45 + 50 * random();
  const saturation = 15 + 80 * random();
  const hue = 360 * random();
  return {
    initials: previewInitials(String(member.nickname ?? "")),
    background: `hsl(${hue},${saturation}%,${lightness}%)`,
    inverted: lightness > 65,
  };
}

export function channelTreeIndent(treeIndent) {
  const depth = Math.max(0, Math.trunc(Number(treeIndent) || 0));
  const capped = Math.min(depth, 4);
  return `calc(${capped} * var(--tsv-padding-h-small)`
    + ` + ${depth - capped} * var(--tsv-padding-h-minimal))`;
}

export function channelTreeInverseIndent(treeIndent) {
  const depth = Math.max(0, Math.trunc(Number(treeIndent) || 0));
  const capped = Math.min(depth, 4);
  return `calc(-1 * ${capped} * var(--tsv-padding-h-small)`
    + ` + ${depth - capped} * var(--tsv-padding-h-minimal))`;
}

export function channelTreeIndentPixels(treeIndent, small, minimal) {
  const depth = Math.max(0, Math.trunc(Number(treeIndent) || 0));
  const capped = Math.min(depth, 4);
  return capped * Number(small) + (depth - capped) * Number(minimal);
}

export function parseChannelSpacer(name) {
  const match = String(name ?? "").match(SPACER_PATTERN);
  if (!match) return null;
  const alignment = match[1];
  const text = match[2];
  const displayClasses = ["ts-server-tree-item-text"];
  const alignmentClass = SPACER_ALIGNMENT_CLASSES[alignment];
  if (alignmentClass) displayClasses.push(alignmentClass);
  const lineClass = SPACER_LINE_CLASSES[text] ?? "";
  if (lineClass) {
    displayClasses.push(lineClass, "line");
  }
  const isRepeat = alignment.startsWith("*");
  return {
    alignment,
    text,
    isRepeat,
    // The native client expands repeat-spacer text to 64 copies before
    // checking for an empty line, so only an empty repeat spacer has no text.
    isNoText: isRepeat ? text.length === 0 : NO_TEXT_SPACERS.has(text),
    displayClasses,
    lineClass,
  };
}

export function repeatSpacerCount(containerWidth, repeatedTextWidth, currentCount = 64) {
  const width = Number(containerWidth);
  const textWidth = Number(repeatedTextWidth);
  const count = Math.max(1, Math.trunc(Number(currentCount) || 64));
  if (!(width > 0) || !(textWidth > 0)) return count;
  const unitWidth = textWidth / count;
  return Math.min(1000, Math.ceil(width / unitWidth));
}

export function browserChannelBannerUrl(value, { animated = false } = {}) {
  const source = String(value ?? "").trim();
  if (!source) return "";
  try {
    const url = new URL(source);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (!animated) url.searchParams.set("ts-frame", "1");
    return url.href;
  } catch {
    return "";
  }
}

export function channelAvatarSources(value) {
  const paused = String(value ?? "").trim();
  if (!paused) return { paused: "", animated: "" };

  if (paused.endsWith("_first_frame")) {
    return {
      paused,
      animated: paused.slice(0, -"_first_frame".length),
    };
  }
  if (paused.endsWith("?ts-frame=1")) {
    return {
      paused,
      animated: paused.slice(0, -"?ts-frame=1".length),
    };
  }
  return { paused, animated: "" };
}
