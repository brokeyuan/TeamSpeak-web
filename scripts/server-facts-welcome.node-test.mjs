import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  formatExactDuration,
  formatServerBytes,
  momentHumanizeSeconds,
  momentRelativeSeconds,
  normalizeTransferQuota,
  parseServerConnection,
  relativeCreationLabel,
  resolveServerQuotas,
  safeHostButtonUrl,
  serverAddressLabel,
} from "../public/js/server-facts.js";
import {
  parseServerWelcomeBBCode,
  parseServerWelcomeImageTag,
  safeServerWelcomeUrl,
} from "../public/js/server-welcome.js";

test("server bytes and transfer usage preserve the native binary units", () => {
  assert.equal(formatServerBytes(0), "0 Bytes");
  assert.equal(formatServerBytes(1024), "1 KiB");
  assert.equal(formatServerBytes(1536), "1.5 KiB");
  assert.equal(formatServerBytes(0xffff_ffff_ffff_ffffn), "16 EiB");
  assert.equal(formatServerBytes(-1), "");

  const usage = resolveServerQuotas({
    monthlyDownloaded: "2048",
    monthlyUploaded: "1024",
    storageUsed: "1024",
    storageQuota: "4096",
    downloadQuota: "8192",
    uploadQuota: "4096",
  }).files;
  assert.deepEqual(usage, {
    downloaded: "2048",
    downloadQuota: "8192",
    storageQuota: "4096",
    stored: "1024",
    uploaded: "1024",
    uploadQuota: "4096",
  });
});

test("all four native transfer quota groups and nested input are retained", () => {
  const quotas = resolveServerQuotas({
    quotas: {
      attachments: { stored: 8, storageQuota: 16 },
      avatars: { stored: 2, storageQuota: 4 },
      files: {
        downloaded: 7,
        downloadQuota: 20,
        stored: 5,
        storageQuota: 10,
        uploaded: 3,
        uploadQuota: 10,
      },
      icons: { stored: 1, storageQuota: 2 },
    },
  });

  assert.equal(quotas.available, true);
  assert.equal(quotas.files.stored, "5");
  assert.equal(quotas.avatars.storageQuota, "4");
  assert.equal(quotas.icons.stored, "1");
  assert.equal(quotas.attachments.storageQuota, "16");
  assert.deepEqual(resolveServerQuotas(null), {
    attachments: null,
    available: false,
    avatars: null,
    files: null,
    icons: null,
  });
});

test("invalid quota integers are rejected rather than wrapped or rounded", () => {
  assert.equal(normalizeTransferQuota({ stored: -1, storageQuota: 1.5 }), null);
  assert.equal(normalizeTransferQuota({ stored: "not-a-number" }), null);
  assert.equal(
    normalizeTransferQuota({ stored: "9007199254740993" }).stored,
    "9007199254740993",
  );
});

test("server address labels follow the original address with optional port format", () => {
  assert.deepEqual(parseServerConnection("voice.example.test"), {
    address: "voice.example.test",
    displayAddress: "voice.example.test",
    port: 9987,
    serverLabel: "",
  });
  assert.equal(serverAddressLabel("voice.example.test", 10_000), "voice.example.test:10000");
  assert.equal(
    serverAddressLabel("[2001:db8::1]:10000", 9987, "Production"),
    "Production ([2001:db8::1]:10000)",
  );
  assert.equal(
    serverAddressLabel("ts3server://voice.example.test?port=10001&name=Events"),
    "Events (voice.example.test:10001)",
  );
  assert.deepEqual(parseServerConnection({ address: "[::1]", port: 9987 }), {
    address: "::1",
    displayAddress: "[::1]",
    port: 9987,
    serverLabel: "",
  });
});

test("host button links preserve the native external-scheme gate", () => {
  assert.equal(safeHostButtonUrl(""), null);
  assert.equal(safeHostButtonUrl("example.test/path"), null);
  assert.equal(safeHostButtonUrl("javascript:alert(1)"), null);
  assert.equal(safeHostButtonUrl("data:text/html,hello"), null);
  assert.equal(safeHostButtonUrl("file:///C:/secret.txt"), null);
  assert.equal(safeHostButtonUrl("http://example.test/help"), "http://example.test/help");
  assert.equal(safeHostButtonUrl("https://example.test/help"), "https://example.test/help");
});

test("the native server card never reads the legacy host button image", () => {
  const source = readFileSync(new URL("../public/js/server-facts.js", import.meta.url), "utf8");
  assert.equal(source.includes("hostButtonGfxUrl"), false);
  assert.equal(source.includes("hostButtonGlobeIcon()"), true);
  assert.equal(source.includes("M11 20.5C16.2467 20.5 20.5 16.2467 20.5 11"), true);
  assert.equal(source.includes("M1.5 11.5H20.5"), true);
});

test("Moment-style humanized seconds retain the native thresholds", () => {
  assert.equal(momentHumanizeSeconds(0), "a few seconds");
  assert.equal(momentHumanizeSeconds(44), "a few seconds");
  assert.equal(momentHumanizeSeconds(45), "a minute");
  assert.equal(momentHumanizeSeconds(90), "a minute");
  assert.equal(momentHumanizeSeconds(120), "2 minutes");
  assert.equal(momentHumanizeSeconds(3_600), "an hour");
  assert.equal(momentHumanizeSeconds(7_200), "2 hours");
  assert.equal(momentHumanizeSeconds(86_400), "a day");
  assert.equal(momentHumanizeSeconds(31_556_952), "a year");
  assert.equal(momentHumanizeSeconds(31_556_952, "zh-Hans"), "1 年");
});

test("relative creation labels and exact uptime split years and days", () => {
  assert.equal(momentRelativeSeconds(60), "in a minute");
  assert.equal(momentRelativeSeconds(-120), "2 minutes ago");
  assert.equal(relativeCreationLabel(100, 160), "a minute ago");
  assert.equal(relativeCreationLabel(100, 40), "in a minute");
  assert.equal(relativeCreationLabel(0, 100), "Unknown");
  assert.equal(
    formatExactDuration(31_556_952 + 86_400 + 3_661),
    "1 year 1 day 1 hour 1 minute 1 second",
  );
  assert.equal(
    formatExactDuration(31_556_952 + 86_400 + 3_661, "zh"),
    "1 年 1 天 1 小时 1 分钟 1 秒",
  );
});

test("welcome BBCode exposes images, ordered and unordered lists, and inline tags", () => {
  const parts = parseServerWelcomeBBCode(
    "[b]Hello[/b][list][*]One[*]Two[/list][list=1][*]First[/list][img=320x180 alt=Logo]https://example.test/a.png[/img]",
  );
  assert.deepEqual(parts.map(part => part.name), ["b", "list", "list", "img"]);
  assert.equal(parts[0].children[0], "Hello");
  assert.deepEqual(parts[1].children.map(item => item.name), ["*", "*"]);
  assert.equal(parts[2].arg, "1");
  assert.equal(parts[3].children[0], "https://example.test/a.png");
  assert.ok(parts[3].end > parts[3].start);
});

test("welcome links reject active and local schemes", () => {
  assert.equal(safeServerWelcomeUrl("javascript:alert(1)"), null);
  assert.equal(safeServerWelcomeUrl("data:text/html,hello"), null);
  assert.equal(safeServerWelcomeUrl("file:///etc/passwd", { image: true }), null);
  assert.equal(safeServerWelcomeUrl("example.test/path"), "https://example.test/path");
  assert.equal(safeServerWelcomeUrl("https://example.test/a.png", { image: true }), "https://example.test/a.png");
  assert.equal(
    safeServerWelcomeUrl("ts3image://channel/1/abc", { image: true }),
    "ts3image://channel/1/abc",
  );
});

test("welcome image dimensions are bounded and unsafe metadata is discarded", () => {
  assert.deepEqual(parseServerWelcomeImageTag("320x180"), {
    alt: "",
    height: "180px",
    width: "320px",
  });
  assert.deepEqual(parseServerWelcomeImageTag("width=100% height=50% alt=\"Banner\""), {
    alt: "Banner",
    height: "50%",
    width: "100%",
  });
  assert.deepEqual(parseServerWelcomeImageTag("99999x99999 width=absolute"), {
    alt: "",
    height: null,
    width: null,
  });
  assert.deepEqual(parseServerWelcomeImageTag("alt=\"bad\u0000\u001fvalue\""), {
    alt: "bad value",
    height: null,
    width: null,
  });
});

test("the welcome renderer contains no unsafe HTML sink", () => {
  const source = readFileSync(new URL("../public/js/server-welcome.js", import.meta.url), "utf8");
  assert.equal(source.includes("innerHTML"), false);
});
