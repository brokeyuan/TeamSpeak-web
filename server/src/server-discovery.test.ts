import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import test from "node:test";
import { serveServerDiscovery, type ServerDiscoveryResponse } from "./server-discovery.js";

class MockRequest extends EventEmitter {
  method = "GET";
  url = "/api/discovery";
}

class MockResponse extends EventEmitter {
  statusCode = 200;
  writableEnded = false;
  destroyed = false;
  readonly headers = new Map<string, string | number>();
  body = "";

  setHeader(name: string, value: string | number): void {
    this.headers.set(name.toLowerCase(), value);
  }

  end(body = ""): void {
    this.body = body;
    this.writableEnded = true;
  }
}

function requestFixture(url: string): {
  req: IncomingMessage;
  res: ServerResponse;
  response: MockResponse;
} {
  const request = new MockRequest();
  request.url = url;
  const response = new MockResponse();
  return {
    req: request as unknown as IncomingMessage,
    res: response as unknown as ServerResponse,
    response,
  };
}

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

test("queries the fixed discovery endpoint and returns filtered server rows", async () => {
  const calls: URL[] = [];
  const fetchMock: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url);
    if (url.origin === "https://files.teamspeak-services.com") {
      return jsonResponse([{
        address: "alpha.example:9987",
        iconUrl: "https://images.example/alpha-overlay.png",
        background: "https://images.example/alpha-background.png",
      }]);
    }
    assert.equal(new Headers(init?.headers).get("content-type"), "application/json");
    return jsonResponse({
      start: 30,
      total: 3,
      entries: [{
        id: "server-1",
        type: "Server",
        name: "Alpha",
        address: "alpha.example:9987",
        members: "12",
        topic: " Alpha  topic ",
        iconUrl: "http://unsafe.example/icon.png",
        background: "https://images.example/original-background.png",
        canCreateChannel: true,
      }, {
        id: "room-1",
        type: "Room",
        name: "Room",
        address: "room.example:9987",
      }, {
        id: "server-2",
        type: "Server",
        name: "Beta",
        address: "beta.example:9987",
        members: -1,
        iconUrl: "javascript:alert(1)",
        background: "https://user:secret@images.example/background.png",
      }, {
        id: "server-invalid",
        type: "Server",
        name: "Invalid address",
        address: "javascript:alert(1)",
      }],
    });
  };
  const { req, res, response } = requestFixture(
    "/api/discovery?q=Alpha%20Beta&start=30",
  );

  await serveServerDiscovery(req, res, { fetch: fetchMock, timeoutMs: 1_000 });

  assert.equal(response.statusCode, 200);
  const central = calls.find(url => url.origin === "https://discovery.teamspeak.com");
  assert(central);
  assert.equal(central.pathname, "/query/");
  assert(central.search.startsWith("?q=%2B*alpha%20beta*%20%2Btype%3A2&"));
  assert.equal(central.searchParams.get("q"), "+*alpha beta* +type:2");
  assert.equal(central.searchParams.get("start"), "30");
  assert.equal(central.searchParams.get("rows"), "30");
  assert.equal(central.searchParams.get("sort_by"), "members");
  assert.equal(central.searchParams.get("sort_order"), "desc");

  const result = JSON.parse(response.body) as ServerDiscoveryResponse;
  assert.deepEqual(result, {
    start: 30,
    total: 3,
    entries: [{
      id: "server-1",
      name: "Alpha",
      address: "alpha.example:9987",
      members: 12,
      topic: "Alpha topic",
      iconUrl: "https://images.example/alpha-overlay.png",
      background: "https://images.example/alpha-background.png",
      canCreateChannel: true,
    }, {
      id: "server-2",
      name: "Beta",
      address: "beta.example:9987",
      members: 0,
      topic: "",
      iconUrl: "",
      background: "",
      canCreateChannel: false,
    }],
  });
});

test("quick discovery returns at most three servers without loading the overlay", async () => {
  const calls: URL[] = [];
  const { req, res, response } = requestFixture(
    "/api/discovery?quick=1&q=Quick%20Alpha%20Beta",
  );

  await serveServerDiscovery(req, res, {
    fetch: async (input, init) => {
      const url = new URL(String(input));
      calls.push(url);
      assert.equal(new Headers(init?.headers).get("content-type"), "application/json");
      return jsonResponse({
        start: 0,
        total: 9,
        entries: Array.from({ length: 4 }, (_, index) => ({
          id: `quick-${index}`,
          type: "Server",
          name: `Quick ${index}`,
          address: `quick-${index}.example:9987`,
          members: 10 - index,
          topic: `Quick topic ${index}`,
          iconUrl: `https://images.example/quick-${index}.png`,
          canCreateChannel: index === 0,
        })),
      });
    },
    timeoutMs: 1_000,
  });

  assert.equal(response.statusCode, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.origin, "https://discovery.teamspeak.com");
  assert.equal(calls[0]?.searchParams.get("q"), "+*quick alpha beta* +type:2");
  assert.equal(calls[0]?.searchParams.get("start"), "0");
  assert.equal(calls[0]?.searchParams.get("rows"), "3");
  assert.equal(calls[0]?.searchParams.get("sort_by"), "members");
  assert.equal(calls[0]?.searchParams.get("sort_order"), "desc");

  assert.deepEqual(JSON.parse(response.body), {
    start: 0,
    total: 9,
    entries: [{
      id: "quick-0",
      name: "Quick 0",
      address: "quick-0.example:9987",
      members: 10,
      topic: "Quick topic 0",
      iconUrl: "https://images.example/quick-0.png",
      background: "",
      canCreateChannel: true,
    }, {
      id: "quick-1",
      name: "Quick 1",
      address: "quick-1.example:9987",
      members: 9,
      topic: "Quick topic 1",
      iconUrl: "https://images.example/quick-1.png",
      background: "",
      canCreateChannel: false,
    }, {
      id: "quick-2",
      name: "Quick 2",
      address: "quick-2.example:9987",
      members: 8,
      topic: "Quick topic 2",
      iconUrl: "https://images.example/quick-2.png",
      background: "",
      canCreateChannel: false,
    }],
  });
});

test("quick discovery rejects non-keyword, connection and mixed-mode input", async () => {
  let calls = 0;
  const fetchMock: typeof fetch = async () => {
    calls += 1;
    return jsonResponse({ start: 0, total: 0, entries: [] });
  };

  for (const url of [
    "/api/discovery?quick=1",
    "/api/discovery?quick=0&q=abc",
    "/api/discovery?quick=true&q=abc",
    "/api/discovery?quick=1&quick=1&q=abc",
    "/api/discovery?quick=1&q=ab",
    "/api/discovery?quick=1&q=a%20b",
    "/api/discovery?quick=1&q=abc&q=def",
    "/api/discovery?quick=1&q=abc&start=0",
    "/api/discovery?quick=1&q=abc&homebase=1",
    "/api/discovery?quick=1&q=abc&address=example.com%3A9987",
    "/api/discovery?quick=1&q=abc&url=https%3A%2F%2Fexample.com",
    "/api/discovery?quick=1&q=abc&host=example.com",
    "/api/discovery?quick=1&q=example.com%3A9987",
    "/api/discovery?quick=1&q=https%3A%2F%2Fexample.com",
    "/api/discovery?quick=1&q=alpha%2Bbeta",
    "/api/discovery?quick=1&q=alpha%2Abeta",
    "/api/discovery?quick=1&q=alpha%3Abeta",
    "/api/discovery?quick=1&q=%22alpha%22",
    "/api/discovery?quick=1&q=alpha%0Abeta",
  ]) {
    const { req, res, response } = requestFixture(url);
    await serveServerDiscovery(req, res, { fetch: fetchMock });
    assert.equal(response.statusCode, 400, url);
    assert.deepEqual(JSON.parse(response.body), {
      error: "Invalid discovery query",
    }, url);
  }
  assert.equal(calls, 0);
});

test("rejects malformed and repeated input before fetching", async () => {
  let calls = 0;
  const fetchMock: typeof fetch = async () => {
    calls += 1;
    return jsonResponse({ start: 0, total: 0, entries: [] });
  };

  for (const url of [
    "/api/discovery?start=-1",
    "/api/discovery?start=100001",
    "/api/discovery?q=one&q=two",
    "/api/discovery?homebase=0",
    "/api/discovery?homebase=true",
    "/api/discovery?homebase=1&homebase=1",
    "/api/discovery?homebase=1&q=one",
    "/api/discovery?homebase=1&start=0",
    `/api/discovery?q=${"x".repeat(129)}`,
  ]) {
    const { req, res, response } = requestFixture(url);
    await serveServerDiscovery(req, res, { fetch: fetchMock });
    assert.equal(response.statusCode, 400, url);
  }
  assert.equal(calls, 0);
});

test("loads the first 50 homebase-capable servers", async () => {
  const calls: URL[] = [];
  const { req, res, response } = requestFixture("/api/discovery?homebase=1");

  await serveServerDiscovery(req, res, {
    fetch: async (input) => {
      const url = new URL(String(input));
      calls.push(url);
      return jsonResponse({
        start: 0,
        total: 100,
        entries: [{
          id: "homebase-1",
          type: "Server",
          name: "Homebase One",
          address: "one.example:9987",
          members: 40,
          canCreateChannel: true,
          canCreateHomebase: true,
        }, {
          id: "normal-1",
          type: "Server",
          name: "Normal",
          address: "normal.example:9987",
          members: 80,
          canCreateChannel: true,
          canCreateHomebase: false,
        }, {
          id: "string-truthy",
          type: "Server",
          name: "String Truthy",
          address: "string.example:9987",
          members: 70,
          canCreateHomebase: "true",
        }, {
          id: "invalid-homebase",
          type: "Server",
          name: "Invalid Address",
          address: "javascript:alert(1)",
          canCreateHomebase: true,
        }, {
          id: "homebase-2",
          type: "Server",
          name: "Homebase Two",
          address: "two.example:9987",
          members: 20,
          canCreateChannel: false,
          canCreateHomebase: true,
        }],
      });
    },
    includePopularOverlay: false,
  });

  assert.equal(response.statusCode, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.searchParams.get("q"), "*:* +type:2");
  assert.equal(calls[0]?.searchParams.get("start"), "0");
  assert.equal(calls[0]?.searchParams.get("rows"), "50");
  assert.equal(calls[0]?.searchParams.get("sort_by"), "members");
  assert.equal(calls[0]?.searchParams.get("sort_order"), "desc");
  assert.deepEqual(JSON.parse(response.body), {
    start: 0,
    total: 2,
    entries: [{
      id: "homebase-1",
      name: "Homebase One",
      address: "one.example:9987",
      members: 40,
      topic: "",
      iconUrl: "",
      background: "",
      canCreateChannel: true,
    }, {
      id: "homebase-2",
      name: "Homebase Two",
      address: "two.example:9987",
      members: 20,
      topic: "",
      iconUrl: "",
      background: "",
      canCreateChannel: false,
    }],
  });
});

test("keeps quick and ordinary query result caches separate", async () => {
  const originalFetch = globalThis.fetch;
  const calls: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    const quick = url.searchParams.get("rows") === "3";
    return jsonResponse({
      start: 0,
      total: 1,
      entries: [{
        id: quick ? "quick-cache" : "ordinary-cache",
        type: "Server",
        name: quick ? "Quick Cache" : "Ordinary Cache",
        address: quick ? "quick-cache.example:9987" : "ordinary-cache.example:9987",
      }],
    });
  };

  try {
    const ordinary = requestFixture("/api/discovery?q=quickcacheseparation");
    await serveServerDiscovery(ordinary.req, ordinary.res, { includePopularOverlay: false });
    assert.equal((JSON.parse(ordinary.response.body) as ServerDiscoveryResponse)
      .entries[0]?.id, "ordinary-cache");

    const quick = requestFixture("/api/discovery?quick=1&q=quickcacheseparation");
    await serveServerDiscovery(quick.req, quick.res);
    assert.equal((JSON.parse(quick.response.body) as ServerDiscoveryResponse)
      .entries[0]?.id, "quick-cache");

    const cachedOrdinary = requestFixture("/api/discovery?q=quickcacheseparation");
    await serveServerDiscovery(cachedOrdinary.req, cachedOrdinary.res, {
      includePopularOverlay: false,
    });
    assert.equal((JSON.parse(cachedOrdinary.response.body) as ServerDiscoveryResponse)
      .entries[0]?.id, "ordinary-cache");

    const cachedQuick = requestFixture("/api/discovery?quick=1&q=quickcacheseparation");
    await serveServerDiscovery(cachedQuick.req, cachedQuick.res);
    assert.equal((JSON.parse(cachedQuick.response.body) as ServerDiscoveryResponse)
      .entries[0]?.id, "quick-cache");
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("keeps homebase and ordinary query result caches separate", async () => {
  const originalFetch = globalThis.fetch;
  const calls: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    return jsonResponse(url.searchParams.get("rows") === "50"
      ? {
          start: 0,
          total: 1,
          entries: [{
            id: "homebase-cache",
            type: "Server",
            name: "Cached Homebase",
            address: "homebase-cache.example:9987",
            canCreateHomebase: true,
          }],
        }
      : {
          start: 0,
          total: 1,
          entries: [{
            id: "query-cache",
            type: "Server",
            name: "Cached Query",
            address: "query-cache.example:9987",
            canCreateHomebase: false,
          }],
        });
  };

  try {
    const query = requestFixture("/api/discovery?q=cache-separation");
    await serveServerDiscovery(query.req, query.res, { includePopularOverlay: false });
    assert.equal((JSON.parse(query.response.body) as ServerDiscoveryResponse)
      .entries[0]?.id, "query-cache");

    const homebase = requestFixture("/api/discovery?homebase=1");
    await serveServerDiscovery(homebase.req, homebase.res, { includePopularOverlay: false });
    assert.equal((JSON.parse(homebase.response.body) as ServerDiscoveryResponse)
      .entries[0]?.id, "homebase-cache");

    const cachedQuery = requestFixture("/api/discovery?q=cache-separation");
    await serveServerDiscovery(cachedQuery.req, cachedQuery.res, { includePopularOverlay: false });
    assert.equal((JSON.parse(cachedQuery.response.body) as ServerDiscoveryResponse)
      .entries[0]?.id, "query-cache");

    const cachedHomebase = requestFixture("/api/discovery?homebase=1");
    await serveServerDiscovery(cachedHomebase.req, cachedHomebase.res, {
      includePopularOverlay: false,
    });
    assert.equal((JSON.parse(cachedHomebase.response.body) as ServerDiscoveryResponse)
      .entries[0]?.id, "homebase-cache");
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("maps upstream errors to 502 and timeouts to 504", async () => {
  const failed = requestFixture("/api/discovery?q=failed");
  await serveServerDiscovery(failed.req, failed.res, {
    fetch: async () => new Response("unavailable", { status: 503 }),
    includePopularOverlay: false,
  });
  assert.equal(failed.response.statusCode, 502);
  assert.deepEqual(JSON.parse(failed.response.body), {
    error: "Discovery service unavailable",
  });

  const timedOut = requestFixture("/api/discovery?q=timeout");
  const hangingFetch: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
    const abort = (): void => reject(new DOMException("aborted", "AbortError"));
    if (init?.signal?.aborted) abort();
    else init?.signal?.addEventListener("abort", abort, { once: true });
  });
  await serveServerDiscovery(timedOut.req, timedOut.res, {
    fetch: hangingFetch,
    timeoutMs: 10,
    includePopularOverlay: false,
  });
  assert.equal(timedOut.response.statusCode, 504);
  assert.deepEqual(JSON.parse(timedOut.response.body), {
    error: "Discovery service timed out",
  });
});

test("rejects oversized upstream JSON", async () => {
  const { req, res, response } = requestFixture("/api/discovery?q=oversized");
  await serveServerDiscovery(req, res, {
    fetch: async () => new Response(JSON.stringify({
      start: 0,
      total: 0,
      entries: [],
      padding: "x".repeat(256),
    }), { status: 200 }),
    maxResponseBytes: 128,
    includePopularOverlay: false,
  });
  assert.equal(response.statusCode, 502);
});

test("limits concurrent upstream requests", async () => {
  const pending: ((response: Response) => void)[] = [];
  const fetchMock: typeof fetch = () => new Promise((resolve) => {
    pending.push(resolve);
  });
  const fixtures = Array.from({ length: 5 }, (_, index) => requestFixture(
    `/api/discovery?q=busy${index}`,
  ));
  const requests = fixtures.slice(0, 4).map(({ req, res }) => serveServerDiscovery(req, res, {
    fetch: fetchMock,
    includePopularOverlay: false,
  }));
  await new Promise(resolve => setImmediate(resolve));

  await serveServerDiscovery(fixtures[4]!.req, fixtures[4]!.res, {
    fetch: fetchMock,
    includePopularOverlay: false,
  });
  assert.equal(fixtures[4]!.response.statusCode, 429);

  for (const resolve of pending) {
    resolve(jsonResponse({ start: 0, total: 0, entries: [] }));
  }
  await Promise.all(requests);
});

test("preserves directory nicknames and maps only bundled client presets", async () => {
  const { req, res, response } = requestFixture("/api/discovery");
  const entries = [
    { id: "1", type: "Server", name: "Music", address: "★ Rip's Doghouse ★" },
    { id: "2", type: "Server", name: "Numeric", address: "1337" },
  ];
  await serveServerDiscovery(req, res, {
    fetch: async url => String(url).includes("/custom/servers.json")
      ? jsonResponse([
          { address: "★ Rip's Doghouse ★", background: "/images/presets/banner14.png", iconUrl: "room-icon-7" },
          { address: "1337", background: "/images/presets/banner33.png", iconUrl: "room-icon-28" },
        ])
      : jsonResponse({ start: 0, total: entries.length, entries }),
  });
  const result = JSON.parse(response.body) as ServerDiscoveryResponse;
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[0]?.background, "/images/presets/banner14.png");
  assert.equal(result.entries[0]?.iconUrl, "/images/icons/presets/7.png");
  assert.equal(result.entries[1]?.background, "");
  assert.equal(result.entries[1]?.iconUrl, "");
});
