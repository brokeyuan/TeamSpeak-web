import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");
const sharp = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/sharp");
const withQuery = require("E:/Workspace/.cache/ts6-parity-vm-20261203/query-isolated.cjs");

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const fixtureRoot = "E:/Workspace/.cache/ts6-parity-vm-20261203";
const artifactDirectory = join(repoRoot, "artifacts");
const baseUrl = process.env.TSWEB_BASE_URL || "http://127.0.0.1:2044/";
const serverAddress = process.env.TSWEB_LIVE_SERVER || "127.0.0.1:19985";
const resultPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-live-2044.json",
);
const screenshotPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-live-2044.png",
);
const offlineScreenshotPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-offline-live-2044.png",
);
const nativeScreenshotPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-native.png",
);
const webCropPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-web-crop.png",
);
const nativeCropPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-native-crop.png",
);
const diffCropPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-diff-crop.png",
);
const sideBySideCropPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-sideBySide-crop.png",
);
const webCheckerScreenshotPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-web-checker.png",
);
const nativeCheckerScreenshotPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-native-checker.png",
);
const webCheckerCropPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-web-checker-crop.png",
);
const nativeCheckerCropPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-native-checker-crop.png",
);
const diffCheckerCropPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-diff-checker-crop.png",
);
const sideBySideCheckerCropPath = join(
  artifactDirectory,
  "ts6-event-member-multi-select-sideBySide-checker-crop.png",
);
const menuBackdropId = "tsweb-ts6-menu-parity-backdrop";
const menuBackdrops = {
  solid: {
    backgroundColor: "rgb(96, 112, 128)",
    backgroundImage: "none",
    backgroundSize: "auto",
  },
  checker: {
    backgroundColor: "rgb(96, 112, 128)",
    backgroundImage:
      "repeating-conic-gradient(rgb(80 96 112) 0% 25%, rgb(112 128 144) 0% 50%)",
    backgroundSize: "8px 8px",
  },
};
const captureNative = process.env.TSWEB_CAPTURE_NATIVE === "1";
const nativeCdpUrl = process.env.TS6_CDP_URL || "http://127.0.0.1:39728";
const webLanguage = process.env.TSWEB_LANGUAGE || "zh_Hans";
const webTheme = process.env.TSWEB_THEME || "light";
const testChannelId = "1351";
const observerServerGroupId = 6;
const memberServerGroupId = 9;
const requiredMemberGroupPermissions = [
  { name: "b_client_ban_create", value: 1 },
  { name: "i_client_ban_max_bantime", value: -1 },
];
const runId = randomBytes(4).toString("hex");
const nicknames = {
  observer: `Multi Select Observer ${runId}`,
  selectedA: `Multi Select Alpha ${runId}`,
  selectedB: `Multi Select Beta ${runId}`,
  representative: `Multi Select Gamma ${runId}`,
};

const evidence = {
  startedAt: new Date().toISOString(),
  runId,
  baseUrl,
  serverAddress,
  isolatedPort: 19985,
  testChannelId,
  appearance: {
    webLanguage,
    webTheme,
  },
  fixture: {},
  source: {},
  clients: {},
  selection: {},
  eventMenu: {},
  native: {},
  offline: {},
  cleanup: {},
  pageErrors: {},
  consoleErrors: {},
  connectionDiagnostics: {},
  passed: false,
};

let browser;
let nativeBrowser;
let nativePage;
let nativeCdp;
let fixtureQuery;
const clients = {};
const privilegeKeys = {};
let memberGroupPermissionBackup;

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const stageStart = Date.now();

function stage(label) {
  console.error(`[${new Date().toISOString()}] +${((Date.now() - stageStart) / 1000).toFixed(1)}s ${label}`);
}

function assertNear(actual, expected, tolerance, message) {
  assert.equal(
    Math.abs(Number(actual) - expected) <= tolerance,
    true,
    `${message}: expected ${expected} ± ${tolerance}, received ${actual}`,
  );
}

function pngDimensions(buffer) {
  assert.equal(buffer.subarray(1, 4).toString("ascii"), "PNG", "Expected a PNG screenshot");
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

async function assertPngSize(path, expectedWidth = 1280, expectedHeight = 800) {
  const dimensions = pngDimensions(await readFile(path));
  assert.equal(dimensions.width, expectedWidth, `${path} width`);
  assert.equal(dimensions.height, expectedHeight, `${path} height`);
  return dimensions;
}

async function installMenuBackdrop(page, variant) {
  const backdrop = menuBackdrops[variant];
  assert.ok(backdrop, `Unknown menu backdrop ${variant}`);
  return page.evaluate(({ id, styles }) => {
    document.getElementById(id)?.remove();
    const element = document.createElement("div");
    element.id = id;
    element.dataset.parityBackdrop = "menu";
    Object.assign(element.style, {
      position: "fixed",
      inset: "0",
      zIndex: "999999",
      pointerEvents: "none",
      backgroundColor: styles.backgroundColor,
      backgroundImage: styles.backgroundImage,
      backgroundSize: styles.backgroundSize,
    });
    document.body.append(element);
    return new Promise(resolve => setTimeout(() => {
      const rect = element.getBoundingClientRect();
      resolve({
        variant: element.dataset.parityBackdrop,
        rect: [rect.x, rect.y, rect.width, rect.height],
        backgroundColor: getComputedStyle(element).backgroundColor,
        backgroundImage: getComputedStyle(element).backgroundImage,
        backgroundSize: getComputedStyle(element).backgroundSize,
      });
    }, 32));
  }, { id: menuBackdropId, styles: backdrop });
}

async function removeMenuBackdrop(page) {
  await page.evaluate(id => {
    document.getElementById(id)?.remove();
    return new Promise(resolve => setTimeout(resolve, 32));
  }, menuBackdropId);
}

async function captureWebMenuBackdrop(page, variant, path) {
  const overlay = await installMenuBackdrop(page, variant);
  try {
    await page.screenshot({ path, animations: "allow" });
  } finally {
    await removeMenuBackdrop(page);
  }
  return {
    variant,
    path,
    overlay,
    screenshotDimensions: await assertPngSize(path),
  };
}

async function captureNativeMenuBackdrop(variant, path) {
  const overlay = await installMenuBackdrop(nativePage, variant);
  let screenshot;
  try {
    screenshot = await nativeCdp.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
      clip: {
        x: 0,
        y: 0,
        width: 1280,
        height: 800,
        scale: 1,
      },
    });
  } finally {
    await removeMenuBackdrop(nativePage);
  }
  await writeFile(path, Buffer.from(screenshot.data, "base64"));
  return {
    variant,
    path,
    overlay,
    screenshotDimensions: await assertPngSize(path),
  };
}

async function cropMenuRegion(path, rect, outputPath) {
  const metadata = await sharp(path).metadata();
  const left = Math.max(0, Math.floor(rect[0]));
  const top = Math.max(0, Math.floor(rect[1]));
  const right = Math.min(
    metadata.width,
    Math.max(left + 1, Math.ceil(rect[0] + rect[2])),
  );
  const bottom = Math.min(
    metadata.height,
    Math.max(top + 1, Math.ceil(rect[1] + rect[3])),
  );
  const width = right - left;
  const height = bottom - top;
  const { data, info } = await sharp(path)
    .extract({ left, top, width, height })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile(outputPath);
  return {
    path: outputPath,
    source: path,
    rect,
    crop: { left, top, width, height },
    data,
    info,
  };
}

function pixelDifference(left, right, offset) {
  assert.equal(left.info.width, right.info.width, "Pixel-diff crop width");
  assert.equal(left.info.height, right.info.height, "Pixel-diff crop height");
  assert.equal(left.info.channels, right.info.channels, "Pixel-diff channel count");
  const { width, height, channels } = left.info;
  const totalPixels = width * height;
  const thresholds = [2, 4, 8, 16, 32, 64];
  const pixelsWithinThreshold = new Map(thresholds.map(threshold => [threshold, 0]));
  let differentPixels = 0;
  let totalAbsRgbDelta = 0;
  let maxChannelDelta = 0;
  const diff = Buffer.alloc(width * height * channels, 255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const leftOffset = (y * width + x) * channels;
      const rightX = x + offset.dx;
      const rightY = y + offset.dy;
      const inside = rightX >= 0 && rightX < width && rightY >= 0 && rightY < height;
      const rightOffset = inside
        ? (rightY * width + rightX) * channels
        : -1;
      let differs = !inside;
      let maximum = inside ? 0 : 255;
      let sum = inside ? 0 : 765;
      for (let channel = 0; channel < 3; channel++) {
        const delta = inside
          ? Math.abs(left.data[leftOffset + channel] - right.data[rightOffset + channel])
          : 255;
        if (delta !== 0) differs = true;
        maximum = Math.max(maximum, delta);
        sum += delta;
      }
      if (differs) differentPixels++;
      for (const threshold of thresholds) {
        if (maximum <= threshold) {
          pixelsWithinThreshold.set(
            threshold,
            pixelsWithinThreshold.get(threshold) + 1,
          );
        }
      }
      totalAbsRgbDelta += sum;
      maxChannelDelta = Math.max(maxChannelDelta, maximum);
      const intensity = Math.min(255, sum * 3);
      const diffOffset = (y * width + x) * channels;
      diff[diffOffset] = intensity;
      diff[diffOffset + 1] = intensity;
      diff[diffOffset + 2] = intensity;
      diff[diffOffset + 3] = 255;
    }
  }
  return {
    diff,
    differentPixels,
    totalPixels,
    exactMatchPercent: (totalPixels - differentPixels) / totalPixels * 100,
    thresholdMatchPercent: Object.fromEntries(
      thresholds.map(threshold => [
        String(threshold),
        pixelsWithinThreshold.get(threshold) / totalPixels * 100,
      ]),
    ),
    meanAbsRgbDelta: totalAbsRgbDelta / (totalPixels * 3),
    maxChannelDelta,
  };
}

async function measureMenuPixelDifference({
  webRect,
  nativeRect,
  webScreenshot,
  nativeScreenshot,
  webCrop,
  nativeCrop,
  diffCrop,
  sideBySideCrop,
}) {
  const [web, native] = await Promise.all([
    cropMenuRegion(webScreenshot, webRect, webCrop),
    cropMenuRegion(nativeScreenshot, nativeRect, nativeCrop),
  ]);
  assert.deepEqual(
    { width: web.info.width, height: web.info.height },
    { width: native.info.width, height: native.info.height },
    "Web and native menu crop dimensions",
  );
  const fixed = pixelDifference(web, native, { dx: 0, dy: 0 });
  let best = null;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const result = pixelDifference(web, native, { dx, dy });
      if (!best ||
          result.meanAbsRgbDelta < best.meanAbsRgbDelta ||
          (
            result.meanAbsRgbDelta === best.meanAbsRgbDelta &&
            result.differentPixels < best.differentPixels
          )) {
        best = { ...result, offset: { dx, dy } };
      }
    }
  }
  await sharp(fixed.diff, { raw: web.info })
    .png({ compressionLevel: 9 })
    .toFile(diffCrop);
  await sharp({
    create: {
      width: web.info.width * 2,
      height: web.info.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 1 },
    },
  })
    .composite([
      { input: web.path, left: 0, top: 0 },
      { input: native.path, left: web.info.width, top: 0 },
    ])
    .png({ compressionLevel: 9 })
    .toFile(sideBySideCrop);
  const imageHashes = Object.fromEntries(await Promise.all(
    [webScreenshot, nativeScreenshot, webCrop, nativeCrop, diffCrop, sideBySideCrop]
      .map(async path => [path, sha256(await readFile(path))]),
  ));
  return {
    runId,
    fullScreenshots: {
      web: { path: webScreenshot, width: 1280, height: 800, devicePixelRatio: 1 },
      native: { path: nativeScreenshot, width: 1280, height: 800, devicePixelRatio: 1 },
    },
    crop: {
      width: web.info.width,
      height: web.info.height,
      web: web.crop,
      native: native.crop,
      webPath: webCrop,
      nativePath: nativeCrop,
      diffPath: diffCrop,
      sideBySidePath: sideBySideCrop,
    },
    differentPixels: fixed.differentPixels,
    totalPixels: fixed.totalPixels,
    exactMatchPercent: fixed.exactMatchPercent,
    thresholdMatchPercent: fixed.thresholdMatchPercent,
    meanAbsRgbDelta: fixed.meanAbsRgbDelta,
    maxChannelDelta: fixed.maxChannelDelta,
    comparisonOffset: { dx: 0, dy: 0 },
    diagnosticBestOffset: {
      offset: best.offset,
      exactMatchPercent: best.exactMatchPercent,
      meanAbsRgbDelta: best.meanAbsRgbDelta,
    },
    imageHashes,
  };
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function tsQueryUnescape(value) {
  return String(value ?? "")
    .replace(/\\s/g, " ")
    .replace(/\\p/g, "|")
    .replace(/\\\//g, "/")
    .replace(/\\\\/g, "\\");
}

function parseRows(output) {
  if (!output) return [];
  return output.split("|").filter(Boolean).map(row => {
    const fields = {};
    for (const item of row.split(" ").filter(Boolean)) {
      const separator = item.indexOf("=");
      if (separator < 0) continue;
      fields[item.slice(0, separator)] = item.slice(separator + 1);
    }
    return fields;
  });
}

async function waitFor(test, label, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await test();
    if (value) return value;
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function query(label, command) {
  fixtureQuery ??= await withQuery.open(fixtureRoot);
  return fixtureQuery.send(label, command);
}

async function sourceEvidence() {
  const sourcePaths = [
    "public/js/main.js",
    "public/js/server-event-model.js",
    "public/js/server-information.js",
    "public/js/tree-selection.js",
    "public/js/workspace-actions.js",
    "public/css/workspace-actions.css",
    "server/src/session.ts",
    "server/src/workspace.ts",
  ];
  const sources = {};
  for (const sourcePath of sourcePaths) {
    sources[sourcePath] = sha256(await readFile(join(repoRoot, sourcePath)));
  }

  const served = {};
  for (const sourcePath of sourcePaths.filter(path => path.startsWith("public/"))) {
    const response = await fetch(new URL(sourcePath.replace(/^public\//, ""), baseUrl));
    assert.equal(response.ok, true, `Expected ${sourcePath} to be served`);
    const servedSha256 = sha256(await response.text());
    assert.equal(servedSha256, sources[sourcePath], `${sourcePath} served bytes differ`);
    served[sourcePath] = {
      status: response.status,
      sha256: servedSha256,
      matchesDisk: true,
    };
  }
  return { algorithm: "sha256", sources, served };
}

async function fixtureEvidence() {
  const serverInfo = await query("identify isolated multi-select fixture", "serverinfo");
  assert.match(serverInfo, /\bvirtualserver_port=19985\b/);
  assert.match(serverInfo, /\bvirtualserver_platform=Linux\b/);
  const listedChannel = parseRows(await query(
    "list multi-select event destination",
    "channellist",
  )).find(channel => channel.cid === testChannelId);
  assert.equal(listedChannel?.cid, testChannelId);
  const channelInfo = parseRows(await query(
    "read multi-select event destination",
    `channelinfo cid=${testChannelId}`,
  ))[0];
  assert.equal(
    tsQueryUnescape(channelInfo?.channel_name),
    tsQueryUnescape(listedChannel.channel_name),
  );
  return {
    queryTool: {
      path: join(fixtureRoot, "query-isolated.cjs"),
      sha256: sha256(await readFile(join(fixtureRoot, "query-isolated.cjs"))),
    },
    auth: {
      path: join(fixtureRoot, "query-auth.json"),
      sha256: sha256(await readFile(join(fixtureRoot, "query-auth.json"))),
    },
    server: {
      port: 19985,
      platform: "Linux",
      version: serverInfo.match(/\bvirtualserver_version=([^ ]+)/)?.[1] ?? "",
    },
    testChannelName: tsQueryUnescape(listedChannel.channel_name),
  };
}

async function prepareMemberGroupPermissions() {
  const rows = parseRows(await query(
    "read member group permissions",
    `servergrouppermlist sgid=${memberServerGroupId} -permsid`,
  ));
  const byName = new Map(rows.map(row => [row.permsid, row]));
  const backup = {};
  for (const permission of requiredMemberGroupPermissions) {
    const existing = byName.get(permission.name);
    backup[permission.name] = existing
      ? {
          value: Number(existing.permvalue),
          negated: Number(existing.permnegated),
          skip: Number(existing.permskip),
        }
      : null;
    await query(
      `grant ${permission.name}`,
      `servergroupaddperm sgid=${memberServerGroupId} ` +
        `permsid=${permission.name} permvalue=${permission.value} ` +
        "permnegated=0 permskip=0",
    );
  }
  return backup;
}

async function readMemberGroupPermissionFixture() {
  const rows = parseRows(await query(
    "verify member group permissions",
    `servergrouppermlist sgid=${memberServerGroupId} -permsid`,
  ));
  const fixture = Object.fromEntries(
    rows
      .filter(row => requiredMemberGroupPermissions.some(permission =>
        permission.name === row.permsid
      ))
      .map(row => [row.permsid, Number(row.permvalue)]),
  );
  for (const permission of requiredMemberGroupPermissions) {
    assert.equal(
      fixture[permission.name],
      permission.value,
      `Member group must expose ${permission.name}=${permission.value}`,
    );
  }
  return fixture;
}

async function restoreMemberGroupPermissions(backup) {
  if (!backup) return;
  for (const permission of requiredMemberGroupPermissions) {
    const previous = backup[permission.name];
    if (previous) {
      await query(
        `restore ${permission.name}`,
        `servergroupaddperm sgid=${memberServerGroupId} ` +
          `permsid=${permission.name} permvalue=${previous.value} ` +
          `permnegated=${previous.negated} permskip=${previous.skip}`,
      );
    } else {
      await query(
        `remove temporary ${permission.name}`,
        `servergroupdelperm sgid=${memberServerGroupId} ` +
          `permsid=${permission.name}`,
      );
    }
  }
}

async function createPrivilegeKey(label) {
  const serverGroupId = label === "observer"
    ? observerServerGroupId
    : memberServerGroupId;
  const output = await query(
    `create ${label} privilege key`,
    `tokenadd tokentype=0 tokenid1=${serverGroupId} tokenid2=0 ` +
      `tokendescription=tsweb-multi-event-${runId}-${label}`,
  );
  const token = output.match(/(?:^| )token=([^ ]+)/)?.[1];
  assert.match(token ?? "", /^[A-Za-z0-9+/=_-]{20,40}$/);
  return token;
}

async function deletePrivilegeKey(label, token) {
  if (!token) return { attempted: false, deleted: true };
  try {
    await query(`delete ${label} privilege key`, `tokendelete token=${token}`);
  } catch (error) {
    if (error.code === 3) {
      return {
        attempted: true,
        deleted: true,
        alreadyConsumed: true,
      };
    }
    throw error;
  }
  return { attempted: true, deleted: true };
}

async function clientInfoByClid(clid) {
  try {
    const rows = parseRows(await query(
      `read client ${clid}`,
      `clientinfo clid=${Number(clid)}`,
    ));
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

async function clientServerGroups(cldbid, label) {
  const rows = parseRows(await query(
    `read ${label} server groups`,
    `servergroupsbyclientid cldbid=${Number(cldbid)}`,
  ));
  return rows
    .map(row => Number(row.sgid))
    .filter(Number.isSafeInteger);
}

async function disconnectPage(page) {
  if (!page || page.isClosed()) return;
  const disconnect = page.locator(".directory-server-close:visible").first();
  const legacyDisconnect = page.locator("#disconnect-btn");
  if (await disconnect.isVisible().catch(() => false)) {
    const before = await page.evaluate(() => {
      const button = document.querySelector(".directory-server-close");
      const main = document.querySelector("#main-screen");
      const connect = document.querySelector("#connect-screen");
      return {
        buttonConnected: button?.isConnected,
        buttonDisabled: button?.disabled,
        buttonHidden: button?.hidden,
        buttonClass: button?.className,
        buttonStyle: button ? getComputedStyle(button).cssText : "",
        mainHidden: main?.hidden,
        connectHidden: connect?.hidden,
        activeElement: document.activeElement?.id,
      };
    });
    await disconnect.click({ force: true });
    await page.locator("#connect-btn").waitFor({ state: "visible" }).catch(() => {});
    await page.evaluate(value => {
      window.__tswebDisconnectProbe = value;
    }, before);
  } else if (await legacyDisconnect.isVisible().catch(() => false)) {
    await legacyDisconnect.click({ force: true });
    await page.locator("#connect-btn").waitFor({ state: "visible" }).catch(() => {});
  }
}

async function createTrackedPage(label, nickname) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    permissions: ["microphone"],
  });
  const page = await context.newPage();
  const receivedFrames = [];
  const sentFrames = [];
  evidence.pageErrors[label] = [];
  evidence.consoleErrors[label] = [];

  page.setDefaultTimeout(30_000);
  page.on("pageerror", error => evidence.pageErrors[label].push(error.message));
  page.on("console", message => {
    if (message.type() === "error") evidence.consoleErrors[label].push(message.text());
  });
  page.on("websocket", socket => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        receivedFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio and non-JSON frames are outside this contract.
      }
    });
    socket.on("framesent", ({ payload }) => {
      if (typeof payload !== "string") return;
      try {
        sentFrames.push(JSON.parse(payload));
      } catch {
        // Binary audio and non-JSON frames are outside this contract.
      }
    });
  });

  await page.addInitScript(() => {
    localStorage.setItem("tsweb_first_launch_complete_v1", "1");
    localStorage.setItem("tsweb_terms_version", "8");
  });
  await page.addInitScript(({ language, theme }) => {
    localStorage.setItem("tsweb_language", language);
    localStorage.setItem("tsweb_theme", theme);
  }, { language: webLanguage, theme: webTheme });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => document.fonts.ready);
  await page.locator("#f-nickname").waitFor({ state: "visible" });
  const address = page.locator("#f-addr");
  if (await address.isEditable()) {
    await address.fill(serverAddress);
  } else {
    assert.equal(
      (await address.inputValue()).trim(),
      serverAddress.replace(/:\d+$/, ""),
      "Locked server address must match the isolated fixture",
    );
  }
  await page.locator("#f-nickname").fill(nickname);
  const connectedStart = receivedFrames.length;
  await page.locator("#connect-btn").click();
  let connected;
  try {
    connected = await waitFor(
      async () => receivedFrames
        .slice(connectedStart)
        .find(frame => frame.type === "connected"),
      `${label} connected frame`,
    );
  } catch (error) {
    const screenshotPath = join(artifactDirectory, `ts6-connection-diagnostic-${label}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
    evidence.connectionDiagnostics[label] = {
      screenshotPath,
      receivedFrames,
      sentFrames,
      pageErrors: evidence.pageErrors[label],
      consoleErrors: evidence.consoleErrors[label],
      visibleText: (await page.locator("body").innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 2_000),
    };
    throw error;
  }
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor();
  return { context, page, connected, receivedFrames, sentFrames };
}

async function redeemPrivilegeKey(client, token) {
  const dialog = client.page.locator("#privilege-key-dialog");
  try {
    await dialog.waitFor({ state: "visible", timeout: 5_000 });
  } catch {
    throw new Error(`${client.page.url()} did not prompt for its privilege key`);
  }
  await dialog.locator("#privilege-key-input").fill(token);
  await dialog.locator("#privilege-key-apply").click();
  await dialog.waitFor({ state: "hidden" });
}

async function openServerEvents(page) {
  await page.locator("#server-name").click({ button: "right" });
  const serverMenu = page.locator(".workspace-action-menu:not([hidden])");
  await serverMenu.waitFor({ state: "visible" });
  const infoAction = serverMenu.locator('[data-action="info"]');
  await infoAction.waitFor({ state: "visible" });
  await infoAction.click();
  await page.locator("#server-information-workspace").waitFor({ state: "visible" });
  await page.locator("#server-information-events-mode").click();
  await page.locator("#server-information-events-panel").waitFor({ state: "visible" });
}

async function ensureServerEvents(page) {
  if (await page.locator("#server-information-events-panel").isVisible().catch(() => false)) {
    return;
  }
  await openServerEvents(page);
}

async function selectedKeys(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(
      "#channel-tree .tree-multi-selected[data-tree-key], " +
      "#client-list .tree-multi-selected[data-tree-key]",
    )]
      .map(node => node.dataset.treeKey)
      .filter((key, index, keys) => key && keys.indexOf(key) === index)
  );
}

async function selectMembers(page, memberClients) {
  const [first, second] = memberClients;
  const firstRow = page.locator(
    `#channel-tree [data-tree-key="m:${first.clid}"]:visible`,
  ).first();
  const secondRow = page.locator(
    `#channel-tree [data-tree-key="m:${second.clid}"]:visible`,
  ).first();
  await firstRow.waitFor();
  await secondRow.waitFor();
  await firstRow.click({ modifiers: ["Control"] });
  const afterFirst = await selectedKeys(page);
  await secondRow.click({ modifiers: ["Control"] });
  const afterSecond = await selectedKeys(page);
  const keys = await selectedKeys(page);
  evidence.selection = { afterFirst, afterSecond, final: keys };
  assert.deepEqual(keys, [`m:${first.clid}`, `m:${second.clid}`]);
  return keys;
}

async function eventMemberMention(page, nickname) {
  return waitFor(async () => {
    const mentions = page
      .locator(".ts-server-logs-client")
      .filter({ hasText: nickname });
    const count = await mentions.count();
    return count > 0 ? mentions.nth(count - 1) : null;
  }, `event mention for ${nickname}`);
}

async function menuSnapshot(menu) {
  return menu.evaluate(element => {
    const describePseudo = (node, pseudo) => {
      const style = getComputedStyle(node, pseudo);
      return {
        content: style.content,
        display: style.display,
        visibility: style.visibility,
        opacity: style.opacity,
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        backdropFilter: style.backdropFilter,
        filter: style.filter,
        mixBlendMode: style.mixBlendMode,
        isolation: style.isolation,
        border: style.border,
        borderRadius: style.borderRadius,
        boxShadow: style.boxShadow,
        transform: style.transform,
        zIndex: style.zIndex,
      };
    };
    const describe = node => {
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        tag: node.tagName,
        className: typeof node.className === "string" ? node.className : "",
        text: (node.textContent || "").replace(/\s+/g, " ").trim().slice(0, 300),
        rect: [rect.x, rect.y, rect.width, rect.height],
        display: style.display,
        visibility: style.visibility,
        opacity: style.opacity,
        color: style.color,
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        backdropFilter: style.backdropFilter,
        filter: style.filter,
        mixBlendMode: style.mixBlendMode,
        isolation: style.isolation,
        border: style.border,
        borderTopWidth: style.borderTopWidth,
        borderRightWidth: style.borderRightWidth,
        borderBottomWidth: style.borderBottomWidth,
        borderLeftWidth: style.borderLeftWidth,
        borderRadius: style.borderRadius,
        padding: style.padding,
        margin: style.margin,
        gap: style.gap,
        font: style.font,
        lineHeight: style.lineHeight,
        alignItems: style.alignItems,
        flexDirection: style.flexDirection,
        flexGrow: style.flexGrow,
        minWidth: style.minWidth,
        maxWidth: style.maxWidth,
        maxInlineSize: style.maxInlineSize,
        boxSizing: style.boxSizing,
        clientWidth: node.clientWidth,
        scrollWidth: node.scrollWidth,
        overflow: style.overflow,
        textOverflow: style.textOverflow,
        whiteSpace: style.whiteSpace,
        position: style.position,
        boxShadow: style.boxShadow,
        transform: style.transform,
        zIndex: style.zIndex,
        maskImage: style.maskImage,
        maskSize: style.maskSize,
        viewBox: typeof node.getAttribute === "function"
          ? node.getAttribute("viewBox")
          : null,
        href: node.querySelector?.("use")?.getAttribute("href") ?? null,
        transition: style.transition,
        animation: style.animation,
        hovered: node.matches(":hover"),
        focused: node === document.activeElement,
        before: describePseudo(node, "::before"),
        after: describePseudo(node, "::after"),
      };
    };
    const rows = [...element.querySelectorAll("button[data-action]")];
    const titleRow = element.querySelector(".workspace-menu-title");
    const titleBox = titleRow;
    return {
      viewport: {
        width: innerWidth,
        height: innerHeight,
        devicePixelRatio,
      },
      actions: rows.map(row => row.dataset.action),
      text: element.textContent.replace(/\s+/g, " ").trim(),
      root: describe(element),
      surface: describe(element.querySelector(".workspace-menu-surface")),
      title: describe(titleRow),
      titleBox: describe(titleBox),
      titleContainer: describe(titleRow?.querySelector(".tsv-item-container")),
      titleContent: describe(titleRow?.querySelector(".tsv-item-content")),
      titleText: describe(titleRow?.querySelector(".tsv-item-text")),
      titleTruncate: describe(titleRow?.querySelector(".tsv-text-truncate")),
      titleAccessory: describe(titleRow?.querySelector(".tsv-item-accessory")),
      titleHighlight: describe(titleRow?.querySelector(".tsv-item-highlight")),
      titleAvatar: describe(titleRow?.querySelector(".workspace-menu-title-avatar")),
      titleIcons: [...element.querySelectorAll(".workspace-menu-title svg[name]")]
        .map(icon => ({
          ...describe(icon),
          name: icon.getAttribute("name"),
        })),
      sections: [...element.querySelectorAll(".workspace-menu-section")].map(describe),
      sectionTitles: [...element.querySelectorAll(".workspace-menu-section-title")].map(describe),
      rows: rows.map(row => ({
        ...describe(row),
        icons: [...row.querySelectorAll("svg[name]")]
          .map(icon => icon.getAttribute("name")),
        badge: describe(row.querySelector(".workspace-menu-badge")),
        accessory: describe(row.querySelector(".workspace-menu-accessory")),
      })),
    };
  });
}

async function closeOpenMenu(page) {
  const menu = page.locator(".workspace-action-menu:not([hidden])");
  if (await menu.count()) {
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
  }
}

async function connectNativeClient() {
  nativeBrowser = await chromium.connectOverCDP(nativeCdpUrl);
  nativePage = nativeBrowser.contexts()
    .flatMap(context => context.pages())
    .find(candidate => candidate.url().startsWith("tsui://"));
  if (!nativePage) {
    throw new Error("Original TeamSpeak client UI page was not found");
  }
  nativeCdp = await nativePage.context().newCDPSession(nativePage);
  const nativeRuntime = await nativeCdp.send("Browser.getVersion");
  evidence.native.runtime = nativeRuntime;
  evidence.runtime = {
    ...evidence.runtime,
    native: nativeRuntime,
  };
  await nativeCdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await nativePage.waitForFunction(() =>
    document.querySelector(".ts-server-tree-item-leaf.client.self")
  );
  await nativePage.evaluate(() => document.fonts.ready);
  evidence.native.connected = true;
  evidence.native.cdpUrl = nativeCdpUrl;
  evidence.native.appearance = await nativePage.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return {
      htmlLang: document.documentElement.lang,
      htmlTheme: document.documentElement.dataset.theme || "",
      variables: Object.fromEntries([
        "--tsv-bg",
        "--tsv-shaded-bg",
        "--tsv-contrast-bg",
        "--tsv-font-color",
        "--tsv-font-subtitle-color",
        "--tsv-context-menu-border",
      ].map(name => [name, style.getPropertyValue(name).trim()])),
    };
  });
  evidence.native.viewport = await nativePage.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    devicePixelRatio,
    href: location.href,
  }));
}

function nativeMemberRow(nickname) {
  return nativePage.locator(".ts-server-tree-item-leaf.client")
    .filter({ hasText: nickname })
    .first();
}

async function nativeTreeSelectionSnapshot() {
  return nativePage.evaluate(() => {
    let selection = null;
    for (const element of document.querySelectorAll("*")) {
      const candidate = element.__vue__?.sc_handler?.selection;
      if (candidate) {
        selection = candidate;
        break;
      }
    }
    const items = Array.isArray(selection?.selectedItems)
      ? selection.selectedItems
      : [];
    return {
      available: Boolean(selection),
      selectedCount: items.length,
      selectedNicknames: items
        .map(item => item?.nickname ?? "")
        .filter(Boolean),
    };
  });
}

async function clearNativeTreeSelection() {
  const before = await nativeTreeSelectionSnapshot();
  await nativePage.evaluate(() => {
    for (const element of document.querySelectorAll("*")) {
      const selection = element.__vue__?.sc_handler?.selection;
      if (selection && typeof selection.clear === "function") {
        selection.clear();
        return;
      }
    }
    throw new Error("Original TeamSpeak tree selection model was not found");
  });
  await nativePage.waitForFunction(() => {
    for (const element of document.querySelectorAll("*")) {
      const selection = element.__vue__?.sc_handler?.selection;
      if (selection) {
        return (selection.selectedItems?.length ?? 0) === 0;
      }
    }
    return false;
  });
  const after = await nativeTreeSelectionSnapshot();
  return { before, after };
}

async function selectNativeMembers(memberClients) {
  const [first, second] = memberClients;
  const selectionReset = await clearNativeTreeSelection();
  const firstRow = nativeMemberRow(first.nickname);
  const secondRow = nativeMemberRow(second.nickname);
  await firstRow.waitFor({ state: "visible" });
  await secondRow.waitFor({ state: "visible" });
  await firstRow.click({ modifiers: ["Control"] });
  await secondRow.click({ modifiers: ["Control"] });
  const selection = await nativePage.evaluate(nicknames => {
    const describe = row => ({
      text: row.textContent.replace(/\s+/g, " ").trim(),
      classes: [...row.classList],
      selected:
        row.getAttribute("aria-selected") === "true" ||
        row.classList.contains("tsv-item-active-secondary") ||
        row.classList.contains("tsv-selected"),
      rect: (() => {
        const rect = row.getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height];
      })(),
    });
    return {
      rows: [...document.querySelectorAll(
        ".ts-server-tree-item-leaf.client",
      )]
        .filter(row => nicknames.some(nickname =>
          row.textContent.replace(/\s+/g, " ").trim() === nickname
        ))
        .map(describe),
      active: [...document.querySelectorAll(
        ".ts-server-tree-item-leaf.client",
      )]
        .filter(row =>
          row.getAttribute("aria-selected") === "true" ||
          row.classList.contains("tsv-item-active-secondary") ||
          row.classList.contains("tsv-selected")
        )
        .map(describe),
    };
  }, [first.nickname, second.nickname]);
  const model = await nativeTreeSelectionSnapshot();
  assert.deepEqual(
    model.selectedNicknames.slice().sort(),
    [first.nickname, second.nickname].sort(),
    "Native tree selection model must contain exactly the test members",
  );
  evidence.native.selectionReset = selectionReset;
  evidence.native.selection = { ...selection, model };
  return selection;
}

async function nativeEventMemberMention(nickname) {
  return waitFor(async () => {
    const mentions = nativePage
      .locator(".ts-server-logs-client")
      .filter({ hasText: nickname });
    const count = await mentions.count();
    return count > 0 ? mentions.nth(count - 1) : null;
  }, `original event mention for ${nickname}`);
}

async function nativeMenuSnapshot(menu) {
  return menu.evaluate(element => {
    const describePseudo = (node, pseudo) => {
      const style = getComputedStyle(node, pseudo);
      return {
        content: style.content,
        display: style.display,
        visibility: style.visibility,
        opacity: style.opacity,
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        backdropFilter: style.backdropFilter,
        filter: style.filter,
        mixBlendMode: style.mixBlendMode,
        isolation: style.isolation,
        border: style.border,
        borderRadius: style.borderRadius,
        boxShadow: style.boxShadow,
        transform: style.transform,
        zIndex: style.zIndex,
      };
    };
    const describe = node => {
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        tag: node.tagName,
        className: typeof node.className === "string" ? node.className : "",
        text: node.textContent.replace(/\s+/g, " ").trim().slice(0, 300),
        rect: [rect.x, rect.y, rect.width, rect.height],
        display: style.display,
        visibility: style.visibility,
        opacity: style.opacity,
        color: style.color,
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        backdropFilter: style.backdropFilter,
        filter: style.filter,
        mixBlendMode: style.mixBlendMode,
        isolation: style.isolation,
        border: style.border,
        borderTopWidth: style.borderTopWidth,
        borderRightWidth: style.borderRightWidth,
        borderBottomWidth: style.borderBottomWidth,
        borderLeftWidth: style.borderLeftWidth,
        borderRadius: style.borderRadius,
        padding: style.padding,
        margin: style.margin,
        gap: style.gap,
        font: style.font,
        lineHeight: style.lineHeight,
        alignItems: style.alignItems,
        flexDirection: style.flexDirection,
        flexGrow: style.flexGrow,
        minWidth: style.minWidth,
        maxWidth: style.maxWidth,
        overflow: style.overflow,
        textOverflow: style.textOverflow,
        whiteSpace: style.whiteSpace,
        position: style.position,
        boxShadow: style.boxShadow,
        transform: style.transform,
        zIndex: style.zIndex,
        maskImage: style.maskImage,
        maskSize: style.maskSize,
        viewBox: typeof node.getAttribute === "function"
          ? node.getAttribute("viewBox")
          : null,
        href: node.querySelector?.("use")?.getAttribute("href") ?? null,
        transition: style.transition,
        animation: style.animation,
        hovered: node.matches(":hover"),
        focused: node === document.activeElement,
        before: describePseudo(node, "::before"),
        after: describePseudo(node, "::after"),
      };
    };
    const titleRow = element.querySelector("li.tsv-item.ts-context-menu-title");
    const titleBox = titleRow;
    return {
      root: describe(element),
      list: describe(element.querySelector(".tsv-tool-menu") || element),
      title: describe(titleBox),
      titleRow: describe(titleRow),
      titleContainer: describe(titleRow?.querySelector(".tsv-item-container")),
      titleContent: describe(titleRow?.querySelector(".tsv-item-content")),
      titleText: describe(titleRow?.querySelector(".tsv-item-text")),
      titleTruncate: describe(titleRow?.querySelector(".tsv-text-truncate")),
      titleAccessory: describe(titleRow?.querySelector(".tsv-item-accessory")),
      titleHighlight: describe(titleRow?.querySelector(".tsv-item-highlight")),
      titleAvatar: describe(titleRow?.querySelector(".tsv-avatar")),
      titleIcons: [...element.querySelectorAll(
        "li.tsv-item.ts-context-menu-title svg[name]",
      )].map(icon => ({
        ...describe(icon),
        name: icon.getAttribute("name"),
      })),
      sections: [...element.querySelectorAll(".ts-tool-section")].map(describe),
      sectionTitles: [...element.querySelectorAll(
        ".ts-tool-section .ts-style-caption",
      )].map(describe),
      rows: [...element.querySelectorAll("li.tsv-item")].map(row => ({
        ...describe(row),
        icons: [...row.querySelectorAll("svg[name]")]
          .map(icon => icon.getAttribute("name")),
        accessory: row.querySelector(".tsv-item-accessory")
          ? describe(row.querySelector(".tsv-item-accessory"))
          : null,
      })),
    };
  });
}

async function captureNativeMultiSelectionMenu() {
  await nativePage.waitForFunction(() =>
    document.querySelector("#app")?.__vue__?.$root?.$router?.currentRoute?.fullPath
      ?.includes("ServerLog"),
    undefined,
    { timeout: 10_000 },
  ).catch(() => {});
  const selectionBefore = await selectNativeMembers([
    {
      nickname: nicknames.selectedA,
    },
    {
      nickname: nicknames.selectedB,
    },
  ]);
  const mention = await nativeEventMemberMention(nicknames.representative);
  let menu;
  let snapshot;
  const attempts = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    await mention.click({ button: "right" });
    menu = nativePage.locator(".ts-context-menu:visible").first();
    await menu.waitFor({ state: "visible", timeout: 20_000 });
    await delay(600);
    await nativePage.mouse.move(10, 10);
    await delay(100);
    snapshot = await nativeMenuSnapshot(menu);
    assert.equal(
      snapshot.rows.filter(row => row.hovered).length,
      0,
      "Original menu rows must be outside hover state during capture",
    );
    attempts.push({
      attempt,
      rowCount: snapshot.rows.length,
      sectionCount: snapshot.sections.length,
      text: snapshot.root.text,
    });
    if (snapshot.rows.length === 8 && snapshot.sections.length === 4) break;
    await nativePage.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
    await delay(250);
  }
  evidence.native.eventMenu = {
    selectionBefore,
    selectionReset: evidence.native.selectionReset,
    attempts,
    menu: snapshot,
  };
  assert.equal(snapshot.rows.length, 8, "Native multi-selection menu must expose title plus seven actions");
  assert.equal(snapshot.sections.length, 4, "Native multi-selection menu must expose four sections");
  const selectionDuringMenu = await nativePage.evaluate(nicknames => ({
    selected: [...document.querySelectorAll(
      ".ts-server-tree-item-leaf.client",
    )]
      .filter(row =>
        nicknames.some(nickname =>
          row.textContent.replace(/\s+/g, " ").trim() === nickname
        ) &&
        (
          row.getAttribute("aria-selected") === "true" ||
          row.classList.contains("tsv-item-active-secondary") ||
          row.classList.contains("tsv-selected")
        )
      )
      .map(row => row.textContent.replace(/\s+/g, " ").trim()),
  }), [nicknames.selectedA, nicknames.selectedB]);
  const backdrops = {
    solid: await captureNativeMenuBackdrop("solid", nativeScreenshotPath),
    checker: await captureNativeMenuBackdrop(
      "checker",
      nativeCheckerScreenshotPath,
    ),
  };
  await nativePage.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
  evidence.native.eventMenu = {
    selectionBefore,
    selectionDuringMenu,
    selectionReset: evidence.native.selectionReset,
    attempts,
    menu: snapshot,
    screenshot: nativeScreenshotPath,
    screenshotDimensions: backdrops.solid.screenshotDimensions,
    backdrops,
  };
}

function frameSummary(frame) {
  return {
    type: frame?.type,
    requestId: frame?.requestId,
    target: frame?.target,
    detailAvailable: frame?.detailAvailable,
    clientId: frame?.client?.id,
    clientUid: frame?.client?.uid,
    permissionHints: frame?.client?.permissionHints,
    actions: frame?.permissions?.actions,
    maxBanDuration: frame?.permissions?.maxBanDuration,
    memberPermissions: frame?.permissions?.member,
  };
}

await mkdir(artifactDirectory, { recursive: true });

try {
  stage("collect source evidence");
  evidence.source = await sourceEvidence();
  stage("collect fixture evidence");
  evidence.fixture = await fixtureEvidence();
  stage("prepare member group permissions");
  memberGroupPermissionBackup = await prepareMemberGroupPermissions();
  evidence.fixture.memberGroupPermissionOverrides = {
    temporary: Object.fromEntries(requiredMemberGroupPermissions.map(permission => [
      permission.name,
      permission.value,
    ])),
    priorValues: memberGroupPermissionBackup,
  };
  evidence.fixture.memberGroupAssignedPermissions =
    await readMemberGroupPermissionFixture();

  stage("create privilege keys");
  for (const label of Object.keys(nicknames)) {
    privilegeKeys[label] = await createPrivilegeKey(label);
  }

  if (captureNative) {
    stage("connect native TeamSpeak client");
    await connectNativeClient();
  }

  stage("launch web browser");
  browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  evidence.runtime = {
    ...evidence.runtime,
    web: {
      product: browser.browserType().name(),
      version: browser.version(),
    },
  };

  stage("create and connect web clients");
  for (const label of Object.keys(nicknames)) {
    stage(`create web client ${label}`);
    clients[label] = await createTrackedPage(label, nicknames[label]);
    stage(`redeem privilege key ${label}`);
    await redeemPrivilegeKey(clients[label], privilegeKeys[label]);
    stage(`resolve client and groups ${label}`);
    const database = await clientInfoByClid(clients[label].connected.clid);
    assert.equal(
      tsQueryUnescape(database?.client_nickname),
      nicknames[label],
      `${label} must resolve to its exact isolated client`,
    );
    evidence.clients[label] = {
      clid: Number(clients[label].connected.clid),
      cldbid: Number(database.client_database_id),
      uid: clients[label].connected.uid,
      nickname: nicknames[label],
    };
    const expectedServerGroupId = label === "observer"
      ? observerServerGroupId
      : memberServerGroupId;
    const serverGroups = await waitFor(
      async () => {
        const groups = await clientServerGroups(database.client_database_id, label);
        return groups.includes(expectedServerGroupId) ? groups : null;
      },
      `${label} server group ${expectedServerGroupId}`,
      5_000,
    );
    evidence.clients[label].serverGroups = serverGroups;
  }

  stage("wait for observer tree rows");
  const observer = clients.observer.page;
  const observerClient = clients.observer.connected;
  await Promise.all([
    waitFor(
      () => observer.locator(
        `#channel-tree [data-tree-key="m:${clients.selectedA.connected.clid}"]:visible`,
      ).count(),
      "observer sees selected member A",
    ),
    waitFor(
      () => observer.locator(
        `#channel-tree [data-tree-key="m:${clients.selectedB.connected.clid}"]:visible`,
      ).count(),
      "observer sees selected member B",
    ),
    waitFor(
      () => observer.locator(
        `#channel-tree [data-tree-key="m:${clients.representative.connected.clid}"]:visible`,
      ).count(),
      "observer sees representative member",
    ),
  ]);

  stage("select members and open server events");
  const selectionBefore = await selectMembers(observer, [
    clients.selectedA.connected,
    clients.selectedB.connected,
  ]);
  await openServerEvents(observer);

  stage("generate representative move event");
  const eventStart = clients.observer.receivedFrames.length;
  await query(
    "move third member for event-log representative",
    `clientmove clid=${clients.representative.connected.clid} cid=${testChannelId}`,
  );
  const representativeMove = await waitFor(
    async () => clients.observer.receivedFrames.slice(eventStart).find(frame =>
      frame.type === "clientMoved" &&
      Number(frame.id) === Number(clients.representative.connected.clid) &&
      String(frame.cid) === testChannelId
    ),
    "observer sees third member move",
  );

  stage("open event member menu");
  const mention = await eventMemberMention(observer, nicknames.representative);
  const requestStart = clients.observer.receivedFrames.length;
  const sentStart = clients.observer.sentFrames.length;
  await mention.click({ button: "right" });
  const menu = observer.locator(".workspace-action-menu:not([hidden])");
  await menu.waitFor({ state: "visible" });
  await delay(600);

  stage("wait for permission responses");
  const expectedClientIds = [
    clients.selectedA.connected.clid,
    clients.selectedB.connected.clid,
    clients.representative.connected.clid,
  ].map(Number);
  const requestSummary = () => ({
    sent: clients.observer.sentFrames
      .slice(sentStart)
      .filter(frame => ["itemDetails"].includes(frame.type))
      .map(frame => ({
        type: frame.type,
        requestId: frame.requestId,
        target: frame.target,
        includePermissions: frame.includePermissions,
      })),
    received: clients.observer.receivedFrames
      .slice(requestStart)
      .filter(frame => ["itemDetails"].includes(frame.type))
      .map(frame => ({
        type: frame.type,
        requestId: frame.requestId,
        target: frame.target,
        clientId: frame.client?.id,
        clientUid: frame.client?.uid,
        detailAvailable: frame.detailAvailable,
        hasPermissions: frame.permissions != null,
      })),
  });
  const permissionResponses = await waitFor(async () => {
    const rows = clients.observer.receivedFrames
      .slice(requestStart)
      .filter(frame => frame.type === "itemDetails" && frame.client?.id != null);
    return rows.length >= 3 ? rows : null;
  }, "permission responses for selected and representative members").catch(async error => {
    evidence.eventMenu.permissionTimeout = requestSummary();
    await observer.screenshot({
      path: join(artifactDirectory, "ts6-event-member-multi-select-permission-timeout-2044.png"),
      fullPage: true,
    }).catch(() => {});
    throw error;
  });
  const requestedTargets = clients.observer.sentFrames
    .slice(sentStart)
    .filter(frame => frame.type === "itemDetails")
    .map(frame => frame.target);
  const requestedClientIds = requestedTargets
    .filter(target => target?.kind === "member")
    .map(target => Number(target.id));
  for (const clientId of expectedClientIds) {
    assert.equal(
      requestedClientIds.includes(clientId),
      true,
      `Expected an itemDetails request for member ${clientId}`,
    );
  }

  const representativeClientId = Number(clients.representative.connected.clid);
  const representativePermissionResponse = permissionResponses.find(frame =>
    Number(frame.client?.id) === representativeClientId
  );
  evidence.eventMenu.permissionResponses = permissionResponses.map(frameSummary);
  evidence.eventMenu.representativeClientId = representativeClientId;
  assert.ok(
    representativePermissionResponse,
    `Expected permission details for menu representative ${representativeClientId}`,
  );
  assert.equal(
    representativePermissionResponse.permissions?.member?.canCreateBanIdentities,
    true,
    "Menu representative must allow creation of ban identities",
  );
  const representativeMaxBanDuration =
    representativePermissionResponse.permissions?.maxBanDuration;
  if (representativeMaxBanDuration !== undefined) {
    assert.equal(
      representativeMaxBanDuration,
      -1,
      "Menu representative must have unlimited ban duration",
    );
  }

  await observer.mouse.move(10, 10);
  await delay(100);
  const selectionDuringMenu = await selectedKeys(observer);
  const snapshot = await menuSnapshot(menu);
  evidence.eventMenu.menu = snapshot;
  evidence.eventMenu.hoverStateBeforeCapture = {
    hoveredRowCount: snapshot.rows.filter(row => row.hovered).length,
    focusedRowCount: snapshot.rows.filter(row => row.focused).length,
  };
  assert.equal(
    evidence.eventMenu.hoverStateBeforeCapture.hoveredRowCount,
    0,
    "Web menu rows must be outside hover state during capture",
  );
  assert.deepEqual(selectionDuringMenu, selectionBefore);
  assert.deepEqual(
    snapshot.viewport,
    { width: 1280, height: 800, devicePixelRatio: 1 },
    "Web menu viewport and device scale factor",
  );
  assert.deepEqual(
    snapshot.actions,
    [
      "deselect",
      "addToWhisperlist",
      "pokeSelected",
      "messageSelected",
      "kickSelectedFromChannel",
      "kickSelectedFromServer",
      "banSelected",
    ],
    "Multi-selection action order",
  );
  const maximumMenuWidth = Math.min(260, snapshot.viewport.width - 20);
  const widthDiagnostic = JSON.stringify({
    rootWidth: snapshot.root.rect[2],
    surfaceWidth: snapshot.surface.rect[2],
    maximumMenuWidth,
    viewport: snapshot.viewport,
  });
  assert.equal(
    snapshot.root.rect[2] <= maximumMenuWidth,
    true,
    `Multi-selection menu must stay inside viewport padding ${widthDiagnostic}`,
  );
  assertNear(snapshot.root.rect[3], 337.333333, 0.75, "Multi-selection menu height");
  assert.equal(
    snapshot.surface.rect[2] <= maximumMenuWidth,
    true,
    `Multi-selection surface must stay inside viewport padding ${widthDiagnostic}`,
  );
  assertNear(snapshot.surface.rect[3], 336, 0.75, "Multi-selection surface height");
  assertNear(snapshot.title.rect[3], 30, 0.01, "Multi-selection title height");
  assert.deepEqual(
    snapshot.sections.map(section => Math.round(section.rect[3] * 1000) / 1000),
    [49, 53, 79, 109],
    "Multi-selection section heights",
  );
  assert.deepEqual(
    snapshot.sectionTitles.map(section => Math.round(section.rect[3] * 1000) / 1000),
    [15, 15, 15, 15],
    "Multi-selection section-title heights",
  );
  assert.deepEqual(
    snapshot.rows.map(row => Math.round(row.rect[3] * 1000) / 1000),
    [30, 34, 30, 30, 30, 30, 30],
    "Multi-selection action-row heights",
  );
  assert.deepEqual(
    snapshot.rows.map(row => row.icons),
    [
      ["item-close"],
      ["add", "navigation-forward"],
      ["chat-poke-solid"],
      ["mode-chat"],
      ["item-leave"],
      ["item-leave"],
      ["item-leave"],
    ],
    "Multi-selection action icons",
  );
  assert.deepEqual(
    snapshot.titleIcons.map(icon => icon.name),
    ["client-detailed", "client-detailed-placeholder"],
    "Multi-selection title avatar layers",
  );
  for (const icon of snapshot.titleIcons.filter(icon => icon.name === "client-detailed-placeholder")) {
    assertNear(icon.rect[2], 22, 0.01, "Multi-selection title placeholder width");
    assertNear(icon.rect[3], 22, 0.01, "Multi-selection title placeholder height");
    assert.equal(
      icon.viewBox,
      "0 0 33 33",
      "Multi-selection title placeholder native SVG viewBox",
    );
  }
  assert.match(
    snapshot.titleAvatar?.maskImage ?? "",
    /contact_mask\.svg/,
    "Multi-selection title avatar contact mask",
  );
  assert.equal(
    snapshot.titleAvatar?.maskSize,
    "22px 22px",
    "Multi-selection title avatar contact mask size",
  );
  for (const row of snapshot.rows) {
    for (const icon of row.accessory ? [row.accessory] : []) {
      assertNear(icon.rect[2], 22, 0.01, "Multi-selection accessory width");
      assertNear(icon.rect[3], 22, 0.01, "Multi-selection accessory height");
    }
  }
  const expectedMenuText = webLanguage === "zh_Hans"
    ? ["多选", "取消选择所有客户端", "密语", "聊天", "审核"]
    : ["Multi Selection", "Deselect all Clients", "Whispering", "Chat", "Moderation"];
  for (const label of expectedMenuText) {
    assert.equal(
      snapshot.text.includes(label),
      true,
      `Expected multi-selection menu to contain ${label}`,
    );
  }
  assert.equal(snapshot.actions.includes("joinMember"), false);
  assert.equal(snapshot.actions.includes("findMember"), false);
  assert.equal(
    snapshot.actions.includes("banSelected"),
    true,
    "Multi-selection menu must contain Ban from Server",
  );

  evidence.selection = {
    before: selectionBefore,
    duringMenu: selectionDuringMenu,
    selectedClientIds: [clients.selectedA.connected.clid, clients.selectedB.connected.clid]
      .map(Number),
  };
  Object.assign(evidence.eventMenu, {
    permissionRequests: requestSummary(),
    representativeMove: {
      type: representativeMove.type,
      id: representativeMove.id,
      cid: representativeMove.cid,
      oldCid: representativeMove.oldCid,
    },
    requestedTargets,
    requestedClientIds,
    permissionResponses: permissionResponses.map(frameSummary),
    representativeBanContract: {
      clientId: representativeClientId,
      canCreateBanIdentities:
        representativePermissionResponse.permissions?.member?.canCreateBanIdentities,
      maxBanDuration: representativeMaxBanDuration,
      maxBanDurationAsserted: representativeMaxBanDuration !== undefined,
    },
    menu: snapshot,
  });
  evidence.eventMenu.backdrops = {
    solid: await captureWebMenuBackdrop(observer, "solid", screenshotPath),
    checker: await captureWebMenuBackdrop(
      observer,
      "checker",
      webCheckerScreenshotPath,
    ),
  };
  evidence.eventMenu.screenshotDimensions =
    evidence.eventMenu.backdrops.solid.screenshotDimensions;
  stage("capture multi-select menu and compare");
  if (captureNative) {
    stage("capture native multi-select menu");
    await captureNativeMultiSelectionMenu();
    const nativeMenu = evidence.native.eventMenu.menu;
    assert.equal(
      nativeMenu.root.maxWidth,
      "260px",
      "Original multi-selection menu runtime width cap",
    );
    assertNear(
      snapshot.root.rect[2],
      nativeMenu.root.rect[2],
      0.75,
      "Web and native multi-selection menu width",
    );
    assertNear(
      snapshot.root.rect[3],
      nativeMenu.root.rect[3],
      0.75,
      "Web and native multi-selection menu height",
    );
    assertNear(
      snapshot.surface.rect[2],
      nativeMenu.list.rect[2],
      0.75,
      "Web and native multi-selection surface width",
    );
    assertNear(
      snapshot.surface.rect[3],
      nativeMenu.list.rect[3],
      0.75,
      "Web and native multi-selection surface height",
    );
    assert.deepEqual(
      snapshot.sections.map(section => Math.round(section.rect[3] * 1000) / 1000),
      nativeMenu.sections.map(section => Math.round(section.rect[3] * 1000) / 1000),
      "Web and native multi-selection section heights",
    );
    assert.deepEqual(
      snapshot.sectionTitles.map(section => Math.round(section.rect[3] * 1000) / 1000),
      nativeMenu.sectionTitles.map(section => Math.round(section.rect[3] * 1000) / 1000),
      "Web and native multi-selection section-title heights",
    );
    assert.deepEqual(
      snapshot.rows.map(row => Math.round(row.rect[3] * 1000) / 1000),
      nativeMenu.rows.slice(1).map(row => Math.round(row.rect[3] * 1000) / 1000),
      "Web and native multi-selection action-row heights",
    );
    assert.equal(snapshot.root.color, nativeMenu.root.color, "Menu foreground color");
    assert.equal(snapshot.root.font, nativeMenu.root.font, "Menu root font");
    assert.equal(snapshot.title.color, nativeMenu.title.color, "Menu title color");
    assert.equal(snapshot.title.font, nativeMenu.title.font, "Menu title font");
    assert.equal(
      snapshot.sectionTitles[0].color,
      nativeMenu.sectionTitles[0].color,
      "Menu section-title color",
    );
    assert.equal(
      snapshot.sectionTitles[0].font,
      nativeMenu.sectionTitles[0].font,
      "Menu section-title font",
    );
    assert.equal(snapshot.rows[0].font, nativeMenu.rows[1].font, "Menu action font");
    assert.equal(snapshot.titleBox?.display, nativeMenu.title?.display, "Title box display");
    assert.equal(snapshot.titleBox?.padding, nativeMenu.title?.padding, "Title box padding");
    assert.equal(snapshot.titleBox?.alignItems, nativeMenu.title?.alignItems, "Title box alignment");
    assert.equal(snapshot.titleBox?.margin, nativeMenu.title?.margin, "Title box margin");
    assert.equal(snapshot.titleContainer?.display, nativeMenu.titleContainer?.display, "Title container display");
    assert.equal(snapshot.titleContent?.display, nativeMenu.titleContent?.display, "Title content display");
    assert.equal(
      snapshot.titleContent?.flexGrow,
      nativeMenu.titleContent?.flexGrow,
      "Title content flex growth",
    );
    assert.equal(snapshot.titleText?.display, nativeMenu.titleText?.display, "Title text display");
    assert.equal(snapshot.titleText?.margin, nativeMenu.titleText?.margin, "Title text margin");
    assert.equal(snapshot.titleTruncate?.overflow, nativeMenu.titleTruncate?.overflow, "Title truncation overflow");
    assert.equal(snapshot.titleTruncate?.textOverflow, nativeMenu.titleTruncate?.textOverflow, "Title text overflow");
    assert.equal(snapshot.titleTruncate?.whiteSpace, nativeMenu.titleTruncate?.whiteSpace, "Title white space");
    assert.equal(
      snapshot.titleAccessory?.position,
      nativeMenu.titleAccessory?.position,
      "Title accessory position",
    );
    assertNear(
      snapshot.titleAccessory?.rect?.[3] ?? 0,
      nativeMenu.titleAccessory?.rect?.[3] ?? 0,
      0.75,
      "Title accessory height",
    );
    assert.equal(
      snapshot.titleHighlight?.position,
      nativeMenu.titleHighlight?.position,
      "Title highlight position",
    );
    assert.equal(
      snapshot.titleHighlight?.backgroundColor,
      nativeMenu.titleHighlight?.backgroundColor,
      "Title highlight background",
    );
    stage("measure full-root pixel difference");
    evidence.pixelDiff = await measureMenuPixelDifference({
      webRect: snapshot.root.rect,
      nativeRect: nativeMenu.root.rect,
      webScreenshot: screenshotPath,
      nativeScreenshot: nativeScreenshotPath,
      webCrop: webCropPath,
      nativeCrop: nativeCropPath,
      diffCrop: diffCropPath,
      sideBySideCrop: sideBySideCropPath,
    });
    evidence.checkerPixelDiff = await measureMenuPixelDifference({
      webRect: snapshot.root.rect,
      nativeRect: nativeMenu.root.rect,
      webScreenshot: webCheckerScreenshotPath,
      nativeScreenshot: nativeCheckerScreenshotPath,
      webCrop: webCheckerCropPath,
      nativeCrop: nativeCheckerCropPath,
      diffCrop: diffCheckerCropPath,
      sideBySideCrop: sideBySideCheckerCropPath,
    });
    stage("completed full-root pixel difference");
  }
  stage("close menu and verify offline target");
  await closeOpenMenu(observer);
  await ensureServerEvents(observer);

  const representativeClid = Number(clients.representative.connected.clid);
  const representativeSentStart = clients.representative.sentFrames.length;
  const representativeReceivedStart = clients.representative.receivedFrames.length;
  const observerReceivedStart = clients.observer.receivedFrames.length;
  await disconnectPage(clients.representative.page);
  try {
    await waitFor(
      async () => (await clientInfoByClid(representativeClid)) === null,
      "representative disconnect",
    );
  } catch (error) {
    const clientRows = await query("inspect representative disconnect", "clientlist").catch(
      queryError => ({ error: queryError.message }),
    );
    evidence.offline.disconnectTimeout = {
      representativeSent: clients.representative.sentFrames.slice(representativeSentStart),
      representativeReceived: clients.representative.receivedFrames.slice(representativeReceivedStart),
      observerReceived: clients.observer.receivedFrames
        .slice(observerReceivedStart)
        .filter(frame => ["clientDisconnected", "clientMoved", "clients"].includes(frame.type)),
      clientRows,
      visibleText: (await clients.representative.page.locator("body").innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 1_500),
      disconnectProbe: await clients.representative.page
        .evaluate(() => window.__tswebDisconnectProbe ?? null)
        .catch(() => null),
    };
    throw error;
  }
  await observer.locator(
    `#channel-tree [data-tree-key="m:${representativeClid}"]`,
  ).waitFor({ state: "detached", timeout: 8_000 }).catch(() => {});
  await ensureServerEvents(observer);

  let offlineMention;
  try {
    offlineMention = await eventMemberMention(observer, nicknames.representative);
  } catch (error) {
    evidence.offline.mentionTimeout = {
      observerReceived: clients.observer.receivedFrames
        .slice(observerReceivedStart)
        .filter(frame => [
          "clientDisconnected",
          "clientMoved",
          "serverLogEvent",
        ].includes(frame.type)),
      eventPanelVisible: await observer
        .locator("#server-information-events-panel")
        .isVisible()
        .catch(() => false),
      eventRowCount: await observer.locator(".ts-server-logs-client").count().catch(() => 0),
      eventRows: await observer
        .locator(".ts-server-logs-client")
        .allTextContents()
        .catch(() => []),
      panelText: (await observer
        .locator("#server-information-events-panel")
        .innerText()
        .catch(() => ""))
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 3_000),
      visibleText: (await observer.locator("body").innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 3_000),
    };
    await observer.screenshot({
      path: join(artifactDirectory, "ts6-event-member-multi-select-offline-timeout-2044.png"),
      fullPage: true,
    }).catch(() => {});
    throw error;
  }
  await offlineMention.click({ button: "right" });
  await delay(800);
  const offlineMenuVisible = await observer
    .locator(".workspace-action-menu:not([hidden])")
    .isVisible()
    .catch(() => false);
  assert.equal(offlineMenuVisible, false, "Offline event members must not open a menu");
  assert.deepEqual(await selectedKeys(observer), selectionBefore);
  evidence.offline = {
    representativeClid,
    clientDisconnected: true,
    menuVisible: offlineMenuVisible,
    selection: await selectedKeys(observer),
  };
  await observer.screenshot({ path: offlineScreenshotPath, animations: "disabled" });
  evidence.offline.screenshotDimensions = await assertPngSize(offlineScreenshotPath);

  assert.deepEqual(evidence.pageErrors.observer, []);
  assert.deepEqual(evidence.pageErrors.selectedA, []);
  assert.deepEqual(evidence.pageErrors.selectedB, []);
  assert.deepEqual(evidence.pageErrors.representative, []);
  assert.deepEqual(evidence.consoleErrors.observer, []);
  assert.deepEqual(evidence.consoleErrors.selectedA, []);
  assert.deepEqual(evidence.consoleErrors.selectedB, []);
  assert.deepEqual(evidence.consoleErrors.representative, []);
  evidence.passed = true;
} catch (error) {
  stage(`failure: ${error.message}`);
  evidence.failure = {
    message: error.message,
    stack: error.stack,
  };
} finally {
  stage("cleanup");
  for (const [label, client] of Object.entries(clients)) {
    evidence.cleanup[`${label}Disconnect`] = await disconnectPage(client.page)
      .then(() => ({ attempted: true, disconnected: true }))
      .catch(disconnectError => ({
        attempted: true,
        disconnected: false,
        error: disconnectError.message,
      }));
  }
  for (const [label, client] of Object.entries(clients)) {
    const clid = Number(client.connected?.clid);
    if (!Number.isSafeInteger(clid)) continue;
    await query(
      `remove residual ${label} client`,
      `clientkick clid=${clid} reasonid=5 reasonmsg=tsweb_multi_event_cleanup`,
    ).catch(() => {});
  }
  try {
    await restoreMemberGroupPermissions(memberGroupPermissionBackup);
    evidence.cleanup.memberGroupPermissions = {
      attempted: true,
      restored: true,
    };
  } catch (restoreError) {
    evidence.cleanup.memberGroupPermissions = {
      attempted: true,
      restored: false,
      error: restoreError.message,
    };
    if (!evidence.failure) {
      evidence.failure = {
        message: `Could not restore member group permissions: ${restoreError.message}`,
        stack: restoreError.stack,
      };
    }
  }
  evidence.cleanup.privilegeKeys = {};
  for (const [label, token] of Object.entries(privilegeKeys)) {
    evidence.cleanup.privilegeKeys[label] = await deletePrivilegeKey(label, token)
      .catch(deleteError => ({
        attempted: true,
        deleted: false,
        error: deleteError.message,
      }));
  }
  await browser?.close().catch(() => {});
  await nativeBrowser?.close().catch(() => {});
  fixtureQuery?.close();
  evidence.finishedAt = new Date().toISOString();
  const temporaryResultPath = `${resultPath}.tmp`;
  await writeFile(temporaryResultPath, `${JSON.stringify(evidence, null, 2)}\n`);
  await rename(temporaryResultPath, resultPath);
  stage("wrote evidence artifact");
}

if (!evidence.passed) {
  throw new Error(evidence.failure?.message || "Multi-select event fixture failed");
}
console.log(JSON.stringify({
  passed: evidence.passed,
  resultPath,
  screenshotPath,
  offlineScreenshotPath,
  clients: evidence.clients,
  selected: evidence.selection,
  representativeRequests: evidence.eventMenu.requestedClientIds,
  pixelDiff: evidence.pixelDiff
    ? {
        exactMatchPercent: evidence.pixelDiff.exactMatchPercent,
        thresholdMatchPercent: evidence.pixelDiff.thresholdMatchPercent,
        differentPixels: evidence.pixelDiff.differentPixels,
        diagnosticBestOffset: evidence.pixelDiff.diagnosticBestOffset,
      }
    : null,
  checkerPixelDiff: evidence.checkerPixelDiff
    ? {
        exactMatchPercent: evidence.checkerPixelDiff.exactMatchPercent,
        thresholdMatchPercent:
          evidence.checkerPixelDiff.thresholdMatchPercent,
        differentPixels: evidence.checkerPixelDiff.differentPixels,
        diagnosticBestOffset:
          evidence.checkerPixelDiff.diagnosticBestOffset,
      }
    : null,
  offline: evidence.offline,
}, null, 2));
