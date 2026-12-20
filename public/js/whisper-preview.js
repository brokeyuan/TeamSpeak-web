const WHISPER_TARGET_MODE = Object.freeze({ list: "list", group: "group" });
const WHISPER_GROUP_TYPES = new Set([
  "allClients",
  "channelCommander",
  "serverGroup",
  "channelGroup",
]);
const WHISPER_GROUP_RANGES = new Set([
  "allChannels",
  "currentChannel",
  "parentChannel",
  "allParentChannels",
  "channelFamily",
  "parentChannelFamily",
  "subChannels",
]);

function idText(value) {
  return value == null ? "" : String(value);
}

function activeClients(clients) {
  return (Array.isArray(clients) ? clients : [])
    .filter(Boolean);
}

function clientWithNativeProperties(client) {
  const serverGroups = Array.isArray(client?.serverGroups)
    ? client.serverGroups
    : Array.isArray(client?.properties?.serverGroups)
      ? client.properties.serverGroups
      : [];
  return {
    ...client,
    serverGroups: serverGroups.map(group =>
      group && typeof group === "object" ? group : { id: group }),
    properties: client?.properties ?? {
      channelGroupId: client?.channelGroupId,
      isChannelCommander: client?.isChannelCommander,
    },
  };
}

function channelMap(channels) {
  return new Map(
    (Array.isArray(channels) ? channels : [])
      .filter(channel => channel && idText(channel.id))
      .map(channel => [idText(channel.id), channel]),
  );
}

function parentId(channel) {
  const value = idText(channel?.parentID ?? channel?.parentId ?? channel?.parent);
  return value && value !== "0" ? value : "";
}

export function resolveWhisperChannelPath(channels, channelId) {
  const byId = channelMap(channels);
  let channel = byId.get(idText(channelId));
  if (!channel) return "";
  const names = [];
  const visited = new Set();
  while (channel) {
    const currentId = idText(channel.id);
    if (visited.has(currentId)) return "";
    visited.add(currentId);
    const name = String(channel.name ?? "");
    if (name.includes("/")) return "";
    names.unshift(name);
    const parent = parentId(channel);
    channel = parent ? byId.get(parent) : null;
  }
  return names.join("/");
}

function descendantsOf(channels, rootId) {
  const root = idText(rootId);
  if (!root) return [];
  const children = new Map();
  for (const channel of channels) {
    const parent = parentId(channel);
    if (!parent) continue;
    const entries = children.get(parent) || [];
    entries.push(channel);
    children.set(parent, entries);
  }
  const result = [];
  const visited = new Set();
  const visit = channel => {
    const currentId = idText(channel.id);
    if (!currentId || visited.has(currentId)) return;
    visited.add(currentId);
    result.push(channel);
    for (const child of children.get(currentId) || []) visit(child);
  };
  const rootChannel = channels.find(channel => idText(channel.id) === root);
  if (rootChannel) visit(rootChannel);
  return result;
}

function directChildren(channels, rootId) {
  const root = idText(rootId);
  return channels.filter(channel => parentId(channel) === root);
}

function treeOrderedChannels(channels) {
  const byId = channelMap(channels);
  const children = new Map();
  for (const channel of channels) {
    const parent = parentId(channel);
    if (!parent || !byId.has(parent)) continue;
    const siblings = children.get(parent) || [];
    siblings.push(channel);
    children.set(parent, siblings);
  }
  const ordered = [];
  const visited = new Set();
  const visit = channel => {
    const id = idText(channel?.id);
    if (!id || visited.has(id)) return;
    visited.add(id);
    ordered.push(channel);
    for (const child of children.get(id) || []) visit(child);
  };
  for (const channel of channels) {
    const parent = parentId(channel);
    if (!parent || !byId.has(parent)) visit(channel);
  }
  for (const channel of channels) visit(channel);
  return ordered;
}

function ancestorChain(byId, channelId) {
  const result = [];
  const visited = new Set();
  let current = byId.get(idText(channelId));
  while (current) {
    const parent = parentId(current);
    current = parent ? byId.get(parent) : null;
    if (!current) break;
    const currentId = idText(current.id);
    if (visited.has(currentId)) break;
    visited.add(currentId);
    result.push(current);
  }
  return result;
}

function rootAncestor(byId, channelId) {
  const ancestors = ancestorChain(byId, channelId);
  return ancestors.at(-1) || null;
}

function channelScope({
  range,
  channels,
  byId,
  currentChannelId,
}) {
  const currentId = idText(currentChannelId);
  const current = byId.get(currentId);
  if (!current) return [];

  switch (range) {
    case "allChannels":
      return treeOrderedChannels(channels);
    case "currentChannel":
      return [current];
    case "parentChannel": {
      const parent = byId.get(parentId(current));
      return parent ? [parent] : [];
    }
    case "allParentChannels":
      return ancestorChain(byId, currentId);
    case "parentChannelFamily": {
      const root = rootAncestor(byId, currentId);
      return root ? descendantsOf(channels, root.id) : [];
    }
    case "subChannels":
      return directChildren(channels, currentId);
    case "channelFamily":
      return descendantsOf(channels, currentId);
    default:
      return [];
  }
}

function serverGroupsFor(client) {
  const groups = Array.isArray(client?.serverGroups) ? client.serverGroups : [];
  return groups.map(group => group?.id);
}

function channelGroupIdFor(client) {
  return client?.properties?.channelGroupId;
}

function isChannelCommander(client) {
  return Boolean(client?.properties?.isChannelCommander);
}

function groupTypeMatches(client, target) {
  switch (target.groupType) {
    case "allClients":
      return true;
    case "channelCommander":
      return isChannelCommander(client);
    case "serverGroup": {
      const groupId = target.groupId;
      return serverGroupsFor(client).includes(groupId);
    }
    case "channelGroup": {
      return channelGroupIdFor(client) === target.groupId;
    }
    default:
      return false;
  }
}

function targetServerMatches(target, serverUid) {
  return target?.serverUid === serverUid;
}

function strictTargetServerMatches(target, serverUid) {
  return target?.serverUid === serverUid;
}

function stableClientOrder({
  clients,
  name,
  currentChannelId,
}) {
  const expectedName = String(name || "");
  const currentCid = idText(currentChannelId);
  return clients
    .map((client, index) => ({ client, index }))
    .sort((left, right) => {
      const leftName = expectedName && left.client.nickname === expectedName ? 0 : 1;
      const rightName = expectedName && right.client.nickname === expectedName ? 0 : 1;
      if (leftName !== rightName) return leftName - rightName;
      const leftCurrent = currentCid && idText(left.client.cid) === currentCid ? 0 : 1;
      const rightCurrent = currentCid && idText(right.client.cid) === currentCid ? 0 : 1;
      if (leftCurrent !== rightCurrent) return leftCurrent - rightCurrent;
      return left.index - right.index;
    })
    .map(entry => entry.client);
}

function clientsForEntryTarget({
  target,
  clients,
  currentChannelId,
}) {
  const uid = idText(target?.uid);
  if (!uid) return [];
  return stableClientOrder({
    clients: clients.filter(client => idText(client.uid) === uid),
    name: String(target?.name || ""),
    currentChannelId,
  });
}

function channelsForEntryTarget({
  target,
  channels,
  serverUid,
}) {
  const expectedPath = String(target?.path || "");
  if (!expectedPath || !targetServerMatches(target, serverUid)) return [];
  const ordered = treeOrderedChannels(channels);
  let siblings = ordered.filter(channel => !parentId(channel));
  const segments = expectedPath.split("/");
  for (let index = 0; index < segments.length; index += 1) {
    const match = siblings.find(channel => String(channel.name ?? "") === segments[index]);
    if (!match) return [];
    if (index === segments.length - 1) return [match];
    siblings = ordered.filter(channel => parentId(channel) === idText(match.id));
  }
  return [];
}

function clientsInChannels(clients, channelIds) {
  const ids = new Set([...channelIds].map(idText));
  return clients.filter(client => ids.has(idText(client.cid)));
}

function addUnique(target, seen, values) {
  for (const value of values) {
    const id = idText(value?.id ?? value);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    target.push(id);
  }
}

export function resolveWhisperPreviewTargets({
  list,
  serverUid,
  currentChannelId,
  channels,
  clients,
  selfClientId,
  hideOwnClient = true,
}) {
  const result = { clientIds: [], channelIds: [] };
  if (!list) return result;

  const channelList = (Array.isArray(channels) ? channels : [])
    .filter(channel => channel && idText(channel.id));
  const byId = channelMap(channelList);
  const clientList = activeClients(clients).map(clientWithNativeProperties);
  const selectedClients = [];
  const selectedChannels = [];

  const targetMode = list.targetMode === WHISPER_TARGET_MODE.group
    ? WHISPER_TARGET_MODE.group
    : WHISPER_TARGET_MODE.list;
  const targets = Array.isArray(list.targets) ? list.targets : [];

  if (targetMode === WHISPER_TARGET_MODE.list) {
    for (const target of targets) {
      if (!target) continue;
      if (target.kind === "client") {
        selectedClients.push(...clientsForEntryTarget({
          target,
          clients: clientList,
          currentChannelId,
        }));
      } else if (target.kind === "channel") {
        const matchingChannels = channelsForEntryTarget({
          target,
          channels: channelList,
          serverUid,
        });
        selectedChannels.push(...matchingChannels);
        selectedClients.push(...clientsInChannels(
          clientList,
          matchingChannels.map(channel => channel.id),
        ));
      }
    }
  } else {
    const target = targets.find(item => item?.kind === "group");
    const groupType = String(target?.groupType || "");
    const range = String(target?.range || "");
    if (
      target &&
      WHISPER_GROUP_TYPES.has(groupType) &&
      WHISPER_GROUP_RANGES.has(range) &&
      ((groupType !== "serverGroup" && groupType !== "channelGroup") ||
        strictTargetServerMatches(target, serverUid))
    ) {
      const scopedChannels = channelScope({
        range,
        channels: channelList,
        byId,
        currentChannelId,
      });
      const scopedIds = new Set(scopedChannels.map(channel => idText(channel.id)));
      const matchingByChannel = new Map(
        scopedChannels.map(channel => [idText(channel.id), []]),
      );
      for (const client of clientList) {
        const cid = idText(client.cid);
        if (!scopedIds.has(cid) || !groupTypeMatches(client, target)) continue;
        matchingByChannel.get(cid).push(client);
      }
      for (const channel of scopedChannels) {
        const matching = matchingByChannel.get(idText(channel.id)) || [];
        if (matching.length === 0) continue;
        selectedChannels.push(channel);
        selectedClients.push(...matching);
      }
    }
  }

  const ownId = idText(selfClientId);
  const visibleClients = hideOwnClient && ownId
    ? selectedClients.filter(client => idText(client.id) !== ownId)
    : selectedClients;
  addUnique(result.clientIds, new Set(), visibleClients);
  addUnique(result.channelIds, new Set(), selectedChannels);
  return result;
}

export function resolveWhisperWireTargets({
  list,
  serverUid,
  currentChannelId,
  channels,
  clients,
  selfClientId,
}) {
  const result = { clientUids: [], channelIds: [] };
  if (!list || !serverUid) return result;

  const targetMode = list.targetMode === WHISPER_TARGET_MODE.group
    ? WHISPER_TARGET_MODE.group
    : WHISPER_TARGET_MODE.list;
  if (targetMode !== WHISPER_TARGET_MODE.list) return result;

  const channelList = (Array.isArray(channels) ? channels : [])
    .filter(channel => channel && idText(channel.id));
  const clientList = activeClients(clients)
    .map(clientWithNativeProperties)
    .filter(client => Number(client.type ?? 0) === 0);
  const ownId = idText(selfClientId);
  const visibleUids = new Set(
    clientList
      .filter(client => !ownId || idText(client.id) !== ownId)
      .map(client => idText(client.uid))
      .filter(Boolean),
  );
  const seenClientUids = new Set();
  const seenChannelIds = new Set();
  const targets = Array.isArray(list.targets) ? list.targets : [];

  for (const target of targets) {
    if (!target || !serverUid) continue;
    if (target.kind === "client") {
      if (!targetServerMatches(target, serverUid)) continue;
      const uid = idText(target.uid);
      if (!uid || !visibleUids.has(uid) || seenClientUids.has(uid)) continue;
      seenClientUids.add(uid);
      result.clientUids.push(uid);
    } else if (target.kind === "channel") {
      const matchingChannels = channelsForEntryTarget({
        target,
        channels: channelList,
        serverUid,
      });
      for (const channel of matchingChannels) {
        const id = idText(channel.id);
        if (!id || seenChannelIds.has(id)) continue;
        seenChannelIds.add(id);
        result.channelIds.push(id);
      }
    }
  }
  return result;
}

export function pruneWhisperDirectTargets(direct, {
  clients,
  channels,
}) {
  const result = { clientUids: [], channelIds: [] };
  if (!direct) return result;

  const activeUids = new Set(
    activeClients(clients)
      .filter(client => Number(client.type ?? 0) === 0)
      .map(client => idText(client.uid))
      .filter(Boolean),
  );
  const existingChannelIds = new Set(
    (Array.isArray(channels) ? channels : [])
      .map(channel => idText(channel?.id))
      .filter(Boolean),
  );
  const seenClientUids = new Set();
  const seenChannelIds = new Set();

  for (const value of Array.isArray(direct.clientUids) ? direct.clientUids : []) {
    const uid = idText(value);
    if (!uid || !activeUids.has(uid) || seenClientUids.has(uid)) continue;
    seenClientUids.add(uid);
    result.clientUids.push(uid);
  }
  for (const value of Array.isArray(direct.channelIds) ? direct.channelIds : []) {
    const id = idText(value);
    if (!id || !existingChannelIds.has(id) || seenChannelIds.has(id)) continue;
    seenChannelIds.add(id);
    result.channelIds.push(id);
  }
  return result;
}
