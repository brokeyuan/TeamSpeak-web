import assert from "node:assert/strict";
import test from "node:test";

import {
  isTs3ImageSource,
  nativeTs3ImageRequestUrl,
  parseTs3ImageSource,
} from "../public/js/markdown-image-source.js";

test("recognizes only the original ts3image protocol", () => {
  assert.equal(isTs3ImageSource("ts3image://picture.png?token=example"), true);
  assert.equal(isTs3ImageSource(" TS3IMAGE://picture.png?token=example"), true);
  assert.equal(isTs3ImageSource("https://example.com/picture.png"), false);
});

test("extracts the channel file path and native query without losing percent escapes", () => {
  assert.deepEqual(
    parseTs3ImageSource("ts3image://folder/%E7%A4%BA%E4%BE%8B.png?token=a%2Fb"),
    {
      path: "/folder/示例.png",
      query: "token=a%2Fb",
      source: "ts3image://folder/%E7%A4%BA%E4%BE%8B.png?token=a%2Fb",
    },
  );
  assert.equal(parseTs3ImageSource("ts3image://"), null);
  assert.equal(parseTs3ImageSource("https://example.com/image.png"), null);
});

test("builds the native server and filename request parameters", () => {
  assert.equal(
    nativeTs3ImageRequestUrl("ts3image://folder/image.png?token=example", "42"),
    "ts3image://folder/image.png?token=example&server=42&filename=folder/image.png",
  );
  assert.equal(
    nativeTs3ImageRequestUrl("ts3image://image.png", "42"),
    "ts3image://image.png?server=42&filename=image.png",
  );
});
