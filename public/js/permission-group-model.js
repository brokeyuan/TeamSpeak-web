export const PERMISSION_GROUP_KIND = Object.freeze({
  server: "serverGroup",
  channel: "channelGroup",
});

export const PERMISSION_ROW_ACTION = Object.freeze({
  add: "add",
  remove: "remove",
  negate: "negate",
  skip: "skip",
  copy: "copy",
});

export const PERMISSION_ROW_ACTIVATION = Object.freeze({
  add: "add",
  edit: "edit",
  selectIcon: "selectIcon",
  none: "none",
});

/**
 * Permission copy tables use short codes ("en"/"zh"); the app language comes from
 * normalized tags such as "zh-Hans". Map tags to the table key.
 */
export function permissionCopyLanguage(language) {
  const tag = typeof language === "string" ? language.trim().replace(/_/g, "-").toLowerCase() : "";
  if (!tag) return "en";
  if (tag === "zh" || tag.startsWith("zh-")) return "zh";
  return tag.split("-")[0];
}

const DEFAULT_COPY = Object.freeze({
  serverGroups: "Server Groups",
  channelGroups: "Channel Groups",
  guest: "Guest",
  channelAdmin: "Channel Admins",
  channelGuest: "Channel Guests",
  serverGuest: "Server Guests",
  newGroup: "New Group",
  members: "Members",
});

function labels(copy) {
  return copy && typeof copy === "object" ? { ...DEFAULT_COPY, ...copy } : DEFAULT_COPY;
}

function normalizedName(value) {
  return String(value ?? "").toLowerCase();
}

function groupSortValue(group) {
  try {
    return BigInt(String(group?.sortId ?? "0"));
  } catch {
    return 0n;
  }
}

function groupIdValue(group) {
  try {
    return BigInt(String(group?.id ?? "0"));
  } catch {
    return 0n;
  }
}

function compareGroups(left, right) {
  const sortOrder = groupSortValue(left) - groupSortValue(right);
  if (sortOrder !== 0n) return sortOrder < 0n ? -1 : 1;
  const idOrder = groupIdValue(left) - groupIdValue(right);
  return idOrder < 0n ? -1 : idOrder > 0n ? 1 : 0;
}

export function sortPermissionGroups(groups) {
  const source = Array.isArray(groups) ? groups : [];
  const unique = new Map();
  for (const group of source) {
    const id = group?.id;
    if (id === null || id === undefined || id === "") continue;
    unique.set(String(id), group);
  }
  return [...unique.values()].sort(compareGroups);
}

function defaultGroupId(value) {
  return value === null || value === undefined || String(value).trim() === ""
    ? null
    : String(value);
}

/**
 * Default group IDs come directly from the TeamSpeak server snapshot. The
 * `available` flag distinguishes an authoritative empty value from an older
 * catalogue that only carried per-group booleans.
 */
export function normalizePermissionGroupDefaultIds(value) {
  const source = value?.defaultGroupIds && typeof value.defaultGroupIds === "object"
    ? value.defaultGroupIds
    : value;
  if (!source || typeof source !== "object") {
    return {
      available: false,
      defaultServerGroup: null,
      defaultChannelGroup: null,
      defaultChannelAdminGroup: null,
    };
  }
  const hasSnapshotFields = [
    "defaultServerGroup",
    "defaultChannelGroup",
    "defaultChannelAdminGroup",
  ].some(key => Object.prototype.hasOwnProperty.call(source, key));
  const explicitlyUnavailable = source.available === false;
  return {
    available: source.available === true || (!explicitlyUnavailable && hasSnapshotFields),
    defaultServerGroup: defaultGroupId(source.defaultServerGroup),
    defaultChannelGroup: defaultGroupId(source.defaultChannelGroup),
    defaultChannelAdminGroup: defaultGroupId(source.defaultChannelAdminGroup),
  };
}

export function permissionGroupDefaultIdsFromGroups(groups) {
  const source = Array.isArray(groups) ? groups : [];
  for (const group of source) {
    const ids = normalizePermissionGroupDefaultIds(group?.defaultGroupIds);
    if (ids.available) return ids;
  }
  return normalizePermissionGroupDefaultIds(undefined);
}

export function permissionGroupDefaultFlags(group, kind, defaultGroupIds) {
  const id = defaultGroupId(group?.id);
  const defaults = normalizePermissionGroupDefaultIds(defaultGroupIds);
  if (defaults.available) {
    return {
      serverGuest: kind === PERMISSION_GROUP_KIND.server &&
        id !== null && id === defaults.defaultServerGroup,
      channelGuest: kind === PERMISSION_GROUP_KIND.channel &&
        id !== null && id === defaults.defaultChannelGroup,
      channelAdmin: kind === PERMISSION_GROUP_KIND.channel &&
        id !== null && id === defaults.defaultChannelAdminGroup,
    };
  }
  return {
    serverGuest: kind === PERMISSION_GROUP_KIND.server && group?.isDefault === true,
    channelGuest: kind === PERMISSION_GROUP_KIND.channel && group?.isDefault === true,
    channelAdmin: kind === PERMISSION_GROUP_KIND.channel &&
      group?.isChannelAdminDefault === true,
  };
}

/**
 * The native PermissionGroups page exposes both scopes at once. Search only
 * matches group names and is case-insensitive.
 */
export function filterPermissionGroups(groups, query) {
  const source = Array.isArray(groups) ? groups : [];
  const needle = normalizedName(query);
  return sortPermissionGroups(source
    .filter(group => Boolean(group?.id) && typeof group.name === "string")
    .filter(group => !needle || group.name.toLowerCase().includes(needle)));
}

export function permissionGroupBadges(group, kind, copy, defaultGroupIds) {
  const resolved = labels(copy);
  const defaults = permissionGroupDefaultFlags(group, kind, defaultGroupIds);
  if (defaults.serverGuest) return [resolved.serverGuest];
  if (defaults.channelAdmin) return [resolved.channelAdmin];
  return defaults.channelGuest ? [resolved.channelGuest] : [];
}

export function permissionCapabilityEnabled(method, capability) {
  return typeof method === "function" && capability === true;
}

/**
 * Reproduce the native permission-row context menu. Negate and skip are only
 * exposed for granted server-group permissions.
 */
export function permissionRowMenu(row, {
  scope,
  copy = {},
  editable = true,
} = {}) {
  if (!row || typeof row !== "object") return [];
  const granted = row.value !== null && row.value !== undefined;
  const actions = [];

  if (editable) {
    actions.push(granted
      ? {
          kind: PERMISSION_ROW_ACTION.remove,
          label: copy.removePermission ?? "Remove Permission",
          icon: "delete",
          destructive: true,
        }
      : {
          kind: PERMISSION_ROW_ACTION.add,
          label: copy.addPermission ?? "Add Permission",
          icon: "add",
          destructive: false,
        });

    if (granted && scope === PERMISSION_GROUP_KIND.server) {
      actions.push({
        kind: PERMISSION_ROW_ACTION.negate,
        label: row.negated
          ? copy.removeNegateFlag ?? "Remove Negate Flag"
          : copy.addNegateFlag ?? "Add Negate Flag",
        icon: "permission_negate",
        destructive: false,
      });
      actions.push({
        kind: PERMISSION_ROW_ACTION.skip,
        label: row.skip
          ? copy.removeSkipFlag ?? "Remove Skip Flag"
          : copy.addSkipFlag ?? "Add Skip Flag",
        icon: "permission_skip",
        destructive: false,
      });
    }
  }

  actions.push({
    kind: PERMISSION_ROW_ACTION.copy,
    label: copy.copyName ?? "Copy Permission Name",
    icon: "item_copy",
    destructive: false,
  });
  return actions;
}

/**
 * Build the native negate/skip update without mutating the displayed row.
 * A failed save therefore leaves the current value and both flags intact.
 */
export function permissionRowMenuEdit(row, kind) {
  if (!row || row.value === null || row.value === undefined) return null;
  if (kind !== "negate" && kind !== "skip") return null;
  return {
    id: row.id,
    value: row.value,
    negated: kind === "negate" ? !Boolean(row.negated) : Boolean(row.negated),
    skip: kind === "skip" ? !Boolean(row.skip) : Boolean(row.skip),
  };
}

export function permissionRowValueKind(row) {
  if (!row || typeof row !== "object") return "none";
  const id = String(row.id ?? "");
  if (id === "i_icon_id") return "icon";
  if (id.startsWith("b_")) return "boolean";
  if (id.startsWith("i_") && id.endsWith("_power")) return "power";
  if (id.startsWith("i_")) return "integer";
  return "none";
}

/**
 * Native permission rows add boolean values directly, open the icon picker
 * for i_icon_id and enter inline editing for every other numeric value.
 */
export function permissionRowActivation(row) {
  if (!row || typeof row !== "object" || (row.value !== null && row.value !== undefined)) {
    return PERMISSION_ROW_ACTIVATION.none;
  }
  const valueKind = permissionRowValueKind(row);
  if (valueKind === "boolean") return PERMISSION_ROW_ACTIVATION.add;
  if (valueKind === "icon") return PERMISSION_ROW_ACTIVATION.selectIcon;
  if (valueKind === "integer" || valueKind === "power") return PERMISSION_ROW_ACTIVATION.edit;
  return PERMISSION_ROW_ACTIVATION.none;
}

export function permissionGroupActionAvailability(
  group,
  kind,
  capabilities,
  defaultGroupIds,
) {
  const can = capabilities && typeof capabilities === "object" ? capabilities : {};
  const defaults = permissionGroupDefaultFlags(group, kind, defaultGroupIds);
  return {
    rename: can.rename === true,
    delete: can.delete === true,
    setServerGuest: kind === PERMISSION_GROUP_KIND.server &&
      can.setDefaultServerGroup === true &&
      !defaults.serverGuest,
    setChannelGuest: kind === PERMISSION_GROUP_KIND.channel &&
      can.setDefaultChannelGroup === true &&
      !defaults.channelGuest,
    setChannelAdmin: kind === PERMISSION_GROUP_KIND.channel &&
      can.setDefaultChannelAdminGroup === true &&
      !defaults.channelAdmin,
    members: kind === PERMISSION_GROUP_KIND.server &&
      can.listServerGroupMembers === true &&
      !defaults.serverGuest,
  };
}

export function permissionGroupSections({
  serverGroups = [],
  channelGroups = [],
  serverCapabilities = {},
  channelCapabilities = {},
  query = "",
  copy,
} = {}) {
  const resolved = labels(copy);
  return [
    {
      kind: PERMISSION_GROUP_KIND.server,
      title: resolved.serverGroups,
      groups: filterPermissionGroups(serverGroups, query),
      capabilities: serverCapabilities,
      canCreate: serverCapabilities?.create === true,
    },
    {
      kind: PERMISSION_GROUP_KIND.channel,
      title: resolved.channelGroups,
      groups: filterPermissionGroups(channelGroups, query),
      capabilities: channelCapabilities,
      canCreate: channelCapabilities?.create === true,
    },
  ];
}

export function filterPermissionGroupMembers(members, query) {
  const source = Array.isArray(members) ? members : [];
  const needle = String(query ?? "");
  return source
    .filter(member => Boolean(member?.databaseId))
    .filter(member => {
      if (!needle) return true;
      if (String(member.uid ?? "") === needle) return true;
      return String(member.nickname ?? "").includes(needle);
    });
}

export function permissionGroupMemberButtonLabel(count, copy) {
  const resolved = labels(copy);
  return `${resolved.members} (${Number.isSafeInteger(count) && count >= 0 ? count : 0})`;
}
