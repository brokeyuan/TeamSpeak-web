import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommandOrdered, parseCommand } from "@honeybbq/teamspeak-client/command";
import {
  PacketType,
  type Packet,
} from "@honeybbq/teamspeak-client/transport";

type TrafficClass = "speech" | "keepalive" | "control";

interface TrafficFigures {
  packets: number;
  bytes: number;
  bytesLastSecond: number;
  bytesPerSecondLastMinute: number;
}

interface TrafficSnapshot {
  sent: Record<TrafficClass, TrafficFigures>;
  received: Record<TrafficClass, TrafficFigures>;
}

interface IncomingLossSnapshot {
  received: Record<TrafficClass, number>;
  lost: Record<TrafficClass, number>;
}

interface RoundTripEstimate {
  meanMs: number;
  deviationMs: number;
}

const TRAFFIC_CLASSES: readonly TrafficClass[] = ["speech", "keepalive", "control"];
const TRAFFIC_WINDOW_SECONDS = 60;
const MAX_ROUND_TRIP_SAMPLES = 10;
const MAX_OUTSTANDING_PINGS = 12;
const MAX_PACKET_SEQUENCE_GAP = 32_768;
const CLIENT_TO_SERVER_OVERHEAD_BYTES = 13;
const SERVER_TO_CLIENT_OVERHEAD_BYTES = 11;
const DEFAULT_COMMAND_TIMEOUT_MS = 3_000;

class TrafficCounter {
  packets = 0;
  bytes = 0;
  readonly buckets = new Float64Array(TRAFFIC_WINDOW_SECONDS);
  second = 0;

  advance(second: number): void {
    if (second <= this.second) return;
    const gap = Math.min(second - this.second, TRAFFIC_WINDOW_SECONDS);
    for (let index = 1; index <= gap; index++) {
      this.buckets[(this.second + index) % TRAFFIC_WINDOW_SECONDS] = 0;
    }
    this.second = second;
  }
}

class TrafficMeter {
  readonly #sent = new Map<TrafficClass, TrafficCounter>(
    TRAFFIC_CLASSES.map(className => [className, new TrafficCounter()]),
  );
  readonly #received = new Map<TrafficClass, TrafficCounter>(
    TRAFFIC_CLASSES.map(className => [className, new TrafficCounter()]),
  );

  recordSent(packetType: PacketType, bytes: number, nowMs: number): void {
    this.#add(this.#sent.get(trafficClass(packetType))!, bytes, nowMs);
  }

  recordReceived(packetType: PacketType, bytes: number, nowMs: number): void {
    this.#add(this.#received.get(trafficClass(packetType))!, bytes, nowMs);
  }

  snapshot(nowMs: number): TrafficSnapshot {
    const read = (
      counters: Map<TrafficClass, TrafficCounter>,
    ): Record<TrafficClass, TrafficFigures> => {
      const result = {} as Record<TrafficClass, TrafficFigures>;
      for (const [className, counter] of counters) {
        counter.advance(Math.floor(nowMs / 1_000));
        const previousSecond =
          (counter.second - 1 + TRAFFIC_WINDOW_SECONDS) % TRAFFIC_WINDOW_SECONDS;
        let minuteBytes = 0;
        for (let offset = 1; offset <= TRAFFIC_WINDOW_SECONDS; offset++) {
          const bucket = (
            counter.second - offset + TRAFFIC_WINDOW_SECONDS * 2
          ) % TRAFFIC_WINDOW_SECONDS;
          minuteBytes += counter.buckets[bucket]!;
        }
        result[className] = {
          packets: counter.packets,
          bytes: counter.bytes,
          bytesLastSecond: counter.buckets[previousSecond]!,
          bytesPerSecondLastMinute: minuteBytes / TRAFFIC_WINDOW_SECONDS,
        };
      }
      return result;
    };
    return { sent: read(this.#sent), received: read(this.#received) };
  }

  #add(counter: TrafficCounter, bytes: number, nowMs: number): void {
    counter.advance(Math.floor(nowMs / 1_000));
    counter.packets += 1;
    counter.bytes += bytes;
    counter.buckets[counter.second % TRAFFIC_WINDOW_SECONDS]! += bytes;
  }
}

class RoundTripEstimator {
  readonly #samples: number[] = [];

  add(milliseconds: number): void {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) return;
    this.#samples.push(milliseconds);
    if (this.#samples.length > MAX_ROUND_TRIP_SAMPLES) this.#samples.shift();
  }

  get(): RoundTripEstimate | null {
    if (this.#samples.length === 0) return null;
    const meanMs =
      this.#samples.reduce((total, sample) => total + sample, 0) / this.#samples.length;
    const variance =
      this.#samples.reduce((total, sample) => total + (sample - meanMs) ** 2, 0) /
      this.#samples.length;
    return { meanMs, deviationMs: Math.sqrt(variance) };
  }
}

class IncomingLossMeter {
  readonly #lastId = new Map<PacketType, number>();
  readonly #received = new Map<TrafficClass, number>(
    TRAFFIC_CLASSES.map(className => [className, 0]),
  );
  readonly #lost = new Map<TrafficClass, number>(
    TRAFFIC_CLASSES.map(className => [className, 0]),
  );

  record(packetType: PacketType, packetID: number): void {
    const className = trafficClass(packetType);
    this.#received.set(className, this.#received.get(className)! + 1);
    const previous = this.#lastId.get(packetType);
    if (previous === undefined) {
      this.#lastId.set(packetType, packetID);
      return;
    }
    const forwardGap = (packetID - previous + 65_536) % 65_536;
    if (forwardGap === 0 || forwardGap > MAX_PACKET_SEQUENCE_GAP) return;
    this.#lastId.set(packetType, packetID);
    this.#lost.set(className, this.#lost.get(className)! + forwardGap - 1);
  }

  snapshot(): IncomingLossSnapshot {
    return {
      received: Object.fromEntries(TRAFFIC_CLASSES.map(
        className => [className, this.#received.get(className)!],
      )) as Record<TrafficClass, number>,
      lost: Object.fromEntries(TRAFFIC_CLASSES.map(
        className => [className, this.#lost.get(className)!],
      )) as Record<TrafficClass, number>,
    };
  }
}

function trafficClass(packetType: PacketType): TrafficClass {
  if (packetType === PacketType.Voice || packetType === PacketType.VoiceWhisper) {
    return "speech";
  }
  if (packetType === PacketType.Ping || packetType === PacketType.Pong) {
    return "keepalive";
  }
  return "control";
}

function packetLoss(
  loss: IncomingLossSnapshot,
  className: TrafficClass | "total",
): number {
  const classes = className === "total" ? TRAFFIC_CLASSES : [className];
  const received = classes.reduce((total, entry) => total + loss.received[entry], 0);
  const lost = classes.reduce((total, entry) => total + loss.lost[entry], 0);
  return lost / Math.max(received + lost, 1);
}

function connectionInfoFields(
  traffic: TrafficSnapshot,
  loss: IncomingLossSnapshot,
  roundTrip: RoundTripEstimate | null,
): Array<readonly [string, string]> {
  const fields: Array<readonly [string, string]> = [];
  if (roundTrip !== null) {
    fields.push(["connection_ping", roundTrip.meanMs.toFixed(4)]);
    fields.push(["connection_ping_deviation", roundTrip.deviationMs.toFixed(4)]);
  }
  const whole = (value: number): string => String(Math.round(value));
  for (const [direction, figures] of [
    ["sent", traffic.sent],
    ["received", traffic.received],
  ] as const) {
    for (const className of TRAFFIC_CLASSES) {
      fields.push([
        `connection_packets_${direction}_${className}`,
        whole(figures[className].packets),
      ]);
    }
    for (const className of TRAFFIC_CLASSES) {
      fields.push([
        `connection_bytes_${direction}_${className}`,
        whole(figures[className].bytes),
      ]);
    }
  }
  for (const [direction, figures] of [
    ["sent", traffic.sent],
    ["received", traffic.received],
  ] as const) {
    for (const className of TRAFFIC_CLASSES) {
      fields.push([
        `connection_bandwidth_${direction}_last_second_${className}`,
        whole(figures[className].bytesLastSecond),
      ]);
    }
    for (const className of TRAFFIC_CLASSES) {
      fields.push([
        `connection_bandwidth_${direction}_last_minute_${className}`,
        whole(figures[className].bytesPerSecondLastMinute),
      ]);
    }
  }
  for (const className of [...TRAFFIC_CLASSES, "total"] as const) {
    fields.push([
      `connection_server2client_packetloss_${className}`,
      packetLoss(loss, className).toFixed(4),
    ]);
  }
  return fields;
}

function totalTraffic(
  figures: Record<TrafficClass, TrafficFigures>,
): TrafficFigures {
  return TRAFFIC_CLASSES.reduce<TrafficFigures>((total, className) => {
    const entry = figures[className];
    total.packets += entry.packets;
    total.bytes += entry.bytes;
    total.bytesLastSecond += entry.bytesLastSecond;
    total.bytesPerSecondLastMinute += entry.bytesPerSecondLastMinute;
    return total;
  }, {
    packets: 0,
    bytes: 0,
    bytesLastSecond: 0,
    bytesPerSecondLastMinute: 0,
  });
}

/**
 * The native detailed connection view uses the same local counters for totals
 * and connection age, while setconnectioninfo only accepts the per-class
 * fields that TeamSpeak itself aggregates. Keep those two payloads separate.
 */
export function buildConnectionInfoSnapshot(
  traffic: TrafficSnapshot,
  roundTrip: RoundTripEstimate | null,
  loss: IncomingLossSnapshot,
  connectedTimeMs?: number,
): Record<string, string> {
  const fields = Object.fromEntries(connectionInfoFields(traffic, loss, roundTrip));
  const whole = (value: number): string => String(Math.round(value));
  for (const [direction, figures] of [
    ["sent", traffic.sent],
    ["received", traffic.received],
  ] as const) {
    const total = totalTraffic(figures);
    fields[`connection_packets_${direction}_total`] = whole(total.packets);
    fields[`connection_bytes_${direction}_total`] = whole(total.bytes);
    fields[`connection_bandwidth_${direction}_last_second_total`] =
      whole(total.bytesLastSecond);
    fields[`connection_bandwidth_${direction}_last_minute_total`] =
      whole(total.bytesPerSecondLastMinute);
  }
  if (connectedTimeMs !== undefined && Number.isFinite(connectedTimeMs)) {
    fields.connection_connected_time = whole(Math.max(0, connectedTimeMs));
  }
  return fields;
}

export interface ConnectionInfoBuild {
  command: string;
  fields: Record<string, string>;
}

export function buildConnectionInfoReport(
  traffic: TrafficSnapshot,
  roundTrip: RoundTripEstimate | null,
  loss: IncomingLossSnapshot = {
    received: { speech: 0, keepalive: 0, control: 0 },
    lost: { speech: 0, keepalive: 0, control: 0 },
  },
): ConnectionInfoBuild {
  const ordered = connectionInfoFields(traffic, loss, roundTrip);
  return {
    command: buildCommandOrdered("setconnectioninfo", ordered),
    fields: Object.fromEntries(ordered),
  };
}

export interface ConnectionInfoReporterOptions {
  now?: () => number;
  commandTimeoutMs?: number;
  onReport?: (fieldCount: number) => void;
  onCommandError?: (diagnostic: {
    name: string;
    serverErrorId?: string;
  }) => void;
}

export interface ConnectionInfoReporter {
  dispose(): void;
  latest(): Readonly<Record<string, string>> | null;
  markConnected(): void;
  snapshot(): Readonly<Record<string, string>> | null;
}

const reportedByClient = new WeakMap<Client, Record<string, string>>();
const snapshotReaders = new WeakMap<Client, () => Record<string, string> | null>();

/** The latest figures that this client itself reported to TeamSpeak. */
export function reportedConnectionInfo(
  client: Client,
): Readonly<Record<string, string>> | null {
  return snapshotReaders.get(client)?.() ?? reportedByClient.get(client) ?? null;
}

/**
 * Answer TeamSpeak's per-connection telemetry request. TS3 clients report the
 * keepalive round trip and their own traffic counters, then the server exposes
 * those figures through getconnectioninfo. The installed SDK exposes packets
 * but does not implement this handshake, so observe its packet boundary here.
 */
export function attachConnectionInfoReporter(
  client: Client,
  options: ConnectionInfoReporterOptions = {},
): ConnectionInfoReporter {
  const handler = client.handler;
  const now = options.now ?? (() => performance.now());
  const commandTimeoutMs = options.commandTimeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;
  const onReport = options.onReport;
  const onCommandError = options.onCommandError;
  const traffic = new TrafficMeter();
  const loss = new IncomingLossMeter();
  const roundTrip = new RoundTripEstimator();
  const outstandingPings: number[] = [];
  const previousOnPacket = handler.onPacket;
  const previousSendPacket = handler.sendPacket;

  let disposed = false;
  let reporting = false;
  let reportPending = false;
  let latestReport: Record<string, string> | null = null;
  let connectedAtMs: number | undefined;

  const snapshot = (): Record<string, string> | null => {
    if (disposed) return null;
    const nowMs = now();
    const fields = buildConnectionInfoSnapshot(
      traffic.snapshot(nowMs),
      roundTrip.get(),
      loss.snapshot(),
      connectedAtMs === undefined ? undefined : nowMs - connectedAtMs,
    );
    return Object.keys(fields).length === 0 ? latestReport : fields;
  };
  snapshotReaders.set(client, snapshot);

  const sendReport = async (): Promise<void> => {
    if (disposed || reporting) {
      reportPending = true;
      return;
    }
    reporting = true;
    try {
      while (reportPending && !disposed) {
        reportPending = false;
        if (client.status !== 2 || client.clientID() <= 0) continue;
        const report = buildConnectionInfoReport(
          traffic.snapshot(now()),
          roundTrip.get(),
          loss.snapshot(),
        );
        latestReport = report.fields;
        reportedByClient.set(client, report.fields);
        onReport?.(Object.keys(report.fields).length);
        await client.execCommand(report.command, commandTimeoutMs).catch((error: unknown) => {
          if (!onCommandError) return;
          const name = error instanceof Error ? error.name : typeof error;
          const serverErrorId = error instanceof ServerError ? String(error.id) : undefined;
          onCommandError({
            name,
            ...(serverErrorId === undefined ? {} : { serverErrorId }),
          });
        });
      }
    } finally {
      reporting = false;
      if (reportPending && !disposed) queueMicrotask(() => { void sendReport(); });
    }
  };

  const observe = (packet: Packet): void => {
    const packetType = packet.typeFlagged & 0x0f;
    const receivedAt = now();
    loss.record(packetType as PacketType, packet.id);
    traffic.recordReceived(
      packetType,
      packet.data.length + SERVER_TO_CLIENT_OVERHEAD_BYTES,
      receivedAt,
    );
    if (packetType === PacketType.Pong && packet.data.length >= 2) {
      const sentAt = outstandingPings.shift();
      if (sentAt !== undefined) roundTrip.add(receivedAt - sentAt);
    }

    const text = Buffer.from(packet.data).toString("utf8");
    if (
      !text.includes("notifyconnectioninforequest") &&
      !text.includes("notifyclientconnectioninfoupdaterequest")
    ) return;
    for (const raw of text.split(/\0|\r?\n|\|/)) {
      const command = parseCommand(raw.trim());
      if (
        command?.name === "notifyconnectioninforequest" ||
        command?.name === "notifyclientconnectioninfoupdaterequest"
      ) {
        reportPending = true;
        queueMicrotask(() => { void sendReport(); });
        return;
      }
    }
  };

  const scopedOnPacket = (packet: Packet): void => {
    try {
      observe(packet);
    } catch (error) {
      console.warn("[ts] connection info reporting failed:", error);
    } finally {
      previousOnPacket?.(packet);
    }
  };
  handler.onPacket = scopedOnPacket;

  handler.sendPacket = function sendObservedPacket(
    packetType: PacketType,
    data: Uint8Array,
    flags: number,
  ): void {
    const sentAt = now();
    traffic.recordSent(
      packetType,
      data.length + CLIENT_TO_SERVER_OVERHEAD_BYTES,
      sentAt,
    );
    if (packetType === PacketType.Ping) {
      outstandingPings.push(sentAt);
      if (outstandingPings.length > MAX_OUTSTANDING_PINGS) outstandingPings.shift();
    }
    return previousSendPacket.call(this, packetType, data, flags);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    if (snapshotReaders.get(client) === snapshot) snapshotReaders.delete(client);
    if (handler.onPacket === scopedOnPacket) handler.onPacket = previousOnPacket;
    if (handler.sendPacket !== previousSendPacket) handler.sendPacket = previousSendPacket;
    reportedByClient.delete(client);
  };

  client.on("disconnected", dispose);
  client.on("kicked", dispose);

  return {
    dispose,
    latest: () => Object.freeze(snapshot() ?? latestReport ?? {}),
    markConnected() {
      if (connectedAtMs === undefined && !disposed) connectedAtMs = now();
    },
    snapshot,
  };
}
