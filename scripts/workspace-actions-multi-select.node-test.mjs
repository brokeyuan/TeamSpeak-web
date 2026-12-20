import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  BAN_DURATION_MODES,
  buildMemberMultiSelectionPlan,
  freezeMemberTargets,
  memberBatchFailures,
  retainFailedMemberTargets,
  resolveBanDuration,
  runMemberBatch,
  summarizeMemberBatch,
} from "../public/js/workspace-actions.js";

const source = await readFile(new URL("../public/js/workspace-actions.js", import.meta.url), "utf8");

function member(id, overrides = {}) {
  return {
    type: 0,
    id,
    uid: `uid-${id}`,
    cid: "8",
    nickname: `Member ${id}`,
    isSelf: false,
    ...overrides,
  };
}

function permissions(...actions) {
  return { permissions: { actions } };
}

test("multi-selection freezes and deduplicates member targets at menu-open time", () => {
  const original = member(1);
  const targets = freezeMemberTargets([
    original,
    { ...original, nickname: "Duplicate" },
    member(2),
    { ...member(3), type: 1 },
  ]);

  assert.deepEqual(targets.map(target => target.id), ["1", "2"]);
  assert.ok(Object.isFrozen(targets));
  assert.ok(Object.isFrozen(targets[0]));

  original.nickname = "Changed later";
  original.cid = "99";
  assert.equal(targets[0].nickname, "Member 1");
  assert.equal(targets[0].cid, "8");
});

test("two-member plan orders sections like the native menu and partitions permissions by target", () => {
  const targets = [member(1), member(2, { cid: "9" })];
  const plan = buildMemberMultiSelectionPlan({
    targets,
    permissions: [
      permissions("moveMemberHere", "kickFromChannel", "kickFromServer"),
      permissions("kickFromChannel"),
    ],
    ownChannelId: "7",
    canWhisper: true,
  });

  assert.equal(plan.count, 2);
  assert.equal(plan.sections.find(section => section.kind === "chats").actions[0].displayCount, 2);
  assert.equal(plan.chatVisible, true);
  assert.deepEqual(plan.sections.map(section => section.kind), [
    "multi",
    "whispering",
    "chats",
    "moderation",
  ]);
  const moderation = plan.sections.find(section => section.kind === "moderation");
  const move = moderation.actions.find(action => action.kind === "moveSelected");
  const kickChannel = moderation.actions.find(action => action.kind === "kickSelectedFromChannel");
  const kickServer = moderation.actions.find(action => action.kind === "kickSelectedFromServer");
  const ban = moderation.actions.find(action => action.kind === "banSelected");

  assert.deepEqual(move.allowedTargets.map(target => target.id), ["1"]);
  assert.deepEqual(move.deniedTargets.map(target => target.id), ["2"]);
  assert.deepEqual(kickChannel.allowedTargets.map(target => target.id), ["1", "2"]);
  assert.deepEqual(kickChannel.deniedTargets, []);
  assert.deepEqual(kickServer.allowedTargets.map(target => target.id), ["1"]);
  assert.deepEqual(kickServer.deniedTargets.map(target => target.id), ["2"]);
  assert.equal(ban, undefined);
});

test("right-click representative gates moderation menu visibility per native TS6", () => {
  const targets = [
    member(1, { cid: "9" }),
    member(2, { cid: "9" }),
  ];
  const permissionsByTarget = [
    permissions("moveMemberHere", "kickFromChannel", "kickFromServer", "banMember"),
    permissions("kickFromChannel"),
  ];
  const representativePlan = buildMemberMultiSelectionPlan({
    targets,
    permissions: permissionsByTarget,
    ownChannelId: "7",
    representativeTargetId: "2",
  });
  const moderation = representativePlan.sections.find(section => section.kind === "moderation");

  assert.deepEqual(moderation.actions.map(action => action.kind), [
    "kickSelectedFromChannel",
  ]);
  assert.deepEqual(
    moderation.actions[0].allowedTargets.map(target => target.id),
    ["1", "2"],
  );

  const alternateRepresentative = buildMemberMultiSelectionPlan({
    targets,
    permissions: permissionsByTarget,
    ownChannelId: "7",
    representativeTargetId: "1",
  });
  assert.deepEqual(
    alternateRepresentative.sections
      .find(section => section.kind === "moderation")
      .actions.map(action => action.kind),
    [
      "moveSelected",
      "kickSelectedFromChannel",
      "kickSelectedFromServer",
      "banSelected",
    ],
  );
});

test("move visibility uses the representative permission even when it is in the own channel", () => {
  const targets = [
    member(1, { cid: "9" }),
    member(2, { cid: "9" }),
  ];
  const representativeTarget = member(3, { cid: "7" });
  const plan = buildMemberMultiSelectionPlan({
    targets,
    permissions: targets.map(() => permissions()),
    ownChannelId: "7",
    representativeTargetId: "3",
    representativeTarget,
    representativePermissions: permissions("moveMemberHere"),
  });
  const moderation = plan.sections.find(section => section.kind === "moderation");

  assert.deepEqual(
    moderation.actions.map(action => action.kind),
    ["moveSelected", "kickSelectedFromChannel"],
  );
});

test("channel kick remains visible when the representative lacks permission", () => {
  const targets = [member(1), member(2)];
  const permissionsByTarget = [
    permissions("kickFromChannel"),
    permissions(),
  ];
  const plan = buildMemberMultiSelectionPlan({
    targets,
    permissions: permissionsByTarget,
    ownChannelId: "7",
    representativeTargetId: "2",
  });
  const moderation = plan.sections.find(section => section.kind === "moderation");
  const kickChannel = moderation.actions.find(
    action => action.kind === "kickSelectedFromChannel",
  );

  assert.deepEqual(
    moderation.actions.map(action => action.kind),
    ["kickSelectedFromChannel"],
  );
  assert.deepEqual(kickChannel.allowedTargets.map(target => target.id), ["1"]);
  assert.deepEqual(kickChannel.deniedTargets.map(target => target.id), ["2"]);

  const allDeniedPlan = buildMemberMultiSelectionPlan({
    targets,
    permissions: targets.map(() => permissions()),
    ownChannelId: "7",
    representativeTargetId: "2",
  });
  const allDeniedKick = allDeniedPlan.sections
    .find(section => section.kind === "moderation")
    .actions.find(action => action.kind === "kickSelectedFromChannel");
  assert.deepEqual(allDeniedKick.allowedTargets, []);
  assert.deepEqual(allDeniedKick.deniedTargets.map(target => target.id), ["1", "2"]);
});

test("eleven selected members retain moderation while hiding batch chat actions", () => {
  const targets = Array.from({ length: 11 }, (_, index) => member(index + 1));
  const plan = buildMemberMultiSelectionPlan({
    targets,
    permissions: targets.map(() => permissions("kickFromChannel")),
    ownChannelId: "7",
    canWhisper: true,
  });

  assert.equal(plan.count, 11);
  assert.equal(plan.chatVisible, false);
  assert.equal(plan.sections.some(section => section.kind === "chats"), false);
  assert.equal(plan.sections.some(section => section.kind === "moderation"), true);
});

test("batch execution continues after permission denial, false results, and thrown failures", async () => {
  const targets = [member(1), member(2), member(3), member(4)];
  const attempted = [];
  const results = await runMemberBatch({
    deniedTargets: [targets[3]],
    allowedTargets: targets.slice(0, 3),
    fallbackMessage: "request failed",
    operation: async target => {
      attempted.push(target.id);
      if (String(target.id) === "2") return false;
      if (String(target.id) === "3") throw new Error("connection closed");
      return { code: 0 };
    },
  });
  const summary = summarizeMemberBatch(results);

  assert.deepEqual(summary, {
    total: 4,
    success: 1,
    denied: 1,
    failed: 2,
    messages: ["request failed", "connection closed"],
  });
  assert.deepEqual(attempted, [1, 2, 3]);
});

test("batch failures become target-specific notifications without a unified summary", () => {
  const targets = [member(1), member(2), member(3), member(4)];
  const failures = memberBatchFailures(
    targets,
    [
      { targetId: "1", status: "success" },
      { targetId: "2", status: "permissionDenied" },
      { targetId: "3", status: "failed", message: "connection closed" },
      { targetId: "4", status: "failed" },
    ],
    {
      permissionDeniedMessage: "insufficient permission",
      fallbackMessage: "request failed",
    },
  );

  assert.deepEqual(failures, [
    {
      targetId: "2",
      status: "permissionDenied",
      message: "Member 2: insufficient permission",
    },
    {
      targetId: "3",
      status: "failed",
      message: "Member 3: connection closed",
    },
    {
      targetId: "4",
      status: "failed",
      message: "Member 4: request failed",
    },
  ]);
  assert.match(source, /api\.notifyError\?\.\(failure\.message, "member-batch"\)/);
  assert.match(
    source,
    /function reportMemberBatchFailures\(targets, results\) \{[\s\S]*?\.filter\(result => result\?\.status !== "permissionDenied"\)[\s\S]*?memberBatchFailures\(targets, reportableResults/,
  );
  assert.doesNotMatch(source, /batchCompleted|batchPartial|batchAllDenied/);
  assert.doesNotMatch(source, /api\.notify\?\.\([\\s\\S]{0,160}"member-batch"/);
});

test("multi-select ban keeps base success and identity rule failures independent", async () => {
  const targets = [member(1), member(2)];
  const results = await runMemberBatch({
    allowedTargets: targets,
    fallbackMessage: "request failed",
    operation: async target => {
      if (target.id === 1) {
        return {
          banMemberResult: {
            baseSucceeded: true,
            identityRules: [
              { field: "mytsid", attempted: true, succeeded: false, code: 2568, error: "identity refused" },
              { field: "name", attempted: true, succeeded: true },
              { field: "uid", attempted: false, succeeded: false },
            ],
          },
        };
      }
      return {
        error: "base ban refused",
        banMemberResult: { baseSucceeded: false, identityRules: [] },
      };
    },
  });

  assert.deepEqual(
    results.map(result => [result.targetId, result.status]),
    [[1, "success"], [2, "failed"]],
  );
  const summary = summarizeMemberBatch(results);
  assert.equal(summary.success, 1);
  assert.equal(summary.failed, 1);
  assert.deepEqual(memberBatchFailures(targets, results, {
    identityRuleFailedMessage: "Identity ban rule {rule} failed: {message}",
    identityRuleLabels: { mytsid: "myTS ID", name: "nickname", uid: "UID" },
  }), [
    {
      targetId: "2",
      status: "failed",
      message: "Member 2: base ban refused",
    },
    {
      targetId: "1",
      status: "identityRuleFailed",
      field: "mytsid",
      message: "Member 1: Identity ban rule myTS ID failed: identity refused",
    },
  ]);
});

test("mixed password failure retry excludes members that already moved", async () => {
  const action = {
    kind: "moveSelected",
    permissionAction: "moveMemberHere",
    allowedTargets: [member("1"), member("2")],
    deniedTargets: [],
  };
  const firstAttempt = [];
  const firstResults = await runMemberBatch({
    allowedTargets: action.allowedTargets,
    operation: async target => {
      firstAttempt.push(target.id);
      return target.id === "1"
        ? { code: 0 }
        : { error: "invalid password" };
    },
  });

  retainFailedMemberTargets(action, firstResults);

  assert.deepEqual(firstAttempt, ["1", "2"]);
  assert.deepEqual(action.allowedTargets.map(target => target.id), ["2"]);
  assert.deepEqual(action.deniedTargets, []);

  const retryAttempt = [];
  const retryResults = await runMemberBatch({
    allowedTargets: action.allowedTargets,
    deniedTargets: action.deniedTargets,
    operation: async target => {
      retryAttempt.push(target.id);
      return { code: 0 };
    },
  });

  assert.deepEqual(retryAttempt, ["2"]);
  assert.deepEqual(
    retryResults.map(result => [result.targetId, result.status]),
    [["2", "success"]],
  );
});

test("password retry retains every member when the whole batch fails", async () => {
  const action = {
    kind: "moveSelected",
    permissionAction: "moveMemberHere",
    allowedTargets: [member("1"), member("2")],
    deniedTargets: [member("3")],
  };
  const results = await runMemberBatch({
    allowedTargets: action.allowedTargets,
    operation: async () => ({ error: "invalid password" }),
  });

  retainFailedMemberTargets(action, results);

  assert.deepEqual(action.allowedTargets.map(target => target.id), ["1", "2"]);
  assert.deepEqual(action.deniedTargets, []);
});

test("batch dialogs preserve native chat and moderation length limits", () => {
  const start = source.indexOf("  function openMemberMessagePopup(");
  const end = source.indexOf('  memberInputField.addEventListener("input"', start);
  assert.ok(start > 0 && end > start);
  const open = new Function("api", "openMemberInputPopup", source.slice(start, end) + "return openMemberMessagePopup;");
  let dialog;
  const show = open({ translateKey: key => key }, options => { dialog = options; });
  for (const [kind, limit, warning] of [
    ["poke", 100, false], ["message", 8192, false],
    ["kick.channel", 80, true], ["kick.server", 80, true],
  ]) {
    show(kind, { count: 3 });
    assert.equal(dialog.maxLength, limit);
    assert.equal(dialog.warning, warning);
    assert.equal(dialog.waitForResult, false);
    assert.equal(dialog.password, undefined);
  }
  show("poke", { client: { nickname: "Guest" } });
  assert.equal(dialog.waitForResult, true);
  assert.match(source, /reason\.maxLength = 80/);
});

test("ban duration modes and conversion follow the native seconds through years contract", () => {
  assert.deepEqual(
    BAN_DURATION_MODES.map(mode => [mode.label, mode.seconds]),
    [
      ["seconds", 1],
      ["minutes", 60],
      ["hours", 3600],
      ["days", 86400],
      ["weeks", 604800],
      ["months", 2592000],
      ["years", 31536000],
      ["permanent", 0],
    ],
  );
  assert.equal(resolveBanDuration("2", "604800"), 1209600);
  assert.equal(resolveBanDuration("1", "31536000"), 31536000);
  assert.equal(resolveBanDuration("", "0"), 0);
  assert.equal(resolveBanDuration("", "60"), null);
  assert.equal(resolveBanDuration("not-a-number", "60"), null);
  assert.equal(resolveBanDuration("1", "2"), null);
  assert.match(source, /amount\.maxLength = 10/);
});

test("multi-selection opens after permissions without a visible Deselect count badge", () => {
  assert.doesNotMatch(
    source,
    /const initialPlan = buildMemberMultiSelectionPlan\(\{\s*targets,\s*permissions: \[\]/s,
  );
  assert.doesNotMatch(
    source,
    /selected\.some\(member => member\.id === String\(client\.id\)\)/,
  );
  assert.doesNotMatch(
    source,
    /targets\.some\(target => target\.id === String\(client\.id\)\)/,
  );
  assert.match(
    source,
    /label: copy\("deselect"\),\s*icon: menuIcons\.deselect,\s*action: api\.clearTreeSelection/s,
  );
  assert.doesNotMatch(
    source,
    /label: copy\("deselect"\),\s*badgeCount: action\.count/s,
  );
  assert.match(source, /const request = \+\+multiSelectionRequest/);
  assert.match(source, /if \(request !== multiSelectionRequest\) return/);
  assert.match(
    source,
    /kind: "kickSelectedFromChannel",\s*label: copy\("kickFromChannel"\)/,
  );
  assert.match(
    source,
    /kind: "kickSelectedFromServer",\s*label: copy\("kickFromServer"\)/,
  );
  assert.doesNotMatch(
    source,
    /kind: "kickSelectedFrom(?:Channel|Server)",\s*label: actionLabel/,
  );
});

test("protected own-channel moves request a password and pass it to each move", () => {
  const plan = buildMemberMultiSelectionPlan({
    targets: [
      member(1, { cid: "8", isSelf: true }),
      member(2, { cid: "9" }),
    ],
    permissions: [
      { permissions: { actions: [], moveMemberHerePasswordRequired: false } },
      { permissions: { actions: ["moveMemberHere"], moveMemberHerePasswordRequired: true } },
    ],
    ownChannelId: "8",
  });
  const moderation = plan.sections.find(section => section.kind === "moderation");
  const move = moderation.actions.find(action => action.kind === "moveSelected");

  assert.equal(move.passwordRequired, true);
  assert.match(
    source,
    /action\.passwordRequired === true[\s\S]*openMovePasswordPopup\(\{[\s\S]*title:\s*copy\("moveToSelfTitle"\)/,
  );
  assert.match(
    source,
    /api\.applyAction\(\s*memberActionTarget\(target\),\s*action\.permissionAction,\s*password,?\s*\)/s,
  );
  assert.match(source, /retainOnFailure:\s*true/);
});

test("unencrypted own channels and ignore-password permission move without a dialog", () => {
  const targets = [
    member(1, { cid: "8", isSelf: true }),
    member(2, { cid: "9" }),
  ];
  for (const moveMemberHerePasswordRequired of [false, undefined]) {
    const plan = buildMemberMultiSelectionPlan({
      targets,
      permissions: [
        { permissions: { actions: [] } },
        {
          permissions: {
            actions: ["moveMemberHere"],
            ...(moveMemberHerePasswordRequired === undefined
              ? {}
              : { moveMemberHerePasswordRequired }),
          },
        },
      ],
      ownChannelId: "8",
    });
    const move = plan.sections
      .find(section => section.kind === "moderation")
      .actions.find(action => action.kind === "moveSelected");
    assert.equal(move.passwordRequired, false);
  }
});

test("multi-selection uses native Deselect and Drag icon mappings", () => {
  assert.match(source, /moveSelected: "drag_indicator"/);
  assert.match(source, /deselect: "item_close"/);
  assert.match(source, /icon: menuIcons\.deselect/);
  assert.match(source, /icon: menuIcons\.moveSelected/);
});
