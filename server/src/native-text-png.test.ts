import assert from "node:assert/strict";
import test from "node:test";
import { decodePng, encodeRgbaPng, whiteTextToAlphaPng } from "./native-text-png.js";

function pixel(data: Buffer, index: number): number[] {
  return [...data.subarray(index * 4, index * 4 + 4)];
}

test("white text PNG is repainted with the title colour and coverage alpha", () => {
  const source = Buffer.alloc(3 * 4, 255);
  // Pixel 1 is black (full coverage), pixel 2 is mid gray.
  source[4] = 0;
  source[5] = 0;
  source[6] = 0;
  source[8] = 128;
  source[9] = 128;
  source[10] = 128;
  const converted = whiteTextToAlphaPng(encodeRgbaPng(3, 1, source), [26, 101, 143]);
  const decoded = decodePng(converted);
  assert.equal(decoded.width, 3);
  assert.equal(decoded.height, 1);
  assert.deepEqual(pixel(decoded.data, 0), [26, 101, 143, 0]);
  assert.deepEqual(pixel(decoded.data, 1), [26, 101, 143, 255]);
  assert.deepEqual(pixel(decoded.data, 2), [26, 101, 143, 127]);
});
