import assert from "node:assert/strict";
import test from "node:test";

import {
  ClientAvatarUploadError,
  clientAvatarFileCheck,
  clientAvatarResponseError,
  detectClientAvatarType,
  normalizeClientAvatarState,
  uploadClientAvatarTicket,
} from "../public/js/account-settings.js";

class FakeXMLHttpRequest {
  static instances = [];

  constructor() {
    this.upload = {};
    this.headers = {};
    FakeXMLHttpRequest.instances.push(this);
  }

  open(method, url, async) {
    this.method = method;
    this.url = url;
    this.async = async;
  }

  setRequestHeader(name, value) {
    this.headers[name] = value;
  }

  send(body) {
    this.body = body;
  }

  abort() {
    this.aborted = true;
    this.onabort?.();
  }
}

function fakeFile(bytes, type = "image/png") {
  return {
    size: bytes.byteLength,
    type,
    slice(start, end) {
      const part = bytes.slice(start, end);
      return {
        arrayBuffer: async () => part.buffer.slice(
          part.byteOffset,
          part.byteOffset + part.byteLength,
        ),
      };
    },
  };
}

test("Avatar signatures identify PNG and JPEG without trusting the file label", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  assert.equal(detectClientAvatarType(png), "image/png");
  assert.equal(detectClientAvatarType(jpeg.buffer), "image/jpeg");
  assert.equal(detectClientAvatarType(new Uint8Array([1, 2, 3])), "");
  assert.equal(detectClientAvatarType(null), "");
});

test("Avatar file checks reject unsupported, empty, and oversized files", () => {
  assert.deepEqual(
    clientAvatarFileCheck({ size: 1024, type: "image/png" }, 2048),
    { error: "", size: 1024, declaredType: "image/png" },
  );
  assert.deepEqual(
    clientAvatarFileCheck({ size: 2049, type: "image/jpeg" }, 2048),
    { error: "invalid", tooLarge: true, maxBytes: 2048 },
  );
  assert.deepEqual(
    clientAvatarFileCheck({ size: 12, type: "image/gif" }, 2048),
    { error: "invalid" },
  );
  assert.deepEqual(clientAvatarFileCheck({ size: 0, type: "" }), { error: "invalid" });
});

test("Avatar HTTP failures preserve server categories with status fallbacks", () => {
  assert.equal(clientAvatarResponseError(500, { fileError: "denied" }), "denied");
  assert.equal(clientAvatarResponseError(502, { fileError: "outcomeUnknown" }), "outcomeUnknown");
  assert.equal(clientAvatarResponseError(400, {}), "invalid");
  assert.equal(clientAvatarResponseError(401, {}), "denied");
  assert.equal(clientAvatarResponseError(409, {}), "exists");
  assert.equal(clientAvatarResponseError(503, {}), "unavailable");
});

test("Avatar upload uses PUT for the original Blob and reports browser progress", async () => {
  FakeXMLHttpRequest.instances.length = 0;
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
  const file = fakeFile(bytes);
  const progress = [];
  const pending = uploadClientAvatarTicket({
    url: "/api/avatar-upload/ticket",
    file,
    contentType: "image/png",
    onProgress: (loaded, total) => progress.push([loaded, total]),
    XMLHttpRequestImpl: FakeXMLHttpRequest,
  });
  const request = FakeXMLHttpRequest.instances[0];
  assert.equal(request.method, "PUT");
  assert.equal(request.url, "/api/avatar-upload/ticket");
  assert.equal(request.async, true);
  assert.equal(request.headers["Content-Type"], "image/png");
  assert.equal("Content-Length" in request.headers, false);
  assert.equal(request.body, file);

  request.upload.onprogress({ lengthComputable: true, loaded: 4, total: bytes.byteLength });
  request.status = 200;
  request.responseText = JSON.stringify({ md5: "0123456789abcdef0123456789abcdef" });
  request.onload();

  assert.deepEqual(await pending, {
    md5: "0123456789abcdef0123456789abcdef",
  });
  assert.deepEqual(progress, [[4, bytes.byteLength]]);
});

test("Avatar upload treats a successful status without an md5 as a failure", async () => {
  FakeXMLHttpRequest.instances.length = 0;
  const file = fakeFile(new Uint8Array([0xff, 0xd8, 0xff, 1]), "image/jpeg");
  const pending = uploadClientAvatarTicket({
    url: "/api/avatar-upload/ticket",
    file,
    contentType: "image/jpeg",
    XMLHttpRequestImpl: FakeXMLHttpRequest,
  });
  const request = FakeXMLHttpRequest.instances[0];
  request.status = 200;
  request.responseText = "{}";
  request.onload();
  await assert.rejects(pending, error => {
    assert.ok(error instanceof ClientAvatarUploadError);
    assert.equal(error.fileError, "unavailable");
    return true;
  });
});

test("Aborting an avatar upload aborts XHR and rejects the stale operation", async () => {
  FakeXMLHttpRequest.instances.length = 0;
  const controller = new AbortController();
  const pending = uploadClientAvatarTicket({
    url: "/api/avatar-upload/ticket",
    file: fakeFile(new Uint8Array([0xff, 0xd8, 0xff, 1]), "image/jpeg"),
    contentType: "image/jpeg",
    signal: controller.signal,
    XMLHttpRequestImpl: FakeXMLHttpRequest,
  });
  const request = FakeXMLHttpRequest.instances[0];
  controller.abort();
  await assert.rejects(pending, error => {
    assert.ok(error instanceof ClientAvatarUploadError);
    assert.equal(error.fileError, "unavailable");
    return true;
  });
  assert.equal(request.aborted, true);
});

test("Avatar HTTP timeout leaves the publication outcome unknown and ignores late success", async () => {
  const pending = uploadClientAvatarTicket({
    url: "/api/avatar-upload/ticket",
    file: fakeFile(new Uint8Array([0xff, 0xd8, 0xff, 1]), "image/jpeg"),
    contentType: "image/jpeg",
    XMLHttpRequestImpl: FakeXMLHttpRequest,
  });
  const request = FakeXMLHttpRequest.instances.at(-1);
  assert.ok(request.timeout > 0);
  request.ontimeout();
  request.status = 200;
  request.responseText = JSON.stringify({ md5: "0123456789abcdef0123456789abcdef" });
  request.onload();
  await assert.rejects(pending, { fileError: "outcomeUnknown" });
});

test("Avatar UI state keeps the connection identity and server byte limit", () => {
  assert.deepEqual(
    normalizeClientAvatarState({
      connected: 1,
      identityKey: "connection-1",
      nickname: "Player",
      avatarUrl: "blob:https://example.test/avatar",
      hasAvatar: true,
      maxBytes: 4096,
    }),
    {
      connected: false,
      identityKey: "connection-1",
      nickname: "Player",
      avatarUrl: "blob:https://example.test/avatar",
      hasAvatar: true,
      maxBytes: 4096,
    },
  );
});
