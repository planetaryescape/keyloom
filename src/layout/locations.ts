import { bindingFunctions, MODIFIER_KEY, MOD_ORDER, slotFunction, tapDanceSlots, type TapDanceSlotName } from "./functions.ts";
import type { Binding, Combo, Layout } from "./schema.ts";

export type Gesture = "press" | TapDanceSlotName;
type KeyHit = { layerId: string; position: number; gesture: Gesture; fn: string; binding: Binding };
type TurnHit = { layerId: string; sensor: number; direction: "clockwise" | "counterclockwise" };
type ComboHit = { combo: Combo; gesture: Gesture; fn: string };

export function locateFunctions(layout: Layout, targets: readonly string[]) {
  const wanted = new Set(targets);
  for (const mod of MOD_ORDER) {
    const modifier = `mod:${mod}`;
    const key = `key:${MODIFIER_KEY[mod]}`;
    if (wanted.has(modifier)) wanted.add(key);
    if (wanted.has(key)) wanted.add(modifier);
  }
  for (const macro of layout.macros) {
    const tap = macro.steps[0];
    if (macro.steps.length !== 1 || tap?.op !== "tap") continue;
    const output = tap.code ? slotFunction({ kind: "key", code: tap.code, mods: tap.mods })
      : tap.mods?.length ? slotFunction({ kind: "modifier", mods: tap.mods }) : null;
    if (output && wanted.has(output)) wanted.add(`macro:${macro.id}`);
  }
  const keys: KeyHit[] = [];
  const turns: TurnHit[] = [];
  const combos: ComboHit[] = [];
  function matches(binding: Binding, found: (gesture: Gesture, fn: string) => void) {
    bindingFunctions(binding, layout.tapDances).forEach((fn, index) => {
      if (!wanted.has(fn)) return;
      if (binding.kind === "holdTap") found(index === 0 ? "tap" : "hold", fn);
      else if (binding.kind === "tapDance") {
        const dance = layout.tapDances.find((candidate) => candidate.id === binding.tapDanceId);
        const slot = dance && tapDanceSlots(dance)[index];
        if (slot) found(slot[0], fn);
      } else found("press", fn);
    });
  }
  for (const layer of layout.layers) {
    layer.bindings.forEach((binding, position) => {
      matches(binding, (gesture, fn) => keys.push({ layerId: layer.id, position, gesture, fn, binding }));
    });
    layer.sensorBindings?.forEach((action, sensor) => {
      if (action.kind !== "rotation") return;
      for (const direction of ["clockwise", "counterclockwise"] as const) {
        if (bindingFunctions(action[direction]).some((fn) => wanted.has(fn))) turns.push({ layerId: layer.id, sensor, direction });
      }
    });
  }
  for (const combo of layout.combos) matches(combo.output, (gesture, fn) => combos.push({ combo, gesture, fn }));
  return { keys, turns, combos };
}

export function layerEntrances(layout: Layout, layerId: string) {
  return locateFunctions(layout, ["momentary", "toggle", "to", "oneShot"].map((action) => `layer:${action}:${layerId}`));
}
