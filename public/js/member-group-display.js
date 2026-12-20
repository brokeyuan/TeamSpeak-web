function groupMode(value) {
  const mode = Number(value);
  return mode === 1 || mode === 2 ? mode : 0;
}

function groupId(group) {
  if (group && typeof group === "object") {
    return String(group.id ?? group.sgid ?? group.cgid ?? "");
  }
  return String(group ?? "");
}

function normalizedGroup(group, fallback = {}) {
  const id = groupId(group);
  if (!id) return null;
  const source = group && typeof group === "object" ? group : {};
  const name = source.name ?? fallback.name;
  if (typeof group !== "object" && name === undefined) return null;
  return {
    ...fallback,
    ...source,
    id,
    name: String(name ?? ""),
    nameMode: groupMode(source.nameMode ?? source.name_mode ?? fallback.nameMode),
  };
}

function detailFor(id, details) {
  if (!details || !id) return {};
  if (typeof details.get === "function") return details.get(id) || {};
  return details[id] || {};
}

/**
 * Resolve the same group data used by the TeamSpeak 6 client tree.
 *
 * Server-group order follows client_servergroups. The channel group is inserted
 * before it in the before/after name lists, matching the original groupNamesBefore
 * and groupNamesAfter getters.
 */
export function memberGroupDisplay(member, serverGroupDetails, channelGroupDetails) {
  const source = member && typeof member === "object" ? member : {};
  const sourceServerGroups = Array.isArray(source.serverGroups) ? source.serverGroups : [];
  const serverGroups = sourceServerGroups.map(group => {
    const id = groupId(group);
    return normalizedGroup(group, detailFor(id, serverGroupDetails));
  }).filter(Boolean);

  const channelGroupId = String(source.channelGroupId ?? source.cgid ?? "");
  const channelGroup = channelGroupId
    ? normalizedGroup(
        source.channelGroupDetails?.[0] ?? source.channelGroup ?? channelGroupId,
        detailFor(channelGroupId, channelGroupDetails),
      )
    : null;

  const before = serverGroups.filter(group => group.nameMode === 1);
  const after = serverGroups.filter(group => group.nameMode === 2);
  if (channelGroup?.nameMode === 1) before.unshift(channelGroup);
  if (channelGroup?.nameMode === 2) after.unshift(channelGroup);

  return {
    serverGroupDetails: serverGroups,
    channelGroupDetails: channelGroup ? [channelGroup] : [],
    groupNamesBefore: before.map(group => ({ id: group.id, name: group.name })),
    groupNamesAfter: after.map(group => ({ id: group.id, name: group.name })),
  };
}
