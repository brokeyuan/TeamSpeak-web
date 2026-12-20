import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  TREE_MEMBER_ICON_ORDER,
  describeTreeMemberIcons,
  treeMemberIcons,
  treeStylePreview,
} from "../public/js/tree-member-appearance.js";
import { memberGroupDisplay } from "../public/js/member-group-display.js";
import { MYTS_BADGE_CATALOG, mytsBadgeEntry } from "../public/js/myts-badge-catalog.js";

test("exports the native status icon order", () => {
  assert.deepEqual(TREE_MEMBER_ICON_ORDER, [
    "talk",
    "streaming",
    "commander",
    "priority",
    "clientIcon",
    "serverGroups",
    "channelGroup",
    "extraServerGroups",
    "badges",
    "country",
  ]);
  assert.equal(Object.isFrozen(TREE_MEMBER_ICON_ORDER), true);
});

test("describes a complete member in native icon order", () => {
  const description = describeTreeMemberIcons(false, {
    clientIconUrl: "https://icons.example/client.png",
    serverGroups: [
      { id: "6", name: "Alpha", icon_url: "https://icons.example/group-6.png" },
      { id: "7", name: "Beta", icon_url: "https://icons.example/group-7.png" },
    ],
    channelGroup: {
      name: "Channel Admin",
      icon_url: "https://icons.example/channel-group.png",
    },
    badges: [
      { uuid: "first", url: "https://icons.example/badge.png", description: "First badge" },
    ],
    location: "CN",
  }, {
    talker: true,
    streaming: true,
    channelCommander: true,
    prioritySpeaker: true,
    showServerBadges: true,
    showClientCountryFlag: true,
    maxIconSlots: 6,
  });

  assert.equal(description.type, "teamSpeakTreeMemberAppearance");
  assert.equal(description.version, 1);
  assert.deepEqual(description.statuses.map(status => status.key), [
    "talk",
    "streaming",
    "commander",
    "priority",
    "clientIcon",
    "serverGroups",
    "serverGroups",
    "channelGroup",
    "badges",
    "country",
  ]);
  assert.deepEqual(description.statuses.map(status => status.group), [
    "active",
    "active",
    "active",
    "active",
    "groups",
    "groups",
    "groups",
    "groups",
    "badges",
    "country",
  ]);
  assert.equal(description.statuses[0].asset, "phonetic-available");
  assert.equal(description.statuses[1].asset, "stream-playing");
  assert.equal(description.statuses[2].asset, "channel-commander");
  assert.equal(description.statuses[3].asset, "priority-speaker");
  assert.equal(description.statuses.at(-1).text, "🇨🇳");
});

test("talk state is exclusive and follows native precedence", () => {
  const talker = describeTreeMemberIcons(true, { isTalker: true, talkRequest: true, needsTalkPower: true });
  const requester = describeTreeMemberIcons(true, { talkRequest: true, needsTalkPower: true });
  const blocked = describeTreeMemberIcons(true, { needsTalkPower: true });
  const idle = describeTreeMemberIcons(true, {});

  assert.equal(talker.statuses.filter(status => status.key === "talk").length, 1);
  assert.equal(talker.statuses.find(status => status.key === "talk").titleKey, "client.talk_power");
  assert.equal(requester.statuses.find(status => status.key === "talk").titleKey, "client.talk_power.request");
  assert.equal(blocked.statuses.find(status => status.key === "talk").titleKey, "client.talk_power.insufficient");
  assert.equal(idle.statuses.some(status => status.key === "talk"), false);
});

test("talk request animation follows window focus", () => {
  const focused = describeTreeMemberIcons(true, { talkRequest: true }, { windowFocused: true });
  const unfocused = describeTreeMemberIcons(true, { talkRequest: true }, { windowFocused: false });
  const reasoned = describeTreeMemberIcons(true, {
    talkRequest: true,
    talkRequestMsg: "Please allow voice",
  }, { windowFocused: true });
  assert.match(focused.statuses[0].className, /\banimate\b/);
  assert.doesNotMatch(unfocused.statuses[0].className, /\banimate\b/);
  assert.equal(reasoned.statuses[0].titleKey, "client.talk_power.request.with_reason");
  assert.equal(reasoned.statuses[0].titleReason, "Please allow voice");
  const rendered = treeMemberIcons(true, {
    talkRequest: true,
    talkRequestMsg: "Please allow voice",
  }, {
    windowFocused: true,
    renderStatusItems: true,
    renderExternalStatus: true,
  });
  assert.match(rendered, /data-title-copy="client\.talk_power\.request\.with_reason"/);
  assert.match(rendered, /data-title-reason="Please allow voice"/);
});

test("icon slots reserve space for badges, client icon, and channel group", () => {
  const groups = Array.from({ length: 8 }, (_, index) => ({
    id: String(index + 1),
    name: "Group " + (index + 1),
    icon_url: `https://icons.example/group-${index + 1}.png`,
  }));
  const description = describeTreeMemberIcons(true, {
    clientIconUrl: "https://icons.example/client.png",
    serverGroups: groups,
    channelGroup: { name: "Channel", icon_url: "https://icons.example/channel.png" },
    badges: [
      { uuid: "a", url: "https://icons.example/a.png" },
      { uuid: "b", url: "https://icons.example/b.png" },
    ],
  }, {
    showServerBadges: true,
    maxIconSlots: 6,
  });

  assert.equal(description.statuses.filter(status => status.key === "serverGroups").length, 2);
  assert.equal(
    description.statuses.find(status => status.key === "extraServerGroups").text,
    "+6",
  );
  assert.equal(description.statuses.filter(status => status.key === "badges").length, 2);
});

test("accepts the resolved group display passed by the live member tree", () => {
  const member = {
    serverGroups: ["6"],
    channelGroupId: "5",
  };
  const groupDisplay = memberGroupDisplay(
    member,
    new Map([
      ["6", {
        id: "6",
        name: "Server Admin",
        iconUrl: "/api/icons/server/300",
        nameMode: 1,
      }],
    ]),
    new Map([
      ["5", {
        id: "5",
        name: "Channel Admin",
        iconUrl: "/api/icons/channel/100",
        nameMode: 2,
      }],
    ]),
  );
  const description = describeTreeMemberIcons(true, member, {
    ...groupDisplay,
    renderStatusItems: true,
    renderExternalStatus: true,
  });

  const groups = description.statuses.filter(status =>
    status.key === "serverGroups" || status.key === "channelGroup"
  );
  assert.deepEqual(groups.map(status => status.key), ["serverGroups", "channelGroup"]);
  assert.deepEqual(groups.map(status => status.image), [
    "/api/icons/server/300",
    "/api/icons/channel/100",
  ]);
});

test("badges and country flags can be disabled without removing other groups", () => {
  const description = describeTreeMemberIcons(true, {
    serverGroups: [{ id: "1", icon_url: "https://icons.example/group.png" }],
    badges: [{ uuid: "badge", url: "https://icons.example/badge.png" }],
    location: "DE",
  }, {
    showServerBadges: false,
    showClientCountryFlag: false,
  });

  assert.equal(description.statuses.some(status => status.group === "badges"), false);
  assert.equal(description.statuses.some(status => status.group === "country"), false);
  assert.equal(description.statuses.some(status => status.key === "serverGroups"), true);
});

test("does not render unsafe image protocols", () => {
  const description = describeTreeMemberIcons(true, {
    clientIconUrl: "javascript:alert(1)",
    serverGroups: [{ id: "1", icon_url: "javascript:alert(2)" }],
    badges: [{ uuid: "badge", url: "javascript:alert(3)" }],
  }, { showServerBadges: true });

  assert.equal(description.statuses.some(status => status.key === "clientIcon"), false);
  assert.equal(description.statuses.some(status => status.key === "serverGroups"), false);
  assert.equal(description.statuses.some(status => status.key === "badges"), false);
});

test("does not render the native permission cache marker as a badge", () => {
  const description = describeTreeMemberIcons(true, {
    badges: ["overwolf=0", "overwolf=0:badges="],
  }, { showServerBadges: true });

  assert.equal(description.statuses.some(status => status.key === "badges"), false);
  assert.doesNotMatch(
    treeMemberIcons(true, {
      badges: ["overwolf=0", "overwolf=0:badges="],
    }, {
      showServerBadges: true,
      renderStatusItems: true,
      renderExternalStatus: true,
    }),
    /overwolf=0/,
  );
});

test("resolves official badge UUIDs through the generated catalog", () => {
  assert.equal(Object.isFrozen(MYTS_BADGE_CATALOG), true);
  assert.ok(Object.keys(MYTS_BADGE_CATALOG).length >= 90);
  const entry = mytsBadgeEntry("0005232e-538e-4cb2-93b6-d7d83e873829");
  assert.equal(entry.name, "PietSmiet");
  assert.match(entry.svgUrl, /\/0005232e-538e-4cb2-93b6-d7d83e873829\/PietSmiet\.svg$/);
  assert.match(entry.detailsUrl, /_details\.svg$/);

  const description = describeTreeMemberIcons(true, {
    badges: ["0005232e-538e-4cb2-93b6-d7d83e873829"],
  }, { showServerBadges: true });
  const badges = description.statuses.filter(status => status.key === "badges");
  assert.equal(badges.length, 1);
  assert.equal(badges[0].image, entry.svgUrl);
  assert.equal(badges[0].title, entry.description);

  const opaque = describeTreeMemberIcons(true, {
    badges: [{
      uuid: "0005232e-538e-4cb2-93b6-d7d83e873829",
      url: "tsic://badges/99/0005232e-538e-4cb2-93b6-d7d83e873829",
    }],
  }, { showServerBadges: true });
  assert.equal(
    opaque.statuses.find(status => status.key === "badges")?.image,
    entry.svgUrl,
  );
});

test("renders badge payloads only when a browser-loadable image exists", () => {
  const stringBadges = describeTreeMemberIcons(true, {
    badges: [
      "https://icons.example/badge.png",
      "00000000-0000-0000-0000-000000000000",
      "overwolf=0",
    ],
  }, { showServerBadges: true });
  const stringStatuses = stringBadges.statuses.filter(status => status.key === "badges");
  assert.equal(stringStatuses.length, 1);
  assert.equal(stringStatuses[0].image, "https://icons.example/badge.png");
  assert.equal(stringStatuses[0].text, "");

  const nativePrivate = describeTreeMemberIcons(true, {
    badgesPrivate: [
      { uuid: "native", url: "https://icons.example/native.png", description: "Native badge" },
      { uuid: "opaque", url: "tsic://badges/99/opaque" },
    ],
  }, { showServerBadges: true });
  const nativeStatuses = nativePrivate.statuses.filter(status => status.key === "badges");
  assert.equal(nativeStatuses.length, 1);
  assert.equal(nativeStatuses[0].image, "https://icons.example/native.png");
  assert.equal(nativeStatuses[0].title, "Native badge");

  const signed = describeTreeMemberIcons(true, {
    signedBadges: [
      { uuid: "signed", icon_url: "https://icons.example/signed.png" },
    ],
  }, { showServerBadges: true });
  assert.equal(
    signed.statuses.find(status => status.key === "badges")?.image,
    "https://icons.example/signed.png",
  );

  const rawOnly = treeMemberIcons(true, {
    badges: ["00000000-0000-0000-0000-000000000000", "tsic://badges/99/opaque"],
  }, {
    showServerBadges: true,
    renderStatusItems: true,
    renderExternalStatus: true,
  });
  assert.doesNotMatch(rawOnly, /00000000-0000-0000-0000-000000000000/);
  assert.doesNotMatch(rawOnly, /tsic:\/\/badges/);
});

test("encodes CSS-breaking characters in otherwise valid image URLs", () => {
  const rendered = treeMemberIcons(true, {
    clientIconUrl: 'https://icons.example/client.png");color:red(',
  }, {
    renderStatusItems: true,
    renderExternalStatus: true,
  });

  assert.doesNotMatch(rendered, /png"\);color:red\(/);
  assert.match(rendered, /png%22%29;color:red%28/);
});

test("keeps native icon title metadata in rendered output", () => {
  const rendered = treeMemberIcons(true, {
    location: "CN",
  }, {
    showClientCountryFlag: true,
    renderStatusItems: true,
    renderExternalStatus: true,
  });

  assert.doesNotMatch(rendered, /data-title-copy="client\.info\.country"/);
  assert.match(rendered, /title="CN"/);
});

test("compact mute icon follows away, local, input, and output precedence", () => {
  const away = describeTreeMemberIcons(true, { away: true, outputMuted: true });
  const local = describeTreeMemberIcons(true, { localMuted: true, outputMuted: true });
  const input = describeTreeMemberIcons(true, { inputMuted: true, outputMuted: false });
  const output = describeTreeMemberIcons(true, { outputMuted: true });
  const clear = describeTreeMemberIcons(true, {});

  assert.equal(away.avatar.muteIndicator.key, "away");
  assert.equal(away.avatar.muteIndicator.asset, "away-small");
  assert.equal(local.avatar.muteIndicator.key, "localMuted");
  assert.equal(local.avatar.muteIndicator.asset, "input-muted-local");
  assert.equal(input.avatar.muteIndicator.key, "inputMuted");
  assert.equal(output.avatar.muteIndicator.key, "outputMuted");
  assert.equal(away.avatar.muteIndicator.titleKey, "universal.away");
  assert.equal(local.avatar.muteIndicator.titleKey, "client.status.local_muted");
  const talking = treeMemberIcons(true, { talking: true }, { localMuted: true, talking: true });
  assert.match(talking, /data-tree-icon-key="localMuted"/);
  assert.match(talking, /audio_input_muted_local/);
  assert.doesNotMatch(talking, /idle-icon|talking-icon/);
  assert.equal(input.avatar.muteIndicator.titleKey, "settings.notifications.self.capture.deactivated");
  assert.equal(output.avatar.muteIndicator.titleKey, "client.status.output_muted");
  assert.equal(clear.avatar.muteIndicator, null);
});

test("detailed mute indicator covers hardware and local mute states", () => {
  const input = describeTreeMemberIcons(false, { inputMuted: true, outputMuted: true });
  const output = describeTreeMemberIcons(false, {
    inputMuted: true,
    outputMuted: true,
    hasOutput: false,
  });
  const local = describeTreeMemberIcons(false, { localMuted: true });
  const away = describeTreeMemberIcons(false, { away: true });

  assert.equal(input.avatar.muteIndicator.hardwareMuted, false);
  assert.equal(output.avatar.muteIndicator.hardwareMuted, true);
  assert.doesNotMatch(output.avatar.className, /\bhardware-muted\b/);
  assert.equal(local.avatar.muteIndicator.asset, "input-muted-local");
  assert.equal(away.avatar.muteIndicator.asset, "away");
  assert.equal(output.avatar.muteIndicator.titleKey, "client.status.output_disabled");
  assert.equal(describeTreeMemberIcons(false, {
    properties: { inputMuted: true, outputHardware: true },
  }).avatar.muteIndicator.asset, "microphone-slash");
});

test("uses only source locale keys for generated member tooltips", () => {
  const description = describeTreeMemberIcons(false, {
    inputMuted: true,
    hasInput: false,
    clientIconUrl: "https://icons.example/client.png",
    serverGroups: [{ id: "1", name: "Server Group", icon_url: "https://icons.example/group.png" }],
    channelGroup: { name: "Channel Group", icon_url: "https://icons.example/channel.png" },
    badges: [{ uuid: "badge", url: "https://icons.example/badge.png", text: "Badge" }],
    country: "CN",
    countryName: "China",
  }, {
    showServerBadges: true,
    showClientCountryFlag: true,
  });
  const titleKeys = [
    description.avatar.muteIndicator?.titleKey,
    ...description.avatar.icons.map(icon => icon.titleKey),
    ...description.statuses.map(icon => icon.titleKey),
  ].filter(Boolean);
  for (const key of titleKeys) {
    assert.doesNotMatch(key, /^client\.(?:state|avatar|info\.(?:country|server_group|channel_group|additional_server_groups|badge))$/);
  }
  assert.equal(description.avatar.muteIndicator.titleKey, "client.status.input_disabled");
  assert.equal(description.statuses.find(status => status.key === "clientIcon").titleKey, "client.info.icon");
});

test("whisper, away, and talking combine in the native avatar classes", () => {
  const whispering = describeTreeMemberIcons(false, {
    isWhispering: true,
    isChannelCommander: true,
  });
  const away = describeTreeMemberIcons(false, { away: true });

  assert.match(whispering.avatar.className, /\btalking\b/);
  assert.match(whispering.avatar.className, /\bwhispering\b/);
  assert.match(whispering.avatar.className, /\bchannel-commander\b/);
  assert.match(away.avatar.className, /\bmuted\b/);
  assert.doesNotMatch(away.avatar.className, /\baway\b/);
  assert.equal(away.avatar.muteIndicator.asset, "away");
});

test("compact and detailed avatar descriptors match native icon stacks", () => {
  const compact = describeTreeMemberIcons(true, {
    imageClasses: "qa-client-image",
    avatarUrl: "https://images.example/member.png",
  });
  const detailed = describeTreeMemberIcons(false, {
    imageClasses: "qa-client-image qa-client-alpha",
    avatarUrl: "https://images.example/member.png",
  });
  assert.deepEqual(compact.avatar.icons.map(icon => icon.asset), ["client", "client-talking"]);
  assert.deepEqual(detailed.avatar.icons.map(icon => icon.asset), [
    "client-detailed-normal",
    "client-detailed-talking",
    "client-detailed-placeholder",
  ]);
  assert.equal(compact.avatar.icons[0].className, "idle-icon tsv-icon-client-normal");
  assert.equal(compact.avatar.icons[1].className, "talking-icon tsv-icon-client-talking");
  assert.equal(
    detailed.avatar.icons[0].className,
    "portrait-background tsv-icon-client-detailed-normal tsv-icon-portrait",
  );
  assert.equal(
    detailed.avatar.icons[1].className,
    "talking-icon tsv-icon-client-detailed-talking tsv-icon-portrait",
  );
  assert.equal(detailed.avatar.maskAsset, "client-detailed-mask");
  assert.equal(detailed.avatar.maskSymbol, "client_detailed_placeholder");
  assert.equal(detailed.avatar.imageUrl, "https://images.example/member.png");
  assert.match(detailed.avatar.className, /\bqa-client-image\b/);
  assert.match(detailed.avatar.className, /\bqa-client-alpha\b/);
  assert.equal(compact.avatar.imageUrl, "https://images.example/member.png");
  assert.doesNotMatch(compact.avatar.className, /\bqa-client-image\b/);
  assert.equal(describeTreeMemberIcons(false, {
    myTeamSpeakAvatar: "2,https://images.example/myts.png",
  }).avatar.imageUrl, "https://images.example/myts.png");
  assert.equal(describeTreeMemberIcons(false, {
    properties: { myteamspeakAvatar: "0,https://images.example/props.png,1,https://images.example/online.png" },
  }).avatar.imageUrl, "https://images.example/props.png");
});

test("voiceless clients use native compact and detailed avatar icons", () => {
  const compact = describeTreeMemberIcons(true, { needsTalkPower: true });
  const detailed = describeTreeMemberIcons(false, { needsTalkPower: true });
  assert.deepEqual(compact.avatar.icons.map(icon => icon.asset), [
    "client-voiceless",
    "client-talking",
  ]);
  assert.equal(compact.avatar.icons[0].className, "idle-icon tsv-icon-client-voiceless");
  assert.equal(compact.avatar.icons[0].symbol, "client_voiceless");
  assert.deepEqual(detailed.avatar.icons.map(icon => icon.asset), [
    "client-detailed-voiceless",
    "client-detailed-talking",
    "client-detailed-placeholder",
  ]);
  assert.equal(
    detailed.avatar.icons[0].className,
    "portrait-background tsv-icon-client-detailed-voiceless tsv-icon-portrait",
  );
  const rendered = treeMemberIcons(false, { needsTalkPower: true });
  assert.match(rendered, /tsv-icon-client-detailed-voiceless/);
  assert.match(rendered, /viewBox="0 0 51 33"/);
  assert.match(rendered, /<linearGradient id="ts-client-status-client-detailed-voiceless-\d+"/);
  assert.match(rendered, /stop-color:var\(--ts-client-detailed-voiceless-gradient-start\)/);
  assert.match(rendered, /url\(#ts-client-status-client-detailed-voiceless-\d+\)/);
  assert.doesNotMatch(rendered, /href="\/ts-icons\.svg#client_detailed_voiceless"/);
});

test("detailed renderer emits the native three-layer avatar stack", () => {
  const rendered = treeMemberIcons(false, {
    avatarUrl: "https://images.example/member.png",
    imageClasses: "qa-client-image",
    inputMuted: true,
  });
  assert.match(rendered, /class="tree-person-icons tsv-icon tsv-icon-stack tsv-server-tree-icon tsv-icon-large client detailed /);
  assert.match(rendered, /class="tsv-icon tsv-item-icon-stack qa-client-image"/);
  assert.match(rendered, /class="tsv-magnify tsv-scale tsv-avatar tree-person-avatar"/);
  assert.match(rendered, /-webkit-mask:url\(&quot;\/images\/icons\/client_detailed_mask\.svg&quot;\)/);
  assert.match(rendered, /class="tree-person-avatar-image" src="https:\/\/images\.example\/member\.png"/);
  assert.match(rendered, /class="ui-icon tree-person-state mute-indicator"/);
  const itemStackClose = rendered.indexOf("</span></span>");
  const indicator = rendered.indexOf('class="ui-icon tree-person-state mute-indicator"');
  assert.ok(itemStackClose >= 0);
  assert.ok(indicator > itemStackClose);
});

test("compact mode never renders a custom member image", () => {
  const rendered = treeMemberIcons(true, {
    avatarUrl: "https://images.example/member.png",
    imageClasses: "qa-client-image",
  });
  assert.doesNotMatch(rendered, /tree-person-avatar-image/);
  assert.doesNotMatch(rendered, /client_detailed_mask/);
  assert.doesNotMatch(rendered, /tsv-item-icon-stack/);
});

test("legacy renderer remains compatible and can opt into active statuses", () => {
  const minimal = treeMemberIcons(true, {});
  const complete = treeMemberIcons(true, {
    streaming: true,
    isChannelCommander: true,
    isPrioritySpeaker: true,
  }, { renderStatusItems: true });

  assert.match(minimal, /class="tree-person-icons tsv-server-tree-icon tsv-icon client compact"/);
  assert.match(minimal, /viewBox="0 0 24 24"/);
  assert.match(minimal, /<linearGradient id="ts-client-status-client-normal-\d+"/);
  assert.match(minimal, /<linearGradient id="ts-client-status-client-talking-\d+"/);
  assert.match(minimal, /stop-color:var\(--tsv-client-silent--gradient-start\)/);
  assert.match(minimal, /stop-color:var\(--tsv-client-talking--gradient-start\)/);
  assert.doesNotMatch(minimal, /href="\/ts-icons\.svg#client_(?:normal|talking)"/);
  assert.doesNotMatch(minimal, /ts-server-tree-group-icon/);
  assert.match(complete, /#stream_playing/);
  assert.match(complete, /#channel_commander/);
  assert.match(complete, /#phonetic_available/);
});

test("client icon gradients are inlined with document-unique ids", () => {
  const rendered = treeMemberIcons(true, {}) + treeMemberIcons(false, { needsTalkPower: true });
  const gradientIds = [...rendered.matchAll(/<linearGradient id="([^"]+)"/g)].map(match => match[1]);
  assert.ok(gradientIds.length >= 3);
  assert.equal(new Set(gradientIds).size, gradientIds.length);
  for (const id of gradientIds) {
    assert.match(rendered, new RegExp(`url\\(#${id}\\)`));
  }
  assert.doesNotMatch(
    rendered,
    /href="\/ts-icons\.svg#client_(?:normal|talking|voiceless|detailed_(?:normal|talking|voiceless))"/,
  );
});

test("native member state symbols come from the package resource set", async () => {
  const sprite = await readFile(new URL("../public/ts-icons.svg", import.meta.url), "utf8");
  for (const id of [
    "audio_input_muted_local",
    "away",
    "away_small",
    "channel_commander",
    "phonetic_available",
    "phonetic_unavailable",
    "stream_playing",
    "client_detailed_voiceless",
  ]) {
    assert.match(sprite, new RegExp(`<symbol id="${id}"`));
  }
});

test("client icon states consume native CSS variables instead of fixed gradients", async () => {
  const [sprite, css] = await Promise.all([
    readFile(new URL("../public/ts-icons.svg", import.meta.url), "utf8"),
    readFile(new URL("../public/css/teamspeak.css", import.meta.url), "utf8"),
  ]);
  assert.doesNotMatch(sprite, /--tsv-icon-client-gradient/);
  assert.doesNotMatch(css, /--tsv-icon-client-gradient/);
  assert.match(sprite, /client_detailed_voiceless-gradient/);
  assert.match(css, /@property --tsv-icon-tint/);
  assert.match(css, /\.client\.channel-commander/);
  assert.match(css, /\.client\.whispering/);
  assert.match(css, /\.ts-server-tree-icon\.client\.away/);
});

test("every rendered SVG reference exists in the package sprite", async () => {
  const sprite = await readFile(new URL("../public/ts-icons.svg", import.meta.url), "utf8");
  const symbolIds = new Set(
    [...sprite.matchAll(/<symbol id="([^"]+)"/g)].map(match => match[1]),
  );
  const rendered = [
    treeMemberIcons(true, {
      away: true,
      inputMuted: true,
      location: "CN",
      clientIconUrl: "https://icons.example/client.png",
      serverGroups: [{ id: "1", icon_url: "https://icons.example/group.png" }],
      badges: [{ uuid: "badge", url: "https://icons.example/badge.png" }],
    }, {
      renderStatusItems: true,
      renderExternalStatus: true,
      showClientCountryFlag: true,
    }),
    treeMemberIcons(false, {
      localMuted: true,
      outputMuted: true,
    }),
  ].join("");
  const references = new Set(
    [...rendered.matchAll(/href="\/ts-icons\.svg#([^"]+)"/g)].map(match => match[1]),
  );
  assert.ok(references.size > 0);
  for (const id of references) {
    assert.equal(symbolIds.has(id), true, `missing sprite symbol ${id}`);
  }
});

test("legacy preview export still renders all sample rows", () => {
  const preview = treeStylePreview("compact");
  assert.match(preview, /data-tree-style="compact"/);
  assert.equal((preview.match(/tree-person-name/g) || []).length, 9);
  assert.match(preview, /Off-topic/);
  assert.match(preview, /HedgeH0g2/);
  assert.match(preview, /MMORPG/);
  assert.match(preview, /#channel/);
  assert.match(preview, /#server/);
});

test("renders resolved group icons in a right-side status wrapper", () => {
  const options = {
    serverGroupDetails: [{
      id: "6",
      name: "Server Admin",
      iconUrl: "blob:http://127.0.0.1:2055/group",
    }],
    channelGroupDetails: [{
      id: "5",
      name: "Channel Admin",
      iconUrl: "blob:http://127.0.0.1:2055/channel",
    }],
    renderStatusItems: true,
    renderExternalStatus: true,
  };
  const rendered = treeMemberIcons(false, {
    serverGroups: ["6"],
    channelGroupId: "5",
  }, options);
  assert.match(rendered, /tree-person-status-icons/);
  assert.match(rendered, /blob:http:\/\/127\.0\.0\.1:2055\/group/);
  assert.match(rendered, /blob:http:\/\/127\.0\.0\.1:2055\/channel/);
});
