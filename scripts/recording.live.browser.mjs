import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.TSWEB_PLAYWRIGHT_CORE ||
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");
const root = fileURLToPath(new URL("..", import.meta.url));
const directory = join(root, "artifacts", "recording-live-2060");
const output = name => join(directory, name);
const base = "http://127.0.0.1:2060/";
const server = "127.0.0.1:19985";
const log = [];
const problems = [];
const record = (...parts) => log.push(parts);

function waitForBridge(bridge) {
  return new Promise((resolve, reject) => {
    let startup = "";
    const timer = setTimeout(() => reject(new Error("Isolated bridge startup timed out")), 10000);
    bridge.once("error", reject);
    bridge.once("exit", code => {
      clearTimeout(timer);
      reject(new Error("Isolated bridge exited with code " + code));
    });
    function inspect(chunk) {
      startup += chunk;
      if (startup.includes("listening on " + base.slice(0, -1)) &&
          startup.includes("server is locked to " + server)) {
        bridge.stdout.off("data", inspect);
        clearTimeout(timer);
        resolve();
      }
    }
    bridge.stdout.on("data", inspect);
  });
}

async function connect(browser, name, language = "en") {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    permissions: ["microphone"],
  });
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => problems.push(error.message));
  page.on("websocket", socket => {
    for (const event of ["framesent", "framereceived"]) {
      socket.on(event, ({ payload }) => {
        if (typeof payload !== "string") return;
        const message = JSON.parse(payload);
        if (message.type === "connected") {
          page.clid = message.clid;
          record(name, message.type, message.clid);
        }
        if (["audioState", "audioStateResult", "connectFailed", "error"].includes(message.type)) {
          const error = message.error || message.message || "";
          record(name, message.type, message.requestId, message.client_is_recording, error);
          if (error) problems.push(error);
        }
        if (typeof message.client?.isRecording === "boolean") {
          record(name, message.type, message.client.id, message.client.isRecording);
        }
      });
    }
  });
  await page.addInitScript(language => {
    localStorage.tsweb_language = language;
    localStorage.tsweb_theme = language === "en" ? "dark" : "light";
    localStorage.tsweb_first_launch_complete_v1 = "1";
    localStorage.tsweb_terms_version = "8";
    localStorage.tsweb_recording_mode = "3";
    localStorage.tsweb_audio_preferences = JSON.stringify({ micMode: "open", outputVolume: 1 });
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) {
      if (typeof data === "string" && JSON.parse(data).type === "connect") window.testConnection = this;
      return send.call(this, data);
    };
    // Supply a real per-browser filesystem handle without opening an OS picker.
    window.showDirectoryPicker = async () => {
      const storage = await navigator.storage.getDirectory();
      return storage.getDirectoryHandle("QA", { create: true });
    };
  }, language);
  await page.goto(base);
  await page.locator("#f-nickname").fill(name);
  await page.locator("#connect-btn").click();
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor({ timeout: 15000 });
  await page.locator("#privilege-key-cancel").click({ timeout: 900 }).catch(() => {});
  return page;
}

async function openWorkspace(page, language = "en") {
  await page.locator("#channel-tree .channel-item.is-current").first().click({ button: "right" });
  const menu = page.locator(".workspace-action-menu");
  const chinese = language === "zh_Hans";
  await menu.getByText(chinese ? "工具" : "Tools", { exact: true }).first().hover();
  await menu.getByRole("menuitem", { name: chinese ? /本地录音/ : /Local Recording/ }).click();
  const workspace = page.locator("#recording-workspace");
  await workspace.waitFor();
  return workspace;
}

async function checkLayout(page, workspace, width) {
  await page.setViewportSize({ width, height: 800 });
  await page.evaluate(() => document.fonts.ready);
  const sizes = await workspace.evaluate(root => {
    const rect = selector => root.querySelector(selector).getBoundingClientRect();
    return {
      panel: rect(".ts-server-recording").width,
      icon: rect(".ts-recording-fader-hint svg").width,
      hint: rect(".ts-recording-fader-hint span").width,
      label: rect(".tsv-button-compressible span").width,
      dot: rect(".ts-recording-stats .ts-recording-dot").width,
      overflow: rect(".tsv-button-compressible").right - root.getBoundingClientRect().right,
      top: rect(".ts-recording-controls").top,
    };
  });
  record("layout", width, sizes);
  assert.equal(sizes.icon, 16);
  assert.ok(sizes.hint > 100 && sizes.overflow <= 0);
  assert.equal(sizes.label > 0, sizes.panel >= 440);
  assert.equal(sizes.dot > 0, sizes.panel >= 440);
}

async function inspectFiles(page, expectedFolders) {
  const files = await page.evaluate(async () => {
    const files = [];
    const storage = await navigator.storage.getDirectory();
    const recordings = await storage.getDirectoryHandle("QA");
    for await (const folder of recordings.values()) {
      for await (const file of folder.values()) {
        const wav = await file.getFile();
        const data = await wav.arrayBuffer();
        const info = new DataView(data);
        const samples = new Int16Array(data, 44);
        files.push({
          folder: folder.name,
          name: wav.name,
          bytes: wav.size,
          header: await wav.slice(0, 4).text(),
          format: await wav.slice(8, 12).text(),
          riffSize: info.getUint32(4, true),
          pcmSize: info.getUint32(40, true),
          nonzero: samples.some(value => value !== 0),
        });
      }
    }
    return files;
  });
  record("files", files);
  assert.equal(new Set(files.map(file => file.folder)).size, expectedFolders);
  assert.equal(files.length, expectedFolders === 1 ? 3 : 7);
  const masters = new Map(files.filter(file => file.name === "Master.wav").map(file => [file.folder, file]));
  assert.equal(masters.size, expectedFolders);
  for (const file of files) {
    assert.equal(file.header, "RIFF");
    assert.equal(file.format, "WAVE");
    assert.equal(file.riffSize, file.bytes - 8);
    assert.equal(file.pcmSize, file.bytes - 44);
    assert.equal(file.nonzero, true, file.name);
    assert.equal(file.pcmSize, masters.get(file.folder).pcmSize, `track length: ${file.name}`);
  }
}

async function checkRecordingRaces(page) {
  await page.goto(base);
  const result = await page.evaluate(async () => {
    const { createRecordingWorkspace } = await import("/js/recording-workspace.js");
    localStorage.tsweb_recording_mode = "3";
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle("race", { create: true });
    let tap = null;
    let starts = 0;
    let stops = 0;
    const engine = {
      startRecordingTap(value) {
        tap = value;
        starts++;
        return true;
      },
      stopRecordingTap() {
        tap = null;
        stops++;
      },
    };
    function create(chooseRecordingDirectory) {
      const panel = document.createElement("div");
      document.body.append(panel);
      const workspace = createRecordingWorkspace({
        panel,
        language: () => "en",
        api: {
          recordingContext: () => ({ connected: true, clients: [], selfId: 1 }),
          recordingAudio: () => engine,
          chooseRecordingDirectory,
        },
      });
      workspace.start();
      return workspace;
    }
    const cancelled = create(async () => { throw new DOMException("Cancelled", "AbortError"); });
    await cancelled.startHotkey();
    await cancelled.dispose();
    const picker = Promise.withResolvers();
    const old = create(() => picker.promise);
    const pending = old.startHotkey();
    await old.dispose();
    const current = create(async () => folder);
    const now = Date.now();
    const clock = Date.now;
    Date.now = () => now;
    const firstStart = await current.startHotkey();
    picker.resolve(folder);
    await pending;
    const startsAfterPicker = starts;
    const samples = new Float32Array([0.5, -0.4, 0.25]);
    tap.capture(samples);
    tap.master(samples);
    const gate = Promise.withResolvers();
    const held = Promise.withResolvers();
    const writer = current.tracks.find(track => track.writer).writer;
    const close = writer.close.bind(writer);
    writer.close = async () => {
      held.resolve();
      await gate.promise;
      await close();
    };
    const saving = current.stopHotkey();
    await held.promise;
    const startWhileSaving = await current.startHotkey();
    gate.resolve();
    const saved = await saving;
    const restarted = await current.startHotkey();
    tap.capture(samples);
    tap.master(samples);
    await current.dispose();
    Date.now = clock;
    const folders = [];
    const lengths = [];
    for await (const directory of folder.values()) {
      folders.push(directory.name);
      for await (const handle of directory.values()) lengths.push((await handle.getFile()).size);
    }
    return { firstStart, startsAfterPicker, startWhileSaving, saved, restarted, starts, stops, folders, lengths };
  });
  record("races", result);
  assert.equal(result.firstStart, true);
  assert.equal(result.startsAfterPicker, 1);
  assert.equal(result.startWhileSaving, false);
  assert.equal(result.saved, true);
  assert.equal(result.restarted, true);
  assert.equal(result.starts, 2);
  assert.equal(result.stops, 2);
  assert.equal(new Set(result.folders).size, 2);
  assert.deepEqual(result.lengths, [50, 50, 50, 50]);
  await page.close();
}

async function checkChannelChange(page) {
  await page.goto(base);
  const result = await page.evaluate(async () => {
    const { createRecordingWorkspace } = await import("/js/recording-workspace.js");
    const { TRACK_STATE } = await import("/js/recording-model.js");
    localStorage.tsweb_recording_mode = "3";
    const panel = document.createElement("div");
    document.body.append(panel);
    let tap;
    let currentChannelId = 1;
    const clients = [
      { id: 2, cid: 1, nickname: "First", uid: "original" },
      { id: 3, cid: 2, nickname: "Second", uid: "second" },
      { id: 4, cid: 3, nickname: "Other" },
    ];
    const engine = {
      startRecordingTap(value) { tap = value; return true; },
      stopRecordingTap() { tap = null; },
    };
    const workspace = createRecordingWorkspace({
      panel,
      language: () => "zh_Hans",
      api: {
        recordingContext: () => ({ connected: true, clients, currentChannelId, selfId: 1 }),
        recordingAudio: () => engine,
        chooseRecordingDirectory: () => navigator.storage.getDirectory(),
      },
    });
    workspace.start();
    currentChannelId = 2;
    workspace.updateContext();
    const idle = workspace.tracks.filter(track => track.clientId).map(track => track.name);
    currentChannelId = 1;
    workspace.updateContext();
    await workspace.startHotkey();
    const samples = new Float32Array([0.25, -0.5]);
    tap.client(2, samples);
    currentChannelId = 2;
    workspace.updateContext();
    tap.client(2, samples);
    tap.client(3, samples);
    tap.client(4, samples);
    clients[0] = { id: 2, cid: 2, nickname: "First", uid: "replacement" };
    workspace.updateContext();
    tap.client(2, new Float32Array([0.75]));
    const tracks = workspace.tracks.filter(track => track.clientId).map(track => ({
      name: track.name, uid: track.uid, samples: track.samples, gone: track.state === TRACK_STATE.Gone,
    }));
    await workspace.dispose();
    return { idle, tracks };
  });
  record("channel change", result);
  assert.deepEqual(result.idle, ["Second"]);
  assert.deepEqual(result.tracks, [
    { name: "First", uid: "original", samples: 2, gone: true },
    { name: "Second", uid: "second", samples: 2, gone: false },
    { name: "First", uid: "replacement", samples: 1, gone: false },
  ]);
  await page.close();
}

async function checkLiveRecording(browser) {
  const guest = await connect(browser, "Observer QA", "zh_Hans");
  const host = await connect(browser, "Record QA");
  const rowForHost = page => page.locator('#channel-tree .tree-person[data-client-id="' + host.clid + '"]');
  const peer = rowForHost(guest);
  await peer.waitFor();
  const badge = peer.locator(".ts-server-tree-item-groups.recording");
  const status = host.locator("#recording-status-button");
  async function checkStatus(step, active) {
    await status.waitFor({ state: active ? "visible" : "hidden" });
    await badge.waitFor({ state: active ? "visible" : "detached" });
    assert.equal(await peer.isVisible(), true);
    const selfRow = host.locator("#client-list .client-item.self");
    if (await selfRow.count()) assert.equal(await selfRow.locator(".recording").count(), Number(active));
    record(step, await badge.allTextContents());
  }

  await checkStatus("idle", false);
  const workspace = await openWorkspace(host);
  const button = name => workspace.getByRole("button", { name, exact: true });
  await button("Start Recording").click();
  await checkStatus("start", true);
  await host.waitForTimeout(2200);
  await button("Pause").click();
  await button("Resume").waitFor();
  await checkStatus("paused", true);
  await guest.screenshot({ path: output("observer.png") });
  await checkLayout(host, workspace, 1280);
  await host.screenshot({ path: output("paused.png") });
  await checkLayout(host, workspace, 854);
  await host.screenshot({ path: output("narrow.png") });
  await checkLayout(host, workspace, 1280);
  await button("Resume").click();
  await button("Pause").waitFor();
  await checkStatus("resumed", true);
  await host.waitForTimeout(1700);
  await button("Stop Recording").click();
  await checkStatus("stop", false);
  await workspace.locator(".is-start:enabled").waitFor();
  await inspectFiles(host, 1);
  const transitions = log.filter(row => row[0] === "Record QA" && row[1] === "audioState" &&
    typeof row[3] === "boolean").map(row => row[3]);
  assert.deepEqual(transitions, [true, false]);

  await host.waitForTimeout(1800);
  await button("Start Recording").click();
  await checkStatus("second start", true);
  const late = await connect(browser, "Late QA");
  await rowForHost(late).locator(".recording").waitFor();
  record("late entry sees REC");
  const chinese = await openWorkspace(guest, "zh_Hans");
  await chinese.getByRole("button", { name: "开始录音", exact: true }).waitFor();
  await chinese.getByText("录音选项", { exact: true }).waitFor();
  await guest.screenshot({ path: output("light.png") });

  // Allow the guest command budget to recover before forcing a new connection.
  await host.waitForTimeout(14500);
  const originalId = host.clid;
  await host.evaluate(() => window.testConnection.close());
  await peer.waitFor({ state: "detached" });
  await guest.waitForFunction(id => [...document.querySelectorAll("#channel-tree .tree-person")]
    .some(row => row.dataset.clientId !== String(id) && row.textContent.includes("Record QA")),
    originalId, { timeout: 17000 });
  await host.locator("#channel-tree .channel-item.is-current").first().waitFor();
  assert.notEqual(host.clid, originalId);
  await rowForHost(guest).waitFor();
  assert.equal(await rowForHost(guest).locator(".recording").count(), 0);
  await openWorkspace(host);
  await button("Start Recording").waitFor();
  assert.equal(await status.isVisible(), false);
  record("reconnected", await workspace.locator(".ts-recording-controls").innerText());
  await inspectFiles(host, 2);
  const sent = log.filter(row => row[0] === "Record QA" && row[1] === "audioState" &&
    typeof row[3] === "boolean");
  // The new connection already reports REC off in its own TS3 roster entry.
  assert.deepEqual(sent.map(row => row[3]), [true, false, true]);
  for (const [, , requestId] of sent) {
    assert.ok(log.some(row => row[0] === "Record QA" && row[1] === "audioStateResult" && row[2] === requestId));
  }
}

await mkdir(directory, { recursive: true });
const bridge = spawn(process.execPath, ["dist/src/index.js"], {
  cwd: root,
  windowsHide: true,
  stdio: ["ignore", "pipe", "inherit"],
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: "2060",
    TSWEB_LOCK_SERVER: "true",
    TSWEB_TEAMSPEAK_ADDRESS: server,
    TSWEB_MYTS_VERIFY_CDP: "",
    TSWEB_NATIVE_TEXT_CDP: "",
    SSL_CERT: "",
    SSL_KEY: "",
  },
});
let browser;
let passed = false;
const deadline = setTimeout(() => {
  problems.push("Recording test timed out");
  void browser?.close();
  bridge.kill();
}, 90000);
try {
  await waitForBridge(bridge);
  const config = await (await fetch(base + "api/config")).json();
  assert.equal(config.serverAddressLocked, true);
  browser = await chromium.launch({
    executablePath: process.env.TSWEB_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
      "--autoplay-policy=no-user-gesture-required"],
  });
  await checkRecordingRaces(await browser.newPage());
  await checkChannelChange(await browser.newPage());
  await checkLiveRecording(browser);
  assert.deepEqual(problems, []);
  passed = true;
} catch (error) {
  problems.push(error.message);
  throw error;
} finally {
  if (browser?.isConnected()) {
    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        const leave = page.locator(".directory-server-item[data-session-id] .directory-server-close").first();
        if (await leave.isVisible().catch(() => false)) {
          await leave.click({ timeout: 1500 }).catch(() => {});
          await page.locator("#f-nickname").waitFor({ timeout: 1500 }).catch(() => {});
        }
      }
    }
    await browser.close();
  }
  clearTimeout(deadline);
  if (bridge.pid && bridge.exitCode === null && bridge.signalCode === null) {
    const exited = once(bridge, "exit");
    bridge.kill();
    await exited;
  }
  await writeFile(output("result.json"), JSON.stringify({ passed, log, problems }, null, 2));
}
