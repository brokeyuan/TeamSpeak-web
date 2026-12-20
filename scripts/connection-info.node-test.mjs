import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  CONNECTION_INFO_TREND,
  ConnectionInfoTrendHistory,
  disposeConnectionInfo,
  renderConnectionInfo,
  withFileTransferRates,
} from "../public/js/connection-info.js";

class FakeElement {
  constructor(ownerDocument, tagName) {
    this.ownerDocument = ownerDocument;
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.attributes = new Map();
    this.className = "";
    this.classList = { add: name => { if (!this.className.split(/\s+/).includes(name)) this.className += ` ${name}`; } };
    this._textContent = "";
  }

  append(...children) {
    this.children.push(...children);
  }

  prepend(...children) {
    this.children.unshift(...children);
  }

  replaceChildren(...children) {
    this.children = children;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === "class") this.className = String(value);
  }

  set textContent(value) {
    this._textContent = String(value);
    this.children = [];
  }

  get textContent() {
    return this._textContent + this.children.map(child => child.textContent).join(" ");
  }

  all() {
    return [this, ...this.children.flatMap(child => child.all())];
  }
}

function harness() {
  const document = {
    createElement: tag => new FakeElement(document, tag),
    createElementNS: (_, tag) => new FakeElement(document, tag),
  };
  return new FakeElement(document, "div");
}

test("renders the native TSGraph wrapper contract", () => {
  const panel = harness();
  renderConnectionInfo(panel, {
    schemaVersion: 1,
    collectedAt: 1,
    target: { clid: 1, uid: "u", nickname: "n", databaseId: null },
    client: { type: 0, platform: null, version: null, country: null },
    stats: {
      packetLossInTotal: "0",
      packetLossOutTotal: "0",
      pingMs: "20",
      idleTimeMs: "0",
    },
    unavailable: [],
  });
  const trend = panel.all().find(node => node.dataset?.graph === "main");
  const root = panel.all().find(node => node.dataset?.part === "connection-info");
  assert.equal(root.className, "ts-connection-info-graph");
  assert.equal(root.children[0], trend);
  assert.equal(trend.attributes.get("class"), "ts-graph");
  assert.equal(trend.className, "ts-graph");
  assert.match(trend.dataset.trends, /pingMs/);
});

test("renders native rows and explicit unavailable values", () => {
  const panel = harness();
  const report = {
    schemaVersion: 1,
    collectedAt: 1,
    target: { clid: 42, uid: "uid", nickname: "Member", databaseId: "7" },
    client: { type: 0, platform: "Windows", version: "6.0.0", country: null },
    stats: {
      idleTimeMs: "62000",
      connectedTimeMs: "3723000",
      bytesReceivedTotal: "0",
      bytesSentTotal: "2048",
      packetsReceivedTotal: "12",
      packetsSentTotal: "13",
      connectionFoo: "ignored",
    },
    unavailable: ["packetLossInTotal", "packetLossOutTotal", "pingMs", "clientIpAddress"],
  };
  renderConnectionInfo(panel, report, "en", {
    showPropertyList: true,
    showIdleTimeAsHistory: false,
    serverConnection: true,
  });
  const nodes = panel.all();
  const byKey = key => nodes.filter(node => node.dataset?.stat === key);
  assert.equal(byKey("idleTimeMs")[1].textContent, "00:01:02");
  assert.equal(byKey("connectedTimeMs")[1].textContent, "01:02:03");
  assert.equal(byKey("bytesReceivedTotal")[1].textContent, "0 Bytes");
  assert.equal(byKey("bytesSentTotal")[1].textContent, "2 KiB");
  assert.equal(byKey("clientIpAddress")[1].textContent, "Unavailable");
  assert.doesNotMatch(panel.textContent, /connectionFoo/);
  assert.equal(nodes.filter(node => node.dataset?.graph).length, 3);
  assert.equal(nodes.filter(node => node.className === "ts-graph").length, 3);
  const root = nodes.find(node => node.className === "ts-connection-info-graph");
  const properties = nodes.find(node => node.className === "ts-connection-info-additional-properties");
  assert.deepEqual(root.children.map(child => child.dataset.graph || child.dataset.part),
    ["main", "file-transfer-in", "file-transfer-out", "properties"]);
  assert.equal(root.children.at(-1), properties);
  const ping = nodes.find(node => node.dataset?.graph === "main");
  assert.equal(ping.dataset.canvasWidth, "260");
  assert.equal(ping.dataset.canvasHeight, "152");
  assert.equal(ping.dataset.intervalMs, "1000");
  assert.equal(ping.dataset.slotCount, "1");
  const pingBars = ping.all().filter(node => /ts-graph-bar/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs");
  assert.equal(pingBars.length, 1);
  assert.equal(pingBars.at(-1).attributes.get("x"), "0");
  assert.equal(pingBars.at(-1).attributes.get("width"), "8");
  const pingValue = nodes.find(node => /ts-graph-label-value/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs");
  assert.equal(pingValue.textContent, "calculating");
});

test("formats percentages and ping deviation and localizes Chinese labels", () => {
  const panel = harness();
  renderConnectionInfo(panel, {
    schemaVersion: 1,
    collectedAt: 1,
    target: { clid: 1, uid: "u", nickname: "n", databaseId: null },
    client: { type: 0, platform: null, version: null, country: null },
    stats: {
      packetLossInTotal: "0",
      packetLossOutTotal: "0.125",
      pingMs: "0.4",
      pingDeviationMs: "0.04",
      idleTimeMs: "0",
      bandwidthSentLastMinuteControl: "1024",
    },
    unavailable: [],
  }, "zh-CN", { showPropertyList: true, serverConnection: true });
  const nodes = panel.all();
  const value = key => nodes.find(node => /ts-graph-label-value/.test(node.className) &&
    node.attributes.get("data-layer") === key);
  assert.equal(value("packetLossInTotal").textContent, "0.0 %");
  assert.equal(value("packetLossOutTotal").textContent, "12.5 %");
  assert.equal(value("pingMs").textContent, "0 ms ± 0.0");
  assert.equal(value("idleTimeMs").textContent, "00:00:00");
  assert.match(panel.textContent, /数据包丢失（输入）：/);
  assert.match(panel.textContent, /文件传输（输出）：/);
});

test("formats multi-day native durations with the original day separator", () => {
  const panel = harness();
  renderConnectionInfo(panel, {
    schemaVersion: 1,
    collectedAt: 1,
    target: { clid: 1, uid: "u", nickname: "n", databaseId: null },
    client: { type: 0, platform: null, version: null, country: null },
    stats: {
      packetLossInTotal: "0",
      packetLossOutTotal: "0",
      pingMs: "20",
      connectedTimeMs: String((24 * 3_600 + 2 * 60 + 3) * 1_000),
    },
    unavailable: [],
  }, "en", { showPropertyList: true, serverConnection: true });
  const connected = panel.all().filter(node =>
    node.dataset?.stat === "connectedTimeMs")[1];
  assert.equal(connected.textContent, "1d, 00:02:03");
});

test("the renderer fits the native connection submenu contract", async () => {
  const [menuCss, trendCss, iconSprite] = await Promise.all([
    readFile(new URL("../public/css/workspace-actions.css", import.meta.url), "utf8"),
    readFile(new URL("../public/css/connection-trend.css", import.meta.url), "utf8"),
    readFile(new URL("../public/ts-icons.svg", import.meta.url), "utf8"),
  ]);
  assert.match(menuCss, /\.workspace-action-menu\[data-view="connection-info"\] \{ width: min\(271\.6px, calc\(100vw - 8px\)\); \}/);
  assert.match(trendCss, /\.workspace-action-menu\[data-view="connection-info"\] \{[\s\S]*?inline-size: min\(271\.6px, calc\(100vw - 8px\)\);[\s\S]*?overflow: hidden;/);
  assert.match(trendCss, /\.workspace-menu-connection-item \{[\s\S]*?padding: 4px 5px;/);
  assert.match(trendCss, /\.workspace-action-menu\[data-view="connection-info"\] > \.workspace-menu-section \{[\s\S]*?margin: \.8px;/);
  assert.match(trendCss, /\.workspace-action-menu\[data-view="connection-info"\]::before \{[\s\S]*?background: linear-gradient\(/);
  assert.match(trendCss, /:root\[data-theme="light"\] \.workspace-action-menu\[data-view="connection-info"\] \{[\s\S]*?--connection-menu-gradient-start: #c9d9e5;[\s\S]*?--connection-menu-inset-shadow: inset 0 0 0 \.8px rgb\(230 238 243\);/);
  assert.match(trendCss, /\.workspace-action-menu\[data-view="connection-info"\] \.workspace-menu-back-row \{[\s\S]*?block-size: 34px;/);
  assert.match(trendCss, /\.workspace-action-menu\[data-view="connection-info"\] \.ts-connection-info-property \{[\s\S]*?line-height: normal;[\s\S]*?margin-block: var\(--tsv-padding-v-small\) var\(--tsv-padding-v-minimal\);[\s\S]*?padding: 0 10px;/);
  assert.match(trendCss, /\.ts-connection-info-property-name \{[\s\S]*?block-size: 19\.2px;[\s\S]*?line-height: normal;/);
  assert.match(trendCss, /\.ts-connection-info-property-content \{[\s\S]*?block-size: 15\.2px;/);
  assert.match(trendCss, /\.ts-connection-info-property-ip \{[\s\S]*?block-size: 36\.4px;/);
  assert.match(trendCss, /\.workspace-action-menu\[data-view="connection-info"\] \.ts-connection-info-graph \{[\s\S]*?block-size: 294px;/);
  assert.match(trendCss, /\.ts-graph-label \{[\s\S]*?font-weight: var\(--tsv-font-weight-normal, 450\);/);
  assert.match(trendCss, /\.ts-graph-label-value \{[\s\S]*?font-weight: var\(--tsv-font-weight-normal, 450\);/);
  assert.match(trendCss, /\.ts-server-connection-stats-dialog \{[\s\S]*?inline-size: min\(280px, calc\(100vw - 8px\)\);/);
  assert.match(trendCss, /\.ts-server-connection-stats-dialog \{[\s\S]*?padding: 0;/);
  assert.match(trendCss, /\.ts-server-connection-stats-menu \{[\s\S]*?padding: 4px 10px;/);
  assert.match(trendCss, /border-radius: 8px;/);
  assert.match(trendCss, /\.ts-server-connection-stats-dialog::before \{[\s\S]*?z-index: -1;/);
  assert.match(trendCss, /\.ts-server-connection-stats-dialog::before \{[\s\S]*?opacity: \.8;/);
  assert.match(trendCss, /\.ts-server-events-title \{[\s\S]*?padding: 0 10px 4px;/);
  assert.match(trendCss, /#connection-status-content \.ts-connection-info-graph \{\s*inline-size: 260px;/);
  assert.match(trendCss, /#connection-status-content \.ts-connection-info-additional-properties \{[\s\S]*?display: block;/);
  assert.match(trendCss, /\.ts-connection-info-label \{[\s\S]*?transition: opacity \.3s ease-in-out;/);
  assert.match(trendCss, /\.ts-graph-bar\.valid \{\s*opacity: \.2;/);
  assert.doesNotMatch(trendCss, /@keyframes workspace-connection-trend-shift/);
  assert.match(trendCss, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.workspace-connection-trend-layer/);
  assert.match(trendCss, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?transition: none !important;/);
  assert.match(trendCss, /stroke-width: 2pt;/);
  assert.match(iconSprite, /id="item_collapse"[\s\S]*?stroke="currentColor"/);
});

test("loads the exact TS6 Noto Sans faces used by native connection text", async () => {
  const [shellCss, regularFont, italicFont] = await Promise.all([
    readFile(new URL("../public/css/teamspeak.css", import.meta.url), "utf8"),
    readFile(new URL("../public/fonts/noto-sans.ttf", import.meta.url)),
    readFile(new URL("../public/fonts/noto-sans-italic.ttf", import.meta.url)),
  ]);
  assert.equal(
    createHash("sha256").update(regularFont).digest("hex"),
    "74df1f61ab9d4bfaa961c65f8dc991deaae2885b0a6a6d6a60ed23980b3c8554",
  );
  assert.equal(
    createHash("sha256").update(italicFont).digest("hex"),
    "fe5a1fafb96618733aa4ea4c14a2e76ee65fee0d042b040e374f17575467e433",
  );
  assert.match(
    shellCss,
    /@font-face \{[\s\S]*?font-family: "Noto Sans";[\s\S]*?url\("\/fonts\/noto-sans\.ttf"\) format\("truetype"\);[\s\S]*?\}/,
  );
  assert.match(
    shellCss,
    /@font-face \{[\s\S]*?font-family: "Noto Sans";[\s\S]*?url\("\/fonts\/noto-sans-italic\.ttf"\) format\("truetype"\);[\s\S]*?font-style: italic;/,
  );
  assert.match(
    shellCss,
    /@font-face \{[\s\S]*?font-family: "Noto Sans";[\s\S]*?url\("\/fonts\/noto-sans-italic\.ttf"\) format\("truetype"\);[\s\S]*?font-style: oblique;/,
  );
  assert.doesNotMatch(shellCss, /font-weight:\s*100\s+900/);
});

test("exports the native sample, canvas, segment, and layer timing", () => {
  assert.equal(CONNECTION_INFO_TREND.sampleFrequencyHz, 1);
  assert.equal(CONNECTION_INFO_TREND.sampleIntervalMs, 1_000);
  assert.equal(CONNECTION_INFO_TREND.pixelsPerSecond, 10);
  assert.equal(CONNECTION_INFO_TREND.secondsDisplayed, 20);
  assert.equal(CONNECTION_INFO_TREND.defaultCanvasWidth, 242);
  assert.equal(CONNECTION_INFO_TREND.containerCanvasWidth, 260);
  assert.equal(CONNECTION_INFO_TREND.slotCount, 36);
  assert.equal(CONNECTION_INFO_TREND.layerSpacing, 4);
  assert.equal(CONNECTION_INFO_TREND.keepTimespanSeconds, 30);
  assert.equal(CONNECTION_INFO_TREND.fileTransferKeepTimespanSeconds, 90);
  assert.equal(CONNECTION_INFO_TREND.splitSegmentsAfterSeconds, 5);
  assert.deepEqual(CONNECTION_INFO_TREND.layers, {
    packetLossInTotal: { height: 48, limit: 0.5, lowColorStep: 0, midColorStep: 0.2, highColorStep: 1 },
    packetLossOutTotal: { height: 48, limit: 0.5, lowColorStep: 0, midColorStep: 0.2, highColorStep: 1 },
    pingMs: { height: 48, limit: 400, lowColorStep: 0.125, midColorStep: 0.5, highColorStep: 1 },
    idleTimeMs: { height: 26, limit: 0.1, lowColorStep: 0, midColorStep: 0.1, highColorStep: 1 },
    fileTransferBandwidthIn: {
      height: 38, autoNormalization: true, autoNormalizationMinimumMax: 1_000_000,
      lowColorStep: 0, midColorStep: 1, highColorStep: 1,
    },
    fileTransferBandwidthOut: {
      height: 38, autoNormalization: true, autoNormalizationMinimumMax: 500_000,
      lowColorStep: 0, midColorStep: 1, highColorStep: 1,
    },
  });
});

test("uses real app-scoped transfer rates only for active directions", () => {
  const base = report(1, {
    packetLossInTotal: "0", packetLossOutTotal: "0", pingMs: "20",
    fileTransferBandwidthIn: "0", fileTransferBandwidthOut: "0",
  });
  const inactive = withFileTransferRates(base, { entries: [], rates: { up: 900, down: 800 } });
  assert.equal(inactive.stats.fileTransferBandwidthIn, undefined);
  assert.equal(inactive.stats.fileTransferBandwidthOut, undefined);

  const merged = withFileTransferRates(base, {
    entries: [
      { direction: "down", status: "running" },
      { direction: "up", status: "running" },
    ],
    rates: { up: 2_048, down: 1_024 },
  });
  assert.equal(merged.stats.fileTransferBandwidthIn, "1024");
  assert.equal(merged.stats.fileTransferBandwidthOut, "2048");

  const stopped = withFileTransferRates(base, {
    entries: [
      { direction: "down", status: "paused" },
      { direction: "up", status: "running" },
    ],
    rates: { up: 0, down: 1_024 },
  });
  assert.equal(stopped.stats.fileTransferBandwidthIn, undefined);
  assert.equal(stopped.stats.fileTransferBandwidthOut, undefined);

  const panel = harness();
  const history = new ConnectionInfoTrendHistory();
  history.record(merged, 1, { frequency: 1, fileTransferFrequency: 1 });
  renderConnectionInfo(panel, merged, "en", {
    serverConnection: true,
    sampleAt: 1,
    trendHistory: history,
  });
  const nodes = panel.all();
  const fileGraphs = nodes.filter(node => node.dataset?.graph?.startsWith("file-transfer-"));
  assert.equal(fileGraphs.length, 2);
  assert.ok(fileGraphs.every(graph => graph.dataset.slotCount === "1"));
  const value = direction => nodes.find(node => /ts-graph-label-value/.test(node.className) &&
    node.attributes.get("data-layer") === direction);
  assert.equal(value("fileTransferBandwidthIn").textContent, "1 KiB/s");
  assert.equal(value("fileTransferBandwidthOut").textContent, "2 KiB/s");
});

test("renders inactive file-transfer graphs with empty values and invalid slots", () => {
  const panel = harness();
  renderConnectionInfo(panel, report(1, {
    packetLossInTotal: "0",
    packetLossOutTotal: "0",
    pingMs: "20",
  }), "en", { serverConnection: true, sampleAt: 1 });
  const nodes = panel.all();
  for (const key of ["fileTransferBandwidthIn", "fileTransferBandwidthOut"]) {
    const graph = nodes.find(node => node.dataset?.trends === key);
    assert.equal(graph.dataset.slotCount, "0");
    assert.equal(graph.all().find(node => node.tagName === "SVG" && node.attributes.get("viewBox"))
      .attributes.get("viewBox"), "0 0 260 38");
    assert.equal(graph.all().filter(node => /ts-graph-bar/.test(node.className)).length, 0);
    assert.equal(graph.all().filter(node => /ts-graph-line/.test(node.className)).length, 0);
    const background = graph.all().find(node => node.className === "ts-graph-layer-background");
    assert.equal(background.attributes.get("width"), "258");
    assert.equal(background.attributes.get("height"), "36");
    assert.equal(graph.all().filter(node => /(^| )ts-graph-label(?= |$)/.test(node.className)).length, 2);
    const value = nodes.find(node => /ts-graph-label-value/.test(node.className) &&
      node.attributes.get("data-layer") === key);
    assert.equal(value.textContent, "");
  }
});

test("keeps connection history across menu panels and resets it after 30 seconds without samples", () => {
  const history = new ConnectionInfoTrendHistory();
  history.record(report(1, {
    packetLossInTotal: "0",
    packetLossOutTotal: "0",
    pingMs: "20",
    idleTimeMs: "0",
  }), 0);
  const firstPanel = harness();
  renderConnectionInfo(firstPanel, report(1, {
    packetLossInTotal: "0",
    packetLossOutTotal: "0",
    pingMs: "20",
    idleTimeMs: "0",
  }), "en", { sampleAt: 0, trendHistory: history });
  assert.equal(disposeConnectionInfo(firstPanel), false);

  history.record(report(2, {
    packetLossInTotal: "0.01",
    packetLossOutTotal: "0.01",
    pingMs: "22",
    idleTimeMs: "0",
  }), 1_000);
  const nextPanel = harness();
  renderConnectionInfo(nextPanel, report(2, {
    packetLossInTotal: "0.01",
    packetLossOutTotal: "0.01",
    pingMs: "22",
    idleTimeMs: "0",
  }), "en", { sampleAt: 1_000, trendHistory: history });
  const ping = nextPanel.all().find(node => node.dataset?.graph === "main");
  const validPingSlots = ping.all().filter(node => /ts-graph-bar/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs" &&
    /(^| )valid($| )/.test(node.className));
  assert.equal(validPingSlots.length, 2);

  history.record(report(3, {
    packetLossInTotal: "0.02",
    packetLossOutTotal: "0.02",
    pingMs: "24",
    idleTimeMs: "0",
  }), 31_001);
  assert.equal(history.mainHistory(report(3, {})).samples.length, 1);
});

test("keeps file-transfer histories independent, active-only, and bounded to 90 seconds", () => {
  const history = new ConnectionInfoTrendHistory();
  history.record(
    report(1, { pingMs: "20", fileTransferBandwidthIn: "1024" }),
    0,
    { frequency: 0.5, fileTransferFrequency: 0.5 },
  );
  history.record(
    report(2, { pingMs: "21" }),
    2_000,
    { frequency: 0.5, fileTransferFrequency: 0.5 },
  );
  history.record(
    report(3, { pingMs: "22", fileTransferBandwidthIn: "2048" }),
    5_000,
    { frequency: 0.5, fileTransferFrequency: 0.5 },
  );

  const incoming = history.transferHistory(report(3, {}), "fileTransferBandwidthIn");
  assert.deepEqual(incoming.samples.map(sample => sample.sampleAt), [4_000, 5_000]);
  assert.equal(history.transferHistory(report(3, {}), "fileTransferBandwidthOut").samples.length, 0);
  assert.deepEqual(history.mainHistory(report(3, {})).samples.map(sample => sample.sampleAt), [0, 2_000, 5_000]);
  assert.deepEqual(
    history.mainHistory(report(3, {})).segments.map(segment => segment.startTime),
    [0, 5_000],
  );

  history.record(report(4, { pingMs: "23", fileTransferBandwidthIn: "4096" }), 96_000);
  assert.deepEqual(
    history.transferHistory(report(4, {}), "fileTransferBandwidthIn").samples.map(sample => sample.sampleAt),
    [96_000],
  );
});

test("copies the previous value into invalid gap slots while keeping them visually invalid", () => {
  const history = new ConnectionInfoTrendHistory();
  history.record(report(1, {
    packetLossInTotal: "0",
    packetLossOutTotal: "0",
    pingMs: "20",
    idleTimeMs: "0",
  }), 0, { frequency: 1 });
  history.record(report(2, {
    packetLossInTotal: "0.01",
    packetLossOutTotal: "0.01",
    idleTimeMs: "100",
  }), 2_000, { frequency: 1 });

  const trend = history.mainHistory(report(2, {}));
  assert.deepEqual(trend.samples.map(sample => sample.sampleAt), [0, 1_000, 2_000]);
  assert.equal(trend.samples[1].missing, true);
  assert.equal(trend.samples[1].dummy, true);
  assert.equal(trend.samples[1].stats.pingMs, "20");

  const panel = harness();
  renderConnectionInfo(panel, report(2, {
    packetLossInTotal: "0.01",
    packetLossOutTotal: "0.01",
    idleTimeMs: "100",
  }), "en", { sampleAt: 2_000, frequency: 1, trendHistory: history });
  const graph = panel.all().find(node => node.dataset?.graph === "main");
  const pingBars = graph.all().filter(node => /ts-graph-bar/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs");
  assert.deepEqual(
    pingBars.map(bar => bar.attributes.get("data-sample-valid")),
    ["true", "false", "false"],
  );
  const label = graph.all().find(node => /ts-graph-label-value/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs");
  assert.equal(label.textContent, "calculating");
});

test("suppresses the native linear scroll for 500 ms after a track change", () => {
  const history = new ConnectionInfoTrendHistory();
  for (const [sampleAt, ping] of [[0, "20"], [1_000, "21"], [2_000, "22"]]) {
    history.record(
      report(sampleAt / 1_000 + 1, { packetLossInTotal: "0", packetLossOutTotal: "0", pingMs: ping }),
      sampleAt,
      { frequency: 1 },
    );
  }
  const track = history.mainHistory(report(3, {}));
  track.trackChangedAt = 2_100;

  const panel = harness();
  renderConnectionInfo(panel, report(3, {
    packetLossInTotal: "0",
    packetLossOutTotal: "0",
    pingMs: "22",
  }), "en", { sampleAt: 2_000, trendHistory: history });
  let motion = panel.all().find(node => node.className === "workspace-connection-trend-layer" &&
    node.dataset.layer === "pingMs");
  assert.doesNotMatch(motion.attributes.get("style"), /transition:/);

  track.trackChangedAt = 0;
  renderConnectionInfo(panel, report(3, {
    packetLossInTotal: "0",
    packetLossOutTotal: "0",
    pingMs: "22",
  }), "en", { sampleAt: 2_000, trendHistory: history });
  motion = panel.all().find(node => node.className === "workspace-connection-trend-layer" &&
    node.dataset.layer === "pingMs");
  assert.match(motion.attributes.get("style"), /transition:all 1\.0000s linear/);
});

test("matches the native 260x182 four-layer graph and real segment widths", () => {
  const panel = harness();
  renderConnectionInfo(panel, report(1, {
    packetLossInTotal: "0",
    packetLossOutTotal: "0",
    pingMs: "20",
    idleTimeMs: "0",
  }), "en", { sampleAt: 1 });
  const nodes = panel.all();
  const graph = nodes.find(node => node.dataset?.graph === "main");
  const svg = graph.all().find(node => node.tagName === "SVG" && node.attributes.get("viewBox"));
  assert.equal(svg.attributes.get("viewBox"), "0 0 260 182");
  assert.equal(svg.attributes.get("preserveAspectRatio"), "xMidYMid meet");

  const layers = graph.all().filter(node => node.className === "ts-graph-layer");
  assert.deepEqual(layers.map(node => [node.dataset.layer, node.dataset.offsetY]), [
    ["packetLossInTotal", "0"],
    ["packetLossOutTotal", "52"],
    ["pingMs", "104"],
    ["idleTimeMs", "156"],
  ]);
  for (const layer of layers) {
    const key = layer.dataset.layer;
    const bars = layer.all().filter(node => /ts-graph-bar/.test(node.className));
    const lines = layer.all().filter(node => /ts-graph-line/.test(node.className));
    assert.equal(bars.length, 1, `${key} bars`);
    assert.equal(lines.length, 1, `${key} lines`);
    assert.equal(bars.some(node => /(^| )valid($| )/.test(node.className)), true);
    assert.equal(bars[0].attributes.get("width"), "8");
    const background = layer.all().find(node => node.className === "ts-graph-layer-background");
    assert.equal(background.attributes.get("width"), "258");
    assert.equal(background.attributes.get("height"), key === "idleTimeMs" ? "24" : "46");
  }

  const clips = graph.all().filter(node => node.tagName === "CLIPPATH");
  assert.deepEqual(clips.map(clip => clip.children[0].attributes.get("y")), ["2", "54", "106", "158"]);
  assert.ok(clips.every(clip => clip.children[0].attributes.get("width") === "256"));
});

function report(sampleNumber, stats, clid = 42) {
  return {
    schemaVersion: 1,
    collectedAt: sampleNumber,
    target: { clid, uid: "uid-" + clid, nickname: "Member", databaseId: "7" },
    client: { type: 0, platform: "Windows", version: "6.0.0", country: null },
    stats,
    unavailable: [],
  };
}

test("keeps one-second history, animates the native scroll interval, and inserts invalid gaps", () => {
  const panel = harness();
  renderConnectionInfo(panel, report(1, {
    packetLossInTotal: "0.01",
    packetLossOutTotal: "0.02",
    pingMs: "30",
    idleTimeMs: "500",
  }), "en", { sampleAt: 0, frequency: 1 });
  renderConnectionInfo(panel, report(2, {
    packetLossInTotal: "0.02",
    packetLossOutTotal: "0.04",
    pingMs: "33",
    idleTimeMs: "400",
  }), "en", { sampleAt: 1_000, frequency: 1 });

  let nodes = panel.all();
  let ping = nodes.find(node => node.dataset?.graph === "main");
  let layer = ping.all().find(node => node.className === "ts-graph-layer" && node.dataset.layer === "pingMs");
  let bars = layer.all().filter(node => /ts-graph-bar/.test(node.className));
  assert.equal(bars.length, 2);
  assert.equal(bars.filter(bar => /(^| )valid($| )/.test(bar.className)).length, 2);
  assert.equal(layer.attributes.get("style"), undefined);

  renderConnectionInfo(panel, report(3, {
    packetLossInTotal: "0.03",
    packetLossOutTotal: "0.05",
    pingMs: "35",
    idleTimeMs: "200",
  }), "en", { sampleAt: 2_000, frequency: 1 });
  nodes = panel.all();
  ping = nodes.find(node => node.dataset?.graph === "main");
  const motion = ping.all().find(node => node.className === "workspace-connection-trend-layer" &&
    node.dataset.layer === "pingMs");
  assert.doesNotMatch(motion.attributes.get("style"), /animation:/);
  assert.match(motion.attributes.get("style"), /transition:all 1\.0000s linear/);
  assert.equal(motion.attributes.get("data-shift-pixels"), "10");

  renderConnectionInfo(panel, report(4, {
    packetLossInTotal: "0.03",
    packetLossOutTotal: "0.05",
    idleTimeMs: "300",
  }), "en", { sampleAt: 4_000, frequency: 1 });
  nodes = panel.all();
  ping = nodes.find(node => node.dataset?.graph === "main");
  layer = ping.all().find(node => node.className === "ts-graph-layer" && node.dataset.layer === "pingMs");
  bars = layer.all().filter(node => /ts-graph-bar/.test(node.className));
  assert.equal(bars.length, 5);
  assert.deepEqual(
    bars.slice(-3).map(bar => bar.attributes.get("data-sample-valid")),
    ["true", "false", "false"],
  );
  const motionAfterGap = ping.all().find(node => node.className === "workspace-connection-trend-layer" &&
    node.dataset.layer === "pingMs");
  assert.equal(motionAfterGap.attributes.get("data-shift-pixels"), "20");
  const unavailablePing = nodes.find(node => /ts-graph-label-value/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs");
  assert.equal(unavailablePing.textContent, "calculating");
});

test("deduplicates rewrites, resets history for another member, and disposes on close", () => {
  const panel = harness();
  const stats = { packetLossInTotal: "0.01", packetLossOutTotal: "0.01", pingMs: "20", idleTimeMs: "0" };
  renderConnectionInfo(panel, report(1, stats), "en", { sampleAt: 0 });
  renderConnectionInfo(panel, report(1, { ...stats, pingMs: "21" }), "en", { sampleAt: 0 });
  let ping = panel.all().find(node => node.dataset?.graph === "main");
  assert.equal(ping.all().filter(node => /ts-graph-bar/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs" && /(^| )valid($| )/.test(node.className)).length, 1);

  renderConnectionInfo(panel, report(2, { ...stats, pingMs: "22" }, 99), "en", { sampleAt: 1_000 });
  ping = panel.all().find(node => node.dataset?.graph === "main");
  assert.equal(ping.all().filter(node => /ts-graph-bar/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs" && /(^| )valid($| )/.test(node.className)).length, 1);

  assert.equal(disposeConnectionInfo(panel), true);
  renderConnectionInfo(panel, report(3, stats), "en", { sampleAt: 2_000 });
  ping = panel.all().find(node => node.dataset?.graph === "main");
  assert.equal(ping.all().filter(node => /ts-graph-bar/.test(node.className) &&
    node.attributes.get("data-layer") === "pingMs" && /(^| )valid($| )/.test(node.className)).length, 1);
});
