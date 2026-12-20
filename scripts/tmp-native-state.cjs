const http = require("node:http");

function getPageTarget() {
  return new Promise((resolve, reject) => {
    http.get("http://127.0.0.1:39728/json/list", response => {
      let body = "";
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

async function main() {
  const target = await getPageTarget();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  let nextId = 1;
  const pending = new Map();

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
      request.reject(new Error(
        `${message.error.message || "CDP command failed"} ` +
        `(${message.error.code || "unknown"})`
      ));
      return;
    }
    request.resolve(message.result);
  };

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });

  if (process.argv.includes("--resize")) {
    const windowResult = await send("Browser.getWindowForTarget", {
      targetId: target.id,
    });
    const windowId = windowResult.result?.windowId ?? windowResult.windowId;
    await send("Browser.setWindowBounds", {
      windowId,
      bounds: {
        left: 40,
        top: 40,
        width: 1280,
        height: 800,
        windowState: "normal",
      },
    });
    console.log(JSON.stringify({ resized: true, windowId }, null, 2));
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  if (process.argv.includes("--emulate")) {
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1024,
      height: 625,
      deviceScaleFactor: 1.25,
      mobile: false,
    });
    console.log(JSON.stringify({
      emulated: true,
      viewport: [1024, 625],
      deviceScaleFactor: 1.25,
    }, null, 2));
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  if (process.argv.includes("--root")) {
    const navigation = await send("Runtime.evaluate", {
      expression: `(() => {
        const root = document.querySelector("#app")?.__vue__?.$root;
        const router = root?.$router;
        if (!router?.push) {
          return { pushed: false, reason: "router unavailable" };
        }
        router.push("/");
        return {
          pushed: true,
          previous: location.href,
          target: "/",
        };
      })()`,
      returnByValue: true,
    });
    console.log(JSON.stringify(navigation.result.value, null, 2));
    await new Promise(resolve => setTimeout(resolve, 1_000));
  }

  if (process.argv.includes("--open-primaryuan")) {
    const navigation = await send("Runtime.evaluate", {
      expression: `(() => {
        const row = [...document.querySelectorAll(
          ".tsv-action-primary, .tsv-item-content"
        )].find(element =>
          element.textContent.trim() === "Primaryuan"
        );
        if (!row) return { clicked: false };
        row.click();
        return {
          clicked: true,
          className: row.className,
          text: row.textContent.trim(),
        };
      })()`,
      returnByValue: true,
    });
    console.log(JSON.stringify(navigation.result.value, null, 2));
    await new Promise(resolve => setTimeout(resolve, 1_000));
  }

  if (process.argv.includes("--open-ts6parity")) {
    const navigation = await send("Runtime.evaluate", {
      expression: `(() => {
        const row = [...document.querySelectorAll(
          ".tsv-action-primary, .tsv-item-content"
        )].find(element =>
          element.textContent.trim() === "TS6 Parity VM"
        );
        if (!row) return { clicked: false };
        row.click();
        return {
          clicked: true,
          className: row.className,
          text: row.textContent.trim(),
        };
      })()`,
      returnByValue: true,
    });
    console.log(JSON.stringify(navigation.result.value, null, 2));
    await new Promise(resolve => setTimeout(resolve, 1_000));
  }

  if (process.argv.includes("--open-parity-hall")) {
    const navigation = await send("Runtime.evaluate", {
      expression: `(() => {
        const row = [...document.querySelectorAll(
          ".ts-server-tree-item-node-content.channel"
        )].find(element => element.textContent.trim() === "Parity Hall");
        if (!row) return { clicked: false };
        row.dispatchEvent(new MouseEvent("dblclick", {
          bubbles: true,
          cancelable: true,
          button: 0,
          view: window,
        }));
        return {
          clicked: true,
          className: row.className,
          text: row.textContent.trim(),
        };
      })()`,
      returnByValue: true,
    });
    console.log(JSON.stringify(navigation.result.value, null, 2));
    await new Promise(resolve => setTimeout(resolve, 1_000));
  }

  const result = await send("Runtime.evaluate", {
    expression: `(() => {
      const visible = element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          style.opacity !== "0";
      };
      const describe = element => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName,
          className: typeof element.className === "string" ? element.className : "",
          id: element.id,
          role: element.getAttribute("role"),
          ariaLabel: element.getAttribute("aria-label"),
          title: element.getAttribute("title"),
          text: element.textContent.trim().replace(/\\s+/g, " ").slice(0, 180),
          rect: [rect.x, rect.y, rect.width, rect.height],
        };
      };
      const root = document.querySelector("#app")?.__vue__?.$root;
      let router = null;
      try {
        router = root?.$router;
      } catch {}
      return {
        href: location.href,
        title: document.title,
        viewport: [innerWidth, innerHeight, devicePixelRatio],
        bodySize: [document.body.scrollWidth, document.body.scrollHeight],
        route: router?.currentRoute
          ? {
              path: router.currentRoute.path,
              fullPath: router.currentRoute.fullPath,
              name: router.currentRoute.name,
            }
          : null,
        historyLength: history.length,
        channels: [...document.querySelectorAll(
          ".ts-server-tree-item-node-content.channel, " +
          ".ts-server-tree-item-content.channel, " +
          "[data-type=channel]"
        )].map(describe).slice(0, 80),
        clients: [...document.querySelectorAll(
          ".ts-server-tree-item-leaf.client, " +
          ".ts-server-tree-item-content.client, " +
          "[data-type=client]"
        )].map(describe).slice(0, 80),
        primaryuanAncestors: (() => {
          const leaf = [...document.querySelectorAll("body *")].find(element =>
            element.childElementCount === 0 &&
            element.textContent.trim() === "Primaryuan"
          );
          const result = [];
          let current = leaf;
          while (current && result.length < 12) {
            result.push(describe(current));
            current = current.parentElement;
          }
          return result;
        })(),
        firstChannelAncestors: (() => {
          const leaf = document.querySelector(
            ".ts-server-tree-item-node-content.channel"
          );
          const result = [];
          let current = leaf;
          while (current && result.length < 16) {
            result.push({
              ...describe(current),
              scrollTop: current.scrollTop,
              scrollHeight: current.scrollHeight,
              clientHeight: current.clientHeight,
            });
            current = current.parentElement;
          }
          return result;
        })(),
        selfVueAncestors: (() => {
          const self = document.querySelector(
            ".ts-server-tree-item-leaf.client.self"
          );
          const result = [];
          let current = self;
          while (current && current !== document.body && result.length < 18) {
            const component = current.__vue__;
            result.push({
              tag: current.tagName,
              className:
                typeof current.className === "string"
                  ? current.className
                  : "",
              vueName:
                component?.$options?.name ||
                component?.$options?._componentTag ||
                null,
              vueDataType: component?.data?.type ?? null,
              vueDataId: component?.data?.id ?? null,
              vueDataName: component?.data?.name ?? null,
            });
            current = current.parentElement;
          }
          return result;
        })(),
        selfVueData: (() => {
          const component = document.querySelector(
            ".ts-server-tree-item-leaf.client.self"
          )?.__vue__;
          const data = component?.data;
          if (!data) return null;
          const linkedChannel = data.m_channel?.data ?? data.m_channel;
          return {
            ...Object.fromEntries(
              Object.keys(data)
                .filter(key => /(^id$|cid|channel|client|name|type)/i.test(key))
                .map(key => [
                  key,
                  ["string", "number", "boolean"].includes(typeof data[key]) ||
                    data[key] === null
                    ? data[key]
                    : Array.isArray(data[key])
                      ? "[array:" + data[key].length + "]"
                      : "[" + typeof data[key] + "]",
                ])
            ),
            linkedChannelId: data.m_channel?.data?.id ?? data.m_channel?.id ?? null,
            linkedChannelName:
              data.m_channel?.data?.name ?? data.m_channel?.name ?? null,
            linkedChannelPrimitives: linkedChannel
              ? Object.fromEntries(
                  Object.keys(linkedChannel)
                    .filter(key => /id|name|cid|channel/i.test(key))
                    .filter(key =>
                      ["string", "number", "boolean"].includes(
                        typeof linkedChannel[key]
                      ) || linkedChannel[key] === null
                    )
                    .map(key => [key, linkedChannel[key]])
                )
              : null,
          };
        })(),
        buttons: [...document.querySelectorAll(
          "button, [role=button], .tsv-button, .tsv-navigation-bar *"
        )].filter(visible).map(describe).slice(0, 120),
        inputs: [...document.querySelectorAll("input, textarea")]
          .filter(visible)
          .map(element => ({
            ...describe(element),
            value: element.value,
            placeholder: element.getAttribute("placeholder"),
            type: element.getAttribute("type"),
          })),
        visibleLeaves: [...document.querySelectorAll("body *")]
          .filter(element =>
            element.childElementCount === 0 &&
            visible(element) &&
            element.textContent.trim()
          )
          .map(describe)
          .slice(0, 180),
      };
    })()`,
    returnByValue: true,
  });

  const state = result.result.value;
  console.log(JSON.stringify(
    process.argv.includes("--compact")
      ? {
          href: state.href,
          viewport: state.viewport,
          route: state.route,
          channels: state.channels,
          clients: state.clients,
          primaryuanAncestors: state.primaryuanAncestors,
          firstChannelAncestors: state.firstChannelAncestors,
          selfVueAncestors: state.selfVueAncestors,
          selfVueData: state.selfVueData,
        }
      : state,
    null,
    2,
  ));
  socket.close();
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
