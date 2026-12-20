// ServerQuery text decoding shared by the live parity scripts.
//
// TeamSpeak escapes values in ServerQuery output, client-protocol notifications
// and command responses with the same table. The client SDK unescapes its own
// rows, so anything compared against a bridged member must be decoded here with
// identical rules. A base64 client UID routinely contains "/", which the server
// reports as "\/".

const ESCAPED_CHARACTERS = new Map(Object.entries({
  "\\": "\\",
  "/": "/",
  s: " ",
  p: "|",
  a: "\x07",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
}));

/** Decode one TeamSpeak escaped value. Unknown escapes drop the backslash, as the SDK does. */
export function tsQueryUnescape(value) {
  const input = String(value ?? "");
  let output = "";
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (character !== "\\" || index + 1 >= input.length) {
      output += character;
      continue;
    }
    const escaped = input[++index];
    output += ESCAPED_CHARACTERS.get(escaped) ?? escaped;
  }
  return output;
}

/** Split `a=1 b=2|a=3` into rows of raw, still-escaped key/value pairs. */
export function parseRows(output) {
  if (!output) return [];
  return output
    .split("|")
    .filter(Boolean)
    .map(row => {
      const fields = {};
      for (const item of row.split(" ").filter(Boolean)) {
        const separator = item.indexOf("=");
        if (separator >= 0) {
          fields[item.slice(0, separator)] = item.slice(separator + 1);
        }
      }
      return fields;
    });
}

export function booleanField(row, name) {
  return row?.[name] === "1" || row?.[name] === "true";
}

/** Normalise one `clientinfo` row into the member-state shape used by live evidence. */
export function normalizeClientInfo(row, fallback = {}) {
  if (!row) return null;
  return {
    clid: Number(row.clid ?? fallback.clid),
    cid: String(row.cid ?? fallback.cid ?? ""),
    databaseId: Number(row.client_database_id ?? 0),
    nickname: tsQueryUnescape(row.client_nickname),
    uid: tsQueryUnescape(row.client_unique_identifier || ""),
    away: booleanField(row, "client_away"),
    awayMessage: tsQueryUnescape(row.client_away_message || ""),
    inputMuted: booleanField(row, "client_input_muted"),
    outputMuted: booleanField(row, "client_output_muted"),
    inputHardware: booleanField(row, "client_input_hardware"),
    outputHardware: booleanField(row, "client_output_hardware"),
    isPrioritySpeaker: booleanField(row, "client_is_priority_speaker"),
    isChannelCommander: booleanField(row, "client_is_channel_commander"),
  };
}
