import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const [html, css, clientShellCss, directoryCss, regionGateScript, mainSource,
  treeMemberSource, groupRasterSource, nativeTitleSource, nativeTextSource, serverIndexSource,
  headingPatchSource, statusPatchSource, highlightCapsSource, sidebarStripSource,
  directorySource, serverBookmarkSource, contactSource] = await Promise.all([
  readFile(path.join(repositoryRoot, "public/index.html"), "utf8"),
  readFile(path.join(repositoryRoot, "public/css/teamspeak.css"), "utf8"),
  readFile(path.join(repositoryRoot, "public/css/client-shell.css"), "utf8"),
  readFile(path.join(repositoryRoot, "public/css/directory.css"), "utf8"),
  readFile(path.join(repositoryRoot, "scripts/f07-region-gates.py"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/main.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/tree-member-appearance.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/tree-group-icon-raster.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/native-title.js"), "utf8"),
  readFile(path.join(repositoryRoot, "server/src/native-text.ts"), "utf8"),
  readFile(path.join(repositoryRoot, "server/src/index.ts"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/server-heading-icons-patch.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/tree-member-status-patch.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/tree-member-highlight-caps.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/sidebar-native-strip.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/directory.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/directory-server-bookmarks.js"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/directory-contacts.js"), "utf8"),
]);

function extractDiv(source, startIndex) {
  assert.ok(startIndex >= 0, "expected a div start index");
  const divToken = /<\/?div\b[^>]*>/g;
  divToken.lastIndex = startIndex;
  let depth = 0;
  let match;
  while ((match = divToken.exec(source))) {
    if (match[0].startsWith("</")) {
      depth -= 1;
    } else {
      depth += 1;
    }
    if (depth === 0) {
      const end = divToken.lastIndex;
      return { markup: source.slice(startIndex, end), end };
    }
  }
  assert.fail("unclosed div in fixture");
}

function divWithId(source, id) {
  const opening = new RegExp(`<div\\s+id="${id}"[^>]*>`).exec(source);
  assert.ok(opening, `missing div#${id}`);
  return extractDiv(source, opening.index);
}

function classTokens(markup) {
  const opening = /^<div\b[^>]*>/.exec(markup)?.[0] || "";
  return new Set(
    (/\bclass="([^"]+)"/.exec(opening)?.[1] || "")
      .split(/\s+/)
      .filter(Boolean),
  );
}

test("central toolbar uses the native Away group and input/output group", () => {
  const opening = /<div class="[^"]*\btsv-central-toolbar\b[^"]*"[^>]*role="toolbar"[^>]*>/.exec(html);
  assert.ok(opening, "central toolbar root is missing");
  const classValues = /\bclass="([^"]+)"/.exec(opening[0])?.[1]
    .split(/\s+/)
    .filter(Boolean) || [];
  assert.equal(
    new Set(classValues).size,
    classValues.length,
    "central toolbar must not repeat the same utility class",
  );
  const central = extractDiv(html, opening.index);
  assert.match(central.markup, /Single-server current isolation/);

  const firstGroupOpening = /<div class="[^"]*\btsv-tool-buttons\b[^"]*" data-toolbar-scope="current">/.exec(central.markup);
  assert.ok(firstGroupOpening, "Away tool-button group is missing");
  const firstGroup = extractDiv(central.markup, firstGroupOpening.index);
  assert.match(firstGroup.markup, /id="away-btn"/);
  assert.doesNotMatch(firstGroup.markup, /id="(?:mic|output)-btn"/);

  const secondGroupOpening = /<div class="[^"]*\btsv-tool-buttons\b[^"]*\btsv-central-toolbar-buttons\b[^"]*" data-toolbar-scope="current">/.exec(central.markup);
  assert.ok(secondGroupOpening, "input/output group is missing");
  assert.ok(secondGroupOpening.index > firstGroup.end, "input/output group must follow the Away group");
  const secondGroup = extractDiv(central.markup, secondGroupOpening.index);
  assert.doesNotMatch(secondGroup.markup, /id="away-btn"/);
  const micIndex = secondGroup.markup.indexOf('id="mic-btn"');
  const outputIndex = secondGroup.markup.indexOf('id="output-btn"');
  assert.ok(micIndex >= 0 && outputIndex > micIndex, "input must precede output");

  assert.equal((html.match(/data-toolbar-scope="current"/g) || []).length, 2);
  assert.doesNotMatch(html, /data-toolbar-scope="(?:global|exceptCurrent)"/);
});

test("audio volume and whisper entries remain outside the native toolbar", () => {
  const opening = /<div class="[^"]*\btsv-central-toolbar\b[^"]*"[^>]*role="toolbar"[^>]*>/.exec(html);
  assert.ok(opening, "central toolbar root is missing");
  const central = extractDiv(html, opening.index);
  const audioPop = html.indexOf('<details class="audio-pop"');
  const whisperButton = html.indexOf('id="whisper-lists-btn"');
  assert.ok(audioPop > central.end, "audio popover must not sit inside the central toolbar");
  assert.ok(whisperButton > central.end, "whisper lists must not sit inside the central toolbar");
});

test("native tool buttons use the exact TS6 child hierarchy", () => {
  const expectedChildren = new Map([
    ["away-btn", ["tsv-tool-button-icon-container", "tsv-tool-button-context-menu-toggle"]],
    ["mic-btn", ["tsv-tool-button-icon-container"]],
    ["output-btn", ["tsv-tool-button-icon-container", "tsv-tool-button-context-menu-toggle"]],
  ]);

  for (const [id, children] of expectedChildren) {
    const button = divWithId(html, id);
    const classes = classTokens(button.markup);
    for (const className of ["tsv-tool-button", "tsv-bar-item", "tsv-item-action", "tsv-action"]) {
      assert.ok(classes.has(className), `${id} is missing ${className}`);
    }
    const childClasses = Array.from(
      button.markup.matchAll(/<div class="([^"]+)"/g),
      match => match[1].split(/\s+/)[0],
    );
    assert.deepEqual(childClasses, children, `${id} has the wrong native child hierarchy`);
    assert.doesNotMatch(button.markup, /tsv-tool-button-title|tsv-badge-count/);
    assert.doesNotMatch(button.markup, /\stitle=/);
    assert.match(
      button.markup,
      /class="[^"]*\btsv-icon-no-animation\b[^"]*"/,
      `${id} main icon must not animate`,
    );
    if (children.includes("tsv-tool-button-context-menu-toggle")) {
      assert.match(
        button.markup,
        /class="[^"]*\btsv-tool-button__expander-icon\b[^"]*"/,
        `${id} expander is missing the native icon class`,
      );
    }
  }
});

test("central toolbar CSS follows the native 44px bar and control geometry", () => {
  assert.match(
    css,
    /\.tsv-central-toolbar\s*\{[\s\S]*?gap:\s*0;[\s\S]*?height:\s*44px;[\s\S]*?\}/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar > \.tsv-tool-buttons:first-child\s*\{[\s\S]*?padding:\s*0 5px 0 0;[\s\S]*?\}/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar \.tsv-central-toolbar-buttons\s*\{[\s\S]*?padding:\s*0 5px 0 10px;[\s\S]*?\}/,
  );
  assert.doesNotMatch(
    css,
    /\.tsv-central-toolbar \.tsv-central-toolbar-buttons\s*\{[^}]*isolation\s*:/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar \.tsv-central-toolbar-buttons::before\s*\{[\s\S]*?border-radius:\s*var\(--tsv-border-radius-pill, 100px\);[\s\S]*?content:\s*"";[\s\S]*?\}/,
  );
  assert.doesNotMatch(
    css,
    /\.tsv-central-toolbar \.tsv-central-toolbar-buttons::before\s*\{[^}]*z-index\s*:/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar #away-btn\s*\{[\s\S]*?padding-left:\s*10px;[\s\S]*?\}/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar #mic-btn\s*\{[\s\S]*?padding-right:\s*10px;[\s\S]*?\}/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar \.tsv-tool-button-icon-container \.ui-icon\s*\{[\s\S]*?width:\s*22px;[\s\S]*?height:\s*22px;/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar \.tsv-tool-button-icon-container \.ui-icon\s*\{[\s\S]*?display:\s*block;[\s\S]*?flex:\s*none;/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar \.tsv-tool-button-icon-container \.ui-icon\s*\{[\s\S]*?overflow:\s*hidden;[\s\S]*?clip-rule:\s*evenodd;[\s\S]*?fill-rule:\s*evenodd;[\s\S]*?shape-rendering:\s*geometricPrecision;[\s\S]*?stroke-linejoin:\s*round;[\s\S]*?stroke-miterlimit:\s*2;/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar \.tsv-tool-button-context-menu-toggle\s*\{[\s\S]*?width:\s*16px;[\s\S]*?height:\s*26px;/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar \.tsv-tool-button-context-menu-toggle \.ui-icon\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?left:\s*0;[\s\S]*?bottom:\s*0;/,
  );
  assert.match(
    css,
    /\.tsv-central-toolbar\s+\.tsv-central-toolbar-buttons\s+> \.tsv-tool-button:not\(:last-child\)::after\s*\{[\s\S]*?right:\s*calc\(0\.5 \* var\(--tsv-padding-h-small\) - 1px\);[\s\S]*?width:\s*1px;[\s\S]*?height:\s*calc\(100% - 2 \* var\(--tsv-padding-v-minimal\)\);[\s\S]*?margin:\s*var\(--tsv-padding-v-minimal\) 0;[\s\S]*?background:\s*var\(--strong-bg, var\(--tsv-contrast-bg\)\);/,
  );
  assert.match(css, /\.tsv-central-toolbar \.tsv-tool-button\.active/);
  assert.match(css, /\.tsv-central-toolbar \.tsv-tool-button\.hardware-muted/);
  assert.match(css, /tsv-is-visually-disabled/);
});

test("input click toggles mute without cycling PTT modes", () => {
  assert.match(
    mainSource,
    /setMicMode\(value \? "muted" : lastAudibleMicMode, persist\)/,
  );
  const micClick = mainSource.match(
    /el\.micBtn\.addEventListener\("click",[\s\S]*?\n\}\);/,
  )?.[0];
  assert.ok(micClick, "microphone click handler is missing");
  assert.match(micClick, /serverSessions\.toolbar\("microphone", !muted, event\)/);
  assert.doesNotMatch(mainSource, /MIC_MODES\[\(currentIndex \+ 1\) % MIC_MODES\.length\]/);
});

test("active follows TS6 Away and non-hardware-muted states", () => {
  assert.match(mainSource, /active:\s*awayActive/);
  assert.match(mainSource, /active:\s*inputMuted && !inputHardwareMuted/);
  assert.match(mainSource, /active:\s*outputMuted && !outputHardwareMuted/);
  assert.doesNotMatch(mainSource, /held:\s*micMode === "ptt"/);
  assert.doesNotMatch(mainSource, /classList\.(?:add|toggle)\("held"/);
  assert.doesNotMatch(
    mainSource,
    /classList\.toggle\("active",\s*micMode === "open" \|\| \(micMode === "ptt" && pttHeld\)\)/,
  );
});

test("native tool state uses delayed custom tooltips instead of title attributes", () => {
  assert.match(mainSource, /const NATIVE_TOOLTIP_DELAY_MS = 500;/);
  assert.match(mainSource, /function ensureNativeToolTooltip\(\)/);
  assert.match(mainSource, /className = "ts-tooltip ts-center"/);
  assert.match(mainSource, /button\.removeAttribute\("title"\)/);
  assert.match(mainSource, /button\.dataset\.tsvTooltip = tooltip/);
  assert.match(mainSource, /button\.addEventListener\("pointerenter", open\)/);
  assert.match(mainSource, /button\.addEventListener\("pointerleave", hideNativeToolTooltip\)/);
  assert.match(mainSource, /button\.addEventListener\("pointerdown", hideNativeToolTooltip\)/);
  assert.match(css, /\.ts-tooltip\.ts-center\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?\}/);
});

test("native expanders maintain disabled and active state dynamically", () => {
  assert.match(mainSource, /function setNativeToolExpanderState\(/);
  assert.match(
    mainSource,
    /expander\.classList\.toggle\("tsv-is-visually-disabled", disabled === true\)/,
  );
  assert.match(mainSource, /expander\.classList\.toggle\("active", active === true\)/);
  assert.match(
    mainSource,
    /setNativeToolExpanderState\(el\.awayBtn,[\s\S]*?disabled:\s*!serverSessions\?\.connectedCount/,
  );
  assert.match(
    mainSource,
    /setNativeToolExpanderState\(el\.outputBtn,[\s\S]*?disabled:\s*!serverSessions\?\.multiple/,
  );
});

test("desktop central tools start after the sidebar instead of centering", () => {
  assert.match(
    clientShellCss,
    /#app #main-screen\.ts6-shell\[data-directory\][\s\S]*?--ts6-sidebar-width:\s*270px;[\s\S]*?--sidebar-width:\s*var\(--ts6-sidebar-width\);[\s\S]*?grid-template-columns:\s*var\(--ts6-sidebar-width\) minmax\(0, 1fr\);/,
  );
  assert.match(
    clientShellCss,
    /#app #main-screen > \.navbar\s*\{[\s\S]*?gap:\s*0;[\s\S]*?\}/,
  );
  assert.match(
    clientShellCss,
    /#app #main-screen > \.navbar \.session-tools\s*\{[\s\S]*?justify-self:\s*start;[\s\S]*?margin-inline-start:\s*52px;[\s\S]*?\}/,
  );
});

test("desktop shell keeps the native topbar run and sidebar search geometry", () => {
  assert.match(
    clientShellCss,
    /#app #main-screen > \.navbar \.audio-pop,\s*\n\s*#app #main-screen > \.navbar #whisper-lists-btn\s*\{\s*display:\s*none;\s*\}/,
  );
  assert.match(clientShellCss, /\.workspace-brand \.events-menu\s*\{\s*width:\s*42px;\s*\}/);
  assert.match(
    directoryCss,
    /\.directory-search\s*\{\s*flex:\s*0 0 26px;\s*min-height:\s*26px;\s*height:\s*26px;\s*margin:\s*32px 10px 5px;\s*\}/,
  );
  for (const region of [
    "\\(\"topbar\", 0, 0, 854, 44, 10\\.0, 8\\.0\\)",
    "\\(\"sidebar\", 0, 44, 270, 478, 30\\.0, 15\\.0\\)",
    "\\(\"tree\", 270, 44, 289, 423, 30\\.0, 15\\.0\\)",
    "\\(\"detailsBody\", 559, 119, 295, 403, 25\\.0, 12\\.0\\)",
    "\\(\"full\", 0, 0, 854, 522, 35\\.0, 18\\.0\\)",
  ]) {
    assert.match(regionGateScript, new RegExp(region));
  }
});

test("output button and speaker hotkey share one local mute action", () => {
  assert.match(
    mainSource,
    /function setOutputMuted\(muted\)\s*\{[\s\S]*?audio\.setOutputVolume\(outputMuted \? 0 : audioPreferences\.outputVolume\);[\s\S]*?renderBottomToolbar\(\);[\s\S]*?syncAudioClientState\(\);/,
  );
  assert.match(
    mainSource,
    /el\.outputBtn\.addEventListener\("click",[\s\S]*?serverSessions\.toolbar\("output", !playbackMuted\(\), event\)/,
  );
  assert.match(
    mainSource,
    /if \(actionId === "speaker"\)[\s\S]*?setOutputMuted\(true\);[\s\S]*?setOutputMuted\(false\);[\s\S]*?setOutputMuted\(!outputMuted\);/,
  );
});

test("Away click and hotkey modes use the authoritative client action", () => {
  assert.match(
    mainSource,
    /async function toggleAwayToolbar\(expectedAway[\s\S]*?workspaceActions\.toggleAway\(\)/,
  );
  assert.match(
    mainSource,
    /async function applyAwayHotkeyMode\(mode\)[\s\S]*?mode !== "setAway" && mode !== "setOnline"[\s\S]*?workspaceRequest\("setAway", undefined, \{ away \}, 5000\)/,
  );
  assert.match(
    mainSource,
    /if \(actionId === "away"\)\s*\{\s*void applyAwayHotkeyMode\(mode\);/,
  );
  assert.match(
    mainSource,
    /el\.awayBtn\.addEventListener\("click",[\s\S]*?serverSessions\.toolbar\("away", !currentSelfClient\(\)\?\.away, event, ""\)/,
  );
});

test("hardware availability drives both slash icons and hardware-muted", () => {
  assert.match(mainSource, /const availability = audio\.getClientStateAvailability\(\);/);
  assert.match(
    mainSource,
    /iconName:\s*inputMuted \|\| inputHardwareMuted \? "audio_input_muted" : "audio_input"/,
  );
  assert.match(
    mainSource,
    /iconName:\s*outputMuted \|\| outputHardwareMuted \? "audio_output_muted" : "audio_output"/,
  );
  assert.match(mainSource, /const inputHardwareMuted = !availability\.inputHardware;/);
  assert.match(mainSource, /const outputHardwareMuted = !availability\.outputHardware;/);
  assert.match(mainSource, /hardwareMuted:\s*inputHardwareMuted/);
  assert.match(mainSource, /hardwareMuted:\s*outputHardwareMuted/);
});

test("tree header, member ordering and footer keep the native visual contract", () => {
  assert.match(
    clientShellCss,
    /\.channels-panel > \.server-heading\s*\{[\s\S]*?top:\s*calc\(var\(--ts6-titlebar-height\) \+ 18px\);[\s\S]*?left:\s*19px;[^}]*right:\s*calc\(19px \+ var\(--tree-scrollbar-width, 0px\)\);[^}]*height:\s*74px;[^}]*border-radius:\s*10px;[\s\S]*?\}/,
  );
  assert.match(html, /id="server-heading-icon-image"/);
  assert.match(
    html,
    /class="server-heading-icon-frame" src="\/images\/icons\/server_header\.svg"/,
  );
  assert.match(
    css,
    /\.server-heading-icon-image\s*\{[^}]*mask:\s*url\("\/images\/icons\/server_mask\.svg"\) center center no-repeat;/s,
  );
  assert.match(
    clientShellCss,
    /\.native-title-frame-multiply\s*\{[^}]*mix-blend-mode:\s*multiply;/s,
  );
  assert.match(
    clientShellCss,
    /\.native-title-frame-alpha\s*\{[^}]*image-rendering:\s*pixelated;[^}]*transform:\s*translate\(0\.0417px, 0\);/s,
  );
  assert.match(
    clientShellCss,
    /\.native-title-frame-latin\s*\{[^}]*filter:\s*contrast\(1\.08\);/s,
  );
  assert.match(html, /class="server-heading-accessory"/);
  assert.match(
    css,
    /\.server-heading-icon-frame\s*\{[^}]*filter:\s*drop-shadow\(0 0 2px rgb\(29 31 32 \/ 40%\)\);/s,
  );
  assert.match(
    css,
    /\.server-heading-icon-image\s*\{[^}]*transform:\s*translateY\(-0\.1667px\);/s,
  );
  assert.match(
    css,
    /\.server-heading-icon-frame,\s*\n\.server-heading-icon-image\s*\{[^}]*width:\s*55px;[^}]*height:\s*55px;/s,
  );
  assert.doesNotMatch(css, /\.server-heading-icon\s*\{[^}]*clip-path:/s);
  assert.doesNotMatch(css, /\.server-heading-icon::before/s);
  assert.match(html, /id="footer-events-button"/);
  assert.match(html, /<span data-i18n="channel.create"><\/span>/);
  assert.match(mainSource, /function applyServerHeading\(\)/);
  assert.match(mainSource, /state\.serverInfo\?\.hostBannerGfxUrl/);
  assert.match(mainSource, /createServerIconPreviews\(requestServerIcon\)/);
  assert.match(
    mainSource,
    /const rightStatusIcons = member\.querySelector\(":scope > \.tree-person-status-icons"\);/,
  );
  assert.match(mainSource, /if \(rightStatusIcons\) member\.append\(rightStatusIcons\);/);
  assert.doesNotMatch(
    mainSource,
    /Number\(current\.iconId\) !== iconId \|\| !state\.connected/,
  );
  assert.match(
    css,
    /\.tree-person-status-icons \.ui-icon\s*\{[^}]*width:\s*17px;[^}]*height:\s*17px;/s,
  );
  assert.match(
    css,
    /\.tree-person-status-icons\s*\{[^}]*gap:\s*6px;[^}]*height:\s*23px;[^}]*margin-right:\s*15px;/s,
  );
  assert.match(
    css,
    /#app #main-screen > \.layout > \.channels-panel\s*\{\s*background:\s*var\(--tsv-shaded-bg\);/s,
  );
  assert.match(
    css,
    /\.layout > \.channels-panel > #channel-tree\s*\{\s*background:\s*var\(--tree-bg\);/s,
  );
  assert.match(
    css,
    /:root\[data-theme="light"\] \.layout > \.channels-panel > #channel-tree\s*\{[^}]*background-image:\s*url\("\/images\/tree-bg-light-982\.png"\);[^}]*background-size:\s*100% 100%;/s,
  );
  assert.match(
    css,
    /@media \(min-resolution: 1\.49dppx\) and \(max-resolution: 1\.51dppx\)\s*\{[\s\S]*?transform:\s*translate\(0\.3333px, 0\.3333px\);/s,
  );
  assert.match(
    css,
    /\.tree-row \.channel-item:not\(\.channel-spacer\)\s*>\s*\.ts-server-tree-item-background-no-image\s*\{\s*transform:\s*translate\(0\.3333px, 0\.3333px\);/s,
  );
  assert.match(
    css,
    /\.tree-row \.channel-item:not\(\.channel-spacer\)\s*>\s*\.ts-server-tree-item-background-no-image\s*\{[^}]*border-top-left-radius:\s*8\.1667px;[^}]*border-bottom-left-radius:\s*8\.1667px;/s,
  );
  assert.match(
    css,
    /\.tree-row \.channel-item:not\(\.channel-spacer\) \.tree-channel-icon\s*\{\s*transform:\s*translateY\(0\.3333px\);/s,
  );
  assert.match(
    css,
    /\.tree-row \.ts-expander:not\(\.collapsed\) \.ts-expander-chevron\s*\{\s*transform:\s*translateY\(0\.3333px\);/s,
  );
  assert.match(
    css,
    /:root\[data-theme="light"\] \.channels-panel:not\(\.tree-scrolled\):has\(> \.server-heading\)::after\s*\{[^}]*right:\s*calc\(19px \+ var\(--tree-scrollbar-width, 0px\)\);[^}]*width:\s*0\.6667px;[^}]*height:\s*58px;[^}]*background-size:\s*100% 74px;/s,
  );
  assert.match(
    css,
    /:root\[data-theme="light"\] \.channels-panel > \.server-heading\s*\{[^}]*border-radius:\s*10px !important;[^}]*border-top-right-radius:\s*9\.3333px !important;/s,
  );
  assert.match(
    css,
    /:root\[data-theme="light"\] \.channels-panel > \.server-heading::before\s*\{[^}]*background-position:\s*calc\(50% \+ 0\.3333px\) top;/s,
  );
  assert.match(
    css,
    /:root\[data-theme="light"\] \.tree-row \.channel-item:not\(\.channel-spacer\)[\s\S]*?::after\s*\{[^}]*left:\s*10px;[^}]*top:\s*14px;[^}]*width:\s*0\.6667px;[^}]*height:\s*16px;[^}]*background:\s*rgb\(169, 190, 225\);/s,
  );
  assert.match(
    css,
    /\.tree-person-status-icons:has\(\.ui-icon\)\s*\{[^}]*padding:\s*0 5px;[^}]*margin-right:\s*10px;[^}]*background:\s*transparent;/s,
  );
  assert.match(
    css,
    /\.tree-person-status-icons:has\(\.ui-icon\)::before\s*\{[^}]*background:\s*var\(--tree-status-bg\);[^}]*border-radius:\s*7\.3333px;[^}]*transform:\s*translateX\(0\.3333px\);/s,
  );
  assert.match(
    css,
    /\[data-tree-style="detailed"\] \.tree-person\s*\{\s*padding-left:\s*25px;/s,
  );
  assert.match(
    css,
    /\[data-tree-style="detailed"\] \.tree-person \.tree-person-nickname\s*\{[^}]*margin-left:\s*1px;[^}]*font-weight:\s*500;/s,
  );
  assert.match(
    css,
    /\[data-tree-style="detailed"\] \.tree-person-icons \.tree-person-state\s*\{[^}]*padding:\s*3px;[^}]*background-color:\s*var\(--tree-status-bg\);/s,
  );
  assert.match(css, /audio_input_muted_native\.svg#dark/);
  assert.match(
    css,
    /\.tsv-central-toolbar #mic-btn \.ui-icon\[name="audio_input_muted"\]\s*\{\s*background:\s*var\(--muted-microphone\) 1px 1px \/ 19px 19px no-repeat;/s,
  );
  assert.match(css, /background-image:\s*var\(--muted-microphone\);[^}]*background-size:\s*16px 16px;/s);
  assert.match(
    css,
    /\.tree-person\.tsv-active > \.tsv-item-highlight,[\s\S]*?-webkit-mask-image:\s*linear-gradient\(/s,
  );
  assert.match(
    css,
    /\.tree-person-status-icons\s*\{\s*transform:\s*translateY\(-0\.3333px\);/s,
  );
  assert.match(
    css,
    /\.tree-person-status-icons \.ui-icon\s*\{\s*transform:\s*translate\(0\.1875px, 0\.0833px\);/s,
  );
  assert.match(
    css,
    /\.tree-person-status-icons \.channel-group-icon\s*\{[^}]*transform:\s*translate\(0\.1875px, 0\.0833px\) scale\(0\.98\);/s,
  );
  assert.match(
    css,
    /\.tree-person-status-icons \.tree-group-icon-raster\s*\{[^}]*image-rendering:\s*pixelated;[^}]*transform:\s*translateY\(-0\.1667px\) scale\(1\.03\);[^}]*clip-path:\s*inset\(0 0\.0833px 0\.1667px\);/s,
  );
  assert.match(treeMemberSource, /data-tree-icon-key=/);
  assert.match(groupRasterSource, /"\/api\/native\/icon"/);
  assert.match(groupRasterSource, /className = "tree-group-icon-raster"/);
  assert.match(nativeTextSource, /export function renderNativeIconWithClient/);
  assert.match(nativeTextSource, /export function renderNativeTitleDirectWithClient/);
  assert.match(nativeTextSource, /export function renderNativeScrollbarCapsWithClient/);
  assert.match(nativeTextSource, /scrollbarCapsHaveThumb/);
  assert.match(nativeTextSource, /native scrollbar caps did not contain the thumb/);
  assert.match(nativeTextSource, /export function renderNativeAvatarRasterWithClient/);
  assert.match(serverIndexSource, /"\/api\/native\/avatar-raster"/);
  assert.match(serverIndexSource, /"\/api\/native\/heading-icons-patch"/);
  assert.match(serverIndexSource, /"\/api\/native\/member-status-patch"/);
  assert.match(nativeTextSource, /export function renderNativeHeadingIconsPatchWithClient/);
  assert.match(nativeTextSource, /export function renderNativeMemberStatusPatchWithClient/);
  assert.match(nativeTextSource, /selector: "\.tsv-view-accessory"/);
  assert.match(nativeTextSource, /selector: "\.ts-server-tree-inactive-status"/);
  assert.match(headingPatchSource, /HEADING_PATCH_ENDPOINT = "\/api\/native\/heading-icons-patch"/);
  assert.match(headingPatchSource, /className = "server-heading-icons-patch"/);
  assert.match(statusPatchSource, /STATUS_ENDPOINT = "\/api\/native\/member-status-patch"/);
  assert.match(statusPatchSource, /className = "tree-member-status-patch"/);
  assert.match(statusPatchSource, /Math\.round\(value \* dpr\) \/ dpr/);
  assert.match(mainSource, /upgradeServerHeadingIcons/);
  assert.match(mainSource, /upgradeSidebarStrip/);
  assert.match(serverIndexSource, /"\/api\/native\/sidebar-strip"/);
  assert.match(nativeTextSource, /export function renderNativeSidebarStripWithClient/);
  assert.match(nativeTextSource, /const width = 11 \/ dpr/);
  assert.doesNotMatch(sidebarStripSource, /fetch\(|createElement\(/);
  assert.match(sidebarStripSource, /strip\.remove\(\)/);
  assert.match(directoryCss, /\.directory-scroll::-webkit-scrollbar-thumb/);
  assert.match(directoryCss, /\.directory-footer\s*\{\s*display: flex;/);
  assert.match(directorySource, /class="directory-setup-chat"/);
  assert.match(mainSource, /data-native-sidebar/);
  assert.match(directorySource, /data-resource-label="setupChat"/);
  assert.match(directorySource, /openChatSetup\(\{/);
  assert.match(directorySource, /directory-offline-toggle/);
  assert.match(directorySource, /setupServerBookmarks\(\{/);
  assert.match(directorySource, /connect: openBookmarkedServer/);
  assert.match(directorySource, /data-bookmark-tool="server"/);
  assert.match(directorySource, /function renderContacts/);
  assert.match(serverBookmarkSource, /SERVER_BOOKMARK_STORAGE_KEY = "tsweb_directory_server_bookmarks_v1"/);
  assert.match(contactSource, /CONTACT_STORAGE_KEY = "tsweb_directory_contacts_v1"/);
  assert.doesNotMatch(directorySource, /directory-online-section/);
  assert.match(directorySource, /member\.className = "directory-member"/);
  assert.match(directoryCss, /\.directory-footer \.directory-setup-chat\s*\{[^}]*min-height:\s*33px;/);
  assert.equal(directorySource.match(/^    CHAT_SETUP_PROMPT,$/gm)?.length, 2);
  assert.match(directorySource, /data-resource-stack="rooms"/);
  assert.doesNotMatch(directoryCss, /:root\[data-native-sidebar\] \.directory-resource-group\[data-resource-stack="rooms"\][^{]*\{[^}]*display:\s*none/);
  assert.match(mainSource, /upgradeMemberStatusPatch/);
  assert.match(mainSource, /upgradeMemberAvatarRaster/);
  assert.match(mainSource, /has-native-highlight-caps/);
  assert.match(
    css,
    /\.tree-person\.has-native-highlight-caps > \.tsv-item-highlight\s*\{\s*border-top-width:\s*0;/s,
  );
  assert.match(nativeTitleSource, /DIRECT_FRAME_ENDPOINT = "\/api\/native\/title-direct"/);
  assert.match(nativeTitleSource, /native-title-frame-direct/);
  assert.match(mainSource, /loadTreeScrollbarCaps/);
  assert.match(mainSource, /"\/api\/native\/scrollbar-caps"/);
  assert.match(
    clientShellCss,
    /\.channel-name\.has-native-title > \.native-title-frame-direct\s*\{[^}]*left:\s*-2px;[^}]*image-rendering:\s*pixelated;/s,
  );
  assert.match(serverIndexSource, /"\/api\/native\/icon"/);
  assert.match(serverIndexSource, /"\/api\/native\/title-direct"/);
  assert.match(serverIndexSource, /"\/api\/native\/scrollbar-caps"/);
  assert.match(serverIndexSource, /"\/api\/native\/header-icon-native"/);
  assert.match(nativeTextSource, /export function renderNativeHeaderIconDirectWithClient/);
  assert.match(mainSource, /upgradeNativeHeaderIcon\(\{ enabled: runtimeConfig\.nativeIcons/);
  assert.match(html, /id="server-heading-icon-native"/);
  assert.match(
    css,
    /\.server-heading-icon-native\s*\{[^}]*left:\s*-2\.6667px;[^}]*top:\s*-2\.6667px;[^}]*width:\s*61\.3333px;[^}]*height:\s*61\.3333px;[^}]*image-rendering:\s*pixelated;/s,
  );
  assert.match(
    clientShellCss,
    /#channel-tree::-webkit-scrollbar-thumb\s*\{[\s\S]*?linear-gradient\(\s*to right,\s*transparent 0\.3333px,\s*var\(--tsv-scrollbar-bg, #b3b3b3\) 0\.3333px/s,
  );
  assert.match(clientShellCss, /padding:\s*100px 9px 4px;/);
  assert.match(
    clientShellCss,
    /\[data-column-resizer="channels"\]::before\s*\{[^}]*left:\s*4px;[^}]*width:\s*0\.6667px;[^}]*height:\s*var\(--ts-tree-thumb-height, 0px\);/s,
  );
  assert.match(mainSource, /function syncTreeScrollbarCap\(\)/);
  assert.match(mainSource, /overlay\.bottom\.style\.transform = "translateY\(0\.3333px\)"/);
  assert.match(highlightCapsSource, /leftCap\.style\.transform = "translateY\(0\.3333px\)"/);
  assert.match(mainSource, /resizer\.style\.setProperty\("--ts-tree-thumb-top"/);
  assert.match(regionGateScript, /parser\.add_argument\("--tolerance", type=int, default=2\)/);
  assert.match(regionGateScript, /parser\.add_argument\("--tree-width", type=int, default=289\)/);
  assert.match(regionGateScript, /parser\.add_argument\("--details-x", type=int, default=559\)/);
  assert.match(regionGateScript, /parser\.add_argument\("--details-width", type=int, default=295\)/);
  assert.match(regionGateScript, /"rawAny": round\(raw_any_diff \* 100 \/ total, 4\)/);
  assert.match(clientShellCss, /native-window-control \{\s*color: #202020;/);
});
