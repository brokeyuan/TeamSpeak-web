import { WebSocket } from "ws";

export interface NativeMytsVerificationInput {
  token: string;
  tag: string;
  myTeamSpeakId: string;
}

export interface NativeMytsVerificationResult {
  verified: boolean;
  source: "native-client";
}

interface CdpTarget {
  type?: string;
  url?: string;
  webSocketDebuggerUrl?: string;
}

async function pageTarget(cdpBaseUrl: string): Promise<CdpTarget> {
  const response = await fetch(new URL("/json/list", cdpBaseUrl));
  if (!response.ok) throw new Error(`native CDP HTTP ${response.status}`);
  const targets = await response.json() as CdpTarget[];
  const target = targets.find(item =>
    item.type === "page" && item.url?.startsWith("tsui://"));
  if (!target?.webSocketDebuggerUrl) throw new Error("native TeamSpeak page not found");
  return target;
}

/**
 * Ask the running official TeamSpeak client to verify an identifier token.
 * This is an opt-in bridge for parity/live evidence and for deployments that
 * deliberately run the official client; it is not required by the web client.
 */
export async function verifyMytsTokenWithNativeClient(
  cdpBaseUrl: string,
  input: NativeMytsVerificationInput,
  timeoutMs = 8_000,
): Promise<NativeMytsVerificationResult> {
  const target = await pageTarget(cdpBaseUrl);
  const socket = new WebSocket(target.webSocketDebuggerUrl!);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("native CDP connect timeout")), timeoutMs);
    socket.once("open", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once("error", error => {
      clearTimeout(timer);
      reject(error);
    });
  });
  try {
    const expression = `(async () => {
      const verify = typeof tsclient_internal !== "undefined"
        ? tsclient_internal.tschat_verifyIdentifierToken
        : null;
      if (typeof verify !== "function") return { error: "verifier unavailable" };
      const value = await new Promise(resolve => {
        let settled = false;
        const done = result => {
          if (!settled) {
            settled = true;
            resolve(result);
          }
        };
        try {
          verify(
            ${JSON.stringify(input.myTeamSpeakId)},
            ${JSON.stringify(input.tag)},
            ${JSON.stringify(input.token)},
            done,
          );
        } catch (error) {
          done("THROW:" + (error?.message || error));
        }
        setTimeout(() => done("TIMEOUT"), ${Math.max(1_000, timeoutMs - 1_000)});
      });
      return { value };
    })()`;
    const response = await new Promise<{ result?: { result?: { value?: { value?: unknown; error?: string } } } }>(
      (resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("native CDP evaluate timeout")), timeoutMs);
        const onMessage = (raw: unknown) => {
          let message: { id?: number; error?: { message?: string }; result?: unknown };
          try {
            message = JSON.parse(String(raw));
          } catch (error) {
            return;
          }
          // CDP pages also emit events without an id; wait for our response.
          if (message.id !== 1) return;
          clearTimeout(timer);
          socket.off("message", onMessage);
          if (message.error) {
            reject(new Error(message.error.message || "native CDP error"));
            return;
          }
          resolve(message as { result?: { result?: { value?: { value?: unknown; error?: string } } } });
        };
        socket.on("message", onMessage);
        socket.send(JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: {
            expression,
            awaitPromise: true,
            returnByValue: true,
          },
        }));
      },
    );
    const payload = response.result?.result?.value;
    if (payload?.error) throw new Error(payload.error);
    return { verified: payload?.value === true, source: "native-client" };
  } finally {
    socket.close();
  }
}
