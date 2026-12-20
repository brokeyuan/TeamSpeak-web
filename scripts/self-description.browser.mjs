import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.TSWEB_PLAYWRIGHT_CORE || "playwright-core");

// Hold action replies so the real UI can be exercised with both event orders.
function installTransport(language) {
  localStorage.setItem("tsweb_language", language);
  localStorage.setItem("tsweb_theme", language === "en" ? "dark" : "light");
  localStorage.setItem("tsweb_first_launch_complete_v1", "1");
  localStorage.setItem("tsweb_terms_version", "8");
  navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Denied", "NotAllowedError"); };
  window.TSWEB_CREATE_TRANSPORT = () => {
    const self = { id: 4, uid: "self", nickname: "Owner", cid: "1", type: 0, isSelf: true, description: "before" };
    const other = { id: 5, uid: "other", nickname: "Viewer", cid: "1", type: 0, description: "viewer" };
    const receive = message => socket.onmessage({ data: JSON.stringify(message) });
    window.actions = [];
    window.updateOwner = fields => {
      Object.assign(self, fields);
      receive({ type: "clientUpdated", client: self });
    };
    window.reply = error => receive({ ...window.actions.at(-1), type: "itemActionResult", error });
    const socket = {
      readyState: WebSocket.CONNECTING,
      close() { this.readyState = WebSocket.CLOSED; },
      send(payload) {
        if (typeof payload !== "string") return;
        const message = JSON.parse(payload);
        const { type, target, requestId } = message;
        if (type === "connect") {
          queueMicrotask(() => {
            receive({ type: "connected", gen: 1, clid: self.id, cid: "1", uid: self.uid, nickname: self.nickname });
            receive({ type: "channels", channels: [{ id: "1", parentID: "0", name: "Lobby" }] });
            receive({ type: "clients", clients: [self, other] });
          });
        }
        if (type === "itemDetails" && target.kind === "member") {
          const client = target.id === self.id ? self : other;
          const actions = client === self ? ["editClientDescription"] : [];
          queueMicrotask(() => receive({
            type, requestId, target, client, detailAvailable: false, permissions: { actions },
          }));
        }
        if (type === "itemAction") window.actions.push(message);
      },
    };
    queueMicrotask(() => {
      socket.readyState = WebSocket.OPEN;
      socket.onopen();
    });
    return socket;
  };
}

async function exercise(page, language) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.addInitScript(installTransport, language);
  await page.goto(process.env.TSWEB_BASE_URL || "http://127.0.0.1:2027/");
  await page.locator("#f-nickname").fill("Owner");
  await page.locator("#connect-btn").click();
  const owner = page.locator("#channel-tree .tree-person.self").first();
  async function returnToOwner() {
    // Keep separate single clicks outside the tree's 300 ms rename interval.
    await page.waitForTimeout(350);
    await owner.click();
  }
  const viewer = page.locator('#channel-tree .tree-person[data-client-id="5"]').first();
  const edit = page.locator(".ts-workspace-edit-button");
  const input = page.locator("[data-member-description]:visible");
  const save = page.locator("[data-member-editor-save]:visible");
  const cancel = page.locator("[data-member-editor-cancel]:visible");
  const banner = page.locator(".ts-details--member:visible .tsv-server-info-topic-banner");
  const status = page.locator(".ts-details--member:visible .ts-details__edit-status");
  const focused = locator => locator.evaluate(node => document.activeElement === node);
  await owner.click();
  await edit.click();
  await input.fill("draft");
  await input.evaluate(node => node.setSelectionRange(1, 4, "backward"));
  for (const control of [input, cancel, save]) {
    await control.focus();
    await page.evaluate(away => window.updateOwner({ away }), control !== cancel);
    assert.ok(await focused(control));
    if (control === input) {
      assert.deepEqual(await input.evaluate(node =>
        [node.selectionStart, node.selectionEnd, node.selectionDirection]), [1, 4, "backward"]);
    }
  }
  await viewer.click();
  assert.equal(await banner.textContent(), "viewer");
  assert.equal(await input.count(), 0);
  await returnToOwner();
  assert.equal(await input.inputValue(), "draft");
  await save.focus();
  await save.evaluate(button => { button.click(); button.click(); });
  assert.equal(await page.evaluate(() => window.actions.length), 1);
  assert.ok(await save.isDisabled());
  await page.evaluate(() => window.reply("Try again"));
  assert.equal(await status.textContent(), "Try again");
  assert.ok(await focused(input));
  assert.equal(await input.inputValue(), "draft");
  await input.fill("retry");
  assert.equal(await status.textContent(), "");
  await save.click();
  await viewer.click();
  await page.evaluate(() => window.reply("Delayed failure"));
  assert.equal(await banner.textContent(), "viewer");
  await returnToOwner();
  assert.equal(await input.inputValue(), "retry");
  assert.equal(await status.textContent(), "Delayed failure");
  await input.fill("a\nb");
  await save.click();
  await page.evaluate(() => {
    window.updateOwner({ description: "ab" });
    window.reply();
  });
  assert.equal(await banner.textContent(), "ab");
  await edit.click();
  assert.equal(await input.inputValue(), "ab");
  await input.fill("after");
  await save.click();
  await viewer.click();
  await page.evaluate(() => {
    window.reply();
    window.updateOwner({ description: "after" });
  });
  assert.equal(await banner.textContent(), "viewer");
  await returnToOwner();
  assert.equal(await banner.textContent(), "after");
  await edit.click();
  await input.fill("cancel");
  await input.press("Escape");
  assert.equal(await banner.textContent(), "after");
  assert.deepEqual(await page.evaluate(() => window.actions.map(action => action.value)),
    ["draft", "retry", "a\nb", "after"]);
  assert.deepEqual(errors, []);
  console.log(language, "passed focus, draft, retry, delayed replies, server updates and cancellation");
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const language of ["zh_Hans", "en"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await exercise(page, language);
    await page.close();
  }
} finally {
  await browser.close();
}
