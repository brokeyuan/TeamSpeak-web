import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface WhisperListSnapshot {
  revision: number;
  lists: WhisperListRecord[];
}

interface WhisperListRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  targetMode?: "list" | "group";
  targets: Record<string, string>[];
}

export const DEFAULT_WHISPER_SYNC_MAX_FILES = 512;
export const DEFAULT_WHISPER_SYNC_MAX_BYTES = 64 * 1024 * 1024;
const MAX_BYTES = 128 * 1024;
const MAX_LISTS = 128;
const MAX_TARGETS = 32;
const listId = /^[a-zA-Z0-9_.:-]{1,128}$/;
const targetFields = new Set(["kind", "id", "uid", "channelId", "path", "serverUid", "scope",
  "groupType", "groupId", "range", "target", "type", "name", "serverName"]);

export interface WhisperListSyncLimits {
  maxFiles?: number;
  maxDirectoryBytes?: number;
}

function isTimestamp(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function validateLists(input: unknown, scope: string): WhisperListRecord[] {
  if (!Array.isArray(input) || input.length > MAX_LISTS || Buffer.byteLength(JSON.stringify(input)) > MAX_BYTES) {
    throw new Error("Invalid synchronized whisper lists");
  }
  const ids = new Set<string>();
  return input.map(list => {
    if (typeof list?.id !== "string" || !listId.test(list.id) || ids.has(list.id) ||
        typeof list.name !== "string" || !list.name.trim() || list.name.length > 256 ||
        !isTimestamp(list.createdAt) || !isTimestamp(list.updatedAt) ||
        (list.targetMode !== undefined && list.targetMode !== "list" && list.targetMode !== "group") ||
        !Array.isArray(list.targets) || list.targets.length > MAX_TARGETS) {
      throw new Error("Invalid synchronized whisper list");
    }
    ids.add(list.id);
    const targets = list.targets.map((target: unknown) => {
      if (target === null || typeof target !== "object" || Array.isArray(target)) {
        throw new Error("Invalid synchronized whisper target");
      }
      const group = target as Record<string, unknown>;
      if (group.serverUid !== scope ||
          (group.kind !== "client" && group.kind !== "channel" && group.kind !== "group")) {
        throw new Error("Whisper target belongs to another server");
      }
      const fields: [string, string][] = [];
      for (const [key, value] of Object.entries(group)) {
        if (!targetFields.has(key) || typeof value !== "string" || value.length > 512) {
          throw new Error("Invalid synchronized whisper target");
        }
        fields.push([key, value]);
      }
      return Object.fromEntries(fields);
    });
    return {
      id: list.id,
      name: list.name,
      createdAt: list.createdAt,
      updatedAt: list.updatedAt,
      ...(list.targetMode === undefined ? {} : { targetMode: list.targetMode }),
      targets,
    };
  });
}

export class WhisperListSync {
  readonly #directory: string;
  readonly #listeners = new Map<string, Set<(snapshot: WhisperListSnapshot) => void>>();
  readonly #maxFiles: number;
  readonly #maxDirectoryBytes: number;
  #commitTail = Promise.resolve();

  constructor(directory: string, limits: WhisperListSyncLimits = {}) {
    this.#directory = directory;
    this.#maxFiles = limits.maxFiles ?? DEFAULT_WHISPER_SYNC_MAX_FILES;
    this.#maxDirectoryBytes = limits.maxDirectoryBytes ?? DEFAULT_WHISPER_SYNC_MAX_BYTES;
    if (!Number.isSafeInteger(this.#maxFiles) || this.#maxFiles < 1 ||
        !Number.isSafeInteger(this.#maxDirectoryBytes) || this.#maxDirectoryBytes < 1) {
      throw new Error("Invalid whisper storage limits");
    }
  }

  #notify(key: string, snapshot: WhisperListSnapshot) {
    // Resolve the listener set at publish time. A peer may disconnect and be
    // replaced while this committed write is waiting in the queue.
    const listeners = this.#listeners.get(key);
    if (!listeners) return;
    for (const listener of [...listeners]) {
      try { listener(snapshot); }
      catch { /* A closed transport must not make a committed write look unsuccessful. */ }
    }
  }

  async #commit<T>(work: () => Promise<T>): Promise<T> {
    const preceding = this.#commitTail;
    let release!: () => void;
    this.#commitTail = new Promise(resolve => { release = resolve; });
    await preceding;
    try {
      return await work();
    } finally {
      release();
    }
  }

  async #directoryUsage(file: string): Promise<{ files: number; bytes: number; targetBytes: number }> {
    let entries;
    try {
      entries = await readdir(this.#directory, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { files: 0, bytes: 0, targetBytes: 0 };
      throw error;
    }
    let files = 0;
    let bytes = 0;
    let targetBytes = 0;
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const path = join(this.#directory, entry.name);
      const size = (await stat(path)).size;
      files++;
      bytes += size;
      if (path === file) targetBytes = size;
    }
    return { files, bytes, targetBytes };
  }

  async #readSnapshot(file: string, scope: string): Promise<WhisperListSnapshot> {
    try {
      const data = JSON.parse(await readFile(file, "utf8"));
      if (!isTimestamp(data.revision)) throw new Error("Whisper list data is unavailable");
      return { revision: data.revision, lists: validateLists(data.lists, scope) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { revision: 0, lists: [] };
      throw error;
    }
  }

  async #writeSnapshot(file: string, snapshot: WhisperListSnapshot): Promise<void> {
    const serialized = JSON.stringify(snapshot);
    if (Buffer.byteLength(serialized) > MAX_BYTES) {
      throw new Error("Synchronized whisper lists exceed the storage quota");
    }
    const usage = await this.#directoryUsage(file);
    const projectedFiles = usage.files + (usage.targetBytes === 0 ? 1 : 0);
    const projectedBytes = usage.bytes - usage.targetBytes + Buffer.byteLength(serialized);
    if (projectedFiles > this.#maxFiles || projectedBytes > this.#maxDirectoryBytes) {
      throw new Error("Synchronized whisper storage directory quota exceeded");
    }
    await mkdir(this.#directory, { recursive: true });
    const temporary = file + "." + randomUUID() + ".tmp";
    try {
      await writeFile(temporary, serialized, { flag: "wx", mode: 0o600 });
      await rename(temporary, file);
    } finally {
      await rm(temporary, { force: true }).catch(() => {});
    }
  }

  connect(scope: string, uid: string, onChange: (snapshot: WhisperListSnapshot) => void) {
    const key = createHash("sha256").update(scope + "\0" + uid).digest("hex");
    const file = join(this.#directory, key + ".json");
    const listeners = this.#listeners.get(key) ?? new Set();
    listeners.add(onChange);
    this.#listeners.set(key, listeners);
    const readSnapshot = (): Promise<WhisperListSnapshot> => this.#readSnapshot(file, scope);
    const read = (): Promise<WhisperListSnapshot> => this.#commit(readSnapshot);
    return {
      close: () => {
        listeners.delete(onChange);
        if (!listeners.size) this.#listeners.delete(key);
      },
      read,
      write: async (revision: unknown, input: unknown): Promise<{ snapshot: WhisperListSnapshot; conflict: boolean }> => {
        if (!isTimestamp(revision)) throw new Error("Invalid whisper list revision");
        const lists = validateLists(input, scope);
        return this.#commit(async () => {
          const current = await readSnapshot();
          if (revision !== current.revision) return { snapshot: current, conflict: true };
          const snapshot = { revision: revision + 1, lists };
          await this.#writeSnapshot(file, snapshot);
          this.#notify(key, snapshot);
          return { snapshot, conflict: false };
        });
      },
    };
  }

  async migrate(fromScope: string, toScope: string, uid: string): Promise<void> {
    if (!fromScope || !toScope || fromScope === toScope || !uid) return;
    const fromKey = createHash("sha256").update(fromScope + "\0" + uid).digest("hex");
    const toKey = createHash("sha256").update(toScope + "\0" + uid).digest("hex");
    if (fromKey === toKey) return;
    const fromFile = join(this.#directory, fromKey + ".json");
    const toFile = join(this.#directory, toKey + ".json");
    await this.#commit(async () => {
      const source = await this.#readSnapshot(fromFile, fromScope);
      if (source.revision === 0 && source.lists.length === 0) return;
      const destination = await this.#readSnapshot(toFile, toScope);
      if (destination.revision === 0 && destination.lists.length === 0) {
        const lists = source.lists.map(list => ({
          ...list,
          targets: list.targets.map(target => ({ ...target, serverUid: toScope })),
        }));
        await this.#writeSnapshot(toFile, { revision: source.revision, lists });
      }
      await rm(fromFile, { force: true });
    });
  }
}
