import { deflateSync, inflateSync } from "node:zlib";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let value = 0xffffffff;
  for (const byte of buffer) {
    value = CRC_TABLE[(value ^ byte) & 0xff]! ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

export interface DecodedPng {
  width: number;
  height: number;
  /** Straight RGBA, 8 bits per channel. */
  data: Buffer;
}

export function decodePng(png: Buffer): DecodedPng {
  if (png.length < 8 || !png.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error("native text PNG signature is invalid");
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 1;
  const idat: Buffer[] = [];
  while (offset + 8 <= png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > png.length) throw new Error("native text PNG chunk is truncated");
    if (type === "IHDR") {
      if (length !== 13) throw new Error("native text PNG header is invalid");
      width = png.readUInt32BE(start);
      height = png.readUInt32BE(start + 4);
      bitDepth = png[start + 8]!;
      colorType = png[start + 9]!;
      if (png[start + 10] !== 0 || png[start + 11] !== 0) {
        throw new Error("native text PNG compression is unsupported");
      }
      interlace = png[start + 12]!;
    } else if (type === "IDAT") {
      idat.push(png.subarray(start, end));
    } else if (type === "IEND") {
      break;
    }
    offset = end + 4;
  }
  if (!width || !height) throw new Error("native text PNG has no dimensions");
  if (bitDepth !== 8) throw new Error("native text PNG bit depth is unsupported");
  if (interlace !== 0) throw new Error("native text PNG interlace is unsupported");
  if (colorType !== 0 && colorType !== 2 && colorType !== 6) {
    throw new Error("native text PNG colour type is unsupported");
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length < height * (stride + 1)) {
    throw new Error("native text PNG pixel data is truncated");
  }
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const input = y * (stride + 1);
    const filter = raw[input]!;
    const source = input + 1;
    const output = y * stride;
    const previous = output - stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? pixels[output + x - channels]! : 0;
      const up = y > 0 ? pixels[previous + x]! : 0;
      const upLeft = y > 0 && x >= channels ? pixels[previous + x - channels]! : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const leftDistance = Math.abs(estimate - left);
        const upDistance = Math.abs(estimate - up);
        const upLeftDistance = Math.abs(estimate - upLeft);
        predictor = leftDistance <= upDistance && leftDistance <= upLeftDistance
          ? left
          : upDistance <= upLeftDistance
            ? up
            : upLeft;
      } else if (filter !== 0) {
        throw new Error("native text PNG filter is unsupported");
      }
      pixels[output + x] = (raw[source + x]! + predictor) & 0xff;
    }
  }
  if (channels === 4) return { width, height, data: pixels };
  const rgba = Buffer.alloc(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const source = pixel * channels;
    const target = pixel * 4;
    rgba[target] = pixels[source]!;
    rgba[target + 1] = channels === 1 ? pixels[source]! : pixels[source + 1]!;
    rgba[target + 2] = channels === 1 ? pixels[source]! : pixels[source + 2]!;
    rgba[target + 3] = 255;
  }
  return { width, height, data: rgba };
}

export function encodeRgbaPng(width: number, height: number, data: Buffer): Buffer {
  if (!(width > 0) || !(height > 0) || data.length !== width * height * 4) {
    throw new Error("native text RGBA buffer is invalid");
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y += 1) {
    const target = y * (width * 4 + 1);
    raw[target] = 0;
    data.copy(raw, target + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * The isolated CEF probe renders black text on white and forces grayscale AA
 * with opacity:0.999. The red channel is therefore 255 * (1 - coverage).
 * Repaint the glyph with the live title colour and move the coverage to alpha
 * so the browser can composite it over the web card without mix-blend-mode.
 */
export function whiteTextToAlphaPng(
  png: Buffer,
  color: readonly [number, number, number],
): Buffer {
  const decoded = decodePng(png);
  const pixels = decoded.data;
  for (let index = 0; index < pixels.length; index += 4) {
    const alpha = pixels[index + 3]! / 255;
    const red = alpha === 1
      ? pixels[index]!
      : Math.round(pixels[index]! * alpha + 255 * (1 - alpha));
    pixels[index] = color[0];
    pixels[index + 1] = color[1];
    pixels[index + 2] = color[2];
    pixels[index + 3] = 255 - red;
  }
  return encodeRgbaPng(decoded.width, decoded.height, pixels);
}
