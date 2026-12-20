const GROUP_ID_TYPES = new Set(["serverGroup", "channelGroup"]);

function cleanId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 512 ? value : "";
}

function cleanName(value, fallback = "") {
  return typeof value === "string" ? value.trim().slice(0, 256) || fallback : fallback;
}

export function createWhisperGroupMemory(serverUid = "") {
  return {
    serverUid: cleanId(serverUid),
    serverGroupId: "0",
    serverGroupName: "",
    channelGroupId: "0",
    channelGroupName: "",
  };
}

export function rememberWhisperGroup(group, existingMemory = null) {
  const serverUid = cleanId(group?.serverUid);
  const memory = existingMemory?.serverUid === serverUid
    ? { ...existingMemory }
    : createWhisperGroupMemory(serverUid);
  if (group?.groupType === "serverGroup") {
    memory.serverGroupId = cleanId(group.groupId) || "0";
    memory.serverGroupName = memory.serverGroupId === "0" ? "" : cleanName(group.name);
  } else if (group?.groupType === "channelGroup") {
    memory.channelGroupId = cleanId(group.groupId) || "0";
    memory.channelGroupName = memory.channelGroupId === "0" ? "" : cleanName(group.name);
  }
  return memory;
}

export function buildServerTargetEntries({
  servers = [],
  targetServerUid = "",
  original = null,
} = {}) {
  const candidates = [];
  for (const server of Array.isArray(servers) ? servers : []) {
    const id = cleanId(server?.uid ?? server?.serverUid ?? server?.id);
    if (!id) continue;
    candidates.push({
      id,
      name: cleanName(
        server?.displayName ?? server?.name ?? server?.serverName,
        id,
      ),
      symbol: "server",
    });
  }
  candidates.sort((left, right) => (
    left.name < right.name ? -1 : left.name > right.name ? 1 : 0
  ));
  const selectedIndex = candidates.findIndex(entry => entry.id === targetServerUid);
  if (selectedIndex > 0) candidates.unshift(...candidates.splice(selectedIndex, 1));

  const seen = new Set();
  const online = [];
  for (const candidate of candidates) {
    if (seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    online.push(candidate);
  }

  const originalUid = cleanId(original?.serverUid);
  const targetOnline = online.some(entry => entry.id === targetServerUid);
  if (originalUid && !seen.has(originalUid)) {
    const fallback = {
      id: originalUid,
      name: cleanName(original.serverName, originalUid),
      symbol: "server",
      kind: "offlineOriginal",
      offline: true,
    };
    if (!targetOnline) online.unshift(fallback);
    else online.push(fallback);
  }

  return online.map(entry => ({
    ...entry,
    active: entry.kind === "offlineOriginal"
      ? true
      : entry.id === targetServerUid,
  }));
}

export function groupFromWhisperMemory({
  memory,
  original,
  serverUid,
  groupType,
}) {
  const normalizedServerUid = cleanId(serverUid);
  if (!GROUP_ID_TYPES.has(groupType)) return { groupId: "", name: "" };
  if (memory?.serverUid === normalizedServerUid) {
    return groupType === "serverGroup"
      ? {
          groupId: cleanId(memory.serverGroupId) || "0",
          name: memory.serverGroupId === "0" ? "" : cleanName(memory.serverGroupName),
        }
      : {
          groupId: cleanId(memory.channelGroupId) || "0",
          name: memory.channelGroupId === "0" ? "" : cleanName(memory.channelGroupName),
        };
  }
  if (original?.serverUid === normalizedServerUid && original?.groupType === groupType) {
    const groupId = cleanId(original.groupId) || "0";
    return {
      groupId,
      name: groupId === "0" ? "" : cleanName(original.name),
    };
  }
  return { groupId: "0", name: "" };
}
