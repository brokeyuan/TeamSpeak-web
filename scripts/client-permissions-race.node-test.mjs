import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sessionPath = path.join(root, "server/src/session.ts");

const stubs = new Map([
  ["@honeybbq/teamspeak-client", `
    export class Client {}
    export class ServerError extends Error {
      constructor(id, message = "") { super(message); this.id = id; }
    }
    export class CommandTimeoutError extends Error {
      constructor(command = "") { super(command); this.name = "CommandTimeoutError"; }
    }
    globalThis.__r05ServerError = ServerError;
    globalThis.__r05CommandTimeoutError = CommandTimeoutError;
    export function generateIdentity() { throw new Error("not used"); }
    export function identityFromString() { throw new Error("not used"); }
    export function getUidFromPublicKey() { throw new Error("not used"); }
    export async function listChannels() { throw new Error("not used"); }
    export async function listClients() { throw new Error("not used"); }
    export async function sendTextMessage() { throw new Error("not used"); }
    export async function clientMove() { throw new Error("not used"); }
    export async function poke() { throw new Error("not used"); }
    export async function dialFileTransfer() { throw new Error("not used"); }
  `],
  ["@honeybbq/teamspeak-client/command", `
    export function buildCommand(command, params = {}) {
      return [command, ...Object.entries(params).map(([key, value]) => key + "=" + value)].join(" ");
    }
    export function buildCommandOrdered(command, params = []) {
      return [command, ...params.map(([key, value]) => key + "=" + value)].join(" ");
    }
    export function parseCommand(commandText) {
      if (commandText === "") return null;
      const pieces = commandText.split(" ");
      const name = pieces[0] ?? "";
      if (!name) return null;
      const params = {};
      for (const piece of pieces.slice(1)) {
        if (!piece) continue;
        const separator = piece.indexOf("=");
        if (separator < 0) params[unescape(piece)] = "";
        else params[unescape(piece.slice(0, separator))] = unescape(piece.slice(separator + 1));
      }
      return { name, params };
    }
    function unescape(value) {
      const slash = String.fromCharCode(92);
      const replacements = {
        [slash]: slash,
        "/": "/",
        s: " ",
        p: "|",
        a: String.fromCharCode(7),
        b: String.fromCharCode(8),
        f: String.fromCharCode(12),
        n: String.fromCharCode(10),
        r: String.fromCharCode(13),
        t: String.fromCharCode(9),
        v: String.fromCharCode(11),
      };
      let result = "";
      for (let index = 0; index < value.length; index += 1) {
        const character = value[index];
        if (character === slash && index + 1 < value.length) {
          const escaped = value[index + 1];
          if (Object.hasOwn(replacements, escaped)) {
            result += replacements[escaped];
            index += 1;
            continue;
          }
        }
        result += character;
      }
      return result;
    }
  `],
  ["./welcome.js", `
    export function attachWelcomeCapture() {}
    export function toServerInfo() { throw new Error("Unexpected server information request"); }
    export function splitRows(value) {
      const line = String(value ?? "");
      if (!line.includes("|")) return [line];
      const separator = line.indexOf(" ");
      if (separator < 0) return line.split("|").filter(Boolean);
      const name = line.slice(0, separator);
      const rest = line.slice(separator + 1);
      if (name.includes("=")) return line.split("|").filter(Boolean);
      return rest.split("|").filter(Boolean).map(part => name + " " + part);
    }
    export function parseDataRow(value) {
      const parts = String(value ?? "").split(" ");
      const name = parts.shift() ?? "";
      if (!name) return null;
      const params = {};
      for (const part of parts) {
        if (!part) continue;
        const separator = part.indexOf("=");
        if (separator < 0) params[part] = "";
        else params[part.slice(0, separator)] = part.slice(separator + 1);
      }
      if (!name.includes("=")) return { name, params };
      const separator = name.indexOf("=");
      return {
        name: "",
        params: { [name.slice(0, separator)]: name.slice(separator + 1), ...params },
      };
    }
  `],
  ["./needed-permissions.js", `
    export function attachNeededPermissions() {
      return {
        state: { counts: () => ({ catalog: 0, needed: 0 }) },
        refresh() {},
        async initialize() { return true; },
      };
    }
    export function neededPermissionConnection() { return undefined; }
    export async function cachedPermissionValues() { return undefined; }
    export async function cachedPermissionCatalog() { return undefined; }
  `],
  ["./metadata.js", `
    export function parseChannelProperties() { return {}; }
    export function parseClientProperties() { return {}; }
    export function hasPendingTalkPowerRequest(value) {
      return value === true || (typeof value === "number" && Number.isFinite(value) && value > 0);
    }
    export function mergeClientEntry(previous, update) {
      const merged = { ...(previous ?? {}) };
      for (const [key, value] of Object.entries(update ?? {})) {
        if (value !== undefined) merged[key] = value;
      }
      return {
        ...merged,
        nickname: merged.nickname ?? "",
        uid: merged.uid ?? "",
        cid: merged.cid ?? "0",
        type: merged.type ?? 0,
        serverGroups: merged.serverGroups ?? [],
        isSelf: merged.isSelf ?? false,
        talking: merged.talking ?? false,
      };
    }
  `],
  ["./workspace.js", `
    export async function executeWorkspaceAction() { throw new Error("not used"); }
    export async function readChannelNeededJoinPower() { throw new Error("not used"); }
    export async function readChannelPermissionRows() { throw new Error("not used"); }
    export async function readWhisperGroups() { throw new Error("not used"); }
    export async function readDefaultGroupOptions() { throw new Error("not used"); }
    export async function workspacePermissions() { throw new Error("not used"); }
  `],
  ["./client-permissions.js", `
    export function readClientPermissions(...args) { return globalThis.__r05Hooks.read(...args); }
    export function writeClientPermission(...args) { return globalThis.__r05Hooks.write(...args); }
    export function rememberServerVersion() {}
  `],
  [
    "./connection-info.js",
    `export async function readConnectionInfo() { throw new Error("not used"); }
     export async function readServerConnectionInfo() { throw new Error("not used"); }`,
  ],
  ["./server-bans.js", `
    export class BanOutcomeUnknownError extends Error {}
    export class BanReplacementError extends Error {}
    export async function operateServerBans() { throw new Error("Unexpected ban operation"); }
  `],
  ["./temporary-passwords.js", `
    export class TemporaryPasswordError extends Error {}
    export async function operateTemporaryPasswords() { throw new Error("Unexpected temporary password operation"); }
  `],
  ["./privilege-keys.js", `
    export class PrivilegeKeyError extends Error {}
    export class PrivilegeKeyUseError extends Error {}
    export async function operatePrivilegeKeys() { throw new Error("Unexpected privilege key operation"); }
    export async function usePrivilegeKey() { throw new Error("Unexpected privilege key use"); }
  `],
  ["./channel-files.js", `
    export function channelFileErrorCode() { throw new Error("not used"); }
    export function classifyChannelFileError() { throw new Error("not used"); }
    export function createChannelFolder() { throw new Error("not used"); }
    export function deleteChannelFile() { throw new Error("not used"); }
    export function moveChannelFile() { throw new Error("not used"); }
    export function readChannelFiles() { throw new Error("not used"); }
    export function readServerIcons() { throw new Error("not used"); }
    export function validServerIconId() { throw new Error("not used"); }
    export const MAX_SERVER_ICON_BYTES = 1024 * 1024;
    export function validChannelFilePath() { throw new Error("not used"); }
  `],
  ["./whisper-voice.js", `
    export function attachWhisperReceiver() { return () => {}; }
    export function normalizeWhisperReceiveMode(value, fallback = 1) {
      return value === 0 || value === 1 || value === 3 ? value : fallback;
    }
    export function shouldReceiveWhisper() { return true; }
    export function sendWhisperVoice() { throw new Error("not used"); }
    export function validateWhisperGroupTarget() { throw new Error("not used"); }
  `],
]);

let sessionModule;

async function loadSessionForTest() {
  if (sessionModule) return sessionModule;

  let source = await readFile(sessionPath, "utf8");
  source = source.replaceAll("#memberDiagnostic", "memberDiagnostic");
  source = source.replace(
    "  async #itemDetails(",
    `  __setTestState(client: Client, clients: Map<number, ClientEntry>) {
    this.#client = client;
    this.#clients = clients;
  }

  async #itemDetails(`,
  );

  const result = await build({
    stdin: { contents: source, resolveDir: path.join(root, "server/src"), sourcefile: "session.ts", loader: "ts" },
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    write: false,
    plugins: [{
      name: "r05-stubs",
      setup(builder) {
        builder.onResolve({ filter: /.*/ }, args => stubs.has(args.path)
          ? { path: args.path, namespace: "r05-stub" }
          : undefined);
        builder.onLoad({ filter: /.*/, namespace: "r05-stub" }, args => ({
          contents: stubs.get(args.path),
          loader: "js",
        }));
      },
    }],
  });
  sessionModule = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`);
  return sessionModule;
}

function member(cid = "2") {
  return {
    id: 7,
    nickname: "Permission Target",
    cid,
    uid: "target-uid",
    dbId: "42",
    type: 0,
    serverGroups: [],
    isSelf: false,
    talking: false,
  };
}

async function exercise({
  type = "clientPermissions",
  scope = "channelClient",
  moveDuringWorkspace,
  moveDuringRead,
  moveDuringWrite,
  writeFailure,
  recoveredRows = [],
}) {
  const { Session } = await loadSessionForTest();
  const clients = new Map([[7, member()]]);
  const replies = [];
  const events = [];
  const move = () => {
    clients.set(7, member("3"));
    events.push("moved");
  };

  globalThis.__r05Hooks = {
    async read(_client, _member, readScope) {
      events.push("read");
      if (moveDuringRead) move();
      return {
        ...(readScope === "channelClient" ? { channelId: "2" } : {}),
        editable: true,
        granted: [],
        catalog: [],
        rows: recoveredRows,
      };
    },
    async write() {
      events.push("write");
      if (moveDuringWrite) move();
      if (writeFailure === "denied") {
        throw new globalThis.__r05ServerError("2568", "Insufficient permission modify power");
      }
      if (writeFailure === "timeout") {
        throw new globalThis.__r05CommandTimeoutError("permoverwrite");
      }
    },
  };

  const fakeClient = {
    async execCommandWithResponse(command) {
      events.push(command);
      if (moveDuringWorkspace) move();
      return [{}];
    },
  };
  const session = new Session({ sendJson: message => replies.push(message), sendBinary() {}, close() {} });
  session.__setTestState(fakeClient, clients);
  try {
    await session.memberDiagnostic({
      type,
      target: { kind: "member", id: 7, uid: "target-uid" },
      requestId: 11,
      scope,
      ...(scope === "channelClient" ? { channelId: "2" } : {}),
      ...(type === "clientPermissionEdit" ? { edit: { id: "b_channel_join_ignore_password", value: 1 } } : {}),
    });
  } finally {
    delete globalThis.__r05Hooks;
  }
  return { replies, events };
}

test("channel-client permission reads keep the original channel when the member stays", async () => {
  const { replies, events } = await exercise({});

  assert.deepEqual(events, ["clientinfo clid=7", "read"]);
  assert.deepEqual(replies, [{
    type: "clientPermissionsResult",
    requestId: 11,
    report: { channelId: "2", editable: true, granted: [], catalog: [], rows: [] },
  }]);
});

test("channel-client permission writes succeed when the member stays", async () => {
  const { replies, events } = await exercise({ type: "clientPermissionEdit" });

  assert.deepEqual(events, ["clientinfo clid=7", "write"]);
  assert.deepEqual(replies, [{ type: "clientPermissionEditResult", requestId: 11 }]);
});

test("client-wide permission reads remain valid after the member moves", async () => {
  const { replies, events } = await exercise({ scope: "client", moveDuringRead: true });

  assert.deepEqual(events.slice(0, 2), ["clientinfo clid=7", "read"]);
  assert.deepEqual(replies, [{
    type: "clientPermissionsResult",
    requestId: 11,
    report: { editable: true, granted: [], catalog: [], rows: [] },
  }]);
});

test("a move before the first channel-client read rejects the stale workspace", async () => {
  const { replies, events } = await exercise({ moveDuringWorkspace: true });

  assert.equal(events.includes("read"), false);
  assert.match(replies[0].error, /changed channels.*Reopen Channel Client Permissions/i);
});

test("a move while channel-client permissions are being read suppresses the stale report", async () => {
  const { replies, events } = await exercise({ moveDuringRead: true });

  assert.deepEqual(events.slice(0, 2), ["clientinfo clid=7", "read"]);
  assert.deepEqual(replies, [{
    type: "clientPermissionsResult",
    requestId: 11,
    error: "The TeamSpeak member changed channels. Reopen Channel Client Permissions.",
  }]);
});

test("a move while a channel-client permission is being written rejects the stale success", async () => {
  const { replies, events } = await exercise({ type: "clientPermissionEdit", moveDuringWrite: true });

  assert.deepEqual(events.slice(0, 2), ["clientinfo clid=7", "write"]);
  assert.deepEqual(replies, [{
    type: "clientPermissionEditResult",
    requestId: 11,
    failure: "outcomeUnknown",
    error: "The TeamSpeak member changed channels. Reopen Channel Client Permissions.",
  }]);
});

test("a denied channel-client permission update returns the authoritative report", async () => {
  const reportedRow = {
    id: "b_channel_join_ignore_password",
    name: "b_channel_join_ignore_password",
    description: "",
    category: "Channel",
    value: 0,
    negated: false,
    skip: false,
  };
  const { replies, events } = await exercise({
    type: "clientPermissionEdit",
    writeFailure: "denied",
    recoveredRows: [reportedRow],
  });

  assert.deepEqual(events.slice(0, 3), ["clientinfo clid=7", "write", "read"]);
  assert.deepEqual(replies, [{
    type: "clientPermissionEditResult",
    requestId: 11,
    failure: "denied",
    code: 2568,
    report: {
      channelId: "2",
      editable: true,
      granted: [],
      catalog: [],
      rows: [reportedRow],
    },
    error: "Insufficient permission modify power",
  }]);
});

test("a timed-out channel-client permission update keeps its unknown outcome", async () => {
  const { replies } = await exercise({
    type: "clientPermissionEdit",
    writeFailure: "timeout",
  });

  assert.equal(replies[0]?.type, "clientPermissionEditResult");
  assert.equal(replies[0]?.failure, "timeout");
  assert.equal(replies[0]?.report?.channelId, "2");
});
