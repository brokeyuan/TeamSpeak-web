import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import {
  NOTIFICATION_EVENT_SUBTYPES,
  NOTIFICATION_EVENT_TYPES,
  NOTIFICATION_SOUND_ROUTES,
  createNotificationSoundPlayer,
  notificationSubtypeForRecordingCue,
  notificationPreferences,
  notificationStateFor,
  resolveNotificationSound,
} from "../public/js/notification-sounds.js";

const soundDirectory = new URL("../public/sound/", import.meta.url);
const settingsSource = readFileSync(new URL("../public/js/settings.js", import.meta.url), "utf8");
const settingsStyles = readFileSync(new URL("../public/css/settings.css", import.meta.url), "utf8");

function storageWith({ workspace = {}, sound = null } = {}) {
  const values = new Map([["tsweb_workspace_preferences", JSON.stringify(workspace)]]);
  if (sound !== null) values.set("soundNotifications", JSON.stringify(sound));
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("native sound table covers every extracted route", () => {
  const routeCount = Object.values(NOTIFICATION_SOUND_ROUTES)
    .reduce((total, routes) => total + Object.keys(routes).length, 0);
  assert.equal(routeCount, 67);
  assert.equal(
    resolveNotificationSound(
      NOTIFICATION_EVENT_TYPES.clientMove,
      NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    )?.soundFile,
    "channel_switched",
  );
  assert.equal(
    resolveNotificationSound(
      NOTIFICATION_EVENT_TYPES.textMessage,
      NOTIFICATION_EVENT_SUBTYPES.poked,
    )?.soundFile,
    "you_were_poked",
  );
  assert.equal(
    resolveNotificationSound(
      NOTIFICATION_EVENT_TYPES.permissionError,
      NOTIFICATION_EVENT_SUBTYPES.permissionDenied,
    )?.soundFile,
    "insufficient_permissions",
  );
});

test("every routed event has the corresponding extracted WAV resource", () => {
  const files = new Set(readdirSync(soundDirectory).filter(name => name.endsWith(".wav")));
  assert.equal(files.size, 61);
  const routedFiles = new Set(
    Object.values(NOTIFICATION_SOUND_ROUTES)
      .flatMap(routes => Object.values(routes))
      .map(route => `${route.soundFile}.wav`),
  );
  assert.deepEqual([...routedFiles].filter(name => !files.has(name)), []);
});

test("native sound settings disable a whole category or one event", () => {
  const disabledCategory = [{
    eventCategory: 0,
    globalEnabledState: false,
    groupItems: [],
  }];
  assert.equal(notificationStateFor(
    { soundSettings: disabledCategory },
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
  ), 0);

  const disabledClientMove = [{
    eventCategory: 0,
    globalEnabledState: true,
    groupItems: [{
      coalescedSettings: [{
        mapper: {
          defaultEventType: NOTIFICATION_EVENT_TYPES.clientMove,
          subType: NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
        },
        state: 0,
      }],
    }],
  }];
  assert.equal(notificationStateFor(
    { soundSettings: disabledClientMove },
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
  ), 0);
});

test("double-encoded native sound settings are repaired before runtime gating", () => {
  const sound = [{
    eventCategory: 0,
    globalEnabledState: false,
    groupItems: [],
  }];
  const preferences = notificationPreferences({
    getItem(key) {
      if (key === "soundNotifications") return JSON.stringify(JSON.stringify(sound));
      return null;
    },
  });
  assert.equal(notificationStateFor(
    preferences,
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
  ), 0);
});

test("corrupt or partial sound settings retain the native defaults", () => {
  const complete = notificationPreferences(storageWith());
  const broken = notificationPreferences(storageWith({ sound: {} }));
  const empty = notificationPreferences(storageWith({ sound: [] }));
  const partial = notificationPreferences(storageWith({
    sound: [{
      eventCategory: 0,
      globalEnabledState: false,
      groupItems: [],
    }],
  }));

  assert.equal(
    notificationStateFor(
      broken,
      NOTIFICATION_EVENT_TYPES.clientMove,
      NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    ),
    notificationStateFor(
      complete,
      NOTIFICATION_EVENT_TYPES.clientMove,
      NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    ),
  );
  assert.equal(
    notificationStateFor(
      empty,
      NOTIFICATION_EVENT_TYPES.clientMove,
      NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    ),
    notificationStateFor(
      complete,
      NOTIFICATION_EVENT_TYPES.clientMove,
      NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    ),
  );
  assert.equal(
    notificationStateFor(
      partial,
      NOTIFICATION_EVENT_TYPES.clientMove,
      NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    ),
    0,
  );
  assert.equal(
    notificationStateFor(
      partial,
      NOTIFICATION_EVENT_TYPES.textMessage,
      NOTIFICATION_EVENT_SUBTYPES.poked,
    ),
    notificationStateFor(
      complete,
      NOTIFICATION_EVENT_TYPES.textMessage,
      NOTIFICATION_EVENT_SUBTYPES.poked,
    ),
  );
});

test("coalesced notification rows use the parent state until advanced editing is open", () => {
  const settings = [{
    eventCategory: 0,
    globalEnabledState: true,
    groupItems: [{
      isAdvanced: false,
      state: 2,
      coalescedSettings: [{
        mapper: {
          defaultEventType: NOTIFICATION_EVENT_TYPES.clientMove,
          subType: NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
        },
        state: 0,
      }],
    }],
  }];
  const preferences = { soundSettings: settings };
  assert.equal(notificationStateFor(
    preferences,
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
  ), 2);

  settings[0].groupItems[0].isAdvanced = true;
  assert.equal(notificationStateFor(
    preferences,
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
  ), 0);
  assert.equal(notificationStateFor(
    preferences,
    NOTIFICATION_EVENT_TYPES.textMessage,
    NOTIFICATION_EVENT_SUBTYPES.poked,
  ), 0);
});

test("muted talking uses the native unthrottled stop sound route", () => {
  const sound = resolveNotificationSound(
    NOTIFICATION_EVENT_TYPES.talkStatus,
    NOTIFICATION_EVENT_SUBTYPES.talkingWhileMuted,
  );
  assert.equal(sound.soundFile, "stop_talking");
  assert.equal(sound.time, undefined);
  assert.equal(sound.maxRepeat, undefined);
});

test("recording cue mapping preserves the numeric zero started subtype", () => {
  assert.equal(
    notificationSubtypeForRecordingCue("recordingStarted"),
    NOTIFICATION_EVENT_SUBTYPES.recordingStarted,
  );
  assert.equal(
    notificationSubtypeForRecordingCue("recordingStopped"),
    NOTIFICATION_EVENT_SUBTYPES.recordingStopped,
  );
  assert.equal(
    notificationSubtypeForRecordingCue("recordingPaused"),
    NOTIFICATION_EVENT_SUBTYPES.recordingPaused,
  );
  assert.equal(
    notificationSubtypeForRecordingCue("recordingResumed"),
    NOTIFICATION_EVENT_SUBTYPES.recordingResumed,
  );
  assert.equal(notificationSubtypeForRecordingCue("unknown"), undefined);
  assert.equal(notificationSubtypeForRecordingCue(0), undefined);
});

test("recording sounds retain the native per-file throttle windows", () => {
  const cases = [
    ["recordingStarted", 500],
    ["recordingStopped", 500],
    ["recordingPaused", 300],
    ["recordingResumed", 300],
  ];
  for (const [cue, throttle] of cases) {
    const subtype = notificationSubtypeForRecordingCue(cue);
    const sound = resolveNotificationSound(
      NOTIFICATION_EVENT_TYPES.localRecording,
      subtype,
    );
    assert.equal(sound.time, throttle);
    assert.equal(sound.maxRepeat, -1);
  }
});

test("only talking while muted is disabled in the native warnings defaults", () => {
  const preferences = notificationPreferences(storageWith());
  assert.equal(notificationStateFor(
    preferences,
    NOTIFICATION_EVENT_TYPES.talkStatus,
    NOTIFICATION_EVENT_SUBTYPES.talkingWhileMuted,
  ), 0);
  assert.equal(notificationStateFor(
    preferences,
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
  ), 1);
  assert.equal(notificationStateFor(
    preferences,
    NOTIFICATION_EVENT_TYPES.log,
    NOTIFICATION_EVENT_SUBTYPES.logError,
  ), 1);
  assert.equal(notificationStateFor(
    preferences,
    NOTIFICATION_EVENT_TYPES.permissionError,
    NOTIFICATION_EVENT_SUBTYPES.permissionDenied,
  ), 1);
});

test("player uses the native file and decibel volume", async () => {
  const played = [];
  class FakeAudio {
    constructor(source) {
      this.source = source;
      played.push(this);
    }
    play() {
      return Promise.resolve();
    }
  }
  const storage = storageWith({
    workspace: {
      "settings.notifications.device": "voice",
      "settings.notifications.volume": -20,
    },
  });
  const player = createNotificationSoundPlayer({
    storage,
    AudioClass: FakeAudio,
    now: () => 1000,
  });

  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.movedChannel,
  ), true);
  assert.equal(played.length, 1);
  assert.equal(played[0].source, "/sound/you_were_moved.wav");
  assert.ok(Math.abs(played[0].volume - 0.1) < 1e-10);
});

test("player throttles duplicate files and honors forced playback", async () => {
  const played = [];
  class FakeAudio {
    constructor(source) {
      this.source = source;
      played.push(this);
    }
    play() {
      return Promise.resolve();
    }
  }
  let clock = 1000;
  const player = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: FakeAudio,
    now: () => clock,
  });
  const event = [
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.joinedCurrentChannel,
  ];

  assert.equal(await player.play(...event), true);
  clock = 1500;
  assert.equal(await player.play(...event), false);
  assert.equal(await player.play(...event, { force: true }), true);
  clock = 2600;
  assert.equal(await player.play(...event), true);
  assert.equal(played.length, 3);
});

test("player suppresses log errors while reconnecting without poisoning the throttle", async () => {
  const played = [];
  class FakeAudio {
    constructor(source) {
      this.source = source;
      played.push(this);
    }
    play() {
      return Promise.resolve();
    }
  }
  const player = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: FakeAudio,
    now: () => 1000,
  });
  const logError = [
    NOTIFICATION_EVENT_TYPES.log,
    NOTIFICATION_EVENT_SUBTYPES.logError,
  ];

  assert.equal(await player.play(...logError, { reconnecting: true }), false);
  assert.equal(played.length, 0);
  assert.equal(await player.play(...logError, { reconnecting: false }), true);
  assert.equal(played.length, 1);
});

test("reconnecting suppression applies to log errors, not permission errors", async () => {
  const played = [];
  class FakeAudio {
    constructor(source) {
      this.source = source;
      played.push(this);
    }
    play() {
      return Promise.resolve();
    }
  }
  const player = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: FakeAudio,
    now: () => 1000,
  });

  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.permissionError,
    NOTIFICATION_EVENT_SUBTYPES.permissionDenied,
    { reconnecting: true },
  ), true);
  assert.equal(played.length, 1);
});

test("notification playback failures stay silent and do not commit throttling", async () => {
  let clock = 1000;
  let attempts = 0;
  class PlayRejectsThenSucceeds {
    play() {
      attempts++;
      return attempts === 1
        ? Promise.reject(new Error("playback denied"))
        : Promise.resolve();
    }
  }
  class PlayThrows {
    play() {
      throw new Error("playback denied");
    }
  }
  class ConstructorThrows {
    constructor() {
      throw new Error("audio unavailable");
    }
  }
  const playThrows = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: PlayThrows,
    now: () => clock,
  });
  const retryable = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: PlayRejectsThenSucceeds,
    now: () => clock,
  });
  const constructorThrows = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: ConstructorThrows,
    now: () => clock,
  });
  const event = [
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.joinedCurrentChannel,
  ];

  assert.equal(await playThrows.play(...event), false);
  assert.equal(await retryable.play(...event), false);
  clock += 200;
  assert.equal(await retryable.play(...event), true);
  assert.equal(await constructorThrows.play(...event), false);
});

test("player suppresses non-important sounds while output is muted", async () => {
  const played = [];
  class FakeAudio {
    constructor(source) {
      this.source = source;
      played.push(this);
    }
    play() {
      return Promise.resolve();
    }
  }
  const storage = storageWith({
    sound: [{
      eventCategory: 0,
      globalEnabledState: true,
      groupItems: [{
        state: 1,
        isAdvanced: true,
        coalescedSettings: [
          {
            mapper: {
              defaultEventType: NOTIFICATION_EVENT_TYPES.clientMove,
              subType: NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
            },
            state: 1,
          },
          {
            mapper: {
              defaultEventType: NOTIFICATION_EVENT_TYPES.clientMove,
              subType: NOTIFICATION_EVENT_SUBTYPES.banned,
            },
            state: 2,
          },
        ],
      }],
    }],
  });
  const player = createNotificationSoundPlayer({ storage, AudioClass: FakeAudio });

  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    { outputMuted: true },
  ), false);
  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.banned,
    { outputMuted: true },
  ), true);
});

test("player preserves the native away and self-mute exception rules", async () => {
  class FakeAudio {
    play() {
      return Promise.resolve();
    }
  }
  const player = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: FakeAudio,
  });

  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.joinedCurrentChannel,
    { away: true },
  ), false);
  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientUpdate,
    NOTIFICATION_EVENT_SUBTYPES.away,
    { away: true },
  ), true);
  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientUpdate,
    NOTIFICATION_EVENT_SUBTYPES.playbackMuted,
    { outputMuted: true },
  ), true);
});

test("player routes notifications to the selected voice output device", async () => {
  const played = [];
  class FakeAudio {
    constructor(source) {
      this.source = source;
      played.push(this);
    }

    setSinkId(deviceId) {
      this.sinkId = deviceId;
      return Promise.resolve();
    }

    play() {
      this.didPlay = true;
      return Promise.resolve();
    }
  }
  const player = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: FakeAudio,
  });

  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    { voiceDeviceId: "speaker-a" },
  ), true);
  assert.equal(played[0].sinkId, "speaker-a");
  assert.equal(played[0].didPlay, true);
});

test("player routes an explicit notification device independently from voice playback", async () => {
  const played = [];
  class FakeAudio {
    constructor(source) {
      this.source = source;
      played.push(this);
    }

    setSinkId(deviceId) {
      this.sinkId = deviceId;
      return Promise.resolve();
    }

    play() {
      this.didPlay = true;
      return Promise.resolve();
    }
  }
  const player = createNotificationSoundPlayer({
    storage: storageWith({
      workspace: { "settings.notifications.device": "speaker-notifications" },
    }),
    AudioClass: FakeAudio,
  });

  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    { voiceDeviceId: "speaker-voice" },
  ), true);
  assert.equal(played[0].sinkId, "speaker-notifications");
  assert.equal(played[0].didPlay, true);
});

test("player falls back to default output when setSinkId rejects", async () => {
  let didPlay = false;
  const sinkCalls = [];
  class RejectingSinkAudio {
    setSinkId(deviceId) {
      sinkCalls.push(deviceId);
      return deviceId === ""
        ? Promise.resolve()
        : Promise.reject(new DOMException("device unavailable", "NotFoundError"));
    }
    play() {
      didPlay = true;
      return Promise.resolve();
    }
  }
  const player = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: RejectingSinkAudio,
  });

  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    { voiceDeviceId: "missing-device" },
  ), true);
  assert.equal(didPlay, true);
  assert.deepEqual(sinkCalls, ["missing-device", ""]);
});

test("player falls back to default output when setSinkId throws synchronously", async () => {
  let didPlay = false;
  const sinkCalls = [];
  class ThrowingSinkAudio {
    setSinkId(deviceId) {
      sinkCalls.push(deviceId);
      if (deviceId !== "") {
        throw new DOMException("device unavailable", "NotAllowedError");
      }
    }
    play() {
      didPlay = true;
      return Promise.resolve();
    }
  }
  const player = createNotificationSoundPlayer({
    storage: storageWith(),
    AudioClass: ThrowingSinkAudio,
  });

  assert.equal(await player.play(
    NOTIFICATION_EVENT_TYPES.clientMove,
    NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
    { voiceDeviceId: "blocked-device" },
  ), true);
  assert.equal(didPlay, true);
  assert.deepEqual(sinkCalls, ["blocked-device", ""]);
});

test("notification settings retain the native list controls and geometry", () => {
  assert.match(
    settingsSource,
    /tsv-segmented-button tsv-action settings-segment settings-notification-mode-choice/,
  );
  assert.match(
    settingsSource,
    /tsv-item-text ts-notifications-content-item-button settings-notification-listen" role="button"/,
  );
  assert.match(
    settingsSource,
    /tsv-notifications-content-item tsv-action tsv-action-primary/,
  );
  assert.match(settingsStyles, /\.settings-segmented-notification \{[\s\S]*?width: 90px;[\s\S]*?height: 26px;/);
  assert.match(settingsStyles, /\.settings-notification-mode-choice \{[\s\S]*?padding: 0 4px;/);
  assert.doesNotMatch(settingsStyles, /\.settings-notification-mode-choice:nth-child\(-n \+ 2\) svg/);
});
