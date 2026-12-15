// Moving and copying keys (16#moving-and-copying-keys, D-091). Each function returns the ops for
// one change set, so a swap, a drag, a paste and a quick-assign run each undo in one step.
import type { ChangeOp, Slot } from "../../layout/change.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { keyWords } from "../../layout/describe.ts";
import { isKeyCode } from "../../layout/keycodes.ts";
import { bindingSummary, sameBinding } from "./draft.ts";
import { moveTargets } from "./move-targets.ts";
import { keyIn, layerName } from "../../validation/words.ts";

export const sameSlot = (a: Slot, b: Slot) => a.layerId === b.layerId && a.position === b.position;

export const bindingAt = (layout: Layout, slot: Slot): Binding | undefined => layout.layers.find((layer) => layer.id === slot.layerId)?.bindings[slot.position];

// A key by what it prints, never its number (D-279).
const slotName = (layout: Layout, slot: Slot) => keyIn(layout, slot);

function transferable(layout: Layout, from: Slot, to: Slot): Binding | null {
  const binding = bindingAt(layout, from);
  const current = bindingAt(layout, to);
  if (binding === undefined || current === undefined || sameBinding(binding, current)) return null;
  return binding;
}

export function swapOps(layout: Layout, a: Slot, b: Slot): ChangeOp[] | null {
  return transferable(layout, a, b) === null ? null : [{ op: "swapBindings", a, b }];
}

export function matchingSwap(layout: Layout, ops: readonly ChangeOp[] | null) {
  const change = ops?.[0];
  if (!ops || ops.length !== 1 || change?.op !== "setBinding") return null;
  const { at, binding } = change;
  const layer = layout.layers.find((item) => item.id === at.layerId);
  const before = layer?.bindings[at.position];
  if (!layer || before?.kind !== "key" || binding.kind !== "key" || before.mods?.length || binding.mods?.length) return null;
  if (before.code === binding.code || !isKeyCode(before.code) || !isKeyCode(binding.code)) return null;
  const fromLabel = keyWords(before.code);
  const toLabel = keyWords(binding.code);
  const pair = moveTargets(layout, layer.id, fromLabel, toLabel);
  if (!pair || pair[0] !== at.position) return null;
  const position = pair[1];
  const target = layer.bindings[position];
  if (!target || !sameBinding(binding, target)) return null;
  const to = { layerId: at.layerId, position };
  const swap = swapOps(layout, at, to);
  return swap && { to, ops: swap, summary: swapSummary(layout, at, to), fromLabel, toLabel };
}

export function swapSummary(layout: Layout, a: Slot, b: Slot): string {
  // What each key did names it; the layer says where (D-279).
  return `Swapped ${summaryAt(layout, a)} on ${layerName(layout, a.layerId)} and ${summaryAt(layout, b)} on ${layerName(layout, b.layerId)}`;
}

const summaryAt = (layout: Layout, slot: Slot) => {
  const binding = bindingAt(layout, slot);
  return binding === undefined ? "nothing" : bindingSummary(binding, layout);
};

/** One key's binding copied onto another. Null when they are the same key or already alike. */
export function copyOps(layout: Layout, from: Slot, to: Slot): ChangeOp[] | null {
  const binding = transferable(layout, from, to);
  return binding === null ? null : [{ op: "setBinding", at: to, binding: structuredClone(binding) }];
}

export function copySummary(layout: Layout, from: Slot, to: Slot): string {
  return `Copied ${summaryAt(layout, from)} from ${layerName(layout, from.layerId)} onto ${slotName(layout, to)}`;
}

/** The copied binding onto every target that doesn't already have it; null when there is nothing to change. */
export function pasteOps(layout: Layout, clipboard: Binding, targets: readonly Slot[]): ChangeOp[] | null {
  const ops: ChangeOp[] = [];
  for (const target of targets) {
    const current = bindingAt(layout, target);
    if (current === undefined || sameBinding(current, clipboard)) continue;
    ops.push({ op: "setBinding", at: target, binding: structuredClone(clipboard) });
  }
  return ops.length === 0 ? null : ops;
}

export function pasteSummary(layout: Layout, clipboard: Binding, targets: readonly Slot[]): string {
  const what = bindingSummary(clipboard, layout);
  const first = targets[0];
  return targets.length === 1 && first !== undefined ? `Pasted ${what} onto ${slotName(layout, first)}` : `Pasted ${what} onto ${targets.length} keys`;
}

/** Typed keys given to the selected keys in order; extra keystrokes beyond the selection are dropped. */
export function quickAssignOps(targets: readonly Slot[], codes: readonly string[]): ChangeOp[] | null {
  const ops: ChangeOp[] = [];
  for (const [index, code] of codes.entries()) {
    const at = targets[index];
    if (at === undefined) break;
    ops.push({ op: "setBinding", at, binding: { kind: "key", code } });
  }
  return ops.length === 0 ? null : ops;
}

export function quickAssignSummary(layout: Layout, targets: readonly Slot[], codes: readonly string[]): string {
  const count = Math.min(targets.length, codes.length);
  const first = targets[0];
  return count === 1 && first !== undefined ? `Typed a key onto ${slotName(layout, first)}` : `Typed ${count} keys onto ${count} selected keys`;
}
