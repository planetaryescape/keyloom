import type { BoardDefinition } from "../../boards/schema.ts";
import { hexToHsv, hsvToHex } from "../../layout/colour.ts";
import { LayoutSchema, type Hsv, type Layout } from "../../layout/schema.ts";
import { corneBindings } from "./corne-bindings.ts";
import { checkImage, corneImage, type CorneImage } from "./corne-image.ts";
import { BASE_INCLUDES } from "./files.ts";
import { generateZmkSource } from "./generate.ts";
import { importZmk } from "./import.ts";

function ledColour(rgb: number): Hsv {
  const hex = "#" + rgb.toString(16).padStart(6, "0");
  const estimate = hexToHsv(hex);
  checkImage(estimate !== null);
  if (hsvToHex(estimate) === hex) return estimate;
  const value = estimate[2];
  const minimum = Math.min(rgb >>> 16, (rgb >>> 8) & 255, rgb & 255);
  for (let saturation = 0; saturation < 256; saturation++) {
    if (Math.round(value * (1 - saturation / 255)) !== minimum) continue;
    for (let hue = 0; hue < 256; hue++) {
      const candidate: Hsv = [hue, saturation, value];
      if (hsvToHex(candidate) === hex) return candidate;
    }
  }
  throw new Error("Unrecognised Corne LED colour.");
}

function lighting(image: CorneImage, board: BoardDefinition, layout: Layout) {
  const { devices, name, ref, u } = image;
  const positions = board.lighting?.ledPositions.slice(0, 23);
  checkImage(positions?.length === 23);
  const colours = new Set(devices.get("colours"));
  const found = new Set<number>();
  for (const [label, entries] of devices) {
    const index = /^layer_(\d+)$/.exec(label);
    if (!index) continue;
    for (const device of entries) {
      if (u(device + 8) !== 0) continue;
      const config = ref(device + 4);
      const condition = ref(config);
      const led = ref(config + 28);
      const layer = layout.layers[Number(index[1])];
      checkImage(layer !== undefined && name(condition) === label && colours.has(led) && !found.has(led));
      found.add(led);
      const strip = ref(led + 4);
      checkImage(u(strip + 12) === positions.length);
      const keys: Record<string, Hsv> = {};
      for (const [i, position] of positions.entries()) {
        keys[String(position)] = ledColour(u(ref(strip + 8) + 4 * i));
      }
      layer.lighting = { keys };
    }
  }
  checkImage(found.size === colours.size);
}

function layerNames(image: CorneImage) {
  let at = image.ref(image.map - 12) + "zmk_endpoint_changed".length + 1;
  const names: string[] = [];
  for (let i = 0; i < image.count; i++) {
    const name = image.string(at);
    if (!/^[\p{L}\p{N} _&+.,()/-]{1,64}$/u.test(name) || image.devices.has(name) || name.startsWith("zmk_")) return [];
    names.push(name);
    at += Buffer.byteLength(name) + 1;
  }
  return names;
}

export async function readCorne(bytes: Uint8Array, code: string, board: BoardDefinition) {
  checkImage(board.id === "keebart/corne-choc-pro-bt" && board.keyCount === 46);
  const image = corneImage(bytes, code);
  const { binding, combos, behaviors, macros, overrides } = corneBindings(image);
  const names = layerNames(image);
  const sensors = image.findWords(image.u(image.device("enc_key_press")), image.data, image.end);
  checkImage(sensors.length === image.count * 4 && sensors.every((p, i) => p === sensors[0]! + 12 * i));
  const layers = Array.from({ length: image.count }, (_, i) => {
    const keys = Array.from({ length: board.keyCount }, (_, k) => binding(image.map + 12 * (i * board.keyCount + k)));
    const turns = sensors.slice(i * 4, i * 4 + 4).map(binding);
    return ["layer_" + i + " {", "bindings = <" + keys.join(" ") + ">;", "sensor-bindings = <" + turns.join(" ") + ">;", "};"];
  });
  const combinations = combos();
  const keymap = [
    ...BASE_INCLUDES, "/ {", "behaviors {", ...behaviors, "};", "macros {", ...macros, "};", ...combinations,
    'keymap { compatible = "zmk,keymap";', ...layers.flat(), "};", "};", ...overrides,
  ].join("\n");
  checkImage(keymap.length < 512_000);
  const { layout } = await importZmk({ name: "Corne", keymap }, board);
  checkImage(layout.layers.length === image.count);
  layout.layers.forEach((layer, i) => { layer.name = names[i] ?? (i === 0 ? "Base" : "Layer " + i); });
  lighting(image, board, layout);
  generateZmkSource({ board, layout, revisionId: "preview" });
  return LayoutSchema.parse(layout);
}
