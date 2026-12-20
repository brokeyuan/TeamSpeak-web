const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const DEBUG_PORT = 39728;

function getPageTarget() {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${DEBUG_PORT}/json/list`, response => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => {
        body += chunk;
      });
      response.on("end", () => {
        const target = JSON.parse(body).find(item =>
          item.type === "page" && item.url.startsWith("tsui://")
        );
        if (!target) {
          reject(new Error("Original TeamSpeak UI page not found"));
          return;
        }
        resolve(target);
      });
    }).on("error", reject);
  });
}

async function connectToTarget(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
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
    close: () => socket.close(),
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

const probeExpression = String.raw`(() => {
  const round = value => Math.round(value * 1000) / 1000;
  const describeStyle = (style, pseudo = null) => ({
    pseudo,
    content: style.content,
    display: style.display,
    position: style.position,
    inset: [
      style.top,
      style.right,
      style.bottom,
      style.left,
    ],
    width: style.width,
    height: style.height,
    minWidth: style.minWidth,
    minHeight: style.minHeight,
    margin: style.margin,
    padding: style.padding,
    border: style.border,
    borderRadius: style.borderRadius,
    outline: style.outline,
    boxShadow: style.boxShadow,
    background: style.background,
    backgroundColor: style.backgroundColor,
    backgroundImage: style.backgroundImage,
    opacity: style.opacity,
    color: style.color,
    transform: style.transform,
    zIndex: style.zIndex,
    "--tsv-bg": style.getPropertyValue("--tsv-bg").trim(),
    "--tsv-tint": style.getPropertyValue("--tsv-tint").trim(),
    "--tsv-contrast-bg": style.getPropertyValue("--tsv-contrast-bg").trim(),
    "--tsv-icon-base": style.getPropertyValue("--tsv-icon-base").trim(),
    "--tsv-icon-tint": style.getPropertyValue("--tsv-icon-tint").trim(),
  });
  const describe = element => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      tag: element.tagName,
      id: element.id,
      classList: [...element.classList],
      rect: [
        round(rect.x),
        round(rect.y),
        round(rect.width),
        round(rect.height),
      ],
      style: describeStyle(style),
      before: describeStyle(getComputedStyle(element, "::before"), "::before"),
      after: describeStyle(getComputedStyle(element, "::after"), "::after"),
      children: [...element.children].map(describe),
    };
  };
  const root = document.querySelector(".tsv-central-toolbar");
  if (!root) return { error: "central toolbar not found" };
  const rootRect = root.getBoundingClientRect();
  const relevantCssRules = [];
  const collectCssRules = rules => {
    for (const rule of rules) {
      if (rule.selectorText && (
        rule.selectorText.includes("tsv-small-padding-right") ||
        rule.selectorText.includes("tsv-tool-button") ||
        rule.cssText.includes("--tsv-icon-base")
      ) && (
        rule.cssText.includes("::after") ||
        rule.cssText.includes("--tsv-icon-base")
      )) {
        relevantCssRules.push({
          href: rule.parentStyleSheet?.href || "",
          selectorText: rule.selectorText,
          cssText: rule.cssText,
        });
      }
      if (rule.cssRules) collectCssRules(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      collectCssRules(sheet.cssRules);
    } catch {}
  }
  return {
    viewport: [innerWidth, innerHeight, devicePixelRatio],
    href: location.href,
    toolbar: describe(root),
    relevantCssRules,
    hitTests: Array.from({ length: 139 }, (_, offset) => {
      const x = rootRect.left + offset + 0.5;
      const y = rootRect.top + rootRect.height / 2;
      return {
        x,
        stack: document.elementsFromPoint(x, y).slice(0, 8).map(element => ({
          tag: element.tagName,
          id: element.id,
          classList: [...element.classList],
        })),
      };
    }),
  };
})()`;

function saveScreenshot(client, outputPath, clip) {
  const params = {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  };
  if (clip) {
    params.clip = {
      ...clip,
      scale: 1,
    };
  }
  return client.send("Page.captureScreenshot", params).then(result => {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, Buffer.from(result.data, "base64"));
  });
}

async function main() {
  const target = await getPageTarget();
  const client = await connectToTarget(target);
  try {
    const result = await client.send("Runtime.evaluate", {
      expression: probeExpression,
      returnByValue: true,
    });
    const probe = result.result.value;
    if (probe.error) throw new Error(probe.error);

    const outputIndex = process.argv.indexOf("--output");
    if (outputIndex >= 0 && process.argv[outputIndex + 1]) {
      const outputPath = path.resolve(process.argv[outputIndex + 1]);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(probe, null, 2));
      console.log(outputPath);
    }

    const screenshotIndex = process.argv.indexOf("--screenshot");
    if (screenshotIndex >= 0 && process.argv[screenshotIndex + 1]) {
      const [x, y, width, height] = probe.toolbar.rect;
      await saveScreenshot(
        client,
        path.resolve(process.argv[screenshotIndex + 1]),
        { x, y, width, height },
      );
    }

    const fullScreenshotIndex = process.argv.indexOf("--full-screenshot");
    if (fullScreenshotIndex >= 0 && process.argv[fullScreenshotIndex + 1]) {
      await saveScreenshot(
        client,
        path.resolve(process.argv[fullScreenshotIndex + 1]),
      );
    }

    if (outputIndex < 0) {
      console.log(JSON.stringify(probe, null, 2));
    }
  } finally {
    client.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
