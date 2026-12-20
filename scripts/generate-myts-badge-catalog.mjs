#!/usr/bin/env node
/**
 * Regenerate public/js/myts-badge-catalog.js from the official TeamSpeak
 * badge-content list. The network fetch is intentionally outside the runtime;
 * the generated module keeps client rendering synchronous and offline-safe.
 *
 * Usage: node scripts/generate-myts-badge-catalog.mjs [output]
 */
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const SOURCE = "https://badges-content.teamspeak.com/list";
const output = resolve(process.argv[2] || "public/js/myts-badge-catalog.js");

function readVarint(bytes, offset) {
  let value = 0;
  let shift = 0;
  let cursor = offset;
  while (cursor < bytes.length) {
    const byte = bytes[cursor];
    cursor += 1;
    value += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) return { value, offset: cursor };
    shift += 7;
    if (shift > 49) throw new Error("invalid varint");
  }
  throw new Error("truncated varint");
}

function parseFields(bytes) {
  const fields = [];
  let offset = 0;
  while (offset < bytes.length) {
    const key = readVarint(bytes, offset);
    offset = key.offset;
    const field = Math.floor(key.value / 8);
    const wire = key.value % 8;
    if (wire === 0) {
      const value = readVarint(bytes, offset);
      offset = value.offset;
      fields.push({ field, wire, value: value.value });
    } else if (wire === 2) {
      const length = readVarint(bytes, offset);
      offset = length.offset;
      fields.push({ field, wire, bytes: bytes.subarray(offset, offset + length.value) });
      offset += length.value;
    } else if (wire === 1) {
      fields.push({ field, wire, bytes: bytes.subarray(offset, offset + 8) });
      offset += 8;
    } else if (wire === 5) {
      fields.push({ field, wire, bytes: bytes.subarray(offset, offset + 4) });
      offset += 4;
    } else {
      throw new Error("unsupported wire type");
    }
  }
  return fields;
}

function decode(bytes) {
  return new TextDecoder().decode(bytes).replace(/\0+$/, "");
}

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`badge list HTTP ${response.status}`);
const bytes = new Uint8Array(await response.arrayBuffer());
const fields = parseFields(bytes);
const badges = [];
for (const field of fields) {
  if (field.field !== 3 || field.wire !== 2) continue;
  const entry = Object.fromEntries(
    parseFields(field.bytes)
      .filter(item => item.wire === 2)
      .map(item => [item.field, item.bytes]),
  );
  const uuid = decode(entry[1] || new Uint8Array());
  const name = decode(entry[2] || new Uint8Array());
  const url = decode(entry[3] || new Uint8Array());
  if (!uuid || !name || !url) continue;
  const numbers = Object.fromEntries(
    parseFields(field.bytes)
      .filter(item => item.wire === 0)
      .map(item => [item.field, item.value]),
  );
  badges.push({
    uuid,
    name,
    description: decode(entry[4] || new Uint8Array()),
    url,
    svgUrl: `${url}.svg`,
    detailsUrl: `${url}_details.svg`,
    updated: numbers[5] || 0,
    type: numbers[6] || 0,
  });
}

badges.sort((left, right) => left.uuid.localeCompare(right.uuid));
const lines = [
  `// Generated from ${SOURCE} on ${new Date().toISOString().slice(0, 10)}.`,
  "// Source fields: uuid, name, base URL, description, updated timestamp, type.",
  `export const MYTS_BADGE_CATALOG_SOURCE = "${SOURCE}";`,
  "",
  "export const MYTS_BADGE_CATALOG = Object.freeze({",
];
for (const badge of badges) {
  lines.push(
    "  " + JSON.stringify(badge.uuid) + ": Object.freeze(" +
    JSON.stringify({
      name: badge.name,
      description: badge.description,
      url: badge.url,
      svgUrl: badge.svgUrl,
      detailsUrl: badge.detailsUrl,
      updated: badge.updated,
      type: badge.type,
    }) + "),",
  );
}
lines.push("});", "", "export function mytsBadgeEntry(uuid) {",
  '  const key = typeof uuid === "string" ? uuid.trim().toLowerCase() : "";',
  "  const entry = key ? MYTS_BADGE_CATALOG[key] : null;",
  "  return entry ? Object.freeze({ uuid: key, ...entry }) : null;",
  "}", "");
await writeFile(output, lines.join("\n"), "utf8");
console.log(`wrote ${badges.length} badges to ${output}`);
