import assert from "node:assert/strict";
import test from "node:test";

import {
  EXPLICIT_CLICK_KIND,
  createExplicitClickController,
} from "../public/js/explicit-click.js";
import {
  NOTIFICATION_EVENT_SUBTYPES,
  NOTIFICATION_EVENT_TYPES,
  notificationSoundForNativePair,
} from "../public/js/notification-sounds.js";

function setup() {
  const events = [];
  const scheduled = new Map();
  let nextTimer = 1;
  const controller = createExplicitClickController({
    dispatch: event => events.push(event),
    schedule(callback, delay) {
      const timer = nextTimer++;
      scheduled.set(timer, { callback, delay });
      return timer;
    },
    cancel(timer) {
      scheduled.delete(timer);
    },
  });
  return {
    controller,
    events,
    scheduled,
    fire(timer) {
      const entry = scheduled.get(timer);
      assert.ok(entry, `timer ${timer} is not pending`);
      scheduled.delete(timer);
      entry.callback();
    },
  };
}

test("普通首击立即发送 Single，300ms 后只发送 SingleExplicit", () => {
  const { controller, events, scheduled, fire } = setup();
  const row = {};
  const event = { shiftKey: false, metaKey: false, ctrlKey: false };

  assert.equal(controller.click(row, event), EXPLICIT_CLICK_KIND.Single);
  assert.deepEqual(events.map(entry => entry.kind), ["Single"]);
  assert.equal(scheduled.size, 1);
  assert.equal([...scheduled.values()][0].delay, 300);

  fire([...scheduled.keys()][0]);
  assert.deepEqual(events.map(entry => entry.kind), ["Single", "SingleExplicit"]);
  assert.equal(controller.hasPending(row), false);
});

test("300ms 内第二击取消 SingleExplicit 并发送一次 Double", () => {
  const { controller, events, scheduled } = setup();
  const row = {};
  const event = { shiftKey: false, metaKey: false, ctrlKey: false };

  controller.click(row, event);
  controller.click(row, event);

  assert.deepEqual(events.map(entry => entry.kind), ["Single", "Double"]);
  assert.equal(scheduled.size, 0);
  assert.equal(controller.hasPending(row), false);
});

test("300ms 内快速双击只加入频道一次并路由一次 channel_switched", () => {
  const joins = [];
  const sounds = [];
  const controller = createExplicitClickController({
    delayMs: 300,
    dispatch({ kind }) {
      if (kind !== EXPLICIT_CLICK_KIND.Double) return;
      joins.push("channel-11");
      const sound = notificationSoundForNativePair([
        NOTIFICATION_EVENT_TYPES.clientMove,
        NOTIFICATION_EVENT_SUBTYPES.switchedChannel,
      ]);
      if (sound) sounds.push(sound);
    },
    schedule() {
      return 1;
    },
    cancel() {},
  });
  const row = {};
  const event = { shiftKey: false, metaKey: false, ctrlKey: false };

  controller.click(row, event);
  controller.click(row, event);

  assert.deepEqual(joins, ["channel-11"]);
  assert.deepEqual(sounds, ["channel_switched"]);
});

test("修饰键发送原版事件并只取消当前元素的计时器", () => {
  const { controller, events, fire } = setup();
  const first = {};
  const second = {};
  const plain = { shiftKey: false, metaKey: false, ctrlKey: false };

  controller.click(first, plain);
  controller.click(second, plain);
  const firstTimer = [...controller.hasPending(first) ? [1] : []][0];
  const secondTimer = 2;

  controller.click(first, { ...plain, ctrlKey: true });
  controller.click(first, { ...plain, metaKey: true });
  controller.click(first, { ...plain, shiftKey: true, metaKey: true, ctrlKey: true });

  assert.deepEqual(
    events.map(entry => entry.kind),
    ["Single", "Single", "Control", "Meta", "Shift"],
  );
  assert.equal(controller.hasPending(first), false);
  assert.equal(controller.hasPending(second), true);
  assert.equal(firstTimer, 1);

  fire(secondTimer);
  assert.equal(events.at(-1).kind, "SingleExplicit");
});

test("中键仅接受 which=2 的 mouseup", () => {
  const { controller, events } = setup();
  const row = {};

  assert.equal(controller.middle(row, { which: 1 }), null);
  assert.equal(controller.middle(row, { which: 2 }), EXPLICIT_CLICK_KIND.Middle);
  assert.deepEqual(events.map(entry => entry.kind), ["Middle"]);
});

test("clear 和 clearAll 只取消各自计时器", () => {
  const { controller, events, scheduled, fire } = setup();
  const first = {};
  const second = {};
  const plain = { shiftKey: false, metaKey: false, ctrlKey: false };

  controller.click(first, plain);
  controller.click(second, plain);
  assert.equal(controller.clear(first), true);
  assert.equal(controller.clear(first), false);
  assert.equal(scheduled.size, 1);
  fire(2);
  assert.deepEqual(events.map(entry => entry.kind), ["Single", "Single", "SingleExplicit"]);
  assert.equal(events.at(-1).element, second);

  controller.click(first, plain);
  controller.clearAll();
  assert.equal(scheduled.size, 0);
});
