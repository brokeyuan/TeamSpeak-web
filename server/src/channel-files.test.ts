import assert from "node:assert/strict";
import test from "node:test";
import { FileTransferError, ServerError, type Client } from "@honeybbq/teamspeak-client";
import {
  channelFileErrorCode,
  classifyChannelFileError,
  deleteChannelFile,
  moveChannelFile,
  readChannelFiles,
  readServerIcons,
  validChannelFilePath,
  validServerIconId,
} from "./channel-files.js";
import { attachVoiceRows } from "./voice-rows.js";

test("only accepts absolute TeamSpeak paths with valid file and directory segments", () => {
  for (const path of ["/", "/项目/Read Me.txt", "/Änderung.dat"]) assert(validChannelFilePath(path));
  for (const path of ["../x", "/../x", "/a/./b", "//a", "/a/", "/a\\b", "/a\0b", "/\ud800"]) {
    assert.equal(validChannelFilePath(path), false, JSON.stringify(path));
  }
});

test("channel files require a scoped finish and parse continuation rows before the TS3 acknowledgement", async () => {
  let onRow: ReturnType<typeof attachVoiceRows>;
  const client = {
    async execCommandWithResponse(command: string) {
      assert.match(command, /^ftgetfilelist /);
      onRow("notifyfilelist", { cid: "2", path: "/", name: "Other Channel", type: "1", size: "1", datetime: "2" });
      onRow("notifyfilelist", { cid: "1", path: "/", name: "Fixture", type: "0", size: "0", datetime: "3" });
      onRow("notifyfilelist", { name: "Read me.txt", type: "1", size: "4", datetime: "5" });
      onRow("notifyfilelistfinished", { cid: "1", path: "/" });
      return [];
    },
  } as unknown as Client;
  onRow = attachVoiceRows(client);
  assert.deepEqual(await readChannelFiles(client, "1", "/", ""), [
    { name: "Fixture", kind: "directory", size: 0, modifiedAt: 3000 },
    { name: "Read me.txt", kind: "file", size: 4, modifiedAt: 5000 },
  ]);
});

test("the TS3 empty result code represents an empty directory", async () => {
  const client = {
    async execCommandWithResponse() { throw new ServerError("1281", "database empty result set"); },
  } as unknown as Client;
  attachVoiceRows(client);
  assert.deepEqual(await readChannelFiles(client, "1", "/empty", ""), []);
});

test("server icon discovery uses the icon directory and preserves unsigned IDs", async () => {
  const client = {
    async execCommandWithResponse(command: string) {
      assert.equal(command, "ftgetfilelist cid=0 path=\\/icons cpw=");
      const row = (name: string, size = "12", type = "1") => ({ name, size, type, datetime: "1" });
      return [
        row("icon_4222222222"),
        row("icon_4294967296"),
        row("icon_1000", "0"),
        row("icon_1001", "12", "0"),
        row("icon_1002.png"),
        row("other.txt"),
      ];
    },
  } as unknown as Client;
  assert.deepEqual(await readServerIcons(client), [4222222222]);
  assert.equal(validServerIconId(0xffffffff), true);
  for (const invalid of [0, -1, 1.5, 0x1_0000_0000, "1000"]) {
    assert.equal(validServerIconId(invalid), false);
  }
});

test("channel file mutations send native TeamSpeak rename and delete commands", async () => {
  const commands: { command: string; timeout: number | undefined }[] = [];
  const client = {
    async execCommand(command: string, timeout?: number) {
      commands.push({ command, timeout });
    },
    async execCommandWithResponse() {
      assert.fail("channel file mutations must not preflight the destination");
    },
  } as unknown as Client;

  await moveChannelFile(client, "1", "/old name.txt", "/new name.txt", "source password");
  await moveChannelFile(
    client, "1", "/move.txt", "/archive/move.txt", "source password", "2", "destination password",
  );
  await moveChannelFile(client, "1", "/same.txt", "/same.txt", "source password", "2", "");
  await moveChannelFile(
    client, "1", "/ignored.txt", "/renamed.txt", "source password", "1", "unused-destination-password",
  );
  await deleteChannelFile(client, "1", "/delete me.txt", "source-hash");
  await deleteChannelFile(client, "1", "/first|.txt", "", ["/second/file name.txt", "/last"]);

  assert.deepEqual(commands, [
    {
      command: "ftrenamefile cid=1 cpw=source\\spassword oldname=\\/old\\sname.txt newname=\\/new\\sname.txt",
      timeout: 8_000,
    },
    {
      command: "ftrenamefile cid=1 cpw=source\\spassword oldname=\\/move.txt newname=\\/archive\\/move.txt " +
        "tcid=2 tcpw=destination\\spassword",
      timeout: 8_000,
    },
    {
      command: "ftrenamefile cid=1 cpw=source\\spassword oldname=\\/same.txt newname=\\/same.txt tcid=2 tcpw=",
      timeout: 8_000,
    },
    {
      command: "ftrenamefile cid=1 cpw=source\\spassword oldname=\\/ignored.txt newname=\\/renamed.txt",
      timeout: 8_000,
    },
    {
      command: "ftdeletefile cid=1 cpw=source-hash name=\\/delete\\sme.txt",
      timeout: 8_000,
    },
    {
      command: "ftdeletefile cid=1 cpw= name=\\/first\\p.txt|name=\\/second\\/file\\sname.txt|name=\\/last",
      timeout: 8_000,
    },
  ]);
});

test("channel file failures preserve stable TS3 error categories", () => {
  const cases = [
    [new ServerError("781", "invalid channel password"), "password"],
    [new ServerError("2568", "insufficient permissions"), "denied"],
    [new ServerError("2049", "insufficient file permissions"), "denied"],
    [new ServerError("2050", "file already exists"), "exists"],
    [new ServerError("2051", "file not found"), "missing"],
    [new ServerError("2052", "file input/output error"), "unavailable"],
    [new ServerError("768", "invalid channel id"), "invalid"],
    [new ServerError("2048", "invalid file name"), "invalid"],
    [new ServerError("2054", "invalid file path"), "invalid"],
    [new FileTransferError("download failed (status=2050)"), "exists"],
    [new FileTransferError("upload failed (status=2052)"), "unavailable"],
    [new Error("connection reset"), "unavailable"],
  ] as const;
  for (const [error, expected] of cases) assert.equal(classifyChannelFileError(error), expected);
});

test("channel file server errors expose only normalized numeric TS3 ids", () => {
  assert.equal(channelFileErrorCode(new ServerError("2568", "insufficient permissions")), 2568);
  assert.equal(channelFileErrorCode(new ServerError("000781", "invalid channel password")), 781);
  for (const id of ["", "not-a-code", "2050.5", "9007199254740992"]) {
    assert.equal(channelFileErrorCode(new ServerError(id, "invalid server response")), undefined, id);
  }
  assert.equal(channelFileErrorCode(new FileTransferError("download failed (status=2050)")), 2050);
  assert.equal(channelFileErrorCode(new FileTransferError("download failed (status=timeout)")), undefined);
  assert.equal(channelFileErrorCode(new Error("connection reset")), undefined);
});
