import assert from "node:assert/strict";
import test from "node:test";
import {
  colorizeNativeTextFrame,
  luminanceNativeTextFrame,
  nativeTitleFrameCacheKey,
  resetNativeTitleCacheForTests,
  shouldUseDirectNativeTitle,
  shouldUseNativeTitle,
} from "../public/js/native-title.js";

test("native text frames preserve CEF glyph coverage from alpha", () => {
  resetNativeTitleCacheForTests();
  const pixels = new Uint8ClampedArray([
    0, 0, 0, 0,
    0, 0, 0, 255,
    0, 0, 0, 127,
  ]);
  colorizeNativeTextFrame(pixels, [26, 26, 26]);
  assert.deepEqual([...pixels], [
    26, 26, 26, 0,
    26, 26, 26, 255,
    26, 26, 26, 127,
  ]);
});

test("native text frames tint glyph coverage with the live text colour", () => {
  const pixels = new Uint8ClampedArray([
    0, 0, 0, 0,
    0, 0, 0, 191,
  ]);
  colorizeNativeTextFrame(pixels, [34, 101, 143]);
  assert.deepEqual([...pixels], [
    34, 101, 143, 0,
    34, 101, 143, 191,
  ]);
});

test("native DOM glyph frames turn white capture background into alpha", () => {
  const pixels = new Uint8ClampedArray([
    255, 255, 255, 255,
    0, 0, 0, 255,
    128, 128, 128, 255,
  ]);
  luminanceNativeTextFrame(pixels, [26, 26, 26]);
  assert.deepEqual([...pixels], [
    26, 26, 26, 0,
    26, 26, 26, 255,
    26, 26, 26, 127,
  ]);
});

test("plain Latin titles keep their DOM text while selected titles use frames", () => {
  assert.equal(shouldUseNativeTitle("CS2", false), false);
  assert.equal(shouldUseNativeTitle("CS2-1", false), false);
  assert.equal(shouldUseNativeTitle("CS2", true), true);
  assert.equal(shouldUseNativeTitle("项目处理室", false), true);
  assert.equal(shouldUseNativeTitle("项目处理室", true), true);
});

test("dark titles use direct captures and the cache is theme-scoped", () => {
  assert.equal(shouldUseDirectNativeTitle({
    selected: false,
    theme: "light",
    color: "rgb(26, 26, 26)",
  }), false);
  assert.equal(shouldUseDirectNativeTitle({
    selected: true,
    theme: "light",
    color: "rgb(26, 26, 26)",
  }), true);
  assert.equal(shouldUseDirectNativeTitle({
    selected: false,
    theme: "light",
    color: "rgb(34, 101, 143)",
  }), true);
  assert.equal(shouldUseDirectNativeTitle({
    selected: true,
    theme: "dark",
    color: "rgb(255, 255, 255)",
  }), true);
  assert.equal(shouldUseDirectNativeTitle({
    selected: false,
    theme: "dark",
    color: "rgb(255, 255, 255)",
  }), true);
  assert.notEqual(
    nativeTitleFrameCacheKey("摸鱼休息区", "rgb(255, 255, 255)", "light"),
    nativeTitleFrameCacheKey("摸鱼休息区", "rgb(255, 255, 255)", "dark"),
  );
});
