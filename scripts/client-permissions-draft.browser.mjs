import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");

const pageUrl = process.argv[2] ?? "http://127.0.0.1:18994/";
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
    viewport: { width: 1024, height: 626 },
    deviceScaleFactor: 1.25,
  });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.stack ?? error.message));
  await page.goto(pageUrl, { waitUntil: "domcontentloaded" });

  await page.evaluate(async () => {
    const { createClientPermissions } = await import("/js/client-permissions.js");
    const source = {
      canListPermissions: true,
      editable: true,
      rows: [
        {
          id: "i_client_private_textmessage_power",
          name: "i_client_private_textmessage_power",
          value: null,
          negated: false,
          skip: false,
        },
        {
          id: "i_icon_id",
          name: "i_icon_id",
          value: null,
          negated: false,
          skip: false,
        },
        {
          id: "b_client_info_view",
          name: "b_client_info_view",
          value: null,
          negated: false,
          skip: false,
        },
      ],
    };
    const fixture = window.__clientPermissionsFixture = {
      source,
      writes: [],
      notifications: [],
      rowMenus: [],
      iconPickers: [],
      readCount: 0,
      failNextWrite: false,
    };
    const report = () => ({
      canListPermissions: source.canListPermissions,
      editable: source.editable,
      rows: source.rows.map(row => ({ ...row })),
      catalog: source.rows.map(({ id, name }) => ({ id, name })),
      granted: source.rows
        .filter(row => row.value !== null && row.value !== undefined)
        .map(row => ({ ...row })),
    });
    const component = createClientPermissions({
      client: { nickname: "Client Permissions Draft QA" },
      scope: "client",
      language: "en",
      targetTitle: "Client Permissions Draft QA",
      targetIcon: "contacts",
      read: async () => {
        fixture.readCount += 1;
        return { report: report() };
      },
      write: async (_client, _scope, edit) => {
        fixture.writes.push({ ...edit });
        if (fixture.failNextWrite) {
          fixture.failNextWrite = false;
          return { error: "TS3 rejected the isolated permission edit" };
        }
        const row = source.rows.find(candidate => candidate.id === edit.id);
        if (row) {
          row.value = edit.value;
          row.negated = edit.negated ?? false;
          row.skip = edit.skip ?? false;
        }
        return {};
      },
      openRowMenu(_event, actions) {
        fixture.rowMenus.push(actions);
      },
      openOptionsMenu() {},
      chooseIcon(anchor, current, select, point, cancel) {
        fixture.iconPickers.push({ anchor, current, select, point, cancel });
      },
      showIcon() {},
      notify(message, tag) {
        fixture.notifications.push({ message, tag });
      },
    });
    window.__clientPermissionsComponent = component;
    document.body.replaceChildren(component.panel);
    await component.load();
  });

  const panel = page.locator(".ts-permission-details");
  const integerRow = panel.locator(
    '[data-permission-id="i_client_private_textmessage_power"]',
  );
  const iconRow = panel.locator('[data-permission-id="i_icon_id"]');
  const search = panel.getByRole("textbox", { name: "Search", exact: true });
  const options = panel.getByRole("button", {
    name: "Permission options",
    exact: true,
  });

  await integerRow.waitFor();
  assert.equal(await options.count(), 1);
  assert.equal(await search.count(), 1);
  assert.equal(
    await integerRow.locator('[data-permission-action="add"]').count(),
    1,
  );

  await search.fill("info_view");
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  await integerRow.waitFor();

  await integerRow.dblclick();
  assert.equal(await integerRow.getAttribute("data-assigned"), "true");
  assert.equal(await integerRow.locator(".server-permissions-value-input").inputValue(), "1");
  assert.equal(
    await integerRow.locator('[data-permission-action="remove"]').count(),
    1,
  );
  await integerRow.click({ button: "right" });
  const draftMenu = await page.evaluate(() => {
    const menu = window.__clientPermissionsFixture.rowMenus.at(-1);
    return menu.map(action => action.kind);
  });
  assert.deepEqual(draftMenu.slice(0, 2), ["remove", "copy"]);
  await page.evaluate(() => {
    const menu = window.__clientPermissionsFixture.rowMenus.at(-1);
    menu.find(action => action.kind === "remove").action();
  });
  assert.equal(await integerRow.getAttribute("data-assigned"), "false");
  assert.equal(
    await page.evaluate(() => window.__clientPermissionsFixture.writes.length),
    0,
  );

  await page.evaluate(() => {
    window.__clientPermissionsFixture.failNextWrite = true;
  });
  await integerRow.dblclick();
  const valueInput = integerRow.locator(".server-permissions-value-input");
  await valueInput.fill("17");
  await valueInput.blur();
  await page.waitForFunction(() =>
    window.__clientPermissionsFixture.notifications.some(notification =>
      notification.message === "TS3 rejected the isolated permission edit",
    ),
  );
  assert.equal(await integerRow.getAttribute("data-assigned"), "false");
  assert.equal(
    await page.evaluate(() => window.__clientPermissionsFixture.readCount),
    1,
  );
  assert.deepEqual(
    await page.evaluate(() => window.__clientPermissionsFixture.notifications.at(-1)),
    {
      message: "TS3 rejected the isolated permission edit",
      tag: "client-permissions",
    },
  );

  await iconRow.hover();
  await page.waitForTimeout(150);
  await iconRow.locator('[data-permission-action="add"]').click();
  assert.equal(await iconRow.getAttribute("data-assigned"), "false");
  assert.equal(
    await page.evaluate(() => window.__clientPermissionsFixture.iconPickers.length),
    1,
  );
  assert.equal(
    await page.evaluate(() => window.__clientPermissionsFixture.writes.length),
    1,
  );
  await page.evaluate(() => {
    window.__clientPermissionsFixture.iconPickers.at(-1).cancel();
  });
  assert.equal(await iconRow.getAttribute("data-assigned"), "false");
  assert.equal(
    await page.evaluate(() => window.__clientPermissionsFixture.writes.length),
    1,
  );

  await iconRow.hover();
  await page.waitForTimeout(150);
  await iconRow.locator('[data-permission-action="add"]').click();
  await page.evaluate(() => {
    window.__clientPermissionsFixture.iconPickers.at(-1).select(11);
  });
  await page.waitForFunction(() =>
    window.__clientPermissionsFixture.writes.at(-1)?.value === 11,
  );
  assert.deepEqual(
    await page.evaluate(() => window.__clientPermissionsFixture.writes.at(-1)),
    {
      id: "i_icon_id",
      value: 11,
      negated: false,
      skip: false,
    },
  );

  await page.evaluate(async () => {
    const fixture = window.__clientPermissionsFixture;
    const row = fixture.source.rows.find(candidate => candidate.id === "i_icon_id");
    row.value = 42;
    row.negated = true;
    row.skip = true;
    await window.__clientPermissionsComponent.load();
  });
  await iconRow.locator(".ts-permission-value .tsv-action").click();
  await page.evaluate(() => {
    window.__clientPermissionsFixture.iconPickers.at(-1).select(77);
  });
  await page.waitForFunction(() =>
    window.__clientPermissionsFixture.writes.at(-1)?.value === 77,
  );
  assert.deepEqual(
    await page.evaluate(() => window.__clientPermissionsFixture.writes.at(-1)),
    {
      id: "i_icon_id",
      value: 77,
      negated: true,
      skip: true,
    },
  );

  await page.evaluate(async () => {
    window.__clientPermissionsFixture.source.editable = false;
    await window.__clientPermissionsComponent.load();
  });
  await integerRow.waitFor();
  assert.equal(await integerRow.getAttribute("aria-readonly"), "true");
  assert.equal(
    await integerRow.locator('[data-permission-action="add"]').count(),
    0,
  );
  assert.equal(
    await iconRow.locator(".ts-permission-value .tsv-action").isDisabled(),
    true,
  );
  await panel.getByText(
    "You can view these permissions, but the server does not allow you to edit them.",
  ).waitFor();
  await integerRow.click({ button: "right" });
  assert.deepEqual(
    await page.evaluate(() => {
      const menu = window.__clientPermissionsFixture.rowMenus.at(-1);
      return menu.map(action => action.kind);
    }),
    ["copy"],
  );

  await page.evaluate(async () => {
    window.__clientPermissionsFixture.source.canListPermissions = false;
    await window.__clientPermissionsComponent.load();
  });
  await panel.getByText("You do not have permission to list these permission entries.").waitFor();
  assert.equal(await search.count(), 0);
  assert.equal(await options.count(), 0);
  assert.deepEqual(pageErrors, []);

  console.log(JSON.stringify({
    pageUrl,
    editableFalseOperationsHidden: true,
    editableFalseMenuCopyOnly: true,
    numericDraftGrantedImmediately: true,
    numericDraftRemoveDidNotWrite: true,
    numericWriteFailureReloaded: true,
    numericWriteFailureNotified: true,
    iconDraftNotGrantedBeforeSelection: true,
    iconDraftCancelDidNotWrite: true,
    iconSelectionWroteOnlyAfterChoose: true,
    iconSelectionPreservedFlags: true,
    canListFalseHidesControls: true,
    searchEscapeCleared: true,
    pageErrors,
  }, null, 2));
} finally {
  await browser.close();
}
