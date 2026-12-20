import { AsyncLocalStorage } from "node:async_hooks";
import type { Client } from "@honeybbq/teamspeak-client";

const fileInit = new AsyncLocalStorage<{
  client: Client;
  verb: "ftinitdownload" | "ftinitupload";
  option: "seekpos" | "resume";
  value: number;
}>();

export function attachFileTransferInit(client: Client): void {
  client.useCommandMiddleware(next => command => {
    const context = fileInit.getStore();
    if (context?.client !== client || !command.startsWith(context.verb + " ")) return next(command);
    const option = context.option;
    const original = option === "resume" ? / resume=0(?= |$)/ : / seekpos=0(?= |$)/;
    const updated = command.replace(original, " " + option + "=" + context.value);
    if (updated === command) return Promise.reject(new Error("TeamSpeak did not send the transfer continuation option"));
    return next(updated);
  });
}

export function initChannelDownload(client: Client, channel: bigint, file: string, password: string, offset: number) {
  if (!Number.isSafeInteger(offset) || offset < 0) throw new RangeError("Invalid download offset");
  // Keep the SDK's transfer ID and acknowledgement handling. Only rewrite seekpos
  // for the command issued by this async request.
  const start = () => client.fileTransferInitDownload(channel, file, password);
  return offset === 0 ? start() : fileInit.run({ client, verb: "ftinitdownload", option: "seekpos", value: offset }, start);
}

export function initChannelUpload(client: Client, channel: bigint, file: string, password: string, size: bigint, resume: boolean) {
  const start = () => client.fileTransferInitUpload(channel, file, password, size, false);
  return resume ? fileInit.run({ client, verb: "ftinitupload", option: "resume", value: 1 }, start) : start();
}
