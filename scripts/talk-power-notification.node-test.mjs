import assert from "node:assert/strict";
import test from "node:test";
import {
  TALK_POWER_MESSAGE_MAX_LENGTH,
  TALK_POWER_NOTIFICATION_MODE,
  doesClientNeedTalkPower,
  hasPendingTalkPowerRequest,
  normalizeTalkPowerReason,
  resolveTalkPowerNotificationMode,
} from "../public/js/talk-power-notification-model.js";

const self = {
  isSelf: true,
  isTalker: false,
  talkPower: 10,
  talkRequest: false,
};
const channel = { neededTalkPower: 20 };

test("talk power missing state follows the native eligibility order", () => {
  assert.equal(resolveTalkPowerNotificationMode({
    connected: true,
    self,
    channel,
    canRequestTalkPower: true,
  }), TALK_POWER_NOTIFICATION_MODE.MISSING);
});

test("talk power pending state is independent from request capability and ignore state", () => {
  assert.equal(hasPendingTalkPowerRequest(1_700_000_000), true);
  assert.equal(hasPendingTalkPowerRequest(0), false);
  assert.equal(resolveTalkPowerNotificationMode({
    connected: true,
    self: { ...self, talkRequest: 1_700_000_000 },
    channel,
    canRequestTalkPower: false,
    ignored: true,
  }), TALK_POWER_NOTIFICATION_MODE.PENDING);
});

test("talk power permission is resolved before the missing prompt is shown", () => {
  assert.equal(resolveTalkPowerNotificationMode({
    connected: true,
    self,
    channel,
    canRequestTalkPower: null,
  }), TALK_POWER_NOTIFICATION_MODE.PERMISSION);
});

test("talk power prompt hides when connected client has enough power or permission", () => {
  assert.equal(doesClientNeedTalkPower({ ...self, talkPower: 20 }, channel), false);
  assert.equal(doesClientNeedTalkPower({ ...self, isTalker: true }, channel), false);
  assert.equal(doesClientNeedTalkPower({ ...self, talkPower: undefined }, channel), false);
  assert.equal(doesClientNeedTalkPower(self, { neededTalkPower: undefined }), false);
  assert.equal(resolveTalkPowerNotificationMode({
    connected: true,
    self,
    channel,
    canRequestTalkPower: false,
  }), TALK_POWER_NOTIFICATION_MODE.NONE);
  assert.equal(resolveTalkPowerNotificationMode({
    connected: true,
    self,
    channel,
    canRequestTalkPower: true,
    ignored: true,
  }), TALK_POWER_NOTIFICATION_MODE.NONE);
});

test("talk power prompt disappears before connection or own client data is ready", () => {
  assert.equal(resolveTalkPowerNotificationMode({
    connected: false,
    self,
    channel,
    canRequestTalkPower: true,
  }), TALK_POWER_NOTIFICATION_MODE.NONE);
  assert.equal(resolveTalkPowerNotificationMode({
    connected: true,
    self: null,
    channel,
    canRequestTalkPower: true,
  }), TALK_POWER_NOTIFICATION_MODE.NONE);
});

test("talk power request message trims and preserves the native 50 character limit", () => {
  assert.equal(TALK_POWER_MESSAGE_MAX_LENGTH, 50);
  assert.equal(normalizeTalkPowerReason("  Please allow voice  "), "Please allow voice");
  assert.equal(normalizeTalkPowerReason(undefined), "");
  assert.equal(Array.from(normalizeTalkPowerReason("r".repeat(50))).length, 50);
});
