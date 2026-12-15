import { modsWords, throughBinding } from "../../layout/describe.ts";
import { isKeyCode, keyCodeInfo, KEYCODES, type KeyCode } from "../../layout/keycodes.ts";
import { bindingLegend } from "../../layout/legend.ts";
import { ownTap } from "../../layout/rewrap.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { keyPhrase, modWords, physicalKeyName } from "../card/card-words.ts";
import { keyForChar } from "../panel/slots.ts";
import { MODIFIER_KEY } from "./draft.ts";

export function singleKeyCode(binding: Binding | undefined): KeyCode | null {
  if (binding?.kind === "modifier" && binding.mods.length === 1 && binding.mods[0]) return MODIFIER_KEY[binding.mods[0]];
  return binding?.kind === "key" && !binding.mods?.length && isKeyCode(binding.code) ? binding.code : null;
}

function keyNames(code: KeyCode): string[] {
  const key = keyCodeInfo(code);
  const plain = keyPhrase(code);
  const aliases = [key.name, ...key.zmk, ...key.qmk, ...key.kanata];
  const names = [key.label, plain, ...aliases, ...aliases.filter((a) => a.includes("_")).map((a) => a.replaceAll("_", " "))];
  if (key.category === "modifier") {
    const short = key.name.replace(/^(LEFT|RIGHT)_/, "");
    names.push(physicalKeyName(code), key.label.replace(/^(Left|Right) /, ""), short);
    if (short === "GUI") names.push("Cmd", "Win", "Meta");
  }
  return names;
}

function names(binding: Binding, layout: Layout): string[] {
  const legend = bindingLegend(binding, layout).tap;
  const action = binding.kind === "tapDance" ? layout.tapDances.find((dance) => dance.id === binding.tapDanceId)?.tap : binding;
  if (!action) return [legend];
  if (action.kind === "modifier") {
    const [first] = action.mods;
    if (first && action.mods.length === 1) return [legend, ...keyNames(MODIFIER_KEY[first])];
    return [legend, modWords(action.mods), modsWords(action.mods)];
  }
  const tap = ownTap(action);
  if (!tap || tap.mods?.length || !isKeyCode(tap.code)) return [legend];
  return [legend, ...keyNames(tap.code)];
}

const outputs = new Map<string, KeyCode[]>();

export function namedOutputs(name: string): readonly KeyCode[] {
  const canonical = name.toUpperCase().replaceAll(" ", "_");
  if (isKeyCode(canonical)) return [canonical];
  const typed = keyForChar(name);
  if (typed) return [typed.name];
  if (outputs.size === 0) {
    for (const { name: code } of KEYCODES) {
      const legend = bindingLegend({ kind: "key", code }, { layers: [], macros: [] }).tap;
      for (const alias of [legend, ...keyNames(code)]) {
        const word = alias.toLowerCase();
        const seen = outputs.get(word);
        if (!seen) outputs.set(word, [code]);
        else if (!seen.includes(code)) seen.push(code);
      }
    }
  }
  const matches = outputs.get(name.toLowerCase()) ?? [];
  return matches.length === 1 || matches.every((code) => keyCodeInfo(code).category === "modifier") ? matches : [];
}

export function matchingKeys(layout: Layout, layerId: string) {
  const index = layout.layers.findIndex((layer) => layer.id === layerId);
  const layer = layout.layers[index];
  if (!layer) return () => [];
  const choices = layer.bindings.map((binding, position) => {
    const visible = binding.kind === "transparent" ? throughBinding(layout, index, position) : binding;
    return visible ? names(visible, layout).map((name) => name.toLowerCase()) : [];
  });
  return (name: string): number[] => {
    const word = name.toLowerCase();
    if (!word || word === "empty") return [];
    const positions: number[] = [];
    for (const [position, labels] of choices.entries()) {
      if (!labels.includes(word)) continue;
      const binding = layer.bindings[position];
      if (!binding || binding.kind === "transparent" || binding.kind === "none") return [];
      positions.push(position);
    }
    return positions;
  };
}

export function keysOnLayer(layout: Layout, layerId: string) {
  const matches = matchingKeys(layout, layerId);
  return (name: string) => {
    const positions = matches(name);
    return positions.length === 1 ? positions[0] ?? null : null;
  };
}
