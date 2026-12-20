import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  applyAutocompleteInsertion,
  autocompleteInsertion,
  detectChatAutocomplete,
  fetchNativeEmojiCatalog,
  findUserAutocompleteItems,
  hexcodeToUnicode,
  nextChatAutocompleteIndex,
  prepareNativeEmojiCatalog,
  searchNativeEmojis,
  searchSlashCommands,
} from "../public/js/chat-autocomplete.js";

const commands = JSON.parse(
  await readFile(new URL("../public/chat-native-autocomplete.json", import.meta.url), "utf8"),
).commands;

test("detectChatAutocomplete follows the native emoji, user and slash grammar", () => {
  assert.deepEqual(
    detectChatAutocomplete("hello :sm", 9, 9, 9),
    { type: "emoji", query: "sm", from: 6, to: 9 },
  );
  assert.deepEqual(
    detectChatAutocomplete("hello @Ali", 10, 10, 10),
    { type: "user", query: "Ali", from: 6, to: 10 },
  );
  assert.deepEqual(
    detectChatAutocomplete("hello /head", 11, 11, 11),
    { type: "slash", query: "head", from: 6, to: 11 },
  );
  assert.equal(detectChatAutocomplete(":joy: next", 5, 5, 5), null);
  assert.equal(detectChatAutocomplete("@Alice", 1, 1, 2), null);
  assert.equal(detectChatAutocomplete("word:sm", 7, 7, 7), null);
});

test("native emoji catalog preserves base and skin rows", () => {
  const catalog = prepareNativeEmojiCatalog({
    emojis: [{
      hexcode: "1F44D",
      shortcodes: ["+1", "thumbsup"],
      skins: {
        light: {
          hexcode: "1F44D-1F3FB",
          shortcodes: ["+1::skin-tone-2"],
        },
      },
    }],
  });
  assert.equal(catalog.length, 2);
  assert.equal(catalog[0].unicode, "👍");
  assert.equal(catalog[1].unicode, "👍🏻");
  assert.equal(hexcodeToUnicode("1F469-200D-1F4BB"), "👩‍💻");
});

test("emoji search applies native prefix scoring and a ten item limit", () => {
  const catalog = prepareNativeEmojiCatalog({
    emojis: [
      { hexcode: "1F602", shortcodes: ["joy", "tears_of_joy"] },
      { hexcode: "1F603", shortcodes: ["smiley"] },
      { hexcode: "1F604", shortcodes: ["smile"] },
      { hexcode: "1F600", shortcodes: ["grinning"] },
      ...Array.from({ length: 12 }, (_, index) => ({
        hexcode: `1F6${index.toString(16).toUpperCase().padStart(2, "0")}`,
        shortcodes: [`smile_test_${index}`],
      })),
    ],
  });
  const result = searchNativeEmojis(catalog, "smil");
  assert.equal(result.length, 10);
  assert.ok(result.some(emoji => emoji.shortcodes[0] === "smile"));
  assert.ok(result.some(emoji => emoji.shortcodes[0] === "smiley"));
  assert.equal(searchNativeEmojis(catalog, "joy")[0].shortcodes[0], "joy");
});

test("native emoji gzip asset loads without a server rewrite", async () => {
  const payload = await readFile(
    new URL("../public/images/metadata/emoji_data.json.gz", import.meta.url),
  );
  const catalog = await fetchNativeEmojiCatalog(
    "/images/metadata/emoji_data.json.gz",
    async () => new Response(payload, { status: 200 }),
  );
  assert.ok(catalog.length > 1000);
  assert.ok(searchNativeEmojis(catalog, "grinning")[0].shortcodes.includes("grinning"));
});

test("user autocomplete includes everyone and only peers in the current channel", () => {
  const clients = [
    { id: 1, nickname: "Alice Smith", cid: "7" },
    { id: 2, nickname: "Alice Other", cid: "8" },
    { id: 3, nickname: "Smol Alias", alias: "Alice Alias", cid: "7" },
    { id: 4, nickname: "Alice Self", cid: "7", isSelf: true },
  ];
  const items = findUserAutocompleteItems(clients, "", {
    currentChannelId: "7",
    selfClientId: 4,
    copy: { everyoneDetail: "all" },
  });
  assert.deepEqual(items.map(item => item.displayName), [
    "everyone",
    "Alice Smith",
    "Smol Alias",
  ]);
  assert.equal(items[0].detailText, "all");
  assert.deepEqual(
    findUserAutocompleteItems(clients, "smol", {
      currentChannelId: "7",
      selfClientId: 4,
    }).map(item => item.id),
    ["3"],
  );
  assert.deepEqual(
    findUserAutocompleteItems(clients, "alice", {
      currentChannelId: "8",
      selfClientId: 4,
    }).map(item => item.id),
    ["2"],
  );
});

test("slash registry contains all 44 native commands and localized labels", () => {
  assert.equal(commands.length, 44);
  const zh = searchSlashCommands(commands, "", "zh", 44);
  assert.equal(zh.find(command => command.id === "h1").label, "一级标题");
  assert.equal(zh.find(command => command.id === "bold").insertion.text, "****");
  assert.equal(zh.find(command => command.id === "bold").insertion.caretOffset, 2);
});

test("slash search uses native score precedence and identifier tie breaking", () => {
  const heading = searchSlashCommands(commands, "head", "en", 10);
  assert.equal(heading[0].id, "h1");
  assert.ok(heading.some(command => command.id === "setext"));
  assert.equal(searchSlashCommands(commands, "bold", "en", 10)[0].id, "bold");
  assert.deepEqual(
    searchSlashCommands(commands, "no-such-command", "en", 10),
    [],
  );
});

test("autocomplete insertion matches native mention and keyboard semantics", () => {
  const userItem = { id: "42", displayName: "玩家 A/B" };
  const userInsertion = autocompleteInsertion("user", userItem);
  assert.deepEqual(userInsertion, {
    text: "<@42|%E7%8E%A9%E5%AE%B6%20A%2FB> ",
    caretOffset: 33,
  });
  assert.deepEqual(
    autocompleteInsertion("emoji", { shortcodes: ["joy"] }),
    { text: ":joy: ", caretOffset: 6 },
  );
  assert.deepEqual(
    autocompleteInsertion("slash", { insertion: { text: "**${cursor}**", caretOffset: 2 } }),
    { text: "**${cursor}**", caretOffset: 2 },
  );
  assert.equal(nextChatAutocompleteIndex(0, 3, -1), 2);
  assert.equal(nextChatAutocompleteIndex(2, 3, 1), 0);
  assert.deepEqual(
    applyAutocompleteInsertion("hello @Ali", { from: 6, to: 10 }, userInsertion),
    {
      value: "hello <@42|%E7%8E%A9%E5%AE%B6%20A%2FB> ",
      selectionStart: 39,
      selectionEnd: 39,
    },
  );
});
