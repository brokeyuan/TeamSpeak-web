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
    const { createPermissionGroupsWorkspace } = await import(
      "/js/permission-groups-workspace.js"
    );
    const fixture = window.__permissionGroupsFixture = {
      permissionReads: [],
      memberReads: [],
      memberRemovals: [],
      members: [
        { databaseId: "41", nickname: "Member Alpha", uid: "member-alpha" },
        { databaseId: "42", nickname: "Member Beta", uid: "member-beta" },
      ],
    };
    const serverGroups = [
      { id: "1", name: "Server Guests", sortId: "0", isDefault: true },
      { id: "7", name: "Member", sortId: "10" },
      { id: "8", name: "Navigation One", sortId: "20" },
      { id: "9", name: "Navigation Two", sortId: "21" },
    ];
    const channelGroups = [
      { id: "5", name: "Channel Guests", sortId: "0", isDefault: true },
      { id: "6", name: "Operators", sortId: "10" },
    ];
    const capabilities = {
      list: true,
      create: true,
      rename: true,
      delete: true,
      setDefault: true,
      setDefaultChannelAdmin: true,
      listMembers: true,
      removeMembers: true,
    };
    const container = document.createElement("div");
    container.id = "permission-groups-fixture";
    document.body.replaceChildren(container);

    const workspace = createPermissionGroupsWorkspace({
      container,
      language: "en",
      api: {
        readGroups: async kind => ({
          groups: kind === "channelGroup" ? channelGroups : serverGroups,
          capabilities,
          defaultGroupIds: {
            serverDefaultGroupId: 1,
            channelDefaultGroupId: 5,
            channelAdminGroupId: null,
          },
        }),
        readPermissions: async (kind, id) => {
          fixture.permissionReads.push({ kind, id: String(id) });
          return {
            report: {
              scope: kind,
              groupId: id,
              canList: true,
              editable: true,
              supportsFlags: kind === "serverGroup",
              permissionModifyPower: 75,
              categories: [],
              rows: [],
            },
          };
        },
        writePermission: async () => ({}),
        readGroupMembers: async (kind, id) => {
          fixture.memberReads.push({ kind, id: String(id) });
          return {
            members: fixture.members.map(member => ({ ...member })),
            capabilities: { removeMembers: true },
          };
        },
        removeGroupMember: async (kind, id, databaseId) => {
          fixture.memberRemovals.push({ kind, id: String(id), databaseId: String(databaseId) });
          fixture.members = fixture.members.filter(
            member => String(member.databaseId) !== String(databaseId),
          );
          return {};
        },
        createGroup: async () => ({ groups: serverGroups }),
        renameGroup: async () => ({ groups: serverGroups }),
        deleteGroup: async () => ({ groups: serverGroups }),
        setDefaultGroup: async () => ({ groups: serverGroups }),
        watchPermissionGroups: () => true,
        notifyError: () => {},
      },
    });
    window.__permissionGroupsWorkspace = workspace;
    await workspace.load();
  });

  const root = page.locator(".permission-groups-workspace");
  await root.locator('[data-kind="serverGroup"] [data-group-id="7"]').click();
  await page.waitForFunction(() =>
    document.querySelector(".permission-groups-workspace")?.dataset.view === "details"
  );
  const heading = root.locator(".server-permissions-heading h2");
  assert.equal(await heading.textContent(), "Member");
  await root.locator(".server-permissions-group-navigation").click();
  const navigation = page.locator(".server-permissions-popup-menu");
  await navigation.waitFor();
  assert.deepEqual(
    (await navigation.getByRole("menuitem").allTextContents()).map(value => value.trim()),
    ["Member", "Navigation One", "Navigation Two"],
  );
  await navigation.getByRole("menuitem", { name: "Navigation One", exact: true }).click();
  await page.waitForFunction(() =>
    document.querySelector(".permission-groups-workspace .server-permissions-heading h2")
      ?.textContent === "Navigation One"
  );
  assert.deepEqual(
    await page.evaluate(() => window.__permissionGroupsFixture.permissionReads),
    [
      { kind: "serverGroup", id: "7" },
      { kind: "serverGroup", id: "8" },
    ],
  );

  await root.locator(".server-permissions-back").click();
  await root.locator('[data-kind="serverGroup"] [data-group-id="7"]').click();
  await page.waitForFunction(() =>
    document.querySelector(".permission-groups-workspace")?.dataset.view === "details"
  );
  const membersButton = root.locator(".server-permissions-members-button");
  await membersButton.getByText("Members (2)", { exact: true }).waitFor();
  await membersButton.click();
  await page.waitForFunction(() =>
    document.querySelector(".permission-groups-workspace")?.dataset.view === "members"
  );
  assert.equal(await root.locator(".permission-group-member").count(), 2);
  const search = root.locator(".permission-groups-native-search-input");
  await search.fill("Beta");
  assert.deepEqual(
    await root.locator(".permission-group-member").allTextContents(),
    ["Member Beta"],
  );
  await search.fill("member-beta");
  assert.deepEqual(
    await root.locator(".permission-group-member").allTextContents(),
    ["Member Beta"],
  );
  await search.fill("");
  const beta = root.locator('.permission-group-member[data-database-id="42"]');
  await beta.click({ button: "right" });
  const memberMenu = page.locator(".server-permissions-popup-menu");
  await memberMenu.getByRole("menuitem", { name: "Remove", exact: true }).click();
  const confirmation = page.locator(".permission-group-confirmation");
  await confirmation.getByRole("button", { name: "Confirm", exact: true }).click();
  await beta.waitFor({ state: "detached" });
  assert.deepEqual(
    await page.evaluate(() => window.__permissionGroupsFixture.memberRemovals),
    [{ kind: "serverGroup", id: "7", databaseId: "42" }],
  );
  assert.deepEqual(pageErrors, []);

  console.log(JSON.stringify({
    pageUrl,
    navigationOrderFollowsNativeCatalogue: true,
    navigationSwitchReloadedExactGroup: true,
    memberCountMatchesLoadedMembers: true,
    memberSearchUsesNicknameSubstringAndExactUid: true,
    memberRemovalUsesLoadedCapability: true,
    pageErrors,
  }, null, 2));
} finally {
  await browser.close();
}
