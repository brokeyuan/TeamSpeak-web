import { updateNativeAppearanceSettings } from "./appearance-settings-model.js";
import {
  applyConfiguredUserTheme,
  cancelUserThemeApplication,
  disableUserTheme,
  resolveUserTheme,
} from "./user-themes.js";

export function createUserThemePreferenceRuntime({
  readPreferences,
  persistPreferences,
  publishState = () => {},
  applyTheme = applyConfiguredUserTheme,
  cancelTheme = cancelUserThemeApplication,
  disableTheme = disableUserTheme,
  warn = (...args) => console.warn(...args),
}) {
  let revision = 0;

  function clearUnavailablePreference(styleId, message) {
    const preferences = readPreferences();
    preferences.userStyleEnabled = false;
    preferences.userStyleId = "";
    preferences.appearance = updateNativeAppearanceSettings(
      preferences.appearance,
      { user_style: null },
    );
    persistPreferences();
    publishState("disabled", { styleId, message });
  }

  async function apply() {
    const requestRevision = ++revision;
    const preferences = readPreferences();
    const enabled = preferences.userStyleEnabled === true;
    const styleId = String(preferences.userStyleId || "");
    if (!enabled || !styleId) {
      cancelTheme();
      publishState(enabled ? "unavailable" : "disabled");
      return false;
    }

    try {
      const applied = await applyTheme(true, styleId);
      if (requestRevision !== revision) return false;
      if (applied) {
        publishState("applied", { styleId });
        return true;
      }
      clearUnavailablePreference(
        styleId,
        "The selected user theme is unavailable",
      );
      return false;
    } catch (error) {
      if (requestRevision !== revision) return false;
      disableTheme();
      publishState("error", {
        styleId,
        message: error instanceof Error ? error.message : String(error || ""),
      });
      warn("Unable to apply configured user theme:", error);
      return false;
    }
  }

  function reconcileRegistry(registry) {
    const preferences = readPreferences();
    if (!preferences.userStyleEnabled || !preferences.userStyleId) return true;
    if (resolveUserTheme(registry, preferences.userStyleId)) return true;

    revision += 1;
    cancelTheme();
    clearUnavailablePreference(
      String(preferences.userStyleId),
      "The selected user theme is unavailable",
    );
    return false;
  }

  return {
    apply,
    reconcileRegistry,
  };
}
