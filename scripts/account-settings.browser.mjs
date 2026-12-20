import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");

const pageUrl = process.argv[2] ?? "http://127.0.0.1:2027/";
const parsedPageUrl = new URL(pageUrl);
assert(
  parsedPageUrl.hostname === "127.0.0.1" || parsedPageUrl.hostname === "localhost",
  "This fixture only accepts a loopback page URL",
);

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});

try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 625 },
    deviceScaleFactor: 1.5,
  });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.stack ?? error.message));
  await page.goto(pageUrl, { waitUntil: "domcontentloaded" });

  await page.evaluate(async () => {
    const { accountSettingsMarkup, setupAccountSettings } =
      await import("/js/account-settings.js");
    const dialog = document.createElement("dialog");
    dialog.id = "settings-dialog";
    dialog.innerHTML = accountSettingsMarkup();
    document.body.replaceChildren(dialog);
    dialog.querySelector('[data-setting-page="account"]').hidden = false;
    dialog.showModal();

    const fixture = window.__accountSettingsFixture = {
      calls: [],
      results: [],
    };
    const settings = setupAccountSettings({
      dialog,
      onLogin: async credentials => {
        fixture.calls.push({ ...credentials });
        return fixture.results.shift() ?? "";
      },
    });
    settings.sync({
      accountEmail: "Email address",
      accountPassword: "Password",
      accountManage: "Manage",
      accountSignInTitle: "Sign in to",
      accountLogin: "Log in",
      accountSignInIntro: "A TeamSpeak account allows you to:",
      accountSignInContacts: "Contact feature",
      accountSignInSync: "Synchronization feature",
      accountNoAccount: "Don't have an account?",
      accountRegister: "Register",
      accountMyTsRequired: "Account required",
      accountBadgesTitle: "Badges",
      accountBadgesLoginRequired: "Show off your achievements to other users",
      accountShowPassword: "Show password",
      accountHidePassword: "Hide password",
      accountLoginFailed: "Email or password is invalid",
      accountEmailPending: "Verify your email",
    });
    window.__accountSettings = settings;
  });

  const email = page.locator("[data-account-email]");
  const password = page.locator("[data-account-password]");
  const login = page.locator("[data-account-login]");
  const reveal = page.locator("[data-account-password-reveal]");

  assert.equal(await email.inputValue(), "");
  assert.equal(await password.inputValue(), "");
  assert.equal(await login.getAttribute("aria-disabled"), "true");
  assert.equal(await login.getAttribute("tabindex"), "-1");

  await email.fill("player@example.com");
  await email.press("Enter");
  assert.equal(await password.evaluate(element => document.activeElement === element), true);
  assert.equal(await login.getAttribute("aria-disabled"), "true");

  await password.fill("short");
  assert.equal(await login.getAttribute("aria-disabled"), "true");
  await password.fill("valid-password");
  assert.equal(await login.getAttribute("aria-disabled"), "false");
  assert.equal(await login.getAttribute("tabindex"), "0");

  await reveal.click();
  assert.deepEqual(
    await page.evaluate(() => ({
      type: document.querySelector("[data-account-password]").type,
      href: document.querySelector("[data-account-password-icon] use").getAttribute("href"),
      className: document.querySelector("[data-account-password-icon]").getAttribute("class"),
    })),
    {
      type: "text",
      href: "/ts-icons.svg#visible",
      className: "active",
    },
  );
  await reveal.click();
  assert.deepEqual(
    await page.evaluate(() => ({
      type: document.querySelector("[data-account-password]").type,
      href: document.querySelector("[data-account-password-icon] use").getAttribute("href"),
      className: document.querySelector("[data-account-password-icon]").getAttribute("class"),
    })),
    {
      type: "password",
      href: "/ts-icons.svg#hidden",
      className: "tsv-icon-hidden",
    },
  );

  await page.evaluate(() => window.__accountSettingsFixture.results.push("LoginFailed"));
  await password.press("Enter");
  await page.waitForFunction(
    () => document.querySelector("[data-account-field-warning='accountLoginFailed']"),
  );
  assert.equal(await password.inputValue(), "");
  assert.equal(
    await page.locator("[data-account-field-warning='accountLoginFailed']").isVisible(),
    true,
  );
  assert.equal(await page.evaluate(() => window.__accountSettingsFixture.calls.length), 1);

  await email.fill("pending@example.com");
  await password.fill("valid-password");
  await page.evaluate(() => window.__accountSettingsFixture.results.push("EmailPending"));
  await password.press("Enter");
  await page.waitForFunction(
    () => document.querySelector("[data-account-field-warning='accountEmailPending']"),
  );
  assert.equal(await email.inputValue(), "");
  assert.equal(
    await page.locator("[data-account-field-warning='accountEmailPending']").isVisible(),
    true,
  );
  assert.equal(await page.evaluate(() => window.__accountSettingsFixture.calls.length), 2);

  const geometry = await page.evaluate(() => {
    const input = document.querySelector("[data-account-email]");
    const field = input.closest(".ts-text-input-box");
    const revealButton = document.querySelector("[data-account-password-reveal]");
    const inputStyle = getComputedStyle(input);
    const revealStyle = getComputedStyle(revealButton);
    return {
      inputHeight: inputStyle.height,
      inputBorder: inputStyle.border,
      inputRadius: inputStyle.borderRadius,
      fieldHeight: field.getBoundingClientRect().height,
      revealRight: revealStyle.right,
      revealWidth: revealStyle.width,
    };
  });
  assert.equal(geometry.inputHeight, "26px");
  assert.equal(geometry.inputBorder, "1px solid rgba(0, 0, 0, 0)");
  assert.equal(geometry.inputRadius, "5px");
  assert.equal(geometry.revealRight, "10px");
  assert.equal(geometry.revealWidth, "30px");
  assert.deepEqual(pageErrors, []);

  console.log(JSON.stringify({ geometry, pageErrors, passed: true }));
} finally {
  await browser.close();
}
