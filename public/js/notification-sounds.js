export const NOTIFICATION_EVENT_TYPES = Object.freeze({
  clientMove: 0,
  textMessage: 1,
  connectStatus: 2,
  clientUpdate: 3,
  channelEvent: 4,
  serverEdited: 5,
  talkStatus: 6,
  matrixMessage: 7,
  log: 8,
  permissionError: 9,
  whisperError: 10,
  whisper: 11,
  stream: 13,
  call: 14,
  localRecording: 15,
});

export const NOTIFICATION_EVENT_SUBTYPES = Object.freeze({
  switchedChannel: 0,
  movedChannel: 1,
  kickedChannel: 2,
  kickedServer: 3,
  banned: 4,
  joinedCurrentChannel: 5,
  leftCurrentChannel: 6,
  movedToCurrentChannel: 7,
  movedAwayFromCurrentChannel: 8,
  kickedToCurrentChannel: 9,
  kickedAwayFromCurrentChannel: 10,
  kickedServerFromCurrentChannel: 11,
  bannedFromCurrentChannel: 12,
  connectedToCurrentChannel: 13,
  disconnectedFromCurrentChannel: 14,
  connectionLostInCurrentChannel: 15,
  switchedToRecordingChannel: 16,
  fromClient: 0,
  toClient: 1,
  fromChannel: 2,
  toChannel: 3,
  fromServer: 4,
  toServer: 5,
  poked: 6,
  connected: 0,
  disconnected: 1,
  connectionLost: 2,
  failedToConnect: 3,
  talkPowerGranted: 0,
  talkPowerRevoked: 1,
  talkPowerRequested: 2,
  captureMuted: 3,
  captureUnmuted: 4,
  playbackMuted: 5,
  playbackUnmuted: 6,
  away: 7,
  present: 8,
  channelGroupChanged: 9,
  serverGroupAssigned: 10,
  serverGroupRevoked: 11,
  channelRecordingStarted: 12,
  channelRecordingStopped: 13,
  channelCreated: 0,
  channelEdited: 1,
  channelDeleted: 2,
  channelMoved: 3,
  currentChannelEdited: 4,
  serverEdited: 0,
  talkingWhileMuted: 0,
  matrixOutgoing: 0,
  matrixIncomingFirst: 1,
  matrixIncomingFollowUp: 2,
  matrixIncomingInvite: 3,
  logError: 0,
  permissionDenied: 0,
  whisperNoInput: 0,
  whisperNoTarget: 1,
  whisperInvalidList: 2,
  whisperReceived: 0,
  streamStarted: 0,
  streamStopped: 1,
  callIncoming: 0,
  callOutgoing: 1,
  recordingStarted: 0,
  recordingStopped: 1,
  recordingPaused: 2,
  recordingResumed: 3,
});

const LOCAL_RECORDING_CUE_SUBTYPES = Object.freeze({
  recordingStarted: NOTIFICATION_EVENT_SUBTYPES.recordingStarted,
  recordingStopped: NOTIFICATION_EVENT_SUBTYPES.recordingStopped,
  recordingPaused: NOTIFICATION_EVENT_SUBTYPES.recordingPaused,
  recordingResumed: NOTIFICATION_EVENT_SUBTYPES.recordingResumed,
});

export function notificationSubtypeForRecordingCue(cue) {
  return typeof cue === "string" &&
    Object.prototype.hasOwnProperty.call(LOCAL_RECORDING_CUE_SUBTYPES, cue)
    ? LOCAL_RECORDING_CUE_SUBTYPES[cue]
    : undefined;
}

const { clientMove, textMessage, connectStatus, clientUpdate, channelEvent, serverEdited,
  talkStatus, matrixMessage, log, permissionError, whisperError, whisper, stream, call,
  localRecording } = NOTIFICATION_EVENT_TYPES;
const subtype = NOTIFICATION_EVENT_SUBTYPES;

function route(soundFile, options = {}) {
  return Object.freeze({ soundFile, ...options });
}

const routeGroups = {
  [talkStatus]: {
    [subtype.talkingWhileMuted]: route("stop_talking"),
  },
  [clientMove]: {
    [subtype.switchedChannel]: route("channel_switched"),
    [subtype.movedChannel]: route("you_were_moved"),
    [subtype.kickedChannel]: route("you_kicked_channel"),
    [subtype.kickedServer]: route("you_kicked_server"),
    [subtype.banned]: route("you_were_banned"),
    [subtype.joinedCurrentChannel]: route("neutral_switched_tocurrentchannel", { time: 1000, maxRepeat: -1 }),
    [subtype.leftCurrentChannel]: route("neutral_switched_awayfromcurrentchannel", { time: 1000, maxRepeat: -1 }),
    [subtype.movedToCurrentChannel]: route("neutral_moved_tocurrentchannel", { time: 100, maxRepeat: -1 }),
    [subtype.movedAwayFromCurrentChannel]: route("neutral_moved_awayfromcurrentchannel", { time: 100, maxRepeat: -1 }),
    [subtype.kickedToCurrentChannel]: route("neutral_kicked_channel_tocurrentchannel"),
    [subtype.kickedAwayFromCurrentChannel]: route("neutral_kicked_channel_awayfromcurrentchannel"),
    [subtype.kickedServerFromCurrentChannel]: route("neutral_kicked_server_currentchannel"),
    [subtype.bannedFromCurrentChannel]: route("neutral_banned_server_currentchannel"),
    [subtype.connectedToCurrentChannel]: route("neutral_connection_connected_currentchannel"),
    [subtype.disconnectedFromCurrentChannel]: route("neutral_connection_disconnected_currentchannel"),
    [subtype.connectionLostInCurrentChannel]: route("neutral_connection_connectionlost_currentchannel"),
    [subtype.switchedToRecordingChannel]: route("neutral_recording_active_currentchannel"),
  },
  [textMessage]: {
    [subtype.fromClient]: route("chat_message_inbound"),
    [subtype.toClient]: route("chat_message_outbound"),
    [subtype.fromChannel]: route("chat_message_inbound"),
    [subtype.toChannel]: route("chat_message_outbound"),
    [subtype.fromServer]: route("chat_message_inbound"),
    [subtype.toServer]: route("chat_message_outbound"),
    [subtype.poked]: route("you_were_poked"),
  },
  [connectStatus]: {
    [subtype.connected]: route("connected"),
    [subtype.disconnected]: route("disconnected"),
    [subtype.connectionLost]: route("connection_lost"),
    [subtype.failedToConnect]: route("error", { time: 1000 }),
  },
  [clientUpdate]: {
    [subtype.talkPowerGranted]: route("talkpower_granted"),
    [subtype.talkPowerRevoked]: route("talkpower_revoked"),
    [subtype.talkPowerRequested]: route("talkpower_requested"),
    [subtype.captureMuted]: route("mic_muted", { time: 100, maxRepeat: -1 }),
    [subtype.captureUnmuted]: route("mic_activated", { time: 100, maxRepeat: -1 }),
    [subtype.playbackMuted]: route("sound_muted", { time: 100, maxRepeat: -1 }),
    [subtype.playbackUnmuted]: route("sound_resumed", { time: 100, maxRepeat: -1 }),
    [subtype.away]: route("away_activated", { time: 100, maxRepeat: -1 }),
    [subtype.present]: route("away_deactivated", { time: 100, maxRepeat: -1 }),
    [subtype.channelGroupChanged]: route("channelgroup_changed", { time: 1000, maxRepeat: -1 }),
    [subtype.serverGroupAssigned]: route("servergroup_assigned", { time: 1000, maxRepeat: -1 }),
    [subtype.serverGroupRevoked]: route("servergroup_revoked", { time: 1000, maxRepeat: -1 }),
    [subtype.channelRecordingStarted]: route("neutral_recording_started_currentchannel"),
    [subtype.channelRecordingStopped]: route("neutral_recording_stopped_currentchannel"),
  },
  [channelEvent]: {
    [subtype.channelCreated]: route("channel_created"),
    [subtype.channelEdited]: route("channel_edited"),
    [subtype.channelDeleted]: route("channel_deleted"),
    [subtype.channelMoved]: route("channel_moved"),
    [subtype.currentChannelEdited]: route("your_channel_was_edited"),
  },
  [serverEdited]: {
    [subtype.serverEdited]: route("you_edited_server"),
  },
  [matrixMessage]: {
    [subtype.matrixOutgoing]: route("chat_message_outbound"),
    [subtype.matrixIncomingFirst]: route("chat_message_inbound"),
    [subtype.matrixIncomingFollowUp]: route("chat_inbound"),
    [subtype.matrixIncomingInvite]: route("chat_message_inbound"),
  },
  [log]: {
    [subtype.logError]: route("error", { time: 1000, maxRepeat: -1 }),
  },
  [whisperError]: {
    [subtype.whisperNoInput]: route("stop_talking", { time: 2000, maxRepeat: -1 }),
    [subtype.whisperNoTarget]: route("no_whisper_target_found"),
    [subtype.whisperInvalidList]: route("no_whisper_target_found"),
  },
  [whisper]: {
    [subtype.whisperReceived]: route("whisper_received", { time: 2000, maxRepeat: -1 }),
  },
  [permissionError]: {
    [subtype.permissionDenied]: route("insufficient_permissions", { time: 2000, maxRepeat: -1 }),
  },
  [stream]: {
    [subtype.streamStarted]: route("stream_started", { time: 100, maxRepeat: -1 }),
    [subtype.streamStopped]: route("stream_stopped", { time: 100, maxRepeat: -1 }),
  },
  [call]: {
    [subtype.callIncoming]: route("call_incoming", { time: 3000, maxRepeat: 1 }),
    [subtype.callOutgoing]: route("call_outgoing", { time: 3000, maxRepeat: 1 }),
  },
  [localRecording]: {
    [subtype.recordingStarted]: route("recording_started", { time: 500, maxRepeat: -1 }),
    [subtype.recordingStopped]: route("recording_stopped", { time: 500, maxRepeat: -1 }),
    [subtype.recordingPaused]: route("recording_paused", { time: 300, maxRepeat: -1 }),
    [subtype.recordingResumed]: route("recording_resumed", { time: 300, maxRepeat: -1 }),
  },
};

export const NOTIFICATION_SOUND_ROUTES = Object.freeze(
  Object.fromEntries(Object.entries(routeGroups).map(([eventType, routes]) => [
    eventType,
    Object.freeze({ ...routes }),
  ])),
);

const CATEGORY_BY_EVENT_TYPE = Object.freeze({
  [clientMove]: 0,
  [textMessage]: 1,
  [connectStatus]: 2,
  [clientUpdate]: 3,
  [channelEvent]: 5,
  [serverEdited]: 5,
  [talkStatus]: 7,
  [matrixMessage]: 1,
  [log]: 7,
  [permissionError]: 7,
  [whisperError]: 6,
  [whisper]: 6,
  [stream]: 8,
  [call]: 9,
  [localRecording]: 10,
});

export function resolveNotificationSound(defaultEventType, subType) {
  return NOTIFICATION_SOUND_ROUTES[String(defaultEventType)]?.[String(subType)] || null;
}

export function notificationSoundForNativePair(pair) {
  if (!Array.isArray(pair)) return "";
  return resolveNotificationSound(pair[0], pair[1])?.soundFile || "";
}

function defaultSoundSettings() {
  const categories = new Map();
  for (const [defaultEventType, routes] of Object.entries(NOTIFICATION_SOUND_ROUTES)) {
    const categoryId = CATEGORY_BY_EVENT_TYPE[defaultEventType];
    if (categoryId === undefined) continue;
    let category = categories.get(categoryId);
    if (!category) {
      category = { eventCategory: categoryId, globalEnabledState: true, groupItems: [] };
      categories.set(categoryId, category);
    }
    for (const [subType, sound] of Object.entries(routes)) {
      const defaultState =
        categoryId === 7 &&
        Number(defaultEventType) === talkStatus &&
        Number(subType) === subtype.talkingWhileMuted
          ? 0
          : 1;
      category.groupItems.push({
        coalescedEventType: Number(defaultEventType),
        state: defaultState,
        isAdvanced: true,
        coalescedSettings: [{
          mapper: {
            defaultEventType: Number(defaultEventType),
            subType: Number(subType),
          },
          state: defaultState,
          soundFile: sound.soundFile,
        }],
      });
    }
  }
  return [...categories.values()];
}

function mapperKey(item) {
  return `${Number(item?.defaultEventType)}:${Number(item?.subType)}`;
}

function mergeSoundSettings(stored, defaults) {
  if (!Array.isArray(stored)) return defaults;
  return defaults.map(defaultCategory => {
    const savedCategory = stored.find(item =>
      Number(item?.eventCategory) === Number(defaultCategory.eventCategory));
    if (!savedCategory) return defaultCategory;

    const groupItems = defaultCategory.groupItems.map(defaultGroup => {
      const defaultKeys = new Set(
        (defaultGroup.coalescedSettings || []).map(item => mapperKey(item.mapper)),
      );
      const savedGroup = (savedCategory.groupItems || []).find(group =>
        (group?.coalescedSettings || []).some(item => defaultKeys.has(mapperKey(item?.mapper))));
      return savedGroup?.coalescedSettings?.length ? savedGroup : defaultGroup;
    });

    return {
      ...defaultCategory,
      globalEnabledState: typeof savedCategory.globalEnabledState === "boolean"
        ? savedCategory.globalEnabledState
        : defaultCategory.globalEnabledState,
      groupItems,
    };
  });
}

function parseJson(raw, fallback) {
  try {
    let parsed = JSON.parse(raw || "null");
    if (typeof parsed === "string") parsed = JSON.parse(parsed);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function normalizeNotificationDevice(value) {
  if (value === "default_device" || value === "browser_default") return "";
  if (value === "playback_device") return "voice";
  return typeof value === "string" ? value : "voice";
}

export function notificationPreferences(storage) {
  const workspace = parseJson(storage?.getItem?.("tsweb_workspace_preferences"), {});
  const storedSound = storage?.getItem?.("soundNotifications");
  const defaults = defaultSoundSettings();
  const stored = storedSound === null || storedSound === undefined
    ? defaults
    : parseJson(storedSound, defaults);
  const volumeDb = Number(workspace["settings.notifications.volume"]);
  return {
    device: normalizeNotificationDevice(workspace["settings.notifications.device"]),
    volumeDb: Number.isFinite(volumeDb) ? volumeDb : -23,
    soundSettings: mergeSoundSettings(stored, defaults),
  };
}

export function notificationStateFor(preferences, defaultEventType, subType) {
  const categoryId = CATEGORY_BY_EVENT_TYPE[defaultEventType];
  if (categoryId === undefined) return 0;
  const category = preferences.soundSettings.find(item =>
    Number(item?.eventCategory) === categoryId);
  if (!category || category.globalEnabledState === false) return 0;
  for (const groupItem of category.groupItems || []) {
    const exact = (groupItem.coalescedSettings || []).find(item =>
      Number(item?.mapper?.defaultEventType) === Number(defaultEventType) &&
      Number(item?.mapper?.subType) === Number(subType));
    if (!exact) continue;
    const state = Number(groupItem.isAdvanced === true ? exact.state : groupItem.state);
    return state === 0 || state === 1 || state === 2 ? state : 0;
  }
  return 0;
}

export function dbToGain(db) {
  return Math.max(0, Math.min(1, 10 ** (Number(db) / 20)));
}

export function createNotificationSoundPlayer({
  storage = globalThis.localStorage,
  AudioClass = globalThis.Audio,
  now = () => Date.now(),
  resolveSound = resolveNotificationSound,
} = {}) {
  const lastPlayed = new Map();
  const pending = new Map();

  async function playAttempt(defaultEventType, subType, context = {}) {
    const sound = resolveSound(defaultEventType, subType);
    if (!sound || !AudioClass) return false;
    const preferences = notificationPreferences(storage);
    const state = notificationStateFor(preferences, defaultEventType, subType);
    if (preferences.device === "none" || state === 0) return false;
    const awayEvent = Number(defaultEventType) === clientUpdate &&
      Number(subType) === subtype.away;
    const playbackMutedEvent = Number(defaultEventType) === clientUpdate &&
      Number(subType) === subtype.playbackMuted;
    if ((context.away || context.outputMuted) && state !== 2 &&
        (!awayEvent || context.outputMuted) &&
        (!playbackMutedEvent || context.away)) {
      return false;
    }

    const timestamp = now();
    const previous = lastPlayed.get(sound.soundFile);
    const pendingAt = pending.get(sound.soundFile);
    if (!context.force && sound.time) {
      if (previous !== undefined && timestamp - previous < sound.time) return false;
      if (pendingAt !== undefined && timestamp - pendingAt < sound.time) return false;
    }
    const logErrorEvent = Number(defaultEventType) === log &&
      Number(subType) === subtype.logError;
    if (context.reconnecting && logErrorEvent) {
      return false;
    }

    let audio;
    try {
      audio = new AudioClass(`/sound/${sound.soundFile}.wav`);
      audio.volume = dbToGain(preferences.volumeDb);
      audio.preload = "auto";
    } catch (_) {
      return false;
    }
    const commitAttempt = Boolean(sound.time && !context.force);
    if (commitAttempt) pending.set(sound.soundFile, timestamp);
    const startPlayback = async () => {
      try {
        const output = audio.play();
        if (typeof output?.then === "function") {
          return await Promise.resolve(output).then(() => true, () => false);
        }
        return true;
      } catch (_) {
        return false;
      }
    };
    const routeOutput = async () => {
      if (typeof audio.setSinkId !== "function") return;
      const requestedDevice = preferences.device === "voice"
        ? context.voiceDeviceId
        : preferences.device;
      const deviceId = requestedDevice === "browser_default" ||
        requestedDevice === "default_device"
        ? ""
        : String(requestedDevice || "");
      try {
        await audio.setSinkId(deviceId);
        return;
      } catch (_) {}
      if (deviceId === "") return;
      try {
        await audio.setSinkId("");
      } catch (_) {}
    };
    let played;
    try {
      await routeOutput();
      played = await startPlayback();
    } finally {
      if (commitAttempt && pending.get(sound.soundFile) === timestamp) {
        pending.delete(sound.soundFile);
      }
    }
    if (played) {
      lastPlayed.set(sound.soundFile, now());
    }
    return played;
  }

  function play(defaultEventType, subType, context = {}) {
    return playAttempt(defaultEventType, subType, context).catch(() => false);
  }

  return Object.freeze({ play });
}
