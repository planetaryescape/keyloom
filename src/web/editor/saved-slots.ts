import type { BoardSync } from "../../api/http.ts";
import type { ChangeOp, Slot } from "../../layout/change.ts";
import type { Binding, Layout } from "../../layout/schema.ts";
import { bindingAt, sameSlot } from "./move-ops.ts";

type Swap = Extract<ChangeOp, { op: "swapBindings" }>;

export type SavedKeys = Swap | { op: "setBinding"; at: Slot; before: Binding };

export interface SavedEdit {
  revisionId: string;
  slots: readonly Slot[];
  prior: readonly Slot[];
  keys?: SavedKeys | undefined;
  proposal?: string;
  completed?: "undo" | "redo";
}

export function confirmedPositions(edit: SavedEdit, layerId: string) {
  const positions = new Set<number>();
  for (const slot of [...edit.prior, ...edit.slots]) {
    if (slot.layerId === layerId) positions.add(slot.position);
  }
  return positions;
}

export function savedKeys(layout: Layout, slots: readonly Slot[], ops: readonly ChangeOp[] = []): SavedKeys | undefined {
  const swap = ops[0];
  if (ops.length === 1 && swap?.op === "swapBindings" && slots.length === 2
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
