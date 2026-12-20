import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { dialFileTransfer, type FileDownloadInfo } from "@honeybbq/teamspeak-client";
import type { ChannelDownloadTransferStatus } from "./protocol.js";
import type { ChannelTransferBandwidth } from "./transfer-bandwidth.js";

const PATH = "/api/channel-file/";
const TICKET_TTL_MS = 20_000;
const PROGRESS_INTERVAL_MS = 100;
const MAX_TICKETS = 256;
const MAX_TRANSFERS = 32;

export interface ChannelDownload {
  requestId: number;
  host: string;
  name: string;
  info: FileDownloadInfo;
  offset?: number;
  online(): boolean;
  reportTransfer(status: ChannelDownloadTransferStatus, loaded: number, size: number): void;
  registerCancel?(cancel: () => boolean): boolean;
  /** Session-scoped limits shared by all channel transfers. */
  bandwidth?: ChannelTransferBandwidth;
}

interface DownloadRecord extends ChannelDownload {
  id: string;
  state: "pending" | "active" | "terminal";
  cancelled: boolean;
  loaded: bigint;
  lastProgressAt: number;
  expiry?: ReturnType<typeof setTimeout>;
  abort?: AbortController;
  connection?: Awaited<ReturnType<typeof dialFileTransfer>>;
  response?: ServerResponse;
}

interface DownloadTicket {
  download: DownloadRecord;
  expiresAt: number;
}

export class ChannelDownloads {
  #tickets = new Map<string, DownloadTicket>();
  #active = 0;
  #dial: typeof dialFileTransfer;

  constructor(dial: typeof dialFileTransfer = dialFileTransfer) {
    this.#dial = dial;
  }

  offer(download: ChannelDownload): string {
    const offset = download.offset ?? 0;
    if (!Number.isSafeInteger(offset) || offset < 0 || (offset > 0 && BigInt(offset) >= download.info.size)) {
      throw new RangeError("Invalid TeamSpeak download offset");
    }
    const now = Date.now();
    for (const [id, ticket] of this.#tickets) {
      if (ticket.expiresAt <= now || !ticket.download.online()) {
        this.#tickets.delete(id);
        this.#finish(ticket.download, "error");
      }
    }
    if (this.#tickets.size >= MAX_TICKETS) throw new Error("Too many pending TeamSpeak downloads");
    const id = randomBytes(24).toString("base64url");
    const record: DownloadRecord = {
      ...download,
      id,
      state: "pending",
      cancelled: false,
      loaded: BigInt(offset),
      lastProgressAt: 0,
    };
    this.#tickets.set(id, { download: record, expiresAt: now + TICKET_TTL_MS });
    try {
      if (download.registerCancel && !download.registerCancel(() => this.#cancel(record))) {
        this.#tickets.delete(id);
        throw new Error("Channel download is no longer available");
      }
    } catch (error) {
      this.#tickets.delete(id);
      throw error;
    }
    record.expiry = setTimeout(() => {
      if (this.#tickets.delete(id)) this.#finish(record, "error");
    }, TICKET_TTL_MS).unref();
    return PATH + id;
  }

  #report(record: DownloadRecord, status: ChannelDownloadTransferStatus, force = false): void {
    if (record.state === "terminal" && status === "running") return;
    const now = Date.now();
    if (!force && status === "running" && now - record.lastProgressAt < PROGRESS_INTERVAL_MS) return;
    record.lastProgressAt = now;
    try {
      record.reportTransfer(status, Number(record.loaded), Number(record.info.size));
    } catch {
      // Download progress must not interrupt the file transfer.
    }
  }

  #finish(record: DownloadRecord, status: "done" | "error" | "cancelled"): void {
    if (record.state === "terminal") return;
    record.state = "terminal";
    clearTimeout(record.expiry);
    if (record.online()) this.#report(record, status, true);
  }

  #cancel(record: DownloadRecord): boolean {
    if (record.state === "terminal") return false;
    record.cancelled = true;
    if (record.state === "pending") this.#tickets.delete(record.id);
    this.#finish(record, "cancelled");
    record.abort?.abort(new Error("Transfer cancelled"));
    record.connection?.destroy();
    record.response?.destroy();
    return true;
  }

  async serve(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const pathname = (req.url ?? "").split("?", 1)[0]!;
    if (!pathname.startsWith(PATH)) return false;
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET", "Cache-Control": "no-store" }).end();
      return true;
    }
    if (this.#active >= MAX_TRANSFERS) {
      res.writeHead(503, { "Cache-Control": "no-store" }).end("Try again shortly");
      return true;
    }
    const id = pathname.slice(PATH.length);
    const ticket = this.#tickets.get(id);
    this.#tickets.delete(id);
    if (!ticket || ticket.expiresAt <= Date.now() || !ticket.download.online()) {
      if (ticket) this.#finish(ticket.download, "error");
      res.writeHead(404, { "Cache-Control": "no-store" }).end("Download session expired");
      return true;
    }
    const record = ticket.download;
    const offset = record.offset ?? 0;
    if (offset > 0 && req.headers.range !== "bytes=" + offset + "-") {
      this.#finish(record, "error");
      res.writeHead(416, { "Content-Range": "bytes */" + record.info.size, "Cache-Control": "no-store" }).end();
      return true;
    }
    clearTimeout(record.expiry);
    record.state = "active";
    record.response = res;
    this.#active++;
    const controller = new AbortController();
    record.abort = controller;
    try {
      const { info } = record;
      if (info.size < 0n || !info.fileTransferKey || !Number.isInteger(info.port) ||
          info.port < 1 || info.port > 65_535) throw new Error("Invalid TeamSpeak transfer");
      record.connection = await this.#dial(record.host, info.port, info.fileTransferKey);
      if (res.destroyed || !record.online() || record.cancelled) {
        throw new Error("Transfer cancelled");
      }
      const encodedName = encodeURIComponent(record.name).replace(/['()*]/g, character =>
        "%" + character.charCodeAt(0).toString(16).toUpperCase());
      let remaining = info.size - BigInt(offset);
      res.writeHead(offset > 0 ? 206 : 200, {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment; filename*=UTF-8''" + encodedName,
        "Content-Length": remaining.toString(),
        ...(offset > 0 ? { "Content-Range": "bytes " + offset + "-" + (info.size - 1n) + "/" + info.size } : {}),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      this.#report(record, "running", true);
      const reportProgress = () => this.#report(record, "running");
      const exactLength = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          const deliver = () => {
            if (!record.online() || record.cancelled) {
              done(new Error("Transfer cancelled"));
              return;
            }
            record.loaded += BigInt(chunk.length);
            remaining -= BigInt(chunk.length);
            if (remaining < 0n) done(new Error("Unexpected TeamSpeak download length"));
            else {
              reportProgress();
              done(null, chunk);
            }
          };
          const bandwidth = record.bandwidth;
          if (!bandwidth?.isLimited("download")) deliver();
          else void bandwidth.wait("download", chunk.length, controller.signal).then(deliver, done);
        },
        flush(done) { done(remaining === 0n ? undefined : new Error("Truncated TeamSpeak download")); },
      });
      await pipeline(record.connection, exactLength, res, { signal: controller.signal });
      if (remaining !== 0n || record.loaded !== info.size || !record.online()) {
        throw new Error("TeamSpeak download length was not confirmed");
      }
      this.#finish(record, "done");
    } catch {
      this.#finish(record, "error");
      if (res.headersSent) res.destroy();
      else if (!res.destroyed) res.writeHead(502, { "Cache-Control": "no-store" }).end("TeamSpeak download failed");
    } finally {
      record.abort?.abort();
      record.connection?.destroy();
      record.abort = undefined;
      record.connection = undefined;
      record.response = undefined;
      this.#active--;
    }
    return true;
  }
}
