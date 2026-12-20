import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { doesClientNeedTalkPower } from "../public/js/talk-power-notification-model.js";
import {
  decodeSpeakerVoiceEndFrame,
  decodeSpeakerVoiceFrame,
  encodeMicVoiceEndFrame,
  encodeMicVoiceFrame,
  voiceDecodeStreamId,
  voiceDecoderStreamIds,
} from "../public/js/voice-wire.js";
import { AudioEngine } from "../public/js/audio.js";
import {
  OPUS_MUSIC_CODEC,
  OPUS_VOICE_CODEC,
} from "../public/js/opus-settings-model.js";
import { VoiceTransmissionState } from "../public/js/voice-transmission-state.js";

const mainSource = await readFile(
  new URL("../public/js/main.js", import.meta.url),
  "utf8",
);

function sourceBlock(start, end) {
  const source = mainSource.replaceAll("\r\n", "\n");
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  assert.notEqual(to, -1, `missing source marker: ${end}`);
  return source.slice(from, to);
}

const talkPowerBlock = sourceBlock(
  "function currentTalkPowerSelf() {",
  "\nfunction talkPowerTarget",
);
const sendOpusFrameBlock = sourceBlock(
  "function sendOpusFrame(packet, revision, codec) {",
  "\nfunction getWhisperReceiveMode",
);
const prioritySpeakerBlock = sourceBlock(
  "function syncPrioritySpeakerAudio() {",
  "\nfunction applyMicMode",
);
const applyMicModeBlock = sourceBlock(
  "function applyMicMode() {",
  "\n// A replacement stream",
);
const setTalkingBlock = sourceBlock(
  "function setTalking(clid, talking, fromVoice = false, whispering = false) {",
  "\nfunction nativeIcon",
);
const incomingVoiceBlock = sourceBlock(
  "function decodeIncomingVoicePacket(streamId, packet, sequence, playbackClid = streamId) {",
  "\nfunction send(msg)",
);
const captureUnavailableBlock = sourceBlock(
  "function captureUnavailable(engine) {",
  "\nfunction onCaptureEnded",
);
const refreshAudioReadinessBlock = sourceBlock(
  "function refreshAudioReadiness() {",
  "\nvoid applyAudioProcessing();",
);
const whisperHotkeyBlock = sourceBlock(
  "function handleWhisperHotkey({ actionId, phase, combo, targetUuid }) {",
  "\nfunction activateWhisperHotkey",
);
const normalizeAudioProcessingBlock = sourceBlock(
  "function normalizeAudioProcessingValue(name, value) {",
  "\nfunction saveAudioProcessingPreferences() {",
);
const pttReleaseBlock = sourceBlock(
  "function clearPttReleaseTimer() {",
  "\nfunction renderBottomToolbar() {",
);
const voiceTransmissionBlock = sourceBlock(
  "const voiceTransmission = new VoiceTransmissionState(({ codec, route }) => {",
  "\nlet voiceEncodingProfileKey = \"\";",
);
const endVoiceTransmissionBlock = sourceBlock(
  "function endVoiceTransmission() {",
  "\nfunction currentVoiceEncoderProfile() {",
);
const syncVoiceEncodingProfileBlock = sourceBlock(
  "function syncVoiceEncodingProfile() {",
  "\nfunction whisperServerIdentity() {",
);
const clearWhisperRouteBlock = sourceBlock(
  "function clearWhisperRoute() {",
  "\n// ---- Audio",
);

function createTalkPowerRuntime({ connected = true, clid = 42, self, channel } = {}) {
  const state = {
    connected,
    clid,
    cid: channel?.id ?? "7",
    clients: self ? [self] : [],
    channels: channel ? [channel] : [],
  };
  const runtime = new Function(
    "state",
    "doesClientNeedTalkPower",
    `${talkPowerBlock}
return { selfNeedsTalkPower };`,
  )(state, doesClientNeedTalkPower);
  return { state, ...runtime };
}

function createSendOpusRuntime(overrides = {}) {
  const control = {
    captureOwned: true,
    pendingJoinCid: null,
    micEncodingRevision: 4,
    micMode: "open",
    whisperRoute: 0,
    whisperHotkey: null,
    whisperReady: false,
    talkPowerBlocked: false,
    connected: true,
    wsOpen: true,
    ...overrides,
  };
  const sent = [];
  const talkingCalls = [];
  const recordedFrames = [];
  const voiceTransmission = {
    noteFrameSent(frame) {
      recordedFrames.push(frame);
    },
  };
  const state = {
    connected: control.connected,
    clid: 42,
    ws: {
      send(frame) {
        sent.push(frame);
      },
    },
  };
  const runtime = new Function(
    "control",
    "state",
    "isWebSocketOpen",
    "selfNeedsTalkPower",
    "setTalking",
    "encodeMicVoiceFrame",
    "voiceTransmission",
    `
      let captureOwned = control.captureOwned;
      let pendingJoinCid = control.pendingJoinCid;
      let micEncodingRevision = control.micEncodingRevision;
      let micMode = control.micMode;
      let whisperRoute = control.whisperRoute;
      let whisperHotkey = control.whisperHotkey;
      let whisperReady = control.whisperReady;
      ${sendOpusFrameBlock}
      return { sendOpusFrame };
    `,
  )(
    control,
    state,
    () => control.wsOpen === true,
    () => control.talkPowerBlocked,
    (id, talking, fromVoice, whispering) =>
      talkingCalls.push({ id, talking, fromVoice, whispering }),
    encodeMicVoiceFrame,
    voiceTransmission,
  );
  return { control, state, sent, talkingCalls, recordedFrames, ...runtime };
}

function createMicModeRuntime(overrides = {}) {
  const control = {
    voiceCodecSessionReady: true,
    captureOwned: true,
    pendingJoinCid: null,
    pushMuteHeld: false,
    micMode: "open",
    micAvailable: true,
    micEnabled: true,
    whisperRoute: 0,
    whisperHotkey: null,
    whisperReady: false,
    pttHeld: false,
    talkPowerBlocked: false,
    onEndVoiceTransmission: null,
    ...overrides,
  };
  const state = { connected: true, clid: 42 };
  const audio = {
    micEnabled: control.micEnabled,
    micAvailable: control.micAvailable,
    ptt: false,
    pttHeld: false,
    resetCalls: 0,
    resetMicCapture() {
      this.resetCalls++;
    },
  };
  const talkingCalls = [];
  const endVoiceCalls = [];
  const microtaskCalls = [];
  const runtime = new Function(
    "control",
    "state",
    "audio",
    "selfNeedsTalkPower",
    "talkingDeadlines",
    "setTalking",
    "syncAudioClientState",
    "renderMicMode",
    "refreshMemberAudioDetails",
    "currentSelfClient",
    "endVoiceTransmission",
    `
      let captureOwned = control.captureOwned;
      let pendingJoinCid = control.pendingJoinCid;
      let pushMuteHeld = control.pushMuteHeld;
      let micMode = control.micMode;
      let whisperRoute = control.whisperRoute;
      let whisperHotkey = control.whisperHotkey;
      let whisperReady = control.whisperReady;
      let pttHeld = control.pttHeld;
      let micEncodingRevision = 3;
      let voiceCodecSessionReady = control.voiceCodecSessionReady;
      ${applyMicModeBlock}
      return {
        applyMicMode,
        setCodecReady(value) {
          voiceCodecSessionReady = value;
        },
        setMicMode(value) {
          micMode = value;
        },
        getRevision: () => micEncodingRevision,
      };
    `,
  )(
    control,
    state,
    audio,
    () => control.talkPowerBlocked,
    new Map(),
    (id, talking) => talkingCalls.push({ id, talking }),
    () => microtaskCalls.push("syncAudioClientState"),
    () => microtaskCalls.push("renderMicMode"),
    () => microtaskCalls.push("refreshMemberAudioDetails"),
    () => null,
    () => {
      if (typeof control.onEndVoiceTransmission === "function") {
        return control.onEndVoiceTransmission();
      }
      endVoiceCalls.push(runtime.getRevision());
    },
  );
  return { control, state, audio, talkingCalls, microtaskCalls, endVoiceCalls, ...runtime };
}

function createPttReleaseRuntime(overrides = {}) {
  const control = {
    captureOwned: true,
    connected: true,
    microphoneReady: true,
    micMode: "ptt",
    pendingJoinCid: null,
    pttReleaseDelay: 300,
    modeApplications: 0,
    lastAppliedHeld: false,
    ...overrides,
  };
  const state = { connected: control.connected };
  const timers = new Map();
  let nextTimerId = 1;
  const runtime = new Function(
    "control",
    "state",
    "setTimeout",
    "clearTimeout",
    "audioProcessingDefaults",
    "PTT_RELEASE_DELAYS",
    "onApplyMicMode",
    `
      let captureOwned = control.captureOwned;
      let microphoneReady = control.microphoneReady;
      let micMode = control.micMode;
      let pendingJoinCid = control.pendingJoinCid;
      let audioProcessingPreferences = {
        pttReleaseDelay: control.pttReleaseDelay,
      };
      let pttHeld = false;
      const pttSources = new Set();
      let pttReleaseTimer = null;
      const applyMicMode = () => {
        control.modeApplications += 1;
        control.lastAppliedHeld = pttHeld;
        onApplyMicMode?.(pttHeld);
      };
      ${normalizeAudioProcessingBlock}
      ${pttReleaseBlock}
      return {
        pressPtt,
        releasePtt,
        resetPtt,
        setMicMode(value) {
          micMode = value;
        },
        setReleaseDelay(value) {
          audioProcessingPreferences.pttReleaseDelay = value;
        },
        snapshot() {
          return {
            pttHeld,
            sources: [...pttSources],
            timerPending: pttReleaseTimer !== null,
          };
        },
      };
    `,
  )(
    control,
    state,
    (callback, delay) => {
      const id = nextTimerId++;
      timers.set(id, { callback, delay });
      return id;
    },
    (id) => {
      timers.delete(id);
    },
    { pttReleaseDelay: 0 },
    [0, 100, 300, 500],
    typeof overrides.onApplyMicMode === "function" ? overrides.onApplyMicMode : null,
  );
  const runTimers = () => {
    const due = [...timers.values()];
    timers.clear();
    for (const timer of due) timer.callback();
  };
  return { control, state, timers, runTimers, ...runtime };
}

function createTransmissionRuntime(overrides = {}) {
  const control = {
    captureOwned: true,
    pendingJoinCid: null,
    micEncodingRevision: 4,
    micMode: "open",
    whisperRoute: 0,
    whisperHotkey: null,
    whisperReady: false,
    talkPowerBlocked: false,
    connected: true,
    wsOpen: true,
    throwOnSend: false,
    ...overrides,
  };
  const frames = [];
  const talkingCalls = [];
  const state = {
    get connected() {
      return control.connected;
    },
    clid: 42,
    ws: {
      send(frame) {
        if (control.throwOnSend) throw new Error("socket closed");
        frames.push(Uint8Array.from(frame));
      },
    },
  };
  const runtime = new Function(
    "control",
    "state",
    "isWebSocketOpen",
    "selfNeedsTalkPower",
    "setTalking",
    "encodeMicVoiceFrame",
    "encodeMicVoiceEndFrame",
    "VoiceTransmissionState",
    `
      let captureOwned = control.captureOwned;
      let pendingJoinCid = control.pendingJoinCid;
      let micEncodingRevision = control.micEncodingRevision;
      let micMode = control.micMode;
      let whisperRoute = control.whisperRoute;
      let whisperHotkey = control.whisperHotkey;
      let whisperReady = control.whisperReady;
      ${voiceTransmissionBlock}
      ${endVoiceTransmissionBlock}
      ${sendOpusFrameBlock}
      return {
        voiceTransmission,
        endVoiceTransmission,
        onMicGateChange,
        sendOpusFrame,
        getRevision: () => micEncodingRevision,
      };
    `,
  )(
    control,
    state,
    () => control.wsOpen === true,
    () => control.talkPowerBlocked,
    (id, talking, fromVoice, whispering) =>
      talkingCalls.push({ id, talking, fromVoice, whispering }),
    encodeMicVoiceFrame,
    encodeMicVoiceEndFrame,
    VoiceTransmissionState,
  );
  return { control, state, frames, talkingCalls, ...runtime };
}

function createClearWhisperRouteRuntime() {
  const control = {
    connected: true,
    whisperRoute: 0x01020304,
    whisperReady: true,
    micEncodingRevision: 11,
    workspaceMessageId: 20,
  };
  const events = [];
  const calls = {
    resetMicCapture: 0,
    cancelHold: 0,
    preview: 0,
    applyMicMode: 0,
  };
  const state = {
    get connected() {
      return control.connected;
    },
    ws: {
      send(frame) {
        events.push({ kind: "binary", frame: [...frame] });
      },
    },
  };
  const whisperActiveState = {
    list: { id: "list" },
    direct: { clientUids: ["target"] },
  };
  const audio = {
    resetMicCapture() {
      calls.resetMicCapture++;
    },
  };
  const runtime = new Function(
    "control",
    "state",
    "audio",
    "whisperActiveState",
    "cancelActiveWhisperHold",
    "applyWhisperPreview",
    "applyMicMode",
    "isWebSocketOpen",
    "send",
    "encodeMicVoiceEndFrame",
    "VoiceTransmissionState",
    `
      let whisperRoute = control.whisperRoute;
      let whisperReady = control.whisperReady;
      let micEncodingRevision = control.micEncodingRevision;
      let workspaceMessageId = control.workspaceMessageId;
      ${voiceTransmissionBlock}
      ${endVoiceTransmissionBlock}
      ${clearWhisperRouteBlock}
      return {
        clearWhisperRoute,
        voiceTransmission,
        snapshot: () => ({
          whisperRoute,
          whisperReady,
          micEncodingRevision,
          workspaceMessageId,
        }),
      };
    `,
  )(
    control,
    state,
    audio,
    whisperActiveState,
    () => calls.cancelHold++,
    () => calls.preview++,
    () => calls.applyMicMode++,
    () => true,
    (message) => {
      events.push({ kind: "json", message });
      return true;
    },
    encodeMicVoiceEndFrame,
    VoiceTransmissionState,
  );
  return { control, state, whisperActiveState, events, calls, ...runtime };
}

function createSyncVoiceEncodingProfileRuntime({
  profile = { key: "new-profile", codec: OPUS_MUSIC_CODEC },
} = {}) {
  const frames = [];
  const captureChannels = [];
  const audio = {
    setCaptureChannels(channels) {
      captureChannels.push(channels);
    },
  };
  const state = {
    connected: true,
    ws: {
      send(frame) {
        frames.push([...frame]);
      },
    },
  };
  const runtime = new Function(
    "state",
    "isWebSocketOpen",
    "audio",
    "OPUS_MUSIC_CODEC",
    "currentVoiceEncoderProfile",
    "encodeMicVoiceEndFrame",
    "VoiceTransmissionState",
    `
      let voiceEncodingProfileKey = "old-profile";
      let micEncodingRevision = 3;
      ${voiceTransmissionBlock}
      ${endVoiceTransmissionBlock}
      ${syncVoiceEncodingProfileBlock}
      return {
        voiceTransmission,
        syncVoiceEncodingProfile,
        getProfileKey: () => voiceEncodingProfileKey,
        getRevision: () => micEncodingRevision,
      };
    `,
  )(
    state,
    () => true,
    audio,
    OPUS_MUSIC_CODEC,
    () => profile,
    encodeMicVoiceEndFrame,
    VoiceTransmissionState,
  );
  return { state, frames, captureChannels, ...runtime };
}

function createPrioritySpeakerRuntime({ connected = true, serverInfo } = {}) {
  const state = {
    connected,
    clid: 42,
    cid: 7,
    talking: new Set([1, 5, 42]),
    servers: [],
    clients: [
      { id: 1, cid: 7, isPrioritySpeaker: true, isSelf: false },
      { id: 2, cid: 8, isPrioritySpeaker: true, isSelf: false },
      { id: 3, cid: 7, isPrioritySpeaker: true, isSelf: false },
      { id: 4, cid: 7, isPrioritySpeaker: false, isSelf: false },
      { id: 5, cid: 7, isPrioritySpeaker: true, isSelf: false },
      { id: 42, cid: 7, isPrioritySpeaker: true, isSelf: true },
    ],
    serverInfo: serverInfo ?? { prioritySpeakerDimmModificator: "-18.0000" },
  };
  const calls = [];
  const audio = {
    setPrioritySpeakerAttenuation(speakerIds, db) {
      calls.push({ speakerIds: [...speakerIds], db });
    },
  };
  const runtime = new Function(
    "state",
    "audio",
    `${prioritySpeakerBlock}
return { syncPrioritySpeakerAudio };`,
  )(state, audio);
  return { state, calls, ...runtime };
}

function createSetTalkingRuntime(overrides = {}) {
  const control = {
    talkPowerBlocked: false,
    ...overrides,
  };
  const state = {
    connected: true,
    clid: 42,
    talking: new Set(),
    whispering: new Set(),
    talkStatusAuthoritative: new Set(),
  };
  const settingsCalls = [];
  const prioritySyncCalls = [];
  const detailCalls = [];
  const rows = new Map();
  const icons = new Map();
  const deadlineMap = new Map();
  const document = {
    querySelectorAll(selector) {
      const iconsMatch = /^\[data-client-id="(\d+)"\] \.tree-person-icons$/.exec(selector);
      const rowMatch = /^\[data-client-id="(\d+)"\]$/.exec(selector);
      if (!iconsMatch && !rowMatch) return [];
      const clientId = Number((iconsMatch ?? rowMatch)[1]);
      const target = iconsMatch ? icons : rows;
      if (!target.has(clientId)) {
        const classes = new Set();
        target.set(clientId, {
          dataset: { clientId: String(clientId) },
          classes,
          classList: {
            toggle(name, force) {
              if (force === undefined) {
                if (classes.has(name)) classes.delete(name);
                else classes.add(name);
                return classes.has(name);
              }
              if (force) classes.add(name);
              else classes.delete(name);
              return Boolean(force);
            },
            remove(name) {
              classes.delete(name);
            },
            contains(name) {
              return classes.has(name);
            },
          },
        });
      }
      return [target.get(clientId)];
    },
  };
  const detailsView = {
    setMemberTalking(clientId, talking, whispering) {
      detailCalls.push({ clientId, talking, whispering });
      return true;
    },
  };
  const runtime = new Function(
    "control",
    "state",
    "selfNeedsTalkPower",
    "shouldNotifyTalkingWhileMuted",
    "playNotification",
    "settings",
    "document",
    "workspaceItem",
    "detailsView",
    "talkingDeadlines",
    "scheduleTalkingSweep",
    "syncPrioritySpeakerAudio",
    "performance",
    "NOTIFICATION_EVENT_TYPES",
    "NOTIFICATION_EVENT_SUBTYPES",
    `
      ${setTalkingBlock}
      return { setTalking };
    `,
  )(
    control,
    state,
    () => control.talkPowerBlocked,
    () => false,
    () => {},
    { setLocalTalking(value) { settingsCalls.push(value); } },
    document,
    { kind: "member", id: 42 },
    detailsView,
    deadlineMap,
    () => {},
    () => prioritySyncCalls.push(Date.now()),
    { now: () => 1000 },
    {},
    {},
  );
  return {
    control,
    state,
    settingsCalls,
    prioritySyncCalls,
    detailCalls,
    rows,
    icons,
    deadlineMap,
    ...runtime,
  };
}

function createCaptureUnavailableRuntime() {
  const calls = {
    defer: 0,
    refresh: 0,
    endWhisper: 0,
    events: [],
    settings: [],
    endVoice: 0,
  };
  const audio = {};
  const audioPreview = {
    engine: { pttHeld: true },
  };
  const runtime = new Function(
    "audio",
    "audioPreview",
    "window",
    "deferHardwareSync",
    "refreshAudioReadiness",
    "endWhisper",
    "settings",
    "endVoiceTransmission",
    `
      let micEncodingRevision = 7;
      ${captureUnavailableBlock}
      return {
        captureUnavailable,
        getRevision: () => micEncodingRevision,
      };
    `,
  )(
    audio,
    audioPreview,
    { dispatchEvent(event) { calls.events.push(event); } },
    () => calls.defer++,
    () => calls.refresh++,
    () => calls.endWhisper++,
    { setLocalTalking(value) { calls.settings.push(value); } },
    () => calls.endVoice++,
  );
  return { audio, audioPreview, calls, ...runtime };
}

function createAudioReadinessRuntime({
  connected = true,
  captureOwned = true,
  voiceCodecSessionReady = true,
  inputHardware = true,
} = {}) {
  const calls = {
    setOnMicFrame: 0,
    endWhisper: 0,
    cancelMicPress: [],
    applyMicMode: 0,
    renderMicMode: 0,
  };
  const state = { connected };
  const audio = {
    getClientStateAvailability: () => ({ inputHardware }),
    setOnMicFrame() {
      calls.setOnMicFrame++;
    },
  };
  const runtime = new Function(
    "state",
    "audio",
    "captureOwned",
    "voiceCodecSessionReady",
    "voiceCodec",
    "currentVoiceEncoderProfile",
    "endWhisper",
    "cancelMicPress",
    "applyMicMode",
    "renderMicMode",
    `
      let microphoneReady = null;
      ${refreshAudioReadinessBlock}
      return {
        refreshAudioReadiness,
        getMicrophoneReady: () => microphoneReady,
      };
    `,
  )(
    state,
    audio,
    captureOwned,
    voiceCodecSessionReady,
    { encode() {} },
    () => ({ codec: 4 }),
    () => calls.endWhisper++,
    (options) => calls.cancelMicPress.push(options),
    () => calls.applyMicMode++,
    () => calls.renderMicMode++,
  );
  return { calls, state, audio, ...runtime };
}

function createWhisperHotkeyRuntime({ micAvailable = true, initialHold = null } = {}) {
  const calls = {
    applyMicMode: 0,
    activateWhisperHotkey: [],
    endWhisper: 0,
  };
  const state = { connected: true };
  const heldWhispers = new Map();
  const audio = { micAvailable };
  const runtime = new Function(
    "state",
    "workspaceActive",
    "captureOwned",
    "pendingJoinCid",
    "whisperRoute",
    "whisperUi",
    "whisperAnchor",
    "selfNeedsTalkPower",
    "heldWhispers",
    "audio",
    "applyMicMode",
    "activateWhisperHotkey",
    "endWhisper",
    `
      let whisperHotkey = null;
      ${whisperHotkeyBlock}
      return {
        handleWhisperHotkey,
        getWhisperHotkey: () => whisperHotkey,
        setWhisperHotkey: value => { whisperHotkey = value; },
      };
    `,
  )(
    state,
    () => true,
    true,
    null,
    0,
    { toggle() {} },
    {},
    () => false,
    heldWhispers,
    audio,
    () => calls.applyMicMode++,
    (hold) => calls.activateWhisperHotkey.push(hold),
    () => calls.endWhisper++,
  );
  if (initialHold) {
    heldWhispers.set(initialHold.key, initialHold);
    runtime.setWhisperHotkey(initialHold);
  }
  return { audio, calls, heldWhispers, ...runtime };
}

test("selfNeedsTalkPower follows talker, talk power, channel threshold, and connection state", () => {
  const self = {
    id: "42",
    isSelf: true,
    isTalker: false,
    talkPower: 10,
  };
  const channel = { id: "7", neededTalkPower: 25 };

  const blocked = createTalkPowerRuntime({ self: { ...self }, channel: { ...channel } });
  assert.equal(blocked.selfNeedsTalkPower(), true);

  const talker = createTalkPowerRuntime({
    self: { ...self, isTalker: true },
    channel: { ...channel },
  });
  assert.equal(talker.selfNeedsTalkPower(), false);

  const enoughPower = createTalkPowerRuntime({
    self: { ...self, talkPower: 25 },
    channel: { ...channel },
  });
  assert.equal(enoughPower.selfNeedsTalkPower(), false);

  const disconnected = createTalkPowerRuntime({
    connected: false,
    self: { ...self },
    channel: { ...channel },
  });
  assert.equal(disconnected.selfNeedsTalkPower(), false);

  const noChannel = createTalkPowerRuntime({ self: { ...self }, channel: null });
  assert.equal(noChannel.selfNeedsTalkPower(), false);

  const missingSelf = createTalkPowerRuntime({ self: null, channel: { ...channel } });
  assert.equal(missingSelf.selfNeedsTalkPower(), false);
});

test("sendOpusFrame drops ordinary and whisper voice while talk power is insufficient", () => {
  const normal = createSendOpusRuntime({ talkPowerBlocked: true });
  normal.sendOpusFrame(new Uint8Array([1, 2, 3]), 4, 4);
  assert.equal(normal.sent.length, 0);
  assert.equal(normal.talkingCalls.length, 0);

  const whisper = createSendOpusRuntime({
    talkPowerBlocked: true,
    whisperRoute: 9,
    whisperHotkey: { key: "KeyT" },
    whisperReady: true,
  });
  whisper.sendOpusFrame(new Uint8Array([1, 2, 3]), 4, 4);
  assert.equal(whisper.sent.length, 0);
  assert.equal(whisper.talkingCalls.length, 0);
});

test("sendOpusFrame resumes ordinary and whisper voice once talk power allows it", () => {
  const normal = createSendOpusRuntime({ talkPowerBlocked: false });
  normal.sendOpusFrame(new Uint8Array([1, 2, 3]), 4, 4);
  assert.equal(normal.sent.length, 1);
  assert.deepEqual([...normal.sent[0]], [0x06, 4, 1, 2, 3]);
  assert.deepEqual(normal.recordedFrames, [
    { revision: 4, codec: 4, route: 0 },
  ]);
  assert.deepEqual(normal.talkingCalls, [
    { id: 42, talking: true, fromVoice: true, whispering: false },
  ]);

  const whisper = createSendOpusRuntime({
    talkPowerBlocked: false,
    whisperRoute: 0x01020304,
    whisperHotkey: { key: "KeyT" },
    whisperReady: true,
  });
  whisper.sendOpusFrame(new Uint8Array([1, 2, 3]), 4, 4);
  assert.equal(whisper.sent.length, 1);
  assert.deepEqual([...whisper.sent[0]], [0x07, 1, 2, 3, 4, 4, 1, 2, 3]);
  assert.deepEqual(whisper.recordedFrames, [
    { revision: 4, codec: 4, route: 0x01020304 },
  ]);
  assert.deepEqual(whisper.talkingCalls, [
    { id: 42, talking: true, fromVoice: true, whispering: true },
  ]);
});

test("sendOpusFrame still enforces revision and whisper readiness after power is allowed", () => {
  const stale = createSendOpusRuntime({ talkPowerBlocked: false });
  stale.sendOpusFrame(new Uint8Array([1]), 3, 4);
  assert.equal(stale.sent.length, 0);

  const unreadyWhisper = createSendOpusRuntime({
    talkPowerBlocked: false,
    whisperRoute: 9,
    whisperHotkey: { key: "KeyT" },
    whisperReady: false,
  });
  unreadyWhisper.sendOpusFrame(new Uint8Array([1]), 4, 4);
  assert.equal(unreadyWhisper.sent.length, 0);
});

test("losing talk power stops capture, invalidates the encoding revision, and clears local talking", () => {
  const runtime = createMicModeRuntime();
  runtime.control.talkPowerBlocked = true;

  runtime.applyMicMode();

  assert.equal(runtime.audio.micEnabled, false);
  assert.equal(runtime.audio.resetCalls, 1);
  assert.equal(runtime.getRevision(), 4);
  assert.deepEqual(runtime.endVoiceCalls, [3]);
  assert.deepEqual(runtime.talkingCalls, [{ id: 42, talking: false }]);

  runtime.applyMicMode();
  assert.equal(runtime.audio.resetCalls, 1);
  assert.equal(runtime.getRevision(), 4);
  assert.deepEqual(runtime.endVoiceCalls, [3]);

  runtime.control.talkPowerBlocked = false;
  runtime.applyMicMode();
  assert.equal(runtime.audio.micEnabled, true);
  assert.equal(runtime.audio.resetCalls, 2);
  assert.equal(runtime.getRevision(), 5);
  assert.deepEqual(runtime.endVoiceCalls, [3]);
});

test("applyMicMode keeps push-to-talk held state closed while talk power is insufficient", () => {
  const runtime = createMicModeRuntime({
    micMode: "ptt",
    pttHeld: true,
    micEnabled: false,
    talkPowerBlocked: true,
  });

  runtime.applyMicMode();

  assert.equal(runtime.audio.ptt, true);
  assert.equal(runtime.audio.pttHeld, true);
  assert.equal(runtime.audio.micEnabled, false);
  assert.equal(runtime.audio.resetCalls, 0);
});

test("captureUnavailable keeps held voice intent while input hardware is missing", () => {
  const runtime = createCaptureUnavailableRuntime();

  runtime.captureUnavailable(runtime.audio);

  assert.equal(runtime.calls.defer, 1);
  assert.equal(runtime.calls.refresh, 1);
  assert.equal(runtime.calls.endWhisper, 0);
  assert.equal(runtime.getRevision(), 8);
  assert.equal(runtime.calls.endVoice, 1);
  assert.equal(runtime.calls.events.length, 1);
  assert.equal(runtime.calls.events[0].type, "tsweb:audio-level");
  assert.equal(runtime.calls.events[0].detail.level, 0);
});

test("a worker outage closes the open mic and recovery respects the current mute mode", () => {
  const runtime = createMicModeRuntime({ voiceCodecSessionReady: false });
  runtime.applyMicMode();
  assert.equal(runtime.audio.micEnabled, false);
  assert.deepEqual(runtime.endVoiceCalls, [3]);
  runtime.setMicMode("muted");
  runtime.setCodecReady(true);
  runtime.applyMicMode();
  assert.equal(runtime.audio.micEnabled, false);
  runtime.setMicMode("open");
  runtime.applyMicMode();
  assert.equal(runtime.audio.micEnabled, true);
  assert.equal(runtime.audio.resetCalls, 2);
});

test("refreshAudioReadiness preserves held state on hardware loss and cancels when capture is unavailable", () => {
  const missingHardware = createAudioReadinessRuntime({ inputHardware: false });
  missingHardware.refreshAudioReadiness();
  assert.equal(missingHardware.getMicrophoneReady(), false);
  assert.equal(missingHardware.calls.setOnMicFrame, 0);
  assert.equal(missingHardware.calls.endWhisper, 0);
  assert.equal(missingHardware.calls.cancelMicPress.length, 0);
  assert.equal(missingHardware.calls.applyMicMode, 1);

  const restoredHardware = createAudioReadinessRuntime({ inputHardware: true });
  restoredHardware.refreshAudioReadiness();
  assert.equal(restoredHardware.getMicrophoneReady(), true);
  assert.equal(restoredHardware.calls.setOnMicFrame, 1);
  assert.equal(restoredHardware.calls.endWhisper, 0);
  assert.equal(restoredHardware.calls.cancelMicPress.length, 0);
  assert.equal(restoredHardware.calls.applyMicMode, 1);

  const lostCapture = createAudioReadinessRuntime({
    captureOwned: false,
    inputHardware: false,
  });
  lostCapture.refreshAudioReadiness();
  assert.equal(lostCapture.getMicrophoneReady(), false);
  assert.equal(lostCapture.calls.endWhisper, 1);
  assert.deepEqual(lostCapture.calls.cancelMicPress, [{ keepPushMute: false }]);

  const lostCodec = createAudioReadinessRuntime({
    voiceCodecSessionReady: false,
    inputHardware: true,
  });
  lostCodec.refreshAudioReadiness();
  assert.equal(lostCodec.getMicrophoneReady(), false);
  assert.equal(lostCodec.calls.endWhisper, 1);
  assert.deepEqual(lostCodec.calls.cancelMicPress, [{ keepPushMute: true }]);
});

test("whisper hotkey ignores new presses while input is missing but releases held keys", () => {
  const unavailable = createWhisperHotkeyRuntime({ micAvailable: false });
  unavailable.handleWhisperHotkey({
    actionId: "quickWhisper",
    phase: "down",
    combo: "KeyK",
  });
  assert.equal(unavailable.heldWhispers.size, 0);
  assert.equal(unavailable.getWhisperHotkey(), null);
  assert.equal(unavailable.calls.applyMicMode, 0);
  assert.equal(unavailable.calls.activateWhisperHotkey.length, 0);

  const held = {
    key: "replyWhisperer:Control+KeyJ",
    actionId: "replyWhisperer",
  };
  const releasing = createWhisperHotkeyRuntime({
    micAvailable: false,
    initialHold: held,
  });
  releasing.handleWhisperHotkey({
    actionId: "replyWhisperer",
    phase: "up",
    combo: "Control+KeyJ",
  });
  assert.equal(releasing.heldWhispers.size, 0);
  assert.equal(releasing.calls.endWhisper, 1);
  assert.equal(releasing.calls.activateWhisperHotkey.length, 0);

  const available = createWhisperHotkeyRuntime({ micAvailable: true });
  available.handleWhisperHotkey({
    actionId: "quickWhisper",
    phase: "down",
    combo: "KeyK",
  });
  assert.equal(available.heldWhispers.size, 1);
  assert.equal(available.calls.applyMicMode, 1);
  assert.deepEqual(available.calls.activateWhisperHotkey, [{
    key: "quickWhisper:KeyK",
    actionId: "quickWhisper",
    targetUuid: undefined,
  }]);
});

test("setTalking rejects local talking without talk power while remote speakers still render", () => {
  const runtime = createSetTalkingRuntime();
  runtime.control.talkPowerBlocked = true;

  runtime.setTalking(42, true);
  assert.equal(runtime.state.talking.has(42), false);
  assert.equal(runtime.settingsCalls.length, 0);
  assert.equal(runtime.prioritySyncCalls.length, 0);

  runtime.state.talking.add(42);
  runtime.setTalking(42, false);
  assert.equal(runtime.state.talking.has(42), false);
  assert.deepEqual(runtime.settingsCalls, [false]);
  assert.equal(runtime.prioritySyncCalls.length, 1);

  runtime.setTalking(7, true);
  assert.equal(runtime.state.talking.has(7), true);
});

test("setTalking allows the local speaker when talk power is satisfied", () => {
  const runtime = createSetTalkingRuntime();
  runtime.setTalking(42, true);
  assert.equal(runtime.state.talking.has(42), true);
  assert.deepEqual(runtime.settingsCalls, [true]);
  assert.equal(runtime.prioritySyncCalls.length, 1);
});

test("setTalking tracks received whisper state on rows and the open member avatar", () => {
  const runtime = createSetTalkingRuntime();

  runtime.setTalking(42, true, false, true);
  assert.equal(runtime.state.talking.has(42), true);
  assert.equal(runtime.state.whispering.has(42), true);
  assert.equal(runtime.rows.get(42).classList.contains("talking"), true);
  assert.equal(runtime.rows.get(42).classList.contains("whispering"), true);
  assert.equal(runtime.icons.get(42).classList.contains("talking"), true);
  assert.equal(runtime.icons.get(42).classList.contains("whispering"), true);
  assert.deepEqual(runtime.detailCalls.at(-1), {
    clientId: 42,
    talking: true,
    whispering: true,
  });

  runtime.setTalking(42, true, false, false);
  assert.equal(runtime.state.talking.has(42), true);
  assert.equal(runtime.state.whispering.has(42), false);
  assert.equal(runtime.rows.get(42).classList.contains("talking"), true);
  assert.equal(runtime.rows.get(42).classList.contains("whispering"), false);
  assert.equal(runtime.icons.get(42).classList.contains("talking"), true);
  assert.equal(runtime.icons.get(42).classList.contains("whispering"), false);
  assert.deepEqual(runtime.detailCalls.at(-1), {
    clientId: 42,
    talking: true,
    whispering: false,
  });
  assert.equal(runtime.prioritySyncCalls.length, 1);

  runtime.setTalking(42, false, false, true);
  assert.equal(runtime.state.talking.has(42), false);
  assert.equal(runtime.state.whispering.has(42), false);
  assert.equal(runtime.rows.get(42).classList.contains("talking"), false);
  assert.equal(runtime.rows.get(42).classList.contains("whispering"), false);
  assert.equal(runtime.icons.get(42).classList.contains("talking"), false);
  assert.equal(runtime.icons.get(42).classList.contains("whispering"), false);
  assert.deepEqual(runtime.detailCalls.at(-1), {
    clientId: 42,
    talking: false,
    whispering: false,
  });
  assert.equal(runtime.prioritySyncCalls.length, 2);
});

test("setTalking keeps authoritative whisper state when voice fallback reports a normal frame", () => {
  const runtime = createSetTalkingRuntime();
  runtime.state.talkStatusAuthoritative.add(7);

  runtime.setTalking(7, true, false, true);
  runtime.setTalking(7, true, true, false);

  assert.equal(runtime.state.talking.has(7), true);
  assert.equal(runtime.state.whispering.has(7), true);
  assert.equal(runtime.rows.get(7).classList.contains("whispering"), true);
  assert.equal(runtime.detailCalls.length, 0);
});

test("syncPrioritySpeakerAudio selects only active priority speakers in the current channel", () => {
  const runtime = createPrioritySpeakerRuntime();
  runtime.syncPrioritySpeakerAudio();

  assert.equal(runtime.calls.length, 1);
  assert.deepEqual(runtime.calls[0].speakerIds, [1, 5]);
  assert.equal(runtime.calls[0].db, -18);
});

test("syncPrioritySpeakerAudio clears attenuation when disconnected or missing server attenuation", () => {
  const disconnected = createPrioritySpeakerRuntime({ connected: false });
  disconnected.syncPrioritySpeakerAudio();
  assert.deepEqual(disconnected.calls[0].speakerIds, []);
  assert.equal(disconnected.calls[0].db, -18);

  const missing = createPrioritySpeakerRuntime({
    serverInfo: { prioritySpeakerDimmModificator: "not-a-number" },
  });
  missing.syncPrioritySpeakerAudio();
  assert.deepEqual(missing.calls[0].speakerIds, [1, 5]);
  assert.equal(missing.calls[0].db, 0);
});

test("incoming voice frames separate sequenced ordinary and whisper decoder streams", async () => {
  const state = {
    connected: true,
    ws: {},
    cid: 7,
  };
  const decoded = [];
  const talking = [];
  const finished = [];
  const codec = {
    ready: false,
    decode(...args) { decoded.push(args); },
    finishSpeech(...args) { finished.push(args); },
  };
  const runtime = new Function(
    "state",
    "audio",
    "voiceCodec",
    "setTalking",
    "decodeSpeakerVoiceEndFrame",
    "decodeSpeakerVoiceFrame",
    "voiceDecodeStreamId",
    "voiceDecoderStreamIds",
    `
      ${incomingVoiceBlock}
      return { handleBinary };
    `,
  )(
    state,
    {},
    codec,
    (...args) => talking.push(args),
    decodeSpeakerVoiceEndFrame,
    decodeSpeakerVoiceFrame,
    voiceDecodeStreamId,
    voiceDecoderStreamIds,
  );

  runtime.handleBinary(Uint8Array.of(0x04, 0x00, 0x09, 4, 0xf8, 0xee));
  codec.ready = true;
  await Promise.resolve();
  assert.equal(decoded.length, 0);
  assert.deepEqual(talking.pop(), [9, true, true]);
  runtime.handleBinary(Uint8Array.of(0x04, 0x00, 0x09, 4, 0xf8, 0xaa));
  await Promise.resolve();
  assert.deepEqual(decoded[0].slice(0, 12), [
    9,
    new Uint8Array([0xf8, 0xaa]),
    undefined,
    9,
  ]);
  assert.deepEqual(talking[0], [9, true, true]);

  runtime.handleBinary(Uint8Array.of(
    0x08,
    0x00,
    0x09,
    0,
    4,
    0x01,
    0x02,
    0x03,
    0x04,
    0xf8,
    0xbb,
  ));
  await Promise.resolve();
  assert.deepEqual(decoded[1].slice(0, 12), [
    9,
    new Uint8Array([0xf8, 0xbb]),
    0x01020304,
    9,
  ]);
  assert.equal(talking.length, 2);

  runtime.handleBinary(Uint8Array.of(
    0x08,
    0x00,
    0x09,
    1,
    4,
    0x01,
    0x02,
    0x03,
    0x05,
    0xf8,
    0xcc,
  ));
  await Promise.resolve();
  assert.deepEqual(decoded[2].slice(0, 12), [
    0x1_0009,
    new Uint8Array([0xf8, 0xcc]),
    0x01020305,
    9,
  ]);
  assert.deepEqual(talking[2], [9, true, true]);

  runtime.handleBinary(Uint8Array.of(
    0x09,
    0x00,
    0x09,
    0,
    4,
    0x01,
    0x02,
    0x03,
    0x06,
  ));
  assert.deepEqual(finished, [[9, 0x01020306]]);

  runtime.handleBinary(Uint8Array.of(0x08, 0x00, 0x09, 0, 4, 1, 2, 3));
  runtime.handleBinary(Uint8Array.of(0x04, 0x00, 0x09));
  runtime.handleBinary(Uint8Array.of(
    0x08,
    0x00,
    0x09,
    9,
    4,
    1,
    2,
    3,
    4,
    0xf8,
    0xdd,
  ));
  await Promise.resolve();
  assert.equal(decoded.length, 3);
  assert.equal(talking.length, 3);
  assert.equal(finished.length, 1);
});

test("voice wire helpers validate and assign independent decoder stream IDs", () => {
  assert.deepEqual(voiceDecoderStreamIds(9), [9, 0x1_0009]);
  assert.equal(voiceDecodeStreamId(0xffff, 1), 0x1_ffff);
  assert.throws(() => voiceDecodeStreamId(-1), RangeError);
  assert.throws(() => voiceDecodeStreamId(0x1_0000), RangeError);
  assert.throws(() => voiceDecodeStreamId(9, 2), RangeError);

  const frame = Uint8Array.of(0x08, 0x12, 0x34, 1, 5, 0x01, 0x02, 0x03, 0x04, 0xf8, 0xaa);
  assert.deepEqual(decodeSpeakerVoiceFrame(frame), {
    clid: 0x1234,
    stream: 1,
    codec: 5,
    sequence: 0x01020304,
    opus: Uint8Array.of(0xf8, 0xaa),
  });
  assert.equal(decodeSpeakerVoiceFrame(frame.subarray(0, 9)), null);
  assert.equal(decodeSpeakerVoiceFrame(Uint8Array.of(
    0x08, 0, 9, 2, 4, 1, 2, 3, 4, 0xf8, 0xaa,
  )), null);
  assert.equal(decodeSpeakerVoiceFrame(Uint8Array.of(
    0x08, 0, 9, 0, 3, 1, 2, 3, 4, 0xf8, 0xaa,
  )), null);

  const endFrame = Uint8Array.of(0x09, 0x12, 0x34, 1, 5, 0x10, 0x20, 0x30, 0x40);
  assert.deepEqual(decodeSpeakerVoiceEndFrame(endFrame), {
    clid: 0x1234,
    stream: 1,
    codec: 5,
    endSequence: 0x10203040,
  });
  assert.equal(decodeSpeakerVoiceEndFrame(endFrame.subarray(0, 8)), null);
  assert.equal(decodeSpeakerVoiceEndFrame(Uint8Array.of(...endFrame, 0)), null);
  assert.equal(decodeSpeakerVoiceEndFrame(Uint8Array.of(
    0x09, 0, 9, 2, 4, 1, 2, 3, 4,
  )), null);
  assert.equal(decodeSpeakerVoiceEndFrame(Uint8Array.of(
    0x09, 0, 9, 0, 3, 1, 2, 3, 4,
  )), null);
});

test("PTT release delay keeps transmitting until the deadline and cancels on repress", () => {
  const runtime = createPttReleaseRuntime({ pttReleaseDelay: 300 });

  runtime.pressPtt("keyboard");
  assert.deepEqual(runtime.snapshot(), {
    pttHeld: true,
    sources: ["keyboard"],
    timerPending: false,
  });
  assert.equal(runtime.control.modeApplications, 1);

  runtime.releasePtt("keyboard");
  assert.deepEqual(runtime.snapshot(), {
    pttHeld: true,
    sources: [],
    timerPending: true,
  });
  assert.equal(runtime.timers.size, 1);
  assert.equal([...runtime.timers.values()][0].delay, 300);
  assert.equal(runtime.control.modeApplications, 1);

  runtime.runTimers();
  assert.deepEqual(runtime.snapshot(), {
    pttHeld: false,
    sources: [],
    timerPending: false,
  });
  assert.equal(runtime.control.modeApplications, 2);
  assert.equal(runtime.control.lastAppliedHeld, false);
});

test("PTT release delay respects overlapping sources, repress cancellation, and cleanup", () => {
  const runtime = createPttReleaseRuntime({ pttReleaseDelay: 500 });

  runtime.pressPtt("keyboard");
  runtime.pressPtt("mouse");
  runtime.releasePtt("keyboard");
  assert.deepEqual(runtime.snapshot(), {
    pttHeld: true,
    sources: ["mouse"],
    timerPending: false,
  });

  runtime.releasePtt("mouse");
  assert.equal(runtime.snapshot().timerPending, true);
  assert.equal([...runtime.timers.values()][0].delay, 500);
  runtime.pressPtt("keyboard");
  assert.deepEqual(runtime.snapshot(), {
    pttHeld: true,
    sources: ["keyboard"],
    timerPending: false,
  });
  runtime.runTimers();
  assert.equal(runtime.snapshot().pttHeld, true);

  runtime.releasePtt("keyboard");
  runtime.resetPtt();
  assert.deepEqual(runtime.snapshot(), {
    pttHeld: false,
    sources: [],
    timerPending: false,
  });
  const applicationsAfterReset = runtime.control.modeApplications;
  runtime.runTimers();
  assert.equal(runtime.control.modeApplications, applicationsAfterReset);
});

test("PTT release stops immediately for a zero delay or a non-PTT mode", () => {
  const runtime = createPttReleaseRuntime({ pttReleaseDelay: 0 });
  runtime.pressPtt("keyboard");
  runtime.releasePtt("keyboard");
  assert.deepEqual(runtime.snapshot(), {
    pttHeld: false,
    sources: [],
    timerPending: false,
  });
  assert.equal(runtime.timers.size, 0);

  runtime.setReleaseDelay(300);
  runtime.pressPtt("keyboard");
  runtime.setMicMode("open");
  runtime.releasePtt("keyboard");
  assert.deepEqual(runtime.snapshot(), {
    pttHeld: false,
    sources: [],
    timerPending: false,
  });
  assert.equal(runtime.timers.size, 0);
});

test("PTT release delay waits for the deadline and repress cancels the end marker", () => {
  const frames = [];
  const transmission = new VoiceTransmissionState(({ codec, route }) => {
    frames.push([...encodeMicVoiceEndFrame(codec, route)]);
    return true;
  });
  let transmitting = false;
  const runtime = createPttReleaseRuntime({
    pttReleaseDelay: 300,
    onApplyMicMode(held) {
      if (transmitting && !held) transmission.finish();
      transmitting = held;
    },
  });

  runtime.pressPtt("keyboard");
  transmission.noteFrameSent({ revision: 1, codec: 4, route: 0 });
  runtime.releasePtt("keyboard");
  assert.equal(runtime.snapshot().pttHeld, true);
  assert.equal(runtime.timers.size, 1);
  assert.deepEqual(frames, []);

  runtime.pressPtt("keyboard");
  runtime.runTimers();
  assert.equal(runtime.snapshot().pttHeld, true);
  assert.deepEqual(frames, []);

  runtime.releasePtt("keyboard");
  runtime.runTimers();
  assert.equal(runtime.snapshot().pttHeld, false);
  assert.deepEqual(frames, [[0x06, 4]]);
  assert.equal(transmission.finish(), false);
  assert.deepEqual(frames, [[0x06, 4]]);

  const immediateFrames = [];
  const immediateTransmission = new VoiceTransmissionState(({ codec, route }) => {
    immediateFrames.push([...encodeMicVoiceEndFrame(codec, route)]);
    return true;
  });
  let immediateTransmitting = false;
  const immediate = createPttReleaseRuntime({
    pttReleaseDelay: 0,
    onApplyMicMode(held) {
      if (immediateTransmitting && !held) immediateTransmission.finish();
      immediateTransmitting = held;
    },
  });
  immediate.pressPtt("keyboard");
  immediateTransmission.noteFrameSent({ revision: 2, codec: 4, route: 0 });
  immediate.releasePtt("keyboard");
  assert.deepEqual(immediateFrames, [[0x06, 4]]);
});

test("muting and losing talk power send the matching end marker", () => {
  const frames = [];
  const transmission = new VoiceTransmissionState(({ codec, route }) => {
    frames.push([...encodeMicVoiceEndFrame(codec, route)]);
    return true;
  });
  const muted = createMicModeRuntime({
    onEndVoiceTransmission: () => transmission.finish(),
  });
  transmission.noteFrameSent({ revision: 3, codec: 4, route: 0 });
  muted.setMicMode("muted");
  muted.applyMicMode();
  assert.equal(muted.audio.micEnabled, false);
  assert.deepEqual(frames, [[0x06, 4]]);

  const whisperFrames = [];
  const whisperTransmission = new VoiceTransmissionState(({ codec, route }) => {
    whisperFrames.push([...encodeMicVoiceEndFrame(codec, route)]);
    return true;
  });
  const blocked = createMicModeRuntime({
    whisperRoute: 0x0a0b0c0d,
    whisperHotkey: { key: "KeyT" },
    whisperReady: true,
    onEndVoiceTransmission: () => whisperTransmission.finish(),
  });
  whisperTransmission.noteFrameSent({
    revision: 3,
    codec: 5,
    route: 0x0a0b0c0d,
  });
  blocked.control.talkPowerBlocked = true;
  blocked.applyMicMode();
  assert.equal(blocked.audio.micEnabled, false);
  assert.deepEqual(whisperFrames, [[0x07, 0x0a, 0x0b, 0x0c, 0x0d, 5]]);
});

test("ordinary voice sends one end marker on VAD gate close and rejects late frames", () => {
  const runtime = createTransmissionRuntime({ micEncodingRevision: 4 });
  runtime.sendOpusFrame(Uint8Array.of(1, 2, 3), 4, 4);
  assert.deepEqual(runtime.frames.map(frame => [...frame]), [
    [0x06, 4, 1, 2, 3],
  ]);

  runtime.onMicGateChange(false);
  assert.deepEqual(runtime.frames.map(frame => [...frame]), [
    [0x06, 4, 1, 2, 3],
    [0x06, 4],
  ]);
  assert.equal(runtime.getRevision(), 5);
  assert.equal(runtime.voiceTransmission.active, null);

  runtime.onMicGateChange(false);
  runtime.sendOpusFrame(Uint8Array.of(9), 4, 4);
  assert.equal(runtime.frames.length, 2);

  runtime.sendOpusFrame(Uint8Array.of(4, 5), 6, 4);
  assert.deepEqual(runtime.frames.at(-1), Uint8Array.of(0x06, 4, 4, 5));

  const quiet = createTransmissionRuntime();
  quiet.onMicGateChange(false);
  assert.equal(quiet.frames.length, 0);

  const closed = createTransmissionRuntime({ wsOpen: false });
  closed.voiceTransmission.noteFrameSent({
    revision: 4,
    codec: 4,
    route: 0,
  });
  assert.equal(closed.endVoiceTransmission(), false);
  assert.equal(closed.frames.length, 0);
  assert.equal(closed.voiceTransmission.active, null);
});

test("whisper voice end marker retains the active route and codec", () => {
  const runtime = createTransmissionRuntime({
    micEncodingRevision: 7,
    whisperRoute: 0x01020304,
    whisperHotkey: { key: "KeyT" },
    whisperReady: true,
  });
  runtime.sendOpusFrame(Uint8Array.of(7, 8), 7, 5);
  runtime.onMicGateChange(false);
  assert.deepEqual(runtime.frames.map(frame => [...frame]), [
    [0x07, 1, 2, 3, 4, 5, 7, 8],
    [0x07, 1, 2, 3, 4, 5],
  ]);
});

test("clearing a whisper route ends the old route before sending route zero", () => {
  const runtime = createClearWhisperRouteRuntime();
  runtime.voiceTransmission.noteFrameSent({
    revision: 11,
    codec: 5,
    route: 0x01020304,
  });

  runtime.clearWhisperRoute();

  assert.deepEqual(runtime.events, [
    { kind: "binary", frame: [0x07, 1, 2, 3, 4, 5] },
    {
      kind: "json",
      message: {
        type: "setWhisperTargets",
        requestId: 21,
        route: 0,
        clientUids: [],
        channelIds: [],
      },
    },
  ]);
  assert.deepEqual(runtime.snapshot(), {
    whisperRoute: 0,
    whisperReady: false,
    micEncodingRevision: 12,
    workspaceMessageId: 21,
  });
  assert.equal(runtime.whisperActiveState.list, null);
  assert.equal(runtime.whisperActiveState.direct, null);
  assert.deepEqual(runtime.calls, {
    resetMicCapture: 1,
    cancelHold: 1,
    preview: 1,
    applyMicMode: 1,
  });
});

test("changing the channel codec profile ends the previous codec stream", () => {
  const runtime = createSyncVoiceEncodingProfileRuntime();
  runtime.voiceTransmission.noteFrameSent({
    revision: 3,
    codec: 5,
    route: 0,
  });
  runtime.syncVoiceEncodingProfile();
  assert.deepEqual(runtime.frames, [[0x06, 5]]);
  assert.equal(runtime.getProfileKey(), "new-profile");
  assert.equal(runtime.getRevision(), 4);
  assert.deepEqual(runtime.captureChannels, [2]);

  runtime.syncVoiceEncodingProfile();
  assert.deepEqual(runtime.frames, [[0x06, 5]]);
  assert.deepEqual(runtime.captureChannels, [2]);
});

test("voice channel profiles request mono capture and ignore an unchanged resync", () => {
  const runtime = createSyncVoiceEncodingProfileRuntime({
    profile: { key: "voice-profile", codec: OPUS_VOICE_CODEC },
  });
  runtime.syncVoiceEncodingProfile();
  assert.deepEqual(runtime.captureChannels, [1]);
  assert.deepEqual(runtime.frames, []);
  assert.equal(runtime.getRevision(), 4);

  runtime.syncVoiceEncodingProfile();
  assert.deepEqual(runtime.captureChannels, [1]);
  assert.deepEqual(runtime.frames, []);
  assert.equal(runtime.getRevision(), 4);
});

test("voice end markers encode the active codec and ordinary or whisper route", () => {
  assert.deepEqual([...encodeMicVoiceEndFrame(4)], [0x06, 4]);
  assert.deepEqual(
    [...encodeMicVoiceEndFrame(5, 0x01020304)],
    [0x07, 1, 2, 3, 4, 5],
  );
  assert.throws(() => encodeMicVoiceEndFrame(3), RangeError);
});

test("VoiceTransmissionState finishes each sent stream exactly once", () => {
  const ended = [];
  const state = new VoiceTransmissionState(active => {
    ended.push(active);
    return true;
  });
  assert.equal(state.finish(), false);
  assert.equal(state.noteFrameSent({ revision: 4, codec: 4, route: 0 }), true);
  assert.equal(
    state.noteFrameSent({ revision: 4, codec: 5, route: 0x01020304 }),
    true,
  );
  assert.equal(state.finish(), true);
  assert.deepEqual(ended, [
    { revision: 4, codec: 5, route: 0x01020304 },
  ]);
  assert.equal(state.finish(), false);
  assert.equal(ended.length, 1);

  state.noteFrameSent({ revision: 5, codec: 4, route: 0 });
  state.reset();
  assert.equal(state.finish(), false);
  assert.equal(ended.length, 1);
  assert.equal(state.noteFrameSent({ revision: 5, codec: 3, route: 0 }), false);
});

test("AudioEngine reports VAD gate closure when the hangover expires", () => {
  const gateEvents = [];
  let micFrames = 0;
  const engine = new AudioEngine({
    onMicGateChange: open => gateEvents.push(open),
  });
  engine._sourceRate = 48_000;
  engine._lastLevelEventAt = performance.now();
  engine.micEnabled = true;
  engine.vadEnabled = true;
  engine.vadMode = "volume_gate";
  engine.vadLevelDb = -30;
  engine.setOnMicFrame(() => micFrames++);

  engine._processMic(new Float32Array(960), 0.01);
  assert.deepEqual(gateEvents, []);
  assert.equal(micFrames, 0);

  engine._processMic(new Float32Array(960).fill(0.5), 0.02);
  assert.deepEqual(gateEvents, [true]);
  assert.equal(micFrames, 1);

  engine._voiceActiveUntil = performance.now() - 1;
  engine._processMic(new Float32Array(960), 0.03);
  assert.deepEqual(gateEvents, [true, false]);
  assert.equal(micFrames, 1);

  engine.resetMicCapture();
  assert.deepEqual(gateEvents, [true, false]);
});
