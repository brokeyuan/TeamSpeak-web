import assert from "node:assert/strict";
import test from "node:test";

import {
  connectionBlockedMessage,
  connectionBlockedPresentation,
  formatBanCountdown,
} from "../public/js/connection-blocked.js";

const nowTimestamp = Date.UTC(2026, 11, 11, 12, 0, 0);

test("a server kick presents the message and an immediate reconnect", () => {
  const presentation = connectionBlockedPresentation({
    kind: "kicked",
    nowTimestamp,
  });
  assert.equal(presentation.displayCountdown, false);
  assert.equal(presentation.showReconnect, true);
  assert.equal(
    connectionBlockedMessage({
      language: "en",
      kind: "kicked",
      invoker: "Server Admin",
      reason: "Please read the rules",
    }),
    "You have been kicked from the server by Server Admin:\n Please read the rules",
  );
});

test("a zero-duration ban is expired and offers reconnect", () => {
  const presentation = connectionBlockedPresentation({
    kind: "banned",
    duration: 0,
    nowTimestamp,
  });
  assert.equal(presentation.permanent, false);
  assert.equal(presentation.displayCountdown, true);
  assert.equal(presentation.countdownText, "00:00");
  assert.equal(presentation.countdownLabel, "Time remaining");
  assert.equal(presentation.showReconnect, true);
});

test("an explicit permanent ban shows infinity and hides reconnect", () => {
  const presentation = connectionBlockedPresentation({
    kind: "banned",
    duration: 0,
    permanent: true,
    nowTimestamp,
  });
  assert.equal(presentation.permanent, true);
  assert.equal(presentation.displayCountdown, true);
  assert.equal(presentation.countdownText, "∞");
  assert.equal(presentation.countdownLabel, "Permanent Ban");
  assert.equal(presentation.showReconnect, false);
});

test("a negative-duration ban is permanent and has no reconnect action", () => {
  const presentation = connectionBlockedPresentation({
    kind: "banned",
    duration: -1,
    nowTimestamp,
  });
  assert.equal(presentation.permanent, true);
  assert.equal(presentation.displayCountdown, true);
  assert.equal(presentation.countdownText, "∞");
  assert.equal(presentation.countdownLabel, "Permanent Ban");
  assert.equal(presentation.showReconnect, false);
});

test("a finite ban reveals reconnect only after expiry", () => {
  const active = connectionBlockedPresentation({
    kind: "banned",
    duration: 30,
    nowTimestamp,
  });
  const expired = connectionBlockedPresentation({
    kind: "banned",
    duration: 30,
    nowTimestamp: nowTimestamp + 30_000,
    endTimestamp: active.endTimestamp,
  });
  assert.equal(active.displayCountdown, true);
  assert.equal(active.showReconnect, false);
  assert.equal(expired.showReconnect, true);
});

test("anti-flood bans keep the countdown hidden while still honoring expiry", () => {
  const active = connectionBlockedPresentation({
    kind: "banned",
    duration: 30,
    isAntiflood: true,
    nowTimestamp,
  });
  const expired = connectionBlockedPresentation({
    kind: "banned",
    duration: 30,
    isAntiflood: true,
    nowTimestamp: nowTimestamp + 30_000,
    endTimestamp: active.endTimestamp,
  });
  assert.equal(active.displayCountdown, false);
  assert.equal(active.showReconnect, false);
  assert.equal(expired.showReconnect, true);
});

test("long ban durations use native TS6 year month day and hour formatting", () => {
  const twoYearsOneMonthThreeDays = (
    2 * 365 * 86400 + 30 * 86400 + 3 * 86400
  ) * 1000;
  const threeDaysFourHours = (3 * 86400 + 4 * 3600) * 1000;
  assert.equal(
    formatBanCountdown(nowTimestamp + twoYearsOneMonthThreeDays, nowTimestamp),
    "2 Years, 1 Month, 3 Days",
  );
  assert.equal(
    formatBanCountdown(nowTimestamp + threeDaysFourHours, nowTimestamp),
    "3 Days, 4 Hours",
  );
  assert.equal(
    formatBanCountdown(nowTimestamp + 65_000, nowTimestamp),
    "01:05",
  );
});
