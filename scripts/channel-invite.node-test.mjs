import assert from "node:assert/strict";
import test from "node:test";
import {
  buildChannelInviteUrl,
  clearChannelInviteFromUrl,
  normalizeInviteChannelId,
  readChannelInvite,
} from "../public/js/channel-invite.js";

test("channel invite URLs preserve the application URL and encode channel context", () => {
  const href = "https://voice.example.test/app/?theme=dark&ts6_channel=8#chat";
  const result = buildChannelInviteUrl(href, {
    channelId: "7",
    channelName: "项目处理室",
    serverAddress: "voice.example.test:9987",
  });
  const url = new URL(result);

  assert.equal(url.pathname, "/app/");
  assert.equal(url.searchParams.get("theme"), "dark");
  assert.equal(url.searchParams.get("ts6_channel"), "7");
  assert.equal(url.searchParams.get("ts6_channel_name"), "项目处理室");
  assert.equal(url.searchParams.get("ts6_server"), "voice.example.test:9987");
  assert.equal(url.hash, "");
});

test("channel invite parsing rejects missing and invalid ids", () => {
  assert.equal(normalizeInviteChannelId("0"), "");
  assert.equal(normalizeInviteChannelId("-1"), "");
  assert.equal(normalizeInviteChannelId("1.5"), "");
  assert.equal(readChannelInvite("?ts6_channel=0"), null);
  assert.deepEqual(readChannelInvite("?ts6_channel=15&ts6_channel_name=Hall"), {
    channelId: "15",
    channelName: "Hall",
    serverAddress: "",
  });
});

test("consuming a channel invite removes only invite parameters", () => {
  assert.equal(
    clearChannelInviteFromUrl(
      "https://voice.example.test/?theme=light&ts6_channel=7&ts6_channel_name=Hall&ts6_server=ts3.example.test#chat",
    ),
    "/?theme=light#chat",
  );
});

test("failed channel lookup can discard invitation context without changing other URL state", () => {
  assert.equal(
    clearChannelInviteFromUrl(
      "https://voice.example.test/app/?theme=dark&ts6_channel=404&ts6_channel_name=Missing&ts6_server=ts3.example.test&tab=members#chat",
    ),
    "/app/?theme=dark&tab=members#chat",
  );
});
