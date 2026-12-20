/** Opus encoding/decoding hosted in a dedicated worker to keep the UI and
 * AudioWorklet message loop responsive when several clients talk at once. */
import {
  normalizeOpusResilience,
  opusPacketChannels,
} from "./opus-settings-model.js";
import { OpusSequenceReorderBuffer } from "./opus-reorder-buffer.js";

export class BrowserOpusCodec {
  constructor({ onEncoded, onDecoded, onError, onFatal, onLoss, reorderOptions } = {}) {
    this.onEncoded = onEncoded;
    this.onDecoded = onDecoded;
    this.onError = onError;
    this.onFatal = onFatal;
    this.onLoss = onLoss;
    this.worker = null;
    this.ready = false;
    this._initPromise = null;
    this._cancelInit = null;
    this._resilience = null;
    this._decoderTokens = new Map();
    this._decoderPlaybackIds = new Map();
    this._nextDecoderToken = 1;
    this._decodeQueue = [];
    this._decodeFlushScheduled = false;
    this._reorderBuffer = new OpusSequenceReorderBuffer({
      ...reorderOptions,
      onReady: (items) => this.#queueDecodeItems(items),
    });
  }

  async init() {
    if (this.ready) return true;
    if (this._initPromise) return this._initPromise;
    if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") {
      throw new Error("This browser does not support the audio worker required for Opus.");
    }

    const worker = new Worker("/js/opus-worker.js", { type: "module", name: "ts-opus" });
    this.worker = worker;
    const startup = new Promise((resolve, reject) => {
      const timer = setTimeout(() => fail(new Error("Opus worker startup timed out.")), 12_000);
      this._cancelInit = (error) => {
        clearTimeout(timer);
        reject(error);
      };
      const fail = (error) => {
        if (this.worker !== worker) return;
        const wasReady = this.ready;
        this.#stopWorker(error);
        if (wasReady) {
          if (this.onFatal) this.onFatal(error);
          else this.#report(error);
        }
      };

      worker.onerror = (event) => fail(new Error(event.message || "Opus worker failed."));
      worker.onmessageerror = () => fail(new Error("Invalid Opus worker message."));
      worker.onmessage = (event) => {
        if (this.worker !== worker) return;
        const message = event.data;
        if (message?.type === "ready") {
          clearTimeout(timer);
          this._cancelInit = null;
          this.ready = true;
          if (this._resilience) {
            worker.postMessage({
              type: "setResilience",
              resilience: this._resilience,
            });
          }
          resolve(true);
        } else if (message?.type === "encoded") {
          this.onEncoded(new Uint8Array(message.packet), message.route, message.codec);
        } else if (message?.type === "decoded-batch") {
          for (const decoded of message.items) {
            if (this._decoderTokens.get(decoded.streamId) !== decoded.token) continue;
            const playbackStreamId =
              this._decoderPlaybackIds.get(decoded.streamId) ?? decoded.streamId;
            const channels = decoded.channels === 2 ? 2 : 1;
            this.onDecoded(
              playbackStreamId,
              new Float32Array(decoded.samples),
              channels,
            );
          }
        } else if (message?.type === "voice-loss") {
          for (const loss of message.items ?? []) {
            if (this._decoderTokens.get(loss.streamId) !== loss.token) continue;
            const playbackStreamId =
              this._decoderPlaybackIds.get(loss.streamId) ?? loss.streamId;
            const { token: _token, streamId: _streamId, ...lossEvent } = loss;
            this.onLoss?.({ ...lossEvent, streamId: playbackStreamId });
          }
        } else if (message?.type === "fatal" || (message?.type === "error" && !this.ready)) {
          fail(new Error(message.message || "Opus worker failed."));
        } else if (message?.type === "error") {
          this.#report(new Error(message.message || "Opus worker error."));
        }
      };
    });
    this._initPromise = startup;
    try {
      worker.postMessage({ type: "init" });
    } catch (error) {
      this.#stopWorker(error);
    }
    return startup;
  }

  encode(samples, route, profile) {
    if (!this.ready || !this.worker || !samples?.length) return;
    this.worker.postMessage({ type: "encode", samples, route, profile }, [samples.buffer]);
  }

  setResilience(resilience) {
    this._resilience = normalizeOpusResilience(resilience);
    if (this.ready && this.worker) {
      this.worker.postMessage({
        type: "setResilience",
        resilience: this._resilience,
      });
    }
  }

  decode(streamId, packet, sequence, playbackStreamId = streamId) {
    if (!this.ready || !this.worker || packet.length <= 1) return;
    let token = this._decoderTokens.get(streamId);
    if (!token) {
      token = this._nextDecoderToken++;
      this._decoderTokens.set(streamId, token);
    }
    this._decoderPlaybackIds.set(streamId, playbackStreamId);
    const item = {
      streamId,
      token,
      packet,
      channels: opusPacketChannels(packet),
    };
    const normalizedSequence =
      Number.isInteger(sequence) && sequence >= 0 && sequence <= 0xffffffff
        ? sequence >>> 0
        : null;
    if (normalizedSequence !== null) item.sequence = normalizedSequence;
    this._reorderBuffer.push(streamId, normalizedSequence, item);
  }

  finishSpeech(streamId, endSequence) {
    if (!this._decoderTokens.has(streamId)) return;
    const normalizedEndSequence =
      Number.isInteger(endSequence) &&
      endSequence >= 0 &&
      endSequence <= 0xffffffff
        ? endSequence >>> 0
        : null;
    // Flush the tail first and leave its token valid for in-flight samples.
    this._reorderBuffer.finish(streamId, normalizedEndSequence);
    this.#flushDecodeQueue();
    const message = { type: "finish", streamId };
    if (normalizedEndSequence !== null) message.endSequence = normalizedEndSequence;
    this.worker?.postMessage(message);
  }

  removeDecoder(streamId) {
    this._reorderBuffer.remove(streamId);
    this._decoderTokens.delete(streamId);
    this._decoderPlaybackIds.delete(streamId);
    this._decodeQueue = this._decodeQueue.filter(item => item.streamId !== streamId);
    this.worker?.postMessage({ type: "remove", streamId });
  }

  resetDecoders() {
    this._reorderBuffer.clear();
    this._decoderTokens.clear();
    this._decoderPlaybackIds.clear();
    this._decodeQueue.length = 0;
    this.worker?.postMessage({ type: "reset" });
  }

  close() {
    this.#stopWorker(new Error("Opus worker closed."));
    this._resilience = null;
  }

  #stopWorker(error) {
    this._cancelInit?.(error);
    this._cancelInit = null;
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this._initPromise = null;
    this.resetDecoders();
  }

  #queueDecodeItems(items) {
    if (!this.ready || !this.worker) return;
    for (const item of items) {
      if (this._decoderTokens.get(item.streamId) !== item.token) continue;
      this._decodeQueue.push(item);
    }
    if (this._decodeQueue.length === 0 || this._decodeFlushScheduled) return;
    this._decodeFlushScheduled = true;
    queueMicrotask(() => this.#flushDecodeQueue());
  }

  #flushDecodeQueue() {
    this._decodeFlushScheduled = false;
    if (!this.ready || !this.worker || this._decodeQueue.length === 0) return;
    const items = this._decodeQueue;
    this._decodeQueue = [];
    this.worker.postMessage({ type: "decode-batch", items }, items.map((item) => item.packet.buffer));
  }

  #report(error) {
    this.onError?.(error instanceof Error ? error : new Error(String(error)));
  }
}
