import {
  OPENH264_LOAD_STATES,
  VIDEO_CAPABILITY_STATES,
  VIDEO_CODEC_ORDER,
  VideoRuntimeModel,
  detectVideoRuntimeCapabilities,
  isVideoCodecCatalog,
} from "./video-runtime-model.js";

const VIDEO_CODER_STORAGE_KEY = "tsweb_video_codec_overrides_v1";

const LABELS = Object.freeze({
  zh: Object.freeze({
    title: "硬件加速",
    openH264Title: "使用 Cisco OpenH264",
    openH264Enabled: "允许客户端使用 Cisco Systems, Inc. 提供的 OpenH264 视频编解码器进行视频编码和解码",
    openH264Disabled: "客户端不使用 Cisco Systems, Inc. 提供的 OpenH264 视频编解码器进行视频编码和解码",
    openH264Loading: "正在加载来自 Cisco 的 OpenH264 二进制文件...",
    openH264Error: reason => `未能加载 OpenH264：${reason}`,
    hardwareTitle: "使用硬件加速",
    hardwareEnabled: "允许客户端使用专用硬件对直播进行编码/解码",
    hardwareDisabled: "客户端不使用专用硬件对直播进行编码/解码",
    advancedTitle: "更改特定硬件后端并配置高级设置",
    loading: "正在加载硬件加速后端...",
    loadFailed: "无法加载硬件加速后端",
    unsupported: "编解码器不受支持",
    encoding: "编码",
    decoding: "解码",
    encodingInfo: codec => `选择要用于编码 ${codec} 直播的后端。`,
    decodingInfo: codec => `选择要用于解码 ${codec} 直播的后端。`,
    settings: "设置",
    back: "返回",
    resetAll: "重置为默认值",
    resetOption: "重置为默认值",
    unset: "未设置/自动",
    noInfo: "此选项没有可用信息",
    decrease: "减小",
    increase: "增大",
    selectCoder: "选择后端",
    openAdvanced: "打开高级设置",
    expand: "展开硬件加速后端",
    collapse: "收起硬件加速后端",
  }),
  en: Object.freeze({
    title: "Hardware Acceleration",
    openH264Title: "Use Cisco OpenH264",
    openH264Enabled: "The client is allowed to use the OpenH264 Video Codec provided by Cisco Systems, Inc. for video encoding and decoding",
    openH264Disabled: "The client doesn't use the OpenH264 Video Codec provided by Cisco Systems, Inc. for video encoding and decoding",
    openH264Loading: "Loading the OpenH264 binary from Cisco...",
    openH264Error: reason => `Failed to load OpenH264: ${reason}`,
    hardwareTitle: "Use Hardware Acceleration",
    hardwareEnabled: "The client is allowed to use dedicated hardware for encoding/decoding of streams",
    hardwareDisabled: "The client doesn't use dedicated hardware for encoding/decoding of streams",
    advancedTitle: "Change specific hardware backends and configure advanced settings",
    loading: "Loading Hardware Acceleration Backends...",
    loadFailed: "Unable to load hardware acceleration backends",
    unsupported: "Unsupported Codec",
    encoding: "Encoding",
    decoding: "Decoding",
    encodingInfo: codec => `Choose the Backend that should be used for encoding ${codec} streams.`,
    decodingInfo: codec => `Choose the Backend that should be used for decoding ${codec} streams.`,
    settings: "Settings",
    back: "Back",
    resetAll: "Reset to Defaults",
    resetOption: "Reset to Default",
    unset: "Unset / Auto",
    noInfo: "No Information for this Option available",
    decrease: "Decrease",
    increase: "Increase",
    selectCoder: "Select backend",
    openAdvanced: "Open advanced settings",
    expand: "Expand hardware acceleration backends",
    collapse: "Collapse hardware acceleration backends",
  }),
});

const SETTINGS_ICON = '<span class="settings-icon tsv-icon-settings" aria-hidden="true">' +
  '<svg viewBox="0 0 22 22"><use href="/ts-icons.svg#settings"></use></svg></span>';
const EXPAND_ICON = '<svg class="ts-video-expander-icon" viewBox="0 0 22 22" aria-hidden="true">' +
  '<use href="/ts-icons.svg#item_expand"></use></svg>';
const RESET_ICON = '<svg class="ts-video-reset-icon" viewBox="0 0 22 22" aria-hidden="true">' +
  '<path d="M15.0585 16.6797C13.6743 17.7797 11.9327 18.2839 10.1818 18.0822C8.42184 17.8806 6.84517 17.0097 5.74517 15.6256C5.08517 14.8006 4.64517 13.8564 4.43434 12.8389C4.33351 12.3439 3.85684 12.0231 3.35267 12.1239C2.85767 12.2247 2.53684 12.7106 2.63767 13.2056C2.90351 14.5164 3.47184 15.7172 4.30601 16.7714C5.71767 18.5406 7.72517 19.6589 9.97101 19.9064C10.301 19.9431 10.6218 19.9614 10.9427 19.9614C12.8493 19.9614 14.6827 19.3197 16.1952 18.1189C19.8435 15.2131 20.4485 9.87807 17.5427 6.22974C14.7468 2.70057 9.69601 2.02224 6.05684 4.5889L6.46017 3.22307C6.60684 2.73724 6.33184 2.2239 5.84601 2.07724C5.36017 1.93057 4.84684 2.21474 4.70017 2.70057L3.50851 6.7339C3.43517 6.99974 3.48101 7.2839 3.63684 7.51307C3.79267 7.74224 4.04017 7.8889 4.31517 7.90724L8.11017 8.23724H8.19267C8.66017 8.23724 9.06351 7.87974 9.10934 7.40307C9.15517 6.8989 8.77934 6.44974 8.27517 6.41307L6.82684 6.28474C9.68684 4.02974 13.8485 4.5064 16.1127 7.3664C18.3952 10.2264 17.9185 14.4064 15.0585 16.6797Z"></path>' +
'</svg>';
const NUMBER_DECREASE_ICON = '<svg class="ts-video-number-icon" viewBox="0 0 16 16" aria-hidden="true">' +
  '<path d="M12 8c0-.401-.326-.727-.727-.727H4.727C4.326 7.273 4 7.599 4 8s.326.727.727.727h6.546C11.674 8.727 12 8.401 12 8Z"></path>' +
'</svg>';
const NUMBER_INCREASE_ICON = '<svg class="ts-video-number-icon" viewBox="0 0 16 16" aria-hidden="true">' +
  '<path d="M8 12c.401 0 .727-.326.727-.727V4.727C8.727 4.326 8.401 4 8 4s-.727.326-.727.727v6.546C7.273 11.674 7.599 12 8 12Z"></path>' +
  '<path d="M12 8c0-.401-.326-.727-.727-.727H4.727C4.326 7.273 4 7.599 4 8s.326.727.727.727h6.546C11.674 8.727 12 8.401 12 8Z"></path>' +
'</svg>';

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function directionLabel(direction) {
  return direction === "encoders" ? "encoding" : "decoding";
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeOptionValue(value, option) {
  if (option.type === "bool") return Boolean(value);
  if (option.type === "int") {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return option.defaultValue;
    const integer = Math.trunc(numeric);
    const min = Number.isFinite(Number(option.min)) ? Number(option.min) : -Infinity;
    const max = Number.isFinite(Number(option.max)) ? Number(option.max) : Infinity;
    return Math.min(max, Math.max(min, integer));
  }
  if (option.type === "float") {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return option.defaultValue;
    const min = Number.isFinite(Number(option.min)) ? Number(option.min) : -Infinity;
    const max = Number.isFinite(Number(option.max)) ? Number(option.max) : Infinity;
    return Math.min(max, Math.max(min, numeric));
  }
  return value == null ? option.defaultValue : String(value);
}

function sameOptionValue(left, right) {
  if (typeof left === "number" || typeof right === "number") {
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    return Number.isFinite(leftNumber) && Number.isFinite(rightNumber) &&
      leftNumber === rightNumber;
  }
  return left === right;
}

function optionDisplay(value) {
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

function findOptionForValue(option, value) {
  return option.constValues?.find(candidate => sameOptionValue(candidate.value, value)) || null;
}

export function videoSettingsMarkup() {
  return `
    <div class="ts-video-settings" data-video-view="base">
      <section class="tsv-widget-wrapper settings-widget ts-video-settings-base">
        <div class="tsv-widget-section-header settings-widget-heading">
          <div class="title" data-video-copy="title"></div>
        </div>
        <div class="ts-card ts-widget full">
          <div class="ts-card-content">
            <div class="ts-card-setting-container ts-video-setting-row" data-video-toggle-row="openh264">
              <label class="ts-video-toggle">
                <span class="ts-video-toggle-copy">
                  <strong data-video-copy="openH264Title"></strong>
                  <span class="tsv-font-subtitle" data-video-toggle-description="openh264"></span>
                  <span class="ts-font-small" data-video-open-h264-status hidden></span>
                </span>
                <input class="settings-visually-hidden" type="checkbox" data-video-toggle="openh264">
                <span class="ts-toggle" aria-hidden="true"><i></i></span>
              </label>
            </div>
            <div class="ts-card-setting-container ts-video-setting-row" data-video-toggle-row="hardware">
              <label class="ts-video-toggle">
                <span class="ts-video-toggle-copy">
                  <strong data-video-copy="hardwareTitle"></strong>
                  <span class="tsv-font-subtitle" data-video-toggle-description="hardware"></span>
                </span>
                <input class="settings-visually-hidden" type="checkbox" data-video-toggle="hardware">
                <span class="ts-toggle" aria-hidden="true"><i></i></span>
              </label>
            </div>
            <button class="ts-video-settings-expander" type="button" data-video-expander aria-expanded="false">
              <span data-video-copy="advancedTitle"></span>
              ${EXPAND_ICON}
            </button>
            <div class="ts-card-setting-container ts-card-settings-container-half-collapsable ts-card-settings-container-half-collapsed"
              data-video-codecs>
              <div class="ts-video-loading" data-video-loading>
                <span class="ts-video-loader" aria-hidden="true"></span>
                <span data-video-copy="loading"></span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
    <div class="ts-video-settings ts-video-settings-advanced-page" data-video-view="advanced" hidden>
      <section class="tsv-widget-wrapper settings-widget ts-video-settings-base">
        <div class="tsv-widget-section-header settings-widget-heading ts-video-advanced-heading">
          <div class="title" data-video-advanced-title></div>
          <button class="ts-widget-header-back-button" type="button" data-video-back>
            <span class="ts-video-back-icon" aria-hidden="true">${EXPAND_ICON}</span>
            <span data-video-copy="back"></span>
          </button>
        </div>
        <div class="ts-card ts-widget full">
          <div class="ts-card-content" data-video-advanced-rows></div>
        </div>
      </section>
    </div>`;
}

export function setupVideoSettings({
  root,
  settingKeys,
  readSetting,
  writeSetting,
  notifyChange,
  getLanguage,
  onRuntimeConfigChange,
}) {
  if (!(root instanceof Element)) {
    throw new TypeError("Video settings require a settings page element");
  }

  const baseView = root.querySelector('[data-video-view="base"]');
  const advancedView = root.querySelector('[data-video-view="advanced"]');
  const codecContainer = baseView.querySelector("[data-video-codecs]");
  const advancedRows = advancedView.querySelector("[data-video-advanced-rows]");
  const content = root.closest(".settings-content");
  const expander = baseView.querySelector("[data-video-expander]");
  let sourceCatalog = null;
  let catalog = null;
  let catalogRequest = null;
  let loadingError = null;
  let expanded = false;
  let activeAdvanced = null;
  let baseScrollTop = 0;
  let lastLanguage = String(getLanguage?.() || "zh");
  const videoModel = createVideoModel();

  window.addEventListener("pagehide", () => {
    catalogRequest?.abort();
    catalogRequest = null;
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted && !catalog) void loadCatalog();
  });

  function labels() {
    return LABELS[lastLanguage] || LABELS.zh;
  }

  function detectPlatform() {
    const platform = String(
      navigator.platform ||
      navigator.userAgentData?.platform ||
      "",
    ).toLowerCase();
    if (platform.includes("mac")) return "macos";
    if (platform.includes("win")) return "windows";
    if (platform.includes("linux")) return "linux";
    return "other";
  }

  function readStoredUserData() {
    try {
      return JSON.parse(localStorage.getItem(VIDEO_CODER_STORAGE_KEY) || "null");
    } catch (_) {
      return null;
    }
  }

  function createVideoModel() {
    const model = new VideoRuntimeModel({
      userData: readStoredUserData(),
      openH264: {
        platform: detectPlatform(),
        enabled: Boolean(readSetting(settingKeys.openH264)),
        state: OPENH264_LOAD_STATES.loading,
      },
    });
    const nativeHardwareSetting = Boolean(readSetting(settingKeys.hardware));
    if (nativeHardwareSetting !== model.ffmpeg.supportHw) {
      model.ffmpeg.setSupportHw(nativeHardwareSetting);
    }
    return model;
  }

  function saveOverrides() {
    const runtimeConfig = videoModel.snapshot();
    try {
      localStorage.setItem(
        VIDEO_CODER_STORAGE_KEY,
        JSON.stringify(videoModel.ffmpeg.snapshot()),
      );
    } catch (_) {}
    onRuntimeConfigChange?.(cloneJson(runtimeConfig));
    window.dispatchEvent(new CustomEvent("tsweb:video-runtime-changed", {
      detail: cloneJson(runtimeConfig),
    }));
  }

  function refreshFilteredCatalog() {
    catalog = sourceCatalog ? videoModel.filteredCatalog(sourceCatalog) : null;
  }

  function currentThemeCopy() {
    return labels();
  }

  function localizeStaticCopy() {
    const copy = currentThemeCopy();
    root.querySelectorAll("[data-video-copy]").forEach(node => {
      const value = copy[node.dataset.videoCopy];
      if (typeof value === "string") node.textContent = value;
    });
    expander.setAttribute("aria-label", copy[expanded ? "collapse" : "expand"]);
    expander.setAttribute("aria-expanded", String(expanded));
    root.querySelector("[data-video-back]")?.setAttribute("aria-label", copy.back);
  }

  function syncNativeToggles() {
    const copy = currentThemeCopy();
    const openH264 = root.querySelector('[data-video-toggle="openh264"]');
    const hardware = root.querySelector('[data-video-toggle="hardware"]');
    const openH264Value = Boolean(readSetting(settingKeys.openH264));
    const hardwareValue = videoModel.ffmpeg.supportHw;
    videoModel.openH264.setEnabled(openH264Value);
    openH264.checked = openH264Value;
    hardware.checked = hardwareValue;
    const openDescription = root.querySelector('[data-video-toggle-description="openh264"]');
    const hardwareDescription = root.querySelector('[data-video-toggle-description="hardware"]');
    openDescription.textContent = openH264Value ? copy.openH264Enabled : copy.openH264Disabled;
    hardwareDescription.textContent = hardwareValue ? copy.hardwareEnabled : copy.hardwareDisabled;
    const openH264Row = root.querySelector('[data-video-toggle-row="openh264"]');
    const hardwareRow = root.querySelector('[data-video-toggle-row="hardware"]');
    const openH264State = videoModel.openH264.snapshot();
    if (!openH264State.visible) {
      videoModel.openH264.setLoadState(OPENH264_LOAD_STATES.unloaded);
    } else if (loadingError) {
      videoModel.openH264.setLoadState(OPENH264_LOAD_STATES.failed, copy.loadFailed);
    } else if (!catalog) {
      videoModel.openH264.setLoadState(OPENH264_LOAD_STATES.loading);
    } else {
      const codecAvailable = Boolean(catalog.encoders?.h264 || catalog.decoders?.h264);
      if (codecAvailable) {
        videoModel.openH264.setLoadState(OPENH264_LOAD_STATES.loaded);
      } else {
        videoModel.openH264.setLoadState(
          OPENH264_LOAD_STATES.failed,
          copy.unsupported,
        );
      }
    }
    const status = videoModel.openH264.snapshot();
    const statusNode = root.querySelector("[data-video-open-h264-status]");
    openH264Row.hidden = !status.visible;
    statusNode.hidden = !status.showStatus;
    statusNode.classList.toggle("tsv-font-warning", status.failed);
    statusNode.textContent = status.loading
      ? copy.openH264Loading
      : status.failed
        ? copy.openH264Error(status.error)
        : "";
    openH264Row.classList.toggle("active", openH264Value);
    hardwareRow.classList.toggle("active", hardwareValue);
  }

  function availableCoders(direction, codec) {
    const codecData = catalog?.[direction]?.[codec];
    if (!codecData) return [];
    return Object.entries(codecData.coders).map(([shortName, coder]) => ({
      shortName,
      longName: coder.longName,
      coder,
    }));
  }

  function preferredCoder(direction, codec) {
    const codecData = catalog?.[direction]?.[codec];
    const coders = availableCoders(direction, codec);
    const stored = videoModel.ffmpeg.getPreferredCoder(direction, codec);
    if (stored && coders.some(candidate => candidate.shortName === stored)) {
      return coders.find(candidate => candidate.shortName === stored);
    }
    const preferred = codecData?.preferred;
    return coders.find(candidate => candidate.shortName === preferred) || coders[0] || null;
  }

  function setOptionOverride(optionName, nextValue) {
    if (!activeAdvanced) return;
    const { direction, codec, coderName, coder } = activeAdvanced;
    const option = coder.defaultOptions[optionName];
    if (!option) return;
    const normalizedValue = normalizeOptionValue(nextValue, option);
    const changed = videoModel.ffmpeg.setCoderOption(
      direction,
      codec,
      coderName,
      optionName,
      sameOptionValue(normalizedValue, option.defaultValue)
        ? null
        : normalizedValue,
    );
    if (changed) saveOverrides();
  }

  function resetAllOptions() {
    if (!activeAdvanced) return;
    const { direction, codec, coderName } = activeAdvanced;
    if (videoModel.ffmpeg.resetCoderOptions(direction, codec, coderName)) {
      saveOverrides();
    }
    renderAdvanced();
    advancedView.querySelector("[data-video-back]")?.focus({ preventScroll: true });
  }

  function selectedOptionValue(optionName, option) {
    if (!activeAdvanced) return option.defaultValue;
    const stored = videoModel.ffmpeg.getCoderOption(
      activeAdvanced.direction,
      activeAdvanced.codec,
      activeAdvanced.coderName,
      optionName,
    );
    return stored !== undefined
      ? normalizeOptionValue(stored, option)
      : normalizeOptionValue(option.defaultValue, option);
  }

  function coderRow(direction, codec) {
    const codecData = catalog[direction][codec];
    if (!codecData) return "";
    const copy = currentThemeCopy();
    const coders = availableCoders(direction, codec);
    const selected = preferredCoder(direction, codec);
    const selectedCoder = selected?.shortName || "";
    const selectDisabled = coders.length <= 1;
    const selectedInfo = selected?.coder || null;
    const gearDisabled = !selectedInfo ||
      !Object.keys(selectedInfo.defaultOptions || {}).length;
    const optionsMarkup = coders.map(candidate => {
      const isSelected = candidate.shortName === selectedCoder;
      return `<button type="button" class="ts-video-coder-option${isSelected ? " is-selected" : ""}"
        role="option" aria-selected="${isSelected}" data-video-coder-option
        data-direction="${direction}" data-codec="${codec}" data-coder="${escapeHtml(candidate.shortName)}"
        tabindex="${isSelected ? "0" : "-1"}">${escapeHtml(candidate.longName)}</button>`;
    }).join("");
    const value = selected?.longName || copy.unsupported;
    return `<div class="ts-card-setting-container ts-video-codec-row">
      <label class="ts-video-codec-label">
        <span>${escapeHtml(copy[directionLabel(direction)])}</span>
        <p class="tsv-font-subtitle">${escapeHtml(copy[`${directionLabel(direction)}Info`](codec.toUpperCase()))}</p>
      </label>
      <div class="ts-video-codec-controls">
        <div class="ts-video-coder-combobox${selectDisabled ? " is-disabled" : ""}"
          data-video-combobox data-direction="${direction}" data-codec="${codec}">
          <button type="button" class="ts-video-codec-multiselect" data-video-combobox-trigger
            aria-haspopup="listbox" aria-expanded="false" ${selectDisabled ? "disabled" : ""}
            aria-label="${escapeHtml(copy.selectCoder)} ${codec.toUpperCase()}">
            <span class="ts-video-coder-value">${escapeHtml(value)}</span>
            ${EXPAND_ICON}
          </button>
          <div class="ts-video-coder-menu" data-video-coder-menu role="listbox" hidden>
            ${optionsMarkup}
          </div>
        </div>
        <button type="button" class="ts-video-settings-button tsv-button" data-video-open-advanced
          data-direction="${direction}" data-codec="${codec}" data-coder="${escapeHtml(selectedCoder)}"
          aria-label="${escapeHtml(copy.openAdvanced)}"
          ${gearDisabled ? "disabled" : ""}>${SETTINGS_ICON}</button>
      </div>
    </div>`;
  }

  function renderCodecCatalog() {
    const copy = currentThemeCopy();
    if (catalogRequest) {
      codecContainer.innerHTML = `<div class="ts-video-loading">
        <span class="ts-video-loader" aria-hidden="true"></span>
        <span>${escapeHtml(copy.loading)}</span>
      </div>`;
      return;
    }
    if (loadingError || !catalog) {
      codecContainer.innerHTML = `<div class="ts-video-load-error" role="status">
        ${escapeHtml(copy.loadFailed)}
      </div>`;
      return;
    }
    codecContainer.innerHTML = VIDEO_CODEC_ORDER.map(codec => {
      const hasEncoder = Boolean(catalog.encoders[codec]);
      const hasDecoder = Boolean(catalog.decoders[codec]);
      if (!hasEncoder && !hasDecoder) return "";
      return `<section class="tsv-widget-wrapper ts-video-codec-wrapper" data-video-codec="${codec}">
        <div class="tsv-widget-section-header ts-video-codec-heading">
          <div class="title tsv-flex"><span class="ts-video-codec-type">${codec.toUpperCase()}</span></div>
        </div>
        <div class="ts-card ts-widget full">
          <div class="ts-card-content">
            ${hasEncoder ? coderRow("encoders", codec) : ""}
            ${hasDecoder ? coderRow("decoders", codec) : ""}
          </div>
        </div>
      </section>`;
    }).join("");
  }

  function advancedOptionRow(optionName, option) {
    const copy = currentThemeCopy();
    const value = selectedOptionValue(optionName, option);
    const changed = !sameOptionValue(value, option.defaultValue);
    const help = String(option.help || "").trim() || copy.noInfo;
    const reset = `<button type="button" class="ts-video-reset-button" data-video-reset-option="${escapeHtml(optionName)}"
      aria-label="${escapeHtml(copy.resetOption)}" title="${escapeHtml(copy.resetOption)}"
      ${changed ? "" : "hidden"}>${RESET_ICON}</button>`;
    const rowInfo = `<label class="ts-video-codec-label">
      <span>${escapeHtml(optionName)}</span>
      <p class="tsv-font-subtitle${option.help ? "" : " ts-italic"}">${escapeHtml(help)}</p>
    </label>`;

    if (option.type === "bool") {
      return `<div class="ts-card-setting-container ts-video-option-row" data-video-option="${escapeHtml(optionName)}">
        <div class="ts-video-toggle ts-video-option-toggle">
          <div class="ts-video-toggle-copy">${rowInfo}</div>
          <span class="ts-video-option-tail">
            ${reset}
            <label class="ts-video-option-switch">
              <input class="settings-visually-hidden" type="checkbox" data-video-option-control="bool"
                data-option="${escapeHtml(optionName)}" ${value ? "checked" : ""}>
              <span class="ts-toggle" aria-hidden="true"><i></i></span>
            </label>
          </span>
        </div>
      </div>`;
    }

    let control = "";
    if (option.constValues?.length) {
      const unset = { name: copy.unset, value: -1, help: "" };
      const hasDefault = Boolean(findOptionForValue(option, option.defaultValue));
      const options = hasDefault ? option.constValues : [unset, ...option.constValues];
      const selected = findOptionForValue(option, value) || unset;
      const labelsForOptions = options.map(candidate => {
        const base = `${candidate.name || String(candidate.value)} (${candidate.value})`;
        return candidate.help ? `${base} - ${candidate.help}` : base;
      });
      const isSelected = candidate => sameOptionValue(candidate.value, selected.value);
      const selectedLabel = labelsForOptions[options.indexOf(selected)] || labelsForOptions[0];
      control = `<div class="ts-video-coder-combobox ts-video-option-combobox${selectedLabel.length > 50 ? " is-multiline" : ""}"
          data-video-option-combobox
          data-option="${escapeHtml(optionName)}">
        <button type="button" class="ts-video-codec-multiselect" data-video-option-combobox-trigger
          aria-haspopup="listbox" aria-expanded="false" ${options.length <= 1 ? "disabled" : ""}>
          <span class="ts-video-coder-value">${escapeHtml(selectedLabel)}</span>
          ${EXPAND_ICON}
        </button>
        <div class="ts-video-coder-menu" data-video-option-menu role="listbox" hidden>
          ${options.map((candidate, index) => `<button type="button"
            class="ts-video-coder-option${isSelected(candidate) ? " is-selected" : ""}"
            role="option" aria-selected="${isSelected(candidate)}" data-video-option-value="${index}"
            tabindex="${isSelected(candidate) ? "0" : "-1"}">${escapeHtml(labelsForOptions[index])}</button>`).join("")}
        </div>
        <script type="application/json" data-video-option-values>${escapeHtml(JSON.stringify(options.map(candidate => candidate.value)))}</script>
      </div>`;
    } else if (option.type === "int" || option.type === "float") {
      const step = option.type === "int" ? 1 : 0.1;
      control = `<div class="ts-video-number-control" data-video-number-control
          data-option="${escapeHtml(optionName)}" data-step="${step}"
          data-min="${escapeHtml(option.min ?? "")}" data-max="${escapeHtml(option.max ?? "")}">
        <button type="button" data-video-number-step="-1" aria-label="${escapeHtml(copy.decrease)}">${NUMBER_DECREASE_ICON}</button>
        <input type="text" inputmode="decimal" value="${escapeHtml(optionDisplay(value))}"
          aria-label="${escapeHtml(optionName)}" data-video-number-input>
        <button type="button" data-video-number-step="1" aria-label="${escapeHtml(copy.increase)}">${NUMBER_INCREASE_ICON}</button>
      </div>`;
    } else if (option.type === "string") {
      control = `<input type="text" class="ts-video-text-input" value="${escapeHtml(value)}"
        data-video-option-control="string" data-option="${escapeHtml(optionName)}"
        aria-label="${escapeHtml(optionName)}">`;
    }

    return `<div class="ts-card-setting-container ts-video-option-row" data-video-option="${escapeHtml(optionName)}">
      <div class="ts-video-option-main">
        ${rowInfo}
        <div class="ts-video-option-controls">
          ${reset}
          ${control}
        </div>
      </div>
    </div>`;
  }

  function renderAdvanced() {
    if (!activeAdvanced || !catalog) return;
    const copy = currentThemeCopy();
    const { coder } = activeAdvanced;
    const rows = Object.entries(coder.defaultOptions || {});
    const changed = rows.some(([optionName, option]) =>
      !sameOptionValue(selectedOptionValue(optionName, option), option.defaultValue));
    advancedView.querySelector("[data-video-advanced-title]").textContent =
      `${coder.longName} (${coder.name}) - ${copy.settings}`;
    advancedRows.innerHTML = `<div class="tsv-flex-end ts-video-reset-all-row">
        <button type="button" class="ts-video-reset-all-button" data-video-reset-all
          ${changed ? "" : "disabled"}>${escapeHtml(copy.resetAll)}</button>
      </div>
      ${rows.map(([optionName, option]) => advancedOptionRow(optionName, option)).join("")}`;
  }

  function render() {
    localizeStaticCopy();
    syncNativeToggles();
    renderCodecCatalog();
    codecContainer.classList.toggle("ts-card-settings-container-half-collapsed", !expanded);
    if (activeAdvanced) renderAdvanced();
  }

  async function loadCatalog() {
    if (catalog || catalogRequest) return;
    const request = new AbortController();
    catalogRequest = request;
    loadingError = null;
    syncNativeToggles();
    renderCodecCatalog();
    try {
      const response = await fetch("/video-coders.json", {
        cache: "no-store",
        credentials: "same-origin",
        signal: request.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const source = await response.json();
      if (request.signal.aborted) return;
      if (!isVideoCodecCatalog(source)) throw new Error(labels().loadFailed);
      const capabilities = await detectVideoRuntimeCapabilities(globalThis);
      if (request.signal.aborted) return;
      videoModel.setCapabilities(capabilities);
      if (capabilities.status === VIDEO_CAPABILITY_STATES.failed) {
        throw new Error(capabilities.error || labels().loadFailed);
      }
      sourceCatalog = source;
      refreshFilteredCatalog();
    } catch (error) {
      if (request.signal.aborted) return;
      console.error("Unable to load video codec catalog:", error);
      loadingError = error;
    } finally {
      if (catalogRequest === request) {
        catalogRequest = null;
        render();
        if (catalog) saveOverrides();
      }
    }
  }

  function openCombobox(combobox, trigger, menu, focusSelected = false) {
    root.querySelectorAll("[data-video-combobox], [data-video-option-combobox]").forEach(node => {
      if (node === combobox) return;
      node.classList.remove("is-open");
      const button = node.querySelector("[data-video-combobox-trigger], [data-video-option-combobox-trigger]");
      const otherMenu = node.querySelector("[data-video-coder-menu], [data-video-option-menu]");
      if (button) button.setAttribute("aria-expanded", "false");
      if (otherMenu) otherMenu.hidden = true;
    });
    combobox.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    menu.hidden = false;
    if (focusSelected) {
      (menu.querySelector(".is-selected") || menu.querySelector('[role="option"]'))?.focus();
    }
  }

  function closeCombobox(combobox, restoreFocus = false) {
    if (!combobox) return;
    combobox.classList.remove("is-open");
    const trigger = combobox.querySelector("[data-video-combobox-trigger], [data-video-option-combobox-trigger]");
    const menu = combobox.querySelector("[data-video-coder-menu], [data-video-option-menu]");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
    if (menu) menu.hidden = true;
    if (restoreFocus) trigger?.focus();
  }

  function restoreCodecFocus(direction, codec, selector = "[data-video-combobox-trigger]") {
    root.querySelector(
      `[data-video-combobox][data-direction="${direction}"][data-codec="${codec}"] ${selector}`,
    )?.focus({ preventScroll: true });
  }

  function setPreferredCoder(direction, codec, coderName) {
    const codecData = catalog?.[direction]?.[codec];
    if (!codecData?.coders?.[coderName]) return;
    if (videoModel.ffmpeg.setPreferredCoder(direction, codec, coderName)) {
      saveOverrides();
    }
    renderCodecCatalog();
    restoreCodecFocus(direction, codec);
  }

  function openAdvanced(direction, codec, coderName) {
    const coder = catalog?.[direction]?.[codec]?.coders?.[coderName];
    if (!coder) return;
    baseScrollTop = content?.scrollTop || 0;
    activeAdvanced = { direction, codec, coderName, coder };
    videoModel.navigation.pushAdvanced({ direction, codec, coderName });
    baseView.hidden = true;
    advancedView.hidden = false;
    renderAdvanced();
    if (content) content.scrollTop = 0;
    advancedView.querySelector("[data-video-back]")?.focus({ preventScroll: true });
  }

  function closeAdvanced() {
    if (!activeAdvanced) return;
    const { direction, codec } = activeAdvanced;
    activeAdvanced = null;
    videoModel.navigation.pop();
    advancedView.hidden = true;
    baseView.hidden = false;
    if (content) content.scrollTop = baseScrollTop;
    root.querySelector(
      `[data-video-open-advanced][data-direction="${direction}"][data-codec="${codec}"]`,
    )?.focus({ preventScroll: true });
  }

  function updateNumberValue(control, value, { commit = false } = {}) {
    if (!activeAdvanced) return;
    const optionName = control.dataset.option;
    const option = activeAdvanced.coder.defaultOptions[optionName];
    if (!option) return;
    const nextValue = normalizeOptionValue(value, option);
    const input = control.querySelector("[data-video-number-input]");
    if (input) input.value = optionDisplay(nextValue);
    if (!commit) return;
    setOptionOverride(optionName, nextValue);
    syncOptionReset(control, nextValue, option);
  }

  function syncOptionReset(control, value, option) {
    const row = control.closest("[data-video-option]");
    const reset = row.querySelector("[data-video-reset-option]");
    reset.hidden = sameOptionValue(value, option.defaultValue);
    advancedRows.querySelector("[data-video-reset-all]").disabled =
      !advancedRows.querySelector("[data-video-reset-option]:not([hidden])");
  }

  root.addEventListener("change", event => {
    const nativeToggle = event.target.closest("[data-video-toggle]");
    if (nativeToggle) {
      const isOpenH264 = nativeToggle.dataset.videoToggle === "openh264";
      const key = isOpenH264
        ? settingKeys.openH264
        : settingKeys.hardware;
      const previousValue = isOpenH264
        ? Boolean(readSetting(key))
        : videoModel.ffmpeg.supportHw;
      const value = nativeToggle.checked;
      try {
        writeSetting(key, value);
        if (!isOpenH264) {
          videoModel.ffmpeg.setSupportHw(value);
          refreshFilteredCatalog();
        }
      } catch (error) {
        console.error("Unable to apply video setting:", key, error);
        nativeToggle.checked = previousValue;
        return;
      }
      syncNativeToggles();
      if (!isOpenH264) renderCodecCatalog();
      saveOverrides();
      notifyChange?.(key, value, previousValue);
      return;
    }

    const boolOption = event.target.closest('[data-video-option-control="bool"]');
    if (boolOption) {
      setOptionOverride(boolOption.dataset.option, boolOption.checked);
      renderAdvanced();
      advancedRows.querySelector(
        `[data-video-option="${CSS.escape(boolOption.dataset.option)}"] [data-video-option-control="bool"]`,
      )?.focus({ preventScroll: true });
      return;
    }
  });

  root.addEventListener("click", event => {
    if (event.target.closest("[data-video-expander]")) {
      expanded = !expanded;
      if (expanded && loadingError) void loadCatalog();
      localizeStaticCopy();
      codecContainer.classList.toggle("ts-card-settings-container-half-collapsed", !expanded);
      return;
    }

    const comboTrigger = event.target.closest(
      "[data-video-combobox-trigger], [data-video-option-combobox-trigger]",
    );
    if (comboTrigger) {
      const combobox = comboTrigger.closest(
        "[data-video-combobox], [data-video-option-combobox]",
      );
      const menu = combobox.querySelector("[data-video-coder-menu], [data-video-option-menu]");
      if (menu.hidden) openCombobox(combobox, comboTrigger, menu, true);
      else closeCombobox(combobox, true);
      return;
    }

    const coderOption = event.target.closest("[data-video-coder-option]");
    if (coderOption) {
      setPreferredCoder(
        coderOption.dataset.direction,
        coderOption.dataset.codec,
        coderOption.dataset.coder,
      );
      return;
    }

    const optionValueButton = event.target.closest("[data-video-option-value]");
    if (optionValueButton) {
      const combobox = optionValueButton.closest("[data-video-option-combobox]");
      const valuesNode = combobox.querySelector("[data-video-option-values]");
      const values = JSON.parse(valuesNode?.textContent || "[]");
      const optionName = combobox.dataset.option;
      const selectedValue = values[Number(optionValueButton.dataset.videoOptionValue)];
      setOptionOverride(optionName, selectedValue);
      renderAdvanced();
      advancedRows.querySelector(
        `[data-video-option="${CSS.escape(optionName)}"] [data-video-option-combobox-trigger]`,
      )?.focus({ preventScroll: true });
      return;
    }

    const openAdvancedButton = event.target.closest("[data-video-open-advanced]");
    if (openAdvancedButton) {
      openAdvanced(
        openAdvancedButton.dataset.direction,
        openAdvancedButton.dataset.codec,
        openAdvancedButton.dataset.coder,
      );
      return;
    }

    if (event.target.closest("[data-video-back]")) {
      closeAdvanced();
      return;
    }

    if (event.target.closest("[data-video-reset-all]")) {
      resetAllOptions();
      return;
    }

    const resetOption = event.target.closest("[data-video-reset-option]");
    if (resetOption) {
      const optionName = resetOption.dataset.videoResetOption;
      const option = activeAdvanced?.coder.defaultOptions[optionName];
      if (option) {
        setOptionOverride(optionName, option.defaultValue);
        renderAdvanced();
        const resetRow = advancedRows.querySelector(
          `[data-video-option="${CSS.escape(optionName)}"]`,
        );
        resetRow?.scrollIntoView({ block: "nearest" });
        resetRow?.querySelector(
          '[data-video-option-combobox-trigger], [data-video-number-input], [data-video-option-control]',
        )?.focus({ preventScroll: true });
      }
      return;
    }

    const stepButton = event.target.closest("[data-video-number-step]");
    if (stepButton) {
      const control = stepButton.closest("[data-video-number-control]");
      const input = control.querySelector("[data-video-number-input]");
      const step = Number(control.dataset.step) * Number(stepButton.dataset.videoNumberStep);
      updateNumberValue(control, Number(input.value) + step, { commit: true });
      return;
    }

    if (!event.target.closest(
      "[data-video-combobox], [data-video-option-combobox]",
    )) {
      root.querySelectorAll("[data-video-combobox], [data-video-option-combobox]")
        .forEach(combobox => closeCombobox(combobox));
    }
  });

  root.addEventListener("keydown", event => {
    const combobox = event.target.closest(
      "[data-video-combobox], [data-video-option-combobox]",
    );
    if (combobox) {
      const trigger = combobox.querySelector(
        "[data-video-combobox-trigger], [data-video-option-combobox-trigger]",
      );
      const menu = combobox.querySelector("[data-video-coder-menu], [data-video-option-menu]");
      const options = [...menu.querySelectorAll('[role="option"]')];
      const currentIndex = options.indexOf(document.activeElement);
      if (event.key === "Escape" && !menu.hidden) {
        event.preventDefault();
        event.stopPropagation();
        closeCombobox(combobox, true);
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
        event.preventDefault();
        if (menu.hidden) openCombobox(combobox, trigger, menu, true);
        const nextIndex = event.key === "Home"
          ? 0
          : event.key === "End"
            ? options.length - 1
            : ((currentIndex < 0 ? (event.key === "ArrowDown" ? -1 : 0) : currentIndex) +
              (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
        options[nextIndex]?.focus();
        return;
      }
      if ((event.key === "Enter" || event.key === " ") && document.activeElement?.matches("[role=option]")) {
        event.preventDefault();
        document.activeElement.click();
        return;
      }
    }

    if (event.key === "Escape" && activeAdvanced) {
      event.preventDefault();
      event.stopPropagation();
      closeAdvanced();
      return;
    }

    const numberInput = event.target.closest("[data-video-number-input]");
    if (numberInput && event.key === "Enter") {
      event.preventDefault();
      updateNumberValue(
        numberInput.closest("[data-video-number-control]"),
        numberInput.value,
        { commit: true },
      );
    }
  });

  root.addEventListener("focusout", event => {
    const numberInput = event.target.closest("[data-video-number-input]");
    if (!numberInput) return;
    const control = numberInput.closest("[data-video-number-control]");
    if (!control.contains(event.relatedTarget)) {
      updateNumberValue(control, numberInput.value, { commit: true });
    }
  });

  root.addEventListener("input", event => {
    const optionInput = event.target.closest(
      '[data-video-option-control="string"]',
    );
    if (!optionInput) return;
    setOptionOverride(optionInput.dataset.option, optionInput.value);
    const option = activeAdvanced?.coder.defaultOptions[optionInput.dataset.option];
    if (option) syncOptionReset(optionInput, optionInput.value, option);
  });

  document.addEventListener("pointerdown", event => {
    if (!root.isConnected || root.contains(event.target)) return;
    root.querySelectorAll("[data-video-combobox], [data-video-option-combobox]")
      .forEach(combobox => closeCombobox(combobox));
  });

  function sync() {
    const language = String(getLanguage?.() || "zh");
    const languageChanged = language !== lastLanguage;
    lastLanguage = language;
    if (languageChanged) render();
    else syncNativeToggles();
  }

  function resetToBase() {
    closeAdvanced();
    videoModel.navigation.reset();
  }

  render();
  void loadCatalog();

  return {
    sync,
    resetToBase,
    closeAdvanced,
    getState: () => ({
      catalogLoaded: Boolean(catalog),
      loading: Boolean(catalogRequest),
      loadingError: loadingError ? String(loadingError) : null,
      expanded,
      activeAdvanced: activeAdvanced
        ? {
            direction: activeAdvanced.direction,
            codec: activeAdvanced.codec,
            coderName: activeAdvanced.coderName,
          }
        : null,
      ffmpeg: videoModel.ffmpeg.snapshot(),
      runtime: videoModel.snapshot(),
    }),
  };
}
