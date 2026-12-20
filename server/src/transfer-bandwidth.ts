import { performance } from "node:perf_hooks";

export const MIN_CHANNEL_TRANSFER_BPS = 1_048_576;
export const MAX_CHANNEL_TRANSFER_BPS = 26_843_545_600;

export type ChannelTransferDirection = "upload" | "download";

export interface ChannelTransferLimits {
  uploadBps: number;
  downloadBps: number;
}

export function isValidChannelTransferBps(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) &&
    (value === 0 || value >= MIN_CHANNEL_TRANSFER_BPS && value <= MAX_CHANNEL_TRANSFER_BPS);
}

export interface TransferClock {
  now(): number;
  setTimeout(callback: () => void, delayMs: number): NodeJS.Timeout;
  clearTimeout(handle: NodeJS.Timeout): void;
}

const systemClock: TransferClock = {
  now: () => performance.now(),
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: handle => clearTimeout(handle),
};

interface Waiter {
  bytes: number;
  queuedAt: number;
  resolve(): void;
  reject(error: Error): void;
  signal?: AbortSignal;
  onAbort?: () => void;
}

class DirectionPacer {
  #bps: number;
  #clock: TransferClock;
  #queue: Waiter[] = [];
  #timer: NodeJS.Timeout | undefined;
  #lastGrantAt: number | undefined;

  constructor(rate: number, clock: TransferClock) {
    this.#bps = rate;
    this.#clock = clock;
  }

  get limited(): boolean {
    return this.#bps > 0;
  }

  get rate(): number {
    return this.#bps;
  }

  setRate(rate: number): void {
    if (rate === this.#bps) return;
    this.#bps = rate;
    this.#clearTimer();
    if (rate === 0) this.#flush();
    else this.#pump();
  }

  wait(bytes: number, signal?: AbortSignal): Promise<void> {
    if (!this.limited) return Promise.resolve();
    if (signal?.aborted) return Promise.reject(abortError(signal));
    return new Promise<void>((resolve, reject) => {
      const waiter: Waiter = {
        bytes,
        queuedAt: this.#clock.now(),
        resolve,
        reject,
        signal,
      };
      if (signal) {
        waiter.onAbort = () => this.#remove(waiter, abortError(signal));
        signal.addEventListener("abort", waiter.onAbort, { once: true });
      }
      this.#queue.push(waiter);
      this.#pump();
    });
  }

  cancelPending(message = "Channel transfer interrupted"): void {
    this.#clearTimer();
    const waiters = this.#queue.splice(0);
    for (const waiter of waiters) this.#settle(waiter, new Error(message));
  }

  #clearTimer(): void {
    if (!this.#timer) return;
    this.#clock.clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  #detach(waiter: Waiter): void {
    if (waiter.signal && waiter.onAbort) waiter.signal.removeEventListener("abort", waiter.onAbort);
  }

  #settle(waiter: Waiter, error?: Error): void {
    this.#detach(waiter);
    if (error) waiter.reject(error);
    else waiter.resolve();
  }

  #remove(waiter: Waiter, error: Error): void {
    const index = this.#queue.indexOf(waiter);
    if (index < 0) return;
    this.#queue.splice(index, 1);
    this.#settle(waiter, error);
    if (index === 0) this.#clearTimer();
    this.#pump();
  }

  #flush(): void {
    const waiters = this.#queue.splice(0);
    for (const waiter of waiters) this.#settle(waiter);
  }

  #pump(): void {
    if (this.#timer || this.#queue.length === 0) return;
    if (!this.limited) {
      this.#flush();
      return;
    }
    const waiter = this.#queue[0]!;
    const now = this.#clock.now();
    const base = this.#lastGrantAt === undefined
      ? waiter.queuedAt
      : Math.max(waiter.queuedAt, this.#lastGrantAt);
    const dueAt = base + (waiter.bytes / this.#bps) * 1000;
    const delayMs = Math.max(0, Math.ceil(dueAt - now));
    if (delayMs === 0) {
      this.#queue.shift();
      this.#lastGrantAt = dueAt;
      this.#settle(waiter);
      this.#pump();
      return;
    }
    this.#timer = this.#clock.setTimeout(() => {
      this.#timer = undefined;
      this.#pump();
    }, delayMs);
    this.#timer.unref();
  }
}

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new Error("Channel transfer interrupted");
}

/**
 * A session-owned, per-direction byte queue. Concurrent uploads or downloads
 * in the same browser/TeamSpeak session share one cumulative allowance.
 */
export class ChannelTransferBandwidth {
  #upload: DirectionPacer;
  #download: DirectionPacer;

  constructor(limits: ChannelTransferLimits = { uploadBps: 0, downloadBps: 0 }, clock: TransferClock = systemClock) {
    if (!isValidChannelTransferBps(limits.uploadBps) || !isValidChannelTransferBps(limits.downloadBps)) {
      throw new RangeError("Invalid channel transfer limit");
    }
    this.#upload = new DirectionPacer(limits.uploadBps, clock);
    this.#download = new DirectionPacer(limits.downloadBps, clock);
  }

  get limits(): ChannelTransferLimits {
    return {
      uploadBps: this.#upload.rate,
      downloadBps: this.#download.rate,
    };
  }

  isLimited(direction: ChannelTransferDirection): boolean {
    return this.#pacer(direction).limited;
  }

  wait(direction: ChannelTransferDirection, bytes: number, signal?: AbortSignal): Promise<void> {
    return this.#pacer(direction).wait(bytes, signal);
  }

  setLimits(limits: ChannelTransferLimits): void {
    if (!isValidChannelTransferBps(limits.uploadBps) || !isValidChannelTransferBps(limits.downloadBps)) {
      throw new RangeError("Invalid channel transfer limit");
    }
    this.#upload.setRate(limits.uploadBps);
    this.#download.setRate(limits.downloadBps);
  }

  cancelPending(message?: string): void {
    this.#upload.cancelPending(message);
    this.#download.cancelPending(message);
  }

  #pacer(direction: ChannelTransferDirection): DirectionPacer {
    return direction === "upload" ? this.#upload : this.#download;
  }
}
