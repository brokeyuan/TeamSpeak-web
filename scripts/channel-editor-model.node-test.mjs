import assert from "node:assert/strict";
import test from "node:test";

import {
  CHANNEL_CODEC_OPTIONS,
  CHANNEL_TYPE_OPTIONS,
  canEditChannel,
  canEditChannelField,
  channelCodecBandwidth,
  channelCodecBitrate,
  channelCodecOptions,
  channelEditingCapabilities,
  channelType,
  channelTypeOptions,
  createChannelEditDraft,
  normalizeChannelEditDraft,
  qualityFromStep,
  qualityStep,
} from "../public/js/channel-editor-model.js";

const allFields = [
  "name",
  "namePhonetic",
  "topic",
  "description",
  "password",
  "bannerGfxUrl",
  "bannerMode",
  "iconId",
  "codec",
  "codecQuality",
  "codecIsUnencrypted",
  "neededTalkPower",
  "permanent",
  "semiPermanent",
  "isDefault",
  "deleteDelay",
  "maxClients",
  "maxClientsUnlimited",
  "maxFamilyClients",
  "maxFamilyClientsUnlimited",
  "maxFamilyClientsInherited",
  "storageQuota",
];

function permissions(overrides = {}) {
  return {
    channel: {
      editing: {
        available: true,
        fields: allFields,
        codecs: [0, 1, 2, 3, 4, 5],
        types: CHANNEL_TYPE_OPTIONS.map(option => option.id),
        maxCodecQuality: 10,
        fileTransfer: true,
        codecEncryptionMode: 2,
        ...overrides,
      },
    },
  };
}

test("channel editing capabilities accept the live and legacy permission shapes", () => {
  assert.deepEqual(
    channelEditingCapabilities(permissions({ fields: ["name", "unknown"] })),
    {
      available: true,
      fields: ["name"],
      codecs: [0, 1, 2, 3, 4, 5],
      types: ["permanent", "semiPermanent", "temporary"],
      maxCodecQuality: 10,
      fileTransfer: true,
      codecEncryptionMode: 2,
    },
  );
  assert.equal(canEditChannel(permissions()), true);
  assert.equal(canEditChannelField(permissions(), "name"), true);
  assert.equal(canEditChannelField(permissions(), "storageQuota"), true);
  assert.equal(canEditChannel(permissions({ available: false })), false);
  assert.equal(canEditChannel(permissions({ fields: [] })), true);

  const legacy = { channel: { edit: { available: true, fields: ["topic"] } } };
  assert.deepEqual(channelEditingCapabilities(legacy).fields, ["topic"]);
});

test("channel types follow the native permanent, semi-permanent, temporary order", () => {
  assert.equal(channelType({ permanent: true, semiPermanent: true }), "permanent");
  assert.equal(channelType({ semiPermanent: true }), "semiPermanent");
  assert.equal(channelType({}), "temporary");
  assert.deepEqual(
    channelTypeOptions(
      { semiPermanent: true },
      permissions({ types: ["permanent"] }),
    ).map(option => option.id),
    ["permanent", "semiPermanent"],
  );
});

test("codec options preserve the native Speex current-channel conditions", () => {
  const options = channelCodecOptions(
    { codec: 2 },
    permissions({ codecs: [4, 5] }),
  );
  assert.deepEqual(options.map(option => option.id), [4, 5]);

  const narrowbandOptions = channelCodecOptions(
    { codec: 0 },
    permissions({ codecs: [0, 1, 2] }),
  );
  assert.deepEqual(narrowbandOptions.map(option => option.id), [0, 1, 2]);
  assert.deepEqual(
    CHANNEL_CODEC_OPTIONS.map(option => [option.id, option.name]),
    [
      [0, "Speex Narrowband"],
      [1, "Speex Wideband"],
      [2, "Speex Ultra-Wideband"],
      [3, "Celt Mono"],
      [4, "Opus Voice"],
      [5, "Opus Music"],
    ],
  );
});

test("native quality slider maps five UI steps to even server values", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(qualityStep),
    [1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5],
  );
  assert.deepEqual([1, 2, 3, 4, 5].map(qualityFromStep), [2, 4, 6, 8, 10]);
});

test("channel edit draft mirrors live channel properties without mutating them", () => {
  const channel = {
    name: "Raid",
    namePhonetic: "raid",
    topic: "Topic",
    description: "Description",
    passwordProtected: true,
    bannerGfxUrl: "https://example.invalid/channel.png",
    bannerMode: 2,
    iconId: 1234,
    codec: 5,
    codecQuality: 9,
    codecIsUnencrypted: true,
    neededJoinPower: 7,
    neededTalkPower: 12,
    semiPermanent: true,
    isDefault: false,
    deleteDelay: 30,
    maxClients: -1,
    maxClientsUnlimited: true,
    maxFamilyClients: 25,
    maxFamilyClientsUnlimited: false,
    maxFamilyClientsInherited: true,
    storageQuota: 1024,
  };
  const before = structuredClone(channel);
  assert.deepEqual(createChannelEditDraft(channel), {
    name: "Raid",
    namePhonetic: "raid",
    topic: "Topic",
    description: "Description",
    password: "",
    passwordProtected: true,
    bannerGfxUrl: "https://example.invalid/channel.png",
    bannerMode: 2,
    iconId: 1234,
    codec: 5,
    originalCodec: 5,
    codecQuality: 9,
    codecQualityStep: 5,
    codecQualityTouched: false,
    originalCodecQuality: 9,
    codecIsUnencrypted: true,
    neededJoinPower: 7,
    neededTalkPower: 12,
    channelType: "semiPermanent",
    originalChannelType: "semiPermanent",
    isDefault: false,
    deleteDelay: 30,
    maxClients: 0,
    maxClientsUnlimited: true,
    maxFamilyClients: 25,
    maxFamilyClientsUnlimited: false,
    maxFamilyClientsInherited: true,
    storageQuota: 1024,
  });
  assert.deepEqual(channel, before);
});

test("channel edit normalization only emits fields the current identity may edit", () => {
  const normalized = normalizeChannelEditDraft(
    createChannelEditDraft({
      name: "  Raid room  ",
      topic: "new topic",
      description: "new description",
      codec: 4,
      codecQuality: 8,
      neededTalkPower: -250,
      permanent: false,
      semiPermanent: false,
      maxClients: 32,
      maxFamilyClients: 12,
      storageQuota: 4096,
    }),
    permissions({
      fields: [
        "name",
        "topic",
        "description",
        "codec",
        "codecQuality",
        "neededTalkPower",
        "permanent",
        "semiPermanent",
        "maxClients",
        "maxClientsUnlimited",
        "maxFamilyClients",
        "maxFamilyClientsUnlimited",
        "maxFamilyClientsInherited",
        "storageQuota",
      ],
      maxCodecQuality: 7,
    }),
  );
  assert.deepEqual(normalized, {
    name: "Raid room",
    topic: "new topic",
    description: "new description",
    codec: 4,
    codecQuality: 8,
    neededTalkPower: -100,
    permanent: false,
    semiPermanent: false,
    maxClientsUnlimited: false,
    maxClients: 32,
    maxFamilyClientsUnlimited: false,
    maxFamilyClientsInherited: false,
    maxFamilyClients: 12,
    storageQuota: 4096,
  });
});

test("channel passwords are sent only after the user touches them", () => {
  const draft = createChannelEditDraft({ name: "Encrypted", passwordProtected: true });
  assert.equal(
    Object.hasOwn(normalizeChannelEditDraft(draft, permissions()), "password"),
    false,
  );
  assert.equal(
    normalizeChannelEditDraft(
      { ...draft, password: "" },
      permissions(),
      { passwordTouched: true },
    ).password,
    "",
  );
});

test("channel banner and icon edits are normalized with the live values", () => {
  const draft = createChannelEditDraft({
    name: "Banner",
    bannerGfxUrl: "https://example.invalid/old.png",
    bannerMode: 0,
    iconId: 1200,
  });
  const normalized = normalizeChannelEditDraft(
    {
      ...draft,
      bannerGfxUrl: "https://example.invalid/new.png",
      bannerMode: 2,
      iconId: 1300,
    },
    permissions({
      fields: ["name", "bannerGfxUrl", "bannerMode", "iconId"],
    }),
  );
  assert.deepEqual(normalized, {
    name: "Banner",
    bannerGfxUrl: "https://example.invalid/new.png",
    bannerMode: 2,
    iconId: 1300,
  });
});

test("odd codec quality values remain untouched until the slider is used", () => {
  for (const codecQuality of [7, 9]) {
    const draft = createChannelEditDraft({
      name: "Quality",
      codecQuality,
    });
    const normalized = normalizeChannelEditDraft(
      draft,
      permissions({
        fields: ["name", "codecQuality"],
        maxCodecQuality: 4,
      }),
    );
    assert.equal(normalized.codecQuality, codecQuality);
  }
});

test("a changed codec quality is capped and bitrate text follows the native tables", () => {
  const draft = createChannelEditDraft({
    name: "Quality",
    codec: 4,
    codecQuality: 9,
  });
  draft.codecQualityTouched = true;
  draft.codecQualityStep = 5;
  const normalized = normalizeChannelEditDraft(
    draft,
    permissions({
      fields: ["name", "codecQuality"],
      maxCodecQuality: 8,
    }),
  );
  assert.equal(normalized.codecQuality, 8);
  assert.equal(channelCodecBitrate(4, 6), 28800);
  assert.equal(channelCodecBitrate(5, 6), 50400);
  assert.equal(channelCodecBitrate(2, 6), 0);
  assert.equal(channelCodecBandwidth(4, 6), "5.71 KiB");
  assert.equal(channelCodecBandwidth(5, 6), "8.35 KiB");
  assert.equal(channelCodecBandwidth(2, 6), "2.20 KiB");
});

test("a default channel never keeps a password", () => {
  const normalized = normalizeChannelEditDraft(
    {
      ...createChannelEditDraft({
        name: "Lobby",
        permanent: true,
        passwordProtected: true,
      }),
      isDefault: true,
    },
    permissions({
      fields: ["name", "permanent", "isDefault", "password"],
    }),
  );
  assert.equal(normalized.permanent, true);
  assert.equal(normalized.isDefault, true);
  assert.equal(normalized.password, "");
});

test("channel limits normalize unlimited and inherited values like TS6", () => {
  const base = createChannelEditDraft({
    name: "Limits",
    permanent: false,
    semiPermanent: false,
    maxClients: 64,
    maxClientsUnlimited: false,
    maxFamilyClients: 64,
    maxFamilyClientsUnlimited: false,
    maxFamilyClientsInherited: false,
    deleteDelay: 82,
  });
  const unlimited = normalizeChannelEditDraft(
    {
      ...base,
      maxClientsUnlimited: true,
      maxFamilyClientsUnlimited: true,
      maxFamilyClientsInherited: true,
    },
    permissions(),
  );
  assert.equal(unlimited.deleteDelay, 82);
  assert.equal(unlimited.maxClients, -1);
  assert.equal(unlimited.maxFamilyClients, -1);
  assert.equal(unlimited.maxFamilyClientsUnlimited, true);
  assert.equal(unlimited.maxFamilyClientsInherited, false);

  const inherited = normalizeChannelEditDraft(
    { ...base, maxFamilyClientsInherited: true },
    permissions(),
  );
  assert.equal(inherited.maxFamilyClients, -1);

  const permanent = normalizeChannelEditDraft(
    { ...base, channelType: "permanent" },
    permissions(),
  );
  assert.equal(permanent.deleteDelay, 0);
});

test("channel edit validation rejects inaccessible choices and invalid values", () => {
  const base = createChannelEditDraft({ name: "Valid" });
  assert.throws(
    () => normalizeChannelEditDraft({ ...base, name: " " }, permissions()),
    /1 to 40 characters/,
  );
  assert.throws(
    () => normalizeChannelEditDraft({ ...base, name: "😀".repeat(41) }, permissions()),
    /1 to 40 characters/,
  );
  assert.throws(
    () => normalizeChannelEditDraft(
      { ...base, codec: 5 },
      permissions({ codecs: [4] }),
    ),
    /codec is unavailable/,
  );
  assert.throws(
    () => normalizeChannelEditDraft(
      { ...base, storageQuota: -2 },
      permissions(),
    ),
    /out of range/,
  );
});
