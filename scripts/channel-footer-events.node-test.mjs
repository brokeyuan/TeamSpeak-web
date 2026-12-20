import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import "../public/js/server-event-model.js";
import { recordWhisper, talkRequests } from "../public/js/voice-menus.js";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const [html, css, mainSource] = await Promise.all([
  readFile(path.join(repositoryRoot, "public/index.html"), "utf8"),
  readFile(path.join(repositoryRoot, "public/css/teamspeak.css"), "utf8"),
  readFile(path.join(repositoryRoot, "public/js/main.js"), "utf8"),
]);

function channelFooterMarkup(source) {
  const opening = /<div class="channel-footer">/.exec(source);
  assert.ok(opening, "channel footer is missing");
  const start = opening.index;
  const end = source.indexOf('<div class="column-resizer"', start);
  assert.ok(end > start, "channel footer closing boundary is missing");
  return source.slice(start, end);
}

test("channel footer shows connection status, divider, and recent events command", () => {
  const footer = channelFooterMarkup(html);

  assert.doesNotMatch(footer, /footer-input-status|audio_input/);
  assert.match(footer, /id="connection-status-button"/);
  assert.match(footer, /id="recording-status-button"[^>]*hidden/);
  assert.match(footer, /class="channel-footer-divider" aria-hidden="true"/);
  assert.match(
    footer,
    /id="footer-events-button"[^>]*aria-controls="recent-server-events"/,
  );
  const eventsButton = /<button id="footer-events-button"[\s\S]*?<\/button>/.exec(footer)?.[0];
  assert.ok(eventsButton, "footer events button is missing");
  assert.match(eventsButton, /href="\/ts-icons\.svg#connection_events"/);
  assert.match(footer, /id="whisper-history-button"[^>]*hidden[\s\S]+id="moderation-queue-button"[^>]*hidden[\s\S]+id="recording-status-button"/);
  assert.doesNotMatch(css, /\.channel-footer-views #connection-status-button \{ display: none; \}/);
  assert.match(css, /\.channel-footer-divider\s*\{[^}]*width:\s*1px;/s);
});

test("recent events command opens the existing ServerLog view", () => {
  assert.match(mainSource, /footerEventsButton: \$\("#footer-events-button"\)/);
  assert.match(
    mainSource,
    /function showServerEvents\(\)[\s\S]*?selectDefaultDetailItem\(\)[\s\S]*?selectDetailContentMode\("ServerLog"\)/,
  );
  assert.match(
    mainSource,
    /setupRecentServerEvents\(\{[\s\S]*?openFullLog: showServerEvents,/,
  );
});

test("the footer preview uses the client's minimal event set and skips query actors", () => {
  const { DEFAULT_FILTER_TYPES, QUERY_CLIENT_TYPE, isRecentServerEvent } = globalThis.TeamSpeakServerEventModel;
  const rows = DEFAULT_FILTER_TYPES.map(type => ({ type }));
  assert.deepEqual(rows.filter(isRecentServerEvent).map(row => row.type), [1, 2, 3, 4, 5, 6, 15]);
  assert.equal(isRecentServerEvent({ type: 1, invoker: { properties: { type: QUERY_CLIENT_TYPE } } }), false);
});

test("recording retains its conditional footer entry and existing shortcuts", () => {
  assert.match(
    mainSource,
    /el\.recordingStatusButton\?\.addEventListener\("click",\s*\(\) => \{\s*workspaceActions\.openRecordingMenu\(el.recordingStatusButton\);/s,
  );
  assert.match(mainSource, /actionId === "recordStart"[\s\S]*recordingHotkey\("start"\)/);
  assert.match(mainSource, /actionId === "recordStop"[\s\S]*recordingHotkey\("stop"\)/);
  assert.match(mainSource, /actionId === "recordTogglePause"[\s\S]*recordingHotkey\("togglePause"\)/);
});

test("whispers replace either matching identity, with newest first, only for this connection", () => {
  const state = { connected: true, generation: 7, clid: 1, clients: [
    { id: 1, uid: "self" }, { id: 2, uid: "a" }, { id: 3, uid: "b" },
  ] };
  const history = [];
  const receive = (clid, uid, generation = 7) => recordWhisper(history, state, { clid, uid, generation });
  assert.equal(receive(1, "self"), false);
  assert.equal(receive(2, "a", 6), false);
  assert.equal(receive(2, "b"), false);
  assert.equal(receive(2, "a"), true);
  assert.equal(receive(3, "b"), true);
  assert.equal(receive(2, "a"), true);
  assert.deepEqual(history.map(entry => entry.client.uid), ["a", "b"]);
  state.clients = [{ id: 3, uid: "a" }];
  assert.equal(receive(3, "a"), true);
  assert.equal(history.length, 1);
  state.connected = false;
  assert.equal(receive(3, "a"), false);
});

test("whisper history exposes the native empty state and clear action", () => {
  const start = html.indexOf('<section id="whisper-history"');
  const end = html.indexOf('<section id="moderation-queue"', start);
  assert.ok(start >= 0 && end > start);
  const whisperMenu = html.slice(start, end);
  assert.match(whisperMenu, /id="clear-whisper-history"[^>]*hidden/);
  assert.match(
    whisperMenu,
    /<ul><\/ul>\s*<div class="ts-no-whispers">[\s\S]*?settings\.whisper\.history\.empty[\s\S]*?settings\.whisper\.history\.empty\.info/,
  );
  assert.match(
    css,
    /\.ts-voice-menu ul:not\(:empty\) \+ :is\(\.ts-no-requests, \.ts-no-whispers\)\s*\{\s*display:\s*none;/,
  );
  assert.match(css, /\.ts-voice-menu \.ts-no-whispers/);
});

test("moderation follows live requests in our channel, newest first", () => {
  const state = { connected: true, cid: "1", clid: 1, clients: [
    { id: 1, uid: "self", cid: "1", talkRequest: 9 },
    { id: 2, uid: "a", cid: "1", talkRequest: 10 },
    { id: 3, uid: "b", cid: "2", talkRequest: 11 },
    { id: 4, uid: "c", cid: "1", talkRequest: 13 },
  ] };
  assert.deepEqual(talkRequests(state).map(client => client.uid), ["c", "a", "self"]);
  state.clients[3].talkRequest = 0;
  assert.deepEqual(talkRequests(state).map(client => client.uid), ["a", "self"]);
  state.cid = "2";
  assert.deepEqual(talkRequests(state).map(client => client.uid), ["b"]);
  state.clients.push({ id: 5, cid: "2", talkRequest: 12 });
  assert.deepEqual(talkRequests(state).map(client => client.id), [5, 3]);
});

test("existing microphone control remains reachable from the central toolbar", () => {
  assert.match(html, /id="mic-btn"[^>]*role="button"[^>]*tabindex="0"/);
  assert.match(mainSource, /el\.micBtn\.addEventListener\("click"/);
  assert.match(mainSource, /bindToolButtonKeyboard\(el\.micBtn, \(\) => el\.micBtn\.click\(\)\)/);
});
