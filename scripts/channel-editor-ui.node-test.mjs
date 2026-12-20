import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { changedChannelEditFields } from "../public/js/ts-details.js";

const root = new URL("../", import.meta.url);
const [detailsSource, mainSource, actionsSource, workspaceSource, styles] = await Promise.all([
  readFile(new URL("public/js/ts-details.js", root), "utf8"),
  readFile(new URL("public/js/main.js", root), "utf8"),
  readFile(new URL("public/js/workspace-actions.js", root), "utf8"),
  readFile(new URL("server/src/workspace.ts", root), "utf8"),
  readFile(new URL("public/css/ts-details.css", root), "utf8"),
]);

test("channel editor follows the native ChannelInfo widget and field contract", () => {
  assert.match(detailsSource, /channel-editor-model\.js/);
  assert.match(detailsSource, /ts-details--channel-editor tsv-view tsv-server-info tsv-channel-info ts-info-edit-channel/);
  assert.match(detailsSource, /"tsv-readability ts-widget-container"/);
  assert.match(detailsSource, /"ts-accordion tsv-server-info-settings"/);
  assert.match(detailsSource, /"tsv-major-section-title"/);
  assert.match(detailsSource, /"tsv-edit-actions-wrapper tsv-clearance tsv-flex-center ts-details__editor-actions"/);
  assert.match(detailsSource, /"tsv-edit-actions ts-widget-container tsv-readability tsv-flex tsv-flex-column"/);
  assert.match(detailsSource, /"tsv-flex tsv-flex-wrap ts-widget tsv-widget-full tsv-edit-actions__buttons"/);
  assert.match(detailsSource, /maxLength:\s*8192/);
  assert.match(detailsSource, /min:\s*1,[\s\S]{0,80}max:\s*5/);
  assert.match(detailsSource, /channel\.edit\.audio\.quality\.title/);
  assert.match(detailsSource, /settings\.save_options/);
  assert.match(detailsSource, /universal\.cancel/);
});

test("the channel editor exposes only the native moderation field", () => {
  assert.doesNotMatch(detailsSource, /draft\.neededJoinPower = integerValue/);
  assert.match(detailsSource, /const moderationFields = \["neededTalkPower"\]\.filter\(canEdit\)/);
  assert.match(detailsSource, /channel\.edit\.moderation\.talk_power\.title/);
  assert.match(detailsSource, /normalizeChannelEditDraft\(draft, permissions, \{ passwordTouched \}\)/);
});

test("channel banner and icon controls follow native TS6 edit semantics", () => {
  assert.match(
    detailsSource,
    /createHero\("channel", \{[\s\S]{0,220}bannerGfxUrl: draft\.bannerGfxUrl,[\s\S]{0,120}bannerMode: draft\.bannerMode,[\s\S]{0,120}iconId: draft\.iconId/,
  );
  assert.match(detailsSource, /channel\.banner\.information/);
  assert.match(detailsSource, /universal\.image_url/);
  assert.match(detailsSource, /server\.edit\.host_banner\.adjust\.disabled/);
  assert.match(detailsSource, /server\.edit\.host_banner\.adjust\.stretch/);
  assert.match(detailsSource, /server\.edit\.host_banner\.adjust\.keep_ratio/);
  assert.match(detailsSource, /onChooseChannelIcon\(\{[\s\S]{0,180}current: draft\.iconId/);
  assert.match(detailsSource, /draft\.iconId = iconId >>> 0/);
  assert.match(actionsSource, /function chooseChannelIcon\(anchor, current\)/);
  assert.match(actionsSource, /iconId => resolve\(\{ iconId \}\)/);
  assert.match(actionsSource, /resolve\(\{ cancelled: true \}\)/);
  assert.match(mainSource, /onChooseChannelIcon\(\{ anchor, current \}\)/);
  assert.match(mainSource, /workspaceActions\.chooseChannelIcon\(anchor, current\)/);
});

test("advanced, file transfer, password, and save behavior retain native semantics", () => {
  assert.match(detailsSource, /universal\.show\.advanced/);
  assert.match(detailsSource, /universal\.hide_advanced/);
  assert.match(detailsSource, /canEdit\("storageQuota"\) && capabilities\.fileTransfer/);
  assert.match(detailsSource, /passwordTouched = true/);
  assert.match(detailsSource, /const changed = changedChannelEditFields\(data, normalized\)/);
  assert.match(detailsSource, /data-channel-editor-cancel/);
  assert.match(detailsSource, /save\.dataset\.channelEditorSave/);
});

test("an open channel editor survives cached detail reactivation", () => {
  assert.match(
    detailsSource,
    /if \(channelEditor && String\(channelEditor\.channel\?\.id\) === String\(data\.id\)\) \{[\s\S]{0,260}channelEditor\.channel = data;[\s\S]{0,160}channelEditor\.permissions = permissions;[\s\S]{0,180}updateHost\(resolvedHost, channelEditor\.root\);[\s\S]{0,80}return channelEditor\.root;/,
  );
});

test("main applies structured channel edit results and refreshes only confirmed writes", () => {
  assert.match(mainSource, /translateKey:\s*t/);
  assert.match(mainSource, /action:\s*"editChannel", channelEdit/);
  assert.match(
    mainSource,
    /workspaceRequest\(\s*"itemAction",\s*target,\s*\{ action: "editChannel", channelEdit \},\s*18000,?\s*\)/,
  );
  assert.match(
    mainSource,
    /type === "itemAction" && \["editChannel", "banMember"\]\.includes\(args\.action\)[\s\S]{0,80}outcomeUnknown:\s*true/,
  );
  assert.match(mainSource, /result\.outcomeUnknown \? t\("channel\.join_timeout"\) : result\.error/);
  assert.match(mainSource, /const channelEditResult = result\.channelEditResult/);
  assert.match(mainSource, /for \(const error of propertyErrors\) showChannelEditPropertyNotification\(error\)/);
  assert.match(mainSource, /channelEditResult\?\.appliedFields\?\.some\(field => field !== "iconId"\)/);
  const channelEditHandler = mainSource.match(
    /async onChannelEdit\(\{ target, channelEdit \}\) \{[\s\S]*?\r?\n[ \t]{4}\},\r?\n[ \t]{2}\}\);/, 
  )?.[0] ?? "";
  const propertyErrorBranch = channelEditHandler.match(
    /if \(propertyErrors\.length\) \{[\s\S]*?\r?\n[ \t]{6,8}\}/,
  )?.[0] ?? "";
  assert.match(propertyErrorBranch, /showChannelEditPropertyNotification/);
  assert.doesNotMatch(propertyErrorBranch, /showServerErrorNotification/);
  assert.match(mainSource, /setWorkspaceItem\(target, true, true\)/);
  assert.match(mainSource, /field !== "iconId"[\s\S]{0,180}channel-edit-success/);
  assert.match(mainSource, /channel-edit-error:/);
  assert.match(mainSource, /settleWorkspaceRequest\(\{ requestId, error: t\("message\.bridge_closed"\), \.\.\.uncertain \}\)/);
  assert.match(detailsSource, /result\.reported && !propertyErrors\.length/);
  assert.match(mainSource, /permissions\.actions\?\.includes\("editChannel"\)/);
});

test("workspace channel edits preserve dependencies and report field-level results", () => {
  assert.match(workspaceSource, /interface ChannelEditGroup/);
  assert.match(workspaceSource, /channel_flag_maxclients_unlimited:[^{]*\{[\s\S]{0,120}group: "maxClients"/);
  assert.match(workspaceSource, /channel_maxclients: \{ group: "maxClients", field: "maxClients" \}/);
  assert.match(workspaceSource, /channel_password: \{ group: "password", field: "password" \}/);
  assert.match(workspaceSource, /channel_flag_password: \{ group: "password", field: "password" \}/);
  assert.match(workspaceSource, /appliedFields\.push\(\.\.\.group\.fields\)/);
  assert.match(workspaceSource, /error instanceof ServerError/);
  assert.match(workspaceSource, /propertyErrors\.push\(channelEditCommandError\("-1", undefined, error\)\)/);
  assert.match(workspaceSource, /outcomeUnknown = true/);
  assert.match(workspaceSource, /properties: plan\.properties/);
});

test("workspace menus expose the full editor and keep legacy edit entries compatible", () => {
  assert.match(actionsSource, /editChannel:\s*"Edit Channel Settings"/);
  assert.match(actionsSource, /editChannel:\s*"编辑频道设置"/);
  assert.match(actionsSource, /editChannel:\s*"item_edit"/);
  assert.match(
    actionsSource,
    /\["renameChannel", "editChannelTopic", "editChannelDescription", "editChannel"\]/,
  );
  assert.match(actionsSource, /allowedActions\.has\("editChannel"\)/);
  assert.doesNotMatch(
    actionsSource,
    /capabilities\.canModify === true\s*\|\|\s*allowedActions\.has\("editChannel"\)/,
  );
  assert.match(actionsSource, /api\.editChannel\(channel\.id, result\)/);
});

test("channel editor CSS preserves native two-column cards, scrolling, and sticky actions", () => {
  assert.match(styles, /#workspace-item-details > \.ts-info-edit-channel/);
  assert.match(styles, /contain:\s*layout size/);
  assert.match(styles, /flex:\s*1 1 calc\(50% - var\(--tsv-padding-h-small, 10px\)\)/);
  assert.match(styles, /\.ts-widget\.ts-widget-break/);
  assert.match(styles, /\.tsv-edit-actions[\s\S]{0,160}position:\s*sticky/);
  assert.match(styles, /width:\s*calc\(100% - var\(--tsv-padding-h-small, 10px\)\)/);
  assert.match(styles, /\.ts-channel-description-denied/);
  assert.match(styles, /\.ts-details__icon-edit/);
  assert.match(styles, /\.ts-channel-editor-banner \.tsv-segmented-control/);
  assert.match(styles, /\.ts-channel-editor-banner \.tsv-segmented-button\.active/);
  assert.match(
    styles,
    /\.ts-info-edit-channel \.ts-checkbox-box \{[\s\S]{0,240}pointer-events:\s*none/,
  );
});

test("native permission gates keep banner, icon, quotas, codec, and encryption distinct", () => {
  const modifyPermissions = workspaceSource.match(
    /const MODIFY_PERMISSIONS = \[([\s\S]*?)\] as const;/,
  )?.[1] ?? "";
  assert.doesNotMatch(modifyPermissions, /b_channel_modify_ft_quotas/);
  assert.match(modifyPermissions, /b_channel_modify_banner/);
  assert.match(modifyPermissions, /b_channel_modify_make_codec_encrypted/);
  assert.match(
    workspaceSource,
    /addField\(canModify && has\("b_icon_manage"\), "iconId"\)/,
  );
  assert.match(
    workspaceSource,
    /channelPermissions = \[[\s\S]*?"b_channel_modify_ft_quotas"/,
  );
  assert.match(
    workspaceSource,
    /canModify && has\("b_channel_modify_codec"\)[\s\S]{0,90}"codecIsUnencrypted"/,
  );
  assert.match(
    workspaceSource,
    /addCodec\(1, "b_channel_create_modify_with_codec_speex16", 0\)/,
  );
  assert.match(
    workspaceSource,
    /addCodec\(2, "b_channel_create_modify_with_codec_speex32", 0\)/,
  );
  assert.match(
    detailsSource,
    /canEdit\("bannerGfxUrl"\) \|\| canEdit\("bannerMode"\)/,
  );
  assert.match(
    detailsSource,
    /canEdit\("iconId"\) && typeof onChooseChannelIcon === "function"/,
  );
});

test("codec bandwidth uses the native Opus bitrate calculation", () => {
  assert.match(detailsSource, /channelCodecBandwidth/);
  assert.match(detailsSource, /draft\.codecQualityTouched = true/);
  assert.match(detailsSource, /codecQuality = qualityFromStep\(draft\.codecQualityStep\)/);
  assert.doesNotMatch(detailsSource, /bandwidth:\s*draft\.codecQualityStep \* 2/);
});

test("changed-only filtering includes moderation changes and omits unchanged fields", () => {
  const channel = {
    name: "Lobby",
    neededJoinPower: 5,
    neededTalkPower: 0,
    topic: "unchanged",
  };
  assert.deepEqual(
    changedChannelEditFields(channel, {
      name: "Lobby",
      neededJoinPower: 12,
      neededTalkPower: 0,
      topic: "unchanged",
    }),
    { neededJoinPower: 12 },
  );
});
