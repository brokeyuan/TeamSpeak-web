import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { normalizeLanguage } from "../public/js/appearance-settings-model.js";

const mainSource = await readFile(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);
const locales = await Promise.all(["en", "zh_Hans"].map(code =>
  readFile(new URL(`../public/locales/${code}.json`, import.meta.url), "utf8").then(JSON.parse),
));

function sourceBlock(startMarker, endMarker) {
  const start = mainSource.indexOf(startMarker);
  assert.notEqual(start, -1, `Missing source marker: ${startMarker}`);
  const end = mainSource.indexOf(endMarker, start);
  assert.notEqual(end, -1, `Missing source end marker: ${endMarker}`);
  return mainSource.slice(start, end).trim();
}

const serverEventDeclaration = sourceBlock(
  "const SERVER_EVENT = Object.freeze({",
  "\nconst SERVER_LOG_I18N_PATHS",
);
const i18nPathDeclaration = sourceBlock(
  "const SERVER_LOG_I18N_PATHS = Object.freeze({",
  "\nconst SERVER_LOG_COPY",
);
const copyDeclaration = sourceBlock(
  "const SERVER_LOG_COPY = Object.freeze({",
  "\nfunction serverEventChannel",
);
const templateFunction = sourceBlock(
  "function serverEventTemplateParts(",
  "\nfunction serverEventI18nPath",
);
const i18nPathFunction = sourceBlock(
  "function serverEventI18nPath(",
  "\nfunction serverEventInvoker",
);
const recordFunction = sourceBlock(
  "function recordServerEvent(",
  "\nlet workspaceItem",
);

const context = {
  CustomEvent: class CustomEvent {
    constructor(type, options) {
      this.type = type;
      this.detail = options?.detail;
    }
  },
  language: "en",
  normalizeLanguage,
  serverEventClient: value => value ?? null,
  serverEventGroup(group, kind) {
    if (!group) return null;
    const source = typeof group === "object" ? group : { id: group };
    return {
      ...source,
      id: String(source.id ?? group),
      name: source.name || String(source.id ?? group),
      type: kind ?? source.type,
    };
  },
  state: { serverEvents: [] },
  window: {
    dispatchEvent() {},
  },
};
vm.createContext(context);
vm.runInContext(
  [
    sourceBlock("function translationLanguage(code) {", "\nfunction t(key,"),
    serverEventDeclaration,
    i18nPathDeclaration,
    copyDeclaration,
    templateFunction,
    i18nPathFunction,
    recordFunction,
    `globalThis.testApi = {
      SERVER_EVENT,
      SERVER_LOG_COPY,
      SERVER_LOG_I18N_PATHS,
      serverEventTemplateParts,
      serverEventI18nPath,
      recordServerEvent
    };`,
  ].join("\n\n"),
  context,
);

const api = context.testApi;

function resolveLocaleString(locale, path) {
  const value = locale[path];
  assert.equal(typeof value, "string", `Missing locale key: ${path}`);
  return value.replace(/^@:\(([^)]+)\)/, (_match, reference) => {
    const referenced = locale[reference];
    assert.equal(typeof referenced, "string", `Missing referenced locale key: ${reference}`);
    return referenced;
  });
}

function renderedText(key) {
  const parts = api.serverEventTemplateParts(key, {
    invoker: { kind: "client", text: "Invoker", targetId: "1" },
    victim: { kind: "client", text: "Victim", targetId: "2" },
    oldChannel: { kind: "channel", text: "Old", targetId: "3" },
    channel: { kind: "channel", text: "New", targetId: "4" },
    oldNickname: { text: "Before" },
    newNickname: { text: "After" },
    reason: { text: "Reason" },
    serverGroup: { kind: "serverGroup", text: "Server Group", targetId: "5" },
    channelGroup: { kind: "channelGroup", text: "Channel Group", targetId: "6" },
    plainMessage: { text: "Message" },
  });
  return parts.map(part => part.text ?? "").join("");
}

const eventToTemplateKeys = {
  ClientConnected: ["connected"],
  ClientDisconnected: ["disconnected", "disconnectedReason", "timeout"],
  ClientKicked: ["kickedChannel", "kickedChannelReason", "kickedServer", "kickedServerReason"],
  ClientBanned: ["banned", "bannedReason"],
  ClientMoved: ["movedBy", "switched", "switchedTo"],
  ClientRenamed: ["renamed"],
  ChannelCreated: ["channelCreated"],
  ChannelDeleted: ["channelDeleted"],
  ChannelEdited: ["channelEdited"],
  ChannelMoved: ["channelMoved"],
  ServerGroupAdded: ["serverGroupAdded"],
  ServerGroupRemoved: ["serverGroupRemoved"],
  ChannelGroupAssigned: ["channelGroupAssigned"],
  ServerEdited: ["serverEdited"],
  ServerMessage: ["serverMessage"],
};

test("every ServerLog event template is an exact locale copy of the native client", () => {
  const allKeys = Object.values(eventToTemplateKeys).flat();
  assert.equal(Object.keys(eventToTemplateKeys).length, 15);
  assert.deepEqual(
    Object.keys(api.SERVER_LOG_COPY.en).sort(),
    allKeys.sort(),
  );

  for (const [localeIndex, localeName] of ["en", "zh"].entries()) {
    for (const templateKey of allKeys) {
      const path = api.SERVER_LOG_I18N_PATHS[templateKey];
      assert.equal(typeof path, "string", `${localeName} is missing an i18n path for ${templateKey}`);
      assert.equal(
        api.SERVER_LOG_COPY[localeName][templateKey],
        resolveLocaleString(locales[localeIndex], path),
        `${localeName} differs from ${path}`,
      );
    }
  }
});

test("disconnect, timeout and switched-channel templates use the native invoker slot", () => {
  assert.equal(renderedText("disconnected"), "Invoker disconnected");
  assert.equal(renderedText("disconnectedReason"), "Invoker disconnected (Reason)");
  assert.equal(renderedText("timeout"), "Invoker timed out");
  assert.equal(renderedText("switched"), "Invoker switched from channel Old to New");
  assert.equal(renderedText("switchedTo"), "Invoker switched to New");
});

test("both saved simplified Chinese locale codes render member activity in Chinese", t => {
  t.after(() => { context.language = "en"; });
  for (const language of ["zh", "zh_Hans"]) {
    context.language = language;
    assert.equal(renderedText("connected"), "Invoker 已连接到 New");
    assert.equal(renderedText("disconnectedReason"), "Invoker 已断开连接 (Reason)");
  }
});

test("group and server-message templates expose the native scoped slots", () => {
  const serverGroup = api.serverEventTemplateParts("serverGroupAdded", {
    victim: { kind: "client", text: "Victim", targetId: "2" },
    invoker: { kind: "client", text: "Invoker", targetId: "1" },
    serverGroup: { kind: "serverGroup", text: "Server Group", targetId: "5" },
  });
  const channelGroup = api.serverEventTemplateParts("channelGroupAssigned", {
    victim: { kind: "client", text: "Victim", targetId: "2" },
    invoker: { kind: "client", text: "Invoker", targetId: "1" },
    channelGroup: { kind: "channelGroup", text: "Channel Group", targetId: "6" },
  });
  const serverMessage = api.serverEventTemplateParts("serverMessage", {
    invoker: { kind: "client", text: "Invoker", targetId: "1" },
    plainMessage: { text: "Message" },
  });

  assert.equal(serverGroup.find(part => part.kind === "serverGroup")?.slot, "serverGroup");
  assert.equal(channelGroup.find(part => part.kind === "channelGroup")?.slot, "channelGroup");
  assert.equal(serverMessage.at(-1)?.text, "Message");
});

test("the i18n map covers all 15 native event IDs", () => {
  const byEvent = new Map();
  for (const [templateKey, path] of Object.entries(api.SERVER_LOG_I18N_PATHS)) {
    const event = Object.entries(eventToTemplateKeys)
      .find(([, keys]) => keys.includes(templateKey))?.[0];
    assert.ok(event, `Unexpected template key: ${templateKey}`);
    byEvent.set(event, [...(byEvent.get(event) ?? []), path]);
  }
  assert.equal(byEvent.size, 15);
  assert.equal(api.serverEventI18nPath("channelGroupAssigned"), "server.log.events.client.channel_group_changed");
  assert.equal(api.serverEventI18nPath("serverMessage"), "server.log.events.server.text_message");
});

test("recordServerEvent exposes the native event and i18nPath aliases", () => {
  for (const [eventName, templateKeys] of Object.entries(eventToTemplateKeys)) {
    const record = api.recordServerEvent(api.SERVER_EVENT[eventName], {
      templateKey: templateKeys[0],
      parts: [{ text: eventName }],
    });
    assert.equal(record.event, api.SERVER_EVENT[eventName]);
    assert.equal(record.type, api.SERVER_EVENT[eventName]);
    assert.equal(record.i18nPath, api.SERVER_LOG_I18N_PATHS[templateKeys[0]]);
  }
});
