import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Transform } from "node:stream";
import { finished, pipeline } from "node:stream/promises";
import { dialFileTransfer, type FileUploadInfo } from "@honeybbq/teamspeak-client";
import { classifyChannelFileError, type ChannelFileFailure } from "./channel-files.js";
import type { ChannelTransferBandwidth } from "./transfer-bandwidth.js";

const PREFIX = "/api/channel-upload/";
const TICKET_TTL = 20_000;
const MAX_TICKETS = 256;
const MAX_UPLOADS = 16;
const PROGRESS_INTERVAL_MS = 100;

export interface ChannelUpload {
  host: string;
  size: number;
  offset?: number;
  online(): boolean;
  start(): Promise<FileUploadInfo>;
  verify(): Promise<void>;
  abort(info: FileUploadInfo, preserve?: boolean): Promise<void>;
  registerPause?: (pause: () => boolean) => void;
  paused?: (info: FileUploadInfo) => Promise<number>;
  report?: (status: "running" | "paused" | "done" | "error", loaded: number, error?: ChannelFileFailure) => void;
  /** Session-scoped limits shared by all channel transfers. */
  bandwidth?: ChannelTransferBandwidth;
}

function report(
  upload: ChannelUpload,
  status: "running" | "paused" | "done" | "error",
  loaded: number,
  error?: ChannelFileFailure,
): void {
  try {
    upload.report?.(status, loaded, error);
  } catch {
    // Progress reporting must not change the transfer outcome.
  }
}

function fail(res: ServerResponse, status: number, fileError: ChannelFileFailure): void {
  if (!res.destroyed) {
    res.writeHead(status, {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "Referrer-Policy": "no-referrer",
    }).end(JSON.stringify({ fileError }));
  }
}

export class ChannelUploads {
  #tickets = new Map<string, ChannelUpload>();
  #active = 0;

  offer(upload: ChannelUpload): string {
    for (const [id, ticket] of this.#tickets) {
      if (!ticket.online()) this.#tickets.delete(id);
    }
    if (this.#tickets.size >= MAX_TICKETS) throw new Error("Too many pending TeamSpeak uploads");
    const id = randomBytes(24).toString("base64url");
    this.#tickets.set(id, upload);
    setTimeout(() => this.#tickets.delete(id), TICKET_TTL).unref();
    return PREFIX + id;
  }

  async serve(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const path = (req.url ?? "").split("?", 1)[0]!;
    if (!path.startsWith(PREFIX)) return false;
    if (req.method !== "PUT") {
      res.writeHead(405, { Allow: "PUT", "Cache-Control": "no-store" }).end();
      return true;
    }
    const id = path.slice(PREFIX.length);
    const ticket = this.#tickets.get(id);
    if (!ticket?.online()) {
      this.#tickets.delete(id);
      fail(res, 404, "unavailable");
      return true;
    }
    const offset = ticket.offset ?? 0;
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > ticket.size) {
      fail(res, 400, "invalid");
      return true;
    }
    const remainingLength = ticket.size - offset;
    if (req.headers["content-length"] !== String(remainingLength) || req.headers["transfer-encoding"]) {
      fail(res, 400, "invalid");
      return true;
    }
    if (this.#active >= MAX_UPLOADS) {
      fail(res, 503, "unavailable");
      return true;
    }
    this.#tickets.delete(id);
    this.#active++;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    res.once("close", cancel);
    let info: FileUploadInfo | undefined;
    let connection: Awaited<ReturnType<typeof dialFileTransfer>> | undefined;
    let transferred = false;
    let loaded = offset;
    let pauseRequested = false;
    let acceptingPause = false;
    let preserve = false;
    let nextProgressAt = 0;
    const progress = () => {
      const now = Date.now();
      if (now < nextProgressAt) return;
      nextProgressAt = now + PROGRESS_INTERVAL_MS;
      report(ticket, "running", loaded);
    };
    try {
      if (!ticket.online() || controller.signal.aborted) throw new Error("Upload no longer available");
      info = await ticket.start();
      preserve = info.seekPosition !== BigInt(offset);
      if (preserve || !info.fileTransferKey || !Number.isInteger(info.port) ||
          info.port < 1 || info.port > 65_535) throw new Error("Invalid TeamSpeak upload");
      if (controller.signal.aborted || !ticket.online()) throw new Error("Upload cancelled");

      connection = await dialFileTransfer(ticket.host, info.port, info.fileTransferKey);
      if (controller.signal.aborted || !ticket.online()) {
        throw new Error("Upload cancelled");
      }
      let remaining = remainingLength;
      const exactLength = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          const deliver = () => {
            if (!ticket.online() || controller.signal.aborted || pauseRequested) {
              done(new Error("Upload cancelled"));
              return;
            }
            remaining -= chunk.length;
            if (remaining < 0) done(new Error("Unexpected upload data"));
            else {
              loaded += chunk.length;
              done(null, chunk);
              progress();
            }
          };
          if (!ticket.online() || controller.signal.aborted || pauseRequested) {
            done(new Error("Upload cancelled"));
            return;
          }
          const bandwidth = ticket.bandwidth;
          if (!bandwidth?.isLimited("upload")) deliver();
          else void bandwidth.wait("upload", chunk.length, controller.signal).then(deliver, done);
        },
        flush(done) { done(remaining === 0 ? undefined : new Error("Incomplete upload")); },
      });
      const paused = ticket.paused?.bind(ticket);
      const pause = () => {
        if (!paused || !acceptingPause || pauseRequested || controller.signal.aborted) return false;
        pauseRequested = true;
        controller.abort();
        return true;
      };
      acceptingPause = true;
      ticket.registerPause?.(pause);
      progress();
      // Keep the transfer registered until TS3 processes ftstop on an incomplete upload.
      await pipeline(req, exactLength, connection, { end: false, signal: controller.signal });
      acceptingPause = false;
      if (pauseRequested) throw new Error("Upload paused");
      const written = finished(connection, { readable: false, cleanup: true });
      connection.end();
      await written;
      transferred = true;
      await ticket.verify();
      report(ticket, "done", ticket.size);
      if (!res.destroyed) res.writeHead(204, { "Cache-Control": "no-store" }).end();
    } catch (error) {
      acceptingPause = false;
      const paused = ticket.paused?.bind(ticket);
      let responseError = error;
      let responded = false;
      if (info && pauseRequested && paused) {
        try {
          const pausedSize = await paused(info);
          if (!Number.isSafeInteger(pausedSize) || pausedSize < offset || pausedSize > ticket.size) {
            throw new Error("Invalid paused upload size");
          }
          loaded = pausedSize;
          if (pausedSize === ticket.size) {
            await ticket.verify();
            transferred = true;
            report(ticket, "done", ticket.size);
          } else {
            report(ticket, "paused", pausedSize);
          }
          if (!res.destroyed) res.writeHead(204, { "Cache-Control": "no-store" }).end();
          responded = true;
        } catch (pauseError) {
          responseError = pauseError;
        }
      }
      if (!responded) {
        if (info && !transferred && !pauseRequested) {
          await ticket.abort(info, preserve).catch(() => {});
        }
        const fileError = classifyChannelFileError(responseError);
        report(ticket, "error", loaded, fileError);
        fail(res, fileError === "denied" ? 403 : fileError === "exists" ? 409 : 502, fileError);
      }
    } finally {
      connection?.destroy();
      res.off("close", cancel);
      this.#active--;
    }
    return true;
  }
}
