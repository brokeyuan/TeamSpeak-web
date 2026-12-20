export const IGNORED_USERS_TRANSLATION_KEYS = Object.freeze({
  fallbackDisplayName: "contactlist.name.fallback",
  defaultChatServer: "universal.default.chat_server",
});

export const IGNORED_USERS_STATUS = Object.freeze({
  idle: "idle",
  ready: "ready",
  partial: "partial",
  error: "error",
});

export const IGNORED_USERS_ACTION_STATUS = Object.freeze({
  removed: "removed",
  deleteFailed: "delete-failed",
  notFound: "not-found",
});

function asArray(value) {
  if (value == null) return [];
  if (typeof value === "string") return [value];
  if (typeof value[Symbol.iterator] !== "function") return [];
  return Array.from(value);
}

function normalizeDefaultHost(value) {
  if (value == null) return "";
  if (Array.isArray(value)) {
    return value
      .map(host => String(host || "").trim())
      .filter(Boolean)
      .join("\n");
  }
  return String(value);
}

function connectionIdFor(connection, index) {
  const id =
    connection?.userId ??
    connection?.connectionId ??
    connection?.id ??
    `connection-${index}`;
  return String(id);
}

function matrixIdFor(entry) {
  const value = entry?.matrixId ?? entry?.id;
  return value == null ? "" : String(value);
}

function rawDisplayNameFor(entry) {
  return entry?.displayname == null ? "" : String(entry.displayname);
}

function stateFor(status, users, errors) {
  return Object.freeze({
    status,
    users: Object.freeze([...users]),
    errors: Object.freeze([...errors]),
  });
}

export function parseMatrixIdHost(matrixId) {
  const value = String(matrixId || "");
  const separator = value.lastIndexOf(":");
  return separator === -1 ? "" : value.slice(separator + 1);
}

export function createIgnoredUserRow(connection, connectionId, entry, {
  defaultHost,
  defaultHosts,
  translate = key => key,
} = {}) {
  const matrixId = matrixIdFor(entry);
  if (!matrixId) return null;

  const rawDisplayName = rawDisplayNameFor(entry);
  const matrixHost = parseMatrixIdHost(matrixId);
  const explicitHost = entry?.server ?? entry?.address ?? entry?.host;
  const host = matrixHost || (explicitHost == null ? "" : String(explicitHost));
  const configuredDefaultHost = normalizeDefaultHost(
    defaultHost === undefined ? defaultHosts : defaultHost,
  );
  const isDefaultServer =
    host !== "" && configuredDefaultHost.includes(host);
  const fallbackDisplayName = translate(
    IGNORED_USERS_TRANSLATION_KEYS.fallbackDisplayName,
  ) || IGNORED_USERS_TRANSLATION_KEYS.fallbackDisplayName;
  const defaultChatServer = translate(
    IGNORED_USERS_TRANSLATION_KEYS.defaultChatServer,
  ) || IGNORED_USERS_TRANSLATION_KEYS.defaultChatServer;

  return Object.freeze({
    id: `${connectionId}${matrixId}`,
    matrixId,
    displayname: rawDisplayName,
    connection,
    connectionId,
    displayName: rawDisplayName || fallbackDisplayName,
    host,
    isDefaultServer,
    subtitle: isDefaultServer ? defaultChatServer : host,
  });
}

export function aggregateIgnoredUsers(connections, {
  defaultHost,
  defaultHosts,
  translate = key => key,
} = {}) {
  const users = [];

  for (const { connection, connectionId, entries } of connections) {
    for (const entry of entries) {
      const row = createIgnoredUserRow(connection, connectionId, entry, {
        defaultHost,
        defaultHosts,
        translate,
      });
      if (!row) continue;
      users.push(row);
    }
  }

  return Object.freeze(users);
}

export class IgnoredUsersModel {
  constructor(adapter = null, { translate = key => key } = {}) {
    this.adapter = adapter;
    this.translate = translate;
    this._sources = new Map();
    this._defaultHost = "";
    this._users = Object.freeze([]);
    this._errors = Object.freeze([]);
    this._status = IGNORED_USERS_STATUS.idle;
    this._refreshSequence = 0;
  }

  snapshot() {
    return stateFor(this._status, this._users, this._errors);
  }

  setAdapter(adapter) {
    this.adapter = adapter;
    this._sources = new Map();
    this._defaultHost = "";
    this._users = Object.freeze([]);
    this._errors = Object.freeze([]);
    this._status = IGNORED_USERS_STATUS.idle;
    this._refreshSequence += 1;
  }

  async _readConnections() {
    if (!this.adapter) return [];
    if (typeof this.adapter.getConnections !== "function") {
      throw new TypeError("Ignored-users adapter must provide getConnections()");
    }
    return asArray(await this.adapter.getConnections());
  }

  async _readDefaultHosts() {
    if (!this.adapter) return "";
    const value =
      typeof this.adapter.getDefaultHosts === "function"
        ? await this.adapter.getDefaultHosts()
        : this.adapter.defaultHost ?? this.adapter.defaultHosts;
    return normalizeDefaultHost(value);
  }

  async _readSource(connection, connectionId) {
    if (typeof connection?.getIgnoredUsers !== "function") {
      throw new TypeError(
        `Ignored-users connection ${connectionId} must provide getIgnoredUsers()`,
      );
    }
    const entries = asArray(await connection.getIgnoredUsers());
    return {
      connection,
      connectionId,
      entries,
    };
  }

  async refresh() {
    const refreshSequence = ++this._refreshSequence;
    const previousSources = this._sources;

    if (!this.adapter) {
      this._sources = new Map();
      this._defaultHost = "";
      this._users = Object.freeze([]);
      this._errors = Object.freeze([]);
      this._status = IGNORED_USERS_STATUS.ready;
      return this.snapshot();
    }

    let connections;
    try {
      connections = await this._readConnections();
    } catch (error) {
      if (refreshSequence !== this._refreshSequence) return this.snapshot();
      this._users = aggregateIgnoredUsers(
        Array.from(previousSources.values()),
        {
          defaultHost: this._defaultHost,
          translate: this.translate,
        },
      );
      this._errors = Object.freeze([{
        connectionId: null,
        operation: "getConnections",
        error,
      }]);
      this._status = this._users.length
        ? IGNORED_USERS_STATUS.partial
        : IGNORED_USERS_STATUS.error;
      return this.snapshot();
    }

    const uniqueConnections = [];
    const seenConnectionIds = new Set();
    connections.forEach((connection, index) => {
      const connectionId = connectionIdFor(connection, index);
      if (seenConnectionIds.has(connectionId)) return;
      seenConnectionIds.add(connectionId);
      uniqueConnections.push({ connection, connectionId });
    });

    const sourceResults = [];
    const hostResultPromise = this._readDefaultHosts().then(
      value => ({ status: "fulfilled", value }),
      reason => ({ status: "rejected", reason }),
    );
    const sourceResultPromises = uniqueConnections.map(
      ({ connection, connectionId }) => this._readSource(
        connection,
        connectionId,
      ).then(
        value => {
          const result = {
            status: "fulfilled",
            value,
            connection,
            connectionId,
          };
          sourceResults.push(result);
          return result;
        },
        reason => {
          const result = {
            status: "rejected",
            reason,
            connection,
            connectionId,
          };
          sourceResults.push(result);
          return result;
        },
      ),
    );
    const [hostsResult] = await Promise.all([
      hostResultPromise,
      ...sourceResultPromises,
    ]);

    if (refreshSequence !== this._refreshSequence) return this.snapshot();

    const errors = [];
    let defaultHost = this._defaultHost;
    if (hostsResult.status === "fulfilled") {
      defaultHost = hostsResult.value;
    } else {
      errors.push({
        connectionId: null,
        operation: "getDefaultHosts",
        error: hostsResult.reason,
      });
    }

    const nextSources = new Map();
    sourceResults.forEach(result => {
      const { connection, connectionId } = result;
      if (result.status === "fulfilled") {
        nextSources.set(connectionId, result.value);
        return;
      }

      errors.push({
        connectionId,
        operation: "getIgnoredUsers",
        error: result.reason,
      });
      const previous = previousSources.get(connectionId);
      if (previous) {
        nextSources.set(connectionId, {
          ...previous,
          connection,
        });
      }
    });

    this._sources = nextSources;
    this._defaultHost = defaultHost;
    this._users = aggregateIgnoredUsers(
      Array.from(nextSources.values()),
      {
        defaultHost,
        translate: this.translate,
      },
    );
    this._errors = Object.freeze(errors);

    if (errors.length === 0) {
      this._status = IGNORED_USERS_STATUS.ready;
    } else if (this._users.length || connections.length) {
      this._status = IGNORED_USERS_STATUS.partial;
    } else {
      this._status = IGNORED_USERS_STATUS.error;
    }

    return this.snapshot();
  }

  async removeIgnoredUser(ignoredUserId) {
    const target = this._users.find(user => user.id === String(ignoredUserId));
    if (!target) {
      return Object.freeze({
        ok: false,
        status: IGNORED_USERS_ACTION_STATUS.notFound,
        users: Object.freeze([...this._users]),
      });
    }

    try {
      if (typeof target.connection?.removeIgnoredUser !== "function") {
        throw new TypeError(
          `Ignored-users connection ${target.connectionId} must provide removeIgnoredUser()`,
        );
      }
      await target.connection.removeIgnoredUser(target.matrixId);
    } catch (error) {
      return Object.freeze({
        ok: false,
        status: IGNORED_USERS_ACTION_STATUS.deleteFailed,
        users: Object.freeze([...this._users]),
        error,
      });
    }

    const refreshed = await this.refresh();
    return Object.freeze({
      ok: true,
      status: IGNORED_USERS_ACTION_STATUS.removed,
      users: refreshed.users,
      refresh: refreshed,
    });
  }
}

export function createIgnoredUsersModel(adapter = null, options = {}) {
  return new IgnoredUsersModel(adapter, options);
}
