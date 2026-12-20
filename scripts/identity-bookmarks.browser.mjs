import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core",
);

const origin = process.env.TS6_TEST_ORIGIN || "http://127.0.0.1:2027";
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = path.join(repoRoot, "artifacts");
const resultPath = path.join(outputDir, "ts6-identity-bookmarks-web.json");
const screenshotPath = path.join(outputDir, "ts6-identity-bookmarks-web.png");

const identityStore = {
  version: 1,
  activeUuid: "identity-active",
  identities: [
    {
      uuid: "identity-active",
      identity: "synthetic-active-private-identity",
      uid: "active-test-uid",
      quality: 23,
      name: "Active identity",
      nickname: "Active",
      phoneticNickname: "",
      isDefault: false,
    },
    {
      uuid: "identity-default",
      identity: "synthetic-default-private-identity",
      uid: "default-test-uid",
      quality: 24,
      name: "Default identity",
      nickname: "Default",
      phoneticNickname: "",
      isDefault: true,
    },
    {
      uuid: "identity-none",
      identity: "synthetic-none-private-identity",
      uid: "none-test-uid",
      quality: 25,
      name: "No bookmarks",
      nickname: "None",
      phoneticNickname: "",
      isDefault: false,
    },
  ],
};

const bookmarkStore = {
  server: [
    { id: "1", name: "Unbound legacy" },
    { id: "2", name: "Active room", identityId: "identity-active" },
    { id: "3", name: "Default room", identityId: "identity-default" },
    { id: "4", name: "Other room", identityId: "identity-other" },
  ],
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function bookmarkSnapshot(page) {
  return page.evaluate(() => {
    const items = [...document.querySelectorAll(
      "#settings-dialog .ts-identity-bookmark",
    )];
    return {
      names: items.map(item => item.textContent?.trim() || ""),
      explicit: items.map(item =>
        item.classList.contains("ts-identity-bookmark-explicit")),
      empty: Boolean(document.querySelector(
        "#settings-dialog .ts-identity-no-bookmarks",
      )),
    };
  });
}

async function selectIdentity(page, uuid) {
  await page.locator(".settings-identity-expand-button").click();
  const item = page.locator(
    `[data-settings-identity-picker] [data-identity-uuid="${uuid}"]`,
  );
  await item.waitFor({ state: "visible" });
  await item.click();
  await page.waitForFunction(
    expected => document.querySelector(
      `[data-settings-identity-picker] [data-identity-uuid="${expected}"]`,
    )?.getAttribute("aria-selected") === "true",
    uuid,
  );
}

async function main() {
  fs.mkdirSync(outputDir, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const context = await browser.newContext({
    viewport: { width: 1024, height: 625 },
    deviceScaleFactor: 1.5,
    locale: "zh-CN",
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", error => consoleErrors.push(error.message));

  await page.goto(origin + "/", {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  await page.evaluate(({ identities, bookmarks }) => {
    localStorage.setItem("tsweb_identity_store_v1", JSON.stringify(identities));
    localStorage.setItem("tsweb_identity", "synthetic-active-private-identity");
    localStorage.setItem("tsweb_directory_bookmarks_v1", JSON.stringify(bookmarks));
  }, { identities: identityStore, bookmarks: bookmarkStore });
  await page.reload({ waitUntil: "domcontentloaded" });

  await page.locator("[data-open-settings]").first().click();
  await page.locator("#settings-dialog").waitFor({ state: "visible" });
  await page.locator('[data-setting-tab="identity"]').click();
  await page.locator('[data-setting-page="identity"]').waitFor({ state: "visible" });

  const active = await bookmarkSnapshot(page);
  assert(
    active.names.join("|") === "Active room",
    `Active identity bookmarks were ${JSON.stringify(active.names)}`,
  );
  assert(
    active.explicit.join("|") === "true",
    "Active room was not marked as explicitly bound.",
  );

  await selectIdentity(page, "identity-default");
  await page.waitForFunction(() =>
    document.querySelector("[data-settings-identity-name]")
      ?.textContent?.trim() === "Default identity");
  const defaultValue = await bookmarkSnapshot(page);
  assert(
    defaultValue.names.join("|") === "Unbound legacy|Default room",
    `Default identity bookmarks were ${JSON.stringify(defaultValue.names)}`,
  );
  assert(
    defaultValue.explicit.join("|") === "false|true",
    `Default identity explicit flags were ${JSON.stringify(defaultValue.explicit)}`,
  );

  await selectIdentity(page, "identity-none");
  await page.waitForFunction(() =>
    document.querySelector("[data-settings-identity-name]")
      ?.textContent?.trim() === "No bookmarks");
  const noneValue = await bookmarkSnapshot(page);
  assert(noneValue.names.length === 0, "Unrelated identity exposed a bookmark.");
  assert(noneValue.empty, "The native empty bookmark state was not rendered.");

  await selectIdentity(page, "identity-active");
  await page.waitForFunction(() =>
    document.querySelector("[data-settings-identity-name]")
      ?.textContent?.trim() === "Active identity");

  const storagePage = await context.newPage();
  await storagePage.goto(origin + "/", {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  await storagePage.evaluate(() => {
    localStorage.setItem(
      "tsweb_directory_bookmarks_v1",
      JSON.stringify({
        server: [
          { id: "5", name: "Cross tab active", identityId: "identity-active" },
          { id: "6", name: "Cross tab default", identityId: "identity-default" },
        ],
      }),
    );
  });
  await page.waitForFunction(() =>
    [...document.querySelectorAll("#settings-dialog .ts-identity-bookmark")]
      .map(item => item.textContent?.trim()).join("|") === "Cross tab active");
  const synced = await bookmarkSnapshot(page);
  assert(synced.names.join("|") === "Cross tab active", "Storage sync failed.");
  assert(synced.explicit.join("|") === "true", "Synced bookmark lost its explicit flag.");

  await page.screenshot({ path: screenshotPath });
  const result = {
    origin,
    viewport: await page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: window.devicePixelRatio,
    })),
    active,
    defaultValue,
    noneValue,
    synced,
    consoleErrors,
    screenshot: screenshotPath,
    passed: consoleErrors.length === 0,
  };
  fs.writeFileSync(resultPath, JSON.stringify(result, null, 2));
  if (!result.passed) throw new Error("Browser console contained errors.");
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  await browser.close();
}

main().catch(error => {
  process.stderr.write(String(error.stack || error) + "\n");
  process.exitCode = 1;
});
