/**
 * Tracks the voice stream that has actually reached the bridge so stopping a
 * transmission can send one matching end-of-speech marker.
 */
export class VoiceTransmissionState {
  #active = null;
  #sendEndFrame;

  constructor(sendEndFrame) {
    this.#sendEndFrame = typeof sendEndFrame === "function" ? sendEndFrame : null;
  }

  noteFrameSent({ revision, codec, route = 0 }) {
    if (!Number.isSafeInteger(revision) || revision < 0) return false;
    if (codec !== 4 && codec !== 5) return false;
    if (!Number.isInteger(route) || route < 0 || route > 0xffffffff) return false;
    this.#active = Object.freeze({
      revision,
      codec,
      route: route >>> 0,
    });
    return true;
  }

  finish() {
    const active = this.#active;
    if (!active) return false;
    this.#active = null;
    return this.#sendEndFrame?.(active) === true;
  }

  reset() {
    this.#active = null;
  }

  get active() {
    return this.#active;
  }
}
