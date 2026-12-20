import assert from "node:assert/strict";
import test from "node:test";

import {
  applyConfiguredUserTheme,
  cancelUserThemeApplication,
  disableUserTheme,
  loadUserThemeRegistry,
  normalizeUserThemeRegistry,
  parseUserThemeId,
  resetUserThemeRegistryForTests,
  resolveUserTheme,
  userThemePreviewScale,
} from "../public/js/user-themes.js";
import {
  createUserThemePreferenceRuntime,
} from "../public/js/user-theme-preference.js";

function fakeDocument() {
  const links = new Set();
  const documentRef = {
    head: {
      append(link) {
        links.add(link);
      },
    },
    createElement(tagName) {
      assert.equal(tagName, "link");
      const listeners = new Map();
      return {
        id: "",
        rel: "",
        sheet: null,
        dataset: {},
        attributes: {},
        setAttribute(name, value) {
          this.attributes[name] = String(value);
        },
        getAttribute(name) {
          return this.attributes[name] ?? null;
        },
        addEventListener(type, listener) {
          listeners.set(type, listener);
        },
        removeEventListener(type, listener) {
          if (listeners.get(type) === listener) listeners.delete(type);
        },
        remove() {
          links.delete(this);
        },
        load() {
          this.sheet = {};
          listeners.get("load")?.();
        },
        fail() {
          listeners.get("error")?.();
        },
      };
    },
    getElementById(id) {
      return [...links].find(link => link.id === id) ?? null;
    },
  };
  return { documentRef, links };
}

const testRegistry = normalizeUserThemeRegistry({
  extensions: [{
    identifier: "com.example.theme",
    name: "Example themes",
    themes: [{
      name: "Night Blue",
      source: "/themes/night-blue.css",
    }, {
      name: "Light",
      source: "/themes/light.css",
    }],
  }],
});

test("normalizes extension themes using the native extensionIdentifier//name identifier", () => {
  const registry = normalizeUserThemeRegistry({
    extensions: [{
      identifier: "com.example.theme",
      name: "Example themes",
      image: "/themes/example.png",
      themes: [{
        name: "Night Blue",
        source: "/themes/night-blue.css",
        image: "/themes/night-blue.png",
      }],
    }],
  });

  assert.equal(registry.extensions.length, 1);
  assert.equal(registry.themes[0].id, "com.example.theme//Night Blue");
  assert.equal(resolveUserTheme(registry, registry.themes[0].id)?.source, "/themes/night-blue.css");
});

test("accepts the native object keyed by extension identifier", () => {
  const registry = normalizeUserThemeRegistry({
    "com.example.theme": {
      name: "Example themes",
      content: {
        themes: [{ name: "Light", source: "/themes/light.css" }],
      },
    },
  });

  assert.equal(registry.extensions[0].identifier, "com.example.theme");
  assert.equal(registry.themes[0].name, "Light");
});

test("rejects unsafe identifiers, stylesheet urls and malformed theme ids", () => {
  const registry = normalizeUserThemeRegistry({
    extensions: [{
      identifier: "../escape",
      themes: [{ name: "Unsafe", source: "/themes/unsafe.css" }],
    }, {
      identifier: "safe.theme",
      themes: [
        { name: "Javascript", source: "javascript:alert(1)" },
        { name: "Remote", source: "https://example.com/theme.css" },
        { name: "Private API", source: "/api/logout.css" },
        { name: "Encoded Traversal", source: "/themes/%2e%2e/account.css" },
      ],
    }],
  });

  assert.deepEqual(registry.extensions, []);
  assert.equal(parseUserThemeId("missing-separator"), null);
  assert.equal(parseUserThemeId("safe.theme//"), null);
});

test("uses the native appearance card scale from the available width", () => {
  assert.equal(userThemePreviewScale(-1), 0.7);
  assert.equal(userThemePreviewScale(330), 0.4);
  assert.equal(userThemePreviewScale(464), 0.55);
  assert.equal(userThemePreviewScale(598), 0.7);
});

test("applies a same-origin stylesheet and removes it on disable", async () => {
  resetUserThemeRegistryForTests();
  const { documentRef, links } = fakeDocument();
  const applied = applyConfiguredUserTheme(
    true,
    "com.example.theme//Night Blue",
    { documentRef, registry: testRegistry },
  );

  const link = documentRef.getElementById("userStyle");
  assert.equal(link.getAttribute("href"), "/themes/night-blue.css");
  link.load();

  assert.equal(await applied, true);
  assert.equal(links.size, 1);
  disableUserTheme(documentRef);
  assert.equal(links.size, 0);
});

test("removes a failed stylesheet", async () => {
  resetUserThemeRegistryForTests();
  const { documentRef, links } = fakeDocument();
  const applied = applyConfiguredUserTheme(
    true,
    "com.example.theme//Light",
    { documentRef, registry: testRegistry },
  );

  documentRef.getElementById("userStyle").fail();

  await assert.rejects(applied, /Unable to load user theme stylesheet/);
  assert.equal(links.size, 0);
});

test("a newer theme application cancels an older pending request", async () => {
  resetUserThemeRegistryForTests();
  const { documentRef } = fakeDocument();
  const first = applyConfiguredUserTheme(
    true,
    "com.example.theme//Night Blue",
    { documentRef, registry: testRegistry },
  );
  const second = applyConfiguredUserTheme(
    true,
    "com.example.theme//Light",
    { documentRef, registry: testRegistry },
  );

  assert.equal(await first, false);
  const current = documentRef.getElementById("userStyle");
  assert.equal(current.getAttribute("href"), "/themes/light.css");
  current.load();

  assert.equal(await second, true);
});

test("disabling a theme cancels a stylesheet that is still loading", async () => {
  resetUserThemeRegistryForTests();
  const { documentRef, links } = fakeDocument();
  const applied = applyConfiguredUserTheme(
    true,
    "com.example.theme//Night Blue",
    { documentRef, registry: testRegistry },
  );

  assert.equal(links.size, 1);
  cancelUserThemeApplication(documentRef);

  assert.equal(await applied, false);
  assert.equal(links.size, 0);
});

test("registry failures are retried and only successful results use the five-minute cache", async () => {
  resetUserThemeRegistryForTests();
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    if (calls.length === 1) throw new Error("offline");
    return {
      ok: true,
      async json() {
        return {
          extensions: [{
            identifier: "com.example.theme",
            themes: [{ name: "Light", source: "/themes/light.css" }],
          }],
        };
      },
    };
  };

  await assert.rejects(
    loadUserThemeRegistry({ fetchImpl, force: true, now: 1_000 }),
    /offline/,
  );
  const registry = await loadUserThemeRegistry({ fetchImpl, force: true, now: 1_001 });
  assert.equal(registry.themes[0].name, "Light");
  assert.equal(calls.length, 2);

  const cached = await loadUserThemeRegistry({ fetchImpl, now: 1_002 });
  assert.equal(cached, registry);
  assert.equal(calls.length, 2);

  await loadUserThemeRegistry({ fetchImpl, force: true, now: 1_003 });
  assert.equal(calls.length, 3);
});

test("concurrent registry requests share one request and release the slot after failure", async () => {
  resetUserThemeRegistryForTests();
  let rejectFirst;
  let calls = 0;
  const fetchImpl = () => {
    calls += 1;
    if (calls === 1) {
      return new Promise((resolve, reject) => {
        rejectFirst = reject;
      });
    }
    return Promise.resolve({
      ok: true,
      async json() {
        return { extensions: [] };
      },
    });
  };

  const first = loadUserThemeRegistry({ fetchImpl, force: true, now: 1_000 });
  const shared = loadUserThemeRegistry({ fetchImpl, force: true, now: 1_001 });
  const firstFailure = assert.rejects(first, /offline/);
  const sharedFailure = assert.rejects(shared, /offline/);
  assert.equal(calls, 1);
  rejectFirst(new Error("offline"));
  await Promise.all([firstFailure, sharedFailure]);

  const retried = await loadUserThemeRegistry({ fetchImpl, force: true, now: 1_002 });
  assert.equal(retried.themes.length, 0);
  assert.equal(calls, 2);
});

test("the registry cache expires exactly at five minutes", async () => {
  resetUserThemeRegistryForTests();
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return {
      ok: true,
      async json() {
        return { extensions: [] };
      },
    };
  };

  await loadUserThemeRegistry({ fetchImpl, now: 10_000 });
  await loadUserThemeRegistry({ fetchImpl, now: 309_999 });
  assert.equal(calls, 1);

  await loadUserThemeRegistry({ fetchImpl, now: 310_000 });
  assert.equal(calls, 2);
});

test("missing applied themes clear persisted state while network failures preserve it", async () => {
  const preferences = {
    userStyleEnabled: true,
    userStyleId: "com.example.theme//Missing",
    appearance: { user_style: "com.example.theme//Missing" },
  };
  const published = [];
  let persisted = 0;
  let disabled = 0;
  const runtime = createUserThemePreferenceRuntime({
    readPreferences: () => preferences,
    persistPreferences() {
      persisted += 1;
    },
    publishState(status, detail = {}) {
      published.push({ status, ...detail });
    },
    applyTheme: async () => false,
    disableTheme() {
      disabled += 1;
    },
    warn() {},
  });

  assert.equal(await runtime.apply(), false);
  assert.equal(preferences.userStyleEnabled, false);
  assert.equal(preferences.userStyleId, "");
  assert.equal(preferences.appearance.user_style, null);
  assert.equal(persisted, 1);
  assert.deepEqual(published.at(-1), {
    status: "disabled",
    styleId: "com.example.theme//Missing",
    message: "The selected user theme is unavailable",
  });

  Object.assign(preferences, {
    userStyleEnabled: true,
    userStyleId: "com.example.theme//Network",
    appearance: { user_style: "com.example.theme//Network" },
  });
  const offlineRuntime = createUserThemePreferenceRuntime({
    readPreferences: () => preferences,
    persistPreferences() {
      persisted += 1;
    },
    publishState(status, detail = {}) {
      published.push({ status, ...detail });
    },
    applyTheme: async () => {
      throw new Error("offline");
    },
    disableTheme() {
      disabled += 1;
    },
    warn() {},
  });

  assert.equal(await offlineRuntime.apply(), false);
  assert.equal(preferences.userStyleEnabled, true);
  assert.equal(preferences.userStyleId, "com.example.theme//Network");
  assert.equal(preferences.appearance.user_style, "com.example.theme//Network");
  assert.equal(persisted, 1);
  assert.equal(disabled, 1);
  assert.deepEqual(published.at(-1), {
    status: "error",
    styleId: "com.example.theme//Network",
    message: "offline",
  });
});

test("a forced registry refresh disables a theme that no longer exists", () => {
  const preferences = {
    userStyleEnabled: true,
    userStyleId: "com.example.theme//Removed",
    appearance: { user_style: "com.example.theme//Removed" },
  };
  const published = [];
  let persisted = 0;
  let cancelled = 0;
  const runtime = createUserThemePreferenceRuntime({
    readPreferences: () => preferences,
    persistPreferences() {
      persisted += 1;
    },
    publishState(status, detail = {}) {
      published.push({ status, ...detail });
    },
    cancelTheme() {
      cancelled += 1;
    },
  });

  assert.equal(runtime.reconcileRegistry({ extensions: [] }), false);
  assert.equal(preferences.userStyleEnabled, false);
  assert.equal(preferences.userStyleId, "");
  assert.equal(preferences.appearance.user_style, null);
  assert.equal(persisted, 1);
  assert.equal(cancelled, 1);
  assert.deepEqual(published, [{
    status: "disabled",
    styleId: "com.example.theme//Removed",
    message: "The selected user theme is unavailable",
  }]);
});
