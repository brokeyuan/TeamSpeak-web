const THEME_VERSION = 1;
const THEME_DARK = "dark";
const THEME_LIGHT = "light";

const THEMES = Object.freeze([THEME_DARK, THEME_LIGHT]);

const WINDOW_SCALE = Object.freeze({
  SMALL: 0,
  MEDIUM: 1,
  LARGE: 2,
});

const DISPLAY_SIZE = Object.freeze({
  SMALL: "small",
  MEDIUM: "medium",
  LARGE: "large",
});

const SIDEBAR_ICON_VIEW_MODE = Object.freeze({
  SMALL: 0,
  LARGE: 1,
  LARGE_WHEN_COLLAPSED: 4,
});

const DISPLAY_SIZE_PREVIEW_SCALE = 0.7;

const DISPLAY_SIZE_GEOMETRY = Object.freeze({
  [DISPLAY_SIZE.SMALL]: Object.freeze({
    row: 24,
    icon: 20,
    radius: 3,
    padV: 8,
    padH: 16,
  }),
  [DISPLAY_SIZE.MEDIUM]: Object.freeze({
    row: 26,
    icon: 22,
    radius: 4,
    padV: 10,
    padH: 20,
  }),
  [DISPLAY_SIZE.LARGE]: Object.freeze({
    row: 30,
    icon: 24,
    radius: 5,
    padV: 12,
    padH: 22,
  }),
});

const WINDOW_SCALE_TO_DISPLAY_SIZE = Object.freeze({
  [WINDOW_SCALE.SMALL]: DISPLAY_SIZE.SMALL,
  [WINDOW_SCALE.MEDIUM]: DISPLAY_SIZE.MEDIUM,
  [WINDOW_SCALE.LARGE]: DISPLAY_SIZE.LARGE,
});

const DISPLAY_SIZE_TO_WINDOW_SCALE = Object.freeze({
  [DISPLAY_SIZE.SMALL]: WINDOW_SCALE.SMALL,
  [DISPLAY_SIZE.MEDIUM]: WINDOW_SCALE.MEDIUM,
  [DISPLAY_SIZE.LARGE]: WINDOW_SCALE.LARGE,
});

const SIDEBAR_ICON_VIEW_MODE_META = Object.freeze({
  [SIDEBAR_ICON_VIEW_MODE.SMALL]: Object.freeze({
    key: "small",
    icon: "DelayLow",
  }),
  [SIDEBAR_ICON_VIEW_MODE.LARGE]: Object.freeze({
    key: "large",
    icon: "DelayMedium",
  }),
  [SIDEBAR_ICON_VIEW_MODE.LARGE_WHEN_COLLAPSED]: Object.freeze({
    key: "largeWhenCollapsed",
    icon: "DelayHigh",
  }),
});

const INSTALLED_LANGUAGES = Object.freeze([
  Object.freeze({ code: "de", tag: "de", country: "DE" }),
  Object.freeze({ code: "en", tag: "en", country: "US" }),
  Object.freeze({ code: "es", tag: "es", country: "ES" }),
  Object.freeze({ code: "es_MX", tag: "es-MX", country: "MX" }),
  Object.freeze({ code: "fr", tag: "fr", country: "FR" }),
  Object.freeze({ code: "pl", tag: "pl", country: "PL" }),
  Object.freeze({ code: "pt_BR", tag: "pt-BR", country: "BR" }),
  Object.freeze({ code: "ru", tag: "ru", country: "RU" }),
  Object.freeze({ code: "zh_Hans", tag: "zh-Hans", country: "CN" }),
]);

const LANGUAGE_COUNTRY_MAP = Object.freeze(
  Object.fromEntries(INSTALLED_LANGUAGES.map(({ code, country }) => [code, country])),
);

const LANGUAGE_BY_NORMALIZED_TAG = new Map(
  INSTALLED_LANGUAGES.map((language) => [
    normalizeLanguageTag(language.tag),
    language.code,
  ]),
);

const DEFAULT_APPEARANCE = Object.freeze({
  currentTheme: THEME_DARK,
  defaultThemeVersion: THEME_VERSION,
  windowScale: WINDOW_SCALE.MEDIUM,
  displaySize: DISPLAY_SIZE.MEDIUM,
  sidebarIconViewMode: SIDEBAR_ICON_VIEW_MODE.LARGE_WHEN_COLLAPSED,
  language: "en",
  languageTag: "en",
  languageCountry: "US",
  userStyleEnabled: false,
  userStyleId: null,
});

const NATIVE_APPEARANCE_DEFAULTS = Object.freeze({
  tree_compact: false,
  chat_compact: false,
  chat_input_toolbar_visibility: "always-visible",
  chat_mermaid_autoload_mode: "only-simple",
  chat_show_system_messages: true,
  show_offline_contacts: true,
  group_offline_contacts: true,
  sort_contacts_alphabetically: true,
  show_server_badges: true,
  show_client_country_flag: false,
  should_highlight_contacts: true,
  show_servertree_channel_banners: true,
  show_servertree_channel_background: true,
  show_clients_before_channels: true,
  show_activity_categories: true,
  sidebar_overlay_show_all: false,
  sidebar_icon_view_mode: SIDEBAR_ICON_VIEW_MODE.LARGE_WHEN_COLLAPSED,
  tree_max_icon_slots: 6,
  group_contact_invites: false,
  show_idle_time_history: true,
  show_permission_descriptions: true,
  show_permission_types: true,
  filter_unassigned_permissions: false,
  transparent_header: false,
  show_commander_as_lamp: true,
  show_header_logo: true,
  user_style: null,
  font_override_family: null,
  font_override_size_title: null,
  font_override_size_title_small: null,
  font_override_size_subtitle_large: null,
  font_override_size_large: null,
  font_override_size: null,
  font_override_size_content: null,
  font_override_size_small: null,
  font_override_size_minimal: null,
  font_override_weight_light: null,
  font_override_weight_semilight: null,
  font_override_weight_normal: null,
  font_override_weight_semibold: null,
  font_override_weight_bold: null,
  dev_virtual_list_scrolling_mode_async: false,
});

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function parseInteger(value) {
  if (typeof value === "number") {
    return Number.isInteger(value) ? value : null;
  }

  if (typeof value === "string" && /^[-+]?\d+$/.test(value.trim())) {
    return Number.parseInt(value, 10);
  }

  return null;
}

function normalizeBoolean(value, fallback = false) {
  if (typeof value === "boolean") {
    return value;
  }

  if (value === 0 || value === 1) {
    return value === 1;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") {
      return true;
    }
    if (normalized === "false" || normalized === "0") {
      return false;
    }
  }

  return fallback;
}

function normalizeTheme(value) {
  if (typeof value !== "string") {
    return THEME_DARK;
  }

  const theme = value.trim().toLowerCase();
  return THEMES.includes(theme) ? theme : THEME_DARK;
}

function normalizeWindowScale(value, fallback = WINDOW_SCALE.MEDIUM) {
  const scale = parseInteger(value);
  if (Object.values(WINDOW_SCALE).includes(scale)) {
    return scale;
  }

  const displaySize = typeof value === "string"
    ? value.trim().toLowerCase()
    : value;
  if (Object.hasOwn(DISPLAY_SIZE_TO_WINDOW_SCALE, displaySize)) {
    return DISPLAY_SIZE_TO_WINDOW_SCALE[displaySize];
  }

  return Object.values(WINDOW_SCALE).includes(fallback)
    ? fallback
    : WINDOW_SCALE.MEDIUM;
}

function normalizeDisplaySize(value, fallback = DISPLAY_SIZE.MEDIUM) {
  if (typeof value === "string") {
    const displaySize = value.trim().toLowerCase();
    if (Object.hasOwn(DISPLAY_SIZE_TO_WINDOW_SCALE, displaySize)) {
      return displaySize;
    }
  }

  const scale = parseInteger(value);
  if (Object.hasOwn(WINDOW_SCALE_TO_DISPLAY_SIZE, scale)) {
    return WINDOW_SCALE_TO_DISPLAY_SIZE[scale];
  }

  if (typeof fallback === "string") {
    const normalizedFallback = fallback.trim().toLowerCase();
    if (Object.hasOwn(DISPLAY_SIZE_TO_WINDOW_SCALE, normalizedFallback)) {
      return normalizedFallback;
    }
  }

  return DISPLAY_SIZE.MEDIUM;
}

function windowScaleToDisplaySize(value) {
  return WINDOW_SCALE_TO_DISPLAY_SIZE[normalizeWindowScale(value)];
}

function displaySizeToWindowScale(value) {
  return DISPLAY_SIZE_TO_WINDOW_SCALE[normalizeDisplaySize(value)];
}

function getDisplaySizeGeometry(value) {
  return DISPLAY_SIZE_GEOMETRY[normalizeDisplaySize(value)];
}

function getDisplaySizePreview(value) {
  const geometry = getDisplaySizeGeometry(value);
  return Object.freeze({
    row: geometry.row * DISPLAY_SIZE_PREVIEW_SCALE,
    icon: geometry.icon * DISPLAY_SIZE_PREVIEW_SCALE,
    radius: geometry.radius * DISPLAY_SIZE_PREVIEW_SCALE,
    padV: geometry.padV * DISPLAY_SIZE_PREVIEW_SCALE,
    padH: geometry.padH * DISPLAY_SIZE_PREVIEW_SCALE,
  });
}

function normalizeSidebarIconViewMode(value) {
  const mode = parseInteger(value);
  return Object.hasOwn(SIDEBAR_ICON_VIEW_MODE_META, mode)
    ? mode
    : SIDEBAR_ICON_VIEW_MODE.LARGE_WHEN_COLLAPSED;
}

function getSidebarIconViewModeMeta(value) {
  return SIDEBAR_ICON_VIEW_MODE_META[normalizeSidebarIconViewMode(value)];
}

function normalizeLanguageTag(value) {
  if (typeof value !== "string") {
    return "";
  }

  const [language = "", ...parts] = value
    .trim()
    .replaceAll("_", "-")
    .split("-")
    .filter(Boolean);

  const normalizedLanguage = language.toLowerCase();
  const normalizedParts = parts.map((part) => {
    if (/^[a-z]{2}$/i.test(part)) {
      return part.toUpperCase();
    }

    return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
  });

  return [normalizedLanguage, ...normalizedParts].filter(Boolean).join("-");
}

function normalizeLanguage(value, fallback = "en") {
  const normalizedFallback = typeof fallback === "string"
    ? languageAlias(normalizeLanguageTag(fallback))
    : "";
  const fallbackLanguage = LANGUAGE_BY_NORMALIZED_TAG.has(normalizedFallback)
    ? LANGUAGE_BY_NORMALIZED_TAG.get(normalizedFallback)
    : "en";

  if (typeof value !== "string" || value.trim() === "") {
    return fallbackLanguage;
  }

  const normalizedTag = normalizeLanguageTag(value);
  const alias = languageAlias(normalizedTag);
  if (LANGUAGE_BY_NORMALIZED_TAG.has(alias)) {
    return LANGUAGE_BY_NORMALIZED_TAG.get(alias);
  }

  return fallbackLanguage;
}

function languageWillChange(selectedLanguage, browserLanguage) {
  const browserTag = String(browserLanguage ?? "").replace("_", "-");
  const selectedTag = String(selectedLanguage ?? "").replace("_", "-");
  return Boolean(selectedTag) && !browserTag.startsWith(selectedTag);
}

function languageRequiresRestartDialog(selectedLanguage, browserLanguage) {
  const browserTag = String(browserLanguage ?? "");
  const selectedTag = String(selectedLanguage ?? "");
  return Boolean(selectedTag) && !browserTag.startsWith(selectedTag);
}

function languageAlias(tag) {
  if (!tag) {
    return "";
  }

  const [language] = tag.split("-");
  if (language === "en") {
    return "en";
  }

  if (
    language === "zh" &&
    (tag === "zh" ||
      tag === "zh-CN" ||
      tag === "zh-SG" ||
      tag === "zh-Hans" ||
      tag.startsWith("zh-Hans-"))
  ) {
    return "zh-Hans";
  }

  return tag;
}

function getLanguageOption(value, fallback = "en") {
  const code = normalizeLanguage(value, fallback);
  return INSTALLED_LANGUAGES.find((language) => language.code === code) ?? null;
}

function countryForLanguage(value, fallback = "en") {
  return getLanguageOption(value, fallback)?.country ?? "US";
}

function normalizeUserStyle(value) {
  if (typeof value === "string") {
    const styleId = value.trim();
    return {
      enabled: styleId.length > 0,
      styleId: styleId.length > 0 ? styleId : null,
    };
  }

  if (typeof value === "boolean") {
    return {
      enabled: false,
      styleId: null,
    };
  }

  if (!isRecord(value)) {
    return {
      enabled: false,
      styleId: null,
    };
  }

  if (
    typeof value.extensionIdentifier === "string" &&
    typeof value.name === "string" &&
    value.extensionIdentifier.trim() !== "" &&
    value.name.trim() !== ""
  ) {
    return {
      enabled: value.enabled !== false,
      styleId: value.extensionIdentifier.trim() + "//" + value.name.trim(),
    };
  }

  const styleIdValue = firstDefined(
    value.styleId,
    value.identifier,
    value.id,
    value.name,
  );
  const styleId = typeof styleIdValue === "string" && styleIdValue.trim() !== ""
    ? styleIdValue.trim()
    : null;
  const enabled = typeof value.enabled === "boolean"
    ? value.enabled
    : styleId !== null;

  return {
    enabled: enabled && styleId !== null,
    styleId,
  };
}

function normalizeTreeStyle(value, fallback = "detailed") {
  if (typeof value === "boolean") {
    return value ? "compact" : "detailed";
  }
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return normalized === "compact" || normalized === "detailed"
    ? normalized
    : fallback;
}

function normalizeChatStyle(value, fallback = "detailed") {
  return normalizeTreeStyle(value, fallback);
}

function normalizeToolbarVisibility(value, fallback = "always-visible") {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase().replaceAll("_", "-");
    if (normalized === "inactive" || normalized === "dynamic" || normalized === "always-visible") {
      return normalized;
    }
    return "dynamic";
  }
  return value == null ? fallback : "dynamic";
}

function toolbarVisibilityToNative(value) {
  return normalizeToolbarVisibility(value);
}

function normalizeMermaidAutoload(value, fallback = "only-simple") {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase().replaceAll("_", "-");
    if (normalized === "never" || normalized === "only-simple" || normalized === "simple") {
      return normalized === "never" ? "never" : "only-simple";
    }
  }
  return fallback;
}

function mermaidAutoloadToNative(value) {
  return normalizeMermaidAutoload(value);
}

function sourceBoolean(source, nativeKey, ...legacyKeys) {
  const nativeValue = isRecord(source) && Object.hasOwn(source, nativeKey)
    ? source[nativeKey]
    : undefined;
  return firstDefined(nativeValue, ...legacyKeys.map(key => source?.[key]));
}

const NATIVE_APPEARANCE_UPDATES = Object.freeze({
  treeStyle: ["tree_compact", value => normalizeTreeStyle(value) === "compact"],
  tree_compact: ["tree_compact", value => normalizeBoolean(value)],
  chatStyle: ["chat_compact", value => normalizeChatStyle(value) === "compact"],
  chat_compact: ["chat_compact", value => normalizeBoolean(value)],
  chatToolbarVisibility: ["chat_input_toolbar_visibility", toolbarVisibilityToNative],
  chat_input_toolbar_visibility: ["chat_input_toolbar_visibility", toolbarVisibilityToNative],
  "settings.chat.text_edit.toolbar_visibility": ["chat_input_toolbar_visibility", toolbarVisibilityToNative],
  chatMermaidAutoload: ["chat_mermaid_autoload_mode", mermaidAutoloadToNative],
  chat_mermaid_autoload_mode: ["chat_mermaid_autoload_mode", mermaidAutoloadToNative],
  "settings.chat.text_edit.mermaid_autoload": ["chat_mermaid_autoload_mode", mermaidAutoloadToNative],
  chatShowSystemMessages: ["chat_show_system_messages", value => normalizeBoolean(value, true)],
  chat_show_system_messages: ["chat_show_system_messages", value => normalizeBoolean(value, true)],
  chatShowOfflineContacts: ["show_offline_contacts", value => normalizeBoolean(value, true)],
  "settings.chat.contacts.show_offline": ["show_offline_contacts", value => normalizeBoolean(value, true)],
  chatGroupOfflineContacts: ["group_offline_contacts", value => normalizeBoolean(value, true)],
  "settings.chat.contacts.group_offline": ["group_offline_contacts", value => normalizeBoolean(value, true)],
  chatContactAlphabetical: ["sort_contacts_alphabetically", value => normalizeBoolean(value, true)],
  "settings.chat.contacts.sort": ["sort_contacts_alphabetically", value => normalizeBoolean(value, true)],
  showUserBadges: ["show_server_badges", value => normalizeBoolean(value, true)],
  "settings.appearance.server.show.badges": ["show_server_badges", value => normalizeBoolean(value, true)],
  showCountryFlags: ["show_client_country_flag", value => normalizeBoolean(value, false)],
  "settings.appearance.server.show.flags": ["show_client_country_flag", value => normalizeBoolean(value, false)],
  highlightContacts: ["should_highlight_contacts", value => normalizeBoolean(value, true)],
  "settings.appearance.server.show.contact_highlight": ["should_highlight_contacts", value => normalizeBoolean(value, true)],
  showChannelBanners: ["show_servertree_channel_banners", value => normalizeBoolean(value, true)],
  "settings.appearance.server.show.channel.banner": ["show_servertree_channel_banners", value => normalizeBoolean(value, true)],
  channelBackground: ["show_servertree_channel_background", value => normalizeBoolean(value, true)],
  "settings.appearance.server.show.channel.bg": ["show_servertree_channel_background", value => normalizeBoolean(value, true)],
  clientsBeforeChannels: ["show_clients_before_channels", value => normalizeBoolean(value, true)],
  "settings.appearance.server.show.clients_before_channels": ["show_clients_before_channels", value => normalizeBoolean(value, true)],
  showCommanderAsLamp: ["show_commander_as_lamp", value => normalizeBoolean(value, true)],
  "settings.appearance.server.show.channel.commander": ["show_commander_as_lamp", value => normalizeBoolean(value, true)],
  sidebarIconViewMode: ["sidebar_icon_view_mode", normalizeSidebarIconViewMode],
  "appearance.sidebar_icon_view_mode": ["sidebar_icon_view_mode", normalizeSidebarIconViewMode],
  userStyleId: ["user_style", value => normalizeUserStyle(value).styleId],
  userStyleEnabled: ["user_style", value => normalizeBoolean(value, false) ? undefined : null],
  user_style: ["user_style", value => normalizeUserStyle(value).enabled ? normalizeUserStyle(value).styleId : null],
});

function updateNativeAppearanceSettings(input, updates = {}) {
  const appearance = {
    ...NATIVE_APPEARANCE_DEFAULTS,
    ...(isRecord(input) ? input : {}),
  };

  for (const [updateKey, value] of Object.entries(updates)) {
    const definition = NATIVE_APPEARANCE_UPDATES[updateKey];
    if (!definition) {
      continue;
    }
    const [nativeKey, normalize] = definition;
    const normalized = normalize(value);
    if (normalized !== undefined) {
      appearance[nativeKey] = normalized;
    }
  }

  return appearance;
}

function migrateAppearanceSettings(input = {}) {
  const source = isRecord(input) ? input : {};
  const appearance = isRecord(source.appearance) ? source.appearance : {};
  const windowLayout = isRecord(source.windowLayout)
    ? source.windowLayout
    : isRecord(source.window_layout)
      ? source.window_layout
      : {};

  const themeCandidates = [
    source.current_theme,
    source.currentTheme,
    source.tsweb_theme,
    source.tswebTheme,
    source.theme,
  ];
  const currentTheme = themeCandidates
    .filter((value) => typeof value === "string")
    .map((value) => value.trim().toLowerCase())
    .find((value) => THEMES.includes(value)) ?? THEME_DARK;

  const nativeScale = parseInteger(windowLayout.scale);
  const hasNativeScale = Object.values(WINDOW_SCALE).includes(nativeScale);
  const legacyScaleSource = firstDefined(
    source.displaySize,
    source.display_size,
  );
  const windowScale = hasNativeScale
    ? nativeScale
    : normalizeWindowScale(legacyScaleSource);
  const displaySize = hasNativeScale
    ? windowScaleToDisplaySize(windowScale)
    : normalizeDisplaySize(legacyScaleSource, windowScaleToDisplaySize(windowScale));

  const sidebarIconViewMode = normalizeSidebarIconViewMode(
    firstDefined(
      appearance.sidebar_icon_view_mode,
      source.sidebarIconViewMode,
      source.sidebar_icon_view_mode,
    ),
  );

  const language = normalizeLanguage(
    firstDefined(
      source.applicationLanguage,
      source.application_language,
      source["application.language"],
      appearance.language,
      source.language,
    ),
  );
  const languageOption = getLanguageOption(language);

  const userStyleSource = firstDefined(
    appearance.user_style,
    source.userStyle,
    source.user_style,
  );
  const explicitUserStyleEnabled = firstDefined(
    source.userStyleEnabled,
    source.user_style_enabled,
  );
  const explicitUserStyleId = firstDefined(
    source.userStyleId,
    source.user_style_id,
  );
  const userStyle = normalizeUserStyle(userStyleSource);
  if ((explicitUserStyleEnabled !== undefined || explicitUserStyleId !== undefined) &&
      !userStyle.styleId) {
    userStyle.styleId = normalizeUserStyle(explicitUserStyleId).styleId;
    userStyle.enabled = explicitUserStyleEnabled === undefined
      ? Boolean(userStyle.styleId)
      : normalizeBoolean(explicitUserStyleEnabled, false);
  }
  const treeStyle = normalizeTreeStyle(
    firstDefined(
      sourceBoolean(appearance, "tree_compact"),
      source.treeStyle,
      source.tree_style,
    ),
  );
  const chatStyle = normalizeChatStyle(
    firstDefined(
      sourceBoolean(appearance, "chat_compact"),
      source.chatStyle,
      source.chat_style,
    ),
  );
  const chatToolbarVisibility = normalizeToolbarVisibility(
    firstDefined(
      appearance.chat_input_toolbar_visibility,
      source.chatToolbarVisibility,
      source["settings.chat.text_edit.toolbar_visibility"],
    ),
  );
  const chatMermaidAutoload = normalizeMermaidAutoload(
    firstDefined(
      appearance.chat_mermaid_autoload_mode,
      source.chatMermaidAutoload,
      source["settings.chat.text_edit.mermaid_autoload"],
    ),
  );
  const chatShowSystemMessages = normalizeBoolean(
    firstDefined(
      appearance.chat_show_system_messages,
      source.chatShowSystemMessages,
    ),
    true,
  );
  const chatShowOfflineContacts = normalizeBoolean(
    firstDefined(
      appearance.show_offline_contacts,
      source.chatShowOfflineContacts,
      source["settings.chat.contacts.show_offline"],
    ),
    true,
  );
  const chatGroupOfflineContacts = normalizeBoolean(
    firstDefined(
      appearance.group_offline_contacts,
      source.chatGroupOfflineContacts,
      source["settings.chat.contacts.group_offline"],
    ),
    true,
  );
  const chatContactAlphabetical = normalizeBoolean(
    firstDefined(
      appearance.sort_contacts_alphabetically,
      source.chatContactAlphabetical,
      source["settings.chat.contacts.sort"],
    ),
    true,
  );
  const showUserBadges = normalizeBoolean(
    firstDefined(
      appearance.show_server_badges,
      source.showUserBadges,
      source["settings.appearance.server.show.badges"],
    ),
    true,
  );
  const showCountryFlags = normalizeBoolean(
    firstDefined(
      appearance.show_client_country_flag,
      source.showCountryFlags,
      source["settings.appearance.server.show.flags"],
    ),
    false,
  );
  const highlightContacts = normalizeBoolean(
    firstDefined(
      appearance.should_highlight_contacts,
      source.highlightContacts,
      source["settings.appearance.server.show.contact_highlight"],
    ),
    true,
  );
  const showChannelBanners = normalizeBoolean(
    firstDefined(
      appearance.show_servertree_channel_banners,
      source.showChannelBanners,
      source["settings.appearance.server.show.channel.banner"],
    ),
    true,
  );
  const channelBackground = normalizeBoolean(
    firstDefined(
      appearance.show_servertree_channel_background,
      source.channelBackground,
      source["settings.appearance.server.show.channel.bg"],
    ),
    true,
  );
  const clientsBeforeChannels = normalizeBoolean(
    firstDefined(
      appearance.show_clients_before_channels,
      source.clientsBeforeChannels,
      source["settings.appearance.server.show.clients_before_channels"],
    ),
    true,
  );
  const showCommanderAsLamp = normalizeBoolean(
    firstDefined(
      appearance.show_commander_as_lamp,
      source.showCommanderAsLamp,
      source["settings.appearance.server.show.channel.commander"],
    ),
    true,
  );
  const nativeAppearance = updateNativeAppearanceSettings(appearance, {
    treeStyle,
    chatStyle,
    chatToolbarVisibility,
    chatMermaidAutoload,
    chatShowSystemMessages,
    chatShowOfflineContacts,
    chatGroupOfflineContacts,
    chatContactAlphabetical,
    showUserBadges,
    showCountryFlags,
    highlightContacts,
    showChannelBanners,
    channelBackground,
    clientsBeforeChannels,
    showCommanderAsLamp,
    sidebarIconViewMode,
    user_style: userStyle.enabled ? userStyle.styleId : null,
  });

  return {
    currentTheme,
    current_theme: currentTheme,
    defaultThemeVersion: THEME_VERSION,
    default_theme_version: THEME_VERSION,
    windowScale,
    windowLayout: {
      scale: windowScale,
    },
    displaySize,
    displaySizeGeometry: getDisplaySizeGeometry(displaySize),
    displaySizePreview: getDisplaySizePreview(displaySize),
    sidebarIconViewMode,
    sidebarIconViewModeMeta: getSidebarIconViewModeMeta(sidebarIconViewMode),
    treeStyle,
    chatStyle,
    chatToolbarVisibility,
    chatMermaidAutoload,
    chatShowSystemMessages,
    chatShowOfflineContacts,
    chatGroupOfflineContacts,
    chatContactAlphabetical,
    showUserBadges,
    showCountryFlags,
    highlightContacts,
    showChannelBanners,
    channelBackground,
    clientsBeforeChannels,
    showCommanderAsLamp,
    language,
    languageTag: languageOption.tag,
    languageCountry: languageOption.country,
    userStyleEnabled: userStyle.enabled,
    userStyleId: userStyle.styleId,
    userStyle: userStyle.enabled ? userStyle.styleId : null,
    appearance: nativeAppearance,
    nativeAppearance,
  };
}

export {
  DEFAULT_APPEARANCE,
  DISPLAY_SIZE,
  DISPLAY_SIZE_GEOMETRY,
  DISPLAY_SIZE_PREVIEW_SCALE,
  DISPLAY_SIZE_TO_WINDOW_SCALE,
  INSTALLED_LANGUAGES,
  LANGUAGE_COUNTRY_MAP,
  NATIVE_APPEARANCE_DEFAULTS,
  SIDEBAR_ICON_VIEW_MODE,
  SIDEBAR_ICON_VIEW_MODE_META,
  THEMES,
  THEME_DARK,
  THEME_LIGHT,
  THEME_VERSION,
  WINDOW_SCALE,
  WINDOW_SCALE_TO_DISPLAY_SIZE,
  countryForLanguage,
  displaySizeToWindowScale,
  getDisplaySizeGeometry,
  getDisplaySizePreview,
  getLanguageOption,
  getSidebarIconViewModeMeta,
  languageRequiresRestartDialog,
  languageWillChange,
  migrateAppearanceSettings,
  normalizeDisplaySize,
  normalizeLanguage,
  normalizeLanguageTag,
  normalizeMermaidAutoload,
  normalizeSidebarIconViewMode,
  normalizeTheme,
  normalizeToolbarVisibility,
  normalizeUserStyle,
  normalizeWindowScale,
  updateNativeAppearanceSettings,
  windowScaleToDisplaySize,
};
