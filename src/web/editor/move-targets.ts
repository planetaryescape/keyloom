import { modsWords, throughBinding } from "../../layout/describe.ts";
import { isKeyCode, keyCodeInfo, KEYCODES, type KeyCode } from "../../layout/keycodes.ts";
import { bindingLegend } from "../../layout/legend.ts";
import { ownTap } from "../../layout/rewrap.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { keyPhrase, modWords, physicalKeyName } from "../card/card-words.ts";
import { keyForChar } from "../panel/slots.ts";
import { MODIFIER_KEY } from "./draft.ts";

function keyNames(code: KeyCode): string[] {
  const key = keyCodeInfo(code);
  const plain = keyPhrase(code);
  const aliases = [key.name, ...key.zmk, ...key.qmk, ...key.kanata];
  const names = [key.label, plain, ...aliases, ...aliases.filter((a) => a.includes("_")).map((a) => a.replaceAll("_", " "))];
  if (key.category === "modifier") {
    names.push(physicalKeyName(code) ?? plain, key.label.replace(/^(Left|Right) /, ""));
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

const outputs = new Map<string, KeyCode | null>();

export function namedOutput(name: string): KeyCode | null {
  const canonical = name.toUpperCase().replaceAll(" ", "_");
  if (isKeyCode(canonical)) return canonical;
  const typed = keyForChar(name);
  if (typed) return typed.name;
  if (outputs.size === 0) {
    for (const { name: code } of KEYCODES) {
      const legend = bindingLegend({ kind: "key", code }, { layers: [], macros: [] }).tap;
      for (const alias of [legend, ...keyNames(code)]) {
        const word = alias.toLowerCase();
        const seen = outputs.get(word);
        outputs.set(word, seen === undefined || seen === code ? code : null);
      }
    }
  }
  return outputs.get(name.toLowerCase()) ?? null;
}

export function keysOnLayer(layout: Layout, layerId: string) {
  const index = layout.layers.findIndex((layer) => layer.id === layerId);
  const layer = layout.layers[index];
  if (!layer) return () => null;
  const choices = layer.bindings.map((binding, position) => {
    const visible = binding.kind === "transparent" ? throughBinding(layout, index, position) : binding;
    return visible ? names(visible, layout).map((name) => name.toLowerCase()) : [];
  });
  return (name: string) => {
    const word = name.toLowerCase();
    if (!word || word === "empty") return null;
    const matches = (labels: string[]) => labels.includes(word);
    const first = choices.findIndex(matches);
    if (first < 0 || first !== choices.findLastIndex(matches) || layer.bindings[first]?.kind === "transparent" || layer.bindings[first]?.kind === "none") return null;
    return first;
  };
}

export function moveTargets(layout: Layout, layerId: string, from: string, to: string): [number, number] | null {
  const unique = keysOnLayer(layout, layerId);
  const a = unique(from);
  const b = unique(to);
  return a === null || b === null || a === b ? null : [a, b];
}
