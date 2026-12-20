export const SERVER_BOOKMARK_STORAGE_KEY = "tsweb_directory_server_bookmarks_v1";

const BOOKMARK_TYPES = new Set(["folder", "server"]);
const ERROR_CODES = new Set([
  "invalid-address",
  "invalid-name",
  "missing",
  "invalid-move",
  "storage",
]);

let generatedIdSequence = 0;

function text(value, maximum) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maximum)
    : "";
}

function addressKey(address) {
  return text(address, 512).toLocaleLowerCase();
}

function throwCode(code) {
  throw new Error(code);
}

function hasOwn(value, key) {
  return value !== null
    && typeof value === "object"
    && Object.prototype.hasOwnProperty.call(value, key);
}

function validPort(value) {
  if (!/^\d{1,5}$/.test(value)) return false;
  const port = Number(value);
  return port >= 1 && port <= 65535;
}

function validIPv4(value) {
  const parts = value.split(".");
  return parts.length === 4
    && parts.every((part) => /^\d{1,3}$/.test(part)
      && Number(part) >= 0
      && Number(part) <= 255);
}

function validIPv6(value) {
  if (!value || !value.includes(":") || value.includes("%")) return false;

  const compressed = value.split("::");
  if (compressed.length > 2) return false;

  const left = compressed[0] === "" ? [] : compressed[0].split(":");
  const right = compressed.length === 2 && compressed[1] !== ""
    ? compressed[1].split(":")
    : [];
  const parts = [...left, ...right];
  if (parts.some((part) => part === "")) return false;

  let segmentCount = 0;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (part.includes(".")) {
      if (index !== parts.length - 1 || !validIPv4(part)) return false;
      segmentCount += 2;
    } else {
      if (!/^[0-9a-fA-F]{1,4}$/.test(part)) return false;
      segmentCount += 1;
    }
  }

  return compressed.length === 2 ? segmentCount < 8 : segmentCount === 8;
}

function validHostname(value) {
  if (value.length > 253) return false;
  if (/^[\d.]+$/.test(value)) return validIPv4(value);

  return value.split(".").every(
    (label) => label.length >= 1
      && label.length <= 63
      && /^[A-Za-z0-9-]+$/.test(label)
      && !label.startsWith("-")
      && !label.endsWith("-"),
  );
}

export function validBookmarkAddress(address) {
  if (typeof address !== "string") return false;
  const value = address.trim();
  // The official server directory also returns single-label nicknames, including spaces and numbers.
  if (/^(?=.*[\p{L}\p{N}])[\p{L}\p{M}\p{N}\p{So}_'’ -]{1,64}$/u.test(value)) return true;
  if (!value || /[\s/\\?#@]/.test(value) || value.includes("://")) {
    return false;
  }

  if (value.startsWith("[")) {
    const closingBracket = value.indexOf("]");
    if (closingBracket < 0 || !validIPv6(value.slice(1, closingBracket))) {
      return false;
    }
    const remainder = value.slice(closingBracket + 1);
    return remainder === "" || (
      remainder.startsWith(":")
      && validPort(remainder.slice(1))
    );
  }

  const colonCount = (value.match(/:/g) || []).length;
  if (colonCount === 0) return validHostname(value);
  if (colonCount > 1) return validIPv6(value);

  const separator = value.lastIndexOf(":");
  const host = value.slice(0, separator);
  const port = value.slice(separator + 1);
  return validHostname(host) && validPort(port);
}

export function normalizeServerBookmark(entry) {
  const address = text(entry?.address, 512);
  const name = text(entry?.name, 256);
  if (!address || !name) return null;
  return { address, name };
}

export function normalizeServerBookmarks(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const entries = [];
  for (const entry of value) {
    const normalized = normalizeServerBookmark(entry);
    if (!normalized) continue;
    const key = addressKey(normalized.address);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    entries.push(normalized);
  }
  return entries;
}

function bookmarkName(value) {
  const name = text(value, 256);
  if (!name) throwCode("invalid-name");
  return name;
}

function bookmarkAddress(value) {
  if (typeof value !== "string") throwCode("invalid-address");
  const address = text(value, 512);
  if (!address || !validBookmarkAddress(address)) {
    throwCode("invalid-address");
  }
  return address;
}

function optionalNickname(value, code) {
  if (typeof value !== "string") throwCode(code);
  const nickname = text(value, 30);
  return nickname || undefined;
}

function optionalDefaultChannel(value, code) {
  if (value === undefined) return undefined;
  if (typeof value === "string") {
    const channel = text(value, 256);
    return channel || undefined;
  }
  throwCode(code);
}

function optionalIdentityId(value, code) {
  if (typeof value !== "string") throwCode(code);
  return text(value, 256) || undefined;
}

function optionalBoolean(value, code) {
  if (typeof value !== "boolean") throwCode(code);
  return value;
}

function bookmarkType(value, code) {
  if (typeof value !== "string" || !BOOKMARK_TYPES.has(value)) {
    throwCode(code);
  }
  return value;
}

function parentIdFromValue(value, code, fallback = "") {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value !== "string") throwCode(code);
  const parentId = value.trim();
  return parentId || fallback;
}

function bookmarkIdFromValue(value) {
  if (typeof value !== "string" || !value || value.trim() !== value) {
    throwCode("storage");
  }
  return value;
}

function outputNode(node) {
  const result = {
    id: node.id,
    type: node.type,
    parentId: node.parentId,
    name: node.name,
  };
  if (node.type === "server") {
    result.address = node.address;
    if (node.serverUid) result.serverUid = node.serverUid;
    if (node.identityId !== undefined) result.identityId = node.identityId;
    if (node.autoConnect !== undefined) result.autoConnect = node.autoConnect;
    if (node.connectMuted !== undefined) {
      result.connectMuted = node.connectMuted;
    }
  }
  if (node.nickname !== undefined) result.nickname = node.nickname;
  if (node.defaultChannel !== undefined) {
    result.defaultChannel = node.defaultChannel;
  }
  return result;
}

function storedNode(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throwCode("storage");
  }

  const type = bookmarkType(value.type, "storage");
  const parentId = hasOwn(value, "parentId")
    ? parentIdFromValue(value.parentId, "storage")
    : "";
  if (hasOwn(value, "parentId") && typeof value.parentId !== "string") {
    throwCode("storage");
  }

  const node = {
    id: bookmarkIdFromValue(value.id),
    type,
    parentId,
    name: bookmarkName(value.name),
  };
  if (type === "server") {
    node.address = bookmarkAddress(value.address);
    if (value.serverUid) node.serverUid = text(value.serverUid, 256);
    if (hasOwn(value, "identityId")) {
      const identityId = optionalIdentityId(value.identityId, "storage");
      if (identityId !== undefined) node.identityId = identityId;
    }
    if (hasOwn(value, "autoConnect")) {
      node.autoConnect = optionalBoolean(value.autoConnect, "storage");
    }
    if (hasOwn(value, "connectMuted")) {
      node.connectMuted = optionalBoolean(value.connectMuted, "storage");
    }
  }
  if (hasOwn(value, "nickname")) {
    const nickname = optionalNickname(value.nickname, "storage");
    if (nickname !== undefined) node.nickname = nickname;
  }
  if (hasOwn(value, "defaultChannel")) {
    const defaultChannel = optionalDefaultChannel(
      value.defaultChannel,
      "storage",
    );
    if (defaultChannel !== undefined) node.defaultChannel = defaultChannel;
  }
  return node;
}

function legacyBookmarkId(address) {
  return `legacy-v1-server:${encodeURIComponent(address.toLowerCase())}`;
}

function legacyTree(value) {
  const seen = new Set();
  const tree = [];
  for (const rawEntry of value) {
    if (
      rawEntry === null
      || typeof rawEntry !== "object"
      || Array.isArray(rawEntry)
    ) {
      throwCode("storage");
    }
    const normalized = normalizeServerBookmark(rawEntry);
    if (!normalized) throwCode("storage");
    const key = addressKey(normalized.address);
    if (seen.has(key)) continue;
    seen.add(key);
    const node = {
      id: legacyBookmarkId(normalized.address),
      type: "server",
      parentId: "",
      name: normalized.name,
      address: normalized.address,
    };
    if (hasOwn(rawEntry, "identityId")) {
      const identityId = optionalIdentityId(rawEntry.identityId, "storage");
      if (identityId !== undefined) node.identityId = identityId;
    }
    if (hasOwn(rawEntry, "autoConnect")) {
      node.autoConnect = optionalBoolean(rawEntry.autoConnect, "storage");
    }
    if (hasOwn(rawEntry, "connectMuted")) {
      node.connectMuted = optionalBoolean(rawEntry.connectMuted, "storage");
    }
    tree.push(node);
  }
  return tree;
}

function createBookmarkState(nodes, code = "storage") {
  const byId = new Map();
  for (const node of nodes) {
    if (!node?.id || byId.has(node.id)) throwCode(code);
    byId.set(node.id, node);
  }

  const children = new Map([["", []]]);
  for (const id of byId.keys()) children.set(id, []);
  for (const node of byId.values()) {
    if (!node.parentId) {
      children.get("").push(node.id);
      continue;
    }
    const parent = byId.get(node.parentId);
    if (!parent || parent.type !== "folder") throwCode(code);
    children.get(node.parentId).push(node.id);
  }

  const flattenedIds = [];
  const visited = new Set();
  function visit(id) {
    if (visited.has(id)) throwCode(code);
    visited.add(id);
    flattenedIds.push(id);
    for (const childId of children.get(id) || []) visit(childId);
  }
  for (const rootId of children.get("")) visit(rootId);
  if (flattenedIds.length !== byId.size) throwCode(code);

  return { byId, children };
}

function flattenBookmarkState(state) {
  const result = [];
  function visit(id) {
    const node = state.byId.get(id);
    result.push(outputNode(node));
    for (const childId of state.children.get(id) || []) visit(childId);
  }
  for (const rootId of state.children.get("") || []) visit(rootId);
  return result;
}

function decodeBookmarks(raw) {
  if (raw === null || raw === undefined || raw === "") return [];
  if (typeof raw !== "string") throwCode("storage");

  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throwCode("storage");
  }
  if (!Array.isArray(value)) throwCode("storage");
  if (value.length === 0) return [];

  let treeEntries = 0;
  let legacyEntries = 0;
  for (const entry of value) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      throwCode("storage");
    }
    if (hasOwn(entry, "id") || hasOwn(entry, "type")) treeEntries += 1;
    if (!hasOwn(entry, "type") && (
      hasOwn(entry, "address") || hasOwn(entry, "name")
    )) {
      legacyEntries += 1;
    }
  }
  if (treeEntries && legacyEntries) throwCode("storage");

  if (legacyEntries) return legacyTree(value);
  if (!treeEntries) throwCode("storage");
  const nodes = value.map(storedNode);
  return flattenBookmarkState(createBookmarkState(nodes));
}

function storageApi(storage, writable) {
  let candidate = storage;
  try {
    if (candidate === undefined) candidate = globalThis.localStorage;
    if (
      candidate === null
      || typeof candidate?.getItem !== "function"
      || (writable && typeof candidate?.setItem !== "function")
    ) {
      throwCode("storage");
    }
  } catch {
    throwCode("storage");
  }
  return candidate;
}

function readStorageValue(api) {
  try {
    return api.getItem(SERVER_BOOKMARK_STORAGE_KEY);
  } catch {
    throwCode("storage");
  }
}

function decodeStorageValue(api) {
  try {
    return decodeBookmarks(readStorageValue(api));
  } catch {
    throwCode("storage");
  }
}

export function readBookmarkTree(storage) {
  const api = storageApi(storage, false);
  return decodeStorageValue(api);
}

function requireEntry(action) {
  if (
    action?.entry === null
    || typeof action?.entry !== "object"
    || Array.isArray(action.entry)
  ) {
    throwCode("invalid-name");
  }
  return action.entry;
}

function requireId(value) {
  if (typeof value !== "string" || !value) throwCode("missing");
  return value;
}

function explicitNewId(state, value) {
  if (value === undefined) return undefined;
  const id = bookmarkIdFromValue(value);
  if (state.byId.has(id)) throwCode("storage");
  return id;
}

function generateBookmarkId(state) {
  let candidate;
  do {
    generatedIdSequence += 1;
    const randomPart = Math.random().toString(36).slice(2, 10);
    const uuid = globalThis.crypto?.randomUUID?.();
    candidate = typeof uuid === "string"
      ? `bookmark-${uuid}`
      : `bookmark-${Date.now().toString(36)}-${generatedIdSequence}-${randomPart}`;
  } while (state.byId.has(candidate));
  return candidate;
}

function newBookmarkId(state, preferred) {
  return explicitNewId(state, preferred) || generateBookmarkId(state);
}

function targetParent(state, parentId, movingId) {
  if (!parentId) return "";
  const parent = state.byId.get(parentId);
  if (!parent) throwCode("missing");
  if (parent.type !== "folder") throwCode("invalid-move");

  if (movingId) {
    let ancestor = parent;
    while (ancestor) {
      if (ancestor.id === movingId) throwCode("invalid-move");
      ancestor = ancestor.parentId
        ? state.byId.get(ancestor.parentId)
        : undefined;
    }
  }
  return parentId;
}

function siblingBeforeId(value) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") throwCode("invalid-move");
  return value.trim();
}

function insertSibling(state, parentId, id, beforeId) {
  const siblings = state.children.get(parentId);
  const index = beforeId ? siblings.indexOf(beforeId) : -1;
  if (index >= 0) siblings.splice(index, 0, id);
  else siblings.push(id);
}

function removeSibling(state, parentId, id) {
  const siblings = state.children.get(parentId);
  const index = siblings.indexOf(id);
  if (index >= 0) siblings.splice(index, 1);
}

function actionNode(entry, id, parentId) {
  const type = bookmarkType(entry.type, "invalid-name");
  const node = {
    id,
    type,
    parentId,
    name: bookmarkName(entry.name),
  };
  if (type === "server") {
    node.address = bookmarkAddress(entry.address);
    if (entry.serverUid) node.serverUid = text(entry.serverUid, 256);
    if (hasOwn(entry, "identityId")) {
      const identityId = optionalIdentityId(entry.identityId, "invalid-name");
      if (identityId !== undefined) node.identityId = identityId;
    }
    if (hasOwn(entry, "autoConnect")) {
      node.autoConnect = optionalBoolean(entry.autoConnect, "invalid-name");
    }
    if (hasOwn(entry, "connectMuted")) {
      node.connectMuted = optionalBoolean(entry.connectMuted, "invalid-name");
    }
  }
  if (hasOwn(entry, "nickname")) {
    const nickname = optionalNickname(entry.nickname, "invalid-name");
    if (nickname !== undefined) node.nickname = nickname;
  }
  if (hasOwn(entry, "defaultChannel")) {
    const defaultChannel = optionalDefaultChannel(
      entry.defaultChannel,
      "invalid-name",
    );
    if (defaultChannel !== undefined) node.defaultChannel = defaultChannel;
  }
  return node;
}

function cloneWithIdentity(node, id, parentId) {
  const clone = {
    id,
    type: node.type,
    parentId,
    name: node.name,
  };
  if (node.type === "server") {
    clone.address = node.address;
    if (node.serverUid) clone.serverUid = node.serverUid;
    if (node.identityId !== undefined) clone.identityId = node.identityId;
    if (node.autoConnect !== undefined) clone.autoConnect = node.autoConnect;
    if (node.connectMuted !== undefined) {
      clone.connectMuted = node.connectMuted;
    }
  }
  if (node.nickname !== undefined) clone.nickname = node.nickname;
  if (node.defaultChannel !== undefined) {
    clone.defaultChannel = node.defaultChannel;
  }
  return clone;
}

function addNode(state, action) {
  const entry = requireEntry(action);
  const parentId = parentIdFromValue(
    entry.parentId,
    "invalid-move",
  );
  targetParent(state, parentId);
  const id = newBookmarkId(state, entry.id);
  const node = actionNode(entry, id, parentId);
  state.byId.set(id, node);
  state.children.set(id, []);
  insertSibling(state, parentId, id, siblingBeforeId(action.beforeId));
}

function editNode(state, action) {
  const id = requireId(action.id);
  const current = state.byId.get(id);
  if (!current) throwCode("missing");
  const entry = requireEntry(action);
  const next = cloneWithIdentity(current, id, current.parentId);
  const typeChanged = hasOwn(entry, "type");

  if (typeChanged) {
    next.type = bookmarkType(entry.type, "invalid-name");
  }
  if (hasOwn(entry, "name")) next.name = bookmarkName(entry.name);
  if (hasOwn(entry, "address")) {
    if (next.type === "server") next.address = bookmarkAddress(entry.address);
    else delete next.address;
    if (addressKey(next.address) !== addressKey(current.address)) delete next.serverUid;
  }
  if (next.type === "server" && entry.serverUid) next.serverUid = text(entry.serverUid, 256);
  if (hasOwn(entry, "nickname")) {
    const nickname = optionalNickname(entry.nickname, "invalid-name");
    if (nickname === undefined) delete next.nickname;
    else next.nickname = nickname;
  }
  if (hasOwn(entry, "defaultChannel")) {
    const defaultChannel = optionalDefaultChannel(
      entry.defaultChannel,
      "invalid-name",
    );
    if (defaultChannel === undefined) delete next.defaultChannel;
    else next.defaultChannel = defaultChannel;
  }
  if (hasOwn(entry, "identityId")) {
    const identityId = optionalIdentityId(entry.identityId, "invalid-name");
    if (identityId === undefined) delete next.identityId;
    else next.identityId = identityId;
  }
  if (hasOwn(entry, "autoConnect")) {
    next.autoConnect = optionalBoolean(entry.autoConnect, "invalid-name");
  }
  if (hasOwn(entry, "connectMuted")) {
    next.connectMuted = optionalBoolean(entry.connectMuted, "invalid-name");
  }
  if (next.type === "folder") {
    delete next.address;
    delete next.serverUid;
    delete next.identityId;
    delete next.autoConnect;
    delete next.connectMuted;
  } else if (!next.address) {
    throwCode("invalid-address");
  }
  if (
    typeChanged
    && next.type === "server"
    && (state.children.get(id) || []).length > 0
  ) {
    throwCode("invalid-move");
  }

  const parentChanged = hasOwn(entry, "parentId")
    && parentIdFromValue(entry.parentId, "invalid-move") !== current.parentId;
  if (parentChanged) {
    const parentId = parentIdFromValue(entry.parentId, "invalid-move");
    targetParent(state, parentId, id);
    removeSibling(state, current.parentId, id);
    next.parentId = parentId;
    state.byId.set(id, next);
    insertSibling(state, parentId, id, siblingBeforeId(action.beforeId));
    return;
  }

  state.byId.set(id, next);
  if (hasOwn(action, "beforeId")) {
    removeSibling(state, current.parentId, id);
    insertSibling(
      state,
      current.parentId,
      id,
      siblingBeforeId(action.beforeId),
    );
  }
}

function subtreeIds(state, id) {
  const ids = [];
  function visit(currentId) {
    ids.push(currentId);
    for (const childId of state.children.get(currentId) || []) visit(childId);
  }
  visit(id);
  return ids;
}

function removeNode(state, action) {
  const id = requireId(action.id);
  const node = state.byId.get(id);
  if (!node) throwCode("missing");
  removeSibling(state, node.parentId, id);
  for (const descendantId of subtreeIds(state, id)) {
    state.children.delete(descendantId);
    state.byId.delete(descendantId);
  }
}

function copiedName(name) {
  const suffix = " Copy";
  return `${name.slice(0, 256 - suffix.length)}${suffix}`;
}

function duplicateNode(state, action) {
  const id = requireId(action.id);
  const source = state.byId.get(id);
  if (!source) throwCode("missing");

  const preferredId = action.entry && typeof action.entry === "object"
    ? action.entry.id
    : undefined;
  const copyId = newBookmarkId(state, preferredId);
  const copy = cloneWithIdentity(source, copyId, source.parentId);
  copy.name = copiedName(source.name);
  state.byId.set(copyId, copy);
  state.children.set(copyId, []);

  const siblings = state.children.get(source.parentId);
  const sourceIndex = siblings.indexOf(id);
  siblings.splice(sourceIndex + 1, 0, copyId);

  function duplicateChildren(sourceParentId, copyParentId) {
    for (const childId of [...(state.children.get(sourceParentId) || [])]) {
      const child = state.byId.get(childId);
      const childCopyId = generateBookmarkId(state);
      const childCopy = cloneWithIdentity(child, childCopyId, copyParentId);
      state.byId.set(childCopyId, childCopy);
      state.children.set(childCopyId, []);
      state.children.get(copyParentId).push(childCopyId);
      duplicateChildren(childId, childCopyId);
    }
  }
  duplicateChildren(id, copyId);
}

function moveNode(state, action) {
  const id = requireId(action.id);
  const node = state.byId.get(id);
  if (!node) throwCode("missing");
  const parentId = parentIdFromValue(action.parentId, "invalid-move");
  targetParent(state, parentId, id);
  removeSibling(state, node.parentId, id);
  const moved = cloneWithIdentity(node, id, parentId);
  state.byId.set(id, moved);
  insertSibling(
    state,
    parentId,
    id,
    siblingBeforeId(action.beforeId),
  );
}

function applyBookmarkAction(tree, action) {
  if (action === null || typeof action !== "object" || Array.isArray(action)) {
    throwCode("missing");
  }
  const state = createBookmarkState(tree);
  switch (action.kind) {
    case "add":
      addNode(state, action);
      break;
    case "edit":
      editNode(state, action);
      break;
    case "remove":
      removeNode(state, action);
      break;
    case "duplicate":
      duplicateNode(state, action);
      break;
    case "move":
      moveNode(state, action);
      break;
    default:
      throwCode("missing");
  }
  return flattenBookmarkState(state);
}

export function changeBookmarkTree(action, storage) {
  const api = storageApi(storage, true);
  const current = decodeStorageValue(api);

  let updated;
  try {
    updated = applyBookmarkAction(current, action);
  } catch (error) {
    if (error instanceof Error && ERROR_CODES.has(error.message)) throw error;
    throwCode("storage");
  }

  try {
    api.setItem(SERVER_BOOKMARK_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    throwCode("storage");
  }
  return updated;
}

export function readServerBookmarks(storage) {
  try {
    return normalizeServerBookmarks(
      readBookmarkTree(storage)
        .filter((entry) => entry.type === "server")
        .map((entry) => ({ address: entry.address, name: entry.name })),
    );
  } catch {
    return [];
  }
}
