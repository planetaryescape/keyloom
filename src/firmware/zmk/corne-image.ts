import { inspectUf2 } from "../toolchain/uf2.ts";

const APP = 0x26000;
const RAM = 0x20000000;
const LIMIT = 0xea000;
export const MAX_CORNE_UF2 = LIMIT * 2;

export function checkImage(condition: boolean): asserts condition {
  if (!condition) throw new Error("This firmware does not match a supported Corne layout.");
}

function unpack(bytes: Uint8Array) {
  checkImage(bytes.length <= MAX_CORNE_UF2);
  const info = inspectUf2(bytes);
  checkImage(!("problem" in info) && info.images.length === 1);
  const image = info.images[0]!;
  checkImage((image.family === 0x239a0029 || image.family === 0xada52840) && image.firstAddress <= APP && image.lastAddress <= LIMIT);
  const src = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = Buffer.alloc(image.lastAddress);
  for (let i = 0; i < src.length; i += 512) {
    const address = src.readUInt32LE(i + 12);
    checkImage(src.readUInt32LE(i + 8) === 0x2000 && src.readUInt32LE(i + 16) === 256 && address === image.firstAddress + i / 2);
    if (address >= APP) src.copy(out, address, i + 32, i + 288);
  }
  return out;
}

export function corneImage(bytes: Uint8Array, code: string) {
  const raw = unpack(bytes);
  const word = (at: number) => raw.readUInt32LE(at);
  checkImage(word(APP) > RAM && word(APP) <= RAM + 0x40000 && word(APP + 4) > APP && word(APP + 4) < raw.length);
  let data = 0;
  let end = 0;
  for (let p = APP; p + 24 <= raw.length; p += 4) {
    if (word(p) !== RAM || word(p + 20) !== RAM || word(p + 12) !== 0 || word(p + 8) !== word(p + 16)) continue;
    const size = word(p + 4) - RAM;
    const start = word(p + 8);
    if (size <= 0 || size > 0x40000 || start <= p || start + size > raw.length) continue;
    data = start;
    end = start + size;
    break;
  }
  checkImage(data > APP);
  const flash = raw.subarray(0, end);
  const marker = "keyloom/" + code + "-L:0123456789ABCDEF\0";
  checkImage(/^[0-9A-Z]{12}$/.test(code) && flash.subarray(APP, data).includes(marker) && flash.subarray(data).includes(marker));
  checkImage(flash.subarray(data).includes("Corne Choc BT L\0"));
  function address(pointer: number) {
    const p = pointer >= RAM ? data + pointer - RAM : pointer;
    checkImage(p >= APP && p < end);
    return p;
  }
  const u = (at: number) => flash.readUInt32LE(address(at));
  const ref = (at: number) => address(u(at));
  function string(at: number) {
    if (at < APP || at >= data) return "";
    const length = flash.subarray(at, at + 96).indexOf(0);
    return length > 0 ? flash.toString("utf8", at, at + length) : "";
  }
  const name = (at: number) => string(u(at));
  function findWords(value: number, from = APP, until = data) {
    const hits: number[] = [];
    for (let p = from; p + 4 <= until; p += 4) if (word(p) === value) hits.push(p);
    return hits;
  }
  function references(text: string) {
    const start = flash.indexOf(text + "\0", APP);
    checkImage(start >= APP && start < data);
    return findWords(start);
  }
  const maps = references("zmk_endpoint_changed").map(p => p + 12);
  checkImage(maps.length === 1);
  const map = maps[0]!;
  checkImage(findWords(map, APP, map).length > 0);
  const stops = references("zmk_layer_state_changed").filter(p => p > map && name(p + 4) === "zmk_modifiers_state_changed");
  checkImage(stops.length === 1);
  const count = (stops[0]! - map) / (12 * 46);
  checkImage(Number.isInteger(count) && count >= 1 && count <= 32);
  const devices = new Map<string, number[]>();
  for (let p = APP; p + 20 <= map; p += 4) {
    const state = word(p + 12);
    if (state < RAM || state >= RAM + 0x40000 || word(p) <= map || word(p) >= data) continue;
    const label = name(p);
    if (!/^[a-zA-Z_]\w*$/.test(label)) continue;
    const entries = devices.get(label) ?? [];
    entries.push(p);
    devices.set(label, entries);
  }
  function device(label: string) {
    const entries = devices.get(label);
    checkImage(entries?.length === 1);
    return entries[0]!;
  }
  const config = (label: string) => ref(device(label) + 4);
  return { map, count, data, end, flash, u, ref, string, name, device, devices, config, findWords };
}

export type CorneImage = ReturnType<typeof corneImage>;
