import { ServerError, type Client } from "@honeybbq/teamspeak-client";
import { buildCommand } from "@honeybbq/teamspeak-client/command";

const permission = "b_virtualserver_modify_welcomemessage";

export async function mayEditWelcome(client: Client): Promise<boolean> {
  try {
    const rows = await client.execCommandWithResponse("permget permsid=" + permission, 3500);
    return rows.some(row => row["permsid"] === permission && row["permvalue"] === "1");
  } catch (error) {
    if (error instanceof ServerError && error.id === "2568") return false;
    throw error;
  }
}

export async function writeWelcome(
  client: Client,
  value: unknown,
  expected: unknown,
  current: () => string | undefined | Promise<string | undefined>,
  active: () => boolean,
): Promise<{ value?: string; error?: string; outcomeUnknown?: boolean }> {
  if (typeof value !== "string" || value.length > 1024 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) ||
      typeof expected !== "string") return { error: "invalid" };
  if (!await mayEditWelcome(client)) return { error: "denied" };
  if (!active()) return { error: "unavailable" };
  const observed = await current();
  if (!active() || observed === undefined) return { error: "unavailable" };
  if (observed !== expected) return { error: "changed" };
  if (expected === value) return { value };
  try {
    await client.execCommand(buildCommand("serveredit", { virtualserver_welcomemessage: value }), 5000);
    return { value };
  } catch (error) {
    if (error instanceof ServerError) return { error: error.id === "2568" ? "denied" : "unavailable" };
    return { error: "unavailable", outcomeUnknown: true };
  }
}
