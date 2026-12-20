import assert from "node:assert/strict";
import test from "node:test";
import {
  hasPendingTalkPowerRequest,
  mergeClientEntry,
  parseChannelProperties,
  parseClientProperties,
} from "./metadata.js";

test("parses appearance data used by the TS6 server tree", () => {
  assert.deepEqual(parseChannelProperties({
    cid: "7",
    pid: "0",
    channel_name: "Banner",
    channel_banner_url: "https://example.invalid/action",
    channel_banner_gfx_url: "https://example.invalid/banner.png",
    channel_banner_mode: "2",
    channel_codec_is_unencrypted: "1",
  }), {
    id: "7",
    parentID: "0",
    name: "Banner",
    bannerUrl: "https://example.invalid/action",
    bannerGfxUrl: "https://example.invalid/banner.png",
    bannerMode: 2,
    codecIsUnencrypted: true,
    encrypted: false,
  });
  assert.deepEqual(parseClientProperties({
    clid: "4",
    client_nickname: "Commander",
    cid: "7",
    client_unique_identifier: "uid",
    client_type: "0",
    client_is_channel_commander: "1",
    client_myteamspeak_id: "myts-id",
    client_meta_data: "metadata-value",
  }), {
    id: 4,
    nickname: "Commander",
    cid: "7",
    uid: "uid",
    type: 0,
    isChannelCommander: true,
    hasMyTeamSpeak: true,
    myTeamSpeakId: "myts-id",
    metaData: "metadata-value",
  });
});

test("preserves the raw codec encryption flag independently of its derived compatibility field", () => {
  assert.deepEqual(parseChannelProperties({
    cid: "8",
    pid: "0",
    channel_name: "Secure",
    channel_codec_is_unencrypted: "0",
  }), {
    id: "8",
    parentID: "0",
    name: "Secure",
    codecIsUnencrypted: false,
    encrypted: true,
  });
});

test("preserves TS3 client metadata used by native details and tree badges", () => {
  assert.deepEqual(parseClientProperties({
    clid: "12",
    client_nickname: "Parity",
    cid: "8",
    client_unique_identifier: "uid",
    client_type: "0",
    client_channel_group_inherited_channel_id: "4",
    client_lastconnected: "1700000000",
    client_myteamspeak_avatar: "https://example.invalid/avatar",
    client_user_tag: "tag",
    client_outputonly_muted: "1",
    client_input_hardware: "0",
    client_output_hardware: "1",
    client_input_deactivated: "1",
    client_is_recording: "1",
    client_is_streaming: "1",
    client_is_priority_speaker: "1",
    client_badges: "one,two",
    client_signed_badges: "signed-one,signed-two",
    client_flag_avatar: "1",
    client_month_bytes_uploaded: "100",
    client_month_bytes_downloaded: "200",
    client_total_bytes_uploaded: "300",
    client_total_bytes_downloaded: "400",
    client_unread_messages: "2",
    client_idle_time: "5000",
    client_default_channel: "Lobby",
    client_default_token: "token",
    client_talk_request: "1700000000",
    client_talk_request_msg: "Please allow voice",
    client_integrations: "integration-json",
    client_active_integrations_info: "active-integration-json",
    client_volume_modificator: "-17",
  }), {
    id: 12,
    nickname: "Parity",
    cid: "8",
    uid: "uid",
    type: 0,
    channelGroupInheritedChannelId: "4",
    lastConnected: 1700000000,
    myTeamSpeakAvatar: "https://example.invalid/avatar",
    userTag: "tag",
    outputOnlyMuted: true,
    inputHardware: false,
    outputHardware: true,
    inputDeactivated: true,
    isRecording: true,
    isStreaming: true,
    isPrioritySpeaker: true,
    badges: ["one", "two"],
    signedBadges: ["signed-one", "signed-two"],
    flagAvatar: "1",
    monthBytesUploaded: 100,
    monthBytesDownloaded: 200,
    totalBytesUploaded: 300,
    totalBytesDownloaded: 400,
    unreadMessages: 2,
    idleTime: 5000,
    defaultChannel: "Lobby",
    defaultToken: "token",
    talkRequest: 1700000000,
    talkRequestMsg: "Please allow voice",
    integrations: "integration-json",
    activeIntegrationsInfo: "active-integration-json",
    volumeModificator: -17,
  });
});

test("preserves the Talk Power request timestamp and derives pending state from it", () => {
  const pending = parseClientProperties({
    clid: "12",
    client_nickname: "Pending",
    client_unique_identifier: "pending-uid",
    client_talk_request: "1700000000",
  });
  const cleared = parseClientProperties({
    clid: "12",
    client_nickname: "Pending",
    client_unique_identifier: "pending-uid",
    client_talk_request: "0",
  });

  assert.equal(pending.talkRequest, 1_700_000_000);
  assert.equal(cleared.talkRequest, 0);
  assert.equal(hasPendingTalkPowerRequest(pending.talkRequest), true);
  assert.equal(hasPendingTalkPowerRequest(cleared.talkRequest), false);
  assert.equal(hasPendingTalkPowerRequest(true), true);
  assert.equal(hasPendingTalkPowerRequest(false), false);
});

test("publishes authoritative away state with an unescaped native message", () => {
  assert.deepEqual(parseClientProperties({
    clid: "12",
    client_nickname: "Away Client",
    client_unique_identifier: "away-uid",
    client_away: "1",
    client_away_message: "On\\svacation\\swith\\sback\\\\slash\\sand\\s\\/path",
  }), {
    id: 12,
    nickname: "Away Client",
    uid: "away-uid",
    away: true,
    awayMessage: "On vacation with back\\slash and /path",
  });
});

test("sparse client patches preserve native appearance and explicit empty collections clear", () => {
  const previous = {
    id: 12,
    nickname: "Parity",
    uid: "uid",
    cid: "8",
    type: 0,
    serverGroups: ["6"],
    isSelf: false,
    talking: true,
    myTeamSpeakAvatar: "https://example.invalid/avatar",
    badges: ["one"],
    channelGroupInheritedChannelId: "4",
    permissionHints: String(Number.MAX_SAFE_INTEGER),
  };
  assert.deepEqual(mergeClientEntry(previous, {
    id: 12,
    nickname: "Renamed",
  }), {
    ...previous,
    nickname: "Renamed",
  });
  assert.equal(
    mergeClientEntry(previous, {
      id: 12,
      nickname: "Renamed Without Hints",
    }).permissionHints,
    String(Number.MAX_SAFE_INTEGER),
  );
  assert.equal(
    mergeClientEntry(previous, {
      id: 12,
      permissionHints: "0",
    }).permissionHints,
    "0",
  );
  assert.deepEqual(mergeClientEntry(previous, {
    id: 12,
    serverGroups: [],
  }), {
    ...previous,
    serverGroups: [],
  });
  assert.equal(
    mergeClientEntry(undefined, {
      id: 13,
      nickname: "New",
    }).permissionHints,
    String(Number.MAX_SAFE_INTEGER),
  );
  assert.equal(
    mergeClientEntry(undefined, {
      id: 14,
      nickname: "Cleared",
      permissionHints: "",
    }).permissionHints,
    "",
  );
});

test("preserves TS3 channel metadata used by native channel details", () => {
  assert.deepEqual(parseChannelProperties({
    cid: "9",
    pid: "3",
    channel_name: "Parity Hall",
    channel_name_phonetic: "parity hall",
    channel_maxclients: "20",
    channel_maxfamilyclients: "40",
    channel_flag_maxclients_unlimited: "0",
    channel_flag_maxfamilyclients_unlimited: "0",
    channel_flag_maxfamilyclients_inherited: "1",
    channel_codec_latency_factor: "3",
    channel_flag_are_subscribed: "1",
    channel_forced_silence: "1",
    channel_delete_delay: "10",
    channel_storage_quota: "1024",
    channel_permission_hints: "hints",
    channel_unique_identifier: "channel-uid",
  }), {
    id: "9",
    parentID: "3",
    name: "Parity Hall",
    namePhonetic: "parity hall",
    maxClients: 20,
    maxFamilyClients: 40,
    maxClientsUnlimited: false,
    maxFamilyClientsUnlimited: false,
    maxFamilyClientsInherited: true,
    codecLatencyFactor: 3,
    subscribed: true,
    forcedSilence: true,
    deleteDelay: 10,
    storageQuota: 1024,
    permissionHints: "hints",
    uniqueIdentifier: "channel-uid",
  });
});
