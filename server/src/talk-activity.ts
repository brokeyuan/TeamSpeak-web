export type TalkActivityMode = "voice" | "whisper";

export interface TalkActivityChange {
  clientId: number;
  uid: string;
  mode: TalkActivityMode | null;
}

interface TalkActivityState {
  uid: string;
  mode: TalkActivityMode;
  timer?: ReturnType<typeof setTimeout>;
}

export const TALK_ACTIVITY_TIMEOUT_MS = 600;

/**
 * Tracks a remote client's active voice stream from decrypted voice packets.
 * Some TS3 servers never emit notifytalkstatuschange, so packet activity is the
 * authoritative source for browser talking/whispering state.
 */
export class TalkActivityTracker {
  #states = new Map<number, TalkActivityState>();
  #timeoutMs: number;
  #onChange: (change: TalkActivityChange) => void;

  constructor(
    onChange: (change: TalkActivityChange) => void,
    timeoutMs = TALK_ACTIVITY_TIMEOUT_MS,
  ) {
    this.#onChange = onChange;
    this.#timeoutMs = timeoutMs;
  }

  frame(clientId: number, uid: string, mode: TalkActivityMode): void {
    const existing = this.#states.get(clientId);
    if (existing?.uid === uid && existing.mode === mode) {
      this.#armTimer(clientId, existing);
      return;
    }
    if (existing?.timer !== undefined) clearTimeout(existing.timer);
    const state: TalkActivityState = { uid, mode };
    this.#states.set(clientId, state);
    this.#armTimer(clientId, state);
    this.#onChange({ clientId, uid, mode });
  }

  end(clientId: number, mode?: TalkActivityMode): void {
    const existing = this.#states.get(clientId);
    if (!existing) return;
    if (mode !== undefined && existing.mode !== mode) return;
    if (existing.timer !== undefined) clearTimeout(existing.timer);
    this.#states.delete(clientId);
    this.#onChange({ clientId, uid: existing.uid, mode: null });
  }

  clear(clientId: number): void {
    this.end(clientId);
  }

  forget(clientId: number): void {
    const existing = this.#states.get(clientId);
    if (!existing) return;
    if (existing.timer !== undefined) clearTimeout(existing.timer);
    this.#states.delete(clientId);
  }

  clearMode(mode: TalkActivityMode): void {
    for (const [clientId, state] of [...this.#states]) {
      if (state.mode === mode) this.end(clientId, mode);
    }
  }

  clearAll(): void {
    for (const state of this.#states.values()) {
      if (state.timer !== undefined) clearTimeout(state.timer);
    }
    this.#states.clear();
  }

  isActive(clientId: number): boolean {
    return this.#states.has(clientId);
  }

  #armTimer(clientId: number, state: TalkActivityState): void {
    if (state.timer !== undefined) clearTimeout(state.timer);
    const timer = setTimeout(() => {
      if (this.#states.get(clientId) !== state) return;
      this.#states.delete(clientId);
      this.#onChange({ clientId, uid: state.uid, mode: null });
    }, this.#timeoutMs);
    timer.unref?.();
    state.timer = timer;
  }
}
