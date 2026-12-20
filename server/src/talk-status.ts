const MAX_PACKET_BYTES = 64 * 1024;
const MAX_COMMANDS_PER_PACKET = 512;
const MAX_FIELDS_PER_COMMAND = 32;
const MAX_CLIENT_ID = 65_535;
const ASCII = new TextDecoder("ascii", { fatal: false });

export const TALK_STATUS = Object.freeze({
  NOT_TALKING: 0,
  TALKING: 1,
  TALKING_WHILE_DISABLED: 2,
} as const);

export type TalkStatus = typeof TALK_STATUS[keyof typeof TALK_STATUS];

export interface TalkStatusEvent {
  clid: number;
  status: TalkStatus;
  talking: boolean;
  isReceivedWhisper?: boolean;
}

function decimal(value: string, maximum: number): number | null {
  if (!/^\d{1,6}$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= maximum ? parsed : null;
}

function parseTalkStatusCommand(command: string): TalkStatusEvent | null {
  const fields = command.trim().split(/\s+/);
  if (fields[0] !== "notifytalkstatuschange" || fields.length > MAX_FIELDS_PER_COMMAND) {
    return null;
  }

  let clid: number | null = null;
  let status: TalkStatus | null = null;
  let isReceivedWhisper: boolean | undefined;
  let invalid = false;

  for (const field of fields.slice(1)) {
    const separator = field.indexOf("=");
    if (separator <= 0 || separator === field.length - 1) {
      invalid = true;
      break;
    }
    const name = field.slice(0, separator);
    const value = field.slice(separator + 1);

    if (name === "clid") {
      if (clid !== null) invalid = true;
      else clid = decimal(value, MAX_CLIENT_ID);
      if (clid === null) invalid = true;
    } else if (name === "status") {
      if (status !== null) invalid = true;
      else {
        const parsed = decimal(value, TALK_STATUS.TALKING_WHILE_DISABLED);
        status = parsed as TalkStatus | null;
      }
      if (status === null) invalid = true;
    } else if (name === "isreceivedwhisper") {
      if (isReceivedWhisper !== undefined || (value !== "0" && value !== "1")) {
        invalid = true;
      } else {
        isReceivedWhisper = value === "1";
      }
    }
    if (invalid) break;
  }

  if (invalid || clid === null || status === null) return null;
  return {
    clid,
    status,
    talking: status === TALK_STATUS.TALKING,
    ...(isReceivedWhisper === undefined ? {} : { isReceivedWhisper }),
  };
}

/**
 * Parse the bounded subset of TS3 command packets needed for talk status.
 * The SDK exposes command packets before its notification parser labels this
 * notification as unknown, so the raw packet remains the authoritative source.
 */
export function parseTalkStatusPacket(data: Uint8Array): TalkStatusEvent[] {
  if (data.length === 0 || data.length > MAX_PACKET_BYTES) return [];

  const events: TalkStatusEvent[] = [];
  let commandCount = 0;
  const text = ASCII.decode(data);
  for (const line of text.replaceAll("\0", "\n").split(/\r\n|\r|\n/)) {
    for (const command of line.split("|")) {
      commandCount++;
      if (commandCount > MAX_COMMANDS_PER_PACKET) return events;
      if (!command.trimStart().startsWith("notifytalkstatuschange")) continue;
      const event = parseTalkStatusCommand(command);
      if (event) events.push(event);
    }
  }
  return events;
}
