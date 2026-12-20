import { ConnectionInfoTrendHistory, connectionLanguageKey, renderConnectionInfo } from "./connection-info.js";

export const CONNECTION_QUALITY = Object.freeze({
  unavailable: 0,
  great: 1,
  good: 2,
  bad: 3,
  terrible: 4,
});

export const CONNECTION_STATUS_POLL_MS = Object.freeze({
  background: 2_000,
  detailed: 1_000,
});
export const CONNECTION_STATUS_STALE_AFTER_MS = 2_000;
export const CONNECTION_STATUS_STALE_FAILURES = 2;

export function qualityForPing(raw) {
  if (raw === undefined || raw === null || raw === "") return CONNECTION_QUALITY.unavailable;
  const value = Number(raw);
  if (!Number.isFinite(value)) return CONNECTION_QUALITY.unavailable;
  if (value < 100) return CONNECTION_QUALITY.great;
  if (value < 150) return CONNECTION_QUALITY.good;
  if (value < 200) return CONNECTION_QUALITY.bad;
  return CONNECTION_QUALITY.terrible;
}

export function qualityForPacketLoss(raw) {
  if (raw === undefined || raw === null || raw === "") return CONNECTION_QUALITY.unavailable;
  const value = Number(raw);
  if (!Number.isFinite(value)) return CONNECTION_QUALITY.unavailable;
  if (value <= 0.05) return CONNECTION_QUALITY.great;
  if (value <= 0.1) return CONNECTION_QUALITY.good;
  if (value <= 0.3) return CONNECTION_QUALITY.bad;
  return CONNECTION_QUALITY.terrible;
}

export function connectionQuality(report, connected = true) {
  const stats = connected ? report?.stats : null;
  return {
    ping: qualityForPing(stats?.pingMs),
    packetLoss: qualityForPacketLoss(stats?.packetLossInTotal),
  };
}

/**
 * Keeps the status-button sample running at the native background cadence and
 * switches it to the graph cadence only while the connection popup is open.
 */
export class ConnectionStatusPoller {
  #active = false;
  #detailed = false;
  #target = null;
  #generation = 0;
  #inFlightGeneration = null;
  #timer = null;
  #readSample;
  #onSample;
  #onError;
  #now;
  #setTimeout;
  #clearTimeout;
  #intervals;

  constructor({
    readSample,
    onSample = () => {},
    onError = () => {},
    now = () => performance.now(),
    setTimer = (callback, delay) => setTimeout(callback, delay),
    clearTimer = timer => clearTimeout(timer),
    intervals = CONNECTION_STATUS_POLL_MS,
  }) {
    if (typeof readSample !== "function") throw new TypeError("readSample must be a function");
    this.#readSample = readSample;
    this.#onSample = onSample;
    this.#onError = onError;
    this.#now = now;
    this.#setTimeout = setTimer;
    this.#clearTimeout = clearTimer;
    this.#intervals = intervals;
  }

  get detailed() {
    return this.#detailed;
  }

  connect(target) {
    this.#generation += 1;
    this.#target = target;
    this.#active = true;
    this.#inFlightGeneration = null;
    if (this.#timer !== null) {
      this.#clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#schedule(0);
  }

  setTarget(target) {
    if (this.#target?.id === target?.id && this.#target?.uid === target?.uid) return;
    this.#generation += 1;
    this.#target = target;
    this.#inFlightGeneration = null;
    if (this.#timer !== null) {
      this.#clearTimeout(this.#timer);
      this.#timer = null;
    }
    if (this.#active) this.#schedule(0);
  }

  setDetailed(detailed) {
    const next = detailed === true;
    if (this.#detailed === next) return;
    this.#detailed = next;
    if (this.#active) this.#schedule(0);
  }

  refreshNow() {
    if (this.#active) this.#schedule(0);
  }

  disconnect() {
    this.#generation += 1;
    this.#active = false;
    this.#detailed = false;
    this.#target = null;
    this.#inFlightGeneration = null;
    if (this.#timer !== null) {
      this.#clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  #schedule(delay = null) {
    if (
      !this.#active ||
      !this.#target ||
      this.#inFlightGeneration === this.#generation
    ) return;
    if (this.#timer !== null) this.#clearTimeout(this.#timer);
    const wait = delay ?? (this.#detailed
      ? this.#intervals.detailed
      : this.#intervals.background);
    this.#timer = this.#setTimeout(() => this.#run(), wait);
  }

  #nextIntervalDelay(sampleAt) {
    const interval = this.#detailed
      ? this.#intervals.detailed
      : this.#intervals.background;
    const elapsed = Math.max(0, this.#now() - sampleAt);
    return Math.max(0, Math.ceil(interval - elapsed));
  }

  async #run() {
    this.#timer = null;
    if (
      !this.#active ||
      !this.#target ||
      this.#inFlightGeneration === this.#generation
    ) return;
    const generation = this.#generation;
    this.#inFlightGeneration = generation;
    const target = this.#target;
    const sampleAt = this.#now();
    try {
      const report = await this.#readSample(target, sampleAt);
      if (
        this.#active &&
        generation === this.#generation &&
        this.#target?.id === target.id &&
        this.#target?.uid === target.uid
      ) {
        this.#onSample(report, sampleAt);
      }
    } catch (error) {
      if (
        this.#active &&
        generation === this.#generation &&
        this.#target?.id === target.id &&
        this.#target?.uid === target.uid
      ) {
        this.#onError(error, sampleAt);
      }
    } finally {
      if (this.#inFlightGeneration === generation) this.#inFlightGeneration = null;
      if (generation === this.#generation) {
        this.#schedule(this.#nextIntervalDelay(sampleAt));
      }
    }
  }
}

function setQualityClasses(button, report, connected) {
  const quality = connectionQuality(report, connected);
  button.classList.remove(
    "bar1-quality0", "bar1-quality1", "bar1-quality2", "bar1-quality3", "bar1-quality4",
    "bar2-quality0", "bar2-quality1", "bar2-quality2", "bar2-quality3", "bar2-quality4",
  );
  button.classList.add(`bar1-quality${quality.ping}`, `bar2-quality${quality.packetLoss}`);
}

export function setupConnectionStatus({
  button,
  menu,
  content,
  readSample,
  onSample = () => {},
  language,
  isConnected,
  renderInfo = renderConnectionInfo,
  now = () => performance.now(),
  setTimer = (callback, delay) => setTimeout(callback, delay),
  clearTimer = timer => clearTimeout(timer),
  intervals = CONNECTION_STATUS_POLL_MS,
  staleAfterMs = CONNECTION_STATUS_STALE_AFTER_MS,
  showIdleTimeAsHistory = () => true,
  graphHeight = () => 50,
}) {
  if (!button || !menu || !content) throw new TypeError("Connection status elements are required");
  let report = null;
  let currentTarget = null;
  let open = false;
  let errorNode = null;
  let errorMessage = null;
  let errorRetry = null;
  let warningNode = null;
  let warningMessage = null;
  let warningRetry = null;
  let lastSuccessAt = null;
  let consecutiveFailures = 0;
  const trendHistory = new ConnectionInfoTrendHistory();
  const isChinese = () => connectionLanguageKey(language()) === "zh";

  const requestRetry = retry => {
    if (
      !open ||
      !currentTarget ||
      retry?.getAttribute("aria-busy") === "true"
    ) return;
    retry.setAttribute("aria-busy", "true");
    poller.refreshNow();
  };

  const createRetryButton = documentRef => {
    const retry = documentRef.createElement("button");
    retry.type = "button";
    retry.className = "tsv-button";
    retry.dataset.connectionStatusRetry = "";
    retry.addEventListener("click", () => requestRetry(retry));
    return retry;
  };

  const isStaleAt = time => {
    if (!report || lastSuccessAt === null || consecutiveFailures === 0) return false;
    return consecutiveFailures >= CONNECTION_STATUS_STALE_FAILURES ||
      Math.max(0, time - lastSuccessAt) >= staleAfterMs;
  };

  const clearStatusReferences = () => {
    errorNode = null;
    errorMessage = null;
    errorRetry = null;
    warningNode = null;
    warningMessage = null;
    warningRetry = null;
  };

  const render = (sampleAt, { refreshFailed = false } = {}) => {
    clearStatusReferences();
    renderInfo(content, report, language(), {
      sampleAt,
      trendHistory,
      serverConnection: true,
      showPropertyList: false,
      showIdleTimeAsHistory: showIdleTimeAsHistory(),
      graphHeight: graphHeight(),
    });
    if (!refreshFailed) return;
    const documentRef = content.ownerDocument || globalThis.document;
    warningNode = documentRef.createElement("div");
    warningNode.className = "connection-status-loading connection-status-stale-warning";
    warningNode.setAttribute("role", "status");
    warningMessage = documentRef.createElement("span");
    warningMessage.textContent = isChinese()
      ? "连接信息刷新失败，当前显示最后一次成功读取的数据。"
      : "Unable to refresh connection information. Showing the last successful sample.";
    warningRetry = createRetryButton(documentRef);
    warningRetry.textContent = isChinese() ? "重试" : "Retry";
    warningNode.append(warningMessage, warningRetry);
    content.append(warningNode);
  };

  const renderLoading = () => {
    clearStatusReferences();
    const documentRef = content.ownerDocument || globalThis.document;
    const loading = documentRef.createElement("p");
    loading.className = "connection-status-loading";
    loading.setAttribute("role", "status");
    loading.textContent = isChinese()
      ? "正在读取连接信息…"
      : "Loading connection information…";
    content.replaceChildren(loading);
  };

  const renderError = ({ staleData = false } = {}) => {
    const documentRef = content.ownerDocument || globalThis.document;
    const restoreRetryFocus = Boolean(
      warningRetry &&
      documentRef.activeElement === warningRetry
    );
    warningNode = null;
    warningMessage = null;
    warningRetry = null;
    const errorText = staleData
      ? isChinese()
        ? "连接信息已过期。请重试读取最新数据。"
        : "Connection information is out of date. Retry to load current data."
      : isChinese()
        ? "无法读取连接信息。"
        : "Unable to read connection information.";
    if (!errorNode || errorNode.parentNode !== content) {
      errorNode = documentRef.createElement("div");
      errorNode.className = "connection-status-loading connection-status-error";
      errorNode.setAttribute("role", "alert");

      errorMessage = documentRef.createElement("span");
      errorRetry = createRetryButton(documentRef);
      errorNode.append(errorMessage, errorRetry);
      content.replaceChildren(errorNode);
    }
    if (staleData) errorNode.classList.add("is-stale");
    else errorNode.classList.remove("is-stale");
    errorMessage.textContent = errorText;
    errorRetry.textContent = isChinese() ? "重试" : "Retry";
    errorRetry.setAttribute("aria-busy", "false");
    if (restoreRetryFocus) errorRetry.focus();
  };

  const position = () => {
    if (!open) return;
    const buttonRect = button.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const left = Math.max(10, Math.min(
      window.innerWidth - menuRect.width - 10,
      buttonRect.right - menuRect.width,
    ));
    const top = Math.max(4, buttonRect.top - menuRect.height);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  };

  const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(position) : null;
  const poller = new ConnectionStatusPoller({
    readSample: target => readSample(target),
    onSample: (nextReport, sampleAt) => {
      report = nextReport;
      // Graph spacing uses the request start. Freshness starts when the response arrives.
      lastSuccessAt = now();
      consecutiveFailures = 0;
      trendHistory.record(nextReport, sampleAt, {
        frequency: poller.detailed ? 1 : 0.5,
        fileTransferFrequency: poller.detailed ? 1 : 0.5,
      });
      setQualityClasses(button, report, true);
      onSample(nextReport, sampleAt);
      if (!open || !report) return;
      render(sampleAt);
      position();
    },
    onError: () => {
      consecutiveFailures += 1;
      const staleNow = isStaleAt(now());
      if (!report || staleNow) setQualityClasses(button, null, isConnected());
      else setQualityClasses(button, report, isConnected());
      if (!open) return;
      if (!report) renderError();
      else if (staleNow) renderError({ staleData: true });
      else render(lastSuccessAt, { refreshFailed: true });
      position();
    },
    now,
    setTimer,
    clearTimer,
    intervals,
  });

  const close = (restoreFocus = false) => {
    if (!open) return;
    open = false;
    resizeObserver?.disconnect();
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    poller.setDetailed(false);
    if (restoreFocus) button.focus({ preventScroll: true });
  };

  const openMenu = () => {
    if (!isConnected() || !currentTarget) return;
    open = true;
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    renderLoading();
    const openedAt = now();
    if (report) {
      if (isStaleAt(openedAt)) {
        renderError({ staleData: true });
      } else {
        render(openedAt, { refreshFailed: consecutiveFailures > 0 });
      }
    }
    position();
    resizeObserver?.observe(menu);
    resizeObserver?.observe(button.closest(".channel-footer") || button);
    menu.focus({ preventScroll: true });
    poller.setDetailed(true);
  };

  const toggle = event => {
    event.preventDefault();
    event.stopPropagation();
    if (open) close();
    else openMenu();
  };
  const outside = event => {
    if (open && !menu.contains(event.target) && !button.contains(event.target)) close();
  };
  const keydown = event => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close(true);
    }
  };
  const stopPointerDown = event => event.stopPropagation();

  button.addEventListener("click", toggle);
  menu.addEventListener("pointerdown", stopPointerDown);
  document.addEventListener("pointerdown", outside);
  document.addEventListener("keydown", keydown);
  window.addEventListener("resize", position);

  setQualityClasses(button, null, false);
  return {
    connect(target) {
      close();
      currentTarget = target;
      report = null;
      lastSuccessAt = null;
      consecutiveFailures = 0;
      trendHistory.reset();
      button.disabled = false;
      setQualityClasses(button, null, false);
      button.setAttribute("aria-expanded", "false");
      poller.connect(target);
    },
    disconnect() {
      currentTarget = null;
      report = null;
      lastSuccessAt = null;
      consecutiveFailures = 0;
      close();
      poller.disconnect();
      trendHistory.reset();
      button.disabled = true;
      setQualityClasses(button, null, false);
    },
    setTarget(target) {
      if (currentTarget?.id !== target?.id || currentTarget?.uid !== target?.uid) {
        report = null;
        lastSuccessAt = null;
        consecutiveFailures = 0;
        trendHistory.reset();
        setQualityClasses(button, null, false);
        if (open) {
          renderLoading();
          position();
        }
      }
      currentTarget = target;
      poller.setTarget(target);
    },
    showIdleTimeChanged() {
      if (!open || !report) return;
      const redrawAt = now();
      if (isStaleAt(redrawAt)) {
        renderError({ staleData: true });
      } else {
        render(redrawAt, { refreshFailed: consecutiveFailures > 0 });
      }
    },
    close,
    dispose() {
      close();
      poller.disconnect();
      trendHistory.reset();
      button.removeEventListener("click", toggle);
      menu.removeEventListener("pointerdown", stopPointerDown);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keydown);
      window.removeEventListener("resize", position);
    },
  };
}
