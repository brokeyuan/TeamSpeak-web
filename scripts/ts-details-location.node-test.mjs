import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  TOOLTIP_DISTANCE_PX,
  TOOLTIP_SHOW_DELAY_MS,
  TOOLTIP_TRANSITION_MS,
  channelBannerUrl,
  channelVoiceIsEncrypted,
  createChannelBannerLifecycle,
  detailsSummaryIcons,
  formatRegionName,
  memberAvatarUrl,
  memberUserTag,
  positionTooltip,
  resolveChannelBannerSource,
  safeMediaUrl,
  visualBadgeEntries,
} from "../public/js/ts-details.js";

const root = new URL("../", import.meta.url);
const [main, icons, styles, detailsCss, detailsSource, html] = await Promise.all([
  readFile(new URL("public/js/main.js", root), "utf8"),
  readFile(new URL("public/ts-icons.svg", root), "utf8"),
  readFile(new URL("public/css/style.css", root), "utf8"),
  readFile(new URL("public/css/ts-details.css", root), "utf8"),
  readFile(new URL("public/js/ts-details.js", root), "utf8"),
  readFile(new URL("public/index.html", root), "utf8"),
]);

class FakeBannerClassList {
  constructor() {
    this.values = new Set();
  }

  add(value) {
    this.values.add(value);
  }

  remove(value) {
    this.values.delete(value);
  }

  contains(value) {
    return this.values.has(value);
  }
}

class FakeBannerElement {
  constructor() {
    this.classList = new FakeBannerClassList();
    this.hidden = false;
    this.isConnected = true;
    this.listeners = new Map();
    this.src = "";
  }

  addEventListener(type, listener, options = {}) {
    const entries = this.listeners.get(type) ?? [];
    entries.push({ listener, once: options?.once === true });
    this.listeners.set(type, entries);
  }

  removeEventListener(type, listener) {
    const entries = this.listeners.get(type) ?? [];
    this.listeners.set(type, entries.filter(entry => entry.listener !== listener));
  }

  dispatchEvent(type) {
    for (const entry of [...(this.listeners.get(type) ?? [])]) {
      if (entry.once) this.removeEventListener(type, entry.listener);
      entry.listener({ target: this, type });
    }
  }
}

function createBannerElements() {
  return {
    hero: new FakeBannerElement(),
    image: new FakeBannerElement(),
  };
}

test("uses the native layered icon contract in channel details", () => {
  const capacityModel = {
    countChannelOccupants: clients => clients.length,
    describeChannelCapacity: () => ({
      iconLayers: [
        { id: "channel_red", nativeName: "channel-red" },
        { id: "channel_status_full", nativeName: "channel-status-full" },
      ],
    }),
  };
  assert.deepEqual(
    Array.from(detailsSummaryIcons("channel", { conversation: [{}, {}] }, capacityModel)),
    [
      { id: "channel_red", nativeName: "channel-red" },
      { id: "channel_status_full", nativeName: "channel-status-full" },
    ],
  );
  assert.deepEqual(
    Array.from(detailsSummaryIcons("member", {}, capacityModel)),
    [{ id: "client_placeholder", nativeName: "client-placeholder" }],
  );
});

test("formats member country codes using the active UI language", () => {
  assert.equal(formatRegionName("DE", "en"), "Germany");
  assert.equal(formatRegionName("DE", "zh-CN"), "德国");
  assert.equal(formatRegionName("CN", "en"), "China");
  assert.equal(formatRegionName("CN", "zh-CN"), "中国");
  assert.equal(formatRegionName("unknown", "en"), "unknown");
  assert.equal(formatRegionName("", "zh-CN"), "");
});

test("accepts browser-loadable media and rejects native or script schemes", () => {
  assert.equal(safeMediaUrl("https://example.test/avatar.png"), "https://example.test/avatar.png");
  assert.equal(safeMediaUrl("/icons/group.svg"), "/icons/group.svg");
  assert.equal(safeMediaUrl("//example.test/banner.jpg"), "https://example.test/banner.jpg");
  assert.equal(safeMediaUrl("tsic://avatar/12"), "");
  assert.equal(safeMediaUrl("ts3image:avatar/12"), "");
  assert.equal(safeMediaUrl("javascript:alert(1)"), "");
  assert.match(safeMediaUrl("data:image/png;base64,iVBORw0KGgo=", { allowDataImage: true }), /^data:image\/png/);
  assert.equal(safeMediaUrl("data:image/svg+xml,<svg/>", { allowDataImage: true }), "");
});

test("resolves avatar, banner and badge media without fabricating native URLs", () => {
  assert.equal(memberAvatarUrl({
    avatarUrl: "javascript:alert(1)",
    myTeamSpeakAvatar: "tsic://opaque",
  }), "");
  assert.equal(memberAvatarUrl({
    myTeamSpeakAvatar: "https://example.test/myts.png",
  }), "https://example.test/myts.png");
  assert.equal(memberAvatarUrl({
    myTeamSpeakAvatar: "2,https://example.test/myts.png",
  }), "https://example.test/myts.png");
  assert.equal(memberAvatarUrl({
    properties: { myteamspeakAvatar: "0,https://example.test/away.png,1,https://example.test/online.png" },
  }), "https://example.test/away.png");
  assert.equal(memberAvatarUrl({
    myTeamSpeakAvatar: "2,tsic://avatar/hash",
  }), "");
  assert.equal(channelBannerUrl({
    bannerGfxUrl: "https://example.test/channel.png",
  }), "https://example.test/channel.png?ts-frame=1");
  assert.equal(channelBannerUrl({
    bannerGfxUrl: "https://example.test/channel.png?size=large&ts-frame=1",
  }), "https://example.test/channel.png?size=large&ts-frame=1");
  assert.equal(channelBannerUrl({
    bannerGfxUrl: "https://example.test/channel.webp?size=large",
  }, { animated: true }), "https://example.test/channel.webp?size=large");
  assert.deepEqual(visualBadgeEntries({
    badges: [
      "7da2a3d4-badge-uuid",
      "https://example.test/badge.png",
      { uuid: "catalog-id", detailed_url: "https://example.test/detailed.png", description: "Founder" },
    ],
  }), [
    { id: "badge-1", url: "https://example.test/badge.png", title: "" },
    { id: "catalog-id", url: "https://example.test/detailed.png", title: "Founder" },
  ]);
});

test("reads the verified user tag only for clients with a server myTeamSpeak id", () => {
  assert.equal(memberUserTag({
    hasMyTeamSpeak: true,
    metaData: '{"tag":"Brokeyuan@myteamspeak.com","myts_token":"token"}',
  }), "Brokeyuan@myteamspeak.com");
  assert.equal(memberUserTag({
    myTeamSpeakId: "Aa5wsd6fEdhji8VCO61hQQ+bGvpmMm6hcBDDUdzWNSmE",
    properties: { metaData: '{\\"tag\\":\\"Brokeyuan@myteamspeak.com\\"}' },
  }), "Brokeyuan@myteamspeak.com");
  assert.equal(memberUserTag({
    myTeamSpeakId: "",
    properties: { myteamspeakId: "Aa5wsd6fEdhji8VCO61hQQ+bGvpmMm6hcBDDUdzWNSmE", metaData: '{"tag":"Brokeyuan@myteamspeak.com"}' },
  }), "Brokeyuan@myteamspeak.com");
  assert.equal(memberUserTag({
    hasMyTeamSpeak: true,
    userTag: "Brokeyuan@myteamspeak.com",
  }), "Brokeyuan@myteamspeak.com");
  assert.equal(memberUserTag({
    metaData: '{"tag":"Brokeyuan@myteamspeak.com"}',
  }), "");
  assert.equal(memberUserTag({
    hasMyTeamSpeak: true,
    metaData: '{"tag":"not a matrix address"}',
  }), "");
});

test("resolves private channel banners through the bridge with static-frame semantics", async () => {
  const calls = [];
  const resolver = async (channel, { animated }) => {
    calls.push({ channelId: channel.id, animated });
    return { url: "/api/channel-file/0123456789abcdef0123456789abcdef" };
  };
  const channel = { id: "42", bannerGfxUrl: "ts3image://art/banner.gif" };

  assert.deepEqual(
    await resolveChannelBannerSource(channel, { resolveBannerUrl: resolver }),
    {
      url: "/api/channel-file/0123456789abcdef0123456789abcdef?ts-frame=1",
      cancel: null,
    },
  );
  assert.deepEqual(
    await resolveChannelBannerSource(channel, { animated: true, resolveBannerUrl: resolver }),
    {
      url: "/api/channel-file/0123456789abcdef0123456789abcdef",
      cancel: null,
    },
  );
  assert.deepEqual(calls, [
    { channelId: "42", animated: false },
    { channelId: "42", animated: true },
  ]);
});

test("rejects unsafe banner protocols before and after bridge resolution", async () => {
  let resolverCalled = false;
  assert.equal(await resolveChannelBannerSource({
    bannerGfxUrl: "javascript:alert(1)",
  }, {
    resolveBannerUrl() {
      resolverCalled = true;
    },
  }), null);
  assert.equal(resolverCalled, false);

  let cancelled = false;
  assert.equal(await resolveChannelBannerSource({
    bannerGfxUrl: "ts3image://art/banner.png",
  }, {
    resolveBannerUrl() {
      return {
        url: "javascript:alert(1)",
        cancel() {
          cancelled = true;
        },
      };
    },
  }), null);
  assert.equal(cancelled, true);
});

test("keeps the latest banner request and restores the cached static frame", async () => {
  const { hero, image } = createBannerElements();
  const pending = [];
  const controller = createChannelBannerLifecycle({
    channel: { id: "42", bannerGfxUrl: "ts3image://art/banner.gif" },
    hero,
    image,
    bindEvents: false,
    resolveBannerUrl(channel, { animated }) {
      return new Promise(resolve => pending.push({ animated, resolve }));
    },
  });
  const initialStatic = controller.settle();
  const firstAnimated = controller.showAnimated();
  assert.equal(pending[0].animated, false);
  assert.equal(pending[1].animated, true);

  pending[1].resolve({ url: "/api/channel-file/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" });
  await firstAnimated;
  assert.equal(image.src, "/api/channel-file/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  image.dispatchEvent("load");
  assert.equal(hero.classList.contains("has-banner-image"), true);

  let cancelledInitial = false;
  pending[0].resolve({
    url: "/api/channel-file/11111111111111111111111111111111",
    cancel() {
      cancelledInitial = true;
    },
  });
  await initialStatic;
  assert.equal(cancelledInitial, true);
  assert.equal(image.src, "/api/channel-file/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");

  const staticRequest = controller.showStatic();
  pending[2].resolve({ url: "/api/channel-file/22222222222222222222222222222222" });
  await staticRequest;
  assert.equal(image.src, "/api/channel-file/22222222222222222222222222222222?ts-frame=1");
  image.dispatchEvent("load");

  const staleAnimated = controller.showAnimated();
  await controller.showStatic();
  assert.equal(image.src, "/api/channel-file/22222222222222222222222222222222?ts-frame=1");
  let cancelledAnimated = false;
  pending[3].resolve({
    url: "/api/channel-file/33333333333333333333333333333333",
    cancel() {
      cancelledAnimated = true;
    },
  });
  await staleAnimated;
  assert.equal(cancelledAnimated, true);
  assert.equal(image.src, "/api/channel-file/22222222222222222222222222222222?ts-frame=1");
  assert.equal(hero.classList.contains("has-banner-pending"), false);
});

test("removes pending state when banner resolution falls back", async () => {
  const { hero, image } = createBannerElements();
  const controller = createChannelBannerLifecycle({
    channel: { id: "42", bannerGfxUrl: "ts3image://missing/banner.png" },
    hero,
    image,
    bindEvents: false,
    resolveBannerUrl() {
      return Promise.resolve(null);
    },
  });

  await controller.settle();
  assert.equal(hero.classList.contains("has-banner-pending"), false);
  assert.equal(hero.classList.contains("has-banner-image"), false);
  assert.equal(image.hidden, true);
});

test("cancels a resolved banner after the old channel view is unmounted", async () => {
  const { hero, image } = createBannerElements();
  let finish;
  let cancelled = false;
  const controller = createChannelBannerLifecycle({
    channel: { id: "42", bannerGfxUrl: "ts3image://art/banner.png" },
    hero,
    image,
    bindEvents: false,
    resolveBannerUrl() {
      return new Promise(resolve => {
        finish = resolve;
      });
    },
  });

  const settlement = controller.settle();
  image.isConnected = false;
  finish({
    url: "/api/channel-file/0123456789abcdef0123456789abcdef",
    cancel() {
      cancelled = true;
    },
  });
  await settlement;
  assert.equal(cancelled, true);
  assert.equal(image.src, "");
  assert.equal(hero.classList.contains("has-banner-image"), false);
});

test("matches the native channel codec encryption contract", () => {
  assert.equal(channelVoiceIsEncrypted({
    codecIsUnencrypted: false,
    codecEncryptionMode: 0,
  }), true);
  assert.equal(channelVoiceIsEncrypted({
    codecIsUnencrypted: false,
    codecEncryptionMode: 2,
  }), true);
  assert.equal(channelVoiceIsEncrypted({
    codecIsUnencrypted: true,
    codecEncryptionMode: 0,
  }), false);
  assert.equal(channelVoiceIsEncrypted({
    codecIsUnencrypted: true,
    codecEncryptionMode: 2,
  }), true);
  assert.equal(channelVoiceIsEncrypted({ encrypted: true }), true);
  assert.equal(TOOLTIP_SHOW_DELAY_MS, 350);
  assert.equal(TOOLTIP_DISTANCE_PX, 5);
  assert.equal(TOOLTIP_TRANSITION_MS, 150);
});

test("positions the native tooltip with top preference, flipping and viewport shifting", () => {
  assert.deepEqual(positionTooltip({
    targetRect: { left: 100, right: 140, top: 100, bottom: 120, width: 40, height: 20 },
    tooltipRect: { width: 80, height: 30 },
    viewportWidth: 800,
    viewportHeight: 600,
  }), {
    left: 80,
    top: 65,
    side: "top",
    arrowCenter: 40,
  });
  assert.deepEqual(positionTooltip({
    targetRect: { left: 100, right: 140, top: 2, bottom: 22, width: 40, height: 20 },
    tooltipRect: { width: 80, height: 30 },
    viewportWidth: 800,
    viewportHeight: 600,
  }), {
    left: 80,
    top: 27,
    side: "bottom",
    arrowCenter: 40,
  });
  assert.deepEqual(positionTooltip({
    targetRect: { left: 770, right: 790, top: 100, bottom: 120, width: 20, height: 20 },
    tooltipRect: { width: 80, height: 30 },
    viewportWidth: 800,
    viewportHeight: 600,
  }), {
    left: 720,
    top: 65,
    side: "top",
    arrowCenter: 60,
  });
});

test("wires ts3image channel banners through the channel-file bridge", () => {
  const resolverSource = main.slice(
    main.indexOf("function resolveChannelBannerUrl("),
    main.indexOf("function settleWorkspaceRequest(", main.indexOf("function resolveChannelBannerUrl(")),
  );
  assert.match(resolverSource, /startsWith\("ts3image:"\)/);
  assert.match(resolverSource, /parseTs3ImageSource\(source\)/);
  assert.match(resolverSource, /resolveServerImage\(/);
  assert.match(main, /resolveBannerUrl\(channel, options\)/);
  assert.match(detailsSource, /createChannelBannerLifecycle\(\{ channel: data, hero, image, resolveBannerUrl \}\)/);
});

test("uses the native channel information cards and delayed icon tooltip", () => {
  assert.match(detailsSource, /\["users", connectedCount\]/);
  assert.doesNotMatch(
    detailsSource,
    /Number\.parseInt\(connectedCount, 10\) === 1 \? "user" : "users"/,
  );
  assert.doesNotMatch(detailsSource, /tile\.title\s*=\s*title/);
  assert.match(detailsSource, /bindTooltip\(full\.firstElementChild/);
  assert.match(detailsSource, /Channel ID: \{id\}/);
  assert.match(detailsSource, /setTimeout\(show, TOOLTIP_SHOW_DELAY_MS\)/);
  assert.match(detailsSource, /document\.body \|\| document\.documentElement\)\.append\(popper\)/);
  assert.match(detailsSource, /v-popper__backdrop/);
  assert.match(detailsSource, /v-popper__wrapper/);
  assert.match(detailsSource, /v-popper__inner/);
  assert.match(detailsSource, /v-popper__arrow-container/);
  assert.match(detailsSource, /v-popper__arrow-outer/);
  assert.match(detailsSource, /v-popper__arrow-inner/);
  assert.match(detailsSource, /popper\.setAttribute\("aria-hidden", "false"\)/);
  assert.match(detailsSource, /positionTooltip\(\{/);
  assert.match(detailsSource, /previous\?\.dispatchEvent\(new Event\("tsdetailsdispose"\)\)/);
  assert.match(main, /codecEncryptionMode: state\.serverInfo\?\.codecEncryptionMode/);
  assert.match(detailsCss, /font:\s*450\s+15px\s+var\(--font\)/);
  assert.match(detailsCss, /background:\s*transparent/);
  assert.match(detailsCss, /padding:\s*8px 20px 0 10px/);
  assert.match(detailsCss, /width:\s*min\(var\(--tsv-readability-width,\s*640px\),\s*100%\)/);
  const readabilityRule = detailsCss.match(/\.ts-details__readability\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(readabilityRule, /padding-block:\s*0/);
  assert.match(detailsCss, /margin:\s*0 5px 4px/);
  assert.match(detailsCss, /padding:\s*8px 20px/);
  assert.match(detailsCss, /min-width:\s*180px/);
  assert.match(detailsCss, /flex-wrap:\s*wrap/);
  assert.match(detailsCss, /white-space:\s*pre-line/);
  const tooltipRule = detailsCss.match(/\.ts-details__tooltip-popper\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(tooltipRule, /left:\s*0/);
  assert.match(tooltipRule, /top:\s*0/);
  assert.match(tooltipRule, /z-index:\s*1000001/);
  assert.match(tooltipRule, /white-space:\s*pre-line/);
  assert.match(tooltipRule, /font-size:\s*var\(--tsv-font-size, 15px\)/);
  assert.doesNotMatch(tooltipRule, /pointer-events:\s*none/);
  const hiddenTooltipRule = detailsCss.match(
    /\.ts-details__tooltip-popper\[aria-hidden="true"\]\s*\{([^}]+)\}/,
  )?.[1] ?? "";
  assert.match(hiddenTooltipRule, /opacity:\s*0/);
  assert.match(hiddenTooltipRule, /transition:\s*opacity 150ms,\s*visibility 150ms/);
  assert.match(hiddenTooltipRule, /visibility:\s*hidden/);
  const tooltipInnerRule = detailsCss.match(
    /\.ts-details__tooltip-popper \.v-popper__inner\s*\{([^}]+)\}/,
  )?.[1] ?? "";
  assert.match(tooltipInnerRule, /padding:\s*var\(--tsv-padding-v-small, 4px\) var\(--tsv-padding-h-small, 10px\)/);
  assert.match(tooltipInnerRule, /background:\s*var\(--tsv-contrast-bg\)/);
  assert.match(tooltipInnerRule, /border-radius:\s*var\(--tsv-border-radius, 4px\)/);
  assert.match(tooltipInnerRule, /box-shadow:\s*none/);
  assert.match(tooltipInnerRule, /line-height:\s*19\.2px/);
  assert.match(detailsCss, /bottom:\s*-5px/);
  assert.match(detailsSource, /document\.addEventListener\("pointerdown", onPointerDown, true\)/);
  assert.match(detailsSource, /document\.addEventListener\("keydown", onKeyDown, true\)/);
  assert.match(detailsSource, /window\.addEventListener\("resize", onResize\)/);
  assert.match(detailsSource, /const onScroll = \(\) => \{[\s\S]*?hide\(\);[\s\S]*?\};/);
  assert.match(detailsSource, /target\.addEventListener\("focusin", \(\) => scheduleTooltip\(target\)\)/);
  assert.match(detailsSource, /target\.addEventListener\("focusout", hideTooltip\)/);
  assert.match(detailsSource, /event\.key === "Escape" \|\| event\.key === "Esc"/);
  assert.match(detailsSource, /classList\.add\("v-popper__popper--shown", "v-popper__popper--show-from"\)/);
  assert.match(detailsSource, /classList\.remove\("v-popper__popper--shown", "v-popper__popper--show-from"\)/);
  assert.match(detailsCss, /border-width:\s*5px 5px 0/);
});

test("detail views fill their pane and cap readable content at the native breakpoints", () => {
  assert.doesNotMatch(detailsCss, /(?:^|\s)width:\s*295px\b/);
  assert.match(detailsCss, /\.ts-details-content-view\s*\{\s*container: ts-detail \/ inline-size;/);
  const limits = [...detailsCss.matchAll(
    /@container ts-detail \(width > (\d+)px\)\s*\{\s*\.tsv-item-view\s*\{\s*--tsv-readability-width: (\d+)px;/g,
  )].map(([, width, limit]) => [Number(width), Number(limit)]);
  assert.deepEqual(limits, [[1000, 800], [1200, 1000], [1400, 1200], [1800, 1600]]);
});

test("member connection cards follow their own width and release the observer on disposal", () => {
  const observe = detailsSource.slice(
    detailsSource.indexOf("function observeMemberInfoGrid"),
    detailsSource.indexOf("function updateHost"),
  );
  assert.match(observe, /grid\.classList\.toggle\("small", grid\.clientWidth < 400\)/);
  assert.match(observe, /observer\.observe\(grid\)/);
  assert.match(observe, /"tsdetailsdispose", \(\) => observer\.disconnect\(\)/);
  assert.match(detailsCss, /\.tsv-server-info-grid\.small\s*\{\s*display:\s*inline-block;/);
});

test("matches the native channel detail card geometry", () => {
  const descriptionRule = detailsCss.match(/\.ts-details__compact-description\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(descriptionRule, /margin:\s*12px 5px 4px/);
  assert.match(descriptionRule, /padding:\s*8px 20px/);
  assert.match(descriptionRule, /border-radius:\s*15px/);

  const stripRule = detailsCss.match(/\.ts-details__info-strip\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(stripRule, /margin:\s*0 -5px 0 0/);

  const tileRule = detailsCss.match(/\.ts-details__info-tile\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(tileRule, /flex:\s*1 1 calc\(50% - 10px\)/);
  assert.match(tileRule, /margin:\s*4px 5px/);
  assert.match(tileRule, /border-radius:\s*10px/);

  const defaultBannerRule = detailsCss.match(/(?:^|\n)\.ts-details__default-banner\s*\{([^}]+)\}/m)?.[1] ?? "";
  assert.match(defaultBannerRule, /background:\s*transparent/);
  assert.match(defaultBannerRule, /border-radius:\s*10px/);
  assert.match(defaultBannerRule, /opacity:\s*1/);
  const defaultBannerIconRule = detailsCss.match(/(?:^|\n)\.ts-details__default-banner-icon\s*\{([^}]+)\}/m)?.[1] ?? "";
  assert.match(defaultBannerIconRule, /display:\s*none/);

  const infoLinesRule = detailsCss.match(/\.ts-details__info-lines\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(infoLinesRule, /flex:\s*1 1 120px/);
  assert.match(infoLinesRule, /padding-left:\s*10px/);

  const topicRule = detailsCss.match(/\.ts-details__compact-topic\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(topicRule, /min-width:\s*150px/);
  assert.match(topicRule, /max-width:\s*60%/);
  assert.match(topicRule, /padding:\s*4px 10px/);
  assert.match(topicRule, /border-radius:\s*10px/);
});

test("uses the native member banner and topic structure", () => {
  assert.match(
    detailsSource,
    /hero\.classList\.add\("ts-card", "ts-widget", "ts-widget-break", "full", "no-padding", "tsv-client-banner"\)/,
  );
  assert.match(
    detailsSource,
    /background\.classList\.add\("tsv-client-avatar-banner"\)/,
  );
  assert.match(
    detailsSource,
    /createElement\("div", "ts-textarea-inner tsv-server-info-topic-banner padding ts-details__compact-topic"\)/,
  );
  assert.doesNotMatch(
    detailsSource,
    /const locate = createElement\("button", "ts-details__locate shell-button"\)/,
  );

  const memberHeroRule = detailsCss.match(/\.ts-details__hero--member\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(memberHeroRule, /min-height:\s*80px/);
  assert.match(memberHeroRule, /padding:\s*0/);
  const defaultBannerRule = detailsCss.match(
    /\.ts-details__hero--member \.ts-details__default-banner\s*\{([^}]+)\}/,
  )?.[1] ?? "";
  assert.match(defaultBannerRule, /min-height:\s*80px/);
  assert.match(
    defaultBannerRule,
    /background:\s*linear-gradient\(to right, var\(--tsv-icon-tint\) 0, var\(--tsv-contrast-bg\) 100%\) border-box/,
  );
  assert.match(defaultBannerRule, /opacity:\s*\.3/);
  const memberAvatarRule = detailsCss.match(
    /\.ts-details__hero--member \.ts-details__avatar-banner\s*\{([^}]+)\}/,
  )?.[1] ?? "";
  assert.match(memberAvatarRule, /min-height:\s*80px/);
});

test("keeps the selected member detail when the native client leaves", () => {
  const leave = main.indexOf('case "clientLeave":');
  const capture = main.indexOf("const retainedDepartedDetail = captureDepartedWorkspaceMember(departed);", leave);
  const filter = main.indexOf("state.clients = state.clients.filter", leave);
  const render = main.indexOf("if (retainedDepartedDetail) renderWorkspaceItem();", leave);
  assert.ok(leave >= 0);
  assert.ok(capture > leave);
  assert.ok(filter > capture);
  assert.ok(render > filter);
  assert.match(main, /workspaceDepartedMember\s*=\s*\{[\s\S]*?isDisconnected:\s*true/);
  assert.match(main, /const member = workspaceMemberForItem\(selected\);/);

  const captureStart = main.indexOf("function captureDepartedWorkspaceMember");
  const captureEnd = main.indexOf("function discardReplacedClientIdentity", captureStart);
  const captureSource = main.slice(captureStart, captureEnd);
  assert.match(captureSource, /if \(!workspaceMemberMatchesItem\(workspaceItem, departed\)\) return false;/);
  assert.match(captureSource, /workspaceDetailPending = false;\s*return true;/);
});

test("rebinds a departed detail to the same UID when the client reconnects", () => {
  assert.match(main, /workspaceDepartedMember\?\.uid/);
  assert.match(main, /msg\.client\.uid === workspaceDepartedMember\.uid/);
  assert.match(main, /workspaceItem = \{ \.\.\.workspaceItem, id: msg\.client\.id, uid: msg\.client\.uid \};/);
});

test("uses the native connection-lost icon in the selected member title", () => {
  assert.match(icons, /<symbol id="connection_lost" viewBox="0 0 16 16"/);
  assert.match(icons, /fill:rgb\(248,41,41\)/);
  assert.match(main, /href", "\/ts-icons\.svg#connection_lost"/);
  assert.match(styles, /\.panel h2\.ts-workspace-title-text-host > \.ts-workspace-title-status\s*\{[\s\S]*?width: 16px;[\s\S]*?height: 16px;/);
  assert.match(html, /id="selected-channel-title" class="ts-workspace-title-text-host"/);
});

test("follows an own non-invoker channel move only when details are open", () => {
  const move = main.indexOf('case "clientMoved":');
  const normalizedInvoker = main.indexOf("const invokerId = Number(msg.invokerID);", move);
  const selfInitiated = main.indexOf("const selfInitiatedMove =", normalizedInvoker);
  const chat = main.indexOf("addChatLine({", selfInitiated);
  const moveVoice = main.indexOf("applyVoiceChannel(msg.cid);", chat);
  const render = main.indexOf(
    "renderChannels({ rebuildTree: !treeUpdated });",
    selfInitiated,
  );
  const follow = main.indexOf(
    "const followDetails = selfInitiatedMove && el.mainScreen.dataset.detailsOpen === \"true\";",
    render,
  );
  const show = main.indexOf("showChannelDetails(msg.cid);", follow);

  assert.ok(move >= 0);
  assert.ok(normalizedInvoker > move);
  assert.ok(selfInitiated > normalizedInvoker);
  assert.match(main, /const hasExplicitInvoker =[\s\S]*?invokerId > 0[\s\S]*?Boolean\(msg\.invokerName\)[\s\S]*?Boolean\(msg\.invokerUID\)/);
  assert.match(main, /const selfInitiatedMove =[\s\S]*?selfMoved &&[\s\S]*?explicitInvoker === null[\s\S]*?previousChannel != null[\s\S]*?msg\.cid != null[\s\S]*?previousChannel !== msg\.cid/);
  assert.ok(chat > selfInitiated);
  assert.ok(moveVoice > chat);
  assert.ok(render > selfInitiated);
  assert.ok(follow > render);
  assert.ok(show > follow);
});

test("refreshes an open member detail when that member changes channel", () => {
  const moveStart = main.indexOf('case "clientMoved":');
  const membership = main.indexOf("if (client) client.cid = msg.cid;", moveStart);
  const refresh = main.indexOf(
    "if (client && previousChannel !== msg.cid && workspaceMemberMatchesItem(workspaceItem, client))",
    membership,
  );
  const refreshEnd = main.indexOf('markMoveStage("membership");', refresh);
  assert.ok(membership >= 0);
  assert.ok(refresh > membership);
  assert.ok(refreshEnd > refresh);
  assert.match(
    main.slice(refresh, refreshEnd),
    /renderWorkspaceItem\(\);/,
  );
});

test("preserves the source channel when joined arrives before clientMoved", () => {
  const move = main.indexOf('case "clientMoved":');
  const pendingSource = main.indexOf("const pendingMoveSourceCid =", move);
  const currentChannel = main.indexOf("const currentChannelId = pendingMoveSourceCid ?? state.cid;", pendingSource);
  const join = main.indexOf("function joinChannel(", currentChannel);
  const joinBody = main.slice(join, main.indexOf("function joinActiveChannelInvite()", join));
  const clearSource = main.indexOf("if (pendingMoveSourceCid !== null) clearPendingSelfMoveOrigin();", move);

  assert.ok(move >= 0);
  assert.ok(pendingSource > move);
  assert.match(
    main.slice(pendingSource, currentChannel),
    /selfMoved[\s\S]*?pendingSelfMoveOrigin[\s\S]*?targetCid[\s\S]*?sourceCid/,
  );
  assert.ok(currentChannel > pendingSource);
  assert.ok(join > currentChannel);
  assert.match(
    joinBody,
    /pendingSelfMoveOrigin = \{[\s\S]*?sourceCid: state\.cid,[\s\S]*?targetCid: cid,/,
  );
  assert.ok(clearSource > move);
  assert.match(
    main,
    /function failChannelJoin\([\s\S]*?clearPendingSelfMoveOrigin\(\);[\s\S]*?clearChannelJoin\(\);/,
  );
  assert.match(
    main,
    /function onDisconnected\([\s\S]*?clearPendingSelfMoveOrigin\(\);/,
  );
});

test("handles a requested self-move notification once across either event order", () => {
  const apply = main.slice(
    main.indexOf("function applyVoiceChannel("),
    main.indexOf("function updateJoinButton()", main.indexOf("function applyVoiceChannel(")),
  );
  assert.match(apply, /const wasRequested = pendingJoinCid === cid;/);
  assert.match(apply, /pendingSelfMoveOrigin\.notificationHandled = true;/);
  assert.match(apply, /schedulePendingSelfMoveOriginCleanup\(\);/);
  assert.match(apply, /pendingSelfMoveOrigin\.notificationPlayed = notificationPlayed;/);

  const move = main.slice(
    main.indexOf('case "clientMoved":'),
    main.indexOf('case "clientTalking":'),
  );
  assert.match(move, /const notificationAlreadyHandled =[\s\S]*?pendingSelfMoveOrigin\?\.notificationHandled === true/);
  assert.match(move, /!requested &&[\s\S]*?!notificationAlreadyHandled &&[\s\S]*?previousChannel !== msg\.cid/);
});

test("expires the self-move origin when an older bridge only sends joined", () => {
  assert.match(main, /const SELF_MOVE_ORIGIN_TIMEOUT_MS = 1_500;/);
  assert.match(
    main,
    /function schedulePendingSelfMoveOriginCleanup\(\)[\s\S]*?setTimeout\(\(\) => \{[\s\S]*?pendingSelfMoveOrigin = null;[\s\S]*?\}, SELF_MOVE_ORIGIN_TIMEOUT_MS\);/,
  );
  assert.match(
    main,
    /function clearPendingSelfMoveOrigin\(\)[\s\S]*?clearTimeout\(pendingSelfMoveOriginTimer\);[\s\S]*?pendingSelfMoveOrigin = null;/,
  );
});

test("uses the connected server as the default detail and clears stale detail DOM", () => {
  assert.match(
    main,
    /function defaultDetailItem\(\)[\s\S]*?if \(!state\.connected\) return null;[\s\S]*?kind: "server",[\s\S]*?id: state\.serverInfo\?\.uid \|\| "connected-server"/,
  );
  assert.match(main, /function activeDetailItem\(\) \{\s*return workspaceItem \?\? defaultDetailItem\(\);/);
  assert.match(
    main,
    /function resetWorkspaceItemDetails\(\)[\s\S]*?clearDetailsContentCache\(\);[\s\S]*?el\.itemDetails\.replaceChildren\(\);[\s\S]*?delete el\.itemDetails\.dataset\.detailKind;/,
  );
  assert.match(
    main,
    /function renderWorkspaceItem\(\) \{[\s\S]*?const selected = activeDetailItem\(\);[\s\S]*?if \(!selected\) \{[\s\S]*?resetWorkspaceItemDetails\(\);[\s\S]*?return false;/,
  );
});

test("mounts server Info in the shared detail slot with a legacy fallback", () => {
  const showServer = main.slice(
    main.indexOf("function showServerInfo()"),
    main.indexOf('$("#show-server-info")', main.indexOf("function showServerInfo()")),
  );
  assert.match(showServer, /showDesktopDetail\("clients-panel"\);/);
  assert.match(showServer, /if \(!selectDefaultDetailItem\(\)\) openLegacyServerInformationWorkspace\(\);/);
  assert.match(
    main,
    /function openLegacyServerInformationWorkspace\(\)[\s\S]*?workspaceActions\.showServer\(state\.serverInfo, el\.serverName\.textContent\);/,
  );
  assert.match(
    main,
    /function renderServerInfoInSharedDetail\(\)[\s\S]*?const presentation = prepareDetailPresentation\(selected\);[\s\S]*?!mountServerInfoPresentation\(presentation\)[\s\S]*?activateDetailEntry\(entry\);[\s\S]*?el\.mainScreen\.removeAttribute\("data-server-information-open"\);/,
  );
  assert.match(
    html,
    /<main class="tsv-view tsv-activity-detail tsv-flex-grow panel clients-panel" id="channel-details">[\s\S]*?<div class="tsv-header panel-heading">[\s\S]*?<div class="tsv-bar tsv-content-header-bar">[\s\S]*?<div id="workspace-item-details" class="tsv-body tsv-flex tsv-body-background"><\/div>/,
  );
  assert.match(html, /<div id="server-information-workspace-home" hidden><\/div>\s*<section id="server-information-workspace"/);
  assert.match(detailsSource, /"ts-details tsv-item-view tsv-view-transparent ts-details--" \+ kind/);
  assert.match(main, /function syncDetailActivityState\(\)[\s\S]*?tsv-activity-secondary[\s\S]*?tsv-activity-primary/);
  assert.match(main, /function detailContentModes\(item\)[\s\S]*?key: "info"[\s\S]*?key: "ServerLog"/);
  assert.match(main, /function mountServerInfoPresentation\(presentation\)[\s\S]*?controller\.body\.eventsView[\s\S]*?controller\.body\.element[\s\S]*?controller\.setMode\(presentation\.mode\.key/);
  assert.match(html, /id="detail-content-modes"[\s\S]*?data-detail-mode="info"[\s\S]*?data-detail-mode="ServerLog"/);
  assert.match(detailsCss, /#channel-details\.tsv-activity-primary,[\s\S]*?contain:\s*layout size paint style/);
  assert.match(detailsCss, /#workspace-item-details\[data-detail-kind\]\s*\{/);
  assert.match(detailsCss, /#workspace-item-details > \.ts-details-content-view\s*\{/);
  assert.match(detailsCss, /\.ts-details-content-view > #server-information-workspace:not\(\[hidden\]\)\s*\{/);
  assert.match(
    detailsCss,
    /#workspace-item-details > \.ts-details-content-view\s*\{[\s\S]*?display:\s*flex;[\s\S]*?flex-direction:\s*column;/,
  );
  assert.match(
    detailsCss,
    /#workspace-item-details > \.ts-details-content-view > \.tsv-server-info > \.tsv-scroll-area-v\s*\{[\s\S]*?flex:\s*1 1 0;[\s\S]*?min-height:\s*0;[\s\S]*?overflow-y:\s*auto;/,
  );
});

test("retains detail views with the native eight-entry content cache contract", () => {
  assert.match(main, /ContentModeRegistry,[\s\S]*?EvictableKeepAlive,[\s\S]*?captureDetailViewState,/);
  assert.match(main, /detailsModeRegistry\.registerContent\(content, detailContentModes\(item\)\);/);
  assert.match(main, /mode\.keepAlive[\s\S]*?detailsContentCache\.acquire\(presentation\.renderKey, createEntry\)/);
  assert.match(main, /detailsContentCache = new EvictableKeepAlive\(\{\s*max: 8,/);
  assert.match(main, /renderKey: renderedViewKey\(content\.identifier, mode\)/);
  assert.match(main, /captureActiveDetailsView\(\);[\s\S]*?restoreDetailViewState\(entry\.host, entry\.viewState\);/);
});

test("keeps server Info and ServerLog as ordinary non-retained TS6 views", () => {
  assert.match(
    main,
    /function detailContentModes\(item\)[\s\S]*?key: "info", keepAlive: false, listed: true[\s\S]*?key: "ServerLog", keepAlive: false, listed: true/,
  );
  assert.match(
    main,
    /if \(activeDetailsEntry && activeDetailsPresentation\?\.mode\?\.keepAlive !== true\) \{\s*destroyDetailsEntry\(activeDetailsEntry\);/,
  );
  assert.match(main, /else \{\s*entry = createEntry\(\);\s*\}/);
});

test("implements the native activity slideover geometry and transition contract", () => {
  assert.match(
    html,
    /<div\s+id="activity-slideover"\s+class="ts-activity-slideover-container tsv-view"\s+role="region"\s+aria-hidden="true"\s+hidden\s+><\/div>/,
  );
  assert.match(detailsCss, /#main-screen\s*\{\s*position:\s*relative;/);
  assert.match(
    detailsCss,
    /#activity-slideover\s*\{[\s\S]*?width:\s*min\(480px, calc\(100% - var\(--ts6-sidebar-width, 270px\)\)\);[\s\S]*?min-width:\s*260px;[\s\S]*?border-top-left-radius:\s*var\(--tsv-border-radius, 4px\);[\s\S]*?box-shadow:\s*-4px 5px 28px 5px var\(--tsv-shadow-color, rgba\(0, 0, 0, \.45\)\);[\s\S]*?transition:\s*all \.2s;/,
  );
  assert.match(
    detailsCss,
    /#activity-slideover\.is-entering,[\s\S]*?#activity-slideover\.is-leaving\s*\{\s*transform:\s*translateX\(100%\);/,
  );
  assert.match(
    detailsCss,
    /#channel-details\.tsv-activity-overlaid #workspace-item-details \.tsv-item-view\s*\{[\s\S]*?filter:\s*blur\(3px\);[\s\S]*?pointer-events:\s*none;/,
  );
  assert.match(main, /function detailContentIdentifier\(item, slot = "detail"\)/);
  assert.match(main, /return `\$\{slot\}:\$\{identifier\}`;/);
  assert.match(main, /function openActivitySlideover\(item\)/);
  assert.match(main, /function beginActivitySlideoverDrag\(event\)/);
  assert.match(main, /function onActivitySlideoverPointerEnd\(event\)/);
  assert.match(main, /function expandActivitySlideover\(\)/);
  assert.match(main, /function createSlideoverContentHeader\(presentation\)/);
  assert.match(main, /function selectSlideoverContentMode\(modeKey\)/);
  assert.match(main, /data-slideover-detail-mode/);
  assert.match(main, /data-activity-slideover-close/);
  assert.match(
    main,
    /\[data-slideover-detail-mode\][\s\S]*?selectSlideoverContentMode\(mode\.dataset\.slideoverDetailMode\);[\s\S]*?event\.stopPropagation\(\);/,
  );
  assert.match(
    detailsCss,
    /#activity-slideover > \.ts-details-content-view\s*\{[\s\S]*?display:\s*flex;[\s\S]*?flex-direction:\s*column;/,
  );
  assert.match(
    detailsCss,
    /\.ts-activity-slideover-header\s*\{[\s\S]*?height:\s*44px;[\s\S]*?min-height:\s*44px;/,
  );
  assert.match(main, /requestAnimationFrame\(\(\) => \{\s*requestAnimationFrame\(\(\) => \{/);
  assert.match(main, /slideoverTransitionToken/);
});

test("channel and member selection replace the active shared detail item", () => {
  assert.match(main, /function selectChannel\(cid\)[\s\S]*?setWorkspaceItem\(\{ kind: "channel", id: cid \}\);/);
  assert.match(
    main,
    /function showChannelDetails\(cid\)[\s\S]*?setWorkspaceItem\(\{ kind: "channel", id: cid \}, cid !== state\.cid\);/,
  );
  assert.match(
    main,
    /function showMemberDetails\(member\)[\s\S]*?setWorkspaceItem\(\{ kind: "member", id: member\.id, uid: member\.uid \}, true\);/,
  );
  assert.match(
    main,
    /if \(panelId === "clients-panel"\) \{[\s\S]*?if \(workspaceItem\) setWorkspaceItem\(workspaceItem, true\);[\s\S]*?else renderWorkspaceItem\(\);/,
  );
});
