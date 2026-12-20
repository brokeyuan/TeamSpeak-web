const DIRECTIONS = ["up", "down"];
const DEFAULT_PARALLEL = 3;
const HISTORY_LIMIT = 100;
const SAMPLE_SECONDS = 60;
const active = entry => ["pending", "running", "pausing", "paused"].includes(entry.status);
const bytePair = () => ({ up: 0, down: 0 });
export const TRANSFER_PAUSE = Symbol("pause channel transfer");

export function createFileTransferStore({ now = Date.now, parallel = () => DEFAULT_PARALLEL, onComplete } = {}) {
  const transfers = new Map();
  const listeners = new Set();
  const traffic = new Map();
  const running = bytePair();
  let sequence = 0;
  let server = "";
  let revision = 0;
  let priority = 0;
  let scheduled = false;

  function capacity(direction) {
    return Math.max(1, Number(parallel(direction)) || DEFAULT_PARALLEL);
  }

  function notify() {
    for (const listener of listeners) listener();
  }

  function scopeKey(scope, channelId, serverId = server) {
    if (scope === "app") return "app";
    return JSON.stringify(scope === "channel" ? [serverId, String(channelId)] : [serverId]);
  }

  function matches(entry, scope, channelId) {
    return scope === "app" || (entry.server === server &&
      (scope !== "channel" || entry.channelId === String(channelId)));
  }

  function record(entry, bytes) {
    if (bytes <= 0) return;
    const second = Math.floor(now() / 1000);
    for (const scope of ["app", "server", "channel"]) {
      const key = scopeKey(scope, entry.channelId, entry.server);
      let metric = traffic.get(key);
      if (!metric) {
        metric = { totals: bytePair(), peaks: bytePair(), seconds: new Map() };
        traffic.set(key, metric);
      }
      for (const past of metric.seconds.keys()) {
        if (past <= second - SAMPLE_SECONDS) metric.seconds.delete(past);
      }
      const sample = metric.seconds.get(second) || bytePair();
      sample[entry.direction] += bytes;
      metric.seconds.set(second, sample);
      metric.totals[entry.direction] += bytes;
      metric.peaks[entry.direction] = Math.max(metric.peaks[entry.direction], sample[entry.direction]);
    }
  }

  function updateBytes(entry, loaded, size) {
    if (Number.isSafeInteger(size) && size >= entry.loaded) entry.size = size;
    if (!Number.isSafeInteger(loaded) || loaded <= entry.loaded) return;
    const next = entry.size === null ? loaded : Math.min(loaded, entry.size);
    record(entry, next - entry.loaded);
    entry.loaded = next;
    entry.lastUpdateTime = now();
  }

  function finish(entry, status, error, publish = true) {
    entry.status = status;
    entry.lastUpdateTime = now();
    entry.error = error;
    entry.controller = undefined;
    if (status !== "done") entry.dispose?.();
    if (status !== "error" || entry.revision !== revision || !entry.retryable) {
      entry.run = undefined;
      entry.dispose = undefined;
    }
    const ended = [...transfers.values()].filter(item => !active(item));
    for (const old of ended.slice(0, -HISTORY_LIMIT)) transfers.delete(old.id);
    if (publish) notify();
  }

  async function execute(entry) {
    entry.status = "running";
    entry.startTime ||= now();
    entry.lastUpdateTime = now();
    entry.canPause = false;
    const controller = new AbortController();
    entry.controller = controller;
    running[entry.direction]++;
    notify();
    try {
      const result = await entry.run({
        signal: controller.signal,
        onProgress(loaded, total) {
          if (entry.status !== "running" && entry.status !== "pausing") return;
          updateBytes(entry, loaded, total);
          notify();
        },
        setCancellable(value) {
          if (entry.status !== "running") return;
          entry.canCancel = Boolean(value);
          notify();
        },
        setPausable(value) {
          if (entry.status !== "running") return;
          entry.canPause = Boolean(value);
          notify();
        },
      });
      if (entry.status !== "running" && entry.status !== "pausing") return;
      if (result?.paused && entry.status === "pausing") {
        if (Number.isSafeInteger(result.offset) && result.offset >= 0 &&
            (entry.size === null || result.offset <= entry.size)) entry.loaded = result.offset;
        entry.status = "paused";
        entry.controller = undefined;
        notify();
      } else if (result?.untracked) {
        transfers.delete(entry.id);
        notify();
      } else if (result?.fileError) {
        const error = result.fileError;
        finish(entry, error === "cancelled" ? "cancelled" : "error", error);
      } else if (result?.ok) {
        if (entry.size !== null) updateBytes(entry, entry.size);
        finish(entry, "done");
        const { name, direction, channelId, size } = entry;
        onComplete?.({ name, direction, channelId, size });
      } else finish(entry, "error", "unavailable");
    } catch {
      if (entry.status === "running" || entry.status === "pausing") finish(entry, "error", "unavailable");
    } finally {
      running[entry.direction]--;
      schedule();
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      for (const direction of DIRECTIONS) {
        const limit = capacity(direction);
        const waiting = [...transfers.values()].filter(entry => entry.direction === direction &&
          entry.status === "pending" && entry.revision === revision && entry.server === server)
          .sort((left, right) => right.priority - left.priority);
        for (const entry of waiting) {
          if (running[direction] >= limit) break;
          if (entry.status === "pending" && entry.revision === revision) void execute(entry);
        }
      }
    });
  }

  function stop(entry, publish = true) {
    entry.controller?.abort();
    finish(entry, "cancelled", "cancelled", publish);
  }

  function pause(entry) {
    if (entry.status !== "running" || !entry.canPause) return false;
    entry.status = "pausing";
    entry.controller.abort(TRANSFER_PAUSE);
    notify();
    return true;
  }

  function preemptable(entry) {
    return [...transfers.values()].find(item => item.direction === entry.direction && item.revision === revision &&
      item.server === server && item.status === "running" && item.canPause);
  }

  function forceStart(entry) {
    if (!entry || !["pending", "paused"].includes(entry.status) ||
        entry.revision !== revision || entry.server !== server) return;
    if (running[entry.direction] >= capacity(entry.direction)) {
      const current = preemptable(entry);
      if (!current || !pause(current)) return;
    }
    entry.priority = ++priority;
    entry.status = "pending";
    notify();
    schedule();
  }

  function disconnect() {
    revision++;
    for (const entry of transfers.values()) {
      if (active(entry)) stop(entry, false);
      else {
        entry.run = undefined;
        entry.dispose = undefined;
      }
    }
    notify();
  }

  return {
    connect(serverId) {
      server = String(serverId || "");
      disconnect();
    },
    disconnect,
    refreshParallel: schedule,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    enqueue({ name, size = null, direction, channelId, run, dispose, retryable = true }) {
      const id = ++sequence;
      const timestamp = now();
      transfers.set(id, {
        id, name, size, direction, channelId: String(channelId), server, revision,
        status: "pending", loaded: 0, priority: 0, run, dispose, retryable, canCancel: true, canPause: false,
        startTime: 0, lastUpdateTime: timestamp, selected: false,
      });
      notify();
      schedule();
      return id;
    },
    cancel(id) {
      const entry = transfers.get(id);
      if (entry && active(entry) && entry.canCancel) stop(entry);
    },
    pause(id) {
      const entry = transfers.get(id);
      if (entry) pause(entry);
    },
    resume(id) {
      const entry = transfers.get(id);
      if (entry?.status === "paused") forceStart(entry);
    },
    forceStart(id) { forceStart(transfers.get(id)); },
    remove(id) {
      const entry = transfers.get(id);
      if (entry && !active(entry)) {
        transfers.delete(id);
        notify();
      }
    },
    retry(id) {
      const entry = transfers.get(id);
      if (!entry || entry.status !== "error" || !entry.run || entry.revision !== revision || entry.server !== server) return;
      entry.status = "pending";
      entry.error = undefined;
      entry.loaded = 0;
      entry.lastUpdateTime = now();
      entry.canCancel = true;
      notify();
      schedule();
    },
    clear(scope, channelId) {
      for (const entry of transfers.values()) {
        if (!active(entry) && matches(entry, scope, channelId)) transfers.delete(entry.id);
      }
      notify();
    },
    select(id) {
      const entry = transfers.get(id);
      if (!entry) return;
      for (const item of transfers.values()) item.selected = item === entry;
      notify();
    },
    snapshot(scope = "server", channelId) {
      const statusRank = entry => entry.status === "done" ? 3
        : ["running", "pausing", "paused"].includes(entry.status) ? 0
          : entry.status === "pending" ? 1 : 2;
      const available = Object.fromEntries(DIRECTIONS.map(direction => [
        direction, running[direction] < capacity(direction) || Boolean(preemptable({ direction })),
      ]));
      const entries = [...transfers.values()].filter(entry => matches(entry, scope, channelId))
        .sort((left, right) => statusRank(left) - statusRank(right) ||
          (left.status === "pending" && right.status === "pending"
            ? (right.startTime - left.startTime || right.id - left.id)
            : (right.lastUpdateTime - left.lastUpdateTime || right.id - left.id)))
        .map(entry => {
          const { id, name, size, channelId, direction, status, loaded, error, run, canCancel, canPause,
            selected } = entry;
          return {
            id, name, size, channelId, direction, status, loaded, error, canCancel, canPause,
            selected,
            canRetry: status === "error" && Boolean(run),
            canForceStart: (status === "pending" || status === "paused") && available[direction],
          };
        });
      const metric = traffic.get(scopeKey(scope, channelId));
      const second = Math.floor(now() / 1000);
      const seconds = Array.from({ length: SAMPLE_SECONDS }, (_, index) =>
        metric?.seconds.get(second - SAMPLE_SECONDS + 1 + index));
      return {
        entries,
        totals: { ...(metric?.totals ?? bytePair()) },
        peaks: { ...(metric?.peaks ?? bytePair()) },
        rates: { up: seconds.at(-1)?.up || seconds.at(-2)?.up || 0,
          down: seconds.at(-1)?.down || seconds.at(-2)?.down || 0 },
        samples: {
          up: seconds.map(sample => sample?.up || 0),
          down: seconds.map(sample => sample?.down || 0),
        },
      };
    },
  };
}
