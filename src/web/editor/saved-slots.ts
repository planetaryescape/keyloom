import type { BoardSync } from "../../api/http.ts";
import { applyOps } from "../../layout/apply-ops.ts";
import type { ChangeOp, Slot } from "../../layout/change.ts";
import type { Binding, Combo, Layout } from "../../layout/schema.ts";
import { bindingAt, sameSlot, type Swap } from "./move-ops.ts";

export type SavedKeys = Swap | { op: "setBinding"; at: Slot; before: Binding } | { op: "combo"; combo: Combo };

export function isSwap(change: SavedKeys | ChangeOp | undefined): change is Swap {
  return change?.op === "swapBindings" || change?.op === "swapTaps";
}

export interface SavedEdit {
  revisionId: string;
  slots: readonly Slot[];
  prior: readonly Slot[];
  restore?: readonly Slot[];
  keys?: SavedKeys | undefined;
  proposal?: string;
  completed?: "undo" | "redo";
}

export function confirmedPositions(edit: SavedEdit, layerId?: string) {
  const positions = new Set<number>();
  for (const slot of edit.restore ?? [...edit.prior, ...edit.slots]) {
    if (layerId === undefined || slot.layerId === layerId) positions.add(slot.position);
  }
  return positions;
}

function comboSlots(layout: Layout, ids: Set<string>) {
  const layers = layout.layers.map((l) => l.id);
  return layout.combos.filter((combo) => ids.has(combo.id)).flatMap((combo) => {
    const active = combo.layerIds === "all" ? layers : combo.layerIds;
    return active.flatMap((layerId) => combo.positions.map((position) => ({ layerId, position })));
  });
}

export function affectedSlots(layout: Layout, changed: readonly Slot[], ops: readonly ChangeOp[] = []): Slot[] {
  const ids = new Set(ops.flatMap((op) => op.op === "upsertCombo" ? [op.combo.id] : op.op === "removeCombo" ? [op.comboId] : []));
  if (!ids.size) return [...changed];
  const after = applyOps(layout, ops);
  if (!after.ok) return [...changed];
  const active = new Set(after.layout.layers.map((layer) => layer.id));
  const slots = [...changed, ...comboSlots(after.layout, ids), ...comboSlots(layout, ids)].filter((slot) => active.has(slot.layerId));
  return [...new Map(slots.map((slot) => [`${slot.layerId}:${slot.position}`, slot])).values()];
}

export function savedKeys(layout: Layout, slots: readonly Slot[], ops: readonly ChangeOp[] = []): SavedKeys | undefined {
  const changes = ops.filter((op) => op.op !== "dropFunction");
  if (changes.length === 1) {
    const change = changes[0];
    if (change?.op === "upsertCombo") return { op: "combo", combo: change.combo };
    if (change?.op === "removeCombo") {
      const combo = layout.combos.find((c) => c.id === change.comboId);
      return combo && { op: "combo", combo };
    }
  }
  const swap = ops[0];
  if (ops.length === 1 && isSwap(swap) && slots.length === 2
      && slots.some((s) => sameSlot(s, swap.a)) && slots.some((s) => sameSlot(s, swap.b))) return swap;
  const at = slots[0];
  if (!at || slots.length !== 1) return;
  const before = bindingAt(layout, at);
  return before && { op: "setBinding", at, before };
}

export function swapPartner(swap: Swap, slot: Slot): Slot | null {
  return sameSlot(slot, swap.a) ? swap.b : sameSlot(slot, swap.b) ? swap.a : null;
}

export type SavedSlots = {
  visible: readonly Slot[];
  awaiting?: { from: string; revisionId: string; slots: readonly Slot[]; restore?: readonly Slot[] };
};

type Report = Pick<BoardSync, "headRevisionId" | "layoutId"> & {
  state: Pick<BoardSync["state"], "kind">;
  last: Pick<NonNullable<BoardSync["last"]>, "revisionId"> | null;
};

export function localReversal(sync: Report | undefined, live: boolean, layoutId: string, revisionId: string): boolean {
  if (!live) return false;
  if (!sync || sync.layoutId !== layoutId) return true;
  if (sync.headRevisionId !== revisionId || sync.last?.revisionId === revisionId) return false;
  return sync.state.kind === "not_connected" || sync.state.kind === "behind";
}

export function reconcileSavedSlots(state: SavedSlots, revisionId: string, synced: boolean): SavedSlots {
  const { awaiting, visible } = state;
  if (awaiting?.from === revisionId) return state;
  if (synced) return awaiting || visible.length ? { visible: [] } : state;
  if (!awaiting) return state;
  if (awaiting.revisionId !== revisionId) return { visible };
  if (awaiting.restore) return { visible: awaiting.restore };
  const next = [...visible];
  for (const slot of awaiting.slots) {
    if (!next.some((other) => sameSlot(other, slot))) next.push(slot);
  }
  return { visible: next };
}
