// Deterministic answers about a layout that the tools return, so the model never has to find
// "where is Option" by reading grids (03#tools). Pure: it reads a document and a board definition.
import type { BoardDefinition } from "../boards/schema.ts";
import { conditionsThatTurnOn } from "../layout/conditional-layers.ts";
import { slotFunction } from "../layout/functions.ts";
import { layerEntrances, type Gesture } from "../layout/locations.ts";
import { fromQmk, fromZmk, KEYCODES } from "../layout/keycodes.ts";
import { type GridContext, bindingLabel } from "../layout/render-grid.ts";
import { type Layout, type Mod, ModSchema } from "../layout/schema.ts";

export type Hand = "left" | "right" | "unknown";

export const handOf = (board: BoardDefinition, position: number): Hand =>
  board.hands.left.includes(position) ? "left" : board.hands.right.includes(position) ? "right" : "unknown";

export const fingerOf = (board: BoardDefinition, position: number): string => board.fingers[String(position)] ?? "unknown";

/**
 * Accepts the canonical form (`mod:LALT`, `key:A`, `layer:momentary:layer-1`, `macro:id`) and the
 * two spellings a model reaches for first, a bare modifier (`LALT`) or a bare key code (`A`).
 * Null when it is none of them.
 */
export function normalizeFunction(input: string): string | null {
  const text = input.trim();
  if (ModSchema.safeParse(text).success) return `mod:${text}`;
  if (text.startsWith("mod:")) {
    const mods = ModSchema.array().safeParse(text.slice(4).split("+"));
    return mods.success ? slotFunction({ kind: "modifier", mods: mods.data }) : null;
  }
  if (/^(layer|macro|native):/.test(text)) return text;
  const raw = text.startsWith("key:") ? text.slice(4) : text;
  const suffix = /(?:\+[LR](?:CTL|SFT|ALT|GUI))+$/.exec(raw);
  const code = suffix ? raw.slice(0, suffix.index) : raw;
  if (!code) return null;
  const mods = suffix ? ModSchema.array().parse(suffix[0].slice(1).split("+")) : [];
  const media = new Map([["volume up", "AUDIO_VOL_UP"], ["volume down", "AUDIO_VOL_DOWN"], ["brightness up", "BRIGHTNESS_UP"], ["brightness down", "BRIGHTNESS_DOWN"], ["playback", "MEDIA_PLAY_PAUSE"], ["play/pause", "MEDIA_PLAY_PAUSE"]]);
  const alias = media.get(code.toLowerCase());
  const info = fromQmk(code.toUpperCase()) ?? fromZmk(code.toUpperCase()) ?? KEYCODES.find((k) => k.name.toLowerCase() === code.toLowerCase() || k.label.toLowerCase() === code.toLowerCase());
  const name = alias ?? info?.name ?? (text.startsWith("key:") ? code : null);
  return name ? slotFunction({ kind: "key", code: name, mods }) : null;
}

export const gestureName: Record<Gesture, string> = { press: "plain", tap: "tap", hold: "hold", doubleTap: "double-tap", tapThenHold: "tap then hold" };

export function layerAccess(doc: Layout, board: BoardDefinition, layerId: string): string[] {
  if (doc.layers[0]?.id === layerId) return ["base layer, always active"];
  const ctx: GridContext = { layers: doc.layers, macros: doc.macros, tapDances: doc.tapDances };
  const out: string[] = [];
  const where = (from: string, position: number) => `${from}:${position} (${handOf(board, position)} ${fingerOf(board, position)})`;
  const { keys, combos } = layerEntrances(doc, layerId);
  const action = (gesture: Gesture, fn: string) => `${gesture === "press" ? "" : gestureName[gesture] + " "}${fn.split(":")[1]}`;
  for (const hit of keys) {
    out.push(`${action(hit.gesture, hit.fn)} by ${where(hit.layerId, hit.position)} [${bindingLabel(hit.binding, ctx)}]`);
  }
  for (const hit of combos) out.push(`${action(hit.gesture, hit.fn)} by combo ${hit.combo.id}`);
  for (const c of conditionsThatTurnOn(doc, layerId)) out.push(`on while ${c.ifLayerIds.map((id) => doc.layers.find((l) => l.id === id)?.name ?? id).join(" and ")} are both on (conditional layer ${c.id})`);
  return out.length ? out : ["No direct layer switch or condition found. Check imported behaviour."];
}

export const MOD_WORDS: Record<Mod, string> = {
  LCTL: "Left Ctrl", LSFT: "Left Shift", LALT: "Left Option/Alt", LGUI: "Left Command/GUI",
  RCTL: "Right Ctrl", RSFT: "Right Shift", RALT: "Right Option/Alt", RGUI: "Right Command/GUI",
};
