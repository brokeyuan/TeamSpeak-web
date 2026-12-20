import { formatChannelFileSize } from "./channel-files.js";
import {
  MAX_RECORDING_BUCKETS,
  RECORDING_MODE,
  RECORDING_STATE,
  RECORDING_BUCKET_MS,
  RecordingWriteBudget,
  TRACK_KIND,
  TRACK_STATE,
  RecordingSession,
  encodeWavPcm16,
  displayRecordingTrackName,
  formatRecordingDuration,
  nextRecordingTrackInstance,
  normalizeRecordingMode,
  recordingTrackColor,
} from "./recording-model.js";
import { createRecordingStateTracker } from "./recording-state-cue.js";
import {
  AUDIO_FADER_ZERO_UI,
  bindMemberAudioControl,
  createAudioFaderInteractionState,
  dbToGain,
  dbToUi,
  formatDb,
  formatDbCompact,
  gainToDb,
  reduceAudioFaderEvent,
  snapDb,
} from "./audio-fader-taper.js";

const MODE_STORAGE_KEY = "tsweb_recording_mode";
const OUTPUT_NAME_STORAGE_KEY = "tsweb_recording_output_name";
const START_CANCELLED = Symbol("recording start cancelled");
const BUCKET_WIDTH = 2;
const BUCKETS_PER_SECOND = 1000 / RECORDING_BUCKET_MS;
const LIVE_EDGE_MS = 500;
const LIVE_EDGE_INSET = 2;
const PLAYHEAD_WIDTH = 2;
const RULER_MIN_LABEL_SPACING = 70;
const RULER_TICK_SECONDS = Object.freeze([
  1,
  2,
  5,
  10,
  15,
  30,
  60,
  120,
  300,
  600,
]);
const RULER_HEIGHT = 24;
const TRACK_HEIGHT = 38;
const MAX_PENDING_WRITE_CHUNKS = 256;

const recordingLocaleKeys = {
  title: "title",
  description: "card.title",
  modeDescription: "card.subtitle.modes",
  setupTitle: "card.setup.title",
  multitrack: "mode.multitrack",
  masterMix: "mode.master",
  both: "mode.multitrack_and_master",
  outputFolder: "output_folder",
  selectOutputFolder: "folder.none",
  chooseOutputFolder: "folder.select",
  startRecording: "action.start",
  stopRecording: "action.stop",
  pause: "action.pause",
  resume: "action.resume",
  idle: "status.idle",
  recording: "status.recording",
  paused: "status.paused",
  sessionSize: "session_size",
  tracks: "tracks.title",
  droppedChunks: "dropped_chunks.warning",
  recordingMenuErrorStart: "error.start",
  recordingMenuErrorStop: "error.stop",
  recordingMenuErrorPause: "error.pause",
  faderHintMaster: "fader_hint.master",
  faderHintTracks: "fader_hint.tracks",
};

const labels = {
  en: {
    title: "Local Recording",
    description: "Record your TeamSpeak session.",
    modeDescription: "Choose between recording each client on a separate track, recording the mixed audio output, or creating both recordings simultaneously.",
    setupTitle: "Recording Options",
    multitrack: "Multitrack",
    masterMix: "Master",
    both: "Multitrack + Master",
    selectOutputFolder: "No folder selected",
    chooseOutputFolder: "Select output folder",
    startRecording: "Start Recording",
    stopRecording: "Stop Recording",
    pause: "Pause",
    resume: "Resume",
    idle: "Not Recording",
    recording: "Recording",
    paused: "Paused",
    stopped: "Recording stopped",
    sessionSize: "Session Size",
    tracks: "Tracks",
    outputFolder: "Output Folder",
    droppedChunks: "Some audio was dropped because the disk could not keep up.",
    closeMenu: "Close recording menu",
    recordingClient: "Client is recording",
    recordingMenuErrorStart: "Unable to start the recording: {error}",
    recordingMenuErrorStop: "Unable to stop the recording: {error}",
    recordingMenuErrorPause: "Unable to pause or resume the recording: {error}",
    operationCancelled: "Operation cancelled.",
    track: "Track",
    capture: "Capture",
    master: "Master",
    noTracks: "No clients are available in this channel.",
    selectFolderFirst: "Choose an output folder before recording.",
    unsupportedFolder: "This browser cannot select an output folder. Use a Chromium-based browser with the File System Access API.",
    folderPickerFailed: "The folder picker did not return an output folder.",
    saveFailed: "The recording could not be saved.",
    saved: "Recording saved.",
    saveCancelled: "No files were written.",
    permissionDenied: "Write access to the output folder was denied.",
    mute: "Mute",
    unmute: "Unmute",
    clientVolume: "Client volume",
    gone: "No longer in the channel",
    idleTrack: "Waiting for audio",
    recordedTrack: "Recorded",
    faderHintMaster: "Volume sliders only affect what you hear and the Master track.",
    faderHintTracks: "Individual tracks stay untouched for mixing later.",
    modeMenu: "Recording mode",
  },
  zh: {
    title: "本地录音",
    description: "录制您的 TeamSpeak 会话。",
    modeDescription: "可选择将每位客户端录制为单独的音轨、录制混合后的音频输出，或同时创建两种录音。",
    setupTitle: "录音选项",
    multitrack: "多音轨",
    masterMix: "主音轨",
    both: "多音轨 + 主音轨",
    selectOutputFolder: "未选择文件夹",
    chooseOutputFolder: "选择输出文件夹",
    startRecording: "开始录音",
    stopRecording: "停止录音",
    pause: "暂停",
    resume: "继续",
    idle: "未在录音",
    recording: "录音中",
    paused: "已暂停",
    stopped: "录音已停止",
    sessionSize: "会话大小",
    tracks: "音轨",
    outputFolder: "输出文件夹",
    droppedChunks: "由于磁盘无法跟上写入速度，部分音频已丢失。",
    closeMenu: "关闭录音菜单",
    recordingClient: "客户端正在录音",
    recordingMenuErrorStart: "无法开始录音：{error}",
    recordingMenuErrorStop: "无法停止录音：{error}",
    recordingMenuErrorPause: "无法暂停或继续录音：{error}",
    operationCancelled: "操作已取消。",
    track: "音轨",
    capture: "采集",
    master: "主音轨",
    noTracks: "此频道中没有可用的客户端。",
    selectFolderFirst: "开始录音前请选择输出文件夹。",
    unsupportedFolder: "此浏览器无法选择输出文件夹。请使用支持 File System Access API 的 Chromium 浏览器。",
    folderPickerFailed: "文件夹选择器未返回输出文件夹。",
    saveFailed: "无法保存录音。",
    saved: "录音已保存。",
    saveCancelled: "未写入任何文件。",
    permissionDenied: "输出文件夹的写入权限被拒绝。",
    mute: "静音",
    unmute: "取消静音",
    clientVolume: "客户端音量",
    gone: "已离开频道",
    idleTrack: "等待音频",
    recordedTrack: "已录制",
    faderHintMaster: "音量滑块仅影响您听到的声音和主音轨。",
    faderHintTracks: "各个音轨保持不变，便于日后混音。",
    modeMenu: "录音模式",
  },
};

function safeLocalStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function formatRulerTime(milliseconds) {
  const seconds = Math.max(0, Math.round(Number(milliseconds) / 1000));
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function createIcon(icon, name, className = "ui-icon") {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  node.setAttribute("viewBox", "0 0 22 22");
  node.setAttribute("aria-hidden", "true");
  node.setAttribute("class", className);
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `/ts-icons.svg#${name}`);
  node.append(use);
  return node;
}

function createButton(type = "button") {
  const button = document.createElement("button");
  button.type = type;
  return button;
}

function safeAvatarUrl(value) {
  if (typeof value !== "string" || value.trim() === "") return "";
  try {
    const url = new URL(value, window.location.href);
    if (!["http:", "https:", "blob:"].includes(url.protocol)) return "";
    if (url.protocol === "http:" && window.location.protocol === "https:") return "";
    return url.href;
  } catch {
    return "";
  }
}

function peakAndLevel(samples) {
  let peak = 0;
  let energy = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.abs(samples[index]);
    peak = Math.max(peak, value);
    energy += value * value;
  }
  return {
    peak: Math.min(1, peak),
    level: samples.length ? Math.min(1, Math.sqrt(energy / samples.length)) : 0,
  };
}

function pcm16Bytes(samples) {
  const output = new Uint8Array(samples.length * 2);
  const view = new DataView(output.buffer);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, Number(samples[index]) || 0));
    view.setInt16(
      index * 2,
      Math.round(value < 0 ? value * 0x8000 : value * 0x7fff),
      true,
    );
  }
  return output;
}

function wavHeader(sampleRate, dataBytes) {
  const output = new Uint8Array(44);
  const view = new DataView(output.buffer);
  const writeAscii = (offset, text) => {
    for (let index = 0; index < text.length; index += 1) {
      output[offset + index] = text.charCodeAt(index);
    }
  };
  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataBytes, true);
  return output;
}

function safeFilename(value, fallback) {
  const normalized = String(value || "")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/g, "")
    .trim();
  return normalized || fallback;
}

function sessionFolderName(date) {
  const pad = value => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    "-",
    pad(date.getMonth() + 1),
    "-",
    pad(date.getDate()),
    "_",
    pad(date.getHours()),
    "-",
    pad(date.getMinutes()),
    "-",
    pad(date.getSeconds()),
  ].join("");
}

async function createSessionDirectory(directory, date) {
  const base = sessionFolderName(date);
  async function allocate() {
    for (let index = 0; ; index++) {
      const name = index ? `${base}_${index}` : base;
      try {
        await directory.getDirectoryHandle(name);
      } catch (error) {
        if (error.name === "TypeMismatchError") continue;
        if (error.name !== "NotFoundError") throw error;
        return directory.getDirectoryHandle(name, { create: true });
      }
    }
  }
  // Two tabs can start during the same second. Serialize the lookup and creation.
  return navigator.locks ? navigator.locks.request("tsweb-recording-directory", allocate) : allocate();
}

export function createRecordingWorkspace({
  panel,
  language,
  api,
  close,
  onStatusChange,
  openWorkspace,
}) {
  if (!(panel instanceof HTMLElement)) {
    throw new TypeError("The recording workspace requires an element panel.");
  }

  function copy(key) {
    const nativeKey = recordingLocaleKeys[key];
    if (nativeKey && api.translateKey) {
      const id = "server.recording." + nativeKey;
      const translated = api.translateKey(id);
      if (translated && translated !== id) return translated;
    }
    const code = language();
    const local = code === "zh_Hans" ? labels.zh : labels[code];
    return local?.[key] ?? labels.en[key] ?? key;
  }
  const root = document.createElement("section");
  root.className = "tsv-view ts-server-recording";
  root.tabIndex = -1;

  const header = document.createElement("header");
  header.className = "ts-sticky-bar ts-bar-background tsv-header-safe-area ts-scrolled-to-top";
  const navigation = document.createElement("nav");
  navigation.className = "ts-recording-navigation";

  const title = document.createElement("h2");
  title.id = "recording-workspace-title";
  title.className = "ts-recording-title";
  const titleText = document.createElement("span");
  titleText.className = "ts-recording-title-text";
  titleText.textContent = copy("title");
  title.append(createIcon(createIcon, "mode_recording"), titleText);

  const stats = document.createElement("div");
  stats.className = "ts-recording-stats";
  const statusDot = document.createElement("span");
  statusDot.className = "ts-recording-dot tsv-hide-on-h-compressed";
  statusDot.hidden = true;
  const statusText = document.createElement("span");
  statusText.className = "ts-recording-status-text ts-recording-sr-only";
  const timeText = document.createElement("span");
  timeText.className = "ts-recording-stats-value";
  timeText.textContent = "00:00:00";
  const sizeDivider = document.createElement("span");
  sizeDivider.className = "ts-recording-stats-divider";
  const sizeText = document.createElement("span");
  sizeText.className = "ts-recording-stats-value";
  sizeText.textContent = "0 KB";
  stats.append(statusDot, statusText, timeText, sizeDivider, sizeText);

  const controls = document.createElement("div");
  controls.className = "ts-recording-controls";

  function createTransportItem(button, className = "") {
    const item = document.createElement("div");
    item.className = `tsv-bar-item ts-recording-transport${className ? ` ${className}` : ""}`;
    item.append(button);
    return item;
  }

  const startButton = createButton();
  startButton.className = [
    "tsv-button",
    "tsv-button-homebase",
    "tsv-button-has-image",
    "tsv-button-reversed",
    "ts-recording-transport-button",
    "is-start",
  ].join(" ");
  startButton.title = copy("startRecording");
  startButton.setAttribute("aria-label", copy("startRecording"));
  const startLabel = document.createElement("span");
  startLabel.textContent = copy("startRecording");
  startButton.append(createIcon(createIcon, "play"), startLabel);
  const startItem = createTransportItem(startButton, "tsv-mar-r");

  const pauseButton = createButton();
  pauseButton.className = [
    "tsv-button",
    "tsv-button-homebase",
    "tsv-button-has-image",
    "ts-recording-transport-button",
  ].join(" ");
  pauseButton.title = copy("pause");
  pauseButton.setAttribute("aria-label", copy("pause"));
  pauseButton.append(createIcon(createIcon, "pause"));
  const pauseItem = createTransportItem(pauseButton);

  const stopButton = createButton();
  stopButton.className = [
    "tsv-button",
    "tsv-button-homebase",
    "tsv-button-has-image",
    "tsv-button-reversed",
    "tsv-button-compressible",
    "ts-recording-transport-button",
    "tsv-is-destructive",
    "is-destructive",
  ].join(" ");
  stopButton.title = copy("stopRecording");
  stopButton.setAttribute("aria-label", copy("stopRecording"));
  const stopLabel = document.createElement("span");
  stopLabel.textContent = copy("stopRecording");
  stopButton.append(createIcon(createIcon, "stream_shutdown"), stopLabel);
  const stopItem = createTransportItem(stopButton, "tsv-mar-r");

  const statsItem = document.createElement("div");
  statsItem.className = "tsv-bar-item";
  statsItem.append(stats);
  controls.append(startItem);
  navigation.append(title, controls);
  header.append(navigation);

  const content = document.createElement("div");
  content.className = "ts-recording-content";
  const descriptionCard = document.createElement("div");
  descriptionCard.className = "ts-recording-card ts-card";
  const descriptionTitle = document.createElement("div");
  descriptionTitle.className = "ts-recording-card-title ts-card-title";
  descriptionTitle.textContent = copy("description");
  const descriptionText = document.createElement("div");
  descriptionText.className = "ts-recording-card-subtitle ts-card-subtitle";
  descriptionText.textContent = copy("modeDescription");
  descriptionCard.append(descriptionTitle, descriptionText);

  const setup = document.createElement("div");
  setup.className = "ts-recording-setup";
  const setupCard = document.createElement("div");
  setupCard.className = "ts-recording-card ts-card";
  const setupTitle = document.createElement("div");
  setupTitle.className = "ts-recording-card-title ts-card-title";
  setupTitle.textContent = copy("setupTitle");
  const mode = document.createElement("div");
  mode.className = "ts-recording-mode ts-recording-setup-mode";
  const modeButton = createButton();
  modeButton.className = "ts-recording-button ts-recording-mode-trigger";
  modeButton.setAttribute("aria-haspopup", "menu");
  modeButton.setAttribute("aria-expanded", "false");
  modeButton.setAttribute("aria-label", copy("modeMenu"));
  const modeLabel = document.createElement("span");
  const modeArrow = createIcon(createIcon, "navigation_forward");
  modeButton.append(modeLabel, modeArrow);
  const modeMenu = document.createElement("div");
  modeMenu.className = "ts-recording-mode-menu";
  modeMenu.setAttribute("role", "menu");
  modeMenu.hidden = true;
  const modeOptions = new Map();
  for (const [value, key] of [
    [RECORDING_MODE.Multitrack, "multitrack"],
    [RECORDING_MODE.MasterMix, "masterMix"],
    [RECORDING_MODE.Both, "both"],
  ]) {
    const option = createButton();
    option.className = "ts-recording-mode-option";
    option.dataset.mode = String(value);
    option.setAttribute("role", "menuitemradio");
    option.textContent = copy(key);
    modeOptions.set(value, option);
    modeMenu.append(option);
  }
  mode.append(modeButton);

  const folder = document.createElement("div");
  folder.className = "ts-recording-folder ts-recording-setup-folder-path";
  const folderPath = document.createElement("span");
  folderPath.className = "ts-recording-folder-path tsv-text-truncate";
  const folderButton = createButton();
  folderButton.className = "ts-recording-folder-button ts-recording-setup-pick";
  folderButton.setAttribute("aria-label", copy("chooseOutputFolder"));
  folderButton.setAttribute("title", copy("chooseOutputFolder"));
  folderButton.append(createIcon(createIcon, "folder"));
  folder.append(folderPath, folderButton);
  setup.append(mode, folder, modeMenu);
  setupCard.append(setupTitle, setup);

  const statusMessage = document.createElement("div");
  statusMessage.hidden = true;
  const droppedWarning = document.createElement("div");
  droppedWarning.className = "ts-recording-warning tsv-is-destructive";
  droppedWarning.textContent = copy("droppedChunks");
  droppedWarning.hidden = true;

  const tracksSection = document.createElement("section");
  tracksSection.className = "ts-recording-tracks";
  tracksSection.setAttribute("aria-label", copy("tracks"));
  const mixer = document.createElement("div");
  mixer.className = "ts-recording-mixer";
  const masterMixer = document.createElement("div");
  masterMixer.className = "ts-recording-mixer ts-recording-mixer-master";
  tracksSection.append(mixer, masterMixer);

  const hint = document.createElement("div");
  hint.className = "ts-recording-fader-hint";
  const hintText = document.createElement("span");
  hint.append(createIcon(createIcon, "info", "tsv-icon tsv-icon-small"), hintText);
  function updateFaderHint() {
    const text = session.mode === RECORDING_MODE.Both
      ? [copy("faderHintMaster"), copy("faderHintTracks")].join(" ")
      : copy("faderHintMaster");
    if (hintText.textContent !== text) hintText.textContent = text;
  }

  content.append(statusMessage, droppedWarning, descriptionCard, setupCard, tracksSection);
  root.append(header, content);
  panel.replaceChildren(root);

  let recordingContextClock = null;
  const recordingClock = () => recordingContextClock ? recordingContextClock.currentTime * 1000 : Date.now();
  let session = new RecordingSession({
    mode: normalizeRecordingMode(safeLocalStorageGet(MODE_STORAGE_KEY)),
    clock: recordingClock,
  });
  updateFaderHint();
  let context = null;
  let outputDirectory = null;
  let outputDirectoryName = safeLocalStorageGet(OUTPUT_NAME_STORAGE_KEY) || "";
  let sessionDirectory = null;
  let sessionDirectoryName = "";
  let sampleRate = 48000;
  let frameRequest = 0;
  let statsTimer = 0;
  let disposed = false;
  let starting = false;
  let savePromise = null;
  let recordingAudio = null;
  let directoryRevision = 0;
  const writeBudget = new RecordingWriteBudget(MAX_PENDING_WRITE_CHUNKS);
  let visible = true;
  let lastReportedState = "";
  const tracks = new Map();
  const clientTracks = new Map();
  const trackRows = new Map();
  const statusListeners = new Set();
  const recordingStateTracker = createRecordingStateTracker({
    isRecording: session.isRecording,
    isPaused: session.isPaused,
  });
  const abortController = new AbortController();
  const signal = abortController.signal;

  applyRecordingTransition({ emit: false });

  const recordingMenu = document.createElement("div");
  recordingMenu.className = "ts-server-recording-menu";
  recordingMenu.hidden = true;

  const recordingMenuTitle = document.createElement("div");
  recordingMenuTitle.className = "ts-server-recording-menu-title";
  const recordingMenuTitleText = document.createElement("span");
  recordingMenuTitleText.className = "ts-server-recording-menu-title-text";
  recordingMenuTitleText.textContent = copy("title");
  const recordingMenuPin = createButton();
  recordingMenuPin.className = "ts-button ts-item-pin";
  recordingMenuPin.append(createIcon(createIcon, "item_expand"));
  recordingMenuTitle.append(recordingMenuTitleText, recordingMenuPin);

  const recordingMenuBody = document.createElement("div");
  recordingMenuBody.className = "ts-server-recording-menu-body";
  const recordingMenuState = document.createElement("div");
  recordingMenuState.className = "ts-recording-state";
  const recordingMenuDot = document.createElement("span");
  recordingMenuDot.className = "ts-recording-dot";
  const recordingMenuStateLabel = document.createElement("span");
  recordingMenuStateLabel.className = "ts-recording-state-label";
  const recordingMenuClock = document.createElement("span");
  recordingMenuClock.className = "ts-recording-clock";
  recordingMenuState.append(recordingMenuDot, recordingMenuStateLabel, recordingMenuClock);

  const recordingMenuDetails = document.createElement("div");
  recordingMenuDetails.className = "ts-recording-details";
  const recordingMenuSize = createRecordingMenuDetail(copy("sessionSize"));
  const recordingMenuTracks = createRecordingMenuDetail(copy("tracks"));
  const recordingMenuOutput = createRecordingMenuDetail(copy("outputFolder"));
  const recordingMenuWarning = document.createElement("div");
  recordingMenuWarning.className = "ts-recording-warning tsv-is-destructive";
  recordingMenuWarning.textContent = copy("droppedChunks");
  recordingMenuDetails.append(
    recordingMenuSize.row,
    recordingMenuTracks.row,
    recordingMenuOutput.row,
    recordingMenuWarning,
  );

  const recordingMenuActions = document.createElement("div");
  recordingMenuActions.className = "ts-recording-actions tsv-bar tsv-no-padding";
  const recordingMenuStartItem = document.createElement("div");
  recordingMenuStartItem.className = "tsv-bar-item";
  const recordingMenuStart = createButton();
  recordingMenuStart.className =
    "ts-button ts-recording-menu-action tsv-button-reversed no-pulse is-constructive";
  recordingMenuStart.append(createIcon(createIcon, "status_recording"));
  const recordingMenuStartLabel = document.createElement("span");
  recordingMenuStartLabel.textContent = copy("startRecording");
  recordingMenuStart.append(recordingMenuStartLabel);
  recordingMenuStartItem.append(recordingMenuStart);
  const recordingMenuPauseItem = document.createElement("div");
  recordingMenuPauseItem.className = "tsv-bar-item";
  const recordingMenuPause = createButton();
  recordingMenuPause.className = "ts-button ts-recording-menu-action tsv-button-reversed";
  const recordingMenuPauseLabel = document.createElement("span");
  recordingMenuPause.append(recordingMenuPauseLabel);
  recordingMenuPauseItem.append(recordingMenuPause);
  const recordingMenuStopItem = document.createElement("div");
  recordingMenuStopItem.className = "tsv-bar-item";
  const recordingMenuStop = createButton();
  recordingMenuStop.className =
    "ts-button ts-recording-menu-action tsv-button-reversed is-destructive";
  recordingMenuStop.append(createIcon(createIcon, "stream_shutdown"));
  const recordingMenuStopLabel = document.createElement("span");
  recordingMenuStopLabel.textContent = copy("stopRecording");
  recordingMenuStop.append(recordingMenuStopLabel);
  recordingMenuStopItem.append(recordingMenuStop);
  recordingMenuActions.append(recordingMenuStartItem);

  const recordingMenuError = document.createElement("div");
  recordingMenuError.className = "ts-recording-error tsv-is-destructive";
  recordingMenuError.hidden = true;

  recordingMenuBody.append(
    recordingMenuState,
    recordingMenuDetails,
    recordingMenuActions,
    recordingMenuError,
  );
  recordingMenu.append(recordingMenuTitle, recordingMenuBody);
  document.body.append(recordingMenu);
  let menuClockTimer = 0;
  let menuErrorText = "";
  let menuAnchor = null;
  const menuObserver = new ResizeObserver(() => {
    if (menuAnchor) positionRecordingMenu(menuAnchor);
  });

  function sessionOutputPath() {
    return sessionDirectoryName
      ? `${outputDirectoryName}/${sessionDirectoryName}`
      : outputDirectoryName;
  }

  function createRecordingMenuDetail(label) {
    const row = document.createElement("div");
    row.className = "ts-recording-detail-row";
    const labelNode = document.createElement("span");
    labelNode.className = "label";
    labelNode.textContent = label;
    const value = document.createElement("span");
    value.className = "value";
    row.append(labelNode, value);
    return { row, value };
  }

  function statusSnapshot() {
    const trackCount = tracks.size;
    return {
      state: session.state,
      isRecording: session.isRecording,
      isPaused: session.isPaused,
      elapsedMs: session.sessionElapsedMs(),
      totalBytes: totalRecordedBytes(),
      droppedChunks: writeBudget.droppedChunks,
      trackCount,
      outputPath: sessionOutputPath(),
      pendingWriteChunks: writeBudget.pendingChunks,
    };
  }

  function emitStatusChange() {
    const snapshot = statusSnapshot();
    lastReportedState = snapshot.state;
    if (typeof onStatusChange === "function") onStatusChange(snapshot);
    for (const listener of statusListeners) {
      try {
        listener(snapshot);
      } catch {}
    }
    return snapshot;
  }

  function applyRecordingTransition({ emit = true } = {}) {
    const transition = recordingStateTracker.apply({
      isRecording: session.isRecording,
      isPaused: session.isPaused,
    });
    if (transition.cue) api.playRecordingCue?.(transition.cue);
    return emit ? emitStatusChange() : statusSnapshot();
  }

  function updateRecordingMenu() {
    if (recordingMenu.hidden) return;
    const active = session.isRecording;
    const paused = session.isPaused;
    recordingMenuState.classList.toggle("is-recording", active);
    recordingMenuState.classList.toggle("is-paused", paused);
    recordingMenuStateLabel.textContent = paused
      ? copy("paused")
      : active
        ? copy("recording")
        : copy("idle");
    if (active && !recordingMenuClock.isConnected) recordingMenuState.append(recordingMenuClock);
    if (!active) recordingMenuClock.remove();
    recordingMenuClock.textContent = active ? formatRecordingDuration(session.sessionElapsedMs()) : "";
    if (active && !recordingMenuDetails.isConnected) {
      recordingMenuBody.insertBefore(recordingMenuDetails, recordingMenuActions);
    }
    if (!active) recordingMenuDetails.remove();
    recordingMenuSize.value.textContent = formatChannelFileSize(totalRecordedBytes(), 1);
    recordingMenuTracks.value.textContent = String(tracks.size);
    recordingMenuOutput.value.textContent = sessionOutputPath();
    recordingMenuOutput.value.title = recordingMenuOutput.value.textContent;
    const hasDroppedChunks = writeBudget.droppedChunks > 0;
    updateDroppedWarning();
    if (hasDroppedChunks && !recordingMenuWarning.isConnected) {
      recordingMenuDetails.append(recordingMenuWarning);
    }
    if (!hasDroppedChunks) recordingMenuWarning.remove();
    const desiredActions = active
      ? [recordingMenuPauseItem, recordingMenuStopItem]
      : [recordingMenuStartItem];
    const currentActions = [...recordingMenuActions.children];
    if (
      currentActions.length !== desiredActions.length ||
      desiredActions.some((item, index) => currentActions[index] !== item)
    ) {
      recordingMenuActions.replaceChildren(...desiredActions);
    }
    recordingMenuStart.disabled = starting;
    recordingMenuPause.disabled = starting;
    recordingMenuStop.disabled = starting;
    recordingMenuPause.replaceChildren(
      createIcon(createIcon, paused ? "play" : "pause"),
      Object.assign(document.createElement("span"), {
        textContent: paused ? copy("resume") : copy("pause"),
      }),
    );
    if (menuErrorText && !recordingMenuError.isConnected) recordingMenuBody.append(recordingMenuError);
    if (!menuErrorText) recordingMenuError.remove();
    recordingMenuError.textContent = menuErrorText;
    recordingMenuError.hidden = !menuErrorText;
  }

  function positionRecordingMenu(anchor) {
    const rect = anchor?.getBoundingClientRect?.();
    const margin = 6;
    const width = recordingMenu.offsetWidth;
    const height = recordingMenu.offsetHeight;
    let left = rect ? rect.right - width : window.innerWidth - width - margin;
    let top = rect ? rect.top - height : window.innerHeight - height - margin;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - height - margin));
    recordingMenu.style.left = `${Math.round(left)}px`;
    recordingMenu.style.top = `${Math.round(top)}px`;
  }

  function openMenu(anchor) {
    if (!recordingMenu.hidden && menuAnchor === anchor) {
      closeMenu();
      return false;
    }
    menuErrorText = "";
    menuAnchor = anchor || null;
    menuObserver.disconnect();
    menuObserver.observe(recordingMenu);
    const footer = anchor?.closest(".channel-footer");
    if (footer) menuObserver.observe(footer);
    if (anchor?.parentElement) menuObserver.observe(anchor.parentElement);
    anchor?.setAttribute("aria-expanded", "true");
    recordingMenu.hidden = false;
    updateRecordingMenu();
    positionRecordingMenu(anchor);
    clearInterval(menuClockTimer);
    menuClockTimer = window.setInterval(updateRecordingMenu, 1000);
    return true;
  }

  function closeMenu() {
    recordingMenu.hidden = true;
    menuObserver.disconnect();
    menuAnchor?.setAttribute("aria-expanded", "false");
    menuAnchor = null;
    clearInterval(menuClockTimer);
    menuClockTimer = 0;
  }

  function setMenuError(action, error) {
    menuErrorText = formatActionError(action, error);
    updateRecordingMenu();
  }

  async function runMenuAction(action) {
    if (disposed || starting || savePromise) return;
    menuErrorText = "";
    updateRecordingMenu();
    if (action === "stop") {
      starting = true;
      updateRecordingMenu();
      let result = false;
      let error = null;
      try {
        result = await stopRecording();
      } catch (caught) {
        error = caught;
      } finally {
        starting = false;
        if (!disposed) updateStats();
        if (!result) setMenuError("stop", error);
        closeMenu();
      }
      return;
    }
    if (action === "pause") {
      if (!session.isRecording) return;
      starting = true;
      updateRecordingMenu();
      let result = false;
      let error = null;
      try {
        await Promise.resolve();
        result = session.isPaused ? resumeRecording() : pauseRecording();
      } catch (caught) {
        error = caught;
      } finally {
        starting = false;
        if (!disposed) updateStats();
        if (result) {
          menuErrorText = "";
          updateRecordingMenu();
        } else {
          setMenuError("pause", error);
        }
      }
      return;
    }
    let result = false;
    let error = null;
    try {
      result = await startRecording({ forceDirectoryPicker: true });
    } catch (caught) {
      error = caught;
      result = false;
    }
    if (result !== START_CANCELLED && !result) {
      setMenuError(action, error);
      return;
    }
    menuErrorText = "";
    updateRecordingMenu();
  }

  function setMessage(message = "", level = "warning") {
    statusMessage.textContent = message;
    statusMessage.hidden = !message;
    statusMessage.classList.remove(
      "ts-recording-error",
      "ts-recording-warning",
      "tsv-is-destructive",
    );
    if (!message) {
      return;
    }
    const error = level === "error";
    statusMessage.classList.add(
      error ? "ts-recording-error" : "ts-recording-warning",
      "tsv-is-destructive",
    );
  }

  function formatActionError(action, error) {
    const detail = error != null
      ? String(error)
      : statusMessage.textContent || copy("operationCancelled");
    const template = copy(action === "start"
      ? "recordingMenuErrorStart"
      : action === "stop"
        ? "recordingMenuErrorStop"
        : "recordingMenuErrorPause");
    return template.replaceAll("{error}", detail);
  }

  function setActionError(action, error) {
    setMessage(formatActionError(action, error), "error");
  }

  function reportDirectorySelectionError(failureAction, error) {
    const normalized = error instanceof Error
      ? error
      : new Error(String(error || copy("folderPickerFailed")));
    if (failureAction) {
      setActionError(failureAction, normalized);
    } else {
      setMessage(normalized.message || copy("folderPickerFailed"), "error");
    }
  }

  function updateDroppedWarning() {
    droppedWarning.hidden = writeBudget.droppedChunks <= 0;
  }

  function modeName(value = session.mode) {
    if (value === RECORDING_MODE.Multitrack) return copy("multitrack");
    if (value === RECORDING_MODE.MasterMix) return copy("masterMix");
    return copy("both");
  }

  function updateModeUi() {
    modeLabel.textContent = modeName();
    for (const [value, option] of modeOptions) {
      option.setAttribute("aria-checked", String(value === session.mode));
      option.disabled = session.isRecording || starting;
    }
    modeButton.disabled = session.isRecording || starting;
  }

  function updateFolderUi() {
    const path = session.isRecording ? sessionOutputPath() : outputDirectoryName;
    folderPath.textContent = path || copy("selectOutputFolder");
    folderPath.title = path || copy("chooseOutputFolder");
    folderButton.disabled = session.isRecording || starting;
  }

  function shouldRecordKind(kind) {
    if (kind === TRACK_KIND.Master) {
      return session.mode === RECORDING_MODE.MasterMix || session.mode === RECORDING_MODE.Both;
    }
    return session.mode === RECORDING_MODE.Multitrack || session.mode === RECORDING_MODE.Both;
  }

  function hasMasterMode(mode = session.mode) {
    return mode === RECORDING_MODE.MasterMix || mode === RECORDING_MODE.Both;
  }

  function trackFilename(track) {
    if (track.kind === TRACK_KIND.Master) return "Master.wav";
    if (track.kind === TRACK_KIND.Capture) return "Capture.wav";
    const clientSuffix = track.id.slice("client:".length);
    return `${safeFilename(track.name, "Client")}-${safeFilename(clientSuffix, "track")}.wav`;
  }

  function addClientTrack(client) {
    const current = clientTracks.get(client.id);
    if (current && (!current.uid || !client.uid || current.uid === client.uid)) {
      current.name = client.nickname || current.name;
      current.uid ||= client.uid;
      current.channelId = client.cid;
      if (current.state === TRACK_STATE.Gone) {
        current.state = current.samples > 0 ? TRACK_STATE.Recorded : TRACK_STATE.Idle;
      }
      return current;
    }
    // A server may reuse a departed speaker's number during the same recording.
    const baseId = `client:${client.id}`;
    let id = baseId;
    let instance = 1;
    while (tracks.has(id)) id = `${baseId}-${++instance}`;
    const track = {
      id,
      kind: TRACK_KIND.Client,
      state: TRACK_STATE.Idle,
      name: client.nickname || copy("track"),
      instance: nextRecordingTrackInstance(
        tracks.values(),
        client.nickname || copy("track"),
      ),
      clientId: client.id,
      uid: client.uid,
      channelId: client.cid,
      isSelf: false,
      chunks: [],
      samples: 0,
      writtenSamples: 0,
      writtenBytes: 0,
      sampleRate,
      fileHandle: null,
      writer: null,
      writeChain: Promise.resolve(),
      writeError: null,
    };
    tracks.set(id, track);
    clientTracks.set(client.id, track);
    return track;
  }

  function ensureCaptureAndMaster() {
    if (!tracks.has("capture:self")) {
      tracks.set("capture:self", {
        id: "capture:self",
        kind: TRACK_KIND.Capture,
        state: TRACK_STATE.Idle,
        name: copy("capture"),
        instance: 1,
        clientId: null,
        uid: context?.selfUid || "",
        channelId: context?.currentChannelId || "",
        isSelf: true,
        chunks: [],
        samples: 0,
        writtenSamples: 0,
        writtenBytes: 0,
        sampleRate,
        fileHandle: null,
        writer: null,
        writeChain: Promise.resolve(),
        writeError: null,
      });
    }
    const capture = tracks.get("capture:self");
    const self = context?.clients?.find(client => client.isSelf);
    if (self?.nickname) capture.name = self.nickname;

    if (hasMasterMode() && !tracks.has("master:audio")) {
      tracks.set("master:audio", {
        id: "master:audio",
        kind: TRACK_KIND.Master,
        state: TRACK_STATE.Idle,
        name: copy("master"),
        instance: 1,
        clientId: null,
        uid: "",
        channelId: context?.currentChannelId || "",
        isSelf: false,
        chunks: [],
        samples: 0,
        writtenSamples: 0,
        writtenBytes: 0,
        sampleRate,
        fileHandle: null,
        writer: null,
        writeChain: Promise.resolve(),
        writeError: null,
      });
    }
  }

  function rebuildTrackState() {
    ensureCaptureAndMaster();
    session.setTracks(
      [...tracks.values()].map(track => ({
        ...track,
        isSelf: track.kind === TRACK_KIND.Capture,
        inCurrentChannel: track.kind !== TRACK_KIND.Client ||
          String(track.channelId) === String(context?.currentChannelId),
      })),
      {
        selfClientId: context?.selfId,
        selfUid: context?.selfUid,
        currentChannelId: context?.currentChannelId,
      },
    );
  }

  function trackStatus(track) {
    if (track.state === TRACK_STATE.Gone) return copy("gone");
    if (track.state === TRACK_STATE.Recorded) return copy("recordedTrack");
    return copy("idleTrack");
  }

  function createRuler() {
    const row = document.createElement("div");
    row.className = "ts-recording-ruler-row ts-mixer-ruler-row";
    const label = document.createElement("div");
    label.className = "ts-recording-ruler-label ts-mixer-ruler-label";
    label.textContent = copy("track");
    const ruler = document.createElement("div");
    ruler.className = "ts-recording-ruler";
    const canvas = document.createElement("canvas");
    canvas.className = "ts-recording-ruler-canvas";
    ruler.append(canvas);
    row.append(label, ruler);
    return { row, canvas };
  }

  function createTrackLane() {
    const lane = document.createElement("div");
    lane.className = "ts-recording-track-lane";
    const timeline = document.createElement("div");
    timeline.className = "ts-recording-timeline";
    const canvas = document.createElement("canvas");
    canvas.className = "ts-recording-timeline-canvas";
    timeline.append(canvas);
    lane.append(timeline);
    return { lane, canvas };
  }

  function createTrackAvatar(track) {
    const client = track.kind === TRACK_KIND.Capture
      ? context?.clients?.find(entry => entry.isSelf)
      : context?.clients?.find(entry => entry.id === track.clientId && entry.uid === track.uid);
    const imageClasses = track.kind === TRACK_KIND.Master
      ? []
      : String(client?.imageClasses || "").split(/\s+/).filter(Boolean);
    const icon = document.createElement("div");
    icon.className = [
      "ts-recording-track-icon",
      "ts-mixer-avatar",
      "tsv-icon",
      "tsv-icon-stack",
      "tsv-icon-large",
      ...imageClasses,
    ].join(" ");

    const itemStack = document.createElement("div");
    itemStack.className = ["tsv-icon", "tsv-item-icon-stack", ...imageClasses].join(" ");
    const maskedIcon = document.createElement("div");
    maskedIcon.className = "tsv-magnify tsv-scale tsv-avatar";
    maskedIcon.style.setProperty(
      "-webkit-mask",
      "url('/images/icons/client_detailed_mask.svg')",
    );
    maskedIcon.style.setProperty("-webkit-mask-position", "center");
    maskedIcon.style.setProperty("-webkit-mask-repeat", "no-repeat");

    if (track.kind === TRACK_KIND.Master) {
      maskedIcon.append(createIcon(createIcon, "settings_audio"));
    } else {
      const avatarUrl = safeAvatarUrl(client?.avatarUrl || client?.avatar_url);
      if (avatarUrl) {
        const image = document.createElement("img");
        image.className = "ts-recording-track-avatar";
        image.src = avatarUrl;
        image.alt = "";
        image.draggable = false;
        image.referrerPolicy = "no-referrer";
        image.addEventListener("error", () => {
          image.replaceWith(createIcon(createIcon, "client_detailed_placeholder"));
        }, { once: true });
        maskedIcon.append(image);
      } else {
        maskedIcon.append(createIcon(createIcon, "client_detailed_placeholder"));
      }
    }
    itemStack.append(maskedIcon);
    icon.append(itemStack);
    return icon;
  }

  function memberAudioPreference(client) {
    return client && api.memberAudio
      ? api.memberAudio(client)
      : { volume: 1, volumeDb: 0, muted: false };
  }

  function memberAudioDb(client) {
    const preference = memberAudioPreference(client);
    const savedDb = Number(preference?.volumeDb);
    return Number.isFinite(savedDb) ? snapDb(savedDb) : gainToDb(preference?.volume);
  }

  function reportAsyncAudioError(result) {
    if (result && typeof result.catch === "function") {
      result.catch(error => {
        setMessage(error?.message || String(error || ""), "error");
      });
    }
    return result;
  }

  function setMemberAudioLevel(client, db, { commit = false, control } = {}) {
    if (!client) return undefined;
    const volumeDb = snapDb(db);
    const changes = {
      volume: dbToGain(volumeDb),
      volumeDb,
    };
    if (commit && typeof api.commitMemberAudio === "function") {
      return reportAsyncAudioError(api.commitMemberAudio(client, changes));
    }
    if (!commit && typeof api.setMemberAudioLive === "function") {
      return reportAsyncAudioError(api.setMemberAudioLive(client, changes, control));
    }
    if (!commit) {
      const audio = api.recordingAudio?.();
      if (typeof audio?.setStreamVolumeDb === "function") {
        audio.setStreamVolumeDb(client.id, volumeDb);
        return undefined;
      }
    }
    if (typeof api.setMemberAudio === "function") {
      return reportAsyncAudioError(api.setMemberAudio(client, changes));
    }
    return undefined;
  }

  function createClientVolume(client, displayName) {
    const clientVolume = document.createElement("div");
    clientVolume.className = "ts-client-volume ts-mixer-row-fader";
    const faderTaper = document.createElement("div");
    faderTaper.className = "audio-fader-taper client-fader";
    const slider = document.createElement("div");
    slider.className = "ts-slider ts-client-volume-slider";
    const track = document.createElement("span");
    track.className = "ts-slider-track";
    track.setAttribute("aria-hidden", "true");
    const fill = document.createElement("span");
    fill.className = "ts-slider-track-fill";
    track.append(fill);
    const zeroMark = document.createElement("span");
    zeroMark.className = "ts-slider-zero-mark";
    zeroMark.style.left = `${AUDIO_FADER_ZERO_UI}%`;
    zeroMark.textContent = "0";
    zeroMark.title = "0 dB";
    zeroMark.setAttribute("aria-hidden", "true");
    const knob = document.createElement("span");
    knob.className = "ts-slider-knob";
    knob.setAttribute("aria-hidden", "true");
    knob.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
        '<path class="ts-slider-knob-outer" d="M14.782 4.979c.163-.221.188-.515.064-.76a.73.73 0 0 0-.649-.399H1.803a.73.73 0 0 0-.649.399c-.124.245-.099.539.064.76l6.197 8.407A.718.718 0 0 0 8 13.682c.231 0 .448-.11.585-.296l6.197-8.407Z"/>' +
        '<path class="ts-slider-knob-inner" d="M12.371 6.205c.163-.22.187-.514.063-.759a.724.724 0 0 0-.649-.399H4.215c-.275 0-.526.154-.649.399-.124.245-.1.539.063.759l3.786 5.136A.718.718 0 0 0 8 11.637c.231 0 .448-.11.585-.296l3.786-5.136Z"/>' +
      '</svg>';
    const bubble = document.createElement("output");
    bubble.className = "ts-slider-knob-bubble";
    bubble.setAttribute("aria-live", "off");
    const input = document.createElement("input");
    input.type = "range";
    input.className = "ts-slider-input ts-client-volume-input";
    input.min = "0";
    input.max = "100";
    input.step = "0.01";
    input.setAttribute("aria-label", `${displayName} ${copy("clientVolume")}`);
    slider.append(track, zeroMark, input, knob, bubble);
    faderTaper.append(slider);
    clientVolume.append(faderTaper);

    let interaction = createAudioFaderInteractionState({ db: memberAudioDb(client) });

    function updateView(db) {
      const valueDb = snapDb(db);
      const position = dbToUi(valueDb);
      const label = formatDb(valueDb);
      const compactLabel = formatDbCompact(valueDb);
      input.value = String(position);
      input.setAttribute("aria-valuetext", label);
      bubble.value = compactLabel;
      bubble.textContent = compactLabel;
      clientVolume.style.setProperty("--ts-client-volume-position", `${position}%`);
    }

    function applyActions(actions) {
      for (const action of actions) {
        if (action.type === "live" || action.type === "commit") {
          updateView(action.db);
          setMemberAudioLevel(client, action.db, { commit: action.type === "commit", control: input });
        }
      }
    }

    input.addEventListener("pointerdown", event => {
      interaction = reduceAudioFaderEvent(interaction, {
        type: "pointerdown",
        altKey: event.altKey,
      }).state;
    }, { signal });
    input.addEventListener("input", () => {
      const result = reduceAudioFaderEvent(interaction, {
        type: "input",
        position: Number(input.value),
      });
      interaction = result.state;
      applyActions(result.actions);
    }, { signal });
    input.addEventListener("change", () => {
      const result = reduceAudioFaderEvent(interaction, {
        type: "change",
        position: Number(input.value),
      });
      interaction = result.state;
      applyActions(result.actions);
    }, { signal });
    const refresh = () => {
      interaction = createAudioFaderInteractionState({ db: memberAudioDb(client) });
      updateView(interaction.currentDb);
    };
    bindMemberAudioControl(input, client, refresh);
    for (const type of ["blur", "pointercancel"]) {
      input.addEventListener(type, () => {
        const savedDb = memberAudioDb(client);
        if (interaction.currentDb !== savedDb) setMemberAudioLevel(client, savedDb);
        refresh();
      }, { signal });
    }

    updateView(interaction.currentDb);
    return clientVolume;
  }

  function createTrackRow(track, index) {
    const row = document.createElement("div");
    row.className = "ts-recording-track ts-mixer-track";
    row.dataset.trackId = track.id;
    const displayName = displayRecordingTrackName(track);
    const color = track.kind === TRACK_KIND.Master
      ? "var(--tsv-tint2)"
      : recordingTrackColor(
        displayName,
        getComputedStyle(document.documentElement).getPropertyValue("--tsv-bg"),
      );
    row.style.setProperty("--ts-recording-track-color", color);
    row.style.setProperty("--ts-recording-bar", color);
    row.style.setProperty("--ts-recording-clip-fill", color);
    row.style.setProperty("--ts-recording-clip-stroke", color);
    row.classList.toggle("is-alternate", index % 2 === 1);
    row.classList.toggle("is-own", track.kind === TRACK_KIND.Capture);
    row.classList.toggle("is-recorded", track.state === TRACK_STATE.Recorded);
    row.classList.toggle("is-idle", track.state === TRACK_STATE.Idle);

    const headerNode = document.createElement("div");
    headerNode.className = "ts-recording-track-header";
    const status = document.createElement("span");
    status.className = "ts-recording-track-status";
    status.title = trackStatus(track);
    const headerContent = document.createElement("div");
    headerContent.className = "ts-recording-track-header-content";
    const icon = createTrackAvatar(track);
    const controls = document.createElement("div");
    controls.className = "ts-recording-track-controls ts-mixer-row-controls";
    const name = document.createElement("span");
    name.className = "ts-recording-track-name ts-mixer-row-name";
    name.textContent = displayName;
    name.title = displayName;
    controls.append(name);

    if (track.kind === TRACK_KIND.Client && track.clientId != null) {
      const client = context?.clients.find(entry => entry.id === track.clientId && entry.uid === track.uid);
      const audioPreference = memberAudioPreference(client);
      const faderLine = document.createElement("div");
      faderLine.className = "ts-recording-track-fader-line ts-mixer-row-fader-line";
      const mute = createButton();
      mute.className = "ts-recording-mute ts-mixer-mute";
      mute.textContent = "M";
      mute.disabled = !client;
      mute.classList.toggle("is-muted", audioPreference?.muted === true);
      mute.setAttribute("aria-label", audioPreference?.muted ? copy("unmute") : copy("mute"));
      if (client) bindMemberAudioControl(mute, client, () => {
        const muted = memberAudioPreference(client).muted;
        mute.classList.toggle("is-muted", muted);
        mute.setAttribute("aria-label", muted ? copy("unmute") : copy("mute"));
      });
      let muteBusy = false;
      mute.addEventListener("click", async () => {
        if (!client || !api.toggleMute) return;
        if (muteBusy) return;
        muteBusy = true;
        try {
          await api.toggleMute(client);
          const next = api.memberAudio?.(client);
          mute.classList.toggle("is-muted", next?.muted === true);
          mute.setAttribute("aria-label", next?.muted ? copy("unmute") : copy("mute"));
        } finally {
          muteBusy = false;
        }
      }, { signal });
      faderLine.append(mute);

      if (!hasMasterMode()) {
        controls.append(faderLine);
        headerContent.append(icon, controls);
        headerNode.append(status, headerContent);
        const { lane, canvas } = createTrackLane();
        row.append(headerNode, lane);
        return { row, canvas };
      }

      if (client) faderLine.append(createClientVolume(client, displayName));
      controls.append(faderLine);
    }

    headerContent.append(icon, controls);
    headerNode.append(status, headerContent);
    const { lane, canvas } = createTrackLane();
    row.append(headerNode, lane);
    return { row, canvas };
  }

  function createPlayhead() {
    const playhead = document.createElement("div");
    playhead.className = "ts-mixer-playhead";
    playhead.setAttribute("aria-hidden", "true");
    playhead.style.right = `${LIVE_EDGE_INSET - PLAYHEAD_WIDTH / 2}px`;
    playhead.style.width = `${PLAYHEAD_WIDTH}px`;
    return playhead;
  }

  function removePlayheads() {
    for (const container of [mixer, masterMixer]) {
      container.querySelector(":scope > .ts-mixer-playhead")?.remove();
    }
  }

  function renderTracks() {
    rebuildTrackState();
    trackRows.clear();
    mixer.replaceChildren();
    masterMixer.replaceChildren();

    const normalTracks = session.tracks.filter(track => track.kind !== TRACK_KIND.Master);
    const masterTracks = hasMasterMode()
      ? session.tracks.filter(track => track.kind === TRACK_KIND.Master)
      : [];

    if (normalTracks.length === 0) {
      const empty = document.createElement("p");
      empty.className = "ts-recording-empty";
      empty.textContent = copy("noTracks");
      mixer.append(empty);
    } else {
      const normalRuler = createRuler();
      mixer.append(normalRuler.row);
      normalTracks.forEach((track, index) => {
        const rendered = createTrackRow(track, index);
        trackRows.set(track.id, { ...rendered, rulerCanvas: normalRuler.canvas });
        mixer.append(rendered.row);
      });
      if (session.isRecording) mixer.append(createPlayhead());
    }

    masterMixer.hidden = masterTracks.length === 0;
    if (masterTracks.length > 0) {
      masterTracks.forEach(track => {
        const rendered = createTrackRow(track, 0);
        trackRows.set(track.id, { ...rendered, rulerCanvas: null });
        masterMixer.append(rendered.row);
      });
      if (session.isRecording) masterMixer.append(createPlayhead());
    }

    resizeCanvases();
  }

  function resizeCanvas(canvas, cssHeight) {
    if (!canvas) return false;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(cssHeight * ratio));
    if (canvas.width === width && canvas.height === height) return false;
    canvas.width = width;
    canvas.height = height;
    return true;
  }

  function resizeCanvases() {
    for (const rendered of trackRows.values()) {
      resizeCanvas(rendered.rulerCanvas, RULER_HEIGHT);
      resizeCanvas(rendered.canvas, TRACK_HEIGHT);
    }
  }

  function liveEdgeElapsedMs(now) {
    const elapsed = session.isRecording
      ? session.sessionElapsedMs(now)
      : session.sessionElapsedMs();
    return Math.max(0, elapsed - LIVE_EDGE_MS);
  }

  function rulerTickSeconds(cssWidth) {
    const pixelsPerSecond = BUCKET_WIDTH * BUCKETS_PER_SECOND;
    return RULER_TICK_SECONDS.find(
      seconds => seconds * pixelsPerSecond >= RULER_MIN_LABEL_SPACING,
    ) ?? RULER_TICK_SECONDS[RULER_TICK_SECONDS.length - 1];
  }

  function drawTrackGrid(context2d, cssWidth, cssHeight, elapsed) {
    const styles = getComputedStyle(document.documentElement);
    const gridMajor = styles.getPropertyValue("--ts-recording-grid-major").trim() ||
      (document.documentElement.dataset.theme === "light"
        ? "rgb(0 0 0 / 6%)"
        : "rgb(255 255 255 / 6%)");
    const majorSeconds = rulerTickSeconds(cssWidth);
    const pixelsPerSecond = BUCKET_WIDTH * BUCKETS_PER_SECOND;
    const elapsedSeconds = Math.max(0, elapsed) / 1000;
    const oldestSeconds = elapsedSeconds - cssWidth / pixelsPerSecond;
    context2d.fillStyle = gridMajor;
    for (
      let seconds = Math.ceil(oldestSeconds / majorSeconds) * majorSeconds;
      seconds <= elapsedSeconds;
      seconds += majorSeconds
    ) {
      const x = cssWidth - LIVE_EDGE_INSET - (elapsedSeconds - seconds) * pixelsPerSecond;
      context2d.fillRect(x - 0.5, 0, 1, cssHeight);
    }
  }

  function drawRuler(canvas, now) {
    if (!canvas?.isConnected) return;
    resizeCanvas(canvas, RULER_HEIGHT);
    const ratio = window.devicePixelRatio || 1;
    const context2d = canvas.getContext("2d");
    if (!context2d) return;
    const width = canvas.width;
    const height = canvas.height;
    context2d.clearRect(0, 0, width, height);
    context2d.save();
    context2d.scale(ratio, ratio);
    const cssWidth = width / ratio;
    const cssHeight = height / ratio;
    const elapsed = Math.max(0, session.sessionElapsedMs(now) - LIVE_EDGE_MS);
    const elapsedSeconds = elapsed / 1000;
    const pixelsPerSecond = BUCKET_WIDTH * BUCKETS_PER_SECOND;
    const oldestSeconds = elapsedSeconds - cssWidth / pixelsPerSecond;
    const tickSeconds = rulerTickSeconds(cssWidth);
    const styles = getComputedStyle(canvas.closest(".ts-recording-ruler") || document.documentElement);
    const major = styles.getPropertyValue("--ts-recording-ruler-playhead").trim() ||
      styles.getPropertyValue("--tsv-tint").trim() ||
      "#8ac5fc";
    const tickMajor = styles.getPropertyValue("--ts-recording-ruler-tick-major").trim() ||
      "hsla(0, 0%, 100%, 0.2)";
    const label = styles.getPropertyValue("--ts-recording-ruler-label").trim() || "#697a97";
    const foreground = styles.getPropertyValue("--tsv-contrast-bg").trim() || "#0b111d";
    const monospace = styles.getPropertyValue("--tsv-font-family-monospace").trim() || "monospace";
    const tickX = seconds =>
      cssWidth - LIVE_EDGE_INSET - (elapsedSeconds - seconds) * pixelsPerSecond;

    context2d.font = `10px ${monospace}`;
    context2d.textBaseline = "middle";
    context2d.textAlign = "left";
    context2d.lineWidth = 1;
    const ticks = [];
    context2d.fillStyle = tickMajor;
    for (
      let seconds = Math.ceil((oldestSeconds - tickSeconds) / tickSeconds) * tickSeconds;
      seconds <= elapsedSeconds;
      seconds += tickSeconds
    ) {
      const x = tickX(seconds);
      if (x < 0 || x > cssWidth) continue;
      context2d.fillRect(x - 0.5, cssHeight - 10, 1, 10);
      ticks.push(seconds);
    }
    if (session.isRecording) {
      context2d.fillStyle = label;
      for (const seconds of ticks) {
        if (seconds < 0) continue;
        const text = formatRulerTime(seconds * 1000);
        const x = tickX(seconds) + 4;
        if (x < cssWidth) context2d.fillText(text, x, cssHeight / 2 - 1);
      }
      const text = formatRulerTime(elapsed);
      const textWidth = context2d.measureText(text).width + 10;
      const centerY = cssHeight / 2 - 1;
      const labelX = Math.min(
        cssWidth - textWidth - LIVE_EDGE_INSET,
        Math.max(1, tickX(elapsedSeconds) - textWidth / 2),
      );
      context2d.beginPath();
      context2d.roundRect(labelX, centerY - 7.5, textWidth, 15, 3);
      context2d.fillStyle = major;
      context2d.fill();
      context2d.fillStyle = foreground;
      context2d.textAlign = "center";
      context2d.fillText(text, labelX + textWidth / 2, centerY);
    }
    context2d.restore();
  }

  function drawTrack(canvas, trackId, now) {
    if (!canvas?.isConnected) return;
    resizeCanvas(canvas, TRACK_HEIGHT);
    const ratio = window.devicePixelRatio || 1;
    const context2d = canvas.getContext("2d");
    if (!context2d) return;
    const width = canvas.width;
    const height = canvas.height;
    context2d.clearRect(0, 0, width, height);
    context2d.save();
    context2d.scale(ratio, ratio);
    const cssWidth = width / ratio;
    const cssHeight = height / ratio;
    const elapsed = liveEdgeElapsedMs(now);
    const newestBucket = Math.floor(elapsed / RECORDING_BUCKET_MS);
    const styles = getComputedStyle(document.documentElement);
    const trackRow = canvas.closest(".ts-recording-track");
    const tint = trackRow?.style.getPropertyValue("--ts-recording-bar").trim() ||
      styles.getPropertyValue("--tsv-tint").trim() ||
      "#1588fa";
    const buckets = session.waveform.getBuckets(trackId);
    drawTrackGrid(context2d, cssWidth, cssHeight, elapsed);
    const firstVisibleBucket = Math.max(
      0,
      newestBucket - Math.ceil(cssWidth / BUCKET_WIDTH) - 1,
    );
    const visible = buckets.filter(bucket =>
      bucket.peak > 0 &&
      bucket.bucket >= firstVisibleBucket &&
      bucket.bucket <= newestBucket,
    );
    const segments = [];
    let segmentStart = -1;
    let previousBucket = -1;
    for (const bucket of visible) {
      if (segmentStart < 0) {
        segmentStart = bucket.bucket;
      } else if (bucket.bucket - previousBucket > 5) {
        segments.push([segmentStart, previousBucket]);
        segmentStart = bucket.bucket;
      }
      previousBucket = bucket.bucket;
    }
    if (segmentStart >= 0) segments.push([segmentStart, previousBucket]);
    const peaks = new Map(visible.map(bucket => [bucket.bucket, bucket.peak]));
    const bucketX = bucket =>
      cssWidth - LIVE_EDGE_INSET - (newestBucket - bucket) * BUCKET_WIDTH;
    const clipHeight = Math.max(0, cssHeight - 8);
    const barHeight = Math.max(2, clipHeight - 6);
    for (const [first, last] of segments) {
      const left = bucketX(first - 1);
      const segmentWidth = bucketX(last + 2) - left;
      if (left + segmentWidth <= 0) continue;
      const radius = Math.min(5, segmentWidth / 2, clipHeight / 2);
      context2d.beginPath();
      context2d.roundRect(left, 4, segmentWidth, clipHeight, radius);
      context2d.globalAlpha = 0.16;
      context2d.fillStyle = tint;
      context2d.fill();
      context2d.globalAlpha = 0.35;
      context2d.strokeStyle = tint;
      context2d.lineWidth = 1;
      context2d.stroke();
      context2d.globalAlpha = 0.9;
      context2d.fillStyle = tint;
      for (let bucket = first; bucket <= last; bucket += 1) {
        const peak = peaks.get(bucket);
        if (!peak) continue;
        const x = bucketX(bucket);
        if (x < -BUCKET_WIDTH || x > cssWidth) continue;
        const amplitude = Math.max(2, peak * barHeight);
        context2d.fillRect(x, cssHeight / 2 - amplitude / 2, BUCKET_WIDTH, amplitude);
      }
      context2d.globalAlpha = 1;
    }
    context2d.restore();
  }

  function drawCanvases() {
    if (disposed || !visible) return;
    const now = recordingClock();
    const rulers = new Set(
      [...trackRows.values()]
        .map(rendered => rendered.rulerCanvas)
        .filter(Boolean),
    );
    for (const ruler of rulers) drawRuler(ruler, now);
    for (const [trackId, rendered] of trackRows) drawTrack(rendered.canvas, trackId, now);
    if (session.isRecording && !session.isPaused && visible) {
      frameRequest = requestAnimationFrame(drawCanvases);
    }
  }

  function startDrawing() {
    cancelAnimationFrame(frameRequest);
    if (visible && !disposed) frameRequest = requestAnimationFrame(drawCanvases);
  }

  function totalRecordedBytes() {
    let bytes = 0;
    for (const track of tracks.values()) {
      if (shouldRecordKind(track.kind)) bytes += track.writtenBytes;
    }
    return bytes;
  }

  function updateStats() {
    const elapsed = session.isRecording
      ? session.sessionElapsedMs()
      : session.state === RECORDING_STATE.Stopped
        ? session.frozenElapsedMs
        : 0;
    timeText.textContent = formatRecordingDuration(elapsed);
    sizeText.textContent = formatChannelFileSize(totalRecordedBytes(), 1);
    stats.hidden = !session.isRecording;
    statusDot.hidden = !session.isRecording;
    statusDot.classList.toggle("is-paused", session.state === RECORDING_STATE.Paused);
    statusText.textContent = session.state === RECORDING_STATE.Recording
      ? copy("recording")
      : session.state === RECORDING_STATE.Paused
        ? copy("paused")
        : session.state === RECORDING_STATE.Stopped
          ? copy("stopped")
          : copy("idle");
    startButton.disabled = starting || Boolean(savePromise) || session.isRecording;
    pauseButton.disabled = starting;
    stopButton.disabled = starting;
    const paused = session.state === RECORDING_STATE.Paused;
    const pauseLabel = paused ? copy("resume") : copy("pause");
    pauseButton.title = pauseLabel;
    pauseButton.setAttribute("aria-label", pauseLabel);
    pauseButton.replaceChildren(createIcon(createIcon, paused ? "play" : "pause"));
    const desiredControls = session.isRecording
      ? [statsItem, pauseItem, stopItem]
      : [startItem];
    const currentControls = [...controls.children];
    if (
      currentControls.length !== desiredControls.length ||
      desiredControls.some((item, index) => currentControls[index] !== item)
    ) {
      controls.replaceChildren(...desiredControls);
    }
    const hasFaders = hasMasterMode() && [...tracks.values()].some(track =>
      track.kind === TRACK_KIND.Client && !track.isSelf,
    );
    updateFaderHint();
    if (hasFaders && !hint.isConnected) {
      content.append(hint);
    } else if (!hasFaders) {
      hint.remove();
    }
    updateDroppedWarning();
    updateModeUi();
    updateFolderUi();
  }

  function startStats() {
    clearInterval(statsTimer);
    updateStats();
    statsTimer = setInterval(updateStats, 1000);
  }

  function stopStats() {
    clearInterval(statsTimer);
    statsTimer = 0;
    updateStats();
  }

  async function ensureWriter(track) {
    if (track.writer || !sessionDirectory || !shouldRecordKind(track.kind)) return track.writer;
    track.fileHandle = await sessionDirectory.getFileHandle(trackFilename(track), { create: true });
    track.writer = await track.fileHandle.createWritable();
    await track.writer.write(wavHeader(track.sampleRate || sampleRate, 0));
    return track.writer;
  }

  function queueTrackWrite(track, samples, position) {
    if (track.writeError) return;
    if (!sessionDirectory || track.writer === null && !outputDirectory) {
      if (!writeBudget.tryReserve()) {
        updateDroppedWarning();
        if (writeBudget.droppedChunks === 1) emitStatusChange();
        return;
      }
      track.chunks.push({ samples: samples.slice(), position });
      track.writtenSamples = position + samples.length;
      track.writtenBytes = track.writtenSamples * 2;
      return;
    }
    if (!writeBudget.tryReserve()) {
      updateDroppedWarning();
      if (writeBudget.droppedChunks === 1) emitStatusChange();
      return;
    }

    const bytes = pcm16Bytes(samples);
    track.writeChain = track.writeChain.then(async () => {
      try {
        const writer = track.writer || await ensureWriter(track);
        if (!writer) throw new Error("Recording writer is unavailable.");
        // A positional write preserves silence between bursts without queuing zero-filled PCM.
        await writer.write({ type: "write", position: 44 + position * 2, data: bytes });
        track.writtenSamples = position + samples.length;
        track.writtenBytes = track.writtenSamples * 2;
      } catch (error) {
        track.writeError = error;
        setMessage(copy("saveFailed"), "error");
      } finally {
        writeBudget.release();
      }
    });
  }

  function appendSamples(trackId, kind, samples, startFrame) {
    if (!session.isCapturing || !(samples instanceof Float32Array) || samples.length === 0) return;
    const track = kind === TRACK_KIND.Client ? clientTracks.get(trackId) : tracks.get(trackId);
    if (!track || track.state === TRACK_STATE.Gone || !shouldRecordKind(track.kind) || track.writeError) return;
    let position = track.samples;
    if (recordingContextClock && Number.isSafeInteger(startFrame)) {
      const range = session.sampleWindow(startFrame, samples.length, sampleRate);
      if (!range) return;
      samples = samples.subarray(range.skip);
      position = range.position;
    }
    track.samples += samples.length;
    track.sampleRate ||= sampleRate;
    track.state = TRACK_STATE.Recorded;
    queueTrackWrite(track, samples, position);
    const measurement = peakAndLevel(samples);
    session.addWaveformSample({
      trackId: track.id,
      kind: track.kind,
      elapsedMs: (position + samples.length) * 1000 / sampleRate,
      peak: measurement.peak,
      level: measurement.level,
    });
    const rendered = trackRows.get(track.id);
    rendered?.row.classList.remove("is-idle");
    rendered?.row.classList.add("is-recorded");
  }

  function recordingTap() {
    return {
      recordClients: shouldRecordKind(TRACK_KIND.Client),
      capture(samples, startFrame) {
        appendSamples("capture:self", TRACK_KIND.Capture, samples, startFrame);
      },
      client(streamId, samples, _settings, startFrame) {
        appendSamples(streamId, TRACK_KIND.Client, samples, startFrame);
      },
      master(samples, startFrame) {
        appendSamples("master:audio", TRACK_KIND.Master, samples, startFrame);
      },
    };
  }

  async function chooseOutputDirectory({ failureAction = "", reportErrors = true } = {}) {
    if (typeof api.chooseRecordingDirectory !== "function") {
      const error = new Error(copy("unsupportedFolder"));
      error.name = "NotSupportedError";
      if (reportErrors) {
        reportDirectorySelectionError(failureAction, error);
      }
      return null;
    }
    try {
      const revision = ++directoryRevision;
      const handle = await api.chooseRecordingDirectory();
      if (disposed || revision !== directoryRevision) return START_CANCELLED;
      if (!handle) {
        const error = new Error(copy("folderPickerFailed"));
        error.name = "InvalidDirectoryResultError";
        if (reportErrors) {
          reportDirectorySelectionError(failureAction, error);
        }
        return null;
      }
      outputDirectory = handle;
      outputDirectoryName = handle.name || copy("selectOutputFolder");
      safeLocalStorageSet(OUTPUT_NAME_STORAGE_KEY, outputDirectoryName);
      try {
        await api.writeRecordingDirectory?.(handle);
      } catch {}
      if (disposed || revision !== directoryRevision) return START_CANCELLED;
      updateFolderUi();
      setMessage("");
      return handle;
    } catch (error) {
      if (disposed) return START_CANCELLED;
      if (error?.name === "AbortError") return START_CANCELLED;
      if (reportErrors) {
        if (error?.name === "NotSupportedError") {
          const unsupported = new Error(copy("unsupportedFolder"));
          unsupported.name = "NotSupportedError";
          reportDirectorySelectionError(failureAction, unsupported);
        } else {
          reportDirectorySelectionError(failureAction, error);
        }
      }
      return null;
    }
  }

  async function restoreOutputDirectory() {
    if (outputDirectory || typeof api.readRecordingDirectory !== "function") return;
    try {
      const revision = directoryRevision;
      const handle = await api.readRecordingDirectory();
      if (!handle || disposed || revision !== directoryRevision) return;
      outputDirectory = handle;
      outputDirectoryName = handle.name || outputDirectoryName || copy("selectOutputFolder");
      safeLocalStorageSet(OUTPUT_NAME_STORAGE_KEY, outputDirectoryName);
      updateFolderUi();
    } catch {}
  }

  async function ensureDirectoryPermission(handle) {
    if (!handle) return false;
    const query = handle.queryPermission?.bind(handle);
    const request = handle.requestPermission?.bind(handle);
    if (typeof query === "function") {
      const current = await query({ mode: "readwrite" });
      if (current === "granted") return true;
      if (current === "denied" || typeof request !== "function") return false;
      return await request({ mode: "readwrite" }) === "granted";
    }
    return typeof handle.getDirectoryHandle === "function";
  }

  async function startRecording({ forceDirectoryPicker = false, reportErrors = true } = {}) {
    if (disposed || starting || savePromise || session.isRecording) return false;
    starting = true;
    updateRecordingMenu();
    updateModeUi();
    updateFolderUi();
    updateStats();
    const mode = session.mode;
    try {
      setMessage("");
      if (forceDirectoryPicker || !outputDirectory) {
        const handle = await chooseOutputDirectory({
          failureAction: reportErrors ? "start" : "",
          reportErrors,
        });
        if (handle === START_CANCELLED) return START_CANCELLED;
        if (!handle) return false;
      }
      const recordingContext = api.recordingContext?.() || {};
      if (!recordingContext.connected) {
        if (reportErrors) setActionError("start", new Error(copy("noTracks")));
        return false;
      }
      const permitted = await ensureDirectoryPermission(outputDirectory);
      if (disposed) return START_CANCELLED;
      if (!permitted) {
        if (reportErrors) setActionError("start", new Error(copy("permissionDenied")));
        return false;
      }

      context = recordingContext;
      sampleRate = Math.max(1, Number(api.recordingSampleRate?.()) || 48000);
      tracks.clear();
      clientTracks.clear();
      trackRows.clear();
      sessionDirectory = null;
      sessionDirectoryName = "";
      writeBudget.reset();
      sessionDirectory = await createSessionDirectory(outputDirectory, new Date());
      if (disposed) return START_CANCELLED;
      sessionDirectoryName = sessionDirectory.name || "";
      ensureCaptureAndMaster();
      for (const client of recordingContext.clients || []) {
        if (client.isSelf) continue;
        if (String(client.cid) === String(recordingContext.currentChannelId)) addClientTrack(client);
      }
      const opened = await Promise.allSettled(
        [...tracks.values()]
          .filter(track => shouldRecordKind(track.kind))
          .map(track => ensureWriter(track)),
      );
      const failure = opened.find(result => result.status === "rejected");
      if (failure) throw failure.reason;
      if (disposed) throw new DOMException("Disconnected", "AbortError");
      const latest = api.recordingContext?.();
      if (!latest?.connected || latest.selfId !== recordingContext.selfId || latest.selfUid !== recordingContext.selfUid) {
        throw new DOMException("Disconnected", "AbortError");
      }
      const audio = api.recordingAudio?.();
      if (!audio?.startRecordingTap?.(recordingTap())) {
        throw new Error("Audio capture is unavailable.");
      }
      recordingAudio = audio;
      recordingContextClock = audio.ctx ?? null;
      session.start({
        mode,
        outputDirectory: outputDirectoryName,
      });
      updateContext();
      startDrawing();
      startStats();
      applyRecordingTransition();
      return true;
    } catch (error) {
      detachRecordingAudio();
      await Promise.allSettled([...tracks.values()].map(track => track.writer?.abort()));
      if (disposed) return START_CANCELLED;
      tracks.clear();
      clientTracks.clear();
      trackRows.clear();
      sessionDirectory = null;
      sessionDirectoryName = "";
      session = new RecordingSession({ mode, clock: recordingClock });
      recordingStateTracker.sync({
        isRecording: session.isRecording,
        isPaused: session.isPaused,
      });
      renderTracks();
      if (reportErrors) setActionError("start", error);
      return false;
    } finally {
      starting = false;
      if (!disposed) {
        updateRecordingMenu();
        updateStats();
      }
    }
  }

  function detachRecordingAudio() {
    recordingAudio?.stopRecordingTap?.();
    recordingAudio = null;
    recordingContextClock = null;
  }

  async function finalizeTrack(track, totalFrames) {
    await track.writeChain;
    if (track.writeError) {
      await track.writer?.abort();
      return;
    }
    if (!track.writer && sessionDirectory && shouldRecordKind(track.kind)) await ensureWriter(track);
    if (!track.writer) return;
    const length = totalFrames ?? track.writtenSamples;
    if (typeof track.writer.seek === "function") {
      try {
        if (length !== track.writtenSamples) await track.writer.truncate(44 + length * 2);
        track.writtenSamples = length;
        track.writtenBytes = length * 2;
        await track.writer.seek(0);
        await track.writer.write(wavHeader(track.sampleRate || sampleRate, track.writtenSamples * 2));
        await track.writer.close();
      } catch (error) {
        await track.writer.abort().catch(() => {});
        throw error;
      } finally {
        track.writer = null;
      }
      return;
    }
    await track.writer.close();
    track.writer = null;
    if (!track.fileHandle || track.writtenSamples === 0) return;
    const headerWriter = await track.fileHandle.createWritable({ keepExistingData: true });
    await headerWriter.write(wavHeader(track.sampleRate || sampleRate, track.writtenSamples * 2));
    await headerWriter.close();
  }

  async function writeFallbackFiles(recordedTracks, totalFrames) {
    for (const track of recordedTracks) {
      if (!shouldRecordKind(track.kind) || track.writtenSamples === 0) continue;
      if (track.fileHandle) continue;
      const length = totalFrames ?? track.writtenSamples;
      if (length === 0) continue;
      const samples = new Float32Array(length);
      for (const chunk of track.chunks) {
        if (chunk.position >= length) continue;
        samples.set(chunk.samples.subarray(0, length - chunk.position), chunk.position);
      }
      for (let index = 0; index < track.chunks.length; index += 1) {
        writeBudget.release();
      }
      const bytes = encodeWavPcm16(samples, { sampleRate: track.sampleRate || sampleRate });
      const blob = new Blob([bytes], { type: "audio/wav" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = trackFilename(track);
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  }

  async function saveSession(totalFrames) {
    const recordedTracks = [...tracks.values()];
    const useFallback = !sessionDirectory;
    const results = await Promise.allSettled(recordedTracks.map(track => finalizeTrack(track, totalFrames)));
    if (results.some(result => result.status === "rejected") ||
        recordedTracks.some(track => track.writeError)) return false;
    if (useFallback) await writeFallbackFiles(recordedTracks, totalFrames);
    return true;
  }

  async function stopRecording({ reportErrors = true } = {}) {
    if (savePromise) return savePromise;
    if (!session.isRecording) return false;
    session.stop();
    const totalFrames = recordingContextClock
      ? Math.round(session.frozenElapsedMs * sampleRate / 1000)
      : null;
    detachRecordingAudio();
    savePromise = saveSession(totalFrames);
    try {
      if (!disposed) {
        removePlayheads();
        stopStats();
        startDrawing();
        rebuildTrackState();
        setMessage("");
        applyRecordingTransition();
      }
      const saved = await savePromise;
      if (!disposed && reportErrors) {
        if (saved) setMessage(copy("saved"));
        else setActionError("stop", new Error(copy("saveFailed")));
      }
      return saved;
    } finally {
      savePromise = null;
      if (!disposed) updateStats();
    }
  }

  function pauseRecording() {
    if (!session.pause()) return false;
    updateStats();
    drawCanvases();
    applyRecordingTransition();
    return true;
  }

  function resumeRecording() {
    if (!session.resume()) return false;
    updateStats();
    startDrawing();
    applyRecordingTransition();
    return true;
  }

  async function startHotkey() {
    if (session.isRecording) {
      return session.isPaused
        ? runWorkspaceAction("pause", { reportErrors: false })
        : false;
    }
    return startRecording({ reportErrors: false });
  }

  async function stopHotkey() {
    return session.isRecording ? runWorkspaceAction("stop", { reportErrors: false }) : false;
  }

  async function togglePauseHotkey() {
    return session.isRecording
      ? runWorkspaceAction("pause", { reportErrors: false })
      : false;
  }

  function setMode(value) {
    const next = normalizeRecordingMode(value);
    if (!session.setMode(next)) return false;
    safeLocalStorageSet(MODE_STORAGE_KEY, String(next));
    if (!session.isRecording) {
      ensureCaptureAndMaster();
      renderTracks();
    }
    updateModeUi();
    return true;
  }

  function updateContext() {
    if (disposed) return;
    const next = api.recordingContext?.() || {};
    context = next;
    if (session.isRecording && !next.connected) {
      void runWorkspaceAction("stop");
      return;
    }
    if (starting && !session.isRecording) return;
    if (session.state === RECORDING_STATE.Stopped) {
      renderTracks();
      updateStats();
      return;
    }
    const active = new Set(["capture:self", "master:audio"]);
    for (const client of next.clients || []) {
      if (client.isSelf) continue;
      if (String(client.cid) !== String(next.currentChannelId)) continue;
      const track = addClientTrack(client);
      active.add(track.id);
    }
    for (const track of tracks.values()) {
      if (track.kind === TRACK_KIND.Client && !active.has(track.id)) {
        if (session.isRecording) track.state = TRACK_STATE.Gone;
        else {
          tracks.delete(track.id);
          if (clientTracks.get(track.clientId) === track) clientTracks.delete(track.clientId);
        }
      }
    }
    renderTracks();
    updateStats();
  }

  async function dispose() {
    if (disposed) return;
    disposed = true;
    visible = false;
    closeMenu();
    abortController.abort();
    cancelAnimationFrame(frameRequest);
    clearInterval(statsTimer);
    recordingMenu.remove();
    statusListeners.clear();
    if (session.isRecording || savePromise) {
      const saved = await stopRecording({ reportErrors: false }).catch(() => false);
      if (!saved) api.notifyError?.(copy("saveFailed"), "recording", context?.serverName);
    }
  }

  async function runWorkspaceAction(action, { reportErrors = true } = {}) {
    if (disposed || starting || savePromise) return false;
    if (action === "start") return startRecording({ reportErrors });
    starting = true;
    updateModeUi();
    updateFolderUi();
    updateStats();
    try {
      await Promise.resolve();
      if (action === "pause") {
        const changed = session.isPaused ? resumeRecording() : pauseRecording();
        if (!changed && reportErrors) {
          setActionError("pause", new Error(copy("operationCancelled")));
        }
        return changed;
      }
      if (action === "stop") return await stopRecording({ reportErrors });
      return false;
    } catch (error) {
      if (reportErrors) setActionError(action, error);
      return false;
    } finally {
      starting = false;
      if (!disposed) {
        updateRecordingMenu();
        updateStats();
      }
    }
  }

  startButton.addEventListener("click", () => {
    void runWorkspaceAction("start");
  }, { signal });
  pauseButton.addEventListener("click", () => {
    void runWorkspaceAction("pause");
  }, { signal });
  stopButton.addEventListener("click", () => {
    void runWorkspaceAction("stop");
  }, { signal });
  folderButton.addEventListener("click", () => {
    if (starting || savePromise || disposed) return;
    starting = true;
    updateStats();
    void chooseOutputDirectory().finally(() => {
      starting = false;
      if (!disposed) updateStats();
    });
  }, { signal });
  modeButton.addEventListener("click", () => {
    modeMenu.hidden = !modeMenu.hidden;
    modeButton.setAttribute("aria-expanded", String(!modeMenu.hidden));
    if (!modeMenu.hidden) {
      const checked = modeOptions.get(session.mode);
      checked?.focus({ preventScroll: true });
    }
  }, { signal });
  for (const [value, option] of modeOptions) {
    option.addEventListener("click", () => {
      setMode(value);
      modeMenu.hidden = true;
      modeButton.setAttribute("aria-expanded", "false");
      modeButton.focus({ preventScroll: true });
    }, { signal });
  }
  modeMenu.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    modeMenu.hidden = true;
    modeButton.setAttribute("aria-expanded", "false");
    modeButton.focus({ preventScroll: true });
  }, { signal });
  window.addEventListener("resize", () => {
    resizeCanvases();
    closeMenu();
    startDrawing();
  }, { signal });

  recordingMenuPin.addEventListener("click", () => {
    if (typeof openWorkspace !== "function") return;
    openWorkspace();
    closeMenu();
  }, { signal });
  recordingMenuStart.addEventListener("click", () => {
    void runMenuAction("start");
  }, { signal });
  recordingMenuPause.addEventListener("click", () => {
    void runMenuAction("pause");
  }, { signal });
  recordingMenuStop.addEventListener("click", () => {
    void runMenuAction("stop");
  }, { signal });
  document.addEventListener("pointerdown", event => {
    if (recordingMenu.hidden || recordingMenu.contains(event.target) || menuAnchor?.contains(event.target)) return;
    closeMenu();
  }, { signal });
  document.addEventListener("keyup", event => {
    if (event.key !== "Escape" || recordingMenu.hidden) return;
    event.preventDefault();
    closeMenu();
  }, { signal });

  function show() {
    if (disposed) return false;
    visible = true;
    updateContext();
    startDrawing();
    return true;
  }

  function hide() {
    visible = false;
    cancelAnimationFrame(frameRequest);
    closeMenu();
  }

  function start() {
    context = api.recordingContext?.() || {};
    ensureCaptureAndMaster();
    for (const client of context.clients || []) {
      if (client.isSelf) continue;
      if (String(client.cid) === String(context.currentChannelId)) addClientTrack(client);
    }
    renderTracks();
    updateModeUi();
    updateFolderUi();
    updateStats();
    startDrawing();
    void restoreOutputDirectory();
  }

  return {
    start,
    show,
    hide,
    updateContext,
    dispose,
    openMenu,
    closeMenu,
    getStatus: statusSnapshot,
    subscribeStatus(listener) {
      if (typeof listener !== "function") return () => {};
      statusListeners.add(listener);
      listener(statusSnapshot());
      return () => statusListeners.delete(listener);
    },
    stopRecording,
    startRecording,
    startHotkey,
    stopHotkey,
    togglePauseHotkey,
    get session() {
      return session;
    },
    get tracks() {
      return [...tracks.values()];
    },
    get outputDirectoryName() {
      return outputDirectoryName;
    },
    get maxRecordingBuckets() {
      return MAX_RECORDING_BUCKETS;
    },
  };
}
