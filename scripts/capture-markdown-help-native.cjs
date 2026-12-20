const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("E:/Workspace/Brokeyuan/Web/cs2hub/node_modules/playwright-core");

const outputPath = path.resolve(
  __dirname,
  "..",
  "artifacts",
  "ts6-markdown-native-examples.json",
);

function captureExamples() {
  const examples = Array.from(
    document.querySelectorAll(".ts-chat-markdown-help-card"),
    (card, index) => ({
      index,
      title: card.querySelector(".ts-chat-markdown-help-card-title")?.textContent.trim() || "",
      html: card.querySelector(".ts-chat-markdown-help-example")?.innerHTML || "",
    }),
  );

  return {
    language: document.documentElement.lang || "",
    examples,
  };
}

(async () => {
  const nativeBrowser = await chromium.connectOverCDP("http://127.0.0.1:39728");
  try {
    const pages = nativeBrowser.contexts().flatMap(context => context.pages());
    const settingsPage = pages.find(page => page.url().includes("/settings"));
    if (!settingsPage) throw new Error("Native TeamSpeak settings page is unavailable");
    let settingsCardCount = await settingsPage.evaluate(
      () => document.querySelectorAll(".ts-chat-markdown-help-card").length,
    ).catch(() => 0);
    if (settingsCardCount === 0) {
      const chatNavigation = settingsPage.locator("li.tsv-item").filter({ hasText: /^(聊天|Chat)$/ });
      if (await chatNavigation.count()) await chatNavigation.last().click();
      const markdownEntry = settingsPage.locator(".ts-chat-markdown-help-entry");
      await markdownEntry.waitFor({ state: "attached", timeout: 10_000 });
      await markdownEntry.click();
      await settingsPage.waitForFunction(
        () => document.querySelectorAll(".ts-chat-markdown-help-card").length === 37,
      );
      settingsCardCount = 37;
    }
    const pageStates = await Promise.all(pages.map(async page => ({
      page,
      url: page.url(),
      cardCount: await page.evaluate(
        () => document.querySelectorAll(".ts-chat-markdown-help-card").length,
      ).catch(() => -1),
    })));
    const nativePage = pageStates
      .filter(state => state.cardCount === 37)
      .sort((left, right) => Number(right.url.includes("/settings")) - Number(left.url.includes("/settings")))[0]
      ?.page;
    if (!nativePage) {
      throw new Error(
        `Native Markdown help page is unavailable: ${pageStates
          .map(state => `${state.url} (${state.cardCount} cards)`)
          .join(", ")}`,
      );
    }
    const capture = await nativePage.evaluate(captureExamples);
    if (capture.examples.length !== 37) {
      throw new Error(`Expected 37 Markdown examples, captured ${capture.examples.length}`);
    }
    const incomplete = capture.examples.filter(example => !example.html);
    if (incomplete.length) {
      throw new Error(
        `Native Markdown examples are incomplete: ${incomplete
          .map(example => `${example.index}:${example.title || "untitled"}`)
          .join(", ")}`,
      );
    }
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, JSON.stringify(capture, null, 2));
    console.log(JSON.stringify({
      outputPath,
      language: capture.language,
      count: capture.examples.length,
      totalHtmlLength: capture.examples.reduce((total, example) => total + example.html.length, 0),
    }, null, 2));
  } finally {
    await nativeBrowser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
