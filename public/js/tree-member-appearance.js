import { hasPendingTalkPowerRequest } from "./talk-power-notification-model.js";
import { mytsBadgeEntry } from "./myts-badge-catalog.js";
import {
  clientStatusIconMarkup,
  clientStatusIconRootAttributes,
  isClientStatusIcon,
} from "./client-status-icons.js";

const DEFAULT_ICON_SLOTS = 6;

export const TREE_MEMBER_ICON_ORDER = Object.freeze([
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

const ASSET_FALLBACKS = Object.freeze({
  "away": "away",
  "away-small": "away_small",
  "channel-commander": "channel_commander",
  "client": "client_normal",
  "client-detailed-normal": "client_detailed_normal",
  "client-detailed-placeholder": "client_detailed_placeholder",
  "client-detailed-talking": "client_detailed_talking",
  "client-detailed-voiceless": "client_detailed_voiceless",
  "client-talking": "client_talking",
  "client-voiceless": "client_voiceless",
  "input-muted-local": "audio_input_muted_local",
  "microphone-slash": "audio_input_muted",
  "microphone-slash-small": "audio_input_muted",
  "phonetic-available": "phonetic_available",
  "phonetic-unavailable": "phonetic_unavailable",
  "priority-speaker": "phonetic_available",
  "speaker-slash": "audio_output_muted",
  "speaker-slash-small": "audio_output_muted",
  "stream-playing": "stream_playing",
});

const CLIENT_ASSET_CLASSES = Object.freeze({
  "client": "tsv-icon-client-normal",
  "client-talking": "tsv-icon-client-talking",
  "client-voiceless": "tsv-icon-client-voiceless",
  "client-detailed-normal": "tsv-icon-client-detailed-normal tsv-icon-portrait",
  "client-detailed-talking": "tsv-icon-client-detailed-talking tsv-icon-portrait",
  "client-detailed-voiceless": "tsv-icon-client-detailed-voiceless tsv-icon-portrait",
  "client-detailed-placeholder": "tsv-icon-client-detailed-placeholder",
});

function element(name, className = "") {
  return '<svg class="ui-icon ' + className + '" aria-hidden="true"><use href="/ts-icons.svg#' + name + '"></use></svg>';
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  }[character]));
}

function safeImageUrl(value) {
  const url = String(value ?? "").trim();
  if (/[\u0000-\u001f\u007f]/.test(url)) return "";
  if (/^https?:\/\//i.test(url) || /^\/(?!\/)/.test(url) || /^blob:/i.test(url)) return url;
  if (/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(url)) return url;
  return "";
}

function myTeamSpeakAvatarUrl(value) {
  const candidate = String(value ?? "").trim();
  if (!candidate) return "";
  // The server property is "<state>,<url>"; the native client resolves the
  // same value through tsic://avatar/<hash>.
  const match = candidate.match(/https?:\/\/[^,\s"']+/i);
  return match ? match[0] : candidate;
}

function cssBackgroundUrl(value) {
  return encodeURI(value).replace(/[\\'"()]/g, character =>
    "%" + character.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
}

function booleanValue(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  return value === true || value === 1 || value === "1" || value === "true";
}

function firstDefined(...values) {
  return values.find(value => value !== undefined && value !== null);
}

function stringValue(...values) {
  const value = firstDefined(...values);
  return value === undefined ? "" : String(value);
}

function classNameValue(...values) {
  return values
    .flatMap(value => Array.isArray(value) ? value : String(value ?? "").split(/\s+/))
    .map(value => String(value).trim())
    .filter(value => /^[A-Za-z_][A-Za-z0-9_-]*$/.test(value))
    .filter((value, index, classes) => classes.indexOf(value) === index)
    .join(" ");
}

function imageValue(...values) {
  for (const value of values) {
    const imageUrl = safeImageUrl(value);
    if (imageUrl) return imageUrl;
  }
  return "";
}

function assetDescriptor(key, asset, className, titleKey, extras = {}) {
  return {
    key,
    asset,
    symbol: ASSET_FALLBACKS[asset] || asset.replaceAll("-", "_"),
    className: [className, CLIENT_ASSET_CLASSES[asset]].filter(Boolean).join(" "),
    titleKey,
    ...extras,
  };
}

function countryFlag(value) {
  const code = String(value ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return [...code].map(letter => String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65)).join("");
}

function normalizeMember(member, options) {
  const preferences = options || {};
  const properties = member.properties && typeof member.properties === "object" && !Array.isArray(member.properties)
    ? member.properties
    : {};
  const talking = booleanValue(firstDefined(preferences.talking, member.isTalking, member.talking));
  const whispering = booleanValue(firstDefined(preferences.whispering, member.isWhispering, member.whispering));
  return {
    isAway: booleanValue(firstDefined(preferences.away, member.isAway, member.away, properties.away)),
    isChannelCommander: booleanValue(firstDefined(
      preferences.channelCommander,
      member.isChannelCommander,
      member.channelCommander,
      properties.isChannelCommander,
    )),
    isLocalMuted: booleanValue(firstDefined(preferences.localMuted, member.isLocalMuted, member.localMuted, member.isMuted, properties.isMuted)),
    isOutputMuted: booleanValue(firstDefined(preferences.outputMuted, member.isOutputMuted, member.outputMuted, properties.outputMuted)),
    inputMuted: booleanValue(firstDefined(preferences.inputMuted, member.isInputMuted, member.inputMuted, properties.inputMuted)),
    hasInput: booleanValue(firstDefined(preferences.hasInput, member.hasInput, member.inputHardware, properties.inputHardware), true),
    hasOutput: booleanValue(firstDefined(preferences.hasOutput, member.hasOutput, member.outputHardware, properties.outputHardware), true),
    isPrioritySpeaker: booleanValue(firstDefined(
      preferences.prioritySpeaker,
      member.isPrioritySpeaker,
      member.prioritySpeaker,
    )),
    isStreaming: booleanValue(firstDefined(
      preferences.streaming,
      member.isStreaming,
      member.streaming,
    )),
    isTalker: booleanValue(firstDefined(preferences.talker, member.isTalker)),
    isTalking: talking,
    isTalkRequested: hasPendingTalkPowerRequest(firstDefined(
      preferences.talkRequested,
      member.isTalkRequested,
      member.requestingToSpeak,
      member.talkRequest,
    )),
    talkRequestMsg: stringValue(firstDefined(
      preferences.talkRequestMsg,
      member.talkRequestMsg,
      member.requestMessage,
    )),
    isWhispering: whispering,
    needsTalkPower: booleanValue(firstDefined(
      preferences.needsTalkPower,
      member.needsTalkPower,
      member.requiresTalkPower,
    )),
  };
}

function muteIndicator(state, compact) {
  let kind = "";
  let asset = "";
  let titleKey = "";
  if (state.isAway) {
    kind = "away";
    asset = compact ? "away-small" : "away";
    titleKey = "universal.away";
  } else if (state.isLocalMuted) {
    kind = "localMuted";
    asset = "input-muted-local";
    titleKey = "client.status.local_muted";
  } else if (
    (!state.isOutputMuted || state.isWhispering) &&
    (compact ? state.hasOutput || state.isTalking || state.isWhispering : state.hasOutput)
  ) {
    if (!state.inputMuted && state.hasInput) return null;
    kind = "inputMuted";
    asset = compact ? "microphone-slash-small" : "microphone-slash";
  } else {
    kind = "outputMuted";
    asset = compact ? "speaker-slash-small" : "speaker-slash";
  }

  const hardwareMuted =
    (kind === "outputMuted" && (compact ? !state.hasOutput && !state.isTalking : !state.hasOutput)) ||
    (kind === "inputMuted" && !state.hasInput);
  if (kind === "inputMuted") {
    titleKey = hardwareMuted
      ? "client.status.input_disabled"
      : "settings.notifications.self.capture.deactivated";
  } else if (kind === "outputMuted") {
    titleKey = hardwareMuted
      ? "client.status.output_disabled"
      : "client.status.output_muted";
  }

  return assetDescriptor(
    kind,
    asset,
    compact ? "mute-indicator compact" : "mute-indicator",
    titleKey,
    { hardwareMuted },
  );
}

export function treeMemberAvatarUrl(member, preferences = {}) {
  return imageValue(
    preferences.avatarUrl,
    preferences.avatar_url,
    member.avatarUrl,
    member.avatar_url,
    member.flagAvatar,
    member.flag_avatar,
    member.clientAvatar?.url,
    myTeamSpeakAvatarUrl(member.myTeamSpeakAvatar),
    myTeamSpeakAvatarUrl(member.properties?.myteamspeakAvatar),
  );
}

function avatarDescription(state, compact, member, preferences) {
  const icons = [];
  const mute = muteIndicator(state, compact);
  if (compact && mute?.key === "localMuted") {
    // The gateway still receives speech while this listener's mixer is muted.
    icons.push(mute);
  } else if (compact) {
    const primaryAsset = mute?.asset ||
      (state.needsTalkPower ? "client-voiceless" : "client");
    icons.push(assetDescriptor("idle", primaryAsset, "idle-icon"));
    icons.push(assetDescriptor("talking", "client-talking", "talking-icon"));
  } else {
    icons.push(assetDescriptor(
      "idle",
      state.needsTalkPower ? "client-detailed-voiceless" : "client-detailed-normal",
      "portrait-background",
    ));
    icons.push(assetDescriptor("talking", "client-detailed-talking", "talking-icon"));
    if (!booleanValue(preferences.hidePlaceholder)) {
      icons.push(assetDescriptor("placeholder", "client-detailed-placeholder", "portrait-avatar"));
    }
  }

  const classes = [compact ? "compact" : "detailed"];
  if (state.isTalking || state.isWhispering) classes.push("talking");
  if (state.isWhispering) classes.push("whispering");
  if (state.isChannelCommander && booleanValue(
    firstDefined(preferences.showCommanderAsLamp, preferences.show_commander_as_lamp),
    true,
  )) classes.push("channel-commander");
  if (compact) {
    if (state.isAway) classes.push("away");
    if (state.isOutputMuted || !state.hasOutput) classes.push("output-muted");
    if (state.inputMuted || !state.hasInput) classes.push("input-muted");
  } else if (state.isAway) {
    classes.push("muted");
  }
  if (compact && mute?.hardwareMuted) classes.push("hardware-muted");

  const imageClasses = classNameValue(
    preferences.imageClasses,
    member.imageClasses,
    member.image_classes,
  );

  return {
    className: [...classes, compact ? "" : imageClasses].filter(Boolean).join(" "),
    icons,
    muteIndicator: mute,
    maskAsset: compact ? "" : "client-detailed-mask",
    maskSymbol: compact ? "" : "client_detailed_placeholder",
    imageClasses,
    imageUrl: treeMemberAvatarUrl(member, preferences),
  };
}

function activeStatuses(state, preferences) {
  const statuses = [];
  if (state.isTalker) {
    statuses.push(assetDescriptor(
      "talk",
      "phonetic-available",
      "ts-client-voice-granted tsv-action ts-server-tree-group-icon",
      "client.talk_power",
      {
        action: "talkPower",
        group: "active",
        placement: state.isTalking ? "top" : "bottom",
      },
    ));
  } else if (state.isTalkRequested) {
    const windowFocused = booleanValue(firstDefined(preferences.windowFocused, preferences.hasWindowFocus), true);
    statuses.push(assetDescriptor(
      "talk",
      "phonetic-available",
      "ts-client-voice-requested tsv-action ts-server-tree-group-icon" + (windowFocused ? " animate" : ""),
      state.talkRequestMsg
        ? "client.talk_power.request.with_reason"
        : "client.talk_power.request",
      {
        action: "talkPower",
        group: "active",
        placement: state.isTalking ? "top" : "bottom",
        ...(state.talkRequestMsg ? { titleReason: state.talkRequestMsg } : {}),
      },
    ));
  } else if (state.needsTalkPower) {
    statuses.push(assetDescriptor(
      "talk",
      "phonetic-unavailable",
      "ts-client-voice-needed tsv-action ts-server-tree-group-icon",
      "client.talk_power.insufficient",
      {
        action: "talkPower",
        group: "active",
        placement: state.isTalking ? "top" : "bottom",
      },
    ));
  }

  if (state.isStreaming) {
    statuses.push(assetDescriptor(
      "streaming",
      "stream-playing",
      "ts-server-tree-group-icon tsv-action tsv-icon-subtitle-accept",
      "client.info.streaming",
      {
        action: "channelChat",
        group: "active",
        placement: state.isTalking ? "top" : "bottom",
      },
    ));
  }
  if (state.isChannelCommander) {
    statuses.push(assetDescriptor(
      "commander",
      "channel-commander",
      "channel-commander ts-server-tree-group-icon",
      "client.info.channel_commander.title",
      {
        group: "active",
        placement: state.isTalking ? "top" : "bottom",
      },
    ));
  }
  if (state.isPrioritySpeaker) {
    statuses.push(assetDescriptor(
      "priority",
      "priority-speaker",
      "ts-server-tree-group-icon",
      "client.info.priority_speaker.title",
      {
        group: "active",
        placement: state.isTalking ? "top" : "bottom",
      },
    ));
  }
  return statuses;
}

function visualServerGroups(member, preferences) {
  const groups = firstDefined(
    preferences.serverGroupDetails,
    preferences.serverGroups,
    member.serverGroupDetails,
    member.serverGroups,
  ) || [];
  return (Array.isArray(groups) ? groups : [])
    .filter(group => group && typeof group === "object")
    .map((group, index) => ({
      id: stringValue(group.id, group.sgid, index),
      name: stringValue(group.name),
      image: imageValue(group.iconUrl, group.icon_url, group.image),
      nameMode: Number(firstDefined(group.nameMode, group.name_mode, 0)) || 0,
    }))
    .filter(group => group.image);
}

function visualBadges(member, preferences) {
  const badges = firstDefined(
    preferences.badges,
    member.badges,
    member.badgesPrivate,
    member.badges_private,
    member.signedBadges,
    member.signed_badges,
  ) || [];
  return (Array.isArray(badges) ? badges : []).map((badge, index) => {
    if (typeof badge === "string") {
      // The TS3 client_badges field starts with a permission-cache marker; only
      // entries that resolve to a browser-loadable image are real badges.
      if (/^overwolf=\d+(?::badges=.*)?$/i.test(badge)) return null;
      const catalog = mytsBadgeEntry(badge);
      const image = imageValue(badge, catalog?.svgUrl);
      return {
        id: catalog?.uuid ?? `badge-${index}`,
        image,
        text: catalog?.description ?? catalog?.name ?? "",
        descriptionKey: "client.info.badge",
        title: catalog?.description ?? catalog?.name ?? "",
      };
    }
    const catalog = mytsBadgeEntry(badge?.uuid ?? badge?.id);
    return {
      id: stringValue(badge?.uuid, badge?.id, `badge-${index}`),
      image: imageValue(
        badge?.url,
        badge?.image,
        badge?.iconUrl,
        badge?.icon_url,
        catalog?.svgUrl,
      ),
      text: stringValue(
        badge?.description,
        badge?.text,
        badge?.label,
        catalog?.description,
        catalog?.name,
      ),
      descriptionKey: "client.info.badge",
    };
  }).filter(badge => badge && badge.image);
}

function visualStatuses(member, preferences) {
  const statuses = [];
  const clientIcon = imageValue(
    preferences.clientIconUrl,
    member.clientIconUrl,
    member.icon_url,
    member.clientIcon?.url,
  );
  if (clientIcon) {
    statuses.push({
      key: "clientIcon",
      group: "groups",
      className: "ts-server-tree-group-icon client-icon floaty",
      image: clientIcon,
      titleKey: "client.info.icon",
      title: stringValue(member.clientIcon?.description, member.clientIconDescription),
    });
  }

  const serverGroups = visualServerGroups(member, preferences);
  const channelGroup = firstDefined(
    preferences.channelGroup,
    preferences.channelGroupDetails?.[0],
    member.channelGroup,
    member.channelGroupDetails?.[0],
  );
  const channelGroupImage = imageValue(
    preferences.channelGroupIconUrl,
    channelGroup?.iconUrl,
    channelGroup?.icon_url,
    channelGroup?.image,
  );
  const badges = visualBadges(member, preferences);
  const showBadges = booleanValue(
    firstDefined(preferences.showServerBadges, preferences.show_server_badges, member.showServerBadges),
    true,
  );
  const configuredSlots = Number(firstDefined(
    preferences.maxIconSlots,
    preferences.tree_max_icon_slots,
    member.treeMaxIconSlots,
  ));
  const maxIconSlots = Number.isFinite(configuredSlots) ? Math.max(0, configuredSlots) : DEFAULT_ICON_SLOTS;
  let availableServerGroupSlots = maxIconSlots - (showBadges ? badges.length : 0) -
    (clientIcon ? 1 : 0) - (channelGroupImage ? 1 : 0);
  availableServerGroupSlots = Math.max(0, availableServerGroupSlots);
  const visibleServerGroups = serverGroups.slice(0, availableServerGroupSlots);
  const extraServerGroups = Math.max(0, serverGroups.length - visibleServerGroups.length);
  const hasGroupVisual = Boolean(clientIcon || serverGroups.length || channelGroupImage);

  for (const group of visibleServerGroups) {
    statuses.push({
      key: "serverGroups",
      id: group.id,
      group: "groups",
      className: "ts-server-tree-group-icon server-group-icon floaty",
      image: group.image,
      title: group.name,
    });
  }
  if (channelGroupImage) {
    statuses.push({
      key: "channelGroup",
      group: "groups",
      className: "ts-server-tree-group-icon channel-group-icon floaty",
      image: channelGroupImage,
      title: stringValue(channelGroup?.name),
    });
  }
  if (hasGroupVisual && extraServerGroups > 0) {
    statuses.push({
      key: "extraServerGroups",
      group: "groups",
      className: "server-group-icon extra",
      text: "+" + extraServerGroups,
    });
  }
  if (showBadges) {
    for (const badge of badges) {
      statuses.push({
        key: "badges",
        id: badge.id,
        group: "badges",
        className: "ts-server-tree-group-icon server-group-icon floaty",
        image: badge.image,
        text: badge.image ? "" : badge.text,
        title: badge.descriptionKey === "client.info.badge" ? badge.text : "",
      });
    }
  }

  const country = stringValue(preferences.country, member.country, member.location).toUpperCase();
  const showCountryFlag = booleanValue(
    firstDefined(preferences.showClientCountryFlag, preferences.show_client_country_flag, member.showClientCountryFlag),
    false,
  );
  const countryImage = imageValue(
    preferences.countryFlagUrl,
    member.countryFlagUrl,
    member.flagUrl,
  );
  const countryFlagText = countryFlag(country);
  if (showCountryFlag && (countryImage || countryFlagText)) {
    statuses.push({
      key: "country",
      group: "country",
      className: "ts-server-tree-group-icon client-icon floaty",
      image: countryImage,
      text: countryImage ? "" : countryFlagText,
      title: stringValue(preferences.countryName, member.countryName, country),
    });
  }
  return statuses;
}

export function describeTreeMemberIcons(compact, memberValue, options = {}) {
  const member = memberValue || {};
  const preferences = options || {};
  const state = normalizeMember(member, preferences);
  const avatar = avatarDescription(state, compact, member, preferences);
  const statuses = [...activeStatuses(state, preferences), ...visualStatuses(member, preferences)];
  return {
    type: "teamSpeakTreeMemberAppearance",
    version: 1,
    compact,
    flags: state,
    avatar,
    statuses,
    order: TREE_MEMBER_ICON_ORDER,
  };
}

function renderIconDescriptor(icon) {
  const titleAttribute = icon.title
    ? ' title="' + escapeHtml(icon.title) + '"'
    : "";
  const titleKeyAttribute = icon.titleKey
    ? ' data-title-copy="' + escapeHtml(icon.titleKey) + '"'
    : "";
  const titleReasonAttribute = icon.titleReason
    ? ' data-title-reason="' + escapeHtml(icon.titleReason) + '"'
    : "";
  const groupKeyAttribute = icon.key
    ? ' data-tree-icon-key="' + escapeHtml(icon.key) + '"'
    : "";
  if (icon.image) {
    return '<span class="ui-icon ' + escapeHtml(icon.className) +
      '" style="background-image:url(&quot;' + escapeHtml(cssBackgroundUrl(icon.image)) +
      '&quot;)" aria-hidden="true"' + titleAttribute + titleKeyAttribute + titleReasonAttribute +
      groupKeyAttribute + "></span>";
  }
  if (icon.text) {
    return '<span class="' + escapeHtml(icon.className) + '" aria-hidden="true"' +
      titleAttribute + titleKeyAttribute + titleReasonAttribute + groupKeyAttribute + ">" +
      escapeHtml(icon.text) + "</span>";
  }
  const rootAttributes = clientStatusIconRootAttributes(icon.symbol);
  const viewBoxAttribute = rootAttributes
    ? ' viewBox="' + escapeHtml(rootAttributes.viewBox) + '"'
    : "";
  const styleAttribute = rootAttributes?.style
    ? ' style="' + escapeHtml(rootAttributes.style) + '"'
    : "";
  const content = isClientStatusIcon(icon.symbol)
    ? clientStatusIconMarkup(icon.symbol)
    : '<use href="/ts-icons.svg#' + escapeHtml(icon.symbol) + '"></use>';
  return '<svg class="ui-icon ' + escapeHtml(icon.className) +
    '" aria-hidden="true"' + viewBoxAttribute + styleAttribute +
    titleAttribute + titleKeyAttribute + titleReasonAttribute +
    groupKeyAttribute + ">" + content + "</svg>";
}

function renderDetailedAvatar(description) {
  const avatar = description.avatar;
  const placeholder = avatar.icons.find(icon => icon.key === "placeholder");
  const image = avatar.imageUrl
    ? '<img class="tree-person-avatar-image" src="' +
      escapeHtml(avatar.imageUrl) +
      '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">'
    : "";
  if (!image && !placeholder) return "";
  return '<span class="tsv-magnify tsv-scale tsv-avatar tree-person-avatar" ' +
    'style="-webkit-mask:url(&quot;/images/icons/client_detailed_mask.svg&quot;);' +
    '-webkit-mask-position:center;-webkit-mask-repeat:no-repeat" aria-hidden="true">' +
    (placeholder ? renderIconDescriptor(placeholder) : "") +
    image +
    "</span>";
}

export function treeMemberIcons(compact, member, options = {}) {
  const description = describeTreeMemberIcons(compact, member, options);
  if (!compact) {
    const baseIcons = description.avatar.icons
      .filter(icon => icon.key !== "placeholder")
      .map(renderIconDescriptor)
      .join("");
    const statuses = options.renderStatusItems
      ? (options.renderExternalStatus === true
        ? description.statuses
        : description.statuses.filter(status => status.group === "active"))
      : [];
    const inlineStatuses = statuses.filter(status => status.group !== "groups" && status.group !== "badges");
    const rightStatuses = statuses.filter(status => status.group === "groups" || status.group === "badges");
    const statusIcons = inlineStatuses.map(renderIconDescriptor).join("");
    const rightStatusIcons = rightStatuses
      .map(status => renderIconDescriptor({ ...status, className: status.className + " tree-person-status-icon" }))
      .join("");
    const muteIndicator = description.avatar.muteIndicator
      ? renderIconDescriptor({
        ...description.avatar.muteIndicator,
        className: "tree-person-state " + description.avatar.muteIndicator.className,
      })
      : "";
    const icons = '<span class="tree-person-icons tsv-icon tsv-icon-stack tsv-server-tree-icon ' +
      'tsv-icon-large client ' + description.avatar.className +
      '" aria-hidden="true">' +
      '<span class="tsv-icon tsv-item-icon-stack ' +
      escapeHtml(description.avatar.imageClasses) + '">' +
      baseIcons +
      renderDetailedAvatar(description) +
      "</span>" +
      statusIcons +
      muteIndicator +
      "</span>";
    return rightStatusIcons
      ? icons + '<span class="tree-person-status-icons" aria-hidden="true">' + rightStatusIcons + "</span>"
      : icons;
  }

  let icons = description.avatar.icons.map(renderIconDescriptor).join("");
  if (options.renderStatusItems) {
    const renderExternal = options.renderExternalStatus === true;
    const statuses = renderExternal
      ? description.statuses
      : description.statuses.filter(status => status.group === "active");
    icons += statuses.map(renderIconDescriptor).join("");
  }
  return '<span class="tree-person-icons tsv-server-tree-icon tsv-icon client ' +
    description.avatar.className + '" aria-hidden="true">' +
    icons + "</span>";
}

export function treeStylePreview(mode) {
  const compact = mode === "compact";
  const channels = [
    { name: "Off-topic", banner: "/images/raster/serverprov.png" },
    { name: "Off-topic", password: true },
    { name: "MMORPG" },
  ];
  const participants = [
    {
      name: "TimSpeak",
      country: "DE",
      countryFlagUrl: "/images/countries/DE.svg",
      showClientCountryFlag: true,
      serverGroupDetails: [{ id: "300", name: "Dummy group", iconUrl: "/icons/group_300.svg" }],
      channel: 2,
    },
    {
      name: "HedgeH0g2",
      country: "US",
      countryFlagUrl: "/images/countries/US.svg",
      showClientCountryFlag: true,
      serverGroupDetails: [{ id: "100", name: "Dummy group", iconUrl: "/icons/group_100.svg" }],
      channel: 0,
    },
    {
      name: "Skittle Mine",
      country: "US",
      countryFlagUrl: "/images/countries/US.svg",
      showClientCountryFlag: true,
      serverGroupDetails: [{ id: "100", name: "Dummy group", iconUrl: "/icons/group_100.svg" }],
      channel: 1,
    },
    {
      name: "Roller Turtle",
      country: "US",
      countryFlagUrl: "/images/countries/US.svg",
      showClientCountryFlag: true,
      serverGroupDetails: [{ id: "600", name: "Dummy group", iconUrl: "/icons/group_600.svg" }],
      channel: 0,
    },
    {
      name: "Alley Frogten",
      country: "GB",
      countryFlagUrl: "/images/countries/GB.svg",
      showClientCountryFlag: true,
      serverGroupDetails: [{ id: "600", name: "Dummy group", iconUrl: "/icons/group_600.svg" }],
      channel: 2,
    },
    {
      name: "Sand Whiskers",
      country: "GB",
      countryFlagUrl: "/images/countries/GB.svg",
      showClientCountryFlag: true,
      channel: 1,
    },
    {
      name: "X-Dew",
      country: "FR",
      countryFlagUrl: "/images/countries/FR.svg",
      showClientCountryFlag: true,
      inputMuted: true,
      channel: 0,
    },
    {
      name: "Rosie Bird",
      country: "MN",
      countryFlagUrl: "/images/countries/MN.svg",
      showClientCountryFlag: true,
      channel: 2,
    },
    {
      name: "Dez North",
      country: "DE",
      countryFlagUrl: "/images/countries/DE.svg",
      showClientCountryFlag: true,
      channel: 1,
    },
  ];
  const channelMarkup = channels.map((channel, index) => {
    const clients = participants.filter(participant => participant.channel === index);
    return '<span class="tree-preview-channel' + (channel.password ? " password" : "") + '">' +
      '<span class="tree-preview-channel-head">' +
        element(channel.password ? "channel_locked" : "channel", "tree-preview-channel-icon") +
        (channel.banner
          ? '<img class="tree-preview-channel-banner" src="' + escapeHtml(channel.banner) + '" alt="">'
          : "") +
        '<span class="tree-preview-channel-name">' + escapeHtml(channel.name) + "</span>" +
      "</span>" +
      (clients.map(person =>
        '<span class="tree-person' + (person.inputMuted ? " input-muted" : "") + '">' +
        treeMemberIcons(compact, person, {
          renderStatusItems: true,
          renderExternalStatus: true,
          showServerBadges: true,
          showClientCountryFlag: true,
        }) +
        '<span class="tree-person-name">' + escapeHtml(person.name) + "</span></span>"
      ).join("")) +
      "</span>";
  }).join("");
  return '<span class="settings-tree-preview" data-tree-style="' + mode + '" aria-hidden="true">' +
    '<span class="tree-preview-server">' + element("server") + 'TeamSpeak Server</span>' +
    channelMarkup + "</span>";
}
