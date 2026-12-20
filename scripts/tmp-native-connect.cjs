const fs = require("node:fs");
const {
  chromium,
} = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");

async function main() {
  const browser = await chromium.connectOverCDP("http://127.0.0.1:39728");
  try {
    const page = browser.contexts()
      .flatMap(context => context.pages())
      .find(candidate => candidate.url().startsWith("tsui://"));
    if (!page) throw new Error("TeamSpeak Client UI page was not found");

    const address = page.locator('input[placeholder="IP / 域 / 服务器昵称"]');
    await address.waitFor({ state: "visible" });
    await address.fill("127.0.0.1:19985");
    await address.press("Enter");
    await page.waitForTimeout(2500);
    await page.screenshot({ path: "artifacts/ts6-native-connect-isolated-current.png" });

    const state = await page.evaluate(() => {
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
          text: element.textContent.trim().replace(/\s+/g, " ").slice(0, 240),
          value: "value" in element ? element.value : undefined,
          placeholder: element.getAttribute("placeholder"),
          role: element.getAttribute("role"),
          ariaLabel: element.getAttribute("aria-label"),
          title: element.getAttribute("title"),
          rect: [rect.x, rect.y, rect.width, rect.height],
        };
      };
      return {
        href: location.href,
        inputs: [...document.querySelectorAll("input, textarea")]
          .filter(visible)
          .map(describe),
        buttons: [...document.querySelectorAll("button, [role=button], .tsv-button")]
          .filter(visible)
          .map(describe),
        dialogs: [...document.querySelectorAll(
          "dialog, [role=dialog], .ts-modal, .ts-dialog",
        )].filter(visible).map(dialog => ({
          ...describe(dialog),
          html: dialog.outerHTML.slice(0, 12000),
        })),
        leaves: [...document.querySelectorAll("body *")]
          .filter(element =>
            element.childElementCount === 0 &&
            visible(element) &&
            element.textContent.trim()
          )
          .map(describe)
          .slice(0, 200),
      };
    });
    fs.writeFileSync(
      "artifacts/ts6-native-connect-isolated-current.json",
      `${JSON.stringify(state, null, 2)}\n`,
    );
    console.log(JSON.stringify({
      href: state.href,
      inputs: state.inputs,
      buttons: state.buttons,
      dialogs: state.dialogs.map(dialog => ({
        className: dialog.className,
        text: dialog.text,
        rect: dialog.rect,
      })),
    }, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
