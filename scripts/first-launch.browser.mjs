import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "file:///E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core/index.mjs";

const baseUrl = process.argv[2] || "http://127.0.0.1:2027";
const outputDir = process.argv[3] || "artifacts/first-launch";
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const errors = [];
const results = [];

async function openPage(storage = {}) {
  const page = await browser.newPage({ locale: "en-US", viewport: { width: 1280, height: 800 } });
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  await page.addInitScript(values => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, {
    tsweb_language: "en",
    tsweb_theme: "dark",
    tsweb_workspace_preferences: JSON.stringify({ current_theme: "dark", default_theme_version: 1 }),
    ...storage,
  });
  return page;
}

async function expectStage(page, name) {
  await page.locator("#entry-stage-" + name).waitFor();
  assert.equal(await page.locator("#connect-screen").getAttribute("data-entry-stage"), name);
}

async function acceptTerms(page, target) {
  const accept = page.locator("#entry-terms-accept");
  const scroll = page.locator("#entry-terms-scroll");
  await page.locator('#entry-terms-content[data-version="8"] #gtc').waitFor({ state: "attached" });
  assert.equal(await accept.isDisabled(), true);
  await scroll.press("End");
  await page.locator("#entry-terms-accept:enabled").waitFor();
  await scroll.press("Home");
  await page.waitForFunction(() => document.querySelector("#entry-terms-scroll").scrollTop === 0);
  await accept.click();
  await expectStage(page, target);
  assert.equal(await page.evaluate(() => localStorage.getItem("tsweb_terms_version")), "8");
}

async function invitation() {
  const page = await openPage();
  await page.goto(baseUrl + "/?ts6_channel=42&ts6_channel_name=Room&ts6_server=invite.invalid");
  await expectStage(page, "terms");
  await acceptTerms(page, "guest");
  assert.equal(await page.locator("#f-channel").inputValue(), "Room");
  const address = page.locator("#f-addr");
  const locked = await address.evaluate(el => el.readOnly);
  if (locked) assert.notEqual(await address.inputValue(), "invite.invalid");
  else assert.equal(await address.inputValue(), "invite.invalid");
  results.push({ invitation: true, locked });
  await page.close();
}

async function stalledInvitation() {
  const page = await openPage();
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route("**/terms/la_desktop.*.html", async route => {
    await pending;
    await route.abort();
  }, { times: 1 });
  try {
    await page.goto(baseUrl + "/?ts6_channel=42");
    const retry = page.locator("#entry-terms-retry");
    await retry.waitFor({ timeout: 22000 });
    assert.equal(await page.locator("#entry-terms-accept").isDisabled(), true);
    assert.equal(await page.evaluate(() => localStorage.getItem("tsweb_terms_version")), null);
    release();
    await retry.click();
    await acceptTerms(page, "guest");
    results.push({ stalledInvitationRecovered: true });
  } finally {
    release();
    await page.close();
  }
}

async function recoverUpdate() {
  const page = await openPage({ tsweb_terms_version: "7", tsweb_first_launch_complete_v1: "1" });
  let attempts = 0;
  await page.route("**/terms/la_desktop.*.html", async route => {
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 404, body: "" });
    if (attempts === 2) return route.fulfill({ status: 200, body: "<html><body></body></html>" });
    if (attempts === 3) return route.fulfill({ status: 200, body: "<html><body><ol class=toc></ol><p id=gtc></p><p id=privacy-policy></p>" });
    return route.continue();
  });
  await page.goto(baseUrl);
  const retry = page.locator("#entry-terms-retry");
  for (const attempt of [1, 2, 3]) {
    await retry.waitFor();
    assert.equal(attempts, attempt);
    assert.equal(await page.locator("#entry-terms-reject").isHidden(), true);
    assert.equal(await page.locator("#entry-terms-accept").isDisabled(), true);
    assert.equal(await page.evaluate(() => localStorage.getItem("tsweb_terms_version")), "7");
    if (attempt === 2) {
      await page.evaluate(() => { document.documentElement.dataset.language = "zh_Hans"; });
      assert.equal(await retry.textContent(), "重试");
      assert.match(await page.locator("#entry-terms-content").innerText(), /请检查网络/);
    }
    await retry.click();
  }
  await page.locator("#entry-terms-actions").waitFor();
  assert.equal(await page.locator("#entry-terms-reject").isHidden(), true);
  await acceptTerms(page, "guest");
  assert.equal(attempts, 4);
  results.push({ updateRecovery: true, attempts });
  await page.close();
}

async function startAccount(page) {
  await page.goto(baseUrl);
  await page.locator("#entry-get-started").click();
  await page.locator("#entry-terms-actions").waitFor();
  await page.setViewportSize({ width: 1024, height: 650 });
  assert.equal(await page.locator("#entry-terms-loading").isVisible(), true);
  assert.equal(await page.locator("#entry-terms-accept").isDisabled(), true);
  await page.locator("#entry-terms-reject").click();
  await expectStage(page, "splash");
  await page.locator("#entry-get-started").click();
  await acceptTerms(page, "account");
  await checkHit(page, "#entry-continue-guest");
  const email = page.locator("#entry-email");
  const password = page.locator("#entry-password");
  const login = page.locator("#entry-login");
  await email.fill("test@localhost");
  await email.press("Enter");
  assert.equal(await password.evaluate(el => el === document.activeElement), true);
  await password.fill("12345678");
  assert.equal(await login.isDisabled(), true);
  await email.fill("test@example.invalid");
  await password.fill("1234567");
  assert.equal(await login.isDisabled(), true);
  await password.fill("12345678");
  assert.equal(await login.isEnabled(), true);
  const reveal = page.locator("#entry-password-reveal");
  for (const [type, icon] of [["text", "visible"], ["password", "hidden"]]) {
    await reveal.click();
    assert.equal(await password.getAttribute("type"), type);
    assert.equal(await reveal.locator("use").getAttribute("href"), "/ts-icons.svg#" + icon);
  }
  await page.locator("#entry-create-account").click();
  results.push({ rejectAndReopen: true, accountValidation: true });
}

async function checkHit(page, selector) {
  const element = page.locator(selector);
  await element.scrollIntoViewIfNeeded();
  const hit = await element.evaluate(el => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  assert.equal(hit, true, selector + " should be clickable at its center");
}

async function viewports(page) {
  const light = page.getByRole("radio", { name: "Light" });
  const dark = page.getByRole("radio", { name: "Dark" });
  for (const [width, height] of [[320, 568], [360, 740], [720, 320], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await checkHit(page, "#entry-account-back");
    await checkHit(page, "#entry-continue-guest");
    const guest = await page.locator("#entry-continue-guest").boundingBox();
    const info = await page.locator(".entry-parity-login-myts-info").boundingBox();
    assert.ok(guest.y + guest.height <= info.y, "guest button overlaps account features");
    await page.locator("#entry-continue-guest").click();
    await expectStage(page, "theme");
    assert.equal(await page.locator("#entry-password").inputValue(), "");
    assert.equal(await dark.isChecked(), true);
    await checkHit(page, "#entry-theme-back");
    await light.click();
    assert.equal(await light.isChecked(), true);
    assert.equal(await page.locator(".entry-parity-theme-active:visible").count(), 1);
    await light.press("Home");
    assert.equal(await dark.isChecked(), true);
    await dark.press("End");
    assert.equal(await light.isChecked(), true);
    assert.equal(await page.locator(".entry-parity-pick-theme").evaluate(el => el.scrollWidth <= el.clientWidth), true);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
    await checkHit(page, "#entry-theme-continue");
    await page.mouse.move(1, 1);
    await light.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    await page.screenshot({ path: join(outputDir, "theme-" + width + "x" + height + ".png") });
    if (width !== 1280) {
      await page.locator("#entry-theme-back").click();
      await expectStage(page, "account");
    }
    results.push({ width, height, pointerAndKeyboard: true });
  }
}

async function finish(page) {
  await page.locator("#entry-theme-continue").click();
  await page.locator("#entry-finish-loading").waitFor();
  await page.locator("#entry-finish-back").click();
  await expectStage(page, "theme");
  assert.equal(await page.getByRole("radio", { name: "Light" }).isChecked(), true);
  await page.locator("#entry-theme-continue").click();
  await page.locator("#entry-finish-setup").waitFor();
  for (const [width, height] of [[720, 320], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await checkHit(page, "#entry-finish-back");
    await checkHit(page, "#entry-finish-setup");
  }
  await page.locator("#entry-finish-setup").click();
  await expectStage(page, "guest");
  await page.reload();
  await expectStage(page, "guest");
  const saved = await page.evaluate(() => [
    document.documentElement.dataset.theme,
    localStorage.getItem("tsweb_theme"),
    JSON.parse(localStorage.getItem("tsweb_workspace_preferences")).current_theme,
  ]);
  assert.deepEqual(saved, ["light", "light", "light"]);
  results.push({ finishAndReload: true, saved });
}

try {
  await invitation();
  await stalledInvitation();
  await recoverUpdate();
  const page = await openPage();
  await startAccount(page);
  await viewports(page);
  await finish(page);
  assert.deepEqual(errors, []);
  const report = JSON.stringify({ baseUrl, results, errors }, null, 2);
  await writeFile(join(outputDir, "first-launch.json"), report + "\n");
  console.log(report);
} finally {
  await browser.close();
}
