export const AUDIO_DEVICE_ROLE = Object.freeze({
  input: "input",
  output: "output",
  notification: "notification",
});

const ROLES = Object.freeze(Object.values(AUDIO_DEVICE_ROLE));
const ROLE_DEVICE_KIND = Object.freeze({
  [AUDIO_DEVICE_ROLE.input]: "audioinput",
  [AUDIO_DEVICE_ROLE.output]: "audiooutput",
  [AUDIO_DEVICE_ROLE.notification]: "audiooutput",
});
const DEFAULT_SELECTION = Object.freeze({
  [AUDIO_DEVICE_ROLE.input]: "",
  [AUDIO_DEVICE_ROLE.output]: "",
  [AUDIO_DEVICE_ROLE.notification]: "voice",
});
const PSEUDO_DEVICE_KIND = "pseudo";
const DEFAULT_DEVICE_NOT_PRESENT = "No device present.";

function roleOrDefault(role) {
  if (ROLES.includes(role)) return role;
  throw new TypeError(`Unknown audio device role: ${String(role)}`);
}

function selectedSelections(value = {}) {
  return Object.fromEntries(ROLES.map(role => {
    const candidate = value[role];
    return [role, typeof candidate === "string" ? candidate : DEFAULT_SELECTION[role]];
  }));
}

function pseudoDevice(role, id, name, options = {}) {
  return Object.freeze({
    id,
    name,
    kind: PSEUDO_DEVICE_KIND,
    role,
    isDefault: options.isDefault === true,
    available: true,
    stale: false,
  });
}

function rolePseudoDevices(role) {
  if (role === AUDIO_DEVICE_ROLE.input) {
    return [
      pseudoDevice(role, "", "Default device", { isDefault: true }),
    ];
  }

  if (role === AUDIO_DEVICE_ROLE.output) {
    return [
      pseudoDevice(role, "", "Default device", { isDefault: true }),
    ];
  }

  return [
    pseudoDevice(role, "voice", "Use playback device"),
    pseudoDevice(role, "", "Default device", { isDefault: true }),
    pseudoDevice(role, "none", "None"),
  ];
}

function isBrowserAlias(device) {
  return device.deviceId === "default" || device.deviceId === "communications";
}

function currentDeviceName(device, previous) {
  const label = typeof device.label === "string" ? device.label.trim() : "";
  if (label.length > 0) return label;
  return previous?.name || "Unknown device";
}

function toPhysicalDevice(role, device, previous) {
  return Object.freeze({
    id: device.deviceId,
    name: currentDeviceName(device, previous),
    kind: device.kind,
    role,
    isDefault: false,
    available: true,
    stale: false,
  });
}

function toStaleDevice(previous, role) {
  return Object.freeze({
    ...previous,
    role,
    available: false,
    stale: true,
  });
}

function toUnavailableDevice(role, id, name) {
  return Object.freeze({
    id,
    name: typeof name === "string" && name.trim().length > 0
      ? name.trim()
      : "Unknown device",
    kind: ROLE_DEVICE_KIND[role],
    role,
    isDefault: false,
    available: false,
    stale: true,
  });
}

function nextPhysicalDevices(role, mediaDevices, previousDevices, selectedId) {
  const kind = ROLE_DEVICE_KIND[role];
  const devices = mediaDevices
    .filter(device => device.kind === kind)
    .filter(device => typeof device.deviceId === "string" && device.deviceId.length > 0)
    .filter(device => !isBrowserAlias(device));
  const seen = new Set();
  const result = [];

  for (const device of devices) {
    if (seen.has(device.deviceId)) continue;
    seen.add(device.deviceId);
    result.push(toPhysicalDevice(role, device, previousDevices.get(device.deviceId)));
  }

  const selected = previousDevices.get(selectedId);
  if (selected && !seen.has(selectedId)) {
    result.push(toStaleDevice(selected, role));
  }

  return result;
}

function defaultDeviceName(role, mediaDevices, previousName) {
  const kind = ROLE_DEVICE_KIND[role];
  const defaultDevice = mediaDevices.find(device =>
    device.kind === kind &&
    (device.deviceId === "default" || device.deviceId === "communications"));
  const name = typeof defaultDevice?.label === "string"
    ? defaultDevice.label.trim()
    : "";
  if (name.length > 0) return name;
  if (mediaDevices.some(device => device.kind === kind)) {
    return previousName || DEFAULT_DEVICE_NOT_PRESENT;
  }
  return DEFAULT_DEVICE_NOT_PRESENT;
}

function createRoleState(role) {
  return {
    selectedId: DEFAULT_SELECTION[role],
    physicalDevices: new Map(),
    defaultDeviceAvailable: false,
    defaultDeviceName: DEFAULT_DEVICE_NOT_PRESENT,
  };
}

function publicRoleState(role, state) {
  const pseudoDevices = rolePseudoDevices(role);
  const devices = [
    ...pseudoDevices,
    ...state.physicalDevices.values(),
  ];
  let selected = devices.find(device => device.id === state.selectedId);
  if (!selected) {
    selected = toUnavailableDevice(role, state.selectedId);
    devices.push(selected);
  }

  return Object.freeze({
    role,
    selectedId: state.selectedId,
    selected,
    selectedAvailable: selected.available,
    selectedStale: selected.stale,
    defaultDeviceAvailable: state.defaultDeviceAvailable === true,
    defaultDeviceName: state.defaultDeviceName,
    devices: Object.freeze(devices),
  });
}

export function audioDeviceRoleIsAvailable(roleState) {
  if (!roleState || !Array.isArray(roleState.devices)) return false;
  if (roleState.selectedId !== "") return roleState.selectedAvailable === true;
  return roleState.defaultDeviceAvailable === true;
}

export function createAudioDeviceDirectory(options = {}) {
  const mediaDevices = options.mediaDevices ?? globalThis.navigator?.mediaDevices ?? null;
  const enumerateDevices = options.enumerateDevices ??
    mediaDevices?.enumerateDevices?.bind(mediaDevices) ??
    null;
  const deviceChangeTarget = options.deviceChangeTarget ?? mediaDevices;
  const selections = selectedSelections(options.selected);
  const states = new Map(ROLES.map(role => [
    role,
    {
      ...createRoleState(role),
      selectedId: selections[role],
    },
  ]));
  const listeners = new Set();
  let started = false;
  let refreshGeneration = 0;
  let lastError = null;

  function snapshot() {
    return Object.freeze(Object.fromEntries(ROLES.map(role => [
      role,
      publicRoleState(role, states.get(role)),
    ])));
  }

  function emit(snapshotValue) {
    for (const listener of listeners) {
      try {
        listener(snapshotValue);
      } catch (_) {
        // A consumer cannot prevent the remaining listeners from receiving updates.
      }
    }
  }

  async function refresh() {
    if (!enumerateDevices) {
      const current = snapshot();
      emit(current);
      return current;
    }

    const generation = ++refreshGeneration;
    try {
      const enumerated = await enumerateDevices();
      if (generation !== refreshGeneration) return snapshot();
      const mediaDeviceList = Array.isArray(enumerated) ? enumerated : [];

      for (const role of ROLES) {
        const state = states.get(role);
        state.physicalDevices = nextPhysicalDevices(
          role,
          mediaDeviceList,
          state.physicalDevices,
          state.selectedId,
        ).reduce((devices, device) => {
          devices.set(device.id, device);
          return devices;
        }, new Map());
        state.defaultDeviceName = defaultDeviceName(
          role,
          mediaDeviceList,
          state.defaultDeviceName,
        );
        state.defaultDeviceAvailable = mediaDeviceList.some(device =>
          device.kind === ROLE_DEVICE_KIND[role]
        );
      }
      lastError = null;
    } catch (error) {
      if (generation !== refreshGeneration) return snapshot();
      lastError = error;
      for (const role of ROLES) states.get(role).defaultDeviceAvailable = false;
    }

    const current = snapshot();
    emit(current);
    return current;
  }

  function handleDeviceChange() {
    void refresh();
  }

  function start() {
    if (started) return;
    started = true;
    if (typeof deviceChangeTarget?.addEventListener === "function") {
      deviceChangeTarget.addEventListener("devicechange", handleDeviceChange);
    }
  }

  function stop() {
    if (!started) return;
    started = false;
    if (typeof deviceChangeTarget?.removeEventListener === "function") {
      deviceChangeTarget.removeEventListener("devicechange", handleDeviceChange);
    }
    refreshGeneration += 1;
  }

  function setSelected(role, id, name = "") {
    const knownRole = roleOrDefault(role);
    const state = states.get(knownRole);
    state.selectedId = typeof id === "string" ? id : DEFAULT_SELECTION[knownRole];

    if (!rolePseudoDevices(knownRole).some(device => device.id === state.selectedId) &&
        !state.physicalDevices.has(state.selectedId)) {
      state.physicalDevices.set(
        state.selectedId,
        toUnavailableDevice(knownRole, state.selectedId, name),
      );
    }

    const current = snapshot();
    emit(current);
    return current[knownRole];
  }

  function subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Audio device directory listeners must be functions.");
    }
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return Object.freeze({
    getSnapshot: snapshot,
    getLastError: () => lastError,
    refresh,
    setSelected,
    start,
    stop,
    subscribe,
  });
}
