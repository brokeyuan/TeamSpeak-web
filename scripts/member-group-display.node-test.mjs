import assert from "node:assert/strict";
import test from "node:test";
import { memberGroupDisplay } from "../public/js/member-group-display.js";

const server = new Map([
  ["1", { id: "1", name: "Before", nameMode: 1, iconId: 100 }],
  ["2", { id: "2", name: "After", nameMode: 2, iconId: 200 }],
  ["3", { id: "3", name: "Hidden", nameMode: 0 }],
]);
const channel = new Map([
  ["9", { id: "9", name: "Channel First", nameMode: 1, iconId: 300 }],
]);

test("matches TS6 server-group and channel-group name ordering", () => {
  const result = memberGroupDisplay({
    serverGroups: ["1", "2", "3"],
    channelGroupId: "9",
  }, server, channel);

  assert.deepEqual(result.serverGroupDetails.map(group => group.id), ["1", "2", "3"]);
  assert.deepEqual(result.groupNamesBefore.map(group => group.name), ["Channel First", "Before"]);
  assert.deepEqual(result.groupNamesAfter.map(group => group.name), ["After"]);
  assert.equal(result.channelGroupDetails[0].iconId, 300);
});

test("keeps icon-less groups available for name-mode rendering", () => {
  const result = memberGroupDisplay({
    serverGroups: [{ id: "3", name: "Hidden", nameMode: 0 }],
    channelGroupId: "9",
  }, server, channel);

  assert.equal(result.serverGroupDetails.length, 1);
  assert.equal(result.serverGroupDetails[0].iconId, undefined);
  assert.deepEqual(result.groupNamesBefore.map(group => group.id), ["9"]);
});

test("ignores malformed group entries and preserves source order", () => {
  const result = memberGroupDisplay({
    serverGroups: ["2", "", { id: "" }, "1"],
    channelGroupId: "missing",
  }, server, channel);

  assert.deepEqual(result.serverGroupDetails.map(group => group.id), ["2", "1"]);
  assert.deepEqual(result.groupNamesAfter.map(group => group.id), ["2"]);
  assert.deepEqual(result.groupNamesBefore.map(group => group.id), ["1"]);
  assert.deepEqual(result.channelGroupDetails, []);
});
