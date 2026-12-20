const DURATION_UNITS = Object.freeze({
  en: {
    years: ["Year", "Years"],
    months: ["Month", "Months"],
    days: ["Day", "Days"],
    hours: ["Hour", "Hours"],
  },
  zh: {
    years: ["年", "年"],
    months: ["月", "月"],
    days: ["天", "天"],
    hours: ["小时", "小时"],
  },
});

function durationUnit(language, unit, value) {
  const labels = DURATION_UNITS[language === "zh" ? "zh" : "en"][unit];
  return `${value} ${labels[value === 1 ? 0 : 1]}`;
}

export function formatBanCountdown(endTimestamp, nowTimestamp = Date.now(), language = "en") {
  const remainingSeconds = Math.max(0, Math.floor((Number(endTimestamp) - Number(nowTimestamp)) / 1000));
  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = Math.floor(remainingSeconds % 60);
  if (hours <= 0 && minutes <= 0 && seconds <= 0) return "00:00";
  if (hours >= 24) {
    const years = Math.floor(remainingSeconds / (365 * 86400));
    const afterYears = remainingSeconds % (365 * 86400);
    const months = Math.floor(afterYears / (30 * 86400));
    const afterMonths = afterYears % (30 * 86400);
    const days = Math.floor(afterMonths / 86400);
    const dayHours = Math.floor((remainingSeconds % 86400) / 3600);
    const parts = [];
    if (years) parts.push(durationUnit(language, "years", years));
    if (months) parts.push(durationUnit(language, "months", months));
    if (days) parts.push(durationUnit(language, "days", days));
    if (days && !years) parts.push(durationUnit(language, "hours", dayHours));
    return parts.join(language === "zh" ? "，" : ", ");
  }
  const prefix = hours > 0 ? `${String(hours).padStart(2, "0")}:` : "";
  return `${prefix}${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function connectionBlockedPresentation({
  kind = "kicked",
  duration,
  permanent: permanentOverride = false,
  isAntiflood = false,
  nowTimestamp = Date.now(),
  endTimestamp,
  language = "en",
} = {}) {
  const isBan = kind === "banned";
  const hasDuration = Number.isFinite(duration);
  const permanent = isBan && (
    permanentOverride === true ||
    !hasDuration ||
    Number(duration) < 0
  );
  const displayCountdown = isBan && !isAntiflood;
  const resolvedEndTimestamp = Number.isFinite(endTimestamp)
    ? Number(endTimestamp)
    : hasDuration ? nowTimestamp + duration * 1000 : nowTimestamp;
  const showReconnect = !isBan ||
    (!permanent && hasDuration && resolvedEndTimestamp <= nowTimestamp);
  return {
    isBan,
    isAntiflood,
    hasDuration,
    endTimestamp: resolvedEndTimestamp,
    permanent,
    displayCountdown,
    showReconnect,
    countdownText: permanent ? "∞" : formatBanCountdown(resolvedEndTimestamp, nowTimestamp, language),
    countdownLabel: permanent
      ? language === "zh" ? "永久封禁" : "Permanent Ban"
      : language === "zh" ? "剩余时间" : "Time remaining",
  };
}

export function connectionBlockedMessage({ language, kind, invoker, reason }) {
  const zh = language === "zh";
  const base = kind === "banned"
    ? zh ? "您已被服务器封禁" : "You have been banned from the server"
    : zh ? "您已被踢出服务器" : "You have been kicked from the server";
  const sender = invoker
    ? zh ? `，由 ${invoker} 执行` : ` by ${invoker}`
    : "";
  return reason
    ? `${base}${sender}${zh ? "：" : ":"}\n ${reason}`
    : `${base}${sender}`;
}

export function setupConnectionBlocked({
  host = document.body,
  onReconnect,
  onVisibilityChange,
} = {}) {
  const overlay = document.createElement("section");
  overlay.className = "connection-blocked tsv-modal-overlay";
  overlay.hidden = true;
  overlay.tabIndex = -1;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "connection-blocked-server");
  overlay.innerHTML = '<div class="tsv-modal-overlay-inner">'
    + '<svg class="connection-blocked-icon" aria-hidden="true" viewBox="0 0 22 22"><use href="/ts-icons.svg#server"></use></svg>'
    + '<h5 id="connection-blocked-server"></h5>'
    + '<div class="connection-blocked-message"><pre><p class="connection-blocked-reason"></p></pre>'
    + '<p class="connection-blocked-countdown" hidden></p><p class="connection-blocked-label" hidden></p></div>'
    + '<button type="button" class="tsv-button tsv-button-tinted connection-blocked-reconnect" hidden><span class="tsv-button-content tsv-flex tsv-flex-snd-center"></span></button>'
    + "</div>";
  host.append(overlay);

  const reconnect = overlay.querySelector(".connection-blocked-reconnect");
  const reasonNode = overlay.querySelector(".connection-blocked-reason");
  const countdown = overlay.querySelector(".connection-blocked-countdown");
  const label = overlay.querySelector(".connection-blocked-label");
  let clock = null;
  let presentation = null;
  let previousFocus = null;

  function finish({ reconnected = false } = {}) {
    if (overlay.hidden) return;
    clearInterval(clock);
    clock = null;
    overlay.hidden = true;
    onVisibilityChange?.(false, { reconnected });
    if (previousFocus?.isConnected && !previousFocus.closest("[inert]")) {
      previousFocus.focus({ preventScroll: true });
    } else if (overlay.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    previousFocus = null;
  }

  reconnect.addEventListener("click", () => {
    finish({ reconnected: true });
    onReconnect?.();
  });

  overlay.addEventListener("keydown", event => {
    if (event.key !== "Tab") return;
    event.preventDefault();
    if (!reconnect.hidden) reconnect.focus({ preventScroll: true });
    else overlay.focus({ preventScroll: true });
  });

  function renderState() {
    presentation = {
      ...presentation,
      ...connectionBlockedPresentation({
        kind: overlay.dataset.blockKind,
        duration: presentation.duration,
        permanent: presentation.permanent,
        isAntiflood: presentation.isAntiflood,
        nowTimestamp: Date.now(),
        endTimestamp: presentation.endTimestamp,
        language: presentation.language,
      }),
    };
    countdown.hidden = !presentation.displayCountdown;
    label.hidden = !presentation.displayCountdown;
    countdown.textContent = presentation.displayCountdown ? presentation.countdownText : "";
    label.textContent = presentation.displayCountdown ? presentation.countdownLabel : "";
    reconnect.hidden = !presentation.showReconnect;
    if (!presentation.displayCountdown && presentation.showReconnect) {
      clearInterval(clock);
      clock = null;
    }
  }

  function open({
    kind = "kicked",
    language = "en",
    server,
    reason,
    invoker,
    duration,
    permanent = false,
    isAntiflood = false,
  }) {
    const wasHidden = overlay.hidden;
    if (wasHidden) {
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    presentation = {
      ...connectionBlockedPresentation({
        kind,
        duration,
        permanent,
        isAntiflood,
        nowTimestamp: Date.now(),
        language,
      }),
      duration,
      permanent,
      language,
    };
    overlay.dataset.blockKind = kind;
    overlay.querySelector("h5").textContent = server || (language === "zh" ? "服务器" : "Server");
    reasonNode.textContent = connectionBlockedMessage({ language, kind, invoker, reason });
    reconnect.querySelector(".tsv-button-content").textContent =
      language === "zh" ? "重新连接" : "Reconnect";
    clearInterval(clock);
    clock = null;
    renderState();
    overlay.hidden = false;
    if (wasHidden) {
      onVisibilityChange?.(true);
      requestAnimationFrame(() => {
        if (!reconnect.hidden) reconnect.focus({ preventScroll: true });
        else overlay.focus({ preventScroll: true });
      });
    }
    if ((presentation.displayCountdown && !presentation.permanent) || presentation.isAntiflood) {
      clock = setInterval(renderState, 250);
    }
  }

  return {
    open,
    close: () => finish(),
  };
}
