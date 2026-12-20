import assert from "node:assert/strict";
import test from "node:test";
import type { Client } from "@honeybbq/teamspeak-client";
import { PacketType } from "@honeybbq/teamspeak-client/transport";
import {
  attachReferenceClientVersion,
  REFERENCE_CLIENT_VERSION,
  rewriteClientInitVersion,
} from "./client-version.js";

const legacyVersion = '3.?.?\\s[Build:\\s5680278000]';
const encodedReferenceVersion = REFERENCE_CLIENT_VERSION
  .replaceAll(' ', '\\s')
  .replaceAll('|', '\\p');
const commandPrefix = 'clientinit client_nickname=Browser';
const versionField = 'client_version';
const commandSuffix =
  ' client_platform=Windows client_input_hardware=1 ' +
  'client_output_hardware=1 client_version_sign=reference-signature';

function clientInitCommand(): string {
  return commandPrefix + ' ' + versionField + '=' + legacyVersion + commandSuffix;
}

function referenceClientInitCommand(): string {
  return commandPrefix + ' ' + versionField + '=' + encodedReferenceVersion + commandSuffix;
}

test('clientinit advertises the reference TeamSpeak 6 version', () => {
  assert.equal(rewriteClientInitVersion(clientInitCommand()), referenceClientInitCommand());
});

test('client version rewrites only the clientinit command packet', () => {
  const sent: Array<{ type: PacketType; text: string }> = [];
  const client = {
    handler: {
      sendPacket(type: PacketType, data: Uint8Array) {
        sent.push({ type, text: Buffer.from(data).toString('utf8') });
      },
    },
  } as unknown as Client;

  attachReferenceClientVersion(client);
  client.handler.sendPacket(PacketType.Command, Buffer.from(clientInitCommand()), 0);
  client.handler.sendPacket(PacketType.Command, Buffer.from('clientupdate client_away=1'), 0);
  client.handler.sendPacket(PacketType.Voice, Buffer.from('voice'), 0);

  assert.equal(sent[0]!.text, referenceClientInitCommand());
  assert.equal(sent[1]!.text, 'clientupdate client_away=1');
  assert.equal(sent[2]!.type, PacketType.Voice);
});