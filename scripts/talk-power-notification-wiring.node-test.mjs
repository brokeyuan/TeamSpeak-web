import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  TALK_POWER_MESSAGE_MAX_LENGTH,
  TALK_POWER_NOTIFICATION_MODE,
  doesClientNeedTalkPower,
  hasPendingTalkPowerRequest,
  normalizeTalkPowerReason,
  resolveTalkPowerNotificationMode,
} from "../public/js/talk-power-notification-model.js";

const mainSource = await readFile(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);
const workspaceSource = await readFile(
  new URL("../public/js/workspace-actions.js", import.meta.url),
  "utf8",
);
const serverSource = await readFile(
  new URL("../server/src/workspace.ts", import.meta.url),
  "utf8",
);
const welcomeSource = await readFile(
  new URL("../server/src/welcome.ts", import.meta.url),
  "utf8",
);
const stylesSource = await readFile(
  new URL("../public/css/teamspeak.css", import.meta.url),
  "utf8",
);
const iconsSource = await readFile(
  new URL("../public/ts-icons.svg", import.meta.url),
  "utf8",
);

function sourceBlock(start, end, input = mainSource) {
  const source = String(input).replaceAll("\r\n", "\n");
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  assert.notEqual(to, -1, `missing source marker: ${end}`);
  return source.slice(from, to);
}

const promptRuntimeBlock = sourceBlock(
  "const talkPowerPromptState = {",
  "\nel.notificationsContainer?.addEventListener(\"pointerdown\"",
);

function createPromptRuntime({
  self = {
    id: "42",
    uid: "self-uid",
    cid: "7",
    isSelf: true,
    isTalker: false,
    talkPower: 10,
    talkRequest: false,
  },
  channel = { id: "7", neededTalkPower: 20 },
  applyAction = async () => ({}),
  readPermissions = async () => ({
    permissions: {
      actions: ["requestTalkPower", "cancelTalkPower"],
    },
  }),
} = {}) {
  const state = {
    connected: true,
    generation: 1,
    cid: self?.cid || "7",
    clid: self?.id || 42,
    clients: self ? [self] : [],
    channels: channel ? [channel] : [],
  };
  const records = [];
  const actionCalls = [];
  const workspaceActions = {
    async readMemberPermissions(target) {
      actionCalls.push(["permissions", target]);
      return readPermissions(target);
    },
    async applyAction(target, action, value) {
      actionCalls.push(["action", target, action, value]);
      return applyAction(target, action, value);
    },
  };
  const showTsNotification = options => {
    const record = {
      ...options,
      dismissed: false,
      wrapper: null,
    };
    records.push(record);
    return record;
  };
  const dismissTsNotification = (record, { notifyDismissed = true } = {}) => {
    if (!record || record.dismissed) return;
    record.dismissed = true;
    if (notifyDismissed && typeof record.onDismissed === "function") {
      record.onDismissed(record);
    }
  };
  const runtime = new Function(
    "state",
    "workspaceActions",
    "t",
    "showTsNotification",
    "dismissTsNotification",
    "hasPendingTalkPowerRequest",
    "resolveTalkPowerNotificationMode",
    "doesClientNeedTalkPower",
    "normalizeTalkPowerReason",
    "TALK_POWER_NOTIFICATION_MODE",
    "TALK_POWER_MESSAGE_MAX_LENGTH",
    `${promptRuntimeBlock}
return {
  syncTalkPowerPrompts,
  resetTalkPowerPrompts,
  requestTalkPowerFromPrompt,
  cancelTalkPowerFromPrompt,
};`,
  )(
    state,
    workspaceActions,
    key => key,
    showTsNotification,
    dismissTsNotification,
    hasPendingTalkPowerRequest,
    resolveTalkPowerNotificationMode,
    doesClientNeedTalkPower,
    normalizeTalkPowerReason,
    TALK_POWER_NOTIFICATION_MODE,
    TALK_POWER_MESSAGE_MAX_LENGTH,
  );
  return {
    state,
    self,
    channel,
    records,
    actionCalls,
    ...runtime,
  };
}

const nextMicrotask = () => new Promise(resolve => setImmediate(resolve));

test("talk power copy survives an unavailable English locale catalog", () => {
  const fallbackBlock = sourceBlock(
    "const TALK_POWER_ENGLISH_FALLBACKS = Object.freeze({",
    "\nconst TRANSLATIONS = {",
  );
  const translatorBlock = sourceBlock(
    "function t(key, variables = {}) {",
    "\nfunction ensureNativeLanguagePack",
  );
  const fallbacks = new Function(
    `${fallbackBlock}\nreturn TALK_POWER_ENGLISH_FALLBACKS;`,
  )();
  const translate = new Function(
    "TRANSLATIONS",
    "language",
    "translationLanguage",
    "TALK_POWER_ENGLISH_FALLBACKS",
    `${translatorBlock}\nreturn t;`,
  )({}, "de", code => code, fallbacks);

  assert.equal(
    translate("client.talk_power.insufficient.info"),
    "You have joined a moderated voice channel. Request Talk Power for the ability to broadcast your voice.",
  );
  assert.equal(
    translate("client.talk_power.request.pending"),
    "Request is pending…",
  );
  assert.equal(
    translate("client.talk_power.request.pending.info"),
    "Your Talk Power request has been added to the channel moderation queue and is waiting to be reviewed.",
  );
  assert.equal(translate("universal.more"), "more");
});

test("talk power request and cancel actions are removed from the member menu", () => {
  assert.match(
    workspaceSource,
    /applyAction\(target, action, value, duration\) \{\s*return api\.applyAction\(target, action, value, duration\);/,
  );
  assert.match(
    workspaceSource,
    /const notificationCenterActions = new Set\(\["requestTalkPower", "cancelTalkPower"\]\)/,
  );
  assert.match(
    workspaceSource,
    /!notificationCenterActions\.has\(action\)/,
  );
  assert.doesNotMatch(workspaceSource, /requestTalkPower:\s*\["reason"/);
});

test("missing talk power uses Details, a 50 character optional message and destructive cancel", async () => {
  const runtime = createPromptRuntime();
  runtime.syncTalkPowerPrompts();
  await nextMicrotask();

  assert.equal(runtime.records.length, 1);
  const [record] = runtime.records;
  assert.equal(record.tag, "needTalkPower");
  assert.equal(record.title, "client.talk_power.insufficient");
  assert.equal(record.text, "client.talk_power.insufficient.info");
  assert.equal(record.image, "phonetic_available");
  assert.equal(record.inputPlaceholder, "client.action.message.placeholder");
  assert.equal(record.maxInputLength, 50);
  assert.equal(record.expanderLabel, "universal.details");
  assert.equal(record.customWidget, "plain");
  assert.equal(record.showExpander, true);
  assert.equal(record.displayDuration, 0);
  assert.equal(record.preventGrouping, true);
  assert.deepEqual(record.actions.map(action => action.title), [
    "universal.cancel",
    "universal.request",
  ]);
  assert.equal(record.actions[0].destructive, true);
  assert.equal(record.inputSubmitAction, record.actions[1]);

  record.actions[0].onSelected({
    dismiss: () => {
      assert.equal(runtime.state.clients[0].talkRequest, false);
      runtime.records.at(-1).onDismissed();
    },
  });
  runtime.syncTalkPowerPrompts();
  assert.equal(runtime.records.length, 1);

  runtime.syncTalkPowerPrompts({ channelChanged: true });
  assert.equal(runtime.records.length, 2);
});

test("talk power request trims its message and removes without adding the ignore state", async () => {
  const runtime = createPromptRuntime();
  runtime.syncTalkPowerPrompts();
  await nextMicrotask();
  const [record] = runtime.records;
  let dismissedCallbackCount = 0;
  record.onDismissed = () => {
    dismissedCallbackCount += 1;
  };

  record.inputSubmitAction.onSelected({
    inputValue: "  Please allow voice  ",
    remove() {
      runtime.records.at(-1).dismissed = true;
    },
  });
  await nextMicrotask();

  assert.deepEqual(
    runtime.actionCalls.find(call => call[0] === "action"),
    [
      "action",
      { kind: "member", id: "42", uid: "self-uid" },
      "requestTalkPower",
      "Please allow voice",
    ],
  );
  assert.equal(dismissedCallbackCount, 0);
  runtime.syncTalkPowerPrompts();
  assert.equal(runtime.records.length, 1);
});

test("pending talk power exposes destructive cancel and suppresses a transient re-add", async () => {
  const runtime = createPromptRuntime({
    self: {
      id: "42",
      uid: "self-uid",
      cid: "7",
      isSelf: true,
      isTalker: false,
      talkPower: 10,
      talkRequest: true,
    },
  });
  runtime.syncTalkPowerPrompts();
  await nextMicrotask();

  assert.equal(runtime.records.length, 1);
  const [record] = runtime.records;
  assert.equal(record.tag, "requestedTalkPower");
  assert.equal(record.title, "client.talk_power.request.pending");
  assert.equal(record.text, "client.talk_power.request.pending.info");
  assert.equal(record.image, "phonetic_available");
  assert.equal(record.customWidget, "plain");
  assert.equal(record.showExpander, true);
  assert.equal(record.actions.length, 1);
  assert.equal(record.actions[0].title, "universal.cancel");
  assert.equal(record.actions[0].destructive, true);

  record.actions[0].onSelected({
    dismiss() {
      runtime.records.at(-1).dismissed = true;
    },
  });
  await nextMicrotask();
  assert.deepEqual(
    runtime.actionCalls.find(call => call[0] === "action"),
    [
      "action",
      { kind: "member", id: "42", uid: "self-uid" },
      "cancelTalkPower",
      "",
    ],
  );
  runtime.syncTalkPowerPrompts();
  assert.equal(runtime.records.length, 1);

  runtime.self.talkRequest = false;
  runtime.syncTalkPowerPrompts();
  await nextMicrotask();
  await nextMicrotask();
  assert.equal(runtime.records.length, 2);
  assert.equal(runtime.records[1].tag, "needTalkPower");
});

test("talk power action failures stay silent and do not create error notifications", async () => {
  const runtime = createPromptRuntime({
    applyAction: async () => {
      throw new Error("bridge unavailable");
    },
  });
  runtime.syncTalkPowerPrompts();
  await nextMicrotask();
  const initialRecords = runtime.records.length;

  await runtime.requestTalkPowerFromPrompt("  reason  ");
  assert.equal(runtime.records.length, initialRecords);
  assert.equal(runtime.records.some(record => record.type === "error"), false);
});

test("notification image renders the native Talk Power icon before its title text", () => {
  const rendererBlock = sourceBlock(
    "function createNotificationTitleElement(record) {",
    "\nfunction renderNotificationRecord(record)",
  );

  assert.match(
    rendererBlock,
    /if \(record\.image\) \{\s+titleElement\.classList\.add\("has-icon"\);/,
  );
  assert.match(
    rendererBlock,
    /icon\.setAttribute\("class", "ui-icon ts-notification-icon"\);/,
  );
  assert.match(rendererBlock, /icon\.setAttribute\("name", record\.image\);/);
  assert.match(rendererBlock, /icon\.setAttribute\("aria-hidden", "true"\);/);
  assert.match(rendererBlock, /icon\.setAttribute\("focusable", "false"\);/);
  assert.match(
    rendererBlock,
    /use\.setAttribute\("href", `\/ts-icons\.svg#\$\{record\.image\}`\);/,
  );
  assert.ok(
    rendererBlock.indexOf("titleElement.append(icon);") <
      rendererBlock.indexOf("titleElement.append(record.title);"),
  );
  assert.match(
    stylesSource,
    /\.ts-notification-title\.has-icon\s*\{[^}]*display:\s*flex;[^}]*align-items:\s*center;/s,
  );
  assert.match(
    stylesSource,
    /\.ts-notification-icon\s*\{[^}]*width:\s*var\(--tsv-icon-size\);[^}]*height:\s*var\(--tsv-icon-size\);[^}]*margin-right:\s*var\(--tsv-padding-h-minimal\);/s,
  );
  assert.match(
    iconsSource,
    /<symbol id="phonetic_available" viewBox="0 0 16 16"/,
  );
});

test("Talk Power widget matches the native collapsed plain-notification structure", () => {
  const widgetBlock = sourceBlock(
    "  if (record.customWidget) {",
    "  } else {\n    const content = document.createElement(\"div\");",
  );

  assert.match(widgetBlock, /notice\.classList\.add\(`ts-notification-\$\{record\.customWidget\}`\)/);
  assert.match(widgetBlock, /"ts-notification-widget",/);
  assert.match(widgetBlock, /`ts-notification-widget-\$\{record\.customWidget\}`/);
  assert.match(widgetBlock, /record\.expanded \? "ts-notification-widget-expanded" : ""/);
  assert.match(widgetBlock, /titleElement\.addEventListener\("click", toggleExpanded\)/);
  assert.match(
    widgetBlock,
    /widgetExpander\.classList\.toggle\("collapsed", !record\.expanded\)/,
  );
  assert.match(widgetBlock, /currentLabel\?\.remove\(\)/);
  assert.match(widgetBlock, /widgetExpander\.prepend\(label\)/);
  assert.match(widgetBlock, /widgetExpander\.addEventListener\("click", toggleExpanded\)/);
  assert.match(mainSource, /button\.className = "tsv-button tsv-button-plain ts-notification-command"/);
  assert.match(mainSource, /button\.classList\.add\("tsv-is-destructive", "is-destructive"\)/);
  assert.match(widgetBlock, /"ts-notification-actions-h tsv-bar tsv-no-padding"/);
  assert.match(widgetBlock, /if \(!record\.expanded && record\.expanderLabel\)/);
  assert.match(widgetBlock, /chevronUse\.setAttribute\("href", "\/ts-icons\.svg#item_expand"\)/);
  assert.doesNotMatch(widgetBlock, /ts-notification-close/);
  for (const selector of [
    ".ts-notification-widget .ts-notification-title",
    ".ts-notification-widget .ts-notification-actions",
  ]) {
    assert.equal(
      mainSource.split(selector).length - 1,
      2,
      `${selector} must be excluded from notification selection and drag capture`,
    );
  }
  assert.match(
    stylesSource,
    /\.ts-notification\.ts-notification-plain\s*\{[^}]*border-left:\s*0;[^}]*padding:\s*0;/s,
  );
  assert.match(
    stylesSource,
    /\.ts-notifications-container\s*\{[^}]*width:\s*100%;[^}]*max-width:\s*480px;/s,
  );
  assert.match(
    stylesSource,
    /\.ts-notification\s*\{[^}]*border-radius:\s*var\(--tsv-border-radius-xxlarge,\s*15px\);/s,
  );
  assert.match(
    stylesSource,
    /\.ts-notification-widget\s*\{[^}]*border:\s*0;[^}]*border-radius:\s*var\(--tsv-border-radius\);/s,
  );
  assert.match(
    stylesSource,
    /\.ts-notification\.ts-notification-plain::before\s*\{[^}]*background:\s*linear-gradient\([^}]*opacity:\s*\.95;/s,
  );
  assert.match(
    stylesSource,
    /\.ts-notification\.ts-notification-plain::after\s*\{[^}]*box-shadow:\s*#000 4px 8px 5px 0;[^}]*opacity:\s*\.25;/s,
  );
  assert.match(
    stylesSource,
    /\.ts-notification-widget \.ts-notification-actions-h\s*\{[^}]*min-height:\s*36px;[^}]*padding:\s*0;/s,
  );
  assert.match(
    stylesSource,
    /\.ts-notification-widget \.ts-notification-input\s*\{[^}]*height:\s*26px;[^}]*min-height:\s*26px;[^}]*max-height:\s*26px;[^}]*padding:\s*12px 37px 12px 10px;[^}]*border:\s*1\.5px solid transparent;[^}]*border-radius:\s*var\(--tsv-border-radius-pill,\s*100px\);/s,
  );
});

test("server command contract retains the native 50 character boundary", () => {
  assert.match(
    serverSource,
    /client_talk_request_msg:\s*field\(value, 50\)/,
  );
  assert.doesNotMatch(
    serverSource,
    /client_talk_request_msg:\s*field\(value, 100\)/,
  );
});

test("welcome snapshots retain pending Talk Power client state", () => {
  assert.match(
    welcomeSource,
    /"client_talk_request",\s*\n\s*"client_talk_request_msg",/,
  );
});

test("grant and reject use the cross-client ServerQuery command with opposite flag values", () => {
  assert.match(
    serverSource,
    /buildCommand\("clientedit",\s*\{\s*clid:\s*id,\s*client_is_talker:\s*action === "grantTalkPower" \? "1" : "0",\s*\}\)/,
  );
  assert.doesNotMatch(
    serverSource,
    /buildCommand\("clientupdate",\s*\{\s*clid:\s*id,\s*client_is_talker:/,
  );
});
