import {
  HOTKEY_ACTIONS,
  HOTKEY_CHANGED_EVENT,
  comboFromEvent,
  formatBindingDisplay,
  isIgnoredRecordingKey,
  normalizeCombo,
  normalizeKeybindState,
  readKeybindState,
  writeKeybindState,
} from "./keybind-settings.js";

export const PTT_HOTKEY_ACTION_ID = "ptt";

export const PTT_RECORDING_PHASE = Object.freeze({
  IDLE: "idle",
  RECORDING: "recording",
  COMMITTED: "committed",
  CANCELLED: "cancelled",
});

export function resolveMissingHotkeyAccess(
  capabilities = globalThis.tswebCapabilities,
) {
  if (!capabilities) return false;
  const capability = capabilities.missingHotkeyAccess;
  if (typeof capability === "function") {
    try {
      return Boolean(capability());
    } catch {
      return false;
    }
  }
  return capability === true;
}

const ACTION_LABELS = Object.freeze({
  ptt: Object.freeze({ zh: "按键通话 (PTT)", en: "Push to Talk (PTT)" }),
  pushMute: Object.freeze({ zh: "按键静音", en: "Push to Mute" }),
  mic: Object.freeze({ zh: "麦克风", en: "Microphone" }),
  speaker: Object.freeze({ zh: "扬声器", en: "Speaker" }),
  away: Object.freeze({ zh: "离开", en: "Away" }),
  replyWhisperer: Object.freeze({ zh: "回复上个密语者", en: "Reply last whisperer" }),
  quickWhisper: Object.freeze({ zh: "对选定对象快速密语", en: "Quick whisper to selected" }),
  whisperList: Object.freeze({ zh: "密语列表", en: "Whisper to List" }),
  streamFocused: Object.freeze({ zh: "直播当前应用", en: "Stream focused application" }),
  recordStart: Object.freeze({ zh: "开始录音", en: "Start Recording" }),
  recordStop: Object.freeze({ zh: "停止录音", en: "Stop Recording" }),
  recordTogglePause: Object.freeze({ zh: "暂停或继续录音", en: "Pause or Resume Recording" }),
});

const COPY = Object.freeze({
  zh: Object.freeze({
    title: "设置 {name} 热键",
    help: "点击后按下要使用的组合键。按 Esc 取消。",
    current: "当前热键：{binding}",
    empty: "未设置",
    pressKeys: "请按组合键",
    recording: "正在录制热键。按 Esc 取消。",
    ignoredKey: "Enter、Backspace 和 Delete 不会作为按键通话快捷键。",
    captured: "已录制 {binding}。选择“完成”保存。",
    conflict: "此组合键已分配给“{action}”。",
    confirm: "完成",
    cancel: "取消",
    committed: "按键通话快捷键已设置为 {binding}。",
    cancelled: "已取消热键录制。",
    saveFailed: "无法更新按键通话快捷键。",
  }),
  en: Object.freeze({
    title: "Set {name} hotkey",
    help: "Click, then press the key combination to use. Press Esc to cancel.",
    current: "Current hotkey: {binding}",
    empty: "Not assigned",
    pressKeys: "Press a key combination",
    recording: "Recording hotkey. Press Esc to cancel.",
    ignoredKey: "Enter, Backspace, and Delete are reserved and are not accepted for Push to Talk.",
    captured: "Captured {binding}. Select Complete to save.",
    conflict: "This combination is already assigned to “{action}”.",
    confirm: "Complete",
    cancel: "Cancel",
    committed: "Push to Talk is now assigned to {binding}.",
    cancelled: "Hotkey recording was cancelled.",
    saveFailed: "The Push to Talk hotkey could not be updated.",
  }),
});

function languageKey(language) {
  return language === "zh" ? "zh" : "en";
}

function copyFor(language) {
  return COPY[languageKey(language)];
}

function interpolate(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function actionLabel(actionId, language) {
  return ACTION_LABELS[actionId]?.[languageKey(language)] || actionId;
}

function cloneState(state) {
  if (typeof globalThis.structuredClone === "function") return globalThis.structuredClone(state);
  return JSON.parse(JSON.stringify(state));
}

function resolveKeybindState(options = {}) {
  if (Object.hasOwn(options, "state")) return normalizeKeybindState(options.state);
  const readState = options.readState || readKeybindState;
  return normalizeKeybindState(readState());
}

function activeProfileFromState(state) {
  return state?.profiles?.find(profile => profile.id === state.activeProfileId)
    || state?.profiles?.[0]
    || null;
}

function bindingFromState(state) {
  return activeProfileFromState(state)?.bindings?.[PTT_HOTKEY_ACTION_ID]?.[0] || null;
}

export function findPttHotkeyConflict(state, combo, ignoreIndex = 0) {
  const normalizedState = normalizeKeybindState(state);
  const profile = activeProfileFromState(normalizedState);
  const comparable = normalizeCombo(combo);
  if (!profile || !comparable) return null;

  for (const action of HOTKEY_ACTIONS) {
    const bindings = profile.bindings?.[action.id] || [];
    for (const [index, binding] of bindings.entries()) {
      if (action.id === PTT_HOTKEY_ACTION_ID && index === ignoreIndex) continue;
      if (normalizeCombo(binding?.combo) === comparable) {
        return {
          actionId: action.id,
          index,
          combo: comparable,
        };
      }
    }
  }
  return null;
}

export function readPttHotkeyBinding(options = {}) {
  const state = resolveKeybindState(options);
  const binding = bindingFromState(state);
  const language = options.language || "zh";
  const combo = normalizeCombo(binding?.combo);
  return {
    state,
    binding,
    combo,
    display: formatBindingDisplay(combo, language),
  };
}

export function updatePttHotkeyBinding(combo, options = {}) {
  const normalizedCombo = normalizeCombo(combo);
  if (!normalizedCombo) {
    return {
      ok: false,
      reason: "empty",
      conflict: null,
      state: resolveKeybindState(options),
    };
  }

  const currentState = resolveKeybindState(options);
  const conflict = findPttHotkeyConflict(currentState, normalizedCombo, 0);
  if (conflict) {
    return {
      ok: false,
      reason: "conflict",
      conflict,
      state: currentState,
    };
  }

  const next = cloneState(currentState);
  const profile = activeProfileFromState(next);
  const bindings = Array.isArray(profile.bindings[PTT_HOTKEY_ACTION_ID])
    ? profile.bindings[PTT_HOTKEY_ACTION_ID]
    : [];
  const previous = bindings[0] || { combo: "", mode: "" };
  bindings[0] = {
    ...previous,
    combo: normalizedCombo,
  };
  profile.bindings[PTT_HOTKEY_ACTION_ID] = bindings;

  const writeState = options.writeState || writeKeybindState;
  const savedState = writeState(next) || next;
  const binding = bindingFromState(savedState);

  if (typeof options.onChange === "function") {
    options.onChange({
      actionId: PTT_HOTKEY_ACTION_ID,
      combo: normalizedCombo,
      previousCombo: normalizeCombo(previous.combo),
      state: savedState,
    });
  }

  if (options.documentRef && typeof globalThis.CustomEvent === "function") {
    options.documentRef.dispatchEvent(new globalThis.CustomEvent(HOTKEY_CHANGED_EVENT, {
      bubbles: true,
      detail: {
        actionId: PTT_HOTKEY_ACTION_ID,
        combo: normalizedCombo,
      },
    }));
  }

  return {
    ok: true,
    reason: "",
    conflict: null,
    binding,
    combo: normalizedCombo,
    state: savedState,
  };
}

export function createPttRecordingState({
  currentCombo = "",
  language = "zh",
} = {}) {
  const combo = normalizeCombo(currentCombo);
  return {
    phase: PTT_RECORDING_PHASE.IDLE,
    language: languageKey(language),
    initialCombo: combo,
    draftCombo: combo,
    commitCombo: combo,
    conflict: null,
    feedback: "",
    ignoredKey: "",
  };
}

export function pttRecordingReducer(state, action = {}) {
  const language = state?.language || "zh";
  const labels = copyFor(language);
  const current = state || createPttRecordingState({ language });

  if (action.type === "start") {
    const combo = normalizeCombo(action.combo ?? current.commitCombo);
    return {
      ...current,
      phase: PTT_RECORDING_PHASE.RECORDING,
      initialCombo: combo,
      draftCombo: combo,
      commitCombo: combo,
      conflict: null,
      feedback: labels.recording,
      ignoredKey: "",
    };
  }

  if (action.type === "keydown") {
    if (current.phase !== PTT_RECORDING_PHASE.RECORDING) return current;
    const event = action.event || {};
    if (event.code === "Escape") {
      return {
        ...current,
        phase: PTT_RECORDING_PHASE.CANCELLED,
        draftCombo: current.commitCombo,
        conflict: null,
        feedback: labels.cancelled,
        ignoredKey: "",
      };
    }

    const combo = comboFromEvent(event);
    if (!combo || isIgnoredRecordingKey(event.code)) {
      return {
        ...current,
        conflict: null,
        feedback: labels.ignoredKey,
        ignoredKey: event.code || "modifier",
      };
    }

    const conflict = action.conflict || null;
    const binding = formatBindingDisplay(combo, language);
    return {
      ...current,
      draftCombo: combo,
      conflict,
      feedback: conflict
        ? interpolate(labels.conflict, {
          action: actionLabel(conflict.actionId, language),
        })
        : interpolate(labels.captured, { binding }),
      ignoredKey: "",
    };
  }

  if (action.type === "confirm") {
    if (current.phase !== PTT_RECORDING_PHASE.RECORDING) return current;
    if (current.conflict) return current;
    if (!current.draftCombo) {
      return {
        ...current,
        feedback: labels.pressKeys,
      };
    }
    return {
      ...current,
      phase: PTT_RECORDING_PHASE.COMMITTED,
      commitCombo: current.draftCombo,
      conflict: null,
      feedback: interpolate(labels.committed, {
        binding: formatBindingDisplay(current.draftCombo, language),
      }),
      ignoredKey: "",
    };
  }

  if (action.type === "blur") {
    if (current.phase !== PTT_RECORDING_PHASE.RECORDING) return current;
    const draftCombo = normalizeCombo(current.draftCombo);
    const initialCombo = normalizeCombo(current.initialCombo);
    if (!draftCombo || current.conflict || draftCombo === initialCombo) {
      return {
        ...current,
        phase: PTT_RECORDING_PHASE.IDLE,
        draftCombo: current.commitCombo,
        feedback: current.conflict ? current.feedback : "",
        ignoredKey: "",
      };
    }
    return {
      ...current,
      phase: PTT_RECORDING_PHASE.COMMITTED,
      commitCombo: draftCombo,
      conflict: null,
      feedback: interpolate(labels.committed, {
        binding: formatBindingDisplay(draftCombo, language),
      }),
      ignoredKey: "",
    };
  }

  if (action.type === "cancel") {
    if (current.phase !== PTT_RECORDING_PHASE.RECORDING) return current;
    return {
      ...current,
      phase: PTT_RECORDING_PHASE.CANCELLED,
      draftCombo: current.commitCombo,
      conflict: null,
      feedback: labels.cancelled,
      ignoredKey: "",
    };
  }

  if (action.type === "reset") {
    return createPttRecordingState({
      currentCombo: action.combo ?? current.commitCombo,
      language,
    });
  }

  return current;
}

export function pttHotkeyEditorMarkup({
  language = "zh",
  binding = null,
  enabled = true,
  idPrefix = "ptt-hotkey-editor",
} = {}) {
  const labels = copyFor(language);
  const combo = normalizeCombo(binding?.combo);
  const display = formatBindingDisplay(combo, language) || labels.empty;
  const titleId = `${idPrefix}-title`;
  const helpId = `${idPrefix}-help`;
  const statusId = `${idPrefix}-status`;
  const title = interpolate(labels.title, {
    name: actionLabel(PTT_HOTKEY_ACTION_ID, language),
  });
  const describedBy = `${helpId} ${statusId}`;
  const rootLabel = interpolate(labels.current, { binding: display });

  return [
    `<section class="ts-audio-ptt-editor ptt-hotkey-editor" data-ptt-hotkey-editor data-enabled="${enabled ? "true" : "false"}" role="group" aria-labelledby="${titleId}"${enabled ? "" : " hidden"}>`,
    `<div class="ts-card ts-widget full ptt-hotkey-editor-card">`,
    `<div id="${helpId}" hidden>${escapeHtml(labels.help)}</div>`,
    `<div class="ts-keybinds-hotkeys-container">`,
    `<div class="tsv-list tsv-no-padding ts-keybinds-hotkeys-group">`,
    `<div class="tsv-item ts-keybinds-hotkeys-entry ptt-hotkey-row" data-ptt-row role="button" tabindex="${enabled ? "0" : "-1"}" aria-disabled="${enabled ? "false" : "true"}" aria-describedby="${describedBy}" aria-label="${escapeHtml(`${title}，${rootLabel}`)}">`,
    `<div class="ts-keybinds-hotkeys-entry-descriptor">`,
    `<span id="${titleId}" class="ts-keybinds-hotkeys-entry-name tsv-text-truncate">${escapeHtml(title)}</span>`,
    `</div>`,
    `<div class="ts-keybinds-hotkeys-entry-value">`,
    `<div class="ts-keybinds-hotkeys-key tsv-flex-center ts-keybinds-hotkeys-entry-details">`,
    `<span data-ptt-display>${escapeHtml(display)}</span>`,
    `</div>`,
    `</div>`,
    `<div class="ts-keybinds-hotkeys-entry-status" data-ptt-recording-status role="img" aria-label="${escapeHtml(labels.recording)}" hidden><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" focusable="false"><use href="/ts-icons.svg#status_recording"></use></svg></div>`,
    `<div class="ts-keybind-hotkeys-entry-actions tsv-flex-center">`,
    `<button class="ptt-hotkey-action ptt-hotkey-confirm tsv-is-constructive" data-ptt-confirm type="button" aria-label="${escapeHtml(labels.confirm)}" hidden>`,
    `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><use href="/ts-icons.svg#item_accept"></use></svg>`,
    `</button>`,
    `<button class="ptt-hotkey-action ptt-hotkey-cancel tsv-is-destructive" data-ptt-cancel type="button" aria-label="${escapeHtml(labels.cancel)}" hidden>`,
    `<svg viewBox="0 0 23 23" aria-hidden="true" focusable="false"><use href="/ts-icons.svg#item_decline"></use></svg>`,
    `</button>`,
    `</div>`,
    `<div class="tsv-item-highlight"></div>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `<div id="${statusId}" class="ptt-hotkey-editor-status" data-ptt-status role="status" aria-live="polite" aria-atomic="true"></div>`,
    `</div>`,
    `</section>`,
  ].join("");
}

export function setupPttHotkeyEditor({
  root,
  readState,
  writeState,
  getLanguage = () => "zh",
  onChange,
  documentRef = globalThis.document,
} = {}) {
  if (!root?.querySelector || !root?.querySelectorAll) {
    throw new TypeError("setupPttHotkeyEditor requires an injectable DOM root");
  }

  const existing = root.querySelector("[data-ptt-hotkey-editor]");
  if (!existing && "innerHTML" in root) {
    root.innerHTML = pttHotkeyEditorMarkup({
      language: getLanguage(),
      binding: readPttHotkeyBinding({ readState, language: getLanguage() }).binding,
    });
  }

  const editor = root.querySelector("[data-ptt-hotkey-editor]");
  const row = root.querySelector("[data-ptt-row]");
  const display = root.querySelector("[data-ptt-display]");
  const status = root.querySelector("[data-ptt-status]");
  const recordingStatus = root.querySelector("[data-ptt-recording-status]");
  const confirm = root.querySelector("[data-ptt-confirm]");
  const cancel = root.querySelector("[data-ptt-cancel]");
  if (!editor || !row || !display || !status || !recordingStatus || !confirm || !cancel) {
    throw new TypeError("PTT hotkey editor markup is incomplete");
  }

  const language = languageKey(getLanguage());
  const labels = copyFor(language);
  const initial = readPttHotkeyBinding({ readState, language });
  let recording = createPttRecordingState({
    currentCombo: initial.combo,
    language,
  });
  let currentBinding = initial.binding;

  function focusLabel() {
    const displayValue = formatBindingDisplay(recording.commitCombo, language) || labels.empty;
    const title = interpolate(labels.title, {
      name: actionLabel(PTT_HOTKEY_ACTION_ID, language),
    });
    return `${title}，${interpolate(labels.current, { binding: displayValue })}`;
  }

  function paint() {
    const isRecording = recording.phase === PTT_RECORDING_PHASE.RECORDING;
    const draftDisplay = formatBindingDisplay(recording.draftCombo, language);
    const currentDisplay = formatBindingDisplay(
      normalizeCombo(currentBinding?.combo),
      language,
    ) || labels.empty;

    row.classList?.toggle("ts-keybinds-hotkeys-entry-recording", isRecording);
    row.classList?.toggle("is-recording", isRecording);
    row.classList?.toggle("has-conflict", Boolean(recording.conflict));
    status.classList?.toggle("has-conflict", Boolean(recording.conflict));
    row.setAttribute?.("aria-pressed", isRecording ? "true" : "false");
    row.setAttribute?.("aria-label", focusLabel());
    display.textContent = isRecording
      ? draftDisplay || labels.pressKeys
      : currentDisplay;
    status.textContent = recording.feedback;
    recordingStatus.hidden = !isRecording;
    confirm.hidden = !isRecording;
    confirm.disabled = Boolean(recording.conflict);
    cancel.hidden = !isRecording;
  }

  function emitChange(result) {
    if (typeof onChange === "function") onChange(result);
  }

  function start(event) {
    if (event && editor.dataset?.enabled === "false") return;
    const latest = readPttHotkeyBinding({ readState, language });
    currentBinding = latest.binding;
    recording = pttRecordingReducer(recording, {
      type: "start",
      combo: latest.combo,
    });
    paint();
    row.focus?.({ preventScroll: true });
  }

  function cancelRecording() {
    recording = pttRecordingReducer(recording, { type: "cancel" });
    paint();
  }

  function finishRecording(actionType, event) {
    event?.stopPropagation?.();
    const confirmed = pttRecordingReducer(recording, { type: actionType });
    if (confirmed.phase !== PTT_RECORDING_PHASE.COMMITTED) {
      recording = confirmed;
      paint();
      return;
    }

    const result = updatePttHotkeyBinding(confirmed.commitCombo, {
      readState,
      writeState,
      onChange: emitChange,
      documentRef,
    });
    if (!result.ok) {
      recording = {
        ...confirmed,
        phase: PTT_RECORDING_PHASE.RECORDING,
        conflict: result.conflict,
        feedback: result.conflict
          ? interpolate(labels.conflict, {
            action: actionLabel(result.conflict.actionId, language),
          })
          : labels.saveFailed,
      };
      paint();
      return;
    }

    currentBinding = result.binding;
    recording = confirmed;
    paint();
  }

  function confirmRecording(event) {
    finishRecording("confirm", event);
  }

  function onRowClick(event) {
    if (recording.phase === PTT_RECORDING_PHASE.RECORDING) return;
    start(event);
  }

  function onRowKeydown(event) {
    if (recording.phase !== PTT_RECORDING_PHASE.RECORDING) {
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault?.();
        start(event);
      }
      return;
    }

    event.preventDefault?.();
    event.stopPropagation?.();
    const keyState = readPttHotkeyBinding({ readState, language }).state;
    const combo = comboFromEvent(event);
    const conflict = combo
      ? findPttHotkeyConflict(keyState, combo, 0)
      : null;
    recording = pttRecordingReducer(recording, {
      type: "keydown",
      event,
      conflict,
    });
    paint();
  }

  function onFocusOut(event) {
    if (recording.phase !== PTT_RECORDING_PHASE.RECORDING) return;
    if (event.relatedTarget && root.contains?.(event.relatedTarget)) return;
    finishRecording("blur", event);
  }

  function onConfirmClick(event) {
    confirmRecording(event);
  }

  function onCancelClick(event) {
    event?.stopPropagation?.();
    cancelRecording();
  }

  row.addEventListener("click", onRowClick);
  row.addEventListener("keydown", onRowKeydown);
  root.addEventListener("focusout", onFocusOut);
  confirm.addEventListener("click", onConfirmClick);
  cancel.addEventListener("click", onCancelClick);
  paint();

  return {
    destroy() {
      row.removeEventListener("click", onRowClick);
      row.removeEventListener("keydown", onRowKeydown);
      root.removeEventListener("focusout", onFocusOut);
      confirm.removeEventListener("click", onConfirmClick);
      cancel.removeEventListener("click", onCancelClick);
    },
    refresh() {
      const latest = readPttHotkeyBinding({ readState, language });
      currentBinding = latest.binding;
      recording = pttRecordingReducer(recording, {
        type: "reset",
        combo: latest.combo,
      });
      paint();
    },
    start,
    cancel: cancelRecording,
    getState() {
      return {
        ...recording,
        currentBinding: currentBinding ? { ...currentBinding } : null,
      };
    },
  };
}
