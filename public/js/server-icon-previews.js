const bundledIcons = new Set([100, 200, 300, 500, 600]);
const maxIconBytes = 1024 * 1024;

export function validIconId(value) {
  return Number.isInteger(value) && value > 0 && value <= 0xffff_ffff;
}

export async function showServerIcon(container, get, id) {
  const url = await get(id);
  if (!url || !container.isConnected) return;
  const image = document.createElement("img");
  image.alt = "";
  image.loading = "eager";
  image.setAttribute("role", "presentation");
  image.src = url;
  try {
    await image.decode();
    if (container.isConnected) container.replaceChildren(image);
  } catch {
    // Retain the server-icon glyph if the stored image cannot be rendered.
  }
}

function imageType(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const text = new TextDecoder().decode(bytes);
  if (/^\s*(?:<\?xml [\s\S]*?\?>\s*)?(?:(?:<!--[\s\S]*?-->|<!DOCTYPE svg[^>]*>)\s*)*<svg(?:\s|>)/i.test(text)) {
    return "image/svg+xml";
  }
  return "";
}

export async function uploadServerIcon(file, prepare, signal) {
  if (!file.size || file.size > maxIconBytes) throw new Error("Invalid TeamSpeak icon size");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!imageType(bytes)) throw new Error("The file is not a TeamSpeak icon image");
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const id = (~crc) >>> 0;
  signal.throwIfAborted();
  const result = await prepare(id, file.size);
  if (!/^\/api\/channel-upload\/[\w-]{32}$/.test(result?.url ?? "")) {
    throw new Error(result?.error || result?.fileError || "TeamSpeak icon upload is unavailable");
  }
  const response = await fetch(result.url, { method: "PUT", body: file, signal, redirect: "error" });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.fileError || "TeamSpeak icon upload failed");
  }
}

export function createServerIconPreviews(prepare) {
  const controller = new AbortController();
  const pending = new Map();
  const urls = new Set();
  const queue = [];
  let running = 0;

  async function download(id) {
    const result = await prepare(id);
    if (controller.signal.aborted || !/^\/api\/channel-file\/[\w-]+$/.test(result?.url ?? "")) return "";
    const response = await fetch(result.url, { signal: controller.signal, redirect: "error" });
    const size = Number(response.headers.get("Content-Length"));
    if (!response.ok || !Number.isSafeInteger(size) || size <= 0 || size > maxIconBytes) return "";
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== size || controller.signal.aborted) return "";
    const type = imageType(bytes);
    if (!type) return "";
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    urls.add(url);
    return url;
  }

  function pump() {
    while (running < 4 && queue.length) {
      const { id, resolve } = queue.shift();
      if (controller.signal.aborted) {
        resolve("");
        continue;
      }
      running++;
      void download(id).catch(() => "").then(resolve).finally(() => {
        running--;
        pump();
      });
    }
  }

  function get(id) {
    if (bundledIcons.has(id)) return Promise.resolve("/icons/group_" + id + ".svg");
    if (!validIconId(id) || id < 1000 || controller.signal.aborted) return Promise.resolve("");
    if (!pending.has(id)) {
      pending.set(id, new Promise(resolve => queue.push({ id, resolve })));
      pump();
    }
    return pending.get(id);
  }

  return {
    get,
    signal: controller.signal,
    dispose() {
      controller.abort();
      pump();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
      pending.clear();
    },
  };
}
