import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { deflateSync } from "node:zlib";
import WebSocket from "ws";
import {
  classifyAvatarStoredFileLookupError,
  findAvatarStoredFileEntry,
} from "./avatar-live-readback.mjs";

const require = createRequire(import.meta.url);
const fixtureRoot =
  process.env.TS6_PARITY_ROOT || "E:/Workspace/.cache/ts6-parity-vm-20261203";
const query = require(`${fixtureRoot}/query-isolated.cjs`);
const cdpPort = Number(process.env.TS6_WEB_CDP_PORT || 9444);
const reconnectDelayMs = Number(process.env.TS6_AVATAR_RECONNECT_DELAY_MS || 30_000);
const artifactRoot =
  process.env.TS6_ARTIFACT_ROOT || "E:/Workspace/Brokeyuan/Web/ts-voice/artifacts";
const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "");
const evidence = {
  when: new Date().toISOString(),
  cdpPort,
  reconnectDelayMs,
  fixtureRoot,
  passed: {},
  failed: {},
  unverified: {},
  browser: {},
  server: {},
  screenshots: [],
};

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([size, typeBuffer, data, crc]);
}

function createPng(size = 64, extraBytes = 0, marker = "") {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  const scanlines = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    scanlines[row] = 0;
    for (let x = 0; x < size; x++) {
      const offset = row + 1 + x * 4;
      scanlines[offset] = Math.round((x / Math.max(1, size - 1)) * 255);
      scanlines[offset + 1] = Math.round((y / Math.max(1, size - 1)) * 255);
      scanlines[offset + 2] = 196;
      scanlines[offset + 3] = 255;
    }
  }
  const chunks = [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(scanlines)),
  ];
  if (extraBytes > 0) {
    const keyword = Buffer.from("Comment\0", "latin1");
    const markerBytes = Buffer.from(marker, "latin1");
    const text = Buffer.alloc(Math.max(extraBytes, keyword.length + markerBytes.length), 0x41);
    keyword.copy(text);
    markerBytes.copy(text, keyword.length);
    chunks.push(pngChunk("tEXt", text));
  }
  chunks.push(pngChunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

function createPngOfSize(size, totalBytes, marker = "") {
  const base = createPng(size);
  const minimumTextBytes = Buffer.byteLength("Comment\0", "latin1") +
    Buffer.byteLength(marker, "latin1");
  const extraBytes = totalBytes - base.length - 12;
  assert.equal(
    extraBytes >= minimumTextBytes,
    true,
    `PNG target ${totalBytes} bytes is too small for the timestamped text chunk`,
  );
  const png = createPng(size, extraBytes, marker);
  assert.equal(png.length, totalBytes, "Generated PNG did not match its target size");
  return png;
}

function parseRows(raw) {
  return String(raw || "").split("|").filter(Boolean).map(row => Object.fromEntries(
    row.trim().split(/\s+/).flatMap(part => {
      const split = part.indexOf("=");
      return split < 1 ? [] : [[part.slice(0, split), part.slice(split + 1)]];
    }),
  ));
}

function unescapeQuery(value = "") {
  return String(value).replace(/\\(.)/g, (_match, escaped) => {
    if (escaped === "s") return " ";
    if (escaped === "p") return "|";
    if (escaped === "n") return "\n";
    if (escaped === "r") return "\r";
    return escaped;
  });
}

function avatarStoredName(uid) {
  const bytes = Buffer.from(unescapeQuery(uid), "base64");
  const alphabet = "abcdefghijklmnop";
  let letters = "";
  for (const byte of bytes) {
    letters += alphabet[byte >> 4] + alphabet[byte & 15];
  }
  return `avatar_${letters}`;
}

function requireServerQuery(operation, description, command) {
  return query(fixtureRoot, send => send(description, command)).catch(error => {
    error.operation = operation;
    throw error;
  });
}

async function readClientAvatar(clid) {
  const info = await requireServerQuery("clientinfo", "avatar live clientinfo", `clientinfo clid=${clid}`);
  const uid = info.match(/client_unique_identifier=([^ ]+)/)?.[1];
  assert.match(uid || "", /^\S+$/, "TS3 did not return the client unique identifier");
  const database = await requireServerQuery(
    "clientgetdbidfromuid",
    "avatar live database identity",
    `clientgetdbidfromuid cluid=${uid}`,
  );
  const cldbid = database.match(/cldbid=(\d+)/)?.[1];
  assert.match(cldbid || "", /^\d+$/, "TS3 did not return the client database id");
  const details = parseRows(await requireServerQuery(
    "clientdbinfo",
    "avatar live database row",
    `clientdbinfo cldbid=${cldbid}`,
  ))[0];
  const storedName = avatarStoredName(uid);
  let storedFile = null;
  let storedFileError = null;
  try {
    storedFile = parseRows(await requireServerQuery(
      "ftgetfileinfo",
      "avatar live stored file",
      `ftgetfileinfo cid=0 cpw= name=/${storedName}`,
    ))[0] || null;
  } catch (error) {
    const outcome = classifyAvatarStoredFileLookupError(error);
    storedFileError = outcome.error;
  }
  let storedDirectoryEntry = null;
  let storedDirectoryError = null;
  try {
    const directoryRows = parseRows(await requireServerQuery(
      "ftgetfilelist",
      "avatar live stored directory",
      "ftgetfilelist cid=0 cpw= path=/",
    ));
    storedDirectoryEntry = findAvatarStoredFileEntry(directoryRows, storedName);
  } catch (error) {
    storedDirectoryError = {
      code: error.code || null,
      message: error.message,
    };
  }
  return {
    clid: String(clid),
    uid,
    cldbid,
    nickname: unescapeQuery(details?.client_nickname),
    flagAvatar: unescapeQuery(details?.client_flag_avatar),
    storedName,
    storedFile,
    storedFileMissing: storedDirectoryEntry === null && storedDirectoryError === null,
    storedFileError,
    storedDirectoryEntry,
    storedDirectoryError,
    base64HashClientUID: details?.client_base64HashClientUID || "",
  };
}

async function openCdp() {
  const targets = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then(response => response.json());
  const target = targets.find(entry =>
    entry.type === "page" && entry.url.includes("://127.0.0.1:")
  );
  if (!target) throw new Error("The 2031 web client CDP target is missing");
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const listeners = new Map();
  let nextId = 1;
  socket.on("message", raw => {
    const message = JSON.parse(raw.toString());
    if (message.id) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) request?.reject(new Error(message.error.message));
      else request?.resolve(message.result);
      return;
    }
    for (const listener of listeners.get(message.method) || []) listener(message.params);
  });
  await new Promise((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const on = (method, listener) => {
    const current = listeners.get(method) || [];
    current.push(listener);
    listeners.set(method, current);
    return () => listeners.set(method, current.filter(item => item !== listener));
  };
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    }
    return result.result.value;
  };
  const screenshot = async name => {
    await evaluate("new Promise(resolve => setTimeout(resolve, 100))");
    const { data } = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    const path = `${artifactRoot}/${name}`;
    writeFileSync(path, Buffer.from(data, "base64"));
    evidence.screenshots.push(path);
    return path;
  };
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  return { socket, send, on, evaluate, screenshot };
}

async function waitFor(fn, label, timeout = 20_000) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeout) {
    try {
      last = await fn();
      if (last) return last;
    } catch (error) {
      last = { error: error.message };
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`${label} timed out: ${JSON.stringify(last)}`);
}

function browserUploadExpression(base64, fileName) {
  return `(async () => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    let settingsButton = document.querySelector("[data-open-settings]");
    if (!settingsButton) throw new Error("Settings button missing");
    if (document.querySelector("#settings-dialog")?.open !== true) {
      settingsButton.click();
      await wait(300);
    }
    document.querySelector('[data-setting-tab="account"]')?.click();
    await wait(100);
    const input = document.querySelector("[data-account-avatar-input]");
    if (!input) throw new Error("Avatar input missing");
    if (input.disabled) throw new Error("Avatar input is disabled");
    const binary = atob(${JSON.stringify(base64)});
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], ${JSON.stringify(fileName)}, { type: "image/png" }));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return { dispatched: true, bytes: bytes.length };
  })()`;
}

function avatarUiStateExpression() {
  return `(() => {
    const card = document.querySelector("[data-account-avatar-card]");
    const preview = document.querySelector("[data-account-avatar-image]");
    const message = document.querySelector("[data-account-avatar-message]");
    const progress = document.querySelector("[data-account-avatar-progress]");
    const deleteButton = document.querySelector("[data-account-avatar-delete]");
    const confirm = document.querySelector("[data-account-avatar-confirm]");
    const bridge = globalThis.TSWEB_CLIENT_AVATAR_BRIDGE?.getState?.() || null;
    const row = [...document.querySelectorAll(".tree-person.client[data-client-id]")]
      .find(node => node.classList.contains("self"));
    return {
      connected: bridge?.connected === true,
      clid: row?.dataset.clientId || "",
      bridge,
      cardHidden: card?.hidden,
      previewHidden: preview?.hidden,
      previewComplete: preview?.complete,
      previewNaturalWidth: preview?.naturalWidth || 0,
      message: (message?.textContent || "").trim(),
      messageClass: message?.className || "",
      messageHidden: message?.hidden,
      progressHidden: progress?.hidden,
      progress: progress?.querySelector("progress")?.value ?? null,
      deleteHidden: deleteButton?.hidden,
      confirmHidden: confirm?.hidden,
      settingsOpen: document.querySelector("#settings-dialog")?.open === true,
      bodyError: [
        ...document.querySelectorAll("[role=alert], .ts-notification-error, .settings-account-avatar-message.is-error")
      ].map(node => (node.textContent || "").trim()).filter(Boolean).slice(0, 8),
    };
  })()`;
}

async function run() {
  mkdirSync(artifactRoot, { recursive: true });
  await query(fixtureRoot, async () => {});
  const cdp = await openCdp();
  try {
    const avatarNetwork = [];
    cdp.on("Network.requestWillBeSent", event => {
      if (!event.request?.url?.includes("/api/avatar-upload/")) return;
      avatarNetwork.push({
        event: "request",
        method: event.request.method,
        url: event.request.url,
        postDataLength: event.request.postData?.length ?? 0,
      });
    });
    cdp.on("Network.responseReceived", event => {
      if (!event.response?.url?.includes("/api/avatar-upload/")) return;
      avatarNetwork.push({
        event: "response",
        status: event.response.status,
        mimeType: event.response.mimeType,
        url: event.response.url,
      });
    });
    cdp.on("Network.loadingFailed", event => {
      avatarNetwork.push({
        event: "failed",
        errorText: event.errorText,
        canceled: event.canceled,
      });
    });
    const initialUi = await cdp.evaluate(avatarUiStateExpression());
    assert.equal(initialUi.connected, true, "2031 browser is not connected to the isolated TS3");
    assert.match(initialUi.clid, /^\d+$/, "The browser self client id is unavailable");
    evidence.browser.initial = initialUi;
    evidence.server.before = await readClientAvatar(initialUi.clid);
    await cdp.screenshot(`avatar-e2e-before-${stamp}.png`);

    // A timestamped ancillary chunk makes every run upload different bytes, so
    // the saved notification remains observable when the account already has
    // an avatar.
    const avatar = createPngOfSize(64, 9_347, stamp);
    const avatarMd5 = createHash("md5").update(avatar).digest("hex");
    evidence.browser.uploadFixture = {
      bytes: avatar.length,
      md5: avatarMd5,
      contentType: "image/png",
    };
    const uploadNetworkStart = avatarNetwork.length;
    const uploadedInput = await cdp.evaluate(browserUploadExpression(
      avatar.toString("base64"),
      "avatar-live-e2e.png",
    ));
    assert.equal(uploadedInput.bytes, avatar.length);
    const afterUploadUi = await waitFor(async () => {
      const state = await cdp.evaluate(avatarUiStateExpression());
      const networkCompleted = avatarNetwork.slice(uploadNetworkStart).some(item =>
        item.event === "response" && item.status >= 200 && item.status < 300
      );
      if (
        state.message &&
        (/failed|unavailable|denied|invalid|conflict|permission/i.test(state.message) ||
          state.messageClass?.includes("is-error"))
      ) {
        return state;
      }
      return networkCompleted &&
        state.progressHidden === true &&
        state.message === "Avatar changes saved" &&
        state.bridge?.hasAvatar === true &&
        state.previewComplete === true
        ? state
        : null;
    }, "avatar upload UI completion", 45_000);
    evidence.browser.afterUpload = afterUploadUi;
    evidence.browser.avatarNetwork = avatarNetwork;
    await cdp.screenshot(`avatar-e2e-uploaded-${stamp}.png`);
    assert.equal(afterUploadUi.bridge.hasAvatar, true, "Browser did not report a committed avatar");
    assert.equal(afterUploadUi.previewNaturalWidth > 0, true, "Avatar preview did not decode");
    assert.equal(afterUploadUi.message, "Avatar changes saved");
    const afterUploadServer = await waitFor(async () => {
      const row = await readClientAvatar(initialUi.clid);
      return row.flagAvatar === avatarMd5 ? row : null;
    }, "TS3 avatar flag readback");
    evidence.server.afterUpload = afterUploadServer;
    assert.equal(afterUploadServer.flagAvatar, avatarMd5);
    assert.equal(Number(afterUploadServer.storedFile?.size), avatar.length);
    assert.equal(afterUploadServer.storedFileError, null);
    evidence.passed.uploadAndReadback = true;

    const maxBytes = Number(afterUploadUi.bridge.maxBytes);
    assert.equal(Number.isSafeInteger(maxBytes) && maxBytes > 0, true, "Avatar size limit was not reported");
    const boundaryAvatar = createPngOfSize(64, maxBytes, `${stamp}-limit`);
    const boundaryMd5 = createHash("md5").update(boundaryAvatar).digest("hex");
    evidence.browser.boundaryFixture = {
      bytes: boundaryAvatar.length,
      md5: boundaryMd5,
      maxBytes,
    };
    const boundaryNetworkStart = avatarNetwork.length;
    await cdp.evaluate(browserUploadExpression(
      boundaryAvatar.toString("base64"),
      "avatar-at-limit.png",
    ));
    const boundaryUi = await waitFor(async () => {
      const state = await cdp.evaluate(avatarUiStateExpression());
      const networkCompleted = avatarNetwork.slice(boundaryNetworkStart).some(item =>
        item.event === "response" && item.status >= 200 && item.status < 300
      );
      return networkCompleted &&
        state.progressHidden === true &&
        state.message === "Avatar changes saved" &&
        state.bridge?.hasAvatar === true &&
        state.previewComplete === true
        ? state
        : null;
    }, "avatar maximum-size upload", 45_000);
    evidence.browser.maximumSizeAccepted = boundaryUi;
    const boundaryServer = await waitFor(async () => {
      const row = await readClientAvatar(initialUi.clid);
      return row.flagAvatar === boundaryMd5 ? row : null;
    }, "TS3 maximum-size avatar readback");
    evidence.server.afterMaximumSize = boundaryServer;
    assert.equal(Number(boundaryServer.storedFile?.size), maxBytes);
    evidence.passed.maximumSizeAccepted = true;

    const oversized = createPngOfSize(32, maxBytes + 1, `${stamp}-oversize`);
    assert.equal(oversized.length > maxBytes, true, "Oversize fixture did not exceed the server limit");
    const oversizeNetworkStart = avatarNetwork.length;
    await cdp.evaluate(browserUploadExpression(oversized.toString("base64"), "avatar-too-large.png"));
    const tooLargeUi = await waitFor(async () => {
      const state = await cdp.evaluate(avatarUiStateExpression());
      return /exceeds the server limit/i.test(state.message || "") && state.progressHidden === true
        ? state
        : null;
    }, "avatar size rejection", 20_000);
    evidence.browser.tooLarge = tooLargeUi;
    assert.equal(
      avatarNetwork.slice(oversizeNetworkStart).length,
      0,
      "An oversized avatar reached the upload endpoint",
    );
    await cdp.screenshot(`avatar-e2e-too-large-${stamp}.png`);
    evidence.server.afterTooLarge = await readClientAvatar(initialUi.clid);
    assert.equal(evidence.server.afterTooLarge.flagAvatar, boundaryMd5);
    evidence.passed.sizeLimitRejected = true;

    const deleteOpened = await cdp.evaluate(`(() => {
      const button = document.querySelector("[data-account-avatar-delete]");
      if (!button || button.hidden || button.disabled) return false;
      button.click();
      return true;
    })()`);
    assert.equal(deleteOpened, true, "Delete Avatar was not actionable");
    await waitFor(() => cdp.evaluate(`(() =>
      document.querySelector("[data-account-avatar-confirm]")?.hidden === false
    )()`), "avatar delete confirmation");
    await cdp.screenshot(`avatar-e2e-delete-confirm-${stamp}.png`);
    await cdp.evaluate(`document.querySelector("[data-account-avatar-delete-confirm]")?.click()`);
    const afterDeleteUi = await waitFor(async () => {
      const state = await cdp.evaluate(avatarUiStateExpression());
      return state.message === "Avatar deleted" &&
        state.progressHidden === true &&
        state.bridge?.hasAvatar === false
        ? state
        : null;
    }, "avatar deletion UI completion");
    evidence.browser.afterDelete = afterDeleteUi;
    const afterDeleteServer = await waitFor(async () => {
      const row = await readClientAvatar(initialUi.clid);
      return row.flagAvatar === "" ? row : null;
    }, "TS3 avatar deletion readback");
    evidence.server.afterDelete = afterDeleteServer;
    assert.equal(afterDeleteServer.flagAvatar, "");
    assert.equal(afterDeleteServer.storedFile, null);
    assert.equal(afterDeleteServer.storedFileMissing, true);
    assert.equal(afterDeleteServer.storedDirectoryEntry, null);
    assert.equal(afterDeleteServer.storedDirectoryError, null);
    await cdp.screenshot(`avatar-e2e-deleted-${stamp}.png`);
    evidence.passed.deleteAndReadback = true;

    const disconnectUi = await cdp.evaluate(`(() => {
      const disconnect = document.querySelector("#disconnect-btn");
      if (!disconnect) return { clicked: false, reason: "missing" };
      const visible = disconnect.offsetParent !== null || getComputedStyle(disconnect).display !== "none";
      disconnect.click();
      return { clicked: true, visible };
    })()`);
    evidence.browser.disconnect = disconnectUi;
    await waitFor(() => cdp.evaluate(`(() => ({
      bridge: globalThis.TSWEB_CLIENT_AVATAR_BRIDGE?.getState?.() || null,
      entry: document.querySelector("#connect-screen")?.hidden === false ||
        document.querySelector("#entry-stage-connect")?.hidden === false,
    }))()`).then(state => state?.bridge?.connected === false), "web disconnect");
    evidence.browser.afterDisconnect = await cdp.evaluate(avatarUiStateExpression());
    evidence.server.afterDisconnect = await readClientAvatar(initialUi.clid).catch(error => ({
      unavailable: true,
      code: error.code || null,
      message: error.message,
    }));
    evidence.passed.disconnectInvalidatesSession = true;

    const reconnectFormReady = await waitFor(() => cdp.evaluate(`(() => {
      const button = document.querySelector("#connect-btn");
      const form = button?.closest("form");
      if (!button || !form || button.disabled) return false;
      const buttonStyle = getComputedStyle(button);
      const formStyle = getComputedStyle(form);
      return buttonStyle.display !== "none" &&
        buttonStyle.visibility !== "hidden" &&
        formStyle.display !== "none" &&
        formStyle.visibility !== "hidden" &&
        button.offsetParent !== null;
    })()`), "guest connection form after disconnect", 15_000);
    assert.equal(reconnectFormReady, true, "The guest connection form did not reappear after disconnect");
    // TS3 counts the just-closed client as an IP clone for a short grace period.
    // Reconnecting immediately intermittently fails with "too many clones".
    await new Promise(resolve => setTimeout(resolve, reconnectDelayMs));
    const reconnectSubmitted = await cdp.evaluate(`(() => {
      const button = document.querySelector("#connect-btn");
      const form = button?.closest("form");
      const address = form?.querySelector("#f-addr");
      const nickname = form?.querySelector("#f-nickname");
      if (!form || !address || !nickname) return false;
      address.value = "127.0.0.1:19985";
      address.dispatchEvent(new Event("input", { bubbles: true }));
      address.dispatchEvent(new Event("change", { bubbles: true }));
      nickname.value = "Web Parity 2031 640179";
      nickname.dispatchEvent(new Event("input", { bubbles: true }));
      nickname.dispatchEvent(new Event("change", { bubbles: true }));
      form.requestSubmit();
      return true;
    })()`);
    assert.equal(reconnectSubmitted, true, "The saved guest connection could not be submitted");
    const afterReconnectUi = await waitFor(async () => {
      const state = await cdp.evaluate(avatarUiStateExpression());
      return state.connected === true &&
        /^\d+$/.test(state.clid) &&
        state.bridge?.hasAvatar === false &&
        state.previewHidden === true
        ? state
        : null;
    }, "web reconnect without avatar", 45_000);
    evidence.browser.afterReconnect = afterReconnectUi;
    evidence.server.afterReconnect = await waitFor(async () => {
      const row = await readClientAvatar(afterReconnectUi.clid);
      return row.flagAvatar === "" &&
        row.storedDirectoryEntry === null &&
        row.storedDirectoryError === null
        ? row
        : null;
    }, "TS3 reconnect avatar absence");
    assert.match(afterReconnectUi.clid, /^\d+$/);
    assert.equal(afterReconnectUi.bridge.hasAvatar, false);
    assert.equal(evidence.server.afterReconnect.storedFileMissing, true);
    await cdp.screenshot(`avatar-e2e-reconnected-${stamp}.png`);
    evidence.passed.reconnectWithoutAvatar = true;
    evidence.unverified.disconnectDuringPendingPut =
      "Requires controlled delayed body playback; automated unit coverage exists, live body interruption was not forced";
  } finally {
    cdp.socket.close();
  }
}

await run().catch(error => {
  evidence.failed.unhandled = {
    name: error.name,
    message: error.message,
    stack: error.stack,
  };
  process.exitCode = 1;
}).finally(() => {
  const resultPath = `${artifactRoot}/avatar-live-e2e-${stamp}.json`;
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    resultPath,
    passed: evidence.passed,
    failed: evidence.failed,
    unverified: evidence.unverified,
    screenshots: evidence.screenshots,
  }, null, 2));
});
