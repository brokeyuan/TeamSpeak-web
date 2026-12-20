const UINT32_HALF = 0x8000_0000;
const OPUS_REORDER_DELAY_MS = 40;
const MAX_REORDER_PACKETS = 8;
const MAX_REORDER_GAP = 8;

function normalizedSequence(sequence) {
  if (!Number.isInteger(sequence) || sequence < 0 || sequence > 0xffffffff) {
    return null;
  }
  return sequence >>> 0;
}

function forwardDelta(sequence, expected) {
  return (sequence - expected) >>> 0;
}

/**
 * Bounded per-stream reordering for sequenced Opus packets. In-order packets
 * pass through immediately; a future packet waits briefly for the missing
 * frame so FEC/PLC runs only after the reorder deadline expires.
 */
export class OpusSequenceReorderBuffer {
  constructor({
    onReady = () => {},
    delayMs = OPUS_REORDER_DELAY_MS,
    maxPendingPackets = MAX_REORDER_PACKETS,
    maxGap = MAX_REORDER_GAP,
    setTimeoutFn = (callback, delay) => globalThis.setTimeout(callback, delay),
    clearTimeoutFn = (timer) => globalThis.clearTimeout(timer),
  } = {}) {
    this.onReady = onReady;
    this.delayMs = delayMs;
    this.maxPendingPackets = maxPendingPackets;
    this.maxGap = maxGap;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.streams = new Map();
  }

  push(streamId, sequence, item) {
    const normalized = normalizedSequence(sequence);
    if (normalized === null) {
      const state = this.streams.get(streamId);
      if (state) state.ended = false;
      this.#flushAndDeliver(streamId, [item]);
      return;
    }

    let state = this.streams.get(streamId);
    if (!state) {
      state = {
        expected: (normalized + 1) >>> 0,
        ended: false,
        pending: new Map(),
        timer: null,
      };
      this.streams.set(streamId, state);
      this.#deliver([item]);
      return;
    }

    const delta = forwardDelta(normalized, state.expected);
    if (delta >= UINT32_HALF) {
      // Duplicate, stale, or a packet that arrived after its deadline.
      return;
    }
    state.ended = false;
    if (delta === 0) {
      const ready = [item];
      state.expected = (normalized + 1) >>> 0;
      this.#drainContiguous(state, ready);
      this.#deliver(ready);
      return;
    }
    if (state.pending.has(normalized)) return;

    if (delta > this.maxGap) {
      const ready = this.#releasePending(state);
      ready.push(item);
      state.expected = (normalized + 1) >>> 0;
      this.#deliver(ready);
      return;
    }
    if (state.pending.size >= this.maxPendingPackets) {
      const ready = this.#releaseEntries(
        state,
        [...state.pending.entries(), [normalized, item]],
      );
      this.#deliver(ready);
      return;
    }

    state.pending.set(normalized, item);
    if (state.timer === null) {
      state.timer = this.setTimeoutFn(
        () => this.#expire(streamId),
        this.delayMs,
      );
    }
  }

  finish(streamId, endSequence) {
    const state = this.streams.get(streamId);
    const normalizedEnd = normalizedSequence(endSequence);
    if (!state) {
      if (normalizedEnd !== null) {
        this.streams.set(streamId, {
          expected: (normalizedEnd + 1) >>> 0,
          ended: true,
          pending: new Map(),
          timer: null,
        });
      }
      return;
    }
    const ready = this.#releasePending(state);
    if (normalizedEnd === null) {
      // The derived clientTalking stop follows the exact binary terminator.
      if (!state.ended) this.streams.delete(streamId);
    } else {
      const delta = forwardDelta(normalizedEnd, state.expected);
      if (delta < UINT32_HALF) {
        state.expected = (normalizedEnd + 1) >>> 0;
        state.ended = true;
      }
    }
    if (ready.length) this.#deliver(ready);
  }

  remove(streamId) {
    const state = this.streams.get(streamId);
    if (!state) return;
    this.#clearTimer(state);
    this.streams.delete(streamId);
  }

  clear() {
    for (const state of this.streams.values()) this.#clearTimer(state);
    this.streams.clear();
  }

  #drainContiguous(state, ready) {
    while (true) {
      const item = state.pending.get(state.expected);
      if (!item) break;
      state.pending.delete(state.expected);
      ready.push(item);
      state.expected = (state.expected + 1) >>> 0;
    }
    if (state.pending.size === 0) this.#clearTimer(state);
  }

  #releasePending(state) {
    if (state.pending.size === 0) {
      this.#clearTimer(state);
      return [];
    }
    return this.#releaseEntries(state, [...state.pending.entries()]);
  }

  #releaseEntries(state, entries) {
    entries.sort(
      ([left], [right]) =>
        forwardDelta(left, state.expected) - forwardDelta(right, state.expected),
    );
    const ready = entries.map(([, item]) => item);
    const lastSequence = entries.at(-1)[0];
    state.expected = (lastSequence + 1) >>> 0;
    state.pending.clear();
    this.#clearTimer(state);
    return ready;
  }

  #expire(streamId) {
    const state = this.streams.get(streamId);
    if (!state) return;
    state.timer = null;
    const ready = this.#releasePending(state);
    if (ready.length > 0) this.#deliver(ready);
  }

  #flushAndDeliver(streamId, items) {
    const state = this.streams.get(streamId);
    const ready = state ? this.#releasePending(state) : [];
    ready.push(...items);
    this.#deliver(ready);
  }

  #clearTimer(state) {
    if (state.timer === null) return;
    this.clearTimeoutFn(state.timer);
    state.timer = null;
  }

  #deliver(items) {
    if (items.length > 0) this.onReady(items);
  }
}
