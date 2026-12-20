import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { NOTIFICATION_EVENT_SUBTYPES as subtype } from "../public/js/notification-sounds.js";
import { hasPendingTalkPowerRequest } from "../public/js/talk-power-notification-model.js";

const mainSource = readFileSync(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);

function loadNotificationHelpers() {
  const start = mainSource.indexOf("function notificationActorIsSelf");
  const end = mainSource.indexOf("function recordServerEvent", start);
  assert.ok(start >= 0 && end > start, "notification runtime helpers must be present");

  const context = {
    NOTIFICATION_EVENT_SUBTYPES: subtype,
    state: { clid: 42, cid: "10", uid: "self-uid" },
    micMode: "open",
    pushMuteHeld: false,
    hasPendingTalkPowerRequest,
  };
  vm.runInNewContext(
    `${mainSource.slice(start, end)}
this.notificationHelpers = {
  notificationActorIsSelf,
  notificationSubtypeForChannelChange,
  notificationSubtypeForChannelDelete,
  notificationSubtypeForServerEdit,
  notificationSubtypeForClientMove,
  notificationSubtypeForClientLeave,
  notificationClientUpdateSubtypes,
  shouldNotifyTalkingWhileMuted,
  notificationSubtypeForWhisperFailure,
  memberMovedChatMessageKey,
};`,
    context,
  );
  return context.notificationHelpers;
}

const helpers = loadNotificationHelpers();
const self = { id: 42, uid: "self-uid" };
const other = { id: 77, uid: "other-uid" };

test("channel notifications follow the native self/current-channel rules", () => {
  const current = { id: "10", parentID: "1", order: "2" };
  const otherChannel = { id: "11", parentID: "1", order: "3" };
  const base = {
    selfClientId: 42,
    selfUid: "self-uid",
    currentChannelId: "10",
  };

  assert.equal(
    helpers.notificationSubtypeForChannelChange({
      ...base,
      invoker: self,
      previousChannel: null,
      channel: otherChannel,
      eventType: "created",
    }),
    subtype.channelCreated,
  );
  assert.equal(
    helpers.notificationSubtypeForChannelChange({
      ...base,
      invoker: self,
      previousChannel: null,
      channel: otherChannel,
      eventType: "edited",
      detailChanged: true,
    }),
    subtype.channelEdited,
  );
  assert.equal(
    helpers.notificationSubtypeForChannelChange({
      ...base,
      invoker: self,
      previousChannel: { ...otherChannel, order: "2" },
      channel: otherChannel,
      orderChanged: true,
    }),
    subtype.channelMoved,
  );
  assert.equal(
    helpers.notificationSubtypeForChannelChange({
      ...base,
      invoker: self,
      previousChannel: current,
      channel: current,
      detailChanged: true,
    }),
    subtype.channelEdited,
  );
  assert.equal(
    helpers.notificationSubtypeForChannelChange({
      ...base,
      invoker: other,
      previousChannel: current,
      channel: current,
      detailChanged: true,
    }),
    subtype.currentChannelEdited,
  );
  assert.equal(
    helpers.notificationSubtypeForChannelChange({
      ...base,
      invoker: other,
      previousChannel: otherChannel,
      channel: otherChannel,
      detailChanged: true,
    }),
    null,
  );
  assert.equal(
    helpers.notificationSubtypeForChannelDelete({
      invoker: self,
      selfClientId: 42,
      selfUid: "self-uid",
    }),
    subtype.channelDeleted,
  );
  assert.equal(
    helpers.notificationSubtypeForChannelDelete({
      invoker: other,
      selfClientId: 42,
      selfUid: "self-uid",
    }),
    null,
  );
});

test("server edits notify only when the current client made the edit", () => {
  assert.equal(
    helpers.notificationSubtypeForServerEdit({
      invoker: self,
      selfClientId: 42,
      selfUid: "self-uid",
    }),
    subtype.serverEdited,
  );
  assert.equal(
    helpers.notificationSubtypeForServerEdit({
      invoker: other,
      selfClientId: 42,
      selfUid: "self-uid",
    }),
    null,
  );
});

test("member move chat events use the pre-move channel from the real protocol frame", () => {
  assert.equal(
    helpers.memberMovedChatMessageKey({
      isSelf: false,
      clientType: 0,
      oldChannelId: "9",
      newChannelId: "10",
      currentChannelId: "10",
    }),
    "message.member_joined",
  );
  assert.equal(
    helpers.memberMovedChatMessageKey({
      isSelf: false,
      clientType: 0,
      oldChannelId: "10",
      newChannelId: "11",
      currentChannelId: "10",
    }),
    "message.member_left",
  );
  assert.equal(
    helpers.memberMovedChatMessageKey({
      isSelf: false,
      clientType: 0,
      oldChannelId: "11",
      newChannelId: "11",
      currentChannelId: "10",
    }),
    null,
  );
  assert.equal(
    helpers.memberMovedChatMessageKey({
      isSelf: true,
      clientType: 0,
      oldChannelId: "9",
      newChannelId: "10",
      currentChannelId: "10",
    }),
    null,
  );
});

test("client moves use the native self, moderation, and current-channel subtypes", () => {
  const move = options => helpers.notificationSubtypeForClientMove({
    currentChannelId: "10",
    oldChannelId: "10",
    newChannelId: "11",
    ...options,
  });

  assert.equal(move({ isSelf: true, reasonID: 0 }), subtype.switchedChannel);
  assert.equal(move({ isSelf: true, reasonID: 1 }), subtype.movedChannel);
  assert.equal(move({ isSelf: true, reasonID: 4 }), subtype.kickedChannel);
  assert.equal(move({ isSelf: true, reasonID: 5 }), subtype.kickedServer);
  assert.equal(move({ isSelf: true, reasonID: 6 }), subtype.banned);
  assert.equal(
    move({ isSelf: true, reasonID: 0, targetHasRecording: true }),
    subtype.switchedToRecordingChannel,
  );
  assert.equal(
    move({ isSelf: false, reasonID: 0, oldChannelId: "0", newChannelId: "10" }),
    subtype.connectedToCurrentChannel,
  );
  assert.equal(
    move({ isSelf: false, reasonID: 1, oldChannelId: "9", newChannelId: "10" }),
    subtype.movedToCurrentChannel,
  );
  assert.equal(
    move({ isSelf: false, reasonID: 4, oldChannelId: "9", newChannelId: "10" }),
    subtype.kickedToCurrentChannel,
  );
  assert.equal(
    move({ isSelf: false, reasonID: 1 }),
    subtype.movedAwayFromCurrentChannel,
  );
  assert.equal(
    move({ isSelf: false, reasonID: 4 }),
    subtype.kickedAwayFromCurrentChannel,
  );
});

test("current-channel disconnects preserve timeout, kick, ban, and normal reasons", () => {
  const leave = reasonID => helpers.notificationSubtypeForClientLeave({
    departed: { id: 77, cid: "10", isSelf: false },
    reasonID,
    currentChannelId: "10",
  });

  assert.equal(leave(3), subtype.connectionLostInCurrentChannel);
  assert.equal(leave(4), subtype.kickedAwayFromCurrentChannel);
  assert.equal(leave(5), subtype.kickedServerFromCurrentChannel);
  assert.equal(leave(6), subtype.bannedFromCurrentChannel);
  assert.equal(leave(0), subtype.disconnectedFromCurrentChannel);
  assert.equal(
    helpers.notificationSubtypeForClientLeave({
      departed: { id: 42, cid: "10", isSelf: true },
      reasonID: 0,
      currentChannelId: "10",
    }),
    null,
  );
});

test("talk-power grant, revoke, and request map to the native client-update sounds", () => {
  const selfBase = {
    id: 42,
    uid: "self-uid",
    cid: "10",
    isSelf: true,
    serverGroups: [],
  };
  assert.deepEqual(
    Array.from(helpers.notificationClientUpdateSubtypes({
      previous: { ...selfBase, isTalker: false },
      next: { ...selfBase, isTalker: true },
      currentChannelId: "10",
    })),
    [subtype.talkPowerGranted],
  );
  assert.deepEqual(
    Array.from(helpers.notificationClientUpdateSubtypes({
      previous: { ...selfBase, isTalker: true },
      next: { ...selfBase, isTalker: false },
      currentChannelId: "10",
    })),
    [subtype.talkPowerRevoked],
  );
  assert.deepEqual(
    Array.from(helpers.notificationClientUpdateSubtypes({
      previous: {
        id: 77,
        uid: "other-uid",
        cid: "10",
        isSelf: false,
        talkRequest: false,
      },
      next: {
        id: 77,
        uid: "other-uid",
        cid: "10",
        isSelf: false,
        talkRequest: true,
      },
      currentChannelId: "10",
    })),
    [subtype.talkPowerRequested],
  );
});

test("talking while locally muted notifies once at the start of speech", () => {
  const base = {
    clid: 42,
    selfClientId: 42,
    mode: "muted",
    pushMuted: false,
  };
  assert.equal(
    helpers.shouldNotifyTalkingWhileMuted({
      ...base,
      talking: true,
      wasTalking: false,
    }),
    true,
  );
  assert.equal(
    helpers.shouldNotifyTalkingWhileMuted({
      ...base,
      talking: true,
      wasTalking: true,
    }),
    false,
  );
  assert.equal(
    helpers.shouldNotifyTalkingWhileMuted({
      ...base,
      mode: "open",
      talking: true,
      wasTalking: false,
    }),
    false,
  );
});

test("whisper failures map only known bridge conditions", () => {
  assert.equal(
    helpers.notificationSubtypeForWhisperFailure({
      mode: "muted",
      targetCount: 1,
    }),
    subtype.whisperNoInput,
  );
  assert.equal(
    helpers.notificationSubtypeForWhisperFailure({
      mode: "open",
      targetCount: 0,
    }),
    subtype.whisperNoTarget,
  );
  assert.equal(
    helpers.notificationSubtypeForWhisperFailure({
      mode: "open",
      targetCount: 1,
      error: "The whisper list is invalid or corrupted",
    }),
    subtype.whisperInvalidList,
  );
  assert.equal(
    helpers.notificationSubtypeForWhisperFailure({
      mode: "open",
      targetCount: 1,
      error: "permission denied",
    }),
    null,
  );
});

test("optional bridge notifications require explicit real event frames", () => {
  for (const type of [
    "whisperReceived",
    "whisperError",
    "streamEvent",
    "callEvent",
    "localRecordingEvent",
  ]) {
    assert.match(mainSource, new RegExp(`case "${type}"`));
  }
  assert.doesNotMatch(mainSource, /setInterval\([^)]*playNotification/);
  assert.doesNotMatch(
    mainSource,
    /actionId === "(?:streamFocused|recordStart|recordStop|recordTogglePause)"[^{]*\{[^}]*playNotification/,
  );
});

test("runtime forwards reconnect state to the native log-error sound gate", () => {
  assert.match(
    mainSource,
    /reconnecting:\s*context\.reconnecting\s*\?\?\s*reconnectController\?\.active === true/,
  );
});

test("notification overlay follows modal dialogs and uses an independent coordinate host", () => {
  assert.match(
    mainSource,
    /querySelectorAll\("dialog\[open\]"\)\]\s*\.filter\(dialog => dialog\.matches\(":modal"\)\)/,
  );
  assert.match(
    mainSource,
    /const host = activeModal \|\| settingsActivity \|\| notificationOverlayHome;/,
  );
  assert.match(
    mainSource,
    /const coordinateHost = settingsActivity \|\| activeModal \|\| primaryActivity \|\| el\.layout;/,
  );
  assert.match(
    mainSource,
    /const fixedWithinDialog = context\.host instanceof HTMLDialogElement;/,
  );
  assert.match(
    mainSource,
    /function syncNotificationOverlayAfterDialogTransition\(\) \{[\s\S]*?queueMicrotask\([\s\S]*?syncNotificationOverlayHost\(\);[\s\S]*?syncNotificationOverlayBounds\(\);[\s\S]*?requestAnimationFrame\([\s\S]*?syncNotificationOverlayHost\(\);[\s\S]*?syncNotificationOverlayBounds\(\);/,
  );
  assert.match(
    mainSource,
    /document\.addEventListener\("toggle", event => \{[\s\S]*?syncNotificationOverlayAfterDialogTransition\(\);/,
  );
});

test("notification swipe gestures leave interactive controls clickable", () => {
  assert.match(
    mainSource,
    /event\.target\.closest\(\s*"\.ts-notification-close, \.ts-notification-expander, " \+\s*"\.ts-notification-widget \.ts-notification-title, \.ts-notification-poke-text, " \+\s*"\.ts-notification-widget \.ts-notification-actions, " \+\s*"button, a, input, select, textarea, \[role=button\]"/,
  );
});
