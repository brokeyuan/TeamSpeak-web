export const CONTACT_STORAGE_KEY = "tsweb_directory_contacts_v1";

function text(value, maximum) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maximum)
    : "";
}

export function normalizeContact(entry) {
  const id = text(entry?.id, 256);
  const name = text(entry?.name, 256);
  if (!id || !name) return null;
  return {
    id,
    name,
    status: entry?.status === "online" ? "online" : "offline",
    ...(text(entry?.avatarUrl, 1024) ? { avatarUrl: text(entry.avatarUrl, 1024) } : {}),
  };
}

export function normalizeContacts(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const contacts = [];
  for (const entry of value) {
    const normalized = normalizeContact(entry);
    if (!normalized || seen.has(normalized.id)) continue;
    seen.add(normalized.id);
    contacts.push(normalized);
  }
  return contacts;
}

export function readContacts(storage = globalThis.localStorage) {
  try {
    return normalizeContacts(
      JSON.parse(storage.getItem(CONTACT_STORAGE_KEY) || "[]"),
    );
  } catch {
    return [];
  }
}
