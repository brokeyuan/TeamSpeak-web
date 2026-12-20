export const USER_THEME_REGISTRY_URL = "/themes/registry.json";
export const USER_THEME_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
export const USER_THEME_PREVIEW_SIZE = 300;

let registryCache = null;
let registryLoadedAt = 0;
let registryRequest = null;
let userThemeApplyRevision = 0;
let pendingUserTheme = null;

function safeIdentifier(value) {
  const identifier = String(value ?? "").trim();
  return /^[a-z0-9][a-z0-9._-]{0,127}$/i.test(identifier) ? identifier : "";
}

function safeThemeName(value) {
  const name = String(value ?? "").trim();
  return name.length > 0 && name.length <= 128 ? name : "";
}

function safeAssetUrl(value, { stylesheet = false } = {}) {
  const url = String(value ?? "").trim();
  if (!url || /[\u0000-\u001f\u007f]/.test(url)) return "";
  if (!/^\/(?!\/)/.test(url)) return "";
  try {
    const parsed = new URL(url, "https://tsweb.invalid");
    if (parsed.origin !== "https://tsweb.invalid") return "";
    if (!parsed.pathname.startsWith("/themes/")) return "";
    const decodedPath = decodeURIComponent(parsed.pathname);
    if (decodedPath.split("/").some(segment => segment === "." || segment === "..")) return "";
  } catch {
    return "";
  }
  if (stylesheet && !/\.css(?:[?#].*)?$/i.test(url)) return "";
  return url;
}

function normalizeExtension(value, fallbackIdentifier = "") {
  const source = value && typeof value === "object" ? value : {};
  const themes = Array.isArray(source.themes) ? source.themes : [];
  const identifier = safeIdentifier(source.identifier || source.id || fallbackIdentifier);
  if (!identifier) return null;
  const normalizedThemes = themes.map((theme, index) => {
    const name = safeThemeName(theme?.name || theme?.id);
    const stylesheet = safeAssetUrl(theme?.source || theme?.stylesheet || theme?.url, {
      stylesheet: true,
    });
    if (!name || !stylesheet) return null;
    return {
      id: identifier + "//" + name,
      name,
      source: stylesheet,
      image: safeAssetUrl(theme?.image || theme?.preview),
      index,
    };
  }).filter(Boolean).sort((left, right) => left.name.localeCompare(right.name));
  return {
    identifier,
    name: safeThemeName(source.name) || identifier,
    author: safeThemeName(source.author),
    description: safeThemeName(source.description),
    image: safeAssetUrl(source.image || source.preview),
    themes: normalizedThemes,
  };
}

export function normalizeUserThemeRegistry(value) {
  const root = value && typeof value === "object" ? value : {};
  const sourceExtensions = Array.isArray(root.extensions)
    ? root.extensions
    : Array.isArray(root)
      ? root
      : Object.entries(root).map(([identifier, extension]) => ({
        identifier,
        ...(extension && typeof extension === "object" ? extension : {}),
        content: extension?.content,
      }));
  const extensions = sourceExtensions.map(extension => normalizeExtension({
    identifier: extension?.identifier || extension?.id,
    name: extension?.name,
    author: extension?.author?.name || extension?.author,
    description: extension?.description,
    image: extension?.image || extension?.preview,
    themes: extension?.themes || extension?.content?.themes,
  })).filter(extension => extension?.themes.length > 0);
  return {
    schemaVersion: 1,
    extensions,
    themes: extensions.flatMap(extension => extension.themes),
  };
}

export function userThemePreviewScale(rootWidth) {
  if (!Number.isFinite(rootWidth) || rootWidth < 0) return 0.7;
  return 0.4 + 0.3 * ((rootWidth - 330) / 268);
}

export function parseUserThemeId(value) {
  const separator = String(value ?? "").indexOf("//");
  if (separator < 1) return null;
  const extensionIdentifier = safeIdentifier(String(value).slice(0, separator));
  const name = safeThemeName(String(value).slice(separator + 2));
  return extensionIdentifier && name ? { extensionIdentifier, name } : null;
}

export function resolveUserTheme(registryValue, styleId) {
  const parsed = parseUserThemeId(styleId);
  if (!parsed) return null;
  const registry = registryValue?.extensions
    ? registryValue
    : normalizeUserThemeRegistry(registryValue);
  const extension = registry.extensions.find(candidate =>
    candidate.identifier === parsed.extensionIdentifier);
  return extension?.themes.find(theme => theme.name === parsed.name) || null;
}

export function resetUserThemeRegistryForTests() {
  registryCache = null;
  registryLoadedAt = 0;
  registryRequest = null;
  userThemeApplyRevision = 0;
  pendingUserTheme = null;
}

export async function loadUserThemeRegistry({
  fetchImpl = globalThis.fetch,
  force = false,
  now = Date.now(),
} = {}) {
  if (!force && registryCache && now - registryLoadedAt < USER_THEME_REFRESH_INTERVAL_MS) {
    return registryCache;
  }
  if (registryRequest) return registryRequest;
  if (typeof fetchImpl !== "function") {
    throw new TypeError("fetch is unavailable");
  }
  registryRequest = Promise.resolve(fetchImpl(USER_THEME_REGISTRY_URL, {
    credentials: "same-origin",
    cache: force ? "no-store" : "default",
  })).then(async response => {
    if (!response.ok) throw new Error("HTTP " + response.status);
    registryCache = normalizeUserThemeRegistry(await response.json());
    registryLoadedAt = now;
    return registryCache;
  }).finally(() => {
    registryRequest = null;
  });
  return registryRequest;
}

export function disableUserTheme(documentRef = globalThis.document) {
  documentRef?.getElementById?.("userStyle")?.remove();
}

function supersededUserThemeError() {
  const error = new Error("User theme request was superseded");
  error.name = "SupersededUserThemeRequest";
  return error;
}

export function cancelUserThemeApplication(documentRef = globalThis.document) {
  userThemeApplyRevision += 1;
  pendingUserTheme?.reject(supersededUserThemeError());
  pendingUserTheme = null;
  disableUserTheme(documentRef);
}

export function applyUserTheme(styleId, {
  documentRef = globalThis.document,
  registry = registryCache,
} = {}) {
  const theme = resolveUserTheme(registry, styleId);
  if (!theme) {
    disableUserTheme(documentRef);
    return false;
  }
  documentRef.getElementById("userStyle")?.remove();
  const link = documentRef.createElement("link");
  link.id = "userStyle";
  link.rel = "stylesheet";
  link.setAttribute("href", theme.source);
  link.dataset.userThemeId = theme.id;
  documentRef.head.append(link);
  return link;
}

function waitForStylesheet(link, registerCancel) {
  if (link.sheet) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      link.removeEventListener("load", onLoad);
      link.removeEventListener("error", onError);
    };
    const rejectWith = error => {
      cleanup();
      reject(error);
    };
    const onLoad = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      rejectWith(new Error("Unable to load user theme stylesheet"));
    };
    link.addEventListener("load", onLoad, { once: true });
    link.addEventListener("error", onError, { once: true });
    registerCancel?.(rejectWith);
  });
}

export async function applyConfiguredUserTheme(enabled, styleId, options = {}) {
  const revision = ++userThemeApplyRevision;
  const superseded = supersededUserThemeError();
  pendingUserTheme?.reject(superseded);
  pendingUserTheme = null;
  if (!enabled || !styleId) {
    disableUserTheme(options.documentRef);
    return false;
  }
  const registry = options.registry || await loadUserThemeRegistry(options);
  if (revision !== userThemeApplyRevision) return false;
  const link = applyUserTheme(styleId, {
    documentRef: options.documentRef,
    registry,
  });
  if (!link) return false;
  const pending = { link, reject: null };
  const loading = waitForStylesheet(link, reject => {
    pending.reject = () => reject(superseded);
  });
  pendingUserTheme = pending;
  try {
    await loading;
  } catch (error) {
    if (error?.name === "SupersededUserThemeRequest") return false;
    if (revision === userThemeApplyRevision) {
      const documentRef = options.documentRef || globalThis.document;
      if (documentRef?.getElementById?.("userStyle") === link) {
        disableUserTheme(documentRef);
      }
    }
    throw error;
  } finally {
    if (pendingUserTheme === pending) pendingUserTheme = null;
  }
  return revision === userThemeApplyRevision;
}
