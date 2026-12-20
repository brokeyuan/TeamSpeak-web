import assert from "node:assert/strict";
import test from "node:test";
import {
  AUDIO_DEVICE_ROLE,
  audioDeviceRoleIsAvailable,
  createAudioDeviceDirectory,
} from "../public/js/audio-devices.js";

class FakeMediaDevices {
  #listeners = new Set();

  constructor(devices = []) {
    this.devices = devices;
    this.enumerateCalls = 0;
  }

  async enumerateDevices() {
    this.enumerateCalls += 1;
    return this.devices.map(device => ({ ...device }));
  }

  addEventListener(type, listener) {
    if (type === "devicechange") this.#listeners.add(listener);
  }

  removeEventListener(type, listener) {
    if (type === "devicechange") this.#listeners.delete(listener);
  }

  emitDeviceChange() {
    for (const listener of this.#listeners) listener();
  }

  listenerCount() {
    return this.#listeners.size;
  }
}

function device(deviceId, kind, label) {
  return { deviceId, kind, label, groupId: "" };
}

test("one media-device catalogue supplies input, output and notification devices", async () => {
  const mediaDevices = new FakeMediaDevices([
    device("default", "audioinput", "System microphone"),
    device("mic-1", "audioinput", "Desk microphone"),
    device("default", "audiooutput", "System speakers"),
    device("out-1", "audiooutput", "Headphones"),
    device("camera-1", "videoinput", "Camera"),
  ]);
  const directory = createAudioDeviceDirectory({ mediaDevices });

  const state = await directory.refresh();

  assert.deepEqual(
    state.input.devices.map(item => [item.id, item.name, item.kind]),
    [
      ["", "Default device", "pseudo"],
      ["mic-1", "Desk microphone", "audioinput"],
    ],
  );
  assert.equal(state.input.defaultDeviceName, "System microphone");
  assert.deepEqual(
    state.output.devices.map(item => [item.id, item.name]),
    [
      ["", "Default device"],
      ["out-1", "Headphones"],
    ],
  );
  assert.equal(state.output.defaultDeviceName, "System speakers");
  assert.deepEqual(
    state.notification.devices.map(item => [item.id, item.name]),
    [
      ["voice", "Use playback device"],
      ["", "Default device"],
      ["none", "None"],
      ["out-1", "Headphones"],
    ],
  );
  assert.equal(state.input.selectedId, "");
  assert.equal(state.notification.selectedId, "voice");
  assert.equal(audioDeviceRoleIsAvailable(state.input), true);
  assert.equal(audioDeviceRoleIsAvailable(state.output), true);
});

test("the default pseudo device is unavailable when no real device exists", async () => {
  const directory = createAudioDeviceDirectory({
    mediaDevices: new FakeMediaDevices([]),
  });

  const state = await directory.refresh();

  assert.equal(state.input.defaultDeviceAvailable, false);
  assert.equal(state.output.defaultDeviceAvailable, false);
  assert.equal(audioDeviceRoleIsAvailable(state.input), false);
  assert.equal(audioDeviceRoleIsAvailable(state.output), false);
});

test("a stale selected device makes only that flow unavailable", async () => {
  const mediaDevices = new FakeMediaDevices([
    device("mic-1", "audioinput", "Desk microphone"),
    device("out-1", "audiooutput", "Headphones"),
  ]);
  const directory = createAudioDeviceDirectory({ mediaDevices });
  await directory.refresh();
  directory.setSelected(AUDIO_DEVICE_ROLE.output, "out-1");

  mediaDevices.devices = [device("mic-1", "audioinput", "Desk microphone")];
  const state = await directory.refresh();

  assert.equal(audioDeviceRoleIsAvailable(state.input), true);
  assert.equal(audioDeviceRoleIsAvailable(state.output), false);
});

test("a selected device that disappears remains available as a stale device and recovers", async () => {
  const mediaDevices = new FakeMediaDevices([
    device("mic-1", "audioinput", "Desk microphone"),
    device("out-1", "audiooutput", "Headphones"),
  ]);
  const directory = createAudioDeviceDirectory({ mediaDevices });
  await directory.refresh();
  directory.setSelected(AUDIO_DEVICE_ROLE.output, "out-1");
  directory.setSelected(AUDIO_DEVICE_ROLE.notification, "out-1");

  mediaDevices.devices = [device("mic-1", "audioinput", "Desk microphone")];
  let state = await directory.refresh();

  assert.deepEqual(
    state.output.selected && {
      id: state.output.selected.id,
      name: state.output.selected.name,
      available: state.output.selected.available,
      stale: state.output.selected.stale,
    },
    {
      id: "out-1",
      name: "Headphones",
      available: false,
      stale: true,
    },
  );
  assert.equal(state.output.selectedId, "out-1");
  assert.equal(state.output.devices.some(item => item.id === "out-1"), true);
  assert.equal(state.notification.selected.stale, true);

  mediaDevices.devices = [
    device("mic-1", "audioinput", "Desk microphone"),
    device("out-1", "audiooutput", "USB headphones"),
  ];
  state = await directory.refresh();

  assert.deepEqual(
    state.output.selected && {
      id: state.output.selected.id,
      name: state.output.selected.name,
      available: state.output.selected.available,
      stale: state.output.selected.stale,
    },
    {
      id: "out-1",
      name: "USB headphones",
      available: true,
      stale: false,
    },
  );
  assert.equal(state.notification.selected.stale, false);
  assert.equal(state.notification.selected.available, true);
});

test("only a selected missing device is retained", async () => {
  const mediaDevices = new FakeMediaDevices([
    device("mic-1", "audioinput", "Desk microphone"),
    device("mic-2", "audioinput", "USB microphone"),
  ]);
  const directory = createAudioDeviceDirectory({ mediaDevices });
  await directory.refresh();
  directory.setSelected(AUDIO_DEVICE_ROLE.input, "mic-1");

  mediaDevices.devices = [device("mic-2", "audioinput", "USB microphone")];
  const state = await directory.refresh();

  assert.deepEqual(
    state.input.devices.map(item => item.id),
    ["", "mic-2", "mic-1"],
  );
  assert.equal(state.input.selected.id, "mic-1");
  assert.equal(state.input.selected.stale, true);

  mediaDevices.devices = [];
  const emptyState = await directory.refresh();
  assert.deepEqual(
    emptyState.input.devices.map(item => item.id),
    ["", "mic-1"],
  );
});

test("saved missing input stays selected on first enumeration and recovers by ID", async () => {
  const mediaDevices = new FakeMediaDevices([device("other", "audioinput", "Other")]);
  const directory = createAudioDeviceDirectory({ mediaDevices, selected: { input: "usb" } });
  for (const state of [directory.getSnapshot(), await directory.refresh()]) {
    assert.equal(state.input.selected.id, "usb");
    assert.equal(state.input.selectedStale, true);
    assert.equal(audioDeviceRoleIsAvailable(state.input), false);
  }
  mediaDevices.devices.push(device("usb", "audioinput", "Desk"));
  const { input } = await directory.refresh();
  assert.equal(input.selected.name, "Desk");
  assert.equal(input.selectedStale, false);
  assert.equal(input.devices.filter(entry => entry.id === "usb").length, 1);
});

test("a restored setting keeps a missing selected device as a named stale option", async () => {
  const mediaDevices = new FakeMediaDevices([
    device("mic-2", "audioinput", "USB microphone"),
  ]);
  const directory = createAudioDeviceDirectory({
    mediaDevices,
    selected: {
      input: "mic-1",
    },
  });
  directory.setSelected(AUDIO_DEVICE_ROLE.input, "mic-1", "Desk microphone");

  let state = await directory.refresh();
  assert.equal(state.input.selected.id, "mic-1");
  assert.equal(state.input.selected.name, "Desk microphone");
  assert.equal(state.input.selected.available, false);
  assert.equal(state.input.selected.stale, true);

  mediaDevices.devices.push(device("mic-1", "audioinput", "Desk microphone"));
  state = await directory.refresh();
  assert.equal(state.input.selected.available, true);
  assert.equal(state.input.selected.stale, false);
});

test("devicechange wakes the catalogue and start and stop own one listener", async () => {
  const mediaDevices = new FakeMediaDevices([]);
  const directory = createAudioDeviceDirectory({ mediaDevices });
  const snapshots = [];
  const unsubscribe = directory.subscribe(state => snapshots.push(state));

  directory.start();
  directory.start();
  assert.equal(mediaDevices.listenerCount(), 1);

  mediaDevices.devices = [device("mic-1", "audioinput", "Desk microphone")];
  mediaDevices.emitDeviceChange();
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(mediaDevices.enumerateCalls, 1);
  assert.equal(snapshots.at(-1).input.devices.some(item => item.id === "mic-1"), true);

  directory.stop();
  assert.equal(mediaDevices.listenerCount(), 0);
  unsubscribe();
});

test("the newest enumeration wins when device lists resolve out of order", async () => {
  const resolvers = [];
  const directory = createAudioDeviceDirectory({
    enumerateDevices: () => new Promise(resolve => resolvers.push(resolve)),
  });

  const first = directory.refresh();
  const second = directory.refresh();
  resolvers[1]([device("new", "audioinput", "New microphone")]);
  await second;
  resolvers[0]([device("old", "audioinput", "Old microphone")]);
  const state = await first;

  assert.deepEqual(
    state.input.devices.map(item => item.id),
    ["", "new"],
  );
});
