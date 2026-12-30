import { screenIsLocked, SCREEN_LOCK_MESSAGE } from "../firmware/toolchain/screen-lock.ts";
import { keyboardWriteInProgress } from "../firmware/toolchain/write-guard.ts";
import { currentCorneFirmware } from "../firmware/zmk/corne-drive.ts";
import { LOCAL_BAUD, parseSerial } from "../firmware/zmk/handsfree.ts";
import { realZmkHandsFreeDeps, type ZmkHandsFreeDeps } from "../firmware/zmk/handsfree-flash.ts";
import { readCorne } from "../firmware/zmk/read-corne.ts";
import type { Layout } from "../layout/schema.ts";
import { validate } from "../validation/validate.ts";
import { showBoard } from "./boards.ts";
import { UsageError } from "./errors.ts";
import { detectKeyboards } from "./keyboard-detect.ts";

type ReadDeps = Partial<ZmkHandsFreeDeps> & {
  signal?: AbortSignal;
  firmware?: typeof currentCorneFirmware;
  progress?: ((event: { state: "reading"; percent: number } | { state: "checking" }) => void) | undefined;
};
type ReadResult = { state: "waiting" | "manual" } | { state: "ready"; layout: Layout };
const boardId = "keebart/corne-choc-pro-bt";
let reading = false;

export async function readKeyboard(code: string, restart = false, deps: ReadDeps = {}): Promise<ReadResult> {
  if (!/^[A-Z0-9]{12}$/.test(code)) throw new UsageError("Use the 12-character build code from keyboard setup.");
  if (reading || keyboardWriteInProgress()) throw new UsageError("The keyboard is busy. Wait for the current operation to finish.");
  reading = true;
  try {
    let bytes;
    try {
      bytes = await (deps.firmware ?? currentCorneFirmware)({
        signal: deps.signal,
        progress: percent => deps.progress?.({ state: "reading", percent }),
      });
    } catch {
      throw new UsageError("Cannot read the KEEBART drive. Connect only the left half and open its drive in your file manager.");
    }
    if (deps.signal?.aborted) throw new UsageError("Read cancelled.");
    if (bytes) {
      deps.progress?.({ state: "checking" });
      const board = showBoard(boardId).definition;
      try {
        const layout = await readCorne(bytes, code, board);
        if (!validate(board, layout, []).ok) throw new Error("Invalid layout");
        return { state: "ready", layout };
      } catch {
        throw new UsageError("Keyloom could not verify this layout. Check that the left half matches the connected Corne. Some firmware versions do not support this read.");
      }
    }
    if (!restart) return { state: "waiting" };
    if (process.platform === "darwin" && await screenIsLocked(() => {})) throw new UsageError(SCREEN_LOCK_MESSAGE);
    const { usb, serial } = realZmkHandsFreeDeps(deps);
    const connected = (await detectKeyboards({ usb })).filter(k => k.knownBoard?.id === boardId);
    const left = connected.filter(k => parseSerial(k.device.serial ?? undefined)?.half === "L");
    if (left.length !== 1 || connected.some(k => k.buildKey !== code)) throw new UsageError("Connect the left half of one matching Corne by USB and try again.");
    const target = left[0]!.device;
    try {
      const transport = await serial();
      const ports = (await transport.list()).filter(p => p.serial === target.serial && p.vendorId === Number(target.vendorId) && p.productId === Number(target.productId));
      const port = ports[0];
      if (!port || ports.length !== 1 || port.driverMissing || port.permissionDenied) return { state: "manual" };
      if (keyboardWriteInProgress()) throw new UsageError("The keyboard is busy.");
      if (deps.signal?.aborted) throw new UsageError("Read cancelled.");
      await transport.touch(port.path, LOCAL_BAUD);
      return { state: "waiting" };
    } catch (error) {
      if (error instanceof UsageError) throw error;
      return { state: "manual" };
    }
  } finally {
    reading = false;
  }
}
