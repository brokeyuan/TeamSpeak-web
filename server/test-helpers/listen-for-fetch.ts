import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

// WHATWG fetch refuses these ports. Windows can hand an ephemeral port that
// falls inside this list, which made the local fetch tests flaky.
const FETCH_BLOCKED_PORTS = new Set([
  0, 1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 23, 25, 37, 42, 43, 53, 69, 77, 79,
  87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135,
  137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531,
  532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719,
  1720, 1723, 2049, 3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667,
  6668, 6669, 6697, 10080,
]);

export async function listenForFetch(server: Server): Promise<AddressInfo> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await once(server.listen(0, "127.0.0.1"), "listening");
    const address = server.address() as AddressInfo;
    if (!FETCH_BLOCKED_PORTS.has(address.port)) return address;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
  throw new Error("could not allocate a fetch-safe local port");
}
