import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const [source, serverInformationSource, serverInformationCss, teamspeakCss, mainSource] = await Promise.all([
  readFile(new URL("../public/js/server-event-model.js", import.meta.url), "utf8"),
  readFile(new URL("../public/js/server-information.js", import.meta.url), "utf8"),
  readFile(new URL("../public/css/server-information.css", import.meta.url), "utf8"),
  readFile(new URL("../public/css/teamspeak.css", import.meta.url), "utf8"),
  readFile(new URL("../public/js/main.js", import.meta.url), "utf8"),
]);

function loadModel({ commonJs = false } = {}) {
  const context = { console };
  if (commonJs) context.module = { exports: {} };
  vm.runInNewContext(source, context, { filename: "server-event-model.js" });
  return commonJs ? context.module.exports : context.TeamSpeakServerEventModel;
}

const model = loadModel();

function event(id, type, extra = {}) {
  return { id, type, title: `Event ${id}`, ...extra };
}

test("exports the native event IDs and page-size contract through both entry points", () => {
  const commonJsModel = loadModel({ commonJs: true });
  assert.deepEqual(
    Array.from(model.EVENT_TYPE_NAMES),
    [
      "None",
      "ClientConnected",
      "ClientDisconnected",
      "ClientKicked",
      "ClientBanned",
      "ClientMoved",
      "ClientRenamed",
      "ChannelCreated",
      "ChannelDeleted",
      "ChannelEdited",
      "ChannelMoved",
      "ServerGroupAdded",
      "ServerGroupRemoved",
      "ChannelGroupAssigned",
      "ServerEdited",
      "ServerMessage",
    ],
  );
  assert.equal(model.EVENT_TYPE.None, 0);
  assert.equal(model.EVENT_TYPE.ServerMessage, 15);
  assert.deepEqual(Array.from(model.DEFAULT_FILTER_TYPES), Array.from({ length: 15 }, (_, index) => index + 1));
  assert.deepEqual(Array.from(model.PAGE_SIZES), [10, 25, 50, 100, 250, 500, 1000]);
  assert.equal(model.DEFAULT_PAGE_SIZE, 50);
  assert.equal(model.SCROLL_TOP_THRESHOLD, 6);
  assert.equal(commonJsModel.EVENT_TYPE.ChannelMoved, 10);
});

test("uses newest-page-first pagination and chronological order inside a page", () => {
  const sourceEvents = Array.from({ length: 25 }, (_, index) => event(index + 1, 1));
  const newestPage = model.selectServerLogPage(sourceEvents, {
    pageIndex: 0,
    pageSize: 10,
  });
  assert.deepEqual(newestPage.events.map(item => item.id), [16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  assert.equal(newestPage.currentIndex, 0);
  assert.equal(newestPage.totalItems, 25);
  assert.equal(newestPage.totalPages, 3);
  assert.equal(newestPage.firstItemNumber, 1);
  assert.equal(newestPage.lastItemNumber, 10);
  assert.equal(newestPage.hasNextPage, true);

  const oldestPage = model.selectServerLogPage(sourceEvents, {
    pageIndex: 2,
    pageSize: 10,
  });
  assert.deepEqual(oldestPage.events.map(item => item.id), [1, 2, 3, 4, 5]);
  assert.equal(oldestPage.hasPreviousPage, true);
  assert.equal(oldestPage.hasNextPage, false);
  assert.deepEqual(sourceEvents.map(item => item.id), Array.from({ length: 25 }, (_, index) => index + 1));
});

test("filters event types and excludes the None sentinel by default", () => {
  const events = [
    event(1, 0),
    event(2, 1),
    event(3, 2),
    event(4, 15),
  ];
  assert.deepEqual(model.filterServerEvents(events).map(item => item.id), [4, 3, 2]);
  assert.deepEqual(model.filterServerEvents(events, {
    filterTypes: ["ClientConnected", 15],
  }).map(item => item.id), [4, 2]);
});

test("searches titles case-insensitively and invoker/victim identities by exact equality", () => {
  const events = [
    event(1, 1, { title: "Alice Connected" }),
    event(2, 2, { title: "Other", victim: { uid: "UID-42" } }),
    event(3, 3, {
      title: "Other",
      invoker: { properties: { myteamspeakId: "MY-7" } },
    }),
    event(4, 4, { title: "Other", invoker: { properties: { metaData: "meta-9" } } }),
    event(5, 5, { title: "Other", channel: { uid: "IGNORED-9" } }),
    event(6, 6, { title: "Other", invoker: { myteamspeakId: "TOP-LEVEL-6" } }),
  ];

  assert.deepEqual(model.filterServerEvents(events, { search: "aLiCe" }).map(item => item.id), [1]);
  assert.deepEqual(model.filterServerEvents(events, { search: "UID-42" }).map(item => item.id), [2]);
  assert.deepEqual(model.filterServerEvents(events, { search: "MY-7" }).map(item => item.id), [3]);
  assert.deepEqual(model.filterServerEvents(events, { search: "meta-9" }).map(item => item.id), [4]);
  assert.deepEqual(model.filterServerEvents(events, { search: "UID-4" }).map(item => item.id), []);
  assert.deepEqual(model.filterServerEvents(events, { search: "IGNORED-9" }).map(item => item.id), []);
  assert.deepEqual(model.filterServerEvents(events, { search: "TOP-LEVEL-6" }).map(item => item.id), []);
  assert.deepEqual(model.filterServerEvents(events, { search: "alice" }).map(item => item.id), [1]);
});

test("does not trim search text and lets a space bypass type and query filters", () => {
  const events = [
    event(1, 0, {
      title: "Hidden None",
      invoker: { type: "SERVERQUERY", properties: { type: "SERVERQUERY" } },
    }),
    event(2, 5, {
      title: "Visible Query",
      invoker: { type: "SERVERQUERY", properties: { type: "SERVERQUERY" } },
    }),
  ];

  assert.deepEqual(model.filterServerEvents(events, {
    search: " ",
    filterTypes: [],
    showQueries: false,
  }).map(item => item.id), [2, 1]);
  assert.deepEqual(model.filterServerEvents(events, {
    search: " hidden ",
    filterTypes: [],
    showQueries: false,
  }).map(item => item.id), []);
});

test("keeps the native distinction between filter-menu and event-row colors", () => {
  assert.equal(model.eventFilterColor("ClientMoved"), "red");
  assert.equal(model.eventRowColor("ClientMoved"), "cyan");
  assert.equal(model.eventFilterColor("ServerMessage"), "white");
  assert.equal(model.eventRowColor("ServerMessage"), "turquoise");
  assert.equal(model.eventFilterColor(-1), "global");
  assert.equal(model.eventFilterColor("ChannelEdited"), "orange");
  assert.equal(model.eventRowColor("ChannelEdited"), "orange");
});

test("uses SettingsDebug only for the settings-menu query toggle", () => {
  assert.match(
    serverInformationSource,
    /const queriesItem = eventSettingItem\(text\.showQueries,[\s\S]*?icon:\s*"settings_debug", accessory:\s*"check"/,
  );
  assert.match(
    serverInformationSource,
    /const filterQueriesItem = eventSettingItem\(text\.showQueries,[\s\S]*?icon:\s*"delay_high", accessory:\s*"check"/,
  );
});

test("models the native auto-scroll timing and preserves the query-toggle accessory defect", () => {
  assert.match(
    serverInformationSource,
    /function onServerEvent\(\) \{[\s\S]*?renderEvents\(\{ autoScroll: true \}\);/,
  );
  assert.match(
    serverInformationSource,
    /const autoScrollItem = eventSettingItem\(text\.autoScroll,[\s\S]*?onAccessory: toggleQueries,/,
  );
  assert.doesNotMatch(
    serverInformationSource,
    /eventSearch\.addEventListener\("input"[\s\S]{0,300}?autoScroll:\s*true/,
  );
  assert.equal(
    (serverInformationSource.match(/renderEvents\(\{ autoScroll: true \}\)/g) ?? []).length,
    1,
  );
});

test("exposes coherent menu, page and mention accessibility semantics", () => {
  assert.match(
    serverInformationSource,
    /eventSettingsButton\.setAttribute\("aria-expanded", "false"\)/,
  );
  assert.match(
    serverInformationSource,
    /eventSettingsButton\.setAttribute\("aria-expanded", String\(eventSettingsOpen\)\)/,
  );
  assert.match(
    serverInformationSource,
    /eventSettingsMenu\.setAttribute\("role", "menu"\)/,
  );
  assert.match(
    serverInformationSource,
    /primary\.setAttribute\("role", options\.accessory === "check" \? "menuitemcheckbox" : "menuitem"\)/,
  );
  assert.match(
    serverInformationSource,
    /const eventFirst = button\(text\.firstPage, \(\) => setEventPage\(0\), "navigation_first", true\)/,
  );
  assert.match(
    serverInformationSource,
    /mention\.tabIndex = 0;[\s\S]*?mention\.setAttribute\("role", "button"\);[\s\S]*?mention\.setAttribute\("aria-haspopup", "menu"\);/,
  );
  assert.match(
    serverInformationSource,
    /makeRenderedMentionsKeyboardAccessible\(messageBody\)/,
  );
});

test("reads the native versioned filter object while keeping legacy arrays compatible", () => {
  const native = model.filterTypesFromStored({
    version: 1,
    data: [
      { eventId: 1, showEvent: false },
      { eventId: 5, showEvent: false },
      { eventId: 15, showEvent: true },
    ],
  });
  assert.equal(native.has(1), false);
  assert.equal(native.has(5), false);
  assert.equal(native.has(15), true);
  assert.equal(native.has(7), true);

  assert.deepEqual(Array.from(model.filterTypesFromStored([1, 5])), [1, 5]);
  assert.deepEqual(
    Array.from(model.filterTypesFromStored({})),
    Array.from(model.DEFAULT_FILTER_TYPES),
  );
  assert.equal(model.filterServerEvents([event(1, 1)], {
    filterTypes: model.filterTypesFromStored({}),
  }).length, 1);
});

test("serializes every native event filter with version and query capability", () => {
  const value = model.serializeServerLogFilter(new Set([1, 5]), {
    showQueryClients: false,
    filterNames: Array.from({ length: 15 }, (_, index) => `Filter ${index + 1}`),
  });
  assert.equal(value.version, 1);
  assert.equal(value.data.length, 15);
  assert.equal(value.data[0].eventId, 1);
  assert.equal(value.data[0].showEvent, true);
  assert.equal(value.data[0].showQueryClients, false);
  assert.equal(value.data[0].filterName, "Filter 1");
  assert.equal(value.data[1].showEvent, false);
  assert.equal(value.data[14].eventId, 15);
});

test("search bypasses event-type and query-client filters", () => {
  const events = [
    event(1, 0, {
      title: "Hidden None",
      invoker: { type: "SERVERQUERY", properties: { type: "SERVERQUERY" } },
    }),
    event(2, 5, {
      title: "Visible Query",
      invoker: { type: "SERVERQUERY", properties: { type: "SERVERQUERY" } },
    }),
  ];

  assert.deepEqual(model.filterServerEvents(events, {
    search: "hidden",
    filterTypes: [1],
    showQueries: false,
  }).map(item => item.id), [1]);
  assert.deepEqual(model.filterServerEvents(events, {
    search: "visible",
    filterTypes: [1],
    showQueries: false,
  }).map(item => item.id), [2]);
});

test("query filtering checks only the invoker type", () => {
  const events = [
    event(1, 1, {
      invoker: { type: "SERVERQUERY", properties: { type: "SERVERQUERY" } },
      victim: { type: "CLIENT", properties: { type: "CLIENT" } },
    }),
    event(2, 2, {
      invoker: { type: "CLIENT", properties: { type: "CLIENT" } },
      victim: { type: "SERVERQUERY", properties: { type: "SERVERQUERY" } },
    }),
    event(3, 3, { title: "SERVERQUERY", metadata: "SERVERQUERY" }),
    event(4, 4),
  ];

  assert.deepEqual(model.filterServerEvents(events, { showQueries: false }).map(item => item.id), [4, 3, 2]);
  assert.deepEqual(model.filterServerEvents(events, { showQueries: true }).map(item => item.id), [4, 3, 2, 1]);
});

test("query connect, disconnect and move events follow the showQueries setting", () => {
  const query = {
    id: 17,
    nickname: "query",
    uid: "",
    type: model.QUERY_CLIENT_TYPE,
    properties: { type: model.QUERY_CLIENT_TYPE },
  };
  const events = [
    event(1, model.EVENT_TYPE.ClientConnected, { invoker: query, victim: query }),
    event(2, model.EVENT_TYPE.ClientDisconnected, { invoker: query, victim: query }),
    event(3, model.EVENT_TYPE.ClientMoved, { invoker: query, victim: query }),
  ];

  assert.deepEqual(model.filterServerEvents(events, {
    showQueries: false,
  }).map(item => item.id), []);
  assert.deepEqual(model.filterServerEvents(events, {
    showQueries: true,
  }).map(item => item.id), [3, 2, 1]);
});

test("selectEventInvoker falls back to the victim when no explicit invoker exists", () => {
  const victim = { id: 8, nickname: "Disconnected client", uid: "victim-uid" };
  assert.equal(model.selectEventInvoker(undefined, victim), victim);
  assert.equal(model.selectEventInvoker({}, victim), victim);
  assert.equal(model.selectEventInvoker({
    id: undefined,
    nickname: "",
    uid: "",
  }, victim), victim);
  const explicit = { id: 9, nickname: "Invoker", uid: "invoker-uid" };
  assert.equal(model.selectEventInvoker(explicit, victim), explicit);
});

test("classifies client moves with the native branch and template priority", () => {
  const plain = value => JSON.parse(JSON.stringify(value));
  const move = options => model.classifyClientMove({
    type: 1,
    ...options,
  });

  assert.deepEqual(plain(move({
    isOwnClient: true,
    hasOldChannel: true,
    hasNewChannel: true,
    pendingScrollToTempChannel: true,
  })), { event: model.EVENT_TYPE.ClientMoved, template: "switched" });
  assert.deepEqual(plain(move({
    isOwnClient: true,
    type: model.CLIENT_MOVE_TYPE.KickFromChannel,
    hasOldChannel: true,
    reason: "No",
  })), { event: model.EVENT_TYPE.ClientKicked, template: "kickedChannelReason" });
  assert.deepEqual(plain(move({
    isOwnClient: true,
    hasNewChannel: true,
  })), { event: model.EVENT_TYPE.ClientMoved, template: "movedBy" });
  assert.deepEqual(plain(move({
    type: model.CLIENT_MOVE_TYPE.KickFromServer,
    hasInvoker: true,
    hasNewChannel: true,
  })), { event: model.EVENT_TYPE.ClientKicked, template: "kickedServer" });
  assert.deepEqual(plain(move({
    type: model.CLIENT_MOVE_TYPE.BanFromServer,
    hasInvoker: true,
    reason: "Test",
  })), { event: model.EVENT_TYPE.ClientBanned, template: "bannedReason" });
  assert.deepEqual(plain(move({
    hasInvoker: true,
    hasNewChannel: true,
  })), { event: model.EVENT_TYPE.ClientMoved, template: "movedBy" });
  assert.deepEqual(plain(move({
    hasOldChannel: true,
    hasNewChannel: true,
  })), { event: model.EVENT_TYPE.ClientMoved, template: "switchedTo" });
  assert.deepEqual(plain(move({
    type: model.CLIENT_MOVE_TYPE.Timeout,
    hasOldChannel: true,
  })), { event: model.EVENT_TYPE.ClientDisconnected, template: "timeout" });
  assert.deepEqual(plain(move({
    hasOldChannel: true,
    reason: "Network",
  })), { event: model.EVENT_TYPE.ClientDisconnected, template: "disconnectedReason" });
  assert.deepEqual(plain(move({
  })), { event: model.EVENT_TYPE.ClientConnected, template: "connected" });
  assert.equal(model.classifyClientMove({
    type: 0,
    hasOldChannel: true,
    hasNewChannel: true,
  }), null);
});

test("classifies reasonIDs 4/5/6/3 with the native leave templates", () => {
  const plain = value => JSON.parse(JSON.stringify(value));

  assert.deepEqual(plain(model.classifyClientLeave({
    reasonID: 4,
    reason: "channel rule",
  })), {
    event: model.EVENT_TYPE.ClientKicked,
    template: "kickedChannelReason",
  });
  assert.deepEqual(plain(model.classifyClientLeave({
    reasonID: 4,
  })), {
    event: model.EVENT_TYPE.ClientKicked,
    template: "kickedChannel",
  });
  assert.deepEqual(plain(model.classifyClientLeave({
    reasonID: 5,
    reason: "server rule",
  })), {
    event: model.EVENT_TYPE.ClientKicked,
    template: "kickedServerReason",
  });
  assert.deepEqual(plain(model.classifyClientLeave({
    reasonID: 5,
  })), {
    event: model.EVENT_TYPE.ClientKicked,
    template: "kickedServer",
  });
  assert.deepEqual(plain(model.classifyClientLeave({
    reasonID: 6,
    reason: "ban rule",
  })), {
    event: model.EVENT_TYPE.ClientBanned,
    template: "bannedReason",
  });
  assert.deepEqual(plain(model.classifyClientLeave({
    reasonID: 3,
    reason: "ignored for timeout",
  })), {
    event: model.EVENT_TYPE.ClientDisconnected,
    template: "timeout",
  });
  assert.deepEqual(plain(model.classifyClientLeave({
    reasonID: 0,
    reason: "network",
  })), {
    event: model.EVENT_TYPE.ClientDisconnected,
    template: "disconnectedReason",
  });
});

test("uses a six-pixel movement gate for event mentions", () => {
  const start = { clientX: 10, clientY: 20 };
  assert.equal(model.mentionMovementExceeded(start, { clientX: 15.9, clientY: 25.9 }), false);
  assert.equal(model.mentionMovementExceeded(start, { clientX: 16, clientY: 20 }), true);
  assert.equal(model.mentionMovementExceeded(start, { clientX: 10, clientY: 26 }), true);
});

test("event filter colors live on the rendered SVG and rotate exactly 90 degrees", () => {
  assert.match(serverInformationSource, /leading\.classList\.add\("server-information-events-settings-leading", "tsv-icon"\)/);
  assert.match(serverInformationSource, /leading\.classList\.add\(options\.colorClass\)/);
  assert.match(serverInformationCss, /transition:\s*transform\s+\.1s\s+ease-out/);
  assert.match(serverInformationCss, /transform:\s*rotate\(90deg\)/);
});

test("uses the native empty state, page-input width formula and search Escape behavior", () => {
  assert.match(serverInformationSource, /empty\.textContent = text\.noResults/);
  assert.doesNotMatch(serverInformationSource, /make\("strong", "", text\.noEvents\)/);
  assert.match(serverInformationSource, /style\.width = `\$\{eventPageInputDraft\.length \+ 2\}ch`/);
  assert.match(
    serverInformationSource,
    /if \(event\.key === "Escape"\) \{[\s\S]*?renderEvents\(\);\s*\}/,
  );
  assert.doesNotMatch(
    serverInformationSource,
    /renderEvents\(\);\s*eventSearch\.blur\(\);/,
  );
  assert.match(serverInformationCss, /\.server-information-events-page-input\s*\{[\s\S]*?min-width:\s*5ch;/);
});

test("applies the final native ServerLog row cascade and theme colors", () => {
  assert.match(
    serverInformationCss,
    /\.serverlog-entries\.ts-server-logs-list\s*\{[\s\S]*?margin:\s*0 0 8px;[\s\S]*?border-radius:\s*var\(--tsv-border-radius,\s*4px\);[\s\S]*?background:\s*transparent;[\s\S]*?line-height:\s*normal;/,
  );
  assert.match(
    serverInformationCss,
    /\.server-information-events-list\s*\{[\s\S]*?margin:\s*0;[\s\S]*?padding:\s*0;[\s\S]*?border-radius:\s*0;[\s\S]*?line-height:\s*normal;/,
  );
  assert.match(
    serverInformationCss,
    /\.server-information-events-list > li\s*\{[\s\S]*?flex-direction:\s*column-reverse;[\s\S]*?align-items:\s*flex-start;[\s\S]*?margin:\s*var\(--tsv-padding-v-large,\s*16px\) 0;[\s\S]*?padding:\s*var\(--tsv-padding-v-minimal,\s*2px\) var\(--tsv-padding-h,\s*20px\);/,
  );
  assert.match(
    serverInformationCss,
    /> li::before\s*\{[\s\S]*?width:\s*4px;[\s\S]*?border-radius:\s*1px;/,
  );
  assert.match(
    serverInformationCss,
    /> li\.ts-event-green::before\s*\{[\s\S]*?background:\s*var\(--tsv-accept-color/,
  );
  assert.doesNotMatch(
    serverInformationCss,
    /--tsv-font-size-minimal:\s*13px;\s*\n\s*--tsv-font-size-small:\s*13px;/,
  );
  assert.doesNotMatch(serverInformationCss, /#df0f0f|#f75413/i);
  assert.match(
    serverInformationCss,
    /\.server-information-events-list \.time\s*\{[\s\S]*?padding:\s*0;[\s\S]*?color:\s*var\(--ts-secondary-font-color/,
  );
  assert.match(
    serverInformationCss,
    /\.server-information-events-list \.ts-server-logs-text\s*\{[\s\S]*?line-height:\s*19\.3333333px;/,
  );
  assert.match(
    serverInformationCss,
    /\.server-information-events-list > li\s*\{[\s\S]*?color:\s*var\(--tsv-font-color\);/,
  );
  assert.match(
    teamspeakCss,
    /:root\[data-theme="dark"\][\s\S]*?--tsv-accept-color:\s*#13f78d;[\s\S]*?--tsv-contrast-color:\s*#f5f6f6;[\s\S]*?--tsv-item-accessory-color:\s*#595959;/,
  );
  assert.match(
    teamspeakCss,
    /:root\[data-theme="light"\][\s\S]*?--tsv-item-accessory-color:\s*#636363;/,
  );
  assert.match(teamspeakCss, /:root\[data-theme="light"\][\s\S]*?--tsv-error-color:\s*#df0f0f;/);
  assert.match(teamspeakCss, /:root\[data-theme="light"\][\s\S]*?--tsv-away-color:\s*#f75413;/);
  assert.match(teamspeakCss, /:root\[data-theme="light"\][\s\S]*?--tsv-deviant-bg:\s*#d3d5de;/);
  assert.match(teamspeakCss, /:root\[data-theme="dark"\][\s\S]*?--tsv-deviant-bg:\s*#1e2538;/);
  assert.match(
    teamspeakCss,
    /--ts-context-menu-background:\s*rgb\(20 23 32 \/ 85%\)/,
  );
});

test("uses the native text input component tree for ServerLog search", () => {
  assert.match(serverInformationSource, /make\("div", "ts-text-input-box server-information-events-search-box"\)/);
  assert.match(serverInformationSource, /ts-text-input-box-inner hideDisclosure hideDelete hideReveal/);
  assert.match(serverInformationSource, /make\("div", "ts-input-wrapper"\)/);
  assert.match(serverInformationSource, /make\("input", "ts-input server-information-events-search"\)/);
  assert.match(serverInformationCss, /\.server-information-events-search-box\s*\{[\s\S]*?width:\s*207px;/);
  assert.match(serverInformationCss, /\.server-information-events-search\s*\{[\s\S]*?border-radius:\s*100px;/);
  assert.match(serverInformationCss, /padding:\s*12px\s+5px\s+12px\s+10px;/);
});

test("historical event parts keep snapshots and their template slot", () => {
  assert.match(source, /function mentionMovementExceeded/);
  assert.match(mainSource, /const snapshot = serverEventClient\(value\)/);
  assert.match(mainSource, /serverGroupDetails:/);
  assert.match(mainSource, /resolveEventMemberIdentity\(\s*state\.clients,/);
  assert.doesNotMatch(mainSource, /eventRecordSnapshot\(record, target\)/);
  assert.match(
    serverInformationSource,
    /\.\.\.part,[\s\S]*id:\s*hasTargetId \? Number\(part\.targetId\) : undefined/,
  );
});

test("UID-only historical client mentions stay interactive without guessing a CLID", () => {
  assert.match(
    serverInformationSource,
    /part\?\.kind === "client" && \(hasTargetId \|\| part\.uid\)/,
  );
  assert.match(
    serverInformationSource,
    /if \(!hasTargetId && !\(part\?\.kind === "client" && part\?\.uid\)\) return;/,
  );
});

  test("client moves update membership and channel chat before native server events", () => {
  const start = mainSource.indexOf('case "clientMoved":');
  const end = mainSource.indexOf('case "clientTalking":', start);
  assert.ok(start >= 0 && end > start);
  const block = mainSource.slice(start, end);
  const currentChannel = block.indexOf("const currentChannelId = pendingMoveSourceCid ?? state.cid;");
  const membership = block.indexOf("if (client) client.cid = msg.cid;");
  const chat = block.indexOf("addChatLine({");
    const voice = block.indexOf("applyVoiceChannel(msg.cid);");
    const serverEvent = block.indexOf("recordServerEvent(classification.event");
    const notification = block.indexOf("notificationPlayed = playNotification(");
  const render = block.indexOf("renderClients();", notification);

  assert.ok(currentChannel >= 0);
  assert.ok(membership > currentChannel);
    assert.ok(chat > membership);
    assert.ok(voice > chat);
    assert.ok(serverEvent > voice);
  assert.ok(notification > chat);
  assert.ok(render > notification);
  assert.match(
    block,
    /pendingSelfMoveOrigin[\s\S]*?pendingSelfMoveOrigin\.targetCid[\s\S]*?pendingSelfMoveOrigin\.sourceCid/,
  );
  assert.match(
    block,
    /memberMovedChatMessageKey\(\{[\s\S]*?currentChannelId,[\s\S]*?\}\)/,
  );
  assert.match(
    block,
      /addChatLine\(\{[\s\S]*?cid:\s*currentChannelId,[\s\S]*?\},\s*chatKeyForChannel\(currentChannelId\)\)/,
  );
});

test("normalizes invalid page indexes and page sizes", () => {
  const events = Array.from({ length: 51 }, (_, index) => event(index + 1, 1));
  assert.equal(model.normalizePageSize(30), 50);
  assert.equal(model.selectServerLogPage(events, { pageIndex: -1 }).currentIndex, 0);
  assert.equal(model.selectServerLogPage(events, { pageIndex: 1.5 }).currentIndex, 0);
  assert.equal(model.selectServerLogPage(events, { pageIndex: 999 }).currentIndex, 1);

  const empty = model.selectServerLogPage([], { pageIndex: 12 });
  assert.equal(empty.currentIndex, 0);
  assert.equal(empty.totalPages, 0);
  assert.equal(empty.firstItemNumber, 0);
  assert.deepEqual(empty.events, []);
});
