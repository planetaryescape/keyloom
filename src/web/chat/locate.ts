import type { BoardDefinition } from "../../boards/schema.ts";
import { withSensorDefaults } from "../../boards/sensors.ts";
import { MOD_ORDER, slotFunction } from "../../layout/functions.ts";
import { KEYCODES, type KeyCode } from "../../layout/keycodes.ts";
import { locateFunctions, type Gesture } from "../../layout/locations.ts";
import type { Layout, Mod } from "../../layout/schema.ts";
import { keyPhrase, modWords, physicalKeyName } from "../card/card-words.ts";
import { readChord } from "../editor/chord.ts";
import { reachKey } from "../light/layer-light.ts";
import { placeOutput, tapOutput, type KeyChoice } from "./key-move.ts";
import { keyLabel, layerName } from "./proposal-facts.ts";

const QUERY = /^(?:please )?(?:where(?: is|['’]s)|find|show me|which key (?:sends|is)|how do i (?:type|press)) (?:the )?([^?？\r\n]{1,64}?)(?: key)?(?: on (?:this|my) (?:layout|keyboard|board))?[?？]?$/i;
const ACTION: Record<Gesture, string> = { press: "Press", tap: "Tap", hold: "Hold", doubleTap: "Double-tap", tapThenHold: "Tap then hold" };

type Via = { position: number; action: "Hold" | "Toggle" | "Tap"; key: string; next: string; target: string; gesture: Gesture };
export type Location = { layerId: string; positions: number[]; label: string; comboId?: string; scope?: string; via?: Via | undefined };
export type Locations = {
  kind: "locate";
  layerId: string;
  label: string;
  question: string;
  results: Location[];
  multipleLayers: boolean;
  placement: KeyChoice | null;
};

function hands(mods: readonly Mod[]) {
  return mods.reduce<Mod[][]>((sets, mod) =>
    sets.flatMap((set) => MOD_ORDER.filter((side) => side.slice(1) === mod.slice(1)).map((side) => [...set, side])), [[]]);
}

function target(name: string): { label: string; ids: string[]; output?: { code: KeyCode; mods: Mod[] } } | null {
  const tap = tapOutput(name);
  if (!tap) {
    const { mods, rest } = readChord(name);
    if (mods.length && !rest && !name.endsWith("+") && new Set(mods).size === mods.length) {
      return { label: modWords(mods), ids: hands(mods).map((keys) => slotFunction({ kind: "modifier", mods: keys })) };
    }
    const media = KEYCODES.filter((key) => key.category === "media" && key.label.toLowerCase() === name.toLowerCase());
    return media[0] ? { label: media[0].label, ids: media.map((key) => `key:${key.name}`) } : null;
  }
  const { codes, mods } = tap;
  const code = codes[0];
  if (!code) return null;
  const plain = code === "ESCAPE" ? "Escape" : ["UP", "DOWN", "LEFT", "RIGHT"].includes(code) ? `${physicalKeyName(code)} arrow` : physicalKeyName(code);
  const label = mods.length || codes.length > 1 ? keyPhrase(code, mods) : plain;
  const variants = hands(mods);
  const ids = codes.flatMap((key) => variants.map((keys) => slotFunction({ kind: "key", code: key, mods: keys })));
  if (/^return$/i.test(name)) return { label, ids: [...ids, "key:ENTER"] };
  return codes.length === 1 ? { label, ids, output: { code, mods } } : { label, ids };
}

function fromBase(layout: Layout, fingers: BoardDefinition["fingers"] | undefined) {
  const thumbs = new Set(Object.entries(fingers ?? {}).flatMap(([p, finger]) => finger.endsWith("-thumb") ? [Number(p)] : []));
  const base = layout.layers[0];
  return (layerId: string, target: number, gesture: Gesture): Via | undefined => {
    if (!base || layerId === base.id) return;
    const position = reachKey(layout, layerId, thumbs, target);
    if (position === null) return;
    const entry = base.bindings[position];
    if (entry?.kind !== "holdTap" && entry?.kind !== "layer") return;
    const held = entry.kind === "holdTap" || entry.action === "momentary";
    if (entry.kind === "layer" && entry.action === "oneShot" && gesture !== "press") return;
    const action = held ? "Hold" : entry.kind === "layer" && entry.action === "toggle" ? "Toggle" : "Tap";
    const label = (index: number) => keyLabel(layout, { layerId: base.id, position: index });
    const key = label(position);
    const print = label(target);
    if (key === "empty" || print === "empty" || key.length > 12 || print.length > 12) return;
    return { position, action, key, next: `${held ? "and" : "then"} ${ACTION[gesture].toLowerCase()}`, target: print, gesture };
  };
}

export function locateRequest(text: string, layout: Layout, layerId: string, board?: BoardDefinition): Locations | null {
  const name = QUERY.exec(text.trim().replace(/[ \t]+/g, " "))?.[1];
  if (!name) return null;
  const match = target(name) ?? (/[.!]$/.test(name) ? target(name.slice(0, -1).trimEnd()) : null);
  if (!match) return null;
  const { keys, turns, combos } = locateFunctions(board ? withSensorDefaults(board, layout) : layout, match.ids);
  const via = layerId === layout.layers[0]?.id ? fromBase(layout, board?.fingers) : null;
  const results: Location[] = keys.map((key) => ({
    layerId: key.layerId, positions: [key.position], via: via?.(key.layerId, key.position, key.gesture), label: `${ACTION[key.gesture]} ${keyLabel(layout, key)}`,
  }));
  for (const { layerId: id, sensor, direction } of turns) {
    const position = board?.sensorPositions?.[sensor];
    results.push({ layerId: id, positions: position === undefined ? [] : [position], label: `Turn knob ${sensor + 1} ${direction}` });
  }
  const layers = new Set(results.map((item) => item.layerId));
  for (const { combo, gesture } of combos) {
    const id = combo.layerIds === "all" || combo.layerIds.includes(layerId) ? layerId : combo.layerIds[0];
    if (!id) continue;
    const ids = combo.layerIds === "all" ? layout.layers.map((layer) => layer.id) : combo.layerIds;
    for (const key of ids) layers.add(key);
    const scope = combo.layerIds === "all" ? "All layers" : ids.map((key) => layerName(layout, key)).join(", ");
    const names = combo.positions.map((position) => keyLabel(layout, { layerId: id, position }));
    results.push({ layerId: id, positions: combo.positions, comboId: combo.id, scope, label: `${ACTION[gesture]} ${names.join(" + ")} together` });
  }
  results.sort((a, b) => Number(b.layerId === layerId) - Number(a.layerId === layerId));
  const count = layers.size;
  const first = results[0];
  const question = !first ? `No direct match for ${match.label}`
    : count > 1 ? `${match.label} on ${count} layers` : `${match.label} on ${layerName(layout, first.layerId)}`;
  const placement = !first && match.output ? placeOutput(layout, layerId, match.label, match.output.code, match.output.mods) : null;
  return { kind: "locate", layerId, question, results, placement, label: match.label, multipleLayers: count > 1 };
}
