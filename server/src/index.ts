import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import { serveServerDiscovery } from "./server-discovery.js";
import { Session } from "./session.js";
import { ConnectionQueue } from "./connection-queue.js";
import { parseClientVoiceFrame, shouldDropQueuedVoiceFrame } from "./protocol.js";
import { ChannelDownloads } from "./channel-downloads.js";
import { ChannelUploads } from "./channel-uploads.js";
import { AvatarUploads } from "./avatar-uploads.js";
import { verifyMytsTokenWithNativeClient } from "./myts-verification.js";
import {
  renderNativeAvatarRasterWithClient,
  renderNativeHeaderIconDirectWithClient,
  renderNativeHeadingIconsPatchWithClient,
  renderNativeHighlightCapsWithClient,
  renderNativeMemberStatusPatchWithClient,
  renderNativeNickPatchWithClient,
  renderNativeMutePatchWithClient,
  renderNativeHeaderIconWithClient,
  renderNativeIconWithClient,
  renderNativeScrollbarCapsWithClient,
  renderNativeServerIconRasterWithClient,
  renderNativeSidebarContactsPatchWithClient,
  renderNativeSidebarFooterPatchWithClient,
  renderNativeSidebarHeadingPatchWithClient,
  renderNativeSidebarStripWithClient,
  renderNativeTextWithClient,
  renderNativeTitleDirectWithClient,
} from "./native-text.js";
import {
  DEFAULT_WHISPER_SYNC_MAX_BYTES,
  DEFAULT_WHISPER_SYNC_MAX_FILES,
  WhisperListSync,
  type WhisperListSnapshot,
} from "./whisper-sync.js";

const PORT = Number(process.env["PORT"] ?? 3000);
const HOST = process.env["HOST"] ?? "0.0.0.0";
const SSL_CERT = process.env["SSL_CERT"];
const SSL_KEY = process.env["SSL_KEY"];
const LOCK_SERVER = /^(?:1|true|yes|on)$/i.test(process.env["TSWEB_LOCK_SERVER"]?.trim() ?? "true");
const TEAMSPEAK_ADDRESS = process.env["TSWEB_TEAMSPEAK_ADDRESS"]?.trim() || "127.0.0.1:9987";
const publicHost = process.env["TSWEB_PUBLIC_SERVER_HOST"]?.trim().toLowerCase();
const ALLOW_PRIVATE_TARGETS = /^(?:1|true|yes|on)$/i.test(
  process.env["TSWEB_ALLOW_PRIVATE_TARGETS"]?.trim() ?? "false",
);
const publicGateway = !LOCK_SERVER && (publicHost || !ALLOW_PRIVATE_TARGETS)
  ? { host: publicHost, target: TEAMSPEAK_ADDRESS, allowPrivateTargets: ALLOW_PRIVATE_TARGETS }
  : undefined;
const MYTS_VERIFY_CDP = process.env["TSWEB_MYTS_VERIFY_CDP"]?.trim() || undefined;
const NATIVE_TEXT_CDP = process.env["TSWEB_NATIVE_TEXT_CDP"]?.trim() || undefined;
// Publish an operator-provided Copy URL endpoint only. Never derive it from the bridge target.
const CHANNEL_FILE_LINK_ADDRESS = process.env["TSWEB_CHANNEL_FILE_LINK_ADDRESS"]?.trim() || undefined;
const CHANNEL_FILE_LINK_UID = process.env["TSWEB_CHANNEL_FILE_LINK_UID"]?.trim() || undefined;
const positiveInteger = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};
const whisperListSync = new WhisperListSync(
  process.env["TSWEB_WHISPER_SYNC_DIR"] || join(process.cwd(), ".cache", "whisper-lists", String(PORT)),
  {
    maxFiles: positiveInteger(process.env["TSWEB_WHISPER_SYNC_MAX_FILES"], DEFAULT_WHISPER_SYNC_MAX_FILES),
    maxDirectoryBytes: positiveInteger(
      process.env["TSWEB_WHISPER_SYNC_MAX_BYTES"],
      DEFAULT_WHISPER_SYNC_MAX_BYTES,
    ),
  },
);

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC_DIR = normalize(join(__dirname, "..", "..", "public"));
const channelDownloads = new ChannelDownloads();
const channelUploads = new ChannelUploads();
const avatarUploads = new AvatarUploads();

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".wav": "audio/wav",
  ".wasm": "application/wasm",
};

async function serveStatic(url: string): Promise<{ status: number; body: Buffer; type: string } | null> {
  const pathname = url.split("?")[0]!;
  let rel: string;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (rel.endsWith("/")) rel += "index.html";

  const filePath = normalize(join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR + sep)) return null;

  try {
    const body = await readFile(filePath);
    return { status: 200, body, type: MIME[extname(filePath)] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if ((req.url ?? "").split("?")[0] === "/api/discovery") return serveServerDiscovery(req, res);
  if (await channelDownloads.serve(req, res)) return;
  if (await channelUploads.serve(req, res)) return;
  if (await avatarUploads.serve(req, res)) return;
  if ((req.url ?? "").split("?")[0] === "/api/config") {
    const body = Buffer.from(JSON.stringify({
      serverAddressLocked: LOCK_SERVER,
      defaultServerAddress: publicGateway?.host,
      channelFiles: true,
      channelFileMutations: true,
      channelFileBatchDelete: true,
      serverIcons: true,
      serverPermissions: true,
      serverBans: true,
      serverClientList: true,
      serverTempPasswords: true,
      privilegeKeys: true,
      serverWelcome: true,
      serverSettings: true,
      serverSnapshots: true,
      nativeText: Boolean(NATIVE_TEXT_CDP),
      nativeIcons: Boolean(NATIVE_TEXT_CDP),
      ...(CHANNEL_FILE_LINK_ADDRESS ? {
        channelFileLinkAddress: CHANNEL_FILE_LINK_ADDRESS,
        ...(CHANNEL_FILE_LINK_UID ? { channelFileLinkUid: CHANNEL_FILE_LINK_UID } : {}),
      } : {}),
      channelUploads: true,
      clientAvatars: true,
      channelTransferLimits: true,
      channelDownloadResume: true,
      channelUploadResume: true,
    }));
    res.writeHead(200, {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
      "Content-Length": body.length,
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(body);
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/myts/verify") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!MYTS_VERIFY_CDP) {
      sendJson(501, { error: "native verifier is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 16 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { token?: unknown; tag?: unknown; myTeamSpeakId?: unknown };
    try {
      input = JSON.parse(raw) as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const token = typeof input.token === "string" ? input.token.trim() : "";
    const tag = typeof input.tag === "string" ? input.tag.trim() : "";
    const myTeamSpeakId = typeof input.myTeamSpeakId === "string"
      ? input.myTeamSpeakId.trim()
      : "";
    if (!token || !tag || !myTeamSpeakId) {
      sendJson(400, { error: "token, tag and myTeamSpeakId are required" });
      return;
    }
    try {
      const result = await verifyMytsTokenWithNativeClient(
        MYTS_VERIFY_CDP,
        { token, tag, myTeamSpeakId },
      );
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native verification failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/text") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native text renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: {
      text?: unknown;
      domText?: unknown;
      color?: unknown;
      weight?: unknown;
      fontSize?: unknown;
      background?: unknown;
      cardWidth?: unknown;
      textLeft?: unknown;
      height?: unknown;
    };
    try {
      input = JSON.parse(raw) as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const text = typeof input.text === "string"
      ? input.text.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200)
      : "";
    if (!text.trim()) {
      sendJson(400, { error: "text is required" });
      return;
    }
    try {
      const result = await renderNativeTextWithClient(NATIVE_TEXT_CDP, {
        text,
        domText: input.domText === true,
        color: typeof input.color === "string" ? input.color.slice(0, 64) : undefined,
        weight: Number(input.weight),
        fontSize: Number(input.fontSize),
        background: typeof input.background === "string" ? input.background.slice(0, 400) : undefined,
        cardWidth: Number(input.cardWidth),
        textLeft: Number(input.textLeft),
        height: Number(input.height),
      });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native text render failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/icon") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native icon renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { image?: unknown; size?: unknown; background?: unknown; fit?: unknown };
    try {
      input = JSON.parse(raw) as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const image = typeof input.image === "string" ? input.image : "";
    const size = Number(input.size);
    if (!image.startsWith("data:image/") || !Number.isFinite(size) || size < 1 || size > 64) {
      sendJson(400, { error: "image and size are required" });
      return;
    }
    try {
      const result = await renderNativeIconWithClient(NATIVE_TEXT_CDP, {
        image,
        size,
        background: typeof input.background === "string" ? input.background.slice(0, 64) : undefined,
        fit: input.fit === "image" ? "image" : undefined,
      });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native icon render failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/header-icon") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native header icon renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { image?: unknown; size?: unknown };
    try {
      input = JSON.parse(raw) as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const image = typeof input.image === "string" ? input.image : "";
    const size = Number(input.size);
    if (!image.startsWith("data:image/") || !Number.isFinite(size) || size < 1 || size > 128) {
      sendJson(400, { error: "image and size are required" });
      return;
    }
    try {
      const result = await renderNativeHeaderIconWithClient(NATIVE_TEXT_CDP, { image, size });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native header icon render failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/header-icon-native") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native header icon renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { iconId?: unknown };
    try {
      input = JSON.parse(raw || "{}") as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const iconId = Number(input.iconId);
    if (!Number.isInteger(iconId) || iconId <= 0) {
      sendJson(400, { error: "iconId is required" });
      return;
    }
    try {
      const result = await renderNativeHeaderIconDirectWithClient(NATIVE_TEXT_CDP, { iconId });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native header icon capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/title-direct") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native title renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { text?: unknown; color?: unknown };
    try {
      input = JSON.parse(raw || "{}") as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const text = typeof input.text === "string"
      ? input.text.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 120)
      : "";
    if (!text.trim()) {
      sendJson(400, { error: "text is required" });
      return;
    }
    try {
      const result = await renderNativeTitleDirectWithClient(NATIVE_TEXT_CDP, {
        text,
        color: typeof input.color === "string" ? input.color.slice(0, 64) : undefined,
      });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native title capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/scrollbar-caps") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native scrollbar renderer is not configured" });
      return;
    }
    try {
      const result = await renderNativeScrollbarCapsWithClient(NATIVE_TEXT_CDP);
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native scrollbar capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/highlight-caps") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native highlight renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { name?: unknown };
    try {
      input = JSON.parse(raw || "{}") as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const name = typeof input.name === "string"
      ? input.name.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 120)
      : "";
    if (!name.trim()) {
      sendJson(400, { error: "name is required" });
      return;
    }
    try {
      const result = await renderNativeHighlightCapsWithClient(NATIVE_TEXT_CDP, { name });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native highlight capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/nick-patch") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native nickname renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { name?: unknown };
    try {
      input = JSON.parse(raw || "{}") as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const name = typeof input.name === "string" ? input.name.slice(0, 120) : "";
    if (!name.trim()) {
      sendJson(400, { error: "name is required" });
      return;
    }
    try {
      const result = await renderNativeNickPatchWithClient(NATIVE_TEXT_CDP, { name });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native nickname capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/mute-patch") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native mute renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { name?: unknown };
    try {
      input = JSON.parse(raw || "{}") as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const name = typeof input.name === "string" ? input.name.slice(0, 120) : "";
    if (!name.trim()) {
      sendJson(400, { error: "name is required" });
      return;
    }
    try {
      const result = await renderNativeMutePatchWithClient(NATIVE_TEXT_CDP, { name });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native mute capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/heading-icons-patch") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native heading icons renderer is not configured" });
      return;
    }
    try {
      const result = await renderNativeHeadingIconsPatchWithClient(NATIVE_TEXT_CDP);
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native heading icons capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/sidebar-strip") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native sidebar renderer is not configured" });
      return;
    }
    try {
      const result = await renderNativeSidebarStripWithClient(NATIVE_TEXT_CDP);
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native sidebar capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/member-status-patch") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native member status renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { name?: unknown };
    try {
      input = JSON.parse(raw || "{}") as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const name = typeof input.name === "string"
      ? input.name.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 120)
      : "";
    if (!name.trim()) {
      sendJson(400, { error: "name is required" });
      return;
    }
    try {
      const result = await renderNativeMemberStatusPatchWithClient(NATIVE_TEXT_CDP, { name });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native member status capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/avatar-raster") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native avatar renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { name?: unknown };
    try {
      input = JSON.parse(raw || "{}") as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const name = typeof input.name === "string"
      ? input.name.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 120)
      : "";
    if (!name.trim()) {
      sendJson(400, { error: "name is required" });
      return;
    }
    try {
      const result = await renderNativeAvatarRasterWithClient(NATIVE_TEXT_CDP, { name });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native avatar capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/server-icon-raster") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native server icon renderer is not configured" });
      return;
    }
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8 * 1024) {
        sendJson(413, { error: "request body too large" });
        return;
      }
    }
    let input: { name?: unknown };
    try {
      input = JSON.parse(raw || "{}") as typeof input;
    } catch {
      sendJson(400, { error: "invalid JSON" });
      return;
    }
    const name = typeof input.name === "string"
      ? input.name.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 120)
      : "";
    if (!name.trim()) {
      sendJson(400, { error: "name is required" });
      return;
    }
    try {
      const result = await renderNativeServerIconRasterWithClient(NATIVE_TEXT_CDP, { name });
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native server icon capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/sidebar-heading-patch") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native sidebar heading renderer is not configured" });
      return;
    }
    try {
      const result = await renderNativeSidebarHeadingPatchWithClient(NATIVE_TEXT_CDP);
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native sidebar heading capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/sidebar-footer-patch") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native sidebar footer renderer is not configured" });
      return;
    }
    try {
      const result = await renderNativeSidebarFooterPatchWithClient(NATIVE_TEXT_CDP);
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native sidebar footer capture failed",
      });
    }
    return;
  }
  if ((req.url ?? "").split("?")[0] === "/api/native/sidebar-contacts-patch") {
    const sendJson = (status: number, value: unknown) => {
      const body = Buffer.from(JSON.stringify(value));
      res.writeHead(status, {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Length": body.length,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(body);
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }
    if (req.method !== "POST") {
      sendJson(405, { error: "method not allowed" });
      return;
    }
    if (!NATIVE_TEXT_CDP) {
      sendJson(501, { error: "native sidebar contacts renderer is not configured" });
      return;
    }
    try {
      const result = await renderNativeSidebarContactsPatchWithClient(NATIVE_TEXT_CDP);
      sendJson(200, result);
    } catch (error) {
      sendJson(502, {
        error: error instanceof Error ? error.message : "native sidebar contacts capture failed",
      });
    }
    return;
  }
  const served = await serveStatic(req.url ?? "/");
  if (served) {
    res.writeHead(served.status, { "Content-Type": served.type });
    res.end(served.body);
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not found");
}

const server =
  SSL_CERT && SSL_KEY
    ? createHttpsServer({ cert: readFileSync(SSL_CERT), key: readFileSync(SSL_KEY) }, handler)
    : createHttpServer(handler);

const connectionQueue = LOCK_SERVER || publicGateway ? new ConnectionQueue() : undefined;
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 65 * 1024 * 1024,
  perMessageDeflate: false,
});

server.on("upgrade", (req, socket, head) => {
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req);
  });
});

wss.on("connection", (ws: WebSocket) => {
  let whisperSync: ReturnType<WhisperListSync["connect"]> | undefined;
  let whisperSyncScope = "";
  let whisperSyncUid = "";
  let whisperPromotion = Promise.resolve();
  let closed = false;
  const sendSync = (message: { type: string; requestId?: number; snapshot?: WhisperListSnapshot; conflict?: boolean; error?: string }) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
  };
  const closeSync = () => {
    whisperSync?.close();
    whisperSync = undefined;
  };
  const openSync = (scope: string, uid: string) => {
    closeSync();
    whisperSyncScope = scope;
    whisperSyncUid = uid;
    whisperSync = whisperListSync.connect(scope, uid,
      snapshot => sendSync({ type: "whisperListsChanged", snapshot }));
  };
  const promoteSync = async (message: {
    type: "serverInfo";
    info: { uid: string };
    whisperScope?: string;
    whisperListsSync?: boolean;
  }) => {
    const nextScope = message.info.uid;
    const current = whisperSync;
    const uid = whisperSyncUid;
    const fromScope = whisperSyncScope;
    if (!current || !uid || !nextScope || fromScope === nextScope) {
      ws.send(JSON.stringify(message));
      return;
    }
    try {
      await whisperListSync.migrate(fromScope, nextScope, uid);
    } catch (error) {
      console.warn("[whisper-sync] Could not migrate address-scoped lists", error);
      if (!closed && ws.readyState === ws.OPEN && whisperSync === current) {
        ws.send(JSON.stringify({ ...message, whisperScope: fromScope, whisperListsSync: true }));
      }
      return;
    }
    if (closed || ws.readyState !== ws.OPEN || whisperSync !== current) return;
    openSync(nextScope, uid);
    ws.send(JSON.stringify({ ...message, whisperScope: nextScope, whisperListsSync: true }));
  };
  const session = new Session(
    {
      sendJson: (message) => {
        if (ws.readyState !== ws.OPEN) return;
        if (message.type === "connected" && message.whisperScope) {
          openSync(message.whisperScope, message.uid);
          ws.send(JSON.stringify({ ...message, whisperListsSync: true }));
        } else if (message.type === "serverInfo" && whisperSync && whisperSyncUid) {
          whisperPromotion = whisperPromotion
            .then(() => promoteSync(message))
            .catch(error => {
              console.warn("[whisper-sync] Could not promote the server identity", error);
            });
        } else {
          if (message.type === "disconnected") closeSync();
          ws.send(JSON.stringify(message));
        }
      },
      sendBinary: (data) => {
        if (ws.readyState !== ws.OPEN) return;
        if (shouldDropQueuedVoiceFrame(data, ws.bufferedAmount)) return;
        ws.send(data, { binary: true });
      },
      close: () => ws.close(),
      offerChannelDownload: (download) => channelDownloads.offer(download),
      offerChannelUpload: (upload) => channelUploads.offer(upload),
      offerAvatarUpload: (upload) => avatarUploads.offer(upload),
    },
    LOCK_SERVER ? TEAMSPEAK_ADDRESS : undefined,
    connectionQueue,
    publicGateway,
  );

  ws.on("message", (data, isBinary) => {
    if (isBinary) {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      const frame = parseClientVoiceFrame(buf);
      if (frame?.kind === "voice") {
        session.handleMicOpus(frame.opus, frame.codec);
      } else if (frame?.kind === "whisper") {
        session.handleWhisperOpus(frame.route, frame.opus, frame.codec);
      }
      return;
    }
    let msg: unknown;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }
    if (msg && typeof msg === "object" && "type" in msg &&
        (msg.type === "readWhisperLists" || msg.type === "writeWhisperLists")) {
      const sync = whisperSync;
      const request = msg as { type: string; requestId?: number; revision?: number; lists?: unknown };
      if (!Number.isSafeInteger(request.requestId)) return;
      const reply = { type: "whisperListsResult", requestId: request.requestId };
      if (!sync) {
        sendSync({ ...reply, error: "Connect to TeamSpeak to synchronize whisper lists" });
        return;
      }
      const work = request.type === "readWhisperLists"
        ? sync.read().then(snapshot => ({ snapshot }))
        : sync.write(request.revision, request.lists);
      void work.then(result => {
        if (sync === whisperSync) sendSync({ ...reply, ...result });
      }, () => {
        if (sync === whisperSync) sendSync({ ...reply, error: "Whisper lists could not be synchronized" });
      });
      return;
    }
    void session.handleMessage(msg as Parameters<Session["handleMessage"]>[0]);
  });

  const close = () => {
    closed = true;
    closeSync();
    whisperSyncScope = "";
    whisperSyncUid = "";
    session.close();
  };
  ws.on("close", close);
  ws.on("error", close);
});

server.listen(PORT, HOST, () => {
  const scheme = SSL_CERT && SSL_KEY ? "https" : "http";
  console.log(`TeamSpeak Web bridge listening on ${scheme}://${HOST}:${PORT}`);
  if (LOCK_SERVER) console.log(`[config] TeamSpeak server is locked to ${TEAMSPEAK_ADDRESS}`);
});
