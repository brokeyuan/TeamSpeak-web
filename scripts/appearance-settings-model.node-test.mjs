import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_APPEARANCE,
  DISPLAY_SIZE,
  DISPLAY_SIZE_GEOMETRY,
  INSTALLED_LANGUAGES,
  LANGUAGE_COUNTRY_MAP,
  NATIVE_APPEARANCE_DEFAULTS,
  SIDEBAR_ICON_VIEW_MODE,
  THEMES,
  THEME_DARK,
  THEME_LIGHT,
  THEME_VERSION,
  WINDOW_SCALE,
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
  normalizeToolbarVisibility,
  normalizeTheme,
  normalizeUserStyle,
  normalizeWindowScale,
  updateNativeAppearanceSettings,
  windowScaleToDisplaySize,
} from "../public/js/appearance-settings-model.js";

test("chat enums use the original TS6 values and migrate legacy aliases", () => {
  assert.equal(NATIVE_APPEARANCE_DEFAULTS.chat_input_toolbar_visibility, "always-visible");
  assert.equal(NATIVE_APPEARANCE_DEFAULTS.chat_mermaid_autoload_mode, "only-simple");

  assert.equal(normalizeToolbarVisibility("always_visible"), "always-visible");
  assert.equal(normalizeToolbarVisibility("ALWAYS-VISIBLE"), "always-visible");
  assert.equal(normalizeToolbarVisibility("dynamic"), "dynamic");
  assert.equal(normalizeToolbarVisibility("invalid"), "dynamic");
  assert.equal(normalizeToolbarVisibility(undefined), "always-visible");

  assert.equal(normalizeMermaidAutoload("simple"), "only-simple");
  assert.equal(normalizeMermaidAutoload("only_simple"), "only-simple");
  assert.equal(normalizeMermaidAutoload("never"), "never");
  assert.equal(normalizeMermaidAutoload("invalid"), "only-simple");

  const migrated = migrateAppearanceSettings({
    chatToolbarVisibility: "always_visible",
    chatMermaidAutoload: "simple",
  });
  assert.equal(migrated.chatToolbarVisibility, "always-visible");
  assert.equal(migrated.chatMermaidAutoload, "only-simple");
  assert.equal(migrated.appearance.chat_input_toolbar_visibility, "always-visible");
  assert.equal(migrated.appearance.chat_mermaid_autoload_mode, "only-simple");
});

test("theme migration prefers current_theme and falls back to tsweb_theme", () => {
  assert.equal(
    migrateAppearanceSettings({
      current_theme: "light",
      tsweb_theme: "dark",
    }).current_theme,
    THEME_LIGHT,
  );
  assert.equal(
    migrateAppearanceSettings({ tsweb_theme: " Light " }).current_theme,
    THEME_LIGHT,
  );
  assert.equal(
    migrateAppearanceSettings({ current_theme: "invalid", tsweb_theme: "light" })
      .current_theme,
    THEME_LIGHT,
  );
  assert.equal(
    migrateAppearanceSettings({ current_theme: "invalid", tsweb_theme: "auto" })
      .current_theme,
    THEME_DARK,
  );
  assert.equal(
    migrateAppearanceSettings({ theme: "light" }).current_theme,
    THEME_LIGHT,
  );
  assert.deepEqual(THEMES, ["dark", "light"]);
  assert.equal(normalizeTheme(null), THEME_DARK);
  assert.equal(normalizeTheme("DARK"), THEME_DARK);
});

test("theme migration always stamps the original theme schema version", () => {
  const result = migrateAppearanceSettings({
    current_theme: "light",
    default_theme_version: 0,
  });

  assert.equal(result.default_theme_version, THEME_VERSION);
  assert.equal(result.defaultThemeVersion, THEME_VERSION);
});

test("window scale and legacy display size migrate in both directions", () => {
  assert.deepEqual(Object.values(WINDOW_SCALE), [0, 1, 2]);
  assert.equal(windowScaleToDisplaySize(0), DISPLAY_SIZE.SMALL);
  assert.equal(windowScaleToDisplaySize("1"), DISPLAY_SIZE.MEDIUM);
  assert.equal(windowScaleToDisplaySize(2), DISPLAY_SIZE.LARGE);
  assert.equal(displaySizeToWindowScale("small"), 0);
  assert.equal(displaySizeToWindowScale("MEDIUM"), 1);
  assert.equal(displaySizeToWindowScale("large"), 2);

  for (const scale of Object.values(WINDOW_SCALE)) {
    assert.equal(
      displaySizeToWindowScale(windowScaleToDisplaySize(scale)),
      scale,
    );
  }
});

test("windowLayout.scale is authoritative over the legacy display size", () => {
  const result = migrateAppearanceSettings({
    displaySize: "large",
    windowLayout: { scale: 0 },
  });

  assert.equal(result.windowScale, WINDOW_SCALE.SMALL);
  assert.equal(result.displaySize, DISPLAY_SIZE.SMALL);
  assert.deepEqual(result.windowLayout, { scale: WINDOW_SCALE.SMALL });
});

test("legacy display size is used when windowLayout.scale is absent", () => {
  const result = migrateAppearanceSettings({
    display_size: "Large",
  });

  assert.equal(result.windowScale, WINDOW_SCALE.LARGE);
  assert.equal(result.displaySize, DISPLAY_SIZE.LARGE);
});

test("invalid scale inputs fall back safely to Medium", () => {
  const invalidValues = [
    null,
    undefined,
    "",
    "3",
    3,
    1.5,
    Number.NaN,
    Infinity,
    {},
    [],
    Symbol("invalid"),
  ];

  for (const value of invalidValues) {
    assert.equal(normalizeWindowScale(value), WINDOW_SCALE.MEDIUM);
    assert.equal(normalizeDisplaySize(value), DISPLAY_SIZE.MEDIUM);
  }
});

test("display size geometry exactly matches the original client", () => {
  assert.deepEqual(getDisplaySizeGeometry("small"), {
    row: 24,
    icon: 20,
    radius: 3,
    padV: 8,
    padH: 16,
  });
  assert.deepEqual(getDisplaySizeGeometry("medium"), {
    row: 26,
    icon: 22,
    radius: 4,
    padV: 10,
    padH: 20,
  });
  assert.deepEqual(getDisplaySizeGeometry("large"), {
    row: 30,
    icon: 24,
    radius: 5,
    padV: 12,
    padH: 22,
  });
  const mediumPreview = getDisplaySizePreview("medium");
  assert.ok(Math.abs(mediumPreview.row - 18.2) < Number.EPSILON * 32);
  assert.ok(Math.abs(mediumPreview.icon - 15.4) < Number.EPSILON * 32);
  assert.ok(Math.abs(mediumPreview.radius - 2.8) < Number.EPSILON * 32);
  assert.equal(mediumPreview.padV, 7);
  assert.equal(mediumPreview.padH, 14);
  assert.ok(Object.isFrozen(DISPLAY_SIZE_GEOMETRY.large));
});

test("sidebar icon view mode matches original enum and icon identifiers", () => {
  assert.deepEqual(Object.values(SIDEBAR_ICON_VIEW_MODE), [0, 1, 4]);
  assert.deepEqual(getSidebarIconViewModeMeta(0), {
    key: "small",
    icon: "DelayLow",
  });
  assert.deepEqual(getSidebarIconViewModeMeta("1"), {
    key: "large",
    icon: "DelayMedium",
  });
  assert.deepEqual(getSidebarIconViewModeMeta(4), {
    key: "largeWhenCollapsed",
    icon: "DelayHigh",
  });
  assert.equal(normalizeSidebarIconViewMode(2), 4);
  assert.equal(normalizeSidebarIconViewMode("bad"), 4);
});

test("all nine installed languages map to the original country flags", () => {
  assert.equal(INSTALLED_LANGUAGES.length, 9);
  assert.deepEqual(
    INSTALLED_LANGUAGES.map(({ code }) => code),
    ["de", "en", "es", "es_MX", "fr", "pl", "pt_BR", "ru", "zh_Hans"],
  );
  assert.deepEqual(LANGUAGE_COUNTRY_MAP, {
    de: "DE",
    en: "US",
    es: "ES",
    es_MX: "MX",
    fr: "FR",
    pl: "PL",
    pt_BR: "BR",
    ru: "RU",
    zh_Hans: "CN",
  });

  assert.equal(normalizeLanguageTag("zh_hans"), "zh-Hans");
  assert.equal(normalizeLanguageTag("ES_mx"), "es-MX");
  assert.equal(normalizeLanguage("en-US"), "en");
  assert.equal(normalizeLanguage("zh"), "zh_Hans");
  assert.equal(normalizeLanguage("zh-CN"), "zh_Hans");
  assert.equal(normalizeLanguage("zh-Hans"), "zh_Hans");
  assert.equal(normalizeLanguage("zh_Hans"), "zh_Hans");
  assert.equal(normalizeLanguage("zh-Hans-CN"), "zh_Hans");
  assert.equal(normalizeLanguage("es-MX"), "es_MX");
  assert.equal(normalizeLanguage("pt-BR"), "pt_BR");
  assert.equal(countryForLanguage("en-GB"), "US");
  assert.equal(countryForLanguage("zh"), "CN");
  assert.deepEqual(getLanguageOption("zh-CN"), {
    code: "zh_Hans",
    tag: "zh-Hans",
    country: "CN",
  });
});

test("unknown language inputs fall back to English without throwing", () => {
  const invalidValues = [null, undefined, "", "auto", "zh-Hant", {}, [], Symbol("x")];

  for (const value of invalidValues) {
    assert.equal(normalizeLanguage(value), "en");
    assert.equal(countryForLanguage(value), "US");
  }
});

test("language restart warnings preserve the original source comparisons", () => {
  assert.equal(languageWillChange("en", "en-US"), false);
  assert.equal(languageWillChange("zh_Hans", "zh-Hans-CN"), false);
  assert.equal(languageWillChange("pt_BR", "pt-BR"), false);
  assert.equal(languageWillChange("es_MX", "es-MX"), false);
  assert.equal(languageWillChange("zh_Hans", "en-US"), true);
  assert.equal(languageWillChange("", "en-US"), false);
  assert.equal(languageWillChange("zh_Hans", ""), true);

  assert.equal(languageRequiresRestartDialog("en", "en-US"), false);
  assert.equal(languageRequiresRestartDialog("zh_Hans", "en-US"), true);
  assert.equal(languageRequiresRestartDialog("zh_Hans", "zh-Hans-CN"), true);
  assert.equal(languageRequiresRestartDialog("zh_Hans", "zh_Hans-CN"), false);
  assert.equal(languageRequiresRestartDialog("", "en-US"), false);
  assert.equal(languageRequiresRestartDialog("zh_Hans", ""), true);
});

test("user style switch remains disabled unless a real style identifier exists", () => {
  assert.deepEqual(normalizeUserStyle(null), { enabled: false, styleId: null });
  assert.deepEqual(normalizeUserStyle(false), { enabled: false, styleId: null });
  assert.deepEqual(normalizeUserStyle(true), { enabled: false, styleId: null });
  assert.deepEqual(normalizeUserStyle("   "), { enabled: false, styleId: null });
  assert.deepEqual(normalizeUserStyle("extension//theme"), {
    enabled: true,
    styleId: "extension//theme",
  });
  assert.deepEqual(
    normalizeUserStyle({ identifier: "extension//theme" }),
    {
      enabled: true,
      styleId: "extension//theme",
    },
  );
  assert.deepEqual(
    normalizeUserStyle({ enabled: true, id: "extension//theme" }),
    {
      enabled: true,
      styleId: "extension//theme",
    },
  );
  assert.deepEqual(
    normalizeUserStyle({ enabled: false, id: "extension//theme" }),
    {
      enabled: false,
      styleId: "extension//theme",
    },
  );
  assert.deepEqual(
    normalizeUserStyle({
      extensionIdentifier: "com.example.extension",
      name: "Ocean",
    }),
    {
      enabled: true,
      styleId: "com.example.extension//Ocean",
    },
  );
});

test("web user theme switch can stay enabled while no theme is selected", () => {
  const result = migrateAppearanceSettings({
    userStyleEnabled: true,
    userStyleId: null,
    appearance: { user_style: null },
  });

  assert.equal(result.userStyleEnabled, true);
  assert.equal(result.userStyleId, null);
  assert.equal(result.userStyle, null);

  const disabled = migrateAppearanceSettings({
    userStyleEnabled: false,
    userStyleId: "com.example//Ocean",
    appearance: { user_style: null },
  });
  assert.equal(disabled.userStyleEnabled, false);
  assert.equal(disabled.userStyleId, "com.example//Ocean");
});

test("full migration returns original-style keys and safe defaults", () => {
  const result = migrateAppearanceSettings({
    current_theme: "light",
    windowLayout: { scale: 2 },
    appearance: {
      sidebar_icon_view_mode: 1,
      user_style: "com.example//Ocean",
    },
    applicationLanguage: "zh-CN",
  });

  assert.equal(result.currentTheme, "light");
  assert.equal(result.current_theme, "light");
  assert.equal(result.windowScale, 2);
  assert.equal(result.displaySize, "large");
  assert.equal(result.sidebarIconViewMode, 1);
  assert.equal(result.language, "zh_Hans");
  assert.equal(result.languageTag, "zh-Hans");
  assert.equal(result.languageCountry, "CN");
  assert.equal(result.userStyleEnabled, true);
  assert.equal(result.userStyleId, "com.example//Ocean");
  assert.equal(result.userStyle, "com.example//Ocean");
  assert.equal(result.appearance.user_style, "com.example//Ocean");
  assert.equal(result.appearance.sidebar_icon_view_mode, 1);

  const defaults = migrateAppearanceSettings(null);
  assert.equal(defaults.currentTheme, DEFAULT_APPEARANCE.currentTheme);
  assert.equal(defaults.current_theme, "dark");
  assert.equal(defaults.default_theme_version, 1);
  assert.deepEqual(defaults.windowLayout, { scale: 1 });
  assert.deepEqual(defaults.displaySizeGeometry, getDisplaySizeGeometry("medium"));
  assert.deepEqual(defaults.displaySizePreview, getDisplaySizePreview("medium"));
  assert.deepEqual(defaults.sidebarIconViewModeMeta, getSidebarIconViewModeMeta(4));
  assert.equal(defaults.userStyle, null);
  assert.deepEqual(defaults.appearance, NATIVE_APPEARANCE_DEFAULTS);
});

test("complete native appearance migrates without dropping unknown fields", () => {
  const nativeAppearance = {
    tree_compact: true,
    chat_compact: true,
    chat_input_toolbar_visibility: "dynamic",
    chat_mermaid_autoload_mode: "never",
    chat_show_system_messages: false,
    show_offline_contacts: false,
    group_offline_contacts: false,
    sort_contacts_alphabetically: false,
    show_server_badges: false,
    show_client_country_flag: true,
    should_highlight_contacts: false,
    show_clients_before_channels: false,
    show_servertree_channel_banners: false,
    show_servertree_channel_background: false,
    show_commander_as_lamp: false,
    show_activity_categories: false,
    tree_max_icon_slots: 3,
    unknown_future_field: { preserved: true },
  };

  const result = migrateAppearanceSettings({ appearance: nativeAppearance });

  assert.equal(result.treeStyle, "compact");
  assert.equal(result.chatStyle, "compact");
  assert.equal(result.chatToolbarVisibility, "dynamic");
  assert.equal(result.chatMermaidAutoload, "never");
  assert.equal(result.chatShowSystemMessages, false);
  assert.equal(result.chatShowOfflineContacts, false);
  assert.equal(result.chatGroupOfflineContacts, false);
  assert.equal(result.chatContactAlphabetical, false);
  assert.equal(result.showUserBadges, false);
  assert.equal(result.showCountryFlags, true);
  assert.equal(result.highlightContacts, false);
  assert.equal(result.clientsBeforeChannels, false);
  assert.equal(result.showChannelBanners, false);
  assert.equal(result.channelBackground, false);
  assert.equal(result.showCommanderAsLamp, false);
  assert.equal(result.appearance.show_activity_categories, false);
  assert.equal(result.appearance.tree_max_icon_slots, 3);
  assert.deepEqual(result.appearance.unknown_future_field, { preserved: true });
});

test("web appearance changes round-trip into the native appearance object", () => {
  const migrated = migrateAppearanceSettings({
    appearance: {
      unknown_future_field: "keep-me",
      font_override_family: "Example Sans",
    },
  });
  const updated = updateNativeAppearanceSettings(migrated.appearance, {
    treeStyle: "compact",
    chatStyle: "compact",
    chatToolbarVisibility: "dynamic",
    chatMermaidAutoload: "never",
    chatShowSystemMessages: false,
    chatShowOfflineContacts: false,
    chatGroupOfflineContacts: false,
    chatContactAlphabetical: false,
    showUserBadges: false,
    showCountryFlags: true,
    highlightContacts: false,
    clientsBeforeChannels: false,
    showChannelBanners: false,
    channelBackground: false,
    showCommanderAsLamp: false,
    sidebarIconViewMode: 0,
    userStyleId: "com.example//Ocean",
  });

  assert.equal(updated.tree_compact, true);
  assert.equal(updated.chat_compact, true);
  assert.equal(updated.chat_input_toolbar_visibility, "dynamic");
  assert.equal(updated.chat_mermaid_autoload_mode, "never");
  assert.equal(updated.chat_show_system_messages, false);
  assert.equal(updated.show_offline_contacts, false);
  assert.equal(updated.group_offline_contacts, false);
  assert.equal(updated.sort_contacts_alphabetically, false);
  assert.equal(updated.show_server_badges, false);
  assert.equal(updated.show_client_country_flag, true);
  assert.equal(updated.should_highlight_contacts, false);
  assert.equal(updated.show_clients_before_channels, false);
  assert.equal(updated.show_servertree_channel_banners, false);
  assert.equal(updated.show_servertree_channel_background, false);
  assert.equal(updated.show_commander_as_lamp, false);
  assert.equal(updated.sidebar_icon_view_mode, 0);
  assert.equal(updated.user_style, "com.example//Ocean");
  assert.equal(updated.font_override_family, "Example Sans");
  assert.equal(updated.unknown_future_field, "keep-me");
});
