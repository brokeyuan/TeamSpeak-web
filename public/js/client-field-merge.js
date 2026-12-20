function hasUid(value) {
  return typeof value === "string" && value.length > 0;
}

export function mergeClientFields(previous, update) {
  if (!previous) return update;
  const merged = { ...previous };
  for (const [key, value] of Object.entries(update ?? {})) {
    if (value === undefined) continue;
    if (key === "uid" && !hasUid(value)) continue;
    merged[key] = value;
  }
  return merged;
}

export function clientIdentityMatches(previous, update) {
  if (!previous) return false;
  return !hasUid(update?.uid) || previous.uid === update.uid;
}

export function mergeClientSnapshot(previous, update) {
  return clientIdentityMatches(previous, update)
    ? mergeClientFields(previous, update)
    : update;
}

export function resolveEventMemberIdentity(clients, id, uid) {
  const members = (clients ?? []).filter(client => client?.type === 0);
  const hasId = id !== undefined && id !== null && id !== "";
  if (hasId) {
    const exact = members.find(client =>
      String(client.id) === String(id) &&
      (!hasUid(uid) || client.uid === uid)
    );
    if (exact) return exact;
  }
  if (!hasUid(uid)) return null;
  const byUid = members.filter(client => client.uid === uid);
  return byUid.length === 1 ? byUid[0] : null;
}
