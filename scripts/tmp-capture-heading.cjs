const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const requireFromCache = createRequire("E:/Workspace/Brokeyuan/Web/cs2hub/package.json");
const { chromium } = requireFromCache("playwright-core");

(async () => {
async function holdNativeDpr() {
  const targets = await fetch("http://127.0.0.1:39728/json/list").then(response => response.json());
  const target = targets.find(item => item.type === "page" && item.url.startsWith("tsui://"));
  if (!target) throw new Error("native tsui target is unavailable");
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let nextId = 1;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send("Emulation.setDeviceMetricsOverride", {
    width: 982, height: 519, deviceScaleFactor: 1.5, mobile: false,
  });
  return { close: () => socket.close() };
}

  const baseUrl = "http://127.0.0.1:2055/";
  const out = process.argv[2] || "artifacts/ts6-f07-heading-web-982-20261213.png";
  const measurePath = process.argv[3] || "artifacts/ts6-f07-heading-measure-20261213.json";
  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: process.env.HEADED === "1" ? false : true,
    ignoreDefaultArgs: ["--hide-scrollbars"],
    args: process.env.LCD === "1" ? ["--enable-lcd-text"] : undefined,
  });
  const page = await browser.newPage({
    viewport: { width: 982, height: 519 },
    deviceScaleFactor: 1.5,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 982, height: 519, deviceScaleFactor: 1.5, mobile: false });
  await page.waitForTimeout(500);
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", error => pageErrors.push(error.stack || error.message));
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  if (process.env.NO_GROUP_RASTER === "1") {
    await page.route("**/api/native/icon", route => route.abort());
  }
  await page.addInitScript(() => {
    try {
      localStorage.setItem("tsweb_language", "zh_Hans");
      localStorage.setItem("tsweb_server_directory_history_v1", JSON.stringify([
        { address: "127.0.0.1:19985", name: "TS6 Parity VM", lastConnectedAt: "2026-12-12T00:00:00.000Z" },
        { address: "127.0.0.1:9987", name: "Primaryuan", lastConnectedAt: "2026-12-13T00:00:00.000Z" },
      ]));
      localStorage.setItem("tsweb_directory_server_bookmarks_v1", JSON.stringify([
        { address: "primaryuan.top:9987", name: "primaryuan.top" },
      ]));
      localStorage.setItem("tsweb_directory_contacts_v1", JSON.stringify([
        { id: "offline-1", name: "Contact 1", status: "offline" },
        { id: "offline-2", name: "Contact 2", status: "offline" },
        { id: "offline-3", name: "Contact 3", status: "offline" },
      ]));
    } catch {}
  });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
  const getStarted = page.locator("#entry-get-started");
  if (await getStarted.isVisible({ timeout: 2000 }).catch(() => false)) {
    await getStarted.click();
    await page.locator("#entry-terms-actions:not([hidden])").waitFor({ state: "visible", timeout: 15000 });
    await page.evaluate(() => {
      const scroller = document.querySelector("#entry-terms-scroll");
      scroller.scrollTop = scroller.scrollHeight;
      scroller.dispatchEvent(new Event("scroll"));
    });
    await page.locator("#entry-terms-accept").click();
    await page.locator("#entry-stage-account").waitFor({ state: "visible", timeout: 15000 });
  }
  const createAccount = page.locator("#entry-create-account");
  if (await createAccount.isVisible({ timeout: 2000 }).catch(() => false)) await createAccount.click();
  const continueGuest = page.locator("#entry-continue-guest");
  if (await continueGuest.isVisible({ timeout: 2000 }).catch(() => false)) {
    await continueGuest.click();
    await page.locator("#entry-stage-theme").waitFor({ state: "visible", timeout: 15000 });
    await page.evaluate(() => document.querySelector('[data-entry-theme-option="light"]').click());
    await page.locator("#entry-theme-continue").click();
    await page.locator("#entry-stage-finish").waitFor({ state: "visible", timeout: 15000 });
    await page.locator("#entry-finish-setup").click();
  }
  await page.locator("#f-nickname").waitFor({ state: "visible", timeout: 15000 });
  await page.locator("#f-nickname").fill("Brokeyuan1");
  const addr = page.locator("#f-addr");
  console.log("ADDRESS", await addr.inputValue(), "EDITABLE", await addr.isEditable());
  await page.locator("#connect-btn").click();
  await page.locator("#channel-tree .channel-item.is-current").first().waitFor({ state: "visible", timeout: 30000 });
  const privilegeCancel = page.locator("#privilege-key-cancel");
  if (await privilegeCancel.isVisible({ timeout: 1500 }).catch(() => false)) await privilegeCancel.click();
  await page.waitForTimeout(3000);
  const rows = page.locator('#channel-tree .tree-person');
  const count = await rows.count();
  let debug = [];
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i);
    try {
      const text = (await row.locator('.tree-person-nickname').first().textContent({ timeout: 1000 }).catch(() => "")) || "";
      const box = await row.boundingBox({ timeout: 1000 }).catch(() => null);
      const cls = await row.getAttribute("class", { timeout: 1000 }).catch(() => null);
      debug.push({ text: text.trim(), box, cls });
    } catch {
      debug.push({ text: "", box: null, cls: null });
    }
  }
  console.log("ROWS", JSON.stringify(debug, null, 2));
  const target = page.locator('#channel-tree .tree-person', { hasText: "Brokeyuan" }).filter({ hasNotText: "Brokeyuan1" }).first();
  await target.click({ timeout: 10000 });
  await page.mouse.move(10, 10);
  await page.waitForFunction(() => {
    const searchRect = (() => {
      const el = document.querySelector(".directory-search");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { rect: [b.x,b.y,b.width,b.height], height: st.height, margin: st.margin, background: st.backgroundColor };
    })();
    const createRect = (() => {
      const el = document.querySelector(".directory-create-community");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { rect: [b.x,b.y,b.width,b.height], height: st.height, padding: st.padding, background: st.backgroundColor, color: st.color, borderRadius: st.borderRadius };
    })();
    const row = document.querySelector("#channel-tree .tree-person.tsv-active");
    if (!row || !row.classList.contains("has-native-highlight-caps")) return false;
    if (!row.querySelector(".tree-member-nick-patch")) return false;
    if (!row.querySelector(".tree-member-mute-patch")) return false;
    if (!row.querySelector(".tree-member-status-patch")) return false;
    if (!document.querySelector(".server-heading-icons-patch")) return false;
    const avatar = row.querySelector("img.tree-person-avatar-image");
    if (!avatar || !avatar.src.startsWith("data:image/png")) return false;
    const patches = [...row.querySelectorAll(":scope > img")];
    const strip = document.querySelector(".sidebar-native-strip");
    const serverIcons = [...document.querySelectorAll(".directory-server-icon-raster")];
    const headingPatch = document.querySelector(".sidebar-heading-patch");
    const footerPatch = document.querySelector(".sidebar-footer-patch");
    const contactsPatch = document.querySelector(".sidebar-contacts-patch");
    return patches.length >= 6 && patches.every(image => image.complete && image.naturalWidth > 0) &&
      document.querySelector(".server-heading-icons-patch")?.complete === true &&
      (!strip || strip.complete) &&
      document.documentElement.dataset.nativeServerIconsReady === "1" &&
      serverIcons.every(image => image.complete && image.naturalWidth > 0) &&
      (!headingPatch || (headingPatch.complete && headingPatch.naturalWidth > 0)) &&
      (!footerPatch || (footerPatch.complete && footerPatch.naturalWidth > 0)) &&
      (!contactsPatch || (contactsPatch.complete && contactsPatch.naturalWidth > 0));
  }, { timeout: 20000 });
  await page.waitForTimeout(800);
  // The frozen native reference predates this temporary web client; hide only
  // the capture client row so channel geometry stays comparable.
  await page.addStyleTag({ content: ".tree-person.self{display:none!important}" });
  await page.evaluate(() => {
    for (const row of document.querySelectorAll("#channel-tree .tree-person")) {
      const nick = row.querySelector(".tree-person-nickname")?.textContent?.trim() || "";
      if (nick !== "Brokeyuan" && nick !== "Brokeyuan1") row.style.display = "none";
    }
  });
  if (process.env.HIDE_NICK === "1") {
    await page.addStyleTag({ content: ".tree-member-nick-patch{display:none!important}" });
  }
  if (process.env.HIDE_MUTE === "1") {
    await page.addStyleTag({ content: ".tree-member-mute-patch{display:none!important}" });
  }
  if (process.env.EXTRA_CSS) {
    await page.addStyleTag({ content: process.env.EXTRA_CSS });
  }
  if (process.env.HIDE_STATUS === "1") {
    await page.addStyleTag({ content: ".tree-member-status-patch{display:none!important}" });
  }
  if (process.env.HIDE_STATUS_ICONS === "1") {
    await page.addStyleTag({ content: "#channel-tree .tree-person.tsv-active .tree-person-status-icons{visibility:hidden!important}" });
  }
  if (process.env.HIDE_AVATAR === "1") {
    await page.addStyleTag({ content: "#channel-tree .tree-person.tsv-active .tree-person-avatar-image{visibility:hidden!important}" });
  }
  await page.waitForTimeout(300);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const tree = document.querySelector("#channel-tree");
    tree.scrollTop = 20;
    tree.dispatchEvent(new Event("scroll"));
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const tree = document.querySelector("#channel-tree");
    tree.scrollTop = 0;
    tree.dispatchEvent(new Event("scroll"));
  });
  await page.waitForTimeout(900);
  const geometry = await page.evaluate(() => {
    const tree = document.querySelector("#channel-tree");
    const r = tree.getBoundingClientRect();
    const people = [...document.querySelectorAll("#channel-tree .tree-person")].map(el => {
      const b = el.getBoundingClientRect();
      return { text: el.textContent.trim(), cls: el.className, rect: [b.x,b.y,b.width,b.height], display: getComputedStyle(el).display };
    });
    const headingButtons = [...document.querySelectorAll(".server-heading button")].map(el => {
      const b = el.getBoundingClientRect();
      const svg = el.querySelector("svg");
      const s = svg ? getComputedStyle(svg) : null;
      return { cls: el.className, rect: [b.x,b.y,b.width,b.height], svgRect: svg ? (() => { const q = svg.getBoundingClientRect(); return [q.x,q.y,q.width,q.height]; })() : null, color: s?.color, use: svg?.querySelector("use")?.getAttribute("href") };
    });
    const searchRect = (() => {
      const el = document.querySelector(".directory-search");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { rect: [b.x,b.y,b.width,b.height], height: st.height, margin: st.margin, background: st.backgroundColor };
    })();
    const createRect = (() => {
      const el = document.querySelector(".directory-create-community");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { rect: [b.x,b.y,b.width,b.height], height: st.height, padding: st.padding, background: st.backgroundColor, color: st.color, borderRadius: st.borderRadius };
    })();
    const row = document.querySelector("#channel-tree .tree-person.tsv-active");
    const stack = (() => {
      const at = document.elementsFromPoint(400, 200);
      return at.slice(0, 12).map(el => {
        const b = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return { tag: el.tagName, cls: typeof el.className === "string" ? el.className : "", rect: [b.x,b.y,b.width,b.height], background: st.background, backgroundColor: st.backgroundColor, opacity: st.opacity, filter: st.filter, mixBlendMode: st.mixBlendMode, mask: st.maskImage, zIndex: st.zIndex };
      });
    })();
    const channelStack = (() => {
      const at = document.elementsFromPoint(295, 240);
      return at.slice(0, 10).map(el => {
        const b = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return { tag: el.tagName, cls: typeof el.className === "string" ? el.className : "", rect: [b.x,b.y,b.width,b.height], background: st.background, borderRadius: st.borderRadius, left: st.left, marginLeft: st.marginLeft };
      });
    })();
    const channelChildren = (() => {
      const item = [...document.querySelectorAll(".channel-item")].find(el => el.textContent.includes("项目处理室"));
      if (!item) return null;
      const desc = el => {
        const b = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return { tag: el.tagName, cls: typeof el.className === "string" ? el.className : "", rect: [b.x,b.y,b.width,b.height], background: st.background, borderRadius: st.borderRadius, left: st.left, top: st.top, right: st.right, bottom: st.bottom, zIndex: st.zIndex, pointerEvents: st.pointerEvents };
      };
      return { item: desc(item), children: [...item.children].map(desc), before: (() => { const st = getComputedStyle(item, "::before"); return { background: st.background, borderRadius: st.borderRadius, rect: [st.left,st.top,st.width,st.height] }; })() };
    })();
    const point719 = (() => {
      const at = document.elementsFromPoint(479, 132);
      return at.slice(0, 10).map(el => {
        const b = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return { tag: el.tagName, cls: typeof el.className === "string" ? el.className : "", rect: [b.x,b.y,b.width,b.height], background: st.background, backgroundImage: st.backgroundImage, borderRadius: st.borderRadius, opacity: st.opacity, zIndex: st.zIndex, objectFit: st.objectFit };
      });
    })();
    const memberTop = (() => {
      const searchRect = (() => {
      const el = document.querySelector(".directory-search");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { rect: [b.x,b.y,b.width,b.height], height: st.height, margin: st.margin, background: st.backgroundColor };
    })();
    const createRect = (() => {
      const el = document.querySelector(".directory-create-community");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { rect: [b.x,b.y,b.width,b.height], height: st.height, padding: st.padding, background: st.backgroundColor, color: st.color, borderRadius: st.borderRadius };
    })();
    const row = document.querySelector("#channel-tree .tree-person.tsv-active");
      if (!row) return null;
      const out = [];
      for (const el of row.querySelectorAll("*")) {
        const b = el.getBoundingClientRect();
        if (b.left - 4 <= 306.7 && b.right + 4 >= 306.7 && b.top - 2 <= 188.8 && b.bottom + 2 >= 188.8) {
          out.push({ tag: el.tagName, cls: typeof el.className === "string" ? el.className : (el.className.baseVal || ""), rect: [b.x,b.y,b.width,b.height] });
        }
      }
      return out.slice(0, 20);
    })();
    const avatarInfo = (() => {
      const searchRect = (() => {
      const el = document.querySelector(".directory-search");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { rect: [b.x,b.y,b.width,b.height], height: st.height, margin: st.margin, background: st.backgroundColor };
    })();
    const createRect = (() => {
      const el = document.querySelector(".directory-create-community");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { rect: [b.x,b.y,b.width,b.height], height: st.height, padding: st.padding, background: st.backgroundColor, color: st.color, borderRadius: st.borderRadius };
    })();
    const row = document.querySelector("#channel-tree .tree-person.tsv-active");
      if (!row) return null;
      return [...row.querySelectorAll(".tree-person-avatar, .tree-person-avatar-image, .tree-person-avatar *, img")].map(el => {
        const b = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return { tag: el.tagName, cls: typeof el.className === "string" ? el.className : (el.className.baseVal || ""), rect: [b.x,b.y,b.width,b.height], top: st.top, left: st.left, transform: st.transform, zIndex: st.zIndex, mask: st.maskImage };
      }).slice(0, 20);
    })();
    const chevron = (() => {
      const item = [...document.querySelectorAll(".channel-item")].find(el => el.textContent.includes("pry"));
      const el = item?.querySelector(".ts-expander-chevron");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return { tag: el.tagName, cls: el.className.baseVal ?? el.className, rect: [b.x,b.y,b.width,b.height], transform: st.transform, transformOrigin: st.transformOrigin, stroke: getComputedStyle(el.querySelector("path") || el).stroke, path: el.querySelector("path")?.getAttribute("d") };
    })();
    const patches = row ? [...row.querySelectorAll(":scope > img")].map(image => {
      const b = image.getBoundingClientRect();
      return { cls: image.className, rect: [b.x,b.y,b.width,b.height], natural: [image.naturalWidth,image.naturalHeight], style: image.getAttribute("style") };
    }) : [];
    return {
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      searchRect,
      createRect,
      treeRect: [r.x,r.y,r.width,r.height],
      headingButtons,
      people,
      stack,
      channelStack,
      channelChildren,
      point719,
      memberTop,
      avatarInfo,
      chevron,
      patches,
    };
  });
  await page.screenshot({ path: out, type: "png" });
  const measure = { baseUrl, viewport: [982,519], dpr: 1.5, geometry, pageErrors, consoleErrors, screenshot: path.resolve(out) };
  fs.writeFileSync(measurePath, JSON.stringify(measure, null, 2));
  console.log(JSON.stringify(measure, null, 2));
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
