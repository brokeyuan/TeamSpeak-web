import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import { decodePng, encodeRgbaPng, whiteTextToAlphaPng } from "./native-text-png.js";

export interface NativeTextRenderInput {
  text: string;
  domText?: boolean;
  color?: string;
  weight?: number;
  fontSize?: number;
  background?: string;
  cardWidth?: number;
  textLeft?: number;
  height?: number;
}

export interface NativeTextRenderResult {
  image: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
  opaque?: boolean;
  offsetY?: number;
  alphaSource?: "luminance";
  blend?: "multiply" | "alpha";
}

export interface NativeIconRenderInput {
  image: string;
  size: number;
  background?: string;
  fit?: "background" | "image";
}

export interface NativeIconRenderResult {
  image: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
}

export interface NativeHeaderIconRenderInput {
  image: string;
  size: number;
}

export interface NativeHeaderIconRenderResult {
  image: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
}

export interface NativeHeaderIconDirectInput {
  iconId: number;
}

export interface NativeHeaderIconDirectResult {
  image: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
}

export interface NativeTitleDirectInput {
  text: string;
  color?: string;
}

export interface NativeTitleDirectResult {
  image: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
  offsetY: number;
}

export interface NativeScrollbarCapsResult {
  top: string;
  bottom: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
}

export interface NativeAvatarRasterInput {
  name: string;
}

export interface NativeAvatarRasterResult {
  image: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
}

export interface NativeSidebarFooterPatchResult extends NativeAvatarRasterResult {
  footerName?: string;
  avatarOffset?: [number, number, number, number];
  avatarImage?: string;
  avatarWidth?: number;
  avatarHeight?: number;
}

export interface NativeHighlightCapsResult {
  top: string;
  bottom: string;
  topLeft: string;
  left: string;
  width: number;
  height: number;
  topLeftWidth: number;
  topLeftHeight: number;
  leftWidth: number;
  leftHeight: number;
  topOffset: number;
  bottomOffset: number;
  deviceScaleFactor: number;
}

export interface NativeNickPatchResult {
  image: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
}

export interface NativeMutePatchResult {
  image: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
}

interface CdpTarget {
  type?: string;
  url?: string;
  webSocketDebuggerUrl?: string;
  id?: string;
}

interface CdpResponse {
  id?: number;
  error?: { message?: string };
  result?: {
    result?: { value?: unknown };
    data?: string;
    targetId?: string;
  };
}

const TITLE_FONT_FAMILY = [
  "Noto Sans",
  "-apple-system",
  "BlinkMacSystemFont",
  "Segoe UI Variable Fixed",
  "Segoe UI",
  "Roboto",
  "Helvetica",
  "Arial",
  "sans-serif",
].map(font => JSON.stringify(font)).join(",");
const TITLE_FONT_CSS = TITLE_FONT_FAMILY.replace(/\\/g, "\\\\").replace(/"/g, "'");

const NATIVE_TEXT_WEIGHT = process.env["TSWEB_NATIVE_TEXT_WEIGHT"]?.trim() || "450";
const NATIVE_TEXT_X = Number(process.env["TSWEB_NATIVE_TEXT_X"] ?? "0") || 0;

const COLOR_PATTERN = /^(?:#[0-9a-f]{3,8}|rgba?\(\s*[\d.%\s,/]+\))$/i;
const ICON_DATA_PATTERN = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i;

const HEADER_FRAME_FILE = new URL("../../public/images/icons/server_header.svg", import.meta.url);
const HEADER_MASK_FILE = new URL("../../public/images/icons/server_mask.svg", import.meta.url);
let headerAssetsPromise: Promise<{ frame: string; mask: string }> | null = null;

function headerAssets(): Promise<{ frame: string; mask: string }> {
  if (!headerAssetsPromise) {
    headerAssetsPromise = Promise.all([
      readFile(HEADER_FRAME_FILE, "utf8"),
      readFile(HEADER_MASK_FILE, "utf8"),
    ]).then(([frame, mask]) => ({ frame, mask }));
  }
  return headerAssetsPromise;
}

function alphaFrameFromCaptures(
  blackBuffer: Buffer,
  whiteBuffer: Buffer,
  tint?: [number, number, number],
): { image: string; width: number; height: number } {
  const black = decodePng(blackBuffer);
  const white = decodePng(whiteBuffer);
  if (black.width !== white.width || black.height !== white.height) {
    throw new Error("native header icon captures do not match");
  }
  const output = Buffer.alloc(black.width * black.height * 4);
  for (let index = 0; index < output.length; index += 4) {
    const diff = ((white.data[index]! - black.data[index]!) +
      (white.data[index + 1]! - black.data[index + 1]!) +
      (white.data[index + 2]! - black.data[index + 2]!)) / 3;
    const alpha = Math.max(0, Math.min(255, 255 - Math.round(diff)));
    if (alpha === 0) continue;
    if (tint) {
      output[index] = tint[0];
      output[index + 1] = tint[1];
      output[index + 2] = tint[2];
      output[index + 3] = alpha;
      continue;
    }
    const scale = 255 / alpha;
    output[index] = Math.max(0, Math.min(255, Math.round(black.data[index]! * scale)));
    output[index + 1] = Math.max(0, Math.min(255, Math.round(black.data[index + 1]! * scale)));
    output[index + 2] = Math.max(0, Math.min(255, Math.round(black.data[index + 2]! * scale)));
    output[index + 3] = alpha;
  }
  const png = encodeRgbaPng(black.width, black.height, output);
  return {
    image: `data:image/png;base64,${png.toString("base64")}`,
    width: black.width,
    height: black.height,
  };
}
function alphaFrameHasOpaqueBand(image: string): boolean {
  const separator = image.indexOf(",");
  if (separator < 0) return true;
  const png = decodePng(Buffer.from(image.slice(separator + 1), "base64"));
  let run = 0;
  for (let y = 0; y < png.height; y += 1) {
    let solid = 0;
    for (let x = 0; x < png.width; x += 1) {
      if (png.data[(y * png.width + x) * 4 + 3]! >= 250) solid += 1;
    }
    if (solid >= png.width * 0.98) {
      run += 1;
      if (run >= 3) return true;
    } else {
      run = 0;
    }
  }
  return false;
}

const BACKGROUND_PATTERN = /^(?:linear|radial)-gradient\([^;{}]*\)$/i;


async function fontDataUrl(): Promise<string> {
  const fontPath = fileURLToPath(new URL("../../public/fonts/noto-sans.ttf", import.meta.url));
  const bytes = await readFile(fontPath);
  return `data:font/ttf;base64,${bytes.toString("base64")}`;
}

async function pageTarget(cdpBaseUrl: string): Promise<CdpTarget> {
  const response = await fetch(new URL("/json/list", cdpBaseUrl));
  if (!response.ok) throw new Error(`native CDP HTTP ${response.status}`);
  const targets = await response.json() as CdpTarget[];
  const target = targets.find(item =>
    item.type === "page" && item.url?.startsWith("tsui://"));
  if (!target?.webSocketDebuggerUrl) throw new Error("native TeamSpeak page not found");
  return target;
}

class CdpSession {
  private socket: WebSocket;
  private nextId = 1;
  private pending = new Map<number, {
    resolve: (value: CdpResponse["result"]) => void;
    reject: (error: Error) => void;
  }>();

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.on("message", raw => {
      let message: CdpResponse;
      try {
        message = JSON.parse(String(raw)) as CdpResponse;
      } catch {
        return;
      }
      const entry = message.id ? this.pending.get(message.id) : undefined;
      if (!entry) return;
      this.pending.delete(message.id!);
      if (message.error) {
        entry.reject(new Error(message.error.message || "native CDP error"));
        return;
      }
      entry.resolve(message.result);
    });
  }

  static async connect(url: string, timeoutMs: number): Promise<CdpSession> {
    const socket = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("native CDP connect timeout")), timeoutMs);
      socket.once("open", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once("error", error => {
        clearTimeout(timer);
        reject(error);
      });
    });
    return new CdpSession(socket);
  }

  send(method: string, params: Record<string, unknown>, timeoutMs: number): Promise<CdpResponse["result"]> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("native CDP command timeout"));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: value => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: error => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.socket.close();
  }
}

interface IsolatedPage {
  targetId: string;
  session: CdpSession;
}

let isolatedPage: IsolatedPage | null = null;
let isolatedPagePromise: Promise<IsolatedPage> | null = null;

async function createIsolatedPage(cdpBaseUrl: string, timeoutMs: number): Promise<IsolatedPage> {
  const mainTarget = await pageTarget(cdpBaseUrl);
  const mainSession = await CdpSession.connect(mainTarget.webSocketDebuggerUrl!, timeoutMs);
  let targetId = "";
  try {
    const created = await mainSession.send("Target.createTarget", {
      url: "about:blank",
      newWindow: true,
    }, timeoutMs);
    targetId = String(created?.targetId || "");
    if (!targetId) throw new Error("native text target was not created");
  } finally {
    mainSession.close();
  }

  let wsUrl = "";
  for (let attempt = 0; attempt < 50 && !wsUrl; attempt += 1) {
    const response = await fetch(new URL("/json/list", cdpBaseUrl));
    if (response.ok) {
      const targets = await response.json() as CdpTarget[];
      wsUrl = targets.find(item => item.id === targetId)?.webSocketDebuggerUrl || "";
    }
    if (!wsUrl) await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!wsUrl) throw new Error("native text target is unavailable");

  const session = await CdpSession.connect(wsUrl, timeoutMs);
  try {
    const font = await fontDataUrl();
    const setup = await session.send("Runtime.evaluate", {
      expression: `(async () => {
        const face = new FontFace("Noto Sans", "url(" + ${JSON.stringify(font)} + ")", { weight: "normal" });
        await face.load();
        document.fonts.add(face);
        await document.fonts.ready;
        const card = document.createElement("div");
        card.id = "__tsweb_native_text_card";
        card.style.cssText = "position:fixed;left:0;top:0;overflow:hidden;opacity:0.999;background:#fff;";
        const probe = document.createElement("span");
        probe.id = "__tsweb_native_text_probe";
        probe.style.cssText = "position:absolute;left:0;top:0;display:inline-block;white-space:pre;" +
          "font-family:${TITLE_FONT_CSS};font-size:13px;font-weight:450;font-style:normal;" +
          "font-variant:normal;letter-spacing:normal;word-spacing:normal;text-transform:none;" +
          "line-height:normal;text-rendering:optimizeLegibility;color:#000;";
        card.appendChild(probe);
        document.body.appendChild(card);
        return { loaded: document.fonts.check("450 13px 'Noto Sans'") };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as { loaded?: boolean } | undefined;
    if (!value?.loaded) throw new Error("native text font did not load");
    return { targetId, session };
  } catch (error) {
    session.close();
    throw error;
  }
}

async function isolatedPageFor(cdpBaseUrl: string, timeoutMs: number): Promise<IsolatedPage> {
  if (isolatedPage) return isolatedPage;
  if (!isolatedPagePromise) {
    isolatedPagePromise = createIsolatedPage(cdpBaseUrl, timeoutMs)
      .then(page => {
        isolatedPage = page;
        return page;
      })
      .finally(() => {
        isolatedPagePromise = null;
      });
  }
  return isolatedPagePromise;
}

async function closeIsolatedPage(cdpBaseUrl: string, timeoutMs: number): Promise<void> {
  const page = isolatedPage;
  isolatedPage = null;
  if (!page) return;
  page.session.close();
  try {
    const mainTarget = await pageTarget(cdpBaseUrl);
    const mainSession = await CdpSession.connect(mainTarget.webSocketDebuggerUrl!, timeoutMs);
    try {
      await mainSession.send("Target.closeTarget", { targetId: page.targetId }, timeoutMs);
    } finally {
      mainSession.close();
    }
  } catch {
    // The renderer may already be gone.
  }
}

async function renderCardText(
  cdpBaseUrl: string,
  input: NativeTextRenderInput,
  timeoutMs: number,
): Promise<NativeTextRenderResult> {
  const color = input.color || "";
  const background = input.background || "";
  const cardWidth = Number(input.cardWidth);
  const textLeft = Number(input.textLeft);
  const height = Number(input.height);
  if (!COLOR_PATTERN.test(color)) throw new Error("invalid native text colour");
  if (!BACKGROUND_PATTERN.test(background) || background.length > 400) {
    throw new Error("invalid native text background");
  }
  if (!Number.isFinite(cardWidth) || cardWidth < 1 || cardWidth > 4000) {
    throw new Error("invalid native text card width");
  }
  if (!Number.isFinite(textLeft) || textLeft < 0 || textLeft > cardWidth) {
    throw new Error("invalid native text left offset");
  }
  if (!Number.isFinite(height) || height < 1 || height > 100) {
    throw new Error("invalid native text height");
  }

  const page = await isolatedPageFor(cdpBaseUrl, timeoutMs);
  const setup = await page.session.send("Runtime.evaluate", {
    expression: `(async () => {
      const card = document.getElementById("__tsweb_native_text_card");
      const probe = document.getElementById("__tsweb_native_text_probe");
      if (!card || !probe) return { error: "native text surface is missing" };
      const dpr = devicePixelRatio || 1;
      card.style.width = ${JSON.stringify(cardWidth)} + "px";
      card.style.height = (${JSON.stringify(height)} + 1) + "px";
      card.style.background = ${JSON.stringify(background)};
      probe.textContent = ${JSON.stringify(input.text)};
      probe.style.left = ${JSON.stringify(textLeft)} + "px";
      probe.style.color = ${JSON.stringify(color)};
      await new Promise(resolve => setTimeout(resolve, 120));
      const rect = probe.getBoundingClientRect();
      return {
        rect: [rect.x, rect.y, rect.width, rect.height],
        deviceScaleFactor: devicePixelRatio || 1,
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  }, timeoutMs);
  const value = setup?.result?.value as {
    error?: string;
    rect?: [number, number, number, number];
    deviceScaleFactor?: number;
  } | undefined;
  if (!value || value.error || !value.rect) {
    throw new Error(value?.error || "native text surface did not produce a box");
  }
  const rect = value.rect;
  if (!(rect[2] > 0) || !(rect[3] > 0)) throw new Error("native text box is empty");

  const shot = await page.session.send("Page.captureScreenshot", {
    format: "png",
    clip: { x: rect[0], y: rect[1], width: rect[2], height: rect[3], scale: 1 },
    fromSurface: true,
  }, timeoutMs);
  const data = shot?.data;
  if (!data) throw new Error("native text screenshot was empty");
  const deviceScaleFactor = value.deviceScaleFactor || 1;
  return {
    image: `data:image/png;base64,${data}`,
    width: rect[2],
    height: rect[3],
    deviceScaleFactor,
    opaque: true,
    offsetY: 1 / deviceScaleFactor,
  };
}

function compensateMultiplyColor(color: string): string {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(color);
  if (!match) return color;
  const background = [169, 190, 225];
  const channels = [1, 2, 3].map((index) =>
    Math.max(0, Math.min(255, Math.round(Number(match[index]) * 255 / background[index - 1]))));
  return `rgb(${channels.join(", ")})`;
}

function parseColorChannels(color: string): [number, number, number] {
  if (!COLOR_PATTERN.test(color)) throw new Error("invalid native text colour");
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(color);
  if (!match) throw new Error("invalid native text colour");
  return [1, 2, 3].map((index) =>
    Math.max(0, Math.min(255, Math.round(Number(match[index]))))) as [number, number, number];
}

async function renderDomText(
  cdpBaseUrl: string,
  text: string,
  color: string,
  weight: number,
  fontSize: number,
  timeoutMs: number,
): Promise<NativeTextRenderResult> {
  const resolvedWeight = Number.isFinite(weight) && weight >= 100 && weight <= 900
    ? Math.round(weight)
    : 450;
  const resolvedFontSize = Number.isFinite(fontSize) && fontSize >= 8 && fontSize <= 48
    ? fontSize
    : 13;
  const tint = parseColorChannels(color);
  const page = await isolatedPageFor(cdpBaseUrl, timeoutMs);
  const setup = await page.session.send("Runtime.evaluate", {
    expression: `(async () => {
      const card = document.getElementById("__tsweb_native_text_card");
      const probe = document.getElementById("__tsweb_native_text_probe");
      if (!card || !probe) return { error: "native text surface is missing" };
      const iconCard = document.getElementById("__tsweb_native_icon_card");
      if (iconCard) iconCard.style.display = "none";
      card.style.width = "600px";
      card.style.height = "60px";
      card.style.background = "#fff";
      probe.textContent = ${JSON.stringify(text)};
      probe.style.fontWeight = ${resolvedWeight};
      probe.style.fontSize = ${resolvedFontSize} + "px";
      probe.style.left = "0px";
      probe.style.color = "#000";
      await new Promise(resolve => setTimeout(resolve, 120));
      const rect = probe.getBoundingClientRect();
      return {
        rect: [rect.x, rect.y, rect.width, rect.height],
        deviceScaleFactor: devicePixelRatio || 1,
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  }, timeoutMs);
  const value = setup?.result?.value as {
    error?: string;
    rect?: [number, number, number, number];
    deviceScaleFactor?: number;
  } | undefined;
  if (!value || value.error || !value.rect) {
    throw new Error(value?.error || "native text surface did not produce a box");
  }
  const rect = value.rect;
  if (!(rect[2] > 0) || !(rect[3] > 0)) throw new Error("native text box is empty");
  const shot = await page.session.send("Page.captureScreenshot", {
    format: "png",
    clip: { x: rect[0], y: rect[1], width: rect[2], height: rect[3], scale: 1 },
    fromSurface: true,
  }, timeoutMs);
  const data = shot?.data;
  if (!data) throw new Error("native text screenshot was empty");
  const deviceScaleFactor = value.deviceScaleFactor || 1;
  const alpha = whiteTextToAlphaPng(Buffer.from(data, "base64"), tint);
  return {
    image: `data:image/png;base64,${alpha.toString("base64")}`,
    width: rect[2],
    height: rect[3],
    deviceScaleFactor,
    blend: "alpha",
    offsetY: 1 / deviceScaleFactor,
  };
}

let nativeTextQueue: Promise<unknown> = Promise.resolve();

async function renderNativeIconOnce(
  cdpBaseUrl: string,
  input: NativeIconRenderInput,
  timeoutMs: number,
): Promise<NativeIconRenderResult> {
  if (!ICON_DATA_PATTERN.test(input.image) || input.image.length > 2 * 1024 * 1024) {
    throw new Error("invalid native icon image");
  }
  if (!Number.isFinite(input.size) || input.size < 1 || input.size > 64) {
    throw new Error("invalid native icon size");
  }
  const background = input.background || "rgb(201, 217, 229)";
  if (!COLOR_PATTERN.test(background) || background.length > 64) {
    throw new Error("invalid native icon background");
  }
  const page = await isolatedPageFor(cdpBaseUrl, timeoutMs);
  const useImage = input.fit === "image";
  const cssText = "position:fixed;left:0;top:0;" +
    `width:${input.size}px;height:${input.size}px;overflow:hidden;` +
    `background:${background};` +
    (useImage ? "" :
      `background-image:url(${JSON.stringify(input.image)});` +
      "background-size:contain;background-position:center;background-repeat:no-repeat;");
  const setup = await page.session.send("Runtime.evaluate", {
    expression: `(async () => {
      let card = document.getElementById("__tsweb_native_icon_card");
      if (!card) {
        card = document.createElement("div");
        card.id = "__tsweb_native_icon_card";
        document.body.appendChild(card);
      }
      card.style.display = "block";
      card.textContent = "";
      await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = resolve;
        image.onerror = reject;
        image.src = ${JSON.stringify(input.image)};
      });
      card.style.cssText = ${JSON.stringify(cssText)};
      ${useImage ? `{
        const image = document.createElement("img");
        image.src = ${JSON.stringify(input.image)};
        image.style.cssText = "width:100%;height:100%;object-fit:fill;display:block;";
        card.appendChild(image);
        await image.decode();
      }` : ""}
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const rect = card.getBoundingClientRect();
      return {
        rect: [rect.x, rect.y, rect.width, rect.height],
        deviceScaleFactor: devicePixelRatio || 1,
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  }, timeoutMs);
  const value = setup?.result?.value as {
    error?: string;
    rect?: [number, number, number, number];
    deviceScaleFactor?: number;
  } | undefined;
  if (!value || value.error || !value.rect) {
    throw new Error(value?.error || "native icon surface did not produce a box");
  }
  const rect = value.rect;
  if (!(rect[2] > 0) || !(rect[3] > 0)) throw new Error("native icon box is empty");
  const shot = await page.session.send("Page.captureScreenshot", {
    format: "png",
    clip: { x: rect[0], y: rect[1], width: rect[2], height: rect[3], scale: 1 },
    fromSurface: true,
  }, timeoutMs);
  const data = shot?.data;
  if (!data) throw new Error("native icon screenshot was empty");
  await page.session.send("Runtime.evaluate", {
    expression: `(() => {
      const card = document.getElementById("__tsweb_native_icon_card");
      if (card) {
        card.style.display = "none";
        card.style.background = "none";
        card.style.backgroundImage = "none";
      }
    })()`,
  }, timeoutMs).catch(() => undefined);
  return {
    image: `data:image/png;base64,${data}`,
    width: rect[2],
    height: rect[3],
    deviceScaleFactor: value.deviceScaleFactor || 1,
  };
}

export function renderNativeIconWithClient(
  cdpBaseUrl: string,
  input: NativeIconRenderInput,
  timeoutMs = 8_000,
): Promise<NativeIconRenderResult> {
  const run = nativeTextQueue.then(
    () => renderNativeIconOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeIconOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeHeaderIconOnce(
  cdpBaseUrl: string,
  input: NativeHeaderIconRenderInput,
  timeoutMs: number,
): Promise<NativeHeaderIconRenderResult> {
  if (!ICON_DATA_PATTERN.test(input.image) || input.image.length > 2 * 1024 * 1024) {
    throw new Error("invalid native header icon image");
  }
  if (!Number.isFinite(input.size) || input.size < 1 || input.size > 128) {
    throw new Error("invalid native header icon size");
  }
  const assets = await headerAssets();
  const maskSvg = assets.mask.slice(assets.mask.indexOf("<svg"));
  const maskUrl = `data:image/svg+xml;base64,${Buffer.from(maskSvg).toString("base64")}`;
  const imageCss = `position:absolute;inset:0;width:${input.size}px;height:${input.size}px;object-fit:fill;` +
    `-webkit-mask:url('${maskUrl}') 50% 50% no-repeat;` +
    `-webkit-mask-size:${input.size}px ${input.size}px;` +
    `mask:url('${maskUrl}') 50% 50% no-repeat;` +
    `mask-size:${input.size}px ${input.size}px;`;
  const markup = assets.frame +
    `<img id="__tsweb_native_header_image" src="${input.image}" style="${imageCss}" alt="">`;
  const page = await isolatedPageFor(cdpBaseUrl, timeoutMs);
  const setup = await page.session.send("Runtime.evaluate", {
    expression: `(async () => {
      for (const id of ["__tsweb_native_text_card", "__tsweb_native_icon_card"]) {
        const element = document.getElementById(id);
        if (element) element.style.display = "none";
      }
      const previous = document.getElementById("__tsweb_native_header_icon");
      if (previous) previous.remove();
      document.body.style.margin = "0";
      const holder = document.createElement("div");
      holder.id = "__tsweb_native_header_icon";
      holder.style.cssText = "position:fixed;left:0;top:0;" +
        "width:${input.size}px;height:${input.size}px;overflow:visible;";
      holder.innerHTML = ${JSON.stringify(markup)};
      const style = document.createElement("style");
      style.textContent = "#__tsweb_native_header_icon > svg{width:${input.size}px;height:${input.size}px;display:block;}";
      holder.appendChild(style);
      document.body.appendChild(holder);
      const image = holder.querySelector("img");
      await image.decode();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const rect = holder.getBoundingClientRect();
      return {
        rect: [rect.x, rect.y, rect.width, rect.height],
        deviceScaleFactor: devicePixelRatio || 1,
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  }, timeoutMs);
  const value = setup?.result?.value as {
    error?: string;
    rect?: [number, number, number, number];
    deviceScaleFactor?: number;
  } | undefined;
  if (!value || value.error || !value.rect) {
    throw new Error(value?.error || "native header icon surface did not produce a box");
  }
  const rect = value.rect;
  if (!(rect[2] > 0) || !(rect[3] > 0)) throw new Error("native header icon box is empty");
  const capture = async (background: string): Promise<Buffer> => {
    await page.session.send("Runtime.evaluate", {
      expression: `(async () => {
        document.body.style.background = ${JSON.stringify(background)};
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      })()`,
      awaitPromise: true,
    }, timeoutMs);
    const shot = await page.session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x: rect[0], y: rect[1], width: rect[2], height: rect[3], scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native header icon screenshot was empty");
    return Buffer.from(data, "base64");
  };
  try {
    const alpha = alphaFrameFromCaptures(await capture("#000"), await capture("#fff"));
    return {
      image: alpha.image,
      width: rect[2],
      height: rect[3],
      deviceScaleFactor: value.deviceScaleFactor || 1,
    };
  } finally {
    await page.session.send("Runtime.evaluate", {
      expression: `(() => {
        document.getElementById("__tsweb_native_header_icon")?.remove();
        document.body.style.background = "#fff";
      })()`,
    }, timeoutMs).catch(() => undefined);
  }
}

export function renderNativeHeaderIconWithClient(
  cdpBaseUrl: string,
  input: NativeHeaderIconRenderInput,
  timeoutMs = 8_000,
): Promise<NativeHeaderIconRenderResult> {
  const run = nativeTextQueue.then(
    () => renderNativeHeaderIconOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeHeaderIconOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeHeaderIconDirectOnce(
  cdpBaseUrl: string,
  input: NativeHeaderIconDirectInput,
  timeoutMs: number,
): Promise<NativeHeaderIconDirectResult> {
  if (!Number.isInteger(input.iconId) || input.iconId <= 0) {
    throw new Error("invalid native header icon id");
  }
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  let prepared = false;
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const icon = document.querySelector(".tsv-view-banner .tsv-view-image");
        const image = icon?.querySelector("img");
        if (!icon || !image) return { error: "native header icon is missing" };
        if (!image.src.includes("icon_${input.iconId}")) {
          return { error: "native header icon does not match" };
        }
        const rect = icon.getBoundingClientRect();
        const saved = [];
        let element = icon;
        while (element) {
          saved.push({ element, css: element.style.cssText });
          element = element.parentElement;
        }
        const background = document.querySelector(".tsv-view-background");
        window.__tswebHeaderDirectState = {
          saved,
          background: background ? background.style.cssText : "",
          body: document.body.style.cssText,
        };
        for (const entry of saved) {
          entry.element.style.setProperty("background-color", "transparent", "important");
          entry.element.style.setProperty("background-image", "none", "important");
        }
        if (background) background.style.setProperty("visibility", "hidden", "important");
        document.body.style.setProperty("background", "#000", "important");
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native header icon surface did not produce a box");
    }
    const rect = value.rect;
    if (!(rect[2] > 0) || !(rect[3] > 0)) throw new Error("native header icon box is empty");
    prepared = true;
    const capture = async (background: string): Promise<Buffer> => {
      await session.send("Runtime.evaluate", {
        expression: `document.body.style.setProperty("background", ${JSON.stringify(background)}, "important")`,
      }, timeoutMs);
      const shot = await session.send("Page.captureScreenshot", {
        format: "png",
        clip: {
          x: rect[0] - 3,
          y: rect[1] - 3,
          width: rect[2] + 6,
          height: rect[3] + 6,
          scale: 1,
        },
        fromSurface: true,
      }, timeoutMs);
      const data = shot?.data;
      if (!data) throw new Error("native header icon screenshot was empty");
      return Buffer.from(data, "base64");
    };
    const alpha = alphaFrameFromCaptures(await capture("#000"), await capture("#fff"));
    return {
      image: alpha.image,
      width: rect[2] + 6,
      height: rect[3] + 6,
      deviceScaleFactor: value.deviceScaleFactor || 1,
    };
  } finally {
    if (prepared) {
      await session.send("Runtime.evaluate", {
        expression: `(() => {
          const state = window.__tswebHeaderDirectState;
          if (!state) return;
          for (const entry of state.saved) entry.element.style.cssText = entry.css;
          const background = document.querySelector(".tsv-view-background");
          if (background) background.style.cssText = state.background;
          document.body.style.cssText = state.body;
          delete window.__tswebHeaderDirectState;
        })()`,
      }, timeoutMs).catch(() => undefined);
    }
    session.close();
  }
}

export function renderNativeHeaderIconDirectWithClient(
  cdpBaseUrl: string,
  input: NativeHeaderIconDirectInput,
  timeoutMs = 8_000,
): Promise<NativeHeaderIconDirectResult> {
  const run = nativeTextQueue.then(
    () => renderNativeHeaderIconDirectOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeHeaderIconDirectOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeTitleDirectOnce(
  cdpBaseUrl: string,
  input: NativeTitleDirectInput,
  timeoutMs: number,
): Promise<NativeTitleDirectResult> {
  const text = input.text.trim();
  if (!text || text.length > 120) throw new Error("invalid native title text");
  const tint = parseColorChannels(input.color || "rgb(26, 26, 26)");
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  let prepared = false;
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const span = [...document.querySelectorAll(".ts-server-tree-channel-info")]
          .find(element => element.textContent.trim() === ${JSON.stringify(text)});
        if (!span) return { error: "native channel title is missing" };
        const rect = span.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native channel title box is empty" };
        }
        const saved = [];
        let element = span;
        while (element) {
          saved.push({ element, css: element.style.cssText });
          element = element.parentElement;
        }
        const row = span.closest(".vl-row") || span.closest(".ts-server-tree-item-leaf");
        if (row) {
          for (const overlay of row.querySelectorAll(
            ".ts-server-tree-item-background-no-image, .tsv-item-highlight",
          )) {
            saved.push({ element: overlay, css: overlay.style.cssText });
          }
        }
        // A hovered channel can leave a white tooltip inside the clip. Hide all
        // popovers for both captures; otherwise they become opaque frame pixels.
        for (const overlay of document.querySelectorAll(
          ".v-popper, .v-popper__popper, [class*='tooltip'], [role='tooltip']",
        )) {
          saved.push({ element: overlay, css: overlay.style.cssText });
          overlay.style.setProperty("display", "none", "important");
        }
        window.__tswebTitleDirectState = {
          saved,
          body: document.body.style.cssText,
        };
        for (const entry of saved) {
          entry.element.style.setProperty("background-color", "transparent", "important");
          entry.element.style.setProperty("background-image", "none", "important");
        }
        document.body.style.setProperty("background", "#000", "important");
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native channel title surface did not produce a box");
    }
    const rect = value.rect;
    if (!(rect[2] > 0) || !(rect[3] > 0)) throw new Error("native channel title box is empty");
    prepared = true;
    const capture = async (background: string): Promise<Buffer> => {
      await session.send("Runtime.evaluate", {
        expression: `document.body.style.setProperty("background", ${JSON.stringify(background)}, "important")`,
      }, timeoutMs);
      const shot = await session.send("Page.captureScreenshot", {
        format: "png",
        clip: {
          x: rect[0] - 2,
          y: rect[1] - 2,
          width: rect[2] + 4,
          height: rect[3] + 4,
          scale: 1,
        },
        fromSurface: true,
      }, timeoutMs);
      const data = shot?.data;
      if (!data) throw new Error("native channel title screenshot was empty");
      return Buffer.from(data, "base64");
    };
    const alpha = alphaFrameFromCaptures(await capture("#000"), await capture("#fff"), tint);
    if (alphaFrameHasOpaqueBand(alpha.image)) {
      throw new Error("native title direct frame contains an opaque band");
    }
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    return {
      image: alpha.image,
      width: alpha.width / deviceScaleFactor,
      height: alpha.height / deviceScaleFactor,
      deviceScaleFactor,
      offsetY: 0.5 / deviceScaleFactor,
    };
  } finally {
    if (prepared) {
      await session.send("Runtime.evaluate", {
        expression: `(() => {
          const state = window.__tswebTitleDirectState;
          if (!state) return;
          for (const entry of state.saved) entry.element.style.cssText = entry.css;
          document.body.style.cssText = state.body;
          delete window.__tswebTitleDirectState;
        })()`,
      }, timeoutMs).catch(() => undefined);
    }
    session.close();
  }
}

export function renderNativeTitleDirectWithClient(
  cdpBaseUrl: string,
  input: NativeTitleDirectInput,
  timeoutMs = 8_000,
): Promise<NativeTitleDirectResult> {
  const run = nativeTextQueue.then(
    () => renderNativeTitleDirectOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeTitleDirectOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeScrollbarCapsOnce(
  cdpBaseUrl: string,
  timeoutMs: number,
): Promise<NativeScrollbarCapsResult> {
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  try {
    const attempt = async (): Promise<NativeScrollbarCapsResult> => {
      const setup = await session.send("Runtime.evaluate", {
        expression: `(() => {
          const scroller = document.querySelector(".ts-server-tree-scroller");
          if (!scroller) return { error: "native tree scroller is missing" };
          const rect = scroller.getBoundingClientRect();
          const dpr = devicePixelRatio || 1;
          const scrollbarWidth = scroller.offsetWidth - scroller.clientWidth;
          const clientHeight = scroller.clientHeight;
          const scrollHeight = scroller.scrollHeight;
          if (!(scrollbarWidth > 0) || !(clientHeight > 0) || !(scrollHeight > 0)) {
            return { error: "native tree scrollbar is empty" };
          }
          const thumbHeight = clientHeight * clientHeight / scrollHeight;
          const maxScroll = Math.max(1, scrollHeight - clientHeight);
          const thumbTop = (scroller.scrollTop / maxScroll) * (clientHeight - thumbHeight);
          const leftDevice = Math.floor((rect.x + scroller.clientWidth) * dpr);
          const topDevice = Math.floor((rect.y + thumbTop) * dpr);
          const bottomDevice = Math.ceil((rect.y + thumbTop + thumbHeight) * dpr) + 1;
          return {
            left: leftDevice / dpr,
            top: topDevice / dpr,
            bottom: (bottomDevice - 6) / dpr,
            width: (scrollbarWidth * dpr + 2) / dpr,
            height: 6 / dpr,
            deviceScaleFactor: dpr,
          };
        })()`,
        returnByValue: true,
      }, timeoutMs);
      const value = setup?.result?.value as {
        error?: string;
        left?: number;
        top?: number;
        bottom?: number;
        width?: number;
        height?: number;
        deviceScaleFactor?: number;
      } | undefined;
      if (!value || value.error ||
          !(Number(value.width) > 0) || !(Number(value.height) > 0)) {
        throw new Error(value?.error || "native scrollbar caps did not produce a box");
      }
      const capture = async (y: number): Promise<string> => {
        const shot = await session.send("Page.captureScreenshot", {
          format: "png",
          clip: { x: value.left, y, width: value.width, height: value.height, scale: 1 },
          fromSurface: true,
        }, timeoutMs);
        const data = shot?.data;
        if (!data) throw new Error("native scrollbar cap screenshot was empty");
        return `data:image/png;base64,${data}`;
      };
      return {
        top: await capture(value.top!),
        bottom: await capture(value.bottom!),
        width: value.width!,
        height: value.height!,
        deviceScaleFactor: value.deviceScaleFactor || 1,
      };
    };
    for (let index = 0; index < 4; index += 1) {
      const result = await attempt();
      if (scrollbarCapsHaveThumb(result.top) && scrollbarCapsHaveThumb(result.bottom)) {
        return result;
      }
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    throw new Error("native scrollbar caps did not contain the thumb");
  } finally {
    session.close();
  }
}

function scrollbarCapsHaveThumb(image: string): boolean {
  const payload = image.split(",", 2)[1] || "";
  if (!payload) return false;
  const png = decodePng(Buffer.from(payload, "base64"));
  for (let index = 0; index < png.data.length; index += 4) {
    if (Math.abs(png.data[index]! - 179) <= 6 &&
        Math.abs(png.data[index + 1]! - 179) <= 6 &&
        Math.abs(png.data[index + 2]! - 179) <= 6) {
      return true;
    }
  }
  return false;
}

export function renderNativeScrollbarCapsWithClient(
  cdpBaseUrl: string,
  timeoutMs = 8_000,
): Promise<NativeScrollbarCapsResult> {
  const run = nativeTextQueue.then(
    () => renderNativeScrollbarCapsOnce(cdpBaseUrl, timeoutMs),
    () => renderNativeScrollbarCapsOnce(cdpBaseUrl, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeAvatarRasterOnce(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs: number,
): Promise<NativeAvatarRasterResult> {
  const name = input.name.trim();
  if (!name || name.length > 120) throw new Error("invalid native avatar name");
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const row = [...document.querySelectorAll(".ts-server-tree-item-leaf.client")]
          .find(element => [...element.querySelectorAll(".ts-client-nick")]
            .some(nick => nick.textContent.trim() === ${JSON.stringify(name)}));
        const image = row?.querySelector("img.tsv-avatar");
        if (!image) return { error: "native member avatar is missing" };
        const rect = image.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native member avatar is empty" };
        }
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native member avatar did not produce a box");
    }
    const [x, y, width, height] = value.rect;
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x: x - 1 / deviceScaleFactor, y, width, height, scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native member avatar screenshot was empty");
    const buffer = Buffer.from(data, "base64");
    const png = decodePng(buffer);
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
    };
  } finally {
    session.close();
  }
}

export function renderNativeAvatarRasterWithClient(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs = 8_000,
): Promise<NativeAvatarRasterResult> {
  const run = nativeTextQueue.then(
    () => renderNativeAvatarRasterOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeAvatarRasterOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeServerIconRasterOnce(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs: number,
): Promise<NativeAvatarRasterResult> {
  const name = input.name.trim();
  if (!name || name.length > 120) throw new Error("invalid native server icon name");
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const row = [...document.querySelectorAll(".tsv-activity-group-list .tsv-item")]
          .find(element => (element.textContent || "").trim().startsWith(${JSON.stringify(name)}));
        const stack = row?.querySelector(".tsv-icon-stack");
        if (!stack) return { error: "native server icon is missing" };
        const rect = stack.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native server icon is empty" };
        }
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native server icon did not produce a box");
    }
    const [x, y, width, height] = value.rect;
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x, y, width, height, scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native server icon screenshot was empty");
    const buffer = Buffer.from(data, "base64");
    const png = decodePng(buffer);
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
    };
  } finally {
    session.close();
  }
}

export function renderNativeServerIconRasterWithClient(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs = 8_000,
): Promise<NativeAvatarRasterResult> {
  const run = nativeTextQueue.then(
    () => renderNativeServerIconRasterOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeServerIconRasterOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeSidebarHeadingPatchOnce(
  cdpBaseUrl: string,
  timeoutMs: number,
): Promise<NativeAvatarRasterResult> {
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const header = [...document.querySelectorAll(".tsv-sidebar-tab-header")]
          .find(element => (element.textContent || "").trim().length > 0 &&
            element.getBoundingClientRect().width > 0);
        if (!header) return { error: "native sidebar heading is missing" };
        const rect = header.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native sidebar heading is empty" };
        }
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native sidebar heading did not produce a box");
    }
    const [x, y, width, height] = value.rect;
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x, y, width, height, scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native sidebar heading screenshot was empty");
    const buffer = Buffer.from(data, "base64");
    const png = decodePng(buffer);
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
    };
  } finally {
    session.close();
  }
}

export function renderNativeSidebarHeadingPatchWithClient(
  cdpBaseUrl: string,
  timeoutMs = 8_000,
): Promise<NativeAvatarRasterResult> {
  const run = nativeTextQueue.then(
    () => renderNativeSidebarHeadingPatchOnce(cdpBaseUrl, timeoutMs),
    () => renderNativeSidebarHeadingPatchOnce(cdpBaseUrl, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeSidebarFooterPatchOnce(
  cdpBaseUrl: string,
  timeoutMs: number,
): Promise<NativeSidebarFooterPatchResult> {
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const footer = document.querySelector(".tsv-sidebar .tsv-footer");
        if (!footer) return { error: "native sidebar footer is missing" };
        const rect = footer.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native sidebar footer is empty" };
        }
        const footerName = (footer.textContent || "").trim();
        const avatar = footer.querySelector(".tsv-avatar");
        const avatarRect = avatar ? avatar.getBoundingClientRect() : null;
        const row = footerName
          ? [...document.querySelectorAll(".ts-server-tree-item-leaf.client")]
            .find(element => [...element.querySelectorAll(".ts-client-nick")]
              .some(nick => nick.textContent.trim() === footerName))
          : null;
        const image = row?.querySelector("img.tsv-avatar");
        let avatarImage;
        let avatarWidth = 0;
        let avatarHeight = 0;
        if (image) {
          const width = image.naturalWidth || image.width;
          const height = image.naturalHeight || image.height;
          if (width > 0 && height > 0) {
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext("2d");
            if (context) {
              try {
                context.drawImage(image, 0, 0, width, height);
                avatarImage = canvas.toDataURL("image/png");
                avatarWidth = width;
                avatarHeight = height;
              } catch {
                avatarImage = undefined;
              }
            }
          }
        }
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          footerName,
          avatarOffset: avatarRect
            ? [avatarRect.x - rect.x, avatarRect.y - rect.y, avatarRect.width, avatarRect.height]
            : undefined,
          avatarImage,
          avatarWidth,
          avatarHeight,
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      footerName?: string;
      avatarOffset?: [number, number, number, number];
      avatarImage?: string;
      avatarWidth?: number;
      avatarHeight?: number;
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native sidebar footer did not produce a box");
    }
    const [x, y, width, height] = value.rect;
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x, y, width, height, scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native sidebar footer screenshot was empty");
    const buffer = Buffer.from(data, "base64");
    const png = decodePng(buffer);
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
      footerName: value.footerName,
      avatarOffset: value.avatarOffset,
      avatarImage: value.avatarImage,
      avatarWidth: value.avatarWidth,
      avatarHeight: value.avatarHeight,
    };
  } finally {
    session.close();
  }
}

export function renderNativeSidebarFooterPatchWithClient(
  cdpBaseUrl: string,
  timeoutMs = 8_000,
): Promise<NativeSidebarFooterPatchResult> {
  const run = nativeTextQueue.then(
    () => renderNativeSidebarFooterPatchOnce(cdpBaseUrl, timeoutMs),
    () => renderNativeSidebarFooterPatchOnce(cdpBaseUrl, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeSidebarContactsPatchOnce(
  cdpBaseUrl: string,
  timeoutMs: number,
): Promise<NativeAvatarRasterResult> {
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  try {
    const scroll = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const el = [...document.querySelectorAll(".tsv-scroll-area-v")]
          .find(element => element.getBoundingClientRect().height > 100);
        if (!el) return { error: "native sidebar scroll area is missing" };
        window.__tswebContactsScroll = { element: el, top: el.scrollTop };
        el.scrollTop = el.scrollHeight;
        return { top: el.scrollTop };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const scrollValue = scroll?.result?.value as { error?: string } | undefined;
    if (scrollValue?.error) throw new Error(scrollValue.error);
    await new Promise(resolve => setTimeout(resolve, 500));
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const items = [...document.querySelectorAll(".tsv-item")];
        const add = items.find(element =>
          (element.textContent || "").includes("添加联系人") &&
          element.getBoundingClientRect().height > 20);
        const offline = document.querySelector(".ts-contact-list");
        if (!add || !offline) return { error: "native contacts rows are missing" };
        const addRect = add.getBoundingClientRect();
        const offlineRect = offline.getBoundingClientRect();
        const top = Math.min(addRect.y, offlineRect.y);
        const bottom = Math.max(addRect.bottom, offlineRect.bottom);
        return {
          rect: [0, top, 262, bottom - top],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native contacts rows did not produce a box");
    }
    const [x, y, width, height] = value.rect;
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x, y, width, height, scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native contacts screenshot was empty");
    const buffer = Buffer.from(data, "base64");
    const png = decodePng(buffer);
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
    };
  } finally {
    await session.send("Runtime.evaluate", {
      expression: `(() => {
        const element = [...document.querySelectorAll(".tsv-scroll-area-v")]
          .find(candidate => candidate.getBoundingClientRect().height > 100);
        if (element) element.scrollTop = 0;
        delete window.__tswebContactsScroll;
        return true;
      })()`,
      returnByValue: true,
    }, timeoutMs).catch(() => undefined);
    session.close();
  }
}

export function renderNativeSidebarContactsPatchWithClient(
  cdpBaseUrl: string,
  timeoutMs = 8_000,
): Promise<NativeAvatarRasterResult> {
  const run = nativeTextQueue.then(
    () => renderNativeSidebarContactsPatchOnce(cdpBaseUrl, timeoutMs),
    () => renderNativeSidebarContactsPatchOnce(cdpBaseUrl, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeHighlightCapsOnce(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs: number,
): Promise<NativeHighlightCapsResult> {
  const name = input.name.trim();
  if (!name || name.length > 120) throw new Error("invalid native highlight name");
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  let prepared = false;
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const row = [...document.querySelectorAll(".ts-server-tree-item-leaf.client")]
          .find(element => [...element.querySelectorAll(".ts-client-nick")]
            .some(nick => nick.textContent.trim() === ${JSON.stringify(name)}));
        const highlight = row?.querySelector(".tsv-item-highlight");
        if (!highlight) return { error: "native member highlight is missing" };
        const rect = highlight.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native member highlight is empty" };
        }
        window.__tswebHighlightState = {
          element: highlight,
          style: highlight.getAttribute("style") || "",
        };
        highlight.style.setProperty("opacity", "1", "important");
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native member highlight did not produce a box");
    }
    prepared = true;
    const [x, y, width, height] = value.rect;
    const captureBox = async (
      left: number,
      top: number,
      clipWidth: number,
      clipHeight: number,
    ): Promise<string> => {
      const shot = await session.send("Page.captureScreenshot", {
        format: "png",
        clip: { x: left, y: top, width: clipWidth, height: clipHeight, scale: 1 },
        fromSurface: true,
      }, timeoutMs);
      const data = shot?.data;
      if (!data) throw new Error("native member highlight screenshot was empty");
      return `data:image/png;base64,${data}`;
    };
    return {
      top: await captureBox(x, y - 1 / 3, width + 11, 8 / 3),
      bottom: await captureBox(x, y + height - 5 / 3, width + 11, 8 / 3),
      topLeft: await captureBox(x, y - 1 / 3, 20, 9),
      left: await captureBox(x, y, 20, height),
      width: width + 11,
      height: 8 / 3,
      topLeftWidth: 20,
      topLeftHeight: 9,
      leftWidth: 20,
      leftHeight: height,
      topOffset: -1 / 3,
      bottomOffset: height - 5 / 3,
      deviceScaleFactor: value.deviceScaleFactor || 1,
    };
  } finally {
    if (prepared) {
      await session.send("Runtime.evaluate", {
        expression: `(() => {
          const state = window.__tswebHighlightState;
          if (!state) return;
          state.element.style.cssText = state.style;
          delete window.__tswebHighlightState;
        })()`,
      }, timeoutMs).catch(() => undefined);
    }
    session.close();
  }
}

export function renderNativeHighlightCapsWithClient(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs = 8_000,
): Promise<NativeHighlightCapsResult> {
  const run = nativeTextQueue.then(
    () => renderNativeHighlightCapsOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeHighlightCapsOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeNickPatchOnce(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs: number,
): Promise<NativeNickPatchResult> {
  const name = input.name.trim();
  if (!name || name.length > 120) throw new Error("invalid native nickname");
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const row = [...document.querySelectorAll(".ts-server-tree-item-leaf.client")]
          .find(element => [...element.querySelectorAll(".ts-client-nick")]
            .some(nick => nick.textContent.trim() === ${JSON.stringify(name)}));
        const nick = row?.querySelector(".ts-client-nick");
        if (!nick) return { error: "native member nickname is missing" };
        const rect = nick.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native member nickname is empty" };
        }
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native member nickname did not produce a box");
    }
    const [x, y, width, height] = value.rect;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x: x - 2, y: y - 2, width: width + 4, height: height + 4, scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native member nickname screenshot was empty");
    const png = decodePng(Buffer.from(data, "base64"));
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
    };
  } finally {
    session.close();
  }
}

export function renderNativeNickPatchWithClient(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs = 8_000,
): Promise<NativeNickPatchResult> {
  const run = nativeTextQueue.then(
    () => renderNativeNickPatchOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeNickPatchOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeMutePatchOnce(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs: number,
): Promise<NativeMutePatchResult> {
  const name = input.name.trim();
  if (!name || name.length > 120) throw new Error("invalid native mute name");
  const target = await pageTarget(cdpBaseUrl);
  if (!target.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const row = [...document.querySelectorAll(".ts-server-tree-item-leaf.client")]
          .find(element => [...element.querySelectorAll(".ts-client-nick")]
            .some(nick => nick.textContent.trim() === ${JSON.stringify(name)}));
        const mute = row?.querySelector(".mute-indicator");
        if (!mute) return { error: "native mute indicator is missing" };
        const rect = mute.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native mute indicator is empty" };
        }
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || "native mute indicator did not produce a box");
    }
    const [x, y, width, height] = value.rect;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x: x - 2, y: y - 2, width: width + 4, height: height + 4, scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native mute indicator screenshot was empty");
    const png = decodePng(Buffer.from(data, "base64"));
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
    };
  } finally {
    session.close();
  }
}

export function renderNativeMutePatchWithClient(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs = 8_000,
): Promise<NativeMutePatchResult> {
  const run = nativeTextQueue.then(
    () => renderNativeMutePatchOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeMutePatchOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

interface NativeElementPatchTarget {
  name?: string;
  selector: string;
  margin: number;
  label: string;
}

/** Capture a small opaque native element patch (status icons, heading tools). */
async function renderNativeElementPatchOnce(
  cdpBaseUrl: string,
  target: NativeElementPatchTarget,
  timeoutMs: number,
): Promise<NativeNickPatchResult> {
  const cdpTarget = await pageTarget(cdpBaseUrl);
  if (!cdpTarget.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(cdpTarget.webSocketDebuggerUrl, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const name = ${JSON.stringify(target.name ?? "")};
        const root = name
          ? [...document.querySelectorAll(".ts-server-tree-item-leaf.client")]
            .find(element => [...element.querySelectorAll(".ts-client-nick")]
              .some(nick => nick.textContent.trim() === name))
          : document.body;
        const element = root?.querySelector(${JSON.stringify(target.selector)});
        if (!element) return { error: "native ${target.label} patch target is missing" };
        const rect = element.getBoundingClientRect();
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native ${target.label} patch target is empty" };
        }
        return {
          rect: [rect.x, rect.y, rect.width, rect.height],
          deviceScaleFactor: devicePixelRatio || 1,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      rect?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.rect) {
      throw new Error(value?.error || `native ${target.label} patch did not produce a box`);
    }
    const [x, y, width, height] = value.rect;
    const margin = target.margin;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: {
        x: x - margin,
        y: y - margin,
        width: width + margin * 2,
        height: height + margin * 2,
        scale: 1,
      },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error(`native ${target.label} patch screenshot was empty`);
    const png = decodePng(Buffer.from(data, "base64"));
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
    };
  } finally {
    session.close();
  }
}

export function renderNativeHeadingIconsPatchWithClient(
  cdpBaseUrl: string,
  timeoutMs = 8_000,
): Promise<NativeNickPatchResult> {
  const target: NativeElementPatchTarget = {
    selector: ".tsv-view-accessory",
    margin: 1,
    label: "heading icons",
  };
  const run = nativeTextQueue.then(
    () => renderNativeElementPatchOnce(cdpBaseUrl, target, timeoutMs),
    () => renderNativeElementPatchOnce(cdpBaseUrl, target, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeSidebarStripOnce(
  cdpBaseUrl: string,
  timeoutMs: number,
): Promise<NativeNickPatchResult> {
  const cdpTarget = await pageTarget(cdpBaseUrl);
  if (!cdpTarget.webSocketDebuggerUrl) throw new Error("native page is unavailable");
  const session = await CdpSession.connect(cdpTarget.webSocketDebuggerUrl, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(() => {
        const sidebar = document.querySelector(".tsv-sidebar");
        if (!sidebar) return { error: "native sidebar is missing" };
        const rect = sidebar.getBoundingClientRect();
        const dpr = devicePixelRatio || 1;
        if (!(rect.width > 0) || !(rect.height > 0)) {
          return { error: "native sidebar is empty" };
        }
        const width = 11 / dpr;
        return {
          clip: [rect.x + rect.width - width, rect.y, width, rect.height],
          deviceScaleFactor: dpr,
        };
      })()`,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as {
      error?: string;
      clip?: [number, number, number, number];
      deviceScaleFactor?: number;
    } | undefined;
    if (!value || value.error || !value.clip) {
      throw new Error(value?.error || "native sidebar strip did not produce a box");
    }
    const [x, y, width, height] = value.clip;
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      clip: { x, y, width, height, scale: 1 },
      fromSurface: true,
    }, timeoutMs);
    const data = shot?.data;
    if (!data) throw new Error("native sidebar strip screenshot was empty");
    const png = decodePng(Buffer.from(data, "base64"));
    const deviceScaleFactor = value.deviceScaleFactor || 1;
    return {
      image: `data:image/png;base64,${data}`,
      width: png.width / deviceScaleFactor,
      height: png.height / deviceScaleFactor,
      deviceScaleFactor,
    };
  } finally {
    session.close();
  }
}

export function renderNativeSidebarStripWithClient(
  cdpBaseUrl: string,
  timeoutMs = 8_000,
): Promise<NativeNickPatchResult> {
  const run = nativeTextQueue.then(
    () => renderNativeSidebarStripOnce(cdpBaseUrl, timeoutMs),
    () => renderNativeSidebarStripOnce(cdpBaseUrl, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

export function renderNativeMemberStatusPatchWithClient(
  cdpBaseUrl: string,
  input: NativeAvatarRasterInput,
  timeoutMs = 8_000,
): Promise<NativeNickPatchResult> {
  const target: NativeElementPatchTarget = {
    name: input.name,
    selector: ".ts-server-tree-inactive-status",
    margin: 1,
    label: "member status",
  };
  const run = nativeTextQueue.then(
    () => renderNativeElementPatchOnce(cdpBaseUrl, target, timeoutMs),
    () => renderNativeElementPatchOnce(cdpBaseUrl, target, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}





/**
 * Render a channel title from the isolated CEF page. DOM text mode returns a
 * transparent RGBA frame (native glyph coverage as alpha, the live title colour
 * as RGB); card mode returns an opaque native-gradient patch; the canvas
 * fallback is used when no card geometry is supplied.
 */
export function renderNativeTextWithClient(
  cdpBaseUrl: string,
  input: NativeTextRenderInput,
  timeoutMs = 8_000,
): Promise<NativeTextRenderResult> {
  const run = nativeTextQueue.then(
    () => renderNativeTextOnce(cdpBaseUrl, input, timeoutMs),
    () => renderNativeTextOnce(cdpBaseUrl, input, timeoutMs),
  );
  nativeTextQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function renderNativeTextOnce(
  cdpBaseUrl: string,
  input: NativeTextRenderInput,
  timeoutMs: number,
): Promise<NativeTextRenderResult> {
  if (input.domText) {
    try {
      const color = input.color && COLOR_PATTERN.test(input.color) ? input.color : "rgb(26, 26, 26)";
      return await renderDomText(cdpBaseUrl, input.text, color, input.weight ?? 450, input.fontSize ?? 13, timeoutMs);
    } catch (error) {
      await closeIsolatedPage(cdpBaseUrl, timeoutMs).catch(() => undefined);
      throw error;
    }
  }
  if (input.background && input.color && input.cardWidth && input.textLeft && input.height) {
    try {
      return await renderCardText(cdpBaseUrl, input, timeoutMs);
    } catch (error) {
      await closeIsolatedPage(cdpBaseUrl, timeoutMs).catch(() => undefined);
      throw error;
    }
  }
  return renderCanvasText(cdpBaseUrl, input.text, timeoutMs);
}

// Fallback renderer for callers that have no card geometry: transparent glyphs
// produced with the native CEF canvas.
async function renderCanvasText(
  cdpBaseUrl: string,
  text: string,
  timeoutMs: number,
): Promise<NativeTextRenderResult> {
  const target = await pageTarget(cdpBaseUrl);
  const session = await CdpSession.connect(target.webSocketDebuggerUrl!, timeoutMs);
  try {
    const setup = await session.send("Runtime.evaluate", {
      expression: `(async () => {
        await document.fonts.ready;
        const family = ${JSON.stringify(TITLE_FONT_CSS)};
        const probe = document.createElement("span");
        probe.textContent = ${JSON.stringify(text)};
        probe.style.cssText = [
          "position:absolute",
          "left:-10000px",
          "top:0",
          "white-space:pre",
          "font-family:" + family,
          "font-size:13px",
          "font-weight:" + ${JSON.stringify(NATIVE_TEXT_WEIGHT)},
          "font-style:normal",
          "font-variant:normal",
          "letter-spacing:normal",
          "word-spacing:normal",
          "text-transform:none",
          "line-height:normal",
        ].join(";");
        document.body.appendChild(probe);
        const rect = probe.getBoundingClientRect();
        probe.remove();
        const width = rect.width;
        const height = rect.height;
        if (!(width > 0) || !(height > 0)) return { error: "empty text box" };
        const dpr = devicePixelRatio || 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(width * dpr));
        canvas.height = Math.max(1, Math.ceil(height * dpr));
        const context = canvas.getContext("2d");
        if (!context) return { error: "canvas unavailable" };
        context.scale(dpr, dpr);
        context.font = ${JSON.stringify(NATIVE_TEXT_WEIGHT)} + " 13px " + family;
        context.textBaseline = "alphabetic";
        context.fillStyle = "#000";
        const metrics = context.measureText(${JSON.stringify(text)});
        const ascent = metrics.actualBoundingBoxAscent || 0;
        const descent = metrics.actualBoundingBoxDescent || 0;
        const baseline = Math.max(ascent, (height - (ascent + descent)) / 2 + ascent);
        context.fillText(${JSON.stringify(text)}, ${JSON.stringify(NATIVE_TEXT_X)}, baseline);
        return {
          image: canvas.toDataURL("image/png"),
          width,
          height,
          deviceScaleFactor: dpr,
        };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    }, timeoutMs);
    const value = setup?.result?.value as (NativeTextRenderResult & { error?: string }) | undefined;
    if (!value || value.error) throw new Error(value?.error || "native text render failed");
    if (typeof value.image !== "string" || !(value.width > 0) || !(value.height > 0)) {
      throw new Error("native text render was invalid");
    }
    return {
      image: value.image,
      width: value.width,
      height: value.height,
      deviceScaleFactor: value.deviceScaleFactor || 1,
    };
  } finally {
    session.close();
  }
}
