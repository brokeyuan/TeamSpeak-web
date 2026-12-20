import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  TOOLTIP_SHOW_DELAY_MS,
  clientStatusEntries,
  formatStatusCalendarTime,
  parseStatusSubtitle,
  positionTooltip,
} from "../public/js/ts-details.js";

const root = new URL("../", import.meta.url);
const [detailsSource, detailsCss, icons, mainSource] = await Promise.all([
  readFile(new URL("public/js/ts-details.js", root), "utf8"),
  readFile(new URL("public/css/ts-details.css", root), "utf8"),
  readFile(new URL("public/ts-icons.svg", root), "utf8"),
  readFile(new URL("public/js/main.js", root), "utf8"),
]);

const TALK_REQUEST_SECONDS = Math.floor(new Date(2026, 11, 11, 9, 5).getTime() / 1000);
const FIVE_MINUTES_LATER_MS = (TALK_REQUEST_SECONDS + 300) * 1000;

function fullClient(overrides = {}) {
  return {
    talkRequest: TALK_REQUEST_SECONDS,
    talkRequestMsg: "Need to talk with the team",
    away: true,
    awayMessage: "Back in ten",
    isPrioritySpeaker: true,
    isChannelCommander: true,
    outputHardware: false,
    outputMuted: true,
    inputHardware: false,
    inputMuted: true,
    isMuted: true,
    isWhispering: false,
    ...overrides,
  };
}

function keys(entries) {
  return entries.map(entry => entry.key);
}

test("missing or unknown native hardware uses native truthiness", () => {
  for (const entries of [
    clientStatusEntries(),
    clientStatusEntries(null, null),
    clientStatusEntries({}, {}),
  ]) {
    assert.deepEqual(keys(entries), ["outputDisabled", "inputDisabled"]);
  }
});

test("healthy hardware and unmuted client yields no status entries", () => {
  assert.deepEqual(
    clientStatusEntries({
      outputHardware: true,
      inputHardware: true,
      outputMuted: false,
      inputMuted: false,
      isMuted: false,
      away: false,
      talkRequest: 0,
      isPrioritySpeaker: false,
      isChannelCommander: false,
    }),
    [],
  );
});

test("entries follow the native TS6 status order", () => {
  const entries = clientStatusEntries(fullClient(), {}, { now: FIVE_MINUTES_LATER_MS, language: "en" });
  assert.deepEqual(keys(entries), [
    "talkPowerRequest",
    "away",
    "prioritySpeaker",
    "channelCommander",
    "outputDisabled",
    "outputMuted",
    "inputDisabled",
    "inputMuted",
    "localMuted",
  ]);
  assert.deepEqual(entries.map(entry => entry.id), [
    "talkPower",
    "isAway",
    "prioritySpeaker",
    "channelCommander",
    "outputMuted",
    "outputMuted",
    "inputDisabled",
    "inputMuted",
    "localMuted",
  ]);
});

test("native client properties override flat compatibility fields", () => {
  const entries = clientStatusEntries({
    away: false,
    awayMessage: "flat",
    outputHardware: false,
    inputHardware: false,
    properties: {
      away: true,
      awayMessage: "",
      outputHardware: true,
      inputHardware: true,
    },
  });
  assert.deepEqual(keys(entries), ["away"]);
  assert.equal(entries[0].subtitle, undefined);
});

test("local status overrides native state only for supplied booleans", () => {
  const entries = clientStatusEntries(
    {
      properties: {
        inputMuted: false,
        outputMuted: false,
        inputHardware: false,
        outputHardware: false,
        isMuted: false,
      },
    },
    {},
    {
      localStatus: () => ({
        inputMuted: true,
        outputMuted: true,
        inputHardware: true,
        outputHardware: true,
        isMuted: true,
        notBoolean: "ignored",
      }),
    },
  );
  assert.deepEqual(keys(entries), ["outputMuted", "inputMuted", "localMuted"]);

  assert.deepEqual(
    keys(clientStatusEntries(
      { outputHardware: false, inputHardware: false },
      {},
      { localStatus: () => ({ outputHardware: true, inputHardware: true }) },
    )),
    [],
  );
});

test("hardware-disabled entries stay separate from muted entries", () => {
  const entries = clientStatusEntries(
    { outputHardware: false, outputMuted: true, inputHardware: true, inputMuted: true },
  );
  assert.deepEqual(keys(entries), ["outputDisabled", "outputMuted", "inputMuted"]);
  assert.equal(entries[0].class, "output-muted hardware-muted");
  assert.equal(entries[0].translationKey, "client.status.output_disabled");
  assert.equal(entries[1].translationKey, "client.status.output_muted");

  const inputEntries = clientStatusEntries({
    outputHardware: true,
    inputHardware: false,
    inputMuted: true,
    isMuted: true,
  });
  assert.deepEqual(keys(inputEntries), ["inputDisabled", "inputMuted", "localMuted"]);
  assert.equal(inputEntries[0].class, "input-muted hardware-muted");
});

test("whispering suppresses the output muted entry only", () => {
  const normal = clientStatusEntries({
    outputHardware: true,
    outputMuted: true,
    inputHardware: true,
    isWhispering: false,
  });
  assert.deepEqual(keys(normal), ["outputMuted"]);

  const whispering = clientStatusEntries({
    outputHardware: true,
    outputMuted: true,
    inputHardware: true,
    isWhispering: true,
  });
  assert.deepEqual(keys(whispering), []);

  const disabledWhileWhispering = clientStatusEntries({
    outputHardware: false,
    outputMuted: true,
    inputHardware: true,
    isWhispering: true,
  });
  assert.deepEqual(keys(disabledWhileWhispering), ["outputDisabled"]);
});

test("away entry uses the native away copy and keeps the message as subtitle", () => {
  const withMessage = clientStatusEntries({
    away: true,
    awayMessage: "Back in ten",
    outputHardware: true,
    inputHardware: true,
  });
  assert.equal(withMessage.length, 1);
  assert.equal(withMessage[0].translationKey, "universal.away");
  assert.equal(withMessage[0].displayName, "Away");
  assert.equal(withMessage[0].title, "Away");
  assert.equal(withMessage[0].icon, "away");
  assert.equal(withMessage[0].subtitle, "Back in ten");
  assert.deepEqual(withMessage[0].subtitleClasses, ["ts-away-message-color"]);

  const withoutMessage = clientStatusEntries({
    away: true,
    outputHardware: true,
    inputHardware: true,
  });
  assert.equal(withoutMessage[0].subtitle, undefined);

  const exactMessage = "  Back\nin ten  ";
  const exact = clientStatusEntries({
    away: true,
    awayMessage: exactMessage,
    outputHardware: true,
    inputHardware: true,
  });
  assert.equal(exact[0].subtitle, exactMessage);
});

test("talk power request subtitle combines calendar time and reason", () => {
  const [entry] = clientStatusEntries(
    { talkRequest: TALK_REQUEST_SECONDS, talkRequestMsg: "Need to talk with the team" },
    {},
    { now: FIVE_MINUTES_LATER_MS, language: "en" },
  );
  assert.equal(entry.translationKey, "client.status.talk_power.requested");
  assert.equal(entry.icon, "phonetic_available");
  assert.equal(entry.subtitle, "Today at 9:05 AM: Need to talk with the team");

  const [reasonOnly] = clientStatusEntries(
    { talkRequest: true, talkRequestMsg: "Push to talk" },
    {},
    { now: FIVE_MINUTES_LATER_MS, language: "en" },
  );
  assert.equal(reasonOnly.subtitle, "Push to talk");
});

test("priority speaker and channel commander use the native sprite icons", () => {
  const entries = clientStatusEntries({ isPrioritySpeaker: true, isChannelCommander: true });
  const byKey = new Map(entries.map(entry => [entry.key, entry]));
  assert.equal(byKey.get("prioritySpeaker").icon, "audio_input");
  assert.equal(byKey.get("prioritySpeaker").translationKey, "client.info.priority_speaker.title");
  assert.equal(byKey.get("channelCommander").icon, "channel_commander");
  assert.equal(byKey.get("channelCommander").translationKey, "client.info.channel_commander.title");

  const mutedEntries = clientStatusEntries({ outputHardware: true, outputMuted: true, inputMuted: true, isMuted: true });
  const mutedIcons = new Map(mutedEntries.map(entry => [entry.key, entry.icon]));
  assert.equal(mutedIcons.get("outputMuted"), "audio_output_muted");
  assert.equal(mutedIcons.get("inputMuted"), "audio_input_muted");
  assert.equal(mutedIcons.get("localMuted"), "audio_input_muted_local");
});

test("grant button is hidden when permissions do not allow it", () => {
  const [entry] = clientStatusEntries({ talkRequest: TALK_REQUEST_SECONDS }, {});
  assert.equal(entry.canGrant, false);
  assert.equal(entry.accessoryButton, false);
  assert.equal(entry.accessoryButtonIcon, undefined);
  assert.equal(entry.isSelectable, false);

  const [denied] = clientStatusEntries(
    { talkRequest: TALK_REQUEST_SECONDS },
    { actions: ["kickFromChannel"], member: { canGrantTalkPower: false }, canGrantTalkPower: false },
  );
  assert.equal(denied.accessoryButton, false);
});

test("grant button is shown only when the capability is really granted", () => {
  const [entry] = clientStatusEntries(
    { talkRequest: TALK_REQUEST_SECONDS },
    { actions: ["kickFromChannel", "grantTalkPower"] },
    { now: FIVE_MINUTES_LATER_MS, language: "en" },
  );
  assert.equal(entry.canGrant, true);
  assert.equal(entry.accessoryButton, true);
  assert.equal(entry.accessoryButtonIcon, "item_accept");
  assert.equal(entry.accessoryButtonClass, "ts-talk-power-request-button");
  assert.equal(entry.accessoryButtonTooltipKey, "client.status.talk_power.granted");
  assert.equal(entry.accessoryButtonTooltip, "Given Talk Power");
  assert.equal(entry.isSelectable, true);

  const [flagGranted] = clientStatusEntries(
    { talkRequest: TALK_REQUEST_SECONDS },
    { member: { canGrantTalkPower: true } },
  );
  assert.equal(flagGranted.accessoryButton, false);
  assert.equal(flagGranted.isSelectable, false);
});

test("grant button reaches the workspace bridge without optimistic state changes", () => {
  const callbackStart = mainSource.indexOf("async onGrantTalkPower(");
  const callbackEnd = mainSource.indexOf("async onEdit(", callbackStart);
  assert.notEqual(callbackStart, -1);
  assert.ok(callbackEnd > callbackStart);
  const callback = mainSource.slice(callbackStart, callbackEnd);

  assert.match(callback, /permissions\?\.member\?\.canGrantTalkPower !== true/);
  assert.match(callback, /permissions\.actions\?\.includes\("grantTalkPower"\)/);
  assert.match(
    callback,
    /workspaceActions\.applyAction\(\s*\{ kind: "member", id: member\.id, uid: member\.uid \},\s*"grantTalkPower"/,
  );
  assert.doesNotMatch(callback, /\b(?:member|permissions)\.talkRequest\s*=/);
  assert.doesNotMatch(callback, /\b(?:setWorkspaceItem|renderWorkspaceItem|isTalker)\b/);
  assert.match(
    detailsSource,
    /button\.addEventListener\("click"[\s\S]*?onGrantTalkPower\(event, client, permissions\)/,
  );
});

test("live talking state patches the open member avatar without rebuilding details", () => {
  assert.match(
    detailsSource,
    /function setMemberTalking\(clientId, talking, whispering = false\) \{[\s\S]*?querySelectorAll\("\.ts-details__hero--member"\)[\s\S]*?classList\.toggle\("is-talking", talking === true \|\| whispering === true\);[\s\S]*?classList\.toggle\("is-whispering", whispering === true\);[\s\S]*?return true;/,
  );
  assert.match(
    detailsSource,
    /needsTalkPower \? "client_detailed_voiceless" : "client_detailed_normal"/,
  );
  assert.match(detailsSource, /if \(isClientStatusIcon\(name\)\) \{\s*appendClientStatusIcon\(svg, name\);/);
  assert.match(detailsSource, /data\.talking === true \|\| data\.isWhispering === true/);
  assert.match(detailsCss, /\.tsv-icon-client-detailed-voiceless/);
  assert.match(detailsCss, /--tsv-client-talking--gradient-start/);
  assert.match(detailsSource, /banner\.dataset\.clientId = String\(data\.id \?\? ""\);/);
  assert.match(detailsSource, /return \{\s*renderChannel,\s*renderMember,\s*setMemberTalking,/);

  const setTalkingStart = mainSource.indexOf("function setTalking(");
  const setTalkingEnd = mainSource.indexOf("function nativeIcon(", setTalkingStart);
  assert.ok(setTalkingStart >= 0 && setTalkingEnd > setTalkingStart);
  const setTalking = mainSource.slice(setTalkingStart, setTalkingEnd);
  assert.match(
    setTalking,
    /workspaceItem\?\.kind === "member" && String\(workspaceItem\.id\) === String\(clid\)[\s\S]*?detailsView\?\.setMemberTalking\(clid, nextTalking, nextWhispering\)/,
  );
  assert.doesNotMatch(setTalking, /renderWorkspaceItem|setWorkspaceItem/);
  assert.match(
    mainSource,
    /merged\.talking = state\.talking\.has\(member\.id\);\s*merged\.isWhispering = state\.whispering\.has\(member\.id\);[\s\S]{0,800}?presentation\.entry\.view\.renderMember/,
  );
});

test("live member updates only rebuild details when rendered fields change", () => {
  assert.match(mainSource, /const MEMBER_DETAIL_RENDER_FIELDS = Object\.freeze\(\[/);
  const fields = mainSource.match(/const MEMBER_DETAIL_RENDER_FIELDS = Object\.freeze\(\[([\s\S]*?)\]\);/)?.[1] ?? "";
  for (const field of ["nickname", "inputMuted", "outputMuted", "away", "isPrioritySpeaker", "isChannelCommander", "talkRequest", "needsTalkPower", "serverGroups", "description", "badges"]) {
    assert.match(fields, new RegExp(`"${field}"`));
  }
  assert.doesNotMatch(fields, /"talking"/);
  assert.match(mainSource, /function memberDetailsNeedRender\(previous, next\)/);
  assert.match(
    mainSource,
    /workspaceMemberMatchesItem\(workspaceItem, updated\)\s*&&\s*memberDetailsNeedRender\(previous, updated\)/,
  );
  assert.match(mainSource, /if \(before === after\) continue;/);
  assert.match(mainSource, /JSON\.stringify\(before\) !== JSON\.stringify\(after\)/);
});

test("member details follow channel moves and refresh Talk Power capabilities on request", () => {
  const moveStart = mainSource.indexOf('case "clientMoved":');
  const moveEnd = mainSource.indexOf('case "clientTalking":', moveStart);
  assert.ok(moveStart >= 0 && moveEnd > moveStart);
  const move = mainSource.slice(moveStart, moveEnd);
  assert.match(
    move,
    /if \(client && previousChannel !== msg\.cid && workspaceMemberMatchesItem\(workspaceItem, client\)\) \{\s*renderWorkspaceItem\(\);/,
  );

  const updatedStart = mainSource.indexOf('case "clientUpdated":');
  const updatedEnd = mainSource.indexOf('case "clientGroupChanged":', updatedStart);
  assert.ok(updatedStart >= 0 && updatedEnd > updatedStart);
  const updated = mainSource.slice(updatedStart, updatedEnd);
  assert.match(
    updated,
    /const talkRequestBecameActive =\s*!hasPendingTalkPowerRequest\(previous\?\.talkRequest\) &&\s*hasPendingTalkPowerRequest\(updated\.talkRequest\);/,
  );
  assert.match(
    updated,
    /if \(workspaceMemberMatchesItem\(workspaceItem, updated\) &&\s*memberDetailsNeedRender\(previous, updated\)\) \{\s*setWorkspaceItem\(\s*\{ kind: "member", id: updated\.id, uid: updated\.uid \},\s*talkRequestBecameActive,\s*talkRequestBecameActive,/,
  );
});

test("localized copy follows the requested language", () => {
  const entries = clientStatusEntries(fullClient({ talkRequest: 0, awayMessage: "" }), {}, { language: "zh" });
  const byKey = new Map(entries.map(entry => [entry.key, entry]));
  assert.equal(byKey.get("prioritySpeaker").displayName, "优先发言人");
  assert.equal(byKey.get("channelCommander").displayName, "频道指挥官");
  assert.equal(byKey.get("outputDisabled").displayName, "扬声器/耳机已禁用");
  assert.equal(byKey.get("localMuted").displayName, "本地静音");
});

test("application translator takes precedence over native-copy fallback", () => {
  const calls = [];
  const [away] = clientStatusEntries({
    away: true,
    outputHardware: true,
    inputHardware: true,
  }, {}, {
    language: "en",
    translate(key) {
      calls.push(key);
      return key === "universal.away" ? "Translated Away" : key;
    },
  });
  assert.equal(away.displayName, "Translated Away");
  assert.deepEqual(calls, ["universal.away"]);
});

test("calendar formatter follows native same-day, adjacent-day and date semantics", () => {
  const now = new Date(2026, 11, 11, 14, 30).getTime();
  const seconds = value => Math.floor(value.getTime() / 1000);

  assert.equal(
    formatStatusCalendarTime(seconds(new Date(2026, 11, 11, 14, 30)), now, "zh"),
    "今天 14:30",
  );
  assert.equal(
    formatStatusCalendarTime(seconds(new Date(2026, 11, 10, 14, 30)), now, "zh"),
    "昨天 14:30",
  );
  assert.equal(
    formatStatusCalendarTime(seconds(new Date(2026, 11, 12, 14, 30)), now, "zh"),
    "明天 14:30",
  );
  assert.match(
    formatStatusCalendarTime(seconds(new Date(2026, 10, 2, 14, 30)), now, "zh"),
    /2026.*11.*2.*14:30/,
  );
  assert.equal(
    formatStatusCalendarTime(seconds(new Date(2026, 11, 11, 14, 30)), now, "en"),
    "Today at 2:30 PM",
  );
});

test("parsed status text accepts safe links and emoji without exposing HTML", () => {
  const parts = parseStatusSubtitle(
    "Join https://example.com/a?x=1 and www.example.com 😀 <img src=x onerror=alert(1)>",
  );
  assert.deepEqual(parts.filter(part => part.type === "url"), [
    { type: "url", text: "https://example.com/a?x=1", href: "https://example.com/a?x=1" },
    { type: "url", text: "www.example.com", href: "https://www.example.com/" },
  ]);
  assert.ok(parts.some(part => part.type === "emoji" && part.unicode === "😀"));
  assert.ok(parts.some(part => part.type === "text" && part.text.includes("<img src=x")));

  const unsafe = parseStatusSubtitle({ parts: [
    { type: "url", text: "unsafe", href: "javascript:alert(1)" },
    { type: "emoji", unicode: "🙂" },
  ] });
  assert.deepEqual(unsafe.filter(part => part.type === "url"), []);
  assert.deepEqual(unsafe.filter(part => part.type === "emoji"), [
    { type: "emoji", text: "🙂", unicode: "🙂" },
  ]);
  assert.ok(unsafe.some(part => part.type === "text" && part.text === "unsafe"));
});

test("tooltip placement keeps the native five pixel distance, flip and shift", () => {
  assert.equal(TOOLTIP_SHOW_DELAY_MS, 350);
  const top = positionTooltip({
    targetRect: { left: 40, right: 100, top: 80, bottom: 100, width: 60, height: 20 },
    tooltipRect: { width: 120, height: 30 },
    viewportWidth: 320,
    viewportHeight: 240,
  });
  assert.equal(top.side, "top");
  assert.equal(top.top, 45);

  const flipped = positionTooltip({
    targetRect: { left: 2, right: 22, top: 4, bottom: 24, width: 20, height: 20 },
    tooltipRect: { width: 90, height: 30 },
    viewportWidth: 120,
    viewportHeight: 180,
  });
  assert.equal(flipped.side, "bottom");
  assert.equal(flipped.left, 0);
  assert.equal(flipped.top, 29);
});

test("tooltip is hover/focus, delayed, and describes only after it is shown", () => {
  assert.match(detailsSource, /target\.addEventListener\("mouseenter", \(\) => scheduleTooltip\(target\)\);/);
  assert.match(detailsSource, /target\.addEventListener\("mouseleave", hideTooltip\);/);

  const bindStart = detailsSource.indexOf("const bindTooltip =");
  const bindEnd = detailsSource.indexOf('root.addEventListener("tsdetailsdispose"', bindStart);
  assert.ok(bindStart >= 0 && bindEnd > bindStart);
  const binding = detailsSource.slice(bindStart, bindEnd);
  assert.doesNotMatch(binding, /pointerenter|pointerleave|pointerdown|mouseover|mouseout|click/);
  assert.match(binding, /target\.addEventListener\("focusin", \(\) => scheduleTooltip\(target\)\);/);
  assert.match(binding, /target\.addEventListener\("focusout", hideTooltip\);/);
  assert.match(binding, /target\.addEventListener\("blur", hideTooltip\);/);

  const showStart = detailsSource.indexOf("const show = () =>");
  const scheduleStart = detailsSource.indexOf("const schedule = target =>", showStart);
  const scrollStart = detailsSource.indexOf("const onScroll = () =>", scheduleStart);
  assert.ok(showStart >= 0 && scheduleStart > showStart && scrollStart > scheduleStart);
  const show = detailsSource.slice(showStart, scheduleStart);
  const schedule = detailsSource.slice(scheduleStart, scrollStart);
  assert.match(show, /target\.setAttribute\("aria-describedby", popper\.id\)/);
  assert.doesNotMatch(schedule, /setAttribute\("aria-describedby"/);
  assert.match(detailsSource, /window\.addEventListener\("scroll", onScroll, true\);/);
  assert.match(detailsSource, /const onScroll = \(\) => \{[\s\S]*?hide\(\);[\s\S]*?\};/);
  assert.match(detailsSource, /document\.addEventListener\("pointerdown", onPointerDown, true\);/);
  assert.match(detailsSource, /document\.addEventListener\("keydown", onKeyDown, true\);/);
  assert.match(detailsSource, /window\.addEventListener\("resize", onResize\);/);
  assert.doesNotMatch(
    detailsCss,
    /\.ts-details__tooltip-popper\s*\{[^}]*max-width\s*:/s,
  );
});

test("member rendering keeps the native simple-cell status card structure", () => {
  assert.match(detailsSource, /export function clientStatusEntries\(client = \{\}, permissions = \{\}, options = \{\}\)/);
  assert.match(detailsSource, /createTsDetails\(host,\s*\{\s*language = "en",\s*isMuted,/s);
  assert.match(detailsSource, /if \(isMuted !== undefined && typeof isMuted !== "function"\)/);
  assert.match(detailsSource, /localStatus !== undefined && typeof localStatus !== "function"/);
  assert.match(mainSource, /isMuted: client => clientAudioPreferences\(client\)\.muted/);
  assert.match(mainSource, /localStatus: detailsStatusOverrides/);
  assert.match(
    detailsSource,
    /if \(key === "isMuted" && typeof options\.isMuted === "function"\)[\s\S]*?return clientProperty\(record, properties, key\);/,
  );
  assert.match(
    detailsSource,
    /clientStatusEntries\(data, permissions, \{\s*isMuted,\s*localStatus,\s*language: locale,\s*translate: nt,/s,
  );
  assert.match(detailsSource, /classList\.add\("tsv-item-multiline"\)/);
  assert.match(detailsSource, /createElement\(\s*"li",\s*\["tsv-item", entry\.class\]/s);
  assert.doesNotMatch(detailsSource, /"ts-list-simple-cell", "tsv-item"/);
  assert.match(detailsSource, /tsv-client-info-groups-container ts-client-info-status/);
  assert.match(detailsSource, /tsv-scroll-area ts-simple-card tsv-no-padding/);
  assert.match(detailsSource, /createElement\("h5", "", nt\("universal\.status"\)\)/);
  assert.match(detailsSource, /"tsv-item-container"/);
  assert.match(detailsSource, /"tsv-item-content"/);
  assert.match(detailsSource, /"icon-container"/);
  assert.match(detailsSource, /"tsv-item-text tsv-flex-grow"/);
  assert.match(detailsSource, /"tsv-item-accessory"/);
  assert.match(detailsSource, /"ts-talk-power-request-button"/);
  assert.match(detailsSource, /"tsv-button-has-image"/);
  assert.match(detailsSource, /"tsv-button",\s*"tsv-button-plain",\s*"tsv-button-has-image"/s);
  assert.match(detailsSource, /"tsv-icon tsv-icon-stack"/);
  assert.match(detailsSource, /"tsv-icon tsv-item-icon-stack"/);
  assert.doesNotMatch(detailsSource, /createElement\(\s*"button",\s*\["ts-button"/s);
  assert.match(detailsSource, /"tsv-item-highlight"/);
  assert.match(
    detailsSource,
    /"ts-card ts-widget full priority-speaker"[\s\S]*?"ts-align-row"[\s\S]*?"tsv-icon ts-client-priority-speaker"[\s\S]*?nt\("client\.info\.priority_speaker\.information"\)/,
  );
  assert.match(detailsSource, /"tsv-text-truncate",\s*"parsed-text-render"/s);
  assert.match(detailsSource, /function memberUserTagCard\(data, bindTooltip\)/);
  assert.match(detailsSource, /"ts-card ts-widget ts-widget-break full tsv-client-info-groups-container ts-details__member-user-tag"/);
  assert.match(detailsSource, /nt\("client\.info\.user_tag"\)/);
  assert.match(detailsSource, /"ts-identifier-label compact tsv-clearance-h-small"/);
  assert.match(detailsSource, /createIcon\("item-copy",\s*"tsv-icon",\s*"item-copy"\)/s);
  assert.match(detailsSource, /if \(navigator\.clipboard\?\.writeText\)/);
  assert.match(detailsSource, /navigator\.clipboard\.writeText\(tag\)/);
  assert.match(detailsSource, /const userTagCard = memberUserTagCard\(data, bindTooltip\);/);
  assert.match(icons, /id="item-copy"/);
  assert.match(detailsCss, /\.ts-details\.tsv-client-info \.ts-identifier-label\s*\{[^}]*display:\s*flex/s);
  assert.match(detailsCss, /\.ts-details\.tsv-client-info \.ts-details__hero--member\.has-avatar-banner\s*\{\s*min-height:\s*80px/s);
  assert.match(detailsCss, /@keyframes identifier-value-copy-flash/);
  assert.match(detailsSource, /const buildSuffix = rawVersion\.indexOf\(" \["\);/);
  assert.match(detailsSource, /const simpleVersion = buildSuffix >= 0 \? rawVersion\.slice\(0, buildSuffix\) : rawVersion;/);
  assert.match(detailsSource, /subtitle\.append\(renderParsedStatusText\(entry\.subtitle\)\)/);
  assert.doesNotMatch(detailsSource, /entry\.subtitleNoTruncate \? "" : "tsv-text-truncate"/);
  assert.doesNotMatch(detailsSource, /ts-details__member-status/);
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.ts-card\s*\{[^}]*background:\s*var\(--tsv-contrast-bg[^;]*;/s,
  );
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.ts-card\s*\{[^}]*border-radius:\s*var\(--tsv-border-radius-xxlarge[^;]*;/s,
  );
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.ts-card\s*\{[^}]*padding:\s*var\(--tsv-padding-v\)\s+var\(--tsv-padding-h\)/s,
  );
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.ts-client-info-status \.ts-simple-card\s*\{[^}]*background:\s*unset[^}]*margin-top:\s*0/s,
  );
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.ts-client-info-status \.tsv-item\s*\{[^}]*margin:\s*var\(--tsv-padding-v-small[^}]*padding:\s*var\(--tsv-padding-v-minimal[^;]*\s+var\(--tsv-padding-h-small/s,
  );
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.ts-client-info-status \.tsv-item-content\s*\{[^}]*flex-grow:\s*0/s,
  );
  assert.match(
    detailsCss,
    /\.ts-details\.tsv-client-info \.ts-client-info-status \.tsv-item-text-additional\s*\{[^}]*margin-bottom:\s*calc\(-1\s*\*\s*var\(--tsv-padding-v-small[^}]*margin-left:\s*var\(--tsv-padding-h-minimal/s,
  );
  assert.match(detailsCss, /\.tsv-item-accessory/);
  assert.match(detailsCss, /\.ts-client-info-status \.tsv-button\s*\{/);
  assert.match(detailsCss, /\.ts-away-message-color\s*\{[^}]*var\(--tsv-away-color/s);
  assert.match(
    detailsCss,
    /\.ts-talk-power-request-button\s*\{[^}]*--tsv-icon-base:\s*var\(--tsv-online-color[^}]*--tsv-icon-tint:\s*var\(--tsv-online-color[^}]*--tsv-icon-tint2:\s*var\(--tsv-online-color/s,
  );
});

test("member audio preference changes rerender the active member details", () => {
  assert.match(
    mainSource,
    /persistClientAudioPreferences\(client, next\);\s+applyMemberAudio\(client, next\);\s+refreshMemberAudioControls\(member, current, next\);/,
  );
  assert.match(mainSource, /if \(current\.muted !== next\.muted\) \{\s+refreshWorkspaceMemberNodes\(\[client\]\);\s+refreshMemberAudioDetails\(client\);/);
  assert.match(mainSource, /localMuted: !person\.isSelf && clientAudioPreferences\(person\)\.muted/);
  const refreshStart = mainSource.indexOf("function refreshMemberAudioDetails(client)");
  const refreshEnd = mainSource.indexOf("function readThemeMode()", refreshStart);
  assert.ok(refreshStart >= 0 && refreshEnd > refreshStart);
  const refresh = mainSource.slice(refreshStart, refreshEnd);
  assert.match(refresh, /workspaceDetailMatchesMember\(client\)/);
  assert.match(refresh, /queueMicrotask\(\(\) =>/);
  assert.match(refresh, /if \(workspaceDetailMatchesMember\(client\)\) renderWorkspaceItem\(\)/);
  assert.match(mainSource, /localStatus: detailsStatusOverrides/);
  assert.match(mainSource, /overrides\.inputMuted = snapshot\.client_input_muted/);
  assert.match(mainSource, /overrides\.outputMuted = snapshot\.client_output_muted/);
  assert.match(mainSource, /overrides\.inputHardware = snapshot\.client_input_hardware/);
  assert.match(mainSource, /overrides\.outputHardware = snapshot\.client_output_hardware/);
  assert.match(mainSource, /if \(changed\) refreshMemberAudioDetails\(currentSelfClient\(\)\)/);
});

test("status icon sprite symbols are present in the shared sprite sheet", () => {
  for (const symbol of [
    "phonetic_available",
    "away",
    "audio_input",
    "channel_commander",
    "audio_output_muted",
    "audio_input_muted",
    "audio_input_muted_local",
    "item_accept",
  ]) {
    assert.ok(icons.includes('id="' + symbol + '"'), "missing sprite symbol: " + symbol);
  }
});
