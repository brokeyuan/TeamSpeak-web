import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  browserChannelBannerUrl,
  channelAvatarSources,
  channelPreviewFallback,
  channelTreeIndent,
  channelTreeIndentPixels,
  parseChannelSpacer,
  repeatSpacerCount,
} from "../public/js/tree-channel-presentation.js";

const mainSource = await readFile(new URL("../public/js/main.js", import.meta.url), "utf8");
const teamspeakCss = await readFile(new URL("../public/css/teamspeak.css", import.meta.url), "utf8");

test("collapsed channel initials and colors match the native UID and client ID sequence", () => {
  assert.deepEqual(channelPreviewFallback({ uid: "alpha", id: 31, nickname: "TeamSpeakSix" }), {
    initials: "TS",
    background: "hsl(21.859173579141498,57.89134815335274%,71.656354079023%)",
    inverted: true,
  });
  assert.deepEqual(channelPreviewFallback({ uid: "alpha", id: 5, nickname: "原 版" }), {
    initials: "原版",
    background: "hsl(284.05274220742285,39.71787190064788%,60.29793142108247%)",
    inverted: false,
  });
  for (const [nickname, expected] of [["john-doe.smith", "JS"], ["A_B", "AB"], ["北京服", "北"], ["foo", "F"]]) {
    assert.equal(channelPreviewFallback({ uid: "alpha", id: 5, nickname }).initials, expected);
  }
});

function cssRule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = teamspeakCss.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  assert.ok(match, `missing CSS rule: ${selector}`);
  return match[1];
}

test("uses the native capped channel-tree indentation formula", () => {
  assert.equal(
    channelTreeIndent(0),
    "calc(0 * var(--tsv-padding-h-small) + 0 * var(--tsv-padding-h-minimal))",
  );
  assert.equal(
    channelTreeIndent(5),
    "calc(4 * var(--tsv-padding-h-small) + 1 * var(--tsv-padding-h-minimal))",
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map(depth => channelTreeIndentPixels(depth, 10, 5)),
    [0, 10, 20, 30, 40, 45, 50],
  );
});

test("parses all native spacer alignment and line classes", () => {
  assert.deepEqual(parseChannelSpacer("[cspacer]---"), {
    alignment: "c",
    text: "---",
    isRepeat: false,
    isNoText: true,
    displayClasses: ["ts-server-tree-item-text", "centered", "dash-line", "line"],
    lineClass: "dash-line",
  });
  for (const [name, lineClass] of [
    ["[rspacer]...", "dot-line"],
    ["[lspacer]-.-", "dash-dot-line"],
    ["[spacer]-..", "dash-dot-dot-line"],
    ["[spacer]", "none"],
  ]) {
    const spacer = parseChannelSpacer(name);
    assert.equal(spacer.isNoText, true, name);
    assert.equal(spacer.lineClass, lineClass, name);
  }
  assert.deepEqual(parseChannelSpacer("[*spacer]___"), {
    alignment: "*",
    text: "___",
    isRepeat: true,
    isNoText: false,
    displayClasses: ["ts-server-tree-item-text", "repeat", "solid-line", "line"],
    lineClass: "solid-line",
  });
  assert.deepEqual(parseChannelSpacer("[**spacer]abc"), {
    alignment: "**",
    text: "abc",
    isRepeat: true,
    isNoText: false,
    displayClasses: ["ts-server-tree-item-text"],
    lineClass: "",
  });
  assert.equal(parseChannelSpacer("[*spacer]").isNoText, true);
  assert.equal(parseChannelSpacer("[spacer]Section").lineClass, "");
  assert.equal(parseChannelSpacer("[spacer]Section").isNoText, false);
  assert.deepEqual(
    parseChannelSpacer("[spacer]Section").displayClasses,
    ["ts-server-tree-item-text"],
  );
  assert.equal(parseChannelSpacer("Normal channel"), null);
});

test("repeats spacer text from its measured unit width", () => {
  assert.equal(repeatSpacerCount(250, 320, 64), 50);
  assert.equal(repeatSpacerCount(0, 320, 64), 64);
  assert.equal(repeatSpacerCount(250, 0, 64), 64);
  assert.equal(repeatSpacerCount(5000, 64, 64), 1000);
});

test("renders the native spacer node hierarchy and preserves only free text whitespace", () => {
  assert.match(
    mainSource,
    /node\.className = "ts-server-tree-item-node";/,
  );
  assert.match(
    mainSource,
    /content\.className = "ts-server-tree-item-node-content channel";/,
  );
  assert.match(
    mainSource,
    /spacerText\.className = \[\s*"ts-server-tree-channel-info",\s*"tsv-tree-preserve-spaces",\s*\.\.\.displayClasses,/s,
  );
  assert.match(
    mainSource,
    /if \(spacer\.isNoText\) \{[\s\S]*?content\.append\(spacerText\);[\s\S]*?\} else \{/,
  );
});

test("renders every channel through the native node and node-content hierarchy", () => {
  assert.match(
    mainSource,
    /node = document\.createElement\("div"\);\s*node\.className = "ts-server-tree-item-node";/s,
  );
  assert.match(
    mainSource,
    /content = document\.createElement\("div"\);\s*content\.className = "ts-server-tree-item-node-content channel";/s,
  );
  assert.match(mainSource, /node\.append\(content\);\s*item\.append\(node\);/);
  assert.match(mainSource, /item\.style\.paddingLeft = channelTreeIndent\(treeIndent\);/);
  assert.match(mainSource, /flexGrow\.className = "tsv-flex-grow";/);
  assert.match(mainSource, /accessory\.className = "tsv-item-accessory";/);
  assert.match(
    mainSource,
    /fold = document\.createElement\("div"\);\s*fold\.className = "ts-expander ts-collapse-control";/s,
  );
  assert.match(
    mainSource,
    /class="tsv-icon ts-expander-chevron tsv-icon-item-expand"/s,
  );
  assert.match(mainSource, /name="item-expand"/);
  assert.match(mainSource, /M7\.5 9L10\.9059 12\.8925/);
  assert.doesNotMatch(mainSource, /fold\.setAttribute\("aria-expanded"/);
  assert.match(
    mainSource,
    /accessory\.append\(fold\);\s*\} else \{[^}]+accessory\.append\(spacing\);\s*\}\s*content\.append\(accessory\);/s,
  );
  assert.match(
    mainSource,
    /const dragImageNode = item\.querySelector\(\s*":scope > \.ts-server-tree-item-node > \.ts-server-tree-item-node-content",\s*\) \|\| item;/s,
  );
  assert.doesNotMatch(
    mainSource.slice(
      mainSource.indexOf("function buildChannelTree()"),
      mainSource.indexOf("function syncLocalRecordingStatus"),
    ),
    /(?:item\.setAttribute\("role"|item\.tabIndex\s*=\s*\d|row\.style\.paddingLeft)/,
  );
});

test("locks the native accessory and expander computed geometry contract", () => {
  const accessory = cssRule(".tree-row .channel-item .tsv-item-accessory");
  const expander = cssRule(".tree-row .ts-expander");
  const chevron = cssRule(".tree-row .ts-expander-chevron");

  assert.match(accessory, /display:\s*flex;/);
  assert.match(accessory, /align-items:\s*center;/);
  assert.match(expander, /min-width:\s*22px;/);
  assert.match(expander, /min-height:\s*16px;/);
  assert.match(expander, /margin:\s*4px 5px 4px 0;/);
  assert.match(expander, /padding-right:\s*var\(--tsv-icon-size\);/);
  assert.match(expander, /box-sizing:\s*border-box;/);
  assert.match(chevron, /width:\s*22px;/);
  assert.match(chevron, /height:\s*22px;/);
  assert.match(chevron, /min-width:\s*22px;/);
  assert.match(chevron, /min-height:\s*22px;/);

  const minWidth = Number(expander.match(/min-width:\s*(\d+)px;/)?.[1]);
  const minHeight = Number(expander.match(/min-height:\s*(\d+)px;/)?.[1]);
  const margin = expander
    .match(/margin:\s*(\d+)px (\d+)px (\d+)px (\d+);/)
    ?.slice(1)
    .map(Number);
  assert.deepEqual(margin, [4, 5, 4, 0]);
  assert.equal(minWidth + margin[1] + margin[3], 27);
  assert.equal(minHeight + margin[0] + margin[2], 24);
});

test("uses lazy animated banners, content-keyed failures, and translucent fallback highlights", () => {
  assert.match(mainSource, /const bannerIndent = channelTreeIndent\(treeIndent\);/);
  assert.match(
    mainSource,
    /class="ts-server-tree-item-background-image loading"[\s\S]{0,220}style="--margin-left:\$\{bannerIndent\}"/,
  );
  assert.match(
    mainSource,
    /class="tsv-item-highlight-extra translucent"[^`]*style="margin-left:\$\{bannerIndent\}"/s,
  );
  assert.doesNotMatch(mainSource, /data-full-banner/);
  assert.match(
    mainSource,
    /const animatedLayer = document\.createElement\("div"\);\s*animatedLayer\.className = "ts-server-tree-item-background-image-full";/s,
  );
  assert.match(
    mainSource,
    /item\.addEventListener\("mouseenter", \(\) => \{\s*showAnimatedTreeChannelBanner\(item, bannerSource\);/s,
  );
  assert.match(
    mainSource,
    /return `\$\{item\.dataset\.cid\}\\u0000\$\{source\}`;/,
  );
  assert.match(
    mainSource,
    /failedTreeChannelBannerSources\.add\(failureKey\);/,
  );
  assert.match(
    mainSource,
    /highlight\.className = "tsv-item-highlight translucent";/,
  );
  assert.match(
    mainSource,
    /fallback\.className = "ts-server-tree-item-background-no-image";/,
  );
  assert.match(
    mainSource,
    /hasBanner\s*\?\s*`<div class="tsv-item-highlight-extra translucent"[^`]+`\s*:\s*`<div class="tsv-item-highlight/s,
  );
  assert.match(mainSource, /spacer\?\.isNoText\s*\? ""\s*: `<div class="ts-server-tree-item-background-image-blur/s);
  assert.doesNotMatch(teamspeakCss, /(?:-webkit-)?mask-repeat:\s*repeat-x/);
});

test("gives spacers selection, drag image, menu, middle-click, file-drop, and repeat measurement paths", () => {
  assert.match(
    mainSource,
    /function handleChannelRowClick[\s\S]*?if \(treeSelection\.click\(event, "c:" \+ cid\)\) \{[\s\S]*?handleChannelRowClick\(event, ch\.id, !spacer, lastPointerType\);/,
  );
  assert.match(mainSource, /workspaceActions\.bindFileTreeDrop\(row, item, ch\);/);
  assert.match(mainSource, /bindWorkspaceMenu\(item, event => workspaceActions\.channel\(event, ch\)\);/);
  assert.match(
    mainSource,
    /item\.addEventListener\("mousedown", event => \{\s*if \(event\.button !== 1 \|\| event\.ctrlKey \|\| event\.shiftKey \|\| event\.altKey \|\| event\.metaKey\) return;/s,
  );
  assert.match(
    mainSource,
    /querySelector\("\.ts-server-tree-channel-info\.repeat > span"\)/,
  );
  assert.match(
    mainSource,
    /repeatSpacerCount\(el\.channelTree\.clientWidth, measuredWidth, currentCount\)/,
  );
});

test("adds the native still-frame parameter and omits it for animation", () => {
  assert.equal(
    browserChannelBannerUrl("https://example.com/banner.gif?token=a%2Fb"),
    "https://example.com/banner.gif?token=a%2Fb&ts-frame=1",
  );
  assert.equal(
    browserChannelBannerUrl("https://example.com/banner.gif?token=a%2Fb", { animated: true }),
    "https://example.com/banner.gif?token=a%2Fb",
  );
  assert.equal(browserChannelBannerUrl("ts3image://banner.png"), "");
});

test("splits the native paused and animated channel avatar sources", () => {
  assert.deepEqual(
    channelAvatarSources("https://example.com/avatar.webp?ts-frame=1"),
    {
      paused: "https://example.com/avatar.webp?ts-frame=1",
      animated: "https://example.com/avatar.webp",
    },
  );
  assert.deepEqual(
    channelAvatarSources("https://example.com/avatar.webp_first_frame"),
    {
      paused: "https://example.com/avatar.webp_first_frame",
      animated: "https://example.com/avatar.webp",
    },
  );
  assert.deepEqual(
    channelAvatarSources("https://example.com/avatar.webp"),
    {
      paused: "https://example.com/avatar.webp",
      animated: "",
    },
  );
  assert.deepEqual(channelAvatarSources(""), { paused: "", animated: "" });
});
