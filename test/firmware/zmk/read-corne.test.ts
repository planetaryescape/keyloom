import { expect, test } from "bun:test";
import { symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hsvToHex } from "../../../src/layout/colour.ts";
import { readKeyboard } from "../../../src/app/keyboard-read.ts";
import { readCorneDrive } from "../../../src/firmware/zmk/corne-drive.ts";
import { tempDir } from "../../helpers/tmp.ts";

const code = "123456ABCDEF";
const serial = "keyloom/" + code + "-L:0123456789ABCDEF";
const usb = async () => [{ vendorId: "0x1d50", productId: "0x615e", name: "Corne Choc BT L", maker: "ZMK Project", serial }];

function fixture(modify?: (flash: Buffer) => void) {
  const app = 0x26000;
  const map = 0x26700;
  const ram = 0x20000000;
  const data = 0x27000;
  const flash = Buffer.alloc(0x27400);
  const words = (at: number, ...values: number[]) => values.forEach((v, i) => flash.writeUInt32LE(v, at + 4 * i));
  words(app, ram + 4096, app + 101);
  words(app + 80, ram, ram + 1024, data, 0, data, ram);
  words(app + 140, map, map - 52);
  flash.write("zmk_endpoint_changed\0Letters\0", 0x26b00);
  flash.write("zmk_layer_state_changed\0", 0x26b60);
  flash.write("zmk_modifiers_state_changed\0", 0x26b90);
  flash.write("enc_key_press\0", 0x26c00);
  flash.write("key_press\0", 0x26c30);
  flash.write("home_mod\0", 0x26c60);
  flash.write(serial, 0x26d00);
  flash.write(serial, data + 512);
  flash.write("Corne Choc BT L", data + 640);
  words(0x26300, 0x26c00, ram, map - 80, ram + 256, ram);
  words(0x26314, 0x26c60, 0x26400, 0x26500, ram + 258, ram);
  words(0x26400, 222, 0x26c30, 0x26c30, 250, 90, 2, 1, 2, 7, 8);
  words(map - 52, 2, 4, 0xffff0002, 45, 1, 0x26c30, 0x08070004, 0, 0);
  words(map - 12, 0x26b00);
  for (let i = 0; i < 46; i++) words(map + i * 12, 0x26c30, 0x70004 + i % 26, 0);
  words(map + 12, 0x26c60, 0x700e0, 0x70005);
  words(map + 46 * 12, 0x26b60, 0x26b90);
  for (let i = 0; i < 4; i++) words(data + 48 + 12 * i, 0x26c00, 0xc00e9, 0xc00ea);
  modify?.(flash);
  const bytes = Buffer.alloc((flash.length - app) * 2);
  for (let i = 0; i < bytes.length; i += 512) {
    const address = app + i / 2;
    [0x0a324655, 0x9e5d5157, 0x2000, address, 256, i / 512, bytes.length / 512, 0x239a0029].forEach((v, j) => bytes.writeUInt32LE(v, i + 4 * j));
    flash.copy(bytes, i + 32, address, address + 256);
    bytes.writeUInt32LE(0x0ab16f30, i + 508);
  }
  return bytes;
}

test("reads the matching left drive, all positions, encoders, combos and packed hold-tap flags", async () => {
  const root = tempDir();
  await writeFile(join(root, "INFO_UF2.TXT"), "Board-ID: keebart_nrf52840\r\n");
  await writeFile(join(root, "CURRENT.UF2"), fixture());
  const result = await readKeyboard(code, false, { firmware: () => readCorneDrive(root) });
  if (result.state !== "ready") throw new Error("Expected layout preview");
  const layer = result.layout.layers[0]!;
  expect(layer.name).toBe("Letters");
  expect(layer.bindings).toHaveLength(46);
  expect(layer.bindings[0]).toEqual({ kind: "key", code: "A" });
  expect(layer.bindings[45]).toEqual({ kind: "key", code: "T" });
  expect(layer.bindings[1]?.kind).toBe("holdTap");
  expect(result.layout.holdTapProfiles[0]?.options).toMatchObject({ "hold-trigger-on-release": true, "tapping-term-ms": 222, "hold-trigger-key-positions": [7, 8] });
  expect(result.layout.holdTapProfiles[0]?.options["hold-while-undecided"]).toBeUndefined();
  expect(result.layout.combos[0]).toMatchObject({ positions: [2, 4], timeoutMs: 45, output: { code: "A", mods: ["LGUI"] } });
  expect(layer.sensorBindings).toHaveLength(4);
});

test("a generated LED colour survives rounding in the inverse HSV conversion", async () => {
  const colour = hsvToHex([1, 12, 245]);
  const bytes = fixture(f => {
    const word = (p: number, n: number) => f.writeUInt32LE(n, p);
    f.write("layer_0\0", 0x26ec0);
    f.write("colours\0", 0x26ee0);
    word(0x26340, 0x26ec0);
    word(0x26344, 0x26580);
    word(0x2634c, 0x200000a0);
    word(0x26580, 0x265c0);
    word(0x265c0, 0x26ec0);
    word(0x2659c, 0x26360);
    word(0x26360, 0x26ee0);
    word(0x26364, 0x26600);
    word(0x2636c, 0x200000b0);
    word(0x26608, 0x26620);
    word(0x2660c, 23);
    word(0x26620, parseInt(colour.slice(1), 16));
  });
  const result = await readKeyboard(code, false, { firmware: async () => bytes });
  if (result.state !== "ready") throw new Error("Expected layout preview");
  expect(Object.values(result.layout.layers[0]!.lighting!.keys!).map(hsvToHex)).toContain(colour);
});

test("refuses wrong, incomplete or unrecognised images instead of producing a partial keymap", async () => {
  for (const bytes of [
    fixture().subarray(0, -512),
    fixture(f => f.write("R", 0x26d00 + 21)),
    fixture(f => f.writeUInt32LE(0x26184, 0x26700 + 34 * 12)),
    fixture(f => f.writeUInt32LE(0x2000ffff, 0x26318)),
    fixture(f => f.writeUInt32LE(99, 0x26700 - 52)),
    fixture(f => f.writeUInt32LE(0, 0x27000 + 48)),
  ]) await expect(readKeyboard(code, false, { firmware: async () => bytes })).rejects.toThrow("could not verify");
  await expect(readKeyboard("000000000000", false, { firmware: async () => fixture() })).rejects.toThrow("could not verify");
});

test("reports the actual read percentage before validation and stops at a cancelled chunk", async () => {
  const root = tempDir();
  await writeFile(join(root, "INFO_UF2.TXT"), "Board-ID: keebart_nrf52840\n");
  await writeFile(join(root, "CURRENT.UF2"), Buffer.alloc(131072));
  const percentages: number[] = [];
  const controller = new AbortController();
  await expect(readCorneDrive(root, { signal: controller.signal, progress: value => {
    percentages.push(value);
    if (value === 50) controller.abort();
  } })).rejects.toThrow();
  expect(percentages).toEqual([0, 50]);
  await writeFile(join(root, "CURRENT.UF2"), fixture());
  const events: (number | string)[] = [];
  await readKeyboard(code, false, {
    firmware: options => readCorneDrive(root, options),
    progress: event => events.push(event.state === "reading" ? event.percent : event.state),
  });
  expect(events).toEqual([0, 100, "checking"]);
});

test("the drive reader refuses links", async () => {
  const root = tempDir();
  await writeFile(join(root, "INFO_UF2.TXT"), "Board-ID: keebart_nrf52840\n");
  await symlink(join(root, "INFO_UF2.TXT"), join(root, "CURRENT.UF2"));
  await expect(readCorneDrive(root)).rejects.toThrow();
});

test("only an explicit start touches one matching left port and polling never repeats it", async () => {
  const calls: number[] = [];
  const port = { vendorId: 0x1d50, productId: 0x615e, serial, path: "test" };
  const touch = async (_: string, rate: number) => { calls.push(rate); };
  const deps = { firmware: async () => null, usb, serial: async () => ({ list: async () => [port], touch }) };
  expect(await readKeyboard(code, true, deps)).toEqual({ state: "waiting" });
  expect(await readKeyboard(code, false, deps)).toEqual({ state: "waiting" });
  expect(await readKeyboard(code, true, { ...deps, serial: async () => ({ list: async () => [{ ...port, permissionDenied: true }], touch }) })).toEqual({ state: "manual" });
  await expect(readKeyboard(code, true, { ...deps, usb: async () => [...await usb(), ...await usb()] })).rejects.toThrow("left half");
  await expect(readKeyboard("ABCDEF000000", true, deps)).rejects.toThrow("left half");
  await expect(readKeyboard(code, true, { ...deps, signal: AbortSignal.abort() })).rejects.toThrow("cancelled");
  expect(calls).toEqual([1200]);
});
