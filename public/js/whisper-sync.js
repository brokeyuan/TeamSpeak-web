const LEGACY_KEY = "tsweb_whisper_lists_v1";
export const MAX_WHISPER_LISTS = 128;
export const MAX_USER_WHISPER_LISTS = 64;
const CONFLICT_PREFIX = "conflict-";

function defaultStorage() {
  try { return globalThis.localStorage ?? null; }
  catch { return null; }
}

function readStorage(key, backing = defaultStorage()) {
  try { return JSON.parse(backing?.getItem(key) ?? "null"); }
  catch { return null; }
}

function writeStorage(key, value, backing = defaultStorage()) {
  try { backing?.setItem(key, JSON.stringify(value)); }
  catch { /* The connected bridge can still synchronize in this tab. */ }
}

const same = (first, second) => JSON.stringify(first) === JSON.stringify(second);

function targetKey(target) {
  if (target.kind === "client") return `client:${target.serverUid ?? ""}:${target.uid}`;
  if (target.kind === "channel") return `channel:${target.serverUid ?? ""}:${target.path || target.channelId}`;
  return `group:${target.serverUid ?? ""}:${target.groupType}:${target.groupId}:${target.range}`;
}

function listTargetMode(list) {
  if (list?.targetMode === "group" || list?.targetMode === "list") return list.targetMode;
  return list?.targets?.some(target => target.kind === "group") ? "group" : "list";
}

function mergeTargetField(oldValue, nextValue, syncedValue) {
  if (same(nextValue, syncedValue)) return { value: nextValue, conflict: false };
  if (same(nextValue, oldValue)) return { value: syncedValue, conflict: false };
  if (same(syncedValue, oldValue)) return { value: nextValue, conflict: false };
  return { value: syncedValue, conflict: true };
}

function mergedGroupTarget(base, local, remote) {
  if (!base && !local && !remote) return { target: null, conflict: false };
  const fields = new Set([
    ...Object.keys(base || {}),
    ...Object.keys(local || {}),
    ...Object.keys(remote || {}),
  ]);
  fields.delete("id");
  const target = {};
  let conflict = false;
  for (const field of fields) {
    const merged = mergeTargetField(base?.[field], local?.[field], remote?.[field]);
    conflict ||= merged.conflict;
    if (merged.value !== undefined) target[field] = merged.value;
  }
  if (!Object.keys(target).length) return { target: null, conflict };
  target.id = remote?.id ?? local?.id ?? base?.id;
  return { target, conflict };
}

function mergedTargets(base, local, remote) {
  const baseGroup = base.find(target => target.kind === "group");
  const localGroup = local.find(target => target.kind === "group");
  const remoteGroup = remote.find(target => target.kind === "group");
  const previous = new Map(base.map(target => [targetKey(target), target]));
  const current = new Map(local.map(target => [targetKey(target), target]));
  const latest = new Map(remote.map(target => [targetKey(target), target]));
  const isGroup = target => target.kind === "group";
  const keys = new Set(
    [previous, current, latest]
      .flatMap(entries => [...entries.keys()])
      .filter(key => {
        return !isGroup(previous.get(key) ?? current.get(key) ?? latest.get(key));
      }),
  );
  const group = mergedGroupTarget(baseGroup, localGroup, remoteGroup);
  const targets = group.target ? [group.target] : [];
  let conflict = false;
  for (const key of keys) {
    const old = previous.get(key);
    const next = current.get(key);
    const synced = latest.get(key);
    let selected;
    if (same(next, synced)) selected = next;
    else if (same(next, old)) selected = synced;
    else if (same(synced, old)) selected = next;
    else {
      conflict = true;
      selected = synced;
    }
    if (selected) targets.push(selected);
  }
  return { targets, conflict: conflict || group.conflict };
}

function mergeConcurrentList(base, local, remote) {
  const baseName = base?.name ?? remote.name;
  const localNamed = local.name !== baseName;
  const remoteNamed = remote.name !== baseName;
  const preferLocalName = localNamed && !remoteNamed;
  const nameConflict = localNamed && remoteNamed && local.name !== remote.name;
  const targetMerge = mergedTargets(base?.targets ?? [], local.targets, remote.targets);
  const baseMode = listTargetMode(base);
  const localMode = listTargetMode(local);
  const remoteMode = listTargetMode(remote);
  const localModeChanged = localMode !== baseMode;
  const remoteModeChanged = remoteMode !== baseMode;
  const preferLocalMode = localModeChanged && !remoteModeChanged;
  const modeConflict = localModeChanged && remoteModeChanged && localMode !== remoteMode;
  return {
    list: {
      ...remote,
      name: preferLocalName ? local.name : remote.name,
      createdAt: Math.min(base?.createdAt ?? local.createdAt, local.createdAt, remote.createdAt),
      updatedAt: Math.max(local.updatedAt, remote.updatedAt),
      targetMode: preferLocalMode ? localMode : remoteMode,
      targets: targetMerge.targets,
    },
    lossy: nameConflict || modeConflict || targetMerge.conflict,
  };
}

function stableHash(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function conflictCopy(local, remote) {
  const id = CONFLICT_PREFIX + stableHash([local.id, JSON.stringify(local), JSON.stringify(remote ?? null)].join("\0"));
  const suffix = " (conflict)";
  return {
    ...local,
    id,
    name: local.name.slice(0, 256 - suffix.length) + suffix,
    createdAt: Math.min(local.createdAt, remote?.createdAt ?? local.createdAt),
    updatedAt: Math.max(local.updatedAt, remote?.updatedAt ?? local.updatedAt),
    targets: local.targets.map(target => ({ ...target })),
  };
}

export function isWhisperConflictListId(id) {
  return typeof id === "string" && id.startsWith(CONFLICT_PREFIX);
}

export function mergeWhisperLists(base, local, remote, { maxLists = MAX_WHISPER_LISTS } = {}) {
  const previous = new Map(base.map(list => [list.id, list]));
  const current = new Map(local.map(list => [list.id, list]));
  const latest = new Map(remote.map(list => [list.id, list]));
  const recoveries = [];
  let conflict = false;
  let overflow = latest.size > maxLists;
  for (const id of new Set([...previous.keys(), ...current.keys(), ...latest.keys()])) {
    const old = previous.get(id);
    const next = current.get(id);
    const synced = latest.get(id);
    let selected;
    if (same(next, synced)) selected = next;
    else if (same(next, old)) selected = synced;
    else if (same(synced, old)) selected = next;
    else {
      conflict = true;
      if (next && synced) {
        const merged = mergeConcurrentList(old, next, synced);
        selected = merged.list;
        if (merged.lossy) recoveries.push(conflictCopy(next, synced));
      } else if (next) {
        // Keep the deletion revision at the original ID and recover the local edit separately.
        selected = synced;
        recoveries.push(conflictCopy(next, synced));
      } else {
        // A remotely edited list survives a concurrent local deletion.
        selected = synced;
      }
    }
    if (selected) latest.set(id, selected);
    else latest.delete(id);
  }
  const recoveryIds = [];
  for (const recovery of recoveries) {
    if (latest.has(recovery.id)) continue;
    if (latest.size >= maxLists) {
      overflow = true;
      break;
    }
    latest.set(recovery.id, recovery);
    recoveryIds.push(recovery.id);
  }
  return { lists: Array.from(latest.values()), conflict, overflow, recoveryIds };
}

/** Synchronize lists after TS3 has proved the connected identity. */
export function createWhisperSyncStorage(backing = defaultStorage()) {
  let activeKey = LEGACY_KEY;
  const legacy = readStorage(LEGACY_KEY, backing)?.lists ?? [];
  return {
    legacy,
    changeKey(key) { activeKey = key; },
    storage: {
      getItem() { return JSON.stringify(readStorage(activeKey, backing)); },
      setItem(_, json) {
        try { if (activeKey) backing?.setItem(activeKey, json); }
        catch { /* The connected bridge can still synchronize in this tab. */ }
      },
    },
  };
}

export function createWhisperSync({ store, request, storage, onError, storageBacking = defaultStorage() }) {
  let active;
  let applying = false;

  function apply(lists) {
    if (same(lists, store.getLists())) return;
    applying = true;
    try { store.replaceLists(lists); }
    finally { applying = false; }
  }

  function persist(connection) {
    writeStorage(connection.key + ":base", connection.base, storageBacking);
  }

  function adopt(connection, snapshot) {
    if (snapshot.revision < connection.base.revision) return true;
    const { lists, conflict, overflow } = mergeWhisperLists(
      connection.base.lists,
      store.getLists(),
      snapshot.lists,
    );
    if (overflow) {
      onError("capacity");
      return false;
    }
    connection.base = snapshot;
    persist(connection);
    apply(lists);
    if (conflict) onError("conflict");
    return true;
  }

  async function readRemote(connection) {
    const result = await request("readWhisperLists", {});
    if (active !== connection) return false;
    if (!result.snapshot || result.error) {
      connection.failure = "unavailable";
      onError("unavailable");
      return false;
    }
    if (result.snapshot.revision < connection.base.revision) {
      // Preserve this device's lists if the bridge replaced its data directory.
      connection.base = { ...result.snapshot, lists: [] };
    }
    if (!adopt(connection, result.snapshot)) {
      connection.failure = "capacity";
      return false;
    }
    connection.failure = null;
    connection.ready = true;
    return true;
  }

  async function flush(connection) {
    if (active !== connection || connection.busy) return;
    if (!connection.available) {
      connection.failure = "unavailable";
      return;
    }
    connection.busy = true;
    try {
      if (!connection.ready && !await readRemote(connection)) return;
      if (connection.newest) {
        const newest = connection.newest;
        connection.newest = null;
        if (!adopt(connection, newest)) return;
      }
      while (active === connection) {
        const lists = store.getLists();
        if (same(lists, connection.base.lists)) break;
        const result = await request("writeWhisperLists", { lists, revision: connection.base.revision });
        if (active !== connection) return;
        if (!result.snapshot || result.error) {
          connection.failure = "unavailable";
          onError("unavailable");
          return;
        }
        if (!result.conflict) connection.base = { ...result.snapshot, lists };
        if (!adopt(connection, result.snapshot)) return;
        if (connection.newest) {
          const newest = connection.newest;
          connection.newest = null;
          if (!adopt(connection, newest)) return;
        }
      }
    } finally {
      connection.busy = false;
    }
  }

  function drain(connection) {
    if (!connection) return Promise.resolve();
    connection.dirty = true;
    if (connection.pending) return connection.pending;
    const pending = (async () => {
      while (active === connection && connection.dirty) {
        connection.dirty = false;
        await flush(connection);
      }
    })()
      .catch(() => {
        if (active !== connection) return;
        connection.failure = "unavailable";
        onError("unavailable");
      })
      .finally(() => { if (connection.pending === pending) connection.pending = null; });
    connection.pending = pending;
    return pending;
  }

  async function connect(scope, uid, available) {
    if (!scope || !uid) return;
    const key = LEGACY_KEY + ":" + scope + ":" + uid;
    const first = readStorage(key, storageBacking) === null;
    const scopeOwner = LEGACY_KEY + ":owner:" + scope;
    const existingOwner = readStorage(scopeOwner, storageBacking);
    storage.changeKey(key);
    const stored = readStorage(key, storageBacking)?.lists ?? [];
    const migrated = first && !existingOwner
      ? storage.legacy.map(list => ({ ...list, targets: list.targets.filter(target => target.serverUid === scope) }))
        .filter(list => list.targets.length) : [];
    if (!existingOwner) writeStorage(scopeOwner, uid, storageBacking);
    // Imported lists enter as local changes so the first device can upload them.
    const base = readStorage(key + ":base", storageBacking) ?? { revision: 0, lists: [] };
    const connection = {
      key,
      base,
      available: available === true,
      busy: false,
      dirty: false,
      ready: false,
      newest: null,
      pending: null,
      failure: null,
    };
    active = connection;
    apply(first ? migrated : stored);
    if (!available) return;
    await drain(connection);
  }

  store.subscribe(() => {
    if (active && !applying) void drain(active);
  });

  return {
    connect,
    async transaction(change, rollback) {
      const connection = active;
      if (connection) connection.failure = null;
      change();
      if (!connection) return true;
      if (connection.pending) await connection.pending;
      else await drain(connection);
      if (active !== connection) return true;
      if (!connection.failure) return true;
      applying = true;
      try { rollback(); }
      finally { applying = false; }
      return false;
    },
    async disconnect() {
      const connection = active;
      if (connection?.pending) await connection.pending;
      active = null;
      storage.changeKey(null);
      apply([]);
    },
    changed(snapshot) {
      if (!active || !snapshot || snapshot.revision <= active.base.revision) return;
      if (!active.newest || active.newest.revision < snapshot.revision) active.newest = snapshot;
      void drain(active);
    },
  };
}
