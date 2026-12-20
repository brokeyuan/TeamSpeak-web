import assert from "node:assert/strict";
import test from "node:test";

import {
  createChannelDropAction,
  createChannelItemAction,
} from "../public/js/channel-create-request.js";

test("create subchannel nests TeamSpeak options under args", () => {
  const message = createChannelItemAction(
    { id: 12, parentID: 7 },
    { name: "Squad", password: "secret", permanent: true },
  );

  assert.deepEqual(message, {
    action: "createChannel",
    args: {
      parentId: "12",
      order: undefined,
      name: "Squad",
      password: "secret",
      permanent: true,
      semiPermanent: false,
    },
  });
  assert.equal(Object.hasOwn(message, "parentId"), false);
});

test("insert channel below keeps the selected channel as the order anchor", () => {
  const message = createChannelItemAction(
    { id: 18, parentID: 3 },
    { mode: "below", name: "Lobby", semiPermanent: true },
  );

  assert.deepEqual(message, {
    action: "createChannel",
    args: {
      parentId: "3",
      order: "18",
      name: "Lobby",
      password: "",
      permanent: false,
      semiPermanent: true,
    },
  });
});

test("insert channel below a root channel uses TeamSpeak root parent id", () => {
  const message = createChannelItemAction(
    { id: 9, parentID: 0 },
    { mode: "below", name: "Root peer" },
  );

  assert.equal(message.args.parentId, "0");
  assert.equal(message.args.order, "9");
});

test("create a root channel at the top with TeamSpeak order zero", () => {
  const message = createChannelItemAction(undefined, {
    mode: "root",
    placement: "top",
    name: "Top channel",
    password: "secret",
    permanent: true,
  });

  assert.deepEqual(message, {
    action: "createChannel",
    args: {
      parentId: "0",
      order: "0",
      name: "Top channel",
      password: "secret",
      permanent: true,
      semiPermanent: false,
    },
  });
});

test("create a root channel at the bottom without an order property", () => {
  const message = createChannelItemAction(undefined, {
    mode: "root",
    placement: "bottom",
    name: "Bottom channel",
    semiPermanent: true,
  });

  assert.deepEqual(message, {
    action: "createChannel",
    args: {
      parentId: "0",
      name: "Bottom channel",
      password: "",
      permanent: false,
      semiPermanent: true,
    },
  });
  assert.equal(Object.hasOwn(message.args, "order"), false);
});

test("channel-create dropped on the middle of a row becomes its first child", () => {
  const message = createChannelDropAction(
    { id: "12", parentID: "7", order: "18" },
    "inside",
    {
      name: "Nested",
      isPassword: true,
      password: "secret",
      permanent: false,
      semiPermanent: false,
    },
  );

  assert.deepEqual(message, {
    action: "createChannel",
    args: {
      parentId: "12",
      order: "0",
      name: "Nested",
      password: "secret",
      permanent: false,
      semiPermanent: false,
    },
  });
});

test("channel-create dropped above a row uses the target channel order anchor", () => {
  const message = createChannelDropAction(
    { id: "12", parentID: "7", order: "18" },
    "before",
    {
      name: "Before",
      isPassword: false,
      password: "must not leak",
      permanent: true,
      semiPermanent: false,
    },
  );

  assert.deepEqual(message, {
    action: "createChannel",
    args: {
      parentId: "7",
      order: "18",
      name: "Before",
      password: "",
      permanent: true,
      semiPermanent: false,
    },
  });
});

test("channel-create dropped below a row uses the target channel id anchor", () => {
  const message = createChannelDropAction(
    { id: "12", parentID: "7", order: "18" },
    "after",
    {
      name: "After",
      isPassword: false,
      permanent: false,
      semiPermanent: true,
    },
  );

  assert.equal(message.args.parentId, "7");
  assert.equal(message.args.order, "12");
  assert.equal(message.args.semiPermanent, true);
});

test("channel-create dropped on empty tree space is root Bottom", () => {
  const message = createChannelDropAction(null, "bottom", {
    name: "Root Bottom",
    isPassword: true,
    password: "secret",
    permanent: false,
    semiPermanent: false,
  });

  assert.equal(message.args.parentId, "0");
  assert.equal(Object.hasOwn(message.args, "order"), false);
  assert.equal(message.args.password, "secret");
});
