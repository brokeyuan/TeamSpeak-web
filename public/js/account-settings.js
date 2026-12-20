const ACCOUNT_EMAIL_PATTERN =
  /(.+)@([A-Za-z0-9-.]+[.][A-Za-z0-9]{2,})$/;
export const CLIENT_AVATAR_ACCEPT = "image/png,image/jpeg";
export const CLIENT_AVATAR_FALLBACK_MAX_BYTES = 4 * 1024 * 1024;

const ACCOUNT_AVATAR_COPY = Object.freeze({
  en: {
    cardTitle: "TeamSpeak Avatar",
    connectedInfo: "PNG or JPEG. The server reports the active size limit before each upload.",
    disconnectedInfo: "Connect to a TeamSpeak server to manage its avatar.",
    choose: "Choose Image",
    delete: "Delete Avatar",
    drop: "Upload File as Avatar",
    dropActive: "Drop the image to upload it",
    saving: "Saving avatar",
    saved: "Avatar changes saved",
    deleted: "Avatar deleted",
    cancel: "Cancel",
    deleteWarning: "Delete your Avatar? This cannot be undone!",
    unsupported: "Unsupported file format",
    tooLarge: "The image exceeds the server limit",
    unavailable: "The TeamSpeak avatar service is unavailable",
    denied: "You do not have permission to change this avatar",
    conflict: "The TeamSpeak server could not replace the stored avatar",
    outcomeUnknown: "TeamSpeak did not confirm the avatar change. Check the current avatar.",
    failed: "Saving avatar changes failed",
  },
  zh_Hans: {
    cardTitle: "TeamSpeak 头像",
    connectedInfo: "支持 PNG 或 JPEG。上传前会读取服务器当前的大小限制。",
    disconnectedInfo: "连接 TeamSpeak 服务器后才能管理头像。",
    choose: "选择图像",
    delete: "删除头像",
    drop: "上传文件作为头像",
    dropActive: "松开鼠标以上传该图像",
    saving: "正在保存头像",
    saved: "头像更改已保存",
    deleted: "头像已删除",
    cancel: "取消",
    deleteWarning: "要删除你的头像吗？此操作无法撤消！",
    unsupported: "不支持的文件格式",
    tooLarge: "图像超过服务器大小限制",
    unavailable: "TeamSpeak 头像服务当前不可用",
    denied: "你没有更改此头像的权限",
    conflict: "TeamSpeak 服务器无法替换已存储的头像",
    outcomeUnknown: "TeamSpeak 未确认头像更改，请核对当前头像。",
    failed: "保存头像更改失败",
  },
});

const AVATAR_FILE_ERROR_COPY = Object.freeze({
  invalid: "unsupported",
  denied: "denied",
  exists: "conflict",
  unavailable: "unavailable",
  outcomeUnknown: "outcomeUnknown",
});

/**
 * Identify the image from its signature. The MIME type supplied by the browser
 * is advisory and is not trusted as the upload contract.
 */
export function detectClientAvatarType(bytes) {
  const data = bytes instanceof Uint8Array
    ? bytes
    : bytes instanceof ArrayBuffer
      ? new Uint8Array(bytes)
      : null;
  if (!data) return "";
  if (data.length >= 8 &&
      data[0] === 0x89 &&
      data[1] === 0x50 &&
      data[2] === 0x4e &&
      data[3] === 0x47 &&
      data[4] === 0x0d &&
      data[5] === 0x0a &&
      data[6] === 0x1a &&
      data[7] === 0x0a) {
    return "image/png";
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return "image/jpeg";
  }
  return "";
}

export function clientAvatarFileCheck(file, maxBytes = 0) {
  const size = Number(file?.size);
  const type = String(file?.type || "").toLowerCase();
  const limit = Number.isSafeInteger(Number(maxBytes)) && Number(maxBytes) > 0
    ? Number(maxBytes)
    : 0;
  if (!Number.isSafeInteger(size) || size <= 0) return { error: "invalid" };
  if (limit > 0 && size > limit) return { error: "invalid", tooLarge: true, maxBytes: limit };
  if (type && type !== "image/png" && type !== "image/jpeg") return { error: "invalid" };
  return { error: "", size, declaredType: type };
}

export function clientAvatarResponseError(status, payload) {
  const fileError = String(payload?.fileError || "");
  if (fileError === "invalid" || fileError === "denied" ||
      fileError === "exists" || fileError === "unavailable" ||
      fileError === "outcomeUnknown") {
    return fileError;
  }
  if (status === 400 || status === 413 || status === 415) return "invalid";
  if (status === 401 || status === 403) return "denied";
  if (status === 409) return "exists";
  return "unavailable";
}

export class ClientAvatarUploadError extends Error {
  constructor(fileError, status = 0, message = "") {
    super(message || fileError || "TeamSpeak avatar upload failed");
    this.name = "ClientAvatarUploadError";
    this.fileError = fileError || "unavailable";
    this.status = status;
  }
}

/**
 * XHR is used instead of fetch because it exposes upload progress and lets the
 * browser calculate an exact Content-Length for the Blob body. Browsers reject
 * attempts to set Content-Length manually.
 */
export function uploadClientAvatarTicket({
  url,
  file,
  contentType,
  onProgress = null,
  signal = null,
  XMLHttpRequestImpl = globalThis.XMLHttpRequest,
}) {
  return new Promise((resolve, reject) => {
    if (typeof XMLHttpRequestImpl !== "function") {
      reject(new ClientAvatarUploadError("unavailable"));
      return;
    }
    if (signal?.aborted) {
      reject(new ClientAvatarUploadError("unavailable"));
      return;
    }
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener?.("abort", abort);
      fn(value);
    };
    const request = new XMLHttpRequestImpl();
    const abort = () => {
      try { request.abort(); } catch (_) {}
      finish(reject, new ClientAvatarUploadError("unavailable"));
    };
    request.open("PUT", String(url || ""), true);
    // The PUT includes both the HTTP body and TeamSpeak's commit and verification.
    request.timeout = 60_000;
    request.ontimeout = () => finish(reject, new ClientAvatarUploadError("outcomeUnknown"));
    request.setRequestHeader("Content-Type", contentType);
    request.upload.onprogress = event => {
      if (!event?.lengthComputable || !Number.isFinite(Number(event.total)) || Number(event.total) <= 0) return;
      const loaded = Math.max(0, Math.min(Number(event.loaded), Number(event.total)));
      onProgress?.(loaded, Number(event.total));
    };
    request.onerror = () => finish(
      reject,
      new ClientAvatarUploadError("unavailable", 0, "TeamSpeak avatar upload failed"),
    );
    request.onabort = () => finish(reject, new ClientAvatarUploadError("unavailable"));
    request.onload = () => {
      let payload = {};
      try {
        payload = request.responseText ? JSON.parse(request.responseText) : {};
      } catch (_) {}
      if (request.status >= 200 && request.status < 300 && payload?.md5) {
        finish(resolve, payload);
        return;
      }
      const fileError = clientAvatarResponseError(request.status, payload);
      finish(
        reject,
        new ClientAvatarUploadError(fileError, request.status, payload?.message || ""),
      );
    };
    signal?.addEventListener?.("abort", abort, { once: true });
    try {
      request.send(file);
    } catch (error) {
      finish(reject, new ClientAvatarUploadError("unavailable", 0, error?.message || ""));
    }
  });
}

function accountIcon(symbol, className = "") {
  return '<svg class="' + className + '" viewBox="0 0 22 22" role="presentation">' +
    '<use href="/ts-icons.svg#' + symbol + '"></use></svg>';
}

function accountRevealIcon(active) {
  return '<svg class="' + (active ? "active" : "") + '" ' +
    'data-account-password-icon viewBox="0 0 22 22" role="presentation">' +
    '<use href="/ts-icons.svg#' + (active ? "visible" : "hidden") + '"></use></svg>';
}

export function accountEmailIsValid(value) {
  return ACCOUNT_EMAIL_PATTERN.test(String(value || ""));
}

export function accountPasswordIsValid(value) {
  return String(value || "").length >= 8;
}

export function accountCredentialsCanSubmit(email, password, submitting = false) {
  return accountEmailIsValid(email) &&
    accountPasswordIsValid(password) &&
    !submitting;
}

export function accountDeleteButtonIsDisabled(value, inputDisabled = false) {
  return String(value || "").length === 0 || inputDisabled;
}

export function accountLoginFailureField(result) {
  const value = typeof result === "string" ? result : result?.code;
  const code = String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (code === "loginfailed") return "password";
  if (code === "emailpending") return "email";
  return "";
}

export function accountSettingsMarkup() {
  const teamspeakLogo =
    '<svg class="tsv-icon ts-sign-in-title-logo" viewBox="0 0 52 16" ' +
      'width="76" height="18" role="presentation">' +
      '<use href="/ts-icons.svg#teamspeak_label"></use></svg>';

  return '<section class="ts-account-settings-view tsv-view tsv-settings-subcategory settings-page" ' +
      'data-setting-page="account" hidden>' +
    '<div class="tsv-body tsv-view tsv-scroll-area tsv-clearance">' +
      '<div class="tsv-readability ts-widget-container">' +
        '<section class="ts-widget-wrapper settings-account-manage">' +
          '<div class="ts-widget-section-header">' +
            '<div class="title" data-copy="accountManage"></div>' +
          '</div>' +
          '<div class="ts-card ts-widget full settings-account-avatar-card" data-account-avatar-card hidden>' +
            '<div class="settings-account-avatar-heading">' +
              '<div>' +
                '<strong data-avatar-copy="cardTitle"></strong>' +
                '<p data-account-avatar-info></p>' +
              '</div>' +
              '<span class="settings-account-avatar-status" data-account-avatar-status ' +
                  'role="status" aria-live="polite" hidden></span>' +
            '</div>' +
            '<div class="settings-account-avatar-editor">' +
              '<button type="button" class="settings-account-avatar-drop" data-account-avatar-drop ' +
                  'data-avatar-copy-aria="drop">' +
                '<span class="settings-account-avatar-preview" aria-hidden="true">' +
                  accountIcon("contact_normal", "settings-account-avatar-placeholder") +
                  '<img data-account-avatar-image alt="" hidden>' +
                '</span>' +
                '<span class="settings-account-avatar-drop-copy">' +
                  '<strong data-avatar-copy="drop"></strong>' +
                  '<span data-avatar-copy="choose"></span>' +
                '</span>' +
              '</button>' +
              '<input class="settings-account-avatar-input" data-account-avatar-input ' +
                  'type="file" accept="' + CLIENT_AVATAR_ACCEPT + '" hidden>' +
              '<div class="settings-account-avatar-actions">' +
                '<button type="button" class="tsv-button tsv-button-small tsv-button-filled ' +
                    'tsv-is-constructive settings-account-avatar-choose" data-account-avatar-choose>' +
                  '<span class="tsv-button-content" data-avatar-copy="choose"></span>' +
                '</button>' +
                '<button type="button" class="tsv-button tsv-button-small ' +
                    'settings-account-avatar-delete" data-account-avatar-delete hidden>' +
                  '<span class="tsv-button-content" data-avatar-copy="delete"></span>' +
                '</button>' +
              '</div>' +
            '</div>' +
            '<div class="settings-account-avatar-progress" data-account-avatar-progress hidden>' +
              '<div class="settings-account-avatar-progress-label">' +
                '<span data-account-avatar-progress-copy></span>' +
                '<span data-account-avatar-progress-value>0%</span>' +
              '</div>' +
              '<progress max="100" value="0" data-account-avatar-progressbar></progress>' +
            '</div>' +
            '<p class="settings-account-avatar-message" data-account-avatar-message ' +
                'role="alert" hidden></p>' +
            '<div class="settings-account-avatar-confirm" data-account-avatar-confirm hidden>' +
              '<p data-account-avatar-confirm-copy></p>' +
              '<div class="settings-account-avatar-confirm-actions">' +
                '<button type="button" class="tsv-button tsv-button-small" ' +
                    'data-account-avatar-delete-cancel>' +
                  '<span class="tsv-button-content" data-avatar-copy="cancel"></span>' +
                '</button>' +
                '<button type="button" class="tsv-button tsv-button-small tsv-button-filled-warning" ' +
                    'data-account-avatar-delete-confirm>' +
                  '<span class="tsv-button-content" data-avatar-copy="delete"></span>' +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<section class="ts-card ts-widget full ts-sign-in-card-root" aria-labelledby="account-sign-in-title">' +
          '<h5 id="account-sign-in-title" class="ts-sign-in-title">' +
            '<span data-copy="accountSignInTitle"></span>' + teamspeakLogo +
          '</h5>' +
          '<div class="ts-sign-in-card" data-account-login-form>' +
            '<div class="ts-sign-in-card-inner">' +
              '<div class="ts-text-input-box ts-sign-in-card-email">' +
                '<div class="ts-text-input-box-inner hideDelete hideReveal hideDisclosure">' +
                  '<div class="ts-input-wrapper">' +
                    '<input class="ts-input" type="email" autocomplete="email" spellcheck="false" ' +
                      'maxlength="524288" data-account-email placeholder="Email address" ' +
                      'data-account-placeholder="accountEmail">' +
                  '</div>' +
                  '<div class="ts-text-input-box-accept tsv-action" data-account-email-accept ' +
                      'role="button" ' +
                      'aria-label="Continue to password">' +
                    accountIcon("navigation_forward") +
                  '</div>' +
                  '<div class="ts-text-input-box-reveal tsv-action">' +
                    accountRevealIcon(false) +
                  '</div>' +
                  '<div class="ts-text-input-box-delete tsv-action tsv-is-disabled" ' +
                      'data-account-email-delete role="button" aria-label="Clear email" ' +
                      'aria-disabled="true">' +
                    accountIcon("delete") +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="ts-text-input-box">' +
                '<div class="ts-text-input-box-inner showVisibleToggle hideDisclosure hideDelete">' +
                  '<div class="ts-input-wrapper">' +
                    '<input class="ts-input" type="password" autocomplete="current-password" spellcheck="false" ' +
                      'maxlength="524288" data-account-password placeholder="Password" ' +
                      'data-account-placeholder="accountPassword">' +
                  '</div>' +
                  '<div class="ts-text-input-box-accept tsv-action" data-account-password-accept ' +
                      'role="button" ' +
                      'aria-label="Log in">' +
                    accountIcon("navigation_forward") +
                  '</div>' +
                  '<div class="ts-text-input-box-reveal tsv-action" ' +
                      'data-account-password-reveal aria-pressed="false" ' +
                      'aria-label="Show password" data-account-aria="accountShowPassword" ' +
                      'role="button">' +
                    accountRevealIcon(false) +
                  '</div>' +
                  '<div class="ts-text-input-box-delete tsv-action tsv-is-disabled" ' +
                      'data-account-password-delete role="button" aria-label="Clear password" ' +
                      'aria-disabled="true">' +
                    accountIcon("delete") +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="tsv-button tsv-button-hero disabled" data-account-login ' +
                'role="button" tabindex="-1" aria-disabled="true">' +
              '<div class="tsv-button-content tsv-flex tsv-flex-snd-center" ' +
                  'data-copy="accountLogin"></div>' +
            '</div>' +
          '</div>' +
          '<p class="settings-account-status ts-card-subtitle" data-account-status role="alert" hidden></p>' +
          '<div class="ts-subtitle">' +
            '<p data-copy="accountSignInIntro"></p>' +
            '<p>• <span data-copy="accountSignInContacts"></span></p>' +
            '<p>• <span data-copy="accountSignInSync"></span></p>' +
          '</div>' +
          '<div class="ts-subtitle">' +
            '<span data-copy="accountNoAccount"></span> ' +
            '<a href="https://www.myteamspeak.com/register" target="_blank" rel="noreferrer noopener" ' +
              'data-copy="accountRegister"></a>' +
          '</div>' +
        '</section>' +
        '<section class="ts-widget-wrapper settings-account-mobile">' +
          '<div class="ts-card ts-widget full">' +
            '<div class="ts-card-subtitle ts-qr-code">' +
              '<p data-copy="accountMyTsRequired"></p>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<section class="ts-widget-wrapper settings-account-badges">' +
          '<div class="ts-widget-section-header">' +
            '<div class="title" data-copy="accountBadgesTitle"></div>' +
          '</div>' +
          '<div class="ts-card ts-widget full settings-account-badges-card">' +
            '<div class="ts-account-settings-badges-nologin">' +
              accountIcon("empty", "tsv-icon tsv-icon-item-empty") +
              '<div data-copy="accountBadgesLoginRequired"></div>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<div class="tsv-server-info-footer"></div>' +
      '</div>' +
    '</div>' +
  '</section>';
}

export function normalizeClientAvatarState(value = {}) {
  const source = value && typeof value === "object"
    ? /** @type {Record<string, unknown>} */ (value)
    : {};
  return {
    connected: source.connected === true,
    identityKey: typeof source.identityKey === "string" ? source.identityKey : "",
    nickname: typeof source.nickname === "string" ? source.nickname : "",
    avatarUrl: typeof source.avatarUrl === "string" ? source.avatarUrl : "",
    hasAvatar: source.hasAvatar === true,
    maxBytes: Number.isSafeInteger(Number(source.maxBytes)) && Number(source.maxBytes) > 0
      ? Number(source.maxBytes)
      : 0,
  };
}

function accountAvatarLabels(labels = {}) {
  const language = String(
    globalThis.document?.documentElement?.dataset?.language ||
    globalThis.document?.documentElement?.lang ||
    "en",
  ).toLowerCase();
  const base = language.startsWith("zh")
    ? ACCOUNT_AVATAR_COPY.zh_Hans
    : ACCOUNT_AVATAR_COPY.en;
  return { ...base };
}

function formatAvatarBytes(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes >= 1024 * 1024) {
    const megabytes = bytes / (1024 * 1024);
    return (Number.isInteger(megabytes) ? String(megabytes) : megabytes.toFixed(1)) + " MiB";
  }
  if (bytes >= 1024) return Math.round(bytes / 1024) + " KiB";
  return Math.round(bytes) + " B";
}

export function setupAccountSettings({
  dialog,
  onLogin,
  clientAvatarBridge = globalThis.TSWEB_CLIENT_AVATAR_BRIDGE || null,
}) {
  const root = dialog.querySelector('[data-setting-page="account"]');
  if (!root) throw new Error("Account settings page is missing.");

  const loginCard = root.querySelector("[data-account-login-form]");
  const emailInput = root.querySelector("[data-account-email]");
  const passwordInput = root.querySelector("[data-account-password]");
  const emailAccept = root.querySelector("[data-account-email-accept]");
  const emailDelete = root.querySelector("[data-account-email-delete]");
  const passwordAccept = root.querySelector("[data-account-password-accept]");
  const passwordDelete = root.querySelector("[data-account-password-delete]");
  const revealButton = root.querySelector("[data-account-password-reveal]");
  const revealIcon = root.querySelector("[data-account-password-icon]");
  const revealUse = revealIcon.querySelector("use");
  const loginButton = root.querySelector("[data-account-login]");
  const status = root.querySelector("[data-account-status]");
  const avatarCard = root.querySelector("[data-account-avatar-card]");
  const avatarInfo = root.querySelector("[data-account-avatar-info]");
  const avatarDrop = root.querySelector("[data-account-avatar-drop]");
  const avatarInput = root.querySelector("[data-account-avatar-input]");
  const avatarPreview = root.querySelector("[data-account-avatar-image]");
  const avatarPlaceholder = root.querySelector(".settings-account-avatar-placeholder");
  const avatarChoose = root.querySelector("[data-account-avatar-choose]");
  const avatarDelete = root.querySelector("[data-account-avatar-delete]");
  const avatarStatus = root.querySelector("[data-account-avatar-status]");
  const avatarProgress = root.querySelector("[data-account-avatar-progress]");
  const avatarProgressCopy = root.querySelector("[data-account-avatar-progress-copy]");
  const avatarProgressValue = root.querySelector("[data-account-avatar-progress-value]");
  const avatarProgressbar = root.querySelector("[data-account-avatar-progressbar]");
  const avatarMessage = root.querySelector("[data-account-avatar-message]");
  const avatarConfirm = root.querySelector("[data-account-avatar-confirm]");
  const avatarConfirmCopy = root.querySelector("[data-account-avatar-confirm-copy]");
  const avatarDeleteCancel = root.querySelector("[data-account-avatar-delete-cancel]");
  const avatarDeleteConfirm = root.querySelector("[data-account-avatar-delete-confirm]");

  let labels = {};
  let statusKey = "";
  let submitting = false;
  let passwordVisible = false;
  let avatarLabels = accountAvatarLabels(labels);
  let avatarState = normalizeClientAvatarState();
  let avatarIdentityKey = "";
  let avatarRevision = 0;
  let avatarOperation = null;
  let avatarOperationKind = "";
  let avatarNotice = "";
  let avatarNoticeIsError = false;
  let avatarDragActive = false;

  function renderAvatarCopy() {
    root.querySelectorAll("[data-avatar-copy]").forEach(node => {
      node.textContent = avatarLabels[node.dataset.avatarCopy] || "";
    });
    root.querySelectorAll("[data-avatar-copy-aria]").forEach(node => {
      node.setAttribute("aria-label", avatarLabels[node.dataset.avatarCopyAria] || "");
    });
    avatarConfirmCopy.textContent = avatarLabels.deleteWarning;
  }

  function setAvatarNotice(key = "", error = false) {
    avatarNotice = key;
    avatarNoticeIsError = error;
    const message = key ? avatarLabels[key] || ACCOUNT_AVATAR_COPY.en[key] || key : "";
    avatarMessage.textContent = message;
    avatarMessage.hidden = message.length === 0;
    avatarMessage.classList.toggle("is-error", error);
  }

  function setAvatarProgress(percent, visible = true) {
    const normalized = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    avatarProgress.hidden = !visible;
    avatarProgressbar.value = normalized;
    avatarProgressValue.textContent = normalized + "%";
    avatarProgressCopy.textContent = avatarLabels.saving;
  }

  function renderAvatar() {
    const available = Boolean(clientAvatarBridge?.getState);
    avatarCard.hidden = !available || !avatarState.connected;
    avatarInfo.textContent = avatarState.connected
      ? avatarLabels.connectedInfo
      : avatarLabels.disconnectedInfo;
    if (avatarState.maxBytes > 0) {
      avatarInfo.textContent = avatarLabels.connectedInfo +
        " " + formatAvatarBytes(avatarState.maxBytes);
    }
    avatarDrop.classList.toggle("is-busy", Boolean(avatarOperation));
    avatarDrop.classList.toggle("is-drag-active", avatarDragActive);
    avatarDrop.disabled = Boolean(avatarOperation) || !avatarState.connected;
    avatarDrop.setAttribute("aria-busy", String(Boolean(avatarOperation)));
    avatarChoose.disabled = Boolean(avatarOperation) || !avatarState.connected;
    avatarDelete.hidden = !avatarState.hasAvatar;
    avatarDelete.disabled = Boolean(avatarOperation) || !avatarState.connected;
    avatarInput.disabled = Boolean(avatarOperation) || !avatarState.connected;
    if (avatarState.avatarUrl) {
      avatarPreview.src = avatarState.avatarUrl;
      avatarPreview.hidden = false;
      avatarPlaceholder.hidden = true;
    } else {
      avatarPreview.removeAttribute("src");
      avatarPreview.hidden = true;
      avatarPlaceholder.hidden = false;
    }
    avatarStatus.textContent = avatarOperation ? avatarLabels.saving : "";
    avatarStatus.hidden = !avatarOperation;
    if (!avatarOperation) setAvatarProgress(0, false);
    setAvatarNotice(avatarNotice, avatarNoticeIsError);
  }

  function syncAvatarState() {
    if (!clientAvatarBridge?.getState) {
      avatarState = normalizeClientAvatarState();
      renderAvatar();
      return;
    }
    let next;
    try {
      next = normalizeClientAvatarState(clientAvatarBridge.getState());
    } catch (_) {
      next = normalizeClientAvatarState();
    }
    if (avatarIdentityKey && next.identityKey !== avatarIdentityKey) {
      cancelAvatarOperation();
      avatarNotice = "";
      avatarNoticeIsError = false;
      avatarConfirm.hidden = true;
    }
    avatarIdentityKey = next.identityKey;
    avatarState = next;
    renderAvatar();
  }

  function avatarOperationIsCurrent(operation) {
    if (!operation || operation.revision !== avatarRevision) return false;
    if (!clientAvatarBridge?.getState) return false;
    let current;
    try {
      current = normalizeClientAvatarState(clientAvatarBridge.getState());
    } catch (_) {
      return false;
    }
    return current.connected && current.identityKey === operation.identityKey;
  }

  function beginAvatarOperation(kind) {
    cancelAvatarOperation();
    avatarConfirm.hidden = true;
    avatarDragActive = false;
    avatarOperationKind = kind;
    avatarNotice = "";
    avatarNoticeIsError = false;
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    avatarOperation = {
      revision: ++avatarRevision,
      identityKey: avatarIdentityKey,
      controller,
    };
    setAvatarProgress(0);
    renderAvatar();
    return avatarOperation;
  }

  function cancelAvatarOperation() {
    if (!avatarOperation) return;
    avatarRevision += 1;
    try { avatarOperation.controller?.abort(); } catch (_) {}
    avatarOperation = null;
    avatarOperationKind = "";
    setAvatarProgress(0, false);
    renderAvatar();
  }

  function finishAvatarOperation(operation, notice = "", error = false) {
    if (!operation || operation.revision !== avatarRevision) return false;
    avatarOperation = null;
    avatarOperationKind = "";
    setAvatarProgress(0, false);
    setAvatarNotice(notice, error);
    renderAvatar();
    return true;
  }

  function avatarErrorKey(error) {
    if (error?.tooLarge) return "tooLarge";
    return AVATAR_FILE_ERROR_COPY[String(error?.fileError || error?.error || "")] || "failed";
  }

  async function chooseAvatarFile(file, onError) {
    if (!file || !avatarState.connected || avatarOperation || !clientAvatarBridge?.prepareUpload) return;
    const fileCheck = clientAvatarFileCheck(file, avatarState.maxBytes);
    if (fileCheck.error) {
      setAvatarNotice(avatarErrorKey(fileCheck), true);
      onError?.(avatarMessage.textContent);
      return;
    }
    const operation = beginAvatarOperation("upload");
    try {
      const prefix = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (!avatarOperationIsCurrent(operation)) return;
      const contentType = detectClientAvatarType(prefix);
      if (!contentType) throw Object.assign(new Error("Unsupported avatar image"), { fileError: "invalid" });
      const prepared = await clientAvatarBridge.prepareUpload({
        size: file.size,
        contentType,
        identityKey: operation.identityKey,
      });
      if (!avatarOperationIsCurrent(operation)) return;
      const maxBytes = Number(prepared?.maxBytes);
      if (Number.isSafeInteger(maxBytes) && maxBytes > 0) {
        avatarState = { ...avatarState, maxBytes };
      }
      if (prepared?.fileError) {
        const tooLarge = prepared.fileError === "invalid" &&
          Number.isSafeInteger(maxBytes) && maxBytes > 0 && file.size > maxBytes;
        throw Object.assign(new Error("Avatar prepare failed"), {
          fileError: prepared.fileError,
          tooLarge,
        });
      }
      if (!prepared?.url) {
        throw Object.assign(new Error("Avatar upload ticket is missing"), {
          fileError: "unavailable",
        });
      }
      const uploaded = await uploadClientAvatarTicket({
        url: prepared.url,
        file,
        contentType,
        signal: operation.controller?.signal,
        onProgress(loaded, total) {
          if (!avatarOperationIsCurrent(operation)) return;
          setAvatarProgress((loaded / total) * 100);
        },
      });
      if (!avatarOperationIsCurrent(operation)) return;
      const objectUrl = URL.createObjectURL(file);
      try {
        if (typeof clientAvatarBridge.committed !== "function") {
          throw new Error("Avatar commit bridge is unavailable");
        }
        clientAvatarBridge.committed({
          ...uploaded,
          avatarUrl: objectUrl,
          size: file.size,
          contentType,
          identityKey: operation.identityKey,
        });
      } catch (_) {
        URL.revokeObjectURL(objectUrl);
        throw Object.assign(new Error("Avatar commit failed"), {
          fileError: "unavailable",
        });
      }
      avatarState = {
        ...normalizeClientAvatarState(clientAvatarBridge.getState?.() || avatarState),
        avatarUrl: objectUrl,
        hasAvatar: true,
      };
      finishAvatarOperation(operation, "saved");
    } catch (error) {
      if (!avatarOperationIsCurrent(operation)) return;
      finishAvatarOperation(operation, avatarErrorKey(error), true);
      onError?.(avatarMessage.textContent);
    } finally {
      avatarInput.value = "";
    }
  }

  function openAvatarDeleteConfirmation() {
    if (!avatarState.connected || !avatarState.hasAvatar || avatarOperation) return;
    avatarConfirm.hidden = false;
    avatarDelete.setAttribute("aria-expanded", "true");
    avatarDeleteCancel.focus({ preventScroll: true });
  }

  function closeAvatarDeleteConfirmation({ restoreFocus = false } = {}) {
    avatarConfirm.hidden = true;
    avatarDelete.setAttribute("aria-expanded", "false");
    if (restoreFocus) avatarDelete.focus({ preventScroll: true });
  }

  async function deleteAvatar(onError) {
    if (!avatarState.connected || avatarOperation || !clientAvatarBridge?.deleteAvatar) return;
    closeAvatarDeleteConfirmation();
    const operation = beginAvatarOperation("delete");
    try {
      const result = await clientAvatarBridge.deleteAvatar({
        identityKey: operation.identityKey,
      });
      if (!avatarOperationIsCurrent(operation)) return;
      if (result?.fileError) {
        throw Object.assign(new Error("Avatar deletion failed"), {
          fileError: result.fileError,
        });
      }
      clientAvatarBridge.cleared?.();
      avatarState = {
        ...normalizeClientAvatarState(clientAvatarBridge.getState?.() || avatarState),
        avatarUrl: "",
        hasAvatar: false,
      };
      finishAvatarOperation(operation, "deleted");
    } catch (error) {
      if (!avatarOperationIsCurrent(operation)) return;
      finishAvatarOperation(operation, avatarErrorKey(error), true);
      onError?.(avatarMessage.textContent);
    }
  }

  function renderStatus() {
    const message = statusKey ? labels[statusKey] || statusKey : "";
    status.textContent = message;
    status.hidden = message.length === 0;
  }

  function canSubmit() {
    return accountEmailIsValid(emailInput.value) &&
      accountPasswordIsValid(passwordInput.value) &&
      !submitting;
  }

  function updateLoginState() {
    const allowed = canSubmit();
    loginButton.classList.toggle("disabled", !allowed);
    loginButton.setAttribute("aria-disabled", String(!allowed));
    loginButton.tabIndex = allowed ? 0 : -1;
    updateDeleteState(emailInput, emailDelete);
    updateDeleteState(passwordInput, passwordDelete);
  }

  function updateDeleteState(input, button) {
    const disabled = accountDeleteButtonIsDisabled(input.value, input.disabled);
    button.classList.toggle("tsv-is-disabled", disabled);
    button.setAttribute("aria-disabled", String(disabled));
    button.tabIndex = disabled ? -1 : 0;
  }

  function clearStatus() {
    statusKey = "";
    renderStatus();
  }

  function clearFieldWarning(input) {
    const box = input.closest(".ts-text-input-box");
    box.classList.remove("warning");
    box.querySelector(".ts-text-input-box-warning")?.remove();
  }

  function renderFieldWarning(input, key) {
    clearFieldWarning(input);
    input.value = "";
    const box = input.closest(".ts-text-input-box");
    box.classList.add("warning");
    const warning = document.createElement("div");
    warning.className = "ts-text-input-box-warning";
    warning.dataset.accountFieldWarning = key;
    warning.innerHTML =
      accountIcon("warning", "ts-text-input-box-warning-icon") +
      "<span></span>";
    box.append(warning);
    warning.querySelector("span").textContent = labels[key] || key;
    updateLoginState();
  }

  function setPasswordVisible(visible) {
    passwordVisible = visible;
    passwordInput.type = visible ? "text" : "password";
    revealButton.setAttribute("aria-pressed", String(visible));
    revealButton.setAttribute(
      "aria-label",
      labels[visible ? "accountHidePassword" : "accountShowPassword"] ||
        (visible ? "Hide password" : "Show password"),
    );
    revealIcon.classList.toggle("active", visible);
    revealIcon.classList.toggle("tsv-icon-hidden", !visible);
    revealUse.setAttribute("href", `/ts-icons.svg#${visible ? "visible" : "hidden"}`);
  }

  async function submitLogin() {
    if (!canSubmit()) return;
    submitting = true;
    clearStatus();
    clearFieldWarning(emailInput);
    clearFieldWarning(passwordInput);
    updateLoginState();
    try {
      if (typeof onLogin !== "function") {
        statusKey = "accountServiceUnavailable";
        return;
      }
      const result = await onLogin({
        email: emailInput.value,
        password: passwordInput.value,
      });
      const failureField = accountLoginFailureField(result);
      if (failureField === "password") {
        renderFieldWarning(passwordInput, "accountLoginFailed");
        return;
      }
      if (failureField === "email") {
        renderFieldWarning(emailInput, "accountEmailPending");
        return;
      }
      if (result) statusKey = typeof result === "string" ? result : result.code || "";
    } catch (_) {
      statusKey = "accountServiceUnavailable";
    } finally {
      submitting = false;
      renderStatus();
      updateLoginState();
    }
  }

  function sync(nextLabels) {
    labels = nextLabels || {};
    avatarLabels = accountAvatarLabels(labels);
    renderAvatarCopy();
    root.querySelectorAll("[data-account-placeholder]").forEach(input => {
      input.placeholder = labels[input.dataset.accountPlaceholder] || "";
    });
    root.querySelectorAll("[data-account-aria]").forEach(node => {
      node.setAttribute("aria-label", labels[node.dataset.accountAria] || "");
    });
    root.querySelectorAll("[data-account-field-warning]").forEach(warning => {
      const key = warning.dataset.accountFieldWarning;
      const message = warning.querySelector("span");
      if (message) message.textContent = labels[key] || key;
    });
    setPasswordVisible(passwordVisible);
    renderStatus();
    syncAvatarState();
  }

  function reset() {
    cancelAvatarOperation();
    emailInput.value = "";
    passwordInput.value = "";
    avatarInput.value = "";
    avatarDragActive = false;
    avatarNotice = "";
    avatarNoticeIsError = false;
    closeAvatarDeleteConfirmation();
    setAvatarProgress(0, false);
    clearFieldWarning(emailInput);
    clearFieldWarning(passwordInput);
    clearStatus();
    submitting = false;
    passwordVisible = false;
    setPasswordVisible(false);
    updateLoginState();
    syncAvatarState();
  }

  function focus() {
    emailInput.focus({ preventScroll: true });
  }

  emailInput.addEventListener("input", () => {
    clearFieldWarning(emailInput);
    clearStatus();
    updateLoginState();
  });
  emailInput.addEventListener("focus", () => clearFieldWarning(emailInput));
  emailInput.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      emailInput.blur();
    }
  });
  emailInput.addEventListener("keyup", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      passwordInput.focus({ preventScroll: true });
    }
  });
  passwordInput.addEventListener("input", () => {
    clearFieldWarning(passwordInput);
    clearStatus();
    updateLoginState();
  });
  passwordInput.addEventListener("focus", () => clearFieldWarning(passwordInput));
  passwordInput.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      passwordInput.blur();
    }
  });
  passwordInput.addEventListener("keyup", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      void submitLogin();
    }
  });
  emailAccept.addEventListener("click", () => {
    passwordInput.focus({ preventScroll: true });
  });
  passwordAccept.addEventListener("click", () => void submitLogin());
  emailDelete.addEventListener("click", () => {
    if (emailDelete.classList.contains("tsv-is-disabled")) return;
    emailInput.value = "";
    emailInput.dispatchEvent(new Event("input", { bubbles: true }));
    emailInput.focus({ preventScroll: true });
  });
  passwordDelete.addEventListener("click", () => {
    if (passwordDelete.classList.contains("tsv-is-disabled")) return;
    passwordInput.value = "";
    passwordInput.dispatchEvent(new Event("input", { bubbles: true }));
    passwordInput.focus({ preventScroll: true });
  });
  revealButton.addEventListener("click", () => {
    setPasswordVisible(!passwordVisible);
  });
  loginButton.addEventListener("click", () => void submitLogin());
  loginButton.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    void submitLogin();
  });

  const chooseAvatar = () => {
    if (avatarChoose.disabled || avatarDrop.disabled) return;
    avatarInput.click();
  };
  avatarDrop.addEventListener("click", chooseAvatar);
  avatarChoose.addEventListener("click", event => {
    event.stopPropagation();
    chooseAvatar();
  });
  avatarInput.addEventListener("change", () => {
    const file = avatarInput.files?.[0] || null;
    avatarInput.value = "";
    void chooseAvatarFile(file);
  });
  const setAvatarDragActive = active => {
    if (avatarDragActive === active) return;
    avatarDragActive = active;
    renderAvatar();
  };
  avatarDrop.addEventListener("dragenter", event => {
    event.preventDefault();
    if (avatarDrop.disabled) return;
    setAvatarDragActive(true);
  });
  avatarDrop.addEventListener("dragover", event => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    if (!avatarDrop.disabled) setAvatarDragActive(true);
  });
  avatarDrop.addEventListener("dragleave", event => {
    if (event.relatedTarget && avatarDrop.contains(event.relatedTarget)) return;
    setAvatarDragActive(false);
  });
  avatarDrop.addEventListener("drop", event => {
    event.preventDefault();
    setAvatarDragActive(false);
    if (avatarDrop.disabled) return;
    const file = event.dataTransfer?.files?.[0] || null;
    void chooseAvatarFile(file);
  });
  avatarDelete.addEventListener("click", openAvatarDeleteConfirmation);
  avatarDeleteCancel.addEventListener("click", () =>
    closeAvatarDeleteConfirmation({ restoreFocus: true }));
  avatarDeleteConfirm.addEventListener("click", () => void deleteAvatar());
  avatarPreview.addEventListener("error", () => {
    avatarPreview.hidden = true;
    avatarPlaceholder.hidden = false;
  });
  root.addEventListener("keydown", event => {
    if (event.key !== "Escape" || avatarConfirm.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    closeAvatarDeleteConfirmation({ restoreFocus: true });
  });

  avatarDelete.setAttribute("aria-expanded", "false");
  renderAvatarCopy();
  syncAvatarState();
  clientAvatarBridge?.subscribe?.(() => syncAvatarState());
  updateLoginState();
  function chooseServerAvatar(onError) {
    syncAvatarState();
    if (!avatarState.connected || avatarOperation) return;
    const identity = avatarIdentityKey;
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = CLIENT_AVATAR_ACCEPT;
    picker.addEventListener("change", () => {
      syncAvatarState();
      if (identity !== avatarIdentityKey || avatarOperation) return;
      void chooseAvatarFile(picker.files?.[0], onError);
    }, { once: true });
    picker.click();
  }

  return { focus, reset, sync, chooseServerAvatar, deleteServerAvatar: deleteAvatar };
}
