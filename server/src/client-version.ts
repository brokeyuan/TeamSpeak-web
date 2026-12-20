import type { Client } from "@honeybbq/teamspeak-client";
import { PacketType } from "@honeybbq/teamspeak-client/transport";

export const REFERENCE_CLIENT_VERSION = "6.0.0-beta5.1 [Build: 1793887494]";
export const REFERENCE_CLIENT_PLATFORM = "Windows";

const CLIENT_VERSION_FIELD = ["client_version", "="].join("");
const CLIENT_PLATFORM_FIELD = ["client_platform", "="].join("");

export function rewriteClientInitVersion(command: string): string {
  if (!command.startsWith("clientinit ")) return command;
  const start = command.indexOf(` ${CLIENT_VERSION_FIELD}`);
  const end = command.indexOf(` ${CLIENT_PLATFORM_FIELD}`);
  if (start < 0 || end <= start) return command;
  return `${command.slice(0, start)} ${CLIENT_VERSION_FIELD}${escapeReferenceVersion()}${command.slice(end)}`;
}

function escapeReferenceVersion(): string {
  return REFERENCE_CLIENT_VERSION
    .replaceAll("\\", "\\\\")
    .replaceAll("/", "\\/")
    .replaceAll(" ", "\\s")
    .replaceAll("|", "\\p");
}

/**
 * The installed SDK writes its legacy client identity directly through the
 * packet handler, before commands can pass through command middleware. Wrap
 * that packet boundary so TeamSpeak sees the version advertised by the
 * reference client without modifying the dependency.
 */
export function attachReferenceClientVersion(client: Client): void {
  const handler = client.handler;
  const sendPacket = handler.sendPacket.bind(handler);

  handler.sendPacket = (packetType, data, flags): void => {
    if (packetType !== PacketType.Command) {
      sendPacket(packetType, data, flags);
      return;
    }

    const command = Buffer.from(data).toString("utf8");
    const rewritten = rewriteClientInitVersion(command);
    sendPacket(
      packetType,
      rewritten === command ? data : Buffer.from(rewritten, "utf8"),
      flags,
    );
  };
}
