function normalizedDeviceId(value) {
  return value === "browser_default" || value == null ? "" : String(value);
}

function roleAvailability(devices, kind, deviceId) {
  if (deviceId) {
    return devices.some(device => device.kind === kind && device.deviceId === deviceId);
  }
  return devices.some(device => device.kind === kind);
}

// The browser's "default" alias keeps its deviceId when the physical input changes.
export function defaultInputIdentity(devices) {
  const inputs = devices.filter(device => device.kind === "audioinput");
  const alias = inputs.find(device => device.deviceId === "default");
  const first = inputs.find(device => device.deviceId && !["default", "communications"].includes(device.deviceId));
  return alias?.groupId || first?.groupId || first?.deviceId || "";
}

export function planAudioDeviceReconciliation(devices, preferences = {}) {
  const captureDevice = normalizedDeviceId(preferences.captureDevice);
  const playbackDevice = normalizedDeviceId(preferences.playbackDevice);
  const list = Array.isArray(devices) ? devices : [];
  return Object.freeze({
    capture: Object.freeze({
      deviceId: captureDevice,
      available: roleAvailability(list, "audioinput", captureDevice),
    }),
    playback: Object.freeze({
      deviceId: playbackDevice,
      available: roleAvailability(list, "audiooutput", playbackDevice),
    }),
  });
}
