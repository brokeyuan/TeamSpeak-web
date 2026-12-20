import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  SETTING_KEYS,
  SETTINGS_DEFAULTS,
  SETTING_VALUES,
  createIgnoredUserCell,
  ignoredUsersWidgetMarkup,
} from "../public/js/settings.js";

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.attributes = new Map();
    this.className = "";
    this.textContent = "";
    this.innerHTML = "";
  }

  append(...children) {
    this.children.push(...children);
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
}

class FakeDocument {
  createElement(tagName) {
    return new FakeElement(tagName);
  }
}

function descendants(node) {
  return node.children.flatMap(child => [
    child,
    ...descendants(child),
  ]);
}

test("ignored-user empty state uses the TS6 two-content simple-list structure", () => {
  const markup = ignoredUsersWidgetMarkup();

  assert.match(
    markup,
    /class="ts-list-simple-cell tsv-item tsv-item-active-secondary settings-ignored-users-empty"/,
  );
  assert.match(markup, /class="tsv-item-container tsv-item-multiline"/);
  assert.equal(
    markup.match(/class="tsv-item-content"/g)?.length,
    2,
  );
  assert.match(markup, /data-copy="noIgnoredUsers"/);
  assert.match(markup, /data-copy="ignoredUsersInfo"/);
  assert.match(markup, /data-ignored-users-list role="list" hidden/);
});

test("ignored-user rows preserve removal and server metadata", () => {
  const documentRef = new FakeDocument();
  const row = createIgnoredUserCell(documentRef, {
    displayName: "Alice",
    server: "voice.example",
    sourceIndex: 4,
  }, {
    removeIgnoredUser: "Remove ignore",
  });
  const nodes = descendants(row);
  const remove = nodes.find(node => node.dataset.unignoreUser === "4");
  const server = nodes.find(node => node.textContent === "voice.example");

  assert.equal(row.tagName, "LI");
  assert.equal(row.className, "ts-list-simple-cell tsv-item tsv-item-active-secondary settings-ignored-user");
  assert.equal(row.attributes.get("role"), "listitem");
  assert.equal(
    row.children[0].children.length,
    1,
  );
  assert.equal(row.children[0].children[0].className, "tsv-item-content");
  assert.equal(remove?.tagName, "BUTTON");
  assert.equal(remove?.title, "Remove ignore");
  assert.equal(remove?.attributes.get("aria-label"), "Remove ignore");
  assert.equal(server?.className, "tsv-item-text-detail tsv-text-truncate ts-card-subtitle settings-ignored-user-server");
});

test("duplicate Matrix IDs keep connection-specific removal targets", () => {
  const documentRef = new FakeDocument();
  const first = createIgnoredUserCell(documentRef, {
    id: "first@example@alice:chat.example",
    matrixId: "@alice:chat.example",
    connectionId: "first@example",
    displayName: "Alice",
    subtitle: "chat.example",
  }, {
    removeIgnoredUser: "Remove ignore",
  });
  const second = createIgnoredUserCell(documentRef, {
    id: "second@example@alice:chat.example",
    matrixId: "@alice:chat.example",
    connectionId: "second@example",
    displayName: "Alice",
    subtitle: "chat.example",
  }, {
    removeIgnoredUser: "Remove ignore",
  });

  const removalTarget = row => descendants(row)
    .find(node => node.tagName === "BUTTON")
    ?.dataset.unignoreUser;

  assert.equal(
    removalTarget(first),
    "first@example@alice:chat.example",
  );
  assert.equal(
    removalTarget(second),
    "second@example@alice:chat.example",
  );
});

test("ignored-user styles retain the TS6 52/48/13 row contract", () => {
  const css = readFileSync(new URL("../public/css/settings.css", import.meta.url), "utf8");

  assert.match(css, /\.settings-ignored-users-card\s*\{[^}]*min-height:\s*52px;/s);
  assert.match(
    css,
    /\.settings-ignored-users-card \.ts-list-simple-cell\.tsv-item\s*\{[^}]*height:\s*48px;[^}]*padding:\s*0 20px;/s,
  );
  assert.match(css, /\.settings-ignored-users-empty-title\s*\{[^}]*font-size:\s*13px;[^}]*font-weight:\s*450;/s);
  assert.match(
    css,
    /\.settings-ignored-users-empty-description\s*\{[^}]*font-size:\s*13px;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/s,
  );
});

test("Chat enums persist the original TeamSpeak 6 values", () => {
  assert.deepEqual(
    SETTING_VALUES.toolbarVisibility,
    ["inactive", "dynamic", "always-visible"],
  );
  assert.deepEqual(
    SETTING_VALUES.mermaidAutoload,
    ["never", "only-simple"],
  );
  assert.equal(
    SETTINGS_DEFAULTS[SETTING_KEYS.chatToolbarVisibility],
    "always-visible",
  );
  assert.equal(
    SETTINGS_DEFAULTS[SETTING_KEYS.chatMermaidAutoload],
    "only-simple",
  );
});

test("ignored-user removal delegates to the live connection model", () => {
  const source = readFileSync(
    new URL("../public/js/settings.js", import.meta.url),
    "utf8",
  );

  assert.match(source, /createIgnoredUsersModel\(/);
  assert.match(source, /ignoredUsersAdapter \|\| createLocalIgnoredUsersAdapter\(\)/);
  assert.match(source, /ignoredUsersModel\.removeIgnoredUser\(ignoredUserId\)/);
  assert.match(
    source,
    /if \(result\.refresh\) ignoredUsersSnapshot = result\.refresh;/,
  );
});
