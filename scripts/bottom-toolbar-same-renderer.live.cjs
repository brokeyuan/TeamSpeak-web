const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const DEBUG_PORT = 39728;
const WEB_URL = "http://127.0.0.1:2027/";
const VIEWPORT = { width: 1026, height: 642, deviceScaleFactor: 1.5 };

function getJson(endpoint) {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${DEBUG_PORT}${endpoint}`, response => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => {
        body += chunk;
      });
      response.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    }).on("error", reject);
  });
}

async function connectToWebSocket(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  let nextId = 1;

  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) {
      request.reject(new Error(message.error.message));
      return;
    }
    request.resolve(message.result);
  };

  return {
    close() {
      socket.close();
    },
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

async function waitFor(check, timeoutMs = 20000, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  throw lastError || new Error("Timed out waiting for condition");
}

async function findTarget(predicate) {
  return waitFor(async () => {
    const targets = await getJson("/json/list");
    return targets.find(predicate);
  });
}

async function evaluate(client, expression) {
  const response = await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.text || "Runtime evaluation failed");
  }
  return response.result.value;
}

async function captureToolbar(client) {
  const geometry = await evaluate(client, `(() => {
    const toolbar = document.querySelector(".tsv-central-toolbar");
    if (!toolbar) return null;
    const rect = toolbar.getBoundingClientRect();
    const svg = toolbar.querySelector("svg");
    return {
      href: location.href,
      viewport: {
        width: innerWidth,
        height: innerHeight,
        devicePixelRatio,
      },
      toolbar: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      },
      svg: svg ? {
        tagName: svg.tagName,
        className: svg.getAttribute("class"),
        rect: (() => {
          const value = svg.getBoundingClientRect();
          return {
            x: value.x,
            y: value.y,
            width: value.width,
            height: value.height,
          };
        })(),
      } : null,
    };
  })()`);
  if (!geometry) throw new Error("Central toolbar not found");

  const { x, y, width, height } = geometry.toolbar;
  const screenshot = await client.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
    clip: { x, y, width, height, scale: 1 },
  });
  return {
    geometry,
    data: Buffer.from(screenshot.data, "base64"),
  };
}

async function connectPageTarget(target) {
  const client = await connectToWebSocket(target.webSocketDebuggerUrl);
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  return client;
}

async function captureNative(outputDir) {
  const target = await findTarget(item =>
    item.type === "page" && item.url.startsWith("tsui://")
  );
  const client = await connectPageTarget(target);
  try {
    const screenshot = await captureToolbar(client);
    const outputPath = path.join(outputDir, "native-chromium158-toolbar.png");
    fs.writeFileSync(outputPath, screenshot.data);
    return { outputPath, geometry: screenshot.geometry };
  } finally {
    client.close();
  }
}

async function captureWebInNativeBrowser(outputDir) {
  const version = await getJson("/json/version");
  const browser = await connectToWebSocket(version.webSocketDebuggerUrl);
  let page;
  let targetId;
  try {
    targetId = (await browser.send("Target.createTarget", {
      url: "about:blank",
      newWindow: true,
    })).targetId;
    const target = await findTarget(item => item.id === targetId);
    page = await connectPageTarget(target);
    await page.send("Network.enable");
    await page.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.send("Emulation.setDeviceMetricsOverride", {
      ...VIEWPORT,
      mobile: false,
    });
    await page.send("Page.navigate", { url: WEB_URL });
    await waitFor(async () => {
      const state = await evaluate(page, `({
        readyState: document.readyState,
        hasToolbar: Boolean(document.querySelector(".tsv-central-toolbar")),
      })`);
      return state.readyState === "complete" && state.hasToolbar;
    });
    const masking = await evaluate(page, `(() => {
      document.documentElement.dataset.theme = "light";
      document.body.style.margin = "0";
      for (const screen of document.querySelectorAll(".screen")) {
        screen.classList.toggle("hidden", screen.id !== "main-screen");
      }
      const main = document.querySelector("#main-screen");
      if (main) {
        main.classList.remove("hidden");
        main.style.position = "fixed";
        main.style.inset = "0";
        main.style.margin = "0";
        main.style.width = "1026px";
        main.style.height = "642px";
      }
      const toolbar = document.querySelector(".tsv-central-toolbar");
      if (toolbar) {
        document.body.append(toolbar);
        toolbar.style.setProperty("position", "fixed", "important");
        toolbar.style.setProperty("top", "0", "important");
        toolbar.style.setProperty("left", "0", "important");
        toolbar.style.setProperty("z-index", "2147483647", "important");
        toolbar.style.setProperty(
          "background-color",
          "rgb(235, 235, 235)",
          "important",
        );
      }
      const app = document.querySelector("#app");
      if (app) app.style.visibility = "hidden";
      document.body.style.background = "rgb(235, 235, 235)";
      const layout = main?.querySelector(":scope > .layout");
      if (layout) layout.style.visibility = "hidden";
      const rect = toolbar?.getBoundingClientRect();
      const samples = rect
        ? [1, 10, 42, 43].map(offsetY => {
            const x = rect.x + 1;
            const y = rect.y + offsetY;
            return {
              x,
              y,
              stack: document.elementsFromPoint(x, y).slice(0, 6).map(element => ({
                tag: element.tagName,
                id: element.id,
                className: element.getAttribute("class"),
                backgroundColor: getComputedStyle(element).backgroundColor,
              })),
            };
          })
        : [];
      return {
        toolbar: Boolean(toolbar),
        toolbarBackground: toolbar
          ? getComputedStyle(toolbar).backgroundColor
          : null,
        main: main ? getComputedStyle(main).display : null,
        icons: toolbar
          ? [...toolbar.querySelectorAll("svg")].map(icon => ({
              name: icon.getAttribute("name"),
              outerHTML: icon.outerHTML,
              useHref: icon.querySelector("use")?.getAttribute("href") || null,
              color: getComputedStyle(icon).color,
              iconBase: getComputedStyle(icon)
                .getPropertyValue("--tsv-icon-base")
                .trim(),
              useColor: icon.querySelector("use")
                ? getComputedStyle(icon.querySelector("use")).color
                : null,
            }))
          : [],
        samples,
      };
    })()`);
    await new Promise(resolve => setTimeout(resolve, 500));
    const screenshot = await captureToolbar(page);
    const outputPath = path.join(outputDir, "web-in-chromium158-toolbar.png");
    fs.writeFileSync(outputPath, screenshot.data);
    const fullScreenshot = await page.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
    });
    const fullOutputPath = path.join(
      outputDir,
      "web-in-chromium158-full.png",
    );
    fs.writeFileSync(
      fullOutputPath,
      Buffer.from(fullScreenshot.data, "base64"),
    );
    return {
      outputPath,
      fullOutputPath,
      geometry: screenshot.geometry,
      masking,
    };
  } finally {
    if (page) page.close();
    if (targetId) {
      await browser.send("Target.closeTarget", { targetId }).catch(() => {});
    }
    browser.close();
  }
}

function readPngSize(buffer) {
  if (buffer.toString("ascii", 1, 4) !== "PNG") {
    throw new Error("Expected PNG output");
  }
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

async function main() {
  const outputDirArg = process.argv.indexOf("--output-dir");
  const outputDir = path.resolve(
    outputDirArg >= 0 ? process.argv[outputDirArg + 1] : "artifacts",
  );
  fs.mkdirSync(outputDir, { recursive: true });
  if (process.argv.includes("--web-only")) {
    const web = await captureWebInNativeBrowser(outputDir);
    const evidence = {
      capturedAt: new Date().toISOString(),
      renderer: await getJson("/json/version"),
      web: {
        ...web,
        bitmap: readPngSize(fs.readFileSync(web.outputPath)),
      },
    };
    const evidencePath = path.join(
      outputDir,
      "bottom-toolbar-same-renderer-web-evidence.json",
    );
    fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify({ evidencePath, ...evidence }, null, 2));
    return;
  }

  const native = await captureNative(outputDir);
  const web = await captureWebInNativeBrowser(outputDir);
  const evidence = {
    capturedAt: new Date().toISOString(),
    renderer: await getJson("/json/version"),
    native: {
      ...native,
      bitmap: readPngSize(fs.readFileSync(native.outputPath)),
    },
    web: {
      ...web,
      bitmap: readPngSize(fs.readFileSync(web.outputPath)),
    },
  };
  const evidencePath = path.join(
    outputDir,
    "bottom-toolbar-same-renderer-evidence.json",
  );
  fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ evidencePath, ...evidence }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
