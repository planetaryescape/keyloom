import { constants } from "node:fs";
import { open, readFile, realpath } from "node:fs/promises";
import { dirname, join } from "node:path";
import { capture, which } from "../toolchain/run.ts";
import { MAX_CORNE_UF2 } from "./corne-image.ts";
import { defaultVolumeFinder } from "./volumes.ts";

async function readRegular(path: string, limit: number) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || !stat.size || stat.size > limit) throw new Error("Unexpected file on the keyboard drive.");
    const result = Buffer.alloc(stat.size);
    let at = 0;
    while (at < result.length) {
      const { bytesRead } = await file.read(result, at, result.length - at, at);
      if (!bytesRead) throw new Error("The keyboard disconnected during the read.");
      at += bytesRead;
    }
    return result;
  } finally {
    await file.close();
  }
}

export async function readCorneDrive(root: string) {
  const info = await readRegular(join(root, "INFO_UF2.TXT"), 4096);
  if (!/^Board-ID:\s*keebart_nrf52840\s*$/m.test(info.toString())) throw new Error("Unexpected keyboard drive.");
  return readRegular(join(root, "CURRENT.UF2"), MAX_CORNE_UF2);
}

async function linuxDrive() {
  const list = await capture(["lsblk", "-rno", "NAME,LABEL"], { timeoutMs: 3000 });
  if (list.exitCode !== 0) throw new Error("Cannot list keyboard drives.");
  const drives = list.stdout.split("\n").filter(line => line.endsWith(" KEEBART"));
  if (!drives.length) return null;
  const node = drives[0]!.split(" ")[0]!;
  if (drives.length !== 1 || !/^sd[a-z]+$/.test(node)) throw new Error("Unexpected keyboard drive.");
  let path = await realpath("/sys/class/block/" + node);
  while (path !== "/" && !/^\d+-[\d.]+$/.test(path.split("/").at(-1)!)) path = dirname(path);
  if (path === "/" || (await readFile(join(path, "product"), "utf8")).trim() !== "Keebart nRF52840") throw new Error("Unexpected USB device.");
  return "/dev/" + node;
}

export async function currentCorneFirmware() {
  const find = defaultVolumeFinder();
  const mounted = await find("KEEBART");
  if (mounted) return readCorneDrive(mounted);
  const disk = process.platform === "linux" ? await linuxDrive() : null;
  if (!disk) return null;
  if (!which("udisksctl")) throw new Error("Mount the KEEBART drive first.");
  const mount = await capture(["udisksctl", "mount", "--no-user-interaction", "-b", disk, "-o", "ro,noatime"], { timeoutMs: 8000 });
  try {
    const root = await find("KEEBART");
    if (!root) throw new Error("Cannot mount KEEBART.");
    return await readCorneDrive(root);
  } finally {
    if (mount.exitCode === 0 && await linuxDrive() === disk) {
      const result = await capture(["udisksctl", "unmount", "--no-user-interaction", "-b", disk], { timeoutMs: 8000 });
      if (result.exitCode !== 0) throw new Error("Cannot unmount KEEBART.");
    }
  }
}
