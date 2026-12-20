// Browsers using a locked gateway share one source address at the voice server.
// Pace new handshakes only. Established calls and their commands bypass this queue.
const BURST = 3;
const REFILL_MS = 10_500;
const MAX_WAITING = 32;

export class ConnectionQueue {
  #available = BURST;
  #waiting = new Map<() => void, (position: number) => void>();

  async wait(signal: AbortSignal, reportPosition: (position: number) => void): Promise<void> {
    if (signal.aborted) return;
    if (this.#available > 0) {
      if (this.#available === BURST) this.#scheduleRefill();
      this.#available--;
      return;
    }
    if (this.#waiting.size >= MAX_WAITING) {
      throw new Error("Too many people are connecting. Please try again shortly.");
    }
    await new Promise<void>(resolve => {
      const finish = () => {
        this.#waiting.delete(finish);
        signal.removeEventListener("abort", finish);
        if (!signal.aborted) reportPosition(0);
        resolve();
        let position = 0;
        for (const report of this.#waiting.values()) report(++position);
      };
      let position = this.#waiting.size + 1;
      this.#waiting.set(finish, next => {
        if (next === position) return;
        position = next;
        reportPosition(next);
      });
      signal.addEventListener("abort", finish, { once: true });
      reportPosition(position);
    });
  }

  #scheduleRefill(): void {
    setTimeout(() => {
      const next = this.#waiting.keys().next().value;
      if (next) next();
      else this.#available++;
      if (this.#available < BURST) this.#scheduleRefill();
    }, REFILL_MS).unref();
  }
}
