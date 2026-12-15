import type { BoardSync } from "../../api/http.ts";
import type { Slot } from "../../layout/change.ts";
import { sameSlot } from "./move-ops.ts";

export interface SavedEdit {
  revisionId: string;
  slots: readonly Slot[];
  prior: readonly Slot[];
  proposal?: string;
  completed?: "undo" | "redo";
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
