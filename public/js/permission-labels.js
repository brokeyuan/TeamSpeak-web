// Localized permission descriptions come from the native permission catalog export.
let labelsPromise = null;

export function loadPermissionLabels() {
  labelsPromise ??= fetch("/permission-labels.json", { credentials: "same-origin" })
    .then(response => (response.ok ? response.json() : null))
    .catch(() => null);
  return labelsPromise;
}

export function localizedPermissionDescription(labels, language, id, fallback = "") {
  const tag = String(language ?? "").trim().replace(/_/g, "-").toLowerCase();
  const code = tag === "zh" || tag.startsWith("zh-") ? "zh" : tag.split("-")[0] || "en";
  return labels?.[code]?.[id] ?? labels?.en?.[id] ?? fallback;
}
