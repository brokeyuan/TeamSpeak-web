export const TRANSFER_DEFAULTS = Object.freeze({
  transferConcurrentUploads: 3,
  transferConcurrentDownloads: 3,
  transferUploadRate: 0,
  transferDownloadRate: 0,
  transferAskLocation: false,
});

const MAX_PARALLEL = 10;
const MEBIBYTE = 2 ** 20;
const RATE_STEP = 0.5;

function normalizeParallel(value, fallback, maximum) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 ? Math.min(number, maximum) : fallback;
}

function normalizeRate(value, fallback) {
  if (value === "" || value == null) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  if (number <= 0) return 0;
  const clamped = Math.min(25_600, Math.max(1, number));
  return Math.round(clamped / RATE_STEP) * RATE_STEP;
}

export function normalizeTransferPreferences(value) {
  const prefs = { ...TRANSFER_DEFAULTS, ...value };
  prefs.transferConcurrentUploads = normalizeParallel(prefs.transferConcurrentUploads, 3, MAX_PARALLEL - 1);
  const maxDownloads = MAX_PARALLEL - prefs.transferConcurrentUploads;
  prefs.transferConcurrentDownloads = normalizeParallel(prefs.transferConcurrentDownloads, Math.min(3, maxDownloads), maxDownloads);
  prefs.transferUploadRate = normalizeRate(
    prefs.transferUploadRate, TRANSFER_DEFAULTS.transferUploadRate);
  prefs.transferDownloadRate = normalizeRate(
    prefs.transferDownloadRate, TRANSFER_DEFAULTS.transferDownloadRate);
  prefs.transferAskLocation = prefs.transferAskLocation === true;
  return Object.fromEntries(Object.keys(TRANSFER_DEFAULTS).map(key => [key, prefs[key]]));
}

export function updateTransferPreference(prefs, name, value) {
  const current = normalizeTransferPreferences(prefs);
  switch (name) {
    case "transferConcurrentUploads":
      return normalizeParallel(value, current[name], MAX_PARALLEL - current.transferConcurrentDownloads);
    case "transferConcurrentDownloads":
      return normalizeParallel(value, current[name], MAX_PARALLEL - current.transferConcurrentUploads);
    case "transferUploadRate":
    case "transferDownloadRate":
      return normalizeRate(value, current[name]);
    case "transferAskLocation":
      return value === true;
    default:
      return undefined;
  }
}

export function transferRatesInBytes(prefs) {
  return {
    uploadBps: Math.round(prefs.transferUploadRate * MEBIBYTE),
    downloadBps: Math.round(prefs.transferDownloadRate * MEBIBYTE),
  };
}
