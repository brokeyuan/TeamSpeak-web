export const TALK_POWER_NOTIFICATION_MODE = Object.freeze({
  NONE: "none",
  PERMISSION: "permission",
  MISSING: "missing",
  PENDING: "pending",
});

export const TALK_POWER_MESSAGE_MAX_LENGTH = 50;

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function hasPendingTalkPowerRequest(value) {
  if (value === true) return true;
  const timestamp = finiteNumber(value);
  return timestamp !== null && timestamp > 0;
}

export function pendingTalkPowerTimestamp(value) {
  if (!hasPendingTalkPowerRequest(value) || typeof value === "boolean") return null;
  return finiteNumber(value);
}

export function doesClientNeedTalkPower(self, channel) {
  if (!self || self.isTalker === true) return false;
  const talkPower = finiteNumber(self.talkPower);
  const neededTalkPower = finiteNumber(channel?.neededTalkPower);
  return talkPower !== null &&
    neededTalkPower !== null &&
    talkPower < neededTalkPower;
}

export function resolveTalkPowerNotificationMode({
  connected,
  self,
  channel,
  canRequestTalkPower,
  ignored = false,
} = {}) {
  if (!connected || !self) return TALK_POWER_NOTIFICATION_MODE.NONE;
  if (hasPendingTalkPowerRequest(self.talkRequest)) {
    return TALK_POWER_NOTIFICATION_MODE.PENDING;
  }
  if (!doesClientNeedTalkPower(self, channel)) {
    return TALK_POWER_NOTIFICATION_MODE.NONE;
  }
  if (canRequestTalkPower === null || canRequestTalkPower === undefined) {
    return TALK_POWER_NOTIFICATION_MODE.PERMISSION;
  }
  if (canRequestTalkPower !== true || ignored === true) {
    return TALK_POWER_NOTIFICATION_MODE.NONE;
  }
  return TALK_POWER_NOTIFICATION_MODE.MISSING;
}

export function normalizeTalkPowerReason(value) {
  return String(value ?? "").trim();
}
