import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const [source, mainSource, detailsSource, indexSource, iconsSource, teamspeakCss, workspaceActionsCss, clientShellCss, directorySource] = await Promise.all([
  readFile(new URL("../public/js/channel-capacity.js", import.meta.url), "utf8"),
  readFile(new URL("../public/js/main.js", import.meta.url), "utf8"),
  readFile(new URL("../public/js/ts-details.js", import.meta.url), "utf8"),
  readFile(new URL("../public/index.html", import.meta.url), "utf8"),
  readFile(new URL("../public/ts-icons.svg", import.meta.url), "utf8"),
  readFile(new URL("../public/css/teamspeak.css", import.meta.url), "utf8"),
  readFile(new URL("../public/css/workspace-actions.css", import.meta.url), "utf8"),
  readFile(new URL("../public/css/client-shell.css", import.meta.url), "utf8"),
  readFile(new URL("../public/js/directory.js", import.meta.url), "utf8"),
]);

function loadModel({ commonJs = false } = {}) {
  const context = {};
  if (commonJs) context.module = { exports: {} };
  vm.runInNewContext(source, context, { filename: "channel-capacity.js" });
  return commonJs ? context.module.exports : context.TeamSpeakChannelCapacity;
}

const model = loadModel();

test("exposes the capacity model before the main module and through CommonJS", () => {
  assert.match(
    indexSource,
    /\/js\/channel-capacity\.js[\s\S]*?\/js\/main\.js/,
  );
  const commonJsModel = loadModel({ commonJs: true });
  assert.equal(typeof commonJsModel.describeChannelCapacity, "function");
  assert.equal(commonJsModel.channelPrimaryIcon({}), "channel");
});

test("keeps finite direct capacity at and above the native full threshold", () => {
  const available = model.describeChannelCapacity({ maxClients: 5 }, 4);
  assert.equal(available.count, 4);
  assert.equal(available.full, false);
  assert.equal(available.clients.limit, 5);
  assert.equal(available.clients.full, false);
  assert.equal(available.primaryIcon, "channel");

  const full = model.describeChannelCapacity({ maxClients: 5 }, 5);
  assert.equal(full.full, true);
  assert.equal(full.clients.full, true);
  assert.equal(full.primaryIcon, "channel_red");

  const zero = model.describeChannelCapacity({ maxClients: 0 }, 0);
  assert.equal(zero.full, true);
  assert.equal(zero.primaryIcon, "channel_red");
});

test("does not treat direct unlimited channels as full", () => {
  const flagged = model.describeChannelCapacity({
    maxClients: 3,
    maxClientsUnlimited: true,
  }, 99);
  assert.equal(flagged.full, false);
  assert.equal(flagged.clients.unlimited, true);
  assert.equal(flagged.primaryIcon, "channel");

  const nativeUnlimited = model.describeChannelCapacity({ maxClients: -1 }, 99);
  assert.equal(nativeUnlimited.full, false);
  assert.equal(nativeUnlimited.clients.unlimited, true);
});

test("preserves the native password, full, default and normal icon priority", () => {
  assert.equal(model.channelPrimaryIcon({
    passwordProtected: true,
    isDefault: true,
  }, { full: true }), "channel_locked");
  assert.equal(model.channelPrimaryIcon({
    isDefault: true,
  }, { full: true }), "channel_red");
  assert.equal(model.channelPrimaryIcon({
    isDefault: true,
  }, { full: false }), "channel_default");
  assert.equal(model.channelPrimaryIcon({}, { full: false }), "channel");
});

test("matches the native two-layer channel icon stack contract", () => {
  const pairs = channel => Array.from(channel, layer => [layer.id, layer.nativeName]);
  assert.deepEqual(
    pairs(model.channelIconLayers({ passwordProtected: true }, { full: true })),
    [
      ["channel_locked", "channel-yellow"],
      ["channel_status_restricted", "channel-status-restricted"],
    ],
  );
  assert.deepEqual(
    pairs(model.channelIconLayers({}, { full: true })),
    [
      ["channel_red", "channel-red"],
      ["channel_status_full", "channel-status-full"],
    ],
  );
  assert.deepEqual(
    pairs(model.channelIconLayers({ isDefault: true }, { full: false })),
    [["channel_default", "channel-default"]],
  );
  assert.deepEqual(
    pairs(model.channelIconLayers({}, { full: false })),
    [["channel", "channel-green"]],
  );
});

test("ships the native base and overlay SVG resources", () => {
  assert.match(
    iconsSource,
    /<symbol id="channel_red" viewBox="0 0 22 22"[\s\S]*?M11,0L20\.526,5\.5L20\.526,16\.5L11,22L1\.474,16\.5L1\.474,5\.5L11,0Z/,
  );
  assert.match(
    iconsSource,
    /<symbol id="channel_status_full" viewBox="0 0 34 22"[\s\S]*?M6\.01,16\.075L6\.01,5\.075L4\.014,3\.881L4\.014,14\.881L6\.01,16\.075Z/,
  );
  assert.match(
    iconsSource,
    /<symbol id="channel_status_restricted" viewBox="0 0 34 22"[\s\S]*?M6\.01,16\.075L6\.01,5\.075L4\.014,3\.881L4\.014,14\.881L6\.01,16\.075Z/,
  );
  assert.match(
    iconsSource,
    /channel_status_restricted[\s\S]*?fill:var\(--tsv-icon-away,var\(--tsv-away-color,currentColor\)\)/,
  );
  assert.match(
    iconsSource,
    /channel_status_full[\s\S]*?fill:var\(--tsv-icon-channel-shade3,currentColor\)/,
  );
});

test("keeps channel icon layers at full native opacity", () => {
  assert.match(
    workspaceActionsCss,
    /\.tree-channel-icon > \.tsv-item-icon-stack > \.ui-icon\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0 auto auto 0;/s,
  );
  assert.doesNotMatch(
    workspaceActionsCss,
    /\.tree-channel-icon > \.tsv-item-icon-stack > \.ui-icon\s*\{[^}]*opacity:\s*\.?6;/s,
  );
});

test("counts only voice clients and ignores server-query clients", () => {
  const clients = [
    { id: 1, type: 0 },
    { id: 2, type: "0" },
    { id: 3, type: 1 },
    { id: 4, type: "SERVERQUERY" },
    { id: 5 },
  ];
  assert.equal(model.countChannelOccupants(clients), 2);
  assert.equal(model.countChannelOccupants(undefined), 0);
});

test("keeps family unlimited, inherited and finite states distinct", () => {
  const finite = model.describeChannelCapacity({
    maxClientsUnlimited: true,
    maxFamilyClients: 12,
  }, 4);
  assert.deepEqual(
    JSON.parse(JSON.stringify(finite.family)),
    { limit: 12, unlimited: false, inherited: false },
  );

  const unlimited = model.describeChannelCapacity({
    maxClientsUnlimited: true,
    maxFamilyClients: 12,
    maxFamilyClientsUnlimited: true,
    maxFamilyClientsInherited: true,
  }, 4);
  assert.deepEqual(
    JSON.parse(JSON.stringify(unlimited.family)),
    { limit: null, unlimited: true, inherited: false },
  );

  const inherited = model.describeChannelCapacity({
    maxClientsUnlimited: true,
    maxFamilyClients: 12,
    maxFamilyClientsInherited: true,
  }, 4);
  assert.deepEqual(
    JSON.parse(JSON.stringify(inherited.family)),
    { limit: null, unlimited: false, inherited: true },
  );
});

test("formats unlimited occupancy with the native count / Unlimited label", () => {
  const finite = model.formatChannelCapacity(
    model.describeChannelCapacity({ maxClients: 5 }, 4),
    { unlimited: "Unlimited", inherited: "Inherited" },
  );
  assert.equal(finite.users, "4 / 5");

  const unlimited = model.formatChannelCapacity(
    model.describeChannelCapacity({ maxClientsUnlimited: true }, 4),
    { unlimited: "Unlimited", inherited: "Inherited" },
  );
  assert.equal(unlimited.users, "4 / Unlimited");
  assert.equal(unlimited.directTitle, "Unlimited");
});

test("routes the channel tree and details panel through the shared model", () => {
  assert.match(mainSource, /globalThis\.TeamSpeakChannelCapacity/);
  assert.match(mainSource, /countChannelOccupants|Number\(client\.type\) !== 0/);
  assert.match(mainSource, /capacity\.primaryIcon/);
  assert.match(mainSource, /capacity\.iconLayers/);
  assert.match(mainSource, /tree-channel-status/);
  assert.doesNotMatch(mainSource, /const clientCounts = new Map\(\)/);
  assert.doesNotMatch(
    mainSource,
    /nativeIcon\(channelIcon\)[\s\S]{0,160}nativeIcon\("channel_status_full"/,
  );
  assert.match(detailsSource, /capacityModel\.describeChannelCapacity/);
  assert.match(detailsSource, /capacityModel\.countChannelOccupants/);
  assert.match(detailsSource, /capacity\?\.iconLayers/);
  assert.match(detailsSource, /capacityModel\.formatChannelCapacity/);
});

test("keeps the channel row on the native non-button interaction contract", () => {
  assert.match(
    mainSource,
    /document\.createElement\("div"\)[\s\S]{0,180}channel-item ts-server-tree-item-leaf channel/,
  );
  assert.match(mainSource, /classList\.toggle\("tsv-selected"/);
  assert.match(mainSource, /classList\.toggle\("tsv-active"/);
  assert.doesNotMatch(
    teamspeakCss,
    /\.channel-item:hover\s*\{[^}]*filter:\s*brightness/,
  );
  assert.match(
    teamspeakCss,
    /\.tree-row \.channel-item:not\(\.channel-spacer\):is\(:focus, :focus-visible, :active\)\s*\{[^}]*outline:\s*0;[^}]*box-shadow:\s*none;[^}]*transform:\s*none;/s,
  );
});

test("uses the native 500px tree default while preserving saved widths", () => {
  assert.match(directorySource, /const NATIVE_TREE_WIDTH = 500;/);
  assert.match(directorySource, /if \(savedWidth === null\)/);
  assert.doesNotMatch(directorySource, /LEGACY_TREE_WIDTHS/);
  assert.doesNotMatch(directorySource, /setProperty\("--channels-width"/);
  assert.match(mainSource, /setAttribute\("aria-valuemax", String\(maxTreeWidth\)\)/);
  assert.match(clientShellCss, /--ts6-sidebar-width: min\(270px, 100vw - 220px - 295px\)/);
  assert.match(mainSource, /function defaultColumnWidths\(\)[\s\S]*?channels:\s*500/);
  assert.match(
    clientShellCss,
    /minmax\(220px, min\(var\(--channels-width, 500px\), calc\(100% - 295px\)\)\)/,
  );
  assert.match(
    clientShellCss,
    /> #channel-tree\s*\{[^}]*padding:\s*100px 9px 4px;[^}]*overflow-y:\s*auto;[^}]*scrollbar-width:\s*auto;[^}]*scrollbar-color:\s*auto;[^}]*scrollbar-gutter:\s*auto;/s,
  );
  assert.match(
    clientShellCss,
    /> #channel-tree::-webkit-scrollbar\s*\{[^}]*width:\s*8px;/s,
  );
});
