// Moving and copying keys (16#moving-and-copying-keys, D-091). Each function returns the ops for
// one change set, so a swap, a drag, a paste and a quick-assign run each undo in one step.
import type { ChangeOp, Slot } from "../../layout/change.ts";
import { bindingLegend } from "../../layout/legend.ts";
import { copyHold, simpleTap, swapTaps } from "../../layout/rewrap.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { physicalKeyName } from "../card/card-words.ts";
import { bindingSummary, sameBinding } from "./draft.ts";
import { keysOnLayer, singleKeyCode } from "./move-targets.ts";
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

export type Swap = Extract<ChangeOp, { op: "swapBindings" | "swapTaps" }>;
export type MoveMode = Swap["op"] | "copy" | "copyHold";

export function isCopy(mode: MoveMode) {
  return mode === "copy" || mode === "copyHold";
}

export function holdCopy(layout: Layout, from: Slot, to: Slot) {
  if (sameSlot(from, to)) return null;
  const source = bindingAt(layout, from);
  const before = bindingAt(layout, to);
  if (source?.kind !== "holdTap" || !before) return null;
  const after = copyHold(source, before);
  if ("skip" in after || after.kind !== "holdTap" || sameBinding(before, after)) return null;
  const op = { op: "copyHold", from, to } as const;
  return { source, before, after, op };
}

export function planHolds(layout: Layout, from: Slot, targets: readonly Slot[]) {
  const source = bindingAt(layout, from);
  if (source?.kind !== "holdTap") return null;
  const changes: NonNullable<ReturnType<typeof holdCopy>>[] = [];
  const skipped: Slot[] = [];
  let same = 0;
  const seen = new Set<string>();
  for (const to of targets) {
    const id = `${to.layerId}:${to.position}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const change = holdCopy(layout, from, to);
    if (change) changes.push(change);
    else if (bindingAt(layout, to)?.kind === "holdTap") same++;
    else skipped.push(to);
  }
  const singleLayer = changes.every(({ op }) => op.to.layerId === from.layerId);
  const at = (binding: Binding, slot: Slot) => {
    const tap = bindingLegend(binding, layout).tap || bindingSummary(binding, layout);
    return singleLayer ? tap : `${tap} on ${layerName(layout, slot.layerId)}`;
  };
  const target = changes.length === 1 || changes.length === 2
    ? changes.map(({ before, op }) => at(before, op.to)).join(" and ")
    : `${changes.length} keys`;
  const suffix = singleLayer ? ` on ${layerName(layout, from.layerId)}` : "";
  const sourceKey = at(source, from);
  return {
    source, changes, skipped, same, ops: changes.map(({ op }) => op),
    summary: `Copied the hold from ${sourceKey} to ${target}${suffix}`,
    dropReason: `Replaced by the hold from ${sourceKey}${suffix}`,
  };
}

export function swapOps(layout: Layout, a: Slot, b: Slot): Extract<Swap, { op: "swapBindings" }>[] | null {
  return transferable(layout, a, b) === null ? null : [{ op: "swapBindings", a, b }];
}

export function tapSwap(layout: Layout, a: Slot, b: Slot) {
  const first = bindingAt(layout, a);
  const second = bindingAt(layout, b);
  if (!first || !second) return null;
  const pair = swapTaps(first, second);
  if (!pair || pair.from === pair.to) return null;
  const op = { op: "swapTaps", a, b } as const;
  const fromLabel = physicalKeyName(pair.from);
  const toLabel = physicalKeyName(pair.to);
  const where = a.layerId === b.layerId ? layerName(layout, a.layerId) : `${layerName(layout, a.layerId)} and ${layerName(layout, b.layerId)}`;
  const summary = `Swapped ${fromLabel} and ${toLabel} taps on ${where}, keeping holds in place`;
  return { ops: [op], first: pair.first, second: pair.second, summary, fromLabel, toLabel };
}

export function swapForCopy(layout: Layout, from: Slot, ops: readonly ChangeOp[]) {
  const change = ops[0];
  if (ops.length !== 1 || change?.op !== "setBinding") return null;
  const source = transferable(layout, from, change.at);
  if (!source || !sameBinding(source, change.binding)) return null;
  return { op: "swapBindings" as const, a: from, b: change.at };
}

export function matchingSwap(layout: Layout, ops: readonly ChangeOp[] | null) {
  const change = ops?.[0];
  if (!ops || ops.length !== 1 || change?.op !== "setBinding") return null;
  const { at, binding } = change;
  const layer = layout.layers.find((item) => item.id === at.layerId);
  const original = layer?.bindings[at.position];
  const before = singleKeyCode(original) ?? simpleTap(original);
  const after = singleKeyCode(binding) ?? simpleTap(binding);
  if (!layer || !original || !before || !after || before === after) return null;
  const fromLabel = physicalKeyName(before);
  const toLabel = physicalKeyName(after);
  const position = keysOnLayer(layout, layer.id)(toLabel);
  if (position === null || position === at.position) return null;
  const to = { layerId: at.layerId, position };
  const partner = layer.bindings[position];
  if (original.kind === "holdTap" || partner?.kind === "holdTap") {
    const swap = tapSwap(layout, at, to);
    if (!swap || !sameBinding(swap.first, binding)) return null;
    return { ...swap, to, tapsOnly: true };
  }
  if (binding.kind === "holdTap" || singleKeyCode(partner) !== after) return null;
  const swap = swapOps(layout, at, to);
  return swap && { to, ops: swap, summary: swapSummary(layout, at, to), fromLabel, toLabel, tapsOnly: false, second: original };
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
