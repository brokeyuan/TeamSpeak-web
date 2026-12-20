import { readChannelInvite } from "./channel-invite.js";

const FIRST_LAUNCH_STORAGE_KEY = "tsweb_first_launch_complete_v1";
const TERMS_STORAGE_KEY = "tsweb_terms_version";
const TERMS_VERSION = 8;
const THEME_MODES = ["dark", "light"];
const TERMS_ALLOWED_TAGS = new Set([
  "h1", "h2", "h3", "h4", "h5", "h6", "p", "div", "span", "br", "hr",
  "blockquote", "strong", "b", "em", "i", "u", "sup", "sub", "small", "ul",
  "ol", "li", "a", "table", "caption", "thead", "tbody", "tfoot", "tr", "th",
  "td",
]);

const entryScreen = document.querySelector("#connect-screen");
const stagePanels = {
  splash: document.querySelector("#entry-stage-splash"),
  terms: document.querySelector("#entry-stage-terms"),
  account: document.querySelector("#entry-stage-account"),
  theme: document.querySelector("#entry-stage-theme"),
  finish: document.querySelector("#entry-stage-finish"),
  guest: document.querySelector("#entry-stage-guest"),
};

const controls = {
  getStarted: document.querySelector("#entry-get-started"),
  termsScroller: document.querySelector("#entry-terms-scroll"),
  termsStep: document.querySelector("#entry-stage-terms .entry-parity-title p"),
  termsLoading: document.querySelector("#entry-terms-loading"),
  termsError: document.querySelector("#entry-terms-error"),
  termsRetry: document.querySelector("#entry-terms-retry"),
  termsContent: document.querySelector("#entry-terms-content"),
  termsActions: document.querySelector("#entry-terms-actions"),
  termsAccept: document.querySelector("#entry-terms-accept"),
  termsReject: document.querySelector("#entry-terms-reject"),
  accountBack: document.querySelector("#entry-account-back"),
  themeBack: document.querySelector("#entry-theme-back"),
  themeContinue: document.querySelector("#entry-theme-continue"),
  finishBack: document.querySelector("#entry-finish-back"),
  finishSetup: document.querySelector("#entry-finish-setup"),
  guestBack: document.querySelector("#entry-guest-back"),
  login: document.querySelector("#entry-login"),
  accountForm: document.querySelector("#entry-account-form"),
  email: document.querySelector("#entry-email"),
  password: document.querySelector("#entry-password"),
  passwordReveal: document.querySelector("#entry-password-reveal"),
  createAccount: document.querySelector("#entry-create-account"),
  continueGuest: document.querySelector("#entry-continue-guest"),
  finishLoading: document.querySelector("#entry-finish-loading"),
  finishContent: document.querySelector("#entry-finish-content"),
  address: document.querySelector("#f-addr"),
  nickname: document.querySelector("#f-nickname"),
  themeOptions: [...document.querySelectorAll("[data-entry-theme-option]")],
};

let selectedTheme = THEME_MODES[0];
let splashReadyTimer = 0;
let finishReadyTimer = 0;
let termsRequest = null;
let termsHasScrolledBottom = false;
let termsIsValid = false;
let termsContext = "first-launch";

const copy = {
  zh: {
    brand: "TeamSpeak",
    getStarted: "开始使用",
    termsTitle: "条款和条件",
    termsUpdatedTitle: "更新的条款和条件",
    termsStep: "1 / 4",
    termsDocument: "TeamSpeak 条款和条件",
    termsLoading: "正在加载条款和条件…",
    termsFailureTitle: "客户端安装已损坏",
    termsFailureDetail: "请检查网络连接并重试。",
    servers: "服务器",
    defaultChannel: "默认频道",
    retry: "重试",
    accept: "接受",
    reject: "拒绝",
    login: "登录",
    step: "2 / 4",
    back: "返回",
    emailAddress: "邮箱地址",
    password: "密码",
    showPassword: "显示密码",
    hidePassword: "隐藏密码",
    signIn: "登录",
    createAccount: "创建账户",
    guestHint: "使用服务器地址和昵称即可以访客身份加入。",
    benefitContacts: "在任何 TeamSpeak 服务器上与您的联系人安全聊天",
    benefitSync: "在所有设备上保持书签同步",
    continueGuest: "以网页访客继续",
    guestTitle: "访客连接",
    guestDescription: "使用服务器地址和访客昵称直接加入",
    themeTitle: "选择主题",
    themeStep: "3 / 4",
    themeActive: "活动",
    themeLater: "您可以稍后在“设置”中更改此设置",
    continue: "继续",
    finished: "设置完成！",
    finishedHint: "点击下方开始使用 TeamSpeak",
    finishSetup: "完成设置",
  },
  en: {
    brand: "TeamSpeak",
    getStarted: "Get Started",
    termsTitle: "Terms and Conditions",
    termsUpdatedTitle: "Updated Terms and Conditions",
    termsStep: "1 of 4",
    termsDocument: "TeamSpeak Terms and Conditions",
    termsLoading: "Loading terms and conditions…",
    termsFailureTitle: "Client installation corrupted",
    termsFailureDetail: "Please reinstall the client and make sure you are connected to the Internet.",
    servers: "Servers",
    defaultChannel: "Default Channel",
    retry: "Retry",
    accept: "Accept",
    reject: "Reject",
    login: "Login",
    step: "2 of 4",
    back: "Back",
    emailAddress: "Email address",
    password: "Password",
    showPassword: "Show password",
    hidePassword: "Hide password",
    signIn: "Sign in",
    createAccount: "Create an Account",
    guestHint: "Use a server address and nickname to join as a guest.",
    benefitContacts: "Chat securely with your contacts across any TeamSpeak Server",
    benefitSync: "Keep your bookmarks in sync across all your devices",
    continueGuest: "Continue as web guest",
    guestTitle: "Guest connection",
    guestDescription: "Join directly with a server address and guest nickname",
    themeTitle: "Pick a theme",
    themeStep: "3 of 4",
    themeActive: "Active",
    themeLater: "You can change this later in the Settings",
    continue: "Continue",
    finished: "Setup finished!",
    finishedHint: "Click below to start using TeamSpeak",
    finishSetup: "Finish Setup",
  },
};

function currentLanguage() {
  const selected = document.documentElement.dataset.language;
  if (selected === "zh_Hans" || selected === "zh") return "zh";
  if (selected) return "en";
  try {
    const stored = localStorage.getItem("tsweb_language");
    return stored === "en" ? "en" : "zh";
  } catch (_) {
    return document.documentElement.lang.toLowerCase().startsWith("en") ? "en" : "zh";
  }
}

function applyCopy() {
  const language = currentLanguage();
  const strings = { ...copy[language] };
  if (controls.address.readOnly) {
    strings.termsStep = language === "zh" ? "1 / 3" : "1 of 3";
    strings.themeStep = language === "zh" ? "2 / 3" : "2 of 3";
    strings.guestDescription = language === "zh" ? "输入访客昵称即可加入" : "Enter a nickname to join";
  }
  for (const node of entryScreen.querySelectorAll("[data-entry-i18n]")) {
    node.textContent = strings[node.dataset.entryI18n];
  }
  for (const node of entryScreen.querySelectorAll("[data-entry-i18n-aria]")) {
    node.setAttribute("aria-label", strings[node.dataset.entryI18nAria]);
  }
  for (const node of entryScreen.querySelectorAll("[data-entry-placeholder]")) {
    node.setAttribute("placeholder", strings[node.dataset.entryPlaceholder]);
  }
  updateTermsHeader();
  updatePasswordRevealLabel();
}

function selectThemeOption(mode) {
  if (!THEME_MODES.includes(mode)) return;
  selectedTheme = mode;
  for (const option of controls.themeOptions) {
    const isSelected = option.dataset.entryThemeOption === mode;
    option.classList.toggle("is-selected", isSelected);
    option.setAttribute("aria-checked", String(isSelected));
    option.tabIndex = isSelected ? 0 : -1;
    const active = option.closest(".entry-parity-theme-preview-item").querySelector(".entry-parity-theme-active");
    if (active) active.hidden = !isSelected;
  }
}

function hasCompletedFirstLaunch() {
  try {
    return localStorage.getItem(FIRST_LAUNCH_STORAGE_KEY) === "1";
  } catch (_) {
    return false;
  }
}

function acceptedTermsVersion() {
  try {
    const version = Number.parseInt(localStorage.getItem(TERMS_STORAGE_KEY) || "0", 10);
    return Number.isFinite(version) && version > 0 ? version : 0;
  } catch (_) {
    return 0;
  }
}

function needsTermsAcceptance() {
  return acceptedTermsVersion() < TERMS_VERSION;
}

function updateTermsHeader() {
  const title = document.querySelector("#entry-parity-terms-title");
  if (!title) return;
  const strings = copy[currentLanguage()];
  title.textContent = acceptedTermsVersion() > 0 ? strings.termsUpdatedTitle : strings.termsTitle;
}

function termsDocumentLanguage() {
  const language = (navigator.language || "en").toLowerCase();
  return language.startsWith("zh") ? "zh" : "en";
}

function rememberFirstLaunch() {
  try {
    localStorage.setItem(FIRST_LAUNCH_STORAGE_KEY, "1");
  } catch (_) {}
}

function updateTermsScrollState() {
  if (termsIsValid && !termsHasScrolledBottom && !stagePanels.terms.hidden) {
    // The card includes trailing padding and margin beyond the document itself.
    const viewport = controls.termsScroller.getBoundingClientRect();
    const article = controls.termsContent.getBoundingClientRect();
    termsHasScrolledBottom = viewport.height > 0 && article.height > 0 &&
      article.bottom <= viewport.bottom + 1;
  }
  const canAccept = termsIsValid && termsHasScrolledBottom;
  controls.termsAccept.disabled = !canAccept;
  controls.termsAccept.classList.toggle("is-disabled", !canAccept);
}

function createTermsNode(sourceNode, targetDocument) {
  if (sourceNode.nodeType === Node.TEXT_NODE) {
    return targetDocument.createTextNode(sourceNode.textContent ?? "");
  }
  if (sourceNode.nodeType !== Node.ELEMENT_NODE) return null;

  const tagName = sourceNode.localName;
  if (!TERMS_ALLOWED_TAGS.has(tagName)) return null;

  const output = targetDocument.createElement(tagName);
  const allowedAttributes = new Set(["id", "class", "align"]);
  if (tagName === "a") allowedAttributes.add("href");
  if (tagName === "ol") {
    allowedAttributes.add("type");
    allowedAttributes.add("start");
  }
  if (tagName === "th" || tagName === "td") {
    allowedAttributes.add("colspan");
    allowedAttributes.add("rowspan");
  }

  for (const attribute of allowedAttributes) {
    const value = sourceNode.getAttribute(attribute);
    if (value === null) continue;
    if (attribute === "href" && !/^#[\w-]+$/.test(value)) {
      try {
        const href = new URL(value);
        if (!["http:", "https:", "mailto:"].includes(href.protocol)) continue;
        output.setAttribute("href", href.href);
        output.setAttribute("target", "_blank");
        output.setAttribute("rel", "noopener noreferrer");
      } catch (_) {
        continue;
      }
    } else {
      output.setAttribute(attribute, value);
    }
  }

  for (const child of sourceNode.childNodes) {
    const sanitized = createTermsNode(child, targetDocument);
    if (sanitized) output.appendChild(sanitized);
  }
  return output;
}

function renderTermsDocument(html) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const fragment = document.createDocumentFragment();
  for (const child of parsed.body.childNodes) {
    const sanitized = createTermsNode(child, document);
    if (sanitized) fragment.appendChild(sanitized);
  }
  return fragment;
}

async function loadTermsDocument(request) {
  const { signal } = request;
  const timeout = window.setTimeout(() => request.abort(), 15000);
  try {
    const language = termsDocumentLanguage();
    const response = await fetch(`/terms/la_desktop.${language}.html`, {
      cache: "no-store",
      headers: { Accept: "text/html" },
      signal,
    });
    if (!response.ok) throw new Error("Terms document unavailable");
    const html = await response.text();
    window.clearTimeout(timeout);
    if (request !== termsRequest) return;
    if (!html.trimEnd().endsWith("</html>")) throw new Error("Truncated terms document");
    const content = renderTermsDocument(html.replace(/ 1<\/a>(?=<\/(?:li|p)>)/g, "</a>"));
    // Both bundled v8 documents have a table of contents and these sections.
    if (!content.querySelector("ol.toc") || !content.querySelector("#privacy-policy") ||
        !content.querySelector("#gtc")) throw new Error("Incomplete terms document");

    controls.termsActions.hidden = false;
    await new Promise(resolve => window.setTimeout(resolve, 500));
    if (signal.aborted) return;
    controls.termsContent.replaceChildren(content);
    controls.termsContent.dataset.version = String(TERMS_VERSION);
    controls.termsLoading.hidden = true;
    termsIsValid = true;
    updateTermsScrollState();
  } catch {
    if (request !== termsRequest) return;
    controls.termsLoading.hidden = true;
    controls.termsActions.hidden = true;
    const heading = document.createElement("h1");
    heading.dataset.entryI18n = "termsFailureTitle";
    const detail = document.createElement("p");
    detail.dataset.entryI18n = "termsFailureDetail";
    controls.termsContent.replaceChildren(heading, detail);
    applyCopy();
    controls.termsError.hidden = false;
    controls.termsRetry.focus();
  } finally {
    window.clearTimeout(timeout);
  }
}

function resetTermsStage(context = "first-launch") {
  termsContext = context;
  termsRequest?.abort();
  termsRequest = new AbortController();
  controls.termsError.hidden = true;
  termsHasScrolledBottom = false;
  termsIsValid = false;
  controls.termsScroller.scrollTop = 0;
  controls.termsContent.replaceChildren();
  controls.termsContent.removeAttribute("data-version");
  controls.termsLoading.hidden = false;
  controls.termsActions.hidden = true;
  controls.termsStep.hidden = context !== "first-launch";
  controls.termsReject.hidden = context !== "first-launch";
  updateTermsHeader();
  updateTermsScrollState();
  void loadTermsDocument(termsRequest);
}

function showStage(stage, { focus = true } = {}) {
  if (!stagePanels[stage]) return;
  if (stage !== "terms") {
    termsRequest?.abort();
    termsRequest = null;
  }
  window.clearTimeout(finishReadyTimer);
  entryScreen.dataset.entryStage = stage;
  for (const [name, panel] of Object.entries(stagePanels)) {
    panel.hidden = name !== stage;
  }
  if (stage === "guest") {
    window.dispatchEvent(new CustomEvent("tsweb:guest-ready"));
  }

  if (!focus) return;
  if (stage === "splash") controls.getStarted.focus({ preventScroll: true });
  if (stage === "terms") controls.termsScroller.focus({ preventScroll: true });
  if (stage === "account") controls.email.focus({ preventScroll: true });
  if (stage === "theme") controls.themeOptions.find(option => option.tabIndex === 0)?.focus();
  if (stage === "finish") controls.finishSetup.focus({ preventScroll: true });
  if (stage === "guest") {
    const field = controls.address.readOnly ? controls.nickname : controls.address;
    field.focus({ preventScroll: true });
  }
}

function isAccountFormValid() {
  return /(.+)@([A-Za-z0-9.-]+\.[A-Za-z0-9]{2,})$/.test(controls.email.value) &&
    controls.password.value.length >= 8;
}

function updateAccountFormState() {
  const enabled = isAccountFormValid();
  controls.login.disabled = !enabled;
  controls.login.classList.toggle("is-disabled", !enabled);
}

function updatePasswordRevealLabel() {
  const strings = copy[currentLanguage()];
  const revealed = controls.password.type === "text";
  controls.passwordReveal.querySelector("use").setAttribute("href", revealed ? "/ts-icons.svg#visible" : "/ts-icons.svg#hidden");
  controls.passwordReveal.setAttribute(
    "aria-label",
    controls.password.type === "password" ? strings.showPassword : strings.hidePassword,
  );
}

function focusGuestButton() {
  controls.continueGuest.focus({ preventScroll: true });
}

function startSplashSequence() {
  window.clearTimeout(splashReadyTimer);
  entryScreen.classList.remove("is-entry-ready");
  splashReadyTimer = window.setTimeout(() => {
    entryScreen.classList.add("is-entry-ready");
  }, 1350);
}

controls.getStarted.addEventListener("click", () => {
  showStage("terms");
  resetTermsStage("first-launch");
});
controls.termsRetry.addEventListener("click", () => {
  resetTermsStage(termsContext);
  controls.termsScroller.focus({ preventScroll: true });
});
controls.termsScroller.addEventListener("scroll", updateTermsScrollState, { passive: true });
const termsResizeObserver = new ResizeObserver(updateTermsScrollState);
termsResizeObserver.observe(controls.termsScroller);
termsResizeObserver.observe(controls.termsContent);
controls.termsAccept.addEventListener("click", () => {
  if (stagePanels.terms.hidden || !termsIsValid || !termsHasScrolledBottom || controls.termsAccept.disabled) return;
  try { localStorage.setItem(TERMS_STORAGE_KEY, String(TERMS_VERSION)); } catch (_) {}
  if (termsContext === "update" || readChannelInvite(location.search)) showStage("guest");
  else showStage(controls.address.readOnly ? "theme" : "account");
});
controls.termsReject.addEventListener("click", () => showStage("splash"));
controls.accountBack.addEventListener("click", () => {
  showStage("terms");
  resetTermsStage("first-launch");
});
window.addEventListener("resize", updateTermsScrollState, { passive: true });

controls.email.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  controls.password.focus();
});
controls.email.addEventListener("input", updateAccountFormState);
controls.password.addEventListener("input", updateAccountFormState);
controls.passwordReveal.addEventListener("click", () => {
  const reveal = controls.password.type === "password";
  controls.password.type = reveal ? "text" : "password";
  controls.passwordReveal.classList.toggle("is-revealed", reveal);
  updatePasswordRevealLabel();
});

controls.accountForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!isAccountFormValid()) return;
  focusGuestButton();
});

controls.createAccount.addEventListener("click", focusGuestButton);

controls.continueGuest.addEventListener("click", () => {
  controls.password.value = "";
  controls.password.type = "password";
  controls.passwordReveal.classList.remove("is-revealed");
  updatePasswordRevealLabel();
  updateAccountFormState();
  selectThemeOption(THEME_MODES[0]);
  showStage("theme");
});

for (const [index, option] of controls.themeOptions.entries()) {
  option.addEventListener("click", () => selectThemeOption(option.dataset.entryThemeOption));
  option.addEventListener("keydown", (event) => {
    let nextIndex = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (index + 1) % controls.themeOptions.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (index - 1 + controls.themeOptions.length) % controls.themeOptions.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = controls.themeOptions.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextOption = controls.themeOptions[nextIndex];
    selectThemeOption(nextOption.dataset.entryThemeOption);
    nextOption.focus();
  });
}

controls.themeBack.addEventListener("click", () => {
  if (!controls.address.readOnly) return showStage("account");
  showStage("terms");
  resetTermsStage("first-launch");
});
controls.themeContinue.addEventListener("click", () => {
  window.dispatchEvent(new CustomEvent("tsweb:first-launch-theme", { detail: selectedTheme }));
  showStage("finish");
  controls.finishLoading.hidden = false;
  controls.finishContent.hidden = true;
  finishReadyTimer = window.setTimeout(() => {
    controls.finishLoading.hidden = true;
    controls.finishContent.hidden = false;
    controls.finishSetup.focus({ preventScroll: true });
  }, 1000);
});

controls.finishBack.addEventListener("click", () => showStage("theme"));
controls.finishSetup.addEventListener("click", () => {
  rememberFirstLaunch();
  showStage("guest");
});

controls.guestBack.addEventListener("click", () => showStage(controls.address.readOnly ? "theme" : "account"));

new MutationObserver(applyCopy).observe(controls.address, { attributes: true, attributeFilter: ["readonly"] });

new MutationObserver(applyCopy).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-language", "lang"],
});

applyCopy();
selectThemeOption(selectedTheme);
const invitation = readChannelInvite(location.search);
const showUpdatedTerms = hasCompletedFirstLaunch() && needsTermsAcceptance();
const initialStage = invitation
  ? (needsTermsAcceptance() ? "terms" : "guest")
  : hasCompletedFirstLaunch() ? (showUpdatedTerms ? "terms" : "guest") : "splash";
showStage(initialStage, { focus: false });
if (initialStage === "terms") resetTermsStage(showUpdatedTerms ? "update" : "first-launch");
if (initialStage === "splash") startSplashSequence();
updateAccountFormState();
