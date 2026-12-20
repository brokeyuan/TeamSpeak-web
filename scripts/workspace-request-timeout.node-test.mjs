import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);

function sourceBlock(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  assert.notEqual(to, -1, `missing source marker: ${end}`);
  return source.slice(from, to).trim();
}

const workspaceRequestSource = sourceBlock(
  "function workspaceRequest(type, target, args = {}, timeoutMs = 14000, onProgress) {",
  "function requestServerIcon(iconId) {",
).replace(/\s+$/, "");

const joinChannelSource = sourceBlock(
  "function joinChannel(cid, password, point = null) {",
  "function joinActiveChannelInvite() {",
);

test("workspaceRequest uses the generic timeout error for every request type", async () => {
  const workspaceRequests = new Map();
  const translations = {
    "message.server_request_timeout": "generic timeout",
    "message.bridge_closed": "bridge closed",
    "channel.join_timeout": "channel timeout",
  };
  let workspaceMessageId = 0;

  const translate = key => {
    assert.ok(key in translations, `unexpected translation key: ${key}`);
    return translations[key];
  };
  const sent = [];
  const send = message => {
    sent.push(message);
    return true;
  };
  const settleWorkspaceRequest = message => {
    const pending = workspaceRequests.get(message.requestId);
    if (!pending) return;
    workspaceRequests.delete(message.requestId);
    clearTimeout(pending.timeout);
    pending.resolve(message);
  };
  const createWorkspaceRequest = new Function(
    "workspaceMessageId",
    "settleWorkspaceRequest",
    "workspaceRequests",
    "t",
    "send",
    `${workspaceRequestSource}\nreturn workspaceRequest;`,
  );
  const workspaceRequest = createWorkspaceRequest(
    workspaceMessageId,
    settleWorkspaceRequest,
    workspaceRequests,
    translate,
    send,
  );

  const requests = [
    workspaceRequest("itemDetails", { kind: "member", id: "2069" }, { includePermissions: true }, 5),
    workspaceRequest("readPermissions", { kind: "member", id: "2069" }, {}, 5),
    workspaceRequest("channelPermissions", { kind: "channel", id: "1" }, {}, 5),
    workspaceRequest("serverSettings", undefined, { action: "read" }, 5),
    workspaceRequest("itemAction", { kind: "member", id: "2069" }, { action: "banMember" }, 5),
  ];
  const results = await Promise.all(requests);

  for (const result of results) {
    assert.equal(result.error, translations["message.server_request_timeout"]);
    assert.notEqual(result.error, translations["channel.join_timeout"]);
  }
  assert.equal(results.at(-1).outcomeUnknown, true);
  assert.equal(workspaceRequests.size, 0);
  assert.deepEqual(
    sent
      .filter(message => message.target?.kind === "member")
      .map(message => message.target.id),
    [2069, 2069, 2069],
    "Member CLIDs must cross the WebSocket boundary as numbers",
  );
});

test("channel joining keeps its dedicated timeout message", () => {
  assert.doesNotMatch(workspaceRequestSource, /channel\.join_timeout/);
  assert.match(
    joinChannelSource,
    /pendingJoinTimer\s*=\s*setTimeout\(\(\)\s*=>\s*\{[\s\S]*?t\("channel\.join_timeout"\)[\s\S]*?\},\s*12_000\);/,
  );
});
